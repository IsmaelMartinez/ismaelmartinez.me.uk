/**
 * Her weekend, unpacked: the counter of the booth in the rain, from close to,
 * one picture to a line. It is a long time since 1974, and nobody here is in
 * any hurry to say so. When Paco has said how long he came for, it all stops.
 */
import { hash01 } from '../engine';
import { jaume, montserrat, type Face } from './booth-faces';
import { dot, oval, poly, slab, stroke, type Ctx } from './brush';
import { him } from './butcher-close';
import { banded, block } from './closer';
import { mouthAt } from './figure';
import { once } from './inside';
import { letters, wideOf } from './letters';
import type { LineKey } from './lines/en';
import { inked, within } from './pixels';
import { H, hatted, W } from './places';
import type { Frame, Mouth } from './render';
import { signed } from './signs';
import type { Speaker, Story } from './story';
import { mix } from './tones';

export type Shut = 'both' | 'open' | 'ticket' | 'stirs' | 'stamp' | 'kettle' | 'way' | 'hinge';
const TOLD: Partial<Record<LineKey, Shut>> = {
  'case.quiet': 'both', 'case.bigger': 'both', 'case.opens': 'open', 'case.both': 'both', 'case.ticket': 'ticket', 'case.stirs': 'stirs', 'case.use': 'both',
  'case.time': 'both', 'case.beach': 'both', 'case.missed': 'both', 'case.stamp': 'stamp', 'case.pity': 'both', 'case.kettle': 'kettle', 'case.you': 'both', 'case.way': 'way',
  'four.in': 'hinge', 'four.opens': 'hinge'
};
/** Which picture a line is told with, if it is one of these. */
export const unpacking = (s: Pick<Story, 'place'>, line: LineKey | null): Shut | null => ((s.place === 'harbour' || s.place === 'beach') && line && TOLD[line]) || null;

/** Where the words go: over whoever it is, and the title's where a title goes. */
export function boothMouth(who: Speaker, line: LineKey | null, s: Story, camera: number): Mouth | null {
  const shot = unpacking(s, line);
  if (!shot || who === 'title') return null;
  if (shot === 'way') return { x: camera + 320, y: 58 };
  if (who === 'paco') return { x: camera + 158, y: 300, from: camera + 170, beside: true };
  return { x: camera + (who === 'fisher' ? 196 : 452), y: 70 };
}

const INK = '#231628';
/** Teal boards, the lamp's own yellow, and wood by it. */
const BLUE = ['#3a7c8c', '#2c6478', '#1f4a60', '#173548'];
const PLANK = ['#ffd894', '#f0b468', '#c98246', '#96573a', '#5e3634'];

/** One of the hundred and something that nobody has come back for: heel to the right. */
function welly(c: Ctx, x: number, y: number, color: string, k: number): void {
  const [light, dark] = [mix(color, '#ffe0a0', k), mix(color, '#2c1c34', 0.45)];
  poly(c, INK, x - 2, y + 2, x - 2, y - 14, x + 12, y - 19, x + 12, y - 48, x + 36, y - 48, x + 36, y + 2);
  poly(c, color, x, y, x, y - 12, x + 14, y - 17, x + 14, y - 46, x + 34, y - 46, x + 34, y);
  poly(c, light, x + 14, y - 46, x + 21, y - 46, x + 20, y - 15, x + 6, y - 9, x, y - 8, x, y - 12, x + 14, y - 17);
  poly(c, dark, x + 28, y - 46, x + 34, y - 46, x + 34, y - 4, x + 28, y - 4);
  slab(c, '#e6d8bc', x, y - 4, 34, 4);
  slab(c, dark, x + 14, y - 40, 20, 2);
}
const LOST = ['#6a7a9c', '#b8564a', '#7a9a5e', '#a8763e', '#8a6a9a', '#c0a04a', '#5a90a0'];

/** Behind them: her shelves, by one lamp. */
function shelves(c: Ctx): void {
  slab(c, PLANK[2], 0, 0, W, H);
  for (let x = 0; x < W; x += 34) {
    slab(c, PLANK[3], x, 0, 2, H);
    slab(c, mix(PLANK[2], PLANK[1], 0.35), x + 2, 0, 4, H);
  }
  // The light, in three goes.
  poly(c, 'rgba(255,214,130,0.32)', 250, 34, 390, 34, 620, 300, 20, 300);
  poly(c, 'rgba(255,226,150,0.36)', 280, 34, 360, 34, 520, 300, 120, 300);
  for (const [y, n] of [[112, 0], [196, 3]]) {
    for (let i = 0; i < 12; i++) {
      const x = 44 + i * 47;
      if (hash01(i, n + 5) < 0.12) continue;
      const near = 1 - Math.min(1, Math.abs(x - 320) / 330);
      welly(c, x, y, mix(LOST[(i * 3 + n) % 7], near > 0.5 ? '#e0a060' : '#6a4038', near > 0.5 ? 0.18 : 0.3), 0.2 + near * 0.4);
    }
    slab(c, INK, 0, y, W, 10);
    slab(c, PLANK[1], 0, y, W, 4);
    slab(c, PLANK[3], 0, y + 4, W, 4);
  }
}

/** The counter, worn in the middle by fifty years of change. */
function counter(c: Ctx, y: number): void {
  slab(c, INK, 0, y - 2, W, H);
  slab(c, PLANK[1], 0, y, W, 20);
  slab(c, PLANK[0], 0, y, W, 4);
  slab(c, PLANK[0], 190, y + 4, 260, 4);
  for (const [x, dy, w] of [[60, 10, 90], [240, 13, 120], [430, 9, 80], [540, 14, 60]]) slab(c, PLANK[2], x, y + dy, w, 2);
  slab(c, PLANK[3], 0, y + 20, W, 8);
  slab(c, PLANK[4], 0, y + 26, W, 2);
}

/** The outside of the window. */
function booth(c: Ctx): void {
  // Under the counter, boards, and the notice that has never been read by anybody it is about.
  slab(c, BLUE[1], 0, 292, W, 68);
  slab(c, BLUE[3], 0, 292, W, 8);
  for (let x = 8; x < W; x += 40) {
    slab(c, BLUE[3], x, 292, 3, 68);
    slab(c, BLUE[0], x + 3, 300, 3, 60);
  }
  for (const [x, lit] of [[0, 1], [602, 0]]) {
    slab(c, INK, x - 2, 0, 42, 296);
    slab(c, BLUE[lit ? 0 : 1], x, 0, 38, 294);
    slab(c, BLUE[2], x + (lit ? 28 : 0), 0, 10, 294);
    if (!lit) slab(c, '#f0b468', x, 40, 3, 222);
    else slab(c, '#f0b468', x + 35, 40, 3, 222);
  }
  // The awning, scalloped, and as wet as it can be.
  slab(c, INK, 0, 0, W, 26);
  for (let i = 0; i < 11; i++) {
    const x = i * 60 - 10;
    const [a, b] = i % 2 ? ['#b8394a', '#7c2638'] : ['#d8d2d0', '#a49cae'];
    poly(c, INK, x, 0, x + 60, 0, x + 60, 26, x + 50, 38, x + 30, 44, x + 10, 38, x, 26);
    poly(c, b, x, 0, x + 60, 0, x + 60, 24, x + 49, 35, x + 30, 41, x + 11, 35, x, 24);
    poly(c, a, x, 0, x + 60, 0, x + 60, 18, x + 49, 28, x + 30, 33, x + 11, 28, x, 18);
  }
}

