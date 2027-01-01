/** The man at the table by the fire, on the last night: nobody had asked him her name for a long time. Only ever seen sitting down, and only by `lastnight.ts`. */
import * as body from './body';
import { mat } from './body';
import { ramp, rgb, Sheet, type Moment, type Paint, type Picture } from './figure';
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
const SUIT = mat('#171b30 #2e3450 #4e5a7c #7484a4');
const TROUSERS = mat('#17192c #292c44 #454c68 #66708c');
const SKIN = mat('#6b382c #a86c5a #e2a484 #fbd0b0');
const SHOES = mat('#1c1420 #2a1c28 #4a3038 #6c4a4c');
const TIE = mat('#0e0a12 #1a1622 #2c2434 #4a4258');
/** How high he sits, in pixels. */
const SEAT = 13;

export function widower(m: Moment): Picture {
  const sheet = new Sheet(m.face);
  const hip = -SEAT;
  body.leg(sheet, { hip: [1, hip - 3], knee: [12, hip - 3], ankle: [13, -3], cloth: TROUSERS, widths: [6.4, 5.2, 4.4], far: true });
  body.shoe(sheet, 'flat', 13, -1, SHOES, true);
  body.leg(sheet, { hip: [-3, hip - 1], knee: [9, hip - 1], ankle: [8, -2], cloth: TROUSERS, widths: [7.4, 6, 4.8] });
  body.shoe(sheet, 'flat', 8, 0, SHOES);
  const up = hip - 15 - m.breath;
  // What he has his hands round is empty, and has been since about nine.
  const [gx, gy] = [14, up + 9];
  body.arm(sheet, { shoulder: [5, up + 4], elbow: [8, up + 12], wrist: [gx + 1, gy + 1], sleeve: SUIT, skin: SKIN, widths: [5.4, 4.8, 4.2], cuff: body.WHITE, grip: 'fist', far: true });
  body.neck(sheet, [1, up - 1], SKIN);
  // The good suit, for a Tuesday, and a stoop in it.
  const t: body.Torso = { top: [1, up], hem: [-2, hip + 1], sh: 8, waist: 6.6, low: 7, hunch: 2 };
  const coat = body.torso(sheet, t, SUIT);
  body.front(sheet, coat, t, body.WHITE, { fx: 2, top: 2.8, low: 0.8, bottom: up + 11, lapel: SUIT });
  body.paint(sheet, body.poly([2, up + 1], [4, up + 1], [3.6, up + 9], [2.6, up + 10], [1.8, up + 9]), TIE, { flat: 2, patch: true });
  body.line(sheet, SUIT, 1, [-4, up + 6], [0, up + 10], coat);
  body.dots(sheet, SUIT, 3, [[0, up + 13]], coat);
  body.collar(sheet, [1, up], body.WHITE);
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
  body.arm(sheet, { shoulder: [-4, up + 4], elbow: [-2, up + 13], wrist: [gx - 1, gy + 2], sleeve: SUIT, skin: SKIN, widths: [6.2, 5.6, 4.6], cuff: body.WHITE });
  body.hand(sheet, 'fist', [gx, gy + 1], SKIN);
  return sheet.finish();
}

/** For the test. */
export const WIDOWER: readonly Drawing[] = drawings(PAINT, HEAD, MOUTHS[1], MOUTHS[2]);
