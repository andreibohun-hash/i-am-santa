/* kit/npc.js — персонаж: вид, лицо, настроение, позы, падение, реплики. Тело, дорога и зрение — в world.js.
   Модель ростом 1,7 м, лицо к +z, левая сторона — +x; рост задаёт масштаб. Всё лицо живёт на костях, рот — отдельная маленькая сетка,
   которая перерисовывает форму каждый кадр, поэтому умеет любую гримасу. */
import { THREE } from './three.js';
import { createRig } from './rig.js';
import { sdf } from './sculpt.js';
import { mulberry32 } from './pure.js';
import { DEG, clamp, lerp, ease, smooth, spring, mix, add, sub, mul, qEuler, qMul, qInv, qAxis, qRot, qSlerp, angDiff, Q0 } from './math.js';

// brow: [выше м, наклон°, разница левой и правой], lid: верхнее веко (−70 распахнуто … 60 закрыто), low: нижнее, tilt: наклон века
export const MOODS = {
  calm: { brow: [0, 0, 0], lid: -30, low: -48, tilt: 0, pupil: 1, smile: 0.35, open: 0, wide: 0.9, teeth: 0, pose: 'idle' },
  happy: { brow: [0.018, -8, 0], lid: -30, low: -14, tilt: 0, pupil: 1.12, smile: 1, open: 0.55, wide: 1.15, teeth: 1, pose: 'idle', bounce: 1 },
  surprised: { brow: [0.05, -4, 0], lid: -72, low: -72, tilt: 0, pupil: 0.66, smile: 0, open: 0.95, wide: 0.5, teeth: 0, pose: 'surprised', lean: -9 },
  angry: { brow: [-0.034, 27, 0], lid: -8, low: -20, tilt: 20, pupil: 0.8, smile: -1, open: 0.42, wide: 1.1, teeth: 1, pose: 'angry', lean: 9, flush: 1, shake: 0.4 },
  panic: { brow: [0.05, -26, 0], lid: -78, low: -74, tilt: -14, pupil: 0.45, smile: -0.6, open: 1.15, wide: 1.05, teeth: 1, pose: 'panic', lean: -6, shake: 1 },
  sad: { brow: [0.012, -24, 0], lid: -10, low: -40, tilt: -18, pupil: 1.05, smile: -0.9, open: 0, wide: 0.8, teeth: 0, pose: 'idle', lean: 12, head: 14 },
  suspicious: { brow: [-0.012, 8, 0.05], lid: -4, low: -10, tilt: 6, pupil: 0.8, smile: -0.35, open: 0, wide: 0.7, teeth: 0, skew: 0.5, pose: 'crossed', lean: 5 },
  smug: { brow: [0.008, -4, 0.045], lid: -6, low: -26, tilt: 0, pupil: 0.95, smile: 0.75, open: 0, wide: 1, teeth: 0, skew: 0.7, pose: 'crossed', lean: -5, head: -6 },
  sleepy: { brow: [0.01, -10, 0], lid: 16, low: -30, tilt: -6, pupil: 1, smile: 0, open: 0.1, wide: 0.6, teeth: 0, pose: 'idle', lean: 7, head: 12 },
  asleep: { brow: [0, -6, 0], lid: 62, low: -30, tilt: 0, pupil: 1, smile: 0.1, open: 0.22, wide: 0.45, teeth: 0, pose: 'idle', head: 22 },
  dizzy: { brow: [0.03, -14, 0.03], lid: -40, low: -50, tilt: 0, pupil: 0.5, smile: -0.2, open: 0.5, wide: 0.8, teeth: 0, wobble: 1, pose: 'limp' },
};
// Руки: углы от «висит вдоль тела»: x < 0 — вперёд и вверх, z > 0 — в сторону от тела; u — плечо, f — предплечье, h — кисть. Одна запись — обе руки, R/L — своя.
export const POSES = {
  idle: { u: [5, 0, 10], f: [-24, 0, 0] }, limp: { u: [-10, 0, 62], f: [-20, 0, 0] },
  angry: { u: [14, 0, 46], f: [0, 0, -108] }, fists: { u: [-22, 0, 16], f: [-108, 0, 0] }, crossed: { u: [-38, 0, 10], f: [-78, 0, -58] },
  surprised: { u: [-42, 0, 34], f: [-104, 0, 10], sec: 1 }, panic: { u: [-168, 0, 24], f: [-26, 0, 0], flail: 1 }, cheer: { u: [-166, 0, 20], f: [-14, 0, 0], sec: 1.6, hop: 1 },
  shrug: { u: [-8, 0, 24], f: [-70, 0, 48], h: [0, 0, 50], sec: 1.5, head: [0, 0, 10] }, catch: { u: [-50, 0, 4], f: [-46, 0, -4] },
  wave: { R: { u: [-12, 0, 148], f: [0, 0, 16] }, wag: [0, 0, 26], sec: 1.8 }, point: { R: { u: [-88, 0, 0], f: [-4, 0, 0] }, sec: 1.4 },
  shake: { R: { u: [-64, 0, 14], f: [-100, 0, 0] }, wag: [22, 0, 0], sec: 1.6 }, facepalm: { R: { u: [-84, 0, -22], f: [-122, 0, 0] }, sec: 1.8, head: [16, 0, 0] },
  think: { R: { u: [-46, 0, -12], f: [-128, 0, 0] }, L: { u: [-28, 0, 4], f: [-84, 0, -52] }, sec: 2.2, head: [4, 0, 8] }, phone: { R: { u: [-58, 0, 4], f: [-92, 0, 0] } },
  hold: { R: { u: [-26, 0, 8], f: [-74, 0, 0] } }, carry: { u: [-34, 0, 4], f: [-66, 0, -6] }, laugh: { u: [-24, 0, 14], f: [-96, 0, -34], sec: 1.8, hop: 0.6, head: [-14, 0, 0] },
  throw: { R: { u: [-170, 0, 12], f: [-40, 0, 0] }, sec: 0.45, chop: 1 }, dance: { u: [-60, 0, 50], f: [-80, 0, 0], sec: 3, dance: 1 },
};
const HAIR = {
  bald: () => [], fringe: () => [1, -1].map((s) => ({ t: 's', p: [s * 0.185, 1.4, -0.05], s: [0.045, 0.075, 0.11] })).concat({ t: 's', p: [0, 1.36, -0.17], s: [0.17, 0.09, 0.05] }),
  short: () => [{ t: 's', p: [0, 1.482, -0.028], s: [0.216, 0.2, 0.206] }, { t: 's', p: [0, 1.35, 0.17], s: [0.19, 0.2, 0.15], cut: true, k: 0.02 }],
  bun: () => [...HAIR.short(), { t: 's', p: [0, 1.73, -0.07], s: [0.085, 0.075, 0.085] }], long: () => [...HAIR.short(), { t: 's', p: [0, 1.28, -0.13], s: [0.21, 0.26, 0.09] }],
  pony: () => [...HAIR.short(), { t: 'c', a: [0, 1.52, -0.22], b: [0, 1.22, -0.32], ra: 0.06, rb: 0.03 }], mohawk: () => [{ t: 's', p: [0, 1.66, -0.02], s: [0.032, 0.1, 0.17] }],
  curly: () => Array.from({ length: 22 }, (_, i) => { const y = 1 - (i + 0.5) / 22 * 1.15, r = Math.sqrt(1 - y * y), a = i * 2.4; return { t: 's', p: [Math.cos(a) * r * 0.2, 1.47 + y * 0.18, Math.min(0.11, Math.sin(a) * r * 0.2 - 0.02)], s: [0.068, 0.068, 0.068] }; }),
  spiky: () => [...HAIR.short(), ...[-2, -1, 0, 1, 2].map((i) => ({ t: 'c', a: [i * 0.06, 1.6, -0.02], b: [i * 0.1, 1.76 - Math.abs(i) * 0.03, 0.02], ra: 0.045, rb: 0.008 }))],
};
const NOSE = { round: [[0, 1.352, 0.205], [0.047, 0.045, 0.05]], long: [[0, 1.345, 0.225], [0.032, 0.036, 0.085]], small: [[0, 1.352, 0.19], [0.03, 0.028, 0.035]], wide: [[0, 1.345, 0.2], [0.066, 0.042, 0.045]], big: [[0, 1.345, 0.225], [0.062, 0.062, 0.068]] };
/** Готовые шляпы и вещи на лицо: { slot, parts } — координаты от центра головы. Игра может передать свою таблицу. */
/** Походки. leg, knee — размах бедра и колена, arm, el, out — размах руки, сгиб локтя, в сторону; bob — подскок, sway — таз вбок, roll, twist — корпус,
    lean, head — наклон корпуса и головы, low — присел, snap — удар ступни. Частота шага считается из размаха: ноги не скользят. */
