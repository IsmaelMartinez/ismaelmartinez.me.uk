/**
 * The cabinet's close-ups: the striker on the title screen, the keeper and the
 * taker of a shootout, and the side that lifts the cup.
 *
 * The match sprites are fourteen pixels wide and authored by hand. These are
 * five times that, so they are built instead: a figure is a set of joints, and
 * each limb is a tapered rod between two of them, shaded in three tones from a
 * light above and to the left and ringed with a dark line. Everything lands on
 * whole pixels in ladder colours, and each figure is baked once.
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
  if (luma(hex) > 225) return [hex, hex, shade(hex, -1)];
  return [shade(hex, 1), hex, shade(hex, -1)];
}

/** One rod: two ends, a radius at each, and what it is made of. */
interface Rod {
  a: Point;
  b: Point;
  ra: number;
  rb: number;
  mat: Tones;
  stripe?: string;
}

/** A pixel grid that rods are pressed into, back to front. */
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

  /**
   * Press a group of rods that belong together: every outline first, then
   * every fill, so the joints inside the group show no line across them.
   */
  rods(group: readonly Rod[]): void {
    for (const pass of ['edge', 'fill'] as const) {
      for (const rod of group) this.rod(rod, pass);
    }
  }

  private rod({ a, b, ra, rb, mat, stripe }: Rod, pass: 'edge' | 'fill'): void {
    const reach = Math.max(ra, rb) + 2;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1;
    const y0 = Math.floor(Math.min(a[1], b[1]) - reach);
    const y1 = Math.ceil(Math.max(a[1], b[1]) + reach);
    const x0 = Math.floor(Math.min(a[0], b[0]) - reach);
    const x1 = Math.ceil(Math.max(a[0], b[0]) + reach);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len2));
        const nx = x - (a[0] + dx * t);
        const ny = y - (a[1] + dy * t);
        const r = ra + (rb - ra) * t;
        const d = Math.hypot(nx, ny);
        if (pass === 'edge') {
          if (d <= r + 1.1) this.dot(x, y, PALETTE.outline);
          continue;
        }
        if (d > r) continue;
        const lit = -(nx * 0.55 + ny * 0.83) / (r || 1);
        let colour = lit > 0.45 ? mat[0] : lit < -0.4 ? mat[2] : mat[1];
        // Striped cloth follows the body: the band is counted across the rod.
        if (stripe && Math.floor((nx * -dy + ny * dx) / Math.sqrt(len2) / 3 + 90) % 2 === 0) {
          colour = lit < -0.4 ? shade(stripe, -1) : stripe;
        }
        this.dot(x, y, colour);
      }
    }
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

interface Limb {
  /** Shoulder or hip. */
  root: Point;
  /** Elbow or knee. */
  mid: Point;
  /** Wrist or ankle. */
  end: Point;
  /** Toe, for a leg. */
  toe?: Point;
}

interface Body {
  /** Size of the figure: 1 is about seventy pixels tall. */
  u: number;
  head: Point;
  /** Which way the face is turned, or `null` for the back of the head. */
  face: 'left' | 'right' | 'front' | null;
  shoulders: readonly [Point, Point];
  hips: Point;
  farArm: Limb;
  nearArm: Limb;
  farLeg: Limb;
  nearLeg: Limb;
  /** Draw the near arm over the head, as for a man holding something up. */
  armsOver?: boolean;
}

