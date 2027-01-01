/** What there is of the weekend out of doors: the hatch in the beach, the chair that goes with the wind, and a coat. */
import { hash01 } from '../engine';
import { captain, CREW_CYCLE } from './crew';
import type { Look } from './figure';
import { deckchair } from './beach';
import { glow, oval, poly, slab, stroke, type Ctx } from './brush';
import { BRASS } from './inside';
import { CAST } from './people';
import type { Frame } from './render';
import type { Story } from './story';
import { picture, rough } from './tones';
import { begun } from './weekend';

const INK = '#2a1a28';
const WOOD = ['#d0a570', '#a67b51', '#805843', '#5c3e39', '#3c2830'];

/** Seconds of a wind that has picked up a beach: the shake, and when it is put down. */
const SHAKES = 1.7;
const DOWN = 2.5;

/** The one corner of it that there is to see, for whoever has been told to look. */
function corner(ctx: Ctx): void {
  poly(ctx, INK, 84, 300, 84, 292, 110, 288, 113, 302);
  poly(ctx, '#7c8a8e', 86, 300, 86, 294, 108, 290, 110, 300);
  poly(ctx, '#b8c4c4', 86, 295, 86, 294, 108, 290, 108, 292);
  poly(ctx, '#8a5a44', 90, 301, 90, 298, 104, 296, 105, 301);
  slab(ctx, INK, 102, 292, 2, 2);
  // And the beach, lying on the rest of it.
  poly(ctx, '#e9cd90', 74, 306, 80, 300, 92, 299, 104, 301, 118, 299, 126, 306);
  poly(ctx, '#f8e3b0', 78, 302, 82, 299, 92, 298, 104, 300, 116, 298, 118, 300, 104, 302, 92, 300);
}

/** The hatch in the side of it, once the beach has been taken off: shut, or with a light on and somebody holding the door. */
export function drawHatch(ctx: Ctx, open: boolean): void {
  // How far down she goes, which is farther than anybody thought.
  poly(ctx, '#b98f5a', 14, 296, 26, 312, 48, 326, 142, 326, 168, 312, 182, 296);
  poly(ctx, INK, 24, 294, 34, 308, 52, 322, 140, 322, 162, 306, 172, 294);
  for (let i = 0; i < 4; i++) {
    const [y, l, r] = [294 + i * 7, 27 + i * 7, 169 - i * 8];
    poly(ctx, WOOD[Math.min(3, 1 + (i >> 1) + (i > 2 ? 1 : 0))], l, y, r, y, r - 8, y + 6, l + 7, y + 6);
    slab(ctx, WOOD[i > 1 ? 1 : 0], l + 2, y, r - l - 8, 1);
    for (let x = l + 12; x < r - 14; x += 34) slab(ctx, WOOD[4], x + (i % 2) * 14, y + 2, 2, 2);
  }
  for (const [x, y] of [[146, 304], [150, 300], [40, 304]]) {
    slab(ctx, '#6d626e', x, y, 6, 4);
    slab(ctx, '#fbf5e8', x, y, 4, 2);
  }
  // Iron round it, as thick as whoever was afraid of the sea could lift.
  slab(ctx, INK, 58, 282, 54, 40, 4);
  slab(ctx, '#6c7a80', 60, 284, 50, 36, 4);
  slab(ctx, '#a9b8ba', 60, 284, 50, 2);
  slab(ctx, '#a9b8ba', 60, 286, 2, 30);
  for (const x of [66, 84, 102]) slab(ctx, '#dfe8e6', x, 286, 2, 2);
  if (open) {
    slab(ctx, INK, 66, 290, 38, 30);
    slab(ctx, '#7a4030', 68, 292, 34, 28);
    slab(ctx, '#c9743c', 72, 296, 26, 24);
    slab(ctx, '#f2b04c', 76, 300, 18, 20);
    slab(ctx, '#ffe08a', 80, 306, 10, 14);
    glow(ctx, 85, 306, 28, '255,206,110');
    // The first two steps, and somebody's breakfast going on underneath.
    slab(ctx, '#5c3a34', 68, 308, 34, 4);
    slab(ctx, BRASS.h, 68, 308, 34, 1);
    slab(ctx, '#7a4c3c', 70, 314, 30, 5);
    slab(ctx, BRASS.h, 70, 314, 30, 1);
    // The door, folded right back, which is as far as it had always wanted to go.
    poly(ctx, INK, 62, 286, 36, 278, 36, 312, 62, 322);
    poly(ctx, '#8a5a44', 60, 288, 38, 281, 38, 310, 60, 319);
    poly(ctx, '#b87a58', 60, 288, 38, 281, 38, 284, 60, 291);
    stroke(ctx, '#5f3a36', 2, 49, 288, 49, 312);
    oval(ctx, INK, 43, 298, 4);
    oval(ctx, BRASS.g, 43, 298, 3);
    oval(ctx, '#8a5a44', 43, 298, 1);
  } else {
    slab(ctx, INK, 64, 288, 42, 32);
    slab(ctx, '#8a5a44', 66, 290, 38, 28);
    slab(ctx, '#b87a58', 66, 290, 38, 2);
    for (const x of [78, 91]) slab(ctx, '#5f3a36', x, 290, 2, 28);
    slab(ctx, '#6c4438', 66, 300, 38, 2);
    // A handle, for whoever is an optimist.
    oval(ctx, INK, 97, 306, 6);
    oval(ctx, BRASS.g, 97, 306, 5);
    oval(ctx, '#8a5a44', 97, 306, 2);
    slab(ctx, INK, 94, 298, 6, 4);
    slab(ctx, BRASS.h, 95, 299, 4, 2);
  }
  // The hinge, the colour of strong tea, which has run.
  for (const y of [288, 308]) {
    slab(ctx, INK, 54, y, 20, 8);
    slab(ctx, '#b06a3c', 56, y + 2, 16, 4);
    slab(ctx, '#e09a5c', 56, y + 2, 10, 1);
    slab(ctx, INK, 60, y - 2, 6, 12);
    slab(ctx, '#8a4a2c', 61, y, 4, 8);
    slab(ctx, '#c07a48', 61, y, 2, 6);
  }
  for (const [x, y, h] of [[58, 296, 8], [68, 296, 6], [60, 316, 6]]) slab(ctx, '#a05a34', x, y, 2, h);
  // Number Four, on duty.
  if (open) picture(ctx, `
    ..kkkkkk..kk
    .kSSSSSSkkSk
    kSkSuuuSSSk.
    kSSwwwwwSSSk
    .kkkkkkkkkSk
    ..........kk`, { k: '#2c3448', S: '#d3dfe9', u: '#6f86a8', w: '#f6fbff' }, 56, 286);
  // The lip of the hole.
  for (let x = 14; x < 182; x += 2) {
    const k = Math.abs(x - 98) / 84;
    const y = 326 - Math.floor((k * k * 28) / 2) * 2;
    slab(ctx, '#f8e3b0', x, y, 2, 2);
    slab(ctx, '#e4c384', x, y + 2, 2, 4);
  }
}

