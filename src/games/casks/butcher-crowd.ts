/** Three hundred and ten people in a shop for twelve: heads in rows, painted once for each thing they do, and the same in the dark, when there is nothing to them but eyes. */
import { hash01 } from '../engine';
import { slab, type Ctx } from './brush';
import { outline, paintOf, PIXEL, stamp } from './pixels';
import { WIDTH } from './places';
import { rowsOf } from './puppet';
import { mix, picture } from './tones';

const WIDE = WIDTH.butcher / PIXEL;

/*
 * H h D  hair, light to dark   S s d  skin, light to dark   k  an eye   n  a nose   m  a mouth
 * C c e  a coat, light to dark   w  a collar   1 2 3  a hat, light to dark   4  its band
 */
/** Close to, and three rows back. Looking to the right, all of them, until they are turned round. */
const MID = rowsOf(`
  ...hhhhhhh..
  ..hHHHhhhhh.
  .hHHhhhhhhh.
  .hhhhhhhhhh.
  .hhDhsSSSSS.
  .hDdSSSSSSS.
  .hDsSkSSkSS.
  .hdsSSSSSSnn
  ..dsSSSSSSS.
  ..dsSSmmmSS.
  ..ddSSSSSSS.
  ....ddss....
  CCCCcwwwccce
  CCCCcwwccccc
  CcCCCcccCcce
  CcCCCcccCcce
  CcCCcccccCce
  CccCccecccee`);
const FAR = rowsOf(`
  ..hhhhhh.
  .hHHhhhh.
  .hhhhhhhh
  .hhsSSSS.
  .hdSkSkS.
  .hdSSSSnn
  ..dsSmmS.
  ..ddSSSS.
  ...dss...
  CCccwccce
  CcCcecCce
  CcCcecCce
  CccCeccee`);
/** What is on their heads, or is not: laid over the first of the rows. An underscore takes away what was there. */
const TOPS: readonly (readonly [close: string, far: string])[] = [
  ['............', '.........'],
  // Next to nothing.
  [`____________
    ___sSSSSSs__
    ..sSSSSSSSs.
    .sSSnnSSSSs.
    .hsSnSSSSSs.
    .hdSSSSSSSS.`, `_________
    ...SSSS..
    .sSnSSSs.
    .hsSSSSs.`],
  // A cap.
  [`____________
    ..11222222..
    ..122222222.
    .1122222222.
    .2222222233.
    ..DDdd333333`, `_________
    .122222.
    .1122222.
    .22333333`],
  // A tammy with a bobble.
  [`.....44.....
    ....2442....
    .1112222222.
    111222222223
    .22333333332
    ..hDd.......`, `....44...
    .1122222.
    112222223
    .h3333333`],
  // A bun, and what holds it up.
  [`...hHHhh....
    ...hHhhD....
    ..hhhhhhhh..
    .hhHHhhhhhh.
    .hhhhhhhhhh.
    .hDhdSSSSSS.`, `..hHhh...
    ..hhhh...
    .hHhhhhh.
    .hhhhSSs.`],
  // A scarf, tied under the chin.
  [`....11222...
    ..111222222.
    .11222222222
    .1222222222.
    .1223sSSSSs.
    .123SSSSSSS.
    .12sSkSSkSS.
    .122SSSSSSnn
    ..22sSSSSSn.
    ..223SmmmS..
    ...2233333..
    ....2442....`, `...1222..
    ..112222.
    .12222222
    .12sSSSs.
    .12SkSkS.
    .12SSSSnn
    ..22SmmS.
    ..22333..`],
  // Long, and never yet tied up in her life.
  [`...hhhhhhh..
    ..hHHHHhhhh.
    .hHHHhhhhhh.
    .hHhhhhhhhh.
    hhHhhhSSSSh.
    hHhhdSSSSSS.
    hHhdSkSSkSS.
    hHhdSSSSSSnn
    hHhdsSSSSSn.
    hhhDdsSmmm..
    .hhhDdSSSs..
    .hhhhDdss...
    .hhhDwwwCc..`, `...hhhh..
    ..hHHhhh.
    .hHhhhhhh
    hHhhSSSs.
    hHhSkSkS.
    hHhSSSSnn
    hhhdSmmS.
    .hhDdSSs.
    .hhDss...`],
  // Curls.
  [`..h.hh.hh.h.
    .hHhhHhhHhhh
    hhHhhhhHhhhh
    hhhhHhhhhhHh
    .hhDhhSShhh.
    hhDdSSSSSSS.
    hhDsSkSSkSS.`, `..hh.hh.h
    .hHhhHhhh
    hhhhHhhhh
    .hhhSSSh.
    hhdSkSkS.`],
  // A hat for funerals, christenings and this.
  [`...122222...
    ...122222...
    ...122223...
    ...444443...
    .11222222233
    ..Dhd.......`, `..12223..
    ..12223..
    ..44443..
    .11222223`]
];
/** And what is on the lower half of some of them. */
const CHINS: readonly (readonly [close: string, far: string])[] = [
  ['', ''], ['', ''], ['', ''],
  // A moustache.
  [`............
    ............
    ............
    ............
    ............
    ............
    ............
    ............
    ......hhhhh.
    .....hhmmhh.`, `.........
    .........
    .........
    .........
    .........
    .........
    ....hhhh.`],
  // A beard, with most of a dinner in it, once.
  [`............
    ............
    ............
    ............
    ............
    ............
    ............
    ..hh........
    ..hhh.hhhhh.
    ..hhhhhmmhh.
    ...HHHhhhhh.
    ....hHHhhh..
    .....hhhh...`, `.........
    .........
    .........
    .........
    .........
    ..h......
    ..hhhhhh.
    ..hHHhhh.
    ...hhhh..`],
  // Spectacles.
  [`............
    ............
    ............
    ............
    ............
    ...DDDDDDDD.
    ...DwkDDwkD.
    ....DDD.DDD.`, '']
];

