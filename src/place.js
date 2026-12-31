/* I Am Santa Claus — место: зоны, проходы, мебель, цели, укрытия и чистая геометрия. Ни DOM, ни three.js.
   Оси: x — восток, z — юг (улица на юге), y — вверх; метры. Дом 16 × 12 м, его северо-западный угол — (0, 0).
   Полы: подвал −3, первый 0, второй 3,2, чердак 6,4. Крыша двускатная: снег 9,0 на коньке (z = 6), 7,4 у свесов; гараж 3,4–3,8. Северный полюс лежит в тех же осях, но далеко: x от 90.
   Отсюда же рисуется план (`node sim.mjs plan`) и собираются таблицы docs/PLACE.md (`node tools/place-doc.mjs`). */

const { hypot, max, min } = Math;

/* ───────── Зоны ─────────
   [id, место, y, высота, x0, z0, x1, z1, пол, вера, стиль, en, ru]
   вера — насколько там уместен Санта-украшение (0 нелепо … 1 «ну конечно»), если не попал ни в одну позу из SPOTS;
   стиль — насколько смешно там стоять (множитель бубенцов). */
const Z = [
  ['living',   'house', 0, 6.2, 0, 4, 7, 12, 'wood', 0.55, 1, 'Living room', 'Гостиная'],
  ['foyer',    'house', 0, 3, 7, 4, 11, 12, 'wood', 0.5, 1, 'Front hall', 'Прихожая'],
  ['closet',   'house', 0, 2.6, 11, 4, 12, 5, 'wood', 0.2, 2, 'Broom closet', 'Чулан для швабр'],
  ['dining',   'house', 0, 3, 0, 0, 6, 4, 'wood', 0.4, 2, 'Dining room', 'Столовая'],
  ['kitchen',  'house', 0, 3, 6, 0, 12, 4, 'tile', 0.25, 2, 'Kitchen', 'Кухня'],
  ['pantry',   'house', 0, 2.8, 12, 0, 16, 1.8, 'tile', 0.2, 2, 'Pantry', 'Кладовая'],
  ['mudroom',  'house', 0, 2.8, 12, 1.8, 16, 5, 'tile', 0.35, 1, 'Mudroom', 'Прачечная с чёрным ходом'],
  ['walt',     'house', 0, 3, 11, 5, 16, 12, 'carpet', 0.3, 2, "Walt's room", 'Комната Уолта'],
  ['garage',   'house', 0, 3.2, 16, 4, 23, 12, 'concrete', 0.4, 2, 'Garage', 'Гараж'],
  ['balcony',  'house', 3.2, 2.8, 0, 4, 7, 5.2, 'wood', 0.4, 1, 'Balcony', 'Балкон над гостиной'],
  ['landing',  'house', 3.2, 2.8, 7, 4, 11, 12, 'wood', 0.35, 1, 'Upstairs landing', 'Верхняя площадка'],
  ['mia',      'house', 3.2, 2.8, 0, 0, 5.5, 4, 'carpet', 0.15, 3, "Mia's room", 'Комната Мии'],
  ['bath',     'house', 3.2, 2.8, 5.5, 0, 9, 4, 'tile', 0, 3, 'Bathroom', 'Ванная'],
  ['linen',    'house', 3.2, 2.8, 9, 0, 11, 4, 'wood', 0.1, 2, 'Linen closet', 'Бельевая'],
  ['jake',     'house', 3.2, 2.8, 11, 0, 16, 5, 'carpet', 0.1, 3, "Jake's room", 'Комната Джейка'],
  ['parents',  'house', 3.2, 2.8, 11, 5, 16, 12, 'carpet', 0, 3, "Parents' bedroom", 'Спальня родителей'],
  ['attic',    'house', 6.4, 2.4, 2, 3, 14, 9, 'wood', 0.6, 2, 'Attic', 'Чердак'],
  ['boiler',   'house', -3, 2.7, 0, 0, 5, 3.5, 'concrete', 0.1, 2, 'Boiler room', 'Котельная'],
  ['workshop', 'house', -3, 2.7, 0, 3.5, 5, 8, 'concrete', 0.25, 2, 'Workshop', 'Мастерская'],
  ['radio',    'house', -3, 2.7, 0, 8, 5, 12, 'carpet', 0.3, 3, 'Radio room', 'Радиорубка'],
  ['gym',      'house', -3, 2.7, 5, 5, 12, 12, 'concrete', 0.1, 2, 'Basement gym', 'Спортзал в подвале'],
  ['cellar',   'house', -3, 2.7, 5, 0, 12, 5, 'concrete', 0.2, 2, 'Cellar', 'Погреб'],
  ['roof',     'house', 8, 4, -0.5, -0.5, 16.5, 12.5, 'snow', 0.6, 2, 'Roof', 'Крыша'],
  ['groof',    'house', 3.5, 4, 16, 4, 23.5, 12.5, 'snow', 0.6, 2, 'Garage roof', 'Крыша гаража'],
  ['front',    'house', 0, 9, -12, 12, 25, 22, 'snow', 0.7, 1, 'Front yard', 'Двор перед домом'],
  ['side',     'house', 0, 9, -12, 0, 0, 12, 'snow', 0.5, 1, 'Sledding hill', 'Горка сбоку от дома'],
  ['back',     'house', 0, 9, -12, -16, 25, 0, 'snow', 0.5, 1, 'Back yard', 'Задний двор'],
  ['pond',     'house', 0, 9, -11, -14, -3, -7, 'ice', 0.3, 2, 'Frozen pond', 'Замёрзший пруд'],
  ['patio',    'house', 0, 9, 16, 0, 25, 4, 'snow', 0.5, 1, 'Patio', 'Патио с батутом'],
  ['east',     'house', 0, 9, 23, 4, 27, 22, 'snow', 0.4, 1, 'Fence path', 'Тропинка у забора'],
  ['treehouse', 'house', 3.4, 2.4, 16.4, -12.6, 19.6, -9.4, 'wood', 0.15, 3, "Mia's HQ", 'Штаб Мии на дереве'],
  ['street',   'house', 0, 9, -12, 22, 43, 28, 'snow', 0.4, 2, 'Evergreen Lane', 'Улица'],
  ['doug',     'house', 0, 9, 27, 9, 43, 22, 'snow', 0.7, 2, "Doug's lawn", 'Лужайка Дага'],

  ['plaza',    'pole', 0, 12, 100, 20, 130, 36, 'snow', 1, 1, 'North Pole plaza', 'Площадь на полюсе'],
  ['factory',  'pole', 0, 7, 104, 4, 128, 20, 'wood', 1, 1, 'Toy factory', 'Игрушечный цех'],
  ['mail',     'pole', 0, 6, 128, 8, 140, 20, 'wood', 1, 1, 'Mail room', 'Почта'],
  ['stable',   'pole', 0, 5, 90, 6, 104, 20, 'wood', 1, 1, 'Stable', 'Конюшня'],
  ['hangar',   'pole', 0, 7, 130, 20, 146, 34, 'concrete', 1, 1, 'Sleigh hangar', 'Ангар саней'],
  ['mrs',      'pole', 0, 3.4, 104, -4, 114, 4, 'tile', 1, 1, "Mrs. Claus's kitchen", 'Кухня миссис Клаус'],
  ['dorm',     'pole', 0, 2.2, 114, -4, 124, 4, 'wood', 1, 1, 'Elf dorm', 'Спальня эльфов'],
  ['office',   'pole', 0, 3.4, 124, -4, 132, 4, 'carpet', 1, 1, "Santa's office", 'Кабинет Санты'],
  ['tower',    'pole', 8, 4, 108, 8, 113, 13, 'wood', 1, 1, 'Aurora tower', 'Башня сияния'],
];
export const ZONES = Object.fromEntries(Z.map(([id, loc, y, h, x0, z0, x1, z1, mat, fit, style, en, ru]) =>
  [id, { id, loc, y, h, x0, z0, x1, z1, mat, fit, style, name: [en, ru], out: mat === 'snow' || mat === 'ice', area: (x1 - x0) * (z1 - z0) }]));

