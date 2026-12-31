/* src/people.js — жильцы и пёс в мире кита: вид, дорога по дому, кто за какой дверью. Решает всё ядро; здесь — только тела.
   Модель цеха берётся, если есть описание assets/people/<имя>.json; нет — стоит лепная фигура.
   Комнаты, которых в доме ещё нет, — за закрытыми дверями: спящий там невидим, а когда встаёт, выходит из своей двери. */
import { MOODS, POSES } from '../kit/npc.js';
import { DEG, clamp, smooth } from '../kit/math.js';
import { parseGlb, modelOf } from '../kit/glb.js';
import { PEOPLE, DOG, route, zoneAt, ZONES, at } from './content.js';
import { HERE } from './build.js';

// ---------- лица и позы этой игры: числа те же, что в kit/npc.js ----------
Object.assign(MOODS, {
  squint: { brow: [-0.022, 15, 0.055], lid: -20, low: -8, tilt: 9, pupil: 0.74, smile: -0.35, open: 0.12, wide: 0.62, teeth: 1, skew: 0.9, pose: 'idle', lean: 12, head: 2 },      // прищур в упор
  wary: { brow: [0.03, 12, 0.02], lid: -72, low: -66, tilt: 6, pupil: 0.52, smile: -0.2, open: 0.42, wide: 0.6, teeth: 0, pose: 'idle', lean: -5, head: -4, shake: 0.35 },      // «оно шевельнулось»
  soft: { brow: [0.02, -9, 0], lid: -46, low: -40, tilt: -4, pupil: 1.16, smile: 0.7, open: 0.1, wide: 0.86, teeth: 0, pose: 'idle', lean: 3, head: 0 },      // поверила
  live: { brow: [0, 0, 0], lid: -30, low: -48, tilt: 0, pupil: 1, smile: 0, open: 0, wide: 0.9, teeth: 0, pose: 'idle', lean: 0, head: 0 },      // смесь трёх, каждый кадр своя
});
// спит в кресле всерьёз: откинулся, рот открыт; грудь и рот дальше ведёт doze()
Object.assign(MOODS.asleep, { lid: 74, low: -44, lean: -30, head: -40, open: 0.5, wide: 0.62, smile: 0, brow: [0.012, -8, 0] });
/** Дыхание спящего в такт храпу: at — когда начался последний храп, вдох с храпом, выдох со свистом. */
export const doze = (sec) => { const M = MOODS.asleep, inn = sec < 1.5 ? smooth(sec / 1.5) : 1 - smooth((sec - 1.5) / 1.9); M.lean = -30 - 6 * inn; M.head = -40 - 12 * inn; M.open = 0.55 + 0.75 * inn; M.wide = 0.5 - 0.1 * inn; };
Object.assign(POSES, {
  cheek: { R: { u: [-66, 0, 34], f: [-128, 0, 0] } }, cheekPoke: { R: { u: [-66, 0, 34], f: [-128, 0, 0] }, L: { u: [-60, 0, -4], f: [-20, 0, 0] } },      // фонарик у щеки, светит вниз на живот
  torch: { R: { u: [-58, 0, 26], f: [-84, 0, 0] } }, torchUp: { R: { u: [-84, 0, 34], f: [-104, 0, 0] } },
  poke: { R: { u: [-58, 0, 26], f: [-84, 0, 0] }, L: { u: [-60, 0, -4], f: [-20, 0, 0] } }, pokeBack: { R: { u: [-58, 0, 26], f: [-84, 0, 0] }, L: { u: [-46, 0, 6], f: [-78, 0, 0] } },
  chin: { R: { u: [-58, 0, 26], f: [-84, 0, 0] }, L: { u: [-50, 0, -14], f: [-126, 0, 0] } }, reach: { R: { u: [-58, 0, 26], f: [-84, 0, 0] }, L: { u: [-92, 0, 18], f: [-18, 0, 0] } },
});
const mixMood = (parts) => { const o = MOODS.live; for (const k of ['lid', 'low', 'tilt', 'pupil', 'smile', 'open', 'wide', 'teeth', 'skew', 'lean', 'head', 'shake']) o[k] = parts.reduce((s, [m, w]) => s + (MOODS[m][k] ?? 0) * w, 0); o.brow = [0, 1, 2].map((i) => parts.reduce((s, [m, w]) => s + MOODS[m].brow[i] * w, 0)); };

