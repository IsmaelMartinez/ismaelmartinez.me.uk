/**
 * What Microcity's map lies on, painted as land and water rather than as
 * tiles: turf that runs straight across plot lines, and a sea that shoals up
 * to every shore. Both are soft colour with clean marks drawn over it; an
 * embossed grain was tried and made the buildings look pasted on.
 *
 * What a season or an edit to the map changes is coarse colour, made small and
 * scaled up, so a rebuild stays cheap.
 */
import { fbm, hash01, noise2, pixelBake, ramp, smooth, tones, type Rgb } from '../engine';
import type { Season } from './sprites';

const TURF: Record<Season, Rgb[]> = {
  0: tones('#5da546', '#78bf50', '#93d160', '#b2df76'),
  1: tones('#4f9a3e', '#69b346', '#84c553', '#a9d468'),
  2: tones('#a98a3a', '#c6a645', '#d8bf57', '#b9b24e'),
  3: tones('#c3d8ea', '#dbe8f3', '#ebf3f9', '#ffffff')
};

const FLECK: Record<Season, [string, string]> = {
  0: ['#aede74', '#67ab4c'],
  1: ['#9fd066', '#589e42'],
  2: ['#e6d27c', '#a98838'],
  3: ['#ffffff', '#c4d8e8']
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
  // Blades, in small sprigs of a lighter and a darker green.
  c.scale(dpr, dpr);
  c.lineCap = 'round';
  c.lineWidth = 0.5;
  const sprigs = season === 3 ? 500 : 1700;
  for (const [salt, tone] of [[0, FLECK[season][0]], [1, FLECK[season][1]]] as const) {
    c.strokeStyle = tone;
    c.beginPath();
    for (let k = salt; k < sprigs; k += 2) {
      const x = hash01(k, 21) * w;
      const y = hash01(k, 22) * h;
      const tall = 1.2 + hash01(k, 23) * 1.3;
      for (const lean of [-0.8, 0, 0.8]) {
        c.moveTo(x + lean * 0.7, y);
        c.lineTo(x + lean * 1.5, y - tall * (lean ? 0.75 : 1));
      }
    }
    c.stroke();
  }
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
  // Swell: long shallow curves, dark in the trough and pale on the back, that
  // shorten and close up towards the shore.
  c.scale(dpr, dpr);
  for (const [salt, tone] of [[0, winter ? 'rgba(20, 74, 112, 0.2)' : 'rgba(10, 84, 150, 0.2)'], [1, 'rgba(190, 244, 250, 0.26)']] as const) {
    c.fillStyle = tone;
    c.beginPath();
    for (let k = salt; k < 1500; k += 2) {
      const x = hash01(k, 71) * w;
      const y = hash01(k, 72) * h;
      const d = far[Math.min(rows - 1, Math.floor(y * density)) * cols + Math.min(cols - 1, Math.floor(x * density))] / density;
      const long = Math.min(17, d * 0.36) * (0.5 + hash01(k, 73) * 0.7);
      if (long < 2.4) continue;
      const thick = 0.7 + long * 0.09;
      c.moveTo(x - long, y);
      c.quadraticCurveTo(x - long * 0.2, y - thick * 1.7, x + long, y - thick * 0.4);
      c.quadraticCurveTo(x, y + thick * 0.4, x - long, y);
    }
    c.fill();
  }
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
