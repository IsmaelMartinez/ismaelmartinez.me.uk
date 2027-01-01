/** The distillery: a copper still, a wall of barrels, a skylight, and two angels in the rafters. */
import { hash01 } from '../engine';
import type { Act } from './acting';
import { angelLook, aside, attitude, COMES, DRAM, DRAM_PAINT, drawBundle, drawHalo, dust, feather, SEATED } from './angels';
import { dot, glow, masonry, oval, poly, slab, stroke, tone, under, within, words, type Ctx } from './brush';
import { board, BRASS, corners, light, near, type Tint } from './inside';
import { POSTURES } from './paco';
import { drawCask, person } from './people';
import { inked, paned, paneOf, PIXEL, weave } from './pixels';
import { H, WIDTH } from './places';
import type { Frame } from './render';
import { wideOf } from './letters';
import { signed, type Sign } from './signs';
import type { Speaker, Weather } from './story';
import { fill, picture } from './tones';

const WIDE = WIDTH.still;
const GROUND = 286;
const STONE = '#a58a7c';
const OAK = '#7a4c38';
/** The beam they live on. */
const LOFT = 150;
/** The hole in the roof: its far edge and its near one, and the ring that it is over. */
const SKY = { x: 562, w: 128, top: 8, foot: 58 };
const RING = [625, 316] as const;
const WHEEL = [724, 44] as const;
/** How low the hook hangs with nothing on it, and with two hundred litres. */
const HOOK = [128, 176] as const;
const HERS = [896, LOFT] as const;
const HIS = [820, LOFT] as const;

/** Copper, from where the fire is on it to where nobody has polished since. */
const COPPER = ['#fff0c0', '#ffc286', '#f09a58', '#d2743c', '#a9512f', '#7c3830', '#54272e'];

/** Something turned on a wheel: how wide it is at each height, lit from the left, a pixel at a time. */
function turned(ctx: Ctx, cx: number, top: number, foot: number, half: (k: number) => number, shade: (u: number, k: number) => string): void {
  const [x, y, h] = [cx / PIXEL, top / PIXEL, (foot - top) / PIXEL];
  for (let j = 0; j < h; j++) {
    const k = (j + 0.5) / h;
    const w = Math.round(half(k) / PIXEL);
    fill(ctx, x - w, y + j, w * 2, 1, i => shade((i + 0.5 - x) / w, k));
  }
}
const copper = (u: number, k = 0.5): string => COPPER[u < -0.93 ? 4 : u < -0.72 ? 3 : u < -0.6 ? 1 : u < -0.46 ? 0 : u < -0.3 ? 1 : u < 0.06 ? 2 : u < 0.4 ? 3 : u < 0.68 ? 4 : u < 0.9 ? (k > 0.55 ? 5 : 5) : 6];

/** A pipe that goes where it likes, thicker in some places than in others: x, y and half its width, by turns. */
function pipe(ctx: Ctx, ...way: number[]): void {
  const at: [number, number, number, number, number][] = [];
  const n = way.length / 3;
  const get = (i: number, q: number) => way[Math.min(n - 1, Math.max(0, i)) * 3 + q];
  for (let i = 0; i < n - 1; i++) {
    for (let s = 0; s < 14; s++) {
      const k = s / 14;
      const [x, y, r] = [0, 1, 2].map(q => {
        const [a, b, c, d] = [get(i - 1, q), get(i, q), get(i + 1, q), get(i + 2, q)];
        return 0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k * k + (3 * b - a - 3 * c + d) * k ** 3);
      });
      at.push([x / PIXEL, y / PIXEL, r / PIXEL, 0, 0]);
    }
  }
  at.forEach((p, i) => {
    const [a, b] = [at[Math.max(0, i - 1)], at[Math.min(at.length - 1, i + 1)]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    [p[3], p[4]] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  });
  const [l, r] = [Math.min(...at.map(p => p[0] - p[2])) - 2, Math.max(...at.map(p => p[0] + p[2])) + 2].map(Math.round);
  const [t, b] = [Math.min(...at.map(p => p[1] - p[2])) - 2, Math.max(...at.map(p => p[1] + p[2])) + 2].map(Math.round);
  fill(ctx, l, t, r - l, b - t, (i, j) => {
    let best: (typeof at)[number] | null = null;
    let far = 1e9;
    for (const p of at) {
      const d = Math.hypot(i + 0.5 - p[0], j + 0.5 - p[1]) - p[2];
      if (d < far) [far, best] = [d, p];
    }
    if (!best || far > 1) return null;
    if (far > 0) return '#3a1a26';
    // Which side of it the light is on goes round with the bend.
    const [dx, dy] = [(i + 0.5 - best[0]) / best[2], (j + 0.5 - best[1]) / best[2]];
    return copper(dx * 0.86 + dy * 0.5);
  });
}

/** What was put by against the far wall and forgotten there: ends of casks, one row on the backs of another, two tones from the dark. */
function stacked(ctx: Ctx): void {
  const [wood, dark] = ['#5b434e', '#46323f'];
  for (const [row, from, n] of [[1, 606, 3], [0, 580, 4]] as const) {
    for (let i = 0; i < n; i++) {
      const [x, y] = [from + i * 50, GROUND - 26 - row * 44];
      const ring = (color: string, r: number) => poly(ctx, color, ...Array.from({ length: 12 }, (_, q) => [x + Math.cos((q + 0.5) * Math.PI / 6) * r, y + Math.sin((q + 0.5) * Math.PI / 6) * r]).flat());
      ring('#2f1f30', 26);
      ring(tone(wood, 0.12), 24);
      ring(dark, 21);
      for (let q = -3; q < 4; q++) slab(ctx, q % 2 ? wood : tone(wood, -0.1), x + q * 5 - 2, y - 14, 4, 28);
      for (const v of [-1, 1]) slab(ctx, tone(wood, -0.1), x - 10, y + v * 16 - 2, 20, 4);
      slab(ctx, '#2f1f30', x - 14, y - 1, 28, 2);
      // A bung, a chalk mark, and somebody's guess at the year.
      const k = hash01(i + row * 7, 51);
      if (k > 0.35) slab(ctx, '#a08c94', x - 8, y - 8, 2, 6);
      if (k > 0.35) slab(ctx, '#a08c94', x - 4, y - 8, k > 0.7 ? 8 : 2, 2);
      slab(ctx, '#2f1f30', x - 2, y + 7, 4, 4);
    }
  }
  slab(ctx, '#2f1f30', 554, GROUND - 6, 194, 6);
}

function walls(ctx: Ctx): void {
  masonry(ctx, STONE, 0, 0, WIDE, GROUND, 41, 16, 0.62);
  // Posts that hold the roof up, and the stones they stand on.
  for (const x of [196, 540, 756, 984]) {
    slab(ctx, 'rgba(46,18,50,0.34)', x + 14, 20, 6, GROUND - 20);
    slab(ctx, OAK, x, 20, 14, GROUND - 20);
    slab(ctx, tone(OAK, 0.28), x, 20, 2, GROUND - 20);
    slab(ctx, tone(OAK, -0.36), x + 12, 20, 2, GROUND - 20);
    for (let y = 40; y < GROUND - 20; y += 34) slab(ctx, tone(OAK, -0.24), x + 4 + ((y >> 1) % 3) * 2, y, 2, 20);
    slab(ctx, '#6f5f62', x - 4, GROUND - 14, 22, 14);
    slab(ctx, '#a89790', x - 4, GROUND - 14, 22, 2);
  }
  stacked(ctx);
  // Painted on the wall when there was still money for paint.
  const second = signed('hall2');
  words(ctx, signed('hall1'), 654, !second ? 124 : wideOf(second) * 2 > 100 ? 108 : 100, 14, '#f4dfb4');
  words(ctx, second, 654, 126, wideOf(second) * 2 > 100 ? 9 : 14, '#e6cda4');
  words(ctx, signed('since'), 654, 142, 9, '#d8b98e');
  words(ctx, signed('sorry'), 654, 156, 9, '#c4a07c');
}

/** Flagstones, wider the nearer they are, and worn in the middle by people looking for the way out. */
function flags(ctx: Ctx): void {
  let y = GROUND;
  [8, 10, 14, 18, 24].forEach((high, r) => {
    for (let x = -Math.floor(hash01(r, 81) * 40) * 2, i = 0; x < WIDE; i++) {
      const w = 40 + r * 10 + Math.floor(hash01(r * 23 + i, 83) * 22) * 2;
      const k = hash01(r * 23 + i, 85);
      const c = k > 0.7 ? '#8d7672' : k < 0.25 ? '#6d5a60' : '#7d6868';
      slab(ctx, c, x, y, w, high);
      slab(ctx, tone(c, 0.2), x + 2, y, w - 6, 2);
      slab(ctx, tone(c, -0.44), x + w - 2, y, 2, high);
      if (k > 0.55 && high > 12) {
        stroke(ctx, tone(c, -0.3), 1, x + w * 0.3, y + 4, x + w * 0.4, y + high * 0.5, x + w * 0.36, y + high - 4);
        slab(ctx, tone(c, 0.12), x + w * 0.5, y + high * 0.5, 14, 2);
      }
      x += w;
    }
    slab(ctx, '#4a3a48', 0, y + high - 2, WIDE, 2);
    y += high;
  });
  slab(ctx, 'rgba(46,18,50,0.4)', 0, GROUND, WIDE, 4);
  // Where one stood for years, and what got out of it on hot days.
  const [x, ry] = RING;
  oval(ctx, '#5a4048', x, ry, 34, 10);
  oval(ctx, '#24121e', x, ry, 32, 9);
  oval(ctx, '#7d6868', x, ry, 24, 5);
  oval(ctx, '#8d7672', x - 3, ry - 1, 16, 3);
  for (const [dx, dy, r] of [[42, 6, 4], [-40, 8, 3], [50, 10, 2]]) oval(ctx, '#5a4048', x + dx, ry + dy, r, 2);
}