const MADE = ['mia', 'greg'];      // чьи модели цеха уже готовы (assets/people); остальные до своей ночи — лепные и за дверью
const pyjama = (c) => ({ top: c, pants: c });
export const CAST = {
  mia: { height: 1.3, radius: 0.19, voice: { pitch: 310, speed: 1.15 }, walk: 'sneak', look: { ...pyjama('#2f5a3c'), skin: '#f0b996', hair: 'curly', hairColor: '#6b4226', nose: 'small', head: 1.28, eyes: '#4a5a3a', shoes: '#8a4a5a', collar: '#a3121a', buttons: '#d9c79a', brow: 1.15, blush: '#ee9a86' }, extra: { auto: false, tough: 1e9 } },
  jake: { height: 1.78, radius: 0.24, voice: { pitch: 150, speed: 0.9 }, walk: 'shuffle', look: { top: '#3a3d4d', pants: '#4d5a4c', skin: '#eeb48e', hair: 'spiky', hairColor: '#3a2417', nose: 'long' } },
  greg: { height: 1.84, radius: 0.3, voice: { pitch: 105, speed: 0.85 }, walk: 'waddle', look: { top: '#7a3a30', pants: '#3a4466', skin: '#eab08a', hair: 'fringe', hairColor: '#5a3a26', nose: 'big', fat: 1.3, beard: true } },
  denise: { height: 1.7, radius: 0.25, voice: { pitch: 215, speed: 1.1 }, walk: 'strut', look: { ...pyjama('#5a4a6b'), skin: '#e8a982', hair: 'pony', hairColor: '#4a2c1c', nose: 'small', collar: '#e9e2d0' } },
  walt: { height: 1.72, radius: 0.27, voice: 'old', walk: 'shuffle', look: { top: '#8a6a35', pants: '#54493f', skin: '#e9b596', hair: 'fringe', hairColor: '#d9d4c8', nose: 'big', fat: 1.15, wear: { face: 'glasses' } } },
};

