/* src/live.js — живые вещи дома: поезд со стрелками, пылесос, диван, гонг, телевизор, растяжки, перила. Правила и последствия — в ядре (LIVE, CHAINS), здесь — как это двигается и звучит. */
import { DEG, clamp, lerp, smooth, angDiff } from '../kit/math.js';
import { TUNE } from './games.js';

/* Рельсы вокруг ёлки: скруглённый прямоугольник, те же числа, что в tools/place/house.py (track). */
const [CX, CZ, HX, HZ, RR] = [5.88, 7.02, 1, 1.22, 0.86], RAIL = [], LEN = [0];
for (const [qx, qz, a0] of [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]]) for (let i = 0; i < 13; i++) { const t = (a0 + i * 7.5) * DEG; RAIL.push([CX + qx * (HX - RR) + RR * Math.cos(t), CZ + qz * (HZ - RR) + RR * Math.sin(t)]); }
RAIL.push(RAIL[0]); for (let i = 1; i < RAIL.length; i++) LEN.push(LEN[i - 1] + Math.hypot(RAIL[i][0] - RAIL[i - 1][0], RAIL[i][1] - RAIL[i - 1][1]));
const TOTAL = LEN.at(-1), onRail = (s) => { s = ((s % TOTAL) + TOTAL) % TOTAL; let i = 1; while (LEN[i] < s) i++; const k = (s - LEN[i - 1]) / (LEN[i] - LEN[i - 1]), a = RAIL[i - 1], b = RAIL[i]; return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }; };
const START = (() => { let best = 0, d = 9; for (let i = 0; i < 400; i++) { const p = onRail(i / 400 * TOTAL), e = Math.hypot(p.x - 5, p.z - 7.8); if (e < d) { d = e; best = i / 400 * TOTAL; } } return best; })();
const box = (c, s, p, o = {}) => ({ g: 'b', c, s, p, round: 0.008, ...o }), QY = (yaw) => [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];

/** Вещи поезда ставятся до g.start(): стрелки и грузы. */
export function placeLive({ addProp }) {
  TUNE.train.points.forEach((f, k) => {
    const p = onRail(START + f * TOTAL), out = [Math.sin(p.yaw - Math.PI / 2), Math.cos(p.yaw - Math.PI / 2)], s = Math.hypot(p.x + out[0] - CX, p.z + out[1] - CZ) > Math.hypot(p.x - CX, p.z - CZ) ? 1 : -1, x = p.x + out[0] * 0.2 * s, z = p.z + out[1] * 0.2 * s;
    addProp({ id: 'switch-' + k, tag: 'switch', at: [x, 0.005, z], yaw: p.yaw / DEG, fixed: true, mat: 'metal', use: { toggle: true, turn: [0, 0, 62], pivot: [0, 0.03, 0], sec: 0.18 }, data: { switch: k }, parts: [{ g: 'c', c: '#2c2a2c', s: [0.045, 0.03, 0.045], p: [0, 0.015, 0] }, { g: 'c', c: '#c8ccd0', s: [0.008, 0.2, 0.008], p: [0, 0.12, 0] }, { g: 's', c: ['#b3202a', '#2f8f57', '#d9a441'][k], s: 0.035, p: [0, 0.23, 0] }] });
    addProp({ id: 'load-' + k, tag: 'load', at: [x + out[0] * s * 0.16 + Math.sin(p.yaw) * 0.12, 0.005, z + out[1] * s * 0.16 + Math.cos(p.yaw) * 0.12], yaw: p.yaw / DEG + 8, grab: false, mass: 0.2, mat: 'paper', solo: true, parts: [box(['#b3202a', '#2f8f57', '#d9a441'][k], [0.1, 0.08, 0.1], [0, 0.04, 0]), box('#f3ead8', [0.022, 0.084, 0.104], [0, 0.041, 0]), box('#f3ead8', [0.104, 0.084, 0.022], [0, 0.041, 0])] });
  });
}

