/** What Àvia Morag puts in front of people: cauliflower by the mountain, and a diagram in soup. */
import { oval, poly, slab, stroke, within, type Ctx } from './brush';
import { once } from './inside';
import type { LineKey } from './lines/en';
import { picture } from './tones';

const FLORETS = [`
  ...kkkkk...
  .kkWWWWwkk.
  kWWWWwWWWwk
  kWWwWWWwWvk
  kWWWWvWWwvk
  .kwvWWwvvk.
  ..kvwwvvk..
  ...kggGk...
  ....kkk....`, `
  ....kkkk...
  ..kkWWWwkk.
  .kWWwWWWWwk
  kWWWWWwWWvk
  kWwWWWWWwvk
  kwWWvWWvvk.
  .kvwwvwvk..
  ..kkggGk...
  ....kkk....`];
const PALE = { W: '#fffbe6', w: '#ede2bd', v: '#bfa97a', g: '#9cc46a', G: '#5f9a4a', k: '#6a5546' };

/** How wide each helping is and how high, and how much of the middle of it is left low, for him to see out over. */
const SIZES = [[52, 34, 34], [104, 72, 50], [128, 90, 52], [152, 112, 54]] as const;
interface Floret { x: number; y: number; kind: number }
const heaped = SIZES.map(([wide, high, dip]) => {
  const all: Floret[] = [];
  for (let y = 4, r = 0; y < high; y += 11, r++) {
    for (let x = -wide / 2 + 10 + (r % 2) * 8, i = 0; x <= wide / 2 - 8; x += 16, i++) {
      const u = Math.abs(x) / (wide / 2);
      const top = Math.min((1 - u ** 3) * high, dip + Math.max(0, Math.abs(x) - 16) * 2.4);
      if (y + 8 <= top || r === 0) all.push({ x: x + ((i * 5 + r * 3) % 3) * 2 - 2, y: y + ((i * 7 + r) % 2) * 2, kind: (i + r) % 2 });
    }
  }
  return all;
});

function plate(c: Ctx, x: number, y: number, wide: number): void {
  oval(c, '#33202c', x, y + 1, wide / 2 + 10, 9);
  oval(c, '#a99fb0', x, y + 1, wide / 2 + 8, 7);
  oval(c, '#fbf7ee', x, y - 1, wide / 2 + 8, 6);
  oval(c, '#dcd5e6', x, y - 1, wide / 2, 4);
}

function heap(c: Ctx, x: number, foot: number, n: number, k: number): void {
  const [wide, high] = SIZES[n];
  plate(c, x, foot, wide);
  if (k > 0.05) for (const s of [-1, 1]) {
    poly(c, '#2f5a48', x + s * (wide / 2 - 14), foot - 2, x + s * (wide / 2 + 2), foot - 16, x + s * (wide / 2 + 12), foot - 12, x + s * (wide / 2 + 6), foot);
    poly(c, '#86bf66', x + s * (wide / 2 - 10), foot - 3, x + s * (wide / 2 + 2), foot - 13, x + s * (wide / 2 + 8), foot - 10, x + s * (wide / 2 + 3), foot - 2);
  }
  const all = heaped[n].slice(0, Math.round(heaped[n].length * k));
  // From the top down, so that each of them stands in front of what it holds up.
  for (const { x: dx, y, kind } of [...all].reverse()) picture(c, FLORETS[kind], PALE, Math.round((x + dx) / 2) * 2 - 10, foot - y - 14);
  if (n < 3 || k < 1) return;
  // Somebody has been up there.
  const [fx, fy] = [x + 44, foot - high + 8];
  slab(c, '#33202c', fx, fy - 26, 2, 24);
  poly(c, '#d9443f', fx + 2, fy - 26, fx + 18, fy - 21, fx + 2, fy - 15);
  poly(c, '#ff8a6c', fx + 2, fy - 26, fx + 18, fy - 21, fx + 2, fy - 22);
}

