/* kit/face.js — живое лицо у модели без морфов. Сетку правим один раз при загрузке: режем рот по линии губ, дробим лицо, раздаём веса.
   Дальше всё считает видеокарта: челюсть, углы рта, губы и брови — смещением вершин; глаз — настоящий шар, который луч находит за нарисованным глазом;
   веки — кромка поверх шара. Точки лица — face в описании персонажа, снимаются в people.html. Координаты — метры при росте 1,7, лицо к +z. */
import { THREE } from './three.js';
import { clamp, lerp, smooth } from './math.js';

/** Размеры лица относительно образцового (строитель, рост 1,7): голова, рот, брови. По ним считаются толщина губ, глубина рта, ход улыбки и бровей — у ребёнка и у большеголового старика свои. */
export function faceScale(f) {
  const m = f.mouth ? (f.mouth[2][0] - f.mouth[0][0]) / 2 / 0.05725 : f.s; f.u = clamp((f.eyes[1][0] - f.eyes[0][0]) / 0.1287, 0.5, 2.2); f.um = Math.pow(m, 0.85); f.ub = f.brow ? Math.pow(f.brow[0] / 0.041, 0.85) : f.s; f.ud = clamp(f.u, 0.85, 1.6); return f;
}

/** Правка сетки. G — { pos, nor, uv, si, sw, idx } обычными массивами в осях скелета; f — точки лица (уже в масштабе роста). Меняет G, добавляет face1 и face2. */
export function faceMesh(G, f, headBone) {
  const { um, ud } = f, M = f.mouth, [mr, mm, ml] = M ?? [[-0.05, 0], [0, 0], [0.05, 0]], cx = (mr[0] + ml[0]) / 2, half = (ml[0] - mr[0]) / 2, P = (i) => [G.pos[i * 3], G.pos[i * 3 + 1], G.pos[i * 3 + 2]];
  // линия губ — парабола через три точки; дальше углов продолжается ровно
  const line = (x) => { const u = clamp((x - cx) / half, -1, 1), e = (mr[1] + ml[1]) / 2, t = (ml[1] - mr[1]) / 2, m0 = (mm[0] - cx) / half, b = (mm[1] - e - t * m0) / (1 - m0 * m0); return e + t * u + b * (1 - u * u); }, inHead = (i) => { let w = 0; for (let k = 0; k < 4; k++) if (G.si[i * 4 + k] === headBone) w += G.sw[i * 4 + k]; return w; };
  const front = f.z - 0.075 * ud, near = (p, pad) => p[2] > front && p[0] > mr[0] - pad && p[0] < ml[0] + pad && Math.abs(p[1] - mm[1]) < 0.045 * um + pad, inEye = (p) => f.eyes.some((e) => Math.hypot((p[0] - e[0]) / (f.eye[0] * 1.9), (p[1] - e[1]) / (f.eye[1] * 1.9)) < 1) && p[2] > front, inBrow = (p) => (f.brows ?? []).some((e) => Math.abs(p[0] - e[0]) < f.brow[0] * 1.6 && p[1] - e[1] < f.brow[1] + 0.034 * f.ub && e[1] - p[1] < f.brow[1] * 3) && p[2] > front;
  const mix2 = (a, b, t) => {      // новая вершина на ребре
    const i = G.pos.length / 3; for (let k = 0; k < 3; k++) G.pos.push(lerp(G.pos[a * 3 + k], G.pos[b * 3 + k], t)); const n = [0, 1, 2].map((k) => lerp(G.nor[a * 3 + k], G.nor[b * 3 + k], t)), l = Math.hypot(...n) || 1; G.nor.push(...n.map((v) => v / l)); for (let k = 0; k < 2; k++) G.uv.push(lerp(G.uv[a * 2 + k], G.uv[b * 2 + k], t));
    const W = new Map(); for (const [v, s] of [[a, 1 - t], [b, t]]) for (let k = 0; k < 4; k++) { const j = G.si[v * 4 + k], w = G.sw[v * 4 + k] * s; if (w > 0) W.set(j, (W.get(j) ?? 0) + w); } const top = [...W].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((s, x) => s + x[1], 0) || 1; for (let k = 0; k < 4; k++) { G.si.push(top[k]?.[0] ?? 0); G.sw.push((top[k]?.[1] ?? 0) / sum); } return i;
  };
  // дробим: у рта мельче, у глаз и бровей крупнее. Ребро делится одинаково для соседей — щелей нет (соседи сверяются по месту, швы развёртки не мешают)
  const size = (p) => near(p, 0.012 * um) ? 0.006 * um : inEye(p) || inBrow(p) ? 0.011 * ud : 1, L2 = (a, b) => Math.hypot(G.pos[a * 3] - G.pos[b * 3], G.pos[a * 3 + 1] - G.pos[b * 3 + 1], G.pos[a * 3 + 2] - G.pos[b * 3 + 2]);
  for (let pass = 0; pass < 6; pass++) {
    const out = [], mid = new Map(); let cut = 0; const need = (a, b) => { const l = L2(a, b); if (l < 0.004 * um) return false; const p = P(a), q = P(b); return l > Math.min(size(p), size(q), size(p.map((v, k) => (v + q[k]) / 2))) * 1.3; };
    const m = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; let v = mid.get(k); if (v === undefined) { v = mix2(a, b, 0.5); mid.set(k, v); } return v; };
    for (let i = 0; i < G.idx.length; i += 3) { const [a, b, c] = [G.idx[i], G.idx[i + 1], G.idx[i + 2]], x = need(a, b), y = need(b, c), z = need(c, a), n = x + y + z; if (!n) { out.push(a, b, c); continue; } cut++;
      if (n === 3) { const p = m(a, b), q = m(b, c), r = m(c, a); out.push(a, p, r, p, b, q, r, q, c, p, q, r); } else { const [A, B, C, X, Y] = x && (n === 1 || y) ? [a, b, c, 1, y] : y && (n === 1 || z) ? [b, c, a, 1, z] : [c, a, b, 1, x]; void X; const p = m(A, B); if (Y) { const r = m(B, C); out.push(p, B, r, A, p, r, A, r, C); } else out.push(A, p, C, p, B, C); } }
    G.idx = out; if (!cut) break;
  }
  // разрез: треугольник на линии делим, вершины линии раздваиваем — верхняя губа остаётся, нижняя уходит с челюстью
  const side = new Map(); let low = new Set();
  if (M && f.cut !== false) {
    const inside = (p) => p[2] > front && p[0] > mr[0] && p[0] < ml[0] && Math.abs(p[1] - line(p[0])) < 0.02 * um, s = (i) => { const v = G.pos[i * 3 + 1] - line(G.pos[i * 3]); return Math.abs(v) < 2e-4 ? 0 : v; }, out = [], cutE = new Map(), twin = new Map(), dn = (i) => { let t = twin.get(i); if (t === undefined) { t = mix2(i, i, 0); twin.set(i, t); low.add(t); } return t; };
    const at = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; let v = cutE.get(k); if (v === undefined) { const x = s(a), y = s(b); v = mix2(a, b, x / (x - y)); G.pos[v * 3 + 1] = line(G.pos[v * 3]); side.set(v, 1); cutE.set(k, v); } return v; };
    for (let i = 0; i < G.idx.length; i += 3) {
      const t = [G.idx[i], G.idx[i + 1], G.idx[i + 2]], v = t.map(s), c = [0, 1, 2].map((k) => (G.pos[t[0] * 3 + k] + G.pos[t[1] * 3 + k] + G.pos[t[2] * 3 + k]) / 3); if (!inside(c)) { out.push(...t); continue; }
      const up = v.filter((x) => x > 0).length, dw = v.filter((x) => x < 0).length; if (!dw || !up) { out.push(...(dw ? t.map((q, k) => v[k] === 0 && G.pos[q * 3] > mr[0] && G.pos[q * 3] < ml[0] ? dn(q) : q) : t)); continue; }
      const k = v.findIndex((x, j) => x !== 0 && Math.sign(x) !== Math.sign(v[(j + 1) % 3]) && Math.sign(x) !== Math.sign(v[(j + 2) % 3])), [a, b, e] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]], lone = v[k] < 0, z1 = v[(k + 1) % 3] === 0, z2 = v[(k + 2) % 3] === 0, p = z1 ? b : at(a, b), q = z2 ? e : at(a, e), D = (x) => dn(x);
      out.push(a, lone ? D(p) : p, lone ? D(q) : q); const pp = lone ? p : D(p), qq = lone ? q : D(q); if (!z1) out.push(pp, b, z2 ? qq : e); if (!z2 && !z1) out.push(pp, e, qq); else if (!z2) out.push(pp, e, qq);
    }
    G.idx = out;
  }
  // веса: челюсть, правый и левый угол, верхняя губа; брови, щёки, нижняя губа
  const n = G.pos.length / 3, F1 = new Float32Array(n * 4), F2 = new Float32Array(n * 4), chin = f.chin ?? mm[1] - 0.055 * um, g = (d, r) => Math.exp(-(d * d) / (r * r));
  for (let i = 0; i < n; i++) {
    const p = P(i), hw = inHead(i); if (hw < 0.05) continue; const y = line(p[0]), d = low.has(i) ? -1e-5 : Math.abs(p[1] - y) < 2.1e-4 ? 0 : p[1] - y, u = (p[0] - cx) / half, zf = smooth((p[2] - (f.z - 0.15 * ud)) / (0.09 * ud)), fr = p[2] > front ? 1 : 0;
    // челюсть: под губой сразу полная, к углам рта сходит на нет, к шее и ушам гаснет
    const open = Math.sqrt(Math.max(0, 1 - Math.min(1, u * u))), dep = clamp(-d / (0.03 * um)), jaw = d < 0 ? Math.max(low.has(i) ? open : 0, lerp(open, 1, smooth(dep)) * (dep > 0 || low.has(i) ? 1 : 0)) * smooth(1.9 - Math.abs(u) * 0.62) : 0;
    F1[i * 4] = clamp(jaw) * zf * hw * smooth((p[1] - (chin - 0.05 * um)) / (0.05 * um)); F1[i * 4 + 1] = g(Math.hypot(p[0] - mr[0], (p[1] - mr[1]) * 0.85), half * 0.62) * fr * hw; F1[i * 4 + 2] = g(Math.hypot(p[0] - ml[0], (p[1] - ml[1]) * 0.85), half * 0.62) * fr * hw; F1[i * 4 + 3] = d >= 0 ? g(d, 0.014 * um) * open * fr * hw : -g(d, 0.014 * um) * open * fr * hw;
    (f.brows ?? []).forEach((b, j) => { F2[i * 4 + j] = smooth(1 - (p[2] - (f.browZ?.[j] ?? 9) - 0.012 * ud) / (0.01 * ud)) * smooth(1.75 - Math.max(Math.abs(p[0] - b[0]) / f.brow[0], p[1] > b[1] ? 0.75 + (p[1] - b[1] - f.brow[1]) / (0.044 * f.ub) : (b[1] - p[1]) / f.brow[1] * 0.75)) * fr * hw * f.eyes.reduce((m, e) => Math.min(m, smooth((Math.hypot((p[0] - e[0]) / f.eye[0], (p[1] - e[1]) / f.eye[1]) - 0.95) / 0.3)), 1); });
    F2[i * 4 + 2] = f.eyes.reduce((s, e) => s + g(Math.hypot(p[0] - e[0], p[1] - (e[1] - f.eye[1] * 1.9)), f.eye[0] * 1.2), 0) * fr * hw;
  }
  G.face1 = F1; G.face2 = F2; G.line = line; return G;
}

