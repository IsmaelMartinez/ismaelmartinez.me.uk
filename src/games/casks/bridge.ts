/**
 * The troll's bridge, which is crossed by being rude in rhyme: who teaches him
 * what, which verse the troll sings next, and what a wrong answer gets.
 */
import { stirred } from './asides';
import { BLUNT, VERSES, again, ask, asked, change, cue, flag, inTurn, lineIn, paco, say, talk, times, type Beat, type Speaker, type Story, type Verb, type Verse } from './beats';
import { named } from './echoes';
import type { LineKey } from './lines/en';
import type { Place, Spot } from './places';
import { topics } from './talk';
import { meanwhile } from './ways';

/** How many of the troll's verses have to be answered, and how many he may leave him speechless with. */
export const BRIDGE_WIN = 4;
export const BRIDGE_LOSE = 3;
/** How many verses there are to choose an answer from at a time, and beside the plain things when it is one of those that is wanted. */
export const ROOM = 5;
const ROOM_PLAIN = 3;
/** How many rounds there are of it when it is only for fun. */
export const ROUNDS = BRIDGE_WIN;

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
// Who teaches him.

/** Which question gets him which. */
export const TAUGHT: Partial<Record<string, string>> = {
  'hamish.insult': 'coat', 'nuria.insult': 'school', 'champion.insult': 'plate', 'granny.insult': 'born', 'granny.earrings': 'clock', 'regular.insult': 'park', 'captain.insult': 'door', 'fisher.insult': 'boot',
  'gerald.insult': 'undone', 'mum.insult': 'tired'
};
/** Where they all are, for the hints: first whoever is on his way, and then the ones who have to be thought of. */
export const TEACHERS: readonly (readonly [verse: Verse, spot: Spot, place: Place, weather?: readonly Story['weather'][]])[] = [
  ['coat', 'hamish', 'square'], ['school', 'nuria', 'square'], ['string', 'band', 'square'], ['head', 'tower', 'square'], ['chair', 'goat', 'hill'],
  ['hat', 'gull', 'square', ['sun', 'rain', 'wind']], ['plate', 'dolors', 'pub'], ['park', 'quim', 'pub'], ['born', 'granny', 'pub'], ['clock', 'granny', 'pub'],
  ['door', 'captain', 'harbour', ['sun', 'wind']], ['boot', 'fisher', 'harbour', ['sun', 'wind']], ['town', 'statue', 'square']
];
const learnt = (id: string): Beat => change(s => void (s.verses.includes(id) || s.verses.push(id)));
/** What he has been taught goes down on the back of the receipt, which he says once. */
export const learns = (s: Story, id: string): Beat[] => [learnt(id), ...(asked(s, 'noted') ? [] : [...paco('note.first'), ask('noted')]), ...enough(s, id)];
/** Nobody need go round the whole island for what the bridge costs, and whoever has it is told so. */
const enough = (s: Story, id: string): Beat[] =>
  s.flags.crossed || asked(s, 'note.four') || new Set([...known(s), id].filter(v => !BLUNTLY(v))).size < BRIDGE_WIN ? [] : [...say('fernando', 'note.four'), ask('note.four')];

/** The verses there is nobody but a troll to have heard yet, those whose owner he has not been told of first. */
const unheard = (s: Story): Verse[] => {
  const all = TEACHERS.map(([verse]) => verse).filter(v => !s.verses.includes(v));
  return [...all.filter(v => !asked(s, `who.${v}`)), ...all.filter(v => asked(s, `who.${v}`))];
};
/** Whether what he has just been told is one that nobody has given him an answer to, or told him who would: that costs nothing, once. */
export const strange = (s: Story): boolean => {
  const now = s.duel.excuse as Verse;
  return s.talk === 'troll' && VERSES.includes(now) && !s.verses.includes(now) && !asked(s, `who.${now}`);
};
/** Who down there talks like that. What the picture shows is told, and Fernando works out the rest. */
const SHOWN: readonly string[] = ['string', 'hat', 'chair'];
export const whose = (id: string): Beat[] => say(SHOWN.includes(id) ? 'title' : 'fernando', `who.${id}` as LineKey);
/** The first thing that he has still to be taught, plain ones last. */
export const missing = (s: Story): string | undefined => [...unheard(s), ...BLUNT].find(v => !s.verses.includes(v));