/** How high one of them is. */
export const heightOf = (portion: number): number => SIZES[Math.min(4, Math.max(1, portion)) - 1][1];
/** The first is a taste, and the fourth is what was left. `k` is how much of it there is. */
export function mountain(ctx: Ctx, x: number, foot: number, portion: number, k = 1): void {
  const n = Math.min(4, Math.max(1, portion)) - 1;
  if (k < 1) return heap(ctx, x, foot, n, Math.max(0, k));
  once(ctx, `mountain ${n}`, -96, -150, 192, 164, c => heap(c, 0, 0, n, 1), x - 96, foot - 150);
}

// The answer to a question about casks.

const DRAWN = {
  angels: `
    ....sssss....
    ...s.....s...
    ....sssss....
    s....sss....s
    ss..s...s..ss
    s.s.s.s.s.s.s
    s..ss...ss..s
    .s..sssss..s.
    ..sss...sss..
    ....s...s....
    ...s.....s...
    ...sssssss...`,
  cask: `
    ..sssssss..
    .s.......s.
    sssssssssss
    s..s...s..s
    s..s...s..s
    s..s...s..s
    sssssssssss
    .s.......s.
    ..sssssss..`,
  him: `
    ..s.sss.s..
    .sssssssss.
    sssssssssss
    ss.......ss
    s..s...s..s
    s....s....s
    .s..sss..s.
    ..sssssss..
    .s...s...s.
    s....s....s
    ..s.....s..
    ..ss...ss..`,
  button: `
    ..sssssss..
    .s.......s.
    s..ss.ss..s
    s..ss.ss..s
    s.........s
    s..ss.ss..s
    s..ss.ss..s
    .s.......s.
    ..sssssss..`,
  domino: `
    ssssssssssssssss
    s......ss......s
    s.ss...ss.ss...s
    s.ss...ss.ss...s
    s......ss......s
    s...ss.ss...ss.s
    s...ss.ss...ss.s
    s......ss......s
    ssssssssssssssss`,
  donkey: `
    .ss....ss....
    .s.s..s.s....
    .s.s..s.s....
    ..s.ss.s.....
    ..s......s...
    ..s.s..s..s..
    ..s.......s..
    .s.......s...
    s........s...
    s.s.s....s...
    s........s...
    .sssssss.s...`
} as const;
const [CX, CY] = [134, 82];
const ROUND = Object.keys(DRAWN) as (keyof typeof DRAWN)[];
const spot = (i: number): readonly [number, number] => {
  const a = -Math.PI * 0.68 + (i / ROUND.length) * Math.PI * 2;
  return [CX + Math.cos(a) * 92, CY + Math.sin(a) * 52];
};
/** How many things she has got to by the end of each line, and from where. Seven is all the way round. */
const DRAWS: Partial<Record<LineKey, readonly [number, number]>> = {
  'tell.avia.first': [0, 3], 'vfirst.but': [3, 3], 'tell.avia.second': [3, 6], 'vsecond.but': [6, 7], 'vsecond.there': [7, 7], 'tell.avia.which': [7, 7]
};
export const drawing = (line: LineKey | null): boolean => !!line && line in DRAWS;
const [SOUP, DEEP] = ['#d9782c', '#8f4a28'];

