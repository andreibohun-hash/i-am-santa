/* kit/skeleton.js — скелет Mixamo на числах, без three.js: любая модель с костями mixamorig играет любой клип из набора и любую позу кита.
   Поза — 22 мировых поворота от Т-позы (плоский массив x, y, z, w) и сдвиг таза. Т-поза: руки вдоль ±x, лицо к +z.
   Модель может стоять в А-позе и смотреть куда угодно: createRest поворачивает её лицом к +z и доворачивает руки и ноги. */
import { clamp } from './math.js';
import { mInv } from './glb.js';

export const BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];
export const B = Object.fromEntries(BONES.map((b, i) => [b, i])), N = BONES.length;
export const UP = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20];      // родитель каждой из 22
const LIMB = [[7, 8], [8, 9], [11, 12], [12, 13], [14, 15], [15, 16], [18, 19], [19, 20]], TDIR = { 7: [1, 0, 0], 8: [1, 0, 0], 11: [-1, 0, 0], 12: [-1, 0, 0], 14: [0, -1, 0], 15: [0, -1, 0], 18: [0, -1, 0], 19: [0, -1, 0] };

// ---------- кватернионы в плоских массивах ----------
export function qm(o, i, a, j, b, k) { const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3], bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3]; o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz; }
export function qs(o, i, a, j, b, k, t) { const s = a[j] * b[k] + a[j + 1] * b[k + 1] + a[j + 2] * b[k + 2] + a[j + 3] * b[k + 3] < 0 ? -t : t, u = 1 - t, x = a[j] * u + b[k] * s, y = a[j + 1] * u + b[k + 1] * s, z = a[j + 2] * u + b[k + 2] * s, w = a[j + 3] * u + b[k + 3] * s, l = 1 / (Math.hypot(x, y, z, w) || 1); o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; o[i + 3] = w * l; }
export function qv(o, i, q, j, x, y, z) { const a = q[j], b = q[j + 1], c = q[j + 2], w = q[j + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); o[i] = x + w * tx + b * tz - c * ty; o[i + 1] = y + w * ty + c * tx - a * tz; o[i + 2] = z + w * tz + a * ty - b * tx; }
export function qFrom(a, b) { const m = Math.hypot(...a) || 1, n = Math.hypot(...b) || 1, u = a.map((v) => v / m), w = b.map((v) => v / n), d = u[0] * w[0] + u[1] * w[1] + u[2] * w[2]; if (d < -0.99999) return [0, 0, 1, 0]; const q = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0], 1 + d], l = Math.hypot(...q); return q.map((v) => v / l); }
/** Поворот, который ставит пару перпендикулярных осей (a, b) в (c, d). */
export function qBasis(a, b, c, d) { const X = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], n1 = X(a, b), n2 = X(c, d), m = []; for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) m.push(c[r] * a[k] + d[r] * b[k] + n2[r] * n1[k]); return qMat(m); }
/** Матрица 3×3 по строкам → кватернион. */
export function qMat(m) { const [a, b, c, d, e, f, g, h, i] = m, t = a + e + i; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(h - f) / s, (c - g) / s, (d - b) / s, s / 4]; } else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; q = [s / 4, (b + d) / s, (c + g) / s, (h - f) / s]; } else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; q = [(b + d) / s, s / 4, (f + h) / s, (c - g) / s]; } else { const s = Math.sqrt(1 + i - a - e) * 2; q = [(c + g) / s, (f + h) / s, s / 4, (d - b) / s]; } const l = Math.hypot(...q); return q.map((v) => v / l); }
export const pose = () => { const d = new Float32Array(N * 4); for (let i = 3; i < d.length; i += 4) d[i] = 1; return d; };

