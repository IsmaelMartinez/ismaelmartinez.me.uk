/** The square: two traditions, one floor, every afternoon since 1922. */
import { hash01 } from '../engine';
import { manor } from './beach';
import { at, front, lamp, oval, poly, slab, stroke, words, type Ctx } from './brush';
import { PIXEL } from './pixels';
import { DRIPPING, H, SPLASH, WIDTH } from './places';
import type { Shapes } from './fog';
import { signed } from './signs';
import { picture } from './tones';

/** Everything here but the houses is measured in pixels of the picture, two units to each. */
const WIDE = WIDTH.square / PIXEL;
const GROUND = 148;
/** Where the point of the steeple goes into the hat. */
export const HAT = { x: 1062, y: 66 };

/** Lit, plain, shaded, a joint, and the dark behind it all. */
type Tone = readonly [string, string, string, string, string];
const HONEY: Tone = ['#f3e5c3', '#e0cda8', '#ccb592', '#a98f7c', '#6f5a5e'];
const HONEY_SHADE: Tone = ['#cdb798', '#b9a188', '#a58c7d', '#87706e', '#5d4b57'];
const GRANITE: Tone = ['#e2e0d4', '#cbc8bf', '#b4b0ae', '#918b95', '#5f586c'];
const SLATE: Tone = ['#aaa8c0', '#8d88a5', '#75708f', '#5b5576', '#403a56'];
const SLATE_SHADE: Tone = ['#7d7896', '#676181', '#575172', '#46405e', '#352f49'];
const CLAY: Tone = ['#dd8a5e', '#c26c4a', '#a8543f', '#8a4039', '#5f2c33'];

/** A wall of cut stone: plain for the most part, with the stones showing in groups. */
function masonry(ctx: Ctx, x: number, y: number, w: number, h: number, tone: Tone, seed: number, course = 4): void {
  slab(ctx, tone[1], x, y, w, h);
  for (let r = 0; r * course < h; r++) {
    const top = y + r * course;
    const deep = Math.min(course, y + h - top);
    for (let sx = x - hash01(r, seed) * 7, i = 0; sx < x + w; i++) {
      const long = 6 + Math.floor(hash01(r * 31 + i, seed + 1) * 5);
      const [l, e] = [Math.max(x, Math.round(sx)), Math.min(x + w, Math.round(sx + long))];
      sx += long;
      if (e - l < 2 || deep < 3) continue;
      const group = hash01(Math.floor(l / 13) + Math.floor(top / 12) * 41, seed + 2);
      if (group > 0.66) {
        slab(ctx, tone[0], l, top, e - l - 1, 1);
        slab(ctx, tone[2], l, top + deep - 1, e - l, 1);
        slab(ctx, tone[2], e - 1, top, 1, deep);
      } else if (group < 0.17) {
        slab(ctx, tone[2], l, top, e - l - 1, deep - 1);
      } else if (hash01(r * 17 + i, seed + 3) > 0.8) slab(ctx, tone[2], l, top + deep - 1, e - l - 2, 1);
    }
  }
}

/** Slates in overlapping rows between two edges, each row throwing a line of shade on the next. */
function slates(ctx: Ctx, y0: number, y1: number, edges: (y: number) => readonly [number, number], tone: Tone, seed: number): void {
  for (let y = y0; y < y1; y++) {
    const [l, r] = edges(y).map(Math.round);
    const row = Math.floor((y - y0) / 3);
    const at3 = (y - y0) % 3;
    if (r <= l) continue;
    slab(ctx, at3 === 2 ? tone[3] : tone[1], l, y, r - l, 1);
    if (at3 === 2) continue;
    for (let x = Math.floor(l / 5) * 5 + (row % 2) * 2; x < r; x += 5) {
      const group = hash01(Math.floor(x / 11) + Math.floor(row / 2) * 29, seed);
      const [a, b] = [Math.max(l, x), Math.min(r, x + 4)];
      if (b > a && group > 0.7 && !at3) slab(ctx, tone[0], a, y, b - a, 1);
      if (b > a && group < 0.18) slab(ctx, tone[2], a, y, b - a, 1);
      if (x > l && x <= r - 1) slab(ctx, tone[2], x - 1, y, 1, 1);
    }
  }
}

/** Round tiles: every column of them has a lit back and a shaded gutter, and every fourth row an edge. */
function tiles(ctx: Ctx, y0: number, y1: number, edges: (y: number) => readonly [number, number], tone: Tone, seed: number): void {
  for (let y = y0; y < y1; y++) {
    const [l, r] = edges(y).map(Math.round);
    if (r <= l) continue;
    const row = Math.floor((y - y0) / 4);
    slab(ctx, tone[1], l, y, r - l, 1);
    for (let x = Math.ceil(l / 4) * 4; x < r; x += 4) {
      slab(ctx, tone[3], x, y, 1, 1);
      if ((y - y0) % 4 === 3) slab(ctx, tone[2], x, y, Math.min(4, r - x), 1);
      else if (x + 1 < r && hash01(Math.floor(x / 8) + row * 13, seed) > 0.35) slab(ctx, tone[0], x + 1, y, 1, 1);
    }
  }
}

/** Leaves, dark to light. */
type Leaf = readonly [string, string, string, string];
const ORANGE: Leaf = ['#23504a', '#2f6e4a', '#4f9550', '#93c364'];
const CYPRESS: Leaf = ['#1f4146', '#2a5a4c', '#3f7a52', '#6ea35c'];
const COPSE: Leaf = ['#2b5c50', '#3a7552', '#5a9656', '#8cbb62'];
const IVY: Leaf = ['#2a5144', '#3a6e48', '#5a9150', '#94bb62'];

/** A mass of leaves: a dark heart, the light gathered on its upper left, and an edge that is leaves and not a line. */
function clump(ctx: Ctx, x: number, y: number, r: number, leaf: Leaf, seed: number, squash = 0.82): void {
  oval(ctx, leaf[0], x, y, r, r * squash);
  const round = Math.ceil(r * 1.5);
  for (let i = 0; i < round; i++) {
    const a = (i / round) * Math.PI * 2 + hash01(seed, i) * 0.6;
    const lit = Math.cos(a) * 0.6 + Math.sin(a) < 0;
    slab(ctx, leaf[lit ? 1 : 0], x + Math.cos(a) * r - 1, y + Math.sin(a) * r * squash - 1, i % 2 ? 3 : 2, 2);
  }
  oval(ctx, leaf[1], x - r * 0.12, y - r * 0.14, r * 0.82, r * squash * 0.78);
  oval(ctx, leaf[2], x - r * 0.24, y - r * 0.3, r * 0.58, r * squash * 0.5);
  for (let i = 0; i < r * 1.1; i++) {
    const a = Math.PI * (0.95 + hash01(seed, i + 20) * 0.75);
    const d = r * (0.3 + hash01(seed, i + 40) * 0.5);
    slab(ctx, leaf[i % 3 ? 3 : 2], x + Math.cos(a) * d, y + Math.sin(a) * d * squash, 2, 1);
    if (i % 3 === 1) slab(ctx, leaf[3], x + Math.cos(a) * d - 1, y + Math.sin(a) * d * squash + 1, 2, 1);
  }
  for (let i = 0; i < r * 0.6; i++) {
    const a = Math.PI * hash01(seed, i + 60) * 0.7;
    slab(ctx, leaf[i % 2 ? 1 : 2], x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.5 * squash, 2, 1);
  }
}

function cypress(ctx: Ctx, x: number, foot: number, tall: number, seed: number): void {
  const half = tall * 0.13;
  const wide = (k: number) => half * Math.sin(Math.min(1, k * 1.25) * Math.PI * 0.5) ** 0.8 * (k > 0.9 ? 0.8 : 1);
  for (let j = 0; j < tall; j++) {
    const w = wide((j + 1) / tall);
    const nib = hash01(Math.floor(j / 2), seed) > 0.5 ? 1 : 0;
    const [l, r] = [Math.round(x - w - nib), Math.round(x + w + (hash01(Math.floor(j / 2), seed + 1) > 0.5 ? 1 : 0))];
    slab(ctx, CYPRESS[0], l, foot - tall + j, r - l + 1, 1);
    if (r - l < 3) continue;
    slab(ctx, CYPRESS[1], l, foot - tall + j, Math.ceil((r - l) * 0.62), 1);
    // The boughs all sweep upwards, and the light catches each of them once.
    if ((j + nib) % 5 < 3) slab(ctx, CYPRESS[2], l + 1 + ((j + nib) % 5 === 2 ? 0 : 1), foot - tall + j, 2, 1);
    if ((j + nib) % 5 === 0 && j % 2) slab(ctx, CYPRESS[3], l + 1, foot - tall + j, 2, 1);
  }
}

function orangeTree(ctx: Ctx, x: number, foot: number, seed: number, size = 1): void {
  stroke(ctx, '#4a3538', 3, x + 1, foot, x, foot - 9 * size, x - 1, foot - 16 * size);
  stroke(ctx, '#7a5a48', 1, x - 1, foot, x - 2, foot - 9 * size, x - 2, foot - 14 * size);
  stroke(ctx, '#4a3538', 1, x, foot - 8 * size, x + 6 * size, foot - 15 * size);
  stroke(ctx, '#4a3538', 1, x - 1, foot - 9 * size, x - 7 * size, foot - 14 * size);
  for (const [dx, dy, r] of [[6, -17, 8], [-7, -17, 8], [1, -26, 9], [-3, -18, 7]]) clump(ctx, x + dx * size, foot + dy * size, r * size, ORANGE, seed + dx);
}

/** Leaves that have come over a wall to see what was going on. */
function creeper(ctx: Ctx, x: number, y: number, w: number, down: number, seed: number, flower?: readonly [string, string]): void {
  for (let i = 0; i < w; i += 2) {
    const edge = Math.min(1, (i + 2) / 5, (w - i) / 5);
    const long = Math.max(2, Math.round(down * edge * (0.25 + 0.75 * hash01(i, seed) ** 1.4)));
    for (let j = 0; j < long; j += 2) {
      const deep = j / long;
      if (deep > 0.6) {
        // The ends of it hang by themselves.
        slab(ctx, IVY[0], x + i + ((j + i) >> 1) % 2, y + j, j + 2 >= long ? 1 : 2, 2);
        continue;
      }
      slab(ctx, deep > 0.35 ? IVY[1] : IVY[2], x + i, y + j, 2, 2);
      const kind = hash01(i * 5 + j, seed + 2);
      if (flower && kind > 0.5) {
        slab(ctx, flower[0], x + i, y + j, 3, 2);
        if (kind > 0.7) slab(ctx, flower[1], x + i, y + j, 2, 1);
      } else if (kind > 0.74) slab(ctx, IVY[3], x + i, y + j, 2, 1);
      else if (kind < 0.3) slab(ctx, IVY[0], x + i, y + j + 1, 2, 1);
    }
  }
}

