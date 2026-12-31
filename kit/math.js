/* kit/math.js — векторы [x,y,z] и кватернионы [x,y,z,w] на массивах. Без three.js: этим же пользуется sim.mjs.
   Углы в таблицах — градусы. Порядок Эйлера XYZ, как у three.js. */
export const DEG = Math.PI / 180;
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
/** Доля пути за dt при постоянной времени tau: одинаково при любом fps. */
export const ease = (dt, tau) => 1 - Math.exp(-dt / tau);
/** Кратчайшая разница углов в радианах. */
export const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);      // расстояние по полу
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

export const Q0 = [0, 0, 0, 1];
export function qEuler(x = 0, y = 0, z = 0) {      // градусы
  const c1 = Math.cos(x * DEG / 2), c2 = Math.cos(y * DEG / 2), c3 = Math.cos(z * DEG / 2);
  const s1 = Math.sin(x * DEG / 2), s2 = Math.sin(y * DEG / 2), s3 = Math.sin(z * DEG / 2);
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
}
export const qAxis = (axis, rad) => { const s = Math.sin(rad / 2), a = norm(axis); return [a[0] * s, a[1] * s, a[2] * s, Math.cos(rad / 2)]; };
export const qMul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qInv = (q) => [-q[0], -q[1], -q[2], q[3]];
export function qRot(q, v) {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
}
export function qSlerp(a, b, k) {      // нормированная линейная — на малых углах неотличима
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, r = a.map((v, i) => lerp(v, b[i] * s, k)), l = Math.hypot(...r) || 1;
  return r.map((v) => v / l);
}
/** Поворот из направления: ось -z смотрит вдоль dir (как у камеры). */
export const dirOf = (yaw, pitch = 0) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
export const yawTo = (from, to) => Math.atan2(to[0] - from[0], to[2] - from[2]);      // куда повернуть модель лицом (+z) к точке

/** Пружина с затуханием для живых движений: s = { x, v }. k — жёсткость, d — 1 без перелёта, меньше — с перелётом. */
export function spring(s, to, dt, k = 180, d = 0.6) {
  const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n, c = 2 * d * Math.sqrt(k);
  for (let i = 0; i < n; i++) { s.v += (k * (to - s.x) - c * s.v) * h; s.x += s.v * h; }
  return s.x;
}

/** Самое близкое место коробки к лучу: сколько до него по лучу, как далеко в сторону. box — { c: центр, h: полуразмеры, q: поворот }. */
export function rayBox(o, d, box) {
  const qi = qInv(box.q), lo = qRot(qi, sub(o, box.c)), ld = qRot(qi, d), h = box.h;
  let a = -Infinity, b = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ld[i]) < 1e-9) { if (Math.abs(lo[i]) > h[i]) { a = Infinity; break; } continue; }
    const t1 = (-h[i] - lo[i]) / ld[i], t2 = (h[i] - lo[i]) / ld[i];
    a = Math.max(a, Math.min(t1, t2)); b = Math.min(b, Math.max(t1, t2));
  }
  if (a <= b && b >= 0 && a !== Infinity) { const t = Math.max(0, a); return { hit: true, t, off: 0, p: mad(o, d, t) }; }
  let t = Math.max(0, -dot(lo, ld)), p = null;
  for (let i = 0; i < 4; i++) {      // попеременно: точка луча → ближайшая точка коробки → снова на луч
    const x = mad(lo, ld, t);
    p = [clamp(x[0], -h[0], h[0]), clamp(x[1], -h[1], h[1]), clamp(x[2], -h[2], h[2])];
    t = Math.max(0, dot(sub(p, lo), ld));
  }
  return { hit: false, t, off: dist(mad(lo, ld, t), p), p: add(box.c, qRot(box.q, p)) };
}
