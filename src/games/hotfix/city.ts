/**
 * HOTFIX's city from straight above, baked: ground, shadows, roofs, trees and
 * landmarks, and the lit windows and lamps that come up with the dusk.
 *
 * It is static, so it is baked, but not through `createStaticLayer`: that
 * helper bakes one canvas-sized layer, and this map is nine times the size of
 * the screen and scrolls and zooms under a camera. `createCityLayer` is the
 * same idea cut into chunks, baked on first sight at a fixed scale and kept
 * in a small cache. Nothing static is repainted per frame.
 *
 * Two rules keep the picture honest about the collision grid in `map.ts`.
 * Anything drawn standing on open ground stays within `HUG` pixels of a wall,
 * which is nearer than a car or a walker can get, and everything else on open
 * ground is flat paint. The same goes the other way: a building's front is
 * drawn inside its own footprint, never below it.
 */
import { fbm, hash01, keep, noise2, shadeColor, surfaceBake } from '../engine';
import { CITY, COLS, ROAD_X, ROAD_Y, ROWS, T, TILE, districtAt, tileAt, type District, type Lot, type LotStyle } from './map';
import { box, disc, pick, poly, type Ctx } from './paint';
import { paintGrassDetail, paintLaneDetail, paintPaveDetail, paintPlazaDetail, paintQuayDetail, paintRoadDetail, paintRoadWear } from './street';

export const VIEW_W = 640;
export const VIEW_H = 400;

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

const CHUNK = 8;
const CHUNK_PX = CHUNK * TILE;
const MAX_CHUNKS = 24;
/** Tiles painted beyond a chunk's own edge, so whatever spills over it meets its other half. */
const MARGIN = 2;
/** The sun is in the north west: how far a roof's shadow falls. */
const SUN_X = 13;
const SUN_Y = 17;
/** Height of the strip of south-facing front drawn along a building's lower edge. */
const WALL = 11;
const HUG = 5;
/** How much of an Eixample corner is cut off. Small, because the corner is still solid. */
const CUT = 9;
const SHADOW = 'rgba(44, 32, 74, 0.34)';

const hashAt = (tx: number, ty: number, salt: number): number => hash01(tx * 71 + ty * 131, salt);
// --- Surfaces -----------------------------------------------------------------------
//
// Each surface is a handful of 32-pixel swatches painted once and stamped per
// tile, which is what lets a street be laid in individual setts and still bake
// in a few milliseconds.

type Surface = 'setts' | 'asphalt' | 'concrete' | 'flags' | 'panot' | 'slabs' | 'cobbles' | 'plaza' | 'gravel' | 'quay' | 'grass' | 'lawn';

const VARIANTS = 4;

const speckle = (ctx: Ctx, v: number, n: number, colors: readonly string[]): void => {
  for (let k = 0; k < n; k++) {
    ctx.fillStyle = colors[k % colors.length];
    ctx.fillRect(Math.floor(hash01(k + v * 97, 21) * 31), Math.floor(hash01(k + v * 97, 22) * 31), 1, 1);
  }
};

const SURFACES: Record<Surface, (ctx: Ctx, v: number) => void> = {
  setts(ctx, v) {
    box(ctx, '#93909c', 0, 0, TILE, TILE);
    for (let r = 0; r < 8; r++) {
      for (let c = -1; c < 5; c++) {
        const roll = hash01(r * 11 + ((c + 4) % 4) + v * 53, 5);
        ctx.fillStyle = shadeColor(roll < 0.12 ? '#b8a7a4' : '#a8a5b0', 0.95 + roll * 0.1);
        ctx.fillRect(c * 8 + (r % 2 ? 4 : 0) + 0.5, r * 4 + 0.5, 7.2, 3.2);
      }
    }
  },
  asphalt(ctx, v) {
    box(ctx, '#9298a5', 0, 0, TILE, TILE);
    speckle(ctx, v, 26, ['#a5abb7', '#858b98', '#b0b5bf']);
  },
  concrete(ctx, v) {
    box(ctx, '#a5a29d', 0, 0, TILE, TILE);
    speckle(ctx, v, 22, ['#b6b3ad', '#979490']);
    if (v === 1) box(ctx, 'rgba(60, 56, 60, 0.13)', 6, 9, 17, 12);
  },
  flags(ctx, v) {
    box(ctx, '#d8c8a4', 0, 0, TILE, TILE);
    for (let r = 0; r < 2; r++) {
      const cut = 8 + Math.floor(hash01(v * 3 + r, 6) * 14);
      box(ctx, shadeColor('#d8c8a4', 0.95 + hash01(v + r, 7) * 0.09), 0, r * 16, cut, 16);
      box(ctx, shadeColor('#dccdac', 0.97 + hash01(v + r, 8) * 0.08), cut, r * 16, TILE - cut, 16);
      box(ctx, 'rgba(112, 84, 48, 0.24)', 0, r * 16, TILE, 1);
      box(ctx, 'rgba(112, 84, 48, 0.24)', cut, r * 16, 1, 16);
      box(ctx, 'rgba(255, 250, 230, 0.35)', cut + 1, r * 16 + 1, TILE - cut - 2, 1);
    }
  },
  panot(ctx) {
    // Barcelona's pavement: the four-petal flower tile.
    box(ctx, '#eadcc2', 0, 0, TILE, TILE);
    for (let cy = 0; cy < 4; cy++) {
      for (let cx = 0; cx < 4; cx++) {
        const px = cx * 8 + 4;
        const py = cy * 8 + 4;
        ctx.fillStyle = (cx + cy) % 2 ? '#e2d1b2' : '#efe3cc';
        ctx.fillRect(px - 4, py - 4, 8, 8);
        ctx.fillStyle = 'rgba(168, 112, 74, 0.38)';
        ctx.fillRect(px - 2.5, py - 0.6, 5, 1.2);
        ctx.fillRect(px - 0.6, py - 2.5, 1.2, 5);
      }
    }
  },
  slabs(ctx, v) {
    box(ctx, shadeColor('#d2ccba', 0.98 + v * 0.013), 0, 0, TILE, TILE);
    box(ctx, 'rgba(80, 74, 60, 0.2)', 0, 0, TILE, 1);
    box(ctx, 'rgba(80, 74, 60, 0.2)', 0, 0, 1, TILE);
    speckle(ctx, v, 10, ['#beb7a3', '#e2ddcf']);
  },
  cobbles(ctx, v) {
    box(ctx, '#8b7558', 0, 0, TILE, TILE);
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const roll = hash01(r * 7 + c + v * 31, 9);
        ctx.fillStyle = shadeColor('#b99f7a', 0.9 + roll * 0.24);
        ctx.beginPath();
        ctx.ellipse(c * 6.4 + 3.2 + (r % 2 ? 1 : -1) * 0.8, r * 6.4 + 3.2, 2.9, 2.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },
  plaza(ctx, v) {
    box(ctx, '#f0dcb0', 0, 0, TILE, TILE);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        if ((r + c + v) % 2) box(ctx, '#e8cf9c', c * 16, r * 16, 16, 16);
        poly(ctx, [[c * 16 + 8, r * 16 + 4], [c * 16 + 12, r * 16 + 8], [c * 16 + 8, r * 16 + 12], [c * 16 + 4, r * 16 + 8]], 'rgba(201, 122, 84, 0.32)');
      }
    }
    box(ctx, 'rgba(140, 100, 50, 0.16)', 0, 0, TILE, 1);
    box(ctx, 'rgba(140, 100, 50, 0.16)', 0, 0, 1, TILE);
  },
  gravel(ctx, v) {
    box(ctx, '#e6cf9e', 0, 0, TILE, TILE);
    speckle(ctx, v, 40, ['#d3b981', '#f4e4bf', '#c9ac74']);
  },
  quay(ctx, v) {
    box(ctx, shadeColor('#cdc3ae', 0.98 + v * 0.012), 0, 0, TILE, TILE);
    box(ctx, 'rgba(90, 76, 56, 0.16)', 0, 0, TILE, 1);
    box(ctx, 'rgba(90, 76, 56, 0.16)', 0, 0, 1, TILE);
    speckle(ctx, v, 14, ['#b9ae97', '#dfd7c5', '#a89c85']);
  },
  grass(ctx, v) {
    box(ctx, '#7cbf4f', 0, 0, TILE, TILE);
    speckle(ctx, v, 26, ['#8fd05d', '#6aab43', '#9bd968']);
    for (let k = 0; k < 5; k++) {
      const x = Math.floor(hash01(k + v * 13, 31) * 28) + 1;
      const y = Math.floor(hash01(k + v * 13, 32) * 27) + 1;
      box(ctx, '#5f9e3c', x, y + 1, 1, 2);
      box(ctx, '#a5e070', x + 1, y, 1, 3);
    }
  },
  lawn(ctx, v) {
    box(ctx, '#6fb54a', 0, 0, TILE, TILE);
    box(ctx, 'rgba(210, 255, 150, 0.16)', 0, 0, 16, TILE);
    speckle(ctx, v, 14, ['#86cc58', '#5c9f3c']);
  }
};

function createSwatches(scale: number): (ctx: Ctx, surface: Surface, tx: number, ty: number) => void {
  const cache = new Map<string, HTMLCanvasElement>();
  return (ctx, surface, tx, ty) => {
    const v = Math.floor(hashAt(tx, ty, 77) * VARIANTS);
    const key = `${surface}${v}`;
    let swatch = cache.get(key);
    if (!swatch) {
      swatch = document.createElement('canvas');
      swatch.width = swatch.height = TILE * scale;
      const s = swatch.getContext('2d');
      if (s) {
        s.scale(scale, scale);
        SURFACES[surface](s, v);
      }
      cache.set(key, swatch);
    }
    ctx.drawImage(swatch, tx * TILE, ty * TILE, TILE, TILE);
  };
}

/** Which district's ground a tile wears: a boundary road belongs whole to the district east of it, so no street changes colour down its middle. */
const groundOf = (tx: number): District => districtAt((tx + 1) * TILE);

const ROAD_SURFACE: Record<District, Surface> = { old: 'setts', eix: 'asphalt', port: 'concrete' };
const PAVE_SURFACE: Record<District, Surface> = { old: 'flags', eix: 'panot', port: 'slabs' };

function surfaceOf(tx: number, ty: number): Surface | null {
  const district = groundOf(tx);
  switch (tileAt(tx, ty)) {
    case T.Road:
      return ROAD_SURFACE[district];
    case T.Pave:
      return PAVE_SURFACE[district];
    case T.Lane:
      return 'cobbles';
    case T.Plaza:
      return district === 'old' ? 'gravel' : 'plaza';
    case T.Quay:
      return 'quay';
    case T.Grass:
      return 'grass';
    case T.Tree:
      return district === 'old' ? 'grass' : 'plaza';
    case T.Yard:
      return 'lawn';
    default:
      return null;
  }
}

// --- Ground -----------------------------------------------------------------------

const inPair = (v: number, starts: readonly number[]): boolean => starts.some(s => v === s || v === s + 1);
const isRoad = (tx: number, ty: number): boolean => tileAt(tx, ty) === T.Road;
const isWater = (tx: number, ty: number): boolean => ty >= 0 && tx >= 0 && tx < COLS && tileAt(tx, ty) === T.Water;
/** The firth runs along the top of the map; the only other water is the park's pond. */
export const FIRTH_ROWS = 4;

