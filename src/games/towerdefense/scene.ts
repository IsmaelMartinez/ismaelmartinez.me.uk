/**
 * Line Hold — the valley the board stands in. `paintValley` is the still part
 * (sky, hills, fields, river, town, the board's own ground), baked once into a
 * static layer; `drawValleyLife` is what moves in it (clouds, sails, water,
 * sheep, birds, smoke), all of it outside the board or flat on the river, so
 * it never competes with a marcher.
 *
 * Everything off the board is placed in the board's own tile coordinates,
 * just outside 0..GRID_W and 0..GRID_H, which is what makes it one landscape.
 */
import { hash01 as hash } from '../engine/canvas';
import { fillTile, forEachTileBackToFront, shadeColor } from '../engine/iso';
import { GRID_W, GRID_H, type TdMap } from './path';
import type { SpriteBox } from './sprites';
import { CANVAS_W, CANVAS_H, VIEW, line, oval, poly, project } from './view';

type G = CanvasRenderingContext2D;

/** Where the land meets the sky. */
const HORIZON = 62;
/** How far the board's near edges stand above the river. */
const BANK = 14;

function tilePath(g: G, corners: Array<[number, number]>) {
  g.beginPath();
  corners.forEach(([tx, ty], n) => {
    const p = project(tx, ty);
    if (n === 0) g.moveTo(p.x, p.y);
    else g.lineTo(p.x, p.y);
  });
  g.closePath();
}

// --- Plants and buildings -------------------------------------------------

function roundTree(g: G, x: number, y: number, r: number, seed: number, leaf = '#4fae3f') {
  oval(g, x + r * 0.35, y + 1, r * 1.05, r * 0.42, 'rgba(28, 74, 38, 0.35)');
  line(g, [x, y, x, y - r * 0.9], '#7a4d24', Math.max(1.4, r * 0.3));
  const dark = shadeColor(leaf, 0.72);
  const lit = shadeColor(leaf, 1.28);
  oval(g, x, y - r * 1.5, r, r * 0.95, dark);
  oval(g, x - r * 0.15, y - r * 1.62, r * 0.84, r * 0.78, leaf);
  oval(g, x - r * 0.36, y - r * 1.86, r * 0.48, r * 0.4, lit);
  for (let n = 0; n < 5; n++) {
    const a = hash(seed, n) * Math.PI * 2;
    oval(g, x + Math.cos(a) * r * 0.62, y - r * 1.5 + Math.sin(a) * r * 0.55, r * 0.2, r * 0.15, Math.sin(a) < 0 ? lit : dark);
  }
}

function pine(g: G, x: number, y: number, h: number, leaf = '#2f8a4a') {
  oval(g, x + h * 0.14, y + 1, h * 0.4, h * 0.16, 'rgba(28, 74, 38, 0.35)');
  line(g, [x, y, x, y - h * 0.3], '#7a4d24', Math.max(1.6, h * 0.1));
  for (let n = 0; n < 4; n++) {
    const base = y - h * (0.16 + n * 0.19);
    const w = h * (0.38 - n * 0.075);
    poly(g, [x - w, base, x - w * 0.4, base + w * 0.2, x + w * 0.4, base + w * 0.2, x + w, base, x, base - h * 0.34], shadeColor(leaf, 0.78 + n * 0.06));
    poly(g, [x - w, base, x - w * 0.3, base + w * 0.18, x, base - h * 0.34], shadeColor(leaf, 1.16 + n * 0.06));
  }
}

/** A gabled cottage on tile-aligned walls, lit on its south-west side. */
function cottage(g: G, tx: number, ty: number, w: number, d: number, wall: number, roof: number, tiles: string, plaster = '#fff3dc') {
  const a = project(tx, ty + d);
  const b = project(tx + w, ty + d);
  const c = project(tx + w, ty);
  const n = project(tx, ty);
  const ridge = wall + roof;
  const ra = { x: (a.x + n.x) / 2, y: (a.y + n.y) / 2 - ridge };
  const rb = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 - ridge };
  poly(g, [a.x - 2, a.y + 1, b.x, b.y + 3, c.x + 6, c.y + 2, c.x, c.y - 3], 'rgba(28, 60, 38, 0.3)');
  poly(g, [n.x, n.y - wall, c.x + 1, c.y - wall, rb.x, rb.y, ra.x, ra.y], shadeColor(tiles, 0.7));
  poly(g, [a.x, a.y, b.x, b.y, b.x, b.y - wall, a.x, a.y - wall], plaster);
  poly(g, [b.x, b.y, c.x, c.y, c.x, c.y - wall, rb.x, rb.y, b.x, b.y - wall], shadeColor(plaster, 0.8));
  poly(g, [a.x - 1.4, a.y - wall + 1.4, b.x - 0.6, b.y - wall + 1.8, rb.x, rb.y, ra.x - 0.8, ra.y], tiles);
  for (let k = 1; k < 3; k++) {
    const t = k / 3;
    line(g, [a.x + (ra.x - a.x) * t, a.y - wall + (ra.y - a.y + wall) * t, b.x + (rb.x - b.x) * t, b.y - wall + (rb.y - b.y + wall) * t], shadeColor(tiles, 0.82), 0.8);
  }
  line(g, [ra.x, ra.y, rb.x, rb.y], shadeColor(tiles, 1.3), 1.2);
  const at = (t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const door = at(0.3);
  g.fillStyle = '#7a4a22';
  g.fillRect(door.x - 1.3, door.y - wall * 0.62, 2.6, wall * 0.62);
  const pane = at(0.72);
  g.fillStyle = '#3f6f9f';
  g.fillRect(pane.x - 1.4, pane.y - wall * 0.75, 2.8, wall * 0.36);
  const gable = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 };
  g.fillRect(gable.x - 1, gable.y - wall * 0.9, 2, wall * 0.36);
}

