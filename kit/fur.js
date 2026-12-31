/* kit/fur.js — мех и ворс слоями: копии одной сетки, поднятые по нормали; чем выше слой, тем меньше волосков до него достаёт. Прозрачности нет, сортировать нечего.
   Длина в точке — альфа цвета вершины, слой — атрибут aSh (0 — сама поверхность). Слои лежат в индексах вразбивку: на слабом устройстве рисуется меньше первых, а длина меха та же. */
import { THREE } from './three.js';
import { mulberry32 } from './pure.js';
import { clamp } from './math.js';

/** Порядок слоёв: сама поверхность, кончики, потом середины промежутков. Сколько первых ни возьми, стоят они ровно и мех той же длины. */
const spread = (n) => { const out = [0], left = new Set(Array.from({ length: n }, (_, i) => i + 1)); if (n) { out.push(n); left.delete(n); } while (left.size) { let best = 0, gap = -1; for (const i of left) { const d = Math.min(...out.map((j) => Math.abs(i - j))); if (d > gap) { gap = d; best = i; } } out.push(best); left.delete(best); } return out; };
/** Сетка → та же сетка и n слоёв над ней одним куском. */
export function shells(g, n) {
  const out = new THREE.BufferGeometry(), N = g.attributes.position.count, M = g.index.count, big = N * (n + 1) > 65535;
  for (const [k, a] of Object.entries(g.attributes)) { const T = a.array.constructor, d = new T(a.array.length * (n + 1)); for (let i = 0; i <= n; i++) d.set(a.array, i * a.array.length); out.setAttribute(k, new THREE.BufferAttribute(d, a.itemSize, a.normalized)); }
  const sh = new Float32Array(N * (n + 1)), ix = new (big ? Uint32Array : Uint16Array)(M * (n + 1)); const order = spread(n); for (let i = 0; i <= n; i++) { sh.fill(i / Math.max(1, n), i * N, (i + 1) * N); for (let j = 0; j < M; j++) ix[i * M + j] = g.index.array[j] + order[i] * N; }
  out.setAttribute('aSh', new THREE.BufferAttribute(sh, 1)); out.setIndex(new THREE.BufferAttribute(ix, 1)); out.boundingSphere = (g.boundingSphere ?? (g.computeBoundingSphere(), g.boundingSphere)).clone(); out.userData = { layer: M, layers: n }; return out;
}
/** Сколько слоёв рисовать: 0…1 от собранных. */
export const trim = (g, k) => g.setDrawRange(0, g.userData.layer * (1 + Math.round(g.userData.layers * clamp(k))));

// волоски на тайле: r — докуда достаёт волос в этой точке (к краю волоса ниже — кончик тонкий), g — оттенок волоса
const made = new Map();
function hairs(kind) {
  if (made.has(kind)) return made.get(kind); const n = 256, d = new Uint8Array(n * n * 4), R = mulberry32(5), [count, r0, clump] = kind === 'fur' ? [900, 8.5, 0.5] : [1100, 3, 0.1];
  const cl = Array.from({ length: 64 }, () => R()), soft = (u, v) => { const x = u * 8, y = v * 8, a = Math.floor(x), b = Math.floor(y), f = x - a, g = y - b, h = (i, j) => cl[(j & 7) * 8 + (i & 7)], s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g); return (h(a, b) * (1 - s) + h(a + 1, b) * s) * (1 - t) + (h(a, b + 1) * (1 - s) + h(a + 1, b + 1) * s) * t; };
  for (let i = 0; i < count; i++) {
    const x = R() * n, y = R() * n, top = (0.35 + 0.65 * Math.sqrt(R())) * (1 - clump + clump * soft(x / n, y / n) * 1.6), tint = R(), r = r0 * (0.7 + 0.5 * R());
    for (let j = Math.floor(y - r); j <= y + r; j++) for (let k = Math.floor(x - r); k <= x + r; k++) { const q = Math.hypot(k + 0.5 - x, j + 0.5 - y) / r; if (q >= 1) continue; const h = Math.min(1, top * (1 - q * q * 0.9)) * 255, o = (((j % n) + n) % n * n + ((k % n) + n) % n) * 4; if (h > d[o]) { d[o] = h; d[o + 1] = tint * 255; } }
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; made.set(kind, t); return t;
}
/** Порог отсечки: со сглаживанием — почти ноль, край рисуют сэмплы; без него — половина. */
const CUT = { value: 0.02 };
export const crisp = (samples) => { CUT.value = samples > 1 ? 0.02 : 0.5; };
/** Научить материал меху. len — длина, м; dense — волосков на единицу развёртки; root — насколько темнее у корня; vary — разброс оттенка.
    Звать до light.teach. uPull — куда клонит ворс (мир, м на кончике): вес плюс отставание от рывка. */
export function furry(m, { kind = 'fuzz', len = 0.003, dense = 1, root = 0.5, vary = 0.3, fall = 0.35 } = {}, U = {}) {
  const u = { tHair: { value: hairs(kind) }, uLen: { value: len }, uDense: { value: dense }, uPull: U.pull ?? { value: new THREE.Vector3() }, uFall: { value: fall }, uCut: U.cut ?? CUT }, was = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m); m.userData.fur = u;
  // край волоска гладкий: доля покрытия идёт в сэмплы сглаживания; в альфу кадра (по ней зеркалит пол) пишется единица
  m.alphaToCoverage = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.ZeroFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  m.onBeforeCompile = (s, r) => {
    was?.call(m, s, r); Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSh; uniform float uLen, uDense, uFall; uniform vec3 uPull; varying float vSh, vLen; varying vec2 vFu;')
      .replace('#include <project_vertex>', `{ vSh = aSh; vLen = color.a; vFu = uv * uDense; float l_ = uLen * vLen; vec3 g_ = (vec4(uPull + vec3(0., -uFall * uLen, 0.), 0.) * modelMatrix).xyz, d_ = normalize(objectNormal) * l_ * aSh + g_ * vLen * aSh * aSh; transformed += d_ * min(1., l_ * aSh / max(length(d_), 1e-6)); }\n#include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tHair; uniform float uCut; varying float vSh, vLen; varying vec2 vFu;')
      .replace('#include <color_fragment>', `#include <color_fragment>\n { vec4 h_ = texture2D(tHair, vFu); float c_ = vSh > .001 ? clamp((h_.r - vSh) / max(fwidth(h_.r), .004) + .5, 0., 1.) : 1.; if (c_ < uCut) discard; diffuseColor.a = c_; diffuseColor.rgb *= mix(${(1 - root).toFixed(3)}, 1., ${kind === 'fur' ? 'sqrt(vSh)' : 'step(.001, vSh)'}) * (1. + ${vary.toFixed(3)} * (h_.g - .5) * step(.001, vSh)); }`);
  };
  m.customProgramCacheKey = () => (key ? key() : '') + '|fur' + [kind, root, vary]; return m;
}