/** Нутро рта одной сеткой: полость, зубы, язык. Веса челюсти те же, что у лица. */
export function mouthMesh(f, line, zAt, headBone) {
  const k = f.um, [mr, mm, ml] = f.mouth, cx = (mr[0] + ml[0]) / 2, w = (ml[0] - mr[0]) / 2, o = { pos: [], nor: [], col: [], idx: [], si: [], sw: [], f1: [] }, C = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, v = (p, n, c, jaw, near = 1) => { o.pos.push(...p); o.nor.push(...n); o.col.push(...c); o.si.push(headBone, 0, 0, 0); o.sw.push(1, 0, 0, 0); { const G = (dx, dy) => Math.exp(-(dx * dx + dy * dy * 0.72) / (w * 0.62) ** 2), y0 = line(p[0]), lip = Math.sqrt(Math.max(0, 1 - Math.min(1, ((p[0] - cx) / w) ** 2))); o.f1.push(jaw, G(p[0] - mr[0], y0 - mr[1]), G(p[0] - ml[0], y0 - ml[1]), (jaw > 0.02 ? -1 : 1) * lip * near); } return o.pos.length / 3 - 1; };
  const grid = (nx, ny, fn) => { const a = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) a.push(v(...fn(i / nx * 2 - 1, j / ny))); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i; o.idx.push(a[k], a[k + 1], a[k + nx + 2], a[k], a[k + nx + 2], a[k + nx + 1]); } };
  const zb = (x) => zAt(x, line(x)), red = C(f.mouthColor ?? '#9a2b38'), dark = C('#33090f'), tooth = C('#efe8dc'), tongue = C('#b5414f'), mixc = (a, b, t) => a.map((q, i) => lerp(q, b[i], t));
  for (const s of [1, -1]) grid(14, 6, (u, t) => { const x = cx + u * w * 1.05 * (1 - t * 0.25), a = t * Math.PI / 2, y = line(x) + s * (0.003 + Math.sin(Math.min(1, t * 1.6) * Math.PI / 2) * 0.022) * k * Math.sqrt(Math.max(0.02, 1 - u * u * 0.95)) * (1 - 0.95 * Math.max(0, (t - 0.5) * 2)), z = zb(x) - (0.003 + t * 0.004 + (1 - Math.cos(a)) * 0.05) * k; return [[x, s > 0 ? y : y, z], [0, -s * 0.8, 0.6], mixc(red, dark, clamp(t * 1.25)), s < 0 ? Math.sqrt(Math.max(0, 1 - (u * 1.05) ** 2)) * (1 - t * t) : 0, Math.max(0, 1 - t * 2)]; });
  const teeth = f.teeth ?? 1; if (teeth) for (const s of [1, -1]) grid(20, 3, (u, t) => { const x = cx + u * w * 0.82, gap = Math.abs(((u + 1) * 5) % 1 - 0.5) * 2, h = 0.0152 * k * teeth * (1 - u * u * 0.35) * (s > 0 ? 1 : 0.8), y = line(x) + (s > 0 ? 0.0065 : -0.0104) * k - s * h * t * (1 - (gap > 0.86 ? 0.1 : 0)), z = zb(x) - (0.0065 + (1 - Math.sin(t * Math.PI * 0.5 + 0.6)) * 0.003) * k; return [[x, y, z], [u * 0.45, -s * 0.12, 0.88], mixc(tooth, red, clamp(gap - 0.82) * 1.6 + (t < 0.2 ? 0.35 : 0)), s < 0 ? Math.sqrt(Math.max(0, 1 - (u * 0.82) ** 2)) : 0]; });
  grid(8, 6, (u, t) => { const x = cx + u * w * 0.52, r = Math.sqrt(Math.max(0, 1 - u * u)); return [[x, line(x) + (r * 0.007 - 0.0125 - t * t * 0.004) * k, zb(cx) - (0.013 - (1 - Math.sqrt(Math.max(0, 1 - (1 - t) ** 2 * 0.6))) * 0.004 + t * 0.03) * k], [u * 0.5, 0.85, 0.35], mixc(tongue, dark, t * 0.7 + (1 - r) * 0.35), 0.95]; });
  return o;
}

