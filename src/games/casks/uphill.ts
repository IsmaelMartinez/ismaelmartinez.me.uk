/**
 * Part two, up the hill: a bridge that is crossed by being rude in rhyme, two
 * angels who were asked to look after some whisky, a dinner that is paid for
 * in plates, and the pub's one sport played backwards.
 */
import {
  EXCUSES, again, ask, asked, change, cue, flag, gain, has, inRound, inTurn, lose, oneOf, paco, say, talk, times,
  type Beat, type Excuse, type Item, type Story, type Verb
} from './beats';
import { theWar } from './echoes';
import type { LineKey } from './lines/en';
import type { Place, Spot } from './places';
import { carved, flyting, goatTalk, mild, noted, over } from './bridge';
import { amiss, chat, seeksHat, topics, type Amiss } from './talk';
import { FAR_OFF, furniture, turned, war } from './rooms';
import { lastNight } from './lastbeach';
import { poured } from './glass';
import { goTo } from './ways';

/** How many excuses win the dishes, and how many wrong ones lose them. */
export const SINK_WIN = 3;
export const SINK_LOSE = 2;
/** What there is to be got through at dinner, and how much of it a dead man can manage. */
export const PLATES = 4;
export const FERRAN_EATS = 2;

export const UPHILL: readonly Place[] = ['hill', 'still', 'house', 'deck'];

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
  if (!s.flags.hat) return paco(seeksHat(s) ? 'use.hill' : 'use.hill2');
  if (s.flags.sawHill) return goTo(s, 'hill');
  return [
    ...goTo(s, 'hill'), flag('sawHill'),
    ...say('troll', 'troll.halt'), ...paco('troll.sign'), ...say('troll', 'troll.spelling', 'troll.grew'), ...paco('troll.toll'), ...say('troll', 'troll.tin', 'troll.rules'),
    ...paco('troll.rude'), ...say('troll', 'troll.rhyme'), ...say('goat', 'goat.meh'), flag('troll')
  ];
}

// The distillery.

const LIT = (s: Story, weather = s.weather, hung = s.flags.hung, stood = s.flags.stood): boolean => !s.flags.angels && !!hung && !!stood && weather === 'sun';

/** The wood warms, the smell goes up, and up there something turns over. */
export function wake(): Beat[] {
  return [
    ...say('title', 'wake.smell'), cue('wake'), ...say('gordon', 'wake.morning'), ...say('remei', 'wake.tuesday'), ...say('gordon', 'wake.yes'),
    flag('angels', 'gasp'), ...paco('wake.wings'),
    change(x => {
      delete x.flags.hung;
      delete x.flags.stood;
      x.items.push(...(['empty', 'full'] as const).filter(i => !x.items.includes(i)));
    }, 'pack'), ...paco('wake.casks'),
    ...say('remei', 'wake.look'), ...say('gordon', 'wake.fernando'), ...paco('wake.paco'), ...say('remei', 'wake.said'), talk('angels')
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
      if (spot === 'hook' && (item === 'tin' || item === 'boot')) return paco(`hook.${item}`);
      return paco(spot === 'hook' ? 'hook.light' : 'patch.no');
    }
    if (verb === 'take' && there) return [change(x => void delete x.flags[key]), gain(mine), ...paco('hook.back')];
    if (verb === 'use' && spot === 'hook' && there) return paco('hook.back2');
    if (verb === 'look' && there) return paco(spot === 'hook' ? 'look.hookFull' : 'look.patchFull');
  }
  if (spot === 'angels') {
    if (item && angels && item === 'halo') {
      return [lose('halo'), ...say('gordon', 'halo.mine'), flag('halo'), ...say('remei', 'halo.straight'), ...say('gordon', 'halo.bless'), ...paco('halo.smell')];
    }
    if (item && !angels) return paco(item === 'pancetta' ? 'asleep.pancetta' : item === 'tin' || item === 'oil' || item === 'fishy' ? 'asleep.tin' : 'angels.asleep');
    if (item === 'pancetta') return say('gordon', 'show.angels.pancetta');
    if (item) return say('gordon', oneOf(s, 'show.angels.any1', 'show.angels.any2'));
    if (verb === 'talk' || (verb === 'use' && angels)) return angels ? chat(s, 'angels', 'ang.again', ...(s.flags.against ? (['idle.angels2'] as const) : []), 'idle.angels') : [...paco('angels.hello'), ...say('gordon', 'angels.snore'), ...paco(times(s, 'snored') % 2 ? 'angels.snore3' : 'angels.snore2'), again('snored')];
    if (verb === 'look') return angels ? paco('look.angelsUp') : turned(s, 'look.angels', 'look2.angels');
    if (verb === 'moan') return angels ? [...paco('moan.angels'), ...say('remei', 'moan.angelsBack')] : paco('moan.angelsOff');
  }
  return null;
}

