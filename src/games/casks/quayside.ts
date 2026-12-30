/** Auld Jaume and the captain, and what changes about them as the story gets on: a fish, a frame to put it in, and tea. */
import { glow, oval, poly, slab, stroke, tone, under, within, words, type Ctx } from './brush';
import { barrel, fisher, type Jaume } from './crew';
import { drawCask, drawTin } from './animals';
import type { Look, Pose } from './figure';
import type { LineKey } from './lines/en';
import { BOOTH, tally } from './harbour';
import { CAST, person } from './people';
import { inked, stamp } from './pixels';
import { rowsOf } from './puppet';
import { picture } from './tones';

const him = (how: Jaume): Look => ({ own: m => fisher(m, how), tall: 0.62, wide: 1.15 });
const JAUME = {
  still: CAST.fisher as Look,
  hurrah: him({ hurrah: true }),
  proud: him({ straight: true }),
  combed: him({ straight: true, combed: true }),
  up: him({ straight: true, combed: true, stuck: true })
};
export type Mood = 'still' | 'proud' | 'combed';

/** Where he sits, and where her door is. */
export const SEAT = 902;
const DOOR = BOOTH.x + 26;
const WALK = 2.1;
/** How far along the quay he has got with his barrel, so many seconds after he set off. */
export const strollOf = (age: number): number => SEAT + (DOOR - SEAT) * Math.min(1, age / WALK);

/** On his feet for the first time since 1996, and then on his way. What he sat on comes with him. */
export function drawStroll(ctx: Ctx, y: number, clock: number, age: number | null): void {
  const x = strollOf(age ?? 0);
  within(ctx, 0, 0, BOOTH.x, 360, () => person(ctx, x, y + (age === null ? 0 : 4), JAUME.up, { face: 1, clock, stride: age === null ? undefined : x * 0.13 }));
}

/** How far out his line goes when there is something on it. */
const REEL = 122;

/** Auld Jaume, his barrel and his rod. `caught` is how many seconds he has had a fish for. */
export function drawFisher(ctx: Ctx, x: number, y: number, mood: Mood, talking: boolean, clock: number, sway: number, caught: number | null, arms: Pose['arms'] = 'hold'): void {
  under(ctx, x + 6, y, 30);
  const seat = barrel();
  stamp(ctx, seat.canvas, x, y, seat.ox, seat.oy);
  const pull = caught !== null && caught < 0.55;
  const got = caught !== null && !pull;
  const hop = got && caught < 0.85 ? 4 : 0;
  person(ctx, x, y - 28 - hop, got ? JAUME.hurrah : JAUME[mood], { face: 1, talking: talking || pull, clock, sitting: true, arms: got || pull ? 'hold' : arms });
  const rod = (...pts: number[]) => {
    const all = pts.map((v, i) => (i % 2 ? y : x) + v);
    stroke(ctx, '#a87c48', 3.4, ...all.slice(0, 4));
    stroke(ctx, '#7a5a34', 2, ...all.slice(2));
  };
  const line = (...pts: number[]) => stroke(ctx, 'rgba(255,255,255,0.8)', 1, ...pts.map((v, i) => (i % 2 ? y : x) + v));
  if (pull) {
    // Bent double by something that is in no position to pull.
    const tug = Math.sin(clock * 40) * 2 * sway;
    rod(22, -48, 32, -74, 44, -98, 60, -108, 76, -102, 86, -86 + tug);
    line(86, -86 + tug, REEL, -70);
    for (const [dx, w] of [[REEL - 12, 24], [REEL - 6, 12]]) slab(ctx, '#ffffff', x + dx, y - 74 - (24 - w) / 3, w, 2);
    return;
  }
  if (got) {
    // Up from behind the wall, in no hurry, the way the big ones come.
    const up = Math.min(1, (caught - 0.55) / 0.75);
    const swing = Math.sin(caught * 5) * Math.max(3 * sway, 16 * (1.7 - caught)) * up;
    const [tx, ty] = [x + REEL + swing, y - 44 - 50 * up * (2 - up)];
    rod(22, -48, 40, -82, 66, -108, 92, -122, REEL - 4, -128 + 8 * (1 - up));
    line(REEL - 4, -128 + 8 * (1 - up), REEL - 2 + swing * 0.6, -116, tx - x, ty - y - 18);
    splash(ctx, x + REEL, y - 70, caught - 0.55);
    within(ctx, tx - 40, 0, 80, y - 70, () => drawTin(ctx, tx, ty));
    // It drips, and it shines, and it has a lid on.
    for (let i = 0; i < 3; i++) {
      const k = (clock * 1.4 * sway + i / 3) % 1;
      slab(ctx, '#bfe6f0', tx - 10 + i * 9, ty + 4 + k * 8, 2, 4);
    }
    const beam = [12, 8, 4, 0][Math.floor(clock * 5) % 4];
    if (beam) {
      slab(ctx, '#ffffff', tx + 10 - beam, ty - 18, beam * 2 + 2, 2);
      slab(ctx, '#ffffff', tx + 10, ty - 18 - beam, 2, beam * 2 + 2);
      slab(ctx, '#fff3b8', tx + 8, ty - 20, 6, 6);
    }
    return;
  }
  const tip = Math.sin(clock * 1.3) * 2 * sway;
  const bob = Math.sin(clock * 1.7) * 1.4 * sway;
  rod(22, -48, 34, -66, 50, -86, 60, -95 + tip * 0.5, 72, -101 + tip);
  line(72, -101 + tip, 74, -78 + bob);
  slab(ctx, '#f6f2e6', x + 72, y - 80 + bob, 4, 2);
  slab(ctx, '#d8402f', x + 72, y - 78 + bob, 4, 4);
}

