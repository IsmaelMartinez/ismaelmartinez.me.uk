/** What is looked at from closer to: a slice with a lighthouse through it, and half of somebody's bread. */
import { hash01 } from '../engine';
import { dot, oval, poly, slab, stroke, type Ctx } from './brush';
import { clasp } from './clasp';
import { banded, block, huge, hung } from './closer';
import type { LineKey } from './lines/en';
import { mouthAt } from './figure';
import { inked, PIXEL, stamp, within } from './pixels';
import { H, W } from './places';
import type { Frame, Mouth } from './render';
import { LOFT, paintFar, paintLoft } from './scene';
import type { Speaker, Story } from './story';
import { mix } from './tones';

export type Near = 'thin' | 'huge' | 'bread' | 'door' | 'hand' | 'clasp';
const NEAR_BY: Partial<Record<LineKey, Near>> = { 'cut.thin': 'thin', 'cut.hamish': 'huge', 'crumb.half': 'bread', 'crumb.who': 'bread', 'crumb.you': 'bread', 'tue.ten': 'door', 'tue.tide': 'door', 'tue.queue': 'door', 'own.holding': 'clasp', 'week.hand': 'hand', 'week.quim': 'hand' };
/** Which of them a line is told with, if any. */
export const closing = (f: { story: Story; line: { key: LineKey; age: number } | null }): Near | null => (f.story.place === 'butcher' && !f.story.away && f.line && NEAR_BY[f.line.key]) || null;

/** Where everybody's words go in it. */
export function nearMouth(who: Speaker, near: Near, camera: number): Mouth | null {
  if (near === 'thin') return null;
  if (near === 'huge') return { x: camera + 200, y: 92 };
  // The hand has the top of the picture to itself: what is told goes at the foot of it, and what he says beside his cap.
  if (near === 'hand') return who === 'title' ? { x: camera + W / 2, y: 292, below: true } : { x: camera + 226, y: 118, to: camera + 262, beside: true };
  if (near === 'clasp') return { x: camera + 480, y: 66 };
  if (near === 'door') return { x: camera + 112, y: 206 };
  return { x: camera + (who === 'nuria' ? 190 : 450), y: 74 };
}

const INK = '#2a1626';

/** What is out of the window: the same weather as the harbour has, baked, with the sea where this picture wants it. */
let view: HTMLCanvasElement | null = null;
function outOfWindow(ctx: Ctx): void {
  if (!view) {
    view = document.createElement('canvas');
    [view.width, view.height] = [W / PIXEL, H / PIXEL];
    const c = view.getContext('2d')!;
    c.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, -174, 25 - LOFT);
    paintLoft(c, 'harbour', 'sun');
    c.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, -174, 25);
    paintFar(c, 'harbour', 'sun');
  }
  stamp(ctx, view, 0, 0, 0, 0);
}

/** A gull a long way off, on business of its own. */
function passing(ctx: Ctx, x: number, y: number, flap: number): void {
  poly(ctx, '#8fa4bc', x - 2, y, x - 12, y - 4 - flap, x - 24, y + 2 - flap * 1.6, x - 12, y - flap * 0.4, x, y + 6);
  poly(ctx, '#fffaf0', x, y, x + 10, y - 6 - flap, x + 24, y - flap * 1.6, x + 12, y - flap * 0.4, x + 4, y + 6);
  poly(ctx, '#fffaf0', x - 12, y + 2, x + 6, y - 2, x + 14, y + 2, x + 4, y + 6, x - 8, y + 6);
  slab(ctx, '#e8a03c', x + 14, y + 2, 4, 2);
}

/** Held up to the window: sky, sea and the lighthouse, and the last slice of three hundred and eleven. */
function thin(ctx: Ctx, f: Frame, t: number): void {
  outOfWindow(ctx);
  for (let i = 0; i < 9; i++) slab(ctx, '#e3f6e6', hash01(i, 3) * W, 232 + hash01(i, 5) * 70 + (f.still ? 0 : Math.round(Math.sin(t * 2 + i)) * 2), 12 + hash01(i, 7) * 22, 2);
  const fly = f.still ? 0.2 : (t * 0.05) % 1.3;
  passing(ctx, Math.round((fly * 760 - 60) / 2) * 2, 84 + Math.round(Math.sin(fly * 9) * 5) * 2, f.still || Math.sin(t * 7) > 0 ? 4 : -3);
  // Its rock, and the light, in broad daylight.
  poly(ctx, '#5a5a6e', 268, 238, 296, 214, 380, 212, 424, 240);
  poly(ctx, '#8a8894', 276, 234, 298, 215, 350, 214, 330, 236);
  poly(ctx, INK, 308, 218, 316, 106, 360, 106, 370, 218);
  poly(ctx, '#fffaf0', 311, 216, 318, 108, 357, 108, 366, 216);
  poly(ctx, '#c9c4d4', 345, 216, 342, 108, 357, 108, 366, 216);
  for (const y of [124, 158, 192]) {
    poly(ctx, '#d9443f', 316 - (y - 108) * 0.064, y, 358 + (y - 108) * 0.078, y, 360 + (y - 108) * 0.078, y + 16, 315 - (y - 108) * 0.064, y + 16);
    poly(ctx, '#a02c3a', 343, y, 358 + (y - 108) * 0.078, y, 360 + (y - 108) * 0.078, y + 16, 344, y + 16);
  }
  slab(ctx, INK, 310, 100, 56, 8);
  slab(ctx, '#ffe08a', 320, 80, 36, 20);
  slab(ctx, '#fffbe0', 324, 82, 14, 16);
  for (const x of [318, 336, 356]) slab(ctx, INK, x, 78, 3, 22);
  poly(ctx, '#a02c3a', 312, 80, 338, 60, 364, 80);
  poly(ctx, '#d9443f', 316, 78, 338, 62, 344, 78);
  // The window it is held up to.
  for (const [x, w] of [[0, 26], [206, 14], [430, 14], [614, 26]]) {
    slab(ctx, '#5a2430', x, 0, w, H);
    slab(ctx, '#a85a50', x + 2, 0, w - 6, H);
    slab(ctx, '#d08a72', x + 2, 0, 3, H);
  }
  slab(ctx, '#5a2430', 0, 314, W, 46);
  slab(ctx, '#d3cfca', 0, 320, W, 40);
  slab(ctx, '#f6f3ea', 0, 320, W, 14);
  slab(ctx, '#ffffff', 0, 320, W, 2);
  slab(ctx, '#aaa2a8', 0, 334, W, 2);
  // What three hundred and ten others have left on her sill.
  for (const [x, y, w] of [[60, 328, 8], [72, 326, 4], [168, 330, 6], [540, 328, 10], [556, 330, 4]]) slab(ctx, '#d8b48c', x, y, w, 2);
  // One side, and hardly that.
  const sway = f.still ? 0 : Math.round(Math.sin(t * 1.6) * 2) * 2;
  const at = (...p: number[]) => p.map((v, i) => (i % 2 ? v : v + (sway * (230 - p[i + 1])) / 110));
  // It goes in where the bone was and comes to a point, as no plate has ever done.
  const outside = at(238, 184, 244, 160, 262, 142, 288, 134, 310, 124, 340, 122, 366, 130, 384, 126, 408, 136, 426, 156, 434, 182, 430, 206, 414, 226, 402, 248, 382, 268, 358, 270, 340, 258, 322, 260, 296, 248, 280, 230, 256, 220, 242, 204);
  const lean = at(252, 186, 256, 166, 272, 152, 292, 146, 312, 138, 338, 136, 362, 144, 382, 142, 400, 150, 414, 166, 420, 184, 416, 202, 402, 218, 390, 238, 374, 254, 360, 256, 344, 244, 324, 246, 304, 236, 288, 218, 264, 208);
  poly(ctx, 'rgba(122,52,40,0.92)', ...at(...outside.map((v, i) => (i % 2 ? v + (v > 196 ? 3 : -3) : v + (v > 336 ? 3 : -3) - (sway * (230 - outside[i + 1])) / 110))));
  ctx.save();
  poly(ctx, 'rgba(255,226,196,0.9)', ...outside);
  ctx.restore();
  poly(ctx, 'rgba(214,66,62,0.9)', ...lean);
  // Three hundred and ten people have looked through it, and all of them have seen this.
  const seen = (color: string, ...p: number[]) => poly(ctx, color, ...p);
  seen('#f08070', 322, 140, 354, 140, 366, 216, 311, 216);
  seen('#c8443f', 345, 140, 357, 142, 366, 216, 346, 216);
  for (const y of [158, 192]) seen('#a82c38', 316 - (y - 108) * 0.064, y, 358 + (y - 108) * 0.078, y, 360 + (y - 108) * 0.078, y + 16, 315 - (y - 108) * 0.064, y + 16);
  seen('#9c3444', 300, 226, 312, 214, 372, 214, 392, 228, 384, 238, 312, 238);
  seen('#b84a50', 308, 226, 316, 216, 350, 216, 334, 228);
  poly(ctx, '#c23c44', ...at(290, 219, 398, 220, 392, 234, 376, 252, 360, 254, 344, 243, 324, 244, 304, 234));
  // Light through the near half, the fat that runs in it, and where it is wet.
  poly(ctx, 'rgba(255,176,150,0.42)', ...at(254, 184, 258, 167, 273, 154, 293, 148, 313, 140, 322, 140, 312, 164, 300, 196, 290, 214, 266, 206));
  for (const p of [[384, 142, 376, 160, 382, 176, 372, 194, 380, 210], [382, 176, 398, 182, 404, 194], [262, 178, 276, 184, 284, 198, 300, 204], [276, 184, 288, 172], [330, 228, 344, 220, 352, 232, 366, 230]]) {
    stroke(ctx, '#ffd2b8', 4, ...at(...p));
    stroke(ctx, '#fff0dc', 2, ...at(...p.slice(0, 4)));
  }
  poly(ctx, '#fff6ea', ...at(270, 158, 288, 151, 306, 145, 304, 149, 288, 156, 272, 163));
  slab(ctx, '#fff6ea', at(316, 141)[0], 141, 6, 2);
  // It drips, being fresh.
  const drop = f.still ? 0.3 : (t * 0.45) % 1;
  const [px] = at(358, 270);
  if (drop < 0.4) slab(ctx, '#c23c44', px - 2, 270, 4, 2 + Math.round(drop * 5) * 2);
  else if (drop < 0.62) slab(ctx, '#c23c44', px - 2, 272 + Math.round(((drop - 0.4) / 0.22) * 27) * 2, 4, 6);
  for (const [dx, w] of [[-10, 20], [18, 6], [-22, 4]]) slab(ctx, '#c23c44', 356 + dx, 326, w, 4);
  slab(ctx, '#f08070', 350, 326, 6, 2);
  // The finger that is round the back of it, which one can see as well as one can the lighthouse.
  poly(ctx, 'rgba(110,30,48,0.42)', ...at(318, 212, 320, 200, 330, 196, 342, 204, 372, 240, 380, 266, 358, 270, 330, 232));
  poly(ctx, 'rgba(255,206,176,0.5)', ...at(321, 211, 323, 203, 330, 200, 336, 206, 328, 216));
  // His finger and his thumb, and the rest of the hand trying not to breathe.
  inked(ctx, 'thin hand', 0, 372, 256, [30, 40, 180, 130], banded(c => {
    const [S, s, d] = ['#f4c49c', '#dca078', '#a86a58'];
    poly(c, s, 40, 20, 78, 8, 150, 46, 176, 128, 60, 128, 30, 60);
    poly(c, S, 44, 24, 76, 14, 130, 46, 120, 70, 60, 74, 34, 56);
    poly(c, d, 120, 80, 156, 66, 176, 128, 110, 128);
    // The sleeve, rolled.
    poly(c, '#bd6f2c', 92, 128, 100, 84, 176, 70, 178, 128);
    poly(c, '#f0a050', 96, 96, 100, 82, 178, 66, 178, 82);
    for (const [y, l] of [[42, 60], [58, 66], [74, 74]]) {
      poly(c, d, l - 34, y + 2, l, y - 8, l + 22, y + 2, l + 18, y + 14, l - 24, y + 14);
      poly(c, S, l - 32, y + 2, l, y - 7, l + 18, y + 2, l + 10, y + 8, l - 24, y + 9);
    }
    poly(c, d, -18, -14, 0, -20, 44, 6, 66, 34, 50, 46, 20, 28, -14, 2);
    poly(c, S, -16, -13, 0, -18, 42, 8, 60, 32, 48, 38, 18, 20, -13, -1);
    poly(c, '#ffe6d2', -14, -12, -2, -16, 6, -10, -6, -3);
    // Where that one bends, and the thumb on our side of it, with a nail in two halves: the clean one and the other.
    stroke(c, d, 2, 22, 0, 16, 10);
    stroke(c, d, 2, 42, 14, 34, 24);
    poly(c, '#6e3c40', -36, -36, -30, -46, -18, -46, -6, -30, 18, -8, 46, 4, 60, 30, 34, 34, 8, 14, -20, -10, -34, -26);
    poly(c, s, -33, -35, -29, -43, -19, -43, -8, -28, 17, -5, 44, 7, 56, 28, 35, 31, 9, 11, -18, -13, -31, -26);
    poly(c, S, -33, -35, -29, -43, -19, -43, -8, -28, 17, -5, 44, 7, 46, 14, 14, 2, -14, -20, -29, -30);
    poly(c, '#ffe6d2', -31, -36, -28, -41, -20, -41, -12, -30, -18, -25, -28, -31);
    poly(c, '#fff8f0', -31, -36, -28, -41, -23, -41, -26, -35, -28, -32);
    stroke(c, d, 2, 6, -17, -2, -8);
    stroke(c, d, 2, 9, -14, 2, -4);
  }));
}

