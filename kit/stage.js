/* kit/stage.js — путь кадра: сцена → HDR → свечение → цветокоррекция темы → плёнка → sRGB. Качество — ступенями, выбирает kit/pace.js.
   Сцену рисует view.js; здесь только цели отрисовки и проходы. safe — видеокарта без полуплавающих целей: рисуем сразу на экран, без свечения и коррекции. */
import { THREE } from './three.js';
import { WINDOW, BEAM } from './light.js';

/* Лестница: 0 — полное, дальше за шаг меняется одно-два. dpr — предел плотности, ms — сглаживание, sh — раз в сколько кадров обновлять тени (0 — вместо них пятна),
   map — сторона карты теней, bl — слоёв свечения, air — лучи в воздухе, mir — пол и столешницы зеркалят то, что в кадре. Программы от ступени не зависят, поэтому переход не замирает. */
export const RUNGS = [
  { dpr: 2, ms: 4, sh: 1, map: 1024, bl: 6, air: 1, mir: 1 }, { dpr: 1.7, ms: 2, sh: 1, map: 1024, bl: 6, air: 1, mir: 1 }, { dpr: 1.45, ms: 2, sh: 2, map: 1024, bl: 5, air: 1, mir: 0 },
  { dpr: 1.25, ms: 2, sh: 2, map: 512, bl: 5, air: 1, mir: 0 }, { dpr: 1.05, ms: 0, sh: 3, map: 512, bl: 4, air: 1, mir: 0 }, { dpr: 0.85, ms: 0, sh: 0, map: 512, bl: 0, air: 0, mir: 0 },
];
export const LOADS = [1, 2, 3];      // раз в сколько кадров считать позу дальних людей
export const AREA = 1.9e6;           // точек в кадре — больше не рисуем ни на каком экране

/* theme.grade — цвет кадра. film: 0 — нейтральная кривая (мультяшные чистые цвета), 1 — плёнка: с ней приходит PLATE, цвет эталонного стенда.
   При film: 1 экспозиция считается от стенда: 1 — как там, 1.3 — светлее. */
export const GRADE = { exposure: 1, film: 0, contrast: 1, sat: 1, temp: 0, wb: [1, 1, 1], curve: 0, lift: '#000000', gain: '#ffffff', vignette: 0, bloom: 0.3, knee: 1.0, beams: 0.006, grain: 0.008 };
export const PLATE = { exposure: 1, film: 1, contrast: 1, sat: 1.02, temp: 0, wb: [0.98, 0.91, 1.30], curve: 0.42, lift: '#000000', gain: '#ffffff', vignette: 0.34, bloom: 0.10, knee: 1.2, beams: 0.006, grain: 0.018 };
const BASE = 2.9;      // экспозиция стенда

const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const CURVE = `
  vec3 neutral(vec3 c){ float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < .76) return c; float n = 1. - .0576 / (p - .52); c *= n / p; return mix(vec3(n), c, 1. / (.15 * (p - n) + 1.)); }
  vec3 film(vec3 x){ x = mat3(.88, .06, .05, .08, .86, .09, .04, .08, .86) * x; x = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14); return clamp(mat3(1.146, -.078, -.060, -.104, 1.178, -.112, -.042, -.100, 1.172) * x, 0., 1.); }`;

