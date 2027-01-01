/** What a dog dreams of on a sofa: a rock, three relations, and a moon that came off a ham. */
import { hash01 } from '../engine';
import { poly, slab, type Ctx } from './brush';
import { PIXEL, stamp, weave } from './pixels';
import { fill, picture, rough, shades } from './tones';

const NIGHT = shades(9, '#0d1436', '#182558', '#2b3f80', '#4d6aa8', '#8ba2cf');
/** How large the moon is, in pixels, and where, as a share of the picture. */
const MOON = { r: 30, x: 0.63, y: 0.42 } as const;
const [FAT, PINK, LEAN, RIND, CRUST] = ['#fff0d8', '#f0a79a', '#c9525a', '#e0a35c', '#8a4a34'];

/** The ham itself, cut across: a rind, the fat under it, the lean with its marbling, and the bone. */
function ham(c: Ctx, cx: number, cy: number, r: number): void {
  fill(c, cx - r - 1, cy - r - 1, r * 2 + 2, r * 2 + 2, (x, y) => {
    const [dx, dy] = [x + 0.5 - cx, y + 0.5 - cy];
    const a = Math.atan2(dy, dx);
    // Nobody ever cut one round.
    const edge = r * (0.95 + 0.04 * Math.sin(a * 3 + 0.6) + 0.025 * Math.sin(a * 7));
    const far = Math.hypot(dx, dy) / edge;
    if (far > 1) return null;
    if (far > 0.95) return CRUST;
    if (far > 0.89) return RIND;
    const fat = 0.73 + 0.08 * Math.sin(a * 2 + 1);
    if (far > fat + weave(x, y) * 0.03) return dx + dy > r * 0.5 ? '#f3d3b4' : FAT;
    const [bx, by] = [dx + r * 0.16, dy - r * 0.02];
    const bone = Math.hypot(bx, by * 1.15) / (r * 0.2);
    if (bone < 0.42) return '#d98a6c';
    if (bone < 0.62) return '#f3d9b8';
    if (bone < 1) return bx + by > 2 ? '#d9c6a8' : '#fffbea';
    if (bone < 1.24) return CRUST;
    // A muscle to each side of a seam, with what a good pig puts away between.
    const seam = Math.abs(dx * 0.5 + dy * 0.9 + Math.sin(dx * 0.24) * 4 - r * 0.2);
    if (seam < 0.9) return FAT;
    const marble = Math.sin(dx * 0.42 + Math.sin(dy * 0.31) * 2.2) + Math.sin(dy * 0.5 - dx * 0.2);
    if (marble > 1.62 - far * 0.4) return PINK;
    return dx + dy * 0.8 + weave(x, y) * 8 > r * 0.26 ? '#a83c4c' : LEAN;
  });
}

const BASKET = `
  .......kkkkkkkk.........
  ....kkkbbbbbbBBkkkk.....
  .kkkbbrrbbbrrbbBBBwkkk..
  kwwwbbbbbbbbbBBBBwwWWwk.
  kwWwwkkbbbBBkkkkwwWwWWk.
  kwwWwwwwkkkkwwwwWwwWwWk.
  .kwwWwWwwWwwWwWwwWwWWk..
  .kWwWwwWwWwwWwwWwWwWWk..
  ..kkWWWWWWWWWWWWWWWkk...
  ....kkkkkkkkkkkkkkk.....`;

