/** Everybody who can move, each standing on the point given. */
import { oval, poly, slab, stroke, type Ctx } from './scene';

const INK = '#2b2230';

export interface PacoPose {
  /** 1 to face right, -1 to face left. */
  face: 1 | -1;
  /** Metres of road, in steps; nought when he stands. */
  stride: number;
  walking: boolean;
  talking: boolean;
  /** 0 standing, 1 sitting on the sand. */
  sitting: boolean;
  boot: boolean;
  /** How many casks are down his trousers. */
  casks: number;
  clock: number;
}

/** The mouth of anybody at all, open and shut while they speak. */
function mouth(ctx: Ctx, x: number, y: number, w: number, talking: boolean, clock: number): void {
  const open = talking ? Math.abs(Math.sin(clock * 13)) * 0.7 + Math.abs(Math.sin(clock * 7.3)) * 0.3 : 0;
  if (open > 0.25) oval(ctx, '#6b2430', x, y, w, 1.5 + open * 3.4);
  else stroke(ctx, INK, 1.8, x - w, y, x + w, y - 0.6);
}

/** Paco: an unironed shirt, trousers with a great deal in them, and one shoe. */
export function drawPaco(ctx: Ctx, x: number, y: number, p: PacoPose): void {
  ctx.save();
  ctx.translate(x, y);
  oval(ctx, 'rgba(30,20,40,0.25)', 0, 1, p.sitting ? 44 : 27, 5);
  ctx.scale(p.face, 1);
  const swing = p.walking ? Math.sin(p.stride) : 0;
  const bob = p.walking ? Math.abs(Math.cos(p.stride)) * 2 : Math.sin(p.clock * 2) * 0.6;
  const cloth = '#56698f';
  const clothDark = '#3c4a6b';
  const skin = '#e9b48c';
  const skinDark = '#c98d68';
  const hip = p.sitting ? -15 : -52 - bob;

  const foot = (fx: number, fy: number, shod: 'shoe' | 'bare' | 'boot', dark: boolean) => {
    if (shod === 'boot') {
      slab(ctx, dark ? '#2f6b3c' : '#3f8a4c', fx - 7, fy - 22, 14, 20, 3);
      slab(ctx, '#3f8a4c', fx - 7, fy - 7, 24, 8, 4);
      slab(ctx, '#e8dfc9', fx - 7, fy - 1, 24, 2.5, 1);
    } else if (shod === 'shoe') {
      slab(ctx, '#7a4a2b', fx - 6, fy - 7, 21, 8, 4);
      slab(ctx, '#4e2d19', fx - 6, fy - 1, 21, 2.5, 1);
    } else {
      slab(ctx, dark ? skinDark : skin, fx - 5, fy - 6, 19, 7, 3.5);
      for (const t of [0, 1, 2]) oval(ctx, skin, fx + 13 - t * 1.5, fy - 1 - t * 1.6, 2);
    }
  };
  const left = p.boot ? 'boot' : 'bare';
  if (p.sitting) {
    stroke(ctx, clothDark, 15, 0, hip + 2, 26, -20, 44, -6);
    foot(48, 0, left, true);
    stroke(ctx, cloth, 16, 0, hip + 4, 30, -10, 48, -4);
    foot(54, 2, 'shoe', false);
  } else {
    const wide = 13 + p.casks * 1.5;
    const lift = (s: number) => Math.max(0, s) * 6;
    const back = [-5 - swing * 15, -lift(-Math.cos(p.stride) * (p.walking ? 1 : 0))];
    const front = [5 + swing * 15, -lift(Math.cos(p.stride) * (p.walking ? 1 : 0))];
    stroke(ctx, clothDark, wide, -5, hip + 4, -5 - swing * 5, hip / 2, back[0], back[1] - 10);
    foot(back[0], back[1], left, true);
    stroke(ctx, cloth, wide, 5, hip + 4, 6 + swing * 7, hip / 2, front[0], front[1] - 10);
    foot(front[0], front[1], 'shoe', false);
    // Four hundred litres of nothing to see here.
    if (p.casks > 0) oval(ctx, clothDark, -13, hip + 16, 9, 15);
    if (p.casks > 1) oval(ctx, cloth, 14, hip + 16, 9, 15);
    if (p.casks > 1) for (const dy of [9, 23]) stroke(ctx, clothDark, 1.6, 8, hip + dy, 21, hip + dy);
  }

  // The arm behind, the shirt, half of it tucked in, and the arm in front.
  const hand = p.talking ? Math.sin(p.clock * 5) * 7 : 0;
  const shoulder = hip - 36;
  stroke(ctx, '#c9803a', 9, -10, shoulder + 5, -15 - swing * 8, shoulder + 22, -11 - swing * 13, shoulder + 36);
  oval(ctx, skinDark, -11 - swing * 13, shoulder + 39, 4.5);
  poly(ctx, '#e59a48', -15, shoulder + 2, -8, shoulder - 3, 9, shoulder - 3, 15, shoulder + 2, 17, hip + 5, 6, hip + 3, -4, hip + 11, -16, hip + 8);
  poly(ctx, '#c9803a', -15, shoulder + 2, -8, shoulder - 3, -3, shoulder - 3, -7, hip + 9, -16, hip + 8);
  for (const dy of [9, 19, 29]) stroke(ctx, '#f6d9a8', 2.6, -14, shoulder + dy, 15.5, shoulder + dy - 1);
  if (p.talking && !p.sitting) stroke(ctx, '#e59a48', 9.5, 11, shoulder + 5, 20, shoulder + 18, 28, shoulder + 10 + hand);
  else stroke(ctx, '#e59a48', 9.5, 11, shoulder + 5, 15 + swing * 7, shoulder + 21, 13 + swing * 13, shoulder + 35);
  oval(ctx, skin, p.talking && !p.sitting ? 31 : 13 + swing * 13, p.talking && !p.sitting ? shoulder + 7 + hand : shoulder + 38, 5);

  // The head: hair that slept on a beach, a nose with opinions.
  const hy = shoulder - 19;
  slab(ctx, skinDark, -5, shoulder - 9, 10, 10, 3);
  oval(ctx, '#33231f', -3, hy - 6, 17, 16);
  for (const [dx, dy, r] of [[-15, -8, 6], [-9, -19, 7], [1, -21, 7], [10, -17, 6], [-17, 2, 5]]) oval(ctx, '#33231f', dx, hy + dy, r);
  for (const [dx, dy] of [[-10, -20], [1, -23]]) oval(ctx, '#5a3f34', dx, hy + dy, 3.4, 2.4);
  oval(ctx, skin, 2, hy, 14, 16);
  poly(ctx, '#c79a7c', -9, hy + 5, 15, hy + 5, 11, hy + 13, 3, hy + 16.5, -6, hy + 12);
  oval(ctx, skinDark, -11, hy + 1, 3.6, 4.6);
  const shut = Math.sin(p.clock * 1.7) > 0.985 || (p.sitting && !p.talking);
  for (const ex of [3, 11]) {
    if (shut) stroke(ctx, INK, 1.5, ex - 3, hy - 2, ex + 3, hy - 2);
    else {
      oval(ctx, '#ffffff', ex, hy - 3, 3.4, 4);
      oval(ctx, INK, ex + 1, hy - 2.6, 1.6, 2);
    }
  }
  stroke(ctx, '#33231f', 2.4, -1, hy - 10, 6, hy - 9);
  stroke(ctx, '#33231f', 2.4, 9, hy - 9, 15, hy - 11);
  poly(ctx, '#f2c39c', 7, hy - 2, 19, hy + 5, 8, hy + 6);
  oval(ctx, '#e59f7f', 15, hy + 4, 4.6, 3.8);
  mouth(ctx, 8, hy + 11, 4.5, p.talking, p.clock);
  ctx.restore();
}

