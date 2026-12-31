/* kit/index.js — createGame(): собирает мир, картинку, руки, персонажей, звук и экран в одну игру.
   Справочник с примерами — README.md кита. Правил игры здесь нет: кит шлёт факты в g.bus, решает ядро игры. */
import RAPIER from '../vendor/rapier.js';
import { THREE } from './three.js';
import { mulberry32, createBus, createSave, createMeter, createFSM, createTasks, createLevel } from './pure.js';
import { createWorld, FEEL, MATS } from './world.js';
import { createScreen, frameOf, toFrame, toWindow } from './screen.js';
import { createView, LOOK } from './view.js';
import { createHands, ARMS } from './hands.js';
import { createNpcs, createFigure, MOODS, POSES, WEAR, GAITS } from './npc.js';
import { createActors } from './actor.js';
import { createHud } from './hud.js';
import { createGuide } from './guide.js';
import { createTutor, createCheats, parseFlags } from './tutor.js';
import { WORDS, langOf } from './words.js';
import { createInput, TOUCH } from './input.js';
import { createSwipe, stickAt } from './swipe.js';
import { createAudio, VOICES } from './audio.js';
import { createFx } from './fx.js';
import { loadPlace, buildPlace } from './place.js';
import { createSack } from './sack.js';
import { createSackView } from './sackview.js';
import { createTorch, TORCH } from './torch.js';
import { createBeam } from './beam.js';
import { DEG, clamp, add, sub, mul, mix, norm, dist, len, qRot } from './math.js';
import { project, boxInLens, makeLens, rayAt } from './lens.js';

export { frameOf, toFrame, toWindow, mulberry32, createBus, createSave, createMeter, createFSM, createTasks, createLevel, createTutor, createCheats, parseFlags, project, boxInLens, makeLens, rayAt, FEEL, LOOK, TOUCH, MATS, MOODS, POSES, WEAR, GAITS, ARMS, VOICES, TORCH, THREE, createSwipe, stickAt };
const QUIET = new Set(['noise', 'look', 'npc.hear', 'enter', 'leave', 'swing']);      // в журнал не пишутся: слишком часто