const VP = `
  attribute vec4 face1, face2; uniform vec4 fMouth, fBrow; uniform float fIn; uniform vec3 fJaw, fBR, fBL, fSm; varying vec3 kP;`;
// fMouth: челюсть (рад), улыбка (м), ширина (м), губы врозь (м); fBrow: подъём правой, левой (м), наклон (рад), щёки (м)
const VM = `
  { vec3 q = transformed; float s = sin(fMouth.x * face1.x), c = cos(fMouth.x * face1.x); vec2 r = q.yz - fJaw.yz; q.yz = fJaw.yz + vec2(c * r.x - s * r.y, s * r.x + c * r.y);
    q += (face1.y * vec3(-1., 0., 0.) + face1.z * vec3(1., 0., 0.)) * fMouth.z; q.y += (face1.y + face1.z) * fMouth.y; q.z -= (face1.y + face1.z) * abs(fMouth.y) * .55; q.x += (face1.z - face1.y) * fMouth.y * .45;
    q.y += face1.w * fMouth.w; q.z += abs(face1.w) * fSm.x; q.x += (face1.y + face1.z + abs(face1.w)) * fSm.y;
    vec2 a = q.xy - fBR.xy, b = q.xy - fBL.xy; float w = face2.x, v = face2.y; q.xy += w * (vec2(-a.y, a.x) * -fBrow.z + vec2(0., fBrow.x)) + v * (vec2(-b.y, b.x) * fBrow.z + vec2(0., fBrow.y)); q.x += (w - v) * fSm.z; q.z += (w + v) * abs(fBrow.z) * .012;
    q.y += face2.z * fBrow.w; q.z += face2.z * fBrow.w * .5; transformed = q; kP = q; }`;
