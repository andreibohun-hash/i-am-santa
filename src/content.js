/* I Am Santa Claus — таблицы: числа, люди, позы, подарки, улики, задания, распорядок, лавка, реплики (en и ru).
   Только данные. Правила — в core.js, место — в place.js, вещи и цепочки — в things.js. */
export * from './place.js';
export * from './things.js';

export const CFG = {
  player: {
    eye: 1.75,            // глаза, м
    sneak: 1.15,          // стик до 45%, м/с: почти неслышно
    walk: 1.75,           // шаг, м/с: от штаба на дереве до лужайки Дага ≈ 50 с
    run: 3,               // стик до упора, м/с: Санта бежит, дом это знает
    reach: 2.4,           // до чего достаёт рука, м
    radius: [0.34, 0.46, 0.6], // полуширина по размеру живота, м
  },

  belly: {
    start: 50,            // 0–100; начинаем круглым
    round: 34, huge: 67,  // границы: ниже round — стройный, от huge — огромный
    bite: 7,              // печенье
    again: 60,            // съеденное снова на месте через столько секунд, если ты отошёл на 3 м: миссис Клаус допекла
    step: [0.65, 1, 1.4], // шум шага по размеру
    jiggle: [0, 0, 0.15], // огромный ещё колышется после остановки: на столько короче запас на «замри», с
  },

  noise: {
    gain: 70,             // шум 1 вплотную к спящему = столько пунктов
    range: 36,            // дальше стольких метров пути звука не слышно
    wake: 60,             // пунктов, с которых человек встаёт
    decay: 3.6,           // спад в секунду: полная шкала опускается за 27,8 с тишины
    calm: 40,             // ниже этого — «тихо» для заданий
    step: { sneak: 0.004, walk: 0.017, run: 0.06 }, // шаг по дереву
    stride: 0.75,         // длина шага, м
    floor: { wood: 1, tile: 1.1, carpet: 0.5, concrete: 0.8, snow: 0.35, ice: 0.6 },
    creak: { every: 7, loud: 0.12 }, // круглый и огромный на дереве: скрип раз в столько метров
    decor: 0.06,          // шум шага растёт на столько за каждое украшение на тебе: звенишь
    sack: 0.012,          // и на столько за каждый кг в мешке (шаркает)
    tv: 0.5,              // множитель, пока рядом работает телевизор или сушилка
    mats: { glass: 0.8, china: 0.75, metal: 0.65, wood: 0.45, plastic: 0.35, food: 0.15, paper: 0.05, cloth: 0.04, plush: 0.03, snow: 0.05, tin: 0.4 },
    push: 0.4,            // толчок животом
  },

  visit: {
    rise: 1.8,            // проснулся, сел, нашёл тапки, с
    warn: 3,              // от первого звука до луча — не меньше стольких секунд: успеть выбрать место
    meetWarn: 1.8,        // встретились на обходе: шаги и свет из-за двери за столько до луча
    speed: [1.4, 3.2],    // идёт с фонариком, м/с: чем дальше, тем быстрее
    eta: 8,               // чтобы дойти примерно за столько секунд: ждать на сцене полминуты не смешно
    near: 7,              // светит в тебя с этого расстояния, м
    level: 1.2,           // и только с того же этажа: с балкона и с верха лестницы луч шарит, но разглядывать спускаются вниз, м
    search: 5,            // ищет, если никого, с
    grace: 0.8,           // перестал двигаться за столько после луча — не считается
    regrace: 0.35,        // то же для следующих взглядов: о них предупреждает вдох
    look: [2, 2.7],       // смотрит, с
    away: [1.5, 2.1],     // отвёл глаза, с — здесь можно всё
    free: 60,             // смотреть можно: поворот камеры до стольких градусов в сторону — «глаза следят за мной»
    still: 0.3,           // медленнее — стоишь, м/с
    moveDoubt: 2.6,       // сомнение в секунду, если идёшь под лучом
    turnDoubt: 1.3,       // если крутишься
    actDoubt: 0.45,       // за каждое действие под лучом: взял, бросил, прыгнул
    calmDown: 0.1,        // остывает в секунду, если стоишь
    failMax: 0.34,        // шанс, что не поверят в самом нелепом месте с пустыми руками
    failCap: 0.38,        // выше не бывает никогда, что бы ты ни держал: брифом обещано ≥ 60%
    failPow: 1.2,         // насколько круто место спасает
    dareDoubt: 0.12,      // дерзость: сменил позу за спиной
    dareMax: 3,           // больше за визит не платят
    dareMove: 0.3, dareTurn: 25, // что считается сменой позы: метры или градусы
    rest: 75,             // после любого визита никто не встаёт столько секунд: успеть вернуться к делу, с
    restGain: 0.3,        // насколько крепче
    again: 75,            // тот же человек не встаёт снова раньше, с
    wanted: { again: 20, ear: 1.6, same: 14 }, // задание ждёт именно его: встаёт охотнее и слышит лучше; вы в одной комнате — просыпается сам: столько пунктов в секунду
    wary: 90, waryK: 1.15, // не поверил — столько секунд косится
    crowd: 9,             // второй и третий присоединяются, если услышали не позже этого
    timeout: 14,          // застрял по дороге — визит всё равно идёт дальше
    show: { mia: 6, adult: 10 }, // «SANTA?!»: сколько длится, с
    vanish: 2,            // бубенцов за «а был ли Санта» — исчез, пока отвернулись; платят раз за человека
  },

  pay: {                  // бубенцы за «замри»
    base: 1,              // × стиль места
    first: 3,             // новая поза в каталог
    fresh: [1, 0.5, 0.2, 0], // то же место с тем же человеком: 1-й, 2-й, 3-й раз, дальше ноль
    dare: 0.5,            // +50% за дерзость
    decor: 0.08,          // +8% за каждое украшение на тебе
    crowd: 1,             // +100% за каждого лишнего зрителя
    huge: 0.25,           // огромный смешнее
    cheer: 2,             // опыта за бубенец
  },
  decor: { max: 6, fit: 0.05, fitMax: 0.2, runDrop: 0.02 }, // украшений на тебе; вера за штуку; потолок; шанс потерять за шаг бегом

  fit: {                  // поправки к вере
    decorHeld: 0.15, bitten: -0.25, milkBeard: -0.1, dogSack: -0.25, odd: -0.03, slim: -0.06, round: 0.05, dark: 0.1, groomed: 0.08, party: 0.05,
  },

  sack: { slow: 0.012, slowMax: 0.35, dump: 0.12, dumpMax: 1, lost: 12, lostFar: 7 },
                          // кг → медленнее; потолок; шум вывала за вещь; потолок; забытый подарок возвращается через столько секунд, если ты дальше стольких метров
  soot: { steps: 14, gap: 1.5 },  // после трубы: следов и метров между ними
  journal: [4, 8, 12],    // столько улик в журнале Мии — новая ловушка
  gift: { any: 1, right: 2, wrapped: 1 }, // звёзды: любой подарок; верный; плюс за упаковку
  clue: { see: 2.6, angle: 14, sec: 0.6 }, // разглядел улику: метры, градусы от центра взгляда, секунды
  bust: { snaps: 3 },     // третий снимок за ночь — выгоняют через трубу; платить за поимку нельзя: игрок решит, что так и надо
  lucky: 60,              // огурец на удачу, с
  slip: 60,               // лужа сохнет, с
  busyNear: 9,            // занятый человек не слышит ничего дальше стольких метров
  elves: {
    count: 10, half: 38, far: 17, // угол и дальность твоего взгляда: кого видишь, тот замер
    work: 12,             // секунд работы одного эльфа на игрушку
    moveSec: 2.6, stillSec: 1.2, // эльф двигается / переводит дух
    catch: 0.45,          // попался, если взгляд пришёл в движение и ты до этого не смотрел столько секунд
  },
  level: { base: 24, step: 10 }, // веселья до следующего уровня
  taskSlots: 3,
  bored: 10,              // столько секунд ничего не происходило — дом подкидывает случай сам (AMBIENT)
  morning: '6:00',
};

/* ───────── Люди ─────────
   ear — слух; doubt — множитель недоверия; beats — сколько раз посмотрит; style — цена его внимания; far — куда ходит;
   turns — что происходит при 1-м, 2-м … удачном визите: say — что сказал украшению, clue — выдал улику, key — оставил ключ, hang — повесил. */
