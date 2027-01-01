/**
 * The hill road: a burn, a bridge with a troll at it, sheep coming in to land,
 * and two houses. Places are in pixels where a name does not say otherwise.
 */
import { hash01 } from '../engine';
import { drawHat } from './animals';
import { at, flowers, front, oval, poly, slab, stroke, tone, tuft, under, within, words, type Ctx } from './brush';
import { drawCowHome } from './cow';
import { FLEECE, judge } from './flock';
import type { Shapes } from './fog';
import { paco } from './paco';
import { drawSheep, person } from './people';
import { BANK, bathing, BURN, H, held, STONES, WIDTH } from './places';
import { inked, PIXEL, stamp } from './pixels';
import type { Frame } from './render';
import type { Speaker, Weather } from './story';
import { rowsOf } from './puppet';
import { fill, picture, rough, streak } from './tones';
import { GOATS, ramonAs, type Goat, type Hurt, type Mood } from './trolls';
import { BRIDGE_LOSE, BRIDGE_WIN, carved, wicked } from './bridge';
import { times } from './beats';
import { createStanding, verdictOf } from './verdict';
import { boardFor, signed } from './signs';
import { snailOn } from './snail';
import { letters, wideOf } from './letters';

const WIDE = WIDTH.hill / PIXEL;
/** The two edges of the road, where it is flat. */
const BACK = 149;
const FRONT = 174;
/** The bridge: where its middle is, how far it goes to each side, and how high. */
const MIDDLE = 168;
const HALF = 52;
const HUMP = 26;
const over = (x: number): number => (Math.abs(x - MIDDLE) < HALF ? 0.5 + 0.5 * Math.cos((Math.PI * (x - MIDDLE)) / HALF) : 0);
const hump = (x: number): number => Math.round(HUMP * over(x));
/** How much narrower it is up there. */
const NARROW = 9;
/** Where this side of the road ends. */
const edge = (x: number): number => FRONT - hump(x) - Math.round(NARROW * Math.min(1, over(x) * 1.6));
/** How far the road is up at a place, for whoever walks along it. All in units. */
export const rise = (x: number, y = BACK * PIXEL): number => {
  const [px, across] = [x / PIXEL, Math.min(1, Math.max(0, (y / PIXEL - BACK) / (FRONT - BACK)))];
  return Math.round(hump(px) + across * (FRONT - hump(px) - edge(px))) * PIXEL;
};

/** How high a line of points stands at `x`. */
const along = (pts: readonly (readonly [number, number])[]) => (x: number): number => {
  let i = 1;
  while (i < pts.length - 1 && pts[i][0] < x) i++;
  const [[x0, y0], [x1, y1]] = [pts[i - 1], pts[i]];
  const k = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
  return y0 + (y1 - y0) * k * k * (3 - 2 * k);
};

/** Lit, plain, shaded, a joint, and the dark behind it. */
type Tone = readonly [string, string, string, string, string];
const HONEY: Tone = ['#f1e4c6', '#d9c8a6', '#bfab8e', '#93808a', '#5d4b5c'];
const DYKE: Tone = ['#dcd6c4', '#b6afa4', '#938c8e', '#6c6577', '#463f56'];
const LIME: Tone = ['#fffaea', '#f0e8d6', '#d6ccc6', '#b3a6b0', '#7d7088'];
const SLATE: Tone = ['#a9abc6', '#8486a6', '#686a8c', '#4f5072', '#363553'];
const TAR: Tone = ['#8f7fa0', '#6b5d82', '#524668', '#3d3350', '#2a2239'];
const small = (...draw: ((ctx: Ctx) => void)[]) => (ctx: Ctx): void => at(ctx, 0, 0, PIXEL, () => draw.forEach(d => d(ctx)));

/** Goes over a box a pixel at a time, from in here where a unit is one already. */
const cells = (ctx: Ctx, x: number, y: number, w: number, h: number, shade: (x: number, y: number) => string | null): void => at(ctx, 0, 0, 1 / PIXEL, () => fill(ctx, x, y, w, h, shade));

/** Rows of slates between two edges, each throwing a line of shade on the next. */
function slated(ctx: Ctx, y0: number, y1: number, edges: (y: number) => readonly [number, number], c: Tone, seed: number, dark = false): void {
  for (let y = y0; y < y1; y++) {
    const [l, r] = edges(y).map(Math.round);
    const row = Math.floor((y - y0) / 3);
    const last = (y - y0) % 3 === 2;
    if (r <= l) continue;
    slab(ctx, c[(last ? 3 : 1) + (dark ? 1 : 0)], l, y, r - l, 1);
    if (last) continue;
    for (let x = Math.floor(l / 5) * 5 + (row % 2) * 2; x < r; x += 5) {
      const k = hash01(Math.floor(x / 9) + row * 29, seed);
      const [a, b] = [Math.max(l, x), Math.min(r, x + 4)];
      if (b > a && k > 0.66 && !dark) slab(ctx, c[0], a, y, b - a, 1);
      if (b > a && k < 0.2) slab(ctx, c[dark ? 3 : 2], a, y, b - a, 1);
    }
  }
}

/** A wall with nothing in it but stones and patience, its top going from one height to another, `foot` on the ground. */
function dyke(ctx: Ctx, x0: number, x1: number, top: (x: number) => number, foot: (x: number) => number, seed: number): void {
  const stone = (x: number, y: number) => {
    const row = Math.floor(y / 4);
    const shift = hash01(row, seed) * 9;
    const long = 7;
    const i = Math.floor((x + shift) / long);
    return { row, i, u: x + shift - i * long, v: y - row * 4, long };
  };
  cells(ctx, x0, Math.floor(Math.min(top(x0), top(x1))) - 4, x1 - x0, 60, (x, y) => {
    const t = Math.round(top(x));
    if (y >= foot(x)) return null;
    // Copes on edge along the top of it, no two alike.
    const n = Math.floor(x / 5);
    const cope = t - 2 - Math.round(hash01(n, seed + 1) * 2);
    if (y < cope) return null;
    if (y < t + 2) {
      const u = x % 5;
      return u === 4 ? DYKE[4] : y === cope ? DYKE[0] : u === 0 ? DYKE[0] : u === 3 ? DYKE[2] : DYKE[1];
    }
    if (y === t + 2) return DYKE[4];
    const { row, i, u, v, long } = stone(x, y - t);
    const kind = hash01(i + row * 37, seed + 2);
    if (v < 1 || u < 1) return DYKE[y > foot(x) - 8 ? 4 : 3];
    if (y > foot(x) - 4) return DYKE[kind > 0.5 ? 2 : 3];
    return v < 2 && kind > 0.3 ? DYKE[0] : u > long - 2 ? DYKE[2] : kind > 0.7 ? DYKE[0] : kind < 0.3 ? DYKE[2] : DYKE[1];
  });
  // Moss, on the top, where it can see.
  for (let i = 0; i < (x1 - x0) / 16; i++) {
    const x = Math.round(x0 + 4 + i * 16 + hash01(i, seed + 5) * 9);
    if (x > x1 - 8) break;
    slab(ctx, '#6f9550', x, top(x) - 2, 6, 2);
    slab(ctx, '#a9c868', x, top(x) - 3, 4, 1);
    slab(ctx, '#4f7848', x + 1, top(x), 3, 1);
  }
}

/* --------------------------------------------------------- a long way down */

/** One telephone, a very long way down. */
const PHONE = 270;
/** The town he has come up from, about as large as it deserves. */
function town(ctx: Ctx): void {
  // The far side of the bay, and the harbour wall.
  poly(ctx, '#7fb0a4', 232, 124, 236, 110, 246, 107, 262, 108, 282, 106, 300, 103, 322, 104, 340, 100, 350, 124);
  poly(ctx, '#a3cba8', 236, 110, 246, 107, 262, 108, 282, 106, 300, 103, 322, 104, 340, 100, 340, 102, 300, 105, 262, 110);
  slab(ctx, '#d8cbb4', 216, 105, 24, 1);
  slab(ctx, '#9b93a0', 216, 106, 24, 2);
  slab(ctx, '#e2574c', 215, 101, 2, 4);
  slab(ctx, '#fff6e0', 215, 102, 2, 1);
  const paint = ['#f4e2c0', '#eebfa4', '#cfd8d8', '#f3d288', '#d9c9e2'];
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 12; i++) {
      const w = 5 + Math.floor(hash01(i + row * 20, 3) * 4);
      const x = 238 + row * 3 + i * 7 + Math.floor(hash01(i + row * 20, 5) * 3);
      const y = 108 + row * 4 - Math.floor(hash01(i + row * 20, 7) * 2);
      slab(ctx, paint[Math.floor(hash01(i + row * 20, 9) * 5)], x, y, w, 7);
      slab(ctx, 'rgba(70,60,110,0.28)', x + w - 2, y, 2, 7);
      poly(ctx, '#b0604e', x - 1, y, x + 1, y - 3, x + w - 1, y - 3, x + w + 1, y);
      slab(ctx, '#d88a68', x + 1, y - 3, w - 3, 1);
      slab(ctx, hash01(i + row * 20, 11) > 0.7 ? '#ffe7a8' : '#5b7290', x + 1, y + 2, 1, 2);
      slab(ctx, '#5b7290', x + w - 3, y + 2, 1, 2);
    }
  }
  // The church, with something on it that he will be told about for years.
  slab(ctx, '#e6dcc2', 298, 95, 5, 16);
  slab(ctx, '#a99c9c', 302, 95, 1, 16);
  poly(ctx, '#7d7a98', 297, 95, 300.5, 85, 304, 95);
  slab(ctx, '#a9abc6', 299, 89, 1, 5);
  slab(ctx, '#ffffff', 299, 82, 3, 2);
  slab(ctx, '#efa53c', 298, 83, 1, 1);
  poly(ctx, '#c26c4a', 303, 104, 306, 100, 313, 100, 315, 104);
  slab(ctx, '#e6dcc2', 303, 104, 11, 7);
  // One telephone.
  slab(ctx, '#e8dcc0', 262, 105, 17, 2);
  slab(ctx, '#8a7a72', 262, 107, 17, 1);
  slab(ctx, '#7c2f3a', PHONE - 1, 98, 5, 7);
  slab(ctx, '#d9443f', PHONE - 1, 98, 4, 7);
  slab(ctx, '#ffe6c8', PHONE, 100, 2, 3);
}

/** The ferry, in no more of a hurry from up here. */
const FERRY = `
  ..........rrr..........
  ..........kkk..........
  .....w....rrr..........
  .....wwwwwwwwwww.......
  ....wbwbwbwbwbww.......
  ...wwwwwwwwwwwwwwww....
  .y.wbwbwbwbwbwbwbws..k.
  kkkkkkkkkkkkkkkkkkkkkkk
  .kKKKKKKKKKKKKKKKKKKkk.
  .rrrrrrrrrrrrrrrrrrrr..`;

/* ---------------------------------------------------------------- the land */

const CREST = along([[0, 100], [60, 104], [110, 112], [150, 117], [186, 116], [204, 102], [219, 93], [233, 103], [252, 120], [290, 122], [330, 114], [360, 104], [400, 98], [470, 93], [560, 92], [620, 95], [680, 92], [720, 86], [780, 90], [850, 88]]);
/** Where the next field begins in front of that one. */
const FOLD = along([[0, 126], [110, 128], [190, 132], [240, 128], [300, 130], [370, 121], [450, 116], [560, 118], [640, 112], [700, 118], [760, 110], [850, 116]]);
const GREEN = ['#d3e582', '#aed06d', '#86b95c', '#609f52', '#45864e', '#356f4b', '#2a5a48'];

const heath = (x: number, y: number): number => rough(x + y * 1.7, 17, 81) * 0.6 + rough(x * 0.7 - y * 2, 11, 83) * 0.4;

