/**
 * Everybody with more legs than a person, or fewer, and the things that lie
 * about. As with Paco, a head is a drawing, a pixel at a time, and what moves is
 * posed round it. They all look to the left, which is where he comes from.
 */
import { slab, under, words, type Ctx } from './brush';
import { ramp, rgb, Sheet, towards, DUSK, SUN, type Paint, type Picture, type Ramp } from './figure';
import { mass, now, round, show, sway, tones } from './beast';
import { COWS } from './cow';
import { DOGS } from './dog';
import { DONKEYS } from './donkey';
import { SHEEP } from './flock';
import type { Tones } from './planes';
import { draw, drawings, rowsOf, type Drawing } from './puppet';
import { PIXEL } from './pixels';

type Letters = Readonly<Record<string, Paint>>;

/** Any shape with corners, its points in pixels. */
function shape(sheet: Sheet, c: Ramp | Paint, ...pts: number[]): void {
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
 * W w s  white, and its shade     G g l  his back, and the light along it
 * K      the ends of his wings    Y y    beak, light and dark
 */
const GULL = `
  ..WWWWWWWllg...........
  .WWWWWWWllGGGgg........
  WWWWWWWllGGGGGGGgg.....
  WWWWWWwlGGGGGGGGGGgg...
  WWWWWWwlGGGGggGGGGGgKK.
  WWWWWWWwGGggllGGGGggKKK
  .WWWWWWWwwgglGGGggKKwKK
  ..WWWWWWWWWwwgggggKKKK.
  ...wWWWWWWWWwwwsss.....
  .....swwwwwsss.........`;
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

const GULL_LEG = tones('#fbbf6a', '#f2a546', '#c9742c', '#a85a2c', '#7a3c2a');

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
    // Two legs with a knee that goes the wrong way, and feet with something between the toes.
    for (const [dx, c] of [[3, GULL_LEG[2]], [-2, GULL_LEG[1]]] as const) {
      sheet.next();
      sheet.box(dx + 1, -5, 1, 3, c);
      sheet.box(dx, -2, 1, 2, c);
      sheet.box(dx - 1, -1, 2, 1, c);
      sheet.box(dx - 3, 0, 5, 1, c);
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

export const SHELL = tones('#ff9a70', '#dc5a42', '#b8433c', '#98323f', '#6d2036');
export const FAR_SHELL = tones('#c85444', '#a43c40', '#8f3440', '#7a2a3e', '#561c34');
type At = readonly [number, number];
/** One of a crab's legs: a flat piece up to the knee, and a point from there to the ground. */
export function prong(sheet: Sheet, c: Tones, [x, y]: At, [kx, ky]: At, [fx, fy]: At): void {
  const s = Math.sign(kx - x) || 1;
  mass(sheet, c[1], [x, y - 1.2, kx, ky - 1, kx + s, ky + 0.6, kx - s, ky + 1, x, y + 1.2], [c[0], x, y - 2, kx, ky - 1, kx, ky, x, y - 0.5]);
  mass(sheet, c[2], [kx - s, ky, kx + s, ky, fx + s * 0.6, fy + 1, fx - s * 0.6, fy + 1], [s > 0 ? c[1] : c[0], kx - 1.4, ky, kx, ky, fx, fy + 1, fx - 1, fy + 1]);
  sheet.join();
}
/** An arm in two plates, with a spike at the elbow. */
export function plated(sheet: Sheet, c: Tones, a: At, b: At, d: At): void {
  const piece = ([x0, y0]: At, [x1, y1]: At, w0: number, w1: number) => {
    const far = Math.hypot(x1 - x0, y1 - y0) || 1;
    let [nx, ny] = [-(y1 - y0) / far, (x1 - x0) / far];
    if (nx + ny > 0) [nx, ny] = [-nx, -ny];
    const all = [x0 + nx * w0, y0 + ny * w0, x1 + nx * w1, y1 + ny * w1, x1 - nx * w1, y1 - ny * w1, x0 - nx * w0, y0 - ny * w0];
    mass(sheet, c[1], all, [c[0], all[0], all[1], all[2], all[3], x1 + nx * w1 * 0.2, y1 + ny * w1 * 0.2, x0 + nx * w0 * 0.2, y0 + ny * w0 * 0.2], [c[3], all[6], all[7], all[4], all[5], x1 - nx * w1 * 0.4, y1 - ny * w1 * 0.4, x0 - nx * w0 * 0.4, y0 - ny * w0 * 0.4]);
  };
  piece(a, b, 1.6, 2.4);
  piece(b, d, 2.4, 1.6);
}

function crab(holds: 'bottle' | 'thistle' | null, lift: number, wave: number, step: number, blink: boolean): Picture {
  const sheet = new Sheet(1, 64, 48);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const up = (i + (s > 0 ? 1 : 0)) % 2 ? step : 0;
      prong(sheet, i ? SHELL : FAR_SHELL, [s * 5, -4], [s * (10 + i * 2), -8 + i * 2 - up], [s * (13 + i * 2), -1 + i * 0.5]);
    }
  }
  // Both arms, the one with the treasure held up to the light.
  plated(sheet, SHELL, [6, -5], [13, -7], [12, -12 - lift]);
  plated(sheet, SHELL, [-7, -5], [-13, -5], [-14, -10 - wave]);
  const [cx, cy] = [13, -13 - lift];
  if (holds === 'bottle') draw(sheet, CRAB_PAINT, rowsOf(BOTTLE), cx - 4, cy - 12);
  else if (holds) draw(sheet, FLOWER_PAINT, rowsOf(FLOWER), cx - 4, cy - 12);
  draw(sheet, CRAB_PAINT, rowsOf(CRAB), -9, -10);
  sheet.next();
  sheet.box(-3, -12, 1, 3, SHELL[1]);
  sheet.box(2, -12, 1, 3, SHELL[1]);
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
  ...COWS, ...DONKEYS, ...drawings(GULL_PAINT, GULL, GULL_HEAD, GULL_LAUGH, SWALLOWED),
  ...drawings(CRAB_PAINT, CRAB, EYES, EYES_SHUT, CLAW, BOTTLE), ...drawings(FLOWER_PAINT, FLOWER), ...DOGS, ...SHEEP, ...drawings(CAT_PAINT, CAT),
  ...drawings(HAT_PAINT, HAT, HAT_SAT_ON, ...FEATHERS, ...FLATTENED, CUSHION, PLUMPED), ...drawings(TIN_PAINT, TIN)
];
