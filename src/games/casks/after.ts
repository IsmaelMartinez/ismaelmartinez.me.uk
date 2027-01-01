/** What people have made of it all, afterwards: on the sand where he slept, and at the fountain. */
import { SAND } from './beach';
import { oval, slab, stroke, words, type Ctx } from './brush';
import { inked } from './pixels';
import { rowsOf } from './puppet';
import { boardFor, signed } from './signs';
import { DRIES } from './square';
import type { Story } from './story';
import { picture } from './tones';

const S = { a: SAND[0], b: SAND[1], c: SAND[2], d: SAND[3], e: SAND[4] };

/* a b c d e  sand, light to dark; the rest is what the tide had to offer. */
const UNCLE = rowsOf(`
  ..abc..
  .abbbc.
  .aebec.
  .bbbcd.
  aabbbcd
  abbbccd
  abbbccd
  bbbbccd`);
const GIRL = rowsOf(`
  a.yyo.c
  a.yyo.c
  bayyoc.
  .aebed.
  .bbbcd.
  ..abc..
  ..abc..
  ..bbd..`);
/** Ten people and a girl with a limpet on her head, by somebody with a bucket and a good memory. */
function sandTower(ctx: Ctx): void {
  oval(ctx, S.d, 2, -1, 30, 4);
  oval(ctx, S.b, 0, -2, 28, 3);
  for (const [n, high] of [[1, 42], [2, 28], [3, 14], [4, 0]] as const) {
    // A dark line between each and the next, or they are a heap.
    if (n > 1) slab(ctx, S.e, -n * 7 + 2, -14 - high, n * 14 - 4, 12);
    for (let i = 0; i < n; i++) picture(ctx, high === 42 ? GIRL : UNCLE, { ...S, y: '#ffd94f', o: '#d99a35' }, (i - n / 2) * 14, -18 - high);
  }
}

/** With somebody in it, head down, as he was. */
const POOL = rowsOf(`
  .....g...o....
  .....gg..oo...
  .....g...o....
  .....i...i....
  .....ii.ij....
  ......i.j.....
  ..abb.iij.bc..
  abWWwwijwwWwcd
  bcwwWwwwwWwwcd
  bbccccccccccdd
  .bcacbccacdcd.
  ..dddddddddd..`);
const POOL_PAINT = { ...S, W: '#d8f2f0', w: '#5fb4c4', i: '#5a78b4', j: '#3c5488', g: '#4fa65e', o: '#9a623c' };

const SPIRE = rowsOf(`
  ...kKKk...
  ...kKKk...
  ...rrrR...
  .kkKKKkkk.
  ....ab....
  ....bc....
  ...abcd...
  ...abcd...
  ..aabccd..
  ..abbccd..
  .aabbccdd.
  .dddddddd.
  .abbbcccd.
  .abeebccd.
  .abeebccd.
  .abbbcccd.
  .abbWWccd.
  .abWkWWcd.
  .abbWWccd.
  .abbbcccd.
  .abbbcccd.
  .abbeeccd.
  aabbeeccdd
  bbcccccddd`);

/** A sign on two sticks, and the shape he left between them, one leg longer than the other. */
function slept(ctx: Ctx): void {
  for (const x of [614, 676]) {
    slab(ctx, '#5c4032', x, 262, 4, 44);
    slab(ctx, '#a8703c', x, 262, 2, 44);
  }
  const r = boardFor(39, 2, 'slept1', 'slept2');
  slab(ctx, '#5c4032', 645 - r, 260, r * 2 + 4, 34);
  slab(ctx, '#fff1cc', 647 - r, 262, r * 2, 30);
  slab(ctx, '#ffffff', 647 - r, 262, r * 2, 2);
  slab(ctx, '#d9b98a', 647 - r, 290, r * 2, 2);
  slab(ctx, '#d9b98a', 645 + r, 264, 2, 28);
  words(ctx, signed('slept1'), 647, 276, 9, '#a83440');
  words(ctx, signed('slept2'), 647, 288, 9, '#4a3a50');
}
/** Dark where the sand goes down, light where it comes up again. */
const HOLLOW = rowsOf(`
  ..............ddddd...............................
  .............dcccccdd.............................
  ..............dccccccdd...............ddddddddd...
  ....ddddd.......dcccccccddddd...ddddddcccccccccd..
  ..ddcccccdd....ddccccccccccccddddccccccccccccccca.
  .dcccccccccddddcccccccccccccccccccccccccaaaaaaaa..
  .dcccccccccccccccccccccccccccccccccaaaaa..........
  .accccccccccccccccccccccccccccccccccdddddddddd....
  ..aacccccaaaaccccccccccccaaaaaccccccccccccccccdd..
  ....aaaaa...dcccccccaaaaa......aaaaccccccccccccca.
  ..........ddccccccaa...............aaaaaaaaaaaaa..
  .........dcccccaaa................................
  ..........aaaaa...................................`);

const HOLE = { a: '#fff0c4', c: '#c8965c', d: '#986a42' };

/** Round him, and flat on the sand: over the sand and under everybody. */
export function drawSlept(ctx: Ctx, s: Story, gone: boolean): void {
  if (!gone || !s.flags.sawPub) return;
  inked(ctx, 'slept', 0, 647, 306, [48, 52, 48, 4], c => {
    c.translate(-647, -306);
    slept(c);
  });
  picture(ctx, HOLLOW, HOLE, 594, 314);
}

