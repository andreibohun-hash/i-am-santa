/* kit/sackview.js — вид мешка: левая рука поднимает его за край, вещь влетает в горловину, комок проходит вниз, мешок оседает и толстеет от каждой вещи.
   Модель своя у каждой игры: g.sack.set({ model: 'assets/models/sack.glb' }) — одна сетка, горловина вверх, открыта. Без модели вещи всё равно влетают и звучат. */
import { THREE } from './three.js';
import { parseGlb } from './glb.js';
import { clamp, lerp, ease, smooth, mix, qSlerp } from './math.js';

/** Где мешок в кадре: at — низ в осях камеры, м; wide — поперечник, м; tilt — наклон [на себя, —, вбок] в градусах; rim — где его держит левая рука. */
export const SACK = { at: [-0.17, -0.6, -0.74], wide: 0.5, tilt: [26, 0, -9], rim: [-0.98, 0.9], up: 0.15, hold: 0.42, dump: { at: [-0.02, 0.5, -1.02], turn: 162 } };

const SOFT = `
  uniform vec4 uSk; uniform vec4 uSg; uniform float uSh;
  // uSk: полнота, раскрытость, где комок (0 дно … 1 край), насколько он велик; uSg: возня внутри, время, смятие, —
  float skR(float h, float a){ float b = smoothstep(.8, .5, h) * smoothstep(-.12, .2, h), m = smoothstep(.76, .93, h);
    return 1. + (uSk.x - .55) * .42 * b + uSk.y * m + uSk.w * exp(-pow((h - uSk.z) / .13, 2.)) + uSg.x * b * (sin(h * 13. + uSg.y * 11. + a * 2.) * .5 + sin(h * 7. - uSg.y * 17. + a * 3.) * .5); }
  float skY(float h){ return mix(1., mix(.8, 1.08, uSk.x), smoothstep(0., .7, h)) * (1. - uSg.z * .22); }`;
