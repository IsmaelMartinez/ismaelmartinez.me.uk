/**
 * How Critter Rescue's terrain is painted.
 *
 * The rules live on a 320x200 grid of materials (bitmap.ts) and nothing here
 * changes one cell of it. This module paints that grid at three art pixels to
 * a cell: a textured body per act, a living surface (grass, sand, snow, coping
 * stones) on ground the level was authored with, a dark back wall where the
 * crowd has dug, planked bridges and riveted steel.
 *
 * The drawn edge is the rule's edge. A straight run of cells is painted to the
 * exact cell boundary, and only a corner or a one-cell stair is softened, by
 * less than a cell, so a tunnel or a bridge always looks where it is.
 *
 * Edits come several times a second while a critter digs, so `update` finds
 * the cells that changed and repaints only their neighbourhood.
 */
import { AIR, BRIDGE, EARTH, STEEL } from './bitmap';
import { LEVEL_W as W, LEVEL_H as H } from './levels';

/** Art pixels per terrain cell. The hi-DPI helper never backs more than three. */
export const ART = 3;
const AW = W * ART;
const AH = H * ART;

type Rgb = readonly [number, number, number];

/** Deterministic 2D value hash in [0, 1), for scenery only. */
export function hash2(x: number, y: number): number {
  let n = (Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663)) >>> 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1) over a lattice of `hash2`. */
function noise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let u = x - xi;
  let v = y - yi;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t
];
const lit = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

// --- The body of the ground, one texture per act -------------------------

const LOAM: Rgb[] = [
  [178, 112, 62],
  [160, 96, 52],
  [186, 122, 70],
  [146, 86, 48]
];
const SANDSTONE: Rgb[] = [
  [232, 146, 78],
  [214, 118, 60],
  [244, 178, 108],
  [200, 98, 54],
  [238, 160, 88]
];
const STONE: Rgb[] = [
  [218, 170, 150],
  [200, 150, 142],
  [230, 184, 154],
  [186, 140, 142]
];

function loam(x: number, y: number): Rgb {
  const band = y / 34 + noise(x / 70, y / 40) * 1.6;
  const i = Math.floor(band);
  const f = band - i;
  const a = LOAM[((i % 4) + 4) % 4];
  const b = LOAM[(((i + 1) % 4) + 4) % 4];
  const c = mix(a, b, f < 0.82 ? 0 : (f - 0.82) / 0.18);
  const clod = noise(x / 5, y / 4);
  const grit = hash2(x >> 1, y >> 1);
  return lit(c, 0.9 + clod * 0.2 + (grit > 0.965 ? 0.22 : grit < 0.04 ? -0.18 : 0));
}

function sandstone(x: number, y: number): Rgb {
  const band = (y + noise(x / 80, y / 60) * 30) / 14;
  const i = Math.floor(band);
  const f = band - i;
  const c = SANDSTONE[Math.floor(hash2(i, 7) * SANDSTONE.length)];
  const lip = f < 0.12 ? 1.13 : f > 0.86 ? 0.86 : 1;
  return lit(c, lip * (0.94 + noise(x / 9, y / 2.5) * 0.12));
}

function ice(x: number, y: number): Rgb {
  // Facets: the nearest of a scattered set of centres, with a pale crack
  // where two are equally near.
  const s = 34;
  const cx = Math.floor(x / s);
  const cy = Math.floor(y / s);
  let d1 = 1e9;
  let d2 = 1e9;
  let id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const gx = cx + i;
      const gy = cy + j;
      const dx = (gx + hash2(gx, gy * 3 + 1)) * s - x;
      const dy = (gy + hash2(gx * 5 + 2, gy)) * s - y;
      const d = dx * dx + dy * dy * 1.6;
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = hash2(gx + 90, gy + 31);
      } else if (d < d2) d2 = d;
    }
  }
  const edge = Math.sqrt(d2) - Math.sqrt(d1);
  const c = mix([92, 178, 226], [150, 218, 246], id);
  if (edge < 1.3) return [214, 244, 255];
  const sheen = (x + y * 0.8 + id * 60) % 46 < 4 ? 0.1 : 0;
  return lit(c, 0.95 + sheen + noise(x / 16, y / 16) * 0.1);
}