// Off the same ladder as everybody who is drawn by name: a light, its own and a dark, well apart.
const HAIRS = [['#926d49', '#6d4924', '#492424'], ['#ffdb6d', '#db9249', '#924924'], ['#ff9249', '#b64924', '#6d2424'], ['#dbdbdb', '#b6b6b6', '#6d6d92'], ['#49496d', '#242449', '#242424'], ['#b66d49', '#924924', '#492424']] as const;
const SKINS = [['#ffdbb6', '#ffb692', '#b66d49'], ['#ffb692', '#db926d', '#924949'], ['#db9249', '#b66d49', '#6d4924'], ['#ffdbb6', '#db9292', '#b66d6d']] as const;
const COATS = [['#6d92b6', '#496d92', '#24496d'], ['#db6d49', '#b64949', '#6d2449'], ['#6db66d', '#499249', '#246d49'], ['#ffb649', '#b69249', '#6d4924'], ['#9292b6', '#6d4992', '#492449'], ['#ffffdb', '#dbb692', '#92926d'], ['#db9249', '#926d49', '#6d4924'], ['#6d6d92', '#49496d', '#242449']] as const;

type Way = 'left' | 'right' | 'about' | 'him' | 'chair';
/** What all of them do at once: which way they look, and what with. */
export interface Mood {
  way: Way;
  mouth?: 'open' | 'wide' | 'eats';
  arms?: 'up' | 'fist' | 'point' | 'cap';
  /** Looking at what is in front of them. */
  down?: boolean;
  /** With both eyes as wide as they go. */
  stare?: boolean;
}

/* Far back there is no room for a jaw and a nose both, so a head is one of three, flat at the sides, and one in four of them is turned to somebody or has found the hams. */
const LONG = rowsOf(`
  .hdSSSSnn
  .hdSSSSS.
  ..dSsmmS.
  ..ddSSSs.`);
const SQUARE = rowsOf(`
  .hdSSSSnn
  .ddSsmmSS
  .ddSSSSSS
  ..dsssss.`);
const SIDE = rowsOf(`
  hhhdSSSS.
  hhhdSSkS.
  hhhdSSSnn
  .hhdSSSn.
  ..ddSmm..
  ..ddSSS..`);
const UP = rowsOf(`
  hhhSSkSkn
  hhdSSSSnn
  .hdSSmm..
  .hhdSSS..
  ..dddss..
  ...dss...`);
const BARE = [0, 1, 4, 7];
/** The same for somebody far back, whatever is on his head. */
function far(rows: string[][], n: number, top: number, turned: boolean): void {
  const put = (from: number, all: readonly string[]) => all.forEach((row, j) => (rows[from + j] = [...row]));
  const [does, build] = [hash01(n, 101), hash01(n, 103)];
  // Whatever is tied under a chin, or hangs past one, goes by the head it was made for.
  if (top === 5 || top === 6) return;
  if (turned && does < 0.14 && BARE.includes(top)) put(3, UP);
  else if (turned && does < 0.3) put(3, top === 2 || top === 3 || top === 8 ? [rows[3].join(''), ...SIDE.slice(1)] : SIDE);
  else if (build < 0.33) put(5, LONG);
  else if (build < 0.66) put(5, SQUARE);
}

