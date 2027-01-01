/**
 * The donkey: on its four legs in the pub, wet through and at peace with it,
 * and on two when there is a tune. Its head is a drawing, and the rest of it is
 * built over bones: withers, a back that has given up in the middle, a croup,
 * hocks, and a hind foot it is resting.
 */
import { bones, foreleg, hoof, lines, mass, now, round, shadow, show, sway, tones } from './beast';
import type { Ctx } from './brush';
import { mouthAt, rgb, Sheet, type Paint, type Picture } from './figure';
import type { Tones } from './limbs';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';

type Letters = Readonly<Record<string, Paint>>;
type Mouth = 0 | 1 | 2;
type At = readonly [number, number];

/*
 * N M D  his coat, light to dark     h W w v  his muzzle and round his eyes
 * E K    the white and the black of an eye    o  a nostril    m  his mouth
 */
export const DONKEY = `
  ..........NNNNMM......
  .......NNNNNNNMMMM....
  .......NNWWWNNWWWMMM..
  .....NNNWNNWNNWNNWMMM.
  .....NNNlllNllllWMMMD.
  .....NNNWKENWKKEWMMMD.
  .....NNNWKWNWKKWMMMMD.
  ..hhhhNNNNNNNNNMMMMMD.
  .hhhWWWNNNNNNNMMMMMDD.
  WWoWWWoWNNNNNMMMMMDD..
  WWoWWWoWwNNNNMMMMMDD..
  WWWWWWWwwwNNNMMMMDD...
  .wwwwwwwwwvvMMMDDD....`;
export const DONKEY_JAW: Record<Mouth, string> = {
  0: `
  vmwwwwwmmvvMMDD.......
  .vmmmmmwwvvMDD........
  ..vvvvvvvvvDD.........`,
  1: `
  vmmmmmmmmvvMMDD.......
  .mTTTTTTmvvMDD........
  ..wwwwwwvvvMD.........
  ...vvvvvvvDD..........`,
  2: `
  vmmmmmmmmvvMMDD.......
  .mZZZZMMmvvMDD........
  .mMTTTTTmvvMD.........
  ..wZZZwwvvvMD.........
  ...vvvvvvvDD..........`
};
/** His coat, his far side, and the hair that is nearly black. */
export const COAT = tones('#b6b6b6', '#929292', '#6d6d92', '#49496d', '#242449');
export const FAR = tones('#6d6d92', '#6d6d6d', '#49496d', '#494949', '#242449');
export const MANE = tones('#6d6d6d', '#49496d', '#494949', '#242449', '#242424');
const PALE = tones('#f7f0ea', '#dccfd2', '#c6b7c2', '#a294ab', '#80738f');
export const DONKEY_PAINT: Letters = {
  N: COAT[0], M: COAT[1], D: COAT[3], h: rgb('#ffffdb'), W: rgb('#dbdbdb'), w: rgb('#dbb6b6'), v: rgb('#b69292'), l: rgb('#544a62'), E: [255, 253, 246], K: [38, 26, 46],
  o: rgb('#240024'), m: rgb('#7a5260'), T: rgb('#e08d8c'), Z: rgb('#fff6d8')
};
const CROSS = MANE[1];
const INSIDE = rgb('#e3a9a4');
const DIM = rgb('#b77a86');

/** What the donkey makes of what he has just heard. */
export type Bearing = 'easy' | 'up' | 'down' | 'away';

