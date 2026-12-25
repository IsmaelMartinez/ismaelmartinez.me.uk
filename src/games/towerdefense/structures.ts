/**
 * Line Hold — everything built: the three towers at their three levels, the
 * portal the horde marches out of, and the keep it marches on.
 *
 * Each tower has its own outline, so the kind reads before the colour does:
 * the bolt is a tall thin coil with a gold orb, the blast a squat wide bastion
 * with a cannon, the frost a cluster of ice with no masonry at all. A level
 * changes that outline (taller, more parts), it does not only add a pip.
 *
 * The `paint*` functions draw the still parts with (0, 0) at the centre of the
 * tile on the ground, and are baked through sprites.ts; the `draw*` functions
 * draw what moves, straight onto the frame.
 */
import { hash01 as hash } from '../engine/canvas';
import type { TowerKind } from './towers';
import type { SpriteBox } from './sprites';
import { line, oval, poly } from './view';

export const TOWER_BOX: SpriteBox = { w: 60, h: 84, ax: 30, ay: 68 };
export const KEEP_BOX: SpriteBox = { w: 96, h: 112, ax: 48, ay: 92 };
export const PORTAL_BOX: SpriteBox = { w: 76, h: 76, ax: 38, ay: 62 };

/** Height of the point each tower fires from, by level. */
const MUZZLE: Record<TowerKind, [number, number, number]> = {
  bolt: [31, 39, 49],
  blast: [15, 21, 27],
  frost: [25, 34, 44]
};
/** Radius of the bolt tower's orb, by level. */
const ORB = [5.2, 6.4, 7.6];
export const muzzleHeight = (kind: TowerKind, level: number) => MUZZLE[kind][level - 1];

function column(g: CanvasRenderingContext2D, x: number, y: number, rx: number, h: number, lit: string, mid: string, dark: string, top: string) {
  const ry = rx * 0.5;
  const shade = g.createLinearGradient(x - rx, 0, x + rx, 0);
  shade.addColorStop(0, lit);
  shade.addColorStop(0.45, mid);
  shade.addColorStop(1, dark);
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI);
  g.lineTo(x - rx, y - h);
  g.ellipse(x, y - h, rx, ry, 0, Math.PI, 0, true);
  g.lineTo(x + rx, y);
  g.closePath();
  g.fillStyle = shade;
  g.fill();
  oval(g, x, y - h, rx, ry, top);
}

function cone(g: CanvasRenderingContext2D, x: number, y: number, rx: number, h: number, lit: string, dark: string) {
  const ry = rx * 0.45;
  poly(g, [x - rx, y, x, y - h, x + rx, y, x, y + ry], dark);
  poly(g, [x - rx, y, x, y - h, x - rx * 0.05, y + ry, x - rx * 0.6, y + ry * 0.7], lit);
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI);
  g.closePath();
  g.fillStyle = dark;
  g.fill();
}

/** Mortar courses round a column's near side. */
function courses(g: CanvasRenderingContext2D, x: number, y: number, rx: number, h: number, step: number, color: string) {
  g.strokeStyle = color;
  g.lineWidth = 0.8;
  g.beginPath();
  let row = 0;
  for (let z = step; z < h; z += step, row++) {
    g.moveTo(x + rx, y - z);
    g.ellipse(x, y - z, rx, rx * 0.5, 0, 0, Math.PI);
    for (let j = 0; j < 4; j++) {
      const a = Math.PI * (0.16 + j * 0.23 + (row % 2) * 0.1);
      const jx = x + Math.cos(a) * rx;
      const jy = y - z + Math.sin(a) * rx * 0.5;
      g.moveTo(jx, jy);
      g.lineTo(jx, jy + step);
    }
  }
  g.stroke();
}

function merlons(g: CanvasRenderingContext2D, x: number, y: number, rx: number, lit: string, dark: string, size: number) {
  for (let m = 0; m < 9; m++) {
    const a = Math.PI * 2 * (m / 9) + 0.2;
    // The far half first, so the near merlons stand in front of it.
    if (Math.sin(a) > 0) continue;
    g.fillStyle = dark;
    g.fillRect(x + Math.cos(a) * rx - size / 2, y + Math.sin(a) * rx * 0.5 - size, size, size);
  }
  for (let m = 0; m < 9; m++) {
    const a = Math.PI * 2 * (m / 9) + 0.2;
    if (Math.sin(a) <= 0) continue;
    g.fillStyle = Math.cos(a) < 0.3 ? lit : dark;
    g.fillRect(x + Math.cos(a) * rx - size / 2, y + Math.sin(a) * rx * 0.5 - size, size, size + 1);
  }
}

