/**
 * The island is pixel art: everything is painted on a small canvas, a pixel to
 * every two units of a place, and copied up to the page in one go. This is
 * what puts paint on it with hard edges, whatever a canvas would rather do:
 * each shape is worked out in whole pixels and laid down as rows of them.
 */

export type Ctx = CanvasRenderingContext2D;

/** Units of a place to a pixel of the picture. */
export const PIXEL = 2;

type Matrix = readonly [number, number, number, number, number, number];
const matrixOf = (ctx: Ctx): Matrix => {
  const m = ctx.getTransform();
  return [m.a, m.b, m.c, m.d, m.e, m.f];
};
const straight = (m: Matrix) => Math.abs(m[1]) < 1e-6 && Math.abs(m[2]) < 1e-6;

/** The rows of the shape being made: for each, the ends of its runs. */
let rows: Map<number, number[]> = new Map();
let tall = 0;
let wide = 0;

function begin(ctx: Ctx): void {
  rows = new Map();
  tall = ctx.canvas.height;
  wide = ctx.canvas.width;
}

function run(y: number, from: number, to: number): void {
  if (y < 0 || y >= tall || to <= 0 || from >= wide || to <= from) return;
  const row = rows.get(y);
  if (row) row.push(Math.max(0, from), Math.min(wide, to));
  else rows.set(y, [Math.max(0, from), Math.min(wide, to)]);
}

/** Lays the shape down once, so that paint one can see through is not laid twice where its parts overlap. */
function lay(ctx: Ctx, color: string): void {
  if (!rows.size) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = color;
  for (const [y, ends] of rows) {
    if (ends.length === 2) {
      ctx.fillRect(ends[0], y, ends[1] - ends[0], 1);
      continue;
    }
    const runs: [number, number][] = [];
    for (let i = 0; i < ends.length; i += 2) runs.push([ends[i], ends[i + 1]]);
    runs.sort((a, b) => a[0] - b[0]);
    let [from, to] = runs[0];
    for (const [a, b] of runs) {
      if (a > to) {
        ctx.fillRect(from, y, to - from, 1);
        [from, to] = [a, b];
      } else to = Math.max(to, b);
    }
    ctx.fillRect(from, y, to - from, 1);
  }
  ctx.restore();
}

/** Points in pixels, x and y by turns. */
function polygon(pts: number[]): void {
  let top = Infinity;
  let bottom = -Infinity;
  for (let i = 1; i < pts.length; i += 2) {
    top = Math.min(top, pts[i]);
    bottom = Math.max(bottom, pts[i]);
  }
  for (let y = Math.max(0, Math.ceil(top - 0.5)); y < Math.min(tall, bottom - 0.5); y++) {
    const cross: [number, number][] = [];
    const at = y + 0.5;
    for (let i = 0; i < pts.length; i += 2) {
      const j = (i + 2) % pts.length;
      const [y0, y1] = [pts[i + 1], pts[j + 1]];
      if (y0 <= at === y1 <= at) continue;
      cross.push([pts[i] + ((at - y0) / (y1 - y0)) * (pts[j] - pts[i]), y1 > y0 ? 1 : -1]);
    }
    cross.sort((a, b) => a[0] - b[0]);
    let wound = 0;
    for (let i = 0; i < cross.length - 1; i++) {
      wound += cross[i][1];
      if (wound) run(y, Math.ceil(cross[i][0] - 0.5), Math.ceil(cross[i + 1][0] - 0.5));
    }
  }
}

function round(cx: number, cy: number, rx: number, ry: number): void {
  const w = Math.max(1, Math.round(rx * 2));
  const h = Math.max(1, Math.round(ry * 2));
  const left = Math.round(cx - w / 2);
  const top = Math.round(cy - h / 2);
  for (let j = 0; j < h; j++) {
    const k = (j + 0.5 - h / 2) / (h / 2);
    const inset = Math.min(Math.floor((w - 1) / 2), Math.round((w / 2) * (1 - Math.sqrt(1 - k * k)) - (w < 5 ? 0.2 : 0)));
    run(top + j, left + inset, left + w - inset);
  }
}

