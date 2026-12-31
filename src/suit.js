/* src/suit.js — тело Санты: руки, рукава и живот рисует кит (hands.set('santa')); здесь — как они ведут себя в этой игре.
   Живот не занимает больше своей доли кадра, палец человека вдавливает его в той же точке, украшения болтаются на рукавах. */
import { THREE } from '../kit/three.js';
import { createRig } from '../kit/rig.js';
import { DEG, clamp, lerp, spring } from '../kit/math.js';

const V3 = (...a) => new THREE.Vector3(...a);
export const BODY = {
  tau: [0.07, 0.08, 0.17], stop: [0.07, 0.08, 0.2],      // с: разгон и остановка по размеру — вязкий только огромный, остальным стик послушен сразу
  radius: [0.34, 0.42, 0.5],                                // м: капсула по размеру
  low: 0.2, buckle: [0, 0.252, 0.0925], strap: 441,                     // живот ниже китового на пятую часть своей высоты в кадре; центр пряжки в модели и сколько вершин ремня идёт до неё
  keep: 38, ease: 0.45,                                     // смотришь вниз до стольких градусов — живот не вырастает в кадре; дальше видно его целиком
};

export async function createSuit({ g, size = 1 }) {
  const { view, hands } = g, { light } = view, P = g.player, S = { size, decor: [] };
  await hands.ready; const B = hands.belly;
  { const m = B.root.getObjectByName('strap'), a = m?.geometry.attributes.position; if (a && !m.geometry.userData.small) { m.geometry.userData.small = true; const [, y0, z0] = BODY.buckle; for (let i = BODY.strap; i < a.count; i++) a.setXYZ(i, a.getX(i) * 0.52, y0 + (a.getY(i) - y0) * 0.8, z0 + (a.getZ(i) - z0) * 0.52); a.needsUpdate = true; } }      // пряжка вдвое меньше: в «замри» главное — лицо
  // живот держит свою долю кадра: кит поднимает его к середине уже на полпути вниз
  const frame0 = B.frame; B.frame = (now, dt) => { frame0(now, dt); { const b = B.root.children[0], top = [-0.74, -0.52, -0.34], k = clamp(B.size, 0, 2), i = Math.min(1, Math.floor(k)), ay = lerp(top[i], top[i + 1], k - i); b.position.y -= BODY.low * (1 + ay) * Math.tan(view.camera.fov * DEG / 2) * Math.abs(b.position.z); } const p = P.pitch / DEG, d = -p < BODY.keep ? p : -BODY.keep + (p + BODY.keep) * BODY.ease; if (p < 0) { B.root.rotation.x = clamp(d, -77, 0) * DEG; B.root.updateMatrixWorld(true); } };
  /** Тычок в живот: x — поперёк −1…1, y — от ремня к гребню 0…1, sec — сколько палец вдавлен, k — сила. */
  S.poke = (x = 0.1, y = 0.7, sec = 0.5, k = 1) => { B.poke([x, y], { depth: 0.055 * k, sec, rip: 0.004 * k }); };
  S.pokeAt = (x = 0.1, y = 0.7) => B.point(x, y); let mark = [0, 0.7]; S.markPoke = (x, y) => { mark = [x, y]; };
  /** Встряхнуть живот: шаг, приземление, испуг. */
  S.kick = (v) => { const k = Math.min(1, Math.abs(v)); if (k > 0.05) B.poke([0, 0.8], { depth: 0.012 * k, sec: 0.02, rip: 0.006 * k }); };
  S.bump = () => B.bump();
  S.setSize = (n) => { S.size = n; B.set(n); P.col.setRadius(BODY.radius[n]); P.col.setHalfHeight(Math.max(0.05, P.height / 2 - BODY.radius[n])); };

  // ---------- чужой палец: у лепной фигуры рука до живота не дотягивается, поэтому кисть отдельная, в мире ----------
  const finger = new THREE.Group(); finger.visible = false; view.scene.add(finger); let arm = null;
  /** Рука человека к животу: от плеча from (точка мира) к месту тычка, out 0…1 — насколько вытянута. */
  S.finger = (who, from, out) => {
    finger.visible = out > 0.3; if (!finger.visible) { if (S.touch) { B.finger('who', null); S.touch = false; } return; }
    if (arm !== who.id) { arm = who.id; finger.clear(); const k = 0.006, skin = who.skin, m = createRig({ key: 'santa-finger-' + who.id, pal: g.theme.palette, mat: light.teach(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })), bones: [{ n: 'arm', up: null, p: [0, 0, 0] }], pieces: [
      { sculpt: [{ t: 'c', a: [0, 0, 0.005], b: [0, 0.002, 0.06], ra: 0.0082, rb: 0.0098, on: 'arm', k }, { t: 'b', p: [0.004, -0.006, 0.088], s: [0.024, 0.019, 0.025], round: 0.016, on: 'arm', k: 0.01 }, ...[-0.004, 0.011, 0.025].map((x, i) => ({ t: 'c', a: [x + 0.004, 0.004 - i * 0.002, 0.064], b: [x + 0.004, -0.02, 0.074], ra: 0.0095, rb: 0.009, on: 'arm', k: 0.004 })), { t: 'c', a: [-0.018, -0.008, 0.095], b: [-0.012, -0.022, 0.066], ra: 0.0095, rb: 0.009, on: 'arm', k: 0.006 }, { t: 'c', a: [0, -0.002, 0.1], b: [0, -0.002, 0.16], ra: 0.017, rb: 0.02, on: 'arm', k: 0.012 }], cell: 0.0045, k, soft: 0.004, c: skin },
      { sculpt: [{ t: 'c', a: [0, -0.002, 0.15], b: [0, -0.002, 0.33], ra: 0.031, rb: 0.036, on: 'arm', k }, { t: 'c', a: [0, -0.002, 0.142], b: [0, -0.002, 0.15], ra: 0.032, rb: 0.032, on: 'arm', k }], cell: 0.011, k, soft: 0.004, c: who.sleeve }] }); m.mesh.frustumCulled = false; m.mesh.scale.setScalar((who.size ?? 1) * 1.25); finger.add(m.mesh); }
    const n = B.normal(...mark), a = V3(...B.point(...mark)).addScaledVector(V3(...n), lerp(0.4, -0.045, clamp(out))), d = V3(...from).sub(a).normalize(); finger.position.copy(a); finger.quaternion.setFromUnitVectors(V3(0, 0, 1), d);
    if (out > 0.85) { B.finger('who', a.toArray()); S.touch = true; } else if (S.touch) { B.finger('who', null); S.touch = false; }
  };

  // ---------- украшения на рукавах: перед манжетой, поверх вязки ----------
  const HANG = { 'glass ball': '#cfe6ee', 'evidence tag': '#d9c79a', 'dino sticker': '#7fae3f', 'paper star': '#e8c33c', 'friendship band': '#c05a8a', trimmings: '#d9a441' }, brass = light.teach(new THREE.MeshStandardMaterial({ color: '#d9a441', roughness: 0.35, metalness: 0.7 }));
  S.hang = (what, i = S.decor.length) => {
    const h = hands.hands[i % 2 ? 0 : 1], o = new THREE.Group(), c = HANG[what] ?? '#b3202a', glass = what === 'glass ball' || !HANG[what], m = light.teach(new THREE.MeshStandardMaterial({ color: c, roughness: glass ? 0.1 : 0.7, metalness: glass ? 0.25 : 0 }));
    const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0014, 0.05, 5), brass); thread.position.y = -0.025; o.add(thread);
    if (glass) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.034, 22, 16), m), cap = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.012, 10), brass); b.position.y = -0.09; cap.position.y = -0.054; o.add(b, cap); }
    else { const b = new THREE.Mesh(what === 'paper star' ? new THREE.OctahedronGeometry(0.034, 0) : new THREE.BoxGeometry(0.052, 0.07, 0.004), m); b.position.y = -0.085; o.add(b); }
    o.traverse((x) => { x.frustumCulled = false; x.renderOrder = 3; }); view.front.add(o); S.decor.push({ o, h, k: S.decor.length >> 1, swing: { x: 0.9, v: 0 } }); return o;
  };
  S.undress = () => { for (const d of S.decor) d.o.removeFromParent(); S.decor = []; };
  /** Тяжёлый мягкий ход: сколько секунд набирать и гасить скорость. Кит читает FEEL каждый такт. */
  S.step = (FEEL) => { const now = Math.hypot(P.vel[0], P.vel[2]), want = Math.hypot(...P.move) * P.speed * P.slow; FEEL.RUN_TAU = want > now * 0.98 ? BODY.tau[S.size] : BODY.stop[S.size]; };
  const at = V3(), eye = V3(), q = new THREE.Quaternion(); let yaw = P.yaw;
  S.frame = (dt) => {
    const h = Math.min(dt, 0.05) || 0.001, turn = clamp((P.yaw - yaw) / h, -6, 6); yaw = P.yaw; const cam = view.camera;
    for (const d of S.decor) {      // висит отвесно от запястья, чуть ближе к глазам, чем мех манжеты: нитку и шарик видно всегда
      const b = d.h.rig?.bones.hand; if (!b) continue; b.getWorldPosition(at); eye.copy(cam.position).sub(at).normalize(); at.addScaledVector(eye, 0.075); at.y += 0.005 - d.k * 0.02;
      spring(d.swing, clamp(turn * 0.12, -0.8, 0.8), h, 60, 0.12); d.o.position.copy(at); d.o.quaternion.copy(cam.quaternion).multiply(q.setFromAxisAngle(V3(0, 0, 1), d.swing.x)); d.o.visible = d.h.g.visible !== false;
    }
  };
  /** Живот временно другого размера (в трубе он втиснут), ядро и капсула не меняются; null — вернуть. */
  S.squash = (k) => { B.set(k ?? S.size); };
  S.setSize(size); return S;
}
