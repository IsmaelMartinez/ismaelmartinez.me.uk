/** Two hands in the dark, from as near as makes no difference: one has let go of a rail for it, and the other fits in it. */
import { hung } from './closer';
import { poly, slab, stroke, type Ctx } from './brush';
import { dimly } from './dimly';
import { inked } from './pixels';
import { H, W } from './places';
import type { Frame } from './render';

const HIS = ['#ffd0a8', '#f0ac84', '#c67a5e', '#8a4a40'] as const;
const SMALL = ['#f8c49a', '#e0a076', '#b87658', '#80504c'] as const;
/** When it dawns on whoever has the larger. */
const DAWNS = 1.4;

/** An orange sleeve with an elbow in it, a cuff, and what there is to be seen of a hand. */
function smaller(c: Ctx): void {
  const [S, s, d, D] = SMALL;
  poly(c, '#7a3f26', -262, -236, -166, -236, -140, -44, -34, -44, -26, 34, -150, 62, -222, 44, -262, -30);
  poly(c, '#d9863a', -262, -236, -169, -236, -143, -40, -37, -40, -30, 30, -150, 57, -219, 40, -262, -34);
  poly(c, '#ffb868', -262, -236, -204, -236, -196, -80, -170, -30, -143, -40, -37, -40, -36, -22, -150, -12, -214, -26, -240, -90, -262, -120);
  poly(c, '#a85c2c', -262, -56, -219, 40, -150, 57, -30, 30, -31, 14, -148, 36, -204, 20, -240, -46);
  poly(c, '#a85c2c', -169, -236, -143, -40, -154, -36, -172, -110, -182, -236);
  // What an elbow does to a sleeve.
  poly(c, '#a85c2c', -158, -20, -132, 8, -146, 2, -172, 14, -156, 0);
  poly(c, '#ffb868', -186, 6, -164, 20, -170, 28, -192, 14);
  poly(c, '#a85c2c', -96, -34, -82, -2, -92, -8, -104, -30);
  // A shirt cuff, which has been to a wedding.
  poly(c, '#8c7c86', -42, -46, -12, -44, -8, 32, -36, 37);
  poly(c, '#fff6e2', -39, -43, -15, -41, -13, 8, -37, 10);
  poly(c, '#cfc3c6', -37, 10, -13, 8, -11, 29, -34, 34);
  slab(c, '#e0a83c', -30, 14, 8, 8, 2);
  // His wrist, and as much of the back of his hand as anybody has left him.
  poly(c, D, -14, -32, 20, -40, 70, -34, 76, 28, 18, 34, -11, 22);
  poly(c, s, -12, -29, 20, -37, 70, -31, 72, 25, 18, 30, -9, 19);
  poly(c, S, -12, -29, 20, -37, 60, -31, 34, -16, 0, -8, -11, -6);
  poly(c, d, -9, 19, 18, 30, 60, 26, 40, 14, 10, 14, -9, 6);
}

