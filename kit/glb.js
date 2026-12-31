/* kit/glb.js — разбор GLB без three.js: одни и те же узлы, сетки и кости видят и мир в node, и картинка в браузере.
   Умеет: иерархию, квантование, чередующиеся буферы, скины, клипы, морфы, встроенные картинки. Draco и meshopt — нет: скажет об этом сразу. */
const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const MAXV = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
export const M_ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export function mMul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3]; return o; }
export const mPoint = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
export function mCompose(t, q, s) {
  const [x, y, z, w] = q, [a, b, c] = s;
  return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, t[0], t[1], t[2], 1];
}
/** Матрица → { t, q, s }: перенос, поворот, масштаб. */
export function mSplit(m) {
  const s = [Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]), Math.hypot(m[8], m[9], m[10])], det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]); if (det < 0) s[0] = -s[0];
  const [a, b, c] = s.map((v) => 1 / (v || 1)), r = [m[0] * a, m[1] * a, m[2] * a, m[4] * b, m[5] * b, m[6] * b, m[8] * c, m[9] * c, m[10] * c], tr = r[0] + r[4] + r[8]; let q;
  if (tr > 0) { const k = 0.5 / Math.sqrt(tr + 1); q = [(r[5] - r[7]) * k, (r[6] - r[2]) * k, (r[1] - r[3]) * k, 0.25 / k]; }
  else if (r[0] > r[4] && r[0] > r[8]) { const k = 2 * Math.sqrt(1 + r[0] - r[4] - r[8]); q = [k / 4, (r[3] + r[1]) / k, (r[6] + r[2]) / k, (r[5] - r[7]) / k]; }
  else if (r[4] > r[8]) { const k = 2 * Math.sqrt(1 + r[4] - r[0] - r[8]); q = [(r[3] + r[1]) / k, k / 4, (r[7] + r[5]) / k, (r[6] - r[2]) / k]; }
  else { const k = 2 * Math.sqrt(1 + r[8] - r[0] - r[4]); q = [(r[6] + r[2]) / k, (r[7] + r[5]) / k, k / 4, (r[1] - r[3]) / k]; }
  return { t: [m[12], m[13], m[14]], q, s };
}

/** GLB (ArrayBuffer или Uint8Array) → { json, nodes, mesh(i), materials, image(i), skins, anims }. */
export function parseGlb(input, name = 'glb') {
  const u8 = input instanceof Uint8Array ? input : new Uint8Array(input), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); if (dv.getUint32(0, true) !== 0x46546c67) throw new Error(name + ': это не GLB');
  let at = 12, json = null, bin = null; while (at < u8.byteLength) { const n = dv.getUint32(at, true), t = dv.getUint32(at + 4, true), d = u8.subarray(at + 8, at + 8 + n); if (t === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(d)); else if (t === 0x4e4942) bin = d; at += 8 + n; }
  for (const x of json.extensionsRequired ?? []) if (/draco|meshopt|basisu/i.test(x)) throw new Error(`${name}: сжатие ${x} кит не читает — выгрузи без него`);
  /** Данные акcессора: { a: массив, n: чисел на вершину, norm }. Чередующийся буфер раскладываем. */
  const acc = (i) => {
    const o = json.accessors[i], T = CT[o.componentType], n = NC[o.type]; if (o.sparse) throw new Error(name + ': разреженные данные не поддержаны'); if (o.bufferView === undefined) return { a: new T(o.count * n), n, norm: false, count: o.count };
    const v = json.bufferViews[o.bufferView], off = (v.byteOffset ?? 0) + (o.byteOffset ?? 0), sz = T.BYTES_PER_ELEMENT, st = v.byteStride ?? n * sz, a = new T(o.count * n);
    if (st === n * sz) new Uint8Array(a.buffer).set(bin.subarray(off, off + a.byteLength)); else { const b = new Uint8Array(a.buffer); for (let k = 0; k < o.count; k++) b.set(bin.subarray(off + k * st, off + k * st + n * sz), k * n * sz); }
    return { a, n, norm: !!o.normalized, k: o.normalized ? 1 / MAXV[o.componentType] : 1, count: o.count };
  };
  /** То же обычными числами. */
  const floats = (x) => { if (x.a instanceof Float32Array) return x.a; const f = new Float32Array(x.a.length), k = x.norm ? x.k : 1; for (let i = 0; i < f.length; i++) f[i] = Math.max(-1e9, x.a[i] * k); return f; };
  const nodes = (json.nodes ?? []).map((o, i) => ({ i, name: o.name ?? 'node' + i, kids: o.children ?? [], up: -1, mesh: o.mesh ?? null, skin: o.skin ?? null, extras: o.extras ?? {}, t: o.translation ?? [0, 0, 0], q: o.rotation ?? [0, 0, 0, 1], s: o.scale ?? [1, 1, 1], m: o.matrix ?? mCompose(o.translation ?? [0, 0, 0], o.rotation ?? [0, 0, 0, 1], o.scale ?? [1, 1, 1]), w: null }));
  for (const n of nodes) { if (json.nodes[n.i].matrix) Object.assign(n, mSplit(n.m)); for (const k of n.kids) nodes[k].up = n.i; }
  const world = (n) => n.w ??= n.up < 0 ? n.m : mMul(world(nodes[n.up]), n.m); nodes.forEach(world);
  const cache = new Map();
  const mesh = (i) => {
    let M = cache.get(i); if (M) return M; const o = json.meshes[i];
    M = { name: o.name, morphs: o.extras?.targetNames ?? [], prims: o.primitives.filter((p) => (p.mode ?? 4) === 4).map((p) => {
      const at2 = {}; for (const [k, j] of Object.entries(p.attributes)) at2[k] = acc(j); const n = at2.POSITION.count, idx = p.indices === undefined ? Uint32Array.from({ length: n }, (_, k) => k) : acc(p.indices).a;
      return { at: at2, idx, mat: p.material ?? -1, morphs: (p.targets ?? []).map((t) => Object.fromEntries(Object.entries(t).map(([k, j]) => [k, acc(j)]))) };
    }) }; cache.set(i, M); return M;
  };
  const image = (i) => { const o = json.images[i]; if (o.bufferView === undefined) return { uri: o.uri, mime: o.mimeType }; const v = json.bufferViews[o.bufferView]; return { bytes: bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength), mime: o.mimeType }; };
  return { name, json, nodes, mesh, image, acc, floats, materials: json.materials ?? [], textures: json.textures ?? [], samplers: json.samplers ?? [],
    skins: (json.skins ?? []).map((s) => ({ joints: s.joints, inv: s.inverseBindMatrices === undefined ? null : floats(acc(s.inverseBindMatrices)), root: s.skeleton })),
    anims: (json.animations ?? []).map((a) => ({ name: a.name, tracks: a.channels.filter((c) => c.target.node !== undefined).map((c) => { const s = a.samplers[c.sampler]; return { node: c.target.node, path: c.target.path, t: floats(acc(s.input)), v: floats(acc(s.output)), step: s.interpolation === 'STEP' }; }) })) };
}

