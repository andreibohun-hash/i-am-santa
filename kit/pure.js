/* kit/pure.js — чистая логика серии «I Am …»: ни DOM, ни three.js, ни физики.
   Один и тот же файл исполняют игра и sim.mjs. Время — секунды, абсолютное, приходит аргументом `now`.
   Контракт заморожен: менять сигнатуры только через владельца кита (docs/KIT.md). */

/** Генератор случайных чисел с сидом. Math.random() в серии запрещён. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Шина событий. Мир шлёт факты («сломано», «брошено»), ядро из них делает правила.
    '*' получает всё: на этом держится журнал в консоли. */
export function createBus() {
  const subs = new Map();
  return {
    on(kind, fn) {
      if (!subs.has(kind)) subs.set(kind, new Set());
      subs.get(kind).add(fn);
      return () => subs.get(kind).delete(fn);
    },
    emit(kind, data = {}) {
      const e = { ...data, kind };
      for (const fn of [...(subs.get(kind) || [])]) fn(e);
      for (const fn of [...(subs.get('*') || [])]) fn(e);
      return e;
    },
  };
}

/** Шкала с затуханием и ступенями: подозрение, хаос, терпение.
    steps: [{ at, name }] по возрастанию at. tick возвращает true, если ступень сменилась. */
export function createMeter({ min = 0, max = 100, value = min, decay = 0, holdAfterAdd = 0, steps = [] } = {}) {
  const clamp = (v) => Math.max(min, Math.min(max, v));
  const stepOf = (v) => { let s = null; for (const x of steps) if (v >= x.at) s = x.name; return s; };
  const m = { min, max, value: clamp(value), step: stepOf(clamp(value)), holdUntil: 0, last: null };
  const settle = () => { const s = stepOf(m.value); const changed = s !== m.step; m.step = s; return changed; };
  return {
    get value() { return m.value; },
    get step() { return m.step; },
    get full() { return m.value >= m.max; },
    get ratio() { return (m.value - m.min) / (m.max - m.min); },
    add(v, now = m.last ?? 0) {
      m.value = clamp(m.value + v);
      if (v > 0) m.holdUntil = now + holdAfterAdd;
      return settle();
    },
    set(v) { m.value = clamp(v); return settle(); },
    /** decay — единиц в секунду к min; первые holdAfterAdd секунд после роста не спадает. */
    tick(now) {
      if (m.last === null) { m.last = now; return false; }
      const from = Math.max(m.last, m.holdUntil);
      m.last = now;
      if (decay && now > from) m.value = clamp(m.value - decay * (now - from));
      return settle();
    },
  };
}

/** Конечный автомат для NPC и режимов.
    states: { имя: { enter?(ctx, now), tick?(ctx, now) → имя|undefined, exit?(ctx, now), dur?, next? } }
    dur + next — уйти через dur секунд. dur может быть функцией (ctx, now) → секунды. */
export function createFSM(states, initial, ctx = {}) {
  const f = { state: null, since: 0, until: Infinity };
  const go = (name, now) => {
    if (!states[name]) throw new Error('FSM: нет состояния ' + name);
    if (f.state) states[f.state].exit?.(ctx, now);
    f.state = name; f.since = now;
    const d = states[name].dur;
    f.until = d === undefined ? Infinity : now + (typeof d === 'function' ? d(ctx, now) : d);
    states[name].enter?.(ctx, now);
  };
  return {
    ctx,
    get state() { return f.state; },
    get since() { return f.since; },
    get until() { return f.until; },
    is: (...names) => names.includes(f.state),
    go,
    tick(now) {
      if (!f.state) go(initial, now);
      const s = states[f.state];
      const asked = s.tick?.(ctx, now);
      if (asked && asked !== f.state) go(asked, now);
      else if (now >= f.until && s.next) go(typeof s.next === 'function' ? s.next(ctx, now) : s.next, now);
      return f.state;
    },
  };
}

