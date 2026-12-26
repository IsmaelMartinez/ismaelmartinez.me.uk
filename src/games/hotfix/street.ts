/**
 * What a town leaves on its ground: worn wheel tracks, arrows, bus stops,
 * patched tarmac, drains, tactile paving at the crossings, chalk, leaves,
 * picnics. Baked into the city's chunks with everything else in `city.ts`.
 *
 * All of it is flat paint. Cars and people go anywhere on open ground, so
 * nothing here may look as if it would stop them.
 */
import { hash01 } from '../engine';
import { ROAD_X, ROAD_Y, T, TILE, tileAt, type District } from './map';
import { box, disc, pick, poly, trace, type Ctx } from './paint';

/** Salts from 300 up, so nothing here lands on the same tiles as the painters in `city.ts`. */
const roller = (tx: number, ty: number) => (salt: number) => hash01(tx * 71 + ty * 131, 300 + salt);

const LEAVES = ['#d9822b', '#c8542f', '#e3b341', '#8f9a3a'] as const;
const PAINT = 'rgba(255, 255, 255, 0.82)';

/** Runs `paint` with the tile's middle as the origin and `a` as east. */
function turned(ctx: Ctx, tx: number, ty: number, a: number, paint: () => void): void {
  ctx.save();
  ctx.translate(tx * TILE + TILE / 2, ty * TILE + TILE / 2);
  ctx.rotate(a);
  paint();
  ctx.restore();
}

function word(ctx: Ctx, text: string, size: number, color: string): void {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0.5);
}