/** One ear, by its root: a leaf with a corner on the outside, dark at the point. */
export function ear(sheet: Sheet, x: number, y: number, how: 'near' | 'far', bearing: Bearing, turn: number): void {
  const [c, near] = [how === 'near' ? COAT : FAR, how === 'near'];
  if (bearing === 'down') {
    if (near) mass(sheet, c[1], [x - 2, y + 2, x + 2, y - 3, x + 8, y - 4, x + 14, y, x + 17, y + 6, x + 13, y + 5, x + 8, y + 5, x + 2, y + 5], [c[0], x - 2, y + 2, x + 2, y - 3, x + 8, y - 4, x + 14, y, x + 12, y, x + 7, y - 2, x + 2, y], [INSIDE, x + 2, y + 2, x + 5, y, x + 10, y + 1, x + 13, y + 5, x + 8, y + 5, x + 3, y + 4], [DIM, x + 2, y + 3, x + 12, y + 3, x + 12, y + 5, x + 3, y + 5], [MANE[1], x + 13, y, x + 18, y, x + 18, y + 7, x + 14, y + 6]);
    else mass(sheet, c[1], [x + 2, y + 4, x - 3, y, x - 9, y + 1, x - 14, y + 6, x - 9, y + 7, x - 3, y + 6], [c[3], x + 2, y + 5, x - 12, y + 4, x - 14, y + 8, x + 2, y + 8], [MANE[1], x - 12, y, x - 16, y, x - 16, y + 9, x - 11, y + 7]);
    return;
  }
  const up = bearing === 'up';
  const [tx, ty] = up ? [near ? 2 : -1, -20] : [near ? 6 + turn : -7, -15 + (near ? 0 : 2)];
  const at = (k: number, off: number): [number, number] => [x + tx * k + off, y + 3 + (ty - 3) * k];
  const leaf = [at(0, -3), at(0.35, -4), at(0.72, -3), at(1, 0), at(1, 1.4), at(0.74, 3), at(0.35, 3), at(0, 3)].flat();
  mass(sheet, c[1], leaf, [c[0], ...[at(0, -4), at(0.35, -5), at(0.72, -4), at(1, -1), at(0.8, -0.6), at(0.35, -2), at(0, -1.6)].flat()], [c[3], ...[at(0, 1.6), at(0.35, 1.4), at(0.8, 1.2), at(1, 3), at(0.6, 5), at(0, 5)].flat()]);
  if (near) mass(sheet, INSIDE, [at(0.12, -1), at(0.4, -2), at(0.74, -1.2), at(0.8, 0.8), at(0.4, 1.4), at(0.12, 1.4)].flat(), [DIM, ...[at(0.1, 0), at(0.4, 0.4), at(0.8, 0.2), at(0.8, 3), at(0.1, 3)].flat()]);
  if (near) sheet.join();
  const tip = [at(0.84, -4), at(1.05, -4), at(1.05, 5), at(0.84, 4)].flat();
  const y0 = Math.round(tip[1]);
  for (let j = Math.round(tip[3]) - 1; j <= y0; j++) for (let i = -6; i < 7; i++) sheet.tint(Math.round(x + tx) + i, j, MANE[i < 1 ? 1 : 3]);
}

interface Head { mouth: Mouth; eyes: 'open' | 'wink' | 'shut'; bearing: Bearing; turn: number }
/** His head by its top left corner, with an ear behind it and one in front. */
export function head(sheet: Sheet, x: number, y: number, { mouth, eyes, bearing, turn }: Head): void {
  const rows = rowsOf(DONKEY);
  if (eyes === 'wink') {
    rows[4] = rows[4].replace('llllW', 'NNNNW');
    rows[5] = rows[5].replace('WKKE', 'NNNN');
    rows[6] = rows[6].replace('WKKW', 'llll');
  } else if (eyes === 'shut') {
    // Two lids, and the line where each of them ends.
    [rows[2], rows[3], rows[4], rows[5], rows[6]] = ['.......NNNNNNNNMMMMM..', '......NNNNNNNNNNNMMM..', '.....NNNNNNNNNNNNMMMD.', '....NNNNlNNNlNNNlMMMD.', '...NNNNNNllNNllllMMMD.'];
  }
  const away = bearing === 'away';
  const side = (r: string[]) => (away ? r.map(q => [...q].reverse().join('')) : r);
  draw(sheet, DONKEY_PAINT, side(rowsOf(DONKEY_JAW[mouth])), x, y + rows.length);
  sheet.join();
  draw(sheet, DONKEY_PAINT, side(rows), x, y);
  // A cheek with a corner to it, in front of what is behind it.
  if (!away) lines(sheet, COAT[3], [x + 14, y + 9, x + 16, y + 7, x + 16, y + 5]);
  const at = away ? x + 7 : x + 19;
  ear(sheet, at + (away ? 2 : 0), y + 1, 'near', away ? 'easy' : bearing, turn);
  // A fringe between them, wet, in three pieces.
  const f = away ? x + 7 : x + 10;
  mass(sheet, MANE[1], [f, y - 3, f + 8, y - 3, f + 9, y + 1, f + 6, y, f + 3, y + 3, f + 2, y, f - 3, y + 2, f - 2, y - 1], [MANE[0], f, y - 3, f + 3, y - 3, f + 1, y - 1, f - 3, y + 3, f - 3, y - 1], [MANE[3], f + 5, y - 2, f + 9, y - 3, f + 9, y + 2, f + 5, y, f + 3, y + 4]);
}