/** The larger: a forearm that has pulled things out of bogs, and four fingers all the way round. `tight` is a squeeze, to make sure. */
function larger(c: Ctx, tight: number): void {
  const [S, s, d, D] = HIS;
  // Rolled as far as it goes, which has never been far.
  poly(c, '#6e6272', 218, -126, 256, -116, 330, -142, 330, 150, 250, 116, 214, 108);
  poly(c, '#e6dccd', 221, -122, 256, -111, 330, -136, 330, 144, 250, 111, 217, 104);
  poly(c, '#fffaf0', 221, -122, 256, -111, 330, -136, 330, -92, 262, -64, 220, -74);
  poly(c, '#a5939e', 217, 104, 250, 111, 330, 144, 330, 92, 262, 62, 218, 66);
  poly(c, '#a5939e', 246, -108, 252, -106, 262, 0, 256, 106, 248, 104, 253, 0);
  // Forearm, wrist, and the back of the hand with its corners.
  poly(c, D, 116, -62, 166, -72, 222, -96, 222, 84, 168, 66, 118, 66);
  poly(c, s, 116, -58, 166, -68, 222, -92, 222, 80, 168, 62, 118, 62);
  poly(c, S, 116, -58, 166, -68, 222, -92, 222, -46, 172, -30, 118, -22);
  poly(c, d, 118, 62, 168, 62, 222, 80, 222, 44, 170, 30, 118, 34);
  // Ginger all the way down. It lies the way that the rain runs off.
  for (const [x, y, w, h] of [[202, -64, 14, 12], [186, -44, 14, 10], [206, -24, 14, 12], [166, -48, 12, 10], [188, -6, 14, 12], [204, 22, 12, 12], [168, 8, 14, 10], [150, -28, 12, 10], [184, 34, 12, 10], [150, 20, 12, 10]] as const) {
    poly(c, y > 14 ? '#8f4a2c' : '#d9743a', x, y, x + w, y - 3, x + w * 0.4, y + h);
  }
  poly(c, D, 6, -66, 54, -88, 112, -76, 132, -50, 134, 56, 104, 84, 40, 88, 8, 60);
  poly(c, s, 9, -63, 55, -84, 110, -72, 129, -48, 130, 54, 102, 80, 42, 84, 11, 58);
  poly(c, S, 9, -63, 55, -84, 110, -72, 129, -48, 108, -34, 70, -44, 40, -22, 10, -24);
  poly(c, d, 130, 14, 130, 54, 102, 80, 42, 84, 24, 70, 78, 60, 104, 34, 112, 10);
  // Two tendons, for the gates.
  for (const y of [-30, 0]) {
    poly(c, d, 46, y + 8, 110, y - 2, 118, y + 4, 60, y + 14);
    poly(c, S, 46, y + 2, 106, y - 8, 112, y - 3, 50, y + 8);
  }
  // Four of them, each with a knuckle, two joints and a nail, and dark between.
  for (const [y, l, h] of [[-58, 98, 33], [-23, 108, 34], [13, 104, 33], [48, 84, 28]] as const) {
    const tip = 44 - l - tight * 4;
    poly(c, D, tip + 7, y, 26, y - 5, 48, y, 58, y + h * 0.4, 50, y + h + 1, 24, y + h + 4, tip + 7, y + h, tip, y + h * 0.7, tip, y + h * 0.25);
    poly(c, s, tip + 9, y + 3, 26, y - 2, 46, y + 3, 54, y + h * 0.4, 47, y + h - 2, 24, y + h, tip + 9, y + h - 3, tip + 3, y + h * 0.68, tip + 3, y + h * 0.28);
    poly(c, S, tip + 9, y + 3, 26, y - 2, 46, y + 3, 40, y + 11, 20, y + 9, tip + 12, y + 13, tip + 3, y + 14);
    poly(c, d, tip + 9, y + h - 3, 24, y + h, 47, y + h - 2, 52, y + h * 0.6, 30, y + h - 9, tip + 14, y + h - 10);
    const mid = tip + (44 - tip) * 0.45;
    poly(c, d, mid - 2, y + 6, mid + 2, y + 5, mid + 5, y + h * 0.5, mid + 1, y + h - 8, mid - 3, y + h * 0.5);
    slab(c, '#ffe6d2', Math.round(mid) + 8, y + 3, 14, 4);
    slab(c, '#ffe6d2', 32, y + 2, 8, 4);
    // Nails that have been hit with things.
    poly(c, '#c98a78', tip + 4, y + 9, tip + 16, y + 7, tip + 18, y + h - 13, tip + 5, y + h - 11);
    poly(c, '#ffe0d0', tip + 5, y + 10, tip + 14, y + 9, tip + 15, y + h - 17, tip + 6, y + h - 15);
  }
  // The thumb goes over the top of the lot.
  poly(c, D, 92, -76, 62, -94, 10, -98, -30, -86, -40, -72, -30, -58, 6, -60, 44, -50, 78, -44);
  poly(c, s, 90, -73, 60, -90, 10, -94, -28, -83, -36, -72, -28, -62, 6, -64, 46, -54, 76, -48);
  poly(c, S, 90, -73, 60, -90, 10, -94, -28, -83, -34, -76, 8, -82, 50, -76, 78, -62);
  poly(c, d, 14, -80, 20, -78, 18, -66, 10, -66);
  poly(c, '#c98a78', -34, -76, -20, -84, -8, -82, -12, -74, -30, -69);
  poly(c, '#ffe0d0', -30, -76, -19, -81, -11, -80, -15, -76, -28, -72);
}

