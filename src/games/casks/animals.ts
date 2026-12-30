/**
 * Everybody with more legs than a person, or fewer, and the things that lie
 * about. As with Paco, a head is a drawing, a pixel at a time, and what moves is
 * posed round it. They all look to the left, which is where he comes from.
 */
import { slab, under, words, type Ctx } from './brush';
import { mouthAt, ramp, rgb, Sheet, towards, DUSK, SUN, type Paint, type Picture, type Ramp } from './figure';
import { draw, drawings, rowsOf, type Drawing } from './puppet';
import { PIXEL, stamp } from './pixels';

type Letters = Readonly<Record<string, Paint>>;
type Mouth = 0 | 1 | 2;

const kept = new Map<string, Picture>();

/** Puts a picture where it stands, made the first time it is wanted. */
function show(ctx: Ctx, x: number, y: number, key: string, make: () => Picture, turn = 0): void {
  let picture = kept.get(key);
  if (!picture) {
    if (kept.size > 500) kept.clear();
    kept.set(key, (picture = make()));
  }
  stamp(ctx, picture.canvas, x, y, picture.ox, picture.oy, turn);
}

/** Which of `n` steps something that comes round every `long` seconds has got to. */
const round = (clock: number, long: number, n: number): number => Math.floor((((clock / long) % 1) + 1) * n) % n;
/** From -`most` to `most` and back, in whole pixels. */
const sway = (clock: number, pace: number, most: number): number => Math.round(Math.sin(clock * pace) * most);
const now = (clock: number, pace: number, past: number): boolean => Math.sin(clock * pace) > past;

/** Any shape with corners, its points in pixels. */
export function shape(sheet: Sheet, c: Ramp | Paint, ...pts: number[]): void {
  const ys = pts.filter((_, i) => i % 2);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
    const cross: number[] = [];
    for (let i = 0; i < pts.length; i += 2) {
      const [x0, y0, x1, y1] = [pts[i], pts[i + 1], pts[(i + 2) % pts.length], pts[(i + 3) % pts.length]];
      if (y0 <= y + 0.5 !== y1 <= y + 0.5) cross.push(x0 + ((y + 0.5 - y0) / (y1 - y0)) * (x1 - x0));
    }
    cross.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cross.length; i += 2) for (let x = Math.ceil(cross[i] - 0.5); x < Math.ceil(cross[i + 1] - 0.5); x++) sheet.dot(x, y, c);
  }
}

/** A lock of hair that hangs to a point, its light side and its dark one in it. */
export function lock(sheet: Sheet, c: Ramp, x: number, y: number, long: number, lean: number, wide = 4): void {
  sheet.next();
  for (let j = 0; j < long; j++) {
    const k = j / long;
    const w = Math.max(1, Math.round(wide * (k < 0.5 ? 1 : 2 - k * 2)));
    const left = Math.round(x + lean * k * k + (wide - w) / 2);
    for (let i = 0; i < w; i++) sheet.dot(left + i, y + j, w > 1 && i === w - 1 ? c[2] : i === 0 && k < 0.62 ? c[0] : c[1]);
  }
}

/*
 * L G g e  her hair, light to dark     P p q  her muzzle, light to dark
 * X x      her glasses, and the sky in them    n  a nostril    m M T  her mouth
 */
export const COW = `
  ........LG..GL.........
  .....LLGGLLGGGLGg......
  ...LLGGgLLGgLGGGgGg....
  ..LLGGgLLGGgLLGGggGGg..
  ..LGGgLLGGgLLGGgLGgGgg.
  .LLGgLLGGggLGGggLGGgGg.
  .LGGgLGGggLLGGgLLGGggge
  .LGgLLGGgLLGGggLGGgGGge
  .GGgLGGggLGGggLLGgGGgge
  .GgXXGgXXLGgXXXGgXXGgge
  .gXXxXXXXLGgXXxXXXXXgge
  .gXxXXXXXGgeXxXXXXXXge.
  ..gXXXXXXPPPXXXXXXXgge.
  ..egXXXXPPPPpXXXXXggee.
  ...eGLPPPPPPPPpppGgge..
  ....PPPPPPPPPPPppqge...
  ...PPnnPPPPPPnnpppqe...
  ...PPnnPPPPPPnnpppq....
  ...PPPPPPPPPPPppppq....`;
export const JAW: Record<Mouth, string> = {
  0: `
  ....PmmmmmmmmmmmppqL...
  ....pPPPPPPPPPpppqg....
  ......ppppppppqqgg.....`,
  1: `
  ....PmMMMMMMMMmmppqL...
  ....pmTTTTTTTmpppqg....
  .....pPPPPPPpppqqgg....
  .......pppppqqq........`,
  2: `
  ....PmMMMMMMMMmmppqL...
  ....pMMMMMMMMMmpppqg...
  .....mTTTTTTTmpppqqg...
  .....pPPPPPPpppqqgg....
  .......pppppqqq........`
};
export const GINGER: Ramp = [rgb('#e08a45'), rgb('#bd6230'), rgb('#8b3f28')];
export const RUST: Ramp = [rgb('#c26a34'), rgb('#9c4a28'), rgb('#6f2f27')];
export const COW_PAINT: Letters = {
  L: rgb('#ec9a50'), G: GINGER[1], g: rgb('#963f27'), e: rgb('#672a27'), P: rgb('#f8cdb0'), p: rgb('#e0a08c'), q: rgb('#b46d6e'), n: rgb('#6d3340'),
  X: rgb('#231d33'), x: rgb('#8fb4d8'), m: rgb('#7c3a42'), M: rgb('#4f1a30'), T: rgb('#e2817f'), E: [255, 253, 246], K: rgb('#231d33')
};
/** The locks the sun is on, and the ones under them. */
export const BACK: Ramp = [rgb('#ffb868'), rgb('#dd8340'), rgb('#a94f2c')];
export const LOCKS: Ramp = [rgb('#dd8340'), rgb('#b55a2e'), rgb('#7f3828')];
export const HORN: Ramp = [rgb('#fff6dc'), rgb('#e8d3a4'), rgb('#b08f6c')];
export const HORN_TIP: Ramp = ramp('#6d5648', '#4d3a3c');
export const HOOF = ramp('#4c3a3c', '#33262e');

/** What the glasses were for: eyes that have seen a great deal of weather. In place of the rows of COW from the ninth. */
const COW_EYES = rowsOf(`
  .GgGGGgGGLGgGGGgGGGgge
  .gGgGGggGLGgGgGGgGGgge
  .gGmmmmmGGgemmmmmGGge.
  ..gGEKKGGPPPGEKKGGgge.
  ..egGGGGPPPPpGGGGggee.`);
/** Lying down; up behind, as cows do it, and still on her knees in front; and up. */
export type Got = 0 | 1 | 2;

function cow(mouth: Mouth, chew: number, breath: number, tail: number, ear: boolean, got: Got = 0, glasses: 'on' | 'folded' | 'away' = 'on', face: 1 | -1 = 1): Picture {
  const sheet = new Sheet(face, 110, 84);
  const lift = (x: number) => (got === 2 ? 14 : got === 1 ? Math.round(Math.min(1, Math.max(0, (x + 14) / 30)) * 13) : 0);
  const bulk = (c: Ramp | Paint, ...pts: number[]) => shape(sheet, c, ...pts.map((v, i) => (i % 2 ? v - lift(pts[i - 1]) : v)));
  if (got) {
    const leg = (c: Ramp, x: number, top: number) => {
      sheet.limb(6, c, x, top, x + 1, -8);
      sheet.limb(4, c, x + 1, -8, x, -3);
      sheet.join();
      sheet.next();
      sheet.box(x - 3, -2, 6, 3, HOOF);
    };
    leg(RUST, 17, -16);
    leg(GINGER, 24, -16);
    if (got === 2) {
      leg(RUST, -5, -16);
      leg(GINGER, -11, -16);
    }
  }
  // The tail, which has a life of its own.
  sheet.limb(3, RUST, 26, -20 - lift(26), 32, -18 - lift(26), 34 + tail, -11 - lift(26));
  lock(sheet, RUST, 32 + tail, -12 - lift(26), 10, tail * 2, 5);
  const back = -26 - breath;
  sheet.next();
  bulk(GINGER[1], -15, -4, -15, -20, -2, back + 1, 4, back - 1, 13, back + 1, 19, back + 3, 25, -20, 29, -14, 30, -6, 27, -2, -8, -2);
  bulk(GINGER[2], -14, -2, -10, -9, 22, -10, 28, -16, 30, -11, 29, -2);
  // Her coat, in long locks that part along her back, no two of a length.
  for (const [x, y, long, lean, wide] of [
    [-14, -15, 10, -1, 5], [-9, -14, 11, 1, 4], [-5, -13, 10, -2, 5], [1, -13, 9, -2, 5], [6, -14, 10, 1, 4], [11, -13, 9, -1, 5], [17, -14, 10, 2, 5], [22, -15, 11, 1, 5], [25, -17, 9, 3, 5],
    [-1, back + 1, 14, -2, 6], [19, back + 4, 12, 4, 5], [4, back, 12, -2, 6], [15, back + 2, 14, 3, 5], [9, back, 15, 1, 6]
  ]) {
    lock(sheet, y < -19 ? BACK : LOCKS, x, y - lift(x), long, lean * 1.5, wide);
    sheet.join();
  }
  // Knees under her, as cows do it.
  if (!got) {
    sheet.limb(6, GINGER, 22, -7, 14, -4);
    sheet.limb(5, GINGER, 14, -4, 9, -3);
    sheet.join();
    sheet.next();
    sheet.box(3, -4, 5, 4, HOOF);
  }
  if (got < 2) {
    sheet.limb(6, RUST, -4, -7, -13, -4);
    sheet.limb(6, GINGER, -8, -6, -20, -4);
    sheet.next();
    sheet.box(-27, -6, 5, 5, HOOF);
    sheet.dot(-25, -2, rgb('#1d1722'));
  }

  const top = -38 - breath - (got === 2 ? 14 : got ? 1 : 0);
  // Horns first out and then up, and black at the ends.
  for (const s of [-1, 1]) {
    const x = (dx: number) => -10 + s * dx;
    sheet.limb(4, HORN, x(8), top + 7, x(15), top + 7);
    sheet.limb(3, HORN, x(15), top + 7, x(20), top + 4, x(22), top);
    sheet.join();
    sheet.limb(2, HORN_TIP, x(22), top - 1, x(23), top - 4);
    sheet.join();
  }
  // Ears that hang out sideways under them, with hair in.
  const flick = ear ? -2 : 0;
  sheet.next();
  shape(sheet, GINGER, -21, top + 9, -30, top + 11 + flick, -31, top + 14 + flick, -27, top + 16 + flick, -21, top + 14);
  shape(sheet, COW_PAINT.q, -22, top + 12, -28, top + 13 + flick, -27, top + 14 + flick, -22, top + 14);
  sheet.next();
  shape(sheet, RUST, 1, top + 9, 9, top + 11, 11, top + 14, 7, top + 16, 1, top + 14);
  shape(sheet, COW_PAINT.q, 2, top + 12, 8, top + 13, 7, top + 14, 2, top + 14);
  const rows = rowsOf(COW);
  if (glasses !== 'on') rows.splice(9, COW_EYES.length, ...COW_EYES);
  const jaw = rowsOf(JAW[mouth]);
  draw(sheet, COW_PAINT, jaw, -22 + chew, top + rows.length);
  sheet.join();
  draw(sheet, COW_PAINT, rows, -22, top);
  // What she is chewing.
  if (!mouth) {
    const [sx, sy] = [-17 + chew, top + rows.length];
    for (const [dx, dy] of [[0, 0], [-1, 0], [-2, -1], [-3, -1], [-4, -2 - Math.abs(chew)]]) sheet.dot(sx + dx, sy + dy, rgb('#6f9a4a'));
    sheet.box(sx - 6, sy - 4 - Math.abs(chew), 2, 2, rgb('#fff3d0'));
    sheet.dot(sx - 6, sy - 3 - Math.abs(chew), rgb('#f0b83c'));
  }
  // Folded, one arm over the other, and held out to be looked at before they are put away.
  if (glasses === 'folded') {
    sheet.limb(6, GINGER, -8, -7, -22, -6, -30, -10);
    sheet.next();
    sheet.box(-34, -13, 5, 5, HOOF);
    sheet.next();
    draw(sheet, COW_PAINT, rowsOf(`
      XXXXXXXXXXX
      XxXXXXXxXXX
      XXXXXXXXXX.
      .XXX..XXX..`), -39, -18);
  }
  return sheet.finish();
}

