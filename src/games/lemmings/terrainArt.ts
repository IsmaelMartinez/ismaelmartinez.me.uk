/**
 * How Critter Rescue's ground is painted.
 *
 * The rules live on a 320x200 grid of materials (bitmap.ts) and nothing here
 * changes one cell of it. This module cuts that grid out of rendered rock at
 * `PX` pixels to a cell: a body per act, a surface (turf, sand, snow, coping)
 * on ground the level was authored with, whatever hangs from an underside, a
 * dark back wall where the crowd has dug, planks and riveted steel.
 *
 * The light is worked out here, because it depends on the shape: a blurred
 * copy of the grid gives every edge a slope, and the slope is lit from the
 * upper left like the pictures. Digging therefore rounds and lights its own
 * edges as it goes.
 *
 * The line a critter walks on is drawn exactly where the rules have it. Only
 * sides and undersides are roughened, by less than a cell.
 *
 * Edits come several times a second while a critter digs, so `update` finds
 * the cells that changed and repaints only their neighbourhoods.
 */
import { AIR, BRIDGE, EARTH, STEEL } from './bitmap';
import { CRUST_DOWN, CRUST_UP, HANG, KIT, PX, type ActArt, type SharedArt } from './art';
import { LEVEL_W as W, LEVEL_H as H } from './levels';

const AW = W * PX;
const AH = H * PX;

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

type Rgb = readonly [number, number, number];

interface Look {
  /** Plain colours, until the pictures come. */
  body: Rgb;
  crust: Rgb;
  /** What the back of a hole sinks towards, and how much rock still shows. */
  hollow: Rgb;
  /** How far an unwalked edge wanders, in cells. */
  rough: number;
  /** The warmth of light on an edge and of the shade under one. */
  shade: Rgb;
}

const LOOKS: Look[] = [
  { body: [138, 90, 58], crust: [111, 191, 44], hollow: [44, 25, 20], rough: 0.95, shade: [38, 18, 24] },
  { body: [217, 122, 68], crust: [251, 220, 154], hollow: [74, 32, 26], rough: 0.75, shade: [72, 20, 26] },
  { body: [108, 190, 236], crust: [251, 253, 255], hollow: [20, 62, 112], rough: 0.7, shade: [14, 50, 110] },
  { body: [190, 150, 145], crust: [240, 210, 182], hollow: [40, 22, 44], rough: 0.4, shade: [44, 18, 50] }
];

type Pixels = Uint8ClampedArray;

/** Cuts one view of a sheet out as pixels, or null where there is no canvas. */
function cut(img: HTMLImageElement, sx: number, sy: number, w: number, h: number): Pixels | null {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  if (!c) return null;
  c.drawImage(img, sx, sy, w, h, 0, 0, w, h);
  return c.getImageData(0, 0, w, h)?.data ?? null;
}

const BLUR = 2; // cells the light's blur reaches, twice over
const DEEP = 26; // cells the ground takes to darken fully
const NONE = 255;
/** Cells round an edit that its light, its surface and its roots can reach. */
const PAD_X = BLUR * 2 + 3; // the light falls slantwise, so its blur is read up to three cells to one side
const PAD_UP = CRUST_UP + 1;
const PAD_DOWN = HANG + 1;
const TILE = 16;
/** Cells over which turf thins away towards bare rock. */
const FRAY = 4;

