/**
 * Fernando's turn: the beach, half past four last night, played as the man it
 * was. Whatever Paco has been finding all day is put out for him here, a piece
 * at a time, by somebody who does the opposite of moaning. There is one more
 * to be put to bed than he thinks.
 */
import { again, ask, asked, change, cue, flag, lose, paco, say, talk, times, type Beat, type Flag, type Item, type Speaker, type Story, type Talker, type Verb } from './beats';
import type { LineKey } from './lines/en';
import type { Spot } from './places';

/** What he has in the trousers, which are the same trousers. The first two are for whoever wakes up in them. */
export const POCKETS: readonly Item[] = ['receipt', 'button', 'paint', 'letter', 'bottle', 'towel', 'tin'];
/** What has to be seen to before anybody can go to bed. */
export const LEFT_OUT = ['guarded', 'bottled', 'waltzed', 'lidded'] as const satisfies readonly Flag[];

const fer = (...lines: LineKey[]): Beat[] => say('fernando', ...lines);
const title = (...lines: LineKey[]): Beat[] => say('title', ...lines);
const hee = (): Beat[] => [cue('bray'), ...say('donkey', 'donkey.says')];
/** One of several, each in its turn. */
const next = (s: Story, what: string, ...lines: LineKey[]): Beat[] => [...fer(lines[times(s, what) % lines.length]), again(what)];

/** How far a long scene has been told, for whoever closes the page in the middle of one: only the latest of them is kept. */
const MARKS = ['nt.opening', 'nt.bed', 'nt.abed', 'nt.woken'] as const;
const markIn = (s: Story, mark: (typeof MARKS)[number] | null): void => {
  s.asked = [...s.asked.filter(a => !(MARKS as readonly string[]).includes(a)), ...(mark ? [mark] : [])];
};
const mark = (to: (typeof MARKS)[number] | null): Beat => change(x => markIn(x, to));
/** Whether the story is in the middle of one of those, and is worth keeping as it is. */
export const midway = (s: Story): boolean => MARKS.some(m => asked(s, m));
/** He is being put to bed, and nobody is to look anywhere else. */
export const bedtime = (s: Story): boolean => s.place === 'night' && (asked(s, 'nt.bed') || asked(s, 'nt.abed'));
/** What is still to come of it. */
export function resumed(s: Story): Beat[] {
  if (asked(s, 'nt.opening')) return s.place === 'night' ? opening() : [mark(null)];
  if (asked(s, 'nt.bed')) return toBed();
  if (asked(s, 'nt.abed')) return abed();
  return asked(s, 'nt.woken') ? woken() : [];
}

/** Straight after the glass: his trousers are emptied of the day, and put away till the morning. */
export function lastNight(s: Story): Beat[] {
  if (s.flags.slept) return [];
  return [
    change(x => {
      x.pockets = [...x.items];
      x.items = [...POCKETS];
      x.flags.lastNight = true;
      x.place = 'night';
      markIn(x, 'nt.opening');
    }, 'place'),
    ...opening()
  ];
}
const opening = (): Beat[] => [...title('nt.card'), ...fer('nt.hush'), ...hee(), ...title('nt.nobody'), ...fer('nt.head'), ...hee(), ...fer('nt.easy', 'nt.list'), mark(null)];

/** Back at the table, with everything he had. */
export const morning = (x: Story): void => {
  x.items = x.pockets ?? x.items;
  x.pockets = null;
  x.talk = null;
  x.flags.slept = true;
  x.place = 'house';
  markIn(x, 'nt.woken');
};

/** One more thing seen to: a window goes out in the village, which is said of the first of them. After the last it is the moon's turn. */
function settled(s: Story, done: (typeof LEFT_OUT)[number]): Beat[] {
  const others = LEFT_OUT.filter(f => f !== done && s.flags[f]).length;
  return [flag(done), ...(others ? [] : title('nt.window')), ...(others === LEFT_OUT.length - 1 ? fer('nt.all') : [])];
}
/** How many windows are still lit in the village: one for everything he has not seen to. */
export const awake = (s: Story): number => LEFT_OUT.filter(f => !s.flags[f]).length;

