/**
 * What everybody is made of below the neck: tapered pieces with straight edges,
 * three tones to a material and the line in its own dark colour, a fold in the
 * crook of a joint, and hands and shoes drawn by the name of what they do.
 * Each piece is painted over what is there, so what is painted last is nearest.
 *
 * Points are on the sheet, x forward and y down, and row 0 is what a shoe stands
 * on. The light is from the left and above, for somebody who faces right.
 */
import type { Paint, Sheet } from './figure';
import { paintOf } from './pixels';
import { rowsOf } from './puppet';

export type Spot = readonly [x: number, y: number];
// The colour helpers live here because the materials below are made while the modules are still loading; `figure.ts` passes them on.
export const rgb = (c: string): Paint => paintOf(c).slice(0, 3) as unknown as Paint;
export const towards = (a: Paint, b: Paint, k: number): Paint => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const SUN: Paint = [255, 240, 205];
export const DUSK: Paint = [52, 26, 70];
export const INK: Paint = [38, 26, 46];
/** One material: its line, its dark, its own colour and where it is lit. */
export type Mat = readonly [line: Paint, shade: Paint, plain: Paint, lit: Paint];
const LINE = 0, SHADE = 1, PLAIN = 2, LIT = 3;
type Tone = 0 | 1 | 2 | 3;

export const mat = (hex: string): Mat => hex.split(' ').map(rgb) as unknown as Mat;
/** A material from the two colours somebody wears. */
export function matOf(light: string, dark = light): Mat {
  const plain = rgb(light);
  const shade = dark === light ? towards(plain, DUSK, 0.32) : towards(rgb(dark), DUSK, 0.14);
  return [towards(shade, INK, 0.62), shade, plain, towards(plain, SUN, 0.3)];
}

export const DENIM = mat('#262740 #39446a #516690 #7c93b4');
export const MUSTARD = mat('#4a2c1e #925f28 #bd8a36 #e0b252');
export const WHITE = mat('#6e5a58 #b4a294 #ddd3c2 #f5eedd');
export const SKIN = mat('#6b382c #b07050 #dc9e76 #f4c69c');
export const LEATHER = mat('#2a1714 #4b2b20 #6e4329 #94603a');
export const RUBBER = mat('#163d24 #2f7040 #4fa65e #8ad68c');

/* ---- shapes ---- */

/** Some pixels, which may be cut about before they are painted. */
export type Shape = Set<number>;
const key = (x: number, y: number): number => (y + 200) * 512 + x + 256;
const at = (k: number): [number, number] => [(k % 512) - 256, Math.floor(k / 512) - 200];
export const has = (m: Shape, x: number, y: number): boolean => m.has(key(x, y));

/** A shape with straight sides. */
export function poly(...pts: Spot[]): Shape {
  const out: Shape = new Set();
  const ys = pts.map(p => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y < Math.max(...ys); y++) {
    const cross: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      if (y0 <= y + 0.5 !== y1 <= y + 0.5) cross.push(x0 + ((y + 0.5 - y0) / (y1 - y0)) * (x1 - x0));
    }
    cross.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cross.length; i += 2) for (let x = Math.ceil(cross[i] - 0.5); x + 0.5 < cross[i + 1]; x++) out.add(key(x, y));
  }
  return out;
}

const unit = ([x, y]: Spot): Spot => {
  const far = Math.hypot(x, y) || 1;
  return [x / far, y / far];
};
const from = (a: Spot, b: Spot): Spot => [b[0] - a[0], b[1] - a[1]];
export const go = ([x, y]: Spot, [dx, dy]: Spot, k: number): Spot => [x + dx * k, y + dy * k];
export const between = (a: Spot, b: Spot, k: number): Spot => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