export const PEOPLE = {
  mia: { name: ['Mia', 'Мия'], age: 9, home: ['mia', 1.4, 2.4], height: 1.3, ear: 1, doubt: 1.1, beats: 3, voice: 1.5, light: 'headlamp', kid: true,
    looks: 'прищур, выбитый зуб, пижама с динозаврами, фонарь от бабушки', habit: 'каждый час обходит ловушки и пишет в журнал',
    turns: [
      { hang: 'glass ball', say: ['Subject is six feet tall, squishy, and smells like cinnamon. Suspicious. But also… festive.', 'Объект: рост метр восемьдесят, мягкий, пахнет корицей. Подозрительно. Но празднично.'] },
      { hang: 'evidence tag', say: ["Nobody at school answers me. That's why I asked for two of them.", 'В школе мне никто не отвечает. Поэтому я просила две штуки.'], clue: 'mia-say' },
      { hang: 'dino sticker', say: ['If you were him, you could hear me on channel four.', 'Если бы ты был он, ты бы слышал меня на четвёртом канале.'] },
      { hang: 'paper star', say: ["Jake says you're not real. Jake also says pizza is a vegetable.", 'Джейк говорит, что тебя нет. Ещё Джейк говорит, что пицца — овощ.'] },
      { hang: 'friendship band', say: ["Okay, statue. You're the best listener in this house.", 'Ладно, статуя. Ты лучший слушатель в этом доме.'] }],
    bust: ['SANTA!!! Selfie! Nobody is EVER going to believe this.', 'САНТА!!! Селфи! Мне НИКТО никогда не поверит.'] },
  jake: { name: ['Jake', 'Джейк'], age: 16, home: ['jake', 12.2, 1.9], height: 1.78, ear: 0.4, doubt: 0.5, beats: 2, voice: 1.05, light: 'phone',
    looks: 'худи, наушники, волосы на один глаз', habit: 'в наушниках ходит к холодильнику и спорит с ним',
    turns: [
      { hang: 'hoodie string', say: ["Oh. We got a Santa. Cool. You didn't see the pizza.", 'О. У нас Санта. Круто. Ты не видел пиццу.'] },
      { hang: 'headphones', say: ["The radio amp's held together with gum. Don't tell Mia the song's for her.", 'Усилитель из радио держится на жвачке. Не говори Мие, что песня для неё.'], clue: 'jake-say' },
      { hang: 'guitar pick', say: ['You get it, man. You just… stand there. Respect.', 'Ты понимаешь. Просто… стоишь. Уважаю.'] },
      { hang: 'chip bag', say: ['Dude blinked. Nah. Too much soda.', 'Моргнул. Не. Просто много газировки.'] }],
    bust: ["AAAH— okay. Okay! I'm going to bed. Forever.", 'ААА— так. Так! Я спать. Навсегда.'] },
  greg: { name: ['Greg', 'Грег'], age: 44, home: ['living', 3, 10.9], height: 1.86, ear: 0.62, doubt: 0.6, beats: 2, voice: 0.8, light: 'phone',
    looks: 'щетина, клетчатая рубашка, отвёртка в кулаке', habit: 'спит в кресле над инструкцией; просыпается уверенным, что почти закончил',
    turns: [
      { hang: 'zip tie', say: ['Did I… buy this? …Yes. Yes, I bought this. Great deal.', 'Я это… купил? …Да. Да, купил. Отличная цена.'] },
      { hang: 'price tag', say: ["My wrist. One more little hex key and I'm calling a professional.", 'Запястье. Ещё один шестигранник — и зову профессионала.'], clue: 'greg-say' },
      { hang: 'spare washer', say: ["You and me, big guy. We hold this house up.", 'Мы с тобой, здоровяк. На нас всё держится.'] },
      { hang: 'work light', say: ['The box said "twenty minutes." The box is a liar.', 'На коробке было «двадцать минут». Коробка врёт.'] }],
    bust: ['HONEY! THE SANTA IS WARM!', 'ДОРОГАЯ! САНТА ТЁПЛЫЙ!'] },
  denise: { name: ['Denise', 'Дениз'], age: 43, home: ['parents', 14.7, 7.4], height: 1.7, ear: 1.15, doubt: 1.15, beats: 3, voice: 1.2, light: 'flashlight',
    looks: 'бигуди, халат, взгляд, от которого вещи сами встают на место', habit: 'слышит всё, кроме храпа Грега; поправляет всё, мимо чего прошла',
    turns: [
      { key: 'ring', when: 'keys', hang: 'key ring', say: ["Finally, somewhere to hang my keys. I lose these every single day.", 'Наконец-то есть куда повесить ключи. Теряю их каждый день.'] },
      { hang: 'dish towel', say: ["That pond's frozen solid. Twenty-seven years… I bet I'd fall on my butt.", 'Пруд встал намертво. Двадцать семь лет… Спорим, я сяду на попу.'], clue: 'denise-say' },
      { hang: 'velvet bow', say: ["Greg. Did you buy a six-foot Santa? …Greg. We talked about this.", 'Грег. Ты купил двухметрового Санту? …Грег. Мы же говорили.'] },
      { hang: 'reading glasses', say: ["You're crooked. There. Now you're crooked the other way.", 'Ты стоишь криво. Вот. Теперь криво в другую сторону.'] }],
    bust: ['GREG!!! VACUUM!!!', 'ГРЕГ!!! ПЫЛЕСОС!!!'] },
  walt: { name: ['Walt', 'Уолт'], age: 78, home: ['walt', 14, 9.8], height: 1.72, ear: 0.55, doubt: 0, beats: 2, voice: 0.9, light: 'candle lamp',
    looks: 'кардиган, усы щёткой, слуховой аппарат, искра в глазу', habit: 'встретил тебя в 1958-м; чай в час ночи; шахматная партия в одну сторону',
    turns: [
      { key: 'iron', when: 'walt', hang: 'iron key', say: ["Evening, sir. You're late. …I won't tell. Key's for the little door.", 'Добрый вечер, сэр. Опаздываете. …Я никому. Ключ — от маленькой двери.'] },
      { hang: 'radio pin', say: ["Ten years old, I asked for a tin rocket. Never mailed the letter. That's on me.", 'В десять лет я просил жестяную ракету. Письмо не отправил. Сам виноват.'], clue: 'walt-say' },
      { hang: 'candy', say: ['Ruth always left you two cookies. Said one was for your knees.', 'Рут всегда оставляла два печенья. Говорила, второе — для коленей.'] },
      { hang: 'medal', say: ['Same trick since fifty-eight. Still works. Beautiful.', 'Тот же фокус с пятьдесят восьмого. И работает. Красота.'] }],
    bust: ['', ''] },
  doug: { name: ['Doug', 'Даг'], age: 51, home: ['doug', 36, 10.6], height: 1.8, ear: 0.8, doubt: 1, beats: 2, voice: 0.95, light: 'spotlight', outside: true,
    looks: 'свитер с лампочками, фен для снега, медаль «1-е место»', habit: 'в полночь пересчитывает лампы; машет в окно, даже если там никого',
    turns: [
      { hang: 'ribbon', say: ["They got a SANTA? A six-footer?! Not on my watch. Not on MY lawn. …Actually, yes on my lawn.", 'У них САНТА? Двухметровый?! Только не при мне. Только не на МОЕЙ лужайке. …Хотя нет, как раз на моей.'] },
      { hang: 'light string', say: ["One night a year, people come over here. Then they go home.", 'Один вечер в году ко мне приходят люди. Потом они уходят домой.'], clue: 'doug-say' },
      { hang: 'gold medal', say: ['First place again. You want it? I have eleven.', 'Опять первое место. Хочешь? У меня одиннадцать.'] }],
    bust: ["THAT'S CHEATING! LIVE SANTAS ARE CATEGORY B!", 'ЭТО НЕЧЕСТНО! ЖИВЫЕ САНТЫ — ЭТО КАТЕГОРИЯ Б!'] },
};
/** Тебя везут: шутки по дороге, по одной раз в две секунды. */
export const RIDE = {
  greg: [['Doorframe. Sorry. Doorframe again.', 'Косяк. Извини. Ещё косяк.'], ['You are heavier than the box said.', 'На коробке ты был легче.'], ['Perfect. Nobody will look at you here. No offence.', 'Идеально. Тут на тебя никто не смотрит. Без обид.']],
  doug: [['Shhh. We are a team now.', 'Тс-с. Теперь мы команда.'], ['Mind the hedge. That hedge has won awards.', 'Осторожно, изгородь. У этой изгороди награды.'], ['There. Between the arch and the moon.', 'Вот. Между аркой и луной.']],
};
export const DOG = { id: 'biscuit', name: ['Biscuit', 'Бисквит'], home: ['foyer', 9.8, 6.2], speed: 3.4, hears: 45, bark: 0.3, loyal: 120, mass: 11 };
                                        // hears — шума у Бисквита, чтобы прибежал; bark — громкость; loyal — секунд молчит за угощение

/* ───────── Позы: где и чем ты притворяешься ─────────
   [id, зона, x, z, радиус, вера, стиль, реквизит, вера с ним, en, ru, что говорят en, ru]
   Без реквизита в позе — вера; с реквизитом нужной метки в руке — «вера с ним». Стиль 1–4: насколько смешно и дорого. */
