/* kit/rig.js — фигура на костях одной сеткой, то есть одним вызовом отрисовки: лепные куски (sculpt.js) и жёсткие детали (shapes.js) сливаются вместе.
   bones:  [{ n: имя, up: имя родителя, p: [x, y, z] от родителя }] — в исходной позе кости не повёрнуты
   pieces: { sculpt: фигуры, cell, k, soft, c } — у фигуры on: имя кости · { parts: таблица ART, b: имя кости } — координаты от этой кости */
import { THREE } from './three.js';
import { sculpt } from './sculpt.js';
import { build, rgb } from './shapes.js';
import { toGeometry } from './view.js';
import { add } from './math.js';

const cache = new Map();
export function createRig({ bones, pieces, pal, mat, key }) {
  const at = new Map(), idx = new Map(); bones.forEach((b, i) => { idx.set(b.n, i); at.set(b.n, b.up ? add(at.get(b.up), b.p) : b.p); });
  key ??= JSON.stringify([bones, pieces]);
  let geo = cache.get(key);
  if (!geo) {
    const out = { pos: [], nor: [], col: [], glow: [], idx: [], si: [], sw: [] };
    const put = (M, si, sw) => { const base = out.pos.length / 3; for (const k of ['pos', 'nor', 'col', 'glow']) for (const v of M[k]) out[k].push(v); for (const v of si) out.si.push(v); for (const v of sw) out.sw.push(v); for (const i of M.idx) out.idx.push(i + base); };
    for (const p of pieces) if (p) {
      if (p.sculpt) { const M = sculpt(p.sculpt.map((s) => ({ ...s, on: idx.get(s.on) ?? 0, c: s.c && rgb(s.c, pal) })), { cell: p.cell, k: p.k, soft: p.soft, color: rgb(p.c, pal) }); put(M, M.si, M.sw); }
      else { const M = build(p.parts, { pal, shade: 0 }).body, o = at.get(p.b), n = M.pos.length / 3, si = [], sw = []; for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) M.pos[i * 3 + j] += o[j]; si.push(idx.get(p.b), 0, 0, 0); sw.push(1, 0, 0, 0); } put(M, si, sw); }
    }
    geo = toGeometry(out); cache.set(key, geo);
  }
  const B = {}, list = bones.map((b) => { const o = new THREE.Bone(); o.name = b.n; o.position.set(...b.p); B[b.n] = o; if (b.up) B[b.up].add(o); return o; });
  const mesh = new THREE.SkinnedMesh(geo, mat); mesh.add(list[0]); list[0].updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(list)); mesh.boundingSphere = geo.boundingSphere.clone(); mesh.boundingSphere.radius *= 1.5;
  return { mesh, bones: B, at, tris: geo.index.count / 3 };
}
