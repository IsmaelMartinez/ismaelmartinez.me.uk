/**
 * HOTFIX's town going about its day: the water, the boats, the gulls, the
 * smoke, the flags and the clouds' shadows. Pure decoration, drawn live over
 * the bake in `city.ts` and culled to the camera.
 *
 * Everything here is a function of one clock, `t`, and of `hash01`, so it
 * touches no random stream; the page hands it a clock that does not move for
 * anyone who has asked for less motion.
 */
import { hash01 } from '../engine';
import { CHIMNEYS, FANS, FIRTH_ROWS, VIEW_H, VIEW_W, type Camera } from './city';
import { disc, type Ctx } from './paint';
import { CITY, COLS, ROWS, T, TILE, WORLD_H, WORLD_W, tileAt } from './map';

export interface View {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** The world rectangle on screen, with `pad` pixels to spare for whatever is wider than its own centre. */
export const viewOf = (cam: Camera, pad = 30): View => ({
  x0: cam.x - VIEW_W / 2 / cam.zoom - pad,
  y0: cam.y - VIEW_H / 2 / cam.zoom - pad,
  x1: cam.x + VIEW_W / 2 / cam.zoom + pad,
  y1: cam.y + VIEW_H / 2 / cam.zoom + pad
});
export const inView = (v: View, x: number, y: number): boolean => x > v.x0 && x < v.x1 && y > v.y0 && y < v.y1;

const sprites = new Map<string, HTMLCanvasElement>();
/** A soft round glow in one colour, painted once: cheaper per frame than a gradient per lamp or cloud. */
export function glow(color: string): HTMLCanvasElement {
  let sprite = sprites.get(color);
  if (!sprite) {
    sprite = document.createElement('canvas');
    sprite.width = sprite.height = 128;
    const s = sprite.getContext('2d');
    if (s) {
      const g = s.createRadialGradient(64, 64, 2, 64, 64, 64);
      g.addColorStop(0, `rgba(${color}, 1)`);
      g.addColorStop(0.4, `rgba(${color}, 0.55)`);
      g.addColorStop(1, `rgba(${color}, 0)`);
      s.fillStyle = g;
      s.fillRect(0, 0, 128, 128);
    }
    sprites.set(color, sprite);
  }
  return sprite;
}

const SHORE = FIRTH_ROWS * TILE;

function drawWater(ctx: Ctx, v: View, t: number): void {
  if (v.y0 < SHORE) {
    // Wavelets sliding along on the tide, in two strengths.
    for (const layer of [0, 1]) {
      ctx.strokeStyle = layer ? 'rgba(255, 255, 255, 0.75)' : 'rgba(190, 245, 255, 0.5)';
      ctx.lineWidth = layer ? 1.2 : 1.6;
      ctx.beginPath();
      const step = layer ? 58 : 34;
      const drift = t * (layer ? 9 : 5);
      const first = Math.floor((v.x0 - drift) / step) - 1;
      const last = Math.ceil((v.x1 - drift) / step);
      for (let row = 0; row < (layer ? 6 : 9); row++) {
        const y = 6 + row * (layer ? 19 : 12.5);
        for (let k = first; k <= last; k++) {
          const roll = hash01(k * 13 + row * 101, 1 + layer);
          if (roll < 0.35) continue;
          const x = k * step + drift + roll * step;
          const yy = y + Math.sin(t * 1.3 + roll * 20) * 1.8;
          const len = 5 + roll * 7;
          if (tileAt(Math.floor(x / TILE), Math.floor(yy / TILE)) !== T.Water) continue;
          ctx.moveTo(x, yy);
          ctx.quadraticCurveTo(x + len / 2, yy - 2.6, x + len, yy);
        }
      }
      ctx.stroke();
    }
    // The sun on the water.
    ctx.fillStyle = '#ffffff';
    for (let k = Math.floor(v.x0 / 37); k < v.x1 / 37; k++) {
      const s = Math.sin(t * 2.1 + hash01(k, 7) * 40);
      if (s < 0.72) continue;
      const x = k * 37 + hash01(k, 8) * 30;
      const y = 8 + hash01(k, 9) * 92;
      if (tileAt(Math.floor(x / TILE), Math.floor(y / TILE)) !== T.Water) continue;
      const r = (s - 0.72) * 12;
      ctx.fillRect(x - r, y - 0.5, r * 2, 1);
      ctx.fillRect(x - 0.5, y - r, 1, r * 2);
    }
    // Foam, breathing against the wall.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    let open = false;
    for (let x = Math.max(0, Math.floor(v.x0 / 8) * 8); x <= Math.min(WORLD_W, v.x1); x += 8) {
      const water = tileAt(Math.min(59, Math.floor(x / TILE)), FIRTH_ROWS - 1) === T.Water;
      const y = SHORE - 11 + Math.sin(x * 0.11 + t * 1.4) * 1.8 + Math.sin(x * 0.047 - t * 0.9) * 2;
      if (water && open) ctx.lineTo(x, y);
      else if (water) ctx.moveTo(x, y);
      open = water;
    }
    ctx.stroke();
  }
  // The pond, and its three residents.
  const px = 16 * TILE;
  const py = 28 * TILE;
  if (!inView(v, px, py)) return;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1;
  for (let k = 0; k < 3; k++) {
    const a = t * 0.35 + (k * Math.PI * 2) / 3;
    const x = px + Math.cos(a) * (12 - k * 2);
    const y = py + Math.sin(a) * (11 - k * 2);
    ctx.beginPath();
    ctx.arc(x, y, 5 + ((t * 2 + k) % 2) * 2, a + 1, a + 4);
    ctx.stroke();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = k ? '#fffaf0' : '#a8794a';
    ctx.beginPath();
    ctx.ellipse(0, 0, 4, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    disc(ctx, 3.6, 0, 1.7, k ? '#fffaf0' : '#1f8f5a');
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(4.8, -0.6, 1.8, 1.2);
    ctx.restore();
  }
}

const SAILS = ['#ffffff', '#ff7a59', '#ffe08a', '#7fd6ff', '#ffffff'];

function drawBoats(ctx: Ctx, v: View, t: number): void {
  if (v.y0 > SHORE) return;
  for (let k = 0; k < 6; k++) {
    // Each tacks up and down its own stretch, all of it west of the pier but for one that rounds the lighthouse.
    const around = k === 5;
    const mid = around ? 1450 : 200 + k * 270;
    const reach = around ? 420 : 125;
    const w = around ? 0.045 : 0.09 + hash01(k, 3) * 0.05;
    const phase = t * w + hash01(k, 4) * 6;
    const x = mid + Math.sin(phase) * reach;
    const y = (around ? 13 : 28 + hash01(k, 5) * 34) + Math.sin(t * 1.1 + k) * 1.2;
    if (!inView(v, x, y)) continue;
    const turn = Math.max(-1, Math.min(1, Math.cos(phase) * 5)) || 0.01;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(turn, 1);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-9, -3);
    ctx.lineTo(-30, -8);
    ctx.moveTo(-9, 3);
    ctx.lineTo(-30, 8);
    ctx.stroke();
    const hull = (ox: number, oy: number, fill: string, s: number) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(ox + 15 * s, oy);
      ctx.quadraticCurveTo(ox + 4, oy - 6 * s, ox - 11 * s, oy - 4 * s);
      ctx.lineTo(ox - 11 * s, oy + 4 * s);
      ctx.quadraticCurveTo(ox + 4, oy + 6 * s, ox + 15 * s, oy);
      ctx.fill();
    };
    hull(4, 6, 'rgba(10, 60, 100, 0.3)', 1);
    hull(0, 0, k % 2 ? '#fffaf0' : '#2457a6', 1);
    hull(0, 0, '#d9a066', 0.72);
    // Sails, full of the same wind that moves the clouds.
    const belly = 6 + Math.sin(t * 2 + k) * 1.2;
    ctx.fillStyle = 'rgba(10, 60, 100, 0.22)';
    ctx.beginPath();
    ctx.moveTo(8, 6);
    ctx.quadraticCurveTo(2, 9 + belly, -7, 8);
    ctx.fill();
    ctx.fillStyle = SAILS[k % SAILS.length];
    ctx.beginPath();
    ctx.moveTo(3, 0);
    ctx.quadraticCurveTo(-2, belly, -11, 2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.quadraticCurveTo(9, belly * 0.8, 3.5, 0.6);
    ctx.closePath();
    ctx.fill();
    disc(ctx, 3, 0, 1, '#6b4a2b');
    ctx.restore();
  }
}

function drawFans(ctx: Ctx, v: View, t: number): void {
  ctx.fillStyle = '#c6d6e4';
  for (const fan of FANS) {
    if (!inView(v, fan.x, fan.y)) continue;
    const a = t * 7 + fan.x;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const b = a + (k * Math.PI) / 2;
      ctx.moveTo(fan.x, fan.y);
      ctx.arc(fan.x, fan.y, 8, b, b + 0.7);
    }
    ctx.fill();
    disc(ctx, fan.x, fan.y, 1.8, '#f8fafc');
    ctx.fillStyle = '#c6d6e4';
  }
}