export const SPOTS = [
  ['tree', 'living', 5.4, 7.2, 2.1, 1, 1, null, 1, 'Six-Foot Ornament', 'Украшение 180 см', 'Honey, did you buy a six-foot Santa?', 'Дорогой, ты купил Санту в человеческий рост?'],
  ['mantel', 'living', 1.3, 8, 1.4, 1, 1, 'poker', 1, 'Fireplace Guard', 'Каминный страж', 'He really guards the stockings. I feel safer.', 'И правда сторожит чулки. Мне спокойнее.'],
  ['dad-two', 'living', 3.9, 11.2, 0.8, 0.4, 3, 'blanket', 0.92, 'Second Dad', 'Второй папа', 'There are… two of him. One snores better.', 'Их… двое. Один храпит лучше.'],
  ['doorman', 'foyer', 7.2, 6.4, 0.8, 0.6, 2, 'bell', 0.95, 'The Doorman', 'Швейцар', 'Good evening to you too.', 'И вам добрый вечер.'],
  ['coat-rack', 'foyer', 9.1, 11, 0.9, 0.45, 3, 'coat', 0.95, 'Coat Rack', 'Вешалка', 'Oh good, more hooks.', 'О, ещё крючки.'],
  ['uncle', 'dining', 2, 0.9, 1.1, 0.4, 3, 'plate', 0.92, 'Uncle Nobody Invited', 'Дядя, которого не звали', 'Is that… your side of the family?', 'Это… с твоей стороны родня?'],
  ['ginger-guard', 'dining', 5, 2.6, 0.9, 0.45, 2, 'candy', 0.95, 'Gingerbread Security', 'Охрана пряника', 'Finally. Jake keeps eating the porch.', 'Наконец-то. Джейк вечно съедает крыльцо.'],
  ['fridge-light', 'kitchen', 6.7, 1.3, 0.9, 0.35, 4, 'milk', 0.9, 'Fridge Light Theatre', 'Театр холодильника', "I'm not even going to ask.", 'Я даже спрашивать не буду.'],
  ['cookie-jar', 'kitchen', 10.9, 1.2, 0.9, 0.3, 3, 'cookiejar', 0.92, 'Cookie Jar, Large', 'Банка для печенья, большая', 'It moos. Of course it moos.', 'Оно мычит. Конечно, мычит.'],
  ['mascot', 'pantry', 14.6, 0.9, 1, 0.25, 3, 'cereal', 0.92, 'Family Size', 'Семейная упаковка', 'We need to stop buying in bulk.', 'Пора прекращать закупаться оптом.'],
  ['drying-rack', 'mudroom', 13.6, 3.4, 1, 0.4, 2, 'laundry', 0.92, 'Drying Rack', 'Сушилка', "Those are Greg's. Those are… also Greg's.", 'Это Грега. И это… тоже Грега.'],
  ['old-friends', 'walt', 13, 7.6, 1.4, 0.7, 2, null, 0.7, 'Old Friends', 'Старые друзья', 'Evening, sir.', 'Добрый вечер, сэр.'],
  ['roadside', 'garage', 22, 10, 1.1, 0.5, 3, 'tire', 0.93, 'Roadside Attraction', 'Придорожная статуя', 'Fill her up, I guess.', 'Ну… полный бак.'],
  ['banister-swag', 'balcony', 3, 4.6, 1, 0.5, 2, 'garland', 0.95, 'Banister Swag', 'Часть перил', 'Bold garland choice.', 'Смелая гирлянда.'],
  ['night-cracker', 'landing', 9.4, 8.8, 0.9, 0.45, 2, 'broom', 0.92, 'Night Nutcracker', 'Ночной щелкунчик', 'The set comes with a big one?', 'В наборе был большой?'],
  ['plushie', 'mia', 1.2, 3.2, 0.9, 0.25, 4, 'plush', 0.92, 'Plushie, XXL', 'Плюшевый, XXL', "I don't own that one. …I do now.", 'Такого у меня нет. …Теперь есть.'],
  ['towel-rack', 'bath', 8.3, 1.2, 0.9, 0.05, 4, 'towel', 0.92, 'Towel Rack', 'Вешалка для полотенец', 'Warm towels. Fancy.', 'Подогрев полотенец. Шикарно.'],
  ['shower', 'bath', 6.4, 1.4, 0.8, 0, 4, 'shampoo', 0.85, 'Shower Santa', 'Санта в душе', 'I am still asleep. I am still asleep.', 'Я ещё сплю. Я ещё сплю.'],
  ['bedding', 'linen', 9.9, 1.6, 0.9, 0.2, 2, 'pillow', 0.92, 'Spare Bedding', 'Запасная постель', 'Guest mattress looks lumpy.', 'Гостевой матрас какой-то комковатый.'],
  ['merch', 'jake', 14.9, 3.8, 1, 0.2, 4, 'guitar', 0.92, 'Merch Stand', 'Стенд с мерчем', 'Is that… tour merch?', 'Это… мерч с тура?'],
  ['dry-clean', 'parents', 12.6, 10.6, 1, 0.1, 4, 'suit', 0.9, 'Dry Cleaning', 'Из химчистки', "They even pressed the belly.", 'Они и живот отпарили.'],
  ['misc-box', 'attic', 12.2, 4.6, 1.1, 0.7, 2, 'hat', 0.95, 'Box Labelled MISC', 'Коробка «РАЗНОЕ»', 'We have to get rid of some of this stuff.', 'Надо уже что-то отсюда выкинуть.'],
  ['plumber', 'boiler', 2.3, 1.6, 1, 0.2, 3, 'wrench', 0.9, 'Emergency Plumber', 'Аварийный сантехник', 'At this hour? What do we owe you?', 'В такой час? Сколько мы вам должны?'],
  ['safety', 'workshop', 3.8, 5, 1, 0.35, 2, 'goggles', 0.92, 'Safety First', 'Техника безопасности', 'Three days without an accident. Sure.', 'Три дня без происшествий. Ну да.'],
  ['before', 'gym', 9.4, 10.8, 1.1, 0.2, 3, 'dumbbell', 0.9, 'The Before Picture', 'Фото «до»', 'Honestly? Motivating.', 'Если честно — мотивирует.'],
  ['wrong-holiday', 'cellar', 6.8, 1.6, 1, 0.3, 3, 'pumpkin', 0.92, 'Wrong Holiday', 'Не тот праздник', 'We really need labels.', 'Надо подписывать коробки.'],
  ['one-of-guys', 'front', 1.6, 16.6, 2.6, 1, 2, null, 1, 'One of the Guys', 'Один из наших', 'Six inflatables. I could swear it was five.', 'Шесть надувных. Могу поклясться, было пять.'],
  ['mailbox-xl', 'street', 9.8, 22.9, 1, 0.45, 3, 'letter', 0.92, 'Special Edition Mailbox', 'Почтовый ящик, особая серия', 'Postage is out of control.', 'Почта совсем с ума сошла.'],
  ['snow-cousin', 'back', 2.6, -6, 1.3, 0.75, 2, 'carrot', 0.97, "Snowman's Cousin", 'Кузен снеговика', 'That one has been eating.', 'Этот явно не голодал.'],
  ['beware', 'back', 5.9, -2.6, 1, 0.4, 3, 'bowl', 0.92, 'Beware of Santa', 'Осторожно, злой Санта', 'Great. He got himself a guard.', 'Отлично. Пёс завёл себе охрану.'],
  ['stolen-goods', 'doug', 37.6, 16.6, 2, 0.9, 3, null, 0.9, 'Stolen Goods', 'Краденое', 'He looks better here. Everything does.', 'Тут он смотрится лучше. Тут всё лучше.'],
  ['seventh-pin', 'pond', -7.6, -10.4, 1.4, 0.4, 3, 'snowball', 0.92, 'Seventh Pin', 'Седьмая кегля', 'I count seven. I need sleep.', 'Насчитал семь. Пора спать.'],
  ['exhibit-a', 'treehouse', 17.8, -11, 1.2, 0.2, 4, 'map', 0.88, 'Exhibit A', 'Экспонат А', 'Wait. WAIT. …Did I make this?', 'Стоп. СТОП. …Это я сделала?'],
].map(([id, zone, x, z, r, fit, style, prop, fitProp, en, ru, lineEn, lineRu]) => ({ id, zone, x, z, r, fit, style, prop, fitProp, name: [en, ru], line: [lineEn, lineRu] }));

/* ───────── Подарки ─────────
   Четыре силуэта на промокшем письме, верный один. from: sack — уже в мешке, bench — собрать на верстаке, pole — сделали эльфы.
   Утром — снимок: свой на каждый из четырёх и на уголь. */
export const GIFTS = {
  mia: { truth: 'walkies', spots: ['pillow-mia', 'desk-mia', 'stocking-1', 'under-tree'], letter: ['…so that somebody would answer.', '…чтобы кто-нибудь ответил.'], options: {
    walkies: ['bench', 'Walkie-talkie set', 'Пара раций', 'Mia on the roof at 6 a.m.: "Come in, North Pole." Jake, from his bed: "Go for Jake."', 'Мия на крыше в шесть утра: «Полюс, приём». Джейк из кровати: «Джейк на связи».'],
    telescope: ['pole', 'Telescope', 'Телескоп', 'She already owns one. Now she sees twice as much of nobody.', 'Один уже есть. Теперь она вдвое лучше видит, что рядом никого.'],
    kit: ['sack', 'Detective kit', 'Набор сыщика', 'Fingerprinted the whole family before breakfast. Dad is a suspect.', 'Сняла отпечатки у всей семьи до завтрака. Папа под подозрением.'],
    diary: ['sack', 'Diary with a lock', 'Дневник с замком', 'Day one: "Dear diary, you do not answer either."', 'Запись первая: «Дорогой дневник, ты тоже не отвечаешь».'] } },
  jake: { truth: 'amp', spots: ['desk-jake', 'bed-jake', 'stocking-2', 'under-tree'], letter: ['…LOUDER. (not from Jake)', '…ГРОМЧЕ. (не от Джейка)'], options: {
    amp: ['bench', 'Guitar amp', 'Гитарный усилитель', 'He played it at 6:04. By 6:05 the whole street knew the song was for Mia.', 'Он включил его в 6:04. К 6:05 вся улица знала, что песня — для Мии.'],
    headset: ['sack', 'Gaming headset', 'Игровая гарнитура', 'He has not heard a word since. He seems happy?', 'С тех пор не слышал ни слова. Вроде счастлив?'],
    skateboard: ['pole', 'Skateboard', 'Скейтборд', 'There is already one in the garage. It is Dad’s now. Dad is in the snow.', 'Один уже был в гараже. Теперь он папин. Папа в сугробе.'],
    alarm: ['sack', 'Alarm clock', 'Будильник', 'Rang at 7. Now lives on the garage roof.', 'Прозвенел в семь. Теперь живёт на крыше гаража.'] } },
  greg: { truth: 'driver', spots: ['lap-greg', 'toolbox', 'stocking-3', 'under-tree'], letter: ['…anything but another hex key.', '…что угодно, только не шестигранник.'], options: {
    driver: ['sack', 'Cordless screwdriver', 'Аккумуляторная отвёртка', 'He has tightened every screw in the house. Nobody can open the pantry.', 'Он подтянул все винты в доме. Кладовая больше не открывается.'],
    slippers: ['sack', 'Slippers', 'Тапочки', 'Asleep in them before the wrapping hit the floor.', 'Уснул в них раньше, чем бумага долетела до пола.'],
    puzzle: ['pole', '5000-piece puzzle', 'Пазл на 5000 деталей', 'He opened the box, saw the pieces, and quietly closed the box.', 'Открыл коробку, увидел детали и тихо закрыл коробку.'],
    helmet: ['bench', 'Helmet', 'Каска', 'Offended for one minute. Then the shelf fell.', 'Обижался минуту. Потом упала полка.'] } },
  denise: { truth: 'skates', spots: ['vanity', 'mudroom-hook', 'stocking-4', 'under-tree'], letter: ['…like in 1999.', '…как в 1999-м.'], options: {
    skates: ['pole', 'Figure skates', 'Фигурные коньки', 'Dawn, the pond. She fell twice and laughed three times.', 'Рассвет, пруд. Упала дважды, рассмеялась трижды.'],
    earplugs: ['sack', 'Earplugs', 'Беруши', 'She can finally hear nothing. She does not trust it.', 'Наконец-то тишина. Она ей не верит.'],
    cookbook: ['sack', 'Cookbook', 'Поваренная книга', '"Thank you," said Denise, in the voice.', '«Спасибо», — сказала Дениз тем самым голосом.'],
    vase: ['bench', 'Vase', 'Ваза', 'Biscuit gave it eleven minutes.', 'Бисквит дал ей одиннадцать минут.'] } },
  walt: { truth: 'rocket', spots: ['nightstand-walt', 'radio-desk', 'stocking-5', 'under-tree'], letter: ['…red. With fins.', '…красную. С крыльями.'], options: {
    rocket: ['bench', 'Tin rocket', 'Жестяная ракета', 'He is seventy-eight. He made the whoosh sound. All morning.', 'Ему семьдесят восемь. Он всё утро делал «вжух».'],
    rod: ['sack', 'Fishing rod', 'Удочка', 'Caught a boot in the pond. Named it Gerald.', 'Поймал в пруду ботинок. Назвал его Джеральд.'],
    radio: ['pole', 'New radio', 'Новое радио', '"Too clear," said Walt. "I like the crackle."', '«Слишком чисто, — сказал Уолт. — Я люблю треск».'],
    blanket: ['sack', 'Heated blanket', 'Плед с подогревом', 'Biscuit loves it. Walt gets a corner.', 'Бисквит в восторге. Уолту достался угол.'] } },
  biscuit: { truth: 'quack', spots: ['dog-bed', 'dog-house', 'under-tree'], letter: ['(a paw print, and drool)', '(отпечаток лапы и слюни)'], options: {
    quack: ['pole', 'Rubber duck', 'Резиновая утка', 'Squeak. Squeak. Squeak. The household has not slept. Biscuit is reunited.', 'Пищит. Пищит. Пищит. Дом не спит. Бисквит снова с другом.'],
    sweater: ['bench', 'Dog sweater', 'Свитер для собаки', 'He looks great and hates everyone.', 'Выглядит отлично, ненавидит всех.'],
    bone: ['sack', 'Giant bone', 'Огромная кость', 'Buried. In the couch.', 'Закопана. В диван.'],
    ball: ['sack', 'Ball launcher', 'Мячемёт', 'He watched it launch. He looked at Greg. Greg fetched.', 'Посмотрел, как мяч улетел. Посмотрел на Грега. Грег принёс.'] } },
  doug: { truth: 'invite', spots: ['doug-porch', 'doug-mailbox'], letter: ['(no letter. Just a wish list for the electric company.)', '(письма нет. Только список желаний для электросети.)'], options: {
    invite: ['bench', 'Dinner invitation', 'Приглашение на ужин', 'Doug, at your table, in the light-up sweater. Plugged in. Beaming.', 'Даг за вашим столом, в свитере с лампочками. Включён в розетку. Сияет.'],
    megabulb: ['pole', 'Mega bulb', 'Мегалампа', 'First place. Again. Alone. Again.', 'Первое место. Снова. Один. Снова.'],
    cord: ['sack', 'Extension cord', 'Удлинитель', '"Is this… a hint?" It was a hint.', '«Это… намёк?» Это был намёк.'],
    earmuffs: ['sack', 'Earmuffs', 'Наушники от холода', 'Now he cannot hear nobody calling.', 'Теперь он не слышит, что никто не звонит.'] } },
  pip: { truth: 'beach', spots: ['pip-desk', 'pip-bunk'], letter: ['Request #214: pending.', 'Заявление № 214: на рассмотрении.'], options: {
    beach: ['sack', 'Beach vacation', 'Отпуск на пляже', 'Pip under an umbrella, in full winter uniform, crying happy tears into a coconut.', 'Пип под зонтиком, в полной зимней форме, плачет от счастья в кокос.'],
    mic: ['pole', 'New headset', 'Новая гарнитура', 'Now you can hear him breathe. Constantly.', 'Теперь слышно, как он дышит. Всегда.'],
    ladder: ['bench', 'Step stool', 'Табуретка', '"Is this about my height?" It was about his height.', '«Это про мой рост?» Это было про его рост.'],
    mug: ['sack', '"#2 Boss" mug', 'Кружка «Босс № 2»', 'He drinks from it while looking directly at you.', 'Пьёт из неё, глядя тебе прямо в глаза.'] } },
};
export const COAL_PHOTO = {
  mia: ['Dusted it for prints. Framed it. Best evidence yet.', 'Сняла отпечатки. Вставила в рамку. Лучшая улика за три года.'],
  jake: ['He says it is "metal". He sleeps with it.', 'Говорит, это «металл». Спит с ним.'],
  greg: ['Used it to prop up the bike. It fits perfectly.', 'Подложил под велосипед. Подошло идеально.'],
  denise: ['She set it on the mantel. Facing Greg.', 'Поставила на камин. Лицом к Грегу.'],
  walt: ['Laughed for ten minutes. "You remembered fifty-eight!"', 'Смеялся десять минут. «Вы помните пятьдесят восьмой!»'],
  biscuit: ['Ate it. He is fine. He is now a grey dog.', 'Съел. С ним всё хорошо. Теперь он серый пёс.'],
  doug: ['He put forty lights on it. It won.', 'Повесил на него сорок лампочек. Уголь победил.'],
  pip: ['Filed it. In triplicate.', 'Подшил к делу. В трёх экземплярах.'],
};

