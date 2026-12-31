/* kit/input.js — пальцы, мышь, клавиатура. Джойстик появляется под большим пальцем слева внизу, камера — свайп в любом другом месте,
   тап по предмету берёт его. Поворот идёт прямо из события, без сглаживания и инерции. */
import { DEG, clamp } from './math.js';
import { ICONS } from './hud.js';

export const TOUCH = {
  SLOP: 10,             // px: дальше — уже не тап
  TAP_MS: 380,          // мс: дольше — уже не тап; берём меньшее из времени касания и времени обработки: просевший кадр тап не съедает
  STICK: 46,            // px: полный ход джойстика
  DEAD: 0.12,           // мёртвая зона
  LOOK: 0.0056,         // рад на px свайпа
  LOOK_Y: 0.85,         // вертикаль чуть спокойнее
  MOUSE: 0.0023,        // рад на px мыши в захвате
  PITCH: 82,            // градусов вверх и вниз
  ZONE: [0.42, 0.78],      // доля ширины слева и высоты снизу, где рождается джойстик
};
const KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const KEYFOR = { turn: ['KeyT'], grab: ['KeyE'], throw: ['KeyF'], hit: ['KeyQ'], jump: ['Space'], use: ['KeyR'] };
const WORD = { turn: 'Turn', grab: 'Grab', throw: 'Throw', hit: 'Hit', jump: 'Jump', use: 'Use', drop: 'Put', wear: 'Wear', sack: 'Sack' };

