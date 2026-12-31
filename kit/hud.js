/* kit/hud.js — экран: задания, валюта, уровень, шкалы, маркеры, облачка, карточки, кнопки. Цвета и шрифт — theme.hud. */
import { clamp } from './math.js';

const S = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const PALM = '<path d="M7 11.5V6.2a1.5 1.5 0 0 1 3 0V10M10 10V4.4a1.5 1.5 0 0 1 3 0V10M13 10V5.2a1.5 1.5 0 0 1 3 0v5.3M16 10.8V7.6a1.5 1.5 0 0 1 3 0v6.6c0 3.9-2.4 6.6-6.2 6.6-3 0-4.6-1.3-5.9-3.8L4.6 13a1.5 1.5 0 0 1 2.6-1.4l1.3 2"/>';
export const ICONS = {
  turn: S('<path d="M19 14a7 7 0 1 0-2.200 5M19.500 8.500V14H14"/>'),
  grab: S(PALM), sack: S('<path d="M8.5 8C5 11 3.500 14 3.700 17c.2 2.700 2.800 3.500 8.300 3.500s8.100-.8 8.300-3.500c.2-3-1.300-6-4.800-9Z"/><path d="M7.500 8h9M9 8 7.800 3.800l2.700 1.100L12 3.500l1.500 1.400 2.700-1.100L15 8"/>'), drop: S('<path d="M12 3v11M7.5 10 12 14.5 16.5 10M4 20h16"/>'), throw: S('<circle cx="17.2" cy="6.8" r="3.4" fill="currentColor"/><path d="M3.5 19.5C5 13.5 8 10 12 8.6M3.5 13.5c.8-2.6 2-4.4 3.8-5.8"/>'),
  hit: S('<rect x="8.2" y="8.6" width="11" height="9.6" rx="3.4" fill="currentColor" stroke="none"/><path d="M4.6 7 2.6 5.4M5.4 11.6H2.4M9 5.2 8.2 2.6M14 5V2.4M19 6.4l1.6-2"/><path d="M11.6 9v3.4M14.6 9v3.4" stroke="var(--ink)" stroke-width="1.5"/>'),
  jump: S('<path d="M5.5 11.5 12 5l6.5 6.5M5.5 18.5 12 12l6.5 6.5"/>'), use: S('<path d="M10 11V4.6a1.6 1.6 0 0 1 3.2 0V11M13.2 10.4a1.5 1.5 0 0 1 3 0v1M16.2 11a1.5 1.5 0 0 1 3 0v3.4c0 3.8-2.3 6.4-5.8 6.4-2.8 0-4.4-1.2-5.6-3.5l-2.2-4a1.5 1.5 0 0 1 2.6-1.4L10 13.4"/><path d="M7.4 5.8a4.4 4.4 0 0 1 8.4 0" stroke-width="1.8"/>'),
  wear: S('<path d="M3 16.5c5.5 2.6 12.500 2.600 18 0M6.200 16.500C6.200 10 8.400 6 12 6s5.800 4 5.800 10.500M6.400 13.200c3.600 1.200 7.600 1.200 11.200 0"/>'), camera: S('<rect x="3" y="7" width="18" height="12.500" rx="3"/><circle cx="12" cy="13.200" r="3.500"/><path d="M8.500 7 10 4.500h4L15.500 7"/>'), menu: S('<path d="M4.500 7h15M4.500 12h15M4.500 17h15"/>'), roar: S('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500ZM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'), whistle: S('<circle cx="9.500" cy="14" r="5.500"/><path d="M9.500 8.500H21v4h-6.300M12 3.500v2M16 3.500l-1 2"/>'), star: S('<path d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8Z" fill="currentColor"/>'), flash: S('<path d="M13 2.500 5 13.500h6l-1 8 8-11h-6Z" fill="currentColor"/>'),
};
const el = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const icon = (x) => !x ? '' : ICONS[x] ?? (/^<svg/.test(x) ? x : `<span class="em">${esc(x)}</span>`);

