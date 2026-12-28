/** The harbour: a town that has slid down a hill and been stopped by a ferry. */
import { hash01 } from '../engine';
import { at, fade, flowers, front, lamp, oval, poly, rock, slab, stroke, tuft, under, words, type Ctx } from './brush';
import { lighthouse, manor } from './beach';
import { H, WIDTH } from './places';

const WIDE = WIDTH.harbour;

/** The hill the town is built up, roof over roof. */
function town(ctx: Ctx, x0: number, x1: number, base: number, rows: number, seed: number): void {
  const paint = ['#f0d9a4', '#e79a86', '#a9cbd0', '#f4efe2', '#d8b06f', '#b9cf9c', '#e8c0b0', '#c3b6d6'];
  const roofs = ['#a5523f', '#8a4a40', '#6b6474', '#b8694a'];
  for (let r = rows - 1; r >= 0; r--) {
    const y = base - r * 19;
    for (let x = x0 + hash01(seed, r) * 10 + r * 6; x < x1 - r * 5; ) {
      const i = Math.round(x) + r * 131 + seed;
      const w = 18 + hash01(i, 1) * 13;
      const h = 18 + hash01(i, 2) * 13;
      const c = paint[Math.floor(hash01(i, 3) * paint.length)];
      slab(ctx, c, x, y - h, w, h);
      poly(ctx, 'rgba(60,40,80,0.2)', x + w, y - h, x + w, y, x + w * 0.66, y, x + w * 0.7, y - h);
      const roof = roofs[Math.floor(hash01(i, 4) * roofs.length)];
      poly(ctx, roof, x - 1.5, y - h + 1, x + w * 0.3, y - h - 8, x + w * 0.75, y - h - 8, x + w + 1.5, y - h + 1);
      poly(ctx, 'rgba(255,255,255,0.17)', x - 1.5, y - h + 1, x + w * 0.3, y - h - 8, x + w * 0.45, y - h - 8, x + w * 0.2, y - h + 1);
      if (hash01(i, 5) > 0.55) slab(ctx, '#7d6658', x + w * 0.6, y - h - 13, 3.5, 7);
      for (let k = 0; k < Math.floor(w / 9); k++) {
        slab(ctx, hash01(i + k, 6) > 0.6 ? '#ffd98a' : '#4f6672', x + 4 + k * 8, y - h + 6, 3, 4.5);
        if (h > 24) slab(ctx, hash01(i + k, 7) > 0.7 ? '#ffd98a' : '#4f6672', x + 4 + k * 8, y - h + 15, 3, 4.5);
      }
      x += w + 1;
    }
  }
}

