/** The donkey on its hind legs, as it is when there is a tune: it leads. */
import { DONKEY, DONKEY_JAW, DONKEY_PAINT, FAR_GREY, GREY, HOOF, lock, shape } from './animals';
import { mouthAt, ramp, rgb, Sheet, type Picture, type Ramp } from './figure';
import { under, type Ctx } from './brush';
import { stamp } from './pixels';
import { draw, joint, rowsOf } from './puppet';

type At = readonly [number, number];

export interface Upright {
  /** Its feet, and how far each is off the ground. */
  near: At;
  far: At;
  /** How far over its partner it is bent. */
  lean: number;
  /** Where its front hooves are, from between its feet. */
  hold: At;
  lead: At;
  /** Its eyes shut, for the slow part. */
  shut?: boolean;
}

const CROSS = rgb('#4d465c');
const MANE = ramp('#5a5268', '#3b344b');

function build(p: Upright, mouth: 0 | 1 | 2, tail: number): Picture {
  const sheet = new Sheet(1, 100, 100);
  const s = -p.lean;
  const hoof = (x: number, y: number) => {
    sheet.join();
    sheet.next();
    sheet.box(Math.round(x) - 3, Math.round(y) - 3, 6, 3, HOOF);
  };
  const leg = (c: Ramp, hx: number, [x, up]: At) => {
    const [kx, ky] = joint(hx, -17, x, -3 - up, 8, 8, -1);
    sheet.limb(6, c, hx, -17, kx, ky);
    sheet.limb(4, c, kx, ky, x, -3 - up);
    hoof(x, 1 - up);
  };
  const arm = (c: Ramp, x: number, y: number, [hx, hy]: At) => {
    const [ex, ey] = joint(x, y, hx, hy, 9, 9, -1);
    sheet.limb(5, c, x, y, ex, ey);
    sheet.limb(4, c, ex, ey, hx, hy);
    hoof(hx - 1, hy + 2);
  };
  sheet.limb(2, GREY, 9, -18, 15, -14, 16 + tail, -8);
  lock(sheet, ramp('#4a4356', '#332d42'), 14 + tail, -9, 7, tail, 4);
  arm(FAR_GREY, -3 + s, -38, p.lead);
  leg(FAR_GREY, 0, p.far);
  leg(GREY, 5, p.near);
  // Its barrel stood on end, pale down the front.
  sheet.next();
  shape(sheet, GREY[1], -4, -14, -8 + s * 0.3, -22, -8 + s * 0.8, -34, -5 + s, -44, 5 + s, -45, 10 + s * 0.8, -36, 12 + s * 0.3, -24, 10, -15, 4, -12);
  shape(sheet, GREY[2], 6, -13, 8 + s * 0.4, -26, 6 + s, -44, 10 + s * 0.8, -36, 12 + s * 0.3, -24, 10, -15);
  shape(sheet, DONKEY_PAINT.W, -4, -15, -7 + s * 0.3, -22, -7 + s * 0.8, -33, -4 + s, -39, -2 + s * 0.8, -30, -1 + s * 0.3, -20);
  shape(sheet, DONKEY_PAINT.w, -2, -14, -1 + s * 0.3, -21, -3 + s * 0.8, -34, 1 + s * 0.5, -26, 2, -15);
  shape(sheet, CROSS, 7 + s, -43, 11 + s * 0.8, -34, 12 + s * 0.3, -24, 9 + s * 0.4, -26, 8 + s * 0.8, -36);
  // Neck, ears and head, looking down at whoever it has got hold of.
  const [hx, hy] = [-23 + Math.round(s * 1.2), -66 + Math.max(0, p.lean - 2)];
  const at = (x: number) => x + 24 + hx;
  sheet.next();
  shape(sheet, FAR_GREY, at(-10), hy + 2, at(-14), hy - 5, at(-15), hy - 11, at(-13), hy - 13, at(-9), hy - 9, at(-6), hy - 3, at(-5), hy + 2);
  sheet.next();
  shape(sheet, GREY[1], at(-13), hy + 13, at(-5), hy + 3, at(0), hy + 8, 7 + s, -40, -5 + s, -38);
  for (let i = 0; i < 5; i++) lock(sheet, MANE, at(-5) + i * 1.8, hy + 1 + i * 4, 7, 3, 4);
  const rows = rowsOf(DONKEY);
  if (p.shut) {
    rows[4] = rows[4].replace('lll', 'NNN').replace('llllW', 'NNNNW');
    rows[5] = rows[5].replace('KE', 'NN').replace('WKKE', 'NNNN');
    rows[6] = rows[6].replace('WK', 'll').replace('WKKW', 'llll');
  }
  draw(sheet, DONKEY_PAINT, rowsOf(DONKEY_JAW[mouth]), hx, hy + rows.length);
  sheet.join();
  draw(sheet, DONKEY_PAINT, rows, hx, hy);
  sheet.next();
  shape(sheet, GREY, at(-6), hy + 3, at(-6), hy - 4, at(-2), hy - 11, at(1), hy - 13, at(3), hy - 10, at(1), hy - 3, at(-1), hy + 3);
  shape(sheet, rgb('#e3a9a4'), at(-4), hy + 1, at(-4), hy - 3, at(0), hy - 10, at(1), hy - 9, at(-1), hy - 3, at(-2), hy + 1);
  for (const [x, long] of [[-9, 4], [-13, 4], [-6, 5]]) lock(sheet, MANE, at(x), hy - 2, long, -1, 4);
  arm(GREY, 3 + s, -38, p.hold);
  return sheet.finish();
}

const kept = new Map<string, Picture>();
export function drawUpright(ctx: Ctx, x: number, y: number, p: Upright, talking: boolean, clock: number): void {
  const mouth = mouthAt({ talking, clock });
  const tail = Math.round(Math.sin(clock * 3) * 2);
  const key = JSON.stringify([p, mouth, tail]);
  let picture = kept.get(key);
  if (!picture) {
    if (kept.size > 60) kept.clear();
    kept.set(key, (picture = build(p, mouth, tail)));
  }
  under(ctx, x, y, 22);
  stamp(ctx, picture.canvas, x, y, picture.ox, picture.oy);
}