/** The lie of the hill, as far as it matters: the height of its crest over the picture. */
const CREST = [0, 65, 60, 58, 105, 56, 160, 60, 210, 60, 280, 55, 350, 52, 420, 57, 480, 58, 540, 53, 590, 47, 625, 41, 650, 36, 680, 30, 705, 28, 730, 28, 750, 31];
function crest(x: number): number {
  let i = 0;
  while (i < CREST.length - 4 && CREST[i + 2] < x) i += 2;
  const k = Math.min(1, Math.max(0, (x - CREST[i]) / (CREST[i + 2] - CREST[i])));
  return CREST[i + 1] + (CREST[i + 3] - CREST[i + 1]) * (k * k * (3 - 2 * k));
}

/** The way up to the house: where its middle is and how wide, all the way down to the gate. */
const WAY = [46, 715.5, 3, 54, 711, 3.2, 66, 719, 4, 82, 706, 5, 98, 703, 6.4, 114, 713, 8, 132, 707, 10, 148, 706, 12];

function hill(ctx: Ctx): void {
  // What is over the hill: more hill, and the roofs of a distillery that owes somebody an explanation.
  const far: number[] = [150, 70];
  for (let x = 150; x <= 690; x += 10) far.push(x, 53 + Math.max(0, 200 - x) * 0.2 - Math.sin((x - 150) / 97) * 5 - hash01(x, 7) * 1.6 - (x > 560 ? (x - 560) * 0.13 : 0));
  poly(ctx, '#b4d0b8', ...far, 690, 70);
  poly(ctx, '#93bab0', ...far.slice(2).map((v, i) => (i % 2 ? v + 2 : v)), 690, 70, 150, 70);
  picture(ctx, `
    ..............kk.............
    .............akkk............
    ..............kk.............
    ............aakkkk...........
    ...........aakkkkkk..........
    ..............mk.............
    .............aakk............
    ............aaakkk...........
    ...........aaakkkkk..........
    ..........aaakkkkkkk.........
    .........aaakkkkkkkkk........
    ...ss...aaakkkkkkkkkkkaaaaak.
    ...sm..aaakkkkkkkkkkkkkaaaakk
    ...sm...wwwmmmmmmmmmmkkkkkkkk
    aaaaaaaawwwmmmdmmmdmmwwwwwwm.
    kkkkkkkkwwwmmmdmmmdmmwwdwwdm.
    wwwwwwwwwwwmmmmmmmmmmwwwwwwm.
    wdwwdwwdwwwmmmmmmmmmmwwwwwwm.
    wwwwwwwwwwwmmmmmmmmmmwwwwwwm.
    wwwwwwwwwwwmmmmmmmmmmwwwwwwm.
    wwwwwwwwwwwmmmmmmmmmmwwwwwwm.
    wwwwwwwwwwwmmmmmmmmmmwwwwwwm.
    wwwwwwwwwwwmmmmmmmmmmwwwwwwm.
    wwwwwwwwwwwmmmmmmmmmmwwwwwwm.
    wwwwwwwwwwwmmmmmmmmmmwwwwwwm.
    wwwwwwwwwwwmmmmmmmmmmwwwwwwm.`, { a: '#9aa3bb', k: '#7d86a4', w: '#dfe5df', m: '#bcc7cd', d: '#8f9bb0', s: '#d0b0a4' }, 592, 24);

  const land: number[] = [];
  for (let x = 0; x <= WIDE; x += 5) land.push(x, crest(x));
  const under = (down: (x: number) => number): number[] => land.map((v, i) => (i % 2 ? v + down(land[i - 1]) : v));
  const wavy = (a: number, b: number, n: number) => (x: number) => a + Math.sin(x / n + b) * a * 0.35 + (x > 560 ? (x - 560) * 0.09 : 0);
  const body = (color: string, down: (x: number) => number) => poly(ctx, color, ...under(down), WIDE, 150, 0, 150);
  body('#a5cc6c', () => 0);
  body('#86b75f', () => 1.4);
  body('#6da35a', wavy(9, 1, 33));
  body('#528a56', wavy(17, 2.4, 41));
  body('#427a55', wavy(29, 0.4, 47));
  // Fields, with their hedges, in the lie of the land.
  const strip = (x: number, w: number, down: number, tall: number, color: string) => {
    const pts: number[] = [];
    for (let i = 0; i <= w; i += 6) pts.push(x + i, crest(x + i) + down - (i / w) * 2);
    for (let i = w; i >= 0; i -= 6) pts.push(x + i + tall * 0.7, crest(x + i) + down + tall);
    poly(ctx, color, ...pts);
  };
  strip(24, 44, 5, 7, '#c3cd74');
  strip(210, 52, 4, 6, '#b7cf74');
  strip(388, 48, 4, 7, '#cfcb78');
  strip(618, 40, 16, 13, '#b4c76c');
  strip(664, 26, 18, 12, '#8dba62');
  strip(610, 46, 38, 15, '#77a95c');
  for (let i = 0; i < 6; i++) stroke(ctx, '#9cb25f', 1, 624 + i * 7, crest(624 + i * 7) + 16, 632 + i * 7, crest(624 + i * 7) + 28);
  const hedge = (pts: number[], seed: number) => {
    for (let i = 0; i < pts.length - 2; i += 2) {
      const long = Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1]);
      for (let d = 0; d < long; d += 3) {
        const [x, y] = [pts[i] + ((pts[i + 2] - pts[i]) * d) / long, pts[i + 1] + ((pts[i + 3] - pts[i + 1]) * d) / long];
        const r = 1 + Math.round(hash01(d + i, seed));
        slab(ctx, '#2f6650', x, y - r, 4, r + 2);
        slab(ctx, '#5c9455', x, y - r, 3, 1);
      }
    }
  };
  hedge([20, 72, 70, 69], 3);
  hedge([206, 72, 268, 66], 5);
  hedge([384, 68, 440, 70], 7);
  hedge([612, 63, 660, 51, 696, 51], 9);
  hedge([616, 60, 628, 88, 664, 80, 660, 52], 11);
  hedge([628, 88, 600, 96], 13);
  // Copses, with the light on top of them and their shade beside them.
  for (const [x, dy, r] of [[84, 6, 5], [92, 7, 4], [196, 5, 5], [272, 6, 4], [300, 5, 6], [309, 6, 4], [372, 6, 5], [456, 5, 5], [465, 7, 4], [508, 8, 5], [676, 40, 6], [685, 43, 7], [672, 70, 7], [684, 74, 8], [735, 40, 6], [744, 44, 8], [736, 66, 8], [748, 72, 9]] as const) {
    const y = crest(x) + dy;
    oval(ctx, '#38705a', x + 3, y + r * 0.8, r * 1.2, r * 0.4);
    clump(ctx, x, y, r, COPSE, x);
  }
  // Heather where it is too steep for anybody, and sheep where it is not.
  for (const [x, dy, w] of [[568, 6, 12], [578, 9, 8], [650, 4, 10], [662, 6, 7]] as const) {
    const y = Math.round(crest(x) + dy);
    slab(ctx, '#6f6a86', x, y + 1, w, 1);
    slab(ctx, '#a076a6', x + 1, y, w - 3, 1);
    slab(ctx, '#c79ac2', x + 2, y - 1, w * 0.3, 1);
    slab(ctx, '#c79ac2', x + w * 0.6, y - 1, 2, 1);
    slab(ctx, '#6f6a86', x + w * 0.4, y + 2, w * 0.4, 1);
  }
  for (const [x, dy] of [[36, 9], [44, 7], [222, 7], [400, 9], [407, 7], [415, 10], [592, 14], [599, 12]] as const) {
    const y = Math.round(crest(x) + dy);
    slab(ctx, '#fbf6ea', x, y, 3, 1);
    slab(ctx, '#d5d3d8', x, y + 1, 3, 1);
    slab(ctx, '#3b3644', x + 3, y, 1, 1);
  }

  for (const [x, y] of [[640, 78], [650, 81]]) {
    picture(ctx, `
      .aaab.
      aaabbk
      .bbbbk
      .k..k.`, { a: '#fffaf0', b: '#cfcdd6', k: '#3b3644' }, x, y);
  }

  at(ctx, 0, 0, 1 / PIXEL, () => manor(ctx, 1446, 94));
  // The way up, with a bank on the side the light does not reach.
  for (let y = WAY[0]; y < GROUND; y++) {
    let i = 0;
    while (WAY[i + 3] <= y) i += 3;
    const k = (y - WAY[i]) / (WAY[i + 3] - WAY[i]);
    const s = k * k * (3 - 2 * k);
    const [x, w] = [WAY[i + 1] + (WAY[i + 4] - WAY[i + 1]) * s, WAY[i + 2] + (WAY[i + 5] - WAY[i + 2]) * k];
    const l = Math.round(x - w / 2);
    const wide = Math.round(w);
    slab(ctx, '#356a52', l - 1, y, 1, 1);
    slab(ctx, '#e3cb93', l, y, wide, 1);
    slab(ctx, '#c4a579', l, y, Math.max(1, Math.round(wide * 0.24)), 1);
    slab(ctx, '#9cc466', l + wide, y, 1, 1);
    if (y > 60 && y % 9 === 4) slab(ctx, '#f4e2b0', l + wide * 0.45, y, wide * 0.35, 1);
    if (y > 80 && y % 11 === 2) slab(ctx, '#ab8b69', l + wide * 0.5, y, 2, 1);
  }
}

/** A pointed window with stone round it. */
function lancet(ctx: Ctx, x: number, y: number, tone: Tone, rows: string, paint: Record<string, string>): void {
  slab(ctx, tone[3], x - 1, y - 1, 9, 26, [4, 4, 0, 0]);
  slab(ctx, tone[0], x - 1, y + 3, 1, 20);
  slab(ctx, '#2c2844', x, y, 7, 24, [3.5, 3.5, 0, 0]);
  picture(ctx, rows, paint, x, y + 1);
  slab(ctx, tone[0], x - 2, y + 24, 11, 1);
  slab(ctx, tone[3], x - 1, y + 25, 9, 1);
}

