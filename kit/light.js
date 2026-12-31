/* kit/light.js — свет места. Стены, пол и мебель берут запечённую карту освещения; люди, вещи и руки — из объёма проб (сетка 3D-текстур, читается в вершинах);
   хром и мокрое — из снимка самого места. От подвижного на запечённое ложится одна настоящая тень вокруг игрока.
   Одна проба — средняя яркость m0 и направление m1 (на каждый цвет): E/π = m0 · (a + (1 − a)(p + 1) q^p) — свет «сбоку» остаётся сбоку, без чёрных пятен. */
import { THREE } from './three.js';
import { clamp } from './math.js';

export const LIGHT = {
  KEY: 0.55,             // люди: доля направленного света пробы, которую отдаём солнцу с тенью — лицо лепится, рука темнит грудь
  SHADE: 0.62,           // насколько тень человека темнит запечённое
  SPAN: 7,               // м: сторона квадрата вокруг игрока, где лежат настоящие тени
  CELL: 0.5,             // м: шаг сетки, в которую раскладываем пробы
  GRID: [72, 18, 72],    // не больше стольких ячеек
  FILL: 0.55, NEUT: 0.35, // люди: мягкая подсветка от глаз игрока и на сколько увести цветной свет к нейтральному — лицо читается в любом углу
  ENV: 256, MANY: 128,   // px: грань снимка для отражений; когда комнат больше четырёх — поменьше
  FAR: 2.6,              // во сколько раз улица и лампы ярче на снимке: карта их обрезала
};
/* Свет окон: маска проёмов (жалюзи, рамы) на плоскости стекла и направление солнца. Точка в солнце — та, от которой луч назад приходит в светлое место маски. */
/* Точка, где читать пробы: внутри своей комнаты и на клетку от её стен — иначе у двери между залом и кухней подмешивается чужой свет. */
const INSIDE = (own) => own ? 'uniform vec3 kPad; vec3 kIn(vec3 p){ if (kBoxB.x <= kBoxA.x) return p; vec3 h = min(kPad, (kBoxB - kBoxA) * .45), q = clamp(p, kBoxA + h, kBoxB - h); return all(lessThan(abs(q - p), h + .3)) ? q : p; }' : 'vec3 kIn(vec3 p){ return p; }';
export const WINDOW = `uniform sampler2D sMask; uniform vec4 sPl; uniform float sZ; uniform vec3 sDir, sCol, sBoxA, sBoxB;
  float sunAt(vec3 p, float lod){ if (sCol.r + sCol.g + sCol.b <= 0. || any(lessThan(p, sBoxA)) || any(greaterThan(p, sBoxB))) return 0.; float t = (sZ - p.z) / -sDir.z; vec3 q = p - sDir * t; vec2 u = vec2((q.x - sPl.x) / (sPl.y - sPl.x), (sPl.w - q.y) / (sPl.w - sPl.z)), e = step(0., u) * step(u, vec2(1.)); return t < 0. ? 0. : pow(textureLod(sMask, u, lod).r, 2.2) * e.x * e.y; }`;
/* Фонарик: луч считается в самом шейдере, поэтому пятно одинаково ложится на стены, вещи, людей, руки и пыль. Пустая лампа (tCol = 0) не стоит ничего.
   tCone — тангенс половины угла пятна; tSoft — насколько близкое не выбеливается (глаз привыкает); tBnc, tHit, tNor — отсвет от того, куда попал. */
export const BEAM = `uniform vec3 tCol, tAt, tDir, tBnc, tHit, tNor; uniform float tCone, tSoft; uniform mat4 tMat; uniform highp sampler2DShadow tMap;
  float tShape(vec3 l){ float c = dot(l, tDir); if (c < .7) return 0.; float q = sqrt(max(1. - c * c, 0.)) / c / tCone, r = (q - .84) / .075; return exp(-q * q * 11.) + .30 * (1. - smoothstep(.70, 1.04, q)) + .085 * exp(-r * r) + .03 * (1. - smoothstep(1., 1.85, q)); }
  float tSee(vec3 p, float lod){ vec4 s = tMat * vec4(p, 1.); if (s.w <= 0.) return 0.; vec3 q = s.xyz / s.w; if (any(lessThan(q.xy, vec2(0.))) || any(greaterThan(q.xy, vec2(1.)))) return 0.; q.z -= .0006 / s.w; if (lod > 0.) return texture(tMap, q); float e = .0016, v = 0.; v += texture(tMap, q + vec3(e, e * .4, 0.)); v += texture(tMap, q + vec3(-e * .4, e, 0.)); v += texture(tMap, q + vec3(-e, -e * .4, 0.)); v += texture(tMap, q + vec3(e * .4, -e, 0.)); return (v + texture(tMap, q)) * .2; }
  vec3 tBounce(vec3 p, vec3 n){ vec3 v = p - tHit; float d2 = dot(v, v) + .02; v /= sqrt(d2); return tBnc * max(dot(v, tNor), 0.) * max(.25 - .75 * dot(n, v), 0.) / (d2 + .35); }`;