/** One of them. `n` is who. */
function somebody(n: number, close: boolean, mood: Mood): string[] {
  const rows = (close ? MID : FAR).map(r => [...r]);
  const which = close ? 0 : 1;
  const lay = (over: string) => over.trim() && rowsOf(over).forEach((row, j) => [...row].forEach((c, i) => c !== '.' && rows[j] && i < rows[j].length && (rows[j][i] = c === '_' ? '.' : c)));
  const top = Math.floor(hash01(n, 3) * TOPS.length);
  lay(TOPS[top][which]);
  if (!close) far(rows, n, top, !mood.down && !mood.stare && !mood.mouth);
  if (top !== 4 && top !== 5 && top !== 6) lay(CHINS[Math.floor(hash01(n, 7) * CHINS.length)][which]);
  const find = (c: string) => rows.findIndex(r => r.includes(c));
  if (mood.down) {
    const j = find('k');
    if (j > 0) rows[j] = rows[j].map(c => (c === 'k' ? 'd' : c === 'w' ? 'd' : c));
  }
  if (mood.stare) {
    const j = find('k');
    // The white of it goes up a row and back one, so that the black is what points.
    if (j > 0) [...rows[j]].forEach((c, i) => {
      if (c !== 'k') return;
      for (const [y, x] of [[j - 1, i], [j - 1, i - 1], [j, i - 1]]) if (rows[y][x] && rows[y][x] !== '.' && rows[y][x] !== 'k') rows[y][x] = 'E';
    });
  }
  if (mood.mouth) {
    const j = rows.findIndex((r, i) => i > 5 && r.includes('m'));
    if (j > 0) {
      const at = rows[j].flatMap((c, i) => (c === 'm' ? [i] : []));
      for (const i of at) {
        rows[j][i] = 'M';
        if (mood.mouth === 'wide' && close) rows[j - 1][i] = 'E';
        if (mood.mouth !== 'eats' && rows[j + 1][i] !== '.') rows[j + 1][i] = i === at[1] ? 'T' : 'M';
      }
      if (mood.mouth === 'eats') {
        const cheek = Math.max(1, at[0] - 1);
        rows[j][cheek] = 'S';
        if (n % 3 === 0) rows[j - 1][at.at(-1)!] = 'P';
      }
    }
  }
  if (close) {
    // Four sorts of jaw between them: as it comes, long, square, and hardly any.
    const jaw = Math.floor(hash01(n, 71) * 4);
    if (jaw === 1) rows.splice(8, 0, [...rows[8]].map(c => (c === 'n' ? 's' : c)));
    if (jaw === 1) rows.pop();
    if (jaw === 2) for (const j of [10, 11]) rows[j] = rows[j].map((c, i) => (c === '.' && i > 2 && i < 10 ? (i < 5 ? 'd' : 's') : c));
    if (jaw === 3) rows[11] = rows[11].map((c, i) => (i > 6 && 'sSd'.includes(c) ? 'd' : c));
  }
  return rows.map(r => r.join(''));
}

function paintFor(n: number, haze: number, tint: string): Record<string, string> {
  const pick = <T,>(all: readonly T[], salt: number): T => all[Math.floor(hash01(n, salt) * all.length)];
  const [hair, skin, coat, hat] = [pick(HAIRS, 11), pick(SKINS, 13), pick(COATS, 17), pick(COATS, 19)];
  const all: Record<string, string> = {
    H: hair[0], h: hair[1], D: hair[2], S: skin[0], s: skin[1], d: skin[2], n: mix(skin[0], '#ffffff', 0.2), k: '#2a2036', m: mix(skin[2], '#4a2030', 0.5), M: '#5a1c30', T: '#d9645c', E: '#fff6ea', P: '#e2605a',
    C: coat[0], c: coat[1], e: coat[2], w: '#f3ecdc', 1: hat[0], 2: hat[1], 3: hat[2], 4: '#e9c060'
  };
  return haze ? Object.fromEntries(Object.entries(all).map(([k, c]) => [k, mix(c, tint, haze)])) : all;
}

/** Rows of them from the back wall forwards: how high their hats are, how far apart they stand, and how much of the room is between. */
export const RANKS = [
  { y: 82, step: 5.82, close: false, haze: 0.42 }, { y: 86, step: 6.0, close: false, haze: 0.34 }, { y: 91, step: 6.18, close: false, haze: 0.26 }, { y: 96, step: 6.36, close: false, haze: 0.18 },
  { y: 101, step: 8.54, close: true, haze: 0.1 }, { y: 109, step: 9.45, close: true, haze: 0.04 }
] as const;
/** From the door to where the light on the steak begins, which nobody goes into. */
const [FROM, TO] = [47, 392];
const TALL = 34;

