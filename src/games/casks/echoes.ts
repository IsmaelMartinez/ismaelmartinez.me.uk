/**
 * What comes back. Small things with an end of their own, none of which
 * anybody needs: which war it was, what is on a troll's sign, a speech in one
 * piece, a form for whoever moans in a shop, breakfast for two, and Tuesday.
 */
import { again, ask, asked, change, cue, has, late, lose, oneTomato, paco, say, talk, times, type Beat, type Item, type Speaker, type Story, type Talker, type Verb } from './beats';
import { pending } from './ferry';
import { unasked } from './glass';
import type { LineKey } from './lines/en';
import type { Spot } from './places';
import { knowsHat, SPEECH } from './talk';

// ------------------------------------------------------------ which war it was

/** Everybody knows which war it was, and no two of them the same one. */
export const WITNESSES = ['captain', 'fisher', 'hamish', 'regular', 'champion', 'granny', 'nuria', 'gerald'] as const;
/** Nobody thinks to ask until somebody has been asked and not said. */
export const which = (s: Story): boolean => ['avia.war', 'ferran.war', 'war.which'].some(id => asked(s, id));
export const witnesses = (s: Story): number => WITNESSES.filter(who => asked(s, `${who}.war`)).length;
/** After an answer: with the last of them he has done the sum. */
export const summed = (s: Story, topic: string): Beat[] =>
  WITNESSES.some(who => topic === `${who}.war`) && !asked(s, topic) && witnesses(s) === WITNESSES.length - 1 ? paco('wars.nine') : [];
/** Whether he has been round all of them and not to her. */
export const summable = (s: Story): boolean => witnesses(s) === WITNESSES.length && !asked(s, 'wars.mine');
/** Only she was in it, and it was only the one. She has never been asked by anybody who had asked everybody else. */
export const theWar = (s: Story): Beat[] =>
  !summable(s) ? []
  : [...paco('wars.ask'), ...say('avia', 'wars.thursday', 'wars.soup'), ...paco('wars.all'), ...say('avia', 'wars.was'), ...say('ferran', 'wars.now'), ...say('avia', 'wars.always'), again('war'), ask('wars.mine')];

// ------------------------------------------------------------- his name on it

/** What he would really like, for whoever has every insult there is and the prize for it. */
export const named = (s: Story): Beat[] =>
  !times(s, 'rosette') || asked(s, 'troll.named') ? []
  : [...say('troll', 'name.never'), ...paco('name.what'), ...say('troll', 'name.wee'), ask('troll.named'), ...say('title', 'name.write'), ...say('troll', 'name.home')];

// ------------------------------------------------------------ the whole speech

/** All six pieces of it, in the order he said them, from the table he said it on. */
export const whole = (s: Story): boolean => !!s.flags.hat && SPEECH.every(who => asked(s, `${who}.speech`));
export const speechWhole = (): Beat[] => [
  change(x => void (x.night = 'regular'), 'night'), ...say('fernando', 'whole.one', 'whole.two', 'whole.three'), change(x => void (x.night = null), 'now'),
  ...paco('whole.then'), ...say('fernando', 'whole.up')
];

// ---------------------------------------------------------------- in the shop

/** What there is to complain about in a shop where there is a form for it. */
const FORMS = ['father', 'calendar', 'shopdoor', 'sofa', 'drawers', 'till', 'shelf'] as const;
const formed = (s: Story, spot: string): boolean => asked(s, `form.${spot}`);
export function form(s: Story, spot: Spot): Beat[] | null {
  const about = FORMS.find(f => f === spot);
  if (!about || s.place !== 'shop') return null;
  const moan = paco(`moan.${about}`);
  if (formed(s, about)) return [...moan, ...say('gerald', times(s, 'form.more') % 2 ? 'form.more2' : 'form.more1'), again('form.more')];
  const last = FORMS.every(f => f === about || formed(s, f)) ? [...say('gerald', 'form.nice'), ...paco('form.pen'), ...say('gerald', 'form.wall')] : [];
  return [...moan, ...say('gerald', `form.${about}`), ask(`form.${about}`), ...last];
}

// ------------------------------------------------------------ what is left to do

