/** The saloon of the Number One with nobody in it: kept as she was on the last Saturday, at the slope she stopped at. */
import { hash01 } from '../engine';
import { at, dot, oval, poly, SHADE, slab, stroke, tone, type Ctx } from './brush';
import { board, BRASS, light, near, type Tint } from './inside';
import { WIDTH } from './places';
import { picture } from './tones';

export const WIDE = WIDTH.wreck;
/** Where the boards meet the wall at the way out, and how far down they have gone by the low end. */
export const HIGH = 284;
const FALL = 40 / WIDE;
/** How much lower everything is at a place along her. */
export const down = (x: number): number => x * FALL;
/** Draws in the numbers she was built to, and lays it down the way she lies. */
export function aslant(ctx: Ctx, draw: () => void): void {
  ctx.save();
  ctx.transform(1, FALL, 0, 1, 0, 0);
  draw();
  ctx.restore();
}

/** The portholes with sky in them, the ones with sand, the tables in front with their tops, and the lamps. */
export const PANES = [282, 330, 378] as const;
export const PANE_Y = 82;
export const SANDED = [664, 744] as const;
export const SAND_Y = 122;
export const TABLES = [276, 344, 412, 480] as const;
export const TOP = 232;
export const LAMPS = [214, 452, 612] as const;
export const TILL = [694, 208] as const;

const INK = '#2a1a28';
const MINT = '#a9c9b8';
const TEAK = '#9c5c38';
const STEPS: readonly Tint[] = [[0.42, 0.42, 0.62], [0.54, 0.52, 0.68], [0.68, 0.64, 0.74], [0.82, 0.78, 0.81], [0.96, 0.92, 0.88], [1.08, 1.04, 0.92], [1.2, 1.14, 0.96]];

/** Panels somebody goes over with a cloth on Fridays, a stripe that was the fashion, and teak to the floor. */
function walls(ctx: Ctx): void {
  slab(ctx, MINT, 0, 0, WIDE, 200);
  for (let x = -8, i = 0; x < WIDE; x += 72, i++) {
    if (i % 3 === 1) slab(ctx, tone(MINT, -0.07), x, 30, 72, 160);
    slab(ctx, tone(MINT, -0.32), x, 30, 2, 160);
    slab(ctx, tone(MINT, 0.36), x + 2, 30, 2, 160);
    for (const y of [40, 74, 108, 142, 176]) for (const d of [-6, 6]) dot(ctx, tone(MINT, -0.3), x + d, y);
  }
  // Where the sea has had a look in and been wiped off, as far up as it came.
  for (let x = 560; x < WIDE; x += 2) {
    const y = 178 - Math.floor((x - 560) / 30) * 2 - Math.floor(hash01(x >> 3, 5) * 3) * 2;
    slab(ctx, tone(MINT, -0.16), x, y, 2, 190 - y);
    slab(ctx, tone(MINT, -0.34), x, y, 2, 2);
  }
  for (const [y, h, c] of [[54, 6, '#e07a3c'], [62, 4, '#c0503c'], [68, 2, '#7c3a44']] as const) {
    slab(ctx, c, 0, y - 14, WIDE, h);
    slab(ctx, tone(c, 0.3), 0, y - 14, WIDE, 2);
  }
  // Teak, in tongues.
  slab(ctx, TEAK, 0, 196, WIDE, HIGH - 196);
  for (let x = 0, i = 0; x < WIDE; x += 18, i++) {
    const k = hash01(i, 71);
    const c = k > 0.72 ? tone(TEAK, 0.1) : k < 0.25 ? tone(TEAK, -0.1) : TEAK;
    slab(ctx, c, x, 196, 18, HIGH - 196);
    slab(ctx, tone(TEAK, -0.38), x, 196, 2, HIGH - 196);
    slab(ctx, tone(c, 0.2), x + 2, 200, 2, 60 + k * 20);
    slab(ctx, tone(c, -0.17), x + 8, 214 + k * 24, 2, 18);
  }
  slab(ctx, '#5a3034', 0, 274, WIDE, 10);
  slab(ctx, '#8a4a3e', 0, 274, WIDE, 2);
  // The rail that everybody held on to, and that somebody still polishes.
  slab(ctx, SHADE, 0, 204, WIDE, 4);
  slab(ctx, INK, 0, 192, WIDE, 10);
  slab(ctx, BRASS.g, 0, 194, WIDE, 6);
  slab(ctx, BRASS.h, 0, 194, WIDE, 2);
  slab(ctx, BRASS.G, 0, 198, WIDE, 2);
  for (let x = 40; x < WIDE; x += 96) {
    slab(ctx, INK, x - 2, 188, 12, 20);
    slab(ctx, BRASS.G, x, 190, 8, 16);
    slab(ctx, BRASS.h, x, 190, 2, 14);
    dot(ctx, BRASS.d, x + 4, 202);
  }
}

