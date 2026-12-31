/* kit/view.js — картинка: рендерер, свет, материал «мягкий пластик», запечённые тени в углах, пятна под предметами,
   белый контур цели, снимок. Состояние мира только читает. */
import { THREE } from './three.js';
import { DEG, clamp, lerp, ease, smooth, mix, add, sub, mul, dist, qSlerp, qRot, qMul, qEuler, qAxis, dirOf, norm } from './math.js';
import { rgb, build } from './shapes.js';
import { makeLens } from './lens.js';
import { createStage, PLATE, RUNGS, LOADS, AREA } from './stage.js';
import { createPace, guess } from './pace.js';
import { createLight } from './light.js';
import { createModels } from './models.js';
import { casters, propShade } from './shade.js';
import { createRooms, ROOMS } from './rooms.js';
import { createBatches } from './batch.js';
import { createLayers } from './layers.js';

export const LOOK = {
  FOV: 58,                         // градусов по вертикали
  NEAR: 0.04, FAR: 140,
  AO_RAYS: 14, AO_DIST: 1.15, AO: 0.85,      // лучей на вершину, м, сила затемнения углов
  OUTLINE: 3.2,                    // px: белый контур цели
  MODELS: 240,                     // столько разных моделей держим готовыми; сверх этого снятый предмет забывается
  BLOBS: 600,                      // теней-пятен сразу
};
const TINT = [0.36, 0.33, 0.52];      // цвет тени в углах: тёплого чёрного нет, уходит в фиолетовый

export function plastic({ glass = false } = {}) {
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, specular: new THREE.Color(0.055, 0.055, 0.06), shininess: 26, transparent: glass, depthWrite: !glass, side: glass ? THREE.DoubleSide : THREE.FrontSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <opaque_fragment>', `
      float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
      outgoingLight += diffuseColor.rgb * rim * 0.35;
      outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.15, vGlow);
      ${glass ? 'diffuseColor.a = saturate(diffuseColor.a + rim * 0.5);' : ''}
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'plastic' + glass;
  return m;
}
export function toGeometry(M) {
  const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
  f('position', M.pos, 3); f('normal', M.nor, 3); f('color', M.col, 4); f('glow', M.glow, 1);
  if (M.si) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(M.si, 4)); f('skinWeight', M.sw, 4); }
  g.setIndex(M.idx); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