/** The whole of The Other One, patched along its length. */
export function ferry(ctx: Ctx): void {
  poly(ctx, '#7d2a31', 1146, 184, 1674, 176, 1652, 236, 1190, 236);
  poly(ctx, '#b8433f', 1146, 184, 1674, 176, 1669, 194, 1160, 202);
  poly(ctx, '#d86a58', 1146, 184, 1674, 176, 1672, 181, 1150, 189);
  slab(ctx, '#28455a', 1186, 226, 470, 12);
  // Upper works, deck over deck.
  poly(ctx, '#f6f2e6', 1212, 183, 1220, 150, 1640, 144, 1646, 177);
  poly(ctx, '#cfcabd', 1212, 183, 1214, 174, 1644, 168, 1646, 177);
  poly(ctx, '#fdfaf0', 1262, 149, 1270, 118, 1560, 114, 1566, 145);
  poly(ctx, '#cfcabd', 1262, 149, 1264, 142, 1565, 138, 1566, 145);
  poly(ctx, '#f6f2e6', 1292, 117, 1300, 92, 1392, 90, 1396, 116);
  slab(ctx, '#28455a', 1304, 97, 84, 10, 2);
  for (let i = 0; i < 6; i++) stroke(ctx, '#f6f2e6', 1.4, 1318 + i * 13, 97, 1318 + i * 13, 107);
  for (let i = 0; i < 15; i++) {
    oval(ctx, '#8d8778', 1236 + i * 27, 162, 6);
    oval(ctx, i % 4 === 1 ? '#ffd98a' : '#37566a', 1236 + i * 27, 162, 4.6);
    oval(ctx, 'rgba(255,255,255,0.5)', 1234 + i * 27, 160, 1.6);
  }
  for (let i = 0; i < 12; i++) slab(ctx, i % 5 === 2 ? '#ffd98a' : '#4d7488', 1280 + i * 23, 124, 14, 10, 1.5);
  // Rails, lifeboats, lifebelts.
  for (const [x0, x1, y] of [[1222, 1262, 149], [1566, 1640, 143], [1396, 1560, 113], [1158, 1212, 183]]) {
    stroke(ctx, '#e8e2d2', 1.2, x0, y - 9, x1, y - 10);
    for (let x = x0; x <= x1; x += 9) stroke(ctx, '#e8e2d2', 1, x, y, x, y - 9);
  }
  for (const x of [1412, 1478]) {
    poly(ctx, '#e8893c', x, 101, x + 48, 101, x + 42, 111, x + 7, 111);
    slab(ctx, '#f6f2e6', x - 1, 98, 50, 4, 2);
    for (const dx of [6, 42]) stroke(ctx, '#7d8a90', 1.8, x + dx, 114, x + dx, 92, x + dx + 5, 89);
  }
  for (const x of [1250, 1600]) {
    oval(ctx, '#e8553c', x, 176, 5.4);
    oval(ctx, '#f6f2e6', x, 176, 2.6);
  }
  poly(ctx, '#e8b23f', 1580, 145, 1586, 76, 1622, 74, 1628, 144);
  poly(ctx, '#b98528', 1610, 144, 1608, 75, 1622, 74, 1628, 144);
  poly(ctx, '#33303a', 1585, 88, 1586, 74, 1622, 72, 1623, 87);
  poly(ctx, '#c9453d', 1584, 102, 1585, 94, 1623, 92, 1624, 100);
  stroke(ctx, '#8d8778', 2, 1346, 91, 1346, 62);
  stroke(ctx, '#8d8778', 1.4, 1334, 72, 1358, 72);
  // Mended, and mended again, and once with a door.
  for (const [x, y, w, h] of [[1238, 200, 22, 15], [1332, 206, 16, 18], [1500, 198, 26, 13], [1592, 204, 18, 16]]) {
    slab(ctx, '#a5703f', x, y, w, h, 1);
    slab(ctx, '#c08a55', x, y, w * 0.55, h, 1);
    for (const [dx, dy] of [[2, 2], [w - 2, 2], [2, h - 2], [w - 2, h - 2]]) oval(ctx, '#4e3620', x + dx, y + dy, 1);
  }
  slab(ctx, '#3f7a5a', 1420, 200, 17, 26, 1);
  oval(ctx, '#f0c04c', 1433, 214, 1.2);
  for (let i = 0; i < 12; i++) stroke(ctx, 'rgba(90,30,30,0.5)', 1.6, 1200 + i * 38, 208, 1200 + i * 38, 214 + hash01(i, 3) * 14);
  slab(ctx, '#f6f2e6', 1168, 191, 46, 10, 1);
  words(ctx, 'N.º 2', 1191, 199.5, 8.5, '#7a2f2f');
}