/** A flag on a pole at (x, y), streaming east. `paint` draws the cloth in strips, so the ripple runs through it. */
function drawFlag(ctx: Ctx, x: number, y: number, w: number, h: number, t: number, paint: (u: number, lift: number) => void): void {
  ctx.fillStyle = 'rgba(44, 32, 74, 0.3)';
  ctx.fillRect(x + 6, y + 9, w, h);
  const strips = 8;
  for (let k = 0; k < strips; k++) {
    const u = k / strips;
    paint(u, Math.sin(t * 5 - u * 6) * 1.6 * (0.3 + u));
  }
  disc(ctx, x, y, 1.6, '#fde68a');
}

const castle = CITY.lots.find(l => l.style === 'castle');

function drawFlags(ctx: Ctx, v: View, t: number): void {
  if (castle) {
    const x = ((castle.x0 + castle.x1 + 1) / 2) * TILE - 5;
    const y = ((castle.y0 + castle.y1 + 1) / 2) * TILE - 17;
    if (inView(v, x, y)) {
      drawFlag(ctx, x, y, 26, 15, t, (u, lift) => {
        const fx = x + u * 26;
        const fy = y + lift;
        ctx.fillStyle = lift > 0 ? '#1f66d0' : '#2f7ff0';
        ctx.fillRect(fx, fy, 3.5, 15);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(fx, fy + u * 12.4, 3.5, 3.4);
        ctx.fillRect(fx, fy + 11.6 - u * 12.4, 3.5, 3.4);
      });
    }
  }
}