function hedge(g: G, x0: number, y0: number, x1: number, y1: number, seed: number) {
  const a = project(x0, y0);
  const b = project(x1, y1);
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4);
  for (const [dy, color, r] of [[0.6, '#3a8a3a', 2.9], [-1, '#63bb4b', 2]] as const) {
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      oval(g, a.x + (b.x - a.x) * t + (hash(k, seed) - 0.5), a.y + (b.y - a.y) * t + dy, r + hash(k, seed + 1) * 0.8, r * 0.75, color);
    }
  }
}

type Crop = 'wheat' | 'rows' | 'plough' | 'lavender' | 'pasture' | 'poppies';
const CROPS: Record<Crop, [string, string, string]> = {
  wheat: ['#f3cf5a', '#d9a935', '#ffe690'],
  rows: ['#7cc653', '#4f9f3d', '#a6e271'],
  plough: ['#b9814f', '#95603a', '#d3a06b'],
  lavender: ['#a88be0', '#7d5fc4', '#cdb6f7'],
  pasture: ['#a2dc6a', '#8fce5b', '#bdec86'],
  poppies: ['#8fce58', '#e0492f', '#ff7a55']
};

function field(g: G, x0: number, y0: number, x1: number, y1: number, crop: Crop, seed: number) {
  const [base, dark, lit] = CROPS[crop];
  tilePath(g, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
  g.fillStyle = base;
  g.fill();
  if (crop === 'pasture' || crop === 'poppies') {
    for (let n = 0; n < (x1 - x0) * (y1 - y0) * 5; n++) {
      const p = project(x0 + hash(n, seed) * (x1 - x0), y0 + hash(n, seed + 1) * (y1 - y0));
      const s = crop === 'poppies' ? 1.8 : 1.4;
      oval(g, p.x, p.y, s, s * 0.7, hash(n, seed + 2) < 0.5 ? dark : lit);
    }
    return;
  }
  for (let v = y0 + 0.22; v < y1 - 0.05; v += 0.34) {
    const a = project(x0 + 0.1, v);
    const b = project(x1 - 0.1, v);
    line(g, [a.x, a.y, b.x, b.y], dark, 1.9);
    line(g, [a.x, a.y - 1.3, b.x, b.y - 1.3], lit, 1.1);
  }
}

/** The windmill's cap and the watermill's axle, shared with the moving sails. */
const WINDMILL = { x: 78, y: 122, hub: 34 };
const WATERMILL = project(8.9, 17.5);
const CHIMNEYS: Array<[number, number]> = [[52, 292], [742, 152], [667, 404]];

function windmill(g: G) {
  const { x, y, hub } = WINDMILL;
  oval(g, x + 7, y + 3, 24, 8, 'rgba(40, 96, 40, 0.35)');
  oval(g, x, y + 2, 22, 7, '#8fd05c');
  poly(g, [x - 11, y + 1, x - 6.4, y - hub, x + 6.4, y - hub, x + 11, y + 1, x + 5, y + 4, x - 5, y + 4], '#e9dcc0', '#8b7550', 0.8);
  poly(g, [x - 11, y + 1, x - 6.4, y - hub, x - 0.6, y - hub, x - 1.6, y + 4.4, x - 5, y + 4], '#fffaf0');
  poly(g, [x - 8.4, y - hub + 1, x - 5, y - hub - 8, x, y - hub - 11, x + 5, y - hub - 8, x + 8.4, y - hub + 1, x, y - hub + 3], '#d9503a', '#8f2f22', 0.8);
  poly(g, [x - 8.4, y - hub + 1, x - 5, y - hub - 8, x, y - hub - 11, x - 1, y - hub + 2.6], '#f07256');
  g.fillStyle = '#6b4322';
  g.fillRect(x - 6, y - 6, 4.6, 9);
  g.fillStyle = '#3f6f9f';
  g.fillRect(x + 2, y - 18, 3, 4);
  g.fillRect(x - 5, y - 23, 3, 4);
}

// --- The bake -------------------------------------------------------------

function paintSkyAndHills(g: G) {
  const sky = g.createLinearGradient(0, 0, 0, HORIZON);
  sky.addColorStop(0, '#4fb2f5');
  sky.addColorStop(1, '#d8f3ff');
  g.fillStyle = sky;
  g.fillRect(0, 0, CANVAS_W, HORIZON + 30);
  for (const [r, alpha] of [[40, 0.16], [28, 0.25], [18, 0.4]]) {
    g.globalAlpha = alpha;
    oval(g, 166, 22, r, r, '#fff6c9');
  }
  g.globalAlpha = 1;
  oval(g, 166, 22, 11, 11, '#fff3a6');
  // Snow-capped range, hazy with distance.
  const peaks: Array<[number, number, number]> = [[20, 30, 90], [92, 22, 100], [214, 26, 110], [330, 16, 130], [430, 24, 110], [540, 10, 150], [650, 20, 120], [742, 14, 120]];
  peaks.forEach(([x, top, w], n) => {
    poly(g, [x - w / 2, HORIZON + 14, x, top, x + w / 2, HORIZON + 14], n % 2 ? '#8fb4dd' : '#9cc0e4');
    poly(g, [x, top, x + w / 2, HORIZON + 14, x + w * 0.12, HORIZON + 14], '#7ba2d0');
    const s = (HORIZON + 14 - top) * 0.3;
    const e = (w / 2) * (s / (HORIZON + 14 - top));
    poly(g, [x - e, top + s, x, top, x + e, top + s, x + e * 0.4, top + s * 0.75, x, top + s * 1.2, x - e * 0.45, top + s * 0.7], '#ffffff');
  });
  // Three folds of hill, greener as they come nearer, with woods on them.
  for (const [base, amp, color, wood, salt] of [
    [54, 9, '#8fcfa0', '#6db58a', 1],
    [62, 8, '#7fca78', '#54a562', 2],
    [72, 7, '#8ad364', '#4a9e4c', 3]
  ] as const) {
    const ridge = (x: number) => base - amp * (0.5 + 0.5 * Math.sin(x * 0.013 * (1 + salt * 0.21) + salt * 2.1)) - amp * 0.4 * Math.sin(x * 0.035 + salt);
    g.beginPath();
    g.moveTo(0, CANVAS_H);
    for (let x = 0; x <= CANVAS_W; x += 8) g.lineTo(x, ridge(x));
    g.lineTo(CANVAS_W, CANVAS_H);
    g.closePath();
    g.fillStyle = color;
    g.fill();
    for (let n = 0; n < 90; n++) {
      const x = hash(n, salt * 17) * CANVAS_W;
      if (Math.sin(x * 0.05 + salt * 3) < 0.1) continue;
      const y = ridge(x) + 2 + hash(n, salt * 19) * 4;
      oval(g, x, y, 2.4 + salt * 0.5, 2 + salt * 0.4, wood);
      oval(g, x - 0.8, y - 0.9, 1.3 + salt * 0.2, 1, shadeColor(wood, 1.25));
    }
  }
}

function paintCountryside(g: G) {
  // The meadow everything stands on.
  g.beginPath();
  g.moveTo(0, 82);
  for (let x = 0; x <= CANVAS_W; x += 10) g.lineTo(x, 78 + Math.sin(x * 0.021) * 3);
  g.lineTo(CANVAS_W, CANVAS_H);
  g.lineTo(0, CANVAS_H);
  g.closePath();
  g.fillStyle = '#84cc57';
  g.fill();
  for (let n = 0; n < 420; n++) {
    const x = hash(n, 71) * CANVAS_W;
    const y = 84 + hash(n, 72) * (CANVAS_H - 84);
    g.globalAlpha = 0.5;
    oval(g, x, y, 6 + hash(n, 73) * 14, 2 + hash(n, 74) * 3, hash(n, 75) < 0.5 ? '#93d865' : '#75bd4c');
  }
  g.globalAlpha = 1;

  // North-east: patchwork, a lane, a village under its church.
  field(g, 3.2, -2.9, 8, -1, 'wheat', 100);
  field(g, 8.6, -3.6, 13.6, -1, 'pasture', 104);
  field(g, 14.2, -3.6, 18.4, -1, 'lavender', 108);
  field(g, 19, -3.4, 23.6, -1, 'rows', 112);
  field(g, 6, -5.6, 10.6, -4.2, 'plough', 116);
  field(g, 11.2, -6.8, 14.8, -4.4, 'rows', 120);
  field(g, 10, -9.2, 14, -7.4, 'wheat', 124);
  hedge(g, 3, -0.75, 23.8, -0.75, 130);
  hedge(g, 8.3, -3.7, 8.3, -1, 131);
  hedge(g, 13.9, -3.8, 13.9, -1, 132);
  hedge(g, 18.7, -3.8, 18.7, -1, 133);
  hedge(g, 5.6, -3.9, 19, -3.9, 134);
  const lane = [[24.5, -0.2], [20, -4.6], [15.6, -4.2], [13, -9.8]].map(([x, y]) => project(x, y));
  g.lineJoin = 'round';
  line(g, lane.flatMap(p => [p.x, p.y]), '#d9b67e', 5);
  line(g, lane.flatMap(p => [p.x, p.y]), '#f2dbab', 2.6);
  for (let n = 0; n < 9; n++) {
    const p = project(15.4 + (n % 3) * 1.1, -8.6 + Math.floor(n / 3) * 1);
    roundTree(g, p.x, p.y, 4.6, 140 + n, n % 2 ? '#5cb546' : '#6fc24b');
  }
  cottage(g, 16.4, -5.9, 1.2, 0.8, 8, 7, '#e0563c');
  cottage(g, 18.4, -6.6, 1.3, 0.8, 8, 7, '#c9472f', '#ffe9c4');
  cottage(g, 17.6, -5.2, 1.1, 0.8, 8, 7, '#e8734a', '#f3f7ff');
  // Church: a nave and a spire.
  cottage(g, 14.9, -6.2, 1.5, 0.8, 9, 8, '#5b7fb8', '#fffaf0');
  const spire = project(16.4, -5.7);
  poly(g, [spire.x - 4, spire.y, spire.x - 4, spire.y - 20, spire.x, spire.y - 19, spire.x + 4, spire.y - 20, spire.x + 4, spire.y], '#f4e9d4');
  poly(g, [spire.x - 5, spire.y - 19.6, spire.x, spire.y - 36, spire.x + 5, spire.y - 19.6, spire.x, spire.y - 17.6], '#4a6ca8');
  poly(g, [spire.x - 5, spire.y - 19.6, spire.x, spire.y - 36, spire.x, spire.y - 17.6], '#7197d6');
  oval(g, spire.x, spire.y - 13, 1.8, 1.8, '#ffd83d');
  // Hay bales on the stubble.
  for (const [tx, ty] of [[4.4, -2.2], [6, -1.7], [7, -2.5]]) {
    const p = project(tx, ty);
    oval(g, p.x + 2, p.y + 1, 5, 2, 'rgba(120, 80, 20, 0.35)');
    oval(g, p.x, p.y - 2, 4.4, 3.4, '#d79f34');
    oval(g, p.x - 1, p.y - 2.4, 3, 2.6, '#ffe08a');
    oval(g, p.x - 1, p.y - 2.4, 1.3, 1.1, '#d79f34');
  }

  // North-west: the windmill's farm, and the ground the portal has soured.
  field(g, -3.4, 4.6, -0.8, 7.4, 'wheat', 150);
  field(g, -4.4, 8.2, -0.8, 10.4, 'poppies', 154);
  field(g, -2.8, 11, -0.8, 13.8, 'rows', 158);
  hedge(g, -3.6, 7.8, -0.7, 7.8, 160);
  hedge(g, -3.6, 10.7, -0.7, 10.7, 161);
  windmill(g);
  for (const [x, y, r, s] of [[26, 124, 7, 1], [40, 134, 6, 2], [14, 142, 8, 3], [118, 96, 5, 4], [132, 92, 5, 5], [44, 100, 5, 6], [150, 110, 6, 7]]) roundTree(g, x, y, r, 170 + s);
  const rift = project(0, 2.4);
  for (const [rx, ry, color] of [[46, 20, '#9bbf62'], [36, 15, '#8d9c6a'], [26, 10, '#8a7a86']] as const) oval(g, rift.x - 8, rift.y - 4, rx, ry, color);
  for (const [dx, dy, k] of [[-40, 2, 1], [-28, -12, -1], [12, -20, 1]]) {
    const x = rift.x + dx;
    const y = rift.y + dy;
    line(g, [x, y, x + k, y - 9, x + k * 4, y - 16], '#5b4872', 2);
    line(g, [x + k, y - 8, x - k * 5, y - 14], '#5b4872', 1.4);
    line(g, [x + k * 2, y - 11, x + k * 7, y - 13], '#5b4872', 1.1);
  }

  // South-west, over the river.
  field(g, 5.2, 19, 9.4, 22.4, 'wheat', 180);
  field(g, 10, 19, 14, 22.6, 'rows', 184);
  field(g, 14.6, 18.9, 19, 21.4, 'pasture', 188);
  hedge(g, 4.6, 18.6, 20, 18.6, 190);
  hedge(g, 9.7, 19, 9.7, 24, 191);
  hedge(g, 14.3, 19, 14.3, 24, 192);
}

function paintRiver(g: G) {
  // One water course: along the front of the board, then up its right side.
  const shore = (inset: number): Array<[number, number]> => [
    [-7, GRID_H + 0.3], [GRID_W + 0.3, GRID_H + 0.3], [GRID_W + 0.3, -8],
    [GRID_W + 2.2 - inset, -8], [GRID_W + 2.2 - inset, 15.4 - inset], [GRID_W + 0.8 - inset, 17.2 - inset], [-7, 17.4 - inset]
  ];
  tilePath(g, shore(-0.28));
  g.fillStyle = '#f0dca4';
  g.fill();
  tilePath(g, shore(0));
  const water = g.createLinearGradient(0, 200, 300, CANVAS_H + 60);
  water.addColorStop(0, '#5fd0f7');
  water.addColorStop(1, '#2b9be6');
  g.fillStyle = water;
  g.fill();
  tilePath(g, shore(0.45));
  g.fillStyle = 'rgba(24, 120, 205, 0.35)';
  g.fill();
  g.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  g.lineWidth = 1.4;
  tilePath(g, shore(0.08));
  g.stroke();
  // Reeds and pads along the far shore.
  for (let n = 0; n < 46; n++) {
    const p = project(3.4 + n * 0.46 + hash(n, 200) * 0.3, 17.35 + hash(n, 201) * 0.25);
    if (hash(n, 202) < 0.45) {
      for (let b = -1; b <= 1; b++) line(g, [p.x + b * 1.6, p.y, p.x + b * 2.4, p.y - 6 - hash(n, 203 + b) * 5], b ? '#4c9b3a' : '#79c653', 1.2);
      if (hash(n, 206) < 0.5) line(g, [p.x, p.y - 9, p.x, p.y - 12], '#8a5527', 2);
    } else if (hash(n, 207) < 0.4) {
      oval(g, p.x + 5, p.y - 5, 3.4, 1.7, '#5fbf4d');
      oval(g, p.x + 5, p.y - 6, 1.3, 1, '#ffb3d1');
    }
  }
}

function paintTown(g: G) {
  // The town the keep guards, over the moat bridge.
  tilePath(g, [[GRID_W + 2.7, 9.8], [GRID_W + 9, 9.8], [GRID_W + 9, 11.3], [GRID_W + 2.7, 11.3]]);
  g.fillStyle = '#ecd6a6';
  g.fill();
  const a = project(GRID_W - 0.05, 10.05);
  const b = project(GRID_W + 2.7, 10.05);
  const c = project(GRID_W + 2.7, 10.95);
  const d = project(GRID_W - 0.05, 10.95);
  for (const t of [0.36, 0.72]) {
    const px = d.x + (c.x - d.x) * t;
    const py = d.y + (c.y - d.y) * t;
    poly(g, [px - 4, py - 2, px + 4, py + 2, px + 4, py + 13, px - 4, py + 9], '#a98f62');
  }
  poly(g, [a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y], '#f3e2bb', '#9c8152', 1);
  poly(g, [d.x, d.y, c.x, c.y, c.x, c.y + 4, d.x, d.y + 4], '#c2a874');
  for (const [p, q] of [[a, b], [d, c]]) {
    line(g, [p.x, p.y - 4, q.x, q.y - 4], '#fff6e0', 2.4);
    for (let k = 0; k <= 5; k++) line(g, [p.x + (q.x - p.x) * k / 5, p.y + (q.y - p.y) * k / 5, p.x + (q.x - p.x) * k / 5, p.y + (q.y - p.y) * k / 5 - 4], '#d8c290', 1.6);
  }
  const homes: Array<[number, number, number, string, string]> = [
    [27.4, 3.4, 1.2, '#e0563c', '#fff3dc'],
    [29.2, 4.6, 1.2, '#e8734a', '#ffe9c4'],
    [27.3, 5.6, 1.3, '#c9472f', '#fff3dc'],
    [29.4, 6.6, 1.2, '#5b7fb8', '#fffaf0'],
    [27.4, 7.8, 1.3, '#e8734a', '#f3f7ff'],
    [29.6, 8.6, 1.3, '#e0563c', '#ffe9c4'],
    [27.2, 11.8, 1.3, '#e0563c', '#fff3dc'],
    [29.2, 11.6, 1.2, '#c9472f', '#f3f7ff'],
    [27.4, 13.6, 1.2, '#e8734a', '#ffe9c4'],
    [25.6, 16.2, 1.2, '#c9472f', '#fff3dc']
  ];
  for (const [x, y, w, tiles, wall] of homes) cottage(g, x, y, w, 0.95, 10, 9, tiles, wall);
  for (const [x, y, r] of [[26.9, 9.2, 5], [28.8, 7.8, 5], [26.8, 13, 5], [29, 13.4, 6], [27, 4.8, 4.6], [24.6, 17.8, 6]]) {
    const p = project(x, y);
    roundTree(g, p.x, p.y, r, x * 10);
  }
}

function paintFarBank(g: G) {
  for (const [tx, ty, r] of [[4.2, 18.2, 6], [5.4, 18.4, 5], [12.4, 18.3, 6], [13.4, 18.4, 4.6], [16.8, 18.2, 6], [18.4, 18.4, 5], [20.4, 18, 6], [21.6, 18.4, 5]]) {
    const p = project(tx, ty);
    roundTree(g, p.x, p.y, r, tx * 7);
  }
  cottage(g, 6.6, 17.7, 2, 1.1, 13, 10, '#b86a3c', '#fff3dc');
  const m = WATERMILL;
  poly(g, [m.x - 12, m.y - 8, m.x + 4, m.y - 2, m.x + 4, m.y + 1, m.x - 12, m.y - 5], '#8a5a2c');
  const jetty = [project(15, 17.6), project(15.5, 17.6), project(15.5, 16.4), project(15, 16.4)];
  poly(g, jetty.flatMap(p => [p.x, p.y]), '#c99455', '#7a4d22', 1);
  for (const p of jetty.slice(2)) line(g, [p.x, p.y, p.x, p.y + 6], '#7a4d22', 1.8);
}

/** Pale sandstone round the road, so its edge is a line and not a gradient. */
function kerb(g: G, x: number, y: number, side: 'n' | 'e' | 's' | 'w', salt: number) {
  const ends: Record<string, [number, number, number, number]> = {
    n: [x, y, x + 1, y], s: [x, y + 1, x + 1, y + 1], w: [x, y, x, y + 1], e: [x + 1, y, x + 1, y + 1]
  };
  const [x0, y0, x1, y1] = ends[side];
  const a = project(x0, y0);
  const b = project(x1, y1);
  // The far sides fall into shadow, the near ones catch the sun.
  const near = side === 's' || side === 'e';
  line(g, [a.x, a.y + (near ? 1 : 0), b.x, b.y + (near ? 1 : 0)], near ? '#8a6a3c' : '#a27f4a', 3);
  for (let k = 0; k < 4; k++) {
    const t = (k + 0.5) / 4;
    oval(g, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - 0.8, 2.6, 1.7, shadeColor('#efe3cb', 0.88 + hash(k, salt) * 0.16));
  }
}

function paintBoard(g: G, map: TdMap) {
  // The terrace edge: turf over earth and stone, dropping to the water.
  const w = project(0, GRID_H);
  const s = project(GRID_W, GRID_H);
  const e = project(GRID_W, 0);
  poly(g, [w.x, w.y, s.x, s.y, s.x, s.y + BANK, w.x, w.y + BANK], '#c08a54');
  poly(g, [s.x, s.y, e.x, e.y, e.x, e.y + BANK, s.x, s.y + BANK], '#8f623a');
  for (const [p, q, lit, dark, salt] of [[w, s, '#dcab74', '#9b6b3e', 300], [s, e, '#a9774a', '#6f4a2b', 320]] as const) {
    line(g, [p.x, p.y + BANK * 0.6, q.x, q.y + BANK * 0.6], dark, 1);
    for (let n = 0; n < 60; n++) {
      const t = hash(n, salt);
      const x = p.x + (q.x - p.x) * t;
      const y = p.y + (q.y - p.y) * t + 5 + hash(n, salt + 1) * 7;
      oval(g, x, y, 2 + hash(n, salt + 2) * 2.4, 1.4 + hash(n, salt + 3) * 1.2, hash(n, salt + 4) < 0.5 ? lit : dark);
    }
    for (let n = 0; n < 90; n++) {
      const t = n / 89;
      const x = p.x + (q.x - p.x) * t;
      const y = p.y + (q.y - p.y) * t;
      oval(g, x, y + 1.6, 3.2, 2.2 + hash(n, salt + 5) * 2.4, p === w ? '#5aa83c' : '#47902f');
    }
  }

  // The three grounds a player has to tell apart: mown lawn takes a tower,
  // long dark meadow does not, and the road is pale sand.
  forEachTileBackToFront(GRID_W, GRID_H, (x, y, i) => {
    if (map.path[i]) fillTile(g, VIEW, x, y, hash(i, 1) < 0.5 ? '#ecd09a' : '#e6c78d');
    else if (map.buildable[i]) fillTile(g, VIEW, x, y, (x + y) % 2 === 0 ? '#a4e06c' : '#93d45c');
    else fillTile(g, VIEW, x, y, shadeColor('#4c9a3c', 0.95 + hash(i, 2) * 0.12));
  });

  // Wheel ruts down the middle of the road.
  for (const [dx, dy] of [[-4, 0], [4, 0]]) {
    const pts = map.route.flatMap(t => {
      const c = project((t % GRID_W) + 0.5, Math.floor(t / GRID_W) + 0.5);
      return [c.x + dx, c.y + dy];
    });
    g.lineJoin = 'round';
    line(g, pts, 'rgba(176, 132, 72, 0.45)', 2);
  }

  const lawn = (x: number, y: number) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H && map.buildable[y * GRID_W + x];
  const road = (x: number, y: number) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H && map.path[y * GRID_W + x];
  forEachTileBackToFront(GRID_W, GRID_H, (x, y, i) => {
    const c = project(x + 0.5, y + 0.5);
    if (map.path[i]) {
      for (let p = 0; p < 6; p++) {
        const u = x + 0.14 + hash(i, 20 + p) * 0.72;
        const v = y + 0.14 + hash(i, 30 + p) * 0.72;
        const at = project(u, v);
        oval(g, at.x, at.y + 0.6, 2.5, 1.5, '#c39c60');
        oval(g, at.x, at.y, 2.3, 1.3, shadeColor('#f6e6c4', 0.9 + hash(i, 40 + p) * 0.12));
      }
      if (!road(x, y - 1)) kerb(g, x, y, 'n', i);
      if (!road(x - 1, y) && i !== map.spawn) kerb(g, x, y, 'w', i + 1);
      if (!road(x + 1, y) && i !== map.goal) kerb(g, x, y, 'e', i + 2);
      if (!road(x, y + 1)) kerb(g, x, y, 's', i + 3);
      return;
    }
    if (map.buildable[i]) {
      // Kept low and sparse: a lawn square has to look free.
      if (hash(i, 7) < 0.3) {
        const gx = c.x + (hash(i, 8) - 0.5) * 18;
        const gy = c.y + (hash(i, 9) - 0.5) * 8;
        for (let b = -1; b <= 1; b++) line(g, [gx + b * 1.5, gy + 1.5, gx + b * 2.3, gy - 2], '#74b946', 1);
      }
      if (hash(i, 10) < 0.2) {
        for (let f = 0; f < 3; f++) {
          const fx = c.x + (hash(i, 15 + f) - 0.5) * 20;
          const fy = c.y + (hash(i, 18 + f) - 0.5) * 8;
          oval(g, fx, fy, 1.4, 1, '#ffffff');
          oval(g, fx, fy, 0.6, 0.5, '#ffc93d');
        }
      }
      return;
    }
    // Long grass, thick enough to read as "not here".
    for (let b = 0; b < 16; b++) {
      const at = project(x + hash(i, 50 + b), y + hash(i, 70 + b));
      const lean = (hash(i, 90 + b) - 0.5) * 3;
      line(g, [at.x, at.y, at.x + lean, at.y - 4 - hash(i, 95 + b) * 3], b % 3 === 0 ? '#86cf5a' : b % 3 === 1 ? '#3a812f' : '#61b04a', 1.1);
    }
    if (hash(i, 11) < 0.55) {
      const tone = ['#ff6f91', '#ffd23f', '#b58cff', '#ffffff'][Math.floor(hash(i, 12) * 4)];
      for (let f = 0; f < 4; f++) {
        const at = project(x + 0.15 + hash(i, 13 + f) * 0.7, y + 0.15 + hash(i, 113 + f) * 0.7);
        oval(g, at.x, at.y - 5, 1.5, 1.2, tone);
      }
    }
  });

  // A rope on white posts where the lawn stops, so the edge of the building
  // ground is drawn and not inferred from two greens.
  const rope = (x0: number, y0: number, x1: number, y1: number) => {
    const a = project(x0, y0);
    const b = project(x1, y1);
    g.beginPath();
    g.moveTo(a.x, a.y - 4);
    g.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - 1.6, b.x, b.y - 4);
    g.strokeStyle = '#b98a4c';
    g.lineWidth = 1.2;
    g.stroke();
    for (const p of [a, b]) {
      line(g, [p.x, p.y + 0.6, p.x, p.y - 5], '#8f7442', 2.6);
      line(g, [p.x - 0.4, p.y, p.x - 0.4, p.y - 5], '#fffaf0', 1.5);
    }
  };
  forEachTileBackToFront(GRID_W, GRID_H, (x, y, i) => {
    if (!map.buildable[i]) return;
    if (x + 1 < GRID_W && !lawn(x + 1, y) && !road(x + 1, y)) rope(x + 1, y, x + 1, y + 1);
    if (x > 0 && !lawn(x - 1, y) && !road(x - 1, y)) rope(x, y, x, y + 1);
    if (y + 1 < GRID_H && !lawn(x, y + 1) && !road(x, y + 1)) rope(x, y + 1, x + 1, y + 1);
    if (y > 0 && !lawn(x, y - 1) && !road(x, y - 1)) rope(x, y, x + 1, y);
  });
}

