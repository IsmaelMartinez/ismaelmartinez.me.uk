/** The square: two traditions, one floor, every afternoon since 1922. */
import { hash01 } from '../engine';
import { at, fade, front, lamp, oval, poly, slab, stroke, tuft, under, words, type Ctx } from './brush';
import { manor } from './beach';
import { H, WIDTH } from './places';

const WIDE = WIDTH.square;
/** The top of the steeple, where the hat is. */
export const HAT = { x: 1062, y: 48 };

function church(ctx: Ctx): void {
  // The nave, built by one half and roofed by the other.
  slab(ctx, '#cdbfa6', 1084, 190, 118, 106);
  poly(ctx, '#b0a28a', 1202, 190, 1202, 296, 1176, 296, 1180, 190);
  for (let r = 0; r < 13; r++) for (let i = 0; i < 8; i++) if (hash01(r * 9 + i, 3) > 0.45) slab(ctx, hash01(r * 9 + i, 5) > 0.5 ? 'rgba(255,250,232,0.4)' : 'rgba(100,78,70,0.16)', 1086 + i * 14.4 + (r % 2) * 7, 192 + r * 8, 12.6, 6.6, 1);
  poly(ctx, '#6b6474', 1078, 192, 1098, 140, 1190, 140, 1210, 192);
  poly(ctx, '#8a8296', 1078, 192, 1098, 140, 1136, 140, 1124, 192);
  for (let r = 1; r < 7; r++) stroke(ctx, 'rgba(40,34,54,0.35)', 1, 1098 - r * 2.9, 140 + r * 7.4, 1190 + r * 2.9, 140 + r * 7.4);
  slab(ctx, '#57505f', 1080, 189, 128, 4);
  for (const x of [1098, 1168]) {
    slab(ctx, '#8d7f6c', x - 3, 212, 22, 48, 11);
    slab(ctx, '#3a4a6a', x, 215, 16, 42, 8);
    const glass = ['#e8553c', '#f0c04c', '#4f9a7a', '#5a8ac8', '#c88ad0'];
    for (let r = 0; r < 6; r++) for (let c = 0; c < 2; c++) slab(ctx, glass[(r * 2 + c + x) % 5], x + 2 + c * 6.6, 221 + r * 5.8, 5.4, 4.8, 1);
  }
  // Two doors, side by side, so that nobody has to hold one open.
  slab(ctx, '#8d7f6c', 1124, 238, 38, 58, 14);
  for (const [x, c, d] of [[1127, '#7a3f35', '#a5523f'], [1144, '#2f567a', '#4f86a8']] as const) {
    slab(ctx, c, x, 244, 15, 52, 6);
    slab(ctx, d, x, 244, 7, 52, 6);
    oval(ctx, '#f0c04c', x + 12, 272, 1.2);
  }
  // The tower and the steeple.
  slab(ctx, '#dccfb6', 1040, 122, 46, 174);
  poly(ctx, '#b0a28a', 1086, 122, 1086, 296, 1068, 296, 1070, 122);
  for (let r = 0; r < 21; r++) for (let i = 0; i < 4; i++) if (hash01(r * 5 + i, 7) > 0.5) slab(ctx, hash01(r * 5 + i, 9) > 0.5 ? 'rgba(255,250,232,0.45)' : 'rgba(100,78,70,0.18)', 1042 + i * 10.6 + (r % 2) * 4, 125 + r * 8, 9.4, 6.6, 1);
  slab(ctx, '#8d7f6c', 1036, 118, 54, 5, 1);
  slab(ctx, '#8d7f6c', 1036, 176, 54, 4, 1);
  slab(ctx, '#3a3346', 1053, 138, 20, 30, 10);
  poly(ctx, '#e8b23f', 1056, 160, 1059, 148, 1067, 148, 1070, 160);
  oval(ctx, '#b98528', 1063, 161, 2);
  oval(ctx, '#8d7f6c', 1063, 198, 14);
  oval(ctx, '#fdf3d6', 1063, 198, 12);
  for (let i = 0; i < 12; i++) oval(ctx, '#33303a', 1063 + Math.cos((i * Math.PI) / 6) * 9.6, 198 + Math.sin((i * Math.PI) / 6) * 9.6, i % 3 ? 0.6 : 1.1);
  stroke(ctx, '#33303a', 1.6, 1063, 198, 1058, 194);
  stroke(ctx, '#33303a', 1.2, 1063, 198, 1063, 189);
  poly(ctx, '#57505f', 1036, 119, 1062, 52, 1090, 119);
  poly(ctx, '#8a8296', 1036, 119, 1062, 52, 1062, 119);
  for (let r = 1; r < 8; r++) stroke(ctx, 'rgba(40,34,54,0.35)', 1, 1062 - r * 3.2, 52 + r * 8.4, 1062 + r * 3.4, 52 + r * 8.4);
  slab(ctx, '#3a3346', 1057, 92, 10, 14, 5);
  stroke(ctx, '#c9a24a', 1.8, 1062, 54, 1062, 40);
}

