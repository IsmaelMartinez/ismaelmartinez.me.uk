/** Who has the cow's place once she has gone home. It depends on the weather, and none of them pays. */
import { slab, stroke, poly, under, type Ctx } from './brush';
import { words } from './brush';
import { inked } from './pixels';
import { rowsOf } from './puppet';
import { boardFor, signed } from './signs';
import type { Weather } from './story';
import { picture } from './tones';

/** The crab's cousin, who is here for the rest. */
const COUSIN = rowsOf(`
  .......RRRRRRR.......
  .....RRRLLLRRRRR.....
  ....RRLLRRRRRRRRR....
  ....RKKKKKRKKKKKR....
  ...RRKBBKKKKBBKKRr...
  ...RRRKKKRRRKKKRRr...
  ...rRpRRRmmmRRpRrr...
  ....rrRRRRRRRRrrr....
  ......rrrrrrrrr......`);
const CLAW = rowsOf(`
  .RR..R
  RLR.RR
  RRRRRr
  .RRRr.`);
const COUSIN_PAINT = { R: '#f08a5a', L: '#ffc08a', r: '#c4553f', K: '#2b2440', B: '#7fc4e0', m: '#7a2436', p: '#ffb4a0' };

function sunbather(ctx: Ctx, x: number, y: number, clock: number): void {
  // A towel for somebody his size, laid with care.
  for (let i = 0; i < 9; i++) poly(ctx, i % 2 ? '#fff6e2' : '#3f9aa8', x - 36 + i * 8, y + 6, x - 28 + i * 8, y + 6, x - 22 + i * 7, y - 8, x - 29 + i * 7, y - 8);
  slab(ctx, '#2c6e84', x - 36, y + 6, 72, 2);
  // At the head of it, clear of his own board, which nobody could read for it.
  stroke(ctx, '#f7edd4', 2, x - 12, y - 2, x - 18, y - 44);
  for (let i = 0; i < 4; i++) poly(ctx, ['#ffd35c', '#ef6f5a', '#ffd35c', '#c9453d'][i], x - 40 + i * 11, y - 36 + i, x - 29 + i * 11, y - 35 + i, x - 18, y - 50);
  const wave = Math.floor(clock * 2.5) % 8 === 0 ? 2 : 0;
  inked(ctx, 'cousin', wave + (Math.sin(clock * 1.8) > 0 ? 1 : 0), x - 6, y, [40, 40, 40, 6], c => {
    for (const s of [-1, 1]) for (const k of [0, 1]) stroke(c, '#c4553f', 2, s * 14, -4 - k * 3, s * (22 + k * 2), -2 + k * 2);
    stroke(c, '#c4553f', 3, -14, -10, -24, -14);
    picture(c, CLAW, COUSIN_PAINT, -34, -24 - wave * 2);
    picture(c, COUSIN, COUSIN_PAINT, -21, -20 - (Math.sin(clock * 1.8) > 0 ? 2 : 0));
  });
}

const BUCKET = rowsOf(`
  ...hhhhhhhhh...
  ..LLRRRRRRRrr..
  ..LRRRRRRRRRr..
  ..LRRwRRRRRRr..
  ..LRRwwRRRRRr..
  .LLRwwwwRwRRrr.
  .LRRwwwwwwRRRr.
  .LRRwwwwRwRRRr.
  .LRRRRRRRRRRRr.
  .LRRRRRRRRRRRr.
  LLRRRRRRRRRRRrr
  hhhhhhhhhhhhhhh
  dddddddddddddrd`);