function church(ctx: Ctx): void {
  // The nave: one half built and roofed it from the left, and the other from the right.
  masonry(ctx, 542, 96, 30, 52, GRANITE, 11);
  masonry(ctx, 572, 96, 30, 52, HONEY, 13);
  slates(ctx, 71, 96, y => [549 - ((y - 71) / 25) * 9, 572], SLATE, 5);
  tiles(ctx, 71, 96, y => [572, 595 + ((y - 71) / 25) * 9], CLAY, 9);
  slab(ctx, SLATE[0], 549, 70, 23, 1);
  slab(ctx, '#f0ac78', 572, 70, 23, 1);
  slab(ctx, SLATE[4], 540, 96, 32, 1);
  slab(ctx, CLAY[4], 572, 96, 32, 1);
  // What the eaves throw on the wall, and on the right the row of little arches the Catalan half is so proud of.
  slab(ctx, GRANITE[2], 542, 97, 30, 3);
  slab(ctx, HONEY[2], 572, 97, 30, 2);
  for (let x = 586; x < 600; x += 4) {
    slab(ctx, HONEY[0], x, 99, 1, 3);
    slab(ctx, HONEY[3], x + 1, 99, 3, 1);
    slab(ctx, HONEY[3], x + 1, 100, 1, 1);
    slab(ctx, HONEY[2], x + 2, 100, 2, 1);
  }
  // The tower's shadow, over the roof and down the wall.
  poly(ctx, 'rgba(48,34,78,0.34)', 542, 71, 547, 71, 552, 96, 552, 97, 547, 97, 547, 148, 542, 148);

  // A plain window for those who like it plain, with a thistle, since it was going spare.
  lancet(ctx, 549, 104, GRANITE, `
    ...a...
    ..aba..
    .abcba.
    abkpkba
    abpPpba
    akpPpka
    abkPkba
    abgggba
    akgGgka
    abbgbba
    agbgbga
    aGggggka
    abGggba
    akbgbka
    abbgbba
    abkgkba
    aabgbaa
    akbgbka
    abbgbba
    abkkkba
    aabbbaa
    akakaka
    kkkkkkk`, { a: '#5d7fa8', b: '#8fb3cd', c: '#d8ecf0', p: '#a878c0', P: '#dcb0e0', g: '#3f7a5a', G: '#7ab877', k: '#3a4468' });
  // And one with a saint in it, who has turned a cask into two.
  lancet(ctx, 589, 104, HONEY, `
    ...k...
    ..kyk..
    .kyyyk.
    kyhhhyk
    kyhShyk
    yhSSShy
    yhkSkhy
    kySSSyk
    bkhhhkb
    bRkhkRb
    kRRyRRk
    RRRyRRR
    RrRyRrR
    SkRyRkS
    kbRyRbk
    bkRyRkb
    bbRyRbb
    gkRRRkg
    gkkkkkg
    wWwkwWw
    dddkddd
    wWwkwWw
    kkkkkkk`, { y: '#ffd968', r: '#a8343c', R: '#d9564a', h: '#7a4a34', S: '#f6d3aa', b: '#4a8ac0', g: '#4f9a6a', w: '#a8683a', W: '#d99a55', d: '#f0c04c', k: '#33304e' });

  // The corner is held up by a buttress, as it has been since the first builder left.
  masonry(ctx, 599, 112, 5, 36, HONEY_SHADE, 3);
  slab(ctx, HONEY[1], 599, 113, 2, 35);
  slab(ctx, HONEY[0], 598, 111, 6, 1);
  slab(ctx, HONEY[0], 598, 128, 7, 1);
  slab(ctx, HONEY_SHADE[1], 599, 129, 6, 19);
  slab(ctx, HONEY[1], 599, 129, 2, 19);

  porch(ctx);
  tower(ctx);
}

/** Two doors, side by side, so that nobody has to hold one open; steps up the one half of the gable and none up the other. */
function porch(ctx: Ctx): void {
  poly(ctx, 'rgba(48,34,78,0.3)', 585, 97, 589, 101, 589, 148, 585, 148);
  poly(ctx, 'rgba(48,34,78,0.34)', 573, 77, 589, 96, 585, 98);
  masonry(ctx, 559, 96, 13, 52, GRANITE, 21);
  masonry(ctx, 572, 96, 13, 52, HONEY, 23);
  for (let i = 0; i < 5; i++) {
    slab(ctx, GRANITE[1], 559 + i * 2.6, 93 - i * 4, 13 - i * 2.6, 4);
    slab(ctx, GRANITE[0], 558 + i * 2.6, 92 - i * 4, 4, 1);
    slab(ctx, GRANITE[3], 559 + i * 2.6, 93 - i * 4, 3, 1);
  }
  poly(ctx, HONEY[1], 572, 77, 586, 97, 572, 97);
  stroke(ctx, HONEY[3], 1, 572, 78, 585, 97);
  stroke(ctx, HONEY[0], 1, 572, 76, 586, 96);
  stroke(ctx, HONEY[0], 1, 572, 75, 587, 96);
  slab(ctx, HONEY[3], 585, 97, 3, 1);
  slab(ctx, GRANITE[0], 559, 96, 1, 52);
  slab(ctx, HONEY[2], 583, 98, 2, 50);
  // The cross both halves agreed on in the end, by putting a ring round it.
  picture(ctx, `
    ...ab...
    .aaabbb.
    .a.ab.d.
    aaaabbbd
    .a.ab.d.
    .bbbddd.
    ...ad...
    ...ad...
    ...ad...
    ..aabd..
    .aabbdd.`, { a: '#f6eed8', b: '#d8c9ae', d: '#9a8782' }, 568, 65);
  // A rose for the two of them.
  oval(ctx, HONEY[3], 572, 104, 8.5);
  oval(ctx, HONEY[0], 571.5, 103.5, 8);
  oval(ctx, GRANITE[3], 572, 104, 7);
  picture(ctx, `
    ....kkkk....
    ..kkbbrrkk..
    .kbbbkkrrrk.
    .kbkbkkrkrk.
    kbbbkyykrrrk
    kkkkyooykkkk
    kkkkyooykkkk
    kgggkyykpppk
    .kgkgkkpkpk.
    .kgggkkpppk.
    ..kkggppkk..
    ....kkkk....`, { k: '#33304e', b: '#6fa8d8', r: '#e0604c', g: '#63b07a', p: '#c98ad0', y: '#f0b84c', o: '#fff0b0' }, 566, 98);
  // The doorway, one ring of stone inside another.
  slab(ctx, GRANITE[3], 561, 117, 11, 31, [8, 0, 0, 0]);
  slab(ctx, HONEY[3], 572, 117, 11, 31, [0, 8, 0, 0]);
  slab(ctx, GRANITE[0], 562, 118, 10, 30, [8, 0, 0, 0]);
  slab(ctx, HONEY[0], 572, 118, 10, 30, [0, 8, 0, 0]);
  slab(ctx, '#4a3c50', 563, 120, 18, 28, [7, 7, 0, 0]);
  const door = (x: number, tone: readonly [string, string, string, string], left: boolean) => {
    slab(ctx, tone[1], x, 121, 8, 27, left ? [6, 0, 0, 0] : [0, 6, 0, 0]);
    for (const dx of [1, 4]) slab(ctx, tone[0], x + dx, left === (dx === 1) ? 125 : 122, 1, 22);
    for (const dx of [2, 5]) slab(ctx, tone[2], x + dx, left === (dx === 2) ? 125 : 122, 1, 25);
    // Straps, nails, and a ring to pull it by.
    for (const y of [127, 141]) {
      slab(ctx, tone[3], x, y, 8, 1);
      slab(ctx, '#c9a24a', x + (left ? 1 : 6), y, 1, 1);
      slab(ctx, '#c9a24a', x + 4, y, 1, 1);
    }
    slab(ctx, '#ffd968', x + (left ? 6 : 1), 134, 1, 2);
    slab(ctx, tone[3], x, 146, 8, 2);
  };
  door(563, ['#c56a56', '#a24d42', '#833a3a', '#4f2731'], true);
  door(573, ['#6fa3bd', '#47799a', '#365f80', '#263f5c'], false);
  slab(ctx, HONEY[2], 571, 119, 2, 29);
  slab(ctx, HONEY[0], 571, 119, 1, 29);
  // Steps, worn in two places.
  slab(ctx, GRANITE[0], 557, 146, 15, 1);
  slab(ctx, HONEY[0], 572, 146, 15, 1);
  slab(ctx, GRANITE[2], 557, 147, 15, 2);
  slab(ctx, HONEY[2], 572, 147, 15, 2);
  slab(ctx, '#8f7d7c', 557, 149, 30, 1);
}

