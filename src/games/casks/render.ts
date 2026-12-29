/** Puts the picture together, once a frame: three baked layers, everybody between them, and the air. */
import { createStaticLayer, hash01, setupHiDpiCanvas, type HiDpiCanvas, type StaticLayer } from '../engine';
import { bunting, at, glow, oval, poly, slab, stroke, washing, words, type Ctx } from './brush';
import { crate, drawTower, placard } from './fiesta';
import { lanterns, posts, thistle } from './beach';
import { boat } from './harbour';
import { stool } from './crew';
import type { LineKey } from './lines/en';
import { bar, fire, floorLight, glare, loaf, outlook, pendulum, plates, sill } from './inside';
import {
  CAST, drawBooth, drawBoots, drawCaptain, drawCask, drawCat, drawCow, drawCrab, drawDog, drawDonkey, drawFisher, drawGull, drawHat, drawLeaving, drawPaco, drawPancetta, drawSheep, drawSteak,
  drawTin, drawTowel, passer, person, stranger, type PacoPose
} from './people';
import { gripOf } from './figure';
import { chambers, dominoes, feast } from './elders';
import { inked, PIXEL, stamp } from './pixels';
import { ENTRY, H, HEADS, PLACE_NAMES, RAISED, STEEPLE, W, WIDTH } from './places';
import { FAR, farWidth, HORIZON, LIGHT, NEAR, nearWidth, paintFar, paintNear, paintPlace, stageWidth, SUN_AT, weathered, type Stage } from './scene';
import { HAT, splashed, spouts, streamer } from './square';
import { SPITE, visible, type Speaker, type Story, type Weather } from './story';
import { afloat, beam, bird, crests, createMist, glitter, gusts, rainfall, rough as roughOf, shore } from './weather';

/** From his feet to over his hair, standing and sitting on the sand. */
const TALL = [92, 68] as const;

export type Vision = 'steak' | 'pancetta';

export interface Frame {
  story: Story;
  paco: PacoPose & { x: number; y: number; turn: number };
  speaking: Speaker | null;
  /** What is being said, and for how many seconds: a picture can go with a line. */
  line: { key: LineKey; age: number } | null;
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
}

export const stageOf = (s: Story): Stage => (s.away ? 'house' : s.place);
export const cameraFor = (stage: Stage, x: number): number => Math.min(stageWidth(stage) - W, Math.max(0, x - W / 2));

/** Up a church, which is a different posture. */
export const aloft = (paco: { x: number; y: number }): boolean => paco.x === STEEPLE[0] && paco.y === STEEPLE[1];

/** Where a speaker's words go: over their head, or in the middle of the picture for nobody's. */
export function mouthOf(who: Speaker, s: Story, paco: { x: number; y: number }, sitting: boolean, camera: number): { x: number; y: number } {
  const stage = stageOf(s);
  if (who === 'title') return { x: camera + W / 2, y: 62 };
  // On the steeple there is no room over his head, so they go beside his feet.
  if (who === 'paco' || who === 'fernando') return aloft(paco) ? { x: paco.x - 150, y: paco.y } : { x: paco.x, y: paco.y - TALL[sitting ? 1 : 0] };
  // Out of the rain, in her booth.
  if (who === 'captain' && s.weather === 'rain') return { x: 1318, y: 188 };
  if (who === 'gull' && s.flags.gullGone && stage === 'square') return { x: 1120, y: 104 };
  if (who === 'gull' && stage === 'square') return { x: 905, y: 74 };
  const head = (s.flags.fed && RAISED.heads[who]) || HEADS[stage][who];
  return head ? { x: head[0], y: head[1] } : { x: camera + W / 2, y: 90 };
}

/** How many pixels of the page's canvas go to a unit: whole ones to a pixel of the picture, and more than most screens have. */
const RATIO = 3;
const PW = W / PIXEL;
const PH = H / PIXEL;

/** So many places in so many weathers are kept painted, and there are so many quiet frames between one layer painted ahead and the next. */
const KEPT = 8;
const QUIET = 6;
/** And so many more after a change, which has enough to do. */
const SETTLED = 20;