// What he has written down.

export const noted = (s: Story): string[] => [...VERSES, ...BLUNT].filter(v => s.verses.includes(v));
/** The back of the receipt: what each of them ends on and who gave it him, and the whole of it for whoever asks. */
export const notebook = (s: Story): Beat[] => [lineIn('paco', wicked(s) ? 'note.all' : 'note.back', noted(s).length, VERSES.length + BLUNT.length), talk('notes')];
export const notes = (s: Story): { id: string; line: LineKey }[] => [...noted(s).map(id => ({ id, line: `note.${id}` as LineKey })), { id: 'bye', line: 'note.shut' }];
export const readNote = (id: string): Beat[] => (id === 'bye' ? [...paco('note.shut'), talk(null)] : paco(`cv.${id}` as LineKey));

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
  return [...l.told.flatMap(([who, ...lines]) => say(who, ...lines)), ...learns(s, l.id)];
}

/** The one at the foot of the tower heard the troll from down there, and does not wait to be asked. */
export const shouted = (s: Story): Beat[] => [...say('tower', 'lesson.heard'), ...lesson(s, 'talk', 'tower')!];

/** The goat gives it to whoever asks a second time, or has been in the water as often. */
const goatly = (s: Story): Beat[] => (s.verses.includes('chair') ? [] : [...say('goat', 'lesson.goat'), ...say('fernando', 'lesson.goat2'), ...learns(s, 'chair')]);

/** Whoever has taught him all there is has nothing to add to it but this. */
function prize(s: Story): Beat[] {
  if (!wicked(s) || times(s, 'rosette')) return named(s);
  return [...say('title', 'prize.stands'), ...paco('prize.mine'), cue('bleat'), ...say('goat', 'prize.word'), ...(asked(s, 'fri.own') ? [] : say('troll', 'prize.never')), again('rosette')];
}

/** It was in tax returns, and it has not lost its touch. */
const BOOKS: readonly (readonly [asks: LineKey, answers: LineKey, means: LineKey])[] = [
  ['goat.chat2', 'goat.meh', 'goat.chat3'], ['goat.office', 'goat.meh', 'goat.office2'], ['goat.hat', 'goat.meh', 'goat.hat2'], ['goat.books', 'goat.ha', 'goat.books2']
];
export function goatTalk(s: Story): Beat[] {
  const n = times(s, 'goat');
  const won = s.flags.crossed ? prize(s) : [];
  if (won.length) return won;
  if (!n) return [cue('bleat'), ...paco('goat.chat'), ...say('goat', 'goat.meh'), again('goat')];
  if (!s.verses.includes('chair')) return [cue('bleat'), ...paco('goat.chat4'), ...goatly(s), again('goat')];
  const [asks, answers, means] = BOOKS[times(s, 'books') % BOOKS.length];
  return [cue('bleat'), ...paco(asks), ...say('goat', answers), ...paco(means), again('goat'), again('books')];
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
  // He says which it is that he means, since there have been a good few of them.
  return [...paco((['went.used', 'went.used2', 'went.used3'] as const)[times(s, 'wents') % 3]), again('wents'), ...say(who, `went.${id}` as LineKey), ask(`went.${id}`)];
}

// The bout.

const from = <T>(list: readonly T[], n: number): T[] => list.map((_, i) => list[(i + n) % list.length]);

/**
 * What he is going to sing, in order. For his toll: whatever can be answered,
 * the first four of it the more personal the later, the first time he comes; one that nobody has heard
 * of, early on, for as long as there are any whose owner he has not been told
 * of; and something plain for whoever has a plain thing to say. For fun it is
 * four of what he knows, going on from where the last one stopped.
 */