function tower(ctx: Ctx): void {
  masonry(ctx, 520, 61, 16, 87, HONEY, 31);
  masonry(ctx, 536, 61, 8, 87, HONEY_SHADE, 33);
  slab(ctx, HONEY[0], 520, 61, 1, 87);
  slab(ctx, HONEY_SHADE[0], 536, 61, 1, 87);
  // Bigger stones at the corner, long and short by turns.
  for (let y = 66, i = 0; y < 140; y += 5, i++) {
    const w = i % 2 ? 3 : 5;
    slab(ctx, HONEY[0], 536 - w, y, w, 1);
    slab(ctx, HONEY[2], 536 - w, y + 4, w, 1);
    slab(ctx, HONEY[2], 535 - w, y, 1, 5);
    slab(ctx, HONEY_SHADE[0], 536, y, w - 1, 1);
    slab(ctx, HONEY_SHADE[3], 536, y + 4, w - 1, 1);
  }
  const ledge = (y: number, over: number, tall: number) => {
    slab(ctx, HONEY[0], 520 - over, y, 17 + over, 1);
    slab(ctx, HONEY_SHADE[0], 537, y, 7 + over, 1);
    slab(ctx, HONEY[2], 520 - over, y + 1, 17 + over, tall - 1);
    slab(ctx, HONEY_SHADE[2], 537, y + 1, 7 + over, tall - 1);
    slab(ctx, HONEY[3], 520, y + tall, 16, 1);
    slab(ctx, HONEY_SHADE[4], 536, y + tall, 8, 1);
  };
  ledge(88, 1, 2);
  ledge(110, 1, 2);
  // The foot of it, wider than the rest.
  slab(ctx, HONEY[2], 519, 139, 17, 9);
  slab(ctx, HONEY_SHADE[2], 536, 139, 9, 9);
  ledge(138, 1, 2);
  slab(ctx, HONEY[3], 518, 146, 18, 2);
  slab(ctx, HONEY_SHADE[3], 536, 146, 10, 2);

  // The bell, which they ring by turns: a rope to the left of it and a rope to the right.
  slab(ctx, HONEY[3], 525, 67, 13, 19, [6, 6, 0, 0]);
  slab(ctx, HONEY[0], 524, 68, 1, 18);
  slab(ctx, '#3a2c48', 526, 68, 11, 18, [5, 5, 0, 0]);
  slab(ctx, '#584868', 526, 78, 3, 8);
  slab(ctx, '#7a5238', 526, 71, 11, 2);
  slab(ctx, '#a87848', 526, 71, 11, 1);
  picture(ctx, `
    ...ykk...
    ..yYyoD..
    ..YYyoD..
    ..YyyoD..
    ..YyyoD..
    ..YyyoD..
    .YYyyooD.
    .YyyyooD.
    YooooooDD
    ...kk....
    ...yD....`, { Y: '#fff0a8', y: '#f0bc4c', o: '#c98a30', D: '#8a5628', k: '#4a3020' }, 527, 72);
  slab(ctx, '#d8c49a', 526, 80, 1, 6);
  slab(ctx, '#d8c49a', 536, 79, 1, 7);
  slab(ctx, HONEY[0], 524, 86, 14, 1);

  // A clock with a gold rim. The hands are right twice a day, and nobody is told when.
  oval(ctx, HONEY[3], 532, 100, 8.5);
  oval(ctx, '#8a5a30', 531.5, 99.5, 8);
  oval(ctx, '#f0c05c', 531, 99, 7.5);
  picture(ctx, `
    ....wwwww....
    ..wwwwkwwww..
    .wwwwwkwwwww.
    .wkwwwwwwwkw.
    wwwwwwkwwwwwg
    wwwwwwkwwwwwg
    kkwkwwkwwwwkk
    wwwwkkkwwwwwg
    wwwwwwwwwwwgg
    .wkwwwwwwwkg.
    .wwwwwkwwggg.
    ..wwwwkwggg..
    ....wgggg....`, { w: '#fff8e0', g: '#ddcfb4', k: '#3a3346' }, 525, 93);

  // A slit to look out of, and a lamp nobody has ever seen lit in daylight.
  slab(ctx, HONEY[3], 529, 117, 5, 13, [2, 2, 0, 0]);
  slab(ctx, '#3a2c48', 530, 118, 3, 12, [1.5, 1.5, 0, 0]);
  slab(ctx, HONEY[0], 528, 130, 7, 1);
  stroke(ctx, IVY[0], 1, 520, 146, 520, 126, 522, 119);
  for (const [x, y, r] of [[520, 122, 2.5], [519, 128, 3], [521, 134, 3.5], [519, 140, 4], [528, 145, 3.5], [522, 144, 4.5]]) clump(ctx, x, y, r, IVY, y, 0.9);

  // The steeple: eight sides, three of which can be seen.
  const spire = (from: number, to: number) => (y: number): [number, number] => {
    const k = (y - 32) / 27;
    const flare = y > 55 ? (y - 55) * 0.35 : 0;
    return [531 + (from + (from < 0 ? -flare : flare)) * k, 531 + (to + (to < 0 ? -flare : flare)) * k + 0.6];
  };
  slates(ctx, 33, 59, spire(-12.5, -6), SLATE, 41);
  slates(ctx, 33, 59, spire(-5.5, 5.5), ['#9893b0', '#7d7897', '#6a6585', '#544e6f', '#3b3551'], 43);
  slates(ctx, 33, 59, spire(5.5, 12.5), SLATE_SHADE, 45);
  stroke(ctx, '#c6c4d6', 1, 530, 35, 518, 58);
  stroke(ctx, SLATE[0], 1, 531, 37, 525.5, 58);
  stroke(ctx, SLATE[4], 1, 532, 37, 537, 58);
  // A little window under a little roof, for the bats.
  slab(ctx, HONEY[2], 528, 47, 7, 7);
  slab(ctx, HONEY[0], 528, 47, 1, 7);
  slab(ctx, '#3a2c48', 529, 48, 5, 6, [2, 2, 0, 0]);
  for (const y of [50, 52]) slab(ctx, '#7d7288', 529, y, 5, 1);
  stroke(ctx, SLATE[4], 1, 531, 43, 536, 48);
  stroke(ctx, SLATE[0], 1, 531, 42, 526, 47);
  slab(ctx, SLATE[1], 529, 46, 5, 1);
  slab(ctx, SLATE[1], 530, 45, 3, 1);
  slab(ctx, '#e8b84c', 530, 26, 2, 8);
  slab(ctx, '#fff0a8', 530, 26, 1, 8);
  slab(ctx, '#b98528', 529, 32, 4, 2);

  // The ledge at the foot of it, which is just wide enough for one man and his regrets.
  ledge(59, 2, 2);
  for (let x = 520; x < 543; x += 3) {
    slab(ctx, x < 536 ? HONEY[0] : HONEY_SHADE[1], x, 62, 1, 2);
    slab(ctx, x < 536 ? HONEY[3] : HONEY_SHADE[4], x + 1, 62, 2, 2);
  }
}

/** The butcher's, never open, with everything in it that meat would want except the meat. */
function stall(ctx: Ctx): void {
  slab(ctx, '#4a1d2b', 157, 106, 58, 42);
  // Tiles as far as the window, as clean as the day it closed.
  for (let x = 160; x < 198; x += 7) {
    slab(ctx, '#8f3a42', x, 145, 6, 2);
    slab(ctx, '#b05a58', x, 145, 6, 1);
  }
  slab(ctx, '#5e2230', 157, 147, 42, 1);

  // The window: a white wall behind, a rail, and what hung from it.
  slab(ctx, '#c99a4c', 158, 118, 41, 26);
  slab(ctx, '#7a4a30', 159, 119, 40, 25);
  slab(ctx, '#e3d9c6', 160, 119, 38, 24);
  for (let y = 124; y < 138; y += 4) slab(ctx, '#cdbfae', 160, y, 38, 1);
  for (let r = 0; r < 4; r++) for (let x = 163 + (r % 2) * 3; x < 198; x += 6) slab(ctx, '#cdbfae', x, 121 + r * 4, 1, 3);
  slab(ctx, '#a8979a', 160, 119, 38, 2);
  slab(ctx, '#c3b4ad', 160, 121, 38, 2);
  slab(ctx, '#6f7f8c', 160, 121, 38, 1);
  slab(ctx, '#dfe8ea', 160, 120, 38, 1);
  // Five hooks with nothing to do, and a spider who has seen a chance.
  for (const x of [163, 170, 177, 185, 193]) {
    picture(ctx, `
      .a.
      .b.
      .b.
      ..b
      a.b
      .b.`, { a: '#f2f6f6', b: '#5d6679' }, x - 1, 121);
  }
  slab(ctx, '#f7f5ee', 177, 127, 1, 4);
  picture(ctx, `
    k.k
    .k.
    k.k`, { k: '#4a3a44' }, 176, 130);
  // A glass shelf, two trays on it, and what each of them would have cost.
  slab(ctx, '#f4fbfa', 160, 133, 15, 1);
  slab(ctx, '#8fb0b4', 160, 134, 15, 1);
  for (const [x, long] of [[161, 3], [168, 2]]) {
    picture(ctx, `
      .WWWW.
      .WWWW.
      ..kk..
      SssssS
      .SSSS.`, { W: '#fffaf0', k: '#7a5a50', S: '#7c8a9a', s: '#e4ecee' }, x, 128);
    slab(ctx, '#c9453d', x + 1, 128, long, 1);
    slab(ctx, '#8a7a76', x + 2, 129, 2, 1);
  }
  slab(ctx, '#f7f3ea', 160, 139, 38, 1);
  slab(ctx, '#d5d3d8', 160, 140, 38, 2);
  slab(ctx, '#a39fb0', 160, 142, 38, 1);
  // One haggis and one botifarra, not speaking.
  picture(ctx, `
    ...kW..
    .hHhhg.
    hHhhhgG
    hhhhggG
    .gggGG.`, { k: '#5a3a34', W: '#fff6e6', h: '#a98a74', H: '#dcc0a4', g: '#84645e', G: '#5e4246' }, 160, 135);
  picture(ctx, `
    k.....k
    .WWWWW.
    WwwwwwS
    .SSSSS.`, { k: '#7a5a50', W: '#fff3e6', w: '#e6c2b0', S: '#a87c74' }, 168, 136);
  // And the plate, on its stand under the best of the light: a sprig of parsley, and the shape of a steak.
  picture(ctx, `
    .....ddddddd.....
    ...ddWWWWWWWdd...
    ..dWWWWWWWWWWWd..
    .dWWWppppWWWWWWd.
    .dWWp....pppWWWd.
    dWWp........pWWWd
    dWWp........pWWWd
    dWWWp.......pWWsd
    .dWWWpp....pWgsd.
    .dWWWWWppppWgGgd.
    ..dWWWWWWWWGgGd..
    ...ddsssssssdd...
    .....ddddddd.....`, { d: '#6f7f98', W: '#ffffff', s: '#cfd6e2', p: '#e58f88', g: '#6fbf52', G: '#2f7a3c' }, 179, 126);
  slab(ctx, '#f8dcd6', 184, 130, 2, 1);
  for (const [y, l, r] of [[130, 184, 187], [131, 183, 190], [132, 183, 190], [133, 184, 190], [134, 185, 188]]) slab(ctx, '#fbe9e2', l, y, r - l + 1, 1);
  slab(ctx, '#fffaf0', 183, 140, 9, 2);
  slab(ctx, '#c9453d', 184, 140, 5, 1);
  // The glass, seen at a slant.
  poly(ctx, 'rgba(255,255,255,0.2)', 171, 122, 176, 122, 163, 142, 160, 142, 160, 139);
  poly(ctx, 'rgba(255,255,255,0.2)', 179, 122, 181, 122, 168, 142, 166, 142);
  slab(ctx, '#e0b86a', 158, 143, 41, 1);

  // The door, its blind down as it always is.
  slab(ctx, '#33141f', 200, 116, 14, 32);
  slab(ctx, '#8a3440', 201, 118, 12, 30);
  slab(ctx, '#b4545a', 201, 118, 1, 30);
  slab(ctx, '#5a3a44', 203, 120, 8, 12);
  slab(ctx, '#e6d3a8', 203, 120, 8, 9);
  slab(ctx, '#c9b088', 203, 123, 8, 1);
  slab(ctx, '#c9b088', 203, 126, 8, 1);
  slab(ctx, '#fff6e6', 204, 125, 6, 4);
  slab(ctx, '#c9453d', 205, 126, 4, 1);
  slab(ctx, '#7a2f3a', 206, 129, 1, 2);
  slab(ctx, '#6f2835', 203, 136, 8, 8);
  slab(ctx, '#5a1f2c', 203, 136, 8, 1);
  slab(ctx, '#f0c04c', 211, 133, 1, 3);
  slab(ctx, '#d5c8b4', 200, 146, 14, 1);
  slab(ctx, '#a8998c', 200, 147, 14, 2);

  // The board over it, and the awning, which has shaded nobody since March.
  slab(ctx, '#e0b86a', 156, 105, 60, 1);
  slab(ctx, '#8a3440', 156, 106, 60, 7);
  slab(ctx, '#a84a50', 156, 106, 60, 1);
  slab(ctx, '#c99a4c', 156, 106, 1, 7);
  slab(ctx, '#7a4a30', 215, 106, 1, 7);
  words(ctx, signed('meat'), 186, 112, 5, '#fff3d0');
  for (let i = 0; i < 12; i++) {
    const [top, face, flap, edge] = i % 2 ? ['#fffaf0', '#f3e6d0', '#d8c6b8', '#a8929a'] : ['#ee7a62', '#d24c42', '#a83440', '#702438'];
    const x = 156 + i * 5;
    slab(ctx, face, x, 113, 5, 5);
    slab(ctx, top, x, 113, 5, 1);
    slab(ctx, top, x, 114, 1, 3);
    slab(ctx, flap, x, 118, 5, 2);
    slab(ctx, edge, x + 1, 120, 3, 1);
  }
  slab(ctx, 'rgba(60,30,60,0.4)', 160, 121, 38, 1);
}