/** A cup: 0 his, 1 hers, 2 the one that has been at the back. `x` is its middle and `y` what it stands on. */
const CUPS = [['#e8705c', '#ff9c84', '#a83c4a'], ['#e6eaea', '#ffffff', '#a9b2c4'], ['#6fae78', '#a0d498', '#3c7058']] as const;
function cup(c: Ctx, which: number, x: number, y: number, k = 1, empty = false): void {
  const [m, l, d] = CUPS[which];
  const p = (color: string, ...pts: number[]) => poly(c, color, ...pts.map((v, i) => (i % 2 ? y : x) + v * k));
  const way = which === 0 ? -1 : 1;
  p(INK, 13 * way, -21, 23 * way, -20, 25 * way, -10, 20 * way, -3, 10 * way, -3);
  p(d, 13 * way, -19, 21 * way, -18, 23 * way, -11, 19 * way, -5, 11 * way, -5);
  p(INK, 14 * way, -16, 18 * way, -15, 18 * way, -11, 13 * way, -8);
  p(INK, -16, -26, 16, -26, 14, -4, 9, 2, -9, 2, -14, -4);
  p(m, -14, -23, 14, -23, 12, -5, 8, 0, -8, 0, -12, -5);
  p(l, -14, -23, -6, -23, -6, -3, -9, -2, -12, -5);
  p(d, 7, -23, 14, -23, 12, -5, 8, 0, 4, 0);
  oval(c, INK, x, y - 24 * k, 16 * k, 5 * k);
  oval(c, l, x, y - 24 * k, 14 * k, 4 * k);
  oval(c, empty ? '#c9c0c4' : '#8a4a2a', x, y - 23.5 * k, 11 * k, 2.6 * k);
}

/** Steam, which has a shape for as long as it can remember it. */
function steam(ctx: Ctx, x: number, y: number, t: number, seed: number, tall = 44): void {
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.22 + i / 3 + seed * 0.37) % 1;
    const w = k < 0.2 ? 3 : k < 0.75 ? 4 : 2;
    const sx = x + Math.round(Math.sin(k * 6 + seed + i * 2) * 3) * 2;
    slab(ctx, k < 0.6 ? 'rgba(255,248,232,0.72)' : 'rgba(255,248,232,0.4)', sx, y - k * tall, w, 10 - k * 4);
    slab(ctx, 'rgba(255,248,232,0.4)', sx + 2, y - k * tall - 7, 2, 7);
  }
}

/** In front of everything, on its way to the boats. */
function rain(ctx: Ctx, t: number, many: number, from = 0, to = W, color = 'rgba(206,224,236,0.62)'): void {
  for (let i = 0; i < many; i++) {
    const fast = 380 + hash01(i, 3) * 160;
    const y = ((hash01(i, 5) * 460 + t * fast) % 460) - 60;
    const x = from + hash01(i, 7) * (to - from) - y * 0.08;
    const long = 12 + hash01(i, 9) * 16;
    slab(ctx, color, x, y, 2, long);
    slab(ctx, color, x - 2, y + long, 2, long * 0.6);
  }
}
/** Off the edge of the awning, each from a scallop of its own. */
function drips(ctx: Ctx, t: number): void {
  for (let i = 0; i < 11; i++) {
    const k = (t * (0.45 + hash01(i, 11) * 0.3) + hash01(i, 13)) % 1;
    const x = i * 60 + 19;
    if (k < 0.45) slab(ctx, '#dcecf2', x, 40, 2, 2 + Math.floor(k * 6) * 2);
    else slab(ctx, '#dcecf2', x, 42 + ((k - 0.45) / 0.55) ** 2 * 320, 2, 8);
  }
}

/** The case: small, brown, and shut since a Saturday. Its middle, and what it stands on. */
function suitcase(c: Ctx): void {
  poly(c, INK, -20, -70, -14, -80, 14, -80, 20, -70, 14, -68, 10, -74, -10, -74, -14, -68);
  slab(c, INK, -66, -68, 132, 70, 4);
  slab(c, '#8a5030', -64, -66, 128, 66, 4);
  slab(c, '#b87444', -64, -66, 128, 22, 4);
  slab(c, '#d99a62', -60, -66, 118, 3);
  slab(c, INK, -64, -46, 128, 2);
  slab(c, '#6a3a2c', -64, -8, 128, 8);
  for (const x of [-46, 34]) {
    slab(c, INK, x - 1, -68, 14, 70);
    slab(c, '#5e3430', x, -66, 12, 66);
    slab(c, '#8a5444', x, -66, 4, 66);
    slab(c, INK, x - 1, -50, 14, 12);
    slab(c, '#f0c860', x + 1, -48, 10, 8);
    slab(c, '#fff0b0', x + 1, -48, 10, 2);
  }
  for (const [x, y] of [[-64, -66], [54, -66], [-64, -10], [54, -10]]) slab(c, '#d9a860', x, y, 10, 10, 3);
  // The label, and the key, for somebody who means to come back.
  poly(c, INK, -16, -40, 26, -42, 27, -18, -15, -16);
  poly(c, '#fff2d2', -14, -38, 24, -40, 25, -20, -13, -18);
  for (const [y, w] of [[-34, 28], [-29, 20], [-24, 24]]) slab(c, '#8a6a70', -9, y, w, 2);
  stroke(c, '#e6d8b0', 2, 16, -72, 22, -60, 20, -54);
  oval(c, '#ffd766', 20, -52, 4, 4);
  oval(c, '#8a5030', 20, -52, 1.6, 1.6);
  slab(c, '#ffd766', 19, -48, 2, 8);
  slab(c, '#ffd766', 21, -43, 3, 2);
}

/** Paco from behind, with the rain going down his neck. */
function behind(c: Ctx): void {
  poly(c, INK, -98, 160, -92, 74, -66, 52, -22, 42, 26, 42, 68, 54, 90, 78, 96, 160);
  poly(c, '#8a4a34', -96, 160, -90, 76, -65, 54, -22, 44, 26, 44, 66, 56, 88, 80, 94, 160);
  poly(c, '#b86a3c', 4, 46, 26, 44, 66, 56, 88, 80, 94, 160, 60, 160, 54, 84);
  poly(c, '#e09a50', 40, 50, 66, 56, 88, 80, 92, 110, 82, 86, 62, 62);
  poly(c, '#6a3a30', -26, 40, 28, 40, 30, 52, 0, 58, -28, 52);
  poly(c, '#d0c4c0', -24, 38, 26, 38, 26, 46, 0, 50, -25, 46);
  slab(c, '#a8705c', -20, 20, 42, 22);
  slab(c, '#d09070', 8, 20, 14, 20);
  for (const x of [-46, 46]) {
    block(c, '#8a5a50', x, 6, 9, 13);
    block(c, x > 0 ? '#e0a076' : '#a8705c', x, 5, 7, 11);
  }
  const curls: readonly (readonly [number, number, number])[] = [[-30, 6, 17], [-10, 14, 17], [12, 14, 17], [30, 4, 17], [-36, -14, 17], [36, -16, 17], [-24, -32, 18], [0, -40, 18], [22, -34, 18], [-8, -12, 20], [14, -12, 20]];
  for (const [x, y, r] of curls) block(c, '#1e1420', x + 1, y + 1, r + 1);
  for (const [x, y, r] of curls) block(c, '#38262c', x - 1, y - 1, r - 1);
  for (const [x, y, r] of curls) {
    stroke(c, x > 4 ? '#a06a44' : '#58403e', 3, x - r * 0.5, y - r * 0.3, x, y - r * 0.6, x + r * 0.5, y - r * 0.3);
    stroke(c, '#1e1420', 2, x - r * 0.2, y + r * 0.4, x + r * 0.4, y + r * 0.2);
  }
}

/** Off the point of a steeple and on his head, from in front or from behind: `y` is where the brim sits. The feathers are on the one side of it. */
function felt(c: Ctx, x: number, y: number, front: boolean): void {
  const p = (color: string, ...pts: number[]) => poly(c, color, ...pts.map((v, i) => (i % 2 ? y + v : x + v * (front ? 1 : -1))));
  p(INK, 26, -14, 42, -34, 62, -38, 88, -30, 92, -20, 70, -12, 40, -2);
  p('#4c94c4', 28, -14, 43, -32, 62, -36, 86, -28, 89, -21, 69, -14, 40, -4);
  p('#9fd8ee', 40, -28, 62, -36, 86, -28, 62, -30);
  p(INK, 22, -12, 30, -44, 48, -56, 66, -54, 62, -42, 46, -16, 34, -4);
  p('#dc4f48', 24, -12, 32, -43, 48, -54, 63, -52, 60, -42, 44, -17, 34, -6);
  p('#ff8f74', 32, -43, 48, -54, 63, -52, 46, -46, 32, -20);
  p(INK, -42, 4, -40, -42, -28, -54, -8, -46, 12, -54, 32, -48, 42, -30, 43, 4);
  p('#8f6240', -40, 2, -38, -41, -28, -51, -8, -43, 12, -51, 31, -46, 40, -29, 41, 2);
  p('#c08c5c', -39, -10, -38, -41, -28, -51, -15, -46, -22, -10);
  p('#5f3f34', 23, -10, 26, -45, 31, -46, 40, -29, 41, 2, 23, 2);
  p('#a83440', -41, 2, -40, -13, 40, -13, 41, 2);
  p('#e2574a', -41, -2, -40, -13, 14, -13, 14, -2);
  p(INK, -70, 2, -50, -4, 50, -4, 70, 0, 60, 13, 20, 18, -24, 18, -62, 13);
  p('#8f6240', -67, 3, -50, -2, 50, -2, 67, 2, 58, 11, 20, 16, -24, 16, -60, 11);
  p('#c08c5c', -67, 3, -50, -2, 20, -2, 6, 4, -40, 6);
  p('#5f3f34', 66, 3, 58, 11, 20, 16, -24, 16, -60, 11, -10, 11, 34, 8);
}