const scatter = (ctx: Ctx, x: number, y: number, h: (salt: number) => number, n: number, colors: readonly string[]): void => {
  for (let k = 0; k < n; k++) {
    ctx.save();
    ctx.translate(x + 2 + h(60 + k) * 28, y + 2 + h(80 + k) * 28);
    ctx.rotate(h(100 + k) * 6);
    ctx.fillStyle = 'rgba(44, 32, 74, 0.2)';
    ctx.fillRect(-1, 0.2, 3.4, 1.8);
    ctx.fillStyle = colors[k % colors.length];
    ctx.beginPath();
    ctx.ellipse(0, 0, 1.9, 1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
};

/** A shallow puddle holding a piece of the sky. */
function puddle(ctx: Ctx, x: number, y: number, r: number, a: number): void {
  for (const [dx, dy, k, color] of [[0, 0, 1, 'rgba(66, 92, 128, 0.34)'], [-0.6, -0.6, 0.78, 'rgba(150, 205, 238, 0.5)'], [-r * 0.3, -r * 0.2, 0.3, 'rgba(255, 255, 255, 0.6)']] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x + dx, y + dy, r * k, r * 0.55 * k, a, 0, Math.PI * 2);
    ctx.ellipse(x + dx + r * 0.6 * k, y + dy + r * 0.25 * k, r * 0.55 * k, r * 0.34 * k, a, 0, Math.PI * 2);
    ctx.fill();
  }
}

function crack(ctx: Ctx, x: number, y: number, h: (salt: number) => number, color: string): void {
  const points: [number, number][] = [[x + 2 + h(20) * 8, y + 2 + h(21) * 26]];
  for (let k = 1; k < 5; k++) points.push([points[k - 1][0] + 3 + h(21 + k) * 5, Math.max(y + 1, Math.min(y + 31, points[k - 1][1] + (h(26 + k) - 0.5) * 12))]);
  trace(ctx, points, color, 0.8);
  trace(ctx, [points[2], [points[2][0] + 3, points[2][1] + (h(31) - 0.5) * 14]], color, 0.6);
}

const starts = (v: number, list: readonly number[]): number => list.findIndex(s => v === s || v === s + 1);

/**
 * Laid under the road's own markings: the traffic's wear. This town drives on
 * the left, so the eastbound lane is a road's upper row and the northbound its
 * left column, and the arrows say so.
 */
export function paintRoadWear(ctx: Ctx, tx: number, ty: number, district: District): void {
  const x = tx * TILE;
  const y = ty * TILE;
  const h = roller(tx, ty);
  const row = starts(ty, ROAD_Y);
  const col = starts(tx, ROAD_X);
  const wear = district === 'old' ? 'rgba(46, 38, 62, 0.07)' : 'rgba(46, 38, 62, 0.085)';
  // Two dark tracks a lane where the wheels run, and between them a paler crown dripped with oil.
  if (row >= 0) for (const at of [6, 20]) box(ctx, wear, x, y + at, TILE, 6);
  if (col >= 0) for (const at of [6, 20]) box(ctx, wear, x + at, y, 6, TILE);
  if (h(1) < 0.3) for (let k = 0; k < 4; k++) disc(ctx, x + 14 + h(2 + k) * 4, y + h(7 + k) * TILE, 0.7 + h(12 + k) * 1.1, 'rgba(40, 30, 50, 0.22)');
  if (h(17) < 0.07) crack(ctx, x, y, h, 'rgba(40, 32, 52, 0.28)');
  else if (h(17) > 0.975 && district !== 'old') {
    // Tar run into an older crack.
    trace(ctx, [[x + 1, y + 10 + h(40) * 8], [x + 9, y + 14 + h(41) * 8], [x + 17, y + 9 + h(42) * 10], [x + 31, y + 14 + h(43) * 8]], 'rgba(38, 32, 48, 0.5)', 1.6);
  }
  if (h(44) < 0.03) puddle(ctx, x + 14 + h(45) * 6, y + 12 + h(46) * 8, 6 + h(47) * 3, h(48) - 0.5);
  if (h(49) < 0.045) {
    // Somebody braked late.
    const a = row >= 0 ? 0 : Math.PI / 2;
    turned(ctx, tx, ty, a + (h(50) - 0.5) * 0.16, () => {
      for (const at of [-7, 5]) {
        box(ctx, 'rgba(34, 26, 42, 0.3)', -15, at, 27, 2.4);
        box(ctx, 'rgba(34, 26, 42, 0.22)', 12, at + 0.4, 4, 1.6);
      }
    });
  }
}

/** Laid over the markings: arrows, stop lines, drains, bus stops and the grids of the paid bays. */
export function paintRoadDetail(ctx: Ctx, tx: number, ty: number, district: District): void {
  const row = starts(ty, ROAD_Y);
  const col = starts(tx, ROAD_X);
  if (row >= 0 && col >= 0) return;
  const h = roller(tx, ty);
  const across = row >= 0;
  const first = across ? ty === ROAD_Y[row] : tx === ROAD_X[col];
  /** The way this lane drives, and how many tiles it is from here to the junction ahead. */
  const step = across ? (first ? 1 : -1) : first ? -1 : 1;
  const ahead = (n: number) => (across ? starts(tx + step * n, ROAD_X) : starts(ty + step * n, ROAD_Y)) >= 0;
  const heading = across ? (first ? 0 : Math.PI) : first ? -Math.PI / 2 : Math.PI / 2;
  const kerb = across ? tileAt(tx, ty + (first ? -1 : 1)) : tileAt(tx + (first ? -1 : 1), ty);
  // From here on, east is the way the lane drives and north its own kerb.
  turned(ctx, tx, ty, heading, () => {
    if (ahead(1)) {
      box(ctx, PAINT, -12, -13, 2.6, 28);
      return;
    }
    // The zebra on the way out of the last junction keeps its tile to itself.
    const clear = !ahead(-1);
    const along = across ? tx : ty;
    if (ahead(3) && !ahead(2)) {
      // One head for each way out of the junction from this lane, and none where there is no road.
      const out = (n: number, side: number) => tileAt(across ? tx + step * n : tx + side, across ? ty + side : ty + step * n) === T.Road;
      const straight = out(5, 0);
      const left = out(3, first ? -1 : 1);
      if (straight || left) box(ctx, PAINT, -11, -1, straight ? 16 : 9.2, 2.2);
      if (straight) poly(ctx, [[5, -4.2], [13, 0.1], [5, 4.4]], PAINT);
      if (left) {
        box(ctx, PAINT, -4, -7, 2.2, 7);
        poly(ctx, [[-6.6, -6.4], [-2.9, -12], [0.8, -6.4]], PAINT);
      }
    } else if (clear && kerb === T.Pave && along % 4 === 1 && h(53) < 0.36) {
      // A bus stop.
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3.5, 2.5]);
      ctx.strokeRect(-15, -9.5, 30, 15);
      ctx.setLineDash([]);
      ctx.save();
      ctx.translate(0, -2);
      if (heading === Math.PI) ctx.rotate(Math.PI);
      word(ctx, 'BUS', 11, '#facc15');
      ctx.restore();
    } else if (clear && district === 'eix' && kerb === T.Pave && h(54) < 0.4) {
      // Paid bays, and now and then one for whoever is delivering.
      for (const at of [-15.5, 14.5]) box(ctx, '#3f8fe0', at, -13, 1.2, 10);
      if (h(55) < 0.25) for (let k = 0; k < 5; k++) trace(ctx, [[-13 + k * 5.6, -4], [-8.4 + k * 5.6, -12]], 'rgba(250, 204, 21, 0.75)', 1.2);
    } else if (clear && district === 'port' && h(56) < 0.06) {
      if (heading === Math.PI) ctx.rotate(Math.PI);
      word(ctx, '20', 15, PAINT);
      if (heading === Math.PI) ctx.rotate(Math.PI);
    }
    if (h(57) < 0.2) {
      // A drain in the gutter.
      box(ctx, '#5b5666', -5, -15.4, 10, 4.4);
      for (let k = 0; k < 4; k++) box(ctx, '#231d2b', -4 + k * 2.4, -14.6, 1.2, 2.8);
    } else if (district === 'old' && h(57) > 0.7) {
      for (let k = 0; k < 5; k++) disc(ctx, -14 + h(110 + k) * 28, -14.4 + h(116 + k) * 3, 1.2, pick(LEAVES, h(120 + k)));
    }
  });
}

