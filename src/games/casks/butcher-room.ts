/** The butcher's with nobody in it: old tile and marble, five hams of wood, and one steak with a light of its own. */
import { hash01 } from '../engine';
import { dot, glow, oval, poly, SHADE, slab, stroke, tone, under, within, words, type Ctx } from './brush';
import { BRASS, board, corners, light, near, once, type Tint } from './inside';
import { letters } from './letters';
import { inked, PIXEL, weave } from './pixels';
import { H, W, WIDTH } from './places';
import { NEAR } from './scene';
import { signed, type Sign } from './signs';
import type { Weather } from './story';
import { fill, mix, picture } from './tones';

const WIDE = WIDTH.butcher;
export const GROUND = 286;
/** The rail they hang from, the five wooden ones, and the hook to spare. */
export const RAIL = 84;
export const HAMS = [340, 392, 496, 548, 588] as const;
export const SPARE = 444;
/** The window, the door, the light over the steak, and what it is for. */
export const PANE = { x: 108, y: 84, w: 112, h: 92 };
const DOOR = { x: 14, y: 122, w: 72, h: 164 };
export const STEAK = [829, 128] as const;
const LAMP = [829, 58] as const;
export const COUNTER = { x: 590, y: 214, w: 172 } as const;
const SCALES = 638;
export const BLOCK = [813, 240] as const;

/** Cool where nobody has been for nine years, and warm in the one place. */
const COLD: readonly Tint[] = [[0.27, 0.3, 0.46], [0.37, 0.42, 0.58], [0.49, 0.55, 0.7], [0.62, 0.7, 0.8], [0.9, 0.87, 0.78], [1.04, 0.97, 0.8], [1.2, 1.08, 0.82]];
const SUNNY: readonly Tint[] = [[0.62, 0.54, 0.62], [0.74, 0.65, 0.68], [0.86, 0.78, 0.76], [0.97, 0.9, 0.84], [1.08, 1.02, 0.9], [1.2, 1.14, 0.96], [1.32, 1.26, 1.04]];

const TILE = '#cfdcd6';
const GREEN = '#4c8474';

/** Tiles that somebody set by eye, and washed every day until there was nothing to wash off them. */
function walls(ctx: Ctx): void {
  slab(ctx, TILE, 0, 30, WIDE, 170);
  for (let r = 0; r < 9; r++) {
    for (let c = -1; c < WIDE / 24; c++) {
      const [x, y] = [c * 24 + (r % 2) * 12, 40 + r * 18];
      const k = hash01(c + 3, r + 57);
      if (k > 0.86) slab(ctx, tone(TILE, -0.06), x, y, 24, 18);
      else if (k < 0.1) slab(ctx, tone(TILE, 0.16), x, y, 24, 18);
      slab(ctx, tone(TILE, -0.15), x, y, 2, 18);
      if (k > 0.5) slab(ctx, tone(TILE, 0.3), x + 4, y + 4, 6, 2);
    }
    slab(ctx, tone(TILE, -0.15), 0, 40 + r * 18, WIDE, 2);
  }
  // A row of the good ones, from when there was money, over a row of the ones that do not show anything.
  slab(ctx, '#f3ead2', 0, 186, WIDE, 18);
  slab(ctx, '#2f5a54', 0, 184, WIDE, 2);
  for (let x = 0; x < WIDE; x += 18) {
    picture(ctx, `
      b.......b
      ...ggg...
      ..grrrg..
      .grrYrrg.
      ..grrrg..
      ...ggg...
      b.......b`, { b: '#3f6a9c', g: '#4c8474', r: '#c05a46', Y: '#f0c86a' }, x, 188);
  }
  slab(ctx, GREEN, 0, 204, WIDE, 70);
  for (let r = 0; r < 4; r++) {
    for (let c = -1; c < WIDE / 30; c++) {
      const [x, y] = [c * 30 + (r % 2) * 14, 206 + r * 18];
      const k = hash01(c + 11, r + 71);
      if (k > 0.8) slab(ctx, tone(GREEN, -0.12), x, y, 30, 18);
      else if (k < 0.14) slab(ctx, tone(GREEN, 0.1), x, y, 30, 18);
      slab(ctx, tone(GREEN, -0.3), x, y, 2, 18);
      slab(ctx, tone(GREEN, 0.2), x + 4, y + 2, 12, 2);
    }
    slab(ctx, tone(GREEN, -0.3), 0, 206 + r * 18, WIDE, 2);
  }
  slab(ctx, '#2f5a54', 0, 204, WIDE, 2);
  // Marble along the foot of it.
  slab(ctx, '#d9dcd8', 0, 270, WIDE, 16);
  slab(ctx, '#f6f7f2', 0, 270, WIDE, 2);
  slab(ctx, '#7c8a90', 0, 284, WIDE, 2);
  for (let i = 0; i < 26; i++) stroke(ctx, '#aeb8ba', 1, i * 36 + hash01(i, 5) * 20, 274, i * 36 + 14 + hash01(i, 6) * 20, 282);
  for (let x = 70; x < WIDE; x += 90) slab(ctx, '#9aa6aa', x, 272, 2, 12);
}