/** What each thing left undone has to have been heard of first, since she is not one to give anything away. */
const HEARD: Partial<Record<LineKey, (s: Story) => unknown>> = {
  'todo.sink': s => s.flags.hat, 'pend.tea': s => s.flags.hat, 'pend.troll': s => s.flags.crossed, 'pend.dance': s => s.flags.bill, 'pend.halo': s => s.flags.sent, 'pend.gerald': s => s.flags.sawShop, 'pend.paid': s => s.flags.bill, 'pend.band': s => s.flags.sawSquare
};
const AT_ONCE = 2;
/** What is on it that she has not told him yet: first what he is here for, and the rest are other people's. */
function untold(s: Story): LineKey[] {
  const f = s.flags;
  const main: LineKey = !knowsHat(s) ? 'todo.owe' : !f.hat ? 'todo.hat' : !f.washed ? 'todo.hill' : !f.against ? 'todo.tide' : late(s) ? 'todo.week' : 'todo.none';
  const others = [...(unasked(s) ? (['todo.sink'] as const) : []), ...pending(s).filter(line => line !== main)];
  // Nobody is finished who has somebody waiting for him, whether he has been told of it or not.
  return [...(main === 'todo.none' && others.length ? [] : [main]), ...others.filter(line => !HEARD[line] || HEARD[line](s))].filter(line => !asked(s, line));
}
/** The captain keeps a list, and he is on it. She says each thing on it once, and he need not ask when there is nothing new. */
export function todo(s: Story): Beat[] {
  const all = untold(s);
  const now = all.slice(0, AT_ONCE + Number(all[0]?.startsWith('todo.')));
  return [...paco('ask.captain.todo'), ...say('captain', ...now), ...now.map(ask)];
}

// -------------------------------------------------------------------- Tuesday

const QUEUED: Partial<Record<Spot, Speaker>> = { hamish: 'hamish', dolors: 'dolors', quim: 'quim', granny: 'granny', fisher: 'fisher', lawyer: 'lawyer' };

/** The square, for whoever has sailed and comes back: the longest queue the island has ever had. */
export const tuesday = (): Beat[] => [...say('hamish', 'week.today'), ...paco('week.long'), ...say('hamish', 'week.sunday'), ...say('tower', 'week.second')];
export const comeIn = (): Beat[] => [...say('carme', 'week.come'), ...say('crowd', 'week.others'), ...say('title', 'week.sleeves')];

/** Each of them has the one thing to say about it, and after that they are all after Hamish. */
function queues(s: Story, who: Speaker): Beat[] {
  if (who === 'hamish') return say(who, 'week.me');
  if (who === 'lawyer' || asked(s, `week.${who}`)) return say(who, 'week.after');
  return [...say(who, `week.in.${who}` as LineKey), ask(`week.${who}`)];
}

/** Everybody has come for the steak, and everybody took it that somebody else was bringing the bread. */
export function atCarmes(s: Story, verb: Verb, spot: Spot, item?: Item): Beat[] | null {
  if (!late(s)) return null;
  const who = QUEUED[spot];
  if (who) return verb === 'look' ? paco('look.week') : queues(s, who);
  if (spot !== 'carme') return null;
  if (verb === 'talk') return say('carme', 'week.brave');
  // Whatever he has made of them already is what he means by it.
  let first: Beat[] = [];
  if (item === 'bread' || item === 'tomato') {
    const made = (['sandwich', 'rubbed'] as const).find(i => has(s, i));
    // One half of it is enough to have come with. Somebody there has the other about him, and his hands know what to do.
    if (!made) {
      const other = item === 'bread' ? 'tomato' : 'bread';
      first = [...(has(s, other) ? [] : [...say('carme', 'week.half'), ...(other === 'bread' ? say('dolors', 'week.loaf') : say('fisher', 'week.tomato'))]), ...say('title', 'third.hands'), ...(has(s, 'tomato') ? oneTomato(s) : [])];
    }
    item = made ?? 'rubbed';
  }
  if (item === 'fishy') return say('carme', 'week.fish');
  if (item !== 'rubbed' && item !== 'sandwich') return null;
  return [
    ...first, ...(item === 'rubbed' ? say('granny', 'week.oil') : []), lose(item), ...(has(s, 'bread') ? [lose('bread')] : []), cue('eat'), ...say('carme', 'week.first'), ...say('title', 'week.steak'), ...say('carme', 'week.against'),
    ...say('title', 'week.hand'), ...say('quim', 'week.quim'), cue('cheer'), ...say('hamish', 'week.next'), ask('week.fed')
  ];
}

// ------------------------------------------------------------------- breakfast

/** One breakfast for two, for the two who are on that quay on a Monday. */
export const breakfast = (): Beat[] => [...say('title', 'early.crab'), ...say('captain', 'early.you'), ...say('fisher', 'early.warm')];

/** What nobody has to walk away from: her list, whenever he likes. */
export const listed = (s: Story, who: Talker): boolean => who === 'captain' && !!s.flags.quest && untold(s).length > 0;
export const idles = (s: Story, who: Talker): Beat[] => (listed(s, who) ? [talk('captain')] : []);