/** And one small thumb, on top of that, being friendly. */
function thumb(c: Ctx): void {
  const [S, s, d, D] = SMALL;
  poly(c, D, -26, 20, -28, -8, -16, -30, 14, -42, 28, -36, 26, -24, 6, -14, -2, 4, -2, 22);
  poly(c, s, -23, 18, -25, -7, -14, -27, 14, -38, 24, -33, 23, -26, 4, -17, -5, 3, -5, 19);
  poly(c, S, -25, -7, -14, -27, 14, -38, 20, -34, -6, -22, -16, -4, -18, 14, -23, 14);
  poly(c, d, -9, 8, -5, 3, -5, 19, -12, 19);
  poly(c, '#ffe6d2', 10, -36, 20, -36, 22, -31, 12, -29);
}

/** The two of them, with the rest of the ceiling behind, minding its own business. */
export function clasp(ctx: Ctx, f: Frame, t: number): void {
  const age = f.still ? DAWNS + 1 : f.line!.age;
  // Tiles, by what light there is, and it is all from the window.
  slab(ctx, '#3a4468', 0, 0, W, H);
  for (let j = 0; j < 7; j++) for (let i = 0; i < 9; i++) {
    const [x, y] = [i * 80 - 40 * (j % 2), j * 54];
    slab(ctx, (i * 3 + j) % 4 ? '#4b5880' : '#53618a', x + 2, y + 2, 76, 50);
    slab(ctx, '#6474a0', x + 2, y + 2, 76, 2);
  }
  dimly(ctx, 'rgba(34,40,88,0.62)', '#7f93c2', c => {
    for (const [i, x, y, tone] of [[0, 58, -58, '#c98a58'], [1, 196, -84, '#bd7e50'], [2, 356, -62, '#c98a58'], [3, 478, -90, '#b87a4c'], [4, 592, -60, '#c98a58']] as const) {
      inked(c, 'clasp ham', i, x, y, [40, 4, 40, 172], h => hung(h, 0, 0, tone));
    }
  });
  poly(ctx, 'rgba(160,186,232,0.12)', 0, 0, 150, 0, 420, H, 90, H);
  const sway = f.still ? 0 : Math.round(Math.sin(t * 1.3)) * 2;
  const tight = age > DAWNS && age < DAWNS + 0.24 ? 1 : 0;
  dimly(ctx, 'rgba(44,52,108,0.26)', '#b6caec', c => {
    inked(c, 'clasp', tight, 316, 212 + sway, [332, 232, 332, 154], h => {
      h.save();
      h.translate(-64, 8);
      smaller(h);
      h.restore();
      larger(h, tight);
      h.save();
      h.translate(-48, -44);
      thumb(h);
      h.restore();
    });
  });
  // It has been squeezed back.
  if (f.still || (age > DAWNS && age < DAWNS + 1.2)) for (const [x, y, u, v] of [[236, 92, 224, 72], [262, 84, 260, 60], [288, 88, 296, 68]]) {
    stroke(ctx, '#1f2340', 8, x, y + sway, u, v + sway);
    stroke(ctx, '#e8f0ff', 4, x, y + sway, u, v + sway);
  }
}
