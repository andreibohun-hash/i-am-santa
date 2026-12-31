/* kit/tutor.js — туториал и читы без картинки: шаги, подсказки, пропуск, разбор ссылки. Чистый модуль — годится и для sim.mjs игры.
   Рисует подсказку kit/guide.js, панель читов — kit/index.js. */

/** Ссылка → флаги: '#unlock&go=stop-3&nofail&skiptutor' → { unlock, nofail, skiptutor, dev, go: 'stop-3', rest: [...] }. */
export function parseFlags(hash = '') {
  const out = { unlock: false, nofail: false, skiptutor: false, dev: false, go: null, rest: [] };
  for (const part of String(hash).replace(/^[#?]/, '').split('&').filter(Boolean)) {
    const i = part.indexOf('='), k = i < 0 ? part : part.slice(0, i); let v = i < 0 ? '' : part.slice(i + 1); try { v = decodeURIComponent(v); } catch { /* битый процент — как есть */ }
    if (k === 'go') out.go = v || null; else if (k in out && k !== 'rest') out[k] = v !== '0' && v !== 'false'; else out.rest.push(part);
  }
  return out;
}

const list = (x) => x === undefined ? [] : Array.isArray(x) ? x : [x];

/** Туториал по шагам. Шаг:
      id, text       — имя и до пяти слов ('…' или { en, ru })
      on, match      — событие (или список), которое засчитывает шаг, и проверка e => bool
      when           — либо условие () => bool, проверяется каждый такт, пока шаг текущий
      at, do         — куда показать рукой и каким движением (см. kit/guide.js)
      need, back     — шаг возможен, только пока need() верно; иначе показывается подсказка шага back («бросить» нечего — снова «возьми»)
      wait           — через сколько секунд появится подсказка (сделал раньше — не увидит), strong — когда усилится
      pause          — передышка после шага: мир отвечает; early: false — сделанное заранее не считать
      enter, exit    — функции на входе и выходе
    События: tutor.start, tutor.step {id, n, count}, tutor.strong {id}, tutor.ok {id, early}, tutor.done {skipped}. */
export function createTutor(steps, bus, { wait = 1.2, strong = 6, pause = 0.9, now = () => 0 } = {}) {
  const ids = new Set(steps.map((s) => s.id)); if (ids.size !== steps.length) throw new Error('Туториал: повтор id'); for (const s of steps) { if (!s.on && !s.when) throw new Error(`Туториал: шагу ${s.id} нечем закончиться — нужен on или when`); if (s.back && !ids.has(s.back)) throw new Error(`Туториал: ${s.id} возвращает к неизвестному ${s.back}`); }
  const T = { steps, active: false, index: -1, get step() { return T.active ? steps[T.index] ?? null : null; } }; let ok = new Set(), since = 0, hold = 0, loud = false, run = 0;
  const emit = (kind, d = {}) => bus.emit(kind, { t: now(), ...d }), hit = (s, e) => list(s.on).includes(e.kind) && (!s.match || !!s.match(e));
  function finish(skipped) { const s = T.step; if (!T.active) return; T.active = false; T.index = -1; s?.exit?.(); emit('tutor.done', { skipped }); }
  function open(t) {      // к следующему несделанному
    const r = run; do T.index++; while (T.index < steps.length && ok.has(steps[T.index].id)); if (T.index >= steps.length) { finish(false); return; }
    since = t; loud = false; const s = steps[T.index]; s.enter?.(); if (T.active && r === run) emit('tutor.step', { id: s.id, n: T.index + 1, count: steps.length });
  }
  function done(s, t) { const cur = s === T.step; ok.add(s.id); emit('tutor.ok', { id: s.id, early: !cur }); if (!cur || !T.active) return; s.exit?.(); hold = t + (s.pause ?? pause); }
  bus.on('*', (e) => { if (!T.active || e.kind.startsWith('tutor.')) return; for (let i = T.index; i < steps.length && T.active; i++) { const s = steps[i]; if (ok.has(s.id) || (i > T.index && s.early === false) || !hit(s, e)) continue; done(s, now()); } });
  /** Начать сначала (и повторить). */
  T.start = () => { if (!steps.length) return T; run++; ok = new Set(); hold = 0; T.active = true; T.index = -1; emit('tutor.start'); open(now()); return T; };
  T.skip = () => { run++; finish(true); return T; };
  /** Засчитать текущий шаг из кода игры. */
  T.next = () => { const s = T.step; if (s && !ok.has(s.id)) done(s, now()); return T; };
  T.tick = (t) => { const s = T.step; if (!s) return; if (ok.has(s.id)) { if (t >= hold) open(t); return; } if (s.when?.()) { done(s, t); return; } if (!loud && t - since >= (s.strong ?? strong)) { loud = true; emit('tutor.strong', { id: s.id }); } };
  /** Что показать сейчас: { step, strong, sec } или null. */
  T.hint = (t = now()) => { let s = T.step; if (!s || ok.has(s.id) || t - since < (s.wait ?? wait)) return null; for (let i = 0; i < 4 && s.need && !s.need(); i++) { if (!s.back) return null; s = steps.find((x) => x.id === s.back); } return { step: s, strong: loud, sec: t - since }; };
  return T;
}

/** Читы: одно место, где они включаются, — кнопкой, ссылкой или из консоли. Правила игры слушают события cheat {id, on, n, to} и nofail {on}. */
export function createCheats({ go = [], onGo, onUnlock, onNofail, onMoney, extra = [] } = {}, { emit, unlock, money, tutor = () => null, nofail }) {
  const places = () => (typeof go === 'function' ? go() : go).map((x) => typeof x === 'string' ? { id: x, label: x } : { label: x.title ?? x.id, ...x });
  const C = {
    places, extra, get nofail() { return nofail(); },
    /** Перейти к месту. Туториал при этом кончается: он про начало игры. Неизвестное имя → false. */
    go(id) { const p = places().find((x) => String(x.id) === String(id)); if (!p || !onGo) return false; tutor()?.skip(); emit('cheat', { id: 'go', to: p.id }); onGo(p.id, p); return true; },
    unlock(on = true) { unlock(on); emit('cheat', { id: 'unlock', on }); onUnlock?.(on); return on; },
    setNofail(on = true) { nofail(on); emit('cheat', { id: 'nofail', on }); onNofail?.(on); return on; },
    money(n = 100) { if (onMoney) onMoney(n); else money(n); emit('cheat', { id: 'money', n }); },
    skipTutor() { tutor()?.skip(); emit('cheat', { id: 'skiptutor' }); }, replayTutor() { tutor()?.start(); emit('cheat', { id: 'replaytutor' }); },
    /** Всё из ссылки разом; go — последним, чтобы место уже было открыто. → чего не нашлось */
    apply(f) { const bad = []; if (f.unlock) C.unlock(true); if (f.nofail) C.setNofail(true); if (f.skiptutor) C.skipTutor(); for (const x of extra) if (f.rest.includes(x.id)) x.on?.(); if (f.go !== null && !C.go(f.go)) bad.push(f.go); return bad; },
  };
  return C;
}
