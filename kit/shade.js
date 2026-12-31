/* kit/shade.js — кто и чем отбрасывает тень. Карте глубины не нужны ни ворс, ни иголки, ни снаряжение: ей хватает грубой копии.
   Люди и крупное — та же сетка с коротким списком треугольников; неподвижное место — один вызов на всё, и рисуются только клетки, куда светит лампа. */
import { THREE } from './three.js';
import { coarse } from './shapes.js';

export const SHADE = { FINE: 0.028, THICK: 0.055, DENSE: 260, ROOM: 1.1, SKIN: 0.02, PIECE: 1.8, HEAVY: 3000 };      // м: сторона клетки, в которой вершины сливаются; то же для гущи (ёлка, гирлянда); сколько треугольников в кубике — уже гуща; кубик места; клетка для людей; кубик, на которые режется тяжёлая сетка, и с какого числа треугольников она тяжёлая
/** Сетке — короткий список треугольников для тени: лежит в том же буфере после обычного. */
export function lean(g, cell = SHADE.SKIN) {
  if (g.userData.lean !== undefined || !g.index) return g; const N = g.index.count, p = g.attributes.position, pos = p.array instanceof Float32Array && !p.isInterleavedBufferAttribute ? p.array : Float32Array.from({ length: p.count * 3 }, (_, i) => p.getComponent(i / 3 | 0, i % 3)), low = coarse(pos, g.index.array, cell);
  g.userData.lean = 0; if (low.length > N * 0.7) return g; const T = p.count > 65535 ? Uint32Array : Uint16Array, a = new T(N + low.length); a.set(g.index.array.subarray(0, N)); a.set(low, N); g.setIndex(new THREE.BufferAttribute(a, 1)); g.setDrawRange(0, N); g.userData.lean = low.length; g.userData.full = N; return g;
}
/** Копия сетки для дальнего плана: вершины слиты в клетках cell, развёртка и стороны не путаются. null — выигрыша нет. */
export function distant(g, cell) {
  const P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, C = g.attributes.color, n = P.count, pos = new Float32Array(n * 3), full = g.index.count; if (full < 600) return null; for (let i = 0; i < n; i++) { pos[i * 3] = P.getX(i); pos[i * 3 + 1] = P.getY(i); pos[i * 3 + 2] = P.getZ(i); }
  const low = coarse(pos, g.index.array, cell, 0, full, (i) => (T ? Math.floor(T.getX(i) * 14) + ',' + Math.floor(T.getY(i) * 14) : '') + (C ? ',' + Math.round(C.getX(i) * 6) + Math.round(C.getY(i) * 6) + Math.round(C.getZ(i) * 6) : '') + (N ? (N.getX(i) > 0.35 ? 1 : N.getX(i) < -0.35 ? 2 : 0) + '' + (N.getY(i) > 0.35 ? 1 : N.getY(i) < -0.35 ? 2 : 0) : '')); if (low.length > full * 0.7) return null;
  const at = new Map(), list = [], ix = low.map((i) => { let j = at.get(i); if (j === undefined) { at.set(i, j = list.length); list.push(i); } return j; }), o = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) { const d = new a.array.constructor(list.length * a.itemSize); list.forEach((i, j) => { for (let c = 0; c < a.itemSize; c++) d[j * a.itemSize + c] = a.array[i * a.itemSize + c]; }); o.setAttribute(k, new THREE.BufferAttribute(d, a.itemSize, a.normalized)); } o.setIndex(ix); return o;
}
/** Меш бросает тень коротким списком. */
export const leanShadow = (m) => { if (!lean(m.geometry).userData.lean) return m; m.onBeforeShadow = (r, o, c, s, g) => g.setDrawRange(g.userData.full, g.userData.lean); m.onAfterShadow = (r, o, c, s, g) => g.setDrawRange(0, g.userData.full); return m; };

