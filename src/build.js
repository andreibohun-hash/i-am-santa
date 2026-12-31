/* src/build.js — состав сборки: какие комнаты уже построены и какие задания в них проходятся.
   Полная игра описана в content.js и things.js; этот файл — первый в main.js — оставляет от неё то, что можно пройти сейчас, и переносит в открытые комнаты
   вещи, которые по плану живут за закрытыми дверями. Построена новая комната — добавь её в ROOMS и убери её строки из MOVED. sim.mjs и test.mjs сюда не ходят. */
import { TASKS, LIVE, GRAB, ROUTINE, PORTALS, TARGETS, GIFTS, AMBIENT, ZONES } from './content.js';

export const ROOMS = ['living', 'foyer', 'balcony', 'landing'];
export const HERE = new Set(ROOMS);
/** Проёмы, закрытые до следующего обновления: записка на них — шутка Мии, а не заглушка. */
export const SHUT = {
  'arch-dining': { look: 'paper', text: ['DO NOT OPEN\nUNTIL THE 25th', 'НЕ ОТКРЫВАТЬ\nДО 25-ГО'], say: ['Mia gift-wrapped the dining room.', 'Мия завернула столовую в подарок.'] },
  'kitchen-hall': { look: 'bells', text: ['KITCHEN CLOSED\nCookies under guard. Mia', 'КУХНЯ ЗАКРЫТА\nПеченье под охраной. Мия'], say: ['Eleven bells. She counted.', 'Одиннадцать бубенцов. Она считала.'] },
  'closet-door': { look: 'note', text: ['BROOMS ASLEEP', 'ШВАБРЫ СПЯТ'], say: ['Four vacuums live here. Let them.', 'Тут живут четыре пылесоса. Пусть.'] },
};

/* Что переехало на время сборки: id → [зона, x, y от пола, z]. */
const MOVED = {
  'cookie-3': ['foyer', 10.7, 0.82, 8.02], 'cookie-4': ['landing', 8.85, 0.82, 4.28], 'letter-jake': ['foyer', 10.64, 0.82, 7.85], 'letter-mia': ['living', 2.95, 0.02, 6.15], 'letter-walt': ['landing', 10.5, 0.52, 8.74],
  'heir-star': ['balcony', 1.05, 0.82, 4.4], 'heir-angelfish': ['landing', 9.1, 0.82, 4.25], 'heir-macaroni': ['living', 0.42, 1.52, 7.78], 'heir-skate': ['foyer', 10.7, 0.52, 10.05], duck: ['foyer', 9.55, 0.16, 5.75], broom: ['landing', 10.72, 0.02, 9.3], 'candy-4': ['balcony', 5.8, 0.02, 4.3],
  'dinner-gong': ['foyer', 10.6, 0.95, 5.45], 'mia-monitor': ['landing', 9.3, 0.82, 4.22], 'bell-string-3': ['foyer', 9.7, 0.34, 10.95], 'toy-robot': ['balcony', 2.2, 0, 4.35], 'phone-kitchen': ['foyer', 10.93, 1.3, 9.45], 'parents-phone': ['landing', 10.5, 0.52, 8.4], 'alarm-clock': ['landing', 10.5, 0.52, 9.1],
};
for (const g of [...GRAB, ...LIVE]) { const m = MOVED[g.id]; if (m) [g.zone, g.x, g.y, g.z] = m; }
if (!GRAB.some((g) => g.id === 'cookie-extra')) GRAB.push({ ...GRAB.find((g) => g.id === 'cookie-1'), id: 'cookie-extra', x: 2.63, y: 0.48, z: 7.63 });
TARGETS.toolbox = ['living', 4.5, 0.35, 9.62, 0.45]; GIFTS.biscuit.options.quack[0] = 'sack'; GIFTS.greg.options.puzzle[0] = 'sack'; GIFTS.greg.options.helmet[0] = 'sack'; GIFTS.biscuit.options.sweater[0] = 'sack';
for (const p of PORTALS) if (SHUT[p.id]) { p.npc = false; p.shut = true; }
const keep = (l, f) => l.splice(0, l.length, ...l.filter(f));
keep(ROUTINE, (r) => HERE.has(r[2])); ROUTINE.push([2.5, 'walt', 'foyer', 9.6, 8.6, 30, 'looks for his slippers', 'ищет тапки'], [9, 'denise', 'foyer', 10, 7.6, 30, 'checks the keys', 'проверяет ключи']); ROUTINE.sort((a, b) => a[0] - b[0]);
keep(AMBIENT, (a) => !Array.isArray(a.where) || a.where.some((z) => HERE.has(z)));

/* Задания этой сборки по порядку: id → глава и правки. */
const PLAN = {
  stuck: 1, statue: 1, first: 1, crunch: 1, stockings: 1, couch: 1, train: 1, milk: 1, globe: 1, letters: 1, ninja: 1, traps: 1, cookies: 1,
  'gift-greg': 2, heirlooms: 2, disguise: 2, medium: 2, hush: 2, 'gift-dog': 5, clocks: 5, dump: 5, hoho: 5,
};
const by = new Map(TASKS.map((t) => [t.id, t])); TASKS.splice(0, TASKS.length, ...Object.entries(PLAN).map(([id, ch]) => { const t = by.get(id); return { ...t, ch, requires: (t.requires ?? []).filter((r) => PLAN[r]) }; }));
for (const [id, d] of [['milk', { at: 'milk' }], ['letters', { at: 'letter-jake' }], ['cookies', { at: 'cookie-3' }], ['traps', { at: 'bell-string-1' }], ['gift-dog', { requires: ['gift-greg'] }], ['clocks', { requires: ['heirlooms'] }], ['dump', { requires: ['gift-greg'] }], ['hoho', { requires: ['clocks', 'medium'] }]]) Object.assign(TASKS.find((t) => t.id === id), d);
export const LAST = 'hoho'; export { ZONES };
