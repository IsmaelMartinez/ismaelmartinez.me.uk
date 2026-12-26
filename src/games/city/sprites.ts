/**
 * Everything that stands up in Microcity: buildings, trees, wreckage. Each
 * painter draws one tile's worth of scenery into a small offscreen canvas and
 * scene.ts blits the result, so the amount of detail here costs nothing per
 * frame. All variety is `hash01` of the variant number, never a random draw.
 *
 * Painters work in tile units (0-1 on both axes, height in pixels) with the
 * street on the `y = 1` side. `flip` swaps the two axes, which turns the same
 * drawing to face a street on the other visible side of the tile; the light
 * stays where it is because faces are shaded by where they land on screen.
 */
import { faceBandPath, hash01, isoProject, shadeColor, type IsoView } from '../engine';
import type { CityTileType } from './tiles';

export const HALF_W = 20;
export const HALF_H = 10;
/** Sprite box: the tile's back corner sits at (SPRITE_OX, SPRITE_OY). */
export const SPRITE_W = 74;
export const SPRITE_H = 104;
export const SPRITE_OX = 26;
export const SPRITE_OY = 80;
/** Layout and palette rolls per building kind and level. */
export const VARIANTS = 6;

/** 0 spring, 1 summer, 2 autumn, 3 winter. */
export type Season = 0 | 1 | 2 | 3;

type Pt = { x: number; y: number };
interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  z0: number;
  z1: number;
}

const LIGHT_FACE = 1;
const SHADE_FACE = 0.76;
const GLASS = '#8fd0ee';
const GLASS_DEEP = '#4f9fcb';
const SNOW = '#f7fbfe';

/** Overall silhouette height, so floaters, flames and badges clear the roof. */
const TOP_HEIGHT: Partial<Record<CityTileType, number[]>> = {
  res: [0, 16, 22, 32, 48],
  com: [0, 17, 26, 38, 60],
  ind: [0, 15, 23, 38, 46]
};
export function spriteTop(type: CityTileType, level: number): number {
  const byLevel = TOP_HEIGHT[type];
  if (byLevel) return byLevel[Math.min(4, Math.max(0, level))];
  if (type === 'power') return 40;
  if (type === 'school' || type === 'police') return 26;
  if (type === 'firehouse') return 30;
  if (type === 'park' || type === 'tree') return 12;
  return 0;
}

const WALLS = ['#fbe8bf', '#f3a184', '#a6d5ef', '#fdf8ec', '#f8d372', '#b5e0b5'];
const ROOFS = ['#d9653f', '#c04a3d', '#5d7fb0', '#3f9d95', '#a7633c', '#7a5a9a'];
const AWNINGS = ['#e5483f', '#2f9e6a', '#f0952b', '#7d5bc4', '#e0588f', '#2f86cf'];
const LEAVES: string[][] = [
  ['#86d160', '#a5de6c', '#f9bcd3', '#fbd0e0'],
  ['#54b34a', '#6cc24f', '#419c4a', '#7ccb52'],
  ['#ee9a30', '#dd5b32', '#f2c33f', '#c9772c'],
  ['#e9f3f9', '#dcebf4', '#eef6fb', '#e2eff7']
];

export interface Kit {
  g: CanvasRenderingContext2D;
  season: Season;
  pt(x: number, y: number, z?: number): Pt;
}

