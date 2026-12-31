/* kit/batch.js — вещи из моделей рисуются пачками: один вызов на материал, а не на вещь. В закусочной их четыре сотни.
   Вещь выходит из пачки сама, когда её взяли в руку, надели или спрятали, и возвращается, когда снова лежит. Не пачкать — spec.solo: true. */
import { THREE } from './three.js';
import { distant } from './shade.js';

const SPARE = 24;      // мест про запас: монеты из копилки, новые заказы
export const LOD = [{ px: 170, k: 46 }, { px: 78, k: 23 }];      // вещь на экране мельче px точек — сетка погрубее: клетка в 1/k её размера, то есть ошибка меньше двух точек
export function createBatches({ scene }) {
  const B = { list: [] }, by = new Map(), mine = new Map();
  const flat = (g, color) => {      // у всех сеток пачки одинаковый набор буферов: позиция, нормаль, развёртка, цвет
    const o = new THREE.BufferGeometry(), n = g.attributes.position.count, get = (name, k, T, fill, norm) => { const a = g.attributes[name], out = new T(n * k); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const v = a && j < a.itemSize ? a.getComponent(i, j) : fill; out[i * k + j] = norm ? Math.round(v * norm) : v; } return new THREE.BufferAttribute(out, k, !!norm); };
    o.setAttribute('position', get('position', 3, Float32Array, 0)); o.setAttribute('normal', get('normal', 4, Int8Array, 0, 127)); o.setAttribute('uv', get('uv', 2, Float32Array, 0)); if (color) o.setAttribute('color', get('color', 4, Uint8Array, 1, 255)); o.setIndex(g.index); return o;
  };
  const M = new THREE.Matrix4(), batchOf = (mat, shadow) => { const key = mat.uuid + shadow; let b = by.get(key); if (!b) by.set(key, b = { mat, shadow, geos: new Map(), n: 0, verts: 0, idx: 0, mesh: null }); return b; };
  const need = (b, e) => { if (b.geos.has(e.geometry)) return; b.geos.set(e.geometry, null); b.verts += e.geometry.attributes.position.count; b.idx += e.geometry.index.count; };
  const fits = (p, m) => p.model.glb && !p.spec.solo && !m.userData.labels;
  /** Собрать пачки из всего, что стоит в мире. Зовётся один раз на старте; потом вещи добавляются по одной. С rest — отдаёт кадры по ходу и возвращает Promise. */
  B.build = (pairs, more = false, rest = null) => {      // more — место приехало позже: прежние пачки не трогаем
    if (!more) B.clear(); const use = pairs.filter(([p, m]) => fits(p, m)); for (const [, m] of use) for (const e of m.children) { const b = batchOf(e.material, e.castShadow); b.n++; need(b, e); }
    for (const b of by.values()) if (!b.mesh) make(b); if (!rest) { for (const [p, m] of use) B.add(p, m); return; }
    return (async () => { let t = performance.now(); for (const [p, m] of use) { if (performance.now() - t > 5) { await rest(); t = performance.now(); } if (m.parent) B.add(p, m); } })();
  };
  const make = (b) => {
    const e = b.mesh = new THREE.BatchedMesh(b.n + SPARE, b.verts, b.idx, b.mat); e.castShadow = b.shadow; e.receiveShadow = false; e.frustumCulled = false; e.sortObjects = b.mat.transparent; if (b.mat.transparent) e.renderOrder = 7; e.name = 'пачка ' + (b.mat.name || ''); scene.add(e); B.list.push(e);
  };
  B.add = (p, m) => {
    if (mine.has(p) || !fits(p, m) || !by.size) return false; const parts = []; for (const e of m.children) { const b = batchOf(e.material, e.castShadow); if (!b.mesh) { b.n = 1; need(b, e); make(b); } parts.push([e, b]); }
    if (!parts.length) return false; const rec = { m, solo: true, parts: [], p: new THREE.Vector3(NaN), q: new THREE.Quaternion(), s: 0, lod: 0, size: p.size };
    for (const [e, b] of parts) {
      let g = b.geos.get(e.geometry); if (!g) { const f = flat(e.geometry, b.mat.vertexColors), size = Math.max(...p.model.box.h) * 2, put = (f) => { const v = f.attributes.position.count, i = f.index.count; if (b.mesh.unusedVertexCount < v || b.mesh.unusedIndexCount < i) b.mesh.setGeometrySize(b.verts += Math.max(v, b.verts >> 2), b.idx += Math.max(i, b.idx >> 2)); return b.mesh.addGeometry(f); }; g = [put(f)]; for (const l of LOD) { const o = distant(f, size / l.k); g.push(o ? put(o) : g.at(-1)); } b.geos.set(e.geometry, g); }
      if (b.mesh.instanceCount >= b.mesh.maxInstanceCount) b.mesh.setInstanceCount(b.mesh.maxInstanceCount + SPARE); const id = b.mesh.addInstance(g[0]); b.mesh.setVisibleAt(id, false); rec.parts.push({ e, b, id, g });
    }
    mine.set(p, rec); return true;
  };
  B.remove = (p) => { const r = mine.get(p); if (!r) return; for (const { e, b, id } of r.parts) { b.mesh.deleteInstance(id); e.visible = true; } mine.delete(p); };
  /** Раз в кадр, после расстановки: кто лежит — в пачку, кто в руке — сам по себе. */
  B.sync = (eye = null, scale = 1) => {      // scale — точек на метр в метре от камеры; без камеры все сетки полные
    if (B.seen) for (const e of B.list) e.visible = B.seen(e.material);
    for (const r of mine.values()) {
      const { m } = r, solo = m.parent !== scene, shown = !solo && m.visible; if (solo !== r.solo) { r.solo = solo; for (const x of r.parts) x.e.visible = solo; }
      if (shown !== r.shown) { r.shown = shown; for (const x of r.parts) x.b.mesh.setVisibleAt(x.id, shown); }
      if (shown) { let l = 0; if (eye) { const px = r.size * r.s * scale / Math.max(0.05, Math.hypot(m.position.x - eye.x, m.position.y - eye.y, m.position.z - eye.z) - r.size * 0.5); while (l < LOD.length && px < LOD[l].px * (l < r.lod ? 1.12 : 1)) l++; if (!r.s) l = 0; } if (l !== r.lod) { r.lod = l; for (const x of r.parts) x.b.mesh.setGeometryIdAt(x.id, x.g[l]); } }
      if (!shown || r.p.equals(m.position) && r.q.equals(m.quaternion) && r.s === m.scale.x) continue; r.p.copy(m.position); r.q.copy(m.quaternion); r.s = m.scale.x; M.compose(m.position, m.quaternion, m.scale); for (const x of r.parts) x.b.mesh.setMatrixAt(x.id, M);
    }
  };
  B.clear = () => { for (const r of mine.values()) for (const x of r.parts) x.e.visible = true; for (const e of B.list) { e.removeFromParent(); e.dispose(); } B.list.length = 0; by.clear(); mine.clear(); };
  B.size = () => mine.size;
  return B;
}
