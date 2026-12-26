/**
 * Relief: rock, ranges, cloud and ground whose form comes from a height field
 * and one light, for scenery that flat polygons make look like cut paper.
 *
 * Everything here is worked out a pixel at a time on the CPU, so it belongs in
 * a bake ({@link createStaticLayer}, a sprite) and never in a frame.
 */
import { hash01 } from './canvas';

/** The noise's lattice, rolled once: a bake asks for millions of points. */
const SIDE = 256;
let lattice: Float32Array | null = null;
function rollLattice(): Float32Array {
  const values = new Float32Array(SIDE * SIDE);
  for (let i = 0; i < values.length; i++) values[i] = hash01(i, 977);
  return (lattice = values);
}

/** Value noise in 0..1, one hill per unit; it repeats every 256 units. */
export function noise2(x: number, y: number, seed = 0): number {
  const values = lattice ?? rollLattice();
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  const u = tx * tx * (3 - 2 * tx);
  const v = ty * ty * (3 - 2 * ty);
  // Each seed reads the same lattice from its own corner.
  const i = x0 + seed * 37;
  const j = y0 + seed * 101;
  const top = (j & 255) * SIDE;
  const low = ((j + 1) & 255) * SIDE;
  const left = i & 255;
  const right = (i + 1) & 255;
  const a = values[top + left];
  const c = values[low + left];
  const upper = a + (values[top + right] - a) * u;
  const lower = c + (values[low + right] - c) * u;
  return upper + (lower - upper) * v;
}

/** Layered noise in 0..1. */
export function fbm(x: number, y: number, octaves = 4, seed = 0): number {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    sum += noise2(x, y, seed + o) * amp;
    total += amp;
    amp *= 0.5;
    x = x * 2.03 + 11.7;
    y = y * 2.03 + 5.3;
  }
  return sum / total;
}

/** Layered noise folded into sharp crests, in 0..1: mountains and split rock. */
export function ridged(x: number, y: number, octaves = 4, seed = 0): number {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  let carry = 1;
  for (let o = 0; o < octaves; o++) {
    const n = 1 - Math.abs(noise2(x, y, seed + o) * 2 - 1);
    const crest = n * n * carry;
    sum += crest * amp;
    total += amp;
    carry = Math.min(1, crest * 1.8);
    amp *= 0.5;
    x = x * 2.07 + 3.1;
    y = y * 2.07 + 9.7;
  }
  return sum / total;
}

export type Rgb = readonly [number, number, number];

export function toRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Reads a colour off a ramp of evenly spaced stops, `t` in 0..1. */
export function ramp(stops: readonly Rgb[], t: number): Rgb {
  const f = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(f));
  const k = f - i;
  const a = stops[i];
  const b = stops[i + 1];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

/** Whether this page can hand pixels over at all: a test's canvas cannot, and
 *  should not be made to work out a million of them first. */
let paints: boolean | null = null;
function canPaint(): boolean {
  if (paints !== null) return paints;
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!c) return (paints = false);
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, 1, 1);
  return (paints = c.getImageData(0, 0, 1, 1)?.data?.[0] === 255);
}

/** Writes one pixel: a colour in 0..255 and an alpha in 0..1. */
export type Plot = (color: Rgb, alpha: number) => void;

/**
 * A `w` by `h` picture made by asking `shade` for every pixel, `density`
 * pixels to a logical unit. Hold on to the result: it never needs making twice.
 */
export function pixelBake(
  w: number,
  h: number,
  density: number,
  shade: (x: number, y: number, plot: Plot) => void
): HTMLCanvasElement {
  const image = document.createElement('canvas');
  image.width = Math.ceil(w * density);
  image.height = Math.ceil(h * density);
  const c = image.getContext('2d');
  const out = canPaint() ? c?.createImageData(image.width, image.height) : null;
  if (!c || !out) return image;
  let at = 0;
  const plot: Plot = (color, alpha) => {
    out.data[at] = color[0];
    out.data[at + 1] = color[1];
    out.data[at + 2] = color[2];
    out.data[at + 3] = alpha * 255;
  };
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      at = (y * image.width + x) * 4;
      shade(x / density, y / density, plot);
    }
  }
  c.putImageData(out, 0, 0);
  return image;
}

/**
 * {@link pixelBake} for a surface: `height` is worked out once a pixel, and
 * `shade` is handed it with its slope per logical unit across and down.
 */
export function surfaceBake(
  w: number,
  h: number,
  density: number,
  height: (x: number, y: number) => number,
  shade: (x: number, y: number, plot: Plot, height: number, across: number, down: number) => void
): HTMLCanvasElement {
  const cols = Math.ceil(w * density) + 1;
  const rows = Math.ceil(h * density) + 1;
  if (!canPaint()) return pixelBake(w, h, density, () => {});
  const field = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) field[y * cols + x] = height(x / density, y / density);
  return pixelBake(w, h, density, (x, y, plot) => {
    const i = Math.round(y * density) * cols + Math.round(x * density);
    const here = field[i];
    shade(x, y, plot, here, (field[i + 1] - here) * density, (field[i + cols] - here) * density);
  });
}