/** One chalk drawing, by children or by engineers. */
function chalk(ctx: Ctx, tx: number, ty: number, h: (salt: number) => number): void {
  const roll = h(200);
  turned(ctx, tx, ty, (h(201) - 0.5) * 0.7, () => {
    if (roll < 0.3) {
      // Hopscotch.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1;
      const squares: [number, number][] = [[-14, -3], [-8, -3], [-2, -6], [-2, 0], [4, -3], [10, -6], [10, 0]];
      squares.forEach(([x, y], i) => {
        ctx.fillStyle = ['rgba(244, 114, 182, 0.4)', 'rgba(125, 211, 252, 0.45)', 'rgba(253, 224, 71, 0.45)'][i % 3];
        ctx.fillRect(x, y, 6, 6);
        ctx.strokeRect(x, y, 6, 6);
      });
    } else if (roll < 0.55) word(ctx, pick(['{ }', '</>', '404', '#!'], h(202)), 11, pick(['#ffffff', '#f472b6', '#38a3d8'], h(203)));
    else if (roll < 0.8) {
      // A sun with a face.
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      for (let k = 0; k < 8; k++) {
        ctx.moveTo(Math.cos(k * 0.785) * 7, Math.sin(k * 0.785) * 7);
        ctx.lineTo(Math.cos(k * 0.785) * 10, Math.sin(k * 0.785) * 10);
      }
      ctx.moveTo(2.4, 1);
      ctx.arc(0, 1, 2.4, 0, Math.PI);
      ctx.stroke();
      box(ctx, '#f59e0b', -2.4, -2, 1.2, 1.2);
      box(ctx, '#f59e0b', 1.2, -2, 1.2, 1.2);
    } else {
      const heart = 'rgba(236, 72, 153, 0.8)';
      disc(ctx, -2.6, -1.6, 3, heart);
      disc(ctx, 2.6, -1.6, 3, heart);
      poly(ctx, [[-5.4, -0.4], [5.4, -0.4], [0, 6]], heart);
    }
  });
}

