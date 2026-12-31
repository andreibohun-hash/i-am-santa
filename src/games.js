/* I Am Santa Claus — встроенные игры. Чистые автоматы: ни DOM, ни three.js. Время — абсолютное, приходит аргументом.
   У каждой: input(что, значение, now) и tick(now); поля done, win, score, text. Проигрыша нет: не вышло — игра даёт ещё попытку.
   Игра на экране шлёт сюда стик, бросок или удар; бот в sim.mjs — то же самое. */
const { abs, sin, min, max, PI, floor } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v));

export const TUNE = {
  chimney: { need: [3, 4, 4], on: 0.35, off: 0.2, gap: 0.12, push: 0.26, k: 190, c: 17 },   // качков до вылета по размеру живота; порог стика и отпускания; самый частый качок, с; толчок, с; пружина
  train: { lap: 15, points: [0.2, 0.45, 0.7], dead: 4 },                         // круг, с; где стрелки; сколько стоит в тупике, с
  bike: { steps: 6, trick: 3 },                                                  // шаг с перевёрнутой картинкой (с нуля)
  wrap: { sides: 4, sweep: 1.1, from: 0.6, to: 0.9 },                            // натяжение скотча: зелёная зона
  garland: { bulbs: 12 },
  snowballs: { need: 10, sec: 45, bow: 3.5, targets: 5 },                        // кланяется столько секунд
  dance: { beats: 16, gap: 0.62, first: 1.2, early: 0.24, need: 10 },            // окно попадания ±, с
  bowling: { pins: 6, body: [0.3, 0.5, 0.8], throws: 3 },
  sort: { need: 12, sec: 45 },
  feed: { need: 8, sec: 70, wave: 1.5, window: 0.3 },
  airdrop: { need: 5, speed: 13, fall: 1.35, gap: 26, window: 2.2, chimneys: 9 },
};

