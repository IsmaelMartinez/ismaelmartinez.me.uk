/** Home, or somewhere: the captain asks whether he is ready before anything sails, and whoever he has met shouts. */
import { BLUNT, NIGHTS, VERSES, again, ask, asked, change, cue, flag, has, late, lose, paco, say, talk, times, type Beat, type Story } from './beats';
import { missing, noted, parting, whose, wicked } from './bridge';
import { detained, tide } from './butcher';
import type { LineKey } from './lines/en';
import { summable } from './echoes';
import { SPEECH } from './talk';
import { meanwhile } from './ways';
import { thirsty } from './glass';
import { PAID, aboardFirst, wishes } from './quips';
import { begun, monday, remembers } from './weekend';

/** Whether nobody has asked him the thing that he would like to be asked, nor told him to ask it. */
const tea = (s: Story): boolean => !s.flags.courted && !s.flags.invited;

/** Whether he is a man with a cask and a table, and the fare. */
export const ready = (s: Story): boolean => has(s, 'table') && has(s, 'tenner');

/** Nobody sails by accident. */
export function board(s: Story): Beat[] {
  if (detained(s)) return tide(s);
  // The first time, whoever has never heard of him hears it before it is too late: it is not something she could bring up twice.
  const him = !times(s, 'ended') && tea(s) && !asked(s, 'pend.tea');
  return [...say('captain', times(s, 'ended') ? 'sail.asks2' : 'sail.asks', ...(him ? (['pend.tea'] as const) : [])), ...(him ? [ask('pend.tea')] : []), talk('leaving')];
}

/** Whatever is done to the ferry, or handed over at it, once he is off the church. */
export function gangway(s: Story, ticket: boolean): Beat[] {
  if (s.weather === 'rain') return say('captain', 'sail.rain');
  return [...(ticket ? [...say('captain', 'ferry.staying'), ask('ticket')] : []), ...(ready(s) ? board(s) : ticket ? [] : say('captain', has(s, 'table') ? 'sail.fare' : 'ferry.two'))];
}

/** The ends there are to tie up, and whether each of them is. */
export const ends = (s: Story): boolean[] => [
  ...(['courted', 'danced', 'shod', 'scarf', 'halo', 'weekend', 'served', 'band'] as const).map(flag => !!s.flags[flag]), ...['gap', 'week.fed'].map(id => asked(s, id))
];
/** With so many of them loose she makes sure, once, before the first time that she takes him away. */
const MANY = 5;
const hasty = (s: Story): boolean => !times(s, 'ended') && !asked(s, 'sail.many') && ends(s).filter(tied => !tied).length >= MANY;
/** How he puts it that he is done, which is more carefully once she has looked at him. */
export const saysAll = (s: Story): 'all' | 'most' => (asked(s, 'sail.many') && !times(s, 'ended') ? 'most' : 'all');

/** What he would be leaving behind undone, in the captain's words. */
export function pending(s: Story): LineKey[] {
  const f = s.flags;
  const all: readonly (readonly [LineKey, unknown])[] = [
    // Her own, and only for whoever has been told of it. The first of the rest is hers as well, and she can only just bring herself.
    ['pend.case', begun(s)], ['pend.water', thirsty(s)], ['pend.tea', tea(s)], ['pend.teaRain', !f.courted && f.invited],
    ['pend.troll', !f.scarf], ['pend.dance', !f.danced], ['pend.halo', !f.halo], ['pend.gerald', !f.shod],
    ['pend.paid', !f.paid], ['pend.kiss', f.paid && !f.kissed], ['pend.band', !f.band],
    // There is one scene that nobody is told of, and it is the best of them.
    ['pend.wars', summable(s)],
    // Whoever has sailed has had all the rest as riddles on the way, and she is not one to know less than a card does.
    ...(times(s, 'ended') ? ([
      ['todo.week', late(s)], ['pend.weekend', f.courted && !f.weekend && !begun(s)], ['pend.thirst', !f.served && !thirsty(s)], ['pend.nights', NIGHTS.some(n => !asked(s, `last.${n}`))],
      ['pend.speech', SPEECH.some(who => !asked(s, `${who}.speech`))], ['pend.rude', !wicked(s)], ['pend.war', !asked(s, 'wars.mine') && !summable(s)], ['pend.gap', !asked(s, 'gap')]
    ] as const) : [])
  ];
  return all.filter(([, open]) => open).map(([line]) => line);
}

/** Once the sun is on its way down the verb for complaining is there to be pressed as ever, for all the good it does. */
const DUSK: readonly LineKey[] = ['sail.sea', 'sail.why', 'sail.dontknow', 'sail.pause', 'sail.this', 'sail.side', 'sail.ofsea', 'sail.island'];
export const serene = (s: Story, line: LineKey | null): Beat[] => (s.place === 'deck' && line && DUSK.includes(line) ? paco('sail.fine') : []);