export function poly(ctx: Ctx, color: string, ...pts: number[]): void {
  const [a, b, c, d, e, f] = matrixOf(ctx);
  const out: number[] = [];
  for (let i = 0; i < pts.length; i += 2) out.push(a * pts[i] + c * pts[i + 1] + e, b * pts[i] + d * pts[i + 1] + f);
  begin(ctx);
  polygon(out);
  lay(ctx, color);
}

export function oval(ctx: Ctx, color: string, x: number, y: number, rx: number, ry = rx, tilt = 0): void {
  const m = matrixOf(ctx);
  const [a, b, c, d, e, f] = m;
  begin(ctx);
  if (straight(m) && !tilt) round(a * x + e, d * y + f, Math.abs(a * rx), Math.abs(d * ry));
  else {
    const pts: number[] = [];
    for (let i = 0; i < 20; i++) {
      const [u, v] = [Math.cos((i * Math.PI) / 10) * rx, Math.sin((i * Math.PI) / 10) * ry];
      const px = x + u * Math.cos(tilt) - v * Math.sin(tilt);
      const py = y + u * Math.sin(tilt) + v * Math.cos(tilt);
      pts.push(a * px + c * py + e, b * px + d * py + f);
    }
    polygon(pts);
  }
  lay(ctx, color);
}

/** A box, its corners taken off by `r`, or the four of them by four. */
export function slab(ctx: Ctx, color: string, x: number, y: number, w: number, h: number, r: number | readonly [number, number, number, number] = 0): void {
  const m = matrixOf(ctx);
  if (!straight(m)) return poly(ctx, color, x, y, x + w, y, x + w, y + h, x, y + h);
  const [a, , , d, e, f] = m;
  const [x0, x1] = [Math.min(a * x, a * (x + w)) + e, Math.max(a * x, a * (x + w)) + e];
  const left = Math.round(x0);
  const right = Math.max(left + 1, Math.round(x1));
  const top = Math.round(d * y + f);
  const bottom = Math.max(top + 1, Math.round(d * (y + h) + f));
  const most = Math.min(right - left, bottom - top) / 2;
  const corner = (typeof r === 'number' ? [r, r, r, r] : r).map(q => Math.min(Math.abs(a) * q, typeof r === 'number' ? most : (right - left) / 2));
  if (a < 0) corner.splice(0, 4, corner[1], corner[0], corner[3], corner[2]);
  const inset = (q: number, j: number) => (q < 0.7 || j >= q ? 0 : Math.round(q - Math.sqrt(Math.max(0, q * q - (q - j - 0.5) ** 2))));
  begin(ctx);
  for (let y0 = top; y0 < bottom; y0++) {
    const [up, down] = [y0 - top, bottom - 1 - y0];
    run(y0, left + Math.max(inset(corner[0], up), inset(corner[3], down)), right - Math.max(inset(corner[1], up), inset(corner[2], down)));
  }
  lay(ctx, color);
}

export function stroke(ctx: Ctx, color: string, width: number, ...pts: number[]): void {
  const [a, b, c, d, e, f] = matrixOf(ctx);
  const size = width * Math.sqrt(Math.abs(a * d - b * c));
  begin(ctx);
  let last: [number, number] | null = null;
  for (let i = 0; i < pts.length; i += 2) {
    const next: [number, number] = [a * pts[i] + c * pts[i + 1] + e, b * pts[i] + d * pts[i + 1] + f];
    if (size < 1.6) line(last ?? next, next);
    else {
      round(next[0], next[1], size / 2, size / 2);
      if (last) {
        const [dx, dy] = [next[0] - last[0], next[1] - last[1]];
        const long = Math.hypot(dx, dy) || 1;
        const [u, v] = [(-dy / long) * (size / 2), (dx / long) * (size / 2)];
        polygon([last[0] + u, last[1] + v, next[0] + u, next[1] + v, next[0] - u, next[1] - v, last[0] - u, last[1] - v]);
      }
    }
    last = next;
  }
  lay(ctx, color);
}