function brick(x: number, y: number): Rgb {
  const bh = 12;
  const row = Math.floor(y / bh);
  const bw = 24;
  const off = row % 2 ? bw / 2 : 0;
  const col = Math.floor((x + off) / bw);
  const fx = (((x + off) % bw) + bw) % bw;
  const fy = y - row * bh;
  if (fx < 1.5 || fy < 1.5) return [138, 96, 108];
  const id = hash2(col, row + 50);
  let k = 0.95 + (noise(x / 3, y / 3) - 0.5) * 0.12 + (id - 0.5) * 0.14;
  if (fy < 3) k += 0.13;
  if (fy > bh - 2.5 || fx > bw - 2) k -= 0.13;
  // The odd cracked block.
  if (id > 0.86 && Math.abs(fx - 10 - Math.sin(fy * 0.9) * 2.4) < 0.7) k -= 0.32;
  return lit(STONE[Math.floor(id * 97) % 4], k);
}

const BODY = [loam, sandstone, ice, brick];

/** Buried things: one stamp drawn round the origin, in art pixels. */
type Stamp = (c: CanvasRenderingContext2D, r: number) => void;

const pebble =
  (fill: string, hi: string): Stamp =>
  (c, r) => {
    const w = 3 + r * 5;
    c.fillStyle = 'rgba(40,20,20,0.3)';
    c.beginPath();
    c.ellipse(0.6, 1.4, w + 0.8, w * 0.68 + 0.8, 0, 0, 7);
    c.fill();
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(0, 0, w, w * 0.68, 0, 0, 7);
    c.fill();
    c.fillStyle = hi;
    c.beginPath();
    c.ellipse(-w * 0.25, -w * 0.25, w * 0.5, w * 0.24, 0, 0, 7);
    c.fill();
  };

const ammonite: Stamp = c => {
  c.fillStyle = 'rgba(90,40,20,0.35)';
  c.beginPath();
  c.arc(1, 1.5, 10, 0, 7);
  c.fill();
  c.fillStyle = '#f6e2b8';
  c.beginPath();
  c.arc(0, 0, 9.5, 0, 7);
  c.fill();
  c.strokeStyle = '#a5714a';
  c.lineWidth = 1.5;
  c.beginPath();
  for (let a = 0; a < 15; a += 0.3) c.lineTo(Math.cos(a) * a * 0.6, Math.sin(a) * a * 0.6);
  c.stroke();
};

const bone: Stamp = c => {
  c.strokeStyle = '#7b4a2c';
  c.fillStyle = '#7b4a2c';
  for (const pass of [0, 1]) {
    c.lineWidth = pass ? 3 : 5;
    if (pass) c.strokeStyle = c.fillStyle = '#fbf0d6';
    c.beginPath();
    c.moveTo(-8, 0);
    c.lineTo(8, 0);
    c.stroke();
    for (const x of [-9, 9]) {
      for (const y of [-2.2, 2.2]) {
        c.beginPath();
        c.arc(x, y, pass ? 2.6 : 3.6, 0, 7);
        c.fill();
      }
    }
  }
};

const ribs: Stamp = c => {
  c.strokeStyle = '#fdf0cf';
  c.lineCap = 'round';
  c.lineWidth = 2.4;
  c.beginPath();
  c.moveTo(-17, -5);
  c.quadraticCurveTo(0, -11, 18, -4);
  c.stroke();
  c.lineWidth = 1.8;
  for (let i = 0; i < 6; i++) {
    const x = -13 + i * 5.2;
    c.beginPath();
    c.moveTo(x, -7);
    c.quadraticCurveTo(x + 5, 0, x - 1, 6 - Math.abs(i - 2.5));
    c.stroke();
  }
};

const gem =
  (dark: string, mid: string, pale: string): Stamp =>
  (c, r) => {
    const s = 4 + r * 2.5;
    const poly = (fill: string, pts: number[]) => {
      c.fillStyle = fill;
      c.beginPath();
      for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i] * s, pts[i + 1] * s);
      c.closePath();
      c.fill();
    };
    poly('rgba(30,14,30,0.45)', [-1.25, -0.35, -0.7, -1, 0.7, -1, 1.25, -0.35, 0, 1.35]);
    poly(mid, [-1, -0.3, -0.55, -0.8, 0.55, -0.8, 1, -0.3, 0, 1.05]);
    poly(pale, [-1, -0.3, -0.55, -0.8, 0, -0.8, -0.35, -0.3]);
    poly(dark, [0.35, -0.3, 1, -0.3, 0, 1.05]);
  };

