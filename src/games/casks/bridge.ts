/**
 * The troll's bridge, which is crossed by being rude in rhyme: who teaches him
 * what, which verse the troll sings next, and what a wrong answer gets.
 */
import { stirred } from './asides';
import { BLUNT, VERSES, again, ask, asked, change, cue, flag, inTurn, paco, say, talk, times, type Beat, type Speaker, type Story, type Verb, type Verse } from './beats';
import type { LineKey } from './lines/en';
import type { Place, Spot } from './places';
import { topics } from './talk';
import { meanwhile } from './ways';

/** How many of the troll's verses have to be answered, and how many he may leave him speechless with. */
export const BRIDGE_WIN = 4;
export const BRIDGE_LOSE = 3;
/** How many verses there are to choose an answer from at a time. */
export const ROOM = 5;

/** The end of a bout, whichever way it went. */
export const over = change(x => {
  x.talk = null;
  x.duel = { excuse: null, right: 0, wrong: 0 };
});

/** The verses he has an answer to. */
export const known = (s: Story): Verse[] => VERSES.filter(v => s.verses.includes(v));
/** Whether he has every rude thing there is to be had. */
export const wicked = (s: Story): boolean => [...VERSES, ...BLUNT].every(v => s.verses.includes(v));
/** Whether the words that rhyme are to be picked out for him: only once he has been in the burn for it. */
export const hears = (s: Story): boolean => times(s, 'burn') > 0;
/** How many can be won, and how many lost: once he has crossed it is for the pleasure of it, and goes on. */
export const boutOf = (s: Pick<Story, 'flags'>): readonly [win: number, lose: number] => [s.flags.crossed ? VERSES.length + BLUNT.length : BRIDGE_WIN, BRIDGE_LOSE];

// Who teaches him.

/** Which question gets him which. */
export const TAUGHT: Partial<Record<string, string>> = {
  'hamish.insult': 'coat', 'nuria.insult': 'school', 'champion.insult': 'plate', 'granny.insult': 'born', 'granny.earrings': 'clock', 'granny.half': 'park', 'captain.insult': 'door', 'fisher.insult': 'boot',
  'gerald.insult': 'undone', 'mum.insult': 'tired'
};
/** Where the nearest of them are, for the hints. */
export const TEACHERS: readonly (readonly [verse: Verse, spot: Spot, place: Place, weather?: readonly Story['weather'][]])[] = [
  ['coat', 'hamish', 'square'], ['school', 'nuria', 'square'], ['string', 'band', 'square'], ['head', 'tower', 'square'],
  ['plate', 'dolors', 'pub'], ['born', 'granny', 'pub'], ['door', 'captain', 'harbour', ['sun', 'wind']], ['boot', 'fisher', 'harbour', ['sun', 'wind']]
];
export const learnt = (id: string): Beat => change(s => void (s.verses.includes(id) || s.verses.push(id)));

/** Whoever has no list of questions to be asked, and says it straight out. */
const LESSONS: Partial<Record<Spot, { verb: Verb; id: string; told: readonly (readonly [Speaker, ...LineKey[]])[] }>> = {
  band: { verb: 'talk', id: 'string', told: [['paco', 'lesson.band'], ['piper', 'lesson.band2'], ['paco', 'lesson.band3'], ['piper', 'lesson.band4']] },
  tower: { verb: 'talk', id: 'head', told: [['paco', 'lesson.tower'], ['tower', 'lesson.tower2', 'lesson.tower3'], ['paco', 'lesson.tower4']] },
  gull: { verb: 'talk', id: 'hat', told: [['paco', 'lesson.gull'], ['gull', 'gull.says'], ['fernando', 'lesson.gull2'], ['paco', 'lesson.gull3'], ['fernando', 'lesson.gull4']] },
  statue: { verb: 'look', id: 'town', told: [['paco', 'lesson.statue', 'lesson.statue2']] },
  lawyer: { verb: 'talk', id: 'legal', told: [['paco', 'ask.lawyer.insult'], ['lawyer', 'tell.lawyer.insult', 'insult.lawyer']] }
};
/** Something rude from somebody who has been waiting to be asked. */
export function lesson(s: Story, verb: Verb, spot: Spot): Beat[] | null {
  const l = LESSONS[spot];
  if (!l || l.verb !== verb || !s.flags.troll || s.verses.includes(l.id)) return null;
  return [...l.told.flatMap(([who, ...lines]) => say(who, ...lines)), learnt(l.id)];
}