/** Tiles a flock settles on: open squares and pavements away from the kerb, picked once. */
const FLOCKS = (() => {
  const out: { x: number; y: number; n: number }[] = [];
  for (let ty = 5; ty < ROWS - 1; ty++) {
    for (let tx = 1; tx < COLS - 1; tx++) {
      const t = tileAt(tx, ty);
      const roll = hash01(tx * 71 + ty * 131, 401);
      if ((t === T.Plaza && roll < 0.09) || (t === T.Pave && roll < 0.022)) out.push({ x: tx * TILE + 16, y: ty * TILE + 16, n: 4 + Math.floor(hash01(tx + ty * 9, 402) * 5) });
    }
  }
  return out;
})();
/** When each flock was last put up, on the drawing clock. */
const put = new Map<number, number>();

/**
 * Pigeons, pecking about until something comes near, and then up and away and
 * back again once it has gone. Only a picture: nothing in the run knows about
 * them, and nothing can be driven into them.
 */
export function drawPigeons(ctx: Ctx, cam: Camera, t: number, near: readonly { x: number; y: number }[]): void {
  const v = viewOf(cam, 90);
  FLOCKS.forEach((flock, i) => {
    if (!inView(v, flock.x, flock.y)) return;
    if (near.some(p => Math.hypot(p.x - flock.x, p.y - flock.y) < 46)) {
      const since = t - (put.get(i) ?? -99);
      if (since < 0 || since > 2.2) put.set(i, t);
      else if (since > 0.9) put.set(i, t - 0.9);
    }
    const away = t - (put.get(i) ?? -99);
    // Up in under a second, gone, then down again.
    const up = away < 0 || away > 4 ? 0 : away < 0.9 ? away / 0.9 : away < 2.6 ? 1 : 1 - (away - 2.6) / 1.4;
    for (let k = 0; k < flock.n; k++) {
      const h = (salt: number) => hash01(i * 13 + k, salt);
      const a = h(403) * Math.PI * 2;
      const home = 4 + h(404) * 11;
      const x = flock.x + Math.cos(a) * (home + up * (70 + h(405) * 40)) + (up ? 0 : Math.sin(t * 0.5 + k * 3) * 3);
      const y = flock.y + Math.sin(a) * (home + up * (70 + h(405) * 40)) - up * 20;
      const grey = h(406) < 0.2 ? '#f4f1ec' : h(406) < 0.4 ? '#8a6f66' : '#7d879c';
      const facing = up ? a : a + Math.sin(t * 0.7 + k * 2) * 2;
      ctx.globalAlpha = 1 - Math.max(0, up - 0.7) * 3.3;
      ctx.fillStyle = 'rgba(44, 32, 74, 0.3)';
      ctx.fillRect(x - 1 + up * 9, y + 1 + up * 16, 4, 2);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(facing);
      if (up) {
        const beat = Math.sin(t * 34 + k) * 3.4;
        ctx.fillStyle = '#c3cad8';
        ctx.fillRect(-1, -2 - Math.abs(beat), 2.2, Math.abs(beat) * 2 + 4);
      }
      ctx.fillStyle = grey;
      ctx.fillRect(-2.6, -1.3, 4.4, 2.6);
      ctx.fillRect(-4.4, -0.8, 2, 1.6);
      const peck = up ? 0 : Math.max(0, Math.sin(t * 6 + k * 2.3)) * 0.9;
      disc(ctx, 2.2 + peck, 0, 1.1, h(407) < 0.6 ? '#3f7f78' : '#5a4f74');
      ctx.fillStyle = '#f08a5a';
      ctx.fillRect(3.1 + peck, -0.3, 0.9, 0.6);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  });
}

const POND = (() => {
  let [x, y, n] = [0, 0, 0];
  for (let ty = FIRTH_ROWS + 1; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) if (tileAt(tx, ty) === T.Water) [x, y, n] = [x + tx * TILE + 16, y + ty * TILE + 16, n + 1];
  return n ? { x: x / n, y: y / n } : null;
})();

/** Ducks going round the park's pond in line, each with its wake. */
function drawDucks(ctx: Ctx, v: View, t: number): void {
  if (!POND || !inView(v, POND.x, POND.y)) return;
  for (let k = 0; k < 5; k++) {
    const a = t * 0.32 - k * 0.5 - (k ? 0.2 : 0);
    const x = POND.x + Math.cos(a) * 20;
    const y = POND.y + Math.sin(a) * 13;
    const small = k ? 0.5 : 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(Math.cos(a) * 13, -Math.sin(a) * 20));
    ctx.scale(small, small);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-12, 5);
    ctx.stroke();
    ctx.fillStyle = k ? '#f5d65a' : '#8a6a4a';
    ctx.beginPath();
    ctx.ellipse(0, 0, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    disc(ctx, 4.6, 0, 2, k ? '#ffe98a' : '#1f7a4f');
    ctx.fillStyle = '#ff9a1f';
    ctx.fillRect(6.2, -0.7, 2, 1.4);
    ctx.restore();
  }
}

