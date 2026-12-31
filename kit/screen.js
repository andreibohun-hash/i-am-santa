/* kit/screen.js — кадр игры: всегда ландшафт. Телефон держат вертикально — кадр повёрнут на 90°: верх телефона становится левым краем.
   Размер логический: высота S.H держится в пределах SCREEN.H, большой экран растягивает весь кадр целиком (S.k), поэтому интерфейс, руки и касания
   считают в одних и тех же px на 844×390 и на 1688×780. Точка экрана → точка кадра — S.at(e), прямоугольник элемента — S.rect(el). */
export const SCREEN = {
  H: [340, 440],              // px: в этих пределах держится логическая высота
  ASPECT: [1.5, 2.4],         // шире и уже — поля по краям (десктоп, планшет)
};
const coarse = () => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } };
/** Чистый расчёт: окно → кадр. Проверяется в test.mjs без браузера. */
export function frameOf(iw, ih, touch) {
  const rot = touch && ih > iw, fw = rot ? ih : iw, fh = rot ? iw : ih, a = Math.min(SCREEN.ASPECT[1], Math.max(SCREEN.ASPECT[0], fw / fh)), w = Math.min(fw, fh * a), h = Math.min(fh, fw / a), H = Math.min(SCREEN.H[1], Math.max(SCREEN.H[0], h)), k = h / H;
  return { rot, k, W: Math.round(w / k), H: Math.round(H), x: (fw - w) / 2, y: (fh - h) / 2, iw, ih };      // x, y — поля в осях кадра
}
/** Касание → точка кадра (px). */
export const toFrame = (f, cx, cy) => { const [u, v] = f.rot ? [cy, f.iw - cx] : [cx, cy]; return [(u - f.x) / f.k, (v - f.y) / f.k]; };
/** Точка кадра → точка окна: для робота, который жмёт настоящими касаниями. */
export const toWindow = (f, x, y) => { const u = x * f.k + f.x, v = y * f.k + f.y; return f.rot ? [f.iw - v, u] : [u, v]; };

export function createScreen(root, { full = true } = {}) {
  const touch = navigator.maxTouchPoints > 0 && coarse() || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent), S = { touch, f: null, get W() { return S.f.W; }, get H() { return S.f.H; }, get k() { return S.f.k; }, get rot() { return S.f.rot; } }; let key = '';
  const safe = () => { try { const s = globalThis.pfSdk?.viewport?.safe; return s ? [s.top, s.right, s.bottom, s.left].map((v) => +v || 0) : null; } catch { return null; } };      // под оболочкой в Android WebView env(safe-area-inset-*) отвечает нулём
  /** Пересчитать кадр; true — размер или поворот сменились. */
  S.fit = () => {
    const iw = innerWidth, ih = innerHeight; if (!(iw > 0 && ih > 0)) return false; const f = frameOf(iw, ih, touch), s = safe(), now = [f.W, f.H, f.rot, f.k, f.x, f.y, s].join(); if (now === key) return false; key = now; S.f = f;
    const q = root.style; q.width = f.W + 'px'; q.height = f.H + 'px'; q.transform = f.rot ? `translate(${f.iw - f.y}px, ${f.x}px) rotate(90deg) scale(${f.k})` : `translate(${f.x}px, ${f.y}px) scale(${f.k})`; root.classList.toggle('rot', f.rot); q.setProperty('--k', f.k);
    if (s) { const [t, r, b, l] = f.rot ? [s[1], s[2], s[3], s[0]] : s; for (const [n, v] of [['--st', t], ['--sr', r], ['--sb', b], ['--sl', l]]) q.setProperty(n, v / f.k + 'px'); }
    return true;
  };
  S.at = (e) => toFrame(S.f, e.clientX, e.clientY);
  S.rect = (e) => { const r = e.getBoundingClientRect(), a = toFrame(S.f, r.left, r.top), b = toFrame(S.f, r.right, r.bottom); return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: Math.abs(a[0] - b[0]), height: Math.abs(a[1] - b[1]) }; };
  S.toWindow = (x, y) => toWindow(S.f, x, y);
  // Android: первый тап — полный экран и замок в ландшафте. Вышел сам — больше не навязываем. На iPhone этого в браузере нет, там работает поворот кадра
  let asked = false; S.full = async () => { if (asked || !full || !touch || document.fullscreenElement || !document.documentElement.requestFullscreen || /iPhone|iPad|iPod/i.test(navigator.userAgent)) return false; asked = true; try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); return true; } catch { return false; } };
  addEventListener('pointerup', () => S.full(), true);      // касание даёт право на полный экран в конце, а не в начале
  S.fit(); return S;
}
