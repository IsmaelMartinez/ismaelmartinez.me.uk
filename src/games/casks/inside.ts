/** The Drookit Donkey from within, and the dining room of Can MacPuig. */
import { hash01 } from '../engine';
import { at, fade, glow, oval, poly, slab, stroke, under, words, type Ctx } from './brush';
import { H, W, WIDTH } from './places';

const WIDE = WIDTH.pub;
/** The window that lets the weather in, or a view of it. */
export const WINDOW = { x: 106, y: 124, w: 56, h: 60 };

function panelling(ctx: Ctx, wide: number, top: number, floor: number, light: string, dark: string): void {
  slab(ctx, dark, 0, top, wide, floor - top);
  for (let x = 0; x < wide; x += 26) {
    slab(ctx, light, x + 2, top + 8, 22, floor - top - 14, 1);
    slab(ctx, 'rgba(255,255,255,0.09)', x + 2, top + 8, 2, floor - top - 14);
    slab(ctx, 'rgba(0,0,0,0.2)', x + 22, top + 8, 2, floor - top - 14);
  }
  slab(ctx, light, 0, top, wide, 5);
  slab(ctx, 'rgba(255,255,255,0.16)', 0, top, wide, 1.6);
}

function frame(ctx: Ctx, x: number, y: number, w: number, h: number, inside: () => void): void {
  slab(ctx, 'rgba(20,10,20,0.3)', x + 3, y + 4, w, h, 2);
  slab(ctx, '#8d6a2f', x, y, w, h, 2);
  slab(ctx, '#e0b95a', x, y, w, 2.5, 1);
  slab(ctx, '#e0b95a', x, y, 2.5, h, 1);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 5, y + 5, w - 10, h - 10);
  ctx.clip();
  inside();
  ctx.restore();
}