/** The lawns, for the butterflies. */
const MEADOW = (() => {
  const out: { x: number; y: number }[] = [];
  for (let ty = 5; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) if (tileAt(tx, ty) === T.Grass && hash01(tx * 71 + ty * 131, 411) < 0.16) out.push({ x: tx * TILE + 16, y: ty * TILE + 16 });
  return out;
})();

function drawButterflies(ctx: Ctx, v: View, t: number): void {
  MEADOW.forEach((home, i) => {
    if (!inView(v, home.x, home.y)) return;
    const w = 0.5 + hash01(i, 412) * 0.5;
    const x = home.x + Math.sin(t * w + i) * 16 + Math.sin(t * 2.3 + i) * 4;
    const y = home.y + Math.cos(t * w * 1.3 + i * 2) * 12;
    const open = 0.7 + Math.abs(Math.sin(t * 13 + i)) * 2.1;
    ctx.fillStyle = 'rgba(30, 60, 20, 0.25)';
    ctx.fillRect(x + 2, y + 5, 3, 1.4);
    ctx.fillStyle = ['#ff9f3f', '#ffffff', '#7cc4ff', '#ffe25a'][i % 4];
    ctx.fillRect(x - 1.6, y - open, 2.2, open);
    ctx.fillRect(x - 1.6, y, 2.2, open);
    ctx.fillRect(x + 0.6, y - open * 0.8, 1.6, open * 1.6);
    ctx.fillStyle = '#2a2230';
    ctx.fillRect(x - 1.8, y - 0.4, 4.4, 0.8);
  });
}

