/** The waiter of the Number One: brother to somebody on the beach, and of another school. */
import { under, type Ctx } from './brush';
import { FAR_SHELL, plated, prong, SHELL } from './animals';
import { rgb, Sheet, type Paint, type Picture } from './figure';
import { stamp } from './pixels';
import { draw, drawings, rowsOf, type Drawing } from './puppet';

/*
 * L R r e  his shell, light to dark, and combed     p  a cheek     m  a mouth that has said good morning
 * X x z    a bow tie, the colour of the curtains
 */
const BODY = rowsOf(`
  ....LLLLLLRRRRRr....
  ....LLRRRRRRRRRr....
  .LLLRRrrRRRRrrRRrr..
  .LLRRRRRRRRRRRRRrr..
  LLRRRRRRRRRRRRRRRrre
  LRRppRRRRRRRRppRRrre
  LRRRRRRmmmmRRRRRRrre
  RRRRRRRRRRRRRRRRRrre
  RRRRRRRRRRRRRRRRRrre
  ..RRRRRRRRRRRRRRre..
  ..rRRXXzRRRzXXRRre..
  ..rRXxXzXzXxXRRrre..
  .....XxxzzzxxXre....
  .....xxzrrrzxxre....
  .....eeeeeeeeee.....`);
/* He has seen a good many of us, and has not raised either of these more than half way since 1974. */
const LIDDED = rowsOf(`
  RRRR.RRRR
  RRRr.RRRr
  eeee.eeee
  WKKW.WKKW
  .WW...WW.`);
const LOOKS_UP = rowsOf(`
  WKKW.WKKW
  WKKW.WKKW
  WWWW.WWWW
  WWWW.WWWW
  .dd...dd.`);
const LOOKS_DOWN = rowsOf(`
  RRRR.RRRR
  RRRr.RRRr
  RRRr.RRRr
  eeee.eeee
  .rr...rr.`);
const WIDE_OPEN = rowsOf(`
  WWWW.WWWW
  WWWW.WWWW
  WKKW.WKKW
  WKKW.WKKW
  .dd...dd.`);
const SIDEWAYS = rowsOf(`
  RRRR.RRRR
  RRRr.RRRr
  eeee.eeee
  WWKK.WWKK
  .WW...WW.`);
const ASKANCE = SIDEWAYS.map(r => r.replace('WWKK.WWKK', 'KKWW.KKWW'));
const OUT = rowsOf(`
  .LL........
  LRRRRRrrr..
  LRRRRRRRRrr
  .RRRRRRRRre
  ..rrrrrree.`);
const UP = rowsOf(`
  ..LL...RR.
  .LRR...RRr
  LRRr..RRRr
  LRRR.RRRRr
  LRRRRRRRre
  .RRRRRRre.
  ..rrrrre..`);
const SHUT = rowsOf(`
  .LLRRr..
  LRRRRRr.
  LRRRRRRr
  RRReRRre
  .rrrrre.`);
/* A napkin, over an arm that is not going anywhere. */
const NAPKIN = rowsOf(`
  .NNNNNn.
  NNNNNNnn
  NNNnNNnn
  NNNnNNno
  NNNnNNno
  ttttttto
  NNNnNNno
  NNn.NNn.
  .n...n..`);