interface Head { n: number; x: number; dy: number }
/** Who stands where in each row. */
const PLACED: readonly (readonly Head[])[] = RANKS.map(({ step }, r) => {
  const all: Head[] = [];
  for (let x = FROM + ((r * 3) % 7), i = 0; x < TO; x += step, i++) {
    const n = r * 97 + i;
    // People come in fives and sixes, and stand closer to who they came with than to anybody else.
    const near = (((i + r * 2) % 5.5) / 5.5 - 0.5) * step * -1.5;
    // There are those one cannot see past, those who cannot see, and the rest.
    const tall = hash01(n, 29);
    const height = tall < 0.2 ? -5 : tall > 0.76 ? 3 : 0;
    all.push({ n, x: Math.round(x + near + (hash01(n, 23) - 0.5) * 1.6), dy: height + Math.round(hash01(n, 59) * 2 - 1) });
  }
  return all;
});

/** And in the dark, where they came in one at a time and nobody let anybody by: shoulder to shoulder, to the wall. */
const PRESSED: readonly (readonly Head[])[] = PLACED.map((row, r) => row.map(({ n }, i) => ({ n, x: Math.round(FROM + ((r * 3) % 7) + i * RANKS[r].step + (hash01(n, 23) - 0.5) * 3), dy: Math.round(hash01(n, 29) * 4 - 1.5) })));

const strips = new Map<string, HTMLCanvasElement>();
const bench = (w: number, h: number): Ctx => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  return c.getContext('2d', { willReadFrequently: true })!;
};
let one: Ctx | null = null;

function facing(way: Way, head: Head, him: number): 1 | -1 {
  if (way === 'left') return -1;
  if (way === 'right') return 1;
  if (way === 'about') return hash01(head.n, 31) > 0.5 ? 1 : -1;
  return head.x * PIXEL < him ? 1 : -1;
}

/** Far back each of them is a face, a coat, some hair and a hat, flat, in one of a few tones, and all of it nearer to the wall the further off they stand. */
const FADES = [0.52, 0.4, 0.26, 0.12] as const;
const THERE = { coats: ['#5c4c7c', '#43587c', '#7c4e62', '#4c6a66'], hair: ['#54384a', '#8c5a44', '#c4bccb', '#b98a50', '#3a3048', '#a4583c'], hats: ['#c89a5c', '#a04858', '#40507c', '#6c947c'], face: ['#f2c0a0', '#e2aa8a', '#b88068'], ink: '#2c2440' } as const;
function plain(n: number, r: number): { paint: Record<string, string>; ink: string } {
  const soft = (color: string) => mix(color, '#a59aa6', FADES[r]);
  const pick = (all: readonly string[], salt: number) => soft(all[Math.floor(hash01(n, salt) * all.length)]);
  const [face, coat, hair, hat] = [pick(THERE.face, 13), pick(THERE.coats, 17), pick(THERE.hair, 11), pick(THERE.hats, 19)];
  const ink = soft(THERE.ink);
  const under = mix(coat, ink, 0.45);
  const [lit, brim] = [mix(hat, '#ffffff', 0.16), mix(hat, ink, 0.4)];
  return { ink, paint: { H: hair, h: hair, D: mix(hair, ink, 0.4), S: face, s: face, d: mix(face, ink, 0.4), n: face, k: ink, m: mix(face, ink, 0.6), M: ink, T: ink, E: mix(face, '#fff6ea', 0.6), P: face, C: coat, c: coat, e: under, w: mix(coat, '#fff6ea', 0.3), 1: lit, 2: hat, 3: brim, 4: lit } };
}
/** Whatever is in no colour of his is the line round him, and that is one more of them. */
function inkOnly(c: Ctx, { paint, ink }: { paint: Record<string, string>; ink: string }): void {
  const image = c.getImageData(0, 0, c.canvas.width, c.canvas.height);
  const whole = (color: string) => paintOf(color).slice(0, 3).join();
  const known = new Set(Object.values(paint).map(whole));
  const to = paintOf(ink);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] >= 128 && !known.has(`${data[i]},${data[i + 1]},${data[i + 2]}`)) data.set([to[0], to[1], to[2], 255], i);
  c.putImageData(image, 0, 0);
}