/** It stands up in pieces along his neck, and was cut by somebody who was talking. */
export function mane(sheet: Sheet, [x0, y0]: At, [x1, y1]: At): void {
  const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 4.6));
  const steep = Math.min(1, (x1 - x0) / (y1 - y0));
  const at = (k: number, off: number): At => [x0 + (x1 - x0) * k + off, y0 + (y1 - y0) * k - off * 0.7 * steep];
  const crest: number[] = [];
  for (let i = 0; i < n; i++) crest.push(...at(i / n, 5 - i / n), ...at((i + 0.9) / n, i === n - 1 ? 2 : 6.4 - i / n));
  mass(sheet, MANE[1], [...at(-0.05, 1), ...crest, ...at(1, 0), ...at(0.5, 0), ...at(0, -1)], [MANE[3], ...at(0, 2), ...at(0.5, 1.6), ...at(1, 1), ...at(1, -2), ...at(0, -2)]);
  for (let i = 0; i < n; i++) lines(sheet, MANE[0], [...at((i + 0.15) / n, 4.4), ...at((i + 0.5) / n, 4.6)]);
  for (let i = 1; i < n; i++) lines(sheet, MANE[4], [...at(i / n, 5), ...at((i + 0.3) / n, 2)]);
}

export const tail = (sheet: Sheet, x: number, y: number, turn: number) => {
  bones(sheet, COAT, [[x, y, 3], [x + 3, y + 3, 3], [x + 4 + turn * 0.5, y + 9, 2]]);
  mass(sheet, MANE[1], [x + 3 + turn * 0.5, y + 8, x + 6 + turn * 0.5, y + 8, x + 8 + turn, y + 13, x + 6 + turn, y + 19, x + 4 + turn, y + 15, x + 2 + turn * 0.7, y + 12], [MANE[0], x + 3 + turn * 0.5, y + 8, x + 4 + turn * 0.5, y + 8, x + 4 + turn, y + 14, x + 1 + turn, y + 13], [MANE[3], x + 6 + turn * 0.5, y + 9, x + 9 + turn, y + 13, x + 6 + turn, y + 19]);
};

function standing(mouth: Mouth, nod: number, wag: number, wink: boolean, turn: number, bearing: Bearing): Picture {
  const sheet = new Sheet(1, 84, 76);
  const hy = -41 + nod;
  tail(sheet, 20, -27, wag);
  ear(sheet, bearing === 'down' ? -13 : -9, hy + (bearing === 'down' ? -3 : 1), 'far', bearing === 'away' ? 'easy' : bearing, 0);
  // The far legs, that have his weight on them, and a near one in front.
  bones(sheet, FAR, [[-3, -17, 6], [-3, -10, 5], [-3, -7, 4], [-3, -4, 3], [-3.5, -2, 4]]);
  hoof(sheet, -4, 0, 5);
  bones(sheet, FAR, [[15, -20, 10], [18, -13, 7], [20, -9, 5], [18.5, -5, 3], [18, -2, 4]]);
  hoof(sheet, 17, 0, 5);
  // The near hind one, which he is resting: the hip comes down and the hoof is on its toe.
  bones(sheet, COAT, [[14, -21, 13], [12, -15, 9], [14, -11, 6], [15.5, -9, 5], [13, -5, 3.4], [12, -3, 4]]);
  hoof(sheet, 11, 0, 5, true);
  // The barrel of him: withers, a dip, a croup, and a belly that comes up behind.
  mass(sheet, COAT[1], [-14, -21, -12, -27, -6, -31, -2, -32, 3, -29, 9, -29, 14, -31, 19, -29, 22, -24, 21, -18, 16, -15, 9, -15, -1, -11, -9, -11, -13, -16],
    [COAT[0], -16, -21, -12, -29, -6, -33, -1, -33, 3, -30, 9, -30, 14, -33, 20, -30, 19, -27, 14, -27, 9, -25, 3, -25, -2, -28, -7, -26, -11, -21],
    [COAT[2], 23, -26, 18, -25, 17, -20, 10, -18, 1, -15, -8, -15, -9, -10, 0, -10, 24, -14],
    [COAT[3], 24, -23, 20, -23, 19, -18, 10, -16, 0, -13, -10, -13, -9, -10, 24, -10],
    [PALE[1], -7, -13, 0, -13, 8, -16, 9, -15, 0, -10, -8, -10],
    // The cross that every donkey has.
    [CROSS, -6, -33, -1, -33, -1, -27, -3, -20, -5, -20, -4, -27]);
  lines(sheet, CROSS, [-1, -31, 3, -29], [3, -29, 9, -29], [9, -29, 14, -31]);
  // A shoulder, two ribs and the edge of a haunch.
  lines(sheet, COAT[3], [-1, -21, -3, -16, -6, -14], [5, -24, 4, -20], [8, -23, 7, -19], [11, -26, 9, -22, 9, -17]);
  bones(sheet, COAT, [[-9, -18, 9], [-9, -14, 7], [-9.5, -10, 5], [-9.5, -8, 5.4], [-10, -4, 3.4], [-10.5, -2, 4.4]]);
  sheet.join();
  mass(sheet, COAT[1], [-16, hy + 12, -7, hy + 2, -2, hy + 4, 2, hy + 9, 4, -28, 0, -20, -6, -16, -13, -16, -15, -20],
    [COAT[3], -16, hy + 11, -5, hy + 9, -3, hy + 15, -6, -23, -13, -21, -16, -22],
    [COAT[0], -16, -23, -13, -23, -9, -20, -10, -16, -14, -15, -16, -18],
    [COAT[2], -3, -26, 4, -30, 1, -19, -6, -15, -5, -20]);
  sheet.join();
  lines(sheet, COAT[3], [-8, -22, -7, -18], [1, -22, -3, -16], [-3, -16, -5, -14]);
  lines(sheet, CROSS, [3, -29, 1, -24], [2, -29, 0, -23], [0, -23, -2, -20]);
  hoof(sheet, -11, 0, 5);
  mane(sheet, [-7, hy + 1], [3, -29]);
  head(sheet, bearing === 'away' ? -13 : -24, hy, { mouth, eyes: wink ? 'wink' : 'open', bearing, turn });
  return sheet.finish();
}