/** One tapered shape through the joints, whose edges are straight from joint to joint. */
export function tube(pts: readonly Spot[], widths: readonly number[]): Shape {
  const P = pts.map(p => [p[0], p[1]] as [number, number]);
  // A bone that is nearly upright is made exactly so: a long edge then has no single step in it.
  for (let i = 0; i + 1 < P.length; i++) {
    const [dx, dy] = from(P[i], P[i + 1]);
    if (Math.abs(dx) < 0.13 * Math.abs(dy)) P[i][0] = P[i + 1][0] = (P[i][0] + P[i + 1][0]) / 2;
  }
  const left: Spot[] = [];
  const right: Spot[] = [];
  P.forEach((p, i) => {
    const ways = [...(i ? [unit(from(P[i - 1], p))] : []), ...(i + 1 < P.length ? [unit(from(p, P[i + 1]))] : [])];
    const d = unit(ways.reduce<Spot>((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]));
    const n: Spot = [-d[1], d[0]];
    const miter = 1 / Math.max(0.75, d[0] * ways[0][0] + d[1] * ways[0][1]);
    left.push(go(p, n, (widths[i] / 2) * miter));
    right.push(go(p, n, (-widths[i] / 2) * miter));
  });
  const out = poly(...left, ...right.reverse());
  // Round at the joints, so that a bent one has no notch in it.
  for (let i = 1; i + 1 < P.length; i++) {
    const [px, py] = P[i];
    const r = widths[i] / 2 - 0.2;
    for (let y = Math.floor(py - r); y <= py + r; y++) for (let x = Math.floor(px - r); x <= px + r; x++) if (Math.hypot(x + 0.5 - px, y + 0.5 - py) <= r) out.add(key(x, y));
  }
  return out;
}

/** No spurs and no notches. */
function clean(m: Shape): Shape {
  let now = m;
  for (let pass = 0; pass < 2; pass++) {
    const beside = new Map<number, number>();
    for (const k of now) for (const d of [1, -1, 512, -512]) beside.set(k + d, (beside.get(k + d) ?? 0) + 1);
    const next: Shape = new Set();
    for (const k of now) if ((beside.get(k) ?? 0) >= 2) next.add(k);
    for (const [k, n] of beside) if (n >= 3) next.add(k);
    now = next;
  }
  return now;
}
export const both = (a: Shape, b: Shape): Shape => new Set([...a].filter(k => b.has(k)));

interface Brush {
  /** One tone all over. */
  flat?: Tone;
  /** For a limb lying down: lit along the top, dark underneath. */
  lying?: boolean;
  /** On the far side of somebody. */
  far?: boolean;
  /** Lies over something of its own colour, so it wants a line where it does. */
  onto?: boolean;
  /** No edges of its own: a patch on something that has them. */
  patch?: boolean;
  /** How much of its width is dark. */
  dim?: number;
}