function land(ctx: Ctx): void {
  cells(ctx, 0, 84, WIDE, BACK - 80, (x, y) => {
    const top = CREST(x) + rough(x, 6, 41) * 1.6;
    if (y < top) return null;
    const fold = FOLD(x) + rough(x, 8, 43) * 2;
    const front = y >= fold;
    const down = y - (front ? fold : top);
    const line = front ? FOLD : CREST;
    let k = 1.7 + down * 0.1 + (line(x + 5) - line(x - 5)) * 0.14 + (rough(x + down * 1.5, 24, front ? 51 : 53) - 0.5) * 2.2 + streak(x, y, 55, 10) * 0.2;
    if (down < 1.5) k = Math.min(k - 1.6, 1);
    if (!front && fold - y < 6) k += 1.2;
    // Heather lies on it in drifts, on the slope he does not have to climb.
    const h = heath(x, y);
    if (h > 0.6 && (x > 330 || x < 236)) {
      const deep = (h - 0.6) * 9 + streak(x, y, 57, 4) * 0.5;
      return ['#7a6a72', '#94618c', '#b678ac', '#d79dc6'][Math.max(0, Math.min(3, Math.round(deep - k * 0.3 + 1.4)))];
    }
    return GREEN[Math.min(6, Math.max(0, Math.round(k)))];
  });
  // Tufts along the edges of the fields, all of them leaning away from the sea.
  for (let i = 0; i < 90; i++) {
    const x = 4 + i * 9.4 + hash01(i, 11) * 7;
    const y = (i % 3 ? FOLD(x) : CREST(x)) + 3 + hash01(i, 13) * 12;
    if (y > BACK - 3 || hash01(i, 15) < 0.3) continue;
    for (let q = 0; q < 4; q++) stroke(ctx, q % 2 ? '#c3da78' : '#3f7a4b', 1, x + q * 1.5, y, x + q * 1.5 + 1 + q * 0.4, y - 2 - (q % 3));
  }
}

/** Up the brae: walls round fields that nobody has asked for back. */
function walls(ctx: Ctx): void {
  const line = (pts: readonly (readonly [number, number])[], seed: number) => {
    for (let s = 1; s < pts.length; s++) {
      const [[x0, y0], [x1, y1]] = [pts[s - 1], pts[s]];
      const n = Math.round(Math.max(Math.abs(x1 - x0) / 3, Math.abs(y1 - y0) / 2));
      for (let i = 0; i < n; i++) {
        const [x, y] = [Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n)];
        slab(ctx, '#33594a', x, y + 2, 4, 1);
        slab(ctx, '#6a6472', x, y, 3, 2);
        slab(ctx, ['#a29a94', '#8b8488', '#b5ac9e'][Math.floor(hash01(i, seed + s) * 3)], x, y, 2, 2);
        slab(ctx, i % 3 ? '#cdc4b0' : '#e4dcc6', x, y - 1, 3, 1);
      }
    }
  };
  line([[562, 94], [570, 104], [566, 118]], 1);
  line([[640, 95], [662, 104], [690, 102]], 5);
  line([[352, 108], [366, 116], [398, 118]], 9);
}

/** Water that comes down to the bridge from behind, step by step, and what it has done to its banks. */
const FALLS = [[220, 104, 4], [218, 109, 5], [212, 111, 5], [209, 116, 6], [201, 117, 7], [197, 125, 8], [187, 128, 11], [180, 137, 13]] as const;
function brook(ctx: Ctx): void {
  for (let i = 1; i < FALLS.length; i++) {
    const [[x0, y0, w0], [x1, y1, w1]] = [FALLS[i - 1], FALLS[i]];
    const steep = i % 2 === 1;
    poly(ctx, '#3c4d52', x0 - w0 / 2 - 2, y0, x0 + w0 / 2 + 2, y0, x1 + w1 / 2 + 2, y1 + 1, x1 - w1 / 2 - 2, y1 + 1);
    poly(ctx, steep ? '#dff3f2' : '#5fa9b8', x0 - w0 / 2, y0, x0 + w0 / 2, y0, x1 + w1 / 2, y1, x1 - w1 / 2, y1);
    if (steep) poly(ctx, '#8fcbd4', x0 + w0 * 0.1, y0, x0 + w0 / 2, y0, x1 + w1 / 2, y1, x1 + w1 * 0.15, y1);
    else poly(ctx, '#9ed6d6', x0 - w0 / 2, y0, x0, y0, x1, y1, x1 - w1 / 2, y1);
  }
  for (const [x, y, w] of [[225, 103, 8], [215, 103, 7], [220, 99, 6], [217, 114, 6], [203, 113, 5], [208, 122, 7], [190, 124, 6], [199, 131, 7], [178, 132, 5]] as const) stone(ctx, x, y + 2, w, Math.round(w * 0.7), x);
}

/** A stone with the sun on its left shoulder. */
function stone(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number, wet = false): void {
  const c = seed % 3 ? ['#e2dccb', '#b8b0a6', '#8c8590', '#5b5369'] : ['#d6d3cf', '#a5a0a6', '#7a7488', '#4f4861'];
  const [l, r] = [x - w / 2, x + w / 2];
  const lump = hash01(seed, 21) * w * 0.2;
  poly(ctx, c[2], l, y, l + w * 0.1, y - h * 0.6, l + w * 0.3 + lump, y - h, r - w * 0.22, y - h * 0.86, r, y - h * 0.3, r, y);
  poly(ctx, c[1], l, y, l + w * 0.1, y - h * 0.6, l + w * 0.3 + lump, y - h, r - w * 0.34, y - h * 0.8, x + w * 0.1, y - h * 0.3, x, y);
  slab(ctx, c[0], l + w * 0.26, y - h, w * 0.34, 1);
  if (h > 4) slab(ctx, c[0], l + w * 0.14, y - h * 0.7, w * 0.2, 1);
  slab(ctx, c[3], l + 1, y - 1, w - 1, 1);
  if (wet) slab(ctx, '#6f9550', x - w * 0.1, y - h, w * 0.4, 1);
}

/* ---------------------------------------------------------------- the road */

const ROAD = ['#f3dfae', '#e3c890', '#d2b27c', '#b9966a', '#93745e', '#6b5554'];

function road(ctx: Ctx): void {
  cells(ctx, 0, BACK - HUMP - 4, WIDE, H / PIXEL - BACK + HUMP + 4, (x, y) => {
    const d = y - (BACK - hump(x));
    if (d < -2) return null;
    const bridge = Math.abs(x - MIDDLE) < HALF - 8;
    if (d < 0) return Math.abs(x - MIDDLE) < HALF - 3 ? null : rough(x, 4, 61) > 0.5 ? '#45864e' : '#86b95c';
    const deep = edge(x) - (BACK - hump(x));
    // On this side of it the grass comes back, and by the bridge there is nothing to stand on.
    if (d >= deep) return Math.abs(x - MIDDLE) < HALF + 14 ? null : d < deep + 1 + rough(x, 3, 63) * 2 ? '#4d7a48' : d < deep + 3 ? '#a5c868' : GREEN[2 + (streak(x, y, 65, 7) > 0.2 ? 1 : 0)];
    const s = streak(x, d, 69, 12);
    // Two ruts, and the grass that grows where no wheel goes.
    const rut = Math.min(Math.abs(d - 7 - Math.sin(x * 0.04) * 1.4), Math.abs(d - 18 - Math.sin(x * 0.035 + 1) * 1.6));
    const mid = Math.abs(d - 12.5 - Math.sin(x * 0.038) * 1.4 - s * 0.6);
    if (mid < 1.4 && !bridge && rough(x, 7, 71) > 0.38) return mid < 0.7 ? '#a5c868' : '#7a9a58';
    let k = 1.3 + s * 0.55;
    if (rut < 1.8) k += rut < 0.9 ? 1.7 : 1;
    if (d < 2.4) k += 1.4;
    if (d > deep - 3) k += 0.9;
    if (bridge) {
      // The way over is the same road, with the stones looking out of it, and it turns from the sun half way.
      const row = Math.floor(d / 3);
      const n = Math.floor((x + row * 5) / 9);
      if (d % 3 === 0 && hash01(n + row * 31, 67) > 0.62 && (x + row * 5) % 9 < 5) return x < MIDDLE + 8 ? '#fbf0d2' : '#d8c4a2';
      if (d % 3 === 1 && hash01(n + row * 31, 67) > 0.62 && (x + row * 5) % 9 < 5) return ROAD[3];
      k += ((x > MIDDLE + 26 ? 1.1 : x > MIDDLE + 8 ? 0.6 : x > MIDDLE - 14 ? 0 : -0.3) - 0.4) * Math.min(1, over(x) * 3);
    }
    return ROAD[Math.max(0, Math.min(5, Math.round(k)))];
  });
  // What lies on it.
  for (let i = 0; i < 74; i++) {
    const x = Math.round(6 + i * 11.6 + hash01(i, 73) * 8);
    if (Math.abs(x - MIDDLE) < HALF + 4) continue;
    const y = BACK + 3 + Math.round(hash01(i, 75) * 20);
    const w = 2 + Math.floor(hash01(i, 77) * 3);
    slab(ctx, ROAD[4], x, y + 1, w + 1, 1);
    slab(ctx, i % 3 ? '#fbf0d2' : '#c8bdb0', x, y, w, 1);
  }
  for (let i = 0; i < 70; i++) {
    const x = 3 + i * 12.4 + hash01(i, 79) * 8;
    if (Math.abs(x - MIDDLE) < HALF + 16) continue;
    at(ctx, x, BACK + 1, 0.5, () => tuft(ctx, 0, 0, 8 + (i % 4) * 2, i));
    if (i % 5 === 0) for (const [dx, c] of [[0, '#fff6dc'], [3, '#f6d24a'], [7, '#e79ac0']] as const) slab(ctx, c, x + dx, BACK - 3 - (dx % 2), 2, 1);
  }
}

/** The burn on this side: a dark pool under the arch that runs out between its stones towards us. */
const SHORE = (y: number): readonly [number, number] => [132 - (y - 164) * 0.7 + rough(y, 3, 5) * 2, 204 + (y - 164) * 0.8 - rough(y, 3, 7) * 2];
function pool(ctx: Ctx): void {
  // Its banks, down from the road.
  poly(ctx, '#6b5554', 102, FRONT, 122, FRONT - 6, 140, 160, 196, 160, 214, FRONT - 6, 234, FRONT, 236, 180, 100, 180);
  poly(ctx, '#4d7a48', 100, FRONT, 118, FRONT - 1, 128, 166, 134, 170, 128, 180, 100, 180);
  poly(ctx, '#86b95c', 100, FRONT, 118, FRONT - 1, 127, 166, 129, 168, 116, FRONT + 3, 100, FRONT + 3);
  poly(ctx, '#356f4b', 236, FRONT, 218, FRONT - 1, 208, 166, 202, 170, 210, 180, 236, 180);
  poly(ctx, '#609f52', 236, FRONT, 218, FRONT - 1, 209, 167, 214, 172, 236, FRONT + 3);
  cells(ctx, 110, 164, 120, 16, (x, y) => {
    const [l, r] = SHORE(y);
    if (x < l || x > r) return null;
    const d = y - 164;
    if (x < l + 1.5) return '#d9f0ee';
    const k = d / 15 + (x < MIDDLE ? 0.1 : -0.06) + streak(x, y, 91, 8) * 0.16;
    return ['#28495c', '#2f6076', '#3b7f92', '#4f9dab', '#78c0c2'][Math.max(0, Math.min(4, Math.floor(k * 5)))];
  });
}