/** Набор клипов: tools/anims/pack.py. */
export class Clips {
  constructor(meta, buf) { this.meta = meta; this.q = new Int16Array(buf.buffer ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : buf); this.names = Object.keys(meta.clips); }
  has(n) { return n in this.meta.clips; }
  dur(n) { return this.meta.clips[n].dur; }
  /** Поза клипа в секунду t → out (повороты) и off (сдвиг таза в росте исходного скелета). Зацикленный — без продвижения вперёд. */
  sample(name, t, out, off, loop) {
    const c = this.meta.clips[name], fps = this.meta.fps, dur = (c.n - 1) / fps, u = loop ? ((t % dur) + dur) % dur : clamp(t, 0, dur - 1e-4), f = u * fps, i = Math.floor(f), k = f - i, base = c.off / 2, a = base + i * N * 4, b = base + Math.min(i + 1, c.n - 1) * N * 4, q = this.q;
    for (let j = 0; j < N * 4; j += 4) qs(out, j, q, a + j, q, b + j, k); const o = base + c.n * N * 4 + i * 3, p = base + c.n * N * 4 + Math.min(i + 1, c.n - 1) * 3; for (let j = 0; j < 3; j++) off[j] = (q[o + j] + (q[p + j] - q[o + j]) * k) / 8000;
    if (loop) for (const j of [0, 1, 2]) off[j] -= c.move[j] * u / dur; return out;
  }
}

/** Скелет модели из GLB: кости лицом к +z, метры при росте height. verts — положения вершин сетки (для роста и пола). */
export function createRest(glb, { height = 1.7, skin = 0 } = {}) {
  const s = glb.skins[skin]; if (!s) throw new Error(glb.name + ': в модели нет костей — прогони через риг Tripo (Гуманоид, Mixamo)');
  const names = s.joints.map((j) => glb.nodes[j].name.replace(/^mixamorig\d*[:_]?/, '')), n = names.length, ix = Object.fromEntries(names.map((b, i) => [b, i])), miss = BONES.filter((b) => ix[b] === undefined && !/Toe/.test(b)); if (miss.length) throw new Error(`${glb.name}: нет костей ${miss.join(', ')}`);
  const raw = s.joints.map((_, i) => { const m = mInv(Array.from(s.inv.subarray(i * 16, i * 16 + 16))); return [m[12], m[13], m[14]]; }), L = raw[ix.LeftUpLeg], R = raw[ix.RightUpLeg]; let x = [L[0] - R[0], 0, L[2] - R[2]]; { const l = Math.hypot(...x); x = x.map((v) => v / l); }
  const rot = [x[0], 0, x[2], 0, 1, 0, -x[2], 0, x[0]], turn = (v) => [rot[0] * v[0] + rot[2] * v[2], v[1], rot[6] * v[0] + rot[8] * v[2]];      // строки — новые оси в старых
  let lo = 1e9, hi = -1e9; for (const nd of glb.nodes) if (nd.mesh !== null && nd.skin !== null) for (const p of glb.mesh(nd.mesh).prims) { const a = glb.floats(p.at.POSITION); for (let i = 1; i < a.length; i += 3) { if (a[i] < lo) lo = a[i]; if (a[i] > hi) hi = a[i]; } }
  const k = height / (hi - lo), P0 = raw.map((v) => { const t = turn(v); return [t[0] * k, (t[1] - lo) * k, t[2] * k]; }), mid = (P0[ix.LeftUpLeg][0] + P0[ix.RightUpLeg][0]) / 2; const off0 = [-mid, 0, -P0[ix.Hips][2]]; for (const p of P0) { p[0] += off0[0]; p[2] += off0[2]; }
  const nodeIx = new Map(s.joints.map((j, i) => [j, i])), up = s.joints.map((j) => { let u = glb.nodes[j].up; while (u >= 0 && !nodeIx.has(u)) u = glb.nodes[u].up; return u < 0 ? -1 : nodeIx.get(u); }), map = names.map((b) => B[b] ?? -1), at = (b) => P0[ix[b]];
  const al = names.map(() => null); for (const [b, c] of LIMB) { const p = at(BONES[b]), q = at(BONES[c]); al[ix[BONES[b]]] = qFrom([q[0] - p[0], q[1] - p[1], q[2] - p[2]], TDIR[b]); }
  const order = [], seen = new Set(), visit = (i) => { if (seen.has(i)) return; if (up[i] >= 0) visit(up[i]); seen.add(i); order.push(i); }; names.forEach((_, i) => visit(i));
  const fing = new Float32Array(n), idx = new Uint8Array(n); for (const i of order) { const b = names[i]; al[i] ??= /Hand/.test(b) && up[i] >= 0 ? al[up[i]] : [0, 0, 0, 1]; const m = /(Left|Right)Hand(Index|Middle|Ring|Pinky|Thumb)([1-4])/.exec(b); if (m) fing[i] = (m[1] === 'Left' ? 1 : -1) * (m[2] === 'Thumb' ? 9 : +m[3]); if (m?.[2] === 'Index') idx[i] = 1; }
  const A = new Float32Array(n * 4); al.forEach((q, i) => A.set(q, i * 4)); const ln = (a, b) => Math.hypot(...[0, 1, 2].map((q) => at(a)[q] - at(b)[q]));
  // место вещи в ладони: середина кисти, со стороны ладони
  return { names, n, ix, up, map, order, A, P0, rot, k, lo, off0, fing, idx, height, hip: at('Hips')[1], ankle: at('LeftFoot')[1], arm: [ln('LeftArm', 'LeftForeArm'), ln('LeftForeArm', 'LeftHand')], leg: [ln('LeftUpLeg', 'LeftLeg'), ln('LeftLeg', 'LeftFoot')], b: BONES.map((q) => ix[q] ?? -1),
    /** Точка сетки → оси скелета. */ point: (v) => { const t = turn(v); return [t[0] * k + off0[0], (t[1] - lo) * k, t[2] * k + off0[2]]; }, turn };
}

