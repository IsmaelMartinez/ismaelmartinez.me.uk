/**
 * The cabinet's close-ups: the striker on the title screen, the keeper and the
 * taker of a shootout, and the side that lifts the cup.
 *
 * The match sprites are fourteen pixels wide and authored by hand. These are
 * five times that, so a body is cut from slabs: a slab runs along a bone and
 * carries its own outline, so a thigh narrows to a knee and a calf swells below
 * it. Each slab is lit in flat bands from above and to the left, with a hard
 * edge between them. Heads, hands and boots are too small for that and are
 * drawn pixel by pixel. Every colour is on the ladder and each figure is baked
 * once.
 */
import { PALETTE, bake, shade, luma } from './sprites';

type Point = readonly [number, number];

/** What a close-up wears; `stripe` runs down the shirt as it does on the pitch. */
export interface Outfit {
  primary: string;
  trim: string;
  stripe?: string;
  skin: string;
  hair: string;
  gloves?: string;
}

/** Light, base and dark of one material. */
type Tones = readonly [string, string, string];

function tones(hex: string): Tones {
  if (luma(hex) < 40) return [shade(hex, 2), shade(hex, 1), hex];
  if (luma(hex) > 225) return [hex, hex, shade(hex, -2)];
  return [shade(hex, 1), hex, shade(hex, -1)];
}

/** How far a slab reaches either side of its bone, at `t` along it. */
type Station = readonly [t: number, left: number, right: number];

interface Slab {
  a: Point;
  b: Point;
  /** Seen from `a` looking at `b`, so `left` is screen right for a limb hanging down. */
  cut: readonly Station[];
  mat: Tones;
  stripe?: string;
}

/** Where the light comes from. */
const LIGHT: Point = [-0.62, -0.78];

/** A pixel grid that slabs are laid on, back to front. */
class Clay {
  readonly px: Array<string | undefined>;
  constructor(
    readonly w: number,
    readonly h: number
  ) {
    this.px = new Array(w * h);
  }

  dot(x: number, y: number, colour: string): void {
    if (x >= 0 && x < this.w && y >= 0 && y < this.h) this.px[y * this.w + x] = colour;
  }

  rect(x: number, y: number, w: number, h: number, colour: string): void {
    for (let yy = Math.round(y); yy < Math.round(y) + h; yy++) {
      for (let xx = Math.round(x); xx < Math.round(x) + w; xx++) this.dot(xx, yy, colour);
    }
  }

  /** Lay slabs that belong together: one outline round the lot, no line where they meet. */
  slabs(group: readonly Slab[]): void {
    const cells = new Map<number, string>();
    for (const slab of group) this.cut(slab, cells);
    for (const at of cells.keys()) {
      const x = at % this.w;
      const y = (at - x) / this.w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!cells.has((y + dy) * this.w + x + dx)) this.dot(x + dx, y + dy, PALETTE.outline);
      }
    }
    for (const [at, colour] of cells) this.px[at] = colour;
  }

  private cut({ a, b, cut, mat, stripe }: Slab, cells: Map<number, string>): void {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [ux, uy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const reach = Math.max(...cut.map(c => Math.max(c[1], c[2]))) + 1;
    const facing = uy * LIGHT[0] - ux * LIGHT[1];
    for (let y = Math.floor(Math.min(a[1], b[1]) - reach); y <= Math.max(a[1], b[1]) + reach; y++) {
      for (let x = Math.floor(Math.min(a[0], b[0]) - reach); x <= Math.max(a[0], b[0]) + reach; x++) {
        if (x < 0 || y < 0 || x >= this.w || y >= this.h) continue;
        const t = ((x - a[0]) * ux + (y - a[1]) * uy) / len;
        if (t < 0 || t > 1) continue;
        const side = (x - a[0]) * uy - (y - a[1]) * ux;
        let k = 1;
        while (k < cut.length - 1 && cut[k][0] < t) k++;
        const [from, to] = [cut[k - 1], cut[k]];
        const f = (t - from[0]) / (to[0] - from[0] || 1);
        const arm = side >= 0 ? 1 : 2;
        const width = from[arm] + (to[arm] - from[arm]) * f;
        if (Math.abs(side) > width) continue;
        const lit = (side / (width || 1)) * facing;
        const band = lit > 0.3 ? 0 : lit < -0.22 ? 2 : 1;
        let colour = mat[band];
        if (stripe && Math.floor((side + 90) / 3) % 2 === 0) colour = band === 2 ? shade(stripe, -1) : stripe;
        cells.set(y * this.w + x, colour);
      }
    }
  }

  /** Lay a hand-drawn piece, its letters coloured by `ink`; `.` is left alone. */
  stamp(rows: readonly string[], x: number, y: number, ink: Readonly<Record<string, string>>, flip = false): void {
    rows.forEach((row, dy) => {
      for (let i = 0; i < row.length; i++) {
        const colour = ink[row[flip ? row.length - 1 - i : i]];
        if (colour) this.dot(Math.round(x) + i, Math.round(y) + dy, colour);
      }
    });
  }

  toCanvas(): HTMLCanvasElement {
    return bake(this.w, this.h, ctx => {
      for (let y = 0; y < this.h; y++) {
        let start = 0;
        for (let x = 1; x <= this.w; x++) {
          const run = this.px[y * this.w + start];
          if (x < this.w && this.px[y * this.w + x] === run) continue;
          if (run) {
            ctx.fillStyle = run;
            ctx.fillRect(start, y, x - start, 1);
          }
          start = x;
        }
      }
    });
  }
}