/** On the sand between the rules and the thistle. */
export function drawSandworks(ctx: Ctx, s: Story): void {
  if (s.flags.hat) inked(ctx, 'spire', 0, 852, 306, [16, 56, 16, 6], c => picture(c, SPIRE, { ...S, k: '#1f1a2a', K: '#4a4258', r: '#e0524a', R: '#a83440', W: '#fff6e2' }, -10, -46));
  if (s.count.splash) inked(ctx, 'pool', 0, 882, 314, [20, 30, 20, 6], c => picture(c, POOL, POOL_PAINT, -14, -22));
  if (s.flags.fed) inked(ctx, 'sandtower', 0, 932, 308, [34, 66, 34, 6], sandTower);
}

const DIVER = rowsOf(`
  ......rrrrrr......
  ....rrwwwwwwrr....
  ...rrwwwwwwkkrr...
  ..rrrrwwwwkkwwrr..
  .rwwrrrwwkkwwwwwr.
  .rwwkrrrkkkwwwwwr.
  rwwwwkkrrkkwwwwwwr
  rwwwwkkkrrrkwwwwwr
  rwwwkkwkkrrrwwwwwr
  rwwwkwwwkkrrrwwwwr
  rwwwwwwwwwwrrrwwwr
  .rwwwwwwwwwwrrrwr.
  .rwwbwwbwwbwwrrrr.
  ..rbwbbwbbwbbwrr..
  ...rrwwwwwwwwrr...
  ....rrwwwwwwrr....
  ......rrrrrr......`);
const RING = rowsOf(`
  ....rrrR....
  ..wwrrrRWW..
  .wwwrrrRwWW.
  .www....wWW.
  rrr......RRR
  rrr......RRR
  rrr......RRR
  RRR......RRR
  .www....wWW.
  .wwwrrRRwWW.
  ..wWrRRRWW..
  ....RRRR....`);
/** Once a man has come down in it: something to throw him, and something to tell the next one. */
export function drawLifeguard(ctx: Ctx, s: Story, splash: number | null): void {
  if (!s.count.splash || (splash !== null && splash < DRIES)) return;
  inked(ctx, 'nodiving', 0, 484, 300, [22, 78, 22, 4], c => {
    slab(c, '#5a5468', -2, -44, 4, 44);
    slab(c, '#a8a4b4', -2, -44, 2, 44);
    picture(c, DIVER, { r: '#d9443f', w: '#fff6e2', k: '#33283c', b: '#4f9ac0' }, -18, -76);
  });
  inked(ctx, 'ring', 0, 536, 286, [14, 14, 14, 14], c => picture(c, RING, { r: '#ea5a4c', R: '#b8383c', w: '#fff9ea', W: '#d9ccb8' }, -12, -12));
  stroke(ctx, '#f3e3c0', 1, 524, 288, 516, 298, 520, 304, 530, 302);
}

const PIGEON = [rowsOf(`
  ..gg........
  .gkgg.......
  yyggG.......
  ..vGGwwww...
  ..wvwwwwWW..
  ..wwwwbwbWWb
  ...wwwbWbWbb
  ....wwWWW...
  .....r.r....
  ....rr.rr...`), rowsOf(`
  ............
  ............
  ............
  ....wwwwww..
  ...GwwwwwWW.
  ..GGwwbwbWWb
  .ggvwwbWbWbb
  .gkgvwWWW...
  yygg.r.r....
  .y..rr.rr...`)];
const PIGEON_PAINT = { g: '#6f86a4', G: '#55688a', k: '#ffcf5a', y: '#e8c49a', v: '#a878b8', w: '#d3d8e4', W: '#a4acc2', b: '#4c5270', r: '#e07058' };
/** They have heard that there is bread, and that it comes from a height. */
export function drawPigeons(ctx: Ctx, clock: number): void {
  for (const [i, x] of [1030, 1060].entries()) {
    const lap = (clock * 0.9 + i * 2.3) % 5;
    const down = lap > 1.2 && lap < 3.8 && Math.floor(clock * 5 + i) % 2 === 0;
    const on = lap > 3.8 ? Math.min(6, Math.floor((lap - 3.8) * 10)) * 2 : lap < 1.2 ? 12 - Math.min(6, Math.floor(lap * 10)) * 2 : 0;
    inked(ctx, `pigeon${+down}`, 0, x - on, 312 + i * 6, [14, 22, 14, 4], c => picture(c, PIGEON[+down], PIGEON_PAINT, -12, -20));
  }
}

/** For the test: every picture here, with its colours. */
export const AFTER = [
  [UNCLE, S], [GIRL, { ...S, y: '', o: '' }], [POOL, POOL_PAINT], [SPIRE, { ...S, k: '', K: '', r: '', R: '', W: '' }], [HOLLOW, HOLE],
  [DIVER, { r: '', w: '', k: '', b: '' }], [RING, { r: '', R: '', w: '', W: '' }], ...PIGEON.map(rows => [rows, PIGEON_PAINT] as const)
] as const satisfies readonly (readonly [readonly string[], Readonly<Record<string, string>>])[];
