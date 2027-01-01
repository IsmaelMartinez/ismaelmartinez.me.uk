/** The man at the table by the fire, on the last night: nobody had asked him her name for a long time. Only ever seen sitting down, and only by `lastnight.ts`. */
import { ramp, rgb, Sheet, type Moment, type Paint, type Picture, type Ramp } from './figure';
import { arm, crease, facet, farOf, hand, leg, shoe, tonesOf } from './limbs';
import { draw, drawings, rowsOf, type Drawing } from './puppet';

/* S s d his skin, light to dark; H h x white hair; r R his nose; b brows, which go up in the middle; e an eye, l the white of it. */
const HEAD = rowsOf(`
  ....SSSSSSS.....
  ..dSSSSSSSSSs...
  .hhdSSSSSSSSSs..
  HHxsSSSSSSSSSs..
  HHxsSSbbSSbbSs..
  HhxsSSllSSllSs..
  .hssSSekSSekSrr.
  .sdsSddSSSSsrRRr
  ..dssHHHHHHHrrr.
  ..dsHHHhHHhHHH..
  ..ddxhhmmmhhx...
  ..ddsSSSSSSSs...
  ...dddsssss.....
  ....dsssd.......`);
const MOUTHS = [[], rowsOf('..ddxhhMMMhhx... ..ddsSMTTMSSs... ...dddsssss..... ....dsssd.......'), rowsOf('..ddxhMMMMMhx... ..ddsSMTTMSSs... ...ddsMMMss..... ....dsssd.......')];
const PAINT: Record<string, Paint> = {
  S: rgb('#ffdbb6'), s: rgb('#ffb692'), d: rgb('#b66d49'), r: rgb('#ff9292'), R: rgb('#ffb6b6'), H: rgb('#ffffff'), h: rgb('#dbdbdb'), x: rgb('#9292b6'), b: rgb('#b6b6b6'),
  l: rgb('#ffffff'), e: rgb('#5c8cb0'), k: rgb('#2a2036'), m: rgb('#7c3c44'), M: rgb('#5c2434'), T: rgb('#d0645c'), W: rgb('#f6efe2'), w: rgb('#c4bac4'), t: rgb('#2c2434')
};
const SUIT: Ramp = [rgb('#6d6d92'), rgb('#49496d'), rgb('#242449')];
const TROUSERS: Ramp = [rgb('#6d6d92'), rgb('#49496d'), rgb('#242449')];
const SKIN: Ramp = [rgb('#ffdbb6'), rgb('#ffb692'), rgb('#b66d49')];
const SHOES: Ramp = [rgb('#b66d49'), rgb('#6d4949'), rgb('#492424')];
/** How high he sits, in pixels. */
const SEAT = 13;

export function widower(m: Moment): Picture {
  const sheet = new Sheet(m.face);
  const hip = -SEAT;
  const sole = rgb('#1c1420');
  leg(sheet, { hip: [1, hip - 3], knee: [11, hip - 3], foot: [13, hip + 9], cloth: farOf(TROUSERS), w: 5, hem: 4 });
  shoe(sheet, farOf(SHOES), sole, 14, hip + 12);
  leg(sheet, { hip: [-3, hip - 2], knee: [9, hip - 2], foot: [8, hip + 10], cloth: TROUSERS, w: 5, hem: 4 });
  shoe(sheet, SHOES, sole, 9, hip + 13);
  const up = hip - 18 - m.breath;
  // His arms and the glass go by a line below his collar.
  const o = up + 3;
  const cut = (tone: Paint, ...pts: number[]) => facet(sheet, tone, ...pts.map((v, i) => v + (i % 2 ? up : 0)));
  // What he has his hands round is empty, and has been since about nine.
  const [gx, gy] = [14, o + 9];
  arm(sheet, { from: [5, o + 3], elbow: [8, o + 12], hand: [gx + 1, gy + 1], sleeve: farOf(SUIT), skin: farOf(SKIN), w: 4, grip: 'fist' });
  const j = tonesOf(SUIT);
  sheet.next();
  cut(j[3], 2, 1, 8, 1, 8, 8, 6, 19, 2, 19);
  sheet.next();
  cut(PAINT.W, -1, 0, 5, 0, 5, 6, 4, 15, 0, 15);
  cut(PAINT.w, 0, 10, 4, 9, 4, 15, 0, 15);
  cut(PAINT.t, 2, 2, 4, 2, 4, 5, 4, 15, 2, 15, 2, 5);
  sheet.next();
  // The good suit, for a Tuesday: square in the shoulder, in at the waist.
  cut(j[1], -8, 3, -6, 2, -1, 0, 1, 3, 2, 11, 1, 19, -6, 19, -5, 12, -8, 7);
  cut(j[0], -8, 3, -6, 2, -4, 2, -4, 12, -4, 19, -6, 19, -5, 12, -8, 7);
  cut(j[3], -1, 11, 2, 11, 1, 19, -2, 19, -2, 14);
  cut(j[0], -2, 0, 0, 2, 1, 7, -1, 10, -2, 7, -3, 7);
  crease(sheet, j[3], -4, up + 8, 0, up + 11);
  let rows: string[] = m.mouth ? [...HEAD.slice(0, 10), ...MOUTHS[m.mouth]] : HEAD;
  if (m.blink) rows = rows.map((row, i) => (i === 5 ? row.replace(/l/g, 'S') : i === 6 ? row.replace(/[ek]/g, 'd') : row));
  draw(sheet, PAINT, rows, -6, up - 12);
  // His hat, on his knee, where she would have told him to put it.
  sheet.next();
  const felt: Ramp = [rgb('#b6b6db'), rgb('#9292b6'), rgb('#49496d')];
  sheet.box(3, hip - 7, 13, 2, felt);
  sheet.box(5, hip - 11, 9, 4, felt);
  sheet.box(5, hip - 8, 9, 1, rgb('#1f1c30'));
  sheet.box(7, hip - 11, 4, 1, rgb('#49496d'));
  sheet.next();
  sheet.box(gx, gy - 7, 5, 9, ramp('#e4f4f6', '#a4c4d0'));
  sheet.box(gx + 1, gy - 6, 3, 6, rgb('#5a6c84'));
  sheet.box(gx + 1, gy, 3, 1, rgb('#d99a3c'));
  sheet.box(gx + 1, gy - 6, 1, 5, rgb('#ffffff'));
  arm(sheet, { from: [-4, o + 3], elbow: [-2, o + 13], hand: [gx - 1, gy + 2], sleeve: SUIT, skin: SKIN, w: 5 });
  hand(sheet, SKIN, gx, gy + 1, 'fist');
  return sheet.finish();
}

/** For the test. */
export const WIDOWER: readonly Drawing[] = drawings(PAINT, HEAD, MOUTHS[1], MOUTHS[2]);