/** A front door for a pub that has been hosing down its customers since 1822. */
function pubFront(ctx: Ctx): void {
  front(ctx, 292, 296, 206, 152, { wall: '#f1e6cf', roof: '#6b6474', steps: true, seed: 12, rows: 2, cols: 4, chimney: true });
  // The ground floor is green and shines.
  slab(ctx, '#1f5a4c', 296, 208, 198, 88, 2);
  slab(ctx, '#2d7763', 296, 208, 198, 12, 2);
  slab(ctx, '#f0c04c', 296, 219, 198, 1.6);
  for (const [x, w] of [[304, 28], [410, 34], [452, 34]]) {
    slab(ctx, '#17463b', x - 3, 226, w + 6, 40, 2);
    slab(ctx, '#ffcf6b', x, 229, w, 34);
    poly(ctx, '#ffe7a8', x, 229, x + w * 0.7, 229, x, 250);
    for (let k = 1; k < 4; k++) stroke(ctx, '#17463b', 1.1, x + (w * k) / 4, 229, x + (w * k) / 4, 263);
    stroke(ctx, '#17463b', 1.1, x, 240, x + w, 240);
    // Heads, some of them awake.
    for (let k = 0; k < 2; k++) oval(ctx, 'rgba(90,50,30,0.7)', x + 8 + k * 15, 259, 4.5, 5.5);
    flowers(ctx, x - 1, 268, w + 2, x);
  }
  // The door, round-headed, with a stone arch about it.
  ctx.fillStyle = '#b5a78f';
  ctx.beginPath();
  ctx.roundRect(343, 206, 54, 90, [27, 27, 0, 0]);
  ctx.fill();
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + (i * Math.PI) / 8;
    stroke(ctx, '#8d7f6c', 1, 370 + Math.cos(a) * 21, 233 + Math.sin(a) * 21, 370 + Math.cos(a) * 27, 233 + Math.sin(a) * 27);
  }
  ctx.fillStyle = '#7a2f3a';
  ctx.beginPath();
  ctx.roundRect(350, 213, 40, 83, [20, 20, 0, 0]);
  ctx.fill();
  ctx.fillStyle = '#9c414c';
  ctx.beginPath();
  ctx.roundRect(350, 213, 19, 83, [19, 0, 0, 0]);
  ctx.fill();
  for (const x of [360, 370, 380]) stroke(ctx, '#58202a', 1, x, 218, x, 294);
  slab(ctx, '#f6efd9', 359, 238, 22, 18, 1);
  for (let i = 0; i < 4; i++) stroke(ctx, i === 3 ? '#c9453d' : '#7a5a4a', 1.1, 362, 242 + i * 3.6, 378 - (i % 2) * 4, 242 + i * 3.6);
  oval(ctx, '#f0c04c', 385, 262, 1.9);
  slab(ctx, '#b5a78f', 338, 294, 64, 5, 1);
  slab(ctx, '#d3c6ab', 338, 294, 64, 2, 1);
  // The sign hangs out over the quay, and drips.
  stroke(ctx, '#38322d', 2.6, 498, 176, 536, 176);
  stroke(ctx, '#38322d', 1.4, 498, 190, 518, 176);
  for (const x of [508, 530]) stroke(ctx, '#38322d', 1.2, x, 176, x, 181);
  slab(ctx, '#38322d', 500, 180, 38, 34, 3);
  slab(ctx, '#3f7fa0', 502, 182, 34, 30, 2);
  donkeySign(ctx);
  slab(ctx, '#f0c04c', 316, 184, 160, 16, 2);
  slab(ctx, '#1f5a4c', 318, 186, 156, 12, 1);
  words(ctx, 'THE DROOKIT DONKEY', 396, 195.6, 10, '#f7e2a0');
}

function donkeySign(ctx: Ctx): void {
  const c = '#ece6da';
  at(ctx, 519, 211, 0.72, () => {
    slab(ctx, c, -15, -20, 23, 11, 4);
    poly(ctx, c, 2, -16, 10, -30, 18, -25, 18, -20, 10, -20, 8, -12);
    poly(ctx, c, 10, -27, 6, -37, 12, -29);
    poly(ctx, c, 12, -28, 13, -38, 15, -28);
    for (const x of [-13, -8, 1, 5]) stroke(ctx, c, 2.5, x, -11, x, -2);
    for (const [x, y] of [[-17, -33], [-6, -29], [0, -35], [-17, -4], [14, -8], [-3, 0]]) stroke(ctx, '#a9d8ea', 1.6, x, y, x - 1, y + 4);
  });
}