export function createLive({ g, core, people, dog, suit, sound, lamps }) {
  const { W, player: P, audio: A } = g, L = { train: null, vac: null, moves: [] }, prop = (id) => W.prop(id), put = (id, pos, yaw) => { const p = prop(id); if (p) W.move(p, pos, yaw === undefined ? p.q : QY(yaw)); };
  /** Плавно подвинуть вещь: f(k) каждый такт, k от 0 до 1. */
  const glide = (sec, f, end) => L.moves.push({ at: g.now, sec, f, end });
  const wag = (id, deg, sec, n = 3) => { const p = prop(id); if (!p) return; const pos = [...p.pos], q = [...p.q]; glide(sec, (k) => { const a = Math.sin(k * Math.PI * 2 * n) * deg * DEG * (1 - k) / 2, c = Math.cos(a), s = Math.sin(a); W.move(p, pos, [q[0] * c + q[3] * s, q[1] * c + q[2] * s, q[2] * c - q[1] * s, q[3] * c - q[0] * s]); }, () => W.move(p, pos, q)); };

  // ---------- поезд ----------
  const CARS = ['train', 'train-tender', 'train-car', 'train-car-2', 'train-car-3'], GAP = [0, 0.205, 0.37, 0.575, 0.78], Y = 0.019;
  const stand = (s) => CARS.forEach((id, i) => { const p = onRail(s - GAP[i]); put(id, [p.x, Y, p.z], p.yaw); });
  g.on('game.start', (e) => { if (e.id !== 'train') return; L.train = { chug: 0, got: 0, spin: 0, on: false }; A.sfx('whistle2', { pos: [5, 0.2, 7.8] }); for (let k = 0; k < 3; k++) { const s = prop('switch-' + k); if (s?.on) s.on = false; L.loads ??= {}; const l = prop('load-' + k); if (l) L.loads[k] ??= [...l.pos]; if (L.loads[k]) put('load-' + k, L.loads[k]); } g.hud.toast({ en: 'Flip a switch as the train comes', ru: 'Щёлкни стрелку перед поездом' }, { sec: 3 }); });
  g.on('use', (e) => { const k = prop(e.id)?.spec?.data?.switch; if (k === undefined || e.by !== 'player') return; A.sfx('lever', { pos: prop(e.id).pos }); const G = core.state.game; if (G?.id === 'train') core.input('switch', k); else if (core.isDone('couch') || core.state.pushed.has('couch')) { core.fx('start:train'); core.input('switch', k); } });
  g.on('game.win', (e) => { if (e.id !== 'train') return; L.train = { ...L.train, end: g.now }; A.sfx('whistle2', { pos: [6, 0.2, 6] }); g.fx.confetti?.(); });
  function trainStep(dt) {
    const G = core.state.game?.id === 'train' ? core.state.game.g : null, T = L.train; if (!T) return; let s = START;
    if (G) { s = START + G.s * TOTAL; const stuck = g.now < G.held; T.last = s; T.chug += stuck ? 0 : dt; if (T.chug > 0.2) { T.chug = 0; const p = onRail(s); A.sfx('chug', { pos: [p.x, 0.1, p.z], pitch: 0.95 + g.rng() * 0.1 }); if (g.rng() < 0.4) g.fx.burst([p.x, 0.24, p.z], 'smoke', { n: 1 }); } if (stuck && !T.jam) { T.jam = true; A.sfx('derail', { pos: [onRail(s).x, 0.1, onRail(s).z] }); wag('train', 14, 0.7); core.noise(0.12, [6, 0, 7], 'train'); } if (!stuck) T.jam = false; G.open.forEach((o, k) => { const w = prop('switch-' + k); if (w) w.on = o; }); }
    else if (T.end) { const k = clamp((g.now - T.end) / 2.4), left = ((START - T.last) % TOTAL + TOTAL) % TOTAL; s = T.last + left * smooth(k); if (k >= 1) { L.train = null; } } else { L.train = null; }
    stand(s); if (G) G.took.forEach((t, k) => { if (!t) return; const q = onRail(s - GAP[2 + k]); if (T.got <= k || !T['has' + k]) { T['has' + k] = true; T.got++; A.sfx('coin', { pos: [q.x, 0.2, q.z] }); g.fx.burst([q.x, 0.2, q.z], 'stars', { n: 6 }); } put('load-' + k, [q.x, 0.1, q.z], q.yaw); }); else if (T.got) for (let k = 0; k < 3; k++) if (T['has' + k]) { const q = onRail(s - GAP[2 + k]); put('load-' + k, [q.x, 0.1, q.z], q.yaw); }
  }

  // ---------- робот-пылесос: едет за крошками, пёс — за ним ----------
  const ROUTE = [[6.3, 5.2], [4.6, 5.1], [4.45, 6.9], [4.2, 8.9], [6.1, 9.4], [8.9, 5.6], [8.8, 9.6], [9.7, 9.8], [9.6, 5.3], [7.2, 5], [6.6, 5.2]];
  L.vacuum = () => { const p = prop('robot-vac'); if (!p || L.vac || p.state !== 'free') return; L.vac = { i: 0, yaw: -Math.PI / 2, home: [...p.pos], sec: 0 }; A.sfx('vac.on', { pos: p.pos }); g.after(1.4, () => { dog.mood = 'chase'; dog.wag = 6; dog.bark(); }); };
  function vacStep(dt) {
    const V = L.vac, p = prop('robot-vac'); if (!V) return; if (!p || p.state !== 'free') { L.vac = null; return; } const to = ROUTE[V.i], d = [to[0] - p.pos[0], to[1] - p.pos[2]], D = Math.hypot(...d), a = Math.atan2(d[0], d[1]), da = angDiff(V.yaw, a); V.yaw += clamp(da, -4 * dt, 4 * dt); V.sec -= dt;
    if (V.sec <= 0) { V.sec = 0.32; A.sfx('vac', { pos: p.pos }); } if (Math.abs(da) < 0.5) W.move(p, [p.pos[0] + Math.sin(V.yaw) * 1.15 * dt, 0.012, p.pos[2] + Math.cos(V.yaw) * 1.15 * dt], QY(V.yaw)); else W.move(p, p.pos, QY(V.yaw));
    if (D < 0.18 && ++V.i >= ROUTE.length) { W.move(p, V.home, QY(0)); L.vac = null; A.sfx('vac.off', { pos: p.pos }); dog.mood = 'idle'; dog.home(); return; }
    if (dog.mood === 'chase' && !dog.inSack) { V.bark = (V.bark ?? 0) - dt; if (V.bark < 0) { V.bark = 2.1; dog.bark(); } dog.chase([p.pos[0] - Math.sin(V.yaw) * 0.65, 0, p.pos[2] - Math.cos(V.yaw) * 0.65], 2.1); }
  }

  // ---------- диван: едет туда, куда толкнули животом ----------
  const COUCH = prop('couch') ? [...prop('couch').pos] : null, slide = (d) => { const p = prop('couch'); if (!p) return; const a = Math.abs(d[0]) > Math.abs(d[2]) ? [Math.sign(d[0]) * 0.75, 0] : [0, d[2] > 0 ? 0.35 : -0.8], from = [...p.pos], riders = W.props.filter((o) => o !== p && o.state === 'free' && !o.fixed && Math.abs(o.pos[0] - from[0]) < 1.15 && Math.abs(o.pos[2] - from[2]) < 0.5 && o.pos[1] > 0.3).map((o) => [o, [...o.pos]]); L.couched = a; A.sfx('drag', { pos: from }); glide(0.55, (k) => { const e = smooth(k); W.move(p, [from[0] + a[0] * e, from[1], from[2] + a[1] * e]); for (const [o, q] of riders) W.move(o, [q[0] + a[0] * e, q[1], q[2] + a[1] * e]); }); g.fx.burst([from[0], 0.05, from[2] + 0.4], 'dust', { n: 12 }); };
  g.on('act', (e) => { if (e.verb === 'push' && e.id === 'couch' && !L.couched) { slide([-Math.sin(P.yaw), 0, -Math.cos(P.yaw)]); g.after(0.5, () => { g.fx.burst([2.9, 0.1, 6.2], 'spark', { n: 6 }); g.hud.toast({ en: 'A train switch, 74 cents and a letter', ru: 'Стрелка от поезда, 74 цента и письмо' }, { sec: 2.6 }); }); } });
  if (core.state.pushed.has('couch') && COUCH) { L.couched = [0, -0.8]; const p = prop('couch'); W.move(p, [COUCH[0], COUCH[1], COUCH[2] - 0.8]); }

  // ---------- кнопки и рычаги ----------
  const calm = () => people.all.greg, SAY = {
    'dinner-gong': () => { A.sfx('gong', { pos: prop('dinner-gong').pos, vol: 1.6 }); wag('dinner-gong', 16, 2.4, 5); g.fx.shake(0.35); },
    'door-chime': () => A.sfx('chime', { pos: prop('door-chime').pos }), 'key-bowl': () => A.sfx('keys', { pos: prop('key-bowl').pos }), 'clock-tall': () => { A.sfx('clockback', { pos: prop('clock-tall').pos }); sound.back?.(); }, cuckoo: () => A.sfx('cuckoo', { pos: prop('cuckoo').pos }), 'alarm-clock': () => { A.sfx('ringer', { pos: prop('alarm-clock').pos, vol: 0.5 }); wag('alarm-clock', 12, 0.8, 6); },
    'phone-kitchen': () => A.sfx('phone', { pos: prop('phone-kitchen').pos }), 'parents-phone': () => A.sfx('phone', { pos: prop('parents-phone').pos }), 'toy-robot': () => { A.sfx('robot', { pos: prop('toy-robot').pos }); wag('toy-robot', 9, 0.8, 5); }, 'smoke-detector': () => A.sfx('beep', { pos: prop('smoke-detector').pos }), 'mia-monitor': () => { const p = prop('mia-monitor'); A.sfx('click', { pos: p.pos }); const y0 = g.now; glide(0.35, (k) => W.move(p, p.pos, QY(Math.PI * smooth(k)))); },
    'snow-globe': () => { A.sfx('globe', { pos: prop('snow-globe').pos }); wag('snow-globe', 26, 0.7, 3); g.after(0.35, () => g.fx.flash('#eef6ff', 0.8, 1.1)); for (let i = 0; i < 5; i++) g.after(0.4 + i * 0.12, () => g.fx.burst([3 + i * 0.8, 3.4, 8 + (i % 2) * 1.4], 'dust', { n: 9, color: '#ffffff' })); },
    'lamp-greg': () => A.sfx('click', { pos: [1.6, 0.8, 10.8] }), 'garland-switch': () => A.sfx('click', { pos: prop('garland-switch').pos }), tv: () => A.sfx('click', { pos: prop('tv').pos }), 'iron-door': () => { A.sfx('locked', { pos: prop('iron-door').pos }); g.hud.toast({ en: 'Locked. Something is humming a carol', ru: 'Заперто. Внутри кто-то напевает' }, { sec: 2.4 }); },
    'fireplace-flue': () => { A.sfx('lever', { pos: [0.6, 1.2, 7.3] }); g.fx.burst([0.6, 0.8, 8], 'smoke', { n: 10 }); }, chandelier: () => { A.sfx('crystal', { pos: [4, 4.6, 5.6] }); wag('chandelier', 10, 3.2, 3); }, nutcracker: () => { A.sfx('crack', { pos: prop('nutcracker').pos }); wag('nutcracker', 7, 0.5, 2); },
    'marble-jar': () => { A.sfx('marbles', { pos: [10.4, 3.6, 8] }); const R = g.rng; for (let i = 0; i < 9; i++) { const p = g.props.add({ id: 'ball-' + i + '-' + Math.round(g.now * 10), tag: 'marble', at: [9.6, 3.35 + i * 0.03, 9 + i * 0.04], mat: 'glass', mass: 0.03, grab: 'one', parts: [{ g: 's', c: ['#b3202a', '#2f6b9c', '#d9a441', '#31a36f'][i % 4], s: 0.024, p: [0, 0.024, 0] }] }); W.knock(p, [-0.75 - R() * 0.4, 0.1, 0.55 + R() * 0.3], 2.4 + R(), 'world'); g.after(16, () => prop(p.id) && P.held !== p && g.props.remove(p)); } },
    'greg-chair': () => { const n = calm()?.n; A.sfx('recline', { pos: [3, 0.5, 10.9] }); if (n?.body.sits) { n.say('Z-z-z…', 1.6); g.hud.toast({ en: 'Greg snores half a tone lower', ru: 'Грег храпит на полтона ниже' }, { sec: 2.2 }); sound.snoreLow = 1; } },
  };
  /** Перила: съезжаешь животом вниз. */
  const ridge = () => { if (L.ride) return; L.ride = g.now; A.sfx('whee'); A.sfx('drag', { vol: 0.6 }); P.teleport([8.7, 3.6, 10.4], 0); P.sit({ at: [8.7, 3.6, 10.4], eye: 1.35, yaw: 0 }); glide(1.5, (k) => { const e = k * k * 0.6 + k * 0.4; if (P.seat) P.seat.at = [8.7, lerp(3.55, 0.35, e), lerp(10.4, 6.9, e)]; P.pitch = lerp(-0.45, -0.1, k); }, () => { P.sit(null); P.teleport([9.15, 0.05, 6.35], 0); P.vel[2] = -3; suit.kick(1); A.sfx('thud'); g.fx.shake(0.4); L.ride = null; core.noise(0.3, [8.7, 0, 6.6], 'banister'); }); };
  g.on('use', (e) => { if (e.by !== 'player' || e.on === false) return; SAY[e.id]?.(); if (e.id === 'banister') ridge(); const sh = prop(e.id)?.spec?.data; if (sh?.shut !== undefined && e.id.startsWith('shut:')) { const X = L.shut?.[sh.shut]; if (X) { A.sfx(X.look === 'paper' ? 'paper' : X.look === 'bells' ? 'bells' : 'locked', { pos: P.pos }); if (X.look === 'bells') core.noise(0.45, P.pos, 'bells'); g.hud.toast({ en: X.say[0], ru: X.say[1] }, { sec: 2.6 }); } } else if (sh?.shut === true) { A.sfx('locked', { pos: P.pos }); core.noise(0.08, P.pos, 'door'); } });
  g.on('chain.start', (e) => { if (e.id === 'vacuum') L.vacuum(); if (e.id === 'marbles') SAY['marble-jar'](); });
  g.on('chain.step', (e) => { if (e.id === 'vacuum' && e.i === 2) { A.sfx('derail', { pos: [5, 0.2, 7.8] }); wag('train', 40, 0.9, 2); } if (e.id === 'nut' && e.i === 0) SAY.nutcracker(); if (e.id === 'nut' && e.i === 1) { const p = prop('nutcracker'); if (p) { const o = [...p.pos]; glide(0.9, (k) => W.move(p, [lerp(o[0], 8.3, Math.min(1, k * 1.6)), o[1] - Math.max(0, k - 0.35) ** 2 * 7.4, lerp(o[2], 8.4, Math.min(1, k * 1.6))], [0, 0, Math.sin(k * 2), Math.cos(k * 2)]), () => { A.sfx('crash', { pos: p.pos }); g.fx.shake(0.3); }); } } if (e.id === 'gong' && e.i === 0) A.sfx('gong', { pos: [10.6, 1, 5.45], vol: 1.2 }); });
  g.on('world', (e) => { if (e.key === 'tv') { g.place.light('living_tv', e.on ? 1 : 0, 0.12, { flicker: 'tv' }); sound.tv = e.on; } });
  // ---------- растяжки Мии: снял — тихо, задел — звон на весь дом; можно перепрыгнуть ----------
  const WIRES = [{ id: 'bell-string-1', quiet: 'trap1', a: [7, 6.95], b: [8.72, 6.95], y: 0 }, { id: 'bell-string-2', quiet: 'trap2', a: [4.5, 4], b: [4.5, 5.15], y: 3.2 }, { id: 'bell-string-3', quiet: 'trap4', a: [8.7, 10.95], b: [10.9, 10.95], y: 0 }]; let was = [...P.pos];
  g.on('hush', (e) => { const w = WIRES.find((x) => x.quiet === e.id); if (!w) return; const p = prop(w.id); if (p) { A.sfx('snip', { pos: p.pos }); g.fx.burst(W.center(p), 'spark', { n: 5 }); g.props.remove(p); } }); for (const w of WIRES) if (core.state.quiet.has(w.quiet) && prop(w.id)) g.props.remove(prop(w.id));
  function wires() { const p = P.pos; for (const w of WIRES) { if (core.state.quiet.has(w.quiet) || Math.abs(p[1] - w.y) > 1.1 || g.now < (w.at ?? 0)) continue; const across = w.a[1] === w.b[1] ? 2 : 0, along = 2 - across, line = across === 2 ? w.a[1] : w.a[0], lo = across === 2 ? w.a[0] : w.a[1], hi = across === 2 ? w.b[0] : w.b[1]; if ((was[across] - line) * (p[across] - line) < 0 && p[along] > lo && p[along] < hi && Math.abs(p[across] - was[across]) < 0.5 && p[1] - w.y < 0.22) { w.at = g.now + 5; A.sfx('bells', { pos: [p[0], w.y + 0.4, p[2]], vol: 1.3 }); core.noise(0.6, p, 'string'); g.hud.ping([p[0], w.y + 0.5, p[2]], { icon: '🔔', sec: 1.2 }); const q = prop(w.id); if (q) wag(w.id, 10, 0.9, 6); } } was = [...p]; }
  g.on('enter', (e) => { if (e.zone === 'stair-13' && e.id === 'player' && P.grounded && core.state.v > 1.3 && g.now > (L.creak ?? 0)) { L.creak = g.now + 2; A.sfx('creak', { pos: P.pos, pitch: 0.7, vol: 1.2 }); core.noise(0.35, P.pos, 'stair-13'); } });

  L.step = (dt, now) => { for (const m of [...L.moves]) { const k = clamp((now - m.at) / m.sec); m.f(k); if (k >= 1) { L.moves.splice(L.moves.indexOf(m), 1); m.end?.(); } } trainStep(dt); vacStep(dt); wires(); };
  L.onRail = onRail; L.slide = slide; return L;
}
