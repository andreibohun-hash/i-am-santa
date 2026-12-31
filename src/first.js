/* src/first.js — первый подарок: выпадает из мешка прямо перед игроком, большой и с золотым бантом. Пока учимся, под ёлкой берётся только он. */
import { modelOf } from '../kit/glb.js';
import { clamp, lerp } from '../kit/math.js';

const SPOT = [3.35, 0, 8.62], ID = 'parcel-first', BIG = 1.5;
export function createFirst({ g, core }) {
  const { W, player: P } = g, F = { at: 0, down: false }, M = W.lib.get(ID); let spec = null, from = null, look = 0, held = [], touched = false;
  { const p = W.prop(ID); if (p && M?.glb) { const n = M.glb.nodes.find((x) => x.name === M.name); W.lib.set('parcel-big', modelOf(M.glb, n, { scale: BIG })); spec = { ...p.spec, model: 'parcel-big', proto: 'parcel-big', hold: { ...p.spec.hold, scale: 0.55 } }; } }
  /** Чужие подарки под ёлкой в обучении не берутся: выбирать не из чего. */
  const lock = (on) => { if (on && !held.length) { held = W.props.filter((p) => p.tag === 'gift-box' && p.grab).map((p) => [p, p.grab]); for (const [p] of held) p.grab = false; } else if (!on) { for (const [p, v] of held) p.grab = v; held = []; } };
  F.arm = () => { if (!core.state.tutorial || core.isDone('first')) return; lock(true); if (spec && W.prop(ID) && P.held?.id !== ID) g.props.remove(W.prop(ID)); };
  /** Мешок тряхнуло — подарок вылетел и лёг в середину кадра; взгляд провожает его, если палец не занят. */
  F.drop = () => { if (!spec || W.prop(ID) || core.isDone('first')) return; const s = Math.sin(P.yaw), c = Math.cos(P.yaw); from = [P.pos[0] - s * 0.35 + c * 0.45, P.pos[1] + 1.55, P.pos[2] - c * 0.35 - s * 0.45]; g.props.add({ ...spec, at: from, yaw: 24, q: undefined }); F.at = g.now; F.down = false; touched = false; look = g.now + 1.5; g.audio.sfx('whoosh', { vol: 0.8 }); g.audio.sfx('jingle', { vol: 1 }); };
  g.on('landed', () => { F.arm(); g.after(1.75, F.drop); }); g.on('task.done', (e) => { if (e.id === 'first') lock(false); }); g.on('tasks.reset', () => { if (core.state.tutorial && !core.isDone('first')) { F.arm(); g.after(0.3, F.drop); } else { lock(false); if (!W.prop(ID) && spec && !core.isDone('first')) g.props.add(spec); } });
  g.root?.addEventListener?.('pointermove', () => {}); addEventListener('pointerdown', () => { touched = true; }, true);
  g.onStep((dt, now) => {
    if (!F.at) return; const p = W.prop(ID); if (!p || P.held === p) { F.at = 0; return; } const t = (now - F.at) / 0.72, k = clamp(t), a = (k - 1) * 1.6, h = 0.9 * 4 * k * (1 - k), hop = t > 1 ? Math.max(0, Math.sin((t - 1) * Math.PI / 0.34)) * 0.09 * (t < 1.34 ? 1 : 0) : 0;
    if (t < 1.36) { W.move(p, [lerp(from[0], SPOT[0], k), lerp(from[1], SPOT[1], k * k) + h * 0.4 + hop, lerp(from[2], SPOT[2], k)], [Math.sin(a) * 0.6, Math.sin(0.2), 0, Math.cos(a)].map((v, i, q) => v / Math.hypot(...q))); if (t >= 1 && !F.down) { F.down = true; g.audio.sfx('thud', { pos: SPOT }); g.audio.sfx('jingle', { pos: SPOT, vol: 1.3 }); g.fx.burst([SPOT[0], 0.1, SPOT[2]], 'dust', { n: 10 }); g.fx.burst([SPOT[0], 0.5, SPOT[2]], 'stars', { n: 10 }); g.fx.shake(0.15); } }
    if (now < look && !touched) { const e = W.eye(), v = [SPOT[0] - e[0], SPOT[1] + 0.25 - e[1], SPOT[2] - e[2]], y = Math.atan2(-v[0], -v[2]), pt = Math.atan2(v[1], Math.hypot(v[0], v[2])); P.yaw += Math.atan2(Math.sin(y - P.yaw), Math.cos(y - P.yaw)) * Math.min(1, dt * 5); P.pitch += (pt - P.pitch) * Math.min(1, dt * 5); }
    if (now > F.at + 2) F.at = 0;
  });
  return F;
}
