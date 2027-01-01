/**
 * What people make of what he has been up to, and the small jokes that nobody
 * needs. Whatever has something of its own to say here is asked first, and the
 * rest of the rules never hear of it.
 */
import { again, ask, asked, has, paco, say, times, type Beat, type Speaker, type Story, type Verb } from './beats';
import type { LineKey } from './lines/en';
import type { Spot } from './places';
import { dishes } from './talk';

/** What gets about, in the order it happens. The last of it is that he is leaving. */
export const EVENTS = ['bridge', 'angels', 'dinner', 'dishes', 'table'] as const;
export type Event = (typeof EVENTS)[number];
const HAPPENED: Record<Event, (s: Story) => boolean> = {
  bridge: s => !!s.flags.crossed,
  angels: s => !!s.flags.sent,
  dinner: s => !!s.flags.given,
  dishes: s => !!s.flags.washed,
  table: s => has(s, 'table')
};
/** Who has something to say about what, and who says each line of it: `stir.<event>.<who>`, then the same with a 2 and a 3. */
export const STIRRED: Record<Event, Partial<Record<Speaker | Spot, readonly Speaker[]>>> = {
  bridge: {
    nuria: ['nuria'], hamish: ['hamish', 'paco', 'hamish'], dolors: ['dolors'], quim: ['quim'], granny: ['granny'], lawyer: ['lawyer'], fisher: ['fisher'], captain: ['captain'],
    gerald: ['gerald'], piper: ['piper'], tower: ['tower'], donkey: ['paco'], tenant: ['paco']
  },
  angels: { nuria: ['nuria'], hamish: ['hamish'], dolors: ['dolors'], quim: ['quim'], granny: ['granny'], lawyer: ['lawyer'], fisher: ['fisher'], gerald: ['gerald'], piper: ['piper'], tower: ['tower'], donkey: ['paco'] },
  dinner: {
    nuria: ['nuria'], hamish: ['hamish'], dolors: ['dolors'], quim: ['quim', 'paco', 'quim'], granny: ['granny', 'paco', 'granny'], lawyer: ['lawyer'], fisher: ['fisher'], captain: ['captain'],
    gerald: ['gerald'], piper: ['piper'], tower: ['tower'], donkey: ['paco']
  },
  dishes: {
    nuria: ['nuria'], hamish: ['hamish'], dolors: ['dolors', 'paco', 'dolors'], quim: ['quim'], granny: ['granny', 'paco', 'granny'], lawyer: ['lawyer'], fisher: ['fisher', 'paco', 'fisher'], captain: ['captain'],
    gerald: ['gerald'], piper: ['piper'], tower: ['tower'], donkey: ['paco']
  },
  table: {
    nuria: ['nuria', 'paco', 'nuria'], hamish: ['hamish'], dolors: ['dolors'], quim: ['quim', 'paco', 'quim'], granny: ['granny', 'paco', 'granny'], lawyer: ['lawyer'], fisher: ['fisher'], gerald: ['gerald'], piper: ['piper'],
    tower: ['tower'], donkey: ['paco'], cat: ['paco'], bollard: ['paco'], tenant: ['paco']
  }
};

/** The latest first, until he is leaving: then the dinner, the dishes and goodbye, and nothing after that. */
export function stirred(s: Story, who: string): Beat[] {
  // Once the whole island has eaten together nobody is still talking about a dinner.
  const all = EVENTS.filter(e => STIRRED[e][who as Spot] && HAPPENED[e](s) && (e === 'table' || !s.flags.against));
  const event = (HAPPENED.table(s) ? all.filter(e => e !== 'bridge' && e !== 'angels') : all.reverse()).find(e => !asked(s, `stir.${e}.${who}`));
  // Whoever has been waved off once has had his goodbyes.
  if (!event || asked(s, `stir.table.${who}`) || (HAPPENED.table(s) && times(s, 'ended'))) return [];
  const key = `stir.${event}.${who}`;
  return [...STIRRED[event][who as Spot]!.flatMap((speaker, i) => say(speaker, `${key}${i ? i + 1 : ''}` as LineKey)), ask(key)];
}

/** Whoever is still waiting for a goodbye, by where they are. */
const GOODBYES = { pub: ['quim', 'dolors', 'granny', 'lawyer', 'donkey'], square: ['nuria', 'hamish', 'piper'], harbour: ['fisher'] } as const;
export const waiting = (s: Story, place: keyof typeof GOODBYES): boolean =>
  // Whoever has been waved off once has had his goodbyes.
  HAPPENED.table(s) && !times(s, 'ended') && (GOODBYES[place].some(who => !asked(s, `stir.table.${who}`)) || (place === 'harbour' && !!s.flags.gerald && !asked(s, 'stir.table.gerald')));

/** The same thing done again, which is when it gets interesting. */
const nth = (s: Story, what: string, ...ways: (() => Beat[])[]): Beat[] => [...ways[Math.min(times(s, what), ways.length - 1)](), again(what)];
const turns = (s: Story, what: string, ...ways: (() => Beat[])[]): Beat[] => [...ways[times(s, what) % ways.length](), again(what)];

