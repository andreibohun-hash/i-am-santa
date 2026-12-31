/* kit/hands.js — руки игрока: главный персонаж серии. Всегда в кадре, живут своей жизнью: дышат, качаются от шага, тянутся к цели,
   берут, держат предмет в ладони, бьют, бросают, показывают жесты. Рисуются вторым проходом поверх мира — в стены не проваливаются.
   Место рук — в осях камеры: x вправо, y вверх, z на себя (вперёд — минус). Правая рука — образец, левая — зеркало. */
import { THREE } from './three.js';
import { createRig } from './rig.js';
import { createSuits } from './suit.js';
import { mulberry32 } from './pure.js';
import { DEG, clamp, lerp, ease, smooth, spring, add, sub, mul, mix, len, qEuler, qMul, qInv, qRot, qAxis, qSlerp, norm, Q0 } from './math.js';

/** Наборы рук. fingers — сколько, fat — толщина, long — длина пальцев; claw — ногти; sleeve — рукав; fur — клочья шерсти.
    suit — руки из модели (kit/art/<имя>.glb, собирает tools/hands): bend — предел сгиба двух суставов в градусах, pad — толщина ладони, м; belly — ступень живота 0–2. */
export const ARMS = {
  human: { skin: '#f0b48e', tip: '#f7a58a', sleeve: '#3f8fe8', cuff: '#ffffff', fingers: 4, fat: 1, long: 1, size: 1.12 },
  work: { skin: '#f7a928', tip: '#ffbe4d', sleeve: '#2f6f86', cuff: '#e07f1d', fingers: 4, fat: 1.28, long: 0.94, size: 1.16, puff: 1.25 },
  alien: { skin: '#4fc9b0', tip: '#b8ff9e', sleeve: '#6a57c9', cuff: '#ffd34d', fingers: 3, fat: 1.12, long: 1.42, size: 1.2, bulb: 1.55 },
  fur: { skin: '#7a4a2e', tip: '#c98f68', palm: '#d9a27c', fingers: 4, fat: 1.5, long: 0.86, size: 1.2, claw: '#3a2a20', fur: 42, arm: 1.5 },
  santa: { suit: 'santa', fingers: 1, fat: 1.7, long: 1, size: 1.06, bend: [66, 74], pad: 0.02, belly: 1, elbow: [0.62, -0.5, -0.1], pinch: [-0.07, -0.03, -0.12] },
};
// Позы. p — место кисти, r — поворот [наклон вверх, внутрь, крен], c — сжатие пальцев 0–1 (число или на каждый), th — большой палец, sp — разведение.
// ax, ay — доли полуэкрана: рука стоит у края любого экрана одинаково.
export const HAND = {
  idle: { ax: 0.66, ay: -0.8, z: -0.54, r: [58, -8, 14], c: [0.2, 0.26, 0.32, 0.4], th: 0.12, sp: 0.55 },
  open: { ax: 0.5, ay: -0.42, z: -0.6, r: [34, 14, 30], c: 0.1, th: 0, sp: 1 },
  fists: { ax: 0.62, ay: -0.5, z: -0.52, r: [34, 16, 64], c: 1, th: 0.9, sp: 0 },
  hold: { ax: 0.52, ay: -0.42, z: -0.54, r: [30, 16, 78], c: 0.7, th: 0.5, sp: 0.1 },
  two: { ax: 0.5, ay: -0.42, z: -0.62, r: [22, 0, 84], c: 0.24, th: 0.2, sp: 0.4 },
  drag: { ax: 0.56, ay: -0.34, z: -0.72, r: [52, 4, 8], c: 0.3, th: 0.2, sp: 0.5 },
  beam: { ax: 0.78, ay: -0.52, z: -0.62, r: [66, 6, 6], c: 0.16, th: 0, sp: 1, buzz: 1 },
  phone: { ax: 0.34, ay: -0.3, z: -0.46, r: [62, 10, 80], c: 0.5, th: 0.35, sp: 0.1 },
  write: { ax: 0.2, ay: -0.06, z: -0.62, r: [38, 6, 40], c: 0.72, th: 0.7, sp: 0 },
  hide: { ax: 0.75, ay: -2, z: -0.5, r: [0, 10, 20], c: 0.5, th: 0.3, sp: 0 },
};
// Хваты по форме предмета. r — поворот кисти, c, th, sp — пальцы. Сам выбирается по размерам; у предмета можно задать hold: { grip: 'cup' }.
export const GRIPS = {
  wrap: { r: [14, 18, 80] },      // обхватить сбоку: кружка, бутылка — пальцы сжаты по толщине
  stick: null,     // в кулак за конец: бита, сковорода
  cup: { r: [26, 34, 158], c: [0.3, 0.26, 0.28, 0.34], th: 0.1, sp: 1 },      // снизу на ладони: мяч, торт, ваза, шляпа
  tray: { r: [4, 30, 172], c: 0.02, th: 0, sp: 1 },      // широкое дно: блюдо, поля шляпы, коробка — на плоской ладони
  flat: { r: [16, 62, 52], c: [0.2, 0.22, 0.26, 0.32], th: 0.45, sp: 0.35 },      // за край: книга, письмо — большой палец спереди, остальные сзади
  pinch: { r: [36, 24, 62], c: [0.5, 0.56, 0.72, 0.82], th: 0.55, sp: 0.1 },      // щепотью: монета, ключ, мел
};
// Жесты: дорожка [доля времени, поза поверх обычной]. both — обеими руками.
export const GESTURES = {
  wave: { sec: 1.3, ax: 0.5, ay: -0.36, z: -0.56, r: [78, 0, -8], c: 0.03, th: 0, sp: 0.8, wag: [0, 0, 22] },
  thumbs: { sec: 1.1, ax: 0.34, ay: -0.32, z: -0.5, r: [8, 30, 88], c: 1, th: -0.6, sp: 0 },
  point: { sec: 0.9, ax: 0.18, ay: -0.16, z: -0.66, r: [14, 6, 30], c: [0, 1, 1, 1], th: 0.8, sp: 0 },
  shh: { sec: 1.2, ax: 0.05, ay: -0.34, z: -0.46, r: [82, 8, 90], c: [0, 1, 1, 1], th: 0.8, sp: 0 },
  shrug: { sec: 1.1, ax: 0.6, ay: -0.26, z: -0.56, r: [34, -26, 178], c: 0.12, th: 0, sp: 0.8, both: true },
  clap: { sec: 1.1, ax: 0.09, ay: -0.24, z: -0.56, r: [42, 6, 88], c: 0.05, th: 0.1, sp: 0.1, both: true, clap: 1 },
  cheer: { sec: 1.2, ax: 0.56, ay: -0.3, z: -0.58, r: [70, 0, 50], c: 1, th: 0.8, sp: 0, both: true, wag: [10, 0, 0] },
  roar: { sec: 1.2, ax: 0.6, ay: -0.32, z: -0.56, r: [84, -8, 0], c: 0.42, th: 0.1, sp: 1, both: true, wag: [4, 0, 8] },
  blast: { sec: 0.5, ax: 0.12, ay: -0.06, z: -0.8, r: [80, 0, 0], c: 0, th: 0, sp: 1 },
  take: { sec: 0.3, ax: 0.1, ay: -0.1, z: -0.85, r: [16, 6, 20], c: 0.35, th: 0.1, sp: 0.6 },
};

