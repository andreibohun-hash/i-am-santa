/* I Am Santa Claus — сборка игры на ките: тема, сцена, ядро, режиссёр «замри», читы. */
import { createGame, FEEL } from '../kit/index.js';
import { parseGlb, modelOf } from '../kit/glb.js';
import { SHUT, HERE } from './build.js';
import { createCore } from './core.js';
import { CFG, TASKS, ZONES, at, zoneAt } from './content.js';
import { HOUSE, ROOF, rules, dress } from './scene.js';
import { createSuit } from './suit.js';
import { createPeople, createDog, doze } from './people.js';
import { createSound } from './sound.js';
import { createFreeze } from './freeze.js';
import { createBridge } from './bridge.js';
import { createSmoke } from './smoke.js';
import { createChimney } from './chimney.js';
import { createTutorial } from './tutor.js';
import { createLive, placeLive } from './live.js';
import { createScreen } from './hud.js';
import { createGoals } from './goal.js';

const q = new URLSearchParams(location.search), css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('./santa.css', import.meta.url).href });
const BELLY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="13" r="7.500" fill="currentColor" fill-opacity=".22"/><path d="M3.700 14.500h14.600"/><rect x="8.700" y="12.200" width="4.600" height="4.600" rx="1"/><path d="M19.500 7.500 22 5M20.500 11.500h2.500M18 4.500V2"/></svg>';
const g = await createGame({
  id: 'i-am-santa', hook: 'I_AM_SANTA', title: { en: 'I Am Santa Claus', ru: 'Я — Санта' },
  theme: {
    palette: {}, sky: ['#0b1430', '#1b2c55'], money: '🔔', levelWord: 'Cheer',
    light: { hemi: { sky: '#6f7fae', ground: '#5a3a26', power: 0.62 }, sun: { color: '#9db4ea', power: 0.28, dir: [-0.35, 0.9, 0.6] } },
    hud: { ink: '#3a1a16', accent: '#e8b04a', good: '#2f6b46', paper: '#f3e6c8', soft: '#8a6a4f', bad: '#a3121a', round: 6 },
  },
  player: { at: [1.6, 0, 8], yaw: -90, eye: CFG.player.eye, radius: CFG.player.radius[1] - 0.04, speed: CFG.player.run, jump: 0.34, reach: CFG.player.reach, strength: 14, climb: 0.45, arms: 'santa', quickTurn: true },
  lang: /^ru\b/i.test(navigator.languages?.[0] ?? navigator.language ?? '') ? 'ru' : 'en', sens: 1.7,
  buttons: ['grab', 'throw', { id: 'belly', icon: BELLY, label: 'Belly', key: 'KeyQ', cooldown: 0.9 }, 'jump'],
  text: { ru: { Grab: 'Взять', Throw: 'Бросить', Belly: 'Живот', Jump: 'Прыжок', Put: 'Положить', Use: 'Нажать', Eat: 'Съесть', Pet: 'Погладить' } }, seed: 7, save: { core: {} },
});
document.head.append(css);
const { player: P, W } = g, root = document.getElementById('iam');
/** Крыша 412, на ней сани и упряжка из цеха. */
let smoke = null; async function roofUp() {
  const [Pl, ...glb] = await Promise.all([g.world.place(ROOF), ...['sleigh', 'reindeer'].map((n) => fetch(`assets/models/${n}.glb`).then((r) => r.arrayBuffer()).then(async (b) => { const m = parseGlb(b, n); await g.view.models.load(m); W.lib.set('cex-' + n, modelOf(m, m.nodes.find((x) => x.mesh !== null))); }))]), S = Pl.spots;
  g.props.add({ id: 'roof-sleigh', tag: 'sleigh', model: 'cex-sleigh', at: S.sleigh.at, yaw: 90, fixed: true, grab: false, mat: 'wood', place: 'roof' }); for (const i of [1, 2]) g.props.add({ id: 'roof-deer-' + i, tag: 'deer', model: 'cex-reindeer', at: S['reindeer_' + i].at, yaw: -90 + (i === 1 ? 6 : -4), fixed: true, grab: false, mat: 'soft', place: 'roof' });
  { const ok = Pl.probes.filter((p) => p.m0[0] + p.m0[1] + p.m0[2] > 0.02), V = Pl.lit?.vol; if (V && ok.length < Pl.probes.length) { Pl.probes.length = 0; Pl.probes.push(...ok); g.view.light.setProbes(ok, { min: V.lo, max: V.hi, place: Pl.lit }); } }      // две пробы стоят в кладке трубы и чернят руки: их не считаем
  smoke = createSmoke({ scene: g.view.scene, at: ['smoke_home', ...Object.keys(S).filter((k) => k.startsWith('smoke_town'))].map((k) => S[k].at) }); return Pl;
}