/** The last guest. */
function toBed(): Beat[] {
  return [
    mark('nt.bed'), ...fer('nt.bed.who'), ...hee(), ...fer('nt.bed.none'), ...title('nt.bed.looks'), ...fer('nt.bed.me'), ...hee(), ...fer('nt.bed.size'),
    mark('nt.abed'), ...abed()
  ];
}
/** He is in it. */
function abed(): Beat[] {
  return [
    ...title('nt.bed.fits'), ...fer('nt.bed.shout'), ...hee(), ...fer('nt.bed.tell'), ...title('nt.bed.asleep'), ...say('gull', 'open.gull'),
    change(morning, 'place'), ...woken()
  ];
}
/** And up again, in the same trousers. */
function woken(): Beat[] {
  return [
    ...paco('nt.end.purpose'), ...fer('nt.end.all'), ...paco('nt.end.head'), ...fer('nt.end.nearly'), ...paco('nt.end.casks'), ...fer('nt.end.why'), mark(null)
  ];
}

// ------------------------------------------------------- what he leaves out

/** The gull has whatever has nothing over it, and is asked to have two. */
function helped(s: Story): Beat[] {
  const n = times(s, 'nt.tin');
  return [...(n ? [] : fer('nt.tin.down')), cue('take'), ...say('gull', 'gull.says'), ...(n ? [] : title('nt.tin.gone')), ...(n ? next(s, 'nt.tins', 'nt.tin.again', 'nt.tin.leg') : fer('nt.tin.two')), again('nt.tin')];
}

function cow(s: Story, verb: Verb): Beat[] | null {
  const f = s.flags;
  if (verb === 'moan') {
    if (f.guarded) return fer('nt.praise.cow2');
    if (!f.laid) return [...fer('nt.praise.cow'), cue('moo'), ...say('cow', 'cow.moo'), ...fer('nt.cow.nobed')];
    if (!f.tucked) return [...fer('nt.praise.cow'), cue('moo'), ...say('cow', 'cow.moo'), ...fer('nt.cow.wait')];
    return [...fer('nt.cow.waiting'), ...title('nt.cow.thinks'), flag('guarded'), cue('moo'), ...title('nt.cow.down'), ...fer('nt.cow.rain'), ...settled(s, 'guarded')];
  }
  if (verb === 'talk') return [...fer('nt.talk.cow'), cue('moo'), ...say('cow', 'cow.moo'), ...fer('nt.talk.cow2')];
  if (verb === 'take' || verb === 'use') return fer('nt.take.cow');
  return verb === 'look' ? f.guarded ? fer('nt.look.cowDown') : [...fer(times(s, 'nt.cow') % 2 ? 'nt.look.cow2' : 'nt.look.cow'), again('nt.cow')] : null;
}

const THROWS = [['nt.sea.back1', 'nt.sea.shy1'], ['nt.sea.back2', 'nt.sea.shy2'], ['nt.sea.back3', 'nt.sea.shy3']] as const;
function overboard(s: Story): Beat[] {
  const [back, shy] = THROWS[Math.min(times(s, 'nt.sea'), 2)];
  return [...(times(s, 'nt.sea') ? [] : [...title('nt.sea.kiss'), ...fer('nt.sea.off')]), cue('drop'), ...title(back), ...fer(shy), again('nt.sea'), flag('thrown')];
}

/** He takes nothing from strangers, and nothing before its time. */
function toCrab(s: Story, item: Item): Beat[] {
  if (item === 'bottle') return fer('nt.warn');
  if (item === 'message' && !s.flags.thrown) return fer('nt.crab.first');
  if (!asked(s, 'nt.grip')) return [...title('nt.crab.no'), ...fer('nt.crab.polite')];
  // They have been introduced, so he will look at anything. It is just not what he wants to hold.
  if (item !== 'message') return [...title('nt.crab.tries'), ...next(s, 'nt.tries', 'nt.crab.notit', 'nt.crab.notit2')];
  return [lose('message'), ...title('nt.crab.has'), ...fer('nt.crab.hold'), ...title('nt.crab.thistle'), ...fer('nt.crab.love'), ...settled(s, 'bottled')];
}