export function createView({ canvas, W, theme, dev, quality = {} }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' }), stage = createStage({ renderer, palette: theme.palette, grade: { exposure: theme.exposure ?? 1, ...theme.grade } });
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), front = new THREE.Scene(), camera = new THREE.PerspectiveCamera(LOOK.FOV, 1, LOOK.NEAR, LOOK.FAR), P = W.player;
  scene.add(camera);
  const light = createLight({ renderer, scene, front }), MAT = light.teach(plastic()), GLASS = light.teach(plastic({ glass: true })), pal = theme.palette;
  const C = (c) => new THREE.Color(...rgb(c, pal)), models = createModels({ view: { scene }, light, renderer, theme });

  // ---------- свет и небо ----------
  const L = { hemi: { sky: '#ffffff', ground: '#efe2f4', power: 2.6 }, sun: { color: '#fff1d6', power: 1.8, dir: [-0.5, 1, 0.65] }, ...theme.light };
  for (const s of [scene, front]) {
    const h = new THREE.HemisphereLight(C(L.hemi.sky), C(L.hemi.ground), L.hemi.power), d = new THREE.DirectionalLight(C(L.sun.color), L.sun.power); d.position.set(...L.sun.dir); s.add(h, d);
    s.userData = { hemi: h, sun: d };
  }
  const sky = theme.sky ?? ['#7cc8ff', '#e6f6ff'];
  if (theme.fog !== false) scene.fog = new THREE.Fog(C(theme.fog?.color ?? sky[1]), theme.fog?.near ?? 26, theme.fog?.far ?? 90);
  const dome = (() => {
    const g = new THREE.SphereGeometry(LOOK.FAR * 0.9, 20, 12), a = C(sky[0]), b = C(sky[1]), c = [], p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = clamp(p.getY(i) / (LOOK.FAR * 0.9) * 1.8 + 0.1); c.push(lerp(b.r, a.r, k), lerp(b.g, a.g, k), lerp(b.b, a.b, k)); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); m.renderOrder = -10; m.frustumCulled = false; scene.add(m); return m;
  })();
  const lamps = [];
  const addLight = (o) => { const l = new THREE.PointLight(C(o.color ?? '#ffd9a0'), o.power ?? 6, o.range ?? 6, 1.6); l.position.set(...o.at); scene.add(l); lamps.push(l); return { set power(v) { l.intensity = v; }, get power() { return l.intensity; }, set color(c) { l.color.copy(C(c)); }, set at(p) { l.position.set(...p); } }; };

  // ---------- неподвижный мир: одна сетка на участок, тени в углах посчитаны лучами ----------
  const chunks = new THREE.Group(); scene.add(chunks);
  const rays = Array.from({ length: LOOK.AO_RAYS }, (_, i) => { const u = (i + 0.5) / LOOK.AO_RAYS, r = Math.sqrt(u), a = i * 2.399963; return [Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - u)]; });
  function occlusion(p, n, cache) {
    const key = p.map((v) => Math.round(v * 40)).join() + n.map((v) => Math.round(v * 3)).join(); let v = cache.get(key); if (v !== undefined) return v;
    const t = norm(Math.abs(n[1]) < 0.9 ? [n[2], 0, -n[0]] : [1, 0, 0]), b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], o = add(p, mul(n, 0.03)); let s = 0;
    for (const r of rays) { const d = [t[0] * r[0] + b[0] * r[1] + n[0] * r[2], t[1] * r[0] + b[1] * r[1] + n[1] * r[2], t[2] * r[0] + b[2] * r[1] + n[2] * r[2]], h = W.ray(o, add(o, mul(d, LOOK.AO_DIST)), { onlyStatic: true }); if (!h.clear) { const D = dist(o, h.pos); if (D < 1e-3) { s = rays.length * 0.3; break; } s += 1 - D / LOOK.AO_DIST * 0.75; } }      // вершина утоплена в соседнее тело — её не видно, полную тьму на соседей не тянем
    cache.set(key, v = s / rays.length); return v;
  }
  // длинные грани делим пополам, пока ребро не станет короче lim: иначе тень угла расползается на всю стену. Общее ребро делится одинаково — щелей нет
  function refine(M, lim) {
    const pos = [...M.pos], nor = [...M.nor], col = [...M.col], glow = [...M.glow], idx = [], mid = new Map(), L = (a, b) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
    const half = (a, b) => { const k = a < b ? a * 1e6 + b : b * 1e6 + a; let m = mid.get(k); if (m === undefined) { m = pos.length / 3; mid.set(k, m); for (const [arr, n] of [[pos, 3], [nor, 3], [col, 4], [glow, 1]]) for (let i = 0; i < n; i++) arr.push((arr[a * n + i] + arr[b * n + i]) / 2); } return m; };
    const go = (a, b, c) => { const ab = L(a, b), bc = L(b, c), ca = L(c, a), m = Math.max(ab, bc, ca); if (m <= lim) { idx.push(a, b, c); return; } if (m === ab) { const h = half(a, b); go(a, h, c); go(h, b, c); } else if (m === bc) { const h = half(b, c); go(b, h, a); go(h, c, a); } else { const h = half(c, a); go(c, h, b); go(h, a, b); } };
    // четырёхугольник делим ровной сеткой: полосы тени идут вдоль ребра, без зубцов
    const P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], edge = new Map();
    const line = (a, b, n) => { const k = a < b ? a * 1e6 + b : b * 1e6 + a; let l = edge.get(k); if (!l) { l = [a < b ? a : b]; const e = a < b ? b : a, s = l[0]; for (let i = 1; i < n; i++) l.push(mixV(s, e, i / n)); l.push(e); edge.set(k, l); } return a < b ? l : [...l].reverse(); };
    const mixV = (a, b, t) => { const m = pos.length / 3; for (const [arr, n] of [[pos, 3], [nor, 3], [col, 4], [glow, 1]]) for (let i = 0; i < n; i++) arr.push(arr[a * n + i] * (1 - t) + arr[b * n + i] * t); return m; };
    const I = M.idx; for (let i = 0; i < I.length; i += 3) {
      let a = I[i], b = I[i + 1], c = I[i + 2]; const t = I.slice(i + 3, i + 6); for (let r = 0; r < 2 && t.includes(b); r++) [a, b, c] = [b, c, a]; const d = t.find((v) => v !== a && v !== b && v !== c);
      if (t.length === 3 && t.includes(a) && t.includes(c) && d !== undefined && dist(add(P(a), P(c)), add(P(b), P(d))) < 1e-4) {
        const n = Math.max(1, Math.ceil(L(a, b) / lim)), m = Math.max(1, Math.ceil(L(b, c) / lim)); i += 3; if (n === 1 && m === 1) { idx.push(a, b, c, a, c, d); continue; }
        const top = line(a, b, n), bot = line(d, c, n), le = line(a, d, m), ri = line(b, c, m), row = (j) => j === 0 ? top : j === m ? bot : top.map((_, x) => x === 0 ? le[j] : x === n ? ri[j] : mixV(le[j], ri[j], x / n)); let r0 = row(0);
        for (let j = 1; j <= m; j++) { const r1 = row(j); for (let x = 0; x < n; x++) idx.push(r0[x], r0[x + 1], r1[x + 1], r0[x], r1[x + 1], r1[x]); r0 = r1; }
      } else go(a, b, c);
    }
    return { pos, nor, col, glow, idx };
  }
  function bake() {
    const group = new Map(), cache = new Map(), t0 = performance.now();
    chunks.clear();
    for (const s of W.statics) if (s.visible !== false) for (const [M0, mat] of [[s.model.body, 'body'], [s.model.glass, 'glass']]) {
      if (!M0 || !M0.idx.length) continue; const big = Math.max(...s.model.box.h) * 2, M = mat === 'glass' || big < 1.2 ? M0 : refine(M0, clamp(big / 14, 0.45, 5));
      const key = `${mat},${Math.round(s.pos[0] / 14)},${Math.round(s.pos[2] / 14)}`; if (!group.has(key)) group.set(key, { mat, pos: [], nor: [], col: [], glow: [], idx: [] });
      const o = group.get(key), base = o.pos.length / 3;
      for (let i = 0; i < M.pos.length / 3; i++) {
        const p = add(s.pos, qRot(s.q, [M.pos[i * 3], M.pos[i * 3 + 1], M.pos[i * 3 + 2]])), n = qRot(s.q, [M.nor[i * 3], M.nor[i * 3 + 1], M.nor[i * 3 + 2]]), k = M.glow[i] > 0.5 || mat === 'glass' ? 0 : occlusion(p, n, cache) * LOOK.AO * (theme.ao ?? 1);
        o.pos.push(...p); o.nor.push(...n); o.glow.push(M.glow[i]); for (let j = 0; j < 3; j++) o.col.push(M.col[i * 4 + j] * (1 - k * (1 - TINT[j]))); o.col.push(M.col[i * 4 + 3]);
      }
      for (const i of M.idx) o.idx.push(i + base);
    }
    for (const o of group.values()) { const m = new THREE.Mesh(toGeometry(o), o.mat === 'glass' ? GLASS : MAT); m.matrixAutoUpdate = false; if (o.mat === 'glass') m.renderOrder = 5; chunks.add(m); }
    view.bakeMs = Math.round(performance.now() - t0);
  }

  // ---------- надписи ----------
  function label({ text, at = [0, 0, 0], size = [0.6, 0.2], color = '#222222', bg = null, rot, yaw = 0, font, weight = 900, pad = 0.12, glow = false }) {
    const c = document.createElement('canvas'), H = 128, w = Math.round(H * size[0] / size[1]); c.width = Math.min(1024, w); c.height = H; const x = c.getContext('2d');
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...size), glow ? new THREE.MeshBasicMaterial({ transparent: true }) : new THREE.MeshLambertMaterial({ transparent: true })), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; mesh.material.map = tex; mesh.material.polygonOffset = true; mesh.material.polygonOffsetFactor = -2;
    mesh.position.set(...at); mesh.quaternion.set(...(rot ? qEuler(...rot) : qEuler(0, yaw, 0))); mesh.renderOrder = 2;
    const css = (k) => pal?.[k] ?? k;
    mesh.userData.write = (t, col = color) => {
      x.clearRect(0, 0, c.width, H); if (bg) { x.fillStyle = css(bg); x.beginPath(); x.roundRect(0, 0, c.width, H, H * 0.16); x.fill(); }
      const lines = String(t).split('\n'); let px = H * (1 - pad * 2) / lines.length * 0.95; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = css(col);
      const set = () => { x.font = `${weight} ${px}px ${font ?? theme.font?.family ?? 'KitFont'}, sans-serif`; }; set();
      const wide = Math.max(...lines.map((l) => x.measureText(l).width)); if (wide > c.width * (1 - pad)) { px *= c.width * (1 - pad) / wide; set(); }
      lines.forEach((l, i) => x.fillText(l, c.width / 2, H / 2 + (i - (lines.length - 1) / 2) * px * 1.08 + px * 0.04)); tex.needsUpdate = true;
    };
    mesh.userData.write(text); return mesh;
  }

  // ---------- предметы ----------
  const geos = new Map(), meshes = new Map();
  const geoOf = (model) => { let g = geos.get(model); if (!g) geos.set(model, g = model.glb ? { body: models.outline(model), glass: null } : { body: model.body.idx.length ? toGeometry(model.body) : null, glass: model.glass ? toGeometry(model.glass) : null }); return g; };
  function modelMesh(model, at = null) {
    if (model.glb) return models.mesh(model, { room: at && light.roomAt(at) }); const g = geoOf(model), o = new THREE.Group(); if (g.body) o.add(new THREE.Mesh(g.body, MAT)); if (g.glass) { const m = new THREE.Mesh(g.glass, GLASS); m.renderOrder = 5; o.add(m); } return o;
  }
  const partCache = new Map();
  /** Меш прямо из таблицы деталей: шляпа, вещь на персонаже, украшение. */
  const partsMesh = (parts) => { const key = JSON.stringify(parts); let m = partCache.get(key); if (!m) partCache.set(key, m = build(parts, { pal, shade: 0 })); return modelMesh(m); };
  const batches = createBatches({ scene }), shade = propShade({ scene });
  function meshOf(p) {
    let m = meshes.get(p); if (m) return m;
    m = modelMesh(p.model, W.center(p)); m.userData.room = light.rooms.size ? light.roomAt(W.center(p)) : null; for (const l of [p.spec.label ?? []].flat()) { const t = label(l); m.add(t); (m.userData.labels ??= []).push(t); }
    m.userData.p = p; meshes.set(p, m); scene.add(m); batches.add(p, m); return m;
  }
  /** Вещь перенесли в другую комнату: там свой свет стен и свои отражения. */
  function rehome(p) {
    const m = meshes.get(p); if (!m || !p.model.glb || !light.rooms.size) return; const now = light.roomNear(W.center(p), m.userData.room); if (now === m.userData.room) return;
    batches.remove(p); const o = models.mesh(p.model, { room: now }); let i = 0; for (const e of m.children) if (e.isMesh && !e.userData.write) e.material = o.children[i++].material; m.userData.room = now; if (view.batches) batches.add(p, m);
  }
  /** Снять надпись вместе с её холстом: иначе каждая остаётся в памяти видеокарты. */
  const dropLabel = (m) => { m.removeFromParent(); m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); };
  const dropMesh = (p) => {
    const m = meshes.get(p); if (!m) return; batches.remove(p); shade.drop(p); m.userData.labels?.forEach(dropLabel); m.removeFromParent(); meshes.delete(p);
    if (geos.size > LOOK.MODELS && ![...meshes.keys()].some((q) => q.model === p.model)) { const g = geos.get(p.model); g?.body?.dispose(); g?.glass?.dispose(); geos.delete(p.model); }   // бургеров из разных слоёв за вечер — сотни
  };

  // контур цели: та же сетка, вывернутая и раздутая на ровное число пикселей
  const outMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { px: { value: new THREE.Vector2() }, c: { value: new THREE.Color('#ffffff') } },
    vertexShader: 'uniform vec2 px; void main(){ vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec2 n = (projectionMatrix * vec4(normalMatrix * normal, 0.0)).xy; float l = length(n); if (l > 1e-5) p.xy += n / l * px * p.w; gl_Position = p; }',
    fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0); }',
  });
  const outline = new THREE.Mesh(new THREE.BufferGeometry(), outMat); outline.visible = false; outline.frustumCulled = false; scene.add(outline);

  // тени-пятна
  const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.62)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, color: C('#2a1f45'), transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), LOOK.BLOBS);
  blobs.frustumCulled = false; blobs.renderOrder = 1; scene.add(blobs);
  const M4 = new THREE.Matrix4(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), QT = new THREE.Quaternion();
  let blobN = 0;
  const blob = (x, y, z, sx, sz, yaw = 0) => { if (blobN < LOOK.BLOBS) blobs.setMatrixAt(blobN++, M4.compose(V3.set(x, y + 0.006, z), QT.setFromAxisAngle(S3.set(0, 1, 0), yaw), S3.set(sx, 1, sz))); };
  const extent = (p) => { const [x, y, z, w] = p.q, h = p.model.box.h; return [Math.abs(1 - 2 * (y * y + z * z)) * h[0] + Math.abs(2 * (x * y - z * w)) * h[1] + Math.abs(2 * (x * z + y * w)) * h[2], Math.abs(2 * (x * z - y * w)) * h[0] + Math.abs(2 * (y * z + x * w)) * h[1] + Math.abs(1 - 2 * (x * x + y * y)) * h[2], Math.abs(2 * (x * y + z * w)) * h[0] + Math.abs(1 - 2 * (x * x + z * z)) * h[1] + Math.abs(2 * (y * z - x * w)) * h[2]]; };

  // ---------- кадр ----------
  const view = { renderer, scene, front, camera, MAT, GLASS, label, dropLabel, modelMesh, partsMesh, meshOf, dropMesh, geoOf, addLight, bake, size: [1, 1], px: 2, bob: 0, fov: null, kick: 0, eyeY: null, hideTarget: false, lens: null, roll: 0, calls: 0, tris: 0, ms: 16, lamps, dome, stage, light, models };
  // ---------- места из Blender: загружено может быть несколько, видно то, где игрок ----------
  const places = view.places = new Map(), base = { ...stage.grade }, shownAt = (id) => places.get(id)?.on !== false;
  /* Комнаты за стеной: sight — что видно оттуда, где камера (kit/rooms.js); null — рисуется всё. */
  const rooms = view.rooms = createRooms({ W }), lastSeen = new Map(), veiled = new Set(); let sight = null, sightKey = '', open = 0;
  const inSight = (r) => !sight || !r?.box || r.pl !== view.placed?.lit || sight.has(r), veil = (key) => { if (key === sightKey) return; sightKey = key; const P = view.placed; if (P?.root) for (const e of P.root.children) { const r = e.userData.room; e.visible = e.userData.far && e.name.split('_')[1] !== r?.id || inSight(r); } };
  const LOOKV = new THREE.Vector3(), dirIn = () => camera.getWorldDirection(LOOKV).toArray(), watch = (now) => {
    const P = view.placed; if (!P?.lit || !rooms.on || open) { sight = null; veil('*'); return; } if (!rooms.done(P)) rooms.work(P); const set = rooms.from(P, camera.position.toArray(), { dir: dirIn(), v: camera.fov * DEG / 2, h: Math.atan(Math.tan(camera.fov * DEG / 2) * camera.aspect) }); if (!set) { sight = null; veil('*'); return; }
    for (const r of set) lastSeen.set(r, now); for (const [r, t] of lastSeen) if (now - t < ROOMS.LINGER && now >= t && r.pl === P.lit) set.add(r); else if (!set.has(r)) lastSeen.delete(r); sight = set; veil([...set].map((r) => r.key).sort().join());
  };
  /** Показать всё на время: снимок, зеркало, отражения снимаются не оттуда, где игрок. */
  const unveiled = (fn) => { if (open || !sight) return fn(); open++; const was = sight, key = sightKey; sight = null; veil('*'); for (const o of veiled) o.visible = true; batches.sync(); try { return fn(); } finally { open--; sight = was; veil(key); for (const o of veiled) o.visible = false; } };
  /** Человек в комнате, которой отсюда не видно. */
  view.unseen = (n) => { if (!sight || P_held(n)) return false; const near = light.roomsBy(n.pos, 0.5); return near.length > 0 && !near.some(inSight); }; const P_held = (n) => n.state === 'lifted' || n.state === 'flying';
  /** Общая тень вещей: сетка, расставленная как в этом кадре. */
  view.propShade = () => shade.sync(meshes);
  view.sight = () => sight && [...sight].map((r) => r.id);
  batches.seen = (m) => shownAt(m.userData.place) && inSight(light.homeOf(m));
  /** Показать загруженное место: свои сетки и карты, пробы для подвижного, отражения; заливка и солнце темы гаснут. on: false — только подготовить; rest — отдавать кадры, пока грузится. */
  view.showPlace = async (P, { on = true, rest = null } = {}) => {
    await models.place(P, { see: (a, b) => W.ray(a, b, { onlyStatic: true }).clear, rest }); places.set(P.name, P); P.on = P.lit.on = false; P.grade = { ...base, ...PLATE, ...P.data.json.grade, ...theme.grade }; P.shade = await casters(P.root, rest); if (P.shade) scene.add(P.shade); P.reach = clamp(Math.hypot(P.max[0] - P.min[0], P.max[2] - P.min[2]) * 1.1, LOOK.FAR, 600);
    P.air = createLayers({ light, reflect: (r) => view.reflect(r, P) }); P.air.use(P);
    if (view.batches) { const mine = W.props.filter((p) => p.place === P.name).map((p) => [p, meshOf(p)]); await batches.build(mine, true, rest); await rest?.(); view.prepare(P); }
    if (on) view.turnPlace(P, true); return P;
  };
  /** Подготовить спрятанное место в фоне: картинки — на видеокарту по одной, программы собирает сама видеокарта. Готово — P.ready; переход этого ждёт под чёрным экраном. */
  view.prepare = async (P) => {
    if (P.ready || P.job) return P.job; const rest = (ms = 25) => new Promise((ok) => setTimeout(ok, ms)), from = performance.now(); return P.job = (async () => { await models.upload(P, rest); renderer.compile(P.root, camera, scene); for (const e of batches.list) if (e.material.userData.place === P.name) renderer.compile(e, camera, scene); const ok = () => (renderer.info.programs ?? []).every((q) => !q.isReady || q.isReady()); while (!ok() && performance.now() - from < 20000) await rest(40); await touch(P, rest); P.ready = true; P.prepMs = Math.round(performance.now() - from); return P; })();
  };
  /** Нарисовать каждый материал места по разу в крошечную картинку — такую же, как кадр, и такую же, как снимок отражений: иначе видеокарта достраивает их в первом кадре все разом. */
  const touch = async (P, rest) => {
    const seen = new Set(), list = []; P.root.traverse((e) => { if (e.isMesh && !seen.has(e.material)) { seen.add(e.material); list.push(e); } }); for (const e of batches.list) if (e.material.userData.place === P.name) list.push(e);
    const a = stage.like(), b = new THREE.WebGLRenderTarget(16, 16, { type: stage.half || THREE.UnsignedByteType }); if (!a) return b.dispose();
    for (const e of list) {
      const kids = scene.children.filter((o) => !o.isLight), vis = kids.map((o) => o.visible), own = P.root.children.map((o) => o.visible), cull = e.frustumCulled, on = e.visible, rt = renderer.getRenderTarget(); kids.forEach((o) => { o.visible = o === e || o === P.root && e.parent === P.root; }); if (e.parent === P.root) P.root.children.forEach((o) => { o.visible = o === e; }); e.visible = true; e.frustumCulled = false; if (e.isBatchedMesh && e.parent === P.root) { e.perObjectFrustumCulled = false; e.setVisibleAt(0, false); e.setVisibleAt(0, true); } const sh = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false;
      for (const t of [a, b]) { renderer.setRenderTarget(t); renderer.render(scene, camera); } renderer.setRenderTarget(rt); renderer.shadowMap.needsUpdate = sh; kids.forEach((o, i) => { o.visible = vis[i]; }); if (e.parent === P.root) P.root.children.forEach((o, i) => { o.visible = own[i]; }); e.visible = on; e.frustumCulled = cull; if (e.isBatchedMesh) e.perObjectFrustumCulled = true; await rest(12);
    } a.dispose(); b.dispose();
  };
  /** Место видно или спрятано. Спрятанное не рисуется вовсе; его вещи и люди живут, но не показываются. */
  view.turnPlace = (P, on = true) => {
    P.on = P.lit.on = on; P.root.visible = on; stale = true; if (!on) { if (view.placed === P) view.placed = [...places.values()].find((q) => q.on) ?? null; return P; }
    view.placed = P; P.ready = true; if (theme.fog === undefined) scene.fog = null; Object.assign(stage.grade, P.grade); camera.far = P.reach;
    if (light.on) { for (const s of [scene, front]) s.userData.hemi.visible = s.userData.sun.visible = false; light.sun.visible = light.sunF.visible = true; blobs.material.color.setHex(0x0a0503); blobs.material.opacity = 0.62; blobs.material.map = soft ??= softBox(); }
    if (view.batches) view.reflect(null, P); return P;
  }; let soft = null;
  /** Чей это человек: его место названо в npc.add({ place }) или то, в чьей комнате он стоит. true — место спрятано, рисовать не надо. */
  view.away = (n) => places.size > 1 && (n.spec.place ? !shownAt(n.spec.place) : light.placeOf(n.pos)?.on === false);
  /** Снять отражения заново: место изменилось (погас свет, наступил вечер). room — только эту комнату. */
  view.reflect = (room = null, P = view.placed) => { if (!P || !light.on) return; const rooms = room ? [room] : [...P.lit.rooms.values()]; for (const p of W.props) { if (p.place && !places.get(p.place)?.on) { const m = meshes.get(p); if (m) m.visible = false; continue; } const m = meshOf(p); QA(m, p.q); m.position.set(...p.pos); } batches.sync(); unveiled(() => light.capture(rooms, { hide: [outline, dome, ...scene.children.filter((o) => o.userData.person)], far: [...P.far], twice: !room })); };
  view.layers = { frame: (now) => { for (const P of places.values()) if (P.on) P.air.frame(now); } }; const layers = view.layers;
  /** Мягкое пятно под вещью: прямоугольник со скруглением, край растушёван. */
  const softBox = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), d = x.createImageData(64, 64); for (let j = 0; j < 4096; j++) { const u = (j % 64 - 31.5) / 32, w = ((j >> 6) - 31.5) / 32, k = Math.min(1, clamp(1 - (Math.abs(u) ** 2.6 + Math.abs(w) ** 2.6) ** (1 / 2.6), 0, 1) / 0.62); d.data.set([255, 255, 255, 255 * k * k * (3 - 2 * k)], j * 4); } x.putImageData(d, 0, 0); return new THREE.CanvasTexture(c); };

  view.fovBase = theme.fov ?? LOOK.FOV; view.fovNow = () => view.fov ?? view.fovBase;
  // ---------- качество: ступень картинки под устройство; правила — pace.js ----------
  const phone = /Android/i.test(navigator.userAgent) ? 'android' : '', first = guess({ saved: quality.saved, mem: navigator.deviceMemory, cores: navigator.hardwareConcurrency, phone }, { rungs: RUNGS.length, loads: LOADS.length });
  if (quality.rung !== undefined && quality.rung !== null) Object.assign(first, { rung: Math.min(RUNGS.length - 1, quality.rung), load: 0 });
  const pace = view.pace = createPace({ rungs: RUNGS.length, loads: LOADS.length, rung: first.rung, load: first.load, mode: quality.rung !== undefined && quality.rung !== null ? 'rich' : quality.mode ?? 'auto' }); let dpr = 1; view.load = first.load; stage.set(first.rung);
  view.resize = (w, h) => {
    view.size = [w, h]; const k = view.k ?? 1; dpr = Math.min(globalThis.devicePixelRatio || 1, RUNGS[stage.rung].dpr, Math.sqrt(AREA / (w * h * k * k))); renderer.setPixelRatio(dpr * k); renderer.setSize(w, h, false); stage.size(w * k * dpr, h * k * dpr); camera.aspect = w / h; outMat.uniforms.px.value.set(LOOK.OUTLINE * 2 / w, LOOK.OUTLINE * 2 / h);
  };
  view.dpr = () => dpr; view.rung = () => stage.rung;
  view.setRung = (r) => { const q = stage.set(r); light.shadowMap(q.map); light.sun.shadow.intensity = q.sh ? 1 : 0; stale = true; view.resize(...view.size); };
  function adapt(ms, free) { view.ms = lerp(view.ms, Math.min(ms, 100), 0.05); const go = pace.frame({ t: performance.now() / 1000, gap: ms, cpu: view.cpu ?? 4, live: view.live !== false, heavy: true, free }); if (!go) return; if (go.rung !== stage.rung) view.setRung(go.rung); view.load = go.load; quality.on?.(go, pace.keep()); }
  const QA = (o, q) => o.quaternion.set(q[0], q[1], q[2], q[3]);
  /** Поставить камеру: глаза игрока между тактами, поворот — без задержки. */
  view.place = (k, dt, fx) => {
    const p = mix(P.prev, P.pos, k), y = p[1] + P.eye; view.eyeY = view.eyeY === null || Math.abs(y - view.eyeY) > 0.9 || !P.grounded ? y : lerp(view.eyeY, y, ease(dt, 0.05));
    const run = Math.hypot(P.vel[0], P.vel[2]) / P.speed, ph = P.stepped * 4.2; view.run = lerp(view.run ?? 0, P.grounded ? run : 0, ease(dt, 0.1));
    if (P.landed && P.landed !== view.lastLand) { view.lastLand = P.landed; view.dip = { x: 0, v: -Math.min(2.2, P.landed.speed * 0.28) }; }
    if (view.dip) { const d = view.dip; d.v += (-d.x * 190 - d.v * 19) * Math.min(dt, 0.03); d.x += d.v * Math.min(dt, 0.03); }
    const calm = view.calm ? 0.25 : 1, bobY = Math.abs(Math.sin(ph)) * 0.022 * view.run * calm, sh = fx?.shakeNow?.() ?? [0, 0, 0];
    camera.position.set(p[0] + sh[0] * 0.05, view.eyeY + bobY + (view.dip?.x ?? 0) * 0.5 * calm + sh[1] * 0.05, p[2]);
    QA(camera, qMul(qAxis([0, 1, 0], P.yaw + sh[0] * 0.012), qMul(qAxis([1, 0, 0], P.pitch + sh[1] * 0.012), qAxis([0, 0, 1], view.roll + sh[2] * 0.02 + Math.sin(ph) * 0.003 * view.run * calm))));
    camera.fov = view.fovNow() + view.kick; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    dome.position.copy(camera.position);
  };
  /** Собрать вещи из моделей в пачки по материалам — на старте, когда всё расставлено. */
  view.pack = () => { batches.build([...meshes]); view.batches = batches; view.reflect(); };
  view.sync = (k, now) => {      // предметы и пятна под ними
    blobN = 0; watch(now); veiled.clear();
    for (const p of W.props) {
      if (p.place) { if (p === P.held || p.state === 'worn') p.place = view.placed?.name; else if (!places.get(p.place)?.on) { const m = meshes.get(p); if (m) m.visible = false; continue; } }      // взял с собой — вещь переехала вместе с игроком
      const m = meshOf(p), show = p.state === 'free' || p.state === 'float'; if (p.state === 'broken' || p.state === 'worn' || p.state === 'gone' || p.state === 'sack') { m.visible = false; continue; }
      if (!show) { m.visible = p.state !== 'held' || !!p.shown; continue; }      // в руке: место задают hands.js и npc.js
      if (m.parent !== scene) { scene.add(m); m.scale.setScalar(1); } m.visible = p.fly || inSight(m.userData.room) || (veiled.add(m), false);
      let a = p.moved || p.fixed ? mix(p.prev.pos, p.pos, p.moved ? k : 1) : p.pos, q = p.moved ? qSlerp(p.prev.q, p.q, k) : p.q;
      const f = p.fly; if (f) { const t = (now - f.t) / f.dur; if (t >= 1) { p.fly = null; m.scale.setScalar(1); } else { const e = smooth(t); a = mix(f.pos, a, e); q = qSlerp(f.q, q, e); m.scale.setScalar(lerp(f.k ?? 1, 1, e)); } }
      m.position.set(...a); QA(m, q); if (p.roomOf !== p.state || (!p.moved && p.wasMoved)) { p.roomOf = p.state; rehome(p); } p.wasMoved = p.moved;
      if (!p.fixed && dist(a, P.pos) < 16) {
        if (p.moved || p.shY === undefined) { const c = W.center(p), h = W.ray(add(c, [0, 0, 0]), add(c, [0, -2.5, 0]), { onlyStatic: true, ignore: [p.id] }); p.shY = h.clear ? null : h.pos[1]; p.shC = c; p.shE = extent(p); }
        if (p.shY !== null && light.on) { const h = p.model.box.h, gap = p.shC[1] - p.shE[2] - p.shY, e = 0.03 + Math.min(h[1] * 2, 0.3) * 0.22, a = clamp(1 - gap / 0.5, 0, 1), s = 0.64 * a; if (s > 0.05) blob(p.shC[0] - 0.012, p.shY - 0.0048, p.shC[2] - 0.008, (p.shE[0] * 2 + e) * s, (p.shE[1] * 2 + e) * s); }
        else if (p.shY !== null) { const gap = Math.max(0, p.shC[1] - p.shE[0] * 0 - p.model.box.h[1] - p.shY), s = 1.35 * clamp(1 - gap / 2.2, 0, 1); if (s > 0.1) blob(p.shC[0], p.shY, p.shC[2], Math.max(0.03, p.shE[0] * s), Math.max(0.03, p.shE[1] * s)); }
      }
    }
    for (const n of W.npcs) { if (n.state === 'sack') continue; const a = mix(n.prev, n.pos, k), s = n.state === 'up' ? 1 : 1.7; blob(a[0], a[1], a[2], n.radius * 1.35 * s, n.radius * 1.35 * s); }
    blobs.count = blobN; blobs.instanceMatrix.needsUpdate = true;
    // контур
    const t = !view.hideTarget && P.aim && P.aim.model && P.aim.state === 'free' && now - (P.aim.spill ?? -9) > 0.9 ? P.aim : null; outline.visible = !!t;
    if (t) { const g = geoOf(t.model), m = meshOf(t); outline.geometry = g.body ?? g.glass; outline.position.copy(m.position); outline.quaternion.copy(m.quaternion); outline.scale.copy(m.scale); }
  };
  let tick = 0, stale = true;
  const gl = renderer.getContext(), hand = (cam) => { gl.depthRange(0, 0.02); renderer.render(front, cam); gl.depthRange(0, 1); };      // руки поверх мира: им отдан самый ближний кусочек глубины, глубина комнаты цела — она нужна лучам и отражениям
  const draw = () => { batches.sync(camera.position, view.size[1] * Math.min(dpr, 1.5) / (2 * Math.tan(camera.fov * DEG / 2))); renderer.render(scene, camera); if (view.showFront !== false) hand(camera); };
  view.render = (ms = 16, dt = ms / 1000, free = true) => {
    adapt(ms, free); const sh = RUNGS[stage.rung].sh, f = view.dirXZ ?? [0, 0, -1]; renderer.info.reset(); tick++; if (light.on) { light.frame(P.pos, f, dt); layers.frame(W.t); if (stale || sh && tick % sh === 0) { renderer.shadowMap.needsUpdate = true; stale = false; } }
    stage.frame(draw, camera, light.U); view.calls = renderer.info.render.calls + (view.beam?.calls ?? 0); view.tris = renderer.info.render.triangles + (view.beam?.tris ?? 0);
  };

  // ---------- снимок ----------
  const shotCam = new THREE.PerspectiveCamera();
  /** Рисует ровно тот кадр, что описан в lens (kit/lens.js): поза, угол и вырез одни и те же у видоискателя, снимка и оценки.
      size — [ширина, высота] картинки; before(i) — подготовить сцену к i-му подкадру (для смаза), frames — сколько подкадров усреднить. */
  view.shoot = (L, o) => unveiled(() => shoot(L, o)); const shoot = (L, { size = [512, 512], frames = 1, before, hands = false } = {}) => {
    const out = document.createElement('canvas'); [out.width, out.height] = size; const x = out.getContext('2d'), full = [size[0] / L.crop.w, size[1] / L.crop.h];
    shotCam.fov = L.fov; shotCam.aspect = L.aspect; shotCam.near = 0.05; shotCam.far = LOOK.FAR; shotCam.position.set(...L.pos); QA(shotCam, qMul(qAxis([0, 1, 0], L.yaw), qAxis([1, 0, 0], L.pitch)));
    shotCam.setViewOffset(full[0], full[1], full[0] * L.crop.x, full[1] * L.crop.y, size[0], size[1]); shotCam.updateProjectionMatrix(); shotCam.updateMatrixWorld();
    const cw = canvas.width, ch = canvas.height, k = Math.min(cw / size[0], ch / size[1], 2), w = Math.round(size[0] * k), h = Math.round(size[1] * k);
    const was = outline.visible, dp = dome.position.clone(); outline.visible = false; dome.position.copy(shotCam.position);
    for (let i = 0; i < frames; i++) { before?.(i); batches.sync(); stage.shoot(() => { renderer.render(scene, shotCam); if (hands) hand(shotCam); }, w, h, shotCam, light.U); x.globalAlpha = 1 / (i + 1); x.drawImage(canvas, 0, ch - h, w, h, 0, 0, size[0], size[1]); }
    renderer.setViewport(0, 0, view.size[0], view.size[1]); outline.visible = was; dome.position.copy(dp);
    view.render(view.ms);      // вернуть обычный кадр до показа: мигания не будет
    return out;
  };
  // ---------- зеркало: вторая камера в текстуру ----------
  view.mirrors = []; let tickN = 0;
  view.mirror = ({ at = [0, 1.5, 0], yaw = 0, size = [0.5, 0.3], px = 256, every = 3, camera: cam, fov = 60 }) => {
    const rt = new THREE.WebGLRenderTarget(px, Math.round(px * size[1] / size[0]), { samples: 0, type: stage.half || THREE.UnsignedByteType }), m = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ map: rt.texture })), c = new THREE.PerspectiveCamera(fov, size[0] / size[1], 0.05, 40); m.position.set(...at); m.rotation.y = yaw * DEG; if (!cam) m.scale.x = -1, m.material.side = THREE.DoubleSide; scene.add(m);
    const M = { mesh: m, on: true, draw() { const n = new THREE.Vector3(Math.sin(yaw * DEG), 0, Math.cos(yaw * DEG)); if (cam) { c.position.set(...cam.from); c.lookAt(...cam.at); } else { const v = m.position.clone().sub(camera.position); if (v.dot(n) > -0.05) return; c.position.copy(m.position).addScaledVector(n, 0.03); c.lookAt(m.position.clone().add(v.reflect(n))); } m.visible = false; const o = outline.visible; outline.visible = false; dome.position.copy(c.position); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(null); m.visible = true; outline.visible = o; dome.position.copy(camera.position); } };
    M.every = every; view.mirrors.push(M); return M;
  };
  const MV = new THREE.Vector3(); view.mirrorsFrame = () => { tickN++; for (const M of view.mirrors) if (M.on && tickN % M.every === 0) { MV.copy(M.mesh.position).project(camera); if (MV.z < 1 && Math.abs(MV.x) < 1.4 && Math.abs(MV.y) < 1.4) { renderer.info.reset(); unveiled(() => M.draw()); } } };
  view.warm = () => { outline.visible = true; const g = [...geos.values()][0]; if (g?.body) outline.geometry = g.body; renderer.compile(scene, camera); renderer.compile(front, camera); stage.compile(); };
  view.toScreen = (p) => { V3.set(...p).project(camera); return { x: (V3.x + 1) / 2 * view.size[0], y: (1 - V3.y) / 2 * view.size[1], front: V3.z < 1 }; };
  view.rayDir = (x, y) => { V3.set(x / view.size[0] * 2 - 1, 1 - y / view.size[1] * 2, 0.5).unproject(camera).sub(camera.position).normalize(); return [V3.x, V3.y, V3.z]; };
  return view;
}