/** Треугольники по кубикам: номер кубика → список вершин. pos — координаты подряд. */
function cubes(pos, idx, S) {
  const bins = new Map(), q = (i) => Math.floor(i / 3 / S) + 2048; let was = -1, b = null;
  for (let t = 0; t < idx.length; t += 3) { const i = idx[t] * 3, j = idx[t + 1] * 3, l = idx[t + 2] * 3, k = (q(pos[i] + pos[j] + pos[l]) * 4096 + q(pos[i + 1] + pos[j + 1] + pos[l + 1])) * 4096 + q(pos[i + 2] + pos[j + 2] + pos[l + 2]); if (k !== was) { was = k; b = bins.get(k); if (!b) bins.set(k, b = []); } b.push(idx[t], idx[t + 1], idx[t + 2]); }
  return bins;
}
/** Тяжёлая сетка места кусками: один вызов, но рисуются только те кубики, что попали в кадр. */
export function pieces(g, mat, S = SHADE.PIECE) {
  const P = g.attributes.position, N = P.count, idx = g.index.array, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { pos[i * 3] = P.getX(i); pos[i * 3 + 1] = P.getY(i); pos[i * 3 + 2] = P.getZ(i); }
  const bins = cubes(pos, idx, S); if (bins.size < 3) return null; const at = new Int32Array(N), mark = new Int32Array(N), names = Object.keys(g.attributes); let turn = 0, nv = 0;
  const parts = [...bins.values()].map((b) => { const list = [], ix = new Uint32Array(b.length), own = ++turn; for (let t = 0; t < b.length; t++) { const i = b[t]; if (mark[i] !== own) { mark[i] = own; at[i] = list.length; list.push(i); } ix[t] = at[i]; } const o = new THREE.BufferGeometry(); for (const k of names) { const a = g.attributes[k], n = a.itemSize, from = a.array, d = new from.constructor(list.length * n); for (let j = 0, w = 0; j < list.length; j++) for (let c = 0, r = list[j] * n; c < n; c++) d[w++] = from[r + c]; o.setAttribute(k, new THREE.BufferAttribute(d, n, a.normalized)); } o.setIndex(new THREE.BufferAttribute(ix, 1)); nv += list.length; return o; });
  const m = new THREE.BatchedMesh(parts.length, nv, idx.length, mat); for (const o of parts) m.addInstance(m.addGeometry(o)); m.frustumCulled = false; m.sortObjects = false; return m;
}
/** Тень неподвижного места: все непрозрачные сетки огрублены, разложены по кубикам и рисуются одним вызовом. rest — отдавать кадры, пока считается. */
export async function casters(root, rest = null) {
  const cells = new Map(), v = new THREE.Vector3(), S = SHADE.ROOM; let was = 0, now = 0, tm = performance.now(); const pause = async () => { if (rest && performance.now() - tm > 5) { await rest(); tm = performance.now(); } }, all = [];
  root.updateMatrixWorld(true); root.traverse((e) => { if (e.isMesh) all.push(e); }); for (const e of all) {
    const m = e.material; if (e.userData.far || !m?.userData?.lit || m.userData.lit === 'glass' || m.transparent || m.alphaToCoverage) continue; await pause();
    const geo = e.userData.whole ?? e.geometry, a = geo.attributes.position, n = a.count, pos = new Float32Array(n * 3), idx = geo.index.array; for (let i = 0; i < n; i++) { v.fromBufferAttribute(a, i).applyMatrix4(e.matrixWorld); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; } was += idx.length / 3;
    await pause(); const bins = cubes(pos, idx, S);
    for (const [k, b] of bins) { await pause(); let low = coarse(pos, b, SHADE.FINE); if (low.length / 3 > SHADE.DENSE) low = coarse(pos, b, SHADE.THICK); if (!low.length) continue; const key = k + '|' + (e.userData.room?.key ?? ''); let c = cells.get(key); if (!c) cells.set(key, c = { room: e.userData.room ?? null, pos: [], idx: [] }); const at = new Map(); for (const i of low) { let j = at.get(i); if (j === undefined) { at.set(i, j = c.pos.length / 3); c.pos.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); } c.idx.push(j); } now += low.length / 3; }
  }
  for (const e of all) delete e.userData.whole; const list = [...cells.values()]; if (!list.length) return null; const nv = list.reduce((s, c) => s + c.pos.length / 3, 0), ni = list.reduce((s, c) => s + c.idx.length, 0), mesh = new THREE.BatchedMesh(list.length, nv, ni, new THREE.MeshBasicMaterial());
  /** Рисовать только клетки этих комнат; null — все. */
  let key = ''; mesh.userData.only = (set) => { const k = set ? [...set].map((r) => r.key).sort().join() : ''; if (k === key) return; key = k; for (const c of list) mesh.setVisibleAt(c.id, !set || !c.room?.box || set.has(c.room)); };
  for (const c of list) { await pause(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(c.pos), 3)); g.setIndex(c.idx); c.id = mesh.addInstance(mesh.addGeometry(g)); }
  mesh.castShadow = true; mesh.frustumCulled = false; mesh.sortObjects = false; mesh.visible = false; mesh.name = 'тень места'; mesh.matrixAutoUpdate = false; mesh.userData.cells = list; mesh.userData.stat = [Math.round(was), Math.round(now), list.length]; return mesh;
}