/**
 * The cow from the side, going home with her nose up, `size` of what she is
 * when she lies on the beach. Smaller, she is drawn again and not shrunk, so
 * that every pixel of her stays a pixel.
 */
function trotting(size: number, step: number, face: 1 | -1, glasses = false): Picture {
  const sheet = new Sheet(face, 110, 84);
  const z = (v: number) => v * size;
  const w = (v: number) => Math.max(1, Math.round(v * size));
  const bob = step % 2;
  const part = (c: Ramp | Paint, ...pts: number[]) => shape(sheet, c, ...pts.map((v, i) => z(i % 2 ? v - bob * 2 : v)));
  const line = (thick: number, c: Ramp, ...pts: number[]) => sheet.limb(w(thick), c, ...pts.map((v, i) => z(i % 2 ? v - bob * 2 : v)));
  // A trot: a foreleg goes with the hind leg across from it.
  const leg = (c: Ramp, x: number, on: boolean) => {
    const [reach, up] = [[7, 1, -6, 0][on ? step : (step + 2) % 4], [2, 0, 0, 6][on ? step : (step + 2) % 4]];
    sheet.limb(w(6), c, z(x), z(-16 - bob * 2), z(x + reach * 0.5 + 1), z(-9 - up * 0.6));
    sheet.limb(w(4), c, z(x + reach * 0.5 + 1), z(-9 - up * 0.6), z(x + reach), z(-3 - up));
    sheet.join();
    if (size < 0.35) return;
    sheet.next();
    sheet.box(z(x + reach - 2), z(-2 - up), w(6), w(3), HOOF);
  };
  leg(RUST, -16, false);
  leg(RUST, 14, true);
  line(3, RUST, -23, -34, -30, -38, -33, -32 - bob * 3);
  part(RUST, -36, -33, -31, -33, -31, -22, -35, -19);
  sheet.next();
  part(GINGER[1], -24, -16, -25, -34, -18, -40, 0, -39, 12, -42, 22, -38, 24, -24, 18, -13, 0, -11, -16, -11);
  part(GINGER[2], -23, -15, -10, -19, 10, -18, 23, -26, 18, -13, 0, -11, -16, -11);
  part(BACK[0], -20, -39, -10, -40, 4, -39, 14, -41, 10, -37, -14, -36);
  if (size > 0.5) {
    for (const [x, y, long, lean] of [[-22, -35, 14, -3], [-15, -37, 17, -3], [-8, -37, 19, -2], [-1, -37, 18, -3], [6, -38, 20, -2], [13, -38, 21, -2]]) {
      lock(sheet, y % 2 ? LOCKS : BACK, z(x), z(y - bob * 2), Math.round(z(long)), z(lean), w(6));
      sheet.join();
    }
  }
  leg(GINGER, -20, true);
  leg(GINGER, 18, false);
  // Her head, carried as one carries a head when one has been rained on.
  line(3, HORN, 20, -56, 14, -59, 13, -66);
  sheet.next();
  part(GINGER[1], 12, -40, 14, -54, 22, -60, 31, -58, 34, -50, 32, -42, 24, -34, 14, -32);
  part(BACK[0], 17, -56, 22, -60, 29, -59, 25, -54, 18, -50);
  if (size > 0.35) {
    for (const [x, y, long, lean] of [[14, -56, 13, -3], [18, -60, 15, -1], [22, -61, 14, 1], [26, -60, 12, 3]]) {
      lock(sheet, y % 2 ? LOCKS : BACK, z(x), z(y - bob * 2), Math.round(z(long)), z(lean), w(5));
      sheet.join();
    }
  }
  sheet.next();
  part(COW_PAINT.P, 30, -55, 41, -56, 43, -50, 40, -46, 30, -45);
  part(COW_PAINT.p, 30, -48, 42, -49, 40, -46, 30, -45);
  if (size > 0.4) sheet.box(z(39), z(-53 - bob * 2), w(2), w(2), COW_PAINT.n);
  sheet.next();
  if (glasses) {
    // On, since it is a full moon.
    sheet.box(25, -54 - bob * 2, 8, 5, COW_PAINT.X);
    sheet.box(26, -53 - bob * 2, 3, 2, COW_PAINT.x);
    sheet.box(17, -53 - bob * 2, 8, 1, COW_PAINT.X);
  }
  part(RUST, 16, -52, 8, -51, 7, -47, 15, -46);
  line(3, HORN, 25, -58, 30, -62, 30, -69);
  if (size > 0.5) line(2, HORN_TIP, 30, -69, 29, -72);
  return sheet.finish();
}

/** Where she goes, which is up the path to the house: the point she stands on, and how large she is there. */
const HOMEWARD = [[1112, 310, 1], [1150, 290, 0.92], [1172, 262, 0.76], [1200, 240, 0.62], [1246, 218, 0.5], [1230, 200, 0.42], [1188, 176, 0.32], [1204, 156, 0.26], [1246, 138, 0.2], [1280, 118, 0.14]] as const;

/** Rained on, she puts her glasses away, gets up and goes home, all of it with dignity: `age` seconds since she had enough. */
export function drawLeaving(ctx: Ctx, x: number, y: number, age: number): void {
  if (age < 0.95) {
    const [got, glasses]: [Got, 'on' | 'folded' | 'away'] = age < 0.12 ? [0, 'on'] : age < 0.42 ? [0, 'folded'] : age < 0.55 ? [0, 'away'] : age < 0.75 ? [1, 'away'] : [2, 'away'];
    under(ctx, x, y - 2, 60);
    show(ctx, x, y, ['up', got, glasses].join(), () => cow(1, 0, 0, 0, false, got, glasses));
    return;
  }
  const k = ((age - 0.95) / 1.4) * (HOMEWARD.length - 1);
  if (k >= HOMEWARD.length - 1) return;
  const [a, b] = [HOMEWARD[Math.floor(k)], HOMEWARD[Math.floor(k) + 1]];
  const at = (i: 0 | 1 | 2) => a[i] + (b[i] - a[i]) * (k % 1);
  const size = Math.max(0.15, Math.round(at(2) * 12) / 12);
  const step = Math.floor(age * 13) % 4;
  const face = b[0] > a[0] ? 1 : -1;
  under(ctx, at(0), at(1), 50 * size);
  show(ctx, at(0), at(1), ['trot', size, step, face].join(), () => trotting(size, step, face));
}

/** The cow, on her towel, in her sunglasses. */
export function drawCow(ctx: Ctx, x: number, y: number, talking: boolean, clock: number): void {
  under(ctx, x, y - 2, 60);
  const mouth = mouthAt({ talking, clock });
  const chew = talking ? 0 : [0, -1, -1, 0, 1, 1][round(clock, 1.5, 6)];
  const [breath, tail, ear] = [+now(clock, 1.4, 0.2), sway(clock, 1.1, 2), now(clock, 0.9, 0.96)];
  show(ctx, x, y, ['cow', mouth, chew, breath, tail, ear].join(), () => cow(mouth, chew, breath, tail, ear));
}