const kept = new Map<string, HTMLCanvasElement>();
/** The picture, torn out of somewhere better: everything but what he says to the moon. */
function scene(w: number, h: number): HTMLCanvasElement {
  const key = `${w} ${h}`;
  let made = kept.get(key);
  if (made) return made;
  made = document.createElement('canvas');
  [made.width, made.height] = [w, h];
  const c = made.getContext('2d', { willReadFrequently: true })!;
  c.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
  const [mx, my] = [Math.round(w * MOON.x), Math.round(h * MOON.y)];
  fill(c, 0, 0, w, h, (x, y) => NIGHT((y / h) ** 1.4 * 0.5 + 0.5 * Math.max(0, 1 - Math.hypot(x - mx, y - my) / (h * 0.95)) ** 1.5 + weave(x, y) * 0.08));
  for (let i = 0; i < 40; i++) {
    const [x, y] = [Math.floor(hash01(i, 3) * w), Math.floor(hash01(i, 5) ** 1.4 * h * 0.6)];
    if (Math.hypot(x - mx, y - my) > MOON.r + 9) slab(c, i % 4 ? '#8ea4d8' : '#fff6d8', x * 2, y * 2, 2, 2);
  }
  // Hills, with the moon along their backs, and pines on the nearer of them.
  for (const [base, high, long, body, edge, salt] of [[0.7, 15, 40, '#26386f', '#4f6cab', 3], [0.82, 12, 26, '#18244f', '#35508c', 9]] as const) {
    for (let x = 0; x < w; x++) {
      let top = h * base - rough(x, long, salt) * high;
      if (salt === 9) {
        const [n, u] = [Math.floor(x / 7), x % 7];
        if (hash01(n, 15) > 0.45) top -= Math.max(0, (6 + hash01(n, 17) * 8) * (1 - Math.abs(u - 3) / 3.4) - ((u * 3 + n) % 2));
      }
      top = Math.round(top);
      slab(c, body, x * 2, top * 2, 2, (h - top) * 2);
      slab(c, edge, x * 2, top * 2, 2, 2);
    }
  }
  ham(c, mx, my, MOON.r);
  // Three who heard, too far away to be anybody in particular.
  for (const [x, y, small] of [[0.78, 0.86, 0.36], [0.87, 0.83, 0.42], [0.95, 0.88, 0.36]]) wolf(c, w * x * 2, h * y * 2, small, true);
  // His rock: flat planes, and a light edge wherever the moon can get at it.
  const at = (x: number, y: number) => [x * w * 2, y * h * 2] as const;
  poly(c, '#0c1230', ...at(0, 0.74), ...at(0.1, 0.7), ...at(0.17, 0.72), ...at(0.4, 0.71), ...at(0.46, 0.8), ...at(0.55, 0.86), ...at(0.62, 1), ...at(0, 1));
  poly(c, '#1d2a5c', ...at(0.1, 0.7), ...at(0.4, 0.71), ...at(0.46, 0.8), ...at(0.36, 0.78), ...at(0.2, 0.75));
  poly(c, '#2c3f7c', ...at(0.4, 0.71), ...at(0.46, 0.8), ...at(0.55, 0.86), ...at(0.48, 0.88), ...at(0.4, 0.8));
  poly(c, '#141d44', ...at(0.2, 0.75), ...at(0.36, 0.78), ...at(0.32, 1), ...at(0.14, 1));
  for (const [a, b] of [[0.17, 0.4]]) slab(c, '#a9bfe8', a * w * 2, 0.713 * h * 2, (b - a) * w * 2, 2);
  // The basket is at the foot of it, for afterwards, with the blanket he does not need.
  picture(c, BASKET, { k: '#0c1026', w: '#a8794e', W: '#7a5240', b: '#c9d6ee', B: '#8a9cc8', r: '#c9525a' }, Math.round(w * 0.05) * 2, Math.round(h * 0.86) * 2);
  wolf(c, w * 0.29 * 2, h * 0.714 * 2, 1, false);
  // Torn, by hand, and by somebody asleep.
  const cut = (along: number, side: number) => 2 + Math.round(hash01(Math.floor((along + side * 5) / 13), side) * 2 + hash01(Math.floor((along + side * 3) / 4), side + 9) * 1.4);
  c.setTransform(1, 0, 0, 1, 0, 0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const deep = Math.min(x - cut(y, 1), w - 1 - x - cut(y, 2), y - cut(x, 3), h - 1 - y - cut(x, 4));
    if (deep > 1) continue;
    if (deep < -1) c.clearRect(x, y, 1, 1);
    else {
      c.fillStyle = deep > 0 ? '#120c24' : deep > -1 ? '#c9b48e' : '#f3e7cb';
      c.fillRect(x, y, 1, 1);
    }
  }
  kept.set(key, made);
  return made;
}