/* ───────── Проходы ─────────
   [id, из, в, [x, z] на полу «из», [x, z] на полу «в», ширина, что ещё]
   max — самый большой живот, который пролезает (0 стройный, 1 круглый, 2 любой); squeeze — на размер больше протискивается с шумом;
   need — самый маленький живот, которому проход по силам; one — только «из» → «в»; sec — секунд на проход вместо шага;
   door — дверь глушит звук; lock — ключ; kind — чем это выглядит; npc: false — людям туда нельзя. */
const D = (id, a, b, p, q, w, o = {}) => ({ id, a, b, p, q, w, max: 2, need: 0, ...o });
export const PORTALS = [
  D('arch-hall', 'living', 'foyer', [7, 5.5], [7, 5.5], 2.8, { kind: 'arch' }),
  D('arch-dining', 'living', 'dining', [3, 4], [3, 4], 2.4, { kind: 'arch' }),
  D('dining-kitchen', 'dining', 'kitchen', [6, 2], [6, 2], 1.3, { kind: 'arch' }),
  D('kitchen-hall', 'kitchen', 'foyer', [10, 4], [10, 4], 1.2, { kind: 'arch' }),
  D('kitchen-mud', 'kitchen', 'mudroom', [12, 3], [12, 3], 1, { door: true }),
  D('kitchen-pantry', 'kitchen', 'pantry', [12, 0.9], [12, 0.9], 0.8, { door: true, max: 1, squeeze: true }),
  D('closet-door', 'foyer', 'closet', [11, 4.5], [11, 4.5], 0.8, { door: true, max: 1, squeeze: true }),
  D('walt-door', 'foyer', 'walt', [11, 11.2], [11, 11.2], 1, { door: true }),
  D('garage-door', 'mudroom', 'garage', [16, 4.5], [16, 4.5], 1, { door: true }),
  D('front-door', 'foyer', 'front', [9.6, 12], [9.6, 12], 1.2, { door: true }),
  D('back-door', 'kitchen', 'back', [8, 0], [8, 0], 1, { door: true, lock: 'ring', kind: 'door' }),
  D('pet-flap', 'kitchen', 'back', [7.4, 0], [7.4, 0], 0.5, { max: 0, kind: 'flap', npc: false }),
  D('garage-back', 'garage', 'patio', [20, 4], [20, 4], 1, { door: true }),
  D('garage-front', 'garage', 'front', [19.5, 12], [19.5, 12], 4.8, { door: true, lock: 'opener', kind: 'gate' }),
  D('stairs', 'foyer', 'landing', [7.9, 6.9], [7.9, 11], 1.4, { len: 5.6, kind: 'stairs' }),
  D('banister', 'landing', 'foyer', [8.8, 10.6], [8.8, 6.8], 0.3, { one: true, sec: 1.6, kind: 'slide', npc: false }),
  D('cellar-stairs', 'foyer', 'gym', [7.9, 11.2], [7.9, 6.7], 1.1, { len: 5.6, door: true, kind: 'stairs' }),
  D('balcony-end', 'balcony', 'landing', [7, 4.6], [7, 4.6], 1.2, { kind: 'arch' }),
  D('tree-jump', 'balcony', 'living', [5.6, 5.2], [5.6, 5.9], 0.6, { one: true, sec: 2.2, kind: 'jump into the tree', npc: false }),
  D('mia-door', 'balcony', 'mia', [4.5, 4], [4.5, 4], 0.9, { door: true, max: 1, squeeze: true }),
  D('bath-door', 'landing', 'bath', [8, 4], [8, 4], 0.9, { door: true, max: 1, squeeze: true }),
  D('linen-door', 'landing', 'linen', [10, 4], [10, 4], 0.9, { door: true, max: 1, squeeze: true }),
  D('jake-door', 'landing', 'jake', [11, 4.5], [11, 4.5], 1, { door: true }),
  D('parents-door', 'landing', 'parents', [11, 11.2], [11, 11.2], 1, { door: true }),
  D('attic-ladder', 'landing', 'attic', [9.8, 6], [9.8, 6], 0.9, { len: 4.2, kind: 'ladder' }),
  D('vent', 'bath', 'attic', [6, 0.6], [6, 3.2], 0.5, { max: 0, sec: 6, kind: 'vent', npc: false }),
  D('dormer', 'attic', 'roof', [8, 8.9], [8, 9.4], 0.9, { sec: 1.5, kind: 'window', npc: false }),
  D('chimney-down', 'roof', 'living', [0.6, 8], [0.7, 8], 0.8, { one: true, sec: 3, kind: 'chimney', npc: false }),
  D('chimney-up', 'living', 'roof', [0.7, 8], [0.6, 8], 0.8, { one: true, sec: 4, max: 1, need: 1, kind: 'chimney', npc: false }),
  D('window-ledge', 'parents', 'groof', [16, 8], [16.4, 8], 0.9, { sec: 1.5, kind: 'window', npc: false }),
  D('roof-ladder', 'groof', 'roof', [16.4, 6], [16, 6], 0.6, { sec: 4, kind: 'ladder', npc: false }),
  D('trellis', 'groof', 'east', [23.4, 9], [23.7, 9], 0.8, { sec: 3.5, kind: 'ladder', npc: false }),
  D('trampoline', 'patio', 'groof', [21, 2], [21, 4.8], 1.6, { one: true, sec: 2, max: 1, need: 1, kind: 'trampoline', npc: false }),
  D('snowdrift', 'groof', 'patio', [18, 4.2], [18, 3], 2, { one: true, sec: 1.2, kind: 'jump into a snowdrift', npc: false }),
  D('dumbwaiter', 'cellar', 'linen', [10.6, 0.5], [10.6, 0.5], 0.5, { max: 0, sec: 6, kind: 'dumbwaiter', npc: false }),
  D('dumbwaiter-mid', 'kitchen', 'linen', [10.6, 0.5], [10.6, 0.5], 0.5, { max: 0, sec: 4, kind: 'dumbwaiter', npc: false }),
  D('laundry-chute', 'linen', 'cellar', [9.4, 0.5], [9.4, 0.7], 0.7, { one: true, sec: 2.5, max: 1, kind: 'slide', npc: false }),
  D('cellar-gym', 'cellar', 'gym', [8, 5], [8, 5], 1.4, { kind: 'arch' }),
  D('gym-workshop', 'gym', 'workshop', [5, 6], [5, 6], 1, { door: true }),
  D('workshop-boiler', 'workshop', 'boiler', [2, 3.5], [2, 3.5], 1, { door: true }),
  D('iron-door', 'living', 'radio', [0.5, 10.6], [0.9, 10.6], 0.7, { sec: 3, lock: 'iron', max: 1, squeeze: true, kind: 'iron door', door: true }),
  D('cabinet', 'workshop', 'radio', [2.5, 8], [2.5, 8], 1, { lock: 'cabinet', kind: 'behind a cabinet', npc: false }),
  D('front-side', 'front', 'side', [-6, 12], [-6, 12], 8, { kind: 'open' }),
  D('side-back', 'side', 'back', [-6, 0], [-6, 0], 8, { kind: 'open' }),
  D('back-pond', 'back', 'pond', [-3, -9], [-3, -9], 6, { kind: 'open' }),
  D('back-patio', 'back', 'patio', [20, 0], [20, 0], 8, { kind: 'open' }),
  D('patio-east', 'patio', 'east', [24, 4], [24, 4], 1.6, { kind: 'gate' }),
  D('east-front', 'east', 'front', [25, 17], [25, 17], 8, { kind: 'open' }),
  D('oak-ladder', 'back', 'treehouse', [18, -9], [18, -9.8], 0.8, { sec: 4, lock: 'code', kind: 'ladder' }),
  D('zip', 'treehouse', 'back', [16.8, -11], [2, -5], 0.6, { one: true, sec: 3, kind: 'zip line', npc: false }),
  D('front-street', 'front', 'street', [9.6, 22], [9.6, 22], 6, { kind: 'open' }),
  D('street-doug', 'street', 'doug', [35, 22], [35, 22], 6, { kind: 'open' }),
  D('hedge', 'east', 'doug', [27, 14], [27, 14], 0.5, { max: 0, kind: 'hole in the hedge', npc: false }),

  D('freezer', 'garage', 'plaza', [17.2, 11.2], [102, 34], 1, { sec: 5, lock: 'pole', kind: 'chest freezer', npc: false }),
  D('factory-gate', 'plaza', 'factory', [116, 20], [116, 20], 4, { kind: 'gate' }),
  D('hangar-gate', 'plaza', 'hangar', [130, 28], [130, 28], 6, { kind: 'gate' }),
  D('stable-gate', 'plaza', 'stable', [102, 20], [102, 20], 2.4, { kind: 'gate' }),
  D('stable-factory', 'stable', 'factory', [104, 12], [104, 12], 1.6, { door: true }),
  D('factory-mail', 'factory', 'mail', [128, 14], [128, 14], 2.4, { kind: 'arch' }),
  D('mail-hangar', 'mail', 'hangar', [135, 20], [135, 20], 1.6, { door: true }),
  D('factory-mrs', 'factory', 'mrs', [110, 4], [110, 4], 1.4, { door: true }),
  D('factory-dorm', 'factory', 'dorm', [118, 4], [118, 4], 1.2, { door: true }),
  D('factory-office', 'factory', 'office', [126, 4], [126, 4], 1.4, { door: true }),
  D('tube', 'factory', 'tower', [110, 8], [110, 9], 0.6, { max: 0, sec: 4, kind: 'pneumatic tube' }),
  D('tower-pole', 'tower', 'factory', [112, 12], [112, 12], 0.8, { one: true, sec: 2, kind: 'fire pole' }),
];
export const portal = (id) => PORTALS.find((p) => p.id === id);
/** Зоны, из которых друг друга видно насквозь. */
const SEE = [['living', 'foyer'], ['living', 'balcony'], ['living', 'dining'], ['foyer', 'landing'], ['front', 'street'], ['back', 'patio'], ['back', 'pond'], ['front', 'east'], ['side', 'front'], ['side', 'back'], ['gym', 'cellar'], ['plaza', 'factory']];
const sees = new Set(SEE.flatMap(([a, b]) => [a + '>' + b, b + '>' + a]));
export const canSee = (za, zb) => za === zb || sees.has(za + '>' + zb);