/** The drystone wall along the two far edges, behind everything on the board. */
function paintWall(g: G, map: TdMap) {
  const run = (x0: number, y0: number, x1: number, y1: number, salt: number) => {
    const a = project(x0, y0);
    const b = project(x1, y1);
    poly(g, [a.x, a.y, b.x, b.y, b.x, b.y - 6, a.x, a.y - 6], '#a79a86', '#7d705c', 0.8);
    const n = Math.round(Math.abs(b.x - a.x) / 5);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      oval(g, x, y - 1.8, 2.5, 1.6, shadeColor('#cfc3ae', 0.86 + hash(k, salt) * 0.2));
      oval(g, x + 2.2, y - 4.2, 2.5, 1.6, shadeColor('#ded3bf', 0.9 + hash(k, salt + 1) * 0.16));
      oval(g, x, y - 6.6, 2.7, 1.5, shadeColor('#f0e7d6', 0.92 + hash(k, salt + 2) * 0.1));
    }
  };
  run(0, 0, GRID_W, 0, 400);
  const gate = Math.floor(map.spawn / GRID_W);
  run(0, 0, 0, gate - 0.4, 410);
  run(0, gate + 1.4, 0, GRID_H, 420);
}

export function paintValley(g: G, map: TdMap): void {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  paintSkyAndHills(g);
  paintCountryside(g);
  paintRiver(g);
  paintFarBank(g);
  paintTown(g);
  paintWall(g, map);
  g.lineCap = 'butt';
  paintBoard(g, map);
}

