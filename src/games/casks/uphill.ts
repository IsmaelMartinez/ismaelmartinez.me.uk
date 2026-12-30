/**
 * Part two, up the hill: a bridge that is crossed by being rude in rhyme, two
 * angels who were asked to look after some whisky, a dinner that is paid for
 * in plates, and the pub's one sport played backwards.
 */
import {
  EXCUSES, VERSES, again, ask, asked, change, cue, flag, gain, has, inTurn, lose, oneOf, paco, say, talk, times,
  type Beat, type Excuse, type Item, type Story, type Verb, type Verse
} from './beats';
import type { LineKey } from './lines/en';
import type { Place, Spot } from './places';
import { chat, topics } from './talk';
import { goTo, meanwhile } from './ways';

/** How many of the troll's verses have to be answered, and how many he may leave him speechless with. */
export const BRIDGE_WIN = 4;
export const BRIDGE_LOSE = 3;
/** The same for the dishes. */
export const SINK_WIN = 4;
export const SINK_LOSE = 2;
/** What there is to be got through at dinner, and how much of it a dead man can manage. */
export const PLATES = 4;
export const FERRAN_EATS = 2;

export const UPHILL: readonly Place[] = ['hill', 'still', 'house', 'deck'];

const over = change(x => {
  x.talk = null;
  x.duel = { excuse: null, right: 0, wrong: 0 };
});

/** Down off the church, by the one way nobody admits to. */
export function comeDown(s: Story): Beat[] {
  return [
    ...paco('down.pipe'), change(x => void (x.place = 'square'), 'place'), flag('down'),
    ...say('hamish', 'down.hamish'), ...paco('down.stairs'), ...say('nuria', 'down.door', 'down.gran'), ...paco('down.thin'), ...say('nuria', 'down.telescope'),
    ...paco('down.receipt', 'down.go'), ...(s.flags.quest ? say('fernando', 'down.fernando') : [])
  ];
}

/** Out of the square by the back. */
export function uphillFrom(s: Story): Beat[] {
  if (!s.flags.hat) return paco('use.hill');
  if (s.flags.sawHill) return goTo(s, 'hill');
  return [
    ...goTo(s, 'hill'), flag('sawHill'),
    ...say('troll', 'troll.halt'), ...paco('troll.sign'), ...say('troll', 'troll.spelling', 'troll.grew'), ...paco('troll.toll'), ...say('troll', 'troll.tin', 'troll.rules'),
    ...paco('troll.rude'), ...say('troll', 'troll.rhyme'), ...say('goat', 'goat.meh'), flag('troll')
  ];
}

// The bridge.

/** The verses he has an answer to, and the few that are no answer to anything. */
export const known = (s: Story): Verse[] => VERSES.filter(v => s.verses.includes(v));

function flyting(s: Story): Beat[] {
  const first = VERSES[s.turn % VERSES.length];
  return [
    ...say('troll', times(s, 'burn') ? 'troll.again' : 'troll.first'),
    ...(known(s).length < BRIDGE_WIN ? (asked(s, 'verses') ? [] : [...paco('troll.none'), ...say('goat', 'goat.meh'), ...say('troll', 'troll.learn'), ask('verses')]) : []),
    ...say('troll', `tv.${first}`),
    change(x => {
      x.talk = 'troll';
      x.duel = { excuse: first, right: 0, wrong: 0 };
    })
  ];
}

const BURNT: LineKey[] = ['burn.1', 'burn.2', 'burn.3', 'burn.4'];