/** Прямая задача: повороты 22 костей → S (поворот каждой кости модели от её привязки) и P (место сустава). hip — сдвиг таза в метрах, curl — сгиб пальцев [левая, правая]. */
export class Solver {
  constructor(rest) { this.r = rest; this.S = new Float32Array(rest.n * 4); this.P = new Float32Array(rest.n * 3); this.t = new Float32Array(8); this.curl = [0.5, 0.5]; this.point = [0, 0]; }
  solve(d, hip) {
    const { order, up, map, A, P0, fing, idx, n } = this.r, { S, P, t } = this; void n;
    for (const i of order) {
      const p = up[i], m = map[i];
      if (m >= 0) qm(S, i * 4, d, m * 4, A, i * 4); else if (p >= 0) { const f = fing[i]; if (f) { const sd = f > 0 ? 0 : 1, a = Math.abs(f) === 9 ? 0.22 : this.curl[sd] * (Math.abs(f) === 1 ? 1 : 1.25) * (idx[i] ? 1 - this.point[sd] * 0.95 : 1), s = Math.sin(a / 2), th = Math.abs(f) === 9; t[4] = 0; t[5] = th ? Math.sign(f) * -s : 0; t[6] = th ? 0 : Math.sign(f) * -s; t[7] = Math.cos(a / 2); // сгиб вокруг z в Т-позе: пальцы вниз, к ладони
        // поворот родителя без доворота А-позы, затем сгиб, затем доворот
        t[0] = -A[p * 4]; t[1] = -A[p * 4 + 1]; t[2] = -A[p * 4 + 2]; t[3] = A[p * 4 + 3]; const q = this.u ??= new Float32Array(4); qm(q, 0, S, p * 4, t, 0); qm(q, 0, Float32Array.from(q), 0, t, 4); qm(S, i * 4, q, 0, A, i * 4); } else S.copyWithin(i * 4, p * 4, p * 4 + 4); } else S.set([0, 0, 0, 1], i * 4);
      if (p >= 0 && m !== 0) { qv(P, i * 3, S, p * 4, P0[i][0] - P0[p][0], P0[i][1] - P0[p][1], P0[i][2] - P0[p][2]); P[i * 3] += P[p * 3]; P[i * 3 + 1] += P[p * 3 + 1]; P[i * 3 + 2] += P[p * 3 + 2]; } else { P[i * 3] = P0[i][0] + hip[0]; P[i * 3 + 1] = P0[i][1] + hip[1]; P[i * 3 + 2] = P0[i][2] + hip[2]; }
    }
  }
  at(b) { const i = this.r.b[typeof b === 'number' ? b : B[b]] * 3; return [this.P[i], this.P[i + 1], this.P[i + 2]]; }
  /** Матрицы 4×4 для видеокарты: v → S·(v − P0) + P. */
  write(out) {
    const { S, P } = this, { P0, n } = this.r;
    for (let i = 0; i < n; i++) { const x = S[i * 4], y = S[i * 4 + 1], z = S[i * 4 + 2], w = S[i * 4 + 3], p = P0[i], o = i * 16, a = 1 - 2 * (y * y + z * z), b = 2 * (x * y - z * w), c = 2 * (x * z + y * w), d = 2 * (x * y + z * w), e = 1 - 2 * (x * x + z * z), f = 2 * (y * z - x * w), g = 2 * (x * z - y * w), h = 2 * (y * z + x * w), l = 1 - 2 * (x * x + y * y);
      out[o] = a; out[o + 1] = d; out[o + 2] = g; out[o + 3] = 0; out[o + 4] = b; out[o + 5] = e; out[o + 6] = h; out[o + 7] = 0; out[o + 8] = c; out[o + 9] = f; out[o + 10] = l; out[o + 11] = 0; out[o + 12] = P[i * 3] - (a * p[0] + b * p[1] + c * p[2]); out[o + 13] = P[i * 3 + 1] - (d * p[0] + e * p[1] + f * p[2]); out[o + 14] = P[i * 3 + 2] - (g * p[0] + h * p[1] + l * p[2]); out[o + 15] = 1; }
  }
}