/*
 * Heads. o line, k K j hair with its light and shade, s S d skin with its light
 * and shade, b brow, w e eye, m the open mouth, t teeth.
 */
const HEAD_CHEER = [
  '...ooooooo...',
  '..okKKKkkko..',
  '.okKKKkkkkko.',
  '.okKkkkkkkjo.',
  '.okkSkkSkkjo.',
  '.okSSSSsskjo.',
  'osSbbSsbbsdo.',
  'osSweSswesdo.',
  '.oSSSSsssdo..',
  '.osSSddssdo..',
  '.osmtttmsdo..',
  '..osmmmsdo...',
  '..oossddoo...',
  '....oooo.....'
];
/** The same man further off, for the keepers. */
const HEAD_KEEPER = [
  '..oooooo..',
  '.okKKkkko.',
  '.oKKkkkko.',
  '.okkkkkjo.',
  '.okSSskjo.',
  '.obbsbbdo.',
  '.osesesdo.',
  '.osSsssdo.',
  '..osmmdo..',
  '..ossddo..',
  '...oooo...'
];
const HEAD_BACK = [
  '...ooooooo...',
  '..okKKKkkko..',
  '.okKKkkkkkko.',
  '.okKkkkkkkjo.',
  '.okkkkkkkkjo.',
  '.okkkkkkkkjo.',
  'oskkkkkkkjjdo',
  'odkkkkkkkjjdo',
  '.okkkkkkkjjo.',
  '.ojkkkkkjjjo.',
  '..ojjkkjjjo..',
  '..osjjjjjdo..',
  '..osssssddo..'
];
/** Eyes on the ball, facing right. */
const HEAD_STRIKER = [
  '....oooooooo....',
  '..ookKKKKkkkoo..',
  '.okkKKKKkkkkkko.',
  '.okkKKkkkkkkkko.',
  'okkkkkkkkkkkkkko',
  'okkkkkkkkkkSSsko',
  'okkkkkkkkSSSSSSo',
  'okkkkjkkSSSbbbbo',
  'okkkjosdSSSSweSo',
  'ojkkjosdsSSSweSSo',
  '.ojjjssdsssSSSSSo',
  '..ojjossssssSSSo.',
  '...ooosssssssddo.',
  '.....ossssmmmmo..',
  '.....osdsssttto..',
  '......odddsssso..',
  '.......ooooooo...'
];

function headInk(fit: Outfit): Record<string, string> {
  const skin = tones(fit.skin);
  return {
    o: PALETTE.outline,
    k: fit.hair,
    K: shade(fit.hair, luma(fit.hair) < 40 ? 2 : 1),
    j: shade(fit.hair, -1),
    s: skin[1],
    S: skin[0],
    d: skin[2],
    b: luma(fit.hair) > 130 ? shade(fit.hair, -2) : PALETTE.boot,
    w: PALETTE.white,
    e: PALETTE.black,
    m: PALETTE.titleRuleDark,
    t: PALETTE.white
  };
}

/* Boots seen end on, the screen-left foot turned out: B upper, L its light, w laces, u sole and studs. */
const BOOT_FRONT = ['..ooooo.', '.oLBBBBo', 'oLwBBBBo', 'oLBwBBBo', 'oBBwBBBo', 'ouuuuuuo', '.oo..oo.'];
const BOOT_BACK = ['..ooooo.', '.oBLwBBo', 'oBBLBBBo', 'oBBLBBBo', 'oBBBBBBo', 'ouuuuuuo', '.oo..oo.'];
/** For the keepers, who are further off. */
const BOOT_SMALL = ['.oooo.', 'oLBBBo', 'oLwBBo', 'oBBwBo', 'ouuuuo', '.o..o.'];