// Can MacPuig.

function serve(s: Story): Beat[] {
  return [...say('avia', (['serve.1', 'serve.2', 'serve.3', 'serve.4'] as const)[Math.min(times(s, 'emptied'), PLATES - 1)]), gain('plate')];
}

/** One plate, one question, and she does not wait to be reminded. */
const OFFERS = ['avia.ask', 'avia.ask2', 'avia.ask3', 'avia.ask4'] as const;
const asks = (s: Story): Beat[] => [...say('avia', OFFERS[Math.min(times(s, 'asks'), OFFERS.length - 1)]), again('asks'), talk('avia')];
const offers = (s: Story): Beat[] => (topics(s, 'avia').length ? asks(s) : []);

const emptied: Beat[] = [lose('plate'), again('emptied')];

/** Eating one himself, which can be done once. */
export function eat(s: Story): Beat[] {
  if (s.place !== 'house') return paco('plate.away');
  if (!times(s, 'ate')) return [cue('eat'), ...emptied, again('ate'), ...paco('plate.good', 'plate.written'), ...say('avia', 'plate.clean'), ...offers(s)];
  return inTurn(s, 'full', 'plate.full1', 'plate.full2', 'plate.full3', 'plate.full4');
}

/** What is done to a thing he is carrying, where it matters where he is. */
export function held(s: Story, verb: Verb, item: Item): Beat[] | null {
  if (item === 'plate' && verb === 'use') return eat(s);
  if (s.place !== 'house') return null;
  // Sitting down, and not without company.
  if (item === 'pancetta' && verb === 'use' && has(s, 'plate')) return paco('use.pancettaSat');
  if (verb === 'moan') return offToWar(s, war(s, item));
  // The light, and the choir. It is still a cauliflower.
  if (item === 'plate' && verb === 'look' && times(s, 'look.plate') === 1) return [cue('cauliflower'), ...say('title', 'plate.light'), ...paco('plate.hopes'), again('look.plate')];
  return item === 'plate' && verb === 'look' ? [...paco('item.plate.look'), again('look.plate')] : null;
}

/** Everybody's first idea is to hide it on his person, and she can hear a floret drop. */
export function tuck(s: Story, where: Item): Beat[] | null {
  if (s.place !== 'house') return null;
  if (where === 'pancetta') return paco('tuck.pancetta');
  if (where === 'full') return paco('tuck.full');
  if (where !== 'empty' && where !== 'boot' && where !== 'towel') return null;
  return [...paco(`tuck.${where}`), ...say('avia', times(s, 'tucks') % 2 ? 'tuck.thud2' : 'tuck.thud'), again('tucks'), ...whispers(s)];
}

/** Whoever has hidden it twice and not thought of the other thing has it whispered to him. */
const whispers = (s: Story): Beat[] => (!times(s, 'ate') && !asked(s, 'ferran.tried') && times(s, 'tucks') + times(s, 'hides') > 0 ? [...say('ferran', 'ferran.tried'), ask('ferran.tried')] : []);