/** With only so few to go, whoever has the next of them is told of. */
const FEW = 3;
/** Who has a line of his speech yet, and who something rude: for whoever has nearly all of them, one by one. */
function kept(s: Story): readonly [LineKey, LineKey] {
  const silent = SPEECH.filter(who => !asked(s, `${who}.speech`));
  const short = VERSES.length + BLUNT.length - noted(s).length;
  const [rude] = short && short <= FEW ? whose(missing(s)!) : [];
  return [silent.length && silent.length <= FEW ? `ui.open.speech.${silent[0]}` : 'ui.open.speech', rude && 'line' in rude ? rude.line : 'ui.open.rude'];
}

/** What is still open, as riddles for whoever has sailed: another few of them every time. */
export function riddles(s: Story): LineKey[] {
  const f = s.flags;
  const [spoken, rude] = kept(s);
  const all: readonly (readonly [LineKey, unknown])[] = [
    ['ui.open.week', late(s)], ['ui.open.paid', !f.paid], ['ui.open.kiss', f.paid && !f.kissed], ['ui.open.tea', !f.courted], ['ui.open.weekend', f.courted && !f.weekend], ['ui.open.water', !f.served], ['ui.open.dance', !f.danced], ['ui.open.shoe', !f.shod],
    ['ui.open.scarf', !f.scarf], ['ui.open.halo', !f.halo], ['ui.open.band', !f.band], ['ui.open.nights', NIGHTS.some(n => !asked(s, `last.${n}`))], [spoken, SPEECH.some(who => !asked(s, `${who}.speech`))], [rude, !wicked(s)], ['ui.open.wars', !asked(s, 'wars.mine')], ['ui.open.gap', !asked(s, 'gap')]
  ];
  // Whatever is all but done comes before what has not been begun.
  const near = (line: LineKey) => (line === 'ui.open.week' ? 2 : 0) + Number((line === spoken && line !== 'ui.open.speech') || (line === rude && line !== 'ui.open.rude'));
  const open = all.filter(([, so]) => so).map(([line]) => line).sort((a, b) => near(b) - near(a));
  if (open.length <= BREATH) return open;
  const from = Math.max(0, times(s, 'ended') - 1) * BREATH;
  return Array.from({ length: BREATH }, (_, i) => open[(from + i) % open.length]);
}

/** How much of it she says in one breath. */
const BREATH = 3;

export function answer(s: Story, id: string): Beat[] {
  const put = paco(`ask.leaving.${id === 'all' ? saysAll(s) : id}` as LineKey);
  if (id === 'all' && hasty(s)) return [...put, ...say('captain', 'sail.many'), ask('sail.many')];
  if (id === 'case') return [...put, talk(null), ...remembers()];
  // Everything else there is to ask her is still there to be asked, however ready he is.
  if (id === 'else') return [...put, ...say('captain', times(s, 'else') ? 'else.captain2' : 'else.captain'), again('else'), talk('captain')];
  if (id !== 'not') return [...put, talk(null), ...sailAway(s, id === 'last')];
  // What she has only just managed to say about him she does not say twice in one breath, if there is anything else.
  const all = pending(s);
  const left = times(s, 'leaving') || all.length < 2 ? all : all.filter(line => line !== 'pend.tea' || !asked(s, line));
  const from = times(s, 'leaving') * BREATH;
  const now = left.length > BREATH ? Array.from({ length: BREATH }, (_, i) => left[(from + i) % left.length]) : left;
  return [...put, talk(null), again('leaving'), ...(now.includes('pend.tea') ? [ask('pend.tea')] : []), ...say('captain', ...(now.length ? [...now, 'pend.tide' as const] : ['pend.none' as const]))];
}

/** Who is on the quay to be waved at because he has done something for them, or been measured by them. */
const THERE: readonly (readonly [id: string, there: (s: Story) => unknown])[] = [
  ['gerald', s => s.flags.gerald], ['piper', s => s.flags.band], ['donkey', s => s.flags.waltz], ['angels', s => s.flags.halo], ['troll', s => parting(s).length]
];
/** He has one arm to wave with, and he may wave it at all of them, or sit down. */
export const waves = (s: Story): string[] => [...THERE.filter(([id, there]) => there(s) && !asked(s, `wave.${id}`)).map(([id]) => id), 'bye'];
export function waved(s: Story, id: string): Beat[] {
  const f = s.flags;
  const put = [...paco(`ask.wave.${id}` as LineKey), ask(`wave.${id}`)];
  switch (id) {
    case 'lawyer': return [...put, ...say('lawyer', 'bye.lawyer')];
    case 'quim': return [...put, ...say('quim', 'bye.quim')];
    case 'gerald': return [...put, ...say('gerald', f.shod ? 'bye.gerald' : 'bye.gerald2')];
    case 'dolors': return [...put, ...say('dolors', f.danced ? 'bye.dolors2' : 'bye.dolors')];
    case 'piper': return [...put, ...say('piper', 'bye.piper')];
    case 'donkey': return [...put, ...say('donkey', 'bye.donkey')];
    case 'angels': return [...put, ...say('gordon', 'bye.angels'), ...say('granny', 'bye.granny')];
    case 'troll': return [...put, ...parting(s)];
    default: return [...put, talk(null), ...out(s)];
  }
}