/** The goat gives it to whoever asks a third time, or has been in the water as often. */
const goatly = (s: Story): Beat[] => (s.verses.includes('chair') ? [] : [...say('goat', 'lesson.goat'), ...say('fernando', 'lesson.goat2'), learnt('chair')]);

/** Whoever has taught him all there is has nothing to add to it but this. */
function prize(s: Story): Beat[] {
  if (!wicked(s) || times(s, 'rosette')) return [];
  return [...say('title', 'prize.stands'), ...paco('prize.mine'), cue('bleat'), ...say('goat', 'prize.word'), ...say('troll', 'prize.never'), again('rosette')];
}

export function goatTalk(s: Story): Beat[] {
  const n = times(s, 'goat');
  const won = s.flags.crossed ? prize(s) : [];
  if (won.length) return won;
  if (!n) return [cue('bleat'), ...paco('goat.chat'), ...say('goat', 'goat.meh'), again('goat')];
  if (n > 1 && !s.verses.includes('chair')) return [cue('bleat'), ...paco('goat.chat4'), ...goatly(s), again('goat')];
  return [cue('bleat'), ...paco('goat.chat2'), ...say('goat', 'goat.meh'), ...paco('goat.chat3'), again('goat')];
}

/** Those who want to know how theirs went, and who says what about it. */
const WENT: Partial<Record<Spot, readonly [id: string, who: Speaker]>> = {
  hamish: ['coat', 'hamish'], nuria: ['school', 'nuria'], tower: ['head', 'tower'], band: ['string', 'piper'], dolors: ['plate', 'dolors'], quim: ['park', 'quim'], captain: ['door', 'captain'], fisher: ['boot', 'fisher'],
  gull: ['hat', 'fernando'], lawyer: ['legal', 'lawyer'], gerald: ['undone', 'gerald']
};
export function went(s: Story, spot: Spot): Beat[] {
  if (!s.flags.crossed) return [];
  // Two of them at the one table.
  const [id, who] = spot === 'granny' ? (times(s, 'used.born') && !asked(s, 'went.born') ? (['born', 'granny'] as const) : (['clock', 'crowd'] as const)) : (WENT[spot] ?? []);
  if (!id || !who || !times(s, `used.${id}`) || asked(s, `went.${id}`) || stirred(s, spot === 'band' ? 'piper' : spot).length) return [];
  return [...say(who, `went.${id}` as LineKey), ask(`went.${id}`)];
}

// The bout.

const from = <T>(list: readonly T[], n: number): T[] => list.map((_, i) => list[(i + n) % list.length]);

/**
 * What he is going to sing, in order. Four that can be answered, if there are
 * four, the more personal the later; one that cannot, early enough to be met;
 * and something plain for whoever has a plain thing to say. Another one every time.
 */
export function programme(s: Story): string[] {
  const n = times(s, 'bouts');
  const plain = BLUNT.find(b => s.verses.includes(b) && !times(s, `used.${b}`));
  if (s.flags.crossed) {
    const all: string[] = from(VERSES, n * 5);
    if (plain) all.splice(3, 0, plain);
    return all;
  }
  const mine = from(known(s), n * 3);
  const others = from(VERSES.filter(v => !mine.includes(v)), n);
  const song: string[] = [...VERSES.filter(v => mine.slice(0, BRIDGE_WIN).includes(v)), ...mine.slice(BRIDGE_WIN)];
  if (plain) song.splice(3, 0, plain);
  song.splice(song.length ? 1 + (n % 3) : 0, 0, ...others.slice(0, 1));
  return mine.length < BRIDGE_WIN ? [...song, ...others.slice(1)] : song;
}

const BLUNTLY = (id: string): boolean => (BLUNT as readonly string[]).includes(id);
const sings = (id: string): Beat[] => [...(BLUNTLY(id) ? say('troll', 'tro.prose') : []), ...say('troll', `tv.${id}` as LineKey)];

function begins(s: Story): Beat[] {
  const [first, ...song] = programme(s);
  return [
    ...sings(first), again('bouts'),
    change(x => {
      x.talk = 'troll';
      x.duel = { excuse: first as Verse, right: 0, wrong: 0, song };
    })
  ];
}