/** On her feet, as she is when she is on her way somewhere: `got` is how far up she is, and `back` has her looking the other way, in case it was meant for somebody else. */
export function drawCowUp(ctx: Ctx, x: number, y: number, talking: boolean, clock: number, got: Got = 2, back = false): void {
  under(ctx, x, y - 2, 60);
  const mouth = mouthAt({ talking, clock });
  const [tail, ear] = [sway(clock, 1.1, 2), now(clock, 0.9, 0.96)];
  show(ctx, x, y, ['cowUp', mouth, tail, ear, got, back].join(), () => cow(mouth, 0, 0, tail, ear, got, 'on', back ? -1 : 1));
}

/** Walking, all of her size: `step` of four. */
export function drawCowWalking(ctx: Ctx, x: number, y: number, step: number, face: 1 | -1): void {
  under(ctx, x, y - 2, 50);
  show(ctx, x, y, ['trots', step, face].join(), () => trotting(1, step, face, true));
}

/** Her towel. With nobody on it one can see that there is something under it, about as large as a tin. */
export function drawTowel(ctx: Ctx, x: number, y: number, bare: boolean): void {
  show(ctx, x, y, `towel${bare}`, () => {
    const sheet = new Sheet(1, 90, 40);
    const [red, cream]: Ramp[] = [ramp('#d9443f', '#a92f42'), ramp('#fbf0d6', '#d8c0b4')];
    sheet.next();
    for (let j = 0; j < 17; j++) {
      // Wider towards us, and lying in two long ripples.
      const half = 25 + j * 0.32;
      for (let i = Math.round(-half); i < half; i++) {
        const u = (i + half) / (half * 2);
        const stripe = Math.floor(u * 9) % 2 ? cream : red;
        const y0 = -13 + j + Math.round(Math.sin(u * 9 + 0.6) * 0.8);
        sheet.dot(i, y0, j === 16 ? stripe[2] : Math.sin(u * 9 + 0.6) > 0.8 ? stripe[0] : stripe[1]);
      }
    }
    for (const s of [-1, 1]) for (let j = 1; j < 16; j += 2) sheet.dot(s < 0 ? Math.round(-26 - j * 0.32) : Math.round(25 + j * 0.32), -13 + j, cream[1]);
    // The bump: the same stripes going over it, lit from the left, with its own shade beside it.
    for (let y = bare ? -14 : 9; y <= -3; y++) {
      for (let x = -11; x <= 12; x++) {
        const [a, b] = [(x + 1) / 9.5, (y + 9) / 5.5];
        if (a * a + b * b > 1) {
          if (((x - 1.5) / 10) ** 2 + ((y + 7.5) / 5.5) ** 2 < 1) sheet.dot(x, y, towards(Math.floor(((x + 27) / 54) * 9) % 2 ? cream[2] : red[2], DUSK, 0.35));
          continue;
        }
        const stripe = Math.floor(((x - b * 1.5 + 27) / 54) * 9) % 2 ? cream : red;
        sheet.dot(x, y, a + b < -0.75 ? towards(stripe[0], SUN, 0.4) : a + b > 0.55 ? towards(stripe[2], DUSK, 0.12) : stripe[1]);
      }
    }
    return sheet.finish();
  });
}

const TIN = `
  ....aaaabbbbb....
  .aaabbbbbbbbbccb.
  aabffbfffffbbbcdb
  abbbfffFFfkfbbcdb
  bccffbfffffbbcddc
  .bbccccccccccccc.
  yYYYyyyyyyyyyyoo.
  yYYyFFfyyffyyyoo.
  yYyyyffffffyyyoo.
  yyyyyyyyyyyyyyoo.
  .cbbbccccccccdd..`;
const TIN_PAINT: Letters = {
  a: rgb('#f1f5f2'), b: rgb('#c3ced3'), c: rgb('#8a97a2'), d: rgb('#5d6679'), y: rgb('#f6cd58'), Y: rgb('#fbe59a'), o: rgb('#cf9030'), f: rgb('#3f7fa0'), F: rgb('#8ec6d8'), k: rgb('#2b2a44')
};

export function drawTin(ctx: Ctx, x: number, y: number): void {
  show(ctx, x, y, 'tin', () => {
    const sheet = new Sheet(1, 40, 30);
    draw(sheet, TIN_PAINT, rowsOf(TIN), -8, -10);
    return sheet.finish();
  });
}

/*
 * N M D  his coat, light to dark     W w  his muzzle and round his eyes
 * E K    the white and the black of an eye    o  a nostril    m  his mouth
 */
export const DONKEY = `
  ..........NNNNMM......
  ........NNNNNNNMMM....
  .......NNWWNNWWWMMMM..
  ......NNWNNNWNNNWMMM..
  .....NNNlllNllllWMMMD.
  ....NNNNWKENWKKEWMMMD.
  ...NNNNNWKWNWKKWMMMMD.
  .WWWNNNNNNNNNNNMMMMMD.
  WWWWWWNNNNNNNNMMMMMDD.
  WWWWWWWWNNNNNMMMMMDD..
  WoWWWoWWWNNNMMMMMDD...
  WoWWWoWWWWNNMMMMDD....
  WWWWWWWWWWwMMMDDD.....`;
export const DONKEY_JAW: Record<Mouth, string> = {
  0: `
  wmWWWWWmmwwMMDD.......
  .wmmmmmWWwwMDD........
  ..wwwwwwwwwDD.........`,
  1: `
  wmmmmmmmmwwMMDD.......
  .mTTTTTTmwwMDD........
  ..WWWWWWwwwMD.........
  ...wwwwwwwDD..........`,
  2: `
  wmmmmmmmmwwMMDD.......
  .mZZZZMMmwwMDD........
  .mMTTTTTmwwMD.........
  ..WZZZWWwwwMD.........
  ...wwwwwwwDD..........`
};
export const GREY: Ramp = [rgb('#b9b2bd'), rgb('#908998'), rgb('#625c74')];
export const FAR_GREY = ramp('#6b6579', '#565066');
export const DONKEY_PAINT: Letters = {
  N: GREY[0], M: GREY[1], D: GREY[2], W: rgb('#f7f0ea'), w: rgb('#c9bcc4'), l: rgb('#544a62'), E: [255, 253, 246], K: [38, 26, 46],
  o: rgb('#6a4a58'), m: rgb('#7a5260'), T: rgb('#e08d8c'), Z: rgb('#fff6d8')
};

/** What the donkey makes of what he has just heard. */
export type Bearing = 'easy' | 'up' | 'down' | 'away';

