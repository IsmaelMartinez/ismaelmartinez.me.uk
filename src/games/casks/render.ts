/** Puts the picture together, once a frame: three baked layers, everybody between them, and the air. */
import { createStaticLayer, setupHiDpiCanvas, type HiDpiCanvas, type StaticLayer } from '../engine';
import { armsOf, createActing } from './acting';
import { bunting, at, glow, oval, poly, slab, stroke, washing, words, type Ctx } from './brush';
import { calledFrom, crate, drawTea, drawTower, parasol, placard, sandwiched } from './fiesta';
import { lanterns, posts, strayTrumpet, thistle } from './beach';
import { drawLifeguard, drawSandworks, drawSlept, drawPigeons } from './after';
import { snailOn } from './snail';
import { actOn, drawVane } from './aloft';
import { DANCE } from './dance';
import { boat, BOOTH, farHat, LAMPS } from './harbour';
import { drawAway, drawBooth, drawCups, drawCupsKept, drawFisher, drawHung, drawKept, drawInspection, drawOpenShop, drawPosy, drawShelves, drawStroll, drawTable, drawTrophy, INSPECTED, SEAT, SHOWN, strollOf } from './quayside';
import type { LineKey } from './lines/en';
import {
  CAST, HAMISH, drawAloft, drawBoots, drawCaptain, drawCask, drawCat, drawCow, drawCrab, drawCushion, drawGull, drawHat, drawLeaving, drawPaco, drawPancetta, drawSheep, drawSteak,
  drawTin, drawTowel, fan, person, stranger, strideOf, type PacoPose,
  smudgeOf
} from './people';
import { gripOf } from './figure';
import { mountain } from './helpings';
import { drawCaller, drawMum, inTheBox, MUM_WORDS, onThePhone } from './mum';
import { CAPTION, drawPromises, reading } from './papers';
import { inked, paned, PIXEL, stamp, within } from './pixels';
import { paco } from './paco';
import { turnedTo } from './gaze';
import { BANK, bathing, BURN, ENTRY, H, hatted, headIn, HEADS, held, HURLED, PLACE_NAMES, seated, SETTLED as MOVED_IN, SPLASH, STEEPLE, W } from './places';
import { createFog, murk, whole, type Murk } from './fog';
import { createShop } from './keeping';
import { kissing } from './kiss';
import { late } from './beats';
import { breakfast } from './waiter';
import { plume } from './plume';
import { createPassers, type Street } from './passers';
import { createPub } from './pub';
import { FAR, farWidth, HORIZON, LIGHT, LOFT, NEAR, nearWidth, paintFar, paintLoft, paintNear, paintPlace, outdoors, stageWidth, SUN_AT, weathered, type Stage } from './scene';
import { signed } from './signs';
import { churned, DOWNPOUR, DRIES, drip, furled, HAT, puddle, splashed, spouts, squareNear, streamer } from './square';
import { SPITE, visible, type Cue, type Item, type Speaker, type Story, type Weather } from './story';
import { atTea, drawTeatime, TEA_WORDS } from './tea';
import { herLook, hatOf } from './wreck-out';
import { picture } from './tones';
import { arrives, ballOff, covered, escaped, shelter, shelterGone, shut, signals, snapped, startled } from './turns';
import { afloat, beam, bird, crests, glitter, gusts, rainfall, rough as roughOf, shore } from './weather';
import {
  awaits, AWAY, BEHIND, blinded, boothMouth, butcherClose, butcherHas, butcherLook, butcherMouth, butcherView, choirMouth, choral, createManor, createNights, dogWords,
  drains, drawButcher, drawCall, drawDeck, drawDram, drawDug, drawGap, drawHidden, drawHill, drawLastBeach, drawLet, drawStill, drawTenant, drawVan, drawWreck, elsewhere, GAP, givesAt,
  glass, here, HOOKED, hushed, inBurn, nightMouth, nightWords, noted, past, peers, pencilled, queue, rise, scrubbing, SCRUBS, SITS_AT, SPARE, swigs, underMoon, unfolding,
  unpacked, unpackingShow
} from './later';

/** From his feet to over his hair, standing and sitting on the sand. */
const TALL = [110, 74] as const;
/** What comes out of a chimney: in the light, out of it, and the underside. */
const SMOKE = ['#f6f3ea', '#dcdae0', '#b4b3c6'] as const;

/** For how long Jaume has had a fish, as long as he is still holding it up. */
const HOLDS: readonly LineKey[] = ['trade.caught', 'trade.what', 'trade.seven', 'trade.kettle', 'trade.lid', 'trade.lies'];
/** One tin, changing hands, on a day when nobody can see a thing. */
export const dealing = (s: Story, line: LineKey | null, cued: Cue | null): boolean => s.place === 'harbour' && s.weather === 'fog' && (cued === 'catch' || !!line?.startsWith('trade.'));
const caughtFor = (f: Frame): number | null => (f.cued?.name === 'catch' ? f.cued.age : f.line && HOLDS.includes(f.line.key) ? 1.4 + f.line.age : null);

export type Vision = 'steak' | 'pancetta' | 'cauliflower';

export interface Frame {
  story: Story;
  paco: PacoPose & { x: number; y: number; turn: number };
  speaking: Speaker | null;
  /** What is being said, and for how many seconds: a picture can go with a line. */
  line: { key: LineKey; age: number; /** What is being held out while it is said. */ held?: Item } | null;
  /** The change being shown, and for how many seconds. */
  cued: { name: Cue; age: number } | null;
  clock: number;
  /** The left edge of the picture, in the place. */
  camera: number;
  /** What hangs in the golden light, and for how long it has. */
  vision: { of: Vision; age: number } | null;
  /** The pub's door stands open. */
  door: boolean;
  /** Seconds since the bill was let go of. */
  bill: number | null;
  /** Seconds since he landed in the fountain. */
  splash: number | null;
  /** Seconds since the cow got up to go home. */
  leaving: number | null;
  /** Decoration keeps still for whoever asked for less motion. */
  still: boolean;
  /** The clock of whatever is not anybody, which can be held still. */
  passing?: number;
}

export const stageOf = (s: Story): Stage => (s.away ? 'house' : s.place);
export { strollOf };
export const cameraFor = (stage: Stage, x: number): number => Math.min(stageWidth(stage) - W, Math.max(0, x - W / 2));
/** The same for where Paco is: up the steeple he is to the left of the picture, with the tower below him and the sky for his words. */
export const cameraOn = (stage: Stage, paco: { x: number; y: number }): number => cameraFor(stage, aloft(paco) ? paco.x + 74 : paco.x);
/** And for wherever the story is: a look into the house from anywhere else is a picture of its own. */
export function cameraIn(s: Story, paco: { x: number; y: number }): number {
  if (s.away) return 0;
  // All of the table with everybody at it, and all of the kitchen.
  if (s.place === 'house' && MOVED_IN(s) && paco.x > 860) return stageWidth('house') - W;
  if (s.place === 'house' && !MOVED_IN(s) && paco.x > 214 && paco.x < 620) return 96;
  // Everybody in the sun, and not only as many of them as are round him.
  if (s.place === 'butcher' && s.flags.aired && !s.flags.against) return butcherView(s, paco.x);
  return cameraOn(s.place, paco);
}
const ANGELS_IN = 1000 - W;
/** And for a line that is about something: the left edge of the picture that has it in, or nothing for wherever that would be anyway. */
export function directed(s: Story, paco: { x: number; y: number }, line: LineKey | null, age: number, cued: Cue | null = null): number | null {
  if (s.away) return null;
  // Two angels, a hook and him, in the one picture and staying there, however short the words are.
  if (s.place === 'still' && paco.x > 400 && (cued === 'wake' || (line && /^(wake|drink|halo|(ask|tell)\.angels)\./.test(line)))) return ANGELS_IN;
  if (s.place === 'butcher' && s.flags.aired && !s.flags.against) return butcherLook(s, line, age);
  // Him with his rod, her at her booth, and whoever is on his way between them.
  if (s.place === 'harbour' && line?.startsWith('early.')) return SEAT - 120;
  // A table, whoever wants to know what it is, and as far off as she goes to see it.
  if (s.place === 'harbour' && line && INSPECTED.includes(line)) return 800;
  return null;
}
/** Where their heads are in that one. */
const CLOSE: (typeof HEADS)['house'] = { avia: [288, 130], ferran: [490, 130], dog: [206, 254] };