/** Тень вещей из моделей: одна сетка на все, по грубой копии на модель. Расставляется перед самым проходом теней — там, где вещи нарисованы. */
export function propShade({ scene }) {
  const geos = new Map(), mine = new Map(), M = new THREE.Matrix4(), S = { mesh: null, n: 0 }; let verts = 0, idx = 0;
  const opaque = (glb, prim) => (glb.materials[prim.mat]?.alphaMode ?? 'OPAQUE') !== 'BLEND';
  const shape = (model) => {
    const pos = [], ix = []; for (const { prim, m } of model.prims) { if (!opaque(model.glb, prim)) continue; const a = model.glb.floats(prim.at.POSITION), p = new Float32Array(a.length), v = new THREE.Vector3(), mat = new THREE.Matrix4().fromArray(m); for (let i = 0; i < a.length; i += 3) { v.set(a[i], a[i + 1], a[i + 2]).applyMatrix4(mat); p[i] = v.x; p[i + 1] = v.y; p[i + 2] = v.z; } const low = coarse(p, prim.idx, Math.min(SHADE.FINE, Math.max(...model.box.h) * 2 / 12)), at = new Map(); for (const i of low) { let j = at.get(i); if (j === undefined) { at.set(i, j = pos.length / 3); pos.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); } ix.push(j); } }
    if (!ix.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(pos), 3)); g.setIndex(ix); return g;
  };
  const room = (n, v, i) => { if (!S.mesh) { S.mesh = new THREE.BatchedMesh(n, v, i, new THREE.MeshBasicMaterial()); Object.assign(S.mesh, { castShadow: true, frustumCulled: false, sortObjects: false, visible: false, name: 'тень вещей' }); scene.add(S.mesh); } };
  const geoOf = (model) => { let g = geos.get(model); if (g !== undefined) return g; const o = shape(model); if (!o) { geos.set(model, null); return null; } const v = o.attributes.position.count, i = o.index.count; room(64, 4096, 8192); if (S.mesh.unusedVertexCount < v || S.mesh.unusedIndexCount < i) S.mesh.setGeometrySize((verts = (verts || 4096) * 2 + v), (idx = (idx || 8192) * 2 + i)); geos.set(model, g = S.mesh.addGeometry(o)); return g; };
  /** meshes — Map вещь → сетка. */
  S.sync = (meshes) => {
    for (const [p, m] of meshes) {
      if (!p.model.glb) continue; const on = m.visible && m.parent === scene; let r = mine.get(p); if (!r) { if (!on) continue; const g = geoOf(p.model); if (g === null) { mine.set(p, { id: -1 }); continue; } if (S.mesh.instanceCount >= S.mesh.maxInstanceCount) S.mesh.setInstanceCount(S.mesh.maxInstanceCount * 2); mine.set(p, r = { id: S.mesh.addInstance(g), on: true, p: new THREE.Vector3(NaN), q: new THREE.Quaternion(), s: 0 }); }
      if (r.id < 0) continue; if (r.on !== on) S.mesh.setVisibleAt(r.id, r.on = on); if (!on || r.p.equals(m.position) && r.q.equals(m.quaternion) && r.s === m.scale.x) continue; r.p.copy(m.position); r.q.copy(m.quaternion); r.s = m.scale.x; S.mesh.setMatrixAt(r.id, M.compose(m.position, m.quaternion, m.scale));
    }
    S.n = mine.size; return S.mesh;
  };
  S.drop = (p) => { const r = mine.get(p); if (!r) return; if (r.id >= 0) S.mesh.deleteInstance(r.id); mine.delete(p); };
  return S;
}
