/* kit/world.js — мир без картинки: физика (Rapier), игрок, прицел, взять/бросить/ударить, зоны, разбивание, тела персонажей.
   Ни DOM, ни three.js: этот же файл гоняет sim.mjs. Наружу — только события в шину (таблица в docs/KIT.md).
   Время — игровые секунды W.t, шаг фиксированный. Метры, килограммы, градусы в таблицах, радианы внутри. */
import { build, colliderOf } from './shapes.js';
import { DEG, clamp, lerp, ease, angDiff, add, sub, mul, mad, dot, len, norm, dist, flat, mix, qEuler, qAxis, qMul, qRot, qInv, qSlerp, dirOf, yawTo, rayBox, Q0 } from './math.js';
import { createNav } from './nav.js';
import { makeLens, boxInLens } from './lens.js';

export const FEEL = {
  STEP: 1 / 60,          // с: такт физики; картинка интерполируется между тактами
  RUN_TAU: 0.055,        // с: за столько игрок набирает скорость на земле
  AIR_TAU: 0.28,         // то же в воздухе
  COYOTE: 0.11,          // с: прыжок ещё сработает после схода с края
  BUFFER: 0.14,          // с: прыжок, нажатый чуть раньше приземления, не теряется
  CLIMB: 0.6,            // м: настолько выше прыжка игрок ещё подтянется на край
  STEP_UP: 0.3,          // м: ступенька, на которую заходят не прыгая
  CONE: 11,              // градусов: полуугол притяжения прицела к предмету
  CONE_NEAR: 20,         // то же вплотную (ближе 0,8 м)
  TAP_CONE: 5.5,         // промах пальца мимо предмета, который прощается при тапе
  LUNGE: 2.4,            // м: на столько дальше вытянутой руки тап ещё понимает, о чём речь, — событие far
  STICKY: 3,             // градусов форы у предмета, который уже в прицеле: цель не мигает между соседями
  THROW: 12.5,           // м/с: бросок лёгкого предмета
  THROW_PER_KG: 0.9,     // настолько медленнее за каждый килограмм
  THROW_MIN: 5.5,
  THROW_T: 0.95,         // с: дальше этого времени полёта предмет не дотягивает до точки прицела
  ASSIST: 6,             // градусов: помощь прицела при броске к персонажам и мишеням
  ASSIST_LOB: 5,         // то же для навесных мишеней: кольцо, корзина (у зоны можно своё — target: { lob, angle, help })
  ASSIST_LOB_K: 0.35,    // насколько подтягивать навесной бросок: точный (до 2°) залетает почти всегда, небрежный — через раз
  ASSIST_K: 0.65,        // насколько подтягивать (1 — точно в цель)
  PUNCH: 4.2,            // м/с: разгон килограммового предмета ударом пустой руки
  PUNCH_REACH: 1.9,      // м
  PUNCH_LAG: 0.08,       // с: от нажатия до касания — столько летит кулак
  REST: 0.4,             // с покоя в зоне до события place
  MODELS: 240,           // столько разных моделей держим готовыми, лишние забываем при props.remove
  GHOST: 0.35,           // с: брошенное не задевает самого игрока
};
// трение, упругость, громкость, с какой скорости бьётся по умолчанию
export const MATS = {
  plastic: { fr: 0.55, re: 0.35, loud: 0.5, brk: 7 }, wood: { fr: 0.65, re: 0.22, loud: 0.7, brk: 7 }, glass: { fr: 0.4, re: 0.12, loud: 0.9, brk: 3.6 },
  ceramic: { fr: 0.5, re: 0.12, loud: 0.85, brk: 3.6 }, metal: { fr: 0.45, re: 0.25, loud: 1, brk: 12 }, soft: { fr: 0.9, re: 0.05, loud: 0.12, brk: 99 },
  rubber: { fr: 0.8, re: 0.78, loud: 0.35, brk: 99 }, paper: { fr: 0.7, re: 0.05, loud: 0.15, brk: 99 }, food: { fr: 0.8, re: 0.08, loud: 0.2, brk: 6 },
  stone: { fr: 0.8, re: 0.08, loud: 0.8, brk: 14 },
};
const G = { STATIC: 1, PROP: 2, PLAYER: 4, NPC: 8, GHOST: 16, GLASS: 32 };      // GLASS — твёрдое, но взгляд проходит
const grp = (me, wants) => (me << 16) | wants;
const GR = {
  static: grp(G.STATIC, 0xffff), glass: grp(G.GLASS, 0xffff), prop: grp(G.PROP, 63), ghost: grp(G.GHOST, 59), player: grp(G.PLAYER, 43), npc: grp(G.NPC, 55), off: 0,
  phase: grp(G.GHOST, G.PROP | G.GHOST), see: grp(0xffff, G.STATIC), wall: grp(0xffff, G.STATIC | G.GLASS), solid: grp(0xffff, G.STATIC | G.PROP | G.GHOST | G.GLASS), all: grp(0xffff, 59),
};
const V = (a) => ({ x: a[0], y: a[1], z: a[2] }), QV = (q) => ({ x: q[0], y: q[1], z: q[2], w: q[3] });
const A = (v) => [v.x, v.y, v.z], AQ = (q) => [q.x, q.y, q.z, q.w];
const turnOf = (o) => o.q ? [...o.q] : o.rot ? qEuler(...o.rot) : qEuler(0, o.yaw ?? 0, 0);

