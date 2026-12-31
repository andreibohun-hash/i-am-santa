/* kit/beam.js — фонарик на картинке: корпус в руке, карта тени от него, пыль в воздухе и ослепление камеры.
   Свет на поверхностях считает шейдер места (light.js, BEAM), луч в воздухе и блик в объективе — путь кадра (stage.js). Куда светит — решает kit/torch.js. */
import { THREE } from './three.js';
import { WINDOW, BEAM } from './light.js';
import { TORCH } from './torch.js';
import { DEG, clamp, lerp, ease, sub } from './math.js';

export const DUST = { N: 2600, BOX: 3.6, SIZE: 0.0045 };      // пылинок вокруг камеры, м: сторона куба, поперечник пылинки
const TINT = { belly: [0.23, 0.06, 0.045], body: [0.2, 0.14, 0.12], face: [0.6, 0.45, 0.38], npc: [0.34, 0.26, 0.21], world: [0.42, 0.37, 0.31] };      // цвет отсвета от того, куда попал

export function createBeam({ view, torch, W }) {
  const { renderer, scene, camera, light } = view, U = light.U, V = () => new THREE.Vector3(), root = new THREE.Group(), spot = new THREE.SpotLight(0xffffff, 0, 15, 30 * DEG), B = { root, blind: 0, calls: 0, tris: 0 }; root.name = 'фонарик'; root.userData.person = true; root.visible = false; scene.add(root);
  // ---------- корпус: рифлёный металл, горячее стекло ----------
  const metal = light.teach(new THREE.MeshStandardMaterial({ color: '#23262b', roughness: 0.42, metalness: 0.15 })), rubber = light.teach(new THREE.MeshStandardMaterial({ color: '#121315', roughness: 0.75 })), glow = new THREE.MeshBasicMaterial({ color: 0x000000 }), cup = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const ring = (pts, n = 20) => new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), n).rotateX(Math.PI / 2), one = (list, m) => { const pos = [], nor = [], uv = [], idx = []; for (const g of list) { const b = pos.length / 3; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array); for (const i of g.index.array) idx.push(i + b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); root.add(new THREE.Mesh(g, m)); };
  one([ring([[0, -0.085], [0.013, -0.085], [0.0155, -0.081], [0.0155, -0.066], [0.0145, -0.064], [0.0145, 0.05], [0.017, 0.054], [0.026, 0.078], [0.027, 0.1], [0.0255, 0.102], [0.0235, 0.1]])], metal); one(Array.from({ length: 7 }, (_, i) => ring([[0.0145, -0.052 + i * 0.013], [0.0162, -0.05 + i * 0.013], [0.0162, -0.044 + i * 0.013], [0.0145, -0.042 + i * 0.013]], 14)), rubber);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.0238, 24), cup); lens.position.z = 0.0985; root.add(lens); const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.0125, 18), glow); bulb.position.z = 0.0992; root.add(bulb);
  // ---------- тень: карта глубины от лампы, рисует её сам three.js ----------
  const sh = spot.shadow; sh.mapSize.set(1024, 1024); sh.camera.near = 0.12; sh.camera.far = 15; sh.autoUpdate = true; spot.castShadow = true;
  const casts = (o) => o.isMesh && o.visible && !o.castShadow && o.material?.userData?.lit && o.material.userData.lit !== 'glass' && !o.material.transparent && !o.material.alphaToCoverage;
  // карту глубины three.js рисует только изнутри кадра, поэтому зовём её из пустой сцены с одной невидимой точкой
  const stub = new THREE.Scene(), pin = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })); pin.frustumCulled = false; stub.add(pin); pin.onBeforeRender = () => renderer.shadowMap.render([spot], scene, camera);
  let tick = 0; const flip = [], hid = [];
  function shadows(rung) {
    const every = rung < 1 ? 1 : rung < 4 ? 2 : 3, size = rung < 3 ? 1024 : 512; if (tick++ % every && U.tMap.value !== U.tNone.value) return; if (sh.mapSize.x !== size) { sh.mapSize.set(size, size); sh.map?.depthTexture?.dispose(); sh.map?.dispose(); sh.map = null; }
    const S = renderer.shadowMap, need = S.needsUpdate, c0 = renderer.info.render.calls, t0 = renderer.info.render.triangles; flip.length = 0; hid.length = 0; root.visible = false;
    // место — грубой копией (kit/shade.js), люди и вещи — сами; кто держит фонарь, стоит за лампой, живот игрока — за камерой
    const go = (o) => { if (!o.visible || o.isBatchedMesh || o.userData.p?.model.glb && o.parent === scene) return; if (casts(o)) { o.castShadow = true; flip.push(o); } for (const e of o.children) go(e); }, off = (o) => { if (o.visible) { o.visible = false; hid.push(o); } };
    for (const P of view.places.values()) if (P.shade) { P.shade.visible = P.on; if (P.on) { off(P.root); P.shade.userData.only(P === view.placed ? view.rooms.from(P, spot.position.toArray(), { dir: d.toArray(), v: spot.angle, h: spot.angle }) : null); } } for (const o of scene.children) if (o.userData.npc === torch.by || o.name === 'живот') off(o); go(scene); const props = view.propShade(); if (props) props.visible = true;
    scene.updateMatrixWorld(); S.needsUpdate = true; renderer.render(stub, camera); for (const o of flip) o.castShadow = false; for (const o of hid) o.visible = true; if (props) props.visible = false; for (const P of view.places.values()) if (P.shade) P.shade.visible = false; S.needsUpdate = need; root.visible = true; U.tMap.value = sh.map.depthTexture; U.tMat.value.copy(sh.matrix); B.calls = renderer.info.render.calls - c0; B.tris = renderer.info.render.triangles - t0;
  }
  // ---------- пыль: видна там, где её освещает луч или солнце ----------
  const dust = (() => {
    const g = new THREE.BufferGeometry(), a = new Float32Array(DUST.N * 3), k = new Float32Array(DUST.N); for (let i = 0; i < DUST.N; i++) { for (let j = 0; j < 3; j++) a[i * 3 + j] = (0.5 + (i + 1) * [0.8191725134, 0.6710436067, 0.5497004779][j]) % 1; k[i] = (i * 0.61803398875) % 1; } g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('seed', new THREE.BufferAttribute(k, 1));
    const m = new THREE.ShaderMaterial({ uniforms: { ...U, uT: { value: 0 }, uPx: { value: 1 }, uK: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute float seed; uniform float uT, uPx; varying vec3 vC; ${WINDOW} ${BEAM}
        void main(){ float B = ${DUST.BOX.toFixed(2)}, w = 6.283 * seed; vec3 p = position * B + vec3(sin(uT * .21 + w * 3.) * .16 + uT * .012, sin(uT * .17 + w * 5.) * .12 - uT * .018 * (.4 + seed), cos(uT * .19 + w * 7.) * .16); p = mod(p - cameraPosition + B * .5, B) - B * .5; float r = length(p); p += cameraPosition;
          vec3 l = p - tAt; float d2 = dot(l, l), k = tCol.r + tCol.g + tCol.b > 0. ? tShape(l / sqrt(d2)) * tSee(p, 1.) / (d2 + .12) : 0.; vec3 e = normalize(cameraPosition - p); float f = dot(l / sqrt(d2), e); f = .35 + 2.2 * pow(max(f, 0.), 6.);      // против света пылинка горит
          vC = tCol * k * f * .26 + sCol * sunAt(p, 1.) * .02 * (.4 + 2. * pow(max(dot(sDir, e), 0.), 4.)); vC *= (.3 + .7 * seed) * (1. - smoothstep(B * .34, B * .5, r)) * smoothstep(.12, .5, r) * (.6 + .4 * sin(uT * (1. + seed * 2.) + w * 9.));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); float s = ${DUST.SIZE} * (.5 + seed) * uPx / gl_Position.w, c = min(s, 1.5) / 1.5; vC *= c * c; gl_PointSize = max(s, 1.5); if (vC.r + vC.g + vC.b < .004) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: 'varying vec3 vC; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float a = 1. - smoothstep(.25, 1., length(q)); gl_FragColor = vec4(min(vC, vec3(6.)) * a, 0.); }' });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 20; p.userData.person = true; p.name = 'пыль'; p.visible = false; scene.add(p); return p;
  })();
  B.dust = dust;

  const col = new THREE.Color(), z = new THREE.Vector3(0, 0, 1), d = V(), p = V(), T = torch; let bounce = [0, 0, 0], clear = 0;
  /** Каждый кадр перед отрисовкой: k — доля такта. */
  B.frame = (now, dt, k, rung) => {
    B.calls = B.tris = 0; const c = T.by && T.by !== 'player' && T.by !== 'spot' ? W.npc(T.by) : null, lit = T.level, G = view.stage.glare, sun = light.on && U.sCol.value.lengthSq() > 0; root.visible = !!T.by && T.by !== 'player'; const on = !!T.by && lit > 0.002;
    dust.visible = (on || sun) && rung < 5; if (dust.visible) { dust.material.uniforms.uT.value = now; dust.material.uniforms.uPx.value = view.size[1] * view.dpr() * (view.k ?? 1) / (2 * Math.tan(camera.fov * DEG / 2)) * 1; }
    if (T.by) {
      const to = T.ray(k), at = c ? c.handPos ?? T.grip(c) : T.put ?? T.at; d.set(...sub(to, at)); if (T.by === 'player') { p.set(0.17, -0.2, -0.05).applyQuaternion(camera.quaternion).add(camera.position); d.set(...to).sub(p); } else p.set(...at); d.normalize(); root.position.copy(p); root.quaternion.setFromUnitVectors(z, d); p.addScaledVector(d, T.by === 'player' ? 0 : 0.1);
      T.held = !!c?.handPos;
    }
    col.set(T.color); const flick = 1 - 0.03 * Math.max(0, Math.sin(now * 23) * Math.sin(now * 7.3)), I = on ? TORCH.POWER * (T.power + T.flare) * lit * flick : 0; glow.color.copy(col).multiplyScalar(lit * 46).addScalar(0.02); cup.color.copy(col).multiplyScalar(lit * 7).addScalar(0.03);
    U.tCol.value.set(col.r, col.g, col.b).multiplyScalar(I); if (on) {
      U.tAt.value.copy(p); U.tDir.value.copy(d); U.tCone.value = Math.tan(T.spread * DEG); spot.position.copy(p); spot.target.position.copy(p).add(d); spot.target.updateMatrixWorld(); spot.updateMatrixWorld(); spot.angle = Math.min(1.2, Math.atan(U.tCone.value * 1.85) + 0.02);
      // отсвет: пятно само светит обратно, цветом того, на что легло
      const h = T.hit, t = TINT[h.what] ?? TINT.world, w = 0.13 * (U.tCone.value / 0.287) ** 2 * 1.5, near = clamp(h.dist / 0.5); bounce = bounce.map((v, i) => lerp(v, h.what === 'air' ? 0 : t[i] * w * near, ease(dt, 0.05))); U.tHit.value.lerp(V().set(...h.pos), now - (B.at ?? -9) > 0.2 ? 1 : ease(dt, 0.03)); U.tNor.value.lerp(V().set(...h.n), ease(dt, 0.05)).normalize(); U.tBnc.value.set(col.r * bounce[0], col.g * bounce[1], col.b * bounce[2]).multiplyScalar(I); B.at = now; shadows(rung);
    } else U.tBnc.value.set(0, 0, 0);
    // ---------- в объектив ----------
    const e = camera.position, v = V().subVectors(e, p), D = v.length(), cs = on && T.by !== 'player' ? d.dot(v) / Math.max(D, 1e-3) : 0; clear = lerp(clear, on && cs > 0.5 && W.ray(p.toArray(), e.toArray(), { ignore: [T.by] }).clear ? 1 : 0, ease(dt, 0.04)); const q = Math.sqrt(Math.max(0, 1 - cs * cs)) / Math.max(cs, 1e-3) / U.tCone.value, face = cs > 0 ? Math.exp(-q * q * 5) + 0.12 * Math.exp(-q * q * 0.6) : 0;
    const night = lerp(1, 0.5, clamp((light.on ? U.kEnvL.value : 0.3) / 0.3)), blind = night * clear * lit * clamp(face) / (1 + D * D / 60) * Math.min(1.5, T.power + T.flare); v.copy(p).project(camera); const inside = v.z < 1 && Math.abs(v.x) < 1.25 && Math.abs(v.y) < 1.25; B.blind = lerp(B.blind, blind, ease(dt, blind > B.blind ? 0.06 : 0.5));
    G.x = v.x * 0.5 + 0.5; G.y = v.y * 0.5 + 0.5; G.k = v.z < 1 ? blind * (inside ? 1 : 0.35) : 0; G.col.copy(col); G.dim = B.blind; if (blind > 0.35 && inside && blind >= G.mark * 0.9) { G.ax = G.x; G.ay = G.y; G.mark = blind; } else G.mark *= Math.exp(-dt / 0.9);      // след на сетчатке держится там, где горело
  };
  return B;
}
