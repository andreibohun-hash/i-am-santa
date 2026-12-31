/* src/scene.js — место: настоящий дом из Blender (assets/place/house, ведёт тред дома) и то, чего в нём пока нет.
   Своими деталями стоят мелочь прихожей и площадки; вещь появилась в доме — своя не ставится: сверка по id. Комнаты вне build.js закрыты.
   dress(world, W, addProp) работает и без картинки: этим же файлом проверяется проходимость. */
import { HERE, SHUT } from './build.js';
import { ZONES, PORTALS, FURN, GRAB, LIVE, TARGETS } from './content.js';

export const HOUSE = 'assets/place/house', ROOF = 'assets/place/roof';
const DOOR_H = 2.09;
const MAT = { china: 'ceramic', cloth: 'soft', tin: 'metal', plush: 'soft', snow: 'soft' }, TWO = new Set(['toaster', 'coat', 'fruitcake']);
const mats = (m) => MAT[m] ?? m;

const box = (c, s, p, o = {}) => ({ g: 'b', c, s, p: [p[0], p[1], p[2]], round: Math.min(0.03, Math.min(...s) * 0.3), ...o });
const cyl = (c, r, h, p, o = {}) => ({ g: 'c', c, s: [r, h, r], p, ...o });
const ball = (c, r, p, o = {}) => ({ g: 's', c, s: r, p, ...o });

/** Правила вещей дома: вес, материал, еда и «работает» — из таблиц игры. Мебель тяжёлая и в руки не идёт. */
export function rules() {
  const props = {}, still = (id, o = {}) => (props[id] = { grab: false, mass: 60, ...o });
  for (const g of GRAB) props[g.id] = { tag: g.tags[0], mat: mats(g.mat), mass: g.mass, grab: g.tags.some((t) => TWO.has(t)) ? 'two' : 'one', breakable: ['glass', 'china'].includes(g.mat), data: { food: g.food } };
  for (const id of ['coffee-table', 'side-table', 'tv-stand', 'console', 'balcony-table', 'dog-bed', 'log-basket', 'plant']) still(id, { mat: 'wood', data: { heavy: true } });
  for (const g of LIVE) still(g.id, { tag: 'live', use: { press: true }, data: { live: true, heavy: true } });
  Object.assign(props['robot-vac'], { mass: 2, mat: 'plastic', solo: true }); Object.assign(props.train, { mass: 0.6, mat: 'metal', solo: true }); Object.assign(props['snow-globe'], { mass: 0.8, mat: 'glass', solo: true }); Object.assign(props['lamp-greg'], { mass: 2 }); Object.assign(props.couch, { mat: 'soft', solo: true });
  props['train-*'] = { grab: false, mass: 0.3, mat: 'metal', solo: true, data: { heavy: true } };
  props['gift-*'] = { tag: 'gift-box', mat: 'paper', mass: 0.6 }; props['cookie-extra'] = { tag: 'cookie', mat: 'food', mass: 0.05, grab: 'one' };
  const shut = { use: { toggle: false, press: true, turn: undefined }, data: { shut: true } };
  return { props, doors: { 'window-curtain': { tag: 'live', use: { toggle: true, turn: undefined }, move: [0.9, 0, 0], deg: 0 }, 'iron-door': { tag: 'live', ...shut }, 'walt-door': shut, 'cellar-stairs': shut, 'front-door': shut, 'closet-door': HERE.has('closet') ? { deg: 100 } : shut }, skip: ['zone_under-tree'] };
}

