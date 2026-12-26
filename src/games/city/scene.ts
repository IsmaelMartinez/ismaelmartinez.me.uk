/**
 * Microcity's picture: an island in daylight, seen from above.
 *
 * Three layers make a frame. The *ground* (sea, shore, land, roads, plots) is
 * baked once per change of map, rotation or season. The *sprites* (every
 * building, tree and heap of rubble, painted by sprites.ts) are baked on first
 * sight and blitted back to front, with cars and people between them. What is
 * left moves and is drawn live: water, boats, smoke, flames, weather.
 *
 * Nothing in here decides anything. The scene reads the city and keeps its own
 * clock, and all its variety is `hash01`, so a seeded run plays out the same
 * whatever is drawn.
 */
import {
  blink,
  createStaticLayer,
  forEachTileBackToFront,
  hash01,
  isoProject,
  noise2,
  rotatedDims,
  rotatePoint,
  rotateTile,
  shadeColor,
  unrotateTile,
  type IsoView,
  type Rotation
} from '../engine';
import {
  createKit,
  drawBolt,
  drawFlame,
  HALF_H,
  HALF_W,
  paintSprite,
  SPRITE_H,
  SPRITE_OX,
  SPRITE_OY,
  SPRITE_W,
  spriteTop,
  VARIANTS,
  type Season
} from './sprites';
import { CITY_H, CITY_W, cityIdx, isRoad, isZone, type CityTile, type CityTileType, type ZoneType } from './tiles';
import type { Car } from './traffic';
import type { Tornado } from './disasters';
import { cloudShade, gritGrain, sea, turf } from './ground';

const ORIGIN_Y = 60;
// Quarter-turn rotations swap the grid's width and height, but W+H, and so the
// projected canvas size, stays put.
export const CANVAS_W = (CITY_W + CITY_H) * HALF_W;
export const CANVAS_H = (CITY_W + CITY_H) * HALF_H + ORIGIN_Y + 10;

export const makeView = (rot: Rotation): IsoView => ({
  halfW: HALF_W,
  halfH: HALF_H,
  originX: rotatedDims(CITY_W, CITY_H, rot).h * HALF_W,
  originY: ORIGIN_Y
});

/** Three months a season, and a new city is founded in spring. */
export const seasonOf = (month: number): Season => (Math.floor((month - 1) / 3) % 4) as Season;

/** How far the water lies below the land, in pixels. */
const DROP = 5;

type Pt = { x: number; y: number };
type Cell = CityTileType | 'sea';

export interface CityFrame {
  tiles: CityTile[];
  rotation: Rotation;
  view: IsoView;
  month: number;
  cars: Car[];
  /** Tiles alight. */
  burning: ReadonlySet<number>;
  powered: boolean[];
  /** Whether a tile touches a road; asked only for developed zones. */
  hasRoad(i: number): boolean;
  tornado: Tornado | null;
  /** Epicentre and strength (1 fading to 0) of the last earthquake. */
  crack: { idx: number; fade: number } | null;
}

const GRASS: [string, string][] = [
  ['#9ad970', '#8fd066'],
  ['#86cf5c', '#7cc654'],
  ['#dcd067', '#d0c95f'],
  ['#f1f7fb', '#e8f1f7']
];
const TUFT = ['#6fb84c', '#5fa844', '#c08a35', '#cddde8'];
const PLOT: Record<ZoneType, { base: string; edge: string }> = {
  res: { base: '#d3f2b4', edge: '#1f9a4d' },
  com: { base: '#c4e2fb', edge: '#1f74d1' },
  ind: { base: '#fdeca6', edge: '#d08a00' }
};
const SAND = '#f4e2ab';
const PEOPLE = ['#e5483f', '#2f6fd0', '#f0952b', '#7d5bc4', '#2f9e6a', '#e0588f', '#ffffff'];

/** Whether a view-grid cell shows water: rivers, bridges over them, and the open sea. */
const wet = (c: Cell): boolean => c === 'water' || c === 'bridge' || c === 'sea';

interface Walker {
  diag: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  phase: number;
  color: string;
}

interface Sprite {
  canvas: HTMLCanvasElement | null;
  type: CityTileType;
  level: number;
  variant: number;
  flip: boolean;
  season: Season;
}

/** Something upright on a road or a vacant plot. */
interface Prop {
  diag: number;
  at: Pt;
  kind: 'lamp' | 'tree' | ZoneType;
  salt: number;
}
const PROP_W = 28;
const PROP_H = 24;
const PROP_OX = 13;
const PROP_OY = 19;