const FP = `
  varying vec3 kP; uniform mat4 fHead, fInv; uniform vec4 fEye, fLidR, fLidL; uniform vec3 fER, fEL, fGR, fGL, fIris, fSkinR, fSkinL; uniform vec4 fEx;
  // fEye: полуширина, полувысота, радиус шара, радужка (рад); fLid*: верх, низ, наклон, раскрытие; fEx: зрачок, блеск, кровь, тень век
  float fA; vec3 fN; float fLidA;
  vec4 fEyeAt(vec3 E, vec4 lid, vec3 G, vec3 skin, float sd, vec3 base){
    vec2 q = (kP.xy - E.xy) / fEye.xy; float R = length(q); fA = 0.; fLidA = 0.; if (R > 1.5 || kP.z < E.z - fEye.x * 2.2 || kP.z > E.z + fEye.y * .62) return vec4(base, 0.);
    vec3 cam = (fInv * vec4(cameraPosition, 1.)).xyz, d = normalize(kP - cam), C = vec3(E.xy, E.z - fEye.z * .86); vec3 o = kP - C; float b = dot(o, d), c = dot(o, o) - fEye.z * fEye.z, D = b * b - c; vec3 h = D > 0. ? o + d * (-b - sqrt(D)) : normalize(o - d * b) * fEye.z; vec3 n = normalize(h);
    float up = lid.x * (1. - .22 * q.x * q.x) - lid.z * q.x * sd, dn = -lid.y * (1. - .3 * q.x * q.x), rr = lid.w, aa = fwidth(q.y) + 1e-4, ell = R - rr;
    float open = min(min(up - q.y, q.y - dn), -ell); float vis = smoothstep(-aa, aa, open);
    // радужка
    vec3 g = normalize(G); float t = acos(clamp(dot(n, g), -1., 1.)), ir = fEye.w, w = fwidth(t) + 1e-4; vec3 tx = normalize(cross(vec3(0., 1., 0.), g)), ty = cross(g, tx); float ang = atan(dot(n, ty), dot(n, tx)), fib = .82 + .18 * sin(ang * 23. + sin(ang * 7.) * 2.) * smoothstep(.2, .7, t / ir);
    vec3 white = mix(vec3(.86, .84, .82), vec3(.80, .42, .36), fEx.z * smoothstep(.75, 1.15, R) * .8), iris = fIris * fib * mix(1.75, .75, smoothstep(-.7, .7, dot(n, ty) / max(sin(ir), .01))) * mix(1., .28, smoothstep(.76, 1., t / ir)); float pu = ir * .47 * fEx.x;
    vec3 col = mix(iris, vec3(.008), 1. - smoothstep(pu - w, pu + w, t)); col = mix(col, white, smoothstep(ir - w * 1.5, ir + w * 1.5, t));
    col *= mix(1. - fEx.w, 1., smoothstep(0., .5, up - q.y)) * mix(.72, 1., smoothstep(0., .28, min(q.y - dn, -ell)));      // веко кладёт тень на глаз
    // веко: своя кожа, выпуклое, с тёмной кромкой ресниц и складкой
    vec3 ls = skin * (1. - .5 * (1. - smoothstep(0., .1, q.y - up)) * step(up - .02, q.y)) * (1. - .24 * exp(-pow((R - 1.04) / .07, 2.)) * smoothstep(-.1, .4, q.y));
    float cover = 1. - smoothstep(1.06, 1.32, R); vec3 r = mix(base, ls, cover); fA = vis; fLidA = cover; fN = normalize(n - d * max(0., .4 - dot(n, -d))); return vec4(mix(r, col, vis), 1.);
  }`;

