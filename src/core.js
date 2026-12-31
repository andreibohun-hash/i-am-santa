/* I Am Santa Claus — правила. Чистый модуль: ни DOM, ни three.js. Один и тот же файл исполняют игра и sim.mjs.

   Вход:  события мира из KIT.md через шину (grab, drop, throw, land, break, use, hit, place, noise, jump, npc.arrive)
          + core.tick(now, { player: [x, y, z], yaw, pitch, people: { id: [x, y, z] } }) каждый кадр. Углы — градусы, yaw 0 смотрит на +z, растёт к +x.
   Выход: core.state, события правил (act, visit.*, gift, clue, find, chain.*, belly, meter, task.*, card, money, …)
          и команды миру с приставкой do.: do.go, do.carry, do.teleport, do.light, do.slip, do.fall, do.spawn, do.sack, do.reset, do.say, do.anim.

   Главное правило игры — visit: шум → кто-то встаёт → идёт → луч → взгляд / отвёл глаза / взгляд → поверил, не поверил или тебя уже нет. */
import { mulberry32, createTasks, createLevel } from '../kit/pure.js';
import { CFG, ZONES, PORTALS, TARGETS, HIDES, FURN, GRAB, LIVE, CHAINS, SACK_MIX, PEOPLE, DOG, RIDE, SPOTS, GIFTS, COAL_PHOTO, CLUES, TASKS, CHAPTERS, ROUTINE, LOOP, TRAPS, AMBIENT, GAME_LIST, FINDS, SECRETS, SHOP,
  zoneAt, at, center, dist, canSee, hiddenAt, soundPath, portal, pass } from './content.js';
import { GAMES } from './games.js';

const { hypot, min, max, abs, atan2, PI, round } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v));
const wrap = (d) => { d = ((d % 360) + 540) % 360 - 180; return d; };
export const yawTo = (a, b) => atan2(b[0] - a[0], b[2] - a[2]) * 180 / PI;
const pitchTo = (a, b) => atan2(b[1] - a[1], hypot(b[0] - a[0], b[2] - a[2])) * 180 / PI;
const flat = (a, b) => hypot(a[0] - b[0], a[2] - b[2]);

/* ═════════ Чистые функции: их проверяет сим и показывает игра ═════════ */
export const sizeOf = (belly) => (belly < CFG.belly.round ? 0 : belly < CFG.belly.huge ? 1 : 2);
const spotsIn = {}; for (const s of SPOTS) (spotsIn[s.zone] ??= []).push(s);
/** Поза, в которую ты сейчас встал; не попал ни в одну — просто комната. */
export function spotAt(pos, zone = zoneAt(pos)) {
  let best = null, k = 1;
  for (const s of spotsIn[zone] || []) { const d = hypot(pos[0] - s.x, pos[2] - s.z) / s.r; if (d <= k) { best = s; k = d; } }
  const q = ZONES[zone];
  return best || (q ? { id: 'zone:' + zone, zone, fit: q.fit, style: q.style, prop: null, fitProp: q.fit, plain: true } : null);
}
/** Вера 0–1: насколько ты тут похож на украшение. held — метки вещи в руке. */
export function fitOf(spot, { held = [], decor = 0, size = 1, bitten = false, beard = false, dogSack = false, dark = false, groomed = false, party = false } = {}) {
  const F = CFG.fit, posed = spot.prop && held.includes(spot.prop);
  if (spot.fit >= 1) return 1;                                   // ёлка, камин, надувные во дворе: там верят всегда
  let f = posed ? spot.fitProp : spot.fit;
  if (!posed && held.length) f += held.includes('decor') ? F.decorHeld : F.odd;
  f += min(CFG.decor.fitMax, decor * CFG.decor.fit) + (size === 0 ? F.slim : size === 1 ? F.round : 0);
  if (bitten) f += F.bitten; if (beard) f += F.milkBeard; if (dogSack) f += F.dogSack; if (dark) f += F.dark; if (groomed) f += F.groomed; if (party) f += F.party;
  return clamp(f);
}
/** Шанс, что человек не поверит, хотя ты стоял как вкопанный. */
export function failOf(fit, { doubt = 1, wary = false } = {}) {
  const V = CFG.visit;
  return min(V.failCap, V.failMax * (1 - fit) ** V.failPow * doubt * (wary ? V.waryK : 1));
}
/** Бубенцы за один удачный «замри». */
export function payOf({ style = 1, times = 0, dares = 0, decor = 0, people = 1, size = 1, first = false }) {
  const P = CFG.pay, fresh = P.fresh[min(times, P.fresh.length - 1)];
  return round(P.base * style * fresh * (1 + P.dare * dares) * (1 + P.decor * decor) * (1 + P.crowd * (people - 1)) * (size === 2 ? 1 + P.huge : 1)) + (first ? P.first : 0);
}
/** Сколько пунктов тревоги добавит звук этому человеку. d — путь звука, м. */
export const heardOf = (loud, d, ear) => CFG.noise.gain * loud * ear * max(0, 1 - d / CFG.noise.range);
/** Догадка: складываем улики. Возвращает { best, sure, points } — sure, если лидер один. */
export function guess(who, seen) {
  const pts = Object.fromEntries(Object.keys(GIFTS[who].options).map((k) => [k, 0]));
  for (const c of CLUES) if (c.who === who && seen.has(c.id)) for (const [k, v] of Object.entries(c.points)) pts[k] += v;
  const top = Object.entries(pts).sort((a, b) => b[1] - a[1]);
  return { best: top[0][0], sure: top[0][1] > top[1][1], points: pts };
}
/** Звёзды: положил хоть что-то — одна, угадал — ещё одна, угадал и завернул — третья. Уголь — всегда одна: это выбор, а не ошибка. */
export const starsOf = (who, gift, wrapped) => (gift === GIFTS[who].truth ? CFG.gift.right + (wrapped ? CFG.gift.wrapped : 0) : CFG.gift.any);

const THING = Object.fromEntries([...GRAB.map((g) => [g.id, { ...g, kind: 'grab' }])]);
const LIVING = Object.fromEntries(LIVE.map((g) => [g.id, g]));
const FURNITURE = Object.fromEntries(FURN.map(([id, zone, x, z]) => [id, { id, zone, x, z, y: 0.8 }]));
/** Где лежит то, на что показывает маркер или улика. */
export function placeOf(id) {
  const t = LIVING[id] || THING[id]; if (t) return at(t.zone, t.x, t.z, t.y);
  if (TARGETS[id]) { const [z, x, y, zz] = TARGETS[id]; return at(z, x, zz, y); }
  const s = SPOTS.find((q) => q.id === id); if (s) return at(s.zone, s.x, s.z);
  const f = FURNITURE[id]; if (f) return at(f.zone, f.x, f.z, f.y);
  const p = portal(id); if (p) return at(p.a, ...p.p);
  return ZONES[id] ? center(id) : null;
}
const NOT_WORLD = new Set(['task.start', 'task.progress', 'task.done', 'task.retry', 'task.all']);
/** Условие задания: все поля m совпали (список — любой из), min — не меньше. */
export function matches(d, e) {
  for (const [k, v] of Object.entries(d.m || {})) {
    const x = e[k];
    if (Array.isArray(x)) { if (!(Array.isArray(v) ? v.some((q) => x.includes(q)) : x.includes(v))) return false; }
    else if (Array.isArray(v) ? !v.includes(x) : x !== v) return false;
  }
  for (const [k, v] of Object.entries(d.min || {})) if (!((e[k] ?? 0) >= v)) return false;
  return true;
}
export const levelCurve = (n) => CFG.level.base + CFG.level.step * n;