function dogs(s: Story, item: Item): Beat[] | null {
  // He had the one question, and it has been answered.
  if (item !== 'plate' && item !== 'pancetta') return s.flags.given && !['boot', 'list', 'fishy', 'bread'].includes(item) ? paco('show.dog.given') : null;
  if (s.flags.given) return paco('dog.enough');
  if (!has(s, 'plate')) return paco('dog.nose');
  // The second time everybody knows how it goes.
  if (times(s, 'offered')) return [...say('title', asked(s, 'choir') ? 'dog.back' : 'dog.back2'), again('offered'), cue('seats'), talk('sure1')];
  return [...say('title', 'dog.looks'), ...paco('dog.no'), ...say('dog', 'dog.says'), ...paco('dog.notthat'), again('offered'), cue('seats'), talk('sure1')];
}

/** Asked three times, because once would not be enough for anybody. */
export function sure(s: Story, id: string): Beat[] {
  const put = paco(`ask.${s.talk}.${id}` as LineKey);
  if (id === 'no') return [...put, talk(null), ...say('dog', 'dog.waits')];
  if (s.talk === 'sure1') return [...put, ...say('title', 'sure.two'), ask('choir'), talk('sure2')];
  if (s.talk === 'sure2') return [...put, ...say('title', 'sure.three'), talk('sure3')];
  return [
    ...put, talk(null), cue('pancetta'), ...paco('given.bye'), lose('pancetta'), ...emptied, flag('given', 'eat'),
    ...say('title', 'given.gone'), ...paco('given.taste'), ...say('dog', 'given.dog'), ...say('avia', 'given.avia'), ...offers(s)
  ];
}

export const farOff = (s: Story): boolean => asked(s, FAR_OFF);
function offToWar(s: Story, told: Beat[] | null): Beat[] | null {
  // Nobody who has sat down to ask him about his is anywhere else, but for the one that was left.
  if (!told || !has(s, 'plate') || times(s, 'ferran') !== 1) return told;
  // It is told every time, since that is the moment to do something about it.
  return [...told, ...say('title', 'war.away'), ...(farOff(s) ? [] : [ask(FAR_OFF)])];
}
/** Whether he has got up in the middle of his dinner. */
const dining = (s: Story): boolean => !!s.flags.sawHouse && !s.flags.washed && !asked(s, 'avia.table');

/** His place, and whatever is on the cloth in front of it: he sits down to it, and if there is a plate he eats it. */
function atTable(s: Story, verb: Verb, item?: Item): Beat[] | null {
  if (verb === 'moan') return offToWar(s, war(s, has(s, 'plate') ? 'plate' : 'cloth'));
  if (verb === 'look') return paco(has(s, 'plate') ? 'look.dinnerPlate' : 'look.dinner');
  if (verb === 'take') return say('avia', 'take.dinner');
  if (verb !== 'use' && verb !== 'give') return null;
  if (item && item !== 'plate') return item === 'pancetta' ? say('avia', 'avia.pancetta') : item === 'empty' || item === 'full' ? null : say('avia', 'show.dinner.any');
  return has(s, 'plate') ? eat(s) : avia(s);
}