const PAINT: Drawing[1] = {
  X: rgb('#7fdcc6'), x: rgb('#2f9a92'), z: rgb('#174e58'),
  L: rgb('#ffb48a'), R: rgb('#e0654a'), r: rgb('#b04242'), e: rgb('#7a2a40'), p: rgb('#f29a8c'), m: rgb('#6d2036'), W: rgb('#fffaf0'), w: rgb('#c9c6d8'), k: rgb('#2c2136'), K: rgb('#261a2e'), d: rgb('#c9b9c8'),
  N: rgb('#fffaf0'), n: rgb('#d3cfde'), o: rgb('#a6a3bc'), t: rgb('#d8503c'),
  c: rgb('#dfe6ee'), C: rgb('#8c96aa'), g: rgb('#f4cc58'), G: rgb('#b9812f'), h: rgb('#fff0b4'), T: rgb('#f0574a'), U: rgb('#b8323c'), v: rgb('#5d9a4c'), q: rgb('#c99a5c'), Q: rgb('#8f623c'), j: rgb('#ecc88a'),
  A: rgb('#c98a52'), B: rgb('#a0623a'), D: rgb('#6f3f2c'), y: rgb('#f0c04c')
};
const FORK = rowsOf('c.c.c c.c.c cCcCc .ccC. ..c.. ..c.. ..c.. ..C..');
const SPOON = rowsOf('.cc. cccC cccC .cC. .c.. .c.. .c.. .C..');
const COIN = rowsOf('.gg. ghgG gggG .GG.');
const TOMATO = rowsOf('..vv.. .TvvT. TTTTTU TTTTTU TTTTUU .UUUU.');
const ROLL = rowsOf('..jjjj... .jqqqqq.. jqqqqqqQ. qqqqqqQQQ .QQQQQQQ.');
const RUBBED = rowsOf('..TTTT... .TTjTTT.. TTTTTTTU. qqTqqqQQQ .QQQQQQQ.');
const CARD = rowsOf('NNNNNNNn NkkkNkNn NNNNNNNn NkNkkkNn nnnnnnnn');
export const CASE = rowsOf(`
  .............DDDDDDDD.............
  ............DD......DD............
  ............D...yy...D............
  ............D..y..y..D............
  AAAAAAAAAAAAAAAyyAAAAAAAAAAAAAAAAA
  AAyBBBAAAAAAAAABAAAAAAAAAAAABBByAA
  AyBBBBABBBBBBBBBBBBBBBBBBBBABBBByB
  ABBBBBABBBBBBBBBBBBBBBBBBBBABBBBBB
  BBBBBBABBBBBBByyyyBBBBBBBBBABBBBBB
  DDDDDDADDDDDDDyDDyDDDDDDDDDADDDDDD
  ABBBBBABBBBBBByyyyBBBBBBBBBABBBBBD
  ABBBBBABBBBBBBBBBBBBNNNNNBBABBBBBD
  ABBBBBABBBBBBBBBBBBBNkkkNBBABBBBBD
  ABBBBBABBBBBBBBBBBBBNNNNNBBABBBBBD
  ABBBBBABBBBBBBBBBBBBNkkNNBBABBBBBD
  ABBBBBABBBBBBBBBBBBBnnnnnBBABBBBBD
  AyBBBBABBBBBBBBBBBBBBBBBBBBABBBByD
  ByyBBBABBBBBBBBBBBBBBBBBBBBABBByyD
  DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD`);
/** Everything he is made of, for a test to go through letter by letter. */
/** One breakfast, and two of everything that goes with it. */
const TRAY = rowsOf(`
  ......CCCC................
  ....CccccccC.....w.....w..
  ...CchccccccC...WWWW.WWWW.
  ..CchcccccccCC..WWWwwWWWww
  ..CcccccccccCC..WWWw.WWWw.
  .CCCCCCCCCCCCCC.WWWw.WWWw.
  gggggggggggggggggggggggggg
  .GGGGGGGGGGGGGGGGGGGGGGGG.`);
export const WAITER: readonly Drawing[] = drawings(PAINT, TRAY, BODY, LIDDED, LOOKS_UP, LOOKS_DOWN, WIDE_OPEN, SIDEWAYS, OUT, UP, SHUT, NAPKIN, FORK, SPOON, COIN, TOMATO, ROLL, RUBBED, CARD, CASE);

/** What he can be at. */
export type Duty = 'waits' | 'stands' | 'lays' | 'moment' | 'back' | 'coin' | 'coinback' | 'takes' | 'rubs' | 'rubbed' | 'carries' | 'dusts' | 'card' | 'fork' | 'blind' | 'tray' | 'tie';
interface How { eyes: readonly string[]; open: 0 | 1; step: 0 | 1 | 2; k: 0 | 1 | 2 }

const flipped = (rows: readonly string[]): string[] => rows.map(r => [...r].reverse().join(''));

