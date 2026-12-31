/* kit/guide.js — рука-указатель с подсказкой: показывает, где и каким движением. Одна на экран.
     at — id предмета, зоны или персонажа, точка [x, y, z], функция → точка · 'btn:throw' — кнопка · 'screen:0.5,0.4' — доля экрана
     do — tap (по умолчанию) · hold · look (провести, dir: 1 вправо, -1 влево) · walk (джойстик) · none (только подпись)
   Сама разбирается с тем, чего не видно: цель за краем экрана — показывает «проведи туда», далеко — «подойди», и ставит маркер. */
import { clamp } from './math.js';
import { TOUCH } from './input.js';

// кончик пальца — в точке (22, 5) своей сетки 64×80: вокруг него рука и поворачивается
const HAND = `<svg viewBox="0 0 64 80"><path d="M15.500 47V11.500a6.500 6.500 0 0 1 13 0V31a5.400 5.400 0 0 1 10.600 1.200 5.300 5.300 0 0 1 10 2.400 5 5 0 0 1 8.900 3.400V51c0 7-2.300 11-5.500 15H24.500C19 61 13 54 8.600 48.200a4.900 4.900 0 0 1 6.900-1.200z" fill="#fff" stroke="var(--ink)" stroke-width="3.200" stroke-linejoin="round"/><path d="M28.500 31v11M39.100 33v9M49.100 35.500V42" fill="none" stroke="var(--ink)" stroke-width="2.600" stroke-linecap="round"/><rect x="21.500" y="64" width="34" height="13" rx="4.500" fill="var(--accent)" stroke="var(--ink)" stroke-width="3.200"/></svg>`;

export function createGuide({ hud, screen, view, W, input, t }) {
  const e = hud.el('guide', `<div class="lamp"></div><div class="keys"><i>W</i><i>A</i><i>S</i><i>D</i></div><div class="rail"></div><div class="ring"></div><div class="hand">${HAND}</div>`), cap = hud.el('guide-cap'); hud.root.append(e, cap);
  let cur = null, shown = null, x = 0, y = 0, touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0; addEventListener('pointerdown', (ev) => { touch = ev.pointerType !== 'mouse'; }, true);
  const P = W.player, spot = (at) => { if (typeof at === 'function') return at(); if (Array.isArray(at)) return at; const p = W.prop(at); if (p) return W.center(p); const n = W.npc(at); if (n) return [n.pos[0], n.pos[1] + n.height * 0.72, n.pos[2]]; return W.spotOf(at); };
  /** Где рука и что делает — для картинки и для проверок. */
  function plan(s) {
    const [X, Y] = view.size, z = TOUCH.ZONE, walk = { do: 'walk', x: X * z[0] * 0.46, y: Y * (1 - z[1] * 0.42) }, at = s.at;
    if (s.do === 'walk' && !at) return walk; if (s.do === 'none' && !at) return { do: 'none', x: X / 2, y: Y * 0.36 };
    if (!at) return { do: s.do ?? 'look', dir: s.dir ?? 1, x: X / 2, y: Y * 0.42 };
    if (typeof at === 'string' && at.startsWith('btn:')) { const b = input.btns.get(at.slice(4)); if (!b) return null; const r = screen.rect(b.e); return { do: s.do ?? 'tap', x: r.x + r.width / 2, y: r.y + r.height / 2, btn: true, size: r.width }; }
    if (typeof at === 'string' && at.startsWith('screen:')) { const [a, b] = at.slice(7).split(',').map(Number); return { do: s.do ?? 'tap', dir: s.dir, x: a * X, y: b * Y }; }
    const p = spot(at); if (!p) return null; const q = view.toScreen(p), gap = Math.hypot(p[0] - P.pos[0], p[2] - P.pos[2]);
    if (!q.front || q.x < X * 0.06 || q.x > X * 0.94 || q.y < 40 || q.y > Y * 0.96) {
      const v = [p[0] - P.pos[0], p[2] - P.pos[2]], right = v[0] * Math.cos(P.yaw) - v[1] * Math.sin(P.yaw), side = q.front && q.x >= X * 0.06 && q.x <= X * 0.94 ? 0 : right > 0 ? 1 : -1;
      return { do: 'look', dir: side || 1, up: side ? 0 : q.y < 40 ? -1 : 1, x: X / 2, y: Y * 0.42, off: true };
    }
    if (gap > (s.reach ?? P.reach + 2)) return { ...walk, far: p }; if (s.do === 'walk') return { ...walk, far: p };
    const o = W.prop(at); return { do: s.do ?? (o?.use?.hold ? 'hold' : 'tap'), x: q.x, y: q.y };
  }
  const G = {
    plan: () => cur && plan(cur), get on() { return !!shown; },
    /** Показать: { text, at, do, dir, strong }; null — убрать. */
    show(s) { cur = s; },
    frame(dt) {
      const p = cur && !hud.opened ? plan(cur) : null; hud.marker(p?.far ?? null, '', { id: 'tutor' });
      if (!p) { if (shown) { e.classList.remove('on'); cap.classList.remove('on'); shown = null; } return; }
      const key = p.do + (p.dir ?? '') + (p.up ?? ''), fresh = !shown; if (key !== shown) { shown = key; e.className = `guide on do-${p.do}${p.up ? ' vert' : ''}${p.btn ? ' btnish' : ''}`; x = p.x; y = p.y; }
      e.classList.toggle('strong', !!cur.strong); cap.classList.toggle('strong', !!cur.strong); e.classList.toggle('desk', !touch && p.do === 'walk'); const k = fresh ? 1 : 1 - Math.exp(-dt * 22); x += (p.x - x) * k; y += (p.y - y) * k;
      const [X, Y] = view.size, down = p.btn || y > Y * 0.72; e.classList.toggle('flip', down && p.do !== 'walk' && p.do !== 'look'); e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; e.style.setProperty('--dir', p.up || p.dir || 1); e.style.setProperty('--hole', (p.btn ? p.size * 0.62 : p.do === 'tap' || p.do === 'hold' ? 62 : 0) + 'px');
      const txt = cur.text ? t(cur.text) : ''; if (cap.textContent !== txt) { cap.textContent = txt; cap.w = 0; } cap.classList.toggle('on', !!txt); if (!txt) return; if (!cap.w) { cap.w = cap.offsetWidth; cap.h = cap.offsetHeight; }
      const lift = p.do === 'walk' ? 92 : p.do === 'look' ? 58 : p.do === 'none' ? 0 : down ? 116 : 52, cy = clamp(y - lift, 96 + cap.h, Y - 30), cx = clamp(x, cap.w / 2 + 12, X - cap.w / 2 - 12); cap.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px) translate(-50%, -100%)`;
    },
  };
  return G;
}