export function pubRoom(ctx: Ctx): void {
  // Walls the colour of two hundred years of smoke, and beams to hit your head on.
  fade(ctx, 0, 0, WIDE, 210, '#6a4434', '#a8764e', '#b98a5c');
  for (let i = 0; i < 90; i++) slab(ctx, i % 2 ? 'rgba(60,30,20,0.09)' : 'rgba(255,226,170,0.08)', hash01(i, 3) * WIDE, 34 + hash01(i, 5) * 160, 8 + hash01(i, 7) * 20, 5, 2);
  slab(ctx, '#3a2620', 0, 0, WIDE, 24);
  slab(ctx, '#543a2e', 0, 20, WIDE, 7);
  for (let x = 40; x < WIDE; x += 120) {
    poly(ctx, '#3a2620', x, 24, x + 20, 24, x + 16, 58, x + 4, 58);
    poly(ctx, '#5d4133', x, 24, x + 8, 24, x + 8, 58, x + 4, 58);
  }
  panelling(ctx, WIDE, 196, 286, '#6e4632', '#4a2d24');
  // The floor: boards, and rings where glasses have been put down on it.
  fade(ctx, 0, 284, WIDE, H - 284, '#7d5539', '#5a3a2b');
  for (let r = 0; r < 6; r++) {
    const y = 290 + r * 8 + r * r;
    stroke(ctx, 'rgba(36,18,14,0.5)', 1.2, 0, y, WIDE, y);
    for (let i = 0; i < 12; i++) stroke(ctx, 'rgba(36,18,14,0.5)', 1.2, hash01(r * 13 + i, 9) * WIDE, y, hash01(r * 13 + i, 9) * WIDE + 1, y + 8 + r * 2);
    for (let i = 0; i < 18; i++) stroke(ctx, 'rgba(255,210,150,0.1)', 1, hash01(r * 19 + i, 11) * WIDE, y + 4, hash01(r * 19 + i, 11) * WIDE + 22, y + 4);
  }

  // The way out.
  slab(ctx, '#3a2620', 12, 148, 70, 138, 2);
  slab(ctx, '#7a2f3a', 18, 154, 58, 132, 2);
  slab(ctx, '#9c414c', 18, 154, 28, 132, 2);
  for (const x of [32, 47, 62]) stroke(ctx, '#58202a', 1.2, x, 156, x, 284);
  oval(ctx, '#f0c04c', 68, 222, 2.6);
  slab(ctx, '#d9b77a', 24, 281, 50, 5, 1);
  // Coats, one of which nobody has asked for since 1974.
  slab(ctx, '#3a2620', 86, 170, 4, 4);

  // The window's hole is left open, for whatever is going on outside.
  slab(ctx, '#3a2620', WINDOW.x - 7, WINDOW.y - 7, WINDOW.w + 14, WINDOW.h + 14, 2);
  ctx.clearRect(WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h);
  slab(ctx, '#8b6545', WINDOW.x - 11, WINDOW.y + WINDOW.h + 5, WINDOW.w + 22, 6, 1);
  for (const [x, d] of [[WINDOW.x - 10, 1], [WINDOW.x + WINDOW.w - 6, -1]]) {
    poly(ctx, '#a8403c', x, WINDOW.y - 9, x + 16, WINDOW.y - 9, x + 8 + d * -4, WINDOW.y + 40, x + 14 - (d + 1) * 6, WINDOW.y + 66, x + (1 - d) * 7, WINDOW.y + 66);
    poly(ctx, '#c9625a', x, WINDOW.y - 9, x + 5, WINDOW.y - 9, x + 3 + (1 - d) * 3, WINDOW.y + 60, x + (1 - d) * 7, WINDOW.y + 60);
  }
  slab(ctx, '#d9b77a', WINDOW.x - 14, WINDOW.y - 12, WINDOW.w + 28, 4, 2);

  // Pictures of teams that lost, and fish that got smaller.
  frame(ctx, 196, 104, 58, 40, () => {
    slab(ctx, '#d9c79a', 196, 104, 58, 40);
    for (let i = 0; i < 7; i++) {
      oval(ctx, '#6a4a36', 206 + i * 6.4, 122, 2.2);
      slab(ctx, i % 2 ? '#7a2f3a' : '#9c414c', 203.4 + i * 6.4, 124.4, 5.2, 9);
    }
  });
  frame(ctx, 270, 92, 40, 50, () => {
    slab(ctx, '#7fa9b3', 270, 92, 40, 50);
    poly(ctx, '#4f7f6a', 270, 142, 270, 122, 288, 108, 310, 126, 310, 142);
    oval(ctx, '#f6f2e6', 296, 104, 4);
  });
  at(ctx, 338, 124, 1, () => {
    slab(ctx, '#5a3a24', -22, -10, 44, 22, 8);
    oval(ctx, '#8fa8a0', -2, 1, 13, 4.6);
    poly(ctx, '#8fa8a0', 9, 1, 17, -5, 17, 7);
    oval(ctx, '#33303a', -10, 0, 1);
  });

  // The fire, with a chimney breast of its own stone.
  slab(ctx, '#7f7467', 372, 60, 104, 226);
  for (let r = 0; r < 23; r++) for (let i = 0; i < 6; i++) if (hash01(r * 7 + i, 13) > 0.35) slab(ctx, hash01(r * 7 + i, 15) > 0.5 ? 'rgba(255,236,206,0.2)' : 'rgba(30,18,24,0.22)', 374 + i * 17 + (r % 2) * 6, 62 + r * 9.6, 14.5, 7.8, 1.5);
  slab(ctx, '#4a2d24', 364, 184, 120, 9, 1);
  slab(ctx, '#8b6545', 364, 184, 120, 3, 1);
  ctx.fillStyle = '#241612';
  ctx.beginPath();
  ctx.roundRect(388, 202, 72, 84, [22, 22, 0, 0]);
  ctx.fill();
  slab(ctx, '#5f574e', 380, 280, 88, 8, 1);
  for (const [x, c] of [[376, '#e0b95a'], [470, '#4f86a8'], [462, '#c9625a']] as const) {
    slab(ctx, c, x, 173, 7, 11, 2);
    slab(ctx, 'rgba(255,255,255,0.4)', x + 1, 174, 1.6, 8, 1);
  }
  // The first landlord, adding it up.
  frame(ctx, 394, 80, 58, 66, () => {
    fade(ctx, 394, 80, 58, 66, '#4a3a2a', '#2f241c');
    poly(ctx, '#2a2f3f', 402, 146, 408, 124, 440, 124, 446, 146);
    poly(ctx, '#f1eadb', 418, 124, 430, 124, 424, 138);
    oval(ctx, '#e2b090', 424, 110, 11, 13);
    oval(ctx, '#d9d3cb', 413, 114, 4, 9);
    oval(ctx, '#d9d3cb', 435, 114, 4, 9);
    for (const ex of [419, 428]) {
      oval(ctx, '#ffffff', ex, 107, 2.6, 2.2);
      oval(ctx, '#33303a', ex - 0.8, 107.4, 1.1);
    }
    stroke(ctx, '#a9a29a', 2, 415, 102, 421, 103.5);
    stroke(ctx, '#a9a29a', 2, 426, 103.5, 432, 102);
    stroke(ctx, '#7a3a30', 1.4, 419, 118, 429, 117);
  });

  // The pipes, on a nail, where they can do no harm.
  at(ctx, 508, 140, 0.92, () => {
    for (const [dx, tilt] of [[-8, -20], [2, -4], [12, 12]]) {
      stroke(ctx, '#241d28', 4, dx * 0.5, 0, dx + tilt * 0.5, -34);
      for (const k of [0.4, 0.75]) stroke(ctx, '#e9dfc8', 4.6, dx * 0.5 + (dx * 0.5 + tilt * 0.5) * k, -34 * k, dx * 0.5 + (dx * 0.5 + tilt * 0.5) * (k + 0.05), -34 * (k + 0.05));
    }
    oval(ctx, '#7a2f3a', 0, 8, 21, 13, 0.2);
    for (const dx of [-12, -4, 4, 12]) stroke(ctx, '#3f7a5a', 1.8, dx, -2, dx + 3, 18);
    for (const dy of [3, 12]) stroke(ctx, '#f0c04c', 1.2, -19, dy, 19, dy + 3);
    stroke(ctx, '#241d28', 3.6, -14, 16, -20, 34);
  });

  // What there would have been.
  slab(ctx, '#4a2d24', 564, 82, 66, 82, 2);
  slab(ctx, '#27322e', 568, 86, 58, 74, 1);
  for (let i = 0; i < 6; i++) {
    const y = 100 + i * 10;
    stroke(ctx, '#e8e6da', 1.4, 574, y, 606 - (i % 3) * 5, y);
    stroke(ctx, '#e8e6da', 1.4, 612, y, 619, y);
    if (i !== 5) stroke(ctx, '#ff8a7a', 1.6, 572, y + 1.4, 621, y - 1.6);
  }
  words(ctx, 'MENU', 597, 95.5, 7.5, '#f7e2a0');

  // Sixty whiskies, and the mirror that makes them a hundred and twenty.
  slab(ctx, '#3a2620', 646, 84, 182, 96, 2);
  fade(ctx, 652, 90, 170, 84, '#7d8f8a', '#a99a7c');
  const glass = ['#c9863c', '#8a4a24', '#e0a94c', '#5f7f4a', '#a5602c', '#33303a', '#d9b77a'];
  for (let r = 0; r < 3; r++) {
    const y = 116 + r * 27;
    for (let i = 0; i < 20; i++) {
      const x = 656 + i * 8.2;
      const h = 13 + hash01(r * 23 + i, 17) * 6;
      const c = glass[Math.floor(hash01(r * 23 + i, 19) * glass.length)];
      slab(ctx, c, x, y - h, 6, h, 1.4);
      slab(ctx, c, x + 1.9, y - h - 4.4, 2.2, 5);
      slab(ctx, '#f3ead2', x + 0.6, y - h * 0.62, 4.8, h * 0.34);
      slab(ctx, 'rgba(255,255,255,0.5)', x + 1, y - h + 1, 1, h - 3);
    }
    slab(ctx, '#5d4133', 650, y, 174, 4);
    slab(ctx, '#8b6545', 650, y, 174, 1.3);
  }
  // The kitchen end: a sink, and the view.
  slab(ctx, '#c4cfc6', 852, 96, 148, 190);
  for (let r = 0; r < 12; r++) for (let i = 0; i < 9; i++) slab(ctx, (r + i) % 5 === 0 ? '#9fbcc0' : '#dbe4da', 853.4 + i * 16.6, 98 + r * 15.4, 15.4, 14.2, 1);
  slab(ctx, '#8d8778', 862, 232, 138, 54, 1);
  slab(ctx, '#e9ede8', 862, 226, 138, 11, 2);
  slab(ctx, '#b4bfba', 880, 229, 62, 5, 2);
  stroke(ctx, '#8c9299', 4, 908, 226, 908, 204, 920, 202, 922, 208);
  slab(ctx, '#6f6a5e', 872, 246, 40, 34, 1);
  slab(ctx, '#6f6a5e', 922, 246, 40, 34, 1);

  // Behind the bar.
  slab(ctx, '#33211b', 636, 228, 206, 14);
  for (let i = 0; i < 9; i++) slab(ctx, ['#e8dfc9', '#c9863c'][i % 2], 652 + i * 6, 36 + (i % 2) * 2, 4, 12, 1);
  // Tankards on hooks.
  for (let i = 0; i < 9; i++) {
    const x = 662 + i * 18;
    stroke(ctx, '#2a1b16', 1.2, x, 58, x, 63);
    slab(ctx, '#8c9299', x - 4, 63, 8, 10, 1.5);
    slab(ctx, '#c4cdd3', x - 4, 63, 3, 10, 1.5);
    stroke(ctx, '#8c9299', 1.4, x + 4, 65, x + 7, 67, x + 4, 71);
  }
  slab(ctx, '#543a2e', 646, 54, 182, 5);
  // Light, where there is a lamp to give it.
  for (const x of [220, 560, 740, 930]) glow(ctx, x, 78, 130, '255,196,110');
  for (const x of [220, 560]) hangingLamp(ctx, x);
}