/* ───────── Укрытия: здесь тебя не найдут, но и платить никто не станет ───────── [зона, x, z, радиус, что] */
export const HIDES = [
  ['closet', 11.5, 4.5, 0.8, 'чулан для швабр'], ['dining', 3, 2, 1.2, 'под скатертью'], ['living', 6.4, 11.4, 0.7, 'за шторой'], ['parents', 12, 11.6, 0.6, 'в шкафу'],
  ['jake', 13.6, 0.8, 0.8, 'под кроватью, в компании носков'], ['bath', 5.9, 3.5, 0.5, 'в корзине для белья, крышка на голове'], ['attic', 3, 8, 1.2, 'за коробками'], ['garage', 19.6, 8, 0.9, 'в машине, пригнувшись'],
  ['cellar', 11.4, 1.2, 0.9, 'за бочками'], ['back', 12, -12, 1.4, 'в снежной крепости'], ['front', -9, 14, 1.2, 'за туей'],
];

/* ───────── Куда кладут: цели события place ───────── id → [зона, x, y от пола, z, радиус] */
export const TARGETS = {
  'under-tree': ['living', 5.6, 0.1, 6.8, 1.4], 'stocking-1': ['living', 0.5, 1.4, 7, 0.2], 'stocking-2': ['living', 0.5, 1.4, 7.5, 0.2], 'stocking-3': ['living', 0.5, 1.4, 8, 0.2],
  'stocking-4': ['living', 0.5, 1.4, 8.5, 0.2], 'stocking-5': ['living', 0.5, 1.1, 9, 0.2], 'oven': ['kitchen', 8.9, 0.5, 0.4, 0.5], 'gingerbread': ['dining', 5, 0.9, 3.2, 0.5],
  'nightstand-walt': ['walt', 15.5, 0.7, 11.4, 0.4], 'pillow-mia': ['mia', 1.6, 0.7, 0.9, 0.6], 'desk-mia': ['mia', 4.6, 0.8, 0.6, 0.5], 'desk-jake': ['jake', 12.2, 0.8, 0.6, 0.6],
  'bed-jake': ['jake', 14.6, 0.6, 1, 0.8], 'lap-greg': ['living', 3, 0.7, 10.9, 0.6], 'toolbox': ['living', 3.9, 0.3, 9.7, 0.5], 'vanity': ['parents', 11.6, 0.8, 7.4, 0.5],
  'mudroom-hook': ['mudroom', 15.2, 1.5, 2.2, 0.4], 'radio-desk': ['radio', 2.5, 0.8, 11.4, 0.6], 'dog-bed': ['foyer', 9.8, 0.1, 6.2, 0.6], 'dog-house': ['back', 5, 0.2, -3.4, 0.7],
  'doug-porch': ['doug', 36, 0.3, 10, 1], 'doug-mailbox': ['doug', 33, 1.1, 21, 0.4], 'pip-desk': ['office', 130.6, 0.8, -2.6, 0.6], 'pip-bunk': ['dorm', 122.8, 1.2, -3, 0.6],
  'cocoa-1': ['factory', 108, 0.9, 9, 0.5], 'cocoa-2': ['factory', 115, 0.9, 9, 0.5], 'cocoa-3': ['mail', 134, 0.9, 10, 0.5], 'cocoa-4': ['hangar', 141, 0.9, 30, 0.5],
};