/** One arch, eight hundred years old, and nobody has thought of a handrail. */
function bridge(ctx: Ctx): void {
  const [rx, ry, foot] = [27, 16, 172];
  cells(ctx, MIDDLE - HALF - 6, BACK - HUMP - 5, HALF * 2 + 12, 58, (x, y) => {
    const up = hump(x);
    const [u, v] = [(x + 0.5 - MIDDLE) / rx, (foot - y - 0.5) / ry];
    const far = Math.hypot(u, v);
    // The kerb along the back, in front of which he walks.
    const back = y - (BACK - up);
    if (Math.abs(x - MIDDLE) < HALF - 3 && back < 0 && back >= -3) return x % 9 === 8 ? DYKE[4] : back < -2 ? DYKE[0] : x < MIDDLE ? DYKE[1] : DYKE[2];
    const d = y - edge(x);
    const end = foot + 2 - Math.max(0, Math.abs(x - MIDDLE) - 34) * 0.16;
    if (d < 0 || y > end || (far < 1 && y <= foot)) return null;
    if (d < 5) return d === 4 || (x + 3) % 11 === 10 ? DYKE[4] : d === 0 ? '#fff6dc' : d < 3 ? HONEY[x < MIDDLE + 12 ? 0 : 1] : HONEY[2];
    // The stones that hold it up, standing round the arch.
    if (far < 1.26 && v > 0) {
      const n = (Math.atan2(v * ry, u * rx) / Math.PI) * 15;
      if (n % 1 < 0.13) return DYKE[4];
      return far < 1.05 ? DYKE[4] : n % 1 > 0.75 || u < -0.3 ? HONEY[0] : u > 0.55 ? HONEY[2] : HONEY[1];
    }
    if (far < 1.33 && v > 0) return DYKE[4];
    const row = Math.floor(y / 4);
    const at9 = (x + hash01(row, 23) * 9) % 9;
    const kind = hash01(Math.floor((x + hash01(row, 23) * 9) / 9) + row * 31, 25);
    const side = x > MIDDLE + 20 ? 1 : 0;
    if (y % 4 === 3 || at9 < 1) return DYKE[3 + side];
    if (y > 169) return kind > 0.5 ? '#5c7a4c' : '#44604a';
    return y % 4 === 0 && kind > 0.5 ? DYKE[2] : kind > 0.76 ? HONEY[3] : kind < 0.3 ? '#5f5870' : '#7d7580';
  });
  // Under it: where he lives, with the door open and the light on.
  cells(ctx, MIDDLE - rx, foot - ry, rx * 2, ry, (x, y) => {
    const far = Math.hypot((x + 0.5 - MIDDLE) / rx, (foot - y - 0.5) / ry);
    if (far >= 1) return null;
    if (y >= 167) return streak(x, y, 93, 6) > 0.3 ? '#3b7f92' : '#24414f';
    // The curve of the vault, and beyond it the day.
    const day = Math.hypot((x - MIDDLE - 5) / 15, (foot - 1 - y) / 9);
    return day < 1 ? (y > 163 ? '#7fb4a4' : '#bfe2d6') : far > 0.86 ? '#2a2239' : x < MIDDLE ? '#3d3350' : '#524668';
  });
  // His letters, a lamp, and a mug on a ledge.
  slab(ctx, '#6b5554', 144, 164, 9, 1);
  slab(ctx, '#fff6dc', 145, 161, 4, 3);
  slab(ctx, '#d9443f', 150, 161, 3, 3);
  // Moss and ferns, wherever there is a crack to be had.
  for (const [x, y, w] of [[136, 158, 7], [150, 153, 6], [186, 156, 8], [202, 163, 6], [128, 166, 6]] as const) {
    slab(ctx, '#3f6f45', x, y, w, 2);
    slab(ctx, '#86b04e', x, y - 1, w - 2, 1);
    slab(ctx, '#3f6f45', x + 1, y + 2, 2, 2);
  }
}

function boulders(ctx: Ctx): void {
  for (const [x, y, w, h] of [[127, 174, 13, 8], [119, 178, 14, 8], [137, 179, 11, 5], [210, 175, 14, 9], [220, 179, 13, 7], [200, 179, 9, 5], [184, 171, 7, 3], [148, 172, 6, 3]] as const) stone(ctx, x, y, w, h, x, true);
  // That one is called Bastard.
  slab(ctx, '#3a3048', 214, 170, 2, 1);
  slab(ctx, '#3a3048', 209, 170, 2, 1);
  slab(ctx, '#3a3048', 210, 173, 4, 1);
}

/* ---------------------------------------------------------- what is on the way */

/** The backs of the last houses, and between them the way down. */
function lane(ctx: Ctx): void {
  // Between them it goes down, to where all the noise comes from: roofs, seen from over them.
  slab(ctx, '#4d7a48', 48, 256, 52, 40);
  at(ctx, 26, 366, 0.8, () => front(ctx, 0, 0, 84, 130, { wall: '#eec08e', roof: '#c26c4a', seed: 5, chimney: true }));
  poly(ctx, '#3a2a3a', 48, 300, 48, 290, 100, 290, 100, 300);
  for (let i = 0; i < 3; i++) {
    slab(ctx, ['#a98a78', '#c9ae8a', '#f0dfb4'][i], 48, 288 + i * 4, 52, 3);
    slab(ctx, '#7a625e', 48, 291 + i * 4, 52, 1);
  }
  for (const [x, y] of [[56, 296], [60, 304]]) stroke(ctx, '#2f3a4c', 2, x, y, x, y - 34);
  stroke(ctx, '#2f3a4c', 3, 54, 262, 68, 272, 90, 290);
  stroke(ctx, '#7a8aa0', 1, 54, 260, 68, 270, 90, 288);
  front(ctx, -42, 298, 92, 126, { wall: '#efe2c6', roof: '#b9614a', seed: 11, rows: 3, cols: 2, shutters: '#4a7f8c', chimney: true });
  slab(ctx, 'rgba(52,34,78,0.22)', 50, 176, 4, 112);
  front(ctx, 98, 298, 62, 86, { wall: '#d98f7c', roof: '#8d5a5c', steps: true, seed: 4, rows: 2, cols: 2, door: '#3f6f8a' });
}
function laneSign(ctx: Ctx): void {
  slab(ctx, '#3a2a3a', 24, 98, 26, 2);
  for (const x of [28, 46]) slab(ctx, '#3a2a3a', x, 100, 1, 3);
  slab(ctx, '#3a2a3a', 20, 103, 35, 11);
  slab(ctx, '#3f6f8a', 21, 104, 33, 9);
  slab(ctx, '#7fb0c4', 21, 104, 33, 1);
  words(ctx, signed('square'), 38, 111, 9, '#fff6e0');
}

/** The sign that has ruined a man's life. */
export const SIGN = { x: 82, top: 104 } as const;
function sign(ctx: Ctx): void {
  const { x, top } = SIGN;
  slab(ctx, 'rgba(38,26,52,0.26)', x - 6, BACK + 1, 20, 2);
  slab(ctx, '#4a3238', x - 2, top - 3, 5, BACK - top + 5);
  slab(ctx, '#8d6448', x - 2, top - 3, 3, BACK - top + 5);
  slab(ctx, '#c49466', x - 2, top - 3, 1, BACK - top + 5);
  const r = boardFor(34, 4, 'bridge1', 'bridge2') / 2;
  poly(ctx, '#3a2632', x - r - 2, top + 1, x + r + 1, top - 2, x + r + 4, top + 7, x + r + 1, top + 19, x - r - 2, top + 20);
  poly(ctx, '#a8744a', x - r - 1, top + 2, x + r, top - 1, x + r + 3, top + 7, x + r, top + 18, x - r - 1, top + 19);
  poly(ctx, '#d6a468', x - r - 1, top + 2, x + r, top - 1, x + r + 1, top + 1, x - r - 1, top + 4);
  slab(ctx, '#7f5238', x - r, top + 10, r * 2, 1);
  words(ctx, signed('bridge1'), x, top + 9, 9, '#fff3d0');
  // What ought to have been there as well, in pencil.
  const missing = signed('bridgeNot');
  words(ctx, signed('bridge2'), x + (missing ? 8 : 0), top + 17, 9, '#fff3d0');
  if (missing) words(ctx, missing, x - 8, top + 17, 9, '#90603c');
  // They sent a man about it.
  if (signed('twice')) {
    slab(ctx, '#3a2632', x - 13, top + 22, 27, 10);
    slab(ctx, '#d8b27c', x - 12, top + 23, 25, 8);
    slab(ctx, '#f0d4a0', x - 12, top + 23, 25, 1);
    words(ctx, signed('twice'), x + 1, top + 30, 9, '#5d3a4a');
    slab(ctx, '#e8e8ea', x - 11, top + 24, 1, 1);
  }
  // More nails than it needed. Some of them went in.
  for (const [dx, dy, out] of [[-r, 4, 0], [r - 1, 2, 1], [1 - r, 16, 1], [r - 2, 15, 0], [-6, 1, 1], [7, 0, 0]] as const) {
    slab(ctx, '#3a2632', x + dx, top + dy, 2, 2);
    slab(ctx, '#e8e8ea', x + dx - (out ? 1 : 0), top + dy - (out ? 2 : 0), 1 + out, 1);
    if (out) slab(ctx, '#8d8796', x + dx, top + dy - 1, 1, 2);
  }
}

/** Where they land: a strip with a number on it, lamps along it, and somebody's idea of a terminal. */
const STRIP = { y0: 124, y1: 142 } as const;
function airfield(ctx: Ctx): void {
  const { y0, y1 } = STRIP;
  poly(ctx, '#356f4b', 286, y0 - 1, 384, y0 - 1, 392, y1 + 2, 276, y1 + 2);
  for (let i = 0; i < 6; i++) {
    const [k, n] = [i / 6, (i + 1) / 6];
    poly(ctx, i % 2 ? '#9cc863' : '#b9da76', 286 - 10 * k, y0 + (y1 - y0) * k, 384 + 8 * k, y0 + (y1 - y0) * k, 384 + 8 * n, y0 + (y1 - y0) * n, 286 - 10 * n, y0 + (y1 - y0) * n);
  }
  for (let i = 0; i < 5; i++) slab(ctx, '#fffbe8', 306 + i * 15, 133, 9, 1);
  for (let i = 0; i < 4; i++) slab(ctx, '#fffbe8', 285 - i * 0.8, 127 + i * 4, 10, 2);
  for (let i = 0; i < 7; i++) {
    for (const [y, dx] of [[y0 - 1, 288 + i * 15.6], [y1 + 1, 278 + i * 18.6]]) {
      slab(ctx, '#3a3048', dx, y - 2, 3, 3);
      slab(ctx, i % 2 ? '#ffcf6b' : '#e8685a', dx, y - 3, 3, 2);
      slab(ctx, '#fff0c4', dx, y - 3, 1, 1);
    }
  }
}
const BOARD = { x: 302, y: 84, w: 54, h: 31 } as const;
function arrivals(ctx: Ctx): void {
  const { x, y, w, h } = BOARD;
  for (const dx of [6, w - 9]) {
    slab(ctx, '#4a3238', x + dx, y + h, 3, 14);
    slab(ctx, '#a8744a', x + dx, y + h, 1, 14);
  }
  slab(ctx, '#2a2239', x - 2, y - 2, w + 4, h + 4);
  slab(ctx, '#8d6448', x - 1, y - 1, w + 2, h + 2);
  slab(ctx, '#d6a468', x - 1, y - 1, w + 2, 1);
  slab(ctx, '#2f3f4c', x, y, w, h);
  slab(ctx, '#e0a83c', x, y, w, 8);
  slab(ctx, '#ffe08a', x, y, w, 1);
  picture(ctx, '.WWw.. WWWwkk wWwwk. .k.k..', { W: '#fffdf2', w: '#c9c2d2', k: '#2f2b3a' }, x + 2, y + 2);
  words(ctx, signed('arrivals'), x + 31, y + 7, 9, '#2f2b3a');
  for (const dy of [15, 23]) slab(ctx, '#3f5464', x + 1, y + dy, w - 2, 1);
}

/** Three ways to go, and an opinion. */
function signpost(ctx: Ctx): void {
  const x = 391;
  slab(ctx, 'rgba(38,26,52,0.26)', x - 4, BACK + 1, 16, 2);
  slab(ctx, '#4a3238', x - 2, 88, 5, 63);
  slab(ctx, '#e9e2d0', x - 2, 88, 3, 62);
  for (let y = 96; y < 148; y += 14) slab(ctx, '#3a3048', x - 2, y, 4, 6);
  poly(ctx, '#d9534a', x - 3, 88, x + 0.5, 82, x + 4, 88);
  const arm = (y: number, way: 1 | -1, text: string, color: string, long: number) => {
    const [a, b] = way > 0 ? [x - 8, x - 8 + long] : [x + 9, x + 9 - long];
    poly(ctx, '#2a2239', a - way, y - 1, b, y - 1, b + way * 6, y + 4.5, b, y + 10, a - way, y + 10);
    poly(ctx, color, a, y, b, y, b + way * 4.5, y + 4.5, b, y + 9, a, y + 9);
    slab(ctx, tone(color, 0.5), Math.min(a, b), y, long, 1);
    words(ctx, text, (a + b) / 2 + way, y + 7, 9, '#3a2632');
  };
  arm(91, 1, signed('whisky'), '#f3e2b8', 32);
  arm(103, 1, signed('regret'), '#f3e2b8', 32);
  arm(115, -1, signed('youreLate'), '#eab7a0', 23);
}

/* ------------------------------------------------------------ the distillery */

/** It has breathed the stuff for two hundred years, and it leans. */
const LEAN = 0.15;
function leaning(ctx: Ctx, draw: () => void): void {
  ctx.save();
  ctx.transform(1, 0, -LEAN, 1, LEAN * BACK, 0);
  draw();
  ctx.restore();
}
/** Where a point of it has got to. */
const leant = (x: number, y: number): readonly [number, number] => [x + (BACK - y) * LEAN, y];