/** Captain Montserrat McTavish, built like a harbour wall. */
export function drawCaptain(ctx: Ctx, x: number, y: number, talking: boolean, clock: number): void {
  ctx.save();
  ctx.translate(x, y);
  oval(ctx, 'rgba(30,20,40,0.25)', 0, 0, 30, 5);
  for (const dx of [-12, 5]) slab(ctx, '#2d2b33', dx - 3, -18, 15, 19, 3);
  const breath = Math.sin(clock * 1.6) * 0.6;
  poly(ctx, '#d9a321', -23, -12, -20, -68 - breath, 20, -68 - breath, 25, -12);
  poly(ctx, '#f2c23c', -23, -12, -20, -68 - breath, 2, -68 - breath, 4, -12);
  stroke(ctx, '#a87a12', 1.6, 4, -66, 5, -14);
  for (const dy of [-56, -42, -28]) oval(ctx, '#7c5a10', 0, dy, 2.2);
  const hand = talking ? Math.sin(clock * 4) * 5 : 0;
  stroke(ctx, '#d9a321', 11, 19, -62, 27, -44, 14, -36);
  oval(ctx, '#e2a184', 12, -36, 5);
  stroke(ctx, '#f2c23c', 11, -19, -62, -27, -46, talking ? -30 : -17, (talking ? -54 : -34) + hand);
  oval(ctx, '#f0b799', talking ? -31 : -15, (talking ? -58 : -34) + hand, 5);
  // A mug that says nothing, but thinks it.
  slab(ctx, '#f6f2e6', 5, -48, 11, 12, 2);
  stroke(ctx, '#f6f2e6', 2, 16, -45, 20, -42, 16, -39);
  const hy = -86 - breath;
  oval(ctx, '#d9d3cb', 2, hy + 1, 18, 17);
  oval(ctx, '#d9d3cb', 16, hy + 11, 7);
  oval(ctx, '#f0b799', -2, hy, 15, 16);
  oval(ctx, '#e58f7d', -11, hy + 6, 4, 3);
  oval(ctx, '#e58f7d', 6, hy + 6, 4, 3);
  for (const ex of [-9, 1]) {
    oval(ctx, '#ffffff', ex, hy - 2, 3.2, 3.6);
    oval(ctx, INK, ex - 1, hy - 1.6, 1.6, 1.9);
  }
  stroke(ctx, '#a9a29a', 2.6, -14, hy - 8, -6, hy - 7);
  stroke(ctx, '#a9a29a', 2.6, -1, hy - 7, 6, hy - 9);
  oval(ctx, '#e29a80', -7, hy + 4, 4, 4.4);
  mouth(ctx, -5, hy + 11, 5, talking, clock);
  slab(ctx, '#1f3350', -18, hy - 18, 36, 11, 4);
  oval(ctx, '#2f4c74', -2, hy - 19, 20, 8);
  slab(ctx, '#14233a', -24, hy - 10, 26, 4.5, 2);
  oval(ctx, '#f0c04c', -8, hy - 14, 3.4);
  ctx.restore();
}