/** Рука или нога тянется концом в точку to (в осях модели). d — поза, её правим; sol — решённая до этого поза; k — сила 0…1; hint — куда смотрит локоть или колено. */
export function reach(d, sol, side, kind, to, k, hint) {
  if (k <= 0.001) return; const arm = kind === 'arm', left = side === 'L', b = arm ? (left ? 7 : 11) : (left ? 14 : 18), [l1, l2] = arm ? sol.r.arm : sol.r.leg, a = sol.at(b); let v = [to[0] - a[0], to[1] - a[1], to[2] - a[2]], L = Math.hypot(...v) || 1e-4; const u = v.map((x) => x / L); L = clamp(L, Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.995);
  let h = hint ?? (arm ? [left ? 0.5 : -0.5, -1, -0.45] : [0, 0, 1]); const q = h[0] * u[0] + h[1] * u[1] + h[2] * u[2]; h = h.map((x, i) => x - u[i] * q); const hl = Math.hypot(...h) || 1; h = h.map((x) => x / hl);      // локоть уходит в сторону h
  const c = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), s = Math.sqrt(1 - c * c), e = u.map((x, i) => x * c + h[i] * s), el = a.map((x, i) => x + e[i] * l1), w = a.map((x, i) => x + u[i] * L), f = w.map((x, i) => (x - el[i]) / l2), n0 = arm ? [left ? 1 : -1, 0, 0] : [0, -1, 0], g0 = arm ? [0, 0, 1] : [0, 0, -1];
  // сгиб: предплечье уходит от плеча в сторону −h
  const bend = (dir) => { const g = h.map((x) => -x), p = g[0] * dir[0] + g[1] * dir[1] + g[2] * dir[2], r = g.map((x, i) => x - dir[i] * p), m = Math.hypot(...r) || 1; return r.map((x) => x / m); };
  const nrm = (x) => { const m = Math.hypot(...x) || 1; return x.map((y) => y / m); }, q1 = qBasis(n0, g0, nrm(e), bend(nrm(e))), q2 = qBasis(n0, g0, nrm(f), bend(nrm(f))); qs(d, b * 4, d, b * 4, q1, 0, k); qs(d, (b + 1) * 4, d, (b + 1) * 4, q2, 0, k); if (arm) qs(d, (b + 2) * 4, d, (b + 2) * 4, q2, 0, k * 0.8);
}