export const GAITS = {
  normal: { leg: 30, knee: 40, arm: 34, el: 12, out: 0, bob: 0.03, sway: 0.02, roll: 3.5, twist: 6, lean: 0, head: 0, low: 0, snap: 0 },
  bouncy: { leg: 34, knee: 58, arm: 52, el: 38, out: 6, bob: 0.085, sway: 0.02, roll: 5, twist: 9, lean: -4, head: -4, low: 0, snap: 0 },      // вприпрыжку: дети, радость
  stomp: { leg: 30, knee: 66, arm: 24, el: 26, out: 20, bob: 0.05, sway: 0.05, roll: 9, twist: 12, lean: 9, head: 4, low: 0.02, snap: 1 },      // топает: злой, грузный
  sneak: { leg: 34, knee: 74, arm: 8, el: 92, out: 4, bob: 0.018, sway: 0.03, roll: 2, twist: 3, lean: 20, head: -16, low: 0.085, snap: 0 },      // на цыпочках, руки перед собой
  waddle: { leg: 15, knee: 12, arm: 8, el: 6, out: 36, bob: 0.018, sway: 0.055, roll: 12, twist: 4, lean: -3, head: 0, low: 0, snap: 0 },      // пингвин: мелко и вразвалку
  strut: { leg: 35, knee: 24, arm: 44, el: 6, out: 9, bob: 0.03, sway: 0.04, roll: 5, twist: 15, lean: -11, head: -9, low: 0, snap: 0 },      // важный, грудь вперёд
  shuffle: { leg: 17, knee: 9, arm: 7, el: 4, out: 0, bob: 0.008, sway: 0.03, roll: 5, twist: 2, lean: 16, head: 17, low: 0.02, snap: 0 },      // шаркает: устал, грустит
  stride: { leg: 38, knee: 36, arm: 60, el: 14, out: 5, bob: 0.035, sway: 0.03, roll: 4, twist: 16, lean: 13, head: -4, low: 0.05, snap: 0 },      // размашисто, руки до колен: бигфут с того самого снимка
};
const MOODWALK = { happy: 'bouncy', angry: 'stomp', panic: 'bouncy', sad: 'shuffle', sleepy: 'shuffle', suspicious: 'sneak', smug: 'strut' };
// купол шапки: низ на высоте y, глаза и брови ниже него
const dome = (c, y, [w, h, d]) => ({ g: 'l', c, p: [0, y, -0.012], s: [w, h, d], pts: [[0.93, -0.03], [1, 0], [0.985, 0.17], [0.94, 0.34], [0.866, 0.5], [0.766, 0.643], [0.643, 0.766], [0.5, 0.866], [0.342, 0.94], [0.174, 0.985], [0, 1]] });
export const WEAR = {
  cap: (c = '#e8433f') => [dome(c, 0.135, [0.214, 0.19, 0.212]), { g: 's', c, p: [0, 0.142, 0.215], s: [0.15, 0.016, 0.13], r: [6, 0, 0] }, { g: 's', c, p: [0, 0.325, -0.012], s: [0.022, 0.014, 0.022] }],
  cowboy: (c = '#a8683a') => [{ g: 'c', c, p: [0, 0.13, -0.01], s: [0.36, 0.022, 0.32] }, { g: 'c', c, p: [0, 0.23, -0.01], s: [0.2, 0.2, 0.18], top: 0.82 }, { g: 'c', c: '#5b3420', p: [0, 0.155, -0.01], s: [0.204, 0.035, 0.184] }],
  beanie: (c = '#3f8fe8') => [dome(c, 0.14, [0.208, 0.2, 0.206]), { g: 'o', c: '#ffffff', p: [0, 0.145, -0.012], s: [0.2, 0.196, 0.028], r: [90, 0, 0] }, { g: 's', c: '#ffffff', p: [0, 0.355, -0.012], s: 0.045 }],
  tophat: (c = '#2c2740') => [{ g: 'c', c, p: [0, 0.14, -0.01], s: [0.29, 0.02, 0.28] }, { g: 'c', c, p: [0, 0.29, -0.01], s: [0.185, 0.3, 0.18], top: 1.08 }, { g: 'c', c: '#e8433f', p: [0, 0.18, -0.01], s: [0.189, 0.05, 0.184] }],
  crown: (c = '#ffc93c') => [{ g: 'u', c, p: [0, 0.2, -0.01], s: [0.17, 0.11, 0.17], top: 1.1, wall: 0.014 }, ...[0, 60, 120, 180, 240, 300].map((a) => ({ g: 'k', c, p: [Math.sin(a * DEG) * 0.176, 0.28, Math.cos(a * DEG) * 0.176 - 0.01], s: [0.035, 0.09, 0.035] }))],
  chef: () => [{ g: 'c', c: '#ffffff', p: [0, 0.17, -0.01], s: [0.195, 0.1, 0.19] }, { g: 's', c: '#ffffff', p: [0, 0.29, -0.01], s: [0.24, 0.12, 0.23] }],
  glasses: (c = '#2c2740') => [{ g: 'o', c, p: [0.085, 0.04, 0.215], s: [0.07, 0.07, 0.011], m: 1 }, { g: 'b', c, p: [0, 0.045, 0.225], s: [0.04, 0.014, 0.014] }],
  shades: (c = '#231d33') => [{ g: 's', c, p: [0.085, 0.035, 0.205], s: [0.078, 0.06, 0.028], m: 1 }, { g: 'b', c, p: [0, 0.06, 0.21], s: [0.24, 0.018, 0.018] }],
  clown: () => [{ g: 's', c: '#ff3b3b', p: [0, -0.04, 0.25], s: 0.062 }],
  mustache: (c = '#4a2c1c') => [{ g: 'p', c, p: [0.052, -0.088, 0.2], s: [0.024, 0.12, 0.024], r: [0, 18, 68], m: 1 }],
  cream: () => [{ g: 's', c: '#fffaf0', p: [0.045, -0.082, 0.205], s: [0.052, 0.026, 0.026], r: [0, 14, -10], m: 1 }, { g: 's', c: '#fffaf0', p: [0, -0.076, 0.222], s: [0.03, 0.022, 0.02] }],
};