export function flyte(s: Story, id: string): Beat[] {
  const now = s.duel.excuse as Verse | 'final';
  const beats = paco(`cv.${id}` as LineKey);
  if (now === 'final') {
    if (id !== 'wait') return [...beats, ...say('troll', 'tv.no'), ...say('goat', 'goat.back')];
    return [
      ...beats, ...say('title', 'mumcall.quiet'), cue('ring'), ...say('troll', 'mumcall.what'), ...paco('mumcall.foryou'), over,
      cue('gasp'), ...say('title', 'mumcall.goes'), ...say('troll', 'mumcall.back', 'mumcall.scarf', 'mumcall.eating', 'mumcall.cross'), flag('crossed'),
      ...paco('mumcall.how'), ...say('goat', 'goat.meh'),
      ...meanwhile(s, ...say('avia', 'mean.across'), ...say('ferran', 'mean.plate'), ...say('avia', 'mean.four'), ...say('dog', 'mean.hall'))
    ];
  }
  // The one thing a mother can say to anybody. It wins nothing and nobody gets over it.
  if (id === 'tired') return [...beats, ...say('troll', 'tv.tired', `tv.${now}`)];
  const won = id === now;
  const right = s.duel.right + Number(won);
  const wrong = s.duel.wrong + Number(!won);
  if (wrong >= BRIDGE_LOSE) return [...beats, ...say('troll', 'tro.lost'), over, cue('dunk'), ...inTurn(s, 'burn', ...BURNT)];
  const next = right === BRIDGE_WIN ? 'final' : VERSES[(VERSES.indexOf(now) + 1) % VERSES.length];
  const hits = ['tro.hit1', 'tro.hit2', 'tro.hit3', 'tro.hit4'] as const;
  return [
    ...beats,
    ...(won && s.turn % 2 ? [cue('bleat'), ...say('goat', 'goat.ha')] : []),
    ...say('troll', won ? hits[right - 1] : id === 'sorry' ? 'tro.sorry' : id === 'legal' ? 'tro.legal' : id === 'undone' ? 'tro.undone' : oneOf(s, 'tro.miss1', 'tro.miss2', 'tro.miss3'), `tv.${next}`),
    change(x => void (x.duel = { excuse: next, right, wrong }))
  ];
}

/** Whoever has been asked for something rude to say, and what it was. */
export const TEACHES: Partial<Record<string, string>> = { champion: 'plate', hamish: 'coat', nuria: 'cake', granny: 'born', captain: 'donkey', fisher: 'boot', gerald: 'undone', mum: 'tired', lawyer: 'legal' };
export const learnt = (id: string): Beat => change(s => void (s.verses.includes(id) || s.verses.push(id)));

// The distillery.

const LIT = (s: Story, weather = s.weather, hung = s.flags.hung, stood = s.flags.stood): boolean => !s.flags.angels && !!hung && !!stood && weather === 'sun';

/** The wood warms, the smell goes up, and up there something turns over. */
export function wake(): Beat[] {
  return [
    ...say('title', 'wake.smell'), cue('wake'), ...say('gordon', 'wake.morning'), ...say('remei', 'wake.tuesday'), ...say('gordon', 'wake.yes'),
    flag('angels', 'gasp'), change(x => {
      delete x.flags.hung;
      delete x.flags.stood;
    }), gain('empty', 'full'),
    ...paco('wake.wings'), ...say('remei', 'wake.look'), ...say('gordon', 'wake.fernando'), ...paco('wake.paco'), ...say('remei', 'wake.said'), talk('angels')
  ];
}

/** What the weather does to a cask with the roof open, told as it turns. */
export function overCask(s: Story, next: Story['weather']): Beat[] {
  if (LIT(s, next)) return wake();
  if (s.flags.angels) return [];
  if (!s.flags.hung) return asked(s, 'pane') ? [] : [...paco('pane.shut'), ask('pane')];
  return s.flags.stood ? paco(({ fog: 'pane.fog', rain: 'pane.rain', wind: 'pane.wind', sun: 'pane.wind' } as const)[next]) : [];
}