/** Where the two of them look, and what they let be seen, line by line. */
const LOOKS: Partial<Record<LineKey, readonly [him: Omit<Face, 'mouth'>, her: Omit<Face, 'mouth'>]>> = {
  'case.quiet': [{ eyes: [2, 4] }, { eyes: [2, 4] }],
  'case.bigger': [{ eyes: [3, 0] }, { eyes: [2, 4], up: -2 }],
  'case.both': [{ eyes: [3, 0], up: -4 }, { eyes: [-3, 1] }],
  'case.use': [{ eyes: [0, 5] }, { eyes: [2, 4] }],
  'case.time': [{ eyes: [3, 0], up: -3 }, { eyes: [3, 3] }],
  'case.beach': [{ eyes: [-1, 3] }, { eyes: [3, 3] }],
  'case.missed': [{ eyes: [3, 0], up: -5 }, { eyes: [3, 0], up: -2 }],
  'case.pity': [{ eyes: [3, 0], smile: 1 }, { eyes: [3, 0], smile: 1 }],
  'case.you': [{ eyes: [-1, 3], smile: 1 }, { eyes: [3, 3], smile: 1 }]
};
/** As long as a line is likely to take to say. After it nobody goes on chewing. */
const SAYS: Partial<Record<LineKey, number>> = { 'case.bigger': 1.3, 'case.both': 1.1, 'case.use': 1.3, 'case.time': 1.5, 'case.missed': 1.2, 'case.pity': 0.8, 'case.you': 2.2, 'case.way': 1.9 };
/** What is left of it on the counter after it has been opened. */
const SHUTS: readonly LineKey[] = ['case.quiet', 'case.bigger'];
const DONE: readonly LineKey[] = ['case.pity', 'case.you'];

/** The two of them, with it between them. */
function both(ctx: Ctx, f: Frame, t: number, line: LineKey, age: number): void {
  once(ctx, 'booth shelves', 0, 0, W, H, shelves);
  // The lamp.
  slab(ctx, INK, 319, 0, 3, 52);
  poly(ctx, INK, 292, 72, 304, 50, 336, 50, 350, 72);
  poly(ctx, '#2f7a5c', 295, 70, 306, 52, 335, 52, 346, 70);
  poly(ctx, '#58a878', 295, 70, 306, 52, 314, 52, 306, 70);
  slab(ctx, '#fff8d8', 304, 72, 34, 4);
  const talk = (who: Speaker) => (f.speaking === who && !f.still && age < (SAYS[line] ?? 1) ? mouthAt({ clock: f.clock, talking: true }) : 0);
  const [his, hers] = LOOKS[line]!;
  const blink = (n: number) => !f.still && line !== 'case.quiet' && Math.sin(t * 1.3 + n) > 0.988;
  const [m, n] = [talk('fisher'), talk('captain')];
  // She has taken her time over it, and he has never been any good at waiting.
  const steals = line === 'case.both' && age > 1.2;
  const melts = (line === 'case.pity' && age > 1) || line === 'case.you';
  const key = Object.keys(LOOKS).indexOf(line) * 10;
  inked(ctx, 'booth jaume', key + m + (blink(0) ? 4 : 0), 186, 150, [94, 76, 92, 194], banded(c => jaume(c, { ...his, mouth: m, shut: blink(0) })));
  inked(ctx, 'booth captain', key + n + (blink(2) ? 4 : 0) + (melts ? 5 : 0) + (steals ? 200 : 0), 458, 150, [94, 78, 98, 194], banded(c => montserrat(c, { ...her(hers, melts, steals), mouth: n, shut: blink(2) })));
  counterOf(ctx, line, t);
  once(ctx, 'booth front', 0, 0, W, H, booth);
  // What the window puts on the wet boards under it.
  poly(ctx, 'rgba(255,206,120,0.2)', 60, 300, 580, 300, 620, H, 20, H);
  const hat = hatted(f.story);
  inked(ctx, 'booth paco', hat ? 1 : 0, 92, 284, [100, 62, 100, 82], banded(c => {
    behind(c);
    if (hat) felt(c, 0, -20, false);
  }));
  if (!f.still) for (let i = 0; i < 6; i++) {
    const k = (t * 1.6 + hash01(i, 41)) % 1;
    slab(ctx, '#dcecf2', 50 + i * 17 + (k > 0.3 ? (i % 2 ? 6 : -6) * k : 0), (i % 5 ? 236 : 246) - Math.sin(k * Math.PI) * 10, 2, 2);
  }
  drips(ctx, t);
  rain(ctx, t, 34);
}
const her = (face: Omit<Face, 'mouth'>, melts: boolean, steals: boolean): Omit<Face, 'mouth'> => (melts ? { ...face, smile: 2 } : steals ? { ...face, eyes: [3, 0] } : face);

function counterOf(ctx: Ctx, line: LineKey, t: number): void {
  once(ctx, 'booth counter', 0, 258, W, 40, c => counter(c, 262));
  const away = DONE.includes(line);
  inked(ctx, 'booth cup', 0, 0, 0, [0, 0, W, H], c => {
    cup(c, 0, 128 + 112, 276, 0.9, true);
    cup(c, 1, 404, 276, 0.9);
  });
  if (line !== 'case.you') steam(ctx, 402, 248, t, 1);
  if (away) {
    inked(ctx, 'booth stamped', 0, 322, 278, [44, 24, 44, 12], c => small(c));
    if (line === 'case.you') {
      inked(ctx, 'booth third', 0, 286, 280, [30, 40, 30, 10], c => cup(c, 2, 0, 0, 0.9));
      for (const x of [240, 284, 402]) steam(ctx, x, 250, t, x);
    }
    return;
  }
  if (SHUTS.includes(line)) inked(ctx, 'booth case', 0, 322, 276, [70, 86, 70, 8], suitcase);
  else inked(ctx, 'booth case open', 0, 322, 276, [80, 100, 80, 8], ajar);
}

/** The ticket from where they are, lying on the counter, with what has just happened to it. */
function small(c: Ctx): void {
  poly(c, '#d8b884', -30, -12, 28, -14, 36, 0, -36, 2);
  poly(c, '#ffe8b8', -28, -12, 27, -13, 33, -2, -33, 0);
  for (const x of [-16, 12]) slab(c, '#c9a878', x, -12, 2, 12);
  poly(c, '#c0344a', -12, -9, 9, -10, 9, -8, -12, -7);
  poly(c, '#c0344a', -14, -5, 10, -6, 10, -4, -14, -3);
}

/** From the front, open: the back of its lid, and a sleeve that has not made up its mind. */
function ajar(c: Ctx): void {
  poly(c, INK, -62, -42, -72, -94, 72, -94, 62, -42);
  poly(c, '#8a5030', -60, -42, -70, -92, 70, -92, 60, -42);
  poly(c, '#b87444', -68, -84, -70, -92, 70, -92, 68, -84);
  for (const x of [-46, 34]) poly(c, '#5e3430', x, -42, x - (x < 0 ? 5 : -3), -92, x + 13 + (x < 0 ? -4 : 4), -92, x + 12, -42);
  slab(c, INK, -66, -44, 132, 46, 4);
  slab(c, '#8a5030', -64, -42, 128, 42, 4);
  slab(c, '#d99a62', -62, -42, 124, 3);
  slab(c, '#6a3a2c', -64, -8, 128, 8);
  for (const x of [-46, 34]) {
    slab(c, '#5e3430', x, -42, 12, 42);
    slab(c, '#f0c860', x + 1, -38, 10, 6);
  }
  poly(c, INK, -20, -47, 8, -47, 12, -22, 10, -12, -14, -12, -17, -24);
  poly(c, '#d9703a', -18, -45, 6, -45, 10, -22, -15, -22);
  poly(c, '#f2a05c', -18, -45, -8, -45, -6, -22, -15, -22);
  poly(c, '#fff3d6', -15, -22, 10, -22, 8, -14, -12, -14);
}