type Look = 'offers' | 'asks' | 'answers';

const SKIN = ['#ffdcb8', '#f0ba92', '#cf9070', '#96605a'] as const;
const TAN = ['#f8c49a', '#e0a076', '#b87658', '#80504c'] as const;

/** Núria, who has never in her life given anybody a nine and a half, with her helmet on. */
function nuria(c: Ctx, how: Look, mouth: 0 | 1 | 2, shut: boolean): void {
  const [S, s, d, D] = SKIN;
  // Her plaits, tight enough to hang a ham from.
  for (const [x0, y0, x1, y1] of [[34, 26, 46, 104], [-44, 14, -64, 108]]) {
    for (let i = 0; i < 6; i++) {
      const [x, y] = [x0 + ((x1 - x0) * i) / 5.4, y0 + ((y1 - y0) * i) / 5.4];
      // One strand over the other, this side and then that, and thinner the farther down.
      const w = 11 - i * 0.8;
      const k = i % 2 ? 1 : -1;
      poly(c, '#3a2424', x - w - 2, y - 7, x - 3, y - 11, x + w, y - 8, x + w + 2, y + 5, x + 3, y + 12, x - w, y + 8);
      poly(c, '#6e4632', x - w * k, y - 6, x + 4 * k, y - 9, x + w * k, y - 3, x + (w - 1) * k, y + 4, x + 2 * k, y + 9, x - 4 * k, y + 4);
      poly(c, '#9a6844', x - w + 2, y - 5, x - 1, y - 8, x + 3, y - 3, x - 3, y + 2);
    }
    slab(c, '#d9443f', x1 - 8, y1 - 5, 15, 6);
    slab(c, '#ff8a72', x1 - 8, y1 - 5, 5, 6);
    poly(c, '#6e4632', x1 - 5, y1 + 1, x1 + 5, y1 + 1, x1 + 7, y1 + 14, x1 - 8, y1 + 14);
  }
  // A shirt that has had eight people stood on it.
  poly(c, D, -16, 34, 24, 34, 26, 66, -18, 66);
  poly(c, d, -16, 40, 10, 40, 14, 66, -18, 66);
  poly(c, '#5e1c34', -84, 192, -78, 92, -58, 68, -22, 56, 30, 56, 58, 68, 72, 94, 80, 192);
  poly(c, '#932f44', -82, 192, -76, 94, -56, 70, -22, 58, 22, 58, 40, 72, 48, 192);
  poly(c, '#c04c60', -82, 150, -76, 94, -56, 70, -36, 64, -52, 92, -62, 150);
  // It is a size too large, and has been pulled at by all eight.
  for (const [tone, ...at] of [
    ['#6c2140', -60, 104, -54, 108, -50, 160, -56, 166, -62, 150], ['#6c2140', -20, 92, 8, 116, 26, 122, 4, 126, -18, 108],
    ['#6c2140', 44, 100, 20, 132, 2, 146, 28, 140, 48, 122], ['#c04c60', -44, 124, -20, 138, -4, 158, -26, 150, -44, 136], ['#451430', 60, 104, 64, 104, 66, 166, 60, 166]
  ] as const) poly(c, tone, ...at);
  poly(c, '#fff6ea', -24, 56, 2, 76, 30, 56, 36, 64, 6, 92, -30, 66);
  poly(c, '#cfc5d0', 2, 76, 30, 56, 36, 64, 6, 92);
  slab(c, '#33283a', -70, 166, 146, 26);
  slab(c, '#574a60', -70, 166, 90, 4);
  // Her face.
  poly(c, d, -38, -16, 44, -16, 48, 4, 60, 13, 58, 20, 46, 23, 44, 40, 32, 52, -20, 52, -36, 36, -40, 10);
  poly(c, S, -20, -16, 43, -16, 46, 5, 58, 13, 55, 18, 45, 20, 42, 39, 31, 49, -10, 49, -24, 32, -26, 6);
  poly(c, s, -20, -16, 43, -16, 45, -4, -23, -4);
  poly(c, s, -2, 45, 17, 48, 36, 38, 40, 28, 16, 40, -10, 36);
  // Where an ear goes in under it.
  block(c, D, -27, 9, 8, 10);
  block(c, s, -27, 9, 6, 8);
  dot(c, D, -28, 8, 2, 2);
  for (const [x, w] of [[2, 13], [28, 12]]) {
    if (shut) {
      stroke(c, D, 3, x - 1, 8, x + w / 2, 11, x + w, 8);
      continue;
    }
    slab(c, '#ffffff', x, 1, w, 13);
    slab(c, D, x - 1, -1, w + 2, 3);
    slab(c, '#6e3e28', x + w - 9, 2, 8, 12);
    slab(c, '#2a1626', x + w - 7, 4, 5, 8);
    slab(c, '#ffffff', x + w - 8, 4, 3, 3);
    slab(c, d, x, 14, w, 2);
  }
  // Her brows, which are usually one.
  const up = how === 'answers' ? -2 : 0;
  for (const [x, y] of [[-6, 20], [0, 23], [6, 19], [10, 24], [30, 20], [35, 23], [39, 19]]) dot(c, '#d08a68', x, y);
  slab(c, '#f0a08c', -10, 26, 12, 4);
  slab(c, '#ffc8b0', 48, 11, 5, 3);
  stroke(c, d, 2, 44, 21, 54, 20);
  if (mouth) {
    poly(c, '#6a1c30', 12, 31, 36, 29, 32, 37 + mouth * 3, 18, 38 + mouth * 3);
    slab(c, '#fff6ea', 15, 31, 18, 4);
    if (mouth > 1) slab(c, '#e2706a', 18, 39, 12, 4);
  } else if (how === 'answers') {
    // There. It was there all along.
    stroke(c, '#8a3a40', 3, 9, 29, 15, 35, 25, 36, 34, 31, 37, 27);
  } else stroke(c, '#8a3a40', 3, 12, 33, 22, 35, 34, 31);
  // What hair there is in front, and the helmet over it, by the good light.
  poly(c, '#3a2424', -44, -18, -20, -18, -26, -4, -34, 16, -46, 24, -50, 6);
  poly(c, '#6e4632', -42, -18, -24, -18, -30, -4, -38, 12, -46, 18, -48, 4);
  poly(c, '#8a5a34', -54, -20, -54, -52, -38, -72, 40, -72, 56, -52, 58, -20);
  poly(c, '#d9a03c', -52, -20, -52, -51, -37, -70, 38, -70, 52, -51, 53, -20);
  poly(c, '#f6cc58', -52, -20, -52, -51, -37, -70, 22, -70, 32, -52, 33, -20);
  poly(c, '#ffeea0', -46, -28, -46, -48, -34, -64, -12, -64, -18, -52, -32, -40, -34, -28);
  for (const [x, y] of [[-6, -62], [12, -60], [28, -50]]) {
    slab(c, '#7c4c2c', x, y, 9, 18);
    slab(c, '#4e2c28', x, y, 3, 18);
  }
  poly(c, '#8a5a34', -58, -22, 60, -22, 68, -12, 58, -8, -58, -9);
  poly(c, '#f0bc48', -57, -21, 58, -21, 64, -14, -57, -15);
  slab(c, '#ffeea0', -56, -21, 50, 2);
  // Under the brim of it.
  poly(c, '#4a2c28', -2, -4 + up, 14, -8 + up, 17, -4 + up, 0, up);
  poly(c, '#4a2c28', 27, -7 + up, 41, -4 + up, 41, up, 27, -3 + up);
  stroke(c, '#6a3a3c', 3, -30, -8, -24, 22, -8, 46, 4, 52);
}