function donkey(mouth: Mouth, nod: number, tail: number, wink: boolean, ear: number, bearing: Bearing): Picture {
  const sheet = new Sheet(1, 80, 68);
  sheet.limb(2, GREY, 19, -22, 23, -19, 24 + tail, -13);
  lock(sheet, ramp('#4a4356', '#332d42'), 22 + tail, -13, 7, tail, 4);
  const leg = (x: number, c: Ramp, back: boolean) => {
    // The knees of somebody who has stood at a great many bars.
    sheet.limb(5, c, x, -16, x + (back ? 1 : 0), -9);
    sheet.limb(4, c, x + (back ? 1 : 0), -9, x + (back ? -1 : 0), -3);
    sheet.join();
    sheet.next();
    sheet.box(x - 3 - +back, -2, 5, 2, HOOF);
    sheet.box(x - 2 - +back, -3, 4, 1, HOOF);
  };
  leg(-3, FAR_GREY, false);
  leg(16, FAR_GREY, true);
  leg(-8, GREY, false);
  leg(11, GREY, true);
  // The barrel of him, pale underneath.
  sheet.next();
  shape(sheet, GREY[1], -13, -18, -12, -25, -7, -29, 4, -27, 13, -29, 19, -26, 21, -20, 19, -15, 10, -13, -4, -13, -11, -15);
  shape(sheet, GREY[0], -12, -22, -9, -28, -6, -29, 4, -27, 13, -29, 18, -26, 12, -26, 3, -24, -6, -26);
  shape(sheet, GREY[2], 21, -20, 19, -15, 10, -13, 9, -15, 16, -18, 18, -24);
  shape(sheet, DONKEY_PAINT.w, -8, -14, 2, -15, 10, -13, -4, -12);
  // The cross that every donkey has.
  shape(sheet, rgb('#4d465c'), -5, -29, -2, -29, -1, -21, -3, -18, -4, -22);
  sheet.box(-2, -27, 7, 1, rgb('#4d465c'));
  sheet.box(6, -28, 7, 1, rgb('#4d465c'));
  // Where the wet has made points of it.
  for (const [x, y] of [[4, -21], [8, -23], [14, -22]]) {
    sheet.box(x, y, 1, 3, GREY[2]);
    sheet.dot(x + 1, y + 3, GREY[2]);
  }

  // The far ear, the neck, the mane and the head.
  const hy = -41 + nod;
  sheet.next();
  if (bearing === 'up') shape(sheet, FAR_GREY, -11, hy + 2, -13, hy - 6, -11, hy - 16, -9, hy - 17, -7, hy - 12, -7, hy + 2);
  else if (bearing === 'down') shape(sheet, FAR_GREY, -9, hy + 3, -14, hy - 2, -21, hy - 1, -24, hy + 3, -21, hy + 5, -14, hy + 4);
  else shape(sheet, FAR_GREY, -10, hy + 2, -14, hy - 5, -15, hy - 11, -13, hy - 13, -9, hy - 9, -6, hy - 3, -5, hy + 2);
  sheet.next();
  shape(sheet, GREY[1], -16, hy + 13, -5, hy + 3, -1, hy + 7, 0, -22, -8, -18, -13, -20);
  shape(sheet, GREY[2], -13, hy + 13, -8, hy + 10, -3, -20, -8, -18, -13, -20);
  for (let i = 0; i < 4; i++) lock(sheet, ramp('#5a5268', '#3b344b'), -6 + i * 1.6, hy + 1 + i * 4, 7, 3, 4);
  const rows = rowsOf(DONKEY);
  if (wink) {
    rows[4] = rows[4].replace('llllW', 'NNNNW');
    rows[5] = rows[5].replace('WKKE', 'NNNN');
    rows[6] = rows[6].replace('WKKW', 'llll');
  }
  const away = bearing === 'away';
  const left = away ? -13 : -24;
  const side = (r: string[]) => (away ? r.map(q => [...q].reverse().join('')) : r);
  draw(sheet, DONKEY_PAINT, side(rowsOf(DONKEY_JAW[mouth])), left, hy + rows.length);
  sheet.join();
  draw(sheet, DONKEY_PAINT, side(rows), left, hy);
  // The near ear, a good deal of it, and the fringe between them, dripping.
  sheet.next();
  if (bearing === 'down') {
    shape(sheet, GREY, -7, hy + 3, -3, hy - 3, 4, hy - 3, 9, hy + 2, 10, hy + 6, 6, hy + 6, 0, hy + 4);
    shape(sheet, rgb('#e3a9a4'), -4, hy + 1, -2, hy - 1, 4, hy - 1, 7, hy + 3, 3, hy + 3);
  } else if (bearing === 'up') {
    shape(sheet, GREY, -6, hy + 3, -7, hy - 6, -5, hy - 16, -3, hy - 18, 0, hy - 13, 0, hy - 4, -1, hy + 3);
    shape(sheet, rgb('#e3a9a4'), -4, hy + 1, -5, hy - 6, -3, hy - 14, -2, hy - 12, -2, hy + 1);
  } else {
    shape(sheet, GREY, -6, hy + 3, -6, hy - 4, -3 + ear, hy - 11, ear, hy - 13, 2 + ear, hy - 10, 1, hy - 3, -1, hy + 3);
    shape(sheet, rgb('#e3a9a4'), -4, hy + 1, -4, hy - 3, -1 + ear, hy - 10, ear, hy - 9, -1, hy - 3, -2, hy + 1);
  }
  for (const [x, long] of [[-9, 4], [-13, 4], [-6, 5]]) lock(sheet, ramp('#5a5268', '#3b344b'), x, hy - 2, long, -1, 4);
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
  const [nod, tail, wink, ear] = [now(clock, 1.3, 0.3) ? 1 : 0, sway(clock, 2, 2), bearing === 'away' || (bearing !== 'up' && now(clock, 0.9, 0.8)), now(clock, 0.7, 0.93) ? 3 : 1];
  show(ctx, x, y, ['donkey', mouth, nod, tail, wink, ear, bearing].join(), () => donkey(mouth, nod, tail, wink, ear, bearing));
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

/*
 * W w s  white, and its shade     G g l  his back, and the light along it
 * K      the ends of his wings    Y y    beak, light and dark
 */
const GULL = `
  ..WWWWWWWggg...........
  .WWWWWWWGGGGGgg........
  WWWWWWWGlllGGGGGgg.....
  WWWWWWwGGGGlllGGGGGgg..
  WWWWWWwGGGGGGGllGGGKKKK
  WWWWWWWwgGGGGGGGGgKKwK.
  .WWWWWWWWwggggggKKKK...
  ..wWWWWWWWWWWwwwwWWs...
  ...swWWWWWWwwss........
  .....sssssss...........`;
const GULL_HEAD = `
  .....WWWWW..
  ....WWWWWWWs
  ..WbbbWWWWWs
  ..WWKEbWWWWs
  .YYWEEbWWWWs
  YYYYWWWWWWWs
  yyyRyWWWWWss
  .y..WWWWWWs.
  ....sWWWWWs.`;
const GULL_LAUGH = `
  Y............
  YYy...YYY....
  .YYy.YYYy....
  .yYYYMYy.WW..
  ..yYMMMWWWWW.
  ...YTTWWbbWWs
  ....YTWbWWbWs
  .....WWWWWWWs
  .....WWWWWWss
  .....WWWWWWs.`;
const GULL_PAINT: Letters = {
  W: rgb('#fffdf4'), w: rgb('#dcdce2'), s: rgb('#a9a6bd'), G: rgb('#98a2b4'), g: rgb('#6b7290'), l: rgb('#c4ccd6'), K: rgb('#2c2a3c'), b: rgb('#4a3f55'),
  Y: rgb('#fbbf45'), y: rgb('#d88a2c'), R: rgb('#d9443f'), E: rgb('#fbe070'), M: rgb('#7a2438'), T: rgb('#e0757a')
};

/** All of him but his legs, `down` so many pixels from where he stands on them. */
function perched(sheet: Sheet, laugh: number, look: boolean, blink: boolean, down = 0): void {
  const up = laugh === 2 ? 1 : 0;
  draw(sheet, GULL_PAINT, rowsOf(GULL), -10, down - 13 - up);
  if (laugh) return draw(sheet, GULL_PAINT, rowsOf(GULL_LAUGH), -15 + up, down - 22 - up);
  const rows = rowsOf(GULL_HEAD);
  if (blink) rows[4] = rows[4].replace('EE', 'bb');
  draw(sheet, GULL_PAINT, rows, look ? -14 : -13, down - (look ? 20 : 21));
}

/** What he is doing now: how far his beak is open, whether he is looking at you, and whether he can be bothered. */
const mood = (laughing: boolean, clock: number) => [laughing ? 1 + round(clock, 0.32, 2) : 0, !laughing && now(clock, 0.8, 0.6), !laughing && now(clock, 1.7, 0.97)] as const;

/** The seagull, who saw everything. */
export function drawGull(ctx: Ctx, x: number, y: number, laughing: boolean, clock: number): void {
  const how = mood(laughing, clock);
  show(ctx, x, y, ['gull', ...how].join(), () => {
    const sheet = new Sheet(1, 60, 44);
    const leg = ramp('#f2a546', '#c9742c');
    for (const dx of [-2, 3]) {
      sheet.next();
      sheet.box(dx, -4, 1, 4, leg[1]);
      sheet.box(dx - 2, 0, 4, 1, leg[1]);
    }
    perched(sheet, ...how);
    return sheet.finish();
  });
}

const SWALLOWED = `
  .WWWWWWWW..
  WWWWWWWWWs.
  WWWWWWWWWWs
  WWWWWWWWWWs
  WWWWWWWWWWs
  sssssssssss
  WWWWWWWWWs.`;
/** The same, with something in his neck that has corners. */
export function drawGullFull(ctx: Ctx, x: number, y: number, clock: number): void {
  drawGull(ctx, x, y, false, clock);
  show(ctx, x, y, 'gullFull', () => {
    const sheet = new Sheet(1, 60, 44);
    draw(sheet, GULL_PAINT, rowsOf(SWALLOWED), -14, -15);
    return sheet.finish();
  });
}

/* R r e  his shell, light to dark    W K  his eyes    m  his mouth    p  his cheeks */
const CRAB = `
  .....LLLRRRRRr.....
  ...LLLRRRRRRRRRr...
  ..LLRRRRrRRRrRRRr..
  .LLRRRRRRRRRRRRRrr.
  LRRRRRRRRRRRRRRRRre
  RRRppRmRRRRmRppRrre
  .RRRRRRmmmmRRRRrre.
  ..rrRRRRRRRRRrrre..
  ....eeeeeeeeeee....`;
const EYES = `
  .WW...WW.
  WWWW.WWWW
  WWKK.WWKK
  WWKK.WWKK
  .Wd...Wd.`;
const EYES_SHUT = `
  .RR...RR.
  RRRR.RRRR
  RRRR.RRRR
  eeee.eeee
  .rr...rr.`;
const CLAW = `
  ..LL...RR.
  .LRR...RRr
  LRRr..RRRr
  LRRR.RRRRr
  LRRRRRRRre
  .RRRRRRre.
  ..rrrrre..`;
const BOTTLE = `
  .......cc
  ......cCd
  .....agg.
  ....agg..
  ..aagggg.
  .agttttgh
  aggtnttgh
  agttttgh.
  agtnntgh.
  agttttgh.
  agtttggh.
  .ggggghh.
  ..hhhhh..`;
const FLOWER = `
  .V..v..u.
  .Vv.vv.u.
  ..VVvvuu.
  ..VVvvuu.
  ...VVuu..
  ..HhHhj..
  ..HHhhj..
  ..hHhjj..
  ...hjj...
  ....h....
  ...hh....
  ...h.....
  hh.h.....
  .hhh.....`;
const CRAB_PAINT: Letters = {
  L: rgb('#ffa877'), R: rgb('#ec6a4b'), r: rgb('#c04440'), e: rgb('#862c42'), p: rgb('#ffa0a0'), m: rgb('#6d2036'), W: [255, 253, 246], K: [38, 26, 46], d: rgb('#c9b9c8'),
  a: rgb('#c5efd2'), g: rgb('#58a983'), h: rgb('#2f7263'), t: rgb('#fdf1cd'), n: rgb('#a08a70'), c: rgb('#dcb478'), C: rgb('#c0925a'),
  V: rgb('#e6a4f2'), v: rgb('#bf6cd8'), u: rgb('#8a45b0'), H: rgb('#94c97c'), j: rgb('#386a4c')
};
const FLOWER_PAINT: Letters = { ...CRAB_PAINT, h: rgb('#5f9f60') };

function crab(holds: 'bottle' | 'thistle' | null, lift: number, wave: number, step: number, blink: boolean): Picture {
  const sheet = new Sheet(1, 64, 48);
  const [near, far] = [ramp('#d9563f', '#9c3340'), ramp('#b8433c', '#8a2c40')];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const up = (i + (s > 0 ? 1 : 0)) % 2 ? step : 0;
      sheet.limb(2, i ? near : far, s * 6, -4, s * (10 + i * 2), -7 + i * 2 - up, s * (12 + i * 2), -2 + i);
    }
  }
  // Both arms, the one with the treasure held up to the light.
  sheet.limb(3, near, 7, -6, 12, -8, 12, -11 - lift);
  sheet.limb(3, near, -8, -6, -12, -7, -13, -9 - wave);
  const [cx, cy] = [13, -13 - lift];
  if (holds === 'bottle') draw(sheet, CRAB_PAINT, rowsOf(BOTTLE), cx - 4, cy - 12);
  else if (holds) draw(sheet, FLOWER_PAINT, rowsOf(FLOWER), cx - 4, cy - 12);
  draw(sheet, CRAB_PAINT, rowsOf(CRAB), -9, -10);
  sheet.next();
  sheet.box(-3, -12, 1, 3, near[1]);
  sheet.box(2, -12, 1, 3, near[1]);
  draw(sheet, CRAB_PAINT, rowsOf(blink ? EYES_SHUT : EYES), -5, -17);
  draw(sheet, CRAB_PAINT, rowsOf(CLAW), cx - 4, cy - 1);
  draw(sheet, CRAB_PAINT, rowsOf(CLAW).map(r => [...r.padEnd(10, '.')].reverse().join('').replace(/r/g, 'q').replace(/L/g, 'R').replace(/q/g, 'r')), -20, -15 - wave);
  return sheet.finish();
}

