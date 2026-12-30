/** Home, or somewhere: the captain asks whether he is ready before anything sails, and whoever he has met shouts. */
import { BLUNT, NIGHTS, VERSES, again, ask, asked, change, cue, flag, has, lose, paco, say, talk, times, type Beat, type Story } from './beats';
import { missing, noted, parting, whose, wicked } from './bridge';
import { detained, tide } from './butcher';
import type { LineKey } from './lines/en';
import { SPEECH } from './talk';
import { meanwhile } from './ways';
import { begun, monday, remembers } from './weekend';

/** Whether he is a man with a cask and a table, and the fare. */
export const ready = (s: Story): boolean => has(s, 'table') && has(s, 'tenner');

/** Nobody sails by accident. */
export function board(s: Story): Beat[] {
  if (detained(s)) return tide(s);
  return [...say('captain', times(s, 'ended') ? 'sail.asks2' : 'sail.asks'), talk('leaving')];
}

/** Whatever is done to the ferry, or handed over at it, once he is off the church. */
export function gangway(s: Story, ticket: boolean): Beat[] {
  if (s.weather === 'rain') return say('captain', 'sail.rain');
  return [...(ticket ? [...say('captain', 'ferry.staying'), ask('ticket')] : []), ...(ready(s) ? board(s) : ticket ? [] : say('captain', has(s, 'table') ? 'sail.fare' : 'ferry.two'))];
}

/** What he would be leaving behind undone, in the captain's words. */
export function pending(s: Story): LineKey[] {
  const f = s.flags;
  const all: readonly (readonly [LineKey, unknown])[] = [
    // Her own, and only for whoever has been told of it. The first of the rest is hers as well, and she can only just bring herself.
    ['pend.case', begun(s)], ['pend.tea', !f.courted],
    ['pend.troll', !f.scarf], ['pend.dance', !f.danced], ['pend.halo', !f.halo], ['pend.gerald', !f.shod],
    ['pend.paid', !f.paid], ['pend.kiss', f.paid && !f.kissed], ['pend.band', !f.band]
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
    ['ui.open.paid', !f.paid], ['ui.open.kiss', f.paid && !f.kissed], ['ui.open.tea', !f.courted], ['ui.open.weekend', f.courted && !f.weekend], ['ui.open.dance', !f.danced], ['ui.open.shoe', !f.shod],
    ['ui.open.scarf', !f.scarf], ['ui.open.halo', !f.halo], ['ui.open.band', !f.band], ['ui.open.nights', NIGHTS.some(n => !asked(s, `last.${n}`))], [spoken, SPEECH.some(who => !asked(s, `${who}.speech`))], [rude, !wicked(s)], ['ui.open.wars', !asked(s, 'wars.mine')], ['ui.open.gap', !asked(s, 'gap')]
  ];
  // Whatever is all but done comes before what has not been begun.
  const near = (line: LineKey) => Number((line === spoken && line !== 'ui.open.speech') || (line === rude && line !== 'ui.open.rude'));
  const open = all.filter(([, so]) => so).map(([line]) => line).sort((a, b) => near(b) - near(a));
  if (open.length <= BREATH) return open;
  const from = Math.max(0, times(s, 'ended') - 1) * BREATH;
  return Array.from({ length: BREATH }, (_, i) => open[(from + i) % open.length]);
}

/** How much of it she says in one breath. */
const BREATH = 3;

export function answer(s: Story, id: string): Beat[] {
  const put = paco(`ask.leaving.${id}` as LineKey);
  if (id === 'case') return [...put, talk(null), ...remembers()];
  // Everything else there is to ask her is still there to be asked, however ready he is.
  if (id === 'else') return [...put, ...say('captain', 'else.captain'), talk('captain')];
  if (id !== 'not') return [...put, talk(null), ...sailAway(s, id === 'last')];
  const left = pending(s);
  const from = times(s, 'leaving') * BREATH;
  const now = left.length > BREATH ? Array.from({ length: BREATH }, (_, i) => left[(from + i) % left.length]) : left;
  return [...put, talk(null), again('leaving'), ...(now.includes('pend.tea') ? [ask('pend.tea')] : []), ...say('captain', ...(now.length ? [...now, 'pend.tide' as const] : ['pend.none' as const]))];
}

/** Whoever has something to thank him for is on the quay, and no more than three of the rest. */
function farewells(s: Story): Beat[] {
  const f = s.flags;
  return [
    ...say('nuria', 'bye.nuria'), ...(asked(s, 'gap') ? say('title', 'bye.gap') : []),
    ...say('quim', 'bye.quim'),
    ...say('fisher', f.weekend ? 'bye.fisher3' : f.courted ? 'bye.fisher' : 'bye.fisher2'),
    ...(f.danced ? say('dolors', 'bye.dolors2') : say('dolors', 'bye.dolors')),
    ...(f.waltz ? say('donkey', 'bye.donkey') : []),
    ...(f.shod ? say('gerald', 'bye.gerald') : f.gerald ? say('gerald', 'bye.gerald2') : []),
    ...(f.band ? say('piper', 'bye.piper') : []),
    ...parting(s),
    ...(f.halo ? [...say('gordon', 'bye.angels'), ...say('granny', 'bye.granny')] : []),
    ...say('hamish', 'bye.hamish'),
    ...(f.against ? say('crowd', 'bye.butcher') : []),
    ...(times(s, 'lawyer') ? say('lawyer', 'bye.lawyer') : []),
    ...say('crowd', 'bye.crowd')
  ];
}

/** Away. Whoever has been waved off before may have only the last hour of it. */
export function sailAway(s: Story, last = false): Beat[] {
  return [
    ...(last ? [] : [cue('shows'), ...say('captain', 'sail.declare'), ...paco('sail.table'), ...say('title', 'sail.looks'), ...say('captain', 'sail.nice'), ...(has(s, 'ticket') ? [...paco('sail.staying'), ...say('captain', 'sail.keep')] : []), ...paco('sail.ten'), ...say('captain', 'sail.icecream')]),
    lose('tenner'), change(x => void (x.place = 'deck'), 'sail'),
    ...(last ? [] : [
      ...farewells(s), ...paco('sail.paco'), ...say('crowd', 'sail.fernando'), ...paco('sail.yes'),
      ...say('captain', 'sail.sit'), ...paco('sail.litres'), ...say('captain', 'sail.damp')
    ]),
    ...say('title', 'sail.knock'), ...paco('sail.new'), ...say('captain', 'sail.knows'),
    ...paco('sail.ready'), ...say('captain', 'sail.years'), ...paco('sail.home'), ...say('captain', 'sail.1974'), ...monday(s),
    ...say('title', 'sail.arm'), ...paco('sail.nolook'), ...say('title', 'sail.sea'),
    ...say('captain', 'sail.why'), ...paco('sail.dontknow'), ...say('title', 'sail.pause'), ...paco('sail.this'), ...say('captain', 'sail.side'), ...paco('sail.ofsea'), ...say('captain', 'sail.island'),
    ...meanwhile(s, ...say('avia', 'mean.away'), ...say('ferran', 'mean.back'), ...say('avia', 'mean.lay'), ...say('dog', 'mean.dream')),
    flag('done'), cue('end')
  ];
}