/** Paco, for once on the side of the table where it arrives. */
export function him(c: Ctx, how: Look, chew: number, shut: boolean, mouth: 0 | 1 | 2): void {
  const [S, s, d, D] = TAN;
  poly(c, D, -26, 36, 22, 36, 28, 70, -30, 70);
  poly(c, d, -10, 40, 22, 40, 28, 70, -12, 70);
  poly(c, '#8a4a28', -84, 192, -78, 98, -58, 72, -24, 62, 32, 60, 66, 74, 86, 104, 92, 192);
  poly(c, '#e08f3c', -82, 192, -76, 99, -57, 74, -24, 64, 14, 62, 40, 78, 50, 192);
  poly(c, '#ffb868', -82, 150, -76, 99, -57, 74, -38, 69, -56, 100, -66, 150);
  poly(c, '#d9ccc0', -34, 64, -4, 192, 26, 192, 24, 62);
  poly(c, '#fffaf0', -32, 66, -8, 192, 10, 192, 14, 66, -8, 74);
  poly(c, '#8a4a28', -38, 64, -26, 60, -4, 104, -12, 192, -22, 192, -18, 110);
  poly(c, '#ffb868', -42, 66, -30, 60, -14, 96, -26, 104);
  poly(c, '#bd6f2c', 14, 60, 34, 60, 42, 76, 20, 112, 12, 96);
  // His ear and the back of his hair go behind his face.
  poly(c, d, 38, -20, -42, -20, -46, 0, -64, 16, -60, 25, -46, 26, -44, 46, -32, 57, 20, 57, 40, 36, 42, 12);
  poly(c, S, 20, -20, -41, -20, -44, 1, -62, 16, -57, 22, -45, 23, -42, 44, -31, 54, 8, 54, 24, 36, 26, 8);
  poly(c, s, 24, -20, -41, -20, -43, -8, 26, -6);
  // Yesterday's chin, and some of the day before's.
  poly(c, mix(s, '#6a5a68', 0.42), -43, 28, -34, 32, -6, 31, 14, 26, 26, 6, 38, 12, 36, 38, 20, 56, -31, 56, -43, 45);
  poly(c, mix(S, '#6a5a68', 0.34), -41, 28, -34, 32, -6, 31, 10, 28, 14, 38, 6, 53, -30, 53, -41, 43);
  block(c, D, 34, 8, 9, 13);
  block(c, s, 33, 8, 7, 11);
  stroke(c, d, 3, 34, 2, 31, 8, 34, 14);
  const wide = how === 'asks';
  for (const [x, w] of [[-14, 14], [-38, 12]]) {
    if (shut) {
      stroke(c, D, 3, x, 6, x + w / 2, 9, x + w, 6);
      continue;
    }
    const tall = wide ? 14 : 10;
    slab(c, '#ffffff', x, 13 - tall, w, tall);
    slab(c, D, x - 1, 10 - tall, w + 2, 4);
    // On the bread, all of this time.
    slab(c, '#4a2c28', x + 1, wide ? 4 : 6, 7, wide ? 9 : 7);
    slab(c, '#1c1220', x + 2, wide ? 6 : 7, 5, 6);
    slab(c, '#ffffff', x + 2, wide ? 5 : 7, 2, 3);
    // And last night, under them.
    poly(c, mix(s, '#8a5c78', 0.45), x + 1, 14, x + w, 14, x + w - 3, 18, x + 3, 18);
  }
  if (wide) {
    poly(c, '#33201e', 2, -16, -14, -14, -15, -9, 3, -11);
    poly(c, '#33201e', -26, -14, -40, -10, -40, -5, -26, -9);
  } else {
    poly(c, '#33201e', 3, -5, -12, -12, -15, -8, 2, 0);
    poly(c, '#33201e', -25, -11, -38, -5, -38, -1, -25, -6);
  }
  slab(c, '#ffe0c0', -57, 14, 6, 4);
  stroke(c, d, 2, -45, 25, -57, 24);
  if (mouth && wide) {
    // Not a smile, with a mouth full of it.
    block(c, s, 0, 29, 13, 11);
    oval(c, '#4e1226', -23, 40, 6 + mouth, 4 + mouth * 2);
    slab(c, '#c4545c', -26, 42 + mouth, 7, 3);
  } else if (mouth) {
    poly(c, '#6a1c30', -34, 34, -8, 34, -12, 42 + mouth * 2, -30, 42 + mouth * 2);
    slab(c, '#fff6ea', -31, 34, 20, 4);
  } else if (how === 'offers') stroke(c, '#7a3a3c', 3, -34, 38, -24, 36, -10, 38);
  else {
    // As much of it as would go in.
    const out = chew ? 4 : 0;
    block(c, d, 2, 30, 14 + out, 13);
    block(c, S, 0, 28, 13 + out, 12);
    slab(c, '#ffdcc0', -6, 21, 8, 3);
    stroke(c, '#7a3a3c', 3, -34, 37 + chew, -24, 39 - chew, -14, 37);
    dot(c, '#e2584c', -36, 38, 2, 1);
  }
  // Hair, every which way, in handfuls: the dark of it first, then each handful with the light on its near side.
  poly(c, '#2a1a20', 27, 8, 34, 24, 44, 20, 56, 10, 57, -8, 66, -20, 58, -36, 56, -52, 38, -58, 24, -68, 6, -66, -8, -72, -22, -62, -40, -62, -46, -48, -62, -38, -50, -30, -54, -12, -38, -17, -30, -8, -18, -15, -4, -14, 12, -20, 22, -4);
  poly(c, '#46302a', 28, 4, 35, 20, 43, 17, 52, 8, 53, -9, 61, -20, 54, -35, 52, -49, 36, -54, 22, -64, 6, -62, -8, -68, -21, -58, -38, -58, -43, -46, -56, -38, -45, -29, -50, -17, -37, -22, -29, -13, -18, -20, -4, -19, 13, -25, 24, -8);
  poly(c, '#33222a', 26, -4, 34, -18, 32, -36, 42, -50, 52, -49, 54, -35, 61, -20, 53, -9, 52, 8, 43, 17, 35, 20, 28, 4);
  // Over his forehead, over the top, and down behind.
  for (const [dark, lit, ...at] of [
    ['#33222a', '#6a4636', 8, -40, -18, -44, -50, -18, -36, -22, -28, -28, 0, -32],
    ['#33222a', '#6a4636', 14, -34, -4, -36, -29, -13, -18, -20, -4, -26, 14, -28],
    ['#33222a', '#6a4636', 6, -54, -20, -56, -56, -38, -42, -40, -24, -46, 2, -46],
    ['#33222a', '#5c3e34', 20, -50, 8, -60, -20, -58, -8, -56, 6, -50, 14, -44],
    ['#251820', '#4e362e', 26, -50, 36, -52, 51, -47, 40, -46, 32, -42, 28, -38],
    ['#251820', '#4e362e', 34, -34, 46, -35, 60, -20, 48, -26, 40, -26, 34, -24],
    ['#251820', '#4e362e', 34, -14, 44, -16, 51, 8, 44, -2, 38, -4, 34, -4]
  ] as const) {
    poly(c, dark, ...at.map((v, i) => v + (i % 2 ? 3 : 1)));
    poly(c, lit, ...at);
  }
  for (const at of [[0, -36, -18, -40, -36, -28, -20, -34], [-6, -50, -22, -52, -44, -41, -26, -47], [8, -31, -4, -32, -16, -23, -4, -28]]) poly(c, '#94664a', ...at);
}