/** Up a church, which is a different posture. */
export const aloft = (paco: { x: number; y: number }): boolean => paco.x === STEEPLE[0] && paco.y === STEEPLE[1];

/** What Núria gives him, for the uncles to hold up. */
const SCORES: Partial<Record<LineKey, string>> = { 'throw.two': '2', 'throw.three': '3', 'throw.five': '5', 'hat.nine': '9', 'hat.crowd': '9', 'hat.yes': '9', 'hat.answered': '9', 'hat.polite': '9' };
const NOTE = `
  ...kkkkk
  ...kyyyk
  ...kykkk
  ...kyk..
  .kkkyk..
  kyyyyk..
  kyyyyk..
  .kkkk...`;
/** Where Hamish has run to, to see where he went. */
const BELOW = 1134;

export interface Mouth {
  x: number;
  y: number;
  /** What the words have to stay between, for somebody with something beside them that they must not cover. */
  from?: number;
  to?: number;
  /** They go level with `y` and not over it. */
  beside?: boolean;
  /** They hang from `y`, under a picture that they go with. */
  below?: boolean;
}

/** Seconds the cow takes to fold her glasses and be out of sight up the path. */
export const HOMEWARDS = 2.4;
/** Whether she is on her towel or on her way home, which she goes on with whether or not anybody waits to hear the end of it. */
export const cowOn = (f: Pick<Frame, 'leaving' | 'story'>): 'lies' | 'goes' | null => (f.leaving !== null && (f.leaving < HOMEWARDS || !f.story.flags.cowGone) ? 'goes' : f.story.flags.cowGone ? null : 'lies');

/** Where a speaker's words go: over their head, or in the middle of the picture for nobody's. */
export function mouthOf(who: Speaker, s: Story, paco: { x: number; y: number }, sitting: boolean, camera: number, line: LineKey | null = null, age = 0): Mouth {
  const packed = boothMouth(who, line, s, camera);
  if (packed) return packed;
  const stage = stageOf(s);
  if (stage === 'hill' && !bathing(s, paco)) paco = { x: paco.x, y: paco.y - rise(paco.x, paco.y) };
  if (s.night && who === 'fernando') {
    const [x, y] = nightMouth(s.night, age);
    return { x: camera + x, y };
  }
  if (stage === 'night' && who === 'fernando') return nightWords(s, paco, line) ?? { x: paco.x, y: paco.y - TALL[0] };
  if (reading(line) !== null) return { x: camera + CAPTION.x, y: CAPTION.y, below: true };
  if (atTea(s, line)) return who === 'paco' ? { x: paco.x, y: paco.y - TALL[0], to: camera + TEA_WORDS.edge } : { x: camera + TEA_WORDS.x, y: TEA_WORDS.y, below: true };
  if (who === 'mum') return { x: camera + MUM_WORDS.x, y: MUM_WORDS.y, below: true };
  // From beside the glass that she is in.
  if (stage === 'house' && who === 'nuria') return { x: camera + GAP.x - 100, y: 70, to: camera + GAP.x - 98, beside: true };
  if (stage === 'house' && who !== 'title') {
    const moment = { story: s, line: line ? { key: line, age } : null, cued: null, still: false };
    if (choral(moment)) return { x: camera + choirMouth(who).x, y: choirMouth(who).y };
    if (who === 'paco' && scrubbing(moment) !== null) return { x: SCRUBS.x, y: SCRUBS.y - TALL[0] };
  }
  const apart = s.away ? elsewhere(line) : null;
  if (apart && who !== 'title') return apart;
  if (who === 'title' && line === 'week.hand') return butcherMouth(who, s, line, camera)!;
  // The two of them come round by the fire, and stop under her, so that is told from the other side.
  if (who === 'title' && line?.startsWith('nt.lead.')) return { x: camera + 150, y: 112, below: true };
  if (who === 'title' && underMoon(line)) return { x: camera + W / 2, y: 112, below: true };
  if (who === 'title') return { x: camera + W / 2, y: 62 };
  const served = butcherMouth(who, s, line, camera);
  if (served) return served;
  // Off his hook.
  if (who === 'paco' && stage === 'butcher' && s.flags.hiding) return { x: SPARE, y: HOOKED };
  // From behind the table, and the dog from beside it.
  if (who === 'paco' && seated(s, paco)) return { x: paco.x, y: SITS_AT };
  if (who === 'dog' && stage === 'house' && !s.away && !MOVED_IN(s)) return dogWords(s, paco);
  // Round one side of a tablecloth.
  if (who === 'avia' && unfolding(line, age)) return { x: camera + 446, y: 58, to: camera + 438, beside: true };
  const gives = who === 'avia' && stage === 'house' && !s.away ? givesAt(line, paco) : null;
  if (gives) return gives;
  if (stage === 'hill' && (who === 'paco' || who === 'fernando')) {
    // From the water, and otherwise on whichever side of a troll he is standing.
    if (held(paco)) return { x: paco.x - 36, y: paco.y - 56, to: paco.x - 36, beside: true };
    if (bathing(s, paco)) return { x: BURN[0], y: 278, from: camera };
    const troll = headIn(s, 'troll')![0];
    if (paco.x < troll && troll - paco.x < 140) return { x: paco.x, y: paco.y - TALL[0], to: troll - 34 };
    if (paco.x > troll && paco.x - troll < 200) return { x: paco.x, y: paco.y - TALL[0], from: troll + 100 };
  }
  // Two people going round and round have the one place for their words, over both of them.
  if (stage === 'pub' && s.dance && (who === 'paco' || who === 'fernando' || who === s.dance)) return { x: DANCE[0], y: s.dance === 'donkey' ? 184 : 202 };
  const up = stage === 'square' && aloft(paco);
  // On the steeple there is no room over his head, so they go beside it, on the side of the sky.
  // Over the box he is in, and not over his mother.
  if (who === 'paco' && inTheBox(s, line)) return { x: 686, y: 194, to: camera + MUM_WORDS.x - 112 };
  if (who === 'paco' || who === 'fernando') return up ? { x: paco.x, y: 66, from: line === 'hat.inside' ? 1144 : 1130, beside: true } : { x: paco.x, y: paco.y - TALL[sitting ? 1 : 0] };
  // Over what he has on the end of his line, not across it.
  if (stage === 'harbour' && who === 'fisher' && dealing(s, line, null)) return { x: SEAT + 10, y: line && HOLDS.includes(line) ? 164 : 188 };
  // Out of the rain, in her booth.
  if (stage === 'harbour' && s.weather === 'rain' && (who === 'captain' || (who === 'fisher' && s.flags.courted))) return { x: BOOTH.x + (who === 'fisher' ? 26 : 66), y: 190 };
  // He sits as high as there is, so his go beside him too.
  if (who === 'gull' && stage === 'square') return s.flags.gullGone ? { x: 1148, y: 122, from: 1188, beside: true } : { x: 1054, y: 40, to: 1020, beside: true };
  if (up && who === 'hamish') return { x: BELOW + 26, y: 194, from: BELOW + 44, beside: true };
  // Over the man in his hands as well.
  if (line?.startsWith('throw.hup')) return { x: 702, y: 130 };
  if (up && who === 'crowd') return { x: camera + W / 2, y: 312 };
  // Whoever has the breath for it, and not whoever is on top of them all.
  if (stage === 'square' && who === 'tower' && !s.away) {
    const from = calledFrom(line);
    return from.pere ? { x: 932 + from.x, y: 300 + from.y, below: true } : { x: 932 + from.x, y: 300 + from.y, from: 932 + from.x + 26, beside: true };
  }
  const head = s.away ? CLOSE[who] : headIn(s, who);
  // He turns round to whoever has gone past him, and his head is a long way out in front.
  if (stage === 'hill' && who === 'troll' && !s.away && s.flags.crossed && head && paco.x > BANK + 20) return { x: 2 * BANK - head[0], y: head[1] };
  if (!head) return { x: camera + W / 2, y: 90 };
  return { x: head[0], y: head[1], to: up ? 1020 : undefined };
}