function paintRoadMarks(ctx: Ctx, tx: number, ty: number): void {
  const x = tx * TILE;
  const y = ty * TILE;
  const district = groundOf(tx);
  const horizontal = inPair(ty, ROAD_Y);
  const vertical = inPair(tx, ROAD_X);
  if (horizontal && vertical) {
    // A yellow box across some of the crossings.
    const ox = x - (ROAD_X.includes(tx as never) ? 0 : TILE);
    const oy = y - (ROAD_Y.includes(ty as never) ? 0 : TILE);
    if (hash01(ox * 3 + oy, 14) < 0.55) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(Math.max(x, ox + 6), Math.max(y, oy + 6), Math.min(x + TILE, ox + 58) - Math.max(x, ox + 6), Math.min(y + TILE, oy + 58) - Math.max(y, oy + 6));
      ctx.clip();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.6)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.rect(ox + 6.7, oy + 6.7, 50.6, 50.6);
      for (let k = -48; k <= 48; k += 13) {
        ctx.moveTo(ox + 6 + k, oy + 6);
        ctx.lineTo(ox + 58 + k, oy + 58);
        ctx.moveTo(ox + 58 + k, oy + 6);
        ctx.lineTo(ox + 6 + k, oy + 58);
      }
      ctx.stroke();
      ctx.restore();
    }
    return;
  }
  // The gutter, and along it double yellows in the old town, one blue line for paid parking in the Eixample, one white at the port.
  const edge = (dx: number, dy: number) => {
    const at = (inset: number, w: number, color: string) => {
      ctx.fillStyle = color;
      if (dy) ctx.fillRect(x, dy < 0 ? y + inset : y + TILE - inset - w, TILE, w);
      else ctx.fillRect(dx < 0 ? x + inset : x + TILE - inset - w, y, w, TILE);
    };
    at(0, 1.5, 'rgba(40, 32, 50, 0.32)');
    if (district === 'old') {
      at(2.5, 1, '#f2c418');
      at(4.5, 1, '#f2c418');
    } else at(3, 1.4, district === 'eix' ? '#3f8fe0' : 'rgba(255, 255, 255, 0.75)');
  };
  if (horizontal) {
    if (!isRoad(tx, ty - 1)) edge(0, -1);
    if (!isRoad(tx, ty + 1)) edge(0, 1);
  } else {
    if (!isRoad(tx - 1, ty)) edge(-1, 0);
    if (!isRoad(tx + 1, ty)) edge(1, 0);
  }
  // Centre line, broken; a zebra crossing on the way into each junction.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  if (horizontal) {
    const atJunction = inPair(tx - 1, ROAD_X) || inPair(tx + 1, ROAD_X);
    if (atJunction) for (let k = 0; k < 4; k++) ctx.fillRect(x + 9, y + 2 + k * 8, 14, 4.5);
    else ctx.fillRect(x + 8, ROAD_Y.includes(ty as never) ? y + TILE - 1 : y, 16, 1);
  } else {
    const atJunction = inPair(ty - 1, ROAD_Y) || inPair(ty + 1, ROAD_Y);
    if (atJunction) for (let k = 0; k < 4; k++) ctx.fillRect(x + 2 + k * 8, y + 9, 4.5, 14);
    else ctx.fillRect(ROAD_X.includes(tx as never) ? x + TILE - 1 : x, y + 8, 1, 16);
  }
  const roll = hashAt(tx, ty, 41);
  if (roll < 0.07) {
    disc(ctx, x + 16, y + 16, 4.5, 'rgba(52, 46, 58, 0.55)');
    disc(ctx, x + 16, y + 16, 3.4, '#a19c98');
    box(ctx, 'rgba(52, 46, 58, 0.5)', x + 13.5, y + 14.6, 5, 0.8);
    box(ctx, 'rgba(52, 46, 58, 0.5)', x + 13.5, y + 16.6, 5, 0.8);
  } else if (roll > 0.975) {
    // A patch the utilities left.
    box(ctx, 'rgba(48, 40, 56, 0.16)', x + 5, y + 8, 20, 11);
    ctx.strokeStyle = 'rgba(48, 40, 56, 0.25)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x + 5, y + 8, 20, 11);
  }
}

function paintPavement(ctx: Ctx, tx: number, ty: number, stamp: (ctx: Ctx, s: Surface, tx: number, ty: number) => void): void {
  const x = tx * TILE;
  const y = ty * TILE;
  const district = groundOf(tx);
  // Kerb: a pale lip wherever the pavement meets the road.
  ctx.fillStyle = district === 'old' ? '#f4ead0' : '#fdf6e6';
  if (isRoad(tx, ty - 1)) ctx.fillRect(x, y, TILE, 2.5);
  if (isRoad(tx, ty + 1)) ctx.fillRect(x, y + TILE - 2.5, TILE, 2.5);
  if (isRoad(tx - 1, ty)) ctx.fillRect(x, y, 2.5, TILE);
  if (isRoad(tx + 1, ty)) ctx.fillRect(x + TILE - 2.5, y, 2.5, TILE);
  if (district === 'eix') {
    // The xamfrà: every block here has its corners cut off, so the junctions are little octagonal squares.
    for (const [ox, oy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      if (!isRoad(tx + ox, ty) || !isRoad(tx, ty + oy)) continue;
      const cx = ox < 0 ? x : x + TILE;
      const cy = oy < 0 ? y : y + TILE;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx - ox * 18, cy);
      ctx.lineTo(cx, cy - oy * 18);
      ctx.closePath();
      ctx.clip();
      stamp(ctx, 'asphalt', tx, ty);
      ctx.restore();
      ctx.strokeStyle = '#fdf6e6';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - ox * 18, cy);
      ctx.lineTo(cx, cy - oy * 18);
      ctx.stroke();
    }
  }
  if (ty === FIRTH_ROWS && isWater(tx, ty - 1)) {
    // The promenade's sea wall, coped and railed.
    box(ctx, '#fff7e0', x, y, TILE, 3);
    box(ctx, 'rgba(110, 80, 50, 0.35)', x, y + 3, TILE, 1);
    for (let k = 0; k < 4; k++) box(ctx, '#2f7f8f', x + 3 + k * 8, y + 0.5, 1.5, 2);
    // Wave pattern set into the paving, flat.
    ctx.strokeStyle = district === 'old' ? 'rgba(190, 120, 70, 0.4)' : 'rgba(47, 127, 143, 0.4)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let px = 0; px <= TILE; px += 4) {
      const py = y + 22 + Math.sin(((x + px) / 32) * Math.PI * 2) * 3;
      if (px) ctx.lineTo(x + px, py);
      else ctx.moveTo(x, py);
    }
    ctx.stroke();
  }
}