/* Улики по комнатам: [id, кто, вещь, к каким подаркам склоняет, en, ru]. Пять на человека; одна из них ложный след.
   Проверено симулятором: любые три из пяти указывают на верный подарок, одна или две — ещё нет. */
export const CLUES = [
  ['mia-walkie', 'mia', 'walkie', { walkies: 1, telescope: 1 }, 'One walkie-talkie. One.', 'Рация. Одна.'],
  ['mia-frame', 'mia', 'frame-school', { walkies: 1, diary: 1 }, 'Class photo. She stands a little apart.', 'Фото класса. Мия стоит чуть в стороне.'],
  ['mia-shell', 'mia', 'walkie-2', { walkies: 1 }, 'The second walkie. Empty inside.', 'Вторая рация. Внутри пусто.'],
  ['mia-mag', 'mia', 'magnifier', { kit: 1 }, 'Magnifier, worn smooth. She loves this stuff. She also has all of it.', 'Лупа, затёртая до блеска. Она это любит. Но всё уже есть.'],
  ['mia-say', 'mia', null, { walkies: 1 }, '"That is why I asked for two of them."', '«Поэтому я просила две штуки».'],
  ['jake-amp', 'jake', 'amp-radio', { amp: 1, headset: 1 }, 'A radio turned into an amp. Mostly tape.', 'Радио, переделанное в усилитель. В основном из скотча.'],
  ['jake-guitar', 'jake', 'guitar', { amp: 1, alarm: 1 }, 'A guitar nobody can hear past the door.', 'Гитара, которую не слышно дальше двери.'],
  ['jake-poster', 'jake', 'jake-poster', { amp: 1 }, 'School concert, one seat marked "M."', 'Школьный концерт, одно место подписано «М.»'],
  ['jake-shoe', 'jake', 'sneaker', { skateboard: 1 }, 'Skate shoes. Never touched a skateboard.', 'Кеды для скейта. Скейта не видели.'],
  ['jake-say', 'jake', null, { amp: 1 }, '"The amp is held together with gum."', '«Усилитель держится на жвачке».'],
  ['greg-manual', 'greg', 'manual', { driver: 1, puzzle: 1 }, 'The manual. Forty steps, all by hand. All crossed out.', 'Инструкция. Сорок шагов, все вручную. Все зачёркнуты.'],
  ['greg-wrench', 'greg', 'wrench-greg', { driver: 1, helmet: 1 }, 'Wrench with a bandage on the handle. Greg-sized.', 'Ключ с пластырем на ручке. Размер — Грег.'],
  ['greg-box', 'greg', 'screwbox', { driver: 1 }, 'Two hundred screws. A note: "MONDAY."', 'Двести винтов. Записка: «В ПОНЕДЕЛЬНИК».'],
  ['greg-slip', 'greg', 'slippers', { slippers: 1 }, 'Slippers. New. Tags on. He likes his boots.', 'Тапки. Новые, с биркой. Он любит ботинки.'],
  ['greg-say', 'greg', null, { driver: 1 }, '"One more little hex key…"', '«Ещё один шестигранник…»'],
  ['denise-trophy', 'denise', 'skate-trophy', { skates: 1, vase: 1 }, 'Winter Cup 1999. Used as a hair-tie holder.', 'Зимний кубок 1999. Теперь держит резинки для волос.'],
  ['denise-old', 'denise', 'skates-old', { skates: 1, cookbook: 1 }, 'Old skates, torn lace, polished blade.', 'Старые коньки: шнурок порван, лезвие начищено.'],
  ['denise-frame', 'denise', 'frame-wedding', { skates: 1 }, 'Denise and Greg on the ice. She is holding him up.', 'Дениз и Грег на льду. Она держит, он падает.'],
  ['denise-alarm', 'denise', 'alarm-clock', { earplugs: 1 }, 'Alarm clock with a dent. Third one this year.', 'Будильник с вмятиной. Третий за год.'],
  ['denise-say', 'denise', null, { skates: 1 }, '"That pond is frozen solid…"', '«Пруд встал намертво…»'],
  ['walt-drawing', 'walt', 'rocket-drawing', { rocket: 1, radio: 1 }, 'A rocket, a boy, "1958".', 'Ракета, мальчик, «1958».'],
  ['walt-stand', 'walt', 'rocket-ring', { rocket: 1, rod: 1 }, 'An empty stand. The label says "rocket".', 'Пустая подставка. Подпись: «ракета».'],
  ['walt-letter', 'walt', 'letter-1958', { rocket: 1 }, 'The letter he never mailed.', 'Письмо, которое он не отправил.'],
  ['walt-quilt', 'walt', 'quilt', { blanket: 1 }, 'A quilt with a red velvet patch. He needs no other.', 'Одеяло с красным лоскутом. Другого ему не надо.'],
  ['walt-say', 'walt', null, { rocket: 1 }, '"I asked for a tin rocket."', '«Я просил жестяную ракету».'],
  ['dog-grave', 'biscuit', 'mr-quack', { quack: 1, ball: 1 }, 'What is left of Mr. Quack. A small sign: FRIEND.', 'Всё, что осталось от мистера Кряка. Табличка: «ДРУГ».'],
  ['dog-duck', 'biscuit', 'duck', { quack: 1, bone: 1 }, 'Bath duck. Tooth marks. Gentle ones.', 'Утка из ванной. Следы зубов. Нежные.'],
  ['dog-house', 'biscuit', 'dog-house', { quack: 1 }, 'A dent in the straw, exactly duck-sized.', 'Вмятина в соломе размером ровно с утку.'],
  ['dog-hanger', 'biscuit', 'leash', { sweater: 1 }, 'Leash with a bow. Someone dresses this dog.', 'Поводок с бантом. Кто-то наряжает этого пса.'],
  ['dog-bowl', 'biscuit', 'dog-bowl', { quack: 1 }, 'A duck is painted on the bowl. Licked half off.', 'На миске нарисована утка. Наполовину слизана.'],
  ['doug-plates', 'doug', 'doug-window', { invite: 1, earmuffs: 1 }, 'Table set for two. One chair.', 'Стол накрыт на двоих. Стул один.'],
  ['doug-card', 'doug', 'doug-card', { invite: 1, cord: 1 }, 'A card for the neighbours. Signed. Never delivered.', 'Открытка соседям. Подписана. Не отдана.'],
  ['doug-1987', 'doug', 'box-1987', { invite: 1 }, '1987: Doug and Greg, one sled, both screaming.', '1987: Даг и Грег, одни санки, оба орут.'],
  ['doug-pliers', 'doug', 'doug-pliers', { megabulb: 1 }, 'Pliers, monogram D.P. So it was him.', 'Кусачки, монограмма D.P. Значит, это он.'],
  ['doug-say', 'doug', null, { invite: 1 }, '"Then they go home."', '«Потом они уходят домой».'],
  ['pip-memo', 'pip', 'elf-memo', { beach: 1, mug: 1 }, 'Vacation request no. 214. Coffee ring from 1996.', 'Заявление на отпуск № 214. След от кружки, 1996 год.'],
  ['pip-brochure', 'pip', 'brochure', { beach: 1, ladder: 1 }, 'A beach brochure, read to shreds.', 'Проспект «ПЛЯЖ», зачитан до дыр.'],
  ['pip-case', 'pip', 'bunk-tunnel', { beach: 1 }, 'A packed suitcase. Swim fins, size zero.', 'Собранный чемодан. Ласты нулевого размера.'],
  ['pip-headset', 'pip', 'headset', { mic: 1 }, 'His voice in the headset: "Say again?" He likes saying it.', 'Его голос в наушнике: «Повторите?» Ему нравится это говорить.'],
  ['pip-stamp', 'pip', 'stamp', { beach: 1 }, 'Stamped on his own hand: NICE. Hopeful.', 'Печать «ХОРОШИЙ» на его собственной руке. С надеждой.'],
].map(([id, who, thing, points, en, ru]) => ({ id, who, thing, points, text: [en, ru] }));