/** Boards, and the beams that keep them from coming down. */
function roof(ctx: Ctx): void {
  slab(ctx, '#3f2830', 0, 0, WIDE, 30);
  for (let x = 6; x < WIDE; x += 26) {
    slab(ctx, '#53343a', x, 0, 22, 28);
    slab(ctx, '#6a4442', x, 0, 2, 28);
  }
  board(ctx, '#5f3c38', 0, 26, WIDE, 12, 21);
  slab(ctx, 'rgba(46,18,50,0.4)', 0, 38, WIDE, 6);
}

/** The door, and all the news there is beside it. */
function door(ctx: Ctx): void {
  const green = '#4f6a4a';
  slab(ctx, 'rgba(46,18,50,0.4)', 92, 130, 6, 156);
  slab(ctx, '#8a7468', 8, 122, 86, 164);
  for (let y = 126; y < GROUND; y += 18) for (const [x, w] of [[8, 8], [84, 10]]) {
    slab(ctx, '#a99383', x, y, w, 14);
    slab(ctx, '#c9b29c', x, y, w, 2);
  }
  slab(ctx, '#a99383', 8, 118, 86, 10);
  slab(ctx, '#d6c0a4', 8, 118, 86, 2);
  slab(ctx, '#2a1a28', 16, 128, 68, 158);
  for (let i = 0; i < 5; i++) {
    const x = 18 + i * 13;
    slab(ctx, tone(green, i % 2 ? 0.06 : -0.08), x, 130, 12, 154);
    slab(ctx, tone(green, 0.26), x, 130, 2, 154);
    for (const y of [168 + i * 6, 236 - i * 8]) slab(ctx, tone(green, -0.3), x + 6, y, 2, 18);
  }
  for (const y of [146, 252]) {
    slab(ctx, '#2f2836', 18, y, 56, 8);
    slab(ctx, '#6a6478', 18, y, 56, 2);
    for (const x of [24, 40, 56]) dot(ctx, '#a9a3b8', x, y + 3);
  }
  slab(ctx, '#2f2836', 70, 200, 8, 18, 2);
  oval(ctx, '#6a6478', 73, 214, 4);
  slab(ctx, '#5a4450', 14, 282, 72, 4);
  slab(ctx, '#8d7672', 14, 282, 72, 2);
  // One an hour. It does not say which.
  slab(ctx, 'rgba(46,18,50,0.34)', 106, 60, 84, 66);
  slab(ctx, '#5a3630', 102, 56, 84, 66);
  slab(ctx, '#2f4a40', 106, 60, 76, 58);
  slab(ctx, '#3f6052', 106, 60, 76, 2);
  words(ctx, signed('tours1'), 144, 76, 9, '#fff0c4');
  words(ctx, signed('tours2'), 144, 90, 9, '#fff0c4');
  words(ctx, signed('next'), 128, 110, 9, '#ffd35c');
  oval(ctx, '#7a4c2c', 162, 104, 11);
  oval(ctx, '#fff6dc', 162, 104, 9);
  for (const [dx, dy] of [[0, -7], [6, 0], [0, 6], [-7, 0]]) dot(ctx, '#7a5a5c', 161 + dx, 103 + dy);
  // The hands of it, on the floor of the case, where they have got to.
  slab(ctx, '#33242c', 158, 110, 8, 2);
}

const DONKEY = `
  .k.k.......
  .kgk.......
  gggg.......
  kgkgggggg..
  gggggggggk.
  .kkgggggg.k
  ...g.g.g.g.
  ...g.g.g.g.`;
/** On a stand, open at yesterday. */
function book(ctx: Ctx): void {
  under(ctx, 152, 292, 26);
  for (const s of [-1, 1]) stroke(ctx, '#4a2a2c', 6, 152, 272, 152 + s * 20, 290);
  slab(ctx, '#4a2a2c', 146, 226, 14, 58);
  slab(ctx, '#8a5a40', 147, 226, 6, 56);
  oval(ctx, '#8a5a40', 153, 254, 9, 5);
  oval(ctx, '#b57a50', 151, 252, 5, 2);
  poly(ctx, '#3a2028', 112, 196, 192, 196, 200, 232, 104, 232);
  poly(ctx, '#8a5a40', 114, 198, 190, 198, 197, 228, 107, 228);
  poly(ctx, '#a83a4c', 113, 192, 191, 192, 197, 224, 107, 224);
  poly(ctx, '#cdb796', 116, 190, 150, 194, 150, 222, 110, 220);
  poly(ctx, '#cdb796', 154, 194, 188, 190, 194, 220, 154, 222);
  poly(ctx, '#fffaf0', 117, 188, 150, 192, 150, 218, 111, 217);
  poly(ctx, '#fff3dc', 154, 192, 187, 188, 193, 217, 154, 218);
  slab(ctx, '#d6c0a4', 150, 192, 4, 28);
  // “Never again”, in several hands and one state of mind.
  for (let j = 0; j < 5; j++) slab(ctx, ['#4a5a8a', '#7a4a5c', '#4a5a8a', '#3f5a4c', '#7a4a5c'][j], 120 - j, 194 + j * 4.4, [22, 26, 20, 26, 14][j], 1);
  slab(ctx, '#4a5a8a', 160, 194, 24, 1);
  picture(ctx, DONKEY, { k: '#33283a', g: '#8a86a8' }, 162, 199);
  stroke(ctx, '#ff8a6c', 2, 152, 194, 151, 222, 148, 236);
  // A pencil on a string, chewed.
  stroke(ctx, '#cdb796', 1, 196, 226, 202, 240, 198, 250);
  slab(ctx, '#f0c04c', 196, 248, 4, 12);
  slab(ctx, '#e8756a', 196, 248, 4, 2);
}

const BODY = { x: 292, top: 126, foot: 240 };
/** As big as a bus, and shaped like a disappointed swan. */
function copperStill(ctx: Ctx): void {
  const { x, top, foot } = BODY;
  // Its shadow on the wall.
  poly(ctx, 'rgba(46,18,50,0.34)', 226, 286, 222, 190, 262, 136, 344, 132, 398, 186, 402, 286);
  // The bricks it sits on, with a door for the fire.
  masonry(ctx, '#a85a48', 214, 236, 158, 50, 7, 8, 0.9);
  slab(ctx, 'rgba(46,18,50,0.4)', 214, 236, 158, 6);
  slab(ctx, tone('#a85a48', -0.5), 368, 236, 4, 50);
  board(ctx, '#6f5f62', 208, 280, 170, 8, 3);
  // Its neck, which goes up with some hope and comes over and down with none.
  pipe(ctx, 292, 140, 42, 288, 118, 26, 280, 96, 17, 280, 72, 14, 294, 50, 13, 322, 38, 12, 356, 42, 12, 384, 62, 13, 398, 86, 15);
  turned(ctx, x, top, foot, k => 82 * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, k * 1.45)) ** 2.4)) * (k > 0.86 ? 1 - (k - 0.86) * 0.6 : 1) + 2, (u, k) => (Math.abs(u) > 0.985 ? '#3a1a26' : copper(u, k)));
  // Plates, and the rivets that hold them to one another.
  const band = (y: number, half: number, sag: number) => {
    for (let i = -half; i < half; i += 2) {
      const u = i / half;
      const dy = Math.round((sag * Math.sqrt(1 - u * u)) / 2) * 2;
      slab(ctx, u < -0.3 ? '#d2743c' : u < 0.4 ? '#8a4030' : '#4a222c', x + i, y + dy, 2, 2);
      slab(ctx, u < -0.3 ? '#fff0c0' : u < 0.4 ? '#f09a58' : '#7c3830', x + i, y + dy + 2, 2, 2);
      if (Math.round(i / 2) % 5 === 0) dot(ctx, u < 0.3 ? '#ffe2a8' : '#a9512f', x + i, y + dy - 5);
    }
  };
  band(158, 74, 8);
  band(206, 80, 10);
  // A folded wing, says whoever looks twice; a patch, says whoever put it on.
  poly(ctx, '#7c3830', 300, 172, 346, 166, 362, 182, 356, 200, 330, 204, 306, 192);
  poly(ctx, '#d2743c', 302, 173, 345, 168, 358, 182, 352, 196, 330, 200, 308, 190);
  poly(ctx, '#f09a58', 304, 174, 344, 169, 352, 177, 320, 184, 308, 186);
  for (const [a, b, c, d] of [[322, 186, 354, 184], [326, 192, 352, 191]]) stroke(ctx, '#7c3830', 1, a, b, c, d);
  for (const [dx, dy] of [[308, 178], [322, 174], [338, 172], [350, 182], [346, 194], [328, 197], [312, 189]]) dot(ctx, '#ffe2a8', dx, dy);
  // A door in its front, to climb in by and be sorry.
  oval(ctx, '#3a1a26', 262, 190, 21);
  oval(ctx, BRASS.G, 262, 190, 19);
  oval(ctx, BRASS.g, 260, 188, 17);
  oval(ctx, '#7c3830', 262, 190, 13);
  oval(ctx, '#d2743c', 261, 189, 12);
  oval(ctx, '#f09a58', 258, 186, 7);
  for (let i = 0; i < 8; i++) dot(ctx, BRASS.h, 261 + Math.cos(i * 0.785 + 0.4) * 16, 189 + Math.sin(i * 0.785 + 0.4) * 16);
  slab(ctx, BRASS.d, 259, 184, 6, 12);
  slab(ctx, BRASS.h, 259, 184, 2, 10);
  // Its name, on a plate.
  slab(ctx, '#3a1a26', 246, 216, 92, 14, 2);
  slab(ctx, BRASS.G, 248, 216, 88, 12, 2);
  slab(ctx, BRASS.g, 248, 216, 88, 10, 2);
  words(ctx, signed('first'), 292, 226, 9, '#5a2c28');
  // The collar, and the head, with a glass to look in by, and a lid over it that nobody has been able to lift.
  for (const [cx, cy, w] of [[280, 86, 40]]) {
    slab(ctx, '#3a1a26', cx - w / 2, cy - 2, w, 12);
    slab(ctx, BRASS.G, cx - w / 2 + 2, cy, w - 4, 8);
    slab(ctx, BRASS.g, cx - w / 2 + 2, cy, w * 0.6, 6);
    slab(ctx, BRASS.h, cx - w / 2 + 2, cy, w * 0.5, 2);
  }
  // Its head is what the neck comes to, hammered flat: a crown, a cheek with a corner to it, and the dark under both.
  poly(ctx, '#3a1a26', 384, 74, 400, 63, 416, 70, 426, 84, 424, 100, 412, 110, 390, 110, 376, 100, 374, 86, 380, 78);
  poly(ctx, '#d2743c', 377, 73, 398, 64, 414, 72, 424, 85, 422, 98, 410, 108, 391, 108, 378, 99, 376, 86);
  poly(ctx, '#a9512f', 414, 72, 424, 85, 422, 98, 410, 108, 391, 108, 384, 103, 402, 98, 414, 86);
  poly(ctx, '#7c3830', 422, 92, 422, 98, 410, 108, 391, 108, 387, 105, 406, 103);
  poly(ctx, '#f09a58', 377, 73, 392, 66, 390, 80, 386, 94, 378, 97, 376, 86);
  poly(ctx, '#ffc286', 380, 80, 385, 76, 382, 90, 378, 92, 377, 86);
  // Its beak.
  poly(ctx, '#3a1a26', 402, 96, 422, 90, 434, 116, 432, 138, 416, 138, 412, 118);
  poly(ctx, BRASS.G, 406, 98, 420, 93, 431, 117, 430, 136, 418, 136, 414, 116);
  poly(ctx, BRASS.g, 406, 98, 414, 95, 423, 117, 423, 136, 418, 136, 414, 116);
  poly(ctx, BRASS.d, 426, 106, 431, 117, 430, 136, 426, 136, 427, 118);
  poly(ctx, BRASS.h, 407, 98, 412, 97, 418, 116, 416, 116);
  slab(ctx, '#3a1a26', 412, 132, 22, 6);
  slab(ctx, BRASS.g, 414, 132, 18, 2);
  // An eye with eight sides to it, and a lid nobody has been able to lift.
  poly(ctx, '#3a1a26', 392, 80, 398, 74, 406, 74, 413, 80, 413, 89, 406, 96, 398, 96, 392, 90);
  poly(ctx, BRASS.g, 394, 81, 399, 76, 405, 76, 411, 81, 411, 88, 405, 94, 399, 94, 394, 89);
  poly(ctx, BRASS.d, 411, 82, 411, 88, 405, 94, 399, 94, 398, 91, 404, 91, 408, 87, 408, 82);
  poly(ctx, '#f6ecd6', 396, 82, 408, 82, 408, 88, 404, 92, 400, 92, 396, 88);
  slab(ctx, '#2a1c30', 402, 86, 6, 5);
  poly(ctx, '#7c3830', 389, 72, 415, 78, 415, 87, 390, 84);
  poly(ctx, '#d2743c', 390, 72, 414, 78, 414, 83, 391, 80);
  poly(ctx, '#f09a58', 390, 72, 406, 76, 406, 78, 390, 75);
}

