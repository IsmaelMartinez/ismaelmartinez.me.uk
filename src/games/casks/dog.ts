/**
 * Àvia Morag's dog, who the house belongs to: his head is a drawing, and the
 * rest of him has a shoulder, a haunch and elbows, and paws one could shake.
 */
import { bones, foreleg, lines, mass, now, round, shadow, show, sway, tones, tuft } from './beast';
import type { Ctx } from './brush';
import { mouthAt, rgb, Sheet, type Paint, type Picture } from './figure';
import type { Tones } from './planes';
import { draw, drawings, rowsOf, type Drawing } from './puppet';

type Mouth = 0 | 1 | 2;

/*
 * B H h  brown, light to dark      W w s  white, and its shade
 * k K    his nose, and the light on it    E  an eye    T M  tongue and mouth
 */
const DOG = `
  .......BHWWWHHH.......
  .....BBHHWWWHHHHh.....
  ....BBHHHWWWHHHHHh....
  ....BHHHHWWWHHHHHHh...
  ...BBhhhHWWWHhhhHHh...
  ...BHWEKHWWWHWEKHHhh..
  ...BHWKKHWWWWWKKHHhh..
  ...HHhddWWWWWWddhHhh..
  ..WWWWWkkKKWWWWWHHhh..
  .WWWWWkkKKKKWWWWWHh...
  WWWWWWKKKKKKWWWWWwh...
  WWWWWWWKKKKWWWWWWws...
  WWsWWWWWmmWWWWWsWws...`;
const DOG_JAW: Record<Mouth, string> = {
  0: `
  WWWWWWmmWmmWWWWWwws...
  wWWWmmWWWWWmmWWWwss...
  .wwWwwwwwwwwwWWwss....
  ..sss.......ssss......`,
  1: `
  WWWWWWmmWmmWWWWWwws...
  wWWWmMMMMMMMmWWWwss...
  .wwWwMTTTTTMwWWwss....
  ..ssswTTTTTwssss......
  ......ssssss..........`,
  2: `
  WWWWWWmmWmmWWWWWwws...
  wWWWmMMMMMMMmWWWwss...
  .wwWMMMMMMMMMWWwss....
  ..ssMMTTTTTMMsss......
  ....wwTTTTTww.........
  ......ssssss..........`
};
const BROWN = tones('#c98d58', '#9b6040', '#83503c', '#6a3b35', '#48282e');
const DIM = tones('#83503c', '#6f4037', '#603633', '#50292f', '#3a2028');
const FUR = tones('#fffaf0', '#efe2d2', '#d8c9c6', '#b9a6b0', '#8f7c92');
const FAR_FUR = tones('#e0d2c8', '#c9b8b8', '#b9a6b0', '#9c889c', '#7a688a');
const EAR = tones('#935a3c', '#74432f', '#5f382e', '#4b2a30', '#35202a');
const RED = tones('#f0685c', '#d9443f', '#b8383f', '#9c2f44', '#6d2036');
const TONGUE = tones('#f8a8a4', '#ec8a8c', '#d86f74', '#c9565c', '#8f3a4a');
const DOG_PAINT: Readonly<Record<string, Paint>> = {
  B: BROWN[0], H: BROWN[1], h: BROWN[3], W: FUR[0], w: rgb('#e2d3cb'), s: FUR[3], k: rgb('#8a7c92'), K: [38, 26, 46], E: [255, 253, 246], d: rgb('#b8605a'),
  m: rgb('#6d4650'), M: rgb('#6b1f33'), T: rgb('#ec8a8c')
};

