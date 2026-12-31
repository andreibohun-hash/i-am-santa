/* src/freeze.js — «ЗАМРИ»: режиссёр главной сцены. Правила (когда луч, сколько взглядов, поверили или нет) — в core.js,
   здесь — как это выглядит, звучит и ощущается: шаги, шарящий луч, ослепление, прищур в упор, тычок, шарик на варежку, оглядка.
   Правило игрок читает без слов: шевельнулся — луч дёрнулся, струна, глаза распахнулись; стоишь — лицо отпускает. */
import { DEG, clamp, lerp, ease, smooth, angDiff } from '../kit/math.js';
import { zoneAt, canSee, ZONES } from './content.js';
import { CAST } from './people.js';

const KEEP = [[6, 6.9, 1.15]];      // ёлка: ветки шире ствола, лицом в них не становимся
export const FREEZE = {
  overshoot: 0.3, hold: 0.42,      // луч проскочил мимо, замер и вернулся: «погоди-ка»
  near: [1.22, 0.98, 1.04],        // м от Санты по взглядам: второй взгляд — вплотную
  eye: 1.52,                       // м: под лучом Санта втягивает голову в плечи, лица сходятся
  fov: 52,                         // сужение взгляда под лучом
  gaze: 1.9,                      // рад/с: глаза сами ведут туда, где человек, если палец не на экране
  gazeMax: 180,                    // градусов: дальше голову не ворочаем, человек обойдёт и встанет перед тобой
  apart: 1.25,                     // м: пойман — отшатнулся, лицо целиком в кадре
  relax: 4.2,                      // с неподвижности до мягкого лица
  bless: 3.3, back: [1.5, 1.35],   // прощание; через сколько оглянется и на сколько
};
const LINE = {
  rise: [['Grandpa?', 'Деда?'], ['I heard that.', 'Я всё слышу.'], ['Who’s down there?', 'Кто там внизу?']], found: [['!', '!']], hm: [['Hmmm.', 'Хм-м-м.'], ['That’s new.', 'Этого тут не было.']],
  poke: [['Squishy.', 'Мягкий.'], ['It wobbles.', 'Колышется.'], ['Why is it warm?', 'А чего он тёплый?']], away: [['…Nah.', '…Да не.'], ['Jake, is it you?', 'Джейк, ты?'], ['Note to self…', 'Так и запишем…']],
  jerk: [['Did it move?!', 'Шевельнулся?!'], ['I SAW that.', 'Я ВИДЕЛА.'], ['Huh?!', 'А?!']], dare: [['Wait. Was it like that?', 'Стоп. Он так и стоял?']], back: [['Watching you.', 'Я слежу.'], ['…Hm.', '…Хм.']], empty: [['Weird.', 'Странно.']],
};