/** What it cries into: a tub with a pipe going round and round in it, and a safe with a lock, because of the staff. */
function tub(ctx: Ctx): void {
  under(ctx, 426, 290, 30);
  slab(ctx, '#33202c', 398, 158, 56, 130, 3);
  for (let i = 0; i < 7; i++) {
    const c = [0.24, 0.12, 0, -0.06, -0.16, -0.3, -0.42][i];
    slab(ctx, tone('#9a6040', c), 400 + i * 7.4, 164, 7, 122);
    slab(ctx, tone('#9a6040', c - 0.2), 400 + i * 7.4 + 6, 164, 2, 122);
  }
  for (const y of [178, 222, 268]) {
    slab(ctx, '#33293c', 398, y, 56, 8);
    slab(ctx, '#7d8494', 398, y, 40, 4);
    slab(ctx, '#c3ccd3', 402, y, 14, 2);
  }
  oval(ctx, '#33202c', 426, 160, 29, 9);
  oval(ctx, '#c4845a', 426, 159, 27, 7);
  oval(ctx, '#2a3a50', 426, 160, 23, 5);
  oval(ctx, '#5f86a0', 424, 160, 16, 3);
  // The tap at the bottom, with a sign on it for whoever is thinking about it.
  slab(ctx, BRASS.G, 448, 242, 12, 6);
  slab(ctx, BRASS.g, 448, 242, 12, 2);
  slab(ctx, BRASS.g, 456, 238, 4, 14);
}

const SMALL = `
  g.....g
  gwwwwwg
  gaaaaag
  .aAAAa.
  .bbbbb.`;
const EMPTY = `
  g.....g
  gwaaaag
  gwaaaag
  .waaaa.
  .bbbbb.`;
/** Forty glasses, all of them full. */
function samples(ctx: Ctx): void {
  const [x, y, w] = [468, 232, 66];
  under(ctx, x + w / 2, 292, 34);
  for (const q of [x + 2, x + w - 8]) {
    slab(ctx, '#4a2a2c', q, y + 6, 6, 56);
    slab(ctx, '#9a6040', q, y + 6, 2, 56);
  }
  slab(ctx, '#4a2a2c', x + 2, 270, w - 4, 4);
  // A cloth that has been changed every week for nobody.
  slab(ctx, '#33202c', x - 6, y, w + 12, 28);
  slab(ctx, '#e6dcd0', x - 4, y, w + 8, 26);
  slab(ctx, '#fffaf0', x - 4, y, w + 8, 4);
  for (let q = 0; q < w + 8; q += 8) {
    slab(ctx, q % 16 ? '#d9695c' : '#e6dcd0', x - 4 + q, y + 6, 8, 6);
    slab(ctx, q % 16 ? '#e6dcd0' : '#d9695c', x - 4 + q, y + 12, 8, 6);
    poly(ctx, '#33202c', x - 4 + q, y + 26, x + q, y + 20, x + 4 + q, y + 26);
  }
  for (const [dx, dy] of [[4, -16], [18, -16], [32, -16], [46, -16], [-2, -10], [12, -10], [26, -10], [40, -10], [54, -10]]) picture(ctx, SMALL, { g: '#cfe2e8', w: '#f0f8f8', a: '#ffd47a', A: '#e89a34', b: '#a8c0cc' }, x + dx, y + dy);
  slab(ctx, '#4a2a2c', x + 30, y - 32, 4, 18);
  slab(ctx, '#5a3630', x - 6, y - 62, w + 12, 34);
  slab(ctx, '#fff3dc', x - 4, y - 60, w + 8, 30);
  slab(ctx, '#ffffff', x - 4, y - 60, w + 8, 2);
  words(ctx, signed('free1'), x + w / 2, y - 48, 9, '#c9453d');
  words(ctx, signed('free2'), x + w / 2, y - 33, 9, '#c9453d');
  // It was going to be the first, and thought better of it.
  picture(ctx, `
    .k......k...
    kpk....kpk..
    .gggggggg...
    gkkggkkggg.t
    ngggggggggtt
    .ggwwwwgg...
    ..kk..kk....`, { k: '#5a4a5c', p: '#e89a9a', g: '#a99aa8', w: '#e0d6dc', n: '#ff9a90', t: '#c98a8a' }, x + 18, 274);
}

/** The barrels: who is in them, and since when. The two that are missing are missing side by side. */
const NAMES: readonly (readonly [Sign | '', Sign | '1974' | 'MOIRA' | '', string])[] = [
  // The row they sit over has their feet in front of it, so it begins with the two that nobody has to read.
  ['', '', ''], ['', '', ''], ['my', 'ex', '#b57a4a'], ['moira', 'MOIRA', '#b06e46'],
  ['again', '1974', '#c98a52'], ['never1', 'never2', '#c08050'], ['ask1', 'ask2', '#c08050'], ['last1', 'last2', '#b57a4a']
];
function barrel(ctx: Ctx, x: number, y: number, r: number, color: string, a: string, b: string): void {
  oval(ctx, '#2a1822', x + 2, y + 2, r + 2);
  oval(ctx, '#55607a', x, y, r);
  oval(ctx, '#a9b3c0', x - 1, y - 1, r - 1);
  oval(ctx, '#4a2a2c', x, y, r - 4);
  oval(ctx, tone(color, -0.28), x, y, r - 5);
  within(ctx, x - r, y - r, r * 2, r * 2, () => {
    for (let i = -3; i < 4; i++) {
      const [left, right] = [i * 8, i * 8 + 6];
      const h = Math.sqrt(Math.max(0, (r - 6) ** 2 - Math.max(Math.abs(left), Math.abs(right)) ** 2));
      if (h) slab(ctx, tone(color, i < -1 ? 0.24 : i < 1 ? 0.08 : -0.12), x + left, y - h, 6, h * 2);
    }
  });
  if (!a) return;
  // On the large one it goes lower down, clear of the lamp.
  const low = r > 26 ? 2 : 0;
  words(ctx, a, x + low, y - 1 + low, 9, '#33161e');
  words(ctx, b, x + low, y + 13 + low, 9, '#33161e');
}
function rack(ctx: Ctx): void {
  const from = 778;
  slab(ctx, '#33202c', from - 6, LOFT + 10, WIDE - from + 6, GROUND - LOFT - 10);
  NAMES.forEach(([a, b, color], i) => {
    const [x, y] = [from + 24 + (i % 4) * 54, i < 4 ? 190 : 250];
    if (!a) {
      // Cleaner than the rest of the wall, and just the size.
      oval(ctx, '#5a4048', x, y, 25);
      oval(ctx, '#7d6260', x, y, 22);
      stroke(ctx, '#5a4048', 1, x - 12, y - 6, x + 4, y - 8, x + 12, y + 2);
      return;
    }
    // The largest one is the apology.
    const r = a === 'moira' ? 30 : 26;
    barrel(ctx, x, y - r + 26, r, color, signed(a), b === '1974' || b === 'MOIRA' || !b ? b : signed(b));
  });
  // A web in the one, with nobody in: even they went to the party.
  for (const [x, y] of [[from + 8, 172]]) for (const [dx, dy] of [[24, 0], [18, 14], [2, 22]]) stroke(ctx, '#a99aa8', 1, x, y, x + dx, y + dy);
  for (const y of [216, 276]) {
    slab(ctx, '#33161e', from - 6, y + 8, WIDE - from + 6, 2);
    board(ctx, OAK, from - 6, y, WIDE - from + 6, 10, y);
    for (let i = 0; i < 5; i++) poly(ctx, tone(OAK, 0.16), from - 6 + i * 54, y, from + 6 + i * 54, y, from + i * 54, y - 14);
  }
  // A card on a nail where the two of them were, in as many lines as it has words.
  const lines = signed('toLet').split(' ');
  const [x, wide] = [from + 51, Math.max(...lines.map(wideOf)) + 6];
  const [left, high] = [x - wide, 8 + lines.length * 12];
  slab(ctx, '#2a1822', left - 2, 196, wide * 2 + 4, high + 2);
  slab(ctx, '#f6ead0', left, 196, wide * 2, high);
  slab(ctx, '#fffaf0', left, 196, wide * 2, 2);
  slab(ctx, '#cdb897', left, 194 + high, wide * 2, 2);
  slab(ctx, '#2a1822', x - 1, 194, 4, 4);
  lines.forEach((line, i) => words(ctx, line, x, 211 + i * 12, 9, '#a8433c'));
}