// --- Scenery on the board -------------------------------------------------

export interface Scenery {
  kind: 'pine' | 'tree' | 'bush' | 'rock' | 'stump';
  v: number;
}

export const SCENERY_BOX: SpriteBox = { w: 44, h: 52, ax: 22, ay: 44 };

/** Trees and rocks only stand beyond tower reach, so the lawn stays clear. */
export function placeScenery(map: TdMap): Map<number, Scenery> {
  const scenery = new Map<number, Scenery>();
  for (let i = 0; i < map.path.length; i++) {
    if (map.path[i] || map.buildable[i]) continue;
    const r = hash(i, 3);
    const v = hash(i, 4);
    if (r < 0.15) scenery.set(i, { kind: 'pine', v });
    else if (r < 0.28) scenery.set(i, { kind: 'tree', v });
    else if (r < 0.38) scenery.set(i, { kind: 'bush', v });
    else if (r < 0.45) scenery.set(i, { kind: 'rock', v });
    else if (r < 0.48) scenery.set(i, { kind: 'stump', v });
  }
  return scenery;
}

export function paintScenery(g: G, item: Scenery, seed: number): void {
  const { kind, v } = item;
  if (kind === 'pine') pine(g, 0, 0, 27 + v * 9, v < 0.5 ? '#2f8a4a' : '#3a9a55');
  else if (kind === 'tree') {
    roundTree(g, 0, 0, 8.4 + v * 2.4, seed, v < 0.3 ? '#e59a3a' : '#55b344');
    if (v > 0.6) for (let n = 0; n < 5; n++) oval(g, (hash(n, seed) - 0.5) * 13, -14 + (hash(n, seed + 1) - 0.5) * 10, 1.4, 1.4, '#ef4444');
  } else if (kind === 'bush') {
    oval(g, 2, 1, 10, 3.6, 'rgba(28, 74, 38, 0.35)');
    oval(g, -4, -4, 6, 5, '#3f9a3c');
    oval(g, 4.4, -3.4, 5.4, 4.4, '#37892f');
    oval(g, 0, -6, 5.4, 4.4, '#5ab84a');
    oval(g, -2.6, -7, 3, 2, '#8bdd66');
    for (let n = 0; n < 6; n++) oval(g, (hash(n, seed) - 0.5) * 15, -5 + (hash(n, seed + 1) - 0.5) * 6, 1.3, 1.3, v < 0.5 ? '#ff5d7a' : '#fff3b0');
  } else if (kind === 'rock') {
    oval(g, 2, 1, 10, 3.6, 'rgba(28, 74, 38, 0.35)');
    poly(g, [-8, 0, -9, -5, -4, -10 - v * 3, 2, -9, 4, -3, 3, 2], '#b9c0cc');
    poly(g, [2, -9, 7, -6, 9, -1, 3, 2, 4, -3], '#8089a0');
    poly(g, [-9, -5, -4, -10 - v * 3, 2, -9, -2, -6], '#e6eaf1');
    oval(g, -5, 0, 4, 1.6, '#6aa84a');
  } else {
    oval(g, 1, 1, 8, 3.4, 'rgba(28, 74, 38, 0.35)');
    poly(g, [-6, 1, -5, -6, 5, -6, 6, 1, 0, 3], '#8a5a2c');
    oval(g, 0, -6, 5.2, 2.6, '#e8c48a');
    oval(g, 0, -6, 3, 1.4, '#c99a58');
    oval(g, 6.4, 0, 2.4, 1.6, '#ef4444');
    oval(g, 5.8, -0.4, 0.6, 0.4, '#ffffff');
  }
}

