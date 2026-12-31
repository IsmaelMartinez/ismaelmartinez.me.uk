/**
 * A glass of water. There is a man behind the plates who came in for one in
 * 1998 and has not been served. Nobody has to see to it: whoever does not ask
 * him what his bill came to never hears of it again.
 *
 * Nothing in it can be lost. A glass that dries up is still a glass, and there
 * is always more where that came from.
 */
import { again, ask, asked, change, cue, flag, gain, has, lose, paco, say, times, type Beat, type Item, type Story, type Verb } from './beats';
import type { Place, Spot } from './places';

/** Whether he is still behind there with nobody having asked him. */
export const unasked = (s: Story): boolean => !!s.flags.bill && !asked(s, 'water') && !s.flags.served;
/** Whether Paco has said he would see to it, and has not. */
export const thirsty = (s: Story): boolean => asked(s, 'water') && !s.flags.served;
/** Whether he wants one of the wee glasses, and it is there to be had. */
export const wants = (s: Story): boolean => thirsty(s) && !has(s, 'glass') && !has(s, 'water');

/** Where there is a sky to hold a glass up to, and somewhere for it to land. */
const OUTSIDE: readonly Place[] = ['beach', 'harbour', 'square', 'hill'];

const swap = (from: Item, to: Item): Beat => change(s => void (s.items = s.items.map(i => (i === from ? to : i))));

/** What he asks once he is only there for the company. */
const asks = (): Beat[] => [
  ...paco('water.bill'), cue('bill'), ...say('title', 'water.slip'), ...paco('water.since'), ...say('title', 'water.order'),
  ...paco('water.me'), ...say('dolors', 'water.tap'), ask('water')
];

/** All of the pub's are in his own sink, and do not stay clean for as long as it takes to say so. */
const dirty = (s: Story): Beat[] =>
  asked(s, 'water.wash')
    ? [cue('plates'), ...paco('water.wash2')]
    : [cue('plates'), ...paco('water.wash'), ...say('title', 'water.back'), ...say('dolors', 'water.wee'), ask('water.wash')];

/** The wee ones went up the hill for a tasting. His hand will not have it, so somebody has to be polite. */
export const poured = (): Beat[] => [
  ...say('remei', 'pour.wants'), ...say('gordon', 'pour.again'), ...say('remei', 'pour.polite'), ...say('title', 'pour.share'),
  ...say('gordon', 'pour.done'), gain('glass'), ...paco('pour.clean')
];

/** The sky gives him what he wants for once, and is furious about it: it is being thanked that it cannot stand, and he only does that the once. */
const fills = (s: Story): Beat[] => asked(s, 'filled') ? [
  ...paco('fill.again'), swap('glass', 'water'), cue('drop'), ...say('title', 'fill.full2'), ...paco('fill.learnt')
] : [
  ...paco('fill.hold'), swap('glass', 'water'), cue('drop'), ...say('title', 'fill.full'),
  ...paco('fill.thanks'), change(x => void (x.weather = 'sun'), 'weather'), ...say('title', 'fill.stops'), ...paco('fill.sun'), ask('filled')
];

/** With a glass held up to it. */
const heldUp = (s: Story, item: 'glass' | 'water'): Beat[] => {
  if (item === 'glass') return s.weather === 'rain' ? fills(s) : paco(s.weather === 'sun' ? 'fill.sunny' : `fill.${s.weather}`);
  return s.weather === 'sun' ? sipped(s) : paco('show.sky.water');
};

/** In the sun there are two up there who take their share, and it is a small glass. */
export function sipped(s: Story): Beat[] {
  if (!has(s, 'water') || s.weather !== 'sun') return [];
  const n = times(s, 'sips');
  return [
    swap('water', 'glass'), again('sips'), ...say('title', n ? 'sip.gone2' : 'sip.gone'),
    // Why it goes is worth knowing the first time, or he goes and does it all again.
    ...(n === 0 ? [...paco('sip.share'), ...say('title', 'sip.told')] : n === 1 ? paco('sip.gordon') : n === 2 ? paco('sip.sun') : [])
  ];
}