export function lookPieces(L, lite = false) {      // lite — вчетверо легче: варежки вместо пальцев, крупная лепка. Для толпы и класса
  const fat = L.fat ?? 1, jaw = L.jaw ?? 1, chin = L.chin ?? 1, skin = L.skin ?? '#f2b48c', top = L.top ?? '#3f8fe8', pants = L.pants ?? '#3a4466', shoes = L.shoes ?? '#5b3420', hair = L.hairColor ?? '#5a3a26', long = L.sleeves !== 'short', nose = NOSE[L.nose ?? 'round'];
  const S = [1, -1], N = (s) => s > 0 ? 'L' : 'R', E = lite ? 11 : 16, V = lite ? 5 : 8, blush = L.blush ?? shift(skin, [1.02, 0.78, 0.76]), dark = shift(skin, [0.86, 0.72, 0.7]);
  const head = [
    { t: 's', p: [0, 1.435, -0.008], s: [0.2, 0.208, 0.195], on: 'head' }, { t: 's', p: [0, 1.31, 0.022], s: [0.168 * jaw, 0.13, 0.156], on: 'head' }, { t: 's', p: [0, 1.225, 0.075], s: [0.075 * chin, 0.05, 0.062], on: 'head' },
    ...S.map((s) => ({ t: 's', p: [s * 0.105, 1.315, 0.115], s: [0.068, 0.058, 0.066], on: 'head', c: blush })), { t: 's', p: nose[0], s: nose[1], on: 'head', c: blush, k: 0.025 },
    ...S.map((s) => ({ t: 's', p: [s * 0.21, 1.375, -0.012], s: [0.028, 0.052, 0.038], on: 'head', c: blush, k: 0.02 })), { t: 'c', a: [0, 1.0, -0.005], b: [0, 1.22, 0], ra: 0.068, rb: 0.07, on: 'neck' },
  ];
  const arm = S.flatMap((s) => [{ t: 'c', a: [s * 0.2, 1.04, 0], b: [s * 0.43, 1.04, 0], ra: 0.064, rb: 0.056, on: 'uArm' + N(s) }, ...(long ? [{ t: 'c', a: [s * 0.43, 1.04, 0], b: [s * 0.615, 1.04, 0], ra: 0.054, rb: 0.05, on: 'fArm' + N(s) }] : [])]);
  const hands = S.flatMap((s) => [
    { t: 'c', a: [s * (long ? 0.6 : 0.4), 1.04, 0], b: [s * 0.655, 1.04, 0], ra: long ? 0.032 : 0.044, rb: 0.034, on: 'fArm' + N(s) }, { t: 'b', p: [s * 0.7, 1.04, 0], s: [0.05, 0.026, 0.047], round: 0.024, on: 'hand' + N(s) },
    ...(lite ? [{ t: 's', p: [s * 0.755, 1.032, 0], s: [0.045, 0.024, 0.045], on: 'hand' + N(s) }] : []), ...(lite ? [] : [-0.034, -0.011, 0.012, 0.034]).map((z, i) => ({ t: 'c', a: [s * 0.74, 1.036, z], b: [s * (0.79 - Math.abs(i - 1.4) * 0.007), 1.02, z], ra: 0.0145, rb: 0.0125, on: 'hand' + N(s), k: 0.008 })), { t: 'c', a: [s * 0.675, 1.035, 0.04], b: [s * 0.722, 1.022, 0.078], ra: 0.017, rb: 0.014, on: 'hand' + N(s) }]);
  const legs = S.flatMap((s) => [{ t: 'c', a: [s * 0.092, 0.61, 0], b: [s * 0.092, 0.34, 0], ra: 0.088, rb: 0.072, on: 'thigh' + N(s) }, { t: 'c', a: [s * 0.092, 0.34, 0], b: [s * 0.092, 0.1, 0], ra: 0.07, rb: 0.064, on: 'shin' + N(s) }]);
  const H = L.hair === false ? [] : (HAIR[L.hair ?? 'short'] ?? HAIR.short)().map((p) => ({ ...p, on: 'head' }));
  return [
    { sculpt: head, cell: 0.0215, k: 0.05, soft: 0.03, c: skin },
    { sculpt: [{ t: 's', p: [0, 0.975, 0], s: [0.18, 0.15, 0.122], on: 'chest' }, { t: 's', p: [0, 0.79, 0.012 * fat], s: [0.17 * fat, 0.18, 0.137 * fat], on: 'hips' }, { t: 'c', a: [-0.15, 1.045, 0], b: [0.15, 1.045, 0], ra: 0.066, on: 'chest' }, ...arm], cell: 0.036, k: 0.055, soft: 0.035, c: top },
    { sculpt: hands, cell: 0.0135, k: 0.02, soft: 0.02, c: L.gloves ?? skin }, { sculpt: [{ t: 's', p: [0, 0.64, 0.004], s: [0.166 * fat, 0.115, 0.13 * fat], on: 'hips' }, ...legs], cell: 0.036, k: 0.05, soft: 0.04, c: pants },
    { sculpt: S.flatMap((s) => [{ t: 's', p: [s * 0.094, 0.05, 0.042], s: [0.06, 0.048, 0.115], on: 'foot' + N(s) }, { t: 'b', p: [s * 0.094, 0.018, 0.04], s: [0.06, 0.018, 0.115], round: 0.016, on: 'foot' + N(s) }]), cell: 0.027, k: 0.02, soft: 0.02, c: shoes },
    H.length ? { sculpt: H, cell: 0.026, k: 0.035, soft: 0.03, c: hair } : null,
    ...S.flatMap((s) => [
      { b: 'eye' + N(s), parts: [{ g: 's', c: '#ffffff', p: [0, 0, 0], s: 0.064, seg: E }] }, { b: 'pupil' + N(s), parts: [{ g: 's', c: L.eyes ?? '#3b2417', p: [0, 0, 0.053], s: [0.03, 0.033, 0.0135] }, { g: 's', c: '#ffffff', p: [0.011, 0.014, 0.0622], s: [0.0095, 0.0095, 0.0045], glow: 0.6 }] },
      { b: 'lidU' + N(s), parts: [{ g: 'l', c: dark, seg: E, pts: Array.from({ length: V }, (_, i) => [Math.cos(i / (V - 1) * Math.PI / 2) * 0.0715, Math.sin(i / (V - 1) * Math.PI / 2) * 0.0715]) }] }, { b: 'lidD' + N(s), parts: [{ g: 'l', c: dark, seg: E, r: [180, 0, 0], pts: Array.from({ length: V }, (_, i) => [Math.cos(i / (V - 1) * Math.PI / 2) * 0.0705, Math.sin(i / (V - 1) * Math.PI / 2) * 0.0705]) }] },
      { b: 'brow' + N(s), parts: [{ g: 'p', c: L.browColor ?? (L.hair === 'bald' && !L.hairColor ? '#4a2c1c' : hair), s: [0.0175 * (L.brow ?? 1), 0.105, 0.0175 * (L.brow ?? 1)], r: [0, s * 14, 90] }] },
    ]),
    ...(L.beard ? [{ sculpt: [{ t: 's', p: [0, 1.225, 0.075], s: [0.16 * jaw, 0.115, 0.12], on: 'head' }, { t: 's', p: [0.13 * jaw, 1.31, 0.03], s: [0.05, 0.08, 0.08], on: 'head' }, { t: 's', p: [-0.13 * jaw, 1.31, 0.03], s: [0.05, 0.08, 0.08], on: 'head' }, { t: 's', p: [0, 1.285, 0.22], s: [0.085, 0.045, 0.09], cut: true, on: 'head', k: 0.02 }], cell: 0.02, k: 0.04, c: hair }] : []),
    ...(L.collar ? [{ b: 'chest', parts: [{ g: 'o', c: L.collar, p: [0, 0.232, 0], s: [0.082, 0.082, 0.022], r: [90, 0, 0] }] }] : []), ...(L.tie ? [{ b: 'chest', parts: [{ g: 'k', c: L.tie, p: [0.034, 0.21, 0.09], s: [0.03, 0.06, 0.018], r: [0, 0, 90], m: 1 }, { g: 's', c: L.tie, p: [0, 0.21, 0.095], s: 0.016 }] }] : []),
    ...(L.apron ? [{ b: 'hips', parts: [{ g: 'b', c: L.apron, p: [0, 0.09, 0.152 * fat + 0.008], s: [0.24 * fat, 0.33, 0.022], round: 0.01 }] }, { b: 'chest', parts: [{ g: 'b', c: L.apron, p: [0, 0.11, 0.128], s: [0.19, 0.17, 0.018], round: 0.009 }] }] : []),
    ...(L.buttons ? [0.02, 0.09, 0.16].map((y) => ({ b: 'hips', parts: [{ g: 's', c: L.buttons, p: [0, 0.08 + y, 0.145 * fat], s: 0.013 }] })) : []), ...(L.skirt ? [{ b: 'hips', parts: [{ g: 'c', c: L.skirt, p: [0, -0.09, 0], s: [0.26 * fat, 0.27, 0.22 * fat], top: 0.62 }] }] : []),
    ...(L.extra ?? []),
  ];
}
const shift = (c, k) => { const v = /^#/.test(c) && c.length === 7 ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : [230, 170, 140]; return '#' + v.map((x, i) => Math.round(clamp(x * k[i], 0, 255)).toString(16).padStart(2, '0')).join(''); };
const BONES = (() => {
  const S = [['L', 1], ['R', -1]];
  return [{ n: 'root', up: null, p: [0, 0, 0] }, { n: 'hips', up: 'root', p: [0, 0.62, 0] }, { n: 'chest', up: 'hips', p: [0, 0.22, 0] }, { n: 'neck', up: 'chest', p: [0, 0.27, 0] }, { n: 'head', up: 'neck', p: [0, 0.29, 0] },
    ...S.flatMap(([n, s]) => [
      { n: 'eye' + n, up: 'head', p: [s * 0.084, 0.03, 0.142] }, { n: 'pupil' + n, up: 'eye' + n, p: [0, 0, 0] }, { n: 'lidU' + n, up: 'head', p: [s * 0.084, 0.03, 0.142] }, { n: 'lidD' + n, up: 'head', p: [s * 0.084, 0.03, 0.142] }, { n: 'brow' + n, up: 'head', p: [s * 0.088, 0.122, 0.198] },
      { n: 'uArm' + n, up: 'chest', p: [s * 0.2, 0.2, 0] }, { n: 'fArm' + n, up: 'uArm' + n, p: [s * 0.23, 0, 0] }, { n: 'hand' + n, up: 'fArm' + n, p: [s * 0.225, 0, 0] },
      { n: 'thigh' + n, up: 'hips', p: [s * 0.092, -0.01, 0] }, { n: 'shin' + n, up: 'thigh' + n, p: [0, -0.27, 0] }, { n: 'foot' + n, up: 'shin' + n, p: [0, -0.27, 0] }])];
})();

// ---------- рот ----------
const COLS = 13, MOUTH_AT = [0, -0.128, 0];
function createMouth(head, L, V) {
  const f = sdf(head.filter((p) => p.on === 'head'), 0.05), GX = 13, GY = 9, W = 0.13, H = 0.13, Z = [];      // рельеф лица под ртом: рот лежит на коже, а не висит перед ней
  for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const x = (i / (GX - 1) * 2 - 1) * W, y = 1.4 + MOUTH_AT[1] + (j / (GY - 1) * 2 - 1) * H * 0.75; let z = 0.36; for (let k = 0; k < 24; k++) { const d = f(x, y, z); if (d < 0.0008) break; z -= d * 0.9; if (z < -0.05) break; } Z.push(z); }
  const depth = (x, y) => { const u = clamp((x / W + 1) / 2) * (GX - 1), v = clamp(((y - MOUTH_AT[1]) / (H * 0.75) + 1) / 2) * (GY - 1), i = Math.min(GX - 2, u | 0), j = Math.min(GY - 2, v | 0), a = u - i, b = v - j; return lerp(lerp(Z[j * GX + i], Z[j * GX + i + 1], a), lerp(Z[(j + 1) * GX + i], Z[(j + 1) * GX + i + 1], a), b); };
  const bands = 5, n = bands * 2 * COLS, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = [], C = [L.lips ?? '#7a2f38', '#ffffff', '#5a1626', '#e2607a', L.lips ?? '#7a2f38'].map((c) => new THREE.Color(c));
  for (let b = 0; b < bands; b++) for (let r = 0; r < 2; r++) for (let i = 0; i < COLS; i++) { const k = (b * 2 + r) * COLS + i; C[b].toArray(col, k * 3); if (!r && i < COLS - 1) idx.push(k, k + COLS, k + COLS + 1, k, k + COLS + 1, k + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, MOUTH_AT[1], 0.2), 0.2);
  const m = new THREE.Mesh(g, V.mouthMat ??= new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: '#e8e2ea' }));
  let last = '';
  m.userData.shape = ({ smile, open, wide, teeth, skew = 0, wob = 0, t = 0 }) => {
    const key = [smile, open, wide, teeth, skew, wob && t].map((v) => Math.round(v * 60)).join(); if (key === last) return; last = key;
    const w = 0.082 * wide, o = Math.max(0, open) * 0.092, lip = 0.0075;
    for (let i = 0; i < COLS; i++) {
      const u = i / (COLS - 1) * 2 - 1, x = u * w, arch = Math.sqrt(Math.max(0, 1 - u * u)), c = MOUTH_AT[1] + smile * 0.05 * (u * u - 0.4) + skew * u * 0.02 + wob * Math.sin(u * 8 + t * 16) * 0.007, up = c + o * 0.38 * arch, dn = c - o * 0.72 * arch * (1 - 0.1 * u * u), taper = lip * (0.55 + 0.45 * arch);
      const th = Math.min(o * 0.34, 0.022) * teeth * arch, tg = dn + o * 0.3 * arch * (1 - u * u), rows = [up + taper, up, up, up - th, up - th, Math.min(up - th, tg), Math.min(up - th, tg), dn, dn, dn - taper];
      for (let r = 0; r < 10; r++) { const k = (r * COLS + i) * 3; pos[k] = x; pos[k + 1] = rows[r]; pos[k + 2] = depth(x, rows[r]) + 0.004; }
    }
    g.attributes.position.needsUpdate = true;
  };
  return m;
}