const FN = 4, PINCH = [-0.046, -0.03, -0.112], gripQ = (r) => qMul(qEuler(r[0], 0, 0), qMul(qEuler(0, r[1], 0), qEuler(0, 0, -r[2])));      // PINCH — где сходятся кончики большого и указательного
function armRig(o, pal, mat) {      // правая рука; пальцы вдоль −z, ладонь вниз, большой палец влево
  const s = o.size, f = o.fat, nF = o.fingers, w = 0.047 * (o.palmW ?? 1) * (f > 1.4 ? 1.3 : f > 1.1 ? 1.12 : 1), r = 0.0112 * f, L = [0.074, 0.082, 0.077, 0.062].map((v) => v * o.long), xs = Array.from({ length: nF }, (_, i) => (i / (nF - 1) * 2 - 1) * (w - r * 0.75)), zs = [-0.088, -0.094, -0.091, -0.083];
  const bones = [{ n: 'hand', up: null, p: [0, 0, 0] }, { n: 'arm', up: 'hand', p: [0, 0, 0] }], P = [];
  xs.forEach((x, i) => { bones.push({ n: 'a' + i, up: 'hand', p: [x, 0, zs[i]] }, { n: 'b' + i, up: 'a' + i, p: [0, 0, -L[i] * 0.52] }); P.push({ t: 'c', a: [x, 0, zs[i] + 0.012], b: [x * 1.05, -0.001, zs[i] - L[i] * 0.5], ra: r * 1.06, rb: r, on: 'a' + i, k: 0.006 }, { t: 'c', a: [x * 1.05, -0.001, zs[i] - L[i] * 0.54], b: [x * 1.1, -0.003, zs[i] - L[i]], ra: r, rb: r * 0.95 * (o.bulb ?? 1), on: 'b' + i, c: o.tip, k: 0.006 }); });
  const tr = r * 1.2; bones.push({ n: 't0', up: 'hand', p: [-w * 0.82, -0.006, -0.026] }, { n: 't1', up: 't0', p: [-0.026, -0.003, -0.026] });
  P.push({ t: 'c', a: [-w * 0.7, -0.006, -0.022], b: [-w * 0.82 - 0.026, -0.009, -0.052], ra: tr * 1.12, rb: tr, on: 't0', k: 0.014 }, { t: 'c', a: [-w * 0.82 - 0.026, -0.009, -0.052], b: [-w * 0.82 - 0.04, -0.011, -0.052 - 0.034 * o.long], ra: tr, rb: tr * 0.9 * (o.bulb ?? 1), on: 't1', c: o.tip, k: 0.01 });
  P.push({ t: 'b', p: [0, 0, -0.05], s: [w, 0.0175 * Math.max(1, f * 0.9), 0.046], round: 0.017, on: 'hand', k: 0.016 }, { t: 's', p: [-w * 0.55, -0.01, -0.034], s: [0.02 * f, 0.016 * f, 0.03], on: 'hand', c: o.palm ?? o.tip, k: 0.014 }, { t: 's', p: [w * 0.45, -0.0125, -0.05], s: [0.017 * f, 0.011 * f, 0.034], on: 'hand', c: o.palm ?? o.tip, k: 0.014 });
  const A = o.arm ?? 1; P.push({ t: 'c', a: [0, 0, 0.002], b: [0, 0, 0.12], ra: 0.026 * A, rb: 0.033 * A, on: 'arm', k: 0.03 }); if (!o.sleeve) P.push({ t: 'c', a: [0, 0, 0.12], b: [0, 0, 0.5], ra: 0.034 * A, rb: 0.055 * A, on: 'arm', k: 0.03 });
  if (o.fur) {      // шерсть вылеплена: клочья рядами лежат по руке к локтю, концы приподняты; немного на тыльной стороне кисти
    const R = mulberry32(11), tint = () => { const x = R(); return x < 0.3 ? shade(o.skin, 0.84) : x < 0.55 ? shade(o.skin, 1.16) : o.skin; }, rows = Math.ceil(o.fur / 6), at = (a, ra, z) => [Math.sin(a) * ra, Math.cos(a) * ra, z];
    for (let i = 0; i < o.fur; i++) { const row = i / 6 | 0, a = ((i % 6) / 6 * 360 + (row % 2) * 30 + (R() - 0.5) * 16) * DEG, z = 0.02 + row / rows * 0.34 + R() * 0.012, ra = (0.026 + z * 0.045) * A, l = 0.052 + R() * 0.018; P.push({ t: 'c', a: at(a, ra - 0.006, z), b: at(a + (R() - 0.5) * 0.2, ra + l * 0.045 * A + 0.013, z + l), ra: 0.0155 + z * 0.012, rb: 0.0042, on: 'arm', k: 0.007, c: tint() }); }
    for (let i = 0; i < 5; i++) { const x = ((i % 3) - 1 + (i > 2 ? 0.5 : 0)) * w * 0.55, z = i > 2 ? -0.012 : -0.034; P.push({ t: 'c', a: [x, 0.017 * f * 0.75, z], b: [x * 1.05, 0.017 * f * 0.75 + 0.013, z + 0.034], ra: 0.0115, rb: 0.004, on: 'hand', k: 0.007, c: tint() }); }
  }
  const pieces = [{ sculpt: P, cell: f > 1.4 ? 0.008 : 0.0064, k: 0.014, soft: 0.006, c: o.skin }];
  if (o.sleeve) { const q = o.puff ?? 1; pieces.push({ sculpt: [{ t: 'c', a: [0, 0, 0.066], b: [0, 0, 0.5], ra: 0.043 * q, rb: 0.07 * q, on: 'arm' }, { t: 's', p: [0.012, 0.012, 0.17], s: [0.052 * q, 0.05 * q, 0.04], on: 'arm' }, { t: 's', p: [-0.008, -0.004, 0.3], s: [0.062 * q, 0.06 * q, 0.05], on: 'arm' }, { t: 'c', a: [0, 0, -0.02], b: [0, 0, 0.045], ra: 0.036 * q, rb: 0.036 * q, on: 'arm', cut: true, k: 0.004 }], cell: 0.013, k: 0.02, c: o.sleeve }, { b: 'arm', parts: [{ g: 'o', c: o.cuff, p: [0, 0, 0.048], s: [0.0405 * q, 0.0405 * q, 0.0115 * q] }, { g: 'c', c: o.cuff, p: [0, 0, 0.064], s: [0.047 * q, 0.034, 0.047 * q], r: [90, 0, 0] }] }); }
  if (o.claw) pieces.push(...xs.map((x, i) => ({ b: 'b' + i, parts: [{ g: 'k', c: o.claw, p: [0, 0.004, -L[i] * 0.5 - r * 0.7], s: [r * 0.55, 0.026, r * 0.5], r: [-78, 0, 0] }] })));
  return createRig({ bones, pieces, pal, mat, key: 'arm' + JSON.stringify(o) });
}
const UP = new THREE.Vector3(0, 1, 0), shade = (c, k) => '#' + [1, 3, 5].map((i) => Math.round(clamp(parseInt(c.slice(i, i + 2), 16) * k, 0, 255)).toString(16).padStart(2, '0')).join('');
const QS = (o, q) => o.quaternion.set(q[0], q[1], q[2], q[3]);

