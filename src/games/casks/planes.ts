/**
 * The flat planes that whatever is not built in `body.ts` is put together from:
 * the beasts, and the odd wing, oilskin or rag. Five tones of one material, a
 * shape with straight sides filled with one of them, and a fold.
 */
import { DUSK, towards, type Paint, type Ramp, type Sheet } from './figure';

/** One material: lit, its own colour, half turned away, dark, and where no light gets. */
export type Tones = readonly [Paint, Paint, Paint, Paint, Paint];

const known = new WeakMap<Ramp, Tones>();
export function tonesOf(c: Ramp): Tones {
  let tones = known.get(c);
  if (!tones) known.set(c, (tones = [c[0], c[1], towards(c[1], c[2], 0.55), c[2], towards(c[2], DUSK, 0.42)]));
  return tones;
}
/** A plane: a shape with straight sides, all of one tone. It belongs to the piece that was begun last. */
export function facet(sheet: Pick<Sheet, 'dot'>, tone: Paint, ...pts: number[]): void {
  let [top, bottom] = [Infinity, -Infinity];
  for (let i = 1; i < pts.length; i += 2) [top, bottom] = [Math.min(top, pts[i]), Math.max(bottom, pts[i])];
  for (let y = Math.floor(top); y < bottom; y++) {
    const cross: number[] = [];
    for (let i = 0; i < pts.length; i += 2) {
      const j = (i + 2) % pts.length;
      const [y0, y1] = [pts[i + 1], pts[j + 1]];
      if (y0 <= y + 0.5 !== y1 <= y + 0.5) cross.push(pts[i] + ((y + 0.5 - y0) / (y1 - y0)) * (pts[j] - pts[i]));
    }
    cross.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cross.length; i += 2) for (let x = Math.ceil(cross[i] - 0.5); x < cross[i + 1] - 0.5; x++) sheet.dot(x, y, tone);
  }
}
/** A fold: a line of whole pixels. */
export function crease(sheet: Pick<Sheet, 'dot'>, tone: Paint, x0: number, y0: number, x1: number, y1: number): void {
  const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let k = 0; k <= n; k++) sheet.dot(Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n), tone);
}