/** A paw flat on the floor, its toes to the left, `x` being the middle of the leg over it. */
function paw(sheet: Sheet, c: Tones, x: number, y = 0): void {
  mass(sheet, c[1], [x - 5, y + 1, x - 6, y - 1, x - 4, y - 3, x, y - 4, x + 4, y - 3, x + 4, y + 1], [c[0], x - 6, y - 1, x - 4, y - 3, x, y - 4, x + 2, y - 2, x - 5, y - 1], [c[3], x + 2, y - 3, x + 5, y - 3, x + 5, y + 1, x + 1, y + 1]);
  lines(sheet, c[3], [x - 4, y - 1, x - 4, y], [x - 1, y - 1, x - 1, y]);
}
/** A tail with a white end to it, and something to say. */
function tail(sheet: Sheet, x: number, y: number, wag: number, s: 1 | -1 = 1): void {
  const p = (...pts: number[]) => pts.map((v, i) => (i % 2 ? y + v : x + s * v));
  mass(sheet, BROWN[1], p(-2, -3, 4, -4, 8, -7 - wag, 11, -11 - wag, 14, -8 - wag, 11, -3, 6, 0, -2, 1), [BROWN[0], ...p(-2, -3, 4, -4, 8, -7 - wag, 11, -11 - wag, 12, -9 - wag, 8, -4, 4, -2, -2, -1)], [BROWN[3], ...p(-2, 0, 6, -1, 11, -4, 15, -8 - wag, 15, 2, -2, 2)]);
  const tip = wag * 2;
  mass(sheet, FUR[1], p(7, -8 - wag, 7, -14 - tip, 10, -18 - tip, 12, -15 - tip, 14, -16 - tip, 15, -10 - wag, 13, -6 - wag, 11, -9 - wag, 9, -7 - wag), [FUR[0], ...p(7, -8 - wag, 7, -14 - tip, 10, -18 - tip, 11, -14 - tip, 9, -9 - wag)], [FUR[3], ...p(13, -16 - tip, 16, -16 - tip, 15, -5 - wag, 11, -7 - wag)]);
}
const farEar = (sheet: Sheet, x: number, y: number) => mass(sheet, EAR[2], [x + 5, y + 1, x + 1, y + 3, x - 1, y + 9, x, y + 15, x + 3, y + 14, x + 5, y + 8], [EAR[0], x + 5, y + 1, x, y + 3, x - 1, y + 9, x + 1, y + 9, x + 2, y + 5, x + 5, y + 3], [EAR[4], x + 3, y + 6, x + 6, y + 4, x + 5, y + 14, x + 1, y + 16]);
const nearEar = (sheet: Sheet, x: number, y: number) => {
  mass(sheet, EAR[1], [x + 16, y + 1, x + 20, y + 1, x + 24, y + 7, x + 25, y + 14, x + 22, y + 19, x + 19, y + 16, x + 17, y + 8], [EAR[0], x + 16, y, x + 20, y + 1, x + 24, y + 7, x + 22, y + 8, x + 19, y + 4, x + 16, y + 4], [EAR[3], x + 17, y + 6, x + 20, y + 10, x + 22, y + 20, x + 17, y + 18]);
  lines(sheet, EAR[3], [x + 23, y + 10, x + 22, y + 15]);
};
/** His face, both ears and all. */
function head(sheet: Sheet, x: number, y: number, mouth: Mouth, blink: boolean, up: (column: number) => number = () => 0): void {
  farEar(sheet, x, y);
  const rows = rowsOf(DOG);
  if (blink) for (const j of [5, 6]) rows[j] = rows[j].replace(/[EK]/g, 'h');
  draw(sheet, DOG_PAINT, rowsOf(DOG_JAW[mouth]), x, y + rows.length, up);
  sheet.join();
  draw(sheet, DOG_PAINT, rows, x, y, up);
  nearEar(sheet, x, y);
}
/** Whatever hangs in front of him, in points. */
function bib(sheet: Sheet, all: readonly (readonly number[])[]): void {
  for (const [x, y, wide, dx, dy] of all) {
    tuft(sheet, FUR, x, y, wide, dx, dy);
    sheet.join();
  }
}