/** Where the tomato has been, and what it left: pulp worked into the crumb, thin enough for the bread to show, and its pips. */
const PULP = [[-32, -21, 9, 5], [-19, -15, 10, 6], [-6, -23, 11, 6], [6, -14, 10, 6], [18, -23, 10, 6], [28, -15, 6, 5], [-34, -11, 6, 4]] as const;
const PIPS = [[-33, -20], [-24, -15], [-17, -24], [-8, -19], [-1, -11], [6, -25], [12, -16], [22, -22], [27, -13], [-29, -9], [-11, -11]] as const;
/** Half a loaf rubbed with tomato, its face turned up to us, torn on the side that `way` points to. `bite` takes some of it off the top. */
function half(c: Ctx, x: number, y: number, way: 1 | -1, bite = false): void {
  const p = (color: string, ...pts: number[]) => poly(c, color, ...pts.map((v, i) => (i % 2 ? y + v : x + v * way)));
  const edge = [42, -29, 36, -23, 44, -16, 38, -10, 43, -3, 37, 3, 41, 9, 34, 15];
  p('#7a4628', -48, -12, -42, -28, -30, -34, 38, -35, ...edge, -34, 17, -46, 9);
  p('#c98344', -46, -8, -40, -2, 36, 0, 34, 13, -34, 15, -45, 7);
  p('#e8ac66', -45, -4, -39, 1, 32, 4, 28, 10, -33, 11, -43, 5);
  p('#fff0c8', 28, -4, 37, -4, 40, -2, 35, 3, 39, 9, 33, 13, 28, 8);
  // The crumb of it, holes and all, and tomato rubbed into that.
  p('#fff0c8', -45, -12, -40, -26, -29, -32, 37, -33, 40, -29, 33, -23, 41, -16, 35, -10, 38, -4, -38, -2);
  p('#ffb48c', -42, -12, -37, -25, -28, -30, 32, -31, 29, -23, 35, -16, 31, -9, 32, -5, -36, -4);
  for (const [dx, dy, w, h] of PULP) oval(c, '#e8483c', x + dx * way, y + dy, w, h);
  for (const [dx, dy, w, h] of PULP) oval(c, '#ff7258', x + (dx - 2) * way, y + dy - 1.5, w * 0.62, h * 0.55);
  for (const [dx, dy] of PIPS) {
    slab(c, '#ffd45c', x + dx * way, y + dy, 4, 2);
    slab(c, '#fff3b8', x + dx * way, y + dy, 2, 2);
  }
  // Twice round with the oil.
  for (const [dx, dy, w] of [[-26, -27, 9], [10, -28, 7], [-14, -7, 6], [20, -8, 5]]) slab(c, '#fffbe0', x + dx * way, y + dy, w, 2);
  if (bite) for (const [dx, dy, r] of [[2, -37, 10], [16, -34, 11], [29, -37, 10]]) {
    // By the teeth, one arch at a time.
    c.save();
    c.globalCompositeOperation = 'destination-out';
    oval(c, '#000000', x + dx * way, y + dy, r);
    c.restore();
  }
}

/**
 * A hand round half a loaf, from the front: the palm of it under the crust and four fingers up over the edge, none of them as long as
 * the next. `fast` is how somebody holds what he does not mean to give back, with his thumb in the tomato.
 */
function fingers(c: Ctx, tones: readonly string[], x: number, y: number, way: 1 | -1, fast = false): void {
  const [S, s, d, D] = tones;
  const p = (color: string, ...pts: number[]) => poly(c, color, ...pts.map((v, i) => (i % 2 ? y + v : x + v * way)));
  p(D, -24, 0, 20, -2, 24, 8, 18, 20, -6, 27, -28, 20);
  p(d, -23, 2, 19, 0, 21, 8, 16, 18, -6, 25, -26, 18);
  p(s, -23, 2, 12, 0, 8, 12, -8, 21, -26, 17);
  const all = fast ? [[-20, 12, 6, 4], [-8, 18, 0, 2], [5, 19, -2, 0], [17, 14, -5, -1]] : [[-19, 11, 3, 4], [-7, 17, 1, 2], [5, 18, 0, 1], [16, 13, -3, 3]];
  for (const [fx, long, lean, low] of all) {
    const foot = 5 + low;
    p(D, fx - 6, foot, fx - 6 + lean, -long + 3, fx - 3 + lean, -long - 1, fx + 3 + lean, -long - 1, fx + 6 + lean, -long + 3, fx + 6, foot);
    p(s, fx - 4, foot, fx - 4 + lean, -long + 4, fx - 2 + lean, -long + 1, fx + 2 + lean, -long + 1, fx + 4 + lean, -long + 4, fx + 4, foot);
    // The left of each has the light, whichever hand it is.
    const lit = way > 0 ? [-4, -1] : [4, 1];
    p(S, fx + lit[0], foot - 2, fx + lit[0] + lean, -long + 4, fx + lean + lit[1] * 2, -long + 1, fx + lean, -long + 2, fx + lit[1] * 0.4, foot - 3);
    slab(c, d, x + (fx + lean * 0.4) * way - 3, y - Math.round(long * 0.3), 6, 2);
    slab(c, '#ffeadb', x + (fx + lean) * way - 2, y - long + 2, 4, 3);
  }
  if (!fast) return;
  p(D, -32, 12, -36, -10, -30, -28, -20, -34, -12, -30, -16, -20, -20, -8, -20, 8);
  p(s, -29, 10, -33, -10, -28, -26, -20, -31, -15, -28, -19, -20, -23, -8, -23, 6);
  p(S, -29, 4, -33, -10, -28, -26, -22, -30, -22, -22, -27, -8);
  slab(c, '#ffeadb', x - 21 * way - 2, y - 31, 6, 4);
}

/** When it is that he stops, chewing. */
const STOPS = 1.3;

/** A shopful of people with their mouths full, being nowhere near it: how large, where their heads are, how far apart, and what is left of them in that light. */
const EATING = [[0.72, 134, 34, '#b7a48c', '#a39080'], [0.95, 158, 46, '#9d897e', '#877270'], [1.25, 196, 66, '#806a70', '#675264']] as const;
/** What is on their heads, so that no two who stand together are the same. */
const TOPS = ['hair', 'cap', 'bun', 'bald', 'beret', 'hood', 'child'] as const;
let shopful: HTMLCanvasElement | null = null;
/** They do not move, so they are painted once. */
function eating(ctx: Ctx): void {
  if (!shopful) {
    shopful = Object.assign(document.createElement('canvas'), { width: W / PIXEL, height: H / PIXEL });
    const c = shopful.getContext('2d')!;
    c.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
    paintEating(c);
  }
  stamp(ctx, shopful, 0, 0, 0, 0);
}
function paintEating(ctx: Ctx): void {
  EATING.forEach(([size, y, wide, lit, dark], row) => {
    for (let i = -1; i <= W / wide + 1; i++) {
      const salt = i + row * 37;
      const cx = i * wide + (row % 2) * wide * 0.5 + (hash01(salt, 5) - 0.5) * wide * 0.3;
      const cy = y + hash01(salt, 9) * 14 * size;
      const p = (color: string, ...pts: number[]) => poly(ctx, color, ...pts.map((v, j) => (j % 2 ? cy + v * size : cx + v * size)));
      const top = TOPS[(i * 3 + row * 2 + 14) % TOPS.length];
      const [coat, face] = [mix(lit, dark, 0.7), mix(lit, '#e2a886', 0.22)];
      if (top === 'child') {
        // Up where one can see, and has a slice too.
        p(coat, -13, -14, -10, -34, 10, -34, 13, -14);
        p(dark, 3, -34, 10, -34, 13, -14, 4, -14);
        p(face, -9, -54, 9, -54, 10, -40, 5, -33, -5, -33, -10, -40);
        p(dark, -11, -44, -9, -58, 4, -61, 11, -54, 11, -44, 6, -51, -6, -51);
      }
      p(coat, -11, 18, 11, 18, 25, 28, 33, 54, 35, 240, -35, 240, -33, 54, -25, 28);
      p(lit, -11, 18, -3, 18, -19, 40, -23, 240, -35, 240, -33, 54, -25, 28);
      p(dark, 9, 20, 11, 18, 25, 28, 33, 54, 35, 240, 18, 240, 18, 48);
      // Turned to whoever is next to them, and to what they have in front of them.
      const way = hash01(salt, 11) > 0.5 ? 1 : -1;
      const q = (color: string, ...pts: number[]) => p(color, ...pts.map((v, j) => (j % 2 ? v : v * way)));
      q(face, -14, -14, 13, -14, 14, -2, 20, 5, 14, 8, 12, 16, 4, 23, -8, 22, -15, 10);
      q(mix(face, dark, 0.5), -14, -14, -6, -14, -4, 6, 2, 23, -8, 22, -15, 10);
      q(mix(face, dark, 0.9), 4, -3, 11, -3, 11, -1, 4, -1);
      q(mix(face, dark, 0.7), 5, 14, 12, 13, 12, 16, 6, 17);
      if (top === 'hair' || top === 'child') q(dark, -18, 8, -19, -14, -8, -25, 8, -25, 16, -14, 14, -8, 0, -12, -8, -4, -11, 10);
      else if (top === 'cap') {
        q(dark, -18, -8, -16, -20, -4, -26, 12, -22, 24, -10, 22, -6, 0, -9);
        q(coat, -14, -14, -12, -20, -2, -24, 8, -21, -2, -16);
      } else if (top === 'bun') {
        q(dark, -18, 6, -18, -14, -6, -24, 8, -23, 15, -13, 2, -12, -8, 0, -12, 8);
        q(dark, -14, -22, -12, -31, -2, -33, 4, -27, 0, -22);
      } else if (top === 'bald') {
        q(face, -13, -13, -8, -22, 5, -23, 13, -13);
        q(dark, -18, 6, -18, -8, -12, -12, -11, 8);
      } else if (top === 'beret') {
        q(dark, -22, -12, -20, -20, -4, -26, 14, -21, 17, -13);
        q(coat, -18, -15, -15, -20, -3, -24, 4, -21, -8, -16);
      } else {
        q(dark, -20, 24, -21, -8, -10, -27, 6, -27, 16, -12, 10, -14, 0, -15, -7, -2, -7, 18, 2, 28);
        q(coat, -17, 14, -17, -8, -8, -23, 0, -24, -10, -8, -11, 16);
      }
    }
    // A step nearer, and a step more in the shade.
    if (row < 2) slab(ctx, `rgba(200,182,152,${row ? 0.1 : 0.2})`, 0, 96, W, H);
  });
}