/** Beams, with a pipe along them that has been painted every spring. */
function overhead(ctx: Ctx): void {
  slab(ctx, '#f6ecd2', 0, -40, WIDE, 68);
  for (let y = 4; y < 24; y += 8) slab(ctx, '#c9b9a2', 0, y, WIDE, 2);
  for (let x = 30; x < WIDE; x += 92) {
    slab(ctx, INK, x - 2, -40, 18, 74);
    slab(ctx, '#8a5a40', x, -40, 14, 72);
    slab(ctx, '#b67c54', x, -40, 3, 72);
    slab(ctx, '#5f3a36', x + 11, -40, 3, 72);
    for (const y of [4, 24]) dot(ctx, BRASS.g, x + 6, y);
  }
  slab(ctx, SHADE, 0, 30, WIDE, 6);
  slab(ctx, INK, 0, 14, WIDE, 10);
  slab(ctx, '#d8604e', 0, 16, WIDE, 6);
  slab(ctx, '#f59a78', 0, 16, WIDE, 2);
  for (let x = 74; x < WIDE; x += 184) {
    slab(ctx, INK, x - 2, 10, 14, 18);
    slab(ctx, BRASS.g, x, 12, 10, 14);
    slab(ctx, BRASS.h, x, 12, 2, 12);
  }
}

/** A carpet of the period: no better in the period. Rows and columns go off to the wall, and the pattern has worn thin where the trays went. */
function carpet(ctx: Ctx): void {
  const rows = [5, 6, 8, 10, 12, 14];
  let top = HIGH;
  rows.forEach((high, r) => {
    const s = 0.8 + r * 0.16;
    const wide = 44 * s;
    slab(ctx, r % 2 ? '#6e2f3e' : '#74333f', 0, top, WIDE + 60, high * 2);
    for (let i = -3; i < WIDE / wide + 3; i++) {
      const x = 380 + (i - 380 / wide + (r % 2) / 2) * wide;
      const [mx, my, h] = [x, top + high, high];
      const worn = r === 2 || r === 3;
      poly(ctx, worn ? '#c0764a' : '#d98a3c', mx - 17 * s, my, mx, my - h + 1, mx + 17 * s, my, mx, my + h - 1);
      poly(ctx, '#7c3a44', mx - 11 * s, my, mx, my - h * 0.62, mx + 11 * s, my, mx, my + h * 0.62);
      poly(ctx, worn ? '#c9a884' : '#e8cf94', mx - 6 * s, my, mx, my - h * 0.36, mx + 6 * s, my, mx, my + h * 0.36);
      slab(ctx, '#4a7a78', x + wide / 2 - 3 * s, my - 1, 6 * s, 2);
    }
    slab(ctx, 'rgba(46,18,50,0.22)', 0, top, WIDE + 60, 2);
    top += high * 2;
  });
  slab(ctx, 'rgba(46,18,50,0.4)', 0, HIGH, WIDE, 6);
}

/** The way out: daylight, and steps that were level once. */
function hatchway(ctx: Ctx): void {
  slab(ctx, INK, 14, 74, 82, 212);
  slab(ctx, '#6a4038', 18, 78, 74, 206);
  slab(ctx, '#b67c54', 18, 78, 74, 2);
  slab(ctx, '#3a2632', 24, 84, 62, 200);
  // The sky at the top is put in live. Under it are five treads with brass on their edges.
  for (let i = 0; i < 6; i++) {
    const y = 160 + i * 21;
    const inset = (5 - i) * 2;
    slab(ctx, '#5c3a34', 24 + inset, y, 62 - inset * 2, 21);
    slab(ctx, '#7a4c3c', 24 + inset, y + 8, 62 - inset * 2, 10);
    slab(ctx, '#d6a068', 24 + inset, y, 62 - inset * 2, 6);
    slab(ctx, BRASS.h, 24 + inset, y + 5, 62 - inset * 2, 2);
    slab(ctx, '#2a1a28', 24 + inset, y + 18, 62 - inset * 2, 3);
  }
  // A little of the beach has come down them, a step at a time.
  for (const [x, y, w] of [[36, 160, 26], [30, 181, 18], [54, 202, 24], [28, 244, 30], [26, 265, 22]] as const) {
    slab(ctx, '#f0d79c', x, y, w, 2);
  }
  for (const x of [20, 86]) {
    slab(ctx, INK, x - 1, 128, 6, 150);
    slab(ctx, BRASS.g, x, 130, 4, 146);
    slab(ctx, BRASS.h, x, 130, 2, 146);
  }
}