/** Paints a shape in the three tones of a material, lit down the left and dark down the right. */
export function paint(sheet: Sheet, shape: Shape, m: Mat, { flat, lying, far, onto, patch, dim = 0.3 }: Brush = {}): Shape {
  const s = flat !== undefined || patch ? shape : clean(shape);
  const tones = new Map<number, number>();
  const rows = new Map<number, number[]>();
  for (const k of s) {
    const [x, y] = at(k);
    const line = lying ? x : y;
    rows.set(line, [...(rows.get(line) ?? []), lying ? y : x]);
    tones.set(k, flat ?? PLAIN);
  }
  if (flat === undefined) {
    for (const [line, some] of rows) {
      some.sort((a, b) => a - b);
      const set = (v: number, t: Tone) => {
        const k = lying ? key(line, v) : key(v, line);
        if (s.has(k)) tones.set(k, t);
      };
      // Each run by itself.
      for (let i = 0, j = 0; i < some.length; i = j) {
        for (j = i + 1; j < some.length && some[j] === some[j - 1] + 1; j++);
        const n = j - i;
        if (n < 3) continue;
        if (lying) {
          set(some[i + 1], LIT);
          set(some[j - 1], SHADE);
          set(some[j - 2], SHADE);
          continue;
        }
        for (let v = j - Math.max(1, Math.round(n * dim)); v < j; v++) set(some[v], SHADE);
        if (n >= 4) set(some[i + 1], LIT);
      }
    }
  }
  if (far) for (const [k, t] of tones) tones.set(k, Math.max(SHADE, t - 1));
  if (!patch) {
    for (const k of s) {
      const [x, y] = at(k);
      if (!s.has(k - 1)) tones.set(k, onto && sheet.at(x - 1, y) ? LINE : SHADE);
      if (!s.has(k + 1) || !s.has(k + 512)) tones.set(k, LINE);
    }
  }
  sheet.piece();
  for (const [k, t] of tones) sheet.dot(...at(k), m[t as Tone]);
  return s;
}
/** Dots of one tone, on a shape or anywhere. */
export function dots(sheet: Sheet, m: Mat, tone: Tone, pts: readonly Spot[], on?: Shape): void {
  for (const [x, y] of pts) if (!on || has(on, x, y)) sheet.dot(x, y, m[tone]);
}
/** A line of whole pixels. */
export function line(sheet: Sheet, m: Mat, tone: Tone, a: Spot, b: Spot, on?: Shape): void {
  const n = Math.floor(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))) + 1;
  dots(sheet, m, tone, Array.from({ length: n + 1 }, (_, i) => between(a, b, i / n).map(Math.floor) as unknown as Spot), on);
}
/** The rows of a shape from `y` down to `y + h`, painted flat: a belt, a hem. */
export function band(sheet: Sheet, on: Shape, y: number, m: Mat, tone: Tone, h = 1): void {
  paint(sheet, new Set([...on].filter(k => at(k)[1] >= y && at(k)[1] < y + h)), m, { flat: tone, patch: true });
}
/** A drawing in the tones of a material: k line, d dark, s plain, l lit. */
export function stamp(sheet: Sheet, rows: readonly string[], x: number, y: number, m: Mat, flip = false): void {
  sheet.piece();
  rows.forEach((row, j) => [...(flip ? [...row].reverse().join('') : row)].forEach((c, i) => {
    if (c !== '.') sheet.dot(x + i, y + j, m['kdsl'.indexOf(c) as Tone]);
  }));
}

/* ---- hands and shoes ---- */

/* Facing right; the two numbers are the pixel that sits at the wrist. */
const HANDS = {
  /** Hanging. */
  hang: [2, 0, rowsOf('llsk. llssk klssk lksdk .kdk.')],
  fist: [1, 1, rowsOf('.kk. llsk lkdk sddk .kk.')],
  /** Out, to be put something on. */
  palm: [0, 3, rowsOf('......k. .kk..klk klskklk. llllllk. ssssssk. .kdddk..')],
  /** One finger up, and one finger out. */
  finger: [2, 8, rowsOf('.kk... klsk.. klsk.. klsk.. klskk. llkdsk lsskdk sddddk .kkkk.')],
  point: [1, 2, rowsOf('.kkk.... klllkkk. llskllsk lsskkkk. sddk.... .kk.....')],
  /** With its fingers out. */
  open: [2, 5, rowsOf('.k.k... klklk.. klklkk. kllllsk .klssk. ..kkk..')],
  /** Small, on an arm that swings. */
  swing: [1, 0, rowsOf('lsk. llsk lsdk .kk.')],
  /** Round a rod or a handle. */
  hold: [1, 2, rowsOf('.kkk. lllsk kkkdk llsdk .kkk.')],
  flat: [1, 1, rowsOf('.kkkk. llllsk sdsdsk .k.k..')],
  /** On edge, beside a mouth. */
  edge: [1, 5, rowsOf('.kk. klsk klsk klsk klsk klsk .kk.')]
} as const;
export type HandName = keyof typeof HANDS;

export function hand(sheet: Sheet, name: HandName, [x, y]: Spot, skin: Mat, flip = false): void {
  const [ax, ay, rows] = HANDS[name];
  stamp(sheet, rows, Math.round(x) - (flip ? rows[0].length - 1 - ax : ax), Math.round(y) - ay, skin, flip);
}