/* ───────── Задания ─────────
   type: go — дойти или залезть · collect — собрать N · use — использовать вещь · timed — на время · deliver — принести · freeze — замереть.
   on — событие; m — какие поля должны совпасть (список — любой из); min — не меньше; distinct — считать разные; past — засчитать сделанное раньше;
   size — задание требует этого живота (0 стройный, 1 круглый, 2 огромный). at — куда ведёт маркер: вещь, цель, зона или поза. */
const T = (ch, id, type, reward, title, desc, at, on, m, o = {}) => ({ ch, id, type, reward, title, desc, at, on, m, ...o });
export const TASKS = [
  // ── Глава 1. Дом спит (почти) ──
  T(1, 'stuck', 'timed', 3, ['Stuck Happens', 'Бывает, застрял'], ['Wiggle left and right to get out of the chimney', 'Раскачайся влево-вправо и вылети из трубы'], 'chimney-top', 'game.win', { id: 'chimney' }),
  T(1, 'first', 'deliver', 3, ['Special Delivery', 'Доставка на дом'], ['Put the first present under the tree', 'Положи первый подарок под ёлку'], 'under-tree', 'act', { verb: 'place', id: 'parcel-first', target: 'under-tree' }),
  T(1, 'crunch', 'use', 2, ['This Is Not a Drill', 'Это не учения'], ['Eat the cookie by the fireplace', 'Съешь печенье у камина'], 'cookie-1', 'act', { verb: 'eat', id: ['cookie-1', 'cookie-2'] }),
  T(1, 'statue', 'freeze', 4, ['You Are a Decoration', 'Ты — украшение'], ['Light in your face? Stop moving', 'Посветили в лицо? Не шевелись'], 'tree', 'visit.ok', { who: 'mia' }),
  T(1, 'stockings', 'deliver', 5, ['Stocking Stuffer', 'Чулки по росту'], ['Put a candy cane in 3 stockings', 'Положи леденцы в 3 чулка'], 'stocking-1', 'act', { verb: 'place', tag: 'candy', target: ['stocking-1', 'stocking-2', 'stocking-3', 'stocking-4', 'stocking-5'] }, { count: 3, distinct: 'target' }),
  T(1, 'couch', 'use', 4, ['Belly First', 'Животом вперёд'], ['Push the couch off the train switch', 'Сдвинь животом диван: под ним стрелка от поезда'], 'couch', 'act', { verb: 'push', id: 'couch', size: 1 }, { size: 1 }),
  T(1, 'train', 'timed', 6, ['Tiny Commute', 'Мелкие перевозки'], ['Drive 3 loads around the tree', 'Провези 3 груза вокруг ёлки'], 'train', 'game.win', { id: 'train' }, { requires: ['couch'] }),
  T(1, 'milk', 'use', 3, ['Milk Run', 'Молочный рейс'], ['Drink the milk while the house is quiet', 'Выпей молоко, пока в доме тихо'], 'milk-carton', 'act', { verb: 'eat', tag: 'milk', quiet: true }),
  T(1, 'globe', 'use', 3, ['Shake It Off', 'Встряхнись'], ['Shake the snow globe: the house is good as new', 'Встряхни снежный шар: дом снова как новый'], 'snow-globe', 'act', { verb: 'use', id: 'snow-globe' }),
  T(1, 'letters', 'collect', 5, ['Soggy Mail', 'Промокшая почта'], ['Find 3 soggy letters', 'Найди 3 промокших письма'], 'letter-jake', 'act', { verb: 'grab', tag: 'letter' }, { count: 3, distinct: 'id', past: true, list: ['letter-jake', 'letter-mia', 'letter-walt'] }),
  T(1, 'ninja', 'go', 4, ['The Floor Is Loud', 'Пол — это громко'], ['Get upstairs without waking the house', 'Поднимись на второй этаж, пока шкала тихая'], 'landing', 'act', { verb: 'enter', zone: 'landing', quiet: true }),
  T(1, 'traps', 'collect', 6, ['No Bells Tonight', 'Сегодня без звона'], ["Disarm Mia's 4 traps", 'Обезвредь 4 ловушки Мии'], 'bell-string-2', 'act', { verb: 'use', id: ['bell-string-1', 'bell-string-2', 'bell-string-3', 'mia-monitor'] }, { count: 4, distinct: 'id', past: true }),
  T(1, 'goodboy', 'deliver', 5, ['Good Boy', 'Хороший мальчик'], ['Carry Biscuit outside in the sack', 'Вынеси Бисквита во двор в мешке'], 'dog-house', 'act', { verb: 'sackout', id: 'biscuit', out: true }),
  T(1, 'clues-mia', 'collect', 5, ['Detective Claus', 'Детектив Клаус'], ["Look at 2 clues about Mia's wish", 'Рассмотри 2 улики: чего хочет Мия'], 'walkie', 'clue', { who: 'mia' }, { count: 2, distinct: 'id', past: true }),
  T(1, 'cookies', 'collect', 5, ['Cookie Protocol', 'Печенный протокол'], ['Eat 4 more cookies. It is policy', 'Съешь ещё 4 печенья. Так положено'], 'cookie-3', 'act', { verb: 'eat', tag: 'cookie' }, { count: 4 }),
  T(1, 'scale', 'use', 5, ['One at a Time, Please', 'По одному, пожалуйста'], ['Step on the talking scale at full size', 'Встань на говорящие весы огромным'], 'scale', 'act', { verb: 'use', id: 'scale', size: 2 }, { size: 2 }),
  T(1, 'gift-mia', 'deliver', 8, ['Case Closed', 'Дело закрыто'], ['Leave Mia a present where she will find it', 'Положи Мие подарок туда, где найдёт'], 'desk-mia', 'gift', { who: 'mia' }, { past: true, requires: ['clues-mia'] }),
  T(1, 'boss', 'go', 5, ['Boss Level', 'Уровень «Босс»'], ['Dive into the garage freezer', 'Нырни в морозильный ларь в гараже'], 'freezer-lid', 'act', { verb: 'enter', zone: 'plaza' }, { requires: ['gift-mia'] }),
  // ── Глава 2. Ты тут начальник ──
  T(2, 'lookaway', 'use', 6, ["Don't Look Now", 'Не смотри'], ['Start the belt, look away: elves only work unwatched. 5 toys', 'Включи конвейер и отвернись: при тебе эльфы не работают. 5 игрушек'], 'conveyor-switch', 'toy.made', {}, { count: 5, requires: ['boss'] }),
  T(2, 'caught', 'timed', 6, ['Caught Red-Mittened', 'С поличным'], ['Turn fast and catch 4 elves moving in 60 s', 'Резко обернись: поймай 4 эльфов в движении за 60 с'], 'factory', 'elf.caught', {}, { count: 4, time: 60, requires: ['boss'] }),
  T(2, 'rejects', 'collect', 5, ['Quality, Allegedly', 'Якобы качество'], ['Throw 5 wrong toys off the pile', 'Выкинь 5 неправильных игрушек'], 'toy-pile', 'act', { verb: 'grab', tag: 'reject' }, { count: 5, distinct: 'id', past: true, requires: ['boss'] }),
  T(2, 'sort', 'timed', 7, ["You've Got Mail", 'Вам письмо'], ['Sort 12 letters in 45 seconds', 'Разложи 12 писем за 45 секунд'], 'sorter', 'game.win', { id: 'sort' }, { requires: ['boss'] }),
  T(2, 'plug', 'use', 5, ['Return to Sender', 'Вернуть отправителю'], ['Plug the mail chute with your belly', 'Заткни животом почтовую трубу'], 'mail-chute', 'act', { verb: 'push', id: 'mail-chute', size: 1 }, { size: 1, requires: ['boss'] }),
  T(2, 'tasting', 'use', 6, ['Tested on Santa', 'Проверено на Санте'], ['Taste until Mrs. Claus is proud of you: full size', 'Дегустируй, пока миссис Клаус не будет довольна: до огромного'], 'tasting', 'act', { verb: 'use', id: 'scale-mrs', size: 2 }, { size: 2, requires: ['boss'] }),
  T(2, 'wrapstar', 'timed', 6, ['Wrap Star', 'Рэп-звезда'], ['Wrap a box. Tape, not hugs', 'Заверни коробку. Скотчем, не объятиями'], 'wrap-table', 'game.win', { id: 'wrap' }, { requires: ['boss'] }),
  // ── Глава 3. Полночный перекус ──
  T(3, 'fridge', 'freeze', 7, ['Fridge Light Theatre', 'Театр холодильника'], ['Freeze for Jake in the kitchen', 'Замри перед Джейком на кухне'], 'fridge-light', 'visit.ok', { who: 'jake', zone: 'kitchen' }, { requires: ['boss'] }),
  T(3, 'bike', 'timed', 8, ['Some Assembly Required', 'Требуется сборка'], ["Build the bike. Step 4 is upside down", 'Собери велосипед. Шаг 4 нарисован вверх ногами'], 'bike-kit', 'game.win', { id: 'bike' }, { requires: ['boss'] }),
  T(3, 'gift-greg', 'deliver', 8, ['Hex Education', 'Прощай, шестигранник'], ['Work out what Greg wants and leave it', 'Пойми, чего хочет Грег, и положи подарок'], 'lap-greg', 'gift', { who: 'greg' }, { past: true, requires: ['boss'] }),
  T(3, 'burn', 'timed', 6, ['Burn, Baby, Burn', 'Жги, малыш'], ['Pedal yourself slim', 'Крути педали, пока не станешь стройным'], 'exercise-bike', 'act', { verb: 'slimmed', id: 'exercise-bike' }, { requires: ['boss'] }),
  T(3, 'flap', 'go', 5, ['Flap Happy', 'Дверца счастья'], ['Leave through the pet door. Slim only', 'Выйди через собачью дверцу. Только стройным'], 'pet-flap', 'act', { verb: 'pass', id: 'pet-flap', size: 0 }, { size: 0, requires: ['boss'] }),
  T(3, 'keys', 'freeze', 7, ['Key Grip', 'Ключевая фигура'], ['Let Denise hang her keys on you', 'Пусть Дениз повесит на тебя ключи'], 'night-cracker', 'visit.key', { key: 'ring' }, { requires: ['boss'] }),
  T(3, 'snowballs', 'timed', 6, ["Snowball's Chance", 'Шанс снежка'], ['Hit the inflatables 10 times in 45 s', 'Попади в надувных 10 раз за 45 с'], 'infl-santa', 'game.win', { id: 'snowballs' }, { requires: ['boss'] }),
  T(3, 'garland', 'timed', 7, ['Lightbulb Moment', 'Озарение'], ['Find the one dead bulb', 'Найди одну мёртвую лампу'], 'garland-box', 'game.win', { id: 'garland' }, { requires: ['boss'] }),
  T(3, 'power', 'use', 6, ['Let There Be Greg', 'Да будет Грег'], ['The street went dark. Flip the breaker in the basement', 'Улица погасла. Включи щиток в подвале'], 'breaker', 'act', { verb: 'use', id: 'breaker' }, { requires: ['garland'], start: 'blackout' }),
  T(3, 'turkey', 'deliver', 6, ['Bird Is the Word', 'Дело о птице'], ['Get the frozen turkey into the oven', 'Донеси мороженую индейку до духовки'], 'oven', 'act', { verb: 'place', id: 'turkey-frozen', target: 'oven' }, { requires: ['boss'] }),
  T(3, 'ginger', 'deliver', 7, ['Gingerbread Realtor', 'Пряничный риелтор'], ['Bring back 4 parts of the gingerbread house', 'Верни 4 детали пряничного дома'], 'gingerbread', 'act', { verb: 'place', tag: 'gingerpart', target: 'gingerbread' }, { count: 4, distinct: 'id', past: true, requires: ['boss'] }),
  T(3, 'cork', 'go', 6, ['Cork Santa', 'Санта-пробка'], ['Get stuck in the closet door, then pop', 'Застрянь огромным в двери чулана и вылети пробкой'], 'closet-shelf', 'act', { verb: 'squeeze', id: 'closet-door' }, { size: 2, requires: ['boss'] }),
  T(3, 'medium', 'freeze', 7, ['Medium, Please', 'Размер M, пожалуйста'], ['Denise ordered a medium Santa. Freeze round', 'Дениз заказывала Санту размера M. Замри круглым'], 'tree', 'visit.ok', { who: 'denise', size: 1 }, { size: 1, requires: ['keys'] }),
  T(3, 'duct', 'go', 6, ['Duct and Cover', 'В вентиляцию'], ['Crawl the bathroom vent to the attic', 'Проползи по вентиляции из ванной на чердак'], 'bath', 'act', { verb: 'pass', id: 'vent', size: 0 }, { size: 0, requires: ['boss'] }),
  T(3, 'boxes', 'collect', 6, ['Christmases Past', 'Рождества прошлого'], ['Open all 5 boxes in the attic', 'Открой все 5 коробок на чердаке'], 'box-1999', 'act', { verb: 'use', id: ['box-1961', 'box-1987', 'box-1999', 'box-2010', 'box-2017'] }, { count: 5, distinct: 'id', past: true, requires: ['boss'] }),
  T(3, 'heirlooms', 'deliver', 7, ['Old Hangers-On', 'Старые знакомые'], ['Bring 3 family ornaments down to the tree', 'Отнеси к ёлке 3 семейные игрушки'], 'under-tree', 'act', { verb: 'place', tag: 'heirloom', target: 'under-tree' }, { count: 3, distinct: 'id', past: true, requires: ['boss'] }),
  T(3, 'hush', 'collect', 6, ['Hush Little House', 'Баю-бай, дом'], ['Silence 4 things that go off at night', 'Утихомирь 4 вещи, которые шумят по ночам'], 'smoke-detector', 'act', { verb: 'use', id: ['smoke-detector', 'toy-robot', 'phone-kitchen', 'parents-phone'] }, { count: 4, distinct: 'id', past: true, requires: ['boss'] }),
  T(3, 'dance', 'timed', 6, ['Polar Bop', 'Полярный боп'], ["Dance to Jake's radio. Freeze on the freeze", 'Танцуй под радио Джейка. На «замри» — замри'], 'dance-radio', 'game.win', { id: 'dance' }, { requires: ['boss'] }),
  T(3, 'gift-jake', 'deliver', 8, ['Louder', 'Громче'], ['Work out what Jake wants and leave it', 'Пойми, чего хочет Джейк, и положи подарок'], 'desk-jake', 'gift', { who: 'jake' }, { past: true, requires: ['boss'] }),
  T(3, 'moving', 'freeze', 8, ['Moving Day', 'Переезд'], ['Let Greg wheel you out to the garage', 'Пусть Грег отвезёт тебя на тележке в гараж'], 'dad-two', 'visit.carry', { who: 'greg' }, { requires: ['boss'] }),
  T(3, 'disguise', 'freeze', 8, ['Master of Disguise', 'Мастер маскировки'], ['Freeze in a disguise you have never tried', 'Замри в позе, в которой ещё не стоял'], 'coat-rack', 'visit.ok', { fresh: true }, { requires: ['boss', 'moving'] }),
  T(3, 'valet', 'use', 7, ['Valet Claus', 'Парковщик'], ['Push the car with your belly. Full size', 'Сдвинь машину животом. Огромным'], 'car', 'act', { verb: 'push', id: 'car', size: 2 }, { size: 2, requires: ['boss'] }),
  // ── Глава 4. Вторая смена на полюсе ──
  T(4, 'feed', 'timed', 7, ['Stable Relationship', 'Стабильные отношения'], ['Feed 8 reindeer in mid-air', 'Накорми 8 оленей на лету'], 'stall-gate', 'game.win', { id: 'feed' }, { requires: ['valet'] }),
  T(4, 'cocoa', 'deliver', 7, ['Hot Cocoa Crisis', 'Какао-кризис'], ['Bring cocoa to 3 elf desks', 'Разнеси какао на 3 рабочих места'], 'cocoa-1', 'act', { verb: 'place', tag: 'cocoa', target: ['cocoa-1', 'cocoa-2', 'cocoa-3', 'cocoa-4'] }, { count: 3, distinct: 'target', past: true, requires: ['valet'] }),
  T(4, 'tube', 'go', 6, ['Elf-Sized Elevator', 'Лифт по росту'], ['Ride the mail tube to the tower. Slim only', 'Поднимись по пневмотрубе в башню. Только стройным'], 'tube-lift', 'act', { verb: 'pass', id: 'tube', size: 0 }, { size: 0, requires: ['valet'] }),
  T(4, 'aurora', 'collect', 6, ['Sky Lights', 'Небесный свет'], ['Pull 3 levers: turn on the aurora', 'Дёрни 3 рычага: включи сияние'], 'lever-green', 'act', { verb: 'use', id: ['lever-green', 'lever-violet', 'lever-wow'] }, { count: 3, distinct: 'id', past: true, requires: ['tube'] }),
  T(4, 'statues', 'use', 6, ['Statue Garden', 'Сад скульптур'], ['Freeze 5 elves with one look', 'Заморозь 5 эльфов одним взглядом'], 'horn', 'elf.frozen', {}, { min: { n: 5 }, requires: ['valet'] }),
  T(4, 'socks', 'collect', 6, ['Sock Exchange', 'Носочная биржа'], ['Find 5 odd elf socks', 'Найди 5 непарных эльфийских носков'], 'sock-1', 'act', { verb: 'grab', tag: 'sock' }, { count: 5, distinct: 'id', past: true, requires: ['valet'] }),
  T(4, 'bunk', 'go', 5, ['Under Management', 'Под руководством'], ["Crawl under the bunks: whose suitcase is that? Slim only", 'Проползи под кроватями: чей там чемодан? Только стройным'], 'bunk-tunnel', 'act', { verb: 'use', id: 'bunk-tunnel', size: 0 }, { size: 0, requires: ['valet'] }),
  T(4, 'gift-pip', 'deliver', 9, ['Request No. 215', 'Заявление № 215'], ['Give Pip what he has asked for 214 times', 'Подари Пипу то, о чём он просил 214 раз'], 'pip-desk', 'gift', { who: 'pip' }, { past: true, requires: ['valet'] }),
  T(4, 'sleigh', 'use', 7, ['Belly Drive', 'Животный привод'], ['Push the big sleigh out of the hangar. Full size', 'Вытолкни большие сани из ангара. Огромным'], 'sleigh-main', 'act', { verb: 'push', id: 'sleigh-main', size: 2 }, { size: 2, requires: ['valet'] }),
  T(4, 'seat', 'use', 5, ['Buckle Up, Buttercup', 'Пристегнись'], ['Fasten the seat belt. It only fits round', 'Застегни ремень. Он рассчитан на круглого'], 'seat-belt', 'act', { verb: 'push', id: 'seat-belt', size: 1 }, { size: 1, requires: ['sleigh'] }),
  T(4, 'airdrop', 'timed', 9, ['Air Mail', 'Авиапочта'], ['Drop 5 presents into chimneys from the sleigh', 'Сбрось 5 подарков в трубы с летящих саней'], 'simulator', 'game.win', { id: 'airdrop' }, { requires: ['seat'] }),
  // ── Глава 5. Почти утро ──
  T(5, 'walt', 'freeze', 8, ['Walt Knows', 'Уолт знает'], ['Freeze for Walt. He will not be fooled', 'Замри перед Уолтом. Его не проведёшь'], 'old-friends', 'visit.key', { key: 'iron' }, { requires: ['airdrop'] }),
  T(5, 'iron', 'go', 7, ['The Little Iron Door', 'Железная дверца'], ['Find out what is behind the door by the fireplace', 'Узнай, что за дверцей у камина'], 'iron-door', 'act', { verb: 'enter', zone: 'radio' }, { past: true, requires: ['walt'] }),
  T(5, 'heavy', 'use', 6, ['Heavy Duty', 'Тяжёлая работа'], ['Shove the tool cabinet aside. Full size', 'Отодвинь шкаф с инструментом. Огромным'], 'tool-cabinet', 'act', { verb: 'push', id: 'tool-cabinet', size: 2 }, { size: 2, past: true, requires: ['airdrop'] }),
  T(5, 'y1958', 'deliver', 9, ['1958', '1958'], ['Bring Walt the letter he never mailed', 'Верни Уолту письмо, которое он не отправил'], 'nightstand-walt', 'act', { verb: 'place', id: 'letter-1958', target: 'nightstand-walt' }, { requires: ['iron'] }),
  T(5, 'gift-walt', 'deliver', 9, ['Whoosh', 'Вжух'], ['Sixty-eight years late is still on time', 'Опоздать на 68 лет — это ещё вовремя'], 'nightstand-walt', 'gift', { who: 'walt' }, { past: true, requires: ['iron'] }),
  T(5, 'bounce', 'go', 6, ['Santa Bounce', 'Прыг-скок'], ['Trampoline to the garage roof. Round flies best', 'С батута на крышу гаража. Лучше всех летит круглый'], 'trampoline', 'act', { verb: 'pass', id: 'trampoline', size: 1 }, { size: 1, requires: ['airdrop'] }),
  T(5, 'hq', 'go', 8, ['Eyes Only', 'Совершенно секретно'], ["Get into Mia's treehouse HQ", 'Проберись в штаб Мии на дереве'], 'telescope', 'act', { verb: 'enter', zone: 'treehouse' }, { past: true, requires: ['iron'] }),
  T(5, 'cold', 'collect', 8, ['Cold Case', 'Глухарь'], ["Make 6 pieces of Mia's evidence vanish", 'Спрячь 6 улик Мии'], 'hq-map', 'act', { verb: 'grab', tag: 'evidence' }, { count: 6, distinct: 'id', past: true, requires: ['hq'] }),
  T(5, 'gift-denise', 'deliver', 9, ['Like in 1999', 'Как в 1999-м'], ['Work out what Denise wants and leave it', 'Пойми, чего хочет Дениз, и положи подарок'], 'vanity', 'gift', { who: 'denise' }, { past: true, requires: ['airdrop'] }),
  T(5, 'hot', 'freeze', 9, ['Hot Property', 'Горячий товар'], ['Stand with the inflatables until Doug steals you', 'Постой среди надувных, пока тебя не украдёт Даг'], 'one-of-guys', 'visit.carry', { who: 'doug' }, { requires: ['airdrop'] }),
  T(5, 'hedge', 'go', 6, ['Good Fences', 'Хорошие заборы'], ["Slip through the hedge. Slim only", 'Пролезь через дыру в изгороди. Только стройным'], 'hedge', 'act', { verb: 'pass', id: 'hedge', size: 0 }, { size: 0, requires: ['airdrop'] }),
  T(5, 'lights', 'collect', 8, ['Lights Out', 'Гаси свет'], ['Plug in all 4 displays and beat Doug', 'Включи все 4 гирлянды и победи Дага'], 'plug-star', 'act', { verb: 'use', id: ['plug-star', 'plug-sleigh', 'plug-tree', 'plug-roof'] }, { count: 4, distinct: 'id', past: true, requires: ['airdrop'] }),
  T(5, 'gift-dog', 'deliver', 7, ['Mr. Quack Lives', 'Мистер Кряк жив'], ['Leave Biscuit what he misses', 'Положи Бисквиту то, по чему он скучает'], 'dog-bed', 'gift', { who: 'biscuit' }, { past: true, requires: ['airdrop'] }),
  T(5, 'toboggan', 'use', 6, ['Goldilocks Sled', 'Санки по размеру'], ['Ride the hill round: slim stalls, full size sinks', 'Съезжай круглым: стройный не едет, огромный тонет'], 'sled-hill', 'act', { verb: 'use', id: 'sled-hill', size: 1 }, { size: 1, requires: ['airdrop'] }),
  T(5, 'strike', 'timed', 7, ['Strike Santa', 'Страйк-Санта'], ['Slide across the pond and knock all 6 pins. Full size', 'Проедь по пруду и сбей все 6 кеглей. Огромным'], 'pins', 'game.win', { id: 'bowling', size: 2 }, { size: 2, requires: ['airdrop'] }),
  T(5, 'gift-doug', 'deliver', 9, ['Good Neighbour', 'Хороший сосед'], ['Coal or kindness: leave something on Doug’s porch', 'Уголь или доброта: оставь что-нибудь на крыльце Дага'], 'doug-porch', 'gift', { who: 'doug' }, { past: true, coal: true, requires: ['airdrop'] }),
  T(5, 'dumb', 'go', 6, ['Room Service', 'Обслуживание в номер'], ['Ride the dumbwaiter. Slim only', 'Прокатись в кухонном подъёмнике. Только стройным'], 'dumbwaiter-rope', 'act', { verb: 'pass', id: ['dumbwaiter', 'dumbwaiter-mid'], size: 0 }, { size: 0, requires: ['airdrop'] }),
  T(5, 'dump', 'use', 6, ['Everything Must Go', 'Всё до последней мелочи'], ['Tip 8 things out of the sack at once', 'Вытряхни из мешка сразу 8 вещей'], 'living', 'act', { verb: 'dump' }, { min: { n: 8 }, requires: ['airdrop'] }),
  T(5, 'clocks', 'collect', 7, ['Five More Minutes', 'Ещё пять минуточек'], ['Turn back 3 clocks: buy the night some time', 'Переведи назад 3 часов: купи ночи время'], 'clock-tall', 'act', { verb: 'use', id: ['clock-tall', 'cuckoo', 'alarm-clock'] }, { count: 3, distinct: 'id', past: true, requires: ['airdrop'] }),
  T(5, 'hoho', 'freeze', 12, ['Ho Ho No', 'Хо-хо-ой'], ['Freeze in front of 3 people at once', 'Замри сразу перед тремя'], 'tree', 'visit.ok', {}, { min: { n: 3 }, requires: ['clocks'] }),
  T(5, 'finale', 'go', 15, ['Up and Away', 'Наверх'], ['Up the chimney, round and proud', 'В трубу — круглым и гордым'], 'chimney', 'act', { verb: 'pass', id: 'chimney-up', size: 1 }, { size: 1, requires: ['hoho', 'cold', 'y1958', 'gift-doug', 'gift-denise', 'gift-walt', 'gift-dog', 'lights'] }),
];
export const CHAPTERS = [null, { t: ['Everyone Is Asleep. Mostly.', 'Все спят. Почти.'], clock: '11:40 PM' }, { t: ['You Are the Boss Here', 'Ты тут начальник'], clock: '1:10 AM' }, { t: ['Midnight Snack', 'Полночный перекус'], clock: '1:40 AM' },
  { t: ['Second Shift', 'Вторая смена'], clock: '3:30 AM' }, { t: ['Almost Morning', 'Почти утро'], clock: '4:15 AM' }];

