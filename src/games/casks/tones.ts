/**
 * Pictures worked out a pixel at a time, for what has a shape in the light:
 * clouds, hills, water, sand. Whatever is asked for here answers with one of a
 * few flat tones, and what comes out has edges as hard as everything else.
 */
import { hash01 } from '../engine';
import { paintOf, runs, type Ctx } from './pixels';
import { rowsOf } from './puppet';

/** Goes over a box of pixels and lays down what `shade` says of each, a run at a time. */
export function fill(ctx: Ctx, x: number, y: number, w: number, h: number, shade: (x: number, y: number) => string | null): void {
  runs(ctx, (run, low, high) => {
    const first = x < low ? x + Math.floor(low - x) : x;
    const end = Math.min(x + w, high + 1);
    for (let j = y; j < y + h; j++) {
      let from = first;
      let last: string | null = null;
      for (let i = first; i < end + 1; i++) {
        const c = i < end ? shade(i, j) : null;
        if (c === last) continue;
        if (last) run(last, from, j, i);
        from = i;
        last = c;
      }
    }
  });
}

/**
 * Lays down a picture made of letters, one to a pixel of the paper whatever the
 * scale, by its top left corner. What has no colour is left out, and `lean`
 * moves a row along by so many pixels.
 */
export function picture(ctx: Ctx, drawing: string | readonly string[], paint: Readonly<Record<string, string>>, x: number, y: number, lean: (row: number) => number = () => 0): void {
  const m = ctx.getTransform();
  const [left, top] = [Math.round(m.a * x + m.e), Math.round(m.d * y + m.f)];
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  (typeof drawing === 'string' ? rowsOf(drawing) : drawing).forEach((row, j) => {
    for (let i = 0; i < row.length; ) {
      let n = i + 1;
      while (row[n] === row[i]) n++;
      const color = paint[row[i]];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(left + lean(j) + i, top + j, n - i, 1);
      }
      i = n;
    }
  });
  ctx.restore();
}

export const mix = (a: string, b: string, k: number): string => {
  const [p, q] = [paintOf(a), paintOf(b)];
  return `rgb(${[0, 1, 2].map(i => Math.round(p[i] + (q[i] - p[i]) * k)).join()})`;
};

/** So many flat shades between the colours given, and which of them stands for a number from 0 to 1. */
export function shades(n: number, ...stops: string[]): (k: number) => string {
  const all = Array.from({ length: n }, (_, i) => {
    const k = (i / (n - 1)) * (stops.length - 1);
    const s = Math.min(stops.length - 2, Math.floor(k));
    return mix(stops[s], stops[s + 1], k - s);
  });
  return k => all[Math.min(n - 1, Math.max(0, Math.floor(k * n)))];
}

/** From -1 to 1, the same for a long stretch of a row: what lets one shade run out into the next in streaks. */
export const streak = (x: number, y: number, salt: number, long = 26): number => hash01(Math.floor(x / (long * (0.6 + hash01(y, salt) * 0.8)) + hash01(y, salt + 1) * 9), salt + y * 0.37) * 2 - 1;

/** A line that goes up and down between points `step` apart, for the tops of things. */
export function rough(x: number, step: number, salt: number): number {
  const i = Math.floor(x / step);
  const k = x / step - i;
  return hash01(i, salt) * (1 - k) + hash01(i + 1, salt) * k;
}

/* A wisp of steam, two pixels thick, that bends one way and then the other, in the four pictures it takes to do it. */
const WISPS = [
  '...a.. ..aa.. .aa... .aa... ..bb.. ...bb. ...bb. ..bb.. .bb...',
  '..a... ..aa.. ...aa. ...bb. ..bb.. .bb... .bb... ..bb.. ...bb.',
  '.a.... ..aa.. ...aa. ...aa. ...bb. ..bb.. .bb... .bb... ..bb..',
  '...a.. ...aa. ..aa.. .aa... .bb... ..bb.. ...bb. ...bb. ..bb..'
].map(rows => rows.split(' '));
const VAPOUR = { a: 'rgba(255,238,220,0.4)', b: 'rgba(255,238,220,0.72)' };
/** Steam over a pot: a few wisps, each on its way up, and shorter from the bottom the higher it gets. */
export function steam(ctx: Ctx, x: number, y: number, t: number, many = 3): void {
  for (let i = 0; i < many; i++) {
    const k = (t * 0.24 + i * 0.37) % 1;
    const rows = WISPS[Math.floor(t * 3 + i * 1.7) % 4];
    const left = k < 0.55 ? 9 : 9 - Math.ceil(((k - 0.55) / 0.45) * 8);
    picture(ctx, rows.slice(0, left), VAPOUR, x + (i - (many - 1) / 2) * 18 - 6, y - 18 - Math.round(k * 20) * 2);
  }
}
