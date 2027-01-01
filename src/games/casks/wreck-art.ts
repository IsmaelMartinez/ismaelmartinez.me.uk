/** The saloon of the old ferry with somebody in it: the weather in the portholes, the waiter, and what is on the tables. */
import { hash01 } from '../engine';
import { dot, oval, poly, SHADE, slab, stroke, type Ctx } from './brush';
import { BRASS, once } from './inside';
import { letters } from './letters';
import type { LineKey } from './lines/en';
import { inked } from './pixels';
import type { Frame } from './render';
import { LIGHT } from './scene';
import type { Speaker, Weather } from './story';
import { picture } from './tones';
import { drawCase, drawPlaced, drawWaiter, type Duty } from './waiter';
import { aslant, BOAT, down, laid, LINEN, PANE_Y, PANES, SAND_Y, SANDED, TABLES, TILL, TIPPED, TOP, wreckRoom } from './wreck-room';

export { drawDug, drawHatch } from './wreck-out';
export { wreckRoom };
/** Nothing is nearer than he is. */
export function wreckNear(_ctx: Ctx): void {}

const INK = '#2a1a28';
/** Where the case stands, and where he stands on it, in the numbers she was built to. */
export const CASE_AT = [586, 300] as const;
const ON_CASE = [CASE_AT[0], CASE_AT[1] - 30] as const;
/** At the last of the tables, and on the boards beside it. */
const AT_TABLE = [TABLES[3] - 6, TOP - 2] as const;
const FLOOR = 302;
const HANDS_OVER = 572;

// ---------------------------------------------------------------- outside, seen from inside

/** The sky in a porthole, which is all of the weather that gets in. */
/* A gull from the neck up, on its way past, and the same one having a look at what there is. */
const PASSES = `
  ..WWWW....
  .WWWWWW...
  .WWWkWWyy.
  .WWWWWWyyo
  .gWWWWWoo.
  ..gWWWW...
  ..gWWWW...
  .gWWWWWW..
  ggWWWWWWW.
  ggWWWWWWWW`.trim().split(/\s+/);
const PEEPS = `
  ..WWWWWW..
  .WWWWWWWW.
  .WkWWWWkW.
  .WWWyyWWW.
  .gWWyoWWW.
  ..gWyoWW..
  ..gWWoWW..
  .gWWWWWWW.
  ggWWWWWWWW
  ggWWWWWWWW`.trim().split(/\s+/);
const GULL_PAINT: Readonly<Record<string, string>> = { W: '#fbf7ee', g: '#a9b3c6', k: '#2c2136', y: '#f6bc4c', o: '#d9802e' };
/** Every so often a gull goes by outside from one window to the next, stops at the middle one and has a good look at the menu. */
export function inspector(t: number): { x: number; peeps: boolean } | null {
  const s = (t % 25) - 16;
  if (t <= 0 || s < 0 || s > 7) return null;
  return { x: s < 2 ? 246 + s * 42 : s < 4.6 ? 330 : 330 + (s - 4.6) * 42, peeps: s >= 2.2 && s < 4.4 };
}

