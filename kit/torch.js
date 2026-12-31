/* kit/torch.js — фонарик в чьей-то руке: кто держит, куда целит, куда попал и светит ли в глаза. Без картинки: в node считается так же.
   Сам свет, пятно, пыль в луче и ослепление рисует kit/beam.js. Луч в месте один. */
import { clamp, spring, add, sub, mul, dot, len, norm, angDiff, DEG } from './math.js';

export const TORCH = {
  POWER: 48, SPREAD: 16, COLOR: '#ffdfae',      // сила в середине луча; градусов от середины до края пятна; цвет лампы накаливания
  STIFF: 90, DAMP: 0.62,                         // рука ведёт луч пружиной: быстро и с перелётом
  SHAKE: 0.35,                                   // градусов: рука живая
  TURN: 80,                                      // на сколько градусов рука уводит луч от груди вбок
  FAR: 14,                                       // м: дальше луч не меряем
};
const FACE = 0.8;      // косинус, с которого луч начинает задевать глаза: около 37°

/** W — мир, bus — события: torch {on, by}, torch.eyes {on} — начал и перестал светить в глаза. */
export function createTorch({ W, emit = () => {} }) {
  const P = W.player, X = [0, 1, 2].map(() => ({ x: 0, v: 0 })), T = { by: null, on: false, level: 0, power: 1, flare: 0, spread: TORCH.SPREAD, color: TORCH.COLOR, at: [0, 0, 0], dir: [0, 0, 1], point: [0, 0, 0], was: [0, 0, 0], face: 0, dist: 99, eyes: false, hit: { pos: [0, 0, 0], n: [0, 1, 0], id: null, what: 'world', dist: 0 }, target: null, shake: 1 };
  let want = 0, rate = 12, soft = null, fresh = true, plan = null;
  const who = () => typeof T.by === 'string' && T.by !== 'player' ? W.npc(T.by) : null;
  /** Точка, куда целит: функция (now, n) → точка, 'player' и 'face' — глаза игрока, 'belly' — живот, id вещи или человека, [x, y, z], null — вперёд по взгляду. */
  const spot = (x, n) => {
    if (typeof x === 'function') x = x(W.t, n);
    if (x === null || x === undefined) { const y = n ? n.yaw + (n.headYaw ?? 0) * 0.8 : P.yaw + Math.PI, h = n ? n.height * 0.8 : P.eye, o = n ? n.pos : P.pos, c = n ? -0.12 : Math.tan(P.pitch); return add(o, [Math.sin(y) * 5, h + c * 5, Math.cos(y) * 5]); }
    return W.gazeAt(x, n);
  };
  /** Ладонь держателя в осях мира: где её хочет видеть фонарик. Живую ладонь потом отдаёт картинка (n.handPos). */
  T.grip = (n) => { const y = n.yaw, h = n.height / 1.7, up = clamp(T.dir[1], -0.7, 0.8), s = n.sits ? 0.7 : 1; return add(n.pos, [-Math.cos(y) * 0.2 * h + Math.sin(y) * 0.27 * h, (1.13 * s + up * 0.2) * h, Math.sin(y) * 0.2 * h + Math.cos(y) * 0.27 * h]); };
  const lens = () => { const n = who(); if (n) return add(T.held && n.handPos ? n.handPos : T.grip(n), mul(T.dir, 0.1)); if (T.by === 'player') return add(W.eye(), [Math.cos(P.yaw) * 0.18, -0.2, -Math.sin(P.yaw) * 0.18]); return add(T.put ?? [0, 1, 0], mul(T.dir, 0.1)); };

  /** Дать фонарик: персонаж, его id, 'player' или { at, to } — лежит и светит. null — убрать. */
  T.give = (x, { on = true } = {}) => { const old = who(); if (old) old.torch = null; T.by = x && (x.id ?? (typeof x === 'string' ? x : 'spot')); T.put = x?.at ?? null; if (x?.to) T.target = x.to; fresh = true; const n = who(); if (n) n.torch = T; T.switch(!!x && on, 0); return T; };
  /** Включить или погасить; sec — за сколько разгорается. */
  T.switch = (on = true, sec = 0.05) => { want = on ? 1 : 0; rate = 1 / Math.max(sec, 1e-3); if (on !== T.on) { T.on = on; emit('torch', { on, by: T.by }); } if (!sec) T.level = want; return T; };
  /** Навести. sec — примерно за сколько доедет; без него — как рука: 0,3 с с перелётом. shake — насколько дрожит рука. */
  T.aim = (x, { sec = 0.3, shake = 1, damp = TORCH.DAMP } = {}) => { T.damp = damp; T.target = x ?? null; soft = (0.3 / Math.max(0.06, sec)) ** 2; T.shake = shake; plan = null; return T; };
  /** Шарить перед собой: wide — градусов в сторону, far — м, y — на какой высоте, sec — за сколько туда и обратно; near: true — раз за проход луч скользит рядом с игроком. */
  T.scan = ({ wide = 40, far = 4, y = 0.4, sec = 3, near = false, shake = 1 } = {}) => { const t0 = W.t, w = Math.PI * 2 / sec; return T.aim((now, n) => { const t = now - t0, s = Math.sin(t * w), b = n ? n.yaw : P.yaw + Math.PI, o = n ? n.pos : P.pos; if (near && n) { const u = (t / sec) % 2, me = W.eye(); if (u > 1 && len(sub(me, n.pos)) < 10 && W.ray(T.at, me, { ignore: [T.by] }).clear) { const k = (u - 1) * 2 - 1, d = norm([me[0] - o[0], 0, me[2] - o[2]]); return [me[0] - d[2] * k * 2.4, me[1] - 0.55 - (1 - Math.abs(k)) * 0.2, me[2] + d[0] * k * 2.4]; } } const a = b + s * wide * DEG; return [o[0] + Math.sin(a) * far, o[1] + y + Math.sin(t * w * 0.62) * 0.55, o[2] + Math.cos(a) * far]; }, { sec: 0.45, shake }); };
  /** Луч дёрнулся: k — рывок м/с, flare — вспыхнул ярче и отпустил. */
  T.jerk = (k = 6, flare = 0.7) => { for (let i = 0; i < 3; i++) X[i].v += Math.sin(W.t * 91 + i * 2.1) * k; T.flare = Math.max(T.flare, flare); return T; };
  /** Водить по точкам по кругу: T.sweep(['belly', 'face', [x, y, z]], { sec: 0.6, hold: 0.8 }). */
  T.sweep = (list, { sec = 0.5, hold = 0.8, loop = true, shake = 1 } = {}) => { T.aim(list[0], { sec, shake }); plan = { list, i: 0, at: W.t + sec + hold, step: sec + hold, loop, sec, shake }; return T; };
  /** Где середина луча для картинки: k — доля такта. */
  T.ray = (k = 1) => { const p = T.was.map((v, i) => v + (T.point[i] - v) * k); return p; };

  T.step = (dt) => {
    T.level += clamp(want - T.level, -dt * rate, dt * rate); T.flare *= Math.exp(-dt / 0.3); if (!T.by) { T.face = 0; if (T.eyes) { T.eyes = false; emit('torch.eyes', { on: false }); } return; }
    if (plan && W.t > plan.at) { plan.i++; if (plan.i >= plan.list.length && !plan.loop) plan = null; else { const p = plan; T.aim(p.list[p.i % p.list.length], p); plan = p; p.at = W.t + p.step; } }
    const n = who(); if (n && n.state !== 'up' && T.on && n.state === 'down') T.shake = 0; let to = spot(T.target, n) ?? T.point; const o = lens();
    if (n) { const v = sub(to, o), y = Math.atan2(v[0], v[2]), d = angDiff(n.yaw, y), c = clamp(d, -TORCH.TURN * DEG, TORCH.TURN * DEG); if (c !== d) { const r = Math.hypot(v[0], v[2]); to = [o[0] + Math.sin(n.yaw + c) * r, to[1], o[2] + Math.cos(n.yaw + c) * r]; } }
    // пружина по самой точке: луч догоняет цель и чуть проскакивает
    T.was = [...T.point]; for (let i = 0; i < 3; i++) { if (fresh) { X[i].x = to[i]; X[i].v = 0; } else spring(X[i], to[i], dt, TORCH.STIFF * (soft ?? 1), T.damp ?? TORCH.DAMP); } fresh = false; const D0 = Math.max(0.4, len(sub(to, o))), w = TORCH.SHAKE * DEG * D0 * T.shake, t = W.t;
    T.point = [X[0].x + (Math.sin(t * 2.3) + Math.sin(t * 5.1 + 1) * 0.5) * w, X[1].x + (Math.sin(t * 2.9 + 2) + Math.sin(t * 6.7) * 0.4) * w, X[2].x + Math.sin(t * 2.6 + 4) * w];
    T.dir = norm(sub(T.point, o)); T.at = lens();
    // куда попал: стена, вещь, человек или сам игрок
    const far = add(T.at, mul(T.dir, TORCH.FAR)), h = W.ray(T.at, far, { ignore: [T.by], normal: true }), id = h.by?.id ?? null, body = T.by === 'player' ? null : P.touch(T.at, T.dir); let H = { pos: h.clear ? far : h.pos, n: h.n ?? mul(T.dir, -1), id, dist: h.clear ? TORCH.FAR : len(sub(h.pos, T.at)), what: h.clear ? 'air' : h.by?.kind === 'npc' || h.by?.kind === 'prop' ? h.by.kind : 'world' };
    if (body && body.dist < H.dist) H = { ...body, id: 'player' }; T.hit = H;
    // в глаза: угол от середины луча до глаз и не заслонено ли
    const e = W.eye(), v = sub(e, T.at), d = len(v); T.dist = d; const c = T.by === 'player' ? 0 : dot(T.dir, v) / Math.max(d, 1e-3); let f = T.on ? clamp((c - FACE) / (1 - FACE)) : 0; if (f > 0 && !W.ray(T.at, e, { ignore: [T.by] }).clear) f = 0; T.face = f;
    const eyes = f > 0.86; if (eyes !== T.eyes) { T.eyes = eyes; emit('torch.eyes', { on: eyes, dist: Math.round(d * 100) / 100 }); }
  };
  return T;
}