/** One row of them, doing one thing. */
function strip(r: number, mood: Mood, him: number, dark = false): HTMLCanvasElement {
  const key = [dark, r, mood.way, mood.mouth, mood.arms, mood.down, mood.stare, mood.way === 'him' || mood.way === 'chair' ? him : 0].join();
  const known = strips.get(key);
  if (known) return known;
  const { close, haze } = RANKS[r];
  const all = bench(WIDE, TALL + 30);
  one ??= bench(36, 54);
  const [w, h] = close ? [12, 18] : [9, 13];
  // Who has a child on his shoulders, so that somebody sees something.
  const carries = (n: number) => (r === 4 && n % 9 === 4) || (r === 1 && n % 23 === 9);
  for (const head of (dark ? PRESSED : PLACED)[r]) {
    const c = one;
    c.clearRect(0, 0, 36, 54);
    const far = r < FADES.length ? plain(head.n, r) : null;
    const paint = far?.paint ?? paintFor(head.n, haze, '#9a8fa4');
    if (mood.stare) paint.E = mix('#fffdf4', '#9a8fa4', haze * 0.4);
    const face = facing(mood.way, head, him);
    const rows = somebody(head.n, close, mood).map(row => (face < 0 ? [...row.padEnd(w, '.')].reverse().join('') : row));
    const [left, top] = [10, 14];
    const skin = [paint.S, paint.s];
    const arm = (x: number, y: number, long: number) => {
      c.fillStyle = paint.c;
      c.fillRect(x, y + 4, 2, long);
      c.fillStyle = skin[1];
      c.fillRect(x, y + 1, 2, 3);
      c.fillStyle = skin[0];
      c.fillRect(x - (close ? 1 : 0), y - 1, close ? 3 : 2, 3);
    };
    const lifts = hash01(head.n, 37);
    if (mood.arms === 'up' || (mood.arms === 'cap' && lifts > 0.3)) {
      const y = 10 - Math.round(lifts * 4);
      arm(left, y, 14);
      arm(left + w - 2, y + 2, 12);
      if (mood.arms === 'cap') {
        c.fillStyle = paint[2];
        c.fillRect(left + w - 5, y - 1, 7, 2);
        c.fillStyle = paint[1];
        c.fillRect(left + w - 4, y - 3, 5, 2);
      }
    } else if (mood.arms === 'fist' && lifts > 0.55) arm(face > 0 ? left + w - 2 : left, 11, 12);
    // One in each row with something to ask, and nobody to ask it of.
    else if (!mood.arms && !close && head.n % 31 === 17) arm(face > 0 ? left + w - 2 : left, 8, 14);
    picture(c, rows, paint, left, top);
    // Whatever there is of them under that, until the floor.
    for (const [x, long, colour] of [[left, 1, paint.e], [left + 1, w - 2, paint.c], [left + w - 1, 1, paint.e]] as const) {
      c.fillStyle = colour;
      c.fillRect(x, top + h, long, 12);
    }
    if (close) {
      // For somebody who looks to the right: turned round with the rest of him.
      const box = (color: string, x: number, y: number, bw: number, bh: number) => {
        c.fillStyle = color;
        c.fillRect(face > 0 ? left + x : left + w - x - bw, top + y, bw, bh);
      };
      const does = Math.floor(hash01(head.n, 73) * 5);
      const hem = h + 8 + Math.floor(hash01(head.n, 79) * 5);
      const skirt = hash01(head.n, 97) > 0.55;
      const busy = mood.arms === 'up' || mood.arms === 'cap' || mood.arms === 'point' || mood.arms === 'fist';
      // Nothing of the coat under its hem, and what there is instead: stockings, or trousers.
      c.clearRect(left, top + hem, w, h + 12 - hem);
      box(paint.c, 0, h, w, hem - h);
      // Two shoulders with the light on one of them, and two sleeves with the dark of an armpit inside each.
      box(paint.C, 0, 13, 4, 2);
      box(paint.C, 0, 15, 2, 5);
      box(paint.e, 3, 15, 1, 7);
      box(paint.e, 9, 15, 1, 6);
      box(paint.e, 10, 15, 2, hem - 15);
      box(paint.C, 4, 15, 2, 3);
      if (skirt) for (const x of [2, 6]) box(paint.e, x, h + 4, 1, hem - h - 4);
      else box(paint.e, 7, 15, 1, hem - 15);
      box(paint.e, 0, hem - 1, w, 1);
      const leg = skirt ? skin[1] : mix('#3a3048', '#6a5a50', hash01(head.n, 67));
      box(leg, 2, hem, 3, h + 16 - hem);
      box(mix(leg, '#2a2036', 0.3), 7, hem, 3, h + 16 - hem);
      box('#2a2036', 2, h + 16, 4, 1);
      box('#2a2036', 7, h + 16, 4, 1);
      if (!busy && does === 0) {
        // Folded, one over the other: it has been a long queue.
        box(paint.e, 1, 21, 10, 1);
        box(paint.C, 1, 18, 7, 3);
        box(paint.c, 1, 20, 7, 1);
        box(skin[0], 8, 18, 2, 2);
        box(paint.e, 1, 17, 8, 1);
      } else if (!busy && does === 1) {
        // A ticket with a number on it, held where it can be checked again.
        box(paint.C, 1, 20, 6, 2);
        box(paint.e, 1, 22, 7, 1);
        box(skin[0], 7, 18, 2, 3);
        box('#fffaf0', 6, 15, 5, 3);
        box('#c9453d', 7, 16, 3, 1);
      } else if (!busy && does === 2) {
        // A basket over the arm, with nothing in it so far.
        box(paint.C, 0, 19, 5, 2);
        box(skin[0], 5, 19, 2, 2);
        box('#6a4434', 1, 21, 1, 3);
        box('#6a4434', 6, 21, 1, 3);
        box('#d9a860', 0, 24, 8, 2);
        box('#a87444', 1, 26, 6, 2);
        box('#6a4434', 0, 25, 8, 1);
      } else if (!busy && does === 3) {
        // A bag held shut with both hands.
        box(paint.C, 1, 20, 3, 2);
        box(skin[0], 4, 20, 3, 2);
        box(mix(paint[2], '#2a2036', 0.35), 3, 22, 7, 4);
        box(paint[1], 3, 22, 7, 1);
        box('#e9c060', 6, 22, 1, 1);
      } else {
        // One hand down, and one in a pocket.
        box(paint.C, 0, 20, 2, 2);
        box(skin[1], 0, 22, 2, 2);
        box(paint.e, 8, 22, 3, 1);
      }
    }
    if (carries(head.n) && mood.arms !== 'up' && mood.arms !== 'cap') {
      const small = far ? plain(head.n + 311, r).paint : paintFor(head.n + 311, haze, '#9a8fa4');
      const rider = somebody(head.n + 311, false, { way: mood.way }).slice(0, 11).map(row => (face < 0 ? [...row.padEnd(9, '.')].reverse().join('') : row));
      picture(c, rider, small, left + 1, top - 10);
      for (const x of [left, left + w - 2]) {
        c.fillStyle = small.c;
        c.fillRect(x, top - 1, 2, 9);
        c.fillStyle = '#6a4a44';
        c.fillRect(x, top + 8, 2, 2);
      }
    }
    if (mood.arms === 'point' && lifts > 0.35) {
      const [y, x] = [top + (close ? 12 : 9), face > 0 ? left + w - 3 : left - 5];
      c.fillStyle = paint.C;
      c.fillRect(x, y, 5, 2);
      c.fillStyle = skin[0];
      c.fillRect(face > 0 ? x + 5 : x - 3, y, 3, 2);
      c.fillRect(face > 0 ? x + 8 : x - 5, y, 2, 1);
    }
    c.fillStyle = 'rgba(0,0,0,0)';
    outline(c);
    if (far) inkOnly(c, carries(head.n) ? { ink: far.ink, paint: { ...far.paint, ...Object.fromEntries(Object.entries(plain(head.n + 311, r).paint).map(([k, v]) => [`${k}'`, v])), t: '#6a4a44' } } : far);
    all.drawImage(c.canvas, head.x - left - (w >> 1), 14 + head.dy - top + 2);
  }
  strips.set(key, all.canvas);
  if (strips.size > 90) strips.delete(strips.keys().next().value!);
  return all.canvas;
}

