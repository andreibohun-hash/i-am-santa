/* kit/nav.js — дорога для персонажей: A* по сетке, клетки проверяются по мере надобности и запоминаются.
   Видит только неподвижный мир. Предметы персонаж расталкивает, двери проходит насквозь (открывать их — дело игры). */
const CELL = 0.3, MAX = 7000;
export function createNav({ R, RAPIER, group }) {
  const cache = new Map(), Q = { x: 0, y: 0, z: 0, w: 1 }, down = { x: 0, y: -1, z: 0 }, shapes = new Map();
  const floor = (p, up = 0.7) => { const h = R.castRay(new RAPIER.Ray({ x: p[0], y: p[1] + up, z: p[2] }, down), up + 1.6, true, undefined, group); return h ? p[1] + up - h.timeOfImpact : null; };
  const shapeOf = (r) => { if (!shapes.has(r)) shapes.set(r, new RAPIER.Capsule(0.35, r + 0.04)); return shapes.get(r); };
  function cell(ix, iz, y, r) {      // высота пола в клетке или null, если там не встать
    const key = `${ix},${iz},${Math.round(y / 0.6)},${r}`; let v = cache.get(key);
    if (v === undefined) {
      const f = floor([ix * CELL, y, iz * CELL]);
      v = f === null || R.intersectionWithShape({ x: ix * CELL, y: f + 0.35 + r + 0.3, z: iz * CELL }, Q, shapeOf(r), undefined, group) ? null : f;
      cache.set(key, v);
    }
    return v;
  }
  const at = (p) => [Math.round(p[0] / CELL), Math.round(p[2] / CELL)];
  function clear(a, b, r) {      // пройти по прямой
    const d = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.ceil(d / (CELL * 0.6)); let y = a[1];
    for (let i = 0; i <= n; i++) { const k = n ? i / n : 0, f = cell(Math.round((a[0] + (b[0] - a[0]) * k) / CELL), Math.round((a[2] + (b[2] - a[2]) * k) / CELL), y, r); if (f === null || Math.abs(f - y) > 0.4) return false; y = f; }
    return true;
  }
  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  /** Ломаная от a до b. Дороги нет — ведёт в ближайшее доступное место. */
  function path(a, b, r) {
    if (clear(a, b, r)) return [[...b]];
    const [sx, sz] = at(a), [gx, gz] = at(b), H = (x, z) => { const u = Math.abs(x - gx), v = Math.abs(z - gz); return Math.max(u, v) + 0.414 * Math.min(u, v); };
    const start = { x: sx, z: sz, y: a[1], g: 0, f: H(sx, sz), up: null }, open = [start], best = new Map([[sx + ',' + sz, start]]); let near = start, n = 0, end = null;
    while (open.length && n++ < MAX) {
      let i = 0; for (let k = 1; k < open.length; k++) if (open[k].f < open[i].f) i = k;
      const c = open[i]; open[i] = open[open.length - 1]; open.pop(); if (c.done) continue; c.done = true;
      if (H(c.x, c.z) < H(near.x, near.z)) near = c;
      if (c.x === gx && c.z === gz) { end = c; break; }
      for (const [dx, dz, w] of DIRS) {
        const x = c.x + dx, z = c.z + dz, y = cell(x, z, c.y, r); if (y === null || Math.abs(y - c.y) > 0.4) continue;
        if (dx && dz && (cell(c.x + dx, c.z, c.y, r) === null || cell(c.x, c.z + dz, c.y, r) === null)) continue;
        const key = x + ',' + z, g = c.g + w, o = best.get(key); if (o && o.g <= g) continue;
        const e = { x, z, y, g, f: g + H(x, z) * 1.02, up: c }; best.set(key, e); open.push(e);
      }
    }
    const line = []; for (let c = end ?? near; c; c = c.up) line.unshift([c.x * CELL, c.y, c.z * CELL]);
    if (end) line.push([...b]); line[0] = [...a];
    const out = []; let i = 0;      // спрямить: шагаем к самой дальней видимой точке
    while (i < line.length - 1) { let j = line.length - 1; while (j > i + 1 && !clear(line[i], line[j], r)) j--; out.push(line[j]); i = j; }
    return out.length ? out : [[...b]];
  }
  return { path, clear, floor, forget: () => cache.clear() };
}
