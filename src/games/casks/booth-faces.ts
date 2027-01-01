/** Jaume and Montserrat from as near as the counter: he looks to the right, she to the left, and what there is to see is where their eyes go. */
import { poly, slab, stroke, type Ctx } from './brush';
import { block } from './closer';

/** Where somebody is looking: along, and down. */
export type Eyes = readonly [along: number, down: number];
export interface Face {
  eyes: Eyes;
  mouth: 0 | 1 | 2;
  shut?: boolean;
  /** 0 nothing at all, 1 the corner of it, 2 both corners. */
  smile?: 0 | 1 | 2;
  /** His brows, or hers. */
  up?: number;
}

const LID = '#7c4c48';

/** Everything of a face, for whichever way it is turned: along is to the front of it. */
const turned = (c: Ctx, way: 1 | -1) => ({
  p: (color: string, ...pts: number[]) => poly(c, color, ...pts.map((v, i) => (i % 2 ? v : v * way))),
  b: (color: string, x: number, y: number, w: number, h: number) => slab(c, color, way > 0 ? x : -x - w, y, w, h),
  o: (color: string, x: number, y: number, rx: number, ry: number) => block(c, color, x * way, y, rx, ry),
  l: (color: string, w: number, ...pts: number[]) => stroke(c, color, w, ...pts.map((v, i) => (i % 2 ? v : v * way)))
});
type Turned = ReturnType<typeof turned>;

function eye({ b, l }: Turned, x: number, y: number, w: number, f: Face, iris: string, under: string): void {
  if (f.shut) return l(LID, 3, x - 1, y + 7, x + w / 2, y + 10, x + w, y + 7);
  const [along, down] = f.eyes;
  // A lid comes down with whatever is looked down at.
  const lid = down > 2 ? 4 : 0;
  b('#fffdf6', x, y, w, 12);
  b(iris, x + w / 2 - 4 + along, y + 1 + down, 8, 11 - down);
  b('#1c1424', x + w / 2 - 2 + along, y + 2 + down, 5, Math.max(4, 8 - down));
  b('#ffffff', x + w / 2 - 2 + along, y + 2 + down, 2, 2);
  if (lid) b(under, x, y - 1, w, lid + 1);
  b(LID, x - 1, y - 2 + lid, w + 2, 2);
}

