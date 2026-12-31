/* kit/audio.js — весь звук синтезируется: ни одного файла. Включается по первому касанию (иначе iOS молчит).
   sfx по имени; удары и осколки — по материалу: 'land.wood', 'break.glass'. Место звука слышно: панорама, даль, глухо за спиной. */
import { mulberry32 } from './pure.js';
import { clamp, angDiff, DEG } from './math.js';

// материал → [частота звона, призвуки, длина, доля шума, частота шума]
const BODY = { plastic: [320, [1, 2.3], 0.07, 0.5, 1500], wood: [210, [1, 2.7], 0.09, 0.6, 900], glass: [1900, [1, 1.52, 2.3], 0.22, 0.2, 5200], ceramic: [1150, [1, 1.7, 2.6], 0.14, 0.3, 3600], metal: [620, [1, 2.76, 5.4], 0.42, 0.25, 2800], soft: [95, [1], 0.09, 0.9, 380], rubber: [150, [1, 1.5], 0.1, 0.25, 700], paper: [260, [1], 0.05, 1, 2600], food: [120, [1], 0.08, 0.9, 620], stone: [140, [1, 2.1], 0.08, 0.7, 600] };
const VOWEL = [[730, 1090], [270, 2290], [530, 1840], [570, 840], [440, 1020], [300, 870]];
/** Голоса: высота в герцах, волна, темп, размах интонации. */
export const VOICES = { man: { pitch: 125 }, woman: { pitch: 215 }, kid: { pitch: 330, speed: 1.2 }, old: { pitch: 150, wob: 0.09, speed: 0.85 }, grumpy: { pitch: 92, speed: 0.9 }, tiny: { pitch: 460, speed: 1.4 }, giant: { pitch: 62, speed: 0.7 }, robot: { pitch: 160, wave: 'square', flat: 1 } };
const MOODV = { calm: [1, 1, 0.8], happy: [1.2, 1.15, 1], surprised: [1.45, 1.1, 1], angry: [0.92, 1.35, 1.35], panic: [1.75, 1.6, 1.3], sad: [0.85, 0.7, 0.7], suspicious: [0.9, 0.8, 0.8], smug: [1.05, 0.85, 0.9], sleepy: [0.8, 0.55, 0.6], asleep: [0.6, 0.3, 0.5], dizzy: [1.1, 0.7, 0.8] };
export const TUNES = {
  chill: { bpm: 88, root: 57, chords: [[0, 4, 7, 11], [5, 9, 12, 16], [2, 5, 9, 12], [7, 11, 14, 17]], bass: [0, 0, 7, 0], pluck: 0.5, hat: 0.5 },
  funky: { bpm: 108, root: 52, chords: [[0, 3, 7, 10], [0, 3, 7, 10], [5, 8, 12, 15], [3, 7, 10, 14]], bass: [0, 12, 0, 7, 10, 0, 3, 5], pluck: 0.7, hat: 1 },
  tense: { bpm: 122, root: 45, chords: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-1, 3, 6]], bass: [0, 0, 0, 1], pluck: 0.8, hat: 1 },
  night: { bpm: 72, root: 50, chords: [[0, 3, 7, 14], [-2, 2, 5, 12], [-4, 0, 3, 10], [-5, -1, 2, 9]], bass: [0, 7], pluck: 0.35, hat: 0.15 },
  sunny: { bpm: 118, root: 60, chords: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], bass: [0, 7, 0, 7], pluck: 0.8, hat: 0.8 },
};