function pane(ctx: Ctx, n: number, x: number, weather: Weather, t: number): void {
  const [y, r] = [PANE_Y, 17];
  const { sky } = LIGHT[weather];
  const kinds: readonly Weather[] = ['sun', 'rain', 'wind', 'fog'];
  inked(ctx, `pane${n}`, kinds.indexOf(weather) * 100000 + (Math.floor(t * 8) % 4800), x, y, [r, r, r, r], c => {
    // Row by row, so that whatever goes by is cut off by the brass.
    const across = (color: string, from: number, to: number, py: number, high = 2) => {
      for (let q = 0; q < high; q += 2) {
        const half = Math.sqrt(Math.max(0, r * r - (py + q + 1) ** 2));
        const [a, b] = [Math.max(-half, from), Math.min(half, to)];
        if (b > a) slab(c, color, a, py + q, b - a, 2);
      }
    };
    for (let py = -r - 1; py < r; py += 2) across(py < -5 ? sky[0] : py < 6 ? sky[1] : sky[2], -r, r, py);
    if (weather === 'fog') {
      for (let i = 0; i < 4; i++) across(i % 2 ? '#e8efec' : '#cdd8d8', -r + ((i * 13 + Math.floor(t * 2)) % 20) - 6, r, -12 + i * 7);
      return;
    }
    const pace = weather === 'wind' ? 26 : 2;
    const at = ((t * pace + n * 34) % 90) - 45;
    const [white, grey] = weather === 'rain' ? ['#8d9ba6', '#6b7a88'] : ['#fffaf0', '#c9d6e4'];
    across(white, at - 6, at + 8, -4);
    across(white, at - 12, at + 14, -2, 4);
    across(grey, at - 14, at + 16, 2);
    across(white, at + 28, at + 46, 6);
    across(grey, at + 26, at + 48, 8);
    if (weather === 'rain') {
      // Each drop goes down the glass in its own time, and takes the next one with it.
      for (let i = 0; i < 5; i++) {
        const go = (t * (0.35 + hash01(i, n + 3) * 0.5) + hash01(i, n + 9)) % 1;
        const px = -12 + i * 6;
        const py = Math.floor((-r + go * r * 2.2) / 2) * 2;
        across('#d3e2ea', px, px + 2, py, 4);
        across('#9fb4c2', px, px + 2, py - 8, 8);
      }
    }
    const by = inspector(t);
    if (by && Math.abs(by.x - x) < r + 12) {
      const left = Math.round((by.x - x) / 2) * 2 - 10;
      const bob = by.peeps || by.x === 330 ? 0 : (Math.floor(t * 4) % 2) * 2;
      (by.peeps ? PEEPS : PASSES).forEach((row, j) => [...row].forEach((q, i) => GULL_PAINT[q] && across(GULL_PAINT[q], left + i * 2, left + i * 2 + 2, -4 + j * 2 + bob)));
    }
    if (weather === 'sun') across('#ffffff', -10, -4, -12);
  });
  stroke(ctx, 'rgba(255,255,255,0.55)', 2, x - 10, y - 6, x - 5, y - 11);
}

/** The other side of the glass, which has got there first: a beach, in layers, up to the top. */
function sanded(ctx: Ctx, x: number, n: number): void {
  once(ctx, `sanded${n}`, x - 26, SAND_Y - 26, 52, 52, c => {
    const [y, r] = [SAND_Y, 23];
    oval(c, '#d9b878', x, y, r);
    for (let py = -r; py < r; py += 2) {
      const half = Math.floor(Math.sqrt(Math.max(0, r * r - (py + 1) ** 2)));
      const k = (py + n * 5 + 40) % 14;
      const color = k < 2 ? '#b98f5a' : k < 6 ? '#e8ca8c' : k < 8 ? '#cda668' : null;
      if (color) slab(c, color, x - half, y + py, half * 2, 2);
    }
    for (let i = 0; i < 6; i++) dot(c, i % 2 ? '#fff3d6' : '#8f6a48', x - 14 + hash01(i, n + 4) * 28, y - 14 + hash01(i, n + 8) * 28);
    if (n) {
      // A whelk who was here before, and a starfish with nowhere to be.
      picture(c, `
        ....r....
        ...rRr...
        ...rRr...
        rrrrRrrrr
        .rRRRRRr.
        ..rRRRr..
        .rRRrRRr.
        .rRr.rRr.
        rr.....rr`, { r: '#b8503c', R: '#f08a5c' }, x - 12, y - 4);
    } else {
      slab(c, '#a8814e', x - 14, y + 8, 30, 2);
    }
  }, x - 26, SAND_Y - 26);
}

const WINKLE = `
  ..ddd....
  .dMMmd...
  dMMdmmd..
  dMdmmdmd.
  dmmddmmd.
  .dmmmmdss
  ..ddddsss`;
