/* src/sound.js — ночной дом: часы, холодильник, угли, ветер в трубе, храп Грега; дыхание и сердце Санты.
   Главный приём — тишина: S.hush от 0 до 1 приглушает дом и выводит вперёд часы и дыхание. Музыки здесь нет. */
import { clamp, lerp, ease } from '../kit/math.js';

export function createSound({ g, places }) {
  const A = g.audio, S = { hush: 0, want: 0, alarm: 0, run: 0, snore: true, silent: false }, R = g.rng;
  const add = (n, f) => A.add(n, f);
  add('tick', (t, h, p) => { h({ f: 3200 * p, d: 0.014, v: 0.5, q: 3 }); t({ f: 860 * p, f2: 700 * p, d: 0.03, v: 0.24, type: 'triangle' }); });
  add('tock', (t, h, p) => { h({ f: 2100 * p, d: 0.018, v: 0.5, q: 3 }); t({ f: 610 * p, f2: 480 * p, d: 0.04, v: 0.28, type: 'triangle' }); });
  add('hum', (t) => { t({ f: 52, d: 2.4, a: 0.7, v: 0.13, type: 'triangle' }); t({ f: 104, d: 2.4, a: 0.7, v: 0.05 }); });
  add('wind', (t, h, p) => { h({ f: 260 * p, f2: 420 * p, q: 5, a: 1.4, d: 2.2, v: 0.2 }); h({ f: 540 * p, f2: 380 * p, q: 9, a: 1.1, d: 2, v: 0.07 }); });
  add('crackle', (t, h, p) => { for (let i = 0; i < 4; i++) h({ f: 1800 * p + i * 500, q: 2.5, d: 0.012 + i * 0.006, v: 0.34, at: i * (0.03 + p * 0.05) }); });
  add('ember', (t, h) => h({ f: 300, q: 0.5, a: 0.5, d: 1.6, v: 0.09 }));
  add('snore', (t, h, p) => { h({ f: 210 * p, f2: 330 * p, q: 3, a: 0.7, d: 0.55, v: 0.5 }); t({ f: 58 * p, f2: 74 * p, a: 0.6, d: 0.55, v: 0.16, type: 'sawtooth' }); h({ f: 900 * p, f2: 500 * p, q: 1.2, a: 0.25, d: 0.8, v: 0.13, at: 1.75 }); });
  add('inhale', (t, h, p) => h({ f: 700 * p, f2: 1500 * p, q: 1.1, a: 0.45, d: 0.3, v: 0.22 })); add('exhale', (t, h, p) => h({ f: 1000 * p, f2: 420 * p, q: 0.9, a: 0.12, d: 0.95, v: 0.26 }));
  add('gulp', (t) => { t({ f: 190, f2: 95, d: 0.09, v: 0.4 }); t({ f: 120, f2: 230, d: 0.07, v: 0.3, at: 0.1 }); }); add('gasp', (t, h) => h({ f: 900, f2: 2600, q: 1.1, a: 0.16, d: 0.06, v: 0.5 }));
  add('heart', (t) => { t({ f: 62, f2: 40, d: 0.13, v: 0.75 }); t({ f: 54, f2: 36, d: 0.13, v: 0.55, at: 0.19 }); });
  add('creak', (t, h, p) => { for (let i = 0; i < 7; i++) t({ f: (180 + i * 24 + (i % 2) * 40) * p, f2: (210 + i * 26) * p, d: 0.03, v: 0.13, at: i * 0.034, type: 'sawtooth' }); h({ f: 700 * p, q: 6, a: 0.08, d: 0.16, v: 0.12 }); });
  add('boot', (t, h, p) => { t({ f: 92 * p, f2: 52, d: 0.075, v: 0.34 }); h({ f: 340 * p, d: 0.05, v: 0.17 }); h({ f: 2400, d: 0.016, v: 0.05, at: 0.02 }); }); add('jingle', (t, h, p) => { for (let i = 0; i < 3; i++) t({ f: (3100 + i * 640) * p, d: 0.12, v: 0.05, at: i * 0.018 }); });
  add('slipper', (t, h, p) => { h({ f: 620 * p, f2: 380 * p, a: 0.03, d: 0.09, v: 0.3 }); t({ f: 130 * p, f2: 80, d: 0.04, v: 0.16, at: 0.03 }); }); add('stair', (t, h, p) => { t({ f: 105 * p, f2: 62, d: 0.09, v: 0.36 }); h({ f: 480 * p, d: 0.05, v: 0.2 }); for (let i = 0; i < 4; i++) t({ f: (260 + i * 30) * p, d: 0.025, v: 0.045, at: 0.05 + i * 0.03, type: 'sawtooth' }); });
  add('flick', (t, h) => { h({ f: 3600, d: 0.008, v: 0.5, q: 2 }); t({ f: 1700, f2: 900, d: 0.018, v: 0.2, type: 'square' }); }); add('bed', (t, h) => { for (let i = 0; i < 5; i++) t({ f: 330 + (i % 3) * 70, f2: 420, d: 0.05, v: 0.12, at: i * 0.07, type: 'triangle' }); h({ f: 400, d: 0.24, a: 0.08, v: 0.2 }); });
  // «струна»: игрок шевельнулся под лучом. Короткая, сухая, без музыки
  add('sting', (t, h, p) => { t({ f: 233 * p, f2: 228 * p, d: 0.42, v: 0.3, type: 'sawtooth' }); t({ f: 247 * p, f2: 244 * p, d: 0.4, v: 0.26, type: 'sawtooth' }); h({ f: 3000, d: 0.03, v: 0.3 }); }); add('found', (t, h) => { t({ f: 74, f2: 41, d: 0.8, v: 0.7 }); t({ f: 392, f2: 415, a: 0.02, d: 0.6, v: 0.09, type: 'sawtooth' }); h({ f: 5200, q: 0.6, d: 0.22, v: 0.22 }); });
  add('poke', (t) => { t({ f: 300, f2: 640, d: 0.06, v: 0.34, type: 'triangle' }); t({ f: 620, f2: 260, d: 0.16, v: 0.26, at: 0.07, type: 'triangle' }); }); add('glass', (t, h, p) => { t({ f: 2093 * p, d: 0.5, v: 0.14 }); t({ f: 3136 * p, d: 0.4, v: 0.08, at: 0.02 }); }); add('believe', (t) => [659, 784, 988, 1319].forEach((f, i) => t({ f, d: 0.6, v: 0.13, at: i * 0.09 })));
  add('crunch', (t, h, p) => { for (let i = 0; i < 9; i++) h({ f: (1500 + (i * 677) % 1900) * p, q: 1.4, d: 0.028, v: 0.6 - i * 0.04, at: i * 0.03 }); t({ f: 170, f2: 90, d: 0.06, v: 0.3 }); }); add('chew', (t, h) => { for (let i = 0; i < 3; i++) h({ f: 900 + i * 140, q: 1.2, d: 0.05, v: 0.24, at: i * 0.2 }); });

  // двери, вещи, пёс
  add('latch', (t, h, p) => { h({ f: 2600 * p, d: 0.014, v: 0.4, q: 2 }); t({ f: 480 * p, f2: 300, d: 0.05, v: 0.2, at: 0.02, type: 'triangle' }); for (let i = 0; i < 5; i++) t({ f: 210 + i * 22, d: 0.04, v: 0.045, at: 0.12 + i * 0.06, type: 'sawtooth' }); }); add('doorshut', (t, h) => { t({ f: 110, f2: 58, d: 0.13, v: 0.5 }); h({ f: 480, d: 0.07, v: 0.3 }); h({ f: 2300, d: 0.016, v: 0.26, at: 0.09, q: 2 }); }); add('locked', (t, h) => { for (const at of [0, 0.13]) { h({ f: 1700, d: 0.02, v: 0.38, at, q: 2 }); t({ f: 170, f2: 110, d: 0.06, v: 0.3, at }); } });
  add('bark', (t, h, p) => { t({ f: 330 * p, f2: 190 * p, a: 0.012, d: 0.12, v: 0.34, type: 'sawtooth' }); t({ f: 680 * p, f2: 420 * p, a: 0.01, d: 0.09, v: 0.16, type: 'triangle' }); h({ f: 1300 * p, f2: 700, q: 1.6, a: 0.008, d: 0.1, v: 0.4 }); }); add('pant', (t, h, p) => { for (let i = 0; i < 4; i++) h({ f: (i % 2 ? 1500 : 1050) * p, q: 1.6, a: 0.04, d: 0.08, v: 0.2, at: i * 0.17 }); });
  add('snowstep', (t, h, p) => { h({ f: 1500 * p, f2: 700, q: 0.9, a: 0.02, d: 0.09, v: 0.34 }); h({ f: 3400 * p, q: 1.4, a: 0.03, d: 0.06, v: 0.14, at: 0.03 }); }); // труба
  add('scrape', (t, h, p) => { h({ f: 420 * p, f2: 760 * p, q: 1.3, a: 0.05, d: 0.2, v: 0.5 }); for (let i = 0; i < 4; i++) h({ f: (1500 + i * 420) * p, q: 3, d: 0.02, v: 0.16, at: 0.06 + i * 0.05 }); }); add('strain', (t, h, p) => { t({ f: 108 * p, f2: 142 * p, a: 0.14, d: 0.34, v: 0.24, type: 'sawtooth' }); h({ f: 500 * p, f2: 760 * p, q: 3, a: 0.14, d: 0.34, v: 0.26 }); }); add('whoosh', (t, h, p) => { h({ f: 300 * p, f2: 2200 * p, q: 0.9, a: 0.35, d: 0.3, v: 0.7 }); t({ f: 620 * p, f2: 170 * p, d: 0.6, v: 0.1, type: 'triangle' }); });
  add('crash', (t, h) => { t({ f: 88, f2: 34, d: 0.42, v: 0.95 }); h({ f: 300, f2: 120, q: 0.5, d: 0.5, v: 0.75 }); h({ f: 2100, q: 0.6, d: 0.13, v: 0.4 }); for (let i = 0; i < 6; i++) t({ f: 520 + ((i * 377) % 900), d: 0.09, v: 0.12, at: 0.09 + i * 0.075, type: 'triangle' }); }); add('sneeze', (t, h) => { h({ f: 900, f2: 1900, q: 1.4, a: 0.3, d: 0.05, v: 0.3 }); h({ f: 2600, f2: 700, q: 0.7, d: 0.24, v: 0.95, at: 0.42 }); t({ f: 230, f2: 110, d: 0.16, v: 0.45, at: 0.42, type: 'sawtooth' }); });
  // поезд, пылесос, мебель
  add('whistle2', (t, h) => { for (const at of [0, 0.34]) { t({ f: 784, a: 0.03, d: at ? 0.5 : 0.18, v: 0.15, at, type: 'triangle' }); t({ f: 932, a: 0.03, d: at ? 0.5 : 0.18, v: 0.12, at, type: 'triangle' }); h({ f: 2600, q: 2, a: 0.02, d: 0.2, v: 0.07, at }); } }); add('chug', (t, h, p) => { h({ f: 900 * p, q: 1, d: 0.06, v: 0.24 }); t({ f: 170 * p, f2: 110, d: 0.04, v: 0.14 }); h({ f: 2900, q: 4, d: 0.014, v: 0.16, at: 0.1 }); }); add('derail', (t, h) => { for (let i = 0; i < 6; i++) { t({ f: 700 + ((i * 313) % 800), f2: 400, d: 0.05, v: 0.2, at: i * 0.055, type: 'triangle' }); h({ f: 2400, d: 0.02, v: 0.24, at: i * 0.055 }); } }); add('lever', (t, h, p) => { h({ f: 1900 * p, d: 0.014, v: 0.45, q: 2 }); t({ f: 760 * p, f2: 520, d: 0.05, v: 0.24, type: 'triangle' }); h({ f: 1300, d: 0.022, v: 0.35, at: 0.07 }); });
  add('vac', (t, h, p) => { t({ f: 196 * p, a: 0.08, d: 0.34, v: 0.06, type: 'sawtooth' }); h({ f: 1100 * p, q: 0.7, a: 0.08, d: 0.34, v: 0.17 }); }); add('vac.on', (t) => [523, 659, 784].forEach((f, i) => t({ f, d: 0.1, v: 0.18, at: i * 0.1, type: 'triangle' }))); add('vac.off', (t) => [784, 659, 523].forEach((f, i) => t({ f, d: 0.1, v: 0.18, at: i * 0.1, type: 'triangle' }))); add('drag', (t, h, p) => { h({ f: 260 * p, f2: 420, q: 0.8, a: 0.08, d: 0.5, v: 0.75 }); t({ f: 72, f2: 96, a: 0.08, d: 0.45, v: 0.3, type: 'sawtooth' }); }); add('recline', (t, h) => { for (let i = 0; i < 8; i++) h({ f: 1500, q: 2, d: 0.014, v: 0.3, at: i * 0.045 }); t({ f: 92, f2: 60, d: 0.18, v: 0.4, at: 0.36 }); });
  // звонкое и бумажное
  add('chime', (t) => [659, 523].forEach((f, i) => { t({ f, d: 1, v: 0.26, at: i * 0.42 }); t({ f: f * 2.76, d: 0.4, v: 0.06, at: i * 0.42 }); })); add('keys', (t, h) => { for (let i = 0; i < 6; i++) t({ f: 2300 + ((i * 617) % 1800), d: 0.07, v: 0.09, at: i * 0.045 }); h({ f: 4200, d: 0.12, v: 0.12 }); }); add('clockback', (t, h) => { for (let i = 0; i < 9; i++) h({ f: 2400 - i * 90, q: 3, d: 0.016, v: 0.42, at: i * 0.06 }); t({ f: 196, d: 1.4, v: 0.26, at: 0.62 }); t({ f: 392, d: 1, v: 0.1, at: 0.62 }); }); add('cuckoo', (t) => [0, 0.62].forEach((at) => { t({ f: 740, a: 0.02, d: 0.14, v: 0.26, at }); t({ f: 587, a: 0.02, d: 0.22, v: 0.26, at: at + 0.22 }); }));
  add('ringer', (t) => { for (let i = 0; i < 12; i++) t({ f: i % 2 ? 2100 : 1780, d: 0.045, v: 0.16, at: i * 0.05 }); }); add('phone', (t) => { for (let i = 0; i < 8; i++) t({ f: i % 2 ? 1320 : 1100, d: 0.05, v: 0.13, at: i * 0.055, type: 'triangle' }); t({ f: 330, f2: 165, d: 0.12, v: 0.2, at: 0.5 }); }); add('robot', (t) => [330, 392, 294, 440, 220].forEach((f, i) => t({ f, f2: f * 0.94, d: 0.07, v: 0.11, at: i * 0.1, type: 'square' }))); add('globe', (t, h) => { [1047, 1319, 1568, 2093, 1568].forEach((f, i) => t({ f, d: 0.7, v: 0.12, at: i * 0.11 })); h({ f: 5200, q: 0.8, a: 0.3, d: 0.9, v: 0.05 }); }); add('crystal', (t) => { for (let i = 0; i < 9; i++) t({ f: 1900 + ((i * 731) % 2600), d: 0.5, v: 0.06, at: i * 0.07 }); });
  add('crack', (t, h) => { h({ f: 2600, d: 0.02, v: 0.8 }); t({ f: 320, f2: 150, d: 0.06, v: 0.5 }); h({ f: 1200, d: 0.05, v: 0.4, at: 0.03 }); }); add('marbles', (t, h) => { for (let i = 0; i < 22; i++) t({ f: 1500 + ((i * 467) % 1700), d: 0.035, v: 0.15 * (1 - i / 30), at: i * 0.055 + (i % 3) * 0.02 }); h({ f: 1400, a: 0.1, d: 0.9, v: 0.07 }); }); add('whee', (t, h) => { t({ f: 340, f2: 780, a: 0.3, d: 1, v: 0.12, type: 'triangle' }); h({ f: 600, f2: 1900, q: 1, a: 0.5, d: 0.8, v: 0.24 }); }); add('paper', (t, h, p) => { for (let i = 0; i < 6; i++) h({ f: (2100 + ((i * 577) % 1900)) * p, q: 0.8, a: 0.01, d: 0.05, v: 0.32, at: i * 0.05 }); });
  add('bells', (t, h, p) => { for (let i = 0; i < 14; i++) t({ f: (2300 + ((i * 531) % 2100)) * p, d: 0.16, v: 0.12 * (1 - i / 20), at: i * 0.05 }); h({ f: 6200, q: 1, d: 0.4, v: 0.08 }); }); add('snip', (t, h) => { h({ f: 5200, d: 0.02, v: 0.36, q: 2 }); t({ f: 2800, d: 0.1, v: 0.09, at: 0.02 }); t({ f: 2300, f2: 2100, d: 0.05, v: 0.05, at: 0.06 }); }); add('telly', (t, h, p) => { t({ f: 190 * p, f2: 230 * p, a: 0.03, d: 0.16, v: 0.07, type: 'sawtooth' }); h({ f: 1700 * p, q: 2, a: 0.02, d: 0.14, v: 0.1 }); });

  const at = { tv: 0, pant: 2, clock: 0, hum: 0, wind: 1, crackle: 0.5, ember: 0, snore: 1.5, breath: 1, heart: 0 }; let tick = 0, inn = false;
  /** Часы отвели назад: секунда молчания, и снова тикают. */
  S.back = () => { at.clock = g.now + 1.4; };
  /** Замереть: дом стихает, слышно часы, дыхание и сердце. on 0–1. */
  S.quiet = (on) => { S.want = on ? 1 : 0; if (on) at.breath = Math.min(at.breath, g.now + 0.5); };
  S.frame = (dt, now) => {
    S.hush = lerp(S.hush, S.want, ease(dt, S.want ? 0.25 : 1.1)); if (S.silent) return; if (S.out) { if (now >= at.wind) { at.wind = now + 1.7 + R() * 1.4; A.sfx('wind', { vol: 0.8, pitch: 1 + R() * 0.7 }); } return; }      // на крыше только ветер
    const bed = lerp(1, 0.12, S.hush), P = places, near = (k) => now >= at[k];
    if (near('clock')) { at.clock = Math.floor(now) + 1; A.sfx(tick++ % 2 ? 'tock' : 'tick', { pos: S.hush > 0.5 ? null : P.clock, vol: lerp(0.5, 0.34, S.hush), pitch: 1 }); }      // ход часов в тишине слышен отовсюду
    if (near('hum')) { at.hum = now + 2.1; A.sfx('hum', { pos: P.fridge, vol: 1.1 * bed }); }
    if (near('wind')) { at.wind = now + 2.6 + R() * 2; A.sfx('wind', { pos: P.chimney, vol: 0.9 * bed, pitch: 0.8 + R() * 0.5 }); }
    if (near('crackle')) { at.crackle = now + 0.25 + R() * 1.3; A.sfx('crackle', { pos: P.fire, vol: (0.3 + R() * 0.5) * bed, pitch: 0.7 + R() * 0.7 }); }
    if (near('ember')) { at.ember = now + 1.5; A.sfx('ember', { pos: P.fire, vol: bed }); }
    if (S.snore && near('snore')) { at.snore = now + 4.3; S.snored = now; A.sfx('snore', { pos: P.greg, vol: 0.75 * lerp(1, 0.4, S.hush), pitch: S.snoreLow ? 0.94 : 1 }); }
    if (S.tv && near('tv')) { at.tv = now + 0.16 + R() * 0.35; A.sfx('telly', { pos: P.tv, vol: 0.8 * bed, pitch: 0.7 + R() * 0.9 }); }
    if (near('breath')) {      // спокойно не слышно; под лучом — мелко и дрожит; после бега — тяжело
      const fear = S.hush, vol = Math.max(fear * lerp(0.5, 1, S.alarm), S.run * 0.7), gap = lerp(1.7, lerp(1.05, 0.55, S.alarm), fear); inn = !inn; at.breath = now + gap * (inn ? 0.85 : 1.15); if (vol > 0.08) A.sfx(inn ? 'inhale' : 'exhale', { vol, pitch: lerp(0.85, 1.2, fear * S.alarm) }); S.phase = inn ? 1 : -1;
    }
    if (S.hush > 0.4 && near('heart')) { at.heart = now + lerp(0.92, 0.42, S.alarm); A.sfx('heart', { vol: lerp(0.25, 1, S.alarm) * S.hush }); }
    S.alarm = Math.max(0, S.alarm - dt * 0.35);
  };
  /** Скрип половицы громче под большим животом. */
  S.creak = (size, pos) => A.sfx('creak', { vol: [0.25, 0.55, 0.9][size], pitch: 0.9 + R() * 0.4, pos });
  return S;
}
export { clamp };