function inHouse(s: Story, verb: Verb, spot: Spot, item?: Item): Beat[] | null {
  if (spot === 'dinner') return atTable(s, verb, item);
  if (verb === 'moan') return offToWar(s, war(s, spot));
  if (spot === 'front' && verb === 'use' && !item) {
    if (has(s, 'plate')) return say('avia', 'front.plate');
    return [...(dining(s) ? say('avia', oneOf(s, 'front.walk', 'front.walk2')) : []), ...goTo(s, 'hill')];
  }
  if (item === 'plate' && (verb === 'use' || verb === 'give')) {
    if (spot === 'ferran') {
      const n = times(s, 'ferran');
      if (n >= FERRAN_EATS) return say('ferran', 'ferran.full');
      // She has just seen him clear one. The next has to go by her while she is somewhere else, and there is one place she goes.
      if (n && !asked(s, FAR_OFF)) return times(s, 'ferran.looking') ? [...say('ferran', 'ferran.looking2'), again('ferran.looking')] : [...say('ferran', 'ferran.looking'), ...say('title', 'ferran.watched'), again('ferran.looking')];
      return [...emptied, again('ferran'), cue('eat'), ...(n ? say('ferran', 'ferran.two', 'ferran.gap') : [...say('ferran', 'ferran.one'), ...say('title', 'ferran.chair')]), ...(n || asked(s, 'ferran.tell') ? [] : [...paco('ferran.tell'), ...say('ferran', 'ferran.what'), ...paco('ferran.soup')]), ...say('avia', n ? 'plate.clean3' : 'plate.clean2'), ...(n ? [change(x => void (x.asked = x.asked.filter(a => a !== FAR_OFF)))] : []), ...offers(s)];
    }
    if (spot === 'plant') return inRound(s, 'plate.plant', 'plate.plant2');
    if (spot === 'sky') return paco('plate.window');
    if (spot === 'avia') return say('avia', 'plate.back');
    if (spot === 'basin') return [...say('avia', 'plate.basin'), again('war'), ask('war.heard')];
    if (spot === 'clock' || spot === 'telescope' || spot === 'trapdoor') return spot === 'trapdoor' ? paco('plate.trapdoor') : [...inTurn(s, 'hides', 'plate.hide', 'plate.hide2', 'plate.hide3'), ...whispers(s)];
    if (spot === 'soup' || spot === 'dresser' || spot === 'coats') return paco(`plate.${spot}`);
    if (spot === 'front') return say('avia', 'front.plate');
  }
  // Whoever has only her to win over is sent back to her, whatever he brings to the sink.
  if (spot === 'basin' && asked(s, 'avia.table') && !s.flags.washed && (verb === 'use' || verb === 'give' || verb === 'take')) return [...say('avia', 'use.basinAsk'), ...upToIt(s)];
  if (spot === 'dog') {
    const offered = item && dogs(s, item);
    if (offered) return offered;
    if (verb === 'talk') return s.flags.given && s.flags.against ? paco('dog.friend3') : s.flags.given ? [...paco('dog.friend'), ...say('dog', 'dog.friend2')] : [...paco('dog.hello'), ...say('dog', 'dog.says'), ...paco('dog.smells')];
  }
  if (spot === 'ferran' && !item) {
    if (verb === 'talk') return chat(s, 'ferran', times(s, 'ferran') ? 'fer.again' : 'fer.hello', ...(s.flags.washed ? [...(asked(s, 'gap') ? (['idle.ferran3'] as const) : []), ...(asked(s, 'war.you') ? (['idle.ferran4'] as const) : []), 'idle.ferran2' as const] : (['idle.ferran', 'idle.ferran5', 'idle.ferran6'] as const)));
  }
  if (spot === 'avia') {
    if (item === 'pancetta') return say('avia', 'avia.pancetta');
    if (verb === 'talk') return avia(s);
  }
  return null;
}

function avia(s: Story): Beat[] {
  const war = theWar(s);
  if (war.length) return war;
  if (s.flags.washed) {
    // Once he is out of the room.
    if (times(s, 'after') === 1) {
      return [...say('title', 'knows.wall'), ...say('avia', 'knows.place'), ...paco('knows.you'), ...say('avia', 'knows.funeral'), ...say('ferran', 'knows.who'), ...say('avia', 'knows.draught'), again('after')];
    }
    const said: LineKey[] = [...(asked(s, 'war.you') ? (['avia.go5'] as const) : []), ...(asked(s, 'gap') ? (['avia.go6'] as const) : []), 'avia.go', 'avia.go2', 'avia.go3', 'avia.go4'];
    return [...say('avia', said[(times(s, 'after') + Number(times(s, 'after') < 2)) % said.length]), again('after')];
  }
  if (has(s, 'plate')) return say('avia', oneOf(s, 'avia.eat1', 'avia.eat2', 'avia.eat3'));
  if (asked(s, 'avia.table')) {
    return [...paco(times(s, 'pudding') ? 'sink.again' : 'sink.ask'), ...say('avia', times(s, 'pudding') ? 'sink.still' : 'sink.never'), ...upToIt(s)];
  }
  if (times(s, 'emptied') > times(s, 'questions')) return asks(s);
  return serve(s);
}

