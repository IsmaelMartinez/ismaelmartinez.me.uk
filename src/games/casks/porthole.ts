/** What comes out of the galley's porthole while he has his back to it: an arm that has been waiting seventy years to dry something. */
import { oval, poly, slab, stroke, type Ctx } from './brush';
import { FERRAN_PAINT } from './elders';
import type { LineKey } from './lines/en';
import { inked } from './pixels';

/** The middle of it, as the ship has it. */
const PORT = [622, 192] as const;
/** For how long it is out, all told. */
export const ARM_OUT = 5;
type At = readonly [x: number, y: number];

const near = (k: number): number => {
  const q = Math.min(1, Math.max(0, k));
  return q * q * (3 - 2 * q);
};
const between = (a: At, b: At, k: number): At => [Math.round((a[0] + (b[0] - a[0]) * k) / 2) * 2, Math.round((a[1] + (b[1] - a[1]) * k) / 2) * 2];

export interface Reach { hand: At; mug: At; /** The other one has the towel. */ rubs: boolean; held: boolean }
/** Where it has got to: out to the cup, back with it to be dried, out again to put it down, and in. Null when there is nothing to be seen. */
export function reachAt(line: LineKey | null, age: number, still: boolean, table: At): Reach | null {
  if (line !== 'sail.arm') return null;
  const dries: At = [570, 228];
  const inside: At = [PORT[0] - 4, PORT[1]];
  if (still) return { hand: dries, mug: dries, rubs: true, held: true };
  const [out, home] = [near(age / 0.9), near((age - 1.1) / 0.7)];
  const [back, gone] = [near((age - 3.3) / 0.6), near((age - 4.2) / 0.7)];
  if (age < 1.1) return { hand: between(inside, table, out), mug: table, rubs: false, held: false };
  if (age < 3.3) return { hand: between(table, dries, home), mug: between(table, dries, home), rubs: age > 1.7, held: true };
  return gone >= 1 ? { hand: inside, mug: table, rubs: false, held: false } : { hand: gone ? between(table, inside, gone) : between(dries, table, back), mug: gone ? table : between(dries, table, back), rubs: false, held: !gone };
}

/** Her cup, with nothing in it and nothing to come out of it. */
export function drawCup(ctx: Ctx, [x, y]: At, clean: boolean): void {
  slab(ctx, '#2c2440', x - 9, y - 17, 18, 18, 2);
  slab(ctx, '#2c2440', x + 8, y - 13, 8, 10, 2);
  slab(ctx, '#b8c6d6', x + 9, y - 10, 4, 5);
  slab(ctx, '#3f7fb0', x - 7, y - 15, 14, 14);
  slab(ctx, '#7fb8d8', x - 7, y - 15, 4, 14);
  slab(ctx, '#fff8e8', x - 7, y - 10, 14, 3);
  slab(ctx, '#23334e', x - 5, y - 15, 10, 2);
  if (!clean) return;
  slab(ctx, '#ffffff', x - 4, y - 26, 2, 8);
  slab(ctx, '#ffffff', x - 7, y - 23, 8, 2);
}

const css = (c: readonly number[]): string => `rgb(${c.map(Math.round).join()})`;
const [LIGHT, MID, DARK, DEEP] = ['K', 'c', 'j', 'f'].map(k => css(FERRAN_PAINT[k] as readonly number[]));
const [PALE, SKIN, SHADE] = ['n', 'S', 'd'].map(k => css(FERRAN_PAINT[k] as readonly number[]));

/** A sleeve of his good suit from the porthole to wherever the hand is, and the hand. */
function arm(c: Ctx, [hx, hy]: At, round: boolean): void {
  const [px, py] = PORT;
  const [dx, dy] = [hx - px, hy - py];
  const far = Math.hypot(dx, dy);
  if (far < 24) return;
  const [ux, uy] = [dx / far, dy / far];
  // It gives a little in the middle, being only air.
  const mid: At = [px + dx * 0.5, py + dy * 0.5 - 8];
  const wrist: At = [hx - ux * 14, hy - uy * 14];
  const start: At = [px + ux * 6, py + uy * 6];
  stroke(c, DEEP, 20, ...start, ...mid, ...wrist);
  stroke(c, DARK, 17, ...start, ...mid, ...wrist);
  stroke(c, MID, 13, start[0], start[1] - 1, mid[0], mid[1] - 1, wrist[0], wrist[1] - 1);
  stroke(c, LIGHT, 4, start[0], start[1] - 5, mid[0], mid[1] - 5, wrist[0], wrist[1] - 5);
  // A cuff with a button on it.
  stroke(c, '#ffffff', 15, wrist[0], wrist[1], wrist[0] + ux * 4, wrist[1] + uy * 4);
  slab(c, DEEP, wrist[0] - ux * 7, wrist[1] + 2, 3, 3);
  poly(c, SHADE, hx - 11, hy - 8, hx + 8, hy - 9, hx + 11, hy + 5, hx - 6, hy + 9);
  poly(c, SKIN, hx - 9, hy - 7, hx + 7, hy - 8, hx + 9, hy + 3, hx - 5, hy + 7);
  for (const i of [0, 1, 2]) {
    slab(c, SHADE, hx - 15 - (round ? 0 : 4), hy - 8 + i * 5, 11 + (round ? 0 : 4), 5, 2);
    slab(c, PALE, hx - 14 - (round ? 0 : 4), hy - 8 + i * 5, 9 + (round ? 0 : 4), 3);
  }
}