const DOWN = { L: qEuler(0, 0, -90), R: qEuler(0, 0, 90) };
const QS = (o, q) => o.quaternion.set(q[0], q[1], q[2], q[3]);
const mirror = (a, s) => [a[0], a[1] * s, a[2] * s];

/** Фигура без мозгов: персонаж, тело игрока для снимков, витрина. */
export function createFigure(look, view, pal, { lite = false } = {}) {
  const L = look ?? {}, pieces = lookPieces(L, lite).map((p) => p && lite && p.sculpt ? { ...p, cell: Math.min(p.cell * 1.85, 0.044) } : p), rig = createRig({ bones: BONES, pieces, pal, mat: view.MAT }), mouth = createMouth(pieces[0].sculpt, L, view), B = rig.bones, k = L.head ?? 1;
  B.head.add(mouth); if (k !== 1) { B.head.scale.setScalar(k); B.head.position.y = 0.29 * k; }
  const outer = new THREE.Group(), inner = new THREE.Group(); outer.add(inner); inner.add(rig.mesh);
  const worn = {}, F = { outer, inner, rig, B, mouth, worn, q: {}, tris: rig.tris };
  /** Сменить вещь на ходу: slot — 'head' | 'face' | 'body' | любое имя; what — имя из WEAR, таблица деталей или null — снять. */
  F.wear = (slot, what, { color, bone } = {}) => {
    worn[slot]?.removeFromParent(); delete worn[slot]; if (!what) return;
    const parts = typeof what === 'string' ? WEAR[what]?.(color) : what; if (!parts) throw new Error('Нет вещи ' + what);
    const m = view.partsMesh(parts), at = bone ?? (slot === 'body' ? 'chest' : 'head'); if (at === 'head') m.position.y = 0.01; B[at].add(m); worn[slot] = m;
  };
  for (const [slot, w] of Object.entries(L.wear ?? {})) F.wear(slot, ...(Array.isArray(w) && typeof w[0] === 'string' && !w[0].g ? [w[0], { color: w[1] }] : [w]));
  return F;
}

