/* src/tutor.js — туториал: труба → первое «замри» → первый подарок → печенье. Один шаг учит одному действию; подсказка — до пяти слов и рука кита. */
export function createTutorial({ g, core, roof = () => false }) {
  const P = g.player, done = (id) => core.isDone(id);
  const calm = () => !core.state.visit;      // под лучом подсказки молчат
  g.tutorial([
    { id: 'roof', text: { en: 'Climb into the chimney', ru: 'Лезь в трубу' }, at: [0.6, 9.9, 8], do: 'walk', when: () => !roof() || !!core.state.game, wait: 1.2, pause: 1.2 },
    { id: 'rock', text: { en: 'Rock left and right', ru: 'Раскачайся влево и вправо' }, do: 'none', when: () => done('stuck') && !core.state.game, wait: 0.8, pause: 2.4 },
    { id: 'hear', text: { en: 'Someone is coming…', ru: 'Кто-то идёт…' }, do: 'none', on: 'visit.beam', match: () => true, when: () => done('statue'), wait: 0.2, pause: 0.1, early: false },
    { id: 'freeze', text: { en: 'Don’t move!', ru: 'Не шевелись!' }, do: 'none', when: () => done('statue'), wait: 0.05, pause: 3.6 },
    { id: 'take', text: { en: 'Take the present', ru: 'Возьми подарок' }, at: 'parcel-first', on: 'grab', match: (e) => e.id === 'parcel-first', when: () => done('first'), need: calm },
    { id: 'put', text: { en: 'Put it under the tree', ru: 'Положи под ёлку' }, at: 'under-tree', when: () => done('first'), need: () => calm() && P.held?.id === 'parcel-first', back: 'take' },
    { id: 'cookie', text: { en: 'Eat the cookie', ru: 'Съешь печенье' }, at: () => { const c = ['cookie-1', 'cookie-2', 'cookie-extra'].map((id) => g.W.prop(id)).find((p) => p && p !== P.held); return P.held?.tag === 'cookie' ? 'btn:grab' : c ? g.W.center(c) : [2.6, 0.5, 7.6]; }, when: () => done('crunch'), need: calm },
  ], { onDone: () => { g.hud.root.classList.remove('early'); } });
  if (!done('crunch')) g.hud.root.classList.add('early');
  // первое «замри» обязано случиться: Мия не нашла или игрок ушёл — идёт ещё раз
  let rest = 0; g.on('visit.end', () => { rest = g.now + 3; }); g.onStep((dt, now) => { const S = core.state, m = core.people.mia; if (S.tutorial && !S.visit && !S.game && done('stuck') && now > rest && m.heard < 99) { m.heard = 100; m.heardAt = [...P.pos]; } });
}
