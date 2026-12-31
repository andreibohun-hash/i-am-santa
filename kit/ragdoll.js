/* kit/ragdoll.js — тряпичная кукла для падения: 15 точек, стержни между ними и столкновения с неподвижным миром. Только картинка: место персонажа
   и сроки падения решает world.js, кукла лежит там же, где он. Поза читается обратно в 22 поворота, из неё персонаж и поднимается. */
import { B, qBasis } from './skeleton.js';
import { add, sub, mul, dot, cross, norm, len, clamp, qAxis, qMul, qRot, qSlerp, qEuler, ease } from './math.js';

const PT = ['pel', 'chest', 'head', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'hiL', 'knL', 'foL', 'hiR', 'knR', 'foR'], I = Object.fromEntries(PT.map((p, i) => [p, i])), R0 = [0.115, 0.115, 0.12, 0.075, 0.05, 0.05, 0.075, 0.05, 0.05, 0.095, 0.065, 0.065, 0.095, 0.065, 0.065], IM = [0.45, 0.45, 0.8, 0.7, 1.2, 1.6, 0.7, 1.2, 1.6, 0.6, 1, 1.3, 0.6, 1, 1.3], H = 1 / 60;

export function createDoll({ sol, at, yaw, W, n }) {
  const r = sol.r, s = r.height / 1.7, q0 = qAxis([0, 1, 0], yaw), P0 = (b) => r.P0[r.ix[b]], hc = [0, 0.1 * s, 0.02 * s], world = (p) => add(at, qRot(q0, p)), J = ['Hips', 'Neck', null, 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
  const x = J.map((b) => world(b ? sol.at(b) : add(sol.at('Head'), hc))), flat0 = J.map((b) => b ? P0(b) : add(P0('Head'), hc)), D = (a, b) => len(sub(flat0[I[a]], flat0[I[b]])), [a1, a2] = r.arm, [l1, l2] = r.leg, rad = R0.map((v) => v * s);
  const rods = [...[['pel', 'hiL'], ['pel', 'hiR'], ['hiL', 'hiR'], ['chest', 'shL'], ['chest', 'shR'], ['shL', 'shR'], ['pel', 'chest'], ['chest', 'head']].map(([a, b]) => [I[a], I[b], D(a, b), 1]), ...[['chest', 'hiL'], ['chest', 'hiR'], ['pel', 'shL'], ['pel', 'shR'], ['shL', 'hiL'], ['shR', 'hiR'], ['shL', 'hiR'], ['shR', 'hiL'], ['head', 'shL'], ['head', 'shR']].map(([a, b]) => [I[a], I[b], D(a, b), 0.3]), [I.shL, I.elL, a1, 1], [I.elL, I.haL, a2, 1], [I.shR, I.elR, a1, 1], [I.elR, I.haR, a2, 1], [I.hiL, I.knL, l1, 1], [I.knL, I.foL, l2, 1], [I.hiR, I.knR, l1, 1], [I.knR, I.foR, l2, 1]];
  const mins = [['shL', 'haL', (a1 + a2) * 0.42], ['shR', 'haR', (a1 + a2) * 0.42], ['hiL', 'foL', (l1 + l2) * 0.42], ['hiR', 'foR', (l1 + l2) * 0.42], ['knL', 'knR', 0.15 * s], ['foL', 'foR', 0.13 * s], ['haL', 'pel', 0.2 * s], ['haR', 'pel', 0.2 * s], ['elL', 'pel', 0.22 * s], ['elR', 'pel', 0.22 * s], ['haL', 'chest', 0.22 * s], ['haR', 'chest', 0.22 * s], ['head', 'pel', D('head', 'pel') * 0.82], ['knL', 'chest', 0.3 * s], ['knR', 'chest', 0.3 * s]].map(([a, b, l]) => [I[a], I[b], l]);
  // толчок: верх уносит по направлению удара, ноги подбивает — падение читается сразу
  const f = n.fallDir ?? [0, 0, 1], sl = n.slide ?? 1, sp = (a, u) => add(mul(f, a), [0, u, 0]), v0 = PT.map((p) => p === 'head' ? sp(2.3 + sl, 0.9) : p === 'chest' || /^sh/.test(p) ? sp(1.9 + sl * 0.9, 1.1) : /^(el|ha)/.test(p) ? sp(0.6 + sl * 0.4, 2.6) : p === 'pel' || /^hi/.test(p) ? sp(0.8 + sl * 0.55, 1.5) : /^kn/.test(p) ? sp(-0.1, 1.7) : sp(-0.9, 1.6)), side = cross([0, 1, 0], f), px = x.map((p, i) => sub(p, mul(add(v0[i], mul(side, (i % 2 ? 0.35 : -0.35))), H)));
  let acc = 0; const doll = { x, back: true, hits: 0 }, fwd = () => norm(cross(norm(sub(x[I.hiL], x[I.hiR])), norm(sub(x[I.chest], x[I.pel]))));
  function sub1(tar) {
    for (let i = 0; i < x.length; i++) { const v = mul(sub(x[i], px[i]), 0.992); px[i] = x[i]; x[i] = add(x[i], [v[0], v[1] - 9.8 * H * H, v[2]]); }
    const pull = mul(sub(tar, x[I.pel]), ease(H, 0.5)); for (let i = 0; i < x.length; i++) { x[i] = [x[i][0] + pull[0], x[i][1], x[i][2] + pull[2]]; px[i] = [px[i][0] + pull[0], px[i][1], px[i][2] + pull[2]]; }
    for (let it = 0; it < 7; it++) {
      for (const [a, b, l, k] of rods) { const d = sub(x[b], x[a]), L = len(d) || 1e-5, w = (L - l) / L * k / (IM[a] + IM[b]); x[a] = add(x[a], mul(d, w * IM[a])); x[b] = sub(x[b], mul(d, w * IM[b])); }
      for (const [a, b, l] of mins) { const d = sub(x[b], x[a]), L = len(d) || 1e-5; if (L < l) { const w = (L - l) / L / (IM[a] + IM[b]) * 0.8; x[a] = add(x[a], mul(d, w * IM[a])); x[b] = sub(x[b], mul(d, w * IM[b])); } }
      const F = fwd(); for (const S of ['L', 'R']) { const h = x[I['hi' + S]], o = x[I['fo' + S]], k = I['kn' + S], c = dot(sub(x[k], mul(add(h, o), 0.5)), F); if (c < 0) { x[k] = sub(x[k], mul(F, c * 0.7)); x[I['fo' + S]] = add(o, mul(F, c * 0.3)); } }      // колено назад не гнётся
      if (it % 3 === 0) for (let i = 0; i < x.length; i++) { const h = W.push(x[i], rad[i]); if (h) { const v = sub(x[i], px[i]), vn = dot(v, h.n), t = sub(v, mul(h.n, vn)); x[i] = h.pos; px[i] = sub(x[i], add(mul(t, 0.62), mul(h.n, Math.max(0, -vn * 0.18)))); } }
    }
    for (let i = 0; i < x.length; i++) { const v = sub(x[i], px[i]), L = len(v); if (L > 0.16) px[i] = sub(x[i], mul(v, 0.16 / L)); }
  }
  doll.step = (dt, p) => { acc = Math.min(acc + dt, 0.1); while (acc >= H) { acc -= H; sub1(p); } };
  /** Поза куклы → повороты костей и сдвиг таза. final — выбрать, куда лицом вставать. Возвращает поворот тела вокруг оси y. */
  doll.read = (d, hip, p, final = false) => {
    const X = norm(sub(x[I.hiL], x[I.hiR])), Y = norm(sub(x[I.chest], x[I.pel])), Zp = norm(cross(X, Y)), Xs = norm(sub(x[I.shL], x[I.shR])), Zs = norm(cross(Xs, Y)); doll.back = Zp[1] > 0; let psi = yaw; if (final) { const a = doll.back ? mul(Y, -1) : Y; psi = Math.atan2(a[0], a[2]); }
    const qi = qAxis([0, 1, 0], -psi), L = (v) => qRot(qi, v), basis = (a0, b0, a, b) => qBasis(a0, b0, L(a), L(b)), set = (b, q) => { const i = b * 4; d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; d[i + 3] = q[3]; };
    const qp = basis([0, 1, 0], [0, 0, 1], norm(cross(Zp, X)), Zp), qc = basis([0, 1, 0], [0, 0, 1], norm(cross(Zs, Xs)), Zs), Yh = norm(sub(x[I.head], x[I.chest])), Zh = norm(cross(Xs, Yh)), qh = basis([0, 1, 0], [0, 0, 1], norm(cross(Zh, Xs)), Zh);
    set(B.Hips, qp); set(B.Spine, qSlerp(qp, qc, 0.35)); set(B.Spine1, qSlerp(qp, qc, 0.7)); set(B.Spine2, qc); set(B.Neck, qSlerp(qc, qh, 0.5)); set(B.Head, qh); set(B.LeftShoulder, qc); set(B.RightShoulder, qc);
    const limb = (a, b, c, n0, g0, i, alt, end) => { const e = norm(sub(x[I[b]], x[I[a]])), f2 = norm(sub(x[I[c]], x[I[b]])); let g = sub(f2, mul(e, dot(e, f2))); const m = len(g), k = clamp(m / 0.25); g = add(mul(m > 1e-4 ? mul(g, 1 / m) : alt, k), mul(alt, 1 - k)); const h = norm(cross(e, g)), q1 = basis(n0, g0, e, norm(cross(h, e))), q2 = basis(n0, g0, f2, norm(cross(h, f2))); set(i, q1); set(i + 1, q2); set(i + 2, end ? qMul(q2, end) : q2); if (i >= B.LeftUpLeg) set(i + 3, end ? qMul(q2, end) : q2); };
    limb('shL', 'elL', 'haL', [1, 0, 0], [0, 0, 1], B.LeftArm, Zs); limb('shR', 'elR', 'haR', [-1, 0, 0], [0, 0, 1], B.RightArm, Zs); const toe = qEuler(28, 0, 0); limb('hiL', 'knL', 'foL', [0, -1, 0], [0, 0, -1], B.LeftUpLeg, mul(Zp, -1), toe); limb('hiR', 'knR', 'foR', [0, -1, 0], [0, 0, -1], B.RightUpLeg, mul(Zp, -1), toe);
    const h = L(sub(x[I.pel], p)), o = r.P0[r.ix.Hips]; hip[0] = h[0] - o[0]; hip[1] = h[1] - o[1]; hip[2] = h[2] - o[2]; return psi;
  };
  return doll;
}