// --- What moves -----------------------------------------------------------

export const CLOUD_BOX: SpriteBox = { w: 90, h: 34, ax: 45, ay: 24 };

export function paintCloud(g: G, seed: number): void {
  for (const [dy, color, k] of [[1.8, '#bcdcf2', 1], [0, '#ffffff', 0.94]] as const) {
    for (let n = 0; n < 7; n++) {
      const x = (n - 3) * 9 + (hash(n, seed) - 0.5) * 5;
      const r = (6 + hash(n, seed + 1) * 6) * (1 - Math.abs(n - 3) * 0.13) * k;
      oval(g, x, dy - r * 0.45, r * 1.25, r * 0.85, color);
    }
  }
}

const SHEEP: Array<[number, number]> = [[9.6, -2.8], [11.3, -1.7], [12.6, -3], [10.6, -2.1], [16, 19.8], [17.4, 20.3], [18, 19.4]];

export function drawValleyLife(ctx: G, t: number): void {
  // Windmill sails.
  const { x: mx, y: my, hub } = WINDMILL;
  const hy = my - hub - 3;
  for (let n = 0; n < 4; n++) {
    const a = t * 0.7 + (n * Math.PI) / 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const at = (r: number, o: number): [number, number] => [mx + c * r - s * o, hy + s * r + c * o];
    poly(ctx, [...at(5, 0), ...at(26, 0), ...at(26, 6.4), ...at(6, 5)], '#fffaf0', '#a8875a', 0.9);
    line(ctx, [...at(11, 0), ...at(11, 5.4), ...at(16, 5.6), ...at(16, 0), ...at(21, 0), ...at(21, 6)], '#c9ab7c', 0.7);
    line(ctx, [...at(0, 0), ...at(27, 0)], '#7a4d22', 1.6);
  }
  oval(ctx, mx, hy, 2.2, 2.2, '#7a4d22');

  // Water: glints that slide downstream.
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let n = 0; n < 26; n++) {
    const u = (hash(n, 500) + t * 0.012) % 1;
    const p = project(-1 + u * 25.4, 15.1 + hash(n, 501) * 2);
    const w = 3 + 3 * Math.sin(t * 1.6 + n * 1.7);
    if (w > 1) {
      ctx.moveTo(p.x - w, p.y - w * 0.5);
      ctx.lineTo(p.x + w, p.y + w * 0.5);
    }
  }
  for (let n = 0; n < 12; n++) {
    const u = (hash(n, 510) + t * 0.012) % 1;
    const p = project(24.95 + hash(n, 511), 15 - u * 16);
    const w = 2 + 2 * Math.sin(t * 1.6 + n * 2.3);
    if (w > 0.8) {
      ctx.moveTo(p.x - w, p.y + w * 0.5);
      ctx.lineTo(p.x + w, p.y - w * 0.5);
    }
  }
  ctx.stroke();

  // The watermill's wheel, edge-on to the current.
  const { x: wx, y: wy } = WATERMILL;
  ctx.strokeStyle = '#7a4a22';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(wx, wy - 6, 8.6, 11, 0, 0, Math.PI * 2);
  for (let n = 0; n < 8; n++) {
    const a = t * 0.9 + (n * Math.PI) / 4;
    ctx.moveTo(wx, wy - 6);
    ctx.lineTo(wx + Math.cos(a) * 10, wy - 6 + Math.sin(a) * 12.6);
  }
  ctx.stroke();
  oval(ctx, wx, wy - 6, 2, 2, '#d8a05c');
  oval(ctx, wx + 2, wy + 5.6, 10 + Math.sin(t * 5), 2.6, 'rgba(255, 255, 255, 0.75)');

  // A rowing boat on its mooring and a family of ducks.
  const boat = project(14.2, 16.3);
  const by = boat.y + Math.sin(t * 1.3) * 0.8;
  poly(ctx, [boat.x - 11, by - 5, boat.x + 9, by + 2.6, boat.x + 7, by + 6, boat.x - 6, by + 3], '#c2532f', '#5f2616', 1);
  poly(ctx, [boat.x - 9.4, by - 4.6, boat.x - 1, by - 5.4, boat.x + 9, by + 2.6], '#f0b673', '#5f2616', 0.8);
  for (let n = 0; n < 4; n++) {
    const dir = Math.cos(t * 0.13) >= 0 ? 1 : -1;
    const p = project(19.6 + Math.sin(t * 0.13) * 1.4 - n * 0.5 * dir, 15.9 + (n % 2) * 0.12);
    const k = n === 0 ? 1.35 : 0.85;
    const y = p.y + Math.sin(t * 2 + n) * 0.5;
    oval(ctx, p.x, y, 4 * k, 2.2 * k, n === 0 ? '#ffffff' : '#ffe27a');
    oval(ctx, p.x + dir * 3 * k, y - 2.6 * k, 1.8 * k, 1.7 * k, n === 0 ? '#2f9e57' : '#ffe27a');
    oval(ctx, p.x + dir * 5 * k, y - 2.3 * k, 1.2 * k, 0.7 * k, '#f59e0b');
  }

  // Sheep: they graze, look up, and shuffle a step.
  SHEEP.forEach(([tx, ty], n) => {
    const p = project(tx + Math.sin(t * 0.11 + n * 2) * 0.25, ty);
    const dir = Math.cos(t * 0.11 + n * 2) >= 0 ? 1 : -1;
    const down = Math.sin(t * 0.5 + n * 1.9) > -0.2 ? 2.4 : 0;
    line(ctx, [p.x - 2, p.y, p.x - 2, p.y + 2.6], '#3b3346', 1);
    line(ctx, [p.x + 2, p.y, p.x + 2, p.y + 2.6], '#3b3346', 1);
    oval(ctx, p.x, p.y - 1.6, 4.4, 3, '#d5dbe6');
    oval(ctx, p.x - 0.4, p.y - 2.2, 3.8, 2.4, '#ffffff');
    oval(ctx, p.x + dir * 4.4, p.y - 2.8 + down, 1.6, 1.4, '#3b3346');
  });

  // Chimney smoke.
  ctx.fillStyle = '#ffffff';
  for (let c = 0; c < CHIMNEYS.length; c++) {
    const [x, y] = CHIMNEYS[c];
    for (let n = 0; n < 4; n++) {
      const f = (t * 0.18 + n / 4 + c * 0.3) % 1;
      ctx.globalAlpha = (1 - f) * 0.7;
      const r = 1.4 + f * 3.4;
      oval(ctx, x + f * 9 + Math.sin(f * 6 + c), y - f * 20, r, r * 0.8, '#ffffff');
    }
  }
  ctx.globalAlpha = 1;

  // Birds over the hills.
  ctx.strokeStyle = '#38507a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let n = 0; n < 6; n++) {
    const x = ((t * 11 + n * 11 + (n % 2) * 6 + (n > 3 ? 330 : 0)) % (CANVAS_W + 80)) - 40;
    const y = 26 + (n % 3) * 5 + Math.sin(t * 0.4 + n) * 3 + (n > 3 ? -6 : 0);
    const flap = Math.sin(t * 7 + n * 1.3) * 2;
    ctx.moveTo(x - 4, y - flap);
    ctx.quadraticCurveTo(x - 1.6, y - 1.6, x, y);
    ctx.quadraticCurveTo(x + 1.6, y - 1.6, x + 4, y - flap);
  }
  ctx.stroke();
}