/** Where the rest of it has been put. */
function nextDoor(ctx: Ctx, k = 1): void {
  for (let x = 196; x < 336; x += 2) {
    const u = (x - 196) / 140;
    const h = Math.floor((Math.sin(u * Math.PI) ** 0.8 * (20 + rough(x, 26, 5) * 10) * k) / 2) * 2;
    if (h < 2) continue;
    const shade = Math.floor((h * Math.min(1, Math.max(0, (u - 0.45) * 2.4))) / 2) * 2;
    slab(ctx, '#e6c687', x, 272 - h, 2, h);
    if (shade) slab(ctx, '#cfa768', x, 272 - shade, 2, shade);
    slab(ctx, '#f8e3b0', x, 272 - h, 2, u > 0.6 ? 2 : 4);
    if (h > 14 && (x >> 1) % 9 < 6) slab(ctx, '#cfa768', x, 272 - Math.floor(h / 4) * 2, 2, 2);
  }
}

/** The beach, off the ground, being given a shake. */
function aloft(ctx: Ctx, age: number): void {
  const up = Math.min(1, age / 0.5);
  const over = Math.min(1, Math.max(0, (age - SHAKES) / (DOWN - SHAKES)));
  const shake = age > 0.4 && age < SHAKES ? 1 : 0;
  const [left, low] = [10 + over * 180, 312 - up * 66 + over * over * 26];
  for (let i = 0; i < 90; i++) {
    const u = i / 90;
    const y = low + Math.sin(u * 9 - age * 16) * (4 + shake * 8) + Math.sin(u * Math.PI) * -10;
    const x = left + i * (over ? 1.7 : 2);
    const deep = 10 + Math.sin(u * Math.PI) * 18;
    slab(ctx, INK, x, y - 2, 2, deep + 4);
    slab(ctx, '#e9cd90', x, y, 2, deep);
    slab(ctx, '#f8e3b0', x, y, 2, 4);
    slab(ctx, '#cfa768', x, y + deep - 6, 2, 6);
    // What will not stay on.
    if (shake && i % 4 === 0) slab(ctx, i % 8 ? '#f8e3b0' : '#cfa768', x + hash01(i, 3) * 6, y + deep + 4 + ((age * 90 + hash01(i, 7) * 60) % 50), 2, 2 + (i % 3) * 2);
  }
}