/** Served. */
const serves = (): Beat[] => [
  ...paco('glass.here'), lose('water'), ...say('title', 'glass.takes', 'glass.drinks'),
  ...say('plumber', 'glass.lovely'), ...paco('glass.tap'), ...say('plumber', 'glass.job'),
  ...say('dolors', 'glass.rang'), ...say('title', 'glass.phone'), ...say('plumber', 'glass.hands'),
  ...paco('glass.none'), ...say('plumber', 'glass.clue'),
  ...say('title', 'glass.turn', 'glass.pipes'),
  ...say('dolors', 'glass.board'), ...say('plumber', 'glass.callout'), ...say('dolors', 'glass.over'), ...say('plumber', 'glass.his'), ...say('dolors', 'glass.loan'),
  ...say('title', 'glass.dries'), flag('served', 'plates'), ...say('title', 'glass.window'), ...say('dolors', 'glass.there'),
  ...say('title', 'glass.six'), ...say('dolors', 'glass.same'), ...say('title', 'glass.nobody'), ...say('plumber', 'glass.peg'), ...say('dolors', 'glass.kept')
];

/** The sink, before, during and after. */
function atSink(s: Story, verb: Verb, item?: Item): Beat[] | null {
  if (s.flags.served) {
    if (item) return null;
    if (verb === 'look') return paco('look.sinkWindow');
    if (verb === 'moan') return paco('moan.sinkWindow');
    return verb === 'use' || verb === 'talk' ? [...say('plumber', (['after.turns', 'after.glass', 'after.van'] as const)[times(s, 'after.sink') % 3]), again('after.sink')] : null;
  }
  const doing = verb === 'use' || verb === 'talk' || verb === 'give';
  if (!doing) return null;
  if (!thirsty(s)) return !item && unasked(s) && asked(s, 'sink.won') ? asks() : null;
  if (item === 'water' || (!item && has(s, 'water'))) return serves();
  if (item === 'glass' || (!item && has(s, 'glass'))) return [...say('title', 'water.drip'), ...say('dolors', 'water.man')];
  return item ? null : dirty(s);
}

/** Whatever is wet and is not a glass of water. */
const WET: Partial<Record<Spot, (s: Story) => Beat[]>> = {
  fountain: s => (asked(s, 'news.lions') ? [] : [...say('title', 'show.fountain.glass'), ...paco('show.fountain.glass2')]),
  sea: () => paco('show.sea.glass'),
  burn: () => paco('show.burn.glass'),
  basin: () => say('avia', 'show.basin.glass')
};

/** Whatever of it is about a glass, a sink or four lions, or null for the rest of the rules. */
export function waters(s: Story, verb: Verb, spot: Spot, item?: Item): Beat[] | null {
  if (spot === 'sink') return atSink(s, verb, item);
  if (spot === 'fountain' && asked(s, 'news.lions') && !item && (verb === 'look' || verb === 'moan' || verb === 'use')) return paco(`${verb}.fountainRuns`);
  if (spot === 'van' && !item && (verb === 'look' || verb === 'use')) return paco(`${verb}.van`);
  if (spot === 'samples' && !item && (verb === 'take' || verb === 'use') && wants(s)) return [...paco('water.hand'), ...(s.flags.angels ? poured() : say('title', 'water.asleep'))];
  if ((item !== 'glass' && item !== 'water') || (verb !== 'use' && verb !== 'give')) return null;
  if (spot === 'sky' && OUTSIDE.includes(s.place)) return heldUp(s, item);
  if (spot === 'dolors' && s.place === 'pub') return say('dolors', `show.dolors.${item}`);
  if (spot === 'quim' && s.place === 'pub' && item === 'water') return say('quim', 'show.quim.water');
  return item === 'glass' && s.place !== 'night' ? (WET[spot]?.(s) ?? null) : null;
}

/** With it in his hand and nothing else in mind. */
export function sipping(s: Story, verb: Verb, item: Item): Beat[] | null {
  if (verb !== 'use' || (item !== 'glass' && item !== 'water')) return null;
  return item === 'glass' && s.weather === 'rain' && OUTSIDE.includes(s.place) ? fills(s) : paco(`use.${item}`);
}

/** What there is to do about it next. */
export const WATER_HINTS = ['clean', 'fill', 'keep', 'serve'] as const;
export type WaterHint = (typeof WATER_HINTS)[number];
export function thirst(s: Story): WaterHint | null {
  if (!thirsty(s)) return null;
  // There is nobody up there to be polite before they are awake.
  if (wants(s)) return s.flags.angels ? 'clean' : null;
  if (has(s, 'glass')) return 'fill';
  return s.weather === 'sun' ? 'keep' : 'serve';
}
