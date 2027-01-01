/**
 * The cow: a head that is a drawing, and under it a great deal of animal, with
 * its hips and its brisket in the right places and a coat that hangs in pieces.
 */
import { bones, foreleg, hoof, lines, mass, now, on, round, shadow, show, sway, tones, tuft } from './beast';
import type { Ctx } from './brush';
import { mouthAt, rgb, Sheet, type Paint, type Picture } from './figure';
import { facet, type Tones } from './planes';
import { draw, drawings, rowsOf, type Drawing } from './puppet';

type Letters = Readonly<Record<string, Paint>>;
type Mouth = 0 | 1 | 2;

/*
 * L G g e  her hair, light to dark     P p q  her muzzle, light to dark
 * X x      her glasses, and the sky in them    n  a nostril    m M T  her mouth
 */
const COW = `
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
const JAW: Record<Mouth, string> = {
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
const COW_PAINT: Letters = {
  L: rgb('#ec9a50'), G: rgb('#bd6230'), g: rgb('#963f27'), e: rgb('#672a27'), P: rgb('#f8cdb0'), p: rgb('#e0a08c'), q: rgb('#b46d6e'), n: rgb('#6d3340'),
  X: rgb('#231d33'), x: rgb('#8fb4d8'), m: rgb('#7c3a42'), M: rgb('#4f1a30'), T: rgb('#e2817f'), E: [255, 253, 246], K: rgb('#231d33')
};
/** What the glasses were for: eyes that have seen a great deal of weather. In place of the rows of COW from the ninth. */
const COW_EYES = rowsOf(`
  .GgGGGgGGLGgGGGgGGGgge
  .gGgGGggGLGgGgGGgGGgge
  .gGmmmmmGGgemmmmmGGge.
  ..gGEKKGGPPPGEKKGGgge.
  ..egGGGGPPPPpGGGGggee.`);
/** Her sunglasses, put up for something that has to be seen properly. */
const PEERING = rowsOf(COW).map((row, j, all) => {
  const plain = (r: string) => r.replace(/[Xx]/g, 'G');
  if (j >= 4 && j <= 8) return [...plain(row)].map((c, i) => (/[Xx]/.test(all[j + 5][i] ?? '') ? all[j + 5][i] : c)).join('');
  if (j < 9 || j > 13) return plain(row);
  const eyes = ['.....................', '...EEEE.....EEEE.....', '...EKKE.....EKKE.....', '...EKKE.....EKKE.....', '.....................'][j - 9];
  return [...plain(row)].map((c, i) => (c !== '.' && 'EK'.includes(eyes[i] ?? '.') ? eyes[i] : c)).join('');
});


const HAIR = tones('#f2a652', '#cc6d31', '#ad5130', '#87372d', '#5b2229');
const FAR = tones('#a9502f', '#8c3d2d', '#77312b', '#5f2629', '#451b26');
const HORN = tones('#fff3d2', '#e0c698', '#c0a07c', '#957460', '#6a4c4a');
const TOE = tones('#8a7468', '#5f4a4c', '#4a383e', '#34262f', '#241a26');

/** Lying down; up behind, as cows do it, and still on her knees in front; and up. */
export type Got = 0 | 1 | 2;
type Glasses = 'on' | 'folded' | 'away' | 'up';

/** Her head from the front, by its top left corner: horns out and then up, ears that hang out sideways under them. */
function face(sheet: Sheet, x: number, top: number, mouth: Mouth, glasses: Glasses, chew = 0, flick = 0): void {
  for (const s of [-1, 1]) {
    const pts = (...p: number[]) => p.map((v, i) => (i % 2 ? top + v : x + 12 + s * v));
    const lit = s < 0 ? pts(8, 4, 16, 4, 20, 1, 21, -4, 22, -4, 21, 3, 17, 6, 8, 6) : pts(8, 4, 15, 4, 19, 1, 20, -4, 21, -4, 20, 2, 16, 5, 8, 6);
    mass(sheet, HORN[1], pts(7, 4, 15, 4, 19, 1, 20, -5, 23, -6, 24, 0, 22, 5, 17, 9, 7, 10), [HORN[3], ...pts(8, 8, 16, 7, 21, 3, 23, -2, 25, -2, 24, 6, 17, 11, 7, 11)], [HORN[0], ...lit], [TOE[1], ...pts(19, -9, 25, -9, 25, -2, 19, -1)], [TOE[3], ...(s < 0 ? pts(19, -9, 21, -9, 22, -2, 19, -1) : pts(22, -9, 25, -9, 25, -2, 23, -1))]);
  }
  const ear = (c: Tones, s: number, up: number) => {
    const pts = (...p: number[]) => p.map((v, i) => (i % 2 ? top + v + (p[i - 1] > 14 ? up : 0) : x + 12 + s * v));
    mass(sheet, c[1], pts(10, 9, 17, 10, 21, 13, 19, 17, 14, 17, 10, 15), [c[0], ...pts(10, 9, 17, 10, 21, 13, 17, 12, 10, 11)], [COW_PAINT.q, ...pts(12, 13, 18, 13, 17, 15, 12, 15)], [c[3], ...pts(10, 15, 17, 15, 20, 14, 20, 18, 10, 18)]);
  };
  ear(HAIR, -1, flick);
  ear(FAR, 1, 0);
  const rows = glasses === 'up' ? PEERING : rowsOf(COW);
  if (glasses === 'folded' || glasses === 'away') rows.splice(9, COW_EYES.length, ...COW_EYES);
  draw(sheet, COW_PAINT, rowsOf(JAW[mouth]), x + chew, top + rows.length);
  sheet.join();
  draw(sheet, COW_PAINT, rows, x, top);
}

type Lay = (x: number, y: number) => readonly [number, number];
/**
 * All of her between the legs and the head, `lay` putting each point where it
 * goes: withers, a back with a dip in it, a hip bone, a rump, and a coat down to
 * her knees that nobody has ever cut.
 */
function trunk(sheet: Sheet, lay: Lay, size: number, floor = 99): void {
  const p = (...pts: number[]) => pts.flatMap((v, i) => (i % 2 ? [] : (([a, b]) => [a, Math.min(floor, b)])(lay(v, pts[i + 1]))));
  mass(sheet, HAIR[1], p(-17, -21, -16, -32, -11, -41, 0, -43, 11, -40, 20, -42, 27, -39, 31, -32, 30, -20, 26, -16, 10, -14, -2, -13, -13, -11),
    [HAIR[0], ...p(-18, -28, -12, -43, 0, -45, 11, -42, 20, -44, 29, -39, 26, -36, 20, -38, 11, -36, 1, -38, -8, -36, -13, -28)],
    [HAIR[2], ...p(-18, -20, -6, -20, 10, -23, 24, -23, 33, -33, 33, -10, -18, -8)],
    [HAIR[3], ...p(-18, -14, -4, -16, 12, -19, 25, -19, 28, -30, 33, -34, 33, -10, -18, -8)]);
  if (size < 0.5) return;
  const hair = (c: Tones, all: readonly (readonly number[])[]) => {
    for (const [x, y, wide, dx, dy] of all) {
      const [[a, b], [e, f]] = [lay(x, y), lay(x + dx, y + dy)];
      if (b > floor - 2) continue;
      tuft(sheet, c, a, b, Math.max(2, wide * size), e - a, Math.min(floor, f) - b);
      sheet.join();
    }
  };
  // The under coat, whose ends are what one sees of a hem; then what hangs from her back over it.
  hair([HAIR[2], HAIR[3], HAIR[3], HAIR[4], HAIR[4]], [[-15, -16, 6, -1, 8], [-8, -16, 6, 1, 6], [-1, -17, 6, -1, 8], [6, -18, 6, 1, 7], [13, -19, 6, -1, 6], [19, -20, 6, 1, 7]]);
  hair(HAIR, [[-14, -31, 6, -2, 13], [-6, -29, 7, -1, 12], [2, -28, 7, -2, 10], [10, -29, 7, 0, 11], [18, -30, 6, 1, 12], [24, -31, 6, 2, 13]]);
  hair([HAIR[0], HAIR[1], HAIR[1], HAIR[2], HAIR[3]], [[-9, -40, 7, -3, 12], [0, -40, 8, -2, 13], [9, -38, 7, 0, 11], [17, -40, 8, 2, 13]]);
}

/** One leg of hers: hair to the knee or the hock, a short bone under that, and a hoof in two halves. */
function leg(sheet: Sheet, c: Tones, lay: Lay, size: number, x: number, hind: boolean, reach = 0, up = 0): void {
  const at = (px: number, py: number, w: number): [number, number, number] => [...lay(px, py), Math.max(2, w * size)];
  const [kx, fx] = [x + reach * 0.4 + (hind ? 2 : -0.5) + (up ? (hind ? 1 : -2) : 0), x + reach];
  bones(sheet, c, [at(x, -19, hind ? 12 : 10), at(kx, -9 - up * 0.6, hind ? 7 : 7.6), at(kx, -8 - up * 0.6, 5.4), at(fx, -3 - up, 5), at(fx, -1 - up, 6)]);
  if (size < 0.35) return;
  if (size > 0.6) lines(sheet, c[3], [...lay(x - 1, -14), ...lay(kx + 1, -9 - up * 0.6)]);
  const [hx, hy] = lay(fx - 0.5, -up);
  hoof(sheet, hx, hy, Math.max(3, Math.round(7 * size)), up > 3, TOE, Math.max(2, Math.round(4 * size)));
  if (size > 0.6) lines(sheet, TOE[4], [Math.round(hx), hy - 2, Math.round(hx), hy]);
}

function tail(sheet: Sheet, lay: Lay, size: number, turn: number): void {
  const at = (x: number, y: number, w: number): [number, number, number] => [...lay(x, y), Math.max(2, w * size)];
  bones(sheet, FAR, [at(28, -38, 4), at(32, -34, 4), at(33 + turn * 0.4, -24, 3)]);
  if (size < 0.35) return;
  const p = (...pts: number[]) => pts.flatMap((v, i) => (i % 2 ? [] : lay(v, pts[i + 1])));
  mass(sheet, HAIR[2], p(31 + turn * 0.4, -26, 35 + turn * 0.4, -26, 38 + turn, -18, 36 + turn, -10, 34 + turn, -13, 32 + turn, -8, 30 + turn, -15), [HAIR[1], ...p(31 + turn * 0.4, -26, 33 + turn * 0.4, -26, 33 + turn, -16, 32 + turn, -7, 29 + turn, -15)], [HAIR[3], ...p(35 + turn * 0.4, -26, 39 + turn, -18, 36 + turn, -8, 35 + turn, -17)]);
}

function cow(mouth: Mouth, chew: number, breath: number, wag: number, ear: boolean, got: Got = 0, glasses: Glasses = 'on', way: 1 | -1 = 1): Picture {
  const sheet = new Sheet(way, 116, 84);
  // What there is under her when she is down is only what there was before, nearer to the ground.
  const drop = (x: number) => (got === 2 ? 0 : got === 0 ? 14 : 14 - Math.round(Math.min(1, Math.max(0, (x + 14) / 30)) * 13));
  const lay: Lay = (x, y) => [x, y + drop(x) - (y < -30 ? breath : 0)];
  const straight: Lay = (x, y) => [x, y];
  tail(sheet, got ? lay : (x, y) => [x - 1, Math.min(-1, y + 15)], 1, wag);
  if (got) {
    leg(sheet, FAR, straight, 1, 18, true);
    leg(sheet, HAIR, straight, 1, 25, true);
    if (got === 2) {
      leg(sheet, FAR, straight, 1, -4, false);
      leg(sheet, HAIR, straight, 1, -11, false);
    }
  }
  trunk(sheet, lay, 1, got === 2 ? 99 : -2);
  // Folded under her, with the hock and the knee where they come when one sits on them.
  if (!got) {
    mass(sheet, HAIR[1], [4, -1, 5, -5, 14, -6, 18, -13, 25, -13, 29, -7, 28, 0, 5, 0], [HAIR[0], 13, -6, 18, -14, 25, -14, 27, -11, 20, -10, 15, -5, 5, -4, 5, -6], [HAIR[3], 30, -9, 25, -5, 14, -2, 4, -2, 4, 1, 30, 1]);
    hoof(sheet, 3, 0, 6, false, TOE, 4);
  }
  if (got < 2) {
    mass(sheet, FAR[1], [-14, -1, -12, -7, -2, -8, 2, -3, 1, 0, -14, 0], [FAR[3], -14, -2, 3, -3, 3, 1, -14, 1]);
    if (glasses !== 'folded') mass(sheet, HAIR[1], [-24, -5, -13, -7, -6, -11, 1, -8, 1, -2, -6, 0, -24, 0], [HAIR[0], -24, -6, -13, -8, -6, -12, 0, -9, -6, -8, -12, -4, -24, -3], [HAIR[3], -24, -1, -11, -2, -4, -4, 2, -4, 2, 1, -24, 1]);
    if (glasses !== 'folded') hoof(sheet, -26, 0, 6, false, TOE, 5);
    if (glasses !== 'folded') lines(sheet, TOE[4], [-26, -2, -26, 0]);
  }
  const top = -38 - breath - (got === 2 ? 14 : got ? 1 : 0);
  face(sheet, -22, top, mouth, glasses, chew, ear ? -2 : 0);
  // What she is chewing.
  if (!mouth) {
    const [sx, sy] = [-17 + chew, top + rowsOf(COW).length];
    for (const [dx, dy] of [[0, 0], [-1, 0], [-2, -1], [-3, -1], [-4, -2 - Math.abs(chew)]]) sheet.dot(sx + dx, sy + dy, rgb('#6f9a4a'));
    sheet.box(sx - 6, sy - 4 - Math.abs(chew), 2, 2, rgb('#fff3d0'));
    sheet.dot(sx - 6, sy - 3 - Math.abs(chew), rgb('#f0b83c'));
  }
  // Folded, one arm over the other, and held out to be looked at before they are put away.
  if (glasses === 'folded') {
    foreleg(sheet, HAIR, [-5, -8], [-30, -10], -1, 8, () => hoof(sheet, -32, -9, 5, false, TOE, 5));
    draw(sheet, COW_PAINT, rowsOf(`
      XXXXXXXXXXX
      XxXXXXXxXXX
      XXXXXXXXXX.
      .XXX..XXX..`), -39, -18);
  }
  return sheet.finish();
}

/** Her head from the side, with her nose up. */
function profile(sheet: Sheet, lay: Lay, size: number): void {
  const p = (...pts: number[]) => pts.flatMap((v, i) => (i % 2 ? [] : lay(v, pts[i + 1])));
  const horn = (dx: number, c: Tones) => mass(sheet, c[1], p(dx - 15, -53, dx - 20, -57, dx - 26, -58, dx - 30, -62, dx - 30, -69, dx - 27, -70, dx - 26, -64, dx - 22, -62, dx - 15, -59), [c[0], ...p(dx - 15, -60, dx - 22, -63, dx - 26, -65, dx - 27, -71, dx - 29, -71, dx - 28, -62, dx - 15, -57)], [TOE[2], ...p(dx - 32, -72, dx - 24, -72, dx - 24, -67, dx - 32, -66)]);
  horn(5, [HORN[1], HORN[2], HORN[2], HORN[3], HORN[4]]);
  mass(sheet, HAIR[1], p(-16, -20, -18, -30, -25, -36, -32, -40, -32, -52, -26, -58, -16, -58, -10, -50, -4, -44, 2, -38, 0, -26, -6, -18),
    [HAIR[3], ...p(-18, -20, -20, -32, -28, -39, -20, -41, -13, -34, -10, -20)],
    [HAIR[2], ...p(-13, -34, -20, -42, -8, -48, 4, -44, 4, -20, -8, -18)]);
  // A mane down the front of her and more of it behind, into the rest.
  if (size > 0.4) {
    sheet.join();
    const at = (x: number, y: number, wide: number, dx: number, dy: number, c: Tones) => {
      const [a, b] = lay(x, y);
      tuft(sheet, c, a, b, Math.max(2, wide * size), dx * size, dy * size);
      sheet.join();
    };
    const dim: Tones = [HAIR[1], HAIR[2], HAIR[2], HAIR[3], HAIR[4]];
    for (const [x, y, wide, dx, dy] of [[-19, -28, 6, 2, 13], [-12, -26, 6, 1, 13]]) at(x, y, wide, dx, dy, dim);
    for (const [x, y, wide, dx, dy] of [[-22, -40, 6, 3, 14], [-15, -40, 7, 3, 15], [-8, -38, 7, 3, 15], [-1, -36, 7, 3, 14]]) at(x, y, wide, dx, dy, HAIR);
  }
  mass(sheet, COW_PAINT.P, p(-31, -52, -38, -53, -43, -50, -43, -45, -39, -42, -31, -41), [COW_PAINT.p, ...p(-44, -47, -37, -47, -31, -44, -31, -40, -44, -41)]);
  if (size > 0.4) {
    const [nx, ny] = lay(-41, -50);
    sheet.box(nx, ny, Math.max(1, Math.round(2 * size)), Math.max(1, Math.round(2 * size)), COW_PAINT.n);
    lines(sheet, COW_PAINT.m, p(-42, -45, -34, -44));
  }
  // The ear hangs back, and the fringe comes down over the eye that would have been looking at you.
  mass(sheet, FAR[1], p(-14, -53, -5, -51, -2, -47, -6, -44, -14, -48), [FAR[3], ...p(-14, -49, -4, -47, -5, -43, -14, -46)]);
  mass(sheet, HAIR[1], p(-10, -57, -15, -61, -24, -60, -31, -55, -33, -46, -29, -48, -27, -42, -24, -47, -21, -40, -18, -47, -13, -42, -12, -50), [HAIR[0], ...p(-14, -62, -25, -62, -33, -55, -34, -45, -28, -52, -20, -57, -13, -58)], [HAIR[3], ...p(-20, -50, -10, -56, -10, -40, -22, -38)]);
  if (size > 0.6) lines(sheet, HAIR[3], p(-24, -47, -22, -54), p(-29, -48, -27, -54), p(-18, -47, -16, -54));
  horn(0, HORN);
}

/**
 * On her way somewhere, `size` of what she is when she lies on the beach.
 * Smaller, she is drawn again and not shrunk, so that every pixel of her stays
 * a pixel. In her glasses she has her face to us, and without them her nose up.
 */
function walking(size: number, step: number, way: 1 | -1, glasses = false): Picture {
  const sheet = new Sheet(way > 0 ? -1 : 1, 116, 90);
  const bob = (step % 2) * 2;
  const lay: Lay = (x, y) => [x * size, (y - bob) * size];
  const ground: Lay = (x, y) => [x * size, y * size];
  // A trot: a foreleg goes with the hind leg across from it.
  const gait = (at: number): [number, number] => [[-7, -1, 6, 0][at % 4], [1, 0, 0, 6][at % 4]];
  tail(sheet, lay, size, step === 1 ? 2 : step === 3 ? -1 : 0);
  leg(sheet, FAR, ground, size, 19, true, ...gait(step + 2));
  leg(sheet, FAR, ground, size, -4, false, ...gait(step));
  leg(sheet, HAIR, ground, size, 24, true, ...gait(step));
  leg(sheet, HAIR, ground, size, -11, false, ...gait(step + 2));
  trunk(sheet, lay, size);
  if (glasses) face(sheet, -22, -52 - bob, 0, 'on');
  else profile(sheet, lay, size);
  return sheet.finish();
}

/** Where she goes, which is up the path to the house: the point she stands on, and how large she is there. */
const HOMEWARD = [[1112, 310, 1], [1150, 290, 0.92], [1172, 262, 0.76], [1200, 240, 0.62], [1246, 218, 0.5], [1230, 200, 0.42], [1188, 176, 0.32], [1204, 156, 0.26], [1246, 138, 0.2], [1280, 118, 0.14]] as const;

/** Rained on, she puts her glasses away, gets up and goes home, all of it with dignity: `age` seconds since she had enough. */
export function drawLeaving(ctx: Ctx, x: number, y: number, age: number): void {
  if (age < 0.95) {
    const [got, glasses]: [Got, 'on' | 'folded' | 'away'] = age < 0.12 ? [0, 'on'] : age < 0.42 ? [0, 'folded'] : age < 0.55 ? [0, 'away'] : age < 0.75 ? [1, 'away'] : [2, 'away'];
    shadow(ctx, x, y - 2, 60);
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
  shadow(ctx, at(0), at(1), 50 * size);
  show(ctx, at(0), at(1), ['trot', size, step, face].join(), () => walking(size, step, face));
}

/** The cow, on her towel, in her sunglasses. */
export function drawCow(ctx: Ctx, x: number, y: number, talking: boolean, clock: number): void {
  shadow(ctx, x, y - 2, 60);
  const mouth = mouthAt({ talking, clock });
  const chew = talking ? 0 : [0, -1, -1, 0, 1, 1][round(clock, 1.5, 6)];
  const [breath, tail, ear] = [+now(clock, 1.4, 0.2), sway(clock, 1.1, 2), now(clock, 0.9, 0.96)];
  show(ctx, x, y, ['cow', mouth, chew, breath, tail, ear].join(), () => cow(mouth, chew, breath, tail, ear));
}

/** On her feet, as she is when she is on her way somewhere: `got` is how far up she is, and `back` has her looking the other way, in case it was meant for somebody else. */
export function drawCowUp(ctx: Ctx, x: number, y: number, talking: boolean, clock: number, got: Got = 2, back = false): void {
  shadow(ctx, x, y - 2, 60);
  const mouth = mouthAt({ talking, clock });
  const [tail, ear] = [sway(clock, 1.1, 2), now(clock, 0.9, 0.96)];
  show(ctx, x, y, ['cowUp', mouth, tail, ear, got, back].join(), () => cow(mouth, 0, 0, tail, ear, got, 'on', back ? -1 : 1));
}

/** Walking, all of her size: `step` of four. */
export function drawCowWalking(ctx: Ctx, x: number, y: number, step: number, face: 1 | -1): void {
  shadow(ctx, x, y - 2, 50);
  show(ctx, x, y, ['trots', step, face].join(), () => walking(1, step, face, true));
}


const CLOTH = [tones('#fffaf0', '#f3e4cc', '#e0cbbf', '#c3a8ac', '#8f7488'), tones('#7cc0c0', '#4f9dab', '#3f8098', '#2f6480', '#254a68')] as const;
const WOOD = tones('#e8bc7c', '#c08c54', '#9c6844', '#744838', '#50303a');
/** At home, with her feet up, a cup of something and the sun where she had it put. */
function lounging(mouth: Mouth, lift: number, breath: number, talking: boolean, peers: boolean): Picture {
  const sheet = new Sheet(1, 112, 96);
  // The chair: two sticks one way, two the other, and a man at the shop who showed her once.
  const stick = (...p: number[]) => mass(sheet, WOOD[1], [p[0], p[1], p[0] + 4, p[1], p[2] + 4, p[3], p[2], p[3]], [WOOD[0], p[0], p[1], p[0] + 1.4, p[1], p[2] + 1.4, p[3], p[2], p[3]], [WOOD[3], p[0] + 2.8, p[1], p[0] + 5, p[1], p[2] + 5, p[3], p[2] + 2.8, p[3]]);
  stick(-6, -16, 26, 1);
  stick(36, -49, 2, 1);
  sheet.next();
  for (let i = 0; i < 60; i++) {
    const k = i / 59;
    const [x, y] = [37 - k * 40, -47 + k * 33 + Math.sin(k * Math.PI) * 9];
    for (let j = 0; j < 7; j++) sheet.dot(x, y + j, CLOTH[Math.floor(i / 6) % 2][j < 2 ? 0 : j > 4 ? 3 : 1]);
  }
  // A stool, for the feet.
  for (const s of [-39, -26]) mass(sheet, WOOD[2], [s, -8, s + 4, -8, s + (s < -30 ? 2 : 6), 1, s + (s < -30 ? -1 : 3), 1], [WOOD[3], s + 2, -8, s + 5, -8, s + (s < -30 ? 3 : 7), 1, s + (s < -30 ? 1 : 5), 1]);
  mass(sheet, WOOD[1], [-41, -11, -21, -11, -21, -7, -41, -7], [WOOD[0], -41, -11, -21, -11, -22, -10, -41, -10], [WOOD[3], -41, -8, -21, -8, -21, -7, -41, -7]);
  // Her tail, over the side.
  const lay: Lay = (x, y) => [x - 9, Math.min(-1, y + 22)];
  tail(sheet, lay, 0.8, lift);
  const limb = (c: Tones, dy: number) => mass(sheet, c[1], [12, -20 + dy, 0, -23 + dy, -9, -22 + dy, -19, -18 + dy, -30, -17 + dy, -30, -11 + dy, -18, -11 + dy, -6, -13 + dy, 6, -10 + dy, 14, -11 + dy], [c[0], 12, -21 + dy, 0, -24 + dy, -9, -23 + dy, -19, -19 + dy, -30, -18 + dy, -30, -15 + dy, -18, -16 + dy, -8, -19 + dy, 2, -20 + dy], [c[3], -30, -13 + dy, -18, -13 + dy, -7, -16 + dy, 14, -13 + dy, 14, -8 + dy, -30, -9 + dy]);
  const sole = (x: number, y: number) => {
    mass(sheet, TOE[1], [x, y, x + 5, y, x + 6, y + 3, x + 6, y + 8, x, y + 8], [TOE[0], x, y, x + 2, y, x + 2, y + 7, x, y + 7], [TOE[3], x + 4, y, x + 7, y, x + 7, y + 8, x + 4, y + 8]);
    lines(sheet, TOE[4], [x, y + 4, x + 3, y + 4]);
  };
  limb(FAR, -3);
  sole(-37, -22);
  // Shoulders that have found the back of the chair, and a stomach that has found the rest of it.
  mass(sheet, HAIR[1], [2, -12, -3, -20, 1, -29, 5, -38, 11, -42, 24, -42, 29, -34, 28, -24, 24, -15, 14, -10], [HAIR[0], -4, -20, 0, -30, 4, -39, 11, -44, 24, -44, 20, -39, 11, -36, 6, -28, 3, -18], [HAIR[2], 8, -10, 16, -20, 20, -32, 30, -38, 30, -8], [HAIR[3], 12, -8, 20, -20, 25, -34, 31, -36, 30, -8]);
  for (const [x, y, wide, dx, dy] of [[4, -30, 6, -3, 12], [11, -29, 6, -2, 14], [18, -31, 6, 0, 13], [7, -38 - breath, 6, -2, 13], [15, -38 - breath, 7, 0, 12]]) {
    tuft(sheet, HAIR, x, y, wide, dx, dy);
    sheet.join();
  }
  limb(HAIR, 1);
  lines(sheet, HAIR[3], [-8, -17, -6, -13], [4, -19, 0, -16]);
  sole(-35, -18);
  // The cup, saucer and all.
  const cup = talking ? -26 - lift : -28 + breath;
  foreleg(sheet, HAIR, [8, -32], [-14, cup + 6], -1, 8, () => {
    mass(sheet, TOE[1], [-19, cup + 3, -13, cup + 3, -12, cup + 8, -17, cup + 8], [TOE[3], -15, cup + 3, -12, cup + 3, -12, cup + 9, -16, cup + 8]);
  });
  const china = tones('#ffffff', '#f3eef2', '#dcd4e0', '#b8aec6', '#8a7e9c');
  mass(sheet, china[1], [-22, cup + 2, -9, cup + 2, -10, cup + 4, -21, cup + 4], [china[3], -22, cup + 3, -9, cup + 3, -9, cup + 4, -22, cup + 4]);
  sheet.next();
  sheet.box(-21, cup - 3, 2, 3, china[3]);
  mass(sheet, china[1], [-19, cup - 4, -11, cup - 4, -12, cup + 1, -14, cup + 2, -17, cup + 2, -18, cup + 1], [china[3], -13, cup - 4, -10, cup - 4, -10, cup + 2, -14, cup + 2]);
  facet(on(sheet), rgb('#d9443f'), -20, cup - 2, -10, cup - 2, -10, cup - 1, -20, cup - 1);
  // And her head, against the back of it.
  face(sheet, 0, -62 - breath, mouth, peers ? 'up' : 'on');
  return sheet.finish();
}

export function drawCowHome(ctx: Ctx, x: number, y: number, talking: boolean, clock: number, peers = false): void {
  shadow(ctx, x - 6, y, 66);
  const mouth = mouthAt({ talking, clock });
  const [lift, breath] = [talking ? Math.round(Math.sin(clock * 5) * 1.5) : 0, now(clock, 1.9, 0.2) ? 1 : 0];
  show(ctx, x, y, ['home', mouth, lift, breath, talking, peers].join(), () => lounging(mouth, lift, breath, talking, peers));
}

export const COWS: readonly Drawing[] = drawings(COW_PAINT, COW, COW_EYES, PEERING, ...Object.values(JAW));