function looked(s: Story, spot: Spot): Beat[] | null {
  const f = s.flags;
  const twice = (first: LineKey, ...then: LineKey[]) => turns(s, `aside.${spot}`, () => paco(first), () => paco(...then));
  switch (spot) {
    case 'towel': return f.cowGone ? paco('look.towelLeft') : null;
    case 'chair': return f.dug && !asked(s, 'chair.back') ? [...paco('look.chairBack'), ask('chair.back')] : f.hat && (f.waltz || asked(s, 'champion.party')) ? paco('look.chairKnows') : null;
    case 'prints': return f.waltz ? paco('look.printsWaltz') : null;
    case 'castle': return f.hat && !asked(s, 'castle') ? [...paco('look.castleProud'), ...say('fernando', 'look.castleProud2'), ask('castle')] : null;
    case 'rules': return f.quest ? twice('look.rules', 'look.rules2', 'look.rules3') : null;
    case 'camp': return s.weather === 'rain' ? paco('look.campRain') : twice('look.camp', 'look.camp2', 'look.camp3');
    case 'pots': return twice('look.pots', 'look.pots2', 'look.pots3');
    case 'bollard': return asked(s, 'form3.bollard') ? paco('look.bollardNavy', 'look.bollardNavy2') : null;
    case 'crab': return f.sawWreck && !asked(s, 'crab.cousin') ? [...paco('look.crabCousin'), ask('crab.cousin')] : !has(s, 'list') ? null : has(s, 'table') ? paco('look.crabThree') : f.crossed ? paco('look.crabRow') : null;
    case 'wreck': return asked(s, 'captain.home') && !asked(s, 'wreck') ? [...paco('look.wreckHome'), ask('wreck')] : f.courted && !asked(s, 'wreck') ? [...paco('look.wreckDate'), ask('wreck')] : null;
    case 'poster': return asked(s, 'poster.read') && !f.against ? paco('look.posterNo', 'look.posterNo2') : null;
    case 'tower': return !f.hat ? null : asked(s, 'gap') ? twice('look.tower4', 'look.tower3') : twice('look.tower3', 'look2.tower2');
    default: return null;
  }
}

function used(s: Story, spot: Spot): Beat[] | null {
  const f = s.flags;
  const clear = s.weather === 'sun' || s.weather === 'wind';
  switch (spot) {
    case 'chair': return nth(s, 'aside.sat', () => paco('use.chair1'), () => paco('use.chair2'), () => paco('use.chair3'));
    case 'castle': return has(s, 'list') ? turns(s, 'aside.knock', () => paco('use.castleCard', 'use.castleCard2'), () => paco('use.castle')) : null;
    case 'booth':
      if (!clear || !f.quest) return null;
      return nth(s, 'aside.queue', () => [...paco('use.booth'), ...say('captain', 'use.booth2'), ...paco('use.booth3'), ...say('captain', 'use.booth4')], () => say('captain', 'use.booth5'));
    case 'menu': return [...paco('use.menu'), ...say('dolors', 'use.menu2'), ...paco('use.menu3'), ...say('dolors', 'use.menu4')];
    // Once they have met, he goes back to see him.
    case 'sink': return f.bill && (times(s, 'dishes') > 3 || asked(s, 'sink.man')) && !asked(s, 'sink.won') ? [...say('dolors', 'use.sinkWon'), ...paco('use.sinkWon2'), ...say('title', 'use.sinkWon3'), ask('sink.won')] : null;
    case 'poster': return asked(s, 'poster.wrote') ? null : [...paco('use.poster'), ask('poster.wrote')];
    case 'church': return f.hat ? null : turns(s, 'aside.church', () => paco('use.church'), () => [...say('title', 'use.church2', 'use.church3'), ...paco('use.church4'), ...say('title', 'use.church5')]);
    case 'till':
      return times(s, 'aside.till') < 2 || times(s, 'aside.till') % 3 !== 2
        ? [...paco('use.till'), again('aside.till')]
        : [...paco('use.till3'), ...say('gerald', 'use.till4'), ...paco('use.till5'), ...say('gerald', 'use.till6'), again('aside.till')];
    default: return null;
  }
}

/** Something small, or null if there is nothing small to be said about it. */
export function aside(s: Story, verb: Verb, spot: Spot): Beat[] | null {
  if (verb === 'look') return looked(s, spot);
  if (verb === 'use') return used(s, spot);
  if (verb === 'take' && spot === 'eggs') return turns(s, 'aside.eggs', () => paco('take.eggs'), () => paco('take.eggs2', 'take.eggs3'));
  if (verb !== 'talk') return null;
  // Whoever has heard there is a man in there may as well speak to him.
  if (spot === 'sink' && (s.flags.bill || times(s, 'dishes') > 3)) return used(s, spot) ?? dishes(s);
  if (spot === 'portrait' && s.flags.paid) return [...paco('talk.portraitPound'), ...say('title', 'talk.portraitPound2')];
  if (spot === 'cat' || spot === 'bollard' || spot === 'tenant') {
    const beats = stirred(s, spot);
    return beats.length ? beats : null;
  }
  return null;
}