/** The cow, on tiles, with where everything comes from marked on her, and what she makes of it. */
function cow(ctx: Ctx): void {
  const [x, y] = [668, 96];
  slab(ctx, '#2f5a54', x - 4, y - 4, 92, 74);
  slab(ctx, '#f7f3e4', x, y, 84, 66);
  slab(ctx, '#3f6a9c', x + 4, y + 4, 76, 2);
  slab(ctx, '#3f6a9c', x + 4, y + 60, 76, 2);
  slab(ctx, '#3f6a9c', x + 4, y + 4, 2, 58);
  slab(ctx, '#3f6a9c', x + 78, y + 4, 2, 58);
  picture(ctx, `
    ..k.k..........................
    .kkkkk.........................
    kbBbbbkkkkkkkkkkkkkkkkkkkkk....
    kbkbbbbbkbbbbkbbbbkbbbbbkbbk...
    kbbbbbbbbkbbbbkbbbkbbbbkbbbbk..
    .kbbbbbbbkbbbbkbbbbkbbbkbbbbkk.
    .kkkkbbbbbkkkkkkkkkkkkkbbbbbk.k
    ....kbbbbbkbbbbbkbbbbbkbbbbbk.k
    ....kbbbbbkbbbbbkbbbbbkbbbbbk.k
    .....kbbbkbbbbbbkbbbbbbkbbbk.kk
    .....kbbbkkkkkkkkkkkkkkkbbbk.kk
    .....kbbk..........kbk.kbbk....
    .....kbbk..............kbbk....
    .....kbbk..............kbbk....
    .....kbbk..............kbbk....
    .....kkkk..............kkkk....`, { k: '#2c4f80', b: '#a9c4dc', B: '#f7f3e4' }, x + 11, y + 18);
  for (const d of [22, 44]) slab(ctx, 'rgba(60,90,110,0.3)', x, y + d, 84, 1);
  for (const d of [28, 56]) slab(ctx, 'rgba(60,90,110,0.3)', x + d, y, 1, 66);
}

/** Nine years out of date, with the one day on it that anybody was ever asked to keep free, and beside it what the flies had before there was nothing for them to come for. */
function calendar(ctx: Ctx): void {
  const [x, y] = [769, 104];
  slab(ctx, 'rgba(40,40,70,0.3)', x + 4, y + 4, 30, 42);
  slab(ctx, '#33293c', x - 2, y - 2, 32, 42);
  slab(ctx, '#f7f3e4', x, y, 28, 38);
  slab(ctx, '#b0483f', x, y, 28, 10);
  slab(ctx, '#d0685a', x, y, 28, 2);
  slab(ctx, '#33293c', x + 13, y - 6, 2, 6);
  for (let i = 0; i < 24; i++) if (i < 20) slab(ctx, '#9aa4b0', x + 4 + (i % 5) * 4, y + 14 + Math.floor(i / 5) * 6, 2, 2);
  // The twenty-fourth, ringed twice.
  slab(ctx, '#c23a33', x + 14, y + 29, 10, 8);
  slab(ctx, '#f7f3e4', x + 16, y + 31, 6, 4);
  slab(ctx, '#33293c', x + 18, y + 32, 2, 2);
  poly(ctx, '#d9cfb8', x, y + 32, x + 8, y + 38, x, y + 38);
  // The fly strip, which goes round as it comes down.
  const fx = 890;
  slab(ctx, '#33293c', fx, 36, 2, 12);
  slab(ctx, '#a8443f', fx - 3, 46, 8, 6);
  for (let i = 0; i < 9; i++) {
    const w = [8, 6, 2, 6][i % 4];
    slab(ctx, '#6a4434', fx + 1 - w / 2 - 1, 52 + i * 8, w + 2, 8);
    slab(ctx, i % 4 > 1 ? '#b98a3c' : '#e9bc60', fx + 1 - w / 2, 52 + i * 8, w, 8);
  }
  for (const [dx, dy] of [[-2, 58], [2, 84], [-2, 110]]) {
    slab(ctx, '#2a2036', fx + dx, dy, 4, 2);
    slab(ctx, '#aeb8c4', fx + dx, dy - 2, 2, 2);
  }
}

function floor(ctx: Ctx): void {
  const rows = [4, 5, 7, 9, 12];
  let top = GROUND / PIXEL;
  rows.forEach((high, r) => {
    fill(ctx, 0, top, WIDE / PIXEL, high, (px, py) => {
      if (py === top + high - 1) return '#5d6a74';
      const s = 1 + (py - 143) * 0.0045;
      const u = (px - 225) / s / 17 + 60;
      const i = Math.floor(u);
      if ((u - i) * 17 * s < 1) return '#5d6a74';
      const dark = (i + r) % 2;
      const k = hash01(i, r + 91);
      return dark ? (k > 0.7 ? '#76909a' : '#6a838e') : k > 0.75 ? '#e4e6de' : '#d6dad3';
    });
    for (let i = 0; i < 40; i++) if (hash01(i, r + 33) > 0.55) slab(ctx, 'rgba(255,255,255,0.35)', i * 24 + hash01(i, r) * 16, (top + 1) * 2, 8 + r * 2, 2);
    top += high;
  });
  slab(ctx, 'rgba(46,30,70,0.34)', 0, GROUND, WIDE, 4);
  // Beside each of them, where somebody has stood and polished.
  for (const x of HAMS) {
    oval(ctx, 'rgba(255,248,226,0.34)', x + 4, 306, 22, 6);
    oval(ctx, 'rgba(110,126,136,0.4)', x + 4, 306, 15, 3);
  }
}

function ceiling(ctx: Ctx): void {
  slab(ctx, '#3d4a58', 0, 0, WIDE, 30);
  for (let x = -20; x < WIDE; x += 60) {
    slab(ctx, '#6a5a58', x, 0, 18, 26);
    slab(ctx, '#8a7468', x, 0, 4, 26);
    slab(ctx, '#4a3e48', x + 14, 0, 4, 26);
  }
  slab(ctx, '#ece6d6', 0, 26, WIDE, 12);
  slab(ctx, '#fffaf0', 0, 26, WIDE, 2);
  slab(ctx, '#a8a8a0', 0, 34, WIDE, 4);
  for (let x = 0; x < WIDE; x += 12) slab(ctx, '#c4c2b6', x, 30, 6, 4);
}