export const GAMES = {
  /** Раскачка: каждый толчок стика — качок, в любом ритме. Набрал нужное число — вылетел. Держать стик на месте мало. */
  chimney(rnd, { size = 1 } = {}) {
    const T = TUNE.chimney, need = T.need[size];
    const g = { done: false, win: false, x: 0, v: 0, u: 0, last: null, out: 1, score: 0, n: 0, need, side: 0, at: -9, free: true,
      input(k, v) { if (k === 'stick') g.u = clamp(v, -1, 1); },
      tick(now) {
        if (g.last === null) { g.last = now; return; }
        let dt = min(0.2, now - g.last); g.last = now; if (abs(g.u) < T.off) g.free = true;
        const s = g.u > 0 ? 1 : -1; if (abs(g.u) > T.on && (s !== g.side || g.free) && now - g.at > T.gap) { g.side = s; g.free = false; g.n++; g.at = now; g.score = g.n / need; }
        const amp = min(1, 0.35 + 0.65 * g.n / need) * g.side, to = now - g.at < T.push ? amp : amp * 0.25;
        while (dt > 0) { const h = min(dt, 1 / 120); g.v += ((to - g.x) * T.k - g.v * T.c) * h; g.x += g.v * h; dt -= h; }
        if (g.n >= need && now - g.at > T.push * 0.8) g.done = g.win = true;
      } };
    return g;
  },
  /** Поезд: input('switch', k) переключает стрелку k. Открыта, когда поезд подошёл, — груз взят; забыл закрыть — тупик. */
  train(rnd) {
    const T = TUNE.train;
    const g = { done: false, win: false, s: 0, open: [false, false, false], took: [false, false, false], held: 0, last: null, score: 0,
      input(k, v) { if (k === 'switch') g.open[v] = !g.open[v]; },
      tick(now) {
        if (g.last === null) { g.last = now; return; }
        const dt = now - g.last; g.last = now;
        if (now < g.held) return;
        const a = g.s, b = a + dt / T.lap; g.s = b % 1;
        T.points.forEach((p, k) => { if (a < p && b >= p && g.open[k]) { if (g.took[k]) { g.held = now + T.dead; g.open[k] = false; } else { g.took[k] = true; g.score++; } } });
        if (g.score === 3) g.done = g.win = true;
      } };
    return g;
  },
  /** Велосипед: input('part', i). На шаге trick картинка перевёрнута — нужна деталь, которая на ней НЕ нарисована. */
  bike(rnd) {
    const T = TUNE.bike, order = [0, 1, 2, 3, 4, 5]; for (let i = 5; i > 0; i--) { const j = floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const g = { done: false, win: false, step: 0, clank: 0, score: 0, order,
      shows() { return g.step === T.trick ? order[T.trick + 1] : order[g.step]; },
      input(k, v) { if (k !== 'part' || g.done) return; if (v === order[g.step]) { g.step++; g.score = g.step; if (g.step === T.steps) g.done = g.win = true; } else { g.clank++; g.noise = 0.35; } },
      tick() {} };
    return g;
  },
  /** Скотч: hold true — тянешь, hold false — отрезал. Зелёная зона TUNE.wrap; мимо — складка. Две складки подряд — эта сторона держится на объятиях. */
  wrap() {
    const T = TUNE.wrap;
    const g = { done: false, win: false, side: 0, good: 0, miss: 0, at: null, score: 0,
      pull: (now) => (g.at === null ? 0 : clamp((now - g.at) / T.sweep, 0, 1.3)),
      input(k, v, now) {
        if (k !== 'hold' || g.done) return;
        if (v) { g.at = now; return; }
        if (g.at === null) return;
        const p = g.pull(now); g.at = null;
        if (p >= T.from && p <= T.to) { g.good++; g.side++; g.miss = 0; } else if (++g.miss === 2) { g.side++; g.miss = 0; }
        g.score = g.good; if (g.side >= T.sides) g.done = g.win = true;
      }, tick() {} };
    return g;
  },
  /** Гирлянда: input('probe', i) — отвёртка-тестер горит, если ток до лампы i ещё доходит; input('swap', i) — заменить. */
  garland(rnd) {
    const n = TUNE.garland.bulbs, dead = floor(rnd() * n);
    const g = { done: false, win: false, n, zaps: 0, probes: 0, lit: null, score: 0,
      input(k, v) { if (g.done) return; if (k === 'probe') { g.probes++; g.lit = v <= dead; } if (k === 'swap') { if (v === dead) g.done = g.win = true; else { g.zaps++; g.noise = 0.3; } } },
      tick() {} };
    return g;
  },
  /** Тир: input('hit', цель). Кто поклонился, тот пропускает. Время идёт с первого попадания. */
  snowballs() {
    const T = TUNE.snowballs, bow = Array(T.targets).fill(-1);
    const g = { done: false, win: false, score: 0, until: Infinity, tries: 1, bow, up: (now) => bow.map((b, i) => (now >= b ? i : -1)).filter((i) => i >= 0),
      input(k, v, now) { if (k !== 'hit' || g.done || now < bow[v]) return; if (!g.score) g.until = now + T.sec; bow[v] = now + T.bow; if (++g.score >= T.need) g.done = g.win = true; },
      tick(now) { if (!g.done && now > g.until) { g.score = 0; g.until = Infinity; g.tries++; } } };
    return g;
  },
  /** Танец: шаги L R J и F («замри»). input('move', шаг, now) в такт; на F — ничего не нажимать. Не хватило — играет ещё раз. */
  dance(rnd) {
    const T = TUNE.dance;
    const g = { done: false, win: false, score: 0, tries: 1, t0: null, song: [], hit: [],
      write() { g.song = Array.from({ length: T.beats }, (_, i) => (i % 5 === 4 ? 'F' : 'LRJ'[floor(rnd() * 3)])); g.hit = g.song.map((m) => m === 'F'); },
      beat: (i) => g.t0 + T.first + i * T.gap,
      input(k, v, now) { if (k !== 'move' || g.t0 === null) return; const i = Math.round((now - g.t0 - T.first) / T.gap); if (i < 0 || i >= T.beats || abs(now - g.beat(i)) > T.early) return; g.hit[i] = g.song[i] === v; },
      tick(now) {
        if (g.t0 === null) { g.t0 = now; g.write(); return; }
        if (now > g.beat(T.beats - 1) + T.early && !g.done) { g.score = g.hit.filter(Boolean).length; if (g.score >= T.need) g.done = g.win = true; else { g.tries++; g.t0 = now; g.write(); } }
      } };
    return g;
  },
  /** Боулинг собой: input('slide', { aim }) — ошибка прицела в метрах от оси. Чем шире живот, тем больше кеглей. */
  bowling(rnd, { size = 1 } = {}) {
    const T = TUNE.bowling, pins = [[0, 0], [-0.7, 1], [0.7, 1], [-1.4, 2], [0, 2], [1.4, 2]], up = new Set(pins.keys());
    const g = { done: false, win: false, score: 0, throws: 0, size, up,
      input(k, v) {
        if (k !== 'slide' || g.done) return; g.throws++;
        const reach = T.body[size] + 0.28; let more = [...up].filter((i) => abs(pins[i][0] - v.aim) < reach);
        while (more.length) { const next = []; for (const i of more) { up.delete(i); for (const j of up) if (pins[j][1] > pins[i][1] && abs(pins[j][0] - pins[i][0]) < 0.45 + T.body[size] * 0.5) next.push(j); } more = [...new Set(next)].filter((j) => up.has(j)); }
        g.score = T.pins - up.size; if (!up.size) g.done = g.win = true; else if (g.throws % T.throws === 0) pins.forEach((_, i) => up.add(i));
      }, tick() {} };
    return g;
  },
  /** Почта: input('bin', 0|1|2). Ошибся — письмо вернётся в конец. */
  sort(rnd) {
    const T = TUNE.sort, deal = () => Array.from({ length: T.need }, () => floor(rnd() * 3));
    const g = { done: false, win: false, score: 0, wrong: 0, tries: 1, pile: deal(), until: Infinity,
      input(k, v, now) { if (k !== 'bin' || g.done) return; if (g.until === Infinity) g.until = now + T.sec; const l = g.pile.shift(); if (l === v) g.score++; else { g.wrong++; g.pile.push(l); } if (!g.pile.length) g.done = g.win = true; },
      tick(now) { if (!g.done && now > g.until) { g.pile = deal(); g.score = 0; g.until = Infinity; g.tries++; } } };
    return g;
  },
  /** Олени на лету: input('throw', упреждение) — нужно попасть в lead ± window. */
  feed(rnd) {
    const T = TUNE.feed;
    const g = { done: false, win: false, score: 0, lead: 0.5, next: 0, tries: 1, until: Infinity,
      input(k, v, now) { if (k !== 'throw' || g.done || now < g.next) return; if (g.until === Infinity) g.until = now + T.sec; g.next = now + T.wave; if (abs(v - g.lead) < T.window) g.score++; g.lead = 0.3 + rnd() * 0.9; if (g.score >= T.need) g.done = g.win = true; },
      tick(now) { if (!g.done && now > g.until) { g.score = 0; g.until = Infinity; g.tries++; } } };
    return g;
  },
  /** Сброс с саней: input('drop', null, now). Подарок летит fall секунд со скоростью саней — отпускать раньше трубы. */
  airdrop(rnd) {
    const T = TUNE.airdrop;
    const g = { done: false, win: false, score: 0, t0: null, hit: new Set(), tries: 1, spots: [],
      lay() { let x = 24; g.spots = Array.from({ length: T.chimneys }, () => (x += T.gap * (0.8 + 0.5 * rnd()))); },
      x: (now) => (now - g.t0) * T.speed,
      input(k, _, now) { if (k !== 'drop' || g.t0 === null || g.done) return; const land = g.x(now) + T.speed * T.fall; g.spots.forEach((s, i) => { if (abs(s - land) < T.window) g.hit.add(i); }); g.score = g.hit.size; if (g.score >= T.need) g.done = g.win = true; },
      tick(now) { if (g.t0 === null) { g.t0 = now; g.lay(); return; } if (!g.done && g.x(now) > g.spots.at(-1) + 10) { g.t0 = now; g.hit.clear(); g.score = 0; g.tries++; g.lay(); } } };
    return g;
  },
};