/* Вид того, чего в доме ещё нет: начало — низ по центру, лицо к +z. */
const LOOK = {
  'chairs-dining': () => [-1, 0, 1].flatMap((i) => [box('#4a2917', [0.44, 0.05, 0.42], [i * 0.95, 0.45, 0.02]), box('#4a2917', [0.44, 0.52, 0.05], [i * 0.95, 0.72, 0.22]), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => box('#4a2917', [0.04, 0.45, 0.04], [i * 0.95 + x * 0.18, 0.225, z * 0.17])))]),
  fridge: (w, d, h) => [box('#c9c2ae', [w, h, d], [0, h / 2, 0], { round: 0.06 }), box('#8f897b', [0.03, 0.5, 0.05], [0.36, 1.25, d / 2 + 0.03]), box('#a39c8b', [w * 0.98, 0.015, 0.02], [0, 0.75, d / 2 + 0.005])],
  stove: (w, d, h) => [box('#2c2a2c', [w, 0.9, d], [0, 0.45, 0]), box('#ff9a4d', [0.5, 0.24, 0.02], [0, 0.45, d / 2 + 0.01], { glow: 0.12 }), box('#3a3638', [w, 0.2, 0.08], [0, 1, -d / 2 + 0.05])],
  piano: (w, d, h) => [box('#2b1a12', [w, h * 0.92, d * 0.55], [0, h * 0.46, -d * 0.2]), box('#2b1a12', [w, 0.1, d * 0.5], [0, 0.66, d * 0.22]), box('#efe7d6', [w * 0.86, 0.025, 0.15], [0, 0.725, d * 0.3]), ...Array.from({ length: 10 }, (_, i) => box('#1a1412', [0.022, 0.02, 0.09], [-w * 0.38 + i * w * 0.085, 0.745, d * 0.24], { ghost: true })), box('#2b1a12', [0.07, 0.62, 0.07], [-w * 0.45, 0.31, d * 0.36]), box('#2b1a12', [0.07, 0.62, 0.07], [w * 0.45, 0.31, d * 0.36])],
  sideboard: (w, d, h) => [box('#5b3420', [w, h, d], [0, h / 2, 0]), ...[-1, 1].flatMap((x) => [box('#6d4229', [w * 0.44, h * 0.72, 0.02], [x * w * 0.24, h * 0.42, -d / 2 - 0.008]), ball('#d9a441', 0.02, [x * 0.06, h * 0.5, -d / 2 - 0.03])])],
  'china-cabinet': (w, d, h) => [box('#4a2917', [w, 0.85, d], [0, 0.425, 0]), box('#4a2917', [0.06, h - 0.85, d], [-w / 2 + 0.03, 0.85 + (h - 0.85) / 2, 0]), box('#4a2917', [w, 0.06, d], [0, h - 0.03, 0]), ...[1.15, 1.5].flatMap((y) => [box('#5b3420', [w * 0.9, 0.03, d * 0.94], [0, y, 0]), ...[-0.42, -0.14, 0.14, 0.42].map((z) => ({ g: 'c', c: '#dfe4e2', s: [0.11, 0.015, 0.11], p: [-0.06, y + 0.13, z], r: [0, 0, 78], ghost: true }))])],
  island: (w, d, h) => [box('#31543f', [w * 0.94, h - 0.05, d * 0.86], [0, (h - 0.05) / 2, 0]), box('#c9b48f', [w, 0.05, d], [0, h - 0.025, 0]), ...[-0.6, 0, 0.6].map((x) => ball('#d9a441', 0.018, [x, 0.62, d * 0.44]))],
  counter: (w, d, h) => [box('#31543f', [w, h - 0.05, d * 0.92], [0, (h - 0.05) / 2, 0]), box('#c9b48f', [w, 0.05, d], [0, h - 0.025, 0]), box('#8f979c', [0.5, 0.012, 0.38], [-0.4, h + 0.002, 0]), ...[-0.72, -0.24, 0.24, 0.72].map((x) => ball('#d9a441', 0.018, [x, 0.7, d * 0.47])), box('#31543f', [w, 0.55, 0.32], [0, 1.95, -0.14])],
  'breakfast-nook': (w, d, h) => [box('#c9b48f', [w, 0.05, d * 0.8], [0, 0.72, -0.05]), cyl('#4a2917', 0.05, 0.7, [0, 0.35, -0.05]), box('#7d1f26', [w, 0.42, 0.24], [0, 0.21, d / 2 - 0.12]), box('#7d1f26', [w, 0.5, 0.08], [0, 0.66, d / 2 - 0.05])],
  'coat-rack': (w, d, h) => [cyl('#4a2917', 0.025, h, [0, h / 2, 0]), cyl('#4a2917', 0.2, 0.04, [0, 0.02, 0]), ...[0, 90, 180, 270].map((a) => ({ g: 'p', c: '#4a2917', s: [0.013, 0.16, 0.013], p: [Math.sin(a * 0.01745) * 0.08, h - 0.1, Math.cos(a * 0.01745) * 0.08], r: [Math.cos(a * 0.01745) * 55, 0, -Math.sin(a * 0.01745) * 55] }))],
  'shoe-rack': (w, d, h) => [box('#5b3420', [w, 0.03, d], [0, 0.28, 0]), box('#5b3420', [w, 0.03, d], [0, h, 0]), ...[-1, 1].map((z) => box('#4a2917', [w, h, 0.03], [0, h / 2, z * d * 0.48]))],
  'landing-bench': (w, d, h) => [{ g: 'b', c: '#7d1f26', s: [w, 0.12, d], p: [0, h - 0.06, 0], round: 0.05 }, ...[-1, 1].map((z) => box('#4a2917', [w * 0.8, h - 0.12, 0.05], [0, (h - 0.12) / 2, z * d * 0.42]))],
  'plant-landing': (w, d, h) => [{ g: 'u', c: '#a5563a', s: [0.17, 0.34, 0.17], p: [0, 0.17, 0], top: 1.2 }, ...Array.from({ length: 11 }, (_, i) => ({ g: 's', c: i % 2 ? '#2f5a3c' : '#26492f', s: [0.09, 0.2, 0.05], p: [Math.cos(i * 2.4) * 0.17, 0.5 + i * 0.075, Math.sin(i * 2.4) * 0.17], r: [Math.sin(i * 2.4) * 45, 0, -Math.cos(i * 2.4) * 45] })), cyl('#4a2917', 0.018, 0.9, [0, 0.7, 0])],
  nutcracker: (w, d, h) => [box('#5b3420', [0.34, 0.08, 0.34], [0, 0.04, 0]), cyl('#1d1f24', 0.055, 0.4, [-0.07, 0.28, 0]), cyl('#1d1f24', 0.055, 0.4, [0.07, 0.28, 0]), cyl('#a51d28', 0.13, 0.34, [0, 0.65, 0]), cyl('#d9a441', 0.135, 0.03, [0, 0.5, 0]), cyl('#a51d28', 0.04, 0.3, [-0.17, 0.66, 0]), cyl('#a51d28', 0.04, 0.3, [0.17, 0.66, 0]), cyl('#e9bd98', 0.1, 0.18, [0, 0.91, 0]), box('#f3ead8', [0.1, 0.07, 0.03], [0, 0.85, 0.1]), ball('#1a1412', 0.014, [-0.035, 0.95, 0.098]), ball('#1a1412', 0.014, [0.035, 0.95, 0.098]), cyl('#1d1f24', 0.11, 0.2, [0, 1.1, 0]), cyl('#d9a441', 0.113, 0.025, [0, 1.02, 0])],
  'hall-table': (w, d, h) => [box('#5b3420', [w, 0.04, d], [0, h, 0]), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => box('#4a2917', [0.04, h, 0.04], [x * w * 0.45, h / 2, z * d * 0.42]))), ...[-0.18, 0.02, 0.2].map((x) => box('#d9a441', [0.13, 0.17, 0.02], [x, h + 0.1, 0]))],
};
const TURN = { sideboard: 0, 'china-cabinet': 0, 'plant-landing': 0 };
const FURN_LIVE = { fridge: 'fridge', oven: 'stove', piano: 'piano', nutcracker: 'nutcracker' };      // мебель, которая сама и есть живая вещь
/** Живая мелочь: [детали, поворот]. */
const GEAR = {
  'fireplace-flue': [[box('#2c2a2c', [0.03, 0.24, 0.05], [0, 0.1, 0]), ball('#d9a441', 0.03, [0.03, 0.22, 0])], 0, [0.62, 1.12, 7.3]],
  'greg-chair': [[{ g: 'p', c: '#4a2917', s: [0.016, 0.2, 0.016], p: [0, 0.1, 0], r: [20, 0, 0] }, ball('#d9a441', 0.03, [0, 0.21, 0.04])], 0, [2.42, 0.35, 10.75]],
  'door-chime': [[box('#e9dcb8', [0.16, 0.12, 0.05], [0, 0.06, 0]), cyl('#d9a441', 0.014, 0.2, [-0.03, -0.08, 0]), cyl('#d9a441', 0.014, 0.15, [0.03, -0.06, 0])], 180, [8.7, 1.75, 11.97]],
  'key-bowl': [[{ g: 'u', c: '#2f4a5c', s: [0.1, 0.07, 0.1], p: [0, 0.035, 0], top: 1.3 }], 0, [10.7, 0.8, 8.2]],
  banister: [[ball('#d9a441', 0.055, [0, 0.05, 0])], 0, [8.69, 4.2, 10.5]],
  'closet-bulb': [[cyl('#e9dcb8', 0.004, 0.5, [0, 0.27, 0]), ball('#ffdf9a', 0.03, [0, 0, 0], { glow: 0.6 })], 0],
  'gingerbread-house': [[box('#a5633a', [0.36, 0.24, 0.3], [0, 0.12, 0]), { g: 'w', c: '#8a4a2a', s: [0.2, 0.15, 0.34], p: [-0.1, 0.315, 0], r: [0, 90, 0] }, { g: 'w', c: '#8a4a2a', s: [0.2, 0.15, 0.34], p: [0.1, 0.315, 0], r: [0, -90, 0] }, box('#ffd98a', [0.07, 0.07, 0.01], [-0.09, 0.14, -0.152], { glow: 0.8 }), box('#ffd98a', [0.07, 0.07, 0.01], [0.09, 0.14, -0.152], { glow: 0.8 }), box('#5a2f1a', [0.07, 0.12, 0.01], [0, 0.06, -0.152]), ...[-0.15, -0.05, 0.05, 0.15].map((x, i) => ball(['#b3202a', '#e9e2d0', '#31543f', '#d9a441'][i], 0.018, [x, 0.25, -0.155]))], 0, [5, 0.9, 3.6]],
  'dinner-gong': [[{ g: 'c', c: '#c9963a', s: [0.24, 0.02, 0.24], p: [0, 0.1, 0], r: [90, 0, 90] }, box('#4a2917', [0.05, 0.05, 0.62], [0, 0.42, 0]), box('#4a2917', [0.05, 0.9, 0.05], [0, 0, -0.3]), box('#4a2917', [0.05, 0.9, 0.05], [0, 0, 0.3])], 0],
  'toast-lever': [[{ g: 'b', c: '#b9b4a8', s: [0.3, 0.2, 0.18], p: [0, 0.1, 0], round: 0.05 }, box('#26262a', [0.2, 0.01, 0.03], [0, 0.2, -0.035]), box('#26262a', [0.2, 0.01, 0.03], [0, 0.2, 0.035]), box('#26262a', [0.03, 0.02, 0.03], [0.16, 0.13, 0])], 0, [10.05, 0.95, 0.4]],
  microwave: [[box('#d8d2c2', [0.5, 0.3, 0.36], [0, 0.15, 0]), box('#1b1d22', [0.32, 0.2, 0.01], [-0.06, 0.15, 0.185]), box('#8fe0a0', [0.07, 0.025, 0.01], [0.18, 0.23, 0.186], { glow: 0.9 })], 0, [11.05, 0.95, 0.34]],
  'tap-kitchen': [[cyl('#c8ccd0', 0.016, 0.26, [0, 0.13, -0.05]), { g: 'p', c: '#c8ccd0', s: [0.014, 0.16, 0.014], p: [0, 0.27, 0.02], r: [80, 0, 0] }, ball('#b3202a', 0.02, [0.07, 0.05, -0.05])], 0, [10, 0.95, 0.2]],
  blender: [[cyl('#26262a', 0.075, 0.14, [0, 0.07, 0]), { g: 'u', c: '#cfe6ee', s: [0.07, 0.22, 0.07], p: [0, 0.25, 0], a: 0.4, top: 1.2 }, ball('#b3202a', 0.014, [0, 0.06, 0.076])], 0, [9.8, 0.95, 2.2]],
  'phone-kitchen': [[box('#a51d28', [0.05, 0.26, 0.16], [0, 0.13, 0]), { g: 'p', c: '#7d1f26', s: [0.02, 0.22, 0.02], p: [-0.045, 0.14, -0.04] }], 0],
  'pet-flap': [[box('#8a6a35', [0.44, 0.48, 0.03], [0, 0.24, 0]), box('#3b2417', [0.34, 0.38, 0.034], [0, 0.23, 0.002])], 0, [7.35, 0.02, 0.03]],
  'tin-magic': [[{ g: 'c', c: '#a51d28', s: [0.12, 0.09, 0.12], p: [0, 0.045, 0] }, { g: 'c', c: '#d9a441', s: [0.123, 0.02, 0.123], p: [0, 0.09, 0] }, ball('#f3ead8', 0.02, [0, 0.105, 0])], 0, [8.7, 0.95, 1.9]],
  tablecloth: [[box('#7d1f26', [0.5, 0.2, 0.02], [0, -0.1, 0])], 0, [4.0, 0.74, 2.63]],
  'marble-jar': [[{ g: 'u', c: '#9fc4cf', s: [0.08, 0.18, 0.08], p: [0, 0.09, 0], a: 0.4 }, ...Array.from({ length: 14 }, (_, i) => ball(['#b3202a', '#2f6b9c', '#d9a441', '#31a36f'][i % 4], 0.018, [Math.cos(i * 2.4) * 0.045, 0.03 + i * 0.008, Math.sin(i * 2.4) * 0.045]))], 0, [10.45, 0.5, 8.0]],
  'smoke-detector': [[{ g: 'c', c: '#e9e2d0', s: [0.09, 0.035, 0.09], p: [0, 0.02, 0] }, ball('#ff4a3a', 0.008, [0.04, -0.002, 0], { glow: 1 })], 0, [9, 2.74, 7]],
  cuckoo: [[box('#5b3420', [0.12, 0.3, 0.24], [0, 0.15, 0]), { g: 'c', c: '#e9dcb8', s: [0.07, 0.012, 0.07], p: [-0.065, 0.14, 0], r: [0, 0, 90] }, box('#4a2917', [0.16, 0.03, 0.34], [0, 0.31, 0])], 0, [10.87, 1.6, 7.4]],
  'bell-string-2': [[{ g: 'c', c: '#e9dcb8', s: [0.004, 0.86, 0.004], p: [0, 0, 0], r: [0, 0, 90] }, ...[-0.3, 0, 0.3].map((x) => ball('#d9a441', 0.024, [x, -0.03, 0]))], 0, [4.5, 0.32, 4.16]],
  'bell-string-3': [[{ g: 'c', c: '#e9dcb8', s: [0.004, 2.1, 0.004], p: [0, 0, 0], r: [0, 0, 90] }, ...[-0.8, -0.4, 0, 0.4, 0.8].map((x, i) => i % 2 ? { g: 's', c: '#c8ccd0', s: [0.018, 0.045, 0.01], p: [x, -0.05, 0] } : ball('#d9a441', 0.026, [x, -0.03, 0]))], 0],
  'mia-monitor': [[{ g: 'b', c: '#e9e2d0', s: [0.1, 0.15, 0.07], p: [0, 0.075, 0], round: 0.03 }, { g: 'c', c: '#1a1412', s: [0.03, 0.02, 0.03], p: [0, 0.1, 0.035], r: [90, 0, 0] }, ball('#ff4a3a', 0.008, [0.03, 0.045, 0.036], { glow: 1 }), cyl('#c9c2b0', 0.006, 0.1, [0.035, 0.19, 0])], 0],
  'toy-robot': [[box('#8f979c', [0.16, 0.18, 0.12], [0, 0.17, 0]), box('#a7afb3', [0.12, 0.1, 0.1], [0, 0.31, 0]), ball('#ffcf4a', 0.016, [-0.03, 0.32, 0.052], { glow: 0.7 }), ball('#ffcf4a', 0.016, [0.03, 0.32, 0.052], { glow: 0.7 }), box('#a51d28', [0.05, 0.08, 0.07], [-0.045, 0.04, 0]), box('#a51d28', [0.05, 0.08, 0.07], [0.045, 0.04, 0]), cyl('#a51d28', 0.018, 0.13, [-0.1, 0.18, 0]), cyl('#a51d28', 0.018, 0.13, [0.1, 0.18, 0]), box('#1a1412', [0.09, 0.05, 0.01], [0, 0.18, 0.062])], 20],
  'parents-phone': [[{ g: 'b', c: '#1b1d22', s: [0.075, 0.01, 0.15], p: [0, 0.005, 0], round: 0.004 }, box('#8fb6e0', [0.066, 0.002, 0.13], [0, 0.011, 0], { glow: 0.5 })], 25],
  'alarm-clock': [[{ g: 'c', c: '#a51d28', s: [0.06, 0.045, 0.06], p: [0, 0.075, 0], r: [90, 0, 0] }, { g: 'c', c: '#f3ead8', s: [0.05, 0.047, 0.05], p: [0, 0.075, 0], r: [90, 0, 0] }, ball('#d9a441', 0.022, [-0.035, 0.145, 0]), ball('#d9a441', 0.022, [0.035, 0.145, 0]), box('#1a1412', [0.005, 0.035, 0.05], [0, 0.09, 0])], 0],
};
const TAG = { size: { paper: [0.86, 0.42], bells: [0.62, 0.4], note: [0.42, 0.16] } };
/** Закрытый проём: подарочная бумага во всю арку, верёвка с бубенцами, записка. */
const STUFF = {
  paper: (w, h) => [box('#9c1c26', [w, h, 0.05], [0, h / 2, 0], { round: 0.008 }), ...Array.from({ length: 6 }, (_, i) => box('#b52b34', [w / 13, h, 0.004], [(i - 2.5) * w / 6, h / 2, 0.027], { ghost: true })), box('#d9a441', [0.16, h, 0.012], [0, h / 2, 0.032], { ghost: true }), box('#d9a441', [w, 0.16, 0.012], [0, h * 0.56, 0.032], { ghost: true }), ...[-1, 1].flatMap((s) => [{ g: 'o', c: '#e6b552', s: [0.2, 0.13, 0.045], p: [s * 0.2, h * 0.6, 0.07], r: [0, s * 18, s * 24], ghost: true }, { g: 'b', c: '#d9a441', s: [0.11, 0.42, 0.012], p: [s * 0.13, h * 0.44, 0.06], r: [0, 0, s * 18], round: 0.004, ghost: true }]), ball('#e6b552', 0.07, [0, h * 0.58, 0.08], { ghost: true }), ...[[-0.35, 0.82], [0.32, 0.2], [0.4, 0.72]].map(([x, y]) => box('#e9e2d0', [0.16, 0.05, 0.003], [x * w, y * h, 0.03], { r: [0, 0, x * 60], a: 0.55, ghost: true }))],
  bells: (w) => [box('#6b4128', [w - 0.02, DOOR_H + 0.36, 0.045], [0, (DOOR_H + 0.36) / 2, 0]), ...[0.35, 1.35].map((y) => box('#5a3521', [w - 0.34, 0.82, 0.055], [0, y + 0.41, 0])), ball('#d9a441', 0.034, [w / 2 - 0.12, 1, 0.055]), ...[0.85, 1.3].flatMap((y, k) => [{ g: 'c', c: '#c9b48f', s: [0.008, w + 0.16, 0.008], p: [0, y, 0.1], r: [0, 0, 90 + (k ? 9 : -7)], ghost: true }, ...[-0.45, -0.22, 0, 0.22, 0.45].map((x) => ball('#d9a441', 0.032, [x, y - 0.035 + x * (k ? -0.158 : 0.123) * -1, 0.11], { ghost: true }))])],
  note: () => [box('#f1e6cc', [0.02, 0.02, 0.004], [0, 0, 0])],
};
const SMALL = {      // вещи в руки: метка → детали
  parcel: () => [box('#c9a873', [0.34, 0.26, 0.3], [0, 0.13, 0]), box('#a51d28', [0.06, 0.265, 0.305], [0, 0.133, 0]), box('#a51d28', [0.345, 0.265, 0.055], [0, 0.133, 0]), { g: 'o', c: '#a51d28', s: [0.06, 0.05, 0.018], p: [0.055, 0.3, 0], r: [0, 0, 30], m: 1 }],
  cookie: () => [{ g: 'c', c: '#b9803f', s: [0.06, 0.022, 0.06], p: [0, 0.012, 0] }, ...[[0.02, 0.02], [-0.03, 0.01], [0, -0.035], [0.035, -0.02]].map(([x, z]) => ball('#3a2014', 0.009, [x, 0.024, z]))],
  milk: () => [{ g: 'c', c: '#fbf6ea', s: [0.036, 0.1, 0.036], p: [0, 0.056, 0] }, { g: 'u', c: '#dfeef2', s: [0.043, 0.14, 0.043], p: [0, 0.07, 0], a: 0.35 }], ornament: () => [ball('#b3202a', 0.05, [0, 0.05, 0]), cyl('#d9a441', 0.014, 0.02, [0, 0.105, 0])],
  candy: () => [{ g: 'p', c: '#f3ead8', s: [0.011, 0.17, 0.011], p: [0, 0.09, 0] }, ...[0.03, 0.07, 0.11, 0.15].map((y) => cyl('#b3202a', 0.0125, 0.018, [0, y, 0])), { g: 'p', c: '#b3202a', s: [0.011, 0.07, 0.011], p: [0.028, 0.18, 0], r: [0, 0, 70] }],
  cushion: () => [{ g: 'b', c: '#8a2b2f', s: [0.42, 0.16, 0.42], p: [0, 0.08, 0], round: 0.07 }], plate: () => [{ g: 'c', c: '#e7e2d4', s: [0.12, 0.02, 0.12], p: [0, 0.01, 0], top: 1.25 }], pan: () => [{ g: 'u', c: '#26262a', s: [0.14, 0.05, 0.14], p: [0, 0.03, 0] }, box('#26262a', [0.03, 0.02, 0.2], [0, 0.045, 0.23])],
  bell: () => [{ g: 'k', c: '#d9a441', s: [0.05, 0.08, 0.05], p: [0, 0.045, 0] }, ball('#8a6a35', 0.014, [0, 0.01, 0])], book: () => [box('#31543f', [0.17, 0.045, 0.24], [0, 0.023, 0])], log: () => [{ g: 'c', c: '#6b4a35', s: [0.06, 0.36, 0.06], p: [0, 0.06, 0], r: [0, 0, 90] }],
  blanket: () => [{ g: 'b', c: '#a5633a', s: [0.4, 0.12, 0.3], p: [0, 0.06, 0], round: 0.05 }], poker: () => [cyl('#2c2a2c', 0.011, 0.7, [0, 0.35, 0]), ball('#d9a441', 0.022, [0, 0.71, 0])], broom: () => [cyl('#8a6a35', 0.014, 1.1, [0, 0.72, 0]), box('#c9a45a', [0.26, 0.2, 0.06], [0, 0.1, 0])],
  banana: () => [{ g: 'p', c: '#e8c33c', s: [0.022, 0.18, 0.022], p: [0, 0.022, 0], r: [0, 0, 90] }], bucket: () => [{ g: 'u', c: '#8f979c', s: [0.13, 0.24, 0.13], p: [0, 0.12, 0], top: 1.2 }], toaster: () => [{ g: 'b', c: '#b9b4a8', s: [0.28, 0.19, 0.17], p: [0, 0.095, 0], round: 0.05 }],
  photo: () => [box('#8a6a35', [0.16, 0.2, 0.02], [0, 0.1, 0]), box('#cfc7b2', [0.12, 0.15, 0.022], [0, 0.1, 0])], candle: () => [cyl('#e9e2d0', 0.03, 0.14, [0, 0.07, 0])], paper: () => [box('#e9e2d0', [0.2, 0.012, 0.27], [0, 0.006, 0])], fruitcake: () => [{ g: 'c', c: '#6b3a22', s: [0.13, 0.11, 0.13], p: [0, 0.055, 0] }],
  wrench: () => [box('#8f979c', [0.035, 0.02, 0.22], [0, 0.01, 0]), { g: 'o', c: '#8f979c', s: [0.03, 0.03, 0.012], p: [0, 0.012, 0.13], r: [90, 0, 0] }], cookiejar: () => [{ g: 's', c: '#c9583f', s: [0.12, 0.13, 0.12], p: [0, 0.13, 0] }, cyl('#e9dcb8', 0.07, 0.04, [0, 0.27, 0])],
  marbles: () => [{ g: 'u', c: '#9fc4cf', s: [0.07, 0.15, 0.07], p: [0, 0.075, 0], a: 0.4 }], garland: () => [{ g: 'o', c: '#1f4a2e', s: [0.12, 0.12, 0.03], p: [0, 0.03, 0], r: [90, 0, 0] }], wreath: () => [{ g: 'o', c: '#1f4a2e', s: [0.19, 0.19, 0.05], p: [0, 0.22, 0] }, ball('#a51d28', 0.045, [0, 0.05, 0.04])],
  letter: () => [box('#e9e2d0', [0.012, 0.15, 0.2], [0, 0.075, 0])], umbrella: () => [cyl('#2f4a5c', 0.035, 0.75, [0, 0.4, 0])], coat: () => [{ g: 'b', c: '#4d5a4c', s: [0.4, 0.7, 0.16], p: [0, 0.35, 0], round: 0.07 }], boot: () => [box('#3b2b20', [0.11, 0.24, 0.12], [0, 0.14, -0.05]), box('#3b2b20', [0.11, 0.09, 0.26], [0, 0.045, 0.02])],
};
const small = (g) => { for (const t of g.tags) if (SMALL[t]) return SMALL[t](); return [box('#8a7a62', [0.12, 0.1, 0.12], [0, 0.05, 0])]; };