const roots: Stamp = (c, r) => {
  c.strokeStyle = 'rgba(92,50,28,0.75)';
  c.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    c.lineWidth = 2 - i * 0.5;
    c.beginPath();
    c.moveTo(0, -12);
    c.quadraticCurveTo(-6 + i * 7, -2 + r * 4, -9 + i * 9, 10 + r * 6);
    c.stroke();
  }
};

const worm: Stamp = c => {
  c.lineCap = 'round';
  for (const pass of [0, 1]) {
    c.lineWidth = pass ? 3 : 5;
    c.strokeStyle = pass ? '#f79aa0' : '#6d3a24';
    c.beginPath();
    c.moveTo(-9, 2);
    c.quadraticCurveTo(-4, -6, 0, 0);
    c.quadraticCurveTo(4, 6, 9, -2);
    c.stroke();
  }
};

const fish: Stamp = (c, r) => {
  c.fillStyle = r > 0.5 ? '#ff9f6b' : '#ffd166';
  c.beginPath();
  c.ellipse(0, 0, 8, 4.4, 0, 0, 7);
  c.moveTo(6, 0);
  c.lineTo(13, -5);
  c.lineTo(13, 5);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.55)';
  c.beginPath();
  c.ellipse(-1, 1.6, 5.6, 1.6, 0, 0, 7);
  c.fill();
  c.fillStyle = '#26435e';
  c.beginPath();
  c.arc(-5, -1, 1.1, 0, 7);
  c.fill();
  c.strokeStyle = 'rgba(225,248,255,0.8)';
  c.lineWidth = 1;
  c.strokeRect(-14, -9, 30, 18);
};

const bubbles: Stamp = (c, r) => {
  c.fillStyle = 'rgba(236,252,255,0.75)';
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.arc((hash2(i, r * 99) - 0.5) * 18, (i - 2) * 5, 0.9 + hash2(i, 5) * 1.7, 0, 7);
    c.fill();
  }
};

const shield: Stamp = (c, r) => {
  c.fillStyle = '#5c3a4e';
  c.fillRect(-7.5, -8, 15, 11);
  c.beginPath();
  c.moveTo(-7.5, 3);
  c.lineTo(7.5, 3);
  c.lineTo(0, 10);
  c.fill();
  c.fillStyle = r > 0.5 ? '#e8b34a' : '#4fa3a5';
  c.fillRect(-6, -6.5, 12, 9);
  c.beginPath();
  c.moveTo(-6, 2.5);
  c.lineTo(6, 2.5);
  c.lineTo(0, 8);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.55)';
  c.fillRect(-1, -6.5, 2, 13);
  c.fillRect(-6, -2, 12, 2);
};

const vine: Stamp = (c, r) => {
  c.fillStyle = '#7f9b4e';
  for (let i = 0; i < 9; i++) {
    c.beginPath();
    c.ellipse(Math.sin(i * 1.3 + r * 9) * 4, -12 + i * 3, 2.6, 1.7, i, 0, 7);
    c.fill();
  }
};

/** What each act buries, and how often: common first, treasure last. */
const BURIED: Stamp[][] = [
  [pebble('#c9b9a2', '#ece2d0'), pebble('#a89a8e', '#d6ccc2'), roots, pebble('#c9b9a2', '#ece2d0'), worm, bone, gem('#1f9c6b', '#3fd694', '#c8ffe4')],
  [pebble('#fbd49a', '#fff0cc'), pebble('#b9603a', '#e0915c'), ammonite, pebble('#fbd49a', '#fff0cc'), bone, ribs, gem('#c98a12', '#ffd23f', '#fff6c2')],
  [bubbles, pebble('#cfeffd', '#ffffff'), bubbles, fish, bubbles, bone, gem('#7a4fd1', '#b58cff', '#efe2ff')],
  [vine, vine, shield, vine, gem('#b3224d', '#ff5c7f', '#ffd3dc'), vine, shield]
];