export function createInput({ root, canvas, screen, hud, W, view, act, onFirst, sens = 1, labels = true, t }) {
  const P = W.player, ptr = new Map(), held = new Set(), btns = new Map(), I = { btns, sens, enabled: true }; let stick = null;
  const base = hud.el('stick'), pad = hud.el('btns'); hud.root.append(base, pad);
  const loc = screen.at;
  const turn = (dx, dy, k) => { if (!P.enabled && !I.lookAlways) return; const zoom = view.fov ? view.fov / 70 : 1; P.yaw -= dx * k * I.sens * zoom; P.pitch = clamp(P.pitch - dy * k * TOUCH.LOOK_Y * I.sens * zoom, -TOUCH.PITCH * DEG, TOUCH.PITCH * DEG); };
  const first = (() => { let done = false; return () => { onFirst(!done); done = true; }; })();
  function setStick(x, y) { const l = Math.hypot(x, y), k = l > TOUCH.STICK ? TOUCH.STICK / l : 1; base.style.setProperty('--x', x * k + 'px'); base.style.setProperty('--y', y * k + 'px'); const m = clamp((l * k / TOUCH.STICK - TOUCH.DEAD) / (1 - TOUCH.DEAD)); P.move = l > 1 ? [x / l * m, -y / l * m] : [0, 0]; }
  const rest = () => { stick = null; base.classList.remove('on'); P.move = [0, 0]; };

  canvas.addEventListener('pointerdown', (e) => {
    first(); if (e.pointerType === 'mouse' && document.pointerLockElement === canvas) { if (e.button === 0) press('grab', true, 'mouse'); if (e.button === 2) press('throw', true, 'mouse'); return; }
    try { canvas.setPointerCapture(e.pointerId); } catch { /* старый браузер */ }
    const [x, y] = loc(e), z = TOUCH.ZONE, mine = !stick && e.pointerType !== 'mouse' && x < view.size[0] * z[0] && y > view.size[1] * (1 - z[1]);
    const p = { id: e.pointerId, x, y, x0: x, y0: y, at: performance.now(), stamp: e.timeStamp, far: false, stick: mine, mouse: e.pointerType === 'mouse' }; ptr.set(e.pointerId, p);
    if (!stick && I.enabled) { const o = act.hold(x, y); if (o) { p.hold = o; p.stick = false; act.holdStart(o); return; } }
    if (mine) { stick = p; base.style.left = x + 'px'; base.style.top = y + 'px'; base.classList.add('on'); setStick(0, 0); }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (document.pointerLockElement === canvas) { turn(e.movementX, e.movementY, TOUCH.MOUSE); return; }
    const p = ptr.get(e.pointerId); if (!p || p.hold) return;
    { const [x, y] = loc(e); if (!p.far && Math.hypot(x - p.x0, y - p.y0) > TOUCH.SLOP) p.far = true; if (p.stick) setStick(x - p.x0, y - p.y0); else turn(x - p.x, y - p.y, TOUCH.LOOK); p.x = x; p.y = y; }
  });
  const up = (e, ok) => {
    if (document.pointerLockElement === canvas && !ptr.has(e.pointerId)) { press('grab', false, 'mouse'); press('throw', false, 'mouse'); return; }
    const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(e.pointerId); if (p.hold) { act.holdEnd(); return; } if (p.stick) rest();
    if (ok && !p.far && Math.min(e.timeStamp - p.stamp, performance.now() - p.at) < TOUCH.TAP_MS && I.enabled) { act.tap(p.x, p.y); if (p.mouse && I.lock !== false) try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* захват запрещён */ } }
  };
  canvas.addEventListener('pointerup', (e) => up(e, true)); canvas.addEventListener('pointercancel', (e) => up(e, false)); canvas.addEventListener('lostpointercapture', (e) => up(e, false));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault()); for (const n of ['touchmove', 'gesturestart', 'dblclick']) root.addEventListener(n, (e) => { if (!e.target.closest?.('.over')) e.preventDefault(); }, { passive: false });
  // только мир и кнопки управления: на остальном (меню, задания, кнопки игры) отмена touchstart съела бы click
  root.addEventListener('touchstart', (e) => { if (e.target === canvas || e.target.closest?.('.btns')) e.preventDefault(); }, { passive: false });

  // ---------- кнопки ----------
  function press(id, down, src = 'touch') {
    const b = btns.get(id), key = id + src; if (down) { if (!I.enabled || held.has(key)) return; held.add(key); } else if (!held.delete(key)) return;
    if (b) { b.e.classList.toggle('down', down); if (down) b.at = performance.now(); } if (down && b?.cool && W.t < b.coolTo) { hud.bump(b.e); return; }
    if (down && b?.cooldown) { b.cool = true; b.coolTo = W.t + b.cooldown; b.coolFrom = W.t; } act.button(id, down, b ? (performance.now() - (b.at ?? 0)) / 1000 : 0);
  }
  I.press = press;
  /** Отпустить всё: pointercancel, потеря фокуса, пауза, открытая карточка. */
  I.releaseAll = () => { for (const k of [...held]) { const m = /^(.*)(touch|key|mouse|code)$/.exec(k); press(m[1], false, m[2]); } for (const p of ptr.values()) { if (p.stick) rest(); if (p.hold) act.holdEnd(); } ptr.clear(); keys.clear(); P.move = [0, 0]; };
  let area = null;
  /** Где лежат кнопки: левый и верхний край в долях полуэкрана (−1…1, y вверх). Рукам — чтобы предмет не прятался под кнопками. null — кнопок нет. */
  I.area = () => { if (area) return area.none ? null : area; let l = Infinity, u = Infinity; for (const b of btns.values()) { const q = screen.rect(b.e); if (!q.width) continue; l = Math.min(l, q.x); u = Math.min(u, q.y); } area = l === Infinity ? { none: true } : { x: l / screen.W * 2 - 1, y: 1 - u / screen.H * 2 }; return I.area(); };
  I.moved = () => { area = null; };
  /** Раскладка до 4 кнопок: первая — главная и самая большая, остальные дугой вокруг. Элемент — имя или { id, icon, label, key, cooldown }. */
  I.layout = (list) => {
    pad.innerHTML = ''; btns.clear(); area = null; list.slice(0, 4).forEach((x, i) => {
      const o = typeof x === 'string' ? { id: x } : { ...x }, e = hud.el('btn' + (i ? '' : ' main'), '', 'button'), big = 86, w = i ? 62 : big, a = [0, 180, 135, 90][i] * DEG, R = i === 2 ? 98 : 92, cx = -big / 2 - 6 + (i ? Math.cos(a) * R : 0), cy = -big / 2 - 8 - (i ? Math.sin(a) * R : 0);
      e.style.setProperty('--w', w + 'px'); e.style.left = cx - w / 2 + 'px'; e.style.top = cy - w / 2 + 'px'; Object.assign(o, { e, coolTo: 0, icon0: o.icon ?? o.id, codes: o.key ? [o.key.length === 1 ? 'Key' + o.key.toUpperCase() : o.key] : KEYFOR[o.id] ?? [] }); btns.set(o.id, o); I.face(o.id, {}); pad.append(e); e.setAttribute('aria-label', o.label ?? o.id);
      e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); first(); try { e.setPointerCapture(ev.pointerId); } catch { /* нет захвата */ } press(o.id, true); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(n, () => press(o.id, false));
    });
  };
  /** Поменять вид кнопки: { icon, label, dim, hidden, cooldown }. */
  I.face = (id, o) => { const b = btns.get(id); if (!b) return; if (o.cooldown !== undefined) b.cooldown = o.cooldown; const ic = o.icon ?? b.shown ?? b.icon0, lb = o.label ?? (o.icon ? WORD[o.icon] : b.word) ?? b.label ?? WORD[b.id] ?? ''; if (ic !== b.shown || lb !== b.word) { b.shown = ic; b.word = lb; b.e.innerHTML = hud.icon(ic) + (labels ? `<small>${t(lb)}</small>` : '') + '<div class="cd"></div>'; } if (o.dim !== undefined) b.e.classList.toggle('dim', !!o.dim); if (o.hidden !== undefined) area = null, b.e.style.display = o.hidden ? 'none' : ''; };
  // ---------- клавиатура ----------
  const keys = new Set(), walk = () => { let x = 0, y = 0; for (const k of keys) { x += KEYS[k][0]; y += KEYS[k][1]; } P.move = [clamp(x, -1, 1), clamp(y, -1, 1)]; }, idOf = (code) => { for (const b of btns.values()) if (b.codes.includes(code)) return b.id; return code.startsWith('Digit') ? [...btns.keys()][+code.slice(5) - 1] : null; };
  addEventListener('keydown', (e) => { if (e.repeat || e.metaKey || e.ctrlKey) return; first(); if (e.code === 'Escape') { act.menu(); return; } if (e.code === 'KeyM') { act.mute(); return; } if (hud.opened) return; if (KEYS[e.code]) { keys.add(e.code); if (!stick) walk(); e.preventDefault(); return; } const id = idOf(e.code); if (id) { press(id, true, 'key'); e.preventDefault(); } });
  addEventListener('keyup', (e) => { if (keys.delete(e.code)) { if (!stick) walk(); return; } const id = idOf(e.code); if (id) press(id, false, 'key'); });
  addEventListener('blur', () => I.releaseAll());
  I.frame = () => { for (const b of btns.values()) if (b.cool) { const k = clamp((b.coolTo - W.t) / (b.coolTo - b.coolFrom)); b.e.style.setProperty('--cd', k * 100 + '%'); if (k <= 0) b.cool = false; } };
  return I;
}
export { ICONS };