/** She is between him and the sink, whether he has asked her for it or gone to it. */
function upToIt(s: Story): Beat[] {
  const first = unheard(s, s.turn);
  return [
    ...(times(s, 'pudding') ? [] : [...say('ferran', 'sink.ferran'), ask('ferran.tell')]), ...puts(s, first),
    change(x => {
      x.talk = 'washing';
      x.duel = { excuse: first, right: 0, wrong: 0 };
    })
  ];
}

/** The next of hers that he has not been given yet, from `from` on: whoever is sent back to his pudding does not come back to the same ones. */
function unheard(s: Story, from: number): Excuse {
  const all = EXCUSES.map((_, i) => EXCUSES[(from + i) % EXCUSES.length]);
  return all.find(e => !asked(s, `av.${e}`) && e !== s.duel.excuse) ?? all[0];
}
/** Whether he has had the measure of her, which takes one: after that she only has to look at a thing, and he may answer before she has said it. */
export const byEye = (s: Story): boolean => s.talk === 'washing' && s.duel.right > 0 && s.duel.excuse !== 'final';
const glances = (s: Story, excuse: Excuse): Beat[] => [...(asked(s, 'sink.eye') ? [] : [...say('fernando', 'sink.eye'), ask('sink.eye')]), ...say('title', `eye.${excuse}`)];
/** And in other words, when he has. */
const puts = (s: Story, excuse: Excuse): Beat[] => [...say('avia', asked(s, `av.${excuse}`) ? `av.${excuse}2` : `av.${excuse}`), ask(asked(s, `av.${excuse}`) ? `av.${excuse}2` : `av.${excuse}`)];

/** The pub's answers in the wrong place, as she takes them. */
const SCRUBS: Amiss = { wallet: ['granny', 'ferry'], last: ['ferry'], granny: ['ferry'], ferry: ['granny'], any: ['wallet', 'last', 'wee'] };