/* Facing right; the bottom row is the sole, and the number is the column under the ankle. */
const SHOES = {
  flat: [2, rowsOf('.llsk... llsssskk dddddddk kkkkkkkk')],
  /** Landing on its heel, and leaving by its toe. */
  toeup: [2, rowsOf('.....kk. .llkksdk lsssssk. kdddkk.. .kk.....')],
  toedown: [2, rowsOf('.ksk.. .lssk. ..lssk ..ddsk ...kkk')],
  small: [2, rowsOf('.lsk.. lssssk kkkkkk')],
  pump: [2, rowsOf('.lk... llskk. kk.kkk')]
} as const;
export type ShoeName = keyof typeof SHOES;

/** A shoe with its sole on row `y`, under an ankle at `x`. */
export function shoe(sheet: Sheet, name: ShoeName, x: number, y: number, leather: Mat, far = false): void {
  const [ax, rows] = SHOES[name];
  const c: Mat = far ? [leather[0], leather[0], leather[1], leather[2]] : leather;
  stamp(sheet, rows, Math.round(x) - ax, Math.round(y) - rows.length + 1, c);
}

/* ---- limbs ---- */

/** One deliberate plane in the crook of a joint: a short wedge from the inner edge. */
function fold(sheet: Sheet, m: Shape, j: Spot, a: Spot, b: Spot, c: Mat): void {
  const [u, v] = [unit(from(j, a)), unit(from(j, b))];
  let d: Spot = [u[0] + v[0], u[1] + v[1]];
  const k = Math.hypot(...d);
  // Straight: the crease goes in from the dark side.
  d = k < 0.25 ? [1, 0] : unit(d);
  const inner = (s: Shape): Shape => new Set([...s].filter(p => m.has(p + 1) && m.has(p - 1)));
  const wedge = inner(both(poly(go(j, d, -0.5), go(go(j, d, 3.5), [0, 1], -1.6), go(go(j, d, 3.5), [0, 1], 1.2)), m));
  if (wedge.size < 3) return;
  paint(sheet, wedge, c, { flat: SHADE, patch: true });
  if (k < 0.75) return;
  const under = inner(new Set([...wedge].map(p => p + 512).filter(p => !wedge.has(p) && m.has(p))));
  if (under.size >= 2) paint(sheet, under, c, { flat: LIT, patch: true });
}

export interface Arm {
  shoulder: Spot;
  elbow: Spot;
  /** Where the hand begins. */
  wrist: Spot;
  sleeve: Mat;
  skin: Mat;
  /** At the shoulder, the elbow and the wrist. */
  widths?: readonly [number, number, number];
  cuff?: Mat;
  /** How far along the forearm the sleeve goes: less than all of it, and the rest is bare. */
  to?: number;
  grip?: HandName;
  flip?: boolean;
  far?: boolean;
}

