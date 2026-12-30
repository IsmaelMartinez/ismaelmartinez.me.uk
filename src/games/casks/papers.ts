/**
 * The list of promises, held up to the light: Fernando's own drawings of what
 * he has let Paco in for, in crayon, by a man with a crayon in his fist. What
 * has been seen to is ticked off by Paco, who is thorough.
 */
import type { LineKey } from './lines/en';
import { H, W } from './places';
import { oval, poly, slab, stroke, within, words, type Ctx } from './brush';
import type { Story } from './story';
import { mix } from './tones';

const ORDER = ['fish', 'bill', 'nuria', 'caber', 'hat'] as const;
/** Which of them a line is about, or all of them at once, or none if it is about something else. */
export function reading(line: LineKey | null): number | 'all' | null {
  if (line === 'item.list.look') return 'all';
  const of = line?.match(/^(?:promise|kept)\.([a-z]+)/)?.[1];
  const i = ORDER.findIndex(name => name === of);
  return i < 0 ? null : i;
}

/** What has been kept, and what only half: Dolors is to be beaten, but also paid and kissed. */
export const keptOf = (s: Story): (boolean | 'half')[] => [
  s.items.includes('boot'), !!s.flags.bill && ((!!s.flags.paid && !!s.flags.kissed) || 'half'), !!s.flags.fed, !!s.flags.agreed, !!s.flags.hat
];

/** Where the words begin while it is up, which is under it. */
export const CAPTION = { x: W / 2, y: 282 } as const;

const PAPER = '#f6e8c4';
/** The middle of the ground each of them stands on, in units of the sheet. */
const PLACES = [[98, 112], [262, 112], [426, 112], [146, 234], [350, 234]] as const;
type Wax = (color: string) => string;

/** A row of strokes going to and fro, as somebody colours in who is thinking about something else. */
function scrawl(ctx: Ctx, color: string, x: number, y: number, w: number, h: number, gap = 6): void {
  const pts: number[] = [];
  for (let i = 0; i * gap <= w; i++) pts.push(x + i * gap, i % 2 ? y : y + h);
  stroke(ctx, color, 3, ...pts);
}

/** A man, as far as Fernando was concerned: a circle and five lines. */
function man(ctx: Ctx, color: string, x: number, y: number, size = 1): void {
  oval(ctx, color, x, y - 40 * size, 9 * size);
  oval(ctx, PAPER, x, y - 40 * size, 6 * size);
  stroke(ctx, color, 4, x, y - 31 * size, x, y - 14 * size);
  stroke(ctx, color, 4, x - 9 * size, y, x, y - 14 * size, x + 9 * size, y);
}

/** Jaume, and a fish the size of a boat, on a line he will have to talk to. */
function fish(ctx: Ctx, wax: Wax): void {
  const [blue, ink, red, green] = ['#3f86c9', '#4a3a5c', '#d9443f', '#3f9a5f'].map(wax);
  stroke(ctx, blue, 3, -72, 4, -60, 0, -48, 4, -36, 0, -24, 4, -12, 0, 0, 4, 12, 0, 24, 4, 36, 0, 48, 4, 60, 0, 72, 4);
  man(ctx, ink, -52, -8, 0.9);
  stroke(ctx, green, 5, -60, -52, -44, -52);
  stroke(ctx, green, 5, -56, -57, -48, -57);
  stroke(ctx, ink, 4, -52, -32, -36, -40);
  stroke(ctx, ink, 2, -40, -34, -18, -68, -10, -46);
  poly(ctx, blue, -10, -34, 6, -54, 30, -58, 48, -46, 70, -60, 66, -36, 72, -12, 48, -26, 28, -12, 6, -16);
  poly(ctx, wax('#8cc4ee'), -2, -34, 8, -48, 30, -52, 46, -40, 30, -34);
  scrawl(ctx, wax('#2f64a0'), 14, -30, 26, 10);
  oval(ctx, PAPER, 6, -38, 5);
  oval(ctx, ink, 5, -38, 2);
  stroke(ctx, red, 3, -8, -30, 2, -26, 8, -28);
}