function build(duty: Duty, { eyes, open, step, k }: How): Picture {
  const sheet = new Sheet(1, 80, 92);
  const lay = (rows: readonly string[], x: number, y: number) => draw(sheet, PAINT, rows, x, y);
  // Four on each side. They go down a slope the way other people's go along the flat.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const up = step && (i + (s > 0 ? 1 : 0) + step) % 2 ? 1 : 0;
      prong(sheet, i < 2 ? FAR_SHELL : SHELL, [s * (4 + i), -5], [s * (11 + i * 2.4), -12 + i * 2.7 - up], [s * (12 + i * 3), -(i < 2 ? 1 : 0) - up]);
    }
  }
  const back = duty === 'back';
  lay(back ? BODY.map(r => r.replace(/[Wwkmp]/g, 'R')) : BODY, -10, -18);
  if (back) {
    // An apron string, in a bow he can tie without looking.
    sheet.next();
    sheet.box(-9, -9, 18, 1, PAINT.W as Paint);
    lay(rowsOf('NN.NN NnNnN .NNN. NN.NN N...N'), -3, -11);
  } else if (open) sheet.box(-2, -11, 4, 1, PAINT.K);
  // Eyes, on stalks that he keeps straight.
  sheet.next();
  sheet.box(-3, -20, 1, 3, SHELL[1]);
  sheet.box(3, -20, 1, 3, SHELL[1]);
  lay(back ? LOOKS_DOWN : eyes, -5, -25);
  /** The arm that has the napkin, kept across and level. */
  const napkin = () => {
    plated(sheet, SHELL, [-9, -10], [-15, -9], [-15, -13]);
    lay(flipped(UP), -20, -20);
    lay(NAPKIN, -19, -12);
  };
  const arm = (x: number, y: number, claw: readonly string[], cx: number, cy: number, held?: readonly string[], hx = 0, hy = 0) => {
    plated(sheet, SHELL, [9, -10], [13, -9], [x, y]);
    if (held) lay(held, hx, hy);
    lay(claw, cx, cy);
  };
  if (duty === 'tray') {
    // Level, whatever the rest of him is doing.
    lay(TRAY, -4, -38);
    arm(15, -18, UP, 6, -29);
    napkin();
  } else if (duty === 'carries') {
    // Both of them up, and the case on top, as if there were candles on it.
    lay(CASE, -17, -52 - k);
    for (const s of [-1, 1]) {
      plated(sheet, SHELL, [s * 9, -11], [s * 14, -15], [s * 12, -27 - k]);
      lay(s < 0 ? flipped(SHUT) : SHUT, s * 12 - 4, -33 - k);
    }
  } else if (duty === 'dusts') {
    plated(sheet, SHELL, [-9, -10], [-14, -12], [-15 - k * 2, -13]);
    lay(NAPKIN, -21 - k * 2, -12);
    lay(flipped(SHUT), -20 - k * 2, -16);
    arm(14, -8, SHUT, 10, -8);
  } else if (duty === 'back') {
    arm(14, -14, SHUT, 11, -19, SPOON, 13, -26 + k);
    plated(sheet, SHELL, [-9, -10], [-14, -9], [-13, -14]);
    lay(flipped(SHUT), -18, -19);
  } else if (duty === 'blind') {
    // He has seen nothing. One corner of it goes up now and then, to see it again.
    lay(k ? NAPKIN.map((r, i) => (i > 5 ? r.replace(/^.../, '...') : r)) : NAPKIN, -5, -27);
    for (const s of [-1, 1]) {
      plated(sheet, SHELL, [s * 9, -10], [s * 13, -13], [s * 8, -22]);
      lay(s < 0 ? flipped(SHUT) : SHUT, s * 8 - 4, -27);
    }
  } else if (duty === 'takes' || duty === 'rubs' || duty === 'rubbed') {
    if (duty !== 'takes') lay(duty === 'rubbed' ? RUBBED : ROLL, -6, -6);
    plated(sheet, SHELL, [-9, -10], [-13, -7], [-10, -4]);
    lay(flipped(SHUT), -14, -7);
    if (duty === 'takes') arm(14, -15, UP, 10, -20, TOMATO, 12, -26);
    else if (duty === 'rubs') arm(12, -10, SHUT, 1 + k * 3, -12, TOMATO, -2 + k * 3, -9);
    else arm(14, -14, UP, 10, -20);
  } else if (duty === 'tie') {
    napkin();
    arm(13, -8, SHUT, 3, -7 + k);
  } else {
    napkin();
    if (duty === 'waits') arm(15, -12, OUT, 13, -16);
    else if (duty === 'stands') arm(13, -6, SHUT, 9, -7);
    else if (duty === 'moment') arm(14, -20, UP, 10, -29);
    else if (duty === 'coin' || duty === 'coinback') arm(14, -14, SHUT, 11, -16, k === 1 ? rowsOf('g h g G') : COIN, k === 1 ? 14 : 13, -20);
    else if (duty === 'card') arm(16, -7, SHUT, 12, -8, CARD, 15, -11);
    else arm(16, -6 - k, SHUT, 12, -8 - k, duty === 'fork' ? FORK : k ? FORK : SPOON, 15, -14 - k);
  }
  return sheet.finish();
}