function inStill(s: Story, verb: Verb, spot: Spot, item?: Item): Beat[] | null {
  const { hung, stood, angels } = s.flags;
  if (spot === 'yard' && verb === 'use' && !item) {
    if (!hung && !stood) return goTo(s, 'hill');
    return [change(x => {
      delete x.flags.hung;
      delete x.flags.stood;
    }), gain('empty', 'full'), ...paco('still.leave'), ...goTo(s, 'hill')];
  }
  if (spot === 'hook' || spot === 'patch') {
    const mine = spot === 'hook' ? 'full' : 'empty';
    const there = spot === 'hook' ? hung : stood;
    const key = spot === 'hook' ? 'hung' : 'stood';
    if (item && (verb === 'use' || verb === 'give')) {
      if (angels) return paco('hook.done');
      if (item === mine) {
        const lit = spot === 'hook' ? LIT(s, s.weather, true, stood) : LIT(s, s.weather, hung, true);
        return [lose(mine), flag(key, spot === 'hook' ? 'hook' : 'drop'), ...paco(spot === 'hook' ? 'hook.up' : 'patch.fits'), ...(lit ? wake() : spot === 'patch' ? paco(hung ? 'patch.sun' : 'patch.dark') : [])];
      }
      if (item === 'empty') return paco('hook.empty');
      if (item === 'full') return paco('patch.full');
      return paco(spot === 'hook' ? 'hook.light' : 'patch.no');
    }
    if (verb === 'take' && there) return [change(x => void delete x.flags[key]), gain(mine), ...paco('hook.back')];
    if (verb === 'use' && spot === 'hook') return paco(there ? 'hook.back2' : 'use.hook');
    if (verb === 'look' && there) return paco(spot === 'hook' ? 'look.hookFull' : 'look.patchFull');
  }
  if (spot === 'angels') {
    if (item && angels && item === 'halo') {
      return [lose('halo'), ...say('gordon', 'halo.mine'), flag('halo'), ...say('remei', 'halo.straight'), ...say('gordon', 'halo.bless'), ...paco('halo.smell')];
    }
    if (item) return angels ? say('gordon', oneOf(s, 'show.angels.any1', 'show.angels.any2')) : paco('angels.asleep');
    if (verb === 'talk') return angels ? chat(s, 'angels', 'ang.again', 'idle.angels') : [...paco('angels.hello'), ...say('gordon', 'angels.snore'), ...paco('angels.snore2')];
    if (verb === 'look') return paco(angels ? 'look.angelsUp' : 'look.angels');
    if (verb === 'moan') return angels ? [...paco('moan.angels'), ...say('remei', 'moan.angelsBack')] : paco('moan.angelsOff');
  }
  if (spot === 'samples' && verb === 'take') return paco('take.samples');
  if (spot === 'samples' && verb === 'use') return paco('use.samples');
  if (spot === 'copper' && verb === 'use') return paco('use.copper');
  if (spot === 'book' && verb === 'use') return paco('use.book');
  return null;
}

// Can MacPuig.

/** Whoever moans in this house gets the war. */
const WAR: Partial<Record<Spot, LineKey>> = {
  sky: 'war.sky', soup: 'war.soup', clock: 'war.clock', plant: 'war.plant', telescope: 'war.telescope', family: 'war.family', basin: 'war.basin', ferran: 'war.ferran', dog: 'war.dog', avia: 'war.avia', front: 'war.front', trapdoor: 'war.trapdoor'
};
function war(s: Story, line: LineKey): Beat[] {
  const n = times(s, 'war');
  return [...say('avia', line), again('war'), ...(n === 4 ? [...paco('war.the'), ...say('avia', 'war.there')] : n === 8 ? [...paco('war.which'), ...say('ferran', 'war.dont')] : [])];
}

function serve(s: Story): Beat[] {
  return [...say('avia', (['serve.1', 'serve.2', 'serve.3', 'serve.4'] as const)[Math.min(times(s, 'emptied'), PLATES - 1)]), gain('plate')];
}

const emptied: Beat[] = [lose('plate'), again('emptied')];

/** Eating one himself, which can be done once. */
export function eat(s: Story): Beat[] {
  if (s.place !== 'house') return paco('plate.away');
  if (!times(s, 'ate')) return [...emptied, again('ate'), ...paco('plate.good', 'plate.written'), ...say('avia', 'plate.clean')];
  return inTurn(s, 'full', 'plate.full1', 'plate.full2', 'plate.full3', 'plate.full4');
}

function dogs(s: Story, item: Item): Beat[] | null {
  if (item !== 'plate' && item !== 'pancetta') return null;
  if (s.flags.given) return paco('dog.enough');
  if (!has(s, 'plate')) return paco('dog.nose');
  return [...say('title', 'dog.looks'), ...paco('dog.no'), ...say('dog', 'dog.says'), ...paco('dog.notthat'), cue('choir'), talk('sure1')];
}

/** Asked three times, because once would not be enough for anybody. */
export function sure(s: Story, id: string): Beat[] {
  const put = paco(`ask.${s.talk}.${id}` as LineKey);
  if (id === 'no') return [...put, talk(null), ...say('dog', 'dog.waits')];
  if (s.talk === 'sure1') return [...put, ...say('title', 'sure.two'), talk('sure2')];
  if (s.talk === 'sure2') return [...put, ...say('title', 'sure.three'), talk('sure3')];
  return [
    ...put, talk(null), cue('pancetta'), ...paco('given.bye'), lose('pancetta'), ...emptied, flag('given', 'eat'),
    ...say('title', 'given.gone'), ...paco('given.taste'), ...say('dog', 'given.dog'), ...say('avia', 'given.avia')
  ];
}