/** Доставить то, чего в доме нет. Стены непостроенных комнат — невидимые, их двери закрыты. → { doors: { id: предмет } } — двери, из которых выходят люди. */
export function dress(world, W, addProp, { ru = true } = {}) {
  const have = (id) => !!W.prop(id), wall = (x0, y0, z0, x1, y1, z1) => W.solid({ tag: 'wall', at: [0, 0, 0] }, { t: 'box', c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], h: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2] }), doors = {};
  // площадка второго этажа: оболочек стен в доме ещё нет
  wall(10.94, 3.2, 4, 11.1, 6.2, 12); wall(7, 3.2, 11.98, 11, 6.2, 12.2);
  // чулан для швабр
  if (HERE.has('closet')) for (const [at, size] of [[[12, 0, 4.5], [0.06, 2.6, 1.06]], [[11.53, 0, 3.98], [0.94, 2.6, 0.04]], [[11.53, 0, 5.02], [0.94, 2.6, 0.04]], [[11.53, 2.58, 4.5], [0.94, 0.05, 1.06]]]) world.box({ at, size, color: '#6b5a45', round: 0.001, mat: 'wood', tag: 'wall' });
  if (HERE.has('closet')) { world.box({ at: [11.5, -0.02, 4.5], size: [1, 0.03, 1], color: '#5b3521', tag: 'floor' }); world.box({ at: [11.86, 0.86, 4.5], size: [0.2, 0.03, 0.9], color: '#8a6a35' }); world.box({ at: [11.86, 1.36, 4.5], size: [0.2, 0.03, 0.9], color: '#8a6a35' }); }
  // мебель, которой в доме нет
  const alive = Object.fromEntries(Object.entries(FURN_LIVE).map(([k, v]) => [v, k]));
  for (const [id, zone, x, z, w, d, h] of FURN) if (HERE.has(zone) && LOOK[id] && !have(id)) {
    const at = [x, ZONES[zone].y, z], parts = LOOK[id](w, d, h), live = alive[id];
    if (live) { if (!have(live)) addProp({ id: live, tag: 'live', at, yaw: TURN[id] ?? 0, parts, fixed: true, mat: 'wood', use: { press: true }, shape: 'hull', data: { live: true, heavy: true } }); } else world.model({ at, yaw: TURN[id] ?? 0, parts, tag: id, solid: parts.every((d) => d.g === 'b') ? 'parts' : 'box' });
  }
  // двери в комнаты, которых ещё нет. Из тех, где кто-то спит, выходят люди: дверь открывается, за ней — тёплый свет
  for (const p of PORTALS) if (p.door && !['iron door', 'gate'].includes(p.kind) && HERE.has(p.a) !== HERE.has(p.b) && !W.prop(p.id) && !SHUT[p.id]) {
    const zone = HERE.has(p.a) ? p.a : p.b, q = ZONES[zone], [x, z] = zone === p.a ? p.p : p.q, n = Math.abs(z - q.z0) < 0.02 ? [0, 1] : Math.abs(z - q.z1) < 0.02 ? [0, -1] : Math.abs(x - q.x0) < 0.02 ? [1, 0] : [-1, 0], yaw = Math.atan2(n[0], n[1]) * 57.29578, off = 0.07, at = [x + n[0] * off, q.y, z + n[1] * off], w = p.w, sleeper = ['mia', 'jake', 'parents'].includes(zone === p.a ? p.b : p.a);
    const trim = [box('#e4dccb', [0.09, DOOR_H + 0.06, 0.05], [-w / 2 - 0.03, (DOOR_H + 0.06) / 2, 0]), box('#e4dccb', [0.09, DOOR_H + 0.06, 0.05], [w / 2 + 0.03, (DOOR_H + 0.06) / 2, 0]), box('#e4dccb', [w + 0.15, 0.1, 0.05], [0, DOOR_H + 0.08, 0])], leaf = [box('#6b4128', [w - 0.03, DOOR_H - 0.02, 0.035], [w / 2 - 0.015, DOOR_H / 2, 0]), ...[0.3, 1.1].map((y) => box('#5a3521', [w - 0.28, 0.66, 0.045], [w / 2 - 0.015, y + 0.33, 0])), ball('#d9a441', 0.032, [w - 0.1, 1, 0.045])];
    world.model({ at, yaw, parts: [...trim, ...(sleeper ? [box('#ffc47a', [w - 0.02, DOOR_H, 0.01], [0, DOOR_H / 2, -0.02], { glow: 0.32 })] : leaf.map((d) => ({ ...d, p: [d.p[0] - w / 2 + 0.015, d.p[1], d.p[2] + 0.01] })))], solid: sleeper ? false : 'box', tag: 'frame' });
    if (sleeper) { const c = Math.cos(yaw / 57.29578), s = Math.sin(yaw / 57.29578); doors[p.id] = addProp({ id: 'door:' + p.id, tag: 'door', at: [at[0] - c * (w / 2 - 0.015) + n[0] * 0.012, q.y, at[2] + s * (w / 2 - 0.015) + n[1] * 0.012], yaw, parts: leaf, fixed: true, grab: false, mat: 'wood', use: { toggle: true, turn: [0, 82, 0], sec: 0.5, off: () => true }, data: { shut: true } }); }
  }
  // закрыто до обновления: видно, что нарочно
  for (const [id, X] of Object.entries(SHUT)) {
    const p = PORTALS.find((q) => q.id === id), zone = HERE.has(p.a) ? p.a : p.b, q = ZONES[zone]; if (HERE.has(p.a) && HERE.has(p.b)) continue; const [x, z] = zone === p.a ? p.p : p.q, n = Math.abs(z - q.z0) < 0.02 ? [0, 1] : Math.abs(z - q.z1) < 0.02 ? [0, -1] : Math.abs(x - q.x0) < 0.02 ? [1, 0] : [-1, 0], yaw = Math.atan2(n[0], n[1]) * 57.29578, note = X.look === 'note', off = note ? 0.13 : 0.03, at = [x + n[0] * off, note ? 1.45 : 0, z + n[1] * off];
    addProp({ id: 'shut:' + id, tag: 'shut', at, yaw, parts: STUFF[X.look](p.w, 2.5), fixed: true, grab: false, mat: X.look === 'paper' ? 'paper' : 'wood', use: { press: true }, shape: 'box', data: { shut: id } });
    const s = TAG.size[X.look], y = { paper: 1.78, bells: 1.62, note: 1.38 }[X.look], k = { paper: 0.13, bells: 0.13, note: 0.012 }[X.look]; world.label({ text: X.text[ru ? 1 : 0], at: [at[0] + n[0] * k, y, at[2] + n[1] * k], yaw, size: s, color: '#3a1a16', bg: '#f1e6cc' });
  }
  // живые вещи и вещи в руки
  for (const g of LIVE) if (HERE.has(g.zone) && !have(g.id) && !FURN_LIVE[g.id] && GEAR[g.id]) { const [parts, yaw, at] = GEAR[g.id]; addProp({ id: g.id, tag: 'live', at: at ? [at[0], ZONES[g.zone].y + at[1], at[2]] : [g.x, ZONES[g.zone].y + g.y, g.z], yaw, fixed: true, mat: 'plastic', use: { press: true }, parts, data: { live: true } }); }
  const MOVE = { 'gb-roof': [4.6, 0.9, 3.55], fruitcake: [5.45, 0.9, 3.6], 'garland-rail': [3, 1.03, 5.15] };
  for (const g of GRAB) if (HERE.has(g.zone) && !have(g.id)) { const [x, y, z] = MOVE[g.id] ?? [g.x, g.y, g.z]; addProp({ id: g.id, tag: g.tags[0], at: [x, ZONES[g.zone].y + y, z], parts: small(g), mat: mats(g.mat), mass: g.mass, grab: g.tags.some((t) => TWO.has(t)) ? 'two' : 'one', breakable: ['glass', 'china'].includes(g.mat), data: { food: g.food } }); }
  // седьмая ступенька и цели «положить сюда»
  world.zone({ id: 'stair-13', tag: 'creak', at: [7.86, 1.7, 9.12], size: [1.7, 0.7, 0.24] });
  for (const [id, [zone, x, y, z, r]] of Object.entries(TARGETS)) if (HERE.has(zone)) { const s = id.startsWith('stocking') ? W.spots.get(id)?.at : null; if (s) TARGETS[id].splice(1, 3, s[0] + 0.02, s[1] - 0.2, s[2]); world.zone(s ? { id, tag: 'target', at: [s[0] + 0.02, s[1] - 0.42, s[2]], size: [0.36, 0.5, 0.36], target: { lob: 0.3 } } : { id, tag: 'target', at: [x, ZONES[zone].y + y - 0.12, z], size: [r * 2, 0.75, r * 2], target: { lob: 0.5 } }); }
  return { doors };
}