function door(ctx: Ctx): void {
  const { x, y, w, h } = DOOR;
  slab(ctx, '#2a1a28', x - 4, y - 4, w + 8, h + 4);
  slab(ctx, '#8a4a44', x - 2, y - 2, w + 4, h + 2);
  slab(ctx, '#b87062', x - 2, y - 2, w + 4, 2);
  slab(ctx, '#2a1a28', x + 4, y + 4, w - 8, h - 4);
  leaf(ctx, x + 6, y + 6, w - 12);
  slab(ctx, '#7c8a90', x, 282, w, 4);
}
/** The door itself, whatever is left of its width to see. */
function leaf(ctx: Ctx, x: number, y: number, w: number): void {
  const red = '#a8443f';
  const k = w / (DOOR.w - 12);
  slab(ctx, red, x, y, w, 154);
  slab(ctx, tone(red, 0.24), x, y, 2, 154);
  slab(ctx, tone(red, -0.36), x + w - 2, y, 2, 154);
  slab(ctx, tone(red, -0.4), x + 8 * k, y + 8, w - 16 * k, 72);
  slab(ctx, '#e6d3a8', x + 10 * k, y + 10, w - 20 * k, 66);
  slab(ctx, '#f7e8c4', x + 10 * k, y + 10, w - 20 * k, 4);
  for (let i = 1; i < 6; i++) slab(ctx, '#c9b088', x + 10 * k, y + 10 + i * 11, w - 20 * k, 1);
  if (k > 0.6) {
    // The cord of the blind, with a ring worn thin.
    slab(ctx, '#8a6a4a', x + w / 2, y + 76, 2, 10);
    oval(ctx, '#f0c04c', x + w / 2 + 1, y + 88, 3);
  }
  for (const [py, ph] of [[96, 46]]) {
    slab(ctx, tone(red, -0.3), x + 8 * k, y + py, w - 16 * k, ph);
    slab(ctx, tone(red, 0.12), x + 10 * k, y + py + 4, w - 20 * k, ph - 4);
    slab(ctx, tone(red, -0.12), x + 14 * k, y + py + 8, w - 28 * k, ph - 14);
  }
  slab(ctx, BRASS.d, x + w - 8 * k, y + 84, 4 * k, 14);
  slab(ctx, BRASS.g, x + w - 8 * k, y + 84, 2, 12);
}

/** All of the window but the glass, and the marble under it with a dish that has kept its place. */
function windowed(ctx: Ctx): void {
  const { x, y, w, h } = PANE;
  slab(ctx, '#2a1a28', x - 10, y - 10, w + 20, h + 16);
  slab(ctx, '#8a4a44', x - 8, y - 8, w + 16, h + 12);
  slab(ctx, '#b87062', x - 8, y - 8, w + 16, 2);
  slab(ctx, '#6f3238', x - 4, y - 4, w + 8, h + 8);
  slab(ctx, '#8ab0bc', x, y, w, h);
  slab(ctx, '#7c8a90', x - 14, y + h + 4, w + 28, 10);
  slab(ctx, '#f2f3ee', x - 14, y + h + 2, w + 28, 8);
  slab(ctx, '#ffffff', x - 14, y + h + 2, w + 28, 2);
}

/** What they hang from, screwed to the wall by somebody who was expecting more. */
function rail(ctx: Ctx): void {
  for (const x of [326, 416, 520, 614, 700, 780, 866]) {
    slab(ctx, '#33293c', x - 2, 62, 8, 20);
    slab(ctx, '#7d8494', x, 62, 2, 18);
    slab(ctx, '#33293c', x - 6, 58, 16, 6);
    slab(ctx, '#9aa4b0', x - 6, 58, 16, 2);
  }
  slab(ctx, 'rgba(40,40,70,0.3)', 320, RAIL + 8, 556, 4);
  slab(ctx, '#33293c', 316, RAIL - 8, 560, 10);
  slab(ctx, '#7d8494', 318, RAIL - 6, 556, 6);
  slab(ctx, '#d5dfe4', 318, RAIL - 6, 556, 2);
  for (const x of [314, 872]) {
    slab(ctx, '#5a3a24', x - 2, RAIL - 12, 10, 18);
    slab(ctx, BRASS.g, x, RAIL - 10, 6, 14);
    slab(ctx, BRASS.h, x, RAIL - 10, 2, 12);
  }
}

function counter(ctx: Ctx): void {
  const { x, y, w } = COUNTER;
  under(ctx, x + w / 2, 292, 90);
  slab(ctx, '#2a1a28', x, y + 10, w, 76);
  slab(ctx, '#f0ebdc', x + 2, y + 10, w - 4, 72);
  for (let i = 0; i < 7; i++) {
    const px = x + 6 + i * 23.4;
    slab(ctx, '#b0483f', px, y + 20, 20, 48);
    slab(ctx, '#d0685a', px, y + 20, 20, 2);
    slab(ctx, '#d0685a', px, y + 20, 2, 46);
    slab(ctx, '#7e2f35', px, y + 66, 20, 2);
    picture(ctx, `
      ...w...
      ..www..
      .ww.ww.
      ww...ww
      .ww.ww.
      ..www..
      ...w...`, { w: '#f0dcc0' }, px + 3, y + 37);
  }
  slab(ctx, '#6a5a58', x + 2, y + 76, w - 4, 8);
  slab(ctx, 'rgba(46,18,50,0.34)', x + 2, y + 10, w - 4, 6);
  // Marble, with a dip in it where the elbows went.
  slab(ctx, '#2a1a28', x - 6, y - 2, w + 12, 16);
  slab(ctx, '#b9c3c6', x - 4, y, w + 8, 12);
  slab(ctx, '#f6f7f2', x - 4, y, w + 8, 6);
  slab(ctx, '#ffffff', x - 4, y, w + 8, 2);
  for (const [a, b, c, d] of [[8, 3, 26, 5], [26, 5, 40, 3], [70, 4, 92, 2], [118, 3, 132, 5], [132, 5, 160, 3]]) stroke(ctx, '#c4ccce', 1, x + a, y + b, x + c, y + d);
}