/** One of the twenty. */
function belt(ctx: Ctx, x: number, y: number, r: number, turn: number): void {
  slab(ctx, INK, x - 3, y - r - 6, 8, 8);
  slab(ctx, BRASS.g, x - 2, y - r - 5, 5, 6);
  oval(ctx, SHADE, x + 3, y + 4, r + 1);
  oval(ctx, INK, x, y, r + 2);
  oval(ctx, '#f6efdc', x, y, r);
  oval(ctx, '#cfc3b8', x + 1, y + 1, r - 2);
  oval(ctx, '#f6efdc', x, y, r - 2);
  for (let i = 0; i < 4; i++) {
    const a = turn + (i * Math.PI) / 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [p, q] = [r * 0.52, r];
    poly(ctx, '#d8503c', x + c * p - s * 3, y + s * p + c * 3, x + c * q - s * 5, y + s * q + c * 5, x + c * q + s * 5, y + s * q - c * 5, x + c * p + s * 3, y + s * p - c * 3);
  }
  oval(ctx, INK, x, y, r * 0.5 + 1);
  oval(ctx, tone(MINT, -0.16), x + 1, y + 1, r * 0.5 - 1);
}
function belts(ctx: Ctx): void {
  for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) belt(ctx, 116 + i * 29, 100 + r * 44, 13, (i + r * 3) * 0.32);
  for (let i = 0; i < 4; i++) belt(ctx, 482 + i * 38, 82, 14, i * 0.4 + 0.2);
  for (let i = 0; i < 4; i++) belt(ctx, 482 + i * 38, 128, 14, i * 0.3 + 0.7);
}

/** The brass round a porthole, and the bolts. What is in it is somebody else's business. */
export function porthole(ctx: Ctx, x: number, y: number, r: number): void {
  oval(ctx, SHADE, x + 4, y + 6, r + 6);
  oval(ctx, INK, x, y, r + 8);
  oval(ctx, BRASS.G, x, y, r + 6);
  oval(ctx, BRASS.g, x - 1, y - 1, r + 4);
  oval(ctx, BRASS.h, x - 2, y - 2, r + 2);
  oval(ctx, BRASS.g, x, y, r + 2);
  for (let i = 0; i < 6; i++) dot(ctx, BRASS.d, x - 1 + Math.cos(i * 1.047) * (r + 4), y - 1 + Math.sin(i * 1.047) * (r + 4));
  oval(ctx, INK, x, y, r + 1);
}

/** Curtains, which hang straight down whatever the boat does. */
function curtain(ctx: Ctx, x: number, y: number, way: 1 | -1): void {
  const c = '#4f9a96';
  poly(ctx, INK, x - way * 12, y - 2, x + way * 14, y - 2, x + way * 12, y + 70, x - way * 4, y + 70, x - way * 2, y + 40);
  poly(ctx, c, x - way * 10, y, x + way * 12, y, x + way * 10, y + 68, x - way * 2, y + 68, x, y + 40);
  poly(ctx, tone(c, 0.32), x + 2, y, x + 6, y, x + 6, y + 68, x + 2, y + 68);
  poly(ctx, tone(c, -0.3), x + way * 9, y, x + way * 12, y, x + way * 10, y + 68, x + way * 7, y + 68);
  for (const d of [12, 28, 44, 60]) {
    slab(ctx, '#f6e6c4', x + way * 5 - 6, y + d, 12, 2);
  }
}

export const BOAT = `
  ....w....
  ...wws...
  ..wwwss..
  w.wwwss.s
  wwwwwssss
  .wwwssss.`;
export const TIPPED = `
  ....ww...
  .wwwwww..
  wwwwwwsss
  ..wwwssss
  ...sssss.`;
export const LINEN = { w: '#ffffff', s: '#bfc6da' };

