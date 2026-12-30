/** The page's side of the adventure: buttons, walking, and saying the beats one at a time. */
import { createGameAudio, createGameLoop, listenUntilSwap, mountCabinet, wireSoundToggles } from '../engine';
import { isExpanded } from '../engine/fullscreen';
import { hint, nudged, step } from './hints';
import { DANCE, HOLDING } from './dance';
import { drawIcon, drawTail, iconOf, type Icon } from './icons';
import type { LineKey, Lines } from './lines/en';
import { DRIPPING, ENTRANCE, ENTRY, FLOOR, H, HEADS, ASIDE, BURN, OVER, STONES, HURLED, INDOORS, BRIDGE_AT, CHAIR, bathing, PLACES, SPLASH, spotIn, SPOTS, STEEPLE, W, WIDTH, type Cast, type Place, type Spot, type SpotPlace } from './places';
import { PIXEL } from './pixels';
import { rollAt } from './pub';
import { album } from './album';
import { dodge, FACELESS, faceAt, keepOff, ROOM, type Box } from './clear';
import { aloft, cameraFor, cameraIn, createRenderer, dealing, mouthOf, stageOf, strollOf, type Mouth, type Vision } from './render';
import { stageWidth } from './scene';
import { DOWNPOUR } from './square';
import { signsIn } from './signs';
import { createSound } from './sound';
import { createSoundtrack, hushAt, moodOf, remembering, sung, type Hush, type Mood } from './soundtrack';
import { challenge, faceOf, SPEECH, TO_LOSE, TO_WIN } from './talk';
import { BLUNT, NIGHTS, VERSES, act, begin, choices, choose, combine, createStory, handle, plain, restore, run, visible, type Beat, type Cue, type Flag, type Item, type Speaker, type Story, type Verb } from './story';
import { paintTitle } from './title';
import { boutOf, hears } from './bridge';
import { WARS } from './rooms';
import { SINK_LOSE, SINK_WIN, comeDown } from './uphill';
import { sentence } from './words';

const SAVE = 'arcade-save-casks';
const WALK = 190;
/** Seconds the story waits after a change, for it to be seen. */
const PAUSE: Partial<Record<Cue, number>> = {
  weather: 0.7, place: 0.35, steak: 3, pancetta: 3, cauliflower: 3, catch: 1.4, hat: 1, stand: 2.2, night: 1.2, now: 0.7, moon: 1.2, door: 0.8, moo: 0.5, leaves: 2.6, take: 0.15, ring: 1, plates: 1.1, bill: 2.3, gasp: 0.8, bray: 1.1,
  dunk: 1.7, bleat: 0.5, hook: 1.8, wake: 2.4, choir: 1.4, eat: 1.2, wash: 3.4, sail: 3, bell: 0.9, hush: 1.4, climb: 1.5, cross: 3, swig: 2.1, pack: 1.7, shows: 1.1,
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
/** How near the cow lets him come. */
const COW = 1006;
/** Under this many pixels on the screen a thing is small, and a thumb is allowed to miss it. */
const SMALL = 40;
/** How many things are tried for nothing new before the hint button makes itself noticed: more while he is still looking about him. */
const STUCK = 12;
const STUCK_AT_FIRST = 20;

/** Lines of words to a balloon. What takes more is said in two. */
const ROWS = 4;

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
}

/** The story as it was left, and where in the place he was standing. */
function load(): Saved | null {
  try {
    const text = localStorage.getItem(SAVE);
    const story = restore(text);
    if (!story) return null;
    // The way down off the church is still to be told, from the top of it.
    if (story.flags.hat && !story.flags.down) return { story, at: STEEPLE, heard: null };
    const { at, heard } = JSON.parse(text!) as { at?: unknown; heard?: unknown };
    const [x, y] = Array.isArray(at) ? at.map(Number) : [NaN, NaN];
    const [back, front] = FLOOR[story.place];
    return { story, at: x > 0 && x < WIDTH[story.place] && y >= back && y <= front ? [x, y] : null, heard: typeof heard === 'string' ? (heard as LineKey) : null };
  } catch {
    return null;
  }
}

function store(s: Story | null, at?: Point | null, heard?: LineKey | null): void {
  try {
    if (s) localStorage.setItem(SAVE, JSON.stringify({ ...s, at, heard }));
    else localStorage.removeItem(SAVE);
  } catch {
    // Nowhere to keep it: the story is played in one go.
  }
}