/** Auld Jaume, his barrel and his rod. */
export function drawFisher(ctx: Ctx, x: number, y: number, talking: boolean, clock: number, sway: number): void {
  ctx.save();
  ctx.translate(x, y);
  oval(ctx, 'rgba(30,20,40,0.25)', 0, 0, 32, 5);
  drawCask(ctx, 0, 0, 0.55, '');
  stroke(ctx, '#38444a', 13, -4, -48, 20, -44, 24, -10);
  slab(ctx, '#2f6b3c', 17, -16, 22, 14, 4);
  poly(ctx, '#2f5d73', -19, -44, -15, -82, 13, -82, 18, -44);
  poly(ctx, '#3f7a94', -19, -44, -15, -82, -1, -82, 0, -44);
  for (const dy of [-74, -62, -50]) stroke(ctx, '#d9e4e4', 2.4, -16, dy, 15, dy);
  const tip = Math.sin(clock * 1.3) * 2 * sway;
  stroke(ctx, '#7a5a34', 3, 6, -52, 40, -92, 78, -106 + tip);
  stroke(ctx, 'rgba(255,255,255,0.7)', 1, 78, -106 + tip, 82, -72);
  oval(ctx, '#d8402f', 82, -70 + tip, 3.4);
  stroke(ctx, '#3f7a94', 10, 10, -76, 20, -60, 11, -54);
  oval(ctx, '#d99f7c', 10, -54, 5);
  oval(ctx, '#d99f7c', 2, -96, 14, 15);
  poly(ctx, '#f4f1ea', -11, -95, 16, -92, 17, -76, 6, -66, -6, -74);
  oval(ctx, '#f4f1ea', -9, -92, 5, 7);
  mouth(ctx, 8, -85, 4.5, talking, clock);
  stroke(ctx, INK, 1.7, 1, -99, 6, -99);
  stroke(ctx, INK, 1.7, 10, -99, 14, -99);
  oval(ctx, '#c9805f', 13, -94, 4.6, 4);
  poly(ctx, '#a83a33', -14, -101, -12, -114, 4, -121, 17, -112, 18, -102);
  poly(ctx, '#c9524a', -14, -101, -12, -114, 4, -121, 3, -102);
  slab(ctx, '#7d2925', -16, -104, 36, 5, 2);
  ctx.restore();
}