function bread(ctx: Ctx, f: Frame, t: number, says: (who: Speaker) => boolean): void {
  const key = f.line!.key;
  const age = f.still ? 9 : f.line!.age;
  const how: Look = key === 'crumb.half' ? 'offers' : key === 'crumb.who' ? 'asks' : 'answers';
  // The shop, by its own daylight, as whoever is looking at something else sees it.
  slab(ctx, '#d8c8a8', 0, 0, W, H);
  slab(ctx, '#c4b698', 0, 0, W, 40);
  for (const [x, c] of [[40, '#c98a58'], [116, '#c08250'], [420, '#c98a58'], [506, '#b87a4c'], [588, '#c98a58']] as const) {
    hung(ctx, x, -46, c, 0.45);
  }
  slab(ctx, '#8f8478', 0, 156, W, H - 156);
  eating(ctx);
  // It comes in over her shoulder and lands on the one thing.
  poly(ctx, 'rgba(255,244,196,0.3)', 60, 0, 330, 0, 470, H, 210, H);
  poly(ctx, 'rgba(255,250,220,0.34)', 150, 0, 270, 0, 408, H, 262, H);
  if (!f.still) for (let i = 0; i < 14; i++) {
    const k = (hash01(i, 21) + t * (0.02 + hash01(i, 23) * 0.03)) % 1;
    slab(ctx, '#fffbe6', 170 + k * 150 + hash01(i, 25) * 120, 30 + ((k * 260 + hash01(i, 27) * 120) % 270), 2, 2);
  }
  const breath = f.still ? 0 : Math.round(Math.sin(t * 1.9)) * 1;
  const blink = (n: number) => !f.still && Math.sin(t * 1.7 + n) > 0.985;
  const hers = says('nuria') ? mouthAt({ clock: f.clock, talking: true }) : 0;
  const his = says('paco') && how !== 'asks' ? mouthAt({ clock: f.clock, talking: true }) : says('paco') && age > STOPS + 0.7 ? mouthAt({ clock: f.clock, talking: true }) : 0;
  // It takes him two mouthfuls to notice.
  const stops = how !== 'asks' || age > STOPS;
  const chew = f.still || his || how === 'offers' || (how === 'asks' && stops) ? 0 : Math.sin(t * 9) > 0 ? 1 : 0;
  const lean = how === 'offers' && !f.still ? Math.min(1, age / 0.5) : 1;
  inked(ctx, 'half nuria', hers * 10 + (blink(0) ? 1 : 0) + (how === 'answers' ? 2 : how === 'asks' ? 4 : 0) + 100, 176, 178 + breath, [92, 82, 92, 188], banded(c => nuria(c, how, hers, blink(0))));
  inked(ctx, 'half paco', his * 10 + (blink(2) ? 1 : 0) + chew * 2 + (how === 'answers' ? 100 : how === 'asks' ? (stops ? 200 : 400) : 300), 466, 182 - breath - (how === 'asks' && stops ? 4 : 0), [96, 72, 98, 188], c => him(c, stops ? how : 'answers', chew, blink(2) || !stops, his));

  // Hers, in her other hand, against her shirt. It is the smaller of the two.
  inked(ctx, 'half kept', 0, 142, 312, [70, 40, 70, 48], banded(c => {
    c.save();
    half(c, 10, -6, 1);
    c.restore();
    poly(c, '#5e1c34', -60, 46, -58, 10, -40, -2, -20, 6, -22, 46);
    poly(c, '#c04c60', -58, 46, -56, 12, -40, 0, -30, 6, -40, 46);
    fingers(c, SKIN, -10, 12, 1);
  }));
  if (how === 'offers') {
    const x = 316 + Math.round(lean * 10) * 2 - 20;
    inked(ctx, 'half given', 0, x, 268, [130, 44, 70, 60], banded(c => {
      poly(c, '#5e1c34', -130, 50, -120, 16, -84, 4, -62, 10, -64, 40, -96, 58);
      poly(c, '#932f44', -128, 48, -118, 18, -84, 6, -64, 12, -66, 34, -98, 54);
      poly(c, '#c04c60', -126, 40, -116, 18, -84, 6, -66, 11, -84, 16, -110, 26);
      poly(c, SKIN[3], -66, 8, -22, -2, -16, 20, -62, 36);
      poly(c, SKIN[1], -66, 10, -24, 0, -18, 16, -62, 32);
      poly(c, SKIN[0], -66, 10, -24, 0, -22, 6, -64, 18);
      half(c, 14, -6, -1);
      fingers(c, SKIN, -6, 12, 1);
    }));
    // His are on their way, and do not know how it is done.
    inked(ctx, 'half hands', 0, 420, 300, [60, 40, 120, 60], banded(c => {
      for (const [dx, dy] of [[30, -16], [0, 0]]) {
        const p = (color: string, ...pts: number[]) => poly(c, color, ...pts.map((v, i) => v + (i % 2 ? dy : dx)));
        const [S, s, d, D] = TAN;
        p('#8a4a28', 60, 70, 48, 26, 76, 4, 118, 24, 118, 70);
        p('#e08f3c', 62, 70, 51, 27, 76, 7, 100, 22, 88, 70);
        p('#ffb868', 51, 27, 76, 7, 86, 13, 58, 34);
        // Open, and under where it will be, as one does for a bird.
        p(D, -36, 2, -30, -4, 4, 8, 20, -8, 28, -6, 24, 8, 54, 12, 62, 30, 32, 36, 4, 32, -26, 14);
        p(s, -34, 2, -29, -2, 5, 10, 21, -6, 26, -4, 22, 10, 53, 14, 58, 29, 32, 33, 5, 29, -25, 12);
        p(S, -34, 2, -29, -2, 5, 10, 21, -6, 24, -5, 20, 11, 48, 15, 30, 21, 4, 18, -26, 7);
        stroke(c, d, 2, -28 + dx, 6 + dy, 4 + dx, 18 + dy, 14 + dx, 20 + dy);
        stroke(c, d, 2, -24 + dx, 12 + dy, 4 + dx, 24 + dy, 12 + dx, 25 + dy);
      }
    }));
    // What comes of tearing it, still in the air.
    for (let i = 0; i < 9; i++) {
      const k = f.still ? 0.4 : (t * 0.5 + hash01(i, 33)) % 1;
      slab(ctx, i % 3 ? '#fff0c8' : '#c98344', 262 + hash01(i, 31) * 44, 262 + k * 70, i % 2 ? 4 : 2, 2);
    }
  } else {
    const down = how === 'asks' && stops ? 10 : how === 'answers' ? 10 : 0;
    inked(ctx, 'half eaten', 0, 398, 282 + down, [66, 44, 130, 80], banded(c => {
      half(c, -2, -8, 1, true);
      poly(c, '#8a4a28', 60, 78, 36, 40, 66, 16, 128, 36, 128, 78);
      poly(c, '#e08f3c', 62, 78, 39, 40, 66, 19, 112, 36, 100, 78);
      poly(c, '#ffb868', 39, 40, 66, 19, 84, 26, 50, 48);
      poly(c, TAN[3], 0, 2, 26, 4, 56, 24, 42, 46, 8, 26);
      poly(c, TAN[1], 2, 4, 26, 6, 52, 25, 42, 42, 10, 24);
      fingers(c, TAN, -8, 12, 1, true);
    }));
  }
}