/** A table for two: a square cloth on a round top, ironed by somebody with a point to make. `half` is how near it is. */
export function table(ctx: Ctx, x: number, top: number, floor: number, half: number, dim = 0): void {
  const c = tone('#f4ecdc', dim);
  const k = half / 32;
  oval(ctx, 'rgba(38,16,46,0.36)', x + 3, floor + 1, half * 0.8, 5);
  // One leg, and a plate of brass that holds it to the boat.
  slab(ctx, INK, x - 5, top + 20 * k, 10, floor - top - 20 * k);
  slab(ctx, '#8a8f9c', x - 3, top + 20 * k, 6, floor - top - 22 * k);
  slab(ctx, '#d5dbe4', x - 3, top + 20 * k, 2, floor - top - 22 * k);
  slab(ctx, INK, x - 14, floor - 5, 28, 8);
  slab(ctx, BRASS.g, x - 12, floor - 3, 24, 4);
  slab(ctx, BRASS.h, x - 12, floor - 3, 24, 2);
  // Four corners of it hang down, and the nearest is in front.
  const w = half + 2;
  oval(ctx, INK, x, top, w, 8 * k + 2);
  poly(ctx, INK, x - w, top, x + w, top, x + w + 1, top + 30 * k, x + w * 0.8, top + 32 * k, x + w * 0.46, top + 20 * k, x + 2, top + 38 * k, x - 2, top + 38 * k, x - w * 0.46, top + 20 * k, x - w * 0.8, top + 32 * k, x - w - 1, top + 30 * k);
  poly(ctx, tone(c, -0.1), x - half, top + 2, x - half * 0.3, top + 6, x - half * 0.48, top + 18 * k, x - half * 0.84, top + 29 * k, x - half, top + 28 * k);
  poly(ctx, tone(c, -0.24), x + half, top + 2, x + half * 0.3, top + 6, x + half * 0.48, top + 18 * k, x + half * 0.84, top + 29 * k, x + half, top + 28 * k);
  poly(ctx, c, x - half * 0.62, top + 4, x + half * 0.62, top + 4, x + half * 0.5, top + 17 * k, x, top + 36 * k, x - half * 0.5, top + 17 * k);
  poly(ctx, tone(c, -0.13), x + half * 0.2, top + 8, x + half * 0.62, top + 4, x + half * 0.5, top + 17 * k, x, top + 36 * k);
  // A line of red along the hem, which is how he knows whose it is.
  stroke(ctx, '#d8604e', 1, x - half * 0.5, top + 14 * k, x, top + 32 * k, x + half * 0.5, top + 14 * k);
  stroke(ctx, tone(c, -0.3), 1, x - half * 0.3, top + 10, x - half * 0.26, top + 20 * k);
  oval(ctx, tone(c, -0.26), x, top + 2, half, 8 * k);
  oval(ctx, tone(c, 0.35), x, top, half, 8 * k);
}

/** What goes with it. Everything is the same distance from everything else, and he would know. */
export function laid(ctx: Ctx, x: number, top: number, boats = '', plate = true): void {
  if (plate) {
    oval(ctx, '#8f95b0', x, top - 1, 13, 4);
    oval(ctx, '#ffffff', x, top - 2, 12, 3);
    oval(ctx, '#d4dcea', x, top - 2, 7, 2);
  }
  for (const d of [-19, 17]) {
    slab(ctx, '#6a7288', x + d, top - 5, 2, 8);
    slab(ctx, '#f2f6fb', x + d, top - 5, 2, 4);
  }
  dot(ctx, '#6a7288', x - 21, top - 5, 3, 1);
  if (boats) picture(ctx, boats, LINEN, x - 9, top - 14 + down(x) - (boats === TIPPED ? -2 : 0));
}

function tables(ctx: Ctx): void {
  // Eight along the wall and four in front, which is twelve, and carpet between the two rows for somebody of his width.
  for (let i = 0; i < 8; i++) {
    const x = 250 + i * 37;
    table(ctx, x, 217, 286, 14, i % 2 ? -0.2 : -0.16);
    // Folded once for each of them, small, and all the same way.
    poly(ctx, '#8d90a8', x - 5, 216, x, 208, x + 5, 216);
    poly(ctx, '#e8e4e4', x - 5, 216, x, 208, x, 216);
  }
  TABLES.forEach(x => table(ctx, x, TOP, 304, 28));
}