/** Somebody looking in to see if there is a table. The second time, he has fetched his wife. */
function winkles(ctx: Ctx, t: number, both: boolean): void {
  const y = SAND_Y + down(SANDED[0]);
  const look = Math.sin(t * 0.7) > 0.2 ? 1 : 0;
  for (const [x, way, slow] of both ? [[SANDED[0] - 13, 1, 0], [SANDED[0] + 3, 1, 2]] as const : [[SANDED[0] - 6, 1, 0]] as const) {
    const peep = Math.sin(t * 0.9 + slow) > 0.96 ? 2 : 0;
    picture(ctx, WINKLE, slow ? { d: '#5a3a52', M: '#e0b0c4', m: '#a8708c', s: '#c9b48c' } : { d: '#33324c', M: '#9aa0c4', m: '#666c94', s: '#c9b48c' }, x - 6, y - 6 + (slow ? 2 : 0));
    // Eyes, on the ends of what he has them on.
    for (const d of [8, 13]) {
      slab(ctx, '#7c6650', x + d * way, y - 4 + peep, 2, 8 - peep);
      slab(ctx, '#fff8e6', x + d * way - 1, y - 8 + peep, 4, 4);
      slab(ctx, INK, x + d * way - 1 + look * 2, y - 6 + peep, 2, 2);
    }
  }
  // The glass between them and us.
  aslant(ctx, () => {
    for (const x of SANDED) {
      stroke(ctx, 'rgba(255,255,255,0.45)', 2, x - 15, SAND_Y - 6, x - 6, SAND_Y - 16);
      stroke(ctx, 'rgba(255,255,255,0.3)', 2, x - 10, SAND_Y - 2, x - 1, SAND_Y - 13);
    }
  });
}

/** Up there, daylight, and Number Four holding the door. */
function daylight(ctx: Ctx, weather: Weather, t: number): void {
  const { sky } = LIGHT[weather];
  aslant(ctx, () => {
    slab(ctx, sky[1], 24, 84, 62, 76);
    slab(ctx, sky[2], 24, 124, 62, 36);
    // The dune it is let into, and grass that wants to know who is down there.
    poly(ctx, '#c89f64', 24, 144, 40, 138, 58, 146, 86, 134, 86, 160, 24, 160);
    poly(ctx, '#ecce92', 24, 142, 40, 136, 58, 144, 86, 132, 86, 138, 58, 149, 40, 142, 24, 148);
    for (const [x, y, l] of [[32, 142, 10], [35, 141, 14], [72, 140, 12], [76, 138, 16], [80, 137, 10]] as const) stroke(ctx, '#5d8a48', 2, x, y, x + (weather === 'wind' ? 6 : 1), y - l);
    if (weather === 'rain') for (let i = 0; i < 7; i++) {
      const py = 88 + ((t * 90 + i * 31) % 60);
      stroke(ctx, '#c9d8e2', 1, 30 + i * 8, py, 27 + i * 8, py + 8);
    }
    if (weather === 'wind') for (let i = 0; i < 4; i++) slab(ctx, '#f0d79c', 24 + ((t * 60 + i * 23) % 58), 118 + i * 7, 4, 2);
    // The door, standing open, with a hinge you could eat.
    poly(ctx, INK, 64, 82, 88, 82, 88, 160, 64, 148);
    poly(ctx, '#8a5a44', 67, 84, 86, 84, 86, 156, 67, 145);
    poly(ctx, '#b87a58', 67, 84, 70, 84, 70, 147, 67, 145);
    for (const y of [104, 126]) slab(ctx, '#5f3a36', 72, y, 14, 2);
    slab(ctx, INK, 78, 88, 10, 14);
    slab(ctx, '#b06a3c', 80, 90, 6, 10);
    // Head first, and only the tail to see.
    picture(ctx, `
      ..kkkkkk...k
      .kSSSSSSk.kS
      kSSuuuuSSkSS
      kwwwwwwwwSkS
      .kkkkkkkk..k`, { k: '#2c3448', S: '#c3cedb', u: '#6f86a8', w: '#f6fbff' }, 60, 90 + down(60));
    if (weather === 'sun') {
      poly(ctx, 'rgba(255,236,170,0.2)', 24, 150, 64, 150, 172, 330, 60, 330);
      poly(ctx, 'rgba(255,236,170,0.16)', 30, 160, 52, 160, 136, 322, 84, 322);
    }
  });
}

/** What the sun does to a tablecloth, on the days it finds the way in. */
function sunny(ctx: Ctx): void {
  aslant(ctx, () => {
    PANES.forEach((x, i) => {
      const to = TABLES[i];
      poly(ctx, 'rgba(255,232,150,0.13)', x - 14, PANE_Y + 10, x + 14, PANE_Y + 10, to + 24, TOP, to - 20, TOP);
      oval(ctx, 'rgba(255,226,130,0.6)', to + 2, TOP, 18, 5);
    });
  });
}