/** Two hands that have opened a great many hatches. */
const HERS = ['#ffd8bc', '#eeb090', '#c07a64', '#8a5450'] as const;
const HIS = ['#f0b892', '#d89a78', '#a5654c', '#744440'] as const;
function hand(c: Ctx, tones: readonly string[], x: number, y: number, way: 1 | -1): void {
  const [S, s, d, D] = tones;
  poly(c, D, x - 30 * way, y - 4, x + 20 * way, y - 6, x + 22 * way, y + 20, x - 12 * way, y + 28, x - 34 * way, y + 22);
  poly(c, s, x - 30 * way, y - 2, x + 18 * way, y - 4, x + 20 * way, y + 18, x - 12 * way, y + 25, x - 33 * way, y + 20);
  for (let i = 0; i < 4; i++) {
    const fx = x + (-14 + i * 11) * way - 6;
    slab(c, D, fx, y - 18, 13, 26, 4);
    slab(c, i % 2 ? s : S, fx + 1, y - 17, 10, 22, 3);
    slab(c, S, fx + 1, y - 17, 5, 15);
    slab(c, d, fx + 2, y - 5, 8, 2);
    slab(c, mix(S, '#ffffff', 0.4), fx + 3, y - 16, 4, 3);
  }
}
/** The cuff that goes with it. */
function cuff(c: Ctx, x: number, y: number, way: 1 | -1, tones: readonly [string, string, string]): void {
  const p = (color: string, ...pts: number[]) => poly(c, color, ...pts.map((v, i) => (i % 2 ? y + v : x + v * way)));
  p(INK, -26, -8, -26, 32, -340, 182, -340, 60);
  p(tones[1], -28, -5, -28, 29, -340, 178, -340, 64);
  p(tones[0], -28, -5, -28, 6, -340, 104, -340, 64);
  p(tones[2], -28, 20, -28, 29, -340, 178, -340, 146);
  // It was cut for a longer arm, and what is left over lies in folds behind the cuff.
  for (const [x, long] of [[-44, 0.8], [-62, 0.5], [-96, 0.7], [-140, 0.4]] as const) {
    const [over, under] = [-7 + (-28 - x) * 0.22, 29 + (-28 - x) * 0.478];
    const to = over + (under - over) * long;
    p(tones[2], x, over + 5, x - 5, over + 6, x - 13, to, x - 9, to + 2);
    p(tones[0], x - 6, over + 6, x - 10, over + 7, x - 17, to - 4, x - 14, to - 2);
  }
  p(INK, -20, -12, -34, -10, -36, 34, -22, 36);
  p(tones[0], -22, -9, -32, -7, -34, 12, -23, 12);
  p(tones[1], -23, 12, -34, 12, -34, 31, -24, 33);
}
const OIL = ['#ffde72', '#f2c23c', '#cc8f22'] as const;
const WOOL = ['#5f9db4', '#3f7a94', '#2b5268'] as const;

/** From above: the counter fills it, and the lamp is where you would expect. */
function top(c: Ctx): void {
  slab(c, PLANK[1], 0, 0, W, H);
  for (const [y, k] of [[0, 0.25], [72, 0], [150, 0.12], [228, 0.02], [304, 0.2]]) {
    slab(c, mix(PLANK[1], PLANK[2], k), 0, y, W, 78);
    slab(c, PLANK[3], 0, y, W, 2);
    slab(c, mix(PLANK[1], PLANK[0], 0.5), 0, y + 2, W, 2);
  }
  for (let i = 0; i < 26; i++) slab(c, mix(PLANK[1], PLANK[2], 0.5), hash01(i, 61) * 600, Math.round(hash01(i, 63) * 170) * 2, 30 + hash01(i, 65) * 90, 2);
  poly(c, 'rgba(255,240,180,0.3)', 150, 0, 490, 0, 590, 120, 590, 240, 490, H, 150, H, 50, 240, 50, 120);
  poly(c, 'rgba(255,246,204,0.34)', 210, 30, 430, 30, 510, 120, 510, 240, 430, 330, 210, 330, 130, 240, 130, 120);
  // Where cups have been.
  for (const [x, y] of [[84, 96], [560, 268], [104, 118]]) {
    oval(c, '#c98246', x, y, 26, 17);
    oval(c, PLANK[1], x, y, 22, 13);
  }
}

/** The inside of the case, with nothing in it or everything. */
const IN = { x: 128, y: 128, w: 384, h: 196 };
function inside(c: Ctx): void {
  const { x, y, w, h } = IN;
  slab(c, INK, x - 20, y - 14, w + 40, h + 40, 12);
  slab(c, '#8a5030', x - 18, y - 12, w + 36, h + 36, 12);
  slab(c, '#b87444', x - 18, y - 12, w + 36, 6, 6);
  slab(c, '#5e3430', x - 18, y + h + 16, w + 36, 8, 6);
  slab(c, INK, x - 2, y - 2, w + 4, h + 4);
  // Paper with a pattern on it, for a drawer in a boarding house.
  slab(c, '#d8c8a8', x, y, w, h);
  slab(c, '#a89484', x, y, w, 16);
  slab(c, '#a89484', x, y, 14, h);
  for (let j = 0; j < 6; j++) for (let i = 0; i < 12; i++) {
    const [px, py] = [x + 30 + i * 31 + (j % 2) * 15, y + 30 + j * 30];
    if (px > x + w - 10) continue;
    slab(c, '#c08a80', px - 3, py, 8, 2);
    slab(c, '#c08a80', px, py - 3, 2, 8);
    dot(c, '#8aa084', px + 5, py + 5);
  }
}
function lid(c: Ctx, up: number): void {
  const { x, w } = IN;
  const high = [0, 40, 84, 118][up];
  if (!high) return;
  const y = 112;
  poly(c, INK, x - 20, y + 4, x - 34 - up * 2, y - high, x + w + 34 + up * 2, y - high, x + w + 20, y + 4);
  poly(c, '#8a5030', x - 18, y + 2, x - 31 - up * 2, y - high + 2, x + w + 31 + up * 2, y - high + 2, x + w + 18, y + 2);
  poly(c, '#b8a48e', x - 6, y - 2, x - 18 - up * 2, y - high + 12, x + w + 18 + up * 2, y - high + 12, x + w + 6, y - 2);
  // A pocket for whatever one does not want to find at once.
  if (up > 1) {
    poly(c, '#96827a', x + 60, y - 4, x + 54, y - high * 0.55, x + w - 54, y - high * 0.55, x + w - 60, y - 4);
    poly(c, '#c8b49a', x + 62, y - 4, x + 57, y - high * 0.5, x + w - 57, y - high * 0.5, x + w - 62, y - 4);
    slab(c, '#96827a', x + w / 2 - 6, y - high * 0.5 - 2, 14, 10);
  }
  for (const hx of [x + 60, x + w - 76]) {
    slab(c, INK, hx, y - 6, 20, 14);
    slab(c, '#f0c860', hx + 2, y - 4, 16, 10);
  }
}
/** Everything one needs. */
function packed(c: Ctx): void {
  // A costume, striped, with a belt: it would have been the talk of the beach.
  poly(c, INK, 158, 158, 176, 150, 184, 176, 236, 176, 244, 150, 262, 158, 268, 208, 258, 240, 286, 284, 238, 306, 212, 284, 184, 306, 136, 284, 164, 240, 152, 208);
  poly(c, '#34537e', 160, 160, 174, 153, 182, 179, 238, 179, 246, 153, 260, 160, 265, 208, 255, 240, 282, 283, 238, 303, 212, 281, 184, 303, 140, 283, 167, 240, 155, 208);
  for (const y of [190, 214]) {
    poly(c, '#fff6e6', 157, y, 263, y, 264, y + 11, 156, y + 11);
    slab(c, '#d8cad0', 226, y, 37, 11);
  }
  poly(c, '#fff6e6', 160, 258, 266, 258, 273, 269, 152, 269);
  slab(c, '#d9443f', 165, 236, 92, 9);
  slab(c, '#ff8a72', 165, 236, 60, 3);
  slab(c, '#ffd766', 204, 233, 16, 15);
  slab(c, '#d9443f', 208, 237, 8, 7);
  poly(c, '#24406a', 226, 179, 238, 179, 246, 153, 260, 160, 265, 190, 264, 214, 256, 236, 244, 236);
  // And the coat, folded by somebody who was going to unfold it on the Saturday.
  poly(c, INK, 296, 162, 482, 156, 496, 176, 494, 296, 474, 308, 304, 310, 292, 292);
  poly(c, '#d9703a', 299, 165, 480, 159, 493, 177, 491, 294, 472, 305, 306, 307, 295, 291);
  poly(c, '#f2a05c', 299, 165, 400, 162, 392, 200, 380, 306, 306, 307, 295, 291);
  poly(c, '#a8472e', 440, 160, 480, 159, 493, 177, 491, 294, 472, 305, 450, 305, 462, 240);
  // A sleeve across it, with its hand in, as it were.
  poly(c, INK, 494, 222, 470, 236, 330, 254, 330, 290, 470, 292, 494, 290);
  poly(c, '#e88848', 491, 226, 470, 239, 333, 257, 333, 287, 470, 289, 491, 287);
  poly(c, '#a8472e', 491, 262, 470, 272, 333, 278, 333, 287, 470, 289, 491, 287);
  poly(c, '#fff3d6', 333, 257, 352, 254, 352, 287, 333, 287);
  poly(c, '#e2ccaa', 333, 278, 352, 277, 352, 287, 333, 287);
  // Lapels that have been in fashion twice since, without going anywhere.
  poly(c, INK, 336, 158, 392, 156, 398, 226, 360, 206, 318, 200);
  poly(c, '#fff3d6', 339, 161, 389, 159, 394, 220, 360, 202, 323, 197);
  poly(c, INK, 398, 156, 452, 156, 470, 194, 430, 206, 400, 226);
  poly(c, '#e2ccaa', 401, 159, 449, 159, 465, 192, 429, 203, 403, 220);
  for (const y of [242, 304]) {
    oval(c, INK, 404, y - 4, 8, 7);
    oval(c, '#fff3d6', 403, y - 5, 6, 5);
    for (const dx of [-2, 2]) dot(c, '#8a5a50', 403 + dx, y - 6);
  }
  // The ticket of the shop, still on it.
  stroke(c, '#fff6e6', 2, 474, 196, 486, 206);
  poly(c, INK, 478, 204, 498, 200, 506, 222, 484, 228);
  poly(c, '#fffaf0', 480, 206, 496, 202, 503, 220, 485, 225);
  slab(c, '#d9443f', 486, 211, 10, 2);
  slab(c, '#8a6a70', 488, 216, 9, 2);
}