/** Somebody has to lead. */
const mayI = (): Beat[] => [...fer('nt.dance.may'), ...hee(), ...fer('nt.dance.who'), talk('lead')];

/** What he may say to the donkey, about the dance and about the lid. */
export const NIGHT_SAYS: Partial<Record<Talker, readonly string[]>> = { lead: ['lead', 'none', 'led'], lid: ['sorry', 'drink', 'notyet'] };

export function nightTalk(s: Story, id: string): Beat[] {
  const put: Beat[] = [...fer(`ask.${s.talk}.${id}` as LineKey), ask(`${s.talk}.${id}`)];
  switch (id) {
    case 'lead': return [...put, ...title('nt.lead.lead'), ...hee(), ...fer('nt.lead.sorry')];
    case 'none': return [...put, ...title('nt.lead.none'), ...fer('nt.lead.after')];
    case 'led':
      return [...put, ...title('nt.lead.led'), ...fer('nt.lead.three'), ...title('nt.lead.unsure'), ...fer('nt.lead.shoe', 'nt.lead.word'), ...title('nt.lead.wink'), talk(null), ...settled(s, 'waltzed')];
    case 'sorry': return [...put, ...title('nt.lid.sorry'), ...fer('nt.lid.sorry2')];
    case 'drink': return [...put, ...title('nt.lid.drink'), ...fer('nt.lid.drink2')];
    default: return [...put, talk(null), lose('paint'), ...title('nt.lid.stays'), ...hee(), ...fer('nt.lid.never'), ...settled(s, 'lidded')];
  }
}

/** Spoken to properly, a moon does as it is asked, which is more than the weather ever has. */
function moon(s: Story): Beat[] {
  if (s.flags.blanket) return fer('nt.sky.hid');
  if (awake(s)) return [...(times(s, 'nt.sky') ? fer((['nt.sky.later', 'nt.sky.later2', 'nt.sky.later3'] as const)[(times(s, 'nt.sky') - 1) % 3]) : [...fer('nt.sky.size'), ...title('nt.sky.nearer'), ...fer('nt.sky.stay')]), again('nt.sky')];
  return [...fer('nt.sky.face'), ...title('nt.sky.blush'), ...fer('nt.sky.more'), ...title('nt.sky.fog'), flag('blanket', 'moon'), ...fer('nt.sky.blanket')];
}

// ----------------------------------------------------------- everything else

function together(s: Story, item: Item, spot: Spot): Beat[] {
  // The one person on the beach with nothing to do with his hands.
  if (item === 'button' && spot === 'crab') return times(s, 'nt.count') ? [...title('nt.count.again'), ...fer('nt.count.sorry')] : [...fer('nt.count.lend'), ...title('nt.count.four'), ...fer('nt.count.back'), again('nt.count')];
  if (item === 'button' || item === 'receipt') return next(s, 'nt.keep', 'nt.keep', 'nt.keep2', 'nt.keep3');
  if (spot === 'crab') return toCrab(s, item);
  if (spot === 'hollow') return fer(item === 'towel' ? 'nt.with.bed' : 'nt.with.crumbs');
  switch (item) {
    case 'towel':
      if (spot === 'dry') return [lose('towel'), flag('laid', 'take'), ...fer('nt.towel.laid')];
      if (spot === 'cow') return fer('nt.towel.cow');
      break;
    case 'tin':
      if (spot === 'dry' || spot === 'gull') return helped(s);
      if (spot === 'towel') return [lose('tin'), flag('tucked', 'take'), ...fer('nt.tin.tuck'), ...say('gull', 'gull.says'), ...title('nt.tin.corner'), ...fer('nt.tin.heavy')];
      if (spot === 'cow') return fer('nt.tin.cow');
      break;
    case 'bottle':
      if (spot === 'sea') return fer('nt.warn');
      break;
    case 'letter':
      if (spot === 'sea') return fer('nt.letter.sea');
      break;
    case 'message':
      if (spot === 'sea') return overboard(s);
      break;
    case 'paint':
      if (spot === 'full') return [...fer('nt.lid.what'), ...hee(), talk('lid')];
      if (spot === 'empty' || spot === 'rules' || spot === 'cow') return fer(`nt.paint.${spot}`);
      break;
  }
  // Where it would sooner be, which is said once of each.
  const own = `nt.not.${item === 'message' && s.flags.thrown ? 'message2' : item}` as LineKey;
  return asked(s, own) ? next(s, 'nt.with', 'nt.no.with1', 'nt.no.with2', 'nt.no.with3') : [...fer(own), ask(own)];
}

