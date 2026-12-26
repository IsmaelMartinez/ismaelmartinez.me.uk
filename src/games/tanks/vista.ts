/**
 * What Tank Duel's distances are made of: banks of cloud, foliage, cliffs and
 * open sky, each worked out from a height field and one light (engine
 * `relief.ts`). Pictures only, baked and kept; backdrops.ts composes them.
 */
import { fbm, hash01, noise2, pixelBake, ramp, ridged, surfaceBake, toRgb, type Rgb } from '../engine';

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

/** Open sky streaked with thin, high cloud, clear at its lower edge. */
export function wisps(w: number, h: number, color: string, seed: number, strength: number): HTMLCanvasElement {
  const tone = toRgb(color);
  return pixelBake(w, h, 1, (x, y, plot) => {
    const bend = fbm(x / 170, y / 90, 3, seed) * 70;
    const thread = fbm((x + bend) / 120, (y + bend * 0.6 + x * 0.12) / 13, 4, seed + 3);
    const mass = fbm(x / 210, y / 70, 2, seed + 7);
    plot(tone, smooth(0.5, 0.86, thread * 0.55 + mass * 0.55) * strength * (1 - smooth(h * 0.6, h, y)));
  });
}

export interface Mesa {
  x: number;
  w: number;
  top: number;
}

export interface CliffLook {
  /** Beds from the top down; they repeat. */
  beds: readonly Rgb[];
  /** Height of one bed. */
  bed: number;
  scree: Rgb;
  haze: Rgb;
  fog: number;
  /** Which way the light comes from: -1 left, 1 right. */
  sun: number;
  foot: number;
  /** How high the fallen stone stands against the wall. */
  talus: number;
  seed: number;
  /** An opening clean through: centre x, half-width, top y. */
  arch?: readonly [number, number, number];
}

/** Rock towers standing in their own scree: fluted, bedded, lit from one side. */
export function cliffs(w: number, h: number, density: number, mesas: readonly Mesa[], look: CliffLook): HTMLCanvasElement {
  const { beds, bed, scree, haze, fog, sun, foot, talus, seed, arch } = look;
  const edge = Array.from({ length: Math.ceil(w) + 2 }, (_, x) => {
    let wall = foot;
    let bulge = 0;
    let pile = foot;
    for (const m of mesas) {
      const side = Math.abs(x - m.x) - m.w / 2 + (noise2(x / 5, 1, seed) - 0.5) * 5;
      // Shoulders: the summit steps down once before it falls away.
      const step = side > -m.w * 0.12 ? (foot - m.top) * 0.16 * (0.5 + hash01(Math.round(m.x), seed)) : 0;
      if (side < 0) {
        wall = Math.min(wall, m.top + step + (noise2(x / 9, 5, seed) - 0.5) * 3);
        bulge = Math.max(bulge, Math.min(1, -side / (m.w * 0.34)));
      }
      const spread = Math.max(0, side + 6);
      pile = Math.min(pile, foot - talus * Math.exp(-((spread / (talus * 1.1)) ** 1.3)) - (noise2(x / 12, 9, seed) - 0.5) * 5);
    }
    return { wall, pile, bulge };
  });
  const at = (x: number) => edge[Math.max(0, Math.min(edge.length - 1, Math.round(x)))];
  const cut = (x: number, y: number) => {
    if (!arch) return -1;
    const [cx, half, top] = arch;
    const wob = (noise2(x / 7, y / 7, seed + 4) - 0.5) * 6;
    const dy = y > top + half ? 0 : (top + half - y) / half;
    return 1 - Math.hypot((x - cx + wob) / half, dy);
  };
  const form = (x: number, y: number) => {
    const e = at(x);
    if (y < Math.min(e.wall, e.pile) - 1.5) return 0;
    if (y > e.pile) return ridged(x / 15, y / 34, 3, seed + 2) * 5;
    const warp = fbm(x / 26, y / 26, 2, seed + 6) * 8;
    const flute = ridged((x + warp) / 17, y / 150, 3, seed + 11);
    const ledge = Math.abs((((y + warp * 0.4) / bed) % 1) - 0.5) * 2;
    const through = arch ? smooth(-0.24, 0, cut(x, y)) * 9 : 0;
    return Math.sqrt(1 - (1 - e.bulge) ** 2) * 10 + flute * 9 + ledge * 2 - through;
  };
  return surfaceBake(w, h, density, form, (x, y, plot, high, across, down) => {
    const e = at(x);
    const top = Math.min(e.wall, e.pile);
    if (y < top || y > foot + 4 || cut(x, y) > 0) return;
    const onPile = y > e.pile;
    const warp = fbm(x / 60, y / 22, 2, seed + 21) * bed * 0.8;
    const layer = (y + warp + 400) / bed;
    const base = onPile
      ? blend(scree, beds[1], fbm(x / 9, y / 6, 2, seed + 13) * 0.5)
      : blend(beds[Math.floor(layer) % beds.length], beds[Math.floor(layer + 1) % beds.length], smooth(0.72, 1, layer % 1));
    const light = 0.72 - across * sun * -0.3 + down * 0.1 + (high - 9) * 0.014 + (y - top < 2.2 ? 0.35 : 0) - (onPile ? 0 : smooth(e.pile - 26, e.pile, y) * 0.12);
    const k = Math.max(0.34, Math.min(1.34, light));
    // Shade goes to violet, not to black: the sky fills it.
    const lit: Rgb = [base[0] * k, base[1] * (k * 0.94 + 0.03), base[2] * (k * 0.8 + 0.2)];
    const mist = Math.min(1, fog + smooth(foot - 60, foot, y) * 0.22);
    plot(blend(lit, haze, mist), Math.min(1, (y - top) * 1.4) * Math.min(1, Math.max(0, -cut(x, y)) * 24 + (arch ? 0 : 1)));
  });
}

/**
 * Dug earth, as light and dark to be laid over a soil's own colours: lumps and
 * pebbles catching the light, and the scrape marks of whatever cut it. Mid grey
 * changes nothing, which is what `overlay` wants.
 */
export function earth(w: number, h: number, density: number, seed: number, lump: number, seam: number): HTMLCanvasElement {
  const form = (x: number, y: number) => {
    const warp = fbm(x / 60, y / 40, 2, seed) * 30;
    const clod = ridged(x / lump, (y + warp * 0.3) / (lump * 0.7), 4, seed + 3) * 5;
    const vein = noise2((x + warp) / 70, (y + warp) / 5.5, seed + 8) * seam;
    return clod + vein + noise2(x * 0.9, y * 0.9, seed + 6) * 0.5;
  };
  return surfaceBake(w, h, density, form, (x, y, plot, high, across, down) => {
    const v = 128 + (across * -0.45 - down * -0.85) * 58 + (high - 3.4) * 7 + (fbm(x / 90, y / 60, 2, seed + 12) - 0.5) * 60;
    const g = Math.max(40, Math.min(222, v));
    plot([g, g, g], 1);
  });
}