/** The founders: a handshake, and what the other hands are doing. */
const FOUNDERS = `
  .....W................L.....
  ...lMLM............lLLMD....
  .lLMMMMDk.........lLMMMDk...
  lLMMMMMMDk........LMMMMMDk..
  .kDDDDDDk.........kDDDDDDk..
  ..MLLLMD..........DLLLLMk...
  ..MLkLLMl.........lMLkLLMk..
  ..MLLLLLLl.......lLLLLLLMk..
  ..DMLkkDk.........kkMLLMDk..
  ..MMMMMD..........DDDMMDk...
  ...DMMDk...........kDMDk....
  ..lLMMMMk.........lLMLLLDk..
  .lLMMMMMMk.......lLMklllkDk.
  .LMMMMMMMDk..LL.lLMMkLLLkDk.
  .LMDLMMMMMLLlLMLLMkklLLLkDk.
  .LMDLLMMMMMMLMMkkkllLLLMkDk.
  .LMMDDDMMDkkkkklllLLLLLkMDk.
  .LMMMMMMkklllllLLLLLMMMkDk..
  .kLMMMMkllLWLLLLLMMMkkkMDk..
  ..LMMMMkLLLWMMMMMkkkMMMMDk..
  ..kkkkkkMMMWkkkkkkkkkkkkkk..
  .lMDkkkkkkkkMLLLklLMMMMMDk..
  .LMDklllllkMMMMMLkMMMkMMDk..
  lLDLkLMMMDkDDMMMMLkMDkMMDk..
  LMDLkLMMMDkkkDDMMMLkDkMMDk..
  kkDkkLDDDDkk.kkDMMlLkkMMDk..
  ..LLDkkkkkk....kDlMMLkMMDk..
  ..kkk..kkkk.....kkkkkkkMDk..
  ..LMD..LMDk.....klllllkMDk..
  .lLMD.lLMDk.....kLDDDDkMDk..
  .kkkk.kkkkk.....kkkkkkkkkk..`;
const BRONZE = { W: '#ffffff', l: '#c9e6c4', L: '#93c7aa', M: '#64a08c', D: '#437a74', k: '#2c5156' };

function fountain(ctx: Ctx): void {
  // A ring of setts round it, and its own shade.
  oval(ctx, '#b09a86', 282, 147, 44, 9);
  oval(ctx, '#c4b094', 281, 146.5, 42, 8);
  for (let i = 0; i < 26; i++) {
    const a = 0.12 + (i / 25) * 2.9;
    slab(ctx, '#a08a7c', 281 + Math.cos(a) * 41, 146.5 + Math.sin(a) * 7.4, 2, 1);
  }
  oval(ctx, 'rgba(52,34,70,0.34)', 287, 149, 36, 6);

  // The basin: a lip, panels, a foot.
  oval(ctx, HONEY[3], 281, 145, 33, 6);
  slab(ctx, HONEY[2], 249, 138, 64, 6);
  oval(ctx, HONEY[2], 281, 144, 32, 5.5);
  for (let i = 0; i < 9; i++) {
    const a = Math.PI - ((i + 0.5) / 9) * Math.PI;
    const b = a - Math.PI / 9;
    const [x0, x1] = [281 + Math.cos(a + Math.PI / 18) * 32, 281 + Math.cos(b + Math.PI / 18) * 32];
    const y = 140 + Math.sin(a) * 5.6;
    const tone = i < 3 ? [HONEY[0], HONEY[1]] : i < 6 ? [HONEY[1], HONEY[2]] : [HONEY_SHADE[0], HONEY_SHADE[1]];
    slab(ctx, tone[1], x0 + 1, y, Math.max(1, x1 - x0 - 1), 5);
    slab(ctx, tone[0], x0 + 1, y, Math.max(1, x1 - x0 - 1), 1);
    slab(ctx, HONEY[3], x1, y - 1, 1, 7);
  }
  oval(ctx, HONEY[3], 281, 139, 33, 6.5);
  oval(ctx, HONEY[0], 281, 138, 33, 6.5);
  oval(ctx, HONEY[2], 281.5, 138.5, 31, 5.4);
  oval(ctx, HONEY[4], 281, 138, 30, 5);
  // Water, and at the bottom of it a pound.
  oval(ctx, '#2f7f98', 281, 138.5, 30, 4.4);
  oval(ctx, '#4fa8b8', 279, 139, 26, 3.2);
  slab(ctx, '#2c6c88', 270, 136, 24, 3);
  for (const [x, y, w] of [[256, 138, 9], [262, 140, 6], [296, 137, 8], [291, 141, 9], [276, 141, 5]]) slab(ctx, '#a8e0e0', x, y, w, 1);
  slab(ctx, '#e8b23f', 302, 139, 2, 1);
  slab(ctx, '#fff0a8', 302, 139, 1, 1);

  // The pedestal, with a mouth on either side of it for the water.
  slab(ctx, HONEY_SHADE[1], 273, 113, 16, 25);
  slab(ctx, HONEY[1], 273, 113, 10, 25);
  slab(ctx, HONEY[0], 273, 113, 1, 25);
  slab(ctx, HONEY[2], 283, 113, 1, 25);
  slab(ctx, HONEY[3], 273, 113, 16, 1);
  slab(ctx, HONEY[0], 270, 110, 14, 1);
  slab(ctx, HONEY_SHADE[0], 284, 110, 8, 1);
  slab(ctx, HONEY[2], 270, 111, 14, 2);
  slab(ctx, HONEY_SHADE[2], 284, 111, 8, 2);
  slab(ctx, HONEY[0], 272, 133, 11, 1);
  slab(ctx, HONEY[2], 272, 134, 11, 4);
  slab(ctx, HONEY_SHADE[2], 283, 134, 7, 4);
  slab(ctx, '#7d8f7a', 273, 136, 16, 1);
  slab(ctx, '#5a4a3a', 276, 118, 10, 7);
  slab(ctx, '#c99a4c', 276, 118, 9, 6);
  slab(ctx, '#f0cc80', 276, 118, 9, 1);
  slab(ctx, '#7a5230', 278, 120, 5, 1);
  slab(ctx, '#7a5230', 277, 122, 7, 1);
  slab(ctx, HONEY[3], 270, 118, 3, 3);
  slab(ctx, HONEY[0], 270, 118, 3, 1);
  slab(ctx, HONEY_SHADE[3], 289, 118, 3, 3);
  slab(ctx, HONEY_SHADE[0], 289, 118, 3, 1);
  picture(ctx, FOUNDERS, BRONZE, 267, 79);
}

/** A bench with cast-iron ends, painted by the parish whenever the parish has paint. */
function bench(ctx: Ctx, x: number, y: number): void {
  oval(ctx, 'rgba(52,34,70,0.26)', x + 2, y, 14, 2);
  for (const dx of [-11, 10]) {
    slab(ctx, '#33303f', x + dx, y - 12, 1, 12);
    slab(ctx, '#33303f', x + dx - 1, y - 7, 3, 1);
    slab(ctx, '#33303f', x + dx - 1, y - 1, 3, 1);
  }
  for (const [dy, tall] of [[-13, 3], [-9, 2]]) {
    slab(ctx, '#4f8562', x - 12, y + dy, 24, tall);
    slab(ctx, '#9cc98a', x - 12, y + dy, 23, 1);
    slab(ctx, '#2f5c50', x + 11, y + dy, 1, tall);
  }
  slab(ctx, '#86b87c', x - 13, y - 6, 26, 1);
  slab(ctx, '#4f8562', x - 13, y - 5, 26, 1);
  slab(ctx, '#2f5c50', x - 13, y - 4, 26, 1);
}

