/* kit/shade.js — кто и чем отбрасывает тень. Карте глубины не нужны ни ворс, ни иголки, ни снаряжение: ей хватает грубой копии.
   Люди и крупное — та же сетка с коротким списком треугольников; неподвижное место — один вызов на всё, и рисуются только клетки, куда светит лампа. */
import { THREE } from './three.js';

export const SHADE = { FINE: 0.028, THICK: 0.055, DENSE: 420, ROOM: 1.1, SKIN: 0.02 };      // м: сторона клетки, в которой вершины сливаются; то же для гущи (ёлка, гирлянда); сколько треугольников в кубике — уже гуща; кубик места; клетка для людей
/** Соседние вершины — одна: остаётся ближайшая к середине клетки. → новый список треугольников по тем же вершинам. */
export function coarse(pos, idx, cell, from = 0, to = idx.length) {
  const by = new Map(), mine = new Map(), key = (i) => Math.floor(pos[i * 3] / cell) * 73856093 ^ Math.floor(pos[i * 3 + 1] / cell) * 19349663 ^ Math.floor(pos[i * 3 + 2] / cell) * 83492791;
  for (let t = from; t < to; t++) { const i = idx[t]; if (mine.has(i)) continue; const k = key(i); let c = by.get(k); if (!c) by.set(k, c = [0, 0, 0, 0, -1, 1e9]); c[0] += pos[i * 3]; c[1] += pos[i * 3 + 1]; c[2] += pos[i * 3 + 2]; c[3]++; mine.set(i, c); }
  for (const [i, c] of mine) { const d = (pos[i * 3] - c[0] / c[3]) ** 2 + (pos[i * 3 + 1] - c[1] / c[3]) ** 2 + (pos[i * 3 + 2] - c[2] / c[3]) ** 2; if (d < c[5]) { c[5] = d; c[4] = i; } }
  const out = [], seen = new Set(); for (let t = from; t < to; t += 3) { let a = mine.get(idx[t])[4], b = mine.get(idx[t + 1])[4], c = mine.get(idx[t + 2])[4]; if (a === b || b === c || a === c) continue; if (b < a && b < c) [a, b, c] = [b, c, a]; else if (c < a && c < b) [a, b, c] = [c, a, b]; const k = a + ',' + b + ',' + c; if (seen.has(k)) continue; seen.add(k); out.push(a, b, c); }
  return out;
}
/** Сетке — короткий список треугольников для тени: лежит в том же буфере после обычного. */
export function lean(g, cell = SHADE.SKIN) {
  if (g.userData.lean !== undefined || !g.index) return g; const N = g.index.count, p = g.attributes.position, pos = p.array instanceof Float32Array && !p.isInterleavedBufferAttribute ? p.array : Float32Array.from({ length: p.count * 3 }, (_, i) => p.getComponent(i / 3 | 0, i % 3)), low = coarse(pos, g.index.array, cell);
  g.userData.lean = 0; if (low.length > N * 0.7) return g; const T = p.count > 65535 ? Uint32Array : Uint16Array, a = new T(N + low.length); a.set(g.index.array.subarray(0, N)); a.set(low, N); g.setIndex(new THREE.BufferAttribute(a, 1)); g.setDrawRange(0, N); g.userData.lean = low.length; g.userData.full = N; return g;
}
/** Меш бросает тень коротким списком. */
export const leanShadow = (m) => { if (!lean(m.geometry).userData.lean) return m; m.onBeforeShadow = (r, o, c, s, g) => g.setDrawRange(g.userData.full, g.userData.lean); m.onAfterShadow = (r, o, c, s, g) => g.setDrawRange(0, g.userData.full); return m; };

/** Тень неподвижного места: все непрозрачные сетки огрублены, разложены по кубикам и рисуются одним вызовом. */
export function casters(root) {
  const cells = new Map(), v = new THREE.Vector3(), S = SHADE.ROOM; let was = 0, now = 0;
  root.updateMatrixWorld(true); root.traverse((e) => {
    const m = e.material; if (!e.isMesh || e.userData.far || !m?.userData?.lit || m.userData.lit === 'glass' || m.transparent || m.alphaToCoverage) return;
    const a = e.geometry.attributes.position, n = a.count, pos = new Float32Array(n * 3), idx = e.geometry.index.array; for (let i = 0; i < n; i++) { v.fromBufferAttribute(a, i).applyMatrix4(e.matrixWorld); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; } was += idx.length / 3;
    const bins = new Map(); for (let t = 0; t < idx.length; t += 3) { const k = [0, 1, 2].map((j) => Math.floor((pos[idx[t] * 3 + j] + pos[idx[t + 1] * 3 + j] + pos[idx[t + 2] * 3 + j]) / 3 / S)).join(); let b = bins.get(k); if (!b) bins.set(k, b = []); b.push(idx[t], idx[t + 1], idx[t + 2]); }
    for (const [k, b] of bins) { let low = coarse(pos, b, SHADE.FINE); if (low.length / 3 > SHADE.DENSE) low = coarse(pos, b, SHADE.THICK); if (!low.length) continue; const key = k + '|' + (e.userData.room?.key ?? ''); let c = cells.get(key); if (!c) cells.set(key, c = { room: e.userData.room ?? null, pos: [], idx: [] }); const at = new Map(); for (const i of low) { let j = at.get(i); if (j === undefined) { at.set(i, j = c.pos.length / 3); c.pos.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); } c.idx.push(j); } now += low.length / 3; }
  });
  const list = [...cells.values()]; if (!list.length) return null; const nv = list.reduce((s, c) => s + c.pos.length / 3, 0), ni = list.reduce((s, c) => s + c.idx.length, 0), mesh = new THREE.BatchedMesh(list.length, nv, ni, new THREE.MeshBasicMaterial());
  for (const c of list) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(c.pos), 3)); g.setIndex(c.idx); c.id = mesh.addInstance(mesh.addGeometry(g)); }
  mesh.castShadow = true; mesh.frustumCulled = false; mesh.sortObjects = false; mesh.visible = false; mesh.name = 'тень места'; mesh.matrixAutoUpdate = false; mesh.userData.cells = list; mesh.userData.stat = [Math.round(was), Math.round(now), list.length]; return mesh;
}
