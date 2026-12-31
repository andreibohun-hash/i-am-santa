/* kit/sculpt.js — лепка: фигуры сливаются в одну гладкую поверхность (поле расстояний → сетка), как из пластилина.
   Отсюда руки, головы и тела: ни стыков, ни торчащих цилиндров. Считается один раз при загрузке, результат запоминается.
   Фигура: { t: 's' эллипсоид (p, s — радиусы, r) | 'c' капсула (a, b, ra, rb) | 'b' скруглённая коробка (p, s — полуразмеры, r, round),
             on: номер кости, c: [r, g, b] свой цвет, k: мягкость слияния, cut: true — вычесть } */
import { clamp, qEuler, qInv, Q0 } from './math.js';

function compile(prims, k0) {
  return prims.map((o) => {
    const q = o.r ? qInv(qEuler(...o.r)) : null, k = o.k ?? k0, P = o.p ?? [0, 0, 0];
    const loc = (x, y, z, f) => {
      x -= P[0]; y -= P[1]; z -= P[2];
      if (q) { const [a, b, c, w] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x), X = x + w * tx + b * tz - c * ty, Y = y + w * ty + c * tx - a * tz; z = z + w * tz + a * ty - b * tx; x = X; y = Y; }
      return f(x, y, z);
    };
    let d, lo, hi;
    if (o.t === 's') {
      const [a, b, c] = o.s, m = Math.min(a, b, c), M = Math.max(a, b, c);
      d = (x, y, z) => loc(x, y, z, (x, y, z) => { const k0 = Math.hypot(x / a, y / b, z / c), k1 = Math.hypot(x / (a * a), y / (b * b), z / (c * c)); return k1 < 1e-6 ? -m : k0 * (k0 - 1) / k1; });
      lo = P.map((v) => v - M); hi = P.map((v) => v + M);
    } else if (o.t === 'c') {
      const { a, b, ra } = o, rb = o.rb ?? ra, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = u[0] * u[0] + u[1] * u[1] + u[2] * u[2] || 1, M = Math.max(ra, rb);
      d = (x, y, z) => { const t = clamp(((x - a[0]) * u[0] + (y - a[1]) * u[1] + (z - a[2]) * u[2]) / L); return Math.hypot(x - a[0] - u[0] * t, y - a[1] - u[1] * t, z - a[2] - u[2] * t) - ra - (rb - ra) * t; };
      lo = a.map((v, i) => Math.min(v, b[i]) - M); hi = a.map((v, i) => Math.max(v, b[i]) + M);
    } else {
      const s = o.s, rr = o.round ?? Math.min(...s) * 0.5, M = Math.hypot(...s);
      d = (x, y, z) => loc(x, y, z, (x, y, z) => { const a = Math.abs(x) - s[0] + rr, b = Math.abs(y) - s[1] + rr, c = Math.abs(z) - s[2] + rr; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - rr; });
      lo = P.map((v) => v - M); hi = P.map((v) => v + M);
    }
    return { o, d, k, cut: !!o.cut, lo, hi };
  });
}
function field(list) {
  return (x, y, z) => {
    let v = 1e3;
    for (const p of list) {
      const e = p.d(x, y, z);
      if (p.cut) { const h = Math.max(p.k - Math.abs(-e - v), 0) / p.k; v = Math.max(v, -e) + h * h * p.k / 4; }
      else { const h = Math.max(p.k - Math.abs(v - e), 0) / p.k; v = Math.min(v, e) - h * h * p.k / 4; }
    }
    return v;
  };
}
/** Расстояние до слепленной поверхности как функция — нужна, чтобы положить на неё рот или наклейку. */
export const sdf = (prims, k = 0.03) => field(compile(prims, k));