function limed(ctx: Ctx, x: number, y: number, w: number, h: number, seed: number): void {
  slab(ctx, LIME[1], x, y, w, h);
  slab(ctx, LIME[0], x, y, 2, h);
  slab(ctx, LIME[2], x + w * 0.84, y, w * 0.16, h);
  slab(ctx, LIME[3], x + w - 1, y, 1, h);
  // Where the lime has gone the stones look out.
  for (let i = 0; i < w / 14; i++) {
    const [bx, by] = [x + 3 + hash01(i, seed) * (w - 14), y + 4 + hash01(i, seed + 1) * (h - 14)];
    slab(ctx, LIME[3], bx, by, 8, 3);
    slab(ctx, HONEY[1], bx, by, 4, 2);
    slab(ctx, HONEY[2], bx + 5, by, 3, 2);
    slab(ctx, LIME[0], bx, by + 3, 8, 1);
  }
  slab(ctx, DYKE[2], x, y + h - 5, w, 5);
  for (let q = x; q < x + w - 2; q += 7) slab(ctx, DYKE[1], q, y + h - 5, 6, 2);
}

function still(ctx: Ctx): void {
  leaning(ctx, () => {
    // The bonded store, low and long, with its back to the weather.
    limed(ctx, 505, 118, 50, 31, 5);
    slated(ctx, 100, 119, y => [502 + (118 - y) * 0.1, 558 - (118 - y) * 0.3], SLATE, 5);
    slab(ctx, SLATE[0], 504, 99, 49, 1);
    // The kiln, and the hat that says what they make under it.
    limed(ctx, 420, 100, 32, 49, 9);
    slated(ctx, 66, 101, y => {
      const k = (y - 66) / 34;
      const w = 5 + k ** 1.7 * 15;
      return [436 - w, 436 + w];
    }, SLATE, 9);
    for (let y = 66; y < 101; y++) {
      const w = 5 + ((y - 66) / 34) ** 1.7 * 15;
      slab(ctx, 'rgba(42,34,66,0.34)', 436 + w * 0.3, y, w * 0.7, 1);
    }
    slab(ctx, SLATE[4], 415, 100, 42, 1);
    slab(ctx, '#7f5238', 431, 57, 10, 9);
    for (const dx of [0, 3, 6]) slab(ctx, '#c49466', 431 + dx, 57, 2, 9);
    slab(ctx, '#3a2632', 431, 57, 10, 2);
    slated(ctx, 47, 58, y => {
      const w = 1.5 + ((y - 47) / 10) ** 1.9 * 11;
      return [436 - w, 436 + w];
    }, TAR, 3);
    slab(ctx, TAR[0], 424, 56, 3, 1);
    slab(ctx, TAR[0], 446, 56, 2, 1);
    slab(ctx, '#e0a83c', 435, 41, 2, 6);
    slab(ctx, '#ffe9a0', 434, 41, 2, 2);
    // The still house.
    limed(ctx, 451, 106, 55, 43, 13);
    slated(ctx, 82, 107, y => [448 + (106 - y) * 0.06, 509 - (106 - y) * 0.06], SLATE, 13);
    slab(ctx, SLATE[0], 450, 81, 57, 1);
    slab(ctx, 'rgba(42,34,66,0.3)', 451, 107, 55, 2);
    // Its skylight.
    slab(ctx, '#363553', 484, 88, 15, 12);
    slab(ctx, '#8fc4d4', 485, 89, 13, 10);
    poly(ctx, '#d6f0f2', 485, 89, 493, 89, 485, 97);
    slab(ctx, '#363553', 491, 89, 1, 10);
    // Two windows that have been up all night.
    for (const wx of [456, 494]) {
      slab(ctx, '#4c3440', wx, 125, 9, 13);
      slab(ctx, '#f2b255', wx + 1, 126, 7, 11);
      slab(ctx, '#ffdc88', wx + 1, 126, 4, 6);
      slab(ctx, '#7f5238', wx + 4, 126, 1, 11);
      slab(ctx, '#7f5238', wx + 1, 131, 7, 1);
      slab(ctx, LIME[3], wx - 1, 138, 11, 1);
    }
    slab(ctx, '#4c3440', 432, 114, 8, 12);
    slab(ctx, '#456c84', 433, 115, 6, 10);
    slab(ctx, '#86b6c6', 433, 115, 3, 5);
    slab(ctx, '#4c3440', 436, 115, 1, 10);
    // The door.
    slab(ctx, HONEY[3], 470, 121, 21, 28);
    slab(ctx, HONEY[1], 470, 120, 21, 2);
    slab(ctx, '#38243a', 472, 123, 17, 26);
    slab(ctx, '#b23f3c', 473, 124, 7, 25);
    slab(ctx, '#8d2f3c', 481, 124, 7, 25);
    for (const dx of [473, 476, 481, 484]) slab(ctx, '#d9605a', dx, 124, 1, 25);
    for (const dy of [128, 142]) slab(ctx, '#38243a', 473, dy, 15, 1);
    slab(ctx, '#f0c04c', 479, 136, 1, 3);
    slab(ctx, '#f0c04c', 482, 136, 1, 3);
    // And in the store, one for barrels.
    slab(ctx, '#38243a', 523, 127, 15, 22);
    slab(ctx, '#4a7f8c', 524, 128, 13, 21);
    for (const dx of [524, 528, 532]) slab(ctx, '#6fa6ae', dx, 128, 1, 21);
    slab(ctx, '#38243a', 524, 137, 13, 1);
  });
  const [nx, ny] = leant(478, 117);
  const second = signed('regret2');
  words(ctx, signed('regret1'), nx + (second ? 1.5 : 0.5), ny - (second ? 5 : 0), 9, '#5d3a4a');
  words(ctx, second, nx + 0.5, ny + 1, 9, '#5d3a4a');
  const [yx, yy] = leant(531, 125);
  words(ctx, '1823', yx, yy, 9, '#8a7a8c');
  // A beam against it, and a book under the beam.
  stroke(ctx, '#3a2632', 5, 578, 149, 562, 121);
  stroke(ctx, '#a8744a', 3, 578, 148, 562, 121);
  stroke(ctx, '#d6a468', 1, 576, 147, 561, 121);
  slab(ctx, '#b23f3c', 574, 148, 9, 2);
  slab(ctx, '#fff6dc', 575, 149, 8, 1);
  casks(ctx);
}

const CASK = `
  ..kkkkkk..
  .khhbbbbk.
  kggggggggk
  khhbbbbddk
  khhbbbbddk
  kggggggggk
  khhbbbbddk
  .khbbbbdk.
  ..kkkkkk..`;
const CASK_PAINT = { k: '#3a2430', h: '#dba066', b: '#b5763f', d: '#82502f', g: '#6f6a80' };
/** The end of one, with the year on it that nobody waited for. */
const END = `
  ..kkkkk..
  .kgggggk.
  kghhbbbgk
  kghbbbdgk
  kgbbkbdgk
  kgbbbddgk
  kgbbdddgk
  .kgggggk.
  ..kkkkk..`;
function casks(ctx: Ctx): void {
  slab(ctx, 'rgba(38,26,52,0.28)', 538, 150, 34, 2);
  for (const [x, y] of [[540, 143], [549, 143], [544, 135]]) picture(ctx, END, CASK_PAINT, x, y);
  picture(ctx, CASK, CASK_PAINT, 412, 142);
}

/* ------------------------------------------------------------ the cow's house */

function byre(ctx: Ctx): void {
  const [x, w] = [596, 60];
  cells(ctx, x, 122, w, 28, (i, j) => {
    const row = Math.floor(j / 4);
    const u = (i + hash01(row, 31) * 8) % 8;
    const k = hash01(Math.floor((i + hash01(row, 31) * 8) / 8) + row * 27, 33);
    const side = i > x + w * 0.85 ? 1 : 0;
    return j % 4 === 3 || u < 1 ? DYKE[3] : j % 4 === 0 && k > 0.4 ? HONEY[side] : k > 0.6 ? HONEY[1 + side] : DYKE[1 + side];
  });
  // Thatch, with a fringe, as she wears it herself.
  cells(ctx, x - 5, 98, w + 10, 32, (i, j) => {
    const u = (i - x - w / 2) / (w / 2 + 5);
    const top = 100 + u * u * 7 + rough(i, 5, 35);
    const edge = 122 + rough(i, 3, 37) * 5;
    if (j < top || j > edge) return null;
    if (j < top + 3) return j < top + 1 ? '#fbe6a4' : i % 4 < 2 ? '#a8743c' : '#d9a552';
    const s = streak(j, i, 39, 5);
    return j > edge - 2 ? '#8a5a38' : s > 0.45 ? '#f3cf7c' : s < -0.5 ? '#b27c40' : u > 0.6 ? '#c08c48' : '#dba954';
  });
  slab(ctx, 'rgba(42,26,60,0.34)', x, 126, w, 2);
  // A door in two halves, the upper one open to see who it is.
  slab(ctx, '#38243a', x + 10, 128, 14, 21);
  slab(ctx, '#f2b255', x + 11, 129, 12, 9);
  slab(ctx, '#ffdc88', x + 11, 129, 7, 6);
  slab(ctx, '#4f8a5c', x + 11, 138, 12, 11);
  slab(ctx, '#8fc47c', x + 11, 138, 12, 1);
  for (const dx of [14, 18]) slab(ctx, '#356b4e', x + dx, 139, 1, 10);
  picture(ctx, 'y...y y...y yy.yy .yyy.', { y: '#c9ccd8' }, x + 15, 123);
  // A window, for looking out of at the weather with contempt.
  slab(ctx, '#38243a', x + 34, 129, 13, 11);
  slab(ctx, '#6f9fb4', x + 35, 130, 11, 9);
  for (const dx of [35, 43]) slab(ctx, '#f6e6e0', x + dx, 130, 3, 7);
  for (const dx of [36, 44]) slab(ctx, '#d9534a', x + dx, 130, 1, 7);
  at(ctx, x + 32, 142, 0.5, () => flowers(ctx, 0, 0, 34, 6));
}

/* ------------------------------------------------------------- Can MacPuig */

const HOUSE: Tone = ['#b8a4b8', '#8d7c9c', '#6e6085', '#51466a', '#30284a'];
/** The way up from the gate, by its middle and its width. */
const WAY = [[90, 797, 6], [98, 789, 7], [106, 776, 8], [114, 762, 9], [122, 757, 10], [132, 748, 13], [141, 740, 17], [150, 738, 23]] as const;

function pathUp(ctx: Ctx): void {
  for (let y = WAY[0][0]; y < BACK + 1; y++) {
    let i = 1;
    while (WAY[i][0] < y) i++;
    const [[y0, x0, w0], [y1, x1, w1]] = [WAY[i - 1], WAY[i]];
    const k = (y - y0) / (y1 - y0);
    const w = Math.round(w0 + (w1 - w0) * k);
    const l = Math.round(x0 + (x1 - x0) * k - w / 2);
    slab(ctx, '#356f4b', l - 1, y, w + 2, 1);
    slab(ctx, '#e8d09a', l, y, w, 1);
    slab(ctx, '#f8e8bc', l + 1, y, w * 0.4, 1);
    slab(ctx, '#b39468', l + w - 2, y, 2, 1);
    if (y % 7 === 3) slab(ctx, '#a98a68', l + w * 0.3, y, w * 0.4, 1);
  }
}

