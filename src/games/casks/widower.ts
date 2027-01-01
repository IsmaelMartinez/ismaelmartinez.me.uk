/** The man at the table by the fire, on the last night: nobody had asked him her name for a long time. Only ever seen sitting down, and only by `lastnight.ts`. */
import { ramp, rgb, Sheet, type Moment, type Paint, type Picture, type Ramp } from './figure';
import { arm, crease, facet, farOf, hand, leg, shoe, tonesOf } from './limbs';
import { draw, drawings, rowsOf, type Drawing } from './puppet';

/* S s d his skin, light to dark; H h x white hair; r R his nose; b brows, which go up in the middle; e an eye, l the white of it. */
const HEAD = rowsOf(`
  .....SSSSSS.......
  ...dSSSSSSSSs.....
  ..hdSSSSSSSSSs....
  .HhdSSSSSSSSSs....
  .HhsSSSSSSSbbS....
  HHhsSSbbSSbSSSb...
  HhxsSbSSSSSSSSS...
  .hxsSSllSSSSlls...
  .ssdSSekSSSSekrr..
  .sdsSddSSSSdSrRRr.
  ..dssSsrrSSSSrrrr.
  ...dssrrHHSSHHrr..
  ...ddsHHHHHHHHHh..
  ....dsHhhHhhHhhx..
  ....ddxhhmmmhhx...
  .....ddsSSSSss....
  ......dddsss......`);
const MOUTHS = [[], rowsOf('....ddxhhMMMhhx... .....ddsMTMss..... ......dddsss......'), rowsOf('....ddxhMMMMMhx... .....ddsMTTMs..... ......ddMMMs......')];
const PAINT: Record<string, Paint> = {
  S: rgb('#f3c3a2'), s: rgb('#d99a7c'), d: rgb('#a86c5a'), r: rgb('#e88f7c'), R: rgb('#ffb09a'), H: rgb('#fffaf0'), h: rgb('#d3cedb'), x: rgb('#918aa4'), b: rgb('#c4bccb'),
  l: rgb('#ffffff'), e: rgb('#5c8cb0'), k: rgb('#2a2036'), m: rgb('#7c3c44'), M: rgb('#5c2434'), T: rgb('#d0645c'), W: rgb('#f6efe2'), w: rgb('#c4bac4'), t: rgb('#2c2434')
};
const SUIT: Ramp = [rgb('#7484a4'), rgb('#4e5a7c'), rgb('#2e3450')];
const TROUSERS: Ramp = [rgb('#66708c'), rgb('#454c68'), rgb('#292c44')];
const SKIN: Ramp = [rgb('#fbd0b0'), rgb('#e2a484'), rgb('#a86c5a')];
const SHOES: Ramp = [rgb('#6c4a4c'), rgb('#4a3038'), rgb('#2a1c28')];
/** How high he sits, in pixels. */
const SEAT = 13;

export function widower(m: Moment): Picture {
  const sheet = new Sheet(m.face);
  const hip = -SEAT;
  const sole = rgb('#1c1420');
  leg(sheet, { hip: [1, hip - 3], knee: [11, hip - 3], foot: [13, hip + 9], cloth: farOf(TROUSERS), w: 6 });
  shoe(sheet, farOf(SHOES), sole, 14, hip + 12);
  leg(sheet, { hip: [-3, hip - 2], knee: [9, hip - 2], foot: [8, hip + 10], cloth: TROUSERS, w: 7, hem: 6 });
  shoe(sheet, SHOES, sole, 9, hip + 13);
  const up = hip - 15 - m.breath;
  const cut = (tone: Paint, ...pts: number[]) => facet(sheet, tone, ...pts.map((v, i) => v + (i % 2 ? up : 0)));
  // What he has his hands round is empty, and has been since about nine.
  const [gx, gy] = [14, up + 9];
  arm(sheet, { from: [5, up + 5], elbow: [8, up + 12], hand: [gx + 1, gy + 1], sleeve: farOf(SUIT), skin: farOf(SKIN), w: 5, grip: 'fist' });
  const j = tonesOf(SUIT);
  sheet.next();
  cut(j[3], 3, 0, 7, 1, 9, 6, 8, 16, 3, 16);
  sheet.next();
  cut(PAINT.W, -1, 0, 6, 0, 7, 5, 6, 12, 0, 12);
  cut(PAINT.w, 0, 8, 6, 7, 6, 12, 0, 12);
  cut(PAINT.t, 3, 1, 6, 1, 6, 4, 5, 12, 3, 12, 3, 4);
  sheet.next();
  // The good suit, for a Tuesday, and a stoop in it.
  cut(j[1], -7, 2, -2, 0, 1, 2, 3, 9, 2, 16, -8, 16, -9, 9);
  cut(j[0], -7, 2, -4, 1, -5, 8, -6, 16, -8, 16, -9, 9);
  cut(j[3], 0, 9, 3, 9, 2, 16, -2, 16, -1, 12);
  cut(j[0], -2, 0, 0, 1, 2, 6, 0, 8, -1, 6, -3, 6);
  crease(sheet, j[3], -3, up + 6, 1, up + 9);
  let rows: string[] = m.mouth ? [...HEAD.slice(0, 14), ...MOUTHS[m.mouth]] : HEAD;
  if (m.blink) rows = rows.map((row, i) => (i === 7 ? row.replace(/l/g, 'S') : i === 8 ? row.replace(/[ek]/g, 'd') : row));
  draw(sheet, PAINT, rows, -7, up - 15);
  // His hat, on his knee, where she would have told him to put it.
  sheet.next();
  const felt = ramp('#6c7490', '#454a68');
  sheet.box(3, hip - 7, 13, 2, felt);
  sheet.box(5, hip - 11, 9, 4, felt);
  sheet.box(5, hip - 8, 9, 1, rgb('#1f1c30'));
  sheet.box(7, hip - 11, 4, 1, rgb('#454a68'));
  sheet.next();
  sheet.box(gx, gy - 7, 5, 9, ramp('#e4f4f6', '#a4c4d0'));
  sheet.box(gx + 1, gy - 6, 3, 6, rgb('#5a6c84'));
  sheet.box(gx + 1, gy, 3, 1, rgb('#d99a3c'));
  sheet.box(gx + 1, gy - 6, 1, 5, rgb('#ffffff'));
  arm(sheet, { from: [-4, up + 5], elbow: [-2, up + 13], hand: [gx - 1, gy + 2], sleeve: SUIT, skin: SKIN, w: 6 });
  hand(sheet, SKIN, gx, gy + 1, 'fist');
  return sheet.finish();
}

/** For the test. */
export const WIDOWER: readonly Drawing[] = drawings(PAINT, HEAD, MOUTHS[1], MOUTHS[2]);