function between(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function leg(clay: Clay, limb: Limb, fit: Outfit, u: number): void {
  const skin = tones(fit.skin);
  const sock = tones(fit.primary);
  const cuff = between(limb.root, limb.mid, 0.62);
  clay.rods([
    { a: limb.root, b: limb.mid, ra: 4.6 * u, rb: 3.4 * u, mat: skin },
    { a: limb.mid, b: limb.end, ra: 3.4 * u, rb: 2.4 * u, mat: skin }
  ]);
  clay.rods([
    { a: between(limb.mid, limb.end, 0.28), b: limb.end, ra: 3.4 * u, rb: 2.5 * u, mat: sock }
  ]);
  clay.rods([
    { a: between(limb.mid, limb.end, 0.26), b: between(limb.mid, limb.end, 0.36), ra: 3.5 * u, rb: 3.4 * u, mat: tones(fit.trim) }
  ]);
  if (limb.toe) {
    clay.rods([{ a: limb.end, b: limb.toe, ra: 2.7 * u, rb: 2.1 * u, mat: tones(PALETTE.boot) }]);
  }
  clay.rods([{ a: limb.root, b: cuff, ra: 6 * u, rb: 5.6 * u, mat: tones(fit.trim) }]);
}

function arm(clay: Clay, limb: Limb, fit: Outfit, u: number): void {
  const skin = tones(fit.gloves ? fit.primary : fit.skin);
  clay.rods([
    { a: limb.root, b: limb.mid, ra: 2.9 * u, rb: 2.4 * u, mat: skin },
    { a: limb.mid, b: limb.end, ra: 2.4 * u, rb: 1.9 * u, mat: skin }
  ]);
  const hand = fit.gloves ? 3.6 : 2.5;
  clay.rods([
    { a: limb.end, b: limb.end, ra: hand * u, rb: hand * u, mat: tones(fit.gloves ?? fit.skin) }
  ]);
  clay.rods([
    { a: limb.root, b: between(limb.root, limb.mid, 0.72), ra: 4 * u, rb: 3.7 * u, mat: tones(fit.primary) }
  ]);
}

function head(clay: Clay, body: Body, fit: Outfit): void {
  const { u, head: at, face } = body;
  const r = 6.4 * u;
  const skin = tones(fit.skin);
  const hair: Tones = [shade(fit.hair, 1), fit.hair, shade(fit.hair, -1)];
  if (face === null) {
    clay.rods([{ a: at, b: [at[0], at[1] + 1.5 * u], ra: r, rb: r * 0.92, mat: hair }]);
    return;
  }
  const turn = face === 'left' ? -1 : face === 'right' ? 1 : 0;
  clay.rods([{ a: at, b: [at[0] + turn * u, at[1] + 2.4 * u], ra: r, rb: r * 0.8, mat: skin }]);
  // Hair: a cap over the crown, falling away on the side he is turned from.
  for (let y = Math.floor(-r); y <= r; y++) {
    for (let x = Math.floor(-r - 1); x <= r + 1; x++) {
      const d = Math.hypot(x, y);
      if (d > r + 0.4) continue;
      const fringe = -r * 0.25 - Math.abs(x + turn * 2) * 0.05;
      const back = turn !== 0 && x * turn < -r * 0.25 && y < r * 0.55;
      const sides = turn === 0 && Math.abs(x) > r * 0.76 && y < r * 0.2;
      if (y < fringe || back || sides) {
        clay.dot(Math.round(at[0] + x), Math.round(at[1] + y), y < -r * 0.62 && x < r * 0.2 ? hair[0] : hair[1]);
      }
    }
  }
  const cx = Math.round(at[0] + turn * 2.6 * u);
  const ey = Math.round(at[1] + 1.2 * u);
  const gap = Math.max(1, Math.round(2.2 * u));
  const eye = Math.max(1, Math.round(1.4 * u));
  clay.rect(cx - gap - (eye - 1), ey, 1, eye, PALETTE.black);
  clay.rect(cx + gap, ey, 1, eye, PALETTE.black);
  clay.rect(cx - Math.round(u), ey + Math.round(3.4 * u), Math.max(2, Math.round(2.4 * u)), 1, skin[2] === fit.skin ? PALETTE.black : PALETTE.boot);
}

function build(w: number, h: number, body: Body, fit: Outfit, extra?: (clay: Clay) => void): Clay {
  const clay = new Clay(w, h);
  const { u, shoulders, hips } = body;
  arm(clay, body.farArm, fit, u);
  leg(clay, body.farLeg, fit, u);
  leg(clay, body.nearLeg, fit, u);
  const cloth = tones(fit.primary);
  const mid = between(shoulders[0], shoulders[1], 0.5);
  // Neck, then the shirt over it.
  clay.rods([{ a: mid, b: body.head, ra: 3.2 * u, rb: 3 * u, mat: tones(fit.skin) }]);
  clay.rods([
    { a: mid, b: hips, ra: 7.6 * u, rb: 6.6 * u, mat: cloth, stripe: fit.stripe },
    { a: shoulders[0], b: shoulders[1], ra: 4.4 * u, rb: 4.4 * u, mat: [cloth[0], cloth[1], cloth[1]], stripe: undefined }
  ]);
  if (body.face !== null) {
    clay.rods([
      { a: [mid[0] - 2 * u, mid[1] - 3.6 * u], b: [mid[0] + 2 * u, mid[1] - 3.6 * u], ra: 1.4 * u, rb: 1.4 * u, mat: tones(fit.trim) }
    ]);
  }
  if (!body.armsOver) arm(clay, body.nearArm, fit, u);
  head(clay, body, fit);
  if (body.armsOver) arm(clay, body.nearArm, fit, u);
  extra?.(clay);
  return clay;
}

/** The title screen's volley: a side-on striker with his right leg through the ball. */
export function volley(fit: Outfit): HTMLCanvasElement {
  return build(
    118,
    112,
    {
      u: 1.15,
      head: [32, 18],
      face: 'right',
      shoulders: [
        [34, 34],
        [42, 34]
      ],
      hips: [50, 60],
      farArm: { root: [42, 33], mid: [56, 27], end: [68, 19] },
      nearArm: { root: [32, 35], mid: [20, 44], end: [8, 38] },
      farLeg: { root: [48, 63], mid: [42, 82], end: [47, 100], toe: [56, 103] },
      nearLeg: { root: [53, 62], mid: [74, 58], end: [95, 47], toe: [103, 41] }
    },
    fit
  ).toCanvas();
}

/** The keeper on his line: knees bent, gloves out, facing the taker. */
export function keeperReady(fit: Outfit): HTMLCanvasElement {
  return build(
    60,
    52,
    {
      u: 0.72,
      head: [30, 10],
      face: 'front',
      shoulders: [
        [25, 20],
        [35, 20]
      ],
      hips: [30, 32],
      farArm: { root: [23, 20], mid: [14, 25], end: [7, 18] },
      nearArm: { root: [37, 20], mid: [46, 25], end: [53, 18] },
      farLeg: { root: [27, 34], mid: [20, 40], end: [21, 47], toe: [18, 48] },
      nearLeg: { root: [33, 34], mid: [40, 40], end: [39, 47], toe: [42, 48] }
    },
    fit
  ).toCanvas();
}

/** The keeper at full stretch to the right. */
export function keeperStretch(fit: Outfit): HTMLCanvasElement {
  return build(
    76,
    44,
    {
      u: 0.72,
      head: [50, 17],
      face: 'front',
      shoulders: [
        [42, 16],
        [41, 25]
      ],
      hips: [28, 26],
      farArm: { root: [44, 16], mid: [54, 9], end: [66, 7] },
      nearArm: { root: [44, 25], mid: [56, 26], end: [68, 19] },
      farLeg: { root: [26, 24], mid: [15, 22], end: [5, 26], toe: [3, 23] },
      nearLeg: { root: [26, 29], mid: [17, 35], end: [7, 38], toe: [4, 36] }
    },
    fit
  ).toCanvas();
}

/** The taker from behind, waiting on the whistle or swinging through the ball. */
export function takerBack(fit: Outfit, struck: boolean): HTMLCanvasElement {
  return build(
    56,
    76,
    {
      u: 1,
      head: [28, 11],
      face: null,
      shoulders: [
        [22, 25],
        [34, 25]
      ],
      hips: [28, 42],
      farArm: struck
        ? { root: [20, 25], mid: [11, 31], end: [5, 23] }
        : { root: [20, 25], mid: [14, 35], end: [17, 45] },
      nearArm: struck
        ? { root: [36, 25], mid: [45, 32], end: [50, 40] }
        : { root: [36, 25], mid: [42, 35], end: [39, 45] },
      farLeg: { root: [24, 46], mid: [23, 58], end: [22, 69], toe: [21, 71] },
      nearLeg: struck
        ? { root: [32, 46], mid: [37, 54], end: [31, 59], toe: [29, 56] }
        : { root: [32, 46], mid: [33, 58], end: [34, 69], toe: [35, 71] }
    },
    fit
  ).toCanvas();
}

/** A front-on player with both arms up; the captain holds the cup between them. */
export function winner(fit: Outfit, captain: boolean): HTMLCanvasElement {
  const u = captain ? 1 : 0.85;
  const cx = 30;
  const top = captain ? 34 : 30;
  const s = (x: number, y: number): Point => [cx + x * u, top + y * u];
  return build(
    60,
    captain ? 104 : 92,
    {
      u,
      head: s(0, 0),
      face: 'front',
      shoulders: [s(-6, 14), s(6, 14)],
      hips: s(0, 31),
      farArm: { root: s(-8, 13), mid: s(-15, 3), end: captain ? s(-9, -13) : s(-14, -11) },
      nearArm: { root: s(8, 13), mid: s(15, 3), end: captain ? s(9, -13) : s(17, -10) },
      farLeg: { root: s(-4, 35), mid: s(-6, 47), end: s(-6, 59), toe: s(-9, 61) },
      nearLeg: { root: s(4, 35), mid: s(6, 47), end: s(6, 59), toe: s(9, 61) },
      armsOver: true
    },
    fit
  ).toCanvas();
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
  clay.rods(handle(-1));
  clay.rods(handle(1));
  clay.rods([
    { a: [20, 28], b: [20, 33], ra: 2, rb: 3, mat: gold },
    { a: [20, 12], b: [20, 20], ra: 11, rb: 6.5, mat: gold }
  ]);
  // Square the bowl off at its rim, then lay the lip across it.
  for (let y = 0; y < 6; y++) for (let x = 0; x < 40; x++) clay.px[y * 40 + x] = undefined;
  clay.rods([{ a: [10, 7], b: [30, 7], ra: 1.7, rb: 1.7, mat: gold }]);
  for (const x of [14, 18, 22, 26]) clay.rect(x, 11, 1, 10, x < 20 ? PALETTE.goldLight : PALETTE.goldDark);
  clay.rect(9, 34, 22, 8, PALETTE.outline);
  clay.rect(10, 35, 20, 6, PALETTE.camera);
  clay.rect(10, 36, 20, 3, band);
  clay.rect(12, 32, 16, 3, PALETTE.gold);
  clay.rect(12, 34, 16, 1, PALETTE.goldDark);
  return clay.toCanvas();
}
