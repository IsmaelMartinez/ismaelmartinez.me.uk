/**
 * What Microcity's map lies on, painted as land and water rather than as
 * tiles: turf and paving with a grain of their own that runs straight across
 * plot lines, and a sea that shoals up to every shore.
 *
 * The slow parts (the grain, the swell) are worked out once a page. What a
 * season or an edit to the map changes is coarse colour, made small and scaled
 * up, so a rebuild stays cheap.
 */
import { fbm, noise2, pixelBake, ramp, ridged, surfaceBake, toRgb, type Rgb } from '../engine';
import type { Season } from './sprites';

const tones = (...hex: string[]): Rgb[] => hex.map(toRgb);
const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

let turfGrain: HTMLCanvasElement | null = null;
/** Grass seen from above and at a slant: clumps, and the blades in them. Mid
 *  grey, to be laid over a colour with `overlay`. */
function grassGrain(w: number, h: number): HTMLCanvasElement {
  return (turfGrain ??= surfaceBake(
    w, h, 1.5,
    (x, y) => fbm(x / 9, y / 4.6, 3, 11) * 5 + noise2(x / 0.9, y / 2.1, 14) * 1.5 + ridged(x / 38, y / 19, 2, 17) * 5,
    (x, y, plot, high, across, down) => {
      const g = Math.max(52, Math.min(214, 124 + (across * 0.4 - down * 0.55) * 40 + (high - 5.2) * 7 + (noise2(x * 1.4, y * 1.4, 19) - 0.5) * 16));
      plot([g, g, g], 1);
    }
  ));
}

const TURF: Record<Season, Rgb[]> = {
  0: tones('#5da546', '#78bf50', '#93d160', '#b2df76'),
  1: tones('#4f9a3e', '#69b346', '#84c553', '#a9d468'),
  2: tones('#a98a3a', '#c6a645', '#d8bf57', '#b9b24e'),
  3: tones('#c3d8ea', '#dbe8f3', '#ebf3f9', '#ffffff')
};

/** The country itself, before anything is built on it. */
export function turf(w: number, h: number, dpr: number, season: Season): HTMLCanvasElement {
  const image = document.createElement('canvas');
  image.width = w * dpr;
  image.height = h * dpr;
  const c = image.getContext('2d');
  if (!c) return image;
  const colors = TURF[season];
  const wash = pixelBake(w, h, 0.34, (x, y, plot) => {
    const broad = fbm(x / 150, y / 75, 3, 5);
    const worn = smooth(0.56, 0.72, fbm(x / 46 + 7, y / 23, 3, 8));
    const base = ramp(colors, (broad - 0.24) * 1.75 + (noise2(x / 14, y / 7, 6) - 0.5) * 0.22);
    // Thin patches: dry in the warm months, blown snow in the cold.
    const dry: Rgb = season === 3 ? [206, 222, 236] : season === 2 ? [206, 150, 78] : [190, 204, 104];
    plot([base[0] + (dry[0] - base[0]) * worn * 0.55, base[1] + (dry[1] - base[1]) * worn * 0.55, base[2] + (dry[2] - base[2]) * worn * 0.55], 1);
  });
  c.imageSmoothingQuality = 'high';
  c.drawImage(wash, 0, 0, image.width, image.height);
  c.globalCompositeOperation = 'overlay';
  c.globalAlpha = season === 3 ? 0.5 : 0.78;
  c.drawImage(grassGrain(w, h), 0, 0, image.width, image.height);
  return image;
}

let stoneGrain: HTMLCanvasElement | null = null;
/** Tarmac and paving: fine grit and the dark of years of tyres and rain. */
export function gritGrain(w: number, h: number): HTMLCanvasElement {
  return (stoneGrain ??= pixelBake(w, h, 1.5, (x, y, plot) => {
    const g = 128 + (noise2(x * 1.5, y * 1.9, 31) - 0.5) * 46 + (fbm(x / 26, y / 13, 3, 34) - 0.5) * 74;
    plot([g, g, g], 1);
  }));
}

let swellGrain: HTMLCanvasElement | null = null;
function waves(w: number, h: number): HTMLCanvasElement {
  return (swellGrain ??= surfaceBake(
    w, h, 1.25,
    (x, y) => {
      const bend = fbm(x / 130, y / 80, 2, 51) * 46;
      return fbm((x + bend) / 34, (y + bend * 0.5) / 9, 4, 53) * 9 + ridged((x - bend) / 15, (y + bend * 0.4) / 5.4, 2, 57) * 1.6;
    },
    (_x, _y, plot, high, across, down) => {
      const g = Math.max(70, Math.min(236, 122 + (across * 0.25 - down * 1) * 26 + (high - 4.6) * 9));
      plot([g, g, g], 1);
    }
  ));
}

