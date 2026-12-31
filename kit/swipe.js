/* kit/swipe.js — ощущение управления в числах и расчёт поворота от свайпа. Без DOM: проверяется тестом.
   Палец ведёт взгляд сам: угол считается прямо из события, без сглаживания. Медленный палец — ровно LOOK рад на px, быстрый — до BOOST раз больше.
   После отпускания взгляд доезжает GLIDE мс и встаёт; палец остановился раньше, чем оторвался, — не доезжает вовсе. */
import { clamp, smooth } from './math.js';

export const TOUCH = {
  SLOP: 10,             // px: дальше — уже не тап
  TAP_MS: 380,          // мс: дольше — уже не тап; берём меньшее из времени касания и времени обработки: просевший кадр тап не съедает
  HOLD_MS: 300,         // мс: палец лёг на кран и за это время уехал дальше трёх SLOP — это свайп, а не «держать»
  STICK: 38,            // px: полный ход джойстика; палец ушёл дальше — основание едет за ним
  DEAD: 0.06,           // мёртвая зона
  LOOK: 0.0066,         // рад на px медленного свайпа: 0,38° на px
  LOOK_Y: 0.85,         // вертикаль чуть спокойнее
  BOOST: 1.4,           // во столько раз сильнее поворачивает быстрый палец
  SPEED: [0.3, 1.2],    // px в мс: до первого — медленный, после второго — быстрый
  GLIDE: 80,            // мс: доводка после отпускания
  GLIDE_MAX: 14,        // градусов: дальше доводка не уносит
  MOUSE: 0.0023,        // рад на px мыши в захвате
  PITCH: 82,            // градусов вверх и вниз
  ZONE: [0.42, 0.78],   // доля ширины слева и высоты снизу, где рождается джойстик
  SENS: [0.6, 1.8],     // пределы ползунка «Чувствительность»
};
const WINDOW = 45;      // мс: по стольким последним меряется скорость пальца

/** Один палец, который крутит взгляд. t — мс (e.timeStamp). move → [рад вбок, рад вверх-вниз]; end — палец оторвался; frame(now) → остаток доводки за этот кадр. */
export function createSwipe(T = TOUCH) {
  let seen = [], glide = null; const S = { gain: 1, speed: 0 };
  const recent = (t) => { while (seen.length > 1 && t - seen[1].t >= WINDOW) seen.shift(); };      // последнее событие перед окном остаётся точкой отсчёта: на 20 кадрах в секунду в окно попадает одно
  S.start = (t) => { seen = [{ t, x: 0, y: 0, l: 0 }]; glide = null; S.gain = 1; S.speed = 0; };
  S.move = (dx, dy, t) => {
    if (!seen.length) S.start(t - 16); seen.push({ t, x: dx, y: dy, l: Math.hypot(dx, dy) }); recent(t); const from = seen[0].t, path = seen.reduce((s, q) => s + (q.t > from ? q.l : 0), 0);
    S.speed = path / clamp(t - from, 8, WINDOW * 2); S.gain = 1 + (T.BOOST - 1) * smooth(clamp((S.speed - T.SPEED[0]) / (T.SPEED[1] - T.SPEED[0]))); return [dx * T.LOOK * S.gain, dy * T.LOOK * T.LOOK_Y * S.gain];
  };
  S.end = (t) => {
    const last = seen.at(-1); if (!last || t - last.t > WINDOW || seen.length < 2) { seen = []; return; } const from = seen[0].t, sp = clamp(last.t - from, 8, WINDOW * 2); let x = 0, y = 0; for (const q of seen) if (q.t > from) { x += q.x; y += q.y; } seen = [];
    const k = T.LOOK * S.gain * T.GLIDE / 2 / sp, a = [x * k, y * k * T.LOOK_Y], l = Math.hypot(...a), m = T.GLIDE_MAX * Math.PI / 180; if (l < 0.006) return; const c = l > m ? m / l : 1; glide = { t, a: [a[0] * c, a[1] * c], done: 0 };      // скорость спадает ровно до нуля за GLIDE: путь — половина от скорости на время
  };
  S.frame = (now) => { if (!glide) return null; const u = clamp((now - glide.t) / T.GLIDE), e = 1 - (1 - u) ** 2, d = e - glide.done; glide.done = e; const r = [glide.a[0] * d, glide.a[1] * d]; if (u >= 1) glide = null; return r; };
  S.stop = () => { glide = null; seen = []; };
  return S;
}
/** Стик: палец (x, y) от основания (bx, by) → { x, y — основание, kx, ky — ручка, move — [вбок, вперёд] }. Дальше края основание едет за пальцем. */
export function stickAt(bx, by, x, y, T = TOUCH) {
  let dx = x - bx, dy = y - by; const l = Math.hypot(dx, dy); if (l > T.STICK) { const k = T.STICK / l; bx = x - dx * k; by = y - dy * k; dx *= k; dy *= k; }
  const q = Math.min(l, T.STICK), m = clamp((q / T.STICK - T.DEAD) / (1 - T.DEAD)); return { x: bx, y: by, kx: dx, ky: dy, move: q > 0 && m > 0 ? [dx / q * m, -dy / q * m] : [0, 0] };
}