function stars(g: CanvasRenderingContext2D, y: number, level: number) {
  for (let n = 0; n < level; n++) {
    const x = (n - (level - 1) / 2) * 6.4;
    const cy = y - Math.abs(n - (level - 1) / 2) * 0.8;
    poly(g, [x, cy - 3.2, x + 2.7, cy, x, cy + 3.2, x - 2.7, cy], '#ffd83d', '#7a4a06', 0.9);
  }
}

function paintBolt(g: CanvasRenderingContext2D, level: number) {
  const top = muzzleHeight('bolt', level);
  oval(g, 0, 1, 15, 7.5, '#a89878');
  column(g, 0, 0, 13, 5, '#fff3d8', '#e2cfa6', '#a68d63', '#f3e4c2');
  if (level >= 2) column(g, 0, -5, 10, 4, '#fff3d8', '#e2cfa6', '#a68d63', '#f3e4c2');
  if (level >= 3) {
    // Two satellite rods complete the machine.
    for (const side of [-1, 1]) {
      line(g, [side * 11.5, -3, side * 11.5, -19], side < 0 ? '#7a6bb8' : '#4a3f7c', 2.8);
      oval(g, side * 11.5, -8, 3, 1.4, '#ffd27a');
      oval(g, side * 11.5, -13, 3, 1.4, '#ffd27a');
      oval(g, side * 11.5, -21, 2.8, 2.8, '#ffe27a');
      oval(g, side * 11.5 - 0.8, -22, 1.2, 1.2, '#fffdf0');
    }
  }
  const foot = level >= 2 ? -9 : -5;
  poly(g, [-5.4, foot, 5.4, foot, 3, -top + 7, -2.2, -top + 7], '#3f3568');
  poly(g, [-5.4, foot, -0.6, foot + 1, -0.4, -top + 7, -2.2, -top + 7], '#7a6bb8');
  const rings = [2, 3, 5][level - 1];
  for (let r = 0; r < rings; r++) {
    const f = r / Math.max(1, rings - 1);
    const y = foot - 4 - f * (top - 16 + foot);
    const rx = 7.8 - f * 3.2;
    oval(g, 0, y + 1.6, rx, rx * 0.42, '#8a4a0c');
    oval(g, 0, y, rx, rx * 0.42, '#f59e0b');
    oval(g, -rx * 0.25, y - 0.4, rx * 0.6, rx * 0.2, '#ffe08a');
  }
  oval(g, 0, -top + 6.4, 5 + level * 0.6, 2.4, '#8a4a0c');
  oval(g, 0, -top + 5.4, 5 + level * 0.6, 2.4, '#ffc94d');
  // The cradle's prongs hold the orb and widen with the level.
  const reach = 6 + level * 1.3;
  for (const side of [-1, 1]) {
    line(g, [side * 3, -top + 5, side * reach, -top + 1, side * (reach - 1.2), -top - 6 - level], side < 0 ? '#a99be0' : '#5a4d92', 2);
  }
  const r = ORB[level - 1];
  oval(g, 0, -top, r, r, '#ffae00');
  oval(g, -r * 0.12, -top - r * 0.12, r * 0.8, r * 0.8, '#ffe23d');
  oval(g, -r * 0.22, -top - r * 0.24, r * 0.48, r * 0.48, '#fffdd8');
  stars(g, 1.6, level);
}