/** It has two feet, and it would rather you had not noticed. */
function lodger(ctx: Ctx, x: number, y: number, clock: number): void {
  under(ctx, x, y, 22);
  const lap = clock % 7;
  const peep = lap > 4.6 && lap < 6.2;
  const shuffle = lap > 6.4 ? Math.floor(clock * 8) % 2 : 0;
  inked(ctx, 'lodger', (peep ? 1 : 0) + shuffle * 2, x, y, [30, 46, 30, 4], c => {
    for (const s of [-1, 1]) {
      slab(c, '#c9742c', s * 6 - 2, -6, 2, 5);
      slab(c, '#f2a546', s * 6 - 4 - (s > 0 ? shuffle * 2 : 0), -2, 6, 2);
    }
    if (peep) {
      slab(c, '#ffffff', -20, -14, 12, 8);
      slab(c, '#2b2440', -16, -12, 2, 2);
      poly(c, '#f6b84a', -28, -10, -20, -12, -20, -6);
    }
    poly(c, '#5d6679', 14, -12, 24, -8, 14, -6);
    picture(c, BUCKET, { h: '#ffb09a', L: '#f98a72', R: '#d9503f', r: '#a83440', d: '#6e2036', w: '#fff0d4' }, -15, -32 - (peep ? 4 : 0));
  });
}

/** It was at the other end of the beach this morning. */
function walker(ctx: Ctx, x: number, y: number, clock: number): void {
  for (let i = 0; i < 7; i++) for (const s of [0, 1]) slab(ctx, '#a9804f', x - 52 - i * 18 - s * 7, y + (s ? 2 : -4) + (i % 2) * 2, 4, 2);
  under(ctx, x, y, 30);
  const step = Math.floor(clock * 5) % 4;
  const puff = Math.floor(clock * 3) % 2;
  const [a, b] = [[0, 6, 0, -6][step], [4, 0, 4, 0][step]];
  inked(ctx, 'walker', step * 2 + puff, x, y, [44, 74, 48, 4], c => {
    // The far legs, the canvas with the wind in it, and the near legs.
    stroke(c, '#7a5234', 3, -20, -46, 18 - a, -b);
    stroke(c, '#7a5234', 3, 24, -30, -18 + a, 0);
    for (let i = 0; i < 6; i++) {
      const [u, v] = [i / 6, (i + 1) / 6];
      const at = (k: number) => [-32 + k * 56, -66 + k * 38 + Math.sin(k * Math.PI) * (10 + puff * 5)] as const;
      const [p, q] = [at(u), at(v)];
      poly(c, i % 2 ? '#fff3dc' : '#e0604a', p[0], p[1], q[0], q[1], q[0] + 14, q[1] + 3, p[0] + 14, p[1] + 3);
      poly(c, i % 2 ? '#d9c8b4' : '#a83c44', p[0], p[1], q[0], q[1], q[0], q[1] + 3, p[0], p[1] + 3);
    }
    stroke(c, '#d2a064', 3, -32, -66, 22 + a, -b);
    stroke(c, '#d2a064', 3, 26, -30, -22 - a, 0);
    stroke(c, '#d2a064', 3, -32, -66, -18, -63);
    stroke(c, '#d2a064', 3, 24, -28, 38, -25);
  });
}

/** So that nobody asks. It stands out in the weather like any other board, so it is drawn with whatever else of the place has that laid over it. */
export function drawLet(ctx: Ctx, x: number, y: number): void {
  const r = boardFor(17, 3, 'let');
  under(ctx, x, y, 12);
  inked(ctx, `let ${signed('let')}`, 0, x, y, [50, 60, 50, 4], c => {
    for (const s of [-1, 1]) {
      slab(c, '#8a5c3c', s * (r - 8) - 2, -30, 4, 30);
      slab(c, '#c08a58', s * (r - 8) - 2, -30, 2, 30);
    }
    slab(c, '#f7edd4', -r, -48, r * 2, 22);
    slab(c, '#ffffff', -r, -48, r * 2, 2);
    slab(c, '#c9b48c', -r, -28, r * 2, 2);
    words(c, signed('let'), 0, -32, 9, '#c9453d');
  });
}

export function drawTenant(ctx: Ctx, x: number, y: number, weather: Weather, clock: number): void {
  if (weather === 'sun') sunbather(ctx, x, y, clock);
  else if (weather === 'rain') lodger(ctx, x, y, clock);
  else if (weather === 'wind') walker(ctx, x, y, clock);
}