/** A pile of left boots. */
export function drawBoots(ctx: Ctx, x: number, y: number): void {
  const colours = ['#3f8a4c', '#7a4a2b', '#33353f', '#a8482f', '#5a6b8a', '#8a7a3f', '#4e2d19'];
  const at = [[-20, 0], [-4, 1], [12, 0], [24, -1], [-12, -13], [5, -14], [17, -12], [-2, -27]];
  oval(ctx, 'rgba(30,20,40,0.25)', x + 2, y, 32, 5);
  at.forEach(([dx, dy], i) => {
    ctx.save();
    ctx.translate(x + dx, y + dy);
    ctx.rotate([-0.3, 0.2, -0.1, 0.5, 0.4, -0.5, 0.2, -0.15][i]);
    slab(ctx, colours[i % colours.length], -5, -18, 10, 17, 2);
    slab(ctx, colours[i % colours.length], -5, -6, 17, 7, 3);
    slab(ctx, 'rgba(255,255,255,0.18)', -5, -18, 4, 15, 2);
    slab(ctx, 'rgba(0,0,0,0.35)', -5, -0.5, 17, 2, 1);
    ctx.restore();
  });
}

export function drawCask(ctx: Ctx, x: number, y: number, size: number, words: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  oval(ctx, 'rgba(30,20,40,0.25)', 2, -1, 34, 6);
  const body = (from: number, to: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(from * 0.84, -78);
    ctx.quadraticCurveTo(from * 1.16, -40, from * 0.84, -2);
    ctx.quadraticCurveTo((from + to) * 0.42, 4, to * 0.84, -2);
    ctx.quadraticCurveTo(to * 1.16, -40, to * 0.84, -78);
    ctx.fill();
  };
  body(-29, 29, '#8f5b2f');
  body(-29, 6, '#b67a43');
  body(-29, -14, '#cc9256');
  for (const s of [-17, -5, 7, 18]) {
    ctx.strokeStyle = 'rgba(70,38,15,0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(s * 0.84, -77);
    ctx.quadraticCurveTo(s * 1.16, -40, s * 0.84, -1);
    ctx.stroke();
  }
  for (const [hy, hw] of [[-68, 27.4], [-54, 29.6], [-22, 29.6], [-9, 27]]) {
    ctx.strokeStyle = '#4d5157';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-hw, hy);
    ctx.quadraticCurveTo(0, hy + 7, hw, hy);
    ctx.stroke();
    ctx.strokeStyle = '#8c9299';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-hw, hy - 1.4);
    ctx.quadraticCurveTo(-hw / 2, hy + 3, -4, hy + 2.4);
    ctx.stroke();
  }
  oval(ctx, '#6e431f', 0, -78, 24.4, 6.5);
  oval(ctx, words ? '#c58d52' : '#2f1c10', 0, -78, 20.5, 4.8);
  if (words) {
    ctx.fillStyle = '#fff6dc';
    ctx.textAlign = 'center';
    const rows = words.split(' ');
    ctx.font = `800 ${Math.min(13, 72 / Math.max(...rows.map(r => r.length)))}px system-ui, sans-serif`;
    rows.forEach((row, i) => ctx.fillText(row, 0, -39 + i * 11));
  }
  ctx.restore();
}