export function initCasksGame(): void {
  const cabinet = mountCabinet('casks-root');
  if (!cabinet) return;
  const { root, canvas, ctx, el } = cabinet;
  const lines = JSON.parse(el('casks-lines').textContent || '{}') as Lines;
  const stage = el('stage');
  const spotBox = el('spots');
  const speech = el('speech');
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
  const panel = root.querySelector<HTMLElement>('.panel')!;
  const verbButtons = [...verbBox.querySelectorAll<HTMLButtonElement>('button')];

  const audio = createGameAudio({ tracks: [] });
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
  /** The last thing anybody else said in this conversation. */
  let heardLast: LineKey | null = null;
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
  let going: { to: Point; then: (() => void) | null } | null = null;
  /** A walk or a flight that belongs to the story: he goes whether he likes it or not. */
  let sent: { from: Point; to: Point; age: number; over: number; high: number; land: Point } | null = null;
  let camera = 0;
  /** A new place, shown from its far end. */
  let pan: number | null = null;
  /** Something the keyboard has found that is out of the picture. */
  let glance: number | null = null;
  let was: Place = 'beach';
  /** What he has walked up to, so that his words can keep off it. */
  let about: Spot | null = null;
  let verb: Verb | null = null;
  let held: Item | null = null;
  let pointed: Spot | null = null;
  let other: Item | null = null;
  /** Seconds left of everything here wearing its name, or of one thing being pointed out. */
  let shown = 0;
  let lit: { spot: Spot; left: number } | null = null;
  /** What Fernando has just said straight, to be pointed out once it has been read. */
  let meant: Spot | null = null;
  /** Things tried since the story last got on, and what it was waiting for. */
  let tries = 0;
  let stuckOn = '';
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
    lines[(story.place === 'night' ? (spot === 'sky' ? 'spot.moon' : spot === 'prints' && !story.flags.waltzed ? 'spot.smooth' : `spot.${spot}`) : spot === 'sky' ? (story.place === 'house' ? 'spot.night' : `spot.${story.weather}`) : spot === 'angels' && story.flags.angels ? 'spot.angelsUp' : `spot.${spot}`) as LineKey];

  /** On the beach last night he had another way of going about it, and there it is a word of its own. */
  const verbName = (v: Verb): string => (story.place === 'night' && v === 'moan' ? lines['verb.praise'] : lines[`verb.${v}`]);

  const whereIs = (spot: Spot): SpotPlace => spotIn(story, spot);

  /** The weather, outdoors: it is everywhere, so there is nowhere to walk to for it. */
  const overhead = (spot: Spot): boolean => spot === 'sky' && (story.place === 'night' || !INDOORS.includes(story.place));

  function sayWhat(): void {
    const v = verb ?? (pointed ? plain(pointed, story) : other ? 'look' : null);
    const talking = story.talk !== null && !busy();
    root.classList.toggle('is-asked', talking);
    told.style.removeProperty('--fit');
    tellScore(talking);
    if (talking) return repeat();
    if (waiting) {
      told.textContent = lines['ui.next'];
      return;
    }
    if (busy() || !v) {
      told.textContent = '\u00a0';
      return;
    }
    const thing = pointed ? nameOf(pointed) : other && other !== held ? lines[`item.${other}`] : '';
    const item = held ? lines[`item.${held}`] : '';
    const form = v === 'give' ? 'to' : 'with';
    const template = held ? lines[`ui.${form}${thing ? 'Both' : 'Item'}` as LineKey] : '{verb} {thing}';
    const said = sentence(template, { verb: verbName(v), item, thing });
    told.textContent = story.place === 'night' ? `${lines['ui.fernando']}: ${said}` : said;
  }

  /** Keeps what he has to answer in sight while he thinks: the whole of it in a bout, and otherwise as much of the end of it as there is room for. */
  function repeat(): void {
    const { excuse } = story.duel;
    const key = challenge(story) ?? heardLast;
    // What they do while they say it has been seen.
    const said = key ? lines[key].replace(/^\([^)]*\)\s*(?=\S)/, '') : '';
    const parts = said.match(/.+?(?:[.!?…]+[)»”"’]*(?=\s|$)|$)\s*/g) ?? [said];
    const spills = () => told.scrollHeight > told.clientHeight + 1;
    for (let from = 0; from < parts.length; from++) {
      const cut = parts.slice(from).join('').trim();
      // Without the end of a quotation that has lost its beginning.
      const text = from && !/[“«]/.test(cut) ? cut.replace(/[”»]/g, '') : cut;
      told.style.removeProperty('--fit');
      // In one piece, since the line itself is laid out as a grid.
      const all = document.createElement('span');
      all.append(/^\(.*\)$/.test(text) || !text ? text || '\u00a0' : quoted(text, story.talk === 'troll' && excuse !== 'final' && hears(story)));
      told.replaceChildren(all);
      for (let k = 0.92; k > (excuse ? 0.6 : 0.72) && spills(); k -= 0.08) told.style.setProperty('--fit', String(k));
      if (excuse || !spills()) return;
    }
  }

  const quoted = (text: string, rhymes: boolean): Node =>
    rhymed(document.documentElement.lang.startsWith('en') ? `“${text.replace(/“/g, '‘').replace(/”/g, '’')}”` : `«${text.replace(/«/g, '“').replace(/»/g, '”')}»`, rhymes);

  /** A verse with the word it rhymes on picked out, since that is what is looked for. */
  function rhymed(text: string, rhymes = true): Node {
    const all = document.createDocumentFragment();
    const [, before, word, after] = (rhymes && text.match(/^(.*?)([\p{L}\p{M}'’·-]+)([^\p{L}]*)$/u)) || [];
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
  function tellScore(on: boolean): void {
    const most = { dolors: [TO_WIN, TO_LOSE], troll: boutOf(story), washing: [SINK_WIN, SINK_LOSE] }[story.talk as string];
    score.hidden = !on || !most;
    if (score.hidden || !most) return;
    const { right, wrong } = story.duel;
    const [win, lose] = most;
    const pips = (n: number, of: number) => {
      const row = document.createElement('span');
      row.append(...Array.from({ length: of }, (_, i) => {
        const pip = document.createElement('i');
        pip.classList.toggle('is-on', i < n);
        return pip;
      }));
      return row;
    };
    score.classList.toggle('is-many', win > 8);
    score.replaceChildren(pips(right, win), pips(wrong, lose));
    score.setAttribute('aria-label', sentence(lines['ui.score'], { right: String(right), win: String(win), wrong: String(wrong), lose: String(lose) }));
  }

  function pickVerb(next: Verb | null): void {
    verb = verb === next ? null : next;
    held = null;
    refresh();
  }

  /** Brings the buttons in line with the story. Only what changed is touched, so the keyboard keeps its place. */
  function refresh(): void {
    const there = visible(story);
    const { spot: onSpot, item: onItem } = (document.activeElement as HTMLElement | null)?.dataset ?? {};
    if (onSpot || onItem) last = onSpot ? `[data-spot="${onSpot}"]` : `[data-item="${onItem}"]`;
    spotBox.style.width = `${(WIDTH[story.place] / W) * 100}%`;
    spotBox.hidden = story.away || !!story.night;
    const old = new Map([...spotBox.querySelectorAll<HTMLButtonElement>('button')].map(b => [b.dataset.spot as Spot, b]));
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
          name.textContent = lines[`item.${item}`];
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
    hereButton.setAttribute('aria-disabled', String(story.talk !== null));
    mark();
    lay();
    sayWhat();
  }

  /** What he may say. In verse there can be a great deal of it, so what he has not used yet comes first and what closes it stays at the foot of it. */
  function answers(): void {
    const verse = story.talk === 'troll';
    const isVerse = (id: string) => (VERSES as readonly string[]).includes(id);
    const closing = (id: string) => id === 'wait' || id === 'enough';
    const all = choices(story);
    const used = (id: string) => verse && isVerse(id) && spent.has(id);
    const list = [...all.filter(c => !used(c.id)), ...all.filter(c => used(c.id))].sort((a, b) => Number(closing(a.id)) - Number(closing(b.id)));
    sayBox.replaceChildren(
      ...list.map(c => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.choice = c.id;
        b.append(rhymed(lines[c.line], verse && isVerse(c.id) && hears(story)));
        // What rhymes with nothing is mostly short, and two go in the room of one.
        b.classList.toggle('is-short', verse && lines[c.line].length < 34);
        return b;
      })
    );
    // The one thing he has never been able to say has its place at the foot of the list, whatever is above it.
    sayBox.classList.toggle('is-last', verse && closing(list.at(-1)!.id));
  }

  /** Makes room for the whole of the list on show, or else for as many whole rows of it as there are, with an arrow beside them. */
  function lay(): void {
    const list = sayBox.hidden ? pocketBox : sayBox;
    const at = list.scrollTop;
    const fits = () => list.scrollHeight <= list.clientHeight + 1;
    panel.classList.remove('is-tight', 'is-long');
    list.style.maxHeight = '';
    list.style.removeProperty('--row');
    if (!fits()) panel.classList.add('is-tight');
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

  /** Whether the list on show goes on below what can be seen of it. */
  function more(): void {
    const list = sayBox.hidden ? pocketBox : sayBox;
    panel.classList.toggle('has-more', list.scrollHeight - list.scrollTop - list.clientHeight > 6);
  }

  /** Shows what is marked in the picture, and whether help is being offered. */
  function mark(): void {
    spotBox.classList.toggle('is-shown', shown > 0);
    hereButton.setAttribute('aria-pressed', String(shown > 0));
    for (const b of spotBox.querySelectorAll<HTMLButtonElement>('button')) b.classList.toggle('is-lit', b.dataset.spot === lit?.spot);
    hintButton.classList.toggle('is-calling', tries >= (story.flags.quest ? STUCK : STUCK_AT_FIRST) && !busy());
  }

  /** Nothing is pointed out any more, and the picture goes back to him. */
  function unlight(): void {
    if (lit) glance = null;
    lit = null;
  }

  /** Counts what is tried for nothing, starting again whenever the story gets on. */
  function tried(): void {
    const now = step(story).hint;
    if (now !== stuckOn) tries = 0;
    else if (before !== null && !fresh && before === stand()) tries++;
    stuckOn = now;
    before = null;
  }

  /** All there is to change by trying things, but for how often they were tried. */
  const stand = (): string => JSON.stringify([story.place, story.weather, story.items, story.flags, story.asked, story.answers]);

  /** Something the player has tried, which only counts as being stuck if nothing new comes of it. */
  function attempt(beats: Beat[]): void {
    before = stand();
    fresh = beats.some(b => 'line' in b && !b.line.startsWith('no.') && !heard.has(b.line));
    tell(beats);
  }

  function ask(): void {
    const { move } = step(story);
    meant = nudged(story) && 'spot' in move ? move.spot : null;
    tries = 0;
    tell(hint(story));
  }

  /** The faces of everybody else he is having words with, which are half of what there is to look at. */
  function faces(who: Speaker): Box[] {
    if (story.night || story.dance) return [];
    return [...new Set([...company, ...(story.talk ? [faceOf(story.talk)] : [])])].flatMap(other => {
      if (other === who || other === 'paco' || FACELESS.includes(other)) return [];
      const at = mouthOf(other, story, { x, y }, sitting, camera);
      return at.below || at.beside || !HEADS[stageOf(story)][other as Cast] ? [] : [faceAt(other, at.x, at.y)];
    });
  }

  /** Where somebody's words go. Beside a taller face they keep to the side that is away from it. */
  function mouth(who: Speaker): Mouth {
    const his = who === 'paco' || who === 'fernando';
    const at = mouthOf(who, story, { x, y }, sitting, camera, line, clock - since);
    if (at.beside || at.below || at.from !== undefined || at.to !== undefined || !his) return at;
    const left = cameraIn(story, { x, y });
    let [from, to] = [left, left + W];
    for (const [fx, fy, fw] of faces(who)) {
      if (fy > at.y - 16) continue;
      if (fx + fw / 2 > at.x && fx - left > ROOM) to = Math.min(to, fx);
      if (fx + fw / 2 < at.x && left + W - fx - fw > ROOM) from = Math.max(from, fx + fw);
    }
    return to - from > ROOM ? { ...at, ...(from > left && { from }), ...(to < left + W && { to }) } : at;
  }

  /** Draws the box in to its longest line, since a line that breaks early leaves the rest of it empty. */
  function snug(): void {
    speech.style.width = speech.style.maxWidth = '';
    if (speaking) {
      // Beside somebody there is only so much room, reckoned from where the picture is going to stop.
      const at = mouth(speaking);
      const left = cameraIn(story, { x, y });
      if (at.from !== undefined || at.to !== undefined) {
        const room = Math.min(W, (at.to ?? left + W) - left) - Math.max(0, (at.from ?? left) - left) - 20;
        if (room < (speech.offsetWidth / (stage.clientWidth || 1)) * W) speech.style.maxWidth = `${(Math.max(120, room) / W) * 100}%`;
      }
    }
    const range = document.createRange();
    range.selectNodeContents(speech);
    const rows = [...range.getClientRects()];
    if (rows.length < 2) return;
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
  function utter(text: string): void {
    const { paddingTop, paddingBottom, lineHeight } = getComputedStyle(speech);
    const fits = () => Math.round((speech.offsetHeight - parseFloat(paddingTop) - parseFloat(paddingBottom)) / parseFloat(lineHeight)) <= (story.place === 'square' && aloft({ x, y }) ? ROWS - 1 : ROWS);
    let parts = text.match(/.+?(?:[.!?…][»”")’]*(?=\s|$)|$)\s*/g) ?? [text];
    const show = (n: number) => {
      speech.textContent = parts.slice(0, n).join('').trim();
      snug();
      return fits();
    };
    let n = parts.length;
    while (!show(n) && n > 1) n--;
    if (n === 1 && !fits()) {
      // One long sentence, which has to draw breath somewhere.
      parts = text.match(/.+?(?:[,;:.!?…][»”")’]*(?=\s|$)|$)\s*/g) ?? [text];
      n = parts.length;
      while (!show(n) && n > 1) n--;
    }
    rest = parts.slice(n).join('');
    up = clock;
  }

  function place(who: Speaker): void {
    const dot = Math.max(4 / 3, Math.floor((stage.clientWidth / W) * PIXEL * 2) / 2);
    stage.style.setProperty('--dot', `${dot}px`);
    const at = mouth(who);
    const half = Math.min(50, (speech.offsetWidth / 2 / (stage.clientWidth || 1)) * 100 + 1);
    const tall = ((speech.offsetHeight + 7 * dot) / (stage.clientHeight || 1)) * 100;
    // What it may not cover comes before what it is over, and the edge of the picture before both.
    const edge = (to: number) => ((to - camera) / W) * 100;
    const over = Math.min(edge(at.to ?? Infinity) - half, Math.max(edge(at.from ?? -Infinity) + half, edge(at.x)));
    let middle = Math.min(100 - half, Math.max(half, over));
    let foot = at.beside ? at.y + ((tall / 100) * H) / 2 : at.below ? at.y + (tall / 100) * H : at.y;
    if ((who === 'paco' || who === 'fernando') && !at.beside && !at.below && !story.night && about && visible(story).includes(about)) {
      const [bx, by, bw, bh] = whereIs(about).box;
      const across = Math.abs(((bx + bw / 2 - camera) / W) * 100 - middle) < half + (bw / 2 / W) * 100;
      if (across && by < foot && by + bh > foot - (tall / 100) * H && foot - by < 110 && (by / H) * 100 > tall) foot = by;
    }
    let top = Math.max(tall, (foot / H) * 100);
    // Nor over whatever is happening somewhere else in the picture.
    const [broad, deep] = [(half / 50) * W, (tall / 100) * H];
    const off = [...keepOff(story, line, who === 'paco' || who === 'fernando', { x, y })];
    // Nor over his face, wherever it is that he stands.
    const standing = !story.night && !story.away && !story.dance && !at.below && y > FLOOR[story.place][0] - 20;
    if (standing) off.push([x - 22, y - (bathing(story, { x, y }) ? 44 : sitting ? 66 : 90), 44, 40]);
    // The ham that is being spoken to.
    if (story.flags.hiding && who !== 'paco') off.push([mouthOf('paco', story, { x, y }, sitting, camera).x - 22, 146, 44, 50]);
    off.push(...faces(who));
    const [cx, cy] = dodge([camera + (middle / 100) * W - broad / 2, (top / 100) * H - deep, broad, deep], off, [camera, 0, W, H]);
    middle = ((cx + broad / 2 - camera) / W) * 100;
    top = ((cy + deep) / H) * 100;
    speech.style.left = `${middle}%`;
    speech.style.top = `${top}%`;
    // Whoever is there has them coming out of his mouth: the tail is on the side that is towards him.
    tail.hidden = who === 'title' || (!!at.below && who !== 'mum')
      || !(who === 'mum' || who === 'gull' || at.beside || story.night || (who === 'paco' || who === 'fernando' ? y > FLOOR[story.place][0] - 20 : HEADS[stageOf(story)][who as Cast]));
    if (tail.hidden) return;
    const [wide, high] = [stage.clientWidth || 1, stage.clientHeight || 1];
    const [mx, my] = [((at.x - camera) / W) * wide, (at.y / H) * high];
    // The box itself, without the room that is kept for the tail.
    const [mid, low, away] = [(middle / 100) * wide, (top / 100) * high - 5 * dot, speech.offsetWidth / 2];
    const beyond = { down: my - low - 4 * dot, top: at.below ? Infinity : low - speech.offsetHeight - my, right: mx - mid - away, left: mid - away - mx };
    let side: keyof typeof beyond = 'down';
    for (const k of ['top', 'right', 'left'] as const) if (beyond[k] > Math.max(0, beyond[side])) side = k;
    tail.dataset.side = side;
    const lean = Math.min(mid + away - 9 * dot, Math.max(mid - away + 9 * dot, mx));
    const level = Math.min(low - 7 * dot, Math.max(low - speech.offsetHeight + 7 * dot, my));
    const [tx, ty] = side === 'down' ? [lean, (top / 100) * high] : side === 'top' ? [lean, low - speech.offsetHeight - 4.5 * dot] : [mid + (side === 'right' ? 1 : -1) * (away + 4.5 * dot), level];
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
    turn = 0;
    sent = null;
  }

  function cue(name: Cue): number {
    cued = { name, age: 0 };
    sound.cue(name, story.weather);
    if (name === 'place' && [story.place, was].some(p => p === 'shop' || p === 'butcher')) sound.tinkle();
    switch (name) {
      case 'sail':
      case 'place': {
        about = null;
        const seen = SEEN[story.place];
        const first = !!seen && !story.flags[seen];
        put(ENTRY[story.place][was] ?? [W / 2, FLOOR[story.place][0] + 10]);
        face = x < WIDTH[story.place] / 2 ? 1 : -1;
        door = false;
        bill = splash = null;
        camera = cameraFor(story.place, x);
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
      case 'dunk':
        // It lands him in the water, which is a splash, and leaves him there for as long as he has something to say about it.
        send(BURN, 0.9, 60, [...BURN]);
        break;
      case 'sit':
        send(CHAIR, 0.9);
        return 1;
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
      case 'hush':
        hush = 'all';
        break;
      case 'steak':
      case 'pancetta':
      case 'cauliflower':
        vision = { of: name, age: 0 };
        break;
      case 'door':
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
    speech.textContent = '';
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
      store(story, [x, y], story.talk && heardLast);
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
      sitting = beat.line.startsWith('open.') && !['open.pockets', 'open.receipt', 'open.shoe', 'open.fog'].includes(beat.line);
      // Last night he was there himself, so his words are said and not thought.
      const then = (!!story.night || story.place === 'night') && beat.who === 'fernando';
      speech.dataset.who = then ? 'last' : beat.who;
      heard.add(beat.line);
      if (beat.who !== 'paco' && beat.who !== 'fernando') heardLast = beat.line;
      drawTail(tail, beat.who === 'fernando' && !then);
      utter(lines[beat.line]);
      waiting = true;
      place(beat.who);
      sound.voice(beat.who);
      sound.line(beat.line);
      if (beat.line === 'pub.crowd') sound.cue('cheer', story.weather);
    } else {
      was = story.place;
      const { dance } = story;
      beat.change(story);
      if (dance && !story.dance) {
        put([DANCE[0] - 40, DANCE[1] - 4]);
        face = 1;
      }
      left = beat.cue ? cue(beat.cue) : 0;
      // The card between the two parts is up, and goes when it is told to.
      if (beat.cue === 'interval') return;
      if (left === 0 && playing) return next();
    }
    refresh();
  }

  function tell(beats: Beat[]): void {
    if (beats.length === 0) return refresh();
    // Whatever he was on his way to has been overtaken.
    going = null;
    company = new Set(beats.flatMap(b => ('line' in b ? [b.who] : [])));
    queue = beats;
    shown = 0;
    unlight();
    verb = null;
    held = null;
    next();
  }

  function walkTo(to: Point, then: (() => void) | null): void {
    if (story.place === 'beach' && !story.flags.cowGone && to[0] > COW) to = [COW, to[1]];
    if (story.place === 'hill' && !story.flags.crossed && to[0] > BRIDGE_AT) to = [BRIDGE_AT, to[1]];
    going = { to, then };
    if (Math.abs(to[0] - x) > 2) face = to[0] > x ? 1 : -1;
  }

  function touch(spot: Spot): void {
    const v = verb ?? plain(spot, story);
    const item = held ?? undefined;
    if (v === 'give' && !item) return attempt(act(story, v, spot));
    const { box, stand } = whereIs(spot);
    if (overhead(spot)) {
      about = null;
      return attempt(act(story, v, spot, item));
    }
    walkTo(stand, () => {
      about = spot;
      meant = null;
      const middle = box[0] + box[2] / 2;
      if (Math.abs(middle - x) > 6) face = middle > x ? 1 : -1;
      attempt(act(story, v, spot, item));
    });
  }

  /** An item is taken in hand to be used on something: on another one, or, chosen twice, by itself. */
  function pocket(item: Item): void {
    const v = verb ?? 'look';
    if (v === 'use' && held) return attempt(held === item ? handle(story, v, item) : combine(story, held, item));
    if (v === 'use' || v === 'give') {
      held = held === item ? null : item;
      refresh();
      return;
    }
    attempt(handle(story, v, item));
  }

  /** What the chapter came to, for whoever wants to know. */
  function tally(): void {
    const { flags, count, items } = story;
    const kept = [items.includes('boot'), flags.bill && flags.paid && flags.kissed, flags.fed, flags.agreed, flags.hat];
    const sides = [flags.courted, flags.danced, flags.shod, flags.scarf, flags.halo, flags.weekend];
    const all: readonly (readonly [LineKey, string | number])[] = [
      ['ui.kept', `${kept.filter(Boolean).length}/${kept.length}`],
      ['ui.sides', `${sides.filter(Boolean).length}/${sides.length}`],
      ['ui.moaned', count.moans ?? 0],
      ['ui.plates', (count.dishes ?? 0) + Number(!!flags.washed)],
      ['ui.soaked', count.splash ?? 0],
      ['ui.sliced', count.sliced ?? 0],
      ['ui.rude', `${story.verses.length}/${VERSES.length + BLUNT.length}`],
      ['ui.burnt', count.burn ?? 0],
      ['ui.run', count.best ?? 0],
      ['ui.war', `${WARS.filter(w => story.asked.includes(`war.${w}`)).length}/${WARS.length}`],
      ['ui.nights', `${NIGHTS.filter(n => story.asked.includes(`last.${n}`)).length}/${NIGHTS.length}`],
      ['ui.speech', `${SPEECH.filter(who => story.asked.includes(`${who}.speech`)).length}/${SPEECH.length}`]
    ];
    // Whatever is so many out of so many, and is not all of them.
    const rest = all.some(([, n]) => typeof n === 'string' && n.split('/')[0] !== n.split('/')[1]);
    el('end-rest').textContent = lines[rest ? 'ui.rest' : 'ui.restAll'];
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
    el('on-btn').focus({ preventScroll: true });
    if (!isExpanded(canvas)) el('half-overlay').scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }

  function goOn(): void {
    el('half-overlay').style.display = 'none';
    panel.inert = spotBox.inert = false;
    playing = true;
    root.classList.remove('is-over');
    root.classList.add('is-playing');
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
    tries = 0;
    panel.inert = spotBox.inert = true;
    // The story as it was before he was thrown is still there, to go back down to.
    const down = el('down-btn');
    const back = load();
    down.hidden = !back;
    if (back) {
      back.story.count.ended = (back.story.count.ended ?? 0) + 1;
      // Whoever goes back has not been asked yet whether he is sure of leaving.
      back.story.talk = null;
      store(back.story, back.at);
    }
    tally();
    el('end-overlay').style.display = '';
    el('end-overlay').scrollTop = 0;
    (down.hidden ? el('again-btn') : down).focus({ preventScroll: true });
    if (!isExpanded(canvas)) el('end-overlay').scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }

  /** Puts him back where he was, or somewhere sensible in the place the story is in. */
  function settle(there: Point | null): void {
    const at: Record<Place, Point> = { beach: [645, 324], harbour: [780, 324], pub: [440, 326], square: [600, 324], shop: [300, 320], hill: [210, 322], still: [540, 322], house: [...CHAIR], deck: [262, 316], butcher: [300, 322], night: [566, 324], wreck: [218, 311] };
    put(there ?? at[story.place]);
    // Back in the middle of a bout, he faces whoever it is with.
    const foe = story.talk && HEADS[story.place][faceOf(story.talk) as Cast];
    face = foe && foe[0] < x ? -1 : 1;
    turn = 0;
    camera = cameraFor(story.place, x);
  }

  /** The picture follows him, or whoever is speaking if they are a long way off. */
  function follow(dt: number): void {
    // Last night has a picture of its own, and this one stays where it was meanwhile.
    if (story.night || cued?.name === 'now') {
      if (speaking) place(speaking);
      return;
    }
    const there = stageOf(story);
    let want = x;
    // The bill goes farther than anybody reading it out.
    const roll = bill === null ? null : rollAt(line);
    if (roll !== null) want = roll;
    // The two of them, and whoever is out there with a lantern.
    else if (dealing(story, line, cued?.name ?? null)) want = 1044;
    // Two angels, a hook and him, in the one picture.
    else if (there === 'still' && story.flags.angels && (story.talk === 'angels' || company.has('remei'))) want = 680;
    else if (speaking && speaking !== 'paco' && speaking !== 'title') {
      const at = mouthOf(speaking, story, { x, y }, sitting, camera).x;
      // In the house most of them are in the picture as it is.
      const home = there === 'house' ? cameraIn(story, { x, y }) : null;
      if (home === null ? Math.abs(at - x) > W * 0.42 : at < home + 30 || at > home + W - 30) want = at;
    } else if (line === 'court.stands' || cued?.name === 'stand') want = strollOf(cued?.age ?? 0);
    else if (leaving !== null && !story.flags.cowGone) want = PLACES.beach.path!.box[0];
    else if (glance !== null && !going) want = glance;
    const to = want === x || story.away ? cameraIn(story, { x, y }) : cameraFor(there, want);
    if (pan !== null) {
      pan += dt;
      const k = Math.min(1, Math.max(0, pan - 0.5) / (PAN - 0.8));
      camera = (stageWidth(there) - W) * (1 - k * k * (3 - 2 * k)) + to * k * k * (3 - 2 * k);
    } else camera = calm.matches && !going && !sent ? to : camera + (to - camera) * (1 - Math.exp(-dt * 4.5));
    if (Math.abs(to - camera) < 0.2) camera = to;
    spotBox.style.transform = `translateX(${(-camera / WIDTH[story.place]) * 100}%)`;
    spotBox.style.setProperty('--middle', `${((camera + W / 2) / WIDTH[story.place]) * 100}%`);
    if (speaking) place(speaking);
  }

  function start(from: Saved | null): void {
    story = from?.story ?? createStory();
    queue = [];
    left = 0;
    waiting = false;
    door = false;
    sitting = !from;
    going = sent = pan = vision = bill = splash = leaving = glance = null;
    verb = held = pointed = other = about = lit = meant = null;
    shown = tries = 0;
    before = null;
    heardLast = story.talk && from?.heard && from.heard in lines ? from.heard : null;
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
    audio.start();
    sound.ready();
    verbButtons[0].focus({ preventScroll: true });
    if (!from) tell(begin());
    // He was put away on top of a church, with the way down still to be told.
    else if (story.flags.hat && !story.flags.down) tell(comeDown(story));
    else refresh();
    inView();
  }

  /** Picture and trousers in one look, if the window is tall enough for both. A card that is taller than they are has moved the page, and going back to the game puts it right. */
  function inView(): void {
    if (isExpanded(canvas)) return;
    // On a phone the bar goes by with the page, and the game takes the window to itself.
    const nav = document.querySelector('.nav');
    const bar = nav && getComputedStyle(nav).position === 'sticky' ? nav.clientHeight + 8 : 0;
    const { top } = root.getBoundingClientRect();
    if (top >= bar && panel.getBoundingClientRect().bottom <= window.innerHeight) return;
    window.scrollBy({ top: top - bar, behavior: 'instant' });
  }

  const loop = createGameLoop(
    dt => {
      clock += dt;
      music.update();
      if (!playing) return;
      hush = hushAt(line, queue.length ? hush : null);
      sound.update(stageOf(story), story.weather, hush);
      if (moodOf(story) !== mood) music.play((mood = moodOf(story)));
      music.pause(remembering(story) || sung(story));
      music.hush(hush !== null);
      if (vision) vision.age += dt;
      if (bill !== null) bill += dt;
      if (splash !== null) splash += dt;
      if (leaving !== null) leaving += dt;
      if (cued) cued.age += dt;
      if (shown > 0 && (shown -= dt) <= 0) mark();
      if (lit && (lit.left -= dt) <= 0) {
        unlight();
        mark();
      }
      if (sent) {
        const { from, to, over, high } = sent;
        sent.age += dt;
        const k = Math.min(1, sent.age / over);
        put([from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k - Math.sin(k * Math.PI) * high]);
        if (high) turn = k * Math.PI * 4 * face;
        else stride += dt * 9;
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
          stride += dt * 9 * Math.sqrt(pace);
          if (Math.floor(stride / Math.PI) !== before) sound.step(story.place);
        }
      }
      follow(dt);
    },
    () =>
      renderer.draw({
        story,
        paco: {
          x, y, turn, face, stride, walking: going !== null || (sent !== null && !sent.high), talking: speaking === 'paco', sitting,
          boot: story.items.includes('boot'), shod: !!story.flags.shod, casks: Number(story.items.includes('empty')) + Number(story.items.includes('full')) + Number(story.items.includes('table')), clock
        },
        speaking,
        line: line && { key: line, age: clock - since },
        cued,
        clock,
        camera,
        vision,
        door,
        bill,
        splash,
        leaving,
        still: calm.matches
      })
  );

  root.addEventListener('pointerdown', () => void (keyed = false), true);
  // While something is being said, a tap anywhere goes on to the next of it.
  root.addEventListener(
    'click',
    e => {
      if (!playing || !busy() || (e.target as Element).closest('.game-header, #skip-btn')) return;
      e.stopPropagation();
      e.preventDefault();
      onward();
    },
    true
  );
  listenUntilSwap(
    window,
    'keydown',
    e => {
      keyed = true;
      if (!playing || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.('.game-header, #skip-btn, a')) return;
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
    if (story.talk === 'troll') spent.add(b.dataset.choice!);
    tell(choose(story, b.dataset.choice!));
  });
  /** What a thumb was after, when it lands beside something. */
  function nearly(e: MouseEvent, sky: boolean): Spot | null {
    let best: Spot | null = null;
    let least = NEAR_MISS;
    for (const b of spotBox.querySelectorAll<HTMLButtonElement>('button')) {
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
  spotBox.addEventListener('click', e => {
    const spot = spotOf(e);
    if (story.talk) return;
    glance = null;
    const near = spot && !overhead(spot) ? spot : (nearly(e, spot !== undefined) ?? spot);
    if (near) return touch(near);
    const at = renderer.toLogical(e);
    const [back, front] = FLOOR[story.place];
    walkTo([Math.min(WIDTH[story.place] - 30, Math.max(30, at.x + camera)), Math.min(front, Math.max(back, at.y))], null);
  });
  const point = (e: Event) => {
    pointed = spotOf(e) ?? null;
    if (e.type === 'focusin' && pointed && !overhead(pointed) && (e.target as Element).matches(':focus-visible')) {
      const { box } = whereIs(pointed);
      glance = box[0] + box[2] / 2;
    }
    sayWhat();
  };
  for (const type of ['pointerover', 'focusin']) spotBox.addEventListener(type, point);
  for (const type of ['pointerleave', 'focusout']) {
    spotBox.addEventListener(type, () => {
      pointed = glance = null;
      sayWhat();
    });
  }
  for (const type of ['pointerover', 'focusin', 'pointerleave', 'focusout']) {
    pocketBox.addEventListener(type, e => {
      const on = type === 'pointerover' || type === 'focusin';
      other = on ? (((e.target as Element).closest<HTMLButtonElement>('button')?.dataset.item as Item) ?? null) : null;
      sayWhat();
    });
  }
  for (const list of [pocketBox, sayBox]) list.addEventListener('scroll', more, { passive: true });
  // The arrow, and the room beside it.
  panel.addEventListener('click', e => {
    const list = sayBox.hidden ? pocketBox : sayBox;
    if (e.target !== panel || !panel.classList.contains('is-long')) return;
    list.scrollTo({ top: panel.classList.contains('has-more') ? list.scrollTop + list.clientHeight : 0, behavior: calm.matches ? 'instant' : 'smooth' });
  });
  listenUntilSwap(window, 'resize', () => {
    lay();
    if (playing) sayWhat();
    if (!speaking) return;
    snug();
    place(speaking);
  });

  paintTitle(title, lines['ui.title']);
  for (const c of root.querySelectorAll<HTMLCanvasElement>('canvas[data-icon]')) drawIcon(c, c.dataset.icon as Icon);

  const saved = load();
  if (saved) {
    const on = el('resume-btn');
    on.hidden = false;
    on.addEventListener('click', () => start(saved));
    el('start-btn').textContent = lines['ui.again'];
    story = saved.story;
  }
  panel.inert = spotBox.inert = true;
  settle(saved?.at ?? null);
  el('start-btn').addEventListener('click', () => start(null));
  el('again-btn').addEventListener('click', () => start(null));
  el('on-btn').addEventListener('click', goOn);
  el('down-btn').addEventListener('click', () => start(load()));
  listenUntilSwap(document, 'visibilitychange' as keyof WindowEventMap, () => {
    // All of it stops where it is, and goes on from there.
    const ctx = playing || mood ? (audio.effectsBus()?.ctx as AudioContext | undefined) : undefined;
    if (ctx) void (document.hidden ? ctx.suspend() : ctx.resume());
  });
  document.addEventListener(
    'astro:before-swap',
    () => {
      music.stop();
      audio.dispose();
    },
    { once: true }
  );
  sitting = !saved;
  loop.start();
}