interface Baked {
  stage: Stage;
  weather: Weather;
  far: StaticLayer | null;
  main: StaticLayer | null;
  near: StaticLayer | null;
}

const outdoors = (stage: Stage): stage is Exclude<Stage, 'pub' | 'house'> => stage !== 'pub' && stage !== 'house';

/** Where a finished layer is looked at. */
let peek: Ctx | null = null;

/** Paints the next of the layers a picture still wants, and says whether there was one. Nothing is far away indoors, and nothing is near in the house. */
function bake(set: Baked): boolean {
  const { stage, weather } = set;
  const layer = (wide: number, paint: (c: Ctx, s: Stage, w: Weather) => void): StaticLayer => {
    const made = createStaticLayer(Math.ceil(wide / PIXEL) * PIXEL, H, c => {
      paint(c, stage, weather);
      // A canvas only takes notes until somebody looks at it, and would do all the work in the frame that shows it.
      peek ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      peek.drawImage(c.canvas, 0, 0);
      peek.getImageData(0, 0, 1, 1);
    });
    made.rebuild(1 / PIXEL);
    return made;
  };
  if (!set.main) set.main = layer(stageWidth(stage), paintPlace);
  else if (!set.far && outdoors(stage)) set.far = layer(farWidth(stage), paintFar);
  else if (!set.near && stage !== 'house') set.near = layer(nearWidth(stage), paintNear);
  else return false;
  return true;
}