export async function createGame(opt) {
  const q = new URLSearchParams(location.search), hash = () => location.hash.slice(1), dev = hash().split('&').includes('dev') || q.has('dev');
  const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('./ui.css', import.meta.url).href }), cssOk = new Promise((ok) => { css.onload = css.onerror = ok; }); document.head.append(css);
  const root = document.getElementById('iam') ?? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'iam' })); let canvas = root.querySelector('canvas.world'); if (!canvas) root.prepend(canvas = Object.assign(document.createElement('canvas'), { className: 'world' }));
  const screen = createScreen(root, { full: opt.fullscreen !== false }), theme = { palette: {}, ...opt.theme }, lang = q.get('lang') ?? opt.lang ?? langOf(opt.langs ?? ['en', ...Object.keys(opt.text ?? WORDS)]), bus = createBus();
  await Promise.all([RAPIER.init(), cssOk]); if (theme.font?.url) { const f = new FontFace(theme.font.family, `url(${theme.font.url})`, { weight: '100 1000' }); document.fonts.add(await f.load()); theme.hud = { font: theme.font.family, ...theme.hud }; } await Promise.all([document.fonts.load('900 20px KitFont', 'Aa'), lang === 'ru' && document.fonts.load('900 20px KitFont', 'Яя')]).catch(() => {});

  const text = opt.text ?? {}, t = (k) => { if (k && typeof k === 'object') return k[lang] ?? k.en ?? ''; return text[lang]?.[k] ?? WORDS[lang]?.[k] ?? text.en?.[k] ?? String(k ?? ''); };
  const save = createSave(opt.id + '.v1', { mute: false, unlockAll: false, ...opt.save }), reduced = q.has('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches; root.classList.toggle('calm', reduced);
  const W = createWorld({ RAPIER, bus, player: opt.player, pal: theme.palette }), P = W.player, view = createView({ canvas, W, theme, dev, quality: { rung: q.has('rung') ? +q.get('rung') : null, saved: Date.now() - (save.data.pace?.at ?? 0) < 3 * 864e5 ? save.data.pace : null, on: (go, keep) => { log('event', 'pace', `${go.rung}/${go.load} ${go.why}`); if (keep) save.patch({ pace: { ...keep, at: Date.now() } }); } } }); view.calm = reduced;
  const paused = new Set(), steps = [], frames = [], screens = new Map();
  const g = { id: opt.id, THREE, bus, on: bus.on, emit: (kind, d = {}) => bus.emit(kind, { t: W.t, ...d }), save, t, lang, theme, W, view, player: P, rng: mulberry32(opt.seed ?? 1), screenName: 'game', running: false, speed: 1, calm: reduced, display: screen, get now() { return W.t; }, get paused() { return paused.size > 0; } };
  const log = (kind, name, info) => { if (opt.log !== false) console.log('[game] ' + JSON.stringify({ t: Math.round(W.t * 1000) / 1000, kind, name, ...(info && { info }) })); };
  g.log = log;
  g.pause = (why, on = true) => { on ? paused.add(why) : paused.delete(why); if (on) { input.releaseAll(); W.useEnd(); } audio.pause(paused.has('hidden')); last = performance.now(); };

  const audio = g.audio = createAudio({ W, muted: save.data.mute || q.has('mute'), onMute: (v) => save.patch({ mute: v }) });
  const fx = g.fx = createFx({ view, W, root, theme, reduced });
  const hud = g.hud = createHud({ root, screen, W, view, bus, theme, t, onPause: (v) => g.pause('card', v) });
  const hands = g.hands = createHands({ view, W, theme, kind: opt.player?.arms ?? 'human' });
  const actors = createActors({ view, light: view.light, W }), ncs = createNpcs({ W, view, theme, seed: opt.seed ?? 5, actors });
  /** Фонарик: g.torch.give('greg').aim('belly') — README, «Фонарик». */
  const torch = g.torch = createTorch({ W, emit: g.emit }), beam = createBeam({ view, torch, W }); view.beam = beam;
  /** Мешок: g.sack.set({ cap, slow, model }).put() / take() / dump() — README, «Мешок». */
  g.sack = createSack({ W, emit: g.emit, place: () => view.placed?.name }); const sackView = createSackView({ S: g.sack, W, view, hands, audio, fx, npcs: ncs });

  // ---------- мир для игр ----------
  const loading = new Map(); g.places = {};
  g.world = { box: W.box, plane: W.plane, ramp: W.ramp, stairs: W.stairs, room: W.room, model: W.model, zone: W.zone, light: view.addLight, label: (o) => { const m = view.label(o); view.scene.add(m); return { set: m.userData.write, mesh: m, remove: () => view.dropLabel(m) }; }, inside: W.inside, ray: W.ray, cone: W.cone, noise: W.noise, get zones() { return W.zones; },
    /** Сцена таблицей: [{ k: 'box', … }, { k: 'prop', … }, { k: 'npc', … }] — k — имя метода. Возвращает созданное по id. */
    build(spec) { const out = {}; for (const { k, ...o } of spec) { const f = { prop: g.props.add, npc: g.npc.add }[k] ?? g.world[k]; if (typeof f !== 'function') throw new Error('Сцена: не знаю k=' + k); const r = f(o); if (r?.id) out[r.id] = r; else if (o.id) out[o.id] = r; } return out; },
    /** Место из Blender: await g.world.place('assets/place/diner', { props: { duck: { mass: 0.1 }, 'stool*': { grab: 'two' } } }) → { spots, zones, props, doors }.
        Мест может быть несколько: первое видно сразу, следующие ждут спрятанными (on: true — показать), переход — g.travel. Можно звать и во время игры: грузится по кусочку. */
    place: (url, o = {}) => { const name = o.name ?? url.replace(/\/?(place\.json)?$/, '').split('/').pop(); if (g.places[name] || loading.has(name)) throw new Error('Место уже есть: ' + name); const job = (async () => {
      const read = async (u, as) => { const r = await fetch(u); if (!r.ok) throw new Error(`Место: нет файла ${u} (${r.status})`); return as === 'json' ? r.json() : r.arrayBuffer(); }, late = live, rest = late ? () => new Promise((ok) => setTimeout(ok, 6)) : null, on = o.on ?? !Object.keys(g.places).length, data = await loadPlace(url, read); await rest?.();
      const n0 = W.props.length, Pl = buildPlace(W, data, { ...o, name, on }); if (late) W.settleNew(W.props.slice(n0)); await rest?.(); await view.showPlace(Pl, { on, rest }); g.places[name] = Pl; Pl.show = (v = true) => { view.turnPlace(Pl, v); g.place = view.placed ?? Pl; return Pl; }; if (on || !g.place) g.place = Pl;
      log('event', 'place', `${name}: вещей ${Object.keys(Pl.props).length}, дверей ${Object.keys(Pl.doors).length}, оболочек ${Pl.shells.length}${on ? '' : ', спрятано'}`); return Pl; })(); loading.set(name, job); job.finally(() => loading.delete(name)).catch(() => {}); return job; },
    /** Перепечь тени и участки после правки неподвижного мира на ходу. */
    bake: () => view.bake() };
  g.props = { get list() { return W.props; }, get: W.prop, add(o) { const p = W.addProp(o); if (live) { view.meshOf(p); p.home = { pos: [...p.pos], q: [...p.q] }; } return p; }, remove(p) { p = typeof p === 'string' ? W.prop(p) : p; view.dropMesh(p); W.removeProp(p); }, move: (p, at, yaw) => W.move(typeof p === 'string' ? W.prop(p) : p, at, yaw === undefined ? undefined : [0, Math.sin(yaw * DEG / 2), 0, Math.cos(yaw * DEG / 2)]), break: (p, by = 'world') => W.breakProp(typeof p === 'string' ? W.prop(p) : p, by), knock: W.knock, center: W.center, facing: W.facing,
    /** Дать предмет в руки или забрать из рук без анимации взятия. */
    give: (p) => W.grab(typeof p === 'string' ? W.prop(p) : p), use: (p, on, by) => W.use(typeof p === 'string' ? W.prop(p) : p, on, by), label: (p, i, txt, col) => view.meshOf(p).userData.labels?.[i]?.userData.write(txt, col) };
  W.onSpawn = (p) => view.meshOf(p); W.onGone = (p) => view.dropMesh(p);
  g.npc = { get list() { return ncs.list; }, get: ncs.get, add: (o) => ncs.add(o, npcHooks), load: ncs.load, clips: ncs.clips, moods: MOODS, poses: POSES, gaits: GAITS };
  const voiceOf = (c) => c.body.spec.voice ?? 'man', babble = (c, sec, mood = c.moodName) => audio.voice(voiceOf(c), mood, { sec, pos: c.headPos() });
  const npcHooks = {
    say(c, what, sec) { hud.bubble(c, what, sec); if (what !== null) { const len = Array.isArray(what) ? what.length * 5 : String(what).length; babble(c, Math.min(sec, 0.35 + len * 0.045)); if (Array.isArray(what) && what.includes('noise')) W.after(0.25, () => audio.sfx('static', { pos: c.headPos() })); log('event', 'say', `${c.id}: ${Array.isArray(what) ? what.join(' ') : what}`); } },
    hit(c, e) { audio.sfx(e.part === 'head' ? 'bonk' : 'hit.soft', { pos: e.pos }); fx.burst(e.pos, e.part === 'head' ? 'stars' : 'spark'); if (e.part !== 'hands') babble(c, 0.3, 'surprised'); }, fall(c) { audio.sfx('whistle', { pos: c.pos }); babble(c, 0.5, 'panic'); }, lift(c) { babble(c, 0.7, 'panic'); },
    down(c) { audio.sfx('thud', { pos: c.pos }); fx.burst(add(c.pos, [0, 0.15, 0]), 'poof', { n: 16 }); fx.burst(add(c.headPos(), [0, 0.3, 0]), 'stars'); if (dist(c.pos, P.pos) < 7) fx.shake(0.45); }, up() {},
  };

  // ---------- отклик: звук, частицы, толчок камеры, вибрация — в тот же кадр ----------
  const colors = (p) => p.model?.glb ? view.models.colors(p.model) : [...new Set((p.spec.parts ?? []).flatMap((d) => d.parts ? d.parts.map((x) => x.c) : [d.c]).filter(Boolean))];
  const near = (pos, r = 5) => clamp(1 - dist(pos, W.eye()) / r);
  const feel = opt.feel ?? {};      // feel.grab(e, p) → false — игра рисует отклик сама
  const react = {
    grab(e) { const p = W.prop(e.id); if (e.by !== 'player') return; if (p) hands.on.grab(p); audio.sfx('grab', { pitch: p ? clamp(1.25 - p.size * 0.6, 0.7, 1.3) : 0.7 }); fx.buzz(12); }, drop(e) { const p = W.prop(e.id); if (e.by !== 'player') return; if (p && !e.slot) hands.on.release(p, 'put'); if (!e.soft) audio.sfx('put'); },
    throw(e) { const p = W.prop(e.id); if (e.by === 'player') { if (p) hands.on.release(p, 'throw'); view.kick = reduced ? 0.4 : 2.2; fx.buzz(18); } audio.sfx('throw', { pos: e.by === 'player' ? null : e.pos, pitch: p ? clamp(1.2 - p.mass * 0.12, 0.6, 1.2) : 1 }); }, swing(e) { hands.on.swing(P.held?.state === 'held' ? P.held : null); audio.sfx('swing'); },
    hit(e) { audio.sfx('punch'); if (e.mat) audio.sfx('hit.' + (MATS[e.mat] ? e.mat : 'wood'), { pos: e.pos }); fx.burst(e.pos, 'spark'); fx.shake(0.28); fx.buzz(25); }, land(e) { if (e.id === 'player') { hands.on.land(e.speed); audio.sfx('thud', { vol: clamp(e.speed / 9, 0.2, 0.9) }); if (e.speed > 5) fx.burst(add(P.pos, [0, 0.05, 0]), 'dust'); return; } audio.sfx('land.' + e.mat, { pos: e.pos, vol: clamp(e.speed / 7, 0.12, 1.25) }); if (e.speed > 4.5) { fx.burst(e.pos, 'dust', { n: 5 }); if (e.speed > 7) fx.shake(0.12 * near(e.pos)); } },
    break(e) { const p = W.prop(e.id); if (!p) return; const c = p.brk?.color ? [p.brk.color].flat() : colors(p); audio.sfx('break.' + (p.brk?.sound ?? p.mat), { pos: e.pos }); fx.shards(e.pos, c.length ? c : ['#ffffff'], { n: p.brk?.shards ?? clamp(Math.round(10 + p.size * 16), 8, 26), size: clamp(p.size * 0.2, 0.025, 0.12), vel: p.v }); fx.burst(e.pos, 'poof', { n: 6 }); fx.shake(0.15 + 0.3 * near(e.pos)); fx.buzz(30); if (hands.on && p.shown) p.shown = false; },
    use(e) { if (e.id === 'sack') return; const p = W.prop(e.id); if (e.by === 'player' && p && e.on) hands.on.press(W.center(p)); if (e.by === 'player' && p && !e.on && p.use?.toggle) hands.on.press(W.center(p)); const s = p?.use?.sound; if (s !== false) audio.sfx(s ?? (p?.use?.toggle ? 'clack' : 'click'), { pos: e.pos }); fx.buzz(10); }, wear(e) { audio.sfx('wear'); hands.gesture('thumbs', { side: 'L' }); fx.buzz(15); },
    jump() { hands.on.jump(); audio.sfx('jump'); }, bounce(e) { audio.sfx('boing'); fx.shake(0.12); hands.on.jump(); fx.burst(e.pos, 'ring', { power: 1 }); }, climb() { audio.sfx('step', { pitch: 1.3 }); hands.gesture('take'); }, heavy(e) { audio.sfx('error'); fx.shake(0.15); }, 'npc.see'() {}, turn() { audio.sfx('swing', { vol: 0.6 }); },
    'task.done'(e) { audio.sfx('task'); fx.confetti(null, 26); fx.buzz([20, 40, 30]); }, 'task.progress'() { audio.sfx('ding'); }, 'task.retry'() { audio.sfx('error'); },
  };
  bus.on('*', (e) => { const r = react[e.kind]; if (r && feel[e.kind]?.(e, W.prop(e.id)) !== false) r(e); if (!QUIET.has(e.kind)) { const { kind, t: _, pos, vel, q: _q, ...rest } = e; log('event', kind, Object.entries(rest).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' ')); } });

  // ---------- ввод ----------
  const BTN = opt.buttons ?? ['grab', 'throw', 'hit', 'jump'], cfgOf = (id) => BTN.find((b) => b.id === id) ?? {};
  const act = {
    button(id, down, sec) {
      const c = cfgOf(id), at = () => W.after(c.hold, () => { if (holdOn.get(id) === tok) { tok.fired = true; g.emit('hold', { id }); } }); let tok = null;
      if (down) { holdOn.set(id, tok = { id }); if (c.hold) at(); } const was = holdOn.get(id); if (!down) holdOn.delete(id);
      g.emit('button', { id, down, sec: Math.round(sec * 100) / 100, held: !!was?.fired });
      const go = c.late ? !down && !was?.fired : down; if (g.paused) return;
      if (id === 'grab') { if (down) { const r = W.main(); g.lastMain = r; if (!r) hands.gesture('take'); } else W.useEnd(); }
      else if (id === 'throw' && go) W.throwHeld() || hands.gesture('take'); else if (id === 'hit' && go && c.act !== false) W.hit(); else if (id === 'jump' && go) P.wantJump(); else if (id === 'turn' && go) P.turn(180); else if (id === 'sack' && go) g.sack.main();
    },
    tap(x, y) { if (g.paused) return; const n = performance.now(), edge = x < view.size[0] * 0.2 ? 1 : x > view.size[0] * 0.8 ? -1 : 0; if (edge && opt.player?.quickTurn && n - tapAt.t < 320 && tapAt.edge === edge) { tapAt.t = 0; P.turn(180 * edge); return; } tapAt = { t: n, edge }; const d = view.rayDir(x, y); g.emit('tap', { x: x / view.size[0], y: y / view.size[1] }); if (W.tap(d) === 'far') hands.gesture('take'); },
    /** Палец лёг на то, что держат нажатым (кран, доска): этот палец занят делом, камеру крутит другой. */
    hold(x, y) { if (g.paused) return null; const a = W.pick(W.eye(), view.rayDir(x, y), { cone: FEEL.TAP_CONE, near: 11, ok: (p) => p.state === 'free' && !!p.use?.hold }); return a && (!P.held || a.target.use) ? a.target : null; }, holdStart: (p) => W.use(p, true), holdEnd: () => W.useEnd(),
    menu() { hud.opened ? hud.close() : g.goto('menu'); }, mute: () => audio.mute(),
  };
  const holdOn = new Map(); let tapAt = { t: 0, edge: 0 };
  const input = g.input = createInput({ root, canvas, screen, hud, W, view, act, sens: opt.sens ?? 1, labels: opt.labels ?? true, t, onFirst: (now) => { audio.unlock(); if (now) g.emit('first-touch'); } }); input.user = clamp(+save.data.sens || 1, ...TOUCH.SENS);
  if (q.has('nolock')) input.lock = false; input.layout(BTN); hud.button = input.face; hud.menuButton.addEventListener('click', () => g.goto('menu'));

  // ---------- снимок, видоискатель, зеркало ----------
  let avatar = null; const finder = { on: false, rect: null, fov: 40 };
  function withAvatar(fn, blur) {      // тело игрока: только на снимках, в текущей позе и с тем, что в руках
    if (!opt.player?.look) return fn(() => {});
    if (!avatar) { const n = { kind: 'npc', id: 'me', tag: 'player', pos: [...P.pos], prev: [...P.pos], yaw: 0, prevYaw: 0, headYaw: 0, vel: 0, gait: 0, height: opt.player.height ?? P.height, radius: P.radius, state: 'up', since: 0, spec: { look: opt.player.look, auto: false, walk: opt.player.walk }, seen: new Set() }; avatar = ncs.ghost(n); }
    const n = avatar.body, sp = Math.hypot(P.vel[0], P.vel[2]), h = P.held?.kind === 'prop' ? P.held : null, m = h && view.meshOf(h), was = m && { p: m.parent, pos: m.position.clone(), q: m.quaternion.clone(), s: m.scale.clone() }, keep = h && { pos: h.pos, q: h.q };
    n.pos = [...P.pos]; n.prev = [...P.pos]; n.yaw = n.prevYaw = P.yaw + Math.PI; n.vel = sp; n.gait = P.stepped; n.held = h?.state === 'held' ? h : null; avatar.frame(1, W.t, 1); if (m && n.held) { view.scene.add(m); m.scale.setScalar(1); m.visible = true; } avatar.frame(1, W.t, 1); avatar.figure.outer.visible = true; const p0 = avatar.figure.outer.position.clone(), m0 = m?.position.clone();
    const out = fn((i, N) => { const k = N > 1 ? (i / (N - 1) - 0.5) * blur : 0; avatar.figure.outer.position.set(p0.x - P.vel[0] * k, p0.y - P.vel[1] * k, p0.z - P.vel[2] * k); if (m0 && n.held) m.position.set(m0.x - P.vel[0] * k, m0.y - P.vel[1] * k, m0.z - P.vel[2] * k); });
    avatar.figure.outer.visible = false; if (m && was) { was.p?.add(m); m.position.copy(was.pos); m.quaternion.copy(was.q); m.scale.copy(was.s); Object.assign(h, keep); } return out;
  }
  /** Снимок в этот самый миг. from, at, yaw, pitch, fov — откуда и как; size — [ширина, высота]; finder: true — ровно то, что в рамке видоискателя;
      blur — выдержка в секундах: тело игрока смазывается по своей скорости; hands — показать руки. → { canvas, lens, url(), see(x) } */
  g.photo = ({ size = [512, 512], finder: byFinder = false, blur = 0, hands: withHands = false, lens, ...o } = {}) => {
    let L = lens; if (!L) { if (byFinder) { frame(0); L = finderLens(); } else L = W.lens({ aspect: size[0] / size[1], ...o }); } if (byFinder && !o.size && finder.rect) size = [size[0], Math.round(size[0] * finder.rect.h / finder.rect.w)];
    const from = byFinder || (o.from ?? 'player') === 'player', N = blur > 0 ? 10 : 1, wasOut = hud.root.style.visibility;
    const canvas = from ? view.shoot(L, { size, hands: withHands }) : withAvatar((pose) => view.shoot(L, { size, frames: N, before: (i) => pose(i, N), hands: false }), blur);
    fx.buzz(15); log('event', 'photo', `from=${typeof o.from === 'string' ? o.from : byFinder ? 'finder' : 'point'}`); return { canvas, lens: L, url: (type = 'image/jpeg', k = 0.85) => canvas.toDataURL(type, k), see: (x) => W.inLens(L, x) };
  };
  const finderLens = () => { const [w, h] = view.size, r = finder.rect; return { pos: view.camera.position.toArray(), yaw: P.yaw, pitch: P.pitch, fov: view.camera.fov, aspect: w / h, crop: { x: r.x / w, y: r.y / h, w: r.w / w, h: r.h / h } }; };
  /** Видоискатель: рамка посреди экрана. fov — приближение, w — доля ширины, aspect — ширина к высоте. see(x) — что сейчас в рамке. */
  g.finder = { get on() { return finder.on; }, open({ fov = 44, w = 0.8, aspect = 1 } = {}) { Object.assign(finder, { on: true, fov, w, aspect }); view.fov = fov; view.roll = 0; view.calmWas = view.calm; view.calm = true; hud.finderEl.classList.add('on'); hands.pose('hide'); finder.fit(); return g.finder; }, close() { finder.on = false; view.fov = null; view.calm = view.calmWas ?? reduced; hands.pose(null); hud.finderEl.classList.remove('on'); return g.finder; }, lens: () => finderLens(), see: (x) => W.inLens(finderLens(), x) };
  finder.fit = () => { if (!finder.on) return; const [X, Y] = view.size; let w = X * finder.w, h = w / finder.aspect; if (h > Y * 0.72) { h = Y * 0.72; w = h * finder.aspect; } finder.rect = { x: Math.round((X - w) / 2), y: Math.round((Y - h) * 0.46), w: Math.round(w), h: Math.round(h) }; const r = finder.rect; Object.assign(hud.finderEl.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); };
  /** Зеркало или экран камеры: плоскость с живой картинкой. at, yaw, size; px — разрешение, every — рисовать раз в столько кадров, camera — { from, at, fov } вместо отражения. */
  g.world.mirror = (o) => { const m = view.mirror(o); g.mirrors.push(m); return m; }; g.mirrors = view.mirrors;

  // ---------- экраны ----------
  g.screen = (name, fn) => { screens.set(name, fn); return g; };
  g.goto = (name, arg) => { const f = screens.get(name); if (!f) throw new Error('Нет экрана ' + name + '; есть: ' + [...screens.keys()].join(', ')); if (hud.opened && name !== g.screenName) hud.close(); g.screenName = name; log('screen', name); return f(arg); };
  g.menuItems = [];

  // ---------- туториал и читы ----------
  const flags = parseFlags(hash()), guide = g.guide = createGuide({ hud, screen, view, W, input, t }); let nofail = false, wasFree = false, cheats = null; g.flags = flags; g.tutor = null;
  /** Наказаний нет: включён чит или идёт туториал. Смена — событие nofail {on}. */
  Object.defineProperty(g, 'nofail', { get: () => nofail || !!g.tutor?.active }); const freed = () => { if (g.nofail !== wasFree) { wasFree = g.nofail; g.emit('nofail', { on: wasFree }); } };
  /** Туториал: g.tutorial([шаги], { wait, strong, pause, onDone }). Идёт сам при первом запуске; пройден или пропущен — save.data.tutor = true. */
  g.tutorial = (steps, o = {}) => {
    const T = g.tutor = createTutor(steps, bus, { ...o, now: () => W.t }), go = T.start; T.start = () => { save.patch({ tutor: false }); go(); freed(); return T; };
    g.on('tutor.done', (e) => { if (g.tutor !== T) return; save.patch({ tutor: true }); freed(); if (!e.skipped) { audio.sfx('task'); fx.confetti(null, 26); } o.onDone?.(e); }); g.on('tutor.ok', (e) => { if (!e.early) audio.sfx('ding'); }); g.on('tutor.strong', () => audio.sfx('pop'));
    if (g.running) autoTutor(); return T;
  };
  const autoTutor = () => { if (g.tutor && (flags.skiptutor || flags.go !== null)) save.patch({ tutor: true }); if (g.tutor && !g.tutor.active && !save.data.tutor && !flags.skiptutor && flags.go === null) g.tutor.start(); };
  /** Читы: g.cheats({ go: [{ id, label, group, done }], onGo(id), onUnlock(on), onNofail(on), onMoney(n), extra: [{ id, label, on }] }).
      Кнопка Cheats в меню и ссылка #unlock&go=…&nofail&skiptutor. */
  g.cheats = (o = {}) => {
    cheats = createCheats(o, { emit: g.emit, unlock: (on) => g.unlockAll(on), money: (n) => { save.patch({ money: (save.data.money ?? 0) + n }); hud.money(save.data.money); }, tutor: () => g.tutor, nofail: (v) => { if (v === undefined) return nofail; nofail = !!v; freed(); return nofail; } });
    screens.set('cheats', async () => {
      const C = cheats, un = () => save.data.unlockAll ? 'Lock levels again' : 'Unlock everything', nf = () => nofail ? 'No penalties: on' : 'No penalties: off', T = g.tutor, groups = new Map(); for (const p of C.places()) { const k = p.group ?? 'Jump to'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
      const r = await hud.card({ title: 'Cheats', cls: 'cheats', buttons: [{ id: 'un', label: un(), kind: 'chip', keep: () => { C.unlock(!save.data.unlockAll); return un(); } }, { id: 'nf', label: nf(), kind: 'chip', keep: () => { C.setNofail(!nofail); return nf(); } }, ...(o.onMoney || save.data.money !== undefined ? [{ id: 'money', label: 'Money +100', kind: 'chip', keep: (e) => { C.money(100); hud.bump(e); } }] : []), ...(T ? [{ id: 'tut', label: T.active ? 'Skip tutorial' : 'Replay tutorial', kind: 'chip' }] : []), ...C.extra.map((x) => ({ id: 'x:' + x.id, label: x.label ?? x.id, kind: 'chip' })),
        ...[...groups].flatMap(([k, ps]) => [{ head: k }, ...ps.map((p) => ({ id: 'go:' + p.id, label: (p.done ? '✓ ' : '') + t(p.label), kind: 'chip place' }))]), { id: 'wipe', label: 'Reset progress', kind: 'chip danger' }, { id: 'back', label: 'Back' }] });
      if (g.screenName === 'cheats') g.screenName = 'game'; if (r === 'tut') T.active ? C.skipTutor() : C.replayTutor(); else if (r === 'wipe') g.wipe(); else if (r === 'back') g.goto('menu'); else if (r?.startsWith('go:')) C.go(r.slice(3)); else if (r?.startsWith('x:')) C.extra.find((x) => x.id === r.slice(2))?.on?.(); return r;
    });
    if (g.running) applyFlags(flags); return cheats;
  };
  const applyFlags = (f) => { if (!cheats) { if (f.unlock) g.unlockAll(true); if (f.skiptutor) g.tutor?.skip(); return; } for (const x of cheats.apply(f)) { hud.toast(`${t('No such place')}: ${x}`); log('event', 'cheat', 'нет места ' + x); } };
  /** Стереть сохранение и начать с чистого листа. */
  g.wipe = () => { save.reset(); g.emit('wipe'); location.hash = ''; location.reload(); };
  screens.set('game', () => { hud.close(); });
  screens.set('menu', async () => { const snd = () => audio.muted ? 'Sound: off' : 'Sound: on', un = () => save.data.unlockAll ? 'Lock levels again' : 'Unlock everything', r = await hud.card({ title: opt.title ?? opt.id, buttons: [{ id: 'play', label: 'Play' }, ...g.menuItems, { id: 'fix', label: 'Fix the world', kind: 'alt' }, { id: 'snd', label: snd(), kind: 'alt', keep: () => { audio.mute(); return snd(); } }, { label: 'Sensitivity', slider: { min: TOUCH.SENS[0], max: TOUCH.SENS[1], step: 0.05, mark: 1, value: input.user, on: (v) => { input.user = v; save.patch({ sens: v }); } } }, ...(g.tutor?.active ? [{ id: 'skip', label: 'Skip tutorial', kind: 'alt' }] : []), ...(cheats ? [{ id: 'cheats', label: 'Cheats', kind: 'cheat' }] : [{ id: 'un', label: un(), kind: 'cheat', keep: () => { g.unlockAll(!save.data.unlockAll); return un(); } }, { id: 'wipe', label: 'Reset progress', kind: 'cheat' }])] }); if (g.screenName === 'menu') g.screenName = 'game'; if (r === 'fix') g.reset(); if (r === 'wipe') g.wipe(); if (r === 'skip') g.tutor?.skip(); if (r === 'cheats') { g.goto('cheats'); return r; } g.menuItems.find((x) => x.id === r)?.on?.(); return r; });
  g.unlockAll = (on = true) => { save.patch({ unlockAll: on }); g.emit('unlock', { on }); return on; };
  /** Починить мир: предметы и персонажи на местах, осколки убраны. */
  g.reset = (o) => { hands.hands.forEach((h) => { h.act = h.gest = null; }); W.reset(o); fx.clear(); for (const p of W.props) { p.shown = false; p.fly = null; const m = view.meshOf(p); view.scene.add(m); m.scale.setScalar(1); } fx.flash('#ffffff', 0.5, 0.9); audio.sfx('level'); };

  // ---------- переход между местами: темнеет, игрок уже там, светлеет ----------
  let trip = null;
  /** g.travel({ place: 'house', to: 'hearth', yaw: 180 }) — через трубу, дверь, люк. to — точка места или [x, y, z]; out, hold, into — секунды: темнеет, держит, светлеет; color — чем темнеет; mid(g) — под чёрным экраном;
      with — какие ещё места оставить на виду. Место ещё грузится — чёрный экран подождёт. → Promise; события travel, travel.mid, travel.done. */
  g.travel = (o) => { if (trip) return trip.job; const name = o.place ?? g.place?.name; if (o.place && !g.places[name] && !loading.has(name)) throw new Error('Переход: нет места ' + name); input.releaseAll(); P.enabled = false; W.useEnd(); trip = { o: { out: 0.45, hold: 0.25, into: 0.8, ...o }, name, phase: 'out', t: 0, from: view.placed?.name ?? null }; trip.job = new Promise((ok) => { trip.ok = ok; }); g.emit('travel', { place: name, from: trip.from }); view.stage.fadeCol.set(o.color ?? '#050302'); return trip.job; };
  Object.defineProperty(g, 'travelling', { get: () => trip?.name ?? null });
  /** Опечатка в имени точки не должна оставить игрока под чёрным экраном: пишем ошибку и ставим на первую точку места. */
  const lost = (id, Pl) => { console.error(`Переход: нет точки ${id}${Pl ? ' в месте ' + Pl.name + '; есть: ' + Object.keys(Pl.spots).join(', ') : ''}`); return Pl?.spots.start ?? Object.values(Pl?.spots ?? {})[0] ?? null; };
  function tripFrame(real) {
    const T = trip, { o } = T, dark = (k) => { view.stage.fade = k; if (view.stage.safe) canvas.style.opacity = 1 - k; }; T.t += Math.min(real, 0.05);
    if (T.phase === 'out') { const k = clamp(T.t / Math.max(0.01, o.out)); dark(k * k); if (k >= 1) T.phase = 'wait'; }
    else if (T.phase === 'wait') {      // экран чёрный: здесь можно всё, что дёргает
      const Pl = g.places[T.name]; if (!Pl && loading.has(T.name)) return; if (Pl && !Pl.ready) { view.prepare(Pl); return; } if (Pl) { const keep = new Set([T.name, ...(o.with ?? Pl.with)]); for (const q of Object.values(g.places)) if (!keep.has(q.name)) q.on && view.turnPlace(q, false); for (const k of keep) if (k !== T.name && g.places[k] && !g.places[k].on) view.turnPlace(g.places[k], true); view.turnPlace(Pl, true); g.place = Pl; }
      const s = typeof o.to === 'string' ? Pl?.spots[o.to] ?? W.spots.get(o.to) ?? lost(o.to, Pl) : null, at = s?.at ?? (Array.isArray(o.to) ? o.to : null);  if (at) { const yaw = o.yaw ?? (s ? s.yaw + 180 : P.yaw / DEG); P.teleport(at, yaw); P.pitch = (o.pitch ?? 0) * DEG; view.eyeY = null; P.safe = [...at]; P.safeAt = W.t; if (!o.keepStart) P.start = { pos: [...at], yaw: P.yaw }; }
      o.mid?.(g); g.emit('travel.mid', { place: T.name, from: T.from }); T.phase = 'hold'; T.t = 0; T.n = 0;
    } else if (T.phase === 'hold') { if (++T.n > 3 && T.t >= o.hold) { T.phase = 'in'; T.t = 0; P.enabled = true; } }
    else { const k = clamp(T.t / Math.max(0.01, o.into)); dark((1 - k) ** 2); if (k >= 1) { dark(0); trip = null; view.pace.reset(); g.emit('travel.done', { place: T.name, from: T.from }); T.ok(g.place); } }
  }

  // ---------- такты и кадры ----------
  let last = 0, acc = 0, live = false; const ms = [];
  g.onStep = (fn) => { steps.push(fn); return g; }; g.onFrame = (fn) => { frames.push(fn); return g; }; g.after = W.after;
  function frame(real, k = acc / W.dt) {
    const dt = real * fx.scale * (g.paused ? 0 : 1); input.look(); view.kick *= 1 - Math.min(1, real * 11); if (finder.on) view.kick = 0; view.place(k, Math.max(dt, 1e-4), finder.on ? null : fx); view.sync(k, W.t); hands.clear = input.area(); sackView.frame(W.t, Math.max(dt, 1e-4)); hands.frame(W.t, Math.max(dt, 1e-4)); ncs.frame(k, W.t, Math.max(dt, 1e-4)); sackView.after(); beam.frame(W.t, Math.max(dt, 1e-4), k, view.rung()); fx.frame(dt, real); audio.frame(); view.mirrorsFrame();
    if (trip) tripFrame(real); if (!g.paused) for (const f of frames) f(dt, W.t);
    const will = W.mainWill(), h = P.held; input.face('grab', { icon: will ?? (h ? 'drop' : 'grab'), dim: !will }); input.face('throw', { dim: !h }); input.frame(); if (P.grounded && P.stepped - (g.stepAt ?? 0) > 0.75) { g.stepAt = P.stepped; audio.sfx('step', { vol: 0.5 }); }
    view.live = !g.paused && !document.hidden; view.dirXZ = [-Math.sin(P.yaw), 0, -Math.cos(P.yaw)]; view.render(real * 1000, dt, !P.move[0] && !P.move[1]); if (g.tutor) { const h = g.tutor.hint(W.t); guide.show(h && { ...h.step, strong: h.strong }); } guide.frame(real); hud.frame(real); if (hud.dev) hud.dev.textContent = `${view.ms.toFixed(1)} ms  ${Math.round(1000 / view.ms)} fps  dpr ${view.dpr().toFixed(2)}  rung ${view.rung()}/${view.load}\n${view.calls} calls  ${(view.tris / 1000).toFixed(1)}k tris\nbodies ${W.props.filter((p) => p.state === 'free' && !p.fixed && !p.body.isSleeping()).length}/${W.props.length}  cpu ${g.cpu?.toFixed(2)} ms\n${P.aim ? P.aim.id : '—'}  ${W.t.toFixed(1)}s`;
  }
  function tick() { W.step(); torch.step(W.dt); g.tasks?.tick(W.t); g.tutor?.tick(W.t); for (const f of steps) f(W.dt, W.t); }
  function loop() {
    if (!g.running) return; const now = performance.now(), real = Math.min(0.5, (now - last) / 1000); if (real < 0.003) return; last = now; const c0 = now;
    if (!g.paused) { acc += real * g.speed * fx.scale; let n = 0; while (acc >= W.dt && n++ < 40) { acc -= W.dt; tick(); } if (n >= 40) acc = 0; }
    frame(real); const c = performance.now() - c0; g.cpu = g.cpu === undefined ? c : g.cpu + (c - g.cpu) * 0.05; view.cpu = c; if (g.probe) g.probe.push({ real: real * 1000, cpu: c, calls: view.calls, tris: view.tris });
  }
  const raf = () => { loop(); requestAnimationFrame(raf); };

  function resize() { if (screen.fit() || view.size[0] !== screen.W || view.size[1] !== screen.H || view.k !== screen.k) { view.k = screen.k; view.resize(screen.W, screen.H); input.moved(); finder.fit(); } }
  g.resize = resize;

  // ---------- снаружи: консоль, робот, симулятор ----------
  const hook = g.hook = {
    g, state: () => ({ t: W.t, screen: g.screenName, paused: [...paused], pos: P.pos.map((v) => Math.round(v * 100) / 100), yaw: Math.round(P.yaw / DEG), pitch: Math.round(P.pitch / DEG), held: P.held?.id ?? null, aim: P.aim?.id ?? null, worn: Object.fromEntries(Object.entries(P.worn).map(([k, p]) => [k, p.id])), npcs: ncs.list.map((c) => ({ id: c.id, state: c.state, mood: c.moodName, pos: c.pos.map((v) => Math.round(v * 100) / 100) })), broken: W.props.filter((p) => p.state === 'broken').map((p) => p.id), tutor: g.tutor?.active ? g.tutor.step?.id : null, nofail: g.nofail, tasks: g.tasks?.active?.().map((v) => `${v.id} ${v.n}/${v.count}`), done: g.tasks?.done?.(), save: save.data, calls: view.calls, tris: view.tris, ms: view.ms, cpu: g.cpu, ...opt.state?.() }),
    /** Прогнать игровое время вручную: rAF в скрытой вкладке стоит. */
    drive(sec) { const n = Math.round(sec / W.dt); for (let i = 0; i < n; i++) { tick(); if (i % 2) frame(W.dt * 2, 1); } acc = 0; frame(W.dt, 1); last = performance.now(); return hook.state(); },
    goto: (name, arg) => { const r = g.goto(name, arg); frame(0.016); return r instanceof Promise ? name : r; }, screens: () => [...screens.keys()], unlockAll: (on) => g.unlockAll(on), go: (id) => cheats?.go(id) ?? false, cheat: () => cheats, reset: () => g.reset(), press: (id) => { input.press(id, true, 'code'); input.press(id, false, 'code'); return P.held?.id ?? null; }, hold: (id, on) => input.press(id, on, 'code'), tp: (at, yaw, pitch = 0) => { P.teleport(at, yaw); P.pitch = pitch * DEG; }, look: (yaw, pitch = 0) => { P.yaw = yaw * DEG; P.pitch = pitch * DEG; }, lookTo: (x) => { const p = Array.isArray(x) ? x : W.prop(x) ? W.center(W.prop(x)) : add(W.spotOf(x), [0, 1, 0]), d = norm(sub(p, W.eye())); P.yaw = Math.atan2(-d[0], -d[2]); P.pitch = Math.asin(d[1]); }, speed: (x) => { g.speed = x; }, pause: (on = true) => g.pause('hook', on),
    /** Замер: sec секунд живых кадров → среднее и худшие 5%. */
    measure: (sec = 3) => new Promise((ok) => { g.probe = []; setTimeout(() => { const a = g.probe; g.probe = null; const s = (k) => a.map((x) => x[k]).sort((x, y) => x - y), at = (l, p) => l[Math.min(l.length - 1, Math.floor(l.length * p))] ?? 0, r = s('real'), c = s('cpu'); ok({ frames: a.length, frameMs: at(r, 0.5), frame95: at(r, 0.95), cpuMs: at(c, 0.5), cpu95: at(c, 0.95), calls: at(s('calls'), 1), tris: at(s('tris'), 1), dpr: view.dpr(), rung: view.rung() }); }, sec * 1000); }),
  };
  globalThis[opt.hook ?? 'I_AM'] = hook;

  /** Поехали: сцена укладывается, тени пекутся, шейдеры греются — и первый кадр уже плавный. */
  g.start = async () => {
    if (g.running) return g; await hands.ready; W.settle(opt.settle ?? 1.2); view.eyeY = null; for (const p of W.props) view.meshOf(p); view.pack(); view.bake(); resize(); live = true;
    for (const k of ['dust', 'stars', 'ring', 'spark', 'poof']) fx.burst(add(W.eye(), W.dir()), k); fx.shards(add(W.eye(), W.dir()), ['#ffffff'], { n: 3 }); view.warm(); frame(0.016); fx.clear();
    addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 150)); setInterval(resize, 800); document.addEventListener('visibilitychange', () => { g.pause('hidden', document.hidden); view.pace.reset(); });
    if (dev) hud.devOn(); g.running = true; last = performance.now(); requestAnimationFrame(raf); setInterval(loop, 40); log('screen', 'game'); g.emit('start');
    (async () => { for (const q of Object.values(g.places)) if (!q.on) await view.prepare(q); })(); autoTutor(); const open = (first) => { const f = first === true ? flags : Object.assign(flags, parseFlags(hash())); applyFlags(f); for (const h of f.rest) if (screens.has(h)) g.goto(h); }; open(true); addEventListener('hashchange', open);
    return g;
  };
  if (dev) g.dev = true;
  return g;
}