export function createStage({ renderer: R, grade = {}, palette = {} }) {
  const gl = R.getContext(), HF = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float') ? THREE.HalfFloatType : 0, safe = !HF, col = (c) => new THREE.Color(palette[c] ?? c);
  R.outputColorSpace = safe ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace; R.toneMapping = safe ? THREE.NeutralToneMapping : THREE.NoToneMapping; R.autoClear = false; R.info.autoReset = false;
  const QUAD = new THREE.PlaneGeometry(2, 2), pass = (fs, uniforms, extra) => { const m = new THREE.Mesh(QUAD, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, ...extra })); m.frustumCulled = false; return m; };
  const G = { ...GRADE, ...grade }, S = { safe, rung: 0, grade: G, fade: 0, fadeCol: new THREE.Color('#000000'), W: 1, H: 1, glare: { x: 0.5, y: 0.5, k: 0, dim: 0, ax: 0.5, ay: 0.5, mark: 0, col: new THREE.Color(1, 0.85, 0.65) } };
  let maxS = 0; if (!safe) try { maxS = Math.max(0, ...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)); } catch { /* сглаживания нет */ }
  const o = { type: HF || THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }, cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsq = new THREE.Scene();
  const blit = (m, rt) => { fsq.children.length = 0; fsq.children.push(m); R.setRenderTarget(rt); R.render(fsq, cam); };
  const down = pass(`uniform sampler2D t; uniform vec2 px; uniform float first, knee; varying vec2 u;
    vec3 s(vec2 o){ vec3 c = min(texture2D(t, u + o * px).rgb, vec3(24.)); if (first > 1.5) c *= smoothstep(knee * .35, knee * 1.6, max(c.r, max(c.g, c.b))); else if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(knee, knee * 2.4, l); c /= 1. + l * .12; } return c; }
    void main(){ vec3 c = s(vec2(0.)) * .25 + (s(vec2(-1.,-1.)) + s(vec2(1.,-1.)) + s(vec2(-1.,1.)) + s(vec2(1.,1.))) * .125 + (s(vec2(-2.,0.)) + s(vec2(2.,0.)) + s(vec2(0.,-2.)) + s(vec2(0.,2.))) * .0625; gl_FragColor = vec4(c, 1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 }, knee: { value: 1 } });
  const upm = pass(`uniform sampler2D t; uniform vec2 px; uniform float k; varying vec2 u;
    void main(){ vec3 c = texture2D(t, u).rgb * .25 + (texture2D(t, u + px * vec2(1.,0.)).rgb + texture2D(t, u - px * vec2(1.,0.)).rgb + texture2D(t, u + px * vec2(0.,1.)).rgb + texture2D(t, u - px * vec2(0.,1.)).rgb) * .125
      + (texture2D(t, u + px).rgb + texture2D(t, u - px).rgb + texture2D(t, u + px * vec2(1.,-1.)).rgb + texture2D(t, u + px * vec2(-1.,1.)).rgb) * .0625; gl_FragColor = vec4(c * k, 1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0.85 } }, { blending: THREE.AdditiveBlending, transparent: true });
  const final = pass(`uniform sampler2D t, b, a, m; uniform float ex, fi, con, cur, sat, vig, bl, be, mi, fade, time, grain; uniform vec3 wb, lift, gain, fc, gC; uniform vec4 gP, aP; varying vec2 u; ${CURVE}
    vec3 glare(){ if (gP.z < .002) return vec3(0.); vec2 d = (u - gP.xy) * vec2(gP.w, 1.); float r = length(d), a = atan(d.y, d.x), s = pow(.5 + .5 * cos(a * 6. + .7), 26.) + .45 * pow(.5 + .5 * cos(a * 10. + 2.1), 14.) + .3 * pow(.5 + .5 * sin(a * 23. + 1.), 6.), q = (r - .36) / .03, k = gP.z;
      return k * (gC * (5. * exp(-r * r / (.0016 + .006 * k)) + .42 * exp(-r * 5.) + .10 * exp(-r * 1.6)) + mix(gC, vec3(1.), .4) * s * .5 * exp(-r * (9. - 4. * k)) + vec3(.030, .022, .040) * exp(-q * q) * k); }
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec4 s = texture2D(t, u); vec3 c = s.rgb; if (mi > 0.) { vec4 r = texture2D(m, u); c = mix(c, r.rgb / max(r.a, 1e-3), clamp((1. - s.a) * r.a * mi, 0., 1.)); } c += texture2D(a, u).rgb * be;
      if (fi > .5) {
        c = mix(c, texture2D(b, u).rgb, bl) * ex + glare(); vec2 q = (u - .5) * vec2(1.05, 1.); c *= 1. - vig * smoothstep(.16, .62, dot(q, q) * 1.35); c = pow(max(c * wb, vec3(0.)) / .18, vec3(con)) * .18;
        c = film(c * .62); float l = dot(c, vec3(.3, .59, .11)); c = max(mix(vec3(l), c, sat), 0.); c = mix(c, c * c * (3. - 2. * c), cur); c += vec3(-.002, .004, .006) * (1. - l) * (1. - l);
      } else { c += texture2D(b, u).rgb * bl; vec2 q = u - .5; float v = dot(q * vec2(1., .8), q * vec2(1., .8)); c *= 1. - vig * smoothstep(.05, .45, v); c = max((c * ex + glare()) * wb, vec3(0.)); c = pow(c / .18, vec3(con)) * .18; c = neutral(c); float l = dot(c, vec3(.2126, .7152, .0722)); c = max(vec3(0.), mix(vec3(l), c, sat)); }
      if (aP.z > .01) { vec2 d = (u - aP.xy) * vec2(aP.w, 1.); float e = aP.z * exp(-dot(d, d) / .006); c = mix(c, c * vec3(.45, .62, .5) + vec3(.012, .03, .022), clamp(e, 0., 1.) * .75); }      // след от лампы на сетчатке
      float l = dot(c, vec3(.2126, .7152, .0722)); c = c * gain + lift * (1. - l) * (1. - l); c = mix(c, fc, fade);
      gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)) + (h(gl_FragCoord.xy + fract(time) * 91.) - .5) * grain * (1.2 - l), 1.);
    }`, { t: { value: null }, b: { value: null }, a: { value: null }, m: { value: null }, ex: { value: 1 }, fi: { value: 0 }, con: { value: 1 }, cur: { value: 0 }, sat: { value: 1 }, vig: { value: 0 }, bl: { value: 0 }, be: { value: 0 }, mi: { value: 0 }, fade: { value: 0 }, time: { value: 0 }, grain: { value: 0 }, wb: { value: new THREE.Vector3(1, 1, 1) }, lift: { value: new THREE.Color(0) }, gain: { value: new THREE.Color(1, 1, 1) }, fc: { value: S.fadeCol }, gC: { value: S.glare.col }, gP: { value: new THREE.Vector4() }, aP: { value: new THREE.Vector4() } });
  // ---------- проходы, которым нужна глубина: лучи в воздухе и зеркальный пол ----------
  const NOISE = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))', cu = { dT: { value: null }, iv: { value: new THREE.Matrix4() }, vp: { value: new THREE.Matrix4() }, cp: { value: new THREE.Vector3() }, nf: { value: new THREE.Vector2() } }, black = new THREE.DataTexture(new Uint8Array(4), 1, 1); black.needsUpdate = true;
  /* Воздух: солнце из окон — ровными шагами по лучу взгляда; фонарик — там, где взгляд идёт сквозь конус, шаги гуще к самой лампе (иначе у стекла рябит). */
  const airOf = (LU) => pass(`uniform sampler2D dT; uniform mat4 iv; uniform vec3 cp; uniform float aS, aT, tm; varying vec2 u; ${WINDOW} ${BEAM}
    float nz(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
    float puff(vec3 p){ vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); vec2 o = vec2(0., 1.); return mix(mix(mix(nz(i), nz(i + o.yxx), f.x), mix(nz(i + o.xyx), nz(i + o.yyx), f.x), f.y), mix(mix(nz(i + o.xxy), nz(i + o.yxy), f.x), mix(nz(i + o.xyy), nz(i + o.yyy), f.x), f.y), f.z); }
    void main(){ float d = texture2D(dT, u).r; vec4 q = iv * vec4(vec3(u, d) * 2. - 1., 1.); vec3 e = q.xyz / q.w - cp; float R = length(e), L = min(R, 11.), j = ${NOISE}, a = 0.; vec3 r = normalize(e), o = vec3(0.);
      if (aS > 0.) { for (int i = 0; i < 28; i++) a += sunAt(cp + r * L * (float(i) + j) / 28., 1.6); float g = .62, c = dot(r, -sDir), h = (1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5) * .25 + .22; o = sCol * a / 28. * L * h * aS; }
      if (aT > 0.) {
        vec3 w = cp - tAt; float cw = tCone * 1.12, c2 = 1. / (1. + cw * cw), rd = dot(r, tDir), wd = dot(w, tDir), A = rd * rd - c2, B = rd * wd - c2 * dot(r, w), C = wd * wd - c2 * dot(w, w), D = B * B - A * C, t0 = 0., t1 = -1., far = min(R, 14.); bool in0 = wd > 0. && C > 0.;
        if (D > 0.) { float s = sqrt(D), x0 = (-B - s) / A, x1 = (-B + s) / A; if (x0 > x1) { float t = x0; x0 = x1; x1 = t; }
          if (A < 0.) { if (wd + rd * (x0 + x1) * .5 > 0.) { t0 = max(x0, 0.); t1 = min(x1, far); } } else if (rd > 0.) { t0 = max(x1, 0.); t1 = far; } else { t0 = 0.; t1 = min(x0, far); } } else if (in0) t1 = far;
        if (t1 > t0) { float m = clamp(-dot(r, w), t0 - 1., t1 + 1.), D2 = max(length(w + r * -dot(r, w)), .03), m0 = -dot(r, w), A0 = atan((t0 - m0) / D2), A1 = atan((t1 - m0) / D2), s = 0.;
          for (int i = 0; i < 18; i++) { float th = mix(A0, A1, (float(i) + j) / 18.), t = m0 + D2 * tan(th); vec3 p = cp + r * t, l = p - tAt; float k = tShape(normalize(l)); if (k > .004) s += k * tSee(p, 1.) * (.55 + .9 * puff(p * 3.1 + vec3(tm * .11, -tm * .07, tm * .05))) * smoothstep(0., .09, dot(l, tDir)); }
          float g = .5, c = clamp(dot(-r, tDir), -1., 1.), h = (1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5) * .30 + .55; o += tCol * s / 18. * (A1 - A0) / D2 * h * aT; } }
      gl_FragColor = vec4(min(o, vec3(4e3)), 1.); }`, { ...LU, ...cu, aS: { value: 1 }, aT: { value: 0 }, tm: { value: 0 } });
  const mir = pass(`uniform sampler2D a, dT; uniform mat4 iv, vp; uniform vec3 cp; uniform vec2 nf; varying vec2 u; float lin(float d){ return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }
    void main(){ float g = 1. - texture2D(a, u).a; gl_FragColor = vec4(0.); if (g < .015) return; vec4 w = iv * vec4(vec3(u, texture2D(dT, u).r) * 2. - 1., 1.); vec3 P = w.xyz / w.w, V = normalize(P - cp), D = vec3(V.x, -V.y, V.z); float st = .022, t = .008 + st * ${NOISE};
      for (int i = 0; i < 40; i++) { t += st; st *= 1.105; vec4 s = vp * vec4(P + D * t, 1.); vec3 n = s.xyz / s.w * .5 + .5; if (n.x < 0. || n.x > 1. || n.y < 0. || n.y > 1.) return; float z = lin(n.z) - lin(texture2D(dT, n.xy).r); if (z > 0. && z < st * 2.2 + .03) { float lo = t - st, hi = t; for (int k = 0; k < 5; k++) { float m = (lo + hi) * .5; s = vp * vec4(P + D * m, 1.); n = s.xyz / s.w * .5 + .5; if (lin(n.z) > lin(texture2D(dT, n.xy).r)) hi = m; else lo = m; }
        vec2 e = smoothstep(vec2(0.), vec2(.07), n.xy) * smoothstep(vec2(0.), vec2(.07), 1. - n.xy); float k = e.x * e.y * (1. - smoothstep(5., 10., t)); gl_FragColor = vec4(min(texture2D(a, n.xy).rgb, vec3(8.)) * k, k); return; } } }`, { a: { value: null }, ...cu });
  const blur = pass('uniform sampler2D a; uniform vec2 p; varying vec2 u; void main(){ vec4 c = texture2D(a, u) * .2; for (int i = 1; i < 5; i++) { float w = .2 * exp(-float(i * i) / 9.); c += (texture2D(a, u + p * float(i)) + texture2D(a, u - p * float(i))) * w; } gl_FragColor = c / 1.247; }', { a: { value: null }, p: { value: new THREE.Vector2() } });
  const soften = (two, kx, ky) => { const B = blur.material.uniforms; B.a.value = two[0].texture; B.p.value.set(kx / two[0].width, 0); blit(blur, two[1]); B.a.value = two[1].texture; B.p.value.set(0, ky / two[0].height); blit(blur, two[0]); };
  let air = null;

  /** Набор целей под один размер: главный кадр и снимок живут отдельно. */
  function targets(w, h, q) {
    const hdr = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples: Math.min(maxS, q.ms) }), mips = [], pair = (k) => [0, 1].map(() => new THREE.WebGLRenderTarget(Math.max(2, w >> k), Math.max(2, h >> k), o)); let a = w >> 1, b = h >> 1; for (let i = 0; i < Math.max(1, q.bl) && b > 6; i++) { mips.push(new THREE.WebGLRenderTarget(a, b, o)); a >>= 1; b >>= 1; }
    if (q.air || q.mir) hdr.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); const T = { w, h, hdr, mips, bl: q.bl, air: q.air ? pair(2) : null, mir: q.mir ? pair(1) : null };
    T.drop = () => { hdr.depthTexture?.dispose(); hdr.dispose(); [...mips, ...T.air ?? [], ...T.mir ?? []].forEach((m) => m.dispose()); }; return T;
  }
  let main = null, shot = null;
  S.haze = 0.012;      // сколько пыли в луче фонарика
  S.size = (w, h) => { S.W = w; S.H = h; if (safe) return; main?.drop(); main = targets(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), RUNGS[S.rung]); };
  const U = final.material.uniforms, D = down.material.uniforms, P = upm.material.uniforms;
  function finish(T, view, C, LU) {      // view — [x, y, w, h] в точках холста или null: весь; C — камера, LU — свет места
    const lit = LU && (LU.kOn.value > 0 || LU.tCol.value.x > 0), sunny = lit && LU.sCol.value.lengthSq() > 0, film = G.film > 0.5, ex = G.exposure * (film ? BASE : 1); U.a.value = U.m.value = black; U.be.value = U.mi.value = 0;
    if (C && lit && T.hdr.depthTexture) { cu.dT.value = T.hdr.depthTexture; cu.iv.value.multiplyMatrices(C.matrixWorld, C.projectionMatrixInverse); cu.vp.value.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse); cu.cp.value.setFromMatrixPosition(C.matrixWorld); cu.nf.value.set(C.near, C.far);
      const lamp = T.air && LU.tCol.value.x > 0; if (T.air && (sunny && G.beams || lamp)) { air ??= airOf(LU); const A = air.material.uniforms, be = G.beams || 0.006; A.aS.value = sunny && G.beams ? 1 : 0; A.aT.value = lamp ? S.haze / be : 0; A.tm.value = performance.now() / 1000 % 600; blit(air, T.air[0]); soften(T.air, 1, 1); U.a.value = T.air[0].texture; U.be.value = be; }
      if (T.mir) { mir.material.uniforms.a.value = T.hdr.texture; blit(mir, T.mir[0]); soften(T.mir, 0.7, 1.6); U.m.value = T.mir[0].texture; U.mi.value = 1; } }
    if (T.bl) { let src = T.hdr; D.knee.value = G.knee / (film ? ex : 1); P.k.value = film ? 0.9 : 0.85; T.mips.forEach((m, i) => { D.t.value = src.texture; D.first.value = i ? 0 : film ? 2 : 1; D.px.value.set(1 / src.width, 1 / src.height); blit(down, m); src = m; }); for (let i = T.mips.length - 1; i > 0; i--) { P.t.value = T.mips[i].texture; P.px.value.set(1 / T.mips[i].width, 1 / T.mips[i].height); blit(upm, T.mips[i - 1]); } }
    U.t.value = T.hdr.texture; U.b.value = T.mips[0].texture; const g = S.glare, asp = T.w / T.h, eye = C && view === null; U.gP.value.set(g.x, g.y, eye ? g.k : 0, asp); U.aP.value.set(g.ax, g.ay, eye ? Math.min(1, g.mark * 1.3) * Math.max(0, 1 - g.k * 4) : 0, asp); U.ex.value = ex * (eye ? 1 - 0.55 * g.dim : 1); U.fi.value = G.film; U.con.value = G.contrast; U.cur.value = G.curve; U.sat.value = G.sat; U.vig.value = G.vignette; U.bl.value = T.bl ? G.bloom : 0; U.fade.value = S.fade; U.time.value = performance.now() / 1000 % 10; U.grain.value = G.grain;
    U.wb.value.set(G.wb[0] * (1 + G.temp * 0.12), G.wb[1], G.wb[2] * (1 - G.temp * 0.16)); U.lift.value.copy(col(G.lift)); U.gain.value.copy(col(G.gain));
    R.setRenderTarget(null); if (view) { R.setViewport(...view); R.setScissor(...view); R.setScissorTest(true); } blit(final, null); if (view) R.setScissorTest(false);
  }
  /** Кадр: draw() рисует сцены в текущую цель. */
  S.frame = (draw, C, LU) => { R.setRenderTarget(safe ? null : main.hdr); R.clear(); if (safe) R.toneMappingExposure = G.exposure; draw(); if (!safe) finish(main, null, C, LU); };
  /** Снимок w × h точек: готовая картинка ложится в левый нижний угол холста, оттуда её забирают drawImage. */
  S.shoot = (draw, w, h, C, LU) => { const pr = R.getPixelRatio(), box = [0, 0, w / pr, h / pr]; if (safe) { R.setRenderTarget(null); R.setViewport(...box); R.setScissor(...box); R.setScissorTest(true); R.clear(); draw(); R.setScissorTest(false); return; } if (!shot || shot.w !== w || shot.h !== h) { shot?.drop(); shot = targets(w, h, { ms: 4, bl: 6, air: 1, mir: 1 }); } R.setRenderTarget(shot.hdr); R.clear(); draw(); finish(shot, box, C, LU); };
  S.compile = () => { if (safe) return; for (const [m, rt] of [[down, main.mips[0]], [upm, main.mips[0]], [final, null]]) blit(m, rt); };
  /** Маленькая цель того же вида, что кадр: прогретое на ней видеокарта не собирает второй раз. */
  S.like = () => safe ? null : new THREE.WebGLRenderTarget(32, 32, { ...o, depthBuffer: true, samples: main.hdr.samples }); S.half = HF; S.samples = () => safe ? 0 : main.hdr?.samples ?? 0;
  S.set = (r) => { S.rung = Math.max(0, Math.min(RUNGS.length - 1, r)); return RUNGS[S.rung]; };
  return S;
}
