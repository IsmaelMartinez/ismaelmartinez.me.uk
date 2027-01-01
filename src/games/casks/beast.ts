/**
 * What an animal is put together from: masses with straight sides and a few
 * planes on each, legs with a knee and a hock in them, hooves, and hair that
 * hangs in pieces with corners. They all look to the left, into the light.
 */
import { under as shadow, type Ctx } from './brush';
import { rgb, type Paint, type Picture, type Sheet } from './figure';
import { crease, facet, type Tones } from './planes';
import { stamp } from './pixels';
import { joint } from './puppet';

export { shadow };
export const tones = (...c: [string, string, string, string, string]): Tones => c.map(rgb) as unknown as Tones;

const kept = new Map<string, Picture>();
/** Puts a picture where it stands, made the first time it is wanted. */
export function show(ctx: Ctx, x: number, y: number, key: string, make: () => Picture, turn = 0): void {
  let picture = kept.get(key);
  if (!picture) {
    if (kept.size > 500) kept.clear();
    kept.set(key, (picture = make()));
  }
  stamp(ctx, picture.canvas, x, y, picture.ox, picture.oy, turn);
}
/** Which of `n` steps something that comes round every `long` seconds has got to. */
export const round = (clock: number, long: number, n: number): number => Math.floor((((clock / long) % 1) + 1) * n) % n;
/** From -`most` to `most` and back, in whole pixels. */
export const sway = (clock: number, pace: number, most: number): number => Math.round(Math.sin(clock * pace) * most);
export const now = (clock: number, pace: number, past: number): boolean => Math.sin(clock * pace) > past;

/** What is painted on a piece without going over its edge. */
export const on = (sheet: Sheet): Pick<Sheet, 'dot'> => ({ dot: (x, y, c) => sheet.tint(x, y, c) });
export type Plane = readonly [tone: Paint, ...pts: number[]];
/** A mass: its outline in one tone, and planes laid on it that stop where it does. */
export function mass(sheet: Sheet, tone: Paint, outline: readonly number[], ...planes: readonly Plane[]): void {
  sheet.modelled = true;
  sheet.next();
  facet(sheet, tone, ...outline);
  for (const [c, ...pts] of planes) facet(on(sheet), c, ...pts);
}
/** Lines on the piece begun last: a rib, a fold, the edge of a muscle. */
export function lines(sheet: Sheet, tone: Paint, ...all: readonly (readonly number[])[]): void {
  for (const pts of all) for (let i = 0; i + 3 < pts.length; i += 2) crease(on(sheet), tone, pts[i], pts[i + 1], pts[i + 2], pts[i + 3]);
}

export type Bone = readonly [x: number, y: number, wide: number];
/** A leg from the top down, so wide at each joint, with the light along the front of it and the dark behind. */
export function bones(sheet: Sheet, c: Tones, joints: readonly Bone[], begun = false): void {
  sheet.modelled = true;
  if (!begun) sheet.next();
  for (let i = 0; i + 1 < joints.length; i++) {
    const [[x0, y0, w0], [x1, y1, w1]] = [joints[i], joints[i + 1]];
    const [top, foot] = [Math.round(y0), Math.round(y1)];
    for (let y = top; y < foot || (y === foot && i + 2 === joints.length); y++) {
      const k = foot === top ? 0 : (y - top) / (foot - top);
      const w = Math.max(2, Math.round(w0 + (w1 - w0) * k));
      const left = Math.round(x0 + (x1 - x0) * k - w / 2);
      const [lit, dim] = [w > 7 ? 3 : w > 4 ? 2 : 1, w > 6 ? 3 : w > 4 ? 2 : 1];
      for (let j = 0; j < w; j++) sheet.dot(left + j, y, j < lit ? c[0] : j >= w - dim ? c[3] : w > 6 && j === w - dim - 1 ? c[2] : c[1]);
    }
  }
}

export const HORN_OF_FOOT = tones('#8a7468', '#5f4a4c', '#4a383e', '#34262f', '#241a26');
/** A hoof, `x` its middle and `y` the row it stands on; `tip` is only resting it. */
export function hoof(sheet: Sheet, x: number, y: number, wide = 5, tip = false, c: Tones = HORN_OF_FOOT, high = 3): void {
  sheet.modelled = true;
  sheet.next();
  const left = Math.round(x - wide / 2);
  for (let j = 0; j < high; j++) {
    const [out, back] = tip ? [j < 1 ? 1 : 0, j] : [j < high - 1 ? 1 : 0, 0];
    for (let i = out; i < wide - back; i++) sheet.dot(left + i, Math.round(y) - high + 1 + j, i < out + 2 ? c[j ? 1 : 0] : i < wide - 2 ? c[2] : c[3]);
  }
}
/** Hair that hangs to a corner, or bristles that stand to one: a wedge from its root to its point. */
export function tuft(sheet: Sheet, c: Tones, x: number, y: number, wide: number, dx: number, dy: number, begun = false): void {
  if (!begun) sheet.next();
  facet(sheet, c[1], x, y, x + wide, y, x + dx + 1, y + dy, x + dx, y + dy);
  if (wide > 2) facet(on(sheet), c[3], x + wide * 0.6, y, x + wide, y, x + dx + 1, y + dy);
  if (wide > 3) facet(on(sheet), c[0], x, y, x + 1.4, y, x + dx * 0.6 + 0.6, y + dy * 0.6, x + dx * 0.6, y + dy * 0.6);
}

type At = readonly [number, number];
/** A foreleg that has been asked to be an arm: a shoulder, an elbow that goes the way it is bent, and a hoof. */
export function foreleg(sheet: Sheet, c: Tones, [x, y]: At, [hx, hy]: At, bend: 1 | -1 = -1, w = 7, feet: () => void = () => hoof(sheet, hx - 1, hy + 2, 5)): void {
  const [ex, ey] = joint(x, y, hx, hy, w + 3, 9, bend);
  const quad = (a: At, b: At, wa: number, wb: number) => {
    const far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let [nx, ny] = [-(b[1] - a[1]) / far, (b[0] - a[0]) / far];
    // Whichever side is higher has the light on it.
    if (ny > 0 || (ny === 0 && nx > 0)) [nx, ny] = [-nx, -ny];
    const p = (q: At, k: number, wide: number) => [q[0] + nx * k * wide, q[1] + ny * k * wide];
    const band = (k0: number, k1: number) => [...p(a, k0, wa), ...p(b, k0, wb), ...p(b, k1, wb), ...p(a, k1, wa)];
    const back = (k: number) => p([a[0] - ((b[0] - a[0]) / far) * 2, a[1] - ((b[1] - a[1]) / far) * 2], k, wa);
    return { all: [...band(0.5, -0.5), ...back(-0.2), ...back(0.2)], lit: band(0.6, 0.16), dim: band(-0.2, -0.6) };
  };
  const [upper, lower] = [quad([x, y], [ex, ey], w, w - 2), quad([ex, ey], [hx, hy], w - 2, w * 0.5)];
  mass(sheet, c[1], lower.all, [c[0], ...lower.lit], [c[3], ...lower.dim]);
  mass(sheet, c[1], upper.all, [c[0], ...upper.lit], [c[3], ...upper.dim]);
  sheet.join();
  feet();
}
