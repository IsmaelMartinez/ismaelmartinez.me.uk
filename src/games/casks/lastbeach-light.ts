/**
 * What the night does to a beach: everything goes blue but what is near the
 * fire, in steps that fray into one another. What stands still is worked over once, a pixel
 * at a time, and whoever moves is cut out and washed in the colour of where they
 * are.
 */
import type { Ctx } from './brush';
import { paneOf, PIXEL, weave } from './pixels';
import { H, W } from './places';

/** The fire, in units, and how far it reaches. */
export const FIRE = [768, 306] as const;
const REACH = 300;
/** Where the moon lies on the wet sand. */
const SHEEN = [560, 250] as const;
const RINGS = 5;

/** What windows and lamps are painted in, which keep their colour. */
const KEPT = new Set(['#ffd873', '#fff2b8', '#ffe08a', '#fffbdc'].map(c => parseInt(c.slice(1), 16)));
/** What is left of a colour's own by moonlight, then how much of each light there is, then what is added. */
const MOONLIT = [0.5, 0.31, 0.42, 0.74, 8, 12, 40] as const;
const FIRELIT = [1, 1.02, 0.84, 0.6, 12, 4, 0] as const;

/** How far into the firelight a point is, in steps from nought to one. */
export const warmth = (x: number, y: number): number => Math.max(0, Math.ceil((1 - Math.hypot(x - FIRE[0], (y - FIRE[1]) * 2) / REACH) * RINGS) / RINGS);

/** Puts the day out on a picture whose left edge is the left edge of the beach. */
export function putOut(c: Ctx, fire = true): void {
  const [left, right] = paneOf(c);
  const [w, h] = [right - left, c.canvas.height];
  const image = c.getImageData(left, 0, w, h);
  const d = image.data;
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = left; x < right; x++, i += 4) {
      if (!d[i + 3] || KEPT.has((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])) continue;
      const [u, v] = [x * PIXEL, y * PIXEL];
      const q = fire ? Math.min(1, Math.max(0, Math.round((1.08 - Math.hypot(u - FIRE[0], (v - FIRE[1]) * 2) / REACH) * 8 + weave(x, y)) / 8)) : 0;
      const shine = fire && y > 105 ? Math.min(1, Math.max(0, Math.round((1.1 - Math.hypot(u - SHEEN[0], (v - SHEEN[1]) * 4) / 250) * 4 + weave(x, y)) / 4)) * 0.16 : 0;
      const grey = d[i] * 0.3 + d[i + 1] * 0.55 + d[i + 2] * 0.15;
      const own = MOONLIT[0] + (FIRELIT[0] - MOONLIT[0]) * q;
      for (let j = 0; j < 3; j++) {
        const much = MOONLIT[j + 1] + shine + (FIRELIT[j + 1] - MOONLIT[j + 1]) * q;
        d[i + j] = (grey + (d[i + j] - grey) * own) * much + MOONLIT[j + 4] + (FIRELIT[j + 4] - MOONLIT[j + 4]) * q;
      }
    }
  }
  c.putImageData(image, left, 0);
}

const BLUE = Array.from({ length: RINGS + 1 }, (_, i) => `rgba(24,40,116,${(0.3 * (1 - i / RINGS)).toFixed(2)})`);
const GOLD = Array.from({ length: RINGS + 1 }, (_, i) => `rgba(255,150,60,${(0.12 * (i / RINGS)).toFixed(2)})`);

let sheet: HTMLCanvasElement | null = null;
let cut: Ctx | null = null;
let edge: HTMLCanvasElement | null = null;
/** Where the moon hangs, for the side of somebody that she is on. */
const MOONWARD = 560;
/** A line of light a pixel wide down the side of whoever is on the sheet that `way` points to: without it he is a blue man on blue sand. */
function rim(c: Ctx, color: string, way: number): void {
  if (!sheet) return;
  if (!edge) {
    edge = document.createElement('canvas');
    [edge.width, edge.height] = [sheet.width, sheet.height];
  }
  const e = edge.getContext('2d')!;
  e.globalCompositeOperation = 'copy';
  e.drawImage(sheet, 0, 0);
  // What is left is whatever has nobody beside it on that side, nor over it.
  e.globalCompositeOperation = 'destination-out';
  e.drawImage(sheet, -way, 0);
  e.globalCompositeOperation = 'source-in';
  e.fillStyle = color;
  e.fillRect(0, 0, edge.width, edge.height);
  c.globalCompositeOperation = 'source-over';
  c.drawImage(edge, 0, 0);
}

/** Somebody, washed in the light of where they stand. */
export function lit(ctx: Ctx, camera: number, x: number, y: number, draw: (c: Ctx) => void): void {
  if (!sheet || !cut) {
    sheet = document.createElement('canvas');
    [sheet.width, sheet.height] = [W / PIXEL, H / PIXEL];
    cut = sheet.getContext('2d')!;
    cut.imageSmoothingEnabled = false;
  }
  const c = cut;
  const cam = Math.round(camera / PIXEL);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, sheet.width, sheet.height);
  c.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, -cam, 0);
  draw(c);
  const ring = Math.round(warmth(x, y) * RINGS);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = BLUE[ring];
  c.fillRect(0, 0, sheet.width, sheet.height);
  c.fillStyle = GOLD[ring];
  c.fillRect(0, 0, sheet.width, sheet.height);
  if (ring < RINGS - 1) rim(c, ring > 1 ? 'rgba(255,190,110,0.8)' : '#a9c4f2', ring > 1 ? Math.sign(FIRE[0] - x) || 1 : Math.sign(MOONWARD - x) || 1);
  c.globalCompositeOperation = 'source-over';
  ctx.drawImage(sheet, cam * PIXEL, 0, W, H);
}

/** A picture as long as the beach, painted once and lent out. */
export function kept(paint: (c: Ctx) => void, wide: number, high = H): () => HTMLCanvasElement {
  let canvas: HTMLCanvasElement | null = null;
  return () => {
    if (canvas) return canvas;
    canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [wide / PIXEL, high / PIXEL];
    const c = canvas.getContext('2d', { willReadFrequently: true })!;
    c.imageSmoothingEnabled = false;
    c.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
    paint(c);
    return canvas;
  };
}
