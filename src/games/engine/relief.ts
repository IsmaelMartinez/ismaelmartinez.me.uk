/**
 * Soft washes of colour worked out a pixel at a time: the shoaling of a sea,
 * the warm and cool of a field. For broad, quiet changes of tone only; as
 * grain or emboss over a surface it was tried, disliked and taken out.
 *
 * It all runs on the CPU, so it belongs in a bake ({@link createStaticLayer},
 * a sprite) and never in a frame.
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

export const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const tones = (...hex: string[]): Rgb[] => hex.map(toRgb);

/** A picture made once and kept, by name. */
const kept = new Map<string, HTMLCanvasElement>();
export function keep(name: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
  let image = kept.get(name);
  if (!image) kept.set(name, (image = make()));
  return image;
}