export interface TerrainArt {
  /**
   * Takes a freshly built level: its cells are the authored ground. `under` is
   * a sheet of the same size laid beneath it, for what grows on the ground.
   */
  load(level: number, act: number, cells: Uint8Array, under: HTMLCanvasElement): void;
  /** Puts pictures on the ground, whenever they arrive. */
  dress(shared: SharedArt | null, art: ActArt | null): void;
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
  /** How solid the neighbourhood of each cell is, 0 to 1. */
  const mass = new Float32Array(W * H);
  /** For a solid cell, cells down from its surface; for air, cells up from one. */
  const above = new Uint8Array(W * H);
  /** For air, cells down from an authored underside. */
  const below = new Uint8Array(W * H);
  /** For a solid cell, cells down from a surface the level grew, planks laid on it or not. */
  const grown = new Uint8Array(W * H);
  // How far each authored cell is from open air, which is what darkens it.
  // Taken once, so digging never re-shades the ground round it.
  const depth = new Float32Array(W * H);
  let sheet: HTMLCanvasElement | null = null;
  let look = LOOKS[0];
  let level = 0;
  let art: ActArt | null = null;
  let body: Pixels | null = null;
  let crust: Pixels | null = null;
  let under: Pixels | null = null;
  let metal: Pixels | null = null;
  let dressedFor = '';

  const at = (x: number, y: number) =>
    seen[(y < 0 ? 0 : y >= H ? H - 1 : y) * W + (x < 0 ? 0 : x >= W ? W - 1 : x)] !== AIR ? 1 : 0;

  function sound() {
    const from = (x: number, y: number) => (x < 0 || x >= W || y >= H ? DEEP : y < 0 ? 0 : depth[y * W + x]);
    for (let i = 0; i < depth.length; i++) depth[i] = authored[i] === AIR ? 0 : DEEP;
    for (const s of [1, -1]) {
      for (let n = 0; n < depth.length; n++) {
        const i = s > 0 ? n : depth.length - 1 - n;
        if (!depth[i]) continue;
        const x = i % W;
        const y = (i / W) | 0;
        depth[i] = Math.min(depth[i], from(x - s, y) + 1, from(x, y - s) + 1, from(x - s, y - s) + 1.41, from(x + s, y - s) + 1.41);
      }
    }
  }