/** The cow, on her towel, in her sunglasses. */
export function drawCow(ctx: Ctx, x: number, y: number, talking: boolean, clock: number): void {
  ctx.save();
  ctx.translate(x, y);
  oval(ctx, 'rgba(30,20,40,0.22)', 0, -2, 70, 7);
  const breath = Math.sin(clock * 1.4) * 1.2;
  oval(ctx, '#8f4a1e', 18, -30 - breath, 50, 28);
  oval(ctx, '#b8622b', 14, -34 - breath, 46, 23);
  for (let i = 0; i < 9; i++) stroke(ctx, i % 2 ? '#8f4a1e' : '#cf7a3c', 3.6, -22 + i * 10, -40 - Math.sin(i * 0.4) * 9 - breath, -26 + i * 10, -17);
  stroke(ctx, '#8f4a1e', 5, 64, -34, 76, -22, 72, -10);
  oval(ctx, '#8f4a1e', 71, -7, 5, 7);
  for (const dx of [-8, 34]) {
    stroke(ctx, '#a5561f', 12, dx, -12, dx - 20, -7);
    slab(ctx, '#3a2a22', dx - 31, -12, 11, 10, 3);
  }
  // The head, all fringe, with the horns coming out at the sides of it.
  const hy = -62 - breath;
  stroke(ctx, '#efe3c6', 7, -34, hy - 10, -60, hy - 14, -68, hy - 28);
  stroke(ctx, '#efe3c6', 7, -8, hy - 10, 16, hy - 14, 25, hy - 28);
  stroke(ctx, '#7c6a4c', 4, -67, hy - 24, -68, hy - 28);
  stroke(ctx, '#7c6a4c', 4, 24, hy - 24, 25, hy - 28);
  for (const [dx, t] of [[-46, 0.5], [3, -0.5]]) oval(ctx, '#a5561f', dx, hy, 12, 6, t);
  oval(ctx, '#b8622b', -21, hy + 5, 22, 25);
  oval(ctx, '#f0c7ac', -22, hy + 23, 15, 11);
  oval(ctx, '#8a4b3a', -28, hy + 20, 2.4, 3);
  oval(ctx, '#8a4b3a', -16, hy + 20, 2.4, 3);
  mouth(ctx, -22, hy + 29, 6, talking, clock);
  for (const dx of [-32, -11]) {
    slab(ctx, '#1f1c26', dx - 9, hy + 0, 18, 13, 5);
    stroke(ctx, '#7f8ba0', 2, dx - 5, hy + 4, dx - 1, hy + 3);
  }
  stroke(ctx, '#1f1c26', 3, -25, hy + 4, -18, hy + 4);
  for (let i = 0; i < 9; i++) stroke(ctx, i % 2 ? '#cf7a3c' : '#a5561f', 5, -23 + (i - 4) * 2, hy - 19, -22 + (i - 4) * 5.4, hy + 1 - Math.abs(i - 4));
  ctx.restore();
}