/** Auld Jaume, half shaved, and it is the half that she can see. */
export function jaume(c: Ctx, f: Face): void {
  const t = turned(c, 1);
  const { p, b, o, l } = t;
  // The jersey, by a lamp that hangs in front of him.
  p('#1f3f52', -88, 192, -84, 104, -64, 76, -26, 58, 30, 58, 62, 74, 78, 102, 86, 192);
  p('#2f5d73', -86, 192, -82, 105, -63, 78, -26, 60, 28, 60, 60, 76, 76, 104, 84, 192);
  p('#3f7a94', -60, 192, -58, 104, -40, 76, -12, 62, 28, 60, 60, 76, 76, 104, 84, 192);
  p('#5f9db4', 30, 192, 36, 108, 26, 62, 60, 76, 76, 104, 84, 192);
  for (const y of [98, 130, 162]) {
    p('#a9bcc6', -84, y, -40, y + 7, 30, y + 7, 78, y, 80, y + 11, 32, y + 18, -40, y + 18, -85, y + 11);
    p('#e6eeea', -30, y + 7, 30, y + 7, 78, y, 80, y + 11, 32, y + 18, -30, y + 18);
  }
  // His neck, and the roll of the wool round it.
  p('#8a5444', -24, 30, 34, 34, 34, 64, -26, 64);
  p('#23485c', -28, 52, 34, 54, 40, 72, -34, 70);
  p('#4f8ca6', -8, 54, 34, 55, 38, 70, -10, 70);
  // The back of his head: combed, with water.
  p('#8f849a', -52, 6, -54, -52, -38, -68, 34, -68, 48, -54, 48, -36, 46, -18, -10, -18, -20, 26, -42, 32);
  // His face.
  p('#a5654c', -22, -26, 46, -26, 48, 2, 52, 22, 52, 48, 40, 62, -4, 62, -20, 46);
  p('#cf9070', -20, -26, 45, -26, 47, 2, 50, 22, 50, 46, 39, 59, -3, 59, -18, 43);
  p('#eab491', -4, -26, 45, -26, 47, 2, 50, 20, 48, 44, 38, 55, 12, 55, 4, 34, -8, 14);
  p('#cf9070', -20, -26, 46, -26, 46, -20, 20, -18, -20, -14);
  // An ear that has heard a great deal of sea.
  o('#8a5444', -23, 6, 10, 13);
  o('#d99a78', -23, 6, 8, 11);
  o('#a5654c', -22, 7, 3, 6);
  p('#e08a70', 1, 19, 8, 15, 20, 16, 23, 21, 16, 27, 4, 26);
  p('#f0a488', 2, 19, 8, 16, 16, 17, 12, 21, 4, 22);
  p('#d97862', 38, 24, 48, 22, 49, 27, 40, 28);
  eye(t, 5, -2, 14, f, '#4a7a94', '#d99a78');
  eye(t, 32, -2, 12, f, '#4a7a94', '#d99a78');
  l('#cf9070', 2, 4, 14, 16, 15);
  // Two brows, each of them somebody's idea of a moustache.
  const up = f.up ?? 0;
  p('#9c91a4', 0, -8 + up, 6, -15 + up, 24, -16 + up, 26, -5 + up, 14, -6 + up, 2, -2 + up);
  p('#fffdf5', 0, -10 + up, 6, -16 + up, 24, -17 + up, 24, -8 + up, 12, -8 + up);
  p('#9c91a4', 30, -15 + up, 46, -14 + up, 49, -5 + up, 32, -5 + up);
  p('#fffdf5', 30, -17 + up, 45, -15 + up, 48, -8 + up, 31, -8 + up);
  // The nose of the family.
  p('#a5524a', 34, 1, 44, 1, 53, 9, 54, 17, 47, 24, 34, 24, 28, 17, 30, 9);
  p('#d97862', 34, 2, 44, 2, 52, 9, 52, 16, 46, 22, 34, 22, 30, 16, 31, 9);
  p('#ee9a80', 37, 2, 44, 2, 52, 9, 50, 14, 41, 15, 36, 10);
  b('#ffd0b8', 44, 5, 4, 3);
  // What he shaved, and what he did not get to.
  p('#d9a288', 16, 30, 48, 27, 45, 42, 31, 55, 14, 56);
  if (f.mouth) {
    p('#6a2030', 16, 31, 40, 30, 36, 38 + f.mouth * 3, 20, 39 + f.mouth * 3);
    b('#f4ead8', 22, 31, 12, 3);
  } else if (f.smile) l('#8a3f3c', 3, 14, 35, 28, 36, 38, 33, 43, f.smile > 1 ? 26 : 29);
  else l('#8a3f3c', 3, 16, 36, 30, 35, 40, 36);
  // One plaster.
  p('#b98a6a', 28, 45, 40, 41, 42, 47, 30, 51);
  p('#f6d8b0', 28, 44, 40, 40, 41, 45, 29, 49);
  b('#d9443f', 33, 43, 3, 3);
  // The rest, which has been with him since before the boat.
  p('#8f849a', -34, 14, -18, 20, 0, 26, 22, 24, 24, 32, 20, 40, 20, 60, 15, 88, 6, 116, -6, 138, -18, 120, -32, 92, -42, 58, -42, 30);
  p('#cbc4ca', -32, 16, -18, 22, 0, 28, 20, 26, 21, 33, 18, 40, 18, 60, 13, 87, 4, 114, -6, 133, -16, 118, -30, 90, -40, 58, -40, 30);
  p('#f2eee6', -16, 24, 0, 28, 20, 26, 21, 33, 18, 40, 18, 60, 13, 87, 4, 112, -4, 124, -10, 96, -20, 60);
  for (const [x, y, dx] of [[-26, 42, 8], [-12, 48, 6], [2, 46, 4], [-18, 74, 8], [-4, 80, 4], [6, 74, 1], [-6, 104, 2]]) l('#b0a6b4', 2, x, y, x + dx * 0.3, y + 10, x + dx, y + 18);
  for (const [x, y] of [[8, 38], [-6, 62], [6, 90]]) l('#ffffff', 2, x, y, x + 1, y + 12);
  p('#fffdf5', -10, 25, 8, 22, 22, 25, 22, 31, 6, 34, -8, 33);
  // And the front of it, with a parting that a ship could go up.
  p('#cbc4ca', -50, 4, -52, -52, -38, -66, 34, -66, 46, -52, 46, -36, 45, -22, 20, -28, -6, -26, -16, -8, -26, -4, -34, 24, -42, 28);
  p('#f6f2ea', -30, -26, -30, -52, -18, -63, 33, -63, 44, -51, 44, -24, 20, -31, -4, -30, -18, -14);
  p('#cbc4ca', -10, -62, -4, -66, 2, -44, 4, -31, -2, -31);
  for (const [x, y, x1, y1] of [[12, -60, 18, -36], [22, -56, 30, -34], [-26, -46, -30, -18], [-38, -36, -42, -6], [34, -50, 40, -32]]) l('#a79db0', 2, x, y, (x + x1) / 2 + 2, (y + y1) / 2, x1, y1);
  l('#ffffff', 3, 8, -62, 26, -56, 38, -44);
}

