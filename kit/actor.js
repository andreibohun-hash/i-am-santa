/* kit/actor.js — персонаж из GLB: сетка на костях Mixamo, клипы, походки и позы кита поверх них, взгляд, рука к вещи, падение куклой и подъём, живое лицо.
   Мозги, события и настроения — в npc.js, те же, что у лепной фигуры: игра меняет только look на model. Описание персонажа — assets/people/<имя>.json. */
import { THREE } from './three.js';
import { leanShadow } from './shade.js';
import { parseGlb } from './glb.js';
import { B, N, Clips, createRest, Solver, pose, qm, qs, reach, qBasis } from './skeleton.js';
import { faceScale, faceMesh, mouthMesh, faceMaterial, mouthMaterial, faceUniforms, faceSet } from './face.js';
import { createDoll } from './ragdoll.js';
import { DEG, clamp, lerp, ease, smooth, add, sub, mul, mad, dot, norm, qEuler, qMul, qInv, qRot, qAxis, qSlerp, angDiff, mix } from './math.js';

const ID = () => new THREE.Matrix4();
/** Кости на числах: матрицы пишет Solver, three только отдаёт их видеокарте. */
class Rig extends THREE.Skeleton { constructor(n) { super(Array.from({ length: n }, () => new THREE.Bone()), Array.from({ length: n }, ID)); } update() { if (this.boneTexture) this.boneTexture.needsUpdate = true; } }

