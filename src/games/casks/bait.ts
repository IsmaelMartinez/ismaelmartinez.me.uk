/** Three small things in the house that somebody has gone to trouble over: a plate laid in a sink, a hand from under a floor, and an arm as long as a table. */
import * as body from './body';
import { mat } from './body';
import { poly, slab, type Ctx } from './brush';
import { bigHand, FROCK, PALM, shine } from './elders';
import type { LineKey } from './lines/en';
import { rgb, Sheet, type Picture } from './figure';
import { heap } from './hosts';
import { PIXEL, stamp } from './pixels';
import { rowsOf } from './puppet';
import { picture } from './tones';

const PLATE = rowsOf(`
  ....kkkkkk....
  ..kkhhwwwwkk..
  .khhwwwwwwwwk.
  .khwwbbbbwwwk.
  khwwbwwwwbwwdk
  khwbwwwwwwbwdk
  khwbwwwwwwbwdk
  khwbwwwwwwbwdk
  khwwbwwwwbwwdk
  .kwwwbbbbwwdk.
  .kwwwwwwwwddk.`);
const CHINA = { k: '#5a4a68', h: '#ffffff', w: '#eef4f8', b: '#7f9cc4', d: '#a9b8cc' };
const PARSLEY = rowsOf(`
  .G.g..
  GGgGg.
  .Ggggd
  ..gd..`);

/** The one plate there is in the sink, which is the cleanest in the house, laid out as if in a window: on a folded napkin, with a sprig. */
export function drawBait(c: Ctx, x: number, y: number): void {
  // The napkin goes over the edge of the stone, in a point.
  poly(c, '#5a4a68', x - 24, y - 2, x + 24, y - 2, x + 24, y + 5, x + 2, y + 20, x - 24, y + 5);
  poly(c, '#fff6e0', x - 22, y, x + 22, y, x + 22, y + 4, x + 2, y + 18, x - 22, y + 4);
  poly(c, '#d8c9c0', x + 6, y, x + 22, y, x + 22, y + 4, x + 2, y + 18);
  poly(c, '#c9453d', x - 22, y + 2, x + 22, y + 2, x + 22, y + 4, x - 22, y + 4);
  picture(c, PLATE, CHINA, x - 14, y - 20);
  picture(c, PARSLEY, { G: '#8fc45a', g: '#4f9444', d: '#2f6438' }, x + 10, y - 6);
}

const FLOUR = mat('#6e5a68 #b8b0bc #f0ebe4 #fffdf8');
const FLOURY = mat('#7c4c44 #b98474 #f0cdb4 #fbe6d4');
/** From below, wiped on an apron first: open for a plate, under a full one, and under an empty one turned a quarter round. */
type Served = 'open' | 'full' | 'empty' | 'turned';
const made = new Map<string, Picture>();
function handed(how: Served): Picture {
  const had = made.get(how);
  if (had) return had;
  const sheet = new Sheet(1, 44, 48);
  body.arm(sheet, { shoulder: [5, 5], elbow: [2, -6], wrist: [-1, -16], sleeve: FLOUR, skin: FLOURY, widths: [8, 6.8, 5.4], to: 0.3 });
  bigHand(sheet, how === 'open' ? 'open' : 'flat', [-1, how === 'open' ? -17 : -18], FLOURY);
  if (how === 'full') heap(sheet, -1, -20, 1);
  else if (how !== 'open') {
    sheet.next();
    const [lit, own, dull, rim] = [rgb('#ffffff'), rgb('#e6edf4'), rgb('#a9b8cc'), rgb('#7f9cc4')];
    const china: body.Mat = [rim, dull, own, lit];
    const on = body.paint(sheet, body.poly([-11, -23], [9, -23], [6, -20], [-8, -20]), china, { flat: 2 });
    body.paint(sheet, body.both(body.poly([-11, -23], [-3, -23], [-5, -20], [-8, -20]), on), china, { flat: 3, patch: true });
    body.paint(sheet, body.both(body.poly([4, -23], [9, -23], [6, -20], [1, -20]), on), china, { flat: 1, patch: true });
    // The pattern goes round with it.
    sheet.box(how === 'empty' ? -7 : 1, -23, 5, 1, rim);
  }
  const all = sheet.finish();
  made.set(how, all);
  return all;
}
/** The corner of the trapdoor up, and what comes out of it, for as long as it takes to be told about it. */
export function drawDelivery(ctx: Ctx, age: number, still: boolean): void {
  const at = still ? 9 : age;
  const [x, y] = [862, 332];
  // The boards of it stood up behind the hole, and somebody's lamp in the hole.
  poly(ctx, '#24141f', 838, 312, 842, 284, 884, 284, 890, 312);
  poly(ctx, '#8a5a48', 842, 310, 845, 287, 881, 287, 886, 310);
  poly(ctx, '#b57c5c', 844, 290, 845, 287, 881, 287, 882, 290);
  poly(ctx, '#5f3a38', 862, 290, 865, 290, 866, 310, 863, 310);
  poly(ctx, '#160c18', 838, 312, 890, 312, 896, 336, 832, 336);
  poly(ctx, '#7a4424', 846, 324, 884, 324, 892, 336, 838, 336);
  poly(ctx, '#d98a3a', 852, 330, 878, 330, 884, 336, 846, 336);
  const how = at < 0.8 ? 'open' : at < 1.3 ? 'full' : at < 2.3 ? 'empty' : 'turned';
  const down = at < 0.35 ? 1 - at / 0.35 : at < 0.8 ? 0 : at < 1.3 ? (at - 0.8) / 0.5 : at < 1.7 ? 1 - (at - 1.3) / 0.4 : 0;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 60, y - 100, 120, 102);
  ctx.clip();
  const it = handed(how);
  stamp(ctx, it.canvas, x, y + Math.round(down * 32) * PIXEL, it.ox, it.oy);
  ctx.restore();
  slab(ctx, '#24141f', 830, 334, 68, 3);
}

