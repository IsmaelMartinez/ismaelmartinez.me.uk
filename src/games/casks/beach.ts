/** The beach, from the wreck at one end to the hill at the other. */
import { hash01 } from '../engine';
import { at, fade, glow, oval, pane, poly, rock, slab, stroke, tuft, under, words, type Ctx } from './brush';
import { H, WIDTH } from './places';

const WIDE = WIDTH.beach;

/** Can MacPuig, crooked on its hill, with a gable for every aunt who ever moved in. */
export function manor(ctx: Ctx, x: number, y: number, size: number): void {
  at(ctx, x, y, size, () => {
    const wall = '#6d6079';
    const dark = '#4b4259';
    const roof = '#2f2a3d';
    poly(ctx, dark, 22, 0, 20, -58, 40, -62, 44, 0);
    poly(ctx, wall, 20, 0, 18, -58, 29, -60, 31, 0);
    poly(ctx, roof, 13, -56, 27, -92, 46, -61);
    poly(ctx, '#463f58', 13, -56, 27, -92, 27, -58);
    stroke(ctx, roof, 1.5, 27, -92, 28, -102);
    poly(ctx, '#c9a24a', 28, -102, 38, -100, 28, -96);
    poly(ctx, dark, -34, 0, -36, -38, 22, -40, 22, 0);
    poly(ctx, wall, -34, 0, -36, -38, -4, -39, -2, 0);
    poly(ctx, roof, -42, -36, -22, -64, -2, -38);
    poly(ctx, '#463f58', -42, -36, -22, -64, -20, -37);
    poly(ctx, roof, -6, -38, 8, -56, 26, -39);
    slab(ctx, dark, -12, -62, 7, 18);
    slab(ctx, wall, -12, -62, 3, 18);
    poly(ctx, dark, -52, 0, -52, -22, -34, -22, -34, 0);
    poly(ctx, roof, -56, -21, -44, -33, -32, -22);
    for (const [wx, wy, lit] of [[-29, -30, 0], [-17, -30, 0], [-29, -14, 0], [-46, -14, 0], [6, -31, 0], [6, -15, 0], [24, -47, 1], [25, -26, 0]]) pane(ctx, wx, wy, 6, 8, lit === 1);
    slab(ctx, '#7a3f35', -16, -13, 9, 13, 2);
    oval(ctx, '#f0c04c', -9, -6, 0.9);
    for (let i = 0; i < 9; i++) stroke(ctx, '#2c2636', 1.2, -62 + i * 7, 3, -62 + i * 7, -5);
    stroke(ctx, '#2c2636', 1.2, -64, -2, -4, -2);
  });
}

export function lighthouse(ctx: Ctx, x: number, y: number, size: number): void {
  at(ctx, x, y, size, () => {
    rock(ctx, -14, 6, 46, 18, 4);
    rock(ctx, 16, 6, 44, 14, 8);
    poly(ctx, '#e9e4d8', -11, 0, -7, -74, 7, -74, 11, 0);
    for (const [a, b] of [[0, 15], [30, 45], [60, 74]]) {
      const w = (h: number) => 11 - (h / 74) * 4;
      poly(ctx, '#cf4a3f', -w(a), -a, -w(b), -b, w(b), -b, w(a), -a);
    }
    poly(ctx, 'rgba(50,30,60,0.25)', 3, 0, 2, -74, 7, -74, 11, 0);
    slab(ctx, '#38424a', -11, -78, 22, 4, 1);
    slab(ctx, '#ffe7a8', -6, -90, 12, 12);
    for (const dx of [-6, 0, 6]) stroke(ctx, '#38424a', 1, dx, -90, dx, -78);
    poly(ctx, '#38424a', -9, -90, 9, -90, 0, -100);
    slab(ctx, '#5b4636', -3, -11, 6, 11, 2);
    slab(ctx, '#5f8796', -2, -40, 4, 6, 1);
    // The keeper's house, and the keeper's washing.
    slab(ctx, '#f1eadb', 13, -13, 20, 13);
    poly(ctx, '#8b5a4a', 11, -12, 23, -22, 35, -12);
    slab(ctx, '#5f8796', 18, -9, 4, 5);
  });
}