export function createSackView({ S, W, view, hands, audio, fx, npcs }) {
  const P = W.player, V = { ready: Promise.resolve(S) }; S.look = V; S.view = V;
  const root = new THREE.Group(); root.visible = false; root.name = 'мешок'; view.front.add(root); const box = new THREE.Group(); root.add(box);
  const U = { uSk: { value: new THREE.Vector4(0.3, 0, 0.9, 0) }, uSg: { value: new THREE.Vector4() }, uSh: { value: 1 } }, H = { h: 0.8, r: 0.3 };
  const st = { k: 0, to: 0, till: -9, dump: 0, dumpTill: -9, fill: 0.3, gape: 0, gapeTo: 0, gulp: null, squash: { x: 0, v: 0 }, wig: 0, fly: [] };
  const soft = (m, inside) => { const was = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m); m.onBeforeCompile = (s, r) => { was?.call(m, s, r); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + SOFT + (inside ? '\nvarying float vDeep;' : ''))
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n { float h_ = position.y / uSh, a_ = atan(position.x, position.z), r_ = skR(h_, a_), d_ = (skR(h_ + .02, a_) - r_) / (.02 * uSh); objectNormal = normalize(vec3(objectNormal.x / r_, objectNormal.y - d_ / r_ * dot(position.xz, objectNormal.xz), objectNormal.z / r_)); }`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n { float h_ = position.y / uSh; transformed.xz *= skR(h_, atan(position.x, position.z)); transformed.y *= skY(h_); ${inside ? 'vDeep = h_; transformed -= normalize(objectNormal) * .006;' : ''} }`);
    if (inside) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDeep;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= .34 * smoothstep(.62, 1., vDeep) * smoothstep(.62, 1., vDeep) + .006;'); }; m.customProgramCacheKey = () => (key ? key() : '') + '|sack' + (inside ? 'in' : ''); };
  /** Модель: путь к .glb. Остальное (at, wide, tilt, rim) — см. SACK. */
  V.set = (o) => {
    for (const k of Object.keys(SACK)) if (o[k] !== undefined) SACK[k] = o[k]; if (!o.model || o.model === V.url) return V.ready; V.url = o.model;
    return V.ready = fetch(o.model).then((r) => { if (!r.ok) throw new Error('Мешок: нет файла ' + o.model); return r.arrayBuffer(); }).then(async (b) => {
      const glb = parseGlb(b, 'sack'), pack = await view.models.load(glb, o.model.replace(/[^/]+$/, '')), n = glb.nodes.find((x) => x.mesh !== null); box.clear();
      for (const prim of glb.mesh(n.mesh).prims) { const g = view.models.geometry(pack, prim, null); g.computeBoundingBox(); const bb = g.boundingBox; H.h = bb.max.y; H.r = (bb.max.x - bb.min.x) / 2; U.uSh.value = H.h;
        for (const inside of [false, true]) { const m = new THREE.Mesh(g, view.models.material(glb, prim.mat, 'dyn', { colors: !!prim.at.COLOR_0, tweak: (m) => { if (inside) { m.side = THREE.BackSide; m.normalMap = null; } soft(m, inside); } })); m.name = inside ? 'sack.in' : 'sack'; m.frustumCulled = false; box.add(m); } }
      V.model = true; return S; });
  };
  const show = (sec = SACK.hold) => { st.to = 1; st.till = Math.max(st.till, W.t + sec); };
  /** Точка на оси мешка в мире: h — доля высоты (0.95 — край, 0.4 — середина брюха). */
  const T = new THREE.Vector3(), inside = (h) => { root.updateMatrixWorld(true); T.set(0, h * H.h, 0); box.localToWorld(T); return T.toArray(); };
  V.mouth = () => inside(0.95);
  // откуда летит: где вещь нарисована прямо сейчас
  V.from = (o) => { if (o.kind === 'npc') { const f = npcs.get(o.id)?.figure?.outer; return f && { pos: f.position.toArray(), q: f.quaternion.toArray(), k: f.scale.x }; } const m = view.meshOf(o); return { pos: m.position.toArray(), q: m.quaternion.toArray(), k: m.scale.x }; };
  V.put = (o, from) => {
    const npc = o.kind === 'npc', m = npc ? npcs.get(o.id)?.figure?.outer : view.meshOf(o); show(SACK.hold + 0.2); st.gapeTo = 0.24; if (!m || !from) return gulp(o);
    if (!npc) { view.front.add(m); o.shown = false; } const size = npc ? o.height : o.size; st.fly.push({ o, m, npc, from, t: W.t, sec: npc ? 0.42 : 0.3, k: Math.min(from.k, 0.2 / Math.max(0.05, size)) }); audio.sfx('suck', { pitch: clamp(1.3 - size * 0.5, 0.7, 1.25) });
  };
  const gulp = (o) => { const big = clamp((o.kind === 'npc' ? o.height : o.size) * 0.5, 0.12, 0.3); st.gulp = { t: W.t, up: false, a: big }; st.gapeTo = 0; st.gape = -0.5; st.squash.v -= 7; audio.sfx('smack', { pitch: clamp(1.35 - big * 2, 0.75, 1.2) }); fx.buzz(18); if (o.kind === 'npc') st.wig = 1; };
  /** Перед тем как вещь вернётся в мир: она внутри мешка. */
  V.prep = (o) => { const m = view.meshOf(o); m.position.set(...inside(0.45)); m.scale.setScalar(0.25); };
  V.out = (o) => { show(SACK.hold); st.gape = 0.3; st.gulp = { t: W.t, up: true, a: 0.16 }; st.squash.v += 4; audio.sfx('smack', { pitch: 1.3, vol: 0.7 }); audio.sfx('rustle'); if (o.kind === 'npc') { const f = npcs.get(o.id)?.figure?.outer; if (f) st.fly.push({ o, m: f, npc: true, out: true, t: W.t, sec: 0.32, k: f.scale.x }); return; } hands.carry(o, { delay: 0.13, dur: 0.3, k: 0.25, pos: () => inside(0.5 + 0.4 * clamp((W.t - st.gulp?.t) / 0.13 || 1)) }); };
  V.spill = (o, i) => { st.gape = 0.34; st.squash.v += 3; st.dumpTill = Math.max(st.dumpTill, W.t + 0.4); if (o.kind === 'prop') { o.spill = W.t; const m = view.meshOf(o); view.scene.add(m); o.shown = false; o.fly = { t: W.t, dur: 0.16, pos: inside(0.9), q: m.quaternion.toArray(), k: 0.35 }; } if (i % 2 === 0) audio.sfx('rustle', { pitch: 0.9 }); fx.shake(0.1); };
  V.dump = (all) => { show(0.6 + all.length * S.gap); st.dumpTill = W.t + 0.5 + all.length * S.gap; st.gapeTo = 0.3; audio.sfx('rustle', { pitch: 0.8 }); W.after(0.3, () => { audio.sfx('thud', { vol: clamp(0.4 + all.length * 0.08, 0, 1.2) }); fx.shake(clamp(0.15 + all.length * 0.04, 0, 0.5)); }); };
  V.no = () => { show(0.35); st.squash.v -= 3; st.gapeTo = 0; audio.sfx('rustle', { pitch: 1.2 }); };
  V.clear = () => { for (const f of st.fly) if (f.npc) f.m.scale.setScalar(f.from?.k ?? f.k); st.fly.length = 0; st.wig = 0; st.till = -9; };
  const Q = new THREE.Quaternion(), E = new THREE.Euler();
  /** После кадра персонажей: того, кто летит в мешок, рисуем здесь. */
  V.after = () => { for (const f of st.fly) if (f.npc && f.at) { f.m.visible = true; f.m.position.set(...f.at.pos); f.m.quaternion.fromArray(f.at.q); f.m.scale.set(...f.at.s); } };
  V.frame = (now, dt) => {
    if (S.isOpen) show(0.1); if (now > st.till && !st.fly.length) st.to = 0; st.k = lerp(st.k, st.to, ease(dt, st.to ? 0.055 : 0.09)); if (st.k < 0.004 && !st.to) st.k = 0;
    const vis = st.k > 0 && !!V.model; root.visible = vis; const L = hands.hands[1]; L.over = null; if (!vis && !st.fly.length) return;
    const cam = view.camera, n = S.size, u = st.k, dm = st.dump = lerp(st.dump, now < st.dumpTill ? 1 : 0, ease(dt, 0.07)), d = SACK.dump, h = Math.min(dt, 0.03);
    st.squash.v += (-st.squash.x * 260 - st.squash.v * 13) * h; st.squash.x = clamp(st.squash.x + st.squash.v * h, -1, 1); st.fill = lerp(st.fill, 0.18 + 0.82 * (1 - Math.exp(-n / 4)), ease(dt, 0.12)); const open = S.isOpen ? 0.16 : 0.04; st.gape = lerp(st.gape, Math.max(st.gapeTo, open), ease(dt, 0.07));
    const live = S.list.some((o) => o.kind === 'npc'); st.wig = lerp(st.wig, live ? 0.32 + 0.3 * Math.max(0, Math.sin(now * 1.7) * Math.sin(now * 2.9 + 1)) : 0, ease(dt, 0.2));
    const g = st.gulp; let gh = 0.9, ga = 0; if (g) { const e = (now - g.t) / 0.34; if (e >= 1) st.gulp = null; else { gh = g.up ? lerp(0.3, 0.95, smooth(e)) : lerp(0.98, 0.32, 1 - (1 - e) ** 2); ga = g.a * Math.sin(Math.min(1, e * 1.25 + 0.2) * Math.PI) ** 0.7; if (!(ga > 0)) ga = 0; } }
    U.uSk.value.set(st.fill, st.gape, gh, ga); U.uSg.value.set(st.wig * 0.09, now, st.squash.x, 0);
    // поднимается из-за нижнего края
    const s = SACK.wide / (H.r * 2), sway = hands.sway(), y = SACK.at[1] - (1 - u) * 0.42 - n * 0.002; let at = [SACK.at[0] + sway[0], y + sway[1], SACK.at[2]], tilt = [...SACK.tilt]; tilt[2] += Math.sin(now * 23) * st.wig * 2.4 + sway[0] * -60;
    if (dm > 0.002) { at = mix(at, d.at, dm); tilt = [lerp(tilt[0], -12, dm), 0, lerp(tilt[2], -d.turn, dm) + Math.sin(now * 38) * 5 * dm * (st.dumpTill > now ? 1 : 0)]; }
    root.position.copy(cam.position); root.quaternion.copy(cam.quaternion); box.position.set(...at); box.quaternion.setFromEuler(E.set(tilt[0] * Math.PI / 180, 0, tilt[2] * Math.PI / 180)); box.scale.setScalar(s); root.updateMatrixWorld(true);
    // левая рука держит край горловины
    if (vis) { const rim = T.set(SACK.rim[0] * (1 - 2 * dm) * H.r * (1 + st.gape) * 0.74, SACK.rim[1] * H.h, 0.06 * H.r).applyQuaternion(box.quaternion).multiplyScalar(s).add(box.position); L.over = { p: [-(rim.x - 0.03), rim.y - 0.035, rim.z + 0.045], r: [lerp(34, -10, dm), 18, lerp(66, 96, dm)], c: [0.62, 0.66, 0.7, 0.74], th: 0.5, sp: 0.1, k: smooth(clamp(u * 1.6)) }; }
    for (let i = 0; i < st.fly.length; i++) {
      const f = st.fly[i], e = clamp((now - f.t) / f.sec);
      if (f.out) { if (e >= 1) { f.m.scale.setScalar(f.k); st.fly.splice(i--, 1); continue; } const s = smooth(e), t = f.o.pos, from = inside(0.9), pos = mix(from, t, s); pos[1] += Math.sin(e * Math.PI) * 0.22; f.at = { pos, q: qSlerp(root.quaternion.toArray(), f.m.quaternion.toArray(), s), s: Array(3).fill(f.k * lerp(0.2, 1, s)) }; continue; }
      // дуга над горловиной, потом вниз внутрь: вытягивается и пропадает
      const top = inside(1.22), deep = inside(0.45), a = 0.62; let pos, k; if (e < a) { const t = smooth(e / a); pos = mix(f.from.pos, top, t); pos[1] += Math.sin(t * Math.PI) * 0.07; k = lerp(f.from.k, f.k, t * t); } else { const t = (e - a) / (1 - a); pos = mix(top, deep, t * t); k = f.k * lerp(1, 0.55, t); }
      f.at = { pos, q: qSlerp(f.from.q, box.getWorldQuaternion(Q).toArray(), smooth(e)), s: [k * lerp(1, 0.8, e), k * lerp(1, 1.3, e), k * lerp(1, 0.8, e)] }; f.m.position.set(...pos); f.m.quaternion.fromArray(f.at.q); f.m.scale.set(...f.at.s); f.m.visible = true;
      if (e >= 1) { f.m.visible = false; f.m.scale.setScalar(f.npc ? f.from.k : 1); if (!f.npc) view.scene.add(f.m); st.fly.splice(i--, 1); gulp(f.o); }
    }
  };
  return V;
}
