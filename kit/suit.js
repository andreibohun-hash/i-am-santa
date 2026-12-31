/* kit/suit.js — руки из модели и живот: варежка на костях, рукав, меховая манжета, пузо с ремнём. Модель одна на всё — kit/art/<имя>.glb (tools/hands).
   Кости кисти названы как у лепных рук, поэтому позы, хваты и жесты у них общие (hands.js). */
import { THREE } from './three.js';
import { parseGlb } from './glb.js';
import { shells, trim, furry, crisp } from './fur.js';
import { DEG, clamp, lerp, ease, smooth, add, sub, mul, len } from './math.js';

/** Мех по материалу модели: сколько слоёв, какой длины (м), как густо. */
const FUR = {
  knit: { n: 4, kind: 'fuzz', len: 0.0042, dense: 0.9, root: 0.25, vary: 0.5, fall: 0.15 },
  wool: { n: 2, kind: 'fuzz', len: 0.0022, dense: 1.6, root: 0.12, vary: 0.4, fall: 0.1 },
  fur: { n: 18, kind: 'fur', len: 0.027, dense: 1.5, root: 0.45, vary: 0.26, fall: 0.42 },
};
const all = new Map();
export function createSuits({ view }) {
  const { models, light } = view, S = {};
  /** Загрузить костюм: 'santa' — из kit/art, иначе путь к .glb. */
  S.load = (name) => { let p = all.get(name); if (!p) { const url = /\.glb$/.test(name) ? name : new URL(`./art/${name}.glb`, import.meta.url).href; all.set(name, p = fetch(url).then((r) => { if (!r.ok) throw new Error('Нет рук ' + url); return r.arrayBuffer(); }).then(async (b) => { const glb = parseGlb(b, name), pack = await models.load(glb, url.replace(/[^/]+$/, '')); return prepare(name, glb, pack); })); } return p; };
  function prepare(name, glb, pack) {
    const D = { name, glb, geo: {}, mat: {}, pull: { value: new THREE.Vector3() }, cuts: [] }, prims = new Map(glb.nodes.filter((n) => n.mesh !== null).map((n) => [n.name, glb.mesh(n.mesh).prims[0]]));
    for (const [k, prim] of prims) { const f = FUR[glb.materials[prim.mat].name], g = models.geometry(pack, prim, null); D.geo[k] = f ? shells(g, f.n) : g; if (f) D.cuts.push([D.geo[k], f.n]); D.mat[k] = prim.mat; }
    D.material = (part, tweak) => { const o = glb.materials[D.mat[part]], f = FUR[o.name], m = models.material(glb, D.mat[part], 'dyn', { colors: true, tweak: (m) => { m.side = THREE.FrontSide; if (f) furry(m, f, { pull: D.pull }); tweak?.(m); } }); m.name = name + '.' + o.name; return m; };
    D.mats = {}; for (const k of ['mitten', 'sleeve', 'cuff']) if (D.geo[k]) D.mats[k] = D.material(k);
    D.trim = (k, samples) => { D.cuts.forEach(([g]) => trim(g, k)); crisp(samples); }; return D;
  }
  /** Рука: та же запись, что у createRig, — { mesh, bones, tris }. */
  S.arm = (D) => {
    const group = new THREE.Group(), J = D.glb.json.skins[0].joints, B = {}, list = J.map((i) => { const n = D.glb.nodes[i], b = new THREE.Bone(); b.name = n.name; b.position.set(...n.t); B[n.name] = b; return b; }); J.forEach((i, k) => { const up = D.glb.nodes[i].up; if (up >= 0 && J.includes(up)) list[J.indexOf(up)].add(list[k]); });
    group.add(list[0]); group.updateMatrixWorld(true); const sk = new THREE.Skeleton(list), rest = {}; for (const b of list) rest[b.name] = b.position.toArray(); let tris = 0;
    for (const k of ['mitten', 'sleeve', 'cuff']) if (D.geo[k]) { const m = new THREE.SkinnedMesh(D.geo[k], D.mats[k]); m.name = k; m.frustumCulled = false; group.add(m); m.bind(sk, new THREE.Matrix4()); tris += D.geo[k].index.count / 3; }
    return { mesh: group, bones: B, tris, rest };
  };

  // ---------- живот ----------
  /* Живот держится у нижнего края кадра и слегка идёт за взглядом: посмотрел вниз — вот он весь. Стоит в мире, а не в проходе рук: палец человека видно перед ним, полку и дверь — тоже.
     Три ступени: 0 стройный, 1 круглый, 2 огромный. ay — где на экране верхний край, доли полуэкрана; w, h, z — размер от модели. */
  S.BELLY = [{ ay: -0.74, w: 0.80, h: 0.74, z: 0.70, far: 0.36, fold: 1 }, { ay: -0.52, w: 1, h: 1, z: 1, far: 0.42, fold: 0.7 }, { ay: -0.34, w: 1.32, h: 1.28, z: 1.22, far: 0.48, fold: 0.35 }];
  const R0 = [0.345, 0.265, 0.285], SOFT = `
    uniform vec4 bDent[3]; uniform vec3 bWob; uniform float bRip, bTime;
    float bAt(vec3 p){ float h = 0.; for (int i = 0; i < 3; i++) { float k = bDent[i].w; if (abs(k) < 1e-4) continue; vec3 q = p - bDent[i].xyz; float d = length(q), a = atan(q.x, q.z - q.y); h += k * (-exp(-d * d / .00125) * .72 - exp(-d * d / .0115) * .34 + .26 * exp(-pow((d - .105) / .036, 2.)) + .10 * cos(a * 7. + float(i)) * exp(-pow((d - .062) / .030, 2.))); if (i == 0) h += bRip * sin(d * 58. - bTime * 26.) * exp(-d * 7.); } return h; }`;
  S.belly = (D, W) => {
    const U = { bDent: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, bWob: { value: new THREE.Vector3() }, bRip: { value: 0 }, bTime: { value: 0 } }, soft = (m) => {
      const was = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m); m.onBeforeCompile = (s, r) => { was?.call(m, s, r); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + SOFT)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vec3 n0_ = objectNormal; { vec3 t_ = normalize(cross(objectNormal, vec3(0., .31, .95))), b_ = cross(objectNormal, t_); float h_ = bAt(position), e_ = .006; objectNormal = normalize(objectNormal - t_ * (bAt(position + t_ * e_) - h_) / e_ - b_ * (bAt(position + b_ * e_) - h_) / e_); }')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += n0_ * bAt(position) + bWob * smoothstep(-.12, .24, position.y);'); }; m.customProgramCacheKey = () => (key ? key() : '') + '|belly'; };
    const root = new THREE.Group(), g = new THREE.Group(); root.add(g); for (const k of ['belly', 'strap']) { const m = new THREE.Mesh(D.geo[k], D.material(k, soft)); m.name = k; m.frustumCulled = false; g.add(m); } root.name = 'живот'; root.userData.person = true; view.scene.add(root);
    const B = { root, size: 1, want: 1, dents: [], tris: (D.geo.belly.index.count + D.geo.strap.index.count) / 3 }, st = { p: null, v: null, w: [0, 0, 0], u: [0, 0, 0], flat: 1, push: { x: 0, v: 0 }, fingers: new Map() }, V = new THREE.Vector3(), P = W.player;
    const look = (s) => { const a = S.BELLY[Math.min(1, Math.floor(s))], b = S.BELLY[Math.min(2, Math.floor(s) + 1)], k = s - Math.min(1, Math.floor(s)), o = {}; for (const n in a) o[n] = lerp(a[n], b[n], k); return o; };
    /** Размер 0…2. Растёт с перелётом: пузо догоняет само себя. */
    B.set = (s) => { B.want = clamp(s, 0, 2); return B; };
    /** Тычок: at — место в мире или доля [поперёк −1…1, от ремня к гребню 0…1]; depth — м; sec — сколько вмятина держится. */
    B.poke = (at = [0, 0.6], { depth = 0.05, sec = 0.35, rip = 0.004 } = {}) => { const p = at.length === 3 ? B.near(at) : B.local(...at); B.dents.unshift({ p, depth, sec, t: 0 }); B.dents.length = Math.min(B.dents.length, 2); st.rip = rip; st.u[1] -= depth * 5; st.u[2] += depth * 7; return B; };
    /** Палец, который держат на животе: пока точка внутри, вмятина идёт за ним. null — убрали. */
    B.finger = (id, at) => { if (!at) { const f = st.fingers.get(id); st.fingers.delete(id); if (f?.depth > 0.015) B.dents.unshift({ p: f.p, depth: f.depth, sec: 0, t: 0 }); } else st.fingers.set(id, { at, p: st.fingers.get(id)?.p ?? null, depth: st.fingers.get(id)?.depth ?? 0 }); };
    /** Толкнуть животом. */
    B.bump = () => { st.push.v = 3.4; st.u[1] += 0.25; return B; };
    const on = (x, ph) => { const k = (1 - Math.min(1, Math.abs(x / R0[0])) ** 2.5) ** 0.4; return [x, R0[1] * k * Math.sin(ph), -R0[2] * k * Math.cos(ph)]; };
    B.local = (x, y) => on(x * R0[0] * 0.8, lerp(1.68, 1.18, y));
    /** Точка живота в мире: куда тянуть палец. */
    B.point = (x = 0, y = 0.6) => { g.updateWorldMatrix(true, false); V.set(...B.local(x, y)).applyMatrix4(g.matrixWorld); return [V.x, V.y, V.z]; };
    B.normal = (x = 0, y = 0.6) => { const p = B.local(x, y); V.set(p[0] / R0[0] ** 2, p[1] / R0[1] ** 2, p[2] / R0[2] ** 2).transformDirection(g.matrixWorld); return [V.x, V.y, V.z]; };
    const inv = new THREE.Matrix4(), toLocal = (at) => { g.updateWorldMatrix(true, false); V.set(...at).applyMatrix4(inv.copy(g.matrixWorld).invert()); return [V.x, V.y, V.z]; };
    B.near = (at) => { const l = toLocal(at), x = clamp(l[0], -R0[0] * 0.85, R0[0] * 0.85); return on(x, clamp(Math.atan2(l[1] / R0[1], -l[2] / R0[2]), 0, 2.6)); };
    B.frame = (now, dt) => {
      const cam = view.camera, T = Math.tan(cam.fov * DEG / 2), h = Math.min(dt, 0.033); st.gv = (st.gv ?? 0) + ((B.want - B.size) * 60 - (st.gv ?? 0) * 9) * h; B.size = clamp(B.size + st.gv * h, -0.12, 2.2); const o = look(clamp(B.size, 0, 2)), over = B.size - clamp(B.size, 0, 2);
      // стена впереди: живот плющится, а не лезет в неё
      const f = [-Math.sin(P.yaw), 0, -Math.cos(P.yaw)], reachZ = o.far + R0[2] * o.z, eye = cam.position, hit = W.ray([eye.x, eye.y - 0.3, eye.z], [eye.x + f[0] * (reachZ + 0.1), eye.y - 0.3, eye.z + f[2] * (reachZ + 0.1)], { onlyStatic: true }); st.flat = lerp(st.flat, hit.clear ? 1 : clamp((Math.hypot(hit.pos[0] - eye.x, hit.pos[2] - eye.z) - 0.02) / reachZ, 0.45, 1), ease(dt, 0.05));
      st.push.v += (-st.push.x * 320 - st.push.v * 17) * h; st.push.x += st.push.v * h; const br = Math.sin(now * 1.7) * 0.006 + 1, zz = o.z * st.flat, ry = R0[1] * o.h * br, rz = R0[2] * zz, d0 = o.far * lerp(0.75, 1, st.flat), m = -o.ay * T, y0 = -m * d0 - Math.sqrt(ry * ry + m * m * rz * rz);
      root.position.copy(cam.position); root.rotation.set(clamp(P.pitch, -1.35, 1.2) * 0.5, P.yaw, 0, 'YXZ'); g.position.set(0, y0, -d0 - st.push.x); g.scale.set(o.w * (1 + (1 - st.flat) * 0.25 + over * 0.3), o.h * br * (1 + over * 0.3), zz * (1 + over * 0.3)); g.rotation.x = st.push.x * 0.8; root.updateMatrixWorld(true); { const e = g.matrixWorld.elements; P.bulk = { at: [e[12], e[13], e[14]], r: [R0[0] * g.scale.x, R0[1] * g.scale.y, R0[2] * g.scale.z] }; }
      // масса на пружине: отстаёт от шага, прыжка и поворота
      const at = [cam.position.x + f[0] * 0.4, cam.position.y, cam.position.z + f[2] * 0.4], v = st.p && dt > 0 ? mul(sub(at, st.p), 1 / Math.max(dt, 0.004)) : [0, 0, 0], a = st.v ? sub(v, st.v) : [0, 0, 0]; st.p = at; st.v = v;
      if (len(a) < 6) st.u = st.u.map((q, i) => q - a[i] * 0.55); st.u = st.u.map((q, i) => q + (-st.w[i] * 420 - q * 7) * h); st.w = st.w.map((q, i) => clamp(q + st.u[i] * h, -0.05, 0.05)); V.set(...st.w).applyQuaternion(root.quaternion.clone().invert()); U.bWob.value.set(V.x / o.w, V.y / o.h, V.z / zz).multiplyScalar(lerp(0.45, 1, clamp(B.size / 2)));
      // вмятины: пальцы и следы тычков
      const D3 = U.bDent.value; let i = 0; for (const q of st.fingers.values()) { if (i > 2) break; const l = toLocal(q.at), s = B.near(q.at), dep = len(s) - len(l); if (dep > -0.01) q.p = s; q.depth = lerp(q.depth, clamp(dep + 0.012, 0, 0.11), ease(dt, 0.03)); if (q.p) D3[i++].set(...q.p, q.depth); }
      for (const q of B.dents) { q.t += dt; const e = q.t - q.sec, k = e < 0 ? smooth(q.t / 0.07) : Math.exp(-e * 7) * Math.cos(e * 19); if (i < 3) D3[i++].set(...q.p, q.depth * k); } B.dents = B.dents.filter((q) => q.t < q.sec + 0.9); for (; i < 3; i++) D3[i].w = 0;
      st.rip = (st.rip ?? 0) * Math.exp(-dt * 4.5); U.bRip.value = D3[0].w ? st.rip : 0; U.bTime.value = now;
    };
    B.free = () => { root.removeFromParent(); P.bulk = null; };
    return B;
  };
  return S;
}
