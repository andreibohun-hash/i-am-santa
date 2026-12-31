/* src/hud.js — экран игры: пергамент с одним делом, бубенцы, чуткость дома, мешок, догадка о подарке.
   Окон с правилами нет: карточка открывается только по кнопке мешка, всё остальное — строка, которая сама исчезает. */
import { GIFTS, CLUES, CHAPTERS, CFG } from './content.js';
import { LAST } from './build.js';

const SVG = (d, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ART = {
  bells: SVG('<circle cx="8.500" cy="13.500" r="5" fill="#e8b04a"/><circle cx="16.500" cy="11" r="4.500" fill="#e8b04a"/><path d="M5.800 14.500h5.400M14 12h5M8.500 14.500v2.500M16.500 12v2.300M10 8.700C11 5 14 3.500 16.500 6.500" stroke-width="1.700"/>'),
  sack: SVG('<path d="M8.500 7.500C4.500 11 3 14.500 3.500 17.500c.5 2.800 3 3.500 8.500 3.500s8-.7 8.500-3.500c.5-3-1-6.500-5-10Z" fill="#b3202a"/><path d="M7.500 7.500h9M9 7.500 7.500 3.500l3 1.200L12 3l1.500 1.700 3-1.200L15 7.500" fill="#f3e6c8"/>', 1.7),
  ear: SVG('<path d="M7 10a5.200 5.200 0 0 1 10.400 0c0 4-3.700 4.500-3.700 7.500a2.800 2.800 0 0 1-5.300 1.200M9.800 10.200a2.400 2.400 0 0 1 4.800 0c0 1.700-1.800 1.900-1.800 3.400"/>', 2.2),
};
const NAMES = {
  parcel: ['the first present', 'первый подарок'], cookie: ['a cookie', 'печенье'], milk: ['milk', 'молоко'], remote: ['the remote', 'пульт'], poker: ['a poker', 'кочерга'], log: ['a log', 'полено'], blanket: ['a blanket', 'плед'], cushion: ['a cushion', 'подушка'], ornament: ['an ornament', 'ёлочная игрушка'], bell: ['a bell', 'бубенец'], candy: ['a candy cane', 'леденец'], wagon: ['a toy wagon', 'красная тележка'], wrench: ['Greg’s wrench', 'ключ Грега'], manual: ['the manual', 'инструкция'], book: ['a book', 'книга'], coat: ['Greg’s coat', 'куртка Грега'], umbrella: ['an umbrella', 'зонт'], boot: ['a boot', 'ботинок'], leash: ['the leash', 'поводок'], wreath: ['a wreath', 'венок'], mitten: ['a lost mitten', 'потерянная варежка'], paper: ['a newspaper', 'газета'], broom: ['a broom', 'метла'], letter: ['a soggy letter', 'промокшее письмо'], photo: ['a photo', 'фотография'], garland: ['a garland', 'гирлянда'], bow: ['a bow', 'бант'], marbles: ['marbles', 'шарики'], nut: ['a nut', 'орех'], duck: ['a rubber duck', 'резиновая утка'], heirloom: ['a family ornament', 'семейная игрушка'], dog: ['Biscuit', 'Бисквит'],
};
const WHO = { mia: ['Mia', 'Мия'], greg: ['Greg', 'Грег'], denise: ['Denise', 'Дениз'], jake: ['Jake', 'Джейк'], walt: ['Walt', 'Уолт'], biscuit: ['Biscuit', 'Бисквит'] }, FOR = { greg: ['For Greg', 'Подарок Грегу'], biscuit: ['For Biscuit', 'Подарок Бисквиту'] };

export function createScreen({ g, core, bridge }) {
  const { hud } = g, ru = g.lang === 'ru', L = (a) => (Array.isArray(a) ? a[ru ? 1 : 0] : a), H = { ear: 0 }, root = hud.root;
  root.classList.add('santa');
  /** Имя вещи по меткам: своих имён у трёхсот вещей нет, а «ornament-horse» игроку ничего не скажет. */
  H.name = (id, tags = []) => { const m = /^gift:(\w+):(\w+)$/.exec(id); if (m) return m[2] === 'coal' ? L(['a lump of coal', 'уголёк']) : L(GIFTS[m[1]].options[m[2]].slice(1, 3)); for (const t of [...tags, id.split('-')[0]]) if (NAMES[t]) return L(NAMES[t]); return id; };
  // ---------- дело, бубенцы ----------
  const todo = { active: () => core.tasks().map((t) => ({ ...t, id: t.id, title: L(t.def.title), desc: L(t.def.desc ?? t.def.text), reward: t.def.reward, n: t.n ?? 0, count: t.count ?? t.def.count ?? 1, deadline: t.deadline ?? Infinity })) }; hud.tasks(todo); g.on('tasks.reset', () => hud.tasks(todo));
  hud.money(core.state.bells, ART.bells); g.on('money', (e) => { hud.money(e.total, ART.bells); if (e.why !== 'game') for (let i = 0; i < Math.min(3, e.n); i++) g.after(i * 0.09, () => g.audio.sfx('jingle', { vol: 1.3, pitch: 1 + i * 0.12 })); });
  // расстояние у метки: в ките «3.8m», по-русски «3,8 м» (ОБХОД КИТА)
  if (ru) new MutationObserver((l) => { for (const m of l) { const e = m.target.nodeType === 3 ? m.target.parentElement : m.target; if (!e?.closest?.('.mark')) continue; const x = e.lastChild, v = x?.textContent.replace(/(\d+)\.(\d)m$/, '$1,$2 м'); if (v && v !== x.textContent) x.textContent = v; } }).observe(root, { childList: true, subtree: true, characterData: true });
  // ---------- мешок ----------
  const bag = hud.el('bag', `${ART.sack}<b></b><small>${L(['Sack', 'Мешок'])}</small>`, 'button'); bag.setAttribute('aria-label', 'Sack'); root.append(bag); let full = -1;
  const count = () => { const n = core.state.sack.length; if (n !== full) { bag.classList.toggle('has', n > 0); bag.querySelector('b').textContent = n || ''; if (full >= 0) hud.bump(bag); full = n; } };
  bag.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); }); bag.addEventListener('click', (e) => { e.stopPropagation(); H.sack(); });
  /** Кнопка мешка: рядом пёс — пёс в мешок; в руке вещь — в мешок; пусто — открыть. */
  H.sack = () => { if (g.paused || hud.opened) return null; g.audio.unlock?.(); if (bridge.dogNear() && !g.player.held) return bridge.stuff('biscuit'); if (g.player.held) return bridge.stuff(g.player.held.id); return H.open(); };
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyF' && !e.repeat) H.sack(); });
  const wants = (who) => core.tasks().some((t) => t.id === 'gift-' + who) || (core.state.unlockAll && !core.state.gifts[who]);
  H.open = async () => {
    const S = core.state, top = S.sack.at(-1), b = []; if (top) b.push({ id: 'out', label: `${L(['Take out', 'Достать'])}: ${H.name(top.id, top.tags)}` }, { id: 'dump', label: L(['Shake it all out', 'Вытряхнуть всё']), kind: 'alt' }); for (const who of ['greg', 'biscuit']) if (wants(who)) b.push({ id: 'for:' + who, label: L(FOR[who]) }); b.push({ id: 'no', label: L(['Close', 'Закрыть']), kind: 'alt' });
    const list = S.sack.length ? `<ul class="things">${S.sack.map((x) => `<li>${H.name(x.id, x.tags)}</li>`).join('')}</ul>` : `<p>${L(['Empty. Suspiciously light.', 'Пусто. Подозрительно легко.'])}</p>`, r = await hud.card({ title: L(['The Sack', 'Мешок']), html: list, buttons: b, cls: 'parch' });
    if (r === 'out') core.sackOut(); else if (r === 'dump') core.dump(); else if (r?.startsWith?.('for:')) await H.gift(r.slice(4)); return r;
  };
  /** Догадка: письмо, улики, четыре коробки. Правильную не подсвечиваем: улики говорят сами. */
  H.gift = async (who) => { const D = GIFTS[who], seen = CLUES.filter((c) => c.who === who && core.state.clues.has(c.id)); const r = await hud.card({ title: L(FOR[who]), cls: 'parch gift', html: `<p class="letter">${L(D.letter)}</p>${seen.length ? `<ul class="clues">${seen.map((c) => `<li>${L(c.text)}</li>`).join('')}</ul>` : `<p>${L(['No clues yet. Look around at night things.', 'Улик пока нет. Присмотрись к вещам вокруг.'])}</p>`}`, buttons: [...Object.entries(D.options).map(([id, o]) => ({ id, label: L(o.slice(1, 3)) })), { id: 'coal', label: L(['Coal', 'Уголь']), kind: 'alt' }, { id: 'no', label: L(['Later', 'Потом']), kind: 'alt' }] }); if (r && r !== 'no') { core.pick(who, r); g.audio.sfx('paper'); } return r; };
  g.on('gift.pick', (e) => { const at = { greg: ['greg-chair', ['Leave it on Greg', 'Положи Грегу на колени']], biscuit: ['dog-bed', ['Leave it on the dog bed', 'Положи на лежанку']] }[e.who]; if (at) hud.toast(L(at[1]), { sec: 3 }); });
  g.on('gift', (e) => { const o = GIFTS[e.who].options[e.gift], stars = '★'.repeat(e.stars) + '☆'.repeat(3 - e.stars); g.audio.sfx(e.right ? 'believe' : 'boing'); g.fx.burst(g.player.pos.map((v, i) => v + (i === 1 ? 1.2 : 0)), e.right ? 'magic' : 'smoke', { n: 14 }); hud.toast(`${L(WHO[e.who])}: ${stars}`, { sec: 2.4, big: true }); g.after(1.4, () => hud.toast(e.coal ? L(['Coal. A statement.', 'Уголь. Это заявление.']) : L(o.slice(3, 5)), { sec: 5 })); });
  // ---------- строки ----------
  g.on('clue', (e) => hud.toast(L(e.text), { sec: 4.2, icon: '🔍' })); g.on('find', (e) => hud.toast(L(e.text), { sec: 4.2 })); g.on('sack.mix', (e) => hud.toast(L(e.text), { sec: 3.4 })); g.on('trap.set', (e) => hud.toast(`${L(['Mia set a trap: ', 'Мия ставит ловушку: '])}${L(e.text)}`, { sec: 3.4 })); g.on('chapter', (e) => g.after(1.2, () => hud.toast(`${e.clock} — ${L(e.text)}`, { sec: 3.6, big: true })));
  g.on('push.no', (e) => hud.toast(e.size < e.need ? L(['Not enough belly. Eat something', 'Живота маловато. Съешь что-нибудь']) : L(['Too much belly', 'Живота многовато']), { sec: 2.2 }));
  g.on('sack', (e) => hud.toast(`${H.name(e.top, core.state.sack.at(-1)?.tags)} → ${L(['sack', 'мешок'])}`, { sec: 1.6 }));
  g.on('task.done', (e) => { if (e.id === LAST) g.after(3, () => { g.audio.sfx('level'); hud.card({ title: L(['That is the night so far', 'Пока это вся ночь']), text: L(['The house is asleep. Mia is not.\nThe kitchen opens tomorrow.', 'Дом спит. Мия — нет.\nКухня откроется завтра.']), buttons: [{ id: 'ok', label: L(['Keep sneaking', 'Ещё покрасться']) }], cls: 'parch' }); }); });
  // ---------- чуткость дома ----------
  const STEP = [[CFG.noise.calm, ['Asleep', 'Спят'], '#2f6b46'], [CFG.noise.wake, ['Tossing', 'Ворочаются'], '#e8b04a'], [1e9, ['Awake!', 'Проснулись!'], '#c22531']]; let shown = '';
  H.frame = (dt) => {
    count(); const v = core.state.visit ? 100 : core.meter(); H.ear += (v - H.ear) * Math.min(1, dt * (v > H.ear ? 14 : 3)); const s = STEP.find(([m]) => v < m) ?? STEP[2], key = Math.round(H.ear) + s[1][0]; if (key !== shown) { shown = key; hud.meter('ear', { value: H.ear / 100, icon: ART.ear, step: L(s[1]), color: s[2] }); }
    const near = bridge.dogNear() && !g.player.held; bag.classList.toggle('dog', near); bag.classList.toggle('put', !!g.player.held);
  };
  return H;
}