  /** Works out the light, surfaces and undersides of a box of cells. */
  function measure(x0: number, y0: number, x1: number, y1: number) {
    // Two box blurs, the first over a box that much bigger.
    const bw = x1 - x0 + BLUR * 2;
    const bh = y1 - y0 + BLUR * 2;
    const once = new Float32Array(bw * bh);
    const n = (BLUR * 2 + 1) ** 2;
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        let t = 0;
        for (let j = -BLUR; j <= BLUR; j++) {
          for (let i = -BLUR; i <= BLUR; i++) t += at(x0 - BLUR + x + i, y0 - BLUR + y + j);
        }
        once[y * bw + x] = t / n;
      }
    }
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        let t = 0;
        const o = (y - y0) * bw + (x - x0);
        for (let j = 0; j <= BLUR * 2; j++) for (let i = 0; i <= BLUR * 2; i++) t += once[o + j * bw + i];
        const i = y * W + x;
        mass[i] = t / n;
        above[i] = below[i] = NONE;
        grown[i] = NONE;
        if (seen[i] !== AIR) {
          let k = 0;
          while (k < CRUST_DOWN && y - k - 1 >= 0 && seen[i - (k + 1) * W] !== AIR) k++;
          if (k < CRUST_DOWN) above[i] = k;
          if (authored[i] === EARTH) {
            k = 0;
            while (k < CRUST_DOWN && y - k - 1 >= 0 && authored[i - (k + 1) * W] === EARTH && seen[i - (k + 1) * W] !== AIR) k++;
            if (k < CRUST_DOWN && (y - k < 1 || authored[i - (k + 1) * W] === AIR)) grown[i] = k;
          }
          continue;
        }
        for (let k = 1; k <= CRUST_UP && y + k < H; k++) {
          const j = i + k * W;
          if (seen[j] === AIR) {
            if (authored[j] !== AIR) break;
            continue;
          }
          if (seen[j] === EARTH) above[i] = k - 1;
          break;
        }
        for (let k = 1; k <= HANG && y - k >= 0; k++) {
          const j = i - k * W;
          if (seen[j] === AIR) {
            if (authored[j] !== AIR) break;
            continue;
          }
          if (seen[j] === EARTH) below[i] = k - 1;
          break;
        }
      }
    }
  }

  /** The blurred mass at a place in cells, from the four cells round it. */
  function massAt(u: number, v: number): number {
    const x = Math.floor(u);
    const y = Math.floor(v);
    const fx = u - x;
    const fy = v - y;
    const xa = x < 0 ? 0 : x >= W ? W - 1 : x;
    const xb = x + 1 < 0 ? 0 : x + 1 >= W ? W - 1 : x + 1;
    const ya = (y < 0 ? 0 : y >= H ? H - 1 : y) * W;
    const yb = (y + 1 < 0 ? 0 : y + 1 >= H ? H - 1 : y + 1) * W;
    const t = mass[ya + xa] * (1 - fx) + mass[ya + xb] * fx;
    return t + (mass[yb + xa] * (1 - fx) + mass[yb + xb] * fx - t) * fy;
  }

  /** How far the authored ground at a place in cells is from open air, eased between cells. */
  function depthAt(u: number, v: number): number {
    const x = Math.floor(u);
    const y = Math.floor(v);
    const from = (a: number, b: number) => (a < 0 || a >= W || b >= H ? DEEP : b < 0 ? 0 : depth[b * W + a]);
    const t = from(x, y) + (from(x + 1, y) - from(x, y)) * (u - x);
    const s = from(x, y + 1) + (from(x + 1, y + 1) - from(x, y + 1)) * (u - x);
    return t + (s - t) * (v - y);
  }

  /** Whether turf stops at a cell: rock with no surface of its own, a wall or a fresh floor. */
  const bare = (x: number, i: number) => x >= 0 && x < W && i < W * H && seen[i] === EARTH && grown[i] === NONE;
  /** Whether blades stop at a cell of ground: that, or a drop, or a wall standing on it. */
  const ends = (x: number, i: number) => x >= 0 && x < W && (seen[i] === AIR || grown[i] !== 0 || seen[i - W] !== AIR);

  /** Cells from `i` to where its turf stops on each side, up to `FRAY`. */
  function reach(x: number, i: number, stops: (x: number, i: number) => boolean): [number, number] {
    let l = 1;
    while (l <= FRAY && !stops(x - l, i - l)) l++;
    let r = 1;
    while (r <= FRAY && !stops(x + r, i + r)) r++;
    return [l > FRAY ? NONE : l - 1, r > FRAY ? NONE : r - 1];
  }

  function paint(x0: number, y0: number, x1: number, y1: number) {
    if (!ctx || !image) return;
    x0 = Math.max(0, x0);
    y0 = Math.max(0, y0);
    x1 = Math.min(W, x1);
    y1 = Math.min(H, y1);
    if (x1 <= x0 || y1 <= y0) return;
    measure(x0, y0, x1, y1);
    const d = image.data;
    const { hollow, shade, rough } = look;
    for (let cy = y0; cy < y1; cy++) {
      for (let cx = x0; cx < x1; cx++) {
        const i = cy * W + cx;
        const here = seen[i] !== AIR;
        const m = mass[i];
        // Rock that has been dug has a back wall behind it; an outer edge has sky.
        let wasEarth = authored[i] === EARTH && !here;
        // Open sky, with nothing near it.
        if (!here && m === 0 && above[i] === NONE && below[i] === NONE && !wasEarth) {
          for (let fy = 0; fy < PX; fy++) {
            const o = ((cy * PX + fy) * AW + cx * PX) * 4;
            for (let k = 3; k < PX * 4; k += 4) d[o + k] = 0;
          }
          continue;
        }
        const edge = m > 0 && m < 1;
        // Made things keep their straight edges.
        let made = false;
        if (edge) {
          for (let j = -1; j <= 1 && !made; j++) {
            for (let k = -1; k <= 1 && !made; k++) {
              const q = seen[Math.min(H - 1, Math.max(0, cy + j)) * W + Math.min(W - 1, Math.max(0, cx + k))];
              made = q === BRIDGE || q === STEEL;
            }
          }
        }
        // Only an underside may move up or down; a floor stays where it is.
        const frays = rough > 0.5;
        const turf = frays && here && grown[i] !== NONE ? reach(cx, i, bare) : null;
        const root = i + (above[i] + 1) * W;
        const blades = !here && above[i] !== NONE && root < W * H ? reach(cx, root, ends) : null;
        const hangs = edge && !made && at(cx, cy + 2) + at(cx, cy + 1) < at(cx, cy - 1) + at(cx, cy - 2);
        if (here && edge) {
          for (let j = -1; j <= 1 && !wasEarth; j++) {
            for (let k = -1; k <= 1 && !wasEarth; k++) {
              const q = Math.min(H - 1, Math.max(0, cy + j)) * W + Math.min(W - 1, Math.max(0, cx + k));
              wasEarth = authored[q] === EARTH && seen[q] === AIR;
            }
          }
        }
        for (let fy = 0; fy < PX; fy++) {
          for (let fx = 0; fx < PX; fx++) {
            const x = cx * PX + fx;
            const y = cy * PX + fy;
            const o = (y * AW + x) * 4;
            const u = (x + 0.5) / PX - 0.5;
            const v = (y + 0.5) / PX - 0.5;
            let cover = here ? 1 : 0;
            let from = i;
            if (edge) {
              let su = u;
              let sv = v;
              if (!made) {
                su += (noise(x / 7 + 40, y / 9) + noise(x / 3, y / 3.4 + 90) * 0.5 - 0.75) * rough * 1.5;
                if (hangs) sv += (noise(x / 8, y / 7 + 200) + noise(x / 3.2 + 60, y / 3) * 0.5 - 0.75) * rough * 1.5;
              }
              const ax = Math.floor(su);
              const ay = Math.floor(sv);
              const tx = su - ax;
              const ty = sv - ay;
              const a = at(ax, ay);
              const b = at(ax + 1, ay);
              const c = at(ax, ay + 1);
              const e = at(ax + 1, ay + 1);
              const f = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + e * tx) * ty;
              cover = Math.min(1, Math.max(0, (f - 0.5) * PX + 0.5));
              if (cover > 0 && !here) {
                // The nearest solid cell lends its colour.
                const nx = tx < 0.5 ? ax : ax + 1;
                const ny = ty < 0.5 ? ay : ay + 1;
                const ox = nx === ax ? ax + 1 : ax;
                const oy = ny === ay ? ay + 1 : ay;
                const [px, py] = at(nx, ny) ? [nx, ny] : at(ox, ny) ? [ox, ny] : at(nx, oy) ? [nx, oy] : [ox, oy];
                from = Math.min(H - 1, Math.max(0, py)) * W + Math.min(W - 1, Math.max(0, px));
              }
            }
            let r = 0;
            let g = 0;
            let bl = 0;
            let al = 0;
            if (cover < 1) {
              // The mouth of a hole is broken away, not ruled along the old surface.
              if (wasEarth && depthAt(u, v) > 0.72 + noise(x / 9, y / 9 + 500) * 1.5 + noise(x / 3, y / 3 + 540) * 0.5) {
                // The back of a hole, under the shadow of its own roof and left side.
                const dark = 1 - 0.62 * massAt(u - 1.6, v - 2.6);
                const k = 0.3 * dark;
                r = (body ? body[o] : look.body[0]) * k + hollow[0] * dark;
                g = (body ? body[o + 1] : look.body[1]) * k + hollow[1] * dark;
                bl = (body ? body[o + 2] : look.body[2]) * k + hollow[2] * dark;
                al = 1;
              } else if (above[i] !== NONE && crust && (wasEarth || !root || root >= W * H || grown[root] === 0)) {
                // Blades grow shorter towards a drop, a wall or bare ground.
                const near = blades ? Math.min(blades[0] === NONE ? NONE : blades[0] + (fx + 0.5) / PX, blades[1] === NONE ? NONE : blades[1] + 1 - (fx + 0.5) / PX) : NONE;
                const bend = near < FRAY ? (1 - near / FRAY) ** 2 : 0;
                const row = CRUST_UP * PX - 1 - (above[i] * PX + (PX - 1 - fy)) - Math.round(bend * CRUST_UP * PX * 0.8);
                if (row >= 0) {
                  const q = (row * AW + x) * 4;
                  r = crust[q];
                  g = crust[q + 1];
                  bl = crust[q + 2];
                  al = crust[q + 3] / 255;
                  // Thickest at the root, so that turf has no line across it.
                  const thick = Math.max(0, 1 - (CRUST_UP * PX - 1 - row) / 9);
                  al = 1 - (1 - al) ** (1 + 5 * thick);
                }
              } else if (below[i] !== NONE && under) {
                const q = ((below[i] * PX + fy) * AW + x) * 4;
                const k = 0.86;
                r = under[q] * k;
                g = under[q + 1] * k;
                bl = under[q + 2] * k;
                al = under[q + 3] / 255;
              }
            }
            if (cover > 0) {
              const kind = seen[from];
              const fromY = (from / W) | 0;
              const su = above[from] === NONE ? NONE : (above[from] + v + 0.5 - fromY) * PX; // pixels under the surface
              let R: number;
              let G: number;
              let B: number;
              let soft = 1; // how much the edge light may do
              if (kind === EARTH) {
                if (body) {
                  R = body[o];
                  G = body[o + 1];
                  B = body[o + 2];
                } else [R, G, B] = look.body;
                const k = 1.1 - (Math.min(DEEP, depthAt(u, v)) / DEEP) * 0.3;
                R *= k;
                G *= k;
                B *= k;
                const near = grown[from];
                if (near !== NONE) {
                  const line = Math.max(0, Math.floor((near + v + 0.5 - fromY) * PX));
                  if (crust && line < CRUST_DOWN * PX) {
                    const q = ((CRUST_UP * PX + line) * AW + x) * 4;
                    let t = crust[q + 3] / 255;
                    // Turf thins to nothing where a wall or a fresh floor begins; coping is cut square.
                    const gap = turf ? Math.min(turf[0] === NONE ? NONE : turf[0] + (fx + 0.5) / PX, turf[1] === NONE ? NONE : turf[1] + 1 - (fx + 0.5) / PX) : NONE;
                    if (gap < FRAY) {
                      const left = CRUST_DOWN * PX * (1 - (1 - gap / FRAY) ** 2.4) * (0.72 + 0.5 * noise(x / 5, 700)) - line;
                      t *= Math.min(1, Math.max(0, left / 5));
                    }
                    // The surface throws a little shade on what it overhangs.
                    const s = 1 - 0.42 * Math.max(0, 1 - line / (CRUST_DOWN * PX)) * (1 - t);
                    R = R * s * (1 - t) + crust[q] * t;
                    G = G * s * (1 - t) + crust[q + 1] * t;
                    B = B * s * (1 - t) + crust[q + 2] * t;
                    const lift = 1 + 0.16 * Math.max(0, 1 - line / 12);
                    R *= lift;
                    G *= lift;
                    B *= lift;
                    soft = 1 - t * 0.55;
                  } else if (!crust && line < 9) [R, G, B] = look.crust;
                } else if (su !== NONE && su >= 0) {
                  // Bare rock underfoot: trodden and in the shade of what is over it.
                  // It comes in gradually from the side, or the last bite would show as a square.
                  let open = 0;
                  for (let n = -3; n <= 3; n++) if (above[Math.max(0, from + n)] !== NONE) open += n === -3 ? 1 - (fx + 0.5) / PX : n === 3 ? (fx + 0.5) / PX : 1;
                  const s = 1 - 0.34 * (open / 6) * Math.max(0, 1 - su / (CRUST_DOWN * PX));
                  R *= s;
                  G *= s;
                  B *= s;
                  soft = 0.5;
                }
              } else if (metal) {
                let q: number;
                if (kind === BRIDGE) q = ((404 + Math.min(31, Math.max(0, Math.floor(su === NONE ? 31 : su)))) * 384 + (x % 384)) * 4;
                else if (su !== NONE && su < 19) q = ((384 + Math.max(0, Math.floor(su))) * 384 + (x % 192)) * 4;
                else q = ((y % 384) * 384 + (x % 384)) * 4;
                R = metal[q];
                G = metal[q + 1];
                B = metal[q + 2];
                soft = 0.7;
              } else [R, G, B] = kind === BRIDGE ? [226, 164, 84] : [142, 160, 184];
              if (edge) {
                const gx = massAt(u + 0.5, v) - massAt(u - 0.5, v);
                const gy = massAt(u, v + 0.5) - massAt(u, v - 0.5);
                const light = (gx * 1.5 + gy * 2.3) * soft;
                if (light > 0) {
                  const k = 1 + light;
                  R = R * k + 26 * light;
                  G = G * k + 22 * light;
                  B = B * k + 12 * light;
                } else {
                  const t = Math.min(0.72, -light * 1.35);
                  R += (shade[0] - R) * t;
                  G += (shade[1] - G) * t;
                  B += (shade[2] - B) * t;
                }
              }
              const out = cover + al * (1 - cover);
              r = (R * cover + r * al * (1 - cover)) / out;
              g = (G * cover + g * al * (1 - cover)) / out;
              bl = (B * cover + bl * al * (1 - cover)) / out;
              al = out;
            }
            d[o] = r;
            d[o + 1] = g;
            d[o + 2] = bl;
            d[o + 3] = al * 255;
          }
        }
      }
    }
    const box = [x0 * PX, y0 * PX, (x1 - x0) * PX, (y1 - y0) * PX] as const;
    ctx.putImageData(image, 0, 0, ...box);
    if (!sheet) return;
    ctx.globalCompositeOperation = 'destination-over';
    ctx.drawImage(sheet, ...box, ...box);
    ctx.globalCompositeOperation = 'source-over';
  }

  /** Reads the pixels this level needs out of the pictures it has. */
  function read() {
    const key = art ? `${art.act}/${level}` : '';
    if (key === dressedFor) return;
    dressedFor = key;
    body = crust = under = null;
    if (!art) return;
    // Every level is cut from its own stretch of the act's rock.
    const shift = ((level * 53) % 161) * PX;
    body = cut(art.body, shift, 0, AW, AH);
    crust = cut(art.kit, shift, KIT.crust[1], AW, KIT.crust[3]);
    under = cut(art.kit, shift, KIT.under[1], AW, KIT.under[3]);
  }

  return {
    load(nextLevel, act, cells, underSheet) {
      sheet = underSheet;
      look = LOOKS[act];
      level = nextLevel;
      if (art && art.act !== act) art = null;
      read();
      authored.set(cells);
      seen.set(cells);
      sound();
      paint(0, 0, W, H);
    },
    dress(shared, next) {
      if (shared && !metal) metal = cut(shared.metal, 0, 0, 384, 440);
      if (next) art = next;
      read();
      paint(0, 0, W, H);
    },
    update(cells) {
      // Changes far apart are separate boxes, not one that spans them.
      const boxes = new Map<number, [number, number, number, number]>();
      for (let i = 0; i < cells.length; i++) {
        if (cells[i] === seen[i]) continue;
        const x = i % W;
        const y = (i / W) | 0;
        seen[i] = cells[i];
        const key = ((y / TILE) | 0) * 64 + ((x / TILE) | 0);
        const b = boxes.get(key);
        if (!b) boxes.set(key, [x, y, x, y]);
        else {
          b[0] = Math.min(b[0], x);
          b[1] = Math.min(b[1], y);
          b[2] = Math.max(b[2], x);
          b[3] = Math.max(b[3], y);
        }
      }
      for (const [x0, y0, x1, y1] of boxes.values()) paint(x0 - PAD_X, y0 - PAD_UP, x1 + PAD_X + 1, y1 + PAD_DOWN + 1);
    },
    repaint: paint,
    draw(target) {
      target.drawImage(canvas, 0, 0, W, H);
    }
  };
}