export function createAudio({ W, muted = false, onMute, log }) {
  let ctx = null, out = null, bus = null, buzz = null, R = mulberry32(3), tune = null; const P = W.player;
  const A = { muted, on: false };
  A.unlock = () => {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const C = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!C) return;
    try { ctx = new C(); } catch { return; }
    out = ctx.createGain(); out.gain.value = A.muted ? 0 : 0.8; const c = ctx.createDynamicsCompressor(); c.threshold.value = -16; c.ratio.value = 5; out.connect(c).connect(ctx.destination);
    bus = ctx.createGain(); bus.gain.value = 0.2; bus.connect(out);
    buzz = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = buzz.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; A.on = true;
  };
  A.mute = (v = !A.muted) => { A.muted = v; if (out) out.gain.setTargetAtTime(v ? 0 : 0.8, ctx.currentTime, 0.02); onMute?.(v); return v; };
  A.pause = (v) => { if (ctx) v ? ctx.suspend() : ctx.resume(); };
  // куда положить звук: громкость по дальности, сторона, глухота за спиной
  function spot(pos, vol, to = out) {
    const g = ctx.createGain(); g.gain.value = vol; g.move = () => {}; if (!pos) { g.connect(to); return g; }
    const p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; g.connect(f).connect(p).connect(to);
    g.move = (pos) => { const v = [pos[0] - P.pos[0], pos[1] - P.pos[1] - P.eye, pos[2] - P.pos[2]], d = Math.hypot(...v), a = angDiff(P.yaw, Math.atan2(-v[0], -v[2])); g.gain.value = vol / (1 + d * d * 0.045 + d * 0.06); p.pan.value = clamp(-Math.sin(a) * Math.min(1, d * 0.7), -0.9, 0.9); f.frequency.value = Math.abs(a) > 1.7 ? 2600 : 20000; }; g.move(pos); return g;
  }
  const NONE = { stop() {}, move() {} };      // ручка звука: stop() обрывает сразу, move(pos) переносит источник
  const handle = (o) => ({ stop() { o.gain.cancelScheduledValues(ctx.currentTime); o.gain.setTargetAtTime(0, ctx.currentTime, 0.004); setTimeout(() => o.disconnect(), 40); }, move: (pos) => o.move(pos) });
  const env = (g, t, v, a, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + a + d); };
  const tone = (to, { f, f2, d = 0.1, v = 0.3, a = 0.003, type = 'sine', at = 0 }) => { const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(Math.max(20, f), t); if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + a + d); env(g, t, v, a, d); o.connect(g).connect(to); o.start(t); o.stop(t + a + d + 0.03); };
  const hiss = (to, { f = 1200, f2, q = 0.8, d = 0.1, v = 0.3, a = 0.002, type = 'bandpass', at = 0 }) => { const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buzz; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + a + d); b.Q.value = q; env(g, t, v, a, d); s.connect(b).connect(g).connect(to); s.start(t, R() * 0.8); s.stop(t + a + d + 0.03); };
  const body = (to, m, v, p) => { const [f, mul, d, n, nf] = BODY[m] ?? BODY.plastic; mul.forEach((k, i) => tone(to, { f: f * k * p, f2: f * k * p * 0.86, d: d * (1 + v * 0.6) / (1 + i * 0.5), v: v * 0.5 * (1 - n * 0.5) / (1 + i * 0.7), type: i || m === 'metal' || m === 'glass' ? 'sine' : 'triangle' })); hiss(to, { f: nf * p, d: 0.03 + d * 0.25, v: v * n * 0.8, q: 0.7 }); if (v > 0.5) tone(to, { f: 95, f2: 50, d: 0.09, v: v * 0.4 }); };
  const S = {
    grab: (o, p) => { hiss(o, { f: 900 * p, f2: 2200, d: 0.05, v: 0.22 }); tone(o, { f: 420 * p, f2: 640 * p, d: 0.06, v: 0.2, type: 'triangle' }); }, put: (o, p) => { tone(o, { f: 380 * p, f2: 240 * p, d: 0.07, v: 0.22, type: 'triangle' }); hiss(o, { f: 700, d: 0.04, v: 0.14 }); },
    throw: (o, p) => hiss(o, { f: 500 * p, f2: 2600, d: 0.17, v: 0.42, a: 0.02, q: 1.4 }), swing: (o, p) => hiss(o, { f: 700 * p, f2: 1900, d: 0.11, v: 0.26, a: 0.015, q: 1.2 }), punch: (o, p) => { tone(o, { f: 190 * p, f2: 60, d: 0.12, v: 0.6 }); hiss(o, { f: 1400, d: 0.05, v: 0.4 }); },
    bonk: (o, p) => { tone(o, { f: 620 * p, f2: 250 * p, d: 0.16, v: 0.5, type: 'triangle' }); tone(o, { f: 180, f2: 70, d: 0.12, v: 0.45 }); }, jump: (o, p) => tone(o, { f: 240 * p, f2: 480 * p, d: 0.11, v: 0.16, type: 'triangle' }), step: (o, p) => { hiss(o, { f: 420 * p, d: 0.04, v: 0.14 }); tone(o, { f: 105 * p, f2: 70, d: 0.05, v: 0.12 }); }, thud: (o, p) => { tone(o, { f: 120 * p, f2: 42, d: 0.2, v: 0.8 }); hiss(o, { f: 320, d: 0.12, v: 0.4 }); },
    boing: (o, p) => { for (let i = 0; i < 3; i++) tone(o, { f: (190 + i * 40) * p, f2: (420 + i * 60) * p, d: 0.13, v: 0.3 / (i + 1), at: i * 0.07, type: 'triangle' }); }, click: (o, p) => { tone(o, { f: 1300 * p, f2: 700, d: 0.03, v: 0.25, type: 'square' }); hiss(o, { f: 2500, d: 0.02, v: 0.2 }); }, clack: (o, p) => { tone(o, { f: 520 * p, f2: 300, d: 0.05, v: 0.3, type: 'square' }); hiss(o, { f: 1500, d: 0.03, v: 0.3, at: 0.05 }); },
    suck: (o, p) => { hiss(o, { f: 380 * p, f2: 2600 * p, d: 0.24, v: 0.34, a: 0.05, q: 2.2 }); tone(o, { f: 210 * p, f2: 620 * p, d: 0.22, v: 0.14, a: 0.04 }); }, smack: (o, p) => { tone(o, { f: 250 * p, f2: 760 * p, d: 0.055, v: 0.42 }); tone(o, { f: 520 * p, f2: 130 * p, d: 0.1, v: 0.4, at: 0.05 }); hiss(o, { f: 1700 * p, d: 0.03, v: 0.4, at: 0.045 }); tone(o, { f: 105 * p, f2: 62, d: 0.16, v: 0.42, at: 0.08 }); }, rustle: (o, p) => [0, 0.07, 0.13].forEach((at, i) => hiss(o, { f: (900 + i * 420) * p, f2: 1500 * p, d: 0.07, v: 0.17 - i * 0.03, a: 0.015, q: 0.6, at })),
    pop: (o, p) => tone(o, { f: 320 * p, f2: 980 * p, d: 0.07, v: 0.4 }), squeak: (o, p) => { tone(o, { f: 900 * p, f2: 1500 * p, d: 0.09, v: 0.3, type: 'triangle' }); tone(o, { f: 1400 * p, f2: 800 * p, d: 0.12, v: 0.25, at: 0.1, type: 'triangle' }); }, whistle: (o, p) => tone(o, { f: 1500 * p, f2: 420 * p, d: 0.42, v: 0.22 }), gong: (o, p) => [1, 1.48, 2.09, 2.56, 3.4].forEach((k, i) => tone(o, { f: 130 * k * p, d: 1.8 / (1 + i * 0.4), v: 0.4 / (1 + i) })), drum: (o, p) => { tone(o, { f: 170 * p, f2: 62 * p, d: 0.22, v: 0.8 }); hiss(o, { f: 900, d: 0.05, v: 0.3 }); }, bell: (o, p) => [1, 2, 3.01].forEach((k, i) => tone(o, { f: 880 * k * p, d: 0.7 / (i + 1), v: 0.25 / (i + 1) })),
    ding: (o, p) => { tone(o, { f: 880 * p, d: 0.18, v: 0.25 }); tone(o, { f: 1318 * p, d: 0.25, v: 0.22, at: 0.07 }); }, coin: (o, p) => { tone(o, { f: 988 * p, d: 0.06, v: 0.22, type: 'square' }); tone(o, { f: 1318 * p, d: 0.22, v: 0.2, at: 0.06, type: 'square' }); }, task: (o, p) => [523, 659, 784, 1047].forEach((f, i) => tone(o, { f: f * p, d: 0.22, v: 0.26, at: i * 0.075, type: 'triangle' })), level: (o, p) => [392, 523, 659, 784, 1047, 1318].forEach((f, i) => tone(o, { f: f * p, d: 0.3, v: 0.25, at: i * 0.07, type: 'triangle' })), error: (o, p) => { tone(o, { f: 220 * p, f2: 170, d: 0.14, v: 0.25, type: 'square' }); tone(o, { f: 165 * p, f2: 120, d: 0.2, v: 0.25, type: 'square', at: 0.13 }); },
    roar: (o, p) => { tone(o, { f: 95 * p, f2: 58 * p, d: 0.75, v: 0.5, a: 0.06, type: 'sawtooth' }); tone(o, { f: 143 * p, f2: 80 * p, d: 0.6, v: 0.28, a: 0.08, type: 'square' }); hiss(o, { f: 420, f2: 190, d: 0.7, v: 0.5, a: 0.05, q: 0.6 }); }, shutter: (o) => { hiss(o, { f: 3800, d: 0.02, v: 0.5 }); hiss(o, { f: 2400, d: 0.035, v: 0.4, at: 0.06 }); }, beep: (o, p) => tone(o, { f: 1760 * p, d: 0.06, v: 0.18, type: 'square' }), splash: (o, p) => { hiss(o, { f: 900 * p, f2: 300, d: 0.35, v: 0.5, type: 'lowpass' }); for (let i = 0; i < 4; i++) tone(o, { f: 500 + R() * 600, f2: 1200, d: 0.05, v: 0.12, at: 0.05 + i * 0.05 }); }, static: (o) => { hiss(o, { f: 2200, d: 0.22, v: 0.3, q: 0.3 }); tone(o, { f: 90, d: 0.2, v: 0.12, type: 'sawtooth' }); }, honk: (o, p) => { tone(o, { f: 350 * p, d: 0.4, v: 0.2, type: 'sawtooth', a: 0.02 }); tone(o, { f: 440 * p, d: 0.4, v: 0.2, type: 'sawtooth', a: 0.02 }); }, page: (o) => hiss(o, { f: 3000, f2: 900, d: 0.16, v: 0.25 }), wear: (o, p) => { hiss(o, { f: 600, f2: 1600, d: 0.12, v: 0.25 }); tone(o, { f: 520 * p, f2: 780 * p, d: 0.1, v: 0.2, at: 0.06 }); }, zap: (o, p) => tone(o, { f: 1800 * p, f2: 120, d: 0.3, v: 0.25, type: 'sawtooth' }),
  };
  A.names = Object.keys(S); const last = new Map();
  /** Звук по имени; 'land.wood', 'break.glass', 'hit.metal' — по материалу. vol 0–1.5, pitch 1 — как есть. Возвращает { stop, move }. */
  A.sfx = (name, { pos, pitch = 1, vol = 1 } = {}) => {
    if (!ctx || A.muted || ctx.state !== 'running') return NONE; const t = ctx.currentTime; if (t - (last.get(name) ?? -1) < 0.03) return NONE; last.set(name, t);
    const o = spot(pos, vol), p = pitch * (0.96 + R() * 0.08), [k, m] = name.split('.');
    if (S[name]) S[name](o, p); else if (k === 'land' || k === 'hit') body(o, m, k === 'hit' ? 0.7 : 0.5, p);
    else if (k === 'break') { body(o, m, 1, p); const f = (BODY[m] ?? BODY.plastic)[0]; for (let i = 0; i < 7; i++) tone(o, { f: f * (0.8 + R() * 1.6) * p, d: 0.05 + R() * 0.12, v: 0.16, at: 0.02 + R() * 0.24, type: m === 'glass' || m === 'ceramic' ? 'sine' : 'triangle' }); hiss(o, { f: Math.max(900, f), d: 0.24, v: 0.42, q: 0.5 }); }
    else throw new Error('Нет звука ' + name);
    return handle(o);
  };
  /** Звук повторяется, пока не оборвёшь: every — секунд между повторами, pos — точка или функция → точка (источник ходит). → { stop, move } */
  A.loop = (name, { every = 0.6, pos, pitch, vol } = {}) => { const l = { name, every, pos, pitch, vol, at: 0, h: null }; loops.add(l); return { stop() { loops.delete(l); l.h?.stop(); }, move(p) { l.pos = p; } }; };
  const loops = new Set(), ring = () => { const t = performance.now() / 1000; for (const l of loops) { const pos = typeof l.pos === 'function' ? l.pos() : l.pos; if (pos) l.h?.move(pos); if (t >= l.at && ctx?.state === 'running') { l.at = t + l.every; l.h = A.sfx(l.name, { pos, pitch: l.pitch, vol: l.vol }); } } };
  /** Своя запись звука: fn(tone, hiss, pitch). */
  A.add = (name, fn) => { S[name] = (o, p) => fn((x) => tone(o, x), (x) => hiss(o, x), p); };
  /** Бормотание персонажа: voice — имя из VOICES или { pitch, wave, speed }, sec — сколько говорить. */
  A.voice = (voice, mood = 'calm', { sec = 0.8, pos, vol = 1 } = {}) => {
    if (!ctx || A.muted || ctx.state !== 'running') return NONE; const V = typeof voice === 'string' ? VOICES[voice] ?? VOICES.man : { ...VOICES.man, ...voice }, [mp, ms, mv] = MOODV[mood] ?? MOODV.calm, o = spot(pos, vol * mv * 0.5), f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), mix = ctx.createGain(); f1.type = f2.type = 'bandpass'; f1.Q.value = 5; f2.Q.value = 7; f1.connect(mix); f2.connect(mix); mix.gain.value = 2.4; mix.connect(o);
    let t = ctx.currentTime + 0.01; const end = t + sec, k = V.pitch * mp; let n = 0;
    while (t < end) {
      const d = (0.085 + R() * 0.075) / (ms * (V.speed ?? 1)), s = ctx.createOscillator(), g = ctx.createGain(), [a, b] = VOWEL[(R() * VOWEL.length) | 0], h = Math.sqrt(V.pitch / 150), p = k * (V.flat ? 1 : 0.86 + R() * 0.3 + (mood === 'surprised' ? n * 0.05 : 0)); s.type = V.wave ?? 'sawtooth'; s.frequency.setValueAtTime(p, t); s.frequency.linearRampToValueAtTime(p * (mood === 'angry' ? 0.82 : mood === 'panic' ? 1.25 : 0.95 + R() * 0.12), t + d);
      f1.frequency.setTargetAtTime(a * (0.75 + h * 0.25), t, 0.012); f2.frequency.setTargetAtTime(b * (0.75 + h * 0.25), t, 0.012); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.014); g.gain.setValueAtTime(0.5, t + d * 0.6); g.gain.linearRampToValueAtTime(0.0001, t + d); s.connect(g); g.connect(f1); g.connect(f2); s.start(t); s.stop(t + d + 0.02); t += d * (R() < 0.16 ? 1.9 : 1.08); n++;
    }
    return handle(o);
  };
  // ---------- музыка: аккорды, бас, перебор ----------
  /** Тема из TUNES, своя запись того же вида или null — тишина. vol — громкость. */
  A.music = (name, { vol = 0.2 } = {}) => { const T = name && (typeof name === 'string' ? TUNES[name] : name); if (name && !T) throw new Error('Нет темы ' + name); tune = T ? { ...T, i: 0, at: 0, R: mulberry32(9) } : null; A.tune = name; A.vol = vol; if (bus) bus.gain.setTargetAtTime(vol, ctx.currentTime, 0.2); };
  const hz = (n) => 440 * 2 ** ((n - 69) / 12);
  A.frame = () => {
    ring();
    if (!tune || !ctx || ctx.state !== 'running') return; const T = tune, q = 60 / T.bpm / 2; if (T.at < ctx.currentTime - 0.3) { T.at = ctx.currentTime + 0.06; bus.gain.value = A.vol; }
    while (T.at < ctx.currentTime + 0.18) {
      const at = T.at - ctx.currentTime, i = T.i, ch = T.chords[Math.floor(i / 8) % T.chords.length], s = i % 8;
      if (s === 0) ch.forEach((n, k) => tone(bus, { f: hz(T.root + n), d: q * 7, v: 0.13, a: 0.09, type: 'triangle', at: at + k * 0.012 }));
      if (s % (8 / Math.min(8, T.bass.length)) === 0) tone(bus, { f: hz(T.root - 24 + (T.chords.length ? ch[0] : 0) + T.bass[Math.floor(s / (8 / Math.min(8, T.bass.length))) % T.bass.length]), d: q * 1.5, v: 0.42, at, type: 'triangle' });
      if (T.R() < T.pluck) tone(bus, { f: hz(T.root + 12 + ch[(T.R() * ch.length) | 0]), d: 0.22, v: 0.15, at, type: 'sine' });
      if (T.hat && s % 2 && T.R() < T.hat) hiss(bus, { f: 7000, d: 0.03, v: 0.13, at, type: 'highpass' }); if (T.hat > 0.4 && s === 4) hiss(bus, { f: 1800, d: 0.09, v: 0.2, at }); if (T.hat > 0.4 && s % 4 === 0) tone(bus, { f: 110, f2: 45, d: 0.12, v: 0.5, at });
      T.at += q; T.i++;
    }
  };
  return A;
}