const SEA: Record<'warm' | 'cold', Rgb[]> = {
  // From the waterline out: wet sand, shoal, lagoon, and the drop to deep water.
  warm: tones('#d9efc6', '#8fe0cf', '#4fc7d2', '#2fabd3', '#1f8fc9', '#187bbb'),
  cold: tones('#d5e6e2', '#9fd2d8', '#6bb6cd', '#4b9dc0', '#3a88b0', '#2f779f')
};

/**
 * The sea, coloured by how far each spot is from land. `land` says whether a
 * point of the picture is dry.
 */
export function sea(w: number, h: number, dpr: number, winter: boolean, land: (x: number, y: number) => boolean): HTMLCanvasElement {
  const image = document.createElement('canvas');
  image.width = w * dpr;
  image.height = h * dpr;
  const c = image.getContext('2d');
  if (!c) return image;
  // Distance to shore, by two sweeps over a coarse grid; a step down the
  // picture covers twice the ground a step across it does.
  const density = 0.5;
  const cols = Math.ceil(w * density);
  const rows = Math.ceil(h * density);
  const far = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) far[y * cols + x] = land((x + 0.5) / density, (y + 0.5) / density) ? 0 : 1e4;
  const relax = (at: number, from: number, cost: number) => {
    if (far[from] + cost < far[at]) far[at] = far[from] + cost;
  };
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (x) relax(i, i - 1, 1);
      if (y) relax(i, i - cols, 2);
      if (x && y) relax(i, i - cols - 1, 2.24);
      if (x < cols - 1 && y) relax(i, i - cols + 1, 2.24);
    }
  }
  for (let y = rows - 1; y >= 0; y--) {
    for (let x = cols - 1; x >= 0; x--) {
      const i = y * cols + x;
      if (x < cols - 1) relax(i, i + 1, 1);
      if (y < rows - 1) relax(i, i + cols, 2);
      if (x && y < rows - 1) relax(i, i + cols - 1, 2.24);
      if (x < cols - 1 && y < rows - 1) relax(i, i + cols + 1, 2.24);
    }
  }
  const colors = winter ? SEA.cold : SEA.warm;
  const wash = pixelBake(w, h, density, (x, y, plot) => {
    const at = Math.min(rows - 1, Math.round(y * density)) * cols + Math.min(cols - 1, Math.round(x * density));
    const d = far[at] / density;
    // Sandbars and weed: the shelf is not one width all the way round.
    const shelf = 0.55 + fbm(x / 88, y / 44, 3, 61) * 0.95;
    const reach = (Math.max(0, d) / (shelf * 24)) ** 0.62 * 0.245;
    const weed = smooth(0.5, 0.78, fbm(x / 34, y / 17, 4, 66)) * smooth(0.2, 0.34, reach) * smooth(0.75, 0.45, reach);
    const base = ramp(colors, Math.min(1, reach) + (fbm(x / 170, y / 60, 2, 63) - 0.5) * 0.16 * smooth(0.4, 0.9, reach));
    plot([base[0] * (1 - weed * 0.17), base[1] * (1 - weed * 0.1), base[2] * (1 - weed * 0.1)], 1);
  });
  c.imageSmoothingQuality = 'high';
  c.drawImage(wash, 0, 0, image.width, image.height);
  c.globalCompositeOperation = 'overlay';
  c.globalAlpha = 0.6;
  c.drawImage(waves(w, h), 0, 0, image.width, image.height);
  return image;
}

let shadeImage: HTMLCanvasElement | null = null;
/** The shadow of one drifting cloud: ragged, soft, and gone at its edges. */
export function cloudShade(): HTMLCanvasElement {
  return (shadeImage ??= pixelBake(320, 170, 0.5, (x, y, plot) => {
    const d = Math.hypot((x - 160) / 160, (y - 85) / 85);
    const n = fbm(x / 62, y / 31, 4, 71);
    plot([22, 48, 92], smooth(0.34, 0.6, n * 0.9 + (1 - d) * 0.42 - 0.16) * smooth(1, 0.72, d));
  }));
}