function hangingLamp(ctx: Ctx, x: number): void {
  stroke(ctx, '#2a1b16', 1.6, x, 24, x, 62);
  poly(ctx, '#2f6a58', x - 17, 76, x - 6, 62, x + 6, 62, x + 17, 76);
  poly(ctx, '#4f9a80', x - 17, 76, x - 6, 62, x, 62, x - 4, 76);
  oval(ctx, '#fff0b8', x, 77, 11, 4);
}

/** The bar itself, which stands in front of Dolors and behind Paco. */
export function bar(ctx: Ctx): void {
  under(ctx, 740, 300, 104);
  slab(ctx, '#4a2d24', 640, 238, 196, 60, 2);
  for (let i = 0; i < 7; i++) {
    slab(ctx, '#6e4632', 646 + i * 27.4, 246, 22, 46, 1);
    slab(ctx, '#865a40', 646 + i * 27.4, 246, 22, 3, 1);
    slab(ctx, 'rgba(0,0,0,0.25)', 666 + i * 27.4, 246, 2, 46);
  }
  slab(ctx, '#33211b', 640, 292, 196, 7, 1);
  slab(ctx, '#8b5a38', 632, 230, 212, 10, 3);
  slab(ctx, '#c08a55', 632, 230, 212, 3.5, 2);
  stroke(ctx, '#e0b95a', 2.6, 640, 284, 836, 284);
  // The taps, a towel and somebody's change, under observation.
  for (const [x, c] of [[766, '#c9453d'], [778, '#2f6a58']] as const) {
    slab(ctx, '#c4cdd3', x - 2, 208, 4, 22, 1);
    slab(ctx, c, x - 3.4, 196, 7, 14, 3);
  }
  slab(ctx, '#f0c04c', 700, 228.6, 5, 1.6, 0.8);
  // Eggs, in a jar.
  slab(ctx, 'rgba(196,222,206,0.85)', 798, 204, 21, 27, 4);
  for (const [x, y] of [[804, 225], [812, 225], [808, 218], [803, 213], [813, 212]]) oval(ctx, '#f3e9cf', x, y, 4.2, 3.6);
  oval(ctx, '#a9b38a', 808, 218, 4.2, 3.6);
  slab(ctx, '#c9453d', 797, 200, 23, 5, 1.5);
  slab(ctx, 'rgba(255,255,255,0.6)', 800, 207, 2, 18, 1);
}