export interface RangeOptions {
  /** Height of the land at (x, depth 0 far .. 1 near), in logical units. */
  height: (x: number, z: number) => number;
  /** Colour of a lit spot: light 0..1, height, depth, and how far across. Fog goes in here too. */
  color: (light: number, height: number, z: number, x: number) => Rgb;
  /** Screen y of the ground plane, far and near. */
  far: number;
  near: number;
  /** Where the light comes from: x to the right, y up, z towards the viewer. */
  sun: readonly [number, number, number];
  /** How many depth rows to march. */
  rows?: number;
  /** World distance one row covers, for the slope towards the viewer. */
  stride?: number;
}

/**
 * Land in perspective: rows of a height field marched from far to near, each
 * column lit by its own slope, so a range has real spurs and gullies.
 */
export function rangeBake(w: number, h: number, density: number, options: RangeOptions): HTMLCanvasElement {
  const { height, color, far, near, sun, rows = 90, stride = 2.4 } = options;
  const image = document.createElement('canvas');
  image.width = Math.ceil(w * density);
  image.height = Math.ceil(h * density);
  const c = image.getContext('2d');
  const out = canPaint() ? c?.createImageData(image.width, image.height) : null;
  if (!c || !out) return image;
  const len = Math.hypot(...sun);
  const step = 1 / density;
  // Heights once each, with a column spare either side and a row beyond.
  const cols = image.width + 2;
  const field = new Float32Array(cols * (rows + 1));
  for (let r = 0; r <= rows; r++) {
    for (let i = 0; i < cols; i++) field[r * cols + i] = height((i - 1) / density, r / (rows - 1));
  }
  for (let px = 0; px < image.width; px++) {
    for (let r = 0; r < rows; r++) {
      const z = r / (rows - 1);
      const i = r * cols + px + 1;
      const land = field[i];
      const dx = ((field[i + 1] - field[i - 1]) * density) / 2;
      const dz = (field[i + cols] - land) / stride;
      const nl = Math.hypot(dx, 1, dz);
      const lit = Math.max(0, (-dx * sun[0] + sun[1] - dz * sun[2]) / (nl * len));
      const [red, green, blue] = color(lit, land, z, px / density);
      const crest = Math.max(0, (far + (near - far) * z - land) * density);
      const top = Math.floor(crest);
      const zn = (r + 1) / (rows - 1);
      // Down to where the next row's bare ground would start, and a little on.
      const end = Math.min(image.height, Math.ceil((far + (near - far) * zn + step) * density) + 1);
      for (let py = top; py < end; py++) {
        const at = (py * image.width + px) * 4;
        // The crest's own pixel is only part covered: what stands behind shows through.
        const cover = py === top ? 1 - (crest - top) : 1;
        const under = out.data[at + 3] ? 1 - cover : 0;
        out.data[at] = red * (1 - under) + out.data[at] * under;
        out.data[at + 1] = green * (1 - under) + out.data[at + 1] * under;
        out.data[at + 2] = blue * (1 - under) + out.data[at + 2] * under;
        out.data[at + 3] = Math.max(out.data[at + 3], cover * 255);
      }
    }
  }
  c.putImageData(out, 0, 0);
  return image;
}

// --- Shapes made from it ---

export const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export const tones = (...hex: string[]): Rgb[] => hex.map(toRgb);

/** A picture made once and kept, by name. */
const kept = new Map<string, HTMLCanvasElement>();
export function keep(name: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
  let image = kept.get(name);
  if (!image) kept.set(name, (image = make()));
  return image;
}

export interface Lobe {
  x: number;
  y: number;
  r: number;
}

/**
 * Billows: lobes run together and broken up by noise, lit from (sx, sy). Cloud
 * and foliage are the same shape at different scales and in different colours.
 */
export function billow(
  w: number,
  h: number,
  density: number,
  lobes: readonly Lobe[],
  look: { colors: readonly Rgb[]; sx: number; sy: number; grain: number; rough: number; soft: number; seed: number; foot?: number }
): HTMLCanvasElement {
  const { colors, sx, sy, grain, rough, soft, seed, foot = h } = look;
  const form = (x: number, y: number) => {
    const wx = x + (fbm(x / grain, y / grain, 3, seed) - 0.5) * rough * 2;
    const wy = y + (fbm(x / grain + 9, y / grain + 4, 3, seed + 5) - 0.5) * rough * 2;
    let top = 0;
    for (const l of lobes) {
      const d = 1 - ((wx - l.x) ** 2 + (wy - l.y) ** 2) / (l.r * l.r);
      if (d > 0) top = Math.max(top, Math.sqrt(d) * l.r);
    }
    return top;
  };
  return surfaceBake(w, h, density, form, (x, y, plot, high, across, down) => {
    if (high <= 0) return;
    const n = Math.hypot(across, down, 1.1);
    const light = 0.56 - (across * sx + down * sy) / n * 0.36 + (fbm(x / grain * 2.2, y / grain * 2.2, 2, seed + 9) - 0.5) * 0.2 + (0.5 - y / h) * 0.24;
    const base = 1 - smooth(foot - soft * 2.2, foot, y);
    plot(ramp(colors, light), smooth(0, soft, high) * base);
  });
}