function path(ctx: Ctx): void {
  const left = [1092, 300, 1120, 262, 1158, 244, 1212, 226, 1232, 208, 1206, 192, 1176, 176, 1190, 158, 1226, 142, 1262, 128];
  const right = [1270, 131, 1242, 146, 1206, 162, 1198, 174, 1226, 188, 1262, 208, 1246, 236, 1186, 260, 1160, 276, 1150, 302];
  poly(ctx, '#c9a566', ...left, ...right);
  poly(ctx, '#ecd292', ...left, 1262, 131, 1234, 145, 1196, 161, 1186, 175, 1214, 190, 1246, 208, 1224, 230, 1170, 250, 1136, 270, 1118, 302);
  // Steps cut into the steep part, and stones that have rolled out of it.
  for (let i = 0; i < 9; i++) stroke(ctx, '#a98650', 1.3, 1130 + i * 11, 276 - i * 5, 1146 + i * 11, 280 - i * 5);
  for (let i = 0; i < 16; i++) oval(ctx, i % 2 ? '#b39a78' : '#8f7a5d', 1104 + hash01(i, 5) * 130, 300 - hash01(i, 5) * 72 + hash01(i, 6) * 12, 1.8, 1.2);
  // A fence that gave up half way.
  for (let i = 0; i < 9; i++) {
    const x = 1172 + i * 12;
    const y = 266 - i * 5.4;
    stroke(ctx, '#7d6548', 2.2, x, y, x + (i % 4 === 2 ? 3 : 0), y - 13);
    if (i && i !== 6) stroke(ctx, '#94795a', 1.3, x - 12, y + 5.4 - 9, x, y - 9);
  }
}

/** What is left of last night: the fire, the lanterns, and a deck chair that saw it all. */
function party(ctx: Ctx): void {
  // Poles with a string of lanterns, one end of which has gone home.
  for (const [x, y] of [[536, 288], [742, 290]]) {
    stroke(ctx, '#7d6548', 3, x, y, x + 2, y - 74);
    stroke(ctx, '#a58a66', 1.2, x - 0.8, y, x + 1.2, y - 74);
  }
  const line = [538, 215, 575, 231, 615, 239, 655, 238, 700, 229, 744, 216];
  stroke(ctx, 'rgba(60,46,50,0.8)', 1, ...line);
  const paint = ['#e0524a', '#f0c04c', '#4f9a7a', '#e88a5a', '#7a8ac8'];
  for (let i = 0; i < 5; i++) {
    const x = 560 + i * 39;
    const y = [226, 235, 240, 236, 226][i];
    slab(ctx, '#4a3a3a', x - 3, y, 6, 2.4, 1);
    oval(ctx, paint[i], x, y + 9, 7, 7.6);
    oval(ctx, 'rgba(255,255,255,0.35)', x - 2, y + 7, 2.6, 4.4);
    for (const dx of [-3.4, 0, 3.4]) stroke(ctx, 'rgba(60,30,40,0.25)', 0.8, x + dx, y + 2.6, x + dx * 1.2, y + 15.4);
    slab(ctx, '#4a3a3a', x - 2.4, y + 15.6, 5, 2, 1);
  }
  // The fire, out.
  oval(ctx, 'rgba(70,56,60,0.45)', 766, 306, 34, 8);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    oval(ctx, i % 2 ? '#8f8a82' : '#6f6b66', 766 + Math.cos(a) * 27, 306 + Math.sin(a) * 6.4, 5, 3.6);
  }
  stroke(ctx, '#2e2426', 5, 750, 308, 778, 297);
  stroke(ctx, '#3f3234', 4.4, 754, 297, 784, 307);
  stroke(ctx, '#57474a', 1.6, 754, 295.6, 780, 304);
  for (const [x, y] of [[762, 302], [772, 305]]) oval(ctx, '#e8693a', x, y, 2, 1);
  // A deck chair, and a hat nobody has claimed.
  under(ctx, 520, 298, 24);
  stroke(ctx, '#7d5638', 3, 504, 298, 538, 262);
  stroke(ctx, '#7d5638', 3, 536, 298, 512, 270);
  poly(ctx, '#3f7fa0', 536, 260, 545, 263, 528, 284, 508, 289, 502, 285, 522, 280);
  poly(ctx, '#f6f2e6', 539, 261, 542, 262, 526, 282.4, 506, 287.4, 504.4, 286, 524, 281);
  slab(ctx, '#d9443f', 546, 292, 14, 9, 3);
  slab(ctx, '#d9443f', 540, 299, 27, 3, 1.5);
  // Glasses, a tray, and confetti the tide has not found.
  for (const [x, y, a] of [[600, 318, 0], [614, 321, 1], [742, 326, 1], [664, 346, 0], [802, 330, 0]]) {
    if (a) slab(ctx, 'rgba(222,240,240,0.85)', x, y - 4, 9, 6, 1.5);
    else slab(ctx, 'rgba(222,240,240,0.85)', x, y - 8, 6, 9, 1.5);
    slab(ctx, 'rgba(201,134,60,0.8)', x + 1, a ? y - 1 : y - 3, a ? 6 : 4, a ? 2 : 3, 1);
  }
  for (let i = 0; i < 60; i++) slab(ctx, paint[i % 5], 500 + hash01(i, 81) * 330, 296 + hash01(i, 83) * 60, 2.4, 1.4);
  // A trumpet, for later.
  stroke(ctx, '#c9962f', 2.4, 836, 332, 858, 326);
  poly(ctx, '#f0c86a', 858, 326, 870, 316, 874, 328);
  oval(ctx, '#c9962f', 846, 331, 6, 3);
}