function open(ctx: Ctx, age: number): void {
  once(ctx, 'booth top', 0, 0, W, H, top);
  // It was shut in the picture before this one, and by the time anybody has read two words it is open.
  const up = Math.min(3, 1 + Math.floor(age / 0.18));
  inked(ctx, 'booth lid', up, 0, 0, [0, 0, W, H], c => {
    inside(c);
    packed(c);
    lid(c, up);
  });
  // Her hands, at either end of it, not quite touching.
  inked(ctx, 'booth hands', 0, 0, 0, [0, 0, W, H], banded(c => {
    cuff(c, 96, 296, 1, OIL);
    hand(c, HERS, 102, 300, 1);
    cuff(c, 544, 296, -1, OIL);
    hand(c, HERS, 538, 300, -1);
  }));
}

/** One, and very flat: it has had a suitcase on it for fifty years. */
function paper(c: Ctx, k: number): void {
  const p = (color: string, ...pts: number[]) => poly(c, color, ...pts.map(v => v * k));
  p('#b08a5c', -112, -50, 108, -56, 114, 50, -108, 56);
  p('#ffe8b8', -110, -48, 106, -54, 111, 47, -106, 53);
  p('#fff4d6', -110, -48, 40, -52, 20, -10, -108, 2);
  // Folded once, for a purse.
  p('#e2c48e', -4, -51, 0, -51, 4, 50, 0, 50);
  for (let i = 0; i < 9; i++) oval(c, '#a67a4e', (78 + i * 0.6) * k, (-44 + i * 11.4) * k, 2 * k, 2 * k);
  // The ferry, in the corner, the right way up.
  p('#34537e', -98, -26, -56, -28, -62, -16, -92, -15);
  p('#d9443f', -84, -40, -76, -40, -76, -28, -84, -28);
  p('#34537e', -96, -12, -58, -13, -58, -10, -96, -9);
}
function ticket(ctx: Ctx, age: number): void {
  once(ctx, 'booth top', 0, 0, W, H, top);
  inked(ctx, 'booth empty', 0, 0, 0, [0, 0, W, H], c => {
    inside(c);
    lid(c, 3);
    // A paler place, where it has lain.
    poly(c, '#efe2c4', 210, 174, 436, 166, 444, 280, 214, 288);
  });
  inked(ctx, 'booth ticket', 0, 324, 226, [118, 60, 120, 62], c => paper(c, 1));
  letters(ctx, signed('goback'), 348, 220, '#34537e', 2);
  letters(ctx, signed('onmonday'), 326, 256, '#c0344a', 3);
  // Two fingers come for it, and think again.
  const near = Math.min(1, Math.max(0, age - 0.9) / 0.8);
  const back = Math.min(1, Math.max(0, age - 2.4) / 0.8);
  const x = 640 - Math.round(near * 32 - back * 14) * 2;
  inked(ctx, 'booth finger', 0, x, 282, [70, 30, 180, 90], banded(c => {
    cuff(c, 34, 0, -1, OIL);
    hand(c, HERS, 18, 6, -1);
  }));
}

