/**
 * Microcity's picture: a town in green country, in daylight, seen from above.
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
import { SERVICE_RADIUS, type ServiceType } from './simulation';
import { CITY_H, CITY_W, cityIdx, isRoad, isZone, type CityTile, type CityTileType, type ZoneType } from './tiles';
import type { Car } from './traffic';
import type { Tornado } from './disasters';
import { createOutskirts, MARGIN, paintBounds, paintOutskirts, type Outskirts, type Side } from './country';
import { cloudShade, sea, turf } from './ground';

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
/** What stands beside the map in full screen, a season each: the country's own average, not the town's lawn. */
export const COUNTRY_GROUND = ['#63a34a', '#63a34a', '#b59a4e', '#c3d3e4'];
const TUFT = ['#6fb84c', '#5fa844', '#c08a35', '#cddde8'];
const PLOT: Record<ZoneType, { base: string; edge: string }> = {
  res: { base: '#d3f2b4', edge: '#1f9a4d' },
  com: { base: '#c4e2fb', edge: '#1f74d1' },
  ind: { base: '#fdeca6', edge: '#d08a00' }
};
const REACH: Record<ServiceType, string> = { power: '#ffd21f', school: '#4aa8ff', firehouse: '#ff6a3d', police: '#6f7dff' };
const SAND = '#f4e2ab';
const PEOPLE = ['#e5483f', '#2f6fd0', '#f0952b', '#7d5bc4', '#2f9e6a', '#e0588f', '#ffffff'];

/** Whether a view-grid cell shows water: rivers, bridges over them, and whatever is wet off the map. */
const wet = (c: Cell): boolean => c === 'water' || c === 'bridge' || c === 'sea';