/** Whoever is in front of whom, from the back: how large, where the row stands, how far apart, and how near to him they come. */
const TURNED = [[0.62, 196, 37, 74], [0.82, 236, 47, 92], [1.12, 292, 63, 104]] as const;
/** A head and shoulders side on, looking to the right, and what is on it. */
function turned(c: Ctx, salt: number): void {
  const skin = ([['#fbd3b8', '#eab094', '#b06a5c'], ['#e8b48c', '#cc8c68', '#8c5448'], ['#c08a64', '#9c6448', '#64403c']] as const)[Math.floor(hash01(salt, 3) * 2.6)];
  const [coat, lit, dark] = ([['#4a7494', '#7aa4bc', '#2f4c6c'], ['#b8455a', '#d9706e', '#7c2a40'], ['#5c7c54', '#8ca870', '#3c5444'], ['#b98a3c', '#e0b45c', '#7c5630'], ['#6e5488', '#9478a4', '#483660']] as const)[Math.floor(hash01(salt, 5) * 5)];
  const [hair, shine, root] = ([['#5a3a30', '#84583f', '#35232a'], ['#c08c44', '#e6b864', '#7c5430'], ['#a84c2c', '#d47444', '#6c2c28'], ['#aaa4b0', '#d4ced4', '#6e6878']] as const)[Math.floor(hash01(salt, 7) * 4)];
  poly(c, coat, -46, 90, -40, 48, -20, 36, 14, 36, 34, 50, 42, 90);
  poly(c, lit, -46, 90, -40, 48, -20, 36, -10, 36, -26, 54, -32, 90);
  poly(c, dark, 18, 42, 34, 50, 42, 90, 24, 90);
  poly(c, skin[2], -14, 16, 14, 24, 14, 38, -14, 40);
  // The nose of it, and the chin, are all on the one side.
  poly(c, skin[1], -22, -22, 20, -22, 24, -4, 34, 6, 32, 11, 24, 12, 24, 24, 14, 32, -4, 30, -20, 14);
  poly(c, skin[0], -8, -22, 20, -22, 23, -4, 33, 6, 23, 8, 8, 6, -4, -4);
  poly(c, skin[2], -14, 14, 6, 24, 22, 22, 14, 32, -4, 30, -20, 14);
  poly(c, skin[2], -18, -2, -8, -2, -8, 10, -14, 12, -18, 8);
  // Nobody has blinked since she asked.
  slab(c, '#ffffff', 10, -8, 12, 11);
  slab(c, '#2a1626', 16, -6, 6, 8);
  slab(c, root, 8, -14 - Math.round(hash01(salt, 9) * 2) * 2, 14, 3);
  if (salt % 3) slab(c, '#6a1c30', 14, 17, 9, 5);
  else slab(c, skin[2], 12, 18, 12, 2);
  const top = salt % 4;
  if (top === 0) {
    // Hair, and down her back.
    poly(c, root, -34, 40, -34, -28, -22, -42, 14, -42, 24, -30, 22, -16, 0, -20, -12, 0, -14, 30);
    poly(c, hair, -30, 34, -31, -27, -21, -39, 13, -39, 22, -30, 4, -24, -14, -8, -18, 28);
    poly(c, shine, -22, -20, -12, -34, 6, -37, 0, -30, -14, -20);
  } else if (top === 1) {
    // A cap.
    poly(c, hair, -26, 8, -26, -14, -10, -18, -14, 6);
    poly(c, dark, -30, -14, -30, -34, -18, -43, 18, -43, 26, -22, 42, -16, 40, -11, -28, -10);
    poly(c, coat, -28, -16, -24, -33, -8, -42, 14, -38, 23, -22, -6, -20);
    poly(c, lit, -22, -26, -17, -34, -4, -40, 6, -38, -8, -28);
  } else if (top === 2) {
    poly(c, root, -28, 12, -30, -28, -20, -40, 14, -40, 24, -32, 24, -20, 0, -20, -10, 2, -18, 14);
    poly(c, hair, -26, 6, -27, -14, -18, -32, 4, -38, 21, -31, 4, -24, -14, -10, -17, 8);
    poly(c, shine, -16, -28, 2, -35, 14, -31, -2, -27, -14, -20);
  } else {
    // A scarf, with the knot under the chin.
    poly(c, dark, -34, 10, -30, -20, -16, -40, 8, -42, 24, -26, 14, -20, 0, -18, -4, 6, 10, 32, -4, 44, -20, 34);
    poly(c, coat, -31, 8, -28, -20, -15, -38, 8, -40, 20, -28, -2, -20, -10, 6, -2, 36, -18, 30);
    poly(c, lit, -22, -20, -13, -32, 4, -37, -4, -28, -16, -14);
  }
}

/** Quim, who has never in his life been looked at by three hundred and ten people without its costing him. */
function up(c: Ctx, mouth: 0 | 1 | 2, shut: boolean, down: number): void {
  const [S, s, d, D] = ['#fbcaa8', '#e8a180', '#a85c4c', '#74403c'];
  // The other shoulder, trying to have nothing to do with it.
  poly(c, '#2f3a34', -92, 176, -86, 92, -66, 66, -30, 54, 40, 54, 66, 60, 86, 84, 92, 176);
  poly(c, '#76875a', -88, 176, -82, 93, -64, 69, -28, 57, 24, 57, 40, 78, 44, 176);
  poly(c, '#a9b87c', -88, 150, -82, 93, -64, 69, -44, 63, -60, 98, -66, 150);
  poly(c, '#445046', 36, 58, 64, 62, 82, 86, 88, 176, 56, 176, 52, 96);
  poly(c, '#f4ead2', -26, 58, 22, 58, 26, 176, -14, 176);
  poly(c, '#d3c3b4', 4, 58, 22, 58, 26, 176, 12, 176);
  poly(c, '#445046', -34, 58, -20, 54, -8, 104, -18, 116, -34, 92);
  poly(c, '#a9b87c', -38, 60, -28, 56, -16, 100, -24, 102);
  poly(c, '#983244', -18, 54, 18, 54, 8, 74, 12, 118, 0, 130, -10, 118, -4, 74);
  poly(c, '#d9544a', -18, 54, 6, 54, 0, 74, 0, 126, -10, 118, -4, 74);
  c.save();
  c.translate(0, down);
  // His face, going pink from the collar up.
  poly(c, D, -42, -22, 42, -22, 44, 36, 26, 62, -28, 62, -44, 40);
  poly(c, s, -40, -22, 40, -22, 41, 35, 25, 59, -27, 59, -41, 39);
  poly(c, S, -40, -22, 14, -22, 18, 6, 8, 38, -22, 50, -40, 36);
  poly(c, d, 28, -20, 40, -22, 41, 35, 25, 59, 8, 59, 22, 40, 30, 10);
  for (const x of [-52, 41]) {
    poly(c, D, x, -2, x + 11, -4, x + 11, 18, x + 3, 20);
    poly(c, x < 0 ? s : d, x + 2, 0, x + 9, -2, x + 9, 15, x + 4, 17);
  }
  poly(c, '#e0705c', -36, 16, -20, 14, -16, 26, -30, 32);
  poly(c, '#cf6a58', 18, 14, 34, 14, 28, 30, 16, 26);
  for (const x of [-26, 6]) {
    if (shut) {
      stroke(c, D, 3, x, 4, x + 8, 7, x + 17, 4);
      continue;
    }
    slab(c, '#ffffff', x, -6, 17, 16);
    // On us, since there is nobody else left to look at.
    slab(c, '#3c4a5c', x + 5, 0, 8, 9);
    slab(c, '#1c1220', x + 7, 2, 5, 6);
    slab(c, '#ffffff', x + 6, 1, 3, 3);
    slab(c, D, x - 1, -9, 19, 3);
  }
  poly(c, '#8a8290', -30, -14, -10, -21, -7, -16, -28, -8);
  poly(c, '#8a8290', 6, -16, 9, -21, 28, -14, 26, -8);
  poly(c, d, -9, 10, 8, 10, 13, 22, 6, 29, -8, 29, -14, 22);
  poly(c, '#e0705c', -8, 8, 5, 8, 9, 21, 3, 26, -7, 26, -12, 21);
  poly(c, '#ff9a86', -7, 14, 0, 12, 2, 18, -6, 20);
  if (mouth) {
    poly(c, '#6a1c30', -14, 40, 14, 40, 9, 47 + mouth * 3, -9, 47 + mouth * 3);
    slab(c, '#fff6ea', -8, 40, 15, 3);
  }
  poly(c, '#6e6478', -34, 44, -28, 30, -8, 26, 0, 30, 8, 26, 28, 30, 34, 44, 20, 42, 0, 39, -20, 42);
  poly(c, '#cfc8cc', -32, 41, -27, 31, -8, 28, 0, 32, 8, 28, 20, 30, 8, 35, -20, 38);
  poly(c, '#a49ca8', 6, 34, 20, 30, 28, 32, 32, 41, 20, 39);
  // His cap, for once with nothing under the band.
  poly(c, '#4a3a3c', -50, -20, -50, -48, -36, -62, 34, -62, 46, -50, 50, -20, 34, -12, -34, -12);
  poly(c, '#786450', -47, -22, -47, -47, -35, -59, 32, -59, 43, -48, 46, -24);
  poly(c, '#a08c6c', -43, -28, -43, -46, -33, -56, 4, -56, -6, -44, -30, -36);
  poly(c, '#4a3a3c', -44, -22, 44, -22, 34, -12, -34, -12);
  poly(c, '#5e4c48', -42, -21, 30, -21, 24, -16, -34, -16);
  c.restore();
}