/** What comes in at the three of them after it has been in the sea: a patch each on the carpet, which will not lie still. */
function swims(ctx: Ctx, t: number): void {
  PANES.forEach((_, n) => {
    const [x, y] = [264 + n * 78, 325];
    for (let j = -5; j <= 5; j++) {
      const wide = Math.round(17 * (1 - (Math.abs(j) / 6) ** 2)) * 2;
      const dx = Math.round(Math.sin(t * 1.1 + j * 0.8 + n * 2) * 2 + j * 1.6) * 2;
      slab(ctx, 'rgba(255,226,170,0.17)', x + dx - wide, y + j * 2, wide * 2, 2);
      // Where two ripples cross there is more of it.
      for (const [q, w] of [[Math.sin(t * 0.9 + j * 0.7 + n), 8], [Math.sin(t * 1.4 - j * 0.9 + n * 1.7), 5]]) slab(ctx, 'rgba(255,240,196,0.34)', x + dx + Math.round((q * (wide - 8)) / 2) * 2 - w, y + j * 2, w * 2, 2);
    }
  });
}

/** What to do in the event. It is all in pictures, so as not to alarm anybody. */
function notice(ctx: Ctx, straight: boolean): void {
  const [x, y] = [218, 126 + down(218)];
  // Aslant with everything else and a bit over, until somebody puts it straight.
  const lean = straight ? 0 : 0.13;
  ctx.save();
  ctx.transform(1, lean, 0, 1, 0, -x * lean);
  slab(ctx, SHADE, x - 20, y - 20, 46, 58);
  slab(ctx, INK, x - 24, y - 26, 48, 60);
  slab(ctx, '#a35f3c', x - 22, y - 24, 44, 56);
  slab(ctx, '#d09462', x - 22, y - 24, 44, 2);
  slab(ctx, INK, x - 18, y - 20, 36, 48);
  slab(ctx, '#fbf2dc', x - 17, y - 19, 34, 46);
  // A boat with a problem.
  poly(ctx, '#33547e', x - 13, y - 8, x - 1, y - 14, x + 8, y - 10, x - 6, y - 2);
  poly(ctx, '#d8503c', x - 6, y - 12, x - 2, y - 14, x - 5, y - 19, x - 9, y - 17);
  for (let i = 0; i < 4; i++) poly(ctx, '#6fa8c4', x - 15 + i * 8, y - 1, x - 11 + i * 8, y - 5, x - 7 + i * 8, y - 1);
  slab(ctx, '#6fa8c4', x - 15, y - 1, 30, 2);
  // And what happens next.
  poly(ctx, '#7a4c2c', x - 4, y + 3, x + 4, y + 3, x, y + 7);
  slab(ctx, '#d8503c', x - 6, y + 9, 10, 6);
  slab(ctx, '#d8503c', x + 4, y + 10, 3, 3);
  slab(ctx, '#7a3c28', x - 6, y + 9, 10, 2);
  letters(ctx, '8:00', x, y + 22, INK);
  for (const [dx, dy] of [[-20, -22], [18, -22], [-20, 28], [18, 28]]) slab(ctx, BRASS.g, x + dx, y + dy, 2, 2);
  ctx.restore();
}

const ROLL = `
  ...hhhh.....
  ..hbbbbbw...
  .hbbdbbbww..
  .bbbbdbbbw..
  .bbbbbbbbbb.
  .BBbbbbbbBB.
  ..BBBBBBBB..`;
const CRUST = { h: '#f2d09a', b: '#c99a5c', d: '#9c6c40', B: '#8f623c', w: '#f6e6c4' };
const RED = { h: '#ff9a7a', b: '#e0563f', d: '#b0342f', B: '#8f4a34', w: '#f58a6c' };