const DROP: Letters = { a: rgb('#e4f6fb'), b: rgb('#8cc4dc') };
const DRIP = 'a. ab bb';

/** The donkey: wet through, and at peace with it. */
export function drawDonkey(ctx: Ctx, x: number, y: number, talking: boolean, clock: number, bearing: Bearing = 'easy'): void {
  show(ctx, x, y, `puddle${round(clock, 1.2, 3)}`, () => {
    const sheet = new Sheet(1, 80, 20);
    const ring = round(clock, 1.2, 3);
    for (let j = 0; j < 5; j++) sheet.box(-19 + Math.abs(j - 2) * 4, -2 + j, 44 - Math.abs(j - 2) * 9, 1, rgb(j < 1 ? '#86b4c8' : '#5f93ae'));
    sheet.box(-9 - ring, 1, 5 + ring * 2, 1, rgb('#bfe2ea'));
    sheet.box(12, 0, 6, 1, rgb('#bfe2ea'));
    return sheet.finish();
  });
  const mouth = mouthAt({ talking, clock });
  const [nod, wag, wink, turn] = [now(clock, 1.3, 0.3) ? 1 : 0, sway(clock, 2, 2), bearing === 'away' || (bearing !== 'up' && now(clock, 0.9, 0.8)), now(clock, 0.7, 0.93) ? 2 : 0];
  show(ctx, x, y, ['donkey', mouth, nod, wag, wink, turn, bearing].join(), () => standing(mouth, nod, wag, wink, turn, bearing));
  for (let i = 0; i < 5; i++) {
    const t = (clock * 0.8 + i * 0.37) % 1;
    const [dx, dy] = [[-34, -40], [-14, -22], [6, -18], [22, -20], [-44, -42]][i];
    if (t < 0.8) show(ctx, x + dx, y + dy + t * t * (12 - dy), 'drip', () => {
      const sheet = new Sheet(1, 10, 14);
      draw(sheet, DROP, rowsOf(DRIP), 0, -2);
      return sheet.finish();
    });
  }
}

/* ---- on its hind legs: it leads ---- */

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

/** A hind leg with somebody standing on it: a thigh that comes forward to a knee, a hock behind that, and a straight piece down to `x`, `y`. */
export function hindleg(sheet: Sheet, c: Tones, [hx, hy]: At, [x, y]: At): void {
  const [bx, by] = [x + 4, y - 8];
  const [kx, ky] = joint(hx, hy, bx, by, 7, 8, 1);
  bones(sheet, c, [[hx, hy - 3, 10], [Math.min(kx, hx - 1), Math.max(hy, Math.min(ky, by - 3)), 8], [bx, by, 5], [x + 1.4, y - 4, 3.6], [x + 0.6, y - 2, 4]]);
}