/* ───────── Мебель и крупные декорации ─────────
   [id, зона, x, z, ширина по x, глубина по z, высота, источник, ru]; T — модель (GPT → Tripo), B — строится в Blender, R — повтор уже готовой. */
export const FURN = [
  ['tree', 'living', 6, 6.9, 1.9, 1.9, 4.6, 'T', 'Ёлка до балкона'], ['fireplace', 'living', 0.35, 8, 0.7, 2.2, 1.5, 'B', 'Кирпичный камин с чулками'], ['armchair', 'living', 3, 10.9, 1, 1, 1.1, 'T', 'Кожаное кресло Грега'],
  ['couch', 'living', 2.9, 6, 2.2, 0.9, 0.9, 'T', 'Диван'], ['coffee-table', 'living', 2.6, 7.6, 1.2, 0.7, 0.45, 'T', 'Журнальный стол'], ['tv-stand', 'living', 0.35, 5, 0.5, 1.4, 1.3, 'T', 'Телевизор на тумбе'],
  ['bookcase', 'living', 6.4, 11.75, 1.2, 0.4, 2.3, 'B', 'Книжный шкаф'], ['window-living', 'living', 3.4, 11.95, 2.6, 0.1, 2.2, 'B', 'Большое окно на улицу'], ['side-table', 'living', 1.6, 10.8, 0.5, 0.5, 0.6, 'T', 'Столик с лампой'],
  ['rug', 'living', 3.4, 8.2, 3.6, 2.6, 0.02, 'B', 'Персидский ковёр'], ['dropcloth', 'living', 3.9, 9.8, 1.9, 1.2, 0.02, 'B', 'Подстилка с деталями велосипеда'], ['log-basket', 'living', 0.5, 9.6, 0.5, 0.5, 0.5, 'T', 'Корзина с поленьями'],
  ['staircase', 'foyer', 7.9, 8.8, 1.4, 3.6, 3.2, 'B', 'Лестница с гирляндой'], ['coat-rack', 'foyer', 8.7, 11.7, 0.5, 0.5, 1.8, 'T', 'Вешалка'], ['console', 'foyer', 10.7, 8.4, 0.4, 1.4, 0.8, 'T', 'Столик с ключами'],
  ['clock-tall', 'foyer', 10.7, 6.4, 0.5, 0.6, 2.2, 'T', 'Напольные часы'], ['dog-bed', 'foyer', 9.8, 6.2, 0.9, 0.7, 0.2, 'T', 'Лежанка Бисквита'], ['shoe-rack', 'foyer', 10.7, 10, 0.4, 0.9, 0.5, 'B', 'Обувная полка'],
  ['closet-shelf', 'closet', 11.8, 4.5, 0.3, 0.9, 1.8, 'B', 'Полка со швабрами'],
  ['dining-table', 'dining', 3, 2, 3, 1.2, 0.78, 'B', 'Стол на девятерых'], ['chairs-dining', 'dining', 3, 3, 2.6, 0.5, 1, 'R', 'Стулья, шесть штук'], ['sideboard', 'dining', 5, 3.65, 1.4, 0.5, 0.9, 'T', 'Буфет с пряничным домом'], ['china-cabinet', 'dining', 0.3, 2, 0.5, 1.4, 2, 'B', 'Горка с посудой'], ['piano', 'dining', 1.6, 0.4, 1.5, 0.6, 1.2, 'T', 'Пианино'],
  ['island', 'kitchen', 9, 2.1, 2, 0.9, 0.95, 'B', 'Кухонный остров'], ['fridge', 'kitchen', 6.5, 0.45, 0.9, 0.8, 1.9, 'T', 'Холодильник с рисунками'], ['stove', 'kitchen', 8.9, 0.35, 0.8, 0.65, 0.95, 'T', 'Плита с духовкой'],
  ['counter', 'kitchen', 10.4, 0.35, 2, 0.65, 0.95, 'B', 'Столешница, мойка, подъёмник'], ['breakfast-nook', 'kitchen', 7, 3.5, 1.4, 0.7, 0.8, 'B', 'Уголок для завтрака'],
  ['pantry-shelves', 'pantry', 14.2, 0.25, 3.4, 0.4, 2.3, 'B', 'Стеллаж с припасами'], ['elf-door', 'pantry', 15.9, 1.4, 0.1, 0.35, 0.45, 'T', 'Дверца эльфа в плинтусе'],
  ['washer', 'mudroom', 13, 2.15, 0.7, 0.65, 0.95, 'T', 'Стиральная машина'], ['dryer', 'mudroom', 13.8, 2.15, 0.7, 0.65, 0.95, 'R', 'Сушилка'], ['mud-bench', 'mudroom', 15.2, 2.1, 1.4, 0.5, 1.8, 'B', 'Скамья с крючками'], ['dryer-line', 'mudroom', 13.6, 4.6, 2, 0.1, 1.9, 'B', 'Верёвка с бельём'],
  ['bed-walt', 'walt', 14.4, 10.8, 2, 1.4, 0.9, 'T', 'Кровать Уолта'], ['nightstand-walt', 'walt', 15.6, 11.5, 0.5, 0.5, 0.6, 'R', 'Тумбочка'], ['rocker', 'walt', 12.2, 6.4, 0.8, 0.9, 1.1, 'T', 'Кресло-качалка'], ['walt-shelf', 'walt', 15.75, 8, 0.4, 2.4, 2, 'B', 'Полка с фигурками'], ['record-player', 'walt', 13.8, 5.4, 1.2, 0.5, 0.9, 'T', 'Проигрыватель'],
  ['car', 'garage', 19.6, 8, 1.9, 4.4, 1.6, 'T', 'Семейный универсал'], ['freezer', 'garage', 17.1, 11.3, 1.4, 0.8, 0.95, 'T', 'Морозильный ларь'], ['garage-shelf', 'garage', 22.7, 7, 0.5, 4, 2.2, 'B', 'Стеллаж'], ['bench-garage', 'garage', 17, 6.6, 0.8, 1.8, 0.95, 'R', 'Верстак'], ['ladder-garage', 'garage', 22.6, 10.8, 0.4, 1.2, 2.6, 'T', 'Стремянка'],
  ['rail-balcony', 'balcony', 3.5, 5.15, 7, 0.1, 1, 'B', 'Перила с гирляндой'], ['balcony-table', 'balcony', 1, 4.4, 0.8, 0.4, 0.8, 'T', 'Столик с фотографиями'],
  ['landing-bench', 'landing', 10.5, 8.4, 0.5, 1.4, 0.5, 'T', 'Банкетка'], ['stairwell', 'landing', 7.9, 8.8, 1.4, 3.6, 1, 'B', 'Проём лестницы с перилами'], ['plant-landing', 'landing', 10.5, 10, 0.5, 0.5, 1.4, 'T', 'Фикус в мишуре'], ['nutcracker', 'landing', 9.3, 7.8, 0.4, 0.4, 1.2, 'T', 'Щелкунчик-подставка'], ['hall-table', 'landing', 9, 4.25, 0.7, 0.4, 0.8, 'B', 'Столик с семейными портретами в рогах'],
  ['bed-mia', 'mia', 1.4, 1, 1.2, 2, 0.8, 'T', 'Кровать-крепость Мии'], ['desk-mia', 'mia', 4.6, 0.4, 1.3, 0.6, 0.8, 'B', 'Стол сыщика'], ['evidence-wall', 'mia', 5.4, 1.9, 0.1, 1.8, 1.4, 'B', 'Стена улик с красной ниткой'], ['toy-chest', 'mia', 2.9, 0.4, 0.9, 0.5, 0.6, 'T', 'Сундук с игрушками'], ['plush-pile', 'mia', 0.7, 3.4, 1.1, 0.9, 0.9, 'T', 'Гора плюшевых'],
  ['tub', 'bath', 6.1, 0.9, 0.9, 1.7, 0.6, 'T', 'Ванна с занавеской'], ['sink-bath', 'bath', 7.6, 0.35, 1.2, 0.5, 0.9, 'B', 'Раковина с зеркалом'], ['toilet', 'bath', 8.7, 2.4, 0.5, 0.7, 0.8, 'T', 'Унитаз'], ['hamper', 'bath', 5.9, 3.5, 0.5, 0.5, 0.7, 'T', 'Корзина для белья'],
  ['linen-shelves', 'linen', 9.2, 2.2, 0.4, 2.8, 2.3, 'B', 'Полки с бельём'], ['ironing', 'linen', 10.6, 2.4, 0.4, 1.3, 0.9, 'T', 'Гладильная доска'],
  ['bed-jake', 'jake', 14.6, 1, 2.1, 1.2, 0.6, 'T', 'Кровать Джейка'], ['desk-jake', 'jake', 12.2, 0.4, 1.6, 0.7, 0.8, 'B', 'Стол с монитором'], ['chair-jake', 'jake', 12.2, 1.3, 0.7, 0.7, 1.2, 'T', 'Игровое кресло'], ['amp-corner', 'jake', 15.5, 3.6, 0.8, 1.6, 1.1, 'T', 'Угол с гитарой'], ['laundry-hill', 'jake', 13, 3.6, 1.2, 0.9, 0.5, 'T', 'Холм из одежды'],
  ['bed-parents', 'parents', 14.7, 9, 2.1, 2, 0.8, 'T', 'Кровать родителей'], ['vanity', 'parents', 11.5, 7.4, 0.5, 1.2, 1.4, 'T', 'Туалетный столик'], ['wardrobe', 'parents', 12.3, 11.7, 1.8, 0.6, 2.2, 'B', 'Шкаф'], ['treadmill-clothes', 'parents', 15.3, 5.8, 0.8, 1.2, 1.3, 'T', 'Стул, на котором живёт одежда'],
  ['boxes-years', 'attic', 5, 3.7, 4.6, 0.9, 1.2, 'R', 'Коробки по годам'], ['trunk-walt', 'attic', 12.6, 7.6, 1.1, 0.6, 0.7, 'T', 'Дедов сундук'], ['mannequin', 'attic', 12.9, 4.3, 0.5, 0.5, 1.7, 'T', 'Портновский манекен'], ['old-tree', 'attic', 3, 7.6, 1.2, 1.2, 1.6, 'R', 'Старая искусственная ёлка'], ['rocking-horse', 'attic', 7.6, 7, 0.9, 0.4, 0.9, 'T', 'Лошадка-качалка'], ['crib', 'attic', 10.4, 3.6, 1.2, 0.7, 1, 'T', 'Детская кроватка с мишурой'],
  ['boiler', 'boiler', 1.1, 1.1, 1.3, 1.3, 2, 'T', 'Котёл с лицом'], ['breaker', 'boiler', 4.9, 1.4, 0.15, 0.6, 0.9, 'B', 'Электрощит'], ['water-heater', 'boiler', 3.6, 0.6, 0.7, 0.7, 1.8, 'T', 'Бак'],
  ['workbench', 'workshop', 0.5, 5.6, 0.9, 2.4, 0.95, 'B', 'Верстак'], ['tool-cabinet', 'workshop', 2.5, 7.7, 1.2, 0.5, 2, 'T', 'Шкаф с инструментом'], ['bandsaw', 'workshop', 4.4, 4.2, 0.7, 0.7, 1.6, 'T', 'Лобзик'],
  ['radio-desk', 'radio', 2.5, 11.6, 2.4, 0.7, 1.4, 'T', 'Стол радиста'], ['sky-map', 'radio', 0.1, 9.4, 0.1, 1.8, 1.6, 'B', 'Карта неба с булавками'], ['cot', 'radio', 4.4, 9.2, 0.8, 1.9, 0.5, 'T', 'Раскладушка'],
  ['exercise-bike', 'gym', 6.4, 9.6, 0.6, 1.2, 1.2, 'T', 'Велотренажёр'], ['treadmill', 'gym', 10.8, 6.6, 0.8, 1.7, 1.3, 'T', 'Беговая дорожка'], ['weights', 'gym', 11.5, 10.4, 0.6, 1.8, 1, 'T', 'Стойка с гантелями'], ['mirror-gym', 'gym', 9.5, 11.9, 3, 0.1, 2, 'B', 'Зеркало'], ['punch-bag', 'gym', 6.1, 7.8, 0.5, 0.5, 1.5, 'T', 'Боксёрская груша в колпаке'], ['couch-old', 'gym', 5.6, 11.2, 0.9, 1.4, 0.8, 'R', 'Старый диван'],
  ['preserves', 'cellar', 7.4, 0.3, 2.8, 0.4, 2.1, 'B', 'Полки с соленьями'], ['barrels', 'cellar', 11.45, 1, 1.05, 1.4, 1, 'T', 'Бочки с яблоками'], ['pumpkins', 'cellar', 6, 1.1, 1.2, 1.2, 0.7, 'T', 'Тыквы с прошлого праздника'], ['furnace-pipe', 'cellar', 7.5, 3.6, 3, 0.4, 0.4, 'B', 'Трубы вдоль потолка'], ['crates', 'cellar', 11.4, 3.9, 0.9, 1.2, 1, 'B', 'Ящики «ХРУПКОЕ», внутри ящики'], ['laundry-cart', 'cellar', 9.4, 1.1, 0.8, 0.7, 0.8, 'T', 'Тележка под жёлобом'],
  ['chimney', 'roof', 0.6, 8, 1, 1.4, 2, 'B', 'Труба'], ['sleigh', 'roof', 6.4, 6, 3.4, 1.8, 1.6, 'T', 'Сани'], ['reindeer-team', 'roof', 11.4, 6, 4.4, 1.6, 1.7, 'T', 'Четвёрка оленей'], ['antenna', 'roof', 14.6, 3, 0.5, 0.5, 2.2, 'T', 'Антенна, которую жуёт олень'], ['dormer', 'roof', 8, 9.6, 1.6, 1.4, 1.6, 'B', 'Слуховое окно'], ['inflatable-snowman-roof', 'roof', 3.4, 2, 1.4, 1.4, 2.4, 'T', 'Надувной снеговик на растяжках'],
  ['basketball-hoop', 'groof', 19.5, 12.2, 1.8, 0.3, 1.2, 'T', 'Кольцо над воротами'], ['lights-spool', 'groof', 20, 7, 0.8, 0.8, 0.8, 'T', 'Катушка гирлянд'],
  ['porch', 'front', 9.6, 12.8, 3, 1.6, 2.8, 'B', 'Крыльцо'], ['infl-snowman', 'front', 0, 16, 1.6, 1.6, 2.6, 'T', 'Надувной снеговик'], ['infl-penguin', 'front', 2.6, 18, 1.3, 1.3, 2, 'T', 'Надувной пингвин'], ['infl-cane', 'front', 4.6, 15.6, 0.8, 0.8, 2.8, 'T', 'Надувной леденец'], ['infl-deer', 'front', -2.4, 18.4, 1.8, 1, 2.2, 'T', 'Надувной олень'], ['infl-santa', 'front', 2, 15, 1.4, 1.4, 2.4, 'T', 'Надувной Санта: он тебя раздражает'],
  ['thuja', 'front', -9, 14, 1.6, 1.6, 3, 'T', 'Туи в мешковине'], ['driveway-car-track', 'front', 19.5, 17, 4.6, 9, 0.05, 'B', 'Дорожка к гаражу'], ['snow-shovel-bank', 'front', 14.5, 16, 2.4, 1.6, 1, 'B', 'Сугроб у дорожки'], ['birdbath', 'front', 13.8, 20, 0.8, 0.8, 0.9, 'T', 'Замёрзшая поилка'], ['front-maple', 'front', -4.4, 14, 1.4, 1.4, 6, 'T', 'Клён с качелями'], ['yard-sign', 'front', 7, 20.6, 1, 0.2, 1, 'B', 'Табличка конкурса огней'],
  ['hill', 'side', -7.4, 6, 7, 9, 1.8, 'B', 'Снежная горка'], ['woodpile', 'side', -1, 5, 1, 3, 1.2, 'B', 'Поленница'], ['ac-unit', 'side', -0.8, 9.6, 0.9, 0.9, 0.9, 'T', 'Кондиционер под снегом'],
  ['dog-house', 'back', 5, -3.4, 1.3, 1.5, 1.3, 'T', 'Будка Бисквита'], ['snow-family', 'back', 1.4, -6.4, 3, 1.2, 1.8, 'T', 'Семья снеговиков'], ['snow-fort', 'back', 12, -12, 3.4, 2.6, 1.3, 'B', 'Снежная крепость'], ['oak', 'back', 18, -11, 1.6, 1.6, 7, 'T', 'Дуб со штабом'], ['shed', 'back', 23, -14, 2.8, 2.6, 2.6, 'B', 'Сарай'], ['grill', 'back', 13, -2, 0.9, 0.7, 1.2, 'T', 'Гриль в снежной шапке'], ['firewood-ring', 'back', 7, -11, 2, 2, 0.4, 'T', 'Костровище'], ['clothesline', 'back', 0, -13, 0.4, 3, 2, 'B', 'Верёвка с замёрзшими джинсами'], ['swing-set', 'back', 21, -6, 3, 1.6, 2.4, 'T', 'Качели'], ['picnic-table', 'back', 13, -7, 1.8, 1.4, 0.8, 'T', 'Стол в сугробе'],
  ['pond-bench', 'pond', -3.8, -8, 0.6, 1.6, 0.8, 'R', 'Скамья у льда'], ['snow-pins', 'pond', -8.4, -11.6, 2, 2, 1, 'R', 'Шесть снеговиков-кеглей'], ['hockey-net', 'pond', -10, -8.4, 0.8, 1.6, 1.2, 'T', 'Хоккейные ворота'],
  ['trampoline', 'patio', 21, 2, 3, 3, 0.9, 'T', 'Батут под снегом'], ['bins', 'patio', 17, 3.4, 1.4, 0.7, 1.1, 'R', 'Мусорные баки'], ['hot-tub', 'patio', 18.2, 1.2, 1.8, 1.8, 0.9, 'T', 'Джакузи с паром'],
  ['trellis', 'east', 23.4, 9, 0.2, 1.6, 3.4, 'B', 'Шпалера'], ['fence', 'east', 26.9, 13, 0.2, 18, 1.8, 'B', 'Забор с Дагом по ту сторону'], ['hose-reel', 'east', 23.6, 15, 0.5, 0.6, 0.9, 'T', 'Катушка со шлангом'],
  ['hq-desk', 'treehouse', 18.6, -12.2, 1.4, 0.6, 0.8, 'B', 'Пульт штаба'], ['telescope', 'treehouse', 16.9, -9.9, 0.6, 0.6, 1.4, 'T', 'Телескоп, нацелен на трубу'],
  ['mailbox', 'street', 9, 22.6, 0.4, 0.5, 1.2, 'T', 'Почтовый ящик 412'], ['plow', 'street', -6, 25.4, 5, 2.4, 2.8, 'T', 'Снегоуборщик, водитель спит'], ['lamp-1', 'street', 1, 22.4, 0.3, 0.3, 4.6, 'B', 'Фонарь'], ['lamp-2', 'street', 22, 22.4, 0.3, 0.3, 4.6, 'R', 'Фонарь'], ['hydrant', 'street', 15, 22.5, 0.4, 0.4, 0.8, 'T', 'Гидрант в шапке'], ['parked-van', 'street', 28, 26.6, 4.6, 2, 2.2, 'T', 'Фургон доставки'],
  ['doug-house', 'doug', 35, 9.1, 14, 0.2, 6, 'B', 'Фасад дома Дага'], ['doug-porch', 'doug', 36, 10, 3, 1.8, 2.8, 'R', 'Крыльцо Дага'], ['mega-snowman', 'doug', 31, 14, 2.6, 2.6, 5, 'T', 'Снеговик на пять метров'], ['candy-arch', 'doug', 36, 20.4, 3.4, 0.6, 3, 'T', 'Арка из леденцов'], ['control-box', 'doug', 41.6, 11, 0.8, 0.6, 1.5, 'T', 'Пульт огней'], ['doug-sleigh', 'doug', 39.4, 16.6, 2.4, 1.6, 1.8, 'R', 'Сани лучше твоих'], ['doug-tub-snow', 'doug', 29.4, 19, 1.8, 1.6, 1, 'R', 'Сугроб, подметённый щёткой'],

  ['pole-sign', 'plaza', 116, 30, 0.6, 0.6, 3.4, 'T', 'Столб «Северный полюс»'], ['ice-rink', 'plaza', 124, 31, 8, 5, 0.1, 'B', 'Каток эльфов'], ['big-tree', 'plaza', 108, 27, 4, 4, 9, 'T', 'Главная ёлка'], ['cocoa-cart', 'plaza', 120, 22.4, 2, 1.2, 2.2, 'T', 'Тележка какао'], ['freezer-pole', 'plaza', 102, 35, 1.4, 0.8, 0.95, 'R', 'Ларь-портал'], ['candy-lamps', 'plaza', 126.6, 23, 0.4, 0.4, 3, 'T', 'Фонарь-леденец'], ['candy-lamps-2', 'plaza', 106, 22, 0.4, 0.4, 3, 'R', 'Второй фонарь-леденец'], ['elf-bus', 'plaza', 127.4, 34.4, 3.4, 1.6, 2, 'T', 'Остановка эльфийского автобуса: следующий в марте'], ['snow-elves', 'plaza', 112.6, 34, 3, 1, 1.4, 'T', 'Снеговики-эльфы'],
  ['conveyor', 'factory', 116, 12, 18, 1.4, 1, 'B', 'Конвейер'], ['paint-booth', 'factory', 107, 17, 3, 2.4, 2.6, 'T', 'Покраска'], ['wrap-table', 'factory', 124.6, 17, 3, 1.4, 0.95, 'T', 'Упаковочный стол'], ['parts-wall', 'factory', 121, 4.4, 5, 0.6, 3, 'B', 'Стена деталей'], ['press', 'factory', 112, 16.6, 2, 2, 3, 'T', 'Пресс «ПЛЮШ»'], ['tube-lift', 'factory', 110, 8, 1, 1, 7, 'B', 'Пневмотруба в башню'], ['crate-tower', 'factory', 106.4, 6.4, 2, 1.6, 2.4, 'B', 'Башня готовых коробок'], ['toy-pile', 'factory', 118.6, 17.4, 2.6, 1.8, 1.4, 'R', 'Гора брака'],
  ['mail-mountain', 'mail', 136, 17, 6, 4.6, 3.4, 'B', 'Гора писем'], ['sorter', 'mail', 131, 10, 2.8, 1.4, 1.8, 'T', 'Сортировка на три жёлоба'], ['mail-chute', 'mail', 139.4, 11, 1, 2, 2.8, 'T', 'Труба с почтой'], ['mail-desk', 'mail', 134, 9.6, 1.6, 0.8, 0.8, 'R', 'Стол почтальона'],
  ['stalls', 'stable', 95, 7.4, 9, 2.4, 1.8, 'B', 'Стойла на восемь оленей'], ['hay', 'stable', 92.2, 15.6, 2.6, 3, 1.6, 'T', 'Сено'], ['treadmill-deer', 'stable', 100.6, 9.6, 2.4, 1.4, 1.4, 'T', 'Беговая дорожка для оленя'], ['tack-rack', 'stable', 100, 18.8, 1.2, 0.5, 1.8, 'T', 'Вешалка упряжи: восемь именных, девятая с лампочкой'], ['carrot-bin', 'stable', 98, 17, 1.4, 1, 1, 'T', 'Ящик моркови'],
  ['sleigh-main', 'hangar', 138, 27, 3, 5, 2.4, 'R', 'Большие сани на подъёмнике'], ['simulator', 'hangar', 142.6, 23, 2.4, 2.4, 2.2, 'T', 'Тренажёр сброса'], ['fuel-cookies', 'hangar', 132.4, 32.4, 2, 1.4, 1.8, 'T', 'Заправка печеньем'], ['mini-sleds', 'hangar', 132.4, 22.6, 2, 1.4, 1, 'T', 'Прокат малых санок'], ['hangar-lockers', 'hangar', 145.5, 29, 0.6, 5, 2, 'B', 'Шкафчики'],
  ['oven-mrs', 'mrs', 105, -3, 1.6, 1.2, 2.2, 'T', 'Печь на сорок противней'], ['tasting-table', 'mrs', 109.6, -0.6, 3.4, 1.4, 0.9, 'B', 'Стол дегустации'], ['mrs-counter', 'mrs', 112.8, -3.3, 2, 0.8, 0.95, 'R', 'Столешница'], ['scale-mrs', 'mrs', 105, 2.6, 0.7, 0.7, 0.2, 'R', 'Весы, которые врут в твою пользу'],
  ['bunks', 'dorm', 119, -3, 9, 1.6, 2, 'R', 'Двухъярусные кровати'], ['sock-line', 'dorm', 119, 1, 8, 0.1, 1.8, 'B', 'Верёвка носков'], ['jukebox', 'dorm', 115, 3, 0.8, 0.8, 1.4, 'T', 'Музыкальный автомат'],
  ['santa-desk', 'office', 128, -2, 2.6, 1.2, 0.9, 'T', 'Стол Санты'], ['archive', 'office', 131.6, 1.4, 0.7, 4, 2.4, 'B', 'Картотека хороших и плохих'], ['waiting-bench', 'office', 124.6, 0.6, 0.6, 2.2, 1, 'B', 'Скамья ожидания, всем по колено'], ['santa-chair', 'office', 128, -3.3, 1.2, 1, 1.6, 'T', 'Кресло с вмятиной'],
  ['aurora-machine', 'tower', 110.5, 10.5, 1.8, 1.8, 2.4, 'T', 'Машина сияния'],
];