/** Scales, which have had nothing to say for nine years and have said it to the gram. The needle is not in it. */
function scales(ctx: Ctx): void {
  const [x, y] = [SCALES, 214];
  slab(ctx, '#2a1a28', x - 26, y - 18, 52, 18, 4);
  slab(ctx, '#dfe8e6', x - 24, y - 16, 48, 14, 4);
  slab(ctx, '#ffffff', x - 22, y - 16, 40, 2);
  slab(ctx, '#a4b4bc', x - 24, y - 6, 48, 4);
  oval(ctx, '#2a1a28', x, y - 32, 20);
  oval(ctx, '#c23a33', x, y - 32, 18);
  oval(ctx, '#fffaf0', x, y - 32, 15);
  for (let i = 0; i < 12; i++) dot(ctx, i ? '#7c8a90' : '#c23a33', x - 1 + Math.sin(i * 0.524) * 12, y - 33 - Math.cos(i * 0.524) * 12);
  // The pan, on its stalk.
  slab(ctx, '#7d8494', x - 2, y - 54, 4, 6);
  poly(ctx, '#2a1a28', x - 26, y - 62, x + 26, y - 62, x + 18, y - 52, x - 18, y - 52);
  poly(ctx, BRASS.G, x - 23, y - 60, x + 23, y - 60, x + 16, y - 54, x - 16, y - 54);
  slab(ctx, BRASS.h, x - 22, y - 60, 30, 2);
}

/** Where the island voted. It has a lock, which nobody has asked about. */
function urn(ctx: Ctx): void {
  const [x, y] = [706, 180];
  slab(ctx, '#2a1a28', x - 2, y - 2, 48, 36);
  slab(ctx, '#a8703f', x, y, 44, 32);
  slab(ctx, '#d59a5c', x, y, 44, 6);
  slab(ctx, '#f0bc7c', x, y, 44, 2);
  slab(ctx, '#2a1a18', x + 12, y + 2, 20, 2);
  slab(ctx, '#7c4c2c', x + 38, y + 6, 6, 26);
  for (const dx of [2, 38]) for (const dy of [9, 27]) dot(ctx, BRASS.g, x + dx, y + dy);
  slab(ctx, '#fff6dc', x + 10, y + 12, 22, 14);
  picture(ctx, `
    ..k......
    .k.k.kkk.
    ..k..k.k.
    .k.k.kkk.`, { k: '#5a4450' }, x + 13, y + 15);
  slab(ctx, BRASS.g, x + 18, y + 27, 8, 5);
  dot(ctx, BRASS.d, x + 21, y + 28);
}

function block(ctx: Ctx): void {
  under(ctx, 813, 292, 34);
  for (const x of [786, 832]) {
    slab(ctx, '#2a1a28', x - 2, 266, 14, 28);
    slab(ctx, '#7c4c34', x, 266, 10, 26);
    slab(ctx, '#a8704a', x, 266, 2, 26);
  }
  slab(ctx, '#2a1a28', 778, 238, 70, 36);
  slab(ctx, '#a8704a', 780, 240, 66, 32);
  slab(ctx, '#7c4c34', 834, 240, 12, 32);
  for (let i = 0; i < 5; i++) slab(ctx, i % 2 ? '#8f5a3c' : '#c08a5c', 784 + i * 10, 250, 2, 20);
  // The top of it, hollowed out by a hundred years of chops and nine of patience.
  slab(ctx, '#2a1a28', 776, 232, 74, 10);
  slab(ctx, '#e6b883', 778, 234, 70, 6);
  slab(ctx, '#ffdca8', 778, 234, 26, 2);
  slab(ctx, '#c4905e', 798, 236, 30, 2);
}

/** In the light there is of a day like that, or with the sun let in, or with the shutter up on a day that has none. */
function room(ctx: Ctx, sun: boolean | 'dull'): void {
  walls(ctx);
  ceiling(ctx);
  floor(ctx);
  door(ctx);
  cow(ctx);
  windowed(ctx);
  board(ctx, '#7c4c34', 226, 80, 92, 78, 5);
  slab(ctx, '#2a1a28', 226, 156, 92, 2);
  slab(ctx, '#2f4a44', 231, 86, 82, 66);
  slab(ctx, '#3f6052', 231, 86, 82, 2);
  slab(ctx, '#a8704a', 230, 158, 84, 5);
  slab(ctx, '#fffaf0', 292, 156, 10, 2);
  calendar(ctx);
  rail(ctx);
  // What hangs in front of a wall is on it as well.
  for (const x of HAMS) {
    poly(ctx, SHADE, x + 8, 100, x + 14, 100, x + 34, 146, x + 32, 168, x + 20, 182, x - 2, 180, x - 12, 164, x - 8, 140);
  }
  counter(ctx);
  scales(ctx);
  urn(ctx);
  block(ctx);
  if (sun === 'dull') {
    // Grey as far as the door mat, and the lamps for the rest.
    light(ctx, SUNNY, (x, y) => {
      const pane = y > 143 ? 0.8 - Math.hypot((x - 96) / 2.2, y - 150) / 34 : 0;
      const lamp = 1.7 - Math.hypot(x - LAMP[0] / 2, (y - 66) * 0.8) / 40;
      return 3.05 + Math.max(0, pane, lamp) - Math.max(0, Math.hypot(x - 210, (y - 100) * 1.3) - 130) / 60 - corners(x, y, WIDE / PIXEL) * 0.9;
    });
  } else if (sun) {
    // It comes in by the window and goes as far as it can.
    light(ctx, SUNNY, (x, y) => {
      const k = near((y - 42) / 138);
      const [l, r] = [54 + k * 60, 110 + k * 250];
      const beam = y > 42 && x > l && x < r ? 1.7 : 0;
      return 3.95 + beam - Math.max(0, Math.hypot(x - 190, (y - 100) * 1.3) - 150) / 60 - corners(x, y, WIDE / PIXEL) * 0.8;
    });
  } else {
    light(ctx, COLD, (x, y) => {
      const lamp = 5.9 - Math.hypot(x - LAMP[0] / 2, (y - 66) * 0.72) / 17;
      const spill = y > 143 ? 3.9 - Math.hypot((x - 104) / 2.6, y - 160) / 11 : 3.4 - Math.hypot(x - 82, y - 66) / 34;
      return Math.max(2.5 - Math.max(0, Math.hypot(x - 210, (y - 80) * 1.2) - 110) / 70 - corners(x, y, WIDE / PIXEL) * 0.6, spill, lamp);
    });
  }
}
export const butcherRoom = (ctx: Ctx): void => room(ctx, false);