const kept = new Map<string, Picture>();

/**
 * Him, at whatever he is at. `t` is the clock, which he only follows as far as
 * he has to: he blinks, and that is it, until somebody pays.
 */
export function drawWaiter(ctx: Ctx, x: number, y: number, duty: Duty, t: number, p: { talking?: boolean; walking?: boolean; k?: 0 | 1 | 2; aside?: boolean } = {}): void {
  const blink = Math.sin(t * 0.9) > 0.985;
  const eyes = blink ? LOOKS_DOWN
    : duty === 'tie' ? ASKANCE
    : duty === 'waits' ? (p.aside ? SIDEWAYS : LOOKS_UP)
      : duty === 'lays' || duty === 'fork' || duty === 'card' || duty === 'rubs' || duty === 'dusts' || duty === 'rubbed' ? LOOKS_DOWN
        : duty === 'takes' ? WIDE_OPEN
          : duty === 'coin' || duty === 'coinback' ? SIDEWAYS : LIDDED;
  const step = p.walking ? ((1 + (Math.floor(t * 7) % 2)) as 1 | 2) : 0;
  const open = p.talking && Math.sin(t * 14) > 0 ? 1 : 0;
  const k = p.k ?? 0;
  const key = `${duty}${eyes === LOOKS_DOWN ? 'd' : eyes === LOOKS_UP ? 'u' : 's'}${open}${step}${k}`;
  let made = kept.get(key);
  if (!made) kept.set(key, (made = build(duty, { eyes, open, step, k })));
  under(ctx, x, y, 24);
  stamp(ctx, made.canvas, x, y, made.ox, made.oy);
}

/** Along the quay with it, sideways, from her end of it to his: `age` for how long he has been coming, or null once he is there. */
export function breakfast(ctx: Ctx, to: number, age: number | null, t: number): void {
  const left = age === null ? 0 : Math.max(0, 190 - age * 62);
  drawWaiter(ctx, to + left, 306, 'tray', t, { walking: left > 0 });
}

let packed: Picture | null = null;
/** The case by itself, on its feet. */
export function drawCase(ctx: Ctx, x: number, y: number): void {
  if (!packed) {
    const sheet = new Sheet(1, 48, 40);
    draw(sheet, PAINT, CASE, -17, -18);
    packed = sheet.finish();
  }
  under(ctx, x, y + 1, 34);
  stamp(ctx, packed.canvas, x, y, packed.ox, packed.oy);
}

const cards = new Map<boolean, Picture>();
/** One more place, and a card on it: for Monday, and then for any. */
export function drawPlaced(ctx: Ctx, x: number, y: number, any: boolean): void {
  let made = cards.get(any);
  if (!made) {
    const sheet = new Sheet(1, 40, 28);
    sheet.next();
    sheet.box(-9, -2, 14, 2, PAINT.n as Paint);
    sheet.box(-7, -2, 10, 1, PAINT.N as Paint);
    draw(sheet, PAINT, FORK, -14, -8);
    draw(sheet, PAINT, any ? rowsOf('NNNNNNNNn NtkktkkNn NNNNNNNNn NkkNkkkNn NNNNNNNNn nnnnnnnnn') : CARD, any ? 3 : 4, any ? -7 : -6);
    cards.set(any, (made = sheet.finish()));
  }
  stamp(ctx, made.canvas, x, y, made.ox, made.oy);
}