const PATTED = 0.55;
/** How much of the way his hand has got, and whether it is up off the other one. */
export function patting(age: number, still: boolean): { reach: number; lifts: boolean } | null {
  if (still) return { reach: 1, lifts: false };
  const at = age - 0.2;
  if (at < 0 || at > 3.2) return null;
  const reach = at < PATTED ? at / PATTED : at < 2.5 ? 1 : 1 - (at - 2.5) / 0.7;
  return { reach: Math.max(0.12, Math.round(reach * 8) / 8), lifts: at > PATTED && at < 2 && Math.floor((at - PATTED) / 0.24) % 3 === 1 };
}
/** Whether the arm is out on the table, line or no line: for the rest of it he has both his own in his lap. */
export const reaches = (line: LineKey | null, age: number, still: boolean): boolean => line === 'ftell.knew' && patting(age, still) !== null;
/** His sleeve, from his own shoulder to a hand a table away. There is no weight in it, so it hangs only a little. */
export function drawPat(ctx: Ctx, [fx, fy]: readonly [number, number], [tx, ty]: readonly [number, number], age: number, still: boolean): void {
  const pat = patting(age, still);
  if (!pat) return;
  const face = tx < fx ? -1 : 1;
  const across = Math.round((Math.abs(tx - fx) * pat.reach) / PIXEL);
  const down = Math.round(((ty - fy) * pat.reach) / PIXEL) - (pat.lifts ? 4 : 0);
  if (across < 10) return;
  const name = `pat ${face} ${across} ${down}`;
  let it = made.get(name);
  if (!it) {
    if (made.size > 40) made.clear();
    const sheet = new Sheet(face, across * 2 + 30, 60);
    body.arm(sheet, { shoulder: [0, -24], elbow: [Math.round(across * 0.45), -24 + Math.round(down * 0.5) + 6], wrist: [across, -24 + down], sleeve: FROCK, skin: PALM, cuff: PALM, grip: 'flat' });
    it = shine(sheet, sheet.finish());
    made.set(name, it);
  }
  ctx.save();
  ctx.globalAlpha = 0.86;
  stamp(ctx, it.canvas, fx, fy + 24 * PIXEL, it.ox, it.oy);
  ctx.restore();
  // It is cold where it has been.
  if (pat.reach === 1 && !pat.lifts) for (const [dx, dy] of [[-10, -12], [2, -16], [12, -10]]) {
    slab(ctx, '#e4f6fb', tx + dx - 2, ty + dy, 6, 2);
    slab(ctx, '#e4f6fb', tx + dx, ty + dy - 2, 2, 6);
  }
}
