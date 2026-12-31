/* src/chimney.js — первая минута: подошёл к трубе на крыше, полез, застрял животом в жерле, раскачался, провалился в камин в саже.
   Правило раскачки — в games.js (chimney), здесь — тело, снег с края и звук. Место одно: настоящая труба крыши 412. */
import { DEG, clamp, lerp, ease, smooth } from '../kit/math.js';

const YAW = 158, BACK = 0.42, HOLE = [0.6, 9.95, 8], MOUTH = [HOLE[0] + Math.sin(YAW * DEG) * BACK, HOLE[1], HOLE[2] + Math.cos(YAW * DEG) * BACK], NEAR = 1.75, SIT = 9.1, SIDE = [Math.cos(YAW * DEG), -Math.sin(YAW * DEG)];      // жерло; с какого расстояния лезет; лицом к городу и луне; высота посадки; куда качает
export function createChimney({ g, core, suit, root }) {
  const P = g.player, C = { on: false, x: 0, fall: 0, roof: false, climb: 0 }, R = g.rng, soot = document.createElement('div'); soot.className = 'soot'; root.append(soot); const arc = document.createElement('div'); arc.className = 'rock'; arc.innerHTML = '<svg viewBox="-110 -20 220 44"><path d="M-96 17A190 190 0 0 1 96 17"/><path class="go" d="M-96 17A190 190 0 0 1 96 17"/><circle r="6"/></svg>'; g.hud.root.append(arc); const dot = arc.querySelector('circle'), trail = arc.querySelector('.go'); let pumps = 0, sink = 0, sootK = 0, side = 0, last = 0, from = null;
  // пока застрял, стик качает, а не ведёт: иначе кит решит, что ты встал с места
  let raw = P.move; const still = [0, 0]; Object.defineProperty(P, 'move', { configurable: true, get: () => (C.on || C.climb ? still : raw), set: (v) => { raw = v; } });
  const moon = g.world.light({ at: [MOUTH[0] + 0.5, MOUTH[1] + 1.7, MOUTH[2] + 0.5], color: '#a9c2ff', power: 0, range: 4 });      // в жерле пробы света тёмные: луну для рук и живота добавляем сами
  const hud = g.hud.root.classList, snow = (n, power = 1) => { const a = R() * 6.28; g.fx.burst([HOLE[0] + Math.sin(a) * 0.55, HOLE[1] + 0.12, HOLE[2] + Math.cos(a) * 0.55], 'dust', { n, color: '#eef4ff', power }); };

  /** Живот лежит на снегу края: сугроб его не режет. */
  const over = (on) => g.hands.belly.root.traverse((m) => { if (m.isMesh) { m.material.polygonOffset = on; m.material.polygonOffsetFactor = 0; m.material.polygonOffsetUnits = on ? -60000 : 0; } });
  C.start = () => { C.on = true; C.fall = 0; C.climb = 0; C.roof = false; P.sit({ at: [MOUTH[0], SIT, MOUTH[2]], eye: 1.35, exit: null }); P.yaw = YAW * DEG; P.pitch = -0.3; suit.squash(0.9); over(true); moon.power = 2.2; hud.add('intro'); pumps = 0; sink = 0; };
  C.stop = () => { C.climb = 0; C.roof = false; if (!C.on) return; C.on = false; C.fall = 0; moon.power = 0; over(false); P.sit(null); g.view.roll = 0; suit.squash(null); hud.remove('intro'); };
  g.on('game.start', (e) => { if (e.id === 'chimney') C.start(); });
  /** Подошёл вплотную — дальше тело само: закинул живот на край и осел в жерло. */
  C.enter = () => { if (C.climb || C.on) return; C.climb = g.now; C.roof = false; from = [...P.pos]; C.slid = false; P.sit({ at: from, eye: 1.6, exit: null }); hud.add('intro'); g.audio.sfx('strain'); suit.kick(0.6); };
  function climb(now) {
    const t = now - C.climb, a = smooth(clamp(t / 0.85)), b = clamp((t - 0.85) / 0.45), turn = (to, k) => { P.yaw += Math.atan2(Math.sin(to - P.yaw), Math.cos(to - P.yaw)) * k; };
    if (P.seat) P.seat.at = [lerp(from[0], MOUTH[0], a), lerp(from[1], MOUTH[1] + 0.05, a) + Math.sin(a * Math.PI) * 0.3 - b * b * (MOUTH[1] + 0.05 - SIT), lerp(from[2], MOUTH[2], a)];
    P.pitch = lerp(P.pitch, t < 0.85 ? -0.7 : -0.3, 0.09); turn(t < 0.6 ? Math.atan2(from[0] - MOUTH[0], from[2] - MOUTH[2]) : YAW * DEG, t < 0.6 ? 0.12 : 0.09);
    if (t > 0.85 && !C.slid) { C.slid = true; g.audio.sfx('scrape', { vol: 1.1 }); snow(16, 1.4); }
    if (t > 1.3) { g.audio.sfx('pop', { pitch: 0.4, vol: 1.2 }); g.audio.sfx('boing', { pitch: 0.6 }); g.fx.shake(0.5); g.fx.buzz([30, 20, 40]); snow(20, 1.6); suit.kick(1); core.fx('start:chimney'); }
  }
  g.onStep((dt, now) => {
    if (C.climb) climb(now); else if (C.on && !C.fall) core.input('stick', clamp(raw[0], -1, 1));
    else if (C.roof && g.place?.name === 'roof' && !g.travelling) { if (Math.hypot(P.pos[0] - MOUTH[0], P.pos[2] - MOUTH[2]) < NEAR) C.enter(); else if (P.pos[1] < 6.2) P.teleport(g.places.roof.spots.start.at, 90); }      // свалился с крыши — снова у саней
  });
  /** Вылет: провалился в жерло, темнота, удар, искры, сажа. */
  C.pop = (to) => {
    C.fall = g.now; suit.poke(0, 0.7, 0.1, 1.6); g.audio.sfx('pop', { pitch: 0.55, vol: 1.4 }); g.audio.sfx('whoosh', { vol: 1.3 }); g.fx.shake(0.4); snow(26, 2);
    const boom = () => { C.stop(); C.land(to); }; g.after(0.32, () => { if (g.place?.name !== 'house') g.travel({ place: 'house', to, yaw: -90, out: 0.16, hold: 0.4, into: 0.6, mid: boom }); else boom(); });
  };
  /** Приземлиться в камин: сажа на глазах, грохот, чих. Сюда же попадают, когда взрослый запихнул Санту обратно в трубу. */
  C.land = (to) => { g.emit('landed'); P.teleport(to, -90); P.pitch = 0.02; sootK = 1; g.fx.flash('#0a0605', 1, 0.7); g.audio.sfx('crash'); g.fx.shake(1); g.fx.buzz([40, 30, 60]); suit.kick(1); for (const [p, n] of [[[0.7, 0.25, 8], 26], [[1.3, 0.1, 7.6], 14], [[1.2, 0.1, 8.5], 14]]) g.fx.burst(p, 'poof', { n, color: '#3a302b' }); g.fx.burst([0.6, 0.3, 8], 'spark', { n: 22 }); g.after(0.9, () => { g.audio.sfx('sneeze'); g.after(0.42, () => { P.pitch -= 0.12; g.fx.shake(0.3); suit.kick(0.8); g.fx.burst(g.W.eye().map((v, i) => v + g.W.dir()[i] * 0.5), 'dust', { n: 10, color: '#2a221e' }); }); }); };
  C.frame = (dt, now) => {
    sootK = Math.max(0, sootK - dt / 14); soot.style.opacity = smooth(sootK).toFixed(3); arc.classList.toggle('on', C.on && !C.fall); if (!C.on) return;
    const G = core.state.game?.g, k = G ? clamp(G.x / G.out, -1, 1) : 0, s = P.seat; C.x = lerp(C.x, k, ease(dt, 0.04));
    { const a = C.x * 0.53, w = G?.side ? -G.side : 1; dot.setAttribute('cx', (Math.sin(a) * 190).toFixed(1)); dot.setAttribute('cy', (181 - Math.cos(a) * 190).toFixed(1)); trail.setAttribute('d', `M${(Math.sin(a) * 190).toFixed(1)} ${(181 - Math.cos(a) * 190).toFixed(1)}A190 190 0 0 ${w > 0 ? 1 : 0} ${w * 96} 17`); }      // точка — где ты сейчас, яркая часть дуги — куда жать
    if (C.fall) { const t = now - C.fall; if (s) s.at = [MOUTH[0], SIT - 9 * t * t, MOUTH[2]]; g.view.roll = C.x * 0.3 * (1 - t); P.pitch = lerp(P.pitch, -0.3, ease(dt, 0.2)); return; }
    if (s) s.at = [MOUTH[0] + SIDE[0] * C.x * 0.15, SIT - sink - Math.abs(C.x) * 0.07 + Math.sin(now * 31) * 0.003 * Math.abs(k), MOUTH[2] + SIDE[1] * C.x * 0.15]; g.view.roll = -C.x * 13 * DEG;
    sink = lerp(sink, (G?.n ?? 0) * 0.036, ease(dt, 0.07)); if (G && G.n > pumps) { pumps = G.n; const v = G.n / G.need, k = G.side * v, rim = [HOLE[0] + SIDE[0] * k * 0.6 - 0.12, HOLE[1] + 0.16, HOLE[2] + SIDE[1] * k * 0.6 + 0.35]; g.fx.shake(0.12 + v * 0.25); g.fx.burst(rim, 'dust', { n: 5 + Math.round(v * 12), color: '#eef4ff', power: 0.8 + v }); g.audio.sfx('scrape', { vol: 0.5 + v * 0.7, pitch: 0.9 + R() * 0.25 }); g.audio.sfx('boing', { vol: 0.25 + v * 0.3, pitch: 0.6 + v * 0.3 }); snow(4 + Math.round(v * 9)); g.fx.buzz(12); suit.kick(0.3 + v * 0.6); }
    if (now > last + 7) { last = now; g.audio.sfx('strain', { vol: 0.7, pitch: 0.95 + R() * 0.1 }); }
  };
  return C;
}
