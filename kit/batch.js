/* kit/batch.js — вещи из моделей рисуются пачками: один вызов на материал, а не на вещь. В закусочной их четыре сотни.
   Вещь выходит из пачки сама, когда её взяли в руку, надели или спрятали, и возвращается, когда снова лежит. Не пачкать — spec.solo: true. */
import { THREE } from './three.js';

const SPARE = 24;      // мест про запас: монеты из копилки, новые заказы
export function createBatches({ scene }) {
  const B = { list: [] }, by = new Map(), mine = new Map();
  const flat = (g, color) => {      // у всех сеток пачки одинаковый набор буферов: позиция, нормаль, развёртка, цвет
    const o = new THREE.BufferGeometry(), n = g.attributes.position.count, get = (name, k, T, fill, norm) => { const a = g.attributes[name], out = new T(n * k); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const v = a && j < a.itemSize ? a.getComponent(i, j) : fill; out[i * k + j] = norm ? Math.round(v * norm) : v; } return new THREE.BufferAttribute(out, k, !!norm); };
    o.setAttribute('position', get('position', 3, Float32Array, 0)); o.setAttribute('normal', get('normal', 4, Int8Array, 0, 127)); o.setAttribute('uv', get('uv', 2, Float32Array, 0)); if (color) o.setAttribute('color', get('color', 4, Uint8Array, 1, 255)); o.setIndex(g.index); return o;
  };
  const M = new THREE.Matrix4(), batchOf = (mat, shadow) => { const key = mat.uuid + shadow; let b = by.get(key); if (!b) by.set(key, b = { mat, shadow, geos: new Map(), n: 0, verts: 0, idx: 0, mesh: null }); return b; };
  const need = (b, e) => { if (b.geos.has(e.geometry)) return; b.geos.set(e.geometry, -1); b.verts += e.geometry.attributes.position.count; b.idx += e.geometry.index.count; };
  const fits = (p, m) => p.model.glb && !p.fixed && !p.spec.solo && !m.userData.labels;
  /** Собрать пачки из всего, что стоит в мире. Зовётся один раз на старте; потом вещи добавляются по одной. */
  B.build = (pairs, more = false) => {      // more — место приехало позже: прежние пачки не трогаем
    if (!more) B.clear(); const use = pairs.filter(([p, m]) => fits(p, m)); for (const [, m] of use) for (const e of m.children) { const b = batchOf(e.material, e.castShadow); b.n++; need(b, e); }
    for (const [k, b] of by) if (!b.mesh && b.n < 2) by.delete(k); for (const b of by.values()) if (!b.mesh) make(b); for (const [p, m] of use) B.add(p, m);
  };
  const make = (b) => {
    const e = b.mesh = new THREE.BatchedMesh(b.n + SPARE, b.verts, b.idx, b.mat); e.castShadow = b.shadow; e.receiveShadow = false; e.frustumCulled = false; e.sortObjects = b.mat.transparent; if (b.mat.transparent) e.renderOrder = 7; e.name = 'пачка ' + (b.mat.name || ''); scene.add(e); B.list.push(e);
  };
  B.add = (p, m) => {
    if (mine.has(p) || !fits(p, m) || !by.size) return false; const parts = []; for (const e of m.children) { const b = batchOf(e.material, e.castShadow); if (!b.mesh) { b.n = 1; need(b, e); make(b); } parts.push([e, b]); }
    if (!parts.length) return false; const rec = { m, solo: true, parts: [], p: new THREE.Vector3(NaN), q: new THREE.Quaternion(), s: 0 };
    for (const [e, b] of parts) {
      let g = b.geos.get(e.geometry); if (g === undefined || g < 0) { const f = flat(e.geometry, b.mat.vertexColors), v = f.attributes.position.count, i = f.index.count; if (b.mesh.unusedVertexCount < v || b.mesh.unusedIndexCount < i) b.mesh.setGeometrySize(b.verts += v, b.idx += i); g = b.mesh.addGeometry(f); b.geos.set(e.geometry, g); }
      if (b.mesh.instanceCount >= b.mesh.maxInstanceCount) b.mesh.setInstanceCount(b.mesh.maxInstanceCount + SPARE); const id = b.mesh.addInstance(g); b.mesh.setVisibleAt(id, false); rec.parts.push({ e, b, id });
    }
    mine.set(p, rec); return true;
  };
  B.remove = (p) => { const r = mine.get(p); if (!r) return; for (const { e, b, id } of r.parts) { b.mesh.deleteInstance(id); e.visible = true; } mine.delete(p); };
  /** Раз в кадр, после расстановки: кто лежит — в пачку, кто в руке — сам по себе. */
  B.sync = () => {
    if (B.seen) for (const e of B.list) e.visible = B.seen(e.material);
    for (const r of mine.values()) {
      const { m } = r, solo = m.parent !== scene, shown = !solo && m.visible; if (solo !== r.solo) { r.solo = solo; for (const x of r.parts) x.e.visible = solo; }
      if (shown !== r.shown) { r.shown = shown; for (const x of r.parts) x.b.mesh.setVisibleAt(x.id, shown); }
      if (!shown || r.p.equals(m.position) && r.q.equals(m.quaternion) && r.s === m.scale.x) continue; r.p.copy(m.position); r.q.copy(m.quaternion); r.s = m.scale.x; M.compose(m.position, m.quaternion, m.scale); for (const x of r.parts) x.b.mesh.setMatrixAt(x.id, M);
    }
  };
  B.clear = () => { for (const r of mine.values()) for (const x of r.parts) x.e.visible = true; for (const e of B.list) { e.removeFromParent(); e.dispose(); } B.list.length = 0; by.clear(); mine.clear(); };
  B.size = () => mine.size;
  return B;
}
