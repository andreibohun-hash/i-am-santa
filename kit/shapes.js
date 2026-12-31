/* kit/shapes.js — модели таблицами из примитивов (идиома ART): строка → деталь. Без three.js, поэтому физика и sim.mjs
   берут размеры из тех же таблиц, что и картинка.
   Деталь: { g, c, p, s, r, m, glow, a }
     g     's' шар (s — радиусы) · 'b' коробка со скруглением (s — размеры) · 'c' цилиндр (s: [радиус, высота, радиус]) ·
           'k' конус (как цилиндр) · 'p' капсула (как цилиндр, высота полная) · 'o' кольцо (s: [радиус, радиус, толщина], лежит в плоскости XY) ·
           'u' сосуд с дном, открыт сверху (как цилиндр, wall — толщина стенки) · 'l' тело вращения (pts: [[радиус, высота], …] снизу вверх, s — масштаб)
           'w' клин-скат (s — размеры, поднимается к -z) · 'f' пол (s: [ширина, 0, длина], tile — клетка, c2 — второй цвет, planks — доски)
     c     цвет '#rrggbb' или имя из палитры темы
     p     центр детали; начало модели — точка опоры (низ по центру), y вверх, лицо к +z
     r     поворот в градусах · m: 1 — добавить зеркальную копию по x
     top   у 'c' и 'u': во сколько раз верх шире низа · round — радиус скругления коробки, м
     glow  0–1: светится сам · a — прозрачность 0–1 (стекло, 1 вызов отрисовки сверху)
     parts вложенная группа: { p, r, k: масштаб, parts: [...] } */
import { qEuler, qMul, qRot, mul, clamp, norm, Q0 } from './math.js';