/** Подключить лицо к материалу: до учителя света (light.teach). U — общие для персонажа значения. */
export function faceMaterial(m, U) {
  const was = m.onBeforeCompile; m.onBeforeCompile = (s, r) => {
    was?.call(m, s, r); Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VP).replace('#include <begin_vertex>', '#include <begin_vertex>' + VM);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + FP).replace('#include <map_fragment>', `#include <map_fragment>
      vec3 fNn = vec3(0.); float fEyeA = 0., fLd = 0.; { bool rt = kP.x < (fER.x + fEL.x) * .5; vec4 e = rt ? fEyeAt(fER, fLidR, fGR, fSkinR, 1., diffuseColor.rgb) : fEyeAt(fEL, fLidL, fGL, fSkinL, -1., diffuseColor.rgb); diffuseColor.rgb = e.rgb; fEyeA = fA; fLd = fLidA * (1. - fA); fNn = fN; }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (fEyeA + fLd > .001) { vec3 en = normalize(mat3(viewMatrix) * mat3(fHead) * fNn); normal = normalize(mix(normal, en, clamp(fEyeA + fLd * .55, 0., 1.))); }')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .07, fEyeA);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor *= 1. - max(fEyeA, fLd);')
      .replace('#include <opaque_fragment>', `{ vec3 v = normalize(vViewPosition), h1 = normalize(v + vec3(-.45, .62, .35)); float sp = smoothstep(.9875, .9915, dot(normal, h1)); outgoingLight += fEyeA * fEx.y * sp * vec3(1.) ; }\n#include <opaque_fragment>`);
  }; const key = m.customProgramCacheKey?.bind(m); m.customProgramCacheKey = () => (key ? key() : '') + '|face'; return m;
}
/** Нутро рта: те же смещения, без глаз. */
export function mouthMaterial(m, U) { m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VP.replace('attribute vec4 face1, face2;', 'attribute vec4 face1; const vec4 face2 = vec4(0.);')).replace('#include <begin_vertex>', '#include <begin_vertex>' + VM + '\n vColor.rgb *= fIn;'); }; m.customProgramCacheKey = () => 'mouth'; return m; }