/** A man who has spent all day getting out of the dishes, fighting to do them, with the same six answers. */
export function scrub(s: Story, id: string): Beat[] {
  const now = s.duel.excuse as Excuse | 'final';
  // It is a while since the pub, and he was there as well.
  if (id === 'how') return [...paco('ask.washing.how'), ...say('fernando', 'sink.how', `ex.${now}` as LineKey)];
  // He gets in first, and she says it all the same.
  const beats = [...paco(`an.${id}` as LineKey), ...(byEye(s) ? puts(s, now as Excuse) : [])];
  if (now === 'final') {
    if (id !== 'pay') return [...beats, ...say('avia', 'sink.no'), ...say('ferran', 'sink.prompt')];
    return [
      ...beats, over, ...say('title', 'sink.clock'), ...say('ferran', 'sink.stands'), ...say('avia', 'sink.sponge'),
      cue('wash'), ...paco('sink.one'), ...say('title', s.flags.served ? 'sink.voice2' : 'sink.voice'), ...paco('sink.done'), ...say('avia', 'sink.rewash'), flag('washed'),
      ...say('avia', 'sink.cloth'), gain('cloth'), ...say('avia', 'sink.icecream'), gain('tenner'), ...say('avia', 'sink.glass'), cue('drop'),
      ...say('title', 'sink.pause'), ...paco('sink.more'), ...say('fernando', 'sink.fernando'), ...lastNight(s)
    ];
  }
  const won = id === now;
  const right = s.duel.right + Number(won);
  const wrong = s.duel.wrong + Number(!won);
  const missed = id === 'pay' ? [...say('avia', 'scr.pay'), ...say('ferran', 'scr.keep')] : amiss(s, 'avia', 'scr.miss', now, id, SCRUBS, oneOf(s, 'scr.miss1', 'scr.miss2'));
  if (wrong >= SINK_LOSE) return [...beats, ...missed, over, ...say('avia', 'pud.sit'), ...inTurn(s, 'pudding', 'pud.1', 'pud.2', 'pud.3')];
  const next = right >= SINK_WIN - 1 ? 'final' : unheard(s, EXCUSES.indexOf(now) + 1);
  return [
    ...beats, ...(won ? [...say('avia', `scr.hit.${now}`), ...(right >= SINK_WIN - 1 ? say('title', 'scr.hit3') : right === 1 && times(s, 'pudding') ? say('avia', 'scr.hit4') : [])] : missed), ...(next === 'final' ? say('avia', 'av.final') : right ? glances(s, next) : puts(s, next)),
    change(x => void (x.duel = { excuse: next, right, wrong, song: won ? [...(s.duel.song ?? []), id] : s.duel.song ?? [] }))
  ];
}

// The road between them.

const BEYOND: readonly Spot[] = ['still', 'gate', 'cow', 'signpost', 'flock'];