export function createHands({ view, W, theme, kind = 'human' }) {
  const P = W.player, root = new THREE.Group(); view.front.add(root);
  const hands = ['R', 'L'].map((s) => ({ s, sg: s === 'R' ? 1 : -1, g: new THREE.Group(), pos: [0, -0.6, -0.5], q: Q0, v: [0, 0, 0], curl: [0.4, 0.4, 0.4, 0.4], th: 0.3, sp: 0.3, act: null, gest: null }));
  for (const h of hands) { h.g.scale.x = h.sg; root.add(h.g); }
  const st = { pose: null, sway: [0, 0], yaw: P.yaw, pitch: P.pitch, side: 0, grabAt: -9, carry: null, want: 0, jump: { x: 0, v: 0 }, load: 0, lag: [0, 0], lagV: [0, 0] };
  const H = { root, hands, kind: null, table: HAND, gestures: GESTURES, arms: ARMS, grips: GRIPS };
  const suits = createSuits({ view }); let last = null; const brims = new WeakMap();
  // насколько широко дно: 1 — самое широкое место внизу (блюдо, поля шляпы), ладонь тогда кладём строго под него, а не спереди
  const brim = (p) => { if (!brims.has(p)) { const b = p.model.box; let m = 0; view.meshOf(p).traverse((o) => { const a = !o.userData.write && o.geometry?.attributes?.position; if (a) for (let i = 0; i < a.count; i++) if (a.getY(i) < b.c[1] - b.h[1] * 0.8) m = Math.max(m, Math.abs(a.getX(i) - b.c[0])); }); brims.set(p, m / Math.max(1e-3, b.h[0])); } return brims.get(p); };

  /** Набор рук: имя из ARMS или своя запись { ...ARMS.human, skin, sleeve … }. */
  H.set = (k, extra) => { const o = { ...(typeof k === 'string' ? ARMS[k] : k), ...extra }; if (!o.skin && !o.suit) throw new Error('Нет набора рук ' + k); H.kind = typeof k === 'string' ? k : 'own'; H.look = o;
    const put = (make) => { for (const h of hands) { h.rig?.mesh.removeFromParent(); h.rig = make(); h.rig.mesh.frustumCulled = false; h.rig.mesh.scale.setScalar(o.size); h.g.add(h.rig.mesh); } };
    H.belly?.free(); H.belly = null; if (!o.suit) { put(() => armRig(o, theme.palette, view.MAT)); H.ready = Promise.resolve(H); return H; }
    // руки из модели догружаются: g.start() их дождётся, на ходу до тех пор видны прежние
    H.ready = suits.load(o.suit).then((D) => { if (H.look !== o) return H; H.suit = D; put(() => suits.arm(D)); if (o.belly !== undefined && o.belly !== null && D.geo.belly) { H.belly = suits.belly(D, W); H.belly.set(o.belly); H.belly.size = o.belly; } return H; }); return H;
  };
  /** Постоянная поза из HAND; null — обычная жизнь. side: 'L' | 'R' — только одной рукой. */
  H.pose = (name, side) => { if (name && !HAND[name]) throw new Error('Нет позы рук ' + name); st.pose = name ? { name, side } : null; return H; };
  /** Жест из GESTURES; занята правая — покажет левой. Возвращает длительность. */
  H.gesture = (name, { side, sec } = {}) => {
    const g = GESTURES[name]; if (!g) throw new Error('Нет жеста ' + name); const T = sec ?? g.sec, busy = P.held && P.held.state === 'held';
    for (const h of hands) if (g.both ? true : h.s === (side ?? (busy ? 'L' : 'R'))) h.gest = { ...g, at: W.t, T }; return T;
  };
  /** Своя поза или жест: add('phone2', {...}), gesture: true — в жесты. */
  H.add = (name, o) => { (o.sec ? GESTURES : HAND)[name] = o; return H; };
  H.palm = (s = 'R') => { const h = hands[s === 'R' ? 0 : 1]; h.g.updateWorldMatrix(true, false); const v = new THREE.Vector3(0, -0.03, -0.055).multiplyScalar(H.look.size).applyMatrix4(h.g.matrixWorld); return [v.x, v.y, v.z]; };

  // события мира → движения
  H.on = {
    grab(p) { const h = hands[0], two = p.grab === 'two' && p.state === 'held'; const m = view.meshOf(p); st.carry = { p, at: W.t, dur: 0.2, from: { pos: m.position.toArray(), q: m.quaternion.toArray(), k: 1 } }; p.shown = true; h.act = { k: 'reach', at: W.t, T: 0.22, to: m.position.toArray() }; if (two || p.state === 'float') hands[1].act = { ...h.act }; },
    release(p, kind) { const h = hands[0]; if (st.carry?.p === p) st.carry = null; if (kind === 'throw') { h.act = { k: 'throw', at: W.t, T: 0.36 }; if (p.grab === 'two') hands[1].act = { k: 'throw', at: W.t, T: 0.36 }; } else h.act = { k: 'put', at: W.t, T: 0.24 }; if (last && last.p === p && p.state === 'free') p.fly = { t: W.t, dur: kind === 'throw' ? 0.07 : 0.13, pos: last.pos, q: last.q, k: last.k }; p.shown = false; const m = view.meshOf(p); if (m.parent !== view.scene) { view.scene.add(m); m.scale.setScalar(1); } },
    swing(tool) { if (!tool && H.belly) { H.belly.bump(); for (const h of hands) h.act = { k: 'spread', at: W.t, T: 0.34 }; return; } const h = hands[tool ? 0 : (st.side ^= 1)]; h.gest = null; h.act = { k: tool ? 'slash' : 'punch', at: W.t, T: 0.34 }; },
    press(pos) { hands[P.held ? 1 : 0].act = { k: 'press', at: W.t, T: 0.3, to: pos }; }, jump() { st.jump.v = -1.2; }, land(v) { st.jump.v = -Math.min(2.4, v * 0.3); },
  };

  /** Вещь приехала в руку не с пола, а из мешка: рука тянется к точке pos(), вещь растёт от k до обычной. */
  H.carry = (p, { delay = 0, dur = 0.2, k = 1, pos }) => { const at = pos(); st.carry = { p, at: W.t + delay, dur, from: { pos: at, q: root.quaternion.toArray(), k }, live: pos }; hands[0].act = { k: 'reach', at: W.t, T: delay + dur, to: at }; };
  /** Насколько руки сейчас отстают от взгляда и шага: то, что держит левая, качается вместе с ней. */
  H.sway = () => [st.sway[0] * 0.0055, st.jump.x * 0.55 - st.sway[1] * 0.006];

  H.frame = (now, dt) => {
    if (!hands[0].rig) return; H.belly?.frame(now, dt);
    const cam = view.camera, asp = view.size[0] / view.size[1], T = Math.tan(cam.fov * DEG / 2), run = view.run ?? 0, ph = P.stepped * 4.2;
    root.position.copy(cam.position); root.quaternion.copy(cam.quaternion); root.updateMatrixWorld(true);
    if (H.suit) { const q = view.rung(); if (q !== st.rung) { st.rung = q; H.suit.trim([0.78, 0.72, 0.6, 0.5, 0.4, 0.34][q] ?? 0.34, view.stage.samples()); } H.suit.pull.value.set(st.sway[0] * 0.0035, clamp(-P.vel[1] * 0.003, -0.012, 0.012) + (view.dip?.x ?? 0) * -0.2, 0).applyAxisAngle(UP, P.yaw); }      // мех отстаёт от взгляда и прыжка
    // камера повернулась — руки чуть отстают
    const dy = clamp((P.yaw - st.yaw) / Math.max(dt, 0.004), -6, 6), dp = clamp((P.pitch - st.pitch) / Math.max(dt, 0.004), -6, 6); st.yaw = P.yaw; st.pitch = P.pitch; const ks = ease(dt, 0.07); st.sway[0] = lerp(st.sway[0], dy, ks); st.sway[1] = lerp(st.sway[1], dp, ks);
    spring(st.jump, 0, Math.min(dt, 0.05), 150, 0.45);
    const aim = P.held ? null : P.aim, air = P.grounded ? 0 : clamp(P.vel[1] * 0.02, -0.05, 0.05); st.want = lerp(st.want, aim ? 1 : 0, ease(dt, 0.09));
    const camOf = (p) => { const v = new THREE.Vector3(...p); cam.worldToLocal(v); return [v.x, v.y, v.z]; };      // точка мира → оси камеры
    const inv = qInv([cam.quaternion.x, cam.quaternion.y, cam.quaternion.z, cam.quaternion.w]);
    const held = P.held, inHand = held?.state === 'held' ? held : null, pull = held && !inHand ? held : null;
    let obj = null;
    if (inHand) {      // размер и место предмета в руках
      const b = inHand.model.box, sp = inHand.spec.hold ?? {}, two = inHand.grab === 'two', big = Math.max(...b.h) * 2, k = sp.scale ?? (two ? clamp(Math.min(0.5 / big, 0.33 / (b.h[0] * 2)), 0.35, 1) : clamp(0.3 / big, big > 0.6 ? 0.42 : 0.5, 1)), size3 = [...b.h].sort((x, y) => x - y), lean = b.h.indexOf(size3[0]), flat = !two && !sp.at && !sp.rot && size3[0] * k < 0.03 && size3[1] * k > 0.048 && size3[0] < size3[1] * 0.45, stick = !two && !sp.at && !flat && big > 0.24 && big > 2.1 * size3[1] * 2;
      // длинное держим за конец, остальное — за середину; прижимаем к ладони боком
      const long = b.h[1] >= b.h[0] && b.h[1] >= b.h[2] ? 1 : b.h[0] >= b.h[2] ? 0 : 2, q = sp.rot ? qEuler(...sp.rot) : flat ? qMul(qEuler(-20, -12, 5), lean === 1 ? qEuler(90, 0, 0) : lean === 0 ? qEuler(0, 90, 0) : Q0) : stick ? (long === 1 ? qEuler(-24, 0, 8) : long === 0 ? qMul(qEuler(-24, 0, 8), qEuler(0, 0, 90)) : qMul(qEuler(-24, 0, 8), qEuler(-90, 0, 0))) : qEuler(6, two ? 0 : -14, 0);
      const e = [0, 0, 0]; if (stick) e[long] = -b.h[long] * 0.62; const grip = sp.at ?? add(b.c, e), half = (i) => Math.abs(qRot(q, [1, 0, 0])[i]) * b.h[0] + Math.abs(qRot(q, [0, 1, 0])[i]) * b.h[1] + Math.abs(qRot(q, [0, 0, 1])[i]) * b.h[2];
      const H3 = [half(0) * k, half(1) * k, half(2) * k], kind = sp.grip ?? (two ? 'two' : sp.at ? 'wrap' : stick ? 'stick' : size3[2] * k < 0.05 ? 'pinch' : flat ? 'flat' : H3[0] > 0.06 || (H3[1] < 0.03 && H3[0] > 0.04) ? 'cup' : 'wrap');
      obj = { kind, p: inHand, q, k, grip, two, stick, at: !!sp.at, hx: (sp.at || stick ? Math.min(0.03, Math.min(...b.h)) : half(0)) * k, hy: half(1) * k, hz: half(2) * k };
    }
    /* Вес в руке: тяжёлое тянет вниз, отстаёт от взгляда и от шага и качается, пока не встанет; лёгкое порхает. */
    const mass = held ? (held.mass ?? held.body?.mass ?? 1) : 0; st.load = lerp(st.load, held ? clamp(Math.sqrt(mass) / 5.5) : 0, ease(dt, 0.1)); const feather = held && mass < 0.12, L = st.load, w = lerp(34, 8.5, L), hs = Math.min(dt, 0.03), bounce = run * Math.sin(ph * 2) * L * 0.02;
    [clamp(dy, -4, 4) * 0.0055 * (1 + L * 2.2), -clamp(dp, -4, 4) * 0.006 * L * 2.4 - 0.095 * L ** 1.3 - bounce + (P.grounded ? 0 : clamp(-P.vel[1] * 0.012, -0.05, 0.05) * L)].forEach((to, i) => { st.lagV[i] += ((to - st.lag[i]) * w * w - 2 * lerp(0.9, 0.38, L) * w * st.lagV[i]) * hs; st.lag[i] = clamp(st.lag[i] + st.lagV[i] * hs, -0.16, 0.16); });
    H.grip = obj?.kind ?? null;      // каким хватом держит: wrap, stick, cup, tray, flat, pinch, two
    for (const h of hands) {
      const S = H.look.size, right = h.s === 'R'; let name = 'idle'; if (st.pose && (!st.pose.side || st.pose.side === h.s) && !(right && inHand)) name = st.pose.name; else if (pull) name = P.float ? 'beam' : 'drag'; else if (obj?.two) name = 'two'; else if (obj && right) name = 'hold';
      let o = HAND[name]; const g = h.gest, ge = g ? (now - g.at) / g.T : 2; let gk = 0; if (g) { if (ge >= 1) h.gest = null; else gk = smooth(Math.min(ge / 0.16, (1 - ge) / 0.24, 1)); }
      const place = (o) => { const z = o.z, hh = -z * T, hw = hh * asp; return [Math.min(o.ax * hw, o.ax * 0.62), clamp(o.ay * hh, name === 'hide' ? -0.9 : -0.42, 0.3), z]; };
      let p = place(o), r = [...o.r], c = Array.from({ length: FN }, (_, i) => Array.isArray(o.c) ? o.c[i] : o.c), th = o.th, spd = o.sp, tau = 0.055;
      if (obj && (obj.two || right)) {      // ладонь ложится на бок предмета
        const b2 = inHand.model.box;
        const mid = obj.two ? [0, p[1] - 0.02, -Math.max(0.6, 0.42 + obj.hz)] : [p[0] + 0.012, p[1], p[2]]; 
        // под кнопками предмета не видно: сдвигаем его левее них
        const C = H.clear, wide = obj.stick || obj.at ? 0.05 * S : obj.hx + 0.01, zz = -mid[2] - obj.hz * 0.6, hh = zz * T, hw = hh * asp; if (C && (mid[0] + wide) / hw > C.x && (mid[1] - obj.hy) / hh < C.y) mid[0] = Math.max(obj.two ? 0 : wide * 0.4, C.x * hw - wide);
        if (obj.kind === 'flat') mid[0] = Math.min(mid[0], hw * 0.86 - obj.hx - 0.06 * S);      // лист держат за край — кисть должна остаться в кадре
        if (obj.kind === 'cup' || obj.kind === 'tray') mid[1] += 0.2 * hh;      // снизу мало места, а ладонь под предметом должна быть видна
        obj.mid = mid; const d = obj.hx + 0.012 * S;
        p = obj.two ? [d + 0.012, mid[1] - Math.min(0.02, obj.hy * 0.2), mid[2] + 0.03] : [mid[0] + d * 0.92, mid[1] - 0.006, mid[2] + 0.055 * S]; const rr = clamp(obj.hx / 0.055); c = c.map((v, i) => obj.two ? v : lerp(0.92, 0.3, rr) + i * 0.03); th = lerp(0.8, 0.15, rr);
        if (obj.kind === 'cup' && (brim(inHand) > 0.8 || b2.h[1] < b2.h[0] * 0.45)) obj.kind = H.grip = 'tray'; const gr = GRIPS[obj.kind]; if (obj.kind === 'wrap' && !obj.at) { r = [...gr.r]; p[1] = mid[1] - Math.min(0.05, obj.hy * 0.85); } else if (gr && obj.kind !== 'wrap') { r = [...gr.r]; c = c.map((_, i) => Array.isArray(gr.c) ? gr.c[i] : gr.c); th = gr.th; spd = gr.sp; p = obj.kind === 'tray' ? add(mid, [Math.min(0.05, obj.hx * 0.3), -obj.hy - 0.03 * S, Math.min(0.06, obj.hz * 0.3) + 0.05]) : obj.kind === 'cup' ? add(mid, [obj.hx * 0.2 + 0.012, -obj.hy * 0.94 - 0.012 * S, Math.min(0.09, obj.hz * 0.6) + 0.045]) : obj.kind === 'flat' ? add(mid, [obj.hx + 0.045 * S, -obj.hy * 0.45, 0.012]) : sub(mid, qRot(gripQ(r), mul(PINCH, S))); }
        if (!obj.two) obj.off = sub(mid, p);
      }
      if (aim && right && !h.act && !gk) {      // рядом есть что взять: рука уже тянется
        const v = camOf(aim.kind === 'npc' ? add(aim.pos, [0, aim.height * 0.6, 0]) : W.center(aim)), D = Math.max(0.35, len(v)), at = mul(v, Math.min(0.62, D * 0.8) / D); p = mix(p, at, 0.2 * st.want); r = mix(r, [22, 6, 24], 0.6 * st.want); c = c.map((v) => lerp(v, 0.16, st.want)); th = lerp(th, 0, st.want); spd = lerp(spd, 0.9, st.want);
      }
      if (gk) { const G = place(g); p = mix(p, G, gk); r = mix(r, g.r.map((v, i) => v + (g.wag?.[i] ?? 0) * Math.sin((now - g.at) * 17)), gk); c = c.map((v, i) => lerp(v, Array.isArray(g.c) ? g.c[i] : g.c, gk)); th = lerp(th, g.th, gk); spd = lerp(spd, g.sp, gk); if (g.clap) p[0] += (Math.abs(Math.sin((now - g.at) * 14)) * 0.07 + 0.012) * gk; tau = 0.03; }
      if (h.over) { const o = h.over; p = mix(p, o.p, o.k); r = mix(r, o.r, o.k); c = c.map((v, i) => lerp(v, o.c[i], o.k)); th = lerp(th, o.th, o.k); spd = lerp(spd, o.sp, o.k); tau = lerp(tau, 0.012, o.k); }      // рука занята: держит край мешка
      // жизнь: дыхание, шаг, отставание от поворота, прыжок
      const br = Math.sin(now * 1.9 + (right ? 0 : 0.7)); p = add(p, [Math.sin(ph) * 0.013 * run , Math.sin(ph * 2 + (right ? 0 : 1.1)) * 0.012 * run + br * 0.0035 - st.sway[1] * 0.006 + st.jump.x * 0.55 - air, 0]);
      r = add(r, [br * 0.9 + Math.sin(ph) * h.sg * 5 * run + st.sway[1] * 1.6, 0, Math.cos(ph) * 2.5 * run]); if (HAND[name].buzz) p = add(p, [Math.sin(now * 31 + h.sg) * 0.0016, Math.cos(now * 27) * 0.0016, 0]);
      if (feather && (right || obj?.two)) p = add(p, [Math.sin(now * 2.3) * 0.004, Math.sin(now * 3.1 + 1) * 0.005, 0]);
      const mine = !!obj && (obj.two || right) || !!pull, swayX = mine ? st.lag[0] : st.sway[0] * 0.0055, sag = mine ? st.lag[1] : 0;      // общий сдвиг, не зеркальный
      // действия: короткие, с резким началом
      const a = h.act; let snap = null; if (a) {
        const e = (now - a.at) / a.T; if (e >= 1) h.act = null; else {
          const go = (peak) => e < peak ? 1 - (1 - e / peak) ** 3 : 1 - smooth((e - peak) / (1 - peak)), un = (v) => [v[0] * h.sg, v[1], v[2]];
          if (a.k === 'reach') { const v = camOf(a.to), D = Math.max(0.3, len(v)), u = un(mul(v, Math.min(0.8, D) / D)), k = go(0.32); snap = { p: mix(p, u, k), k: 1 }; c = c.map((x) => lerp(x, e < 0.3 ? 0.05 : x, k)); r = mix(r, [12, 4, 26], k * 0.7); }
          if (a.k === 'press') { const v = camOf(a.to), D = Math.max(0.3, len(v)), u = un(mul(v, Math.min(0.95, D * 0.92) / D)), k = go(0.35); snap = { p: mix(p, u, k), k: 1 }; c = [0, 1, 1, 1].map((x, i) => lerp(c[i], x, k)); r = mix(r, [6, 4, 20], k); }
          if (a.k === 'put') { const k = go(0.35); snap = { p: add(p, [-0.05 * k, -0.02 * k, -0.22 * k]), k: 1 }; c = c.map((x) => lerp(x, 0.05, k)); spd = lerp(spd, 1, k); }
          if (a.k === 'punch') { const k = go(0.24); snap = { p: mix(p, [0.035, -0.07, -0.98], k), k: 1 }; c = c.map(() => 1); th = 0.9; r = mix(r, [6, 8, 24], k); }
          if (a.k === 'spread') { const k = go(0.3); snap = { p: add(p, [0.09 * k, 0.03 * k, 0.05 * k]), k: 1 }; r = mix(r, [40, -20, 30], k * 0.7); }
          if (a.k === 'throw') { const k = e < 0.28 ? e / 0.28 : 1 - smooth((e - 0.28) / 0.72); snap = { p: e < 0.28 ? mix(add(p, [0.05, 0.16, 0.1]), [0.05, 0.03, -0.92], smooth(k)) : mix(p, [0.05, 0.03, -0.92], k), k: 1 }; c = c.map((x) => lerp(x, 0, Math.min(1, k * 1.4))); spd = 1; r = mix(r, [e < 0.28 ? lerp(70, -6, k) : -6, 6, 20], Math.min(1, k + 0.15)); }
          if (a.k === 'slash') { const k = go(0.26), s = e < 0.26 ? e / 0.26 : 1; snap = { p: add(p, [lerp(0.1, -0.3, s) * k, lerp(0.22, -0.04, s) * k, -0.32 * k]), k: 1 }; r = add(r, [lerp(40, -58, s) * k, 34 * k * s, 22 * k]); h.slash = [lerp(46, -72, s) * k, 26 * k * s, 14 * k]; }
        }
      }
      if (h.act?.k !== 'slash') h.slash = null;
      const W0 = snap ? snap.p : p, kp = snap ? 1 : ease(dt, tau); h.pos = snap ? W0 : mix(h.pos, W0, kp);
      const qr = gripQ(r); h.q = qSlerp(h.q, qr, snap ? ease(dt, 0.02) : ease(dt, tau));
      h.g.position.set(h.pos[0] * h.sg + swayX, h.pos[1] + sag, h.pos[2]);
      // кисть живёт в зеркальной группе, поэтому поворот задаём для правой
      const B = h.rig.bones; QS(B.hand, h.q); B.hand.position.set(0, 0, 0);
      const elbow = H.look.elbow ?? [0.34, -0.62, -0.12], to = norm(sub(elbow, h.pos)), z = [0, 0, 1], ax = [z[1] * to[2] - z[2] * to[1], z[2] * to[0] - z[0] * to[2], z[0] * to[1] - z[1] * to[0]], an = Math.acos(clamp(to[2], -1, 1)), aim2 = len(ax) > 1e-5 ? qAxis(ax, an) : Q0; QS(B.arm, qMul(qInv(h.q), aim2));
      const kc = ease(dt, snap ? 0.025 : 0.045), LK = H.look, bend = LK.bend ?? [82, 96]; if (LK.fingers === 1) c = c.map(() => Math.min(c[1], (c[1] + c[2] + c[3] + c[0]) / 4 + 0.12)); h.th = lerp(h.th, th, kc); h.sp = lerp(h.sp, spd, kc);
      for (let i = 0; i < FN; i++) { h.curl[i] = lerp(h.curl[i], c[i], kc); if (!B['a' + i]) continue; const v = h.curl[i], n = H.look.fingers, off = i - (n - 1) / 2; QS(B['a' + i], qEuler(-lerp(-6, bend[0], v), -off * 9 * h.sp * (1 - v), 0)); QS(B['b' + i], qEuler(-lerp(4, bend[1], v), 0, 0)); const sh = LK.suit ? 1 : lerp(1, Math.min(1, 0.8 / H.look.long), smooth(clamp((v - 0.5) / 0.5))); B['a' + i].scale.z = sh; }      // в кулаке длинные пальцы и когти убираются в ладонь
      QS(B.t0, qEuler(-14 * h.th, lerp(16, -46, clamp(h.th)) + (h.th < 0 ? h.th * -26 : 0), h.th < 0 ? 40 * h.th : 24 * h.th)); QS(B.t1, qEuler(0, h.th > 0 ? -44 * h.th : 0, 0));
    }
    if (obj) {      // предмет едет за правой ладонью (двуручный — за серединой)
      const h = hands[0], d = obj.two ? [0, (hands[0].pos[1] + hands[1].pos[1]) / 2 + Math.min(0.02, obj.hy * 0.2), hands[0].pos[2] - 0.03]  : obj.kind === 'pinch' ? add(h.pos, qRot(h.q, mul(H.look.pinch ?? PINCH, H.look.size))) : add(h.pos, obj.off), q = h.slash ? qMul(qEuler(...h.slash), obj.q) : obj.q, sway = [st.lag[0], st.lag[1], 0];
      const m = view.meshOf(inHand); if (m.parent !== view.front) view.front.add(m); m.visible = true;
      const camQ = root.quaternion.toArray(), camP = root.position.toArray(), off = add(d, sway), wq = qMul(camQ, q), wp = sub(add(camP, qRot(camQ, off)), qRot(wq, mul(obj.grip, obj.k)));
      let pos = wp, qq = wq, k = obj.k; const cr = st.carry; if (cr && cr.p === inHand) { const e = (now - cr.at) / cr.dur; if (e < 1) { if (cr.live && e < 0.3) cr.from.pos = cr.live(); const s = e < 0.3 ? 0 : smooth((e - 0.3) / 0.7); pos = mix(cr.from.pos, wp, s); qq = qSlerp(cr.from.q, wq, s); k = lerp(cr.from.k, obj.k, s); if (cr.live) pos[1] += Math.sin(s * Math.PI) * 0.06; } }
      m.position.set(...pos); QS(m, qq); m.scale.setScalar(k); last = { p: inHand, pos: wp, q: wq, k: obj.k };
    }
    root.visible = true;
  };
  H.set(kind);
  return H;
}