function paintGrass(ctx: Ctx, tx: number, ty: number): void {
  const x = tx * TILE;
  const y = ty * TILE;
  const h = (salt: number) => hashAt(tx, ty, salt);
  // Broad soft patches, so the lawn does not read as tiles.
  if (h(50) < 0.5) {
    ctx.fillStyle = h(51) < 0.5 ? 'rgba(190, 240, 110, 0.2)' : 'rgba(50, 120, 50, 0.13)';
    ctx.beginPath();
    ctx.ellipse(x + h(52) * TILE, y + h(53) * TILE, 16 + h(54) * 14, 10 + h(55) * 10, h(56) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (tileAt(tx, ty) !== T.Grass) return;
  if (h(57) < 0.4) {
    const color = pick(['#ffffff', '#fde047', '#f9a8d4', '#c4b5fd'], h(58));
    for (let k = 0; k < 5; k++) {
      const fx = x + 5 + h(60 + k) * 22;
      const fy = y + 5 + h(66 + k) * 22;
      disc(ctx, fx, fy, 1.3, color);
      box(ctx, '#d97706', fx - 0.4, fy - 0.4, 0.8, 0.8);
    }
  }
  // Tufts creeping over the edge of the paths.
  ctx.fillStyle = '#6fb246';
  for (let k = 0; k < 6; k++) {
    if (tileAt(tx + 1, ty) === T.Plaza) ctx.fillRect(x + TILE - 1, y + k * 5.4 + h(70 + k) * 3, 1.5 + h(80 + k) * 2.5, 2.4);
    if (tileAt(tx - 1, ty) === T.Plaza) ctx.fillRect(x - 1 - h(80 + k) * 2.5, y + k * 5.4 + h(70 + k) * 3, 2.5 + h(80 + k) * 2, 2.4);
    if (tileAt(tx, ty + 1) === T.Plaza) ctx.fillRect(x + k * 5.4 + h(70 + k) * 3, y + TILE - 1, 2.4, 1.5 + h(80 + k) * 2.5);
    if (tileAt(tx, ty - 1) === T.Plaza) ctx.fillRect(x + k * 5.4 + h(70 + k) * 3, y - 1 - h(80 + k) * 2, 2.4, 2.5 + h(80 + k) * 2);
  }
}

function paintQuay(ctx: Ctx, tx: number, ty: number): void {
  const x = tx * TILE;
  const y = ty * TILE;
  const h = (salt: number) => hashAt(tx, ty, salt);
  if (ty < FIRTH_ROWS) {
    // The pier: timber decking with a tyre-hung edge.
    for (let k = 0; k < 8; k++) {
      box(ctx, shadeColor('#c39a63', 0.92 + hash01(k + tx * 3 + ty * 40, 12) * 0.18), x, y + k * 4, TILE, 3.4);
    }
    box(ctx, 'rgba(80, 50, 20, 0.35)', x + 15 + h(4) * 10, y, 1, TILE);
    ctx.fillStyle = '#fff3d0';
    if (isWater(tx - 1, ty)) ctx.fillRect(x, y, 2.5, TILE);
    if (isWater(tx + 1, ty)) ctx.fillRect(x + TILE - 2.5, y, 2.5, TILE);
    if (isWater(tx, ty - 1)) ctx.fillRect(x, y, TILE, 2.5);
    return;
  }
  const campus = ty >= 34;
  if (campus) {
    // The campus car park: painted bays along its middle, and a green border.
    if (ty >= 35 && ty <= 38 && tx >= 42 && tx <= 46) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(x, y + 1, 26, 1.4);
      ctx.fillRect(x, y + 17, 26, 1.4);
      if (h(9) < 0.3) {
        // Reserved for whoever is charging.
        box(ctx, 'rgba(34, 197, 94, 0.55)', x + 1, y + 3, 25, 13);
        poly(ctx, [[x + 14, y + 4], [x + 9, y + 10], [x + 13, y + 10], [x + 11, y + 15], [x + 17, y + 8], [x + 13, y + 8]], '#fefce8');
      }
    }
    return;
  }
  if (tx === 50) {
    // The lane the straddle carriers keep to.
    box(ctx, '#f7c21c', x + 3, y, 2, TILE);
    box(ctx, '#f7c21c', x + 27, y, 2, TILE);
    if (ty % 2) poly(ctx, [[x + 16, y + 6], [x + 23, y + 16], [x + 18, y + 16], [x + 18, y + 26], [x + 14, y + 26], [x + 14, y + 16], [x + 9, y + 16]], 'rgba(255, 255, 255, 0.75)');
  } else if (ty === 10) {
    box(ctx, 'rgba(120, 90, 60, 0.5)', x, y + 9, TILE, 1.6);
    box(ctx, 'rgba(120, 90, 60, 0.5)', x, y + 22, TILE, 1.6);
    box(ctx, 'rgba(255, 248, 230, 0.6)', x, y + 8.4, TILE, 0.8);
    box(ctx, 'rgba(255, 248, 230, 0.6)', x, y + 21.4, TILE, 0.8);
  } else if (h(2) < 0.3) {
    ctx.fillStyle = 'rgba(247, 194, 28, 0.8)';
    for (let k = 0; k < 4; k++) poly(ctx, [[x + 3 + k * 7, y + 24], [x + 7 + k * 7, y + 24], [x + 10 + k * 7, y + 30], [x + 6 + k * 7, y + 30]], 'rgba(247, 194, 28, 0.8)');
  }
  if (h(5) < 0.14) {
    ctx.fillStyle = 'rgba(70, 50, 60, 0.12)';
    ctx.beginPath();
    ctx.ellipse(x + 14, y + 16, 10, 6, h(6) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintYard(ctx: Ctx, tx: number, ty: number): void {
  const x = tx * TILE;
  const y = ty * TILE;
  const roll = hashAt(tx, ty, 90);
  if (roll < 0.2) {
    // A neighbours' patio with its long table.
    box(ctx, '#e7b48a', x + 2, y + 2, 28, 28);
    for (let k = 0; k < 4; k++) box(ctx, 'rgba(150, 80, 40, 0.25)', x + 2, y + 2 + k * 7, 28, 0.8);
    box(ctx, SHADOW, x + 10, y + 12, 17, 9);
    box(ctx, '#fef3e2', x + 7, y + 9, 17, 9);
    for (let k = 0; k < 4; k++) {
      disc(ctx, x + 9.5 + k * 4, y + 6, 1.7, '#2f9e8f');
      disc(ctx, x + 9.5 + k * 4, y + 21, 1.7, '#e0564a');
    }
  } else if (roll < 0.3) {
    // A paddling pool.
    disc(ctx, x + 19, y + 20, 9.5, SHADOW);
    disc(ctx, x + 16, y + 16, 9.5, '#f8fafc');
    disc(ctx, x + 16, y + 16, 8, '#38bdf8');
    disc(ctx, x + 14, y + 14, 3.5, '#7dd3fc');
    disc(ctx, x + 19, y + 18, 1.8, '#fde047');
  } else if (roll < 0.42) {
    // Rows of tomatoes.
    for (let k = 0; k < 4; k++) {
      box(ctx, '#8a5a36', x + 3, y + 4 + k * 7, 26, 5);
      for (let j = 0; j < 5; j++) {
        disc(ctx, x + 6 + j * 5, y + 6.5 + k * 7, 2.2, '#4d9c3a');
        if ((j + k) % 2) disc(ctx, x + 6.8 + j * 5, y + 6 + k * 7, 0.9, '#ef4444');
      }
    }
  } else paintTree(ctx, tx, ty, roll < 0.62 ? 'palm' : 'orange');
}

// --- Roofs ------------------------------------------------------------------------

const raised = (tx: number, ty: number): boolean => {
  const t = tileAt(tx, ty);
  return t === T.Building || t === T.Rock;
};
const lotOf = (tx: number, ty: number): number =>
  tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS ? -2 : raised(tx, ty) ? CITY.lotAt[ty * COLS + tx] : -1;

const LANDMARKS = new Set<LotStyle>(['castle', 'basilica', 'lighthouse', 'market', 'datacentre', 'nick', 'clinic', 'pub', 'hall']);

interface Roofed {
  style: LotStyle;
  tint: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** The lot id its tiles carry, for clipping an L-shaped lot; -1 for the anonymous town round the edge. */
  id: number;
}

/** The town beyond the last road, which the map holds as one lot, cut into houses of whichever district it borders. */
function edgeHouses(): Roofed[] {
  const out: Roofed[] = [];
  const add = (x0: number, y0: number, x1: number, y1: number) => {
    const roll = hash01(x0 * 17 + y0 * 5, 8);
    const district = districtAt(x0 * TILE);
    out.push({ style: district === 'old' ? 'slate' : district === 'eix' ? 'terracotta' : 'shed', tint: roll, x0, y0, x1, y1, id: -1 });
  };
  for (let y = FIRTH_ROWS; y < ROWS - 2; ) {
    const d = Math.min(ROWS - 2 - y, 2 + Math.floor(hash01(y, 17) * 2));
    add(0, y, 1, y + d - 1);
    add(COLS - 2, y, COLS - 1, y + d - 1);
    y += d;
  }
  for (let x = 0; x < COLS; ) {
    const d = Math.min(COLS - x, 2 + Math.floor(hash01(x, 18) * 2));
    add(x, ROWS - 2, x + d - 1, ROWS - 1);
    x += d;
  }
  return out;
}

const ROOFS: Roofed[] = [
  ...CITY.lots.map((lot, id) => ({ ...lot, id })).filter(lot => lot.x1 >= lot.x0 && !LANDMARKS.has(lot.style)),
  ...edgeHouses()
];

const SLATES = ['#7f97b8', '#8b97ab', '#9490b4', '#7fa2a8', '#cf7a55', '#8fa0b8', '#a0899a'] as const;
const SANDSTONE = ['#f0d9a6', '#e8c792', '#f2cdb0', '#e6d3b0'] as const;
const TERRATS = ['#e08a5b', '#d9774d', '#eda06b', '#e8936f', '#f0dfbf', '#e5a45a'] as const;
const STUCCO = ['#fbe6bd', '#f8cfae', '#f6d98c', '#f4b8a0', '#cfe3cf', '#fdf0dc'] as const;
const SHEDS = ['#4fb0b4', '#e8a33d', '#e9e4d6', '#d96b4a', '#7fa9d6', '#9cbf6a'] as const;
const CONTAINERS = ['#f2703d', '#3d84e6', '#3fb36b', '#e04848', '#f2b52b', '#2bb3c4'] as const;
const SHOPS = ['#c8362f', '#1f6f54', '#2457a6', '#6d2f7a', '#d9822b', '#0f766e'] as const;
const CLOTHES = ['#ffffff', '#ef4444', '#3b82f6', '#fde047', '#f472b6', '#34d399', '#fb923c'] as const;

const rectOf = (lot: Roofed): [number, number, number, number] => [
  lot.x0 * TILE,
  lot.y0 * TILE,
  (lot.x1 - lot.x0 + 1) * TILE,
  (lot.y1 - lot.y0 + 1) * TILE
];

/** Chimney stacks of the old town, for the smoke `life.ts` draws over them. */
export const CHIMNEYS: { x: number; y: number }[] = [];

const isPitched = (lot: Roofed): boolean => lot.style === 'slate' || lot.style === 'shed' || (lot.style === 'terracotta' && lot.id >= 0 && lot.tint > 0.72);

/** The part of a lot's box its roof covers: all of it but the strip its street front shows in. */
function roofBox(lot: Roofed): [number, number, number, number] {
  const [x, y, w, h] = rectOf(lot);
  // Only when the whole lower edge is on the street: an L-shaped lot runs its roof all the way down and the front is laid over it.
  let front = true;
  for (let tx = lot.x0; tx <= lot.x1; tx++) front &&= lotOf(tx, lot.y1 + 1) === -1;
  return [x, y, w, front ? h - WALL : h];
}

/** Where a slate roof's chimneys stand: on one gable, or on both of a big one. */
function chimneysOf(lot: Roofed): { x: number; y: number; along: boolean }[] {
  if (lot.style !== 'slate') return [];
  const [x, y, w, h] = roofBox(lot);
  const flat = w >= h;
  const ends = lot.tint < 0.45 ? [0, 1] : [lot.tint < 0.7 ? 0 : 1];
  return ends.map(e => (flat ? { x: e ? x + w - 6 : x + 6, y: y + h / 2, along: false } : { x: x + w / 2, y: e ? y + h - 6 : y + 6, along: true }));
}
for (const lot of ROOFS) CHIMNEYS.push(...chimneysOf(lot));

function paintPitched(ctx: Ctx, lot: Roofed): void {
  const [x, y, w, h] = roofBox(lot);
  const roll = (salt: number) => hash01(lot.x0 * 31 + lot.y0 * 57, salt);
  const shed = lot.style === 'shed';
  const base = shed ? pick(SHEDS, lot.tint) : lot.style === 'slate' ? pick(SLATES, lot.tint) : pick(['#d9683f', '#cf5f3c', '#e07a48'], roll(3));
  const flat = w >= h;
  const lit = shadeColor(base, 1.14);
  const dim = shadeColor(base, 0.8);
  // Four planes round the ridge: the ones facing the sun light, the others not.
  const hip = shed ? 0 : lot.style === 'terracotta' || roll(4) < 0.35 ? Math.min(w, h) / 2 : 0;
  const mx = x + w / 2;
  const my = y + h / 2;
  if (flat) {
    poly(ctx, [[x, y], [x + w, y], [x + w - hip, my], [x + hip, my]], lit);
    poly(ctx, [[x, y + h], [x + w, y + h], [x + w - hip, my], [x + hip, my]], dim);
    if (hip) {
      poly(ctx, [[x, y], [x + hip, my], [x, y + h]], shadeColor(base, 1.04));
      poly(ctx, [[x + w, y], [x + w - hip, my], [x + w, y + h]], shadeColor(base, 0.7));
    }
  } else {
    poly(ctx, [[x, y], [x, y + h], [mx, y + h - hip], [mx, y + hip]], lit);
    poly(ctx, [[x + w, y], [x + w, y + h], [mx, y + h - hip], [mx, y + hip]], dim);
    if (hip) {
      poly(ctx, [[x, y], [mx, y + hip], [x + w, y]], shadeColor(base, 1.04));
      poly(ctx, [[x, y + h], [mx, y + h - hip], [x + w, y + h]], shadeColor(base, 0.7));
    }
  }
  // Courses along the slope: slates in rows, tiles and corrugated iron in ribs.
  const ribs = shed || lot.style === 'terracotta';
  ctx.fillStyle = 'rgba(40, 30, 60, 0.13)';
  if (flat !== ribs) for (let py = y + 4; py < y + h; py += 4) ctx.fillRect(x, py, w, 0.8);
  else for (let px = x + 4; px < x + w; px += 4) ctx.fillRect(px, y, ribs ? 1.4 : 0.8, h);
  if (!shed) {
    // Odd slates: replaced, slipped, mossy.
    for (let k = 0; k < (w * h) / 190; k++) {
      ctx.fillStyle = pick(['rgba(255, 255, 255, 0.2)', 'rgba(30, 24, 60, 0.16)', 'rgba(110, 160, 60, 0.3)'], roll(20 + k));
      ctx.fillRect(x + Math.floor((roll(60 + k) * (w - 8)) / 4) * 4, y + Math.floor((roll(110 + k) * (h - 6)) / 4) * 4 + 0.8, 4, 3.2);
    }
  }
  // Ridge, lit.
  ctx.strokeStyle = shadeColor(base, 1.35);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (flat) {
    ctx.moveTo(x + hip, my);
    ctx.lineTo(x + w - hip, my);
  } else {
    ctx.moveTo(mx, y + hip);
    ctx.lineTo(mx, y + h - hip);
  }
  ctx.stroke();
  if (shed) {
    // Roof lights down both slopes, a vent or two, and the shed's number.
    ctx.fillStyle = 'rgba(224, 247, 255, 0.8)';
    if (flat) for (let px = x + 12; px < x + w - 12; px += 22) {
      ctx.fillRect(px, y + h * 0.16, 7, h * 0.2);
      ctx.fillRect(px, y + h * 0.64, 7, h * 0.2);
    }
    else for (let py = y + 12; py < y + h - 12; py += 22) {
      ctx.fillRect(x + w * 0.16, py, w * 0.2, 7);
      ctx.fillRect(x + w * 0.64, py, w * 0.2, 7);
    }
    const vx = flat ? x + w * 0.3 : mx;
    const vy = flat ? my : y + h * 0.3;
    disc(ctx, vx + 3, vy + 4, 5, SHADOW);
    disc(ctx, vx, vy, 5, '#f1f5f9');
    disc(ctx, vx, vy, 3, '#94a3b8');
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    if (Math.min(w, h) >= 48) ctx.fillText(`${1 + Math.floor(roll(9) * 29)}`, flat ? x + w * 0.68 : mx + w * 0.1, flat ? y + h * 0.27 : y + h * 0.7);
    return;
  }
  if (lot.style === 'slate') {
    // Sandstone skews at the gables, dormers and skylights, and the chimneys on top.
    const stone = pick(SANDSTONE, roll(5));
    ctx.fillStyle = stone;
    if (!hip) {
      if (flat) {
        ctx.fillRect(x, y, 3, h);
        ctx.fillRect(x + w - 3, y, 3, h);
      } else {
        ctx.fillRect(x, y, w, 3);
        ctx.fillRect(x, y + h - 3, w, 3);
      }
    }
    const span = flat ? w : h;
    for (let s = 22; s < span - 18; s += 21) {
      const r = roll(Math.floor(s) + 30);
      if (r < 0.25) continue;
      if (r < 0.6) {
        // A skylight.
        const [sx, sy] = flat ? [x + s - 4, y + h * 0.18] : [x + w * 0.16, y + s - 4];
        box(ctx, '#f8fafc', sx - 1, sy - 1, 9, 8);
        box(ctx, '#8ed3f5', sx, sy, 7, 6);
        box(ctx, 'rgba(255, 255, 255, 0.8)', sx + 1, sy + 1, 2.5, 1.5);
      }
      // A dormer on the shady side.
      const [dx, dy] = flat ? [x + s - 5, y + h * 0.66] : [x + w * 0.66, y + s - 5];
      box(ctx, 'rgba(30, 20, 60, 0.35)', dx + 3, dy + 3, 10, 9);
      box(ctx, shadeColor(base, 1.2), dx, dy, 10, 6);
      box(ctx, stone, dx, dy + 5, 10, 4);
      box(ctx, '#3d6d96', dx + 1.5, dy + 5.6, 3, 2.8);
      box(ctx, '#3d6d96', dx + 5.5, dy + 5.6, 3, 2.8);
    }
    for (const c of chimneysOf(lot)) {
      const [cw, ch] = c.along ? [17, 8] : [8, 17];
      poly(ctx, [[c.x - cw / 2, c.y + ch / 2], [c.x + cw / 2, c.y - ch / 2], [c.x + cw / 2 + 8, c.y - ch / 2 + 10], [c.x + cw / 2 + 8, c.y + ch / 2 + 10], [c.x - cw / 2 + 8, c.y + ch / 2 + 10]], 'rgba(30, 20, 60, 0.32)');
      box(ctx, shadeColor(stone, 0.72), c.x - cw / 2, c.y - ch / 2, cw, ch);
      box(ctx, stone, c.x - cw / 2, c.y - ch / 2, cw - 1.5, ch - 1.5);
      for (let k = 0; k < 3; k++) {
        const o = (k - 1) * 5;
        disc(ctx, c.along ? c.x + o : c.x, c.along ? c.y : c.y + o, 2, '#d9622b');
        disc(ctx, c.along ? c.x + o : c.x, c.along ? c.y : c.y + o, 0.9, '#5b2410');
      }
    }
  }
}

/** What stands on one tile of a flat Barcelona roof. `d` is the depth of it left clear of the street front. */
function paintTerrat(ctx: Ctx, x: number, y: number, d: number, roll: number, sub: number): void {
  const shade = (sx: number, sy: number, w: number, h: number) => box(ctx, SHADOW, sx + 3, sy + 4, w, h);
  if (roll < 0.22) {
    // Washing day.
    for (let row = 0; row < (d > 24 ? 2 : 1); row++) {
      const ly = y + 7 + row * 11;
      box(ctx, '#7c5a3c', x + 4, ly - 1, 1.6, 3);
      box(ctx, '#7c5a3c', x + 27, ly - 1, 1.6, 3);
      box(ctx, '#fffbeb', x + 5, ly, 22, 0.7);
      for (let k = 0; k < 4; k++) {
        const w = 3.4 + hash01(k + row * 5, 5 + sub * 9) * 1.6;
        const len = 4 + hash01(k + row * 7, 6 + sub * 9) * 3;
        box(ctx, SHADOW, x + 8 + k * 5, ly + 3, w, len);
        box(ctx, pick(CLOTHES, hash01(k + row * 3, 7 + sub * 9)), x + 6 + k * 5, ly, w, len);
      }
    }
  } else if (roll < 0.38) {
    // A striped awning over somebody's lunch.
    const color = pick(['#e0564a', '#2f9e8f', '#3b82c4', '#f2a72b'], sub);
    shade(x + 5, y + 5, 21, d - 11);
    for (let k = 0; k < 7; k++) box(ctx, k % 2 ? '#fffaf0' : color, x + 5 + k * 3, y + 5, 3, d - 11);
    box(ctx, 'rgba(0, 0, 0, 0.18)', x + 5, y + d - 8, 21, 1.6);
  } else if (roll < 0.52) {
    // Solar panels.
    for (let k = 0; k < 2; k++) {
      shade(x + 4 + k * 13, y + 5, 11, d - 12);
      box(ctx, '#e2e8f0', x + 4 + k * 13, y + 5, 11, d - 12);
      box(ctx, '#28508f', x + 4.8 + k * 13, y + 5.8, 9.4, d - 13.6);
      box(ctx, 'rgba(190, 220, 255, 0.5)', x + 9 + k * 13, y + 5.8, 0.8, d - 13.6);
      for (let j = 1; j < 3; j++) box(ctx, 'rgba(190, 220, 255, 0.5)', x + 4.8 + k * 13, y + 5 + ((d - 12) * j) / 3, 9.4, 0.8);
      poly(ctx, [[x + 6 + k * 13, y + 6], [x + 9 + k * 13, y + 6], [x + 6 + k * 13, y + 11]], 'rgba(255, 255, 255, 0.35)');
    }
  } else if (roll < 0.68) {
    // Pots along the parapet and a table under a parasol.
    for (let k = 0; k < 4; k++) {
      disc(ctx, x + 6 + k * 6, y + 6, 2.3, '#a8512e');
      disc(ctx, x + 6 + k * 6, y + 5.6, 1.9, k % 2 ? '#4fae45' : '#ec5f9a');
    }
    disc(ctx, x + 19, y + d - 5, 6, SHADOW);
    const color = pick(['#f97316', '#14b8a6', '#ec4899', '#facc15'], sub);
    for (let k = 0; k < 8; k++) {
      ctx.fillStyle = k % 2 ? '#fffbeb' : color;
      ctx.beginPath();
      ctx.moveTo(x + 16, y + d - 9);
      ctx.arc(x + 16, y + d - 9, 6.5, (k * Math.PI) / 4, ((k + 1) * Math.PI) / 4);
      ctx.fill();
    }
  } else if (roll < 0.8) {
    // The stair head, and the water tank beside it.
    shade(x + 4, y + 5, 12, 11);
    box(ctx, '#fff6e2', x + 4, y + 5, 12, 11);
    box(ctx, '#d9775a', x + 4, y + 5, 12, 7);
    box(ctx, '#5a86a8', x + 8, y + 12.5, 4, 3);
    disc(ctx, x + 25, y + d - 6, 4.8, SHADOW);
    disc(ctx, x + 22, y + d - 10, 4.8, '#dbe7ee');
    disc(ctx, x + 21, y + d - 11, 3, '#ffffff');
  } else if (roll < 0.86) {
    // Somebody has a plunge pool and is not telling the neighbours.
    box(ctx, '#fffaf0', x + 5, y + 5, 21, d - 11);
    box(ctx, '#2fc0dc', x + 7, y + 7, 17, d - 15);
    box(ctx, '#8be6f2', x + 8, y + 8, 7, 1.4);
    box(ctx, '#8be6f2', x + 14, y + 11, 7, 1.2);
  } else {
    // An old aerial and its shadow.
    ctx.strokeStyle = 'rgba(44, 32, 74, 0.35)';
    ctx.lineWidth = 1;
    for (const [o, c] of [[4, 'rgba(44, 32, 74, 0.35)'], [0, '#6b5a50']] as const) {
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.moveTo(x + 9 + o, y + 18 + o);
      ctx.lineTo(x + 20 + o, y + 7 + o);
      for (let k = 0; k < 3; k++) {
        ctx.moveTo(x + 11 + k * 3.4 + o, y + 9 - k + o);
        ctx.lineTo(x + 17 + k * 3.4 + o, y + 15 - k + o);
      }
      ctx.stroke();
    }
  }
}

function paintFlatTile(ctx: Ctx, lot: Roofed, tx: number, ty: number): void {
  const x = tx * TILE;
  const y = ty * TILE;
  if (lot.style === 'container') {
    // A stack of boxes: two forty-footers a tile, ribbed, each its own colour.
    for (let k = 0; k < 2; k++) {
      const color = pick(CONTAINERS, hashAt(tx, ty, 13 + k));
      const cy = y + 1 + k * 15.5;
      box(ctx, color, x + 1, cy, 30, 14.5);
      for (let j = 0; j < 9; j++) box(ctx, j % 2 ? 'rgba(255, 255, 255, 0.2)' : 'rgba(30, 10, 40, 0.16)', x + 2.5 + j * 3.1, cy + 1, 1.5, 12.5);
      box(ctx, 'rgba(255, 255, 255, 0.55)', x + 1, cy, 30, 1.2);
      box(ctx, 'rgba(255, 255, 255, 0.35)', x + 1, cy, 1.2, 14.5);
      box(ctx, 'rgba(30, 10, 40, 0.4)', x + 1, cy + 13.2, 30, 1.3);
      for (const px of [1, 28.6]) for (const py of [0, 12]) box(ctx, 'rgba(30, 10, 40, 0.55)', x + px, cy + py, 2.4, 2.4);
      if (hashAt(tx, ty, 15 + k) < 0.4) box(ctx, '#ffffff', x + 11, cy + 5, 10, 4);
    }
    return;
  }
  const roof = pick(TERRATS, (lot.tint * 7.3) % 1);
  box(ctx, roof, x, y, TILE, TILE);
  // Rasilla: thin tiles laid across the whole roof.
  ctx.fillStyle = 'rgba(120, 50, 20, 0.13)';
  for (let k = 0; k < 6; k++) ctx.fillRect(x, y + 5 + k * 5, TILE, 0.7);
  for (let k = 0; k < 4; k++) ctx.fillRect(x + 7 + k * 8, y, 0.7, TILE);
  const d = lotOf(tx, ty + 1) === -1 ? TILE - WALL : TILE;
  paintTerrat(ctx, x, y, d, hashAt(tx, ty, 33), hashAt(tx, ty, 34));
}

/** What each tile of street front is: which windows it has, and whether it is a shop. Shared with the night bake. */
function frontOf(tx: number, ty: number): { shop: boolean; door: boolean; windows: number[] } {
  const below = tileAt(tx, ty + 1);
  const style = CITY.lots[lotOf(tx, ty)]?.style;
  const shop = (below === T.Pave || below === T.Lane) && (style === 'slate' || style === 'terracotta') && hashAt(tx, ty, 24) < 0.55;
  // Half of them give the middle window up to a front door.
  const door = hashAt(tx, ty, 28) < 0.5;
  return { shop, door, windows: style === 'shed' || style === 'container' ? [] : door ? [3, 23] : [3, 13, 23] };
}

function paintFront(ctx: Ctx, tx: number, ty: number, lot: Lot): void {
  const x = tx * TILE;
  const y = (ty + 1) * TILE - WALL;
  const h = (salt: number) => hashAt(tx, ty, salt);
  if (lot.style === 'container') {
    box(ctx, 'rgba(30, 10, 40, 0.45)', x + 1, y + WALL - 3, 30, 3);
    return;
  }
  const wall =
    lot.style === 'slate' ? pick(SANDSTONE, (lot.tint * 5.1) % 1) : lot.style === 'shed' ? shadeColor(pick(SHEDS, lot.tint), 0.72) : pick(STUCCO, (lot.tint * 3.7) % 1);
  box(ctx, shadeColor(wall, 0.93), x, y, TILE, WALL);
  box(ctx, shadeColor(wall, 1.15), x, y, TILE, 1.6);
  box(ctx, 'rgba(60, 30, 40, 0.3)', x, y + 1.6, TILE, 0.8);
  const { shop, door, windows } = frontOf(tx, ty);
  if (lot.style === 'shed') {
    // Roller doors.
    if (h(25) < 0.6) {
      box(ctx, '#f8fafc', x + 6, y + 3, 20, WALL - 3);
      for (let k = 0; k < 3; k++) box(ctx, 'rgba(60, 60, 80, 0.3)', x + 6, y + 4.6 + k * 2.2, 20, 0.8);
      box(ctx, '#f7c21c', x + 4.5, y + 3, 1.5, WALL - 3);
      box(ctx, '#f7c21c', x + 26, y + 3, 1.5, WALL - 3);
    } else for (let k = 0; k < 4; k++) box(ctx, 'rgba(255, 255, 255, 0.16)', x + 3 + k * 8, y + 3, 2, WALL - 3);
    return;
  }
  if (shop) {
    const color = pick(SHOPS, h(26));
    box(ctx, color, x + 1.5, y + 3, 29, WALL - 3);
    box(ctx, '#c9f0fb', x + 4, y + 5.5, 9, 5);
    box(ctx, '#c9f0fb', x + 19, y + 5.5, 9, 5);
    box(ctx, '#3b2a24', x + 14, y + 5, 4, WALL - 5);
    if (lot.style === 'terracotta' || h(27) < 0.4) {
      // The awning reaches over the pavement, no further than `HUG`.
      box(ctx, 'rgba(44, 32, 74, 0.28)', x + 4, y + WALL + 3, 27, 4);
      for (let k = 0; k < 9; k++) {
        const stripe = k % 2 ? '#fffaf0' : lot.style === 'terracotta' ? color : shadeColor(color, 1.2);
        box(ctx, stripe, x + 2.5 + k * 3, y + 5, 3, WALL - 5 + HUG - 2);
        disc(ctx, x + 4 + k * 3, y + WALL + HUG - 2, 1.5, stripe);
      }
      box(ctx, 'rgba(255, 255, 255, 0.4)', x + 2.5, y + 5, 27, 1);
    } else {
      // A fascia with the name in gold, too small to read.
      box(ctx, shadeColor(color, 0.8), x + 1.5, y + 2.6, 29, 2.8);
      ctx.fillStyle = '#fde68a';
      for (let k = 0; k < 6; k++) ctx.fillRect(x + 8 + k * 2.8, y + 3.4, 1.8, 1.2);
    }
    return;
  }
  if (door) {
    box(ctx, pick(SHOPS, h(29)), x + 13, y + 4, 6, WALL - 4);
    box(ctx, '#fde68a', x + 17, y + 7.5, 1, 1);
  }
  for (const wx of windows) {
    box(ctx, '#fffaf0', x + wx - 0.8, y + 3, 7.6, 7);
    box(ctx, '#3d6d96', x + wx, y + 3.8, 6, 5.4);
    box(ctx, '#a9dcf5', x + wx, y + 3.8, 3, 2);
    box(ctx, '#fffaf0', x + wx + 2.6, y + 3.8, 0.8, 5.4);
    if (lot.style === 'terracotta') {
      // Green shutters and an iron balcony with something in flower.
      box(ctx, '#2f8f6b', x + wx - 2, y + 3.4, 1.6, 6);
      box(ctx, '#2f8f6b', x + wx + 6.4, y + 3.4, 1.6, 6);
      box(ctx, '#4a3b3b', x + wx - 1.5, y + 8.6, 9, 1);
      if (h(35 + wx) < 0.5) for (let k = 0; k < 4; k++) disc(ctx, x + wx + k * 2.2, y + 8.6, 1.1, k % 2 ? '#ec4899' : '#4fae45');
    }
  }
}

/** Things that stand on a pavement, all of them tight against the wall where nothing can drive or walk through them. */
function paintFurniture(ctx: Ctx, tx: number, ty: number): void {
  const t = tileAt(tx, ty);
  if (t !== T.Pave && t !== T.Lane) return;
  const x = tx * TILE;
  const y = ty * TILE;
  const h = (salt: number) => hashAt(tx, ty, salt);
  const roll = h(44);
  if (roll > 0.62) return;
  const planter = (px: number, py: number, w: number, d: number) => {
    box(ctx, SHADOW, px + 2, py + 2, w, d);
    box(ctx, '#b8653a', px, py, w, d);
    const n = Math.max(w, d) / 4;
    for (let k = 0; k < n; k++) {
      const [ox, oy] = w > d ? [2 + k * 4, d / 2] : [w / 2, 2 + k * 4];
      disc(ctx, px + ox, py + oy, 2.2, '#4fae45');
      disc(ctx, px + ox + 0.6, py + oy - 0.6, 1, pick(['#f472b6', '#fde047', '#ffffff', '#ef4444'], h(46 + k)));
    }
  };
  const north = lotOf(tx, ty - 1);
  const south = lotOf(tx, ty + 1);
  const west = lotOf(tx - 1, ty);
  const east = lotOf(tx + 1, ty);
  if (north >= 0 && !frontOf(tx, ty - 1).shop) {
    if (roll < 0.2) planter(x + 5, y, 16, 4);
    else if (roll < 0.4) {
      // A bench.
      box(ctx, SHADOW, x + 8, y + 2, 16, 4);
      box(ctx, '#a86a32', x + 6, y, 16, 4);
      box(ctx, '#cf9150', x + 6, y + 0.8, 16, 1);
      box(ctx, '#cf9150', x + 6, y + 2.6, 16, 1);
    }
  } else if (south >= 0) {
    if (roll < 0.22) planter(x + 8, y + TILE - 4, 14, 4);
    else if (roll < 0.36) bicycle(ctx, x + 8, y + TILE - 2.5, 0, h(47));
  } else if (west >= 0) {
    if (roll < 0.24) planter(x, y + 7, 4, 14);
    else if (roll < 0.42) bicycle(ctx, x + 2.5, y + 7, Math.PI / 2, h(47));
  } else if (east >= 0) {
    if (roll < 0.24) planter(x + TILE - 4, y + 9, 4, 14);
    else if (roll < 0.36) {
      // Wheelie bins.
      box(ctx, SHADOW, x + TILE - 4, y + 11, 4, 13);
      ['#3f7d3a', '#2c62a8', '#e0a526'].forEach((c, k) => {
        box(ctx, c, x + TILE - 5, y + 8 + k * 5, 5, 4.4);
        box(ctx, 'rgba(255, 255, 255, 0.35)', x + TILE - 5, y + 8 + k * 5, 5, 1);
      });
    }
  }
}

function bicycle(ctx: Ctx, x: number, y: number, a: number, roll: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.strokeStyle = '#2b2733';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(5, 0);
  ctx.moveTo(9, 0);
  ctx.lineTo(14, 0);
  ctx.moveTo(11, -2);
  ctx.lineTo(11, 2);
  ctx.stroke();
  ctx.strokeStyle = pick(['#ef4444', '#2563eb', '#16a34a', '#f59e0b'], roll);
  ctx.beginPath();
  ctx.moveTo(3, 0);
  ctx.lineTo(11, 0);
  ctx.stroke();
  ctx.restore();
}

/** Party walls, parapets, the street front, and the cut corners of an Eixample block. */
function paintEdges(ctx: Ctx, tx: number, ty: number, stamp: (ctx: Ctx, s: Surface, tx: number, ty: number) => void): void {
  const id = lotOf(tx, ty);
  if (id < 0) return;
  const lot = CITY.lots[id];
  if (LANDMARKS.has(lot.style)) return;
  const x = tx * TILE;
  const y = ty * TILE;
  const n = lotOf(tx, ty - 1);
  const s = lotOf(tx, ty + 1);
  const w = lotOf(tx - 1, ty);
  const e = lotOf(tx + 1, ty);
  if (lot.style !== 'container') {
    ctx.fillStyle = lot.style === 'terracotta' ? '#fff3dc' : 'rgba(60, 40, 60, 0.45)';
    const thick = lot.style === 'terracotta' ? 2 : 1;
    if (n >= 0 && n !== id) ctx.fillRect(x, y, TILE, thick);
    if (w >= 0 && w !== id) ctx.fillRect(x, y, thick, TILE);
    ctx.fillStyle = lot.style === 'terracotta' ? '#fffaf0' : 'rgba(255, 252, 235, 0.75)';
    if (n === -1) ctx.fillRect(x, y, TILE, 2.5);
    if (w === -1) ctx.fillRect(x, y, 2.5, TILE);
    if (e === -1) {
      ctx.fillStyle = lot.style === 'terracotta' ? '#e9cfa8' : 'rgba(255, 240, 210, 0.35)';
      ctx.fillRect(x + TILE - 3.5, y, 2, TILE);
      ctx.fillStyle = 'rgba(50, 26, 50, 0.5)';
      ctx.fillRect(x + TILE - 1.5, y, 1.5, TILE);
    }
  }
  if (s === -1) paintFront(ctx, tx, ty, lot);
  if (lot.style !== 'terracotta') return;
  const wall = pick(STUCCO, (lot.tint * 3.7) % 1);
  for (const [ox, oy, a, b] of [[-1, -1, w, n], [1, -1, e, n], [-1, 1, w, s], [1, 1, e, s]]) {
    if (a !== -1 || b !== -1 || tileAt(tx + ox, ty) === T.Yard) continue;
    const cx = ox < 0 ? x : x + TILE;
    const cy = oy < 0 ? y : y + TILE;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - ox * CUT, cy);
    ctx.lineTo(cx, cy - oy * CUT);
    ctx.closePath();
    ctx.clip();
    stamp(ctx, 'panot', tx, ty);
    if (ox > 0 && oy > 0) box(ctx, SHADOW, x, y, TILE, TILE);
    ctx.restore();
    if (oy > 0) {
      poly(ctx, [[cx, cy - CUT], [cx - ox * CUT, cy], [cx - ox * CUT, cy - WALL], [cx, cy - CUT - WALL]], shadeColor(wall, ox > 0 ? 0.78 : 1));
      box(ctx, '#3d6d96', cx - ox * 4.5 - 1.5, cy - 9.5 - (ox > 0 ? 1 : 1), 3, 4.5);
    } else {
      ctx.strokeStyle = '#fffaf0';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - ox * CUT, cy);
      ctx.lineTo(cx, cy - oy * CUT);
      ctx.stroke();
    }
  }
}

// --- Trees and landmarks ------------------------------------------------------------

type TreeKind = 'leaf' | 'blossom' | 'orange' | 'palm';

const treeKind = (tx: number, ty: number): TreeKind =>
  districtAt(tx * TILE) === 'old' ? (hashAt(tx, ty, 12) < 0.24 ? 'blossom' : 'leaf') : 'orange';

function paintTree(ctx: Ctx, tx: number, ty: number, kind: TreeKind): void {
  const x = tx * TILE + TILE / 2;
  const y = ty * TILE + TILE / 2;
  const h = (salt: number) => hashAt(tx, ty, salt);
  if (kind === 'palm') {
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const [ox, oy, a, b] of [[6, 8, SHADOW, SHADOW], [0, 0, '#3f9a4a', '#74c95a']] as const) {
      for (let k = 0; k < 9; k++) {
        const t = (k / 9) * Math.PI * 2 + h(3);
        ctx.strokeStyle = k % 2 ? a : b;
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.quadraticCurveTo(x + ox + Math.cos(t) * 9, y + oy + Math.sin(t) * 9 - 2, x + ox + Math.cos(t + 0.3) * 14, y + oy + Math.sin(t + 0.3) * 14);
        ctx.stroke();
      }
    }
    ctx.lineCap = 'butt';
    disc(ctx, x, y, 2.6, '#c98a3c');
    return;
  }
  const base = kind === 'blossom' ? '#f08fb8' : kind === 'orange' ? '#4aa148' : pick(['#4f9f3f', '#5dae3c', '#3f9150', '#7ab23c'], h(1));
  // A ragged crown in three tones, the light on its north-west shoulder.
  const lobes = 7;
  const ring = (r: number, spread: number, ox: number, oy: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let k = 0; k < lobes; k++) {
      const a = (k / lobes) * Math.PI * 2 + h(2) * 6;
      const px = x + ox + Math.cos(a) * spread;
      const py = y + oy + Math.sin(a) * spread;
      ctx.moveTo(px + r, py);
      ctx.arc(px, py, r * (0.85 + hash01(k + tx * 7 + ty, 5) * 0.3), 0, Math.PI * 2);
    }
    ctx.moveTo(x + ox + spread, y + oy);
    ctx.arc(x + ox, y + oy, spread, 0, Math.PI * 2);
    ctx.fill();
  };
  ring(6, 10, 0, 0, shadeColor(base, 0.68));
  ring(5.2, 8.5, -1.2, -1.4, base);
  ring(3.6, 5, -3, -3.6, shadeColor(base, 1.24));
  for (let k = 0; k < 10; k++) {
    const a = h(20 + k) * Math.PI * 2;
    const r = h(31 + k) * 12;
    disc(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, 1.3, k % 3 ? shadeColor(base, 1.4) : shadeColor(base, 0.75));
  }
  if (kind === 'orange') for (let k = 0; k < 6; k++) {
    const a = k * 1.1 + h(6);
    disc(ctx, x + Math.cos(a) * (4 + h(50 + k) * 7), y + Math.sin(a) * (4 + h(50 + k) * 7), 1.7, '#ff9a1f');
  }
}

