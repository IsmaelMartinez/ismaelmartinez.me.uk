/**
 * Arms, legs, hands and shoes, for whoever is put together out of drawings and
 * joints: tapered pieces with straight edges, a corner at the elbow and the
 * knee, and a plane each for the light, the cloth and the dark, whose edges are
 * hard. Whoever has any of these on is finished in the same manner (`Sheet.modelled`):
 * what is in front throws a shadow down and away from the light, and the line
 * round them is their own colour where they are lit and ink where they are not.
 *
 * The light is where it is in the drawings: from the left and above, for somebody who faces right.
 *
 * OLD: the bodies are now in `body.ts`. This stays for the modules that have not moved yet, and goes with the last of them.
 */
import { DUSK, towards, type Paint, type Ramp, type Sheet } from './figure';
import { rowsOf } from './puppet';

export type Spot = readonly [x: number, y: number];
/** One material: lit, its own colour, half turned away, dark, and where no light gets. */
export type Tones = readonly [Paint, Paint, Paint, Paint, Paint];

const known = new WeakMap<Ramp, Tones>();
export function tonesOf(c: Ramp): Tones {
  let tones = known.get(c);
  if (!tones) known.set(c, (tones = [c[0], c[1], towards(c[1], c[2], 0.55), c[2], towards(c[2], DUSK, 0.42)]));
  return tones;
}
/** The same material on the far side of somebody. */
const farther = new WeakMap<Ramp, Ramp>();
export function farOf(c: Ramp): Ramp {
  let far = farther.get(c);
  if (!far) farther.set(c, (far = [towards(c[1], c[2], 0.15), towards(c[1], c[2], 0.7), towards(c[2], DUSK, 0.3)]));
  return far;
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

const LIGHT = [-0.8, -0.6] as const;
const go = ([x, y]: Spot, [dx, dy]: Spot, k: number): Spot => [x + dx * k, y + dy * k];
const along = (a: Spot, b: Spot): readonly [way: Spot, far: number] => {
  const far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [[(b[0] - a[0]) / far, (b[1] - a[1]) / far], far];
};
const shines = (n: Spot): number => n[0] * LIGHT[0] + n[1] * LIGHT[1];

/** A stretch from one joint to the next. Its light and its dark are wedges, `lit` and `dim` wide at either end as parts of it. */
function stretch(sheet: Sheet, c: Tones, a: Spot, b: Spot, wa: number, wb: number, lit: Spot = [0.24, 0.4], dim: Spot = [0.24, 0.4]): void {
  const [u] = along(a, b);
  let n: Spot = [-u[1], u[0]];
  if (shines(n) < 0) n = [-n[0], -n[1]];
  const on = (q: Spot, k: number): number[] => go(q, n, k).map(Math.round);
  const band = (tone: Paint, a0: number, b0: number, a1: number, b1: number) => facet(sheet, tone, ...on(a, a0 * wa), ...on(b, b0 * wb), ...on(b, b1 * wb), ...on(a, a1 * wa));
  const square = shines(n);
  band(c[1], 0.5, 0.5, -0.5, -0.5);
  band(c[3], -0.5, -0.5, -0.5 + dim[0], -0.5 + dim[1]);
  if (square > 0.3) band(c[0], 0.5, 0.5, 0.5 - lit[0], 0.5 - lit[1]);
}

/** What a shoulder or a hip begins with: its corners cut off. */
function cap(sheet: Sheet, c: Tones, a: Spot, b: Spot, w: number): void {
  const [u] = along(a, b);
  const n: Spot = shines([-u[1], u[0]]) >= 0 ? [-u[1], u[0]] : [u[1], -u[0]];
  const [o, p] = [go(a, u, 0.6), go(a, u, -w * 0.32)];
  const at = (q: Spot, k: number) => go(q, n, k * w).map(Math.round);
  facet(sheet, shines(u) < -0.3 ? c[0] : c[1], ...at(o, 0.5), ...at(p, 0.22), ...at(p, -0.22), ...at(o, -0.5));
  facet(sheet, c[3], ...at(o, -0.28), ...at(p, -0.22), ...at(o, -0.5));
}

/** Two stretches with a corner between them, on the outside of the bend, and folds on the inside of it. */
function bent(sheet: Sheet, c: Tones, a: Spot, b: Spot, e: Spot, [wa, wb, wc, we]: readonly [number, number, number, number], folds: number): void {
  const [[u, upper], [v, lower]] = [along(a, b), along(b, e)];
  const turn = u[0] * v[1] - u[1] * v[0];
  // The lower one first, since the upper hangs over it.
  stretch(sheet, c, b, e, wc, we, [0.4, 0.26], [0.42, 0.24]);
  stretch(sheet, c, a, b, wa, wb, [0.22, 0.4], [0.2, 0.42]);
  if (Math.abs(turn) < 0.3) {
    // A straight one still hangs in a fold or two.
    if (folds) {
      const n: Spot = [-u[1], u[0]];
      const [p, q] = [go(b, n, wb * 0.3), go(go(b, n, -wb * 0.1), u, 1.6)];
      crease(sheet, c[2], ...p, ...q);
    }
    return;
  }
  const side = turn > 0 ? 1 : -1;
  // Outwards is away from where the hand has gone.
  const [nu, nv]: [Spot, Spot] = [[u[1] * side, -u[0] * side], [v[1] * side, -v[0] * side]];
  const out: Spot = along([0, 0], [nu[0] + nv[0], nu[1] + nv[1]])[0];
  const point = go(b, out, Math.min(wb * 0.86, (wb * 0.5) / Math.max(0.5, out[0] * nu[0] + out[1] * nu[1])));
  const tone = shines(out) > 0.25 ? c[0] : shines(out) < -0.35 ? c[3] : c[1];
  facet(sheet, tone, ...[b, go(b, nu, wb / 2), point, go(b, nv, wc / 2)].flatMap(q => q.map(Math.round)));
  if (!folds) return;
  const inner = go(b, out, -wb * 0.42);
  crease(sheet, c[4], ...inner, ...go(inner, out, wb * 0.42));
  if (folds > 1 && upper > 4) crease(sheet, c[2], ...go(inner, u, -2.4), ...go(go(inner, out, wb * 0.5), u, -1.4));
  if (folds > 1 && lower > 5) crease(sheet, c[2], ...go(inner, v, 2.2), ...go(go(inner, out, wb * 0.36), v, 1.4));
}

/*
 * Hands, 1 to 4 from the light to the dark: for people one walks past, for a man, and for somebody with more of them. They are
 * drawn for somebody facing right, by the middle of the palm: the first two numbers are where that is.
 */
type Drawn = readonly [x: number, y: number, rows: string[]];
const GRIPS = {
  /** Shut: knuckles, and a thumb across them. */
  fist: [[1, 1, rowsOf('112 123 233')], [2, 2, rowsOf('.112. 11223 11133 33123 .233.')], [3, 3, rowsOf('.11122. 1122223 1111133 3333123 2131323 .23.33.')]],
  /** Hanging, with the thumb in front. */
  loose: [[1, 1, rowsOf('12. 1221 123. .23.')], [2, 1, rowsOf('.123. 11223 12221 1223. .223. .2.3.')], [3, 2, rowsOf('.11223. 1112223 1122223 1222211 122322. .23233. .23.33.')]],
  /** Up, with its fingers out. */
  open: [[1, 2, rowsOf('1.2. 112. 1123 .23.')], [2, 3, rowsOf('1.1.2. 1.1.23 111223 111223 111223 ..223.')], [3, 4, rowsOf('.1.12.. .1.12.2 11112.2 1111223 1111223 .111223 ..2223.')]],
  /** Out, to be put something on. */
  palm: [[1, 1, rowsOf('..1. 1122 .33.')], [2, 2, rowsOf('.....1. 1111112 2222223 .3334..')], [3, 2, rowsOf('.1..... 1111..1 11111112 22222233 .333344.')]],
  /** Flat against something. */
  flat: [[1, 1, rowsOf('112. 1223 .33.')], [2, 1, rowsOf('.1112.. 1112222 1222333 .3322..')], [3, 2, rowsOf('.1122... 11122222 11223333 12222222 .2233333')]],
  point: [[1, 1, rowsOf('112.. 11122 .33..')], [2, 2, rowsOf('.112.... 11111122 11233333 .3223... ..334...')], [3, 2, rowsOf('.1112..... 1111111112 1112222333 1222333... .23333....')]],
  /** With one finger up. */
  finger: [[1, 3, rowsOf('.1. .1. 112 123 .33')], [2, 5, rowsOf('..1.. ..12. ..12. .112. 11223 11123 .323. .334.')], [3, 7, rowsOf('...12.. ...12.. ...12.. ...12.. ..1122. .111222 1112223 1111233 .322323 ..3334.')]]
} as const satisfies Record<string, readonly [Drawn, Drawn, Drawn]>;
export type Grip = keyof typeof GRIPS;
export type Size = 0 | 1 | 2;

/** `way` turns it round, for a hand that points behind whoever it belongs to. */
export function hand(sheet: Sheet, skin: Ramp, x: number, y: number, grip: Grip, size: Size = 1, way: 1 | -1 = 1): void {
  sheet.modelled = true;
  sheet.next();
  const c = tonesOf(skin);
  const [cx, cy, rows] = GRIPS[grip][size];
  const [px, py] = [Math.round(x), Math.round(y)];
  rows.forEach((row, j) => [...row].forEach((q, i) => q !== '.' && sheet.dot(px + (i - cx) * way, py + j - cy, c[Number(q) - 1])));
}

export interface Arm {
  from: Spot;
  elbow: Spot;
  hand: Spot;
  sleeve: Ramp;
  skin: Ramp;
  /** How wide it is at the shoulder; the rest goes by that. */
  w?: number;
  /** A cuff at the wrist, a sleeve that is rolled up over the elbow, or one that stops before it. */
  ends?: 'cuff' | 'rolled' | 'short';
  /** How wide a bare forearm is at the elbow. */
  bare?: number;
  trim?: Paint;
  /** What the hand is at. Left out, it is for whoever has something to put in it first. */
  grip?: Grip;
  size?: Size;
  way?: 1 | -1;
}

/** An arm in its sleeve: a shoulder, a corner at the elbow, a cuff, a wrist and a hand. */
export function arm(sheet: Sheet, { from, elbow, hand: to, sleeve, skin, w = 5, ends = 'cuff', bare = w - 1, trim, grip, size = 1, way = 1 }: Arm): void {
  sheet.modelled = true;
  const [cloth, flesh] = [tonesOf(sleeve), tonesOf(skin)];
  const [[u, upper], [v, lower]] = [along(from, elbow), along(elbow, to)];
  const hem = trim ? ([trim, trim, towards(trim, DUSK, 0.3)] as const) : ([cloth[0], cloth[0], cloth[2]] as const);
  /** What a sleeve ends in stands out from the arm, and throws a line on it. */
  const cuff = (at: Spot, dir: Spot, wide: number, deep: number) => {
    sheet.next();
    const n: Spot = shines([-dir[1], dir[0]]) >= 0 ? [-dir[1], dir[0]] : [dir[1], -dir[0]];
    const ring = (tone: Paint, a: number, b: number) => facet(sheet, tone, ...[go(at, n, a * wide), go(go(at, dir, deep), n, a * wide), go(go(at, dir, deep), n, b * wide), go(at, n, b * wide)].flatMap(q => q.map(Math.round)));
    ring(hem[0], 0.5, -0.5);
    ring(hem[2], -0.16, -0.5);
  };
  // With nothing to draw at the end of it, it goes all the way to whatever is put there.
  const wrist = go(to, v, grip || ends === 'cuff' ? [-1.2, -1.8, -2.6][size] : 0);
  if (ends === 'cuff') {
    if (grip) hand(sheet, skin, ...to, grip, size, way);
    sheet.next();
    cap(sheet, cloth, from, elbow, w);
    bent(sheet, cloth, from, elbow, go(wrist, v, -1), [w, w, w, Math.max(3, w - 1.4)], w > 4 ? 2 : 1);
    cuff(go(wrist, v, -1.4), v, Math.max(4, w - 0.6), 1.5);
    return;
  }
  sheet.next();
  // A sleeve cannot follow an elbow that is bent as far as that, so it stops short of it.
  const above = ends === 'short' ? upper * 0.3 : u[0] * v[0] + u[1] * v[1] < 0.35 && w > 6 && upper > 8 ? 3 : 0.5;
  const top = go(elbow, u, -above);
  if (above > 0.5) stretch(sheet, flesh, top, elbow, bare, bare, [0.2, 0.3], [0.3, 0.4]);
  // Thick below the elbow, and going in to the wrist.
  bent(sheet, flesh, go(elbow, u, -1.5), elbow, go(elbow, v, Math.min(lower * 0.45, lower)), [bare, bare, bare, bare], 0);
  stretch(sheet, flesh, go(elbow, v, lower * 0.4), wrist, bare, Math.max(3, bare - 2), [0.32, 0.3], [0.34, 0.3]);
  if (lower > 9 && bare > 4) crease(sheet, flesh[2], ...go(elbow, v, lower * 0.34), ...go(elbow, v, lower * 0.6));
  if (grip) hand(sheet, skin, ...to, grip, size, way);
  sheet.next();
  cap(sheet, cloth, from, elbow, w);
  stretch(sheet, cloth, from, top, w, w + 1, [0.2, 0.34], [0.22, 0.42]);
  const n: Spot = [-u[1], u[0]];
  if (upper > 5) for (const [k, s] of [[0.42, 1], [0.68, -1]] as const) {
    const p = go(go(from, u, upper * k), n, s * w * 0.4);
    crease(sheet, cloth[s > 0 ? 3 : 2], ...p, ...go(go(p, n, -s * w * 0.4), u, 1.4));
  }
  cuff(go(top, u, -0.4), u, w + 2, 2);
}

export interface Leg {
  hip: Spot;
  knee: Spot;
  /** The ankle. */
  foot: Spot;
  cloth: Ramp;
  /** At the hip. */
  w?: number;
  /** At the hem. */
  hem?: number;
  turned?: boolean;
}

/** A leg in its trousers, with a corner at the knee, cloth caught behind it, and a break over the shoe. */
export function leg(sheet: Sheet, { hip, knee, foot, cloth, w = 6, hem = w - 1, turned = false }: Leg): void {
  sheet.modelled = true;
  sheet.next();
  const c = tonesOf(cloth);
  bent(sheet, c, hip, knee, foot, [w, w - 0.6, w - 0.6, hem], 2);
  const [fx, fy] = foot.map(Math.round);
  const half = Math.round(hem / 2);
  // The break: what is too long for him stands on his shoe.
  facet(sheet, c[1], fx - half, fy - 1, fx - half + hem, fy - 1, fx - half + hem + 1, fy + 1, fx - half, fy + 1);
  facet(sheet, c[0], fx - half, fy - 1, fx - half + 2, fy - 1, fx - half + 1, fy + 1, fx - half, fy + 1);
  crease(sheet, c[3], fx + half - 2, fy - 2, fx + half, fy - 2);
  if (turned) {
    sheet.box(fx - half, fy, hem + 1, 1, c[0]);
    sheet.box(fx - half + hem - 1, fy, 2, 1, c[2]);
  }
}

/* A shoe, 1 to 4, with its sole S and a heel h; and the same on its toes. */
const SHOE = rowsOf('.1122.... 111222233 122233334 hhS.SSSSS');
const TIPTOE = rowsOf('112... 1122.. .h1223 ...SSS');
const SMALL = rowsOf('.112.. 112233 hhSSSS');
const TIPPED = rowsOf('.112.... 11222... h1222233 ..222334 ....SSSS');
/** A shoe on the ground at `x`, `y`, with a heel to it; `shaft` rows of boot over that. */
export function shoe(sheet: Sheet, leather: Ramp, sole: Paint, x: number, y: number, { shaft = 0, tip = false, small = false, heel }: { shaft?: number; tip?: boolean; small?: boolean; heel?: Paint } = {}): void {
  sheet.modelled = true;
  sheet.next();
  const c = tonesOf(leather);
  const [fx, fy] = [Math.round(x) - (small ? 2 : 3), Math.round(y)];
  const rows = small ? (tip ? TIPTOE : SMALL) : tip ? TIPPED : SHOE;
  const wide = small ? 4 : 5;
  for (let j = 0; j < shaft; j++) for (let i = 0; i < wide; i++) sheet.dot(fx + i, fy - rows.length + 1 - j, c[j === shaft - 1 || i < 2 ? 0 : i < wide - 1 ? 1 : 3]);
  rows.forEach((row, j) => [...row].forEach((q, i) => q !== '.' && sheet.dot(fx + i, fy - rows.length + 1 + j, q === 'S' ? sole : q === 'h' ? (heel ?? towards(sole, DUSK, 0.3)) : c[Number(q) - 1])));
}

/** A leg with nothing on it: a thigh, a knee, a calf at the back of the shin and an ankle; `sock` comes up to the calf. */
export function shank(sheet: Sheet, { hip, knee, foot, skin, sock, w = 4, from = 0.42 }: { hip: Spot; knee: Spot; foot: Spot; skin: Ramp; sock?: Ramp; w?: number; /** How far down the shin a sock begins. */ from?: number }): void {
  sheet.modelled = true;
  sheet.next();
  const c = tonesOf(skin);
  const [down, far] = along(knee, foot);
  const calf = go(knee, down, far * from);
  const [low, wide] = [sock ? tonesOf(sock) : c, w > 3 ? w + 0.6 : w];
  stretch(sheet, low, calf, go(foot, down, 1), wide, Math.max(3, w - 1.4), [0.3, 0.34], [0.36, 0.34]);
  stretch(sheet, c, knee, calf, w, wide, [0.34, 0.24], [0.24, 0.36]);
  stretch(sheet, c, hip, go(knee, down, 0.6), w + 0.6, w, [0.24, 0.34], [0.3, 0.3]);
  if (w > 3) sheet.dot(Math.round(knee[0]) - 1, Math.round(knee[1]) + 1, c[2]);
  if (sock) {
    const [x, y] = go(calf, down, 0.4).map(Math.round);
    const half = Math.round(wide / 2);
    sheet.box(x - half, y, half * 2, 1, low[0]);
    sheet.box(x + half - 2, y, 2, 1, low[2]);
  }
}