export function programme(s: Story): string[] {
  const n = times(s, 'bouts');
  const plain = BLUNT.filter(b => s.verses.includes(b));
  const unused = plain.find(b => !times(s, `used.${b}`));
  const others = unheard(s);
  if (s.flags.crossed) {
    const four: string[] = from(from(known(s), n * ROUNDS).slice(0, ROUNDS), n);
    const one = unused ?? (n % 2 ? plain[(n >> 1) % plain.length] : undefined);
    if (one) four.splice(2, 1, one);
    return [...four, ...others].slice(0, ROUNDS);
  }
  const mine = from(known(s), n * 3);
  // Whoever has nothing at all is told of three of them for his trouble.
  const new_ = others.filter(v => !asked(s, `who.${v}`));
  if (!mine.length) return [...from(new_, n), ...from(others.filter(v => !new_.includes(v)), n)].slice(0, BRIDGE_LOSE);
  const song: string[] = [...from(VERSES.filter(v => mine.slice(0, BRIDGE_WIN).includes(v)), n), ...mine.slice(BRIDGE_WIN)];
  if (unused) song.splice(3, 0, unused);
  song.splice(1 + (n % 3), 0, ...from(new_, n).slice(0, 1));
  return song;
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

/** He is to say halt, and has only the one person to say it to. */
const HALTS = ['ram.hello', 'ram.hello2', 'ram.hello3'] as const;
/** Once they have made it up he is glad of anybody, and out of practice. */
export function mild(s: Story): Beat[] {
  const sign = named(s);
  if (sign.length) return [...sign, talk('ramon')];
  const open = topics(s, 'ramon').some(id => id !== 'bout');
  return [...say('troll', open ? HALTS[times(s, 'friendly') % HALTS.length] : !s.flags.scarf ? 'idle.ramon' : s.turn % 2 ? 'idle.ramon2' : 'ram.rusty'), talk('ramon')];
}

/** What he opens and closes with when it is only for fun: whatever is new with either of them, once, the latest of it first, and otherwise one of these by turns. */
type News = readonly (readonly [LineKey, (s: Story) => unknown])[];
const OPENS: News = [
  ['fri.open.tuesday', s => s.flags.against && asked(s, 'fri.open.steak')], ['fri.open.steak', s => s.flags.against], ['fri.open.dinner', s => s.flags.sawHouse], ['fri.open.scarf', s => s.flags.scarf]
];
const OPENS_ANY = ['fri.again', 'fri.again2', 'fri.again3', 'fri.again4'] as const;
const CLOSES: News = [['fri.close.tuesday', s => s.flags.against], ['fri.close.dinner', s => s.flags.washed], ['fri.close.scarf', s => s.flags.scarf]];
const CLOSES_ANY = ['fri.close1', 'fri.close2', 'fri.close3'] as const;
const PERFECT = ['fri.all', 'fri.all2', 'fri.all3', 'fri.all4'] as const;
const BEATEN = ['fri.over', 'fri.over2', 'fri.over3'] as const;
/** One of some lines by turns, counted by itself. */
const turnOf = (s: Story, what: string, lines: readonly LineKey[]): Beat[] => [...say('troll', lines[times(s, what) % lines.length]), again(what)];
const newsOr = (s: Story, news: News, what: string, lines: readonly LineKey[]): Beat[] => {
  const [first] = news.find(([line, so]) => so(s) && !asked(s, line)) ?? [];
  return first ? [...say('troll', first), ask(first)] : turnOf(s, what, lines);
};
export const friendly = (s: Story): Beat[] => [...(times(s, 'friendly') ? newsOr(s, OPENS, 'opened', OPENS_ANY) : say('troll', 'fri.hello')), again('friendly'), ...begins(s)];

/** The last verse that he won anything with, counted from one. An older story has only what he has ever used. */
const lastOf = (s: Story): number => times(s, 'won') || VERSES.reduce((at, v, i) => (times(s, `used.${v}`) ? i + 1 : at), 0);
/** The verse of his that is cut in the bridge, once he has done four out of four: the one that finished it. */
export const carved = (s: Pick<Story, 'count'>): Verse | undefined => VERSES[(s.count.carved ?? 0) - 1];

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
const mine = (s: Story) => OWN[(s.duel.wrong + times(s, 'free') + times(s, 'burn')) % OWN.length];

/** What he may say that is no answer to anything, and is not to look like one. */
export const ASIDES: readonly string[] = ['sorry', 'tired', 'enough', 'um', 'how'];

/** Whether it is still worth telling him that he looks tired: he has two things to say about it, and one more when he is on the last of it. */
const minds = (s: Story, now: string): boolean => (now === 'final' ? !times(s, 'tiredLast') : times(s, 'weary') < 2);

/** What there is to answer him with: the right one if he has it, and first of all the wrong ones that would be worth it. The plain things only come up where a plain thing is wanted, but for what his mother says, which nobody minds hearing. */
export function retorts(s: Story): { id: string; line: LineKey }[] {
  const now = s.duel.excuse as string;
  const plain = BLUNTLY(now);
  const wrong = s.verses.filter(v => v !== now && !BLUNTLY(v));
  const worth = wrong.filter(v => PAIRS[now]?.includes(v as Verse) && !asked(s, `tro.miss.${now}.${v}`));
  const rest = from(wrong.filter(v => !worth.includes(v)), s.duel.right + s.duel.wrong);
  const show = [...(s.verses.includes(now) && !plain ? [now] : []), ...worth, ...rest].slice(0, plain ? ROOM_PLAIN : ROOM);
  return [
    // In the order he learnt them, which gives nothing away.
    ...s.verses.filter(v => show.includes(v)), ...s.verses.filter(v => BLUNTLY(v) && (plain || (v === 'tired' && minds(s, now))))
  ].map(id => ({ id, line: `cv.${id}` as LineKey })).concat(
    { id: 'sorry', line: mine(s)[0] },
    now === 'final' ? [{ id: 'wait', line: 'cv.wait' }] : s.flags.crossed ? [{ id: 'enough', line: 'cv.enough' }] : []
  );
}

const BURNT: LineKey[] = ['burn.1', 'burn.2', 'burn.3', 'burn.4'];
const HITS = ['tro.hit1', 'tro.hit2', 'tro.hit3', 'tro.hit4'] as const;
/** What comes out of him instead of an insult, worse and worse at it every time, until on the quay there is nothing ugly left in him. */
const KIND = ['fri.hit1', 'fri.hit2', 'fri.hit3', 'fri.hit4', 'fri.hit5', 'fri.hit6', 'fri.hit7', 'fri.hit8', 'fri.hit9', 'fri.hit10', 'fri.hit11', 'fri.hit12'] as const;
/** Where he starts again once he has been through them: he has forgotten how the first few went. */
const KIND_AGAIN = 4;
const kindest = (n: number): LineKey => KIND[n < KIND.length ? n : KIND_AGAIN + ((n - KIND.length) % (KIND.length - KIND_AGAIN))];
/** Why he does not count one that nobody has taught him. */
const FREE = ['tro.free1', 'tro.free2', 'tro.free3'] as const;
/** The answers that get more out of him than a groan. */
const STRUCK: readonly string[] = ['chair', 'head', ...BLUNT];

/** What he says to whoever speaks before he has finished the big one. */
const HASTY = ['tv.no', 'tv.no2', 'tv.no3'] as const;
/** The one that he has written himself, for the goat, once they have done this a few times: and it has been saving one for him. */
const OWN_AT = 3;
const goats = (s: Story): Beat[] => (times(s, 'friendly') < OWN_AT || asked(s, 'fri.own') || (wicked(s) && !times(s, 'rosette')) ? [] : [...say('troll', 'fri.own1'), cue('bleat'), ...say('goat', 'goat.ha'), ...say('fernando', 'fri.own2'), ...say('troll', 'fri.own3'), ask('fri.own')]);

/** The last of it, when it is only for fun: how it went, and for four out of four a verse in the stone, once. */
function shake(s: Story, right: number, wrong: number, now: string, ...last: Beat[]): Beat[] {
  const clean = right === ROUNDS;
  const best = VERSES.indexOf(now as Verse) + 1 || lastOf(s);
  return [
    ...last, over, ...(clean ? turnOf(s, 'cleaned', PERFECT) : wrong >= BRIDGE_LOSE ? turnOf(s, 'beaten', BEATEN) : newsOr(s, CLOSES, 'closed', CLOSES_ANY)),
    ...(clean && best && !carved(s) ? [...say('troll', 'fri.best'), change(x => void (x.count.carved = best)), ...say('title', 'fri.carves')] : []), ...goats(s), ...prize(s)
  ];
}
/** Into the burn, and out of it. */
const soaked = (s: Story): Beat[] => [over, cue('dunk'), ...inTurn(s, 'burn', ...BURNT), cue('climb'), ...(times(s, 'burn') === 2 ? goatly(s) : [])];

export function flyte(s: Story, id: string): Beat[] {
  const now = s.duel.excuse as string;
  const beats = paco(id === 'sorry' ? mine(s)[0] : (`cv.${id}` as LineKey));
  if (id === 'enough') return [...beats, ...say('troll', 'fri.enough'), over, ...prize(s)];
  if (now === 'final') {
    if (id !== 'wait') return [...beats, ...(id === 'tired' ? [...say('troll', 'tv.noTired'), again('tiredLast')] : turnOf(s, 'hasty', HASTY)), ...say('goat', 'goat.back')];
    return [
      ...beats, cue('hush'), ...say('title', 'mumcall.quiet'), cue('ring'), ...say('troll', 'mumcall.what'), ...paco('mumcall.foryou'), over,
      cue('gasp'), ...say('title', 'mumcall.goes'), ...say('troll', 'mumcall.back', 'mumcall.scarf', 'mumcall.eating', 'mumcall.cross'), flag('crossed', 'cross'),
      ...paco('mumcall.how'), ...say('goat', 'goat.meh'),
      ...meanwhile(s, ...say('avia', 'mean.across'), ...say('ferran', 'mean.plate'), ...say('avia', 'mean.four'), ...say('dog', 'mean.hall'))
    ];
  }
  const won = id === now;
  // The one thing a mother can say to anybody. Out of its place it wins nothing, and nobody gets over it.
  if (id === 'tired' && !won) return [...beats, ...turnOf(s, 'weary', ['tro.tired', 'tro.tired2']), ...say('troll', `tv.${now}` as LineKey)];
  const right = s.duel.right + Number(won);
  const free = !won && strange(s);
  const wrong = s.duel.wrong + Number(!won && !free);
  const own = missOf(s, now, id);
  const missed: Beat[] = own
    ? [...say('troll', own), ask(own)]
    : [...say('troll', id === 'sorry' ? mine(s)[1] : BLUNTLY(id) ? (`tro.${id}` as LineKey) : MISSES[times(s, 'missed') % MISSES.length]), ...(id === 'sorry' || BLUNTLY(id) ? [] : [again('missed')])];
  if (free) missed.push(...whose(now), ask(`who.${now}`), ...turnOf(s, 'free', FREE));
  const struck: Beat[] = STRUCK.includes(id) ? [...say('troll', `tro.yes.${id}` as LineKey), ...(BLUNTLY(id) ? [] : say('goat', 'goat.meh'))] : [];
  const hit: Beat[] = [
    ...(right % 2 && !struck.length ? [cue('bleat'), ...say('goat', 'goat.ha')] : []), ...struck, again(`used.${id}`), ...(BLUNTLY(id) ? [] : [change(x => void (x.count.won = VERSES.indexOf(id as Verse) + 1))]),
    ...say('troll', s.flags.crossed ? kindest(times(s, 'praise')) : HITS[right - 1]), ...(s.flags.crossed ? [again('praise')] : [])
  ];
  // How many running, in whatever bout they were.
  const run = won ? times(s, 'run') + 1 : 0;
  const told: Beat[] = [...beats, ...(won ? hit : missed), ...(s.flags.crossed && !free ? [change(x => void Object.assign(x.count, { run, best: Math.max(run, times(x, 'best')) }))] : [])];
  const left = s.duel.song ?? programme(s).filter(v => v !== now);
  if (s.flags.crossed) {
    if (wrong >= BRIDGE_LOSE || !left.length || right + wrong >= ROUNDS) return shake(s, right, wrong, now, ...told);
  } else if (wrong >= BRIDGE_LOSE) return [...told, ...say('troll', 'tro.lost'), ...soaked(s)];
  // For his toll, what he could have answered comes round again before the end.
  const [next, ...song] = [...left, ...(!won && !s.flags.crossed && s.verses.includes(now) ? [now] : [])];
  const last = !s.flags.crossed && right === BRIDGE_WIN;
  if (!next && !last) return [...told, ...say('troll', 'tro.empty'), ...soaked(s)];
  return [
    ...told, ...(last ? say('troll', 'tv.final') : sings(next)),
    change(x => void (x.duel = { excuse: last ? 'final' : (next as Verse), right, wrong, song }))
  ];
}

/** He shouts back the worst thing that anybody has ever said to him, so as not to lose it. */
export function parting(s: Story): Beat[] {
  const best = carved(s) ?? VERSES[lastOf(s) - 1];
  return [...(best ? say('troll', `cv.${best}`, 'bye.best') : []), ...(s.flags.scarf ? say('troll', 'bye.troll') : [])];
}