/** Up over the wall, open like a hand, and down again: `age` seconds after something left the water. */
function splash(ctx: Ctx, x: number, y: number, age: number): void {
  if (age > 0.75) return;
  const k = age / 0.75;
  const high = Math.sin(Math.min(1, k * 1.3) * Math.PI) * 34;
  if (high > 2) {
    poly(ctx, '#8cc4dc', x - 13, y, x - 9, y - high * 0.7, x - 4, y - high * 0.4, x, y - high, x + 5, y - high * 0.45, x + 11, y - high * 0.75, x + 14, y);
    poly(ctx, '#ffffff', x - 11, y, x - 9, y - high * 0.6, x - 4, y - high * 0.3, x, y - high * 0.86, x + 3, y - high * 0.3, x + 6, y);
  }
  for (let i = 0; i < 9; i++) {
    const out = (i - 4) * 9;
    const up = (30 + ((i * 7) % 5) * 6) * k - 62 * k * k;
    slab(ctx, i % 2 ? '#ffffff' : '#bfe6f0', x + out * (0.4 + k), y - 12 - up, 2 + (i % 3 ? 2 : 0), 4);
  }
}

/** The score on the wall, the fish itself in a frame, and, once he has company, a cup too many. */
export function drawTrophy(ctx: Ctx): void {
  tally(ctx, 7);
  const [x, y] = [866, 300];
  under(ctx, x, y, 16);
  for (const dx of [-12, 10]) slab(ctx, '#5c3b2a', x + dx, y - 26, 3, 26);
  slab(ctx, '#4e3018', x - 22, y - 34, 44, 30);
  slab(ctx, '#d9a33f', x - 20, y - 32, 40, 26);
  slab(ctx, '#ffe08a', x - 20, y - 32, 40, 2);
  slab(ctx, '#ffe08a', x - 20, y - 32, 2, 26);
  slab(ctx, '#7a3040', x - 16, y - 28, 32, 18);
  slab(ctx, '#5a2036', x - 16, y - 28, 32, 2);
  picture(ctx, SMALL_TIN, SMALL_PAINT, x - 13, y - 26);
  slab(ctx, '#ffe9a8', x - 6, y - 8, 12, 2);
}
const SMALL_TIN = rowsOf(`
  ..aabbbbbbb..
  .abbffffbfcd.
  abbffFkffbbcd
  .bccccccccdd.
  .YYyyyyyyyyo.
  .Yyyffffyyyo.
  .yyyyyyyyyoo.`);
const SMALL_PAINT = { a: '#f1f5f2', b: '#c3ced3', c: '#8a97a2', d: '#5d6679', y: '#f6cd58', Y: '#fbe59a', o: '#cf9030', f: '#3f7fa0', F: '#8ec6d8', k: '#2b2a44' };

const CUP = rowsOf(`
  kkkkkk..
  kTTTTkkk
  kWWwwk.k
  kWWwwkkk
  kWwwsk..
  .kkkk...`);
const CUPS = [{ k: '#4a3a50', T: '#8a4a28', W: '#ffffff', w: '#dfe6ea', s: '#a9b6c4' }, { k: '#4a2c3c', T: '#8a4a28', W: '#f7a08a', w: '#d9604f', s: '#a83c4a' }];
function cup(ctx: Ctx, which: 0 | 1, x: number, y: number, clock: number): void {
  picture(ctx, CUP, CUPS[which], x, y - 12);
  const t = (clock * 0.35 + which * 0.4) % 1;
  if (t > 0.85) return;
  const wave = (k: number) => x + 5 + Math.sin(k * 0.5 + which) * 2;
  const top = y - 15 - t * 12;
  stroke(ctx, t < 0.5 ? '#ffffff' : '#f3ead8', 2, wave(top), top, wave(top - 3), top - 3, wave(top - 6), top - 6);
}