/** Every so often one of them by the door has a look to see what the rest are looking at, and it goes all the way along. How far it has got, or nothing. */
export function rumour(t: number): number | null {
  const k = (t % ROUND) / 2.2;
  return t > 0 && k < 1 ? k : null;
}
const ROUND = 9.5;
/** Which of a row are in the thick of it, from one gap between two heads to another. */
function caught(r: number, k: number): readonly [number, number] {
  const edge = FROM + (TO - FROM + 74) * k;
  const gap = (x: number) => {
    const i = PLACED[r].findIndex(h => h.x > x);
    return i < 0 ? TO + 8 : i ? (PLACED[r][i - 1].x + PLACED[r][i].x) >> 1 : 0;
  };
  return [gap(edge - 74), gap(edge)];
}

/** The lot of them. `t` is for how they shift from foot to foot, `him` is where whoever they look at is, and `low` how far they have sat down. */
export function crowd(ctx: Ctx, mood: Mood, t: number, him = 444, low: number | ((row: number) => number) = 0, from = 0, to: number = RANKS.length): void {
  const idle = mood.way === 'about' && !mood.mouth && !mood.arms && !mood.down;
  const k = idle ? rumour(t) : null;
  for (let r = from; r < to; r++) {
    const loud = mood.mouth === 'wide' || mood.arms === 'cap';
    const dy = t ? Math.round(Math.sin(t * (loud ? 9 : 1.3) + r * 2.1) * (loud ? 1.4 : 0.7)) : 0;
    stamp(ctx, strip(r, mood, him), 0, (RANKS[r].y + (typeof low === 'number' ? low : low(r)) + dy) * PIXEL, 0, 16);
    if (k === null) continue;
    const [a, b] = caught(r, Math.max(0, k - r * 0.012));
    const all = b > a ? strip(r, GAPES, him) : null;
    if (all) ctx.drawImage(all, a, 0, b - a, all.height, a * PIXEL, (RANKS[r].y + (typeof low === 'number' ? low : low(r)) + dy - 16) * PIXEL, (b - a) * PIXEL, all.height * PIXEL);
  }
  // It ends at the last of them, who would like to ask something.
  const since = idle && from === 0 ? (t % ROUND) - 2 : -1;
  if (since < 0 || since > 1.6 || t <= 0) return;
  const up = Math.round(Math.min(1, since / 0.2, (1.6 - since) / 0.2) * 7) * PIXEL;
  slab(ctx, '#2c2440', 760, 188 - up, 10, 20 + up);
  slab(ctx, '#6e5488', 762, 198 - up, 6, 10 + up);
  slab(ctx, '#f0c0a0', 762, 190 - up, 6, 8);
  slab(ctx, '#ffe2c8', 762, 190 - up, 2, 6);
}
const GAPES: Mood = { way: 'right' };