const VPARS = (own) => `
  uniform highp sampler3D kP0, kP1, kP2; uniform vec3 kMin, kInv, kBoxA, kBoxB; varying vec4 kR, kG, kB; varying vec3 kW; ${INSIDE(own)}`;
const VMAIN = (st) => `
  { vec4 kw = vec4(transformed, 1.0); vec3 kn = objectNormal;
  #ifdef USE_INSTANCING
    kw = instanceMatrix * kw;
  #endif
  #ifdef USE_BATCHING
    kw = batchingMatrix * kw; kn = mat3(batchingMatrix) * kn;
  #endif
  kW = (modelMatrix * kw).xyz; ${st ? '' : 'kn = normalize(mat3(modelMatrix) * kn); vec3 ku = (kIn(kW + kn * 0.06) - kMin) * kInv; kR = texture(kP0, ku); kG = texture(kP1, ku); kB = texture(kP2, ku);'} }`;
const FPARS = (st, own) => `
  uniform float kOn, kKey, kShade, kEnvL, kFill, kNeut; uniform vec3 kDir, kTint, kBoxA, kBoxB, kBoxAt; varying vec3 kW; ${WINDOW} ${BEAM} ${st ? INSIDE(own) : ''}
  ${st ? 'uniform highp sampler3D kP0, kP1, kP2; uniform vec3 kMin, kInv; vec4 kR, kG, kB; void kProbe(vec3 p){ vec3 u = (p - kMin) * kInv; kR = texture(kP0, u); kG = texture(kP1, u); kB = texture(kP2, u); }' : 'varying vec4 kR, kG, kB;'}
  const vec3 kLum = vec3(.3, .6, .1);
  float kLobe(vec4 s, vec3 n, float cut){ float l = length(s.yzw), m0 = max(s.x - l * cut, 1e-5), l1 = l * (1. - cut), r = min(l1 / m0, .98), q = .5 + .5 * dot(n, s.yzw / max(l, 1e-6)), p = 1. + 2. * r, a = (1. - r) / (1. + r); return m0 * (a + (1. - a) * (p + 1.) * pow(max(q, 0.), p)); }
  vec3 kIrr(vec3 n, float cut){ return vec3(kLobe(kR, n, cut), kLobe(kG, n, cut), kLobe(kB, n, cut)); }
  vec3 kSoft(vec3 c, float top){ float l = max(max(c.r, c.g), c.b); return c * (l > top ? (top + (l - top) / (1. + (l - top) / top)) / l : 1.); }      // лежит в солнечном пятне — светлее, но не выбелен
  vec3 kKeyCol(){ return PI * kSoft(4. * kKey * max(vec3(dot(kR.yzw, kDir), dot(kG.yzw, kDir), dot(kB.yzw, kDir)), vec3(0.)), .6); }
  vec3 kBox(vec3 d){ if (kBoxB.x <= kBoxA.x) return d; vec3 m = max((kBoxB - kW) / d, (kBoxA - kW) / d); return kW + d * max(min(m.x, min(m.y, m.z)), 0.) - kBoxAt; }`;      // отражение с поправкой на стены: луч упирается в коробку комнаты, а не в бесконечность

