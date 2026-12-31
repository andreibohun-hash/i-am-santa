/* src/way.js — «куда теперь»: одна метка на экране. Цель в кадре — булавка над ней; цель за кадром — крупная стрелка у того края, куда повернуть, и метры.
   Сама цель светится, место, куда нести, обведено кольцом. Что показывать, решает steps.js. */
import { clamp } from '../kit/math.js';

export function createWay({ g }) {
  const { THREE, view, player: P } = g, ru = g.lang === 'ru', L = { to: null, ring: null, glow: [] };
  const e = Object.assign(document.createElement('div'), { className: 'way', innerHTML: '<i><svg viewBox="0 0 40 40"><path d="M9 6 31 20 9 34l5-14Z"/></svg></i><b></b>' }); g.hud.root.append(e); const b = e.lastChild; let txt = '', on = false, x = 0, y = 0;
  { const m0 = g.hud.marker; g.hud.marker = (pos, label, o = {}) => (o.id === 'tutor' ? undefined : m0(pos, label, o)); }      // метку учебной руки заменяет эта: две на одной цели путают

  // ---------- свечение вещи: точки одним вызовом; кольцо места — вторым ----------
  const N = 10, c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), q = c.getContext('2d'); { const r = q.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,240,200,.9)'); r.addColorStop(0.18, 'rgba(255,205,110,.5)'); r.addColorStop(0.5, 'rgba(255,170,60,.14)'); r.addColorStop(1, 'rgba(255,150,40,0)'); q.fillStyle = r; q.fillRect(0, 0, 128, 128); q.globalCompositeOperation = 'lighter'; for (const [w, h] of [[128, 3], [3, 128]]) { const s = q.createRadialGradient(64, 64, 0, 64, 64, 60); s.addColorStop(0, 'rgba(255,245,215,.9)'); s.addColorStop(1, 'rgba(255,220,150,0)'); q.fillStyle = s; q.fillRect(64 - w / 2, 64 - h / 2, w, h); } }
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 3); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const mat = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffd68a', fog: false }), dots = new THREE.Points(geo, mat); dots.frustumCulled = false; dots.renderOrder = 6; dots.visible = false; view.scene.add(dots);
  const rm = new THREE.MeshBasicMaterial({ color: '#ffcf6e', transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }), ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 56), rm); ring.renderOrder = 6; ring.visible = false; view.scene.add(ring);

  /** to — точка или null; ring — { at, r, up } контур места; glow — точки вещей. */
  L.set = (to, { ring: r = null, glow = [] } = {}) => { L.to = to; L.ring = r; L.glow = glow; };
  L.side = 0;
  L.frame = (dt, now, hide) => {
    const p = hide ? null : L.to, beat = 0.5 + 0.5 * Math.sin(now * 4.2); dots.visible = !hide && L.glow.length > 0; ring.visible = !hide && !!L.ring;
    if (dots.visible) { const cam = view.camera.position; for (let i = 0; i < N; i++) { const a = L.glow[i]; if (a) { const v = [cam.x - a[0], cam.y - a[1], cam.z - a[2]], D = Math.hypot(...v) || 1, k = Math.min(0.3, D * 0.3) / D; pos.set([a[0] + v[0] * k, a[1] + v[1] * k, a[2] + v[2] * k], i * 3); } else pos.set([0, -99, 0], i * 3); } geo.attributes.position.needsUpdate = true; mat.size = 0.62 + beat * 0.5; { const a = L.glow[0], d = Math.hypot(a[0] - cam.x, a[2] - cam.z); mat.opacity = (0.45 + beat * 0.45) * Math.min(1, Math.max(0.3, (d - 1) / 3)); } }
    if (ring.visible) { const R = L.ring; ring.position.set(...R.at); if (R.up) ring.rotation.set(-Math.PI / 2, 0, 0); else ring.lookAt(view.camera.position); ring.scale.setScalar(R.r * (1 + beat * 0.07)); rm.opacity = 0.35 + beat * 0.5; }
    if (!p) { if (on) { on = false; e.classList.remove('on'); } L.side = 0; return; }
    const [X, Y] = view.size, s = view.toScreen([p[0], p[1] + 0.25, p[2]]), v = [p[0] - P.pos[0], p[2] - P.pos[2]], right = v[0] * Math.cos(P.yaw) - v[1] * Math.sin(P.yaw) > 0, inside = s.front && s.x > 44 && s.x < X - 44 && s.y > 40 && s.y < Y - 24, side = inside ? 0 : s.front && s.x > 44 && s.x < X - 44 ? (s.y >= Y - 24 ? 2 : -2) : right ? 1 : -1; L.side = side;
    const tx = side === 0 || Math.abs(side) === 2 ? s.x : side > 0 ? X - 52 : 52, ty = side === 0 ? s.y : side === 2 ? Y - 96 : side === -2 ? 96 : Y * 0.42, k = on ? 1 - Math.exp(-dt * (side ? 14 : 40)) : 1; x += (tx - x) * k; y += (ty - y) * k;
    if (!on) { on = true; e.classList.add('on'); } e.classList.toggle('off', side !== 0); e.style.setProperty('--a', { 0: 90, 1: 0, '-1': 180, 2: 90, '-2': -90 }[side] + 'deg'); e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    const D = Math.hypot(...v), t = D < 1.3 && !side ? '' : ru ? D.toFixed(1).replace('.', ',') + ' м' : D.toFixed(1) + ' m'; if (t !== txt) b.textContent = txt = t;
  };
  return L;
}