/** The patch of town the litter repeats over. Fixed, so no camera move or zoom can shift a leaf. */
const LITTER_W = 460;
const LITTER_H = 300;

/** Leaves and the odd receipt, going wherever the wind is going. */
function drawLitter(ctx: Ctx, v: View, t: number): void {
  for (let k = 0; k < 9; k++) {
    const wx = hash01(k, 421) * LITTER_W + t * (16 + hash01(k, 422) * 14);
    const wy = hash01(k, 423) * LITTER_H + t * 5 + Math.sin(t * 1.3 + k * 2) * 7;
    const flip = Math.abs(Math.sin(t * 4 + k));
    // The view only picks which copies of the patch are worth drawing.
    for (let x = wx + Math.ceil((v.x0 - 4 - wx) / LITTER_W) * LITTER_W; x < v.x1 + 4; x += LITTER_W) {
      for (let y = wy + Math.ceil((v.y0 - 4 - wy) / LITTER_H) * LITTER_H; y < v.y1 + 4; y += LITTER_H) {
        if (y < SHORE) continue;
        ctx.fillStyle = 'rgba(44, 32, 74, 0.22)';
        ctx.fillRect(x + 2, y + 3, 3, 1.4);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * 1.4 + k);
        ctx.fillStyle = ['#d9822b', '#c8542f', '#8f9a3a', '#e3b341', '#fffaf0'][k % 5];
        ctx.fillRect(-1.8, -0.4 - flip, 3.6, 0.8 + flip * 2);
        ctx.restore();
      }
    }
  }
}