/** The same with the sun in it, of which `up` is let go up, as a curtain does. */
export function sunlit(ctx: Ctx, up: number, weather: Weather = 'sun'): void {
  const dull = weather === 'rain' || weather === 'fog';
  const all = () => once(ctx, dull ? 'butcher dull' : 'butcher sun', 0, 0, WIDE, H, c => room(c, dull ? 'dull' : true));
  if (up >= 1) return all();
  const top = Math.round((H * (1 - up)) / PIXEL) * PIXEL;
  within(ctx, 0, top, WIDE, H - top, all);
  slab(ctx, '#fff6c8', 0, top - 2, WIDE, 4);
  slab(ctx, 'rgba(255,240,170,0.5)', 0, top + 2, WIDE, 6);
}

/** The counter and what is on it once more, for whoever stands behind it. */
export function shopFront(ctx: Ctx): void {
  const [x, y, w, h] = [582, 152, 190, 148];
  once(ctx, 'butcher counter', x, y, w, h, c => {
    counter(c);
    scales(c);
    urn(c);
    light(c, SUNNY, () => 3.95);
  });
  needle(ctx, 0);
}

/** The end of the beam, and two hooks for whoever is watching. */
export function butcherNear(ctx: Ctx): void {
  const wide = W + (WIDE - W) * NEAR;
  slab(ctx, '#1c1626', 0, 0, wide, 16);
  slab(ctx, '#3a3044', 0, 14, wide, 2);
  for (const x of [96, 176, 556, 884]) {
    picture(ctx, `
      .kk...
      .kk...
      .kl...
      .kk...
      .kkk..
      ..kkk.
      ...kkk
      ....kk
      kk..kk
      kkkkkk
      .kkkk.`, { k: '#1c1626', l: '#4a4058' }, x, 14);
  }
}

// ---------------------------------------------------------------- the hams

/** How wide one is on either side of its hook, from the top down. */
const HAM_SIDE: readonly (readonly [number, number])[] = [[2, 2], [2, 2], [3, 2], [3, 3], [3, 3], [4, 3], [4, 4], [5, 4], [5, 5], [6, 5], [7, 6], [8, 7], [8, 8], [9, 8], [9, 9], [10, 9], [10, 10], [10, 10], [11, 10], [11, 11], [11, 11], [11, 11], [11, 11], [11, 11], [11, 10], [11, 10], [10, 10], [10, 9], [9, 8], [8, 7], [6, 5], [4, 3]];
/** What each of them has where the fat should be. It was done from memory. */
const FATS = [`
  ...wwww...
  ..ww..ww..
  .ww....ww.
  .w..ww..w.
  .w.ww...w.
  .ww....ww.
  ..wwwwww..`, `
  w..w..w..w
  .w..w..w..
  ..w..w..w.
  w..w..w..w
  .w..w..w..
  ..w..w..w.
  w..w..w..w`, `
  ..ww..ww..
  ..ww..ww..
  ..........
  .w......w.
  .ww....ww.
  ..wwwwww..
  ...wwww...`, `
  ....ww....
  ....ww....
  wwwwwwwwww
  .wwwwwwww.
  ..wwwwww..
  .www..www.
  ww......ww`, `
  .ww...ww..
  .ww...ww..
  ....ww....
  ....ww....
  .ww....ww.
  .ww....ww.
  ....ww....`];
const WOOD = ['#ffd9a0', '#e8a868', '#c67e48', '#985638', '#6a3834'];
const DUSKY = WOOD.map(c => mix(c, '#2c3a5c', 0.3));

/** One of the five, or the nearest that an island without pigs could get to it, from between its shoulders: `big` is how much of a breath it is holding, and `gulp` that it has swallowed. */
/** Now and then one of them goes half round on its hook, thinks better of it, and comes back: who, and which side of it is to be seen. */
export function turning(t: number): readonly [who: number, side: number] {
  const at = (t % 23) / 0.22;
  return [Math.floor(hash01(Math.floor(t / 23), 211) * HAMS.length), t > 0 && at < 13 ? [1, 2, 3, 3, 4, 4, 4, 4, 3, 3, 2, 1, 1][Math.floor(at)] : 0];
}
/** How much of its width there is from in front, and from each side of that. */
const ROUND = [1, 0.84, 0.56, 0.7, 1];