const HOMES = { greg: { at: [3, 0.02, 10.92], yaw: 180, exit: [3, 0, 9.95] } };      // кто спит на виду: Грег — в своём кресле
export async function createPeople({ g, doors = {}, who = ['mia'] }) {
  const all = {}, S = { all, moodMix: mixMood }, known = who.map((id) => MADE.includes(id)); if (known.some(Boolean)) try { await g.npc.clips('assets/anims/base'); } catch { /* походки кита */ }
  await Promise.all(who.map((id, i) => known[i] && g.npc.load(`assets/people/${id}`)));
  who.forEach((id, i) => {
    const C = CAST[id], d = PEOPLE[id], H = HOMES[id], [zone, x, z] = d.home, home = at(...d.home), away = !HERE.has(zone);
    const n = g.npc.add({ id, tag: 'person', place: 'house', at: H?.at ?? (away ? [x, ZONES[zone].y - 40, z] : home), yaw: H?.yaw ?? 0, height: C.height, radius: C.radius, voice: C.voice, ...(known[i] ? { model: id } : { look: C.look }), walk: C.walk, sight: 9, yields: false, grab: false, auto: false, tough: 1e9, ...(H && { sit: true, sitHeight: 0.46, mood: 'asleep' }), ...C.extra });
    all[id] = { id, n, def: d, legs: null, hold: 0, speed: 1.4, why: null, model: known[i], away, spot: home, seat: H }; if (away) n.show(false);
    if (id === 'mia') n.catch(true, { ready: false });
  });
  // ---------- дорога по дому: отрезки ядра, внутри комнаты путь ищет кит ----------
  const door = (id, on) => { const p = doors[id]; if (!p || p.on === on) return; p.on = on; g.audio.sfx(on ? 'latch' : 'doorshut', { pos: p.pos, vol: on ? 0.8 : 1 }); };
  /** Ушёл в комнату, которой ещё нет: дверь закрылась, для ядра он на месте. */
  const vanish = (p, to) => { p.away = true; p.spot = to; p.n.stop(); p.n.show(false); const b = p.n.body; p.n.teleport([b.pos[0], b.pos[1] - 40, b.pos[2]]); };
  const appear = (p, leg) => { p.away = false; p.n.teleport(leg.to, leg.yaw); p.n.show(true); if (doors[leg.portal]) { door(leg.portal, true); g.after(1.6, () => door(leg.portal, false)); } };
  const next = (p) => {
    let l = p.legs?.shift(); if (!l) { p.legs = null; const f = p.done; p.done = null; f?.(); return; } p.leg = l;
    if (!HERE.has(l.zone)) { if (!p.away) { const id = l.portal; if (doors[id]) { door(id, true); g.after(1.1, () => door(id, false)); } vanish(p, l.to); } p.spot = l.to; next(p); return; }      // за дверью время не тянем: он уже там
    if (p.away) { const q = ZONES[l.zone], c = [(q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2], v = [l.to[0] - c[0], l.to[2] - c[1]], in1 = Math.abs(l.to[0] - q.x0) < 0.1 ? [1, 0] : Math.abs(l.to[0] - q.x1) < 0.1 ? [-1, 0] : Math.abs(l.to[2] - q.z0) < 0.1 ? [0, 1] : Math.abs(l.to[2] - q.z1) < 0.1 ? [0, -1] : [-Math.sign(v[0]), 0]; appear(p, { ...l, to: [l.to[0] + in1[0] * 0.42, l.to[1], l.to[2] + in1[1] * 0.42], yaw: Math.atan2(in1[0], in1[1]) / DEG }); next(p); return; }
    p.n.goTo(l.to, { speed: p.speed, near: p.legs.length ? 0.35 : p.near ?? 0.15 });
  };
  /** Площадка огибает лестницу: без точки у перил путь ищется сквозь проём. */
  const around = (legs, from) => legs.flatMap((l, i) => { const a = i ? legs[i - 1].to : from; if (l.zone !== 'landing' || a[1] < 3 || l.to[1] < 3 || (a[2] > 7) === (l.to[2] > 7)) return [l]; const w = [[9.35, 3.2, 10.9], [9.35, 3.2, 6.1]]; if (a[2] < 7) w.reverse(); return [...w.map((to) => ({ to, zone: 'landing' })), l]; });
  S.go = (id, to, { speed = 1.4, why = null, near = 0.15, done = null } = {}) => {
    const p = all[id]; if (!p) return; const from = p.away ? p.spot : p.n.pos, r = route(from, to, { npc: true }), n = p.n; Object.assign(p, { speed, why, near, done, to });
    if (n.body.sits) { n.sit(false); n.mood('sleepy'); if (p.seat) n.teleport(p.seat.exit, p.seat.yaw); }
    if (p.seat && why === 'home') { const f = p.done; p.done = () => { n.teleport(p.seat.at, p.seat.yaw); n.sit(true, p.seat.yaw).mood('asleep').pose(null).lookAt(null); f?.(); }; }
    if (!r) { if (HERE.has(zoneAt(to))) { p.away = false; n.show(true); n.teleport(to); } else vanish(p, to); return; }
    p.legs = around(r.legs, from).filter((l, i, a) => i === a.length - 1 || p.away || Math.hypot(l.to[0] - from[0], l.to[2] - from[2]) > 0.4 || i > 0); if (p.seat && why === 'home') p.legs[p.legs.length - 1] = { ...p.legs.at(-1), to: p.seat.exit }; next(p);
  };
  S.stop = (id) => { const p = all[id]; p.legs = null; p.done = null; p.n.stop(); };
  /** Встал в комнате, которой нет: сразу к своей двери, свет из-под неё виден раньше, чем он сам. */
  S.wake = (id) => { const p = all[id]; if (!p?.away) { if (p?.n.body.sits) { p.n.sit(false); p.n.teleport(p.seat.exit, p.seat.yaw); } return; } const r = route(p.spot, at('foyer', 9, 8), { npc: true }), l = r?.legs.find((q) => HERE.has(q.zone)); if (l) { p.legs = [l]; const f = p.done; p.done = null; next(p); p.done = f; } };
  g.on('npc.arrive', (e) => { const p = all[e.npc]; if (p?.legs) next(p); });
  g.onStep((dt, now) => { for (const p of Object.values(all)) if (p.legs && !p.away && !p.n.busy && now > p.hold) next(p); });      // уперся и сдался — следующий отрезок
  /** Замереть на полушаге на sec секунд, дорога не забывается. */
  S.pause = (id, sec) => { const p = all[id]; if (!p.legs) return; p.legs.unshift(p.leg); p.n.stop(); p.hold = g.now + sec; };
  S.positions = () => ({ ...Object.fromEntries(Object.values(all).map((p) => [p.id, p.away ? p.spot : p.seat && p.n.body.sits ? at(...p.def.home) : p.n.pos])), ...(S.dog && { biscuit: S.dog.pos }) });
  S.shown = (id) => !!all[id] && !all[id].away;
  return S;
}

/** Бисквит: модель цеха без костей. Ходит невидимым телом кита (оно умеет обходить мебель), а рисуется бигль: семенит, виляет, приседает. */
export async function createDog({ g }) {
  const glb = parseGlb(await fetch('assets/models/beagle.glb').then((r) => r.arrayBuffer()), 'beagle'), { view } = g; await view.models.load(glb); const mesh = view.models.mesh(modelOf(glb, glb.nodes.find((n) => n.mesh !== null))), root = new view.scene.constructor(); root.name = 'пёс'; root.add(mesh); view.scene.add(root);
  const bed = at(...DOG.home), n = g.npc.add({ id: 'biscuit', place: 'house', sack: true, mass: 11, tag: 'dog', at: bed, height: 0.5, radius: 0.17, lite: true, auto: false, tough: 1e9, grab: false, yields: true, voice: 'tiny' }); n.show(false);
  const D = { n, root, mood: 'sleep', wag: 0, hop: 0, sit: 0, yaw: 0, inSack: false, legs: null, get pos() { return n.pos; } }; let ph = 0, side = 0;
  const next = () => { const l = D.legs?.shift(); if (!l) { D.legs = null; const f = D.done; D.done = null; f?.(); return; } n.goTo(l.to, { speed: D.speed, near: 0.3 }); };
  D.go = (to, { speed = DOG.speed, done = null } = {}) => { const r = route(n.pos, to, { npc: true }); D.speed = speed; D.done = done; D.mood = 'go'; if (!r || r.legs.some((l) => !HERE.has(l.zone))) { D.legs = null; done?.(); return; } D.legs = r.legs; next(); };
  /** Бежать за точкой, которая сама едет. */
  let aimed = 0; D.chase = (to, speed) => { if (g.now < aimed) return; aimed = g.now + 0.25; D.legs = null; n.goTo(to, { speed, near: 0.15 }); };
  D.stop = () => { D.legs = null; D.done = null; n.stop(); }; D.home = () => D.go(bed, { speed: 1.2, done: () => { D.mood = 'sleep'; } });
  D.bark = () => { D.hop = 1; g.audio.sfx('bark', { pos: n.pos }); g.after(0.32, () => { D.hop = 1; g.audio.sfx('bark', { pos: n.pos, pitch: 1.12 }); }); };
  g.on('npc.arrive', (e) => { if (e.npc === 'biscuit' && D.legs) next(); }); g.onStep(() => { if (D.legs && !n.busy) next(); });
  D.frame = (dt, now) => {
    const v = n.body.vel ?? 0; ph += dt * (4 + v * 5); D.hop = Math.max(0, D.hop - dt * 4.5); D.wag = Math.max(0, D.wag - dt * 0.4); root.visible = !D.inSack; const run = clamp(v / 2.2), y = n.body.yaw; side = Math.sin(now * 17) * D.wag;
    const asleep = D.mood === 'sleep' ? 1 : 0; D.sit += (asleep - D.sit) * Math.min(1, dt * 4); const br = Math.sin(now * 2.1) * 0.012;
    root.position.set(n.pos[0], n.pos[1] + Math.abs(Math.sin(ph)) * 0.045 * run + Math.sin(D.hop * 3.14) * 0.06 + D.sit * 0.03, n.pos[2]); root.rotation.set(Math.sin(ph) * 0.09 * run - Math.sin(D.hop * 3.14) * 0.16, y + side * 0.14, Math.sin(ph * 0.5) * 0.05 * run + side * 0.05 + D.sit * 0.12); root.scale.set(1 + D.sit * 0.12, (1 + br) * (1 - D.sit * 0.36), 1);
  };
  return D;
}