/** Dolors, with her arms crossed, and Paco, who only comes up to her counter. */
function dolors(ctx: Ctx, wax: Wax): void {
  const [ink, hair, skin, red, blouse, blue] = ['#4a3a5c', '#e0702c', '#f3b79a', '#d9303c', '#c04a9a', '#3f6fc0'].map(wax);
  man(ctx, ink, -54, 0, 0.8);
  for (const dx of [-8, 8]) oval(ctx, blue, -54 + dx, -7, 8, 7);
  slab(ctx, ink, -58, -34, 3, 4);
  slab(ctx, ink, -52, -34, 3, 4);
  stroke(ctx, ink, 3, -58, -26, -54, -28, -50, -26);
  // As wide as the bar, and in no hurry.
  poly(ctx, blouse, -18, 0, -24, -34, -8, -44, 40, -44, 56, -34, 50, 0);
  scrawl(ctx, wax('#dc82c0'), -14, -14, 60, 12, 6);
  oval(ctx, skin, 16, -58, 15, 14);
  poly(ctx, hair, -2, -58, -6, -72, 2, -86, 16, -92, 30, -86, 38, -72, 34, -58, 28, -68, 4, -68);
  scrawl(ctx, wax('#f29a58'), 4, -86, 24, 12, 5);
  // The eyebrows did not fit on her face.
  stroke(ctx, ink, 4, 0, -68, 13, -61);
  stroke(ctx, ink, 4, 32, -68, 19, -61);
  slab(ctx, ink, 8, -60, 4, 4);
  slab(ctx, ink, 20, -60, 4, 4);
  stroke(ctx, red, 4, 9, -48, 16, -51, 23, -48);
  oval(ctx, wax('#f0b020'), 0, -52, 3);
  oval(ctx, wax('#f0b020'), 32, -52, 3);
  // One arm over the other, with a hand to each.
  stroke(ctx, ink, 12, -20, -34, -14, -20, 34, -26);
  stroke(ctx, skin, 8, -20, -34, -14, -20, 34, -26);
  stroke(ctx, ink, 12, 52, -34, 46, -18, 0, -28);
  stroke(ctx, skin, 8, 52, -34, 46, -18, 0, -28);
  for (const [x, y] of [[34, -28], [0, -30]]) oval(ctx, skin, x, y, 6);
  for (const y of [-33, -29, -25]) slab(ctx, red, -7, y, 4, 2);
}

/** Bread with tomato rubbed into it, which is all the justice there is, and the other half of the tomato. */
function rubbed(ctx: Ctx, wax: Wax): void {
  const [crust, crumb, red, pip, green, gold] = ['#a8602a', '#f6d79a', '#e0483c', '#f7b08c', '#4a9a4a', '#f0b020'].map(wax);
  for (const [x0, y0, x1, y1] of [[-62, -40, -74, -44], [-46, -66, -54, -76], [-16, -76, -18, -88], [16, -74, 22, -86]]) stroke(ctx, gold, 4, x0, y0, x1, y1);
  poly(ctx, crust, -58, -14, -62, -34, -50, -54, -26, -66, 4, -68, 28, -60, 36, -44, 30, -20, 12, -4, -20, 2, -46, 0);
  poly(ctx, crumb, -51, -16, -54, -33, -44, -48, -24, -59, 2, -61, 22, -54, 29, -42, 23, -23, 8, -10, -20, -5, -42, -7);
  poly(ctx, red, -44, -19, -47, -32, -38, -44, -20, -53, 0, -55, 16, -49, 21, -40, 16, -26, 4, -16, -18, -11, -36, -12);
  scrawl(ctx, wax('#c23a33'), -36, -44, 44, 22, 9);
  for (const [x, y] of [[-34, -32], [-20, -44], [-10, -26], [2, -46], [8, -34], [-26, -20]]) slab(ctx, pip, x, y, 4, 4);
  oval(ctx, wax('#b8303a'), 56, -14, 18, 16);
  oval(ctx, red, 55, -16, 16, 13);
  oval(ctx, pip, 55, -16, 10, 8);
  for (const [x, y] of [[48, -18], [55, -22], [60, -14], [52, -12]]) slab(ctx, gold, x, y, 3, 4);
  stroke(ctx, green, 4, 66, -30, 72, -38);
  stroke(ctx, green, 4, 66, -30, 76, -30);
}