function buildTexture(act: number): Uint8ClampedArray | null {
  const canvas = document.createElement('canvas');
  canvas.width = AW;
  canvas.height = AH;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  const image = c?.createImageData(AW, AH);
  if (!c || !image) return null;
  const body = BODY[act];
  const d = image.data;
  for (let y = 0, o = 0; y < AH; y++) {
    for (let x = 0; x < AW; x++, o += 4) {
      const rgb = body(x, y);
      d[o] = rgb[0];
      d[o + 1] = rgb[1];
      d[o + 2] = rgb[2];
      d[o + 3] = 255;
    }
  }
  c.putImageData(image, 0, 0);
  const stamps = BURIED[act];
  const step = act === 3 ? 84 : 46;
  for (let gy = 0; gy * step < AH; gy++) {
    for (let gx = 0; gx * step < AW; gx++) {
      const r = hash2(gx + 7, gy + act * 40);
      const pick = hash2(gx + 300, gy + act * 60 + 9);
      if (hash2(gx + 11, gy + 900 + act) < 0.22) continue;
      c.save();
      c.translate((gx + r) * step, (gy + hash2(gx + 60, gy + act * 7)) * step);
      if (act !== 3) c.rotate((hash2(gx, gy + 77) - 0.5) * 1.2);
      stamps[Math.floor(pick * stamps.length)](c, r);
      c.restore();
    }
  }
  return c.getImageData(0, 0, AW, AH)?.data ?? null;
}

// --- The living surface ---------------------------------------------------

interface Surface {
  /** Colour `su` art pixels under the surface at column `x`, or null for body. */
  crust(x: number, su: number): Rgb | null;
  /** Colour `up` art pixels above the surface (blades, tufts, drifts), or null. */
  above(x: number, up: number): Rgb | null;
  /** Colour `down` art pixels below an authored underside (roots, icicles). */
  below(x: number, down: number): Rgb | null;
  /** Tint of the back wall seen where the ground has been dug away. */
  hollow: Rgb;
}

const SURFACES: Surface[] = [
  {
    crust(x, su) {
      const fringe = 7 + noise(x / 4, 3) * 6 + (hash2(x >> 1, 9) > 0.6 ? 2 : 0);
      if (su > fringe + 2) return null;
      if (su > fringe) return [96, 58, 34];
      const blade = hash2(x >> 1, 4 + Math.floor(su / 4));
      if (su < 2) return blade > 0.4 ? [196, 240, 96] : [168, 226, 78];
      return mix(blade > 0.55 ? [128, 208, 66] : [104, 190, 60], [58, 146, 56], su / fringe);
    },
    above(x, up) {
      const h = hash2(x >> 1, 21);
      const tall = h > 0.72 ? 5 : h > 0.4 ? 3 : 1;
      return up < tall ? (h > 0.85 ? [176, 232, 84] : [112, 200, 62]) : null;
    },
    below(x, down) {
      const h = hash2(x >> 1, 33);
      return h > 0.8 && down < 3 + h * 7 ? [132, 82, 48] : null;
    },
    hollow: [74, 44, 34]
  },
  {
    crust(x, su) {
      const t = 6 + noise(x / 15, 5) * 6;
      if (su > t + 1.5) return null;
      if (su > t) return [176, 88, 46];
      if (su < 2) return [255, 244, 196];
      return (x + su * 3 + noise(x / 9, su / 3) * 16) % 17 < 3 ? [240, 200, 124] : [252, 220, 146];
    },
    above(x, up) {
      const clump = noise(x / 26, 41);
      const h = hash2(x >> 1, 43);
      return clump > 0.72 && h > 0.45 && up < 2 + h * 5 ? (h > 0.75 ? [214, 188, 88] : [168, 160, 72]) : null;
    },
    below(x, down) {
      const h = noise(x / 6, 47);
      return h > 0.66 && down < (h - 0.6) * 18 ? [204, 112, 60] : null;
    },
    hollow: [108, 52, 42]
  },
  {
    crust(x, su) {
      const t = 9 + noise(x / 9, 6) * 8;
      if (su > t + 2) return null;
      if (su > t) return [104, 168, 214];
      if (su < t * 0.55) return [255, 255, 255];
      return [222, 240, 253];
    },
    above(x, up) {
      return up < noise(x / 14, 51) * 4 - 0.8 ? [255, 255, 255] : null;
    },
    below(x, down) {
      // One spike every nine art pixels, some of them left out.
      const i = Math.floor(x / 9);
      const h = hash2(i, 55);
      if (h < 0.35) return null;
      const off = Math.abs(x - i * 9 - 4);
      return down < (5 + h * 10) * (1 - off / 4.4) ? (off < 1 ? [255, 255, 255] : [190, 232, 252]) : null;
    },
    hollow: [40, 84, 132]
  },
  {
    crust(x, su) {
      // Pale coping stones, a drip of moss here and there.
      const moss = noise(x / 12, 61);
      if (moss > 0.6 && su < 3 + (moss - 0.6) * 22 + hash2(x >> 1, 63) * 3) {
        return su < 2 ? [190, 196, 92] : [138, 156, 74];
      }
      if (su > 10) return null;
      if (su > 8.5) return [104, 70, 88];
      const joint = x % 30;
      if (joint < 1.5) return [128, 92, 104];
      return su < 2 ? [255, 226, 186] : mix([238, 194, 162], [206, 158, 146], su / 9);
    },
    above(x, up) {
      const clump = noise(x / 20, 71);
      const h = hash2(x >> 1, 73);
      return clump > 0.62 && h > 0.35 && up < 1 + h * 4 ? [154, 170, 78] : null;
    },
    below(x, down) {
      const h = hash2(x >> 1, 77);
      return noise(x / 16, 75) > 0.6 && down < 3 + h * 9 ? [122, 142, 72] : null;
    },
    hollow: [62, 40, 66]
  }
];