/** The churchyard wall, for the cat, with orange trees that have never seen an orange, and the gate to Can MacPuig. */
function yard(ctx: Ctx): void {
  cypress(ctx, 611, 122, 46, 3);
  cypress(ctx, 620, 122, 36, 5);
  cypress(ctx, 681, 122, 40, 9);
  orangeTree(ctx, 635, 120, 4);
  orangeTree(ctx, 663, 121, 9, 1.1);
  // Whoever is under there is out of it, and has the best of the view.
  picture(ctx, `
    ...ab....
    .aabbbd..
    .a.ab.d..
    aaabbbdd.
    .a.ab.d..
    .bbbddd..
    ...bd....
    ...bd....
    ...bd....`, { a: '#d5d3cc', b: '#aeaab0', d: '#7d7788' }, 645, 109);
  slab(ctx, '#8d8793', 676, 112, 6, 6, [3, 3, 0, 0]);
  slab(ctx, '#c3bfb8', 676, 113, 2, 5);
  masonry(ctx, 602, 120, 87, 28, HONEY, 51, 5);
  slab(ctx, HONEY[2], 602, 121, 87, 2);
  slab(ctx, HONEY[3], 602, 121, 87, 1);
  for (let x = 600, i = 0; x < 689; i++) {
    const w = Math.min(9 + Math.floor(hash01(i, 55) * 5), 689 - x);
    slab(ctx, HONEY[1], x, 118, w, 3);
    slab(ctx, HONEY[0], x, 118, w - 1, 1);
    slab(ctx, HONEY[3], x + w - 1, 118, 1, 3);
    x += w;
  }
  slab(ctx, 'rgba(52,34,70,0.24)', 602, 121, 7, 27);
  slab(ctx, HONEY[2], 602, 145, 87, 3);
  creeper(ctx, 655, 117, 30, 20, 21);
  creeper(ctx, 610, 117, 12, 12, 23);
  // Moss, and a snail with nowhere to be.
  for (const [x, w] of [[618, 9], [637, 14], [672, 11]]) {
    slab(ctx, '#7d9a62', x, 146, w, 2);
    slab(ctx, '#a5bd78', x + 1, 145, w * 0.5, 1);
  }
  picture(ctx, `
    ..aab..
    .abab.k
    .aabbss
    sssssS.`, { a: '#e0a868', b: '#a86a48', s: '#d8c49a', S: '#a88f78', k: '#5a4a4a' }, 653, 141);

  // The wall on the other side of the gate, and a tree that has heard about the soup.
  const bark = ['#332b40', '#5d4e62', '#8d7b88'];
  stroke(ctx, bark[0], 5, 738, 128, 737, 104, 733, 92);
  stroke(ctx, bark[0], 3, 733, 94, 726, 84, 727, 74);
  stroke(ctx, bark[0], 3, 736, 100, 743, 88, 741, 76);
  stroke(ctx, bark[0], 2, 728, 85, 720, 80);
  stroke(ctx, bark[0], 1, 727, 76, 723, 68, 724, 63);
  stroke(ctx, bark[0], 1, 741, 78, 746, 68, 745, 62);
  stroke(ctx, bark[0], 1, 742, 84, 749, 79);
  stroke(ctx, bark[0], 1, 727, 78, 732, 70, 731, 66);
  stroke(ctx, bark[1], 1, 736, 128, 735, 104, 731, 93, 725, 84);
  stroke(ctx, bark[2], 1, 735, 126, 735, 112);
  slab(ctx, '#1f1a2a', 735, 104, 3, 5);
  slab(ctx, bark[2], 734, 103, 4, 1);
  picture(ctx, `
    ..kk..
    ykkwk.
    .kkkkk
    ..kkkkk
    ...k.k.`, { k: '#2a2338', w: '#fff8e0', y: '#e0a03c' }, 717, 75);
  masonry(ctx, 723, 125, 27, 23, HONEY, 57, 5);
  slab(ctx, HONEY[3], 723, 126, 27, 1);
  slab(ctx, HONEY[1], 723, 123, 27, 3);
  slab(ctx, HONEY[0], 723, 123, 27, 1);
  slab(ctx, HONEY[2], 723, 145, 27, 3);

  // The gate.
  const iron = ['#241d30', '#5f5670'];
  for (let i = 0; i < 7; i++) {
    const x = 696 + i * 3;
    const top = 122 - Math.round(Math.sin((i / 6) * Math.PI) * 6);
    slab(ctx, iron[0], x, top, 1, 149 - top);
    slab(ctx, iron[1], x, top + 3, 1, 5);
    slab(ctx, iron[0], x - 1, top + 1, 3, 1);
  }
  slab(ctx, iron[0], 695, 126, 22, 1);
  slab(ctx, iron[0], 695, 145, 22, 1);
  slab(ctx, iron[1], 695, 125, 22, 1);
  for (const [x, turn] of [[689, 1], [717, 0]]) {
    slab(ctx, GRANITE[3], x, 113, 7, 36);
    slab(ctx, GRANITE[1], x, 113, 5, 36);
    slab(ctx, GRANITE[0], x, 113, 1, 36);
    for (let y = 117; y < 146; y += 6) {
      slab(ctx, GRANITE[3], x, y, 7, 1);
      slab(ctx, GRANITE[0], x, y + 1, 4, 1);
    }
    slab(ctx, GRANITE[0], x - 1, 111, 9, 1);
    slab(ctx, GRANITE[2], x - 1, 112, 9, 1);
    slab(ctx, GRANITE[4], x, 113, 7, 1);
    slab(ctx, GRANITE[3], x - 1, 146, 9, 3);
    slab(ctx, GRANITE[1], x - 1, 146, 6, 1);
    // An owl on each, neither of them asleep.
    picture(ctx, turn ? `
      .a...b.
      .aabbb.
      aykbykd
      aaobbbd
      aabbbdd
      aabbbdd
      .abbdd.
      .kk.kk.` : `
      .a...b.
      .abbbb.
      aykaykd
      aabbobd
      aabbbdd
      aabbbdd
      .abbdd.
      .kk.kk.`, { a: '#e2e0d4', b: '#b4b0ae', d: '#837d88', y: '#f0c04c', k: '#33303f', o: '#c98a48' }, x, 103);
  }
  // A notice, for those who can read, and a bowl for those who cannot.
  slab(ctx, iron[0], 702, 126, 1, 5);
  slab(ctx, iron[0], 711, 126, 1, 5);
  slab(ctx, '#6a4636', 699, 130, 16, 9);
  slab(ctx, '#fdf3d6', 700, 131, 14, 7);
  slab(ctx, '#ffffff', 700, 131, 14, 1);
  picture(ctx, `
    .s..s........
    s..s...rrrrr.
    ..s..s.......
    bbbbbb.kkkkk.
    .bbbb........
    ..bb...kkk...`, { s: '#9a8f9c', b: '#c9453d', r: '#c9453d', k: '#7a5a4a' }, 701, 131);
}

/** The floor: flagstones, a compass nobody follows, and a chalk line down the middle. */
function floor(ctx: Ctx): void {
  const rows = [[148, 3], [151, 4], [155, 5], [160, 6], [166, 7], [173, 8]];
  const bare = ['#c3b094', '#c9b698', '#cdb999', '#c8b293', '#bfa88c', '#b39b84'];
  const lit = ['#d3c2a3', '#dccba9', '#e2d1ad', '#dcc9a5', '#d2bd9c', '#c6af94'];
  const low = ['#b5a08a', '#b9a58b', '#bba58a', '#b49d85', '#a98f7d', '#9b8277'];
  const worn = ['#bda990', '#c2ae92', '#c5b093', '#c1aa8d', '#b7a085', '#ab937e'];
  rows.forEach(([y, tall], r) => {
    slab(ctx, bare[r], 0, y, WIDE, tall);
    const long = 15 + r * 4;
    for (let x = -hash01(r, 61) * long, i = 0; x < WIDE; i++) {
      const w = Math.round(long * (0.75 + hash01(i * 7 + r, 63) * 0.6));
      const group = hash01(Math.floor(x / 46) + r * 13, 65);
      if (group > 0.68) slab(ctx, lit[r], x, y, w - 1, group > 0.85 ? tall - 1 : 1);
      else if (group < 0.2) slab(ctx, worn[r], x, y, w - 1, tall - 1);
      else if (i % 3 === 0) slab(ctx, lit[r], x, y, w * 0.4, 1);
      x += w;
      stroke(ctx, low[r], 1, x - 1, y, x - 1 + (x - WIDE / 2) * 0.004, y + tall - 1);
    }
    slab(ctx, low[r], 0, y + tall - 1, WIDE, 1);
  });
  // The shade at the foot of the houses, and what grows in it.
  slab(ctx, 'rgba(70,46,84,0.26)', 0, 148, 602, 1);
  slab(ctx, 'rgba(70,46,84,0.12)', 0, 149, 602, 1);
  for (const [x, y] of [[68, 150], [228, 150], [386, 150], [468, 150], [604, 150], [668, 151], [733, 151]]) {
    picture(ctx, `
      .l..d..
      dld.dl.
      .dlld..`, { l: '#8fae62', d: '#5f8652' }, x, y - 3);
  }
  // A compass let into the stones, with a north for each half.
  const [cx, cy] = [447, 164];
  oval(ctx, '#b09a86', cx, cy, 21, 6);
  oval(ctx, '#d3c2a3', cx, cy, 19.5, 5);
  poly(ctx, '#8d7f8e', cx - 10, cy - 3, cx + 2, cy, cx + 10, cy + 3, cx - 2, cy);
  poly(ctx, '#8d7f8e', cx + 10, cy - 3, cx + 2, cy, cx - 10, cy + 3, cx - 2, cy);
  poly(ctx, '#e8dabb', cx - 18, cy, cx, cy - 1.5, cx + 18, cy);
  poly(ctx, '#9a7a72', cx - 18, cy, cx + 18, cy, cx, cy + 2);
  poly(ctx, '#e8dabb', cx, cy - 5, cx, cy + 5, cx - 3, cy);
  poly(ctx, '#9a7a72', cx, cy - 5, cx + 3, cy, cx, cy + 5);
  for (const dy of [-5, 3]) slab(ctx, '#c05a4c', cx - 1, cy + dy, 2, 2);
  // Chalk down the middle, gone over every August.
  for (let i = 0; i < 6; i++) slab(ctx, '#f6f0e2', 392 + i, 150 + i * 5, 2, 3);
  // Confetti from yesterday, and from the hundred years before it, swept into heaps by nobody.
  const paint = ['#d9544a', '#f0c04c', '#4f8ab8', '#fbf4e4', '#5fa468'];
  for (const [x, y, n] of [[84, 158, 8], [112, 152, 7], [168, 163, 6], [246, 157, 7], [327, 160, 8], [398, 170, 6], [496, 156, 8], [540, 168, 5], [610, 162, 6]]) {
    for (let i = 0; i < n; i++) slab(ctx, paint[(i + n + x) % 5], x + hash01(i, x) * 17, y + hash01(i, x + 1) * 7, 1 + (i % 2), 1);
  }
}