/** `side` is how far round it has gone: 0 is the side he painted, and 4 the one he did not. */
export function ham(ctx: Ctx, i: number, x: number, sun: boolean, swing = 0, big = 0, gulp = false, side = 0): void {
  const wood = sun ? WOOD : DUSKY;
  const by = (c: string) => (sun ? c : mix(c, '#2c3a5c', 0.3));
  const frame = side * 20 + (big * 2 + (gulp ? 1 : 0)) * 2 + (sun ? 1 : 0);
  stroke(ctx, '#33293c', 4, x, RAIL, x + swing, 102);
  stroke(ctx, '#aeb8c4', 2, x, RAIL, x + swing, 100);
  inked(ctx, `ham${i}`, frame, x + swing, 100, [32, 4, 32, 84], c => {
    // The bone, which he got right.
    slab(c, by('#fff3d8'), -4, 0, 8, 12);
    slab(c, by('#d9bf9c'), 2, 0, 2, 12);
    slab(c, by('#fff3d8'), -6, 0, 5, 5);
    slab(c, by('#fff3d8'), 2, 0, 4, 5);
    HAM_SIDE.forEach(([wl, wr], j) => {
      const [l, r] = [Math.max(2, Math.round(wl * ROUND[side])), Math.max(2, Math.round(wr * ROUND[side]))];
      const more = j > 8 ? big : 0;
      const y = 10 + j * 2;
      const lump = gulp && j > 1 && j < 6 ? 1 : 0;
      for (let q = -l - more - lump; q < r + more + lump; q++) {
        const u = (q + 0.5) / (l + more);
        // Cut with a gouge, in long flats, which catch the light one by one.
        const flat = Math.floor((u + 1) * 3.2 + (j % 9 < 2 ? 0.3 : 0));
        slab(c, wood[Math.min(4, [2, 0, 1, 2, 2, 3, 4][Math.max(0, Math.min(6, flat))])], q * 2, y, 2, 2);
      }
    });
    // The grain goes round, since it was a tree.
    for (const [gx, gy, gw] of [[-8, 34, 8], [-14, 44, 6], [6, 30, 6], [-10, 66, 10], [10, 62, 6]]) slab(c, wood[3], gx, gy, gw, 2);
    if (side > 2) {
      // Nobody was ever going to see the back, so it has not got one: a seam, and the mark of the saw.
      for (let y = 26; y < 76; y += 8) slab(c, wood[4], side > 3 ? 1 : 5, y, 2, 4);
      if (side > 3) for (const [gx, gy, gw] of [[-12, 46, 20], [-10, 52, 18], [-12, 58, 22]]) slab(c, wood[3], gx, gy, gw, 2);
      return;
    }
    if (side) {
      const dx = side === 1 ? 5 : 8;
      const w = side === 1 ? 11 : 4;
      poly(c, by('#7a2a30'), dx - w, 42, dx, 36, dx + w, 42, dx + w, 58, dx, 65, dx - w, 58);
      poly(c, by('#dd7462'), dx - w + 2, 43, dx, 38, dx + w - 2, 43, dx + w - 2, 56, dx, 62, dx - w + 2, 56);
      if (side === 1) for (const y of [45, 51]) slab(c, by('#ffe9d2'), dx - 5, y, 10, 2);
      return;
    }
    // The cut side of it, in the red that was left over from the door.
    oval(c, by('#7a2a30'), 1, 50, 15, 14);
    oval(c, by('#c4504a'), 0, 49, 14, 13);
    oval(c, by('#dd7462'), -2, 47, 10, 9);
    picture(c, FATS[i], { w: by('#ffe9d2') }, -9, 43);
    slab(c, by('#fff6e0'), -12, 24, 2, 8);
  });
}

export function spareHook(ctx: Ctx, swing: number): void {
  stroke(ctx, '#33293c', 4, SPARE, RAIL, SPARE + swing, 102);
  stroke(ctx, '#c4ced8', 2, SPARE, RAIL, SPARE + swing, 102);
  picture(ctx, `
    .k...
    .sk..
    ..sk.
    k..sk
    sk.sk
    .ssk.
    ..k..`, { s: '#c4ced8', k: '#33293c' }, SPARE + swing - 3, 102);
}

// ------------------------------------------------------------------- the one

/** The steak, on its own hook under its own lamp, as it has been since before some of them were born. */
export function theSteak(ctx: Ctx, t: number, eaten = false): void {
  const lit = !eaten;
  const [x, y] = STEAK;
  // The lamp, on its flex.
  slab(ctx, '#1c1626', x - 1, 14, 2, 30);
  if (lit) {
    poly(ctx, 'rgba(255,224,140,0.13)', x - 18, 62, x + 18, 62, x + 52, 234, x - 52, 234);
    poly(ctx, 'rgba(255,232,160,0.15)', x - 14, 62, x + 14, 62, x + 34, 234, x - 34, 234);
    glow(ctx, x, y, 62 + Math.round(Math.sin(t * 1.8)) * 2, '255,176,70');
  }
  inked(ctx, 'butcher lamp', 0, x, 42, [26, 4, 26, 26], c => {
    slab(c, '#4a5a5c', -4, 0, 8, 6);
    poly(c, '#2f6a5c', -8, 5, 8, 5, 22, 18, -22, 18);
    poly(c, '#5fa88c', -8, 5, -2, 5, -8, 18, -22, 18);
    slab(c, '#f2f3ee', -22, 16, 44, 2);
  });
  if (lit) {
    slab(ctx, '#fff6c8', x - 12, 60, 24, 4);
    slab(ctx, '#ffffff', x - 6, 60, 12, 2);
  }
  const hang = Math.round(Math.sin(t * 0.9) * 1.2) * 2;
  stroke(ctx, '#33293c', 4, x, RAIL, x, 98);
  stroke(ctx, '#d5dfe4', 2, x, RAIL, x, 98);
  if (eaten) {
    // What it hung from. The bone has gone for tomorrow's soup.
    stroke(ctx, '#33293c', 5, x, 98, x + 6, 106, x, 114, x - 6, 108);
    stroke(ctx, '#d5dfe4', 2, x, 98, x + 6, 106, x, 114, x - 6, 108);
    return;
  }
  cut(ctx, x + Math.round(hang / 4) * 2, y);
  // What it says on it is no business of anybody's until he has read it.
  stroke(ctx, '#d9c8a0', 1, x + 10, y + 26, x + 28 + hang / 2, y + 36);
  inked(ctx, 'butcher card', 0, x + 28 + hang / 2, y + 36, [14, 4, 14, 26], c => {
    poly(c, '#fff8e0', -11, 0, 11, 2, 10, 20, -12, 18);
    slab(c, '#d9c8a0', -10, 17, 20, 2);
    for (const [dy, w] of [[4, 14], [8, 16], [12, 10]]) slab(c, '#6a5a78', -8, dy, w, 1);
    dot(c, '#c9453d', -1, 0);
  });
}