export function arm(sheet: Sheet, { shoulder, elbow, wrist, sleeve, skin, widths = [5.6, 4.8, 4.2], cuff, to = 1, grip, flip, far }: Arm): void {
  const end = between(elbow, wrist, to);
  // Narrow where it begins, so that the shoulder slopes.
  const m = clean(tube([go(shoulder, [0, -1], 0.6), between(shoulder, elbow, 0.35), elbow, end], [widths[0] - 2.4, widths[0], widths[1], widths[2]]));
  if (to < 0.95) {
    const bare = tube([elbow, wrist], [widths[2] + 0.4, widths[2] - 0.6]);
    paint(sheet, new Set([...bare].filter(k => !m.has(k))), skin, { far });
  }
  const level = Math.abs(wrist[0] - elbow[0]) > Math.abs(wrist[1] - elbow[1]) * 1.2;
  // A forearm that lies across something has its line above it as well.
  const above = level && !far ? [...tube([elbow, end], [widths[1], widths[2]])].map(k => k - 512).filter(k => !m.has(k) && sheet.at(...at(k))) : [];
  paint(sheet, m, sleeve, { far, onto: !far, dim: 0.2 });
  if (above.length) paint(sheet, new Set(above), sleeve, { flat: LINE, patch: true });
  // What lies level is lit along the top.
  if (level) paint(sheet, both(tube([between(elbow, end, 0.2), end], [widths[1] + 1.5, widths[2] + 1.5]), m), sleeve, { lying: true, far });
  fold(sheet, m, elbow, shoulder, wrist, sleeve);
  const d = unit(from(elbow, end));
  const n: Spot = [-d[1], d[0]];
  const w = widths[2] / 2 + 1;
  const ring = (u: number, v: number) => both(poly(go(go(end, d, -u), n, w), go(go(end, d, -u), n, -w), go(go(end, d, -v), n, -w), go(go(end, d, -v), n, w)), m);
  if (cuff) {
    paint(sheet, ring(2.4, 0), cuff, { flat: far ? PLAIN : LIT, patch: true });
    paint(sheet, ring(3.2, 2.4), sleeve, { flat: LINE, patch: true });
  } else if (to < 0.95) paint(sheet, ring(2, 0), sleeve, { flat: LIT, patch: true });
  if (grip) hand(sheet, grip, go(wrist, d, grip === 'hang' ? 1.2 : 0), skin, flip);
}

export interface Leg {
  hip: Spot;
  knee: Spot;
  ankle: Spot;
  cloth: Mat;
  /** At the hip, the knee and the ankle. */
  widths?: readonly [number, number, number];
  far?: boolean;
}

/** A leg in its trousers. */
export function leg(sheet: Sheet, { hip, knee, ankle, cloth, widths = [7, 5.4, 4.4], far }: Leg): void {
  const top: Spot = [hip[0], hip[1] - 1];
  const m = clean(tube([top, knee, ankle], widths));
  paint(sheet, m, cloth, { far, onto: !far, dim: 0.34 });
  // A thigh that lies level is lit along the top.
  if (Math.abs(knee[0] - hip[0]) > Math.abs(knee[1] - hip[1])) paint(sheet, both(tube([top, between(top, knee, 0.85)], [widths[0] + 1.6, widths[1] + 1.6]), m), cloth, { lying: true, far });
  fold(sheet, m, knee, top, ankle, cloth);
}

/** A leg with nothing on it, and a sock to the calf. */
export function shank(sheet: Sheet, { hip, knee, ankle, cloth, far, sock }: Leg & { sock?: Mat }): void {
  paint(sheet, tube([[hip[0], hip[1] - 1], knee, between(knee, ankle, 0.4), ankle], [5.6, 4, 4.4, 2.8]), cloth, { far });
  if (sock) paint(sheet, tube([between(knee, ankle, 0.4), ankle], [4.6, 3.4]), sock, { far });
}

/* ---- the trunk ---- */

export function neck(sheet: Sheet, [x, y]: Spot, skin: Mat): void {
  paint(sheet, poly([x - 2, y], [x + 2, y], [x + 2, y + 5], [x - 2, y + 5]), skin, { flat: SHADE, patch: true });
  paint(sheet, poly([x - 1, y], [x + 1, y], [x + 1, y + 5], [x - 1, y + 5]), skin, { flat: PLAIN, patch: true });
}

export interface Torso {
  /** Where the shoulders begin, in the middle, and the middle of the hem. */
  top: Spot;
  hem: Spot;
  /** Half widths. */
  sh: number;
  waist: number;
  low: number;
  /** Sticks out in front. */
  belly?: number;
  /** And behind, at the shoulders. */
  hunch?: number;
}

/** The middle of a trunk at a height. */
export const middle = ({ top, hem }: Torso, y: number): number => top[0] + ((hem[0] - top[0]) * (y - top[1])) / (hem[1] - top[1] || 1);

