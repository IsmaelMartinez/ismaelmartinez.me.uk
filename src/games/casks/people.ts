/** Everybody who can move, each standing on the point given. */
import { at, oval, poly, slab, stroke, under, type Ctx } from './brush';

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
export function drawPaco(ctx: Ctx, x: number, y: number, p: PacoPose, aloft = false): void {
  ctx.save();
  ctx.translate(x, y);
  if (!aloft) oval(ctx, 'rgba(30,20,40,0.28)', 3, 1, p.sitting ? 44 : 27, 5);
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

export function drawTowel(ctx: Ctx, x: number, y: number): void {
  at(ctx, x, y, 0.92, () => {
    poly(ctx, '#d9443f', -56, -26, 56, -30, 64, -2, -64, 4);
    for (let i = 0; i < 4; i++) poly(ctx, '#f7ecd2', -40 + i * 27, -26.6 - i, -27 + i * 27, -27 - i, -27 + i * 29, 2.4 - i * 1.4, -42 + i * 29, 3 - i * 1.4);
    poly(ctx, 'rgba(60,20,40,0.2)', -64, 4, 64, -2, 64, 1, -64, 7);
  });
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
  ctx.translate(x, y + 8);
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

/** Pancetta, seen for the first time in months. */
export function drawPancetta(ctx: Ctx, clock: number): void {
  for (let i = 0; i < 3; i++) {
    at(ctx, (i - 1) * 27, Math.sin(clock * 2 + i) * 4, 1, () => {
      const wave = (k: number) => Math.sin(k * 0.13 + clock * 3 + i) * 4;
      for (let y = -36; y < 36; y += 4) slab(ctx, ['#c9524a', '#f7e4d6', '#e08a7a', '#c9524a', '#f7e4d6'][Math.floor((y + 36) / 15)] ?? '#c9524a', -10 + wave(y), y, 21, 5);
    }, -0.15 + i * 0.15);
  }
}

export interface Look {
  /** Upwards of the feet, as part of Paco's own height. */
  tall: number;
  wide?: number;
  top: [string, string];
  legs: [string, string];
  /** A skirt or a kilt, down to a part of the leg. */
  skirt?: [string, string];
  tartan?: string;
  apron?: string;
  sash?: string;
  skin?: [string, string];
  hair: string;
  style: 'short' | 'bun' | 'bald' | 'long' | 'plaits';
  beard?: string;
  hat?: 'cap' | 'beret' | 'tammy' | 'helmet';
  hatColour?: string;
  glasses?: boolean;
  /** Most of the island is in a good mood. */
  cross?: boolean;
  /** Children have more head and less of everything else. */
  child?: boolean;
}

export interface Pose {
  face?: 1 | -1;
  talking?: boolean;
  clock: number;
  arms?: 'down' | 'fold' | 'hips' | 'up' | 'hold';
  stride?: number;
  /** Cut off at the hip, for whoever is behind something. */
  sitting?: boolean;
}

/** Anybody on the island who is not somebody in particular, and several who are. */
export function person(ctx: Ctx, x: number, y: number, look: Look, p: Pose): void {
  const s = look.tall;
  const w = look.wide ?? 1;
  const skin = look.skin ?? ['#e9b48c', '#c98d68'];
  const [light, dark] = look.top;
  if (!p.sitting) under(ctx, x, y, 21 * s * w);
  at(ctx, x, y, s, () => {
    ctx.scale(p.face ?? 1, 1);
    const swing = p.stride === undefined ? 0 : Math.sin(p.stride);
    const breath = Math.sin(p.clock * 1.9 + x) * 0.6;
    const hip = p.sitting ? 0 : look.child ? -34 : -48;
    const shoulder = hip - (look.child ? 25 : 36) - breath;
    if (!p.sitting) {
      for (const k of [1, -1]) {
        const c = k > 0 ? look.legs[1] : look.legs[0];
        stroke(ctx, c, 10, -k * 5, hip + 4, -k * 5 - k * swing * 5, hip / 2, -k * 6 - k * swing * 12, -8);
        slab(ctx, '#33272b', -k * 6 - k * swing * 12 - 5, -7, 17, 7, 3);
      }
    }
    if (look.skirt) {
      const low = p.sitting ? 6 : hip * 0.42;
      poly(ctx, look.skirt[1], -15 * w, hip - 2, 15 * w, hip - 2, 20 * w, low, -20 * w, low);
      poly(ctx, look.skirt[0], -15 * w, hip - 2, 2, hip - 2, 0, low, -20 * w, low);
      if (look.tartan) {
        for (const dx of [-11, -2, 8]) stroke(ctx, look.tartan, 1.5, dx * w, hip, dx * 1.3 * w, low - 1);
        for (const k of [0.35, 0.72]) stroke(ctx, look.tartan, 1.5, -17 * w, hip + (low - hip) * k, 17 * w, hip + (low - hip) * k);
      }
    }
    const lift = p.talking ? Math.sin(p.clock * 5 + x) * 5 : 0;
    if (p.arms === 'up') stroke(ctx, dark, 8.5, -11 * w, shoulder + 5, -18 * w, shoulder - 12, -12 * w, shoulder - 30 + lift);
    else if (p.arms === 'hips') stroke(ctx, dark, 8.5, -11 * w, shoulder + 5, -25 * w, shoulder + 18, -13 * w, hip - 2);
    else if (p.arms !== 'fold') stroke(ctx, dark, 8.5, -11 * w, shoulder + 5, -15 * w - swing * 6, shoulder + 19, -12 * w - swing * 10, shoulder + 32);
    poly(ctx, dark, -14 * w, shoulder + 3, -7 * w, shoulder - 2, 8 * w, shoulder - 2, 14 * w, shoulder + 3, 16 * w, hip + 4, -16 * w, hip + 4);
    poly(ctx, light, -14 * w, shoulder + 3, -7 * w, shoulder - 2, 2, shoulder - 2, 3, hip + 4, -16 * w, hip + 4);
    if (look.sash) slab(ctx, look.sash, -16 * w, hip - 8, 32 * w, 11, 2);
    if (look.apron) {
      slab(ctx, look.apron, -9 * w, shoulder + 11, 19 * w, p.sitting ? -shoulder - 6 : 48, 2);
      slab(ctx, 'rgba(60,40,70,0.13)', 3 * w, shoulder + 11, 7 * w, p.sitting ? -shoulder - 6 : 48, 2);
      stroke(ctx, look.apron, 2, -7 * w, shoulder + 12, -5 * w, shoulder - 1);
      stroke(ctx, look.apron, 2, 8 * w, shoulder + 12, 6 * w, shoulder - 1);
    }
    if (p.arms === 'fold') {
      stroke(ctx, dark, 8.5, -12 * w, shoulder + 6, -13 * w, shoulder + 18, 7 * w, shoulder + 15);
      stroke(ctx, light, 8.5, 12 * w, shoulder + 6, 13 * w, shoulder + 18, -6 * w, shoulder + 19);
      oval(ctx, skin[0], -8 * w, shoulder + 19, 4);
    } else if (p.arms === 'up') {
      stroke(ctx, light, 8.5, 11 * w, shoulder + 5, 20 * w, shoulder - 10, 15 * w, shoulder - 28 - lift);
      oval(ctx, skin[0], 15 * w, shoulder - 32 - lift, 4.4);
      oval(ctx, skin[0], -12 * w, shoulder - 34 + lift, 4.4);
    } else if (p.arms === 'hips') {
      stroke(ctx, light, 8.5, 11 * w, shoulder + 5, 26 * w, shoulder + 18, 14 * w, hip - 2);
    } else if (p.arms === 'hold' || p.talking) {
      stroke(ctx, light, 8.5, 11 * w, shoulder + 5, 18 * w, shoulder + 18, 22 * w, shoulder + 9 + lift);
      oval(ctx, skin[0], 23 * w, shoulder + 6 + lift, 4.4);
    } else {
      stroke(ctx, light, 8.5, 11 * w, shoulder + 5, 15 * w + swing * 6, shoulder + 19, 12 * w + swing * 10, shoulder + 32);
      oval(ctx, skin[0], 12 * w + swing * 10, shoulder + 35, 4.2);
    }
    const hy = shoulder - (look.child ? 17 : 18);
    slab(ctx, skin[1], -4.5, shoulder - 8, 9, 9, 3);
    if (look.style === 'long') slab(ctx, look.hair, -16, hy - 12, 25, 36, 9);
    if (look.style === 'plaits') for (const dx of [-14, 13]) for (const dy of [4, 11, 18]) oval(ctx, look.hair, dx, hy + dy, 4, 4.4);
    if (look.style === 'bun') oval(ctx, look.hair, -6, hy - 19, 8, 7);
    if (look.style !== 'bald') oval(ctx, look.hair, -2.5, hy - 5, 15.5, 15);
    oval(ctx, skin[0], 1.5, hy, 13.5, 15);
    if (look.style !== 'bald') poly(ctx, look.hair, -13, hy - 5, -9, hy - 16, 5, hy - 18, 15, hy - 9, 4, hy - 11, -7, hy - 8);
    else oval(ctx, 'rgba(255,255,255,0.35)', -3, hy - 10, 4.5, 2.5, -0.4);
    oval(ctx, skin[1], -11, hy + 1, 3.2, 4.2);
    if (look.beard) {
      poly(ctx, look.beard, -11, hy + 1, 15, hy + 3, 13, hy + 17, 3, hy + 24, -8, hy + 15);
      oval(ctx, skin[0], 5, hy + 3, 9, 5.4);
    }
    const shut = Math.sin(p.clock * 1.6 + x) > 0.985;
    for (const ex of [2, 10]) {
      if (shut) stroke(ctx, INK, 1.4, ex - 2.6, hy - 2, ex + 2.6, hy - 2);
      else {
        oval(ctx, '#ffffff', ex, hy - 2.6, 3, 3.5);
        oval(ctx, INK, ex + 0.9, hy - 2.2, 1.5, 1.8);
      }
      if (look.glasses) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(ex, hy - 2.4, 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    const brow = look.style === 'bald' ? '#8a7060' : look.hair;
    const tilt = look.cross ? 1.1 : -0.9;
    stroke(ctx, brow, 2, -1, hy - 8.6 - tilt, 5, hy - 8.6 + tilt * 0.8);
    stroke(ctx, brow, 2, 8, hy - 8.6 + tilt * 0.8, 13.5, hy - 8.8 - tilt);
    oval(ctx, skin[1], 13, hy + 3, look.child ? 2.6 : 4, look.child ? 2.2 : 3.4);
    if (p.talking || look.cross) mouth(ctx, 7, hy + 9.4, 3.8, !!p.talking, p.clock + x);
    else stroke(ctx, INK, 1.7, 2.6, hy + 8, 5.4, hy + 10, 8.6, hy + 10, 11.4, hy + 7.8);
    const hc = look.hatColour ?? '#33405a';
    if (look.hat === 'cap') {
      oval(ctx, hc, -1, hy - 13, 16, 7);
      slab(ctx, 'rgba(0,0,0,0.25)', 4, hy - 11, 17, 3.6, 1.8);
    } else if (look.hat === 'beret') {
      oval(ctx, hc, -4, hy - 15, 18, 6.5, -0.12);
      stroke(ctx, hc, 2, -4, hy - 20, -3, hy - 24);
    } else if (look.hat === 'tammy') {
      oval(ctx, hc, -1, hy - 15, 17, 8);
      slab(ctx, '#d9443f', -14, hy - 13, 28, 4, 2);
      oval(ctx, '#d9443f', -1, hy - 23, 3.6);
    } else if (look.hat === 'helmet') {
      ctx.fillStyle = hc;
      ctx.beginPath();
      ctx.ellipse(0, hy - 5, 17, 16, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      oval(ctx, 'rgba(255,255,255,0.5)', -6, hy - 14, 4, 2.4, -0.5);
      stroke(ctx, '#33303a', 1.6, -12, hy - 5, -5, hy + 13);
    }
  });
}

export const CAST: Record<'dolors' | 'quim' | 'granny' | 'lawyer' | 'hamish' | 'nuria' | 'piper' | 'drummer' | 'horn' | 'avia' | 'ferran', Look> = {
  dolors: { cross: true, tall: 0.74, wide: 1.5, top: ['#b8455a', '#8a2f42'], legs: ['#4a3a4a', '#33283a'], apron: '#f6f2e6', hair: '#7a2f22', style: 'bun', skin: ['#f0bfa0', '#d0937a'] },
  quim: { tall: 0.64, wide: 1.15, top: ['#7a8a5a', '#5a6a42'], legs: ['#5a4a3a', '#43372c'], hair: '#8a8290', style: 'short', hat: 'cap', hatColour: '#6a5a4a' },
  granny: { tall: 0.54, wide: 1.1, top: ['#5a4a78', '#42355c'], legs: ['#33283a', '#33283a'], skirt: ['#42355c', '#33283a'], hair: '#e4dfd8', style: 'bun', glasses: true, skin: ['#ecc4a8', '#cf9c80'] },
  lawyer: { cross: true, tall: 0.56, top: ['#3a3f52', '#2a2e3f'], legs: ['#2a2e3f', '#20232f'], hair: '#33241f', style: 'short', glasses: true, skin: ['#ecc4a8', '#cf9c80'] },
  hamish: { cross: true, tall: 0.84, wide: 1.45, top: ['#f1eadb', '#cfc5b0'], legs: ['#e9b48c', '#c98d68'], skirt: ['#3f6f5a', '#2a4f42'], tartan: '#d9a33f', hair: '#c9642c', style: 'short', beard: '#c9642c', hat: 'tammy', hatColour: '#2a4f6a' },
  nuria: { cross: true, tall: 0.5, top: ['#8a2f42', '#661f30'], legs: ['#f1eadb', '#cfc5b0'], sash: '#241d28', hair: '#4a2f22', style: 'plaits', hat: 'helmet', hatColour: '#f0c04c', child: true },
  piper: { tall: 0.62, wide: 1.1, top: ['#3f5a7a', '#2c425c'], legs: ['#f1eadb', '#cfc5b0'], skirt: ['#8a2f42', '#661f30'], tartan: '#f0c04c', hair: '#33241f', style: 'short', beard: '#33241f', hat: 'beret', hatColour: '#241d28' },
  drummer: { tall: 0.6, top: ['#d9534a', '#a83a38'], legs: ['#3a3f52', '#2a2e3f'], hair: '#d9b060', style: 'long' },
  horn: { tall: 0.64, wide: 1.25, top: ['#e0b04c', '#b98528'], legs: ['#5a4a3a', '#43372c'], hair: '#8a7060', style: 'bald', beard: '#e4dfd8' },
  avia: { cross: true, tall: 1.24, wide: 1.2, top: ['#33283a', '#241d28'], legs: ['#241d28', '#241d28'], apron: '#d9cfe0', hair: '#f1ece4', style: 'bun', glasses: true, skin: ['#ecc4a8', '#cf9c80'] },
  ferran: { tall: 1.2, top: ['#c4e0e4', '#9cc3cc'], legs: ['#9cc3cc', '#9cc3cc'], hair: '#e9f6f6', style: 'short', beard: '#e9f6f6', skin: ['#d3ecee', '#a9cfd6'] }
};

/** Whoever happens to be passing. */
export function passer(i: number): Look {
  const tops: [string, string][] = [['#4f86a8', '#386480'], ['#c9625a', '#9c4540'], ['#7fae6a', '#5a8248'], ['#e0b04c', '#b38530'], ['#8a6aa8', '#654c80'], ['#e8e0cc', '#c4baa2']];
  const hair = ['#33241f', '#8a5a2f', '#d9b060', '#8a8290', '#c9642c'];
  return {
    tall: 0.5 + (i % 3) * 0.035, wide: 0.9 + (i % 4) * 0.13, top: tops[i % 6], legs: [['#4a4a5e', '#33334a'], ['#6a5a4a', '#4d4136']][i % 2] as [string, string],
    skirt: i % 3 === 1 ? tops[(i + 2) % 6] : undefined, hair: hair[i % 5], style: (['short', 'long', 'bun', 'bald'] as const)[i % 4],
    hat: ([undefined, 'cap', undefined, 'beret', 'tammy'] as const)[i % 5], hatColour: ['#6a5a4a', '#33405a', '#8a2f42'][i % 3], beard: i % 7 === 3 ? hair[i % 5] : undefined
  };
}

/** The donkey: wet through, and at peace with it. */
export function drawDonkey(ctx: Ctx, x: number, y: number, talking: boolean, clock: number): void {
  under(ctx, x + 6, y, 42);
  at(ctx, x, y, 0.72, () => {
    oval(ctx, 'rgba(90,150,180,0.55)', 8, 2, 62, 7);
    for (const [dx, c] of [[-14, '#5f5a66'], [38, '#5f5a66'], [-24, '#8a8492'], [30, '#8a8492']] as const) {
      stroke(ctx, c, 10, dx, -34, dx, -4);
      slab(ctx, '#33303a', dx - 6, -6, 12, 7, 2);
    }
    oval(ctx, '#77717f', 8, -48, 42, 23);
    oval(ctx, '#9a94a2', 2, -54, 36, 15);
    stroke(ctx, '#77717f', 4, 46, -56, 58, -38 + Math.sin(clock * 2) * 5);
    oval(ctx, '#33303a', 59, -33 + Math.sin(clock * 2) * 5, 4, 7);
    poly(ctx, '#8a8492', -20, -64, -36, -92, -18, -96, 0, -58);
    const nod = Math.sin(clock * 1.3) * 2;
    for (const [dx, t] of [[-34, -0.35], [-20, 0.12]]) {
      oval(ctx, '#77717f', dx, -120 + nod, 6, 17, t);
      oval(ctx, '#d9b0b0', dx, -118 + nod, 2.8, 11, t);
    }
    oval(ctx, '#8a8492', -30, -96 + nod, 15, 16);
    oval(ctx, '#e4dfe0', -44, -86 + nod, 15, 11, 0.25);
    oval(ctx, '#5a5060', -52, -89 + nod, 2, 2.6);
    mouth(ctx, -48, -80 + nod, 6, talking, clock);
    // One of them winks.
    oval(ctx, '#ffffff', -36, -100 + nod, 4, 4.6);
    oval(ctx, INK, -37, -99 + nod, 2, 2.4);
    if (Math.sin(clock * 0.9) > 0.8) oval(ctx, '#77717f', -36, -100 + nod, 4.4, 5);
    for (let i = 0; i < 6; i++) stroke(ctx, '#4a4452', 4, -18 + i * 4, -106 + i * 8, -12 + i * 4, -100 + i * 8);
    for (let i = 0; i < 7; i++) {
      const t = (clock * 0.8 + i * 0.29) % 1;
      stroke(ctx, `rgba(150,210,232,${1 - t})`, 2, -30 + i * 12, -34 + t * 30, -30 + i * 12, -29 + t * 30);
    }
  });
}

export function drawCrab(ctx: Ctx, x: number, y: number, clock: number, holds: 'bottle' | 'thistle'): void {
  at(ctx, x, y, 1, () => {
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) stroke(ctx, '#b8432f', 1.9, s * 7, -3, s * (12 + i * 2), -6 + i * 3, s * (14 + i * 2), 1 + i);
    oval(ctx, '#b8432f', 0, -5, 11, 6.5);
    oval(ctx, '#e8694a', -1.4, -6.4, 9, 4.4);
    for (const dx of [-3.4, 3.4]) {
      stroke(ctx, '#b8432f', 1.4, dx, -10, dx, -14);
      oval(ctx, '#ffffff', dx, -15, 2.4);
      oval(ctx, INK, dx + 0.6, -15, 1.1);
    }
    const lift = Math.sin(clock * 2.4) * 1.6;
    stroke(ctx, '#e8694a', 2.8, 9, -7, 16, -12 + lift);
    stroke(ctx, '#e8694a', 2.8, -9, -7, -15, -10 - lift);
    if (holds === 'bottle') {
      at(ctx, 19, -16 + lift, 1, () => {
        slab(ctx, '#4f9a7a', -4.4, -13, 9, 19, 3);
        slab(ctx, '#4f9a7a', -1.6, -20, 3.4, 8, 1);
        slab(ctx, '#c99a60', -1.6, -22, 3.4, 4, 1);
        slab(ctx, '#fdf3d6', -2.6, -9, 5.4, 12, 1);
        slab(ctx, 'rgba(255,255,255,0.5)', -3.4, -11, 1.2, 14, 0.6);
      }, 0.35);
    } else {
      stroke(ctx, '#3f7046', 1.6, 17, -13 + lift, 20, -28 + lift);
      oval(ctx, '#4f8a52', 20, -28 + lift, 3);
      for (let i = -2; i <= 2; i++) stroke(ctx, '#c77be0', 1.3, 20, -29 + lift, 20 + i * 1.7, -34 + lift);
    }
    oval(ctx, '#e8694a', 17, -13 + lift, 4, 3.2);
    oval(ctx, '#e8694a', -16, -11 - lift, 4, 3.2);
  });
}

/** The human tower: a base of uncles, and floors on it. `floors` is four, or seven and a girl. */
export function drawTower(ctx: Ctx, x: number, y: number, up: boolean, talking: boolean, clock: number): void {
  const sway = Math.sin(clock * 1.7) * (up ? 1.5 : 0.7);
  const man = (mx: number, my: number, i: number, arms: 'up' | 'down') => {
    at(ctx, mx, my, 0.36, () => {
      const shirt = i % 2 ? '#a83a4a' : '#8a2f42';
      for (const dx of [-5, 5]) stroke(ctx, dx < 0 ? '#cfc5b0' : '#f1eadb', 10, dx, -40, dx * 1.3, -2);
      if (arms === 'up') {
        for (const s of [-1, 1]) stroke(ctx, s < 0 ? '#661f30' : shirt, 9, s * 12, -76, s * 24, -86, s * 16, -104);
      }
      slab(ctx, '#661f30', -15, -82, 30, 42, 6);
      slab(ctx, shirt, -15, -82, 18, 42, 6);
      slab(ctx, '#241d28', -16, -48, 32, 12, 2);
      oval(ctx, ['#e9b48c', '#d9a070', '#f0c4a4'][i % 3], 0, -94, 12, 13);
      oval(ctx, ['#33241f', '#6a4a30', '#8a8290', '#a5602c'][i % 4], 0, -101, 13, 8);
      for (const ex of [-4, 4]) oval(ctx, INK, ex, -93, 1.7, 2);
      if (i % 3 === 0) slab(ctx, '#d9443f', -13, -103, 26, 5, 2);
    });
  };
  const step = 27;
  const plan = up ? [4, 4, 3, 3, 2, 2] : [4, 3];
  // Upper floors first, so each stands behind the shoulders that hold it.
  for (let f = plan.length - 1; f >= 0; f--) {
    const n = plan[f];
    const fy = y - 38 - f * step * 0.92;
    const lean = sway * f * 0.8;
    for (let i = 0; i < n; i++) man(x + (i - (n - 1) / 2) * 12.6 + lean, fy, f * 5 + i, 'up');
  }
  if (up) {
    const ny = y - 38 - plan.length * step * 0.92;
    person(ctx, x + sway * 5, ny, { ...CAST.nuria, tall: 0.36 }, { clock, arms: 'up', sitting: false });
  }
  // The base: everybody's uncle, pushing inwards.
  under(ctx, x, y, 52);
  for (let i = 0; i < 7; i++) {
    const lx = x + (i - 3) * 12;
    for (const dx of [-3, 3]) stroke(ctx, dx < 0 ? '#f1eadb' : '#cfc5b0', 4.6, lx + dx, y - 14, lx + dx * 1.2, y - 2);
    slab(ctx, '#33272b', lx - 6, y - 3, 12, 4, 2);
  }
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 8 - r; i++) {
      const mx = x + (i - (7 - r) / 2) * 12.4;
      const my = y - 32 + r * 9;
      const k = r * 8 + i;
      const strain = Math.sin(clock * 3 + k) * 0.8;
      oval(ctx, k % 2 ? '#a83a4a' : '#7a2638', mx, my + 6, 9, 11);
      stroke(ctx, '#e9b48c', 3, mx - 5, my, x + (mx - x) * 0.55, my - 13);
      oval(ctx, ['#e9b48c', '#d9a070', '#f0a890'][k % 3], mx, my - 7 + strain, 5, 5.6);
      oval(ctx, ['#33241f', '#6a4a30', '#8a8290', '#a5602c', '#e4dfd8'][k % 5], mx, my - 10.6 + strain, 5.4, 3.2);
    }
  }
  if (talking) oval(ctx, '#6b2430', x, y - 18, 2.6, 1.6 + Math.abs(Math.sin(clock * 12)) * 2);
}

/** His hat, wherever it is, and the cushions. */
export function drawHat(ctx: Ctx, x: number, y: number, tenant: boolean): void {
  at(ctx, x, y, 1, () => {
    if (tenant) {
      oval(ctx, '#d9534a', -9, -9, 7, 3.6, 0.2);
      oval(ctx, '#4f86a8', 8, -9, 7, 3.6, -0.2);
    }
    oval(ctx, '#4a3322', 0, 0, 17, 4.6);
    oval(ctx, '#6d4b31', -1, -1, 16, 3.6);
    slab(ctx, '#6d4b31', -9, -12, 18, 12, 4);
    slab(ctx, '#8b6545', -9, -12, 8, 12, 4);
    slab(ctx, '#c9453d', -9, -5, 18, 3.4);
  }, 0.08);
}

/** Àvia Morag's dog, who the house belongs to. */
export function drawDog(ctx: Ctx, x: number, y: number, talking: boolean, clock: number): void {
  at(ctx, x, y, 1, () => {
    under(ctx, 0, 0, 34);
    oval(ctx, '#6a4a38', 8, -20, 25, 20);
    oval(ctx, '#8b6548', 3, -25, 19, 14);
    stroke(ctx, '#6a4a38', 6, 30, -14, 43, -24 + Math.sin(clock * 9) * 7);
    for (const dx of [-10, 6]) slab(ctx, '#8b6548', dx - 5, -16, 10, 17, 4);
    oval(ctx, '#8b6548', -10, -48, 17, 16);
    oval(ctx, '#e9dcc4', -19, -42, 12, 9);
    for (const [dx, t] of [[-22, 0.5], [6, -0.4]]) oval(ctx, '#4e3527', dx, -50, 6, 13, t);
    const sniff = talking ? Math.sin(clock * 20) * 0.8 : 0;
    oval(ctx, '#33241f', -27, -45 + sniff, 4.4, 3.4);
    for (const dx of [-14, -4]) {
      oval(ctx, '#ffffff', dx, -53, 3.2, 3.6);
      oval(ctx, INK, dx - 1, -52.4, 1.7, 2);
    }
    stroke(ctx, INK, 1.4, -24, -38, -16, -36);
    if (talking) stroke(ctx, '#d98a8a', 4, -20, -36, -20, -30);
    slab(ctx, '#c9453d', -20, -35, 20, 4, 2);
  });
}