/** The one with the towel, which has been a good towel since the pub. */
function towel(c: Ctx, x: number, y: number, ox: number, oy: number): void {
  const [px, py] = [PORT[0] - ox, PORT[1] - oy];
  stroke(c, DEEP, 17, px - 4, py + 4, x + 38, y + 6, x + 14, y + 2);
  stroke(c, MID, 13, px - 4, py + 4, x + 38, y + 8, x + 14, y + 2);
  stroke(c, LIGHT, 4, px - 4, py, x + 38, y + 3, x + 14, y - 2);
  poly(c, '#d8c9b8', x - 12, y - 10, x + 12, y - 9, x + 14, y + 26, x + 6, y + 22, x - 1, y + 28, x - 8, y + 22, x - 13, y + 25);
  poly(c, '#fff6e0', x - 12, y - 10, x + 6, y - 9, x + 5, y + 20, x - 1, y + 25, x - 8, y + 20, x - 13, y + 23);
  for (const j of [0, 15]) poly(c, '#d9443f', x - 12, y - 4 + j, x + 12, y - 3 + j, x + 13, y + j + 1, x - 12, y + j);
  poly(c, SKIN, x - 2, y - 12, x + 14, y - 10, x + 15, y + 2, x, y + 2);
  for (const i of [0, 1, 2]) slab(c, PALE, x - 4, y - 11 + i * 5, 9, 3);
}

/** All of it. What is behind it can be seen through it, except the cup. */
export function drawPorthole(ctx: Ctx, line: LineKey | null, age: number, still: boolean, table: At): void {
  const at = reachAt(line, age, still, table);
  // Afterwards there is only the towel, put out to dry over the edge, and then not.
  if (line === 'sail.nolook' && (still || age < 1.6)) {
    ctx.save();
    ctx.globalAlpha = 0.86;
    inked(ctx, 'porthole towel', 0, PORT[0], PORT[1], [30, 24, 30, 40], c => {
      poly(c, '#d8c9b8', -16, 8, 12, 8, 13, 34, 4, 30, -4, 35, -15, 31);
      poly(c, '#fff6e0', -16, 8, 4, 8, 3, 29, -4, 33, -15, 29);
      for (const y of [14, 25]) slab(c, '#d9443f', -15, y, 27, 3);
      for (const x of [-12, -4, 4]) slab(c, PALE, x, 2, 6, 10, 2);
    });
    ctx.restore();
  }
  if (!at) return;
  const rub = still ? 0 : (Math.floor(age * 9) % 4 === 0 ? 2 : Math.floor(age * 9) % 4 === 2 ? -2 : 0) * 2;
  // What is round the light it comes out of.
  oval(ctx, '#ffe7a0', PORT[0], PORT[1], 6);
  ctx.save();
  ctx.globalAlpha = 0.84;
  inked(ctx, 'porthole arm', at.hand[0] * 1000 + at.hand[1], 0, 0, [0, 0, 640, 300], c => arm(c, at.hand, at.held));
  ctx.restore();
  if (at.held) drawCup(ctx, [at.mug[0] - 12, at.mug[1] + 8], age > 3 && age < 3.6);
  if (!at.rubs) return;
  ctx.save();
  ctx.globalAlpha = 0.9;
  inked(ctx, 'porthole rub', 0, at.mug[0] + 8 + rub, at.mug[1] - 4, [40, 40, 90, 60], c => towel(c, 0, 0, at.mug[0] + 8, at.mug[1] - 4));
  ctx.restore();
}
