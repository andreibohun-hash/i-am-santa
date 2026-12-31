/* src/goal.js — вещь в руке сама знает, куда ей: леденец в чулок, семейную игрушку на ветку, подарок к тому, кому он обещан.
   Стоишь у цели и смотришь на неё — главная кнопка кладёт точно туда, а не роняет под ноги и не хватает того, что рядом. */
import { GIFTS, TARGETS } from './content.js';
import { HERE } from './build.js';

const TREE = [5.88, 7.02], STOCK = [1, 2, 3, 4, 5].map((n) => 'stocking-' + n);
export function createGoals({ g, core, bridge }) {
  const P = g.player, W = g.W, G = { now: null, full: new Set(), kept: [] }; let spark = 0;
  /** Куда просится вещь: список целей этой сборки. */
  const wants = (h) => { const m = /^gift:(\w+):/.exec(h.id); if (m) return GIFTS[m[1]].spots; if (h.tag === 'candy') return STOCK.filter((s) => !G.full.has(s)); if (h.tag === 'heirloom') return ['under-tree']; return []; };
  /** Точка, где вещь останется: зацеп леденца над краем чулка, ветка у глаз, колени, лежанка. */
  const spot = (id, h) => {
    if (id.startsWith('stocking')) { const s = W.spots.get(id).at; return [s[0] + 0.05, s[1] - 0.13, s[2]]; }
    if (h.tag === 'heirloom') { const a = Math.atan2(P.pos[0] - TREE[0], P.pos[2] - TREE[1]), k = G.kept.filter((x) => x.tree).length, b = a + [0, 0.3, -0.3, 0.55, -0.55][k % 5]; return [TREE[0] + Math.sin(b) * 0.98, 1.05 + (k % 3) * 0.16, TREE[1] + Math.cos(b) * 0.98]; }
    if (id === 'lap-greg') return [3, 0.66, 10.5]; return core.place(id);
  };
  const look = () => {
    const h = P.held; if (!h) return null; const e = W.eye(), d = W.dir(); let best = null, cost = 1;
    for (const id of wants(h)) { if (!TARGETS[id] || !HERE.has(TARGETS[id][0])) continue; if (id === 'under-tree' && h.tag !== 'heirloom') continue; const p = spot(id, h), v = p.map((x, i) => x - e[i]), D = Math.hypot(...v), flat = Math.hypot(v[0], v[2]); if (flat > (h.tag === 'heirloom' ? 1.9 : 1.75)) continue; const c = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / D, off = 1 - c; if (off < 0.13 && off < cost) { cost = off; best = { id, p, h }; } }
    return best;
  };
  G.frame = (now) => { G.now = look(); if (G.now && now > spark) { spark = now + 0.45; g.fx.burst(G.now.p, 'spark', { n: 2 }); } };
  /** Положить: вещь остаётся там, куда её повесили, и больше не падает. */
  G.put = () => {
    const t = look(); if (!t) return null; const { id, p, h } = t, spec = { ...h.spec }, yaw = id.startsWith('stocking') ? 90 : Math.atan2(P.pos[0] - p[0], P.pos[2] - p[2]) * 57.3, name = 'kept-' + h.id; bridge.take(h.id); delete spec.grabYaw;
    g.props.add({ ...spec, id: name, at: p, yaw, rot: undefined, fixed: true, grab: false, use: undefined }); G.kept.push({ id: name, tree: h.tag === 'heirloom' }); if (id.startsWith('stocking')) G.full.add(id);
    g.emit('place', { id: h.id, tag: h.tag, zone: id, by: 'player', pos: p }); g.audio.sfx('jingle', { pos: p, vol: 1.2 }); g.audio.sfx('put', { pos: p }); g.fx.burst(p, 'stars', { n: 7 }); g.fx.buzz?.(12); return 'drop';
  };
  g.on('do.reset', () => { for (const k of G.kept) if (W.prop(k.id)) g.props.remove(W.prop(k.id)); G.kept.length = 0; G.full.clear(); });
  return G;
}