function sits(mouth: Mouth, sniff: number, wag: number, breath: number, blink: boolean, face: 1 | -1, nose: number): Picture {
  // He alone looks to the right, at Ferran, unless somebody has something in his pocket.
  const sheet = new Sheet(face > 0 ? -1 : 1, 80, 60);
  const b = -breath;
  tail(sheet, 13, -3, wag);
  // The far foreleg, and the back, which comes down from the withers to what he sits on.
  bones(sheet, FAR_FUR, [[-2, -14, 6], [-2.5, -7, 5], [-2, -2, 4]]);
  paw(sheet, FAR_FUR, -3);
  mass(sheet, BROWN[1], [-10, -8, -12, -17, -9, -26, -2, -28 + b, 5, -27 + b, 10, -21, 14, -14, 18, -7, 18, -1, 14, 1, 3, 1, 1, -7, -4, -9],
    [BROWN[0], -3, -29 + b, 5, -28 + b, 11, -21, 15, -14, 19, -7, 16, -8, 12, -14, 7, -20, 1, -24],
    [BROWN[3], -3, -20, 3, -14, 6, -6, 3, 2, -6, 2, -5, -10], [BROWN[2], -1, -22, 4, -16, 8, -10, 6, -6, 3, -14, -3, -20]);
  lines(sheet, BROWN[3], [4, -23, 7, -18], [1, -22, 4, -16]);
  // His haunch, with the knee up beside his elbow, and the long foot a dog sits behind.
  paw(sheet, FUR, 4);
  mass(sheet, FUR[1], [5, 1, 5, -3, 14, -3, 14, 1], [FUR[3], 5, -1, 14, -2, 14, 1, 5, 1]);
  sheet.join();
  mass(sheet, BROWN[1], [2, -7, 5, -12, 10, -14, 15, -11, 18, -5, 17, 0, 12, 0, 9, -3, 4, -4], [BROWN[0], 2, -7, 5, -13, 10, -15, 14, -12, 9, -12, 5, -8, 4, -5], [BROWN[3], 19, -8, 14, -4, 9, -5, 4, -5, 4, -2, 18, 1]);
  // The shoulder over the near foreleg, which is white from there down, and what hangs between them.
  bones(sheet, FUR, [[-7, -15, 8], [-9, -8, 6], [-9.5, -6, 5], [-9.5, -2, 5]]);
  sheet.join();
  bib(sheet, [[-6, -13, 5, 1, 6], [-3, -17, 5, 1, 7]]);
  bib(sheet, [[-13, -20, 6, 1, 9], [-9, -20, 6, 1, 11], [-5, -21, 6, 1, 9]]);
  lines(sheet, FUR[3], [-6, -8, -7, -5]);
  paw(sheet, FUR, -9);
  const [hx, hy] = [-20, -37 + b + sniff];
  // The collar, and the bone that has his name on it.
  mass(sheet, RED[1], [hx + 6, hy + 13, hx + 18, hy + 13, hx + 20, hy + 17, hx + 17, hy + 20, hx + 8, hy + 20], [RED[3], hx + 14, hy + 14, hx + 21, hy + 14, hx + 18, hy + 21, hx + 13, hy + 21]);
  tag(sheet, hx + 8, hy + 19);
  // His nose is up, because Ferran is, or a pocket.
  head(sheet, hx, hy, mouth, blink, column => Math.round(((9 - column) / 6) * nose));
  return sheet.finish();
}
function tag(sheet: Sheet, x: number, y: number): void {
  sheet.next();
  sheet.box(x, y, 4, 3, rgb('#f6cd58'));
  sheet.box(x, y, 2, 1, rgb('#fff0b4'));
  sheet.box(x + 3, y + 1, 1, 2, rgb('#c98f30'));
}

/** `nose` is how far up it is. */
export function drawDog(ctx: Ctx, x: number, y: number, talking: boolean, clock: number, face: 1 | -1 = 1, nose = 1): void {
  shadow(ctx, x, y, 36);
  const mouth = mouthAt({ talking, clock });
  // He sniffs twice, thinks about it, and sniffs again.
  const sniff = talking ? 0 : [0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0][round(clock, 2.4, 12)];
  const [wag, breath, blink] = [sway(clock, talking ? 14 : 9, 2), +now(clock, 1.9, 0.2), now(clock, 1.6, 0.985)];
  show(ctx, x, y, ['dog', mouth, sniff, wag, breath, blink, face, nose].join(), () => sits(mouth, sniff, wag, breath, blink, face, nose));
}