/** Up there: more of them, in the dark, and the floor that is a ceiling to everybody else. */
function loft(ctx: Ctx): void {
  slab(ctx, '#33202c', 770, 44, WIDE - 770, LOFT - 44);
  for (let i = 0; i < 5; i++) {
    const [x, y] = [796 + i * 50, 122 - (i % 2) * 2];
    oval(ctx, '#241420', x, y, 26);
    oval(ctx, '#53383e', x - 1, y - 1, 24);
    oval(ctx, '#3f2830', x, y, 20);
    for (const dx of [-10, 0, 10]) slab(ctx, '#53383e', x + dx, y - 15, 6, 30);
  }
  for (let i = 0; i < 4; i++) {
    const [x, y] = [822 + i * 50, 76];
    oval(ctx, '#241420', x, y, 24);
    oval(ctx, '#4a3038', x - 1, y - 1, 22);
    oval(ctx, '#3a2430', x, y, 18);
  }
  // Two braces.
  for (const [a, b, c, d] of [[770, 78, 800, 44], [1000, 90, 960, 44]]) {
    stroke(ctx, '#2a1822', 16, a, b, c, d);
    stroke(ctx, OAK, 12, a, b, c, d);
    stroke(ctx, tone(OAK, 0.24), 2, a - 4, b - 3, c - 4, d - 3);
  }
  // Straw, for whoever is not coming down.
  for (let i = 0; i < 44; i++) {
    const x = 776 + hash01(i, 91) * 190;
    const h = 4 + hash01(i, 93) * 8;
    stroke(ctx, ['#e6bc62', '#b98a40', '#f6dc94'][i % 3], 1, x, LOFT, x + (hash01(i, 95) - 0.5) * 22, LOFT - h);
  }
  slab(ctx, 'rgba(46,18,50,0.4)', 764, LOFT + 14, WIDE - 764, 6);
  board(ctx, tone(OAK, 0.08), 760, LOFT, WIDE - 760, 14, 31);
  slab(ctx, '#d99a68', 760, LOFT, WIDE - 760, 2);
  for (let x = 772; x < WIDE; x += 44) dot(ctx, '#33161e', x, LOFT + 6, 2);
  // Empties, in the order they were emptied.
  for (const [x, c] of [[952, '#5f9a5c'], [962, '#a8703c'], [974, '#5f86a0']] as const) {
    slab(ctx, tone(c, -0.4), x, LOFT - 20, 8, 20, 2);
    slab(ctx, c, x, LOFT - 20, 5, 20, 2);
    slab(ctx, tone(c, 0.4), x, LOFT - 18, 2, 12);
    slab(ctx, c, x + 2, LOFT - 28, 4, 9);
  }
  // And how one gets up, when one has wings and is in no state to use them.
  for (const x of [740, 762]) {
    slab(ctx, '#33161e', x, LOFT - 14, 6, GROUND - LOFT + 16);
    slab(ctx, '#b57a50', x, LOFT - 14, 4, GROUND - LOFT + 16);
    slab(ctx, '#e6b07c', x, LOFT - 14, 2, GROUND - LOFT + 16);
  }
  for (let y = LOFT + 6; y < GROUND; y += 18) {
    if (y > 220 && y < 238) continue;
    slab(ctx, '#33161e', 744, y + 4, 20, 2);
    slab(ctx, '#d99a68', 744, y, 20, 4);
    slab(ctx, '#ffd0a0', 744, y, 20, 2);
  }
}

/** Barley, which goes in happy at this end. */
function sacks(ctx: Ctx): void {
  for (const [x, y, w] of [[196, 288, 30], [206, 262, 24]]) {
    poly(ctx, '#33202c', x - w / 2 - 2, y + 2, x - w / 2 - 2, y - 20, x - 8, y - 30, x + 8, y - 30, x + w / 2 + 2, y - 20, x + w / 2 + 2, y + 2);
    poly(ctx, '#c9a878', x - w / 2, y, x - w / 2, y - 18, x - 8, y - 28, x + 8, y - 28, x + w / 2, y - 18, x + w / 2, y);
    poly(ctx, '#ecd2a0', x - w / 2, y, x - w / 2, y - 18, x - 8, y - 28, x - 2, y - 28, x - 4, y);
    poly(ctx, '#8d6c54', x + w / 2 - 6, y, x + 4, y - 26, x + 8, y - 28, x + w / 2, y - 18, x + w / 2, y);
    slab(ctx, '#7a4a38', x - 8, y - 28, 16, 2);
  }
  // Happy.
  for (const dx of [-6, 2]) dot(ctx, '#5a3630', 194 + dx, 272, 1, 2);
  for (const [dx, dy] of [[-8, 278], [-6, 280], [-4, 280], [-2, 280], [0, 280], [2, 280], [4, 278]]) dot(ctx, '#5a3630', 194 + dx, dy);
}

function lantern(ctx: Ctx, x: number, top: number, y: number): void {
  slab(ctx, '#241420', x - 1, top, 2, y - top);
  picture(ctx, `
    ...kk...
    ..kddk..
    .kddddk.
    .kyWWyk.
    kyWWWWyk
    kyWWWWyk
    kyyWWyok
    .kyyook.
    .kddddk.
    ..kkkk..`, { k: '#33293c', d: '#6a6478', y: '#ffd98a', W: '#fffbe0', o: '#f0a850' }, x - 8, y);
}

const LANTERNS = [[144, 34], [500, 128], [937, 160]] as const;
const DARK: readonly Tint[] = [[0.3, 0.27, 0.46], [0.42, 0.36, 0.54], [0.57, 0.48, 0.62], [0.74, 0.65, 0.7], [0.94, 0.86, 0.8], [1.12, 1.02, 0.86], [1.26, 1.14, 0.9]];
/** The same room with the roof open, by what comes in. */
const DAY: Record<Weather, readonly Tint[]> = {
  sun: [[0.34, 0.3, 0.46], [0.48, 0.41, 0.52], [0.66, 0.56, 0.58], [0.9, 0.78, 0.68], [1.14, 1.02, 0.78], [1.36, 1.24, 0.9], [1.52, 1.42, 1.04]],
  wind: [[0.33, 0.31, 0.46], [0.46, 0.43, 0.56], [0.62, 0.58, 0.66], [0.82, 0.78, 0.8], [1.02, 1, 0.98], [1.2, 1.2, 1.16], [1.34, 1.36, 1.32]],
  fog: [[0.33, 0.31, 0.44], [0.46, 0.44, 0.54], [0.62, 0.6, 0.66], [0.8, 0.8, 0.82], [0.98, 1, 1], [1.14, 1.18, 1.18], [1.26, 1.32, 1.32]],
  rain: [[0.29, 0.28, 0.46], [0.38, 0.39, 0.56], [0.5, 0.53, 0.7], [0.64, 0.7, 0.86], [0.8, 0.9, 1.04], [0.96, 1.08, 1.2], [1.08, 1.22, 1.32]]
};

/** How much of the light of its own the place has at a point, in pixels of the whole of it. */
function own(x: number, y: number): number {
  let k = y > 143 ? 1.9 : 1.5;
  for (const [lx, ly] of LANTERNS) k = Math.max(k, 1.4 + 4 * near(1.25 - Math.hypot(x - lx / 2, (y - ly / 2 - 8) * 0.9) / (ly > 150 ? 46 : 62)));
  // The fire, on the bricks, up the copper and over the floor.
  k = Math.max(k, 1.4 + 4.9 * near(1.25 - Math.hypot((x - 146) * 0.92, (y - 124) * (y > 143 ? 2.2 : 0.8)) / 78));
  k = Math.max(k, 1.4 + 3.2 * near(1.2 - Math.hypot(x - 196, y - 42) / 40));
  if (y > 143) k = Math.max(k, 1.4 + 2.4 * near(1.2 - Math.hypot(x - 250, (y - 154) * 2.6) / 60));
  return k;
}
/** And of the light that is not. */
function sky(x: number, y: number): number {
  const [cx, foot] = [RING[0] / 2, RING[1] / 2];
  if (y > 143) return 2 + 5.2 * near(1.3 - Math.hypot(x - cx, (y - foot) * 2.6) / 66);
  return 2 + 3.8 * near(1.2 - Math.max(0, Math.abs(x - cx) - 24) / 110 - Math.max(0, 60 - y) / 200);
}