export function drawCrab(ctx: Ctx, x: number, y: number, clock: number, holds: 'bottle' | 'thistle' | null): void {
  under(ctx, x, y, 24);
  const [lift, wave, step, blink] = [sway(clock, 2.4, 1), sway(clock + 1.1, 2.4, 1), round(clock, 1.6, 8) === 0 ? 1 : 0, now(clock, 1.1, 0.985)];
  show(ctx, x, y, ['crab', holds, lift, wave, step, blink].join(), () => crab(holds, lift, wave, step, blink));
}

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
const BROWN: Ramp = [rgb('#c98d58'), rgb('#9b6040'), rgb('#6a3b35')];
const EAR = ramp('#74432f', '#4b2a30');
const FUR: Ramp = [rgb('#fffaf0'), rgb('#efe2d2'), rgb('#b9a6b0')];
const DOG_PAINT: Letters = {
  B: BROWN[0], H: BROWN[1], h: BROWN[2], W: FUR[0], w: rgb('#e2d3cb'), s: FUR[2], k: rgb('#8a7c92'), K: [38, 26, 46], E: [255, 253, 246], d: rgb('#b8605a'),
  m: rgb('#6d4650'), M: rgb('#6b1f33'), T: rgb('#ec8a8c')
};

function dog(mouth: Mouth, sniff: number, wag: number, breath: number, blink: boolean, face: 1 | -1, nose: number): Picture {
  // He alone looks to the right, at Ferran, unless somebody has something in his pocket.
  const sheet = new Sheet(face > 0 ? -1 : 1, 80, 60);
  // A tail with a white end to it, and something to say.
  sheet.limb(4, BROWN, 14, -5, 20, -6, 24, -10 - wag);
  sheet.limb(3, FUR, 25, -11 - wag, 26 + (wag > 1 ? 0 : 1), -14 - wag * 2);
  // Sitting: a back, a haunch and a great deal of chest.
  sheet.next();
  shape(sheet, BROWN[1], -10, -4, -12, -18, -8, -26, 4, -26 - breath, 11, -20, 16, -11, 17, -2, 12, 0, -8, 0);
  shape(sheet, BROWN[0], 3, -26 - breath, 7, -24, 13, -16, 16, -9, 13, -10, 8, -18, 2, -22);
  shape(sheet, BROWN[2], -2, -20, 4, -14, 4, -2, -6, 0, -6, -12);
  sheet.next();
  shape(sheet, BROWN[1], 4, -11, 9, -14, 14, -11, 16, -5, 15, 0, 3, 0, 2, -6);
  shape(sheet, BROWN[0], 4, -10, 9, -14, 13, -11, 9, -11, 5, -8);
  shape(sheet, BROWN[2], 16, -6, 15, 0, 4, 0, 11, -3);
  sheet.next();
  sheet.box(-1, -2, 9, 3, FUR);
  sheet.box(1, 0, 1, 1, FUR[2]);
  sheet.box(4, 0, 1, 1, FUR[2]);
  sheet.next();
  shape(sheet, FUR[1], -12, -10, -12, -20, -4, -22, 0, -18, 0, -8, -4, -4, -9, -4);
  shape(sheet, FUR[2], -2, -20, 0, -18, 0, -8, -4, -4, -6, -5, -3, -10);
  for (const [x, c] of [[-3, [FUR[1], FUR[2], FUR[2]] as Ramp], [-10, FUR]] as const) {
    sheet.limb(5, c, x, -11, x, -2);
    sheet.next();
    sheet.box(x - 4, -2, 7, 3, c);
    for (const dx of [-2, 0]) sheet.box(x + dx, 0, 1, 1, FUR[2]);
  }

  const hx = -20;
  const hy = -37 - breath + sniff;
  // The collar, and the bone that has his name on it.
  sheet.next();
  shape(sheet, ramp('#d9443f', '#9c2f44'), hx + 6, hy + 13, hx + 18, hy + 13, hx + 20, hy + 17, hx + 17, hy + 21, hx + 8, hy + 21);
  sheet.next();
  sheet.box(hx + 9, hy + 20, 3, 3, ramp('#f6cd58', '#c98f30'));
  // The far ear, his face, and the near ear over the side of it.
  sheet.next();
  shape(sheet, EAR, hx + 5, hy + 2, hx + 1, hy + 4, hx - 1, hy + 9, hx, hy + 14, hx + 3, hy + 14, hx + 5, hy + 8);
  const rows = rowsOf(DOG);
  if (blink) for (const j of [5, 6]) rows[j] = rows[j].replace(/[EK]/g, 'h');
  // His nose is up, because Ferran is, or a pocket.
  const up = (column: number) => Math.round(((9 - column) / 6) * nose);
  draw(sheet, DOG_PAINT, rowsOf(DOG_JAW[mouth]), hx, hy + rows.length, up);
  sheet.join();
  draw(sheet, DOG_PAINT, rows, hx, hy, up);
  sheet.next();
  shape(sheet, EAR, hx + 16, hy + 1, hx + 20, hy + 2, hx + 24, hy + 8, hx + 24, hy + 15, hx + 21, hy + 18, hx + 18, hy + 14, hx + 18, hy + 7);
  return sheet.finish();
}

/** Àvia Morag's dog, who the house belongs to. `nose` is how far up it is. */
export function drawDog(ctx: Ctx, x: number, y: number, talking: boolean, clock: number, face: 1 | -1 = 1, nose = 1): void {
  under(ctx, x, y, 36);
  const mouth = mouthAt({ talking, clock });
  // He sniffs twice, thinks about it, and sniffs again.
  const sniff = talking ? 0 : [0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0][round(clock, 2.4, 12)];
  const [wag, breath, blink] = [sway(clock, talking ? 14 : 9, 2), +now(clock, 1.9, 0.2), now(clock, 1.6, 0.985)];
  show(ctx, x, y, ['dog', mouth, sniff, wag, breath, blink, face, nose].join(), () => dog(mouth, sniff, wag, breath, blink, face, nose));
}

/** Down, with his chin on the floor and his eyes on somebody. */
function lies(mouth: Mouth, wag: number, breath: number, blink: boolean, face: 1 | -1): Picture {
  const sheet = new Sheet(face > 0 ? -1 : 1, 108, 40);
  sheet.limb(4, BROWN, 26, -3, 33, -3, 38, -5 - wag);
  sheet.limb(3, FUR, 39, -6 - wag, 42, -8 - wag * 2);
  sheet.next();
  shape(sheet, BROWN[1], -12, 0, -14, -9, -6, -15 - breath, 10, -14 - breath, 22, -13, 29, -6, 29, 0);
  shape(sheet, BROWN[0], -6, -15 - breath, 10, -14 - breath, 20, -13, 16, -11, -4, -12);
  shape(sheet, BROWN[2], -12, 0, -10, -4, 12, -3, 12, 0);
  sheet.next();
  shape(sheet, BROWN[1], 10, -3, 13, -10, 20, -12, 27, -8, 28, 0, 9, 0);
  shape(sheet, BROWN[0], 13, -10, 20, -12, 25, -9, 18, -10);
  sheet.next();
  sheet.box(6, -3, 12, 3, FUR);
  // Both paws out in front, and the rest of him on top of them.
  sheet.next();
  sheet.box(-38, -3, 26, 3, [FUR[1], FUR[2], FUR[2]]);
  sheet.next();
  sheet.box(-34, -2, 24, 3, FUR);
  for (const dx of [-32, -30]) sheet.box(dx, 0, 1, 1, FUR[2]);
  const [hx, hy] = [-32, -20];
  sheet.next();
  shape(sheet, ramp('#d9443f', '#9c2f44'), hx + 16, hy + 8, hx + 23, hy + 6, hx + 24, hy + 16, hx + 17, hy + 18);
  sheet.next();
  shape(sheet, EAR, hx + 5, hy + 2, hx + 1, hy + 4, hx - 1, hy + 9, hx, hy + 14, hx + 3, hy + 14, hx + 5, hy + 8);
  const rows = rowsOf(DOG);
  if (blink) for (const j of [5, 6]) rows[j] = rows[j].replace(/[EK]/g, 'h');
  draw(sheet, DOG_PAINT, rowsOf(DOG_JAW[mouth]), hx, hy + rows.length);
  sheet.join();
  draw(sheet, DOG_PAINT, rows, hx, hy);
  sheet.next();
  shape(sheet, EAR, hx + 16, hy + 1, hx + 20, hy + 2, hx + 24, hy + 8, hx + 24, hy + 15, hx + 21, hy + 18, hx + 18, hy + 14, hx + 18, hy + 7);
  return sheet.finish();
}
export function drawLying(ctx: Ctx, x: number, y: number, talking: boolean, clock: number, face: 1 | -1): void {
  under(ctx, x, y, 52);
  const mouth = mouthAt({ talking, clock });
  const [wag, breath, blink] = [sway(clock, 3, 1), +now(clock, 1.6, 0), now(clock, 1.6, 0.985)];
  show(ctx, x, y, ['lies', mouth, wag, breath, blink, face].join(), () => lies(mouth, wag, breath, blink, face));
}