/** What may be wanted next, soonest first: here once he has moaned, the places next door, and the house he does not know is watching. */
function ahead(s: Story): [Stage, Weather][] {
  const next = PLACE_NAMES.filter(p => ENTRY[p][s.place]);
  return [[s.place, s.weather], [s.place, SPITE[s.weather]], ...next.map((p): [Stage, Weather] => [p, s.weather]), ['house', s.weather]];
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
    const key = outdoors(of) ? `${of} ${by}` : of;
    const set = kept.get(key) ?? { stage: of, weather: by, far: null, main: null, near: null };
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

  const mist = createMist(PW, PH);
  const rough = () => roughOf(weather);
  const blow = (t: number, i = 0) => (weather === 'wind' ? 5 + Math.sin(t * 7 + i) * 2.5 : Math.sin(t * 1.4 + i) * 1.2);

  function smoke(c: Ctx, t: number, x: number, y: number, size: number, i: number): void {
    const puffs = weather === 'wind' ? 12 : 8;
    // The side away from the light first, then the light on it.
    for (const lit of [0, 1]) {
      for (let k = 0; k < puffs; k++) {
        const a = (t * 0.16 + k / puffs + i * 0.13) % 1;
        const [px, py] = [x + a * (weather === 'wind' ? 90 : 22) * size + Math.sin(a * 8 + i) * 3, y - a * (weather === 'wind' ? 14 : 44) * size];
        const [rx, ry] = [(3 + Math.sin(a * Math.PI) * 6) * size * (1 - a * 0.55), (2.4 + Math.sin(a * Math.PI) * 4.4) * size * (1 - a * 0.55)];
        oval(c, ['#c3c3d2', '#f3f1ea'][lit], px - lit * rx * 0.3, py - lit * ry * 0.3, rx * (lit ? 0.72 : 1), ry * (lit ? 0.7 : 1));
      }
    }
  }

  /**
   * People with somewhere to be, on the far side of the ground, going along the
   * whole street and out of the picture. Two go each way, half a street apart,
   * so that there are never more than two in a picture, and they do not stop,
   * because whoever stands about on this island is somebody to talk to. When
   * nothing is to move they stand at `rests`, well clear of whatever can be clicked.
   */
  function passers(t: number, still: boolean, y: number, wide: number, rests: readonly number[]): void {
    if (weather === 'fog') return;
    const span = wide + 60;
    for (let i = 0; i < (still ? rests.length : 4); i++) {
      const dir: 1 | -1 = i % 2 ? 1 : -1;
      const k = ((i % 2 ? 0.3 : 0.62) * span + (i >> 1) * (span / 2) + t * (i % 2 ? 13 : 10)) % span;
      const x = still ? rests[i] : dir > 0 ? k - 30 : wide + 30 - k;
      const who = stranger(i);
      const [out, high] = gripOf(who);
      const [bx, by] = [x + dir * out * 2, y - high * 2];
      person(ctx, x, y, who, { face: dir, clock: t, stride: still ? undefined : k * 0.16, arms: weather === 'rain' ? 'hold' : undefined });
      if (weather === 'rain') {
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
    weatherwise(c => {
      if (weather !== 'fog') afloat(c, weather, t, f.still ? 700 : 420 + ((t * 4) % 420));
      posts(c);
      smoke(c, t, 1294, 64, 0.5, 2);
      // The sandcastle's flag.
      stroke(c, '#5d4c3c', 1.2, 425, 266, 425, 248);
      poly(c, '#e8604f', 426, 248, 440 + blow(t) * 0.5, 252 + blow(t, 1) * 0.5, 426, 259);
      poly(c, '#a8364a', 426, 255, 440 + blow(t) * 0.5, 252 + blow(t, 1) * 0.5, 426, 260);
    });
    lanterns(ctx, i => blow(t, i * 0.9) * 1.2, weather !== 'sun');
    if (there.includes('gull') || says('gull')) drawGull(ctx, 895, 214, says('gull'), own(f, 'gull'));
    if (there.includes('thistle')) inked(ctx, 'thistle', Math.floor(t * 12), 964, 296, [36, 66, 36, 6], c => thistle(c, 0, 0, blow(t)));
    if (there.includes('towel')) drawTowel(ctx, 1108, 314, !!f.story.flags.cowGone || risen(f) > 0.55);
    if (there.includes('cow')) {
      if (f.leaving === null) drawCow(ctx, 1112, 310, says('cow'), own(f, 'cow'));
      else drawLeaving(ctx, 1112, 310, risen(f));
    }
    if (there.includes('tin')) drawTin(ctx, 1106, 308);
    if (there.includes('crab')) drawCrab(ctx, 256, 326, t, f.story.items.includes('list') ? 'thistle' : 'bottle');
  }

  function drawHarbour(f: Frame, t: number, says: (who: Speaker) => boolean, there: ReturnType<typeof visible>): void {
    crests(ctx, weather, t, 772, 1160, 188, 230);
    if (weather !== 'sun') beam(ctx, t, 865, 104);
    birds(t, 960, 60);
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
    });
    passers(t, f.still, 295, WIDTH.harbour, [297, 1450, 1590]);
    if (there.includes('gull')) drawGull(ctx, 1127, 214, says('gull'), own(f, 'gull'));
    if (weather === 'rain') drawBooth(ctx, says('captain'), own(f, 'captain'));
    else if (weather !== 'fog') drawCaptain(ctx, 1250, 299, says('captain'), own(f, 'captain'));
    drawFisher(ctx, 902, 300, says('fisher'), own(f, 'fisher'), f.still ? 0 : 1);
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
      for (const x of [740, 1016, 1470]) glow(ctx, x, 214, 46, '255,220,140');
      // The pub is the one place with the lights on and nobody counting.
      for (const [x, w] of [[304, 28], [410, 34], [452, 34]]) slab(ctx, 'rgba(255,190,84,0.3)', x, 228, w, 34);
      glow(ctx, 404, 231, 22, '255,220,140');
    }
  }

  function drawPub(f: Frame, t: number, says: (who: Speaker) => boolean): void {
    // Rain on the window, or whatever he has asked for.
    outlook(ctx, weather, LIGHT[weather].sky, t);
    sill(ctx);
    glare(ctx, f.paco.x);
    fire(ctx, t);
    floorLight(ctx, t, { sun: 'rgba(255,226,150,0.3)', wind: 'rgba(230,226,200,0.17)', rain: null, fog: 'rgba(214,226,230,0.12)' }[weather]);
    // Regulars along the wall, who have not gone home since the speech.
    for (const [x, i] of [[222, 2], [346, 5], [540, 8], [556, 3]] as const) person(ctx, x, 288, passer(i), { face: x < 400 ? 1 : -1, clock: own(f, 'crowd'), arms: 'hold', talking: says('crowd') });
    // Table four.
    // Under it, on purpose, within reach of his clients.
    chambers(ctx, 178, 298, c => person(c, 172, 296, CAST.lawyer, { face: 1, clock: own(f, 'lawyer'), talking: says('lawyer'), sitting: true, arms: 'hold' }));
    person(ctx, 260, 268, passer(9), { face: 1, clock: t, sitting: true });
    person(ctx, 336, 268, passer(6), { face: -1, clock: t, sitting: true });
    person(ctx, 296, 266, CAST.granny, { face: 1, clock: own(f, 'granny'), talking: says('granny'), sitting: true, arms: 'hold' });
    dominoes(ctx, 298, 298);
    drawDonkey(ctx, 512, 298, says('donkey'), own(f, 'donkey'));
    // Behind the bar, the bar, and what is on it.
    person(ctx, 734, 236, CAST.dolors, { face: -1, clock: own(f, 'dolors'), talking: says('dolors'), sitting: true, arms: says('dolors') ? 'hips' : 'hold' });
    bar(ctx);
    loaf(ctx);
    plates(ctx, Math.sin(t * 1.3) * 0.7);
    // Quim and his stool are one thing.
    under(598, 299, 19);
    const seat = stool();
    stamp(ctx, seat.canvas, 596, 298, seat.ox, seat.oy);
    person(ctx, 596, 256, CAST.quim, { face: 1, clock: own(f, 'quim'), talking: says('quim'), sitting: true, arms: 'hold' });
    // The bill, which unrolls as far as the door.
    if (f.bill !== null || f.story.flags.bill) unrolled(f.bill === null ? 1 : Math.min(1, f.bill / 2.2));
  }

  /** The bill: over the edge of the bar, down it and along the floor in waves, with what is left of the roll in front. */
  function unrolled(run: number): void {
    const [ink, dull, paper, lit] = ['#6b4a46', '#dccba4', '#f8eed2', '#fffcf0'];
    const end = Math.round((704 - run * 602) / 2) * 2;
    const print = (i: number, x: number, y: number, along: boolean) => {
      // What it was, and what it cost: every ninth line is a sum, and nobody likes the sums.
      const sum = i % 9 === 8;
      const long = sum ? 6 : 2 + Math.floor(hash01(i, 97) * 3) * 2;
      const color = sum ? '#c9453d' : '#7d6a72';
      if (along) slab(ctx, color, x, y, long, 2);
      else slab(ctx, color, x, y + 6 - long, 2, long);
      if (along) slab(ctx, '#c9453d', x + 10, y, 2, 2);
      else slab(ctx, '#c9453d', x, y + 8, 2, 2);
    };
    // Down the front of the bar.
    slab(ctx, 'rgba(24,10,24,0.34)', 726, 236, 4, 68);
    slab(ctx, ink, 702, 230, 24, 78);
    slab(ctx, paper, 704, 230, 20, 78);
    slab(ctx, lit, 704, 230, 2, 78);
    slab(ctx, dull, 720, 230, 4, 78);
    slab(ctx, lit, 704, 230, 20, 4);
    slab(ctx, dull, 704, 234, 20, 2);
    for (let i = 0; i < 14; i++) print(i, 708, 238 + i * 5, true);
    // Along the floor. Where it has not settled there is shade under it.
    for (let x = end; x < 726; x += 2) {
      const near = Math.min(1, (726 - x) / 40);
      const wave = (q: number) => Math.round((Math.sin(q * 0.052) + Math.sin(q * 0.021 + 1)) * 0.9 * near);
      const y = 304 - wave(x) * 2;
      const slope = wave(x + 4) - wave(x - 4);
      slab(ctx, 'rgba(24,10,24,0.34)', x, 320, 2, 4);
      slab(ctx, ink, x, y - 2, 2, 20);
      slab(ctx, slope > 0 ? dull : slope < 0 ? lit : paper, x, y, 2, 14);
      slab(ctx, lit, x, y, 2, 2);
      slab(ctx, '#c4ab86', x, y + 14, 2, 2);
      const i = (x - 6) / 6;
      if (i % 1 === 0 && x > end + 10 && x < 716) print(i, x, y + 2, false);
    }
    // The roll, thinner the farther it has got.
    const r = 15 - run * 6;
    const y = 320 - r;
    oval(ctx, 'rgba(24,10,24,0.34)', end, 321, r + 5, 3);
    oval(ctx, ink, end, y, r + 2);
    oval(ctx, dull, end, y, r);
    oval(ctx, lit, end - 1, y - 1, r - 2);
    oval(ctx, '#c4ab86', end, y, r - 4);
    oval(ctx, paper, end - 1, y - 1, r - 6);
    slab(ctx, ink, end - 2, y - 1, 2, 2);
  }

  const under = (x: number, y: number, r: number) => oval(ctx, 'rgba(20,10,20,0.3)', x, y, r, r * 0.17);

  function drawSquare(f: Frame, t: number, says: (who: Speaker) => boolean): void {
    const s = f.story;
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
      spouts(c, t);
    });
    // The cat, whose job it is, on the wall that they go by in front of.
    drawCat(ctx, 1286, 236, t);
    passers(t, f.still, 295, WIDTH.square, [463, 1236]);
    if (f.splash !== null && f.splash < 1.1) splashed(ctx, f.splash);
    // The band. One plays a wedding, one a funeral, and one has not noticed.
    // He goes nowhere: his steps are how far he has got through a breath.
    person(ctx, 142, 298, CAST.piper, { face: 1, clock: own(f, 'piper'), talking: says('piper'), arms: 'hold', stride: says('piper') ? undefined : t * 2.6 });
    // One stick up, both down, the other up: a rattle of it, and then a rest in which he thinks about something else.
    person(ctx, 196, 300, CAST.drummer, { face: 1, clock: t, arms: t % 3.2 < 2.2 ? (['hold', 'down', 'up', 'down'] as const)[Math.floor(t * 12) % 4] : 'down' });
    person(ctx, 268, 298, CAST.horn, { face: -1, clock: t, arms: Math.sin(t * 1.7) > 0.3 ? 'up' : 'hold' });
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.45 + i / 3) % 1;
      if (k > 0.05 && k < 0.95) words(ctx, '♪', 176 + i * 26 + Math.sin(k * 7) * 5, 218 - k * 44, 9, ['#7a2f3a', '#2f567a', '#2f6a58'][i]);
    }
    if (weather !== 'fog') {
      const taken = aloft(f.paco);
      if (!taken || !s.flags.gullGone) drawHat(ctx, HAT.x, HAT.y, s.flags.gullGone ? null : { laughing: says('gull'), clock: own(f, 'gull') });
    }
    if (s.flags.gullGone) drawGull(ctx, 1120, 148, says('gull'), own(f, 'gull'));
    person(ctx, 702, 300, CAST.hamish, { face: f.paco.x < 690 ? -1 : 1, clock: own(f, 'hamish'), talking: says('hamish'), arms: f.paco.turn ? 'up' : says('hamish') ? 'down' : 'hips' });
    drawTower(ctx, 932, 300, !!s.flags.fed, says('tower'), own(f, says('nuria') ? 'nuria' : 'tower'), says('nuria'));
    crate(ctx, 825, 299);
    if (!s.flags.fed) {
      placard(ctx, 854, 299);
      words(ctx, 'NO!', 854, 275, 9.5, '#c9453d');
      person(ctx, 825, 285, CAST.nuria, { face: -1, clock: own(f, 'nuria'), talking: says('nuria'), arms: 'fold' });
    }
  }

  function drawHouse(f: Frame, t: number, says: (who: Speaker) => boolean): void {
    pendulum(ctx, t);
    person(ctx, 288, 234, CAST.avia, { face: 1, clock: own(f, 'avia'), talking: says('avia'), sitting: true, arms: 'hold' });
    // What is behind him shows through, and he gives a little light of his own.
    const drift = 226 + Math.sin(t * 1.2) * 3;
    glow(ctx, 490, drift - 44, 62, '150,226,240');
    ctx.save();
    ctx.globalAlpha = 0.88;
    person(ctx, 490, drift, CAST.ferran, { face: -1, clock: own(f, 'ferran'), talking: says('ferran'), sitting: true, arms: 'hold' });
    ctx.restore();
    feast(ctx, t);
    drawDog(ctx, 188, 332, says('dog'), own(f, 'dog'));
  }

  function air(f: Frame): void {
    const t = f.still ? 0 : f.clock;
    if (weather === 'rain') {
      rainfall(ctx, t, f.camera);
    } else if (weather === 'wind') {
      gusts(ctx, t);
      const lap = t % 11;
      if (!f.still && lap < 2.4) drawSheep(ctx, -30 + lap * 300, 86 + Math.sin(lap * 4) * 20, lap * 2.4);
    } else if (weather === 'fog') {
      mist.before(ctx, t, f.camera);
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

  let quiet = 0;
  let stood = NaN;
  /** Paints ahead while the picture is not going anywhere, so that a change finds everything ready. */
  function prepare(f: Frame, cam: number): void {
    quiet = cam === stood && !f.paco.walking && !f.vision ? quiet + 1 : 0;
    stood = cam;
    if (quiet < QUIET) return;
    quiet = 0;
    for (const [where, by] of ahead(f.story)) if (bake(baked(where, by))) return;
  }

  function draw(f: Frame): void {
    const s = f.story;
    const now = stageOf(s);
    const set = baked(now, s.weather);
    // The first picture is painted there and then. After that whatever is not ready yet
    // is painted a layer to a frame, and what was on show stays until it is.
    while (bake(set)) if (shown) return;
    if (set !== shown) quiet = -SETTLED;
    shown = set;
    stage = now;
    weather = s.weather;
    ctx.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
    const there = visible(s);
    const says = (who: Speaker) => f.speaking === who;
    const t = f.still ? 0 : f.clock;
    const outside = outdoors(stage);
    const cam = Math.round(f.camera / PIXEL) * PIXEL;
    if (outside) {
      lay(set.far, cam * FAR);
      glitter(ctx, weather, t, farWidth(stage) * SUN_AT - cam * FAR, HORIZON);
    } else {
      ctx.fillStyle = '#1c1216';
      ctx.fillRect(0, 0, W, H);
    }
    lay(set.main, cam);
    ctx.save();
    ctx.translate(-cam, 0);
    if (stage === 'beach') drawBeach(f, t, says, there);
    else if (stage === 'harbour') drawHarbour(f, t, says, there);
    else if (stage === 'pub') drawPub(f, t, says);
    else if (stage === 'square') drawSquare(f, t, says);
    else drawHouse(f, t, says);
    ctx.restore();
    if (outdoors(stage) && weather === 'fog') mist.over(ctx, stage, t, cam, f.paco.x);
    ctx.save();
    ctx.translate(-cam, 0);
    if (stage === 'beach') {
      if (there.includes('empty')) drawCask(ctx, 598, 303, 0.75, '');
      if (there.includes('full')) drawCask(ctx, 698, 303, 0.75, notYet);
    }
    if (stage !== 'house') drawPaco(ctx, f.paco.x, f.paco.y, f.still && !f.paco.talking ? { ...f.paco, clock: 0 } : f.paco, f.paco.turn, aloft(f.paco));
    ctx.restore();
    lay(set.near, cam * NEAR);
    if (outside) air(f);
    vision(f);
    page.drawImage(small, 0, 0, W, H);
    prepare(f, cam);
  }

  return { draw, toLogical: screen.toLogical };
}