/** The hand. It went up by itself, for the second time in nine years, and is as surprised as anybody. */
function raised(c: Ctx): void {
  const [S, s, d, D] = ['#fbcaa8', '#e8a180', '#a85c4c', '#74403c'];
  // As much sleeve as there is, which has slid down.
  poly(c, '#2f3a34', -36, 220, -32, 92, -24, 76, 24, 74, 36, 94, 46, 220);
  poly(c, '#76875a', -33, 220, -29, 93, -22, 79, 14, 77, 20, 220);
  poly(c, '#a9b87c', -33, 200, -29, 93, -22, 79, -8, 78, -14, 120, -20, 200);
  poly(c, '#445046', 14, 78, 23, 77, 33, 95, 43, 220, 20, 220);
  poly(c, '#445046', -28, 128, 0, 138, 30, 128, 6, 146);
  poly(c, D, -22, 84, -18, 52, 20, 52, 22, 84);
  poly(c, s, -19, 82, -16, 50, 17, 50, 19, 82);
  poly(c, S, -19, 82, -16, 50, -2, 50, -6, 82);
  poly(c, d, 10, 52, 17, 50, 19, 82, 12, 82);
  // The cuff, buttoned, because one never knows.
  poly(c, '#6e6478', -26, 90, -24, 72, 26, 70, 28, 88);
  poly(c, '#fbf8ee', -24, 88, -22, 74, 10, 73, 10, 87);
  poly(c, '#aca0b4', 10, 73, 24, 72, 26, 86, 10, 87);
  // Four fingers and a thumb, spread, and a palm with a life in it that has mostly been spent sitting down.
  const finger = (x: number, y: number, tx: number, ty: number, w: number) => {
    const [dx, dy] = [tx - x, ty - y];
    const long = Math.hypot(dx, dy);
    const [nx, ny] = [(-dy / long) * w, (dx / long) * w];
    poly(c, D, x + nx * 1.25, y + ny * 1.25, tx + nx * 1.2, ty + ny * 1.2, tx + nx * 0.6 + (dx / long) * 7, ty + ny * 0.6 + (dy / long) * 7, tx - nx * 0.6 + (dx / long) * 7, ty - ny * 0.6 + (dy / long) * 7, tx - nx * 1.2, ty - ny * 1.2, x - nx * 1.25, y - ny * 1.25);
    poly(c, s, x + nx, y + ny, tx + nx * 0.9, ty + ny * 0.9, tx + nx * 0.4 + (dx / long) * 5, ty + ny * 0.4 + (dy / long) * 5, tx - nx * 0.4 + (dx / long) * 5, ty - ny * 0.4 + (dy / long) * 5, tx - nx * 0.9, ty - ny * 0.9, x - nx, y - ny);
    // The left of each is in the light.
    const lit = nx < 0 ? 1 : -1;
    poly(c, S, x + nx * lit, y + ny * lit, tx + nx * 0.9 * lit, ty + ny * 0.9 * lit, tx + (dx / long) * 4, ty + (dy / long) * 4, x + dx * 0.4, y + dy * 0.4);
    stroke(c, d, 2, x + dx * 0.5 - nx * 0.7, y + dy * 0.5 - ny * 0.7, x + dx * 0.5 + nx * 0.7, y + dy * 0.5 + ny * 0.7);
  };
  finger(-18, 34, -46, 10, 8);
  finger(-14, 8, -24, -30, 7.5);
  finger(-2, 4, -5, -42, 8);
  finger(10, 6, 15, -36, 7.5);
  finger(20, 14, 34, -18, 7);
  poly(c, D, -26, 28, -20, 2, 8, -2, 28, 6, 28, 34, 20, 56, -18, 56);
  poly(c, s, -23, 28, -17, 4, 8, 1, 25, 8, 25, 33, 17, 53, -16, 53);
  poly(c, S, -23, 28, -17, 4, 6, 2, 0, 16, -12, 30, -12, 53, -16, 53);
  poly(c, d, 25, 20, 25, 33, 17, 53, 4, 53, 16, 38);
  stroke(c, d, 2, -14, 18, -2, 14, 18, 16);
  stroke(c, d, 2, -10, 8, -4, 24, -8, 44);
}

function hand(ctx: Ctx, f: Frame, t: number, says: (who: Speaker) => boolean): void {
  slab(ctx, '#d8c8a8', 0, 0, W, H);
  // Her tiles, and nothing on them that anybody is looking at.
  for (let r = 0; r < 7; r++) {
    slab(ctx, '#c8b698', 0, 30 + r * 34, W, 2);
    for (let i = 0; i < 12; i++) slab(ctx, '#c8b698', i * 56 + (r % 2) * 28, 30 + r * 34, 2, 34);
  }
  slab(ctx, '#7c6a70', 0, 14, W, 8);
  slab(ctx, '#b8a8a4', 0, 14, W, 2);
  for (const [x, c] of [[36, '#c98a58'], [128, '#c08250'], [534, '#c98a58'], [612, '#b87a4c']] as const) hung(ctx, x, -34, c, 0.3);
  // The one ray there is has found him.
  poly(ctx, 'rgba(255,246,200,0.42)', 330, 0, 500, 0, 560, H, 170, H);
  poly(ctx, 'rgba(255,252,226,0.4)', 372, 0, 462, 0, 480, H, 250, H);
  const heads = (row: number) => {
    const [size, y, wide, gap] = TURNED[row];
    for (const way of [1, -1] as const) for (let i = Math.ceil((W / 2 - gap) / wide); i >= 0; i--) {
      const salt = row * 40 + i * 3 + (way > 0 ? 0 : 1);
      const x = (way > 0 ? 316 - gap - i * wide : 332 + gap + i * wide) + Math.round((hash01(salt, 11) - 0.5) * 12);
      const at = y + Math.round(hash01(salt, 13) * 8);
      inked(ctx, `turned ${salt}`, 0, x, at, [64, 60, 64, 110], banded(c => {
        c.scale(way * size, size);
        turned(c, salt);
      }));
    }
    // A step further back, and a step more in the shade.
    if (row < 2) slab(ctx, `rgba(216,200,168,${row ? 0.16 : 0.34})`, 0, y - 60, W, H);
  };
  heads(0);
  const key = f.line!.key;
  const age = f.still ? 9 : f.line!.age;
  const mouth = says('quim') ? mouthAt({ clock: f.clock, talking: true }) : 0;
  const shut = !f.still && Math.sin(t * 1.7) > 0.985;
  // It goes up in two goes, the second one being the brave one.
  const rises = key === 'week.hand' ? Math.round((age < 0.35 ? (1 - age / 0.35) * 60 + 70 : age < 0.9 ? 70 : age < 1.15 ? 70 * (1 - (age - 0.9) / 0.25) : 0) / 2) * 2 : 0;
  heads(1);
  inked(ctx, 'quim hand', 0, 398, 84 + rises, [60, 64, 60, 226], banded(raised));
  inked(ctx, 'quim up', mouth * 2 + (shut ? 1 : 0), 324, 190, [100, 70, 100, 180], banded(c => up(c, mouth, shut, 0)));
  heads(2);
}

/** The pocket itself, on the slant, with its flap up, and a hand in it to the wrist that is so far along, or none. */
function pocket(c: Ctx, roots: number | null): void {
  const p = (color: string, ...pts: number[]) => poly(c, color, ...pts.map((_, i) => (i % 2 ? pts[i] + pts[i - 1] * 0.24 : pts[i] - pts[i + 1] * 0.12)));
  // The flap, turned up, and what is on the inside of a flap.
  p('#2f3b30', -56, -8, -52, -34, 52, -34, 56, -8);
  p('#a8925e', -52, -10, -49, -31, 49, -31, 52, -10);
  p('#cbb47c', -52, -10, -49, -31, 10, -31, -8, -10);
  // As dark in there as it has been since they were married.
  p('#1e1a26', -52, -10, 52, -10, 54, 16, -54, 16);
  if (roots !== null) {
    const h = (color: string, ...pts: number[]) => p(color, ...pts.map((v, i) => (i % 2 ? v : v + roots)));
    const [S, s, d, D] = ['#ffd3ae', '#e6a884', '#b4705c', '#7c4648'];
    // A sleeve and a cuff from over the picture, then a wrist, and the back of a hand that is not coming out without it.
    h('#2f3b30', -8, -48, 40, -56, 78, -112, 10, -112);
    h('#53664a', -4, -51, 38, -58, 74, -112, 12, -112);
    h('#7f9868', -4, -51, 12, -54, 34, -112, 12, -112);
    h('#8c7c86', -8, -36, 36, -44, 40, -58, -10, -50);
    h('#fff6e2', -6, -39, 34, -47, 37, -56, -8, -49);
    h('#cfc3c6', 18, -43, 34, -47, 37, -56, 20, -53);
    h(D, -8, -38, 34, -46, 42, -20, 38, 22, -28, 22, -26, -14);
    h(s, -5, -36, 32, -43, 39, -20, 35, 20, -25, 20, -23, -13);
    h(S, -5, -36, 14, -40, 8, -20, -2, -6, -23, -4, -23, -13);
    h(d, 32, -43, 39, -20, 35, 20, 24, 20, 28, -16, 24, -40);
    // Three tendons, working.
    for (const x of [-12, 4, 18]) {
      h(d, x + 5, -22, x + 8, -20, x + 5, -2, x, -3);
      h(S, x + 1, -22, x + 5, -22, x + 1, -3, x - 4, -4);
    }
    // Knuckles, at the edge of the dark.
    for (const x of [-22, -6, 10, 25]) {
      h(D, x - 2, -2, x + 6, -6, x + 14, -2, x + 14, 10, x - 2, 10);
      h(s, x, 0, x + 6, -4, x + 12, 0, x + 12, 10, x, 10);
      h(S, x, 0, x + 6, -4, x + 8, 0, x + 4, 6, x, 6);
    }
  }
  // The front of it: a hem with two rows of stitches, and whatever is going on behind the cloth.
  p('#2f3b30', -58, 6, 58, 6, 54, 62, 40, 74, -42, 74, -56, 62);
  p('#5f7350', -55, 9, 55, 9, 51, 61, 38, 71, -40, 71, -53, 61);
  p('#7f9868', -55, 9, 55, 9, 54, 20, -55, 20);
  p('#46583f', 55, 20, 51, 61, 38, 71, 18, 71, 38, 52, 42, 20);
  p('#3b4a3a', -55, 20, 54, 20, 54, 23, -55, 23);
  for (const y of [12, 17]) for (let x = -50; x < 50; x += 8) p('#e4d6a0', x, y, x + 5, y, x + 5, y + 2, x, y + 2);
  for (let x = -44; x < 44; x += 8) p('#8fa678', x, 65, x + 4, 65, x + 4, 67, x, 67);
  if (roots === null) return;
  for (const [x, y] of [[-26, 40], [-9, 48], [8, 46], [23, 38]]) {
    // Where it is looking.
    const at = x + roots * 1.6;
    p('#3b4a3a', at - 1, 26, at + 14, 26, at + 15, y + 4, at + 8, y + 11, at, y + 6);
    p('#6d835a', at - 2, 26, at + 9, 26, at + 10, y + 2, at + 5, y + 7, at - 1, y + 3);
    p('#93ac7c', at, y - 8, at + 5, y - 9, at + 5, y, at + 1, y);
  }
}