/* ───────── Распорядок ─────────
   Круг 14 минут. [минута, кто, зона, x, z, секунд, что делает, ru]. Между строками человек спит дома. Встретил тебя — начинается «замри». */
export const LOOP = 14;
export const ROUTINE = [
  [1, 'jake', 'kitchen', 7.4, 1.6, 40, 'argues with the fridge', 'спорит с холодильником в наушниках'],
  [2.5, 'walt', 'dining', 2, 1.2, 35, 'one quiet note on the piano', 'играет одну ноту на пианино, «для Рут»'],
  [4, 'mia', 'balcony', 4, 4.6, 30, 'checks the trap by her door', 'проверяет растяжку, пишет в журнал'],
  [5, 'doug', 'doug', 38, 17, 45, 'counts his bulbs', 'пересчитывает лампы вслух'],
  [6, 'denise', 'landing', 9.6, 9.4, 25, 'straightens every picture', 'поправляет картины, все до одной'],
  [7, 'jake', 'landing', 9, 5.4, 25, 'forgot why he came out', 'вышел и забыл зачем'],
  [8, 'walt', 'foyer', 10, 7.4, 35, 'winds the tall clock', 'заводит напольные часы и подмигивает камину'],
  [9, 'greg', 'garage', 18.4, 9, 40, 'looks at the bike. The bike looks back', 'смотрит на велосипед. Велосипед смотрит на него'],
  [10, 'mia', 'living', 3.6, 8.2, 35, 'counts the cookies on the plate', 'пересчитывает печенье на тарелке'],
  [11, 'denise', 'kitchen', 9, 1.2, 35, 'water, one pill, one sigh', 'вода и вздох над посудой'],
  [12, 'doug', 'front', 4, 17.6, 35, 'measures your snowman', 'меряет вашего снеговика рулеткой'],
  [13, 'jake', 'garage', 21, 9.6, 30, 'sings where nobody hears', 'поёт там, где никто не слышит'],
];