export function loaf(ctx: Ctx): void {
  slab(ctx, '#b98a54', 652, 227, 42, 4, 1.5);
  ctx.fillStyle = '#a5602c';
  ctx.beginPath();
  ctx.roundRect(655, 212, 36, 16, [12, 12, 3, 3]);
  ctx.fill();
  ctx.fillStyle = '#d9944a';
  ctx.beginPath();
  ctx.roundRect(655, 211, 30, 12, [11, 9, 5, 5]);
  ctx.fill();
  for (const x of [663, 671, 679]) stroke(ctx, '#f3d9a0', 2, x, 214, x + 3, 221);
}

/** Every plate on the island, in columns. `extra` is Paco's contribution to the problem. */
export function plates(ctx: Ctx, sway: number): void {
  for (let c = 0; c < 6; c++) {
    const n = 11 + Math.floor(hash01(c, 23) * 11);
    for (let i = 0; i < n; i++) {
      const lean = Math.sin(i * 0.4 + c) * 1.8 + sway * (i / n) * (1 + (c % 3));
      const x = 946 + (c % 3) * 20 - Math.floor(c / 3) * 9 + lean;
      const y = 226 - i * 3.9 + Math.floor(c / 3) * 3;
      const r = 9.4 - (i % 4) * 0.8;
      oval(ctx, '#8fa3a8', x, y + 1.4, r, 2.5);
      oval(ctx, i % 5 === 2 ? '#a9c8d6' : i % 7 === 3 ? '#f0d9c6' : '#f8f6ee', x, y, r, 2.3);
    }
    slab(ctx, ['#c9863c', '#4f86a8', '#c9453d'][c % 3], 942 + (c % 3) * 20 - Math.floor(c / 3) * 9 + sway * (1 + (c % 3)), 226 - n * 3.9 - 6 + Math.floor(c / 3) * 3, 8, 8, 1.5);
  }
}