const HEX = new Map();
/** '#rrggbb' → линейные [r, g, b]: three.js ждёт цвета вершин в линейном пространстве. */
export function rgb(c, pal = null) {
  if (Array.isArray(c)) return c;
  c = pal?.[c] ?? c ?? '#ffffff';
  let v = HEX.get(c);
  if (!v) {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
    if (!m) throw new Error('Цвет: жду #rrggbb или имя из theme.palette, а пришло ' + c);
    const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join('') : m[1];
    v = [0, 2, 4].map((i) => { const x = parseInt(h.slice(i, i + 2), 16) / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    HEX.set(c, v);
  }
  return v;
}

export const createMesh = () => ({ pos: [], nor: [], col: [], glow: [], idx: [] });

// ---------- примитивы: пишут вершины через put(точка, нормаль) → номер ----------
/** Коробка с фаской: на гранях нормаль ровная, на фаске плавно переходит — читается как литой пластик. */
export function roundBox(out, put, [w, h, d], r, n = 1, cell = Infinity) {
  const H = [w / 2, h / 2, d / 2], I = H.map((v) => Math.max(0, v - r));
  const line = (a) => {      // координаты вдоль ребра: фаска, грань (дробится по cell), фаска
    const L = [];
    for (let k = 0; k < n; k++) L.push(-I[a] - r * Math.tan(Math.PI / 4 * (1 - k / n)));
    const parts = Math.max(1, Math.min(40, Math.round(2 * I[a] / cell)));
    for (let k = 0; k <= parts; k++) L.push(-I[a] + 2 * I[a] * k / parts);
    for (let k = n - 1; k >= 0; k--) L.push(I[a] + r * Math.tan(Math.PI / 4 * (1 - k / n)));
    return L;
  };
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3, U = line(u), V = line(v), ids = [];
    for (const y of V) for (const x of U) {
      const p = [0, 0, 0]; p[ax] = s * (I[ax] + r); p[u] = x; p[v] = y;
      const q = p.map((c, i) => clamp(c, -I[i], I[i])), n0 = norm([p[0] - q[0], p[1] - q[1], p[2] - q[2]]);
      ids.push(put([q[0] + n0[0] * r, q[1] + n0[1] * r, q[2] + n0[2] * r], n0));
    }
    const W = U.length;
    for (let j = 0; j + 1 < V.length; j++) for (let i = 0; i + 1 < W; i++) {
      const a = ids[j * W + i], b = ids[j * W + i + 1], c = ids[(j + 1) * W + i + 1], e = ids[(j + 1) * W + i];
      if (s > 0) out.idx.push(a, b, c, a, c, e); else out.idx.push(a, c, b, a, e, c);
    }
  }
}

/** Тело вращения. pts — [[радиус, высота, нормаль r?, нормаль y?], …]; без нормалей считаются сами, острые рёбра остаются острыми. */
export function lathe(out, put, pts, seg) {
  const P = [];
  const segN = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
  for (let i = 0; i < pts.length; i++) {
    const [r, y] = pts[i];
    if (pts[i].length > 2) { P.push([r, y, pts[i][2], pts[i][3], i > 0, i < pts.length - 1]); continue; }
    const a = i ? segN(pts[i - 1], pts[i]) : null, b = i < pts.length - 1 ? segN(pts[i], pts[i + 1]) : null;
    if (a && b && a[0] * b[0] + a[1] * b[1] < 0.72) { P.push([r, y, ...a, true, false], [r, y, ...b, false, true]); continue; }
    const n = a && b ? [a[0] + b[0], a[1] + b[1]] : a || b, l = Math.hypot(...n) || 1;
    P.push([r, y, n[0] / l, n[1] / l, i > 0, i < pts.length - 1]);
  }
  let last = null;
  for (const [r, y, nr, ny, back, fwd] of P) {
    const row = [];
    for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); row.push(put([r * s, y, r * c], [nr * s, ny, nr * c])); }
    if (back && last) for (let k = 0; k < seg; k++) {
      if (last.r > 1e-6) out.idx.push(last.row[k], last.row[k + 1], row[k + 1]);
      if (r > 1e-6) out.idx.push(last.row[k], row[k + 1], row[k]);
    }
    last = fwd ? { row, r } : null;
  }
}
function torus(out, put, R, r, seg, ring) {
  const ids = [];
  for (let i = 0; i <= seg; i++) for (let j = 0; j <= ring; j++) {
    const a = i / seg * Math.PI * 2, b = j / ring * Math.PI * 2, c = Math.cos(b), n = [Math.cos(a) * c, Math.sin(a) * c, Math.sin(b)];
    ids.push(put([Math.cos(a) * R + n[0] * r, Math.sin(a) * R + n[1] * r, n[2] * r], n));
  }
  const W = ring + 1;
  for (let i = 0; i < seg; i++) for (let j = 0; j < ring; j++) { const a = ids[i * W + j], b = ids[(i + 1) * W + j], c = ids[(i + 1) * W + j + 1], d = ids[i * W + j + 1]; out.idx.push(a, b, c, a, c, d); }
}
const arc = (r, cy, from, to, n, R = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = (from + (to - from) * i / n) * Math.PI / 180; return [R + r * Math.cos(a), cy + r * Math.sin(a), Math.cos(a), Math.sin(a)]; });

const vec = (s, d = 1) => s === undefined ? [d, d, d] : typeof s === 'number' ? [s, s, s] : [s[0], s[1] ?? s[0], s[2] ?? s[0]];
const segs = (r) => r < 0.02 ? 7 : r < 0.05 ? 10 : r < 0.14 ? 16 : r < 0.5 ? 22 : 30;