function fittings(c: Ctx): void {
  walls(c);
  flags(c);
  roof(c);
  door(c);
  sacks(c);
  copperStill(c);
  tub(c);
  samples(c);
  rack(c);
  loft(c);
  book(c);
}
/** The light there is laid over it, and what hangs there to give it. */
function lamplit(c: Ctx, by: Weather | 'shut'): void {
  light(c, by === 'shut' ? DARK : DAY[by], (x, y) => (by === 'shut' ? own(x, y) : Math.max(own(x, y) * (by === 'sun' ? 0.92 : 1), sky(x, y))) - corners(x, y, WIDE / PIXEL) * 0.7);
  for (const [x, y] of LANTERNS) lantern(c, x, y > 150 ? LOFT + 14 : 36, y);
}
/** The room with the roof open, for each weather that has been out there. */
const lit = new Map<Weather, { picture: HTMLCanvasElement; done: number }>();
/** That, as far as one column of it: with the room itself a strip at a time, or all of what is missing when it is wanted now. */
function opened(by: Weather, to = WIDE / PIXEL): HTMLCanvasElement {
  let made = lit.get(by);
  if (!made) lit.set(by, (made = { picture: Object.assign(document.createElement('canvas'), { width: WIDE / PIXEL, height: H / PIXEL }), done: 0 }));
  if (made.done < to) {
    const c = made.picture.getContext('2d', { willReadFrequently: true })!;
    c.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
    paned(c, made.done, to, () => {
      fittings(c);
      lamplit(c, by);
    });
    made.done = to;
  }
  return made.picture;
}
function lay(ctx: Ctx, picture: HTMLCanvasElement): void {
  ctx.drawImage(picture, 0, 0, WIDE, H);
}

/** The place itself, and the same with a hole in the roof behind it, or the first clank would have all of that to paint. */
export function still(ctx: Ctx, by: Weather): void {
  ctx.imageSmoothingEnabled = false;
  // Straight on to the paper, so that it can be had a strip at a time.
  fittings(ctx);
  lamplit(ctx, 'shut');
  opened(by, paneOf(ctx)[1]);
}

/** What is nearer than he is. */
export function stillNear(ctx: Ctx, wide: number): void {
  // Casks that were in the way of the photograph.
  for (const [x, r, name] of [[70, 40, 'empty'], [wide - 210, 46, 'also'], [wide - 110, 40, 'empty']] as const) {
    oval(ctx, '#170d16', x, H + 12, r + 3, r + 3);
    oval(ctx, '#3a3444', x, H + 12, r);
    oval(ctx, '#170d16', x, H + 12, r - 4);
    oval(ctx, '#3f2630', x, H + 13, r - 6);
    for (const dx of [-16, 0, 16]) slab(ctx, '#2a1822', x + dx, H - r + 20, 2, r);
    words(ctx, signed(name), x, H - 4, 9, '#7a4c4a');
  }
}

/** A leg folded under, seen from under it: the shin, and the hoof flat on the glass with its two toes. */
const TUCKED = `
  .kkkkk......
  kLLLLLkkk...
  kLllLLLHHHk.
  .kkklLLHHhhk
  ....kkkHHkkk
  ......khhhhk
  .......kkkk.`;
/** What of its face the window has flattened: a cheek, a nose, and the wet mark of breathing. */
const SQUASHED = `
  ......kkkkkk.....
  ..kkkkFFFFFFkk...
  .kEEFFFFfffFFFk..
  kEekFFFffffffFFk.
  kkkFFFFffffffFFMk
  ..kFFkkkFfffFMMMk
  ..kFFFFFkFFFMmMmk
  ..kFFFFFFFFFMMMMk
  ...kfffFFFFkmmMk.
  ....kkfffFFFkkk..
  ......kkkkkk.....`;
const UNDER = { k: '#3a3046', L: '#7d7288', l: '#5d5268', H: '#4c4258', h: '#2f2638', F: '#6f6480', f: '#9a8ea6', E: '#8a7e96', e: '#2f2638', M: '#f0a6a2', m: '#b8606c' };
/** Its wool, a clump at a time, in pixels from its middle: how far across each of them is, and which are pressed flat. */
const CLUMPS = [
  [-17, -6, 6], [-11, -9, 6], [-4, -10, 7], [4, -10, 7], [11, -8, 6], [16, -3, 6], [-20, 1, 6], [-17, 7, 6], [-10, 10, 6], [-2, 10, 7], [6, 10, 6], [13, 6, 6],
  [-12, -1, 7], [-5, -3, 7], [3, -3, 7], [9, 0, 7], [-7, 4, 7], [1, 4, 7]
] as const;
/** A sheep from the one side nobody ever sees: it is asleep on a warm window, and spread out over it. */
function below(ctx: Ctx, x: number, y: number, breath: number): void {
  inked(ctx, 'still.sheep', breath, x, y, [52, 34, 62, 34], c => {
    CLUMPS.forEach(([dx, dy, r], i) => {
      const [cx, cy] = [dx * 2, dy * 2 + (i < 12 ? Math.sign(dy) * breath * 2 : 0)];
      const q = r * 2;
      const tuft = (color: string, k: number, up: number) => poly(c, color, cx - q * k, cy - 2 + up, cx - q * 0.7 * k, cy - q * 0.7 * k + up, cx + 2, cy - q * k + up, cx + q * 0.8 * k, cy - q * 0.6 * k + up, cx + q * k, cy + 3 + up, cx + q * 0.5 * k, cy + q * 0.8 * k + up, cx - q * 0.5 * k, cy + q * 0.75 * k + up);
      // The day is behind it: the edge is light, and what is on the glass is not.
      tuft(i < 12 ? '#a898b2' : '#8f7f9c', 1, 0);
      tuft(i < 12 ? '#f6ece2' : '#cdbfcb', 0.86, -2);
      tuft(i < 12 ? '#e0d2d8' : '#b9aabb', 0.5, 0);
      if (i >= 12) for (const [u, v] of [[-4, -2], [2, 2], [4, -4]]) slab(c, '#94849f', cx + u, cy + v, 4, 2);
    });
    picture(c, TUCKED, UNDER, -34, -16);
    picture(c, TUCKED, UNDER, 6, -18);
    picture(c, TUCKED, UNDER, -32, 6);
    picture(c, TUCKED, UNDER, 4, 8);
    // An ear that had nowhere else to go.
    poly(c, UNDER.F, 26, -14, 40, -20, 46, -14, 38, -8, 28, -8);
    poly(c, UNDER.M, 31, -12, 39, -16, 42, -13, 37, -10);
    picture(c, SQUASHED, UNDER, 24, -10 + breath * 2);
  });
}
/** The same one, wide awake, over the edge, with a question. */
const LOOKS = `
  ....WWWWWW.....
  ..WWWWwWWWWW...
  .WWWWWWWWwWWW..
  kkWkkkkkkkWkkk.
  .kkkEEkkEEkkk..
  ..kkEKkkKEkk...
  ..kkkkkkkkkk...
  ...kkkkkkkk....
  ...kKkkkkKk....
  ....kMMMMk.....
  .....kkkk......`;
const PEERS = { M: '#e89a9a', W: '#fdf8ea', w: '#d9cfd4', k: '#5b5468', K: '#2a2238', E: '#fffdf6' };
const STRAW = ['#f6dc94', '#d9a84c', '#fff0b8'];

/** What is over the roof, and the window that is or is not in the way: `open` goes from 0 to 1 in clanks. */
function skylight(ctx: Ctx, open: number, weather: Weather, skies: readonly string[], t: number, slid: number): void {
  const { x, w, top, foot } = SKY;
  const deep = foot - top;
  slab(ctx, '#241420', x - 10, 0, w + 20, foot + 8);
  slab(ctx, '#8a5a40', x - 8, 0, w + 16, foot + 6);
  slab(ctx, '#d99a68', x - 8, foot + 2, w + 16, 2);
  slab(ctx, '#c4845a', x - 8, 0, 2, foot + 4);
  slab(ctx, '#33202c', x - 2, top - 4, w + 4, deep + 6);
  within(ctx, x, top, w, deep, () => {
    skies.forEach((c, i) => slab(ctx, c, x, top + (i * deep) / skies.length, w, deep));
    if (weather === 'sun') {
      oval(ctx, '#fff0b0', x + 92, top + 16, 14);
      oval(ctx, '#fffdf0', x + 92, top + 16, 10);
    }
    if (weather !== 'fog') {
      const c = weather === 'rain' ? '#5a6878' : '#ffffff';
      for (let i = 0; i < 3; i++) {
        const cx = x + ((i * 70 + t * (weather === 'wind' ? 46 : 5)) % 210) - 50;
        oval(ctx, tone(c, -0.18), cx, top + 14 + i * 13, 22, 7);
        oval(ctx, c, cx - 3, top + 11 + i * 13, 16, 6);
      }
    }
    if (open < 1) {
      // The glass goes up, and takes what is on it along.
      const edge = Math.round((foot - open * (deep - 8)) / 2) * 2;
      within(ctx, x, top, w, edge - top, () => {
        slab(ctx, 'rgba(58,40,60,0.55)', x, top, w, deep);
        const dy = -Math.round(open * 16) * 2;
        for (let i = 0; i < 4; i++) poly(ctx, 'rgba(255,255,255,0.13)', x + i * 32 + 12, top, x + i * 32 + 22, top, x + i * 32 + 6, foot, x + i * 32 - 4, foot);
        if (slid < 1) {
          const [sx, sy] = [x + 58 + Math.round(slid * 60) * 2, top + Math.round(deep / 4) * 2 + dy];
          const in_ = Math.sin(t * 1.3) > 0.3 && !slid;
          below(ctx, sx, sy, in_ ? 0 : 1);
          // It mists the glass, and the glass clears, and it mists it again.
          if (!in_ && !slid) for (const [u, v, w_] of [[60, -2, 6], [60, 2, 8], [62, 6, 4]]) slab(ctx, 'rgba(240,248,255,0.5)', sx + u, sy + v, w_, 2);
        }
        for (const q of [32, 64, 96]) {
          slab(ctx, '#5a3630', x + q - 2, top, 4, deep);
          slab(ctx, '#a06c4c', x + q - 2, top, 2, deep);
        }
        slab(ctx, '#5a3630', x, edge - 6, w, 6);
        slab(ctx, '#c4845a', x, edge - 6, w, 2);
      });
    } else {
      // From underneath, as thick as a frame is.
      slab(ctx, '#5a3630', x, top, w, 8);
      slab(ctx, '#a06c4c', x, top + 6, w, 2);
      for (const q of [32, 64, 96]) slab(ctx, '#7a4c38', x + q - 2, top, 4, 8);
    }
  });
  // It has not gone far. In the wind it has.
  if (open === 1 && weather !== 'wind' && slid >= 1) {
    const up = Math.sin(t * 0.7) > 0.9 ? 4 : 0;
    within(ctx, x, top, w, deep, () => picture(ctx, LOOKS, Math.sin(t * 1.9) > 0.97 ? { ...PEERS, E: PEERS.k, K: PEERS.K } : PEERS, x + 6, foot - 22 + up));
  }
}