const FLUNG = `
  ...kkkk...
  ..klllmk..
  .klllmmmk.
  .kdddddddk
  ..kkkkkkk.`;
const OVER = `
  .kkkkkkk..
  kdddddddk.
  .kmmmmmk..
  ..kllmk...
  ...kkk....`;
/** Hats in the air. They come down, and go to whoever is under them. */
export function hats(ctx: Ctx, age: number, still: boolean): void {
  for (let i = 0; i < 30; i++) {
    const k = still ? 0.35 + hash01(i, 5) * 0.3 : Math.max(0, (age - hash01(i, 41) * 0.5) * 0.8) % 1.2;
    if (k > 1) continue;
    const x = 280 + i * 17 + hash01(i, 43) * 12 + k * (hash01(i, 47) - 0.5) * 60;
    const y = 200 - Math.sin(k * Math.PI) * (70 + hash01(i, 53) * 60);
    const [light, mid, dark] = COATS[i % COATS.length];
    const turn = still ? i % 2 : Math.floor(k * 9 + i) % 2;
    picture(ctx, turn ? OVER : FLUNG, { k: '#2a1a28', l: light, m: mid, d: dark }, x - 10, y - 6);
  }
}

// ---------------------------------------------------------------- the dark

const DARK = '#191428';
/** The rows of them, and two more where the floor was: by now nobody can see it. */
const PACKED = [...RANKS.map((r, i) => ({ y: r.y as number, of: i, far: r.haze * 1.7, dx: 0 })), { y: 124, of: 4, far: 0.02, dx: 5 }, { y: 142, of: 5, far: 0, dx: -4 }] as const;
/** Everybody again, with no light on them but the fog's. Each has his back to somebody. */
function shape(i: number): HTMLCanvasElement {
  const { of, far } = PACKED[i];
  const key = `dark ${i}`;
  const known = strips.get(key);
  if (known) return known;
  const made = bench(WIDE, TALL + 30);
  const lit = strip(of, { way: 'about' }, 0, true);
  made.drawImage(lit, 0, 0);
  made.globalCompositeOperation = 'source-in';
  made.fillStyle = mix(DARK, '#56608c', far);
  made.fillRect(0, 0, WIDE, TALL + 30);
  made.globalCompositeOperation = 'source-over';
  // An edge to each of them, no more than that.
  const image = made.getImageData(0, 0, WIDE, TALL + 30);
  const was = lit.getContext('2d')!.getImageData(0, 0, WIDE, TALL + 30).data;
  const by = paintOf(mix(DARK, '#a0acdc', 0.26 + far * 0.7));
  const ink = (at: number) => was[at + 3] > 0 && was[at] + was[at + 1] + was[at + 2] < 190;
  for (let y = 1; y < 26; y++) for (let x = 1; x < WIDE - 1; x++) {
    const at = (y * WIDE + x) * 4;
    if (ink(at) && !ink(at - WIDE * 4)) image.data.set([by[0], by[1], by[2], 255], at);
  }
  made.putImageData(image, 0, 0);
  strips.set(key, made.canvas);
  return made.canvas;
}

