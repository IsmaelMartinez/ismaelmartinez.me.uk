/**
 * Cascade's seven block surfaces. Each piece is a material as well as a
 * colour (ice, gold, amethyst, leaf, brick, wave, timber), so two pieces
 * never have to be told apart by hue alone.
 *
 * A face is painted once per device ratio into a sheet and blitted after
 * that, which is what lets it carry this much detail with two hundred of
 * them on screen.
 */
import { shadeColor } from '../engine';

export const TILE = 24;
/** The NEXT window shows its piece a little smaller than the well does. */
export const PREVIEW_TILE = 20;

/** Face colour per stored cell value (piece id + 1). */
export const CELL_COLORS = [
  '',
  '#2bd4ee', // I, ice
  '#ffcf1f', // O, gold
  '#b264ff', // T, amethyst
  '#52dc6a', // S, leaf
  '#ff4d5e', // Z, brick
  '#4a8dff', // J, wave
  '#ff9838' // L, timber
];
const CELL_LIT = CELL_COLORS.map(c => (c ? shadeColor(c, 1.45) : ''));
const CELL_DEEP = CELL_COLORS.map(c => (c ? shadeColor(c, 0.72) : ''));
const CELL_EDGE = CELL_COLORS.map(c => (c ? shadeColor(c, 0.34) : ''));

type G = CanvasRenderingContext2D;

function line(g: G, points: readonly (readonly [number, number])[], close = false): void {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (close) g.closePath();
}

function facet(g: G, colour: string, points: readonly (readonly [number, number])[]): void {
  g.fillStyle = colour;
  line(g, points, true);
  g.fill();
}