// Новая ночь начинается на крыше: она видна первой, дом догружается следом. Продолжение и ссылки #go — сразу в доме
const F = g.flags, done0 = g.save.data.core?.done ?? [], ON_ROOF = ['roof', 'chimney', 'stuck'].includes(F.go) || (F.go === null && !F.skiptutor && !F.rest.length && !done0.includes('statue'));
if (ON_ROOF) await roofUp();
const place = await g.world.place(HOUSE, rules()), { doors } = dress(g.world, W, g.props.add, { ru: g.lang === 'ru' }); placeLive({ addProp: g.props.add });

// ---------- свет комнат: слои, запечённые в доме ----------
const LAMP = { living: 'living_lamp', foyer: 'foyer_lamp', kitchen: 'kitchen_hood', balcony: 'living_tree' }, lamps = {
  set(zone, on) { const k = LAMP[zone]; if (k) place.light(k, on ? 1 : 0, 0.25); }, dark(on) { for (const k of Object.values(LAMP)) place.light(k, on ? 0 : 1, on ? 0.08 : 0.6); if (on) place.light('living_tv', 0, 0.05); },
};

await g.sack.set({ model: 'assets/models/sack.glb', slow: 0 });
const core = createCore({ bus: g.bus, seed: 11, save: g.save.data.core ?? {} });
const [suit, people, dog] = await Promise.all([createSuit({ g, size: core.size() }), createPeople({ g, doors, who: ['mia', 'greg', 'denise', 'jake', 'walt'] }), createDog({ g })]); people.dog = dog;
const sound = createSound({ g, places: { clock: [10.7, 1.8, 6.4], fridge: [6.5, 1, 0.5], chimney: [0.4, 3, 8], fire: [0.5, 0.3, 8], greg: [3, 1, 10.9], tv: [5.4, 0.9, 11.6] } });
const freeze = createFreeze({ g, core, people, suit, sound, root });
const chimney = createChimney({ g, core, suit, root }), bridge = createBridge({ g, core, people, dog, suit, sound, freeze, lamps, chimney }), screen = createScreen({ g, core, bridge }), live = createLive({ g, core, people, dog, suit, sound, lamps }); live.shut = SHUT; const goals = createGoals({ g, core, bridge });

/* Поворот пальцем: разворот — один свайп в 330–380 px, быстрый доворачивает ещё (до ×1,4). Под лучом — вдвое спокойнее: взгляд там цел важнее скорости. */
{ const last = new Map(); let speed = 0; const drop = (e) => last.delete(e.pointerId);
  window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { g.input.sens = 1.7; return; } const a = last.get(e.pointerId), t = e.timeStamp; if (a) { const dt = Math.max(4, t - a.t), v = Math.hypot(e.clientX - a.x, e.clientY - a.y) / dt; speed += (v - speed) * 0.5; } last.set(e.pointerId, { x: e.clientX, y: e.clientY, t }); g.input.sens = freeze.stare(freeze.who) ? 0.9 : 1.7 * (1 + 0.4 * Math.min(1, Math.max(0, (speed - 0.5) / 2.2))); }, true);
  window.addEventListener('pointerdown', (e) => { speed = 0; last.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp }); }, true); window.addEventListener('pointerup', drop, true); window.addEventListener('pointercancel', drop, true); }