const BEAMS: Record<Weather, readonly [string, string, string]> = {
  sun: ['255,222,130', '255,240,180', '#fff6c4'], rain: ['150,180,210', '184,210,228', '#dfeef8'], wind: ['214,226,226', '240,244,236', '#ffffff'], fog: ['206,220,220', '226,236,234', '#ffffff']
};

/** What comes down through a hole at the top, on to a patch of floor: brighter towards the middle, in the weave, and torn at its edges. Kept, for it is a great many dots. */
const beams = new Map<string, HTMLCanvasElement>();
function beam(ctx: Ctx, name: string, color: string, much: number, [x0, x1, top]: readonly [number, number, number], [a, b, foot]: readonly [number, number, number], round: number): void {
  const key = `${name} ${color}`;
  let made = beams.get(key);
  const left = Math.min(x0, a);
  if (!made) {
    made = document.createElement('canvas');
    [made.width, made.height] = [(Math.max(x1, b) - left) / PIXEL, (foot + round - top) / PIXEL];
    const c = made.getContext('2d')!;
    for (let y = 0; y < made.height; y++) for (let x = 0; x < made.width; x++) {
      const [u, v] = [left + x * PIXEL, top + y * PIXEL];
      const k = Math.min(1, (v - top) / (foot - top));
      const [from, to] = [x0 + (a - x0) * k, x1 + (b - x1) * k];
      const half = (to - from) / 2;
      const across = Math.abs(u + 1 - (from + to) / 2) / half;
      let bright = (1.06 - across) * 3.4 * (1 - 0.35 * Math.sin(k * Math.PI));
      // Where it lands it is a patch, and not a line.
      if (v > foot - round) bright = (1.15 - Math.hypot(across, (v - foot) / round)) * 5.2;
      const step = Math.floor(Math.min(3, Math.max(0, bright + weave(x, y) * 1.1)));
      if (!step) continue;
      c.fillStyle = `rgba(${color},${(step * much) / 3})`;
      c.fillRect(x, y, 1, 1);
    }
    beams.set(key, made);
  }
  ctx.drawImage(made, left, top, made.width * PIXEL, made.height * PIXEL);
}

/** The whole of the day, on to the ring. */
function shaft(ctx: Ctx, wide: number, weather: Weather, t: number, onCask: boolean): void {
  const [cx, foot] = RING;
  const top = SKY.foot;
  const [out, , bright] = BEAMS[weather];
  const [high, low] = [Math.round((SKY.w / 2 - 2) * wide / 2) * 2, Math.round(48 * wide) * 2];
  if (high > 2) beam(ctx, `shaft ${high}`, out, weather === 'sun' ? 0.36 : 0.3, [cx - high, cx + high, top], [cx - low, cx + low, foot], 20);
  if (wide < 1) return;
  const [l, w] = [cx - 64, 128];
  if (weather === 'sun') {
    // Dust, which has never looked better.
    for (let i = 0; i < 22; i++) {
      const y = top + ((hash01(i, 3) * 250 + t * (3 + hash01(i, 5) * 5)) % 250);
      const x = l + hash01(i, 7) * w + Math.sin(t * 0.5 + i) * 8;
      dot(ctx, i % 3 ? '#ffe9a8' : bright, x, y);
    }
  } else if (weather === 'rain') {
    for (let i = 0; i < 34; i++) {
      const [x, end] = [l + 4 + hash01(i, 11) * (w - 8), foot - 8 + hash01(i, 13) * 18];
      const y = top + ((hash01(i, 15) * 270 + t * 330) % 270);
      if (y < end) slab(ctx, i % 3 ? 'rgba(196,220,236,0.75)' : bright, x, y, 1, 14);
      const k = (t * 1.2 + hash01(i, 15)) % 1;
      if (k < 0.24 && i % 2) for (const s of [-1, 1]) dot(ctx, bright, x + s * k * 26, end - Math.sin(k * 13) * 6);
    }
    if (onCask) for (let i = 0; i < 4; i++) {
      const k = (t * 1.6 + i / 4) % 1;
      if (k < 0.5) dot(ctx, bright, cx + (i - 1.5) * 10 * (1 + k), foot - 64 - Math.sin(k * 6.3) * 10);
    }
  } else if (weather === 'fog') {
    // It comes in, looks for a chair, and sits down.
    const wisp = (x: number, y: number, long: number, c: string, lit: string) => {
      slab(ctx, c, x - long / 2, y, long, 2);
      slab(ctx, c, x - long * 0.36 + 4, y - 2, long * 0.6, 2);
      slab(ctx, lit, x - long * 0.2, y - 2, long * 0.3, 2);
      slab(ctx, c, x - long * 0.2 - 8, y + 2, long * 0.55, 2);
    };
    for (let i = 0; i < 13; i++) {
      const k = (t * 0.05 + i / 13) % 1;
      const long = (28 + hash01(i, 61) * 34) * (0.6 + k * 0.9) * Math.min(1, k * 8, (1 - k) * 8);
      if (long > 8) wisp(cx + Math.sin(i * 2.4 + t * 0.24) * (22 + k * 34), top + 8 + k * (foot - top - 14), long, 'rgba(214,226,226,0.34)', 'rgba(250,252,250,0.5)');
    }
    for (let i = 0; i < 9; i++) wisp(cx + (i - 4) * 27 + Math.sin(t * 0.3 + i * 1.7) * 12, foot - 6 + ((i * 7) % 5) * 5, 66 + ((i * 5) % 4) * 14, 'rgba(206,218,220,0.4)', 'rgba(246,250,248,0.5)');
  } else {
    for (let i = 0; i < 26; i++) {
      const k = (t * (0.3 + hash01(i, 21) * 0.24) + hash01(i, 23)) % 1;
      const a = t * 4 + i * 1.7;
      const [x, y] = [cx + 20 + Math.sin(k * 9 + i) * (24 + k * 70), top + k * (foot - top)];
      stroke(ctx, STRAW[i % 3], i % 4 ? 1 : 2, x, y, x + Math.cos(a) * 12, y + Math.sin(a) * 7);
    }
    for (let i = 0; i < 4; i++) {
      const y = top + ((t * 210 + i * 70) % 250);
      slab(ctx, 'rgba(255,255,255,0.5)', cx - 40 + i * 26 + (y - top) * 0.1, y, 2, 26);
    }
  }
}

/** The chain, the wheel, and whatever is on the end of it. */
function tackle(ctx: Ctx, open: number, low: number, t: number, slung: string | null): void {
  const [wx, wy] = WHEEL;
  const links = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 6));
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      const [x, y] = [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k];
      if (i % 2) slab(ctx, '#9aa3b4', x - 1, y - 3, 2, 6);
      else {
        slab(ctx, '#33293c', x - 3, y - 3, 6, 6);
        slab(ctx, '#c3ccd3', x - 1, y - 1, 2, 2);
      }
    }
  };
  // From the wheel to the frame, which goes up as the other end goes down.
  const edge = SKY.foot - 4 - open * (SKY.foot - SKY.top - 8);
  links(wx - 12, wy - 4, SKY.x + SKY.w + 2, edge);
  slab(ctx, '#33293c', wx - 4, 26, 8, 18);
  oval(ctx, '#241420', wx, wy, 16);
  oval(ctx, '#7d6a5c', wx, wy, 14);
  oval(ctx, '#b59a7c', wx - 2, wy - 2, 11);
  oval(ctx, '#5a4448', wx, wy, 8);
  const a = open * 5;
  for (let i = 0; i < 3; i++) stroke(ctx, '#b59a7c', 2, wx + Math.cos(a + i * 1.05) * 9, wy + Math.sin(a + i * 1.05) * 9, wx - Math.cos(a + i * 1.05) * 9, wy - Math.sin(a + i * 1.05) * 9);
  oval(ctx, '#e6d0aa', wx, wy, 2);
  const sway = Math.round((Math.sin(t * (slung === null ? 1.3 : 0.8)) * (slung === null ? 3 : 4)) / 2) * 2;
  links(wx + 12, wy + 4, wx + 12 + sway * 0.6, low - 14);
  const x = wx + 12 + sway;
  slab(ctx, '#33293c', x - 5, low - 18, 10, 8, 2);
  slab(ctx, '#9aa3b4', x - 3, low - 16, 4, 4);
  picture(ctx, '.kkk... kLlk... kLlk... kLlk..k klLk.kL kklLkLk .klLlk. ..kkk..', { k: '#241d30', L: '#e6edf0', l: '#8d96a8' }, x - 6, low - 12);
  if (slung !== null) {
    // Two ropes under it, because nobody trusts one.
    for (const s of [-1, 1]) stroke(ctx, '#c9a878', 2, x, low + 2, x + s * 17, low + 18, x + s * 20, low + 62);
    drawCask(ctx, x, low + 74, 0.75, slung);
    stroke(ctx, '#7d5f44', 2, x - 20, low + 64, x, low + 78, x + 20, low + 64);
  }
}
const FIRE = ['#a8302c', '#e0602c', '#f7a03c', '#ffe08a'] as const;
function firebox(ctx: Ctx, t: number): void {
  const [x, foot] = [292, 280];
  slab(ctx, '#33202c', x - 34, 244, 68, 38, [16, 16, 0, 0]);
  slab(ctx, '#d9907a', x - 34, 244, 68, 38, [16, 16, 0, 0]);
  slab(ctx, '#2a1220', x - 28, 250, 56, 32, [12, 12, 0, 0]);
  within(ctx, x - 28, 250, 56, 32, () => {
    slab(ctx, '#7a2c2c', x - 24, 258, 48, 24, 8);
    FIRE.forEach((color, k) => {
      const half = 12 - k * 3;
      for (let i = -half; i <= half; i++) {
        const u = i / (half + 0.6);
        const lick = 0.7 + 0.28 * Math.sin(i * 0.8 - t * 4 + k * 0.4) * Math.sin(i * 0.31 + t * 2.3) + 0.12 * Math.sin(i * 0.5 + t * 7.3);
        const tall = Math.round((15 - k * 3.4) * (1 - u * u) ** 0.6 * lick);
        if (tall > 0) slab(ctx, color, x + i * 2, foot - tall * 2, 2, tall * 2);
      }
    });
    for (let q = x - 24; q < x + 28; q += 10) slab(ctx, '#33182a', q, foot - 8, 2, 10);
    slab(ctx, '#33182a', x - 28, foot - 4, 56, 2);
  });
  // The door of it, open since last night.
  poly(ctx, '#241d30', x + 34, 246, x + 52, 242, x + 52, 288, x + 34, 282);
  poly(ctx, '#5f5a70', x + 36, 248, x + 50, 245, x + 50, 284, x + 36, 280);
  poly(ctx, '#f0a060', x + 36, 248, x + 39, 247, x + 39, 281, x + 36, 280);
  slab(ctx, '#241d30', x + 42, 262, 6, 6);
  const by = Math.round(Math.sin(t * 7) * 1.2 + Math.sin(t * 11.3)) * 2;
  oval(ctx, 'rgba(255,150,70,0.12)', x, 296, 92 + by, 18);
  oval(ctx, 'rgba(255,180,90,0.14)', x, 293, 54 + by, 9);
}