/** Riveted plate under a hazard stripe: the one thing no tool will cut. */
function steelAt(x: number, y: number, su: number, sd: number, sl: number, sr: number): Rgb {
  if (su < 7) {
    if (su < 1) return [255, 240, 170];
    if (su >= 6) return [34, 40, 54];
    return (x + su) % 14 < 7 ? [255, 200, 40] : [40, 42, 52];
  }
  const px = x % 36;
  const py = (y + 9) % 24;
  if (px < 1 || py < 1) return [52, 64, 86];
  if (px < 2 || py < 2) return [206, 222, 238];
  if (px > 34.5 || py > 22.5 || sd < 2 || sr < 2) return [86, 102, 128];
  if (sl < 1) return [206, 222, 238];
  const rx = Math.min(Math.abs(px - 5.5), Math.abs(px - 30.5));
  const ry = Math.min(Math.abs(py - 5.5), Math.abs(py - 18.5));
  const r = rx * rx + ry * ry;
  if (r < 2.4) return [240, 248, 255];
  if (r < 6) return [84, 98, 122];
  const sheen = (px + py * 0.7) % 38;
  const base = sheen > 12 && sheen < 19 ? 1.14 : 1;
  return lit([142, 160, 184], base * (0.97 + hash2(x >> 3, y) * 0.06));
}

/** A tread's boards: upright planks with a lit top, a nail and a dark belly. */
function bridgeAt(x: number, y: number, su: number, sd: number): Rgb {
  if (su < 2) return [255, 226, 150];
  if (sd < 2) return [132, 74, 34];
  const plank = Math.floor(x / 9);
  const fx = x - plank * 9;
  if (fx < 1) return [142, 82, 38];
  if (fx === 4 && su > 4 && su < 7) return [96, 58, 36];
  const tone = 0.92 + hash2(plank, 81) * 0.18;
  return lit([226, 164, 84], tone * (hash2(x, y >> 2) > 0.8 ? 0.92 : 1));
}

const REACH = 5; // cells the side, underside and blade treatments look
const CRUST = 8; // cells under the surface its crust can reach
const DEEP = 22; // cells the ground takes to darken fully

export interface TerrainArt {
  /**
   * Takes a freshly built level: its cells are the authored ground. `under` is
   * a sheet of the same size laid beneath it, for what grows on the ground.
   */
  load(act: number, cells: Uint8Array, under: HTMLCanvasElement): void;
  /** Repaints round whatever changed since the last call. */
  update(cells: Uint8Array): void;
  /** Repaints a box of cells, for a change to the sheet underneath. */
  repaint(x0: number, y0: number, x1: number, y1: number): void;
  draw(ctx: CanvasRenderingContext2D): void;
}