/** How long his hand is on its way, and when what lived in there is let out. */
export const PAYS = { finds: 1.5, opens: 2.3 } as const;
/** Quim's pocket, in a frame of its own, for as long as he is paying: the hand goes in, it is a while, and it comes out with somebody. */
export function pays(ctx: Ctx, f: Frame, x: number, y: number): void {
  const age = f.still ? 3 : f.line!.age;
  const [w, h] = [184, 172];
  slab(ctx, 'rgba(20,8,30,0.4)', x + 6, y + 8, w, h);
  slab(ctx, '#33202c', x - 4, y - 4, w + 8, h + 8);
  slab(ctx, '#f0c86a', x - 2, y - 2, w + 4, h + 4);
  within(ctx, x, y, w, h, () => {
    ctx.save();
    ctx.translate(x, y);
    // His good jacket, which has been to every meeting there was, hung on somebody standing with one hip out, and the pocket.
    const out = age > PAYS.finds;
    const roots = out ? 0 : Math.round(Math.sin(age * 9)) * 3;
    slab(ctx, '#5f7350', 0, 0, w, h);
    for (let j = -4; j < 13; j++) for (let i = 0; i < 9; i++) slab(ctx, (i + j) % 2 ? '#6d835a' : '#53664a', i * 24 + (j % 2) * 8, j * 16 + i * 6, 8, 2);
    // Open down the front, with last night's jumper in it, and creased where he bends.
    poly(ctx, '#8d4a40', 0, 0, 34, 0, 8, 84, 16, h, 0, h);
    poly(ctx, '#3b4a3a', 34, 0, 58, 0, 28, 84, 38, h, 14, h, 8, 84);
    poly(ctx, '#7f9868', 50, 0, 62, 0, 32, 84, 42, h, 34, h, 26, 84);
    for (const y of [40, 112]) {
      slab(ctx, '#3a2424', 24 + (y > 90 ? 0 : 8), y, 12, 12, 4);
      slab(ctx, '#c08a50', 26 + (y > 90 ? 0 : 8), y, 6, 6, 2);
    }
    poly(ctx, '#46583f', w, 34, w, 60, 142, 46, 128, 52, 150, 38);
    poly(ctx, '#46583f', w, 132, w, h, 160, h, 168, 150);
    inked(ctx, 'quim pocket', (roots + 10) * (out ? 0 : 1), 112, 92, [72, 92, 72, 80], banded(c => pocket(c, out ? null : roots)));
    if (!out) {
      ctx.restore();
      return;
    }
    const [SK, sk, d, DD] = ['#ffd3ae', '#e6a884', '#b4705c', '#7c4648'];
    const open = age > PAYS.opens;
    inked(ctx, 'quim purse', open ? 1 : 0, 92, 112, [80, 60, 100, 70], banded(c => {
      // The palm of it goes behind, with a cuff and a sleeve on the end of it.
      poly(c, DD, 36, 34, 48, -16, 66, -26, 84, -14, 92, 20, 84, 46, 44, 50);
      poly(c, sk, 39, 33, 50, -14, 66, -23, 81, -12, 89, 20, 81, 43, 46, 47);
      poly(c, SK, 50, -14, 66, -23, 81, -12, 84, 2, 66, -8, 54, 6);
      poly(c, d, 89, 20, 81, 43, 46, 47, 44, 40, 70, 34, 80, 14);
      poly(c, '#8c7c86', 42, 44, 88, 36, 94, 52, 44, 62);
      poly(c, '#fff6e2', 45, 46, 87, 39, 90, 50, 47, 59);
      poly(c, '#cfc3c6', 72, 42, 87, 39, 90, 50, 75, 53);
      poly(c, '#2f3b30', 40, 60, 98, 48, 98, 70, 38, 70);
      poly(c, '#7f9868', 43, 62, 70, 56, 66, 70, 42, 70);
      poly(c, '#53664a', 70, 56, 98, 51, 98, 70, 66, 70);
      if (open) {
        poly(c, '#7c4c2c', -56, -30, 0, -20, 56, -30, 56, 28, 0, 38, -56, 28);
        poly(c, '#a8703f', -54, -28, -2, -18, -2, 36, -54, 26);
        poly(c, '#5a3024', -46, -16, -8, -9, -8, 8, -46, 2);
        poly(c, '#5a3024', 10, -9, 46, -16, 46, 2, 10, 8);
        slab(c, '#4a2820', -1, -20, 3, 57);
        // Somebody had made it nice in there.
        for (const p of [[-46, -16, -30, -13, -46, 0], [46, -16, 28, -12, 46, 0]]) poly(c, '#d8d2dc', ...p);
        stroke(c, '#ffffff', 1, -46, -4, -40, -9, -34, -14);
        stroke(c, '#ffffff', 1, 46, -4, 39, -9, 32, -14);
      } else {
        poly(c, '#7c4c2c', -30, -24, 40, -24, 42, 26, -30, 26);
        poly(c, '#a8703f', -28, -22, 34, -22, 34, 4, -28, 4);
        slab(c, '#f0c04c', 2, 0, 8, 8);
      }
      // And the thumb in front, keeping it shut for as long as it can.
      const [n, m] = open ? [6, 6] : [0, 0];
      poly(c, DD, 22 + n, 2 + m, 30 + n, -6 + m, 50 + n, -8, 72, 4, 70, 26, 48 + n, 14 + m, 30 + n, 13 + m, 22 + n, 9 + m);
      poly(c, sk, 25 + n, 3 + m, 31 + n, -3 + m, 50 + n, -5, 72, 6, 70, 22, 49 + n, 11 + m, 31 + n, 10 + m, 25 + n, 8 + m);
      poly(c, SK, 25 + n, 3 + m, 31 + n, -3 + m, 50 + n, -5, 72, 6, 66, 10, 50 + n, 2 + m, 34 + n, 3 + m);
      poly(c, d, 48 + n, -4, 51 + n, -4, 53 + n, 8 + m, 49 + n, 7 + m);
      poly(c, '#ffe9da', 26 + n, 2 + m, 31 + n, -2 + m, 38 + n, -2 + m, 36 + n, 3 + m, 28 + n, 5 + m);
    }));
    if (open) {
      // Nine years of it, and it does not even look back.
      const k = f.still ? 0.5 : age - PAYS.opens;
      const flap = f.still || Math.sin(k * 22) > 0 ? -16 : 6;
      const [mx, my] = [88 + Math.sin(k * 3.4) * 26, 92 - Math.min(150, k * 34)];
      inked(ctx, 'quim moth', flap, mx, my, [30, 26, 30, 20], c => {
        for (const s of [-1, 1]) {
          poly(c, '#d8b27c', 0, -4, s * 22, flap, s * 24, flap + 10, s * 8, 6);
          poly(c, '#f6dcae', s * 3, -2, s * 18, flap + 2, s * 16, flap + 6);
          stroke(c, '#7a5a50', 1, s * 1, -8, s * 6, -15);
        }
        slab(c, '#7a5a50', -3, -8, 6, 16, 2);
      });
    }
    ctx.restore();
  });
}

export function close(ctx: Ctx, f: Frame, near: Near, t: number, says: (who: Speaker) => boolean): void {
  ctx.save();
  ctx.translate(f.camera, 0);
  if (near === 'thin') thin(ctx, f, t);
  else if (near === 'clasp') clasp(ctx, f, t);
  else if (near === 'hand') hand(ctx, f, t, says);
  else if (near === 'huge') huge(ctx, f, t, says('hamish'));
  else bread(ctx, f, t, says);
  ctx.restore();
}