/** A flat roof with a parapet and a street front, for the landmarks that are ordinary buildings with something on top. */
/** Where a flat-roofed hall's windows start along its front, for the day and the night to agree on. */
function hallWindows(x: number, w: number): number[] {
  const out: number[] = [];
  for (let px = x + 6; px < x + w - 8; px += 11) out.push(px);
  return out;
}

/** The same for the basilica's coloured panes. */
const paneAt = (x: number, k: number): number => x + 37 + k * 8;
const PANES = 7;

function paintHall(ctx: Ctx, x: number, y: number, w: number, h: number, roof: string, wall: string): void {
  box(ctx, wall, x, y, w, h);
  box(ctx, roof, x + 3, y + 3, w - 6, h - WALL - 5);
  box(ctx, 'rgba(255, 255, 255, 0.55)', x, y, w, 1.5);
  box(ctx, 'rgba(255, 255, 255, 0.55)', x, y, 1.5, h - WALL);
  box(ctx, 'rgba(50, 26, 50, 0.3)', x + 3, y + 3, w - 6, 2.5);
  box(ctx, 'rgba(50, 26, 50, 0.3)', x + 3, y + 3, 2.5, h - WALL - 5);
  box(ctx, 'rgba(50, 26, 50, 0.45)', x + w - 1.5, y, 1.5, h);
  box(ctx, shadeColor(wall, 0.86), x, y + h - WALL, w - 1.5, WALL);
  box(ctx, shadeColor(wall, 1.12), x, y + h - WALL, w - 1.5, 1.5);
  for (const px of hallWindows(x, w)) {
    box(ctx, '#fffaf0', px - 0.8, y + h - 8, 7.6, 6);
    box(ctx, '#3d6d96', px, y + h - 7.2, 6, 4.4);
    box(ctx, '#a9dcf5', px, y + h - 7.2, 3, 1.8);
  }
}