/** The chair, on its feet at a place. A sticker is what it has to show for its holiday. */
function chair(ctx: Ctx, stuck: boolean): void {
  deckchair(ctx);
  if (!stuck) return;
  slab(ctx, INK, 519, 276, 12, 10);
  slab(ctx, '#fff8e6', 520, 277, 10, 8);
  slab(ctx, '#d8503c', 520, 277, 10, 3);
  slab(ctx, '#3f7a94', 523, 281, 4, 4);
}

/** Whatever of it is on the beach at a moment. `weatherwise` lays the weather over what belongs to the place. */
export function drawDug(ctx: Ctx, f: Frame, weatherwise: (draw: (c: Ctx) => void) => void): void {
  const { flags, asked, weather } = f.story;
  const key = f.line?.key;
  const age = f.still ? 9 : (f.line?.age ?? 9);
  const digging = key === 'dig.wind';
  if (flags.dug || (digging && age > 0.2)) {
    weatherwise(c => {
      drawHatch(c, !!flags.sawWreck);
      if (!digging || age >= DOWN) nextDoor(c, digging ? Math.min(1, (age - DOWN) * 5) : 1);
    });
  } else if (asked.includes('captain.case')) weatherwise(corner);
  if (digging && age < DOWN) weatherwise(c => aloft(c, age));
  // It gets up, thinks about it, and is off.
  const off = age - DOWN - 0.4;
  if (digging && off > 0) {
    if (off > 2.4) return;
    const k = off / 2.4;
    const [x, y] = [522 + k * k * 260, 286 - Math.sin(Math.min(1, k * 1.6) * 1.57) * 120 - k * 90];
    const turn = Math.floor(off * 9);
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate((turn % 8) * (Math.PI / 4));
    ctx.translate(-522, -280);
    deckchair(ctx, false);
    ctx.restore();
  } else if (!(flags.dug && weather === 'wind') || (digging && off <= 0)) {
    const hops = digging && off > -0.5 ? 1 : 0;
    weatherwise(c => {
      c.translate(0, hops * -4);
      chair(c, !!flags.dug && !digging);
      c.translate(0, hops * 4);
    });
  }
}

/** The captain in what she packed: a coat that has not been worn since it was in the window of a shop. */
export const COATED: Look = { own: m => captain(m, true), tall: 0.66, wide: 1.35, step: CREW_CYCLE / 8 };
/** What she has on: that, wherever she is, from when it has been unpacked. */
export const herLook = (s: Pick<Story, 'flags'>): Look => (s.flags.weekend ? COATED : CAST.captain);

/** The same, on a hook in the booth, as if it had always lived there. */
export function drawHook(ctx: Ctx, x: number, y: number): void {
  slab(ctx, INK, x - 1, y - 4, 4, 5);
  slab(ctx, BRASS.h, x, y - 3, 2, 3);
  picture(ctx, `
    ....FFff....
    ...yFFfoo...
    ..YyyFfyoo..
    ..YyyyFyoo..
    .Yyyyooyyoo.
    .YyoyKoyoyo.
    .Yyoyyoyoyo.
    .YyoyKoyoyO.
    .yyoyyoyooO.
    .WWoyKoyoOO.
    ...oyyoyoO..
    ...OOOOOOO..`, { F: '#fff3d6', f: '#d8c3a4', Y: '#f2a05c', y: '#d9703a', o: '#a8472e', O: '#6d2c30', K: '#fff3d6', W: '#fffdf4' }, x - 11, y);
}

/** What is chalked up beside the fourth of them, smaller than the rest: he is only lent. */
export function drawLoan(ctx: Ctx): void {
  slab(ctx, '#fff6dc', 838, 226, 20, 8);
  slab(ctx, INK, 838, 234, 20, 1);
  picture(ctx, 'bbb..b bwbbb. bbb..b', { b: '#4f6f96', w: '#fff6dc' }, 841, 227);
}

/**
 * What is going on with his hat while there is a door to be opened: on, over
 * the parting; two looks round and off, with Number Four in it; and off again
 * for him once he has gone. Null is as he is otherwise.
 */
export function hatOf(f: Frame): { mood: 'combed' | 'capped' | 'glances'; up?: number | null } | null {
  if (!begun(f.story)) return null;
  const age = f.still ? 9 : (f.line?.age ?? 0);
  if (f.line?.key === 'tell.fisher.four') return age < 0.5 ? { mood: 'capped' } : { mood: 'combed', up: null };
  if (f.line?.key === 'tell.fisher.hinge') return age < 0.5 ? { mood: 'glances' } : age < 1.4 ? { mood: 'capped' } : age < 2.2 ? { mood: 'glances' } : { mood: 'combed', up: Math.max(0, age - 2.9) };
  if (f.line?.key === 'hinge.kept') return { mood: 'combed', up: 1 };
  return { mood: 'capped' };
}