/** Whoever would shout whether he waved or not. */
function farewells(s: Story): Beat[] {
  const f = s.flags;
  return [
    ...say('nuria', 'bye.nuria'), ...(asked(s, 'gap') ? say('title', 'bye.gap') : []),
    ...say('fisher', f.weekend ? 'bye.fisher3' : f.courted ? 'bye.fisher' : 'bye.fisher2'), ...(f.served ? say('plumber', 'bye.plumber') : []),
    // These three are waved at by everybody, so nobody has to choose them.
    ...(times(s, 'lawyer') ? waved(s, 'lawyer') : []), ...waved(s, 'quim'), ...waved(s, 'dolors')
  ];
}

/** The last of them, and then the sea. */
const out = (s: Story): Beat[] => [
  ...say('hamish', 'bye.hamish'), ...wishes(s), ...say('crowd', 'bye.crowd'),
  ...paco('sail.paco'), ...say('crowd', 'sail.fernando'), ...paco('sail.yes'), ...say('fernando', 'sail.hurt'),
  ...aboardFirst(s), ...say('captain', 'sail.sit'), ...paco('sail.litres'), ...say('captain', 'sail.damp'),
  ...say('title', 'sail.knock'), ...paco('sail.new'), ...say('captain', 'sail.knows'),
  ...paco('sail.ready'), ...say('captain', 'sail.years'), ...paco('sail.home'), ...say('captain', 'sail.1974'), ...monday(s),
  ...dusk(s)
];

/** Whoever has been waved off before has a seat of his own, and only the last hour of it. */
const again2 = (s: Story): Beat[] => [
  ...say('captain', 'sail.seat'), ...paco('sail.sunset'), ...aboardFirst(s), ...(asked(s, 'week.fed') ? say('title', 'sail.tuesday') : []), ...say('title', 'sail.settles'), ...dusk(s, true)
];

/** The last of it, without what has been said on it once already for whoever sails again. */
function dusk(s: Story, before = false): Beat[] {
  return [
    // He has gone home, and nobody but her would miss him for it.
    ...(s.flags.served ? say('captain', 'sail.peg') : [...say('title', 'sail.arm'), ...paco('sail.nolook')]), ...say('title', 'sail.sea'),
    ...say('captain', 'sail.why'), ...paco('sail.dontknow'), ...say('title', 'sail.pause'),
    ...(before ? [] : [
      ...paco('sail.this'), ...say('captain', 'sail.side'), ...paco('sail.ofsea'), ...say('captain', 'sail.island'),
      ...meanwhile(s, ...say('avia', 'mean.away'), ...say('ferran', 'mean.back'), ...say('avia', 'mean.lay', 'mean.light'), ...say('dog', 'mean.dream'))
    ]),
    flag('done'), cue('end')
  ];
}

/** Away. Whoever has been waved off before may have only the last hour of it. */
export function sailAway(s: Story, last = false): Beat[] {
  return [
    ...(last ? [] : [cue('shows'), ...say('captain', 'sail.declare'), ...paco('sail.table'), ...say('title', 'sail.looks'), ...say('captain', 'sail.nice'), ...(has(s, 'ticket') ? [...paco('sail.staying'), ...say('captain', 'sail.keep')] : []), ...paco('sail.ten'), ...say('captain', 'sail.icecream')]),
    lose('tenner'), change(x => void (x.place = 'deck'), 'sail'),
    // With nobody there but those who would have come anyway, there is nobody to choose.
    ...(last ? again2(s) : [...farewells(s), ...(waves(s).length > 1 ? [talk('wave')] : out(s))])
  ];
}

/** The story as it was on the quay, for whoever has sailed and goes back down to it: he has gone once more, and what the boat has already had out of him it does not have again. */
export function backAshore(quay: Story, sailed: Story): Story {
  return {
    ...quay,
    count: { ...quay.count, ended: times(quay, 'ended') + 1 },
    asked: [...new Set([...quay.asked, ...PAID.filter(id => asked(sailed, id))])],
    // Nor has he been asked yet whether he is sure of leaving.
    talk: null
  };
}