/** Where the data centres' cooling fans turn, for `life.ts` to spin them. */
export const FANS: { x: number; y: number }[] = [];
for (const lot of CITY.lots) {
  if (lot.style !== 'datacentre') continue;
  for (let ty = lot.y0; ty <= lot.y1; ty++) for (let tx = lot.x0; tx <= lot.x1; tx++) if ((tx - lot.x0) % 2 === 0 && ty < lot.y1) FANS.push({ x: tx * TILE + 18, y: ty * TILE + 18 });
}

function paintLandmark(ctx: Ctx, lot: Lot): void {
  const x = lot.x0 * TILE;
  const y = lot.y0 * TILE;
  const w = (lot.x1 - lot.x0 + 1) * TILE;
  const h = (lot.y1 - lot.y0 + 1) * TILE;
  const cx = x + w / 2;
  const cy = y + h / 2;
  switch (lot.style) {
    case 'castle': {
      // The crag: tumbled facets of warm rock with grass on the ledges.
      box(ctx, '#a3907a', x, y, w, h);
      for (let k = 0; k < 150; k++) {
        const px = x + hash01(k, 61) * (w - 14);
        const py = y + hash01(k, 62) * (h - 12);
        const r = 5 + hash01(k, 63) * 9;
        const tone = pick(['#b9a68c', '#8f7c69', '#c8b698', '#7d6c5d', '#7da24c'], hash01(k, 64));
        poly(ctx, [[px, py + r * 0.4], [px + r * 0.5, py], [px + r, py + r * 0.3], [px + r * 0.8, py + r * 0.8], [px + r * 0.2, py + r * 0.9]], tone);
      }
      box(ctx, 'rgba(255, 246, 220, 0.5)', x, y, w, 2.5);
      box(ctx, 'rgba(255, 246, 220, 0.5)', x, y, 2.5, h);
      box(ctx, 'rgba(50, 30, 50, 0.4)', x, y + h - 5, w, 5);
      box(ctx, 'rgba(50, 30, 50, 0.4)', x + w - 4, y, 4, h);
      // The bailey inside its curtain wall.
      box(ctx, 'rgba(50, 30, 60, 0.4)', x + 22, y + 24, w - 32, h - 34);
      box(ctx, '#e9d8ae', x + 16, y + 16, w - 32, h - 34);
      box(ctx, '#8ec455', x + 24, y + 24, w - 48, h - 50);
      ctx.strokeStyle = '#efdfb8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, y + h - 24);
      ctx.lineTo(cx, cy);
      ctx.moveTo(x + 24, cy + 26);
      ctx.lineTo(x + w - 24, cy + 26);
      ctx.stroke();
      ctx.fillStyle = '#b89e72';
      for (let px = x + 28; px < x + w - 28; px += 8) {
        ctx.fillRect(px, y + 16, 4, 3);
        ctx.fillRect(px, y + h - 21, 4, 3);
      }
      for (let py = y + 28; py < y + h - 30; py += 8) {
        ctx.fillRect(x + 16, py, 3, 4);
        ctx.fillRect(x + w - 19, py, 3, 4);
      }
      for (const [px, py] of [[x + 20, y + 20], [x + w - 20, y + 20], [x + 20, y + h - 22], [x + w - 20, y + h - 22]]) {
        disc(ctx, px + 6, py + 8, 12, 'rgba(50, 30, 60, 0.35)');
        disc(ctx, px, py, 12, '#c4aa7c');
        disc(ctx, px - 0.8, py - 0.8, 10.5, '#f0deb0');
        disc(ctx, px, py, 8, '#6f87a8');
        poly(ctx, [[px, py], [px - 8, py], [px - 5.7, py - 5.7], [px, py - 8]], '#9db3d0');
        disc(ctx, px, py, 1.5, '#fde68a');
      }
      // Cannon along the wall, a chapel in the corner, and somebody's rowans.
      for (let k = 0; k < 5; k++) {
        const px = x + 46 + k * 26;
        box(ctx, 'rgba(50, 30, 60, 0.35)', px + 2, y + h - 33, 6, 10);
        box(ctx, '#8a5526', px - 1.5, y + h - 33, 7, 6);
        box(ctx, '#2b2733', px, y + h - 37, 4, 12);
      }
      box(ctx, 'rgba(50, 30, 60, 0.38)', x + 40, y + 42, 22, 24);
      box(ctx, '#e6cf98', x + 32, y + 34, 22, 26);
      box(ctx, '#d9764f', x + 34, y + 36, 9, 18);
      box(ctx, '#b0583a', x + 43, y + 36, 9, 18);
      box(ctx, '#3d6d96', x + 40, y + 55, 6, 4);
      for (const [px, py] of [[x + w - 38, y + 40], [x + w - 46, y + 54], [x + 36, y + h - 48]]) {
        disc(ctx, px + 5, py + 7, 8, 'rgba(50, 30, 60, 0.3)');
        disc(ctx, px, py, 8.5, '#3f8f3a');
        disc(ctx, px - 1.5, py - 1.5, 6, '#5db04a');
        for (let k = 0; k < 5; k++) disc(ctx, px + Math.cos(k * 1.3) * 5, py + Math.sin(k * 1.3) * 5, 1.2, '#ff5a3a');
      }
      // Great hall and keep.
      box(ctx, 'rgba(50, 30, 60, 0.38)', cx - 26, cy - 22, 74, 52);
      box(ctx, '#e6cf98', cx - 36, cy - 32, 72, 48);
      box(ctx, '#7f97b8', cx - 32, cy - 28, 64, 19);
      box(ctx, '#64799a', cx - 32, cy - 9, 64, 15);
      box(ctx, '#b9cbe2', cx - 32, cy - 10, 64, 1.6);
      for (let k = 0; k < 6; k++) box(ctx, '#3d6d96', cx - 30 + k * 11, cy + 8.5, 4, 5);
      box(ctx, 'rgba(50, 30, 60, 0.38)', cx - 7, cy - 18, 28, 32);
      box(ctx, '#cdb482', cx - 14, cy - 27, 28, 32);
      box(ctx, '#f6e6bd', cx - 11, cy - 24, 22, 26);
      ctx.fillStyle = '#a98f63';
      for (let k = 0; k < 4; k++) {
        ctx.fillRect(cx - 13 + k * 7.4, cy - 27, 4, 3);
        ctx.fillRect(cx - 13 + k * 7.4, cy + 2, 4, 3);
      }
      break;
    }
    case 'basilica': {
      // A cross of honeyed stone, kept to its own cross of tiles, with its towers in broken-tile colour.
      const stone = '#f0d49a';
      box(ctx, shadeColor(stone, 0.8), x + 32, y, 64, h);
      box(ctx, shadeColor(stone, 0.8), x, y + 32, w, 64);
      box(ctx, stone, x + 34, y + 2, 58, h - 12);
      box(ctx, stone, x + 2, y + 34, w - 6, 50);
      box(ctx, '#d98a5b', x + 40, y + 8, 48, h - 24);
      box(ctx, '#d98a5b', x + 8, y + 42, w - 16, 34);
      box(ctx, 'rgba(255, 240, 210, 0.4)', x + 40, y + 8, 23, h - 24);
      box(ctx, 'rgba(255, 240, 210, 0.4)', x + 8, y + 42, w - 16, 16);
      ctx.fillStyle = 'rgba(120, 50, 20, 0.2)';
      for (let k = 0; k < 13; k++) ctx.fillRect(x + 40, y + 10 + k * 8, 48, 1);
      for (let k = 0; k < PANES; k++) {
        box(ctx, pick(['#38bdf8', '#f43f5e', '#facc15', '#22c55e'], hash01(k, 3)), paneAt(x, k), y + h - 8, 5, 6);
      }
      const tips = ['#ef4444', '#facc15', '#22c55e', '#3b82f6'];
      const tower = (px: number, py: number, r: number, tip: string) => {
        disc(ctx, px + 6, py + 8, r, 'rgba(50, 30, 60, 0.36)');
        disc(ctx, px, py, r, '#b98f52');
        disc(ctx, px - 0.7, py - 0.7, r - 1.6, '#f9e3b0');
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          disc(ctx, px + Math.cos(a) * r * 0.68, py + Math.sin(a) * r * 0.68, r * 0.13, '#8a6436');
        }
        disc(ctx, px, py, r * 0.46, tip);
        disc(ctx, px - r * 0.12, py - r * 0.12, r * 0.22, '#fffbeb');
      };
      [[-19, -44], [19, -44], [-19, 40], [19, 40]].forEach(([ox, oy], i) => tower(cx + ox, cy + oy, 12, tips[i]));
      tower(cx - 46, cy, 11, '#f472b6');
      tower(cx + 46, cy, 11, '#2dd4bf');
      tower(cx, cy - 2, 20, '#fbbf24');
      break;
    }
    case 'lighthouse': {
      // The rock it stands on fills the tile, so what cannot be walked on does not look like water.
      box(ctx, '#8a7a66', x, y, w, h);
      for (let k = 0; k < 12; k++) disc(ctx, x + 5 + (k % 4) * 7.5, y + 5 + Math.floor(k / 4) * 11, 5, k % 3 ? '#a59480' : '#c4b49a');
      disc(ctx, cx, cy, 15.5, '#b9a68c');
      for (let k = 0; k < 9; k++) disc(ctx, cx + Math.cos(k * 0.7) * 13, cy + Math.sin(k * 0.7) * 13, 3, k % 2 ? '#d8c8ac' : '#94836d');
      disc(ctx, cx, cy, 12, '#ffffff');
      disc(ctx, cx, cy, 9.5, '#ef4444');
      disc(ctx, cx, cy, 7, '#ffffff');
      disc(ctx, cx, cy, 4.4, '#1e3a5f');
      disc(ctx, cx, cy, 3, '#fde047');
      break;
    }
    case 'market': {
      // The market's roof: a wavy quilt of coloured tile, the brightest thing in town.
      const bands = ['#ffb02e', '#8fd23f', '#ff5c7a', '#ffe14d', '#b878f0', '#36c98d', '#ff8d3a'];
      box(ctx, '#fff3dc', x, y, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 3, y + 3, w - 6, h - WALL - 5);
      ctx.clip();
      const wave = (px: number, i: number) => y + i * 12 - 4 + Math.sin(px / 26 + i * 0.6) * 7;
      for (let i = 0; i < 14; i++) {
        const path = () => {
          ctx.beginPath();
          for (let px = x - 10; px <= x + w + 10; px += 8) ctx.lineTo(px, wave(px, i));
        };
        path();
        ctx.strokeStyle = bands[i % bands.length];
        ctx.lineWidth = 12.6;
        ctx.stroke();
        // Hexagonal tiles, suggested by a row of lighter and darker dots.
        for (let px = x; px < x + w; px += 9) {
          const tone = hash01(px + i * 37, 4);
          disc(ctx, px, wave(px, i) + (tone - 0.5) * 6, 2.4, tone < 0.5 ? 'rgba(255, 255, 255, 0.35)' : 'rgba(110, 30, 60, 0.16)');
        }
      }
      // The vaults under the quilt, as slow bands of light and shade.
      for (let k = 0; k < 8; k++) {
        box(ctx, 'rgba(255, 255, 255, 0.16)', x + k * 32 + 3, y, 11, h);
        box(ctx, 'rgba(70, 20, 60, 0.14)', x + k * 32 + 22, y, 9, h);
      }
      ctx.restore();
      box(ctx, 'rgba(50, 26, 50, 0.45)', x + w - 1.5, y, 1.5, h);
      // Market stalls along the front.
      box(ctx, '#d9a66a', x, y + h - WALL, w - 1.5, WALL);
      for (let k = 0; k < w / 16; k++) {
        const color = pick(SHOPS, hash01(k, 71));
        box(ctx, 'rgba(44, 32, 74, 0.28)', x + k * 16 + 3, y + h + 2, 13, 4);
        for (let j = 0; j < 5; j++) box(ctx, j % 2 ? '#fffaf0' : color, x + k * 16 + 1.5 + j * 2.6, y + h - 8, 2.6, 8 + HUG - 2);
        for (let j = 0; j < 4; j++) disc(ctx, x + k * 16 + 3.4 + j * 3.2, y + h - 9.4, 1.3, pick(['#ef4444', '#facc15', '#84cc16', '#fb923c'], hash01(k * 5 + j, 72)));
      }
      break;
    }
    case 'datacentre': {
      paintHall(ctx, x, y, w, h, '#dce8f2', '#f4f8fb');
      ctx.fillStyle = 'rgba(70, 110, 160, 0.16)';
      for (let px = x + 12; px < x + w - 8; px += 12) ctx.fillRect(px, y + 5, 1, h - WALL - 10);
      for (const fan of FANS) {
        if (fan.x < x || fan.x > x + w || fan.y < y || fan.y > y + h) continue;
        box(ctx, SHADOW, fan.x - 7, fan.y - 5, Math.min(24, x + w - fan.x + 7), 24);
        box(ctx, '#aebfd0', fan.x - 12, fan.y - 12, 24, 24);
        box(ctx, '#f1f6fa', fan.x - 12, fan.y - 12, 24, 1.8);
        disc(ctx, fan.x, fan.y, 9.5, '#3e5268');
        // The pipes run on to the next unit, and the last one before the parapet has none.
        if (fan.x + 26 > x + w) continue;
        box(ctx, '#2f9ed8', fan.x + 12, fan.y - 4, 14, 2.4);
        box(ctx, '#e25a4a', fan.x + 12, fan.y + 2, 14, 2.4);
      }
      ctx.fillStyle = '#22c55e';
      for (let px = x + 10; px < x + w - 10; px += 11) ctx.fillRect(px + 3, y + h - 4, 1.4, 1.4);
      break;
    }
    case 'nick': {
      paintHall(ctx, x, y, w, h, '#5b86cf', '#e8eef8');
      // The chequered band every police car in the country wears.
      for (let i = 0; i < Math.floor((w - 8) / 8); i++) {
        box(ctx, i % 2 ? '#ffffff' : '#1e3a8a', x + 4 + i * 8, y + 7, 8, 5);
        box(ctx, i % 2 ? '#1e3a8a' : '#ffffff', x + 4 + i * 8, y + 12, 8, 5);
      }
      disc(ctx, cx, cy + 6, 21, '#2d5296');
      ctx.strokeStyle = '#ffe14d';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy + 6, 18, 0, Math.PI * 2);
      ctx.stroke();
      box(ctx, '#ffe14d', cx - 9, cy - 4, 4, 20);
      box(ctx, '#ffe14d', cx + 5, cy - 4, 4, 20);
      box(ctx, '#ffe14d', cx - 9, cy + 4, 18, 4);
      break;
    }
    case 'clinic': {
      paintHall(ctx, x, y, w, h, '#eaf7f0', '#ffffff');
      disc(ctx, cx, cy - 4, 9, '#16a34a');
      box(ctx, '#ffffff', cx - 2, cy - 10, 4, 12);
      box(ctx, '#ffffff', cx - 6, cy - 6, 12, 4);
      for (const ox of [-34, 26]) {
        box(ctx, SHADOW, cx + ox + 3, cy - 6, 11, 9);
        box(ctx, '#cbd5e1', cx + ox, cy - 9, 11, 9);
        disc(ctx, cx + ox + 5.5, cy - 4.5, 3, '#64748b');
      }
      break;
    }
    case 'pub': {
      paintHall(ctx, x, y, w, h, '#2f8a5a', '#f0d9a6');
      // Beer garden boards on the roof, and a pint nobody could miss from the air.
      box(ctx, '#b9773c', x + 8, y + 8, w - 16, h - WALL - 15);
      ctx.fillStyle = 'rgba(80, 40, 10, 0.3)';
      for (let py = y + 13; py < y + h - WALL - 8; py += 5) ctx.fillRect(x + 8, py, w - 16, 1);
      box(ctx, SHADOW, cx - 5, cy - 12, 16, 20);
      box(ctx, '#fffaf0', cx - 9, cy - 16, 16, 20);
      box(ctx, '#f59e0b', cx - 7.5, cy - 10, 13, 12.5);
      box(ctx, '#ffffff', cx - 8, cy - 15, 14, 5.5);
      box(ctx, '#fcd34d', cx - 5.5, cy - 8, 2.5, 9);
      for (const ox of [-28, 26]) {
        disc(ctx, cx + ox + 3, cy - 2, 7, SHADOW);
        for (let k = 0; k < 8; k++) {
          ctx.fillStyle = k % 2 ? '#fffbeb' : '#c8362f';
          ctx.beginPath();
          ctx.moveTo(cx + ox, cy - 6);
          ctx.arc(cx + ox, cy - 6, 7.5, (k * Math.PI) / 4, ((k + 1) * Math.PI) / 4);
          ctx.fill();
        }
      }
      box(ctx, '#1f6f54', x + 12, y + h - WALL + 1, w - 24, 4);
      ctx.fillStyle = '#fde68a';
      for (let k = 0; k < 14; k++) ctx.fillRect(cx - 27 + k * 4, y + h - WALL + 2.2, 2.6, 1.6);
      break;
    }
    case 'hall': {
      paintHall(ctx, x, y, w, h, '#ff9a4d', '#fff0dc');
      // A penguin on the roof, so nobody misses the user group.
      ctx.save();
      ctx.translate(cx, cy - 4);
      ctx.fillStyle = '#17202e';
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(1.5, 0, 9, 5.8, 0, 0, Math.PI * 2);
      ctx.fill();
      disc(ctx, -8, 0, 4.6, '#17202e');
      disc(ctx, -8, -2, 1.1, '#ffffff');
      disc(ctx, -8, 2, 1.1, '#ffffff');
      poly(ctx, [[-11, -2], [-15, 0], [-11, 2]], '#fbbf24');
      ctx.restore();
      break;
    }
  }
}