/** Sitting, in profile, with everything he has pointed at the sky. Feet at `x`, `y`; a hundred and twenty units tall at `k` one. */
function wolf(c: Ctx, x: number, y: number, k: number, far: boolean): void {
  const at = (...points: number[]) => points.map((q, i) => (i % 2 ? y : x) + q * k);
  const shape = (color: string, ...points: number[]) => poly(c, color, ...at(...points));
  const body = far ? '#0f1738' : '#0b1028';
  // Whoever sits up there has the moon behind him, down the whole of one side.
  if (!far) shape('#c4d4f4', -30, -124, -12, -106, -2, -112, 10, -92, 15, -78, 30, -56, 42, -28, 44, -10, 66, -12, 78, -2, 70, 1, 40, 1, 20, -40, 0, -90);
  shape(body, -33, -126, -9, -108, -4, -118, 4, -112, 7, -92, 12, -76, 26, -56, 38, -30, 40, -8, 62, -10, 74, -1, 34, 0, 8, 0, 4, -5, 12, -22, 0, -8, 0, 0, -20, 0, -21, -4, -14, -9, -15, -36, -22, -52, -20, -62, -26, -66, -22, -74, -25, -80, -22, -86, -30, -90, -42, -98, -45, -104, -41, -107, -26, -100, -37, -113, -39, -121);
  if (far) return;
  // The planes of him: a haunch, a shoulder, a ruff in points, and a chest that the sky gets at.
  shape('#1c2750', 12, -44, 26, -36, 34, -18, 30, -4, 12, -3, 8, -16);
  shape('#2f4078', 20, -46, 32, -32, 37, -14, 32, -8, 27, -26);
  shape('#1c2750', -12, -84, 4, -84, 8, -66, 12, -52, 4, -56, 0, -46, -5, -56, -11, -50, -12, -62, -18, -64, -12, -72);
  shape('#2f4078', 2, -88, 8, -78, 20, -58, 14, -58, 6, -68);
  shape('#3a4d88', -18, -56, -12, -50, -11, -36, -9, -12, -14, -10);
  shape('#1c2750', -4, -34, 3, -28, -3, -10, -1, -3, -8, -3, -8, -14);
  // Down the bridge of the nose, inside an ear, and an eye shut as tight as it will go.
  shape('#3a4d88', -33, -123, -10, -106, 2, -98, -6, -94, -18, -103);
  shape('#1c2750', -28, -91, -16, -96, -4, -92, -8, -84, -20, -86);
  shape('#54689e', -4, -113, 1, -110, 3, -99, -3, -103);
  slab(c, '#dbe6ff', x - 18, y - 104, 4, 2);
  slab(c, '#dbe6ff', x - 14, y - 102, 4, 2);
  shape('#c9525a', -40, -106, -29, -106, -20, -98, -27, -98);
  for (const [dx, dy] of [[-39, -108], [-35, -114]]) slab(c, '#fffbea', x + dx, y + dy, 2, 4);
  slab(c, '#05081a', x - 40, y - 124, 6, 4);
  // And the same collar as ever, with his name on it.
  shape('#e0483f', -21, -84, 7, -88, 9, -82, -21, -77);
  shape('#ff8a6c', 0, -87, 7, -88, 9, -82, 2, -81);
  slab(c, '#ffd96a', x - 20, y - 79, 6, 6);
  slab(c, '#a8702e', x - 16, y - 77, 2, 4);
}

/** The dream, its left upper corner at `x`, `y`, so many pixels wide and high, as far in as `k`. */
export function drawWolves(ctx: Ctx, x: number, y: number, w: number, h: number, t: number, k: number): void {
  if (k <= 0) return;
  const whole = scene(w, h);
  if (k < 1) {
    // It comes in the way sleep does, from the middle out.
    const part = Math.max(2, Math.round((h * k) / 2) * 2);
    ctx.drawImage(whole, 0, (h - part) / 2, w, part, x, y + (h - part), w * PIXEL, part * PIXEL);
    return;
  }
  stamp(ctx, whole, x, y, 0, 0);
  // What he says, which is a word they all know up there: it goes up in pieces, and gets smaller.
  const [nx, ny] = [x + w * 0.29 * 2 - 42, y + h * 0.714 * 2 - 122];
  for (let i = 0; i < 3; i++) {
    const q = t ? (t * 0.42 + i / 3) % 1 : 0.2 + i * 0.28;
    if (q > 0.92) continue;
    const r = 4 + q * 13;
    for (let j = -4; j <= 4; j++) {
      const a = -2.4 + j * 0.17;
      if (weave(j + i, Math.floor(q * 12)) + 0.5 < q * 0.6) continue;
      const [px, py] = [nx - q * 20 + Math.cos(a) * r, ny - q * 22 + Math.sin(a) * r];
      if (py > y + 8 && px > x + 8) slab(ctx, q < 0.5 ? '#eef4ff' : '#93a9dc', Math.round(px / 2) * 2, Math.round(py / 2) * 2, 2, 2);
    }
  }
}