function onHill(s: Story, verb: Verb, spot: Spot, item?: Item): Beat[] | null {
  if (BEYOND.includes(spot) && !s.flags.crossed && verb !== 'look' && verb !== 'moan') {
    // Each of them once in its own words, and after that it is only the bridge.
    const own = `far.${spot}` as LineKey;
    return asked(s, own) ? inTurn(s, 'far', 'hill.bridge', 'hill.bridge2', 'hill.bridge3') : [...paco(own), ask(own)];
  }
  if (item && spot === 'troll') {
    if (item === 'towel' && s.flags.crossed) return [lose('towel'), flag('scarf'), ...say('troll', 'scarf.on'), ...paco('scarf.cow'), ...say('troll', 'scarf.keep')];
    if (item === 'thistle') return say('troll', 'show.troll.thistle');
    if (item === 'tenner' || item === 'pound') return say('troll', 'show.troll.money');
    if (item === 'pancetta' || item === 'boot') return say('troll', `show.troll.${item}`);
    // The best of them are on the back of it, and reading them out is how it is done.
    if (item === 'receipt' && !s.flags.crossed && noted(s).length) return [...paco('troll.notes'), ...say('troll', 'troll.notes2'), ...flyting(s)];
    return say('troll', (['show.troll.any1', 'show.troll.any2', 'show.troll.any3', 'show.troll.any4'] as const)[times(s, 'shown.troll') % 4]).concat(again('shown.troll'));
  }
  if (item === 'towel' && spot === 'cow') return paco('cow.towel');
  if (item) return null;
  switch (verb) {
    case 'talk':
      if (spot === 'troll') return s.flags.crossed ? mild(s) : flyting(s);
      if (spot === 'goat') return goatTalk(s);
      if (spot === 'flock') return [...paco('talk.flock'), ...say('sheep', 'sheep.baa'), ...paco('talk.flock2')];
      if (spot === 'cow') return [...paco('talk.cowHome'), cue('moo'), ...say('cow', 'cow.moo'), ...paco('talk.cowHome2')];
      return null;
    case 'look':
      if (spot === 'bridge' && asked(s, 'troll.named') && !asked(s, 'read.named')) return [...paco('look.bridgeNamed'), ask('read.named')];
      if (spot === 'bridge' && carved(s) && !(times(s, 'read') % 2)) return [...paco(`cv.${carved(s)!}`, 'look.carved'), again('read')];
      if (spot === 'bridge' && carved(s)) return [...paco('look.bridge'), again('read')];
      if (spot === 'troll') return s.flags.scarf || s.flags.crossed ? paco(s.flags.scarf ? 'look.trollScarf' : 'look.trollMild') : turned(s, 'look.troll', 'look2.troll');
      return null;
    case 'use':
      if (spot === 'lane') return goTo(s, 'square');
      if (spot === 'bridge') return s.flags.crossed ? paco('use.bridge') : say('troll', 'troll.no');
      if (spot === 'still') {
        return [cue('door'), ...goTo(s, 'still'), ...(s.flags.sawStill ? [] : [flag('sawStill'), ...paco('still.first', 'still.nobody'), ...say('gordon', 'angels.snore'), ...paco('still.what')])];
      }
      if (spot === 'gate') return gate(s);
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
  // Up from the table in the middle of it, there is one thing that she can have gone out for.
  if (s.flags.sawHouse && dining(s) && times(s, 'emptied') < PLATES && !has(s, 'plate')) {
    return [cue('door'), ...goTo(s, 'house'), ...say('avia', times(s, 'emptied') > times(s, 'questions') ? 'gate.owed' : 'gate.room'), cue('sit'), ...(times(s, 'emptied') > times(s, 'questions') ? [] : serve(s))];
  }
  if (s.flags.sawHouse) return [cue('door'), ...goTo(s, 'house')];
  return [
    ...paco('gate.breath'), cue('door'), ...goTo(s, 'house'), flag('sawHouse'), ...say('dog', 'house.dog'), ...say('avia', 'house.hat'), flag('pegged', 'take'), ...say('title', 'house.peg'), ...say('avia', 'house.thin'), ...paco('house.paco'),
    ...say('avia', 'house.know'), cue('sit'), ...paco('house.question'), ...say('avia', 'house.rule'), ...paco('house.meat'), ...say('avia', 'house.veg'), ...serve(s)
  ];
}

/** Whatever is particular to the places up there. The rest is as everywhere. */
export function uphill(s: Story, verb: Verb, spot: Spot, item?: Item): Beat[] | null {
  const own = s.place === 'hill' ? onHill : s.place === 'still' ? inStill : s.place === 'house' ? inHouse : null;
  return own && (own(s, verb, spot, item) ?? furniture(s, verb, spot, item));
}

/** The answers up there that do more than answer. */
export function answered(s: Story, topic: string, put: Beat[], answer: () => Beat[]): Beat[] | null {
  switch (topic) {
    case 'angels.drink':
      return [
        ...put, ask(topic), ...say('remei', 'tell.angels.drink'), cue('swig'), ...paco('drink.petrol'), ...say('title', 'drink.pause'), ...paco('drink.good'), ...say('gordon', 'drink.told'),
        ...say('remei', 'drink.avia'), ...say('title', 'drink.cross'), ...paco('drink.who'), ...say('gordon', 'drink.hungry'), flag('sent')
      ];
    case 'angels.glass':
      return [...put, ask(topic), ...poured(), talk(null)];
    case 'granny.halo':
      return [...put, ...answer(), gain('halo'), ask(topic)];
    case 'ferran.war':
      // He is only frank about how he comes by it once it is out.
      return asked(s, 'ferran.tell') ? null : [...put, ask(topic), ...say('ferran', 'fwar.hush')];
    case 'avia.first':
    case 'avia.second':
    case 'avia.which':
      // And the next plate, since that is what the question was for.
      return [...put, ask(topic), ...answer(), again('questions'), talk(null), ...serve(s)];
    case 'avia.table':
      return [...put, ask(topic), ...answer(), again('questions'), talk(null), cue('rise'), cue('follow')];
    case 'avia.war':
      return [...put, ask(topic), ...answer(), ...(topics(s, 'avia').length ? [] : [talk(null)])];
  }
  return null;
}