/** Down, with his chin on the floor and his eyes on somebody. */
function lies(mouth: Mouth, wag: number, breath: number, blink: boolean, face: 1 | -1): Picture {
  const sheet = new Sheet(face > 0 ? -1 : 1, 108, 40);
  const b = -breath;
  tail(sheet, 27, -1, wag);
  const fore = (c: Tones, x: number, y: number) => {
    mass(sheet, c[1], [x, y + 1, x - 1, y - 1, x + 2, y - 3, x + 13, y - 3, x + 24, y - 5, x + 25, y + 1], [c[0], x - 1, y - 1, x + 2, y - 3, x + 13, y - 3, x + 24, y - 6, x + 24, y - 3, x + 13, y - 1, x + 1, y - 1], [c[3], x + 5, y, x + 25, y - 2, x + 25, y + 1, x + 4, y + 1]);
    lines(sheet, c[3], [x + 1, y - 1, x + 1, y], [x + 4, y - 1, x + 4, y]);
  };
  fore(FAR_FUR, -38, -1);
  // Down at the withers, up over the ribs, in at the waist, and up again at the hips.
  mass(sheet, BROWN[1], [-14, 1, -15, -8, -9, -14, -2, -16 + b, 6, -15 + b, 12, -13, 18, -14, 24, -12, 29, -6, 29, 1],
    [BROWN[0], -14, -11, -9, -16, -2, -18 + b, 6, -17 + b, 12, -14, 18, -16, 24, -13, 20, -11, 12, -11, 5, -13, -3, -14, -9, -11],
    [BROWN[3], -10, -5, 0, -5, 9, -7, 14, -10, 14, 2, -12, 2]);
  lines(sheet, BROWN[2], [-1, -11, 1, -7], [4, -11, 6, -7]);
  bib(sheet, [[-8, -7, 6, 0, 7], [-3, -6, 6, 1, 5], [2, -6, 6, 1, 5]]);
  // A thigh with the knee forward, and the foot out from under it.
  mass(sheet, FUR[1], [4, 1, 3, -1, 6, -3, 18, -4, 18, 1], [FUR[0], 3, -1, 6, -4, 16, -4, 16, -2, 5, -1], [FUR[3], 8, 0, 18, -1, 18, 1, 8, 1]);
  lines(sheet, FUR[3], [5, -1, 5, 0], [8, -1, 8, 0]);
  mass(sheet, BROWN[1], [10, -4, 12, -10, 17, -14, 23, -12, 28, -6, 28, 1, 17, 1, 15, -2], [BROWN[0], 10, -4, 12, -11, 17, -15, 23, -13, 20, -11, 15, -8, 13, -4], [BROWN[3], 29, -9, 23, -4, 16, -4, 15, 1, 29, 1]);
  // The shoulder, and both paws out in front with the rest of him on top of them.
  mass(sheet, BROWN[1], [-16, 0, -16, -9, -11, -14, -5, -12, -4, -6, -8, -1], [BROWN[0], -17, -9, -11, -15, -5, -13, -9, -10, -14, -6], [BROWN[3], -4, -11, -7, -5, -13, -2, -13, 1, -3, 0]);
  fore(FUR, -34, 0);
  const [hx, hy] = [-32, -20];
  mass(sheet, RED[1], [hx + 16, hy + 8, hx + 23, hy + 6, hx + 25, hy + 11, hx + 24, hy + 16, hx + 17, hy + 18], [RED[3], hx + 21, hy + 12, hx + 26, hy + 10, hx + 25, hy + 17, hx + 18, hy + 19]);
  head(sheet, hx, hy, mouth, blink);
  return sheet.finish();
}
export function drawLying(ctx: Ctx, x: number, y: number, talking: boolean, clock: number, face: 1 | -1): void {
  shadow(ctx, x, y, 52);
  const mouth = mouthAt({ talking, clock });
  const [wag, breath, blink] = [sway(clock, 3, 1), +now(clock, 1.6, 0), now(clock, 1.6, 0.985)];
  show(ctx, x, y, ['lies', mouth, wag, breath, blink, face].join(), () => lies(mouth, wag, breath, blink, face));
}