/** Where the salt and the spare spoons live, and a till that has not been asked a question since. */
function sideboard(ctx: Ctx): void {
  const [x, y, w] = [624, 226, 92];
  slab(ctx, 'rgba(38,16,46,0.34)', x - 4, HIGH, w + 14, 6);
  slab(ctx, INK, x - 2, y - 2, w + 4, HIGH - y + 4);
  board(ctx, '#b06c40', x, y, w, 8, 5);
  slab(ctx, '#8a4c34', x, y + 8, w, HIGH - y - 8);
  for (const dx of [4, 34, 64]) {
    slab(ctx, INK, x + dx - 1, y + 12, 26, 38);
    slab(ctx, '#a35f3c', x + dx, y + 13, 24, 36);
    slab(ctx, '#c98452', x + dx, y + 13, 24, 2);
    slab(ctx, '#7a4030', x + dx + 4, y + 19, 16, 26);
    slab(ctx, '#8f5038', x + dx + 5, y + 21, 14, 22);
    slab(ctx, BRASS.g, x + dx + 20, y + 28, 2, 6);
  }
  // Cups, all with their handles to the right.
  for (let i = 0; i < 3; i++) {
    slab(ctx, INK, x + 6 + i * 13, y - 11, 11, 11);
    slab(ctx, '#f6f2e8', x + 7 + i * 13, y - 10, 7, 9);
    slab(ctx, '#e07a3c', x + 7 + i * 13, y - 7, 7, 2);
    slab(ctx, '#cdd3e2', x + 15 + i * 13, y - 8, 2, 5);
  }
  // The till.
  const [tx, ty] = [TILL[0], y];
  slab(ctx, INK, tx - 20, ty - 18, 40, 18);
  slab(ctx, '#7c8796', tx - 18, ty - 16, 36, 14);
  slab(ctx, '#b9c3cf', tx - 18, ty - 16, 36, 2);
  slab(ctx, '#4e5868', tx - 14, ty - 6, 28, 2);
  poly(ctx, INK, tx - 18, ty - 18, tx - 12, ty - 32, tx + 14, ty - 32, tx + 18, ty - 18);
  poly(ctx, '#97a3b2', tx - 15, ty - 18, tx - 10, ty - 30, tx + 12, ty - 30, tx + 15, ty - 18);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) dot(ctx, r ? '#fff3d6' : '#e07a3c', tx - 9 + i * 6, ty - 27 + r * 5);
  slab(ctx, INK, tx - 8, ty - 42, 18, 12);
  slab(ctx, '#fff3d6', tx - 6, ty - 40, 14, 8);
  slab(ctx, '#c0503c', tx - 1, ty - 39, 4, 6);
  slab(ctx, INK, tx + 18, ty - 22, 8, 4);
  oval(ctx, '#c0503c', tx + 26, ty - 22, 3);
}

