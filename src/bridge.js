/* src/bridge.js — обвязка: события кита → ядро, команды ядра do.* → кит. Ось поворота: у кита 0 смотрит на −z, у ядра на +z. */
import { DEG } from '../kit/math.js';
import { zoneAt, ZONES } from './content.js';

export function createBridge({ g, core, people, dog, suit, sound, freeze, lamps, chimney }) {
  const P = g.player, W = g.W, B = { sent: 0, gone: new Map() };
  /** Такт ядра: где игрок и люди. freeze.assist — поворот, который сделали не вы, а глаза Санты: в движение не идёт. */
  B.tick = () => core.tick(W.t, { player: [...P.pos], yaw: ((P.yaw - freeze.assist) / DEG + 180), pitch: P.pitch / DEG, air: !P.grounded, people: people.positions() });
  g.onStep(() => B.tick());
  /** Второй и третий встают сбоку от первого и смотрят на Санту: главное лицо — по центру, остальные — рамкой. */
  const join = (id) => { const p = people.all[id], v = core.state.visit, k = v ? v.who.indexOf(id) : 1, lead = people.all[v?.lead]?.n.pos ?? P.pos, base = Math.hypot(lead[0] - P.pos[0], lead[2] - P.pos[2]) < 3 ? Math.atan2(lead[0] - P.pos[0], lead[2] - P.pos[2]) : P.yaw + Math.PI; let to = null; for (const [a, d] of [[0.62, 1.75], [-0.62, 1.75], [0.95, 1.6], [-0.95, 1.6], [0.5, 2.2], [-0.5, 2.2]].slice(k > 1 ? 1 : 0)) { const x = P.pos[0] + Math.sin(base + a) * d, z = P.pos[2] + Math.cos(base + a) * d, y = P.pos[1]; if ([[0, 0], [0.26, 0], [-0.26, 0], [0, 0.26], [0, -0.26]].every(([u, w]) => g.world.ray([x + u, y + 1.7, z + w], [x + u, y + 0.12, z + w], { onlyStatic: true }).clear)) { to = [x, y, z]; break; } } people.go(id, to ?? [P.pos[0] + Math.sin(base + 0.7) * 1.8, P.pos[1], P.pos[2] + Math.cos(base + 0.7) * 1.8], { speed: 1.5, why: 'join', done: () => { p.n.lookAt('player').mood('suspicious'); p.n.body.turnTo = Math.atan2(P.pos[0] - p.n.pos[0], P.pos[2] - p.n.pos[2]); } }); };
  g.on('visit.end', () => { for (const p of Object.values(people.all)) if (p.id !== freeze.who) { p.n.lookAt(null); p.n.body.turnTo = null; } });
  g.on('do.go', (e) => { if (e.npc === 'biscuit') { const back = () => g.after(3.5, () => dog.mood === 'here' && dog.home()); if (!dog.inSack && dog.mood !== 'chase') dog.go(e.to, { speed: e.speed, done: () => { dog.mood = 'here'; dog.wag = 3; g.audio.sfx('pant', { pos: dog.pos }); back(); } }); return; } if (!people.all[e.npc]) return; if (e.why === 'home' && freeze.home(e.npc, e.to)) return; if (e.why === 'join') { join(e.npc); return; } if (e.why === 'stare' || (e.why !== 'home' && freeze.stare(e.npc))) return; people.go(e.npc, e.to, { speed: e.speed, why: e.why, near: e.why === 'check' ? 0.7 : 0.15, done: e.why === 'home' ? () => { if (freeze.who === e.npc) g.torch.give(null); } : null }); });
  let talk = 0, talker = null; g.on('do.say', (e) => { const p = people.all[e.npc]; if (!p || p.away) return; const wait = talker !== e.npc && talk > g.now ? talk - g.now + 0.2 : 0; talk = g.now + wait + 3; talker = e.npc; g.after(wait, () => p.n.say({ en: e.text[0], ru: e.text[1] }, 3.4)); });      // двое разом не говорят
  g.on('dog.bark', () => { dog.bark(); g.after(0.7, () => dog.bark()); });
  g.on('do.teleport', (e) => { if (e.why === 'pop') return chimney.pop(e.to); if (e.why === 'chimney') { g.fx.flash('#000000', 0.9, 1); return chimney.land(e.to); } g.fx.flash('#000000', 0.9, 1); P.teleport(e.to); });
  g.on('do.light', (e) => lamps.set(e.zone, e.on)); g.on('do.dark', (e) => lamps.dark(e.on));
  g.on('do.fall', (e) => people.all[e.npc]?.n.fall([0, 0, 2]));
  const gone = (id) => { const p = W.prop(id); if (p) { g.props.remove(p); B.gone.set(id, p.spec); } };
  B.take = gone;
  g.on('do.eat', (e) => { gone(e.id); g.audio.sfx('crunch'); g.after(0.4, () => g.audio.sfx('chew')); g.fx.shards(W.eye().map((v, i) => v + W.dir()[i] * 0.35 - (i === 1 ? 0.1 : 0)), ['#b9803f', '#8a5a2a'], { n: 9, size: 0.012, power: 0.5 }); suit.kick(0.35); });
  g.on('do.spawn', (e) => { const s = B.gone.get(e.id); if (s) { B.gone.delete(e.id); g.props.add({ ...s, at: e.at }); } });
  // ---------- мешок: вещь уходит из мира вместе со своим описанием и возвращается такой же ----------
  const front = (d = 0.8, y = 0.9) => [P.pos[0] - Math.sin(P.yaw) * d, P.pos[1] + y, P.pos[2] - Math.cos(P.yaw) * d];
  /** Пёс перед тобой на расстоянии руки: его можно погладить, накормить и посадить в мешок. */
  B.dogNear = () => { if (dog.inSack || core.state.visit) return false; const e = W.eye(), d = W.dir(), v = [dog.pos[0] - e[0], dog.pos[1] + 0.25 - e[1], dog.pos[2] - e[2]], D = Math.hypot(...v); if (D > 2.3 || Math.hypot(v[0], v[2]) > 1.45) return false; const c = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / D; return c > (P.aim ? (P.aim.fixed ? 0.95 : 0.985) : 0.86); };
  /** В мешок: вещь из рук или Бисквит. Событие place {zone: 'sack'} шлёт кит, ядро слышит его само. */
  B.stuff = (id) => {
    if (g.sack.full) { g.hud.toast({ en: 'The sack is full', ru: 'Мешок полон' }); return null; }
    if (id === 'biscuit') { dog.stop(); if (!g.sack.put('biscuit')) return null; dog.inSack = true; g.after(0.3, () => g.audio.sfx('pant')); return id; }
    return g.sack.put(id);
  };
  const GIFT = ['#b3202a', '#2f6b46', '#2f5b8a', '#8a4a9a', '#1f1c1c'], box = (id, at) => { const c = GIFT[/coal$/.test(id) ? 4 : [...id].reduce((a, x) => a + x.charCodeAt(0), 0) % 4]; return { id, tag: 'gift', at, mat: 'paper', mass: 1.5, grab: 'one', parts: [{ g: 'b', c, s: [0.26, 0.2, 0.22], p: [0, 0.1, 0], round: 0.012 }, { g: 'b', c: '#e8c35a', s: [0.036, 0.206, 0.226], p: [0, 0.101, 0], round: 0.003 }, { g: 'b', c: '#e8c35a', s: [0.266, 0.206, 0.036], p: [0, 0.101, 0], round: 0.003 }, ...[-1, 1].map((k) => ({ g: 'o', c: '#e8c35a', s: [0.05, 0.034, 0.05], p: [k * 0.04, 0.222, 0], r: [90, 0, k * 32] }))] }; };
  const hand = (id) => { const at = front(0.6, 1), p = W.prop(id) ?? g.props.add(id.startsWith('gift:') ? box(id, at) : { ...B.gone.get(id), id, at }); if (P.held && P.held !== p) W.drop({ soft: true }); g.props.give(p); };
  const letDog = () => { dog.inSack = false; dog.mood = 'here'; dog.wag = 5; dog.bark(); g.after(5, () => !dog.inSack && dog.mood === 'here' && dog.home()); };
  g.on('do.sack', (e) => {
    if (e.out) { if (!g.sack.take(e.out, { quiet: true }) && e.out !== 'biscuit') hand(e.out); if (e.out === 'biscuit') letDog(); }
    if (e.dump) { g.fx.shake(0.4); suit.kick(1); g.sack.dump({ quiet: true }); if (e.dump.includes('biscuit')) g.after(0.3 + e.dump.length * 0.09, letDog); }
    if (e.back) g.sack.put(e.back, { quiet: true });
  });
  g.on('gift.pick', (e) => hand(`gift:${e.who}:${e.gift}`)); g.on('do.drop', (e) => { if (P.held?.id === e.id) W.drop({ soft: true }); });
  /** Снежный шар: всё съеденное и разбитое — на местах. Что в мешке и в руках, остаётся у тебя. */
  g.on('do.reset', () => { for (const [id, s] of B.gone) if (!W.prop(id)) g.props.add({ ...s }); B.gone.clear(); g.reset({ sack: true, player: false }); });
  g.on('do.anim', (e) => { const p = people.all[e.npc]; if (p && !p.away && e.name === 'vacuum') g.audio.sfx('vac', { pos: p.n.pos }); });
  g.on('belly', (e) => { suit.setSize(e.size); g.audio.sfx('boing', { pitch: [1.3, 1, 0.75][e.size] }); }); if (core.size() !== suit.size) suit.setSize(core.size());
  // звуки шага и скрипа — из ядра: там же, где шум
  g.on('step', (e) => { sound.run = e.gait === 'run' ? Math.min(1, sound.run + 0.12) : Math.max(0, sound.run - 0.06); const v = { sneak: 0.22, walk: 0.55, run: 1 }[e.gait]; g.audio.sfx(P.pos[1] > 6.5 ? 'snowstep' : 'boot', { vol: v, pitch: [1.15, 1, 0.86][core.size()] * (0.95 + g.rng() * 0.1) }); if (suit.decor.length) g.audio.sfx('jingle', { vol: 0.3 * v * suit.decor.length }); suit.kick(e.gait === 'run' ? -0.22 : -0.08); });
  g.on('din', (e) => { if (e.why === 'creak') sound.creak(core.size(), e.pos); });
  g.on('push.no', () => { g.audio.sfx('boing'); suit.kick(1); });
  // ОБХОД КИТА: говорящего нет в кадре — у реплики стрелка в его сторону
  const said = new Map(), bub0 = g.hud.bubble; g.hud.bubble = (c, what, sec) => { bub0(c, what, sec); if (what === null || what === undefined) said.delete(c); else if (!said.get(c)?.isConnected) said.set(c, [...g.hud.root.querySelectorAll('.bubble')].pop()); };
  g.onFrame(() => { for (const [c, e] of said) { if (!e?.isConnected) { said.delete(c); continue; } if (!e.classList.contains('side')) continue; const h = c.headPos?.() ?? c.pos, P0 = g.view.camera.position, yaw = P.yaw, v = [h[0] - P0.x, h[1] - P0.y, h[2] - P0.z], x = v[0] * Math.cos(yaw) - v[2] * Math.sin(yaw), z = -(v[0] * Math.sin(yaw) + v[2] * Math.cos(yaw)), r = e.getBoundingClientRect(), root = g.hud.root.getBoundingClientRect(), left = r.left - root.left < 30, right = root.right - r.right < 30, a = left ? Math.PI : right ? 0 : z < 0 ? (x < 0 ? Math.PI : 0) : v[1] > 0 ? -Math.PI / 2 : Math.PI / 2; e.style.setProperty('--ba', a + 'rad'); e.style.setProperty('--bx', Math.cos(a) * (r.width / 2 + 5) + 'px'); e.style.setProperty('--by', Math.sin(a) * (r.height / 2 + 5) + 'px'); } });
  // сохранение: по важным событиям, не чаще раза в секунду
  let at = 0; for (const k of ['task.done', 'gift', 'clue', 'find', 'visit.ok', 'belly', 'visit.key']) g.on(k, () => { if (g.now > at) { at = g.now + 1; g.after(0.2, () => g.save.patch({ core: core.save() })); } });
  B.zone = () => zoneAt(P.pos); B.name = (z) => ZONES[z]?.name; return B;
}
