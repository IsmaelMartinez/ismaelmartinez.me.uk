/** The butcher's, as flat as cardboard for now: where everything is and who stands where. */
import { armsOf } from './acting';
import { glow, oval, poly, slab, stroke, type Ctx } from './brush';
import { CALLERS } from './butcher';
import type { Look } from './figure';
import { CAST, drawPaco, passer, person } from './people';
import { H, WIDTH } from './places';
import type { Frame } from './render';
import { LIGHT } from './scene';
import type { Speaker, Story, Weather } from './story';

const WIDE = WIDTH.butcher;
const GROUND = 286;
/** The rail they hang from, the five wooden ones, and the hook to spare. */
const RAIL = 84;
const HAMS = [340, 392, 496, 548, 588] as const;
export const SPARE = 444;
/** Over his head when he is on it, where his words go. */
export const HOOKED = 146;
/** The window. */
const PANE = { x: 108, y: 84, w: 112, h: 92 };

/** One ham: the bone, the rind, and what somebody remembered of the fat. */
function ham(ctx: Ctx, x: number, y: number): void {
  stroke(ctx, '#5d6679', 2, x, RAIL, x, y);
  slab(ctx, '#e8d9b8', x - 3, y, 6, 14);
  oval(ctx, '#6a3a2c', x, y + 40, 21, 32);
  oval(ctx, '#9a5a3c', x - 2, y + 39, 18, 29);
  oval(ctx, '#d9b48a', x - 7, y + 44, 6, 16);
}

/** The room with nobody in it. */
export function butcherRoom(ctx: Ctx): void {
  slab(ctx, '#4a3440', 0, 0, WIDE, GROUND);
  slab(ctx, '#6a4c54', 0, 180, WIDE, GROUND - 180);
  slab(ctx, '#8a7468', 0, GROUND, WIDE, H - GROUND);
  slab(ctx, '#5a4450', 0, GROUND, WIDE, 4);
  // The door, with its bell, and the window beside it.
  slab(ctx, '#3a2028', 14, 122, 72, 164);
  slab(ctx, '#7a3a34', 20, 128, 60, 158);
  oval(ctx, '#f0c04c', 82, 116, 6);
  slab(ctx, '#3a2028', PANE.x - 4, PANE.y - 4, PANE.w + 8, PANE.h + 8);
  // The slate.
  slab(ctx, '#7a4c2c', 240, 84, 66, 70);
  slab(ctx, '#2f3f40', 244, 88, 58, 62);
  for (const y of [98, 110, 124, 136]) slab(ctx, '#a9b8b0', 250, y, 40, 2);
  // The rail.
  slab(ctx, '#7a5a48', 322, RAIL - 6, 540, 6);
  // The counter, the scales on it and the box.
  slab(ctx, '#7a3a34', 590, 224, 172, 62);
  slab(ctx, '#e6e2da', 586, 214, 180, 12);
  slab(ctx, '#8a97a4', 604, 200, 42, 14);
  oval(ctx, '#dfe5ea', 625, 186, 16);
  slab(ctx, '#c23a33', 624, 172, 2, 14);
  slab(ctx, '#7a4c2c', 706, 184, 44, 30);
  slab(ctx, '#2a1a18', 718, 184, 20, 4);
  // The block, the knife in it, and its leaf.
  slab(ctx, '#9b6a44', 782, 244, 62, 46);
  slab(ctx, '#c4926a', 782, 240, 62, 10);
  slab(ctx, '#dfe5ea', 806, 214, 6, 26);
  slab(ctx, '#3a2028', 806, 202, 6, 14);
  oval(ctx, '#58a95c', 834, 234, 6, 4);
}

/** Nothing is nearer than he is but the end of the rail. */
export function butcherNear(_ctx: Ctx): void {}

/** Those who are on a hook, or under something, because the bell went. */
function hung(ctx: Ctx, s: Story, says: (who: Speaker) => boolean, t: number): void {
  const here = (who: (typeof CALLERS)[number]) => s.asked.includes(`ham.${who}`);
  if (here('hamish')) person(ctx, 522, 232, CAST.hamish, { face: -1, clock: t, talking: says('hamish'), arms: 'up' });
  if (here('dolors')) person(ctx, 366, 232, CAST.dolors, { face: 1, clock: t, talking: says('dolors'), arms: 'up' });
  if (here('fisher')) person(ctx, 636, 300, CAST.fisher, { face: -1, clock: t, talking: says('fisher'), sitting: true });
}