function emit(out, put, d) {
  const s = vec(d.s, d.g === 'l' ? 1 : 0.1), r = s[0], h = s[1];
  if (d.g === 'b') {
    const m = Math.min(...s), round = Math.min(d.round ?? Math.min(0.03, m * 0.22), m / 2 * 0.98);
    roundBox(out, put, s, Math.max(round, 0.0005), round > 0.045 ? 3 : round > m * 0.3 && m > 0.05 ? 2 : 1, d.cell);
  } else if (d.g === 's') {
    const big = Math.max(...s), n = d.seg ?? (big >= 0.1 && big < 0.5 ? 28 : segs(big)), rows = Math.max(5, Math.round(n * 0.6));
    lathe(out, (p, m) => put([p[0] * s[0], p[1] * s[1], p[2] * s[2]], norm([m[0] / s[0], m[1] / s[1], m[2] / s[2]])), arc(1, 0, -90, 90, rows), n);
  } else if (d.g === 'f') {      // пол: сетка клеток, у каждой свой цвет
    const [w, , l] = s, step = d.tile ?? 0.7, nx = Math.max(1, Math.round(w / step)), nz = d.planks ? Math.max(1, Math.round(l / (step * 5))) : Math.max(1, Math.round(l / step)), fine = Math.max(0.6, Math.max(w, l) / 24), sub = Math.max(1, Math.round(step / fine)), subz = d.planks ? Math.max(1, Math.round(step * 5 / 0.6)) : sub;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const shift = d.planks ? ((i * 0.37) % 1) * l / nz : 0, c = d.c2 ? ((d.planks ? i * 3 + j * 5 : i + j) % 2 ? d.c2 : d.c) : d.c, tint = d.planks ? 1 - ((i * 7 + j * 13) % 5) * 0.025 : 1, ids = [];
      const z0 = d.planks && j ? j * l / nz - shift : j * l / nz, z1 = d.planks && j < nz - 1 ? (j + 1) * l / nz - shift : (j + 1) * l / nz;
      for (let b = 0; b <= subz; b++) for (let a = 0; a <= sub; a++) ids.push(put([(i + a / sub) * w / nx - w / 2, 0, z0 + (z1 - z0) * b / subz - l / 2], [0, 1, 0], c, tint));
      for (let b = 0; b < subz; b++) for (let a = 0; a < sub; a++) { const k = b * (sub + 1) + a; out.idx.push(ids[k], ids[k + sub + 1], ids[k + sub + 2], ids[k], ids[k + sub + 2], ids[k + 1]); }
    }
  } else if (d.g === 'w') {      // клин: поднимается к -z
    const [w, h, l] = [s[0] / 2, s[1] / 2, s[2] / 2], n = Math.max(1, Math.round(s[2] / 0.7)), sl = Math.hypot(s[1], s[2]), up = [0, s[2] / sl, s[1] / sl];
    const quad = (a, b, c, e, m) => { const i = [a, b, c, e].map((p) => put(p, m)); out.idx.push(i[0], i[1], i[2], i[0], i[2], i[3]); };
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, A = [-h + a * 2 * h, l - a * 2 * l], B = [-h + b * 2 * h, l - b * 2 * l]; quad([-w, A[0], A[1]], [w, A[0], A[1]], [w, B[0], B[1]], [-w, B[0], B[1]], up); }
    quad([w, -h, -l], [-w, -h, -l], [-w, h, -l], [w, h, -l], [0, 0, -1]); quad([-w, -h, -l], [w, -h, -l], [w, -h, l], [-w, -h, l], [0, -1, 0]);
    for (const x of [-w, w]) { const m = [Math.sign(x), 0, 0], i = [[x, -h, l], [x, -h, -l], [x, h, -l]].map((p) => put(p, m)); if (x > 0) out.idx.push(i[0], i[1], i[2]); else out.idx.push(i[0], i[2], i[1]); }
  } else if (d.g === 'o') {
    const R = s[0], tube = d.s?.length > 2 ? s[2] : R * 0.2, ky = s[1] / s[0];
    torus(out, (p, m) => put([p[0], p[1] * ky, p[2]], norm([m[0], m[1] / ky, m[2]])), R, tube, R < 0.05 ? 14 : R < 0.1 ? 24 : 32, 8);
  } else {
    const kz = s[2] / s[0], P = (p, m) => put([p[0], p[1], p[2] * kz], norm([m[0], m[1], m[2] / kz])), n = segs(Math.max(r, s[2]));
    const top = r * (d.top ?? 1), y0 = -h / 2, y1 = h / 2;
    if (d.g === 'c') {
      const b = Math.min(0.012, Math.min(r, top, h / 2) * 0.35), sl = Math.hypot(h, top - r), nr = h / sl, ny = (r - top) / sl;
      lathe(out, P, [[0, y0, 0, -1], [Math.max(0, r - b), y0, 0, -1], [r + (top - r) * b / h, y0 + b, nr, ny], [top - (top - r) * b / h, y1 - b, nr, ny], [Math.max(0, top - b), y1, 0, 1], [0, y1, 0, 1]], n);
    } else if (d.g === 'k') {
      const b = Math.min(0.01, r * 0.2), sl = Math.hypot(h, r), nr = h / sl, ny = r / sl, t = r * 0.06;
      lathe(out, P, [[0, y0, 0, -1], [r - b, y0, 0, -1], [r - b * 0.3, y0 + b, nr, ny], [t, y1 - t, nr, ny], [0, y1, 0, 1]], n);
    } else if (d.g === 'p') {
      const c = Math.max(0, h / 2 - r);
      lathe(out, P, [...arc(r, -c, -90, 0, 5), ...arc(r, c, 0, 90, 5)], n);
    } else if (d.g === 'u') {
      const w = d.wall ?? Math.max(0.004, r * 0.1);
      lathe(out, P, [[0, y0], [r - w * 0.5, y0], [r, y0 + w * 0.5], [top, y1 - w * 0.3], [top - w * 0.3, y1], [top - w * 0.7, y1], [top - w, y1 - w * 0.3], [r - w, y0 + w], [0, y0 + w]], n);
    } else if (d.g === 'l') lathe(out, (p, m) => put([p[0] * s[0], p[1] * s[1], p[2] * s[2]], norm([m[0] / s[0], m[1] / s[1], m[2] / s[2]])), d.pts, d.seg ?? 20);
    else throw new Error('Деталь: неизвестная форма g=' + d.g);
  }
}