/* ───────── Ловушки Мии: журнал улик растёт — появляется новая ───────── */
export const TRAPS = [
  { id: 'spoons', need: 4, zone: 'foyer', x: 8.6, z: 7.6, r: 0.6, loud: 0.7, text: ['Spoon tripwire', 'Растяжка из ложек'] },
  { id: 'powder', need: 8, zone: 'balcony', x: 3.4, z: 4.6, r: 0.7, loud: 0.2, text: ['Flour on the floor: she wants your boot size', 'Мука на полу: ей нужен размер твоей обуви'] },
  { id: 'toybox', need: 12, zone: 'living', x: 4.4, z: 7.6, r: 0.6, loud: 0.85, text: ['Nineteen singing fish', 'Девятнадцать поющих рыб'] },
];

/* ───────── Случаи: дом и полюс не дают скучать на длинных переходах ─────────
   [id, где: зоны, 'in' — дом, 'out' — двор, 'pole' — полюс; что утихомирит навсегда; действия; en, ru]. Каждый можно тронуть, поймать или утихомирить. */
export const AMBIENT = [
  ['robot', ['balcony', 'landing', 'mia', 'linen', 'jake', 'bath'], 'robot', 'noise:0.25', 'A toy robot marches out of the dark. "I AM AWAKE."', 'Из темноты выходит робот: «Я НЕ СПЛЮ».'],
  ['phone', ['kitchen', 'dining', 'foyer', 'pantry', 'mudroom'], 'phone', 'noise:0.45', 'The kitchen phone rings. Wrong number. Every night.', 'Звонит телефон на кухне. Ошиблись номером. Каждую ночь.'],
  ['beep', ['landing', 'balcony', 'foyer', 'attic'], 'smoke', 'noise:0.2', 'Beep. Low battery. Beep.', 'Пик. Батарейка. Пик.'],
  ['mumble', ['living', 'foyer', 'dining'], null, 'noise:0.15', 'Greg, asleep: "Lefty… loosey…"', 'Грег во сне: «Против часовой… отвинтить…»'],
  ['fetch', 'in', null, 'noise:0.1', 'Biscuit trots up and gives you a sock. It is your sock.', 'Бисквит приносит тебе носок. Это твой носок.'],
  ['ornament', ['living', 'balcony', 'dining'], null, 'noise:0.3', 'An ornament rolls off the tree. Catch it!', 'С ёлки скатился шар. Лови!'],
  ['mouse', ['cellar', 'gym', 'boiler', 'workshop', 'radio', 'attic', 'pantry'], null, 'noise:0.1', 'A mouse in a tiny scarf. It nods.', 'Мышь в крошечном шарфе. Кивает.'],
  ['pipes', ['cellar', 'gym', 'boiler', 'workshop', 'radio'], null, 'noise:0.3', 'The pipes knock. You knock back. They answer.', 'Трубы стучат. Стучишь в ответ. Они отвечают.'],
  ['icicle', 'out', null, 'noise:0.25', 'An icicle drops and sticks in the snow. Free sword.', 'Сосулька воткнулась в снег. Бесплатный меч.'],
  ['deer', 'out', null, 'noise:0.2', 'A reindeer leans over the gutter and eats your hat. Gives it back.', 'Олень свесился с крыши и съел твою шапку. Вернул.'],
  ['bulbs', 'out', null, 'light:doug', 'Doug tests ten thousand bulbs. The snow turns pink.', 'Даг проверяет десять тысяч ламп. Снег стал розовым.'],
  ['owl', 'out', null, 'noise:0.05', 'An owl says "who". You know who.', 'Сова: «Кто-кто?» Ты знаешь кто.'],
  ['draft', 'in', null, 'noise:0.12', 'A present in your sack ticks. It stops when you look.', 'Подарок в мешке тикает. Посмотрел — молчит.'],
  ['letter', 'pole', null, 'noise:0', 'A letter hits you in the face. "Dear Santa, duck."', 'Письмо прилетело в лицо: «Дорогой Санта, пригнись».'],
  ['elfrun', 'pole', null, 'noise:0', 'Tiny footsteps behind you. You turn. Nobody. A cookie is missing.', 'Топоток за спиной. Обернулся — никого. Печенья тоже.'],
  ['flyby', 'pole', null, 'noise:0', 'A reindeer flies past at head height, late for lunch.', 'Мимо на уровне головы пролетел олень: опаздывает на обед.'],
].map(([id, where, hush, fx, en, ru]) => ({ id, where, hush, fx, text: [en, ru] }));