export function createNpcs({ W, view, theme, seed = 5, actors = null }) {
  const list = [], N = { list, frame: (k, now, dt) => { for (const c of list) c.frame(k, now, dt); } };
  /** Тело без персонажа в мире: игрок на снимке. n — готовая запись тела. */
  N.ghost = (n) => { const c = N.add(n.spec, {}, n); list.splice(list.indexOf(c), 1); c.figure.outer.visible = false; return c; };
  N.add = (o, hooks, given) => {
    const n = given ?? W.addNpc(o), F = o.model ? actors.make(o.model, BONES, { ...o, seed: list.length * 2.7 }) : createFigure(o.look, view, theme.palette, { lite: o.lite }), B = F.B, S = n.height / 1.7, R = mulberry32(seed * 977 + list.length * 131), P = W.player;
    if (F.actor) { const wear = F.wear; F.wear = (slot, what, opt) => wear(slot, what, opt, WEAR); for (const [slot, w] of Object.entries(o.look?.wear ?? {})) F.wear(slot, ...(Array.isArray(w) && typeof w[0] === 'string' ? [w[0], { color: w[1] }] : [w])); } else F.inner.scale.setScalar(S);
    F.outer.userData.person = true; F.outer.userData.npc = n.id; view.scene.add(F.outer);
    const face = { brow: 0, roll: 0, diff: 0, lid: -30, low: -48, tilt: 0, pupil: 1, smile: 0.35, open: 0, wide: 0.9, teeth: 0, skew: 0, lean: 0, head: 0, wob: 0, shake: 0 }, V = Object.fromEntries(Object.keys(face).map((k) => [k, 0]));
    const st = { mood: o.mood ?? 'calm', until: 0, back: o.mood ?? 'calm', pose: o.pose ?? null, anim: null, animAt: 0, animTo: 0, blinkAt: 1 + R() * 3, talkTo: 0, gaze: [0, 0], gazeAt: 0, yaw: 0, pitch: 0, sit: 0, flinch: { x: 0, v: 0 }, glance: null, seed: R() * 9, walk: o.walk ?? 'normal', gp: { ...GAITS.normal }, ph: 0, g0: 0 }; if (st.walk !== 'mood' && !GAITS[st.walk]) throw new Error('Нет походки ' + st.walk);
    const q = {}; for (const b of ['uArmL', 'uArmR', 'fArmL', 'fArmR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'chest', 'neck']) q[b] = Q0;
    n.sits = !!o.sit;

    const c = {
      id: n.id, body: n, figure: F, points: n.points,
      get pos() { return [...n.pos]; }, get state() { return n.state; }, get moodName() { return st.mood; }, get held() { return n.held; }, get yaw() { return n.yaw / DEG; }, get busy() { return !!n.goal && !n.goal.quiet; },
      goTo(to, opt) { n.asleep = false; W.goTo(n, to, opt); return c; }, stop() { W.stop(n); return c; },
      /** Идти следом за целью, держась в near метрах; кончить — stop(). */
      follow(to = 'player', opt) { n.asleep = false; W.follow(n, to, opt); return c; },
      /** Повернуться: градусы по миру или точка. */
      turnTo(x) { const p = typeof x === 'number' ? null : W.spotOf(x, n); n.turnTo = p ? Math.atan2(p[0] - n.pos[0], p[2] - n.pos[2]) : x * DEG; return c; },
      /** Дальность и угол взгляда. */
      eyes({ sight, fov, watch } = {}) { if (sight) n.sight = sight; if (fov) n.fov = fov; if (watch) n.watch = watch; return c; },
      /** 'player', 'belly' (живот игрока), 'hands', 'feet', id предмета или персонажа, [x, y, z], null — смотреть куда хочется. */
      lookAt(x) { n.look = x ?? null; return c; },
      /** Настроение; sec — через столько вернуться к прежнему. */
      mood(name, sec) { if (!MOODS[name]) throw new Error('Нет настроения ' + name); if (!sec) st.back = name; else if (st.mood === st.back || !st.until) st.back = st.mood; if (name !== st.mood) { st.mood = name; st.pop = W.t; if (MOODS[name].pose === 'surprised') st.hop = W.t; } st.until = sec ? W.t + sec : 0; n.asleep = name === 'asleep'; return c; },
      /** Разовое движение поверх позы: wave, point, shake, facepalm, shrug, cheer, laugh, think, throw, dance… */
      play(name, sec) { const p = POSES[name]; if (!p) throw new Error('Нет движения ' + name); st.anim = name; st.animAt = W.t; st.animTo = W.t + (sec ?? p.sec ?? 1.5); return c; },
      /** Постоянная поза; null — по настроению. */
      pose(name) { if (name && !POSES[name]) throw new Error('Нет позы ' + name); st.pose = name ?? null; return c; },
      sit(on = true, yaw) { n.sits = !!on; if (yaw !== undefined) n.yaw = yaw * DEG; return c; },
      /** Реплика в облачке: строка или ряд значков ['🍔', 'noise', '🥤']; 'noise' — помеха. sec — сколько держать. */
      say(what, sec) { const len = Array.isArray(what) ? what.length * 5 : String(what).length; sec ??= clamp(0.9 + len * 0.055, 1.4, 5); st.talkTo = W.t + Math.min(sec, 0.35 + len * 0.045); hooks.say?.(c, what, sec); return c; },
      quiet() { st.talkTo = 0; hooks.say?.(c, null, 0); return c; },
      hold(p) { p = typeof p === 'string' ? W.prop(p) : p; if (p && F.actor) { st.take = { pos: [...p.pos], q: [...p.q], at: W.t + 0.12, to: W.t + 0.5 }; F.actor.reachTo(W.center(p), W.t, 0.34); } W.npcHold(n, p); return c; }, drop() { W.npcDrop(n); return c; }, throwAt(to, speed) { c.play('throw'); W.after(0.16, () => W.npcThrow(n, to, speed)); return c; },
      /** Ловит руками то, что в него кидают: true, метка предмета или функция. false — перестал. ready: false — руки поднимает, только когда вещь уже летит. Своя поза (pose) главнее: её перебивает только летящая вещь. */
      catch(what = true, { ready = true } = {}) { n.catching = what; n.catchReady = ready; return c; },
      /** Походка из GAITS; 'mood' — сама по настроению. */
      walk(name = 'normal') { if (name !== 'mood' && !GAITS[name]) throw new Error('Нет походки ' + name); st.walk = name; return c; },
      fall(impulse, lie) { W.fall(n, impulse, 'world', lie); return c; }, wear(slot, what, opt) { F.wear(slot, what, opt); return c; },
      canSee: (x) => W.viewOf(n, x).seen, viewOf: (x) => W.viewOf(n, x), headPos: () => W.headOf(n),
      /** Рука к точке: 'belly', 'face', 'hands', id вещи или человека, [x, y, z] или () => точка — следит за ней сама. sec — сколько держать; hand — 'R' или 'L' (по умолчанию свободная);
          point — указательным пальцем; back — не дотянуть на столько метров (меняй на ходу — выйдет тычок). null — опустить. Где кончик пальца — fingertip(). */
      reach(x, sec = 0.45, { hand, point = false, back = 0, tau = 0.07 } = {}) { if (!F.actor) return c; const s = hand ?? (n.torch || n.held ? 'L' : 'R'); if (x === null) { F.actor.reachTo(null, W.t, 0, { hand }); return c; } F.actor.reachTo(typeof x === 'function' ? x : () => W.gazeAt(x, n), W.t, sec, { hand: s, point, back, tau }); return c; },
      /** Кончик указательного пальца в мире — для вмятин и касаний; null — у лепной фигуры или до первого кадра. */
      fingertip(hand = 'R') { return F.tips?.[hand] ?? null; },
      /** Одни глаза: косится на точку sec секунд, голова остаётся как была. */
      eyesTo(x, sec = 1) { st.peek = x === null ? null : { x, to: W.t + sec }; return c; },
      teleport(at, yaw) { W.stop(n); n.pos = [...(Array.isArray(at) ? at : W.spotOf(at, n))]; n.prev = [...n.pos]; if (yaw !== undefined) n.yaw = n.prevYaw = yaw * DEG; return c; },
      show(on) { st.shown = !!on; F.outer.visible = !!on && !st.veil; return c; },
    };
    n.onHit = (e) => { st.flinch.v += 9; st.flinchDir = e.dir; hooks.hit?.(c, e); if (F.actor && e.force > n.tough * 0.45 && n.state === 'up' && !n.goal && !n.sits) F.actor.once('hit', W.t, { rate: 1.25, sec: 0.7 }); if (n.auto && e.part !== 'hands') { st.glance = { at: P.pos, to: W.t + 1.6 }; if (e.force < n.tough) c.mood('angry', 3); } };
    n.onFall = () => { c.mood('panic'); st.back = 'calm'; st.anim = null; hooks.fall?.(c); };
    n.onLift = () => { c.mood('panic'); hooks.lift?.(c); };
    n.onReset = () => { st.mood = st.back = o.mood ?? 'calm'; st.until = 0; st.pose = o.pose ?? null; st.anim = null; st.talkTo = 0; n.sits = !!o.sit; };
    n.hear = (e) => { if (n.state !== 'up' || !n.auto || e.id === n.id) return; const d = Math.hypot(e.pos[0] - n.pos[0], e.pos[2] - n.pos[2]); if (d > 15 * e.loud + 1) return; W.emit('npc.hear', { id: n.id, npc: n.id, tag: n.tag, by: e.by, pos: e.pos, loud: e.loud, what: e.id }); if (n.asleep) return; st.glance = { at: [...e.pos], to: W.t + 1 + e.loud }; if (e.loud > 0.5 && st.mood === 'calm') c.mood('surprised', 0.9); };

    let was = 'up';
    c.frame = (k, now, dt) => {
      { const gone = n.state === 'sack' || !!view.away?.(n); if (gone !== st.gone || gone) { st.gone = gone; F.outer.visible = !gone && st.shown !== false; if (n.held) view.meshOf(n.held).visible = !gone; } if (gone) return; if (st.veil !== (st.veil = !!view.unseen?.(n))) { F.outer.visible = !st.veil && st.shown !== false; if (n.held) view.meshOf(n.held).visible = !st.veil; } }      // его место спрятано: рисовать нечего
      if (st.until && now > st.until) { st.until = 0; st.mood = st.back; }
      if (n.state !== was) { if (n.state === 'down') { st.mood = 'dizzy'; hooks.down?.(c); } if (n.state === 'rising') st.mood = 'surprised'; if (was === 'rising' && n.state === 'up') { st.mood = st.back = n.auto ? 'angry' : 'calm'; if (n.auto) { c.play('shake'); st.back = o.mood ?? 'calm'; st.until = now + 3.5; } hooks.up?.(c); } was = n.state; }
      const M = MOODS[st.mood], t = now + st.seed, since = now - n.since, up = n.state === 'up', pop = 0.05 + 0.05 * (st.pop && now - st.pop < 0.3 ? 0 : 1);
      const talk = now < st.talkTo ? Math.abs(Math.sin(t * 15) * Math.sin(t * 5.7 + 1)) : 0;
      // лицо: быстро, с небольшим перелётом
      const to = { brow: M.brow[0], roll: M.brow[1], diff: M.brow[2], lid: M.lid, low: M.low, tilt: M.tilt, pupil: M.pupil, smile: M.smile, open: Math.max(M.open * (talk ? 0.55 : 1), talk * 0.85), wide: M.wide * (talk ? 0.92 : 1), teeth: M.teeth, skew: M.skew ?? 0, lean: M.lean ?? 0, head: M.head ?? 0, wob: M.wobble || st.mood === 'panic' ? 1 : 0, shake: M.shake ?? 0 };
      for (const key in face) { const s = { x: face[key], v: V[key] }; spring(s, to[key], Math.min(dt, 0.05), key === 'open' && talk ? 1400 : 420 / (pop * 14), 0.62); face[key] = s.x; V[key] = s.v; }
      if (now > st.blinkAt && !n.asleep) { st.blink = now; st.blinkAt = now + 1.6 + R() * 3.4; }
      const bl = st.blink ? clamp(1 - Math.abs((now - st.blink) / 0.07 - 1)) : 0, lid = lerp(face.lid, 58, bl);
      // взгляд: цель → голова → глаза
      const target = st.glance && now < st.glance.to ? st.glance.at : n.look ? (Array.isArray(n.look) ? n.look : W.gazeAt(n.look, n)) : null;
      let gy = 0, gp = 0;
      if (target) { const h = W.headOf(n), v = sub(target, h), d = Math.hypot(v[0], v[2]); gy = angDiff(n.yaw, Math.atan2(v[0], v[2])); gp = -Math.atan2(v[1], Math.max(0.3, d)); }
      else { if (now > st.gazeAt) { st.gazeAt = now + 0.8 + R() * 2.6; st.gaze = [(R() - 0.5) * 1.1, (R() - 0.4) * 0.3]; } if (!n.goal) [gy, gp] = st.gaze; }
      if (!up || n.asleep) gy = gp = 0;
      const hy = clamp(gy, -1.15, 1.15), hp = clamp(gp, -0.6, 0.65); st.yaw = lerp(st.yaw, hy * 0.8, ease(dt, 0.11)); st.pitch = lerp(st.pitch, hp * 0.8, ease(dt, 0.11)); n.headYaw = st.yaw;
      if (st.peek && now > st.peek.to) st.peek = null; const pk = st.peek && up && !n.asleep ? W.gazeAt(st.peek.x, n) : null; if (pk) { const h = W.headOf(n), v = sub(pk, h); gy = angDiff(n.yaw, Math.atan2(v[0], v[2])); gp = -Math.atan2(v[1], Math.max(0.3, Math.hypot(v[0], v[2]))); }
      const ex = clamp(gy - st.yaw, -0.5, 0.5), ew = clamp(gp - st.pitch, -0.35, 0.35); if (Math.hypot(ex - (st.ex ?? ex), ew - (st.ew ?? ew)) > 0.3 && now - (st.blink ?? 0) > 0.5) st.blinkAt = now; st.ex = ex; st.ew = ew;      // большой перевод взгляда — моргание
      const ey = st.ey = lerp(st.ey ?? ex, ex, ease(dt, 0.018)), ep = st.ep = lerp(st.ep ?? ew, ew, ease(dt, 0.018)), spin = M.wobble ? t * 9 : 0;
      for (const [s, sg] of [['L', 1], ['R', -1]]) {
        QS(B['eye' + s], M.wobble ? qEuler(Math.sin(spin * sg) * 16, Math.cos(spin * sg) * 16, 0) : qEuler(ep / DEG, ey / DEG, 0)); B['pupil' + s].scale.set(face.pupil, face.pupil, 1);
        QS(B['lidU' + s], qMul(qEuler(0, 0, sg * face.tilt), qEuler(lid + (ep / DEG) * 0.4, 0, 0))); QS(B['lidD' + s], qEuler(-lerp(face.low, 0, bl * 0.6) - 0, 0, 0));
        const br = B['brow' + s]; br.position.y = 0.122 + face.brow + (sg > 0 ? face.diff : 0) + talk * 0.006; QS(br, qEuler(0, 0, sg * face.roll));
      }
      F.mouth.userData.shape({ smile: face.smile, open: face.open, wide: face.wide, teeth: clamp(face.teeth), skew: face.skew, wob: face.wob, t });
      // тело
      const pose = st.anim && now < st.animTo ? st.anim : (st.anim = null, !up ? (n.state === 'falling' || n.state === 'lifted' || n.state === 'flying' ? 'panic' : n.state === 'down' ? 'limp' : 'idle') : st.pose ? (n.coming ? 'catch' : st.pose) : n.catching && (n.coming || n.catchReady !== false) ? 'catch' : (n.held ? (n.held.grab === 'two' ? 'carry' : 'hold') : M.pose)), A = POSES[pose], el = now - st.animAt;
      const want = GAITS[st.walk === 'mood' ? MOODWALK[st.mood] ?? 'normal' : st.walk], G = st.gp; for (const key in want) G[key] = lerp(G[key], want[key], ease(dt, 0.16));
      st.ph += (n.gait - st.g0) / S * 2.6 / Math.sin(G.leg * DEG); st.g0 = n.gait;      // фаза копится: смена походки не дёргает ногу
      const walk = up ? clamp(n.vel / 0.7) : 0, ph = st.ph, sw = Math.sin(ph), jog = clamp((n.vel - 1.8) / 1.5), quick = pose === 'throw' ? 0.03 : st.anim ? 0.07 : 0.1;
      const setQ = (b, e, tau = quick) => { q[b] = qSlerp(q[b], e, ease(dt, tau)); return q[b]; };
      for (const [s, sg] of [['L', 1], ['R', -1]]) {
        const lamp = n.torch && s === 'R' && up, a = lamp ? { u: [-58 - n.torch.dir[1] * 46, 0, 26], f: [-84 - n.torch.dir[1] * 12, 0, 0] } : A[s] ?? (A.u ? A : POSES[n.held && s === 'R' ? 'hold' : 'idle']), own = lamp || !!(A[s] || A.u) && pose !== 'idle'; let u = [...a.u], f = [...a.f], h = a.h ?? [0, 0, 0];
        if (!own || pose === 'hold') { const m = pose === 'hold' && s === 'R' ? 0.2 : 1; u[0] += sw * sg * G.arm * walk * m; u[2] += G.out * walk * m; f[0] -= (G.el + 46 * jog) * walk * m; u[2] += Math.sin(t * 1.7) * 1.6; }
        if (A.flail) { u[0] += Math.sin(t * 19 + sg) * 20; u[2] += Math.cos(t * 16 + sg * 2) * 22; } if (A.wag && own) { const w = Math.sin(el * 15); f = f.map((v, i) => v + A.wag[i] * w); }
        if (A.chop) u[0] = lerp(-185, -40, smooth(el / 0.26)); if (A.dance) { u[0] += Math.sin(t * 9 + sg) * 40; f[0] += Math.cos(t * 9) * 25; } if (face.shake > 0.05 && own && !A.flail) { u[2] += Math.sin(t * 33) * 1.5 * face.shake; }
        const D = DOWN[s], Di = qInv(D), wrap = (e) => qMul(Di, qMul(qEuler(...mirror(e, sg)), D));
        QS(B['uArm' + s], qMul(setQ('uArm' + s, qEuler(...mirror(u, sg))), D)); QS(B['fArm' + s], setQ('fArm' + s, wrap(f))); QS(B['hand' + s], setQ('hand' + s, wrap(h)));
        const twitch = !up && n.state !== 'rising' ? Math.sin(t * (n.state === 'down' ? 3 : 21) + sg * 1.6) * (n.state === 'down' ? 8 : 38) : 0, fwd = n.sits ? 86 : (sw * sg * (G.leg + 14 * jog) + G.low * 260) * walk + twitch, bend = n.sits ? 84 : (Math.max(0, Math.cos(ph) * sg) * (G.knee + 40 * jog) + G.low * 520) * walk + Math.max(0, twitch);
        QS(B['thigh' + s], setQ('thigh' + s, qEuler(-fwd, 0, n.sits ? sg * 5 : sg * 2), 0.04)); QS(B['shin' + s], setQ('shin' + s, qEuler(bend, 0, 0), 0.04));
      }
      spring(st.flinch, 0, Math.min(dt, 0.05), 160, 0.4);
      const breath = Math.sin(t * (st.mood === 'panic' ? 11 : 2.1)), hop = (st.hop && now - st.hop < 0.28 ? Math.sin((now - st.hop) / 0.28 * Math.PI) * 0.09 : 0) + (A.hop ? Math.abs(Math.sin(el * 11)) * 0.06 * A.hop : 0) + (M.bounce && !walk ? Math.abs(Math.sin(t * 6)) * 0.012 : 0) + (A.dance ? Math.abs(Math.sin(t * 9)) * 0.05 : 0);
      st.sit = lerp(st.sit, n.sits ? 1 : 0, ease(dt, 0.12)); B.hips.position.y = 0.62 - st.sit * (0.52 - (o.sitHeight ?? 0.45) / S) + (Math.abs(Math.cos(ph)) ** (1 + G.snap * 1.6) * G.bob - G.low) * walk + hop; B.hips.position.x = (st.walk === 'normal' ? sw : -Math.cos(ph)) * G.sway * walk;
      const jit = face.shake * Math.sin(t * 41) * 0.8, hd = A.head ?? [0, 0, 0];
      QS(B.chest, setQ('chest', qEuler(face.lean + breath * 0.8 + (6 * jog + G.lean) * walk - st.flinch.x * 30, sw * G.twist * walk, (st.walk === 'normal' ? sw : Math.cos(ph)) * G.roll * walk + jit + (A.dance ? Math.sin(t * 9) * 10 : 0)), 0.05)); B.chest.scale.setScalar(1 + breath * 0.006);
      QS(B.neck, setQ('neck', qEuler(st.pitch / DEG + face.head - face.lean * 0.7 + (G.head - G.lean * 0.6) * walk + hd[0] + st.flinch.x * 45 + talk * 4, st.yaw / DEG + hd[1] + jit * 2, hd[2] - (st.walk === 'normal' ? sw * 3 : Math.cos(ph) * G.roll * 0.7) * walk + Math.sin(t * 0.9) * 1.5 + (M.wobble ? Math.sin(t * 5) * 9 : 0)), 0.045));
      if (F.actor) {      // модель из GLB: та же голова, другое тело
        if (n.torch && up) F.actor.aimHand(n.torch.grip(n), n.torch.dir, now);
        F.actor.frame({ k, now, dt, n, st, M, face, bl, talk, ey, ep, walk, ph, sits: n.sits, seat: o.sitHeight, poseName: pose, sideL: !!(A.L || A.u), sideR: !!(A.R || A.u), asleep: n.asleep, hop, lean: face.lean + breath * 0.7 - st.flinch.x * 30 + (walk ? 0 : 0), twist: st.anim === 'shake' ? Math.sin(t * 15) * 4 : 0, headX: face.head - face.lean * 0.7 + hd[0] + st.flinch.x * 45 + talk * 4, headZ: hd[2] + jit * 2 + Math.sin(t * 0.9) * 1.5 + (M.wobble ? Math.sin(t * 5) * 9 : 0) });
        if (n.held) { const p = n.held, m = view.meshOf(p); p.shown = true; const two = p.grab === 'two', q0 = two ? qMul(qAxis([0, 1, 0], F.rootYaw), qEuler(...(p.spec.npcHold?.rot ?? [0, 0, 0]))) : qMul(qMul(F.palmQ, qEuler(0, 0, 90)), qEuler(...(p.spec.npcHold?.rot ?? [0, 0, 0]))), grip = p.model.box, off = p.spec.npcHold?.at ?? [0, 0, 0], late = st.take && now < st.take.to ? 1 - smooth((now - st.take.at) / (st.take.to - st.take.at)) : 0; let ctr = two ? F.carryAt ?? n.handPos : n.handPos, pos = sub(add(ctr, qRot(q0, off)), qRot(q0, two ? grip.c : [grip.c[0], grip.c[1], grip.c[2]])), q1 = q0; if (late > 0) { pos = mix(pos, st.take.pos, late); q1 = qSlerp(q0, st.take.q, late); } m.position.set(...pos); QS(m, q1); p.pos = pos; p.q = q1; }
        return;
      }
      // место, поворот и падение: валится доской, подпрыгивает, встаёт с шатанием
      const at = mix(n.prev, n.pos, k); let a = 0, y = 0;
      if (n.state === 'falling') { const e = since / 0.42; a = e < 1 ? 88 * e * e : 88 - 13 * Math.abs(Math.sin((since - 0.42) * 15)) * Math.exp(-(since - 0.42) * 9); y = e < 1 ? Math.sin(e * Math.PI) * 0.22 : 0; } else if (n.state === 'down') a = 88 + Math.sin(t * 3) * 0.8; else if (n.state === 'rising') { const e = smooth(since / 0.62); a = 88 * (1 - e) + Math.sin(since * 14) * 9 * e * (1 - since / 0.95); }
      const f = n.fallDir ?? [0, 0, 1]; F.outer.position.set(at[0], at[1] + y + Math.sin(a * DEG) * 0.13 * S, at[2]); QS(F.outer, a ? qAxis([f[2], 0, -f[0]], a * DEG) : Q0); F.inner.rotation.y = n.prevYaw + angDiff(n.prevYaw, n.yaw) * k;
      // вещь в руке
      F.outer.updateMatrixWorld(true); const e = B.handR.matrixWorld.elements, side = [-e[0], -e[1], -e[2]], hp3 = [e[12], e[13], e[14]], palm = add(hp3, mul(side, 0.055)); n.handPos = palm;
      if (n.held) { const p = n.held, m = view.meshOf(p); p.shown = true; const two = p.grab === 'two', q0 = qMul(qAxis([0, 1, 0], n.yaw), qEuler(...(p.spec.npcHold?.rot ?? [0, 0, 0]))), off = p.spec.npcHold?.at ?? [0, 0, 0], fw = [Math.sin(n.yaw), 0, Math.cos(n.yaw)], ctr = two ? add(add(n.pos, mul(fw, n.radius + p.model.box.h[2] + 0.02)), [0, n.height * 0.5, 0]) : add(palm, mul(fw, Math.min(0.08, p.model.box.h[2] * 0.6))); const pos = sub(add(ctr, qRot(q0, off)), qRot(q0, p.model.box.c)); m.position.set(...pos); QS(m, q0); p.pos = pos; p.q = q0; }
      F.outer.updateMatrixWorld(true);
    };
    list.push(c); return c;
  };
  N.load = (url) => actors.load(url); N.clips = (url) => actors.loadClips(url);
  N.get = (id) => list.find((c) => c.id === id);
  return N;
}