/** Mercè's button shop, closed for lunch since March. */
function shop(ctx: Ctx): void {
  front(ctx, 78, 296, 184, 128, { wall: '#e9b0a0', roof: '#8a4a40', seed: 31, rows: 2, cols: 4, shutters: '#4f86a8', chimney: true });
  slab(ctx, '#f7ecd2', 84, 214, 172, 82, 1);
  slab(ctx, '#3f6f96', 84, 214, 172, 15, 1);
  words(ctx, '· · ·  BOTONS  ·  BUTTONS  · · ·', 170, 225, 9, '#fdf3d6');
  for (const x of [92, 188]) {
    slab(ctx, '#3f6f96', x - 2, 236, 62, 42, 1);
    slab(ctx, '#7fb0bb', x, 238, 58, 38);
    poly(ctx, '#b4d8db', x, 238, x + 36, 238, x, 266);
    const paint = ['#d9443f', '#f0c04c', '#3f7f5a', '#8a6aa8', '#f6f2e6', '#e8893c', '#33303a'];
    for (let i = 0; i < 18; i++) {
      const bx = x + 6 + (i % 6) * 9;
      const by = 246 + Math.floor(i / 6) * 10;
      oval(ctx, paint[(i * 3 + x) % paint.length], bx, by, 3.4);
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) oval(ctx, 'rgba(30,20,40,0.6)', bx + dx, by + dy, 0.55);
    }
  }
  slab(ctx, '#2f567a', 156, 236, 26, 60, 1);
  slab(ctx, '#4f86a8', 159, 240, 20, 26, 1);
  slab(ctx, '#fdf3d6', 162, 247, 14, 9, 1);
  stroke(ctx, '#8a5a4a', 0.9, 164, 250, 174, 250);
  stroke(ctx, '#8a5a4a', 0.9, 164, 253, 171, 253);
  // The awning, striped, and what it has caught over the years.
  for (let i = 0; i < 14; i++) poly(ctx, i % 2 ? '#fdf3d6' : '#d9534a', 82 + i * 12.6, 229, 94.6 + i * 12.6, 229, 95.6 + i * 12.9 - 1, 240, 82 + i * 12.8 - 1, 240);
  slab(ctx, 'rgba(40,20,40,0.18)', 84, 240, 172, 5);
  oval(ctx, '#d9443f', 98, 192, 12);
  oval(ctx, '#b8332f', 98, 192, 9);
  for (const [dx, dy] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) oval(ctx, '#5e1a1c', 98 + dx, 192 + dy, 1.7);
}

/** The steps to the square, under an arch, with a hundred and four behind it. */
function steps(ctx: Ctx): void {
  slab(ctx, '#7f7467', 506, 150, 86, 146);
  slab(ctx, '#594f58', 518, 176, 62, 120);
  for (let i = 0; i < 15; i++) {
    const y = 296 - i * 6.6;
    const inset = i * 1.5;
    slab(ctx, i % 2 ? '#cbbfa8' : '#bdb09a', 518 + inset, y - 6.6, 62 - inset * 2, 3.2);
    slab(ctx, '#8f8474', 518 + inset, y - 3.4, 62 - inset * 2, 3.4);
  }
  fade(ctx, 518, 178, 62, 30, 'rgba(255,240,196,0.8)', 'rgba(255,240,196,0)');
  poly(ctx, '#a89c88', 506, 296, 506, 150, 592, 150, 592, 296, 578, 296, 578, 208, 564, 188, 549, 183, 534, 188, 520, 208, 520, 296);
  poly(ctx, '#c5b9a3', 506, 296, 506, 150, 592, 150, 592, 160, 516, 160, 514, 296);
  for (let i = 0; i < 10; i++) stroke(ctx, '#8a7e6c', 1, 508 + hash01(i, 61) * 74, 156 + hash01(i, 63) * 26, 516 + hash01(i, 61) * 74, 156 + hash01(i, 63) * 26);
  slab(ctx, '#3f6f96', 531, 162, 38, 12, 1);
  words(ctx, '↑ 104', 550, 171, 9, '#ffffff');
  // Ivy that has read the sign and decided to climb.
  for (let i = 0; i < 46; i++) oval(ctx, i % 3 ? '#4d8248' : '#77ab5a', 584 + hash01(i, 65) * 14, 156 + hash01(i, 67) * 138, 3.2, 2.5, i);
}