/** Round and round, in a cup that has had nothing in it since they came in. */
function stirs(ctx: Ctx, f: Frame, age: number): void {
  once(ctx, 'booth top', 0, 0, W, H, top);
  inked(ctx, 'booth big cup', 0, 304, 190, [190, 140, 190, 150], c => {
    oval(c, 'rgba(90,40,50,0.28)', 14, 34, 176, 100);
    oval(c, INK, 6, 26, 170, 96);
    oval(c, '#b9a4ae', 6, 25, 167, 93);
    oval(c, '#fff4e4', 2, 20, 164, 90);
    oval(c, '#e2d0cc', 4, 24, 138, 72);
    // The handle, over the saucer, and the outside of it, which is his red.
    poly(c, INK, -100, -34, -152, -56, -172, -36, -160, 2, -104, 22, -104, 4, -138, -10, -142, -28, -100, -16);
    poly(c, '#e8705c', -100, -31, -150, -52, -168, -34, -157, -1, -106, 18, -106, 8, -141, -7, -146, -32, -102, -20);
    poly(c, '#ff9c84', -100, -31, -150, -52, -166, -36, -150, -46, -104, -26);
    oval(c, INK, 2, 10, 120, 86);
    oval(c, '#a83c4a', 2, 10, 117, 83);
    oval(c, '#e8705c', -2, 6, 114, 82);
    oval(c, INK, 0, 0, 118, 82);
    oval(c, '#ffc0a8', 0, -2, 115, 79);
    oval(c, '#fff4e4', 0, 1, 106, 71);
    oval(c, '#e6d4cc', 2, 8, 98, 62);
    oval(c, '#cdb8b8', 3, 14, 84, 50);
    oval(c, '#fff4e4', 4, 20, 74, 40);
    // Dry. There is a flower at the bottom that nobody has seen since it was bought.
    for (const [x, y] of [[0, 10], [12, 18], [7, 30], [-8, 30], [-13, 18]]) oval(c, '#e8705c', x + 4, y + 2, 7, 6);
    oval(c, '#ffd766', 4, 22, 5, 4);
    for (const s of [-1, 1]) poly(c, '#6fae78', 4 + s * 20, 36, 4 + s * 34, 30, 4 + s * 30, 42);
  });
  // It stops for a moment, when he sees that she has seen.
  const round = f.still ? 0.8 : age < 3.4 ? age * 2.4 : 3.4 * 2.4 + Math.max(0, age - 4.6) * 2.4;
  const [sx, sy] = [308 + Math.round(Math.cos(round) * 22) * 2, 212 + Math.round(Math.sin(round) * 13) * 2];
  const [hx, hy] = [404 + Math.round((sx - 308) * 0.16) * 2, 92 + Math.round((sy - 212) * 0.16) * 2];
  oval(ctx, 'rgba(120,70,80,0.3)', sx + 4, sy + 6, 17, 10);
  stroke(ctx, INK, 9, sx, sy, hx, hy);
  oval(ctx, INK, sx, sy, 17, 12);
  oval(ctx, '#c3ced3', sx, sy, 14, 9);
  oval(ctx, '#8a97a2', sx + 1, sy + 1, 9, 5);
  stroke(ctx, '#dfe8ea', 5, sx + 4, sy - 5, hx, hy);
  slab(ctx, '#ffffff', sx - 8, sy - 6, 4, 2);
  inked(ctx, 'booth stir', 0, hx, hy, [60, 70, 260, 110], banded(c => {
    cuff(c, 22, -4, -1, WOOL);
    for (const k of [66, 116, 166, 216]) {
      const [y0, y1] = [-9 + (k - 28) * 0.21, 25 + (k - 28) * 0.46];
      poly(c, '#a9bcc6', k, y0, k + 16, y0 + 3.4, k + 18, y1 + 8, k + 2, y1);
      poly(c, '#e6eeea', k, y0, k + 16, y0 + 3.4, k + 17, y0 + (y1 - y0) * 0.6, k + 1, y0 + (y1 - y0) * 0.52);
    }
    hand(c, HIS, 6, 2, -1);
    // His thumb, which has the other side of it.
    poly(c, HIS[3], -26, 18, -16, 4, 14, 6, 18, 22, -8, 28);
    poly(c, HIS[0], -24, 17, -15, 6, 12, 8, 14, 18, -8, 24);
  }));
}

/** Down, once, as she has done to everybody else's. */
const DOWN = 0.55;
const LIFTS = 1.15;
function stamp(ctx: Ctx, f: Frame, age: number): void {
  const hit = age >= DOWN;
  const shakes = hit && age < DOWN + 0.12 && !f.still ? 4 : 0;
  ctx.save();
  ctx.translate(0, shakes);
  once(ctx, 'booth top', 0, 0, W, H, top);
  inked(ctx, 'booth ticket big', 0, 316, 206, [180, 94, 184, 96], c => paper(c, 1.6));
  letters(ctx, signed('goback'), 356, 158, '#34537e', 2);
  letters(ctx, signed('onmonday'), 356, 194, '#c0344a', 3);
  if (hit) {
    ctx.save();
    ctx.translate(312, 238);
    missed(ctx);
    ctx.restore();
  }
  const lift = age < DOWN - 0.15 ? 60 : !hit ? 28 : age < LIFTS ? 0 : Math.min(120, Math.floor((age - LIFTS) * 200 / 4) * 4);
  const aside = age < LIFTS ? 0 : lift * 1.9;
  inked(ctx, 'booth stamper', 0, 326 + aside, 228 - lift, [120, 150, 330, 100], banded(c => {
    // Rubber, wood, and a handle worn to the shape of her.
    slab(c, INK, -116, 14, 232, 34, 6);
    slab(c, '#a02c40', -114, 38, 228, 8);
    slab(c, '#a8713e', -114, 16, 228, 22, 6);
    slab(c, '#d9a062', -114, 16, 228, 6, 6);
    poly(c, INK, -20, 18, -12, -30, -26, -60, -20, -88, 20, -88, 28, -60, 14, -30, 22, 18);
    poly(c, '#8a4a30', -17, 16, -9, -31, -23, -60, -18, -85, 18, -85, 25, -60, 11, -31, 19, 16);
    poly(c, '#c4794a', -17, 16, -9, -31, -23, -60, -18, -85, -6, -85, -10, -60, 0, -31, -4, 16);
    cuff(c, 34, -64, -1, OIL);
    hand(c, HERS, 10, -52, -1);
    poly(c, HERS[3], -28, -34, -20, -50, 8, -46, 14, -30, -8, -22);
    poly(c, HERS[0], -26, -34, -19, -47, 6, -43, 10, -32, -8, -25);
  }));
  ctx.restore();
  if (hit && age < DOWN + 0.3) for (const [x, y] of [[186, 212], [446, 208], [190, 272], [446, 270]]) slab(ctx, '#fff6dc', x + (x < 320 ? -1 : 1) * Math.floor((age - DOWN) * 40) * 2, y, 8, 4);
}
function missed(c: Ctx): void {
  const word = signed('missed');
  const size = wideOf(word) > 24 ? 4 : 5;
  const half = wideOf(word) * size + 12;
  // It went on a wee bit squint, which is how you can tell it was by hand.
  for (const y of [-34, 26]) poly(c, '#c0344a', -half, y + 6, half, y - 6, half, y, -half, y + 12);
  for (const x of [-half, half - 6]) poly(c, '#c0344a', x, x < 0 ? -28 : -40, x + 6, x < 0 ? -28 : -40, x + 6, x < 0 ? 38 : 26, x, x < 0 ? 38 : 26);
  letters(c, word, 0, size * 5, '#c0344a', size);
}

/** The kettle on; and then one, and two, and, when she has thought about it, three. */
const PUTS = [0.7, 1.3, 2.4] as const;
const AT = [[250, 0], [340, 1], [448, 2]] as const;
function kettle(ctx: Ctx, f: Frame, t: number, age: number): void {
  once(ctx, 'booth shelves', 0, 0, W, H, shelves);
  once(ctx, 'booth stove', 0, 200, W, 160, c => {
    ctx.save();
    counter(c, 284);
    c.restore();
    slab(c, PLANK[2], 0, 312, W, 48);
    for (let x = 14; x < W; x += 56) slab(c, PLANK[3], x, 312, 2, 48);
    // One ring, and the gas is on.
    slab(c, INK, 66, 268, 132, 20, 4);
    slab(c, '#4a5868', 68, 270, 128, 16, 4);
    slab(c, '#7c8c9c', 68, 270, 128, 3);
    oval(c, '#e6dcc4', 180, 280, 5, 4);
  });
  for (let i = 0; i < 9; i++) {
    const tall = 7 + (f.still ? 1 : Math.round(Math.sin(t * 11 + i * 1.9) * 1.4)) * 2;
    slab(ctx, '#4a8ad0', 86 + i * 11, 270 - tall, 5, tall);
    slab(ctx, '#c4ecff', 88 + i * 11, 270 - tall * 0.5, 2, tall * 0.5);
  }
  const shakes = f.still || Math.sin(t * 19) < 0.4 ? 0 : 2;
  inked(ctx, 'booth kettle', 0, 132, 262, [80, 140, 90, 6], c => {
    poly(c, INK, 46, -50, 80, -92, 88, -88, 72, -36, 52, -18);
    poly(c, '#b8394a', 47, -48, 79, -88, 84, -86, 69, -38, 51, -22);
    stroke(c, INK, 9, -46, -78, -40, -118, 0, -128, 40, -118, 46, -78);
    stroke(c, '#5a4450', 5, -46, -78, -40, -118, 0, -132, 40, -118, 46, -78);
    slab(c, INK, -24, -138, 48, 14, 6);
    slab(c, '#d9a062', -22, -136, 44, 9, 4);
    poly(c, INK, -60, -2, -66, -24, -58, -60, -36, -84, 36, -84, 58, -60, 66, -24, 60, -2);
    poly(c, '#d9443f', -58, -4, -63, -24, -56, -59, -35, -81, 35, -81, 56, -59, 63, -24, 58, -4);
    poly(c, '#8a2a40', 34, -81, 56, -59, 63, -24, 58, -4, 26, -4, 40, -30);
    poly(c, '#ff8a72', -44, -62, -30, -74, -20, -74, -36, -50, -44, -20, -52, -24);
    slab(c, '#8a2a40', -58, -10, 116, 6);
  });
  inked(ctx, 'booth kettle lid', 0, 132, 182 - shakes, [40, 24, 40, 8], c => {
    poly(c, INK, -34, 4, -28, -8, 28, -8, 34, 4);
    poly(c, '#ff8a72', -31, 2, -26, -6, 10, -6, 6, 2);
    poly(c, '#d9443f', 6, 2, 10, -6, 26, -6, 31, 2);
    oval(c, INK, 0, -13, 7, 6);
    oval(c, '#ffd766', 0, -13, 5, 4);
  });
  // Out of the spout, and it knows where it is going.
  for (let i = 0; i < 8; i++) {
    const k = (t * 0.5 + i / 8) % 1;
    const r = 5 + Math.floor(k * 5) * 3;
    oval(ctx, k > 0.7 ? 'rgba(255,248,232,0.34)' : 'rgba(255,248,232,0.62)', 220 + k * 66, 168 - k * 104 + Math.sin(i * 3) * 6, r, r * 0.8);
  }
  AT.forEach(([x, which], i) => {
    if (age < PUTS[i] - 0.35) return;
    const down = Math.min(1, (age - PUTS[i] + 0.35) / 0.35);
    const y = 304 - Math.round((1 - down) * 24) * 2;
    inked(ctx, `booth out ${i}`, 0, x, y, [50, 70, 60, 10], c => cup(c, which, 0, 0, 1.7, true));
    // Still holding it, until it is quite sure.
    const lets = age - PUTS[i];
    if (lets < 0.6) inked(ctx, 'booth puts', 0, x + (lets > 0.25 ? 34 + Math.round((lets - 0.25) * 130) * 2 : 24), y - 24 - (lets > 0.25 ? Math.round((lets - 0.25) * 60) * 2 : 0), [60, 40, 400, 200], banded(c => {
      cuff(c, 24, 0, -1, OIL);
      hand(c, HERS, 12, 4, -1);
    }));
  });
}