export function flyting(s: Story): Beat[] {
  return [
    ...say('troll', times(s, 'burn') ? 'troll.again' : 'troll.first'),
    ...(known(s).length < BRIDGE_WIN && !asked(s, 'verses') ? [...paco('troll.none'), ...say('goat', 'goat.meh'), ...say('troll', 'troll.learn'), ask('verses')] : []),
    ...begins(s)
  ];
}

/** Once they have made it up he is glad of anybody, and out of practice. */
export function mild(s: Story): Beat[] {
  const open = topics(s, 'ramon').some(id => id !== 'bout');
  return [...say('troll', open ? 'ram.hello' : !s.flags.scarf ? 'idle.ramon' : s.turn % 2 ? 'idle.ramon2' : 'ram.rusty'), talk('ramon')];
}
export const friendly = (s: Story): Beat[] => [...say('troll', times(s, 'friendly') ? 'fri.again' : 'fri.hello'), again('friendly'), ...begins(s)];

/** The wrong answers that go so badly together that he has something to say about it, by what he sang. */
const PAIRS: Partial<Record<string, readonly Verse[]>> = {
  park: ['coat', 'plate', 'hat', 'boot', 'door'], coat: ['plate', 'hat', 'door', 'born'], plate: ['coat', 'hat', 'clock', 'door', 'born'], hat: ['head', 'chair', 'born'], string: ['clock', 'door'], boot: ['plate', 'born'],
  head: ['plate', 'hat', 'chair', 'born'], school: ['born'], chair: ['hat'], clock: ['boot'], town: ['hat', 'door'], door: ['hat', 'head'], born: ['park', 'plate', 'boot', 'head']
};
/** And what he makes of each of them by itself, the first time that he hears it out of its place. */
const missOf = (s: Story, now: string, id: string): LineKey | undefined => {
  if (!(VERSES as readonly string[]).includes(id)) return undefined;
  const own = PAIRS[now]?.includes(id as Verse) ? [`tro.miss.${now}.${id}`] : [];
  return [...own, `tro.miss.any.${id}`].find(line => !asked(s, line)) as LineKey | undefined;
};
/** After that he goes over it as he was trained to. */
const MISSES = ['tro.miss1', 'tro.miss2', 'tro.miss3', 'tro.miss4', 'tro.miss5'] as const;

/** Three goes at it all by himself, and none of them any good. */
const OWN = [['cv.sorry', 'tro.sorry'], ['cv.sorry2', 'tro.sorry2'], ['cv.sorry3', 'tro.sorry3']] as const;
const mine = (s: Story) => OWN[(s.duel.wrong + times(s, 'burn')) % OWN.length];

/** What there is to answer him with: the right one if he has it, and first of all the wrong ones that would be worth it. */
export function retorts(s: Story): { id: string; line: LineKey }[] {
  const now = s.duel.excuse as string;
  const wrong = s.verses.filter(v => v !== now && !BLUNTLY(v));
  const worth = wrong.filter(v => PAIRS[now]?.includes(v as Verse) && !asked(s, `tro.miss.${now}.${v}`));
  const rest = from(wrong.filter(v => !worth.includes(v)), s.duel.right + s.duel.wrong);
  const show = [...(s.verses.includes(now) && !BLUNTLY(now) ? [now] : []), ...worth, ...rest].slice(0, ROOM);
  return [
    // In the order he learnt them, which gives nothing away.
    ...s.verses.filter(v => show.includes(v)), ...s.verses.filter(BLUNTLY)
  ].map(id => ({ id, line: `cv.${id}` as LineKey })).concat(
    { id: 'sorry', line: mine(s)[0] },
    now === 'final' ? [{ id: 'wait', line: 'cv.wait' }] : s.flags.crossed ? [{ id: 'enough', line: 'cv.enough' }] : []
  );
}

const BURNT: LineKey[] = ['burn.1', 'burn.2', 'burn.3', 'burn.4'];
const HITS = ['tro.hit1', 'tro.hit2', 'tro.hit3', 'tro.hit4'] as const;
const KIND = ['fri.hit1', 'fri.hit2', 'fri.hit3', 'fri.hit4', 'fri.hit5'] as const;
/** The answers that get more out of him than a groan. */
const STRUCK: readonly string[] = ['chair', 'head', ...BLUNT];

