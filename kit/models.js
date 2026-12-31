/* kit/models.js — модели и места из GLB на экране: материалы, текстуры, карты освещения, контур. Мир их же узлы видит через kit/place.js. */
import { THREE } from './three.js';
import { mPoint, mSplit, mMul } from './glb.js';
import { qMul } from './math.js';
import { pieces, SHADE } from './shade.js';

const WRAP = { 33071: 'ClampToEdgeWrapping', 33648: 'MirroredRepeatWrapping', 10497: 'RepeatWrapping' };

/** Список имён, где * — что угодно → проверка. */
const maskOf = (list) => { if (!list) return null; const set = new Set(list.filter((x) => !x.includes('*'))), re = list.filter((x) => x.includes('*')).map((x) => new RegExp('^' + x.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$')); return (n) => set.has(n) || re.some((r) => r.test(n)); };
const srcOf = (o) => o.extensions?.EXT_texture_webp?.source ?? o.source;
export function createModels({ view, light, renderer, theme }) {
  const many = !!renderer.extensions.get('WEBGL_multi_draw'), packs = new Map(), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), M = { packs };
  const bitmap = async (blob) => { try { return await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); } catch { return await createImageBitmap(blob); } };
  const file = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`Нет файла ${url} (${r.status})`); return bitmap(await r.blob()); };
  const texOf = (img, color, channel = 0) => { const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.channel = channel; t.needsUpdate = true; return t; };
  /** Раскодировать картинки заранее: потом материалы собираются сразу, без догрузки на глазах. */
  M.load = async (glb, base = '', place = null) => {
    if (packs.has(glb)) return packs.get(glb); const P = { glb, place, imgs: [], mats: new Map(), geos: new Map(), texs: new Map(), far: new Set() }; packs.set(glb, P);
    P.imgs = await Promise.all((glb.json.images ?? []).map((_, i) => { const o = glb.image(i); return o.bytes ? bitmap(new Blob([o.bytes], { type: o.mime })) : file(base + o.uri); })); return P;
  };
  function texture(P, ref, color) {
    if (!ref) return null; const tr = ref.extensions?.KHR_texture_transform, key = JSON.stringify([ref.index, color, ref.texCoord ?? 0, tr]); let t = P.texs.get(key); if (t) return t;
    const o = P.glb.textures[ref.index], s = P.glb.samplers[o.sampler] ?? {}, src = srcOf(o); t = texOf(P.imgs[src], color, tr?.texCoord ?? ref.texCoord ?? 0); t.wrapS = THREE[WRAP[s.wrapS ?? 10497]]; t.wrapT = THREE[WRAP[s.wrapT ?? 10497]];
    if (tr) { if (tr.offset) t.offset.fromArray(tr.offset); if (tr.scale) t.repeat.fromArray(tr.scale); if (tr.rotation) t.rotation = tr.rotation; } P.texs.set(key, t); return t;
  }
  /** Материал glTF → three. kind: 'dyn' — свет из проб, 'static' — карта освещения lm, 'far' — задник, светит сам. */
  M.material = (glb, i, kind = 'dyn', { lm = null, colors = false, skin = false, room = null, layer = null, tweak } = {}) => {
    const P = packs.get(glb), key = [i, kind, lm?.file ?? '', colors, skin, room?.id ?? '', layer ?? ''].join(); let m = tweak ? null : P.mats.get(key); if (m) return m;
    const o = glb.materials[i] ?? {}, p = o.pbrMetallicRoughness ?? {}, x = o.extensions ?? {}, c = p.baseColorFactor ?? [1, 1, 1, 1], blend = o.alphaMode === 'BLEND', orm = texture(P, p.metallicRoughnessTexture, false), coat = x.KHR_materials_clearcoat;
    const col = new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace), map = texture(P, p.baseColorTexture, true), common = { name: o.name, color: col, map, vertexColors: colors, transparent: blend, opacity: c[3], alphaTest: o.alphaMode === 'MASK' ? o.alphaCutoff ?? 0.5 : 0, side: o.doubleSided && kind === 'static' && !blend ? THREE.DoubleSide : THREE.FrontSide, depthWrite: !blend };
    const power = x.KHR_materials_emissive_strength?.emissiveStrength ?? 1, e = o.emissiveFactor, lamp = e && e.some((v) => v > 0) && !o.emissiveTexture && !p.baseColorTexture;      // лампа, неон, экран: ровный свет, цвет — в вершинах или в emissiveFactor
    if (kind === 'far' || lamp) {
      const same = 'glow' + power + colors + (colors ? '' : e) + (layer ?? ''); if (lamp && (m = P.mats.get(same))) { P.mats.set(key, m); return m; }
      m = new THREE.MeshBasicMaterial({ ...common, fog: false }); if (o.emissiveTexture) m.map = texture(P, o.emissiveTexture, true); if (lamp) m.color.setRGB(...(colors ? [1, 1, 1] : e), THREE.LinearSRGBColorSpace); m.color.multiplyScalar(power); P.far.add(m); if (layer) (P.glows ??= []).push({ m, layer, full: m.color.clone() }); m.userData.place = P.place; P.mats.set(key, m); if (lamp) P.mats.set(same, m); return m;
    }
    m = new (coat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ ...common, metalness: p.metallicFactor ?? 1, roughness: p.roughnessFactor ?? 1, roughnessMap: orm, metalnessMap: (p.metallicFactor ?? 1) > 0 ? orm : null, normalMap: texture(P, o.normalTexture, false), emissive: new THREE.Color().setRGB(...(o.emissiveFactor ?? [0, 0, 0]), THREE.LinearSRGBColorSpace), emissiveMap: texture(P, o.emissiveTexture, true), emissiveIntensity: power, ...(coat && { clearcoat: coat.clearcoatFactor ?? 0, clearcoatRoughness: coat.clearcoatRoughnessFactor ?? 0 }) });
    if (m.normalMap) m.normalScale.set(1, -1).multiplyScalar(o.normalTexture.scale ?? 1); if (lm && kind === 'static') { m.lightMap = lm.tex; m.lightMapIntensity = lm.range; if (lm.adds) m.userData.adds = lm.adds; } if (blend) m.premultipliedAlpha = true;      // развёртка glTF идёт сверху вниз: зелёный канал рельефа наоборот
    m.userData.place = P.place; if (o.occlusionTexture && !lm) m.aoMap = texture(P, o.occlusionTexture, false); tweak?.(m); light.teach(m, blend ? 'glass' : lm ? 'static' : kind === 'actor' ? 'actor' : 'dyn', room); if (!tweak) P.mats.set(key, m); return m;
  };
  const attr = (a) => new THREE.BufferAttribute(a.a, a.n, a.norm);
  /** Сетка одной детали: m — матрица узла в осях модели; единичную не трогаем, буфер идёт на видеокарту как есть. */
  M.geometry = (P, prim, m) => {
    const key = m ? m.map((v) => Math.round(v * 1e5)).join() : ''; let by = P.geos.get(prim); if (!by) P.geos.set(prim, by = new Map()); let g = by.get(key); if (g) return g;
    g = new THREE.BufferGeometry(); const a = prim.at, one = !m || key === '100000,0,0,0,0,100000,0,0,0,0,100000,0,0,0,0,100000';
    g.setAttribute('position', one ? attr(a.POSITION) : new THREE.BufferAttribute(Float32Array.from(P.glb.floats(a.POSITION)), 3)); if (a.NORMAL) g.setAttribute('normal', one ? attr(a.NORMAL) : new THREE.BufferAttribute(Float32Array.from(P.glb.floats(a.NORMAL)), 3));
    if (a.TEXCOORD_0) g.setAttribute('uv', attr(a.TEXCOORD_0)); if (a.TEXCOORD_1) g.setAttribute('uv1', attr(a.TEXCOORD_1)); if (a.COLOR_0) g.setAttribute('color', attr(a.COLOR_0)); if (a.JOINTS_0) { g.setAttribute('skinIndex', attr(a.JOINTS_0)); g.setAttribute('skinWeight', attr(a.WEIGHTS_0)); }
    g.setIndex(new THREE.BufferAttribute(prim.idx instanceof Uint8Array ? Uint16Array.from(prim.idx) : prim.idx, 1)); if (!one) g.applyMatrix4(new THREE.Matrix4().fromArray(m)); if (!a.NORMAL) g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox(); by.set(key, g); return g;
  };
  /** Модель предмета → группа сеток. Тени отбрасывает и ловит. */
  M.mesh = (model, { kind = 'dyn', room = null } = {}) => { const P = packs.get(model.glb), o = new THREE.Group(); if (!P) throw new Error('Модель ' + model.name + ': картинки ещё не загружены'); for (const { prim, m } of model.prims) { const mat = M.material(model.glb, prim.mat, kind, { colors: !!prim.at.COLOR_0, room }), e = new THREE.Mesh(M.geometry(P, prim, m), mat); e.castShadow = e.receiveShadow = false; if (mat.transparent) e.renderOrder = 5; o.add(e); } return o; };
  /** Контур: та же форма, но вершины сварены и нормали сглажены — раздутая оболочка не рвётся на рёбрах. */
  M.outline = (model) => {
    const map = new Map(), pos = [], nor = [], idx = []; for (const { prim, m } of model.prims) { const a = model.glb.floats(prim.at.POSITION), my = []; for (let i = 0; i < a.length; i += 3) { const v = mPoint(m, [a[i], a[i + 1], a[i + 2]]), k = v.map((q) => Math.round(q * 1500)).join(); let j = map.get(k); if (j === undefined) { map.set(k, j = pos.length / 3); pos.push(...v); nor.push(0, 0, 0); } my.push(j); } for (const i of prim.idx) idx.push(my[i]); }
    for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], u = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]), v = [0, 1, 2].map((k) => pos[c + k] - pos[a + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [a, b, c]) for (let k = 0; k < 3; k++) nor[q + k] += n[k]; }
    for (let i = 0; i < nor.length; i += 3) { const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
  };
  /** Средний цвет модели: осколки и крошки того же цвета, что вещь. */
  const tints = new Map(), dot = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  M.colors = (model) => { let t = tints.get(model); if (t) return t; const P = packs.get(model.glb); t = [...new Set(model.prims.map((p) => p.prim.mat))].map((i) => { const p = model.glb.materials[i]?.pbrMetallicRoughness ?? {}, c = new THREE.Color().setRGB(...(p.baseColorFactor ?? [1, 1, 1]).slice(0, 3), THREE.LinearSRGBColorSpace), ref = p.baseColorTexture; if (ref) { dot.drawImage(P.imgs[srcOf(model.glb.textures[ref.index])], 0, 0, 1, 1); const d = dot.getImageData(0, 0, 1, 1).data; c.multiply(new THREE.Color().setRGB(d[0] / 255, d[1] / 255, d[2] / 255, THREE.SRGBColorSpace)); } return '#' + c.getHexString(); }); tints.set(model, t); return t; };

  /** Откуда снимать небо и улицу, если точки нет: первый ракурс или середина проб, а не середина коробки — у крыши она под полом. */
  const openAt = (P) => { const s = Object.values(P.data.json.shots ?? {})[0]; if (s) return s.at; const a = P.probes.map((p) => p.at), m = [0, 1, 2].map((k) => a.map((p) => p[k]).sort((x, y) => x - y)[a.length >> 1]); return a.reduce((b, p) => Math.hypot(...p.map((v, k) => v - m[k])) < Math.hypot(...b.map((v, k) => v - m[k])) ? p : b, a[0]); };
  /** Картинки места — на видеокарту заранее, чтобы первый кадр в нём не споткнулся. */
  M.upload = async (P, rest) => { const all = new Set([...P.pack.texs.values(), ...P.maps.flatMap((m) => [m.tex, ...(m.adds?.tex ?? [])])]); for (const t of all) { renderer.initTexture(t); await rest?.(); } return all.size; };

  // ---------- место целиком ----------
  M.place = async (P, { see, rest = null } = {}) => {
    const { glb, json, url } = P.data, pl = P.lit = light.place(P.name), pack = await M.load(glb, url, P.name), root = new THREE.Group(); root.name = 'place:' + P.name;
    const maps = await Promise.all((json.lightmaps ?? []).map(async (l) => { const tex = texOf(await file(url + l.file), false, 1); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.anisotropy = 4; const adds = l.add?.length ? { tex: await Promise.all(l.add.slice(0, 2).map(async (a) => { const t = texOf(await file(url + a.file), false, 1); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; return t; })), cols: l.add.slice(0, 2).flatMap((a) => [0, 1, 2].map(() => new THREE.Vector3())), who: l.add.slice(0, 2).flatMap((a) => [0, 1, 2].map((i) => a.layers[i] ? { layer: a.layers[i], range: [a.range].flat()[i] ?? 1 } : null)) } : null; return { ...l, tex, adds, has: maskOf(l.nodes) }; }));
    const lmOf = (n) => n.extras.lm !== undefined ? maps[n.extras.lm] : maps.find((l) => l.has?.(n.name)) ?? maps[+(/_lm(\d+)/.exec(n.name)?.[1] ?? 0)] ?? null;
    // комната узла: static_<комната>_…, extras.room или та, где его середина; static_ext_… — улица
    const list = P.reflect.map((r, i) => ({ id: r.id ?? 'room' + i, ...r })), mid = [0, 1, 2].map((k) => (P.min[k] + P.max[k]) / 2); if (!list.length) list.push(P.probes.length && P.max[1] - P.min[1] > 5 ? { id: 'open', at: openAt(P) } : { id: 'room', at: [mid[0], P.min[1] + 1.5, mid[2]], min: P.min, max: P.max });
    if (P.statics.some((n) => n.name.split('_')[1] === 'ext') && !list.some((r) => r.id === 'ext')) list.push({ id: 'ext', at: [mid[0], P.min[1] + 1.6, P.max[2] + 4.5] }); light.setRooms(list, pl); await rest?.();
    const roomOf = (n) => { const id = n.extras.room ?? n.name.split('_')[1]; if (pl.rooms.has(id)) return pl.rooms.get(id); const a = glb.json.accessors[glb.json.meshes[n.mesh].primitives[0].attributes.POSITION], c = a.min?.map((v, k) => (v + a.max[k]) / 2) ?? [0, 0, 0]; return light.roomAt(mPoint(n.w, c), pl); };
    if (json.sun?.mask) light.setSun(json.sun, texOf(await file(url + json.sun.mask.file), false), pl); else light.setSun(null, null, pl);
    for (const n of P.statics) { if (n.mesh === null) continue; await rest?.(); const room = roomOf(n); for (const prim of glb.mesh(n.mesh).prims) { const far = n.name.startsWith('far_'), lm = !far && prim.at.TEXCOORD_1 ? lmOf(n) : null, mat = M.material(glb, prim.mat, far ? 'far' : 'static', { lm, colors: !!prim.at.COLOR_0, room: far ? null : room, layer: n.extras.layer ?? null }), geo = M.geometry(pack, prim, null), e = !mat.transparent && prim.idx.length / 3 > SHADE.HEAVY && many && pieces(geo, mat) || new THREE.Mesh(geo, mat); if (e.isBatchedMesh) e.userData.whole = geo; e.name = n.name; e.userData.room = room; e.userData.far = far; e.matrixAutoUpdate = false; e.matrix.fromArray(n.w); e.matrixWorldNeedsUpdate = true; e.receiveShadow = !far; if (mat.transparent) e.renderOrder = 6; if (far && /sky/.test(n.name + mat.name)) { e.renderOrder = 5; e.frustumCulled = false; mat.depthWrite = false; mat.side = THREE.DoubleSide; } root.add(e); } }
    P.root = root; P.maps = maps; P.far = pack.far; P.glows = pack.glows ?? []; P.pack = pack; root.visible = false; view.scene.add(root); root.updateMatrixWorld(true);
    if (P.probes.length) { const lo = [0, 1, 2].map((k) => Math.max(P.min[k], Math.min(...P.probes.map((p) => p.at[k])) - 0.8)), hi = [0, 1, 2].map((k) => Math.min(P.max[k], Math.max(...P.probes.map((p) => p.at[k])) + 0.8)); const o = { min: lo, max: hi, see, place: pl }; if (rest) await light.setProbesSlow(P.probes, o, rest); else light.setProbes(P.probes, o); }
    return P;
  };
  return M;
}