function inHouse(s: Story, verb: Verb, spot: Spot, item?: Item): Beat[] | null {
  if (verb === 'moan') return WAR[spot] ? [...paco(`moan.${spot === 'sky' ? 'weather' : spot}` as LineKey), ...war(s, WAR[spot]!)] : null;
  if (spot === 'front' && verb === 'use' && !item) return has(s, 'plate') ? say('avia', 'front.plate') : goTo(s, 'hill');
  if (item === 'plate' && (verb === 'use' || verb === 'give')) {
    if (spot === 'ferran') {
      const n = times(s, 'ferran');
      if (n >= FERRAN_EATS) return say('ferran', 'ferran.full');
      return [...emptied, again('ferran'), cue('eat'), ...(n ? say('ferran', 'ferran.two') : [...say('ferran', 'ferran.one'), ...say('title', 'ferran.chair'), ...paco('ferran.tell'), ...say('ferran', 'ferran.what'), ...paco('ferran.soup')]), ...say('avia', 'plate.clean2')];
    }
    if (spot === 'plant') return paco('plate.plant');
    if (spot === 'sky') return paco('plate.window');
    if (spot === 'avia') return say('avia', 'plate.back');
    if (spot === 'basin') return say('avia', 'plate.basin');
    if (spot === 'clock' || spot === 'telescope' || spot === 'trapdoor') return paco('plate.hide');
  }
  if (spot === 'dog') {
    if (item) return dogs(s, item);
    if (verb === 'talk') return s.flags.given ? [...paco('dog.friend'), ...say('dog', 'dog.friend2')] : [...paco('dog.hello'), ...say('dog', 'dog.says'), ...paco('dog.smells')];
    if (verb === 'take') return paco('take.dog');
  }
  if (spot === 'ferran' && !item) {
    if (verb === 'talk') return chat(s, 'ferran', times(s, 'ferran') ? 'fer.again' : 'fer.hello', 'idle.ferran');
    if (verb === 'take') return paco('take.ferran');
  }
  if (spot === 'avia') {
    if (item === 'pancetta') return say('avia', 'avia.pancetta');
    if (item) return say('avia', oneOf(s, 'show.avia.any1', 'show.avia.any2'));
    if (verb === 'talk') return avia(s);
  }
  if (verb === 'use' && !item) {
    if (spot === 'basin') return say('avia', s.flags.washed ? 'use.basinDone' : 'use.basin');
    if (spot === 'telescope') return s.turn % 2 ? paco('use.telescope') : [...paco('use.telescope2'), ...say('avia', 'use.telescope3')];
    if (spot === 'trapdoor') return [...paco('use.trapdoor'), ...say('title', 'use.trapdoor2')];
    if (spot === 'clock') return paco('use.clock');
    if (spot === 'soup') return say('avia', 'use.soup');
  }
  return null;
}

function avia(s: Story): Beat[] {
  if (s.flags.washed) return say('avia', oneOf(s, 'avia.go', 'avia.go2', 'avia.go3'));
  if (has(s, 'plate')) return say('avia', oneOf(s, 'avia.eat1', 'avia.eat2', 'avia.eat3'));
  if (asked(s, 'avia.table')) {
    const first = EXCUSES[s.turn % EXCUSES.length];
    return [
      ...paco(times(s, 'pudding') ? 'sink.again' : 'sink.ask'), ...say('avia', times(s, 'pudding') ? 'sink.still' : 'sink.never'), ...(times(s, 'pudding') ? [] : say('ferran', 'sink.ferran')), ...say('avia', `av.${first}`),
      change(x => {
        x.talk = 'washing';
        x.duel = { excuse: first, right: 0, wrong: 0 };
      })
    ];
  }
  if (times(s, 'emptied') > times(s, 'questions')) return [...say('avia', oneOf(s, 'avia.ask', 'avia.ask2')), talk('avia')];
  return serve(s);
}