export function paintPaveDetail(ctx: Ctx, tx: number, ty: number, district: District): void {
  const x = tx * TILE;
  const y = ty * TILE;
  const h = roller(tx, ty);
  const isRoad = (dx: number, dy: number) => tileAt(tx + dx, ty + dy) === T.Road;
  const isRow = starts(ty, ROAD_Y) >= 0;
  const isCol = starts(tx, ROAD_X) >= 0;
  // Bumps underfoot where the pavement meets a zebra.
  const beside = (v: number, list: readonly number[]) => starts(v - 1, list) >= 0 || starts(v + 1, list) >= 0;
  const bumps = (bx: number, by: number, w: number, d: number) => {
    box(ctx, district === 'eix' ? '#e0967a' : '#e9c46a', bx, by, w, d);
    ctx.fillStyle = district === 'eix' ? '#b9654a' : '#b98d35';
    for (let ix = 1.5; ix < w - 0.5; ix += 2.6) for (let iy = 1.5; iy < d - 0.5; iy += 2.6) ctx.fillRect(bx + ix, by + iy, 1.1, 1.1);
  };
  if (!isRow && !isCol && beside(tx, ROAD_X)) {
    if (isRoad(0, 1)) bumps(x + 8, y + TILE - 10.5, 16, 7.5);
    if (isRoad(0, -1)) bumps(x + 8, y + 3, 16, 7.5);
  }
  if (!isCol && !isRow && beside(ty, ROAD_Y)) {
    if (isRoad(1, 0)) bumps(x + TILE - 10.5, y + 8, 7.5, 16);
    if (isRoad(-1, 0)) bumps(x + 3, y + 8, 7.5, 16);
  }
  // Gum, everywhere, for ever.
  for (let k = 0; k < 4; k++) if (h(130 + k) < 0.5) disc(ctx, x + h(134 + k) * TILE, y + h(138 + k) * TILE, 0.7, 'rgba(70, 54, 60, 0.32)');
  const roll = h(142);
  const cx = x + 10 + h(143) * 12;
  const cy = y + 10 + h(144) * 12;
  if (roll < 0.05) {
    // The water board's lid.
    box(ctx, 'rgba(60, 46, 50, 0.45)', cx - 5, cy - 4, 10, 8);
    box(ctx, '#b5aca2', cx - 4.2, cy - 3.2, 8.4, 6.4);
    for (let k = 0; k < 3; k++) box(ctx, 'rgba(60, 46, 50, 0.35)', cx - 3.4, cy - 2.2 + k * 2, 6.8, 0.8);
    box(ctx, '#3b82f6', cx - 1, cy - 0.8, 2, 1.6);
  } else if (roll < 0.085) {
    // A long channel drain.
    box(ctx, '#8d857e', x + 2, cy, 28, 3);
    for (let k = 0; k < 11; k++) box(ctx, '#3a323c', x + 3 + k * 2.5, cy + 0.6, 1.2, 1.8);
  } else if (roll < 0.12) crack(ctx, x, y, h, 'rgba(90, 66, 50, 0.32)');
  else if (roll < 0.22 && district === 'old') scatter(ctx, x, y, h, 9, LEAVES);
  else if (roll < 0.2 && district === 'eix') scatter(ctx, x, y, h, 6, ['#6f9c3a', '#c9a13c']);
  else if (roll < 0.24) puddle(ctx, cx, cy, 5 + h(145) * 3, h(146) - 0.5);
  else if (roll < 0.262) chalk(ctx, tx, ty, h);
  else if (roll < 0.32) {
    // Yesterday's paper.
    turned(ctx, tx, ty, h(147) * 6, () => {
      box(ctx, 'rgba(44, 32, 74, 0.25)', -4, -2.4, 10, 7);
      box(ctx, '#fbf8ef', -5, -3.4, 10, 7);
      box(ctx, '#8b8792', -4, -2.4, 4, 2.6);
      for (let k = 0; k < 3; k++) box(ctx, '#a9a5ae', 0.8, -2.4 + k * 1.6, 3.2, 0.7);
      box(ctx, '#a9a5ae', -4, 1.2, 8, 0.7);
    });
  } else if (roll < 0.35 && district === 'port') {
    trace(ctx, Array.from({ length: 26 }, (_, k) => [cx + Math.cos(k * 0.7) * (1.6 + k * 0.2), cy + Math.sin(k * 0.7) * (1.6 + k * 0.2)] as const), '#b98a4e', 1.3);
  } else if (roll < 0.38) {
    // A brass plaque to somebody.
    box(ctx, '#8a6a2a', cx - 3.6, cy - 3.6, 7.2, 7.2);
    box(ctx, '#e2b84e', cx - 3, cy - 3, 6, 6);
    for (let k = 0; k < 3; k++) box(ctx, '#8a6a2a', cx - 2, cy - 1.8 + k * 1.5, 4, 0.6);
  }
}