/** Узел со всеми детьми → модель предмета кита: сетка в осях узла (масштаб вошёл в вершины), коробка, точки для оболочки.
    skip(node) — ребёнок живёт сам по себе (дверца, точка). root — считать от этой матрицы вместо узла. */
export function modelOf(glb, node, { skip = () => false, scale = 1, root } = {}) {
  const w = root ?? node.w, sp = mSplit(w), inv = mInv(mCompose(sp.t, sp.q, [1 / scale, 1 / scale, 1 / scale])), prims = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], pts = [];
  const go = (n) => {
    if (n.mesh !== null) { const m = mMul(inv, n.w); for (const p of glb.mesh(n.mesh).prims) { const a = glb.floats(p.at.POSITION); prims.push({ prim: p, m, node: n }); for (let i = 0; i < a.length; i += 3) { const v = mPoint(m, [a[i], a[i + 1], a[i + 2]]); for (let k = 0; k < 3; k++) { if (v[k] < lo[k]) lo[k] = v[k]; if (v[k] > hi[k]) hi[k] = v[k]; } pts.push(v[0], v[1], v[2]); } } }
    for (const k of n.kids) if (!skip(glb.nodes[k])) go(glb.nodes[k]);
  }; go(node);
  if (!prims.length) return null;
  return { glb, name: node.name, prims, box: { c: lo.map((v, k) => (v + hi[k]) / 2), h: lo.map((v, k) => Math.max(0.004, (hi[k] - v) / 2)) }, body: { pos: pts, idx: [] }, glass: null, pose: { pos: sp.t, q: sp.q } };
}
export function mInv(m) {
  const b = [m[0] * m[5] - m[1] * m[4], m[0] * m[6] - m[2] * m[4], m[0] * m[7] - m[3] * m[4], m[1] * m[6] - m[2] * m[5], m[1] * m[7] - m[3] * m[5], m[2] * m[7] - m[3] * m[6], m[8] * m[13] - m[9] * m[12], m[8] * m[14] - m[10] * m[12], m[8] * m[15] - m[11] * m[12], m[9] * m[14] - m[10] * m[13], m[9] * m[15] - m[11] * m[13], m[10] * m[15] - m[11] * m[14]];
  const d = 1 / (b[0] * b[11] - b[1] * b[10] + b[2] * b[9] + b[3] * b[8] - b[4] * b[7] + b[5] * b[6]);
  return [(m[5] * b[11] - m[6] * b[10] + m[7] * b[9]) * d, (m[2] * b[10] - m[1] * b[11] - m[3] * b[9]) * d, (m[13] * b[5] - m[14] * b[4] + m[15] * b[3]) * d, (m[10] * b[4] - m[9] * b[5] - m[11] * b[3]) * d,
    (m[6] * b[8] - m[4] * b[11] - m[7] * b[7]) * d, (m[0] * b[11] - m[2] * b[8] + m[3] * b[7]) * d, (m[14] * b[2] - m[12] * b[5] - m[15] * b[1]) * d, (m[8] * b[5] - m[10] * b[2] + m[11] * b[1]) * d,
    (m[4] * b[10] - m[5] * b[8] + m[7] * b[6]) * d, (m[1] * b[8] - m[0] * b[10] - m[3] * b[6]) * d, (m[12] * b[4] - m[13] * b[2] + m[15] * b[0]) * d, (m[9] * b[2] - m[8] * b[4] - m[11] * b[0]) * d,
    (m[5] * b[7] - m[4] * b[9] - m[6] * b[6]) * d, (m[0] * b[9] - m[1] * b[7] + m[2] * b[6]) * d, (m[13] * b[1] - m[12] * b[3] - m[14] * b[0]) * d, (m[8] * b[3] - m[9] * b[1] + m[10] * b[0]) * d];
}
