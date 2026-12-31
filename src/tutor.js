/* src/tutor.js — туториал: труба → первый подарок → на полпути «замри» → донёс. Один шаг учит одному действию; подсказка — до пяти слов и рука кита. */
export function createTutorial({ g, core, roof = () => false }) {
  const P = g.player, done = (id) => core.isDone(id);
  const calm = () => !core.state.visit;      // под лучом подсказки молчат
  g.tutorial([
    { id: 'roof', text: { en: 'Climb into the chimney', ru: 'Лезь в трубу' }, at: [0.6, 9.9, 8], do: 'walk', when: () => !roof() || !!core.state.game, wait: 1.2, pause: 1.2 },
    { id: 'rock', text: { en: 'Rock left and right', ru: 'Раскачайся влево и вправо' }, do: 'none', when: () => done('stuck') && !core.state.game, wait: 0.8, pause: 2.4 },
    { id: 'take', text: { en: 'Quiet. Take the present', ru: 'Тихо. Возьми подарок' }, at: 'parcel-first', on: 'grab', match: (e) => e.id === 'parcel-first', when: () => done('first'), need: () => calm() && !!g.W.prop('parcel-first'), wait: 0.8 },
    { id: 'hear', text: { en: 'Someone is coming…', ru: 'Кто-то идёт…' }, do: 'none', on: 'visit.beam', match: () => true, when: () => done('statue'), need: () => !!core.state.visit, wait: 0.2, pause: 0.1, early: false },
    { id: 'freeze', text: { en: 'Don’t move!', ru: 'Не шевелись!' }, do: 'none', when: () => done('statue'), wait: 0.05, pause: 3.6 },
    { id: 'put', text: { get en() { return (core.state.stat.ok ? 'She left. ' : '') + 'Put the present under the tree'; }, get ru() { return (core.state.stat.ok ? 'Ушла. ' : '') + 'Положи подарок под ёлку'; } }, at: 'under-tree', when: () => done('first'), need: () => calm() && P.held?.id === 'parcel-first', back: 'take' },
  ], { onDone: () => { g.hud.root.classList.remove('early'); } });
  if (!done('first')) g.hud.root.classList.add('early');
  // первое «замри» обязано случиться, но не кругами: не нашла — вернётся после тишины; подарок уже под ёлкой — придёт на шорох
  g.onStep((dt, now) => { const S = core.state, m = core.people.mia; if (S.tutorial && !S.visit && !S.game && done('first') && now > S.restUntil && m.heard < 99) { S.ready = true; m.heard = 100; m.heardAt = [...P.pos]; } });
}