/** Not a cask: it has a tablecloth on. `clock` is for the tea, and null for none. */
export function drawTable(ctx: Ctx, x: number, y: number, tea: number | null): void {
  drawCask(ctx, x, y, 0.75, '');
  inked(ctx, 'tablecloth', 0, x, y, [32, 72, 32, 0], c => {
    const [white, soft, fold, dark] = ['#fffcf2', '#ece4d8', '#cfc4c4', '#a89cac'];
    // Down the sides, and a corner of it at the front.
    poly(c, fold, -24, -58, 24, -58, 29, -34, 23, -28, 19, -36, 11, -40, 2, -20, -7, -40, -17, -34, -23, -26, -29, -36);
    poly(c, soft, -24, -58, 16, -58, 14, -42, 2, -23, -8, -43, -17, -38, -23, -29, -27, -37);
    poly(c, white, -24, -58, -6, -58, -10, -44, -20, -36, -24, -32, -27, -38);
    poly(c, white, -4, -56, 8, -56, 6, -38, 2, -28, -4, -42);
    poly(c, dark, 17, -56, 20, -56, 23, -34, 20, -38);
    oval(c, fold, 0, -58, 25, 8);
    oval(c, white, 0, -60, 25, 8);
    oval(c, soft, 4, -58, 18, 4);
    oval(c, white, 2, -60, 18, 4);
    // A cross in the thread at the corner, from 1951.
    slab(c, '#c9453d', 1, -34, 2, 6);
    slab(c, '#c9453d', -1, -32, 6, 2);
    for (const px of [-26, -21]) slab(c, soft, px, -30, 2, 4);
  });
  if (tea === null) return;
  // The big one, which has been round with her since before the rule.
  const [mx, my] = [x - 4, y - 58];
  slab(ctx, '#2c2440', mx - 9, my - 17, 18, 18, 2);
  slab(ctx, '#2c2440', mx + 8, my - 13, 8, 10, 2);
  slab(ctx, '#b8c6d6', mx + 9, my - 10, 4, 5);
  slab(ctx, '#3f7fb0', mx - 7, my - 15, 14, 14);
  slab(ctx, '#7fb8d8', mx - 7, my - 15, 4, 14);
  slab(ctx, '#fff8e8', mx - 7, my - 10, 14, 3);
  slab(ctx, '#8a4a2c', mx - 5, my - 15, 10, 2);
  for (let i = 0; i < 3; i++) {
    const k = (tea * 0.45 + i / 3) % 1;
    slab(ctx, k < 0.7 ? '#ffffff' : '#dfe8ee', mx - 3 + Math.sin(k * 7 + i * 2) * 4, my - 20 - k * 26, 2, k < 0.5 ? 6 : 4);
  }
}

const HER = CAST.captain as Look;
/** Where he puts it down, and where she stands. */
const TABLE = [1200, 312] as const;
const HER_FEET = [1250, 299] as const;
/** She takes this long to go round it. */
const ROUND = 4.6;
/** The lines it is out on the quay for. */
export const INSPECTED: readonly LineKey[] = ['sail.declare', 'sail.table', 'sail.looks', 'sail.nice', 'sail.ten', 'sail.icecream'];
/** And those he gets it out for himself. */
export const SHOWN: readonly LineKey[] = ['make.table', 'make.table2', 'item.table.look', 'use.table'];
/** Her inspection of it. Before that there is nothing to look at, and after it it is a table. */
export function drawInspection(ctx: Ctx, line: LineKey, age: number, talking: boolean, clock: number): void {
  const looks = line === 'sail.looks';
  const k = line === 'sail.declare' ? -1 : line === 'sail.table' ? 0 : looks ? Math.min(1, Math.max(0, (age - 0.5) / ROUND)) : 1;
  const [tx, ty] = TABLE;
  const [x0, y0] = HER_FEET;
  // Away from him first, past the back of it, and home by the front.
  const way = [[x0, y0], [1220, 298], [1186, 297], [1172, 312], [1180, 330], [1222, 332], [x0, y0]] as const;
  const at = Math.max(0, k) * (way.length - 1);
  const i = Math.min(way.length - 2, Math.floor(at));
  const u = at - i;
  const [x, y] = [way[i][0] + (way[i + 1][0] - way[i][0]) * u, way[i][1] + (way[i + 1][1] - way[i][1]) * u];
  const walking = k > 0 && k < 1;
  const her = () => person(ctx, x, y, HER, { face: walking && i > 2 ? 1 : -1, clock, talking, stride: walking ? at * 5.2 : undefined, arms: k < 0 ? 'fold' : k === 1 ? 'hips' : 'hold' });
  if (k < 0) return her();
  if (y < ty) her();
  drawTable(ctx, tx, ty, k === 1 ? clock : null);
  if (y >= ty) her();
}

