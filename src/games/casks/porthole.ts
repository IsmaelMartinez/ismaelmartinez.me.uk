/** What comes out of the galley's porthole while he has his back to it: an arm that has been waiting seventy years to dry something. */
import { oval, poly, slab, type Ctx } from './brush';
import { arm, mat, type HandName, type Spot } from './body';
import { COAT, PEWTER, shine } from './elders';
import { Sheet, type Picture } from './figure';
import type { LineKey } from './lines/en';
import { inked, PIXEL, stamp } from './pixels';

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

/** Whether any of it is out, or only as far as the porthole itself. */
export const isOut = ([x, y]: At): boolean => Math.hypot(x - PORT[0], y - PORT[1]) >= 24;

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
/** The jacket he was buried in, darker than what is left of him, or there would be no telling where the one stops. */
const JACKET = mat('#243c5c #35587c #567f9f #86aec6');
/** What is left of him, which `shine` turns cold. */
const BARE = mat('#4c7890 #86b4c6 #d3edf0 #ffffff');
const [DARK, PALE] = [COAT[2], PEWTER[1]].map(css);
const limbs = new Map<string, Picture>();
/** A sleeve of his good suit from the porthole to wherever the hand is, rolled up over the elbow, which drops and has a corner to it, and a bare forearm for the rest. */
function sleeve(hx: number, hy: number, grip: HandName): Picture {
  const name = `${hx} ${hy} ${grip}`;
  const had = limbs.get(name);
  if (had) return had;
  if (limbs.size > 48) limbs.clear();
  const [dx, dy] = [(PORT[0] - hx) / PIXEL, (hy - PORT[1]) / PIXEL];
  const sheet = new Sheet(-1, 180, 90);
  // It hangs from the porthole to the elbow, and from there it is all reach.
  const elbow: Spot = [Math.round(Math.max(4, dx * 0.34)), Math.round(-50 + Math.max(dy, 0) * 0.62 + Math.max(7, 17 - dx * 0.1))];
  arm(sheet, { shoulder: [0, -50], elbow, wrist: [Math.round(dx), Math.round(-50 + dy)], sleeve: JACKET, skin: BARE, widths: [9, 8, 6], to: 0.25, grip });
  const all = shine(sheet, sheet.finish());
  limbs.set(name, all);
  return all;
}
function put(ctx: Ctx, all: Picture): void {
  stamp(ctx, all.canvas, PORT[0], PORT[1] + 50 * PIXEL, all.ox, all.oy);
}

/** The towel, which has been a good towel since the pub, over the hand that rubs. */
function towel(c: Ctx, x: number, y: number): void {
  poly(c, '#3a2a48', x - 16, y - 8, x + 4, y - 12, x + 16, y - 6, x + 18, y + 22, x + 8, y + 18, x + 2, y + 30, x - 8, y + 22, x - 16, y + 26);
  poly(c, '#fff6e0', x - 14, y - 6, x + 4, y - 10, x + 14, y - 5, x + 15, y + 18, x + 8, y + 15, x + 2, y + 26, x - 7, y + 19, x - 14, y + 23);
  poly(c, '#d0bfb4', x + 6, y - 9, x + 14, y - 5, x + 15, y + 18, x + 8, y + 15, x + 4, y + 22);
  for (const j of [0, 14]) poly(c, '#d9443f', x - 14, y + j, x + 4, y - 4 + j, x + 14, y + 1 + j, x + 14, y + 5 + j, x + 4, y + j, x - 14, y + 4 + j);
  for (const [dx, dy] of [[-8, -9], [-2, -12], [4, -13], [10, -10]]) {
    slab(c, DARK, x + dx - 1, y + dy - 1, 6, 10);
    slab(c, PALE, x + dx, y + dy, 4, 8);
  }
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
  ctx.globalAlpha = 0.92;
  if (isOut(at.hand)) put(ctx, sleeve(...at.hand, at.held ? 'hold' : 'open'));
  ctx.restore();
  if (at.held) drawCup(ctx, [at.mug[0] - 8, at.mug[1] + 4], age > 3 && age < 3.6);
  // Four fingers through the handle of it and round the side.
  if (at.held) for (let i = 0; i < 4; i++) {
    const [x, y] = [at.mug[0] - 4 + (i % 3 ? 0 : 2), at.mug[1] - 11 + i * 4];
    slab(ctx, DARK, x - 2, y, 10, 4);
    slab(ctx, PALE, x, y, 8, 2);
  }
  if (!at.rubs) return;
  ctx.save();
  // The other one comes round the front with it.
  ctx.globalAlpha = 0.9;
  put(ctx, sleeve(at.mug[0] + 10 + rub, at.mug[1] + 20, 'flat'));
  ctx.globalAlpha = 1;
  inked(ctx, 'porthole rub', 0, at.mug[0] + 8 + rub, at.mug[1] + 14, [22, 18, 24, 34], c => towel(c, 0, 0));
  ctx.restore();
}