/* ───────── Встроенные игры ───────── */
export const GAME_LIST = {
  chimney: { at: 'chimney-top', text: ['Chimney Wiggle', 'Застрял в трубе'] }, train: { at: 'train', text: ['Tree Express', 'Поезд вокруг ёлки'] }, bike: { at: 'bike-kit', text: ['Bike vs. Manual', 'Велосипед против инструкции'] },
  wrap: { at: 'workbench', text: ['Wrap It', 'Заверни'] }, garland: { at: 'garland-box', text: ['Dead Bulb', 'Мёртвая лампа'] }, snowballs: { at: 'infl-santa', text: ['Inflatable Gallery', 'Тир надувных'] },
  dance: { at: 'dance-radio', text: ['Polar Bop', 'Полярный боп'] }, bowling: { at: 'pins', text: ['Santa Bowling', 'Санта-боулинг'] }, sort: { at: 'sorter', text: ['Mail Sorter', 'Сортировка'] },
  feed: { at: 'stall-gate', text: ['Flying Lunch', 'Обед на лету'] }, airdrop: { at: 'simulator', text: ['Air Mail', 'Сброс с саней'] },
};

/* ───────── Находки: история семьи без слов ───────── */
export const FINDS = {
  elf: ['An undercover elf. Eleven years on the shelf case.', 'Эльф под прикрытием. Одиннадцать лет ведёт этот дом.'], photo58: ['1958. A boy, a tree, and a red sleeve. Yours.', '1958. Мальчик, ёлка и красный рукав. Твой.'],
  chest: ['Twenty-three holiday cards to her class. None delivered.', 'Двадцать три открытки одноклассникам. Ни одна не отдана.'], mirror: ['Seventeen hundred years. Still got it.', 'Тысяча семьсот лет. А ещё ничего.'],
  poster: ['One seat reserved: "M."', 'Одно место занято: «М.»'], hidden: ['Presents Denise hid in October and forgot in November.', 'Подарки, которые Дениз спрятала в октябре и забыла в ноябре.'],
  box1961: ["Walt and Ruth's first tree. Fourteen inches tall.", 'Первая ёлка Уолта и Рут. Тридцать пять сантиметров.'], box1987: ['Doug and Greg on one sled.', 'Даг и Грег на одних санках.'],
  box1999: ['A cup, a ribbon, a knee brace.', 'Кубок, лента, бандаж на колено.'], box2010: ['Jake, plastic guitar, a song about a cat.', 'Джейк, пластмассовая гитара, песня про кота.'],
  box2017: ['A hospital bracelet: Mia, December 25.', 'Бирка роддома: Мия, 25 декабря.'], trunk: ['A letter with no stamp.', 'Письмо без марки.'], map: ['Sixty-eight pins. One for every Christmas.', 'Шестьдесят восемь булавок. По одной на Рождество.'],
  flex: ['A button flew off. It was not a small button.', 'Пуговица отлетела. Немаленькая.'], doghouse: ['Sock. Remote. Half a turkey. A museum.', 'Носок. Пульт. Половина индейки. Музей.'], telescope: ['Doug, waving at an empty window.', 'Даг машет в пустое окно.'],
  twoplates: ['Two plates. One chair.', 'Две тарелки. Один стул.'], tongue: ['An elf. His tongue. The pole. He is on break.', 'Эльф. Язык. Столб. Он на перерыве.'], underbunk: ['A suitcase, packed since 1996.', 'Чемодан, собран в 1996-м.'], pit: ['Greg’s pit: snacks, a comic, and a note, "five minutes".', 'Яма Грега: чипсы, комикс и записка «пять минут».'],
};
/* Секреты: место или вещь, до которых надо додуматься. seen — видно с первой минуты. */
export const SECRETS = [
  { id: 'radio', zone: 'radio', seen: true, ru: 'Радиорубка Уолта за железной дверцей у камина: свет из-под неё виден, как только вылетел из трубы. Ключ — у Уолта; в обход — сдвинуть шкаф в мастерской огромным животом' },
  { id: 'hq', zone: 'treehouse', seen: true, ru: 'Штаб Мии на дубе: красная лампа «ОН ЗДЕСЬ» мигает прямо по курсу саней. Код — год, когда всё началось (1958)' },
  { id: 'pole', zone: 'plaza', seen: false, ru: 'Морозильный ларь в гараже: из-под индейки метёт снег. После 18-го задания — короткий путь на полюс' },
  { id: 'elf', find: 'elf', seen: false, ru: 'Дверца 45 см в кладовой: эльф под прикрытием' },
  { id: 'pit', find: 'pit', seen: false, ru: 'Яма под машиной: сдвинуть машину огромным животом' },
  { id: 'doghouse', find: 'doghouse', seen: false, ru: 'Музей пропавшего в будке Бисквита' },
  { id: 'hidden', find: 'hidden', seen: false, ru: 'Подарки Дениз, забытые в шкафу за костюмами' },
  { id: 'underbunk', find: 'underbunk', seen: false, ru: 'Чемодан Пипа под кроватями в спальне эльфов' },
  { id: 'twoplates', find: 'twoplates', seen: false, ru: 'Окно Дага: стол на двоих, один стул' },
];

/* ───────── Лавка: бубенцы ───────── [id, слот, цена, en, ru] */
export const SHOP = [
  ['hat-classic', 'hat', 0, 'Classic Hat', 'Классическая шапка'], ['hat-chef', 'hat', 20, 'Chef Hat', 'Колпак повара'], ['hat-antlers', 'hat', 30, 'Antlers', 'Рога'], ['hat-lampshade', 'hat', 45, 'Lampshade', 'Абажур'], ['hat-crown', 'hat', 90, 'Paper Crown', 'Бумажная корона'],
  ['beard-classic', 'beard', 0, 'Classic Beard', 'Классическая борода'], ['beard-braid', 'beard', 25, 'Viking Braid', 'Коса викинга'], ['beard-mustache', 'beard', 35, 'Just the Mustache', 'Одни усы'], ['beard-lights', 'beard', 60, 'Beard Lights', 'Борода с гирляндой'], ['beard-pink', 'beard', 40, 'Bubblegum Beard', 'Борода-жвачка'],
  ['mitt-green', 'mittens', 0, 'Green Mittens', 'Зелёные варежки'], ['mitt-oven', 'mittens', 25, 'Oven Mitts', 'Прихватки'], ['mitt-boxing', 'mittens', 50, 'Boxing Gloves', 'Боксёрские перчатки'], ['mitt-puppet', 'mittens', 60, 'Sock Puppets', 'Носки-куклы'],
  ['suit-red', 'suit', 0, 'Red Suit', 'Красная шуба'], ['suit-hawaii', 'suit', 80, 'Hawaiian Suit', 'Гавайская шуба'], ['suit-tux', 'suit', 95, 'Tuxedo', 'Смокинг'], ['suit-pajama', 'suit', 70, 'Dino Pajamas', 'Пижама с динозаврами'],
  ['deer-shades', 'deer', 40, 'Reindeer Shades', 'Очки для оленей'], ['deer-scarf', 'deer', 30, 'Reindeer Scarves', 'Шарфы для оленей'], ['deer-skates', 'deer', 75, 'Reindeer Skates', 'Коньки для оленей'],
  ['horn-moo', 'horn', 20, 'Moo Horn', 'Гудок «му»'], ['horn-kazoo', 'horn', 35, 'Kazoo Horn', 'Гудок-казу'], ['horn-opera', 'horn', 55, 'Opera Horn', 'Оперный гудок'],
].map(([id, slot, price, en, ru]) => ({ id, slot, price, name: [en, ru] }));

/* ───────── Пип в ухе ───────── */
export const PIP = {
  start: ['Elf Ops to Big Red. The chimney is… smaller than on the plans.', 'Эльф-центр — Большому Красному. Труба… меньше, чем на плане.'],
  cookies: ['You have cookies on the coffee table. This is not a drill.', 'Вижу печенье на столике. Это не учения.'],
  rise: ['Movement upstairs. Find somewhere to look ridiculous.', 'Наверху шевелятся. Найдите, где выглядеть нелепо.'],
  freeze: ['Freeze. You are décor.', 'Замрите. Вы — декор.'], ok: ['She bought it. They always buy it.', 'Поверила. Они всегда верят.'], dare: ['Did you just… wave? Sir.', 'Вы сейчас… помахали? Сэр.'],
  bust: ['Abort! Vacuum! Abort!', 'Отход! Пылесос! Отход!'], pole: ['Welcome home, sir. Everyone is working. Do not check.', 'С возвращением, сэр. Все работают. Не проверяйте.'],
  lost: ['The sack found your present. The sack is better at this than us.', 'Мешок сам нашёл подарок. Он справляется лучше нас.'], dawn: ['Sun in thirty minutes. Knees up, sir.', 'Рассвет через полчаса. Поднажмите, сэр.'],
};
export const DECOR_LINE = { tooMuch: ['You are ninety percent ornament.', 'Вы на девяносто процентов состоите из украшений.'] };