/** The drop at the end of its nose, which gathers, thinks about it, and goes. */
function drop(ctx: Ctx, t: number): void {
  const k = (t * 0.34) % 1;
  const y = k < 0.7 ? 138 : 138 + ((k - 0.7) / 0.12) ** 2 * 20;
  const big = k > 0.3 ? 4 : 2;
  if (y < 158) {
    slab(ctx, '#e89a34', 421, y, 4, big + 2, 1);
    slab(ctx, '#fff0b8', 421, y, 2, 2);
  } else if (k < 0.98) {
    const r = (k - 0.8) * 90;
    slab(ctx, '#cfe2e8', 422 - r, 160, Math.max(2, r * 0.5), 1);
    slab(ctx, '#cfe2e8', 422 + r * 0.5, 160, Math.max(2, r * 0.5), 1);
  }
  // And what gets out of the lid, looking for somebody's share.
  for (let i = 0; i < 3; i++) {
    const q = (t * 0.2 + i / 3) % 1;
    const r = Math.sin(q * Math.PI) * 5;
    if (r > 1) oval(ctx, 'rgba(236,226,230,0.5)', 268 + Math.sin(q * 6 + i) * 5, 122 - q * 60, r, r * 0.8);
  }
}

/** Smoke, honey and bad decisions, on their way up: how far it has got goes from 0 to 1. */
function smell(ctx: Ctx, got: number, t: number): void {
  const way = (k: number): readonly [number, number] => {
    const x = RING[0] + k * 226 + Math.sin(k * 11 - t * 1.6) * 16 * Math.min(1, k * 4);
    return [x, 262 - k ** 0.72 * 146 + Math.sin(k * 8 - t * 1.3) * 10 * Math.min(1, k * 4)];
  };
  // Thick where it leaves the cask and less of it the farther it goes, in rags, and with one that went off by itself.
  for (const [apart, much] of [[0, 1], [1, 0.5]] as const) {
    for (let k = apart * 0.16; k < got; k += 0.006) {
      const [x, y] = way(k);
      const wide = (0.6 + 5 * Math.sin(Math.min(1, k * 5 + 0.25) * 1.57) * (1 - k * 0.72)) * much;
      const [cx, cy] = [Math.round(x / 2) + apart * 4, Math.round(y / 2) + Math.round(apart * (5 + 9 * k))];
      for (let j = -Math.round(wide); j <= Math.round(wide); j++) {
        const edge = Math.abs(j) / (wide + 0.5);
        // It drifts as it goes, so the holes in it do too.
        if (weave(cx - Math.floor(t * 5), cy + j) + 0.5 < edge * 0.75 + k * 0.42 - 0.2) continue;
        dot(ctx, j < -wide * 0.3 ? (edge < 0.7 ? '#fff0b4' : '#ffd070') : j < wide * 0.35 ? '#f6a83c' : '#b9632c', cx * 2, (cy + j) * 2);
      }
    }
  }
  // Where it comes off the drink there are drops that thought it was their turn.
  for (let i = 0; i < 5; i++) {
    const k = (t * 0.9 + i / 5) % 1;
    dot(ctx, i % 2 ? '#ffe9a8' : '#f6a83c', RING[0] + (i - 2) * (5 + k * 7), 262 - Math.sin(k * Math.PI) * (10 + (i % 3) * 7));
  }
}
/** Gordon's nose, when he is holding a hand out. */
const NOSE = [802, 114] as const;
/** A thread of the same, from a glass to somebody's nose: thick where it leaves, in rags, and gone from the glass end first. */
function wisp(ctx: Ctx, [x0, y0]: readonly [number, number], [x1, y1]: readonly [number, number], gone: number, t: number): void {
  const long = Math.hypot(x1 - x0, y1 - y0);
  for (let k = gone; k < 1; k += 1.6 / Math.max(20, long)) {
    const ends = Math.min(1, k * 5, (1 - k) * 5);
    const sway = Math.sin(k * long * 0.045 - t * 5) * 8 * ends;
    const [cx, cy] = [Math.round((x0 + (x1 - x0) * k) / 2), Math.round((y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * long * 0.1 + sway) / 2)];
    const wide = Math.round(1 + 2 * (1 - k) * ends);
    for (let j = -wide; j <= wide; j++) if (weave(cx - Math.floor(t * 9), cy + j) + 0.5 >= (Math.abs(j) / (wide + 0.5)) * 0.8 - 0.1) dot(ctx, j < 0 ? '#fff0b4' : j ? '#b9632c' : '#f6a83c', cx * 2, (cy + j) * 2);
  }
}
/** And at the other end it takes each of them by the nose. */
function noses(ctx: Ctx, t: number): void {
  for (const x of [HIS[0], HERS[0]]) {
    const pts: number[] = [];
    for (let k = 0; k <= 1; k += 0.08) pts.push(x - 34 + k * 62, 92 + k * 20 + Math.sin(k * 7 - t * 2) * 8 * (1 - k * 0.7));
    stroke(ctx, '#f6a83c', 5, ...pts);
    stroke(ctx, '#ffe08a', 2, ...pts);
  }
}

/** When they last woke up, so that the feathers have time to come down. */
let woken = -99;
/** The smallest glass there is, with a line round it, or it would be lost. */
const INK = Object.fromEntries(Object.keys(DRAM_PAINT).map(c => [c, '#2a1822']));
function dram(ctx: Ctx, rows: readonly string[], x: number, y: number): void {
  for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) picture(ctx, rows, INK, x + dx, y + dy);
  picture(ctx, rows, DRAM_PAINT, x, y);
}
/** Paco is given it on the end of a string, since nobody up there is coming down. */
const CUP = [24, 58] as const;

/** How far each of the casks has got into his trousers. */
function packing(f: Frame): readonly [number, number] {
  const age = f.still ? 9 : (f.cued?.age ?? 0);
  return [near((age - 0.25) / 0.5), near((age - 0.95) / 0.5)];
}
/** How many of them he is still without. */
export const unpacked = (f: Frame): number => (f.cued?.name === 'pack' ? packing(f).filter(k => k < 1).length : 0);

/** What a small glass of it does: down it goes, everything goes white, and then his hair hears about it. */
const DOWN = 0.95;
export const swigs = (f: Frame): Act | null => (f.cued?.name !== 'swig' ? null : f.still || f.cued.age > DOWN ? 'frazzled' : 'gulps');
export const blinded = (f: Frame): boolean => f.cued?.name === 'swig' && !f.still && f.cued.age > DOWN && f.cued.age < DOWN + 0.16;