type Told = readonly (readonly [Speaker, LineKey])[];
/** Whatever has something of its own to be said about it, besides being looked at, by what is done to it. */
const OWN: Partial<Record<Verb, Partial<Record<Spot, Told>>>> = {
  take: { thistle: [['fernando', 'nt.take.thistle']], towel: [['fernando', 'nt.take.towel']], empty: [['fernando', 'nt.take.empty']], trumpet: [['fernando', 'nt.look.trumpet']] },
  use: {
    sky: [['fernando', 'nt.use.sky']], path: [['fernando', 'nt.use.path']], trumpet: [['title', 'nt.use.trumpet'], ['fernando', 'nt.use.trumpet2']], rules: [['fernando', 'nt.use.rules']], wreck: [['title', 'nt.use.wreck']],
    empty: [['fernando', 'nt.use.empty']], full: [['fernando', 'nt.use.full']], light: [['fernando', 'nt.look.light']], hill: [['fernando', 'nt.look.hill'], ['title', 'nt.use.hill']], hollow: [['fernando', 'nt.use.hollow']]
  },
  talk: {
    sky: [['fernando', 'nt.talk.sky']], crab: [['fernando', 'nt.talk.crab'], ['title', 'nt.talk.crab2'], ['fernando', 'nt.talk.crab3']], hollow: [['fernando', 'nt.talk.hollow']], wreck: [['title', 'nt.use.wreck']], gull: [['fernando', 'nt.praise.gull'], ['gull', 'gull.says']]
  },
  moan: {
    towel: [['fernando', 'nt.praise.towel'], ['title', 'nt.praise.towel2']], dry: [['fernando', 'nt.praise.dry']], thistle: [['fernando', 'nt.praise.thistle'], ['title', 'nt.praise.thistle2']],
    gull: [['fernando', 'nt.praise.gull'], ['gull', 'gull.says']], donkey: [['fernando', 'nt.praise.donkey'], ['donkey', 'donkey.says']], camp: [['fernando', 'nt.praise.camp'], ['title', 'nt.praise.camp2']],
    castle: [['fernando', 'nt.praise.castle']], rules: [['fernando', 'nt.praise.rules']], sea: [['fernando', 'nt.praise.sea'], ['title', 'nt.praise.sea2']], empty: [['fernando', 'nt.praise.cask'], ['title', 'nt.praise.cask2']],
    full: [['fernando', 'nt.praise.cask'], ['title', 'nt.praise.cask2']], hollow: [['fernando', 'nt.praise.hollow']], wreck: [['title', 'nt.use.wreck']]
  }
};

const ANY: Record<Exclude<Verb, 'look'>, readonly LineKey[]> = {
  take: ['nt.no.take1', 'nt.no.take2', 'nt.no.take3'],
  use: ['nt.no.use1', 'nt.no.use2'],
  give: ['nt.no.give'],
  talk: ['nt.no.talk1', 'nt.no.talk2'],
  moan: ['nt.no.praise1', 'nt.no.praise2', 'nt.no.praise3']
};
const shrug = (s: Story, verb: Verb): Beat[] => {
  const some = ANY[verb === 'look' ? 'use' : verb];
  return next(s, `nt.no.${verb}`, ...some);
};