function phoneBox(ctx: Ctx): void {
  under(ctx, 686, 298, 24);
  slab(ctx, '#a8262b', 666, 204, 40, 94, 3);
  slab(ctx, '#d5393a', 666, 204, 24, 94, 3);
  slab(ctx, '#d5393a', 663, 200, 46, 7, 3);
  poly(ctx, '#d5393a', 666, 201, 672, 194, 700, 194, 706, 201);
  slab(ctx, '#fdf3d6', 670, 208, 32, 7, 1);
  words(ctx, 'TELEPHONE', 686, 213.6, 5.4, '#33303a');
  slab(ctx, '#7a1a20', 671, 218, 30, 70, 1);
  for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) slab(ctx, c === 0 ? '#cfe6e4' : '#96bdc2', 673 + c * 9.2, 220 + r * 11, 7.6, 9.4);
  slab(ctx, '#33303a', 683, 238, 9, 15, 1);
  stroke(ctx, '#33303a', 2, 681, 241, 681, 248);
  slab(ctx, '#7a1a20', 664, 292, 44, 6, 1);
}

function pots(ctx: Ctx): void {
  under(ctx, 810, 300, 42);
  const pot = (x: number, y: number) => {
    ctx.fillStyle = '#6d5236';
    ctx.beginPath();
    ctx.roundRect(x - 15, y - 17, 30, 17, [12, 12, 1, 1]);
    ctx.fill();
    slab(ctx, '#7a4a2b', x - 5, y - 9, 6, 6, 1);
    slab(ctx, '#7a4a2b', x - 5, y - 5, 10, 3, 1);
    for (let i = -2; i <= 2; i++) stroke(ctx, '#c9a870', 1, x + i * 6, y - 1, x + i * 5.4, y - 15);
    for (const dy of [5, 10]) stroke(ctx, '#c9a870', 1, x - 14, y - dy, x + 14, y - dy);
    slab(ctx, '#8d6b45', x - 16, y - 2, 32, 3, 1);
  };
  pot(788, 300);
  pot(822, 301);
  pot(805, 284);
  pot(838, 285);
  pot(821, 268);
  for (let i = 0; i < 4; i++) oval(ctx, ['#e8893c', '#fdf3d6', '#d9443f', '#3f7fa0'][i], 852 + i * 5, 298 - (i % 2) * 5, 4);
}

function booth(ctx: Ctx): void {
  under(ctx, 1318, 298, 46);
  slab(ctx, '#27617a', 1282, 208, 72, 90, 1);
  slab(ctx, '#3a8ba8', 1282, 208, 40, 90, 1);
  for (let i = 1; i < 9; i++) stroke(ctx, 'rgba(15,50,70,0.4)', 0.9, 1282 + i * 8, 260, 1282 + i * 8, 297);
  slab(ctx, '#1b4152', 1290, 220, 56, 36, 1);
  slab(ctx, '#3c5a66', 1292, 222, 52, 32);
  poly(ctx, '#5f8390', 1292, 222, 1326, 222, 1292, 248);
  slab(ctx, '#f1e6cf', 1286, 255, 64, 5, 1);
  slab(ctx, '#fdf3d6', 1330, 264, 14, 18, 1);
  for (let i = 0; i < 4; i++) stroke(ctx, '#9a7a6a', 0.9, 1332, 268 + i * 3.6, 1342 - (i % 2) * 3, 268 + i * 3.6);
  poly(ctx, '#c9453d', 1274, 212, 1284, 194, 1352, 194, 1362, 212);
  for (let i = 0; i < 5; i++) poly(ctx, '#fdf3d6', 1284 + i * 17, 212, 1291 + i * 13.6, 194, 1298 + i * 13.6, 194, 1293 + i * 17, 212);
  slab(ctx, '#fdf3d6', 1292, 182, 52, 13, 2);
  words(ctx, '£', 1318, 192, 10, '#7a2f2f');
}