function bootInk(): Record<string, string> {
  return { o: PALETTE.outline, B: PALETTE.boot, L: shade(PALETTE.boot, 2), w: PALETTE.white, u: PALETTE.goalFrame };
}

interface Limb {
  /** Shoulder or hip. */
  root: Point;
  /** Elbow or knee. */
  mid: Point;
  /** Wrist or ankle. */
  end: Point;
}

function between(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Widths of a cut, scaled to the figure; `out` mirrors it for the other side of the body. */
function sized(u: number, cut: readonly Station[], out = false): Station[] {
  return cut.map(([t, l, r]) => [t, (out ? r : l) * u, (out ? l : r) * u] as const);
}

const THIGH: Station[] = [[0, 3.2, 3.2], [0.4, 3.4, 3], [0.85, 2.5, 2.2], [1, 2.3, 2.2]];
const CALF: Station[] = [[0, 2.2, 2.2], [0.3, 3, 2.4], [0.7, 2, 1.8], [1, 1.5, 1.5]];
const UPPER_ARM: Station[] = [[0, 2.3, 2.3], [0.45, 2.5, 2.1], [1, 1.7, 1.7]];
const FOREARM: Station[] = [[0, 1.8, 1.8], [0.3, 2.2, 1.9], [1, 1.3, 1.3]];
const SLEEVE: Station[] = [[0, 2.6, 2.6], [0.3, 3.1, 2.9], [1, 3.1, 2.8]];
const SHORT: Station[] = [[0, 3.4, 3.4], [1, 4.3, 3.7]];

/**
 * Where a standing man's joints are, in pixels up from the sole and out from
 * his middle at a scale of one: six heads tall, his legs half of him, his
 * shoulders a head and a half across. Every front and back view hangs on it.
 */
const BODY = { head: -70, neck: -62, shoulder: [6.6, -58.5], waist: -43, hip: [3, -39], knee: -21, ankle: -5 } as const;

function leg(clay: Clay, limb: Limb, fit: Outfit, u: number, out: boolean): void {
  const skin = tones(fit.skin);
  const { root, mid, end } = limb;
  clay.slabs([
    { a: root, b: mid, cut: sized(u, THIGH, out), mat: skin },
    { a: mid, b: end, cut: sized(u, CALF, out), mat: skin }
  ]);
  // The knee catches the light.
  clay.rect(mid[0] - u, mid[1] - u, 2, 1, skin[0]);
  clay.rect(mid[0] - u, mid[1] + u, Math.round(2 * u), 1, skin[2]);
  // Sock: turned over at the top, and following the calf inside it.
  const sock: Station[] = [[0, 3, 2.5], [0.16, 3.1, 2.6], [0.6, 2.1, 1.9], [1, 1.7, 1.7]];
  const cuff = between(mid, end, 0.24);
  clay.slabs([{ a: cuff, b: end, cut: sized(u, sock, out), mat: tones(fit.primary) }]);
  clay.slabs([{ a: between(mid, end, 0.22), b: between(mid, end, 0.34), cut: sized(u, [[0, 3.1, 2.6], [1, 3.2, 2.7]], out), mat: tones(fit.trim) }]);
}

/** Both legs of the shorts and the seat they hang from, as one piece of cloth. */
function shorts(clay: Clay, waist: Point, legs: readonly [Limb, Limb], fit: Outfit, u: number, side = false): void {
  const cloth = tones(fit.trim);
  const seat = between(legs[0].root, legs[1].root, 0.5);
  const cut: Station[] = side ? [[0, 4.3, 4.3], [1, 4.6, 4.6]] : [[0, 5.2, 5.2], [1, 6, 6]];
  const pieces = legs.map((l, i) => ({ a: l.root, b: between(l.root, l.mid, 0.58), cut: sized(u, SHORT, i === 0), mat: cloth }));
  if (side) for (const piece of pieces) clay.slabs([piece]);
  clay.slabs([{ a: waist, b: [seat[0], seat[1] + 1.5 * u], cut: sized(u, cut), mat: cloth }, ...pieces]);
  // The side stripe and the hem, in the shirt's colour.
  legs.forEach((l, i) => {
    const hem = between(l.root, l.mid, 0.52);
    const [dx, dy] = [l.mid[0] - l.root[0], l.mid[1] - l.root[1]];
    const len = Math.hypot(dx, dy) || 1;
    const lean = (i === 0 ? -1 : 1) * 2.8 * u;
    if (!side) {
      for (let t = 0; t < 1; t += 0.06) {
        const p = between(l.root, hem, t);
        clay.dot(Math.round(p[0] + (dy / len) * lean), Math.round(p[1] - (dx / len) * lean), fit.primary);
      }
    }
  });
}

function sleeveAndArm(clay: Clay, limb: Limb, fit: Outfit, u: number, out: boolean): void {
  const { root, mid, end } = limb;
  // A keeper is sleeved to the wrist.
  const skin = tones(fit.gloves ? fit.primary : fit.skin);
  clay.slabs([
    { a: root, b: mid, cut: sized(u, UPPER_ARM, out), mat: skin },
    { a: between(mid, root, 0.06), b: end, cut: sized(u, FOREARM, out), mat: skin }
  ]);
  const hem = between(root, mid, 0.68);
  clay.slabs([{ a: root, b: hem, cut: sized(u, SLEEVE, out), mat: tones(fit.primary) }]);
  if (!fit.gloves) clay.slabs([{ a: between(root, mid, 0.62), b: between(root, mid, 0.74), cut: sized(u, [[0, 3.1, 2.8], [1, 3.1, 2.8]], out), mat: tones(fit.trim) }]);
}

/**
 * A hand carrying on from the wrist the way the forearm points, two thirds of
 * a head long when open and half a head when shut. `thumb` is the side of the
 * arm it is on, 1 or -1.
 */
function hand(clay: Clay, { mid, end }: Limb, fit: Outfit, u: number, thumb: 1 | -1, open = false): void {
  const mat = tones(fit.gloves ?? fit.skin);
  const len = Math.hypot(end[0] - mid[0], end[1] - mid[1]) || 1;
  const [dx, dy] = [(end[0] - mid[0]) / len, (end[1] - mid[1]) / len];
  const at = (along: number, over: number): Point => [end[0] + (dx * along + dy * over * thumb) * u, end[1] + (dy * along - dx * over * thumb) * u];
  const g = fit.gloves ? 1.2 : 1;
  const long = (open ? 7.6 : 5.6) * g;
  const palm: Station[] = open ? [[0, 1.6, 1.6], [0.3, 2.6, 2.6], [0.75, 2.7, 2.7], [1, 1.9, 1.9]] : [[0, 1.6, 1.6], [0.25, 2.8, 2.8], [1, 2.7, 2.7]];
  const pieces: Slab[] = [{ a: at(-0.6, 0), b: at(long, 0), cut: sized(u * g, palm), mat }];
  if (open) pieces.push({ a: at(1.6, 1.6 * g), b: at(4.4 * g, 4.8 * g), cut: sized(u * g, [[0, 1.3, 1.3], [1, 0.8, 0.8]]), mat });
  clay.slabs(pieces);
  const mark = (along: number, over: number) => {
    const [x, y] = at(along, over);
    clay.dot(Math.round(x), Math.round(y), mat[2]);
  };
  if (open) {
    // Between the fingers.
    for (const over of [-1.1, 0.7]) for (let k = 0.62; k < 1; k += 0.12) mark(long * k, over * g);
  } else {
    // Knuckles, and the thumb folded over them.
    for (const over of [-1.6, 0, 1.6]) mark(long - 1.4, over * g);
    for (let over = -0.4; over < 2.6; over += 0.7) mark(long * 0.42, over * g);
  }
}

/**
 * A boot from the side, as long as a head is tall, on an ankle a quarter of
 * the way along it. `toe` is the way it points; the sole goes on the side away
 * from the shin.
 */
function boot(clay: Clay, { mid, end }: Limb, toe: Point, long: number): void {
  const size = Math.hypot(toe[0], toe[1]) || 1;
  const [dx, dy] = [toe[0] / size, toe[1] / size];
  const up = dy * (mid[0] - end[0]) - dx * (mid[1] - end[1]) >= 0 ? 1 : -1;
  const v = long / 15;
  /** `along` from the heel, `over` up from the sole. */
  const at = (along: number, over: number): Point => [
    end[0] + dx * (along - 3.8) * v + dy * up * (over - 3.6) * v,
    end[1] + dy * (along - 3.8) * v - dx * up * (over - 3.6) * v
  ];
  const profile = (high: number, low: number): [number, number] => (up > 0 ? [high * v, low * v] : [low * v, high * v]);
  const upper = ([[0, 4], [0.1, 5.4], [0.42, 5.6], [0.62, 3.9], [0.88, 3], [1, 1.6]] as const).map(([t, high]) => [t, ...profile(high, 0.2)] as const);
  const leather = tones(PALETTE.boot);
  clay.slabs([
    { a: at(0, 0), b: at(15, 0), cut: upper, mat: [leather[1], leather[1], leather[1]] },
    { a: at(0.3, -1), b: at(14.4, -1), cut: [[0, 0.7, 0.7], [1, 0.7, 0.7]], mat: [PALETTE.goalFrame, PALETTE.goalFrame, PALETTE.goalFrame] }
  ]);
  const mark = (along: number, over: number, colour: string) => {
    const [x, y] = at(along, over);
    clay.dot(Math.round(x), Math.round(y), colour);
  };
  for (let k = 1; k < 5; k += 0.7) mark(k, 4, leather[0]);
  for (const k of [6.4, 8, 9.6]) for (const over of [2.2, 3.2]) mark(k + (over - 2.2), over, PALETTE.white);
  for (const k of [1.4, 3.6, 9, 11.6]) mark(k, -2.4, PALETTE.outline);
}

interface Front {
  fit: Outfit;
  u: number;
  head: Point;
  face: readonly string[];
  neck: Point;
  waist: Point;
  /** Screen left, then screen right. */
  arms: readonly [Limb, Limb];
  legs: readonly [Limb, Limb];
  boots?: readonly string[];
  /** Hands open rather than shut. */
  open?: boolean;
  /** Arms drawn before the shirt, as for hands held behind or a man seen from the front with his arms down. */
  armsUnder?: boolean;
}

/** A body square to the picture, from the front or the back. */
function square(clay: Clay, f: Front): void {
  const { fit, u, legs, arms } = f;
  const cloth = tones(fit.primary);
  legs.forEach((l, i) => {
    leg(clay, l, fit, u, i === 0);
    const boots = f.boots ?? BOOT_FRONT;
    const inner = boots[0].length > 6 ? 4 : 3;
    clay.stamp(boots, l.end[0] - (i === 0 ? inner : boots[0].length - 1 - inner), l.end[1] - 1, bootInk(), i === 1);
  });
  shorts(clay, f.waist, legs, fit, u);
  if (f.armsUnder) arms.forEach((l, i) => sleeveAndArm(clay, l, fit, u, i === 0));
  // Neck, then the shirt: sloped shoulders, a chest, and a loose hem.
  clay.slabs([{ a: [f.neck[0], f.neck[1] - 6 * u], b: [f.neck[0], f.neck[1] + 2 * u], cut: sized(u, [[0, 2.2, 2.2], [1, 2.8, 2.8]]), mat: [tones(fit.skin)[1], tones(fit.skin)[1], tones(fit.skin)[2]] }]);
  const hem: Point = [f.waist[0], f.waist[1] + 4 * u];
  clay.slabs([{ a: f.neck, b: hem, cut: sized(u, [[0, 3, 3], [0.08, 5.4, 5.4], [0.18, 7, 7], [0.42, 6.8, 6.8], [0.78, 5.5, 5.5], [1, 6, 6]]), mat: cloth, stripe: fit.stripe }]);
  // Creases pulled in at the waist, and the crest.
  const y = Math.round(f.waist[1]);
  const fold = fit.stripe ? shade(fit.stripe, -1) : cloth[2];
  for (const [dx, dy, w] of [[-4, -3, 3], [-3, 0, 3], [1, -5, 3], [2, -1, 3]] as const) clay.rect(f.waist[0] + dx * u, y + dy * u, Math.round(w * u), 1, fold);
  if (f.boots !== BOOT_BACK) {
    const n = f.neck;
    clay.stamp(['cccccc', '.csdc.', '..cc..'], n[0] - 3, n[1], { c: fit.trim, s: tones(fit.skin)[1], d: tones(fit.skin)[2] });
    clay.rect(n[0] + 3 * u, n[1] + 6 * u, 2, 2, fit.gloves ? PALETTE.white : fit.trim);
  } else clay.rect(f.neck[0] - 3, f.neck[1], 7, 1, fit.trim);
  if (!f.armsUnder) arms.forEach((l, i) => sleeveAndArm(clay, l, fit, u, i === 0));
  // Seen from the front a raised thumb is on the inside; hanging, it is too.
  arms.forEach((l, i) => hand(clay, l, fit, u, (l.end[1] < l.mid[1]) === (i === 0) ? -1 : 1, f.open));
  clay.stamp(f.face, f.head[0] - (f.face[0].length >> 1), f.head[1] - (f.face.length >> 1), headInk(fit));
}

/** The title screen's volley: a side-on striker with his right leg through the ball. */
export function volley(fit: Outfit): HTMLCanvasElement {
  const clay = new Clay(118, 112);
  const u = 1.3;
  const cloth = tones(fit.primary);
  const far: Limb = { root: [44, 55], mid: [49, 78], end: [44, 100] };
  const near: Limb = { root: [48, 54], mid: [70, 45], end: [94, 41] };
  const farArm: Limb = { root: [40, 29], mid: [55, 25], end: [67, 15] };
  const nearArm: Limb = { root: [33, 30], mid: [19, 38], end: [10, 50] };
  sleeveAndArm(clay, farArm, fit, u, true);
  hand(clay, farArm, fit, u, -1, true);
  leg(clay, far, fit, u, true);
  boot(clay, far, [1, 0], 16);
  leg(clay, near, fit, u, false);
  // The striking foot, stretched but not straight: the laces meet the ball.
  boot(clay, near, [0.8, -0.6], 16);
  shorts(clay, [44, 49], [far, near], fit, u, true);
  clay.slabs([{ a: [35, 18], b: [37, 28], cut: sized(u, [[0, 2.4, 2.4], [1, 3, 3]]), mat: tones(fit.skin) }]);
  clay.slabs([{ a: [36, 24], b: [45, 53], cut: sized(u, [[0, 2.4, 2.8], [0.12, 5, 5.2], [0.35, 5.4, 5.6], [0.75, 4.4, 4.5], [1, 4.9, 4.9]]), mat: cloth, stripe: fit.stripe }]);
  // The shirt drags across him from the near shoulder to the far hip.
  for (const [x, y, w] of [[37, 38, 6], [39, 41, 6], [40, 45, 5], [39, 49, 4]]) {
    clay.rect(x, y, w, 1, cloth[2]);
    clay.rect(x + w, y + 1, 2, 1, cloth[2]);
  }
  clay.rect(33, 25, 6, 2, fit.trim);
  sleeveAndArm(clay, nearArm, fit, u, true);
  hand(clay, nearArm, fit, u, -1, true);
  clay.stamp(HEAD_STRIKER, 27, 4, headInk(fit));
  return clay.toCanvas();
}

/** The keeper on his line: knees bent, gloves out, facing the taker. */
export function keeperReady(fit: Outfit): HTMLCanvasElement {
  const clay = new Clay(60, 60);
  square(clay, {
    fit,
    u: 0.8,
    head: [30, 14],
    face: HEAD_KEEPER,
    boots: BOOT_SMALL,
    open: true,
    neck: [30, 19],
    waist: [30, 34],
    arms: [
      { root: [24.7, 22], mid: [17, 29], end: [9, 23] },
      { root: [35.3, 22], mid: [43, 29], end: [51, 23] }
    ],
    legs: [
      { root: [27.6, 36], mid: [17.5, 42], end: [20, 53] },
      { root: [32.4, 36], mid: [42.5, 42], end: [40, 53] }
    ]
  });
  return clay.toCanvas();
}

/** The keeper at full stretch to the right. */
export function keeperStretch(fit: Outfit): HTMLCanvasElement {
  const clay = new Clay(94, 50);
  const u = 0.85;
  const cloth = tones(fit.primary);
  const legs: [Limb, Limb] = [
    { root: [40, 28], mid: [27, 23], end: [14, 28] },
    { root: [40, 31], mid: [27, 35], end: [13, 40] }
  ];
  const arms: [Limb, Limb] = [
    { root: [57, 21], mid: [67, 15], end: [78, 12] },
    { root: [57, 27], mid: [68, 28], end: [79, 23] }
  ];
  sleeveAndArm(clay, arms[0], fit, u, false);
  for (const l of legs) {
    leg(clay, l, fit, u, false);
    boot(clay, l, [-0.7, 0.7], 10);
  }
  shorts(clay, [43, 29], legs, fit, u, true);
  clay.slabs([{ a: [60, 23], b: [41, 29.5], cut: sized(u, [[0, 2.8, 2.8], [0.12, 5.8, 5.6], [0.4, 5.8, 5.8], [0.8, 4.7, 4.7], [1, 5.2, 5.2]]), mat: cloth }]);
  for (const [x, y, w] of [[46, 27, 4], [49, 30, 4], [44, 31, 3]]) clay.rect(x, y, w, 1, cloth[2]);
  sleeveAndArm(clay, arms[1], fit, u, false);
  for (const arm of arms) hand(clay, arm, fit, u, 1, true);
  clay.stamp(HEAD_KEEPER, 59, 14, headInk(fit));
  return clay.toCanvas();
}

/** A man on the shared skeleton, his soles at `foot`; joints left out stand as {@link BODY} has them. */
function standing(
  clay: Clay,
  fit: Outfit,
  foot: Point,
  u: number,
  arms: readonly [readonly [Point, Point], readonly [Point, Point]],
  legs: readonly [readonly [Point, Point], readonly [Point, Point]],
  rest: Pick<Front, 'face' | 'boots' | 'open' | 'armsUnder'>
): void {
  const at = (x: number, y: number): Point => [foot[0] + x * u, foot[1] + y * u];
  const limbs = (root: readonly [number, number], joints: readonly [readonly [Point, Point], readonly [Point, Point]]): [Limb, Limb] => [
    { root: at(-root[0], root[1]), mid: at(...joints[0][0]), end: at(...joints[0][1]) },
    { root: at(root[0], root[1]), mid: at(...joints[1][0]), end: at(...joints[1][1]) }
  ];
  square(clay, { fit, u, head: at(0, BODY.head), neck: at(0, BODY.neck), waist: at(0, BODY.waist), arms: limbs(BODY.shoulder, arms), legs: limbs(BODY.hip, legs), ...rest });
}

const { knee: KNEE, ankle: ANKLE } = BODY;

/** What a taker is doing: waiting, either step of his run-up, drawing his leg back, or through the ball. */
export type TakerPose = 'wait' | 'left' | 'right' | 'swing' | 'struck';

type Joints = readonly [readonly [Point, Point], readonly [Point, Point]];
const TAKER: Readonly<Record<TakerPose, { arms: Joints; legs: Joints }>> = {
  wait: {
    arms: [[[-10.5, -47], [-9.5, -35]], [[10.5, -47], [9.5, -35]]],
    legs: [[[-4, KNEE], [-4.5, ANKLE]], [[4, KNEE], [4.5, ANKLE]]]
  },
  // A heel comes up towards us as that leg trails.
  left: {
    arms: [[[-13, -50], [-15, -40]], [[12, -48], [8, -54]]],
    legs: [[[-3.5, KNEE], [-3, ANKLE]], [[5, KNEE + 1], [5.5, ANKLE - 12]]]
  },
  right: {
    arms: [[[-12, -48], [-8, -54]], [[13, -50], [15, -40]]],
    legs: [[[-5, KNEE + 1], [-5.5, ANKLE - 12]], [[3.5, KNEE], [3, ANKLE]]]
  },
  swing: {
    arms: [[[-15, -57], [-25, -62]], [[13, -49], [19, -41]]],
    legs: [[[-4, KNEE], [-3, ANKLE]], [[8, KNEE + 1], [13, ANKLE - 11]]]
  },
  struck: {
    arms: [[[-15, -52], [-23, -61]], [[15, -50], [23, -41]]],
    legs: [[[-4, KNEE], [-3, ANKLE]], [[8, KNEE - 1], [4, ANKLE - 7]]]
  }
};

/** The taker from behind. */
export function takerBack(fit: Outfit, pose: TakerPose): HTMLCanvasElement {
  const clay = new Clay(68, 84);
  const { arms, legs } = TAKER[pose];
  standing(clay, fit, [34, 81], 1, arms, legs, { face: HEAD_BACK, boots: BOOT_BACK, armsUnder: pose === 'wait' });
  return clay.toCanvas();
}

/** How each man celebrates: left arm, right arm, left leg, right leg, in {@link BODY}'s pixels. */
const CHEERS: ReadonlyArray<readonly [readonly [Point, Point], readonly [Point, Point], readonly [Point, Point], readonly [Point, Point]]> = [
  // Both fists to the sky.
  [[[-11.5, -70], [-10, -83]], [[11.5, -70], [10, -83]], [[-4, KNEE], [-5, ANKLE]], [[4, KNEE], [5, ANKLE]]],
  // One fist punched up, the other pumped at his side.
  [[[-14, -48], [-12, -60]], [[11, -71], [10, -84]], [[-5, KNEE], [-7, ANKLE]], [[4, KNEE], [5, ANKLE]]],
  // Arms out like wings.
  [[[-17, -63], [-27, -69]], [[17, -63], [27, -69]], [[-4, KNEE], [-6, ANKLE]], [[4, KNEE], [6, ANKLE]]],
  // Flexing, feet planted, roaring.
  [[[-17, -56], [-17, -68]], [[17, -56], [17, -68]], [[-6, KNEE], [-8.5, ANKLE]], [[6, KNEE], [8.5, ANKLE]]]
];

/** Every winner's sprite: his soles are {@link WINNER_FOOT} down it. */
export const WINNER_FOOT = 97;

/**
 * A front-on player celebrating, each `pose` his own way; the captain, a little
 * taller, holds the cup over his head.
 */
export function winner(fit: Outfit, captain: boolean, pose = 0): HTMLCanvasElement {
  const clay = new Clay(80, 104);
  const cheer = CHEERS[captain ? 0 : pose % CHEERS.length];
  standing(clay, fit, [40, WINNER_FOOT], captain ? 1.06 : 1, [cheer[0], cheer[1]], [cheer[2], cheer[3]], { face: HEAD_CHEER, open: !captain && pose % CHEERS.length === 2 });
  return clay.toCanvas();
}

/** One rod: two ends, a radius at each, and what it is made of. */
interface Rod {
  a: Point;
  b: Point;
  ra: number;
  rb: number;
  mat: Tones;
}

/** Turned metal, which is the one thing here that really is round. */
function rods(clay: Clay, group: readonly Rod[]): void {
  for (const pass of ['edge', 'fill'] as const) {
    for (const { a, b, ra, rb, mat } of group) {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const reach = Math.max(ra, rb) + 2;
      for (let y = Math.floor(Math.min(a[1], b[1]) - reach); y <= Math.max(a[1], b[1]) + reach; y++) {
        for (let x = Math.floor(Math.min(a[0], b[0]) - reach); x <= Math.max(a[0], b[0]) + reach; x++) {
          const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
          const [nx, ny] = [x - (a[0] + dx * t), y - (a[1] + dy * t)];
          const r = ra + (rb - ra) * t;
          const d = Math.hypot(nx, ny);
          if (pass === 'edge') {
            if (d <= r + 1.1) clay.dot(x, y, PALETTE.outline);
          } else if (d <= r) {
            const lit = -(nx * 0.55 + ny * 0.83) / (r || 1);
            clay.dot(x, y, lit > 0.45 ? mat[0] : lit < -0.4 ? mat[2] : mat[1]);
          }
        }
      }
    }
  }
}

/**
 * The cup: two handles, a fluted bowl and a plinth carrying the champion's
 * colours. It is the cabinet's own trophy and is meant to look like no other.
 */
export function cup(band: string): HTMLCanvasElement {
  const clay = new Clay(40, 44);
  const gold: Tones = [PALETTE.goldLight, PALETTE.gold, PALETTE.goldDark];
  const handle = (side: number): Rod[] => {
    const p = (x: number, y: number): Point => [20 + side * x, y];
    return [
      { a: p(11, 8), b: p(17, 10), ra: 1.6, rb: 1.6, mat: gold },
      { a: p(17, 10), b: p(16, 17), ra: 1.6, rb: 1.6, mat: gold },
      { a: p(16, 17), b: p(8, 22), ra: 1.6, rb: 1.6, mat: gold }
    ];
  };
  rods(clay, handle(-1));
  rods(clay, handle(1));
  rods(clay, [
    { a: [20, 28], b: [20, 33], ra: 2, rb: 3, mat: gold },
    { a: [20, 12], b: [20, 20], ra: 11, rb: 6.5, mat: gold }
  ]);
  // Square the bowl off at its rim, then lay the lip across it.
  for (let y = 0; y < 6; y++) for (let x = 0; x < 40; x++) clay.px[y * 40 + x] = undefined;
  rods(clay, [{ a: [10, 7], b: [30, 7], ra: 1.7, rb: 1.7, mat: gold }]);
  for (const x of [14, 18, 22, 26]) clay.rect(x, 11, 1, 10, x < 20 ? PALETTE.goldLight : PALETTE.goldDark);
  clay.rect(9, 34, 22, 8, PALETTE.outline);
  clay.rect(10, 35, 20, 6, PALETTE.camera);
  clay.rect(10, 36, 20, 3, band);
  clay.rect(12, 32, 16, 3, PALETTE.gold);
  clay.rect(12, 34, 16, 1, PALETTE.goldDark);
  return clay.toCanvas();
}