/** From inside, for once: him, the harbour, and what there is on the counter. */
function way(ctx: Ctx, f: Frame, t: number, age: number): void {
  once(ctx, 'booth way', 0, 0, W, H, c => {
    ['#5c6c80', '#66788a', '#728696', '#8096a2'].forEach((tone, i) => slab(c, tone, 0, i * 44, W, 46));
    for (const [x, y, w] of [[90, 30, 150], [120, 48, 90], [430, 24, 130], [360, 70, 170], [60, 96, 110]]) slab(c, '#566478', x, y, w, 12);
    // The far shore, the boats that stayed in, and the sea being rained on.
    poly(c, '#4e6070', 0, 176, 0, 140, 60, 126, 130, 142, 220, 132, 300, 150, 420, 140, 520, 120, 640, 138, 640, 176);
    for (const [x, h] of [[84, 14], [104, 20], [126, 12], [500, 18], [524, 12], [548, 22]]) {
      slab(c, '#8a93a0', x, 146 - h, 18, h + 8);
      slab(c, '#4a4a62', x - 2, 142 - h, 22, 6);
      if (h > 15) slab(c, '#ffd98a', x + 6, 150 - h, 4, 6);
    }
    slab(c, '#4a6a80', 0, 166, W, 80);
    for (let i = 0; i < 40; i++) slab(c, i % 3 ? '#5c8094' : '#3e5a70', Math.round(hash01(i, 71) * 310) * 2, 170 + Math.round(hash01(i, 73) * 32) * 2, 16 + hash01(i, 75) * 36, 2);
    for (const [x, tone] of [[96, '#5a7a68'], [540, '#8a5a58']] as const) {
      stroke(c, '#3a3440', 3, x + 22, 186, x + 22, 120);
      poly(c, INK, x - 34, 180, x + 58, 180, x + 48, 206, x - 22, 206);
      poly(c, tone, x - 31, 183, x + 54, 183, x + 46, 203, x - 20, 203);
      slab(c, '#a0a4a8', x - 6, 164, 24, 18);
      slab(c, '#3a4454', x - 2, 168, 14, 7);
    }
    // The quay.
    slab(c, '#4c4656', 0, 236, W, 8);
    slab(c, '#756a72', 0, 244, W, 116);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 14; i++) slab(c, hash01(i, j + 80) > 0.5 ? '#7f747a' : '#6a606a', i * 50 - (j % 2) * 24, 248 + j * 14, 44, 10, 3);
  });
  // The light from in here gets as far as him, and no further.
  poly(ctx, 'rgba(255,206,120,0.16)', 150, 300, 220, 60, 420, 60, 490, 300);
  rain(ctx, t, 44, 0, W, 'rgba(196,214,228,0.5)');
  const talks = f.speaking === 'paco' && !f.still && age < SAYS['case.way']! ? mouthAt({ clock: f.clock, talking: true }) : 0;
  // Up with the hands, down with them, and then there is nothing else to say.
  const up = f.still ? 0 : age < 0.35 ? 0 : age < 1.9 ? 2 : age < 2.15 ? 1 : 0;
  const hat = hatted(f.story);
  inked(ctx, 'booth alone', talks + up * 10 + (hat ? 100 : 0), 320, 172 - (up === 2 ? 4 : up === 1 ? 2 : 0), [170, 122, 170, 188], banded(c => {
    him(c, 'offers', 0, false, talks);
    if (hat) felt(c, -2, -26, true);
    if (!up) return;
    // Both of them out, palms up, with some rain in each.
    for (const s of [-1, 1] as const) {
      const p = (color: string, ...pts: number[]) => poly(c, color, ...pts.map((v, i) => (i % 2 ? v + (up === 1 ? 22 : 0) : v * s)));
      p('#8a4a28', 60, 82, 84, 96, 108, 122, 126, 92, 150, 104, 128, 158, 96, 168, 58, 132);
      p(s < 0 ? '#ffb868' : '#d98438', 62, 86, 83, 99, 108, 126, 128, 96, 147, 106, 126, 155, 96, 164, 62, 130);
      p('#80504c', 120, 94, 116, 72, 104, 62, 110, 56, 126, 62, 132, 46, 140, 46, 142, 60, 156, 48, 162, 52, 154, 68, 166, 66, 168, 72, 152, 86, 150, 106);
      p('#f8c49a', 123, 93, 119, 71, 108, 61, 111, 58, 127, 65, 134, 48, 138, 48, 139, 64, 157, 50, 160, 53, 150, 69, 165, 68, 165, 71, 149, 84, 147, 102);
      p('#e0a076', 128, 92, 128, 76, 146, 74, 146, 84, 144, 100);
    }
  }));
  // It has got as far as his nose.
  const falls = (t * 0.7) % 1;
  slab(ctx, '#dcecf2', 262, 186 + (falls > 0.5 ? ((falls - 0.5) * 2) ** 2 * 80 : 0), 3, falls > 0.5 ? 7 : 4);
  rain(ctx, t + 3, 18, 0, W);
  // The window from this side: warm, wooden, and dry.
  once(ctx, 'booth within', 0, 0, W, H, c => {
    slab(c, INK, 0, 0, W, 32);
    slab(c, PLANK[2], 0, 0, W, 28);
    slab(c, PLANK[3], 0, 20, W, 8);
    for (const [x, dx] of [[0, 34], [586, 0]]) {
      slab(c, INK, x, 0, 54, H);
      slab(c, PLANK[2], x + (x ? 2 : 0), 0, 52, H);
      slab(c, PLANK[1], x + (x ? 42 : 0), 0, 12, H);
      slab(c, PLANK[3], x + dx + (x ? 2 : 0), 0, 16, H);
    }
    counter(c, 302);
    slab(c, PLANK[2], 0, 332, W, 28);
    slab(c, PLANK[1], 0, 324, W, 14);
  });
  inked(ctx, 'booth three', 0, 0, 0, [0, 0, W, H], c => AT.forEach(([, which], i) => cup(c, which, [196, 320, 444][i], 340, 1.6)));
  [196, 320, 444].forEach((x, i) => steam(ctx, x, 292, t, i, 60));
}
/** How long after his last line it goes on raining. After that there is nothing to do but look at it. */
export const STOPS = 3.2;