/** Whoever is telling a ham about it. */
function caller(ctx: Ctx, f: Frame, says: (who: Speaker) => boolean, t: number): void {
  const { asked } = f.story;
  const who = CALLERS.find(c => !asked.includes(`ham.${c}`));
  if (!who || !(says(who) || f.story.talk?.startsWith('hook') || f.line?.key.startsWith('ham.'))) return;
  const x = { hamish: 518, dolors: 512, fisher: 366, quim: 362 }[who];
  person(ctx, x, 304, CAST[who] as Look, { face: x < SPARE ? 1 : -1, clock: t, talking: says(who), arms: armsOf(who, f) ?? 'down' });
}

/** Everybody, in the light. */
function party(ctx: Ctx, f: Frame, says: (who: Speaker) => boolean, t: number): void {
  for (let i = 0; i < 14; i++) person(ctx, 250 + i * 42, 290 + (i % 2) * 4, passer(i), { face: i % 2 ? 1 : -1, clock: t + i, arms: says('crowd') ? 'up' : 'down' });
  for (const [who, look, x] of [['nuria', CAST.nuria, 126], ['carme', CAST.dolors, 177], ['granny', CAST.granny, 268], ['fisher', CAST.fisher, 330], ['hamish', CAST.hamish, 436], ['dolors', CAST.dolors, 540], ['quim', CAST.quim, 672]] as const) {
    person(ctx, x, 304, look as Look, { face: x < f.paco.x ? 1 : -1, clock: f.still && !says(who) ? 0 : f.clock, talking: says(who), arms: armsOf(who, f) ?? 'down' });
  }
}

/** Whatever moves in it, and whoever has come in. */
export function drawButcher(ctx: Ctx, f: Frame, weather: Weather, t: number, says: (who: Speaker) => boolean): void {
  const s = f.story;
  const { packed, aired, against } = s.flags;
  // The square's own weather.
  LIGHT[weather].sky.forEach((c, i, all) => slab(ctx, c, PANE.x, PANE.y + (i * PANE.h) / all.length, PANE.w, PANE.h / all.length));
  slab(ctx, '#3a2028', PANE.x + PANE.w / 2 - 2, PANE.y, 4, PANE.h);
  for (const x of HAMS) ham(ctx, x, 100);
  stroke(ctx, '#5d6679', 2, SPARE, RAIL, SPARE, 104, SPARE + 5, 108);
  if (!against) {
    glow(ctx, 829, 120, 60, '255,214,130');
    stroke(ctx, '#5d6679', 2, 829, RAIL - 18, 829, 104);
    poly(ctx, '#8b2433', 812, 104, 844, 104, 850, 130, 836, 156, 816, 150, 808, 126);
    poly(ctx, '#e0584f', 814, 108, 842, 108, 846, 130, 834, 150, 818, 146, 812, 126);
    slab(ctx, '#fff0dc', 814, 106, 28, 5);
    slab(ctx, '#fff6dc', 840, 144, 24, 16);
  }
  if (against) person(ctx, 678, 232, CAST.dolors, { face: -1, clock: t, talking: says('carme'), sitting: true });
  else if (aired) party(ctx, f, says, t);
  else {
    hung(ctx, s, says, t);
    if (packed) for (let i = 0; i < 16; i++) person(ctx, 120 + i * 44, 296 + (i % 3) * 3, passer(i), { face: i % 2 ? 1 : -1, clock: 0 });
    else caller(ctx, f, says, t);
    // With the fog at the window there is only the lamp over the steak.
    if (weather === 'fog') slab(ctx, packed ? 'rgba(24,20,40,0.66)' : 'rgba(24,20,40,0.34)', 0, 0, WIDE, H);
  }
}

/** Paco on a hook, being pink. */
export function drawHidden(ctx: Ctx, f: Frame): void {
  drawPaco(ctx, SPARE, 232, { ...f.paco, act: 'armsFolded', walking: false });
  oval(ctx, '#9a5a3c', SPARE, 196, 22, 28);
}