/** The motif on each face, in a 24-unit square; index is the cell value. */
const MOTIFS: ReadonlyArray<(g: G) => void> = [
  () => {},
  // Ice: slanted shafts of light through it, and a hairline crack.
  g => {
    facet(g, 'rgba(255, 255, 255, 0.5)', [[3, 14], [14, 3], [18, 3], [3, 18]]);
    facet(g, 'rgba(255, 255, 255, 0.3)', [[8, 21], [21, 8], [21, 10], [10, 21]]);
    g.strokeStyle = 'rgba(4, 90, 130, 0.55)';
    g.lineWidth = 1;
    line(g, [[20, 13], [16, 15], [17, 18], [13, 21]]);
    g.stroke();
  },
  // Gold: a struck coin plate with a raised diamond.
  g => {
    g.strokeStyle = 'rgba(150, 88, 0, 0.75)';
    g.lineWidth = 1.2;
    g.strokeRect(6.5, 6.5, 11, 11);
    g.strokeStyle = 'rgba(255, 250, 200, 0.85)';
    g.lineWidth = 1;
    line(g, [[7.5, 17], [7.5, 7.5], [17, 7.5]]);
    g.stroke();
    facet(g, '#fff3a6', [[12, 8.6], [8.6, 12], [12, 12]]);
    facet(g, '#ffe35c', [[12, 8.6], [15.4, 12], [12, 12]]);
    facet(g, '#e09a00', [[8.6, 12], [12, 15.4], [12, 12]]);
    facet(g, '#b87400', [[15.4, 12], [12, 15.4], [12, 12]]);
  },
  // Amethyst: a cut stone, each facet catching the light differently.
  g => {
    facet(g, 'rgba(255, 255, 255, 0.42)', [[3, 3], [21, 3], [16, 8], [8, 8]]);
    facet(g, 'rgba(255, 255, 255, 0.2)', [[3, 3], [8, 8], [8, 16], [3, 21]]);
    facet(g, 'rgba(60, 0, 120, 0.24)', [[21, 3], [21, 21], [16, 16], [16, 8]]);
    facet(g, 'rgba(60, 0, 120, 0.42)', [[3, 21], [8, 16], [16, 16], [21, 21]]);
    facet(g, 'rgba(255, 255, 255, 0.3)', [[8, 8], [16, 8], [8, 16]]);
  },
  // Leaf: one leaf corner to corner, with its veins.
  g => {
    g.fillStyle = 'rgba(10, 104, 44, 0.6)';
    g.beginPath();
    g.moveTo(5, 19);
    g.quadraticCurveTo(4, 6, 19.5, 4.5);
    g.quadraticCurveTo(19, 19, 5, 19);
    g.fill();
    g.strokeStyle = 'rgba(214, 255, 190, 0.9)';
    g.lineWidth = 1.1;
    line(g, [[4, 20], [17, 7]]);
    g.stroke();
    g.lineWidth = 0.8;
    g.beginPath();
    for (const [x, y] of [[8, 16], [11, 13], [14, 10]]) {
      g.moveTo(x, y);
      g.lineTo(x - 0.4, y - 4);
      g.moveTo(x, y);
      g.lineTo(x + 4, y + 0.4);
    }
    g.stroke();
  },
  // Brick: three courses, one of them a shade off.
  g => {
    g.fillStyle = 'rgba(255, 190, 170, 0.4)';
    g.fillRect(3, 3, 9, 5.4);
    g.fillRect(16, 9.4, 5, 5.2);
    g.fillStyle = 'rgba(110, 0, 24, 0.34)';
    g.fillRect(5, 9.4, 10, 5.2);
    g.fillRect(13, 15.6, 8, 5.4);
    g.strokeStyle = 'rgba(255, 222, 208, 0.92)';
    g.lineWidth = 1.2;
    g.beginPath();
    for (const [x0, y0, x1, y1] of [
      [2, 9, 22, 9], [2, 15, 22, 15], [12.5, 2, 12.5, 9], [5, 9, 5, 15], [15.5, 9, 15.5, 15], [12.5, 15, 12.5, 22]
    ]) {
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
    }
    g.stroke();
  },
  // Wave: rolling crests, foam on the top one.
  g => {
    for (const [y, colour, w] of [
      [9.5, 'rgba(255, 255, 255, 0.95)', 1.8],
      [14.5, 'rgba(190, 222, 255, 0.85)', 1.4],
      [19, 'rgba(10, 40, 140, 0.6)', 1.4]
    ] as const) {
      g.strokeStyle = colour;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(3, y);
      g.quadraticCurveTo(6, y - 5, 9, y);
      g.quadraticCurveTo(12, y - 5, 15, y);
      g.quadraticCurveTo(18, y - 5, 21, y);
      g.stroke();
    }
  },
  // Timber: long grain bending round a knot.
  g => {
    g.strokeStyle = 'rgba(140, 58, 0, 0.7)';
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(3, 6.5);
    g.quadraticCurveTo(13, 4, 21, 7);
    g.moveTo(3, 11);
    g.quadraticCurveTo(8, 11, 9.5, 9.2);
    g.quadraticCurveTo(14, 5.5, 21, 11);
    g.moveTo(3, 15);
    g.quadraticCurveTo(9, 15, 11, 17);
    g.quadraticCurveTo(15, 18.6, 21, 15);
    g.moveTo(3, 19.5);
    g.quadraticCurveTo(12, 21, 21, 19);
    g.stroke();
    g.beginPath();
    g.ellipse(14, 12.6, 3.4, 2.6, 0, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = 'rgba(120, 46, 0, 0.85)';
    g.beginPath();
    g.ellipse(14, 12.6, 1.4, 1, 0, 0, Math.PI * 2);
    g.fill();
  }
];

/** Paints one face at the origin, `size` logical pixels square. */
function paintTile(g: G, v: number, size: number): void {
  g.save();
  g.scale(size / TILE, size / TILE);
  // A tinted edge rather than a black one: it still parts two neighbours of
  // the same colour, without drawing a black grid over the stack.
  g.fillStyle = CELL_EDGE[v];
  g.fillRect(0, 0, 24, 24);
  const face = g.createLinearGradient(0, 1, 0, 23);
  face.addColorStop(0, CELL_LIT[v]);
  face.addColorStop(0.35, CELL_COLORS[v]);
  face.addColorStop(1, CELL_DEEP[v]);
  g.fillStyle = face;
  g.fillRect(1, 1, 22, 22);
  MOTIFS[v](g);
  facet(g, 'rgba(255, 255, 255, 0.62)', [[1, 1], [23, 1], [21, 3], [3, 3], [3, 21], [1, 23]]);
  facet(g, 'rgba(0, 0, 0, 0.3)', [[23, 23], [1, 23], [3, 21], [21, 21], [21, 3], [23, 1]]);
  g.fillStyle = 'rgba(255, 255, 255, 0.95)';
  g.fillRect(4, 4, 3, 1.6);
  g.fillRect(4, 4, 1.6, 3);
  g.restore();
}

export interface TileSheet {
  rebuild(dpr: number): void;
  /** Blits a face at whole logical coordinates, optionally shrunk about its centre. */
  draw(ctx: G, x: number, y: number, v: number, size?: number, scale?: number): void;
}

export function createTileSheet(): TileSheet {
  let sheet: HTMLCanvasElement | null = null;
  let ratio = 1;
  return {
    rebuild(dpr) {
      ratio = dpr;
      sheet = null;
      const next = document.createElement('canvas');
      next.width = 7 * TILE * dpr;
      next.height = (TILE + PREVIEW_TILE) * dpr;
      // Opaque, so two hundred blits are copies rather than blends.
      const g = next.getContext('2d', { alpha: false });
      if (!g) return;
      g.scale(dpr, dpr);
      for (let v = 1; v <= 7; v++) {
        g.save();
        g.translate((v - 1) * TILE, 0);
        paintTile(g, v, TILE);
        g.translate(0, TILE);
        paintTile(g, v, PREVIEW_TILE);
        g.restore();
      }
      sheet = next;
    },
    draw(ctx, x, y, v, size = TILE, scale = 1) {
      const inset = (size * (1 - scale)) / 2;
      if (!sheet) {
        ctx.save();
        ctx.translate(x + inset, y + inset);
        paintTile(ctx, v, size * scale);
        ctx.restore();
        return;
      }
      const row = size === PREVIEW_TILE ? TILE : 0;
      // At full size a face lands pixel for pixel and wants no filtering.
      if (scale !== 1) ctx.imageSmoothingEnabled = true;
      ctx.drawImage(
        sheet,
        (v - 1) * TILE * ratio,
        row * ratio,
        size * ratio,
        size * ratio,
        x + inset,
        y + inset,
        size * scale,
        size * scale
      );
      if (scale !== 1) ctx.imageSmoothingEnabled = false;
    }
  };
}
