/** What everybody with a drawing of their own is put together from: pictures made of letters, and joints that bend. */
import type { Paint, Sheet } from './figure';

/** A drawing written out as letters, one to a pixel, a full stop for nothing. Its rows are lines, or words on one. */
export const rowsOf = (s: string): string[] => s.trim().split(/\s+/);

/** A drawing with a colour for each of its letters: the shape a test goes through them in. */
export type Drawing = readonly [rows: readonly string[], paint: Readonly<Record<string, Paint>>];
export const drawings = (paint: Drawing[1], ...all: readonly (string | readonly string[])[]): Drawing[] => all.filter(r => r.length).map(r => [typeof r === 'string' ? rowsOf(r) : r, paint]);

/** Lays a drawing on the sheet with its top left corner at the point given, coloured by its letters. `rise` tips it up along its length. */
export function draw(sheet: Sheet, paint: Readonly<Record<string, Paint>>, rows: readonly string[], left: number, top: number, rise: (column: number) => number = () => 0): void {
  sheet.next();
  rows.forEach((row, j) => [...row].forEach((c, i) => c !== '.' && sheet.dot(left + i, top + j - rise(i), paint[c])));
}

/** Where a knee or an elbow goes between two ends, with `a` above it and `b` below, bent forwards (1) or backwards (-1). */
export function joint(x0: number, y0: number, x1: number, y1: number, a: number, b: number, way: 1 | -1): [number, number] {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const far = Math.max(0.1, Math.hypot(dx, dy));
  const gap = Math.min(a + b - 0.01, far);
  const along = (a * a - b * b + gap * gap) / (2 * gap);
  const off = Math.sqrt(Math.max(0, a * a - along * along)) * way;
  return [x0 + (dx / far) * along + (dy / far) * off, y0 + (dy / far) * along - (dx / far) * off];
}