/** What is on the three tables that have been laid since a Saturday. */
function breakfast(ctx: Ctx, roll: 'plain' | 'red' | null): void {
  aslant(ctx, () => {
    const [a, b, d] = TABLES;
    laid(ctx, a, TOP);
    picture(ctx, BOAT, LINEN, a + 1, TOP - 15 + down(a));
    // The bell. Once, it says, and it is underlined.
    picture(ctx, `
      ....kkk....
      ....kgk....
      ...kkkkk...
      ..kghggGk..
      .kghggggGk.
      .kghggggGk.
      kghgggggGGk
      kkkkkkkkkkk
      kBBBBBBBBBk
      .kkkkkkkkk.`, { k: INK, h: '#fff6cc', g: '#f4c64e', G: '#b9812f', B: '#7a4526' }, a - 27, TOP - 16 + down(a));
    // The teapot, and a spoon that has made up its mind.
    laid(ctx, b, TOP, '', false);
    picture(ctx, `
      .........c.........
      .........C.........
      .........c.........
      .........C.........
      ......kkkCkkk......
      ....kkRRRRRRRkk.kk.
      kk.kLRRRRRRRRRrkRRk
      RRkLLRRRRRRRRRRrkkR
      .RRLRRRRRRRRRRRRk.k
      .kRRRRwRRwRRwRRRk.k
      ..kRRwRwwRwwRwRrkRk
      ...kRRRRRRRRRRrrkk.
      ...kkRRRRRRRRrrkk..
      ....kkrrrrrrrrk....
      .....kkkkkkkkkk....`, { k: INK, c: '#f6fbff', C: '#8c96aa', L: '#f6a884', R: '#c8583c', r: '#8c3438', w: '#f6e6c4' }, b - 20, TOP - 28 + down(b));
    slab(ctx, INK, b + 17, TOP - 8, 10, 9);
    slab(ctx, '#ffffff', b + 18, TOP - 7, 7, 7);
    slab(ctx, '#7a3c28', b + 18, TOP - 7, 7, 2);
    // A roll with one bite out of it, and the only boat on board that went down properly.
    laid(ctx, d, TOP);
    if (roll) picture(ctx, ROLL, roll === 'red' ? RED : CRUST, d - 13, TOP - 14 + down(d));
    picture(ctx, TIPPED, LINEN, d + 13, TOP - 8 + down(d));
    // Sugar, combed.
    slab(ctx, INK, a + 20, TOP - 1, 8, 6);
    slab(ctx, '#fff8e6', a + 21, TOP, 6, 2);
    slab(ctx, '#e0b878', a + 23, TOP, 2, 2);
  });
}

// ---------------------------------------------------------------- the service

interface Post { x: number; y: number; duty: Duty; k?: 0 | 1 | 2; walking?: boolean; aside?: boolean; front?: boolean }
const between = (a: number, b: number, k: number): number => a + (b - a) * Math.min(1, Math.max(0, k));
/** Up on to something, or down off it, on eight legs. */
const hop = (from: readonly [number, number], to: readonly [number, number], k: number, high: number): readonly [number, number] => [between(from[0], to[0], k), between(from[1], to[1], k) - Math.sin(Math.min(1, Math.max(0, k)) * Math.PI) * high];

/** Where the till is reached from. */
const AT_TILL = [TILL[0] - 40, 224] as const;

/** Round by the till with a pound in one claw, and back with the pound in the other. */
function toTheTill(age: number): Post {
  if (age < 1.8) return { x: ON_CASE[0], y: ON_CASE[1], duty: 'coin', k: age > 0.7 && age < 0.9 ? 1 : 0, aside: age < 0.8 };
  const down1 = age - 1.8;
  if (down1 < 0.3) return { ...xy(hop(ON_CASE, [624, FLOOR], down1 / 0.3, 10)), duty: 'coin', walking: true };
  if (down1 < 1) return { x: between(624, 640, (down1 - 0.3) / 0.7), y: FLOOR, duty: 'coin', walking: true };
  if (down1 < 1.35) return { ...xy(hop([640, FLOOR], AT_TILL, (down1 - 1) / 0.35, 16)), duty: 'coin' };
  if (down1 < 2.6) return { x: AT_TILL[0], y: AT_TILL[1], duty: 'moment' };
  if (down1 < 2.95) return { ...xy(hop(AT_TILL, [640, FLOOR], (down1 - 2.6) / 0.35, 10)), duty: 'coin' };
  if (down1 < 3.6) return { x: between(640, 624, (down1 - 2.95) / 0.65), y: FLOOR, duty: 'coin', walking: true };
  if (down1 < 3.9) return { ...xy(hop([624, FLOOR], ON_CASE, (down1 - 3.6) / 0.3, 12)), duty: 'coin' };
  return { x: ON_CASE[0], y: ON_CASE[1], duty: 'coin' };
}
const xy = ([x, y]: readonly [number, number]) => ({ x, y });