export function harbour(ctx: Ctx): void {
  // Behind everything, a hill with the rest of the town on it.
  poly(ctx, '#4a8049', 0, 230, 0, 70, 90, 44, 220, 40, 360, 60, 520, 86, 640, 118, 760, 152, 880, 180, 880, 230);
  poly(ctx, '#77b05a', 0, 120, 0, 70, 90, 44, 220, 40, 360, 60, 520, 86, 640, 118, 470, 116, 300, 92, 120, 84);
  for (let i = 0; i < 30; i++) tuft(ctx, hash01(i, 3) * 620, 74 + hash01(i, 3) * 50 + hash01(i, 5) * 14, 6, i);
  manor(ctx, 120, 48, 0.42);
  town(ctx, 0, 860, 226, 5, 7);
  // The church, looking over its shoulder: with something on its steeple.
  slab(ctx, '#b5a78f', 598, 96, 18, 72);
  slab(ctx, '#d3c6ab', 598, 96, 10, 72);
  poly(ctx, '#6b6474', 594, 97, 607, 56, 620, 97);
  poly(ctx, '#8a8296', 594, 97, 607, 56, 607, 97);
  oval(ctx, '#fdf3d6', 607, 108, 5);
  stroke(ctx, '#33303a', 1, 607, 108, 607, 105);
  stroke(ctx, '#33303a', 1, 607, 108, 609, 109);
  oval(ctx, '#4e3825', 607, 57, 6, 1.8);
  slab(ctx, '#4e3825', 603.5, 51, 7, 6, 1.5);

  lighthouse(ctx, 865, 178, 0.88);
  slab(ctx, '#8d8778', 846, 182, 120, 9, 1);
  slab(ctx, '#b0a996', 846, 182, 120, 3, 1);
  ferry(ctx);

  // The quay wall, with its ladder, its weed and its rings.
  slab(ctx, '#6d655c', 0, 232, WIDE, 26);
  for (let i = 0; i < WIDE / 26; i++) {
    slab(ctx, i % 3 ? '#8a8176' : '#7c7369', i * 26 + 1, 233, 24, 11, 1);
    slab(ctx, i % 4 ? '#7c7369' : '#8f867b', i * 26 - 12, 245, 24, 11, 1);
    if (hash01(i, 9) > 0.5) stroke(ctx, '#55704a', 2, i * 26 + 6, 234, i * 26 + 5, 238 + hash01(i, 11) * 8);
  }
  // Setts, laid by somebody paid by the stone.
  poly(ctx, '#b7a992', 0, 256, WIDE, 254, WIDE, H, 0, H);
  fade(ctx, 0, 254, WIDE, H - 254, 'rgba(255,244,214,0.35)', 'rgba(110,84,80,0.28)');
  for (let r = 0; r < 11; r++) {
    const y = 260 + r * 5 + r * r * 0.55;
    const w = 15 + r * 2.6;
    for (let i = 0; i < WIDE / w + 1; i++) {
      const k = hash01(i * 7 + r * 51, 13);
      if (k > 0.52) slab(ctx, k > 0.86 ? 'rgba(255,248,226,0.55)' : k > 0.7 ? 'rgba(98,76,70,0.2)' : 'rgba(150,126,104,0.32)', i * w + (r % 2) * (w / 2), y, w - 2, 3.4 + r * 0.5, 1.4);
    }
  }
  for (let i = 0; i < 24; i++) tuft(ctx, hash01(i, 71) * 780, 298 + hash01(i, 73) * 4, 5, i * 5);

  shop(ctx);
  pubFront(ctx);
  steps(ctx);
  front(ctx, 594, 296, 66, 116, { wall: '#bcd3cd', roof: '#a5523f', seed: 47, rows: 3, cols: 2, shutters: '#5f7f52', chimney: true });
  front(ctx, 712, 296, 56, 98, { wall: '#efd291', roof: '#8a4a40', seed: 59, rows: 2, cols: 2, door: '#4f6f96', shutters: '#a5523f' });
  poly(ctx, 'rgba(60,40,80,0.28)', 768, 296, 768, 210, 780, 296);
  // The poster, over all the other posters.
  for (const [dx, dy, c] of [[-4, 3, '#a9cbd0'], [6, -3, '#e8c0b0'], [3, 5, '#c9d8a4']] as const) slab(ctx, c, 607 + dx, 208 + dy, 28, 42);
  slab(ctx, '#fdf3d6', 607, 208, 31, 46, 1);
  words(ctx, '1922', 622, 217, 9, '#c9453d');
  for (let r = 0; r < 4; r++) for (let i = 0; i <= 3 - r; i++) oval(ctx, '#7a2f3a', 613 + i * 4 + r * 2, 240 - r * 5.2, 1.7, 2.4);
  stroke(ctx, '#7d5638', 2.4, 630, 224, 634, 244);
  stroke(ctx, '#7a5a4a', 1.2, 611, 247, 634, 247);
  phoneBox(ctx);

  // Tomatoes, which have come further than he has.
  under(ctx, 450, 300, 34);
  for (const [x, y] of [[424, 299], [454, 300]]) {
    poly(ctx, '#8a6238', x - 2, y - 17, x + 28, y - 17, x + 26, y, x, y);
    poly(ctx, '#b98a54', x - 2, y - 17, x + 15, y - 17, x + 15, y, x, y);
    stroke(ctx, '#6d4b29', 1.1, x - 1, y - 9, x + 27, y - 9);
    for (let i = 0; i < 10; i++) {
      const tx = x + 1 + (i % 5) * 5.8 + (i > 4 ? 2.4 : 0);
      const ty = y - 18 - (i > 4 ? 4.4 : 0);
      oval(ctx, '#c4362c', tx, ty, 3.6, 3.3);
      oval(ctx, '#f0765c', tx - 1, ty - 1, 1.6, 1.3);
      if (i % 2) stroke(ctx, '#3f7f3f', 1, tx - 1, ty - 3, tx + 1.4, ty - 3.4);
    }
  }
  slab(ctx, '#fdf3d6', 442, 262, 17, 10, 1);
  words(ctx, '1 p', 450.5, 270, 7.5, '#7a2f2f');
  stroke(ctx, '#6d4b29', 1.2, 450.5, 272, 450.5, 279);

  pots(ctx);
  // His best friend, and the rope they share.
  under(ctx, 1056, 299, 15);
  slab(ctx, '#262a33', 1047, 272, 18, 27, 3);
  slab(ctx, '#4c5361', 1047, 272, 7, 27, 3);
  slab(ctx, '#262a33', 1043, 266, 26, 9, 4);
  slab(ctx, '#5f6878', 1045, 267, 14, 3, 1.5);
  for (const y of [282, 286, 290]) stroke(ctx, '#c9b27a', 3, 1046, y, 1066, y - 1);
  stroke(ctx, '#c9b27a', 2.4, 1066, 284, 1110, 262, 1160, 206);
  stroke(ctx, '#a48d58', 0.9, 1066, 285.4, 1110, 263.4, 1160, 207.4);
  for (const x of [900, 1000, 1390, 1520, 1640]) {
    slab(ctx, '#2d3338', x - 2, 243, 4, 9, 1);
  }
  // A post for the gull.
  slab(ctx, '#5d4c3c', 1123.5, 214, 7, 46, 1);
  slab(ctx, '#85705a', 1123.5, 214, 3.2, 46, 1);

  // The fares.
  under(ctx, 1192, 294, 12);
  slab(ctx, '#5a4430', 1190, 256, 4, 38);
  slab(ctx, '#3a2d22', 1168, 218, 48, 41, 2);
  slab(ctx, '#fdf3d6', 1171, 221, 42, 35, 1);
  words(ctx, '£10', 1192, 234, 12, '#7a2f2f');
  words(ctx, '↔ £20', 1192, 244, 8, '#7a5a4a');
  stroke(ctx, '#7a5a4a', 1.1, 1177, 250, 1207, 250);
  booth(ctx);
  // Luggage that has been waiting since the last ferry but one.
  under(ctx, 1396, 300, 32);
  for (const [x, y, w, h, c] of [[1372, 300, 30, 20, '#8a5a3a'], [1404, 300, 24, 26, '#4f6f5a'], [1378, 280, 22, 13, '#a5523f']] as const) {
    slab(ctx, c, x, y - h, w, h, 2);
    slab(ctx, 'rgba(255,255,255,0.18)', x, y - h, w * 0.5, h, 2);
    for (const dx of [0.22, 0.74]) slab(ctx, 'rgba(30,20,20,0.35)', x + w * dx, y - h, 2.4, h);
    stroke(ctx, '#33241c', 1.6, x + w * 0.4, y - h, x + w * 0.42, y - h - 3, x + w * 0.6, y - h - 3, x + w * 0.62, y - h);
  }
  for (const x of [740, 1016, 1470]) lamp(ctx, x, 300);
  // Nets in a heap, crates, and the fish that got into them for somebody else.
  under(ctx, 1560, 302, 50);
  for (let i = 0; i < 26; i++) stroke(ctx, i % 2 ? '#4f8a86' : '#75aaa2', 1.3, 1524 + hash01(i, 81) * 62, 301 - hash01(i, 83) * 14, 1532 + hash01(i, 85) * 58, 300 - hash01(i, 87) * 17);
  for (const [x, y] of [[1604, 302], [1634, 302], [1618, 286]]) {
    slab(ctx, '#4f86a8', x, y - 15, 28, 15, 1);
    slab(ctx, '#78aac6', x, y - 15, 28, 4, 1);
    for (let i = 0; i < 4; i++) {
      oval(ctx, '#c4d3da', x + 5 + i * 6, y - 15, 4, 1.6, -0.3);
      oval(ctx, '#33303a', x + 7.4 + i * 6, y - 16, 0.6);
    }
  }
  // The way back to the beach.
  slab(ctx, '#6d4b29', 25, 262, 5, 78);
  poly(ctx, '#9b6f3e', 50, 246, 14, 246, 3, 256, 14, 266, 50, 266);
  poly(ctx, '#c99a60', 50, 246, 14, 246, 3, 256, 50, 256);
  oval(ctx, '#ffd76e', 21, 256, 3.4);
  stroke(ctx, '#ffffff', 1.6, 28, 259, 32, 256, 36, 259, 40, 256, 44, 259);
}

/** A rail, a coil of rope and the top of somebody's boat. */
export function harbourNear(ctx: Ctx, wide: number): void {
  for (const f of [0.46, 0.8]) {
    const x = wide * f;
    slab(ctx, '#2a2730', x, H - 26, 6, 30, 2);
    slab(ctx, '#2a2730', x + 74, H - 26, 6, 30, 2);
    stroke(ctx, '#33303a', 3, x + 3, H - 20, x + 40, H - 9, x + 77, H - 20);
  }
  for (const f of [0.05, 0.62]) {
    const x = wide * f;
    for (let i = 0; i < 4; i++) oval(ctx, i % 2 ? '#8d7a4e' : '#c0a86c', x, H + 4 - i * 4, 34 - i * 3, 7);
  }
  rock(ctx, wide * 0.25, H + 6, 90, 18, 14, '#6d655c', '#4a4550');
  fade(ctx, 0, H - 14, wide, 14, 'rgba(40,26,40,0)', 'rgba(40,26,40,0.2)');
}