export function createHud({ root, screen, W, view, bus, theme, t, onPause }) {
  const hud = el('hud'); root.append(hud); for (const [k, v] of Object.entries(theme.hud ?? {})) root.style.setProperty('--' + k, typeof v === 'number' ? v + 'px' : theme.palette?.[v] ?? v);
  const dot = el('dot'), tasksE = el('tasks'), top = el('top'), row = el('row'), meters = el('meters'), toasts = el('toasts'), hintE = el('hint'), menuB = el('menu-b', ICONS.menu, 'button'), finder = el('finder'); top.append(row); row.append(menuB); hud.append(finder, dot, meters, tasksE, top, toasts, hintE); menuB.setAttribute('aria-label', 'Menu');
  const H = { root: hud, finderEl: finder, menuButton: menuB, icons: ICONS, moneyIcon: theme.money ?? '🪙' };
  const bump = (e) => { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); };

  // ---------- задания ----------
  let T = null, off = null; const cards = new Map();
  const paint = (v, e) => { const many = v.count > 1; e.querySelector('b').textContent = t(v.title); e.querySelector('span').textContent = t(v.desc); e.querySelector('.win').innerHTML = (many ? `<i>${v.n}/${v.count}</i>` : '') + `<div>${v.reward ? '+' + v.reward : '★'}</div>`; const bar = e.querySelector('.bar'); bar.style.display = many || v.deadline < Infinity ? '' : 'none'; bar.firstChild.style.width = (v.n / v.count * 100) + '%'; };
  /** Список заданий createTasks(...) — дальше обновляется сам. Первое видно целиком, остальные — по нажатию. Можно дать и готовый массив. */
  H.tasks = (src) => {
    off?.(); off = null; T = src; cards.clear(); tasksE.innerHTML = ''; if (!src) return;
    const list = () => Array.isArray(src) ? src : src.active(), more = el('more', '', 'button');
    const sync = () => { for (const v of list()) { let e = cards.get(v.id); if (!e) { e = el('task fresh', '<div class="in"><b></b><span></span></div><div class="win"></div><div class="bar"><u></u></div>'); cards.set(v.id, e); tasksE.append(e); } paint(v, e); } const n = list().length; more.textContent = tasksE.classList.contains('open') ? '▴' : n > 1 ? `+${n - 1} ▾` : ''; more.style.display = n > 1 ? '' : 'none'; tasksE.append(more); };
    if (!Array.isArray(src)) { const f = [bus.on('task.start', sync), bus.on('task.retry', sync), bus.on('task.progress', (e) => { sync(); const c = cards.get(e.id); if (c) bump(c); }), bus.on('task.done', (e) => { const c = cards.get(e.id); if (c) { cards.delete(e.id); c.classList.add('done'); c.querySelector('.win').textContent = '✓'; tasksE.prepend(c); setTimeout(() => c.remove(), 900); } sync(); })]; off = () => f.forEach((x) => x()); }
    H.syncTasks = sync; sync();
  };
  tasksE.addEventListener('click', () => { tasksE.classList.toggle('open'); H.syncTasks?.(); });

  // ---------- валюта, уровень, шкалы ----------
  let purse = null, shown = 0, goal = 0, lvl = null; const M = new Map();
  H.money = (n, ic) => { if (!purse) { purse = el('chip', `<span class="ic"></span><span class="n"></span>`); row.prepend(purse); shown = n; } purse.firstChild.innerHTML = icon(ic ?? H.moneyIcon); if (n !== goal) bump(purse); goal = n; if (n < shown) shown = n; purse.lastChild.textContent = Math.round(shown); };
  /** Уровень: объект createLevel, { level, ratio } или число. */
  H.level = (l) => { if (l === null) { lvl?.remove(); lvl = null; return; } if (!lvl) { lvl = el('level', '<span></span><div class="line"><u></u></div>'); top.append(lvl); } const o = typeof l === 'number' ? { level: l, ratio: 0 } : l; lvl.firstChild.textContent = `${t(theme.levelWord ?? 'Lv')} ${o.level}`; lvl.querySelector('u').style.width = clamp(o.ratio) * 100 + '%'; };
  /** Шкала: value 0–1, step — подпись ступени, color, icon. null вместо записи — убрать. */
  H.meter = (id, o) => { let e = M.get(id); if (o === null) { e?.remove(); M.delete(id); return; } if (!e) { e = el('meter', '<span></span><div class="line"><u></u></div><em></em>'); meters.append(e); M.set(id, e); } const v = clamp(o.value ?? 0), was = e.dataset.step; e.children[0].innerHTML = icon(o.icon) + esc(t(o.label ?? '')); const u = e.querySelector('u'); u.style.width = v * 100 + '%'; u.style.background = o.color ? theme.palette?.[o.color] ?? o.color : ''; e.children[2].textContent = t(o.step ?? ''); e.dataset.step = o.step ?? ''; if (was !== undefined && was !== e.dataset.step) bump(e); };

  // ---------- метки в мире ----------
  const marks = new Map(), bubbles = new Map();
  /** Маркер с расстоянием: pos — [x,y,z], id предмета, зоны, персонажа или функция → точка; null — убрать. id — чтобы держать несколько. */
  H.marker = (pos, label = '', { id = 'main', lift = 0.35 } = {}) => { let m = marks.get(id); if (!pos) { m?.e.remove(); marks.delete(id); return; } if (!m) { m = { e: el('mark', '<i></i><b></b>') }; hud.append(m.e); marks.set(id, m); } Object.assign(m, { pos, label, lift }); };
  H.bubble = (c, what, sec) => { let b = bubbles.get(c); if (what === null || what === undefined) { b?.e.remove(); bubbles.delete(c); return; } if (!b) { b = { e: el('bubble') }; hud.append(b.e); bubbles.set(c, b); } b.e.innerHTML = Array.isArray(what) ? `<div class="ics">${what.map((x) => x === 'noise' ? '<div class="noise"></div>' : `<span>${/^</.test(x) ? x : esc(x)}</span>`).join('')}</div>` : esc(t(what)); b.until = W.t + sec; b.w = 0; };
  const pings = new Map();
  /** Указатель на источник: в кадре — волны на месте, за кадром — стрелка и волны у того края, куда повернуть. pos — как у marker; sec — сколько (Infinity — пока не уберут),
      icon — значок, color, id — чтобы держать несколько. ping(null, { id }) — убрать. */
  H.ping = (pos, { id = 'main', sec = 1.4, icon: ic = '', color = null } = {}) => { let m = pings.get(id); if (!pos) { m?.e.remove(); pings.delete(id); return; } if (!m) { m = { e: el('ping', '<i></i><i></i><i></i><div class="arr"></div><b></b>') }; hud.append(m.e); pings.set(id, m); } m.pos = pos; m.until = performance.now() + sec * 1000; m.e.lastChild.innerHTML = icon(ic); m.e.style.setProperty('--c', color ? theme.palette?.[color] ?? color : 'var(--accent)'); };
  const put = (e, x, y) => { e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`; };
  // точка мира → место на экране с прижатием к краям; за спиной — к ближнему боку
  function pin(p, w, h, pad) { const [X, Y] = view.size, s = view.toScreen(p); let { x, y } = s, side = false; if (!s.front) { x = X - x; y = Y * 0.45; x = x < X / 2 ? 0 : X; side = true; } const a = clamp(x, w / 2 + pad, X - w / 2 - pad), b = clamp(y, h + pad + 56, Y * 0.72); if (Math.abs(a - x) > 2 || Math.abs(b - y) > 2) side = true; return { x: a, y: b, side }; }

  // ---------- сообщения и карточки ----------
  H.toast = (text, { sec = 1.8, icon: ic, big = false } = {}) => { const e = el('toast' + (big ? ' big' : ''), (ic ? `${esc(ic)} ` : '') + esc(t(text))); e.style.setProperty('--sec', sec + 's'); toasts.append(e); while (toasts.children.length > 3) toasts.firstChild.remove(); setTimeout(() => e.remove(), sec * 1000); };
  H.hint = (text) => { hintE.textContent = text ? t(text) : ''; };
  let over = null;
  /** Ползунок в карточке: { label, slider: { min, max, step, value, mark, on(v) } }. Своими касаниями: кадр бывает повёрнут, а ползунок браузера этого не любит. */
  const slider = ({ label, slider: o }) => {
    const e = el('slide', '<b></b><em></em><div class="line"><u></u><i></i></div>'), line = e.querySelector('.line'), n = o.step ? Math.max(0, Math.ceil(-Math.log10(o.step))) : 2; let v = o.value, id = null; e.querySelector('b').textContent = t(label);
    const paint = () => { e.style.setProperty('--v', (v - o.min) / (o.max - o.min)); e.querySelector('em').textContent = '×' + v.toFixed(Math.min(n, 2)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, ''); }, put = (x) => { const r = screen.rect(line); let q = o.min + clamp((x - r.x) / r.width) * (o.max - o.min); if (o.mark !== undefined && Math.abs(q - o.mark) < (o.max - o.min) * 0.03) q = o.mark; else if (o.step) q = Math.round(q / o.step) * o.step; q = clamp(+q.toFixed(4), o.min, o.max); if (q !== v) { v = q; paint(); o.on?.(v); } };
    e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); id = ev.pointerId; try { e.setPointerCapture(id); } catch { /* нет захвата */ } put(screen.at(ev)[0]); }); e.addEventListener('pointermove', (ev) => { if (ev.pointerId === id) put(screen.at(ev)[0]); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(k, () => { id = null; }); paint(); return e;
  };
  /** Карточка поверх игры. buttons: [{ id, label, kind: 'alt' | 'cheat' | 'chip', keep } | { head: 'Подзаголовок' }]; cls — свой класс; возвращает обещание с id нажатой. pause: false — мир не останавливать. */
  H.card = ({ title, text, icon: ic, image, buttons = [{ id: 'ok', label: 'OK' }], pause = true, html, cls = '' } = {}) => new Promise((done) => {
    H.close(); const o = over = el('over'), c = el('card ' + cls); o.append(c); c.innerHTML = (ic ? `<div class="icon">${esc(ic)}</div>` : '') + (title ? `<h2>${esc(t(title))}</h2>` : '') + (text ? `<p>${esc(t(text))}</p>` : '') + (html ?? ''); if (image) { const i = image.nodeName ? image : Object.assign(new Image(), { src: image }); i.classList.add('pic'); c.prepend(i); }
    const box = el('btnsrow'); c.append(box); const end = (id) => { if (over === o) over = null; o.remove(); if (pause) onPause(false); done(id); }; o.end = end;
    for (const b of buttons) { if (b.head) { const h = el('head'); h.textContent = t(b.head); box.append(h); continue; } if (b.slider) { box.append(slider(b)); continue; } const e = el('go ' + (b.kind ?? ''), '', 'button'); e.textContent = t(b.label); e.addEventListener('click', () => { if (b.keep) { const r = b.keep(e); if (typeof r === 'string') e.textContent = t(r); } else end(b.id ?? b.label); }); box.append(e); } root.append(o); if (pause) onPause(true);
  });
  H.close = (id = null) => over?.end(id); Object.defineProperty(H, 'opened', { get: () => !!over });
  H.show = (what, on) => { const e = { tasks: tasksE, dot, top, meters }[what]; if (!e) throw new Error('Нет части экрана ' + what); e.style.display = on ? '' : 'none'; };
  H.dev = null; H.devOn = () => { H.dev = el('dev'); hud.append(H.dev); };

  H.frame = (dt) => {
    dot.classList.toggle('on', !!W.player.aim); if (purse && shown !== goal) { shown += Math.sign(goal - shown) * Math.max(1, Math.abs(goal - shown) * dt * 6); if (Math.abs(goal - shown) < 1) shown = goal; purse.lastChild.textContent = Math.round(shown); }
    for (const [id, m] of marks) { const p = typeof m.pos === 'function' ? m.pos() : Array.isArray(m.pos) ? m.pos : W.spotOf(m.pos); m.e.style.display = p ? '' : 'none'; if (!p) continue; const q = [p[0], p[1] + m.lift, p[2]], s = pin(q, 40, 44, 6), d = Math.hypot(p[0] - W.player.pos[0], p[2] - W.player.pos[2]), txt = `${m.label ? t(m.label) + ' ' : ''}${d.toFixed(1).replace('.', t('.'))}${t('m')}`; if (m.txt !== txt) m.e.lastChild.textContent = m.txt = txt; put(m.e, s.x, s.y + Math.sin(performance.now() / 260) * 3); }
    for (const [id, m] of pings) {
      if (performance.now() > m.until) { m.e.remove(); pings.delete(id); continue; } const p = typeof m.pos === 'function' ? m.pos() : Array.isArray(m.pos) ? m.pos : W.spotOf(m.pos); m.e.style.display = p ? '' : 'none'; if (!p) continue;
      const [X, Y] = view.size, s = view.toScreen(p), v = [p[0] - W.player.pos[0], p[2] - W.player.pos[2]], side = -(v[0] * Math.cos(W.player.yaw) - v[1] * Math.sin(W.player.yaw)) > 0 ? -1 : 1, inside = s.front && s.x > 30 && s.x < X - 30 && s.y > 60 && s.y < Y - 60;
      const x = inside ? s.x : s.front ? clamp(s.x, 30, X - 30) : side < 0 ? 30 : X - 30, y = inside ? s.y : s.front ? clamp(s.y, 130, Y * 0.68) : Y * 0.42, a = inside ? 0 : Math.atan2(s.front ? s.y - Y / 2 : 0, s.front ? s.x - X / 2 : side); m.side = inside ? 0 : side; m.e.classList.toggle('out', !inside); m.e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; m.e.style.setProperty('--a', a + 'rad');
    }
    for (const [c, b] of bubbles) { if (W.t > b.until) { b.e.remove(); bubbles.delete(c); continue; } if (!b.w) { b.w = b.e.offsetWidth; b.h = b.e.offsetHeight; } const h = c.headPos?.() ?? c.pos, s = pin([h[0], h[1] + (c.body ? c.body.height * 0.2 : 0.2), h[2]], b.w, b.h, 8); b.e.classList.toggle('side', s.side); put(b.e, s.x, s.y - 8); }
    if (T && !Array.isArray(T)) for (const v of T.active()) if (v.deadline < Infinity) { const c = cards.get(v.id); if (c) c.querySelector('.win').innerHTML = `<i>${v.n}/${v.count}</i><div>${Math.max(0, Math.ceil(v.deadline - W.t))}s</div>`; }
  };
  H.icon = icon; H.el = el; H.bump = bump;
  return H;
}
