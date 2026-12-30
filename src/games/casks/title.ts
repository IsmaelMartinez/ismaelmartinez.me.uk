/** The name of the game, painted over the picture until he wakes up: cut out of a cask, with the rest of it on a plank. */
import { canWrite, letters } from './letters';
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

/** Two words large and the rest small, whatever the language. */
export const halves = (title: string): [string, string] => {
  const words = title.toUpperCase().replace(/’/g, "'").split(' ');
  return [words.slice(0, 2).join(' '), words.slice(2).join(' ')];
};
export const canPaint = (title: string): boolean => [...halves(title)[0]].every(ch => ch === ' ' || ch in CUT) && canWrite(halves(title)[1]);

/** Enlarges a letter three times, taking the corners off its steps. */
function cut(ch: string): boolean[][] {
  const small = CUT[ch].split(' ').map(r => [...r].map(c => c === '#'));
  const at = (x: number, y: number) => small[y]?.[x] ?? false;
  return Array.from({ length: small.length * EACH }, (_, y) =>
    Array.from({ length: small[0].length * EACH }, (_, x) => {
      const [i, j] = [Math.floor(x / EACH), Math.floor(y / EACH)];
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

function big(ctx: Ctx, text: string, foot: number): void {
  const word = [...text].map(ch => (ch in CUT ? cut(ch) : null));
  const long = word.reduce((n, g) => n + (g ? g[0].length + 3 : 9), -3);
  const tall = 8 * EACH;
  const top = foot - tall;
  const dots: [number, number][] = [];
  let x = Math.round((W - long) / 2);
  for (const g of word) {
    if (g) g.forEach((row, j) => row.forEach((on, i) => on && dots.push([x + i, top + j])));
    x += g ? g[0].length + 3 : 9;
  }
  const solid = new Set(dots.map(([a, b]) => a + b * W));
  const ink = `rgb(${inkOf(120, 60, 40).map(Math.round).join()})`;
  for (const [a, b] of dots) slab(ctx, ink, a - 2, b - 2, 5, 7);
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

/** Paints it once, on a canvas laid over the picture. */
export function paintTitle(canvas: HTMLCanvasElement, title: string): void {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const [first, rest] = halves(title);
  big(ctx, first, 58);
  plank(ctx, rest, 68);
}