/** Whatever was not nailed down, getting on with one another in the corner: an oar, a trunk, a sail, one chair that has come out on top, three hats, and a shoe. */
function heap(ctx: Ctx): void {
  const [DARK, DIM, EDGE] = ['#50364a', '#7e5058', '#a87464'];
  poly(ctx, 'rgba(38,16,46,0.44)', 716, HIGH + 8, 742, HIGH - 2, 870, HIGH - 2, 884, HIGH + 14, 850, HIGH + 24, 740, HIGH + 22);
  // The body of it, in which there are chairs, for whoever looks for them.
  poly(ctx, DARK, 744, 298, 750, 268, 764, 262, 762, 242, 780, 232, 784, 214, 838, 208, 856, 226, 858, 250, 878, 262, 884, 302);
  for (const pts of [
    [752, 292, 760, 268, 766, 269, 760, 292], [776, 290, 778, 262, 784, 262, 784, 290], [752, 276, 792, 270, 792, 275, 752, 281],
    [770, 252, 804, 262, 802, 268, 768, 258], [786, 226, 812, 222, 812, 228, 787, 232], [788, 240, 814, 235, 814, 241, 789, 246],
    [828, 232, 852, 240, 850, 246, 826, 238], [824, 246, 848, 254, 846, 260, 822, 252], [846, 228, 852, 230, 842, 266, 836, 264],
    [838, 276, 876, 270, 876, 276, 838, 282], [866, 272, 872, 272, 876, 298, 870, 298]
  ]) poly(ctx, DIM, ...pts);
  for (const [x, y, w] of [[752, 276, 26], [772, 252, 12], [787, 226, 20], [789, 240, 16], [839, 276, 20]]) slab(ctx, EDGE, x, y, w, 2);
  // An oar, which is no use to anybody by itself, and is why it has been kept.
  poly(ctx, INK, 826, 268, 857, 198, 852, 190, 862, 160, 876, 158, 880, 168, 868, 198, 864, 202, 834, 270);
  poly(ctx, '#c48a54', 828, 268, 860, 198, 863, 200, 832, 269);
  poly(ctx, '#f0e0c0', 855, 190, 864, 162, 872, 161, 861, 197, 858, 196);
  poly(ctx, '#b8a08c', 872, 161, 876, 161, 877, 168, 865, 197, 861, 197);
  poly(ctx, '#d0564a', 861, 171, 864, 162, 872, 161, 876, 161, 877, 168, 875, 174);
  // Somebody's trunk, which was for the one night.
  poly(ctx, INK, 744, 303, 744, 270, 752, 259, 806, 259, 808, 303);
  poly(ctx, '#a86a4c', 747, 272, 754, 262, 804, 262, 806, 272);
  slab(ctx, '#d99a68', 754, 262, 50, 2);
  slab(ctx, '#7c4a42', 747, 276, 58, 24);
  slab(ctx, '#5c3438', 747, 294, 58, 6);
  slab(ctx, INK, 747, 273, 58, 2);
  for (const x of [758, 790]) {
    slab(ctx, '#4a2c34', x, 262, 6, 38);
    slab(ctx, '#8a5a4c', x, 262, 2, 38);
  }
  // Brass at its corners, and a lock on it for form's sake.
  for (const [x, w] of [[747, 6], [800, 5]] as const) {
    slab(ctx, '#c8963c', x, 276, w, 6);
    slab(ctx, '#fbe08a', x, 276, w, 2);
    slab(ctx, '#c8963c', x, 294, w, 6);
    slab(ctx, '#fbe08a', x, 294, 2, 6);
  }
  slab(ctx, '#f0c45a', 772, 270, 10, 10);
  slab(ctx, '#8a5a2c', 772, 278, 10, 2);
  slab(ctx, INK, 776, 274, 2, 4);
  // What is left of a sail, thrown over the rest of it: it hangs in flat folds from whatever holds it up, and it has been mended by somebody who was in a hurry as well.
  poly(ctx, INK, 796, 306, 800, 282, 812, 258, 840, 244, 862, 250, 880, 262, 888, 306);
  poly(ctx, '#a89aa4', 799, 304, 803, 283, 814, 261, 840, 247, 861, 253, 878, 264, 885, 304);
  poly(ctx, '#dccfc4', 803, 283, 814, 261, 840, 247, 846, 249, 830, 268, 822, 304, 812, 298, 806, 304, 799, 304);
  poly(ctx, '#f4e8d4', 814, 261, 840, 247, 846, 249, 832, 262, 812, 270);
  poly(ctx, '#7c6e86', 846, 249, 861, 253, 852, 274, 850, 304, 840, 304, 842, 272);
  poly(ctx, '#62546e', 868, 268, 878, 264, 885, 304, 874, 304);
  // The seam, stitch by stitch, and the tear beside it, with the dark looking out.
  poly(ctx, '#8c7c86', 826, 262, 828, 262, 816, 300, 814, 300);
  for (let i = 0; i < 5; i++) slab(ctx, '#fff6e0', 822 - i * 2, 268 + i * 6, 6, 2);
  poly(ctx, '#33202e', 856, 264, 862, 266, 858, 276, 864, 288, 858, 284, 852, 274);
  slab(ctx, '#c9bcc0', 862, 266, 2, 8);
  // On top of everybody, on its back, with its legs in the air: one whole chair.
  ctx.save();
  ctx.translate(808, 212);
  ctx.rotate(-0.16);
  const wood = (x: number, y: number, w: number, h: number, dark = false) => {
    slab(ctx, INK, x - 2, y - 2, w + 4, h + 4);
    slab(ctx, dark ? '#8a4c34' : '#c07a48', x, y, w, h);
    slab(ctx, dark ? '#a8623c' : '#f0b878', x, y, w > h ? w : 2, w > h ? 2 : h);
  };
  // The two far legs, the back of it, going down among the others, then the near ones.
  wood(-10, -44, 4, 40, true);
  wood(20, -44, 4, 40, true);
  wood(-10, -24, 34, 4, true);
  wood(-18, 4, 5, 38);
  wood(13, 4, 5, 38);
  wood(-13, 14, 26, 5);
  wood(-13, 26, 26, 5);
  slab(ctx, INK, -22, -6, 50, 14);
  poly(ctx, '#e8a458', -20, -4, 26, -4, 22, 2, -20, 2);
  slab(ctx, '#ffd48c', -20, -4, 44, 2);
  slab(ctx, '#9c5c38', -20, 2, 42, 4);
  wood(-18, -48, 5, 42);
  wood(13, -48, 5, 42);
  ctx.restore();
  // A straw one, hung up by somebody with manners on the nearest thing to a peg.
  ctx.save();
  ctx.translate(784, 168);
  ctx.rotate(-0.3);
  poly(ctx, INK, -20, 2, -10, -2, -9, -14, 10, -14, 11, -2, 20, 2, 18, 8, -18, 8);
  poly(ctx, '#e8c266', -17, 3, -8, 0, 9, 0, 17, 3, 15, 6, -15, 6);
  poly(ctx, '#ffeaa8', -17, 3, -8, 0, 2, 0, -4, 6, -15, 6);
  poly(ctx, '#e8c266', -7, -12, 8, -12, 9, 0, -8, 0);
  poly(ctx, '#ffeaa8', -7, -12, 0, -12, -1, 0, -8, 0);
  slab(ctx, '#c8443c', -8, -4, 17, 4);
  ctx.restore();
  // One with a feather that has kept its spirits up.
  poly(ctx, INK, 750, 258, 748, 252, 762, 248, 764, 226, 790, 224, 794, 246, 806, 248, 806, 254);
  poly(ctx, '#3f7f7c', 751, 255, 764, 250, 792, 248, 803, 250, 803, 252, 752, 256);
  poly(ctx, '#3f7f7c', 766, 228, 788, 226, 791, 246, 765, 248);
  poly(ctx, '#7cc0b0', 766, 228, 775, 227, 774, 247, 765, 248);
  poly(ctx, '#2a5560', 783, 227, 788, 226, 791, 246, 785, 247);
  poly(ctx, '#f0c04c', 765, 242, 791, 240, 791, 245, 765, 247);
  poly(ctx, INK, 784, 244, 794, 214, 804, 206, 806, 214, 796, 236, 790, 246);
  poly(ctx, '#e8604c', 787, 242, 796, 216, 803, 209, 804, 214, 794, 235);
  poly(ctx, '#ffa078', 788, 238, 796, 216, 802, 210, 794, 226);
  // And a cap, which has fallen off somebody who was in a hurry.
  poly(ctx, INK, 846, 246, 848, 234, 858, 226, 876, 228, 884, 238, 884, 246, 868, 252, 840, 254);
  poly(ctx, '#8c4a86', 849, 246, 851, 236, 859, 229, 875, 231, 881, 239, 881, 245, 866, 248);
  poly(ctx, '#c484b4', 849, 246, 851, 236, 859, 229, 866, 230, 860, 240, 858, 247);
  poly(ctx, '#5c3060', 844, 250, 850, 246, 866, 248, 864, 251);
  // The game that was called a draw: forty squares with nobody on them, and a crowd in the corner.
  poly(ctx, INK, 778, 290, 834, 290, 846, 314, 770, 314);
  poly(ctx, '#d9a86a', 780, 292, 832, 292, 842, 311, 774, 311);
  for (let r = 0; r < 4; r++) {
    for (let i = 0; i < 8; i++) {
      if ((r + i) % 2) continue;
      const at = (row: number, col: number) => { const k = row / 4; const l = 781 - 6 * k; return l + (col / 8) * (50 + 16 * k); };
      const y0 = 293 + r * 4.4;
      poly(ctx, '#7a4030', at(r, i), y0, at(r, i + 1), y0, at(r + 1, i + 1), y0 + 4.4, at(r + 1, i), y0 + 4.4);
    }
  }
  for (let i = 0; i < 13; i++) {
    const px = 810 + (i % 5) * 6 + (i % 2);
    const py = 296 + Math.floor(i / 5) * 5;
    const c = i % 3 ? '#fff3d6' : '#3a2638';
    slab(ctx, INK, px - 1, py - 11, 6, 13);
    slab(ctx, c, px, py - 9, 4, 10);
    slab(ctx, tone(c, i % 3 ? -0.3 : 0.4), px + (i % 3 ? 2 : 0), py - 8, 2, 8);
    if (i === 6) slab(ctx, '#fff3d6', px, py - 13, 4, 2);
  }
  // One shoe, by itself, at the foot of it, in what light there is, looking for its own.
  poly(ctx, 'rgba(38,16,46,0.5)', 724, 316, 768, 316, 774, 320, 730, 322);
  poly(ctx, INK, 722, 318, 722, 294, 738, 292, 743, 303, 760, 306, 765, 311, 765, 319);
  poly(ctx, '#4a63a0', 725, 312, 725, 297, 736, 295, 741, 306, 758, 309, 762, 313, 725, 314);
  poly(ctx, '#86a4dc', 725, 310, 725, 297, 731, 296, 733, 306, 746, 309, 738, 312);
  poly(ctx, '#2c2440', 726, 296, 736, 294, 737, 298, 727, 300);
  slab(ctx, '#fff3d6', 737, 303, 6, 2);
  slab(ctx, '#fff3d6', 742, 306, 6, 2);
  slab(ctx, '#e0a868', 724, 314, 39, 3);
  slab(ctx, '#7a4030', 724, 316, 10, 3);
}