/** Its barrel stood on end, from the hip up: a chest, a stomach it holds in for nobody, and the cross all the way down its back. `s` is how far over the top of it leans, and `leg` where the near one goes. */
export function barrel(sheet: Sheet, hip: number, high: number, s: number, leg: () => void, wide = 1): void {
  const lay = (...pts: number[]) => pts.map((v, i) => (i % 2 ? hip + (v > -13 ? v + 15 : (v + 15) * (high / 32)) : v * wide));
  const at = (x: number, k: number): number => x + s * k;
  mass(sheet, COAT[1], lay(at(-5, 1), -45, at(5, 1), -47, at(10, 0.9), -41, at(12, 0.5), -28, 12, -20, 9, -14, 2, -12, -4, -13, at(-9, 0.2), -19, at(-10, 0.4), -26, at(-7, 0.7), -33, at(-8, 0.95), -39),
    [COAT[2], ...lay(at(6, 1), -47, at(11, 1), -42, at(13, 0.5), -28, 13, -20, 9, -13, 3, -11, 5, -20, at(6, 0.5), -28)],
    [COAT[3], ...lay(at(8, 1), -46, at(12, 1), -42, at(14, 0.5), -28, 13, -19, 9, -13, 7, -12, 9, -20, at(10, 0.5), -29)],
    [PALE[0], ...lay(at(-9, 1), -41, at(-3, 0.95), -40, at(-3, 0.7), -33, at(-5, 0.4), -25, -4, -18, -4, -12, at(-11, 0.3), -20, at(-12, 0.5), -28)],
    [PALE[2], ...lay(at(-3, 0.95), -40, at(-1, 0.7), -33, at(-2, 0.4), -25, 0, -18, 1, -12, -4, -12, -4, -18, at(-5, 0.4), -25, at(-3, 0.7), -33)]);
  lines(sheet, CROSS, lay(at(9, 1), -44, at(11, 0.7), -34, 11, -21));
  if (high > 24) lines(sheet, COAT[3], lay(at(3, 0.7), -33, at(1, 0.65), -30), lay(at(4, 0.6), -29, at(2, 0.55), -26));
  leg();
  sheet.join();
  if (high > 24) lines(sheet, COAT[3], [3, hip - 11, -1, hip - 7], [-1, hip - 7, -1, hip - 3]);
  else lines(sheet, COAT[3], [4, hip - 5, 1, hip - 2]);
}
/** Neck, mane and head on the top of that, whose near shoulder is at `sx`, `sy`. */
export function above(sheet: Sheet, x: number, y: number, [sx, sy]: At): void {
  const h = (v: number) => x + 24 + v;
  mass(sheet, COAT[1], [h(-15), y + 12, h(-6), y + 2, h(-1), y + 4, h(2), y + 9, sx + 6, sy - 5, sx + 2, sy + 3, sx - 9, sy + 2, sx - 11, sy - 3],
    [COAT[3], h(-16), y + 11, h(-4), y + 9, h(-3), y + 15, sx - 7, sy - 5, sx - 12, sy - 4],
    [COAT[2], h(0), y + 5, h(4), y + 9, sx + 7, sy - 5, sx + 2, sy + 3, sx - 2, sy - 1]);
}

function build(p: Upright, mouth: Mouth, wag: number): Picture {
  const sheet = new Sheet(1, 100, 100);
  const s = -p.lean;
  // Where its head is, looking down at whoever it has got hold of.
  const [hx, hy] = [-23 + Math.round(s * 1.2), -66 + Math.max(0, p.lean - 2)];
  const h = (x: number) => x + 24 + hx;
  tail(sheet, 9, -21, wag);
  ear(sheet, h(-9), hy + 1, 'far', 'easy', 0);
  foreleg(sheet, FAR, [-3 + s, -39], p.lead);
  hindleg(sheet, FAR, [0, -20], [p.far[0], -p.far[1]]);
  hoof(sheet, p.far[0], -p.far[1], 5, p.far[1] > 3);
  barrel(sheet, -15, 32, s, () => hindleg(sheet, COAT, [5, -20], [p.near[0], -p.near[1]]));
  above(sheet, hx, hy, [3 + s, -39]);
  sheet.join();
  hoof(sheet, p.near[0], -p.near[1], 5, p.near[1] > 3);
  mane(sheet, [h(-7), hy + 1], [8 + s, -45]);
  head(sheet, hx, hy, { mouth, eyes: p.shut ? 'shut' : 'open', bearing: 'easy', turn: 0 });
  foreleg(sheet, COAT, [3 + s, -39], p.hold);
  return sheet.finish();
}

export function drawUpright(ctx: Ctx, x: number, y: number, p: Upright, talking: boolean, clock: number): void {
  const mouth = mouthAt({ talking, clock });
  const wag = Math.round(Math.sin(clock * 3) * 2);
  shadow(ctx, x, y, 22);
  show(ctx, x, y, JSON.stringify([p, mouth, wag]), () => build(p, mouth, wag));
}

export const DONKEYS: readonly Drawing[] = [...drawings(DONKEY_PAINT, DONKEY, ...Object.values(DONKEY_JAW)), ...drawings(DROP, DRIP)];