/** One step of the coastline in view tiles, land to its right; `quay` where that land is built on. */
interface Shore {
  x: number;
  y: number;
  quay: boolean;
}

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
/** Where the lighthouse stands for a sea on each side, in map tiles and in sight at every turn. */
const ROCK: Record<Side, [number, number]> = { 0: [14, -6], 1: [28.5, 8], 2: [9, 20], 3: [-4.6, 6] };
/** How far past the map's corners a boat goes before it is out of sight. */
const BOAT_RUN = 18;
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
  /** The coast, each loop closed. */
  let coast: Shore[][] = [];
  let swell: { x: number; y: number; w: number; beat: number; dim: number }[] = [];
  /** The lighthouse rock, on maps that have a sea to put it in. */
  let islet: Pt | null = null;
  /** What lies round the map, and the map it was read from. */
  let country: { tiles: CityTile[]; land: Outskirts } | null = null;
  let countryArt: { key: string; land: Outskirts; image: HTMLCanvasElement } | null = null;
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
  const offMap = (vx: number, vy: number): boolean => vx < 0 || vy < 0 || vx >= dims.w || vy >= dims.h;
  const cell = (vx: number, vy: number): Cell => {
    const w = unrotateTile(vx, vy, CITY_W, CITY_H, frame!.rotation);
    if (offMap(vx, vy)) return country!.land.wet(w.x, w.y) ? 'sea' : 'empty';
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
    if (islet) paintIslet(g, islet);
    paintCountry(g);
    forEachTileBackToFront(dims.w, dims.h, (vx, vy) => {
      const w = unrotateTile(vx, vy, CITY_W, CITY_H, frame!.rotation);
      const i = cityIdx(w.x, w.y);
      const type = frame!.tiles[i].type;
      if (type === 'water') paintWater(g, vx, vy, i);
      else paintLand(g, vx, vy, i, frame!.tiles[i]);
    });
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

  /**
   * Walks the edge of the land and draws it as a coast would run: corners worn
   * round and the line wandering, except where somebody has built up to it or
   * a bridge comes ashore, which stay square.
   */
  function traceCoast(): Shore[][] {
    interface Edge { ax: number; ay: number; bx: number; by: number; quay: boolean; cell: number }
    const from = new Map<string, Edge[]>();
    const built = (vx: number, vy: number) => !['empty', 'tree', 'park', 'rubble'].includes(cell(vx, vy));
    // The land ends one tile past the country, well off the picture, so every loop closes.
    const [w, h] = [dims.w + MARGIN, dims.h + MARGIN];
    const shoreless = (x: number, y: number) => x < -MARGIN || y < -MARGIN || x >= w || y >= h;
    const water = new Map<number, boolean>();
    const isWet = (x: number, y: number) => {
      if (shoreless(x, y)) return true;
      const key = y * 1000 + x;
      if (!water.has(key)) water.set(key, wet(cell(x, y)));
      return water.get(key)!;
    };
    for (let y = -MARGIN; y < h; y++) {
      for (let x = -MARGIN; x < w; x++) {
        if (isWet(x, y)) continue;
        const quay = built(x, y);
        for (const [ax, ay, bx, by, nx, ny] of [[x, y, x + 1, y, x, y - 1], [x + 1, y, x + 1, y + 1, x + 1, y], [x + 1, y + 1, x, y + 1, x, y + 1], [x, y + 1, x, y, x - 1, y]]) {
          if (!isWet(nx, ny)) continue;
          const key = `${ax},${ay}`;
          from.set(key, [...(from.get(key) ?? []), { ax, ay, bx, by, quay, cell: y * 1000 + x }]);
        }
      }
    }
    const loops: Shore[][] = [];
    for (;;) {
      const first = [...from.values()].find(list => list.length)?.[0];
      if (!first) return loops;
      const edges: Edge[] = [];
      let edge: Edge | undefined = first;
      while (edge) {
        edges.push(edge);
        const here: Edge = edge;
        const list = from.get(`${here.ax},${here.ay}`)!;
        list.splice(list.indexOf(here), 1);
        const onward: Edge[] = from.get(`${here.bx},${here.by}`) ?? [];
        // Two plots that touch only at a corner stay two pieces of land.
        edge = onward.find(e => e.cell === here.cell) ?? onward[0];
      }
      const hard = edges.map((e, k) => {
        const next = edges[(k + 1) % edges.length];
        const around = [[-1, -1], [0, -1], [-1, 0], [0, 0]].map(([dx, dy]) => cell(e.bx + dx, e.by + dy));
        return e.quay || next.quay || around.includes('bridge');
      });
      const line: Shore[] = [];
      const put = (x: number, y: number, quay: boolean, give: number) => {
        const dx = (noise2(x * 1.9, y * 1.9, 87) - 0.5) * 0.3 * give;
        const dy = (noise2(x * 1.9, y * 1.9, 88) - 0.5) * 0.3 * give;
        line.push({ x: x + dx, y: y + dy, quay });
      };
      edges.forEach((e, k) => {
        const [dx, dy] = [e.bx - e.ax, e.by - e.ay];
        const next = edges[(k + 1) % edges.length];
        const before = edges[(k + edges.length - 1) % edges.length];
        const turns = (p: Edge, q: Edge) => p.bx - p.ax !== q.bx - q.ax || p.by - p.ay !== q.by - q.ay;
        const [hardStart, hardEnd] = [hard[(k + edges.length - 1) % edges.length], hard[k]];
        const R = 0.4;
        const start = turns(before, e) && !hardStart ? R : 0;
        const end = turns(e, next) && !hardEnd ? 1 - R : 1;
        for (let q = start; q < end - 0.01; q += (end - start) / 6) {
          const give = e.quay ? 0 : Math.min(1, hardStart ? q / 0.4 : 1, hardEnd ? (1 - q) / 0.4 : 1);
          put(e.ax + dx * q, e.ay + dy * q, e.quay, give);
        }
        if (end === 1) return;
        const [nx, ny] = [next.bx - next.ax, next.by - next.ay];
        for (let n = 0; n < 5; n++) {
          const u = n / 5;
          const [p, q] = [(1 - u) ** 2 * R, u * u * R];
          put(e.bx - dx * p + nx * q, e.by - dy * p + ny * q, false, 1);
        }
      });
      loops.push(line);
    }
  }

  function coastPath(g: CanvasRenderingContext2D) {
    g.beginPath();
    for (const loop of coast) {
      loop.forEach((s, k) => {
        const p = P(s.x, s.y);
        if (k) g.lineTo(p.x, p.y);
        else g.moveTo(p.x, p.y);
      });
      g.closePath();
    }
  }

  /** The land in one piece: the step down to the water, turf over it, and sand round its edge. */
  function paintCountry(g: CanvasRenderingContext2D) {
    if (!turfArt) return;
    coast = traceCoast();
    const cold = season === 3;
    const near: [Pt, Pt, boolean, number, number][] = [];
    coast.forEach((loop, l) => loop.forEach((s, k) => {
      const e = loop[(k + 1) % loop.length];
      const a = P(s.x, s.y);
      const b = P(e.x, e.y);
      // Land lies to the right, so what runs leftwards faces the eye.
      if (b.x >= a.x - 0.02) return;
      const slope = Math.max(-1, Math.min(1, ((b.y - a.y) / (a.x - b.x)) * 2));
      near.push([a, b, s.quay, 0.89 - slope * 0.11, l * 400 + k]);
    }));
    for (const [a, b, quay, light, salt] of near) {
      const strip = (from: number, to: number, color: string) =>
        quad(g, [{ x: a.x + 0.25, y: a.y + from }, { x: b.x - 0.25, y: b.y + from }, { x: b.x - 0.25, y: b.y + to }, { x: a.x + 0.25, y: a.y + to }], shadeColor(color, light));
      if (quay) {
        strip(-0.3, DROP + 1, '#b9bec4');
        strip(-0.3, 1.4, '#e9e7df');
        strip(DROP - 0.8, DROP + 1, '#8f9ba3');
        g.fillStyle = 'rgba(60, 70, 85, 0.32)';
        g.fillRect(a.x - 0.25, a.y + 1.4, 0.5, DROP - 0.6);
      } else {
        strip(-0.3, DROP + 1, cold ? '#cfc9b8' : '#dcb981');
        strip(DROP - 2, DROP + 1, cold ? '#9d9788' : '#b48856');
        if (hash01(salt, 316) < 0.13) {
          const r = 1.2 + hash01(salt, 317) * 1.4;
          const [x, y] = [a.x, a.y + DROP + 1.4];
          quad(g, [{ x: x - r, y }, { x: x - r * 0.6, y: y - r * 1.1 }, { x: x + r * 0.5, y: y - r * 1.2 }, { x: x + r, y }], '#838c96');
          quad(g, [{ x: x - r * 0.6, y: y - r * 1.1 }, { x: x + r * 0.5, y: y - r * 1.2 }, { x: x + r * 0.2, y: y - r * 0.6 }, { x: x - r * 0.7, y: y - r * 0.4 }], '#c3cad1');
        }
      }
      addFoam({ x: a.x, y: a.y + DROP + 1 }, { x: b.x, y: b.y + DROP + 1 });
    }
    g.save();
    coastPath(g);
    g.clip();
    g.drawImage(turfArt.image, 0, 0, CANVAS_W, CANVAS_H);
    const key = `${frame!.rotation}.${season}.${dpr}`;
    if (countryArt?.key !== key || countryArt.land !== country!.land) countryArt = { key, land: country!.land, image: outskirts() };
    g.drawImage(countryArt.image, 0, 0, CANVAS_W, CANVAS_H);
    // Everywhere but the built plots, whose edge is a quay.
    landPath(g, type => !wet(type) && !['empty', 'tree', 'park', 'rubble'].includes(type));
    g.rect(0, 0, CANVAS_W, CANVAS_H);
    g.clip('evenodd');
    // Sand up to a wandering line, with the grass thinning into it.
    for (const [tone, wide] of [[cold ? '#d3ddd9' : '#c9cf7e', 8.4], [cold ? '#eceae0' : SAND, 6.6], [cold ? '#f8f7f0' : '#fcf0c6', 2.2]] as const) {
      g.fillStyle = tone;
      g.beginPath();
      for (const loop of coast) {
        for (const s of loop) {
          if (s.quay) continue;
          const p = P(s.x, s.y);
          const r = wide * (wide < 3 ? 1 : 0.55 + noise2(s.x * 2.1, s.y * 2.1, 81) * 0.95);
          g.moveTo(p.x + r, p.y);
          g.ellipse(p.x, p.y, r, r * 0.66, 0, 0, Math.PI * 2);
        }
      }
      g.fill();
    }
    g.restore();
  }

  /** Everything off the map in one picture: a shade deeper than the ground that can be built on. */
  function outskirts(): HTMLCanvasElement {
    const image = document.createElement('canvas');
    image.width = CANVAS_W * dpr;
    image.height = CANVAS_H * dpr;
    const c = image.getContext('2d');
    if (!c) return image;
    c.scale(dpr, dpr);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    paintOutskirts(c, country!.land, frame!.rotation, frame!.view, season, dpr);
    c.fillStyle = ['rgba(28, 92, 60, 0.2)', 'rgba(28, 92, 60, 0.2)', 'rgba(110, 66, 30, 0.2)', 'rgba(110, 145, 180, 0.24)'][season];
    c.beginPath();
    c.rect(0, 0, CANVAS_W, CANVAS_H);
    [P(0, 0), P(dims.w, 0), P(dims.w, dims.h), P(0, dims.h)].forEach((p, k) => (k ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
    c.fill('evenodd');
    paintBounds(c, frame!.view, dims.w, dims.h, (x, y) => !wet(cell(x, y)));
    return image;
  }

  /** Keeps a stretch of waterline for the wash, unless nearer land or a bridge hides it. */
  function addFoam(a: Pt, b: Pt) {
    const open = (x: number, y: number) => {
      const p = (x - frame!.view.originX) / HALF_W;
      const q = (y - ORIGIN_Y) / HALF_H;
      const c = cell(Math.floor((p + q) / 2), Math.floor((q - p) / 2));
      return c === 'water' || c === 'sea';
    };
    const x = (a.x + b.x) / 2;
    const y = (a.y + b.y) / 2;
    if (open(x, y + 0.6) && open(x, y + 5)) foam.push([a, b]);
  }

  function paintSea(g: CanvasRenderingContext2D) {
    islet = null;
    if (country!.land.sea !== null) {
      const at = rotatePoint(...ROCK[country!.land.sea], CITY_W, CITY_H, frame!.rotation);
      islet = P(at.tx, at.ty, -DROP);
    }
    /** The view tile under a point of the picture at sea level, unrounded. */
    const over = (x: number, y: number) => {
      const a = (x - frame!.view.originX) / HALF_W;
      const b = (y - DROP - ORIGIN_Y) / HALF_H;
      return { x: (a + b) / 2, y: (b - a) / 2 };
    };
    const dry = (x: number, y: number) => {
      const at = over(x, y);
      if (!wet(cell(Math.floor(at.x), Math.floor(at.y)))) return true;
      return !!islet && Math.hypot((x - islet.x) / 33, (y - islet.y) / 15) < 1;
    };
    // Bridges are wet, so laying a road never moves the shore: this repaints
    // only for a turn of the map, winter, a new screen or a new city.
    const key = `${frame!.rotation}.${season === 3}.${dpr}.${frame!.tiles.map(tile => (wet(tile.type) ? 1 : 0)).join('')}`;
    if (seaArt?.key !== key) seaArt = { key, image: sea(CANVAS_W, CANVAS_H, dpr, season === 3, dry) };
    g.drawImage(seaArt.image, 0, 0, CANVAS_W, CANVAS_H);
    swell = [];
    for (let k = 0; k < 520; k++) {
      const x = hash01(k, 301) * CANVAS_W;
      const y = hash01(k, 302) * CANVAS_H;
      const at = over(x, y);
      if ([[-0.3, 0], [0.3, 0], [0, -0.3], [0, 0.3]].some(([dx, dy]) => !wet(cell(Math.floor(at.x + dx), Math.floor(at.y + dy))))) continue;
      // Shorter on a river than out at sea.
      const inland = [[-3, 0], [3, 0], [0, -3], [0, 3]].some(([dx, dy]) => !wet(cell(Math.floor(at.x + dx), Math.floor(at.y + dy))));
      if (islet && Math.hypot((x - islet.x) / 44, (y - islet.y) / 22) < 1) continue;
      swell.push({ x, y, w: (inland ? 1.6 : 2.6) + hash01(k, 303) * (inland ? 2 : 5), beat: hash01(k, 304) * 6.28, dim: 0.4 + hash01(k, 305) * 0.6 });
    }
  }

  /** The rock the lighthouse stands on, out at sea. */
  function paintIslet(g: CanvasRenderingContext2D, c: Pt) {
    const ring = (rx: number, ry: number, dy: number, fill: string) => {
      g.fillStyle = fill;
      g.beginPath();
      for (let k = 0; k <= 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const r = 1 + (hash01(k % 16, 311) - 0.5) * 0.24;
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
    const paved = tile.type === 'road' || (tile.type !== 'empty' && tile.type !== 'tree' && tile.type !== 'park' && tile.type !== 'rubble');

    if (isRoad(tile.type)) {
      paintRoad(g, vx, vy, i, 0);
      return;
    }
    if (!paved) {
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
  }

  function paintMeadow(g: CanvasRenderingContext2D, vx: number, vy: number, i: number, open: boolean) {
    // Taller grass comes in stands, thick here and absent there.
    const [west, east, north, south] = [cell(vx - 1, vy), cell(vx + 1, vy), cell(vx, vy - 1), cell(vx, vy + 1)].map(wet);
    const inland = (x: number, y: number) => !((west && x < 0.3) || (east && x > 0.7) || (north && y < 0.3) || (south && y > 0.7));
    const stand = Math.max(0, Math.round((noise2((i % CITY_W) / 2.3, Math.floor(i / CITY_W) / 2.3, 111) - 0.42) * (season === 3 ? 4 : 15)));
    for (const [tone, dx] of [[shadeColor(TUFT[season], 0.84), 0.5], [season === 3 ? '#c4bfa9' : shadeColor(TUFT[season], 1.16), 0]] as const) {
      g.strokeStyle = tone;
      g.lineWidth = 0.6;
      g.beginPath();
      for (let k = 0; k < stand; k++) {
        const [fx, fy] = [0.08 + hash01(i, 110 + k) * 0.84, 0.08 + hash01(i, 120 + k) * 0.84];
        if (!inland(fx, fy)) continue;
        const c = P(vx + fx, vy + fy);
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
      addFoam(at(0, DROP + 1), at(0.16, DROP + 1));
      addFoam(at(0.84, DROP + 1), at(1, DROP + 1));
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
        if (offMap(v.x + dx, v.y + dy) || roadCell(v.x + dx, v.y + dy)) continue;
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

  interface Boat { tx: number; ty: number; dx: number; dy: number; behind: boolean }
  /** Boats ply the coast to and fro across the picture; `n` picks the lane. */
  function boatAt(n: number): Boat {
    const side = country!.land.sea!;
    // Both lanes run between the shore and the lighthouse.
    const out = 1.8 + (n % 2) * 1.2;
    const long = (side % 2 ? CITY_H : CITY_W) + BOAT_RUN * 2;
    const way = n % 2 ? -1 : 1;
    const s = (((t * [0.42, 0.3, 0.55, 0.36][n] * way + n * long * 0.31 + 9) % long) + long) % long - BOAT_RUN;
    const lane = (at: number): Pt => {
      const [x, y] = side === 0 ? [at, -out] : side === 1 ? [CITY_W + out, at] : side === 2 ? [at, CITY_H + out] : [-out, at];
      const p = rotatePoint(x, y, CITY_W, CITY_H, frame!.rotation);
      return { x: p.tx, y: p.ty };
    };
    const here = lane(s);
    const ahead = lane(s + way);
    return { tx: here.x, ty: here.y, dx: ahead.x - here.x, dy: ahead.y - here.y, behind: here.x < 0 || here.y < 0 };
  }

  /** A hull and what stands on it, in the city's own projection: `u` runs to the bow, `v` to one side. */
  function drawBoat(ctx: CanvasRenderingContext2D, n: number, boat: Boat) {
    const bob = Math.sin(t * 1.7 + n) * 0.5;
    const at = (u: number, v: number, z: number) => P(boat.tx + boat.dx * u - boat.dy * v, boat.ty + boat.dy * u + boat.dx * v, z - DROP + (z > 0 ? bob : 0));
    const cargo = n > 1;
    const L = cargo ? 0.5 : 0.34;
    const B = cargo ? 0.15 : 0.11;
    // The wake opens from the bow, and the screw leaves a pale road astern.
    const wash = (pts: [number, number][], alpha: number) => quad(ctx, pts.map(([u, v]) => at(u, v, 0)), `rgba(255, 255, 255, ${alpha})`);
    for (const side of [-1, 1]) {
      wash([[L * 0.9, side * B * 0.2], [-L * 1.2, side * B * 1.9], [-L * 1.2, side * B * 1.45]], 0.75);
      wash([[-L * 1.2, side * B * 1.9], [-L * 3.4, side * B * 3.6], [-L * 1.2, side * B * 1.45]], 0.4);
    }
    wash([[-L * 0.9, -B * 0.7], [-L * 0.9, B * 0.7], [-L * 2.6, B * 0.5], [-L * 4, 0], [-L * 2.6, -B * 0.5]], 0.26);
    quad(ctx, [at(L, 0, 0), at(L * 0.4, B * 1.15, 0), at(-L, B * 1.1, 0), at(-L, -B * 1.1, 0), at(L * 0.4, -B * 1.15, 0)].map(p => ({ x: p.x + 2, y: p.y + 1.6 })), 'rgba(10, 60, 110, 0.3)');

    // Faces wound one way on screen face the eye.
    const face = (pts: Pt[], color: string) => {
      let area = 0;
      pts.forEach((p, k) => {
        const q = pts[(k + 1) % pts.length];
        area += p.x * q.y - q.x * p.y;
      });
      if (area < 0) quad(ctx, pts, color);
    };
    const shine = (p: Pt, q: Pt) => 0.9 + Math.max(-0.16, Math.min(0.1, (p.y - q.y) * 0.03));
    const solid = (ring: [number, number][], z0: (u: number) => number, z1: (u: number) => number, color: string, top: string, flare = 1) => {
      ring.forEach(([u, v], k) => {
        const [u2, v2] = ring[(k + 1) % ring.length];
        const a = at(u * flare, v * flare, z0(u));
        const b = at(u2 * flare, v2 * flare, z0(u2));
        face([at(u, v, z1(u)), at(u2, v2, z1(u2)), b, a], shadeColor(color, shine(a, b)));
      });
      quad(ctx, ring.map(([u, v]) => at(u, v, z1(u))), top);
    };
    const block = (u0: number, u1: number, v: number, z0: number, z1: number, color: string, top = shadeColor(color, 1.12)) =>
      solid([[u0, -v], [u1, -v], [u1, v], [u0, v]], () => z0, () => z1, color, top);
    const ring: [number, number][] = [[-L, -B * 0.8], [-L * 0.4, -B], [L * 0.35, -B], [L * 0.75, -B * 0.6], [L, 0], [L * 0.75, B * 0.6], [L * 0.35, B], [-L * 0.4, B], [-L, B * 0.8]];
    const sheer = (h: number) => (u: number) => h + Math.max(0, u / L) ** 2 * h * 0.55;
    const paint = ['#ffffff', '#2f6fd0', '#e2503c', '#2f9e8a'][n];
    if (!cargo) {
      solid(ring, () => 0.1, sheer(3.2), paint, '#ffffff', 0.86);
      quad(ctx, ring.map(([u, v]) => at(u * 0.86, v * 0.72, sheer(3.2)(u))), '#d9a066');
      block(-L * 0.1, L * 0.34, B * 0.42, 3.2, 5, '#ffffff');
      const mast = L * 0.2;
      const foot = at(mast, 0, 3);
      const peak = at(mast, 0, 25);
      // Both sails belly to leeward of the mast.
      const sail = (a: Pt, b: Pt, belly: Pt, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.quadraticCurveTo(belly.x, belly.y, peak.x, peak.y + 1);
        ctx.closePath();
        ctx.fill();
      };
      sail(at(mast, 0, 6), at(-L * 0.95, B * 0.5, 6.4), at(-L * 0.6, B * 1.5, 14), n ? '#ffd84d' : '#ff8a5c');
      sail(at(mast, 0, 6), at(-L * 0.3, B * 0.24, 6.2), at(-L * 0.12, B * 0.5, 14), n ? '#ffe68a' : '#ffab85');
      sail(at(mast + L * 0.1, 0, 6), at(L * 0.96, 0, 5.4), at(L * 0.75, B * 1.2, 12), '#ffffff');
      ctx.strokeStyle = '#7a5539';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(foot.x, foot.y);
      ctx.lineTo(peak.x, peak.y);
      ctx.stroke();
      return;
    }
    solid(ring, () => 0.1, sheer(4.4), paint, '#ffffff', 0.9);
    quad(ctx, ring.map(([u, v]) => at(u * 0.92, v * 0.8, sheer(4.4)(u) - 0.2)), '#9db0b8');
    const parts: [number, () => void][] = [
      [-L * 0.62, () => {
        block(-L * 0.86, -L * 0.42, B * 0.62, 4.4, 9.4, '#ffffff');
        block(-L * 0.8, -L * 0.48, B * 0.56, 9.4, 12.2, '#5fa9cf', '#ffffff');
        block(-L * 0.78, -L * 0.62, B * 0.22, 12.2, 15.6, '#ffcf4a', '#3f4754');
      }],
      ...(['#f0952b', '#4f93c9', '#5aa86a'] as const).map((c, k): [number, () => void] => [
        -L * 0.24 + k * L * 0.3,
        () => block(-L * 0.36 + k * L * 0.3, -L * 0.1 + k * L * 0.3, B * 0.68, 4.4, k === 1 ? 10 : 7.4, c)
      ])
    ];
    const toEye = boat.dx + boat.dy;
    parts.sort((a, b) => (a[0] - b[0]) * toEye).forEach(([, draw]) => draw());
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

  /**
   * How far a service would reach from here, under the cursor's own marks: a
   * flat square in the service's colour, over what the ones already standing
   * cover between them.
   */
  function drawReach(ctx: CanvasRenderingContext2D, v: { x: number; y: number }, tool: ServiceType) {
    const r = SERVICE_RADIUS[tool];
    const square = (x: number, y: number) =>
      [[x - r, y - r], [x + r + 1, y - r], [x + r + 1, y + r + 1], [x - r, y + r + 1]].forEach(([cx, cy], k) => {
        const p = P(Math.min(dims.w, Math.max(0, cx)), Math.min(dims.h, Math.max(0, cy)));
        if (k) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
      });
    // One path for them all, so that where two overlap is no lighter.
    ctx.beginPath();
    frame!.tiles.forEach((tile, i) => {
      if (tile.type !== tool) return;
      const at = rotateTile(i % CITY_W, Math.floor(i / CITY_W), CITY_W, CITY_H, frame!.rotation);
      square(at.x, at.y);
      ctx.closePath();
    });
    ctx.fillStyle = season === 3 ? 'rgba(40, 70, 110, 0.2)' : 'rgba(255, 255, 255, 0.3)';
    ctx.fill();
    ctx.beginPath();
    square(v.x, v.y);
    ctx.closePath();
    ctx.globalAlpha = 0.26;
    ctx.fillStyle = REACH[tool];
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(20, 34, 58, 0.6)';
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.strokeStyle = REACH[tool];
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  /** Marks the tile under the cursor, with a ghost of what would go there. */
  function drawCursor(ctx: CanvasRenderingContext2D, i: number, valid: boolean, tool: string) {
    if (!frame) return;
    const v = rotateTile(i % CITY_W, Math.floor(i / CITY_W), CITY_W, CITY_H, frame.rotation);
    if (tool in SERVICE_RADIUS) drawReach(ctx, v, tool as ServiceType);
    // What a builder places by: pegs where open plots meet, and only round the hand that is placing.
    ctx.fillStyle = season === 3 ? '#4d7ea8' : '#ffffff';
    for (let y = v.y - 3; y <= v.y + 4; y++) {
      for (let x = v.x - 3; x <= v.x + 4; x++) {
        const far = Math.hypot(x - v.x - 0.5, y - v.y - 0.5);
        if (far > 3.7 || [cell(x, y), cell(x - 1, y), cell(x, y - 1), cell(x - 1, y - 1)].some(c => c !== 'empty')) continue;
        const n = P(x, y);
        ctx.globalAlpha = 0.75 * (1 - far / 3.9);
        ctx.beginPath();
        ctx.ellipse(n.x, n.y, 1.5, 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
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
    if (country?.tiles !== next.tiles) {
      country = { tiles: next.tiles, land: createOutskirts(next.tiles) };
      seaArt = null;
      signature = 0;
    }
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
    const boats = country!.land.sea === null ? [] : [0, 1, 2, 3].map(boatAt);
    boats.forEach((b, n) => b.behind && drawBoat(ctx, n, b));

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

    boats.forEach((b, n) => !b.behind && drawBoat(ctx, n, b));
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
