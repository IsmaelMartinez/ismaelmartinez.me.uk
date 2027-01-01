/** The name of the game, painted over the picture until he wakes up: cut out of a cask, with the rest of it on a plank. */
import { canWrite, letters, wideOf } from './letters';
import { inkOf, slab, type Ctx } from './pixels';

const W = 320;
const H = 180;
/** What the big letters are cut from, a square of it to three pixels. */
const CUT: Record<string, string> = {
  A: '.####. ##..## ##..## ##..## ###### ##..## ##..## ##..##',
  B: '#####. ##..## ##..## #####. ##..## ##..## ##..## #####.',
  C: '.####. ##..## ##.... ##.... ##.... ##.... ##..## .####.',
  D: '#####. ##..## ##..## ##..## ##..## ##..## ##..## #####.',
  E: '###### ##.... ##.... #####. ##.... ##.... ##.... ######',
  I: '#### .##. .##. .##. .##. .##. .##. ####',
  K: '##..## ##..## ##.##. ####.. ##.##. ##..## ##..## ##..##',
  O: '.####. ##..## ##..## ##..## ##..## ##..## ##..## .####.',
  Q: '.####. ##..## ##..## ##..## ##..## ##.### ##..## .###.#',
  R: '#####. ##..## ##..## ##..## #####. ##.##. ##..## ##..##',
  S: '.####. ##..## ##.... .####. ....## ....## ##..## .####.',
  T: '###### ..##.. ..##.. ..##.. ..##.. ..##.. ..##.. ..##..',
  U: '##..## ##..## ##..## ##..## ##..## ##..## ##..## .####.',
  W: '##...## ##...## ##...## ##.#.## ##.#.## ####### ###.### ##...##'
};
const EACH = 3;
/** And to two where it makes room for a picture. */
const SMALL = 2;

/** Two words large and the rest small, whatever the language. */
export const halves = (title: string): [string, string] => {
  const words = title.toUpperCase().replace(/’/g, "'").split(' ');
  return [words.slice(0, 2).join(' '), words.slice(2).join(' ')];
};
export const canPaint = (title: string): boolean => [...halves(title)[0]].every(ch => ch === ' ' || ch in CUT) && canWrite(halves(title)[1]);

/** Enlarges a letter three times, taking the corners off its steps, or only twice, with them on. */
function cut(ch: string, each: number): boolean[][] {
  const small = CUT[ch].split(' ').map(r => [...r].map(c => c === '#'));
  const at = (x: number, y: number) => small[y]?.[x] ?? false;
  return Array.from({ length: small.length * each }, (_, y) =>
    Array.from({ length: small[0].length * each }, (_, x) => {
      const [i, j] = [Math.floor(x / each), Math.floor(y / each)];
      if (each < EACH) return at(i, j);
      const [u, v] = [(x % EACH) - 1, (y % EACH) - 1];
      const here = at(i, j);
      if (!u || !v) return here;
      const [side, end, across] = [at(i + u, j), at(i, j + v), at(i + u, j + v)];
      if (here) return side || end || across;
      return side && end;
    })
  );
}

/** Wood from the top of a letter to its foot, with a hoop round the middle. */
function shade(y: number, tall: number): string {
  const k = y / tall;
  if (Math.abs(k - 0.71) < 0.05) return '#7d8798';
  return k < 0.3 ? '#ffe08a' : k < 0.62 ? '#f4b84c' : '#d98a34';
}

function big(ctx: Ctx, text: string, foot: number, each = EACH, from?: number): void {
  const word = [...text].map(ch => (ch in CUT ? cut(ch, each) : null));
  const long = word.reduce((n, g) => n + (g ? g[0].length + 3 : 9), -3);
  const tall = 8 * each;
  const top = foot - tall;
  const dots: [number, number][] = [];
  let x = from ?? Math.round((W - long) / 2);
  for (const g of word) {
    if (g) g.forEach((row, j) => row.forEach((on, i) => on && dots.push([x + i, top + j])));
    x += g ? g[0].length + 3 : 9;
  }
  const solid = new Set(dots.map(([a, b]) => a + b * W));
  const ink = `rgb(${inkOf(120, 60, 40).map(Math.round).join()})`;
  for (const [a, b] of dots) slab(ctx, ink, a - each + 1, b - each + 1, each * 2 - 1, each * 2 + 1);
  for (const [a, b] of dots) {
    const above = !solid.has(a + (b - 1) * W);
    const left = !solid.has(a - 1 + b * W);
    const below = !solid.has(a + (b + 1) * W);
    const right = !solid.has(a + 1 + b * W);
    slab(ctx, above || left ? '#fff6d2' : below || right ? '#a4592a' : shade(b - top, tall), a, b, 1, 1);
  }
}

function plank(ctx: Ctx, text: string, y: number): void {
  const wide = Math.round([...text].reduce((n, ch) => n + (/[MW]/.test(ch) ? 12 : /[I!' ]/.test(ch) ? 5 : 8), 0) + 22);
  const x = Math.round((W - wide) / 2);
  slab(ctx, '#2c1a22', x - 2, y - 2, wide + 4, 26);
  slab(ctx, '#7c4a2c', x, y, wide, 20);
  slab(ctx, '#9c6238', x, y, wide, 17);
  slab(ctx, '#c08850', x, y, wide, 1);
  slab(ctx, '#8a5430', x + 9, y + 6, Math.round(wide * 0.3), 1);
  slab(ctx, '#8a5430', x + Math.round(wide * 0.6), y + 12, Math.round(wide * 0.3), 1);
  for (const nail of [x + 3, x + wide - 5]) slab(ctx, '#e6e0d0', nail, y + 8, 2, 2);
  letters(ctx, text, W / 2 + 1, y + 17, '#4a2618', 2);
  letters(ctx, text, W / 2, y + 16, '#fff3d0', 2);
}

/** The most that any of it takes up from the left edge while it stands aside. */
export const ASIDE = 140;
/** The small words in as many lines as they need to stay within so much. */
export function planks(text: string, most: number): string[] {
  const rows: string[] = [];
  for (const word of text.split(' ')) {
    const longer = rows.length ? `${rows.at(-1)} ${word}` : word;
    if (rows.length && wideOf(longer) > most) rows.push(word);
    else rows.splice(-1, 1, longer);
  }
  return rows;
}

/**
 * The same, small, in the corner of the sky that has nobody in it: whoever
 * comes back is told where he had got to, and has to be able to see it.
 */
function aside(ctx: Ctx, title: string): void {
  const [first, rest] = halves(title);
  first.split(' ').forEach((word, i) => big(ctx, word, 21 + i * 21, SMALL, 6));
  const rows = planks(rest, 92);
  const wide = Math.max(...rows.map(wideOf)) + 12;
  const tall = rows.length * 9 + 5;
  slab(ctx, '#2a1620', 3, 48, wide + 2, tall + 3);
  slab(ctx, '#9c6238', 4, 49, wide, tall);
  slab(ctx, '#c08850', 4, 49, wide, 1);
  slab(ctx, '#7c4a2c', 4, 48 + tall, wide, 1);
  rows.forEach((row, i) => letters(ctx, row, 4 + wide / 2, 58 + i * 9, '#fff3d0'));
}

/** Paints it once, on a canvas laid over the picture: across the middle of it, or, with somebody in it to be seen, out of his way. */
export function paintTitle(canvas: HTMLCanvasElement, title: string, back = false): void {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (back) return aside(ctx, title);
  const [first, rest] = halves(title);
  big(ctx, first, 58);
  plank(ctx, rest, 68);
}