/** The way down to the harbour, and as much of it as there is to see. */
function archway(ctx: Ctx): void {
  masonry(ctx, 0, 84, 46, 64, HONEY, 71, 5);
  slab(ctx, HONEY[2], 43, 84, 3, 64);
  slab(ctx, HONEY[3], 45, 84, 1, 64);
  tiles(ctx, 77, 82, y => [0, 45 + (y - 77) * 0.6], CLAY, 3);
  slab(ctx, '#f0ac78', 0, 77, 45, 1);
  slab(ctx, CLAY[4], 0, 82, 48, 1);
  slab(ctx, HONEY[3], 0, 83, 46, 2);
  // Wedges of stone round the opening.
  oval(ctx, HONEY[3], 23.5, 110, 20, 20);
  for (let i = 0; i < 9; i++) {
    const [a, b] = [Math.PI + (i * Math.PI) / 9 + 0.05, Math.PI + ((i + 1) * Math.PI) / 9 - 0.03];
    const c = i < 4 ? HONEY[0] : i < 6 ? HONEY[1] : HONEY[2];
    poly(ctx, c, 23.5 + Math.cos(a) * 14, 110 + Math.sin(a) * 14, 23.5 + Math.cos(a) * 19, 110 + Math.sin(a) * 19, 23.5 + Math.cos(b) * 19, 110 + Math.sin(b) * 19, 23.5 + Math.cos(b) * 14, 110 + Math.sin(b) * 14);
  }
  masonry(ctx, 0, 110, 9, 38, HONEY, 73, 5);
  masonry(ctx, 38, 110, 8, 38, HONEY, 75, 5);
  slab(ctx, HONEY[2], 44, 110, 2, 38);
  // Through it: sky, a headland, the water, a boat with nothing to do.
  const half = (y: number) => (y >= 109 ? 14.5 : Math.sqrt(Math.max(0, 14.5 ** 2 - (109.5 - y - 0.5) ** 2)));
  for (let y = 95; y < 110; y++) slab(ctx, y < 107 ? '#8fcfe0' : '#b5e0e4', Math.round(23.5 - half(y)), y, Math.round(23.5 + half(y)) - Math.round(23.5 - half(y)), 1);
  slab(ctx, '#b5e0e4', 9, 110, 29, 2);
  slab(ctx, '#e0efe0', 9, 112, 29, 3);
  poly(ctx, '#8fb0b8', 9, 116, 9, 110, 15, 108, 21, 112, 27, 113, 30, 116);
  slab(ctx, '#3f93b0', 9, 116, 29, 16);
  slab(ctx, '#5fb0c0', 9, 122, 29, 4);
  slab(ctx, '#7fc8cc', 9, 126, 29, 5);
  for (const [x, y, w] of [[12, 118, 5], [27, 119, 7], [13, 125, 4], [31, 126, 5], [22, 128, 6]]) slab(ctx, '#d8f2ee', x, y, w, 1);
  picture(ctx, `
    .......k........
    ......wk........
    .....wwkW.......
    ....wwwkWW......
    ...wwwwkWWW.....
    ..wwwwwkWWWW....
    .......k........
    rRRRRRRRRRRRRrrr
    .mrrrrrrrrrrrm..
    ..mmmmmmmmmmm...`, { k: '#6a4a3c', w: '#fffaf0', W: '#dfd3cf', r: '#b8433f', R: '#e8705a', m: '#7a2f42' }, 17, 111);
  slab(ctx, 'rgba(28,80,110,0.35)', 19, 121, 12, 1);
  // Roofs, a long way down, and the steps to them.
  slab(ctx, '#c26c4a', 9, 128, 9, 3);
  slab(ctx, '#e39a6c', 9, 128, 8, 1);
  slab(ctx, '#ead9b8', 9, 131, 7, 3);
  for (let i = 0; i < 5; i++) {
    const y = 133 + i * 3;
    slab(ctx, HONEY[2], 9, y, 29, 3);
    slab(ctx, HONEY[0], 9, y, 29, 1);
    slab(ctx, HONEY[3], 9, y + 2, 29, 1);
  }
  for (const x of [17, 27]) slab(ctx, HONEY[2], x, 133, 5, 1);
  // The thickness of the wall: dark to the left, and to the right the sun gets in.
  for (let y = 95; y < GROUND; y++) {
    const [l, e] = [Math.round(23.5 - half(y)), Math.round(23.5 + half(y))];
    const [il, ie] = y < 97 ? [e, e] : [Math.round(24 - half(y - 2) * 0.82), Math.round(23.5 + half(y - 2) * 0.88)];
    slab(ctx, HONEY_SHADE[3], l, y, Math.max(1, il - l), 1);
    slab(ctx, HONEY_SHADE[4], l, y, 1, 1);
    if (e > ie) slab(ctx, y > 103 ? HONEY[0] : HONEY[3], ie, y, e - ie, 1);
    if (y > 98) slab(ctx, HONEY[3], ie, y, 1, 1);
  }
  // A rail, polished by a century of people on their way to the pub.
  stroke(ctx, '#33303f', 1, 33, 124, 33, 136);
  stroke(ctx, '#33303f', 1, 29, 122, 35, 130);
  slab(ctx, '#23486a', 12, 86, 22, 8);
  slab(ctx, '#3f7aa8', 13, 87, 20, 6);
  slab(ctx, '#8fc0dc', 13, 87, 20, 1);
  words(ctx, '↓ 104', 23, 93, 5, '#ffffff');
  creeper(ctx, 35, 76, 13, 34, 81, ['#c9488f', '#f08abf']);
  creeper(ctx, 0, 76, 10, 22, 83, ['#c9488f', '#f08abf']);
}

function houses(ctx: Ctx): void {
  // Houses all round, no two of a mind.
  front(ctx, 88, 296, 98, 122, { wall: '#c9d8c0', roof: '#8a4a40', seed: 3, rows: 2, cols: 3, door: '#7a3f35', shutters: '#4f6f96', chimney: true });
  front(ctx, 186, 296, 122, 146, { wall: '#f0c9a0', roof: '#a5523f', seed: 17, rows: 3, cols: 3, shutters: '#5f7f52' });
  front(ctx, 308, 296, 128, 132, { wall: '#efe0c4', roof: '#a5523f', seed: 71, rows: 2, cols: 3, shutters: '#7a2f3a', chimney: true });
  front(ctx, 436, 296, 96, 138, { wall: '#d9c7dc', roof: '#6b6474', steps: true, seed: 23, rows: 3, cols: 2, door: '#3f7a5a', chimney: true });
  front(ctx, 532, 296, 118, 118, { wall: '#f4efe2', roof: '#a5523f', seed: 29, rows: 2, cols: 3, door: '#c9453d', shutters: '#3f6f96' });
  front(ctx, 650, 296, 104, 150, { wall: '#e9a894', roof: '#8a4a40', seed: 37, rows: 3, cols: 3, shutters: '#fdf3d6', chimney: true });
  front(ctx, 754, 296, 112, 126, { wall: '#efd291', roof: '#6b6474', steps: true, seed: 43, rows: 2, cols: 3, door: '#4f6f96', chimney: true });
  front(ctx, 866, 296, 100, 112, { wall: '#bcd3cd', roof: '#a5523f', seed: 53, rows: 2, cols: 2, shutters: '#7a2f3a' });
  front(ctx, 966, 296, 74, 98, { wall: '#f1e6cf', roof: '#8a4a40', seed: 61, rows: 2, cols: 2, door: '#5f7f52' });
}

export function square(ctx: Ctx): void {
  at(ctx, 0, 0, PIXEL, () => hill(ctx));
  houses(ctx);
  at(ctx, 0, 0, PIXEL, () => {
    // Whoever is taller keeps the sun off whoever is next.
    for (const [x, top] of [[154, 84], [266, 91], [377, 87], [433, 94], [483, 101]]) slab(ctx, 'rgba(52,34,78,0.2)', x, top, 4, GROUND - top);
    stall(ctx);
    church(ctx);
    yard(ctx);
    floor(ctx);
    fountain(ctx);
  });
  for (const x of [282, 470, 1008]) lamp(ctx, x, 302);
  at(ctx, 0, 0, PIXEL, () => {
    archway(ctx);
    bench(ctx, 320, 152);
    bench(ctx, 625, 153);
  });
}

const small = (...draw: ((ctx: Ctx) => void)[]) => (ctx: Ctx): void => at(ctx, 0, 0, PIXEL, () => draw.forEach(d => d(ctx)));
/** The same for the fog, which leaves out the floor. */
export const squareShapes: Shapes = {
  back: [
    ['far', small(hill)],
    ['mid', ctx => {
      houses(ctx);
      small(stall, yard, archway)(ctx);
    }],
    ['near', ctx => {
      small(fountain, c => bench(c, 320, 152), c => bench(c, 625, 153))(ctx);
      for (const x of [282, 470, 1008]) lamp(ctx, x, 302);
    }]
  ],
  lost: [['mid', small(church)]]
};

/** The banner, on two ropes, in folds that go along it with the wind. */
export function streamer(ctx: Ctx, text: string, t: number, wind: boolean): void {
  at(ctx, 0, 0, PIXEL, () => {
    const sag = (Math.sin(t * 1.1) * 1.4 + (wind ? Math.sin(t * 6) * 3 : 0)) / PIXEL;
    const [much, pace] = wind ? [1.6, 7] : [0.7, 1.6];
    const down = (x: number) => (3 + sag) * Math.sin(((x - 235) / 110) * Math.PI) + Math.sin(x * 0.16 - t * pace) * much * Math.min(1, (x - 233) / 14, (347 - x) / 14);
    stroke(ctx, '#5a4650', 1, 206, 66, 220, 57, 235, 51);
    stroke(ctx, '#5a4650', 1, 345, 51, 352, 55);
    stroke(ctx, '#5a4650', 1, 235, 62, 224, 67);
    for (let x = 235; x < 345; x += 2) {
      const y = 50 + down(x);
      const fold = down(x + 2) - down(x - 2) + (x < 239 || x > 341 ? 0.6 : 0);
      const [cloth, edge] = fold < -0.28 ? ['#fffbf0', '#ec6a58'] : fold > 0.34 ? ['#ead6ba', '#ae3440'] : ['#fcf0d6', '#d64c44'];
      // Cloth to spare over the letters, or an accent goes into the hem as it waves.
      slab(ctx, edge, x, y - 2, 2, 15);
      slab(ctx, cloth, x, y, 2, 11);
      slab(ctx, edge, x + (x % 4 ? 0 : 1), y + 13, 1, 1);
    }
    words(ctx, text, 290, 50 + down(290) + 9, 5, '#7a2f3a');
  });
}

/** The water, which comes out of the pedestal on both sides and goes round again. */
const LION = '.mMMm. mMyyMm mMkykM MyyyyM .MyoM. ..kk..';
/** Four lions, whom it has been asked of since 1974. Until somebody has seen to it, `runs` is false, and what comes out is a cough. */
export function spouts(ctx: Ctx, t: number, runs: boolean): void {
  const bronze = { m: '#8fc0a4', M: '#4f8a78', y: '#6fa890', o: '#3a6a60', k: '#24343c' };
  for (const x of [540, 576]) picture(ctx, LION, bronze, x - 6, 232);
  for (const x of [553, 563]) picture(ctx, LION, bronze, x - 6, 250);
  if (!runs) {
    // One at a time, one drop each.
    for (const [i, x, y] of [[0, 539, 244], [1, 552, 262], [2, 562, 262], [3, 575, 244]] as const) {
      const k = (t * 0.35 + i * 0.25) % 1;
      if (k < 0.5) slab(ctx, '#a9e2ee', x, y + Math.round(k * k * 60) * 2, 2, 4);
    }
    return;
  }
  // The two in front, straight down.
  for (const x of [552, 562]) for (let i = 0; i < 11; i++) slab(ctx, ['#ffffff', '#c4ecf2', '#8ed0dc'][((i - Math.floor(t * 22)) % 3 + 3) % 3], x, 262 + i * 2, i > 7 ? 4 : 2, 2);
  at(ctx, 0, 0, PIXEL, () => {
    for (const s of [-1, 1]) {
      const from = s < 0 ? 270 : 292;
      const reach = (k: number): readonly [number, number] => [from + s * k * 16, 120 - Math.sin(Math.min(1, k * 1.5) * Math.PI) * 3 + k * k * 18];
      for (let i = 0; i < 26; i++) {
        const [x, y] = reach(i / 25);
        const lump = Math.floor(i - t * 26) & 7;
        slab(ctx, lump < 2 ? '#ffffff' : lump < 5 ? '#c4ecf2' : '#8ed0dc', x, y, i > 17 ? 2 : 1, 2);
      }
      // Where it lands: a ring going out, and drops that think better of it.
      const [x, y] = reach(1);
      const ring = (t * 1.6 + (s > 0 ? 0.5 : 0)) % 1;
      slab(ctx, '#c4ecf2', x - 2 - ring * 5, y + 1, 2, 1);
      slab(ctx, '#c4ecf2', x + 2 + ring * 5, y + 1, 2, 1);
      slab(ctx, '#ffffff', x - 2, y, 5, 1);
      for (let i = 0; i < 3; i++) {
        const k = (t * 2.2 + i / 3) % 1;
        slab(ctx, '#eafafc', x + (i - 1) * (1 + k * 3), y - Math.sin(k * Math.PI) * 4, 1, 1);
      }
    }
  });
}