/** On the ground beside him, his and somebody's. */
export function drawCups(ctx: Ctx, clock: number): void {
  under(ctx, 944, 310, 14);
  cup(ctx, 0, 930, 311, clock);
  cup(ctx, 1, 946, 312, clock);
}

/** His rod and what is left of his place, when he has gone in out of the rain. */
export function drawAway(ctx: Ctx): void {
  stroke(ctx, '#a87c48', 3.4, 900, 299, 912, 268);
  stroke(ctx, '#7a5a34', 2, 912, 268, 938, 206);
  // A ring where a barrel has kept the ground dry since 1996.
  oval(ctx, 'rgba(228,214,184,0.6)', 902, 300, 20, 4);
  oval(ctx, 'rgba(110,98,92,0.55)', 902, 300, 14, 2.6);
}

/* All of them for the right foot, which is the point: heel to the right, toe to the left. */
const RIGHT = rowsOf(`
  ...LLLk
  ...Llld
  ...Llld
  .LLllld
  Lllllld
  ddddddd
  sssssss`);
const PAIRS = [['#8b6a9a', '#4a3a62'], ['#c4603f', '#7c3338'], ['#5a7098', '#35436a'], ['#a8713e', '#5a3428'], ['#6a6c80', '#2c2c3e'], ['#b8a452', '#6a5a3a']];
/** The other half of thirty years of fishing. */
function wall(ctx: Ctx, rows: number, lit: boolean): void {
  const { x, w, top } = BOOTH;
  for (let r = 0; r < rows; r++) {
    const y = top + 18 + r * 20;
    slab(ctx, lit ? '#8a5a34' : '#5c4238', x + 8, y, w - 16, 2);
    for (let i = 0; i < 5; i++) {
      const [L, d] = PAIRS[(i + r * 2) % 6];
      picture(ctx, RIGHT, { L: tone(L, lit ? 0.3 : 0.1), l: tone(L, lit ? 0.05 : -0.12), d, s: '#e6dcc4', k: '#241d30' }, x + 11 + i * 15.4, y - 14);
    }
  }
}

/** One of them has been watered. */
const POSY = rowsOf(`
  ..p...y...
  .pyp.yry.p
  .gp.g.y.py
  ..g.gg.g..
  ...ggggg..`);
const GREEN_BOOT = rowsOf(`
  ...LLLLLk
  ...Lllld.
  ...Lllld.
  ...Lllld.
  .LLlllld.
  Llllllld.
  ddddddddd
  sssssssss`);
export function drawPosy(ctx: Ctx): void {
  const [x, y] = [BOOTH.x + BOOTH.w - 16, BOOTH.sill];
  picture(ctx, POSY, { p: '#ff9fb4', y: '#ffd35c', r: '#e0503f', g: '#6fae58' }, x + 3, y - 25);
  picture(ctx, GREEN_BOOT, { L: '#8bd08a', l: '#4c9a58', d: '#2c6444', s: '#e6dcc4', k: '#1d3a2a' }, x, y - 16);
}

/** Her booth when she is outside it, once there is something in it that she does not mind being seen. */
export function drawShelves(ctx: Ctx): void {
  wall(ctx, 2, false);
}