/** The last of it, when it is only for fun. */
function shake(s: Story, right: number, ...last: Beat[]): Beat[] {
  const best = right > times(s, 'best');
  return [...last, over, ...(best ? [...say('troll', 'fri.best'), change(x => void (x.count.best = right))] : []), ...prize(s)];
}

export function flyte(s: Story, id: string): Beat[] {
  const now = s.duel.excuse as string;
  const beats = paco(id === 'sorry' ? mine(s)[0] : (`cv.${id}` as LineKey));
  if (id === 'enough') return shake(s, s.duel.right, ...beats, ...say('troll', 'fri.enough'));
  if (now === 'final') {
    if (id !== 'wait') return [...beats, ...say('troll', 'tv.no'), ...say('goat', 'goat.back')];
    return [
      ...beats, cue('hush'), ...say('title', 'mumcall.quiet'), cue('ring'), ...say('troll', 'mumcall.what'), ...paco('mumcall.foryou'), over,
      cue('gasp'), ...say('title', 'mumcall.goes'), ...say('troll', 'mumcall.back', 'mumcall.scarf', 'mumcall.eating', 'mumcall.cross'), flag('crossed', 'cross'),
      ...paco('mumcall.how'), ...say('goat', 'goat.meh'),
      ...meanwhile(s, ...say('avia', 'mean.across'), ...say('ferran', 'mean.plate'), ...say('avia', 'mean.four'), ...say('dog', 'mean.hall'))
    ];
  }
  const won = id === now;
  // The one thing a mother can say to anybody. Out of its place it wins nothing, and nobody gets over it.
  if (id === 'tired' && !won) return [...beats, ...say('troll', 'tro.tired', `tv.${now}` as LineKey)];
  const right = s.duel.right + Number(won);
  const wrong = s.duel.wrong + Number(!won);
  const own = missOf(s, now, id);
  const missed: Beat[] = own
    ? [...say('troll', own), ask(own)]
    : [...say('troll', id === 'sorry' ? mine(s)[1] : BLUNTLY(id) ? (`tro.${id}` as LineKey) : MISSES[times(s, 'missed') % MISSES.length]), ...(id === 'sorry' || BLUNTLY(id) ? [] : [again('missed')])];
  if (wrong >= BRIDGE_LOSE) {
    if (s.flags.crossed) return shake(s, right, ...beats, ...missed, ...say('troll', 'fri.over'));
    return [...beats, ...missed, ...say('troll', 'tro.lost'), over, cue('dunk'), ...inTurn(s, 'burn', ...BURNT), cue('climb'), ...(times(s, 'burn') === 2 ? goatly(s) : [])];
  }
  // What he could have answered comes round again before the end.
  const left = s.duel.song ?? [];
  const [next, ...song] = [...(left.length || (s.flags.crossed && right + wrong > 1) ? left : programme(s).filter(v => v !== now)), ...(!won && s.verses.includes(now) ? [now] : [])];
  const struck: Beat[] = STRUCK.includes(id) ? [...say('troll', `tro.yes.${id}` as LineKey), ...(BLUNTLY(id) ? [] : say('goat', 'goat.meh'))] : [];
  const hit: Beat[] = [
    ...(right % 2 && !struck.length ? [cue('bleat'), ...say('goat', 'goat.ha')] : []), ...struck, again(`used.${id}`),
    ...say('troll', s.flags.crossed ? KIND[(right - 1) % KIND.length] : HITS[right - 1])
  ];
  if (s.flags.crossed && !next) return shake(s, right, ...beats, ...(won ? hit : missed), ...say('troll', 'fri.all'));
  const last = !s.flags.crossed && right === BRIDGE_WIN;
  return [
    ...beats, ...(won ? hit : missed), ...(last ? say('troll', 'tv.final') : sings(next)),
    change(x => void (x.duel = { excuse: last ? 'final' : (next as Verse), right, wrong, song }))
  ];
}

/** He shouts back the worst thing that anybody has ever said to him, so as not to lose it. */
export function parting(s: Story): Beat[] {
  const best = [...VERSES].reverse().find(v => times(s, `used.${v}`));
  return [...(best ? say('troll', 'bye.best', `cv.${best}`) : []), ...(s.flags.scarf ? say('troll', 'bye.troll') : [])];
}