// ---------- прицел: мелочь рядом с холодильником и дверью важнее самого холодильника (ОБХОД КИТА) ----------
const pick0 = W.pick; W.pick = (o, d, opt = {}) => { const a = pick0(o, d, opt); if (!('stick' in opt) || !a?.target) return a; if (a.target.id.startsWith('plate')) { const b = pick0(o, d, { ...opt, ok: (x) => x.tag === 'cookie' && (!opt.ok || opt.ok(x)) }); return b && b.off < 10 && b.dist < a.dist + 0.25 ? b : a; } if (!a.target.fixed || a.target.size < 0.6) return a; const b = pick0(o, d, { ...opt, ok: (x) => !x.fixed && x.grab && (!opt.ok || opt.ok(x)) }); return b && b.off < 8 && b.dist < a.dist + 0.8 ? b : a; };
// ---------- руки заняты, а перед тобой письмо или семейная игрушка: меняем одно на другое, класть и нагибаться второй раз не надо ----------
const SWAP = ['letter', 'heirloom'], swap = () => { const h = P.held, a = P.aim; return h && a && a !== h && a.grab && !a.use && SWAP.includes(a.tag) && !h.spec?.data?.food && !['gift', 'parcel', 'candy'].includes(h.tag) ? a : null; };
// ---------- руки: съедобное в руке главная кнопка ест; «живот» — толчок всем телом ----------
const main0 = W.main, will0 = W.mainWill; W.mainWill = () => (bridge.dogNear() && !P.held ? 'use' : goals.now ? 'drop' : swap() ? 'grab' : will0()); const food = () => { const h = P.held; if (h?.tag === 'candy' && core.tasks().some((t) => t.id === 'stockings')) return null; return h?.spec?.data?.food ? h : null; };
W.main = () => { if (bridge.dogNear()) { const feed = P.held && ['dogfood', 'meat', 'cookie'].includes(P.held.tag); if (!P.held || feed) { g.emit('use', { id: 'biscuit', tag: 'dog', by: 'player', pos: dog.pos, on: true }); dog.wag = 5; dog.hop = 1; g.audio.sfx('pant', { pos: dog.pos }); g.fx.burst([dog.pos[0], dog.pos[1] + 0.5, dog.pos[2]], 'hearts', { n: feed ? 7 : 3 }); return 'use'; } } if (P.held && goals.put()) return 'drop'; const s = swap(); if (s) { W.drop({ soft: true }); return W.grab(s) && 'grab'; } const a = P.aim, f = food(); if (f && !(a?.use && a !== f)) { g.emit('use', { id: f.id, tag: f.tag, by: 'player', pos: W.eye(), on: true }); return 'use'; } return main0(); };
const face0 = g.input.face; g.input.face = (id, o) => { if (id === 'grab' && !P.held && bridge.dogNear()) return face0(id, { ...o, icon: 'use', label: 'Pet', dim: false }); if (id === 'grab' && o.icon && food() && !(P.aim?.use && P.aim !== P.held)) return face0(id, { ...o, icon: 'grab', label: 'Eat', dim: false }); if (id === 'throw' && !P.held) return face0(id, { ...o, dim: true }); return face0(id, o); };
g.on('button', (e) => { if (e.id !== 'belly' || !e.down || g.paused) return; const d = [-Math.sin(P.yaw), 0, -Math.cos(P.yaw)]; P.vel[0] += d[0] * 3.6; P.vel[2] += d[2] * 3.6; suit.bump(); g.audio.sfx('swing', { pitch: 0.7 }); g.after(0.13, () => belly(d)); });
function belly(d) {
  const o = [P.pos[0], P.pos[1] + 0.95, P.pos[2]], hit = W.pick(o, d, { cone: 30, near: 48, ok: (p) => p.state === 'free' }), reach = 1.15;
  if (hit && hit.dist < reach) { const p = hit.target; suit.poke(0, 0.35, 0.18, 1.3); g.emit('hit', { id: 'belly', tag: 'belly', by: 'player', target: p.id, targetTag: p.tag, pos: hit.pos, mat: p.mat, force: 5 }); if (!p.fixed && !p.spec.data?.heavy) W.knock(p, [d[0], 0.35, d[2]], 5, 'player'); g.fx.shake(0.2); return; }
  for (const c of g.npc.list) { const v = [c.pos[0] - P.pos[0], c.pos[2] - P.pos[2]], D = Math.hypot(...v); if (D < 1.25 && (v[0] * d[0] + v[1] * d[2]) / D > 0.5) { g.audio.sfx('boing'); suit.poke(0, 0.3, 0.2, 1.4); c.mood('surprised', 1); return; } }
  if (!g.world.ray(o, [o[0] + d[0] * 0.95, o[1], o[2] + d[2] * 0.95], { onlyStatic: true }).clear) { P.vel[0] = -d[0] * 2.4; P.vel[2] = -d[2] * 2.4; suit.poke(0, 0.3, 0.2, 1.5); g.audio.sfx('boing', { pitch: 0.8 }); g.fx.shake(0.25); core.noise(0.12, P.pos, 'bump'); }
}
g.onStep((dt, now) => { suit.step(FEEL); P.slow = core.slow(); live.step(dt, now); });
g.onFrame((dt, now) => { sound.frame(dt, now); doze(now - (sound.snored ?? 0)); freeze.frame(dt, now); suit.frame(dt, now); dog.frame(dt, now); smoke?.frame(now, g.place?.name === 'roof', g.view.size[1] * g.view.px * 0.9); chimney.frame(dt, now); screen.frame(dt, now); goals.frame(now); });