/** Sand, where a broom gives up: along the skirting and in the corner. */
function sand(ctx: Ctx): void {
  const drift = (x0: number, x1: number, tall: number, seed: number) => {
    for (let x = x0; x < x1; x += 2) {
      const k = Math.min(1, (x - x0) / 60, (x1 - x) / 40);
      const h = Math.max(0, Math.round((tall * k * (0.7 + hash01(Math.floor(x / 14), seed) * 0.5)) / 2) * 2);
      if (!h) continue;
      slab(ctx, '#c89f64', x, HIGH - h + 6, 2, h);
      slab(ctx, '#e4c384', x, HIGH - h + 6, 2, Math.max(2, h * 0.6));
      slab(ctx, '#f6dfa8', x, HIGH - h + 6, 2, 2);
    }
  };
  drift(92, 230, 6, 3);
  drift(540, 626, 6, 7);
  drift(690, WIDE + 40, 24, 11);
}

/** What a lamp looks like that is the only thing on board to hang straight. */
function lamp(ctx: Ctx, x: number): void {
  const y = 28 + down(x);
  slab(ctx, INK, x - 2, y, 4, 24);
  slab(ctx, BRASS.g, x - 1, y, 2, 24);
  poly(ctx, INK, x - 6, y + 22, x + 6, y + 22, x + 20, y + 40, x - 20, y + 40);
  poly(ctx, '#e07a3c', x - 5, y + 24, x + 5, y + 24, x + 17, y + 38, x - 17, y + 38);
  poly(ctx, '#ffb468', x - 5, y + 24, x - 1, y + 24, x - 6, y + 38, x - 17, y + 38);
  slab(ctx, '#fff6cc', x - 12, y + 38, 24, 4);
  slab(ctx, '#ffe08a', x - 8, y + 42, 16, 2);
}

