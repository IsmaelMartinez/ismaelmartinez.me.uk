/** The saloon of the old ferry, as flat as cardboard for now: where everything is, on a floor that goes down to the right. */
import { drawCrab } from './animals';
import { glow, oval, poly, slab, stroke, type Ctx } from './brush';
import { H, WIDTH } from './places';
import type { Frame } from './render';
import { LIGHT } from './scene';
import type { Speaker, Weather } from './story';

const WIDE = WIDTH.wreck;
/** The boards at the way out, and how far down they have gone at the low end. */
const [HIGH, DROP] = [284, 40];
const ground = (x: number): number => HIGH + (x / WIDE) * DROP;
/** The upper portholes, which have the sky in them. */
const PANES = [282, 330, 378] as const;

/** A table with its cloth, and a cup on it. */
function table(ctx: Ctx, x: number): void {
  const y = ground(x);
  slab(ctx, '#4a2f2c', x - 3, y - 50, 6, 50);
  poly(ctx, '#f4eddc', x - 36, y - 62, x + 36, y - 58, x + 34, y - 40, x - 36, y - 44);
  poly(ctx, '#d8cbb4', x - 36, y - 48, x + 34, y - 44, x + 34, y - 40, x - 36, y - 44);
  slab(ctx, '#dfe5ea', x + 14, y - 70, 10, 8);
}

/** The room with nobody in it. */
export function wreckRoom(ctx: Ctx): void {
  slab(ctx, '#2b3d42', 0, 0, WIDE, H);
  poly(ctx, '#3f5a58', 0, 40, WIDE, 80, WIDE, ground(WIDE), 0, HIGH);
  poly(ctx, '#7a5238', 0, 190, WIDE, 230, WIDE, ground(WIDE), 0, HIGH);
  poly(ctx, '#9a7350', 0, HIGH, WIDE, ground(WIDE), WIDE, H, 0, H);
  poly(ctx, '#5c3f30', 0, HIGH, WIDE, ground(WIDE), WIDE, ground(WIDE) + 4, 0, HIGH + 4);
  // The hatch, and the steps up to it.
  slab(ctx, '#22181c', 18, 96, 76, 100);
  slab(ctx, '#cfe4e8', 26, 104, 60, 70);
  for (let i = 0; i < 5; i++) slab(ctx, '#b08a5c', 24 + i * 2, 194 + i * 19, 62, 6);
  for (const x of [130, 164]) {
    oval(ctx, '#f0e6d4', x, 142, 17);
    oval(ctx, '#d0503c', x, 142, 13);
    oval(ctx, '#3f5a58', x, 142, 7);
  }
  slab(ctx, '#7a4c2c', 190, 122, 56, 60);
  slab(ctx, '#f4eddc', 195, 127, 46, 50);
  for (const y of [136, 146, 156]) slab(ctx, '#8a7468', 201, y, 32, 2);
  for (const x of [286, 356, 426]) table(ctx, x);
  // The bell, the teapot and the roll.
  slab(ctx, '#f0c04c', 270, 226, 18, 8);
  oval(ctx, '#c86a4a', 352, 224, 14, 11);
  slab(ctx, '#c86a4a', 364, 218, 12, 4);
  oval(ctx, '#c99a5c', 427, 232, 13, 7);
  // The other side of the glass has got there first.
  oval(ctx, '#c9a34c', 667, 151, 30);
  oval(ctx, '#d9c08a', 667, 151, 24);
  oval(ctx, '#7a5a48', 660, 150, 6, 5);
  // Whatever was not nailed down.
  for (const [x, y, w, h, c] of [[724, 286, 40, 30, '#8a5638'], [756, 262, 44, 50, '#6a4c54'], [800, 230, 40, 84, '#a86a44'], [740, 244, 34, 20, '#5a7a88'], [806, 200, 26, 32, '#c23a33']] as const) poly(ctx, c, x, y, x + w, y + 5, x + w - 4, y + h, x - 4, y + h - 5);
}

/** Nothing is nearer than he is. */
export function wreckNear(_ctx: Ctx): void {}

/** Whatever moves in it. */
export function drawWreck(ctx: Ctx, f: Frame, weather: Weather, t: number, says: (who: Speaker) => boolean): void {
  const served = f.story.asked.includes('tipped');
  for (const x of PANES) {
    oval(ctx, '#c9a34c', x, 88, 20);
    oval(ctx, LIGHT[weather].sky[2], x, 88, 15);
  }
  if (weather === 'sun') glow(ctx, 330, 110, 80, '255,226,150');
  const [x, y] = served ? [482, 236] : [564, 230];
  if (!served) {
    slab(ctx, '#7a4526', 526, 232, 76, 44);
    slab(ctx, '#a86a3c', 526, 232, 76, 12);
    slab(ctx, '#7a4526', 552, 226, 24, 6);
    slab(ctx, '#f4eddc', 574, 250, 18, 12);
  } else table(ctx, 482);
  drawCrab(ctx, x, y - (says('crab') ? 3 : 0), t, 'bottle');
  poly(ctx, '#fffaf0', x - 26, y - 34, x - 14, y - 34, x - 16, y - 14, x - 24, y - 14);
}

/** The hatch in the side of it, once the beach has been taken off: shut, or with daylight on the steps. */
export function drawHatch(ctx: Ctx, open: boolean): void {
  slab(ctx, '#3a2a2c', 74, 244, 40, 46);
  slab(ctx, open ? '#1a1418' : '#8a5a44', 78, 248, 32, 42);
  slab(ctx, '#b06a3c', 74, 254, 6, 6);
  if (!open) return stroke(ctx, '#dfe5ea', 3, 102, 266, 102, 274);
  // Number Four, in the hinge.
  slab(ctx, '#a3adbb', 78, 254, 10, 4);
}