/** The cable car over the firth: two wires and four cabins, each with its shadow on the water. */
function drawCableCar(ctx: Ctx, v: View, t: number): void {
  const line = (x: number, way: number) => 40 + way * 9 + (x / WORLD_W) * 22;
  if (v.y0 > 130) return;
  ctx.strokeStyle = 'rgba(52, 46, 66, 0.75)';
  ctx.lineWidth = 0.9;
  for (const way of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(v.x0, line(v.x0, way));
    ctx.lineTo(v.x1, line(v.x1, way));
    ctx.stroke();
  }
  for (let k = 0; k < 6; k++) {
    const way = k % 2 ? 1 : -1;
    const lap = WORLD_W + 120;
    const x = ((((k * lap) / 6 + way * t * 21) % lap) + lap) % lap - 60;
    if (x < v.x0 - 40 || x > v.x1 + 40) continue;
    const y = line(x, way);
    ctx.fillStyle = 'rgba(20, 40, 84, 0.24)';
    ctx.fillRect(x + 14, y + 30, 26, 14);
    const color = ['#e8443a', '#f4b63a', '#2f8fd0'][k % 3];
    ctx.fillStyle = '#2b2636';
    ctx.fillRect(x - 13.8, y - 7.8, 27.6, 15.6);
    ctx.fillStyle = color;
    ctx.fillRect(x - 13, y - 7, 26, 14);
    ctx.fillStyle = '#fff6e2';
    ctx.fillRect(x - 13, y - 2, 26, 4);
    ctx.fillStyle = '#bfe8f8';
    for (const wx of [-11.5, -3.5, 4.5]) {
      ctx.fillRect(x + wx, y - 6.4, 6.6, 2.4);
      ctx.fillRect(x + wx, y + 4, 6.6, 2.4);
    }
    ctx.fillStyle = '#2b2636';
    ctx.fillRect(x - 4, y - 1.4, 8, 2.8);
  }
}

/** The ground's own life: everything that belongs under the cars and the people. */
export function drawLife(ctx: Ctx, cam: Camera, t: number): void {
  const v = viewOf(cam);
  drawWater(ctx, v, t);
  drawBoats(ctx, v, t);
  drawFans(ctx, v, t);
  drawDucks(ctx, v, t);
}

/** Strings of flags across the closes, from wall to wall, each with its line. */
const BUNTING: [number, number, number, number][] = [
  [8 * TILE - 2, 8.6 * TILE, 9 * TILE + 2, 9.1 * TILE],
  [8 * TILE - 2, 10.4 * TILE, 9 * TILE + 2, 10.1 * TILE],
  [8 * TILE - 2, 12.1 * TILE, 9 * TILE + 2, 12.5 * TILE],
  [5.4 * TILE, 28 * TILE - 8, 5.8 * TILE, 29 * TILE + 2],
  [9.4 * TILE, 28 * TILE - 8, 9.1 * TILE, 29 * TILE + 2]
];