export function createWorld({ RAPIER, bus, player: pl = {}, pal = null }) {
  const g = pl.gravity ?? 9.8, R = new RAPIER.World({ x: 0, y: -g, z: 0 }), eq = new RAPIER.EventQueue(true), Ray = RAPIER.Ray, CD = RAPIER.ColliderDesc, BD = RAPIER.RigidBodyDesc;
  R.timestep = FEEL.STEP;
  const names = new Map(), byCol = new Map(), models = new Map(), timers = [];
  let auto = 0, mute = true;
  const W = { R, t: 0, dt: FEEL.STEP, statics: [], props: [], npcs: [], zones: [], lib: new Map(), spots: new Map(), mute: (v) => { mute = v; } };
  const uid = (tag, list) => { const base = tag ?? 'obj', n = (names.get(base) ?? 0) + 1; names.set(base, n); const id = n === 1 ? base : `${base}-${n}`; return list.some((o) => o.id === id) ? uid(tag, list) : id; };      // ball, ball-2, ball-3: порядок создания — и есть имя, id не меняется никогда
  const emit = (kind, d) => { if (!mute) return bus.emit(kind, { t: W.t, ...d }); };
  const about = (p, by) => ({ id: p.id, tag: p.tag, by: by ?? p.by ?? 'world', pos: [...p.pos] });
  W.emit = emit;
  /** Игровой таймер: fn через sec секунд. Возвращает отмену. */
  W.after = (sec, fn) => { const o = { at: W.t + sec, fn }; timers.push(o); return () => { o.fn = null; }; };
  const modelOf = (parts, opt) => { const key = JSON.stringify([parts, opt]); let m = models.get(key); if (!m) models.set(key, m = build(parts, { pal, ...opt })); return m; };

  // ---------- неподвижное ----------
  const colDesc = (s) => s.t === 'mesh' ? CD.trimesh(s.pts, s.idx) : s.t === 'ball' ? CD.ball(s.r) : s.t === 'box' ? CD.cuboid(...s.h) : s.t === 'cyl' ? CD.cylinder(s.h, s.r) : CD.convexHull(s.pts) ?? CD.cuboid(...s.h);
  function fixed(o, shape, q, p, clear) {      // коллайдер неподвижной вещи: p, q — место модели; clear — прозрачная для взгляда
    const m = MATS[o.mat ?? 'wood'], off = shape.t === 'hull' || shape.t === 'mesh' ? [0, 0, 0] : qRot(q, shape.c);
    const c = R.createCollider(colDesc(shape).setTranslation(...add(p, off)).setRotation(QV(q)).setFriction(o.friction ?? 0.8)
      .setRestitution(o.bounce ? 0.95 : m.re * 0.6).setCollisionGroups(clear ? GR.glass : GR.static));
    byCol.set(c.handle, { static: o }); o.cols.push(c);
  }
  /** Невидимая оболочка места: shape — { t: 'box' | 'hull' | 'mesh', … } в осях вещи. */
  W.solid = (o, shape) => { const s = { kind: 'static', ...o, tag: o.tag ?? null, pos: [...(o.at ?? [0, 0, 0])], q: turnOf(o), cols: [], visible: false }; fixed(s, shape, s.q, s.pos, o.clear); W.statics.push(s); return s; };
  /** Модель из таблицы деталей. solid: 'parts' — каждая деталь отдельно (под столом можно пролезть), 'box' — габарит, 'hull' — оболочка, false — сквозь. */
  W.model = (o) => {
    const s = { kind: 'static', ...o, id: o.id ?? uid(o.tag ?? 'static', W.statics), tag: o.tag ?? null, pos: [...(o.at ?? [0, 0, 0])], q: turnOf(o), cols: [] };
    s.model = modelOf(o.parts, { cell: o.cell ?? 0.7, shade: o.shade ?? 0 });
    const solid = o.solid ?? 'parts';
    if (solid === 'parts') for (const d of o.parts.flatMap((x) => x.m ? [x, { ...x, m: 0, p: [-(x.p?.[0] ?? 0), x.p?.[1] ?? 0, x.p?.[2] ?? 0], r: x.r && [x.r[0], -x.r[1], -x.r[2]] }] : [x])) {
      if (d.ghost) continue;
      const one = [{ ...d, m: 0 }], m = modelOf(one, {});
      if (Math.max(...m.box.h) < 0.03) continue;
      fixed(s, d.g === 'f' ? { t: 'box', c: [m.box.c[0], m.box.c[1] - 0.25, m.box.c[2]], h: [m.box.h[0], 0.25, m.box.h[2]] } : colliderOf(m, one, d.g === 'b' && !d.r ? 'box' : undefined), s.q, s.pos, d.a < 1);
    } else if (solid) fixed(s, colliderOf(s.model, o.parts, solid === 'hull' ? 'hull' : 'box'), s.q, s.pos, o.parts.every((d) => d.a < 1));
    W.statics.push(s);
    return s;
  };
  W.box = (o) => W.model({ ...o, parts: [{ g: 'b', c: o.color, s: o.size, p: [0, o.size[1] / 2, 0], round: o.round, glow: o.glow, a: o.alpha ?? o.a }], solid: o.solid === false ? false : 'box' });
  /** Пол: at — центр поверхности. check: [цвет, цвет], tile — клетка в метрах; planks: true — доски вдоль z. */
  W.plane = (o) => W.model({ cell: Math.max(0.7, Math.max(...o.size) / 24), ...o, parts: [{ g: 'f', c: o.color, c2: o.check?.[1] ?? o.color2, ...(o.check && { c: o.check[0] }), planks: o.planks, tile: o.tile, s: [o.size[0], 0, o.size[1]], glow: o.glow }], solid: o.solid === false ? false : 'parts' });
  /** Скат: size [ширина, высота, длина], поднимается к -z. */
  W.ramp = (o) => W.model({ ...o, parts: [{ g: 'w', c: o.color, s: o.size, p: [0, o.size[1] / 2, 0] }], solid: 'hull' });
  /** Лестница: видно ступени, ходят по невидимому скату — ни рывков, ни застреваний. */
  W.stairs = (o) => {
    const n = o.steps ?? Math.max(2, Math.round(o.size[1] / 0.2)), [w, h, d] = o.size;
    const s = W.model({ ...o, parts: Array.from({ length: n }, (_, i) => ({ g: 'b', c: o.color, s: [w, h * (i + 1) / n, d / n], p: [0, h * (i + 1) / n / 2, d / 2 - d * (i + 0.5) / n] })), solid: false });
    const m = modelOf([{ g: 'w', s: o.size, p: [0, h / 2, 0] }], {});
    fixed(s, colliderOf(m, [{ g: 'w', s: o.size }], 'hull'), s.q, s.pos);
    return s;
  };
  /** Комната: стены по периметру с проёмами. open: [{ side: 'n'|'s'|'e'|'w', x: центр вдоль стены, w, h, y: низ }]; n — это -z, e — это +x. */
  W.room = (o) => {
    const [w, h, d] = o.size, th = o.thick ?? 0.2, [X, Y, Z] = o.at ?? [0, 0, 0], out = [];
    for (const side of ['n', 's', 'e', 'w']) {
      if (o.skip?.includes(side)) continue;
      const ns = side === 'n' || side === 's', L = ns ? w + th * 2 : d, sg = side === 'n' || side === 'w' ? -1 : 1;
      const put = (a, b, y0, y1, extra) => {      // кусок стены от a до b вдоль, от y0 до y1 по высоте
        if (b - a < 0.01 || y1 - y0 < 0.01) return;
        const m = (a + b) / 2, off = sg * ((ns ? d : w) / 2 + th / 2);
        out.push(W.box({ color: o.colors?.[side] ?? o.color, round: 0.001, mat: 'stone', ...extra, at: ns ? [X + m, Y + y0, Z + off] : [X + off, Y + y0, Z + m], size: ns ? [b - a, y1 - y0, th] : [th, y1 - y0, b - a] }));
      };
      let from = -L / 2;
      for (const q of (o.open ?? []).filter((q) => q.side === side).sort((p, q) => p.x - q.x)) {
        const a = q.x - q.w / 2, b = q.x + q.w / 2, y = q.y ?? 0;
        put(from, a, 0, h); put(a, b, 0, y); put(a, b, y + q.h, h); from = b;
      }
      put(from, L / 2, 0, h);
    }
    if (o.ceiling) out.push(W.box({ color: o.ceiling, round: 0.001, at: [X, Y + h, Z], size: [w + th * 2, th, d + th * 2] }));
    return out;
  };
  /** Зона: коробка, низ по центру в at. target: true — помощь прицела при броске; { lob: 0.9 } — ещё и навесом, как в кольцо. */
  W.zone = (o) => { const z = { kind: 'zone', target: null, ...o, id: o.id ?? uid(o.tag ?? 'zone', W.zones), pos: [...o.at], q: turnOf(o), qi: qInv(turnOf(o)), in: new Map() }; W.zones.push(z); return z; };
  const inside = (z, p, pad = 0) => { const l = qRot(z.qi, sub(p, z.pos)); return Math.abs(l[0]) <= z.size[0] / 2 + pad && Math.abs(l[2]) <= z.size[2] / 2 + pad && l[1] >= -0.05 - pad && l[1] <= z.size[1] + pad; };
  W.inside = (zone, p) => { const z = typeof zone === 'string' ? W.zones.find((x) => x.id === zone) : zone; return !!z && inside(z, p); };

  // ---------- предметы ----------
  W.prop = (id) => W.props.find((p) => p.id === id);
  /** at — точка опоры (низ по центру). Всё остальное — в README, «g.props.add». */
  W.addProp = (o) => {
    const model = !o.model ? modelOf(o.parts, {}) : typeof o.model === 'string' ? W.lib.get(o.model) : o.model, mat = o.mat ?? 'plastic', M = MATS[mat]; if (!M) throw new Error('Материал: нет ' + mat); if (!model) throw new Error('Модель: нет ' + o.model);
    const use = o.use === true ? {} : typeof o.use === 'string' ? { [o.use]: true } : typeof o.use === 'function' ? { fn: o.use } : o.use ?? null;
    const moves = !!use && !!(use.move || use.turn), hold = o.fixed || moves;
    const p = {
      kind: 'prop', spec: o, id: o.id ?? uid(o.tag, W.props), tag: o.tag ?? 'thing', mat, M, model, fixed: !!hold, mass: o.mass ?? 0.4, grab: o.grab ?? (hold ? false : 'one'), wear: o.wear ?? null, use, on: !!use?.on, k: use?.on ? 1 : 0,
      brk: o.breakable ? { speed: M.brk, hits: 1, ...(o.breakable === true ? {} : o.breakable) } : null, state: 'free', by: null, byAt: 0, landAt: -9, bounce: 0, toss: 0, fresh: false, still: 0, hp: 0, zones: new Set(), pos: [...(o.at ?? [0, 0, 0])], q: turnOf(o), v: [0, 0, 0], data: o.data ?? {},
    };
    if (p.brk) p.hp = p.brk.hits;
    p.size = Math.max(...model.box.h) * 2;
    const shape = colliderOf(model, o.parts ?? [], o.shape), B = hold ? BD.kinematicPositionBased() : BD.dynamic();
    p.body = R.createRigidBody(B.setTranslation(...p.pos).setRotation(QV(p.q)).setLinearDamping(o.damp ?? 0.05).setAngularDamping(shape.t === 'ball' ? 0.55 : 0.9));
    const off = shape.t === 'hull' ? [0, 0, 0] : shape.c, c = colDesc(shape).setTranslation(...off).setFriction(o.friction ?? M.fr).setRestitution(o.bounce ?? M.re).setMass(p.mass).setCollisionGroups(GR.prop).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    p.col = R.createCollider(c, p.body); byCol.set(p.col.handle, { prop: p });
    p.base = { pos: [...p.pos], q: [...p.q] }; p.home = p.base; p.prev = { pos: [...p.pos], q: [...p.q] };
    W.props.push(p);
    return p;
  };
  const center = (p) => add(p.pos, qRot(p.q, p.model.box.c));
  const boxOf = (p) => ({ c: center(p), h: p.model.box.h, q: p.q });
  W.center = center; W.boxOf = boxOf;
  /** Расстояние от точки до ближайшего места предмета. */
  W.gap = (p, from) => { const b = boxOf(p), l = qRot(qInv(b.q), sub(from, b.c)); return Math.hypot(...l.map((v, i) => Math.max(0, Math.abs(v) - b.h[i]))); };
  const place = (p, pos, q) => { p.pos = [...pos]; p.q = [...q]; p.body.setTranslation(V(pos), true); p.body.setRotation(QV(q), true); };
  /** Переставить предмет: pos — точка опоры. */
  W.move = (p, pos, q = p.q) => { place(p, pos, q); p.prev = { pos: [...pos], q: [...q] }; p.v = [0, 0, 0]; p.fresh = false; p.body.setLinvel(V([0, 0, 0]), true); p.body.setAngvel(V([0, 0, 0]), true); };
  /* Висит само (картина, тарелка внутри микроволновки): тело стоит намертво, пока его не возьмут, не толкнут или не заденут. */
  const pin = (p) => { p.pinned = true; p.body.setBodyType(RAPIER.RigidBodyType.Fixed, false); };
  const unpin = (p) => { if (!p.pinned) return; p.pinned = false; p.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true); };
  const asleep = (p) => p.pinned || p.body.isSleeping();
  function enable(p, on) {
    unpin(p);
    if (p.body.isEnabled() === on) return;
    if (!on) wakeAround(p);
    p.body.setEnabled(on);
    if (on) { p.body.wakeUp(); p.still = 0; }
  }
  const wakeAround = (p) => { const b = p.model.box; R.intersectionsWithShape(V(center(p)), QV(p.q), new RAPIER.Cuboid(b.h[0] + 0.04, b.h[1] + 0.06, b.h[2] + 0.04), (c) => { const o = byCol.get(c.handle)?.prop; if (o && o !== p && !o.fixed) { if (o.pinned) { const d = qRot(qInv(p.q), sub(center(o), center(p))); if (Math.abs(d[0]) < b.h[0] && Math.abs(d[2]) < b.h[2] && d[1] > -b.h[1]) unpin(o); } else o.body.wakeUp(); } return true; }); };
  const ghost = (p) => { p.col.setCollisionGroups(GR.ghost); p.ghostUntil = W.t + FEEL.GHOST; };
  W.removeProp = (p) => {
    if (p.state === 'sack') W.sack?.forget(p);
    if (P.held === p) P.held = null;
    for (const n of W.npcs) if (n.held === p) n.held = null;
    for (const z of W.zones) z.in.delete(p.id);
    byCol.delete(p.col.handle); wakeAround(p); R.removeRigidBody(p.body); p.state = 'gone'; W.props.splice(W.props.indexOf(p), 1);
    if (models.size > FEEL.MODELS && !W.props.some((q) => q.model === p.model)) for (const [k, m] of models) if (m === p.model) { models.delete(k); break; }
  };
  /** Разбить: осколки рисует картинка, тело исчезает до reset(). */
  W.breakProp = (p, by) => {
    if (p.state === 'broken' || p.state === 'gone') return;
    const was = p.state; if (P.held === p) P.held = null; for (const n of W.npcs) if (n.held === p) n.held = null;
    if (was === 'worn') delete P.worn[p.wear]; if (P.using === p) { p.on = false; P.using = null; emit('use', { ...about(p, 'player'), on: false }); }
    p.state = 'broken'; enable(p, false); leaveAll(p);
    emit('break', { ...about(p, by), mat: p.mat, pos: center(p) });
    noise(0.95 * p.M.loud, center(p), p, by);
    for (const o of p.brk?.into ?? []) { const q = W.addProp({ ...o, at: add(p.pos, qRot(p.q, o.at ?? [0, 0.05, 0])) }); q.by = by; q.byAt = W.t; q.shard = true; W.onSpawn?.(q); }
  };
  const noise = (loud, pos, p, by) => { if (loud > 0.05) { const e = { ...about(p, by), pos: [...pos], loud: Math.round(clamp(loud) * 100) / 100 }; emit('noise', e); for (const n of W.npcs) n.hear?.(e); } };
  /** Громкость события для слуха персонажей: шаг по скрипучей доске, свисток. */
  W.noise = (loud, pos, o = {}) => noise(loud, pos, { id: o.id ?? null, tag: o.tag ?? null, by: 'player', pos }, o.by);

  // ---------- игрок ----------
  const eyeH = pl.eye ?? 1.5, rad = pl.radius ?? 0.28;
  const P = W.player = {
    kind: 'player', id: 'player', tag: 'player', eye: eyeH, radius: rad, height: Math.max(eyeH + 0.12, rad * 2 + 0.05), speed: pl.speed ?? 3.4, jump: pl.jump ?? 1, reach: pl.reach ?? 2.2, float: pl.hold === 'float', climb: pl.climb ?? FEEL.CLIMB,
    pos: [...(pl.at ?? [0, 0, 0])], prev: [0, 0, 0], vel: [0, 0, 0], yaw: (pl.yaw ?? 0) * DEG, pitch: (pl.pitch ?? 0) * DEG, move: [0, 0], grounded: true, groundAt: 0, jumpAt: -9, stepped: 0, held: null, worn: {}, enabled: true, seat: null, zones: new Set(), aim: null, aimPos: null, slow: 1, ride: [0, 0, 0], strength: pl.strength ?? Infinity, spin: null,
  };
  P.prev = [...P.pos]; P.start = { pos: [...P.pos], yaw: P.yaw };
  const half = P.height / 2 - rad, mid = () => [P.pos[0], P.pos[1] + P.height / 2 + 0.01, P.pos[2]];
  P.body = R.createRigidBody(BD.kinematicPositionBased().setTranslation(...mid()));
  P.col = R.createCollider(CD.capsule(Math.max(0.01, half), rad).setCollisionGroups(GR.player).setFriction(0.2), P.body); byCol.set(P.col.handle, { player: P });
  const kcc = R.createCharacterController(0.015);
  kcc.enableAutostep(Math.min(FEEL.STEP_UP, P.height * 0.3), 0.12, true); kcc.enableSnapToGround(0.22); kcc.setMaxSlopeClimbAngle(50 * DEG); kcc.setMinSlopeSlideAngle(55 * DEG); kcc.setApplyImpulsesToDynamicBodies(true); kcc.setCharacterMass(30);
  W.eye = () => [P.pos[0], P.pos[1] + P.eye, P.pos[2]];
  W.dir = () => dirOf(P.yaw, P.pitch);
  P.teleport = (at, yaw) => { P.pos = [...at]; P.prev = [...at]; P.vel = [0, 0, 0]; P.seat = null; if (yaw !== undefined) { P.yaw = yaw * DEG; P.pitch = 0; } P.body.setTranslation(V(mid()), true); P.jumped = W.t; };
  // мелочь под ногами игрок отодвигает телом, а не упирается в неё
  const blocks = (c) => { const e = byCol.get(c.handle), o = e?.prop; if (e?.npc) return !e.npc.pass && !e.npc.over; return !o || o.fixed || o.size >= 0.42 || o.mass >= 5; };
  const under = (at, up, down) => { const h = R.castRay(new Ray(V([at[0], at[1] + up, at[2]]), { x: 0, y: -1, z: 0 }), up + down, true, undefined, GR.solid, P.col, P.body); return h ? { y: at[1] + up - h.timeOfImpact, o: byCol.get(h.collider.handle) } : null; };

  /* На персонажа напирают — он уступает дорогу: шаг вбок, в тесном проходе пятится, прижатый к стене пропускает сквозь себя. Столбом не стоит никто, кроме yields: false. */
  function yieldTo(n, gap, need, want, dt) {
    if (n.pass) { if (gap > need + 0.03) n.pass = false; return; }
    const sp = Math.hypot(want[0], want[2]), to = [(n.pos[0] - P.pos[0]) / (gap || 1), 0, (n.pos[2] - P.pos[2]) / (gap || 1)], f = sp ? [want[0] / sp, 0, want[2] / sp] : to;
    if (!n.yields || n.sits || sp < P.speed * 0.35 || gap > need + 0.1 || dot(f, to) < 0.55 || Math.abs(P.pos[1] - n.pos[1]) > 0.6) { n.push = Math.max(0, (n.push ?? 0) - dt * 2); return; }
    n.push = (n.push ?? 0) + dt; if (n.push < 0.12) return;
    n.away ??= n.goal ? null : { pos: [...n.pos], yaw: n.yaw }; n.pushed = W.t;
    const side = Math.sign(f[2] * to[0] - f[0] * to[2]) || 1, turn = (a) => [f[0] * Math.cos(a) + f[2] * Math.sin(a), 0, f[2] * Math.cos(a) - f[0] * Math.sin(a)];
    for (const a of [1.35, 0.8, -1.35, -0.8, 0]) { const d = turn(a * side); if (nav.clear(n.pos, mad(n.pos, d, 0.35), n.radius)) { n.pos = mad(n.pos, d, 1.7 * dt); n.push = Math.min(n.push, 0.5); return; } }
    if (n.push > 0.7) { n.pass = true; n.push = 0; }
  }

  function stepPlayer(dt) {
    P.prev = [...P.pos];
    if (P.ride[0] || P.ride[1] || P.ride[2]) P.pos = mad(P.pos, P.ride, dt), P.body.setTranslation(V(mid()), true);      // платформа везёт игрока; его собственная скорость отдельно
    let [mx, my] = P.enabled ? P.move : [0, 0];
    if (P.seat) {
      if (Math.hypot(mx, my) > 0.6 || P.jumpAt > W.t - FEEL.BUFFER) { P.jumpAt = -9; const s = P.seat; P.seat = null; P.eye = eyeH; if (s.exit) P.pos = [...s.exit]; }
      else { P.pos = mix(P.pos, P.seat.at, ease(dt, 0.09)); P.eye = lerp(P.eye, P.seat.eye ?? eyeH * 0.72, ease(dt, 0.09)); P.vel = [0, 0, 0]; P.body.setNextKinematicTranslation(V(mid())); return; }
    }
    const l = Math.max(1, Math.hypot(mx, my)), sp = P.speed * P.slow * (P.load ?? 1) * (P.held?.grab === 'drag' && !P.float && P.held.state === 'float' ? 0.55 : 1) * (P.held?.grab === 'two' ? 0.85 : 1), s = Math.sin(P.yaw), c = Math.cos(P.yaw);
    let want = [(mx * c - my * s) / l * sp, 0, (-mx * s - my * c) / l * sp];
    const k = ease(dt, P.grounded ? FEEL.RUN_TAU : FEEL.AIR_TAU);
    P.vel[0] = lerp(P.vel[0], want[0], k); P.vel[2] = lerp(P.vel[2], want[2], k);
    if (P.enabled && W.t - P.jumpAt < FEEL.BUFFER && W.t - P.groundAt < FEEL.COYOTE) {
      P.vel[1] = Math.sqrt(2 * g * P.jump); P.jumpAt = P.groundAt = -9; P.grounded = false; P.jumped = W.t; P.air = P.pos[1];
      emit('jump', { id: 'player', tag: 'player', by: 'player', pos: [...P.pos] });
    }
    // край чуть выше прыжка: если жмём вперёд — подтягиваемся
    if (!P.grounded && P.climb > 0 && P.vel[1] < 1.5 && Math.hypot(want[0], want[2]) > sp * 0.5 && W.t - (P.climbAt ?? -9) > 0.35) {
      const f = norm([want[0], 0, want[2]]), a = mad(P.pos, f, rad + 0.2), e = under(a, P.climb + 0.1, 0), up = e && e.y - P.pos[1];
      if (e && up > 0.12 && up <= P.climb && !(e.o?.prop && !blocks(e.o.prop.col))) {
        const over = R.castRay(new Ray(V([P.pos[0], P.pos[1] + P.height, P.pos[2]]), { x: 0, y: 1, z: 0 }), up, true, undefined, GR.see, P.col);
        if (!over) { P.vel[1] = Math.sqrt(2 * g * (up + 0.1)); P.climbAt = W.t; emit('climb', { id: 'player', tag: 'player', by: 'player', pos: [...P.pos] }); }
      }
    }
    P.vel[1] = Math.max(-18, P.vel[1] - g * dt);
    const fall = P.vel[1], d = [P.vel[0] * dt, P.vel[1] * dt, P.vel[2] * dt];
    // двумя ходами: сначала вбок, потом вниз. Одним ходом контроллер Rapier раз в десяток тактов встаёт на ровном полу как вкопанный
    const m0 = mid(); kcc.disableSnapToGround(); kcc.computeColliderMovement(P.col, { x: d[0], y: Math.max(0, d[1]), z: d[2] }, undefined, GR.player, blocks);
    const m1 = A(kcc.computedMovement()); P.body.setTranslation(V(add(m0, m1)), false); R.propagateModifiedBodyPositionsToColliders();
    if (!(P.jumped > W.t - 0.12)) kcc.enableSnapToGround(0.22);
    kcc.computeColliderMovement(P.col, { x: 0, y: Math.min(0, d[1]), z: 0 }, undefined, GR.player, blocks);
    const m = add(m1, A(kcc.computedMovement())), was = P.grounded; P.body.setTranslation(V(m0), false); R.propagateModifiedBodyPositionsToColliders(); P.grounded = kcc.computedGrounded() && P.vel[1] <= 0.01;
    P.pos = add(P.pos, m);
    if (P.grounded) {
      P.groundAt = W.t; P.vel[1] = 0;
      if (!was) {
        const on = under(P.pos, 0.1, 0.25)?.o;
        P.landed = { t: W.t, speed: -fall };
        if (on?.static?.bounce && -fall > 1) { P.vel[1] = on.static.bounce; P.grounded = false; P.jumped = W.t; emit('bounce', { id: on.static.id, tag: on.static.tag, by: 'player', pos: [...P.pos] }); }
        else if (-fall > 2.5) emit('land', { id: 'player', tag: 'player', by: 'player', pos: [...P.pos], speed: -fall, zone: [...P.zones][0] ?? null });
      }
      P.stepped += Math.hypot(m[0], m[2]);
    } else if (P.vel[1] > 0 && m[1] < d[1] * 0.4) P.vel[1] = 0;      // упёрлись головой
    // стена съела скорость — не копим её
    if (Math.hypot(m[0], m[2]) < Math.hypot(d[0], d[2]) * 0.5) { P.vel[0] = m[0] / dt; P.vel[2] = m[2] / dt; }
    for (const n of W.npcs) if (n.state === 'up') {      // оказались друг в друге — отходит персонаж, игрока никто не двигает
      const gap = flat(P.pos, n.pos), need = rad + n.radius + 0.02;
      yieldTo(n, gap, need, want, dt);
      if (n.pass) continue;
      n.over = gap < need - 0.03 && Math.abs(P.pos[1] - n.pos[1]) < 1.2;
      if (n.over && !n.sits) { const a = gap > 0.01 ? [(n.pos[0] - P.pos[0]) / gap, 0, (n.pos[2] - P.pos[2]) / gap] : [Math.sin(n.yaw), 0, Math.cos(n.yaw)], to = mad(n.pos, a, Math.min(0.05, need - gap)); if (nav.clear(n.pos, mad(to, a, 0.1), n.radius)) n.pos = to; }
    }
    if (P.pos[1] < (W.floor ?? -12)) { P.teleport(P.safe ?? P.start.pos); emit('rescue', { id: 'player', tag: 'player', by: 'world', pos: [...P.pos] }); }
    else if (P.grounded && W.t - (P.safeAt ?? -9) > 1) { P.safe = [...P.pos]; P.safeAt = W.t; }
    P.body.setNextKinematicTranslation(V(mid()));
  }
  /** Быстро повернуться: deg — на сколько (180 — кругом), sec — за сколько. Свайп во время разворота складывается с ним, а не спорит. */
  P.turn = (deg = 180, sec = 0.32) => { if (P.spin) return false; P.spin = { left: deg * DEG, from: W.t, sec, done: 0, all: deg * DEG }; emit('turn', { id: 'player', tag: 'player', by: 'player', pos: [...P.pos], deg }); return true; };
  function stepLook(dt) {
    const s = P.spin; if (s) { const k = clamp((W.t - s.from) / s.sec), e = k * k * (3 - 2 * k); P.yaw += s.all * (e - s.done); s.done = e; if (k >= 1) P.spin = null; }
    const o = P.looked ??= { yaw: P.yaw, pitch: P.pitch, at: -9 }, d = Math.hypot(angDiff(o.yaw, P.yaw), P.pitch - o.pitch) / DEG;      // не чаще 10 раз в секунду и только если повернулись
    if (W.t - o.at > 0.1 && d > 1.5) { emit('look', { id: 'player', tag: 'player', by: 'player', pos: [...P.pos], yaw: Math.round(P.yaw / DEG * 10) / 10, pitch: Math.round(P.pitch / DEG * 10) / 10, speed: Math.round(d / Math.max(dt, Math.min(0.5, W.t - o.at))) }); P.looked = { yaw: P.yaw, pitch: P.pitch, at: W.t }; }
  }
  P.wantJump = () => { P.jumpAt = W.t; };
  /** Сесть: at — где окажутся ноги, eye — высота глаз, exit — куда встать. null — встать. */
  P.sit = (o) => { P.seat = o ? { ...o, at: o.at } : null; if (!o) P.eye = eyeH; else if (o.yaw !== undefined) P.yaw = o.yaw * DEG; };

  // ---------- прицел ----------
  const skip = (o) => o.state !== 'free' || (!o.grab && !o.use);
  function sees(from, to, target) {      // ничто неподвижное и крупное не загораживает
    const v = sub(to, from), d = len(v); if (d < 0.05) return true;
    const h = R.castRay(new Ray(V(from), V(mul(v, 1 / d))), d, true, undefined, GR.solid, P.col, P.body, (c) => { const o = byCol.get(c.handle); return !(o?.prop && (o.prop === target || o.prop.state !== 'free' || (!o.prop.fixed && o.prop.size < 0.35))); });
    return !h || h.timeOfImpact > d - 0.05;
  }
  W.sees = sees;
  /** Луч между точками: { clear, by, pos }. by — что закрыло: { kind, id, tag }. ignore — id, которые считать прозрачными; glass: true — сквозь стекло видно. */
  W.ray = (a, b, { ignore = [], player = false, onlyStatic = false, glass = false, normal = false } = {}) => {
    const v = sub(b, a), d = len(v), skip = ignore instanceof Set ? (id) => ignore.has(id) : (id) => ignore.includes(id); if (d < 1e-4) return { clear: true, by: null, pos: [...b] };
    const h = R[normal ? 'castRayAndGetNormal' : 'castRay'](new Ray(V(a), V(mul(v, 1 / d))), d, true, undefined, onlyStatic ? GR.see : glass ? GR.see | (31 & ~G.STATIC) : grp(0xffff, 63), player ? undefined : P.col, undefined, (c) => { const o = byCol.get(c.handle), x = o?.prop ?? o?.npc ?? o?.static; return !(x && skip(x.id)); });
    if (!h || h.timeOfImpact > d - 0.01) return { clear: true, by: null, pos: [...b] };
    const o = byCol.get(h.collider.handle), x = o?.prop ?? o?.npc ?? o?.static ?? o?.player;
    return { clear: false, by: x ? { kind: x.kind, id: x.id, tag: x.tag } : null, pos: mad(a, mul(v, 1 / d), h.timeOfImpact), ...(normal && { n: A(h.normal) }) };
  };
  /** Куда смотрят и светят: 'player', 'face' — глаза игрока, 'belly' — живот, 'hands' — что в руках, 'feet' — ноги, 'back' — за спину, id вещи (середина) или человека (голова), метка, [x, y, z]. */
  W.gazeAt = (x, n) => {
    if (x === null || x === undefined) return null; if (x === 'player' || x === 'face') return W.eye(); const f = [-Math.sin(P.yaw), 0, -Math.cos(P.yaw)];
    if (x === 'belly') return P.bulk ? mad(mad(P.bulk.at, f, P.bulk.r[2] * 0.9), [0, 1, 0], P.bulk.r[1] * 0.25) : add(mad(P.pos, f, P.radius), [0, P.eye * 0.62, 0]);
    if (x === 'hands') return P.held?.model ? W.center(P.held) : add(mad(P.pos, f, 0.4), [0, P.eye - 0.4, 0]); if (x === 'feet') return [P.pos[0], P.pos[1] + 0.1, P.pos[2]]; if (x === 'back') return n ? [n.pos[0] - Math.sin(n.yaw) * 4, n.pos[1] + n.height * 0.8, n.pos[2] - Math.cos(n.yaw) * 4] : null;
    if (typeof x === 'string') { const q = W.prop(x), m = q ? null : W.npc(x); if (q) return W.center(q); if (m) return W.headOf(m); } return spotOf(x, n);
  };
  /** Луч против самого игрока: { dist, pos, n, what: 'face' | 'belly' | 'body' } или null. Живот — эллипсоид P.bulk, его ставит картинка. */
  P.touch = (o, d, far = 14) => {
    let best = null; const b = P.bulk; if (b) { const c = Math.cos(-P.yaw), s = Math.sin(-P.yaw), loc = (v) => [(v[0] * c + v[2] * s) / b.r[0], v[1] / b.r[1], (-v[0] * s + v[2] * c) / b.r[2]], u = loc(sub(o, b.at)), w = loc(d), A2 = dot(w, w), B2 = dot(u, w), C2 = dot(u, u) - 1, D = B2 * B2 - A2 * C2, t = D > 0 ? (-B2 - Math.sqrt(D)) / A2 : -1; if (t > 0) { const q = mad(u, w, t), m = [q[0] / b.r[0], q[1] / b.r[1], q[2] / b.r[2]]; best = { dist: t, pos: mad(o, d, t), n: norm([m[0] * c - m[2] * s, m[1], m[0] * s + m[2] * c]), what: 'belly' }; } }
    const h = R.castRayAndGetNormal(new Ray(V(o), V(d)), far, true, undefined, undefined, undefined, undefined, (c) => c.handle === P.col.handle); if (h && (!best || h.timeOfImpact < best.dist)) { const pos = mad(o, d, h.timeOfImpact), y = pos[1] - P.pos[1]; best = { dist: h.timeOfImpact, pos, n: A(h.normal), what: y > P.eye - 0.18 ? 'face' : y > P.eye * 0.45 && y < P.eye * 0.78 ? 'belly' : 'body' }; } return best;
  };
  /** Точка с радиусом против неподвижного мира: { pos — куда вытолкнуть, n — нормаль } или null. Для кукол при падении. */
  W.push = (p, r) => { const h = R.projectPoint(V(p), false, undefined, GR.solid, undefined, undefined, (c) => { const o = byCol.get(c.handle); return !!o?.static || !!o?.prop?.fixed; }); if (!h) return null; const q = A(h.point), d = dist(p, q) || 1e-5; if (h.isInside) { const n = mul(sub(q, p), 1 / d); return { pos: mad(q, n, r), n }; } if (d >= r) return null; const n = mul(sub(p, q), 1 / d); return { pos: mad(q, n, r), n }; };
  /** Кадр для снимка и видоискателя. from: 'player' | id персонажа | [x, y, z]; at — куда смотреть (точка, id) или yaw и pitch в градусах. */
  W.lens = ({ from = 'player', at, yaw, pitch, fov = 55, aspect = 1, crop } = {}) => {
    const n = typeof from === 'string' && from !== 'player' ? W.npc(from) : null, pos = from === 'player' ? W.eye() : n ? mad(headOf(n), [Math.sin(n.yaw), 0, Math.cos(n.yaw)], n.radius + 0.1) : from;
    const to = at === 'player' ? add(P.pos, [0, P.height * 0.6, 0]) : at && !Array.isArray(at) ? (W.prop(at) ? center(W.prop(at)) : add(spotOf(at), [0, 0.6, 0])) : at;
    return makeLens({ pos, at: to, fov, aspect, crop, yaw: yaw !== undefined ? yaw * DEG : from === 'player' ? P.yaw : n ? n.yaw + n.headYaw + Math.PI : 0, pitch: pitch !== undefined ? pitch * DEG : from === 'player' ? P.pitch : 0 });
  };
  /** Что в кадре: { in, area, rect, x, y, dist, open, by } — open: доля открытых точек цели, by: чем закрыта. x — предмет, персонаж, 'player' или { c, h, q }. */
  W.inLens = (L, x) => {
    const o = x === 'player' ? P : typeof x === 'string' ? W.prop(x) ?? W.npc(x) : x, b = o.kind === 'prop' ? boxOf(o) : o.kind ? { c: add(o.pos, [0, o.height / 2, 0]), h: [o.radius * 1.3, o.height / 2, o.radius * 1.3], q: Q0 } : o, r = boxInLens(L, b);
    let open = 0, by = null; const pts = [[0, 0, 0], [0.7, 0.7, 0], [-0.7, 0.7, 0], [0.7, -0.7, 0], [-0.7, -0.7, 0]], me = o.id ? [o.id] : [];
    for (const k of pts) { const side = Math.max(b.h[0], b.h[2]), p = add(b.c, [Math.cos(L.yaw) * k[0] * side * 0.9, k[1] * b.h[1], -Math.sin(L.yaw) * k[0] * side * 0.9]), t = W.ray(L.pos, p, { ignore: me, glass: true }); if (t.clear) open++; else by = t.by; }
    return { ...r, open: open / pts.length, by };
  };
  /** Насколько грань предмета (локальная нормаль, например из land.face) повёрнута к точке: 1 — прямо на неё, −1 — от неё. */
  W.facing = (p, face, point) => dot(norm(qRot(p.q, face)), norm(sub(point, center(p))));
  /** Лучший предмет у луча. cone — прощаемый промах в градусах, far — на сколько метров дальше руки ещё смотреть. */
  W.pick = (o, d, { cone = FEEL.CONE, near = FEEL.CONE_NEAR, far = 0, ok = (x) => !skip(x), stick = null } = {}) => {
    const list = [];
    for (const x of W.props) {
      if (!ok(x)) continue;
      const b = boxOf(x), R0 = len(b.h), gap = dist(o, b.c); if (gap - R0 > P.reach + far) continue;
      const r = rayBox(o, d, b), D = r.hit ? r.t : dist(o, r.p); if (D > P.reach + far) continue;
      const off = r.hit ? 0 : Math.atan2(r.off, Math.max(0.05, r.t)) / DEG, lim = lerp(near, cone, clamp((D - 0.8) / 0.8));
      if (off > lim) continue;
      // прямое попадание важнее соседа; среди прямых — ближний; мелкому и уже выбранному небольшая фора
      const mid = Math.acos(clamp(dot(norm(sub(b.c, o)), d), -1, 1)) / DEG;
      list.push({ x, p: r.p, D, off, score: off + mid * 0.12 + D * 0.8 + Math.min(3, x.size * 2) - (x === stick ? FEEL.STICKY : 0) });
    }
    list.sort((a, b) => a.score - b.score);
    for (const e of list.slice(0, 6)) if (sees(o, e.p, e.x) || sees(o, center(e.x), e.x)) return { target: e.x, pos: e.p, dist: e.D, off: e.off };
    return null;
  };
  function aimNpc(o, d) {      // лучом берут и людей: ближайший под прицелом
    let best = null; if (P.float && !P.held) for (const n of W.npcs) if (n.state === 'up' && n.spec.grab !== false) { const r = rayBox(o, d, { c: add(n.pos, [0, n.height / 2, 0]), h: [n.radius, n.height / 2, n.radius], q: Q0 }), D = dist(o, r.p); if (D < P.reach + 1 && (r.hit || Math.atan2(r.off, r.t) < 5 * DEG) && (!best || D < best.dist) && sees(o, r.p, null)) best = { target: n, pos: r.p, dist: D }; }
    return best;
  }
  W.pickNpc = aimNpc;
  function aim() {
    const a = W.pick(W.eye(), W.dir(), { stick: P.aim, ok: (x) => !skip(x) && (!P.held || x.use || x.grab) }) ?? aimNpc(W.eye(), W.dir());
    P.aim = a?.target ?? null; P.aimPos = a?.pos ?? null; P.aimDist = a?.dist ?? 0;
  }
  /** Куда смотрит точка в центре: первая поверхность, предмет или персонаж. */
  W.look = (max = 14, d = W.dir(), o = W.eye()) => {
    const h = R.castRayAndGetNormal(new Ray(V(o), V(d)), max, true, undefined, GR.all, P.col, P.body, (c) => { const o = byCol.get(c.handle); return !P.held || (o?.prop ?? o?.npc) !== P.held; });      // парящее перед нами взгляд не закрывает
    return h ? { pos: mad(o, d, h.timeOfImpact), n: A(h.normal), dist: h.timeOfImpact, hit: byCol.get(h.collider.handle) } : { pos: mad(o, d, max), n: null, dist: max, hit: null };
  };
  const toss = (p) => { p.toss = ++auto; p.bounce = 0; p.fresh = true; };      // новый полёт: отскоки считаются заново
  const hand = () => { const e = W.eye(), r = [Math.cos(P.yaw), 0, -Math.sin(P.yaw)], d = W.dir(); return add(mad(mad(e, r, 0.16), d, 0.42), [0, -0.14, 0]); };

  // ---------- действия ----------
  /** Взять. Прошлый предмет аккуратно кладётся: место в руках одно. */
  W.grab = (p) => {
    if (p?.kind === 'npc') return W.lift(p);
    if (!p || p.state !== 'free' || !p.grab) return false;
    if (p.mass > P.strength) { emit('heavy', { ...about(p, 'player'), mass: p.mass }); return false; }
    if (P.held) W.drop({ soft: true });
    p.by = 'player'; p.byAt = W.t; p.placed = null; P.held = p; p.v = [0, 0, 0];
    if (p.grab === 'drag' || P.float) {
      p.state = 'float'; unpin(p); p.body.wakeUp();
      p.arm = p.grab === 'drag' ? clamp(flat(center(p), P.pos), rad + p.size * 0.4 + 0.15, 1.9) : clamp(0.75 + p.size * 0.75, 0.9, 2.6);
      if (P.float) { p.body.setGravityScale(0, true); ghost(p); p.ghostUntil = Infinity; }
    } else { p.state = 'held'; enable(p, false); }
    emit('grab', about(p, 'player')); if (p.state === 'held') leaveAll(p);
    return true;
  };
  function release(p, pos, q) {
    if (P.held === p) P.held = null;
    if (p.state === 'float') { p.body.setGravityScale(1, true); p.state = 'free'; p.ghostUntil = W.t; if (p.phase) { p.phase = 0; W.move(p, pos, q); } return; }
    p.state = 'free'; enable(p, true); W.move(p, pos, q);
  }
  /** Куда ляжет предмет из рук: на поверхность под прицелом, иначе перед собой. */
  W.spot = (p) => {
    const e = W.eye(), d = W.dir(), h = W.look(P.reach + 0.3), b = p.model.box, q = qAxis([0, 1, 0], P.yaw), foot = [b.c[0], b.c[1] - b.h[1], b.c[2]];
    let at;
    if (h.hit && h.n[1] > 0.6) at = h.pos;
    else {      // стена или пустота: отступаем на толщину предмета и опускаем на то, что ниже
      const m = mad(e, d, Math.max(0.35, (h.hit ? h.dist : P.reach * 0.75) - p.size * 0.6)), y = under(m, 0.05, 3);
      at = y ? [m[0], h.hit || m[1] - y.y < 0.5 ? y.y : m[1] - 0.25, m[2]] : [m[0], m[1] - 0.25, m[2]];
    }
    return { pos: sub(add(at, [0, 0.012, 0]), qRot(q, foot)), q };
  };
  /** Положить (soft — тихо, при смене предмета). */
  W.drop = ({ soft = false } = {}) => {
    const p = P.held; if (!p) return false; if (p.kind === 'npc') return W.unlift([0, 0, 0], 'drop');
    const s = W.spot(p); release(p, s.pos, s.q); ghost(p); toss(p);
    emit('drop', { ...about(p, 'player'), soft });
    return true;
  };
  /** Бросить туда, куда смотрим. Скорость считается так, чтобы дуга прошла через точку прицела.
      vel — своя начальная скорость в мировых осях: берётся ровно она. Скорость платформы (P.ride) сама НЕ прибавляется никогда;
      inherit: true — прибавить её один раз. from — своя точка выпуска; по умолчанию — рука в этот самый такт, то есть она едет вместе с игроком. */
  W.throwHeld = ({ power = 1, vel = null, from: src = null, inherit = false } = {}) => {
    const p = P.held; if (!p) return false; if (p.kind === 'npc') return W.unlift(vel ?? add(mul(W.dir(), 7.5 * power), [0, 2.4, 0]), 'throw');
    const e = W.eye(), d = W.dir(), b = p.model.box, free = W.look(2, d).dist;
    let from = src ?? (p.state === 'float' ? center(p) : hand());
    if (!src && free < 0.55 + p.size * 0.5) from = mad(e, d, Math.max(0.05, free - p.size * 0.6));      // впритык к стене — не вкладываем в стену
    const h = W.look(16), sp = clamp(FEEL.THROW - p.mass * FEEL.THROW_PER_KG, FEEL.THROW_MIN, FEEL.THROW) * power * (p.spec.throw ?? 1) * Math.sqrt(g / 9.8);
    let to = h.pos, lob = 0, near = 180; const best = FEEL.ASSIST;
    const cand = [...W.npcs.filter((n) => n.state === 'up').map((n) => ({ pos: add(n.pos, [0, n.height * 0.8, 0]) })), ...W.zones.filter((z) => z.target).map((z) => ({ pos: add(z.pos, [0, z.size[1] / 2, 0]), lob: z.target.lob ?? 0, k: z.target.help ?? (z.target.angle !== undefined || !z.target.lob ? 0.85 : FEEL.ASSIST_LOB_K), a: z.target.angle ?? (z.target.lob ? FEEL.ASSIST_LOB : 0) })), ...W.props.filter((x) => x.spec.target && x.state === 'free').map((x) => ({ pos: center(x) }))];
    for (const c of cand) { const v = sub(c.pos, e), a = Math.acos(clamp(dot(norm(v), d), -1, 1)) / DEG; if (a < Math.max(best, c.a ?? 0) && a < near && len(v) < 14 && len(v) < h.dist + 1.2 && sees(e, c.pos, null)) { near = a; to = mix(h.dist < len(v) + 1 && !c.lob ? h.pos : mad(e, d, len(v)), c.pos, c.k ?? FEEL.ASSIST_K); lob = c.lob ?? 0; } }
    const D = dist(from, to), T = Math.max(D / sp, 0.04, lob), Ta = Math.min(T, Math.max(FEEL.THROW_T, lob)), v = mul(sub(to, from), 1 / T);
    v[1] += 0.5 * g * (Ta + FEEL.STEP);
    if (vel) v.splice(0, 3, ...vel); if (inherit) v.splice(0, 3, ...add(v, P.ride));
    const q = p.state === 'float' ? p.q : qMul(qAxis([0, 1, 0], P.yaw), qEuler(-20, 0, 0));
    release(p, sub(from, qRot(q, b.c)), q); place(p, sub(from, qRot(q, b.c)), q);
    ghost(p); p.col.setCollisionGroups(GR.ghost); p.body.enableCcd(true); p.body.setLinvel(V(v), true);
    const spin = p.spec.spin ?? (p.size < 0.3 ? 7 : 3); p.body.setAngvel(V([-Math.cos(P.yaw) * spin, 0, Math.sin(P.yaw) * spin]), true);
    p.by = 'player'; p.byAt = W.t; p.thrown = W.t; p.v = v; toss(p);
    emit('throw', { ...about(p, 'player'), pos: [...from], speed: Math.round(len(v) * 10) / 10, vel: [...v], toss: p.toss });
    return true;
  };
  /** Использовать рычаг, дверь, кнопку, краник. on — для hold: нажато или отпущено. */
  W.use = (p, on, by = 'player') => {
    if (!p?.use || p.state === 'broken' || (p.use.off && p.use.off())) return false;
    const u = p.use; p.by = by; p.byAt = W.t;
    if (u.hold) { if (p.on === !!on) return false; p.on = !!on; if (by === 'player') P.using = p.on ? p : null; } else if (u.toggle) p.on = on ?? !p.on; else { p.on = true; p.back = W.t + (u.sec ?? 0.16) + 0.05; }
    emit('use', { ...about(p, by), on: u.press || (!u.toggle && !u.hold) ? true : p.on });
    u.fn?.(p, p.on);
    return true;
  };
  /** Отпустить то, что держат нажатым (кран, звонок). Зовут палец вверх, pointercancel, потеря фокуса, пауза; сам мир — если игрок отошёл. */
  W.useEnd = () => { const p = P.using; if (!p) return false; P.using = null; return p.state !== 'broken' && W.use(p, false); };
  W.wear = (p) => {
    if (!p?.wear || p.state === 'worn') return false;
    const old = P.worn[p.wear]; if (P.held === p) P.held = null;
    if (old) W.takeOff(p.wear);
    enable(p, false); leaveAll(p); p.state = 'worn'; P.worn[p.wear] = p; p.by = 'player';
    emit('wear', { ...about(p, 'player'), slot: p.wear });
    return true;
  };
  W.takeOff = (slot) => {
    const p = P.worn[slot]; if (!p) return null;
    delete P.worn[slot]; p.state = 'free'; enable(p, true); const at = mad(add(P.pos, [0, P.eye * 0.6, 0]), dirOf(P.yaw), 0.6); W.move(p, at, p.q); ghost(p);
    emit('drop', { ...about(p, 'player'), slot }); return p;
  };
  /** Удар: рукой или тем, что в руке. Касание — через PUNCH_LAG, когда кулак долетел. */
  W.hit = () => {
    const p = P.held, tool = p && p.state === 'held' ? p : null;
    emit('swing', { id: tool?.id ?? 'hand', tag: tool?.tag ?? 'hand', by: 'player', pos: hand() });
    W.after(FEEL.PUNCH_LAG, () => strike(tool));
    return true;
  };
  function strike(tool) {
    const e = W.eye(), d = W.dir(), reach = FEEL.PUNCH_REACH + (tool ? Math.min(0.6, tool.size * 0.5) : 0) + Math.max(0, P.reach - 2.2) * 0.6, force = FEEL.PUNCH * (tool ? 1 + Math.min(1, tool.mass * 0.5) : 1) * (pl.punch ?? 1);
    const a = W.pick(e, d, { cone: 16, near: 28, ok: (x) => x.state === 'free' }), cand = [];
    if (a && a.dist < reach) cand.push({ d: a.dist + a.off * 0.02, prop: a.target, pos: a.pos });
    for (const n of W.npcs) if (n.state !== 'gone' && n.state !== 'sack') {
      const r = rayBox(e, d, { c: add(n.pos, [0, (n.state === 'up' ? n.height : 0.4) / 2, 0]), h: [n.radius * 1.1, (n.state === 'up' ? n.height : 0.5) / 2, n.radius * 1.1], q: Q0 }), D = dist(e, r.p);
      if (D < reach && (r.hit || Math.atan2(r.off, r.t) < 18 * DEG) && sees(e, r.p, null)) cand.push({ d: D, npc: n, pos: r.p });
    }
    const h = W.look(reach); if (h.hit?.static) cand.push({ d: h.dist + 0.25, static: h.hit.static, pos: h.pos });
    cand.sort((x, y) => x.d - y.d); const c = cand[0]; if (!c) return;
    const o = c.prop ?? c.npc ?? c.static, me = { id: tool?.id ?? 'hand', tag: tool?.tag ?? 'hand', by: 'player', pos: c.pos };
    emit('hit', { ...me, target: o.id, targetTag: o.tag, force: Math.round(force * 10) / 10, mat: o.mat ?? (c.npc ? 'soft' : 'wood'), ...(c.prop && { face: qRot(qInv(c.prop.q), mul(d, -1)).map((v) => Math.round(v * 1000) / 1000) }) });
    if (c.prop) knock(c.prop, d, force, 'player', c.pos);
    else if (c.npc) hitNpc(c.npc, { with: me.tag, id: me.id, tag: me.tag, by: 'player', speed: force, force: force * 0.9, dir: d, pos: c.pos });
    noise(0.3 * (o.M?.loud ?? 0.6), c.pos, me);
    if (tool?.brk && c.static && force > tool.brk.speed) W.breakProp(tool, 'player');
  }
  function knock(p, d, force, by, at) {
    p.by = by; p.byAt = W.t;
    if (!p.fixed) {
      toss(p);
      const dv = force / Math.sqrt(0.25 + p.mass), v = [d[0] * dv, Math.max(d[1], 0) * dv + Math.min(2.2, dv * 0.35), d[2] * dv];
      unpin(p); p.body.wakeUp(); p.body.applyImpulseAtPoint(V(mul(v, p.mass)), V(mix(center(p), at, 0.35)), true); p.v = v;
    }
    if (p.brk && !p.brk.tough) { p.hp--; if (p.hp <= 0) W.breakProp(p, by); }
  }
  W.knock = (p, dir, force = 4, by = 'world') => knock(p, norm(dir), force, by, center(p));

  /** Главная кнопка: одна на всё — использовать, взять, надеть, положить. Возвращает, что произошло. */
  W.main = () => {
    aim(); const a = P.aim, h = P.held;
    if (W.sack?.isOpen) { const x = h ?? W.sack.aimed(); if (x) return W.sack.put(x) && 'sack'; }      // открытый мешок глотает всё, что под прицелом
    if (a?.use && (!h || a !== h)) return W.use(a, true) && 'use';
    if (h) { if (h.wear && h.state === 'held') return W.wear(h) && 'wear'; return W.drop() && 'drop'; }
    if (a?.kind === 'npc') return W.grab(a) && 'grab';
    if (a?.grab) return W.grab(a) && 'grab';
    return null;
  };
  /** Что сделает главная кнопка прямо сейчас: значок на ней меняется. */
  W.mainWill = () => { const a = P.aim, h = P.held; return W.sack?.isOpen && (h || W.sack.aimed()) ? 'sack' : a?.use ? 'use' : h ? (h.wear && h.state === 'held' ? 'wear' : 'drop') : a?.grab || a?.kind === 'npc' ? 'grab' : null; };
  /** Тап по картинке: d — направление через палец. Берёт или использует то, во что попали. До далёкого рука тянется и не достаёт: событие far; ногами ходит только игрок. */
  W.tap = (d) => {
    const near = W.pick(W.eye(), d, { cone: FEEL.TAP_CONE, near: 11 }), a = near ?? W.pick(W.eye(), d, { cone: FEEL.TAP_CONE * 0.8, near: 8, far: FEEL.LUNGE });
    if (!a) { const n = aimNpc(W.eye(), d); return n && W.grab(n.target) ? 'grab' : null; }
    const act = (o) => o.kind === 'npc' ? W.grab(o) && 'grab' : o.use ? W.use(o, true) && (o.use.hold && W.after(0.25, () => W.use(o, false)), 'use') : W.grab(o) && 'grab';
    if (near) return act(a.target);
    emit('far', { ...about(a.target, 'player'), dist: Math.round(a.dist * 100) / 100 }); return 'far';
  };

  // ---------- персонажи: тело, ходьба, глаза и уши. Лицо и позы — в npc.js ----------
  const nav = createNav({ R, RAPIER, group: GR.wall }), AIR = 0.2;
  // личное пространство игрока: столько воздуха персонаж оставляет сам. space: 0 — вплотную, false — не замечает
  const airOf = W.airOf = (n) => n.space === false ? 0 : rad + n.radius + n.space;
  const apart = (n) => !!R.castRay(new Ray(V(add(n.pos, [0, 0.6, 0])), V(sub(P.pos, n.pos))), 1, true, undefined, GR.see);      // между нами стена
  /** Куда шагнуть, чтобы обойти игрока: по касательной к его кругу. null — не обойти. */
  function around(n, w, L) {
    const dir = [(w[0] - n.pos[0]) / L, 0, (w[2] - n.pos[2]) / L], R0 = airOf(n), u = sub(P.pos, n.pos), d = Math.hypot(u[0], u[2]) || 1e-3; if (!R0 || n.pass || d > R0 + 3 || Math.abs(u[1]) > 1.2) return dir;
    const fw = u[0] * dir[0] + u[2] * dir[2], off = u[0] * dir[2] - u[2] * dir[0]; if (fw <= 0 || Math.abs(off) >= R0 - 0.01 || L < fw - Math.sqrt(R0 * R0 - off * off) + 0.02 || apart(n)) return dir;
    if (W.t - (n.sideAt ?? -9) > 0.7) n.side = off > 0 ? -1 : 1; const a0 = Math.atan2(u[0], u[2]), a = d > R0 ? Math.asin(R0 / d) + 0.03 : Math.PI / 2 + clamp((R0 - d) / 0.25) * 0.6;
    for (const s of [n.side, -n.side]) { const t = [Math.sin(a0 + s * a), 0, Math.cos(a0 + s * a)]; if (nav.clear(n.pos, mad(n.pos, t, Math.min(0.5, d)), n.radius)) { n.side = s; n.sideAt = W.t; return t; } }
    return null;
  }
  W.npc = (id) => W.npcs.find((n) => n.id === id);
  W.addNpc = (o) => {
    const h = o.height ?? 1.7, r = o.radius ?? 0.26, at = [...(o.at ?? [0, 0, 0])];
    const n = {
      kind: 'npc', spec: o, id: o.id ?? uid('npc', W.npcs), tag: o.tag ?? 'npc', height: h, radius: r, speed: o.speed ?? 1.25, tough: o.tough ?? 6, points: o.points ?? {}, watch: o.watch ?? ['player'], sight: o.sight ?? 12, fov: o.fov ?? 120, auto: o.auto ?? true, yields: o.yields ?? true, space: o.space ?? AIR, riseSec: o.riseSec ?? (o.model ? 1.5 : 0.9), turnSpeed: o.turnSpeed ?? 5,
      pos: at, prev: [...at], yaw: (o.yaw ?? 0) * DEG, prevYaw: (o.yaw ?? 0) * DEG, headYaw: 0, vel: 0, gait: 0, state: 'up', since: 0, goal: null, path: null, look: null, held: null, seen: new Set(), zones: new Set(), hitAt: -9, sits: false, home: { pos: [...at], yaw: (o.yaw ?? 0) * DEG },
    };
    n.body = R.createRigidBody(BD.kinematicPositionBased().setTranslation(at[0], at[1] + h / 2, at[2]));
    n.col = R.createCollider(CD.capsule(Math.max(0.05, h / 2 - r), r).setCollisionGroups(GR.npc).setFriction(0.3).setRestitution(0.3).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), n.body);
    byCol.set(n.col.handle, { npc: n }); W.npcs.push(n);
    return n;
  };
  const spotOf = (x, n) => x === 'player' ? P.pos : Array.isArray(x) ? x : x?.pos ?? n?.points[x] ?? W.prop(x)?.pos ?? W.npc(x)?.pos ?? W.zones.find((z) => z.id === x)?.pos ?? W.spots.get(x)?.pos ?? null;
  W.spotOf = spotOf;
  /** Идти к точке по имени, координатам, предмету, персонажу или 'player' (тогда преследует). */
  W.goTo = (n, to, { speed, near, run } = {}) => {
    const p = spotOf(to, n); if (!p) throw new Error(`Персонаж ${n.id}: не знаю точки ${to}`);
    const live = !Array.isArray(to) && !n.points[to];
    n.goal = { to, live, near: near ?? (live ? 0.95 : 0.12), speed: speed ?? n.speed * (run ? 2.3 : 1), from: W.t, plan: 0 }; n.sits = false;
    n.path = null; n.away = null;
  };
  /** Идти следом, пока не остановят: держится в near метрах. */
  W.follow = (n, to = 'player', { near = 1.6, ...o } = {}) => { W.goTo(n, to, { near, ...o }); n.goal.keep = true; n.goal.live = true; };
  W.stop = (n) => { n.goal = n.path = n.turnTo = n.away = null; n.wait = 0; };
  function stepNpc(n, dt) {
    if (n.state === 'sack') { n.pos = [...P.pos]; n.prev = [...n.pos]; return; }      // едет в мешке
    n.prev = [...n.pos]; n.prevYaw = n.yaw; const was = n.pos;
    if (n.state === 'lifted' || n.state === 'flying') { stepAir(n, dt); n.body.setNextKinematicTranslation(V(add(n.pos, [0, n.height / 2, 0]))); return; }
    if (n.state !== 'up') {
      if (n.slide > 0.05) { const v = mul(n.fallDir, n.slide * dt), h = R.castRay(new Ray(V(add(n.pos, [0, 0.3, 0])), V(n.fallDir)), n.radius + 0.7, true, undefined, GR.see); if (!h) n.pos = add(n.pos, v); n.slide *= 1 - ease(dt, 0.22); }
      if (n.state === 'falling' && W.t - n.since > 0.62) { n.state = 'down'; n.since = W.t; noise(0.7, n.pos, n, n.by); }
      else if (n.state === 'down' && W.t - n.since > n.lie) { n.state = 'rising'; n.since = W.t; }
      else if (n.state === 'rising' && W.t - n.since > n.riseSec) { n.state = 'up'; n.since = W.t; n.col.setCollisionGroups(GR.npc); emit('npc.up', { id: n.id, npc: n.id, tag: n.tag, by: 'world', pos: [...n.pos] }); }
    } else if (n.goal) {
      const G0 = n.goal, R0 = airOf(n); let p = spotOf(G0.to, n);
      if (p && R0 && G0.to !== 'player') { const q = flat(p, P.pos); if (q < R0 && Math.abs(p[1] - P.pos[1]) < 1.2 && flat(n.pos, P.pos) < R0 + 2.5 && !apart(n)) { const a = q > 0.05 ? p : n.pos, k = R0 / (flat(a, P.pos) || 1); p = [P.pos[0] + (a[0] - P.pos[0]) * k, p[1], P.pos[2] + (a[2] - P.pos[2]) * k]; } }      // точка занята игроком — встанет рядом с ним
      if (!p) W.stop(n);
      else {
        if (!n.path || (G0.live && W.t > G0.plan)) { n.path = nav.path(n.pos, p, n.radius); G0.plan = W.t + 0.35; }
        while (n.path.length > 1 && flat(n.pos, n.path[0]) < 0.12) n.path.shift();
        const w = n.path.length > 1 ? n.path[0] : p, stop = G0.to === 'player' ? Math.max(G0.near, R0) : G0.near, gap = flat(n.pos, p), v = [w[0] - n.pos[0], 0, w[2] - n.pos[2]], L = Math.hypot(v[0], v[2]);
        if (G0.keep && gap <= stop + (G0.wait ? 0.5 : 0)) { G0.wait = true; n.vel = 0; n.yaw += angDiff(n.yaw, yawTo(n.pos, p)) * ease(dt, 0.15); }
        else if (gap <= stop || (n.path.length <= 1 && L < 0.05)) {
          const to = G0.to; W.stop(n); n.vel = 0; if (G0.quiet) n.turnTo = G0.yaw;
          else emit('npc.arrive', { id: n.id, npc: n.id, tag: n.tag, by: n.id, pos: [...n.pos], point: typeof to === 'string' ? to : to?.id ?? [...p] });
        } else {
          const step = around(n, w, L); G0.wait = false;
          if (!step) { n.vel = 0; n.yaw += angDiff(n.yaw, yawTo(n.pos, P.pos)) * ease(dt, 0.15); n.wait = (n.wait ?? 0) + dt; if (n.wait > 0.5 && !n.told) { n.told = true; emit('npc.block', { id: n.id, npc: n.id, tag: n.tag, by: 'player', pos: [...n.pos] }); } if (n.wait > 8 && n.yields) n.pass = true; }      // прохода нет: стоит и ждёт, пока игрок отойдёт
          else {
          n.wait = 0; n.told = false; const want = Math.atan2(step[0], step[2]), off = Math.abs(angDiff(n.yaw, want)); n.vel = lerp(n.vel, G0.speed * (off > 1.2 ? 0.15 : 1), ease(dt, 0.12));
          n.yaw += angDiff(n.yaw, want) * ease(dt, 1 / (n.turnSpeed * 1.8));
          let go = mul(step, Math.min(L, n.vel * dt));
          for (const m of W.npcs) if (m !== n && m.state === 'up') { const s = flat(n.pos, m.pos), need = n.radius + m.radius + 0.05; if (s < need && s > 0.01) go = add(go, mul([n.pos[0] - m.pos[0], 0, n.pos[2] - m.pos[2]], (need - s) / s * 0.2)); }
          { const d0 = flat(n.pos, P.pos); n.pos = add(n.pos, go); const d1 = flat(n.pos, P.pos), m = Math.min(d0, R0); if (d1 < m && d1 > 0.01 && Math.abs(n.pos[1] - P.pos[1]) < 1.2 && !n.pass && !apart(n)) { const k = m / d1; n.pos = [P.pos[0] + (n.pos[0] - P.pos[0]) * k, n.pos[1], P.pos[2] + (n.pos[2] - P.pos[2]) * k]; } }
          const y = nav.floor(n.pos); if (y !== null) n.pos[1] = lerp(n.pos[1], y, ease(dt, 0.06));
          for (const s of W.props) if (s.spec.slip && s.state === 'free' && flat(s.pos, n.pos) < n.radius + 0.12 && Math.abs(s.pos[1] - n.pos[1]) < 0.3) { knock(s, [Math.sin(n.yaw), 0.4, Math.cos(n.yaw)], 3, s.by, center(s)); hitNpc(n, { with: s.tag, id: s.id, tag: s.tag, by: s.by ?? 'world', speed: 9, force: 99, dir: [-Math.sin(n.yaw), 0, -Math.cos(n.yaw)], pos: [...n.pos], slip: true }); break; }
          }
        }
      }
    } else {
      n.vel = 0;
      if (n.away && W.t - n.pushed > 1.5 && flat(P.pos, n.away.pos) > rad + n.radius + 0.5) { const a = n.away; W.goTo(n, a.pos); n.goal.quiet = true; n.goal.yaw = a.yaw; }      // отошли — вернулся на место
      const t = n.look && (n.look === 'player' ? P.pos : spotOf(n.look, n));
      if (n.turnTo !== null && n.turnTo !== undefined) { const d = angDiff(n.yaw, n.turnTo); n.yaw += Math.sign(d) * Math.min(Math.abs(d), n.turnSpeed * dt * 1.4); if (Math.abs(d) < 0.01) n.turnTo = null; }
      else if (t && !n.sits) { const d = angDiff(n.yaw, yawTo(n.pos, t)); if (Math.abs(d) > (n.turning ? 0.12 : 0.9)) { n.turning = true; n.yaw += d * ease(dt, 1 / n.turnSpeed); } else n.turning = false; }
    }
    n.gait = (n.gait ?? 0) + flat(was, n.pos);
    n.body.setNextKinematicTranslation(V([n.pos[0], n.pos[1] + (n.state === 'up' ? n.height / 2 : 0.3), n.pos[2]]));
    if (n.held) { n.held.pos = add(n.pos, [0, n.height * 0.5, 0]); }
  }
  const headOf = (n) => n.state === 'up' ? add(n.pos, [0, n.height * (n.sits ? 0.62 : 0.87), 0]) : add(n.pos, [0, 0.25, 0]);
  W.headOf = headOf;
  /** Что персонаж видит у цели: { seen, part: доля открытого тела 0–1, dist, angle }. */
  W.viewOf = (n, x) => {
    const e = headOf(n), T = x === 'player' ? P : typeof x === 'string' ? W.prop(x) ?? W.npc(x) : x, none = { seen: false, part: 0, dist: Infinity, angle: 180 };
    if (!T || n.state !== 'up' || n.asleep || T.hidden || T.state === 'broken' || T.state === 'worn' || T.state === 'sack') return none;
    const h = T.kind === 'prop' ? 0 : T.kind === 'npc' ? T.height : P.height, c = T.kind === 'prop' ? (T === P.held && T.state === 'held' ? hand() : center(T)) : T.pos;
    const v = sub(add(c, [0, h * 0.6, 0]), e), D = len(v), a = Math.abs(angDiff(n.yaw + n.headYaw, Math.atan2(v[0], v[2]))) / DEG;
    if (D > n.sight || a > n.fov / 2) return { ...none, dist: D, angle: a };
    const pts = h ? [0.95, 0.75, 0.5, 0.2].map((k) => add(c, [0, h * k, 0])) : [c]; let open = 0;
    for (const p of pts) { const u = sub(p, e), l = len(u), r = R.castRay(new Ray(V(e), V(mul(u, 1 / l))), l, true, undefined, GR.see); if (!r || r.timeOfImpact > l - 0.08) open++; }
    return { seen: open > 0, part: open / pts.length, dist: D, angle: a };
  };
  function watchAll() {      // 5 раз в секунду, персонажи по очереди
    W.npcs.forEach((n, i) => {
      if ((Math.round(W.t / W.dt) + i * 3) % 12) return;
      const now = new Set();
      for (const w of n.watch) {
        if (w === 'player') { if (W.viewOf(n, 'player').seen) now.add('player'); }
        else if (w === 'held') { if (P.held && W.viewOf(n, P.held).seen) now.add(P.held.id); }
        else for (const p of W.props) if ((p.tag === w || p.id === w) && p.state !== 'broken' && W.viewOf(n, p).seen) now.add(p.id);
      }
      for (const w of now) if (!n.seen.has(w)) emit('npc.see', { id: n.id, npc: n.id, tag: n.tag, by: n.id, pos: [...n.pos], what: w });
      for (const w of n.seen) if (!now.has(w)) emit('npc.lose', { id: n.id, npc: n.id, tag: n.tag, by: n.id, pos: [...n.pos], what: w });
      n.seen = now;
    });
  }
  /** Где у персонажа ладони, когда он ловит: перед грудью. Голова выше почти на полметра, поэтому лицо и руки не путаются. */
  W.palmsOf = (n) => add(n.pos, [Math.sin(n.yaw) * (n.radius + 0.2), n.height * (n.sits ? 0.42 : 0.6), Math.cos(n.yaw) * (n.radius + 0.2)]);
  function catches(n) {
    n.coming = false; if (!n.catching || n.state !== 'up' || n.held) return;
    const c = W.palmsOf(n), r = n.catchR ?? 0.27;
    for (const p of W.props) {
      if (p.state !== 'free' || p.fixed || !p.fresh || p.by === n.id || (typeof n.catching === 'function' ? !n.catching(p) : typeof n.catching === 'string' && p.tag !== n.catching)) continue;
      const a = center(p); { const u = sub(c, a), D = len(u), v = len(p.v); if (D < 4 && v > 1.5 && dot(u, p.v) > 0.8 * D * v) n.coming = true; } const d = mul(p.v, W.dt * 1.5), L = len(d) || 1, t = clamp(dot(sub(c, a), d) / (L * L)), at = mad(a, d, t); if (dist(at, c) > r + Math.min(0.12, p.size * 0.25)) continue;
      emit('npc.hit', { id: p.id, npc: n.id, tag: p.tag, with: p.tag, by: p.by ?? 'world', pos: at, speed: Math.round(len(p.v) * 10) / 10, part: 'hands' });
      const by = p.by; W.npcHold(n, p); p.from = by; n.onCatch?.(p); break;
    }
  }
  function hitNpc(n, e) {
    if (n.state !== 'up' || W.t - n.hitAt < 0.25) return;
    n.hitAt = W.t; n.by = e.by;
    const part = e.slip ? 'legs' : e.pos[1] > n.pos[1] + n.height * (n.sits ? 0.45 : 0.7) ? 'head' : 'body';
    emit('npc.hit', { id: e.id, npc: n.id, tag: e.tag, with: e.with, by: e.by ?? 'world', pos: [...e.pos], speed: Math.round(e.speed * 10) / 10, part });
    n.onHit?.({ ...e, part });
    if (n.auto && e.force >= n.tough) W.fall(n, mul(e.dir, clamp(e.force * 0.22, 0.8, 3)), e.by);
  }
  /** Уронить: impulse — [x, y, z], куда и насколько сильно; lie — сколько секунд лежать. */
  W.fall = (n, impulse = [0, 0, 1], by = 'world', lie) => {
    if (n.state !== 'up') return;
    const f = Math.hypot(impulse[0], impulse[2]); n.fallDir = f > 0.01 ? [impulse[0] / f, 0, impulse[2] / f] : [-Math.sin(n.yaw), 0, -Math.cos(n.yaw)];
    n.slide = Math.min(3.2, f * 1.1); n.lie = lie ?? n.spec.lie ?? 1.7; n.state = 'falling'; n.since = W.t; n.by = by; n.wasGoal = n.goal; W.stop(n); n.vel = 0; n.sits = false; n.col.setCollisionGroups(GR.off);
    if (n.held) W.npcDrop(n, add(impulse, [0, 2.5, 0]));
    emit('npc.fall', { id: n.id, npc: n.id, tag: n.tag, by: by ?? 'world', pos: [...n.pos] });
    n.onFall?.();
  };
  W.npcHold = (n, p) => { if (n.held) W.npcDrop(n); if (!p) return; if (P.held === p) P.held = null; if (p.state === 'float') p.body.setGravityScale(1, true); leaveAll(p); p.state = 'npc'; enable(p, false); n.held = p; p.by = n.id; p.byAt = W.t; emit('grab', about(p, n.id)); };
  W.npcDrop = (n, v = [0, 0, 0], kind = 'drop') => {
    const p = n.held; if (!p) return null; n.held = null; p.state = 'free'; enable(p, true);
    const at = n.handPos ?? add(n.pos, [Math.sin(n.yaw) * 0.35, n.height * 0.55, Math.cos(n.yaw) * 0.35]); W.move(p, sub(at, qRot(p.q, p.model.box.c)), p.q); p.by = n.id; p.byAt = W.t; p.v = v; p.body.setLinvel(V(v), true); p.body.enableCcd(true); toss(p);
    p.col.setCollisionGroups(grp(G.GHOST, 1 | 2 | 16)); p.ghostUntil = W.t + 0.3;
    emit(kind, { ...about(p, n.id), ...(kind === 'throw' && { speed: Math.round(len(v) * 10) / 10 }) }); return p;
  };
  /** Персонаж кидает то, что держит, в точку или в цель. */
  W.npcThrow = (n, to, speed = 9) => { if (!n.held) return null; const from = n.handPos ?? headOf(n), t = to === 'player' ? add(P.pos, [0, P.eye * 0.8, 0]) : spotOf(to, n), D = dist(from, t), T = clamp(D / speed, 0.15, 1.4), v = mul(sub(t, from), 1 / T); v[1] += 0.5 * g * T; return W.npcDrop(n, v, 'throw'); };

  // ---------- мешок (kit/sack.js): вещь или персонаж уходит из мира и возвращается тем же ----------
  W.stow = (o) => {
    if (o.kind === 'npc') { W.stop(o); if (o.held) W.npcDrop(o); o.state = 'sack'; o.since = W.t; o.vel = 0; o.catching = false; o.coming = false; o.col.setCollisionGroups(GR.off); for (const z of [...o.zones]) W.zones.find((x) => x.id === z)?.in.delete(o.id); o.zones.clear(); return; }
    if (P.held === o) P.held = null; if (o.state === 'float') { o.body.setGravityScale(1, true); o.phase = 0; } leaveAll(o); o.state = 'sack'; o.ghostUntil = 0; o.by = 'player'; o.byAt = W.t; enable(o, false);
  };
  /** at — середина вещи; v — с какой скоростью вылетает. Персонажу at не нужен: встанет на свободное место перед игроком, yaw — куда лицом. */
  W.unstow = (o, at, v = [0, 0, 0]) => {
    if (o.kind === 'npc') { let p = null; for (const [a, d] of [[0, 0.95], [0.6, 0.9], [-0.6, 0.9], [1.4, 0.8], [-1.4, 0.8], [3.1, 0.8]]) { const f = dirOf(P.yaw + a), q = mad(P.pos, f, d), y = nav.clear(P.pos, q, o.radius) ? nav.floor(q) : null; if (y !== null) { p = [q[0], y, q[2]]; break; } }
      o.pos = p ?? [...P.pos]; o.prev = [...o.pos]; o.yaw = o.prevYaw = typeof v === 'number' ? v : P.yaw; o.state = 'up'; o.since = W.t; o.pass = !p; o.col.setCollisionGroups(GR.npc); return; }
    o.state = 'free'; enable(o, true); const q = qAxis([0, 1, 0], P.yaw); W.move(o, sub(at, qRot(q, o.model.box.c)), q); ghost(o); toss(o); o.by = 'player'; o.byAt = W.t; o.v = v; o.body.setLinvel(V(v), true); if (v[0] || v[2]) { o.body.setAngvel(V([v[2] * 4, 1, -v[0] * 4]), true); o.body.enableCcd(true); o.thrown = W.t; }
  };

  // персонаж в луче: висит, болтает ногами; отпустили — падает по-настоящему и смешно
  W.lift = (n) => {
    if (!P.float || n.state === 'lifted' || (n.spec.mass ?? 70) > P.strength) { if (P.float) emit('heavy', { id: n.id, tag: n.tag, by: 'player', pos: [...n.pos], mass: n.spec.mass ?? 70 }); return false; }
    if (P.held) W.drop({ soft: true }); W.stop(n); P.held = n; n.state = 'lifted'; n.since = W.t; n.sits = false; n.by = 'player'; n.vel3 = [0, 0, 0]; n.arm = clamp(n.height * 0.9, 1.3, 2.6); n.col.setCollisionGroups(GR.off); n.grab = 'npc'; n.mass = n.spec.mass ?? 70;
    emit('grab', { id: n.id, tag: n.tag, by: 'player', pos: [...n.pos], npc: n.id }); n.onLift?.(); return true;
  };
  W.unlift = (v, kind) => { const n = P.held; P.held = null; n.state = 'flying'; n.since = W.t; n.vel3 = add(n.vel3, v); emit(kind, { id: n.id, tag: n.tag, by: 'player', pos: [...n.pos], npc: n.id, ...(kind === 'throw' && { speed: Math.round(len(n.vel3) * 10) / 10 }) }); return true; };
  function floatNpc(n, dt) { const m = add(n.pos, [0, n.height * 0.5, 0]), h = W.look(n.arm), to = mad(W.eye(), W.dir(), h.hit?.static ? Math.max(0.7, h.dist - 0.35) : n.arm), f = nav.floor(n.pos, 2); if (f !== null) to[1] = Math.max(to[1], f + n.height * 0.5 + 0.05); const v = sub(to, m), want = mul(v, Math.min(7, len(v) * 6) / (len(v) || 1)); n.vel3 = mix(n.vel3, want, ease(dt, 0.12)); }
  function stepAir(n, dt) {      // 'lifted' | 'flying'
    if (n.state === 'flying') n.vel3[1] -= g * dt;
    const d = mul(n.vel3, dt), L = Math.hypot(d[0], d[2]);
    if (L > 1e-5 && n.state === 'flying') { const h = R.castRay(new Ray(V(add(n.pos, [0, n.height * 0.5, 0])), V([d[0] / L, 0, d[2] / L])), L + n.radius, true, undefined, GR.wall); if (h) { n.vel3[0] *= -0.3; n.vel3[2] *= -0.3; d[0] = d[2] = 0; } }
    n.pos = add(n.pos, d);
    if (n.state === 'flying') { const f = nav.floor([n.pos[0], n.pos[1] + 0.3, n.pos[2]], 0.7); if (f !== null && n.pos[1] <= f + 0.02 && n.vel3[1] <= 0) { n.pos[1] = f; const v = n.vel3; n.state = 'up'; if (len(v) > 2.5) { W.fall(n, [v[0], 0, v[2]], 'player'); n.since = W.t - 0.36; } else { n.col.setCollisionGroups(GR.npc); emit('npc.up', { id: n.id, npc: n.id, tag: n.tag, by: 'world', pos: [...n.pos] }); } } else if (n.pos[1] < (W.floor ?? -12)) { n.pos = [...n.home.pos]; n.state = 'up'; n.col.setCollisionGroups(GR.npc); } }
  }
  /** Кто в конусе: from, dir — откуда и куда, deg — полуугол, far — дальность. Стены закрывают, стекло — нет. what: 'npc' | 'prop' | метка | функция. */
  W.cone = ({ from = W.eye(), dir = W.dir(), deg = 25, far = 8, what = 'npc' } = {}) => {
    const list = [...(what === 'prop' ? [] : W.npcs.filter((n) => n.state !== 'sack')), ...(what === 'npc' ? [] : W.props.filter((p) => p.state === 'free' || p.state === 'float'))], out = [];
    for (const o of list) { if (what !== 'npc' && what !== 'prop' && (typeof what === 'function' ? !what(o) : o.tag !== what)) continue; const c = o.kind === 'npc' ? add(o.pos, [0, o.height * 0.6, 0]) : center(o), v = sub(c, from), d = len(v), a = Math.acos(clamp(dot(v, dir) / (d || 1), -1, 1)) / DEG, slack = Math.atan2(o.kind === 'npc' ? 0.3 : o.size * 0.4, d) / DEG; if (d > far || a > deg + slack) continue; if (W.ray(from, c, { ignore: [o.id], glass: true, onlyStatic: true }).clear) out.push({ target: o, id: o.id, tag: o.tag, dist: d, angle: a }); }
    return out.sort((a, b) => a.dist - b.dist);
  };

  // ---------- зоны ----------
  const zoneOf = (p) => [...p.zones][0] ?? null;
  function track(o, pos) {      // вошёл / вышел
    for (const z of W.zones) {
      const was = o.zones.has(z.id), now = inside(z, pos, was ? 0.06 : 0); if (was === now) continue;
      if (now) { o.zones.add(z.id); z.in.set(o.id, o); } else { o.zones.delete(z.id); z.in.delete(o.id); if (o.placed === z.id) o.placed = null; }
      emit(now ? 'enter' : 'leave', { id: o.id, tag: o.tag, by: o.kind === 'prop' ? o.by ?? 'world' : o.id, pos: [...pos], who: o.id, zone: z.id });
    }
  }
  function leaveAll(p) { for (const z of [...p.zones]) { p.zones.delete(z); W.zones.find((x) => x.id === z)?.in.delete(p.id); emit('leave', { id: p.id, tag: p.tag, by: p.by ?? 'world', pos: [...p.pos], who: p.id, zone: z }); } p.placed = null; }

  // ---------- такт ----------
  const hits = [], EASE = (k) => 1 - (1 - k) ** 3;
  function floatHeld(p, dt) {      // тащим или держим лучом: тело живое, тянем его скоростью
    const c = center(p), d = p.grab === 'drag' && !P.float ? dirOf(P.yaw) : W.dir(), e = p.grab === 'drag' && !P.float ? [P.pos[0], c[1], P.pos[2]] : add(W.eye(), [0, -0.12, 0]);
    let to = mad(e, d, p.arm + (P.float ? 0 : 0)); if (P.float) { const h = W.look(p.arm + p.size * 0.5, d); if (h.hit?.static) to = mad(W.eye(), d, Math.max(0.4, h.dist - p.size * 0.5)); }
    const v = sub(to, c); if (p.grab === 'drag' && !P.float) v[1] = 0;
    const gap = len(v), sp = Math.min(p.grab === 'drag' ? 3.2 : 9, gap * (P.float ? 9 : 8)), u = gap > 1e-4 ? mul(v, sp / gap) : [0, 0, 0], now = A(p.body.linvel()), k = ease(dt, P.float ? 0.07 + p.mass * 0.004 : 0.05);
    p.body.setLinvel(V([lerp(now[0], u[0], k), p.grab === 'drag' && !P.float ? now[1] : lerp(now[1], u[1], k), lerp(now[2], u[2], k)]), true);
    const w = A(p.body.angvel()), a = 1 - ease(dt, 0.25); p.body.setAngvel(V(mul(w, a)), true);
    if (!P.float) { if (gap > 1.6) W.drop(); return; }
    // большое упёрлось в проём — на время проходит сквозь стены и снова твердеет, когда вышло на свободное место
    p.stuck = gap > 0.55 + p.size * 0.15 ? (p.stuck ?? 0) + dt : 0;
    if (!p.phase && p.stuck > 0.18) { p.phase = 1; p.col.setCollisionGroups(GR.phase); }
    else if (p.phase && gap < 0.35 && !R.intersectionWithShape(V(c), QV(p.q), new RAPIER.Cuboid(...p.model.box.h.map((v) => v * 0.92)), undefined, GR.wall)) { p.phase = 0; p.col.setCollisionGroups(GR.ghost); }
  }
  function stepUse(p, dt) {
    if (p.back && W.t > p.back) { p.on = false; p.back = 0; }
    const u = p.use, to = p.on ? 1 : 0; if (p.k === to) return;
    p.k = clamp(p.k + Math.sign(to - p.k) * dt / (u.sec ?? (u.toggle ? 0.28 : 0.09)));
    if (!u.move && !u.turn) return;
    const k = EASE(p.k), t = (u.turn ?? [0, 0, 0]).map((v) => v * k), q = qEuler(...t), pv = u.pivot ?? [0, 0, 0], loc = add(sub(pv, qRot(q, pv)), mul(u.move ?? [0, 0, 0], k));
    p.pos = add(p.base.pos, qRot(p.base.q, loc)); p.q = qMul(p.base.q, q);
    p.body.setNextKinematicTranslation(V(p.pos)); p.body.setNextKinematicRotation(QV(p.q));
  }
  W.step = () => {
    const dt = W.dt; W.t += dt;
    for (let i = 0; i < timers.length; i++) { const o = timers[i]; if (!o.fn || W.t >= o.at) { timers.splice(i--, 1); o.fn?.(); } }
    stepLook(dt); stepPlayer(dt);
    if (P.held?.kind === 'npc') floatNpc(P.held, dt); else if (P.held?.state === 'float') floatHeld(P.held, dt);
    if (P.using && (P.using.state !== 'free' || W.gap(P.using, W.eye()) > P.reach + 0.6)) W.useEnd();
    for (const n of W.npcs) { stepNpc(n, dt); catches(n); }
    for (const p of W.props) {
      p.moved = false; if (p.state !== 'free' && p.state !== 'float') continue;
      if (p.use && p.fixed) { p.prev = { pos: p.pos, q: p.q }; const k = p.k; stepUse(p, dt); p.moved = k !== p.k; continue; }
      if (p.ghostUntil && W.t > p.ghostUntil) { p.ghostUntil = 0; p.col.setCollisionGroups(GR.prop); }
      if (!asleep(p)) p.v = A(p.body.linvel());
    }
    R.step(eq);
    hits.length = 0; eq.drainCollisionEvents((a, b, on) => { if (on) hits.push([byCol.get(a), byCol.get(b), a, b]); });
    for (const [a, b, ca, cb] of hits) if (a && b) { if (a.prop) touch(a.prop, b, ca, cb); if (b.prop) touch(b.prop, a, cb, ca); }
    for (const p of W.props) {
      if (p.fixed || (p.state !== 'free' && p.state !== 'float')) continue;
      p.prev = { pos: p.pos, q: p.q };
      if (asleep(p)) { if (p.zones.size) rest(p, dt, 0); if (p.by && !p.placed) fade(p); continue; }
      p.moved = true; p.pos = A(p.body.translation()); p.q = AQ(p.body.rotation());
      const v = len(A(p.body.linvel())); let c = center(p); if (v > 4 && p.state === 'free') c = guard(p, c);
      track(p, c); rest(p, dt, v); if (v < 0.1) fade(p);
      if (v < 0.3 && p.state === 'free') { if (!p.calm || dist(p.calm.c, c) > 0.004) p.calm = { c, t: W.t }; else if (W.t - p.calm.t > 1.2 && len(A(p.body.angvel())) < 1.5) { p.body.sleep(); p.calm = null; } } else p.calm = null;      // дрожит на месте — усыпить
      if (p.thrown && v < 0.6) { p.thrown = 0; p.body.enableCcd(false); }
      if (c[1] < (W.floor ?? -12)) { W.move(p, add(p.home.pos, [0, 0.05, 0]), p.home.q); p.by = null; }      // провалилось за край мира — вернуть домой
    }
    track(P, add(P.pos, [0, 0.1, 0])); for (const n of W.npcs) if (n.state !== 'sack') track(n, add(n.pos, [0, 0.1, 0]));
    aim(); watchAll();
  };
  // страховка поверх CCD: центр быстрого предмета за такт перескочил неподвижное — вернуть к поверхности
  function guard(p, c) {
    const a = add(p.prev.pos, qRot(p.prev.q, p.model.box.c)), v = sub(c, a), d = len(v); if (d < 0.05) return c;
    const dir = mul(v, 1 / d), h = R.castRayAndGetNormal(new Ray(V(a), V(dir)), d, true, undefined, GR.wall); if (!h || h.timeOfImpact <= 0) return c;
    const n = A(h.normal), u = A(p.body.linvel()), k = dot(u, n), to = add(mad(a, dir, h.timeOfImpact), mul(n, Math.min(0.06, p.size * 0.3))); if (dot(dir, n) >= 0) return c;
    place(p, add(p.pos, sub(to, c)), p.q); if (k < 0) p.body.setLinvel(V(sub(u, mul(n, k * (1 + p.M.re)))), true); return center(p);
  }
  const fade = (p) => { if (W.t - p.byAt > 4) p.by = null; };
  function rest(p, dt, v) {
    p.still = v < 0.12 ? p.still + dt : 0;
    if (p.still < FEEL.REST || p.placed || !p.zones.size || p.state !== 'free') return;
    for (const z of p.zones) { p.placed = z; emit('place', { ...about(p), zone: z }); }
  }
  const velOf = (o) => o.prop ? o.prop.v : o.npc ? mul([Math.sin(o.npc.yaw), 0, Math.cos(o.npc.yaw)], o.npc.vel) : [0, 0, 0];
  /** Какой стороной предмет пришёл на удар: локальная нормаль наружу, [0, -1, 0] — дном. */
  function faceOf(p, me, other) {
    let n = null; const x = R.getCollider(me), y = R.getCollider(other);
    if (x && y) R.contactPair(x, y, (m, flip) => { if (!n) { const v = A(m.normal()); n = flip ? mul(v, -1) : v; } });
    return qRot(qInv(AQ(p.body.rotation())), n ?? norm(p.v)).map((v) => Math.round(v * 1000) / 1000);
  }
  function touch(p, o, me, other) {
    if (p.state !== 'free' || p.fixed) return;
    const speed = len(sub(p.v, velOf(o))), first = p.fresh && !o.npc; if (speed < 0.45 && !first) return;
    const pos = center({ ...p, pos: A(p.body.translation()), q: AQ(p.body.rotation()) }), dies = !!p.brk && speed > p.brk.speed && !(o.static?.mat === 'soft' && speed < p.brk.speed * 2);
    if (p.pinned) return; if (o.prop?.pinned) { unpin(o.prop); o.prop.body.setLinvel(V(mul(p.v, p.mass / (p.mass + o.prop.mass))), true); }
    if (o.prop && p.by && !o.prop.by) { o.prop.by = p.by; o.prop.byAt = W.t; }
    if (o.npc) { if (speed > 1.6 && p.by !== o.npc.id) hitNpc(o.npc, { with: p.tag, id: p.id, tag: p.tag, by: p.by ?? 'world', speed, force: speed * Math.sqrt(0.35 + p.mass) * (p.spec.punch ?? 1), dir: norm([p.v[0], 0, p.v[2]]), pos }); }
    else if (first || (W.t - p.landAt > 0.09 && speed > 0.7)) {
      p.landAt = W.t; p.fresh = false;
      emit('land', { ...about(p), pos, speed: Math.round(speed * 10) / 10, zone: zoneOf(p) ?? W.zones.find((z) => inside(z, pos))?.id ?? null, mat: p.mat, on: o.static?.tag ?? o.prop?.tag ?? null, bounce: p.bounce++, toss: p.toss, face: faceOf(p, me, other), q: AQ(p.body.rotation()) });
      if (!dies) noise(clamp((speed - 0.8) / 9) * p.M.loud * Math.min(1.2, 0.55 + p.mass * 0.4), pos, p);
    }
    if (dies && !mute) { p.hp--; if (p.hp <= 0) breaks.push(p); }
  }
  const breaks = [], step0 = W.step;
  W.step = () => { step0(); for (const p of breaks.splice(0)) W.breakProp(p, p.by); };

  /** Уложить спать: первое касание будит, поэтому несколько тактов усыплять на месте, пока все пары не сложатся. */
  const hush = (list) => {
    for (let i = 0, quiet = 0; i < 150 && quiet < 25; i++) { R.step(eq); eq.clear(); quiet++; for (const p of list) if (p.state === 'free' && !asleep(p)) { p.body.setLinvel(V([0, 0, 0]), false); p.body.setAngvel(V([0, 0, 0]), false); p.body.sleep(); quiet = 0; } }
    for (const p of list) if (p.state === 'free') { p.pos = A(p.body.translation()); p.q = AQ(p.body.rotation()); p.prev = { pos: [...p.pos], q: [...p.q] }; p.v = [0, 0, 0]; p.calm = null; }
  };
  /** Дать сцене улечься до начала игры: события выключены, итоговые места — «домашние». */
  /* В месте из Blender вещи расставлены на глаз: коробки чуть входят друг в друга и в полки, картины висят ни на чём. Поэтому укладка бережная (W.gentle):
     вещи расходятся медленно и не бьются, а что ушло дальше двух пальцев — возвращается на своё место и спит, пока не тронут. Их имена — в W.hung. */
  W.settle = (sec = 1.2, soft = W.gentle) => {
    mute = true; const on = P.enabled; P.enabled = false; const loose = soft ? W.props.filter((p) => !p.fixed) : [], from = new Map(loose.map((p) => [p, { c: center(p), pos: [...p.pos], q: [...p.q] }])); W.hung = [];
    const calm = (p) => { if (asleep(p)) return; for (const [get, set, top] of [['linvel', 'setLinvel', 0.35], ['angvel', 'setAngvel', 1.2]]) { const v = A(p.body[get]()), l = len(v); if (l > top) p.body[set](V(mul(v, top / l)), false); } };
    for (let i = 0; i < sec / W.dt; i++) { W.step(); loose.forEach(calm); }
    const stray = () => loose.filter((p) => { const o = from.get(p); return p.state === 'free' && !p.pinned && (dist(center(p), o.c) > 0.045 || qRot(p.q, qRot(qInv(o.q), [0, 1, 0]))[1] < 0.9); });
    for (let k = 0, out; soft && k < 5 && ((out = stray()).length || !k); k++) { for (const p of out) { const o = from.get(p); W.move(p, o.pos, o.q); pin(p); W.hung.push(p.id); } hush(loose); }
    for (const p of W.props) { p.home = { pos: [...p.pos], q: [...p.q] }; p.by = null; p.prev = { pos: [...p.pos], q: [...p.q] }; p.placed = [...p.zones][0] ?? null; }
    for (const n of W.npcs) n.seen = new Set();
    W.t = 0; timers.length = 0; P.enabled = on; P.landed = null; mute = false;
  };
  /** Место приехало посреди игры: его вещи стоят там, где поставлены, и оживают от касания. */
  W.settleNew = (list) => { for (const p of list) { if (!p.fixed) { pin(p); (W.hung ??= []).push(p.id); } p.home = { pos: [...p.pos], q: [...p.q] }; p.prev = { pos: [...p.pos], q: [...p.q] }; const m = mute; mute = true; if (!p.fixed) track(p, center(p)); p.placed = [...p.zones][0] ?? null; mute = m; } };
  /** Починить мир: предметы, рычаги и персонажи — как в начале. Игрок остаётся, где был. sack: true — то, что в мешке, там и остаётся. */
  W.reset = ({ npcs = true, sack: keep = false } = {}) => {
    W.useEnd(); mute = true; P.held = null; P.worn = {}; timers.length = 0;
    for (const p of W.props.filter((x) => x.shard)) { W.removeProp(p); W.onGone?.(p); }
    if (!keep) W.sack?.clear();
    for (const p of W.props) {
      if (p.state === 'sack' && keep) continue;
      if (p.state === 'float') p.body.setGravityScale(1, true);
      p.state = 'free'; p.hp = p.brk?.hits ?? 0; p.by = null; p.thrown = 0; p.placed = null; p.on = !!p.use?.on; p.back = 0; p.k = p.on ? 1 : 0; p.body.enableCcd(false); p.col.setCollisionGroups(GR.prop); p.ghostUntil = 0; p.zones.clear();
      enable(p, true); if (p.fixed) { const h = p.on ? p.home : p.base; place(p, h.pos, h.q); p.prev = { pos: [...p.pos], q: [...p.q] }; } else { W.move(p, p.home.pos, p.home.q); if (W.hung?.includes(p.id)) pin(p); else p.body.sleep(); }
    }
    if (W.gentle) hush(W.props.filter((p) => !p.fixed));
    for (const z of W.zones) z.in.clear();
    if (npcs) for (const n of W.npcs) { if (n.state === 'sack' && keep) continue; W.stop(n); n.held = null; n.pos = [...n.home.pos]; n.yaw = n.home.yaw; n.state = 'up'; n.slide = 0; n.since = W.t; n.zones.clear(); n.seen = new Set(); n.sits = false; n.pass = false; n.push = 0; n.col.setCollisionGroups(GR.npc); n.onReset?.(); }
    P.zones.clear();
    for (const p of W.props) if (!p.fixed && p.state === 'free') { track(p, center(p)); p.placed = [...p.zones][0] ?? null; }
    track(P, add(P.pos, [0, 0.1, 0])); mute = false;
    bus.emit('reset', { t: W.t, id: 'world', tag: 'world', by: 'player', pos: [...P.pos] });
  };
  W.free = () => R.free();
  return W;
}