export function pubNear(ctx: Ctx): void {
  // Two chairs somebody meant to put away.
  for (const x of [190, 640, 1010]) {
    slab(ctx, '#20141a', x, H - 34, 5, 44, 2);
    slab(ctx, '#20141a', x + 36, H - 34, 5, 44, 2);
    slab(ctx, '#2a1b20', x, H - 34, 41, 8, 3);
    slab(ctx, '#2a1b20', x, H - 19, 41, 6, 2);
  }
}

/** Can MacPuig at dinner. It is always dinner. */
export function house(ctx: Ctx): void {
  fade(ctx, 0, 0, W, 250, '#2f2440', '#5a3f5e', '#7a5266');
  for (let i = 0; i < 26; i++) for (let r = 0; r < 7; r++) {
    const x = i * 26 + (r % 2) * 13;
    const y = 16 + r * 30;
    stroke(ctx, 'rgba(226,176,200,0.13)', 1.4, x, y + 8, x, y, x - 4, y - 4);
    oval(ctx, 'rgba(226,176,200,0.13)', x + 2, y - 5, 3, 4);
  }
  slab(ctx, '#3a2433', 0, 214, W, 40);
  slab(ctx, '#5f3f4c', 0, 212, W, 5);
  fade(ctx, 0, 250, W, H - 250, '#4a2f38', '#2f1d28');
  // Family. They all died of something, and most of them of finishing it.
  [[36, 50, 46, 56], [104, 34, 38, 48], [420, 40, 50, 58], [556, 54, 44, 54]].forEach(([x, y, w, h], i) =>
    frame(ctx, x, y, w, h, () => {
      fade(ctx, x, y, w, h, '#4a3a3a', '#241a24');
      poly(ctx, ['#3f5a4a', '#5a2f3a', '#33405a', '#5a4a2f'][i], x + 6, y + h, x + 12, y + h * 0.62, x + w - 12, y + h * 0.62, x + w - 6, y + h);
      oval(ctx, '#d9a88a', x + w / 2, y + h * 0.42, w * 0.2, h * 0.2);
      oval(ctx, ['#d9d3cb', '#4a3228', '#8a8290', '#d9d3cb'][i], x + w / 2, y + h * 0.27, w * 0.22, h * 0.1);
      stroke(ctx, '#33241f', 1.3, x + w / 2 - 4, y + h * 0.5, x + w / 2 + 4, y + h * 0.49);
    })
  );
  // A tall window, a moon, and the island asleep below it.
  slab(ctx, '#241a2f', 196, 26, 76, 150, 38);
  slab(ctx, '#3f5a86', 201, 31, 66, 140, 33);
  oval(ctx, '#fdf3d6', 246, 66, 12);
  oval(ctx, '#3f5a86', 252, 62, 10);
  poly(ctx, '#24344f', 201, 171, 201, 140, 226, 128, 246, 136, 267, 124, 267, 171);
  for (let i = 0; i < 9; i++) slab(ctx, '#ffd98a', 206 + hash01(i, 5) * 54, 142 + hash01(i, 7) * 22, 2, 2);
  stroke(ctx, '#241a2f', 3, 234, 30, 234, 171);
  for (const y of [78, 124]) stroke(ctx, '#241a2f', 3, 201, y, 267, y);
  poly(ctx, '#8a2f45', 182, 22, 208, 22, 200, 100, 186, 178, 176, 178);
  poly(ctx, '#8a2f45', 286, 22, 260, 22, 268, 100, 282, 178, 292, 178);
  // The clock has been wrong since the war. Nobody asks which.
  slab(ctx, '#3a2230', 518, 74, 30, 146, 3);
  slab(ctx, '#5f3f4c', 518, 74, 13, 146, 3);
  oval(ctx, '#fdf3d6', 533, 94, 10.5);
  stroke(ctx, '#33303a', 1.4, 533, 94, 533, 87);
  stroke(ctx, '#33303a', 1.4, 533, 94, 528, 97);
  slab(ctx, '#241a24', 525, 114, 16, 74, 1);
  glow(ctx, 330, 190, 260, '255,186,100');
}