export function beach(ctx: Ctx): void {
  // A headland behind the wreck.
  poly(ctx, '#4d7a55', 0, 226, 0, 112, 34, 104, 78, 120, 118, 148, 170, 172, 226, 200, 250, 226);
  poly(ctx, '#6c9c5b', 0, 150, 0, 112, 34, 104, 78, 120, 118, 148, 96, 156, 52, 140);
  poly(ctx, '#8d8a80', 40, 226, 62, 178, 100, 172, 138, 186, 176, 190, 226, 206, 250, 226);
  poly(ctx, '#aeaa9d', 40, 226, 62, 178, 82, 175, 78, 226);
  for (let i = 0; i < 12; i++) stroke(ctx, '#77746c', 1.4, 68 + i * 14, 188 + hash01(i, 3) * 14, 72 + i * 14, 206 + hash01(i, 4) * 14);
  for (let i = 0; i < 18; i++) tuft(ctx, 6 + hash01(i, 5) * 112, 124 + hash01(i, 5) * 34, 6, i);
  lighthouse(ctx, 290, 172, 0.95);

  // The hill, field over field, with sheep that have not blown away yet.
  poly(ctx, '#4a8049', 830, 262, 880, 230, 948, 204, 1010, 176, 1080, 158, 1150, 132, 1218, 112, 1300, 104, WIDE, 96, WIDE, 320, 830, 300);
  poly(ctx, '#77b05a', 830, 262, 880, 230, 948, 204, 1010, 176, 1080, 158, 1150, 132, 1178, 124, 1150, 176, 1090, 206, 1056, 258, 1060, 300, 830, 300);
  poly(ctx, '#92c468', 880, 230, 948, 204, 1010, 176, 1080, 158, 1086, 166, 1014, 196, 956, 222, 898, 246);
  for (const wall of [[1060, 164, 1050, 196, 1020, 222], [1290, 106, 1330, 150, 1400, 170], [1270, 208, 1330, 214, 1400, 206]]) {
    stroke(ctx, '#a8a292', 3.2, ...wall);
    stroke(ctx, '#d0c9b6', 1.1, ...wall.map((v, i) => (i % 2 ? v - 1.4 : v)));
  }
  for (const [x, y] of [[1012, 198], [1034, 192], [998, 214], [1350, 134], [1372, 142], [1340, 190]]) {
    oval(ctx, '#f6f2e8', x, y, 5, 3.4);
    oval(ctx, '#33303a', x + 5, y - 1, 1.9, 1.7);
    for (const dx of [-2, 2]) stroke(ctx, '#33303a', 0.9, x + dx, y + 3, x + dx, y + 5.5);
  }
  for (let i = 0; i < 70; i++) {
    const x = 850 + hash01(i, 11) * 540;
    const y = 214 + hash01(i, 13) * 80 - (x - 850) * 0.1;
    tuft(ctx, x, y, 5 + hash01(i, 15) * 5, i * 3);
    if (i % 5 === 0) oval(ctx, i % 2 ? '#b06ac8' : '#f7e07a', x + 4, y - 6, 1.6);
  }
  manor(ctx, 1290, 112, 0.82);
  path(ctx);
  rock(ctx, 1302, 300, 90, 52, 5);
  rock(ctx, 1366, 306, 96, 66, 9, '#9b978d', '#6d6b66');
  for (let i = 0; i < 6; i++) tuft(ctx, 1270 + i * 22, 304, 13, i * 7);

  // Sand: wet, damp and dry, with the line of the tide.
  poly(ctx, '#a98f63', 0, 220, 240, 222, 420, 220, 620, 228, 830, 240, 880, 254, WIDE, 290, WIDE, H, 0, H);
  poly(ctx, '#cfae72', 0, 232, 240, 235, 420, 232, 620, 239, 830, 251, 900, 266, WIDE, 298, WIDE, H, 0, H);
  poly(ctx, '#e8ca8c', 0, 250, 240, 254, 430, 250, 640, 256, 840, 266, 960, 280, WIDE, 304, WIDE, H, 0, H);
  poly(ctx, '#f4dea6', 0, 286, 300, 278, 640, 284, 960, 296, WIDE, 316, WIDE, H, 0, H);
  for (let i = 0; i < 130; i++) {
    const x = hash01(i, 17) * WIDE;
    const y = 262 + hash01(i, 19) * 94;
    stroke(ctx, i % 3 ? 'rgba(170,130,70,0.35)' : 'rgba(255,250,220,0.6)', 1.1, x, y, x + 4 + hash01(i, 23) * 10, y + 0.8);
  }
  // Seaweed, shells, pebbles and a glove.
  for (let i = 0; i < 26; i++) {
    const x = 210 + hash01(i, 27) * 660;
    const y = 252 + hash01(i, 29) * 9;
    stroke(ctx, i % 2 ? '#5f7046' : '#7d6a3c', 1.8, x, y, x + 5, y - 2, x + 9, y + 1.5);
  }
  for (let i = 0; i < 34; i++) {
    const x = hash01(i, 35) * WIDE;
    const y = 300 + hash01(i, 37) * 56;
    oval(ctx, ['#c9b8a4', '#a39a92', '#e9d9c6', '#d8a99a'][i % 4], x, y, 2 + hash01(i, 39) * 1.6, 1.5);
    if (i % 6 === 0) for (const dx of [-1.6, 0, 1.6]) stroke(ctx, '#b99888', 0.6, x, y + 1.4, x + dx, y - 1.6);
  }

  // The wreck of The First One.
  under(ctx, 106, 296, 88);
  poly(ctx, '#5a3d2a', 26, 264, 44, 292, 160, 296, 186, 250, 172, 252, 150, 270, 60, 268);
  poly(ctx, '#7d5638', 26, 264, 44, 292, 160, 296, 168, 280, 54, 280);
  poly(ctx, '#3f8296', 20, 256, 26, 266, 60, 270, 152, 272, 188, 246, 184, 240, 150, 262, 60, 260);
  for (let i = 0; i < 6; i++) stroke(ctx, '#3f2a1e', 2.8, 66 + i * 16, 268, 62 + i * 17, 244 - Math.sin(i * 0.8) * 14);
  for (const y of [276, 284, 290]) stroke(ctx, 'rgba(40,24,16,0.5)', 1, 44, y, 160, y + 2);
  poly(ctx, '#2a1b16', 104, 276, 124, 274, 130, 288, 110, 292);
  stroke(ctx, '#6b4a31', 5, 74, 266, 88, 200);
  stroke(ctx, '#8b6545', 1.8, 73, 266, 87, 200);
  poly(ctx, '#e9dfc8', 88, 204, 118, 222, 104, 240, 82, 236);
  poly(ctx, '#c9bda2', 106, 214, 118, 222, 104, 240, 98, 238);
  stroke(ctx, '#a99b7c', 1, 90, 214, 108, 226);
  stroke(ctx, '#c9b27a', 1.4, 88, 200, 40, 262);
  slab(ctx, '#f1eadb', 134, 268, 30, 9, 1);
  words(ctx, 'N.º 1', 149, 275.5, 7.5, '#6b3a2f');
  for (let i = 0; i < 9; i++) oval(ctx, '#d9d3c4', 48 + hash01(i, 51) * 110, 286 + hash01(i, 53) * 8, 1.6, 1.2);

  // Rocks round a pool, with the sky in it.
  rock(ctx, 222, 306, 34, 22, 21);
  rock(ctx, 300, 304, 30, 18, 25);
  oval(ctx, '#8b8478', 262, 324, 48, 14);
  oval(ctx, '#2f7f92', 262, 323, 41, 10.5);
  oval(ctx, '#7fd0d0', 254, 320, 26, 5);
  rock(ctx, 216, 334, 22, 13, 27);
  rock(ctx, 308, 336, 26, 12, 31);
  for (const [x, y, c] of [[238, 326, '#e88a5a'], [284, 327, '#c94f6a']] as const) for (let i = 0; i < 5; i++) stroke(ctx, c, 1.7, x, y, x + Math.cos((i * Math.PI * 2) / 5) * 4.5, y + Math.sin((i * Math.PI * 2) / 5) * 3);

  party(ctx);

  // The sandcastle, with its planning permission.
  under(ctx, 424, 314, 42);
  const sand = '#e2bd76';
  const wet = '#b98f4e';
  oval(ctx, wet, 424, 314, 45, 8);
  oval(ctx, '#5fa5b0', 424, 314, 40, 6);
  const tower = (x: number, y: number, w: number, h: number) => {
    slab(ctx, wet, x - w / 2, y - h, w, h);
    slab(ctx, sand, x - w / 2, y - h, w * 0.6, h);
    for (let i = 0; i < 3; i++) slab(ctx, i < 2 ? sand : wet, x - w / 2 + (i * w) / 2.6, y - h - 3.5, w / 4, 4);
    slab(ctx, '#7a5a30', x - 1.5, y - h * 0.62, 3, 4.5, 1.5);
  };
  tower(410, 308, 16, 32);
  tower(440, 308, 16, 28);
  slab(ctx, wet, 396, 292, 58, 20);
  slab(ctx, sand, 396, 292, 38, 20);
  tower(398, 313, 15, 24);
  tower(452, 313, 15, 24);
  tower(425, 304, 14, 38);
  slab(ctx, '#7a5a30', 419, 299, 12, 13, 6);
  slab(ctx, '#c9453d', 458, 303, 7, 7, 1);
  slab(ctx, '#6b3a2f', 460, 305, 3, 1);

  // Two sets of feet, waltzing.
  for (let i = 0; i < 8; i++) {
    const x = 492 + i * 11;
    const y = 336 + Math.sin(i * 1.3) * 6;
    oval(ctx, 'rgba(140,100,50,0.5)', x, y, i % 2 ? 4 : 3.4, 1.7, 0.4);
    if (!(i % 2)) for (let k = 0; k < 3; k++) oval(ctx, 'rgba(140,100,50,0.5)', x + 4 + k * 0.3, y - 1.4 + k * 1.3, 0.8);
    for (const dy of [-6, 7]) {
      oval(ctx, 'rgba(120,84,44,0.45)', x + 5, y + dy, 1.5, 2);
      oval(ctx, 'rgba(120,84,44,0.45)', x + 8, y + dy, 1.5, 2);
    }
  }

  // Driftwood.
  stroke(ctx, '#7d6c56', 6, 350, 298, 382, 290, 398, 296);
  stroke(ctx, '#a08d73', 3, 350, 296, 382, 288, 398, 294);
  stroke(ctx, '#8b7a63', 2.4, 376, 290, 384, 278);
  // The stand the thistle grows in.
  oval(ctx, '#6a9a50', 964, 297, 30, 6);
  for (let i = 0; i < 7; i++) tuft(ctx, 940 + i * 8, 299, 9, 40 + i);
  glow(ctx, 645, 330, 190, '255,246,214');
}