/** Boats that never leave: a coaster unloading at the pier, and dinghies under the sea wall. */
function paintMoorings(ctx: Ctx): void {
  const bx = 52 * TILE + 8;
  const by = 44;
  const hull = (ox: number, oy: number, color: string, inset: number) =>
    poly(ctx, [[bx + ox + inset, by + oy + inset], [bx + ox + 138, by + oy + inset], [bx + ox + 166 - inset * 2, by + oy + 24], [bx + ox + 138, by + oy + 48 - inset], [bx + ox + inset, by + oy + 48 - inset]], color);
  hull(8, 10, 'rgba(10, 50, 90, 0.35)', 0);
  hull(0, 0, '#c93a32', 0);
  hull(0, 0, '#f4e7cf', 3);
  hull(0, 0, '#c98f55', 5);
  box(ctx, SHADOW, bx + 14, by + 12, 24, 34);
  box(ctx, '#ffffff', bx + 8, by + 7, 24, 34);
  box(ctx, '#3d6d96', bx + 27, by + 9, 4, 30);
  disc(ctx, bx + 16, by + 24, 5.5, '#c93a32');
  disc(ctx, bx + 16, by + 24, 3, '#2b2733');
  for (let k = 0; k < 4; k++) {
    for (let j = 0; j < 3; j++) {
      if (hash01(k * 3 + j, 19) < 0.16) continue;
      box(ctx, SHADOW, bx + 43 + k * 23, by + 10 + j * 12, 21, 11);
      box(ctx, pick(CONTAINERS, hash01(k * 7 + j, 20)), bx + 40 + k * 23, by + 7 + j * 12, 21, 10.5);
      box(ctx, 'rgba(255, 255, 255, 0.45)', bx + 40 + k * 23, by + 7 + j * 12, 21, 1.4);
      for (let m = 0; m < 5; m++) box(ctx, 'rgba(30, 10, 40, 0.16)', bx + 43 + k * 23 + m * 4, by + 8 + j * 12, 1.4, 9);
    }
  }
  for (let k = 0; k < 15; k++) {
    const x = 90 + k * 98 + hash01(k, 27) * 46;
    if (x > 47 * TILE) break;
    const y = 104 + hash01(k, 28) * 5;
    const color = pick(['#ef4444', '#2563eb', '#f8fafc', '#16a34a', '#f59e0b'], hash01(k, 29));
    ctx.strokeStyle = 'rgba(255, 248, 225, 0.8)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y + 8);
    ctx.lineTo(x - 3, 128);
    ctx.stroke();
    const boat = (ox: number, oy: number, r: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy - 13 + r);
      ctx.quadraticCurveTo(x + ox + 7.5 - r, y + oy - 2, x + ox + 5 - r, y + oy + 9 - r);
      ctx.lineTo(x + ox - 5 + r, y + oy + 9 - r);
      ctx.quadraticCurveTo(x + ox - 7.5 + r, y + oy - 2, x + ox, y + oy - 13 + r);
      ctx.fill();
    };
    boat(4, 4, 0, 'rgba(10, 50, 90, 0.3)');
    boat(0, 0, 0, color);
    boat(0, 0, 1.6, '#e7b879');
    box(ctx, '#8a5526', x - 4, y - 2, 8, 1.8);
    box(ctx, '#8a5526', x - 3.6, y + 3.5, 7.2, 1.8);
  }
}