/** Hamish, who is mostly shoulders, with a man under his arm like a log. */
function log(ctx: Ctx, wax: Wax): void {
  const [ink, ginger, green, red, skin] = ['#4a3a5c', '#e0702c', '#3f8f5f', '#d9443f', '#f0b08c'].map(wax);
  stroke(ctx, skin, 7, -14, -22, -16, 0);
  stroke(ctx, skin, 7, 12, -22, 14, 0);
  stroke(ctx, ink, 5, -22, 1, -12, 1);
  stroke(ctx, ink, 5, 10, 1, 20, 1);
  poly(ctx, ink, -30, -56, 28, -56, 18, -34, -18, -34);
  poly(ctx, green, -20, -36, 18, -36, 26, -14, -28, -14);
  for (const x of [-14, -2, 10]) stroke(ctx, red, 3, x, -35, x * 1.3, -15);
  stroke(ctx, red, 3, -23, -25, 21, -25);
  oval(ctx, skin, 0, -66, 11);
  scrawl(ctx, ginger, -12, -82, 24, 10, 5);
  scrawl(ctx, ginger, -9, -62, 18, 9, 5);
  slab(ctx, ink, -5, -70, 3, 4);
  slab(ctx, ink, 3, -70, 3, 4);
  // The caber has had time to think.
  stroke(ctx, ink, 5, -50, -44, 48, -48);
  stroke(ctx, ink, 4, 48, -48, 70, -58);
  stroke(ctx, ink, 4, 48, -48, 72, -42);
  stroke(ctx, ink, 4, -38, -45, -44, -28);
  oval(ctx, ink, -60, -44, 11);
  oval(ctx, PAPER, -60, -44, 8);
  slab(ctx, ink, -65, -48, 3, 4);
  slab(ctx, ink, -58, -48, 3, 4);
  stroke(ctx, red, 3, -65, -38, -60, -41, -55, -38);
  stroke(ctx, skin, 6, 26, -52, 30, -40);
}

/** The one place they will never look, with an arrow to it. */
function steeple(ctx: Ctx, wax: Wax): void {
  const [ink, grey, red, blue, gold] = ['#4a3a5c', '#a79ab0', '#d9303c', '#3f6fc0', '#f0b020'].map(wax);
  poly(ctx, grey, -22, 2, -22, -30, 0, -44, 58, -44, 58, 2);
  poly(ctx, PAPER, -16, -2, -16, -28, 2, -38, 52, -38, 52, -2);
  scrawl(ctx, grey, 22, -34, 28, 26, 7);
  poly(ctx, ink, -24, -28, -8, -72, 8, -28);
  poly(ctx, wax('#7a6a8c'), -16, -31, -8, -58, 0, -31);
  slab(ctx, ink, -14, -14, 14, 16, [7, 7, 0, 0]);
  oval(ctx, gold, -8, -22, 4);
  slab(ctx, red, -22, -76, 28, 5, 2);
  slab(ctx, red, -17, -90, 18, 16, 3);
  slab(ctx, blue, -17, -80, 18, 4);
  stroke(ctx, blue, 5, -72, -52, -56, -72, -34, -80);
  poly(ctx, blue, -44, -90, -26, -82, -40, -70);
  for (const x of [-66, -54]) {
    stroke(ctx, ink, 4, x, -22, x, -12);
    slab(ctx, ink, x - 2, -6, 4, 4);
  }
}