/** One pixel wide, with no corners to it. */
function line(from: readonly [number, number], to: readonly [number, number]): void {
  let [x, y] = [Math.floor(from[0]), Math.floor(from[1])];
  const [tx, ty] = [Math.floor(to[0]), Math.floor(to[1])];
  const [dx, dy] = [Math.abs(tx - x), Math.abs(ty - y)];
  const [sx, sy] = [x < tx ? 1 : -1, y < ty ? 1 : -1];
  let err = dx - dy;
  for (let i = 0; i < 4000; i++) {
    run(y, x, x + 1);
    if (x === tx && y === ty) return;
    const twice = err * 2;
    if (twice > -dy) {
      err -= dy;
      x += sx;
    }
    if (twice < dx) {
      err += dx;
      y += sy;
    }
  }
}

/** Keeps what `draw` paints inside a box, to the pixel. */
export function within(ctx: Ctx, x: number, y: number, w: number, h: number, draw: () => void): void {
  const [a, , , d, e, f] = matrixOf(ctx);
  ctx.save();
  const back = ctx.getTransform();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.beginPath();
  ctx.rect(Math.round(a * x + e), Math.round(d * y + f), Math.round(a * w), Math.round(d * h));
  ctx.clip();
  ctx.setTransform(back);
  draw();
  ctx.restore();
}

/** The order in which the pixels of a four by four square give way to the next shade. */
const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const early = (x: number, y: number) => (DITHER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

type Paint = readonly [number, number, number, number];
export function paintOf(color: string): Paint {
  if (color[0] === '#') return [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)).concat(255) as unknown as Paint;
  const n = color.match(/[\d.]+/g)!.map(Number);
  return [n[0], n[1], n[2], (n[3] ?? 1) * 255];
}

const fades = new Map<string, HTMLCanvasElement>();

/**
 * A fade down a box, from one colour to another through a handful of shades,
 * each let into the next by dots, which is how a sunset was done with
 * thirty-two colours.
 */
export function fade(ctx: Ctx, x: number, y: number, w: number, h: number, ...stops: string[]): void {
  const [a, , , d, e, f] = matrixOf(ctx);
  const left = Math.round(a * x + e);
  const top = Math.round(d * y + f);
  const long = Math.max(1, Math.round(d * h));
  const key = `${long} ${top & 3} ${stops.join()}`;
  let tile = fades.get(key);
  if (!tile) {
    tile = document.createElement('canvas');
    tile.width = 4;
    tile.height = long;
    const c = tile.getContext('2d')!;
    const image = c.createImageData(4, long);
    const paints = stops.map(paintOf);
    const shades = Math.max(3, Math.min(7 * (stops.length - 1), Math.round(long / 5)));
    for (let j = 0; j < long; j++) {
      for (let i = 0; i < 4; i++) {
        const k = Math.min(shades, Math.floor(((j + 0.5) / long) * shades + early(i, j + (top & 3)) - 0.01)) / shades;
        const s = Math.min(paints.length - 2, Math.floor(k * (paints.length - 1)));
        const t = k * (paints.length - 1) - s;
        for (let q = 0; q < 4; q++) image.data[(j * 4 + i) * 4 + q] = Math.round(paints[s][q] + (paints[s + 1][q] - paints[s][q]) * t);
      }
    }
    c.putImageData(image, 0, 0);
    if (fades.size > 60) fades.clear();
    fades.set(key, tile);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, top);
  ctx.fillStyle = ctx.createPattern(tile, 'repeat')!;
  ctx.fillRect(left, 0, Math.round(a * w), long);
  ctx.restore();
}

/** Light round a lamp, a fire or a window, in rings. */
export function glow(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  for (const [k, a] of [[1, 0.07], [0.74, 0.08], [0.5, 0.1], [0.28, 0.14]]) oval(ctx, `rgba(${color},${a})`, x, y, r * k);
}