/* ═════════ Ядро ═════════ */
export function createCore({ bus, seed = 1, save = {} }) {
  const rnd = mulberry32(seed), between = ([a, b]) => a + (b - a) * rnd();
  const S = {
    now: 0, pos: at('roof', 1.8, 8), yaw: -90, pitch: 0, zone: 'roof', last: null, v: 0, turn: 0,
    belly: save.belly ?? CFG.belly.start, held: null, sack: [], decor: [...(save.decor || [])], beardUntil: 0, groomUntil: 0, styleUntil: 0, luckyUntil: 0,
    soot: 0, walked: 0, stepAt: 0, creakAt: 0, traces: [], journal: save.journal || 0, traps: new Set(save.traps || []),
    keys: new Set(save.keys || []), world: {}, quiet: new Set(save.quiet || []), dark: false, broken: new Set(), slip: {}, once: new Set(), pushed: new Set(save.pushed || []),
    clues: new Set(save.clues || []), finds: new Set(save.finds || []), gifts: { ...(save.gifts || {}) }, loose: {},
    bells: save.bells || 0, cheer: 0, catalog: new Set(save.catalog || []), owned: new Set(save.owned || SHOP.filter((x) => !x.price).map((x) => x.id)), wear: { ...(save.wear || {}) },
    visit: null, quietUntil: 0, restUntil: 0, snaps: save.snaps || 0, row: 0, ready: !(!(save.done || []).includes('statue')), outs: 0, noisePos: null, lastNoise: -1e9, home: false, pole: false, game: null, chains: [], did: {}, stat: { ok: 0, bust: 0, empty: 0, vanish: 0, dares: 0, freezeSec: 0, bells: 0, warn: Infinity },
    eaten: {}, bustUntil: 0, elves: [], toyWork: 0, nofail: !!save.nofail, chapter: save.chapter || 1, unlockAll: !!save.unlockAll, over: false, tutorial: !(save.done || []).includes('statue'),
  };
  const level = createLevel(levelCurve, save.level || {});
  const people = {};
  for (const [id, d] of Object.entries(PEOPLE)) people[id] = { id, d, pos: at(...d.home), heard: 0, heardAt: null, lastUp: -1e9, wary: 0, busy: 0, turns: save.turns?.[id] || 0, seen: { ...(save.seen?.[id] || {}) }, vanished: false, walk: null, job: null };
  const dog = { pos: at(...DOG.home), heard: 0, loyal: 0, inSack: false, barkAt: 0, noisy: 0 };
  for (let i = 0; i < CFG.elves.count; i++) S.elves.push({ id: 'elf-' + (i + 1), phase: rnd() * 4, seen: false, seenAt: -1e9, pos: at('factory', 107 + 2.1 * i, i % 2 ? 10.4 : 13.6) });

  const emit = (kind, data = {}) => bus.emit(kind, { t: S.now, by: 'core', ...data });
  const size = () => sizeOf(S.belly);
  const loc = () => (S.zone ? ZONES[S.zone].loc : 'house');
  const meter = () => max(0, ...Object.values(people).map((p) => p.heard));
  const isQuiet = () => meter() < CFG.noise.calm;
  const open = () => { const k = new Set(S.keys); if (S.unlockAll) for (const p of PORTALS) if (p.lock) k.add(p.lock); return k; };
  const pay = (n, why) => { if (S.now < S.luckyUntil) n *= 2; if (n <= 0) return; S.bells += n; S.cheer += n * CFG.pay.cheer; S.stat.bells += n; emit('money', { n, total: S.bells, why }); if (level.add(n * CFG.pay.cheer)) emit('level', { level: level.level }); };
  const heldTags = () => (S.held ? S.held.tags : []);

  /* ── задания ── */
  let tasks, offs = [];
  const makeTasks = (done) => {
    offs.forEach((f) => f()); offs = [];
    const port = { emit: bus.emit, on: (k, f) => { const off = bus.on(k, f); offs.push(off); return off; } };
    tasks = createTasks(TASKS.map((d) => ({ ...d, title: d.title[0], match: (e) => (!e.replay || e.replay === d.id) && matches(d, e), distinct: d.distinct ? (e) => e[d.distinct] : undefined })), port, { slots: CFG.taskSlots, done });
  };
  makeTasks(save.done || []);
  /** Всё, что игрок делает, — событие act: { verb, id, tag, zone, target, size, quiet, out }. Разные дела помним, чтобы зачесть заданию, которое открылось позже. */
  const past = new Map((save.past || []).map((e, i) => ['save' + i, e]));
  const remember = (e) => { const key = [e.kind, e.verb, e.id, e.who, e.key, e.spot, e.target, e.zone].join('|'); past.set(key, e); };
  /** В сохранение — по одному делу каждого вида и только то, что ещё пригодится. */
  const pastLeft = () => [...new Map([...past.values()].filter((e) => TASKS.some((d) => d.past && !tasks.isDone(d.id) && e.kind === d.on && matches(d, e))).map((e) => [[e.kind, e.verb, e.id, e.who, e.key, e.spot, e.target, e.size].join('|'), e])).values()];
  const act = (verb, d = {}) => { const e = emit('act', { verb, zone: S.zone, size: size(), quiet: isQuiet(), out: S.zone ? ZONES[S.zone].out : false, ...d }); S.did[verb] = (S.did[verb] || 0) + 1; return e; };
  bus.on('*', (e) => { if (!e.replay && ['act', 'clue', 'gift', 'visit.ok', 'visit.key'].includes(e.kind)) remember(e); });
  bus.on('task.start', (e) => {
    const d = TASKS.find((x) => x.id === e.id);
    if (d.start) runChain(d.start);
    if (d.past) for (const p of [...past.values()]) if (p.kind === d.on && !tasks.isDone(d.id)) { const { kind, ...rest } = p; if (matches(d, p)) bus.emit(kind, { ...rest, replay: d.id }); }
  });
  bus.on('task.done', (e) => {
    const d = TASKS.find((x) => x.id === e.id);
    pay(d.reward, 'task');
    if (d.id === 'gift-mia') { S.keys.add('pole'); emit('open', { key: 'pole' }); }
    if (d.id === 'statue') S.tutorial = false;
    const left = TASKS.find((x) => !tasks.isDone(x.id)); const ch = left ? left.ch : 5;
    if (ch !== S.chapter) { S.chapter = ch; emit('chapter', { n: ch, clock: CHAPTERS[ch].clock, text: CHAPTERS[ch].t }); }
    if (d.id === 'finale') { S.over = true; emit('morning', { photos: album() }); }
  });

  /* ── шум ── */
  function noise(loud, pos = S.pos, why = '') {
    if (loud <= 0 || !pos) return;
    const zone = zoneAt(pos) || S.zone; S.lastNoise = S.now;
    if (loud >= 0.9 && !S.tutorial && tasks.active().some((t) => TASKS.find((x) => x.id === t.id).type === 'freeze')) S.restUntil = S.now;      // гонг ударил сам, и дело как раз «замри»: ждать нечего
    if (!zone || ZONES[zone].loc !== 'house') return;           // на полюсе шуметь можно
    const cover = (S.world.tv && (zone === 'living' || zone === 'foyer')) || (S.world.dryer && (zone === 'mudroom' || zone === 'kitchen')) ? CFG.noise.tv : 1;
    for (const p of Object.values(people)) {
      if (p.job === 'visit' && S.visit?.phase !== 'rise') continue;
      const here = zoneAt(p.pos) || p.d.home[0]; let d = soundPath(pos, p.pos, zone, here);
      if (p.busy > S.now && d > CFG.visit.busyNear) continue;
      if (p.d.outside && !ZONES[zone].out && loud < 0.9) continue;
      let k = heardOf(loud * cover, d, p.d.ear) * (wanted(p.id) ? V.wanted.ear : 1);
      if (S.now < S.quietUntil) k *= CFG.visit.restGain;
      if (S.world.boiler) k *= 0.85;
      if (k > 0) { p.heard = min(100, p.heard + k); p.heardAt = [...pos]; }
    }
    if (!dog.inSack && dog.loyal < S.now) { dog.heard = min(100, dog.heard + heardOf(loud * cover, soundPath(pos, dog.pos, zone, zoneAt(dog.pos) || 'foyer'), 1.1)); dog.at = [...pos]; }
    if (loud >= 0.1) emit('din', { loud, pos, why });
  }

  /* ── визит ── */
  const V = CFG.visit;
  const hurry = (p, to) => { const d = soundPath(p.pos, to, zoneAt(p.pos) || p.d.home[0], zoneAt(to) || p.d.home[0]); return clamp((d === Infinity ? 0 : d) / V.eta, ...V.speed); };
  /** Ждёт ли этого человека задание: тогда он встаёт охотнее. */
  const wanted = (id) => tasks.active().some((t) => { const d = TASKS.find((x) => x.id === t.id); return d.type === 'freeze' && (!d.m.who || d.m.who === id) && (!d.m.key || PEOPLE[id].turns.some((q) => q.key === d.m.key)); });
  const goTo = (p, to, why, speed = hurry(p, to)) => { p.walk = { to, at: S.now }; emit('do.go', { npc: p.id, to, why, speed }); };
  const sight = (p) => { if (p.id === 'walt' && S.zone === 'radio') return true; const z = zoneAt(p.pos); if (abs(p.pos[1] - S.pos[1]) > V.level) return false; return !!z && !!S.zone && canSee(z, S.zone) && dist(p.pos, S.pos) < V.near + (z === S.zone ? 1.5 : 0) && !hiddenAt(S.pos, size()); };
  /** Подойти ближе, чтобы тыкать в живот. С балкона луч только шарит: разглядывать спускаются вниз. */
  const approach = (p) => goTo(p, near(), 'stare');
  const near = () => { // ближайшая точка перед игроком, куда встать с фонариком
    const q = ZONES[S.zone]; let best = null; for (const a of [0, 60, -60, 120, -120, 180]) { const r = (S.yaw + a) * PI / 180, p = [S.pos[0] + Math.sin(r) * 1.4, S.pos[1], S.pos[2] + Math.cos(r) * 1.4]; if (p[0] > q.x0 + 0.3 && p[0] < q.x1 - 0.3 && p[2] > q.z0 + 0.3 && p[2] < q.z1 - 0.3) { best = p; break; } } return best || [...S.pos];
  };
  const canCome = (p, zone) => zone && ZONES[zone].loc === 'house' && !['roof', 'groof'].includes(zone) && (zone !== 'treehouse' || p.id === 'mia') && (zone !== 'radio' || p.id === 'walt') && (p.d.outside ? ['front', 'street', 'doug', 'east'].includes(zone) : !['street', 'doug'].includes(zone));
  function startVisit(p, pos, how) {
    const zone = zoneAt(pos); if (!canCome(p, zone)) { p.heard = 0; return false; }
    S.visit = { lead: p.id, who: [p.id], phase: how === 'meet' ? 'tell' : 'rise', since: S.now, until: S.now + (how === 'meet' ? V.meetWarn : V.rise), born: S.now, how, to: [...pos], beat: 0, beats: p.d.beats, dares: 0, doubt: 0, froze: 0, seen: false, crowdAt: S.now, soft: S.row >= 2 };
    if (S.visit.soft) S.visit.beats = max(1, Math.ceil(p.d.beats / 2));      // попался дважды подряд — третий раз вдвое короче и снисходительнее
    p.job = 'visit'; p.lastUp = S.now; p.heard = 0;
    emit('visit.rise', { who: p.id, zone, how }); emit('do.light', { zone: p.d.home[0], on: true });
    return true;
  }
  const join = (p) => { const v = S.visit; v.who.push(p.id); v.beats = min(5, v.beats + 1); p.job = 'visit'; p.lastUp = S.now; p.heard = 0; goTo(p, near(), 'join'); emit('visit.join', { who: p.id, n: v.who.length }); };
  const state = () => ({ held: heldTags(), decor: S.decor.length, size: size(), bitten: heldTags().some((t) => t === 'cookie' || t === 'gingerpart' || t === 'pizza'), beard: S.now < S.beardUntil, dogSack: S.sack.some((x) => x.id === 'biscuit'), dark: S.dark, groomed: S.now < S.groomUntil, party: !!S.world.confetti });
  const judge = () => { // пересчитать место и веру: перед каждым взглядом заново — позу можно исправить за спиной
    const v = S.visit; v.spot = spotAt(S.pos, S.zone); v.fit = fitOf(v.spot, state());
    const lead = v.who.map((id) => people[id]).reduce((a, b) => (b.d.doubt > a.d.doubt ? b : a)); v.fail = failOf(v.fit, { doubt: lead.d.doubt, wary: S.now < lead.wary });
    if (S.tutorial || S.nofail) v.fail = 0;
    v.posed = v.spot.prop ? heldTags().includes(v.spot.prop) : !v.spot.plain;
  };
  const look = (first) => {
    const v = S.visit; v.beat++; v.phase = 'look'; v.since = S.now; v.until = S.now + between(V.look);
    v.grace = S.now + (first ? V.grace - CFG.belly.jiggle[size()] : V.regrace); v.anchor = null;
    v.zoneNow = S.zone;
    if (first) { v.seen = true; S.stat.warn = min(S.stat.warn, S.now - v.born); for (const id of v.who) people[id].turnedTo = S.now; }
    judge();
    emit(first ? 'visit.beam' : 'visit.look', { who: v.who, spot: v.spot.id, fit: v.fit, fail: v.fail, beat: v.beat, of: v.beats, doubt: v.doubt });
    if (!first && v.pose && S.v < V.still) { // сменил позу за спиной
      const moved = flat(v.pose.pos, S.pos) > V.dareMove || abs(wrap(v.pose.yaw - S.yaw)) > V.dareTurn || v.pose.held !== (S.held?.id || null) || v.pose.decor !== S.decor.length;
      if (moved && v.dares < V.dareMax) { v.dares++; S.stat.dares++; v.doubt += S.tutorial ? 0 : V.dareDoubt; emit('visit.dare', { n: v.dares, spot: v.spot.id }); }
    }
  };
  const away = () => { const v = S.visit; v.phase = 'away'; v.since = S.now; v.until = S.now + between(V.away) * (v.who.length > 1 ? 0.85 : 1); v.pose = { pos: [...S.pos], yaw: S.yaw, held: S.held?.id || null, decor: S.decor.length }; emit('visit.away', { who: v.who, until: v.until, doubt: v.doubt }); };
  function endVisit(rest = true) {
    const v = S.visit; if (!v) return;
    for (const id of v.who) { const p = people[id]; p.job = null; p.heard = 0; goTo(p, at(...p.d.home), 'home'); }
    S.visit = null; S.quietUntil = S.now + (rest ? V.rest : 4); if (rest) S.restUntil = S.now + V.rest;
    for (const p of Object.values(people)) p.heard = min(p.heard, 20);
    emit('visit.end', {});
  }
  function believed() {
    const v = S.visit, first = v.posed && !S.catalog.has(v.spot.id), n = v.who.length; let bells = 0, times = 0;
    for (const id of v.who) times = max(times, people[id].seen[v.spot.id] || 0);
    bells = payOf({ style: v.spot.style + (S.now < S.styleUntil ? 1 : 0), times, dares: v.dares, decor: S.decor.length, people: n, size: size(), first });
    if (first) { S.catalog.add(v.spot.id); emit('catalog', { spot: v.spot.id, n: S.catalog.size, of: SPOTS.length }); }
    S.row = 0; if (S.snaps) { S.snaps--; emit('snap', { n: S.snaps, of: CFG.bust.snaps, why: 'ok' }); }      // поверила — снимок стёрла
    S.stat.ok++; S.stat.freezeSec += S.now - v.beamAt;
    const e = { who: v.who, fresh: first || S.catalog.size === SPOTS.length, zone: S.zone, spot: v.spot.id, posed: v.posed, n, size: size(), dares: v.dares, bells, fit: v.fit };
    for (const id of v.who) {
      const p = people[id], talk = p.d.turns.filter((q) => !q.key), gift = p.d.turns.find((q) => q.key && !S.keys.has(q.key) && wants(q.when)); // ключ вешают, когда он нужен: это сцена задания, а не случайность в первой главе
      const turn = gift || talk[min(p.turns, talk.length - 1)], fresh = !!gift || p.turns < talk.length; p.seen[v.spot.id] = (p.seen[v.spot.id] || 0) + 1; if (!gift) p.turns++;
      emit('do.say', { npc: id, text: v.spot.line && id === v.lead && !fresh ? v.spot.line : turn.say });
      if (turn.hang && S.decor.length < CFG.decor.max) { S.decor.push(turn.hang); emit('visit.hang', { who: id, what: turn.hang }); }
      if (turn.clue && !S.clues.has(turn.clue)) see(turn.clue);
      if (turn.key && !S.keys.has(turn.key)) { S.keys.add(turn.key); emit('visit.key', { who: id, key: turn.key }); }
    }
    pay(bells, 'freeze'); emit('visit.ok', e);
    const carry = v.who.includes('greg') && ['living', 'foyer', 'dining'].includes(S.zone) && (wants('moving') || people.greg.turns === 3) ? ['greg', 'garage', [18.6, 9.6]]
      : v.who.includes('doug') && S.zone === 'front' && (wants('hot') || people.doug.turns === 3) ? ['doug', 'doug', [37.6, 16.6]] : null;
    if (carry) { v.phase = 'carry'; v.since = S.now; v.until = S.now + 7; v.carry = carry; v.ride = 0; emit('visit.carry', { who: carry[0], to: carry[1] }); emit('do.carry', { npc: carry[0], to: at(carry[1], ...carry[2]), sec: 6 }); return; }
    endVisit();
  }
  const wants = (id) => tasks.active().some((t) => t.id === id);
  function busted(why) {
    const v = S.visit, id = v.lead, p = people[id], kid = !!p.d.kid;
    v.phase = 'bust'; v.since = S.now; v.until = S.now + (kid ? V.show.mia : V.show.adult); S.bustUntil = v.until; S.stat.bust++;
    for (const q of v.who) people[q].wary = S.now + V.wary;
    trace('beard hair'); S.snaps = min(CFG.bust.snaps, S.snaps + 1); S.row++; emit('snap', { n: S.snaps, of: CFG.bust.snaps, why: 'bust' }); if (S.game) S.game = null;
    emit('visit.bust', { who: id, why, kid, spot: v.spot?.id }); emit('do.say', { npc: id, text: p.d.bust });
    if (!kid) emit('do.anim', { npc: id, name: 'vacuum' });
  }
  function tickVisit(dt) {
    const v = S.visit;
    if (!v) {
      if (S.now < S.bustUntil || !S.zone || loc() !== 'house') return;
      if (!S.ready || S.now < S.restUntil) { for (const p of Object.values(people)) p.heard = min(p.heard, CFG.noise.wake - 6); return; }      // дал осмотреться после трубы и отдышаться после визита: ворочаются, но не встают
      for (const p of Object.values(people)) if (!p.job && p.busy < S.now && zoneAt(p.pos) === S.zone && wanted(p.id)) { p.heard = min(100, p.heard + (V.wanted.same + CFG.noise.decay) * dt); p.heardAt = [...S.pos]; }
      const up = Object.values(people).filter((p) => p.heard >= CFG.noise.wake && (S.now - p.lastUp > (wanted(p.id) ? V.wanted.again : V.again) || p.heard >= 99) && !p.job).sort((a, b) => b.heard - a.heard)[0];
      if (up) { if (!startVisit(up, up.heardAt || S.pos, 'noise')) up.heard = 0; return; }
      for (const p of Object.values(people)) if (p.job === 'round' && sight(p) && zoneAt(p.pos) === S.zone && S.now - (p.metAt || -1e9) > V.again) { p.metAt = S.now; startVisit(p, S.pos, 'meet'); return; }
      return;
    }
    const lead = people[v.lead];
    if (['rise', 'come', 'search', 'look', 'away'].includes(v.phase) && v.who.length < 3 && S.now - v.crowdAt < V.crowd + 12) for (const p of Object.values(people)) if (p.heard >= CFG.noise.wake && !v.who.includes(p.id) && !p.job && canCome(p, S.zone)) { join(p); break; }
    switch (v.phase) {
      case 'rise': if (S.now >= v.until) { v.phase = 'come'; v.since = S.now; v.until = S.now + V.timeout; goTo(lead, v.to, 'check'); emit('visit.come', { who: v.lead, to: v.to }); } break;
      case 'tell': if (S.now >= v.until) { if (sight(lead)) { v.beamAt = S.now; look(true); } else endVisit(false); } break;
      case 'come':
        if (S.now - v.born >= V.warn && sight(lead)) { v.beamAt = S.now; approach(lead); look(true); break; }
        if (dist(lead.pos, v.to) < 1 || S.now >= v.until) { v.phase = 'search'; v.since = S.now; v.until = S.now + V.search; emit('visit.search', { who: v.lead }); }
        break;
      case 'search':
        if (S.now - v.born >= V.warn && sight(lead)) { v.beamAt = S.now; approach(lead); look(true); break; }
        if (S.now >= v.until) { S.stat.empty++; emit('visit.empty', { who: v.lead }); endVisit(); }
        break;
      case 'look': {
        if (v.wait) v.until += dt;      // режиссёр держит взгляд, пока человек идёт к тебе; шевелиться всё равно нельзя
        if (S.now >= v.grace) {
          if (!v.anchor) v.anchor = { yaw: S.yaw, lo: 0, hi: 0 };
          const walks = S.v > V.still, A = v.anchor, d = wrap(S.yaw - A.yaw), lo = min(A.lo, d), hi = max(A.hi, d), turns = hi - lo > 2 * V.free; // весь размах взгляда, а не отход от случайной точки
          if (!turns) { A.lo = lo; A.hi = hi; }
          if (walks) v.doubt += V.moveDoubt * dt * clamp(S.v / 1.2, 0.5, 1.6) * (v.soft ? 0.5 : 1); else if (turns) v.doubt += V.turnDoubt * dt * (v.soft ? 0.5 : 1); else { v.doubt = max(0, v.doubt - V.calmDown * dt); v.froze += dt; }
          if (S.tutorial || S.nofail) v.doubt = min(v.doubt, 0.9);
          if (v.doubt >= 1) { busted('moved'); break; }
        }
        if (S.now >= v.until) { if (v.beat < v.beats) away(); else believed(); }
        break; }
      case 'away':
        // исчез, пока отвернулись
        if (S.now >= v.until && !sight(lead) && (S.zone !== v.zoneNow || hiddenAt(S.pos, size()))) { const p = lead; S.stat.vanish++; const n = p.vanished ? 0 : V.vanish; p.vanished = true; pay(n, 'vanish'); emit('visit.vanish', { who: v.lead }); endVisit(); break; }
        if (S.now >= v.until) look(false);
        break;
      case 'carry':
        if (v.ride < 3 && S.now - v.since > 1 + v.ride * 2) { emit('visit.ride', { who: v.carry[0], n: v.ride }); emit('do.say', { npc: v.carry[0], text: RIDE[v.carry[0]][v.ride] }); v.ride++; }
        if (S.now >= v.until) { emit('do.teleport', { to: at(v.carry[1], ...v.carry[2]), why: 'carry' }); act('carried', { id: v.carry[1] }); endVisit(); } break;
      case 'bust': if (S.now >= v.until) { const kid = !!lead.d.kid, out = S.snaps >= CFG.bust.snaps; if (kid) { S.journal++; emit('journal', { n: S.journal, why: 'selfie: only a belly' }); } emit('bust.end', { kid, out }); endVisit(); if (out) { S.snaps = 0; S.row = 0; S.outs++; S.soot = CFG.soot.steps; emit('snap', { n: 0, of: CFG.bust.snaps, why: 'out' }); emit('do.teleport', { to: at('living', 1.4, 8), why: 'out' }); } } break;      // третий снимок — вон из дома через трубу; дела и подарки остаются
    }
  }

  /* ── распорядок и пёс ── */
  let routineAt = 0;
  function tickRoutine() {
    const m = (S.now / 60) % LOOP, prev = routineAt; routineAt = m;
    for (const [minute, who, zone, x, z, sec, , ru] of ROUTINE) {
      const p = people[who]; if (!(prev <= minute && m > minute) && !(prev > m && minute < m)) continue;
      if (p.job || p.busy > S.now || (S.visit && S.visit.who.includes(who)) || S.tutorial) continue;
      p.job = 'round'; p.roundEnd = S.now + sec + 14; goTo(p, at(zone, x, z), 'round', 1.1); emit('round', { who, zone, ru });
    }
    for (const p of Object.values(people)) if (p.job === 'round' && S.now >= p.roundEnd) { p.job = null; goTo(p, at(...p.d.home), 'home', 1.1); if (p.id === 'mia') inspect(p.pos); }
  }
  function inspect(pos) { // Мия собирает следы там, где побывала
    const z = zoneAt(pos), found = S.traces.filter((t) => t.zone === z || dist(t.pos, pos) < 5); if (!found.length) return;
    S.traces = S.traces.filter((t) => !found.includes(t)); addJournal(min(3, found.length), found[0].what);
  }
  function addJournal(n, why) {
    S.journal += n; emit('journal', { n: S.journal, why });
    TRAPS.forEach((t, i) => { if (S.journal >= CFG.journal[i] && !S.traps.has(t.id)) { S.traps.add(t.id); emit('trap.set', { id: t.id, text: t.text }); } });
  }
  function trace(what) { if (S.zone && !ZONES[S.zone].out && loc() === 'house') { S.traces.push({ what, zone: S.zone, pos: [...S.pos], t: S.now }); if (S.traces.length > 60) S.traces.shift(); emit('trace', { what, pos: S.pos }); } }
  function tickDog(dt) {
    dog.heard = max(0, dog.heard - CFG.noise.decay * dt);
    if (dog.inSack) { dog.pos = S.pos; return; }
    if (dog.heard >= DOG.hears && S.now > dog.barkAt && dog.loyal < S.now && loc() === 'house') {
      dog.barkAt = S.now + 40; dog.heard = 0; emit('do.go', { npc: 'biscuit', to: dog.at, why: 'sniff', speed: DOG.speed }); emit('dog.bark', {}); noise(DOG.bark, dog.at, 'bark');
    }
  }

  /* ── действия LIVE и CHAINS ── */
  function runChain(id) {
    if (S.chains.some((c) => c.id === id)) return false;
    S.chains.push({ id, i: 0, at: S.now + CHAINS[id].steps[0].after }); emit('chain.start', { id }); return true;
  }
  function tickChains() {
    for (const c of [...S.chains]) while (S.now >= c.at) {
      const st = CHAINS[c.id].steps[c.i]; for (const f of st.fx) fx(f, c.pos);
      emit('chain.step', { id: c.id, i: c.i, see: st.see }); c.i++;
      if (c.i >= CHAINS[c.id].steps.length) { S.chains.splice(S.chains.indexOf(c), 1); emit('chain.end', { id: c.id }); break; }
      c.at += CHAINS[c.id].steps[c.i].after;
    }
  }
  const CHAIN_AT = { vacuum: ['living', 5, 7], toaster: ['kitchen', 10, 1], popcorn: ['kitchen', 11, 1], foam: ['mudroom', 13, 2.6], marbles: ['landing', 9, 9], waltz: ['walt', 13, 6], gong: ['dining', 0.6, 3.4], nut: ['landing', 9, 8], alarm: ['parents', 13.6, 8], radio: ['radio', 2.5, 11], snowslide: ['front', 6, 13], ice: ['patio', 16.4, 2.6], blackout: ['doug', 41, 11], mail: ['mail', 138, 12], cocoa: ['plaza', 120, 23], sneeze: ['stable', 94, 15] };
  function fx(cmd, pos) {
    const [op, a, b] = cmd.split(':'), chain = S.chains.at(-1);
    const from = pos || (chain && CHAIN_AT[chain.id] ? at(...CHAIN_AT[chain.id]) : S.pos);
    switch (op) {
      case 'noise': noise(+a, from, 'thing'); break;
      case 'set': S.world[a] = !S.world[a]; if (a === 'power') { S.dark = false; emit('do.dark', { on: false }); } if (a === 'gate') S.keys.add('opener'); emit('world', { key: a, on: S.world[a] }); break;
      case 'quiet': if (!S.quiet.has(a)) { S.quiet.add(a); emit('hush', { id: a }); } break;
      case 'light': S.world['light:' + a] = !S.world['light:' + a]; emit('do.light', { zone: a, on: S.world['light:' + a] }); break;
      case 'dark': S.dark = true; emit('do.dark', { on: true }); break;
      case 'slip': S.slip[a] = S.now + CFG.slip; emit('do.slip', { zone: a, until: S.slip[a] }); break;
      case 'busy': people[a].busy = S.now + +b; people[a].heard = 0; emit('do.anim', { npc: a, name: 'busy', sec: +b }); break;
      case 'call': if (!people[a].job) { people[a].heard = 100; people[a].heardAt = [...from]; } break;
      case 'all': for (const id of ['greg', 'denise', 'mia']) { people[id].heard = 100; people[id].busy = 0; people[id].heardAt = S.zone && ['living', 'foyer', 'dining'].includes(S.zone) ? [...S.pos] : at('living', 4.4, 8.4); } break;
      case 'bring': { const p = people[a]; if (wanted(a) && !p.job) { p.heard = 100; p.heardAt = S.zone === b ? [...S.pos] : center(b); break; } // его ждёт задание: идёт сразу с фонариком
        if (!p.job) { p.job = 'round'; p.roundEnd = S.now + 24; goTo(p, center(b), 'chain'); } break; }
      case 'fall': emit('do.fall', { npc: a }); break;
      case 'chain': runChain(a); break;
      case 'start': startGame(a); break;
      case 'burn': burn(+a, null); break;
      case 'eat': gain(+a); break;
      case 'find': if (!S.finds.has(a)) { S.finds.add(a); emit('find', { id: a, text: FINDS[a], n: S.finds.size, of: Object.keys(FINDS).length }); pay(2, 'find'); if (a === 'mirror') S.groomUntil = S.now + 60; } break;
      case 'fix': fix(); break;
      case 'give': S.keys.add(a); emit('open', { key: a }); break;
      case 'journal': addJournal(+a, 'false lead'); break;
      case 'style': S.styleUntil = S.now + 60; emit('style', {}); break;
      case 'dress': if (S.decor.length < CFG.decor.max) { S.decor.push('chain'); emit('visit.hang', { who: 'chain', what: 'trimmings' }); } break;
      case 'push': case 'once': break;
      default: throw new Error('fx: ' + cmd);
    }
  }
  function fix() { S.broken.clear(); S.eaten = {}; S.slip = {}; S.once.clear(); S.dark = false; const keep = {}; for (const k of ['gate']) if (S.world[k]) keep[k] = true; S.world = keep; emit('do.reset', {}); emit('reset', {}); }

  /* ── живот ── */
  function setBelly(v, id) {
    const a = size(); S.belly = clamp(v, 0, 100); const b = size();
    if (a !== b) { emit('belly', { size: b, from: a, value: S.belly }); if (b === 0) act('slimmed', { id }); }
  }
  const gain = (n) => setBelly(S.belly + n);
  const burn = (n, id) => setBelly(S.belly - n, id);

  /* ── вещи ── */
  const lookup = (id) => THING[id] || S.loose[id] || null;
  const inHand = (id) => { const t = lookup(id); S.held = { id, tags: t?.tags || [], food: t?.food || 0, mass: t?.mass || 0.5, mat: t?.mat, gift: t?.gift, wrapped: t?.wrapped }; };
  /** В руку. Руки одни: что держал — падает к ногам, подарок при этом остаётся на учёте. */
  const take = (id) => { if (S.held && S.held.id !== id) { const old = S.held.id; S.held = null; emit('do.drop', { id: old }); loose({ id: old }); } if (S.loose[id]) S.loose[id].where = 'hand'; inHand(id); };
  function see(id) { if (S.clues.has(id)) return; S.clues.add(id); const c = CLUES.find((x) => x.id === id); emit('clue', { id, who: c.who, text: c.text, sure: guess(c.who, S.clues).sure }); }
  /** Первый визит в обучении: не раньше, чем игрок осмотрелся и взялся за дело. */
  const stir = () => { S.ready = true; people.mia.heard = 100; people.mia.heardAt = [...S.pos]; };
  function eat(id) {
    const t = lookup(id); if (!t?.food) return false;
    gain(t.food); if (t.tags.includes('milk')) S.beardUntil = S.now + 30; if (t.tags.includes('pickle')) S.luckyUntil = S.now + CFG.lucky;
    noise(t.tags.includes('milk') ? 0.08 : t.tags.includes('cookie') ? (S.tutorial ? 0.95 : 0.3) : 0.15, S.pos, 'crunch'); trace('crumbs');
    if (S.tutorial && !S.visit) stir(); // сценарий первой минуты: печенье слышно на весь дом
    if (THING[id]) S.eaten[id] = S.now + CFG.belly.again;
    if (S.held?.id === id) S.held = null; act('eat', { id, tag: t.tags }); emit('do.eat', { id }); return true;
  }
  function startGame(id) { if (!S.game) { S.game = { id, g: GAMES[id](mulberry32(seed * 131 + round(S.now * 10)), { size: size() }), size: size() }; emit('game.start', { id }); } }
  const sackMass = () => S.sack.reduce((s, x) => s + (x.mass || 0.5), 0);
  function sackIn(id) {
    if (id === 'biscuit') { dog.inSack = true; dog.loyal = max(dog.loyal, S.now + 1); S.sack.push({ id, tags: ['dog'], mass: DOG.mass }); }
    else { const t = lookup(id); S.sack.push({ id, tags: [...(t?.tags || []), ...(t?.food ? ['food'] : [])], mass: t?.mass || 0.5, gift: t?.gift }); if (S.loose[id]) S.loose[id].where = 'sack'; }
    if (S.held?.id === id) S.held = null;
    act('sackin', { id, n: S.sack.length }); emit('sack', { n: S.sack.length, top: id });
    for (const m of SACK_MIX) { const a = S.sack.find((x) => x.tags.includes(m.a)), b = S.sack.find((x) => x !== a && x.tags.includes(m.b)); if (a && b && (a.id === id || b.id === id)) { emit('sack.mix', { a: a.id, b: b.id, text: [m.en, m.ru] }); if (m.noise) noise(m.noise, S.pos, 'sack'); if (m.dress) fx('dress'); if (m.eats && !b.gift) { S.sack.splice(S.sack.indexOf(b), 1); if (THING[b.id]) S.eaten[b.id] = S.now + CFG.belly.again; emit('do.eat', { id: b.id }); } } }
  }
  function sackOut() {
    const x = S.sack.pop(); if (!x) return null;
    if (x.id === 'biscuit') { dog.inSack = false; dog.pos = [...S.pos]; } else take(x.id);
    act('sackout', { id: x.id }); emit('do.sack', { out: x.id }); return x.id;
  }
  function dump() {
    const n = S.sack.length; if (!n) return 0;
    act('dump', { n }); noise(min(CFG.sack.dumpMax, CFG.sack.dump * n), S.pos, 'dump');
    for (const x of S.sack) { if (x.id === 'biscuit') { dog.inSack = false; dog.pos = [...S.pos]; act('sackout', { id: 'biscuit' }); } if (S.loose[x.id]) Object.assign(S.loose[x.id], { where: 'world', pos: [...S.pos], since: S.now }); }
    emit('do.sack', { dump: S.sack.map((x) => x.id) }); S.sack = []; return n;
  }
  /** Достать подарок из мешка по письму: из четырёх силуэтов выбираешь сам. bench и pole — только после того, как смастерил или забрал. */
  function pick(who, gift) {
    if (gift !== 'coal' && !GIFTS[who].options[gift]) return null;
    const id = `gift:${who}:${gift}`; S.loose[id] = { id, tags: ['gift'], mass: 1.5, mat: 'paper', gift: { who, gift }, wrapped: false, where: 'hand', pos: [...S.pos], since: S.now };
    take(id); emit('gift.pick', { who, gift, from: gift === 'coal' ? 'sack' : GIFTS[who].options[gift][0] }); return id;
  }
  function wrapUp() { const t = S.held && S.loose[S.held.id]; if (t?.gift) { t.wrapped = true; S.held.wrapped = true; emit('gift.wrap', t.gift); return true; } return false; }
  function place(id, target) {
    const t = lookup(id); if (S.held?.id === id) S.held = null;
    act('place', { id, tag: t?.tags || [], target });
    if (t?.gift) {
      const who = Object.keys(GIFTS).find((w) => (w === t.gift.who || t.gift.gift === 'coal') && GIFTS[w].spots.includes(target)) || Object.keys(GIFTS).find((w) => GIFTS[w].spots.includes(target) && target !== 'under-tree');
      if (who) { const wrong = who !== t.gift.who && t.gift.gift !== 'coal'; const gift = wrong ? Object.keys(GIFTS[who].options).find((k) => k !== GIFTS[who].truth) : t.gift.gift; t.where = 'placed'; t.target = target; S.gifts[who] = { gift, wrapped: !!t.wrapped, stars: starsOf(who, gift, t.wrapped), target }; emit('gift', { who, gift, right: gift === GIFTS[who].truth, coal: gift === 'coal', stars: S.gifts[who].stars, wrapped: !!t.wrapped, target }); return; }
      Object.assign(t, { where: 'world', pos: [...S.pos], since: S.now });
    }
  }
  function tickFood() { // еда не кончается: иначе задание про молоко можно запороть навсегда
    for (const [id, t] of Object.entries(S.eaten)) if (S.now > t && dist(placeOf(id), S.pos) > 3) { delete S.eaten[id]; emit('do.spawn', { id, at: placeOf(id) }); }
  }
  function tickLoose() { // подарок не теряется: забыл — мешок сам его проглотит
    for (const t of Object.values(S.loose)) if (t.where === 'world' && S.now - t.since > CFG.sack.lost && (dist(t.pos, S.pos) > CFG.sack.lostFar || t.pos[1] < -8)) { t.where = 'sack'; S.sack.push({ id: t.id, tags: t.tags, mass: t.mass, gift: t.gift }); emit('gift.back', { id: t.id }); emit('do.sack', { back: t.id }); }
  }
  const album = () => Object.fromEntries(Object.entries(S.gifts).map(([who, g]) => [who, { ...g, text: g.gift === 'coal' ? COAL_PHOTO[who] : GIFTS[who].options[g.gift].slice(3) }]));

  /* ── вход: события мира ── */
  const under = () => { const v = S.visit; if (v && v.phase === 'look' && S.now >= v.grace) { v.doubt += S.tutorial || S.nofail ? 0 : V.actDoubt; } };
  const busy = () => S.now < S.bustUntil || S.over;
  bus.on('grab', (e) => { if (e.by === 'core' || busy()) return; under(); take(e.id); if (S.tutorial && !S.visit && e.id === 'parcel-first') stir(); act('grab', { id: e.id, tag: lookup(e.id)?.tags || [] }); clueOf(e.id); if (e.id === 'code-note') { S.keys.add('code'); emit('open', { key: 'code' }); } if (e.id === 'jar-cookies-bait' && !S.quiet.has('trap3')) noise(0.5, S.pos, 'bait'); });
  bus.on('drop', (e) => { if (S.held?.id === e.id) S.held = null; loose(e); });
  bus.on('throw', (e) => { if (busy()) return; under(); const t = lookup(e.id); if (S.held?.id === e.id) S.held = null; act('throw', { id: e.id, tag: t?.tags || [] }); loose(e); });
  const loose = (e) => { const t = S.loose[e.id]; if (t && t.where !== 'placed') Object.assign(t, { where: 'world', pos: e.pos || [...S.pos], since: S.now }); };
  bus.on('land', (e) => { const t = S.loose[e.id]; if (t && t.where === 'world' && e.pos) t.pos = e.pos; });
  bus.on('noise', (e) => { if (e.by !== 'core' && !busy()) noise(e.loud, e.pos || S.pos, e.tag); });
  bus.on('break', (e) => { S.broken.add(e.id); });
  bus.on('jump', () => { under(); noise(0.12 * CFG.belly.step[size()], S.pos, 'jump'); });
  bus.on('place', (e) => { if (busy()) return; if (e.zone === 'sack' || e.target === 'sack') sackIn(e.id); else if (TARGETS[e.zone || e.target]) place(e.id, e.zone || e.target); });
  bus.on('rescue', () => { for (const t of Object.values(S.loose)) if (t.where === 'world') t.since = -1e9; });
  function clueOf(id) { for (const c of CLUES) if (c.thing === id) see(c.id); }
  bus.on('use', (e) => {
    if (e.by === 'core' || busy() || e.on === false) return; under();
    if (e.id === 'sack') { e.dump ? dump() : sackOut(); return; }
    if (e.id === 'biscuit') { if (S.held && ['dogfood', 'meat', 'cookie'].some((t) => S.held.tags.includes(t))) { dog.loyal = S.now + DOG.loyal; const id = S.held.id; S.held = null; S.eaten[id] = S.now + CFG.belly.again; act('feed', { id }); emit('do.eat', { id }); } else act('pet', {}); return; }
    const t = LIVING[e.id];
    if (!t) { if (eat(e.id)) return; const g = lookup(e.id); if (g) { act('use', { id: e.id, tag: g.tags }); if (g.tags.includes('bell')) noise(0.5, S.pos, 'bell'); if (g.tags.includes('pan')) noise(0.95, S.pos, 'pan'); clueOf(e.id); } return; }
    const need = t.fx.find((f) => f.startsWith('push:')); if (need) { push(e.id); return; }
    if (t.fx.includes('once') && S.once.has(t.id)) { act('use', { id: t.id }); return; }
    S.once.add(t.id);
    act('use', { id: t.id }); clueOf(t.id);
    const pos = at(t.zone, t.x, t.z, t.y);
    for (const f of t.fx) { if (f.startsWith('burn:')) burn(+f.slice(5), t.id); else if (f.startsWith('chain:')) { if (runChain(f.slice(6))) S.chains.at(-1).pos = null; } else fx(f, pos); }
  });
  /** Толчок животом. Не хватает живота — отскакиваешь, и это тоже смешно. */
  function push(id) {
    const t = LIVING[id]; if (!t) { act('bump', { id }); return false; }
    const need = +(t.fx.find((f) => f.startsWith('push:')) || 'push:0').slice(5), s = size(), exact = ['valve', 'mail-chute', 'seat-belt'].includes(id);
    if (exact ? s !== need : s < need) { act('bump', { id }); noise(0.12, S.pos, 'bump'); emit('push.no', { id, need, size: s }); return false; }
    act('push', { id }); S.pushed.add(id); if (id === 'tool-cabinet') { S.keys.add('cabinet'); emit('open', { key: 'cabinet' }); }
    for (const f of t.fx) if (!f.startsWith('push')) fx(f, at(t.zone, t.x, t.z, t.y));
    return true;
  }
  bus.on('hit', (e) => { if (e.by === 'core' || busy()) return; under(); if (e.id === 'belly' || e.id === 'player') push(e.target); else act('hit', { id: e.target }); });

  /* ── кадр ── */
  function tick(now, w) {
    if (S.last === null) { S.last = now; S.now = now; routineAt = (now / 60) % LOOP; }
    const dt = max(0, now - S.last); S.last = now; S.now = now;
    const prev = S.pos, py = S.yaw, pz = S.zone;
    if (w) { S.pos = [...w.player]; S.yaw = w.yaw ?? S.yaw; S.pitch = w.pitch ?? S.pitch; for (const [id, p] of Object.entries(w.people || {})) if (people[id]) people[id].pos = [...p]; else if (id === 'biscuit' && !dog.inSack) dog.pos = [...p]; }
    if (dt <= 0) return;
    S.zone = zoneAt(S.pos) || pz;
    const step = flat(prev, S.pos), jumpy = step > 4; // телепорт — не шаги
    S.v = jumpy ? 0 : step / dt; S.turn = abs(wrap(S.yaw - py)) / dt;
    if (S.zone !== pz) act('enter', { id: S.zone, from: pz });
    if (!jumpy && !w?.air && step > 0 && loc() === 'house') steps(step);
    for (const p of Object.values(people)) p.heard = max(0, p.heard - CFG.noise.decay * dt);
    if (S.game) { const G = S.game; G.g.tick(now); if (G.g.noise) { noise(G.g.noise, S.pos, 'game'); G.g.noise = 0; } if (G.g.done) { S.game = null; if (G.id === 'wrap') wrapUp(); if (G.id === 'dance') burn(18, 'dance'); if (G.id === 'chimney') S.soot = CFG.soot.steps; pay(1, 'game'); emit('game.win', { id: G.id, size: G.size, score: G.g.score, tries: G.g.tries || 1 }); if (G.id === 'chimney' && S.tutorial && !tasks.isDone('statue')) { people.mia.heard = 100; people.mia.heardAt = at('living', 1.4, 8); } if (G.id === 'chimney') emit('do.teleport', { to: at('living', 1.4, 8), why: 'pop' }); } }
    tickChains(); tickVisit(dt); tickRoutine(); tickDog(dt); tickLoose(); tickFood(); tickClue(dt); tickElves(dt); tickAmbient(); tasks.tick(now);
  }
  function steps(d) {
    const N = CFG.noise, q = ZONES[S.zone], P = CFG.player, gait = S.v > (P.walk + P.run) / 2 ? 'run' : S.v > (P.sneak + P.walk) / 2 ? 'walk' : 'sneak';
    S.walked += d; const k = (N.floor[q.mat] || 1) * CFG.belly.step[size()] * (1 + N.decor * S.decor.length) * (S.wear.slippers ? 0.5 : 1);
    while (S.walked >= S.stepAt) { S.stepAt += N.stride; noise(N.step[gait] * k * (1 + sackMass() * N.sack), S.pos, 'step'); emit('step', { gait, soot: S.soot > 0 }); if (gait === 'run' && S.decor.length && rnd() < CFG.decor.runDrop) emit('decor.drop', { what: S.decor.pop() }); }
    if (q.mat === 'wood' && size() > 0 && S.walked >= S.creakAt) { S.creakAt = S.walked + N.creak.every * (0.6 + 0.8 * rnd()); if (gait !== 'sneak') noise(N.creak.loud * CFG.belly.step[size()], S.pos, 'creak'); }
    if (S.soot > 0 && S.walked >= (S.sootAt || 0)) { S.sootAt = S.walked + CFG.soot.gap; S.soot--; trace('sooty boot'); }
    for (const t of TRAPS) if (S.traps.has(t.id) && !(S.trapAt?.[t.id] > S.now) && S.zone === t.zone && hypot(S.pos[0] - t.x, S.pos[2] - t.z) < t.r && gait !== 'sneak') { (S.trapAt ??= {})[t.id] = S.now + 90; emit('trap', { id: t.id }); noise(t.loud, S.pos, 'trap'); }
    if (S.slip[S.zone] > S.now && gait === 'run' && rnd() < 0.02) emit('slip', { who: 'player' });
  }
  /** Скучно не бывает: давно ничего не происходило — случай из AMBIENT, каждый раз другой. */
  const deck = []; let funAt = 0;
  bus.on('*', (e) => { if (e.by === 'player' && e.kind !== 'look' || /^(visit|chain|clue|find|game|gift|elf|toy|task|dog|trap|push|stuck)/.test(e.kind)) funAt = S.now; });
  function tickAmbient() {
    if (S.now - funAt < CFG.bored || S.visit || S.game || S.now < S.bustUntil || S.tutorial || !S.zone) return;
    const q = ZONES[S.zone], fits = (a) => !(a.hush && S.quiet.has(a.hush)) && !(a.id === 'fetch' && dog.inSack) && (Array.isArray(a.where) ? a.where.includes(S.zone) : a.where === 'pole' ? q.loc === 'pole' : q.loc === 'house' && (a.where === 'out') === q.out);
    const pool = AMBIENT.filter(fits), next = pool.sort((a, b) => deck.lastIndexOf(a.id) - deck.lastIndexOf(b.id))[0]; if (!next) return;
    deck.push(next.id); if (deck.length > 40) deck.shift(); funAt = S.now;
    if (next.id === 'fetch') { emit('do.go', { npc: 'biscuit', to: [...S.pos], why: 'fetch', speed: DOG.speed }); }
    emit('ambient', { id: next.id, text: next.text, pos: [...S.pos] }); fx(next.fx, S.pos);
  }
  let gazeAt = null, gaze = 0;
  function tickClue(dt) { // посмотрел на улику вблизи — засчитано, брать не обязательно
    if (S.now < S.bustUntil) return;
    let best = null; const eye = [S.pos[0], S.pos[1] + CFG.player.eye, S.pos[2]];
    for (const c of CLUES) { if (!c.thing || S.clues.has(c.id)) continue; const p = placeOf(c.thing); if (abs(p[1] - S.pos[1]) > 2.6 || flat(p, S.pos) > CFG.clue.see || zoneAt(p) !== S.zone) continue; const da = abs(wrap(yawTo(eye, p) - S.yaw)), dp = abs(pitchTo(eye, p) - S.pitch); if (flat(p, S.pos) < 0.5 || hypot(da, dp) < CFG.clue.angle) best = c.id; }
    if (best && best === gazeAt) { gaze += dt; if (gaze >= CFG.clue.sec) { see(best); gazeAt = null; } } else { gazeAt = best; gaze = 0; }
  }
  /** Полюс: эльф двигается, только пока ты на него не смотришь. */
  function tickElves(dt) {
    if (loc() !== 'pole') { S.elves.forEach((e) => (e.seen = false)); return; }
    const E = CFG.elves, eye = S.pos; let working = 0, fresh = 0, view = 0;
    for (const e of S.elves) {
      const d = flat(eye, e.pos), seen = S.zone === zoneAt(e.pos) && d < E.far && abs(wrap(yawTo(eye, e.pos) - S.yaw)) < E.half;
      const moving = ((S.now + e.phase) % (E.moveSec + E.stillSec)) < E.moveSec;
      if (seen && !e.seen) { if (moving && S.now - e.seenAt > E.catch) { emit('elf.caught', { id: e.id }); fresh++; } }
      if (seen) { e.seenAt = S.now; view++; } else if (S.world.belt && S.zone && ['factory', 'mail', 'plaza', 'dorm', 'mrs', 'office'].includes(S.zone)) working++;
      e.seen = seen;
    }
    if (view !== S.inView) { S.inView = view; emit('elf.frozen', { n: view, fresh }); }
    S.toyWork += working * dt / E.work * (S.zone === 'factory' ? 1 : 0.4);
    while (S.toyWork >= 1) { S.toyWork--; emit('toy.made', {}); }
  }
  /** Проход через портал: мир говорит, куда лезет игрок; ядро — пустит ли. */
  function through(id, back = false) {
    const p = portal(id), how = pass(p, { size: size(), open: open(), back });
    if (how === 'no') { emit('stuck', { id, why: p.lock && !open().has(p.lock) ? 'lock' : size() < p.need ? 'thin' : 'wide' }); if (size() > p.max) noise(0.2, S.pos, 'stuck'); return how; }
    if (how === 'squeeze') { act('squeeze', { id }); noise(0.5, S.pos, 'pop'); }
    act('pass', { id }); if (p.kind === 'iron door') noise(0.3, S.pos, 'door'); if (id === 'chimney-down' || id === 'chimney-up') S.soot = CFG.soot.steps;
    return how;
  }

  return {
    state: S, people, dog, tick, open, place: placeOf,
    /** roof: игрок ещё на крыше — в трубу он полезет сам (startGame позовёт игра). */
    start({ roof = false } = {}) { tasks.start(); emit('pip', { text: 'start' }); if (S.tutorial && !roof) startGame('chimney'); },
    input(kind, value) { S.game?.g.input(kind, value, S.now); },
    leaveGame() { S.game = null; },
    through, pick, wrapUp, sackOut, dump, push, noise, runChain, fx,
    size, meter, level, album, tasks: () => tasks.active().map((t) => ({ ...t, def: TASKS.find((d) => d.id === t.id) })),
    done: () => tasks.done(), isDone: (id) => tasks.isDone(id),
    guess: (who) => guess(who, S.clues),
    slow: () => max(1 - CFG.sack.slowMax, 1 - sackMass() * CFG.sack.slow),
    phase: () => S.visit?.phase || null,
    buy(id) { const x = SHOP.find((q) => q.id === id); if (!x || S.owned.has(id) || S.bells < x.price) return false; S.bells -= x.price; S.owned.add(id); emit('buy', { id }); return true; },
    /** Чит «перейти к заданию»: всё до него — сделано. */
    goTask(id) { const i = TASKS.findIndex((t) => t.id === id); if (i < 0) return false; const need = new Set(TASKS.slice(0, i).map((t) => t.id)); S.tutorial = !need.has('statue'); S.ready = !S.tutorial; for (const k of ['pole', 'ring', 'iron', 'code', 'opener']) if (i > TASKS.findIndex((t) => t.id === ({ pole: 'gift-mia', ring: 'keys', iron: 'walt', code: 'iron', opener: 'valet' })[k])) S.keys.add(k); makeTasks([...need]); tasks.start(); emit('tasks.reset', { id }); return true; },
    save: () => ({ v: 1, done: tasks.done(), snaps: S.snaps, belly: S.belly, bells: S.bells, level: level.save(), keys: [...S.keys], clues: [...S.clues], finds: [...S.finds], gifts: S.gifts, catalog: [...S.catalog], decor: S.decor, journal: S.journal, traps: [...S.traps], quiet: [...S.quiet], pushed: [...S.pushed], owned: [...S.owned], wear: S.wear, chapter: S.chapter, past: pastLeft(), turns: Object.fromEntries(Object.values(people).map((p) => [p.id, p.turns])), seen: Object.fromEntries(Object.values(people).map((p) => [p.id, p.seen])) }),
  };
}