/** What is above everybody's heads: smoke, bunting, flags, gulls, and the clouds' shadows over the lot. */
export function drawSky(ctx: Ctx, cam: Camera, t: number, sun: number): void {
  const v = viewOf(cam, 60);
  for (const [ax, ay, bx, by] of BUNTING) {
    if (!inView(v, ax, ay)) continue;
    const sway = Math.sin(t * 1.7 + ax) * 1.5;
    const across = Math.abs(bx - ax) > Math.abs(by - ay);
    const at = (u: number): [number, number] => {
      const sag = Math.sin(u * Math.PI) * 4 + sway * Math.sin(u * Math.PI);
      return [ax + (bx - ax) * u + (across ? 0 : sag), ay + (by - ay) * u + (across ? sag : 0)];
    };
    ctx.strokeStyle = 'rgba(80, 50, 40, 0.7)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    for (let k = 1; k <= 6; k++) ctx.lineTo(...at(k / 6));
    ctx.stroke();
    for (let k = 0; k < 6; k++) {
      const [x, y] = at((k + 0.5) / 6);
      ctx.fillStyle = ['#ef4444', '#fde047', '#3b82f6', '#22c55e', '#f472b6', '#fffaf0'][k];
      ctx.beginPath();
      ctx.moveTo(x - 2.4, y - 1);
      ctx.lineTo(x + 2.4, y + 1);
      ctx.lineTo(x + 0.6, y + 5);
      ctx.fill();
    }
  }
  drawFlags(ctx, v, t);
  drawButterflies(ctx, v, t);
  drawLitter(ctx, v, t);
  drawCableCar(ctx, v, t);
  // Auld Reekie: a few of the old town's chimneys are lit.
  const puff = glow('255, 252, 245');
  CHIMNEYS.forEach((c, i) => {
    if (hash01(i, 23) > 0.45 || !inView(v, c.x, c.y)) return;
    for (let k = 0; k < 4; k++) {
      const age = (t * 0.22 + k / 4 + hash01(i, 24)) % 1;
      const r = 4 + age * 13;
      ctx.globalAlpha = 0.42 * (1 - age) * Math.min(1, age * 8);
      ctx.drawImage(puff, c.x + age * 34 + Math.sin(age * 6 + i) * 3 - r, c.y + age * 12 - r, r * 2, r * 2);
    }
  });
  ctx.globalAlpha = 1;
  // Clouds: only their shadows, sliding over the town.
  if (sun > 0.05) {
    const shade = glow('38, 34, 84');
    ctx.globalAlpha = 0.17 * sun;
    for (let k = 0; k < 7; k++) {
      const w = 340 + hash01(k, 33) * 220;
      const x = ((hash01(k, 31) * (WORLD_W + 900) + t * 14) % (WORLD_W + 900)) - 450;
      const y = hash01(k, 32) * WORLD_H;
      if (x + w < v.x0 || x - w > v.x1 || y + w * 0.4 < v.y0 || y - w * 0.4 > v.y1) continue;
      ctx.drawImage(shade, x - w / 2, y - w * 0.28, w, w * 0.5);
      ctx.drawImage(shade, x - w * 0.2, y - w * 0.12, w * 0.8, w * 0.46);
    }
    ctx.globalAlpha = 1;
  }
  // Gulls, wheeling over the water and the market, with a shadow below each.
  for (let k = 0; k < 14; k++) {
    const hx = k < 11 ? 120 + k * 165 : 1080 + (k - 11) * 60;
    const hy = k < 11 ? 78 + hash01(k, 41) * 60 : 560 + hash01(k, 41) * 160;
    const w = 0.35 + hash01(k, 42) * 0.3;
    const a = t * w + hash01(k, 43) * 9;
    const x = hx + Math.cos(a) * (60 + hash01(k, 44) * 40);
    const y = hy + Math.sin(a) * (28 + hash01(k, 45) * 24);
    if (!inView(v, x, y)) continue;
    const heading = Math.atan2(Math.cos(a) * 40, -Math.sin(a) * 80);
    const flap = Math.sin(t * 7 + k * 2) * (Math.sin(t * 0.8 + k) > 0 ? 1 : 0.15);
    const span = 12 - Math.abs(flap) * 3.5;
    for (const [off, body] of [[1, 'rgba(44, 32, 74, 0.28)'], [0, '#ffffff']] as const) {
      ctx.save();
      ctx.translate(x + off * 16, y + off * 24);
      ctx.rotate(heading);
      // Two long bent wings, black at the tips, on a body with a fanned tail.
      ctx.fillStyle = body;
      ctx.beginPath();
      for (const side of [-1, 1]) {
        ctx.moveTo(3, 0);
        ctx.lineTo(2.6, side * span * 0.5);
        ctx.lineTo(-1.6, side * span);
        ctx.lineTo(-0.8, side * span * 0.5);
        ctx.lineTo(-2.2, 0);
      }
      ctx.moveTo(7, 0);
      ctx.ellipse(0.8, 0, 6.2, 2.1, 0, 0, Math.PI * 2);
      ctx.moveTo(-3, 0);
      ctx.lineTo(-8.5, -2.2);
      ctx.lineTo(-8.5, 2.2);
      ctx.fill();
      if (!off) {
        disc(ctx, -1, -span + 0.8, 1.1, '#4a5268');
        disc(ctx, -1, span - 0.8, 1.1, '#4a5268');
        ctx.fillStyle = '#ffab1f';
        ctx.fillRect(6.6, -0.7, 2.4, 1.4);
      }
      ctx.restore();
    }
  }
}