function paintBlast(g: CanvasRenderingContext2D, level: number) {
  const h = muzzleHeight('blast', level) - 7;
  const rx = 13.4 + level * 1.1;
  oval(g, 0, 1.4, rx + 2.4, (rx + 2.4) * 0.5, '#6b5f74');
  column(g, 0, 0, rx, h, '#dfe3ee', '#aab2c6', '#6d7590', '#8b93a8');
  courses(g, 0, 0, rx, h, 5, 'rgba(50, 48, 84, 0.45)');
  // The red band that marks the kind, with brass studs.
  g.beginPath();
  g.ellipse(0, -h + 5.4, rx + 0.4, rx * 0.5, 0, 0, Math.PI);
  g.lineTo(-rx - 0.4, -h + 1.6);
  g.ellipse(0, -h + 1.6, rx + 0.4, rx * 0.5, 0, Math.PI, 0, true);
  g.closePath();
  g.fillStyle = '#e5243f';
  g.fill();
  for (let n = 0; n < 6; n++) {
    const a = Math.PI * (0.1 + n * 0.16);
    oval(g, Math.cos(a) * rx, -h + 3.6 + Math.sin(a) * rx * 0.5, 1, 1, '#ffd98a');
  }
  oval(g, 0, -h, rx - 0.6, (rx - 0.6) * 0.5, '#c6ccdb');
  oval(g, 0, -h, rx - 3.4, (rx - 3.4) * 0.5, '#5d6480');
  oval(g, 0, -h + 0.8, rx - 4.4, (rx - 4.4) * 0.5, '#7a4d2a');
  merlons(g, 0, -h, rx - 0.8, '#eef1f8', '#8f97ae', level >= 2 ? 4 : 3);
  if (level >= 2) {
    // Shells stacked at the foot of the wall.
    for (const [x, y] of [[-15, 3], [-11.6, 4.6], [-13.4, 1]]) {
      oval(g, x, y, 2.3, 2.3, '#332f42');
      oval(g, x - 0.7, y - 0.8, 0.8, 0.8, '#aeb4c6');
    }
  }
  if (level >= 3) {
    // Pennants on both flanks and buttresses that widen the foot.
    poly(g, [-rx, -h + 5, -rx - 4, 2, -rx + 3, 4.6], '#c4cadb');
    poly(g, [rx, -h + 5, rx + 4, 2, rx - 3, 4.6], '#6d7590');
    for (const side of [-1, 1]) {
      line(g, [side * (rx - 1), -h, side * (rx - 1), -h - 17], '#7a4d2a', 1.5);
      poly(g, [side * (rx - 1), -h - 17, side * (rx - 1) + 8, -h - 14.5, side * (rx - 1), -h - 11], '#ff4d5e');
    }
  }
  stars(g, rx * 0.5 - h * 0.45, level);
}

function crystal(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, lean: number) {
  const tx = x + lean;
  poly(g, [x - w, y - w * 0.4, tx - w * 0.75, y - h * 0.72, tx, y - h, tx + w * 0.8, y - h * 0.66, x + w, y - w * 0.3, x, y + w * 0.5], '#38b6f0');
  poly(g, [x - w, y - w * 0.4, tx - w * 0.75, y - h * 0.72, tx, y - h, tx - w * 0.15, y - h * 0.62, x - w * 0.15, y + w * 0.45], '#d6f6ff');
  poly(g, [tx - w * 0.15, y - h * 0.62, tx, y - h, tx + w * 0.8, y - h * 0.66, tx + w * 0.3, y - h * 0.56], '#8fe0ff');
  poly(g, [x + w * 0.35, y + w * 0.2, tx + w * 0.3, y - h * 0.56, tx + w * 0.8, y - h * 0.66, x + w, y - w * 0.3], '#1482c9');
  line(g, [tx - w * 0.5, y - h * 0.62, x - w * 0.62, y - h * 0.16], '#ffffff', 0.9);
}

function paintFrost(g: CanvasRenderingContext2D, level: number) {
  const top = muzzleHeight('frost', level);
  // A drift of snow over a ring of dark rock: no wall, no roof.
  oval(g, 0, 1.4, 14 + level * 1.4, 7 + level * 0.6, '#5b7fa6');
  oval(g, 0, 0, 13.4 + level * 1.4, 6.4 + level * 0.6, '#eefaff');
  oval(g, 3, 1.8, 9 + level, 3.6 + level * 0.3, '#bfe3f7');
  if (level >= 3) {
    crystal(g, -12, -2, 4, 27, -4.4);
    crystal(g, 12.4, -2, 3.8, 23, 4.6);
  }
  if (level >= 2) {
    crystal(g, -7.4, 0, 4.4, level === 3 ? 36 : 27, -3);
    crystal(g, 8, 0, 4.2, level === 3 ? 31 : 21, 3.2);
  }
  crystal(g, 0, 2, 6 + level * 0.7, top + 8, 0);
  crystal(g, -8, 4, 3.4, 13 + level * 2, -3);
  crystal(g, 8.4, 4, 3, 10 + level * 2, 3);
  for (const [x, y] of [[-12, 1], [12, 3], [1, 6.4]]) oval(g, x, y, 2.6, 1.5, '#ffffff');
  stars(g, 6.6, level);
}