/** Whoever is there, and whatever moves. */
export function drawStill(ctx: Ctx, f: Frame, weather: Weather, t: number, says: (who: Speaker) => boolean, skies: readonly string[], notYet: string): void {
  const { flags } = f.story;
  const line = f.line?.key ?? null;
  const age = f.still ? 9 : (f.line?.age ?? 0);
  const cue = f.cued && (f.cued.name === 'hook' || f.cued.name === 'wake') ? f.cued : null;
  const since = cue && !f.still ? cue.age : 9;

  // Open for whatever hangs on the hook, and after that for good.
  const steps = cue?.name === 'hook' ? Math.min(3, Math.floor(since / 0.38)) : 3;
  const wide = flags.angels ? 1 : flags.hung ? steps / 3 : 0;
  // Between one clank and the next it hangs back a little.
  const slack = cue?.name === 'hook' && steps < 3 && steps > 0 ? near((since % 0.38) / 0.1) : 1;
  const open = wide - (1 - slack) / 3;
  if (wide > 0) {
    // All of the room, a clank at a time.
    ctx.globalAlpha = wide;
    lay(ctx, opened(weather));
    ctx.globalAlpha = 1;
  }
  // Two of them are empty, once there is somebody up there to have had them.
  if (flags.angels) for (const dx of [26, 40]) picture(ctx, EMPTY, { g: '#cfe2e8', w: '#f6fafa', a: '#c2ab9a', b: '#8a98a8' }, 468 + dx, 222);
  firebox(ctx, t);
  drop(ctx, t);
  for (const [x, y] of LANTERNS) glow(ctx, x, y + 10, 40, '255,206,120');
  skylight(ctx, Math.max(0, open), weather, skies, t, flags.angels ? 1 : flags.hung ? (cue?.name === 'hook' ? near((since - 0.38) / 0.9) : 1) : 0);
  if (wide > 0) shaft(ctx, wide, weather, t, !!flags.stood);
  else {
    // As much of the day as there is room for beside a sheep.
    const [out, , bright] = BEAMS[weather];
    beam(ctx, 'crack', out, 0.42, [676, 696, SKY.foot], [604, 652, RING[1]], 8);
    slab(ctx, bright, 678, SKY.foot - 2, 14, 2);
    // Dust, going up it and down it with nothing to do.
    for (let i = 0; i < 9; i++) {
      const k = (hash01(i, 3) + (t * (3 + hash01(i, 5) * 4)) / 250) % 1;
      dot(ctx, i % 3 ? '#e8d6a0' : bright, 686 + (628 - 686) * k + (hash01(i, 7) - 0.5) * (12 + k * 24), SKY.foot + 6 + k * (RING[1] - SKY.foot - 14));
    }
  }
  // Both of them back in, one down each leg, before anybody is introduced.
  const packs = f.cued?.name === 'pack';
  const [one, two] = packing(f);
  const hung = !!flags.hung || (packs && two === 0);
  tackle(ctx, Math.max(0, open), HOOK[0] + (HOOK[1] - HOOK[0]) * (hung ? open : 0), t, hung ? notYet : null);
  if (packs) {
    const [low, high] = [f.paco.y - 32, f.paco.y - 96];
    for (const [k, x, y, says_] of [[one, RING[0], RING[1] + 4, ''], [two, WHEEL[0] + 12, HOOK[1] + 74, notYet]] as const) {
      if (k <= 0 || k >= 1) continue;
      const up = k < 0.6 ? y + (high - y) * Math.sin((k / 0.6) * Math.PI * 0.5) : high + (low + 40 - high) * ((k - 0.6) / 0.4) ** 2;
      within(ctx, 0, 0, WIDE, low, () => drawCask(ctx, x + (f.paco.x - x) * Math.min(1, k / 0.7), up, 0.75 - k * 0.33, says_));
    }
  }
  if (flags.stood || (packs && one === 0)) {
    drawCask(ctx, RING[0], RING[1] + 4, 0.75, '');
    if (weather === 'fog' && wide === 1) for (const [dx, r] of [[-18, 14], [14, 16], [0, 12]]) oval(ctx, 'rgba(232,240,238,0.5)', RING[0] + dx + Math.sin(t * 0.5 + dx) * 4, RING[1] + 6, r, 5);
  }

  const smelling = line === 'wake.smell';
  if (smelling) smell(ctx, near(age / 2), t);
  const waking = cue?.name === 'wake';
  if (waking) {
    if (cue.age < 0.1 || f.clock - woken > 60) woken = f.clock - cue.age;
    if (since < 0.5) smell(ctx, 1, t);
  }
  const up = !!flags.angels || (!!line?.startsWith('wake.') && !smelling) || (waking && since > 0.9);
  if (!up) {
    const nose = smelling ? near((age - 1.7) / 0.5) : waking ? 1 : 0;
    for (const [who, [x, y]] of [['remei', HERS], ['gordon', HIS]] as const) {
      const heave = waking && since > (who === 'gordon' ? 0.3 : 0.5) ? 1 : 0;
      drawBundle(ctx, who, x, y, t, nose, heave);
      if (smelling && who === 'gordon' && nose === 1) noses(ctx, t);
      if (nose || f.still) continue;
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.24 + i / 3 + (who === 'remei' ? 0.17 : 0)) % 1;
        if (k > 0.08 && k < 0.92) words(ctx, 'Z', x + 24 + k * 22 + Math.sin(k * 9) * 5, y - 42 - k * 44, i % 2 ? 9 : 14, k > 0.7 ? '#8f82a2' : '#e6dcea');
      }
    }
  } else {
    for (const [who, [x, y]] of [['gordon', HIS], ['remei', HERS]] as const) {
      const how: ReturnType<typeof attitude> = waking ? 'wakes' : attitude(who, line, age, t, f.still);
      // Out they come, too far, and then in again.
      const out = waking ? Math.round(near((since - 0.9) / 0.35) * 4) : Math.round(4 * near(1.4 - (f.clock - woken - 2.4) / 2)) || (line === 'halo.mine' && who === 'gordon' ? 2 : 0);
      const face = aside(who, line) ? 1 : -1;
      const jump = waking && since < 1.25 ? Math.round(Math.sin(near((since - 0.9) / 0.35) * Math.PI) * 5) * 2 : 0;
      // An arm's length apart while there are wings about, and hers kept in.
      const at = x + (f.still ? 0 : Math.round((out * (who === 'gordon' ? -3 : 5)) / 2) * 2);
      person(ctx, at, y + SEATED - jump, angelLook(who, how, f.still ? 0 : who === 'gordon' ? out : Math.min(out, 2)), { face, sitting: true, talking: says(who), clock: f.still && !says(who) ? 0 : f.clock });
      if (who === 'gordon' && (flags.halo || (line === 'halo.mine' && age > 1))) drawHalo(ctx, at - face * 4, y - 82 - jump + (how === 'head' || how === 'shame' ? 6 : 0), t, face);
      if (who === 'remei' && line === 'tell.angels.drink' && how === 'offered') {
        // Down it goes, on a thread out of her nightdress.
        const k = near((age - 1.2) / 1.5);
        const [hx, hy] = [x - 24, y - 24];
        const [gx, gy] = [f.paco.x + CUP[0], f.paco.y - CUP[1] - 8];
        // Past his nose, and back past his nose, until it has seen who it is for.
        const past_ = f.still ? 0 : Math.max(0, age - 1.9);
        const sway = past_ > 0 ? Math.round(Math.sin(past_ * 3.1) * (4 + 34 / (1 + past_ * 0.5)) * 0.5) * 2 : 0;
        const [px, py] = [Math.round((hx + (gx - hx) * k * k) / 2) * 2 + sway, Math.round((hy + (gy - hy) * k - Math.abs(sway) * 0.2) / 2) * 2];
        stroke(ctx, '#e6dcea', 1, hx, hy, px + 3, py);
        dram(ctx, DRAM, px, py);
      }
    }
  }
  if (line === 'pour.share' || line === 'pour.done') {
    // Off the end of the table and up, by the smell of itself, which he has got hold of the other end of. Then it goes back with nothing in it but the light.
    const comes = line === 'pour.share';
    const k = comes ? near(age / COMES) : 1 - near(age / 0.8);
    const e = k * k * (3 - 2 * k);
    const [gx, gy] = [Math.round((524 + (NOSE[0] - 24 - 524) * e) / 2) * 2, Math.round((222 + (126 - 222) * e - Math.sin(k * Math.PI) * 30) / 2) * 2];
    const paint = comes ? { g: '#cfe2e8', w: '#f0f8f8', a: '#ffd47a', A: '#e89a34', b: '#a8c0cc' } : { g: '#cfe2e8', w: '#ffffff', a: '#dfeef2', A: '#c4d8e0', b: '#a8c0cc' };
    if (k > 0 && k < 1) inked(ctx, 'glass in the air', comes ? 1 : 0, gx + 6, gy + 4, [10, 8, 10, 10], c => picture(c, SMALL, paint, -6, -4));
    // And the last of it straight from the one to the other.
    if (comes && !f.still && age < COMES + 1) wisp(ctx, [gx + 6, gy - 4], NOSE, near((age - COMES) / 1), t);
  }
  const past = f.still ? 99 : f.clock - woken;
  if (past > 0.8 && past < 11) {
    dust(ctx, HIS[0], 118, past - 0.8);
    dust(ctx, HERS[0], 116, past - 0.95);
    for (let i = 0; i < 16; i++) {
      const k = (past - 0.9 - hash01(i, 31) * 1.2) / (4 + hash01(i, 33) * 4);
      if (k > 0 && k < 1) feather(ctx, 780 + hash01(i, 35) * 160, 70 - Math.sin(Math.min(1, k * 8) * Math.PI) * 24 + hash01(i, 37) * 30, k, i);
    }
  }
}

/** While he has it in his hand: the glass, held up, looked into, and turned round to see if it is any better from there. */
const HOLDS: Partial<Record<string, Act>> = { 'drink.petrol': 'frazzled', 'drink.pause': 'inspect', 'drink.good': 'give' };
/** Where a glass goes that is in his hand, in whichever hand it is in, for something that he is doing. */
export function glassAt(f: Frame, act: Act): readonly [x: number, y: number] {
  const pose = POSTURES[act];
  const hand = pose.holds === 'near' ? pose.near : pose.far;
  const x = (pose.holds === 'near' ? -1.5 : 5) + (pose.lean ?? 0) + hand[2];
  const breath = !f.still && Math.sin(f.clock * 1.9) > 0.2 ? 1 : 0;
  const y = -28 + (pose.dip ?? 0) - breath + 4 + hand[3];
  return [f.paco.x + (f.paco.face > 0 ? x + 1 : -x - 5) * 2, f.paco.y + Math.round(y - 5) * 2];
}
export function drawDram(ctx: Ctx, f: Frame): void {
  const line = f.line?.key ?? '';
  const act = swigs(f) ?? HOLDS[line];
  if (swigs(f) === 'frazzled' || line === 'drink.petrol') {
    // Out of both ears.
    const since = line ? (f.line?.age ?? 0) + 1 : f.still ? 1 : f.cued!.age - DOWN;
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const k = since * 1.1 - i * 0.22;
      if (k > 0 && k < 1) oval(ctx, i % 2 ? '#d8ccd6' : '#fffaf2', f.paco.x + s * (24 + k * 30), f.paco.y - 74 - k * 12, 6 * Math.sin(k * 2.6 + 0.4), 5 * Math.sin(k * 2.6 + 0.4));
    }
  }
  if (!act || f.paco.act !== act) return;
  const [gx, gy] = glassAt(f, act);
  const age = f.still ? 0 : (f.line?.age ?? 0);
  if (line === 'drink.pause' && age > 1.2 && age < 2.6) {
    // From over the top there is a ring, and a small round disappointment in it.
    dram(ctx, ['.hhg.', 'hAaAg', 'gaAab', '.gbb.'], gx - 2, gy);
    return;
  }
  const n = line === 'drink.pause' && age >= 2.6 ? Math.floor(age * 5) % 4 : 0;
  // The light goes round it as it is turned.
  dram(ctx, [DRAM, ['g.h', 'gwh', 'bAa', '.b.'], ['g.g', 'ghg', 'aAb', '.b.'], ['g.h', 'gwg', 'aAb', '.b.']][n], gx, gy);
  if (line === 'drink.good' && Math.floor(age * 4) % 3 === 0) {
    slab(ctx, '#ffffff', gx - 2, gy - 4, 6, 2);
    slab(ctx, '#ffffff', gx, gy - 6, 2, 6);
  }
}
