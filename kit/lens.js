/* kit/lens.js — кадр как чистая математика. Видоискатель, снимок и оценка фото считаются по одному и тому же объекту,
   поэтому разойтись не могут. Без three.js: оценку можно гонять в sim.mjs.
   Кадр: { pos, yaw, pitch (радианы), fov (вертикальный, градусы, всего вида), aspect (всего вида), crop: { x, y, w, h } в долях вида }.
   Координаты в кадре: x, y от 0 до 1, начало — левый верхний угол вырезанного кадра. */
import { DEG, dirOf, sub, dot, cross, add, mul, qRot, norm, dist } from './math.js';

export function makeLens({ pos, yaw = 0, pitch = 0, at, fov = 55, aspect = 1, crop = null }) {
  if (at) { const d = norm(sub(at, pos)); yaw = Math.atan2(-d[0], -d[2]); pitch = Math.asin(d[1]); }
  return { pos: [...pos], yaw, pitch, fov, aspect, crop: crop ? { ...crop } : { x: 0, y: 0, w: 1, h: 1 } };
}
/** Точка мира → место в кадре: { x, y, depth, in }. */
export function project(L, p) {
  const f = dirOf(L.yaw, L.pitch), r = [Math.cos(L.yaw), 0, -Math.sin(L.yaw)], u = cross(r, f), v = sub(p, L.pos), z = dot(v, f), th = Math.tan(L.fov * DEG / 2), k = Math.max(z, 1e-4);
  const x = ((dot(v, r) / (k * th * L.aspect) + 1) / 2 - L.crop.x) / L.crop.w, y = ((1 - dot(v, u) / (k * th)) / 2 - L.crop.y) / L.crop.h;
  return { x, y, depth: z, in: z > 0.02 && x >= 0 && x <= 1 && y >= 0 && y <= 1 };
}
/** Направление через место кадра (x, y от 0 до 1) — обратное к project. */
export function rayAt(L, x, y) {
  const f = dirOf(L.yaw, L.pitch), r = [Math.cos(L.yaw), 0, -Math.sin(L.yaw)], u = cross(r, f), th = Math.tan(L.fov * DEG / 2);
  const X = (L.crop.x + x * L.crop.w) * 2 - 1, Y = 1 - (L.crop.y + y * L.crop.h) * 2;
  return norm(add(f, add(mul(r, X * th * L.aspect), mul(u, Y * th))));
}
/** Коробка { c, h, q } в кадре: rect — её рамка, in — какая доля рамки попала в кадр, area — какую долю кадра она занимает. */
export function boxInLens(L, b) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, front = 0;
  for (let i = 0; i < 8; i++) {
    const p = project(L, add(b.c, qRot(b.q, [i & 1 ? b.h[0] : -b.h[0], i & 2 ? b.h[1] : -b.h[1], i & 4 ? b.h[2] : -b.h[2]])));
    if (p.depth <= 0.02) continue; front++;
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
  }
  if (!front) return { in: 0, area: 0, rect: null, x: 0, y: 0, dist: dist(L.pos, b.c) };
  const w = Math.max(0, Math.min(1, x1) - Math.max(0, x0)), h = Math.max(0, Math.min(1, y1) - Math.max(0, y0)), full = Math.max(1e-9, (x1 - x0) * (y1 - y0));
  return { in: w * h / full, area: w * h, rect: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, x: (x0 + x1) / 2, y: (y0 + y1) / 2, dist: dist(L.pos, b.c) };
}