/** Posts for the gull, and the rules: painted live, because the sea comes up behind them. */
export function posts(ctx: Ctx): void {
  for (const [x, h] of [[860, 30], [895, 46], [926, 26]]) {
    slab(ctx, '#5d4c3c', x - 3.5, 254 - h, 7, h + 4, 1);
    slab(ctx, '#85705a', x - 3.5, 254 - h, 3.2, h + 4, 1);
    slab(ctx, '#6f7f4c', x - 3.5, 242, 7, 5);
  }
  under(ctx, 810, 292, 16);
  for (const x of [790, 830]) slab(ctx, '#6d4f33', x - 2, 224, 4, 68);
  slab(ctx, '#4e3825', 780, 218, 60, 40, 2);
  slab(ctx, '#f3ead2', 783, 221, 54, 34, 1);
  for (let i = 0; i < 4; i++) {
    stroke(ctx, '#d0473f', 1.8, 788, 227 + i * 7.2, 791, 230 + i * 7.2);
    stroke(ctx, '#d0473f', 1.8, 791, 227 + i * 7.2, 788, 230 + i * 7.2);
    stroke(ctx, i === 3 ? '#d0473f' : '#5a4a42', 1.7, 796, 228.5 + i * 7.2, 830 - (i * 5) % 9, 228.5 + i * 7.2);
  }
}

