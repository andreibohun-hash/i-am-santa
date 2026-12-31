/* kit/layers.js — слои света места: сила и цвет каждой лампы на ходу. Карта складывает слои в шейдере, сетка проб — на процессоре (не чаще, чем нужно глазу),
   отражения комнаты переснимаются, когда свет устоялся. Что включено, знает место (place.light), здесь — как это выглядит. */
const wave = (t, s) => Math.sin(t * 1.0 + s) * 0.5 + Math.sin(t * 2.3 + s * 2.1) * 0.3 + Math.sin(t * 4.9 + s * 0.7) * 0.2;
const step = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
/** Живой огонь, телевизор, лампа с плохим контактом: множитель к силе. */
export const FLICKER = {
  fire: (t, s) => 0.86 + 0.13 * wave(t * 7, s) + 0.06 * wave(t * 19, s + 3),
  tv: (t, s) => { const c = t * 2.1 + s, i = Math.floor(c + step(Math.floor(c)) * 0.6); return 0.45 + 0.75 * step(i + s) + 0.05 * wave(t * 40, s); },
  bulb: (t, s) => { const i = Math.floor(t * 11 + s), q = step(Math.floor(t * 0.45 + s)); return q > 0.72 && step(i) > 0.45 ? 0.25 : 1; },
  tree: (t, s) => 0.92 + 0.08 * Math.sin(t * 1.3 + s),
};
export function createLayers({ light, reflect }) {
  const L = { now: new Map() }; let P = null, last = new Map(), probesAt = -9, calmAt = 0, shot = new Map(), dirty = null;
  L.use = (place) => { P = Object.keys(place.layers ?? {}).length ? place : null; last = new Map(); shot = new Map(); L.now = new Map(); probesAt = -9; if (P) { L.frame(0, true); for (const [k, v] of L.now) shot.set(k, v); } };
  /** Раз в кадр. force — сразу всё, без снимка отражений: на старте его делает место. */
  L.frame = (now, force) => {
    if (!P) return; let moved = force, big = force, i = 0;
    for (const [k, l] of Object.entries(P.layers)) { const f = l.flicker ? (typeof l.flicker === 'function' ? l.flicker : FLICKER[l.flicker])(now, ++i * 1.7) : 1, v = P.levelOf(l) * f, was = last.get(k); if (was && Math.abs(was.v - v) < 0.002 && was.c === l.color) continue; const base = P.levelOf(l); if (!was || Math.abs(was.base - base) > 0.002 || was.c !== l.color) { calmAt = now; big = true; } last.set(k, { v, base, c: l.color }); L.now.set(k, l.color.map((x) => x * v)); moved = true; }
    if (moved) { for (const m of P.maps) if (m.adds) m.adds.who.forEach((w, j) => { const c = w && L.now.get(w.layer); if (c) m.adds.cols[j].set(c[0] * w.range, c[1] * w.range, c[2] * w.range); }); for (const g of P.glows) { const l = last.get(g.layer); if (l) g.m.color.copy(g.full).multiplyScalar(Math.max(0.015, l.v)); } dirty = true; }
    if (dirty && (force || now - probesAt > (big ? 0.05 : 0.14))) { probesAt = now; dirty = false; light.relight(L.now, P.lit); if (big) light.usual(L.now, P.lit); }
    // свет устоялся — комнаты, где он изменился, переснимут отражения, когда игрок в них
    if (!force && now - calmAt > 0.12 && now - calmAt < 5) { let diff = 0; for (const [k, v] of L.now) { if (P.layers[k].flicker && P.levelOf(P.layers[k]) > 0.02 && shot.get(k)?.some((x) => x > 0.001)) continue; const s = shot.get(k) ?? [0, 0, 0]; diff += Math.abs(v[0] - s[0]) + Math.abs(v[1] - s[1]) + Math.abs(v[2] - s[2]); } calmAt = now - 9; if (diff > 0.1) { for (const [k, v] of L.now) shot.set(k, v); for (const r of P.lit.rooms.values()) r.dirty = true; } }
    if (!force && light.here?.dirty && light.here.pl === P.lit) { light.here.dirty = false; reflect(light.here); }
  };
  return L;
}