export function createActors({ view, light, W }) {
  const defs = new Map(), A = { defs, clips: null }, models = view.models;
  /** Набор клипов: url без расширения. Без него кит обходится своими походками и позами. */
  A.loadClips = async (url) => { const [m, b] = await Promise.all([fetch(url + '.json').then((r) => r.ok ? r.json() : null), fetch(url + '.bin').then((r) => r.ok ? r.arrayBuffer() : null)]); if (!m || !b) throw new Error('Нет набора клипов ' + url); return A.clips = new Clips(m, b); };
  /** Персонаж: url на .json. Повторный вызов отдаёт уже готовое. */
  A.load = async (url) => {
    const name = url.split('/').pop().replace(/\.json$/, ''); if (defs.has(name)) return defs.get(name); const file = /\.json$/.test(url) ? url : url + '.json', o = await fetch(file).then((r) => { if (!r.ok) throw new Error('Нет персонажа ' + file); return r.json(); }), base = file.replace(/[^/]+$/, ''), gurl = base + (o.glb ?? name + '.glb');
    const glb = parseGlb(await fetch(gurl).then((r) => { if (!r.ok) throw new Error('Нет модели ' + gurl); return r.arrayBuffer(); }), name); await models.load(glb, base); const D = prepare(name, o, glb); defs.set(name, D); return D;
  };
  function prepare(name, o, glb) {
    const rest = createRest(glb, { height: o.height ?? 1.7 }), k = rest.height / 1.7, node = glb.nodes.find((n) => n.mesh !== null && n.skin !== null), prims = glb.mesh(node.mesh).prims, D = { name, o, glb, rest, parts: [], face: null, tris: 0 }, hb = rest.ix.Head;
    const F = o.face && { ...o.face, s: k, eyes: o.face.eyes.map((e) => [...e]) }, sc = (v) => v.map((x) => x * k); if (F) { F.eyes = F.eyes.map(sc); F.eye = sc(F.eye); if (F.mouth) F.mouth = F.mouth.map(sc); if (F.brows) { F.brows = F.brows.map(sc); F.brow = sc(F.brow); } if (F.chin) F.chin *= k; faceScale(F); }
    for (const p of prims) {
      const a = p.at, n = a.POSITION.count, pos = glb.floats(a.POSITION), nor = glb.floats(a.NORMAL), uv = a.TEXCOORD_0 ? glb.floats(a.TEXCOORD_0) : new Float32Array(n * 2), sw = glb.floats(a.WEIGHTS_0), G = { pos: [], nor: [], uv: Array.from(uv), si: Array.from(a.JOINTS_0.a), sw: Array.from(sw), idx: Array.from(p.idx) };
      for (let i = 0; i < n * 3; i += 3) { G.pos.push(...rest.point([pos[i], pos[i + 1], pos[i + 2]])); G.nor.push(...rest.turn([nor[i], nor[i + 1], nor[i + 2]])); }
      if (F && !D.face) { const z = (x, y) => surf(G, x, y, rest.P0[hb]); F.eyes = F.eyes.map((e) => { const s = z(e[0], e[1]); return [e[0], e[1], s.z]; }); F.z = Math.max(...F.eyes.map((e) => e[2])); F.skin = F.eyes.map((e) => skinAt(glb, p, G, F, e, z)); F.browZ = F.brows?.map((b, j) => { const v = [-0.6, -0.3, 0, 0.3, 0.6].map((u) => z(b[0] + u * F.brow[0], b[1]).z).sort((a, c) => a - c); return v[2]; }); D.face = F; faceMesh(G, F, hb); if (F.mouth && F.cut !== false) D.mouth = mouthMesh(F, G.line, (x, y) => z(x, y).z, hb); }
      const g = new THREE.BufferGeometry(), f = (nm, arr, c, T = Float32Array) => g.setAttribute(nm, new THREE.BufferAttribute(new T(arr), c)); f('position', G.pos, 3); f('normal', G.nor, 3); f('uv', G.uv, 2); f('skinIndex', G.si, 4, Uint16Array); f('skinWeight', G.sw, 4); if (G.face1) { f('face1', G.face1, 4); f('face2', G.face2, 4); } g.setIndex(G.idx); g.computeBoundingBox(); D.parts.push({ g, mat: p.mat, face: !!G.face1 }); D.tris += G.idx.length / 3;
    }
    if (D.mouth) { const m = D.mouth, g = new THREE.BufferGeometry(), f = (nm, arr, c, T = Float32Array) => g.setAttribute(nm, new THREE.BufferAttribute(new T(arr), c)); f('position', m.pos, 3); f('normal', m.nor, 3); f('color', m.col, 3); f('skinIndex', m.si, 4, Uint16Array); f('skinWeight', m.sw, 4); f('face1', m.f1, 4); g.setIndex(m.idx); D.mouthG = g; }
    // голова: куда сажать шляпу и на сколько её растянуть
    const hp = rest.P0[hb], pos = D.parts[0].g.attributes.position, si = D.parts[0].g.attributes.skinIndex, sw = D.parts[0].g.attributes.skinWeight; let w = 0, top = 0; for (let i = 0; i < pos.count; i++) { let h = 0; for (let q = 0; q < 4; q++) if (si.array[i * 4 + q] === hb) h += sw.array[i * 4 + q]; if (h > 0.8) { top = Math.max(top, pos.getY(i)); if (Math.abs(pos.getY(i) - (F ? F.eyes[0][1] : hp[1] + 0.1)) < 0.03) w = Math.max(w, Math.abs(pos.getX(i))); } } D.head = { at: [0, F ? F.eyes[0][1] : hp[1] + 0.1, hp[2]], half: w || 0.1, top }; return D;
  }
  /** Первая поверхность спереди в точке (x, y): место, нормаль и развёртка. */
  function surf(G, x, y, hp) { let best = null; for (let i = 0; i < G.idx.length; i += 3) { const a = G.idx[i] * 3, b = G.idx[i + 1] * 3, c = G.idx[i + 2] * 3, p = G.pos; if (p[a + 1] < hp[1] - 0.2) continue; const d = (p[b + 1] - p[c + 1]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 1] - p[c + 1]); if (Math.abs(d) < 1e-12) continue; const u = ((p[b + 1] - p[c + 1]) * (x - p[c]) + (p[c] - p[b]) * (y - p[c + 1])) / d, v = ((p[c + 1] - p[a + 1]) * (x - p[c]) + (p[a] - p[c]) * (y - p[c + 1])) / d, w = 1 - u - v; if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue; const z = u * p[a + 2] + v * p[b + 2] + w * p[c + 2]; if (!best || z > best.z) best = { z, uv: [0, 1].map((k) => u * G.uv[G.idx[i] * 2 + k] + v * G.uv[G.idx[i + 1] * 2 + k] + w * G.uv[G.idx[i + 2] * 2 + k]) }; } return best ?? { z: hp[2] + 0.1, uv: [0, 0] }; }
  /** Цвет кожи вокруг глаза — им красим веко. */
  function skinAt(glb, prim, G, F, e, z) {
    const m = glb.materials[prim.mat]?.pbrMetallicRoughness, ref = m?.baseColorTexture; if (!ref) return new THREE.Color(...(m?.baseColorFactor ?? [0.8, 0.6, 0.5])); const im = models.packs.get(glb).imgs[glb.textures[ref.index].source], s = 256, c = Object.assign(document.createElement('canvas'), { width: s, height: s }).getContext('2d', { willReadFrequently: true }); c.drawImage(im, 0, 0, s, s);
    const list = []; for (const [u, v] of [[0, -1.6], [0.7, -1.45], [-0.7, -1.45], [0, -1.9], [1.3, -1.1], [-1.3, -1.1]]) { const q = z(e[0] + u * F.eye[0], e[1] + v * F.eye[1]).uv, d = c.getImageData(clamp(Math.floor((q[0] % 1 + 1) % 1 * s), 0, s - 1), clamp(Math.floor((q[1] % 1 + 1) % 1 * s), 0, s - 1), 1, 1).data; list.push(new THREE.Color().setRGB(d[0] / 255, d[1] / 255, d[2] / 255, THREE.SRGBColorSpace)); }
    list.sort((a, b) => a.r + a.g + a.b - b.r - b.g - b.b); const mid = list.slice(2, 5), o = new THREE.Color(0, 0, 0); mid.forEach((q) => o.add(q)); return o.multiplyScalar(1 / mid.length);
  }

  /** Фигура для npc.js: outer, B (кости лепного скелета — по ним кит считает позы), wear(), frame(). */
  A.make = (name, bones, spec = {}) => {
    const D = defs.get(name); if (!D) throw new Error(`Персонаж ${name} не загружен: await g.npc.load('assets/people/${name}')`); const { rest } = D, rig = new Rig(rest.n), sol = new Solver(rest), outer = new THREE.Group(), body = new THREE.Group(), C = A.clips, U = D.face ? faceUniforms() : null, ghost = new THREE.Group(), BB = {};
    for (const b of bones) { const o = new THREE.Object3D(); o.position.set(...b.p); BB[b.n] = o; (b.up ? BB[b.up] : ghost).add(o); } outer.add(body);
    const add1 = (g, mat, shadow = true) => { const m = new THREE.SkinnedMesh(g, mat); m.bindMode = 'detached'; m.bind(rig, ID()); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, rest.height * 0.5, 0), rest.height * 0.85); m.castShadow = shadow; m.receiveShadow = true; if (shadow) leanShadow(m); body.add(m); return m; };
    for (const p of D.parts) { const lit = models.material(D.glb, p.mat, 'actor', { skin: true, tweak: (m) => { m.metalness = Math.min(m.metalness, D.o.metal ?? 0); m.roughness = D.o.roughness ?? (m.roughnessMap ? m.roughness : 0.78); if (p.face && U) faceMaterial(m, U); D.o.tint && m.color.set(D.o.tint); } }), m = add1(p.g, lit); if (spec.tint) m.material.color.set(spec.tint); }
    let mouth = null; if (D.mouthG && U) { const m = mouthMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide }), U); light.teach(m, 'actor'); mouth = add1(D.mouthG, m, false); }
    if (U) { const f = D.face, r = Math.max(...f.eye) * (f.ball ?? 1.22); U.fEye.value.set(f.eye[0], f.eye[1], r, f.irisSize ?? 0.6); U.fER.value.set(...f.eyes[0]); U.fEL.value.set(...f.eyes[1]); U.fIris.value.set(f.iris ?? '#5a3418'); U.fSkinR.value.copy(f.lid ? new THREE.Color(f.lid) : f.skin[0]); U.fSkinL.value.copy(f.lid ? new THREE.Color(f.lid) : f.skin[1]); const jy = f.eyes[0][1] - 0.045 * f.u, jz = rest.P0[rest.ix.Head][2] + 0.01, m = f.mouth?.[1]; U.fJaw.value.set(0, jy, jz); f.jawTurn = f.jaw ?? (m ? 0.3 * f.um * 0.111 / Math.hypot(m[1] - jy, f.z - jz) : 0.3); if (f.brows) { U.fBR.value.set(f.brows[0][0], f.brows[0][1], 0); U.fBL.value.set(f.brows[1][0], f.brows[1][1], 0); } }
    const anchor = (b, at, s) => { const o = new THREE.Group(), i = new THREE.Group(); i.position.set(...sub(at, rest.P0[rest.ix[b]])); i.scale.setScalar(s); o.add(i); body.add(o); return { o, i, b }; }, an = {}, slot = (n) => an[n] ??= n === 'head' ? anchor('Head', [0, D.head.at[1] - 0.03 * D.head.half / 0.2, D.head.at[2] + 0.01], D.head.half / 0.2) : n === 'chest' ? anchor('Spine2', add(rest.P0[rest.ix.Spine2], [0, 0, 0]), rest.height / 1.7) : anchor(n, rest.P0[rest.ix[n]], 1), worn = {};
    const F = { outer, inner: body, B: BB, ghost, mouth: { userData: { shape() {} } }, worn, q: {}, tris: D.tris, actor: null, def: D, sol, rig };
    F.wear = (sl, what, { color, bone } = {}, table) => { worn[sl]?.removeFromParent(); delete worn[sl]; if (!what) return; const parts = typeof what === 'string' ? table[what]?.(color) : what; if (!parts) throw new Error('Нет вещи ' + what); const m = view.partsMesh(parts); slot(bone ?? (sl === 'body' ? 'chest' : 'head')).i.add(m); worn[sl] = m; };

    const TIP = Object.fromEntries([['R', 'RightHand'], ['L', 'LeftHand']].map(([s, h]) => { const i = [4, 3, 2, 1].map((k) => rest.names.indexOf(h + 'Index' + k)).find((k) => k >= 0); return [s, i ?? rest.ix[h]]; })), tip = (s) => { const i = TIP[s] * 3; return [sol.P[i], sol.P[i + 1], sol.P[i + 2]]; };
    // ---------- поза ----------
    const d = pose(), base = pose(), from = pose(), proc = pose(), tmp = new Float32Array(4), t2 = new Float32Array(4), off = [0, 0, 0], hip = [0, 0, 0], fromHip = [0, 0, 0], S = { clip: '', t: 0, rate: 1, blend: 1, sec: 0.3, arms: 0, v: 0, hipY: 0, yo: 0, one: null, ground: 0, seed: spec.seed ?? 0, reach: { R: { k: 0 }, L: { k: 0 } }, doll: null, rise: null, look: 0, hx: 0, hz: 0 }, km = C ? rest.hip / C.meta.rest.Hips[1] : 1;
    const has = (n) => !!C?.has(n), setQ = (arr, b, q) => { arr[b * 4] = q[0]; arr[b * 4 + 1] = q[1]; arr[b * 4 + 2] = q[2]; arr[b * 4 + 3] = q[3]; }, getQ = (arr, b) => [arr[b * 4], arr[b * 4 + 1], arr[b * 4 + 2], arr[b * 4 + 3]], pre = (arr, b, q) => { tmp.set(q); qm(arr, b * 4, tmp, 0, Float32Array.from(arr.subarray(b * 4, b * 4 + 4)), 0); };
    const WQ = {}, lq = (o) => [o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w];
    /** Поза лепного скелета → 22 мировых поворота. */
    function procedural(ph, walk, st, legs) {
      const G = st.gp, hipsQ = qEuler(0, Math.sin(ph) * -G.twist * 0.7 * walk, -Math.cos(ph) * G.roll * 0.8 * walk); WQ.hips = [0, 0, 0, 1]; for (const b of bones) if (b.up) WQ[b.n] = b.n === 'root' ? [0, 0, 0, 1] : qMul(WQ[b.up] ?? [0, 0, 0, 1], lq(BB[b.n]));
      const ch = WQ.chest; setQ(proc, B.Hips, hipsQ); for (const [b, k] of [[B.Spine, 0.3], [B.Spine1, 0.65], [B.Spine2, 1]]) setQ(proc, b, qSlerp(hipsQ, ch, k)); setQ(proc, B.Neck, qSlerp(ch, WQ.head, 0.5)); setQ(proc, B.Head, WQ.head);
      for (const [s, l, sh, up, th] of [['L', 1, B.LeftShoulder, B.LeftArm, B.LeftUpLeg], ['R', -1, B.RightShoulder, B.RightArm, B.RightUpLeg]]) {
        const u = WQ['uArm' + s], v = qRot(u, [l, 0, 0]), lift = clamp(v[1] + 0.2); setQ(proc, sh, qMul(ch, qEuler(0, l * -8 * clamp(v[2]), l * 24 * lift))); setQ(proc, up, u); setQ(proc, up + 1, WQ['fArm' + s]); setQ(proc, up + 2, WQ['hand' + s]);
        if (legs) { const t = WQ['thigh' + s], c = WQ['shin' + s]; setQ(proc, th, t); setQ(proc, th + 1, c); const swing = Math.sin(ph) * l, toe = qMul(qSlerp(c, [0, 0, 0, 1], 0.72), qEuler(Math.max(0, -swing) * 26 * walk - Math.max(0, swing) * 14 * walk, 0, 0)); setQ(proc, th + 2, toe); setQ(proc, th + 3, qSlerp(toe, [0, 0, 0, 1], 0.6)); }
      }
    }
    const change = (clip, sec) => { if (S.clip === clip) return; from.set(base); fromHip[0] = hip[0]; fromHip[1] = hip[1]; fromHip[2] = hip[2]; S.clip = clip; S.t = clip === 'gait' ? 0 : has(clip) && !['hit', 'flinch'].includes(clip) ? S.seed % C.dur(clip) : 0; S.blend = S.first === undefined ? 1 : 0; S.first = 1; S.sec = sec; };
    const IDLE = { panic: 'terrified', suspicious: 'nervous', surprised: 'idle' };
    /** Кадр. x — всё, что решил npc.js: { k, now, dt, n, st, M, face, talk, bl, lid, ey, ep, walk, ph, poseName, pose, sits, breath } */
    F.actor = {
      sol, S, D,
      frame(x) {
        const { n, st, now, dt, k } = x, at = mix(n.prev, n.pos, k), up = n.state === 'up' || n.state === 'lifted' || n.state === 'flying'; S.v = lerp(S.v, n.state === 'up' ? n.vel : 0, ease(dt, 0.12));
        // ---------- основа: клип или походка ----------
        const run = S.v > 2.05, mood = st.mood; let clip = x.sits ? 'sit' : S.v > 0.12 && n.state === 'up' ? run ? (mood === 'panic' && has('sprint') ? 'sprint' : 'run') : has('walk') && st.walk === 'normal' ? 'walk' : 'gait' : IDLE[mood] ?? 'idle'; if (clip !== 'gait' && !has(clip)) clip = has('idle') && clip !== 'sit' ? 'idle' : 'gait';
        if (S.one) { if (now > S.one.to || !has(S.one.clip)) S.one = null; else clip = S.one.clip; }
        change(clip, clip === 'gait' || S.v > 0.3 ? 0.22 : 0.34); procedural(x.ph, x.walk, st, true); hip[0] = hip[2] = 0;
        if (clip === 'gait') { base.set(proc); hip[0] = BB.hips.position.x * rest.hip / 0.62; hip[1] = (BB.hips.position.y - 0.62) * rest.hip / 0.62; }
        else { const c = C.meta.clips[clip], loco = clip === 'run' || clip === 'sprint' || clip === 'walk' || clip === 'jog'; S.t += dt * (loco && c.foot > 0.2 ? clamp(S.v / (c.foot * km), 0.5, 2) : S.one ? S.one.rate ?? 1 : 1); C.sample(clip, S.t, base, off, !S.one); for (let i = 0; i < 3; i++) hip[i] = off[i] * km; if (S.one) hip[0] = hip[2] = 0; }
        if (x.sits && clip === 'gait') hip[1] = 0; S.blend = Math.min(1, S.blend + dt / S.sec);
        if (S.blend < 1) { const u = smooth(S.blend); for (let i = 0; i < N * 4; i += 4) qs(base, i, from, i, base, i, u); for (let i = 0; i < 3; i++) hip[i] = lerp(fromHip[i], hip[i], u); }
        d.set(base);
        // ---------- сидит: таз на высоте сиденья ----------
        const seat = st.sit; if (seat > 0.01) hip[1] = lerp(hip[1], (x.seat ?? 0.45) + 0.085 * rest.height / 1.7 - rest.hip, seat);
        // ---------- корпус: наклон настроения, дыхание, толчок ----------
        const lean = x.lean * DEG, tw = x.twist * DEG, q3 = (kk) => qMul(qAxis([0, 1, 0], tw * kk), qAxis([1, 0, 0], lean * kk)); for (const [b, kk] of [[B.Spine, 0.4], [B.Spine1, 0.75], [B.Spine2, 1], [B.Neck, 0.8], [B.LeftShoulder, 1], [B.LeftArm, 1], [B.LeftForeArm, 1], [B.LeftHand, 1], [B.RightShoulder, 1], [B.RightArm, 1], [B.RightForeArm, 1], [B.RightHand, 1]]) pre(d, b, q3(kk));
        // ---------- руки: жест или поза поверх клипа, относительно груди ----------
        const own = x.poseName !== 'idle' && !(clip === 'terrified' && x.poseName === 'panic') && !(x.sits && x.poseName === 'idle'); S.arms = lerp(S.arms, own ? 1 : 0, ease(dt, own ? 0.09 : 0.16));
        if (S.arms > 0.005) { const inv = qInv(WQ.chest), c0 = getQ(d, B.Spine2); for (const [sh, on] of [[B.LeftShoulder, x.sideL], [B.RightShoulder, x.sideR]]) if (on) for (let i = 0; i < 4; i++) { const w = qMul(c0, qMul(inv, getQ(proc, sh + i))); t2.set(w); qs(d, (sh + i) * 4, d, (sh + i) * 4, t2, 0, S.arms); } }
        // ---------- голова: взгляд поверх клипа ----------
        const free = x.asleep ? 0 : 1; { const yaw = st.yaw, pit = st.pitch + x.headX * DEG, rl = x.headZ * DEG, c0 = qSlerp(getQ(d, B.Spine2), [0, 0, 0, 1], 0.7), h0 = getQ(d, B.Head), keep = 0.35; for (const [b, kk] of [[B.Neck, 0.4], [B.Head, 1]]) { const g = qMul(qMul(c0, qAxis([0, 1, 0], yaw * kk)), qMul(qAxis([1, 0, 0], pit * kk), qAxis([0, 0, 1], rl * kk))); t2.set(qSlerp(g, b === B.Head ? h0 : getQ(d, b), free && !S.one ? keep * (b === B.Head ? 0.4 : 1) : 0.75)); d.set(t2, b * 4); } }
        sol.curl[0] = sol.curl[1] = lerp(0.5, x.poseName === 'angry' || x.poseName === 'fists' || x.poseName === 'shake' ? 1.15 : x.poseName === 'panic' || x.poseName === 'surprised' ? 0.12 : 0.5, S.arms); if (n.held) sol.curl[1] = 0.8; if (n.held?.grab === 'two') sol.curl[0] = 0.5;
        // ---------- падение и подъём ----------
        const yaw = n.prevYaw + angDiff(n.prevYaw, n.yaw) * k; let ground = 1, py = at[1], rootYaw = yaw;
        if (n.state === 'falling' || n.state === 'down') {
          if (!S.doll) { sol.solve(d, hip); S.doll = createDoll({ sol, at, yaw, W, n, S }); S.rise = null; } S.doll.step(dt, at, n); rootYaw = S.doll.read(d, hip, at); ground = 0; if (mood !== 'panic') sol.curl[0] = sol.curl[1] = 0.35; S.first = 1;
        } else if (n.state === 'rising' && S.doll) { S.rise = { d: d.slice(), hip: [...hip], yaw: S.doll.read(d, hip, at, true), back: S.doll.back, at: now, sec: n.riseSec ?? 0.9, full: rest.hip }; S.rise.d.set(d); S.rise.hip = [...hip]; S.doll = null; }
        if (S.rise && n.state !== 'falling' && n.state !== 'down') {
          const r = S.rise, u = clamp((now - r.at) / r.sec); getUp(r, u, d, hip, S.end ??= pose()); rootYaw = r.yaw + angDiff(r.yaw, yaw) * smooth((u - 0.45) / 0.5); ground = smooth((u - 0.4) / 0.3) * 0.9; if (u >= 1) { S.rise = null; from.set(d); fromHip[0] = hip[0]; fromHip[1] = hip[1]; fromHip[2] = hip[2]; S.blend = 0; S.sec = 0.3; S.clip = ''; change(clip, 0.3); from.set(d); }
        }
        sol.solve(d, hip);
        // ---------- рука тянется к вещи ----------
        const hold = n.held, cy = Math.cos(-rootYaw), sy = Math.sin(-rootYaw), local = (p) => { const v = sub(p, at); return [v[0] * cy + v[2] * sy, v[1], -v[0] * sy + v[2] * cy]; };
        for (const [s, g, hb, ab] of [['R', -1, B.RightHand, B.RightArm], ['L', 1, B.LeftHand, B.LeftArm]]) {
          const R = S.reach[s], i = g < 0 ? 1 : 0; if (R.get && now > R.until) R.get = null; const p = R.get?.(); if (p) R.last = [...p]; const want = R.get ? 1 : 0; R.k = lerp(R.k, want, ease(dt, want ? R.tau ?? 0.07 : 0.12)); sol.point[i] = R.point ? R.k : 0; if (R.k <= 0.01 || !R.last) continue;
          const q = local(R.last), v = norm(sub(q, sol.at(ab))), pad = (R.point ? 0.165 : 0.09) * rest.height / 1.7 + (R.back ?? 0); reach(d, sol, s, 'arm', mad(q, v, -pad), R.k, R.point ? [g * 0.8, -0.9, -0.2] : undefined); if (R.point) sol.curl[i] = lerp(sol.curl[i], 1.35, R.k);
          sol.solve(d, hip); const up = [-g, 0, 0], c = dot(up, v); setQ(d, hb, qSlerp(getQ(d, hb), qBasis([g, 0, 0], [0, 0, 1], v, norm(mad(up, v, -c))), R.k * 0.85)); sol.solve(d, hip);
        }
        // ---------- рука с фонариком: кулак вокруг корпуса, большой палец к стеклу ----------
        const H = S.hand; if (H) { H.k = lerp(H.k, now < H.until && !S.doll ? 1 : 0, ease(dt, 0.12)); if (H.k > 0.01) { reach(d, sol, 'R', 'arm', local(H.p), H.k, [-0.7, -1, -0.15]); sol.curl[1] = lerp(sol.curl[1], 1.2, H.k); sol.solve(d, hip); const z = local(add(at, H.dir)), el = sol.at(B.RightForeArm), wr = sol.at(B.RightHand), f = norm(sub(wr, el)), c = dot(f, z), x = norm(sub(f, mul(z, c))); setQ(d, B.RightHand, qSlerp(getQ(d, B.RightHand), qBasis([0, 0, 1], [-1, 0, 0], z, x), H.k)); sol.solve(d, hip); } else if (now > H.until) S.hand = null; }
        if (hold && !S.doll && !S.rise) { const m = hold.model.box, two = hold.grab === 'two', s = rest.height / 1.7; if (two) { const ch = sol.at(B.Spine2), w = Math.min(m.h[0], 0.3) + 0.03, y = ch[1] - 0.16 * s, z = Math.min(m.h[2] + 0.17, 0.42) * s; for (const [sd, sg] of [['L', 1], ['R', -1]]) reach(d, sol, sd, 'arm', [sg * w, y - m.h[1] * 0.3, z], 0.96, [sg * 0.9, -0.8, -0.3]); S.carry = [0, y, z]; } sol.solve(d, hip); }
        // ---------- ступни на полу ----------
        if (ground > 0) { const a = Math.min(sol.at(B.LeftFoot)[1] - rest.ankle, sol.at(B.LeftToeBase)[1] - rest.P0[rest.ix.LeftToeBase ?? rest.ix.LeftFoot][1]), b = Math.min(sol.at(B.RightFoot)[1] - rest.ankle, sol.at(B.RightToeBase)[1] - rest.P0[rest.ix.RightToeBase ?? rest.ix.RightFoot][1]), low = Math.min(a, b), air = (clip === 'run' || clip === 'sprint') && S.blend > 0.6 ? 0.6 : 1, w = ground * (1 - seat) * (n.state === 'lifted' || n.state === 'flying' ? 0 : 1) * (low > 0 ? air : 1); S.ground = lerp(S.ground, -low * w, ease(dt, low < 0 ? 0.02 : 0.05)); hip[1] += S.ground; for (let i = 1; i < sol.P.length; i += 3) sol.P[i] += S.ground; }
        // ---------- место ----------
        const hop = x.hop * (up ? 1 : 0); outer.position.set(at[0], py + hop, at[2]); body.rotation.y = rootYaw; sol.write(rig.boneMatrices); rig.update();
        outer.updateMatrixWorld(true); for (const e of Object.values(an)) { const i = rest.ix[e.b] * 4, p = rest.ix[e.b] * 3; e.o.position.set(sol.P[p], sol.P[p + 1], sol.P[p + 2]); e.o.quaternion.set(sol.S[i], sol.S[i + 1], sol.S[i + 2], sol.S[i + 3]); }
        // ладонь: по ней мир бросает, по ней лежит вещь
        const cw = Math.cos(rootYaw), sw = Math.sin(rootYaw), world = (p) => [outer.position.x + p[0] * cw + p[2] * sw, outer.position.y + p[1], outer.position.z - p[0] * sw + p[2] * cw], rh = sol.at(B.RightHand), hq = getQ(d, B.RightHand), palm = add(rh, qRot(hq, [-0.075 * rest.height / 1.7, -0.03, 0.01])); n.handPos = world(palm); F.tips = { R: world(tip('R')), L: world(tip('L')) }; F.palmQ = qMul(qAxis([0, 1, 0], rootYaw), hq); F.headAt = world(add(sol.at(B.Head), qRot(getQ(d, B.Head), [0, 0.1 * rest.height / 1.7, 0.03]))); F.carryAt = S.carry && world(S.carry); F.rootYaw = rootYaw;
        // ---------- лицо ----------
        if (U) { const hi = rest.ix.Head, m = U.fHead.value.fromArray(rig.boneMatrices, hi * 16); m.premultiply(body.matrixWorld); U.fInv.value.copy(m).invert(); faceSet(U, D.face, { ...x.face, lid: x.face.lid, bl: x.bl, ey: x.ey, ep: x.ep, talk: x.talk, flush: x.M.flush }); if (mouth) mouth.visible = U.fMouth.value.x > 0.012 || U.fMouth.value.w > 0.0006; }
      },
      /** Разовый клип поверх всего: удар, испуг. */
      once(clip, now, { sec, rate = 1 } = {}) { if (!has(clip)) return false; S.one = { clip, to: now + (sec ?? C.dur(clip) / rate), rate }; S.clip = S.clip === clip ? '' : S.clip; return true; },
      /** Потянуться рукой: get — точка мира или функция, null — опустить. */
      reachTo(get, now, sec = 0.45, { hand = 'R', point = false, back = 0, tau } = {}) { if (!get) { for (const s of 'RL') S.reach[s].get = null; return; } Object.assign(S.reach[hand], { get: typeof get === 'function' ? get : () => get, until: now + sec, point, back, tau }); },
      /** Держать кисть в точке мира большим пальцем вдоль dir: фонарик, трость. Звать каждый кадр. */
      aimHand(p, dir, now) { const H = S.hand ??= { k: 0 }; H.p = p; H.dir = dir; H.until = now + 0.12; }, has,
    };
    return F;
  };
  return A;
}