/** What Hamish is doing about the man he has thrown, or is about to. */
function caberOf(f: Frame, ran: boolean): keyof typeof HAMISH | null {
  if (f.line?.key === 'tell.hamish.insult' && (f.still || f.line.age > 0.5)) return 'covers';
  if (f.line?.key.startsWith('throw.hup')) return !f.still && f.line.age < 0.7 ? 'winds' : 'heaves';
  if (f.cued?.name === 'throw' || (f.cued?.name === 'short' && f.paco.turn !== 0)) return f.cued.age < 0.7 && !ran ? 'lets' : 'looks';
  // He is in no hurry to take his eyes off him.
  return ran && !f.story.flags.hat && f.speaking !== 'hamish' ? 'looks' : null;
}
/** Where a caber stands before it goes, from between Hamish's feet: a little lower while he is still bending for it. */
const heldAt = (f: Frame): readonly [number, number] => [HURLED[0] * (f.story.weather === 'wind' ? 1 : -1) + 702, HURLED[1] + (caberOf(f, false) === 'winds' ? 10 : 0)];

/** How many pixels of the page's canvas go to a unit: whole ones to a pixel of the picture, and more than most screens have. */
const RATIO = 3;
const PW = W / PIXEL;
const PH = H / PIXEL;

/** So many places in so many weathers are kept painted, and there are so many quiet frames between one layer painted ahead and the next. */
const KEPT = 8;
const QUIET = 6;
/** And so many more after a change, which has enough to do. */
const SETTLED = 20;
/** How many columns of a place are painted ahead in one frame, how many quiet frames come between one strip and the next, and for how many thousandths of a second what is wanted now is painted before the browser has its turn. */
const STRIP = 130;
/** The first strip of a place is narrow, because whatever has never been painted before is slow the first time. */
const FIRST = 30;
const BREATH = 2;
const HURRY = 40;

interface Baked {
  stage: Stage;
  weather: Weather;
  far: StaticLayer | null;
  main: StaticLayer | null;
  near: StaticLayer | null;
  /** What is out there in the fog, as shapes. */
  murk: Partial<Murk> | null;
  /** The layer that is being painted, and as far as which column it has been. */
  begun: { made: StaticLayer; paper: Ctx; done: number } | null;
}

/** Seconds for the fog to go, and to come. */
const LIFTS = 0.9;

/** Something is going on that is worth looking at, and the street is left to it. */
const staged = (f: Frame): boolean => f.cued !== null || f.story.talk !== null || (f.speaking !== null && f.speaking !== 'paco') || aloft(f.paco) || f.paco.turn !== 0 || !!f.story.dance || (f.line !== null && (f.line.key.startsWith('court.') || f.line.key.startsWith('throw.'))) || (f.splash !== null && f.splash < 4);

/** What a place is kept under: indoors it is the same in any weather, but for the distillery, whose open roof is painted along with the room. */
export const keyOf = (of: Stage, by: Weather): string => (outdoors(of) || of === 'still' ? `${of} ${by}` : of);

/** Where a finished layer is looked at. */
let peek: Ctx | null = null;

/**
 * Paints the next of the layers a picture still wants, or the next strip of it
 * where there is no hurry, and says whether there was anything to paint.
 * Nothing is far away indoors, and nothing is near in the house.
 */
function bake(set: Baked, hurry = true): boolean {
  const { stage, weather } = set;
  const layer = (wide: number, paint: (c: Ctx, s: Stage, w: Weather) => void, strip = STRIP): StaticLayer | null => {
    if (!set.begun) {
      let paper: Ctx | null = null;
      const made = createStaticLayer(Math.ceil(wide / PIXEL) * PIXEL, H, c => void (paper = c));
      made.rebuild(1 / PIXEL);
      set.begun = { made, paper: paper!, done: 0 };
    }
    const { made, paper, done } = set.begun;
    const all = paper.canvas.width;
    const to = hurry ? all : Math.min(all, done + (done ? strip : Math.max(FIRST, strip - STRIP + FIRST)));
    paned(paper, done, to, () => paint(paper, stage, weather));
    // A canvas only takes notes until somebody looks at it, and would do all the work in the frame that shows it.
    peek ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    peek.drawImage(paper.canvas, -done, 0);
    peek.getImageData(0, 0, 1, 1);
    set.begun.done = to;
    if (to < all) return null;
    set.begun = null;
    return made;
  };
  if (!set.main) set.main = layer(stageWidth(stage), paintPlace);
  else if (!set.far && outdoors(stage)) set.far = layer(farWidth(stage), paintFar);
  else if (!set.near) set.near = layer(nearWidth(stage), paintNear, Infinity);
  else if (weather === 'fog' && outdoors(stage) && !whole(set.murk)) set.murk = murk(stage, set.murk);
  else return false;
  return true;
}

/** What may be wanted next, soonest first: here once he has moaned, the places next door, and the house he does not know is watching. */
function ahead(s: Story): [Stage, Weather][] {
  const next = PLACE_NAMES.filter(p => ENTRY[p][s.place]);
  return [[s.place, s.weather], [s.place, SPITE[s.weather]], ...next.map((p): [Stage, Weather] => [p, s.weather])];
}