/** The happiest anybody has ever been in this house: on his back, with all four feet somewhere else. */
function bliss(run: number, breath: number, wag: number): Picture {
  const sheet = new Sheet(1, 100, 48);
  sheet.limb(4, BROWN, -22, -4, -28, -4, -33, -7 - wag);
  sheet.limb(3, FUR, -34, -8 - wag, -36, -11 - wag);
  const leg = (x: number, y: number, k: number, c: Ramp) => {
    const a = Math.round(Math.sin(run * (Math.PI / 4) + k) * 3);
    sheet.limb(5, c, x, y, x + 2, y - 7, x + 5 + a, y - 11);
    sheet.next();
    sheet.box(x + 4 + a, y - 15, 5, 4, FUR);
    sheet.dot(x + 5 + a, y - 15, FUR[2]);
    sheet.dot(x + 7 + a, y - 15, FUR[2]);
  };
  leg(-15, -10, 2, [BROWN[1], BROWN[1], BROWN[2]]);
  leg(4, -10, 5, [FUR[1], FUR[2], FUR[2]]);
  // A back that is underneath, and a stomach with everything in it.
  sheet.next();
  shape(sheet, BROWN[1], -25, 0, -27, -6, -22, -12, -8, -15 - breath, 8, -13, 13, -7, 12, 0);
  shape(sheet, BROWN[2], -25, 0, -27, -5, -10, -3, 12, -4, 12, 0);
  shape(sheet, FUR[1], -20, -9, -15, -14 - breath, -6, -17 - breath, 4, -15 - breath, 10, -11, 8, -7, -8, -6);
  shape(sheet, FUR[0], -15, -12, -11, -15 - breath, -5, -16 - breath, 2, -14 - breath, -4, -12);
  leg(-19, -8, 0, BROWN);
  leg(0, -9, 3.4, FUR);
  sheet.next();
  shape(sheet, ramp('#d9443f', '#9c2f44'), 9, -14, 14, -15, 17, -2, 12, -1);
  // The ears go where ears go when nobody holds them.
  sheet.next();
  shape(sheet, EAR, 14, -5, 20, -5, 18, 0, 10, 0, 8, -2);
  const rows = [...rowsOf(DOG), ...rowsOf(DOG_JAW[0])].reverse().map(row => row.replace(/[EK]/g, 'K'));
  // Shut, and smiling, which upside down is only shut.
  const j = rows.length - 6;
  rows[j] = 'BHhKKhHWWWHhKKhHHhh...'.slice(0, 22);
  rows[j - 1] = rows[j - 1].replace(/K(?=K?H)/g, 'h').replace(/(H[^WM]*)K+/g, '$1h');
  sheet.next();
  draw(sheet, DOG_PAINT, rows, 11, -17 - (breath ? 1 : 0));
  // His tongue has gone out by itself.
  sheet.next();
  sheet.box(19, -18 - breath, 5, 3, ramp('#ec8a8c', '#c9565c'));
  sheet.box(22, -20 - breath, 4, 4, ramp('#ec8a8c', '#c9565c'));
  sheet.next();
  shape(sheet, EAR, 27, -4, 32, -4, 38, 0, 28, 0);
  return sheet.finish();
}
export function drawBliss(ctx: Ctx, x: number, y: number, clock: number): void {
  under(ctx, x, y, 48);
  const runs = Math.sin(clock * 0.7) > -0.2 ? round(clock, 0.6, 8) : 0;
  const [breath, wag] = [+now(clock, 1.6, 0), sway(clock, 3, 1)];
  show(ctx, x, y, ['bliss', runs, breath, wag].join(), () => bliss(runs, breath, wag));
}

const SHEEP = `
  .......WWWW.WWWW............
  ....WWWWWWWWWWWWWWw.........
  ..WWWWwWWWWWwWWWWWWWw.......
  .WWWWWWwwWWWWwwWWWWWWkkK....
  .WWWWWWWWWWWWWWWWWWkkkkKkk..
  WWWwWWWWwWWWWWwWWWkEEEkEEEK.
  WWWWwwWWWwwWWWWwwWkEKEkEKEK.
  WWWWWWWWWWWWWWWWWwKEEEkEEEKK
  .WWWWWwWWWWWwWWWWwsKkkkkkkK.
  .wWWWWWwwWWWWwwWWsssKMMMMKK.
  ..wwWWWWWWWWWWWWwss.KMMMMK..
  ...swwWWwwwwWWwwss...KKKK...
  .....sssssssssss............`;
const SHEEP_PAINT: Letters = { W: rgb('#fdf8ea'), w: rgb('#d9cfd4'), s: rgb('#9d90aa'), k: rgb('#5b5468'), K: rgb('#38324a'), E: [255, 253, 246], M: rgb('#c9565c') };

/** Head over heels, `turn` of the way round, with nothing to hold on to. */
export function drawSheep(ctx: Ctx, x: number, y: number, turn: number): void {
  const [step, kick] = [round(turn, Math.PI * 2, 16), round(turn, 1.2, 2)];
  show(ctx, x, y, `sheep${step},${kick}`, () => {
    const flat = new Sheet(1, 44, 44);
    for (const [dx, s] of [[-8, -1], [-4, 1], [4, -1], [8, 1]]) {
      const foot = dx + s * (kick ? 3 : 1);
      shape(flat, SHEEP_PAINT.k, dx - 1, 0, dx + 1, 0, foot + 1, 5, foot - 1, 5);
      flat.box(foot - 1, 5, 2, 1, SHEEP_PAINT.K);
    }
    draw(flat, SHEEP_PAINT, rowsOf(SHEEP), -14, -11);
    // Turned before it is inked, so that the line round it is whole whichever way up it is.
    const [cos, sin] = [Math.cos((step * Math.PI) / 8), Math.sin((step * Math.PI) / 8)];
    const sheet = new Sheet(1, 44, 76);
    for (let j = -20; j < 20; j++) {
      for (let i = -20; i < 20; i++) {
        const [u, v] = [Math.round(cos * (i + 0.5) + sin * (j + 0.5) - 0.5), Math.round(cos * (j + 0.5) - sin * (i + 0.5) - 0.5)];
        const c = v < 6 && v > -30 && Math.abs(u) < 21 ? flat.color[(37 + v) * 44 + 22 + u] : null;
        if (c) sheet.dot(i, j - 22, c);
      }
    }
    return shifted(sheet.finish(), -22);
  });
}

/** The same picture, held by a point farther down than its feet, or farther up. */
const shifted = (p: Picture, by: number): Picture => ({ ...p, oy: p.oy + by });

/* L G g e  ginger, light to dark    W  white    k  an eye that has seen better    n  a nose    m  a mouth */
const CAT = `
  .G.....g...........
  .GL...Gg...........
  .GpGGGpg...........
  .LGgGgGGg..........
  LGGGGGGGgLLLGGG....
  LkkGGkkGgGgLGgGGg..
  LYkGGYkGgGgGGgGGgg.
  WWWnnWWGgGGgGGgGGge
  WWWmmWWwgGGgGGgGGge
  .WmWWmwgGGGGGGGGgge
  ..WWWWWWWGGGGGgggee
  ...WWWWW.WWWggeee..`;
const CAT_PAINT: Letters = {
  L: rgb('#ffc37c'), G: rgb('#ef9a4c'), g: rgb('#c56a30'), e: rgb('#8f4530'), W: rgb('#fff4e0'), w: rgb('#dcc0ae'), k: rgb('#5a2c30'), Y: rgb('#c8dc6a'), n: rgb('#d9727a'), m: rgb('#8a4a42'), p: rgb('#f2b0a0')
};

/** The cat, whose job it is. Its feet are along the top of the wall, and its tail is not. */
export function drawCat(ctx: Ctx, x: number, y: number, clock: number): void {
  const [tail, blink, ear] = [sway(clock, 1.4, 3), now(clock, 0.8, 0.97), now(clock, 0.6, 0.94)];
  show(ctx, x, y, ['cat', tail, blink, ear].join(), () => {
    const sheet = new Sheet(1, 48, 44);
    const ginger: Ramp = [CAT_PAINT.L, CAT_PAINT.G, CAT_PAINT.g];
    sheet.limb(3, ginger, 6, -19, 10, -16, 11, -11, 10 + Math.round(tail * 0.6), -7, 11 + tail, -4);
    const rows = rowsOf(CAT);
    if (blink) rows[6] = rows[6].replace(/Yk/g, 'GG');
    if (ear) {
      rows[0] = '.G.................';
      rows[1] = '.GL...ggg..........';
    }
    draw(sheet, CAT_PAINT, rows, -11, -26);
    return shifted(sheet.finish(), -15);
  });
}

const DREAM = 32;
const SEARED = rgb('#6a2a2a');