// ---------- подъём с пола: опорные позы, углы — как у поз кита, от родителя ----------
const KEY = (() => {
  const chain = (o) => { const p = pose(), Q = {}, set = (b, up, e) => { const q = e ? qEuler(...e) : [0, 0, 0, 1]; Q[b] = up ? qMul(Q[up], q) : q; const i = B[b] * 4; for (let k = 0; k < 4; k++) p[i + k] = Q[b][k]; }; set('Hips', null, o.hips); set('Spine', 'Hips', o.spine); set('Spine1', 'Spine', o.spine); set('Spine2', 'Spine1', o.spine); set('Neck', 'Spine2', o.neck); set('Head', 'Neck', o.neck);
    for (const [s, g] of [['Left', 1], ['Right', -1]]) { const m = (e) => e && [e[0], e[1] * g, e[2] * g], S = s[0], t = (k) => o[k + S] ?? o[k]; set(s + 'Shoulder', 'Spine2', null); set(s + 'Arm', s + 'Shoulder', m(t('arm'))); set(s + 'ForeArm', s + 'Arm', m(t('fore'))); set(s + 'Hand', s + 'ForeArm', m(t('hand'))); set(s + 'UpLeg', 'Hips', m(t('leg'))); set(s + 'Leg', s + 'UpLeg', m(t('shin'))); set(s + 'Foot', s + 'Leg', m(t('foot'))); set(s + 'ToeBase', s + 'Foot', null); } return { d: p, hip: o.y }; };
  // arm: z −80 — рука вниз; y −… — вперёд. leg: x −… — бедро вперёд; shin: x +… — колено
  return {
    back: [{ at: 0.34, ...chain({ hips: [-28, 0, 0], spine: [16, 0, 0], neck: [6, 0, 0], arm: [0, 34, -58], fore: [0, -12, 0], hand: [0, 0, 50], legL: [-62, 0, 6], shinL: [72, 0, 0], legR: [-88, 0, 8], shinR: [104, 0, 0], y: 0.16 }) }, { at: 0.66, ...chain({ hips: [38, 0, 0], spine: [12, 0, 0], neck: [-22, 0, 0], arm: [0, -52, -58], fore: [0, -34, 0], legL: [-116, 0, 9], shinL: [112, 0, 0], footL: [-34, 0, 0], legR: [-104, 0, 11], shinR: [118, 0, 0], footR: [-40, 0, 0], y: 0.5 }) }],
    front: [{ at: 0.32, ...chain({ hips: [72, 0, 0], spine: [-6, 0, 0], neck: [-26, 0, 0], arm: [0, -78, -12], fore: [0, -26, 0], hand: [0, 0, 60], leg: [-66, 0, 6], shin: [88, 0, 0], foot: [34, 0, 0], y: 0.52 }) }, { at: 0.64, ...chain({ hips: [26, 0, 0], spine: [12, 0, 0], neck: [-20, 0, 0], arm: [0, -56, -60], fore: [0, -40, 0], legL: [-104, 0, 6], shinL: [96, 0, 0], footL: [-16, 0, 0], legR: [-12, 0, 6], shinR: [104, 0, 0], footR: [30, 0, 0], y: 0.58 }) }],
  };
})();
function getUp(r, u, d, hip, end) {
  end.set(d); const h = [...hip], ks = KEY[r.back ? 'back' : 'front'], hipY = (f) => f - 1, pts = [{ at: 0, d: r.d, hip: r.hip[1], x: r.hip[0], z: r.hip[2] }, ...ks.map((q) => ({ at: q.at, d: q.d, hip: null, f: q.hip })), { at: 1, d: end, hip: h[1], x: h[0], z: h[2] }]; let i = 0; while (i < pts.length - 2 && u > pts[i + 1].at) i++; const a = pts[i], b = pts[i + 1], w = smooth((u - a.at) / (b.at - a.at)), y = (p) => p.hip ?? hipY(p.f) * r.full;
  for (let j = 0; j < N * 4; j += 4) qs(d, j, a.d, j, b.d, j, w); hip[1] = lerp(y(a), y(b), w); const c = 1 - smooth(u / 0.6); hip[0] = r.hip[0] * c + h[0] * (1 - c); hip[2] = r.hip[2] * c + h[2] * (1 - c);
}