export function paintTower(g: CanvasRenderingContext2D, kind: TowerKind, level: number): void {
  if (kind === 'bolt') paintBolt(g, level);
  else if (kind === 'blast') paintBlast(g, level);
  else paintFrost(g, level);
}

/** The blast tower's cannon: it swings to its last target and kicks back. */
export function drawCannon(ctx: CanvasRenderingContext2D, x: number, y: number, level: number, aim: number, recoil: number): void {
  const pivotY = y - muzzleHeight('blast', level) + 3;
  const barrels = level >= 3 ? 2 : 1;
  const length = 13 + level * 1.6 - recoil * 5;
  const width = barrels === 2 ? 5.4 : 5.4 + level;
  const dx = Math.cos(aim);
  const dy = Math.sin(aim) * 0.5;
  ctx.lineCap = 'round';
  oval(ctx, x, pivotY + 1.4, 7.4, 3.8, '#2a2140');
  oval(ctx, x, pivotY + 0.6, 6.4, 3.2, '#b0672c');
  for (let b = 0; b < barrels; b++) {
    const side = barrels === 2 ? (b === 0 ? -3.6 : 3.6) : 0;
    const bx = x - dy * side * 1.6 + (Math.abs(dx) < 0.4 ? side * 0.6 : 0);
    const by = pivotY - 2 + dx * side * 0.55;
    const tx = bx + dx * length;
    const ty = by + dy * length - 5;
    line(ctx, [bx - dx * 3, by - dy * 3 + 1, tx, ty], '#2a2140', width + 2.2);
    line(ctx, [bx - dx * 3, by - dy * 3 + 1, tx, ty], '#4d4a66', width);
    line(ctx, [bx - dx * 2, by - dy * 2 - width * 0.22, tx, ty - width * 0.26], '#a3a5c4', width * 0.3);
    line(ctx, [tx - dx * 2.4, ty - dy * 2.4 + 0.9, tx - dx * 1.8, ty - dy * 1.8 + 0.7], '#ffc23d', width + 1);
    oval(ctx, tx + dx, ty + dy - 0.4, width * 0.42, width * 0.42, '#17132a');
    if (recoil > 0.35) {
      const flare = (recoil - 0.35) * 14;
      oval(ctx, tx + dx * (4 + flare * 0.5), ty + dy * 4 - 1, 3 + flare, 2 + flare * 0.7, 'rgba(255, 122, 24, 0.85)', aim);
      oval(ctx, tx + dx * (3 + flare * 0.3), ty + dy * 3 - 1, 1.6 + flare * 0.55, 1.2 + flare * 0.4, '#fff6c2', aim);
    }
  }
}

/** The orb's halo and crackle, brightening as the coil recharges. */
export function drawCoilGlow(ctx: CanvasRenderingContext2D, x: number, y: number, level: number, tile: number, clock: number, charge: number, recoil: number): void {
  const cy = y - muzzleHeight('bolt', level);
  const r = ORB[level - 1];
  ctx.globalAlpha = 0.2 + charge * 0.2 + recoil * 0.3;
  oval(ctx, x, cy, r + 4 + recoil * 5, r + 4 + recoil * 5, '#fff08a');
  ctx.globalAlpha = 1;
  if (recoil > 0) oval(ctx, x, cy, r + recoil * 2, r + recoil * 2, '#fffef0');
  const beat = Math.floor(clock * 11);
  if (hash(beat, tile) < 0.12 + charge * 0.3 + recoil) {
    const a = hash(beat, tile + 1) * Math.PI * 2;
    const c = Math.cos(a);
    const n = Math.sin(a);
    // Rooted inside the orb, or the spark reads as a loose tick beside it.
    const at = (along: number, across: number) => [x + c * along - n * across, cy + n * along + c * across];
    const pts = [...at(r * 0.5, 0), ...at(r + 1.5, 2.2), ...at(r + 3, -1.8), ...at(r + 7 + level, 0.6)];
    line(ctx, pts, '#6d28d9', 2.8);
    line(ctx, pts, '#fffbd0', 1.4);
  }
  if (level >= 3 && hash(beat, tile + 5) < 0.35) {
    const side = hash(beat, tile + 6) < 0.5 ? -1 : 1;
    const pts = [x + side * 11.5, y - 21, x + side * 7 + hash(beat, 9) * 3, y - 32, x + side * r * 0.7, cy];
    line(ctx, pts, '#6d28d9', 2.8);
    line(ctx, pts, '#fffbd0', 1.4);
  }
}