/** Squares and paths: raked gravel and leaves in the park, set stones and mosaics in the Eixample. */
export function paintPlazaDetail(ctx: Ctx, tx: number, ty: number, district: District): void {
  const x = tx * TILE;
  const y = ty * TILE;
  const h = roller(tx, ty);
  if (district === 'old') {
    if (h(1) < 0.4) scatter(ctx, x, y, h, 5, LEAVES);
    // Bicycle tracks, and stones kicked loose.
    if (h(2) < 0.35) for (const at of [0, 3]) trace(ctx, [[x, y + 9 + h(3) * 12 + at], [x + 16, y + 9 + h(4) * 12 + at], [x + 32, y + 9 + h(3) * 12 + at]], 'rgba(150, 112, 60, 0.3)', 1.1);
    for (let k = 0; k < 3; k++) disc(ctx, x + h(5 + k) * TILE, y + h(9 + k) * TILE, 1.1, k % 2 ? '#fff6dd' : '#b0905a');
    return;
  }
  if (h(1) < 0.12) {
    // A round of broken tile, none of it matching.
    const [cx, cy] = [x + 16, y + 16];
    disc(ctx, cx, cy, 12.6, '#b98a5a');
    for (let ring = 3; ring >= 1; ring--) {
      const n = 3 + ring * 3;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + ring;
        ctx.fillStyle = pick(['#2f7fd0', '#ef5b4a', '#fbd04a', '#fffaf0', '#2fae8f', '#e07ab0'], h(10 + ring * 12 + k));
        ctx.beginPath();
        ctx.arc(cx, cy, ring * 3.9, a + 0.06, a + (Math.PI * 2) / n - 0.06);
        ctx.arc(cx, cy, ring * 3.9 - 3.2, a + (Math.PI * 2) / n - 0.06, a + 0.06, true);
        ctx.fill();
      }
    }
  } else if (h(1) < 0.2) chalk(ctx, tx, ty, h);
  else if (h(1) < 0.34) scatter(ctx, x, y, h, 5, ['#6f9c3a', '#ff9a1f', '#c9a13c']);
  for (let k = 0; k < 3; k++) if (h(50 + k) < 0.5) disc(ctx, x + h(53 + k) * TILE, y + h(56 + k) * TILE, 0.7, 'rgba(90, 60, 50, 0.3)');
}

/** On the lawns: rugs left out for lunch, a ball, mushrooms, clover, and petals under the cherry trees. */
export function paintGrassDetail(ctx: Ctx, tx: number, ty: number): void {
  const x = tx * TILE;
  const y = ty * TILE;
  const h = roller(tx, ty);
  // The mower goes up and down.
  if (tx % 2) box(ctx, 'rgba(225, 255, 160, 0.09)', x, y, TILE, TILE);
  if (tileAt(tx, ty) !== T.Grass) return;
  const roll = h(1);
  if (roll < 0.07) {
    turned(ctx, tx, ty, (h(2) - 0.5) * 1.2, () => {
      const color = pick(['#dc3f45', '#2f6fd0', '#2f9e6f', '#e08a2b'], h(3));
      box(ctx, 'rgba(30, 60, 20, 0.28)', -9.5, -7.5, 22, 18);
      box(ctx, '#fff8ea', -11, -9, 22, 18);
      ctx.globalAlpha = 0.55;
      for (let k = 0; k < 4; k++) box(ctx, color, -11 + k * 5.6 + 1.2, -9, 2.8, 18);
      for (let k = 0; k < 3; k++) box(ctx, color, -11, -9 + k * 6 + 1.6, 22, 2.8);
      ctx.globalAlpha = 1;
      // Lunch.
      disc(ctx, -3, -1, 3.1, '#ffffff');
      disc(ctx, -3, -1, 2, '#f2b04a');
      disc(ctx, 4, 3, 2.6, '#ffffff');
      disc(ctx, 4, 3, 1.5, '#e0483f');
      box(ctx, '#8a5a30', 2, -7, 6.4, 4.6);
      box(ctx, '#c08a4e', 2, -7, 6.4, 1.6);
    });
  } else if (roll < 0.1) {
    disc(ctx, x + 17, y + 19, 3.6, 'rgba(30, 60, 20, 0.3)');
    disc(ctx, x + 15.5, y + 17, 3.6, '#ffffff');
    for (let k = 0; k < 3; k++) disc(ctx, x + 15.5 + Math.cos(k * 2.1) * 2, y + 17 + Math.sin(k * 2.1) * 2, 0.9, '#2a2430');
  } else if (roll < 0.19) {
    for (let k = 0; k < 4; k++) {
      const [mx, my] = [x + 6 + h(4 + k) * 20, y + 6 + h(9 + k) * 20];
      disc(ctx, mx + 0.8, my + 1, 2, 'rgba(30, 60, 20, 0.3)');
      disc(ctx, mx, my, 1.9, k % 2 ? '#e8463c' : '#f0dcb8');
      disc(ctx, mx - 0.5, my - 0.5, 0.6, '#ffffff');
    }
  } else if (roll < 0.25) {
    // Molehills.
    for (let k = 0; k < 3; k++) {
      disc(ctx, x + 8 + k * 7, y + 12 + h(14 + k) * 10, 2.8, '#6b4a2e');
      disc(ctx, x + 7.4 + k * 7, y + 11.3 + h(14 + k) * 10, 1.8, '#95683f');
    }
  } else if (roll < 0.55) {
    for (let k = 0; k < 6; k++) {
      const [mx, my] = [x + 3 + h(18 + k) * 26, y + 3 + h(26 + k) * 26];
      for (let j = 0; j < 3; j++) disc(ctx, mx + Math.cos(j * 2.1) * 1.1, my + Math.sin(j * 2.1) * 1.1, 0.9, '#4d9434');
    }
  }
  // What has come down off the trees.
  for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (tileAt(tx + ox, ty + oy) !== T.Tree) continue;
    const petals = hash01((tx + ox) * 71 + (ty + oy) * 131, 12) < 0.24;
    for (let k = 0; k < 6; k++) disc(ctx, x + 16 + ox * (8 + h(34 + k) * 8) + oy * (h(40 + k) - 0.5) * 26, y + 16 + oy * (8 + h(34 + k) * 8) + ox * (h(40 + k) - 0.5) * 26, 1, petals ? (k % 2 ? '#ffd1e4' : '#f9a8c9') : pick(['#b7cf4f', '#d3b341', '#5f9e3c'], h(46 + k)));
  }
}

