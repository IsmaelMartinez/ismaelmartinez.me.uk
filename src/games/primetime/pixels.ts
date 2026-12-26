/**
 * The two ways PRIME TIME puts pixels down, both of them whole.
 *
 * `Plate` is for what is baked: a grid where every pixel is a material (one
 * of a handful of seven-tone ramps) and a light level, so the set is built
 * by laying materials and then moving light over them, and only at the end
 * does `toCanvas` turn the two into colour, checkering the pixels between
 * two neighbouring tones the way a 256-colour artist would. It is what keeps
 * one palette and one light over a floor, its rails and its walls.
 *
 * The rest are the round and slanted things a frame draws live. A canvas
 * path is always anti-aliased, and one smooth disc gives the whole picture
 * away, so discs, rings and lines are laid as runs of whole pixels.
 */

/** Seven tones, darkest first. */
export type Ramp = readonly string[];

const hex = (c: string): [number, number, number] => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];

/** A seven-tone ramp through a few key colours. */
export function ramp(...keys: string[]): Ramp {
  const rgb = keys.map(hex);
  return Array.from({ length: 7 }, (_, i) => {
    const t = (i / 6) * (rgb.length - 1);
    const k = Math.min(rgb.length - 2, Math.floor(t));
    const f = t - k;
    return `#${[0, 1, 2].map(c => Math.round(rgb[k][c] + (rgb[k + 1][c] - rgb[k][c]) * f).toString(16).padStart(2, '0')).join('')}`;
  });
}

/** The checker between two tones: a 4 x 4 ordered dither, as thresholds in 0..1. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);

type Shape = (x: number, y: number) => boolean;

export class Plate {
  readonly mat: Uint8Array;
  readonly lvl: Float32Array;
  /** Painting is kept inside this box. */
  private box: [number, number, number, number];

  constructor(
    readonly w: number,
    readonly h: number,
    readonly ramps: readonly Ramp[]
  ) {
    // Material 0 is nothing at all: a pixel never painted stays transparent.
    this.mat = new Uint8Array(w * h);
    this.lvl = new Float32Array(w * h);
    this.box = [0, 0, w, h];
  }

  clip(x: number, y: number, w: number, h: number): this {
    this.box = [Math.max(0, x), Math.max(0, y), Math.min(this.w, x + w), Math.min(this.h, y + h)];
    return this;
  }

  unclip(): this {
    this.box = [0, 0, this.w, this.h];
    return this;
  }

  set(x: number, y: number, m: number, l: number): void {
    const [x0, y0, x1, y1] = this.box;
    if (x < x0 || y < y0 || x >= x1 || y >= y1) return;
    const i = y * this.w + x;
    this.mat[i] = m;
    this.lvl[i] = l;
  }

  rect(x: number, y: number, w: number, h: number, m: number, l: number): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, m, l);
    return this;
  }

  /** Every pixel of a box a test accepts, with the level chosen per pixel. */
  fill(x: number, y: number, w: number, h: number, inside: Shape, m: number, l: number | ((x: number, y: number) => number)): this {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) if (inside(i, j)) this.set(i, j, m, typeof l === 'number' ? l : l(i, j));
    return this;
  }

  /** A raised box: lit along the top and left, in shade along the foot and right. */
  bevel(x: number, y: number, w: number, h: number, m: number, l: number, up = 1.5, down = 1.5): this {
    this.rect(x, y, w, h, m, l);
    this.rect(x, y, w, 1, m, l + up);
    this.rect(x, y, 1, h, m, l + up * 0.7);
    this.rect(x, y + h - 1, w, 1, m, l - down);
    this.rect(x + w - 1, y, 1, h, m, l - down * 0.7);
    return this;
  }

  /** Moves the light over what is already there, by a constant or per pixel. */
  light(x: number, y: number, w: number, h: number, by: number | ((x: number, y: number) => number)): this {
    const [x0, y0, x1, y1] = this.box;
    for (let j = Math.max(y0, y); j < Math.min(y1, y + h); j++)
      for (let i = Math.max(x0, x); i < Math.min(x1, x + w); i++) {
        const at = j * this.w + i;
        if (this.mat[at]) this.lvl[at] += typeof by === 'number' ? by : by(i, j);
      }
    return this;
  }

  /** A polygon by its corners, filled by whole pixels. */
  poly(pts: readonly (readonly [number, number])[], m: number, l: number | ((x: number, y: number) => number)): this {
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const [, y] of pts) {
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
      const yy = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[(i + 1) % pts.length];
        if ((ay <= yy && by > yy) || (by <= yy && ay > yy)) xs.push(ax + ((yy - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2)
        for (let x = Math.round(xs[i]); x < Math.round(xs[i + 1]); x++) this.set(x, y, m, typeof l === 'number' ? l : l(x, y));
    }
    return this;
  }

  line(x0: number, y0: number, x1: number, y1: number, m: number, l: number, thick = 1): this {
    walk(x0, y0, x1, y1, (x, y) => this.rect(x, y, thick, thick, m, l));
    return this;
  }

  /** The finished picture, `lift` tones brighter all over; null without a canvas context (the DOM tests). */
  toCanvas(lift = 0): HTMLCanvasElement | null {
    const canvas = document.createElement('canvas');
    canvas.width = this.w;
    canvas.height = this.h;
    const g = canvas.getContext('2d');
    const img = g?.createImageData?.(this.w, this.h);
    if (!g || !img?.data) return null;
    const table = this.ramps.map(r => r.map(hex));
    const data = img.data;
    for (let i = 0, y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++, i++) {
        const m = this.mat[i];
        if (!m) continue;
        const l = Math.min(6, Math.max(0, this.lvl[i] + lift));
        const low = Math.floor(l);
        // Near a tone is that tone: only a real half-way is checkered.
        const f = (l - low - 0.14) / 0.72;
        const tone = table[m - 1][f > BAYER[(y & 3) * 4 + (x & 3)] ? Math.min(6, low + 1) : low];
        data[i * 4] = tone[0];
        data[i * 4 + 1] = tone[1];
        data[i * 4 + 2] = tone[2];
        data[i * 4 + 3] = 255;
      }
    g.putImageData(img, 0, 0);
    return canvas;
  }
}