/** Anything done to anything on the beach that night. There is always an answer. */
export function night(s: Story, verb: Verb, spot: Spot, item?: Item): Beat[] {
  if (item && (verb === 'use' || verb === 'give')) return together(s, item, spot);
  const f = s.flags;
  // Once it is dark there is only the one thing to be done with a bed, whatever it is called.
  if (spot === 'hollow' && f.blanket) return toBed();
  if (spot === 'cow') return cow(s, verb) ?? shrug(s, verb);
  if (spot === 'sky' && (verb === 'moan' || (f.blanket && (verb === 'talk' || verb === 'use')))) return moon(s);
  if (spot === 'crab' && verb === 'moan') return [...fer('nt.praise.crab'), ...(f.bottled ? [] : [...title('nt.praise.crab2'), ask('nt.grip')])];
  if ((spot === 'donkey' && (verb === 'talk' || verb === 'use')) || (spot === 'prints' && verb === 'use')) return f.waltzed ? [...fer('nt.talk.donkey'), ...title('nt.talk.donkey2'), ...fer('nt.talk.donkey3')] : mayI();
  if (verb === 'look') {
    const now: Partial<Record<Spot, LineKey | false | undefined>> = { prints: f.waltzed && 'nt.look.waltz', crab: f.bottled && 'nt.look.crabHas', full: f.lidded && 'nt.look.notyet', sky: f.blanket && 'nt.sky.hid', towel: f.tucked && 'nt.look.towelTin' };
    return fer(now[spot] || (`nt.look.${spot}` as LineKey));
  }
  if (spot === 'full' && verb === 'use' && f.lidded) return fer('nt.look.notyet');
  const own = OWN[verb]?.[spot];
  return own ? own.flatMap(([who, line]) => say(who, line)) : shrug(s, verb);
}

const NEW: readonly Item[] = ['bottle', 'letter', 'message', 'paint'];
const OLD: readonly Item[] = ['tin', 'towel', 'button', 'receipt'];
/** Something in the trousers, by itself. */
export function inHand(s: Story, verb: Verb, item: Item): Beat[] {
  if (verb === 'look' && NEW.includes(item)) return fer(`item.${item}.look` as LineKey);
  if (verb === 'use' && NEW.includes(item)) return fer(`use.${item}` as LineKey);
  if ((verb === 'look' || verb === 'use') && OLD.includes(item)) return fer(`nt.${verb === 'look' ? 'item' : 'use'}.${item}` as LineKey);
  if (verb === 'moan') return next(s, 'nt.fond', 'nt.praise.item1', 'nt.praise.item2');
  return verb === 'take' ? fer('nt.no.held') : shrug(s, verb);
}

/** Two things in the trousers, one used on the other. */
export function pair(s: Story, one: Item, two: Item): Beat[] {
  const both = (a: Item, b: Item) => (one === a && two === b) || (one === b && two === a);
  if (both('letter', 'bottle')) return [change(x => void (x.items = [...x.items.filter(i => i !== 'letter' && i !== 'bottle'), 'message']), 'take'), ...fer('nt.message', 'nt.message2')];
  if (both('tin', 'towel')) return fer('nt.with.breakfast');
  if (one === 'paint' || two === 'paint') return fer('nt.with.paint');
  return next(s, 'nt.with', 'nt.no.with1', 'nt.no.with2', 'nt.no.with3');
}

/** What there is on the beach that night, by what he has done to it. */
export const putOut = (s: Story): Partial<Record<Spot, boolean>> => ({ dry: !s.flags.laid, towel: !!s.flags.laid, tin: false });

/** What he had put away, as read back from the device: a night without any is not one that can be carried on. */
export const pocketsIn = (raw: unknown, all: readonly Item[]): Item[] | null => (Array.isArray(raw) ? [...new Set(raw)].filter((i): i is Item => all.includes(i as Item)) : null);
/** The things he has not put out yet, for a story read back. */
export const nightPockets = (s: Pick<Story, 'items' | 'flags'>): Item[] => {
  const { flags: f, items } = s;
  const gone: Partial<Record<Item, unknown>> = { tin: f.tucked, towel: f.laid, paint: f.lidded, letter: f.bottled || items.includes('message'), bottle: f.bottled || items.includes('message') };
  return [...POCKETS.filter(i => !gone[i]), ...(!f.bottled && items.includes('message') ? (['message'] as const) : [])];
};