/** The hinge, and what there is to be said for a sardine. */
function hinge(ctx: Ctx, f: Frame, line: LineKey, age: number): void {
  const opens = line === 'four.opens';
  const gap = opens ? Math.min(5, Math.floor(age / 0.18)) : 0;
  inked(ctx, 'hinge plate', gap, 0, 0, [0, 0, W, H], c => {
    // The side of a ship, painted for the last time in 1973.
    slab(c, '#4a5a68', 0, 0, W, H);
    slab(c, '#5c7080', 0, 0, 230, H);
    slab(c, '#748a98', 0, 0, 230, 6);
    for (const [x, y, w, h] of [[20, 250, 70, 40], [70, 40, 40, 26], [150, 300, 60, 30], [186, 90, 30, 50]]) {
      poly(c, '#7c4438', x, y, x + w * 0.6, y - 6, x + w, y + h * 0.4, x + w * 0.7, y + h, x + 8, y + h * 0.8);
      poly(c, '#a8603c', x + 6, y + 4, x + w * 0.5, y, x + w * 0.7, y + h * 0.4, x + w * 0.4, y + h * 0.6);
    }
    for (const y of [30, 120, 210, 300]) {
      oval(c, INK, 24, y, 9, 9);
      oval(c, '#8ea2ae', 23, y - 1, 7, 7);
    }
    // And the hatch, which goes away from it as it opens.
    const o = gap * 13;
    if (o) {
      slab(c, INK, 230, 0, o + 14, H);
      slab(c, '#f0b468', 234, 0, Math.max(0, o - 2), H);
      slab(c, '#ffe0a0', 234, 0, Math.max(0, o * 0.5), H);
    }
    const x = 232 + o;
    slab(c, INK, x, 0, W, H);
    slab(c, '#805843', x + 3, 0, W, H);
    for (const y of [0, 92, 184, 276]) {
      slab(c, '#a67b51', x + 3, y + 2, W, 62);
      slab(c, '#d0a570', x + 3, y + 2, W, 5);
      slab(c, '#3c2830', x + 3, y + 88, W, 4);
      for (const [gx, gy] of [[70, 24], [190, 44], [270, 20]]) slab(c, '#805843', x + gx, y + gy, 70, 2);
    }
    // Three knuckles and a strap, the colour of strong tea.
    poly(c, INK, 150, 122, 250, 112, 250, 252, 150, 242);
    poly(c, '#8a4a34', 153, 125, 248, 116, 248, 248, 153, 239);
    poly(c, '#b8683e', 153, 125, 248, 116, 248, 130, 153, 140);
    poly(c, INK, x + 14, 122, x + 250, 146, x + 268, 182, x + 250, 214, x + 14, 242);
    poly(c, '#8a4a34', x + 14, 126, x + 248, 149, x + 264, 182, x + 248, 211, x + 14, 238);
    poly(c, '#b8683e', x + 14, 126, x + 248, 149, x + 252, 158, x + 14, 142);
    for (const [bx, by] of [[172, 154], [172, 212], [x + 90, 182], [x + 200, 182]]) {
      oval(c, INK, bx, by, 11, 11);
      oval(c, '#d08a50', bx - 1, by - 1, 8, 8);
      slab(c, '#5a3030', bx - 6, by - 2, 11, 3);
    }
    for (let i = 0; i < 3; i++) {
      const y = 98 + i * 58;
      slab(c, INK, 222, y, 44 + o * 0.6, 54, 10);
      slab(c, i === 1 ? '#a85a38' : '#8a4a34', 225, y + 3, 38 + o * 0.6, 48, 8);
      slab(c, '#e0a060', 230, y + 5, 8, 42, 4);
    }
    slab(c, INK, 232, 84, 26, 16, 6);
    slab(c, '#d08a50', 235, 87, 18, 10, 4);
    for (let i = 0; i < 16; i++) slab(c, i % 2 ? '#d98a4a' : '#5a3030', 156 + Math.round(hash01(i, 91) * 44) * 2, 130 + Math.round(hash01(i, 93) * 50) * 2, 4, 2);
  });
  // Head first, and he does not hesitate, being dead.
  const far = opens ? 1 : Math.min(1, age / 1.1);
  const push = Math.floor(far * 6) / 6;
  const x = 520 - Math.round(push * 106) * 2 + gap * 8;
  // Behind the knuckles, as far as the gills, which is what makes him the man for it.
  within(ctx, 266 + gap * 8, 0, W, H, () => inked(ctx, 'hinge four', opens ? 1 : 0, x, 182, [60, 44, 190, 60], banded(c => four(c, opens))));
  // Oil goes everywhere that he does.
  if (far === 1) for (const [dx, y0, h] of [[0, 214, 46], [16, 220, 26], [-14, 216, 30], [30, 214, 60]]) {
    const run = f.still || opens ? h : Math.min(h, Math.max(0, (age - 1.2) * 22));
    slab(ctx, '#f6cc58', 248 + dx, y0, 4, run);
    if (run > 6) slab(ctx, '#fff3b0', 248 + dx, y0 + run - 6, 4, 4);
  }
}
/** Number Four, life size and then some. */
function four(c: Ctx, proud: boolean): void {
  poly(c, INK, -52, 2, -36, -20, 0, -30, 60, -28, 108, -12, 128, -8, 160, -34, 172, -32, 158, 0, 176, 32, 162, 36, 126, 10, 104, 14, 58, 30, 0, 32, -36, 22);
  poly(c, '#8fa8b8', -49, 2, -34, -17, 0, -27, 60, -25, 108, -9, 130, -5, 162, -31, 168, -30, 154, 0, 171, 31, 162, 32, 128, 7, 104, 11, 58, 27, 0, 29, -34, 19);
  poly(c, '#40647e', -36, -15, 0, -27, 60, -25, 108, -9, 130, -5, 162, -31, 156, -14, 128, -1, 60, -12, 0, -12);
  poly(c, '#e4f0ee', -46, 4, -20, 6, 40, 8, 100, 4, 104, 11, 58, 27, 0, 29, -34, 19);
  for (let i = 0; i < 9; i++) slab(c, '#c4d6dc', 10 + i * 10, -4 + (i % 2) * 6, 5, 3);
  poly(c, '#6c8a9c', -14, -20, -6, -8, -6, 10, -14, 24, -20, 22, -13, 8, -13, -8, -20, -20);
  oval(c, INK, -30, -4, 9, 9);
  oval(c, '#fffdf0', -30, -4, 7, 7);
  oval(c, INK, proud ? -30 : -33, -4, 3.4, 4);
  slab(c, '#ffffff', proud ? -31 : -34, -7, 2, 2);
  stroke(c, '#40586a', 3, ...(proud ? [-46, 6, -38, 11, -26, 10] : [-47, 6, -38, 6, -28, 9]));
  poly(c, '#6c8a9c', 26, 28, 46, 28, 38, 42);
  slab(c, '#fff3b0', 0, -22, 34, 3);
}

/** What time it is in a picture: the clock's, until his last word has been up for a while, and then no later. */
export const timeIn = (shot: Shut, clock: number, age: number, still: boolean): number => (still ? 2.3 : shot === 'way' ? clock - Math.max(0, age - STOPS) : clock);
/** Whether both of them have a face for a line that they are both in. */
export const faced = (line: LineKey): boolean => line in LOOKS;

/** The whole of the picture, for as long as the line is up. */
export function unpackingShow(ctx: Ctx, f: Frame): boolean {
  const line = f.line?.key ?? null;
  const shot = unpacking(f.story, line);
  if (!shot || !line) return false;
  const age = f.still ? 9 : f.line!.age;
  const t = timeIn(shot, f.clock, age, f.still);
  if (shot === 'both') both(ctx, f, t, line, age);
  else if (shot === 'open') open(ctx, age);
  else if (shot === 'ticket') ticket(ctx, age);
  else if (shot === 'stirs') stirs(ctx, f, age);
  else if (shot === 'stamp') stamp(ctx, f, age);
  else if (shot === 'kettle') kettle(ctx, f, t, age);
  else if (shot === 'way') way(ctx, f, t, age);
  else hinge(ctx, f, line, age);
  return true;
}