/** Something flat with thickness to it, a `step` of the way round. */
function turned(face: Sheet, wide: number, high: number, step: number, thick: number): Picture {
  const sheet = new Sheet(1, wide, high);
  const a = (step / DREAM) * Math.PI * 2;
  const [across, deep] = [Math.cos(a), Math.round(Math.sin(a) * thick)];
  const flat = Math.max(0.06, Math.abs(across));
  sheet.next();
  const half = wide >> 1;
  const lay = (off: number, edge: boolean) => {
    for (let y = 0; y < high; y++) {
      for (let x = -half; x < half; x++) {
        const from = Math.round((x + 0.5) / flat - 0.5) * (across < 0 ? -1 : 1);
        const c = from >= -half && from < half ? (face.color[y * wide + half + from] as Paint | null) : null;
        if (c) sheet.dot(x + off, y - high + 7, edge ? towards(c, SEARED, 0.45) : c);
      }
    }
  };
  for (let d = Math.abs(deep); d > 0; d--) lay(Math.sign(deep) * d, true);
  lay(0, false);
  return sheet.finish();
}

let steak: Sheet | null = null;
/** A rib steak with the bone left in for him to hold it by. */
function steakFace(): Sheet {
  const s = new Sheet(1, 72, 60);
  const [fat, cream, crust, brown, meat, pink, glaze, scar] = ['#f3cf98', '#fff0cc', '#642826', '#94402e', '#b9533a', '#d9754c', '#ffc08c', '#47202a'].map(rgb);
  const [bone, pale, shade] = ['#efdcb8', '#fffaea', '#c09a7e'].map(rgb);
  s.next();
  shape(s, bone, -10, -20, -4, -10, -20, 1, -20, 4, -25, 5, -27, 1, -31, 0, -30, -5, -25, -6);
  shape(s, pale, -10, -19, -8, -17, -24, -4, -29, -1, -29, -4, -25, -5);
  shape(s, shade, -5, -11, -4, -9, -20, 1, -21, 4, -25, 5, -25, 3, -22, 1);
  // Fat along the outside of the curve, the crust, and then what is inside it.
  shape(s, fat, -8, -34, -1, -38, 7, -36, 14, -37, 22, -33, 27, -25, 27, -15, 22, -7, 17, -5, 15, -9);
  shape(s, cream, -6, -35, -1, -37, 7, -35, 14, -36, 21, -32, 25, -25, 24, -22, 18, -30);
  shape(s, crust, -14, -10, -17, -17, -15, -27, -10, -33, -2, -36, 7, -34, 14, -34, 20, -30, 24, -23, 24, -15, 18, -7, 9, -5, 4, -2, -5, -3);
  shape(s, brown, -13, -12, -15, -18, -13, -26, -9, -31, -2, -34, 7, -32, 13, -32, 18, -28, 21, -22, 21, -15, 16, -9, 8, -7, 3, -4, -5, -5);
  shape(s, meat, -12, -14, -14, -19, -12, -25, -8, -30, -1, -33, 7, -31, 12, -31, 16, -27, 18, -20, 14, -12, 5, -8, -6, -8);
  shape(s, pink, -12, -17, -12, -24, -7, -29, -1, -32, 6, -30, -1, -27, -7, -21, -8, -15);
  // One seam of fat, and four stripes from the grill.
  for (const [x, y] of [[9, -31], [10, -30], [10, -29], [11, -28], [12, -27], [12, -26], [13, -25], [13, -24], [14, -23]]) s.box(x, y, 2, 1, fat);
  const charred = [meat, pink, brown];
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 30; j++) {
      const [x, y] = [-13 + i * 7 + Math.floor(j * 0.5), -5 - j];
      for (const dx of [0, 1]) if (charred.includes(s.color[(53 + y) * 72 + 36 + x + dx] as Paint)) s.dot(x + dx, y, dx ? crust : scar);
    }
  }
  s.box(-11, -23, 1, 4, glaze);
  s.box(-10, -26, 2, 2, glaze);
  s.box(-4, -30, 3, 1, glaze);
  s.box(12, -11, 3, 1, pink);
  // Butter on its way, and a sprig of rosemary.
  const [b1, b2, b3] = ['#fff9c4', '#fbdc6c', '#dea63e'].map(rgb);
  s.next();
  shape(s, b2, -4, -17, 0, -20, 9, -19, 11, -15, 10, -11, 12, -8, 10, -6, 8, -9, 6, -12, 2, -11, -2, -13);
  s.next();
  s.box(1, -22, 7, 5, b2);
  s.box(1, -22, 7, 2, b1);
  s.box(1, -17, 7, 1, b3);
  s.box(2, -22, 2, 1, [255, 255, 250]);
  s.next();
  const [g1, g2] = ['#8fc062', '#447a50'].map(rgb);
  for (let i = 0; i < 12; i++) {
    const [x, y] = [-9 + i, -8 - Math.round(i * 0.35)];
    s.dot(x, y, g2);
    if (i % 2) {
      s.dot(x - 1, y - 1, g1);
      s.dot(x - 2, y - 2, g1);
      s.dot(x - 1, y + 1, g2);
      s.dot(x - 2, y + 2, g2);
    }
  }
  return s;
}

/** What Paco sees when he looks at a cow. */
export function drawSteak(ctx: Ctx, x: number, y: number, clock: number): void {
  const step = round(clock, (Math.PI * 2) / 1.8, DREAM);
  show(ctx, x, y + 38, `steak${step}`, () => turned((steak ??= steakFace()), 72, 60, step, 6));
}

/** Pancetta, seen for the first time in months. */
export function drawPancetta(ctx: Ctx, clock: number): void {
  const step = round(clock, (Math.PI * 2) / 3, 24);
  show(ctx, 0, 0, `pancetta${step}`, () => {
    const sheet = new Sheet(1, 92, 64);
    const [rind, fat, cream, pale, rose, red, deep] = ['#8f3a2c', '#f6d3b4', '#fff2dc', '#f0a48c', '#dd6a5c', '#b83c42', '#84283c'].map(rgb);
    for (let i = 0; i < 3; i++) {
      sheet.next();
      const bob = Math.round(Math.sin((step / 24) * Math.PI * 2 + i * 2) * 1.5);
      for (let j = 0; j < 44; j++) {
        // A rasher in a slow wave, light where it comes forward and dark where it turns away.
        const wave = (j / 44) * Math.PI * 4 + i * 1.7 - (step / 24) * Math.PI * 2;
        const slope = Math.cos(wave);
        const left = Math.round((i - 1) * 17 - 6 + Math.sin(wave) * 2.4 + (i - 1) * (j - 22) * 0.06);
        const wide = 12;
        for (let x = 0; x < wide; x++) {
          const wander = Math.round(Math.sin(j * 0.21 + i * 2.1) * 1.2);
          const u = x - (x > 1 && x < 10 ? wander : 0);
          let c = x === 0 ? rind : u <= 1 ? cream : u <= 4 ? red : u <= 6 ? fat : u <= 9 ? rose : u <= 10 ? fat : red;
          if (c === red && u === 2) c = rose;
          if (c === rose && u === 9) c = pale;
          c = slope > 0.72 ? towards(c, SUN, 0.42) : slope < -0.55 ? towards(c, c === cream || c === fat ? rgb('#c06a5c') : deep, 0.5) : c;
          sheet.dot(left + x, -51 + j + bob, c);
        }
      }
    }
    return shifted(sheet.finish(), -29);
  });
}

/* L B b e  felt, light to dark, and the dark under its brim     R r  its band     P p q  U u v  a red feather and a blue one     Y y z  a cushion */
const HAT = `
  .......LLL..LBb......
  ......LBBBbLBBbb.....
  ......LBBBBBBBbb.....
  .....LBBBBBBBBbbb....
  .....LBBBBBBBBbbb....
  .....RRRRRRRRRrrr....
  .....RRRRRRRRRrrr....
  .LL..rrRRRRRRrrrr.bb.
  LLLLLeeeeeeeeeeebbbbe
  .LBBBBBBBBBBBBBBbbbe.
  ...bbbbbbbbbbbbbee...`;
/** The same with somebody sitting on it. */
const HAT_SAT_ON = `
  .....bbbbbbbbbbbb......
  .....LBBBBBBBBBbb......
  ....LBBBBBBBBBBBbb.....
  ....LBBBBBBBBBBBbb.....
  ....RRRRRRRRRRRrrr.....
  .....RRRRRRRRRrrr......
  LLL..rrRRRRRRrrrr...bb.
  .LLLLeeeeeeeeeeeebbbbbe
  ..LBBBBBBBBBBBBBBbbbbe.
  ....bbbbbbbbbbbbbbee...`;
const FEATHERS = [`
  .PPP........
  PPppP.......
  PpqppP......
  .pqpppP.....
  .ppqpppP....
  ..ppqppP....
  ..ppqpppP...
  ...ppqppp...
  ....pqppp...
  ....qpqppp..
  .....qqqpp..
  .......qqqp.`, `
  ..UUUU......
  UUuuuuUU....
  UuvvuuuuUU..
  .uuuvvuuuuU.
  ..uuuuvvuuuu
  ....vvuuvvuu
  .......vvvvv`];
/** The feathers when they have to come out sideways from under a seagull. */
const FLATTENED = [`
  .PPPPP.......
  PPppppPPPP...
  PpqqqqppppPP.
  .ppppqqqqpppp
  ...qqqqqqqqqq`, `
  .UUUUu.....
  UUuuuuuUU..
  uuvvvvuuuuu
  .vvvvvvvvvv`];
const CUSHION = `
  Y.YRYYYRYYYRYy..z
  .YYRyyyRyyyRyyzz.
  .yyryyyryyyryzzz.
  z.zrzzzrzzzrzz..z`;
/** The same with nobody on it. */
const PLUMPED = `
  Y...YYYYYYY...y
  .YYYYRYYYRYyyy.
  .YYyyRyyyRyyyy.
  ..YyyRyyyRyyz..
  ..YyyRyyyRyyz..
  ..YyyryyyryyZ..
  .YyyyryyyryyZz.
  .yyyzrzzzrzzzz.
  z...zzzzzzz...z`;