const DOODLES = [fish, dolors, rubbed, log, steeple];

/** The sheet across the picture, opened out as many times as it was folded. */
export function drawPromises(ctx: Ctx, s: Story, of: number | 'all', age: number): void {
  slab(ctx, 'rgba(24,12,34,0.72)', 0, 0, W, H);
  const [x, y, w, h] = [58, 10, 524, 266];
  const part = age > 0.24 ? 1 : age > 0.12 ? 0.66 : 0.34;
  within(ctx, 0, 0, W, y + Math.round((h * part) / 2) * 2 + 8, () => {
    ctx.save();
    ctx.translate(x, y);
    // Salt water, a crab and a whole night have been at the edges.
    const edge = [0, 6, 40, 0, 118, 4, 126, 12, 136, 2, 260, 0, 372, 6, 470, 0, w, 8, w - 6, 70, w, 128, w - 10, 140, w, 152, w - 4, 236, w - 30, h, 300, h - 4, 288, h - 14, 276, h - 2, 90, h, 14, h - 10, 0, 180, 6, 96];
    poly(ctx, '#3a2434', ...edge.map((v, i) => (i % 2 ? (v < h / 2 ? v - 2 : v + 4) : v < w / 2 ? v - 2 : v + 4)));
    poly(ctx, PAPER, ...edge);
    // Folded in three one way and in two the other.
    for (const fy of [88, 178]) {
      slab(ctx, '#dcc598', 4, fy, w - 10, 2);
      slab(ctx, '#fffbe6', 4, fy + 2, w - 10, 2);
    }
    slab(ctx, '#dcc598', 260, 4, 2, h - 20);
    slab(ctx, '#fffbe6', 262, 4, 2, h - 20);
    // Where a glass has stood, being signed next to.
    for (const [r, c] of [[24, '#dba868'], [20, PAPER]] as const) oval(ctx, c, 474, 212, r, r * 0.92);
    slab(ctx, PAPER, 486, 188, 14, 10);
    const kept = keptOf(s);
    PLACES.forEach(([dx, dy], i) => {
      const read = of === 'all' || of === i;
      const wax: Wax = c => (read ? c : mix(c, PAPER, 0.62));
      ctx.save();
      ctx.translate(dx, dy);
      if (of === i) {
        // Whatever he is reading out lies in the light.
        poly(ctx, '#ffd96a', -80, -96, 72, -100, 82, -60, 80, 8, 20, 14, -78, 12, -84, -40);
        poly(ctx, '#fff3c0', -76, -92, 68, -96, 78, -60, 76, 4, 20, 10, -74, 8, -80, -40);
      }
      DOODLES[i](ctx, wax);
      words(ctx, `${i + 1}`, -72, -76, 14, wax('#4a3a5c'));
      if (kept[i] === 'half') {
        // Not so fast.
        const [dark, gold] = [wax('#8a4a1c'), wax('#f0a020')];
        for (const [color, wide] of [[dark, 13], [gold, 8]] as const) {
          stroke(ctx, color, wide, 50, -44, 56, -54, 68, -56, 78, -48, 76, -36, 64, -26, 64, -14);
          oval(ctx, color, 64, 0, wide / 2 + 1);
        }
      } else if (kept[i]) {
        const [dark, green] = [wax('#1f5a34'), wax('#37a84c')];
        stroke(ctx, dark, 13, 34, -8, 52, 10, 84, -34);
        stroke(ctx, green, 9, 34, -8, 52, 10, 84, -34);
        stroke(ctx, wax('#8fe08a'), 3, 35, -10, 52, 6, 80, -32);
      }
      ctx.restore();
    });
    ctx.restore();
  });
}