/** A glint that climbs the ice, falling frost, and the top tier's shards. */
export function drawIceLife(ctx: CanvasRenderingContext2D, x: number, y: number, level: number, tile: number, clock: number, recoil: number): void {
  const top = muzzleHeight('frost', level) + 6;
  const climb = (clock * 0.5 + hash(tile, 3)) % 1;
  const gy = y - 4 - climb * (top - 4);
  ctx.globalAlpha = Math.sin(climb * Math.PI) * 0.9;
  poly(ctx, [x - 1.4, gy - 4, x, gy, x - 1.4, gy + 4, x - 2.8, gy], '#ffffff');
  ctx.globalAlpha = 1;
  if (recoil > 0) {
    ctx.globalAlpha = recoil * 0.7;
    oval(ctx, x, y - top, 4 + recoil * 7, 4 + recoil * 7, '#e6fbff');
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#ffffff';
  for (let n = 0; n < 2 + level; n++) {
    const f = (clock * 0.35 + hash(n, tile)) % 1;
    ctx.fillRect(x + (hash(n, tile + 7) - 0.5) * 26 + Math.sin(clock * 2 + n) * 1.5, y - 22 + f * 22, 1.5, 1.5);
  }
  if (level >= 3) {
    for (let n = 0; n < 3; n++) {
      const a = clock * 1.4 + (n * Math.PI * 2) / 3;
      const sx = x + Math.cos(a) * 11;
      const sy = y - 41 + Math.sin(a) * 4;
      poly(ctx, [sx, sy - 4, sx + 2.2, sy, sx, sy + 4, sx - 2.2, sy], '#dff7ff', '#1b5f96', 1);
    }
  }
}

// --- The portal -----------------------------------------------------------

/** Rune stones on the arch, lit one at a time as the next wave gathers. */
const RUNES: Array<[number, number]> = [[-17, -9], [-17.4, -22], [-11.4, -36], [0, -43], [11.4, -36], [17.4, -22], [17, -9]];

/** The soured ground the arch stands on, under its light. */
export function paintPortalGround(g: CanvasRenderingContext2D): void {
  oval(g, 0, 2, 25, 11, '#6f5a86');
  oval(g, 0, 1, 21, 9, '#8a73a3');
  for (const [x, y, w] of [[-14, 6, 5], [4, 8, 6], [14, 5, 4], [-4, 4, 4]]) oval(g, x, y, w, w * 0.4, '#5b4872');
}

export function paintPortal(g: CanvasRenderingContext2D): void {
  // Standing stones, stacked and leaning in to a keystone.
  const stones: Array<number[]> = [
    [-23, 2, -11, 5, -11.6, -14, -22, -15],
    [-22.6, -15, -11.4, -14, -11, -28, -21, -30],
    [-21, -30, -11, -28, -5, -36, -13, -43],
    [23, 2, 11, 5, 11.6, -14, 22, -15],
    [22.6, -15, 11.4, -14, 11, -28, 21, -30],
    [21, -30, 11, -28, 5, -36, 13, -43],
    [-13.4, -43, -5, -36, 5, -36, 13.4, -43, 7, -50, -7, -50]
  ];
  stones.forEach((pts, n) => {
    const right = n >= 3 && n < 6;
    poly(g, pts, right ? '#5a5478' : n === 6 ? '#8680a8' : '#7c76a0', '#2a2140', 1.1);
  });
  for (const [x, y] of [[-20, -2], [-20, -17], [-17, -32], [-3, -47]]) line(g, [x, y, x + 1.4, y - 7], '#b5b0d4', 1.4);
  // Horns of rock on the crown, and moss that says how old it is.
  poly(g, [-12, -44, -17, -56, -6, -49], '#6b6590', '#2a2140', 1);
  poly(g, [12, -44, 17, -56, 6, -49], '#514b70', '#2a2140', 1);
  for (const [x, y] of [[-21, 1], [19, 2], [-19, -28], [8, -49]]) oval(g, x, y, 3.6, 1.8, '#6aa84a');
}

/**
 * The portal's light. `power` is 0 for a sleeping arch and 1 for one with the
 * horde coming through it.
 */
export function drawPortalLight(ctx: CanvasRenderingContext2D, x: number, y: number, power: number, clock: number): void {
  const cy = y - 16;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, cy, 11.6, 21, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#2b1650';
  ctx.fillRect(x - 13, cy - 22, 26, 44);
  ctx.globalAlpha = 0.18 + power * 0.82;
  oval(ctx, x, cy, 11, 20, '#7a26d9');
  oval(ctx, x, cy, 8, 15, '#b347f5');
  ctx.globalAlpha = power;
  oval(ctx, x, cy, 4.6 + Math.sin(clock * 5) * 0.8, 9 + Math.sin(clock * 5) * 1.4, '#ffd9ff');
  ctx.globalAlpha = 0.35 + power * 0.65;
  ctx.lineWidth = 1.3 + power * 0.7;
  const spin = clock * (0.5 + power * 3);
  for (let arm = 0; arm < 3; arm++) {
    ctx.strokeStyle = arm === 1 ? '#ffe9ff' : '#d98bff';
    ctx.beginPath();
    for (let k = 0; k <= 9; k++) {
      const a = spin + arm * 2.1 + k * 0.5;
      const r = k / 9;
      const px = x + Math.cos(a) * r * 11;
      const py = cy + Math.sin(a) * r * 20;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Lit runes and the glow on the ground, over the arch's stones. */
export function drawPortalRunes(ctx: CanvasRenderingContext2D, x: number, y: number, power: number, clock: number): void {
  const lit = power * RUNES.length;
  for (let n = 0; n < RUNES.length; n++) {
    const [rx, ry] = RUNES[n];
    const on = Math.max(0, Math.min(1, lit - n));
    poly(ctx, [x + rx, y + ry - 3.4, x + rx + 2.2, y + ry, x + rx, y + ry + 3.4, x + rx - 2.2, y + ry], on > 0 ? '#ffb8ff' : '#40386a');
    if (on > 0) {
      ctx.globalAlpha = on * 0.35;
      oval(ctx, x + rx, y + ry, 5.6, 6.4, '#ff7bff');
      ctx.globalAlpha = 1;
    }
  }
  if (power > 0.3) {
    ctx.globalAlpha = (power - 0.3) * 0.5;
    oval(ctx, x + 5, y + 4, 19, 8, '#e58bff');
    ctx.globalAlpha = 1;
    // Motes drawn up out of the ground as it opens.
    for (let n = 0; n < 7; n++) {
      const f = (clock * 0.8 + hash(n, 61)) % 1;
      ctx.globalAlpha = (1 - f) * power;
      const s = 1 + hash(n, 63) * 1.4;
      ctx.fillStyle = n % 2 ? '#ff9bff' : '#a94bf0';
      ctx.fillRect(x + (hash(n, 62) - 0.5) * 46 * (1 - f * 0.5), y + 6 - f * 44, s, s);
    }
    ctx.globalAlpha = 1;
  }
}

// --- The keep -------------------------------------------------------------

/** Damage drawn on the keep: 0 whole, 4 all but fallen. */
export function keepStage(lives: number, full: number): number {
  if (lives >= full) return 0;
  const left = lives / full;
  return left > 0.7 ? 1 : left > 0.4 ? 2 : left > 0.15 ? 3 : 4;
}

/** Where the main tower's flagpole stands, from the tile centre. */
export const FLAG = { x: 0, foot: -64, top: -84 };

function crack(g: CanvasRenderingContext2D, x: number, y: number, k: number) {
  line(g, [x, y, x + 2 * k, y + 3, x - 1 * k, y + 6, x + 2.4 * k, y + 10, x + 1 * k, y + 13], '#4b3d52', 1.2);
  line(g, [x + 2 * k, y + 3, x + 5 * k, y + 4.6], '#4b3d52', 0.9);
}

function turret(g: CanvasRenderingContext2D, x: number, y: number, h: number, broken: boolean) {
  column(g, x, y, 6, h, '#fff6e2', '#e6d6b4', '#a8946c', '#d8c8a4');
  courses(g, x, y, 6, h, 6, 'rgba(110, 84, 50, 0.4)');
  if (broken) {
    poly(g, [x - 6, y - h, x - 5, y - h - 5, x - 2, y - h - 2, x + 1, y - h - 6, x + 3, y - h - 1, x + 6, y - h, x, y - h + 3], '#cbb98f');
    oval(g, x, y - h, 3.4, 1.6, '#3a2d3f');
  } else {
    cone(g, x, y - h + 0.5, 8, 14, '#4f8df5', '#2456b8');
    oval(g, x, y - h - 14, 1.3, 1.3, '#ffd83d');
  }
  g.fillStyle = '#463650';
  g.fillRect(x - 1, y - h + 7, 2, 5);
}

export function paintKeep(g: CanvasRenderingContext2D, stage: number): void {
  // Half-widths of the wall square: a little under the tile, turrets past it.
  const w = 19;
  const d = 9.5;
  const h = 24;
  oval(g, 1, 4, 30, 14, '#c9b48a');
  // Rear turret, then the main tower, then the walls in front of both.
  turret(g, 0, -d, 34, stage >= 4);
  column(g, 0, -1, 10.5, stage >= 4 ? 38 : 48, '#fff6e2', '#ead9b6', '#ab976f', '#d8c8a4');
  courses(g, 0, -1, 10.5, stage >= 4 ? 38 : 48, 7, 'rgba(110, 84, 50, 0.35)');
  if (stage >= 4) {
    poly(g, [-10.5, -39, -9, -47, -5, -42, -1, -49, 3, -41, 7, -45, 10.5, -39, 0, -34], '#cbb98f');
    oval(g, 0, -39, 6, 2.6, '#3a2d3f');
  } else {
    merlons(g, 0, -49, 10, '#fff6e2', '#b9a57c', 3.6);
    if (stage >= 3) {
      cone(g, 0, -51, 8.4, 13, '#4f8df5', '#2456b8');
      poly(g, [1, -61, 7, -53, 3, -51, 0, -56], '#3a2d3f');
    } else {
      cone(g, 0, -51, 8.4, 14, '#4f8df5', '#2456b8');
    }
  }
  g.fillStyle = '#463650';
  g.fillRect(-1.4, -42, 2.8, 6);
  g.fillRect(-7, -36, 1.8, 5);
  // Walls: the lit south-west face and the shaded south-east one.
  poly(g, [-w, 0, 0, d, 0, d - h, -w, -h], '#f1e2c0');
  poly(g, [w, 0, 0, d, 0, d - h, w, -h], '#bfa97d');
  poly(g, [-w, -h, 0, d - h, w, -h, w - 4, -h, 0, d - h - 2.4, -w + 4, -h], '#fffaf0');
  g.strokeStyle = 'rgba(110, 84, 50, 0.4)';
  g.lineWidth = 0.8;
  g.beginPath();
  for (let row = 1; row < 4; row++) {
    const z = row * 6;
    g.moveTo(-w, -z);
    g.lineTo(0, d - z);
    g.lineTo(w, -z);
    for (let j = 0; j < 4; j++) {
      const t = (j + (row % 2) * 0.5 + 0.25) / 4.5;
      g.moveTo(-w + w * t, d * t - z);
      g.lineTo(-w + w * t, d * t - z + 6);
      g.moveTo(w * t, d - d * t - z);
      g.lineTo(w * t, d - d * t - z + 6);
    }
  }
  g.stroke();
  for (let m = 0; m < 4; m++) {
    const t = 0.16 + m * 0.23;
    // Broken teeth where the horde has been at the parapet.
    if (!(stage >= 1 && m === 2) && !(stage >= 3 && m === 1)) {
      g.fillStyle = '#fff6e2';
      g.fillRect(-w + w * t - 1.8, d * t - h - 4, 3.6, 4.6);
    }
    if (!(stage >= 2 && m === 1) && !(stage >= 4 && m === 2)) {
      g.fillStyle = '#cdb88c';
      g.fillRect(w * t - 1.8, d - d * t - h - 4, 3.6, 4.6);
    }
  }
  // The gate, on the lit face.
  poly(g, [-14, 2.5, -14, -9, -11.6, -13, -8, -12.4, -5, -8, -5, 7], '#7b5a34');
  poly(g, [-13, 2.6, -13, -8.4, -11, -11.4, -8.4, -11, -6, -7.4, -6, 6], stage >= 3 ? '#2c2032' : '#96601f');
  if (stage < 3) {
    for (const x of [-11.4, -9.4, -7.6]) line(g, [x, -9.6, x, 4 + (x + 9.4) * 0.5], '#5f3a10', 0.9);
    line(g, [-13, -3.4, -6, 0], '#434a5c', 1.3);
  } else {
    poly(g, [-12.6, 2.6, -11, -6, -9.6, -4, -9, 4.4], '#96601f');
  }
  // Shield over the gate and lancets on the far wall.
  poly(g, [6, -12, 12, -15, 12, -10, 9.4, -5.6, 6, -8], '#2f6fe0');
  line(g, [9, -13.4, 9, -6.6], '#ffd83d', 1.2);
  turret(g, -w, 0, 28, false);
  turret(g, w, 0, 28, stage >= 3);
  turret(g, 0, d, 29, stage >= 2);
  if (stage >= 1) crack(g, -13, -21, 1);
  if (stage >= 2) {
    crack(g, 11, -18, -1);
    crack(g, -4, -34, 1);
    oval(g, 13, -11, 3.4, 3, '#3a2d3f');
  }
  if (stage >= 3) {
    crack(g, -3, -14, 1);
    oval(g, 6, -40, 3, 3.6, '#3a2d3f');
    for (const [x, y, r] of [[10, 10, 3.4], [15, 8, 2.4], [5, 13, 2.6]]) {
      oval(g, x, y, r, r * 0.7, '#cbb98f');
      oval(g, x - 0.7, y - 0.8, r * 0.5, r * 0.3, '#fff6e2');
    }
  }
  if (stage >= 4) {
    oval(g, -15, -14, 4, 5, '#3a2d3f');
    for (const [x, y, r] of [[-18, 9, 3.6], [-12, 12, 2.6], [0, 16, 3.4], [20, 7, 3]]) {
      oval(g, x, y, r, r * 0.7, '#cbb98f');
      oval(g, x - 0.7, y - 0.8, r * 0.5, r * 0.3, '#fff6e2');
    }
  }
}

/** The flag, flown at a height that is the garrison's lives. */
export function drawFlag(ctx: CanvasRenderingContext2D, x: number, y: number, hoist: number, clock: number): void {
  const foot = y + FLAG.foot;
  const top = y + FLAG.top;
  line(ctx, [x, foot + 2, x, top - 1], '#2a2140', 3);
  line(ctx, [x, foot + 2, x, top - 1], '#e7d3a2', 1.4);
  oval(ctx, x, top - 2, 1.8, 1.8, '#ffd83d');
  const fy = foot - 9 + (top - foot + 9) * hoist;
  ctx.beginPath();
  ctx.moveTo(x + 0.8, fy);
  for (let k = 1; k <= 6; k++) ctx.lineTo(x + k * 3, fy + 1 + Math.sin(clock * 6 - k * 0.9) * k * 0.32);
  ctx.lineTo(x + 14, fy + 5 + Math.sin(clock * 6 - 4.4) * 1.4);
  for (let k = 6; k >= 1; k--) ctx.lineTo(x + k * 3, fy + 9 + Math.sin(clock * 6 - k * 0.9) * k * 0.32);
  ctx.lineTo(x + 0.8, fy + 9);
  ctx.closePath();
  ctx.fillStyle = hoist > 0.7 ? '#22c55e' : hoist > 0.4 ? '#fbbf24' : '#ef4444';
  ctx.fill();
  ctx.strokeStyle = '#2a2140';
  ctx.lineWidth = 1;
  ctx.stroke();
  oval(ctx, x + 6.5, fy + 5 + Math.sin(clock * 6 - 2) * 0.7, 2.2, 2.2, '#fffbe8');
}

function flame(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, clock: number, seed: number) {
  const lick = Math.sin(clock * 13 + seed) * size * 0.25;
  const h = size * (1.6 + Math.sin(clock * 9 + seed * 2) * 0.3);
  poly(ctx, [x - size * 0.6, y, x - size * 0.5 + lick * 0.4, y - h * 0.55, x + lick, y - h, x + size * 0.55, y - h * 0.45, x + size * 0.6, y], '#f2531c');
  poly(ctx, [x - size * 0.32, y, x + lick * 0.5, y - h * 0.6, x + size * 0.34, y], '#ffd34a');
}

/** Smoke from the second stage of damage on, fire from the third. */
export function drawKeepFire(ctx: CanvasRenderingContext2D, x: number, y: number, stage: number, clock: number): void {
  if (stage < 2) return;
  const plumes = stage - 1;
  for (let p = 0; p < plumes; p++) {
    const [px, py] = [[13, -14], [6, -44], [-15, -18]][p];
    for (let n = 0; n < 5; n++) {
      const f = (clock * 0.32 + n / 5 + p * 0.13) % 1;
      ctx.globalAlpha = (1 - f) * 0.5;
      const r = 2 + f * 6;
      oval(ctx, x + px + f * 13 + Math.sin(f * 7 + n) * 2, y + py - f * 34, r, r * 0.85, n % 2 ? '#5a5166' : '#7d7488');
    }
    ctx.globalAlpha = 1;
    if (stage >= 3) flame(ctx, x + px, y + py + 2, 4 + stage * 0.5, clock, p * 2.3);
  }
}