/** Crooked, on its rise, with one light on and an eye at the attic. */
function mansion(ctx: Ctx): void {
  const [l, w, m, d, k] = HOUSE;
  // The wing they do not mention.
  poly(ctx, k, 755, 92, 757, 66, 779, 63, 779, 92);
  poly(ctx, w, 757, 91, 758, 67, 778, 65, 778, 91);
  poly(ctx, l, 757, 91, 758, 67, 760, 67, 759, 91);
  slated(ctx, 53, 67, y => [754 + (66 - y) * 0.5, 782 - (66 - y) * 0.2], TAR, 21);
  // The tower, which has seen the wing and leans away.
  poly(ctx, k, 814, 93, 816, 34, 836, 36, 832, 93);
  poly(ctx, w, 815, 92, 817, 35, 835, 37, 831, 92);
  poly(ctx, l, 815, 92, 817, 35, 820, 35, 818, 92);
  poly(ctx, m, 826, 92, 829, 36, 835, 37, 831, 92);
  poly(ctx, k, 811, 36, 820, 22, 829, 3, 831, 20, 841, 38);
  poly(ctx, TAR[1], 813, 35, 821, 22, 828.5, 6, 830, 20, 838, 36.5);
  poly(ctx, TAR[0], 813, 35, 821, 22, 828, 7, 826, 20, 820, 35);
  poly(ctx, TAR[3], 829, 8, 830, 20, 838, 36.5, 830, 36);
  for (const [y, a, b] of [[13, 825, 830], [20, 822, 831], [27, 818, 834]]) slab(ctx, TAR[3], a, y, b - a, 1);
  stroke(ctx, k, 1, 829, 5, 830, -1);
  // The house itself.
  poly(ctx, k, 773, 93, 770, 46, 815, 43, 817, 93);
  poly(ctx, w, 774, 92, 771, 47, 814, 44, 816, 92);
  poly(ctx, l, 774, 92, 771, 47, 774, 47, 777, 92);
  poly(ctx, m, 805, 92, 803, 45, 814, 44, 816, 92);
  // Timber in it, put there to help.
  for (const pts of [[772, 62, 815, 60], [786, 46, 788, 61], [800, 45, 801, 60], [788, 61, 800, 46]]) stroke(ctx, d, 1, ...pts);
  poly(ctx, k, 764, 49, 779, 28, 790, 8, 797, 24, 821, 45);
  poly(ctx, TAR[1], 767, 47.5, 780, 28, 790, 11, 796, 25, 817, 44);
  poly(ctx, TAR[0], 767, 47.5, 780, 28, 790, 12, 788, 28, 779, 47);
  poly(ctx, TAR[2], 791, 13, 796, 25, 817, 44, 800, 45);
  for (const [y, a, b] of [[20, 785, 794], [26, 782, 797], [32, 778, 803], [38, 773, 810]]) {
    slab(ctx, TAR[3], a, y, b - a, 1);
    for (let x = a + 1; x < b - 2; x += 5) slab(ctx, TAR[3], x, y - 3, 1, 3);
  }
  // A chimney that has been told to stand up straight.
  poly(ctx, k, 802, 35, 803, 12, 813, 14, 811, 43);
  poly(ctx, '#a57f86', 803, 34, 804, 14, 811, 15, 810, 41);
  poly(ctx, '#cda49a', 803, 34, 804, 14, 806, 14, 805, 36);
  slab(ctx, k, 801, 11, 13, 3);
  slab(ctx, HONEY[1], 802, 11, 9, 1);
  // The attic, and something brass in it that follows him about.
  poly(ctx, k, 782, 42, 782, 32, 787, 27, 793, 32, 793, 42);
  slab(ctx, '#ffd873', 784, 33, 7, 8);
  slab(ctx, '#fff2b8', 784, 33, 4, 4);
  stroke(ctx, '#3a2632', 3, 787, 38, 777, 41);
  stroke(ctx, '#e0a83c', 1, 787, 37, 777, 40);
  slab(ctx, '#d6f0f2', 775, 39, 2, 3);
  const window_ = (x: number, y: number, ww: number, hh: number, lit = false) => {
    slab(ctx, k, x - 1, y - 1, ww + 2, hh + 2);
    slab(ctx, lit ? '#ffd873' : '#40587c', x, y, ww, hh);
    slab(ctx, lit ? '#fff2b8' : '#7a9cb4', x, y, ww * 0.5, hh * 0.5);
    slab(ctx, k, x + ww / 2, y, 1, hh);
    slab(ctx, l, x - 1, y + hh + 1, ww + 2, 1);
  };
  window_(777, 50, 7, 9);
  window_(803, 49, 7, 9);
  window_(804, 70, 8, 11, true);
  window_(762, 73, 8, 10);
  window_(822, 45, 6, 9);
  window_(821, 64, 5, 8);
  // The door it would like you to use, and the steps.
  slab(ctx, k, 787, 69, 14, 24, [6, 6, 0, 0]);
  slab(ctx, '#8a4536', 789, 71, 10, 21, [5, 5, 0, 0]);
  slab(ctx, '#b8654a', 789, 74, 3, 18);
  slab(ctx, '#5f2f33', 794, 71, 1, 21);
  slab(ctx, '#f0c04c', 796, 82, 2, 2);
  slab(ctx, HONEY[1], 784, 91, 20, 1);
  slab(ctx, HONEY[2], 782, 93, 24, 1);
  // Ivy, holding it together.
  for (let i = 0; i < 26; i++) {
    const y = 92 - i * 1.7;
    const x = 773 + hash01(i, 41) * (3 + i * 0.12);
    slab(ctx, i % 3 ? '#3d6a48' : '#78a452', x, y, 3, 2);
    if (i % 4 === 0) slab(ctx, '#2a4a40', x + 2, y + 1, 3, 2);
  }
  // A tree that has heard about the soup.
  const bark = '#2f2742';
  for (const pts of [[846, 100, 845, 78, 841, 66], [843, 72, 836, 62], [845, 78, 850, 66], [841, 66, 843, 54], [841, 66, 835, 56]]) stroke(ctx, bark, 2, ...pts);
  for (const pts of [[843, 54, 840, 48], [843, 54, 847, 47], [836, 62, 832, 60]]) stroke(ctx, bark, 1, ...pts);
}

/** The gate, the wall it is in, and a notice that somebody has corrected. */
function gate(ctx: Ctx): void {
  const iron = ['#241d30', '#766c8a'];
  dyke(ctx, 660, 716, x => 134 - (x - 660) * 0.06, () => BACK + 1, 71);
  dyke(ctx, 762, WIDE, x => 131 - (x - 762) * 0.02, () => BACK + 1, 73);
  for (let i = 0; i < 9; i++) {
    const x = 724 + i * 4 - (i > 4 ? 1 : 0);
    const top = 116 - Math.round(Math.sin((i / 8) * Math.PI) * 9) + (i === 6 ? 3 : 0);
    slab(ctx, iron[0], x, top, 2, 151 - top);
    slab(ctx, iron[1], x, top + 4, 1, 40);
    slab(ctx, iron[0], x - 1, top + 2, 4, 1);
    slab(ctx, iron[0], x, top - 2, 1, 2);
  }
  for (const y of [120, 144]) {
    slab(ctx, iron[0], 722, y, 37, 2);
    slab(ctx, iron[1], 722, y, 37, 1);
  }
  for (const [x, turn] of [[713, 1], [759, 0]] as const) {
    slab(ctx, 'rgba(38,26,52,0.28)', x, BACK + 1, 18, 2);
    slab(ctx, HONEY[4], x - 1, 104, 13, 47);
    slab(ctx, HONEY[1], x, 105, 11, 45);
    slab(ctx, HONEY[0], x, 105, 2, 45);
    slab(ctx, HONEY[2], x + 8, 105, 3, 45);
    for (let y = 112; y < 148; y += 7) {
      slab(ctx, HONEY[3], x, y, 11, 1);
      slab(ctx, HONEY[3], x + ((y / 7) % 2 ? 4 : 7), y - 6, 1, 6);
    }
    slab(ctx, HONEY[4], x - 3, 100, 17, 5);
    slab(ctx, HONEY[0], x - 2, 101, 14, 1);
    slab(ctx, HONEY[1], x - 2, 102, 14, 2);
    // On each of them a tureen, in stone, with the lid on.
    picture(ctx, `
      .....kk.....
      ...kkahkk...
      ..kaahhbbk..
      .kkkkkkkkkk.
      kkaahhhhbbkk
      k.kahhhbbk.k
      .kkahhhbbkk.
      ...kkkkkk...`, { k: '#4a3f56', a: '#f6ecd4', h: '#d3c4ac', b: turn ? '#a3929a' : '#98889a' }, x - 1, 92);
  }
  // The notice.
  const dog = wideOf(signed('dog'));
  const both = dog + wideOf(signed('soup')) + 4;
  const wide = Math.max(34, both + 2);
  const left = 740 - wide / 2;
  slab(ctx, '#3a2632', left - 1, 103, wide + 2, 20);
  slab(ctx, '#fdf3d6', left, 104, wide, 18);
  slab(ctx, '#ffffff', left, 104, wide, 1);
  slab(ctx, '#d9c8a8', left, 121, wide, 1);
  words(ctx, signed('beware'), 740, 111, 9, '#b23f3c');
  const from = 740 - Math.round(both / 2);
  words(ctx, signed('dog'), from + dog / 2, 119, 9, '#a59a9c');
  slab(ctx, '#b23f3c', from - 1, 116, dog + 2, 1);
  words(ctx, signed('soup'), from + both - wideOf(signed('soup')) / 2, 119, 9, '#3a2632');
  // And the rest of it, which would not go on that one: hung from it, and not dry yet.
  const more = Math.max(wideOf(signed('second1')), wideOf(signed('second2')) + 20) + 6;
  const under = 740 - Math.round(more / 2);
  for (const x of [729, 751]) slab(ctx, iron[0], x, 122, 1, 4);
  slab(ctx, '#3a2632', under - 1, 125, more + 2, 20);
  slab(ctx, '#fdf3d6', under, 126, more, 18);
  slab(ctx, '#ffffff', under, 126, more, 1);
  slab(ctx, '#d9c8a8', under, 143, more, 1);
  words(ctx, signed('second1'), 740, 133, 9, '#c9362f');
  words(ctx, signed('second2'), 736, 141, 9, '#c9362f');
  for (const [dx, long] of [[-20, 3], [9, 2], [22, 4]]) if (Math.abs(dx) < more / 2 - 3) slab(ctx, '#c9362f', 740 + dx, 133, 1, long);
  picture(ctx, 's..s..s .s..s.. bbbbbbb .bbbbb. ..bbb..', { s: '#9a8f9c', b: '#c9453d' }, 736 + Math.ceil(wideOf(signed('second2')) / 2) + 3, 136);
}

/* --------------------------------------------------------------- all of it */

/** The place itself, baked once for each weather. */
export function hill(ctx: Ctx): void {
  small(town, land, walls, brook, mansion, pathUp, airfield)(ctx);
  lane(ctx);
  small(laneSign, c => dyke(c, 80, 116, x => 138 + Math.max(0, x - 100) * 0.3, () => BACK, 61), arrivals, byre, still, gate, pool, road, bridge, boulders, sign, signpost)(ctx);
}

/** What is nearer than he is: grass, and a thistle or two that has got above itself. */
export function hillNear(ctx: Ctx, wide: number): void {
  small(c => {
    const foot = H / PIXEL;
    for (let i = 0; i < wide / 2 / 5; i++) {
      const x = i * 5 + hash01(i, 3) * 4;
      // Nothing before the burn, which is worth seeing.
      const open = Math.min(1, Math.abs(x - 168) / 74) ** 4 * (0.35 + 0.65 * rough(x, 44, 7));
      const tall = 15 * open;
      if (tall < 4) continue;
      for (let q = 0; q < 3; q++) {
        const lean = 2 + hash01(i * 3 + q, 5) * 4;
        stroke(c, ['#2f5f48', '#3f7a4b', '#6a9a4e'][q], 1, x + q * 2, foot, x + q * 2 + lean * 0.3, foot - tall * 0.6, x + q * 2 + lean, foot - tall * (0.7 + hash01(i * 3 + q, 9) * 0.4));
      }
      if (i % 11 === 4) for (let q = 0; q < 6; q++) slab(c, ['#94618c', '#d79dc6'][q % 2], x + (q % 3) * 2, foot - tall - 1 + q, 2, 1);
    }
  })(ctx);
}

export const hillShapes: Shapes = {
  back: [
    ['far', small(land, walls)],
    ['mid', ctx => {
      lane(ctx);
      small(arrivals, byre, still)(ctx);
    }],
    ['near', small(bridge, sign, signpost, gate)]
  ],
  lost: [['mid', small(mansion)]],
  // A hill with two sheep on it, that breathes; something with a beard; and something at its ease, with horns on.
  out: (s, t) => {
    const { crossed, scarf } = s.flags;
    const troll = crossed ? POSTS.bank : POSTS.bridge;
    const goat = crossed ? GRAZES : 516;
    const foot = Math.round(300 - rise(troll) + (crossed ? 0 : 24 * (rise(troll) / (HUMP * PIXEL))));
    return [
      { x: troll, depth: 'mid', draw: c => person(c, troll, foot, ramonAs({ mood: crossed ? 'mild' : 'stands', hurt: 0, combed: !!crossed, scarf: !!scarf && !!crossed }), { face: -1, clock: t }), eyes: [troll - 46, foot - 100, 18, '#ffe9a0'] },
      { x: goat, depth: 'near', draw: c => person(c, goat, 302, GOATS.chews, { face: -1, clock: t }), eyes: [goat - 34, 224, 0, '#d6f08a'] },
      { x: 1352, depth: 'near', draw: c => drawCowHome(c, 1352, 302, false, t), eyes: [1390, 206, 20, '#ffcf8a'] }
    ];
  }
};