/** The happiest anybody has ever been in this house: on his back, with all four feet somewhere else. */
function bliss(run: number, breath: number, wag: number): Picture {
  const sheet = new Sheet(1, 100, 48);
  const b = -breath;
  tail(sheet, -21, -1, wag, -1);
  // A paw with nothing under it hangs from its wrist.
  const leg = (x: number, y: number, k: number, c: Tones, white: Tones, fore: boolean) => {
    const a = Math.round(Math.sin(run * (Math.PI / 4) + k) * 3);
    const [px, py] = [x + (fore ? 6 : 4) + a, y - 12 - (a > 1 ? 1 : 0)];
    foreleg(sheet, c, [x, y], [px, py + 2], fore ? -1 : 1, 7, () => {
      mass(sheet, white[1], [px - 2, py - 2, px + 2, py - 4, px + 6, py - 2, px + 7, py + 2, px + 4, py + 3, px + 1, py + 2, px - 2, py + 3], [white[0], px - 2, py - 2, px + 2, py - 5, px + 5, py - 3, px + 1, py - 1, px - 2, py + 1], [white[3], px + 4, py, px + 8, py - 2, px + 7, py + 4, px + 2, py + 4]);
      lines(sheet, white[3], [px + 5, py - 1, px + 4, py + 1]);
    });
  };
  leg(-15, -10, 2, DIM, FAR_FUR, false);
  leg(4, -10, 5, FAR_FUR, FAR_FUR, true);
  // A back that is underneath, ribs, and a stomach with everything in it.
  mass(sheet, BROWN[1], [-25, 1, -28, -5, -24, -11, -17, -13, -10, -14 + b, 0, -16 + b, 8, -14, 14, -7, 12, 1], [BROWN[0], -28, -5, -24, -12, -17, -14, -18, -10, -23, -8, -25, -4], [BROWN[3], -26, 1, -26, -3, -10, -4, 6, -5, 15, -7, 13, 2]);
  mass(sheet, FUR[1], [-20, -9, -16, -14 + b, -9, -16 + b, -2, -18 + b, 5, -16 + b, 11, -11, 9, -6, 5, -8, 2, -4, -2, -7, -6, -4, -10, -7, -14, -5, -17, -8], [FUR[0], -20, -9, -16, -15 + b, -9, -17 + b, -2, -19 + b, 5, -17 + b, 2, -14, -6, -13, -14, -10], [FUR[3], -14, -4, -15, -7, -6, -8, 4, -9, 12, -12, 9, -3]);
  lines(sheet, FUR[3], [-1, -13, 0, -10], [3, -13, 4, -10]);
  leg(-19, -8, 0, BROWN, FUR, false);
  leg(0, -9, 3.4, FUR, FUR, true);
  mass(sheet, RED[1], [8, -14, 13, -16, 17, -9, 17, -2, 12, -1], [RED[3], 10, -8, 18, -8, 17, 0, 11, 0]);
  // The ears go where ears go when nobody holds them.
  mass(sheet, EAR[2], [14, -5, 20, -5, 19, 1, 9, 1, 8, -2], [EAR[4], 9, 0, 20, -2, 19, 1, 9, 1]);
  const rows = [...rowsOf(DOG), ...rowsOf(DOG_JAW[0])].reverse();
  // Shut, and smiling, which upside down is only shut.
  const j = rows.length - 6;
  rows[j] = 'BHhKKhHWWWHhKKhHHhh...'.slice(0, 22);
  rows[j - 1] = rows[j - 1].replace(/K(?=K?H)/g, 'h').replace(/(H[^WM]*)K+/g, '$1h');
  draw(sheet, DOG_PAINT, rows, 11, -17 + b);
  // His tongue has gone out by itself.
  mass(sheet, TONGUE[1], [18, -15 + b, 19, -18 + b, 22, -18 + b, 22, -20 + b, 26, -20 + b, 26, -16 + b, 23, -15 + b], [TONGUE[0], 18, -18 + b, 21, -18 + b, 21, -17 + b, 18, -16 + b], [TONGUE[3], 24, -21 + b, 27, -21 + b, 27, -15 + b, 24, -15 + b]);
  mass(sheet, EAR[1], [27, -5, 32, -5, 36, -2, 39, 1, 27, 1], [EAR[0], 27, -5, 32, -5, 36, -2, 33, -2, 27, -3], [EAR[3], 28, 0, 40, 0, 40, 1, 28, 1]);
  return sheet.finish();
}
export function drawBliss(ctx: Ctx, x: number, y: number, clock: number): void {
  shadow(ctx, x, y, 48);
  const runs = Math.sin(clock * 0.7) > -0.2 ? round(clock, 0.6, 8) : 0;
  const [breath, wag] = [+now(clock, 1.6, 0), sway(clock, 3, 1)];
  show(ctx, x, y, ['bliss', runs, breath, wag].join(), () => bliss(runs, breath, wag));
}

export const DOGS: readonly Drawing[] = drawings(DOG_PAINT, DOG, ...Object.values(DOG_JAW));