/** The room with nobody in it. */
export function wreckRoom(ctx: Ctx): void {
  aslant(ctx, () => {
    walls(ctx);
    belts(ctx);
    for (const x of PANES) porthole(ctx, x, PANE_Y, 18);
    for (const x of SANDED) porthole(ctx, x, SAND_Y, 24);
    hatchway(ctx);
    overhead(ctx);
    carpet(ctx);
    sand(ctx);
    sideboard(ctx);
  });
  curtain(ctx, PANES[0] - 36, PANE_Y - 30 + down(PANES[0]), -1);
  curtain(ctx, PANES[2] + 36, PANE_Y - 30 + down(PANES[2]), 1);
  aslant(ctx, () => slab(ctx, BRASS.g, PANES[0] - 52, PANE_Y - 34, PANES[2] - PANES[0] + 104, 4));
  aslant(ctx, () => {
    tables(ctx);
    at(ctx, -22, 0, 1, () => heap(ctx));
  });
  // Lit by three lamps and a hole, and dark where the boat goes down into the beach.
  light(ctx, STEPS, (x, y) => {
    const [ux, uy] = [x * 2, y * 2];
    const sag = down(ux);
    let k = 3.3 - near((ux - 520 + (uy - sag) * 0.25) / 360) * 0.9 + near(1 - Math.hypot((ux - 60) / 150, (uy - 170) / 130)) * 2.4;
    for (const l of LAMPS) k += near(1 - Math.abs(ux - l) / (30 + Math.max(0, uy - 66 - sag) * 0.8)) * (uy > 66 + down(l) ? 1.9 : 0) + near(1 - Math.hypot(ux - l, (uy - 80 - sag) * 1.2) / 150) * 0.9;
    k += uy > 230 + sag && uy < 270 + sag && ux > 240 && ux < 516 ? 0.6 : 0;
    return k - near((uy - 326 - sag) / 40) * 1.2 - near(1 - ux / 14) * 1.4 - near((ux - 850 + (uy - sag) * 0.3) / 70) * 1.1;
  });
  for (const x of LAMPS) lamp(ctx, x);
}