/** The captain in her booth out of the rain, as much of her as the window shows, with her tea on the sill where it can steam the glass up; and in the end, with somebody to steam it up with. */
export function drawBooth(ctx: Ctx, says: 'captain' | 'fisher' | null, clocks: readonly [captain: number, fisher: number], two: boolean): void {
  const { x, w, top, sill } = BOOTH;
  const middle = x + w / 2;
  within(ctx, x + 8, top, w - 16, sill - top, () => {
    slab(ctx, '#f6c878', x + 8, top, w - 16, 60);
    slab(ctx, '#ffdf9a', x + 24, top, w - 48, 60);
    wall(ctx, 1, true);
    // One lamp.
    slab(ctx, '#5a3a28', middle, top, 2, 6);
    poly(ctx, '#c9453d', middle - 9, top + 12, middle - 4, top + 5, middle + 6, top + 5, middle + 11, top + 12);
    slab(ctx, '#fff8dc', middle - 5, top + 12, 12, 2);
    glow(ctx, middle, top + 16, 30, '255,240,180');
    person(ctx, two ? x + 64 : x + 54, two ? 312 : 320, CAST.captain, { face: -1, talking: says === 'captain', clock: clocks[0] });
    if (two) person(ctx, x + 28, 314, JAUME.combed, { face: 1, talking: says === 'fisher', clock: clocks[1] });
    if (two) cup(ctx, 1, x + 36, sill, clocks[0]);
    cup(ctx, 0, two ? x + 52 : x + 14, sill, clocks[0] + 1);
  });
  if (!two) return;
  // What comes out of the window, on the wet stones.
  poly(ctx, 'rgba(255,214,130,0.24)', middle - 36, 304, middle + 36, 304, middle + 54, 330, middle - 54, 330);
}

/** The button shop with the light on, a flag out, and as much of the glass clean as he can reach. */
export function drawOpenShop(ctx: Ctx, wave: number): void {
  for (const x of [92, 188]) {
    // Lamplight behind the cards, and between them.
    for (const [y, h] of [[244, 3], [258, 3], [273, 3]]) {
      slab(ctx, '#ffcf72', x, y, 58, h);
      slab(ctx, '#fff0b4', x + 14, y, 28, 2);
    }
    for (const dx of [0, 56]) slab(ctx, '#f2b255', x + dx, 244, 2, 32);
  }
  // The clean bit.
  poly(ctx, '#fff6d0', 196, 250, 202, 244, 220, 244, 226, 250, 226, 262, 220, 268, 202, 268, 196, 262);
  poly(ctx, '#ffdf92', 198, 252, 203, 246, 219, 246, 224, 252, 224, 261, 219, 266, 203, 266, 198, 261);
  picture(ctx, BIG_BUTTON, { l: '#ff9a78', m: '#d9443f', d: '#8a2434', k: '#4e1626' }, 202, 247);
  for (const [dx, dy, w, h] of [[0, 2, 6, 2], [2, 0, 2, 6]]) slab(ctx, '#ffffff', 220 + dx, 242 + dy, w, h);
  // The door, with somebody behind it for the first time since March.
  slab(ctx, '#f2b255', 160, 243, 20, 24);
  slab(ctx, '#ffdf92', 160, 243, 14, 16);
  stroke(ctx, '#5a3a40', 1, 158, 247, 170, 241, 181, 247);
  slab(ctx, SHADED, 154, 248, 36, 15);
  slab(ctx, '#b83a3c', 152, 246, 36, 15, 1);
  slab(ctx, '#fff6dc', 154, 248, 32, 11);
  words(ctx, 'OPEN', 170, 258.4, 9, '#b83a3c');
  poly(ctx, 'rgba(255,214,130,0.3)', 156, 298, 184, 298, 198, 322, 142, 322);
  // His flag, which is a button on a cloth on a stick.
  stroke(ctx, '#5a3a30', 4, 86, 234, 60, 184);
  stroke(ctx, '#d99a5c', 2, 85, 233, 59, 184);
  oval(ctx, '#f0c04c', 59, 182, 3);
  const [a, b] = [Math.round(wave / 2) * 2, Math.round(wave / 4) * 2];
  poly(ctx, '#223a56', 60, 184, 92 + a, 182 + b, 88 + a, 194 + b, 94 + a, 208 + b, 73, 210);
  poly(ctx, '#fff6dc', 63, 186, 89 + a, 184 + b, 85 + a, 194 + b, 90 + a, 206 + b, 74, 208);
  poly(ctx, '#e0cfae', 69, 200, 86 + a, 199 + b, 90 + a, 206 + b, 74, 208);
  picture(ctx, SMALL_BUTTON, { l: '#ff9a78', m: '#d9443f', d: '#8a2434', k: '#4e1626' }, 71 + a * 0.5, 190 + b);
}
const SHADED = 'rgba(52,26,70,0.34)';
const BIG_BUTTON = rowsOf(`
  ..lllll..
  .lmmmmmd.
  lmmddlmmd
  lmdkmkldd
  lmdmmmldd
  lmdkmkldd
  lmmllmmdd
  .mmmmmdd.
  ..ddddd..`);
const SMALL_BUTTON = rowsOf(`
  .lll.
  lkmkd
  lmmmd
  mkmkd
  .ddd.`);