export function createFreeze({ g, core, people, suit, sound, root }) {
  const { view, hud, audio, hands } = g, P = g.player, F = { act: null, who: null, at: 0, alarm: 0, relax: 0, assist: 0, to: [0, 1, 1], log: [] }, torch = g.torch;
  hands.add('statueR', { ax: 0.86, ay: -0.66, z: -0.56, r: [58, 6, 46], c: 0.18, th: 0.1, sp: 0.6 }); hands.add('statueL', { ax: 0.88, ay: -0.58, z: -0.56, r: [66, 4, 38], c: 0.14, th: 0, sp: 0.7 }); hands.add('offer', { ax: 0.42, ay: -0.24, z: -0.6, r: [18, 8, 60], c: 0.35, th: 0.2, sp: 0.4 });
  const pick = {}, line = (k) => { const l = LINE[k], i = pick[k] = ((pick[k] ?? -1) + 1) % l.length; return { en: l[i][0], ru: l[i][1] }; };
  const go = (act) => { F.act = act; F.at = g.now; F.log.push([+g.now.toFixed(2), act]); }, el = () => g.now - F.at, npc = () => people.all[F.who]?.n, eye = () => [P.pos[0], P.pos[1] + P.eye - 0.04, P.pos[2]], say = (k, sec) => npc()?.say(line(k), sec);
  const gap = (n) => Math.hypot(n.pos[0] - P.pos[0], n.pos[2] - P.pos[2]);

  // ---------- события ядра ----------
  g.on('visit.rise', (e) => { if (!people.all[e.who]) return; Object.assign(F, { who: e.who, mine: false, alarm: 0, relax: 0, poked: 0, near2: false, cheek: false, jerks: 0, last: 0, close: 0, assist: 0, went: false }); go(e.how === 'meet' ? 'walk' : 'wake'); people.wake(e.who); const n = npc(); n.mood('sleepy').lookAt(null).pose(null);      // «ловит всё» перебивает позы: на время визита руки заняты фонариком
    audio.sfx('bed', { pos: n.pos, vol: 1.3 }); g.after(0.75, () => { torch.power = 1; torch.give(e.who); F.k = 0; audio.sfx('flick', { pos: n.pos, vol: 1.2 }); n.mood('suspicious').pose('torch'); say('rise', 1.7); hud.ping(() => npc()?.headPos(), { id: 'light', icon: '🔦', sec: 2.2, color: '#ffd88a' }); }); F.to = [n.pos[0], n.pos[1] + 0.4, n.pos[2] + 2]; });
  g.on('visit.come', () => { go('walk'); npc()?.pose('torch').mood('suspicious'); });
  g.on('visit.search', () => { go('search'); });
  g.on('visit.beam', () => { if (!npc()) return; go('found'); F.yaw0 = P.yaw + Math.PI; sound.quiet(true); hud.root.classList.add('hush'); hud.ping(null, { id: 'light' }); people.stop(F.who); const n = npc(); n.lookAt('player'); F.side = g.rng() > 0.5 ? 1 : -1; audio.sfx('gasp', { pos: n.headPos(), vol: 0.6 }); });
  g.on('visit.away', () => { if (!npc()) return; if (F.poke) { unpoke(npc()); F.poke = null; F.hit = F.dent = F.said = F.aimed = false; } go('away'); const n = npc(), b = n.body; F.turn = b.yaw + (F.side ||= 1) * 1.75; b.turnTo = F.turn; n.lookAt([n.pos[0] + Math.sin(F.turn) * 3, 0.7, n.pos[2] + Math.cos(F.turn) * 3]).pose('chin').mood('suspicious'); g.after(0.25, () => F.act === 'away' && say('away', 1.2)); F.side *= -1; audio.sfx('slipper', { pos: n.pos }); });
  g.on('visit.look', () => { if (!npc()) return; go('stare'); const n = npc(); n.body.turnTo = null; n.lookAt('player').pose('torch'); F.close = Math.min(F.close + 1, 2); F.went = false; F.cheek = false; F.relax *= 0.45;      // каждый новый взгляд начинается с подозрения
    audio.sfx('flick', { pos: n.headPos(), vol: 0.5 }); });
  g.on('visit.dare', () => { const n = npc(); n?.mood('surprised', 0.8); say('dare', 1.4); });
  g.on('visit.hang', (e) => { F.gift = e.what; });
  g.on('visit.ok', () => { if (npc()) { go('bless'); F.gift ??= null; } });
  g.on('visit.empty', () => { say('empty', 1.3); npc()?.play('shrug'); });
  g.on('visit.bust', () => { if (!npc()) return; if (F.poke) { unpoke(npc()); F.poke = null; F.hit = F.dent = F.said = F.aimed = false; } go('bust'); const n = npc(); n.mood('surprised').pose(null).lookAt('player'); people.stop(F.who); suit.kick(1.2); g.after(0.7, () => n.play('cheer', 2)); audio.sfx('sting', { pitch: 1.5 }); g.fx.shake(0.4); g.after(1.4, () => { audio.sfx('shutter'); g.fx.flash('#ffffff', 0.7, 1); n.mood('happy').play('cheer', 3); }); });
  g.on('visit.end', () => { if (F.act === 'bust' || F.act === 'search' || F.act === 'walk') leave(false); });
  /** Дорогу домой ядро просит сразу; отдаём её, когда сцена доиграна. */
  F.home = (id, to) => { if (id !== F.who || !F.act) return false; F.homeTo = to; if (F.act === 'leave' || F.act === 'gone') return false; return true; };
  F.stare = (id) => id === F.who && ['found', 'stare', 'away', 'bless'].includes(F.act);

  function leave(look = true) { go('leave'); F.looked = !look; const n = npc(); n.lookAt(null).pose('torch').mood('calm'); people.go(F.who, F.homeTo ?? n.points.home ?? [4.5, 3.2, 3], { speed: 1.35, why: 'home', done: over }); if (!look) calm(); }
  function calm() { sound.quiet(false); hud.root.classList.remove('hush'); hands.pose(null); audio.sfx('exhale', { vol: 1.2, pitch: 0.75 }); suit.kick(-0.5); }
  function over() { torch.give(null); npc()?.mood('sleepy').pose(null); F.act = null; F.who = null; F.homeTo = null; F.gift = null; }
  F.reset = () => { if (F.who) { people.stop(F.who); npc()?.lookAt(null).pose(null).mood('calm'); } torch.give(null); Object.assign(F, { act: null, who: null, gift: null, homeTo: null, alarm: 0 }); sound.quiet(false); hud.root.classList.remove('hush'); hands.pose(null); view.fov = null; };

  /** Встать перед Сантой: туда, куда он смотрел, когда его нашли, и поближе к тому, откуда человек идёт; место — только свободный пол с открытым видом. */
  const bare = (x, y, z) => g.world.ray([x, y + 1.7, z], [x, y + 0.12, z], { onlyStatic: true }).clear;
  function front(d) {
    const n = npc(), z = ZONES[zoneAt(P.pos)] ?? null, far = gap(n) > 2.6, base = F.yaw0 ?? P.yaw + Math.PI, from = Math.atan2(n.pos[0] - P.pos[0], n.pos[2] - P.pos[2]); let best = null, cost = 1e9;
    for (let i = 0; i < 24; i++) {
      const a = base + i * Math.PI / 12, x = P.pos[0] + Math.sin(a) * d, q = P.pos[2] + Math.cos(a) * d, c = Math.abs(angDiff(base, a)) * (far ? 1 : 0.25) + Math.abs(angDiff(from, a)) * (far ? 0.55 : 1.2); if (c >= cost) continue;
      if (z && (x < z.x0 + 0.28 || x > z.x1 - 0.28 || q < z.z0 + 0.28 || q > z.z1 - 0.28)) continue;
      if (KEEP.some(([kx, kz, r]) => Math.hypot(x - kx, q - kz) < r)) continue;
      if (![[0, 0], [0.24, 0], [-0.24, 0], [0, 0.24], [0, -0.24]].every(([u, w]) => bare(x + u, P.pos[1], q + w))) continue;
      if (!g.world.ray([P.pos[0], P.pos[1] + 0.9, P.pos[2]], [x, P.pos[1] + 0.9, q], { onlyStatic: true }).clear) continue;
      best = [x, P.pos[1], q]; cost = c;
    }
    return best;
  }

  // ---------- такт: куда светит, насколько встревожен ----------
  g.onStep((dt, now) => {
    const n = npc(), v = core.state.visit; if (!n) return;
    const b = n.body, h = n.headPos(), fw = [Math.sin(b.yaw), 0, Math.cos(b.yaw)], me = eye(), chest = [me[0] - Math.sin(P.yaw) * 0.35, me[1] - 0.42, me[2] - Math.cos(P.yaw) * 0.35], D = gap(n); let to = null, k = 90, damp = 0.62;
    if (v) v.wait = F.act === 'stare' && F.went && n.busy && F.close === 0 && el() < 5;      // взгляд в упор считается с той секунды, как дошла
    // тревога: сомнение ядра растёт — значит, игрок шевелится прямо сейчас
    const live = F.act === 'found' || F.act === 'stare', doubt = v?.doubt ?? 0, up = live && doubt > F.last + 1e-4 && now > (v?.grace ?? 0); F.last = doubt;
    if (up) { F.alarm = Math.min(1, F.alarm + dt * 5); F.relax = Math.max(0, F.relax - dt * 1.4); sound.alarm = Math.max(sound.alarm, clamp(0.35 + doubt)); if (now > (F.jerkAt ?? -9) + 0.95) { F.jerkAt = now; F.jerks++; jerk(n, doubt); } }
    else { F.alarm = Math.max(0, F.alarm - dt * 0.62); if (live && D < 1.9) F.relax = Math.min(1, F.relax + dt / FREEZE.relax); sound.alarm = Math.max(sound.alarm, live ? 0.18 + doubt * 0.6 : 0); }
    const sweep = (sp, w, far, y) => { const a = b.yaw + Math.sin(now * sp + b.id.length) * w; return [n.pos[0] + Math.sin(a) * far, n.pos[1] + y, n.pos[2] + Math.cos(a) * far]; };
    switch (F.act) {
      case 'wake': to = sweep(2, 0.3, 2.5, 0.2); break;
      case 'walk': case 'search': {      // шарит: пол, стены, ёлка — и раз в три секунды проходит рядом с тобой
        to = sweep(F.act === 'search' ? 2.6 : 2.1, F.act === 'search' ? 1.25 : 0.62, 4, 0.25 + Math.sin(now * 1.3) * 0.7); const za = zoneAt(n.pos), zb = zoneAt(P.pos), ph = (now * 0.42) % 1;
        if (za && zb && canSee(za, zb) && D < 10 && ph < 0.55) { const s = (ph / 0.55 * 2 - 1) * (F.sideA ?? 1), side = [Math.cos(b.yaw), 0, -Math.sin(b.yaw)]; to = [me[0] + side[0] * s * 2.6, Math.max(0.2, me[1] - 0.5 - (1 - Math.abs(s)) * 0.25), me[2] + side[2] * s * 2.6 + 0.5]; k = 45; F.near = now; } break; }
      case 'found': {      // проскочил мимо → замер → рывком назад, прямо в глаза
        const t = el(), s = [Math.cos(b.yaw), 0, -Math.sin(b.yaw)], past = [me[0] + s[0] * 1.7 * F.side, me[1] - 0.5, me[2] + s[2] * 1.7 * F.side];
        if (t < FREEZE.hold) { to = past; k = t < FREEZE.overshoot ? 60 : 140; } else { to = me; k = 420; damp = 0.5; if (!F.boom) { F.boom = true; audio.sfx('found'); g.fx.buzz(30); g.fx.shake(0.16); n.mood('surprised', 0.45); torch.flare = 0.6; suit.kick(0.5); say('found', 0.8); } }
        if (t > 0.95) { F.boom = false; go('stare'); F.close = 0; F.went = false; } break; }
      case 'stare': {
        if (!F.went && el() > 0.1) { const p = front(FREEZE.near[F.close]); F.went = true; if (p && (D > FREEZE.near[F.close] + 0.18 || F.close === 1)) { people.stop(F.who); n.goTo(p, { speed: F.close ? 0.8 : Math.max(1.5, D * 0.62), near: 0.08 }); } }
        if (F.went && !F.near2 && D < 2.6 && n.busy) { F.near2 = true; const p = front(FREEZE.near[F.close]); if (p) n.goTo(p, { speed: 1.25, near: 0.08 }); }      // подошла с той стороны, откуда вышло: там и встаёт, не обходя Санту
        const close = D < 1.75, wob = Math.sin(now * 1.7) * 0.05; to = close && F.alarm < 0.35 && el() > 0.5 ? [chest[0] + wob, chest[1] - 0.02 + Math.sin(now * 1.1) * 0.08, chest[2]] : [me[0] + wob * 0.6, me[1] + Math.sin(now * 2.3) * 0.03, me[2]]; k = F.alarm > 0.3 ? 420 : 70;
        if (close && !n.busy && !F.poke && F.alarm < 0.3 && el() > 0.45 && F.poked < 1 + (v?.beat ?? 0) * 0.5) { F.poke = now; F.poked++; n.pose('cheek'); }
        if (close && !n.busy && !F.poke && F.alarm < 0.2 && !F.cheek) { F.cheek = true; n.pose('cheek'); }
        break; }
      case 'away': { const s = Math.sin(el() * 3) * 0.35; to = [n.pos[0] + Math.sin(F.turn + s) * 3, 0.5 + Math.sin(el() * 2.2) * 0.4, n.pos[2] + Math.cos(F.turn + s) * 3]; k = 60; break; }
      case 'bless': to = [chest[0], chest[1] - 0.2, chest[2]]; k = 40; bless(n); break;
      case 'leave': {
        to = sweep(1.5, 0.4, 3.4, 0.15);
        if (!F.looked && el() > FREEZE.back[0]) { F.looked = true; F.backAt = now; people.pause(F.who, FREEZE.back[1]); n.lookAt('player').mood('squint'); b.turnTo = Math.atan2(P.pos[0] - n.pos[0], P.pos[2] - n.pos[2]); g.after(0.35, () => { audio.sfx('flick', { pos: n.headPos(), vol: 0.5 }); say('back', 1.1); }); g.after(FREEZE.back[1], () => { if (F.act !== 'leave') return; n.lookAt(null).mood('calm'); b.turnTo = null; F.backAt = null; calm(); }); }
        if (F.backAt) { const t = now - F.backAt; if (t > 0.3) { to = me; k = 300; damp = 0.55; if (core.state.v > 0.35 && t > 0.6 && !F.caught) { F.caught = true; n.mood('wary', 0.8); audio.sfx('sting', { vol: 0.7 }); torch.jerk(5, 0.6); } } } else F.caught = false; break; }
      case 'bust': to = me; k = 200; if (el() < 1.6 && D < FREEZE.apart) { const s = 2.6 * Math.min(1, (FREEZE.apart - D) * 6 + 0.15) / Math.max(D, 0.1); P.vel[0] = (P.pos[0] - n.pos[0]) * s; P.vel[2] = (P.pos[2] - n.pos[2]) * s; } break;      // Санта отшатывается: лицу нужно место в кадре
      default: to = sweep(1.5, 0.4, 3, 0.2);
    }
    if (F.act === 'stare' && F.poke) poke(n, now - F.poke);
    F.to = to; if (torch.by === F.who && (F.k !== k || F.damp !== damp)) { F.k = k; F.damp = damp; torch.aim(() => F.to, { sec: 0.3 * Math.sqrt(90 / k), damp, shake: F.act === 'stare' ? 0.7 : 1 }); }
    if (live) { const a = F.alarm, r = smooth(F.relax) * (1 - a); people.moodMix([['wary', a], ['squint', (1 - a) * (1 - r)], ['soft', r]]); if (n.moodName !== 'surprised' && n.moodName !== 'live') n.mood('live'); }
    // шаги: тапки по полу, по лестнице — гулко, с призвуком ступени
    F.step = (F.step ?? 0) + b.vel * dt; if (F.step > 0.42) { F.step = 0; const st = b.pos[1] > 0.12 && b.pos[1] < 3.1; audio.sfx(st ? 'stair' : 'slipper', { pos: b.pos, vol: st ? 1.6 : 1.25, pitch: 1.12 }); }
  });
  function jerk(n, doubt) {      // «оно шевельнулось»: луч бьёт в глаза, струна, шаг назад и сразу ближе
    F.alarm = Math.max(F.alarm, 0.65); F.reach = 0; audio.sfx('sting', { vol: 0.8 + doubt * 0.5, pitch: 0.95 + F.jerks * 0.07 }); torch.jerk(7, 0.8); g.fx.buzz([12, 30, 18]); g.fx.shake(0.12); if (F.poke) unpoke(n); F.poke = null; F.hit = F.dent = F.said = F.aimed = false; n.pose('torchUp'); n.body.pos = n.body.pos.map((v, i) => i === 1 ? v : v + (n.body.pos[i] - P.pos[i]) * 0.05); if (F.jerks === 1 || F.jerks % 3 === 0) say('jerk', 1.1); g.after(0.8, () => F.act === 'stare' && !F.poke && n.pose('cheek'));
  }
  /** Человек из модели тычет своим пальцем; у лепного рука до живота не достаёт — палец рисует suit.finger. */
  const real = () => !!people.all[F.who]?.model, unpoke = (n) => { if (!real()) return; n.reach(null); hands.belly.finger(F.who, null); n.lookAt('player'); };
  function poke(n, t) {      // замах → тычок → живот колыхнулся → «мягкий»
    if (!F.aimed) { F.aimed = true; F.px = 0.4 * (F.poked % 2 ? 1 : -1); F.py = 0.75; suit.markPoke(F.px, F.py); if (real()) { n.lookAt('belly'); n.reach(() => suit.pokeAt(F.px, F.py), 3, { point: true, back: 0.12 }); } }
    if (t > 0.42 && F.poked && !F.hit) { F.hit = true; real() ? n.reach(() => suit.pokeAt(F.px, F.py), 0.62, { point: true, back: -0.02, tau: 0.03 }) : n.pose('cheekPoke'); }
    if (t > 0.56 && !F.dent) { F.dent = true; if (!real()) suit.poke(F.px, F.py, 0.5); else suit.kick(0.6); audio.sfx('poke'); g.fx.buzz(20); sound.alarm = Math.max(sound.alarm, 0.4); view.pokeKick = 1; }
    if (real() && t > 0.42) hands.belly.finger(F.who, t < 1.05 ? n.fingertip('L') : null);
    if (t > 0.95 && !F.said) { F.said = true; n.pose('cheek'); say('poke', 1.2); n.mood('surprised', 0.35); }
    if (t > 1.35) { F.poke = null; unpoke(n); F.hit = F.dent = F.said = F.aimed = false; n.pose('cheek'); }
  }
  function bless(n) {      // поверила: лицо отпустило, шарик — на варежку
    const t = el(), once = (k, at, f) => { if (t > at && !F['b' + k]) { F['b' + k] = true; f(); } };
    once(1, 0, () => { n.mood('soft').pose('torch'); hands.pose('offer', 'L'); audio.sfx('believe', { vol: 0.8 }); }); if (F.gift) { once(2, 0.9, () => n.pose('reach')); once(3, 1.5, () => { suit.hang(F.gift); audio.sfx('glass'); audio.sfx('jingle'); g.fx.burst(hands.palm('L'), 'spark', { n: 7 }); g.fx.buzz(15); }); once(4, 2.1, () => n.pose('torch').mood('happy', 0.9)); }
    if (t > FREEZE.bless) { for (const k of [1, 2, 3, 4]) F['b' + k] = false; F.gift = null; leave(true); }
  }

  // ---------- кадр: взгляд, голова в плечи, палец ----------
  // палец главнее: коснулся экрана под лучом — глаза больше не ведут сами до конца визита. Палец, что уже лежал на стике, не в счёт
  let touched = -9; const at = new Map(), beam = () => ['found', 'stare', 'away', 'bless', 'bust'].includes(F.act);
  root.addEventListener('pointerdown', (e) => { touched = g.now; at.set(e.pointerId, [e.clientX, e.clientY]); if (beam()) F.mine = true; }, true);
  root.addEventListener('pointermove', (e) => { if (!e.buttons) return; touched = g.now; const a = at.get(e.pointerId); if (beam() && a && a[0] > root.clientWidth * 0.42 && Math.hypot(e.clientX - a[0], e.clientY - a[1]) > 8) F.mine = true; }, true);
  for (const k of ['pointerup', 'pointercancel']) window.addEventListener(k, (e) => { at.delete(e.pointerId); }, true);
  F.frame = (dt, now) => {
    { const cool = ['found', 'stare'].includes(F.act); if (cool !== F.cool) { F.cool = cool; g.input.sens = cool ? 0.55 : 1; } }      // под лучом взгляд спокойнее: ползунок игрока кит умножает сам
    view.hideTarget = !!F.act && F.act !== 'wake' && core.state.v < 0.35;      // обводка вещей молчит, пока на тебя смотрят
    const n = npc(), hold = F.act === 'found' || F.act === 'stare' || F.act === 'away' || F.act === 'bless', still = core.state.v < 0.35, h = Math.min(dt, 0.05);
    suit.show = hold; P.eye = lerp(P.eye, hold && still ? FREEZE.eye : 1.75, ease(h, hold ? 0.35 : 0.5)); const fov = view.fovNow(), want = F.act === 'stare' || F.act === 'found' || F.act === 'bless' ? FREEZE.fov : 58; view.fov = Math.abs(fov - want) < 0.05 ? (want === 58 ? null : want) : lerp(fov, want, ease(h, 0.6));
    if (hold && F.act !== 'bless' && still) { hands.pose('statueL', 'L'); if (!P.held) hands.pose('statueR'); } else if (F.act !== 'bless' && !hold) { if (F.posed) hands.pose(null); } F.posed = hold;
    const pt0 = F.poke && F.act === 'stare' ? now - F.poke : -1, want1 = pt0 > 0.3 && pt0 < 1.05 ? (pt0 < 0.52 ? 0.55 : 1) : 0; F.reach = lerp(F.reach ?? 0, want1, ease(h, want1 ? 0.05 : 0.07));      // палец: показался, помедлил — и ткнул
    if (n && !real()) { const s = n.body.yaw, o = 0.16 * (F.px < 0 ? -1 : 1); suit.finger({ id: F.who, skin: CAST[F.who].look.skin, sleeve: CAST[F.who].look.top, size: F.who === 'mia' ? 1 : 1.25 }, [n.pos[0] - Math.cos(s) * o, n.pos[1] + n.body.height * 0.72, n.pos[2] + Math.sin(s) * o], F.reach > 0.02 ? F.reach : 0); }
    if (n && torch.on) {
      // глаза сами ведут к лицу, пока палец не трогает экран; ядру этот поворот движением не считается
      const glance = (F.act === 'walk' || F.act === 'leave' && !F.backAt || F.act === 'wake' && el() > 0.8) && core.state.v < 0.35;      // шаги на лестнице: глаза сами косятся на свет, но не прыгают
      if ((F.act === 'found' && el() > 0.55 || ['stare', 'away', 'bless', 'bust'].includes(F.act) || F.backAt || glance) && !F.mine && now - touched > (glance ? 2.5 : 0.6) && !P.spin) {
        const e = view.camera.position, q = n.headPos(), a0 = angDiff(P.yaw, Math.atan2(-(q[0] - e.x), -(q[2] - e.z))), a = glance ? Math.sign(a0) * Math.max(0, Math.abs(a0) - 26 * DEG) : a0, pt = clamp(Math.atan2(q[1] - e.y, Math.hypot(q[0] - e.x, q[2] - e.z)) - (F.act === 'bless' || F.act === 'bust' ? 0.02 : 0.055), -0.5, 0.25);
        if (Math.abs(a) < FREEZE.gazeMax * DEG) { const st = clamp(a * ease(h, 0.4), -FREEZE.gaze * h, FREEZE.gaze * h); P.yaw += st; F.assist += st; if (!glance) P.pitch += clamp((pt - P.pitch) * ease(h, 0.45), -FREEZE.gaze * h, FREEZE.gaze * h); }
      }
    }
  };
  F.say = say; return F;
}