/** The drawing vocabulary the painters share. */
export function createKit(g: CanvasRenderingContext2D, view: IsoView, flip: boolean, season: Season) {
  const winter = season === 3;
  const pt = (x: number, y: number, z = 0): Pt => {
    const p = flip ? isoProject(view, y, x) : isoProject(view, x, y);
    return { x: p.x, y: p.y - z };
  };
  const poly = (pts: Pt[], fill: string) => {
    g.fillStyle = fill;
    g.beginPath();
    pts.forEach((p, k) => (k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.closePath();
    g.fill();
  };
  const line = (a: Pt, b: Pt, color: string, width = 0.6) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
  };
  const box = (x0: number, y0: number, x1: number, y1: number, z0: number, z1: number): Box => ({
    x0,
    y0,
    x1,
    y1,
    z0,
    z1
  });

  /** A visible face's ground-level edge, screen left to right, and its light. */
  function face(b: Box, side: boolean): { a: Pt; b: Pt; light: number } {
    const edge: [Pt, Pt] = side
      ? [pt(b.x1, b.y1), pt(b.x1, b.y0)]
      : [pt(b.x0, b.y1), pt(b.x1, b.y1)];
    if (flip) edge.reverse();
    return { a: edge[0], b: edge[1], light: side === flip ? LIGHT_FACE : SHADE_FACE };
  }

  /** The shadow a footprint of this height throws, away from the lit side. */
  function shadow(b: Box, strength = 0.2) {
    const k = Math.min(0.75, (b.z1 - b.z0) * 0.024);
    const [x0, y0, x1, y1] = flip ? [b.y0, b.x0, b.y1, b.x1] : [b.x0, b.y0, b.x1, b.y1];
    const s = (x: number, y: number) => isoProject(view, x, y);
    poly(
      [s(x0, y1), s(x1, y1), s(x1 + k, y1 - k), s(x1 + k, y0 - k), s(x0 + k, y0 - k), s(x0, y0)],
      `rgba(28, 52, 92, ${strength})`
    );
  }

  /** A filled quad on a face, between two fractions along it and two heights. */
  function band(b: Box, side: boolean, t0: number, t1: number, z0: number, z1: number, color: string) {
    const f = face(b, side);
    g.fillStyle = f.light === LIGHT_FACE ? color : shadeColor(color, 0.8);
    g.beginPath();
    faceBandPath(g, f.a, f.b, t0, t1, z0, z1);
    g.fill();
  }

  function solid(b: Box, color: string, top?: string) {
    for (const side of [false, true]) {
      const f = face(b, side);
      g.fillStyle = shadeColor(color, f.light);
      g.beginPath();
      faceBandPath(g, f.a, f.b, 0, 1, b.z0, b.z1);
      g.fill();
      if (b.z1 - b.z0 < 3) continue;
      // Sky light above, the street's own shade below, and blue where the sun is not.
      const wash = g.createLinearGradient(0, Math.min(f.a.y, f.b.y) - b.z1, 0, Math.max(f.a.y, f.b.y) - b.z0);
      const lit = f.light === LIGHT_FACE;
      wash.addColorStop(0, lit ? 'rgba(255, 246, 214, 0.2)' : 'rgba(150, 176, 255, 0.12)');
      wash.addColorStop(0.45, lit ? 'rgba(255, 246, 214, 0)' : 'rgba(40, 52, 130, 0.08)');
      wash.addColorStop(1, lit ? 'rgba(48, 40, 96, 0.24)' : 'rgba(26, 30, 92, 0.34)');
      g.fillStyle = wash;
      g.fill();
    }
    const cap = [pt(b.x0, b.y0, b.z1), pt(b.x1, b.y0, b.z1), pt(b.x1, b.y1, b.z1), pt(b.x0, b.y1, b.z1)];
    poly(cap, winter && top !== '' ? SNOW : top || shadeColor(color, 1.1));
    // The near corner catches the light, which is what sells a small box as solid.
    line(pt(b.x1, b.y1, b.z0), pt(b.x1, b.y1, b.z1), 'rgba(255, 255, 255, 0.45)', 0.5);
  }

  /** Flat roof with a parapet: rim in `color`, sunken deck in `deck`. */
  function flatRoof(b: Box, color: string, deck: string, rim = 0.045) {
    poly(
      [pt(b.x0, b.y0, b.z1), pt(b.x1, b.y0, b.z1), pt(b.x1, b.y1, b.z1), pt(b.x0, b.y1, b.z1)],
      shadeColor(color, 1.12)
    );
    const [x0, y0, x1, y1] = [b.x0 + rim, b.y0 + rim, b.x1 - rim, b.y1 - rim];
    poly([pt(x0, y0, b.z1), pt(x1, y0, b.z1), pt(x1, y1, b.z1), pt(x0, y1, b.z1)], winter ? SNOW : deck);
    poly(
      [pt(x0, y1, b.z1), pt(x0, y0, b.z1), pt(x1, y0, b.z1), pt(x1, y0 + 0.05, b.z1), pt(x0 + 0.05, y0 + 0.05, b.z1), pt(x0 + 0.05, y1, b.z1)],
      'rgba(28, 52, 92, 0.18)'
    );
  }

  interface WindowOpts {
    glass?: string;
    frame?: string;
    /** Fraction of the cell a pane fills, across and up. */
    fw?: number;
    fh?: number;
    salt?: number;
    /** Frame width in pixels. */
    rim?: number;
  }
  function windows(b: Box, side: boolean, cols: number, rows: number, z0: number, z1: number, o: WindowOpts = {}) {
    const { glass = GLASS, frame = '#ffffff', fw = 0.5, fh = 0.58, salt = 0, rim = 0.55 } = o;
    const f = face(b, side);
    const dim = f.light === LIGHT_FACE ? 1 : 0.8;
    const cell = 1 / cols;
    const rise = (z1 - z0) / rows;
    const len = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y);
    const m = Math.min(0.12 * cell, rim / len);
    // One path per colour: frames, glass, then the panes catching the sky.
    for (let pass = 0; pass < 3; pass++) {
      g.fillStyle =
        pass === 0 ? shadeColor(frame, dim) : pass === 1 ? shadeColor(glass, dim * 0.92) : shadeColor('#e8f8ff', dim);
      g.beginPath();
      for (let r = 0; r < rows; r++) {
        const lo = z0 + rise * (r + (1 - fh) / 2);
        const hi = lo + rise * fh;
        for (let c = 0; c < cols; c++) {
          const t0 = cell * (c + (1 - fw) / 2);
          const t1 = t0 + cell * fw;
          if (pass === 0) faceBandPath(g, f.a, f.b, t0 - m, t1 + m, lo - rim, hi + rim);
          else if (pass === 1) faceBandPath(g, f.a, f.b, t0, t1, lo, hi);
          else if (hash01(r * 7 + c + (side ? 40 : 0), salt + 3) > 0.62)
            faceBandPath(g, f.a, f.b, t0, (t0 + t1) / 2, (lo + hi) / 2, hi);
        }
      }
      g.fill();
    }
  }

  function door(b: Box, t: number, color: string, h = 4.4, w = 2.6) {
    const f = face(b, false);
    const half = w / Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y) / 2;
    band(b, false, t - half * 1.4, t + half * 1.4, b.z0, b.z0 + h + 0.7, '#ffffff');
    band(b, false, t - half, t + half, b.z0, b.z0 + h, color);
  }

  /** Two-slope roof with its ridge along `axis`; `at` slides the ridge. */
  function gable(b: Box, rise: number, color: string, axis: 'x' | 'y', wall: string, at = 0.5, eave = 0.035) {
    const z = b.z1;
    const slope = (pts: Pt[], light: number) => {
      poly(pts, winter ? shadeColor(SNOW, 0.86 + light * 0.14) : shadeColor(color, light));
    };
    if (axis === 'x') {
      const r = b.y0 + (b.y1 - b.y0) * at;
      const f = face(b, false).light;
      const s = face(b, true).light;
      const [x0, x1, y0, y1] = [b.x0 - eave, b.x1 + eave, b.y0 - eave, b.y1 + eave];
      slope([pt(x0, y0, z), pt(x1, y0, z), pt(x1, r, z + rise), pt(x0, r, z + rise)], 0.8);
      poly([pt(b.x1, b.y1, z), pt(b.x1, b.y0, z), pt(b.x1, r, z + rise)], shadeColor(wall, s));
      slope([pt(x0, y1, z - 0.6), pt(x1, y1, z - 0.6), pt(x1, r, z + rise), pt(x0, r, z + rise)], f * 1.12);
      for (let k = 1; k < 7 && !winter; k++) {
        const q = k / 7;
        const yy = y1 + (r - y1) * q;
        const zz = z - 0.6 + (rise + 0.6) * q;
        line(pt(x0, yy, zz), pt(x1, yy, zz), 'rgba(70, 24, 30, 0.2)', 0.45);
      }
      line(pt(x0, y1, z - 0.6), pt(x1, y1, z - 0.6), shadeColor(color, 0.72 * f), 0.8);
      line(pt(x1, y1, z - 0.6), pt(x1, r, z + rise), shadeColor(color, 0.8), 0.8);
      line(pt(x0, r, z + rise), pt(x1, r, z + rise), winter ? '#ffffff' : shadeColor(color, 1.35), 0.8);
    } else {
      const r = b.x0 + (b.x1 - b.x0) * at;
      const f = face(b, false).light;
      const s = face(b, true).light;
      const [x0, x1, y0, y1] = [b.x0 - eave, b.x1 + eave, b.y0 - eave, b.y1 + eave];
      slope([pt(x0, y0, z), pt(x0, y1, z), pt(r, y1, z + rise), pt(r, y0, z + rise)], 0.95);
      poly([pt(b.x0, b.y1, z), pt(b.x1, b.y1, z), pt(r, b.y1, z + rise)], shadeColor(wall, f));
      slope([pt(x1, y0, z - 0.6), pt(x1, y1, z - 0.6), pt(r, y1, z + rise), pt(r, y0, z + rise)], s * 1.12);
      for (let k = 1; k < 7 && !winter; k++) {
        const q = k / 7;
        const xx = x1 + (r - x1) * q;
        const zz = z - 0.6 + (rise + 0.6) * q;
        line(pt(xx, y0, zz), pt(xx, y1, zz), 'rgba(70, 24, 30, 0.2)', 0.45);
      }
      line(pt(x1, y0, z - 0.6), pt(x1, y1, z - 0.6), shadeColor(color, 0.72 * s), 0.8);
      line(pt(x0, y1, z - 0.6), pt(r, y1, z + rise), shadeColor(color, 0.95), 0.8);
      line(pt(r, y1, z + rise), pt(x1, y1, z - 0.6), shadeColor(color, 0.8), 0.8);
      line(pt(r, y0, z + rise), pt(r, y1, z + rise), winter ? '#ffffff' : shadeColor(color, 1.35), 0.8);
    }
  }

  function hip(b: Box, rise: number, color: string, eave = 0.035) {
    const z = b.z1;
    const [x0, x1, y0, y1] = [b.x0 - eave, b.x1 + eave, b.y0 - eave, b.y1 + eave];
    const apex = pt((x0 + x1) / 2, (y0 + y1) / 2, z + rise);
    const tone = (l: number) => (winter ? shadeColor(SNOW, 0.86 + l * 0.14) : shadeColor(color, l));
    poly([pt(x0, y1, z), pt(x0, y0, z), apex], tone(0.95));
    poly([pt(x0, y0, z), pt(x1, y0, z), apex], tone(0.8));
    poly([pt(x0, y1, z), pt(x1, y1, z), apex], tone(face(b, false).light * 1.12));
    poly([pt(x1, y1, z), pt(x1, y0, z), apex], tone(face(b, true).light * 1.12));
    line(pt(x0, y1, z), pt(x1, y1, z), shadeColor(color, 0.75), 0.8);
    line(pt(x1, y1, z), pt(x1, y0, z), shadeColor(color, 0.65), 0.8);
    line(pt(x1, y1, z), apex, winter ? '#ffffff' : shadeColor(color, 1.35), 0.6);
  }

  /** Upright cylinder: silos, tanks, stacks. `r` is in tile units. */
  function drum(cx: number, cy: number, r: number, z0: number, z1: number, color: string, top?: string) {
    const c = pt(cx, cy);
    const rx = r * HALF_W * Math.SQRT2;
    const ry = rx / 2;
    const slab = (from: number, to: number, fill: string) => {
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(c.x + rx * from, c.y - z1);
      g.lineTo(c.x + rx * to, c.y - z1);
      g.lineTo(c.x + rx * to, c.y - z0 + ry * Math.sqrt(1 - to * to));
      g.quadraticCurveTo(c.x + (rx * (from + to)) / 2, c.y - z0 + ry * 1.04 * Math.sqrt(1 - ((from + to) / 2) ** 2), c.x + rx * from, c.y - z0 + ry * Math.sqrt(1 - from * from));
      g.closePath();
      g.fill();
    };
    slab(-1, -0.55, shadeColor(color, 0.95));
    slab(-0.55, 0.05, shadeColor(color, 1.1));
    slab(0.05, 0.6, shadeColor(color, 0.86));
    slab(0.6, 1, shadeColor(color, 0.7));
    g.fillStyle = winter ? SNOW : (top ?? shadeColor(color, 1.2));
    g.beginPath();
    g.ellipse(c.x, c.y - z1, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  }

  /** Ring painted round a drum between two heights. */
  function ring(cx: number, cy: number, r: number, z0: number, z1: number, color: string) {
    const c = pt(cx, cy);
    const rx = r * HALF_W * Math.SQRT2;
    const ry = rx / 2;
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(c.x, c.y - z0, rx, ry, 0, 0, Math.PI);
    g.ellipse(c.x, c.y - z1, rx, ry, 0, Math.PI, 0, true);
    g.closePath();
    g.fill();
  }

  function chimney(x: number, y: number, z0: number, z1: number) {
    const b = box(x, y, x + 0.09, y + 0.09, z0, z1);
    solid(b, '#b5583f', '#5d3a30');
    solid(box(x - 0.015, y - 0.015, x + 0.105, y + 0.105, z1, z1 + 1), '#e9ddc8', '#6a4a3c');
  }

  /** A clump of leaves: a round of shade, a round of colour, and the leaves
   *  themselves picked out along the sunny side. */
  function blob(x: number, y: number, r: number, color: string) {
    if (r > 1.6) {
      const salt = Math.round(x * 7 + y * 13);
      const spray = (tone: string, n: number, from: number, wide: number, at: number, size: number) => {
        g.fillStyle = tone;
        g.beginPath();
        for (let k = 0; k < n; k++) {
          const a = from + (hash01(k, salt) - 0.5) * wide;
          const d = r * (at + hash01(k, salt + 1) * (1.04 - at));
          const px = x + Math.cos(a) * d;
          const py = y + Math.sin(a) * d;
          const q = size * (0.7 + hash01(k, salt + 2) * 0.6);
          g.moveTo(px + q, py);
          g.arc(px, py, q, 0, Math.PI * 2);
        }
        g.fill();
      };
      const leaf = Math.max(0.45, r * 0.2);
      spray(shadeColor(color, 0.62), 16, 0.8, Math.PI * 2, 0.86, leaf);
      g.fillStyle = shadeColor(color, 0.68);
      g.beginPath();
      g.arc(x, y, r * 0.96, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = shadeColor(color, 0.86);
      g.beginPath();
      g.arc(x - r * 0.14, y - r * 0.16, r * 0.8, 0, Math.PI * 2);
      g.fill();
      spray(shadeColor(color, 0.98), 15, -2.4, 3.6, 0.3, leaf);
      spray(shadeColor(color, 1.16), 10, -2.3, 2.1, 0.45, leaf * 0.85);
      spray(winter ? '#ffffff' : shadeColor(color, 1.36), 5, -2.3, 1.3, 0.6, leaf * 0.7);
      return;
    }
    g.fillStyle = shadeColor(color, 0.74);
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = color;
    g.beginPath();
    g.arc(x - r * 0.16, y - r * 0.18, r * 0.82, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.32)';
    g.beginPath();
    g.arc(x - r * 0.34, y - r * 0.4, r * 0.36, 0, Math.PI * 2);
    g.fill();
  }

  /** Broadleaf or conifer; `size` is roughly the height in pixels. */
  function tree(x: number, y: number, size: number, salt: number, conifer = false) {
    const c = pt(x, y);
    g.fillStyle = 'rgba(28, 52, 92, 0.22)';
    g.beginPath();
    g.ellipse(c.x + size * 0.24, c.y - size * 0.04, size * 0.42, size * 0.18, -0.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#7d5236';
    g.fillRect(c.x - 0.7, c.y - size * 0.4, 1.4, size * 0.4);
    if (conifer) {
      const base = winter ? '#3f8a6c' : ['#3f9d5b', '#2f8a53', '#4aa65a'][Math.floor(hash01(salt, 5) * 3)];
      const tiers = 5;
      for (let k = 0; k < tiers; k++) {
        const u = k / tiers;
        const w = size * (0.33 - u * 0.26);
        const y0 = c.y - size * (0.16 + u * 0.78);
        const y1 = y0 - size * 0.3;
        const droop = size * 0.045;
        const hem = (n: number) => y0 + (n % 2 ? -droop * 0.5 : droop) - Math.abs(n - 3) * droop * 0.3;
        poly([{ x: c.x, y: y1 }, ...[0, 1, 2, 3].map(n => ({ x: c.x - w + (w * n) / 3, y: hem(n) }))], shadeColor(base, 0.92 + u * 0.24));
        poly([{ x: c.x, y: y1 }, ...[3, 4, 5, 6].map(n => ({ x: c.x - w + (w * n) / 3, y: hem(n) }))], shadeColor(base, 0.6 + u * 0.14));
        line({ x: c.x, y: y1 + size * 0.04 }, { x: c.x - w * 0.62, y: y0 - droop * 0.4 }, winter ? SNOW : shadeColor(base, 1.36), winter ? size * 0.09 : 0.5);
        if (winter) line({ x: c.x, y: y1 + size * 0.05 }, { x: c.x + w * 0.5, y: y0 - droop * 0.6 }, '#c9dcec', size * 0.06);
      }
      return;
    }
    const color = LEAVES[season][Math.floor(hash01(salt, 6) * 4)];
    if (winter) {
      g.strokeStyle = '#8a6347';
      g.lineWidth = 0.8;
      g.beginPath();
      for (const a of [-0.9, -0.35, 0.3, 0.85]) {
        g.moveTo(c.x, c.y - size * 0.38);
        g.lineTo(c.x + Math.sin(a) * size * 0.36, c.y - size * 0.38 - Math.cos(a) * size * 0.46);
      }
      g.stroke();
      blob(c.x - size * 0.18, c.y - size * 0.72, size * 0.17, color);
      blob(c.x + size * 0.18, c.y - size * 0.68, size * 0.16, color);
      blob(c.x, c.y - size * 0.88, size * 0.17, color);
      return;
    }
    blob(c.x + size * 0.19, c.y - size * 0.5, size * 0.24, shadeColor(color, 0.92));
    blob(c.x - size * 0.2, c.y - size * 0.54, size * 0.23, color);
    blob(c.x + size * 0.02, c.y - size * 0.76, size * 0.27, color);
    blob(c.x - size * 0.04, c.y - size * 0.5, size * 0.19, color);
  }

  function bush(x: number, y: number, r: number, salt: number) {
    const c = pt(x, y);
    const color = winter ? '#dcebf4' : LEAVES[season === 0 ? 1 : season][Math.floor(hash01(salt, 7) * 4)];
    blob(c.x, c.y - r * 0.7, r, color);
  }

  function flowers(x0: number, y0: number, x1: number, y1: number, n: number, salt: number) {
    if (winter) return;
    for (let k = 0; k < n; k++) {
      const c = pt(x0 + (x1 - x0) * hash01(k, salt), y0 + (y1 - y0) * hash01(k, salt + 1));
      g.fillStyle = '#4c9a44';
      g.fillRect(c.x - 0.7, c.y - 0.4, 1.4, 0.9);
      g.fillStyle = ['#ff6f91', '#ffd84d', '#ffffff', '#c58af9'][Math.floor(hash01(k, salt + 2) * 4)];
      g.fillRect(c.x - 0.6, c.y - 1.3, 1.2, 1.2);
    }
  }

  /** Low rail with posts between two points: garden fence, balustrade. */
  function fence(x0: number, y0: number, x1: number, y1: number, h: number, color: string, posts = 5, z = 0) {
    const a = pt(x0, y0, z);
    const b = pt(x1, y1, z);
    g.strokeStyle = color;
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(a.x, a.y - h);
    g.lineTo(b.x, b.y - h);
    for (let k = 0; k <= posts; k++) {
      const x = a.x + ((b.x - a.x) * k) / posts;
      const y = a.y + ((b.y - a.y) * k) / posts;
      g.moveTo(x, y);
      g.lineTo(x, y - h - 0.5);
    }
    g.stroke();
  }

  /** Small parked vehicle, axis-aligned. */
  function vehicle(x: number, y: number, color: string, along: 'x' | 'y', len = 0.22, h = 2.6) {
    const w = 0.12;
    const [dx, dy] = along === 'x' ? [len, w] : [w, len];
    const b = box(x, y, x + dx, y + dy, 0.7, h);
    shadow(box(x, y, x + dx, y + dy, 0, 3), 0.25);
    solid(b, color, shadeColor(color, 1.12));
    const cab = along === 'x' ? box(x + dx * 0.25, y + 0.015, x + dx * 0.75, y + dy - 0.015, h, h + 1.6) : box(x + 0.015, y + dy * 0.25, x + dx - 0.015, y + dy * 0.75, h, h + 1.6);
    solid(cab, '#7cc0e2', shadeColor(color, 1.2));
  }

  /** Striped awning hung off the front face. */
  function awning(b: Box, t0: number, t1: number, z: number, color: string, depth = 0.13) {
    const n = 6;
    for (let k = 0; k < n; k++) {
      const a0 = b.x0 + (b.x1 - b.x0) * (t0 + ((t1 - t0) * k) / n);
      const a1 = b.x0 + (b.x1 - b.x0) * (t0 + ((t1 - t0) * (k + 1)) / n);
      const c = k % 2 ? '#ffffff' : color;
      const f = face(b, false).light;
      poly([pt(a0, b.y1, z), pt(a1, b.y1, z), pt(a1, b.y1 + depth, z - 2.2), pt(a0, b.y1 + depth, z - 2.2)], shadeColor(c, f * 1.02));
      poly([pt(a0, b.y1 + depth, z - 2.2), pt(a1, b.y1 + depth, z - 2.2), pt(a1, b.y1 + depth, z - 3.1), pt(a0, b.y1 + depth, z - 3.1)], shadeColor(c, f * 0.84));
    }
  }

  return { g, season, winter, pt, poly, line, box, face, shadow, band, solid, flatRoof, windows, door, gable, hip, drum, ring, chimney, blob, tree, bush, flowers, fence, vehicle, awning };
}

type Painter = ReturnType<typeof createKit>;

const pick = <T>(list: T[], v: number, salt: number): T => list[Math.floor(hash01(v, salt) * list.length)];
/** Consecutive variants never share this pick, which `pick` cannot promise. */
const cycle = <T>(list: T[], v: number, offset = 0): T => list[(v + offset) % list.length];

// --- Homes ---

function res1(k: Painter, v: number) {
  const wall = cycle(WALLS, v);
  const roof = cycle(ROOFS, v, v % 2);
  const plan = v % 3;
  k.tree(0.16, 0.2, 10, v + 11, v % 2 === 0);
  if (plan === 0) {
    const b = k.box(0.26, 0.24, 0.8, 0.62, 0, 7);
    k.shadow(b);
    k.solid(b, wall);
    k.windows(b, false, 3, 1, 1.6, 6.4, { fw: 0.42 });
    k.windows(b, true, 1, 1, 1.6, 6.6, { fw: 0.4 });
    k.door(b, 0.5, shadeColor(roof, 0.85));
    k.chimney(0.36, 0.3, 9, 15);
    k.gable(b, 7, roof, 'x', wall);
  } else if (plan === 1) {
    const b = k.box(0.28, 0.2, 0.7, 0.66, 0, 7);
    k.shadow(b);
    k.solid(b, wall);
    k.door(b, 0.32, '#3d7fbf');
    k.band(b, false, 0.56, 0.86, 2, 5.4, '#ffffff');
    k.band(b, false, 0.61, 0.81, 2.6, 4.9, GLASS);
    k.windows(b, true, 2, 1, 1.6, 6.4, { fw: 0.42 });
    k.gable(b, 8, roof, 'y', wall);
    k.band(b, false, 0.44, 0.56, 8, 11, GLASS_DEEP);
    const porch = k.box(0.28, 0.66, 0.5, 0.74, 5, 5.8);
    k.solid(porch, roof);
  } else {
    const b = k.box(0.18, 0.22, 0.62, 0.66, 0, 6.5);
    const garage = k.box(0.62, 0.34, 0.88, 0.66, 0, 5);
    k.shadow(b);
    k.shadow(garage);
    k.solid(b, wall);
    k.windows(b, false, 3, 1, 1.4, 6, { fw: 0.42 });
    k.door(b, 0.5, '#c4553f');
    k.hip(b, 7, roof);
    k.solid(garage, shadeColor(wall, 1.04), shadeColor(roof, 1.05));
    k.band(garage, false, 0.18, 0.82, 0, 3.8, '#ffffff');
    k.band(garage, false, 0.18, 0.82, 1.2, 1.6, '#c9d4dc');
    k.band(garage, false, 0.18, 0.82, 2.5, 2.9, '#c9d4dc');
  }
  k.flowers(0.1, 0.76, 0.44, 0.9, 5, v + 21);
  k.bush(0.84, 0.78, 2.2, v + 3);
  k.fence(0.05, 0.97, 0.42, 0.97, 1.9, '#ffffff');
  k.fence(0.6, 0.97, 0.97, 0.97, 1.9, '#ffffff');
}

function res2(k: Painter, v: number) {
  const wall = cycle(WALLS, v, 2);
  const roof = cycle(ROOFS, v, 1);
  const plan = v % 3;
  if (plan === 0) {
    // A big family house with a wing and a dormer.
    k.tree(0.14, 0.24, 12, v + 5);
    const main = k.box(0.26, 0.16, 0.72, 0.62, 0, 13);
    const wing = k.box(0.44, 0.62, 0.72, 0.84, 0, 8);
    k.shadow(main);
    k.solid(main, wall);
    k.windows(main, false, 3, 2, 0.8, 12.4, { fw: 0.42 });
    k.windows(main, true, 2, 2, 0.8, 12.4, { fw: 0.42 });
    k.chimney(0.34, 0.24, 16, 22);
    k.gable(main, 7, roof, 'x', wall);
    k.solid(wing, shadeColor(wall, 1.05));
    k.door(wing, 0.5, '#3d7fbf', 4.8);
    k.windows(wing, true, 1, 1, 1.6, 7.2, { fw: 0.5 });
    k.gable(wing, 5, roof, 'y', shadeColor(wall, 1.05));
    k.bush(0.84, 0.86, 2.4, v);
    k.bush(0.3, 0.84, 2.2, v + 1);
  } else if (plan === 1) {
    // Terrace of three narrow houses, each its own colour.
    k.shadow(k.box(0.12, 0.2, 0.9, 0.7, 0, 13));
    for (let h = 0; h < 3; h++) {
      const x = 0.12 + h * 0.26;
      const w = cycle(WALLS, v + h, 1);
      const b = k.box(x, 0.2, x + 0.26, 0.7, 0, 12 + ((h + v) % 2) * 1.6);
      k.solid(b, w);
      k.windows(b, false, 1, 2, 5.4, b.z1, { fw: 0.46, fh: 0.62 });
      k.door(b, 0.5, cycle(['#c4553f', '#3d7fbf', '#2f8a6a'], h + v), 4.2, 2.2);
      if (h === 2) k.windows(b, true, 2, 2, 1, 12, { fw: 0.36 });
      k.gable(b, 6, cycle(ROOFS, v + h), 'y', w, 0.5, 0.02);
    }
    for (const x of [0.2, 0.46, 0.72]) k.bush(x + 0.1, 0.84, 1.7, v + x * 10);
    k.fence(0.08, 0.96, 0.94, 0.96, 1.8, '#5b6b7c', 9);
  } else {
    // Villa: hipped roof, bay, pool in the garden.
    const main = k.box(0.14, 0.16, 0.62, 0.7, 0, 12.5);
    k.shadow(main);
    k.solid(main, wall);
    k.windows(main, false, 3, 2, 0.8, 12, { fw: 0.42 });
    k.windows(main, true, 2, 2, 0.8, 12, { fw: 0.42 });
    k.door(main, 0.5, shadeColor(roof, 0.8), 4.8);
    k.hip(main, 8, roof);
    const deck = k.box(0.68, 0.3, 0.94, 0.78, 0, 0.8);
    k.solid(deck, '#f1e2c4', '#f1e2c4');
    k.poly([k.pt(0.72, 0.36, 0.8), k.pt(0.9, 0.36, 0.8), k.pt(0.9, 0.7, 0.8), k.pt(0.72, 0.7, 0.8)], k.winter ? '#d9eef8' : '#35bfe3');
    k.line(k.pt(0.76, 0.42, 0.8), k.pt(0.76, 0.62, 0.8), 'rgba(255, 255, 255, 0.8)', 0.7);
    k.tree(0.88, 0.18, 10, v + 31, true);
    k.flowers(0.14, 0.78, 0.6, 0.92, 7, v + 9);
  }
}

// Homes stay warm all the way up, offices stay glass and works stay brick and
// tin, so a grown district still says what it is with no icon over it.
const BRICKS = ['#df7350', '#f0c25a', '#f0977f', '#e9a45f', '#d9685f', '#f3cf86'];

function balconies(k: Painter, b: ReturnType<Painter['box']>, side: boolean, rows: number, z0: number, z1: number, t0: number, t1: number, color: string) {
  const rise = (z1 - z0) / rows;
  for (let r = 0; r < rows; r++) {
    const z = z0 + rise * r + 0.8;
    k.band(b, side, t0 - 0.02, t1 + 0.02, z - 0.7, z, 'rgb(120, 130, 145)');
    k.band(b, side, t0, t1, z, z + 1.9, color);
    if (!k.winter) k.band(b, side, t0 + 0.02, (t0 + t1) / 2, z + 1.5, z + 2.5, '#5cb84f');
  }
}

function res3(k: Painter, v: number) {
  const wall = cycle(BRICKS, v);
  const plan = v % 3;
  k.bush(0.08, 0.94, 2.2, v);
  if (plan === 0) {
    const b = k.box(0.12, 0.14, 0.86, 0.82, 0, 26);
    k.shadow(b);
    k.solid(b, wall);
    k.band(b, false, 0, 1, 0, 5.4, '#fdf6e6');
    k.band(b, true, 0, 1, 0, 5.4, '#fdf6e6');
    k.windows(b, false, 5, 4, 5.8, 25.4, { rim: 0.3, fw: 0.46 });
    k.windows(b, true, 5, 4, 5.8, 25.4, { rim: 0.3, fw: 0.46, salt: 2 });
    balconies(k, b, false, 4, 5.8, 25.4, 0.4, 0.6, '#ffffff');
    balconies(k, b, true, 4, 5.8, 25.4, 0.4, 0.6, '#ffffff');
    k.door(b, 0.5, '#3d6f9f', 4.6, 3.6);
    k.flatRoof(b, wall, '#d9b79a');
    // Roof garden: beds, a pergola and a couple of trees.
    k.poly([k.pt(0.2, 0.5, 26), k.pt(0.5, 0.5, 26), k.pt(0.5, 0.74, 26), k.pt(0.2, 0.74, 26)], k.winter ? '#e9f3f9' : '#7fcb5c');
    for (const [x, y] of [[0.28, 0.58], [0.42, 0.66]]) {
      const c = k.pt(x, y, 26);
      k.blob(c.x, c.y - 2.2, 2.3, LEAVES[k.season][v % 4]);
    }
    k.solid(k.box(0.6, 0.24, 0.78, 0.42, 26, 30), '#eef1f4');
  } else if (plan === 1) {
    // Mansard block, like an old boulevard.
    const b = k.box(0.12, 0.14, 0.86, 0.84, 0, 21);
    k.shadow(k.box(0.12, 0.14, 0.86, 0.84, 0, 27));
    k.solid(b, wall);
    k.windows(b, false, 5, 3, 5, 20.6, { rim: 0.3, fw: 0.38, fh: 0.7 });
    k.windows(b, true, 5, 3, 5, 20.6, { rim: 0.3, fw: 0.38, fh: 0.7, salt: 4 });
    for (const z of [5, 10.2, 15.4, 20.4]) {
      k.band(b, false, 0, 1, z - 0.4, z + 0.4, '#fff8e8');
      k.band(b, true, 0, 1, z - 0.4, z + 0.4, '#fff8e8');
    }
    k.windows(b, false, 4, 1, 0.4, 4.8, { rim: 0.3, fw: 0.66, fh: 0.8, frame: '#a4493a' });
    k.door(b, 0.5, '#5a3a2a', 4.4, 3);
    const roof = cycle(['#5d7fb0', '#6a8f8a', '#80659c'], v);
    const lo = 21;
    const hi = 27;
    const i = 0.1;
    const tone = (l: number) => (k.winter ? shadeColor(SNOW, 0.86 + l * 0.14) : shadeColor(roof, l));
    k.poly([k.pt(b.x0, b.y1, lo), k.pt(b.x1, b.y1, lo), k.pt(b.x1 - i, b.y1 - i, hi), k.pt(b.x0 + i, b.y1 - i, hi)], tone(k.face(b, false).light * 1.1));
    k.poly([k.pt(b.x1, b.y1, lo), k.pt(b.x1, b.y0, lo), k.pt(b.x1 - i, b.y0 + i, hi), k.pt(b.x1 - i, b.y1 - i, hi)], tone(k.face(b, true).light * 1.1));
    k.poly([k.pt(b.x0 + i, b.y0 + i, hi), k.pt(b.x1 - i, b.y0 + i, hi), k.pt(b.x1 - i, b.y1 - i, hi), k.pt(b.x0 + i, b.y1 - i, hi)], tone(1.25));
    const dormers = k.box(b.x0 + 0.04, b.y0 + 0.04, b.x1 - 0.04, b.y1 - 0.04, 21, 27);
    k.windows(dormers, false, 3, 1, 21.8, 26.4, { rim: 0.3, fw: 0.32, fh: 0.8 });
    k.windows(dormers, true, 3, 1, 21.8, 26.4, { rim: 0.3, fw: 0.32, fh: 0.8 });
    k.chimney(0.3, 0.3, 27, 31);
    k.chimney(0.62, 0.3, 27, 31);
  } else {
    // Two stepped blocks with a planted terrace between them.
    const back = k.box(0.12, 0.12, 0.88, 0.5, 0, 28);
    const front = k.box(0.12, 0.5, 0.88, 0.86, 0, 15);
    const second = cycle(BRICKS, v, 3);
    k.shadow(back);
    k.solid(back, wall);
    k.windows(back, false, 5, 2, 15.6, 27.4, { rim: 0.3, fw: 0.5 });
    k.windows(back, true, 3, 5, 0.6, 27.4, { rim: 0.3, fw: 0.46 });
    balconies(k, back, false, 2, 15.6, 27.4, 0.02, 0.2, '#ffffff');
    k.flatRoof(back, wall, '#d9b79a');
    k.solid(k.box(0.3, 0.2, 0.46, 0.34, 28, 31.5), '#eef1f4');
    k.solid(front, second);
    k.windows(front, false, 5, 3, 0.8, 14.6, { rim: 0.3, fw: 0.5, salt: 5 });
    k.windows(front, true, 3, 3, 0.8, 14.6, { rim: 0.3, fw: 0.46 });
    balconies(k, front, false, 2, 5.4, 14.6, 0.4, 0.6, '#ffffff');
    k.door(front, 0.5, '#2f7a6a', 4.4, 3.4);
    k.flatRoof(front, second, k.winter ? SNOW : '#86cf62');
    for (const [x, y] of [[0.26, 0.68], [0.5, 0.66], [0.74, 0.7]]) {
      const c = k.pt(x, y, 15);
      k.blob(c.x, c.y - 1.8, 2, LEAVES[k.season][(v + Math.round(x * 10)) % 4]);
    }
  }
}

function res4(k: Painter, v: number) {
  const wall = cycle(BRICKS, v, 1);
  const plan = v % 2;
  if (plan === 0) {
    const pod = k.box(0.1, 0.1, 0.9, 0.9, 0, 8);
    const b = k.box(0.2, 0.18, 0.8, 0.78, 8, 41);
    k.shadow(k.box(0.12, 0.12, 0.86, 0.86, 0, 38), 0.18);
    k.solid(pod, '#fdf4e2');
    k.windows(pod, false, 5, 1, 0.6, 7.4, { rim: 0.3, fw: 0.64, fh: 0.74 });
    k.windows(pod, true, 5, 1, 0.6, 7.4, { rim: 0.3, fw: 0.64, fh: 0.74 });
    k.door(pod, 0.5, '#c4553f', 5, 3.6);
    k.flatRoof(pod, '#fdf4e2', k.winter ? SNOW : '#86cf62');
    k.solid(b, wall);
    k.windows(b, false, 4, 7, 8.6, 40.4, { rim: 0.3, fw: 0.56 });
    k.windows(b, true, 4, 7, 8.6, 40.4, { rim: 0.3, fw: 0.56, salt: 8 });
    balconies(k, b, false, 7, 8.6, 40.4, 0.02, 0.23, '#ffffff');
    balconies(k, b, true, 7, 8.6, 40.4, 0.77, 0.98, '#ffffff');
    k.flatRoof(b, wall, '#d9b79a');
    const pent = k.box(0.32, 0.28, 0.66, 0.6, 41, 46);
    k.solid(pent, '#ffffff');
    k.windows(pent, false, 3, 1, 41.4, 45.6, { rim: 0.3, fw: 0.7, fh: 0.7 });
    k.windows(pent, true, 3, 1, 41.4, 45.6, { rim: 0.3, fw: 0.7, fh: 0.7 });
    for (const [x, y] of [[0.28, 0.7], [0.72, 0.68]]) {
      const c = k.pt(x, y, 41);
      k.blob(c.x, c.y - 1.8, 2, LEAVES[k.season][v % 4]);
    }
    k.bush(0.15, 0.94, 1.8, v);
    k.bush(0.86, 0.94, 1.8, v + 2);
  } else {
    // Twin towers with a bridge across the gap.
    const second = cycle(BRICKS, v, 4);
    const a = k.box(0.1, 0.14, 0.48, 0.7, 0, 45);
    const b = k.box(0.56, 0.3, 0.92, 0.86, 0, 35);
    k.shadow(a, 0.18);
    k.solid(a, wall);
    k.windows(a, false, 3, 9, 0.8, 44.4, { rim: 0.3, fw: 0.56 });
    k.windows(a, true, 4, 9, 0.8, 44.4, { rim: 0.3, fw: 0.5, salt: 6 });
    balconies(k, a, false, 8, 5.6, 44.4, 0.34, 0.66, '#ffffff');
    k.door(a, 0.5, '#2f7a6a', 4.4, 3);
    k.flatRoof(a, wall, '#d9b79a');
    k.solid(k.box(0.2, 0.26, 0.36, 0.42, 45, 48), '#eef1f4');
    k.solid(k.box(0.48, 0.42, 0.56, 0.54, 24, 28), '#8fd0ee');
    k.shadow(b, 0.14);
    k.solid(b, second);
    k.windows(b, false, 3, 7, 0.8, 34.4, { rim: 0.3, fw: 0.56, salt: 9 });
    k.windows(b, true, 4, 7, 0.8, 34.4, { rim: 0.3, fw: 0.5, salt: 2 });
    balconies(k, b, true, 6, 5.6, 34.4, 0.36, 0.64, '#ffffff');
    k.door(b, 0.5, '#c4553f', 4.4, 3);
    k.flatRoof(b, second, k.winter ? SNOW : '#86cf62');
    const c = k.pt(0.74, 0.62, 35);
    k.blob(c.x, c.y - 1.8, 2.2, LEAVES[k.season][v % 4]);
    k.tree(0.28, 0.88, 8, v);
  }
}

// --- Shops and offices ---

/** Big glazed street front with goods in the window. */
function shopfront(k: Painter, b: ReturnType<Painter['box']>, trim: string, h: number, salt: number) {
  k.band(b, false, 0.06, 0.94, 0.4, h, trim);
  k.band(b, false, 0.1, 0.62, 1.2, h - 0.6, '#c8eefb');
  k.band(b, false, 0.68, 0.9, 0.4, h - 0.6, '#5b8fb0');
  k.band(b, false, 0.71, 0.87, 0.9, h - 1.1, '#a9def3');
  for (let n = 0; n < 4; n++) {
    const t = 0.14 + n * 0.12;
    k.band(b, false, t, t + 0.08, 1.2, 2.2 + hash01(n, salt) * 1.4, pick(['#ff7f66', '#ffcf4a', '#6fc06a', '#b583e6'], n, salt));
  }
}

function com1(k: Painter, v: number) {
  const wall = cycle(['#fff4dc', '#cfe8f6', '#ffe0cf', '#e9e2f7', '#d8f0dc', '#fdeaa8'], v);
  const awn = cycle(AWNINGS, v);
  const b = k.box(0.14, 0.16, 0.86, 0.72, 0, 10);
  k.shadow(b);
  k.solid(b, wall);
  shopfront(k, b, shadeColor(awn, 0.8), 6, v);
  k.windows(b, true, 3, 1, 1, 7.4, { fw: 0.6, fh: 0.7 });
  k.band(b, true, 0, 1, 8.4, 10, awn);
  k.band(b, false, 0, 1, 7.6, 10, awn);
  k.band(b, false, 0.2, 0.62, 8.3, 9.3, '#ffffff');
  k.flatRoof(b, wall, '#d5dbe2');
  k.awning(b, 0.02, 0.98, 7.2, awn);
  if (v % 3 === 0) {
    // Rooftop ring sign: a bakery, by the look of it.
    const c = k.pt(0.5, 0.44, 10);
    k.line({ x: c.x - 2.4, y: c.y }, { x: c.x - 2.4, y: c.y - 3 }, '#8391a1', 0.9);
    k.line({ x: c.x + 2.4, y: c.y }, { x: c.x + 2.4, y: c.y - 3 }, '#8391a1', 0.9);
    k.g.lineWidth = 2.6;
    k.g.strokeStyle = '#d98d45';
    k.g.beginPath();
    k.g.arc(c.x, c.y - 5.6, 3.1, 0, Math.PI * 2);
    k.g.stroke();
    k.g.lineWidth = 1.5;
    k.g.strokeStyle = '#ff9ec4';
    k.g.stroke();
  } else if (v % 3 === 1) {
    k.solid(k.box(0.24, 0.26, 0.44, 0.42, 10, 13), '#eef2f6');
    k.drum(0.66, 0.36, 0.07, 10, 13.4, '#c9d3dc');
  } else {
    // A cup on the roof, with the handle on the shaded side.
    const c = k.pt(0.5, 0.44, 10);
    k.g.strokeStyle = '#ffffff';
    k.g.lineWidth = 1.2;
    k.g.beginPath();
    k.g.arc(c.x + 3.6, c.y - 3.6, 1.6, 0, Math.PI * 2);
    k.g.stroke();
    k.poly([{ x: c.x - 3.4, y: c.y - 6 }, { x: c.x + 3.4, y: c.y - 6 }, { x: c.x + 2.4, y: c.y - 0.6 }, { x: c.x - 2.4, y: c.y - 0.6 }], awn);
    k.g.fillStyle = '#6b4128';
    k.g.beginPath();
    k.g.ellipse(c.x, c.y - 6, 3.4, 1.4, 0, 0, Math.PI * 2);
    k.g.fill();
  }
  // Pavement tables under parasols, or crates of produce.
  if (v % 2) {
    for (const x of [0.24, 0.58]) {
      const c = k.pt(x, 0.93);
      k.line(c, { x: c.x, y: c.y - 5 }, '#7d8894', 0.7);
      k.poly([{ x: c.x - 3.4, y: c.y - 3.8 }, { x: c.x, y: c.y - 6.6 }, { x: c.x, y: c.y - 3 }], awn);
      k.poly([{ x: c.x + 3.4, y: c.y - 3.8 }, { x: c.x, y: c.y - 6.6 }, { x: c.x, y: c.y - 3 }], '#ffffff');
    }
  } else {
    for (let n = 0; n < 3; n++) {
      const x = 0.18 + n * 0.12;
      k.solid(k.box(x, 0.88, x + 0.09, 0.95, 0, 1.6), '#c98f55', pick(['#ff6b4f', '#ffd24a', '#79c95c'], n + v, 4));
    }
  }
}

function com2(k: Painter, v: number) {
  const wall = cycle(['#7db8ea', '#ffd9c2', '#b7a5e6', '#8fd6cf', '#ffe59a', '#f7b3c2'], v);
  const accent = cycle(AWNINGS, v, 3);
  const b = k.box(0.1, 0.12, 0.88, 0.78, 0, 18);
  k.shadow(b);
  k.solid(b, wall);
  shopfront(k, b, '#ffffff', 6.4, v + 9);
  k.windows(b, false, 5, 2, 8, 17.4, { fw: 0.62, fh: 0.64 });
  k.windows(b, true, 4, 1, 0.6, 7, { fw: 0.7, fh: 0.76 });
  k.windows(b, true, 4, 2, 8, 17.4, { fw: 0.56, fh: 0.64, salt: 3 });
  k.band(b, false, 0, 1, 17, 18, '#ffffff');
  k.band(b, true, 0, 1, 17, 18, '#ffffff');
  k.flatRoof(b, '#ffffff', '#cdd6df');
  k.awning(b, 0.02, 0.98, 7.8, accent, 0.11);
  if (v % 3 === 0) {
    // Billboard on legs: a sunrise and a line of nothing in particular.
    const sign = k.box(0.22, 0.5, 0.76, 0.56, 20, 27);
    for (const x of [0.3, 0.68]) k.line(k.pt(x, 0.55, 18), k.pt(x, 0.55, 21), '#6b7785', 0.9);
    k.solid(sign, '#ffffff');
    k.band(sign, false, 0.05, 0.95, 20.7, 26.3, accent);
    k.band(sign, false, 0.12, 0.5, 23.6, 25, '#ffffff');
    k.band(sign, false, 0.12, 0.72, 21.8, 22.6, 'rgb(255, 235, 190)');
  } else if (v % 3 === 1) {
    // Picture house: a fin sign up the front corner and a lit marquee.
    const fin = k.box(0.12, 0.78, 0.18, 0.9, 8, 25);
    k.solid(fin, accent);
    k.band(fin, true, 0.25, 0.75, 9.5, 23.5, '#fff2a8');
    const canopy = k.box(0.3, 0.78, 0.82, 0.93, 7, 9.6);
    k.solid(canopy, '#fff8e0');
    k.band(canopy, false, 0.05, 0.95, 7.5, 9, '#ffcf4a');
  } else {
    k.solid(k.box(0.2, 0.22, 0.44, 0.44, 18, 22), '#eef2f6');
    k.drum(0.64, 0.34, 0.08, 18, 22, '#c9d3dc');
    k.solid(k.box(0.52, 0.56, 0.76, 0.66, 18, 19.6), '#9fb0bf');
  }
}

/** Ribbon-glazed office faces: floor plates in `wall`, glass between. */
function ribbons(k: Painter, b: ReturnType<Painter['box']>, floors: number, glass: string, mullions: number) {
  const rise = (b.z1 - b.z0) / floors;
  for (const side of [false, true]) {
    for (let f = 0; f < floors; f++) {
      const z = b.z0 + rise * f;
      k.band(b, side, 0.05, 0.95, z + rise * 0.26, z + rise * 0.86, glass);
      const lit = Math.floor(hash01(f + (side ? 20 : 0), floors) * mullions);
      k.band(b, side, 0.05 + (0.9 * lit) / mullions, 0.05 + (0.9 * (lit + 1)) / mullions, z + rise * 0.26, z + rise * 0.86, '#dcf5ff');
    }
    const e = k.face(b, side);
    k.g.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    k.g.lineWidth = 0.4;
    k.g.beginPath();
    for (let m = 1; m < mullions; m++) {
      const t = 0.05 + (0.9 * m) / mullions;
      const x = e.a.x + (e.b.x - e.a.x) * t;
      const y = e.a.y + (e.b.y - e.a.y) * t;
      k.g.moveTo(x, y - b.z0 - 1);
      k.g.lineTo(x, y - b.z1 + 0.6);
    }
    k.g.stroke();
  }
}

/** The diagonal sheen that makes a glass tower read as glass. */
function sheen(k: Painter, b: ReturnType<Painter['box']>, side: boolean) {
  const f = k.face(b, side);
  const at = (t: number, z: number): Pt => ({ x: f.a.x + (f.b.x - f.a.x) * t, y: f.a.y + (f.b.y - f.a.y) * t - z });
  const h = b.z1 - b.z0;
  k.poly([at(0.1, b.z0 + h * 0.25), at(0.36, b.z0 + h * 0.25), at(0.9, b.z0 + h * 0.85), at(0.64, b.z0 + h * 0.85)], 'rgba(255, 255, 255, 0.24)');
}

function com3(k: Painter, v: number) {
  const plan = v % 3;
  const glass = cycle(['#5fb4e6', '#54c3cf', '#7aa6ee', '#6cc9b4', '#69a9dc', '#8f9df0'], v);
  k.bush(0.08, 0.94, 1.9, v);
  k.bush(0.92, 0.92, 1.9, v + 4);
  if (plan === 0) {
    const b = k.box(0.14, 0.14, 0.86, 0.84, 0, 28);
    k.shadow(b);
    k.solid(b, '#fbfcfe');
    ribbons(k, b, 6, glass, 6);
    k.band(b, false, 0.36, 0.64, 0, 5, '#2f5f8a');
    k.band(b, false, 0.4, 0.6, 0.4, 4.4, '#bfeafa');
    k.flatRoof(b, '#fbfcfe', '#cdd6df');
    const top = k.box(0.28, 0.26, 0.7, 0.62, 28, 33);
    k.solid(top, glass);
    k.windows(top, false, 4, 1, 28.4, 32.6, { fw: 0.76, fh: 0.7 });
    k.solid(k.box(0.36, 0.34, 0.52, 0.48, 33, 35.4), '#dbe3ea');
  } else if (plan === 1) {
    // Drum tower on a square podium.
    const pod = k.box(0.1, 0.1, 0.9, 0.9, 0, 7);
    k.shadow(k.box(0.16, 0.16, 0.8, 0.8, 0, 30));
    k.solid(pod, '#fbfcfe');
    k.windows(pod, false, 6, 1, 0.4, 6.4, { fw: 0.7, fh: 0.76 });
    k.windows(pod, true, 6, 1, 0.4, 6.4, { fw: 0.7, fh: 0.76 });
    k.flatRoof(pod, '#fbfcfe', k.winter ? SNOW : '#9bd67c');
    k.drum(0.48, 0.46, 0.29, 7, 33, glass, '#e6edf3');
    for (let z = 10; z < 33; z += 4.4) k.ring(0.48, 0.46, 0.293, z, z + 1.3, 'rgba(255, 255, 255, 0.85)');
    k.drum(0.48, 0.46, 0.16, 33, 36, '#f4f7fa');
  } else {
    // Two offset slabs, the front one lower.
    const back = k.box(0.12, 0.12, 0.66, 0.62, 0, 34);
    const front = k.box(0.38, 0.42, 0.9, 0.86, 0, 19);
    const warm = cycle(['#ffd9b0', '#ffc9c0', '#e6dcf8'], v);
    k.shadow(back);
    k.solid(back, '#fbfcfe');
    ribbons(k, back, 7, glass, 5);
    k.flatRoof(back, '#fbfcfe', '#cdd6df');
    k.solid(k.box(0.24, 0.24, 0.42, 0.4, 34, 37), '#dbe3ea');
    k.solid(front, warm);
    ribbons(k, front, 4, glass, 5);
    k.band(front, false, 0.3, 0.7, 0, 4.6, '#2f5f8a');
    k.band(front, false, 0.35, 0.65, 0.4, 4, '#bfeafa');
    k.flatRoof(front, warm, k.winter ? SNOW : '#9bd67c');
  }
}

function com4(k: Painter, v: number) {
  const plan = v % 3;
  const glass = cycle(['#4aa8e4', '#3fb9c9', '#7a8ff0', '#4fc0a4', '#5a9fe0', '#a07fe8'], v);
  const pale = shadeColor(glass, 1.28);
  const plaza = k.box(0.08, 0.08, 0.92, 0.92, 0, 6);
  k.shadow(k.box(0.14, 0.14, 0.84, 0.84, 0, 40), 0.18);
  k.solid(plaza, '#f6f8fb');
  k.windows(plaza, false, 6, 1, 0.4, 5.6, { fw: 0.74, fh: 0.8 });
  k.windows(plaza, true, 6, 1, 0.4, 5.6, { fw: 0.74, fh: 0.8 });
  k.band(plaza, false, 0.38, 0.62, 0, 5, '#2f5f8a');
  k.flatRoof(plaza, '#f6f8fb', k.winter ? SNOW : '#9bd67c');
  const curtain = (b: ReturnType<Painter['box']>, floors: number, cols: number) => {
    k.solid(b, glass, pale);
    k.windows(b, false, cols, floors, b.z0 + 0.4, b.z1 - 0.4, { glass: shadeColor(glass, 0.96), frame: pale, fw: 0.78, fh: 0.74, salt: v });
    k.windows(b, true, cols, floors, b.z0 + 0.4, b.z1 - 0.4, { glass: shadeColor(glass, 0.96), frame: pale, fw: 0.78, fh: 0.74, salt: v + 5 });
    sheen(k, b, false);
  };
  if (plan === 0) {
    curtain(k.box(0.18, 0.18, 0.8, 0.8, 6, 30), 7, 5);
    curtain(k.box(0.26, 0.26, 0.72, 0.72, 30, 44), 4, 4);
    curtain(k.box(0.36, 0.36, 0.62, 0.62, 44, 50), 2, 2);
  } else if (plan === 1) {
    // Wedge crown: the roof plane tips toward the light.
    const b = k.box(0.2, 0.2, 0.78, 0.78, 6, 42);
    curtain(b, 11, 5);
    const lo = 42;
    const hi = 53;
    k.poly([k.pt(b.x1, b.y1, lo), k.pt(b.x1, b.y0, lo), k.pt(b.x1, b.y0, hi)], shadeColor(glass, k.face(b, true).light * 0.95));
    k.poly([k.pt(b.x0, b.y1, lo), k.pt(b.x1, b.y1, lo), k.pt(b.x1, b.y0, hi), k.pt(b.x0, b.y0, hi)], k.winter ? SNOW : pale);
    for (const q of [0.25, 0.5, 0.75]) {
      k.line(k.pt(b.x0, b.y1 + (b.y0 - b.y1) * q, lo + (hi - lo) * q), k.pt(b.x1, b.y1 + (b.y0 - b.y1) * q, lo + (hi - lo) * q), 'rgba(255, 255, 255, 0.8)', 0.6);
    }
  } else {
    // Round tower with a ringed crown.
    k.drum(0.49, 0.49, 0.29, 6, 44, glass, pale);
    for (let z = 9; z < 44; z += 4) k.ring(0.49, 0.49, 0.293, z, z + 1, 'rgba(255, 255, 255, 0.75)');
    k.drum(0.49, 0.49, 0.2, 44, 49, pale);
    k.ring(0.49, 0.49, 0.203, 45.4, 47.6, '#ffcf4a');
    k.drum(0.49, 0.49, 0.1, 49, 52, '#f6f8fb');
  }
}

// --- Industry ---

const METAL = ['#f0ae2e', '#d9623f', '#e08f3c', '#c9803f', '#eebc4a', '#c4583c'];
const TIN = ['#c94f38', '#3f8f8a', '#8a5f45', '#4f7fae', '#b0462f', '#5f9a5a'];

/** Corrugated sheeting: thin uprights over both faces. */
function corrugate(k: Painter, b: ReturnType<Painter['box']>, n = 9) {
  for (const side of [false, true]) {
    const f = k.face(b, side);
    k.g.strokeStyle = 'rgba(50, 40, 40, 0.17)';
    k.g.lineWidth = 0.5;
    k.g.beginPath();
    for (let c = 1; c < n; c++) {
      const x = f.a.x + ((f.b.x - f.a.x) * c) / n;
      const y = f.a.y + ((f.b.y - f.a.y) * c) / n;
      k.g.moveTo(x, y - b.z0);
      k.g.lineTo(x, y - b.z1);
    }
    k.g.stroke();
  }
}

function sawtooth(k: Painter, b: ReturnType<Painter['box']>, teeth: number, rise: number, color: string, wall: string) {
  const w = (b.x1 - b.x0) / teeth;
  for (let t = 0; t < teeth; t++) {
    const bay = k.box(b.x0 + w * t, b.y0, b.x0 + w * (t + 1), b.y1, b.z0, b.z1);
    k.gable(bay, rise, color, 'y', wall, 0.16, 0);
    k.band(bay, false, 0.18, 0.44, b.z1 + 0.4, b.z1 + rise * 0.55, GLASS);
  }
}

function rollerDoor(k: Painter, b: ReturnType<Painter['box']>, t0: number, t1: number, h: number) {
  k.band(b, false, t0, t1, b.z0, b.z0 + h, '#55606d');
  k.band(b, false, t0 + 0.02, t1 - 0.02, b.z0 + h * 0.3, b.z0 + h - 0.4, '#dfe6ec');
  for (let q = 1; q < 4; q++) {
    const z = b.z0 + h * (0.3 + q * 0.16);
    k.band(b, false, t0 + 0.02, t1 - 0.02, z, z + 0.35, '#aab6c2');
  }
}

function crates(k: Painter, x: number, y: number, v: number) {
  const c = ['#d79a55', '#4f93c9', '#d9593f', '#5aa86a'];
  k.solid(k.box(x, y, x + 0.12, y + 0.1, 0, 2.6), cycle(c, v));
  k.solid(k.box(x + 0.13, y, x + 0.25, y + 0.1, 0, 2.6), cycle(c, v, 1));
  k.solid(k.box(x + 0.05, y + 0.01, x + 0.17, y + 0.1, 2.6, 5), cycle(c, v, 2));
}

/** Tall chimney with warning bands. */
function stack(k: Painter, x: number, y: number, r: number, z0: number, z1: number, color: string) {
  k.drum(x, y, r, z0, z1, color, '#3f4650');
  k.ring(x, y, r + 0.004, z1 - 3, z1 - 0.2, '#e2503c');
  k.ring(x, y, r + 0.004, z1 - 6.4, z1 - 4.4, '#ffffff');
  k.ring(x, y, r + 0.004, z1 - 9.2, z1 - 7.4, '#e2503c');
}

function ind1(k: Painter, v: number) {
  const wall = cycle(METAL, v);
  if (v % 2 === 0) {
    const b = k.box(0.1, 0.18, 0.88, 0.72, 0, 8);
    k.shadow(b);
    k.solid(b, wall);
    corrugate(k, b, 10);
    rollerDoor(k, b, 0.1, 0.4, 6);
    k.band(b, false, 0.52, 0.92, 3.4, 6, GLASS);
    k.windows(b, true, 4, 1, 2.4, 7.4, { fw: 0.6 });
    sawtooth(k, b, 3, 5.5, cycle(TIN, v, 1), wall);
  } else {
    const b = k.box(0.12, 0.2, 0.86, 0.7, 0, 7);
    k.shadow(k.box(0.12, 0.2, 0.86, 0.7, 0, 11));
    k.solid(b, wall);
    corrugate(k, b, 10);
    rollerDoor(k, b, 0.3, 0.7, 6);
    k.windows(b, true, 3, 1, 1.6, 6.4, { fw: 0.6 });
    k.gable(b, 6, cycle(TIN, v), 'x', wall);
    for (const x of [0.28, 0.5, 0.72]) k.drum(x, 0.45, 0.035, 12.4, 15, '#e8edf1');
  }
  crates(k, 0.6, 0.84, v);
  k.vehicle(0.2, 0.82, '#ffffff', 'x', 0.26, 4);
}

function ind2(k: Painter, v: number) {
  const wall = cycle(METAL, v, 2);
  const tint = cycle(AWNINGS, v);
  const hall = k.box(0.08, 0.36, 0.62, 0.8, 0, 11);
  if (v % 2 === 0) {
    // Grain silos behind a gabled hall.
    k.shadow(k.box(0.5, 0.1, 0.9, 0.34, 0, 20));
    for (const x of [0.36, 0.58, 0.8]) {
      k.drum(x, 0.2, 0.1, 0, 17, '#dfe6ea');
      k.ring(x, 0.2, 0.103, 12, 14.4, tint);
      const c = k.pt(x, 0.2, 17);
      k.poly([{ x: c.x - 2.9, y: c.y + 0.4 }, { x: c.x, y: c.y - 3.6 }, { x: c.x + 2.9, y: c.y + 0.4 }, { x: c.x, y: c.y + 1.5 }], k.winter ? SNOW : '#b9c4cd');
    }
    k.line(k.pt(0.3, 0.2, 21), k.pt(0.86, 0.2, 21), '#7b8794', 1);
  } else {
    // Storage tanks with a pipe rack.
    k.shadow(k.box(0.34, 0.08, 0.9, 0.36, 0, 11));
    k.drum(0.36, 0.2, 0.15, 0, 10, '#ffffff');
    k.ring(0.36, 0.2, 0.153, 4, 6.4, tint);
    k.drum(0.74, 0.2, 0.17, 0, 13, '#ffffff');
    k.ring(0.74, 0.2, 0.173, 6, 9, tint);
  }
  k.shadow(hall);
  k.solid(hall, wall);
  corrugate(k, hall, 8);
  rollerDoor(k, hall, 0.12, 0.46, 7);
  k.band(hall, false, 0.58, 0.92, 5, 8, GLASS);
  k.windows(hall, true, 3, 1, 3, 9.6, { fw: 0.6 });
  k.gable(hall, 6, cycle(TIN, v, 3), 'x', wall);
  const dock = k.box(0.66, 0.5, 0.94, 0.72, 0, 6);
  k.shadow(dock);
  k.solid(dock, '#f0f3f5', '#b9c4cd');
  k.windows(dock, false, 2, 1, 1, 5.6, { fw: 0.66, fh: 0.7 });
  crates(k, 0.1, 0.88, v);
  k.vehicle(0.56, 0.84, tint, 'x', 0.3, 4);
}

function ind3(k: Painter, v: number) {
  const brick = cycle(['#cf5a3c', '#e3a136', '#b9674a', '#d9802f', '#c44f3a', '#dcae4e'], v);
  const back = k.box(0.5, 0.1, 0.92, 0.48, 0, 20);
  const hall = k.box(0.08, 0.36, 0.72, 0.84, 0, 12);
  k.shadow(back);
  stack(k, 0.3, 0.2, 0.075, 0, 37, '#e7ddd0');
  if (v % 2) stack(k, 0.14, 0.26, 0.06, 0, 29, '#e7ddd0');
  k.solid(back, '#c3cdd6');
  k.windows(back, false, 3, 3, 1, 19.4, { fw: 0.66 });
  k.windows(back, true, 3, 3, 1, 19.4, { fw: 0.66, salt: 4 });
  k.flatRoof(back, '#c3cdd6', '#aebac6');
  k.solid(k.box(0.6, 0.18, 0.76, 0.32, 20, 24), '#c4ced8');
  k.shadow(hall, 0.14);
  k.solid(hall, brick);
  k.windows(hall, false, 5, 1, 3.6, 11.4, { fw: 0.62, fh: 0.72 });
  k.windows(hall, true, 3, 1, 3.6, 11.4, { fw: 0.62, fh: 0.72 });
  k.band(hall, false, 0, 1, 0, 1.6, shadeColor(brick, 0.7));
  rollerDoor(k, hall, 0.4, 0.6, 7);
  sawtooth(k, hall, 3, 6, cycle(TIN, v, 2), brick);
  // Process pipe looping from the block to the hall.
  k.line(k.pt(0.82, 0.48, 9), k.pt(0.82, 0.7, 9), '#f2b640', 1.6);
  k.line(k.pt(0.82, 0.7, 9), k.pt(0.72, 0.7, 9), '#f2b640', 1.6);
  k.vehicle(0.78, 0.76, cycle(AWNINGS, v), 'y', 0.2, 3.6);
}

function ind4(k: Painter, v: number) {
  const brick = cycle(['#c24d34', '#e09a35', '#a95f48', '#cf6b35', '#b8432f', '#d8a448'], v);
  const tower = k.box(0.54, 0.08, 0.94, 0.46, 0, 29);
  const hall = k.box(0.06, 0.38, 0.66, 0.9, 0, 17);
  k.shadow(tower);
  stack(k, 0.2, 0.18, 0.08, 0, 45, '#ece3d6');
  stack(k, 0.4, 0.16, 0.08, 0, 41, '#ece3d6');
  k.solid(tower, '#b9c5d0');
  k.windows(tower, false, 3, 5, 1, 28, { fw: 0.7 });
  k.windows(tower, true, 3, 5, 1, 28, { fw: 0.7, salt: 4 });
  k.band(tower, false, 0, 1, 22, 24.4, brick);
  k.band(tower, true, 0, 1, 22, 24.4, brick);
  k.flatRoof(tower, '#b9c5d0', '#aebac6');
  k.drum(0.74, 0.26, 0.1, 29, 34, '#c4ced8');
  k.shadow(hall, 0.14);
  k.solid(hall, brick);
  k.windows(hall, false, 5, 2, 1, 16.4, { fw: 0.6, fh: 0.66 });
  k.windows(hall, true, 4, 2, 1, 16.4, { fw: 0.6, fh: 0.66 });
  rollerDoor(k, hall, 0.38, 0.62, 8);
  sawtooth(k, hall, 3, 6.5, cycle(TIN, v, 1), brick);
  // Spherical gas holder on legs in the front yard.
  const c = k.pt(0.83, 0.7);
  for (const dx of [-3, 0, 3]) k.line({ x: c.x + dx, y: c.y - 5 }, { x: c.x + dx * 1.2, y: c.y + 1 }, '#7b8794', 0.9);
  k.blob(c.x, c.y - 7, 5, '#f5f8fa');
  k.g.strokeStyle = '#e2503c';
  k.g.lineWidth = 0.9;
  k.g.beginPath();
  k.g.ellipse(c.x, c.y - 7, 4.9, 1.6, 0, 0, Math.PI);
  k.g.stroke();
}

// --- Civic buildings ---

export function drawBolt(g: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x + s * 0.25, y - s);
  g.lineTo(x - s * 0.55, y + s * 0.15);
  g.lineTo(x - s * 0.05, y + s * 0.15);
  g.lineTo(x - s * 0.25, y + s);
  g.lineTo(x + s * 0.55, y - s * 0.2);
  g.lineTo(x + s * 0.05, y - s * 0.2);
  g.closePath();
  g.fill();
}

function power(k: Painter) {
  const hall = k.box(0.08, 0.46, 0.7, 0.88, 0, 15);
  k.shadow(k.box(0.1, 0.12, 0.9, 0.86, 0, 22));
  // Waisted cooling tower behind, the tall stack beside it.
  const c = k.pt(0.72, 0.28);
  k.g.fillStyle = '#d3dbe3';
  k.g.beginPath();
  k.g.moveTo(c.x - 9, c.y + 1);
  k.g.quadraticCurveTo(c.x - 4.6, c.y - 15, c.x - 6.4, c.y - 27);
  k.g.lineTo(c.x + 6.4, c.y - 27);
  k.g.quadraticCurveTo(c.x + 4.6, c.y - 15, c.x + 9, c.y + 1);
  k.g.quadraticCurveTo(c.x, c.y + 6, c.x - 9, c.y + 1);
  k.g.fill();
  k.g.fillStyle = 'rgba(255, 255, 255, 0.75)';
  k.g.beginPath();
  k.g.moveTo(c.x - 7.6, c.y + 2);
  k.g.quadraticCurveTo(c.x - 3.4, c.y - 15, c.x - 5.2, c.y - 27);
  k.g.lineTo(c.x - 1.6, c.y - 27);
  k.g.quadraticCurveTo(c.x - 0.8, c.y - 15, c.x - 3, c.y + 3.4);
  k.g.fill();
  k.g.fillStyle = '#e2503c';
  k.g.fillRect(c.x - 6.2, c.y - 26.4, 12.4, 2.6);
  k.g.fillStyle = '#5b6675';
  k.g.beginPath();
  k.g.ellipse(c.x, c.y - 27, 6.4, 2.6, 0, 0, Math.PI * 2);
  k.g.fill();
  stack(k, 0.32, 0.24, 0.07, 0, 36, '#ece3d6');
  k.solid(hall, '#8f7fd0');
  corrugate(k, hall, 9);
  k.windows(hall, false, 5, 1, 1, 6.4, { fw: 0.66, glass: '#ffe680' });
  k.windows(hall, true, 3, 1, 1, 6.4, { fw: 0.66, glass: '#ffe680' });
  k.band(hall, false, 0, 1, 13.6, 15, '#ffd43b');
  k.band(hall, true, 0, 1, 13.6, 15, '#ffd43b');
  k.flatRoof(hall, '#a79ae0', '#c6bdf0');
  // Painted flat on the roof: a sign standing over it would read as an alert.
  const s = k.pt(0.38, 0.67, 15);
  k.g.save();
  k.g.translate(s.x, s.y);
  k.g.scale(1.5, 0.78);
  drawBolt(k.g, 0, 0, 5.4, '#2b3442');
  drawBolt(k.g, 0, -0.5, 4.7, '#ffd43b');
  k.g.restore();
  // Transformer yard.
  for (const y of [0.56, 0.74]) {
    k.solid(k.box(0.78, y, 0.92, y + 0.1, 0, 4), '#9fb0bf');
    const t = k.pt(0.85, y + 0.05, 4);
    k.line(t, { x: t.x, y: t.y - 3 }, '#d9593f', 1.2);
  }
  k.line(k.pt(0.85, 0.61, 7), k.pt(0.85, 0.79, 7), '#4a5564', 0.5);
}

function school(k: Painter) {
  const main = k.box(0.08, 0.22, 0.9, 0.62, 0, 12);
  k.shadow(main);
  k.solid(main, '#f4a259');
  k.windows(main, false, 7, 2, 0.6, 11.6, { fw: 0.56, fh: 0.62 });
  k.windows(main, true, 3, 2, 0.6, 11.6, { fw: 0.56, fh: 0.62 });
  k.gable(main, 7, '#3f8fcf', 'x', '#f4a259');
  const porch = k.box(0.36, 0.62, 0.6, 0.74, 0, 14);
  k.solid(porch, '#fff3da');
  k.door(porch, 0.5, '#d9593f', 5.4, 4);
  k.gable(porch, 5, '#3f8fcf', 'y', '#fff3da');
  const f = k.face(porch, false);
  const cx = (f.a.x + f.b.x) / 2;
  const cy = (f.a.y + f.b.y) / 2 - 10.6;
  k.g.fillStyle = '#2b3442';
  k.g.beginPath();
  k.g.arc(cx, cy, 2.5, 0, Math.PI * 2);
  k.g.fill();
  k.g.fillStyle = '#ffffff';
  k.g.beginPath();
  k.g.arc(cx, cy, 1.9, 0, Math.PI * 2);
  k.g.fill();
  k.line({ x: cx, y: cy }, { x: cx, y: cy - 1.4 }, '#2b3442', 0.5);
  k.line({ x: cx, y: cy }, { x: cx + 1, y: cy + 0.3 }, '#2b3442', 0.5);
  // Playground court and the school bus.
  k.poly([k.pt(0.08, 0.76), k.pt(0.44, 0.76), k.pt(0.44, 0.96), k.pt(0.08, 0.96)], k.winter ? '#dfeaf2' : '#5fb7a6');
  k.line(k.pt(0.26, 0.76), k.pt(0.26, 0.96), '#ffffff', 0.6);
  k.vehicle(0.6, 0.82, '#ffcb2e', 'x', 0.32, 4.4);
}

function firehouse(k: Painter) {
  const main = k.box(0.08, 0.2, 0.72, 0.7, 0, 13);
  k.shadow(main);
  const tower = k.box(0.72, 0.2, 0.92, 0.42, 0, 25);
  k.shadow(tower);
  k.solid(main, '#e2503c');
  k.band(main, false, 0, 1, 9.6, 10.8, '#ffffff');
  k.band(main, true, 0, 1, 9.6, 10.8, '#ffffff');
  for (const t of [0.06, 0.53]) {
    k.band(main, false, t, t + 0.41, 0, 8.6, '#ffffff');
    k.band(main, false, t + 0.05, t + 0.36, 0, 7.8, '#5b6675');
    for (const z of [2, 4, 6]) k.band(main, false, t + 0.05, t + 0.36, z, z + 1.1, '#dfe6ec');
  }
  k.windows(main, true, 3, 1, 1.6, 9, { fw: 0.56 });
  k.flatRoof(main, '#ffffff', '#f2b0a4');
  // Helipad-style roof mark: a flame plate, so the station reads from any side.
  const c = k.pt(0.4, 0.44, 13);
  k.g.fillStyle = '#ffffff';
  k.g.beginPath();
  k.g.ellipse(c.x, c.y, 7, 3.5, 0, 0, Math.PI * 2);
  k.g.fill();
  drawFlame(k.g, c.x, c.y + 1.4, 6, 0);
  k.solid(tower, '#c23b2c');
  k.windows(tower, false, 1, 3, 3, 24, { fw: 0.5 });
  k.windows(tower, true, 1, 3, 3, 24, { fw: 0.5 });
  k.hip(tower, 5, '#ffffff');
  // Engine on the apron with its ladder.
  k.vehicle(0.2, 0.8, '#ff4a35', 'x', 0.36, 4.6);
  k.line(k.pt(0.24, 0.86, 7.2), k.pt(0.54, 0.86, 7.2), '#ffffff', 1);
}

function police(k: Painter) {
  const main = k.box(0.08, 0.16, 0.9, 0.7, 0, 15);
  k.shadow(main);
  k.solid(main, '#ffffff');
  k.band(main, false, 0, 1, 6.6, 8.8, '#2f6fd0');
  k.band(main, true, 0, 1, 6.6, 8.8, '#2f6fd0');
  k.windows(main, false, 6, 1, 0.6, 6.4, { fw: 0.56, frame: '#c9d6e6' });
  k.windows(main, false, 6, 1, 9, 14.8, { fw: 0.6, frame: '#c9d6e6' });
  k.windows(main, true, 4, 1, 0.6, 6.4, { fw: 0.56, frame: '#c9d6e6' });
  k.windows(main, true, 4, 1, 9, 14.8, { fw: 0.6, frame: '#c9d6e6' });
  k.flatRoof(main, '#2f6fd0', '#dbe6f4');
  const porch = k.box(0.36, 0.7, 0.62, 0.78, 0, 7);
  k.solid(porch, '#2f6fd0');
  k.band(porch, false, 0.2, 0.8, 0, 5.2, '#bfeafa');
  // Star shield painted on the roof.
  const c = k.pt(0.36, 0.44, 15);
  k.g.fillStyle = '#ffd43b';
  k.g.beginPath();
  for (let n = 0; n < 10; n++) {
    const a = (n * Math.PI) / 5 - Math.PI / 2;
    const r = n % 2 ? 2.6 : 6;
    k.g.lineTo(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r * 0.55);
  }
  k.g.closePath();
  k.g.fill();
  const post = k.box(0.62, 0.34, 0.74, 0.46, 15, 19);
  k.solid(post, '#dbe6f4');
  k.vehicle(0.12, 0.82, '#ffffff', 'x', 0.24, 3.2);
  k.vehicle(0.66, 0.82, '#2f6fd0', 'x', 0.24, 3.2);
}

// --- Greenery and wreckage ---

function park(k: Painter, v: number) {
  const plan = v % 4;
  if (plan === 0) {
    // Fountain; the water itself is animated by scene.ts.
    k.drum(0.5, 0.5, 0.2, 0, 1.8, '#e9e2d2', k.winter ? '#dcefff' : '#5fcbea');
    k.drum(0.5, 0.5, 0.05, 1.4, 5, '#f6f0e2');
    k.tree(0.16, 0.18, 12, v + 1);
    k.tree(0.84, 0.2, 11, v + 2);
    k.tree(0.16, 0.82, 11, v + 3);
    k.bush(0.84, 0.84, 2.6, v);
  } else if (plan === 1) {
    // Bandstand.
    k.tree(0.16, 0.16, 12, v + 4, true);
    k.tree(0.5, 0.12, 11, v + 5);
    k.shadow(k.box(0.36, 0.34, 0.72, 0.68, 0, 9));
    k.drum(0.54, 0.5, 0.2, 0, 1.6, '#f6ead2');
    for (const [x, y] of [[0.38, 0.52], [0.54, 0.34], [0.7, 0.48], [0.54, 0.66]]) k.line(k.pt(x, y, 1.6), k.pt(x, y, 8), '#ffffff', 0.9);
    const c = k.pt(0.54, 0.5, 8);
    k.poly([{ x: c.x - 7.4, y: c.y }, { x: c.x, y: c.y - 6 }, { x: c.x, y: c.y + 3.6 }], k.winter ? SNOW : '#ef6f5a');
    k.poly([{ x: c.x + 7.4, y: c.y }, { x: c.x, y: c.y - 6 }, { x: c.x, y: c.y + 3.6 }], k.winter ? '#dbe9f2' : '#c94f3e');
    k.tree(0.14, 0.78, 10, v + 8);
  } else if (plan === 2) {
    // Duck pond.
    const c = k.pt(0.54, 0.52);
    k.g.fillStyle = '#e8d9ae';
    k.g.beginPath();
    k.g.ellipse(c.x, c.y, 11.5, 5.6, 0, 0, Math.PI * 2);
    k.g.fill();
    k.g.fillStyle = k.winter ? '#d3ecf8' : '#4fc3e6';
    k.g.beginPath();
    k.g.ellipse(c.x, c.y, 10, 4.7, 0, 0, Math.PI * 2);
    k.g.fill();
    k.g.fillStyle = 'rgba(255, 255, 255, 0.6)';
    k.g.fillRect(c.x - 5, c.y - 2, 4, 0.7);
    k.tree(0.14, 0.2, 13, v + 2);
    k.tree(0.34, 0.1, 10, v + 7, true);
    k.tree(0.9, 0.3, 10, v + 3);
    k.bush(0.24, 0.86, 2.4, v + 9);
  } else {
    // Playground: a slide, swings and a sandpit.
    k.tree(0.14, 0.16, 12, v + 6);
    k.poly([k.pt(0.56, 0.24), k.pt(0.88, 0.24), k.pt(0.88, 0.5), k.pt(0.56, 0.5)], k.winter ? '#e9f3f9' : '#f3dfa6');
    const a = k.pt(0.32, 0.56, 8);
    k.line(k.pt(0.28, 0.56), a, '#e2503c', 1);
    k.line(k.pt(0.34, 0.62), a, '#e2503c', 1);
    k.line(a, k.pt(0.56, 0.62, 0.6), '#ffcb2e', 2);
    k.line(k.pt(0.6, 0.74), k.pt(0.64, 0.74, 7), '#2f86cf', 0.9);
    k.line(k.pt(0.88, 0.74), k.pt(0.84, 0.74, 7), '#2f86cf', 0.9);
    k.line(k.pt(0.64, 0.74, 7), k.pt(0.84, 0.74, 7), '#2f86cf', 1.1);
    for (const x of [0.7, 0.78]) k.line(k.pt(x, 0.74, 7), k.pt(x, 0.76, 2.4), '#4a5564', 0.5);
    k.tree(0.12, 0.86, 10, v + 1);
  }
  k.flowers(0.55, 0.86, 0.95, 0.96, 6, v + 40);
}

function woods(k: Painter, v: number) {
  const spots: [number, number][] = [[0.3, 0.16], [0.72, 0.22], [0.16, 0.46], [0.5, 0.48], [0.84, 0.56], [0.32, 0.78], [0.66, 0.82]];
  spots.forEach(([x, y], n) => {
    if (hash01(n, v + 60) < 0.18) return;
    const jx = (hash01(n, v + 61) - 0.5) * 0.12;
    const jy = (hash01(n, v + 62) - 0.5) * 0.12;
    k.tree(x + jx, y + jy, 9 + hash01(n, v + 63) * 4.5, n * 3 + v, hash01(n, v + 64) < 0.55);
  });
}

function rubble(k: Painter, v: number) {
  const c = k.pt(0.5, 0.5);
  k.g.fillStyle = 'rgba(48, 42, 46, 0.55)';
  k.g.beginPath();
  k.g.ellipse(c.x, c.y, 14, 6.6, 0, 0, Math.PI * 2);
  k.g.fill();
  // Two back walls still up, broken off in steps, with the sky in a window.
  const wall = cycle(['#c98670', '#cfc3ab', '#a3adb8'], v);
  // What stands is a low shell, one tall corner, or a gable with its chimney.
  const shape = v % 3;
  const steps = [[9, 9, 6, 7.5, 3, 4.5, 1.5], [21, 19, 19, 11, 8, 3, 2], [6, 9, 12, 15, 11, 6, 2]][shape];
  const broken = (side: boolean) => {
    const at = (q: number, z: number) => (side ? k.pt(0.14, 0.14 + q * 0.62, z) : k.pt(0.14 + q * 0.62, 0.14, z));
    const pts = [at(0, 0)];
    steps.forEach((h, n) => pts.push(at(n / 7, h + (n + v) % 2), at((n + 1) / 7, h + (n + v) % 2)));
    pts.push(at(1, 0));
    k.poly(pts, shadeColor(wall, side ? 0.72 : 0.98));
    const holes = shape === 1 ? [[0.12, 3], [0.12, 11], [0.32, 11]] : shape === 2 ? [[0.36, 3], [0.36, 8.4]] : [[0.16, 3]];
    for (const [q, z] of holes) k.poly([at(q, z), at(q + 0.13, z), at(q + 0.13, z + 3.4), at(q, z + 3.4)], 'rgb(70, 62, 68)');
    // A course of brick or a floor's edge, torn off with the wall.
    if (shape === 1) k.line(at(0, 9), at(0.5, 9), shadeColor(wall, side ? 0.5 : 0.7), 1);
  };
  broken(true);
  broken(false);
  if (shape === 2) k.solid(k.box(0.15, 0.15, 0.29, 0.29, 0, 20), '#a85a44', '#5a3a34');
  for (let n = 0; n < 12; n++) {
    const x = 0.26 + hash01(n, v + 71) * 0.54;
    const y = 0.3 + hash01(n, v + 72) * 0.5;
    const s = 0.05 + hash01(n, v + 73) * 0.07;
    k.solid(k.box(x, y, x + s, y + s, 0, 1 + hash01(n, v + 74) * 3.4), cycle([wall, '#a09c99', '#77716f', '#c9c2b8'], n));
  }
  k.line(k.pt(0.42, 0.66), k.pt(0.66, 0.44, 7), '#6b4a34', 1.3);
  k.line(k.pt(0.6, 0.72), k.pt(0.5, 0.5, 6), '#7d5a40', 1.1);
  // Striped barrier along the street side.
  const a = k.pt(0.1, 0.93, 3);
  const b = k.pt(0.9, 0.93, 3);
  k.line(k.pt(0.16, 0.93), k.pt(0.16, 0.93, 4.6), '#4a5564', 1);
  k.line(k.pt(0.84, 0.93), k.pt(0.84, 0.93, 4.6), '#4a5564', 1);
  k.line(a, b, '#ffffff', 2.2);
  k.g.setLineDash([2.4, 2.4]);
  k.line(a, b, '#e2503c', 2.2);
  k.g.setLineDash([]);
}

/** A flame with a hot core; `lean` sways the tip. */
export function drawFlame(g: CanvasRenderingContext2D, x: number, y: number, h: number, lean: number): void {
  const layers: [number, string][] = [
    [1, '#e8361f'],
    [0.74, '#ff8a1f'],
    [0.44, '#ffe45c']
  ];
  for (const [s, color] of layers) {
    const w = h * 0.36 * s;
    const t = h * s;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x - w * 1.5, y - t * 0.1, x - w * 0.9, y - t * 0.55, x + lean * s, y - t);
    g.bezierCurveTo(x + w * 0.5, y - t * 0.62, x + w * 1.6, y - t * 0.3, x, y);
    g.fill();
  }
}

const RES = [res1, res2, res3, res4];
const COM = [com1, com2, com3, com4];
const IND = [ind1, ind2, ind3, ind4];

/** Paints a tile's standing scenery with the tile's back corner at the view's origin. */
export function paintSprite(
  g: CanvasRenderingContext2D,
  type: CityTileType,
  level: number,
  variant: number,
  flip: boolean,
  season: Season
): void {
  const k = createKit(g, { halfW: HALF_W, halfH: HALF_H, originX: SPRITE_OX, originY: SPRITE_OY }, flip, season);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const at = Math.min(3, Math.max(0, level - 1));
  if (type === 'res') RES[at](k, variant);
  else if (type === 'com') COM[at](k, variant);
  else if (type === 'ind') IND[at](k, variant);
  else if (type === 'power') power(k);
  else if (type === 'school') school(k);
  else if (type === 'firehouse') firehouse(k);
  else if (type === 'police') police(k);
  else if (type === 'park') park(k, variant);
  else if (type === 'tree') woods(k, variant);
  else if (type === 'rubble') rubble(k, variant);
}