/* ───────── Геометрия ───────── */
const list = Object.values(ZONES).sort((a, b) => a.area - b.area);
/** Снег на скатах, как в assets/place/roof (сходится со стеной col_roof до 3 см). У остальных зон пол плоский. */
const SLOPE = { roof: (x, z) => 9 - 0.268 * (hypot(z - 6, 0.4) - 0.4), groof: (x) => 3.78 - 0.123 * (hypot(x - 19.75, 0.32) - 0.3) };
export const floorY = (zone, x, z) => SLOPE[zone]?.(x, z) ?? ZONES[zone].y;
/** Зона по точке: самая маленькая из подходящих (пруд внутри двора — это пруд). Скаты — первыми: под коньком чердак, и на плоской высоте он забирал бы крышу себе. */
export function zoneAt([x, y, z]) {
  for (const id in SLOPE) { const q = ZONES[id], f = SLOPE[id](x, z); if (x >= q.x0 - 1e-6 && x <= q.x1 + 1e-6 && z >= q.z0 - 1e-6 && z <= q.z1 + 1e-6 && y >= f - 0.35 && y < f + 3) return id; }
  for (const q of list) if (x >= q.x0 - 1e-6 && x <= q.x1 + 1e-6 && z >= q.z0 - 1e-6 && z <= q.z1 + 1e-6 && y >= q.y - 0.7 && y < q.y + min(q.h, 3)) return q.id;
  return null;
}
export const at = (zone, x, z, up = 0) => [x, floorY(zone, x, z) + up, z];
export const center = (zone) => { const q = ZONES[zone]; return at(zone, (q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2); };
export const dist = (a, b) => hypot(a[0] - b[0], a[2] - b[2], a[1] - b[1]);
const flat = (a, b) => hypot(a[0] - b[0], a[2] - b[2]);
export const DETOUR = 1.12;                             // мебель стоит на пути: комнату не пересечь по идеальной прямой
export const SEC_LEN = 2.2;                             // секунда лаза или прыжка в пути стоит как столько метров шага

/** Пустит ли проход: 'ok' | 'squeeze' | 'no'. open — множество открытых замков. */
export function pass(p, { size = 1, open = null, npc = false, back = false } = {}) {
  if (npc) return p.npc === false || (p.a !== 'foyer' && p.id === 'iron-door') ? 'no' : 'ok';
  if (back && p.one) return 'no';
  if (p.lock && open && !open.has(p.lock)) return 'no';
  if (size < p.need) return 'no';
  if (size > p.max) return p.squeeze && size === p.max + 1 ? 'squeeze' : 'no';
  return 'ok';
}
const ends = PORTALS.map((p) => ({ p, A: at(p.a, ...p.p), B: at(p.b, ...p.q) }));
const byZone = {};
for (const e of ends) { (byZone[e.p.a] ??= []).push({ e, back: false }); (byZone[e.p.b] ??= []).push({ e, back: true }); }
/** Кратчайший путь по проходам: { len, legs: [{ to, portal?, sec? }] } или null. who — как в pass(). */
export function route(from, to, who = {}) {
  const za = zoneAt(from), zb = zoneAt(to);
  if (!za || !zb) return null;
  const best = new Map(), queue = [{ k: 0, zone: za, pos: from, legs: [] }]; let win = null;
  while (queue.length) {
    let i = 0; for (let j = 1; j < queue.length; j++) if (queue[j].k < queue[i].k) i = j;
    const c = queue.splice(i, 1)[0];
    if (win && c.k >= win.len) break;
    if (c.via) { if (best.has(c.via) && best.get(c.via) <= c.k) continue; best.set(c.via, c.k); }
    if (c.zone === zb) { const len = c.k + flat(c.pos, to) * DETOUR; if (!win || len < win.len) win = { len, legs: [...c.legs, { to, zone: zb }] }; }
    for (const { e, back } of byZone[c.zone] || []) {
      const how = pass(e.p, { ...who, back }); if (how === 'no') continue;
      const near = back ? e.B : e.A, far = back ? e.A : e.B, sec = (e.p.sec || 0) + (how === 'squeeze' ? 2.5 : 0);
      const cross = e.p.len ?? (sec ? sec * SEC_LEN : 0.4), via = e.p.id + (back ? '<' : '>');
      const k = c.k + flat(c.pos, near) * DETOUR + cross;
      if (best.has(via) && best.get(via) <= k) continue;
      queue.push({ k, zone: back ? e.p.a : e.p.b, pos: far, via, legs: [...c.legs, { to: near, zone: c.zone }, { to: far, zone: back ? e.p.a : e.p.b, portal: e.p.id, back, sec, len: e.p.len, squeeze: how === 'squeeze' }] });
    }
  }
  return win;
}
/** Сколько метров идёт звук: по проходам, двери глушат; или напрямую сквозь перекрытие. */
const DOOR = 3, soundK = new Map();
function through(za, zb) {
  const key = za + '|' + zb; if (soundK.has(key)) return soundK.get(key);
  const D0 = new Map([[za, { k: 0, pos: center(za) }]]), seen = new Set(); let out = Infinity;
  for (;;) {
    let c = null; for (const [z, v] of D0) if (!seen.has(z) && (!c || v.k < c.v.k)) c = { z, v };
    if (!c) break; if (c.z === zb) { out = c.v.k; break; } seen.add(c.z);
    for (const { e, back } of byZone[c.z] || []) {
      const b = back ? e.p.a : e.p.b, near = back ? e.B : e.A, far = back ? e.A : e.B;
      if (e.p.id === 'freezer') continue;
      const k = c.v.k + flat(c.v.pos, near) + 2 + (e.p.door ? DOOR : 0);
      if (!D0.has(b) || D0.get(b).k > k) D0.set(b, { k, pos: far });
    }
  }
  soundK.set(key, out); return out;
}
export function soundPath(from, to, za = zoneAt(from), zb = zoneAt(to)) {
  if (!za || !zb || ZONES[za].loc !== ZONES[zb].loc) return Infinity;
  if (za === zb) return flat(from, to);
  return min(max(flat(from, to), through(za, zb)), dist(from, to) * 1.5 + 6);
}
export const hiddenAt = (p, size = 1) => { const zone = zoneAt(p); const h = HIDES.find((q) => q[0] === zone && hypot(p[0] - q[1], p[2] - q[2]) <= q[3]); return h && size < 2 ? h[4] : null; };