/** The butcher's, never open, with things hanging in it that he will dream about. */
function stall(ctx: Ctx): void {
  front(ctx, 308, 296, 128, 132, { wall: '#efe0c4', roof: '#a5523f', seed: 71, rows: 2, cols: 3, shutters: '#7a2f3a', chimney: true });
  slab(ctx, '#7a2f3a', 314, 212, 116, 84, 1);
  slab(ctx, '#9c414c', 314, 212, 116, 13, 1);
  words(ctx, 'CARN · MEAT', 372, 222, 9.5, '#fdf3d6');
  slab(ctx, '#33241f', 320, 230, 74, 42, 1);
  slab(ctx, '#6a4a42', 322, 232, 70, 38);
  stroke(ctx, '#c4cdd3', 1.6, 322, 237, 392, 237);
  for (let i = 0; i < 6; i++) {
    const x = 330 + i * 11;
    stroke(ctx, '#c4cdd3', 1, x, 237, x, 241);
    if (i % 3 === 0) {
      oval(ctx, '#a8443c', x, 251, 5.4, 9);
      oval(ctx, '#f3d9c6', x - 1.8, 249, 2, 6);
    } else if (i % 3 === 1) {
      for (let k = 0; k < 4; k++) oval(ctx, k % 2 ? '#8a4a36' : '#a55a42', x + (k % 2) * 1.6, 244 + k * 5.4, 2.6, 3.2);
    } else {
      poly(ctx, '#d98a7a', x - 4, 241, x + 4, 241, x + 6, 259, x - 5, 259);
      stroke(ctx, '#f7e4d6', 1.4, x - 2, 244, x - 1, 257);
    }
  }
  poly(ctx, 'rgba(255,255,255,0.22)', 322, 232, 356, 232, 332, 270, 322, 270);
  slab(ctx, '#5e1f2a', 400, 230, 26, 66, 1);
  slab(ctx, '#c9e0de', 404, 235, 18, 24, 1);
  slab(ctx, '#fdf3d6', 407, 243, 12, 8, 1);
  for (let i = 0; i < 12; i++) poly(ctx, i % 2 ? '#fdf3d6' : '#c9453d', 312 + i * 10, 225, 322 + i * 10, 225, 323 + i * 10, 233, 312 + i * 10, 233);
}

function fountain(ctx: Ctx): void {
  under(ctx, 562, 300, 70);
  oval(ctx, '#8d8172', 562, 288, 64, 13);
  slab(ctx, '#8d8172', 498, 276, 128, 13);
  oval(ctx, '#b5a892', 562, 276, 64, 12);
  poly(ctx, '#a4977f', 498, 276, 498, 289, 530, 299, 530, 287);
  oval(ctx, '#3f93a8', 562, 275, 57, 9);
  oval(ctx, '#8fd4d8', 552, 273, 36, 4);
  for (let i = 0; i < 9; i++) stroke(ctx, 'rgba(70,56,50,0.4)', 1, 508 + i * 13.4, 285 - Math.abs(i - 4) * 0.6, 508 + i * 13.4, 297 - Math.abs(i - 4) * 1.6);
  // The founders: a handshake, and what the other hands are doing.
  slab(ctx, '#9a8d79', 546, 224, 32, 52, 2);
  slab(ctx, '#bbae97', 546, 224, 16, 52, 2);
  slab(ctx, '#8d8172', 541, 220, 42, 6, 1);
  slab(ctx, '#7c705f', 552, 236, 20, 12, 1);
  const bronze = ['#5f8a78', '#3f6656'];
  for (const s of [-1, 1]) {
    at(ctx, 562 + s * 10, 221, 1, () => {
      ctx.scale(-s, 1);
      poly(ctx, bronze[1], -6, 0, -6, -34, 6, -34, 8, 0);
      poly(ctx, bronze[0], -6, 0, -6, -34, 0, -34, 0, 0);
      oval(ctx, bronze[0], 0, -41, 5.4, 6);
      if (s < 0) poly(ctx, bronze[1], -7, -44, 7, -44, 3, -52, -5, -51);
      else slab(ctx, bronze[1], -7, -47, 14, 4, 2);
      stroke(ctx, bronze[0], 4, 4, -30, 11, -22);
      stroke(ctx, bronze[1], 3.4, 2, -26, 8, -14, 15, -11);
    });
  }
  oval(ctx, '#f6f6f2', 551, 170, 2.2, 1.2);
}