/** A man who has spent all day getting out of the dishes, fighting to do them, with the same six answers. */
export function scrub(s: Story, id: string): Beat[] {
  const now = s.duel.excuse as Excuse | 'final';
  const beats = paco(`an.${id}` as LineKey);
  if (now === 'final') {
    if (id !== 'pay') return [...beats, ...say('avia', 'sink.no'), ...say('ferran', 'sink.prompt')];
    return [
      ...beats, over, ...say('title', 'sink.clock'), ...say('ferran', 'sink.stands'), ...say('avia', 'sink.sponge'),
      cue('wash'), ...paco('sink.one', 'sink.two'), ...say('title', 'sink.voice'), ...paco('sink.done'), ...say('avia', 'sink.rewash'), flag('washed'),
      ...say('avia', 'sink.cloth'), gain('cloth'), ...say('avia', 'sink.icecream'), gain('tenner'), ...say('avia', 'sink.glass'), cue('drop'),
      ...say('title', 'sink.pause'), ...paco('sink.more'), ...say('fernando', 'sink.fernando')
    ];
  }
  const won = id === now;
  const right = s.duel.right + Number(won);
  const wrong = s.duel.wrong + Number(!won);
  if (wrong >= SINK_LOSE) return [...beats, over, ...say('avia', 'pud.sit'), ...inTurn(s, 'pudding', 'pud.1', 'pud.2', 'pud.3')];
  const next = right === SINK_WIN - 1 ? 'final' : EXCUSES[(EXCUSES.indexOf(now) + 1) % EXCUSES.length];
  const hits = ['scr.hit1', 'scr.hit2', 'scr.hit3'] as const;
  return [
    ...beats, ...say('avia', won ? hits[right - 1] : id === 'pay' ? 'scr.pay' : oneOf(s, 'scr.miss1', 'scr.miss2'), `av.${next}`),
    change(x => void (x.duel = { excuse: next, right, wrong }))
  ];
}

// The road between them.

const BEYOND: readonly Spot[] = ['still', 'gate', 'cow', 'signpost', 'flock'];

function onHill(s: Story, verb: Verb, spot: Spot, item?: Item): Beat[] | null {
  if (BEYOND.includes(spot) && !s.flags.crossed && verb !== 'look' && verb !== 'moan') return paco('hill.bridge');
  if (item && spot === 'troll') {
    if (item === 'towel' && s.flags.crossed) return [lose('towel'), flag('scarf'), ...say('troll', 'scarf.on'), ...paco('scarf.cow'), ...say('troll', 'scarf.keep')];
    if (item === 'thistle') return say('troll', 'show.troll.thistle');
    if (item === 'tenner' || item === 'pound') return say('troll', 'show.troll.money');
    return say('troll', oneOf(s, 'show.troll.any1', 'show.troll.any2'));
  }
  if (item && spot === 'goat') return paco(oneOf(s, 'show.goat.any1', 'show.goat.any2'));
  if (item === 'towel' && spot === 'cow') return paco('cow.towel');
  switch (verb) {
    case 'talk':
      if (spot === 'troll') return s.flags.crossed ? chat(s, 'ramon', 'ram.hello', s.flags.scarf ? 'idle.ramon2' : 'idle.ramon') : flyting(s);
      if (spot === 'goat') return [cue('bleat'), ...(times(s, 'goat') ? [...paco('goat.chat2'), ...say('goat', 'goat.meh'), ...paco('goat.chat3')] : [...paco('goat.chat'), ...say('goat', 'goat.meh')]), again('goat')];
      if (spot === 'flock') return [...paco('talk.flock'), ...say('sheep', 'sheep.baa'), ...paco('talk.flock2')];
      if (spot === 'cow') return [...paco('talk.cowHome'), cue('moo'), ...say('cow', 'cow.moo'), ...paco('talk.cowHome2')];
      return null;
    case 'look':
      if (spot === 'cow') return paco('look.cowHome');
      if (spot === 'troll') return paco(s.flags.scarf ? 'look.trollScarf' : s.flags.crossed ? 'look.trollMild' : 'look.troll');
      if (spot === 'flock') return paco(s.weather === 'wind' ? 'look.flockWind' : 'look.flock');
      return null;
    case 'use':
      if (spot === 'lane') return goTo(s, 'square');
      if (spot === 'bridge') return s.flags.crossed ? paco('use.bridge') : say('troll', 'troll.no');
      if (spot === 'burn') return paco('use.burn');
      if (spot === 'still') {
        return [cue('door'), ...goTo(s, 'still'), ...(s.flags.sawStill ? [] : [flag('sawStill'), ...paco('still.first', 'still.nobody'), ...say('gordon', 'angels.snore'), ...paco('still.what')])];
      }
      if (spot === 'gate') return gate(s);
      return null;
    case 'take':
      if (spot === 'goat') return paco('take.goat');
      if (spot === 'cow') return paco('take.cow');
      if (spot === 'flock') return paco('take.flock');
      return null;
    case 'moan':
      if (spot === 'troll') return [...paco('moan.troll'), ...say('troll', s.flags.crossed ? 'moan.trollMild' : 'moan.trollBack')];
      return null;
    default:
      return null;
  }
}