export function createTerrainArt(): TerrainArt {
  const canvas = document.createElement('canvas');
  canvas.width = AW;
  canvas.height = AH;
  const ctx = canvas.getContext('2d');
  const image = ctx ? ctx.createImageData(AW, AH) : null;
  const authored = new Uint8Array(W * H);
  const seen = new Uint8Array(W * H);
  // Solid cells between each cell and the nearest air, per direction.
  const up = new Uint8Array(W * H);
  const down = new Uint8Array(W * H);
  const left = new Uint8Array(W * H);
  const right = new Uint8Array(W * H);
  // How far each authored cell is from open air in any direction, which is
  // what darkens it. Taken once, so digging never re-shades the ground round it.
  const depth = new Float32Array(W * H);
  let sheet: HTMLCanvasElement | null = null;
  let texture: Uint8ClampedArray | null = null;
  let textureAct = -1;
  let surface = SURFACES[0];
  let top = 0; // first row with anything painted in it

  function sound() {
    const at = (x: number, y: number) => (x < 0 || x >= W || y >= H ? DEEP : y < 0 ? 0 : depth[y * W + x]);
    for (let i = 0; i < depth.length; i++) depth[i] = authored[i] === AIR ? 0 : DEEP;
    for (const s of [1, -1]) {
      for (let n = 0; n < depth.length; n++) {
        const i = s > 0 ? n : depth.length - 1 - n;
        if (!depth[i]) continue;
        const x = i % W;
        const y = (i / W) | 0;
        depth[i] = Math.min(depth[i], at(x - s, y) + 1, at(x, y - s) + 1, at(x - s, y - s) + 1.41, at(x + s, y - s) + 1.41);
      }
    }
  }

  function measure(i: number, x: number, y: number) {
    let n = 1;
    while (n < CRUST && y - n >= 0 && seen[i - n * W] !== AIR) n++;
    up[i] = y - n < 0 ? CRUST : n - 1;
    n = 1;
    while (n < REACH && y + n < H && seen[i + n * W] !== AIR) n++;
    down[i] = y + n >= H ? REACH : n - 1;
    n = 1;
    while (n < REACH && x - n >= 0 && seen[i - n] !== AIR) n++;
    left[i] = x - n < 0 ? REACH : n - 1;
    n = 1;
    while (n < REACH && x + n < W && seen[i + n] !== AIR) n++;
    right[i] = x + n >= W ? REACH : n - 1;
  }

  /** The colour of a solid cell's art pixel. `i` may be a neighbour's cell. */
  function solidAt(i: number, x: number, y: number): Rgb {
    const cx = i % W;
    const cy = (i / W) | 0;
    const fx = Math.min(2, Math.max(0, x - cx * ART));
    const fy = Math.min(2, Math.max(0, y - cy * ART));
    const su = up[i] * ART + fy;
    const sd = down[i] * ART + 2 - fy;
    const sl = left[i] * ART + fx;
    const sr = right[i] * ART + 2 - fx;
    const m = seen[i];
    if (m === STEEL) return steelAt(x, y, su, sd, sl, sr);
    if (m === BRIDGE) return bridgeAt(x, y, su, sd);
    const t = texture!;
    const o = (y * AW + x) * 4;
    let c: Rgb = [t[o], t[o + 1], t[o + 2]];
    // Only ground the level was authored with has grown a surface: the floor
    // of a tunnel shows the bare cut.
    const top = i - (up[i] + 1) * W;
    const grown = up[i] < CRUST && (top < 0 || authored[top] === AIR);
    const crust = grown ? surface.crust(x, su) : null;
    if (crust) c = crust;
    else {
      c = lit(c, 1.08 - (Math.min(DEEP, depth[i]) / DEEP) * 0.26);
      if (!grown && su < 2) c = lit(c, 1.35);
    }
    if (sl < 1) c = lit(c, 1.22);
    else if (sr < 2) c = lit(c, 0.74);
    if (sd < 3) c = lit(c, sd < 1 ? 0.55 : 0.76);
    return c;
  }

  function paint(x0: number, y0: number, x1: number, y1: number) {
    if (!ctx || !image || !texture) return;
    x0 = Math.max(0, x0);
    y0 = Math.max(0, y0);
    x1 = Math.min(W, x1);
    y1 = Math.min(H, y1);
    for (let y = Math.max(0, y0 - 1); y < Math.min(H, y1 + 1); y++) {
      for (let x = Math.max(0, x0 - 1); x < Math.min(W, x1 + 1); x++) {
        const i = y * W + x;
        if (seen[i] !== AIR) measure(i, x, y);
      }
    }
    const data = image.data;
    const solid = (x: number, y: number) =>
      seen[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))] !== AIR ? 1 : 0;
    for (let cy = y0; cy < y1; cy++) {
      for (let cx = x0; cx < x1; cx++) {
        const i = cy * W + cx;
        const here = seen[i] !== AIR;
        for (let s = 0; s < ART * ART; s++) {
          const fx = s % ART;
          const fy = (s / ART) | 0;
          const x = cx * ART + fx;
          const y = cy * ART + fy;
          const o = (y * AW + x) * 4;
          // How solid this spot is, blended from the four nearest cells. It
          // crosses a half exactly on a straight cell edge.
          const nx = fx === 1 ? 0 : fx - 1;
          const ny = fy === 1 ? 0 : fy - 1;
          const wx = nx ? 1 / 3 : 0;
          const wy = ny ? 1 / 3 : 0;
          const a = here ? 1 : 0;
          const b = solid(cx + nx, cy);
          const c = solid(cx, cy + ny);
          const d = solid(cx + nx, cy + ny);
          const cover = (a * (1 - wx) + b * wx) * (1 - wy) + (c * (1 - wx) + d * wx) * wy;
          const alpha = Math.min(1, Math.max(0, (cover - 0.5) * 4 + 0.5));

          let back: Rgb | null = null;
          if (alpha < 1) back = behind(i, cx, cy, x, y, fy);
          if (alpha <= 0) {
            if (back) {
              data[o] = back[0];
              data[o + 1] = back[1];
              data[o + 2] = back[2];
              data[o + 3] = 255;
            } else data[o + 3] = 0;
            continue;
          }
          const from = here ? i : c ? i + ny * W : i + nx;
          const f = solidAt(from, x, y);
          const k = back ? alpha : 1;
          const r: Rgb = back ? mix(back, f, k) : f;
          data[o] = r[0];
          data[o + 1] = r[1];
          data[o + 2] = r[2];
          data[o + 3] = back ? 255 : alpha * 255;
        }
      }
    }
    const box = [x0 * ART, y0 * ART, (x1 - x0) * ART, (y1 - y0) * ART] as const;
    ctx.putImageData(image, 0, 0, ...box);
    if (!sheet) return;
    ctx.globalCompositeOperation = 'destination-over';
    ctx.drawImage(sheet, ...box, ...box);
    ctx.globalCompositeOperation = 'source-over';
  }

  /** What an open spot shows: a dug-out back wall, a blade, a root, or sky. */
  function behind(i: number, cx: number, cy: number, x: number, y: number, fy: number): Rgb | null {
    if (authored[i] === EARTH) {
      const t = texture!;
      const o = (y * AW + x) * 4;
      const roof = cy > 0 && seen[i - W] !== AIR && fy < 2 ? 0.7 : 1;
      const wall = cx > 0 && seen[i - 1] !== AIR ? 0.85 : 1;
      const h = surface.hollow;
      const k = roof * wall;
      return [(h[0] + t[o] * 0.16) * k, (h[1] + t[o + 1] * 0.16) * k, (h[2] + t[o + 2] * 0.16) * k];
    }
    for (let n = 1; n <= 2 && cy + n < H; n++) {
      const j = i + n * W;
      if (seen[j] === AIR) continue;
      if (seen[j] === EARTH) return surface.above(x, (n - 1) * ART + 2 - fy);
      break;
    }
    for (let n = 1; n <= REACH && cy - n >= 0; n++) {
      const j = i - n * W;
      if (seen[j] === AIR) {
        if (authored[j] !== AIR) break;
        continue;
      }
      if (seen[j] === EARTH) return surface.below(x, (n - 1) * ART + fy);
      break;
    }
    return null;
  }

  return {
    load(act, cells, under) {
      sheet = under;
      if (act !== textureAct) {
        texture = buildTexture(act);
        textureAct = act;
        surface = SURFACES[act];
      }
      authored.set(cells);
      seen.set(cells);
      sound();
      top = 0;
      while (top < H * W && cells[top] === AIR) top++;
      top = Math.max(0, ((top / W) | 0) - 12);
      paint(0, 0, W, H);
    },
    update(cells) {
      let x0 = W;
      let x1 = -1;
      let y0 = H;
      let y1 = -1;
      for (let i = 0; i < cells.length; i++) {
        if (cells[i] === seen[i]) continue;
        const x = i % W;
        const y = (i / W) | 0;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        seen[i] = cells[i];
      }
      if (x1 < 0) return;
      top = Math.min(top, Math.max(0, y0 - 3));
      paint(x0 - REACH, y0 - REACH, x1 + REACH + 1, y1 + CRUST + 1);
    },
    repaint: paint,
    draw(target) {
      target.drawImage(canvas, 0, top * ART, AW, (H - top) * ART, 0, top, W, H - top);
    }
  };
}