/** The table, with the soup on it, and more soup behind that. */
export function supper(ctx: Ctx, clock: number): void {
  under(ctx, 340, 318, 250);
  slab(ctx, '#3a2230', 118, 236, 16, 84);
  slab(ctx, '#3a2230', 552, 236, 16, 84);
  poly(ctx, '#e9e2d2', 92, 226, 594, 226, 612, 246, 76, 246);
  poly(ctx, '#c9bfae', 76, 246, 612, 246, 606, 276, 82, 276);
  for (let i = 0; i < 18; i++) poly(ctx, i % 2 ? '#d9cfbe' : '#bdb2a2', 80 + i * 29.4, 246, 109 + i * 29.4, 246, 104 + i * 29.4, 280 + (i % 2) * 3, 86 + i * 29.4, 280);
  for (const [x, w] of [[140, 26], [286, 26], [490, 26]]) {
    oval(ctx, '#8d8778', x, 236, w, 5);
    oval(ctx, '#f8f6ee', x, 234.6, w, 5);
    oval(ctx, '#d98a3c', x, 234, w * 0.7, 3);
    oval(ctx, '#f0a83c', x - 5, 233.6, 3, 1.3);
    oval(ctx, '#5f8a4a', x + 6, 234.4, 3, 1.2);
  }
  // The big pot.
  slab(ctx, '#33303a', 366, 202, 70, 34, 10);
  slab(ctx, '#5a5566', 366, 202, 26, 34, 10);
  oval(ctx, '#33303a', 401, 203, 36, 7);
  oval(ctx, '#d98a3c', 401, 203, 31, 5);
  stroke(ctx, '#c4cdd3', 3, 416, 202, 432, 176);
  for (let i = 0; i < 3; i++) {
    const t = (clock * 0.35 + i / 3) % 1;
    oval(ctx, `rgba(255,240,220,${0.24 * (1 - t)})`, 390 + i * 10 + Math.sin(clock * 2 + i) * 4, 196 - t * 60, 6 + t * 9, 5 + t * 6);
  }
  for (const x of [196, 556]) {
    slab(ctx, '#e0b95a', x - 7, 233, 14, 3, 1);
    slab(ctx, '#e0b95a', x - 1.6, 210, 3.2, 24);
    slab(ctx, '#fdf3d6', x - 2.6, 194, 5.2, 17, 1);
    glow(ctx, x, 188, 60, '255,206,120');
    oval(ctx, '#f0a83c', x + Math.sin(clock * 9 + x) * 0.5, 188, 2.4, 5);
    oval(ctx, '#fff3c0', x, 189.6, 1.3, 2.6);
  }
}