/** Shoulders to hem. */
export function torso(sheet: Sheet, t: Torso, m: Mat): Shape {
  const { top: [, y0], hem: [, y1], sh, waist, low, belly, hunch } = t;
  const rows: Spot[] = [[sh * 0.45, y0], [sh - 1, y0 + 1.6], [sh, y0 + 3.4], [waist, y0 + (y1 - y0) * 0.68], [low, y1]];
  const right = rows.map(([w, y]): Spot => [middle(t, y) + w, y]);
  // A belly is round: one point of it would be a wing.
  if (belly) right.splice(3, 1, ...[[0.48, 0.7], [0.62, 1], [0.76, 1], [0.9, 0.6]].map(([k, out]): Spot => [middle(t, y0 + (y1 - y0) * k) + waist + belly * out, y0 + (y1 - y0) * k]));
  const left = rows.map(([w, y]): Spot => [middle(t, y) - w, y]);
  // A rounded back.
  if (hunch) left.splice(2, 1, [middle(t, y0 + 2) - sh - hunch + 1, y0 + 1.5], [middle(t, y0 + 5) - sh - hunch, y0 + 5]);
  return paint(sheet, poly(...left, ...right.reverse()), m, { dim: 0.25 });
}

/** The two ends of each row of a shape. */
export function ends(s: Shape): Map<number, [number, number]> {
  const out = new Map<number, [number, number]>();
  for (const k of s) {
    const [x, y] = at(k);
    const e = out.get(y);
    if (!e) out.set(y, [x, x]);
    else [e[0], e[1]] = [Math.min(e[0], x), Math.max(e[1], x)];
  }
  return out;
}

/** An open front: a strip of what is under it, `top` and `low` half wide, and the two lapels folded back beside it. */
export function front(sheet: Sheet, on: Shape, t: Torso, under: Mat, { fx = 0, top = 2.4, low = 1.3, bottom = t.hem[1], lapel }: { fx?: number; top?: number; low?: number; bottom?: number; lapel?: Mat } = {}): Shape {
  const y0 = t.top[1];
  const cx = (y: number) => Math.round(middle(t, y) + fx);
  const m = both(poly([cx(y0) - top, y0], [cx(y0) + top, y0], [cx(bottom) + low, bottom + 0.5], [cx(bottom) - low, bottom + 0.5]), on);
  paint(sheet, m, under, { flat: PLAIN, patch: true });
  for (const [y, [a, b]] of ends(m)) {
    sheet.dot(a, y, under[SHADE]);
    sheet.dot(b, y, under[LIT]);
  }
  if (!lapel) return m;
  const fold = Math.floor(y0 + (bottom - y0) * 0.55);
  for (const [y, e] of ends(m)) {
    for (const side of [-1, 1] as const) {
      const x = e[side < 0 ? 0 : 1];
      if (y > fold) dots(sheet, lapel, LINE, [[x + side, y]], on);
      else if (y > y0) {
        const wide = y - y0 - 1 < (fold - y0) * 0.65 ? 2 : 1;
        dots(sheet, lapel, LIT, Array.from({ length: wide }, (_, d): Spot => [x + side * (d + 1), y]), on);
        dots(sheet, lapel, SHADE, [[x + side * (wide + 1), y]], on);
        if (y === fold) dots(sheet, lapel, LINE, [[x + side, y + 1]], on);
      }
    }
  }
  return m;
}

/** The two points of a collar round a neck whose middle is at `x`. */
export function collar(sheet: Sheet, [x, y]: Spot, m: Mat, tone: Tone = LIT): void {
  sheet.piece();
  dots(sheet, m, tone, [[x - 3, y], [x - 2, y], [x - 2, y + 1], [x - 1, y + 2], [x + 2, y], [x + 1, y], [x + 1, y + 1], [x, y + 2]]);
  dots(sheet, m, LINE, [[x - 3, y + 1], [x - 2, y + 2], [x - 1, y + 3], [x + 2, y + 1], [x + 1, y + 2], [x, y + 3]]);
}