/** cell — размер клетки, м; k — мягкость слияния; soft — на каком расстоянии делят вершину соседние кости. */
export function sculpt(prims, { cell = 0.02, k = 0.03, soft = 0.02, color = [1, 1, 1] } = {}) {
  const list = compile(prims, k), f = field(list), solid = list.filter((p) => !p.cut), pad = cell * 2 + k * 0.3;
  const lo = [0, 1, 2].map((i) => Math.min(...solid.map((p) => p.lo[i])) - pad), hi = [0, 1, 2].map((i) => Math.max(...solid.map((p) => p.hi[i])) + pad);
  const N = lo.map((v, i) => Math.ceil((hi[i] - v) / cell / 4) * 4 + 1), [nx, ny, nz] = N, D = new Float32Array(nx * ny * nz), id = (x, y, z) => x + nx * (y + ny * z);
  const B = 4, reach = cell * B * 0.87 + k * 0.25;      // далёкие от поверхности блоки не считаем поточечно
  for (let bz = 0; bz < nz; bz += B) for (let by = 0; by < ny; by += B) for (let bx = 0; bx < nx; bx += B) {
    const m = f(lo[0] + (bx + 1.5) * cell, lo[1] + (by + 1.5) * cell, lo[2] + (bz + 1.5) * cell), far = Math.abs(m) > reach * 1.25;
    for (let z = bz; z < Math.min(nz, bz + B); z++) for (let y = by; y < Math.min(ny, by + B); y++) for (let x = bx; x < Math.min(nx, bx + B); x++) D[id(x, y, z)] = far ? m : f(lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell);
  }
  const at = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], col = [], idx = [], si = [], sw = [], e = cell * 0.35;
  const grad = (x, y, z) => { const g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = Math.hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l]; };
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let mask = 0; const v = [];
    for (let i = 0; i < 8; i++) { const d = D[id(x + (i & 1), y + (i >> 1 & 1), z + (i >> 2))]; v.push(d); if (d < 0) mask |= 1 << i; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) { const j = i | b; if (j === i || (v[i] < 0) === (v[j] < 0)) continue; const t = v[i] / (v[i] - v[j]); sx += (i & 1) + (b === 1 ? t : 0); sy += (i >> 1 & 1) + (b === 2 ? t : 0); sz += (i >> 2) + (b === 4 ? t : 0); n++; }
    let p = [lo[0] + (x + sx / n) * cell, lo[1] + (y + sy / n) * cell, lo[2] + (z + sz / n) * cell], g = grad(...p);
    const d = clamp(f(...p), -cell * 0.5, cell * 0.5); p = p.map((c, i) => c - g[i] * d); g = grad(...p);
    at[id(x, y, z)] = pos.length / 3; pos.push(...p); nor.push(...g);
    // чья это вершина: кости и цвета ближайших фигур
    const near = solid.map((q) => ({ q, d: q.d(...p) })), dm = Math.min(...near.map((a) => a.d)), W = new Map(), C = [0, 0, 0]; let cs = 0;
    for (const a of near) { const w = Math.exp(-(a.d - dm) / soft), b = a.q.o.on ?? 0; if (w > 0.02) W.set(b, Math.max(W.get(b) ?? 0, w)); const cw = Math.exp(-(a.d - dm) / (soft * 0.6)), c = a.q.o.c ?? color; cs += cw; for (let i = 0; i < 3; i++) C[i] += c[i] * cw; }
    col.push(C[0] / cs, C[1] / cs, C[2] / cs, 1);
    const top = [...W].sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((a, b) => a + b[1], 0); while (top.length < 4) top.push([0, 0]);
    si.push(...top.map((a) => a[0])); sw.push(...top.map((a) => a[1] / s));
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const o = D[id(x, y, z)] < 0;
    if (o !== D[id(x + 1, y, z)] < 0) quad(at[id(x, y - 1, z - 1)], at[id(x, y, z - 1)], at[id(x, y, z)], at[id(x, y - 1, z)], !o);
    if (o !== D[id(x, y + 1, z)] < 0) quad(at[id(x - 1, y, z - 1)], at[id(x - 1, y, z)], at[id(x, y, z)], at[id(x, y, z - 1)], !o);
    if (o !== D[id(x, y, z + 1)] < 0) quad(at[id(x - 1, y - 1, z)], at[id(x, y - 1, z)], at[id(x, y, z)], at[id(x - 1, y, z)], !o);
  }
  return { pos, nor, col, glow: new Array(pos.length / 3).fill(0), idx, si, sw };
}
export { Q0 };