/** Every pixel on the way between two points. */
export function walk(x0: number, y0: number, x1: number, y1: number, at: (x: number, y: number, i: number) => void): void {
  const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= n; i++) at(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), i);
}

type Ctx = CanvasRenderingContext2D;

export function pixelLine(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, thick = 1): void {
  const off = Math.floor(thick / 2);
  walk(x0, y0, x1, y1, (x, y) => ctx.fillRect(x - off, y - off, thick, thick));
}

/** An ellipse of whole pixels in the current fill, solid or as the arcade's checker. */
export function pixelDisc(ctx: Ctx, x: number, y: number, rx: number, ry = rx, checker = false): void {
  const cx = Math.round(x);
  const cy = Math.round(y);
  const n = Math.ceil(ry);
  for (let j = -n; j < n; j++) {
    const k = (j + 0.5) / ry;
    if (Math.abs(k) >= 1) continue;
    const half = Math.round(Math.sqrt(1 - k * k) * rx);
    if (half <= 0) continue;
    if (!checker) ctx.fillRect(cx - half, cy + j, half * 2, 1);
    else for (let i = cx - half + ((cx - half + cy + j) & 1); i < cx + half; i += 2) ctx.fillRect(i, cy + j, 1, 1);
  }
}

/** A ring of whole pixels, `thick` deep; `dash` leaves gaps, and turns with `turn`. */
export function pixelRing(ctx: Ctx, x: number, y: number, r: number, thick = 1, squash = 1, dash = 0, turn = 0): void {
  if (r <= 0) return;
  const cx = Math.round(x);
  const cy = Math.round(y);
  const n = Math.max(8, Math.ceil(r * 7));
  let lx = NaN;
  let ly = NaN;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (dash && Math.floor(((a + turn) / (Math.PI * 2)) * dash * 2) % 2) continue;
    const px = cx + Math.round(Math.cos(a) * r - 0.5);
    const py = cy + Math.round(Math.sin(a) * r * squash - 0.5);
    if (px === lx && py === ly) continue;
    ctx.fillRect(px, py, thick, thick);
    lx = px;
    ly = py;
  }
}