/** Why he bought it, by way of everybody it went through, on the cloth. In the picture, its corner at a place. */
export function diagram(ctx: Ctx, x: number, y: number, line: LineKey, age: number, t: number, still: boolean): void {
  const [from, to] = DRAWS[line]!;
  const got = still ? to : from + (to - from) * Math.min(1, age / 2.6);
  const [w, h] = [268, 164];
  ctx.save();
  ctx.translate(x, y);
  slab(ctx, 'rgba(20,8,30,0.45)', 6, 8, w, h);
  for (let i = 0; i < w; i += 12) for (const ly of [-6, h - 2]) slab(ctx, '#33202c', i, ly, 10, 8);
  for (let i = 0; i < w; i += 12) for (const ly of [-4, h - 2]) slab(ctx, '#fbf6fb', i + 2, ly, 6, 6);
  slab(ctx, '#33202c', -2, 0, w + 4, h);
  slab(ctx, '#f3ecdc', 0, 2, w, h - 4);
  slab(ctx, '#fffaf0', 0, 2, w, 2);
  poly(ctx, '#e2d6ca', 0, 120, 60, h - 2, 0, h - 2);
  poly(ctx, '#e2d6ca', w, 24, w - 34, 2, w, 2);
  within(ctx, 0, 2, w, h - 4, () => {
    // Arrows first, and what they go between over them.
    for (let i = 0; i < Math.min(6, Math.floor(got)); i++) {
      if (i + 1 > got - (got < 7 ? 0.5 : 0)) continue;
      const [[ax, ay], [bx, by]] = [spot(i), spot((i + 1) % 6)];
      const long = Math.hypot(bx - ax, by - ay);
      const [u, v] = [(bx - ax) / long, (by - ay) / long];
      const [sx, sy, ex, ey] = [ax + u * 20, ay + v * 19, bx - u * 20, by - v * 19];
      for (const [c, d] of [[DEEP, 1], [SOUP, 0]] as const) {
        stroke(ctx, c, 3, sx, sy + d, ex, ey + d);
        stroke(ctx, c, 3, ex - u * 8 + v * 6, ey - v * 8 - u * 6 + d, ex, ey + d, ex - u * 8 - v * 6, ey - v * 8 + u * 6 + d);
      }
    }
    for (let i = 0; i < Math.min(6, Math.ceil(got)); i++) {
      const rows = DRAWN[ROUND[i]].trim().split(/\s+/);
      const all = rows.slice(0, Math.ceil(rows.length * Math.min(1, (got - i) * 1.6)));
      const [px, py] = spot(i).map(q => Math.round(q / 2) * 2);
      for (const [c, d] of [[DEEP, 2], [SOUP, 0]] as const) picture(ctx, all, { s: c }, px - rows[0].length, py - rows.length + d);
    }
    if (line === 'vsecond.there') {
      // Round it goes. It will be going round when they are all in bed.
      const [ax, ay] = spot(still ? 0 : (t * 2.4) % 6);
      oval(ctx, DEEP, ax, ay + 1, 7, 6);
      oval(ctx, '#ffb45c', ax, ay, 5, 4);
    }
    if (line === 'tell.avia.which') {
      const fall = still ? 0 : Math.max(0, 1 - age / 0.3);
      if (fall === 0) for (const [dx, dy] of [[-54, 6], [52, 2], [-40, 22], [42, 20]]) oval(ctx, SOUP, CX + dx, CY + dy, 4, 3);
      mountain(ctx, CX, CY + 18 - fall * 110, 1);
    }
  });
  if (line !== 'tell.avia.which') {
    // The ladle, wherever it has got to.
    const [px, py] = line === 'vsecond.there' ? [CX, CY + 6] : spot(Math.max(0, Math.min(6, got) - 0.3) + (still || got === to ? 0 : Math.sin(t * 13) * 0.06));
    for (const [c, q] of [['#24141f', 7], ['#c4cdd3', 3]] as const) stroke(ctx, c, q, px + 4, py - 2, px + 34, py - 62);
    oval(ctx, '#24141f', px, py, 12, 8);
    oval(ctx, '#c4cdd3', px, py - 1, 10, 6);
    oval(ctx, SOUP, px, py - 2, 7, 3);
    for (const [c, q] of [['#1c1426', 22], ['#3d3048', 17]] as const) stroke(ctx, c, q, px + 36, py - 66, px + 62, py - 96);
    poly(ctx, '#4a2636', px + 24, py - 72, px + 38, py - 72, px + 44, py - 66, px + 44, py - 56, px + 38, py - 52, px + 24, py - 52, px + 20, py - 56, px + 20, py - 68);
    poly(ctx, '#f3ceb2', px + 24, py - 70, px + 38, py - 70, px + 42, py - 66, px + 42, py - 58, px + 38, py - 54, px + 24, py - 54, px + 22, py - 58, px + 22, py - 68);
    poly(ctx, '#d9a48c', px + 36, py - 70, px + 38, py - 70, px + 42, py - 66, px + 42, py - 58, px + 38, py - 54, px + 36, py - 54);
    for (const d of [0, 5]) slab(ctx, '#c08a7c', px + 26, py - 62 + d, 9, 2);
  }
  ctx.restore();
}

/** For the test. */
export const HELPED = [...FLORETS.map(rows => [rows.trim().split(/\s+/), PALE] as const), ...Object.values(DRAWN).map(rows => [rows.trim().split(/\s+/), { s: SOUP }] as const)];