/** Where he has got to with it when he puts it down in front of somebody at `x`, who may have gone no farther than the first table. */
const handsOver = (x: number): number => Math.min(HANDS_OVER, Math.max(200, x + 56));
/** Down off it, a dust, and all the way over to him with it as if there were candles. */
function withTheCase(age: number, to: number): Post & { bare?: boolean } {
  if (age < 0.4) return { ...xy(hop(ON_CASE, [628, FLOOR], age / 0.4, 10)), duty: 'stands' };
  if (age < 1.7) return { x: 626, y: FLOOR, duty: 'dusts', k: (Math.floor(age * 6) % 3) as 0 | 1 | 2 };
  if (age < 2) return { x: CASE_AT[0], y: FLOOR, duty: 'carries', bare: true };
  const long = (CASE_AT[0] - to) / 130;
  return { x: between(CASE_AT[0], to, (age - 2) / long), y: FLOOR + 2, duty: 'carries', bare: true, walking: age < 2 + long, k: age < 2 + long && Math.floor(age * 5) % 2 ? 1 : 0 };
}

/** Lines in which he is still at the table, doing it for somebody who has not come. */
const AT_WORK: readonly LineKey[] = ['aboard.slant', 'aboard.laid', 'aboard.who'];

/** Where he is and what he is doing there. */
export function postOf(f: Frame, t: number, weather: Weather = 'sun'): Post & { bare?: boolean } {
  const { story: s } = f;
  const key = f.line?.key;
  const age = f.still ? 9 : (f.line?.age ?? 9);
  const served = s.asked.includes('tipped');
  const idle: Post = served ? { x: AT_TABLE[0], y: AT_TABLE[1], duty: s.flags.weekend ? 'stands' : 'lays', k: Math.floor(t * 0.4) % 2 ? 1 : 0 } : { x: ON_CASE[0], y: ON_CASE[1], duty: 'waits', aside: Math.sin(t * 0.5) > 0.7 };
  // One never knows who they are, or whom they write for.
  if (!key && weather !== 'fog' && inspector(t)?.peeps) return { ...idle, duty: 'tie', k: Math.floor(t * 3) % 2 ? 1 : 0 };
  if (key && AT_WORK.includes(key)) return { x: AT_TABLE[0], y: AT_TABLE[1], duty: 'lays', k: Math.floor(t * 0.8) % 2 ? 1 : 0 };
  switch (key) {
    case 'aboard.him':
      if (age < 1.6) return { x: AT_TABLE[0], y: AT_TABLE[1], duty: 'fork', k: age < 1 ? 1 : 0 };
      if (age < 2) return { ...xy(hop(AT_TABLE, [528, FLOOR], (age - 1.6) / 0.4, 10)), duty: 'stands' };
      if (age < 2.4) return { ...xy(hop([528, FLOOR], ON_CASE, (age - 2) / 0.4, 14)), duty: 'stands' };
      return { ...idle, duty: age < 3 ? 'stands' : 'waits' };
    case 'use.service': return { ...idle, duty: served ? idle.duty : 'waits', aside: true };
    case 'use.service2': return { ...idle, duty: 'moment' };
    case 'use.service3': return { ...idle, duty: 'back', k: Math.floor(t * 3) % 2 ? 1 : 0 };
    case 'take.case': case 'talk.waiter': case 'waiter.says': return idle;
    case 'show.waiter.pancetta': return { ...idle, duty: 'blind', k: Math.sin(t * 1.4) > 0.5 ? 1 : 0 };
    case 'waiter.enough': return { ...idle, duty: 'stands' };
    case 'tip.pound': return toTheTill(age);
    case 'tip.change': return { ...idle, duty: 'stands' };
    case 'tip.tomato': return { ...idle, duty: 'takes' };
    // It comes to him rubbed already, and all there is to do is put it to bed.
    case 'tip.rubbed': return { ...idle, duty: age < 0.9 ? 'stands' : 'rubbed' };
    case 'tip.rubs': return { ...idle, duty: age < 2.6 ? 'rubs' : 'rubbed', k: ([0, 1, 2, 1] as const)[Math.floor(age * 7) % 4] };
    case 'tip.here': return { ...idle, duty: 'rubbed' };
    case 'tip.case': return withTheCase(age, handsOver(f.paco.x));
    case 'tip.light': {
      const [from, long] = [handsOver(f.paco.x), Math.max(0.5, Math.abs(handsOver(f.paco.x) - 528) / 150)];
      if (age < long) return { x: between(from, 528, age / long), y: FLOOR, duty: 'stands', walking: true };
      return age < long + 0.4 ? { ...xy(hop([528, FLOOR], AT_TABLE, (age - long) / 0.4, 16)), duty: 'stands' } : { ...idle, duty: 'lays', k: 0 };
    }
    case 'look.waiterDone': case 'look.waiterMonday': return { ...idle, duty: 'card' };
    case 'talk.waiterDone': return { ...idle, duty: 'stands' };
    default: return key?.startsWith('show.waiter.') ? { ...idle, duty: 'stands' } : idle;
  }
}