// ---------- читы и ссылки ----------
function scene() {      // сразу «замри»: ты сбоку от ёлки, лестница перед тобой, Мия наверху
  freeze.reset(); core.goTask('stockings'); P.teleport([3.7, 0, 8.4], 250); P.pitch = -8 * Math.PI / 180; const m = people.all.mia; people.stop('mia'); m.away = false; m.legs = null; m.n.show(true); m.n.teleport([7.9, 3.2, 11.2], 180); bridge.tick(); core.people.mia.pos = m.n.pos; core.state.visit = null; core.state.quietUntil = 0; core.people.mia.lastUp = -1e9; core.people.mia.job = null; core.noise(1, P.pos, 'cheat'); core.people.mia.heard = 100; core.people.mia.heardAt = [...P.pos]; core.people.mia.turns = 0; core.state.decor.length = 0; suit.undress(); for (const p of Object.values(core.people)) if (p !== core.people.mia) p.heard = 0;      // остальные спят: сцена на двоих
}
/** Бросить туториал и трубу: переход к любому месту. */
const skip = () => { freeze.reset(); chimney.stop(); core.leaveGame(); if (core.state.visit) core.state.visit = null; root.querySelector('.hud').classList.remove('early', 'intro'); if (P.seat) P.sit(null); };
const PLACES = [['roof', 'Roof', 'Крыша'], ['chimney', 'Chimney', 'Труба'], ['living', 'Living room', 'Гостиная'], ['foyer', 'Hallway', 'Прихожая'], ['balcony', 'Balcony', 'Балкон'], ['landing', 'Upstairs', 'Второй этаж']], SPOT = { living: [[1.6, 0, 8], -90], foyer: [[9.6, 0, 10.4], 0], balcony: [[3.2, 3.2, 4.6], 180], landing: [[9.4, 3.2, 9.6], 0] };
const STAND = { statue: SPOT.living, first: SPOT.living, crunch: SPOT.living };
const cheats = g.cheats({
  go: () => [...PLACES.map(([id, en, ru]) => ({ id, label: { en, ru }, group: 'Rooms' })), ...TASKS.map((t) => ({ id: t.id, label: { en: t.title[0], ru: t.title[1] }, done: core.isDone(t.id), group: 'Tasks' }))],
  async onGo(id) {
    skip(); if (['roof', 'chimney', 'stuck'].includes(id)) { core.goTask('stuck'); if (!g.places.roof) await roofUp(); if (id === 'roof') { onRoof(); return; } const go = () => { sound.out = true; core.fx('start:chimney'); }; if (g.place?.name === 'roof') go(); else g.travel({ place: 'roof', to: [0.6, 9.3, 8], yaw: -72, out: 0.1, hold: 0.1, into: 0.4, mid: go }); return; }
    if (g.places.roof && g.place?.name !== 'house') g.travel({ place: 'house', to: [1.4, 0, 8], yaw: -90, out: 0.05, hold: 0.05, into: 0.3, mid: () => to(id) }); else to(id);
  },
  onUnlock(on) { core.state.unlockAll = on; }, onNofail(on) { core.state.nofail = on; }, onMoney(n) { core.state.bells += n; g.hud.money(core.state.bells); },
  extra: [{ id: 'freeze', label: 'Freeze scene', on: () => { g.tutor?.skip(); skip(); scene(); } }, ...[1, 2, 3].map((n) => ({ id: 'belly=' + n, label: 'Belly ' + n, on: () => { core.state.belly = [15, 50, 85][n - 1]; suit.setSize(n - 1); } }))],
});
/** Начало ночи: труба прямо перед тобой, за ней город и луна; сани остались за плечом. */
function onRoof() { sound.out = true; chimney.roof = true; root.querySelector('.hud').classList.add('early'); const y = g.world.ray([2.05, 11, 4.55], [2.05, 7, 4.55], { onlyStatic: true }), at = [2.05, (y.clear ? 8.7 : y.pos[1]) + 0.02, 4.55]; if (g.place?.name === 'roof') { P.teleport(at, 158); P.pitch = 0.03; } else g.travel({ place: 'roof', to: at, yaw: 158, out: 0.1, hold: 0.1, into: 0.4 }); }
g.on('travel.mid', (e) => { sound.out = e.place === 'roof'; });
function to(id) {
  if (SPOT[id]) { if (core.state.tutorial) core.goTask('stockings'); P.teleport(...SPOT[id]); return; }
    core.goTask(id); const t = TASKS.find((x) => x.id === id), p = STAND[id] ? null : core.place(t.at); if (!p) { P.teleport(...(STAND[id] ?? SPOT.living)); return; } if (ZONES[t.at]) { P.teleport(...(SPOT[t.at] ?? SPOT.living)); return; } near(p);
}
/** Встать рядом с вещью лицом к ней: свободный пол, вещь видно. */
function near(p) {
  const y = p[1] > 3 ? 3.2 : 0; for (const d of [1.15, 1.5, 2]) for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, x = p[0] + Math.sin(a) * d, z = p[2] + Math.cos(a) * d; if (!HERE.has(zoneAt([x, y + 0.05, z])) || Math.abs(zoneFloor(x, y, z)) > 0.06 || ![[0.32, 0], [-0.32, 0], [0, 0.32], [0, -0.32]].every(([u, w]) => g.world.ray([x + u, y + 1.7, z + w], [x + u, y + 0.15, z + w], { onlyStatic: true }).clear)) continue; const e = [x, y + 1.6, z]; if (!g.world.ray(e, [p[0] + (e[0] - p[0]) * 0.25, Math.max(p[1], y + 0.1) + 0.1, p[2] + (e[2] - p[2]) * 0.25], { onlyStatic: true }).clear) continue; P.teleport([x, y, z], Math.atan2(-(p[0] - x), -(p[2] - z)) * 57.29578); P.pitch = Math.atan2(p[1] + 0.1 - e[1], d); return true; }
  P.teleport([p[0], y, p[2] + 1.2], 0); return false;
}
function zoneFloor(x, y, z) { const h = g.world.ray([x, y + 1.2, z], [x, y - 1, z], { onlyStatic: true }); return h.clear ? 9 : h.pos[1] - y; }
// «пропустить туториал» — из меню, из читов и по ссылке: дальше сразу первое дело гостиной
g.on('cheat', (e) => { if (e.id === 'skiptutor') { const T = core.state.tutorial; skip(); if (T) { core.goTask('stockings'); P.teleport(...SPOT.living); } } }); g.on('tutor.done', (e) => { if (e.skipped && core.state.tutorial && core.state.game?.id === 'chimney') { skip(); core.goTask('stockings'); P.teleport(...SPOT.living); } });

createTutorial({ g, core, roof: () => chimney.roof || !!chimney.climb });
core.start({ roof: ON_ROOF }); if (ON_ROOF) onRoof(); await g.start(); Object.assign(g.hook, { core, freeze, people, dog, suit, sound, scene, at, place, chimney, live, screen, bridge, cheats, near, goals });