/** What comes out of the fountain when a man goes into it: `k` is seconds since. */
export function splashed(ctx: Ctx, k: number): void {
  const [x, y] = [SPLASH[0] / PIXEL, SPLASH[1] / PIXEL - 7];
  at(ctx, 0, 0, PIXEL, () => {
    // First a wall of it, standing up on both sides of where he went in.
    if (k < 0.45) {
      const tall = 34 * Math.sin(Math.min(1, k / 0.45 + 0.25) * Math.PI);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const [from, lean, high] = [x + 14 + side * (5 + i * 5), side * (4 + i * 5), tall * (1 - i * 0.2)];
          poly(ctx, i % 2 ? '#8fd0de' : '#c4ecf2', from - 3, y + 2, from + lean, y - high, from + 4, y + 2);
          poly(ctx, '#ffffff', from - 1, y - high * 0.3, from + lean, y - high, from + 1, y - high * 0.3);
        }
      }
    }
    for (let i = 0; i < 44; i++) {
      const away = (hash01(i, 91) - 0.5) * 110 + 8;
      const up = (34 + hash01(i, 93) * 62) * k - 75 * k * k;
      const r = Math.max(1, Math.round((i % 4 ? 3 : 4) * (1.25 - k)));
      const [dx, dy] = [x + away * k, y - up];
      slab(ctx, '#7cc4d4', dx, dy, r, r + 1);
      slab(ctx, i % 3 ? '#d6f2f6' : '#ffffff', dx, dy, Math.max(1, r - 1), Math.max(1, r - 1));
    }
  });
}

/** Seconds he is head down in it, and seconds until he is dry. */
export const DOWNPOUR = 1.2;
export const DRIES = 26;

/** The water round a man who has gone into it head first, over as much of him as is under it: `k` is seconds since. */
export function churned(ctx: Ctx, k: number): void {
  const [x, y] = [SPLASH[0] / PIXEL + 15, SPLASH[1] / PIXEL - 6];
  const wide = Math.min(6, Math.round(k * 7));
  at(ctx, 0, 0, PIXEL, () => {
    slab(ctx, '#a8e0e0', x - 11, y, 23, 1);
    slab(ctx, '#4fa8b8', x - 10, y + 1, 21, 1);
    for (const [dx, w] of [[-13 - wide, 6], [-9, 5], [-1, 4], [6, 5], [9 + wide, 6]]) slab(ctx, '#ffffff', x + dx, y - (Math.abs(dx) < 10 ? 1 : 0), w, 1);
  });
}

/** What he has brought out with him, on the stones, going from the edges in. */
export function puddle(ctx: Ctx, k: number): void {
  const [x, y] = [DRIPPING[0] / PIXEL, DRIPPING[1] / PIXEL];
  const r = Math.min(1, 0.5 + k) * Math.min(1, (DRIES - DOWNPOUR - k) / 8);
  if (r <= 0.1) return;
  at(ctx, 0, 0, PIXEL, () => {
    for (const [color, dx, dy, rx, ry] of [['#6c6a78', 0, 0, 21, 5], ['#6c6a78', 17, 2, 9, 3], ['#8fb6c8', 0, 0, 19, 4], ['#8fb6c8', 17, 2, 7, 2], ['#c8e6ee', -5, -1, 10, 1.4]] as const) oval(ctx, color, x + dx * r, y + dy, rx * r, ry * r);
    // Between here and the fountain, where he climbed out.
    for (const [dx, dy] of [[28, -3], [33, -6], [-25, 3]]) if (r > 0.7) oval(ctx, '#8fb6c8', x + dx, y + dy, 3, 1);
  });
}

/** Drops off a man who is drying: from his hair, his elbows and the hem of his shirt. */
export function drip(ctx: Ctx, x: number, y: number, t: number): void {
  at(ctx, 0, 0, PIXEL, () => {
    [[-8, 46, 0], [8, 44, 0.4], [-10, 28, 0.7], [9, 29, 0.15], [0, 22, 0.55]].forEach(([dx, high, off]) => {
      const k = (t * 1.1 + off) % 1;
      const fall = Math.max(0, k - 0.35) / 0.65;
      const [px, py] = [Math.round(x / PIXEL) + dx, Math.round(y / PIXEL - high + fall * fall * high)];
      slab(ctx, '#3f86a0', px, py - 1, 2, 3);
      slab(ctx, '#d6f2f6', px, py - 1, 1, 2);
      if (fall > 0.9) slab(ctx, '#eafafc', px - 2, Math.round(y / PIXEL), 5, 1);
    });
  });
}

/** Backs of heads, dark against the square, with the light along one side of them. */
const HEADS_NEAR = [`
  ....llll..........
  ..llhhhhhh........
  .lhhhhhhhhhhh.....
  .lhhhhhhhhhhhhh...
  .hhhhhhhhhhhhhhhh.
  bbbbbbbbbbbb.hhhhh
  .skkkkkkkkk...hhhh
  sskkkkkkkkkk...hh.
  .skkkkkkkkk.......
  ..kkkkkkkk........
  ...kkkkkk.........`, `
  ........ll........
  .......lhhh.......
  ....llllhhhhhh....
  ..lhhhhhhhhhhhhh..
  .lhhhhhhhhhhhhhhh.
  .hhhhhhhhhhhhhhhh.
  ...bbbbbbbbbbbb...
  ...skkkkkkkkkkk...
  ..sskkkkkkkkkkkk..
  ...skkkkkkkkkkk...
  ....kkkkkkkkkk....`, `
  .......lll........
  ......lkkkk.......
  ......lkkkk.......
  .....llkkkkkk.....
  ....lkkkkkkkkk....
  ...lkkkkkkkkkkk...
  ...lkkkkkkkkkkk...
  ...lkkkkkkkkkkk...
  ...lkkkkkkkkkkk...
  ....kkkkkkkkkk....
  .....kkkkkkkk.....`, `
  ..................
  ......ssss........
  ....ssssssss......
  ...sssssssssk.....
  ...ssssssssskk....
  ..sssssssssskkk...
  .sslkkkkkkkkkkkk..
  .sslkkkkkkkkkkkk..
  ..slkkkkkkkkkkk...
  ....ssssskkkkk....
  ....sssskkkkk.....`];
/** The same with their heads back: the tops of their hats, and a nose or two. */
const HEADS_UP = [`
  ........ss........
  ....lllhhhhhh.....
  ..lllhhhhhhhhhh...
  .llhhhhhhhhhhhhh..
  .lhhhhhhkhhhhhhh..
  .hhhhhhhhhhhhhhh..
  .hhhhhhhhhhhhhhb..
  ..hhhhhhhhhhhbb...
  ...bbhhhhhbbbb....
  .....bbbbbbb......
  ....kkkkkkkkk.....`, `
  .........ss.......
  .....llllhhhhh....
  ...lllhhhhhhhhh...
  ..llhhhhhhhhhhhh..
  ..lhhhhhllhhhhhh..
  ..hhhhhlllhhhhhb..
  ..hhhhhhhhhhhhhb..
  ...hhhhhhhhhhbb...
  ....bbbbbbbbbb....
  .....kkkkkkkk.....
  ....kkkkkkkkkk....`, `
  ........kk........
  .....lkkkkkk......
  ....lkkkkkkkk.....
  ...lkkkkkkkkkk....
  ...lkkkllkkkkk....
  ...lkkllllkkkk....
  ...lkkkllkkkkk....
  ...kkkkkkkkkkk....
  ....kkkkkkkkk.....
  .....kkkkkkk......
  .....kkkkkkkk.....`, `
  ........ss........
  ......sssssk......
  ....ssssssssk.....
  ...sslsssssskk....
  ...sllssssssskk...
  ..ssssssssssskk...
  ..kssssssssskkk...
  ..kksssssskkkkk...
  ...kkkkkkkkkkk....
  .....kkkkkkk......
  ....kkkkkkkkk.....`];
const NEAR_PAINT: readonly Record<string, string>[] = [
  { l: '#a85a5c', h: '#7a2f42', b: '#4a2438', k: '#33263c', s: '#6d4a52' },
  { l: '#6a7f9c', h: '#384a6a', b: '#283048', k: '#3a2838', s: '#6d4a52' },
  { l: '#8d7484', k: '#4a3c50' },
  { l: '#5c4a5c', k: '#3a2f45', s: '#7d5a5c' }
];

export function squareNear(ctx: Ctx, wide: number, up = false): void {
  // They have been here since lunch.
  at(ctx, 0, 0, PIXEL, () => {
    const foot = H / PIXEL;
    for (const f of [0.07, 0.34, 0.67, 0.95]) {
      for (let i = 0; i < 4; i++) {
        const x = Math.round((wide / PIXEL) * f) + i * 18 + Math.round(hash01(i, 63) * 4);
        const y = foot - 12 + Math.round(hash01(i, 65) * 3);
        const paint = NEAR_PAINT[i];
        const coat = ['#3a2f48', '#33394e', '#4a3444', '#3a3a46'][i];
        slab(ctx, coat, x - 10, foot - 3, 21, 6, [5, 6, 0, 0]);
        slab(ctx, '#7a6880', x - 9, foot - 3, 5, 1);
        picture(ctx, (up ? HEADS_UP : HEADS_NEAR)[i], paint, x - 9, y);
        if (up && i % 3 === 0) {
          // And an arm, for whoever has not seen.
          stroke(ctx, coat, 4, x + 9, foot, x + 14, foot - 11);
          slab(ctx, '#6d4a52', x + 13, foot - 17, 4, 4);
          slab(ctx, '#6d4a52', x + 16, foot - 20, 2, 4);
        }
      }
    }
  });
}

/** What he played until his trumpet turned up, and nobody had said a word. */
export function furled(ctx: Ctx, x: number, y: number): void {
  oval(ctx, 'rgba(38,26,52,0.24)', x + 2, y + 2, 20, 3);
  picture(ctx, `
    kkkkkkkkkkkkk....kk.
    kwwRRRrrqRRRrkkkkhhk
    .kkrrrqqrrrqqhhhhkhk
    ..kkkkrrrqqkkkkkk.k.
    ......kkkkk.........`, { k: '#3a1c2c', w: '#e6ebee', R: '#f0705e', r: '#c9453d', q: '#8a2f3c', h: '#a8703c' }, x - 20, y - 8);
}
