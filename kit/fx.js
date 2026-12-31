/* kit/fx.js — частицы, осколки, тряска, вспышка, замедление. Два вызова отрисовки на всё: картинки-пятна и кусочки. */
import { THREE } from './three.js';
import { mulberry32 } from './pure.js';
import { clamp, lerp, ease, add } from './math.js';
import { rgb, build } from './shapes.js';
import { toGeometry } from './view.js';

const SP = 220, CH = 140;
// вид: штук, цвета, скорость, вверх, тяжесть, жизнь, размер от → до, форма (0 пятно, 1 звезда, 2 кольцо, 3 сердце, 4 искра-черта)
export const KINDS = {
  dust: { n: 7, c: ['#efe6d6', '#d9cdbb'], v: 0.9, up: 0.5, g: -0.2, life: 0.55, s: [0.05, 0.2], shape: 0, a: 0.55 }, poof: { n: 12, c: ['#ffffff', '#f1ecff'], v: 1.3, up: 0.6, g: -0.4, life: 0.45, s: [0.05, 0.15], shape: 0, a: 0.6 }, smoke: { n: 8, c: ['#8b8496', '#6d6779'], v: 0.4, up: 1, g: -0.8, life: 1.3, s: [0.1, 0.4], shape: 0, a: 0.5 },
  spark: { n: 9, c: ['#fff3a8', '#ffc93c', '#ffffff'], v: 3.4, up: 1, g: 5, life: 0.35, s: [0.07, 0.01], shape: 4, a: 1 }, stars: { n: 7, c: ['#ffd83d', '#fff0a0'], v: 1.8, up: 1.6, g: 3, life: 0.8, s: [0.1, 0.05], shape: 1, a: 1 }, hearts: { n: 6, c: ['#ff5d8f', '#ff8fb3'], v: 0.8, up: 1.1, g: -0.6, life: 1.2, s: [0.07, 0.12], shape: 3, a: 1 },
  splash: { n: 14, c: ['#7fd4ff', '#d5f3ff'], v: 2.2, up: 2.4, g: 9, life: 0.55, s: [0.06, 0.03], shape: 0, a: 0.9 }, ring: { n: 1, c: ['#ffffff'], v: 0, up: 0, g: 0, life: 0.3, s: [0.05, 0.6], shape: 2, a: 0.9 }, magic: { n: 10, c: ['#9dffcf', '#ffffff', '#c9a8ff'], v: 0.7, up: 0.7, g: -0.7, life: 0.9, s: [0.06, 0.02], shape: 1, a: 1 }, sweat: { n: 3, c: ['#9fe0ff'], v: 1.3, up: 1.5, g: 7, life: 0.5, s: [0.05, 0.03], shape: 0, a: 1 },
};
export function createFx({ view, W, root, theme, reduced }) {
  const R = mulberry32(21), sp = [], ch = [], cam = view.camera, F = { trauma: 0, scale: 1 };
  // пятна
  const geo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1); geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
  const at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(SP * k), k).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; }, aP = at('ip', 3), aC = at('ic', 4), aS = at('is', 3);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    vertexShader: 'attribute vec3 ip; attribute vec4 ic; attribute vec3 is; varying vec2 vU; varying vec4 vC; varying float vS; void main(){ vU = uv * 2.0 - 1.0; vC = ic; vS = is.z; float c = cos(is.y), s = sin(is.y); vec4 p = modelViewMatrix * vec4(ip, 1.0); p.xy += mat2(c, s, -s, c) * position.xy * is.x; p.z += 0.02; gl_Position = projectionMatrix * p; }',
    uniforms: { uSoft: { value: 0.72 } }, fragmentShader: `uniform float uSoft; varying vec2 vU; varying vec4 vC; varying float vS;
      void main(){ float r = length(vU), a; if (vS < 0.5) a = smoothstep(1.0, uSoft, r); else if (vS < 1.5) { float t = atan(vU.y, vU.x), k = 0.62 + 0.36 * cos(t * 5.0); a = smoothstep(k, k - 0.1, r); } else if (vS < 2.5) a = smoothstep(1.0, 0.93, r) * smoothstep(0.7, 0.8, r);
      else if (vS < 3.5) { vec2 p = vec2(abs(vU.x), vU.y + 0.25) * 1.25; float h = p.x * p.x + pow(p.y - sqrt(p.x) * 0.75, 2.0); a = smoothstep(1.0, 0.85, h); } else a = smoothstep(1.0, 0.3, abs(vU.x)) * smoothstep(0.32, 0.12, abs(vU.y));
      if (a * vC.a < 0.02) discard; gl_FragColor = vec4(vC.rgb, a * vC.a); #include <colorspace_fragment> }`.replace('; #include', ';\n#include').replace('> }', '>\n}') });
  const sm = new THREE.Mesh(geo, mat); sm.frustumCulled = false; sm.renderOrder = 20; geo.instanceCount = 0; view.scene.add(sm);
  // осколки
  const piece = toGeometry(build([{ g: 'b', c: '#ffffff', s: [1, 0.35, 0.8], round: 0.06 }], { shade: 0 }).body), cm = new THREE.InstancedMesh(piece, view.MAT, CH); cm.frustumCulled = false; cm.count = 0; cm.setColorAt(0, new THREE.Color(1, 1, 1)); view.scene.add(cm);
  const M4 = new THREE.Matrix4(), V = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color(), pal = theme.palette;
  const rnd = (a = 1) => (R() * 2 - 1) * a;
  /** Всплеск частиц: kind из KINDS или своя запись; color, n, power — уточнить. */
  F.burst = (pos, kind = 'poof', { color, n, power = 1, dir } = {}) => {
    const k = typeof kind === 'string' ? KINDS[kind] : kind; if (!k) throw new Error('Нет эффекта ' + kind); const N = Math.round((n ?? k.n) * (reduced ? 0.5 : 1)) || 1, lit = view.light.on ? view.light.at(pos) : null, dim = lit && lit.m0.map((v) => k.shape === 0 || k.shape === 2 ? clamp(v * 0.9, 0.06, 0.85) : clamp(0.45 + lit.lum * 0.6, 0.45, 0.9)); mat.uniforms.uSoft.value = lit ? 0.1 : 0.72;      // пыль и брызги темнеют вместе с комнатой, искры и звёзды — слегка
    for (let i = 0; i < N; i++) { if (sp.length >= SP) sp.shift(); const c0 = rgb(color ?? k.c[(R() * k.c.length) | 0], pal), c = dim ? c0.map((v, j) => v * dim[j]) : c0; sp.push({ p: [pos[0] + rnd(0.04), pos[1] + rnd(0.04), pos[2] + rnd(0.04)], v: [(rnd() + (dir?.[0] ?? 0)) * k.v * power, (R() * k.up + rnd(k.v * 0.4) + (dir?.[1] ?? 0)) * power, (rnd() + (dir?.[2] ?? 0)) * k.v * power], g: k.g, t: 0, T: k.life * (0.7 + R() * 0.6), s: k.s, shape: k.shape, a: k.a, c, r: k.shape === 2 ? 0 : R() * 6.28, w: rnd(k.shape === 1 ? 5 : 1) }); }
  };
  /** Осколки: цвета предмета, скачут по полу и тают. */
  F.shards = (pos, colors, { n = 10, size = 0.05, power = 1, vel = [0, 0, 0] } = {}) => {
    const h = W.ray(pos, add(pos, [0, -4, 0]), { onlyStatic: true }), y = h.clear ? pos[1] - 4 : h.pos[1];
    for (let i = 0; i < Math.round(n * (reduced ? 0.6 : 1)); i++) { if (ch.length >= CH) ch.shift(); ch.push({ p: [pos[0] + rnd(size), pos[1] + rnd(size), pos[2] + rnd(size)], v: [rnd(2.2) * power + vel[0] * 0.25, (0.8 + R() * 2.6) * power, rnd(2.2) * power + vel[2] * 0.25], r: [R() * 6, R() * 6, R() * 6], w: [rnd(14), rnd(14), rnd(14)], y, s: size * (0.5 + R() * 0.9), t: 0, T: 2.2 + R() * 1.2, c: rgb(colors[i % colors.length], pal) }); }
  };
  const PARTY = ['#ff5d7d', '#ffc93c', '#4fc3b5', '#7a8bff', '#ffffff'];
  F.confetti = (pos, n = 40) => { const p = pos ?? add([cam.position.x, cam.position.y, cam.position.z], W.dir().map((v, i) => v * 1.5 + (i === 1 ? 0.5 : 0))); F.shards(p, PARTY, { n, size: 0.035, power: 1.5 }); };
  F.shake = (p = 0.3) => { F.trauma = Math.min(1, F.trauma + p * (reduced ? 0.25 : 1)); };
  F.shakeNow = () => { const t = W.t * 31, k = F.trauma * F.trauma; return [Math.sin(t * 1.3) * k, Math.sin(t * 1.7 + 2) * k, Math.sin(t * 1.1 + 4) * k]; };
  const fl = document.createElement('div'); fl.className = 'iam-flash'; root.append(fl); let flash = 0, fT = 1;
  F.flash = (color = '#ffffff', sec = 0.25, power = 0.85) => { fl.style.background = pal?.[color] ?? color; flash = reduced ? power * 0.3 : power; fT = sec; fl.style.opacity = flash; };
  let slowTo = 0; F.slowmo = (k = 0.3, sec = 0.4) => { F.scale = k; slowTo = performance.now() + sec * 1000; };
  F.buzz = (ms = 15) => { try { navigator.vibrate?.(ms); } catch { /* нет вибрации */ } };
  F.clear = () => { sp.length = ch.length = 0; F.trauma = 0; };
  F.frame = (dt, real) => {
    if (F.scale !== 1 && performance.now() > slowTo) F.scale = 1; F.trauma = Math.max(0, F.trauma - real * 2.4); if (flash > 0) { flash = Math.max(0, flash - real / fT); fl.style.opacity = flash.toFixed(3); }
    let i = 0; for (let j = sp.length - 1; j >= 0; j--) { const p = sp[j]; p.t += dt; if (p.t >= p.T) { sp.splice(j, 1); continue; } p.v[1] -= p.g * dt; const d = 1 - dt * 2.2; for (let a = 0; a < 3; a++) { p.v[a] *= a === 1 && p.g > 1 ? 1 : d; p.p[a] += p.v[a] * dt; } const k = p.t / p.T; aP.setXYZ(i, ...p.p); aC.setXYZW(i, ...p.c, p.a * (1 - k ** 2.5)); aS.setXYZ(i, lerp(p.s[0], p.s[1], 1 - (1 - k) ** 2) * 2, p.shape === 4 ? Math.atan2(p.v[1], p.v[0] + 1e-4) : p.r + p.w * p.t, p.shape); i++; }
    geo.instanceCount = i; sm.visible = i > 0; if (i) aP.needsUpdate = aC.needsUpdate = aS.needsUpdate = true;
    i = 0; for (let j = ch.length - 1; j >= 0; j--) { const p = ch[j]; p.t += dt; if (p.t >= p.T) { ch.splice(j, 1); continue; } p.v[1] -= 9.8 * dt; for (let a = 0; a < 3; a++) { p.p[a] += p.v[a] * dt; p.r[a] += p.w[a] * dt; } if (p.p[1] < p.y + p.s * 0.2) { p.p[1] = p.y + p.s * 0.2; p.v[1] = Math.abs(p.v[1]) > 0.6 ? -p.v[1] * 0.38 : 0; p.v[0] *= 0.6; p.v[2] *= 0.6; p.w = p.w.map((v) => v * 0.4); } const s = p.s * clamp((p.T - p.t) / 0.5); M4.compose(V.set(...p.p), Q.setFromEuler(E.set(...p.r)), S.set(s, s, s)); cm.setMatrixAt(i, M4); cm.setColorAt(i, C.setRGB(...p.c)); i++; }
    cm.count = i; cm.visible = i > 0; if (i) { cm.instanceMatrix.needsUpdate = true; cm.instanceColor.needsUpdate = true; }
  };
  F.count = () => sp.length + ch.length;
  return F;
}