const HAT_PAINT: Letters = {
  L: rgb('#c08c5c'), B: rgb('#8f6240'), b: rgb('#5f3f34'), e: rgb('#3a2630'), R: rgb('#e2574a'), r: rgb('#a83440'),
  P: rgb('#ff8f74'), p: rgb('#dc4f48'), q: rgb('#9c2f42'), U: rgb('#9fd8ee'), u: rgb('#4c94c4'), v: rgb('#2f5d8c'),
  Y: rgb('#ffe9a4'), y: rgb('#e2ae4a'), z: rgb('#a87434'), Z: rgb('#a87434')
};

/** His hat with nobody in it, the middle of its brim at the point given and its feathers behind it, or the other way up for whoever wants to look inside. */
export function hatOn(sheet: Sheet, x: number, y: number, flip = false, over = false): void {
  const lay = (all: readonly string[], left: number, top: number) => {
    const rows = over ? [...all].reverse() : all;
    draw(sheet, HAT_PAINT, flip ? rows.map(r => [...r].reverse().join('')) : rows, x + (flip ? 1 - left - rows[0].length : left), y + (over ? 1 - top - rows.length : top));
  };
  lay(rowsOf(FEATHERS[0]), -14, -14);
  lay(rowsOf(FEATHERS[1]), -15, -8);
  lay(rowsOf(HAT), -10, -9);
}

/** What he sat on, left on the ledge at the foot of the steeple. */
export function drawCushion(ctx: Ctx, x: number, y: number): void {
  show(ctx, x, y, 'cushion', () => {
    const sheet = new Sheet(1, 44, 24);
    draw(sheet, HAT_PAINT, rowsOf(PLUMPED), -7, -8);
    return sheet.finish();
  });
}

/** His hat on the point of a steeple, and on top of it whoever lives there. `y` is where the point goes in. Somebody hanging on to the point pushes it up and to one side. */
export function drawHat(ctx: Ctx, x: number, y: number, tenant: { laughing: boolean; clock: number } | null, pushed = false): void {
  const how = tenant && mood(tenant.laughing, tenant.clock);
  show(ctx, x - (pushed ? 10 : 0), y - (pushed ? 6 : 0), ['hat', pushed, ...(how ?? [])].join(), () => {
    const sheet = new Sheet(1, 60, 48);
    if (!how) {
      hatOn(sheet, 0, 1);
      return sheet.finish();
    }
    draw(sheet, HAT_PAINT, rowsOf(FLATTENED[0]), -19, -9);
    draw(sheet, HAT_PAINT, rowsOf(FLATTENED[1]), -16, -5);
    draw(sheet, HAT_PAINT, rowsOf(HAT_SAT_ON), -11, -7);
    draw(sheet, HAT_PAINT, rowsOf(CUSHION), -9, -10);
    // Lower when he is pushed, to keep the end of his beak in the picture.
    perched(sheet, ...how, pushed ? -4 : -6);
    return sheet.finish();
  });
}

/** A cask as big as `size` says, of oak that has been somewhere. With no label on it, it has no lid either. */
/** What it is lettered in, which is what is in the tin. */
export const WHITE = '#f1f5f2';
export function lettered(ctx: Ctx, text: string, x: number, y: number): void {
  for (const [dx, dy] of [[0, PIXEL], [PIXEL, 0], [-PIXEL, 0], [0, -PIXEL]]) words(ctx, text, x + dx, y + dy, 9, '#6d3a30');
  words(ctx, text, x, y, 9, WHITE);
}
/** What was wiped off it that night, before it was right: all of it that is left is a smear, and a drop that got away. */
export const smudgeOf = (s: { asked: readonly string[] }): number => (s.asked.includes('lid.sorry') ? 1 : 0) + (s.asked.includes('lid.drink') ? 2 : 0);

export function drawCask(ctx: Ctx, x: number, y: number, size: number, label: string, smudge = 0): void {
  under(ctx, x, y, 30 * size);
  show(ctx, x, y, `cask${size}${label ? 'full' : 'empty'}`, () => {
    const sheet = new Sheet(1, 60, 70);
    const [half, high] = [14.5 * size, Math.round(39 * size)];
    const oak = ['#eab678', '#cf9150', '#b57440', '#965636', '#6d3a30'].map(rgb);
    const iron = ['#d5dbe0', '#949cab', '#646a80', '#434460'].map(rgb);
    const wide = (k: number) => half * (1 - 0.17 * ((k - 0.5) * 2) ** 2);
    const hoops = high > 24 ? [0.07, 0.17, 0.9] : [0.18, 0.78];
    const [thick, dip] = [high > 24 ? 2 : 1, Math.max(1, Math.round(2.6 * size))];
    const staves = high > 24 ? 6 : 4;
    sheet.next();
    for (let j = 0; j < high; j++) {
      const w = wide(j / high);
      for (let i = Math.round(-w); i < Math.round(w); i++) {
        const u = (i + 0.5) / w;
        const drop = Math.round(dip * Math.sqrt(Math.max(0, 1 - u * u)));
        // Where a stave is round the side, it is seen narrower.
        const at = ((Math.asin(Math.max(-1, Math.min(1, u))) / Math.PI + 0.5) * staves);
        const stave = Math.floor(at);
        const seam = i + 1 < Math.round(w) && Math.floor((Math.asin(Math.min(1, (i + 1.5) / w)) / Math.PI + 0.5) * staves) !== stave;
        const shade = u < -0.86 ? 1 : u < -0.3 ? 0 : u < 0.1 ? 1 : u < 0.62 ? 2 : 3;
        let c = seam ? oak[Math.min(4, shade + 2)] : oak[Math.min(4, shade + (stave % 3 === 1 ? 0.5 : 0) >= shade + 1 ? shade + 1 : shade)];
        const hoop = hoops.findIndex(h => Math.round(h * high) <= j && j < Math.round(h * high) + thick);
        if (hoop >= 0) c = iron[u < -0.7 ? 1 : u < -0.35 ? 0 : u < 0.35 ? 1 : u < 0.75 ? 2 : 3];
        else if (hoops.some(h => Math.round(h * high) + thick === j)) c = towards(c, DUSK, 0.35);
        sheet.dot(i, j - high + 1 + drop - dip, c);
      }
    }
    // Grain and a knot, where a cooper would have looked twice.
    if (high > 24) {
      const y0 = Math.round(-high * 0.42);
      for (const [dx, dy, long] of [[-7, 0, 4], [3, -3, 5], [7, 2, 3]]) sheet.box(dx, y0 + dy, 1, long, oak[3]);
      if (!label) {
        sheet.box(-3, y0 + 2, 2, 2, oak[3]);
        sheet.dot(-3, y0 + 2, oak[4]);
      }
    }
    // The end of it, seen a little from above.
    const [ew, eh] = [wide(0), Math.max(2, 3.9 * size)];
    const lid = -high - dip + 1;
    const across = (j: number, rx: number, ry: number) => Math.round(rx * Math.sqrt(Math.max(0, 1 - (j / (ry + 0.25)) ** 2)));
    for (let j = -Math.round(eh); j <= Math.round(eh); j++) {
      const [out, inner] = [across(j, ew, Math.round(eh)), Math.abs(j) < Math.round(eh) ? across(j, ew - 2, Math.round(eh) - 1) : 0];
      for (let i = -out; i < out; i++) {
        const inside = label ? (i % 5 === 0 ? oak[3] : i < 2 ? oak[1] : oak[2]) : j < 0 ? rgb('#5a3030') : rgb('#33202c');
        sheet.dot(i, lid + j + 1, i >= -inner && i < inner ? inside : oak[i > 2 && j >= 0 ? 2 : 0]);
      }
    }
    return sheet.finish();
  });
  if (smudge & 1) for (const [dx, dy, w, h] of [[-15, -43, 8, 2], [-13, -41, 10, 2], [-15, -39, 2, 6], [-11, -39, 2, 12]]) slab(ctx, '#dcc3a0', x + dx, y + dy, w, h);
  if (smudge & 2) for (const [dx, dy, w, h] of [[3, -17, 12, 2], [5, -15, 8, 2], [11, -13, 2, 4], [7, -13, 2, 8]]) slab(ctx, '#dcc3a0', x + dx, y + dy, w, h);
  if (!label.trim()) return;
  // Four letters are as many as go between its edges, so a longer word is broken there.
  const rows = label.split(' ').flatMap(word => word.match(/.{1,4}/gu)!);
  // An accent wants a pixel more over it, and two lines can stand farther apart than three.
  const gaps = rows.map((row): number => (rows.length < 3 || /[ÍÌ]/.test(row) ? 7 : 6));
  let foot = -Math.round(size * 17.5) - Math.floor(gaps.reduce((n, g) => n + g) / 2);
  rows.forEach((row, i) => {
    foot += gaps[i];
    lettered(ctx, row, x, y + foot * PIXEL);
  });
}

/** For the test. */
export const ANIMALS: readonly Drawing[] = [
  ...drawings(COW_PAINT, COW, COW_EYES, ...Object.values(JAW)), ...drawings(DONKEY_PAINT, DONKEY, ...Object.values(DONKEY_JAW)), ...drawings(DROP, DRIP), ...drawings(GULL_PAINT, GULL, GULL_HEAD, GULL_LAUGH, SWALLOWED),
  ...drawings(CRAB_PAINT, CRAB, EYES, EYES_SHUT, CLAW, BOTTLE), ...drawings(FLOWER_PAINT, FLOWER), ...drawings(DOG_PAINT, DOG, ...Object.values(DOG_JAW)), ...drawings(SHEEP_PAINT, SHEEP), ...drawings(CAT_PAINT, CAT),
  ...drawings(HAT_PAINT, HAT, HAT_SAT_ON, ...FEATHERS, ...FLATTENED, CUSHION, PLUMPED), ...drawings(TIN_PAINT, TIN)
];