export function createRenderer(canvas: HTMLCanvasElement, page: Ctx, notYet: string, banner: string) {
  // What is on show. Nothing is until the first picture, which says what it is of.
  let stage: Stage = 'house';
  let weather: Weather = 'fog';
  let shown: Baked | null = null;
  // The picture, at the size it is drawn.
  const small = document.createElement('canvas');
  small.width = PW;
  small.height = PH;
  const ctx = small.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const kept = new Map<string, Baked>();
  /** The layers of a place in a weather, painted or not, which are now the last to be let go of. */
  function baked(of: Stage, by: Weather): Baked {
    const key = keyOf(of, by);
    const set = kept.get(key) ?? { stage: of, weather: by, far: null, main: null, near: null, murk: null, begun: null };
    kept.delete(key);
    kept.set(key, set);
    for (const old of kept.keys()) if (kept.size > KEPT) kept.delete(old);
    return set;
  }
  function lay(made: StaticLayer | null, by: number): void {
    ctx.save();
    ctx.translate(-Math.round(by / PIXEL) * PIXEL, 0);
    made?.draw(ctx);
    ctx.restore();
  }
  const screen: HiDpiCanvas = setupHiDpiCanvas(canvas, page, W, H, { ratio: RATIO, smoothing: false });

  // What moves but belongs to the place is painted on a sheet of its own, so that the weather can be laid over it as over the rest.
  const loose = document.createElement('canvas');
  loose.width = PW;
  loose.height = PH;
  const slack = loose.getContext('2d')!;
  function weatherwise(draw: (c: Ctx) => void): void {
    slack.setTransform(1, 0, 0, 1, 0, 0);
    slack.clearRect(0, 0, PW, PH);
    slack.setTransform(ctx.getTransform());
    draw(slack);
    slack.setTransform(1, 0, 0, 1, 0, 0);
    weathered(slack, weather, PW);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(loose, 0, 0);
    ctx.restore();
  }

  const drawPub = createPub();
  const drawShop = createShop();
  let manor: ReturnType<NonNullable<typeof createManor>> | null = null;
  let nights: ReturnType<NonNullable<typeof createNights>> | null = null;
  const acting = createActing();
  const walkers = createPassers();
  const fog = createFog(PW, PH);
  /** The weather it has just been here, and when it stopped. */
  let turned: { from: Weather; at: number } | null = null;
  const rough = () => roughOf(weather);
  /** How long ago it began to be like this here, or long enough. */
  const since = (f: Frame): number => (turned && !f.still ? f.clock - turned.at : 9);
  const blow = (t: number, i = 0) => (weather === 'wind' ? 5 + Math.sin(t * 7 + i) * 2.5 : Math.sin(t * 1.4 + i) * 1.2);

  function smoke(c: Ctx, t: number, x: number, y: number, size: number, i: number): void {
    const wind = weather === 'wind';
    plume(c, t, { x, y, toX: x + (wind ? 104 : 26) * size, toY: y - (wind ? 12 : 54) * size, thick: 13 * size, tones: SMOKE, speed: wind ? 22 : 9, seed: i });
  }

  /** People with somewhere to be: where they go is in passers.ts. */
  function passers(f: Frame, t: number): void {
    if (weather === 'fog') return;
    const wet = weather === 'rain';
    for (const { x, y, i, dir: way, walked, shown, looks } of walkers.step(stage as Street, f.clock, f.still, f.paco.x, staged(f), f.paco.face)) {
      const dir = looks ?? way;
      const who = f.story.flags.down && !wet ? fan(i) : stranger(i);
      const [out, high] = gripOf(who);
      const [bx, by] = [x + dir * out * 2, y - high * 2];
      const draw = () => person(ctx, x, y, who, { face: dir, clock: t, stride: f.still || looks ? undefined : strideOf(who, walked), arms: (wet && shown === 1) || who.holds === 'bread' || who.holds === 'pennant' ? 'hold' : undefined });
      // Through a doorway, a side of him at a time.
      if (shown < 1) within(ctx, dir > 0 ? x - 26 : x + 26 - 52 * shown, y - 150, 52 * shown, 160, draw);
      else draw();
      if (wet && shown === 1) {
        stroke(ctx, '#7a5a48', 2, bx, by - 4, bx, by - 34);
        brolly(bx, by - 32, i, dir);
      }
    }
  }

  /** An umbrella: four panels, the light on the left of them, and a scalloped edge that lets everything through. */
  function brolly(x: number, y: number, i: number, dir: number): void {
    const [light, mid, dark, ink] = [['#e8685a', '#c9453d', '#93303a', '#43202c'], ['#5a6f94', '#3c4f74', '#2a3654', '#1a2036'], ['#5f9f7c', '#3f7a5a', '#2b5546', '#1a3230'], ['#f3c561', '#d9a33f', '#a5742c', '#4f3420']][i % 4];
    const mx = x - dir * 6;
    poly(ctx, ink, mx - 30, y + 2, mx - 24, y - 10, mx - 10, y - 18, mx + 10, y - 18, mx + 24, y - 10, mx + 30, y + 2, mx + 30, y + 5, mx - 30, y + 5);
    poly(ctx, mid, mx - 28, y + 2, mx - 22, y - 9, mx - 9, y - 16, mx + 9, y - 16, mx + 22, y - 9, mx + 28, y + 2);
    poly(ctx, light, mx - 28, y + 2, mx - 22, y - 9, mx - 9, y - 16, mx - 4, y - 16, mx - 12, y - 8, mx - 14, y + 2);
    poly(ctx, dark, mx + 28, y + 2, mx + 22, y - 9, mx + 9, y - 16, mx + 6, y - 16, mx + 13, y - 8, mx + 15, y + 2);
    for (const dx of [-22, -8, 8, 22]) slab(ctx, dx < 0 ? mid : dark, mx + dx - 5, y + 2, 10, 2);
    slab(ctx, ink, mx - 1, y - 22, 2, 4);
  }

  function birds(t: number, x0: number, y0: number): void {
    if (weather === 'fog') return;
    for (let i = 0; i < 5; i++) {
      const x = x0 + Math.cos(t * 0.3 + i * 1.4) * (50 + i * 16);
      const y = y0 + Math.sin(t * 0.5 + i * 2) * 13;
      bird(ctx, weather, x, y, t + i * 0.24);
    }
  }

  /** The time for one of them: nobody who has asked for less motion sees anybody move but whoever is talking. */
  const own = (f: Frame, who: Speaker): number => (f.still && f.speaking !== who ? 0 : f.clock);

  /** How far the cow has got with going home. With nothing to move, she stands up, and then she has gone. */
  const risen = (f: Frame) => (f.leaving === null ? 0 : f.still ? (f.leaving < 1.4 ? 0.9 : 3) : f.leaving);

  function drawBeach(f: Frame, t: number, says: (who: Speaker) => boolean, there: ReturnType<typeof visible>): void {
    crests(ctx, weather, t, 226, 850, 176, 216);
    shore(ctx, weather, t, f.camera);
    if (weather !== 'sun') beam(ctx, t, 290, 90);
    birds(t, 480, 74);
    const cow = cowOn(f);
    weatherwise(c => {
      if (!cow && weather !== 'fog') drawLet(c, 1266, 316);
      if (weather !== 'fog') afloat(c, weather, t, f.still ? 700 : 420 + ((t * 4) % 420));
      posts(c);
      if (there.includes('trumpet')) strayTrumpet(c);
      smoke(c, t, 1294, 64, 0.5, 2);
      // The sandcastle's flag.
      stroke(c, '#5d4c3c', 1.2, 425, 266, 425, 248);
      poly(c, '#e8604f', 426, 248, 440 + blow(t) * 0.5, 252 + blow(t, 1) * 0.5, 426, 259);
      poly(c, '#a8364a', 426, 255, 440 + blow(t) * 0.5, 252 + blow(t, 1) * 0.5, 426, 260);
      drawSlept(c, f.story, !there.includes('empty') && !there.includes('full'));
      drawSandworks(c, f.story);
    });
    lanterns(ctx, i => blow(t, i * 0.9) * 1.2, weather !== 'sun');
    if (weather === 'wind') ballOff(ctx, since(f));
    if (weather === 'sun') startled(ctx, weather, 1130, 170, since(f));
    if (there.includes('gull') || says('gull')) drawGull(ctx, 895, 214, says('gull'), own(f, 'gull'));
    drawDug(ctx, f, weatherwise);
    if (there.includes('thistle')) inked(ctx, 'thistle', Math.floor(t * 12), 964, 296, [36, 66, 36, 6], c => thistle(c, 0, 0, blow(t)));
    if (there.includes('towel')) drawTowel(ctx, 1108, 314, !!f.story.flags.cowGone || risen(f) > 0.55);
    if (cow === 'goes') drawLeaving(ctx, 1112, 310, risen(f));
    else if (cow && there.includes('cow')) drawCow(ctx, 1112, 310, says('cow'), own(f, 'cow'));
    if (!cow) drawTenant(ctx, 1206, 322, weather, t);
    if (there.includes('tin')) drawTin(ctx, 1106, 308);
    if (there.includes('crab')) drawCrab(ctx, 256, 326, t, f.story.items.includes('list') ? 'thistle' : 'bottle');
  }

  function drawHarbour(f: Frame, t: number, says: (who: Speaker) => boolean, there: ReturnType<typeof visible>): void {
    crests(ctx, weather, t, 772, 1160, 188, 230);
    if (weather !== 'sun') beam(ctx, t, 865, 104);
    birds(t, 960, 60);
    if (!f.story.flags.hat && weather !== 'fog') weatherwise(farHat);
    if (f.story.flags.against) weatherwise(pencilled);
    weatherwise(c => {
      smoke(c, t, 228, 138, 0.9, 1);
      smoke(c, t, 440, 112, 1, 2);
      smoke(c, t, 646, 150, 0.8, 3);
      smoke(c, t, 1604, 70, 1.5, 4);
      // Her flag, or what is left of it.
      poly(c, '#d9443f', 1348, 58, 1364 + blow(t), 60 + blow(t, 1) * 0.3, 1360 + blow(t) * 0.8, 63, 1364 + blow(t), 66 + blow(t, 1) * 0.3, 1348, 66);
      slab(c, '#f0c04c', 1348, 61, 11 + blow(t) * 0.5, 2);
      // Small boats, each with an opinion about the water.
      for (const [x, color, i] of [[812, '#d9534a', 0], [936, '#3f7f5a', 1], [1010, '#e0b04c', 2]] as const) {
        const y = 220 + Math.sin(t * 1.3 * rough() ** 0.5 + i * 2) * 1.8 * rough();
        at(c, x, Math.round(y / PIXEL) * PIXEL, 1, () => boat(c, color, blow(t, i) * 0.5));
      }
      washing(c, 262, 216, 30, blow(t, 1), 3);
      washing(c, 712, 226, 56, blow(t, 2), 8);
      bunting(c, 262, 160, 250, 14, blow(t) * 0.8);
      if (weather !== 'fog') signals(c, t, weather === 'wind', since(f));
    });
    if (weather === 'wind') escaped(ctx, 724, 226, since(f));
    if (weather === 'sun') startled(ctx, weather, 440, 116, since(f));
    if (f.story.flags.gerald) weatherwise(c => drawOpenShop(c, blow(t, 1)));
    passers(f, t);
    if (there.includes('gull')) drawGull(ctx, 1117, 214, says('gull'), own(f, 'gull'));
    const { flags, items } = f.story;
    // What is between them, by now, and whether he is on his way to it.
    const off = f.cued?.name === 'stand' ? f.cued.age : null;
    const up = off !== null || f.line?.key === 'court.stands';
    const gone = !!flags.courted && weather === 'rain' && !up;
    if (flags.served) drawVan(ctx, 1430, 298, t);
    if (weather === 'rain') drawBooth(ctx, says('captain') ? 'captain' : says('fisher') ? 'fisher' : null, [own(f, 'captain'), own(f, 'fisher')], gone, !!flags.weekend, turnedTo(f, 'captain', 1326, -1));
    else {
      if (flags.courted) drawShelves(ctx);
      if (f.line && INSPECTED.includes(f.line.key)) drawInspection(ctx, f.line.key, f.line.age, says('captain'), own(f, 'captain'), f.still, herLook(f.story));
      else if (weather !== 'fog') drawCaptain(ctx, 1250, 299, says('captain'), own(f, 'captain'), armsOf('captain', f) ?? 'hold', herLook(f.story));
    }
    if (flags.courted && !up) drawPosy(ctx);
    if (items.includes('boot')) {
      weatherwise(c => drawTrophy(c, f.story.items.includes('four') || !!flags.sawWreck));
      if (gone) {
        stroke(ctx, '#7a5a48', 2, 888, 299, 880, 240);
        brolly(872, 244, 3, -1);
      }
    }
    if (weather === 'rain' && !gone && !up) shut(ctx, since(f), says('captain'), herLook(f.story));
    if (gone) weatherwise(drawAway);
    else if (up) drawStroll(ctx, 300, own(f, 'fisher'), f.still && off !== null ? 9 : off);
    else {
      const caught = caughtFor(f);
      const hat = hatOf(f);
      drawFisher(ctx, SEAT, 300, hat?.mood ?? (flags.invited ? 'combed' : items.includes('boot') ? 'proud' : 'still'), says('fisher'), own(f, 'fisher'), f.still ? 0 : 1, caught !== null && f.still ? 9 : caught, armsOf('fisher', f) ?? 'hold');
      if (flags.invited && !hat) drawHung(ctx);
      if (hat && hat.up !== undefined) drawKept(ctx, SEAT + 8, 262, hat.up);
      if (flags.courted) drawCups(ctx, t);
      if (flags.courted && f.story.count.ended) drawCupsKept(ctx, t);
      if (f.line?.key.startsWith('early.')) breakfast(ctx, SEAT + 96, f.line.key === 'early.crab' && !f.still ? f.line.age : null, t);
    }
    snailOn(ctx, f.story, 'up', f.clock);
    drawBoots(ctx, 984, 302, !f.story.items.includes('boot'));
    if (f.door) {
      slab(ctx, '#f2b255', 350, 213, 40, 83, [20, 20, 0, 0]);
      slab(ctx, '#ffd98a', 354, 220, 32, 40, [16, 16, 0, 0]);
      slab(ctx, '#8a5638', 350, 282, 40, 14);
      for (const y of [284, 289]) slab(ctx, '#c4844c', 350, y, 40, 2);
      poly(ctx, 'rgba(255,214,130,0.3)', 350, 298, 390, 298, 408, 330, 332, 330);
      glow(ctx, 370, 262, 80, '255,206,110');
      for (const [x, r] of [[358, 5], [370, 6], [382, 5]]) {
        oval(ctx, '#7a4526', x, 250, r);
        slab(ctx, '#7a4526', x - r - 1, 256, r * 2 + 2, 40, 3);
        slab(ctx, '#b06a40', x - r, 247, 2, 6);
        slab(ctx, '#b06a40', x - r - 1, 259, 2, 34);
      }
    }
    if (weather !== 'sun') {
      for (const x of LAMPS) glow(ctx, x, 214, 46, '255,220,140');
      if (f.story.flags.gerald) glow(ctx, 170, 254, 40, '255,220,140');
      // The pub is the one place with the lights on and nobody counting.
      for (const [x, w] of [[304, 28], [410, 34], [452, 34]]) slab(ctx, 'rgba(255,190,84,0.3)', x, 228, w, 34);
      glow(ctx, 404, 231, 22, '255,220,140');
    }
  }

  function drawSquare(f: Frame, t: number, says: (who: Speaker) => boolean): void {
    const s = f.story;
    const upwind = weather === 'wind' ? 1 : -1;
    // They wait for somebody to be there to see it.
    const runs = !!s.flags.served && (f.line?.key === 'lions.cough' ? f.still || f.line.age > 1 : s.asked.includes('news.lions'));
    birds(t, 860, 54);
    weatherwise(c => {
      smoke(c, t, 158, 144, 0.8, 1);
      smoke(c, t, 398, 134, 0.9, 2);
      smoke(c, t, 724, 116, 0.9, 3);
      smoke(c, t, 1450, 46, 0.5, 5);
      washing(c, 652, 206, 100, blow(t, 1), 5);
      washing(c, 868, 226, 96, blow(t, 2), 2);
      for (const [x, y, wide, drop] of [[90, 150, 214, 18], [308, 146, 230, 22], [752, 138, 284, 26]]) bunting(c, x, y, wide, drop, blow(t) * 0.8);
      if (weather !== 'fog') streamer(c, banner, t, weather === 'wind');
      if (weather === 'wind') snapped(c, 472, 690, 116, since(f));
      spouts(c, t, runs);
      drawLifeguard(c, s, f.splash);
      if (s.flags.against) noted(c);
    });
    // The cat, whose job it is, on the wall that they go by in front of.
    drawCat(ctx, 1286, 236, t);
    if (f.splash !== null && f.splash > DOWNPOUR && f.splash < DRIES) puddle(ctx, f.splash - DOWNPOUR);
    if (s.flags.against && weather !== 'fog') queue(ctx, t, late(s) ? 1 : 0);
    // Round the fountain and the benches, on this side of them.
    passers(f, t);
    const up = aloft(f.paco);
    // While a man is in the air everybody stops what they are doing and looks at him.
    const agape = up || f.paco.turn !== 0;
    if (f.splash !== null) {
      if (f.splash < DOWNPOUR) {
        // Head down, as far as the belt.
        const { canvas: him, ox, oy } = paco({ ...f.paco, face: 1, walking: true, run: 0, talking: false, stride: f.still ? 1.6 : f.splash * 22 }, 'stand');
        const [x, foot] = [SPLASH[0] + 30, SPLASH[1] - 12];
        within(ctx, x - 60, 0, 120, foot, () => stamp(ctx, him, x, foot - 38, ox, oy, Math.PI));
        churned(ctx, f.splash);
      }
      if (f.splash < 1.3) splashed(ctx, f.splash);
    }
    // The band. One plays a wedding, one a funeral, and one has not noticed.
    // He goes nowhere: his steps are how far he has got through a breath.
    person(ctx, 142, 298, CAST.piper, { face: 1, clock: own(f, 'piper'), talking: says('piper'), arms: 'hold', stride: says('piper') ? undefined : agape ? 9 : t * 2.6 });
    // One stick up, both down, the other up: a rattle of it, and then a rest in which he thinks about something else.
    person(ctx, 196, 300, CAST.drummer, { face: 1, clock: t, arms: !agape && t % 3.2 < 2.2 ? (['hold', 'down', 'up', 'down'] as const)[Math.floor(t * 12) % 4] : 'down' });
    // At last, something to play it for: he goes up with it, and has one note left over.
    const tara = f.line?.key === 'throw.fanfare' ? (f.still ? 1.2 : f.line.age) : null;
    const blast = tara !== null && tara > 0.15 && tara < 1.7;
    person(ctx, 268, 298 - (blast && !f.still && tara * 5 % 1 < 0.5 ? 2 : 0), s.flags.band ? CAST.horn : CAST.brolly, { face: agape || tara !== null ? 1 : -1, clock: t, arms: tara !== null ? (blast ? 'up' : 'hold') : !agape && Math.sin(t * 1.7) > 0.3 ? 'up' : 'hold' });
    if (tara !== null) {
      for (let i = 0; i < 5; i++) {
        const age = f.still ? 0.5 + i * 0.12 : tara - 0.15 - i * 0.34;
        if (age > 0 && age < 1.5) picture(ctx, NOTE, { k: '#3a1c2c', y: ['#fff6dc', '#ffd35c'][i % 2] }, 306 + age * (52 + i * 5), 196 - i * 6 - Math.sin(age * 2) * 26);
      }
      if (blast) for (const [dx, dy] of [[0, -14], [10, -4], [6, 10]]) stroke(ctx, '#fff3c4', 2, 306 + dx * 0.4, 222 + dy * 0.6, 310 + dx * 1.3, 222 + dy * 1.4);
    }
    if (s.flags.band) furled(ctx, 292, 299);
    for (let i = 0; i < 3 && !agape && tara === null; i++) {
      const k = (t * 0.45 + i / 3) % 1;
      if (k > 0.05 && k < 0.95) words(ctx, '♪', 176 + i * 26 + Math.sin(k * 7) * 5, 218 - k * 44, 9, ['#7a2f3a', '#2f567a', '#2f6a58'][i]);
    }
    if (weather !== 'fog') {
      if (s.flags.gullGone) drawVane(ctx, HAT.x, HAT.y + 2, t);
      if (!s.flags.hat) drawHat(ctx, HAT.x, HAT.y, s.flags.gullGone ? null : { laughing: says('gull'), clock: own(f, 'gull') }, up);
      if (s.flags.gullGone) drawCushion(ctx, 1086, 304);
    }
    if (s.flags.gullGone) drawGull(ctx, 1148, 148, says('gull'), own(f, 'gull'));
    const ran = up && !!s.flags.gullGone;
    const how = caberOf(f, ran);
    person(ctx, ran ? BELOW : late(s) ? 482 : 702, 300, how ? HAMISH[how] : CAST.hamish, {
      face: how && how !== 'covers' && !ran ? upwind : turnedTo(f, 'hamish', ran ? BELOW : late(s) ? 482 : 702, ran || f.paco.x < 690 && (!late(s) || f.paco.x < 482 || !f.speaking) ? -1 : 1), clock: own(f, 'hamish'), talking: says('hamish'), arms: agape && !how && !says('hamish') ? (ran && f.cued?.name !== 'cheer' ? 'hips' : 'up') : armsOf('hamish', f) ?? 'hips'
    });
    drawTower(ctx, 932, 300, !!s.flags.fed, says('tower') ? (calledFrom(f.line?.key ?? null).pere ? 'pere' : 'row') : null, own(f, says('nuria') ? 'nuria' : 'tower'), says('nuria') ? 'speaks' : f.paco.turn && f.paco.x > 790 ? 'ducks' : 'reaches', f.line ? SCORES[f.line.key] : undefined);
    snailOn(ctx, s, 'down', f.clock);
    if (s.flags.fed && weather === 'sun') drawPigeons(ctx, t);
    if (weather === 'rain') {
      shelter(ctx, 932, s.flags.fed ? 86 : 134, since(f));
      covered(ctx, 215, 262, since(f));
    } else if (weather === 'wind') shelterGone(ctx, 932, s.flags.fed ? 86 : 134, since(f));
    else if (weather === 'sun') startled(ctx, weather, 1180, 150, since(f));
    crate(ctx, 825, 299);
    if (!s.flags.fed) {
      placard(ctx, 854, 299);
      words(ctx, signed('no'), 854, 275, 9.5, '#c9453d');
      person(ctx, 825, 285, CAST.nuria, { face: turnedTo(f, 'nuria', 825, f.paco.x > 850 ? 1 : -1), clock: own(f, 'nuria'), talking: says('nuria'), arms: armsOf('nuria', f) ?? 'fold' });
      sandwiched(ctx, f.line?.key ?? null, f.still ? 9 : (f.line?.age ?? 9), turnedTo(f, 'nuria', 825, f.paco.x > 850 ? 1 : -1));
    }
  }

  /** How far that clock is behind the other, and where they parted. */
  let behind = 0;
  let stopped: number | null = null;
  /** The sheep that is up there when everything stops, and how far it has got: for as long as he listens it goes slower and slower. */
  let hung: number | null = null;
  function quietly(f: Frame): number {
    if (stageOf(f.story) !== 'hill') {
      hung = stopped = null;
      return f.clock - behind;
    }
    if (hushed(f)) {
      stopped ??= f.clock - behind;
      behind = f.clock - stopped;
      hung ??= 1.2;
      return stopped;
    }
    if (f.line?.key === 'cv.wait' && f.story.duel.excuse === 'final') hung = 1.25 * (1 - Math.exp(-f.line.age * 1.6));
    else if (hung !== null && stopped !== null) hung = hung < 2.4 ? hung + f.clock - behind - stopped : null;
    stopped = hung === null ? null : f.clock - behind;
    return f.clock - behind;
  }
  /** Whether there is something going on that has no need of a sheep in front of it. */
  const busyAir = (f: Frame): boolean => stage === 'hill' && (inBurn(f) || f.cued?.name === 'dunk' || f.line?.key === 'tro.lost' || f.line?.key === 'mumcall.goes');

  function air(f: Frame): void {
    const t = f.still ? 0 : f.passing!;
    arrives(ctx, weather, since(f));
    if (weather === 'rain') {
      rainfall(ctx, t, f.camera);
    } else if (weather === 'wind') {
      gusts(ctx, t);
      const lap = hung ?? t % 11;
      // Not across the best pictures of the chapter, unless it is in one of them.
      if (!f.still && lap < 2.4 && !aloft(f.paco) && !busyAir(f)) drawSheep(ctx, -30 + lap * 300, 86 + Math.sin(lap * 4) * 20, lap * 2.4);
    } else if (weather === 'fog') {
      fog.before(ctx, t, f.camera);
    }
  }

  function vision(f: Frame): void {
    if (!f.vision) return;
    const { of, age } = f.vision;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, age * 2, (3 - age) * 2));
    ctx.fillStyle = 'rgba(50,26,8,0.62)';
    ctx.fillRect(0, 0, W, H);
    ctx.translate(320, 136);
    for (let i = 0; i < 16; i++) {
      ctx.rotate(Math.PI / 8);
      poly(ctx, i % 2 ? 'rgba(255,214,110,0.3)' : 'rgba(255,236,170,0.16)', 0, 0, -26, -380, 26, -380);
      poly(ctx, i % 2 ? 'rgba(255,240,180,0.2)' : 'rgba(255,246,210,0.12)', 0, 0, -26, -380, -8, -380);
    }
    glow(ctx, 0, 0, 150, '255,240,180');
    // A gilt sun such as saints are kept in, its points long and short, each with a side in the light.
    for (let i = 0; i < 24; i++) {
      ctx.rotate(Math.PI / 12);
      const tip = i % 2 ? -106 : -94;
      poly(ctx, '#7c4a24', -9, -72, 0, tip - 4, 9, -72);
      poly(ctx, '#ffe48a', -6, -72, 0, tip, 0, -72);
      poly(ctx, '#d0902e', 6, -72, 0, tip, 0, -72);
    }
    for (const [color, r, by] of [['#7c4a24', 82, 0], ['#c9852c', 80, 0], ['#f3c14e', 78, -1], ['#fff0a8', 74, -2], ['#e0a23c', 73, 0], ['#8a5426', 70, 0], ['#ffe39a', 68, 0], ['#fff0c0', 64, -1], ['#fffae4', 54, -3]] as const) oval(ctx, color, by, by, r);
    if (of === 'steak') drawSteak(ctx, 0, 0, f.still ? 0 : age);
    else if (of === 'cauliflower') mountain(ctx, 0, 46, 2);
    else drawPancetta(ctx, f.still ? 0 : age);
    // Clouds to hold it up: all their shade first, then all of them, then the light on their tops.
    const puffs = [[-104, 62, 17], [-84, 78, 25], [-52, 90, 26], [-16, 97, 27], [22, 95, 28], [58, 86, 26], [88, 74, 23], [108, 60, 15]] as const;
    const drift = (i: number) => (f.still ? 0 : Math.sin(age * 1.4 + i * 1.9) * 2);
    for (const [color, dx, dy, size, flat] of [['#7a4a4e', 0, 0, 2, 0], ['#d89a7c', 0, 0, 0, 0], ['#f6cf9c', -2, -3, -3, 1], ['#fff3d0', -5, -7, -9, 1]] as const) {
      puffs.forEach(([x, y, r], i) => oval(ctx, color, x + dx + drift(i), y + dy, r + size, (r + size) * (flat ? 0.8 : 0.86)));
    }
    // And what glitters, going round.
    for (let i = 0; i < 12; i++) {
      const a = i * 0.5236 + (f.still ? 0 : age * 0.7);
      const [x, y] = [Math.cos(a) * (120 + (i % 3) * 16), Math.sin(a) * (104 + (i % 2) * 14)];
      const r = f.still ? 6 : 2 + Math.round((Math.sin(age * 5 + i * 2.3) + 1) * (1.5 + (i % 3))) * 2;
      slab(ctx, '#ffd96a', x - r, y, r * 2 + 2, 2);
      slab(ctx, '#ffd96a', x, y - r, 2, r * 2 + 2);
      if (r > 3) slab(ctx, '#fffbe4', x - 2, y - 2, 6, 6);
      if (r > 5) for (const [dx, dy, w, h] of [[-r + 2, 0, r * 2 - 2, 2], [0, -r + 2, 2, r * 2 - 2]]) slab(ctx, '#fffbe4', x + dx, y + dy, w, h);
    }
    ctx.restore();
  }

  // Since when his mother has been on the telephone, and the list has been out.
  let called: number | null = null;
  let poured: number | null = null;
  let held: number | null = null;
  function insets(f: Frame): void {
    const line = f.line?.key ?? null;
    if (onThePhone(f.story, line)) {
      called ??= f.clock;
      drawMum(ctx, line, f.speaking === 'mum', f.still && f.speaking !== 'mum' ? 0 : f.clock, f.still ? 9 : f.clock - called);
    } else called = null;
    if (line && atTea(f.story, line)) {
      poured ??= f.clock;
      drawTeatime(ctx, line, f.speaking === 'fisher' || f.speaking === 'captain' ? f.speaking : null, f.still && f.speaking === 'paco' ? 0 : f.clock, f.still ? 9 : f.clock - poured, f.still ? 9 : f.line!.age);
    } else poured = null;
    const of = reading(line);
    if (of !== null) {
      held ??= f.clock;
      drawPromises(ctx, f.story, of, f.still ? 9 : f.clock - held);
    } else held = null;
  }

  let quiet = 0;
  let stood = NaN;
  /** Paints ahead while the picture is not going anywhere, so that a change finds everything ready. */
  function prepare(f: Frame, cam: number): void {
    quiet = cam === stood && !f.paco.walking && !f.vision ? quiet + 1 : 0;
    stood = cam;
    if (quiet < QUIET) return;
    quiet = 0;
    if (nights?.ahead(f)) return;
    for (const [where, by] of ahead(f.story)) {
      if (!here && past(where)) continue;
      const set = baked(where, by);
      if (!bake(set, false)) continue;
      if (set.begun) quiet = QUIET - BREATH;
      return;
    }
  }

  /** The sky over the far layer, painted when a frame first has room for it, and what the last picture was of. */
  const lofts = new Map<string, StaticLayer>();
  let topped: { cam: number; t: number } | null = null;
  /** What is over the top of the picture, `LOFT` rows of it, for a frame that is taller than all of one. */
  function loft(over: Ctx): void {
    over.setTransform(1, 0, 0, 1, 0, 0);
    over.imageSmoothingEnabled = false;
    if (topped && outdoors(stage) && stage !== 'deck') {
      const key = `${farWidth(stage)} ${weather}`;
      let made = lofts.get(key);
      if (!made) {
        const [of, by] = [stage, weather];
        made = createStaticLayer(Math.ceil(farWidth(of) / PIXEL) * PIXEL, LOFT * PIXEL, c => paintLoft(c, of, by));
        made.rebuild(1 / PIXEL);
        lofts.clear();
        lofts.set(key, made);
      }
      over.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
      over.translate(-Math.round((topped.cam * FAR) / PIXEL) * PIXEL, 0);
      made.draw(over);
      if (weather === 'fog') {
        // The fog that lies over the picture lies over this as well, and thins as it goes up.
        over.setTransform(1, 0, 0, 1, 0, 0);
        for (let up = 0; up < 78; up += 6) {
          over.globalAlpha = 1 - up / 78;
          over.drawImage(small, 0, 0, PW, 1, 0, LOFT - up - 6, PW, 6);
        }
        over.globalAlpha = 1;
      }
      if (weather !== 'rain') return;
      over.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, LOFT - PH);
      rainfall(over, topped.t, topped.cam, false);
      return;
    }
    // Indoors, and over a picture of something close to: whatever the top row of it is goes on up, into the dark.
    over.drawImage(small, 0, 0, PW, 1, 0, 0, PW, LOFT);
    const beams = topped && !outdoors(stage) ? [16, 54, 98] : [];
    for (let up = 0, step = 0; up < LOFT; up += 11, step++) {
      over.fillStyle = `rgba(28,18,38,${Math.min(0.72, step * 0.1).toFixed(2)})`;
      over.fillRect(0, LOFT - up - 11, PW, 11);
      // A row of every other pixel, where one shade goes over into the next.
      over.fillStyle = 'rgba(28,18,38,0.12)';
      for (let x = up % 2; x < PW; x += 2) over.fillRect(x, LOFT - up - 11, 1, 1);
    }
    for (const up of beams) {
      over.fillStyle = 'rgba(20,12,28,0.62)';
      over.fillRect(0, LOFT - up - 9, PW, 9);
      over.fillStyle = 'rgba(255,220,170,0.1)';
      over.fillRect(0, LOFT - up - 9, PW, 1);
      over.fillStyle = 'rgba(20,12,28,0.3)';
      over.fillRect(0, LOFT - up, PW, 3);
    }
  }

  function draw(moment: Frame): void {
    // What has not come yet cannot be shown, and what was on show stays until it has.
    if (awaits(moment.story)) return;
    if (here) {
      manor ??= createManor!();
      nights ??= createNights!();
    }
    // Which pose he is in and which way he is turned go with what is being said.
    const f: Frame = { ...moment, paco: { ...moment.paco, ...acting(moment), hat: hatted(moment.story) }, passing: quietly(moment) };
    const swig = swigs(f) ?? drains(f);
    if (swig) f.paco = { ...f.paco, face: 1, act: swig, was: swig, into: 3 };
    // There is the one boot, and it is wherever it is being looked at.
    if (f.paco.held === 'boot') f.paco.boot = false;
    const s = f.story;
    ctx.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
    topped = null;
    if (nights?.show(ctx, f) || unpackingShow(ctx, f)) {
      page.drawImage(small, 0, 0, W, H);
      return;
    }
    const now = stageOf(s);
    // The bridge has a hump, and so has whoever is on it, unless he is being thrown off.
    if (now === 'hill' && f.cued?.name !== 'dunk' && !inBurn(f)) f.paco.y -= rise(f.paco.x, f.paco.y);
    const set = baked(now, s.weather);
    // Whatever is not ready yet is painted for as long as a frame may take, and what was on show stays until it is done.
    // The first picture as well, or a phone can do nothing else for as long as a second.
    for (const began = performance.now(); bake(set); ) if (performance.now() - began > HURRY) return;
    if (set !== shown) quiet = -SETTLED;
    if (shown && stage !== now) turned = null;
    else if (shown && weather !== s.weather) turned = { from: weather, at: f.clock };
    shown = set;
    stage = now;
    weather = s.weather;
    ctx.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
    // The harbour is painted ready while everything stands still for it, and he is seen there once he has run out of the picture.
    if (stage === 'hill' && (hushed(f) || f.line?.key === 'mumcall.goes')) {
      const quay = baked('harbour', weather);
      if (f.line?.key === 'mumcall.goes' && (f.still || f.line.age > AWAY)) {
        while (bake(quay)) if (!f.still) break;
        if (quay.main && quay.far) {
          lay(quay.far, BEHIND * FAR);
          lay(quay.main, BEHIND);
          drawCall(ctx, f.still ? 9 : f.line.age - AWAY, f.clock, f.still);
          air(f);
          page.drawImage(small, 0, 0, W, H);
          return;
        }
      } else bake(quay, false);
    }
    const there = visible(s);
    const says = (who: Speaker) => f.speaking === who;
    const t = f.still ? 0 : f.passing!;
    const outside = outdoors(stage);
    const cam = Math.round(f.camera / PIXEL) * PIXEL;
    if (outside) {
      lay(set.far, cam * FAR);
      glitter(ctx, weather, t, farWidth(stage) * SUN_AT - cam * FAR, HORIZON);
      if (f.line?.key === 'hat.tea') drawTea(ctx, 44, 95, f.still ? 9 : f.line.age, t);
    } else {
      ctx.fillStyle = '#1c1216';
      ctx.fillRect(0, 0, W, H);
    }
    if (peers(f)) {
      glass(ctx, f, t);
      page.drawImage(small, 0, 0, W, H);
      return;
    }
    if (!butcherClose(f) && reading(f.line?.key ?? null) === null && !(f.line && atTea(s, f.line.key))) topped = { cam, t };
    lay(set.main, cam);
    ctx.save();
    ctx.translate(-cam, 0);
    if (stage === 'beach') drawBeach(f, t, says, there);
    else if (stage === 'harbour') drawHarbour(f, t, says, there);
    else if (stage === 'pub') drawPub(ctx, f, weather, t, says);
    else if (stage === 'shop') drawShop(ctx, f, weather, t, says);
    else if (stage === 'square') drawSquare(f, t, says);
    else if (stage === 'hill') drawHill(ctx, f, weather, t, says);
    else if (stage === 'still') drawStill(ctx, f, weather, t, says, LIGHT[weather].sky, notYet);
    else if (stage === 'butcher') drawButcher(ctx, f, weather, t, says);
    else if (stage === 'wreck') drawWreck(ctx, f, weather, t, says);
    else if (stage === 'night') drawLastBeach(ctx, f, t, says, notYet);
    else if (stage === 'deck') drawDeck(ctx, f, weather, t, says, notYet);
    else manor?.draw(ctx, f, t, says);
    ctx.restore();
    // The first morning there is nothing in it at all.
    const blank = stage === 'beach' && !s.count.moans;
    // It opens round him, and for a fish it opens round the two of them.
    const deal = dealing(s, f.line?.key ?? null, f.cued?.name ?? null);
    const heard = deal && (f.line?.key === 'trade.what' || f.line?.key === 'trade.seven' || f.line?.key === 'trade.kettle');
    if (outdoors(stage)) {
      const gone = since(f);
      const lifting = turned?.from === 'fog' && gone < LIFTS;
      // With a troll beside him it opens round the two of them, and as high as the taller, more of it with every step nearer.
      const off = (s.flags.crossed ? BANK : 336) - f.paco.x;
      const beside = stage === 'hill' ? Math.max(0, Math.min(1, (230 - Math.abs(off)) / 100)) : 0;
      const out = weather === 'fog' ? set.murk : lifting ? baked(stage, 'fog').murk : null;
      if (whole(out)) {
        fog.draw(ctx, out, s, t, cam, {
          him: deal ? SEAT + 62 : f.paco.x + beside * Math.max(-55, Math.min(55, off)),
          wide: deal ? 70 : beside * 50,
          high: 1 + beside * 0.45,
          open: lifting ? 1.5 + Math.floor((gone / LIFTS) * 6) * 0.75 : weather === 'fog' && turned ? 1 + Math.floor(Math.max(0, 1 - gone / LIFTS) * 6) * 0.75 : 1 + beside * 0.4,
          blank,
          lifting,
          // As much of her as he is ever going to see on a day like this.
          more: heard ? (c, flat) => {
            const [hx, hy] = [1226, 246 + Math.round(Math.sin(t * 2.2)) * 2];
            // Dark against her own light.
            for (const [r, a] of [[64, 0.16], [48, 0.2], [34, 0.26], [20, 0.4]]) oval(c, `rgba(255,232,170,${a})`, hx, hy, r);
            flat(b => drawCaptain(b, 1250, 299, says('captain'), own(f, 'captain'), 'hold'));
            slab(c, '#3b4f63', hx - 6, hy - 10, 12, 20);
            slab(c, '#ffe6a4', hx - 4, hy - 6, 8, 12);
            slab(c, '#fff6d2', hx - 2, hy - 2, 4, 6);
          } : undefined
        });
      }
    }
    ctx.save();
    ctx.translate(-cam, 0);
    if (stage === 'beach') {
      if (there.includes('empty')) drawCask(ctx, 598, 303, 0.75, '');
      if (there.includes('full')) drawCask(ctx, 698, 303, 0.75, notYet, smudgeOf(s));
    }
    const soaked = f.splash !== null && f.splash < DRIES;
    if (stage === 'square' && aloft(f.paco)) drawAloft(ctx, f.paco.x, f.paco.y, { ...f.paco, hat: !!s.flags.hat, act: actOn(!!s.flags.hat, !!s.flags.pancetta, f.line?.key ?? null, f.cued?.name ?? null), clock: f.still && !f.paco.talking ? 0 : f.clock });
    else if (inTheBox(s, f.line?.key ?? null, f.cued?.name)) drawCaller(ctx, f.still && !f.paco.talking ? { ...f.paco, clock: 0 } : f.paco, f.line?.key ?? null, weatherwise);
    else if (stage === 'square' && f.line?.key.startsWith('throw.hup')) {
      const [x, y] = heldAt(f);
      stamp(ctx, paco({ ...f.paco, face: weather === 'wind' ? 1 : -1, walking: false, talking: false, clock: 0 }, 'stand').canvas, x, y, 36, 78);
    } else if (!s.away && stage !== 'deck' && stage !== 'night' && !manor?.has(f) && !s.dance && !butcherHas(f) && !kissing(f.line?.key ?? null) && !(soaked && f.splash! < DOWNPOUR) && !(stage === 'hill' && inBurn(f))) {
      const out = !!f.line && SHOWN.includes(f.line.key);
      if (out) drawTable(ctx, f.paco.x + f.paco.face * 48, f.paco.y, null);
      if (stage === 'still' && blinded(f)) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cam, 0, W, H);
      }
      const casks = f.paco.casks - (stage === 'still' ? unpacked(f) : 0) - (out || (f.line && INSPECTED.includes(f.line.key) && f.line.key !== 'sail.declare') ? 1 : 0);
      if (stage === 'butcher' && s.flags.hiding) drawHidden(ctx, f);
      else drawPaco(ctx, f.paco.x, f.paco.y, { ...f.paco, casks, clock: f.still && !f.paco.talking ? 0 : f.clock }, f.paco.turn, soaked, outdoors(stage) ? weather : null);
      if (soaked && !f.paco.turn) drip(ctx, f.paco.x, f.paco.y, t);
      if (stage === 'still') drawDram(ctx, f);
      if (stage === 'house') manor?.front(ctx, f, t);
    }
    ctx.restore();
    // The heads in front look up while there is something up there.
    if (stage === 'square' && (f.paco.turn !== 0 || aloft(f.paco))) {
      ctx.save();
      ctx.translate(-Math.round((cam * NEAR) / PIXEL) * PIXEL, 0);
      if (weather === 'fog') fog.front(ctx, blank, c => squareNear(c, nearWidth(stage), true));
      else weatherwise(c => squareNear(c, nearWidth(stage), true));
      ctx.restore();
    } else if (outside && weather === 'fog') {
      fog.front(ctx, blank, c => {
        c.translate(-Math.round((cam * NEAR) / PIXEL) * PIXEL, 0);
        set.near?.draw(c);
      });
    } else if (!s.away && !blinded(f) && !butcherClose(f)) lay(set.near, cam * NEAR);
    if (stage === 'house') manor?.over(ctx, f, t);
    if (stage === 'house') drawGap(ctx, f);
    if (stage === 'square' && weather === 'wind' && (aloft(f.paco) || f.cued?.name === 'throw')) {
      ctx.save();
      ctx.translate(-cam, 0);
      parasol(ctx, 1036, 338, f.still || f.cued?.name !== 'throw' ? 9 : f.cued.age, t);
      ctx.restore();
    }
    // The deck has an evening of its own.
    if (outside && stage !== 'deck') air(f);
    vision(f);
    insets(f);
    nights?.fold(ctx, f, f.paco.x - cam, f.paco.y - 50);
    page.drawImage(small, 0, 0, W, H);
    prepare(f, cam);
  }

  return { draw, loft, toLogical: screen.toLogical };
}