/** Captain Montserrat McTavish, who has been looking a customer in the eye since 1974. */
export function montserrat(c: Ctx, f: Face): void {
  const t = turned(c, -1);
  const { p, b, o, l } = t;
  // Behind her neck: the plait, which goes down with the ship.
  p('#8f849a', -20, -20, -52, -16, -60, 14, -58, 48, -50, 84, -34, 92, -24, 60, -16, 20);
  p('#e6e0de', -22, -18, -50, -14, -57, 14, -55, 46, -48, 80, -36, 87, -28, 60, -18, 20);
  for (const y of [4, 24, 44, 62]) {
    l('#a79db0', 3, -56, y, -42, y + 10, -28, y + 3);
    l('#ffffff', 2, -53, y + 6, -44, y + 13);
  }
  // Oilskin, which stands up by itself.
  p('#7a4a20', -92, 192, -88, 106, -66, 80, -34, 62, 32, 62, 62, 78, 80, 106, 88, 192);
  p('#cc8f22', -90, 192, -86, 107, -65, 82, -34, 64, 30, 64, 60, 80, 78, 108, 86, 192);
  p('#f2c23c', -58, 192, -52, 108, -38, 78, -20, 66, 30, 64, 60, 80, 78, 108, 86, 192);
  p('#ffde72', 34, 192, 42, 112, 26, 68, 60, 80, 78, 108, 86, 192);
  l('#cc8f22', 3, 8, 88, 12, 130, 10, 192);
  for (const y of [112, 148]) {
    o('#7a4a20', 22, y, 6, 6);
    o('#ffeaa8', 23, y - 1, 4, 4);
  }
  for (const [x, y, x1, y1] of [[-60, 128, -46, 158], [56, 120, 64, 150], [-20, 104, -10, 128]]) l('#b0761c', 2, x, y, x1, y1);
  // Her neck, a jersey, and a collar with room in it for weather.
  p('#8a5450', -18, 36, 30, 36, 30, 66, -20, 66);
  p('#34537e', -22, 56, 32, 56, 26, 84, 2, 96, -14, 80);
  p('#5a83b4', 4, 58, 32, 57, 26, 82, 8, 90);
  p('#7a4a20', -46, 58, -34, 48, -20, 58, -2, 98, -16, 108, -44, 84);
  p('#f2c23c', -44, 60, -34, 51, -21, 60, -5, 97, -16, 104, -42, 82);
  p('#7a4a20', 30, 52, 42, 54, 50, 72, 30, 104, 4, 98, 22, 74);
  p('#ffde72', 31, 55, 41, 57, 47, 72, 29, 101, 8, 97, 24, 75);
  // Her face: broad, pink, and not to be argued with.
  p('#a86058', -28, -22, 46, -22, 48, 6, 50, 38, 34, 62, -14, 62, -30, 46, -32, 16);
  p('#dc9a80', -26, -22, 45, -22, 47, 6, 48, 37, 33, 59, -13, 59, -28, 44, -30, 16);
  p('#f8c8a8', -8, -22, 45, -22, 47, 6, 48, 36, 32, 55, 6, 55, -8, 32, -14, 10);
  p('#dc9a80', -26, -22, 46, -22, 46, -14, 10, -11, -24, -6);
  p('#dc9a80', -6, 52, 28, 50, 36, 48, 30, 57, -10, 57);
  o('#a86058', -23, 10, 9, 12);
  o('#eaaa8e', -23, 10, 7, 10);
  // A gold ring in it.
  o('#8a5a20', -21, 24, 5, 5);
  o('#ffd766', -21, 24, 3, 3);
  p('#ee8a7c', -8, 24, 0, 18, 13, 18, 19, 23, 14, 33, 0, 34);
  p('#ee8a7c', 38, 25, 46, 20, 48, 26, 45, 31, 40, 31);
  p('#f8a898', -2, 23, 3, 20, 14, 20, 17, 23, 10, 28, 0, 28);
  eye(t, 3, 0, 15, f, '#5a83b4', '#eaaa8e');
  eye(t, 31, 0, 12, f, '#5a83b4', '#eaaa8e');
  for (const [x, x1] of [[-4, 2], [44, 48]]) l('#c87c6c', 2, x, 10, x1, 7);
  const up = f.up ?? 0;
  p('#8f849a', 0, -7 + up, 18, -10 + up, 20, -5 + up, 2, -3 + up);
  p('#8f849a', 30, -10 + up, 44, -8 + up, 44, -3 + up, 31, -5 + up);
  p('#a86058', 33, 11, 42, 10, 48, 16, 46, 23, 38, 26, 30, 23, 29, 16);
  p('#e0907a', 33, 12, 42, 12, 46, 16, 44, 22, 38, 24, 32, 21, 31, 16);
  p('#f8b89c', 36, 11, 42, 12, 46, 16, 42, 19, 35, 17);
  b('#ffe0cc', 39, 12, 4, 3);
  if (f.mouth) {
    p('#6a2030', 9, 35, 39, 34, 34, 41 + f.mouth * 3, 16, 42 + f.mouth * 3);
    b('#fff6ea', 14, 35, 19, 4);
    if (f.mouth > 1) b('#d9605c', 18, 43, 11, 3);
  } else if (f.smile === 2) {
    l('#93383e', 3, 6, 33, 13, 40, 25, 42, 35, 38, 40, 31);
    l('#c87c6c', 2, 2, 30, 4, 34);
  } else if (f.smile) l('#93383e', 3, 9, 36, 18, 40, 30, 39, 39, 34);
  else l('#93383e', 3, 11, 39, 24, 40, 37, 38);
  // Hair that has blown one way for fifty years, and the cap that keeps it there.
  p('#8f849a', -30, -22, -10, -22, -14, -8, -24, 0, -28, 20, -40, 14, -42, -14);
  p('#f6f2ea', -30, -20, -12, -20, -16, -9, -26, -2, -30, 14, -38, 8, -39, -14);
  p('#16243e', -46, -18, -54, -40, -54, -62, -40, -72, 44, -72, 56, -60, 54, -38, 48, -18);
  p('#24406a', -44, -20, -52, -40, -52, -61, -39, -70, 43, -70, 53, -59, 52, -39, 46, -20);
  p('#34537e', -10, -44, -20, -60, -12, -69, 43, -69, 52, -59, 52, -40);
  p('#5a83b4', 14, -58, 20, -68, 44, -68, 51, -59, 50, -46);
  p('#16243e', -47, -36, 0, -40, 52, -38, 50, -18, 0, -21, -46, -15);
  p('#24406a', -45, -34, 0, -38, 51, -36, 49, -30, 0, -32, -45, -27);
  p('#ffd766', -45, -24, 0, -27, 50, -26, 49, -21, 0, -22, -44, -19);
  p('#c98f2c', -45, -21, 0, -24, 49, -23, 49, -21, 0, -22, -44, -19);
  // Its anchor.
  o('#ffd766', 24, -53, 3, 3);
  b('#ffd766', 22, -51, 4, 16);
  b('#ffd766', 17, -48, 14, 3);
  p('#ffd766', 12, -43, 17, -42, 22, -37, 26, -37, 31, -42, 36, -43, 29, -33, 19, -33);
  p('#0e1628', 0, -22, 50, -22, 62, -12, 56, -7, 30, -12, 4, -12);
  p('#34537e', 4, -21, 48, -21, 58, -13, 30, -17);
}