// добавки к карте: одноцветные слои по три в картинке, цвет и сила — числом
const ADDS = (n) => n ? `uniform sampler2D ${Array.from({ length: n }, (_, i) => 'kAdd' + i).join(', ')}; uniform vec3 kAddC[${n * 3}]; vec3 kAdds(vec2 u){ vec3 s = vec3(0.), a; ${Array.from({ length: n }, (_, i) => `a = pow(texture2D(kAdd${i}, u).rgb, vec3(2.2)); s += a.r * kAddC[${i * 3}] + a.g * kAddC[${i * 3 + 1}] + a.b * kAddC[${i * 3 + 2}];`).join(' ')} return s; }` : 'vec3 kAdds(vec2 u){ return vec3(0.); }';
const tri = (f) => [0, 1, 2].map(f);
export function createLight({ renderer, scene, front }) {
  const empty = (() => { const t = new THREE.Data3DTexture(new Uint16Array(4), 1, 1, 1); t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat; t.needsUpdate = true; return t; })(), white = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })();
  const V = (...a) => new THREE.Vector3(...a), box = () => ({ kBoxA: { value: V() }, kBoxB: { value: V() }, kBoxAt: { value: V() } });
  const U = { kP0: { value: empty }, kP1: { value: empty }, kP2: { value: empty }, kMin: { value: V() }, kInv: { value: V() }, kPad: { value: V() }, kOn: { value: 0 }, kKey: { value: LIGHT.KEY }, kShade: { value: LIGHT.SHADE }, kEnvL: { value: 1 }, kFill: { value: LIGHT.FILL }, kNeut: { value: LIGHT.NEUT }, kDir: { value: V(0, 1, 0) }, kTint: { value: new THREE.Color(0.55, 0.5, 0.62) },
    sMask: { value: white }, sPl: { value: new THREE.Vector4(0, 1, 0, 1) }, sZ: { value: 0 }, sDir: { value: V(0, -1, -0.01) }, sCol: { value: V() }, sBoxA: { value: V() }, sBoxB: { value: V() },
    tCol: { value: V() }, tAt: { value: V() }, tDir: { value: V(0, 0, 1) }, tBnc: { value: V() }, tHit: { value: V() }, tNor: { value: V(0, 1, 0) }, tCone: { value: 0.3 }, tSoft: { value: 1.3 }, tMat: { value: new THREE.Matrix4() }, tMap: { value: null } };
  { const rt = new THREE.WebGLRenderTarget(4, 4), d = rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; const was = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.clear(); renderer.setRenderTarget(was); U.tMap.value = d; U.tNone = { value: d }; }      // пока фонаря нет — чистая карта глубины: с пустым местом видеокарта молча пропускает всё, что её читает
  /* Мест может быть несколько сразу: дом, двор, крыша. У каждого свои пробы, солнце и комнаты (own). Материал комнаты читает своё место; руки, живот, люди, воздух и пыль — то, где игрок (U). */
  const OWN = ['kP0', 'kP1', 'kP2', 'kMin', 'kInv', 'kPad', 'kEnvL', 'sMask', 'sPl', 'sZ', 'sDir', 'sCol', 'sBoxA', 'sBoxB'], own = () => ({ kP0: { value: empty }, kP1: { value: empty }, kP2: { value: empty }, kMin: { value: V() }, kInv: { value: V() }, kPad: { value: V() }, kEnvL: { value: 1 }, sMask: { value: white }, sPl: { value: new THREE.Vector4(0, 1, 0, 1) }, sZ: { value: 0 }, sDir: { value: V(0, -1, -0.01) }, sCol: { value: V() }, sBoxA: { value: V() }, sBoxB: { value: V() } });
  const L = { U, vol: null, on: false, rooms: new Map(), places: new Map(), cur: null }, here = box();
  /** Место в списке света: { id, U, vol, rooms, on }. */
  L.place = (id = 'main') => { let p = L.places.get(id); if (!p) { L.places.set(id, p = { id, U: own(), vol: null, rooms: new Map(), on: true }); L.cur ??= p; } return p; };
  const enter = (p) => { L.cur = p; L.vol = p.vol; for (const k of OWN) U[k].value = p.U[k].value; }, synced = (p) => { if (p === L.cur) enter(p); };
  const chunk = THREE.ShaderChunk, begin = chunk.lights_fragment_begin, d0 = begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), d1 = begin.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  const DIR = begin.slice(d0, d1), dirCol = (c) => begin.replace(DIR, DIR.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );\n\t\tif (kOn > .5 && UNROLLED_LOOP_INDEX == 0) directLight.color = ${c};`)), still = begin.replace(DIR, '');
  const envPars = chunk.envmap_physical_pars_fragment.replace('envMapRotation * reflectVec, roughness', 'normalize(kBox(reflectVec)), roughness');
  const spec = '\n#if defined( USE_ENVMAP ) && defined( STANDARD )\n radiance += min(getIBLRadiance(geometryViewDir, geometryNormal, material.roughness), vec3(40.)) * kOcc;\n#ifdef USE_CLEARCOAT\n clearcoatRadiance += getIBLRadiance(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness) * kOcc;\n#endif\n#endif\n';
  const sunBit = (add) => `{ float k_ = sunAt(kW, 0.); if (k_ > .01) { IncidentLight d_; d_.direction = normalize((viewMatrix * vec4(-sDir, 0.)).xyz); d_.visible = true; d_.color = sCol * k_; ReflectedLight r_ = ReflectedLight(vec3(0.), vec3(0.), vec3(0.), vec3(0.)); RE_Direct(d_, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, r_); ${add} } }`;
  const beam = (n, dif, spc) => `if (tCol.r + tCol.g + tCol.b > 0.) { vec3 tn_ = ${n}, l_ = tAt - kW; float d2_ = dot(l_, l_); l_ /= sqrt(d2_); float k_ = tShape(-l_); if (k_ > .001) k_ *= tSee(kW + tn_ * .012, 0.); if (k_ > .001) { IncidentLight d_; d_.direction = normalize((viewMatrix * vec4(l_, 0.)).xyz); d_.visible = true; d_.color = tCol * k_ / (d2_ + tSoft); ReflectedLight r_ = ReflectedLight(vec3(0.), vec3(0.), vec3(0.), vec3(0.)); RE_Direct(d_, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, r_); reflectedLight.directDiffuse += r_.directDiffuse * ${dif}; reflectedLight.directSpecular += min(r_.directSpecular * ${spc}, vec3(12.)); } irradiance += tBounce(kW, tn_); }`;
  const NW = 'vec3 kN = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix);';
  // неподвижное: карта освещения, рельеф поворачивает её по пробам; отражение глохнет там, где карта тёмная
  const STATIC = `${NW} vec3 kG0 = transformNormalByInverseViewMatrix(nonPerturbedNormal, viewMatrix); kProbe(kIn(kW + kG0 * .15));
    vec3 kLm = pow(texture2D(lightMap, vLightMapUv).rgb, vec3(2.2)) * lightMapIntensity + kAdds(vLightMapUv); float kLl = dot(kLm, kLum); kLm *= mix(kTint * (1. - kShade), vec3(1.), getShadowMask());
    irradiance += PI * kLm * clamp(kIrr(kN, 0.) / max(kIrr(kG0, 0.), vec3(1e-4)), vec3(.5), vec3(1.8));
    float kPl = dot(vec3(kR.x, kG.x, kB.x), kLum), kOcc = mix(clamp(kPl / kEnvL, .35, 1.3) * mix(mix(.72, 1., clamp(kLl / max(kPl, 1e-4) * 1.6, 0., 1.)), 1., metalnessFactor), clamp(kLl / kEnvL, .10, 1.5), smoothstep(.18, .5, material.roughness)); ${spec}
    ${sunBit('reflectedLight.directSpecular += r_.directSpecular * smoothstep(.35, 1.2, kLl);')} ${beam('kG0', '1.', '1.')}`;
  // подвижное: пробы, а в солнечном луче — само солнце через щели жалюзи
  const MOVING = (man) => `if (kOn > .5) { ${NW} vec3 kAmb = kIrr(kN, ${man ? 'kKey' : '0.'});
    ${man ? 'float kl = dot(vec3(kR.x, kG.x, kB.x), kLum); kAmb = kSoft(mix(kAmb, vec3(dot(kAmb, kLum)), kNeut), .5); kAmb += kFill * kSoft(mix(vec3(kR.x, kG.x, kB.x), vec3(kl), .6), .3) * pow(.5 + .5 * dot(geometryNormal, normalize(geometryViewDir + vec3(.25, .45, 0.))), 1.5);' : ''}
    irradiance += PI * kAmb; float kOcc = clamp(dot(vec3(kR.x, kG.x, kB.x), kLum) / kEnvL, .15, 1.5); ${spec}
    ${sunBit(`reflectedLight.directSpecular += r_.directSpecular * ${man ? '.3' : '.6'}; reflectedLight.directDiffuse += r_.directDiffuse * ${man ? '.45' : '.7'};`)} }
    #if defined( USE_ENVMAP ) && defined( STANDARD )
    else radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);
    #endif
    ${beam('transformNormalByInverseViewMatrix(geometryNormal, viewMatrix)', '1.', man ? '.35' : '.8')}`;
  // пол и столешницы пишут в прозрачность кадра, насколько они зеркалят: по ней stage.js рисует отражение того, что в кадре
  const MIRROR = `#include <opaque_fragment>
    { float z_ = mix(.04, .72, metalnessFactor); z_ += (1. - z_) * pow(1. - saturate(dot(geometryNormal, geometryViewDir)), 5.); gl_FragColor.a = 1. - smoothstep(.93, .985, kG0.y) * z_ * (1. - smoothstep(.16, .55, material.roughness)); }`;
  const GLASSY = 'float fr_ = pow(1. - saturate(dot(geometryNormal, geometryViewDir)), 2.5), al_ = clamp(diffuseColor.a + fr_ * .28, 0., 1.); gl_FragColor = vec4(totalDiffuse * al_ + totalSpecular + totalEmissiveRadiance, al_);';
  /** Научить материал свету места. kind: 'dyn' — вещи, руки: пробы и солнце из окна; 'actor' — люди: ещё тень и подсветка лица; 'static' — карта освещения; 'glass' — блики не гаснут вместе с прозрачностью.
      room — запись L.room(id): своё отражение; без неё действует комната, где стоит игрок. */
  const homes = new WeakMap(); L.homeOf = (m) => homes.get(m) ?? null;      // чья комната у материала
  L.teach = (m, kind = 'dyn', room = null) => {
    if (m.userData.lit) return m; m.userData.lit = kind; const was = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m), adds = m.userData.adds, na = adds?.tex.length ?? 0, st = kind === 'static', man = kind === 'actor', B = room?.U ?? here;
    if (room) { room.mats.add(m); homes.set(m, room); m.envMap = room.env ?? dummy(); }
    m.onBeforeCompile = (s, r) => {
      was?.call(m, s, r); Object.assign(s.uniforms, U, B); if (na) { adds.tex.forEach((t, i) => { s.uniforms['kAdd' + i] = { value: t }; }); s.uniforms.kAddC = { value: adds.cols }; }
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VPARS(!!room)).replace('#include <project_vertex>', '#include <project_vertex>' + VMAIN(st));
      let f = s.fragmentShader.replace('#include <common>', '#include <common>' + FPARS(st, !!room) + (st ? ADDS(na) : '')).replace('#include <envmap_physical_pars_fragment>', envPars);
      if (st) f = f.replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>').replace('#include <lights_fragment_begin>', still).replace('#include <lights_fragment_maps>', STATIC).replace('#include <opaque_fragment>', MIRROR);
      else f = f.replace('#include <lights_fragment_begin>', dirCol(man ? 'kKeyCol()' : 'vec3(0.)')).replace('#include <lights_fragment_maps>', MOVING(man));
      if (kind === 'glass') f = f.replace('#include <opaque_fragment>', GLASSY).replace('#include <premultiplied_alpha_fragment>', '');
      s.fragmentShader = st || kind === 'glass' || man ? f.replace('#include <dithering_fragment>', 'gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(60.));') : f;
    };
    m.customProgramCacheKey = () => (key ? key() : '') + '|kit-' + kind + (room ? '+' : '') + na; m.needsUpdate = true; return m;
  };

  /** Пробы → сетка. probes: [{ at: [x, y, z], m0: [r, g, b], m1: [[x, y, z] × rgb] }]; see(a, b) — видно ли: свет не должен течь сквозь стену. */
  L.setProbes = (probes, o = {}) => { const it = fill(probes, o); while (!it.next().done); };
  /** То же, но по кусочку: чтобы место грузилось на ходу без рывка. rest — что ждать между кусками. */
  L.setProbesSlow = async (probes, o, rest) => { const it = fill(probes, o); let t = performance.now(); while (!it.next().done) if (performance.now() - t > 5) { await rest(); t = performance.now(); } };
  function* fill(probes, { min, max, see, place: pl = L.place() } = {}) { const U = pl.U;
    const lo = min ?? [0, 1, 2].map((k) => Math.min(...probes.map((p) => p.at[k]))), hi = max ?? [0, 1, 2].map((k) => Math.max(...probes.map((p) => p.at[k]))), n = [0, 1, 2].map((k) => clamp(Math.ceil((hi[k] - lo[k]) / LIGHT.CELL) + 1, 2, LIGHT.GRID[k])), N = n[0] * n[1] * n[2], names = [...new Set(probes.flatMap((p) => Object.keys(p.add ?? {})))], LY = new Map(names.map((k) => [k, { ix: [], v: [] }])), base = names.length ? tri(() => new Float32Array(N * 4)) : null, tex = [0, 1, 2].map(() => new Uint16Array(N * 4)), H = THREE.DataUtils.toHalfFloat, near = probes.map(() => 0);
    for (let z = 0, i = 0; z < n[2]; z++) { yield; for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++, i++) {
      const p = [x, y, z].map((v, k) => lo[k] + (hi[k] - lo[k]) * v / (n[k] - 1)); probes.forEach((q, j) => { near[j] = (q.at[0] - p[0]) ** 2 + ((q.at[1] - p[1]) * 1.3) ** 2 + (q.at[2] - p[2]) ** 2; });
      const by = []; for (let j = 0; j < near.length; j++) { let k = by.length; while (k > 0 && near[by[k - 1]] > near[j]) k--; if (k < 8) { by.splice(k, 0, j); if (by.length > 8) by.pop(); } } const home = inRoom(p, pl); let use = see ? by.filter((j) => (home && inRoom(probes[j].at, pl) === home) || see(probes[j].at, p)) : by; if (!use.length) use = by.slice(0, 1); use = use.slice(0, 5); let sum = 0; const v = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
      for (const j of use) { const w = 1 / (near[j] ** 1.5 + 1e-4); sum += w; for (let c = 0; c < 3; c++) { v[c][0] += probes[j].m0[c] * w; for (let k = 0; k < 3; k++) v[c][k + 1] += probes[j].m1[c][k] * w; } }
      for (let c = 0; c < 3; c++) for (let k = 0; k < 4; k++) { const q = clamp(v[c][k] / sum, -6e4, 6e4); tex[c][i * 4 + k] = H(q); if (base) base[c][i * 4 + k] = q; }
      for (const [k, o] of LY) { const a = [0, 0, 0, 0]; let any = false; for (const j of use) { const q = probes[j].add?.[k]; if (!q) continue; any = true; const w = 1 / (near[j] ** 1.5 + 1e-4) / sum; for (let e = 0; e < 4; e++) a[e] += q[e] * w; } if (any && a[0] > 1e-5) { o.ix.push(i); o.v.push(...a); } }
    } }
    pl.vol?.tex.forEach((t) => t.dispose()); const T = tex.map((d) => { const t = new THREE.Data3DTexture(d, ...n); t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; });
    pl.vol = { n, lo, hi, tex: T, data: tex, base, layers: LY, probes }; [U.kP0.value, U.kP1.value, U.kP2.value] = T; U.kMin.value.set(...lo.map((v, k) => v - (hi[k] - lo[k]) / (n[k] - 1) / 2)); U.kPad.value.set(...lo.map((v, k) => (hi[k] - lo[k]) / (n[k] - 1))); U.kInv.value.set(...lo.map((v, k) => 1 / ((hi[k] - lo[k]) * n[k] / (n[k] - 1)))); L.on = true; L.U.kOn.value = 1;
    L.usual(null, pl); synced(pl);
  }
  /** Обычная яркость места: ярче неё отражение в полную силу, темнее — глохнет. now — Map: слой → [r, g, b] с силой. */
  L.usual = (now, pl = L.cur) => { const w = (c) => c[0] * .3 + c[1] * .6 + c[2] * .1, l = pl.vol.probes.map((p) => { let s = w(p.m0); if (now) for (const k in p.add) { const c = now.get(k); if (c) s += w(c) * p.add[k][0]; } return s; }).sort((a, b) => a - b); pl.U.kEnvL.value = Math.max(1e-3, l[l.length >> 1]); synced(pl); };
  /** Пересчитать сетку проб под нынешние слои: люди и вещи видят, что лампу включили. */
  L.relight = (now, pl = L.cur) => {
    const v = pl.vol; if (!v?.base) return; v.all ??= Uint32Array.from(new Set([...v.layers.values()].flatMap((o) => o.ix))); v.sum ??= tri(() => new Float32Array(v.base[0].length)); const H = THREE.DataUtils.toHalfFloat;
    for (let c = 0; c < 3; c++) {
      const S = v.sum[c], B = v.base[c], D = v.data[c]; for (const i of v.all) { const j = i * 4; S[j] = B[j]; S[j + 1] = B[j + 1]; S[j + 2] = B[j + 2]; S[j + 3] = B[j + 3]; }
      for (const [k, o] of v.layers) { const q = now.get(k)?.[c] ?? 0; if (q < 1e-4) continue; for (let n = 0; n < o.ix.length; n++) { const j = o.ix[n] * 4, m = n * 4; S[j] += o.v[m] * q; S[j + 1] += o.v[m + 1] * q; S[j + 2] += o.v[m + 2] * q; S[j + 3] += o.v[m + 3] * q; } }
      for (const i of v.all) for (let j = i * 4; j < i * 4 + 4; j++) D[j] = H(Math.max(-6e4, Math.min(6e4, S[j]))); v.tex[c].needsUpdate = true;
    }
  };
  /** Свет в точке: { m0: [r, g, b], m1: [[x, y, z] × rgb], lum, dir }. */
  L.at = (p, v = L.vol) => {
    if (!v) return null; const f = [0, 1, 2].map((k) => clamp((p[k] - v.lo[k]) / (v.hi[k] - v.lo[k]) * (v.n[k] - 1), 0, v.n[k] - 1 - 1e-4)), b = f.map(Math.floor), F = THREE.DataUtils.fromHalfFloat, out = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    for (let q = 0; q < 8; q++) { const o = [q & 1, q >> 1 & 1, q >> 2], w = o.reduce((s, e, k) => s * (e ? f[k] - b[k] : 1 - f[k] + b[k]), 1), i = ((b[2] + o[2]) * v.n[1] + b[1] + o[1]) * v.n[0] + b[0] + o[0]; for (let c = 0; c < 3; c++) for (let k = 0; k < 4; k++) out[c][k] += F(v.data[c][i * 4 + k]) * w; }
    const W = [0.3, 0.6, 0.1], d = [1, 2, 3].map((k) => out.reduce((s, o, c) => s + o[k] * W[c], 0)), l = Math.hypot(...d) || 1; return { m0: out.map((o) => o[0]), m1: out.map((o) => o.slice(1)), lum: out.reduce((s, o, c) => s + o[0] * W[c], 0), dir: d.map((x) => x / l), focus: l };
  };

  // ---------- солнце с тенью: идёт за игроком, направление берёт из проб ----------
  const sun = L.sun = new THREE.DirectionalLight(0xffffff, 1), T = sun.target, sc = sun.shadow; sun.visible = false; scene.add(sun, T); const sunF = L.sunF = new THREE.DirectionalLight(0xffffff, 1); sunF.visible = false; front.add(sunF, sunF.target);
  sun.castShadow = true; sc.mapSize.set(1024, 1024); sc.camera.left = sc.camera.bottom = -LIGHT.SPAN / 2; sc.camera.right = sc.camera.top = LIGHT.SPAN / 2; sc.camera.near = 0.5; sc.camera.far = 14; sc.bias = -0.0012; sc.normalBias = 0.012; sc.radius = 3;
  const dir = V().set(0.2, 1, 0.3), want = V(), c = V(), t0 = V();
  /** Раз в кадр: куда светит и где лежит квадрат тени. ahead — точка перед игроком. */
  L.frame = (pos, look, dt) => {
    if (!L.on) return; pickRoom(pos); if (!L.vol) return; const a = L.at([pos[0], pos[1] + 1.2, pos[2]]); want.set(...a.dir); want.y = Math.max(want.y, 0.55); want.normalize(); dir.lerp(want, L.ready ? 1 - Math.exp(-dt * 1.6) : 1).normalize(); L.ready = true; U.kDir.value.copy(dir);
    // сдвиг ровно на точку карты: иначе край тени дрожит при ходьбе
    c.set(pos[0] + look[0] * LIGHT.SPAN * 0.3, pos[1] + 0.6, pos[2] + look[2] * LIGHT.SPAN * 0.3); const px = LIGHT.SPAN / sc.mapSize.x; sun.position.copy(c).addScaledVector(dir, 7); T.position.copy(c); sun.updateMatrixWorld(); T.updateMatrixWorld(); sc.camera.position.copy(sun.position); sc.camera.lookAt(T.position); sc.camera.updateMatrixWorld();
    t0.copy(c).applyMatrix4(sc.camera.matrixWorldInverse.copy(sc.camera.matrixWorld).invert()); const m = V().setFromMatrixColumn(sc.camera.matrixWorld, 0), n = V().setFromMatrixColumn(sc.camera.matrixWorld, 1), u = c.dot(m), v = c.dot(n); c.addScaledVector(m, Math.round(u / px) * px - u).addScaledVector(n, Math.round(v / px) * px - v); sun.position.copy(c).addScaledVector(dir, 7); T.position.copy(c); sunF.position.copy(dir);
  };
  L.shadowMap = (size) => { if (sc.mapSize.x === size) return; sc.mapSize.set(size, size); sc.map?.dispose(); sc.map = null; };

  /** Солнце в окнах из place.json: { dir, color, power, mask: { plane: { z, x: [от, до], y: [от, до] } } } и картинка проёмов. */
  L.setSun = (o, mask, pl = L.place()) => {
    const U = pl.U; if (!o || !mask) { U.sCol.value.setScalar(0); synced(pl); return; } mask.generateMipmaps = true; mask.minFilter = THREE.LinearMipmapLinearFilter; const p = o.mask.plane; const r = L.roomAt([(p.x[0] + p.x[1]) / 2, (p.y[0] + p.y[1]) / 2, p.z], pl); U.sBoxA.value.set(...(r?.box?.[0] ?? [-1e3, -1e3, -1e3])).addScalar(-0.06); U.sBoxB.value.set(...(r?.box?.[1] ?? [1e3, 1e3, 1e3])).addScalar(0.06); U.sMask.value = mask; U.sPl.value.set(p.x[0], p.x[1], p.y[0], p.y[1]); U.sZ.value = p.z; U.sDir.value.set(...o.dir); U.sCol.value.set(...o.color).multiplyScalar(o.power); synced(pl);
  };

  // ---------- отражения: снимки места изнутри, по одному на комнату ----------
  let pm = null, none = null, px = 0; const PM = () => pm ??= new THREE.PMREMGenerator(renderer), size = () => px ||= L.rooms.size > 4 ? LIGHT.MANY : LIGHT.ENV;      // размер один на всю игру: от него зависят программы
  const dummy = () => none ??= PM().fromScene(new THREE.Scene(), 0, 0.05, 10, { size: size() }).texture;      // пока снимка нет — чёрный того же размера: программы собираются один раз
  /** Комнаты места: [{ id, at — откуда снимать, min, max — коробка для поправки }]. Без коробки — улица. Имя комнаты — одно на все места; занято — «место/имя». */
  L.setRooms = (list, pl = L.place()) => {
    for (const r of pl.rooms.values()) { shots.get(r)?.dispose(); shots.delete(r); L.rooms.delete(r.key); } pl.rooms.clear();
    for (const r of list) { const o = { id: r.id, key: L.rooms.has(r.id) ? pl.id + '/' + r.id : r.id, pl, at: r.at, box: r.min ? [r.min, r.max] : null, near: r.near ?? null, U: { ...pl.U, ...box() }, mats: new Set(), env: null, show: true, dirty: true }; o.U.kBoxAt.value.set(...r.at); if (o.box) { o.U.kBoxA.value.set(...r.min); o.U.kBoxB.value.set(...r.max); } pl.rooms.set(r.id, o); L.rooms.set(o.key, o); } L.here = null; size();
  };
  L.dropPlace = (id) => { const p = L.places.get(id); if (!p) return; L.setRooms([], p); p.vol?.tex.forEach((t) => t.dispose()); L.places.delete(id); if (L.cur === p) enter([...L.places.values()].find((x) => x.on) ?? L.place()); };
  const off = (r, p) => r.box ? Math.hypot(...p.map((v, k) => Math.max(0, r.box[0][k] - v, v - r.box[1][k]))) : 1e3 + (r.near ? Math.hypot(...p.map((v, k) => Math.max(0, r.near[0][k] - v, v - r.near[1][k]))) : 0) + Math.hypot(...p.map((v, k) => v - r.at[k])) * 0.01;
  const vol = (r) => [0, 1, 2].reduce((v, k) => v * (r.box[1][k] - r.box[0][k]), 1), list = (pl) => pl ? pl.rooms.values() : [...L.rooms.values()].filter((r) => r.pl.on);
  const inRoom = (p, pl) => { let b = null; for (const r of list(pl)) if (r.box && off(r, p) === 0 && (!b || vol(r) < vol(b))) b = r; return b; };      // чулан внутри прихожей: берём меньшую
  /** Комната, где лежит точка; keep — прежняя: пока точка не отошла от неё на 0,4 м, остаётся она. */
  L.roomNear = (p, keep) => keep?.box && keep.pl.on && off(keep, p) < 0.4 ? (inRoom(p) ?? keep) : L.roomAt(p);
  /** Комната, где лежит точка: внутри коробки или ближайшая. pl — искать только в этом месте. */
  L.roomAt = (p, pl) => { const inside = inRoom(p, pl); if (inside) return inside; let best = null, d = 1e9; for (const r of list(pl)) { const e = off(r, p), tie = r.box && best?.box && Math.abs(e - d) < 0.08; if (tie ? vol(r) > vol(best) : e < d) { d = e; best = r; } } return best; };      // дверь в стене — ничья: берём комнату побольше
  /** Место, в чьей комнате лежит точка (спрятанные тоже): { id, on } или null — на улице. */
  L.placeOf = (p) => { let b = null, d = 0.6; for (const r of L.rooms.values()) if (r.box) { const e = off(r, p); if (e < d || e === d && b && vol(r) < vol(b)) { d = e; b = r; } } return b?.pl ?? null; };
  /** Все комнаты ближе d метров от точки: вещь в проёме видна из обеих. */
  L.roomsBy = (p, d = 0.3) => list().filter((r) => r.box && off(r, p) <= d);
  const shots = new Map();
  /** Переснять отражения комнат. hide — что убрать из снимка; far — материалы улицы и ламп; before(r) — показать то, что видно из комнаты r. twice — в два прохода: во втором металл видит уже освещённую комнату. */
  L.capture = (rooms, { hide = [], far = [], before = null, twice = false } = {}) => {
    if (!rooms.length) return; const vis = hide.map((o) => o.visible); hide.forEach((o) => { o.visible = false; }); far.forEach((m) => m.color.multiplyScalar(LIGHT.FAR)); const rt = renderer.getRenderTarget(), auto = renderer.shadowMap.needsUpdate;
    for (let k = 0; k < (twice ? 2 : 1); k++) { renderer.shadowMap.needsUpdate = true; const now = rooms.map((r) => { before?.(r); return PM().fromScene(scene, 0, 0.05, 200, { size: size(), position: V(...r.at) }); }); rooms.forEach((r, i) => { shots.get(r)?.dispose(); shots.set(r, now[i]); r.env = now[i].texture; r.dirty = false; for (const m of r.mats) m.envMap = r.env; if (L.here === r) L.here = null; }); }      // без карты теней видеокарта молча пропускает всё, что её читает
    renderer.shadowMap.needsUpdate = auto || true; renderer.setRenderTarget(rt); far.forEach((m) => m.color.multiplyScalar(1 / LIGHT.FAR)); hide.forEach((o, i) => { o.visible = vis[i]; });
  };
  const pickRoom = (p) => {
    if (!L.rooms.size) return; const r = L.roomAt(p); if (L.here && L.here.pl.on && r !== L.here && off(L.here, p) < 0.4 && off(r, p) > 0) return; if (r === L.here || !r) return; if (r.pl !== L.cur) enter(r.pl); if (!r.env) return; L.here = r;
    scene.environment = front.environment = r.env; for (const k of ['kBoxA', 'kBoxB', 'kBoxAt']) here[k].value.copy(r.U[k].value);
  };
  return L;
}