/** Развернуть вложенные группы и зеркала в плоский список деталей с готовым местом и поворотом (кватернион q). */
export function flatten(parts, at = { p: [0, 0, 0], q: Q0, k: 1 }) {
  const out = [];
  for (const d of parts) for (const side of d.m ? [1, -1] : [1]) {
    const p0 = d.p ?? [0, 0, 0], r0 = d.r ?? [0, 0, 0];
    const p = side < 0 ? [-p0[0], p0[1], p0[2]] : p0, r = side < 0 ? [r0[0], -r0[1], -r0[2]] : r0;
    const q = qMul(at.q, qEuler(...r)), w = qRot(at.q, mul(p, at.k)), P = [at.p[0] + w[0], at.p[1] + w[1], at.p[2] + w[2]];
    if (d.parts) out.push(...flatten(d.parts, { p: P, q, k: at.k * (d.k ?? 1) }));
    else out.push({ ...d, m: 0, side, p: P, q, k: at.k });
  }
  return out;
}

/** Таблица → { body, glass, box }: сетки непрозрачной и прозрачной части и габариты { c, h }. shade — лёгкое затемнение к низу. */
export function build(parts, { pal = null, shade = 0.16, cell } = {}) {
  const body = createMesh(), glass = createMesh(), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const d of flatten(parts)) {
    const out = d.a !== undefined && d.a < 1 ? glass : body, c0 = rgb(d.c, pal), glow = d.glow ?? 0;
    const put = (p, n, own, tint = 1) => {
      const c = own ? mul(rgb(own, pal), tint) : c0;
      const w = qRot(d.q, mul(p, d.k)), m = qRot(d.q, n);
      for (let i = 0; i < 3; i++) { w[i] += d.p[i]; if (w[i] < lo[i]) lo[i] = w[i]; if (w[i] > hi[i]) hi[i] = w[i]; }
      out.pos.push(...w); out.nor.push(...m); out.col.push(...c, d.a ?? 1); out.glow.push(glow);
      return out.pos.length / 3 - 1;
    };
    emit(out, put, cell && !d.cell ? { ...d, cell } : d);
  }
  if (shade && hi[1] > lo[1]) for (const M of [body, glass]) for (let i = 0; i < M.pos.length / 3; i++) {
    const k = 1 - shade * (1 - clamp((M.pos[i * 3 + 1] - lo[1]) / (hi[1] - lo[1]))) ** 1.5 * (1 - M.glow[i]);
    M.col[i * 4] *= k; M.col[i * 4 + 1] *= k; M.col[i * 4 + 2] *= k;
  }
  return { body, glass: glass.idx.length ? glass : null, box: { c: lo.map((v, i) => (v + hi[i]) / 2), h: lo.map((v, i) => (hi[i] - v) / 2) } };
}