export const faceUniforms = () => { const v3 = () => ({ value: new THREE.Vector3() }), v4 = () => ({ value: new THREE.Vector4() }); return { fIn: { value: 1 }, fMouth: v4(), fBrow: v4(), fJaw: v3(), fBR: v3(), fBL: v3(), fSm: v3(), fHead: { value: new THREE.Matrix4() }, fInv: { value: new THREE.Matrix4() }, fEye: v4(), fLidR: v4(), fLidL: v4(), fER: v3(), fEL: v3(), fGR: v3(), fGL: v3(), fIris: { value: new THREE.Color() }, fSkinR: { value: new THREE.Color() }, fSkinL: { value: new THREE.Color() }, fEx: v4() }; };

/** Настроение и речь → значения лица. x: { brow, roll, diff, lid, low, tilt, pupil, smile, open, wide, teeth, skew, bl, ey, ep, talk } — те же числа, что у MOODS. */
export function faceSet(U, f, x) {
  const k = f.um, kb = f.ub, st = f.style ?? {}, B = clamp(0.4 + 0.58 * (-x.low / 48), 0.25, 1.12), T0 = clamp(0.92 + (-30 - x.lid) * (x.lid < -30 ? 0.0065 : 0.0175), -0.9, 1.2), T = lerp(T0, -B - 0.06, Math.max(x.bl, smooth((x.lid - 28) / 26))), wide = 1 + clamp((-x.lid - 34) / 40) * 0.1, tl = clamp(x.tilt / 20, -1, 1) * 0.42;
  U.fLidR.value.set(T, B, tl, wide); U.fLidL.value.set(T, B, tl, wide); const eye = (g) => { const y = x.ey * 0.95, p = x.ep; g.value.set(Math.sin(y) * Math.cos(p), -Math.sin(p), Math.cos(y) * Math.cos(p)); }; eye(U.fGR); eye(U.fGL); if (f.cross) { U.fGR.value.x += f.cross; U.fGL.value.x -= f.cross; }
  U.fEx.value.set(x.pupil, st.shine ?? 1.1, st.blood ?? clamp(x.flush ?? 0) * 0.8, 0.42);
  U.fBrow.value.set((x.brow + Math.max(0, -x.diff) + x.talk * 0.004) * 0.5 * kb, (x.brow + Math.max(0, x.diff) + x.talk * 0.004) * 0.5 * kb, x.roll * Math.PI / 180 * 0.72, clamp(Math.max(x.smile * 0.5, (x.low + 40) / 60), 0, 1) * 0.007 * f.u);
  const op = f.cut === false ? x.open * 0.4 : x.open; U.fIn.value = lerp(0.14, 1, smooth((op - 0.1) / 0.4)) * lerp(0.6, 1, clamp(x.teeth + x.talk));      // в едва приоткрытом рту темно
  U.fMouth.value.set(clamp(op, 0, 1.3) * f.jawTurn, x.smile * (x.smile < 0 ? 0.021 : 0.0125) * k - op * 0.002 * k, ((x.wide - 1) * 0.02 + Math.max(0, x.smile) * 0.004) * k - op * 0.004 * k * (x.wide < 0.8 ? 2.2 : 0), clamp(op * 0.35 + x.teeth * op * 0.35) * 0.009 * k); U.fSm.value.set((x.wide < 0.75 ? 0.006 : 0.0015) * clamp(op * 2) * k, x.skew * 0.008 * k, clamp(x.roll / 27, 0, 1) * 0.0035 * kb);
}