/** Задания: название-шутка + одна строка + число.
    def: { id, title, desc, on, match?, count = 1, distinct?, reward, requires = [], time?, marker? }
      on       — вид события шины (или массив видов);
      match    — (event) → bool, подходит ли событие;
      distinct — (event) → ключ: засчитывать каждый ключ один раз («потрогать 6 разных картин»);
      time     — секунд на попытку от первого засчитанного события; не успел — счётчик в ноль, штрафа нет.
    Активны одновременно не больше `slots` заданий, порядок — как в таблице.
    Шлёт task.start, task.progress, task.retry, task.done, task.all. */
export function createTasks(defs, bus, { slots = 3, done = [] } = {}) {
  const byId = new Map(defs.map((d) => [d.id, d]));
  if (byId.size !== defs.length) throw new Error('Задания: повтор id');
  for (const d of defs) for (const r of d.requires || []) if (!byId.has(r)) throw new Error(`Задания: ${d.id} ждёт неизвестное ${r}`);
  const finished = new Set(done.filter((id) => byId.has(id)));
  const live = new Map();
  let clock = 0, announced = finished.size === defs.length;

  const refill = () => {
    for (const d of defs) {
      if (live.size >= slots) break;
      if (finished.has(d.id) || live.has(d.id)) continue;
      if ((d.requires || []).some((r) => !finished.has(r))) continue;
      live.set(d.id, { n: 0, keys: new Set(), deadline: Infinity });
      bus.emit('task.start', { id: d.id });
    }
  };
  const view = (id) => {
    const d = byId.get(id), s = live.get(id);
    return { id, title: d.title, desc: d.desc, n: s.n, count: d.count ?? 1, reward: d.reward, marker: d.marker, deadline: s.deadline };
  };

  bus.on('*', (e) => {
    if (e.kind.startsWith('task.')) return;
    for (const [id, s] of [...live]) {
      if (live.get(id) !== s) continue;   // закрыто событием из обработчика, пока шёл этот обход
      const d = byId.get(id);
      if (!(Array.isArray(d.on) ? d.on : [d.on]).includes(e.kind)) continue;
      if (d.match && !d.match(e)) continue;
      if (d.distinct) { const k = d.distinct(e); if (s.keys.has(k)) continue; s.keys.add(k); }
      if (d.time && s.n === 0) s.deadline = (e.t ?? clock) + d.time;
      s.n++;
      if (s.n >= (d.count ?? 1)) {
        live.delete(id); finished.add(id);
        bus.emit('task.done', { id, reward: d.reward });
      } else bus.emit('task.progress', { id, n: s.n, count: d.count });
    }
    refill();
    if (!announced && finished.size === defs.length) { announced = true; bus.emit('task.all', {}); }
  });

  return {
    start() { refill(); },
    tick(now) {
      clock = now;
      for (const [id, s] of live) if (now > s.deadline) {
        s.n = 0; s.keys.clear(); s.deadline = Infinity;
        bus.emit('task.retry', { id });
      }
    },
    active: () => [...live.keys()].map(view),
    isDone: (id) => finished.has(id),
    done: () => [...finished],
    total: defs.length,
  };
}

/** Уровень игрока: curve(уровень) → опыта до следующего. */
export function createLevel(curve, { level = 1, xp = 0 } = {}) {
  const s = { level, xp };
  return {
    get level() { return s.level; },
    get ratio() { return s.xp / curve(s.level); },
    /** Возвращает, сколько уровней набрано этим начислением. */
    add(v) { let ups = 0; s.xp += v; while (s.xp >= curve(s.level)) { s.xp -= curve(s.level); s.level++; ups++; } return ups; },
    save: () => ({ ...s }),
  };
}

/** Сохранение. Битое или недоступное хранилище не роняет игру: возвращаются значения по умолчанию. */
export function createSave(key, defaults, storage = globalThis.localStorage) {
  const fresh = () => JSON.parse(JSON.stringify(defaults));
  let data = fresh();
  try { const raw = storage?.getItem(key); if (raw) data = { ...data, ...JSON.parse(raw) }; } catch { /* играем с нуля */ }
  const write = () => { try { storage?.setItem(key, JSON.stringify(data)); } catch { /* приватный режим */ } };
  return {
    get data() { return data; },
    patch(p) { Object.assign(data, p); write(); return data; },
    reset() { data = fresh(); write(); return data; },
  };
}