/** Чем считать предмет в физике: шар, цилиндр или выпуклая оболочка. shape: 'ball' | 'cyl' | 'box' | 'hull' | undefined — выбрать самому. */
export function colliderOf(model, parts, shape) {
  const { c, h } = model.box, big = flatten(parts).filter((d) => !d.a || d.a === 1);
  const one = big.find((d) => { const s = vec(d.s, 1); return d.g === 's' && s.every((v, i) => v * d.k > h[i] * 0.86); });
  if (shape === 'ball' || (!shape && one)) return { t: 'ball', c, r: (h[0] + h[1] + h[2]) / 3 };
  if (shape === 'box') return { t: 'box', c, h };
  if (shape === 'cyl') return { t: 'cyl', c, r: Math.max(h[0], h[2]), h: h[1] };
  // оболочка по крайним точкам: ровные пояса по восемь направлений. Низ и верх получаются плоскими площадками, без узких косых граней —
  // на них Rapier даёт дрожь, и предмет не засыпает
  const pts = model.glass ? [...model.body.pos, ...model.glass.pos] : model.body.pos, uniq = new Map(), wide = Math.min(h[0], h[2]) / h[1], gap = Math.max(...h) * 0.07;
  for (const y of [-40, 40, 0, -1.2, 1.2, -0.35, 0.35]) for (let k = 0; k < 8; k++) {
    const x = Math.cos(k * Math.PI / 4), z = Math.sin(k * Math.PI / 4), q = Math.abs(y) > 9 ? y : y * wide; let best = -Infinity, at = 0;
    for (let i = 0; i < pts.length; i += 3) { const v = pts[i] * x + pts[i + 1] * q + pts[i + 2] * z; if (v > best + 1e-7) { best = v; at = i; } }
    const v = [pts[at], pts[at + 1], pts[at + 2]].map((n) => Math.round(n * 1000) / 1000); if (![...uniq.values()].some((u) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) < gap)) uniq.set(v.join(), v);
  }
  return { t: 'hull', c, h, pts: new Float32Array([...uniq.values()].flat()) };
}
/** Соседние вершины — одна: остаётся ближайшая к середине клетки. → новый список треугольников по тем же вершинам. */
export function coarse(pos, idx, cell, from = 0, to = idx.length, tag = null) {      // tag(i) — что ещё не сливать: другой кусок развёртки, другой цвет
  const by = new Map(), mine = new Map(), key = tag ? (i) => Math.floor(pos[i * 3] / cell) + ',' + Math.floor(pos[i * 3 + 1] / cell) + ',' + Math.floor(pos[i * 3 + 2] / cell) + '|' + tag(i) : (i) => Math.floor(pos[i * 3] / cell) * 73856093 ^ Math.floor(pos[i * 3 + 1] / cell) * 19349663 ^ Math.floor(pos[i * 3 + 2] / cell) * 83492791;
  for (let t = from; t < to; t++) { const i = idx[t]; if (mine.has(i)) continue; const k = key(i); let c = by.get(k); if (!c) by.set(k, c = [0, 0, 0, 0, -1, 1e9]); c[0] += pos[i * 3]; c[1] += pos[i * 3 + 1]; c[2] += pos[i * 3 + 2]; c[3]++; mine.set(i, c); }
  for (const [i, c] of mine) { const d = (pos[i * 3] - c[0] / c[3]) ** 2 + (pos[i * 3 + 1] - c[1] / c[3]) ** 2 + (pos[i * 3 + 2] - c[2] / c[3]) ** 2; if (d < c[5]) { c[5] = d; c[4] = i; } }
  const out = [], seen = new Set(); for (let t = from; t < to; t += 3) { let a = mine.get(idx[t])[4], b = mine.get(idx[t + 1])[4], c = mine.get(idx[t + 2])[4]; if (a === b || b === c || a === c) continue; if (b < a && b < c) [a, b, c] = [b, c, a]; else if (c < a && c < b) [a, b, c] = [c, a, b]; const k = a + ',' + b + ',' + c; if (seen.has(k)) continue; seen.add(k); out.push(a, b, c); }
  return out;
}