export function createCityScene() {
  let dpr = 1;
  /** Ambient seconds: runs in menus and while the game is paused. */
  let t = 0;
  let lastDraw = 0;
  let frame: CityFrame | null = null;
  let dims = { w: CITY_W, h: CITY_H };
  let season: Season = 0;
  let signature = 0;
  /** The levels the walkers were last placed for. */
  let peopled = 0;
  let foam: [Pt, Pt][] = [];
  let swell: { x: number; y: number; w: number; beat: number; dim: number }[] = [];
  let islets: Pt[] = [];
  /** The country and the sea as last painted, and what they were painted for. */
  let turfArt: { key: string; image: HTMLCanvasElement } | null = null;
  let seaArt: { key: string; image: HTMLCanvasElement } | null = null;
  let walkers: Walker[] = [];
  let ducks: Pt[] = [];
  let props: Prop[] = [];
  const propArt = new Map<string, HTMLCanvasElement | null>();
  const sprites = new Map<string, Sprite>();
  const lanes = new WeakMap<Car, Pt>();

  // Levels as last drawn, so a tile that has just changed can rise into place.
  let seen: CityTile[] | null = null;
  const lastKey: string[] = [];
  const bornAt: number[] = [];

  const reduced =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  const P = (x: number, y: number, z = 0): Pt => {
    const p = isoProject(frame!.view, x, y);
    return { x: p.x, y: p.y - z };
  };
  const cell = (vx: number, vy: number): Cell => {
    if (vx < 0 || vy < 0 || vx >= dims.w || vy >= dims.h) return 'sea';
    const w = unrotateTile(vx, vy, CITY_W, CITY_H, frame!.rotation);
    return frame!.tiles[cityIdx(w.x, w.y)].type;
  };
  const roadCell = (vx: number, vy: number): boolean => {
    const c = cell(vx, vy);
    return c !== 'sea' && isRoad(c);
  };

  const quad = (g: CanvasRenderingContext2D, pts: Pt[], fill: string) => {
    g.fillStyle = fill;
    g.beginPath();
    pts.forEach((p, k) => (k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.closePath();
    g.fill();
  };
  const rect = (g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, fill: string, z = 0) =>
    quad(g, [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], fill);

  // --- The baked ground ---

  const ground = createStaticLayer(CANVAS_W, CANVAS_H, g => {
    if (frame) paintGround(g);
  });

  function paintGround(g: CanvasRenderingContext2D) {
    g.lineCap = 'round';
    g.lineJoin = 'round';
    foam = [];
    ducks = [];
    props = [];
    const key = `${season}.${dpr}`;
    if (turfArt?.key !== key) turfArt = { key, image: turf(CANVAS_W, CANVAS_H, dpr, season) };
    paintSea(g);
    paintIslet(g, 14, -6, true);
    paintIslet(g, 9, 20, false);
    paintCountry(g);
    forEachTileBackToFront(dims.w, dims.h, (vx, vy) => {
      const w = unrotateTile(vx, vy, CITY_W, CITY_H, frame!.rotation);
      const i = cityIdx(w.x, w.y);
      const type = frame!.tiles[i].type;
      if (type === 'water') paintWater(g, vx, vy, i);
      else paintLand(g, vx, vy, i, frame!.tiles[i]);
    });
    paintGrit(g);
  }

  /** Every dry tile as one path, or only the ones `pick` wants. */
  function landPath(g: CanvasRenderingContext2D, pick: (type: CityTileType) => boolean, inset = 0) {
    g.beginPath();
    forEachTileBackToFront(dims.w, dims.h, (vx, vy) => {
      const w = unrotateTile(vx, vy, CITY_W, CITY_H, frame!.rotation);
      const type = frame!.tiles[cityIdx(w.x, w.y)].type;
      if (!pick(type)) return;
      const c = [P(vx + inset, vy + inset), P(vx + 1 - inset, vy + inset), P(vx + 1 - inset, vy + 1 - inset), P(vx + inset, vy + 1 - inset)];
      c.forEach((p, k) => (k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      g.closePath();
    });
  }

  /** Open country under everything, in one piece: turf does not stop at a plot line. */
  function paintCountry(g: CanvasRenderingContext2D) {
    if (!turfArt) return;
    g.save();
    landPath(g, type => !wet(type));
    g.clip();
    g.drawImage(turfArt.image, 0, 0, CANVAS_W, CANVAS_H);
    g.restore();
  }

  /** Wear and grit over whatever is paved. */
  function paintGrit(g: CanvasRenderingContext2D) {
    g.save();
    landPath(g, type => isRoad(type) || !(type === 'empty' || type === 'tree' || type === 'park' || type === 'water' || type === 'res'));
    g.clip();
    g.globalCompositeOperation = 'overlay';
    g.globalAlpha = 0.55;
    g.drawImage(gritGrain(CANVAS_W, CANVAS_H), 0, 0, CANVAS_W, CANVAS_H);
    g.restore();
  }

  function paintSea(g: CanvasRenderingContext2D) {
    islets = [[14, -6], [9, 20]].map(([wx, wy]) => {
      const at = rotatePoint(wx, wy, CITY_W, CITY_H, frame!.rotation);
      return P(at.tx, at.ty, -DROP);
    });
    /** The view tile under a point of the picture at sea level, unrounded. */
    const over = (x: number, y: number) => {
      const a = (x - frame!.view.originX) / HALF_W;
      const b = (y - DROP - ORIGIN_Y) / HALF_H;
      return { x: (a + b) / 2, y: (b - a) / 2 };
    };
    const dry = (x: number, y: number) => {
      const at = over(x, y);
      if (!wet(cell(Math.floor(at.x), Math.floor(at.y)))) return true;
      return islets.some(c => Math.hypot((x - c.x) / 33, (y - c.y) / 15) < 1);
    };
    // Bridges are wet, so laying a road never moves the shore: this repaints
    // only for a turn of the map, winter, or a new screen.
    const key = `${frame!.rotation}.${season === 3}.${dpr}.${frame!.tiles.filter(tile => wet(tile.type)).length}`;
    if (seaArt?.key !== key) seaArt = { key, image: sea(CANVAS_W, CANVAS_H, dpr, season === 3, dry) };
    g.drawImage(seaArt.image, 0, 0, CANVAS_W, CANVAS_H);
    swell = [];
    for (let k = 0; k < 520; k++) {
      const x = hash01(k, 301) * CANVAS_W;
      const y = hash01(k, 302) * CANVAS_H;
      const at = over(x, y);
      const inland = at.x > -0.3 && at.y > -0.3 && at.x < dims.w + 0.3 && at.y < dims.h + 0.3;
      if (inland && [[-0.3, 0], [0.3, 0], [0, -0.3], [0, 0.3]].some(([dx, dy]) => !wet(cell(Math.floor(at.x + dx), Math.floor(at.y + dy))))) continue;
      if (islets.some(c => Math.hypot((x - c.x) / 44, (y - c.y) / 22) < 1)) continue;
      swell.push({ x, y, w: (inland ? 1.6 : 2.6) + hash01(k, 303) * (inland ? 2 : 5), beat: hash01(k, 304) * 6.28, dim: 0.4 + hash01(k, 305) * 0.6 });
    }
  }

  /** A rock out at sea, pinned to the world so it goes round with the map. */
  function paintIslet(g: CanvasRenderingContext2D, wx: number, wy: number, light: boolean) {
    const at = rotatePoint(wx, wy, CITY_W, CITY_H, frame!.rotation);
    const c = P(at.tx, at.ty, -DROP);
    const ring = (rx: number, ry: number, dy: number, fill: string) => {
      g.fillStyle = fill;
      g.beginPath();
      for (let k = 0; k <= 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const r = 1 + (hash01(k % 16, light ? 311 : 312) - 0.5) * 0.24;
        g.lineTo(c.x + Math.cos(a) * rx * r, c.y + dy + Math.sin(a) * ry * r);
      }
      g.closePath();
      g.fill();
    };
    ring(36, 16.4, 0.4, 'rgba(255, 255, 255, 0.55)');
    ring(33, 14.6, 0, '#8d6d4c');
    ring(32.4, 14.2, -1.4, '#c39a66');
    ring(32, 14, -3, season === 3 ? '#e4e9ea' : SAND);
    ring(26.6, 11.3, -3.8, shadeColor(GRASS[season][1], 0.86));
    ring(26, 11, -4.5, GRASS[season][0]);
    if (turfArt) {
      g.save();
      g.beginPath();
      g.ellipse(c.x, c.y - 4.5, 23.4, 9.8, 0, 0, Math.PI * 2);
      g.clip();
      g.drawImage(turfArt.image, 400 * dpr, 300 * dpr, 60 * dpr, 30 * dpr, c.x - 30, c.y - 19, 60, 30);
      g.restore();
    }
    // Boulders where the sea breaks on it.
    for (let k = 0; k < 9; k++) {
      const a = 0.2 + (k / 9) * Math.PI * 0.95;
      const x = c.x + Math.cos(a) * (31 + hash01(k, 313) * 4);
      const y = c.y + Math.sin(a) * (14 + hash01(k, 314) * 2);
      const r = 1.2 + hash01(k, 315) * 1.8;
      quad(g, [{ x: x - r, y }, { x: x - r * 0.6, y: y - r }, { x: x + r * 0.4, y: y - r * 1.1 }, { x: x + r, y: y - r * 0.2 }, { x: x + r * 0.7, y: y + r * 0.4 }], '#7d8590');
      quad(g, [{ x: x - r * 0.6, y: y - r }, { x: x + r * 0.4, y: y - r * 1.1 }, { x: x + r * 0.2, y: y - r * 0.5 }, { x: x - r * 0.7, y: y - r * 0.3 }], season === 3 ? '#ffffff' : '#c3cad1');
    }
    const view: IsoView = { halfW: HALF_W, halfH: HALF_H, originX: c.x, originY: c.y - 14.5 };
    const k = createKit(g, view, false, season);
    if (light) {
      k.tree(0.1, 0.9, 11, 3, true);
      k.solid(k.box(0.7, 0.62, 1.12, 0.94, 0, 6), '#ffffff');
      k.gable(k.box(0.7, 0.62, 1.12, 0.94, 0, 6), 5, '#5d7fb0', 'x', '#ffffff');
      k.drum(0.42, 0.42, 0.15, 0, 27, '#ffffff');
      k.ring(0.42, 0.42, 0.153, 5, 11, '#e2503c');
      k.ring(0.42, 0.42, 0.153, 17, 23, '#e2503c');
      k.drum(0.42, 0.42, 0.18, 27, 28.4, '#3f4a58', '#3f4a58');
      k.drum(0.42, 0.42, 0.1, 28.4, 33, '#ffe680', '#ffe680');
      const top = k.pt(0.42, 0.42, 33);
      quad(g, [{ x: top.x - 4, y: top.y + 0.6 }, { x: top.x, y: top.y - 5 }, { x: top.x + 4, y: top.y + 0.6 }, { x: top.x, y: top.y + 2 }], '#e2503c');
    } else {
      k.tree(0.1, 0.2, 14, 1, true);
      k.tree(0.62, 0.02, 12, 2);
      const hut = k.box(0.4, 0.42, 0.86, 0.8, 0, 6.5);
      k.shadow(hut);
      k.solid(hut, '#e39a5b');
      k.windows(hut, false, 2, 1, 1, 6, { fw: 0.4 });
      k.windows(hut, true, 2, 1, 1, 6, { fw: 0.4 });
      k.gable(hut, 6, '#3f9d95', 'x', '#e39a5b');
      k.tree(0.05, 0.86, 12, 7);
      k.tree(1.05, 0.3, 10, 9, true);
      // A jetty off the near shore.
      k.solid(k.box(0.86, 1, 0.98, 1.9, -1, 0.6), '#b98254', '#cf9a68');
    }
  }

  /** What floats or stands in a stretch of river; the water itself is the sea's. */
  function paintWater(g: CanvasRenderingContext2D, vx: number, vy: number, i: number) {
    const around = [cell(vx - 1, vy), cell(vx + 1, vy), cell(vx, vy - 1), cell(vx, vy + 1)];
    const roll = hash01(i, 94);
    const spot = P(vx + 0.3, vy + 0.34, -DROP);
    if (season === 3 && roll > 0.55) {
      // Ice floes.
      quad(g, [P(vx + 0.2, vy + 0.25, -DROP), P(vx + 0.6, vy + 0.18, -DROP), P(vx + 0.68, vy + 0.5, -DROP), P(vx + 0.3, vy + 0.62, -DROP)], '#eefaff');
      quad(g, [P(vx + 0.7, vy + 0.2, -DROP), P(vx + 0.86, vy + 0.26, -DROP), P(vx + 0.8, vy + 0.44, -DROP)], '#eefaff');
    } else if (roll < 0.14 && !around.every(wet)) {
      // Lily pads and a flower.
      for (let n = 0; n < 4; n++) {
        const c = P(vx + 0.2 + hash01(i, 95 + n) * 0.45, vy + 0.2 + hash01(i, 99 + n) * 0.45, -DROP);
        g.fillStyle = n % 2 ? '#4fb35a' : '#6cc764';
        g.beginPath();
        g.ellipse(c.x, c.y, 2.3, 1.2, 0, 0.5, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#ff9ec4';
      g.fillRect(spot.x - 0.8, spot.y - 1.4, 1.6, 1.4);
    } else if (roll < 0.24) {
      g.fillStyle = '#a7b0b8';
      g.beginPath();
      g.ellipse(spot.x, spot.y - 0.6, 3, 1.9, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#d5dce2';
      g.beginPath();
      g.ellipse(spot.x - 0.6, spot.y - 1.2, 1.9, 1, 0, 0, Math.PI * 2);
      g.fill();
    } else if (roll < 0.36) ducks.push(spot);
  }

  function paintLand(g: CanvasRenderingContext2D, vx: number, vy: number, i: number, tile: CityTile) {
    if (tile.type === 'bridge') {
      paintBridge(g, vx, vy);
      return;
    }
    const sides = [cell(vx - 1, vy), cell(vx + 1, vy), cell(vx, vy - 1), cell(vx, vy + 1)].map(wet);
    const paved = tile.type === 'road' || (tile.type !== 'empty' && tile.type !== 'tree' && tile.type !== 'park' && tile.type !== 'rubble');
    paintBank(g, vx, vy, sides, paved);

    if (isRoad(tile.type)) {
      paintRoad(g, vx, vy, i, 0);
      return;
    }
    if (!paved) {
      const beach = (from: Pt, to: Pt, inX: number, inY: number) => {
        // Sand up to a wandering line, damp where it meets the water.
        for (const [tone, wide] of [[season === 3 ? '#d9dcd2' : shadeColor(SAND, 0.93), 0.2], [season === 3 ? '#eceae0' : SAND, 0.15]] as const) {
          const a = P(from.x, from.y);
          const b = P(to.x, to.y);
          g.fillStyle = tone;
          g.beginPath();
          g.moveTo(a.x, a.y);
          g.lineTo(b.x, b.y);
          for (let k = 6; k >= 0; k--) {
            const q = k / 6;
            const x = from.x + (to.x - from.x) * q;
            const y = from.y + (to.y - from.y) * q;
            // Rolled from where it lies, so the line meets itself at a plot's end.
            const deep = wide * (0.62 + noise2(x * 2.6 + inX * 3, y * 2.6 + inY * 5, 81) * 0.95);
            const p = P(x + inX * deep, y + inY * deep);
            g.lineTo(p.x, p.y);
          }
          g.closePath();
          g.fill();
        }
      };
      if (sides[0]) beach({ x: vx, y: vy }, { x: vx, y: vy + 1 }, 1, 0);
      if (sides[1]) beach({ x: vx + 1, y: vy }, { x: vx + 1, y: vy + 1 }, -1, 0);
      if (sides[2]) beach({ x: vx, y: vy }, { x: vx + 1, y: vy }, 0, 1);
      if (sides[3]) beach({ x: vx, y: vy + 1 }, { x: vx + 1, y: vy + 1 }, 0, -1);
      paintMeadow(g, vx, vy, i, tile.type === 'empty');
    }
    if (tile.type === 'rubble') rect(g, vx + 0.02, vy + 0.02, vx + 0.98, vy + 0.98, season === 3 ? '#cfcdd0' : '#b5a48f');
    if (tile.type === 'park') {
      rect(g, vx + 0.03, vy + 0.03, vx + 0.97, vy + 0.97, ['rgba(190, 240, 130, 0.5)', 'rgba(160, 232, 110, 0.5)', 'rgba(240, 214, 110, 0.5)', 'rgba(255, 255, 255, 0.5)'][season]);
      g.strokeStyle = season === 3 ? '#dfe3e0' : '#f2e2b8';
      g.lineWidth = 3;
      g.beginPath();
      const a = P(vx + 0.06, vy + 0.6);
      const b = P(vx + 0.6, vy + 0.94);
      const m = P(vx + 0.5, vy + 0.6);
      g.moveTo(a.x, a.y);
      g.quadraticCurveTo(m.x, m.y, b.x, b.y);
      g.stroke();
    } else if (isZone(tile.type)) {
      if (tile.level === 0) paintPlot(g, vx, vy, i, tile.type);
      else paintLot(g, vx, vy, tile.type);
    } else if (paved) paintLot(g, vx, vy, 'com');
    if (tile.type !== 'empty') return;
    // What a builder places by: a peg where four plots meet, not a drawn grid.
    const n = P(vx, vy);
    g.fillStyle = season === 3 ? 'rgba(60, 96, 140, 0.34)' : 'rgba(24, 66, 30, 0.34)';
    g.beginPath();
    g.ellipse(n.x, n.y, 1.1, 0.6, 0, 0, Math.PI * 2);
    g.fill();
  }

  /** The cut edge of the land where it meets water on a near side. */
  function paintBank(g: CanvasRenderingContext2D, vx: number, vy: number, sides: boolean[], stone: boolean) {
    const faces: [boolean, Pt, Pt, number][] = [
      [sides[3], P(vx, vy + 1), P(vx + 1, vy + 1), 1],
      [sides[1], P(vx + 1, vy + 1), P(vx + 1, vy), 0.78]
    ];
    for (const [open, a, b, light] of faces) {
      if (!open) continue;
      const strip = (from: number, to: number, color: string) =>
        quad(g, [{ x: a.x, y: a.y + from }, { x: b.x, y: b.y + from }, { x: b.x, y: b.y + to }, { x: a.x, y: a.y + to }], shadeColor(color, light));
      if (stone) {
        strip(0, DROP + 1, '#b9bec4');
        strip(0, 1.4, '#e4e2da');
        g.strokeStyle = 'rgba(60, 70, 85, 0.3)';
        g.lineWidth = 0.5;
        g.beginPath();
        for (let k = 1; k < 5; k++) {
          const x = a.x + ((b.x - a.x) * k) / 5;
          const y = a.y + ((b.y - a.y) * k) / 5;
          g.moveTo(x, y + 1.4);
          g.lineTo(x, y + DROP + 1);
        }
        g.stroke();
      } else {
        strip(0, DROP + 1, '#b27f50');
        strip(1.6, 2.6, '#c9975f');
        strip(DROP - 1.9, DROP + 1, '#83593a');
        // Stones and hollows in the cut, and the turf hanging over it unevenly.
        for (let k = 0; k < 9; k++) {
          const salt = Math.round(a.x * 3 + a.y * 7);
          const q = (k + hash01(k, salt)) / 9;
          const x = a.x + (b.x - a.x) * q;
          const y = a.y + (b.y - a.y) * q;
          if (k % 3 === 0) {
            const r = 0.9 + hash01(k, salt + 1) * 1.3;
            quad(g, [{ x: x - r, y: y + DROP + 0.9 }, { x: x - r * 0.5, y: y + DROP - r }, { x: x + r * 0.6, y: y + DROP - r * 0.9 }, { x: x + r, y: y + DROP + 0.9 }], shadeColor('#a59a8c', light));
          }
          g.fillStyle = shadeColor(season === 3 ? '#ffffff' : TUFT[season], light);
          g.beginPath();
          g.ellipse(x, y + 0.2, 2.2, 0.9 + hash01(k, salt + 2) * 1.5, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
      foam.push([{ x: a.x, y: a.y + DROP + 1 }, { x: b.x, y: b.y + DROP + 1 }]);
    }
  }

  function paintMeadow(g: CanvasRenderingContext2D, vx: number, vy: number, i: number, open: boolean) {
    // Taller grass comes in stands, thick here and absent there.
    const stand = Math.max(0, Math.round((noise2((i % CITY_W) / 2.3, Math.floor(i / CITY_W) / 2.3, 111) - 0.42) * (season === 3 ? 4 : 15)));
    for (const [tone, dx] of [[shadeColor(TUFT[season], 0.84), 0.5], [season === 3 ? '#c4bfa9' : shadeColor(TUFT[season], 1.16), 0]] as const) {
      g.strokeStyle = tone;
      g.lineWidth = 0.6;
      g.beginPath();
      for (let k = 0; k < stand; k++) {
        const c = P(vx + 0.08 + hash01(i, 110 + k) * 0.84, vy + 0.08 + hash01(i, 120 + k) * 0.84);
        const tall = 1.4 + hash01(i, 126 + k) * 1.3;
        for (const lean of [-1.1, -0.2, 0.9]) {
          g.moveTo(c.x + dx, c.y);
          g.quadraticCurveTo(c.x + dx, c.y - tall * 0.6, c.x + dx + lean, c.y - tall);
        }
      }
      g.stroke();
    }
    if (!open) return;
    const roll = hash01(i, 130);
    if (season !== 3 && roll < 0.42) {
      const colors = season === 2 ? ['#e8702f', '#c9482f', '#f2c33f'] : ['#ffffff', '#ffd84d', '#ff7f9f', '#b990f5'];
      const tint = colors[Math.floor(hash01(i, 131) * colors.length)];
      for (let k = 0; k < 5; k++) {
        const c = P(vx + 0.2 + hash01(i, 132 + k) * 0.6, vy + 0.2 + hash01(i, 138 + k) * 0.6);
        g.fillStyle = tint;
        g.beginPath();
        for (let n = 0; n < 4; n++) {
          const px = c.x + (n % 2 ? 0 : n - 1) * 0.72;
          const py = c.y - 0.5 + (n % 2 ? n - 2 : 0) * 0.42;
          g.moveTo(px + 0.52, py);
          g.arc(px, py, 0.52, 0, Math.PI * 2);
        }
        g.fill();
        g.fillStyle = season === 2 ? '#7d4a1f' : '#ffe98a';
        g.fillRect(c.x - 0.25, c.y - 0.72, 0.5, 0.5);
      }
    } else if (roll > 0.94) {
      const c = P(vx + 0.5, vy + 0.5);
      g.fillStyle = '#aab3ba';
      g.beginPath();
      g.ellipse(c.x, c.y - 1, 3, 2, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = season === 3 ? '#ffffff' : '#d4dbe0';
      g.beginPath();
      g.ellipse(c.x - 0.7, c.y - 1.8, 1.9, 1.1, 0, 0, Math.PI * 2);
      g.fill();
    } else if (roll > 0.88) {
      const kit = createKit(g, { ...frame!.view, originX: P(vx, vy).x, originY: P(vx, vy).y }, false, season);
      kit.bush(0.4, 0.52, 2.4, i % 40);
      kit.bush(0.56, 0.5, 1.9, i % 31);
    }
  }

  /** Vacant plot: the demand meter's own colour, pegged out, with a site board. */
  function paintPlot(g: CanvasRenderingContext2D, vx: number, vy: number, i: number, zone: ZoneType) {
    const { base, edge } = PLOT[zone];
    // Staked and scraped, not carpeted: the ground still shows through.
    g.globalAlpha = 0.55;
    rect(g, vx + 0.05, vy + 0.05, vx + 0.95, vy + 0.95, base);
    g.globalAlpha = 0.16;
    rect(g, vx + 0.05, vy + 0.05, vx + 0.95, vy + 0.95, edge);
    g.globalAlpha = 0.5;
    for (let k = 0; k < 7; k++) {
      const c = P(vx + 0.16 + hash01(i, 141 + k) * 0.68, vy + 0.16 + hash01(i, 151 + k) * 0.68);
      g.fillStyle = season === 3 ? '#c9bfae' : '#c2a06a';
      g.beginPath();
      g.ellipse(c.x, c.y, 2 + hash01(i, 161 + k) * 3.4, 0.9 + hash01(i, 162 + k) * 1.1, 0.1, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    // A string round it, pegged at the corners.
    const c = [P(vx + 0.07, vy + 0.07), P(vx + 0.93, vy + 0.07), P(vx + 0.93, vy + 0.93), P(vx + 0.07, vy + 0.93)];
    g.strokeStyle = edge;
    g.lineWidth = 0.7;
    g.beginPath();
    c.forEach((p, k) => (k ? g.lineTo(p.x, p.y - 1.9) : g.moveTo(p.x, p.y - 1.9)));
    g.closePath();
    g.stroke();
    for (const p of c) {
      g.fillStyle = '#6d4d36';
      g.fillRect(p.x - 0.45, p.y - 2.8, 0.9, 2.9);
      g.fillStyle = '#ffffff';
      g.fillRect(p.x - 0.45, p.y - 2.8, 0.9, 0.8);
    }
    // One board serves a pair of plots; a plot on its own always has one.
    const x = i % CITY_W;
    const y = Math.floor(i / CITY_W);
    const twin = ARMS.some(([dx, dy]) => {
      if (x + dx < 0 || y + dy < 0 || x + dx >= CITY_W || y + dy >= CITY_H) return false;
      const next = frame!.tiles[cityIdx(x + dx, y + dy)];
      return next.type === zone && next.level === 0;
    });
    if (!twin || (x + y) % 2 === 0) props.push({ diag: vx + vy, at: P(vx + 0.5, vy + 0.5), kind: zone, salt: 0 });
    else {
      // A pile of earth and the hole it came out of.
      const d = P(vx + 0.6, vy + 0.56);
      g.fillStyle = 'rgba(60, 36, 24, 0.4)';
      g.beginPath();
      g.ellipse(d.x - 5, d.y + 1.4, 4, 1.7, 0, 0, Math.PI * 2);
      g.fill();
      for (const [tone, r, dx] of [['#8a5f3c', 4.4, 0.5], ['#b58353', 3.6, -0.2], ['#d2a472', 1.9, -0.9]] as const) {
        g.fillStyle = tone;
        g.beginPath();
        g.ellipse(d.x + dx, d.y - r * 0.18, r, r * 0.62, 0, Math.PI, Math.PI * 2);
        g.fill();
      }
    }
  }

  /** What a finished building stands on. */
  function paintLot(g: CanvasRenderingContext2D, vx: number, vy: number, zone: ZoneType) {
    const winter = season === 3;
    if (zone === 'res') {
      rect(g, vx + 0.02, vy + 0.02, vx + 0.98, vy + 0.98, ['rgba(200, 246, 140, 0.42)', 'rgba(170, 238, 116, 0.42)', 'rgba(240, 222, 120, 0.42)', 'rgba(255, 255, 255, 0.42)'][season]);
      rect(g, vx + 0.42, vy + 0.5, vx + 0.58, vy + 1, winter ? '#e3e6e4' : '#ead9b4');
      rect(g, vx + 0.5, vy + 0.42, vx + 1, vy + 0.58, winter ? '#e3e6e4' : '#ead9b4');
      return;
    }
    const base = zone === 'com' ? (winter ? '#eef2f5' : '#ebe4d6') : winter ? '#e3e8ec' : '#d3d3cd';
    rect(g, vx + 0.01, vy + 0.01, vx + 0.99, vy + 0.99, base);
    g.strokeStyle = 'rgba(70, 80, 100, 0.13)';
    g.lineWidth = 0.5;
    g.beginPath();
    for (const q of zone === 'com' ? [0.2, 0.4, 0.6, 0.8] : [0.5]) {
      for (const [a, b] of [
        [P(vx + q, vy), P(vx + q, vy + 1)],
        [P(vx, vy + q), P(vx + 1, vy + q)]
      ]) {
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
      }
    }
    g.stroke();
  }

  const ARMS: [number, number][] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
  ];

  function paintRoad(g: CanvasRenderingContext2D, vx: number, vy: number, i: number, z: number) {
    const arms = ARMS.filter(([dx, dy]) => roadCell(vx + dx, vy + dy));
    const winter = season === 3;
    const kerb = winter ? '#f3f6f8' : '#e6dfcf';
    rect(g, vx, vy, vx + 1, vy + 1, kerb, z);
    // Paving joints, then the carriageway over them.
    g.strokeStyle = 'rgba(90, 85, 70, 0.16)';
    g.lineWidth = 0.4;
    g.beginPath();
    for (let q = 0.125; q < 1; q += 0.25) {
      const [a, b, c, d] = [P(vx + q, vy, z), P(vx + q, vy + 1, z), P(vx, vy + q, z), P(vx + 1, vy + q, z)];
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.moveTo(c.x, c.y);
      g.lineTo(d.x, d.y);
    }
    g.stroke();
    const lo = 0.17;
    const hi = 0.83;
    const tar = winter ? '#8b95a3' : '#77808f';
    const edge = 0.03;
    for (const [grow, color] of [
      [edge, '#b9b5a9'],
      [0, tar]
    ] as [number, string][]) {
      rect(g, vx + lo - grow, vy + lo - grow, vx + hi + grow, vy + hi + grow, color, z);
      for (const [dx, dy] of arms) {
        const x0 = dx < 0 ? 0 : dx > 0 ? hi : lo - grow;
        const x1 = dx < 0 ? lo : dx > 0 ? 1 : hi + grow;
        const y0 = dy < 0 ? 0 : dy > 0 ? hi : lo - grow;
        const y1 = dy < 0 ? lo : dy > 0 ? 1 : hi + grow;
        rect(g, vx + x0, vy + y0, vx + x1, vy + y1, color, z);
      }
    }
    if (arms.length >= 3) {
      // Zebra stripes across every arm of a junction.
      for (const [dx, dy] of arms) {
        for (let s = 0; s < 4; s++) {
          const q = lo + 0.05 + s * 0.155;
          if (dx) rect(g, vx + (dx < 0 ? 0.04 : 0.86), vy + q, vx + (dx < 0 ? 0.14 : 0.96), vy + q + 0.09, '#ffffff', z);
          else rect(g, vx + q, vy + (dy < 0 ? 0.04 : 0.86), vx + q + 0.09, vy + (dy < 0 ? 0.14 : 0.96), '#ffffff', z);
        }
      }
    } else {
      g.strokeStyle = '#fff6d8';
      g.lineWidth = 1;
      g.setLineDash([3.2, 3]);
      g.beginPath();
      const c = P(vx + 0.5, vy + 0.5, z);
      for (const [dx, dy] of arms.length ? arms : ([[0.5, 0], [-0.5, 0]] as [number, number][])) {
        const e = P(vx + 0.5 + dx * 0.5, vy + 0.5 + dy * 0.5, z);
        g.moveTo(e.x, e.y);
        g.lineTo(c.x, c.y);
      }
      g.stroke();
      g.setLineDash([]);
    }
    if (z !== 0) return;
    if (winter) {
      // Ploughed snow along the back kerbs.
      if (!roadCell(vx, vy - 1)) rect(g, vx, vy, vx + 1, vy + 0.08, '#ffffff');
      if (!roadCell(vx - 1, vy)) rect(g, vx, vy, vx + 0.08, vy + 1, '#ffffff');
    }
    // Street furniture keeps to the far kerbs, so nothing drives behind it.
    const back = !roadCell(vx, vy - 1) ? P(vx + 0.5, vy + 0.07) : !roadCell(vx - 1, vy) ? P(vx + 0.07, vy + 0.5) : null;
    if (!back) return;
    if ((vx + vy) % 2 === 0) props.push({ diag: vx + vy, at: back, kind: 'lamp', salt: 0 });
    else if (hash01(i, 151) > 0.45) props.push({ diag: vx + vy, at: back, kind: 'tree', salt: i % 16 });
  }

  function paintBridge(g: CanvasRenderingContext2D, vx: number, vy: number) {
    const alongX = roadCell(vx - 1, vy) || roadCell(vx + 1, vy);
    const alongY = roadCell(vx, vy - 1) || roadCell(vx, vy + 1);
    const both = alongX && alongY;
    // Shadow on the water, then a deck with an arch cut in each open side.
    rect(g, vx + 0.1, vy, vx + 1, vy + 1, 'rgba(18, 70, 120, 0.28)', -DROP);
    const faces: [boolean, Pt, Pt, number][] = [
      [both || !alongY, P(vx, vy + 1), P(vx + 1, vy + 1), 1],
      [both || alongY, P(vx + 1, vy + 1), P(vx + 1, vy), 0.78]
    ];
    const near = [cell(vx, vy + 1), cell(vx + 1, vy)];
    faces.forEach(([open, a, b, light], side) => {
      if (!open || !wet(near[side])) return;
      const at = (q: number, d: number): Pt => ({ x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q + d });
      quad(g, [at(0, 0), at(1, 0), at(1, DROP + 1), at(0, DROP + 1)], shadeColor('#d8c7a6', light));
      const l = at(0.18, DROP + 1.4);
      const m = at(0.5, -1.6);
      const r = at(0.82, DROP + 1.4);
      g.fillStyle = shadeColor('#2b86b4', light);
      g.beginPath();
      g.moveTo(l.x, l.y);
      g.quadraticCurveTo(m.x, m.y, r.x, r.y);
      g.closePath();
      g.fill();
      foam.push([at(0, DROP + 1), at(0.16, DROP + 1)], [at(0.84, DROP + 1), at(1, DROP + 1)]);
    });
    paintRoad(g, vx, vy, 0, 0.01);
    const rail = (a: Pt, b: Pt) => {
      g.strokeStyle = '#ffffff';
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(a.x, a.y - 3);
      g.lineTo(b.x, b.y - 3);
      for (let k = 0; k <= 5; k++) {
        const x = a.x + ((b.x - a.x) * k) / 5;
        const y = a.y + ((b.y - a.y) * k) / 5;
        g.moveTo(x, y);
        g.lineTo(x, y - 3.4);
      }
      g.stroke();
    };
    if (!roadCell(vx, vy - 1)) rail(P(vx, vy + 0.05), P(vx + 1, vy + 0.05));
    if (!roadCell(vx - 1, vy)) rail(P(vx + 0.05, vy), P(vx + 0.05, vy + 1));
    if (!roadCell(vx, vy + 1)) rail(P(vx, vy + 0.95), P(vx + 1, vy + 0.95));
    if (!roadCell(vx + 1, vy)) rail(P(vx + 0.95, vy), P(vx + 0.95, vy + 1));
  }

  // --- Street furniture ---

  /**
   * Lamps, kerb trees and site boards stand taller than their own tile, so
   * they are drawn with their diagonal rather than baked into the ground,
   * where the building behind would be painted over them.
   */
  function paintProp(g: CanvasRenderingContext2D, s: Pt, kind: Prop['kind'], salt: number) {
    if (kind === 'lamp') {
      g.strokeStyle = '#4a5a6e';
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(s.x, s.y);
      g.lineTo(s.x, s.y - 9);
      g.quadraticCurveTo(s.x, s.y - 11, s.x + 2.6, s.y - 10.4);
      g.stroke();
      g.fillStyle = '#fff3b0';
      g.fillRect(s.x + 1.6, s.y - 10.4, 2.4, 1.4);
      return;
    }
    if (kind === 'tree') {
      createKit(g, { ...frame!.view, originX: s.x, originY: s.y }, false, season).tree(0, 0, 7.5, salt);
      return;
    }
    const { edge } = PLOT[kind];
    g.translate(s.x, s.y);
    g.scale(0.78, 0.78);
    g.translate(-s.x, -s.y);
    g.fillStyle = 'rgba(28, 52, 92, 0.2)';
    g.beginPath();
    g.ellipse(s.x + 2, s.y + 1, 6, 2, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#7d5a40';
    g.fillRect(s.x - 4, s.y - 5, 1, 6);
    g.fillRect(s.x + 3, s.y - 5, 1, 6);
    g.fillStyle = '#ffffff';
    g.fillRect(s.x - 6, s.y - 11, 12, 8);
    g.fillStyle = edge;
    g.fillRect(s.x - 5.2, s.y - 10.2, 10.4, 6.4);
    g.fillStyle = '#ffffff';
    if (kind === 'res') {
      quad(g, [{ x: s.x - 3, y: s.y - 6.8 }, { x: s.x, y: s.y - 9.6 }, { x: s.x + 3, y: s.y - 6.8 }], '#ffffff');
      g.fillRect(s.x - 2, s.y - 7, 4, 2.6);
    } else if (kind === 'com') {
      g.fillRect(s.x - 2.4, s.y - 8, 4.8, 3.6);
      g.fillRect(s.x - 1.2, s.y - 9.4, 0.7, 1.6);
      g.fillRect(s.x + 0.5, s.y - 9.4, 0.7, 1.6);
      g.fillRect(s.x - 1.2, s.y - 9.4, 2.4, 0.6);
    } else {
      g.fillRect(s.x - 3, s.y - 6.8, 6, 2.4);
      g.fillRect(s.x - 2.6, s.y - 9.6, 1.4, 3);
      g.fillRect(s.x - 0.4, s.y - 8.6, 1.4, 2);
    }
  }

  function drawProp(ctx: CanvasRenderingContext2D, { at, kind, salt }: Prop) {
    const key = `${kind}${salt}.${season}`;
    let baked = propArt.get(key);
    if (baked === undefined) {
      const c = document.createElement('canvas');
      c.width = PROP_W * dpr;
      c.height = PROP_H * dpr;
      const g = c.getContext('2d');
      if (g) {
        g.scale(dpr, dpr);
        g.lineCap = 'round';
        g.lineJoin = 'round';
        paintProp(g, { x: PROP_OX, y: PROP_OY }, kind, salt);
      }
      baked = g ? c : null;
      propArt.set(key, baked);
    }
    // Whole device pixels, so the art stays as sharp as it was baked.
    if (baked) ctx.drawImage(baked, Math.round(at.x * dpr) / dpr - PROP_OX, Math.round(at.y * dpr) / dpr - PROP_OY, PROP_W, PROP_H);
    else paintProp(ctx, at, kind, salt);
  }

  /** People on the pavements, wherever a street has something on it. */
  function placeWalkers() {
    walkers = [];
    frame!.tiles.forEach((tile, i) => {
      if (tile.type !== 'road' || walkers.length >= 60) return;
      const v = rotateTile(i % CITY_W, Math.floor(i / CITY_W), CITY_W, CITY_H, frame!.rotation);
      for (const [dx, dy] of ARMS) {
        const c = cell(v.x + dx, v.y + dy);
        if (c === 'sea' || roadCell(v.x + dx, v.y + dy)) continue;
        const w = unrotateTile(v.x + dx, v.y + dy, CITY_W, CITY_H, frame!.rotation);
        const next = frame!.tiles[cityIdx(w.x, w.y)];
        const lively = next.level > 0 || c === 'park' || c === 'school' || c === 'police' || c === 'firehouse';
        const salt = 160 + dx * 2 + dy;
        const people = lively ? Math.floor(hash01(i, salt) * (1.4 + next.level * 0.6)) : 0;
        for (let n = 0; n < Math.min(2, people); n++) {
          walkers.push({
            diag: v.x + v.y,
            x: v.x + 0.5 + dx * 0.43,
            y: v.y + 0.5 + dy * 0.43,
            dx: dy ? 0.42 : 0,
            dy: dx ? 0.42 : 0,
            phase: hash01(i, salt + 10 + n) * 10,
            color: PEOPLE[Math.floor(hash01(i, salt + 20 + n) * PEOPLE.length)]
          });
        }
      }
    });
  }

  // --- Sprites ---

  function spriteFor(type: CityTileType, level: number, variant: number, flip: boolean, dark: boolean): Sprite {
    const key = `${type}${level}.${variant}${flip ? 'f' : ''}${dark ? 'd' : ''}`;
    const hit = sprites.get(key);
    if (hit) return hit;
    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_W * dpr;
    canvas.height = SPRITE_H * dpr;
    const g = canvas.getContext('2d');
    const made: Sprite = { canvas: g ? canvas : null, type, level, variant, flip, season };
    if (g) {
      g.scale(dpr, dpr);
      paintSprite(g, type, level, variant, flip, season);
      if (dark) {
        // Lights out: the whole building sinks into blue shade.
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = 'rgba(38, 48, 84, 0.52)';
        g.fillRect(0, 0, SPRITE_W, SPRITE_H);
      }
    }
    sprites.set(key, made);
    return made;
  }

  function blit(ctx: CanvasRenderingContext2D, s: Sprite, x: number, y: number, stretch = 1) {
    if (!s.canvas) {
      ctx.save();
      ctx.translate(x - SPRITE_OX, y - SPRITE_OY);
      paintSprite(ctx, s.type, s.level, s.variant, s.flip, s.season);
      ctx.restore();
      return;
    }
    // Stretched about the tile's middle, so a new storey rises off the ground.
    const base = SPRITE_OY + HALF_H;
    ctx.drawImage(s.canvas, x - SPRITE_OX, y + HALF_H - base * stretch, SPRITE_W, SPRITE_H * stretch);
  }

  const variantOf = (type: CityTileType, i: number): number => {
    if (type === 'power' || type === 'school' || type === 'firehouse' || type === 'police') return 0;
    // Neighbours along a street differ by construction; the hash only offsets rows.
    const x = i % CITY_W;
    const y = Math.floor(i / CITY_W);
    return (x + y * 2 + Math.floor(hash01(y * 31 + (x >> 2), 71) * VARIANTS)) % VARIANTS;
  };

  /** Turn a building to whichever visible side has its street. */
  const facing = (vx: number, vy: number): boolean => !roadCell(vx, vy + 1) && roadCell(vx + 1, vy);

  /** A point inside a tile, honouring which way its building is turned. */
  const spot = (vx: number, vy: number, flip: boolean, x: number, y: number, z: number): Pt =>
    flip ? P(vx + y, vy + x, z) : P(vx + x, vy + y, z);

  function drawStackSmoke(ctx: CanvasRenderingContext2D, at: Pt, seed: number) {
    for (let k = 0; k < 4; k++) {
      const p = (t * 0.32 + k / 4 + hash01(seed, 170)) % 1;
      ctx.globalAlpha = 0.62 * (1 - p) * Math.min(1, p * 6);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(at.x + p * p * 13 + Math.sin(t + k * 2 + seed) * p * 1.6, at.y - p * 17, 1.3 + p * 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFlag(ctx: CanvasRenderingContext2D, at: Pt, h: number, color: string, seed: number) {
    ctx.strokeStyle = '#eef2f6';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(at.x, at.y);
    ctx.lineTo(at.x, at.y - h);
    ctx.stroke();
    const w = Math.sin(t * 5 + seed) * 0.8;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(at.x, at.y - h);
    ctx.quadraticCurveTo(at.x + 3, at.y - h - w, at.x + 6, at.y - h + w);
    ctx.lineTo(at.x + 6, at.y - h + 3.6 + w);
    ctx.quadraticCurveTo(at.x + 3, at.y - h + 3.6 - w, at.x, at.y - h + 3.6);
    ctx.closePath();
    ctx.fill();
  }

  /** The parts of a building that move. */
  function drawTrim(ctx: CanvasRenderingContext2D, tile: CityTile, i: number, vx: number, vy: number, variant: number, flip: boolean) {
    const at = (x: number, y: number, z: number) => spot(vx, vy, flip, x, y, z);
    if (tile.type === 'ind') {
      if (tile.level === 3) {
        drawStackSmoke(ctx, at(0.3, 0.2, 37), i);
        if (variant % 2) drawStackSmoke(ctx, at(0.14, 0.26, 29), i + 5);
      } else if (tile.level === 4) {
        drawStackSmoke(ctx, at(0.2, 0.18, 45), i);
        drawStackSmoke(ctx, at(0.4, 0.16, 41), i + 5);
      }
    } else if (tile.type === 'com' && tile.level === 4) {
      const tip = variant % 3 === 0 ? at(0.49, 0.49, 50) : variant % 3 === 1 ? at(0.22, 0.22, 53) : at(0.49, 0.49, 52);
      ctx.strokeStyle = '#e8eef4';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(tip.x, tip.y - 7);
      ctx.stroke();
      ctx.fillStyle = blink(t, i) ? '#ff4a3c' : '#8a3c3c';
      ctx.beginPath();
      ctx.arc(tip.x, tip.y - 7.4, 1.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (tile.type === 'com' && tile.level === 2 && variant % 3 === 1) {
      // Running bulbs along the picture house's marquee.
      const n = 7;
      for (let k = 0; k < n; k++) {
        const p = at(0.32 + (k / (n - 1)) * 0.48, 0.93, 7);
        ctx.fillStyle = (k + Math.floor(t * 5)) % 3 === 0 ? '#ffffff' : '#e5483f';
        ctx.fillRect(p.x - 0.6, p.y - 0.6, 1.2, 1.2);
      }
    } else if (tile.type === 'school') drawFlag(ctx, at(0.48, 0.42, 19), 9, '#e5483f', i);
    else if (tile.type === 'firehouse') drawFlag(ctx, at(0.14, 0.26, 13), 9, '#ffcf4a', i);
    else if (tile.type === 'police') {
      const p = at(0.68, 0.4, 20);
      const on = blink(t, i);
      ctx.fillStyle = on ? 'rgba(120, 200, 255, 0.55)' : 'rgba(120, 200, 255, 0.18)';
      ctx.beginPath();
      ctx.arc(p.x, p.y - 1, on ? 5 : 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = on ? '#2f9bff' : '#1f5fae';
      ctx.beginPath();
      ctx.arc(p.x, p.y - 1, 1.9, 0, Math.PI * 2);
      ctx.fill();
    } else if (tile.type === 'park' && variant % 4 === 0 && season !== 3) {
      const p = at(0.5, 0.5, 5);
      ctx.strokeStyle = 'rgba(235, 252, 255, 0.95)';
      ctx.lineWidth = 0.8;
      const h = 5 + Math.sin(t * 3 + i) * 0.7;
      ctx.beginPath();
      for (const dx of [-4, -2, 2, 4]) {
        ctx.moveTo(p.x, p.y);
        ctx.quadraticCurveTo(p.x + dx * 0.6, p.y - h, p.x + dx, p.y + 3);
      }
      ctx.stroke();
    } else if (tile.type === 'park' && variant % 4 === 2) {
      const a = t * 0.35 + i;
      const p = at(0.54, 0.52, 0);
      drawDuck(ctx, p.x + Math.cos(a) * 5, p.y + Math.sin(a) * 1.8, Math.sin(a) < 0 ? 1 : -1);
    }
  }

  function drawDuck(ctx: CanvasRenderingContext2D, x: number, y: number, dir: number) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(x, y - 1, 2, 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f8a53';
    ctx.beginPath();
    ctx.arc(x + dir * 1.7, y - 2.4, 0.95, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f0952b';
    ctx.fillRect(x + dir * 2.4 - 0.4, y - 2.5, 0.9, 0.6);
  }

  function drawWalker(ctx: CanvasRenderingContext2D, w: Walker) {
    const s = (t * 0.11 + w.phase) % 2;
    const q = (s < 1 ? s : 2 - s) * 2 - 1;
    const p = P(w.x + w.dx * q, w.y + w.dy * q);
    const hop = Math.abs(Math.sin(t * 7 + w.phase)) * 0.5;
    ctx.fillStyle = 'rgba(28, 52, 92, 0.25)';
    ctx.fillRect(p.x - 1, p.y - 0.4, 2.6, 0.9);
    ctx.fillStyle = '#39424e';
    ctx.fillRect(p.x - 0.7, p.y - 1.5, 1.4, 1.5);
    ctx.fillStyle = w.color;
    ctx.fillRect(p.x - 0.95, p.y - 3.6 - hop, 1.9, 2.3);
    ctx.fillStyle = '#e8b48c';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 4.5 - hop, 0.95, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- Traffic ---

  /** Where a car is and which way it points, in view tiles. */
  function carPose(car: Car): { x: number; y: number; dx: number; dy: number } {
    const spin = (i: number) => rotatePoint((i % CITY_W) + 0.5, Math.floor(i / CITY_W) + 0.5, CITY_W, CITY_H, frame!.rotation);
    const a = spin(car.from);
    const b = spin(car.to);
    return { x: a.tx + (b.tx - a.tx) * car.progress, y: a.ty + (b.ty - a.ty) * car.progress, dx: b.tx - a.tx, dy: b.ty - a.ty };
  }

  function drawCar(ctx: CanvasRenderingContext2D, car: Car, ease: number) {
    const pose = carPose(car);
    // Drive on the left, and slide across a junction rather than jump lanes.
    const want = { x: pose.dy * 0.15, y: -pose.dx * 0.15 };
    const lane = lanes.get(car) ?? { ...want };
    lane.x += (want.x - lane.x) * ease;
    lane.y += (want.y - lane.y) * ease;
    lanes.set(car, lane);
    const x = pose.x + lane.x;
    const y = pose.y + lane.y;
    const kind = (car.speed * 97) % 1;
    const bus = kind < 0.2;
    const van = !bus && kind < 0.4;
    const long = bus ? 0.24 : van ? 0.17 : 0.15;
    const wide = 0.085;
    const alongX = pose.dx !== 0;
    const hx = alongX ? long : wide;
    const hy = alongX ? wide : long;
    const body = bus ? 6.6 : van ? 5 : 2.7;
    const paint = bus ? '#e5392f' : car.color;
    const prism = (ax: number, ay: number, z0: number, z1: number, color: string, top: string) => {
      quad(ctx, [P(x - ax, y + ay, z0), P(x + ax, y + ay, z0), P(x + ax, y + ay, z1), P(x - ax, y + ay, z1)], color);
      quad(ctx, [P(x + ax, y + ay, z0), P(x + ax, y - ay, z0), P(x + ax, y - ay, z1), P(x + ax, y + ay, z1)], shadeColor(color, 0.76));
      quad(ctx, [P(x - ax, y - ay, z1), P(x + ax, y - ay, z1), P(x + ax, y + ay, z1), P(x - ax, y + ay, z1)], top);
    };
    quad(ctx, [P(x - hx, y - hy), P(x + hx + 0.07, y - hy - 0.05), P(x + hx + 0.07, y + hy), P(x - hx, y + hy)], 'rgba(20, 30, 55, 0.4)');
    prism(hx, hy, 0.4, body, paint, shadeColor(paint, 1.15));
    if (bus || van) {
      const f = bus ? '#fff6d8' : '#cdeefb';
      const z0 = bus ? 3.4 : 3;
      for (const side of [0, 1]) {
        const a = side ? P(x + hx, y + hy) : P(x - hx, y + hy);
        const b = side ? P(x + hx, y - hy) : P(x + hx, y + hy);
        quad(ctx, [{ x: a.x, y: a.y - z0 }, { x: b.x, y: b.y - z0 }, { x: b.x, y: b.y - body + 0.7 }, { x: a.x, y: a.y - body + 0.7 }], side ? shadeColor(f, 0.82) : f);
      }
    } else {
      prism(alongX ? 0.085 : 0.065, alongX ? 0.065 : 0.085, body, body + 1.9, '#5fb0d8', shadeColor(paint, 1.2));
    }
    // Lamps: white leading, red trailing, on whichever end shows.
    const nose = P(x + pose.dx * long, y + pose.dy * long, 1.4);
    const tail = P(x - pose.dx * long, y - pose.dy * long, 1.4);
    if (pose.dx + pose.dy > 0) {
      ctx.fillStyle = '#fffbd6';
      ctx.fillRect(nose.x - 1.5, nose.y - 0.6, 1, 1);
      ctx.fillRect(nose.x + 0.5, nose.y - 0.6, 1, 1);
    } else {
      ctx.fillStyle = '#ff3b30';
      ctx.fillRect(tail.x - 1.5, tail.y - 0.6, 1, 1);
      ctx.fillRect(tail.x + 0.5, tail.y - 0.6, 1, 1);
    }
  }

  // --- Sea and sky ---

  function drawWaterLife(ctx: CanvasRenderingContext2D) {
    // Light catching the swell: each glint opens, slides and closes in its own time.
    ctx.fillStyle = '#ffffff';
    for (const s of swell) {
      const beat = Math.sin(t * 0.8 + s.beat);
      if (beat < 0.1) continue;
      const w = s.w * (0.4 + beat * 0.6);
      const x = s.x + Math.cos(t * 0.8 + s.beat) * 3;
      ctx.globalAlpha = beat * s.dim * 0.62;
      ctx.beginPath();
      ctx.moveTo(x - w, s.y);
      ctx.quadraticCurveTo(x, s.y - 0.9, x + w, s.y);
      ctx.quadraticCurveTo(x, s.y + 0.35, x - w, s.y);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // The wash along every bank: a steady line and one that rolls out and fades.
    const roll = (t * 0.4) % 1;
    for (const [shift, alpha, width] of [
      [0, 0.75, 1.1],
      [1 + roll * 3.4, 0.55 * (1 - roll), 0.9]
    ]) {
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const [a, b] of foam) {
        ctx.moveTo(a.x, a.y + shift);
        ctx.lineTo(b.x, b.y + shift);
      }
      ctx.stroke();
    }
    ducks.slice(0, 6).forEach((d, k) => {
      const a = t * 0.3 + k * 2;
      drawDuck(ctx, d.x + Math.sin(a) * 3.4, d.y + Math.cos(a) * 0.8, Math.cos(a) > 0 ? 1 : -1);
    });
  }

  /** Boats circle the island on a rounded track three tiles out. */
  function boatAt(n: number): { p: Pt; dir: number; behind: boolean } {
    const d = 2.4 + (n % 2) * 1.8;
    const w = CITY_W + d * 2;
    const h = CITY_H + d * 2;
    const loop = 2 * (w + h);
    const s = (((t * [0.42, 0.3, 0.55, 0.36][n] * (n % 2 ? -1 : 1) + n * loop * 0.27 + 14) % loop) + loop) % loop;
    const world = (q: number): [number, number] => {
      if (q < w) return [q - d, -d];
      if (q < w + h) return [CITY_W + d, q - w - d];
      if (q < 2 * w + h) return [CITY_W + d - (q - w - h), CITY_H + d];
      return [-d, CITY_H + d - (q - 2 * w - h)];
    };
    const v = (q: number) => {
      const [x, y] = world(((q % loop) + loop) % loop);
      return rotatePoint(x, y, CITY_W, CITY_H, frame!.rotation);
    };
    const here = v(s);
    const ahead = v(s + (n % 2 ? -0.2 : 0.2));
    const p = P(here.tx, here.ty, -DROP);
    return { p, dir: P(ahead.tx, ahead.ty).x >= p.x ? 1 : -1, behind: here.tx < 0 || here.ty < 0 };
  }

  function drawBoat(ctx: CanvasRenderingContext2D, n: number, p: Pt, dir: number) {
    const bob = Math.sin(t * 1.7 + n) * 0.6;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.scale(dir, 1);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-9, 1.6);
    ctx.quadraticCurveTo(-15, 1.4, -21, 3);
    ctx.moveTo(-9, 0);
    ctx.quadraticCurveTo(-16, -1.4, -23, -1);
    ctx.stroke();
    ctx.fillStyle = 'rgba(16, 80, 130, 0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 2.4, 11, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    if (n < 2) {
      quad(ctx, [{ x: -8, y: -2.6 }, { x: 10, y: -3 }, { x: 6.4, y: 2.2 }, { x: -6.4, y: 2.2 }], n ? '#2f6fd0' : '#ffffff');
      quad(ctx, [{ x: -8, y: -2.6 }, { x: 10, y: -3 }, { x: 9, y: -1.6 }, { x: -7.6, y: -1.4 }], n ? '#ffffff' : '#e5483f');
      ctx.fillStyle = '#8a6347';
      ctx.fillRect(-0.5, -21, 1, 18.4);
      quad(ctx, [{ x: -1.2, y: -20 }, { x: -1.2, y: -4 }, { x: -8.4, y: -4 }], n ? '#ffd84d' : '#ff8a5c');
      quad(ctx, [{ x: 1, y: -18.6 }, { x: 1, y: -4 }, { x: 8.6, y: -4 }], '#ffffff');
    } else {
      // Working boat: wheelhouse, funnel and a stack of deck cargo.
      quad(ctx, [{ x: -12, y: -3.4 }, { x: 13, y: -4.4 }, { x: 9.4, y: 2.4 }, { x: -10.6, y: 2.4 }], n === 2 ? '#e2503c' : '#2f9e8a');
      quad(ctx, [{ x: -12, y: -3.4 }, { x: 13, y: -4.4 }, { x: 12, y: -2.8 }, { x: -11.8, y: -2 }], '#ffffff');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-9, -10, 8, 7);
      ctx.fillStyle = '#5fa9cf';
      ctx.fillRect(-8, -8.8, 6, 2.2);
      ctx.fillStyle = '#ffcf4a';
      ctx.fillRect(-7.4, -13.6, 2.8, 3.6);
      ['#f0952b', '#4f93c9', '#5aa86a'].forEach((c, k) => {
        ctx.fillStyle = c;
        ctx.fillRect(1 + k * 3.2, -7.4, 3, 3.6);
      });
    }
    ctx.restore();
  }

  /** Soft round blot, baked once: cloud shadow, firelight. */
  const blots = new Map<string, HTMLCanvasElement | null>();
  function blot(rgb: string): HTMLCanvasElement | null {
    if (blots.has(rgb)) return blots.get(rgb)!;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      grad.addColorStop(0, `rgba(${rgb}, 1)`);
      grad.addColorStop(0.55, `rgba(${rgb}, 0.7)`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
    }
    blots.set(rgb, g ? c : null);
    return blots.get(rgb)!;
  }

  function drawSky(ctx: CanvasRenderingContext2D) {
    const shade = cloudShade();
    {
      ctx.globalAlpha = 0.17;
      for (let k = 0; k < 3; k++) {
        const x = ((t * 9 + k * 610) % (CANVAS_W + 680)) - 340;
        const y = 40 + k * 130;
        ctx.drawImage(shade, x, y, 330, 172);
      }
      ctx.globalAlpha = 1;
    }
    // Gulls, wheeling.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = t * 0.22 + k * 0.23;
      const x = CANVAS_W * 0.5 + Math.cos(a) * 300 + k * 11;
      const y = 110 + Math.sin(a * 1.7) * 70 + (k % 2) * 12;
      const f = Math.sin(t * 6 + k * 1.4) * 1.8;
      ctx.moveTo(x - 4.4, y - 1 - f);
      ctx.quadraticCurveTo(x - 1.6, y - 1.8, x, y);
      ctx.quadraticCurveTo(x + 1.6, y - 1.8, x + 4.4, y - 1 - f);
    }
    ctx.stroke();
    // What the season drops: blossom, leaves, snow.
    if (season === 1) return;
    const count = season === 3 ? 90 : 26;
    const fall = season === 3 ? 26 : 16;
    ctx.fillStyle = season === 3 ? '#ffffff' : season === 0 ? '#ffd3e2' : '#e8862f';
    ctx.beginPath();
    for (let k = 0; k < count; k++) {
      const v = fall * (0.7 + hash01(k, 181) * 0.7);
      const y = (hash01(k, 182) * CANVAS_H + t * v) % CANVAS_H;
      const x = (hash01(k, 183) * CANVAS_W + t * 9 + Math.sin(t * 1.4 + k) * 7) % CANVAS_W;
      const s = season === 3 ? 0.8 + hash01(k, 184) * 0.8 : 1;
      if (season === 3) {
        ctx.moveTo(x + s, y);
        ctx.arc(x, y, s, 0, Math.PI * 2);
      } else {
        // A petal or a leaf turns over as it comes down.
        const turn = t * (1.2 + hash01(k, 185)) + k;
        const wide = 1.5 * Math.abs(Math.cos(turn)) + 0.35;
        ctx.moveTo(x + wide, y);
        ctx.ellipse(x, y, wide, 0.8, Math.sin(turn) * 0.7, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }

  // --- Trouble ---

  function drawFire(ctx: CanvasRenderingContext2D, top: Pt, height: number, i: number) {
    const glow = blot('255, 140, 40');
    if (glow) {
      ctx.globalAlpha = 0.5 + 0.14 * Math.sin(t * 11 + i);
      ctx.drawImage(glow, top.x - 34, top.y - 24 - height * 0.4, 68, 48);
      ctx.globalAlpha = 1;
    }
    const spots: [number, number, number][] = [
      [-7, -height * 0.45, 12],
      [6, -height * 0.55, 13],
      [0, -height * 0.8, 17],
      [-3, 3, 10],
      [9, 1, 9]
    ];
    spots.forEach(([dx, dy, h], k) => {
      const f = Math.sin(t * (9 + k) + k * 1.9 + i);
      drawFlame(ctx, top.x + dx, top.y + dy + 2, h * (1 + f * 0.16), f * 2.2);
    });
    ctx.fillStyle = '#ffb02e';
    for (let k = 0; k < 4; k++) {
      const p = (t * 0.8 + k / 4) % 1;
      ctx.fillRect(top.x + Math.sin(k * 5 + t * 2) * 8, top.y - height * 0.7 - p * 22, 1.3, 1.3);
    }
  }

  /** Why a building has gone dark: a bolt for no power, a road for no street. */
  function drawBadge(ctx: CanvasRenderingContext2D, x: number, y: number, powered: boolean, i: number) {
    // Never so high that the top of the picture cuts it.
    const by = Math.max(9, y - 8) + Math.sin(t * 3.2 + i) * 1.2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, by, 7, 0, Math.PI * 2);
    ctx.moveTo(x - 3, by + 6);
    ctx.lineTo(x, by + 10.4);
    ctx.lineTo(x + 3, by + 6);
    ctx.fill();
    ctx.fillStyle = '#e5301f';
    ctx.beginPath();
    ctx.arc(x, by, 5.8, 0, Math.PI * 2);
    ctx.fill();
    if (!powered) {
      drawBolt(ctx, x, by, 4.4, '#ffe45c');
      return;
    }
    quad(ctx, [{ x: x - 1.4, y: by - 4 }, { x: x + 1.4, y: by - 4 }, { x: x + 3.4, y: by + 4 }, { x: x - 3.4, y: by + 4 }], '#3f4754');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 0.4, by - 3.4, 0.8, 1.6);
    ctx.fillRect(x - 0.5, by - 0.8, 1, 1.9);
    ctx.fillRect(x - 0.6, by + 2, 1.2, 1.8);
  }

  function drawCrack(ctx: CanvasRenderingContext2D, idx: number, fade: number) {
    const v = rotateTile(idx % CITY_W, Math.floor(idx / CITY_W), CITY_W, CITY_H, frame!.rotation);
    ctx.save();
    // The ground opens; the sea does not.
    landPath(ctx, type => !wet(type));
    ctx.clip();
    ctx.globalAlpha = Math.min(1, fade * 2.5);
    for (const [color, width, dy] of [
      ['#ffffff', 2.4, 0.9],
      ['#4a2f22', 1.9, 0]
    ] as [string, number, number][]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let arm = 0; arm < 6; arm++) {
        const a = arm * 1.05 + hash01(idx, arm);
        let r = 0;
        for (let s = 0; s <= 5; s++) {
          const w = a + (hash01(idx + s, arm + 7) - 0.5) * 0.7;
          const p = P(v.x + 0.5 + Math.cos(w) * r, v.y + 0.5 + Math.sin(w) * r);
          if (s) ctx.lineTo(p.x, p.y + dy);
          else ctx.moveTo(p.x, p.y + dy);
          r += 0.55;
        }
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTornado(ctx: CanvasRenderingContext2D, tornado: Tornado) {
    const w = rotatePoint(tornado.x + 0.5, tornado.y + 0.5, CITY_W, CITY_H, frame!.rotation);
    const base = P(w.tx, w.ty);
    ctx.fillStyle = 'rgba(30, 40, 66, 0.35)';
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, 20, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // Dust thrown up round the foot.
    for (let k = 0; k < 7; k++) {
      const a = t * 5 + k * 0.9;
      ctx.fillStyle = 'rgba(206, 178, 138, 0.8)';
      ctx.beginPath();
      ctx.arc(base.x + Math.cos(a) * 13, base.y + Math.sin(a) * 5, 3.4 + (k % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    for (let k = 0; k < 16; k++) {
      const q = k / 15;
      const wob = Math.sin(t * 6 - k * 0.55) * (1 + q * 6);
      const rx = 4 + q * q * 25;
      const y = base.y - 3 - k * 4.6;
      ctx.fillStyle = k % 2 ? 'rgba(92, 104, 130, 0.88)' : 'rgba(134, 147, 172, 0.88)';
      ctx.beginPath();
      ctx.ellipse(base.x + wob, y, rx, 2.6 + q * 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(232, 238, 248, 0.6)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(base.x + wob, y, rx, 2.6 + q * 5, 0, t * 9 + k, t * 9 + k + 1.8);
      ctx.stroke();
    }
    // Roof tiles, planks and a tree or two going round.
    ['#d9653f', '#8a6347', '#54b34a', '#fbe8bf', '#5d7fb0', '#d9653f'].forEach((c, k) => {
      const a = t * 7 + k * 1.05;
      const q = (k + 1) / 7;
      ctx.fillStyle = c;
      ctx.fillRect(base.x + Math.cos(a) * (12 + q * 18) - 1.4, base.y - 8 - q * 58 + Math.sin(a) * 6 - 1, 2.8, 2.2);
    });
  }

  // --- One frame ---

  /** Marks the tile under the cursor, with a ghost of what would go there. */
  function drawCursor(ctx: CanvasRenderingContext2D, i: number, valid: boolean, tool: string) {
    if (!frame) return;
    const v = rotateTile(i % CITY_W, Math.floor(i / CITY_W), CITY_W, CITY_H, frame.rotation);
    rect(ctx, v.x, v.y, v.x + 1, v.y + 1, valid ? 'rgba(255, 255, 255, 0.5)' : 'rgba(229, 48, 31, 0.42)');
    const civic = tool === 'power' || tool === 'park' || tool === 'school' || tool === 'firehouse' || tool === 'police';
    if (valid && civic) {
      ctx.globalAlpha = 0.62;
      const n = P(v.x, v.y);
      blit(ctx, spriteFor(tool, 0, variantOf(tool, i), facing(v.x, v.y), false), n.x, n.y);
      ctx.globalAlpha = 1;
    }
    const pts = [P(v.x, v.y), P(v.x + 1, v.y), P(v.x + 1, v.y + 1), P(v.x, v.y + 1)];
    for (const [color, width] of [
      ['rgba(20, 34, 58, 0.75)', 4],
      [valid ? '#ffffff' : '#ff5a47', 2]
    ] as [string, number][]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.stroke();
    }
  }

  function draw(ctx: CanvasRenderingContext2D, next: CityFrame) {
    frame = next;
    dims = rotatedDims(CITY_W, CITY_H, next.rotation);
    const nowSeason = seasonOf(next.month);
    if (nowSeason !== season) {
      season = nowSeason;
      sprites.clear();
    }
    let sig = next.rotation * 4 + season + 1;
    let crowd = 0;
    for (const tile of next.tiles) {
      // The whole name: a shorter code gave a wood and an empty housing plot one number.
      for (let c = 0; c < tile.type.length; c++) sig = (Math.imul(sig, 31) + tile.type.charCodeAt(c)) | 0;
      sig = (Math.imul(sig, 31) + (tile.level > 0 ? 1 : 0)) | 0;
      crowd = (Math.imul(crowd, 31) + tile.level) | 0;
    }
    if (sig !== signature) {
      ground.rebuild();
    }
    // A district that grows a storey keeps its ground but gains people.
    if (sig !== signature || crowd !== peopled) placeWalkers();
    signature = sig;
    peopled = crowd;
    const fresh = seen !== next.tiles;
    seen = next.tiles;
    const ease = reduced?.matches ? 1 : Math.min(1, Math.max(0, t - lastDraw) * 7);
    lastDraw = t;

    ground.draw(ctx);
    if (next.crack) drawCrack(ctx, next.crack.idx, next.crack.fade);
    drawWaterLife(ctx);
    const boats = [0, 1, 2, 3].map(boatAt);
    boats.forEach((b, n) => b.behind && drawBoat(ctx, n, b.p, b.dir));

    // Lamps, signs, cars and people go in with their own diagonal, so only what is nearer hides them.
    const street: (() => void)[][] = Array.from({ length: CITY_W + CITY_H - 1 }, () => []);
    for (const prop of props) street[prop.diag].push(() => drawProp(ctx, prop));
    for (const car of next.cars) {
      const pose = carPose(car);
      const d = Math.min(CITY_W + CITY_H - 2, Math.max(0, Math.floor(pose.x) + Math.floor(pose.y)));
      street[d].push(() => drawCar(ctx, car, ease));
    }
    for (const w of walkers) street[w.diag]?.push(() => drawWalker(ctx, w));

    const alerts: { x: number; y: number; powered: boolean; i: number }[] = [];
    let lastDiag = 0;
    forEachTileBackToFront(dims.w, dims.h, (vx, vy, _vi, diag) => {
      if (diag !== lastDiag) {
        street[lastDiag].forEach(d => d());
        lastDiag = diag;
      }
      const w = unrotateTile(vx, vy, CITY_W, CITY_H, next.rotation);
      const i = cityIdx(w.x, w.y);
      const tile = next.tiles[i];
      const key = tile.type + tile.level;
      if (key !== lastKey[i]) {
        lastKey[i] = key;
        bornAt[i] = fresh ? -9 : t;
      }
      const stands = !(tile.type === 'empty' || tile.type === 'water' || isRoad(tile.type) || (isZone(tile.type) && tile.level === 0));
      const onFire = next.burning.has(i);
      if (!stands && !onFire) return;
      const n = P(vx, vy);
      const mid = { x: n.x, y: n.y + HALF_H };
      if (stands) {
        const variant = variantOf(tile.type, i);
        const flip = facing(vx, vy);
        const zone = isZone(tile.type);
        const powered = !zone || next.powered[i];
        const served = powered && (!zone || next.hasRoad(i));
        const age = (t - bornAt[i]) / 0.45;
        const stretch = !reduced?.matches && age >= 0 && age < 1 ? 1 - Math.pow(1 - age, 2) * Math.cos(age * 7) * 0.45 : 1;
        blit(ctx, spriteFor(tile.type, tile.level, variant, flip, !served), n.x, n.y, stretch);
        if (served) drawTrim(ctx, tile, i, vx, vy, variant, flip);
        else if (!onFire) alerts.push({ x: mid.x, y: mid.y - spriteTop(tile.type, tile.level), powered, i });
      }
      if (onFire) drawFire(ctx, mid, spriteTop(tile.type, tile.level), i);
    });
    street[lastDiag].forEach(d => d());

    boats.forEach((b, n) => !b.behind && drawBoat(ctx, n, b.p, b.dir));
    drawSky(ctx);
    // Above everything, so no roof or cloud hides what needs fixing.
    for (const a of alerts) drawBadge(ctx, a.x, a.y, a.powered, a.i);
    if (next.tornado) drawTornado(ctx, next.tornado);
  }

  return {
    draw,
    drawCursor,
    /** Advances the ambient clock; still under `prefers-reduced-motion`. */
    update(dt: number) {
      if (!reduced?.matches) t += dt;
    },
    /** Call with the backing store's ratio whenever it changes. */
    resize(ratio: number) {
      dpr = ratio;
      sprites.clear();
      propArt.clear();
      signature = 0;
      ground.rebuild(ratio);
    },
    /** Mouth of a power plant's chimney on screen. */
    chimneyTop(i: number, rotation: Rotation, view: IsoView): Pt {
      const v = rotateTile(i % CITY_W, Math.floor(i / CITY_W), CITY_W, CITY_H, rotation);
      const flip = frame !== null && facing(v.x, v.y);
      const p = isoProject(view, v.x + (flip ? 0.24 : 0.32), v.y + (flip ? 0.32 : 0.24));
      return { x: p.x, y: p.y - 36 };
    }
  };
}

export type CityScene = ReturnType<typeof createCityScene>;