function gate(s: Story): Beat[] {
  if (!s.flags.sent) return paco('gate.why');
  if (s.flags.sawHouse) return [cue('door'), ...goTo(s, 'house')];
  return [
    ...paco('gate.breath'), cue('door'), ...goTo(s, 'house'), flag('sawHouse'), ...say('dog', 'house.dog'), ...say('avia', 'house.thin'), ...paco('house.paco'),
    ...say('avia', 'house.know'), ...paco('house.question'), ...say('avia', 'house.rule'), ...paco('house.meat'), ...say('avia', 'house.veg'), ...serve(s)
  ];
}

/** Whatever is particular to the places up there. The rest is as everywhere. */
export function uphill(s: Story, verb: Verb, spot: Spot, item?: Item): Beat[] | null {
  if (s.place === 'hill') return onHill(s, verb, spot, item);
  if (s.place === 'still') return inStill(s, verb, spot, item);
  if (s.place === 'house') return inHouse(s, verb, spot, item);
  return null;
}

/** The answers up there that do more than answer. */
export function answered(s: Story, topic: string, put: Beat[], answer: () => Beat[]): Beat[] | null {
  switch (topic) {
    case 'angels.drink':
      return [
        ...put, ask(topic), ...say('remei', 'tell.angels.drink'), cue('drop'), ...paco('drink.petrol'), ...say('title', 'drink.pause'), ...paco('drink.good'), ...say('gordon', 'drink.told'),
        ...say('remei', 'drink.avia'), ...say('title', 'drink.cross'), ...paco('drink.who'), ...say('gordon', 'drink.hungry'), flag('sent')
      ];
    case 'granny.admit':
      return [...put, ...answer(), gain('halo'), ask(topic)];
    case 'avia.first':
    case 'avia.second':
    case 'avia.which':
      return [...put, ask(topic), ...answer(), again('questions'), talk(null)];
    case 'avia.table':
      return [...put, ask(topic), ...answer(), again('questions'), talk(null)];
    case 'avia.war':
      return [...put, ask(topic), ...answer(), ...(topics(s, 'avia').length ? [] : [talk(null)])];
  }
  return null;
}

// Home, or somewhere.

/** Whether he is a man with a cask and a table, and the fare. */
export const ready = (s: Story): boolean => has(s, 'table') && has(s, 'tenner');

/** Whoever has something to thank him for is on the quay. */
function farewells(s: Story): Beat[] {
  const f = s.flags;
  return [
    ...say('nuria', 'bye.nuria'),
    ...(f.courted ? say('fisher', 'bye.fisher') : []),
    ...(f.danced ? say('dolors', 'bye.dolors2') : say('dolors', 'bye.dolors')),
    ...(f.shod ? say('gerald', 'bye.gerald') : []),
    ...(f.band ? say('piper', 'bye.piper') : []),
    ...(f.scarf ? say('troll', 'bye.troll') : []),
    ...(f.halo ? say('gordon', 'bye.angels') : []),
    ...say('hamish', 'bye.hamish'),
    ...say('crowd', 'bye.crowd')
  ];
}

export function sailAway(s: Story): Beat[] {
  return [
    ...say('captain', 'sail.declare'), ...paco('sail.table'), ...say('title', 'sail.looks'), ...say('captain', 'sail.nice'), ...paco('sail.ten'), ...say('captain', 'sail.icecream'),
    lose('tenner'), change(x => void (x.place = 'deck'), 'sail'),
    ...farewells(s), ...paco('sail.paco'), ...say('crowd', 'sail.fernando'), ...paco('sail.yes'),
    ...paco('sail.ready'), ...say('captain', 'sail.years'), ...paco('sail.home'), ...say('captain', 'sail.1974'), ...say('title', 'sail.sea'),
    ...say('captain', 'sail.why'), ...paco('sail.dontknow'), ...say('title', 'sail.pause'), ...paco('sail.this'), ...say('captain', 'sail.side'), ...paco('sail.ofsea'), ...say('captain', 'sail.island'),
    ...meanwhile(s, ...say('avia', 'mean.away'), ...say('ferran', 'mean.back'), ...say('avia', 'mean.lay'), ...say('dog', 'mean.dream')),
    flag('done'), cue('end')
  ];
}
