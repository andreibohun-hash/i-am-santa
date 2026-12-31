/* kit/sack.js — мешок: место для вещей, которое всегда с собой. Логика без картинки (мир и headless одинаковы); вид — kit/sackview.js.
   Последнее — первым. Вещь не удаляется, а уходит из мира (state 'sack') и возвращается той же самой; персонажа с sack: true можно посадить внутрь.
     g.sack.set({ cap: 12, slow: 0.012, model: 'assets/models/sack.glb' });  g.sack.put();  g.sack.take();  g.sack.dump();
   События: place {zone: 'sack', id, tag, by, n, mass} — положили; use {id: 'sack', out} — достали; use {id: 'sack', dump: true, ids} — вывалили; sack.full, sack.empty. */
import { add, dirOf, mad, clamp } from './math.js';

export function createSack({ W, emit, place = () => undefined }) {
  const P = W.player, S = { cap: 12, slow: 0.012, slowMax: 0.35, gap: 0.09, list: [], isOpen: false, look: null }; W.sack = S;
  const bodyOf = (x) => typeof x === 'string' ? W.prop(x) ?? W.npc(x) ?? null : x?.kind ? x : x?.body ?? null;
  const massOf = (o) => o.kind === 'npc' ? o.spec.mass ?? 70 * (o.height / 1.75) ** 3 : o.mass;
  const weigh = () => { S.mass = Math.round(S.list.reduce((s, o) => s + massOf(o), 0) * 100) / 100; P.load = 1 - Math.min(S.slowMax, S.mass * S.slow); };
  const about = (o) => ({ id: o.id, tag: o.tag, by: 'player', pos: [...o.pos], ...(o.kind === 'npc' && { npc: o.id }) });
  S.mass = 0; P.load = 1;
  Object.defineProperties(S, { ids: { get: () => S.list.map((o) => o.id) }, size: { get: () => S.list.length }, top: { get: () => S.list.at(-1)?.id ?? null }, full: { get: () => S.list.length >= S.cap } });
  /** cap — сколько влезает, slow — на сколько медленнее шаг за килограмм, slowMax — не больше этого; gap — секунд между вещами, когда вываливаешь; model — путь к .glb (в браузере). */
  S.set = (o = {}) => { for (const k of ['cap', 'slow', 'slowMax', 'gap']) if (o[k] !== undefined) S[k] = o[k]; weigh(); return S.look?.set(o) ?? Promise.resolve(S); };
  S.has = (x) => S.list.includes(bodyOf(x));
  /** Горловина в мире: перед игроком на уровне живота, у стены — ближе. */
  S.mouth = (far = 0.62) => { const f = dirOf(P.yaw), e = add(P.pos, [0, P.eye * 0.68, 0]), h = W.ray(e, mad(e, f, far + 0.2), { onlyStatic: true }); return mad(e, f, h.clear ? far : Math.max(0.1, h.dist - 0.2)); };
  /** Кого под прицелом можно сунуть в мешок: вещь, которую берут в руки, или персонаж с sack: true. */
  S.aimed = () => { const n = W.cone({ deg: 13, far: 2.3, what: (o) => o.kind === 'npc' && !!o.spec.sack && o.state === 'up' })[0]?.target, a = P.aim; return n && (!a || W.cone({ deg: 6, far: 2.3, what: (o) => o === n }).length) ? n : a?.kind === 'prop' && a.grab && a.grab !== 'drag' && a.state === 'free' ? a : null; };
  /** Положить: вещь, её имя, персонаж; без имени — то, что в руках. quiet — без событий и картинки (загрузка сохранения). → id или null. */
  S.put = (x = P.held, { quiet = false } = {}) => {
    const o = bodyOf(x); if (!o || S.list.includes(o)) return null; if (o.kind === 'prop' ? o.fixed || !['free', 'held', 'float'].includes(o.state) : o.state !== 'up') return null;
    if (S.full) { emit('sack.full', { ...about(o), n: S.size }); S.look?.no(); return null; }
    const from = quiet ? null : S.look?.from(o); W.stow(o); S.list.push(o); weigh(); if (quiet) return o.id;
    S.look?.put(o, from); emit('place', { ...about(o), zone: 'sack', n: S.size, mass: S.mass }); return o.id;
  };
  const face = (o) => (o.kind === 'npc' ? P.yaw : P.yaw + Math.PI);
  /** Достать: последнее или по имени. Вещь — в руки (что было в руках, аккуратно ляжет), персонаж — на пол перед тобой. → id или null. */
  S.take = (x, { quiet = false } = {}) => {
    const o = x === undefined || x === null ? S.list.at(-1) : bodyOf(x); if (!o || !S.list.includes(o)) { if (!S.list.length) { emit('sack.empty', { id: 'sack', tag: 'sack', by: 'player', pos: [...P.pos] }); S.look?.no(); } return null; }
    S.list.splice(S.list.indexOf(o), 1); weigh(); if (o.place !== undefined) o.place = place() ?? o.place;
    if (o.kind === 'npc') { W.unstow(o, null, face(o)); S.look?.out(o); } else { S.look?.prep(o); W.unstow(o, S.mouth()); if (o.grab) W.grab(o); S.look?.out(o); }
    if (!quiet) emit('use', { ...about(o), id: 'sack', tag: 'sack', out: o.id, n: S.size }); return o.id;
  };
  /** Перевернуть: всё сыплется по одному, последнее первым, с грохотом. → сколько вещей. */
  S.dump = ({ quiet = false } = {}) => {
    const all = S.list.splice(0).reverse(), at = [...P.pos]; weigh(); if (!all.length) { if (!quiet) { emit('sack.empty', { id: 'sack', tag: 'sack', by: 'player', pos: at }); S.look?.no(); } return 0; }
    S.look?.dump(all); all.forEach((o, i) => W.after(0.22 + i * S.gap, () => {
      if (o.state !== 'sack') return; if (o.place !== undefined) o.place = place() ?? o.place; const a = P.yaw + (i % 5 - 2) * 0.32, f = [-Math.sin(a), 0, -Math.cos(a)];
      if (o.kind === 'npc') W.unstow(o, null, face(o)); else { S.look?.prep(o); W.unstow(o, add(S.mouth(0.5 + i % 3 * 0.07), [0, 0.12, 0]), [f[0] * (0.9 + i % 4 * 0.25), 0.7, f[2] * (0.9 + i % 4 * 0.25)]); } S.look?.spill(o, i);
    }));
    W.noise(clamp(0.25 + S.gap * 0.5 + all.length * 0.06 + all.reduce((s, o) => s + massOf(o), 0) * 0.01), at, { id: 'sack', tag: 'sack' });
    if (!quiet) emit('use', { id: 'sack', tag: 'sack', by: 'player', pos: at, dump: true, ids: all.map((o) => o.id), n: 0 }); return all.length;
  };
  /** Открытый мешок в левой руке: главная кнопка суёт в него всё, что под прицелом или в руках. */
  S.open = (on = true) => { if (S.isOpen !== !!on) { S.isOpen = !!on; emit('sack.open', { id: 'sack', tag: 'sack', by: 'player', pos: [...P.pos], on: S.isOpen }); } return S; };
  /** Кнопка мешка: в руках вещь — положить; под прицелом зверь — посадить; иначе достать последнее. */
  S.main = () => { if (P.held) return S.put() && 'put'; const n = S.aimed(); if (n?.kind === 'npc') return S.put(n) && 'put'; return S.take() && 'take'; };
  /** Сохранение: имена в порядке укладки; load кладёт те же вещи из мира без событий. */
  S.save = () => S.ids; S.load = (ids = []) => { for (const id of ids) S.put(id, { quiet: true }); return S; };
  S.forget = (o) => { const i = S.list.indexOf(o); if (i >= 0) { S.list.splice(i, 1); weigh(); } };
  S.clear = () => { S.list = []; S.isOpen = false; weigh(); S.look?.clear(); };
  return S;
}