/** A sheet of one colour, thick or thin from place to place by `much`, in dots. Sizes and places are in pixels. */
export function veil(w: number, h: number, color: string, shades: number, much: (x: number, y: number) => number): HTMLCanvasElement {
  const sheet = document.createElement('canvas');
  sheet.width = w;
  sheet.height = h;
  const c = sheet.getContext('2d')!;
  const image = c.createImageData(w, h);
  const [red, green, blue] = paintOf(color);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      image.data[i] = red;
      image.data[i + 1] = green;
      image.data[i + 2] = blue;
      image.data[i + 3] = (Math.floor(Math.min(1, Math.max(0, much(x, y))) * shades + early(x, y)) / shades) * 255;
    }
  }
  c.putImageData(image, 0, 0);
  return sheet;
}

/** Copies a finished picture in at the nearest whole pixel to a place, by the point of it that stands there. */
export function stamp(ctx: Ctx, picture: CanvasImageSource, x: number, y: number, ox: number, oy: number, turn = 0): void {
  const [a, b, c, d, e, f] = matrixOf(ctx);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, Math.round(a * x + c * y + e), Math.round(b * x + d * y + f));
  ctx.imageSmoothingEnabled = false;
  if (turn) ctx.rotate((Math.round((turn / Math.PI) * 8) * Math.PI) / 8);
  ctx.drawImage(picture, -ox, -oy);
  ctx.restore();
}

/** Darkens a colour towards the ink everything is drawn round with. */
export const inkOf = (r: number, g: number, b: number): [number, number, number] => [r * 0.3 + 12, g * 0.24 + 8, b * 0.3 + 18];

/** Draws a line of ink round whatever is solid in a picture, in a darker shade of what it goes round. */
export function outline(c: Ctx): void {
  const { width: w, height: h } = c.canvas;
  const from = c.getImageData(0, 0, w, h);
  const to = new ImageData(new Uint8ClampedArray(from.data), w, h);
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && from.data[(y * w + x) * 4 + 3] > 200;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (solid(x, y)) continue;
      const by = [[0, 1], [1, 0], [-1, 0], [0, -1]].find(([dx, dy]) => solid(x + dx, y + dy));
      if (!by) continue;
      const i = (y * w + x) * 4;
      const j = ((y + by[1]) * w + x + by[0]) * 4;
      to.data.set(inkOf(from.data[j], from.data[j + 1], from.data[j + 2]), i);
      to.data[i + 3] = 255;
    }
  }
  c.putImageData(to, 0, 0);
}

interface Cut { picture: HTMLCanvasElement; frame: number }
const cuts = new Map<string, Cut>();

/**
 * Something that moves, painted on a sheet of its own, inked round, and kept
 * until its next frame. `box` is how far it reaches left, up, right and down
 * of the point it stands on.
 */
export function inked(ctx: Ctx, name: string, frame: number, x: number, y: number, box: readonly [number, number, number, number], draw: (c: Ctx) => void): void {
  const [l, t, r, b] = box;
  let cut = cuts.get(name);
  if (!cut) {
    const picture = document.createElement('canvas');
    picture.width = Math.ceil((l + r) / PIXEL) + 2;
    picture.height = Math.ceil((t + b) / PIXEL) + 2;
    cut = { picture, frame: NaN };
    cuts.set(name, cut);
  }
  if (cut.frame !== frame) {
    cut.frame = frame;
    const c = cut.picture.getContext('2d', { willReadFrequently: true })!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cut.picture.width, cut.picture.height);
    c.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 1 + Math.ceil(l / PIXEL), 1 + Math.ceil(t / PIXEL));
    draw(c);
    c.setTransform(1, 0, 0, 1, 0, 0);
    outline(c);
  }
  stamp(ctx, cut.picture, x, y, 1 + Math.ceil(l / PIXEL), 1 + Math.ceil(t / PIXEL));
}