/** On the quays: bay numbers, slab joints, coiled rope, weather. */
export function paintQuayDetail(ctx: Ctx, tx: number, ty: number, pier: boolean): void {
  const x = tx * TILE;
  const y = ty * TILE;
  const h = roller(tx, ty);
  const roll = h(1);
  const coil = (cx: number, cy: number) => {
    disc(ctx, cx + 1, cy + 1.4, 5.8, 'rgba(44, 32, 74, 0.24)');
    for (let r = 5.4; r > 1; r -= 1.5) {
      disc(ctx, cx, cy, r, '#8f6430');
      disc(ctx, cx - 0.3, cy - 0.3, r - 0.5, '#e0b46c');
    }
    disc(ctx, cx, cy, 1, '#8f6430');
  };
  if (pier) {
    for (let k = 0; k < 8; k++) for (const at of [2, 29]) box(ctx, 'rgba(70, 44, 20, 0.6)', x + at, y + k * 4 + 1.3, 0.9, 0.9);
    if (roll < 0.25) coil(x + 9 + h(2) * 14, y + 9 + h(3) * 14);
    else if (roll < 0.45) for (let k = 0; k < 3; k++) disc(ctx, x + 6 + h(4 + k) * 20, y + 6 + h(8 + k) * 20, 1.2, 'rgba(255, 255, 255, 0.85)');
    return;
  }
  if (tx % 2 === 0) box(ctx, 'rgba(70, 58, 44, 0.28)', x, y, 1, TILE);
  if (ty % 2 === 0) box(ctx, 'rgba(70, 58, 44, 0.28)', x, y, TILE, 1);
  if (roll < 0.08) crack(ctx, x, y, h, 'rgba(70, 58, 44, 0.34)');
  else if (roll < 0.18) coil(x + 12 + h(2) * 8, y + 12 + h(3) * 8);
  else if (roll < 0.24) puddle(ctx, x + 14, y + 15, 7, h(12) - 0.5);
  else if (roll < 0.38) {
    turned(ctx, tx, ty, 0, () => word(ctx, `${pick(['A', 'B', 'C', 'D'], h(5))}${1 + Math.floor(h(6) * 9)}`, 13, 'rgba(255, 255, 255, 0.72)'));
  } else if (roll < 0.46) {
    // Rust bled out of whatever stood here.
    disc(ctx, x + 16, y + 16, 5.5, 'rgba(176, 92, 40, 0.18)');
    ctx.strokeStyle = 'rgba(160, 78, 34, 0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 9, y + 9, 13, 13);
  }
}

/** The cobbled closes: moss in the joints, a drain down the middle. */
export function paintLaneDetail(ctx: Ctx, tx: number, ty: number): void {
  const x = tx * TILE;
  const y = ty * TILE;
  const h = roller(tx, ty);
  for (let k = 0; k < 7; k++) disc(ctx, x + (h(1 + k) < 0.5 ? h(9 + k) * 5 : TILE - h(9 + k) * 5), y + h(17 + k) * TILE, 1.4, k % 2 ? '#7c9a4a' : '#5f8440');
  if (h(25) < 0.4) puddle(ctx, x + 14, y + 12 + h(26) * 9, 5, h(27) - 0.5);
  if (h(28) < 0.35) scatter(ctx, x, y, h, 5, LEAVES);
}