/** All there is of it, by the middle: fat, a crust, and what is inside. */
export function cut(ctx: Ctx, x: number, y: number): void {
  inked(ctx, 'the steak', 0, x, y, [36, 40, 36, 42], c => {
    // The bone goes over the hook.
    poly(c, '#b08a72', -10, -36, 2, -38, 8, -22, 4, -10, -10, -12);
    poly(c, '#fffaea', -10, -36, 0, -37, 4, -22, 0, -14, -9, -16);
    // Fat on the outside of the curve, which goes in under the bone, and comes out as a tail.
    poly(c, '#e0a27c', -20, -18, -4, -26, 16, -26, 30, -14, 32, 4, 24, 16, 20, 30, 8, 38, -2, 30, -10, 26, -24, 22, -32, 6, -30, -8);
    poly(c, '#ffe9cc', -20, -18, -4, -25, 15, -25, 28, -14, 30, 2, 22, 10, 10, 12, -10, 20, -24, 18, -30, 6, -28, -8);
    poly(c, '#6a1c2c', -18, -13, -4, -20, 13, -20, 23, -12, 25, 2, 18, 13, 15, 28, 8, 32, 2, 25, -6, 20, -20, 17, -26, 6, -24, -5);
    poly(c, '#b52f3a', -17, -12, -4, -18, 12, -18, 21, -11, 23, 1, 15, 11, 12, 25, 7, 28, 3, 21, -6, 16, -18, 14, -24, 5, -22, -5);
    poly(c, '#d9504e', -16, -10, -4, -16, 11, -16, 18, -8, 16, 0, 4, 6, -8, 11, -20, 10, -22, 4, -20, -5);
    poly(c, '#f58272', -15, -8, -4, -14, 8, -13, 2, -7, -8, -2, -16, 5, -20, 2, -18, -4);
    // What runs through it, as white as a signature.
    stroke(c, '#ffe6d2', 2, 14, -14, 8, -4, 14, 4, 6, 12, 8, 22);
    stroke(c, '#ffd0ba', 1, -2, 6, -10, 8, -14, 13);
    stroke(c, '#ffd0ba', 1, -12, 2, -4, -2, 2, -8);
    slab(c, '#ffffff', -14, -8, 6, 2);
    slab(c, '#ffffff', -16, -6, 2, 4);
  });
}

// ------------------------------------------------------------- small things

const LEAF = `
  ...gg.
  .gGGdg
  gGdGg.
  .ggdd.`;
/** In the block since the last customer: a knife, and one leaf of something that has stayed green out of spite. */
export function knife(ctx: Ctx, stuck: boolean): void {
  if (stuck) inked(ctx, 'butcher knife', 0, 806, 236, [10, 42, 10, 4], c => {
    poly(c, '#8fa4b4', -5, 0, 7, 0, 7, -22, -5, -22);
    poly(c, '#e4eef2', -5, 0, 2, 0, 2, -22, -5, -22);
    slab(c, '#ffffff', -4, -20, 2, 18);
    slab(c, '#5a3024', -3, -40, 8, 18);
    slab(c, '#96583c', -3, -40, 4, 18);
    for (const d of [-36, -28]) dot(c, BRASS.g, 0, d);
  });
  picture(ctx, LEAF, { g: '#8fd06a', G: '#5fae52', d: '#3a7a48' }, 826, 228);
}

/** The needle of the scales, which has been waiting. */
export function needle(ctx: Ctx, t: number): void {
  const a = Math.round(Math.sin(t * 9) * (0.6 + 0.4 * Math.sin(t * 1.3)) * 1.4) * 0.14;
  stroke(ctx, '#33293c', 2, SCALES, 182, SCALES + Math.sin(a) * 12, 182 - Math.cos(a) * 12);
  dot(ctx, '#c23a33', SCALES - 1, 181);
}

/** The bell over the door, `up` when it is standing on its end. */
export function bell(ctx: Ctx, ring: number): void {
  const [x, y] = [82, 106];
  const a = ring ? Math.round(ring * 3) : 0;
  stroke(ctx, '#33293c', 3, 88, 98, x, 96, x + a, y + 2);
  stroke(ctx, BRASS.g, 1, 88, 98, x, 96, x + a, y + 2);
  inked(ctx, 'butcher bell', a, x, y + 2, [16, 6, 16, 18], c => {
    const lean = a * 1.5;
    poly(c, BRASS.G, -3 + a, 0, 3 + a, 0, 7 + lean, 11, -7 + lean, 11);
    poly(c, BRASS.g, -3 + a, 0, 1 + a, 0, 2 + lean, 11, -7 + lean, 11);
    slab(c, BRASS.h, -3 + lean, 3, 2, 6);
    slab(c, BRASS.d, -8 + lean, 10, 16, 2);
    dot(c, BRASS.d, -1 + lean * 1.4, 13);
  });
  if (a && ring > 0) for (const [dx, dy, ex, ey] of [[14, 2, 20, -2], [14, 10, 22, 12], [-14, 2, -20, -2]]) stroke(ctx, '#fff0b4', 1, x + dx, y + dy, x + ex, y + ey);
}

/** The door, open by so much of itself, and the square beyond it. */
export function openDoor(ctx: Ctx, k: number, sky: readonly string[]): void {
  if (k <= 0) return;
  const { x, y, w, h } = DOOR;
  sky.forEach((c, i) => slab(ctx, c, x + 4, y + 4 + (i * 84) / sky.length, w - 8, 84 / sky.length + 1));
  slab(ctx, '#d9a878', x + 4, y + 70, w - 8, 30);
  slab(ctx, '#a86a58', x + 4, y + 66, w - 8, 6);
  for (const dx of [12, 30, 48]) slab(ctx, '#5a4a6a', x + dx, y + 78, 6, 12);
  slab(ctx, '#e6cfa4', x + 4, y + 100, w - 8, h - 104);
  slab(ctx, '#f6e6c0', x + 4, y + 100, w - 8, 3);
  leaf(ctx, x + 6, y + 6, Math.max(8, (w - 12) * (1 - k * 0.84)));
  // And as much of the day as gets in with whoever it is, along the floor, in one wedge.
  const foot = y + h;
  const wedge = 0.5 + k * 0.5;
  for (let j = 0; j < (H - foot) / 2; j++) {
    const [a, b] = [x + 6 + j * 1.6, x + 6 + (w - 12) * wedge + j * 7 * wedge];
    let run = 0;
    for (let i = Math.round(a / 2); i < b / 2 + 5; i++) {
      const lit = Math.min((i * 2 - a) / 26, (b - i * 2) / 40, 1) - j / 46 + weave(i, j) > 0.34;
      if (lit) run++;
      else if (run) {
        slab(ctx, 'rgba(255,222,150,0.4)', (i - run) * 2, foot + j * 2, run * 2, 2);
        run = 0;
      }
    }
  }
}

