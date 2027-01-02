/** The page's side of the adventure: buttons, walking, and saying the beats one at a time. */
import { createGameAudio, createGameLoop, listenUntilSwap, mountCabinet, wireSoundToggles } from '../engine';
import { isExpanded } from '../engine/fullscreen';
import { midway, resumed } from './lastbeach';
import { hint, nudged, step } from './hints';
import { DANCE, HOLDING } from './dance';
import { drawIcon, drawTail, iconOf, type Icon } from './icons';
import { WITNESSES, witnesses } from './echoes';
import { bodyOf, onHimself } from './himself';
import type { Locale } from '../../i18n/translations';
import type { LineKey, Lines } from './lines/en';
import { CYCLE, cycleFor, TROT } from './paco';
import { DRIPPING, ENTRANCE, ENTRY, FLOOR, H, HEADS, ADMIRES, ASIDE, BURN, MARK, OVER, OVERHEAD, ARMS, SET_DOWN, held as inArms, STONES, HURLED, INDOORS, BRIDGE_AT, CHAIR, FOLLOWS, RISES, SAT, seated, bathing, hatted, PLACES, SPLASH, spotIn, SETTLED, SPOTS, STEEPLE, W, WIDTH, type Cast, type Place, type Spot, type SpotPlace } from './places';
import { PIXEL } from './pixels';
import { rollAt } from './pub';
import { PLAYS } from './acting';
import { keptFromGame, speakerOf } from './access';
import { album } from './album';
import { portion } from './balloons';
import { bodyAt, dodge, FACE, FACELESS, faceAt, keepOff, onlookers, ROOM, type Box } from './clear';
import { aloft, cameraFor, cameraIn, createRenderer, dealing, directed, HOMEWARDS, mouthOf, stageOf, strollOf, type Mouth, type Vision } from './render';
import { LOFT, stageWidth } from './scene';
import { DOWNPOUR } from './square';
import { signsIn } from './signs';
import { createSound, letsOut, rings } from './sound';
import { createSoundtrack, crowded, hushAt, moodOf, remembering, sung, type Hush, type Mood } from './soundtrack';
import { faceOf, SPEECH, TO_LOSE, TO_WIN } from './talk';
import { BLUNT, NIGHTS, VERSES, act, begin, choices, choose, combine, createStory, handle, murky, plain, restore, run, visible, type Beat, type Cue, type Flag, type Item, type Speaker, type Story, type Verb } from './story';
import { paintTitle } from './title';
import { ASIDES, BRIDGE_LOSE, BRIDGE_WIN, hears } from './bridge';
import { createStanding, verdictOf } from './verdict';
import { backAshore, ends, riddles, serene } from './ferry';
import { scorecard, type Foe } from './marks';
import { SINK_LOSE, SINK_WIN, comeDown } from './uphill';
import { onThePhone } from './mum';
import { dawdled, fedUp, uncomplaining } from './morning';
import { spoken } from './lines/spoken';
import { leftIn, past, self, served, sitDown } from './me';
import { picked, stillWaits, toSay, waitsFor, type Order, type Waits } from './order';
import { MANY, asking, createStuck, itemName, parting, thread, unseen, laidOut, questionOf, whereabouts, words } from './question';
import { between, cropFor, roomIn, shotOf, type Shot } from './view';
import { landed } from './ways';
import { sentence } from './words';
import { choral, gapAt, nightLook, unpacking, fetchPast, rise, awaits, lost } from './later';

const SAVE = 'arcade-save-casks';
const WALK = 170;
/** How much of a trot he goes at, at so many times that. Fernando has none: he is on tiptoe. */
const trotAt = (pace: number, place: Place): number => (place === 'night' ? 0 : Math.round(Math.min(1, Math.max(0, pace - 1)) * TROT));
/** Seconds the story waits after a change, for it to be seen. */
const PAUSE: Partial<Record<Cue, number>> = {
  weather: 0.7, place: 0.35, steak: 3, pancetta: 3, cauliflower: 3, catch: 1.4, hat: 1, stand: 2.2, night: 1.2, now: 0.7, moon: 1.2, door: 0.8, moo: 0.5, leaves: 0.05, take: 0.15, ring: 1, plates: 1.1, bill: 2.3, gasp: 0.8, bray: 1.1,
  dunk: 1.7, bleat: 0.5, hook: 1.8, wake: 2.4, choir: 1.4, seats: 1.4, eat: 1.2, wash: 3.4, sail: 3, bell: 0.9, hush: 1.4, climb: 1.5, cross: 3, swig: 2.1, pack: 1.7, shows: 1.1, caught: 1.5, putDown: 0.6,
  cheer: 1.6, throw: 1.7, short: 2.5, meanwhile: 1.1, back: 0.5
};
/** What remembers that he has been there before. */
const SEEN: Partial<Record<Place, Flag>> = { harbour: 'sawHarbour', pub: 'sawPub', square: 'sawSquare', shop: 'sawShop', hill: 'sawHill', still: 'sawStill', house: 'sawHouse', butcher: 'sawButcher', wreck: 'sawWreck' };
/** How long the picture takes to come home from the far end of a new place. */
const PAN = 2.6;
/** How far, on the screen, a tap may miss something small. */
const NEAR_MISS = 14;
/** Seconds a line stays whatever is pressed, so that two taps in a hurry do not lose one. */
const AT_LEAST = 0.25;
/** Seconds that what is here stays marked, and what a hint was about. */
const SHOWN = 7;
const LIT = 4;
/** How far a thumb goes before it is sliding the picture and not pressing something in it. */
const SLIDES = 12;
/** Seconds of nothing at all in that first fog before the verb for it is pointed out. */
const IDLE = 25;
/** How near the cow lets him come. */
const COW = 1006;
/** Under this many pixels on the screen a thing is small, and a thumb is allowed to miss it. */
const SMALL = 40;
/** Two presses closer together than this were meant for one, in milliseconds. */
const HASTY = 700;
/** Seconds that the words are left alone for once a conversation has nothing in it but goodbye. */
const SETTLES = 0.6;

/** Lines of words to a balloon. What takes more is said in two. */
const ROWS = 4;
/** How much of a frame there has to be over the picture for somebody up a steeple to be given it for his words. */
const SKY = 60;

/** What has done all it is going to do, and goes to the back of his trousers. */
const SPENT: Partial<Record<Item, (s: Story) => unknown>> = {
  receipt: () => true,
  empty: s => s.flags.quest,
  full: s => s.flags.quest,
  towel: s => s.items.includes('list'),
  thistle: s => s.items.includes('list'),
  boot: s => s.flags.sawPub,
  goodoil: s => s.flags.fed,
  oil: s => s.flags.gullGone,
  ticket: s => s.flags.staying
};

/** His trousers from the top: the newest things first, and last whatever is only being carried about. */
function pocketsOf(s: Story): Item[] {
  const all = [...s.items].reverse();
  return [...all.filter(i => !SPENT[i]?.(s)), ...all.filter(i => SPENT[i]?.(s))];
}

type Point = readonly [number, number];

interface Saved {
  story: Story;
  at: Point | null;
  /** What had just been said to him, if he was in the middle of a conversation. */
  heard: LineKey | null;
  /** How long ago that was, in milliseconds, where it is known. */
  away: number;
}

/** What the card at the end begins with. */
const SUMS: readonly LineKey[] = ['ui.kept', 'ui.sides', 'ui.rude'];

/** The story as it was left, and where in the place he was standing. */
function load(): Saved | null {
  try {
    const text = localStorage.getItem(SAVE);
    const story = restore(text);
    if (!story) return null;
    const { at, heard, when } = JSON.parse(text!) as { at?: unknown; heard?: unknown; when?: unknown };
    // Whatever is still to be told of the church is told from the top of it: the speech they have called for, or the way down.
    if (story.flags.hat && !story.flags.down) return { story, at: STEEPLE, heard: story.talk && typeof heard === 'string' ? (heard as LineKey) : null, away: 0 };
    const [x, y] = Array.isArray(at) ? at.map(Number) : [NaN, NaN];
    const [back, front] = FLOOR[story.place];
    return { story, at: x > 0 && x < WIDTH[story.place] && y >= back && y <= front ? [x, y] : null, heard: typeof heard === 'string' ? (heard as LineKey) : null, away: typeof when === 'number' ? Date.now() - when : 0 };
  } catch {
    return null;
  }
}

function store(s: Story | null, at?: Point | null, heard?: LineKey | null): void {
  try {
    if (s) localStorage.setItem(SAVE, JSON.stringify({ ...s, at, heard, when: Date.now() }));
    else localStorage.removeItem(SAVE);
  } catch {
    // Nowhere to keep it: the story is played in one go.
  }
}