/** The till, with something to say for the first time in a long while. */
function rung(ctx: Ctx, age: number): void {
  const [x, y] = [TILL[0], 226];
  slab(ctx, INK, x - 20, y - 5, 40, 11);
  slab(ctx, '#b9c3cf', x - 18, y - 4, 36, 8);
  slab(ctx, '#4e5868', x - 16, y - 3, 32, 4);
  dot(ctx, BRASS.h, x - 10, y - 3);
  if (age < 2.6) for (const [dx, dy] of [[-16, -50], [0, -56], [16, -50]] as const) stroke(ctx, '#fff3b0', 2, x + 1 + dx, y + dy, x + 1 + dx * 1.4, y + dy - 6);
}

/** Whatever moves in it. */
export function drawWreck(ctx: Ctx, f: Frame, weather: Weather, t: number, says: (who: Speaker) => boolean): void {
  const { story: s } = f;
  const key = f.line?.key;
  const age = f.still ? 9 : (f.line?.age ?? 9);
  daylight(ctx, weather, t);
  aslant(ctx, () => {
    PANES.forEach((x, n) => pane(ctx, n, x, weather, t));
    SANDED.forEach((x, n) => sanded(ctx, x, n));
  });
  winkles(ctx, t, (s.count['look.porthole'] ?? 0) > 1 || key === 'look2.porthole');
  notice(ctx, s.asked.includes('straight'));
  if (weather === 'sun') sunny(ctx);
  if (weather === 'sun') aslant(ctx, () => swims(ctx, t));
  const rubbing = key === 'tip.rubs' || key === 'tip.here' || (key === 'tip.rubbed' && age > 0.9);
  breakfast(ctx, rubbing ? null : s.asked.includes('rubbed') ? 'red' : 'plain');
  const post = postOf(f, t, weather);
  const served = s.asked.includes('tipped');
  aslant(ctx, () => {
    if (key === 'tip.pound' && age > 3.4 && age < 5) rung(ctx, age - 3.4);
    // While he is telling us that it is light, he has it.
    if (!(served && key !== 'tip.case') && !post.bare) drawCase(ctx, ...CASE_AT);
    drawWaiter(ctx, post.x, post.y, post.duty, f.still && !says('crab') ? 0 : t, { talking: says('crab'), walking: post.walking && !f.still, k: post.k, aside: post.aside });
    // One more place, with a card.
    if (served && key !== 'tip.case') drawPlaced(ctx, TABLES[3] + 12, TOP + 5, !!s.flags.weekend);
    else if (key !== 'tip.case') laid(ctx, TABLES[3] + 14, TOP + 5);
    // Out of twelve tables, one fork that is having a good day.
    const k = f.still ? 0.5 : (t * 0.35) % 1;
    const s_ = k < 0.3 || k > 0.7 ? 0 : k < 0.4 || k > 0.6 ? 2 : 4;
    const [gx, gy] = [TABLES[1] - 18, TOP - 5];
    slab(ctx, '#ffffff', gx, gy, 2, 6);
    if (s_) {
      slab(ctx, '#ffffff', gx - s_, gy, s_ * 2 + 2, 2);
      slab(ctx, '#ffffff', gx, gy - s_, 2, s_ * 2 + 2);
    }
  });
}