/** What is going on in the square, through glass that somebody has washed for nobody every Friday. */
export function outside(ctx: Ctx, weather: Weather, sky: readonly string[], t: number): void {
  const { x, y, w, h } = PANE;
  sky.forEach((c, i) => slab(ctx, c, x, y + (i * h * 0.7) / sky.length, w, h * 0.7 / sky.length + 1));
  once(ctx, `butcher square ${weather}`, x, y, w, h, c => {
    const dull = { sun: 0, wind: 0.12, rain: 0.4, fog: 0.72 }[weather];
    const by = weather === 'fog' ? '#c9ccd6' : '#6a7490';
    const p = (colour: string) => mix(colour, by, dull);
    for (const [dx, dy, dw, wall, roof] of [[0, 34, 30, '#e8c088', '#b05a48'], [30, 40, 24, '#d98f6c', '#8a4a50'], [84, 36, 28, '#efd6a4', '#b05a48']] as const) {
      slab(c, p(wall), x + dx, y + dy, dw, 60);
      slab(c, p(tone(wall, -0.2)), x + dx + dw - 4, y + dy, 4, 60);
      slab(c, p(roof), x + dx - 2, y + dy - 4, dw + 4, 5);
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) slab(c, p('#4a5a78'), x + dx + 5 + i * 11, y + dy + 6 + j * 14, 5, 8);
    }
    // The steeple, with nothing on it.
    slab(c, p('#c9a074'), x + 62, y + 24, 12, 50);
    slab(c, p('#a07a60'), x + 70, y + 24, 4, 50);
    poly(c, p('#6a5a78'), x + 60, y + 25, x + 68, y + 4, x + 76, y + 25);
    slab(c, p('#e6cfa4'), x, y + 74, w, 18);
    slab(c, p('#cdb088'), x, y + 74, w, 2);
    oval(c, p('#8f8a94'), x + 52, y + 80, 18, 5);
    oval(c, p('#8fc4d6'), x + 52, y + 79, 14, 3);
    slab(c, p('#8f8a94'), x + 50, y + 66, 5, 13);
  });
  within(ctx, x, y, w, h, () => {
    if (weather === 'rain') for (let i = 0; i < 16; i++) {
      const dy = (hash01(i, 4) * h + t * 170) % h;
      slab(ctx, '#dcecf4', x + hash01(i, 3) * w, y + dy, 1, 8);
    }
    if (weather === 'wind') for (let i = 0; i < 3; i++) {
      const dx = (hash01(i, 9) * w + t * (90 + i * 20)) % (w + 30);
      slab(ctx, '#8fae52', x + dx - 20, y + 30 + i * 16 + Math.sin(t * 5 + i) * 5, 4, 2);
    }
    if (weather === 'fog') for (let i = 0; i < 3; i++) slab(ctx, 'rgba(236,236,242,0.5)', x - 20 + ((t * 5 + i * 50) % (w + 40)) - 20, y + 20 + i * 24, 60, 8);
  });
  // Meat, to anybody in the street, and to anybody in here the other way about.
  once(ctx, `butcher backwards ${signed('meat')}`, x, y, w, 24, c => {
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    const flat = document.createElement('canvas');
    [flat.width, flat.height] = [w / PIXEL, 12];
    letters(flat.getContext('2d')!, signed('meat'), w / 4, 10, 'rgba(110,36,48,0.85)');
    c.scale(-1, 1);
    c.drawImage(flat, -w / PIXEL, 0);
    c.restore();
  });
  for (const dx of [36, 74]) slab(ctx, '#8a4a44', x + dx, y, 3, h);
  slab(ctx, '#8a4a44', x, y + 26, w, 3);
  poly(ctx, 'rgba(255,255,255,0.22)', x + 8, y + 30, x + 24, y + 30, x + 6, y + 70, x, y + 70, x, y + 50);
  slab(ctx, '#4a2636', x, y, w, 2);
}

/** What is chalked up: today and tomorrow, or a Tuesday with a line under it, and another line. */
export function chalked(ctx: Ctx, after: boolean): void {
  const say = (what: Sign, y: number, colour: string) => words(ctx, signed(what), 272, y, 9, colour);
  if (!after) {
    say('today', 100, '#fff6dc');
    picture(ctx, BOWL, { w: '#d5e6dc', s: '#ff9a5c' }, 261, 101);
    slab(ctx, '#7a9a88', 240, 117, 64, 1);
    say('after', 133, '#fff6dc');
    picture(ctx, BOWL, { w: '#a9c4b8', s: '#c47a50' }, 261, 136);
    return;
  }
  say('tuesday', 100, '#ffe08a');
  picture(ctx, `
    ...wwwww...
    .wwrrrrrww.
    wwrrrwwrrrw
    wrrrwrrrrrw
    .wrrrrrrrww
    ..wwwwwww..`, { w: '#fff6dc', r: '#ff8a78' }, 261, 104);
  picture(ctx, `
    .oooooooooooo..rrg.
    oRRrRRrRRRrRRo.rrrr
    ooooooooooooo..rrrr
    .oooooooooooo...rr.`, { o: '#f0c890', R: '#ff6a58', r: '#ff7a62', g: '#8fd06a' }, 253, 119);
  say('foremost', 141, '#fff6dc');
  stroke(ctx, '#fff6dc', 2, 244, 144, 302, 143);
  stroke(ctx, '#fff6dc', 2, 246, 148, 296, 147);
  // It broke at the second line.
  dot(ctx, '#ffffff', 296, 156);
  dot(ctx, '#ffffff', 302, 154);
}
const BOWL = `
  ...w...w...
  ..w...w....
  .sssssssss.
  wwwwwwwwwww
  .wwwwwwwww.
  ...wwwww...`;
/** For the test. */
export const ROOM_ROWS = [...FATS.map(rows => [rows, { w: '#ffe9d2' }] as const), [BOWL, { w: '#a9c4b8', s: '#c47a50' }] as const, [LEAF, { g: '#8fd06a', G: '#5fae52', d: '#3a7a48' }] as const];