/* ------------------------------------------------------ whoever is there */

/** Whether everything has stopped, and whether that is so that a telephone can be heard, a very long way down. */
export const hushed = (f: Frame): boolean => f.cued?.name === 'hush' || rings(f);
const rings = (f: Frame): boolean => ['mumcall.quiet', 'mumcall.what', 'mumcall.foryou'].includes(f.line?.key ?? '');
/** The clock of whatever is not anybody: it stands still in all that quiet, wherever it had got to. */
const passing = (f: Frame): number => (f.still ? 0 : (f.passing ?? f.clock));

/** Water that is going somewhere, in small light dashes. */
function running(ctx: Ctx, t: number): void {
  for (let i = 1; i < FALLS.length; i++) {
    const [[x0, y0, w0], [x1, y1, w1]] = [FALLS[i - 1], FALLS[i]];
    for (let q = 0; q < 3; q++) {
      const k = (t * (i % 2 ? 2 : 1.1) + q / 3 + i * 0.37) % 1;
      const u = hash01(i * 7 + q, 91) - 0.5;
      const [x, y] = [x0 + (x1 - x0) * k + u * (w0 + (w1 - w0) * k) * 0.8, y0 + (y1 - y0) * k];
      slab(ctx, i % 2 ? '#ffffff' : '#c9ecec', x, y, i % 2 ? 1 : 2, i % 2 ? 2 : 1);
    }
  }
  // Out from under the arch, wider and slower the nearer it comes.
  for (let i = 0; i < 26; i++) {
    const k = (t * 0.34 + hash01(i, 95)) % 1;
    const y = Math.round(166 + k * 14);
    const [l, r] = SHORE(y);
    const u = 0.08 + hash01(i, 97) * 0.84;
    const x = l + 2 + (r - l - 8) * (0.5 + (u - 0.5) * (0.55 + k * 0.45));
    slab(ctx, i % 4 ? '#8fd0d4' : '#e6f8f6', x, y, 2 + Math.round(k * 4), 1);
  }
}

const SPLASHED = 1.2;
/** Whether he is in the burn, or on his way out of it. */
export const inBurn = (f: Frame): boolean => bathing(f.story, f.paco) || f.cued?.name === 'climb';
/** Him in it, as far as the belt, and less of him under it with every step he takes. */
function bather(ctx: Ctx, f: Frame): void {
  const { x, y } = f.paco;
  const climbs = f.cued?.name === 'climb';
  const age = f.still ? 9 : (f.splash ?? 9);
  // Down with the splash, and up again with an opinion.
  const deep = climbs ? Math.min(1, Math.max(0, (x - 236) / 44)) * 40 : 40 + Math.max(0, 1 - Math.max(0, age - 0.25) * 4) * 46;
  if (!climbs && age < 0.25) return;
  const bob = climbs || f.still ? 0 : Math.sin(f.clock * 2.2) > 0.3 ? PIXEL : 0;
  const floats = !!f.paco.hat && !climbs;
  const him = paco({ ...f.paco, hat: !!f.paco.hat && climbs, walking: climbs, face: f.line?.key === 'burn.2' ? -1 : f.paco.face }, 'stand', true);
  const foot = Math.round((y + 6 + deep + bob) / PIXEL) * PIXEL;
  // Where the water comes up to on him.
  const top = y + 6 + Math.min(4, deep);
  within(ctx, x - 80, 0, 160, top, () => stamp(ctx, him.canvas, x, foot, him.ox, him.oy));
  if (floats) {
    // It has stayed up, which is more than he did.
    const [hx, up] = [x + 46, f.still || Math.sin(f.clock * 2.2 + 2) > 0 ? 0 : PIXEL];
    slab(ctx, '#3f86a0', hx - 22, top + 2, 46, 2);
    drawHat(ctx, hx, top - up, null);
    slab(ctx, '#d6f2f6', hx - 26, top + 2, 12, 2);
    slab(ctx, '#ffffff', hx + 12, top + 2, 14, 2);
  }
  if (deep < 6) return;
  at(ctx, 0, 0, PIXEL, () => {
    const [px, py] = [Math.round(x / PIXEL), Math.round(top / PIXEL)];
    const w = 11 + (Math.sin(f.clock * 3) > 0 && !f.still ? 1 : 0);
    slab(ctx, '#3f86a0', px - w, py, w * 2 + 1, 1);
    slab(ctx, '#d6f2f6', px - w + 2, py - 1, 7, 1);
    slab(ctx, '#ffffff', px + 4, py - 1, w - 5, 1);
    slab(ctx, '#d6f2f6', px - w - 3, py + 1, 6, 1);
    slab(ctx, '#d6f2f6', px + w - 3, py + 1, 6, 1);
  });
}

/** A man in a burn: up it goes, and down it comes. */
function dunked(ctx: Ctx, age: number): void {
  const [x, y] = [BURN[0] / PIXEL, BURN[1] / PIXEL + 3];
  if (age < 0.8) {
    const k = age / 0.8;
    const tall = Math.sin(Math.min(1, k * 1.25) * Math.PI) * 44;
    for (let i = -8; i <= 8; i++) {
      const h = tall * (0.45 + 0.55 * hash01(i + 9, 3)) * (Math.abs(i) > 4 ? 1.1 : k > 0.45 ? 0.3 : 0.85);
      if (h < 2) continue;
      const foot = x + i * 2.6;
      const top = foot + i * (0.8 + k * 2.4);
      poly(ctx, '#5fa9b8', foot - 2.5, y + 2, top, y - h, foot + 2.5, y + 2);
      poly(ctx, '#d6f2f6', foot - 2.5, y + 2, top - 0.6, y - h, foot, y + 2);
    }
  }
  for (let i = 0; i < 26; i++) {
    const [vx, vy] = [(hash01(i, 5) - 0.5) * 120, 70 + hash01(i, 7) * 90];
    const s = age * 1.25;
    const [dx, dy] = [x + vx * s, y - vy * s + 150 * s * s];
    if (dy > y + 5) continue;
    slab(ctx, '#3f86a0', dx, dy, 2, 3);
    slab(ctx, '#eafafc', dx, dy, 1, 2);
  }
  // Rings, and what is left of its dignity.
  for (const [r, c] of [[16, '#d6f2f6'], [10, '#ffffff']] as const) {
    const w = r + Math.min(1, age) * 16;
    for (const s of [-1, 1]) {
      slab(ctx, c, x + s * w * 0.7 - 5, y + 2, 10, 1);
      slab(ctx, c, x + s * w - 2, y + 1, 4, 1);
    }
  }
}

const LAUGHS = [`
  .......kkkkkkk.........
  ....kkkwwwwwwwkkk...kk.
  .kkkwwwwwwwwwwwwwkkkbk.
  kwwwwwwwfwwwwwwwwwwwbbk
  .kmmkwwffwwwwwwaaaaabbk
  ..kmmkaffaaaaaabbbkkkbk
  kkkmkaaaaaakbbbbkk...kk
  kaakaEkaabbbbkkk.......
  .kkaakkbbbkkk..........
  ...kkkkkk..............`, `
  .......kkkkkkk.........
  ....kkkwwwwwwwkkk....kk
  kkkkwwwwwwwwwwwwwkkkkbk
  kwwwkwwwwwwwwwwwwwwwbbk
  .kkkmkwwwwwwwwwaaaaabk.
  ...kmkaffffaaaabbbkkbbk
  .kkkkaafffakbbbbkk..kkk
  kaaaaEkaabbbbkkk.......
  .kkaakkbbbkkk..........
  ...kkkkkk..............`].map(rows => rowsOf(rows).map(r => [...r].reverse().join('')));
/** The one who was in there already: on its back, holding on to the water. It has seen this before and it has not stopped being funny. */
function fish(ctx: Ctx, age: number): void {
  const slaps = Math.floor(age * 6) % 2;
  const [x, y] = [124 - (Math.floor(age * 3) % 2), 166 - slaps];
  within(ctx, 0, 0, 640, 174, () => picture(ctx, LAUGHS[slaps], { k: '#2f3f5c', w: '#ffffff', a: '#bcd6de', b: '#7fa6ba', f: '#e79a62', E: '#ffffff', m: '#e2607a' }, x, y));
  // Its tears, and what it does to the water.
  for (let i = 0; i < 4; i++) {
    const k = (age * 1.6 + i / 4) % 1;
    slab(ctx, '#eafafc', x + 18 + (i % 2 ? 7 : 4) * k, y + 5 - Math.sin(k * Math.PI) * 9, 1, 2);
  }
  slab(ctx, '#d6f2f6', x + 16, 174, 9, 1);
  slab(ctx, '#ffffff', x + 1, 174, 14, 1);
  slab(ctx, '#d6f2f6', x + 4, 176, 12, 1);
  if (slaps) for (const [dx, dy] of [[9, -5], [12, -8], [15, -5], [17, -8]]) slab(ctx, '#eafafc', x + dx, y + dy, 1, 2);
}

/** What he has done to whom: a line of each on the edge of the bridge, a stone at a time. */
function tally(ctx: Ctx, right: number, wrong: number, fresh: { mine: boolean; age: number } | null): void {
  const put = (x: number, i: number, n: number, mine: boolean) => {
    const y = edge(x);
    if (i >= n) {
      // Where one will go: a hollow worn in the top of the wall.
      slab(ctx, '#7d7580', x - 2, y, 4, 1);
      return;
    }
    const last = fresh && fresh.mine === mine && i === n - 1;
    const drop = last ? Math.max(0, 1 - fresh.age * 3.4) ** 2 * 40 : 0;
    const c = mine ? ['#ffd9a0', '#d98d52', '#94503e'] : ['#d3e582', '#86b04e', '#4a7444'];
    // A pebble, no two quite alike: his from the beach, and the other one's with moss on.
    const [l, t, w] = [x - 3 - (i % 2), y - 4 - drop, 6 + (i % 2)];
    slab(ctx, '#2a2036', l + 1, t - 1, w - 2, 1);
    slab(ctx, '#2a2036', l - 1, t, w + 2, 3);
    slab(ctx, '#2a2036', l, t + 3, w + 1, 1);
    slab(ctx, c[1], l + 1, t, w - 2, 3);
    slab(ctx, c[1], l, t + 1, w, 2);
    slab(ctx, c[0], l + 1, t, 3, 1);
    slab(ctx, c[0], l, t + 1, 2, 1);
    slab(ctx, c[2], l + w - 3, t + 2, 3, 1);
  };
  for (let i = 0; i < BRIDGE_WIN; i++) put(129 + i * 9, i, right, true);
  for (let i = 0; i < BRIDGE_LOSE; i++) put(207 - i * 9, i, wrong, false);
}

const standing = createStanding();
function scoreOf(f: Frame): { right: number; wrong: number; fresh: { mine: boolean; age: number } | null } {
  const key = f.line?.key ?? null;
  const { right, wrong } = standing(f.story, key);
  const verdict = verdictOf(f.story, key);
  return { right, wrong, fresh: verdict && verdict !== 'free' && key !== 'tro.lost' ? { mine: verdict === 'hit', age: f.still ? 9 : f.line!.age } : null };
}