export function initCasksGame(): void {
  const cabinet = mountCabinet('casks-root');
  if (!cabinet) return;
  const { root, canvas, ctx, el } = cabinet;
  // What is written on the page is here, and what is said comes after the first picture.
  const lines = JSON.parse(el('casks-lines').textContent || '{}') as Lines;
  let fluent = false;
  let wordless = false;
  const learnt = spoken(el('casks-lines').dataset.lang as Locale, () => (wordless = true)).then(all => {
    Object.assign(lines, all);
    fluent = true;
  });
  const stage = el('stage');
  const spotBox = el('spots');
  const speech = el('speech');
  // What a screen reader is told, which is the balloon and whose it is.
  const heardAloud = el('heard');
  const tail = el('tail') as HTMLCanvasElement;
  const title = el('title') as HTMLCanvasElement;
  const told = el('sentence');
  const score = el('score');
  const verbBox = el('verbs');
  const pocketBox = el('pockets');
  const sayBox = el('choices');
  const hintButton = el('hint-btn');
  const hereButton = el('here-btn');
  const skipButton = el('skip-btn');
  const above = el('above') as HTMLCanvasElement;
  above.width = W / PIXEL;
  above.height = LOFT;
  // It grows and shrinks about the foot of the picture that it stands on.
  above.style.setProperty('--foot', `${100 + (H / PIXEL / LOFT) * 100}%`);
  const ending = el('end-overlay');
  const panel = root.querySelector<HTMLElement>('.panel')!;
  const verbButtons = [...verbBox.querySelectorAll<HTMLButtonElement>('button')];

  const audio = createGameAudio({ tracks: [], unhurried: true });
  const music = createSoundtrack(audio);
  const sound = createSound(audio);
  wireSoundToggles(audio);
  signsIn(document.documentElement.lang);
  const renderer = createRenderer(canvas, ctx, lines['ui.notYet'], lines['ui.banner']);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  let story = createStory();
  let playing = false;
  let queue: Beat[] = [];
  let speaking: Speaker | null = null;
  let line: LineKey | null = null;
  let offers: Item | undefined;
  /** The last thing anybody else said in this conversation. */
  let heardLast: LineKey | null = null;
  /** What has been said since he last had his hands back, and whoever he was talking to then. */
  let telling: { who: Speaker; line: LineKey }[] = [];
  let talked: Story['talk'] = null;
  /** Seconds that nothing has been tried for, on the first beach. */
  let idle = 0;
  /** The replies that had been put away have been asked for. */
  let older = false;
  /** Seconds left of the change being shown. */
  let left = 0;
  /** A line stays up until it has been read, which only the player knows. */
  let waiting = false;
  /** When what is being shown came up. */
  let since = 0;
  /** What is still to come of a line too long for one balloon, and when the one on show came up. */
  let rest = '';
  let up = 0;
  let clock = 0;
  let mood: Mood | null = null;
  let hush: Hush = null;
  let vision: { of: Vision; age: number } | null = null;
  let bill: number | null = null;
  let splash: number | null = null;
  /** The change being shown, and for how long it has been. */
  let cued: { name: Cue; age: number } | null = null;
  /** How long the cow has been on her way home. */
  let leaving: number | null = null;
  let door = false;
  let sitting = false;
  let x = 645;
  let y = 324;
  let face: 1 | -1 = 1;
  let turn = 0;
  let stride = 0;
  /** How much of a trot his steps are; null while he stands. */
  let trots: number | null = null;
  let going: { to: Point; then: (() => void) | null; order?: Order } | null = null;
  /** A walk or a flight that belongs to the story: he goes whether he likes it or not. */
  let sent: { from: Point; to: Point; age: number; over: number; high: number; land: Point } | null = null;
  let camera = 0;
  /** How many units of the picture the frame has room for, how many are in it just now, and where in the picture they begin. */
  let room = W;
  let across = W;
  let crop = 0;
  /** The picture is another one, and nothing slides to it. */
  let cut = true;
  /** Whoever else is in this conversation, so that the frame has the two of them in it. */
  let mate: number | null = null;
  /** A new place, shown from its far end. */
  let pan: number | null = null;
  /** Something the keyboard has found that is out of the picture. */
  let glance: number | null = null;
  /** Where a thumb has slid the picture to, for a look round without a step taken. */
  let look: number | null = null;
  let was: Place = 'beach';
  /** When a door was last heard. */
  let doored = -9;
  /** What he has walked up to, so that his words can keep off it. */
  let about: Spot | null = null;
  let verb: Verb | null = null;
  let held: Item | null = null;
  let pointed: Spot | null = null;
  let other: Item | null = null;
  /** Whether the pointer is on him, or the keyboard, with a verb picked or something in his hand that could be used on himself. */
  let himself = false;
  /** Whoever a verb was pressed on before there was anything to do it with. */
  let waits: Waits | null = null;
  /** What he has only looked at, and may think that he has picked up. */
  let glanced: Item | null = null;
  /** Seconds left of everything here wearing its name, or of one thing being pointed out. */
  let shown = 0;
  let lit: { spot: Spot; left: number } | null = null;
  /** What Fernando has just said straight, to be pointed out once it has been read. */
  let meant: Spot | null = null;
  /** Things tried since the story last got on, and what it was waiting for. */
  const stuck = createStuck();
  /** What has been said since the page was opened, and how things stood before the last thing tried. */
  const heard = new Set<LineKey>();
  /** The verses he has used in the bout he is in. */
  const spent = new Set<string>();
  let before: string | null = null;
  let fresh = false;
  /** Everybody with something to say in what is being told. */
  let company = new Set<Speaker>();
  /** In a conversation, what he may say taking the place of what he may do. */
  let chatting = false;
  /** Whether it is being played with the keyboard, and what that was last on. */
  let keyed = false;
  let last: string | null = null;

  const busy = () => waiting || queue.length > 0 || left > 0;
  /** Whether he is on the ferry again, having been home once. */
  const skippable = () => story.place === 'deck' && !!story.count.ended;
  /** What a thing is called just now: up in the house it is always last night, and washing that has woken up is not washing. */
  const nameOf = (spot: Spot): string =>
    lines[(murky(story, spot) ? 'spot.murk' : story.place === 'night' ? (spot === 'sky' ? 'spot.moon' : spot === 'prints' && !story.flags.waltzed ? 'spot.smooth' : `spot.${spot}`) : spot === 'sky' ? (story.place === 'house' ? 'spot.night' : `spot.${story.weather}`) : spot === 'angels' && story.flags.angels ? 'spot.angelsUp' : spot === 'granny' && story.place === 'butcher' ? 'spot.grannyOut' : spot === 'carme' && story.flags.aired ? 'spot.carmeHer' : `spot.${spot}`) as LineKey];

  /** On the beach last night he had another way of going about it, and there it is a word of its own. */
  const verbName = (v: Verb): string => (story.place === 'night' && v === 'moan' ? lines['verb.praise'] : lines[`verb.${v}`]);

  const whereIs = (spot: Spot): SpotPlace => spotIn(story, spot);

  /** The weather, outdoors: it is everywhere, so there is nowhere to walk to for it. */
  const overhead = (spot: Spot): boolean => spot === 'sky' && (story.place === 'night' || !INDOORS.includes(story.place));

  function sayWhat(): void {
    const due = !verb && !held && !himself ? still() : null;
    const owed = due && (!pointed || pointed === due.to) ? due : null;
    const mine = himself || owed?.to === 'self';
    const { verb: v, spot: on, item: hand } = toSay({ verb: verb ?? owed?.verb ?? (himself ? 'look' : null), held, pointed: owed && owed.to !== 'self' ? owed.to : pointed, other: !!other }, going?.order ?? null, spot => plain(spot, story));
    const talking = story.talk !== null && !busy();
    // A bout has the score there from its first line to its last.
    root.classList.toggle('is-asked', talking || BOUTS.has(story.talk));
    told.style.removeProperty('--fit');
    delete told.dataset.verdict;
    tellScore();
    if (talking) return repeat();
    if (waiting) {
      // Whether that was one to him or to them is never left to the joke.
      const verdict = verdictOf(story, line);
      const on = lines[keyed ? 'ui.nextKey' : 'ui.next'];
      told.textContent = verdict ? `${lines[`ui.${verdict}`]} ${on}` : on;
      if (verdict) told.dataset.verdict = verdict;
      return;
    }
    if (busy() || !v) {
      // To begin with, that a tap is all it takes.
      told.textContent = !busy() && uncomplaining(story) ? (fedUp(story) ? sentence('{verb} {thing}', { verb: verbName('moan'), thing: nameOf('sky') }) : lines[keyed ? 'ui.tapKey' : 'ui.tap']) : '\u00a0';
      return;
    }
    const thing = mine ? me() : on ? nameOf(on) : other && other !== hand ? lines[itemName(story, other)] : '';
    const item = hand ? lines[itemName(story, hand)] : '';
    const form = v === 'give' ? 'to' : 'with';
    // To somebody, and with nothing yet: there is a gap in it for whatever is pressed next.
    const gap = !hand && (mine || !!on) && (v === 'give' || !!owed);
    const template = hand || gap ? lines[`ui.${form}${thing ? 'Both' : 'Item'}` as LineKey] : '{verb} {thing}';
    const said = sentence(template, { verb: verbName(v), item: gap ? (other ? lines[itemName(story, other)] : '…') : item, thing });
    told.textContent = story.place === 'night' ? `${lines['ui.fernando']}: ${said}` : said;
  }

  /** Keeps what he has to answer in sight while he thinks: the whole of it in a bout, and otherwise as much of the end of it as there is room for. */
  function repeat(): void {
    const { excuse } = story.duel;
    const put = asking(story, heardLast);
    // What they do while they say it has been seen.
    const said = put ? words(put.of ? sentence(lines[put.line], put.of) : lines[put.line]) : '';
    const parts = said.match(/.+?(?:[.!?…]+[)»”"’]*(?=\s|$)|$)\s*/g) ?? [said];
    const spills = () => told.scrollHeight > told.clientHeight + 1;
    for (let from = 0; from < parts.length; from++) {
      const cut = parts.slice(from).join('').trim();
      // Without the end of a quotation that has lost its beginning.
      const text = from && !/[“«]/.test(cut) ? cut.replace(/[”»]/g, '') : cut;
      told.style.removeProperty('--fit');
      // In one piece, since the line itself is laid out as a grid.
      const all = document.createElement('span');
      all.append(/^\(.*\)$/.test(text) || !text ? text || '\u00a0' : quoted(text, pick(excuse as string)));
      told.replaceChildren(all);
      for (let k = 0.92; k > (excuse ? 0.6 : 0.72) && spills(); k -= 0.08) told.style.setProperty('--fit', String(k));
      if (excuse || !spills()) return;
    }
  }

  /** Which word of an insult to pick out: what it rhymes on, for whoever has been in the water, or in one that rhymes with nothing, the first that is shouted. */
  const pick = (id: string | null): 'rhyme' | 'plain' | false =>
    story.talk !== 'troll' || id === 'final' ? false : (BLUNT as readonly string[]).includes(id ?? '') ? 'plain' : hears(story) && 'rhyme';
  const quoted = (text: string, rhymes: ReturnType<typeof pick>): Node =>
    rhymed(document.documentElement.lang.startsWith('en') ? `“${text.replace(/“/g, '‘').replace(/”/g, '’')}”` : `«${text.replace(/«/g, '“').replace(/»/g, '”')}»`, rhymes);

  /** A verse with the word it rhymes on picked out, since that is what is looked for. */
  function rhymed(text: string, how: ReturnType<typeof pick>): Node {
    const all = document.createDocumentFragment();
    const [, before, word, after] = (how && text.match(how === 'plain' ? /^(.*?)(\p{Lu}[\p{Lu}·]{3,})(.*)$/u : /^(.*?)([\p{L}\p{M}'’·-]+)([^\p{L}]*)$/u)) || [];
    if (!word) {
      all.append(text);
      return all;
    }
    const b = document.createElement('b');
    b.textContent = word;
    all.append(before, b, after);
    return all;
  }

  /** How the bout stands: a pip for each one he has to win, and under them one for each he can lose. */
  const BOUTS = new Set<unknown>(['dolors', 'troll', 'washing']);
  const standing = createStanding();
  function tellScore(): void {
    const most = { dolors: [TO_WIN, TO_LOSE], troll: [BRIDGE_WIN, BRIDGE_LOSE], washing: [SINK_WIN, SINK_LOSE] }[story.talk as string];
    // It stays for the whole of the bout, so that nothing round it moves when a line ends.
    score.hidden = !most;
    if (!most) return;
    const { right, wrong } = standing(story, line);
    const [win, lose] = most;
    score.replaceChildren(...scorecard(story.talk as Foe, [right, wrong], [win, lose], hatted(story)));
    score.setAttribute('aria-label', sentence(lines['ui.score'], { right: String(right), win: String(win), wrong: String(wrong), lose: String(lose) }));
  }

  const me = (): string => lines[story.place === 'night' ? 'ui.fernando' : 'ui.paco'];

  function pickVerb(next: Verb | null): void {
    waits = glanced = null;
    verb = picked(verb, next);
    held = null;
    refresh();
  }

  /** He can be got at by Tab like anything else in the picture. */
  const own = document.createElement('button');
  own.type = 'button';
  own.dataset.self = '';
  /** Where he is in the picture, in the units of the place. */
  const body = () => bodyOf({ x, y }, seated(story, { x, y }) ? y - SAT : story.place === 'hill' && !bathing(story, { x, y }) ? rise(x, y) : 0);

  /** Brings the buttons in line with the story. Only what changed is touched, so the keyboard keeps its place. */
  function refresh(): void {
    const there = visible(story);
    const { spot: onSpot, item: onItem } = (document.activeElement as HTMLElement | null)?.dataset ?? {};
    if (document.activeElement === own) last = '[data-self]';
    else if (onSpot || onItem) last = onSpot ? `[data-spot="${onSpot}"]` : `[data-item="${onItem}"]`;
    spotBox.hidden = story.away || !!story.night;
    const old = new Map([...spotBox.querySelectorAll<HTMLButtonElement>('[data-spot]')].map(b => [b.dataset.spot as Spot, b]));
    let after: Element | null = null;
    for (const spot of SPOTS) {
      let button = old.get(spot);
      if (!there.includes(spot)) {
        button?.remove();
        if (pointed === spot) pointed = null;
        continue;
      }
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.dataset.spot = spot;
        if (after) after.after(button);
        else spotBox.prepend(button);
      }
      const [bx, by, bw, bh] = whereIs(spot).box;
      const wide = WIDTH[story.place];
      button.style.cssText = `left:${(bx / wide) * 100}%;top:${(by / H) * 100}%;width:${(bw / wide) * 100}%;height:${(bh / H) * 100}%`;
      button.setAttribute('aria-label', nameOf(spot));
      after = button;
    }
    // He is pressed by the picture of him, wherever that has got to, and by the keyboard through this.
    const [mx, my, mw, mh] = body();
    const wide = WIDTH[story.place];
    own.style.cssText = `pointer-events:none;left:${(mx / wide) * 100}%;top:${(my / H) * 100}%;width:${(mw / wide) * 100}%;height:${(mh / H) * 100}%`;
    own.setAttribute('aria-label', me());
    if (!own.parentElement) spotBox.append(own);
    for (const b of verbButtons) {
      b.setAttribute('aria-pressed', String(b.dataset.verb === verb));
      if (b.dataset.verb === 'moan') b.textContent = verbName('moan');
    }
    const have = [...pocketBox.querySelectorAll<HTMLButtonElement>('button')].map(b => b.dataset.item);
    const now = pocketsOf(story);
    if (have.join() !== now.join()) {
      pocketBox.scrollTop = 0;
      pocketBox.replaceChildren(
        ...now.map(item => {
          const b = document.createElement('button');
          b.type = 'button';
          b.dataset.item = item;
          const name = document.createElement('span');
          name.textContent = lines[itemName(story, item)];
          b.append(iconOf(item), name);
          return b;
        })
      );
    }
    for (const b of pocketBox.querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.item === held));
    const talking = story.talk !== null && !busy();
    // The keyboard is left on the line being said, and given something to press after it.
    if (!talking && sayBox.contains(document.activeElement)) speech.focus({ preventScroll: true });
    sayBox.hidden = !talking;
    if (story.talk === null && !busy()) {
      heardLast = null;
      older = false;
      spent.clear();
    }
    // For as long as the bout lasts, so that nothing grows and shrinks between one verse and the next.
    panel.classList.toggle('is-verse', story.talk === 'troll');
    verbBox.hidden = pocketBox.hidden = talking;
    if (talking) {
      chatting = true;
      answers();
      sayBox.scrollTop = 0;
      sayBox.querySelector('button')?.focus({ preventScroll: true });
    } else if (!busy() && (chatting || (keyed && document.activeElement === document.body))) {
      // The keyboard goes back to whoever he was talking to, or to what it was on if that is still there.
      const back = chatting ? about && `[data-spot="${about}"]` : last;
      chatting = false;
      ((keyed && back && root.querySelector<HTMLButtonElement>(back)) || verbButtons[0]).focus({ preventScroll: true });
    }
    root.classList.toggle('is-busy', busy());
    root.classList.toggle('is-skippable', skippable());
    root.classList.toggle('is-serene', !!untouched().length);
    hereButton.setAttribute('aria-disabled', String(story.talk !== null));
    mark();
    lay();
    sayWhat();
    if (story.talk === null && !busy()) mate = null;
  }

  /** What he may say. In verse there can be a great deal of it, so what he has not used yet comes first and what closes it stays at the foot of it. */
  function answers(): void {
    const verse = story.talk === 'troll';
    const isVerse = (id: string) => (VERSES as readonly string[]).includes(id);
    const closing = (id: string) => id === 'wait' || id === 'enough';
    const { list: all, away } = laidOut(story.talk, choices(story), older, story);
    const used = (id: string) => verse && isVerse(id) && spent.has(id);
    const list = [...all.filter(c => !used(c.id)), ...all.filter(c => used(c.id))].sort((a, b) => Number(closing(a.id)) - Number(closing(b.id)));
    sayBox.replaceChildren(
      ...list.map(c => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.choice = c.id;
        const aside = verse && ASIDES.includes(c.id);
        b.append(rhymed(lines[c.line], !verse || aside ? false : isVerse(c.id) ? pick(c.id) : false));
        b.classList.toggle('is-aside', aside || c.id === 'how' || (story.talk === 'weather' && c.id === 'bye'));
        // Nor does saying nothing at all.
        b.classList.toggle('is-hush', c.id === 'wait' && hears(story));
        // What rhymes with nothing is mostly short, and two go in the room of one.
        b.classList.toggle('is-short', verse && lines[c.line].length < 34);
        return b;
      })
    );
    if (away) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'is-aside';
      b.dataset.older = '';
      b.textContent = lines['ui.older'];
      sayBox.lastElementChild!.before(b);
    }
    // The one thing he has never been able to say has its place at the foot of the list, whatever is above it.
    sayBox.classList.toggle('is-last', verse && closing(list.at(-1)!.id));
  }

  /** How much of the picture there is room for, which goes by the shape of the frame and by nothing that is in it. */
  function measure(): void {
    room = roomIn(stage, canvas);
    // The zoom has been taken off to measure, so it is put on again even if it comes out the same. Nothing is painted in between.
    laid = '';
    stage.classList.toggle('is-tall', room < W);
    cut = true;
    frame(0);
  }

  /** Makes room for the whole of the list on show, or else for as many whole rows of it as there are, with an arrow beside them. */
  function lay(): void {
    const list = sayBox.hidden ? pocketBox : sayBox;
    const at = list.scrollTop;
    const fits = () => {
      if (list === pocketBox) even();
      return list.scrollHeight <= list.clientHeight + 1;
    };
    panel.classList.remove('is-tight', 'is-long', 'is-two');
    list.style.maxHeight = '';
    list.style.removeProperty('--row');
    // Two columns, where there is one, for a long list or for one that it makes shorter.
    const two = (yes: boolean) => panel.classList.toggle('is-two', yes && list === sayBox);
    if (!fits()) two(list.children.length >= MANY);
    if (!fits()) {
      panel.classList.add('is-tight');
      two(false);
      const one = list.scrollHeight;
      two(true);
      if (list.scrollHeight >= one) two(false);
    }
    if (!fits()) {
      panel.classList.add('is-long');
      if (list === sayBox) list.style.setProperty('--row', `${Math.max(...[...list.children].map(b => (list.classList.contains('is-last') && b === list.lastElementChild ? 0 : (b as HTMLElement).offsetHeight)))}px`);
      list.scrollTop = 0;
      const { top, bottom } = list.getBoundingClientRect();
      // With the one at the foot of it, which the others go by behind.
      const last = list.classList.contains('is-last') ? (list.lastElementChild as HTMLElement) : null;
      const foot = last ? last.offsetHeight + parseFloat(getComputedStyle(list).rowGap) : 0;
      const whole = [...list.children].filter(b => b !== last).map(b => b.getBoundingClientRect().bottom).filter(b => b <= bottom - foot + 1);
      if (whole.length) list.style.maxHeight = `${Math.max(...whole) - top + foot}px`;
      list.scrollTop = at;
    }
    more();
  }

  /** Every row of his trousers as tall as the tallest, and what takes three lines to say has a smaller picture over it. */
  function even(): void {
    pocketBox.style.removeProperty('--row');
    const all = [...pocketBox.children] as HTMLElement[];
    for (const b of all) b.classList.remove('is-wordy');
    const wordy = all.filter(b => {
      const name = b.lastElementChild!;
      const range = document.createRange();
      range.selectNodeContents(name);
      return range.getBoundingClientRect().height > 2.6 * parseFloat(getComputedStyle(name).lineHeight);
    });
    for (const b of wordy) b.classList.add('is-wordy');
    if (all.length) pocketBox.style.setProperty('--row', `${Math.max(...all.map(b => b.offsetHeight))}px`);
  }

  /** Whether the list on show goes on below what can be seen of it. */
  function more(): void {
    const list = sayBox.hidden ? pocketBox : sayBox;
    const under = list.scrollHeight - list.scrollTop - list.clientHeight;
    panel.classList.toggle('has-more', under > 6);
    // How many of them there are still to see, beside the arrow. What has its place at the foot is always in sight, and hides what is behind it.
    const last = list.classList.contains('is-last') ? list.lastElementChild : null;
    const foot = last ? last.getBoundingClientRect().top : list.getBoundingClientRect().bottom;
    const hidden = unseen([...list.children].filter(b => b !== last).map(b => b.getBoundingClientRect()), foot);
    panel.dataset.more = under > 6 ? `▾${hidden}` : '▴';
  }

  /** Shows what is marked in the picture, and whether help is being offered. */
  function mark(): void {
    spotBox.classList.toggle('is-shown', shown > 0);
    own.hidden = shown > 0;
    hereButton.setAttribute('aria-pressed', String(shown > 0));
    for (const b of spotBox.querySelectorAll<HTMLButtonElement>('[data-spot]')) b.classList.toggle('is-lit', b.dataset.spot === lit?.spot);
    // The one verb that nobody would think of, until he has used it once.
    const slow = uncomplaining(story) && !busy() && (story.asked.includes('pushed') || idle > IDLE);
    verbButtons.find(b => b.dataset.verb === 'moan')!.classList.toggle('is-called', slow && verb !== 'moan');
    if (verb === 'moan' && uncomplaining(story) && lit?.spot !== 'sky') lit = { spot: 'sky', left: LIT };
    for (const b of spotBox.querySelectorAll<HTMLButtonElement>('[data-spot="sky"]')) b.classList.toggle('is-lit', lit?.spot === 'sky');
    hintButton.classList.toggle('is-calling', stuck.is(!!story.flags.quest) && !busy());
  }

  /** Nothing is pointed out any more, and the picture goes back to him. */
  function unlight(): void {
    if (lit) glance = null;
    lit = null;
  }

  /** Counts what is tried for nothing, starting again whenever the story gets on. */
  function tried(): void {
    stuck.tried(step(story).hint, before !== null && !fresh && before === stand());
    before = null;
  }

  /** All there is to change by trying things, but for how often they were tried. */
  const stand = (): string => JSON.stringify([story.place, story.weather, story.items, story.flags, story.asked, story.answers]);

  /** Something the player has tried, which only counts as being stuck if nothing new comes of it. */
  function attempt(would: Beat[]): void {
    const beats = dawdled(story, would);
    before = stand();
    fresh = beats.some(b => 'line' in b && !b.line.startsWith('no.') && !heard.has(b.line));
    tell(beats);
  }

  function ask(): void {
    waits = glanced = null;
    const { move } = step(story);
    meant = nudged(story) && 'spot' in move ? move.spot : null;
    stuck.helped();
    tell(hint(story));
  }

  /** The faces of everybody else he is having words with, which are half of what there is to look at. */
  function faces(who: Speaker): Box[] {
    // Those two are not standing where they stood.
    if (story.night || story.dance || line === 'nt.lead.led') return [];
    return [...new Set([...company, ...(story.talk ? [faceOf(story.talk)] : []), ...onlookers(story, line)])].flatMap(other => {
      if (other === who || other === 'paco' || FACELESS.includes(other)) return [];
      const at = mouthOf(other, story, { x, y }, sitting, camera);
      return at.below || at.beside || !HEADS[stageOf(story)][other as Cast] ? [] : [faceAt(other, at.x, at.y)];
    });
  }

  /** Where somebody's words go. Beside a taller face they keep to the side that is away from it. */
  function mouth(who: Speaker): Mouth {
    const his = who === 'paco' || who === 'fernando';
    const at = mouthOf(who, story, { x, y }, sitting, camera, line, clock - since);
    // Up a steeple there is only a strip of sky beside him, but on a phone held upright there is a whole one above the picture.
    if (his && at.beside && aloft({ x, y }) && ((stage.clientHeight * across) / (stage.clientWidth || 1)) - H > SKY) return { x, y: 14 };
    if (at.beside || at.below || at.from !== undefined || at.to !== undefined || !his) return at;
    const left = framed();
    let [from, to] = [left, left + across];
    for (const [fx, fy, fw] of faces(who)) {
      if (fy > at.y - 16) continue;
      if (fx + fw / 2 > at.x && fx - left > ROOM) to = Math.min(to, fx);
      if (fx + fw / 2 < at.x && left + across - fx - fw > ROOM) from = Math.max(from, fx + fw);
    }
    return to - from > ROOM ? { ...at, ...(from > left && { from }), ...(to < left + across && { to }) } : at;
  }

  /** Draws the box in to its longest line, since a line that breaks early leaves the rest of it empty. */
  function snug(): void {
    speech.style.width = speech.style.maxWidth = '';
    if (speaking) {
      // Beside somebody there is only so much room, reckoned from where the picture is going to stop.
      const at = mouth(speaking);
      const left = framed();
      if (at.from !== undefined || at.to !== undefined) {
        const space = Math.min(across, (at.to ?? left + across) - left) - Math.max(0, (at.from ?? left) - left) - 20;
        if (space < (speech.offsetWidth / (stage.clientWidth || 1)) * across) speech.style.maxWidth = `${(Math.max(120, space) / across) * 100}%`;
      }
    }
    const range = document.createRange();
    range.selectNodeContents(speech);
    const rows = [...range.getClientRects()];
    if (rows.length < 2) {
      // One word, and the arrow after it left on a line of its own.
      const { paddingLeft, paddingRight, paddingTop, paddingBottom, fontSize, lineHeight } = getComputedStyle(speech);
      if (rows.length && speech.offsetHeight - parseFloat(paddingTop) - parseFloat(paddingBottom) > parseFloat(lineHeight) * 1.5) {
        speech.style.maxWidth = 'none';
        speech.style.width = `${Math.ceil(rows[0].width + 1.3 * parseFloat(fontSize) + parseFloat(paddingLeft) + parseFloat(paddingRight))}px`;
      }
      return;
    }
    const tall = speech.offsetHeight;
    const text = Math.max(...rows.map(r => r.right)) - Math.min(...rows.map(r => r.left));
    const { paddingLeft, paddingRight, fontSize } = getComputedStyle(speech);
    const arrow = 1.3 * parseFloat(fontSize);
    const wide = Math.ceil(text + arrow + parseFloat(paddingLeft) + parseFloat(paddingRight));
    if (wide >= speech.offsetWidth) return;
    speech.style.width = `${wide}px`;
    if (speech.offsetHeight > tall) speech.style.width = '';
  }

  /** Says as much of a line as goes in one balloon, to the end of a sentence, and keeps the rest. */
  function utter(text: string, name?: string | null): void {
    const { paddingTop, paddingBottom, lineHeight } = getComputedStyle(speech);
    const most = speaking === 'tower' && mouth('tower').below ? 2 : story.place === 'square' && aloft({ x, y }) ? ROWS - 1 : ROWS;
    // Nor may it be taller than what there is over whoever says it, or it comes down over his face.
    const at = speaking && speaking !== 'title' ? mouth(speaking) : null;
    const unit = across / (stage.clientWidth || 1);
    const sky = at && !at.below && !at.beside && !story.night ? at.y - Math.min(0, H - stage.clientHeight * unit) + 6 : Infinity;
    const fits = () => {
      const rows = Math.round((speech.offsetHeight - parseFloat(paddingTop) - parseFloat(paddingBottom)) / parseFloat(lineHeight));
      return rows <= most && (rows < 3 || speech.offsetHeight * unit + 4 <= sky);
    };
    const [now, left] = portion(text, part => {
      speech.textContent = part;
      snug();
      return fits();
    });
    // Told once it has been measured, and the name only at the head of a line.
    heardAloud.textContent = name ? `${name}: ${now}` : now;
    rest = left;
    up = clock;
  }

  function place(who: Speaker): void {
    const [cw, ch] = [stage.clientWidth || 1, stage.clientHeight || 1];
    const dot = Math.max(4 / 3, Math.floor((cw / room) * PIXEL * 2) / 2);
    stage.style.setProperty('--dot', `${dot}px`);
    const at = mouth(who);
    // The frame, in units of the place. Where all of the picture is in a frame that is taller than it, there is room for words over it.
    const unit = across / cw;
    const left = camera + crop;
    const over = Math.min(0, H - ch * unit);
    if (who === 'title') at.x = left + across / 2;
    const broad = speech.offsetWidth * unit + across * 0.02;
    const deep = (speech.offsetHeight + 7 * dot) * unit;
    // What it may not cover comes before what it is over, and the edge of the picture before both.
    const keep = (to: number, half: number) => Math.min(left + across - half, Math.max(left + half, to));
    const half = Math.min(across, broad) / 2;
    let middle = keep(Math.min((at.to ?? Infinity) - half, Math.max((at.from ?? -Infinity) + half, at.x)), half);
    let foot = at.beside ? at.y + deep / 2 : at.below ? at.y + deep : at.y;
    if ((who === 'paco' || who === 'fernando') && !at.beside && !at.below && !story.night && about && visible(story).includes(about)) {
      const [bx, by, bw, bh] = whereIs(about).box;
      if (Math.abs(bx + bw / 2 - middle) < half + bw / 2 && by < foot && by + bh > foot - deep && foot - by < 110 && by - over > deep) foot = by;
    }
    foot = Math.max(over + deep, foot);
    // Nor over whatever is happening somewhere else in the picture.
    const off = [...keepOff(story, line, who === 'paco' || who === 'fernando', { x, y })];
    // Nor over what they are about, if it is small enough to be got out of the way of.
    if ((who === 'paco' || who === 'fernando') && !at.beside && !at.below && !story.night && about && about !== 'sky' && visible(story).includes(about) && !aloft({ x, y })) {
      const { box } = whereIs(about);
      if (box[2] < 130 && box[3] < 120) off.push(box);
    }
    // Nor over his face, wherever it is that he stands.
    const standing = !story.night && !story.away && !story.dance && !at.below && y > FLOOR[story.place][0] - 20;
    if (standing) off.push([x - 22, y - (bathing(story, { x, y }) ? 64 : sitting ? 70 : 110), 44, 40]);
    // The ham that is being spoken to.
    if (story.flags.hiding && who !== 'paco') off.push([mouthOf('paco', story, { x, y }, sitting, camera).x - 22, 146, 44, 50]);
    off.push(...faces(who));
    // Nor, if it can be helped, over what whoever is speaking does with his hands, nor over the rest of Paco.
    const besides: Box[] = [];
    const spoken = !story.night && !story.dance && !at.below && !at.beside && !FACELESS.includes(who) && who !== 'paco' && FACE[who] === undefined;
    if (spoken && stageOf(story) !== 'deck') besides.push(bodyAt(at.x, at.y));
    if (standing && !sitting && !bathing(story, { x, y })) besides.push(bodyAt(x, y - 112));
    // In a picture from closer to, none of that is where it was.
    if (unpacking(story, line) || choral({ story, line: line && { key: line, age: 0 }, cued: null }) || ((who === 'paco' || who === 'fernando') && !at.beside && !at.below && aloft({ x, y }))) off.length = 0;
    const [px, py] = dodge([middle - broad / 2, foot - deep, broad, deep], off, [left, over, across, ch * unit], besides);
    middle = px + broad / 2;
    foot = py + deep;
    // From here on it is the page: the middle of the box and the foot of it, with the room that is kept for the tail.
    const [mid, base] = [(middle - left) / unit, (foot - over) / unit];
    speech.style.left = `${mid}px`;
    speech.style.top = `${base}px`;
    // Whoever is there has them coming out of his mouth: the tail is on the side that is towards him.
    tail.hidden = who === 'title' || (!!at.below && who !== 'mum' && who !== 'tower')
      || !(who === 'mum' || who === 'tower' || who === 'gull' || at.beside || story.night || (who === 'paco' || who === 'fernando' ? y > FLOOR[story.place][0] - 20 || aloft({ x, y }) : HEADS[stageOf(story)][who as Cast]));
    if (tail.hidden) return;
    const [mx, my] = [(at.x - left) / unit, (at.y - over) / unit];
    const [low, away] = [base - 5 * dot, speech.offsetWidth / 2];
    const beyond = { down: my - low - 4 * dot, top: at.below ? Infinity : low - speech.offsetHeight - my, right: mx - mid - away, left: mid - away - mx };
    let side: keyof typeof beyond = 'down';
    for (const k of ['top', 'right', 'left'] as const) if (beyond[k] > Math.max(0, beyond[side])) side = k;
    tail.dataset.side = side;
    const lean = Math.min(mid + away - 9 * dot, Math.max(mid - away + 9 * dot, mx));
    const level = Math.min(low - 7 * dot, Math.max(low - speech.offsetHeight + 7 * dot, my));
    const [tx, ty] = side === 'down' ? [lean, base] : side === 'top' ? [lean, low - speech.offsetHeight - 4.5 * dot] : [mid + (side === 'right' ? 1 : -1) * (away + 4.5 * dot), level];
    tail.style.left = `${tx}px`;
    tail.style.top = `${ty}px`;
    tail.style.setProperty('--way', lean > mid ? '-1' : '1');
  }

  function put(at: Point): void {
    [x, y] = at;
  }

  function send(to: Point, over: number, high = 0, land = to): void {
    if (Math.abs(to[0] - x) > 2) face = to[0] > x ? 1 : -1;
    sent = { from: [x, y], to, age: 0, over, high, land };
  }

  /** He has got there, by himself or because the player would not wait. */
  function arrive(): void {
    if (!sent) return;
    if (sent.land !== sent.to) splash = 0;
    put(sent.land);
    // On his back, with his head to the one side.
    turn = story.place === 'hill' && inArms({ x, y }) ? -Math.PI / 2 : 0;
    sent = null;
  }

  /** Whether a line is the very next thing. */
  const says = (key: LineKey): boolean => queue.length > 0 && 'line' in queue[0] && queue[0].line === key;

  function cue(name: Cue): number {
    cued = { name, age: 0 };
    sound.cue(name, story.weather);
    if (name === 'place' && clock - doored > 3 && letsOut(was, story.place)) sound.shut();
    if (name === 'place' && rings(was, story.place, !!story.flags.sawButcher)) sound.tinkle();
    switch (name) {
      case 'sail':
      case 'place': {
        about = null;
        const seen = SEEN[story.place];
        const first = !!seen && !story.flags[seen];
        put(queue[0] && 'cue' in queue[0] && queue[0].cue === 'caught' ? OVERHEAD : (ENTRY[story.place][was] ?? [W / 2, FLOOR[story.place][0] + 10]));
        face = x < WIDTH[story.place] / 2 ? 1 : -1;
        door = false;
        bill = splash = null;
        camera = cameraFor(story.place, x);
        cut = true;
        const stop = first ? ENTRANCE[story.place] : undefined;
        if (stop) {
          const over = Math.abs(stop[0] - x) / 230;
          send(stop, over);
          return over;
        }
        if (first && !calm.matches) {
          pan = 0;
          return PAN;
        }
        break;
      }
      case 'caught':
        // Over the hill, and into a pair of arms.
        put(OVERHEAD);
        send(ARMS, PAUSE.caught!, 60);
        break;
      case 'putDown':
        send(SET_DOWN, 0.6, 12);
        break;
      case 'dunk':
        // It lands him in the water, which is a splash, and leaves him there for as long as he has something to say about it.
        send(BURN, 0.9, 60, [...BURN]);
        break;
      case 'sit':
        send(CHAIR, 0.9);
        return 1;
      case 'rise':
        // Out from behind the table by the end of it, since there is no way through.
        if (x !== CHAIR[0] || y !== CHAIR[1]) break;
        send(RISES, 0.7);
        return 0.75;
      case 'follow': {
        // Through to the kitchen after everybody else, at her pace.
        const long = Math.abs(FOLLOWS[0] - x) / 330;
        send(FOLLOWS, long);
        return long;
      }
      case 'climb':
        send(STONES, PAUSE.climb!);
        splash = DOWNPOUR;
        break;
      case 'shows':
        send(ASIDE, Math.min(1, Math.abs(ASIDE[0] - x) / 160));
        break;
      case 'cross':
        // Ramon goes first.
        send(OVER, PAUSE.cross!);
        break;
      case 'gasp':
        // On his mark before the sun gets there, with nobody behind him.
        if (says('air.see')) send(MARK, 0.7);
        break;
      case 'choir':
        // Along the hams, all of them, to the one by itself.
        if (!says('shut.hook')) break;
        send(ADMIRES, 2.8);
        return 3;
      case 'hush':
        hush = 'all';
        break;
      case 'steak':
      case 'pancetta':
      case 'cauliflower':
        vision = { of: name, age: 0 };
        break;
      case 'door':
        doored = clock;
        door = true;
        break;
      case 'leaves':
        leaving = 0;
        break;
      case 'bill':
        bill = 0;
        break;
      case 'throw':
        put([702 + HURLED[0], HURLED[1]]);
        send(STEEPLE, PAUSE.throw!, 110);
        break;
      case 'short':
        if (x < 1000) put([702 - HURLED[0], HURLED[1]]);
        send(SPLASH, 1.2, 190, DRIPPING);
        break;
      case 'meanwhile':
      case 'back':
        camera = cameraIn(story, { x, y });
        cut = true;
        break;
      case 'dance':
        // He is there before he is asked, and she has a bar to come round.
        send(DANCE, story.dance === 'dolors' ? 1.3 : 0.3);
        return HOLDING[story.dance!];
      case 'interval':
        interval();
        return 0;
      case 'end':
        finish();
    }
    return PAUSE[name] ?? 0;
  }

  /** What comes of complaining while the sun goes down, which is tried once and is never needed. */
  const untouched = () => (rest || heard.has('sail.fine') ? [] : serene(story, line));

  /** What a tap or a key does to whatever is being said or done. */
  function onward(): void {
    if (clock - up < AT_LEAST) return;
    if (!rest || !speaking) return next();
    utter(rest);
    place(speaking);
    sound.voice(speaking);
  }

  /** Shows the next beat, or gives the player their hands back. */
  function next(): void {
    speaking = line = null;
    cued = null;
    speech.textContent = heardAloud.textContent = '';
    tail.hidden = true;
    left = 0;
    waiting = false;
    since = up = clock;
    rest = '';
    vision = null;
    pan = null;
    arrive();
    const beat = queue.shift();
    if (!beat) {
      if (story.flags.done) return;
      heardLast = questionOf(telling, talked, story.talk, heardLast);
      telling = [];
      talked = story.talk;
      // There is nothing to be done with a verb in the middle of a conversation.
      if (story.talk) verb = held = null;
      if (held && !story.items.includes(held)) held = null;
      // What is kept while he is out at sea is where he set out from, which is where he is wanted back.
      if (story.place !== 'deck') store(story, [x, y], heardLast);
      tried();
      if (meant && !story.talk && visible(story).includes(meant)) {
        lit = { spot: meant, left: LIT };
        const { box } = whereIs(meant);
        // The sky is wherever he looks up.
        if (!overhead(meant)) glance = box[0] + box[2] / 2;
      }
      meant = null;
      refresh();
      return;
    }
    if ('line' in beat) {
      speaking = beat.who;
      line = beat.line;
      offers = beat.held;
      sitting = beat.line.startsWith('open.') && !['open.pockets', 'open.receipt', 'open.shoe', 'open.fog'].includes(beat.line);
      // Last night he was there himself, so his words are said and not thought.
      const then = (!!story.night || story.place === 'night') && beat.who === 'fernando';
      speech.dataset.who = then ? 'last' : beat.who;
      heard.add(beat.line);
      telling.push(beat);
      drawTail(tail, beat.who === 'fernando' && !then);
      utter(beat.of ? sentence(lines[beat.line], beat.of) : lines[beat.line], speakerOf(beat.who, story, lines, nameOf));
      waiting = true;
      if (HEADS[stageOf(story)][beat.who as Cast]) mate = mouthOf(beat.who, story, { x, y }, sitting, camera).x;
      place(beat.who);
      sound.voice(beat.who);
      sound.line(beat.line);
    } else {
      was = story.place;
      const { dance } = story;
      beat.change(story);
      if (dance && !story.dance) {
        put([DANCE[0] - 40, DANCE[1] - 4]);
        face = 1;
      }
      left = beat.cue ? cue(beat.cue) : 0;
      // A long scene is kept as far as it has been told.
      if (midway(story)) store(story, [x, y]);
      // The card between the two parts is up, and goes when it is told to.
      if (beat.cue === 'interval') return;
      if (left === 0 && playing) return next();
    }
    refresh();
  }

  function tell(beats: Beat[]): void {
    if (beats.length === 0) return refresh();
    // Whatever he was on his way to has been overtaken.
    going = look = null;
    company = new Set(beats.flatMap(b => ('line' in b ? [b.who] : [])));
    queue = beats;
    shown = 0;
    unlight();
    verb = null;
    held = null;
    himself = false;
    next();
  }

  function walkTo(to: Point, then: (() => void) | null, order?: Order): void {
    if (story.place === 'beach' && !story.flags.cowGone && to[0] > COW) to = [COW, to[1]];
    if (story.place === 'hill' && !story.flags.crossed && to[0] > BRIDGE_AT) to = [BRIDGE_AT, to[1]];
    going = { to, then, order };
    look = null;
    if (Math.abs(to[0] - x) > 2) face = to[0] > x ? 1 : -1;
  }

  /** Whether a verb that was pressed on somebody is still waiting for a thing to do it with. */
  const stood = (): string => JSON.stringify([story.place, story.items, story.flags, story.talk]);
  const still = (): Waits | null => stillWaits(waits, stood());

  /** Himself, pressed: with a thing, or with a verb and nothing else. */
  function press(): void {
    const [v, item] = [verb ?? 'look', held];
    glanced = null;
    waits = waitsFor(verb, held, 'self', stood());
    // His dinner is eaten where it was put down for him.
    if (served(story) && (item === 'plate' || (!item && (v === 'use' || v === 'give')))) {
      [verb, held] = ['use', 'plate'];
      return touch('dinner');
    }
    attempt(item ? handle(story, 'use', item) : self(story, v));
  }

  function touch(spot: Spot): void {
    const v = verb ?? plain(spot, story);
    const item = held ?? undefined;
    const nudge = !verb && !held && glanced ? leftIn(story, glanced, spot) : [];
    glanced = null;
    waits = waitsFor(verb, held, spot, stood());
    // But for his dinner, for which he goes back to his chair however it is asked for.
    if (v === 'give' && !item && spot !== 'dinner') return attempt(act(story, v, spot));
    const { box, stand } = whereIs(spot);
    if (overhead(spot)) {
      about = null;
      return attempt(act(story, v, spot, item));
    }
    // He is in his chair already, or he gets back into it from the end of the table.
    if (spot === 'dinner' && seated(story, { x, y })) return attempt(act(story, v, spot, item));
    const sits = spot === 'dinner' && (v === 'use' || v === 'give') && (!item || item === 'plate') ? sitDown : [];
    walkTo(stand, () => {
      about = spot;
      meant = null;
      const middle = box[0] + box[2] / 2;
      if (Math.abs(middle - x) > 6) face = middle > x ? 1 : -1;
      const next = { verb, held };
      attempt([...nudge, ...sits, ...act(story, v, spot, item)]);
      // And whatever has been pressed since is still pressed when he has done it, with what he was to do it with.
      ({ verb, held } = next);
      refresh();
    }, { verb: v, spot, item: item ?? null });
    // That verb has been given its work, so a press on it from here on is for the next thing and does not put it out.
    verb = held = null;
    refresh();
  }

  /** An item is taken in hand to be used on something: on another one, or, chosen twice, by itself. */
  function pocket(item: Item): void {
    const due = !verb && !held && still();
    waits = glanced = null;
    if (due) {
      verb = due.verb;
      held = item;
      return due.to === 'self' ? press() : touch(due.to);
    }
    const v = verb ?? 'look';
    if (v === 'use' && held === 'plate' && item === 'plate') return press();
    if (v === 'use' && held) return attempt(held === item ? handle(story, v, item) : combine(story, held, item));
    if (v === 'use' || v === 'give') {
      held = held === item ? null : item;
      refresh();
      return;
    }
    if (!verb) glanced = item;
    attempt(handle(story, v, item));
  }

  /** What the chapter came to, for whoever wants to know. */
  function tally(): void {
    const { flags, count, items } = story;
    const kept = [items.includes('boot'), flags.bill && flags.paid && flags.kissed, flags.fed, flags.agreed, flags.hat];
    const sides = ends(story);
    // The silliest of them first, since the first row is what is seen without looking for more.
    const listed: readonly (readonly [LineKey, string | number])[] = [
      ['ui.kept', `${kept.filter(Boolean).length}/${kept.length}`],
      ['ui.sides', `${sides.filter(Boolean).length}/${sides.length}`],
      ['ui.rude', `${story.verses.length}/${VERSES.length + BLUNT.length}`],
      ['ui.plates', (count.dishes ?? 0) + Number(!!flags.washed)],
      ['ui.war', count.war ?? 0],
      ['ui.sliced', count.sliced ?? 0],
      ['ui.flown', Math.max(count.flown ?? 0, (count.splash ?? 0) + Number(!!flags.hat))],
      ['ui.burnt', count.burn ?? 0],
      ['ui.moaned', count.moans ?? 0],
      ['ui.nights', `${NIGHTS.filter(n => story.asked.includes(`last.${n}`)).length}/${NIGHTS.length}`],
      ['ui.speech', `${SPEECH.filter(who => story.asked.includes(`${who}.speech`)).length}/${SPEECH.length}`],
      ['ui.wars', `${witnesses(story)}/${WITNESSES.length}`],
      ['ui.run', count.best ?? 0]
    ];
    // What there is most of to go back for is said first, over the riddles, and is not said again under them.
    const all = listed.filter(([key]) => !SUMS.includes(key));
    el('end-sums').replaceChildren(...listed.filter(([key]) => SUMS.includes(key)).map(([key, n]) => {
      const sum = document.createElement('span');
      const much = document.createElement('b');
      much.textContent = String(n);
      sum.append(`${lines[key]} `, much);
      return sum;
    }));
    // Whatever is so many out of so many, and is not all of them.
    const rest = riddles(story).length > 0 || listed.some(([, n]) => typeof n === 'string' && n.split('/')[0] !== n.split('/')[1]);
    el('end-rest').replaceChildren(...[lines[!rest ? 'ui.restAll' : sides.every(Boolean) ? 'ui.restEnds' : 'ui.rest'], ...(rest ? riddles(story) : []).map(key => lines[key])].map(text => {
      const line = document.createElement('span');
      line.textContent = text;
      return line;
    }));
    el('album').replaceChildren(...album(story.asked, n => lines[`last.${n}`]));
    el('tally').replaceChildren(
      ...all.map(([key, n]) => {
        const row = document.createElement('div');
        const [what, much] = [document.createElement('dt'), document.createElement('dd')];
        what.textContent = lines[key];
        much.textContent = String(n);
        row.append(what, much);
        return row;
      })
    );
  }

  /** The card between the two parts. What is left of the telling waits behind it, and is told again if it is lost. */
  function interval(): void {
    store(story, [x, y]);
    playing = false;
    root.classList.replace('is-playing', 'is-over');
    panel.inert = spotBox.inert = true;
    el('half-overlay').style.display = '';
    measure();
    el('on-btn').focus({ preventScroll: true });
    if (!isExpanded(canvas)) el('half-overlay').scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }

  function goOn(): void {
    el('half-overlay').style.display = 'none';
    panel.inert = spotBox.inert = false;
    playing = true;
    root.classList.remove('is-over');
    root.classList.add('is-playing');
    measure();
    verbButtons[0].focus({ preventScroll: true });
    next();
    inView();
  }

  /** The rest of the ending, for whoever has seen it. */
  function skip(): void {
    const left = queue;
    queue = [{ change: s => void run(s, left), cue: 'end' }];
    next();
  }

  function finish(): void {
    playing = false;
    root.classList.replace('is-playing', 'is-over');
    stuck.helped();
    panel.inert = spotBox.inert = true;
    // The story as it was before he was thrown is still there, to go back down to.
    const down = el('down-btn');
    const back = load();
    down.hidden = !back;
    if (back) {
      store(backAshore(back.story, story), back.at);
    }
    tally();
    el('end-overlay').style.display = '';
    measure();
    el('end-overlay').scrollTop = 0;
    (down.hidden ? el('again-btn') : down).focus({ preventScroll: true });
    further();
    // From the top of the picture, which is as large as leaves room for the card under it.
    if (!isExpanded(canvas)) window.scrollBy({ top: root.getBoundingClientRect().top - overhang(), behavior: 'instant' });
  }

  /** Whether there is more of the card under the way on, which is always in sight. */
  function further(): void {
    if (ending.style.display === 'none') return;
    const buttons = ending.querySelector('.card-buttons')!;
    ending.classList.toggle('has-more', buttons.previousElementSibling!.getBoundingClientRect().bottom > buttons.getBoundingClientRect().top + 4);
  }

  /** Puts him back where he was, or somewhere sensible in the place the story is in. */
  function settle(there: Point | null): void {
    const at: Record<Place, Point> = { beach: [645, 324], harbour: [780, 324], pub: [440, 326], square: [600, 324], shop: [300, 320], hill: [210, 322], still: [540, 322], house: [...CHAIR], deck: [262, 316], butcher: [300, 322], night: [566, 324], wreck: [218, 311] };
    put(there ?? (story.place === 'house' && SETTLED(story) ? FOLLOWS : at[story.place]));
    // Back in the middle of a bout, he faces whoever it is with.
    const foe = story.talk && HEADS[story.place][faceOf(story.talk) as Cast];
    face = foe && foe[0] < x ? -1 : 1;
    turn = 0;
    camera = cameraFor(story.place, x);
    mate = null;
    cut = true;
    frame(0);
  }

  /** What the picture is to be of just now, and how much of it the frame shows. */
  const shot = (): Shot => shotOf({ story, line, cue: cued?.name ?? null, vision: vision !== null, flying: aloft({ x, y }) || turn !== 0 || cued?.name === 'throw' || cued?.name === 'short', led: directed(story, { x, y }, line, clock - since, cued?.name) !== null });

  /** Where the picture is going: after him, or whoever is speaking if they are a long way off. */
  function wanted(): number {
    const there = stageOf(story);
    const narrow = room < W;
    // The bill goes farther than anybody reading it out.
    const roll = bill === null ? null : rollAt(line);
    if (roll !== null) return roll;
    const night = there === 'night' ? nightLook(story, line, clock - since, x) : null;
    if (night !== null) return night;
    // The beach being picked up, and the chair that goes with it.
    if (line === 'dig.wind') return 300;
    // Whoever shouts in the glass is in the glass.
    if (gapAt(line)) return x;
    // He goes over to the goat for that one.
    if (narrow && line === 'tro.sorry3') return 430;
    // Up the path after her, whatever is being said meanwhile.
    if (leaving !== null && leaving < HOMEWARDS) return PLACES.beach.path!.box[0];
    // The two of them, and whoever is out there with a lantern.
    if (dealing(story, line, cued?.name ?? null)) return 1044;
    // Two angels, a hook and him, in the one picture.
    if (there === 'still' && story.flags.angels && (story.talk === 'angels' || (busy() && company.has('remei')))) return 680;
    // Him in the box, under the picture of whoever is at the other end.
    if (narrow && onThePhone(story, line)) return x - 60;
    if (speaking && speaking !== 'paco' && speaking !== 'title') {
      // With room beside the tower for what it has to say.
      const at = mouthOf(speaking, story, { x, y }, sitting, camera).x + (narrow && speaking === 'tower' ? 60 : 0);
      if (narrow && speaking !== 'fernando') return between(at, x, room) ?? at;
      // In the house most of them are in the picture as it is.
      const home = there === 'house' ? cameraIn(story, { x, y }) : null;
      return (home === null ? Math.abs(at - x) > W * 0.42 : at < home + 30 || at > home + W - 30) ? at : x;
    }
    if (line === 'court.stands' || cued?.name === 'stand') return strollOf(cued?.age ?? 0);
    if (look !== null && !going) return look;
    if (glance !== null && !going) return glance;
    // Whoever he is talking to stays in it while he does.
    return (narrow && mate !== null && between(mate, x, room)) || x;
  }
  let holds = false;
  function acting(now: boolean): void {
    if (now === holds) return;
    holds = now;
    speech.classList.toggle('is-acting', now);
  }
  const headed = (want: number): number => directed(story, { x, y }, line, clock - since, cued?.name) ?? (want === x || story.away ? cameraIn(story, { x, y }) : cameraFor(stageOf(story), want));
  /** Where the left edge of the frame is going to be, once it has got there. */
  function framed(): number {
    if (room === W) return cameraIn(story, { x, y });
    const want = wanted();
    const to = headed(want);
    return to + cropFor(shot(), across, want, to);
  }

  function follow(dt: number): void {
    // Last night has a picture of its own, and this one stays where it was meanwhile.
    if (!story.night && cued?.name !== 'now') {
      const to = headed(wanted());
      if (pan !== null) {
        pan += dt;
        const k = Math.min(1, Math.max(0, pan - 0.5) / (PAN - 0.8));
        camera = (stageWidth(stageOf(story)) - W) * (1 - k * k * (3 - 2 * k)) + to * k * k * (3 - 2 * k);
      } else camera = calm.matches && !going && !sent ? to : camera + (to - camera) * (1 - Math.exp(-dt * 4.5));
      if (Math.abs(to - camera) < 0.2) camera = to;
    }
    frame(dt);
    if (speaking) place(speaking);
  }

  let laid = '';
  /** Puts the frame over the part of the picture that is wanted: on an upright phone it is taller than the picture is wide, and shows some of it. */
  function frame(dt: number): void {
    const now = shot();
    const goal = now === 'all' ? W : room;
    const flash = !!story.night !== dark;
    dark = !!story.night;
    const k = cut || flash || calm.matches || room === W ? 1 : 1 - Math.exp(-dt * 6);
    cut = false;
    across += (goal - across) * k;
    if (Math.abs(goal - across) < 0.5) across = goal;
    const to = Math.min(W - across, cropFor(now, across, wanted(), camera));
    crop += (to - crop) * (pan !== null ? 1 : k);
    crop = Math.min(W - across, Math.abs(to - crop) < 0.2 ? to : crop);
    const wide = WIDTH[story.place];
    // On whichever side there is more of the place, it says so, for as long as there is anything a thumb can do about it.
    const more = room < W && playing && now === null && !busy() && !story.talk && !story.away && !story.night;
    const css = `${[across, crop, camera, wide, room].map(n => n.toFixed(2)).join()},${more}`;
    if (css === laid) return;
    laid = css;
    // All of a picture in a frame that is taller than it leaves some of the frame over, and the sky goes on up into that.
    stage.classList.toggle('is-wide', across > room + 1);
    stage.toggleAttribute('data-west', more && camera + crop > 8);
    stage.toggleAttribute('data-east', more && camera + crop + across < wide - 8);
    const zoom = room === W ? '' : ` scale(${room / across})`;
    canvas.style.width = room === W ? '' : `${(W / room) * 100}%`;
    canvas.style.height = room === W ? '' : 'auto';
    above.style.width = canvas.style.width;
    above.style.transform = canvas.style.transform = room === W ? '' : `translateX(${((-crop * room) / (across * W)) * 100}%)${zoom}`;
    spotBox.style.width = `${(wide / room) * 100}%`;
    spotBox.style.transform = `translateX(${((-(camera + crop) * room) / (across * wide)) * 100}%)${zoom}`;
    spotBox.style.setProperty('--middle', `${((camera + crop + across / 2) / wide) * 100}%`);
  }
  /** Whether it is last night in the picture. */
  let dark = false;

  /** As soon as there is something to say, which there nearly always is by the time anybody has read the card. */
  function begins(from: () => Saved | null): void {
    if (fluent) return start(from());
    sound.ready();
    root.classList.add('is-coming');
    // By then he may have left the page and come back to another one like it, whose card is not this one's to put away.
    void learnt.then(() => root.isConnected && root.classList.contains('is-coming') && (root.classList.remove('is-coming'), start(from())));
  }

  function start(from: Saved | null): void {
    story = from?.story ?? createStory();
    queue = [];
    left = 0;
    waiting = false;
    door = false;
    sitting = !from;
    going = sent = pan = vision = bill = splash = leaving = glance = look = null;
    verb = held = pointed = other = about = lit = meant = null;
    himself = false;
    waits = glanced = null;
    shown = 0;
    // Whoever has been gone for a while is offered a hand before he has to look for one.
    stuck.begin(step(story).hint, from?.away ?? 0);
    before = null;
    heardLast = story.talk && from?.heard && from.heard in lines ? from.heard : null;
    talked = story.talk;
    telling = [];
    title.hidden = true;
    chatting = false;
    panel.inert = spotBox.inert = false;
    settle(from?.at ?? null);
    playing = true;
    root.classList.remove('is-over');
    root.classList.add('is-playing');
    el('start-overlay').style.display = 'none';
    el('end-overlay').style.display = 'none';
    el('half-overlay').style.display = 'none';
    measure();
    audio.start();
    sound.ready();
    verbButtons[0].focus({ preventScroll: true });
    if (!from) tell(begin());
    // He was put away on top of a church, with the way down still to be told.
    else if (story.flags.hat && !story.flags.down) tell(story.talk ? [] : comeDown(story));
    else if (midway(story)) tell(resumed(story));
    else if (landed(story).length) tell(landed(story));
    else tell(thread(story, from.away));
    inView();
  }

  /** How much of the window the site's own bar covers. On a phone it goes by with the page, and the game takes the window to itself. */
  function overhang(): number {
    const nav = document.querySelector('.nav');
    return nav && getComputedStyle(nav).position === 'sticky' ? nav.clientHeight + 8 : 0;
  }

  /** Picture and trousers in one look, if the window is tall enough for both. A card that is taller than they are has moved the page, and going back to the game puts it right. */
  function inView(): void {
    if (isExpanded(canvas)) return;
    const bar = overhang();
    const { top } = root.getBoundingClientRect();
    if (top >= bar && panel.getBoundingClientRect().bottom <= window.innerHeight) return;
    window.scrollBy({ top: top - bar, behavior: 'instant' });
  }

  /** What there is over a wide picture in a tall frame. */
  function sky(): void {
    if (!stage.classList.contains('is-wide')) return;
    const c = above.getContext('2d');
    if (c) renderer.loft(c);
  }

  /** Says that something has not come, and only while somebody is waiting for it. It goes by itself if the thing arrives. */
  function missed(): void {
    const waited = (wordless && !fluent && root.classList.contains('is-coming')) || (lost && awaits(story));
    const note = el('adrift');
    if (note.hidden === !waited) return;
    note.hidden = !waited;
    // It takes its room from the list beside it.
    lay();
  }

  const loop = createGameLoop(
    dt => {
      clock += dt;
      music.update();
      missed();
      if (!playing) return;
      hush = hushAt(line, queue.length ? hush : null);
      sound.update(stageOf(story), story.weather, hush, crowded(story));
      if (moodOf(story) !== mood) music.play((mood = moodOf(story)));
      music.pause(remembering(story) || sung(story));
      music.hush(hush !== null);
      if (vision) vision.age += dt;
      if (bill !== null) bill += dt;
      if (splash !== null) splash += dt;
      if (leaving !== null) leaving += dt;
      if (cued) cued.age += dt;
      // What they are looking at has not finished yet.
      acting(!!line && !calm.matches && clock - since < (PLAYS[line] ?? 0));
      if (idle <= IDLE && uncomplaining(story) && !busy() && (idle += dt) > IDLE) mark();
      if (shown > 0 && (shown -= dt) <= 0) mark();
      if (lit && (lit.left -= dt) <= 0) {
        unlight();
        mark();
      }
      if (!going && !sent) trots = null;
      if (sent) {
        const { from, to, over, high } = sent;
        sent.age += dt;
        const k = Math.min(1, sent.age / over);
        put([from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k - Math.sin(k * Math.PI) * high]);
        if (high) turn = k * Math.PI * 4 * face;
        else {
          const speed = Math.hypot(to[0] - from[0], to[1] - from[1]) / over;
          trots = trotAt(speed / WALK, story.place);
          const turned = speed * dt * ((Math.PI * 2) / cycleFor(trots));
          if (Math.floor(stride / Math.PI) !== Math.floor((stride + turned) / Math.PI)) sound.step(story.place, 0.7);
          stride += turned;
        }
        if (k === 1) arrive();
      }
      if (left > 0) {
        left -= dt;
        if (left <= 0) next();
      } else if (going) {
        const [dx, dy] = [going.to[0] - x, going.to[1] - y];
        const gap = Math.hypot(dx, dy);
        // A long way is taken at a trot: nobody plays these for the walking.
        const pace = 1 + Math.min(1.3, Math.max(0, gap - 160) / 260);
        const step = WALK * pace * dt;
        if (gap <= step) {
          put(going.to);
          const { then } = going;
          going = null;
          then?.();
        } else {
          put([x + (dx / gap) * step, y + (dy / gap) * step]);
          const before = Math.floor(stride / Math.PI);
          // His feet stay where he puts them, and a long way is a longer stride rather than quicker legs.
          trots ??= trotAt(pace, story.place);
          // All but on tiptoe, where they slide a little rather than scurry.
          stride += (step * Math.PI * 2) / (story.place === 'night' ? CYCLE * Math.sqrt(pace) : cycleFor(trots));
          if (Math.floor(stride / Math.PI) !== before) {
            sound.step(story.place);
            // A grade more or less only as a foot comes down, when the two are most alike.
            trots += Math.sign(trotAt(pace, story.place) - trots);
          }
        }
      }
      follow(dt);
    },
    () => {
      renderer.draw({
        story,
        paco: {
          x, y, turn, face, stride, walking: going !== null || (sent !== null && !sent.high), run: trots ?? 0, talking: speaking === 'paco', sitting,
          boot: story.items.includes('boot'), shod: !!story.flags.shod, casks: Number(story.items.includes('empty')) + Number(story.items.includes('full')) + Number(story.items.includes('table')), clock
        },
        speaking,
        line: line && { key: line, age: clock - since, held: offers },
        cued,
        clock,
        camera,
        vision,
        door,
        bill,
        splash,
        leaving,
        still: calm.matches
      });
      sky();
    }
  );

  root.addEventListener('pointerdown', () => void (keyed = false), true);
  // While something is being said, a tap anywhere goes on to the next of it.
  root.addEventListener(
    'click',
    e => {
      if (!playing || !busy() || (e.target as Element).closest('.game-header, #skip-btn, #adrift')) return;
      e.stopPropagation();
      e.preventDefault();
      const fine = (e.target as Element).closest('[data-verb="moan"]') ? untouched() : [];
      queue.unshift(...fine);
      onward();
    },
    true
  );
  listenUntilSwap(
    window,
    'keydown',
    e => {
      keyed = true;
      if (!playing || e.ctrlKey || e.metaKey || e.altKey || keptFromGame(e.target as Element, root)) return;
      if (busy()) {
        if (e.key !== ' ' && e.key !== 'Enter' && e.key !== '.') return;
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) onward();
        return;
      }
      if (e.key === 'Escape') {
        // Out of a conversation, or of whatever he was going to do.
        const bye = sayBox.querySelector<HTMLButtonElement>('[data-choice="bye"]');
        if (story.talk !== null) bye?.click();
        else if (verb || held) pickVerb(null);
        else if (going?.order) {
          going = null;
          sayWhat();
        }
        return;
      }
      const at = Number(e.key) - 1;
      if (story.talk === null && verbButtons[at]) pickVerb(verbButtons[at].dataset.verb as Verb);
      else if (story.talk !== null) sayBox.querySelectorAll('button')[at]?.click();
    },
    true
  );

  verbBox.addEventListener('click', e => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (b) pickVerb(b.dataset.verb as Verb);
  });
  pocketBox.addEventListener('click', e => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (b) pocket(b.dataset.item as Item);
  });
  hintButton.addEventListener('click', () => {
    if (playing) ask();
  });
  skipButton.addEventListener('click', () => {
    if (playing && skippable()) skip();
  });
  hereButton.addEventListener('click', () => {
    if (!playing || story.talk) return;
    shown = shown > 0 ? 0 : SHOWN;
    unlight();
    mark();
  });
  sayBox.addEventListener('click', e => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.dataset.older === '') {
      const from = sayBox.children.length - 2;
      older = true;
      answers();
      lay();
      const next = sayBox.children[from] as HTMLElement;
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (story.talk === 'troll') spent.add(b.dataset.choice!);
    tell(choose(story, b.dataset.choice!));
  });
  /** What a thumb was after, when it lands beside something. */
  function nearly(e: MouseEvent, sky: boolean): Spot | null {
    let best: Spot | null = null;
    let least = NEAR_MISS;
    for (const b of spotBox.querySelectorAll<HTMLButtonElement>('[data-spot]')) {
      const r = b.getBoundingClientRect();
      if (b.dataset.spot === 'sky' || (sky && Math.min(r.width, r.height) > SMALL)) continue;
      const miss = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
      if (miss < least) {
        least = miss;
        best = b.dataset.spot as Spot;
      }
    }
    return best;
  }
  const spotOf = (e: Event) => (e.target as Element).closest<HTMLButtonElement>('button')?.dataset.spot as Spot | undefined;
  /** Whether a press is on himself, with something in his hand or only with a verb. */
  function atHim(e: MouseEvent): boolean {
    if ((!held && !verb) || busy() || story.talk !== null) return false;
    const spot = spotOf(e);
    // With nothing in it, whoever he stands in front of and the way out of there come before he does, and so does what is on his plate.
    if (!held && spot && !overhead(spot) && (plain(spot, story) !== 'look' || spot === 'dinner')) return false;
    const at = renderer.toLogical(e);
    const beside = spot && !overhead(spot) ? null : nearly(e, spot !== undefined);
    const his = onHimself({ x: at.x + camera, y: at.y }, body(), spot ? { spot, box: whereIs(spot).box } : null, about, beside && whereIs(beside).box);
    return his && !(held && spot && past(story, held, spot));
  }
  spotBox.addEventListener('click', e => {
    const spot = spotOf(e);
    if (story.talk) {
      // Not with the press that was meant for the last of what was being said.
      if (parting(story) && clock - up > SETTLES) tell(choose(story, 'bye'));
      return;
    }
    glance = null;
    // A press from the keyboard is for the button it was made on, wherever he happens to be standing.
    if ((e.target as Element).closest('button') === own || (e.detail && atHim(e))) return press();
    const near = spot && !overhead(spot) ? spot : (nearly(e, spot !== undefined) ?? spot);
    if (near) return touch(near);
    const at = renderer.toLogical(e);
    const [back, front] = FLOOR[story.place];
    waits = glanced = null;
    walkTo([Math.min(WIDTH[story.place] - 30, Math.max(30, at.x + camera)), Math.min(front, Math.max(back, at.y))], null);
  });
  // Where only a part of it is on show, a thumb slides it along.
  let from: { id: number; at: number; mid: number } | null = null;
  let slid = false;
  stage.addEventListener('pointerdown', e => {
    slid = false;
    from = room < W && playing && !busy() && story.talk === null && !going ? { id: e.pointerId, at: e.clientX, mid: camera + crop + across / 2 } : null;
  });
  stage.addEventListener('pointermove', e => {
    if (!from || e.pointerId !== from.id || (!slid && Math.abs(e.clientX - from.at) < SLIDES)) return;
    slid = true;
    const to = from.mid - ((e.clientX - from.at) * across) / stage.clientWidth;
    look = Math.min(WIDTH[story.place] - across / 2, Math.max(across / 2, to));
  });
  for (const type of ['pointerup', 'pointercancel'] as const) stage.addEventListener(type, () => (from = null));
  // What it ends on has not been pressed.
  stage.addEventListener('click', e => {
    if (slid) e.stopPropagation();
    slid = false;
  }, true);
  const point = (e: Event) => {
    pointed = spotOf(e) ?? null;
    if (e.type === 'focusin') himself = (e.target as Element) === own && own.matches(':focus-visible');
    if (e.type === 'focusin' && pointed && !overhead(pointed) && (e.target as Element).matches(':focus-visible')) {
      const { box } = whereIs(pointed);
      glance = box[0] + box[2] / 2;
    }
    sayWhat();
  };
  for (const type of ['pointerover', 'focusin']) spotBox.addEventListener(type, point);
  spotBox.addEventListener('pointermove', e => {
    const on = e.pointerType !== 'touch' && atHim(e);
    if (on === himself) return;
    himself = on;
    sayWhat();
  });
  for (const type of ['pointerleave', 'focusout']) {
    spotBox.addEventListener(type, () => {
      pointed = glance = null;
      himself = false;
      sayWhat();
    });
  }
  for (const type of ['pointerover', 'focusin', 'pointerleave', 'focusout']) {
    pocketBox.addEventListener(type, e => {
      // A finger has nothing to hover with, and the one that closed the card is no question about what was under it.
      if (type === 'pointerover' && (e as PointerEvent).pointerType === 'touch') return;
      const on = type === 'pointerover' || type === 'focusin';
      other = on ? (((e.target as Element).closest<HTMLButtonElement>('button')?.dataset.item as Item) ?? null) : null;
      sayWhat();
    });
  }
  for (const list of [pocketBox, sayBox]) list.addEventListener('scroll', more, { passive: true });
  ending.addEventListener('scroll', further, { passive: true });
  listenUntilSwap(window, 'scroll', further, { passive: true });
  // The arrow, and the room beside it.
  panel.addEventListener('click', e => {
    const list = sayBox.hidden ? pocketBox : sayBox;
    if (e.target !== panel || !panel.classList.contains('is-long')) return;
    list.scrollTo({ top: panel.classList.contains('has-more') ? list.scrollTop + list.clientHeight : 0, behavior: calm.matches ? 'instant' : 'smooth' });
  });
  listenUntilSwap(window, 'resize', () => {
    measure();
    lay();
    further();
    if (playing) sayWhat();
    if (!speaking) return;
    snug();
    place(speaking);
  });

  for (const c of root.querySelectorAll<HTMLCanvasElement>('canvas[data-icon]')) drawIcon(c, c.dataset.icon as Icon);

  /** The title card by what is saved now: another tab may have got further, or begun again, since this one was opened. */
  function titled(): void {
    const saved = load();
    paintTitle(title, lines['ui.title'], !!saved);
    el('resume-btn').hidden = !saved;
    el('start-btn').textContent = lines[saved ? 'ui.again' : 'ui.start'];
    // He knows how it begins, and may well not remember where he had got to.
    el('start-lead').textContent = lines[saved ? whereabouts(saved.story) : 'ui.intro'];
    story = saved?.story ?? createStory();
    sitting = !saved;
    settle(saved?.at ?? null);
  }
  panel.inert = spotBox.inert = true;
  measure();
  titled();
  listenUntilSwap(window, 'storage', () => {
    if (!playing && !root.classList.contains('is-over')) titled();
  });
  // Read when it is pressed and not when the page was opened, or an old tab would put him back and save that over the newer.
  el('resume-btn').addEventListener('click', () => begins(load));
  // A save that has turned up since has to be seen before this press is judged, so that it still takes two.
  el('start-btn').addEventListener('click', titled);
  // Only ever by hand. The story is saved as it goes, so there is nothing to put by first.
  el('reload-btn').addEventListener('click', () => location.reload());
  // Everything there is to lose is lost with one press, so it takes two, and looking away is a no. It is asked
  // over the buttons, which stay where they are, and whoever has pressed it twice in a hurry has pressed it once.
  const twice = (button: HTMLElement, question: HTMLElement, then: () => void): void => {
    const asks = lines['ui.again'];
    let sure = false;
    let since = 0;
    const again = (on: boolean) => {
      sure = on;
      since = performance.now();
      question.textContent = on ? lines['ui.sure'] : '';
    };
    button.addEventListener('click', () => {
      if (!load() || button.textContent !== asks) return then();
      if (!sure) return again(true);
      if (performance.now() - since < HASTY) return;
      again(false);
      then();
    });
    button.addEventListener('blur', () => sure && again(false));
  };
  twice(el('start-btn'), el('start-sure'), () => begins(() => null));
  twice(el('again-btn'), el('end-sure'), () => start(null));
  el('on-btn').addEventListener('click', goOn);
  el('down-btn').addEventListener('click', () => start(load()));
  /** All of it goes quiet, and once it is, whatever has to be done to it can be done without a click. */
  let resting: ReturnType<typeof setTimeout> | undefined;
  let gone = false;
  const quieten = (on: boolean, then?: () => void): void => {
    // The page has been left, and what brings its sound down for good is not to be called off by an answer that comes late.
    if (gone) return;
    clearTimeout(resting);
    sound.rest(on);
    music.rest(on);
    if (then) resting = setTimeout(then, 90);
  };
  listenUntilSwap(document, 'visibilitychange' as keyof WindowEventMap, () => {
    // All of it stops where it is, and goes on from there.
    const ctx = playing || mood ? (audio.effectsBus()?.ctx as AudioContext | undefined) : undefined;
    if (!ctx) return;
    if (document.hidden) quieten(true, () => void ctx.suspend());
    // A phone may refuse in the middle of a call. Left down, the sound would stay down after it.
    else void ctx.resume().catch(() => {}).then(() => document.hidden || quieten(false));
  });
  document.addEventListener('astro:before-swap', () => {
    quieten(true, audio.dispose);
    gone = true;
  }, { once: true });
  loop.start();
  void fetchPast();
}