export function drawTowel(ctx: Ctx): void {
  poly(ctx, '#d9443f', 484, 276, 598, 272, 606, 300, 476, 306);
  for (let i = 0; i < 4; i++) poly(ctx, '#f7ecd2', 500 + i * 28, 275.5 - i, 513 + i * 28, 275 - i, 513 + i * 30, 304.6 - i * 1.4, 498 + i * 30, 305.2 - i * 1.4);
}

export function drawTin(ctx: Ctx, x: number, y: number): void {
  slab(ctx, '#7c8791', x - 17, y - 11, 34, 12, 4);
  slab(ctx, '#f0c04c', x - 17, y - 9, 34, 6);
  oval(ctx, '#c4cdd3', x, y - 12, 17, 4.6);
  poly(ctx, '#3f7fa0', x - 9, y - 12, x + 4, y - 14.5, x + 10, y - 12, x + 4, y - 9.5);
  oval(ctx, '#8d979f', x + 12, y - 13, 3, 1.5);
}

/** The seagull, who saw everything. */
export function drawGull(ctx: Ctx, x: number, y: number, laughing: boolean, clock: number): void {
  ctx.save();
  ctx.translate(x, y);
  slab(ctx, '#6b5946', -5, -6, 10, 22, 2);
  slab(ctx, '#87725a', -5, -6, 5, 22, 2);
  const back = laughing ? -0.5 + Math.sin(clock * 18) * 0.12 : 0;
  for (const dx of [-3, 3]) stroke(ctx, '#e8963c', 1.8, dx, -6, dx, -12);
  oval(ctx, '#f6f6f2', 0, -20, 15, 9, -0.15);
  poly(ctx, '#8f9ba6', -6, -26, 12, -22, 22, -15, 2, -15);
  poly(ctx, '#33353f', 14, -20, 24, -14, 13, -15);
  ctx.translate(-10, -27);
  ctx.rotate(back);
  oval(ctx, '#ffffff', 0, -4, 7.5, 7);
  oval(ctx, '#f0c04c', -2, -6, 2.3);
  oval(ctx, INK, -2.4, -6, 1.1);
  stroke(ctx, INK, 1.4, -5, -9, 0, -8.6);
  poly(ctx, '#f0a83c', -6, -5, -18, -3, -6, -1);
  if (laughing) poly(ctx, '#d9832a', -6, -1, -15, 6, -5, 2);
  ctx.restore();
}

/** What Paco sees when he looks at a cow. */
export function drawSteak(ctx: Ctx, x: number, y: number, clock: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(Math.cos(clock * 1.8), 1);
  oval(ctx, '#7a2f22', 0, 2, 47, 32, 0.25);
  oval(ctx, '#f3e2c6', 0, 0, 46, 31, 0.25);
  oval(ctx, '#b5483a', -1, 1, 40, 25, 0.25);
  oval(ctx, '#cf6250', -8, -4, 26, 14, 0.25);
  stroke(ctx, '#f3e2c6', 7, 16, -14, 13, 2, 21, 13);
  for (const dx of [-26, -12, 2]) stroke(ctx, '#6b2a1d', 3, dx, 15, dx + 12, -14);
  ctx.restore();
}

export function drawSheep(ctx: Ctx, x: number, y: number, turn: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  for (const dx of [-9, -3, 5, 10]) stroke(ctx, '#33353f', 3, dx, 6, dx + 1, 16);
  for (const [dx, dy, r] of [[-10, 0, 9], [0, -4, 10], [10, 0, 9], [0, 4, 10]]) oval(ctx, '#f3f0e6', dx, dy, r);
  oval(ctx, '#33353f', 19, -3, 7, 6);
  oval(ctx, '#ffffff', 21, -5, 2);
  ctx.restore();
}
