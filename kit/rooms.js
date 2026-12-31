/* kit/rooms.js — комнаты за стеной не рисуются. Из точек по полу каждой комнаты во все стороны пускаются лучи: через какие комнаты луч прошёл, те и видно — и в какой стороне.
   Комната рисуется, если хоть один такой луч попадает в кадр.    Считается один раз и понемногу, пока идёт игра; не посчитано — видно всё. Закрытая дверь тоже стена. Ошибается только в сторону лишнего. */
import { qInv, qRot, sub } from './math.js';

export const ROOMS = { STEP: 0.9, AZ: 96, PITCH: [-48, -26, -9, 7, 24, 46], EYE: [1.45, 2.6], FAR: 26, MS: 1.2, LINGER: 0.25, SLACK: 0.24 };      // м между точками; лучей по кругу и их наклоны; высота глаз; даль; миллисекунд на кадр; секунд, пока скрытая ещё рисуется; запас по краям кадра, рад
const DIRS = ROOMS.PITCH.flatMap((p, j) => Array.from({ length: ROOMS.AZ }, (_, i) => { const a = (i + j / ROOMS.PITCH.length) / ROOMS.AZ * Math.PI * 2, e = p * Math.PI / 180; return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; }));

export function createRooms({ W, clock = () => performance.now() }) {
  const plans = new Map(), R = { on: true, plans };
  /** Глухая ли оболочка: стена, пол, потолок. Мебель, перила, ёлка и стекло взгляду не помеха. */
  const wall = (s, tops) => { if (/glass|window/.test(s.id) || s.mat === 'glass') return false; if (!s.span) return true; const [x, y, z] = s.span; const slab = Math.max(x, z) >= 0.7 && Math.min(x, z) <= 0.6; return slab && (y >= 1.9 || y >= 0.25 && tops.some((t) => Math.abs(t - s.top) < 0.4)) || y <= 0.5 && Math.min(x, z) >= 1.5; };
  const glassy = (p) => p.model.glass || p.model.glb && p.model.prims.some(({ prim }) => p.model.glb.materials[prim.mat]?.alphaMode === 'BLEND');
  function planOf(P) {
    let L = plans.get(P); if (L) return L; const rooms = [...P.lit.rooms.values()].filter((r) => r.box), S = ROOMS.STEP; plans.set(P, L = { rooms, pts: [], doors: [], skip: null, next: 0 }); if (rooms.length < 2) return L;
    const tops = rooms.map((r) => r.box[1][1]); L.skip = new Set(P.shells.filter((s) => !wall(s, tops)).map((s) => s.id));
    for (const p of Object.values(P.doors ?? {})) if (L.doors.length < 30 && p.size > 1.2 && !glassy(p)) { const b = p.model.box, q = p.base.q, c = qRot(q, b.c).map((v, i) => v + p.base.pos[i]); L.doors.push({ p, c, qi: qInv(q), h: b.h.map((v) => v + 0.02) }); }
    rooms.forEach((r, ri) => { const [a, b] = r.box, n = [0, 2].map((k) => Math.max(1, Math.round((b[k] - a[k]) / S))); for (const y of ROOMS.EYE) { if (a[1] + y > b[1] - 0.2) continue; for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) L.pts.push({ r: ri, at: [a[0] + (i + 0.5) * (b[0] - a[0]) / n[0], a[1] + y, a[2] + (j + 0.5) * (b[2] - a[2]) / n[1]], i: 0, see: null, out: new Map() }); } });
    return L;
  }
  const within = (r, p, e = 0) => { const [a, b] = r.box; return p[0] > a[0] - e && p[0] < b[0] + e && p[1] > a[1] - e && p[1] < b[1] + e && p[2] > a[2] - e && p[2] < b[2] + e; };
  // через какие закрытые двери прошёл луч: биты
  const gates = (L, o, d, far) => { let m = 0; L.doors.forEach((g, k) => { const a = qRot(g.qi, sub(o, g.c)), v = qRot(g.qi, d); let t0 = 0, t1 = far; for (let i = 0; i < 3; i++) { if (Math.abs(v[i]) < 1e-9) { if (Math.abs(a[i]) > g.h[i]) return; continue; } let p = (-g.h[i] - a[i]) / v[i], q = (g.h[i] - a[i]) / v[i]; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); if (t0 > t1) return; } (L.hits ??= []).push([k, t0]); m |= 1 << k; }); return m; };
  function cast(L, pt, until) {
    while (pt.i < DIRS.length) {
      const row = pt.i / ROOMS.AZ | 0, bit = 1 << ((pt.i % ROOMS.AZ + row / ROOMS.PITCH.length) / ROOMS.AZ * 32 & 31), d = DIRS[pt.i++], to = [0, 1, 2].map((k) => pt.at[k] + d[k] * ROOMS.FAR), h = W.ray(pt.at, to, { onlyStatic: true, ignore: L.skip }), far = h.clear ? ROOMS.FAR : Math.hypot(...sub(h.pos, pt.at)); L.hits = null; gates(L, pt.at, d, far); const by = L.hits?.sort((a, b) => a[1] - b[1]) ?? [];
      let m = 0, k = 0; for (let t = 0.2; t < far + 0.25; t += 0.3) { while (k < by.length && by[k][1] < t) m |= 1 << by[k++][0]; const s = Math.min(t, far - 0.02), p = [pt.at[0] + d[0] * s, pt.at[1] + d[1] * s, pt.at[2] + d[2] * s]; L.rooms.forEach((r, i) => { if (i !== pt.r && within(r, p, 0.08)) { const key = i * 0x40000000 + m; let set = pt.out.get(key); if (!set) pt.out.set(key, set = { i, m, rows: new Uint32Array(ROOMS.PITCH.length) }); set.rows[row] |= bit; } }); }
      if ((pt.i & 7) === 0 && clock() > until) return false;
    }
    pt.see = [...pt.out.values()]; pt.out = null; return true;
  }
  /** Комнаты, которые видно из точки p, — множество записей; null — неизвестно или точка снаружи: рисовать всё. cam — { dir, v, h }: взгляд и половины угла кадра в радианах; без него — во все стороны. */
  R.from = (P, p, cam = null) => {
    const rows = ROOMS.PITCH.map(() => 0xffffffff); if (cam) { const az = Math.atan2(cam.dir[2], cam.dir[0]), up = Math.asin(Math.max(-1, Math.min(1, cam.dir[1]))), H = Math.min(Math.PI, cam.h / Math.max(0.25, Math.cos(up)) + ROOMS.SLACK), V = cam.v * 1.2 + ROOMS.SLACK; let bits = 0; for (let i = 0; i < 32; i++) { const a = (i + 0.5) / 32 * Math.PI * 2 - az, d = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (d < H + Math.PI / 32) bits |= 1 << i; } ROOMS.PITCH.forEach((q, j) => { rows[j] = Math.abs(q * Math.PI / 180 - up) < V ? bits : 0; }); }
    const L = planOf(P); if (L.rooms.length < 2) return null; const own = L.rooms.map((r, i) => i).filter((i) => within(L.rooms[i], p, 0.2)); if (!own.length) return null;
    const open = L.doors.reduce((m, g, i) => m | (g.p.k > 0.01 || g.p.on || g.p.state !== 'free' ? 1 << i : 0), 0), out = new Set(own.map((i) => L.rooms[i])), S = ROOMS.STEP * 1.25; let some = false;
    for (const pt of L.pts) { if (!own.includes(pt.r) || Math.abs(pt.at[0] - p[0]) > S || Math.abs(pt.at[2] - p[2]) > S || Math.abs(pt.at[1] - p[1]) > 1.6) continue; some = true; if (!pt.see) { L.want = pt; return null; } for (const s of pt.see) if ((s.m & ~open) === 0 && s.rows.some((b, j) => b & rows[j])) out.add(L.rooms[s.i]); }
    return some ? out : null;
  };
  /** Считать понемногу: сначала то, что нужно прямо сейчас. */
  R.work = (P, ms = ROOMS.MS) => { const L = planOf(P), until = clock() + ms; if (L.want && !L.want.see && !cast(L, L.want, until)) return false; L.want = null; while (L.next < L.pts.length) { const pt = L.pts[L.next]; if (!pt.see && !cast(L, pt, until)) return false; L.next++; if (clock() > until) return false; } return true; };
  R.done = (P) => { const L = plans.get(P); return !!L && L.next >= L.pts.length; };
  R.forget = (P) => plans.delete(P); return R;
}