export function thistle(ctx: Ctx, x: number, y: number, sway: number): void {
  at(ctx, x, y, 0.82, () => {
    stroke(ctx, '#3f7046', 3, 0, 0, sway * 0.4, -44);
    stroke(ctx, '#3f7046', 2.5, 0, -22, 14 + sway * 0.4, -38);
    for (const [dy, s] of [[-4, 1], [-16, 0.8]]) {
      poly(ctx, '#5a9a5a', 0, dy, -18 * s, dy - 9, -11 * s, dy - 10, -14 * s, dy - 17, -5, dy - 10);
      poly(ctx, '#3a6a42', 0, dy, 18 * s, dy - 8, 11 * s, dy - 10, 15 * s, dy - 17, 5, dy - 10);
    }
    for (const [fx, fy, r] of [[sway * 0.4, -50, 7], [15 + sway * 0.4, -42, 5]]) {
      for (let i = -3; i <= 3; i++) stroke(ctx, i < 0 ? '#d08be8' : '#9a4fc0', 2, fx, fy, fx + i * r * 0.36 + sway * 0.3, fy - r * 1.8 + Math.abs(i));
      oval(ctx, '#4f8a52', fx, fy + 2, r, r * 0.85);
      oval(ctx, '#7ab36f', fx - r * 0.3, fy + 1, r * 0.5, r * 0.55);
    }
  });
}

/** Marram grass and a rope, nearer than he is. */
export function beachNear(ctx: Ctx, wide: number): void {
  for (const [from, to] of [[0, 0.09], [0.3, 0.36], [0.72, 0.8], [0.93, 1]]) {
    const n = Math.round(((to - from) * wide) / 9);
    for (let i = 0; i < n; i++) tuft(ctx, from * wide + i * 9, H + 6, 24 + hash01(i, 61) * 16, i * 11, '#a9b765', '#5d7a42');
  }
  rock(ctx, wide * 0.5, H + 5, 120, 20, 3, '#8d877b', '#5f5c57');
  fade(ctx, 0, H - 16, wide, 16, 'rgba(40,26,40,0)', 'rgba(40,26,40,0.16)');
}