export function square(ctx: Ctx): void {
  // The hill behind, with the house on it, near enough now to hear the spoons.
  poly(ctx, '#4a8049', 0, 240, 0, 130, 200, 112, 420, 120, 700, 104, 960, 118, 1180, 96, 1300, 72, 1400, 56, WIDE, 60, WIDE, 260, 0, 260);
  poly(ctx, '#77b05a', 0, 156, 0, 130, 200, 112, 420, 120, 700, 104, 960, 118, 1180, 96, 1300, 72, 1400, 56, 1360, 110, 1200, 136, 900, 140, 400, 148);
  for (let i = 0; i < 44; i++) tuft(ctx, hash01(i, 3) * WIDE, 126 + hash01(i, 5) * 20 - Math.max(0, hash01(i, 3) * WIDE - 1100) * 0.14, 6, i);
  manor(ctx, 1432, 78, 0.9);
  poly(ctx, '#e6cb8c', 1384, 300, 1392, 250, 1424, 210, 1404, 170, 1430, 130, 1424, 92, 1434, 92, 1442, 132, 1422, 170, 1446, 212, 1420, 254, 1424, 300);
  // Houses all round, no two of a mind.
  front(ctx, 88, 296, 98, 122, { wall: '#c9d8c0', roof: '#8a4a40', seed: 3, rows: 2, cols: 3, door: '#7a3f35', shutters: '#4f6f96', chimney: true });
  front(ctx, 186, 296, 122, 146, { wall: '#f0c9a0', roof: '#a5523f', seed: 17, rows: 3, cols: 3, shutters: '#5f7f52' });
  stall(ctx);
  front(ctx, 436, 296, 96, 138, { wall: '#d9c7dc', roof: '#6b6474', steps: true, seed: 23, rows: 3, cols: 2, door: '#3f7a5a', chimney: true });
  front(ctx, 532, 296, 118, 118, { wall: '#f4efe2', roof: '#a5523f', seed: 29, rows: 2, cols: 3, door: '#c9453d', shutters: '#3f6f96' });
  front(ctx, 650, 296, 104, 150, { wall: '#e9a894', roof: '#8a4a40', seed: 37, rows: 3, cols: 3, shutters: '#fdf3d6', chimney: true });
  front(ctx, 754, 296, 112, 126, { wall: '#efd291', roof: '#6b6474', steps: true, seed: 43, rows: 2, cols: 3, door: '#4f6f96', chimney: true });
  front(ctx, 866, 296, 100, 112, { wall: '#bcd3cd', roof: '#a5523f', seed: 53, rows: 2, cols: 2, shutters: '#7a2f3a' });
  front(ctx, 966, 296, 74, 98, { wall: '#f1e6cf', roof: '#8a4a40', seed: 61, rows: 2, cols: 2, door: '#5f7f52' });
  church(ctx);
  // A garden wall for the cat, with orange trees that have never seen an orange.
  for (const x of [1226, 1300, 1350]) {
    slab(ctx, '#6d5236', x - 2, 214, 4, 40);
    for (const [dx, dy, r] of [[-10, 0, 13], [8, -4, 14], [-1, -14, 13]]) oval(ctx, '#3f7a42', x + dx, 208 + dy, r);
    for (const [dx, dy, r] of [[-13, -4, 7], [2, -16, 8], [5, -6, 5]]) oval(ctx, '#6aa957', x + dx, 208 + dy, r);
  }
  slab(ctx, '#bfb29a', 1204, 240, 172, 56);
  for (let r = 0; r < 6; r++) for (let i = 0; i < 12; i++) if (hash01(r * 13 + i, 11) > 0.4) slab(ctx, hash01(r * 13 + i, 13) > 0.5 ? 'rgba(255,250,232,0.45)' : 'rgba(90,70,64,0.2)', 1206 + i * 14.2 + (r % 2) * 6, 244 + r * 8.4, 12, 6.4, 1.5);
  slab(ctx, '#d8ccb4', 1200, 236, 180, 6, 1);
  // Can MacPuig's gate.
  for (const x of [1378, 1434]) {
    slab(ctx, '#8d8172', x, 226, 12, 72, 1);
    slab(ctx, '#b0a48e', x, 226, 5, 72, 1);
    oval(ctx, '#8d8172', x + 6, 222, 7);
  }
  for (let i = 0; i < 6; i++) stroke(ctx, '#2c2636', 1.8, 1394 + i * 7, 296, 1394 + i * 7, 244 - Math.sin((i / 5) * Math.PI) * 9);
  stroke(ctx, '#2c2636', 1.6, 1390, 256, 1434, 256);
  slab(ctx, '#fdf3d6', 1400, 262, 26, 13, 1);
  stroke(ctx, '#c9453d', 1.3, 1403, 266.5, 1423, 266.5);
  stroke(ctx, '#7a5a4a', 1.1, 1405, 270.5, 1420, 270.5);
  slab(ctx, '#8d8172', 1446, 246, 54, 52);

  // The floor: flagstones, a compass nobody follows, and a chalk line down the middle.
  poly(ctx, '#c4b59b', 0, 294, WIDE, 294, WIDE, H, 0, H);
  fade(ctx, 0, 292, WIDE, H - 292, 'rgba(255,244,214,0.3)', 'rgba(110,84,80,0.26)');
  for (let r = 0; r < 7; r++) {
    const y = 297 + r * 6 + r * r * 0.9;
    const w = 24 + r * 6;
    stroke(ctx, 'rgba(110,88,76,0.32)', 1, 0, y, WIDE, y);
    for (let i = 0; i < WIDE / w + 1; i++) {
      const x = i * w + (r % 2) * (w / 2);
      stroke(ctx, 'rgba(110,88,76,0.32)', 1, x, y, x + (x - 750) * 0.006, y + 6 + r * 1.8);
      const k = hash01(i * 7 + r * 31, 17);
      if (k > 0.62) slab(ctx, k > 0.84 ? 'rgba(255,248,226,0.45)' : 'rgba(120,94,84,0.15)', x + 1, y + 1, w - 2, 5 + r * 1.8);
    }
  }
  for (let i = 0; i < 9; i++) stroke(ctx, 'rgba(255,255,255,0.75)', 2, 784 + i * 1.2, 300 + i * 6.4, 785 + i * 1.2, 303 + i * 6.4);
  // Confetti from yesterday, and from the hundred years before it.
  const paint = ['#d9443f', '#f0c04c', '#3f7fb0', '#f6f2e6', '#4f9a5a'];
  for (let i = 0; i < 90; i++) slab(ctx, paint[i % 5], hash01(i, 21) * WIDE, 300 + hash01(i, 23) * 56, 2.2, 1.4);
  fountain(ctx);
  for (const x of [282, 470, 1008]) lamp(ctx, x, 302);

  // The way down to the harbour.
  slab(ctx, '#a89c88', 0, 160, 92, 136);
  slab(ctx, '#c5b9a3', 0, 160, 92, 9);
  for (let i = 0; i < 18; i++) slab(ctx, i % 2 ? 'rgba(255,250,232,0.35)' : 'rgba(90,70,64,0.2)', hash01(i, 25) * 80, 172 + hash01(i, 27) * 116, 11, 6, 1);
  ctx.fillStyle = '#6fb6c8';
  ctx.beginPath();
  ctx.roundRect(18, 190, 58, 106, [29, 29, 0, 0]);
  ctx.fill();
  fade(ctx, 20, 226, 54, 34, '#3f93b8', '#6fc2cf');
  poly(ctx, '#b8433f', 36, 246, 72, 243, 68, 253, 42, 253);
  slab(ctx, '#f6f2e6', 46, 236, 20, 9, 1);
  for (let i = 0; i < 6; i++) slab(ctx, i % 2 ? '#9a8d79' : '#bbae97', 20, 260 + i * 6, 54, 6);
  slab(ctx, '#3f6f96', 26, 174, 40, 12, 1);
  words(ctx, '↓ 104', 46, 183, 9, '#ffffff');
  // Benches, café tables and somebody's abandoned lunch: soup.
  for (const [x, y] of [[640, 304], [1250, 306]]) {
    under(ctx, x, y, 26);
    slab(ctx, '#5a7f52', x - 24, y - 13, 48, 4, 1);
    slab(ctx, '#7fae6a', x - 24, y - 24, 48, 5, 1);
    for (const dx of [-20, 18]) slab(ctx, '#33303a', x + dx, y - 24, 2.6, 24);
  }
  // Núria's crate, which is hers for the length of the dispute.
  under(ctx, 825, 299, 20);
  slab(ctx, '#8a6238', 808, 284, 34, 15, 1);
  slab(ctx, '#b98a54', 808, 284, 18, 15, 1);
  stroke(ctx, '#6d4b29', 1, 808, 291, 842, 291);
}

export function squareNear(ctx: Ctx, wide: number): void {
  // Backs of heads, watching: they have been here since lunch.
  for (const f of [0.07, 0.34, 0.95]) {
    for (let i = 0; i < 4; i++) {
      const x = wide * f + i * 34 + hash01(i, 63) * 9;
      const c = ['#3a2f45', '#4a3a48', '#33303f', '#443645'][i];
      oval(ctx, c, x, H + 12, 21, 20);
      oval(ctx, c, x, H - 11 + hash01(i, 65) * 5, 8.5, 9.5);
      if (i % 2) slab(ctx, c, x - 11, H - 19 + hash01(i, 65) * 5, 22, 3.5, 1.5);
    }
  }
  fade(ctx, 0, H - 14, wide, 14, 'rgba(40,26,40,0)', 'rgba(40,26,40,0.2)');
}