const MOODS: Partial<Record<string, Mood>> = {
  'troll.halt': 'roar', 'troll.no': 'roar', 'troll.spelling': 'shy', 'troll.grew': 'face', 'troll.rhyme': 'verse', 'troll.tin': 'verse', 'troll.first': 'guard', 'troll.again': 'gloat', 'troll.learn': 'gloat',
  'tro.hit1': 'ooh', 'tro.hit2': 'sits', 'tro.hit3': 'tooth', 'tro.hit4': 'weeps', 'tro.miss1': 'gloat', 'tro.miss2': 'gloat', 'tro.miss3': 'gloat', 'tro.miss4': 'gloat', 'tro.miss5': 'gloat', 'tro.sorry': 'roar', 'tro.sorry3': 'roar', 'tro.prose': 'gloat', 'tro.yes.undone': 'buttons', 'tro.yes.tired': 'face', 'tro.yes.legal': 'ooh', 'tro.yes.chair': 'ooh', 'tro.yes.head': 'shy', 'tro.miss.any.school': 'face', 'tro.miss.any.head': 'shy', 'tro.miss.any.clock': 'roar', 'tro.miss.door.head': 'shy', 'tro.legal': 'gloat', 'tro.undone': 'buttons', 'tro.lost': 'roar',
  'tro.tired': 'face', 'tro.tired2': 'face', 'fri.own1': 'verse', 'fri.own3': 'weeps', 'tv.undone': 'buttons', 'ram.rusty': 'shy', 'fri.hit2': 'shy', 'fri.hit4': 'shy', 'tv.final': 'roar', 'tv.no': 'roar', 'tv.no2': 'roar', 'tv.no3': 'roar', 'mumcall.back': 'shy', 'mumcall.scarf': 'shy', 'mumcall.eating': 'mild', 'mumcall.cross': 'shy', 'mumcall.what': 'hears',
  'moan.trollBack': 'gloat', 'moan.trollMild': 'shy', 'idle.ramon': 'shy', 'scarf.on': 'shy', 'show.troll.thistle': 'brush'
};
/** For whatever else he says: one of these, and always the same one. */
const FAMILY: readonly (readonly [RegExp, readonly Mood[]])[] = [
  [/^tro\.miss\./, ['gloat', 'face', 'ooh', 'gloat', 'face']], [/^fri\./, ['gloat', 'ooh', 'shy', 'gloat']]
];
const moodOf = (key: string): Mood | undefined => {
  const some = MOODS[key] ? null : FAMILY.find(([of]) => of.test(key))?.[1];
  return some ? some[[...key].reduce((n, c) => (n * 7 + c.charCodeAt(0)) % 997, 0) % some.length] : MOODS[key];
};
/** Where he stands on his bridge, and off it. */
const POSTS = { bridge: 336, bank: BANK, goat: 498 } as const;
/** Everybody moves up once the troll is off his bridge, so that there is a place in the row for Paco. */
export const GRAZES = 558;
export const ROWS = [[596, 646, 696], [676, 718, 760]] as const;
/** When he last had his hands over the goat's ears, which he has to come back from. */
let covered = -9;

function trollAt(ctx: Ctx, f: Frame, speaks: boolean): void {
  const s = f.story;
  const key = f.line?.key ?? '';
  const age = f.line?.age ?? 0;
  const call = key.startsWith('mumcall.');
  const combed = !!s.flags.crossed || ['mumcall.back', 'mumcall.scarf', 'mumcall.eating', 'mumcall.cross', 'mumcall.how'].includes(key);
  const boxing = s.talk === 'troll' && !combed;
  const score = scoreOf(f);
  let x: number = combed && s.flags.crossed ? POSTS.bank : POSTS.bridge;
  let stride: number | undefined;
  let face: 1 | -1 = f.paco.x > x + 20 && !boxing && !call ? 1 : -1;
  let mood: Mood = combed ? 'mild' : boxing ? 'guard' : 'stands';
  if (key.startsWith('tv.')) mood = 'verse';
  if (key.startsWith('burn.')) mood = 'gloat';
  if (f.cued?.name === 'hush') mood = 'roar';
  if (rings(f) || f.cued?.name === 'gasp') mood = 'hears';
  if (f.cued?.name === 'dunk') mood = f.cued.age < 0.7 ? 'shoves' : 'gloat';
  if (s.flags.scarf && combed && key.startsWith('scarf.')) mood = 'shy';
  mood = moodOf(key) ?? mood;
  // With both arms full, and not wanting to be told whose it is.
  if (held(f.paco)) mood = 'gloat';
  if (key === 'mumcall.goes') {
    // Down to the harbour, by the way Paco came, at the run of somebody who has been called in for his tea.
    if (f.still || age > 2.6) return;
    x = POSTS.bridge - age * 165;
    stride = age * 13;
    mood = 'goes';
  }
  if (key === 'tro.yes.head' && (f.still || age > 1.1)) {
    // To the goat, who has the scarf on.
    face = 1;
    mood = 'mild';
  }
  if (key === 'tro.sorry3') {
    // Over to it, before it hears any more.
    const k = f.still ? 1 : Math.min(1, age / 0.6);
    x = POSTS.bridge + (POSTS.goat - POSTS.bridge) * k;
    face = k < 1 ? 1 : -1;
    mood = k < 1 ? 'goes' : 'covers';
    if (k < 1) stride = age * 13;
    covered = f.clock;
  } else if (!f.still && f.clock > covered && f.clock - covered < 0.6) {
    x = POSTS.goat + (POSTS.bridge - POSTS.goat) * ((f.clock - covered) / 0.6);
    stride = f.clock * 13;
    mood = 'goes';
  }
  if (f.cued?.name === 'cross' && !f.still && f.cued.age < 1.2) {
    // Off his own bridge, to let somebody by.
    x = POSTS.bridge + (POSTS.bank - POSTS.bridge) * (f.cued.age / 1.2);
    stride = f.cued.age * 11;
    mood = 'goes';
    face = 1;
  }
  const y = Math.round(300 - rise(x) + (x > 300 && x < 400 ? 24 * (rise(x) / (HUMP * PIXEL)) : 0) + (key === 'mumcall.goes' ? 4 : 0) - (mood === 'covers' ? 10 : 0));
  const hurt = (boxing || hushed(f) || f.cued?.name === 'gasp' ? Math.min(4, Math.max(score.right, hushed(f) ? 4 : 0)) : key === 'mumcall.goes' ? 4 : 0) as Hurt;
  const clock = speaks ? f.clock : passing(f);
  person(ctx, x, y, ramonAs({ mood, hurt, combed, scarf: !!s.flags.scarf && combed }), { face, clock, talking: speaks, stride });
  if (hurt === 4 && mood === 'hears' && !f.still) {
    // One of them gets as far as his chin and lets go.
    const k = (f.clock * 0.8) % 1;
    const [dx, dy] = [x - 56, y - 88 + Math.round((k * k * 84) / 2) * 2];
    if (k < 0.94) picture(ctx, '.k. kzk kwz kzZ .k.', { k: '#2c4f80', w: '#ffffff', z: '#a9e2f6', Z: '#5fa8d8' }, dx, dy);
    else for (const [u, v] of [[-6, -2], [2, -6], [8, -2]]) slab(ctx, '#a9e2f6', dx + u, y - 2 + v, 4, 2);
  }
  if (s.talk === 'troll') at(ctx, 0, 0, PIXEL, () => tally(ctx, score.right, score.wrong, score.fresh));
}

/** One of his hands, over an ear that is not his. */
function cups(ctx: Ctx, x: number, y: number, way: 1 | -1): void {
  inked(ctx, 'cups', way, x, y, [16, 18, 16, 18], c => {
    const p = (color: string, ...pts: number[]) => poly(c, color, ...pts.map((v, i) => (i % 2 ? v : v * way)));
    p('#6a4676', -10, 14, -12, -8, -4, -16, 6, -14, 12, -4, 12, 8, 4, 16);
    p('#94658a', -9, 12, -11, -7, -4, -14, 4, -12, 6, 2, 0, 14);
    for (const j of [-8, -2, 4]) stroke(c, '#4a315f', 2, 2 * way, j, 12 * way, j + 1);
    p('#c795a6', -9, -6, -4, -12, 0, -11, -6, -3);
  });
}

function goatAt(ctx: Ctx, f: Frame, speaks: boolean): void {
  const key = f.line?.key ?? '';
  const duel = f.story.talk === 'troll';
  const bleats = f.cued?.name === 'bleat';
  const seated = duel && wicked(f.story) && !times(f.story, 'rosette');
  const what: Goat = (key === 'prize.stands' && !f.still && f.line!.age < 0.8) || (seated && !speaks && !bleats && !rings(f)) ? 'sits' : rings(f) ? 'prays' : key === 'take.goat' ? 'limp' : key === 'goat.ha' || (bleats && duel) ? 'laughs' : speaks || bleats ? 'bleats' : key.startsWith('tv.') || key.startsWith('cv.') ? 'stares' : 'chews';
  const back = key === 'goat.back' ? (f.still ? 1 : Math.min(1, f.line!.age * 2)) : 0;
  // He takes up more of the bank than he did of the bridge.
  person(ctx, (f.story.flags.crossed ? GRAZES : 516) + back * 18, 302, GOATS[what], { face: f.paco.x > 540 ? 1 : -1, clock: speaks ? f.clock : passing(f), talking: speaks || bleats || what === 'laughs' });
}

/** How often he has to have been in before somebody does something about it. */
const REGULAR = 4;
/** A ladder out of the water, and brass on it. */
function steps(ctx: Ctx): void {
  for (const x of [113, 122]) {
    slab(ctx, '#2a2036', x - 1, 152, 4, 23);
    slab(ctx, '#d8a24a', x, 153, 2, 21);
    slab(ctx, '#ffdc8a', x, 153, 1, 19);
  }
  for (const y of [157, 163, 169]) {
    slab(ctx, '#2a2036', 116, y, 6, 3);
    slab(ctx, '#f0be62', 116, y, 6, 1);
  }
  slab(ctx, '#d6f2f6', 110, 174, 18, 1);
  // Paid for by subscription.
  const [x, y] = [200, 146];
  for (const q of [6, 41]) slab(ctx, '#4a3238', x + q, y + 18, 3, 8);
  slab(ctx, '#2a2036', x - 1, y - 1, 52, 21);
  slab(ctx, '#a8742c', x, y, 50, 19);
  slab(ctx, '#e8b854', x, y, 50, 17);
  slab(ctx, '#ffe6a0', x, y, 50, 1);
  for (const dx of [1, 48]) for (const dy of [1, 15]) slab(ctx, '#7a4c1c', x + dx, y + dy, 1, 1);
  words(ctx, signed('steps1'), x + 25, y + 8, 9, '#5a3414');
  words(ctx, signed('steps2'), x + 25, y + 16, 9, '#5a3414');
}

/** What the goat makes of it, out of ten. It has sat on worse panels. */
function marks(ctx: Ctx, f: Frame): void {
  const { right, wrong, fresh } = scoreOf(f);
  if (!fresh || fresh.age < 0.45 || f.line?.key === 'tro.sorry3') return;
  const mark = fresh.mine ? Math.min(10, 6 + right) : Math.max(0, 3 - wrong);
  const up = Math.round(Math.min(1, (fresh.age - 0.45) * 5) * 13);
  const [x, y] = [226, 121 - up];
  // Between its teeth, on a stick.
  slab(ctx, '#4a3238', x + 6, y + 12, 2, up + 6);
  slab(ctx, '#2a2036', x - 1, y - 4, 17, 17);
  slab(ctx, '#fffaea', x, y - 3, 15, 15);
  slab(ctx, '#d8c8c4', x, y + 11, 15, 1);
  words(ctx, String(mark), x + 7.5, y + 9, 14, fresh.mine ? '#3f7a4b' : '#b23f3c');
}

/** The telephone, as heard from up here. */
function ringing(ctx: Ctx, t: number): void {
  if (Math.floor(t * 2.4) % 3 === 2) return;
  for (const [r, c] of [[5, '#ffffff'], [9, '#fff3b0'], [13, '#ffe08a']] as const) {
    for (const s of [-1, 1]) {
      const x = PHONE + 1 + s * r;
      stroke(ctx, '#3a2a3a', 1, x + 1, 99 - r * 0.42, x + s * 2 + 1, 102, x + 1, 105 + r * 0.42);
      stroke(ctx, c, 1, x, 99 - r * 0.42, x + s * 2, 102, x, 105 + r * 0.42);
    }
  }
  slab(ctx, '#ff6a5c', PHONE - 1, 98 + (Math.floor(t * 14) % 2), 5, 7);
  slab(ctx, '#fff6dc', PHONE, 100 + (Math.floor(t * 14) % 2), 2, 3);
}

/** Wind or no wind, it tells one what is not coming. */
function board(ctx: Ctx, wind: boolean, t: number): void {
  const rows = wind ? [['MALLAIG', signed('now'), '#8fe08a'], ['OBAN', signed('soon'), '#ffd35c'], ['SKYE', signed('soon'), '#ffd35c']] as const : [['MALLAIG', signed('late'), '#ff8a70'], ['OBAN', signed('late'), '#ff8a70'], [signed('wind'), signed('none'), '#c9d6dc']] as const;
  rows.forEach(([from, when, c], i) => {
    if (i === 0 && wind && t % 1 > 0.7) return;
    words(ctx, from, 317, 98 + i * 8, 9, '#f6efd8');
    words(ctx, when, 344, 98 + i * 8, 9, c);
  });
}