/** A pair of eyes, open or not, looking anywhere but at anybody. */
export function eyes(ctx: Ctx, x: number, y: number, n: number, t: number, gap = 8): void {
  if (t && Math.sin(t * 0.9 + n * 2.7) > 0.93) return;
  const look = Math.sin(t * 0.5 + n * 1.9) > 0 ? 2 : 0;
  for (const dx of [0, gap]) {
    slab(ctx, '#f6f0da', x + dx, y, 4, 4);
    slab(ctx, '#14101f', x + dx + look, y + 2, 2, 2);
  }
}

/** When each of them gets in, as a part of the whole: those from the door first, more or less, since nobody lets anybody by. */
const lands = (n: number, x: number, r: number): number => ((x - FROM) / (TO - FROM)) * 0.5 + hash01(n + r, 83) * 0.12 + r * 0.012;
/** How long the walk to his place takes him. */
const WALKS = 0.07;
/**
 * All of them in the fog. `k` is how many of them have come in, from the left:
 * one at a time, on their own feet, so that the edge of them is people. Only
 * once nearly all of them are in do they open their eyes.
 */
export function inTheDark(ctx: Ctx, t: number, k = 1, from = 0, to: number = PACKED.length): void {
  for (let r = from; r < to; r++) {
    const { y, of, dx: aside } = PACKED[r];
    const dy = Math.round(Math.sin(t * 1.1 + r * 1.7) * 0.7);
    const { close } = RANKS[of];
    const last = r === PACKED.length - 1;
    if (k >= 1) {
      if (last) slab(ctx, DARK, aside * PIXEL + 90, (y + 24) * PIXEL, WIDTH.butcher, 200);
      stamp(ctx, shape(r), aside * PIXEL, (y + dy) * PIXEL, 0, 16);
    } else {
      const half = close ? 7 : 5;
      const hips = close ? 39 : 33;
      const image = shape(r);
      let solid = true;
      for (const { n, x } of PRESSED[of]) {
        const a = (k - lands(n, x, r)) / WALKS;
        if (a <= 0) {
          solid = false;
          continue;
        }
        const back = a < 1 ? Math.ceil((1 - a) * 5) : 0;
        const hop = back % 2;
        // Whoever has somebody on the far side of him has no floor left to be seen under him either.
        if (last && solid && !back) slab(ctx, DARK, (x + aside - half * 2) * PIXEL, (y + 24) * PIXEL, half * 2 * PIXEL, 200);
        const part = (from: number, w: number, top: number, h: number) => ctx.drawImage(image, x + from, top, w, h, (x + aside + from - back * 3) * PIXEL, (y + dy - 16 - hop + top) * PIXEL, w * PIXEL, h * PIXEL);
        part(-half, half * 2, 0, hips);
        // Two legs, for as long as anybody can see that there are two.
        if (solid && !back) part(-half, half * 2, hips, image.height - hips);
        else for (const from of [1 - half, 1]) part(from, half - 2, hips, image.height - hips - (from > 0 ? hop : 1 - hop));
      }
    }
    if (r < 1) continue;
    for (const { n, x, dy: up } of PRESSED[of]) {
      if (hash01(n + r, 61) < (close ? 0.3 : 0.5) || k < 0.74 + hash01(n + r, 89) * 0.24) continue;
      eyes(ctx, (x + aside) * PIXEL + (hash01(n, 31) > 0.5 ? -2 : -8), (y + dy + up + (close ? 6 : 4)) * PIXEL, n + r, t, close ? 6 : 4);
    }
  }
}

/** For the test: everybody there is a drawing for, with a colour for each of his letters. */
export const CROWD_ROWS = Array.from({ length: 60 }, (_, n) => [somebody(n, n % 2 === 0, { way: 'about', mouth: n % 3 ? 'wide' : 'eats' }), paintFor(n, 0, '#000000')] as const);
/** And how many there are of them. */
export const HEADS_IN = PLACED.reduce((n, r) => n + r.length, 0);