// --- Chunks -------------------------------------------------------------------------

type Each = (fn: (tx: number, ty: number) => void) => void;

function bake(cx: number, cy: number, scale: number, paint: (ctx: Ctx, each: Each, x0: number, y0: number) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = CHUNK_PX * scale;
  canvas.height = CHUNK_PX * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.scale(scale, scale);
  ctx.translate(-cx * CHUNK_PX, -cy * CHUNK_PX);
  const x0 = cx * CHUNK - MARGIN;
  const y0 = cy * CHUNK - MARGIN;
  const size = CHUNK + MARGIN * 2;
  paint(
    ctx,
    fn => {
      for (let ty = y0; ty < y0 + size; ty++) for (let tx = x0; tx < x0 + size; tx++) fn(tx, ty);
    },
    x0,
    y0
  );
  return canvas;
}

const touches = (lot: { x0: number; y0: number; x1: number; y1: number }, x0: number, y0: number): boolean =>
  lot.x1 >= x0 && lot.x0 < x0 + CHUNK + MARGIN * 2 && lot.y1 >= y0 && lot.y0 < y0 + CHUNK + MARGIN * 2;

function paintWater(ctx: Ctx, each: Each): void {
  const firth = ctx.createLinearGradient(0, 0, 0, FIRTH_ROWS * TILE);
  firth.addColorStop(0, '#1f8fd0');
  firth.addColorStop(0.55, '#2fb0dc');
  firth.addColorStop(1, '#5fd3dc');
  each((tx, ty) => {
    if (!isWater(tx, ty)) return;
    ctx.fillStyle = ty < FIRTH_ROWS ? firth : '#55bfd6';
    ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
  });
  // Currents and shallows, in broad strokes that cross the tiles.
  each((tx, ty) => {
    if (!isWater(tx, ty) || ty >= FIRTH_ROWS) return;
    ctx.fillStyle = hashAt(tx, ty, 3) < 0.5 ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 60, 140, 0.08)';
    ctx.beginPath();
    ctx.ellipse(tx * TILE + hashAt(tx, ty, 4) * TILE, ty * TILE + hashAt(tx, ty, 5) * TILE, 22 + hashAt(tx, ty, 6) * 24, 5 + hashAt(tx, ty, 7) * 6, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  // Boulders at the foot of the sea wall, and the pond's stone rim.
  each((tx, ty) => {
    if (!isWater(tx, ty)) return;
    const x = tx * TILE;
    const y = ty * TILE;
    if (ty === FIRTH_ROWS - 1) {
      box(ctx, 'rgba(10, 70, 110, 0.28)', x, y + 21, TILE, 11);
      for (let k = 0; k < 5; k++) {
        const r = 3 + hashAt(tx, ty, 80 + k) * 2.6;
        const px = x + k * 7 + hashAt(tx, ty, 86 + k) * 4;
        const py = y + 29 - hashAt(tx, ty, 92 + k) * 4;
        disc(ctx, px + 1, py + 1, r, '#7d6d5e');
        disc(ctx, px, py, r - 0.6, pick(['#c9b89c', '#ad9c86', '#ddcfb6'], hashAt(tx, ty, 98 + k)));
      }
    } else if (ty >= FIRTH_ROWS) {
      ctx.fillStyle = 'rgba(12, 90, 120, 0.3)';
      ctx.fillRect(x + (isWater(tx - 1, ty) ? 0 : 9), y + (isWater(tx, ty - 1) ? 0 : 9), TILE - 9, TILE - 9);
      for (let k = 0; k < 4; k++) {
        const stone = k % 2 ? '#dccfb4' : '#b8a88c';
        if (!isWater(tx, ty - 1)) disc(ctx, x + 4 + k * 8, y + 3, 4.4, stone);
        if (!isWater(tx, ty + 1)) disc(ctx, x + 4 + k * 8, y + 29, 4.4, stone);
        if (!isWater(tx - 1, ty)) disc(ctx, x + 3, y + 4 + k * 8, 4.4, stone);
        if (!isWater(tx + 1, ty)) disc(ctx, x + 29, y + 4 + k * 8, 4.4, stone);
      }
      if (hashAt(tx, ty, 8) < 0.7) {
        for (let k = 0; k < 3; k++) {
          disc(ctx, x + 12 + k * 5, y + 13 + (k % 2) * 6, 2.8, '#4fae45');
          if (k === 1) disc(ctx, x + 12 + k * 5, y + 13 + (k % 2) * 6, 1.3, '#f9a8d4');
        }
      }
    }
  });
}

function paintSeat(ctx: Ctx): void {
  // The Seat: a hill in contour bands, brightest at its cairn.
  const seat = CITY.places.seat;
  for (let k = 3; k >= 0; k--) {
    const rx = 17 + k * 13;
    const ry = 14 + k * 11;
    ctx.fillStyle = 'rgba(48, 92, 30, 0.2)';
    ctx.beginPath();
    ctx.ellipse(seat.x - k + 3, seat.y + k + 4, rx, ry, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ['#d8ec8c', '#bfe070', '#a5d35e', '#8fc955'][k];
    ctx.beginPath();
    ctx.ellipse(seat.x - k, seat.y + k, rx, ry, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let k = 0; k < 14; k++) {
    // Gorse, in flower, and flat enough to run over.
    const a = hash01(k, 37) * Math.PI * 2;
    const r = 18 + hash01(k, 38) * 24;
    disc(ctx, seat.x + Math.cos(a) * r, seat.y + Math.sin(a) * r * 0.8, 1.5, k % 3 ? '#facc15' : '#6fa83c');
  }
  disc(ctx, seat.x + 2, seat.y + 3, 5, SHADOW);
  disc(ctx, seat.x, seat.y, 4.6, '#b6a68e');
  disc(ctx, seat.x - 0.6, seat.y - 0.8, 3, '#e6dac4');
  disc(ctx, seat.x - 0.8, seat.y - 1.2, 1.4, '#fffaf0');
}

function bakeDay(cx: number, cy: number, scale: number, stamp: (ctx: Ctx, s: Surface, tx: number, ty: number) => void): HTMLCanvasElement {
  return bake(cx, cy, scale, (ctx, each, x0, y0) => {
    paintWater(ctx, each);
    each((tx, ty) => {
      const surface = surfaceOf(tx, ty);
      if (surface) stamp(ctx, surface, tx, ty);
    });
    each((tx, ty) => {
      const t = tileAt(tx, ty);
      const ground = groundOf(tx);
      if (t === T.Road) {
        paintRoadWear(ctx, tx, ty, ground);
        paintRoadMarks(ctx, tx, ty);
        paintRoadDetail(ctx, tx, ty, ground);
      } else if (t === T.Pave) {
        paintPaveDetail(ctx, tx, ty, ground);
        paintPavement(ctx, tx, ty, stamp);
      } else if (t === T.Lane) paintLaneDetail(ctx, tx, ty);
      else if (t === T.Plaza) paintPlazaDetail(ctx, tx, ty, ground);
      else if (t === T.Quay) {
        paintQuay(ctx, tx, ty);
        if (ty < 34) paintQuayDetail(ctx, tx, ty, ty < FIRTH_ROWS);
      } else if (t === T.Grass || (t === T.Tree && surfaceOf(tx, ty) === 'grass')) {
        paintGrass(ctx, tx, ty);
        paintGrassDetail(ctx, tx, ty);
      }
    });
    paintSeat(ctx);
    each((tx, ty) => {
      if (tileAt(tx, ty) === T.Yard) paintYard(ctx, tx, ty);
    });
    // Every shadow in one path, so two that overlap are no darker than one.
    ctx.fillStyle = SHADOW;
    ctx.beginPath();
    each((tx, ty) => {
      const t = tileAt(tx, ty);
      const x = tx * TILE;
      const y = ty * TILE;
      if (t === T.Building || t === T.Rock) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + TILE, y);
        ctx.lineTo(x + TILE + SUN_X, y + SUN_Y);
        ctx.lineTo(x + TILE + SUN_X, y + TILE + SUN_Y);
        ctx.lineTo(x + SUN_X, y + TILE + SUN_Y);
        ctx.lineTo(x, y + TILE);
        ctx.closePath();
      } else if (t === T.Tree) {
        ctx.moveTo(x + 26 + 14, y + 28);
        ctx.ellipse(x + 26, y + 28, 15, 13, 0.7, 0, Math.PI * 2);
      }
    });
    ctx.fill();
    each((tx, ty) => paintFurniture(ctx, tx, ty));
    for (const lot of ROOFS) {
      if (!touches(lot, x0, y0)) continue;
      if (isPitched(lot)) {
        ctx.save();
        ctx.beginPath();
        for (let ty = lot.y0; ty <= lot.y1; ty++) for (let tx = lot.x0; tx <= lot.x1; tx++) if (lot.id < 0 || lotOf(tx, ty) === lot.id) ctx.rect(tx * TILE, ty * TILE, TILE, TILE);
        ctx.clip();
        paintPitched(ctx, lot);
        ctx.restore();
      } else {
        for (let ty = lot.y0; ty <= lot.y1; ty++) for (let tx = lot.x0; tx <= lot.x1; tx++) if (lot.id < 0 || lotOf(tx, ty) === lot.id) paintFlatTile(ctx, lot, tx, ty);
      }
      if (lot.id < 0) {
        const [x, y, w, h] = rectOf(lot);
        ctx.strokeStyle = lot.style === 'terracotta' ? '#fff3dc' : 'rgba(60, 40, 60, 0.4)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, w, h);
      }
    }
    each((tx, ty) => paintEdges(ctx, tx, ty, stamp));
    each((tx, ty) => {
      if (tileAt(tx, ty) === T.Tree) paintTree(ctx, tx, ty, treeKind(tx, ty));
    });
    for (const lot of CITY.lots) if (LANDMARKS.has(lot.style) && lot.x1 >= lot.x0 && touches(lot, x0, y0)) paintLandmark(ctx, lot);
    if (cy === 0) paintMoorings(ctx);
    // Tooth on every slate, slab and blade of grass, lit from where the sun is.
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = 0.16;
    ctx.drawImage(keep('hotfix-tooth', tooth), cx * CHUNK_PX, cy * CHUNK_PX, CHUNK_PX, CHUNK_PX);
    ctx.restore();
  });
}

/** One chunk's worth of grit. Nothing in it is wider than a few pixels, so a join never shows. */
const tooth = () =>
  surfaceBake(
    CHUNK_PX, CHUNK_PX, 2,
    (x, y) => fbm(x / 4.2, y / 4.2, 3, 91) * 3 + noise2(x / 1.1, y / 1.1, 93) * 0.9,
    (_x, _y, plot, high, across, down) => {
      const v = 128 + (across * 0.6 + down * 0.8) * 34 + (high - 1.95) * 15;
      plot([v, v, v], 1);
    }
  );

/** What a landmark shows after dark, on the front its own painter gave it. */
function lightLandmark(ctx: Ctx, lot: Lot): void {
  const x = lot.x0 * TILE;
  const w = (lot.x1 - lot.x0 + 1) * TILE;
  const foot = (lot.y1 + 1) * TILE;
  switch (lot.style) {
    case 'datacentre':
    case 'nick':
    case 'clinic':
    case 'pub':
    case 'hall':
      for (const px of hallWindows(x, w)) if (hash01(px, 130 + lot.y1) < 0.75) box(ctx, 'rgba(255, 216, 122, 0.95)', px, foot - 7.2, 6, 4.4);
      break;
    case 'basilica':
      for (let k = 0; k < PANES; k++) box(ctx, pick(['#7dd3fc', '#fda4af', '#fde68a', '#86efac'], hash01(k, 3)), paneAt(x, k), foot - 8, 5, 6);
      break;
    case 'market':
      // A string of bulbs over the stalls.
      for (let px = x + 8; px < x + w; px += 16) {
        disc(ctx, px, foot - 9.4, 3.4, 'rgba(255, 210, 120, 0.4)');
        disc(ctx, px, foot - 9.4, 1.3, 'rgba(255, 236, 180, 0.95)');
      }
      break;
  }
}

/** A lamp on the wall, beside one stretch of pavement in five. */
const hasLamp = (tx: number, ty: number): boolean => {
  const t = tileAt(tx, ty);
  return (t === T.Pave || t === T.Lane || t === T.Quay || t === T.Plaza) && (tx * 2 + ty * 3) % 7 === 0;
};

/** The town after dark: only what glows, on nothing, to be laid over the dusk. */
function bakeNight(cx: number, cy: number, scale: number): HTMLCanvasElement {
  return bake(cx, cy, scale, (ctx, each, x0, y0) => {
    each((tx, ty) => {
      if (!hasLamp(tx, ty)) return;
      const x = tx * TILE + TILE / 2;
      const y = ty * TILE + TILE / 2;
      const pool = ctx.createRadialGradient(x, y, 1, x, y, 42);
      pool.addColorStop(0, 'rgba(255, 208, 120, 0.6)');
      pool.addColorStop(0.35, 'rgba(255, 190, 100, 0.26)');
      pool.addColorStop(1, 'rgba(255, 180, 90, 0)');
      ctx.fillStyle = pool;
      ctx.fillRect(x - 42, y - 42, 84, 84);
    });
    each((tx, ty) => {
      const id = lotOf(tx, ty);
      if (id < 0) return;
      const x = tx * TILE;
      const y = (ty + 1) * TILE - WALL;
      if (LANDMARKS.has(CITY.lots[id].style)) return;
      if (lotOf(tx, ty + 1) === -1) {
        const { shop, windows } = frontOf(tx, ty);
        if (shop) {
          box(ctx, 'rgba(255, 224, 140, 0.95)', x + 4, y + 5.5, 9, 5);
          box(ctx, 'rgba(255, 224, 140, 0.95)', x + 19, y + 5.5, 9, 5);
          box(ctx, 'rgba(255, 210, 120, 0.3)', x + 2, y + WALL, 28, 9);
        } else for (const wx of windows) if (hashAt(tx, ty, 130 + wx) < 0.62) box(ctx, 'rgba(255, 216, 122, 0.95)', x + wx, y + 3.8, 6, 5.4);
      }
      if (hashAt(tx, ty, 141) < 0.16) disc(ctx, x + 10 + hashAt(tx, ty, 142) * 12, y - 8, 2, 'rgba(255, 226, 150, 0.8)');
    });
    for (const lot of CITY.lots) if (LANDMARKS.has(lot.style) && lot.x1 >= lot.x0 && touches(lot, x0, y0)) lightLandmark(ctx, lot);
  });
}

export interface CityLayer {
  /** Blits the chunks the camera can see. The context must already carry the camera transform. */
  draw(ctx: Ctx, cam: Camera): void;
  /** Lays the lit windows and the lamps over the dusk, as strong as `night`, 0 to 1. */
  drawNight(ctx: Ctx, cam: Camera, night: number): void;
  /** Drops the bakes, for a new device-pixel ratio. */
  reset(dpr: number): void;
}

export function createCityLayer(): CityLayer {
  const day = new Map<number, HTMLCanvasElement>();
  const night = new Map<number, HTMLCanvasElement>();
  let scale = 1.25;
  let stamp = createSwatches(scale);
  const last = { x: 0, y: 0 };

  function chunkOf(cache: Map<number, HTMLCanvasElement>, cx: number, cy: number): HTMLCanvasElement {
    const key = cy * 64 + cx;
    let chunk = cache.get(key);
    if (chunk) cache.delete(key);
    else {
      chunk = cache === day ? bakeDay(cx, cy, scale, stamp) : bakeNight(cx, cy, scale);
      if (cache.size >= MAX_CHUNKS) cache.delete(cache.keys().next().value as number);
    }
    // Re-inserted on every use, so the map's order is least recently seen first.
    cache.set(key, chunk);
    return chunk;
  }

  /** Calls back with every chunk in the camera's view, moved by (ox, oy). */
  function visible(cam: Camera, ox: number, oy: number, fn: (cx: number, cy: number) => void): void {
    const halfW = VIEW_W / 2 / cam.zoom;
    const halfH = VIEW_H / 2 / cam.zoom;
    const cx0 = Math.max(0, Math.floor((cam.x + ox - halfW) / CHUNK_PX));
    const cx1 = Math.min(Math.ceil(COLS / CHUNK) - 1, Math.floor((cam.x + ox + halfW) / CHUNK_PX));
    const cy0 = Math.max(0, Math.floor((cam.y + oy - halfH) / CHUNK_PX));
    const cy1 = Math.min(Math.ceil(ROWS / CHUNK) - 1, Math.floor((cam.y + oy + halfH) / CHUNK_PX));
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) fn(cx, cy);
  }

  const blit = (ctx: Ctx, cache: Map<number, HTMLCanvasElement>, cx: number, cy: number) =>
    // A hair of overlap hides the seam a fractional zoom would open between chunks.
    ctx.drawImage(chunkOf(cache, cx, cy), cx * CHUNK_PX, cy * CHUNK_PX, CHUNK_PX + 0.6, CHUNK_PX + 0.6);

  return {
    reset(dpr) {
      // Drawn larger than the screen asks by about the camera's closest zoom.
      const next = dpr >= 1.5 ? 2.5 : 1.25;
      if (next === scale) return;
      day.clear();
      night.clear();
      scale = next;
      stamp = createSwatches(scale);
    },
    draw(ctx, cam) {
      visible(cam, 0, 0, (cx, cy) => blit(ctx, day, cx, cy));
      // One chunk a frame is baked ahead of a moving camera, so a new row never arrives all at once.
      const dx = cam.x - last.x;
      const dy = cam.y - last.y;
      last.x = cam.x;
      last.y = cam.y;
      let ahead = false;
      if (Math.abs(dx) + Math.abs(dy) > 0.3 && Math.abs(dx) + Math.abs(dy) < 40) {
        visible(cam, Math.sign(dx) * Math.min(120, Math.abs(dx) * 40), Math.sign(dy) * Math.min(120, Math.abs(dy) * 40), (cx, cy) => {
          if (ahead || day.has(cy * 64 + cx)) return;
          ahead = true;
          chunkOf(day, cx, cy);
        });
      }
    },
    drawNight(ctx, cam, level) {
      if (level <= 0.01) return;
      ctx.globalAlpha = level;
      // Overlapping at the seams would double the light along them, so these meet exactly.
      visible(cam, 0, 0, (cx, cy) => ctx.drawImage(chunkOf(night, cx, cy), cx * CHUNK_PX, cy * CHUNK_PX, CHUNK_PX, CHUNK_PX));
      ctx.globalAlpha = 1;
    }
  };
}