function sock(ctx: Ctx, wind: boolean, t: number): void {
  const [x, y] = [274, 104];
  slab(ctx, '#3a3048', x - 1, y - 1, 3, 38);
  slab(ctx, '#e9e2d0', x, y - 1, 1, 37);
  const colors = ['#f2653c', '#fff3dc'];
  for (let i = 0; i < 5; i++) {
    const [a, b] = wind ? [x + 2 + i * 4, y + Math.round(Math.sin(t * 9 - i) * 1.2)] : [x + 2 + (i > 2 ? 1 : 0), y + i * 3 + (i > 0 && Math.sin(t * 1.3) > 0.6 ? 0 : 0)];
    const [w, h] = wind ? [4, 7 - i * 0.8] : [5 - i * 0.4, 3];
    slab(ctx, '#3a2a3a', a - 1, b - 1, w + 2, h + 2);
    slab(ctx, colors[i % 2], a, b, w, h);
    slab(ctx, i % 2 ? '#ffffff' : '#ff9a68', a, b, wind ? w : 1, wind ? 1 : h);
  }
}

/** Seconds from one landing to the next. */
const EVERY = 11;
const MARKS = ['9', '6', '2'];
/** When they first saw who was coming with a table down his trousers. */
let seen: number | null = null;
/** A ten from each of them, and then they think again. */
function ten(f: Frame, i: number): string | null {
  const near = f.story.items.includes('table') && Math.abs(f.paco.x - 650) < 210;
  if (Math.abs(f.paco.x - 650) > 330 || !f.story.items.includes('table')) seen = null;
  else if (near) seen ??= f.clock;
  const age = seen === null ? -1 : f.still ? 1 : f.clock - seen;
  return age > 0.25 + i * 0.22 && age < 2.1 + i * 0.3 ? '10' : null;
}
function flock(ctx: Ctx, f: Frame, wind: boolean, t: number, speaks: boolean): void {
  const key = f.line?.key;
  // When he reads it out she is just coming in.
  const k = !wind ? 0 : f.still ? 5 : key === 'look.flockWind' ? Math.min(6, f.line!.age * 1.1 + 0.8) : t % EVERY;
  const down = wind && k > 2.4;
  if (wind) {
    const [tx, ty] = [f.story.flags.crossed ? 806 : 748, 274];
    if (!down) {
      const u = k / 2.4;
      const [x, y] = [tx + 330 * (1 - u), ty - 14 - 150 * (1 - u) ** 1.4 + Math.sin(k * 9) * 4];
      under(ctx, x, ty, 8 + u * 12);
      drawSheep(ctx, x, y, -0.35 + Math.sin(k * 5) * 0.25);
      for (let i = 0; i < 3; i++) slab(ctx, '#ffffff', x + 34 + i * 7, y - 34 + i * 12, 16, 2);
    } else {
      const off = Math.max(0, k - 7.2);
      const x = tx + off * 52;
      const land = k - 2.4;
      within(ctx, 0, 0, 838, 360, () => person(ctx, x, ty + (land < 0.12 ? 3 : 0), land < 0.5 ? FLEECE.spread : FLEECE.stands, { face: off ? 1 : -1, clock: f.still ? 0 : f.clock, stride: off ? off * 9 : undefined }));
      if (land < 0.7) {
        const r = land * 40;
        for (const s of [-1, 1]) {
          oval(ctx, '#d9c79a', tx + s * (18 + r), ty - 4, 11 - land * 12, 7 - land * 8);
          oval(ctx, '#f8ecc8', tx + s * (16 + r), ty - 6, 8 - land * 9, 5 - land * 6);
        }
      }
    }
  }
  ROWS[Number(!!f.story.flags.crossed)].forEach((x, i) => {
    const best = ten(f, i);
    const marks = best ?? (down && k > 3 + i * 0.35 && k < 7.4 ? MARKS[i] : null);
    judge(ctx, x, 293 + (i % 2) * 2, marks, wind || best ? 1 : i === 1 ? -1 : 1, (f.still ? 0 : t) + i * 1.7, speaks && i === 0);
  });
}

/** What goes up from it, which is the share nobody has to pay for. */
function smoke(ctx: Ctx, t: number, wind: boolean): void {
  for (let i = 0; i < 5; i++) {
    const k = (t * 0.16 + i / 5) % 1;
    const r = (2 + k * 5) * (k > 0.7 ? (1 - k) / 0.3 : 1);
    if (r < 0.8) continue;
    const [x, y] = [450 + k * (wind ? 46 : 12) + Math.sin(k * 7 + i) * 2, 56 - k * (wind ? 12 : 34)];
    oval(ctx, '#cfc6d8', x + 1, y + 1, r);
    oval(ctx, '#fffaf0', x - 0.4, y - 0.4, r * 0.8);
  }
}

function parasol(ctx: Ctx, x: number, y: number): void {
  stroke(ctx, '#3a2632', 7, x, y, x - 34, y - 196);
  stroke(ctx, '#e9e2d0', 3, x, y, x - 34, y - 196);
  const [cx, cy] = [x - 34, y - 196];
  const rim = (k: number): [number, number] => [cx + k * 84, cy + 30 + k * 12 + Math.abs(k) ** 2 * 10];
  poly(ctx, '#3a2632', cx - 90, cy + 32, cx - 62, cy + 4, cx - 24, cy - 10, cx + 18, cy - 6, cx + 60, cy + 16, cx + 90, cy + 58, cx, cy + 36);
  for (let i = 0; i < 6; i++) {
    const [a, b] = [-1 + i / 3, -1 + (i + 1) / 3];
    const crown = (k: number): [number, number] => [cx + k * 56, cy - 4 + k * 10 + Math.abs(k) ** 2 * 12];
    poly(ctx, [['#f2653c', '#fff3dc'], ['#b8433a', '#cdbcb8']][i > 3 ? 1 : 0][i % 2], cx - 2, cy - 7, ...crown(a), ...rim(a), ...rim(b), ...crown(b));
  }
  slab(ctx, '#e9c25c', cx - 6, cy - 14, 6, 8);
}

/** His best verse, cut into the course over the arch a letter at a time, and following the hump of it. */
function carving(ctx: Ctx, verse: NonNullable<ReturnType<typeof carved>>): void {
  const word = signed(`c_${verse}`);
  const half = Math.ceil(wideOf(word) / 2) + 3;
  for (let x = MIDDLE - half; x <= MIDDLE + half; x++) {
    const [y, rim] = [edge(x) + 5, Math.abs(x - MIDDLE) === half];
    slab(ctx, rim ? DYKE[4] : '#efe0bd', x, y, 1, 9);
    slab(ctx, rim ? DYKE[4] : '#fff6dc', x, y, 1, 1);
    slab(ctx, DYKE[4], x, y + 9, 1, 1);
  }
  let x = MIDDLE - wideOf(word) / 2;
  for (const ch of word) {
    const wide = wideOf(ch);
    const y = edge(Math.round(x + wide / 2)) + 13;
    letters(ctx, ch, x + wide / 2, y, '#4a3550');
    x += wide + 1;
  }
}

/** What he has under his sign goes up while he says so, and not while he is still deciding which way round a scarf goes. */
export const warm = (f: Pick<Frame, 'story' | 'line' | 'still'>): boolean =>
  !!f.story.flags.scarf && f.line?.key !== 'scarf.on' && f.line?.key !== 'scarf.cow' && (f.line?.key !== 'scarf.keep' || f.still || f.line.age > 1.4);

/** Whoever is there, and whatever moves. */
export function drawHill(ctx: Ctx, f: Frame, weather: Weather, _t: number, says: (who: Speaker) => boolean): void {
  const t = passing(f);
  const wind = weather === 'wind';
  const key = f.line?.key ?? '';
  at(ctx, 0, 0, PIXEL, () => {
    if (weather !== 'fog') picture(ctx, FERRY, { r: '#d9534a', k: '#2f3a52', K: '#4a5874', w: '#fffaf0', b: '#5f8098', y: '#e9c25c', s: '#c9c2d2' }, 277 + Math.sin(t * 0.05) * 5, 87 + (Math.sin(t * 0.9) > 0.4 ? 1 : 0));
    running(ctx, t);
    if (rings(f)) ringing(ctx, f.still ? 0 : f.clock);
    smoke(ctx, t, wind);
    sock(ctx, wind, t);
    board(ctx, wind, t);
    const best = carved(f.story);
    if (best) carving(ctx, best);
  });
  snailOn(ctx, f.story, 'lane', f.clock);
  // One of them never made the strip.
  const [sx, sy] = leant(492, 95);
  person(ctx, sx * PIXEL, sy * PIXEL, FLEECE.lies, { face: -1, clock: t, sitting: true });
  if (t % 3 < 2) at(ctx, 0, 0, PIXEL, () => words(ctx, 'z', sx - 16 - (t % 3) * 2, sy - 12 - (t % 3) * 5, 9, '#fffaf0'));
  flock(ctx, f, wind, t, says('sheep'));
  person(ctx, 1262, 302, FLEECE.looksUp, { face: 1, clock: t + 2 });
  // A parasol is a parasol, whatever comes out of the sky.
  if (weather === 'rain') parasol(ctx, 1404, 300);
  drawCowHome(ctx, 1352, 302, says('cow') || key === 'look.cowHome', says('cow') ? f.clock : t, f.story.items.includes('table') && Math.abs(f.paco.x - 1352) < 300);
  const mid = SIGN.x * PIXEL + 2;
  // And what it says under that, since he had the towel.
  if (warm(f)) {
    const [r, up] = [boardFor(23, 2, 'warm1', 'warm2'), signed('warm2') ? 14 : 0];
    slab(ctx, '#3a2632', mid - 2 - r, 274 - up, r * 2 + 4, 20 + up);
    slab(ctx, '#d9443f', mid - r, 276 - up, r * 2, 16 + up);
    slab(ctx, '#f47a62', mid - r, 276 - up, r * 2, 2);
    words(ctx, signed('warm1'), mid, 290 - up, 9, '#fff6e0');
    words(ctx, signed('warm2'), mid, 290, 9, '#fff6e0');
  }
  // Over all of it whose it is, in chalk, in wee letters, since somebody asked him.
  if (f.story.asked.includes('troll.named')) {
    const r = boardFor(28, 4, 'ramon');
    slab(ctx, '#3a2632', mid - 2 - r, 184, r * 2 + 4, 22);
    slab(ctx, '#46655c', mid - r, 186, r * 2, 18);
    slab(ctx, '#7f9d8c', mid - r, 186, r * 2, 2);
    words(ctx, signed('ramon'), mid, 200, 9, '#fffaf0');
  }
  // Behind it, for as long as he has his hands over its ears.
  const deaf = f.line?.key === 'tro.sorry3';
  // And once he is off his bridge and turned that way, when what he holds out would lie over its horns.
  const behind = deaf || (!!f.story.flags.crossed && f.paco.x > POSTS.bank + 20);
  if (behind) trollAt(ctx, f, says('troll'));
  const cupped = deaf && (f.still || f.line!.age > 0.6);
  if (cupped) cups(ctx, 486, 216, 1);
  goatAt(ctx, f, says('goat'));
  if (cupped) cups(ctx, 516, 232, -1);
  if ((f.story.count.burn ?? 0) >= REGULAR) at(ctx, 0, 0, PIXEL, () => steps(ctx));
  if (!behind) trollAt(ctx, f, says('troll'));
  at(ctx, 0, 0, PIXEL, () => marks(ctx, f));
  if (inBurn(f)) bather(ctx, f);
  if (f.splash !== null && f.splash < 1.6 && f.cued?.name !== 'climb') at(ctx, 0, 0, PIXEL, () => dunked(ctx, f.still ? 0.7 : f.splash!));
  if (key === 'burn.2') at(ctx, 0, 0, PIXEL, () => fish(ctx, f.still ? 0.6 : f.line!.age));
  // Where he was put out of it, there is some of it with him.
  if (f.splash !== null && f.splash > SPLASHED && f.splash < 26 && !inBurn(f)) {
    const r = Math.min(1, (f.splash - SPLASHED) * 0.8) * (f.splash > 20 ? (26 - f.splash) / 6 : 1);
    oval(ctx, '#8a7a72', STONES[0], STONES[1] + 1, 30 * r, 6 * r);
    oval(ctx, '#7fc0cc', STONES[0] - 4, STONES[1], 22 * r, 4 * r);
  }
}
