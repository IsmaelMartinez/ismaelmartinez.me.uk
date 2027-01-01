/** Twenty minutes in the harbour's telephone box, while everybody up at the bridge waits: a picture that goes with one line. */
import { at, oval, poly, slab, stroke, under, within, words, type Ctx } from './brush';
import { figure } from './figure';
import { FLEECE } from './flock';
import { person } from './people';
import { PIXEL, stamp } from './pixels';
import { signed } from './signs';
import { FOLDED } from './trolls';

/** How long he is seen running before it. */
export const AWAY = 2.4;
/** Which part of the harbour is behind it, by its left edge. */
export const BEHIND = 760;
/** The box in the picture, in pixels: its left side, its top, how wide it is and where it stands. */
const BOX = { x: 74, y: 42, w: 84, foot: 164 } as const;

function clockFace(ctx: Ctx, x: number, y: number, age: number): void {
  slab(ctx, '#1f3a36', x - 2, y + 10, 5, 92);
  slab(ctx, '#3f7a68', x - 1, y + 10, 1, 92);
  slab(ctx, '#1f3a36', x - 6, y + 98, 13, 5);
  slab(ctx, '#3f7a68', x - 5, y + 98, 11, 1);
  slab(ctx, '#2f5f54', x - 4, y + 12, 9, 2);
  oval(ctx, '#1f2a30', x + 0.5, y + 0.5, 15);
  oval(ctx, '#3f7a68', x + 0.5, y + 0.5, 14);
  oval(ctx, '#d8ccb8', x + 0.5, y + 0.5, 12);
  oval(ctx, '#fffaea', x, y, 11);
  for (let i = 0; i < 12; i++) slab(ctx, '#7a6a72', x + Math.round(Math.sin((i * Math.PI) / 6) * 9.4), y - Math.round(Math.cos((i * Math.PI) / 6) * 9.4), 1, 1);
  // Twenty minutes, in what it takes to look at it.
  const minutes = Math.min(20, age * 6);
  const hand = (turn: number, long: number, color: string, w: number) => stroke(ctx, color, w, x + 0.5, y + 0.5, x + 0.5 + Math.sin(turn) * long, y + 0.5 - Math.cos(turn) * long);
  hand(((4 + minutes / 60) * Math.PI) / 6, 5, '#2a2036', 2);
  hand((minutes * Math.PI) / 30, 9, '#b23f3c', 1);
}

export function drawCall(ctx: Ctx, age: number, clock: number, still: boolean): void {
  const { x, y, w, foot } = BOX;
  const t = still ? 0 : clock;
  at(ctx, 0, 0, PIXEL, () => {
    clockFace(ctx, 252, 62, still ? 9 : age);
    oval(ctx, 'rgba(38,26,52,0.3)', x + w / 2 + 8, foot + 1, w / 2 + 12, 5);
    // The back of the box, with a light on in it.
    slab(ctx, '#3a1420', x - 1, y - 1, w + 2, foot - y + 2, [10, 10, 0, 0]);
    slab(ctx, '#c8383c', x, y, w, foot - y, [9, 9, 0, 0]);
    slab(ctx, '#f0675e', x + 6, y, w - 22, 1);
    slab(ctx, '#e4d6a8', x + 9, y + 21, w - 18, foot - y - 27);
    slab(ctx, '#f6ecc6', x + 9, y + 21, 26, foot - y - 27);
    slab(ctx, '#b8a888', x + w - 20, y + 21, 11, foot - y - 27);
    slab(ctx, '#2f2a3a', x + w - 24, y + 30, 14, 24);
    slab(ctx, '#66717f', x + w - 24, y + 30, 2, 22);
  });
  // All of him that there is room for.
  const combed = still || age > 3.2;
  const p = figure(FOLDED[combed ? 1 : 0], { face: 1, clock: t, talking: !still });
  within(ctx, (x + 9) * PIXEL, 0, (w - 18) * PIXEL, (foot - 6) * PIXEL, () => stamp(ctx, p.canvas, (x + w / 2) * PIXEL, (foot - 7) * PIXEL, p.ox, p.oy));
  at(ctx, 0, 0, PIXEL, () => {
    // The glass, and what he has breathed on it.
    const [gx, gy, gw, gh] = [x + 9, y + 21, w - 18, foot - y - 27];
    const breath = 5 + Math.sin(t * 2.4) * 1.5;
    oval(ctx, 'rgba(240,250,250,0.55)', gx + 4, gy + 27, breath * 0.8, breath);
    for (const [px, py, h] of [[26, 57, 16], [44, 10, 14], [12, 79, 12]]) poly(ctx, 'rgba(236,250,250,0.34)', gx + px + 2, gy + py + 1, gx + px + 12, gy + py + 1, gx + px + 2, gy + py + h);
    const bar = (bx: number, by: number, bw: number, bh: number) => {
      slab(ctx, '#7a1f2c', bx, by, bw, bh);
      slab(ctx, '#d8474a', bx, by, bw > bh ? bw : 1, bw > bh ? 1 : bh);
    };
    for (const k of [7, gw - 9]) bar(gx + k, gy, 2, gh);
    for (const k of [9, 34, 56, 77]) bar(gx, gy + k, gw, 2);
    // The frame round it, lit on the one side.
    slab(ctx, '#f0675e', x + 1, y + 20, 1, foot - y - 22);
    slab(ctx, '#7a1f2c', gx - 1, gy - 1, 1, gh + 2);
    slab(ctx, '#7a1f2c', gx - 1, gy - 1, gw + 2, 1);
    slab(ctx, '#e85a56', gx + gw, gy - 1, 1, gh + 2);
    slab(ctx, '#9a2734', x + w - 6, y + 10, 6, foot - y - 12);
    slab(ctx, '#5e1626', x - 3, foot - 4, w + 6, 5);
    slab(ctx, '#a83440', x - 3, foot - 4, w + 6, 1);
    // What it says on it.
    slab(ctx, '#3a1420', x - 4, y + 5, w + 8, 14);
    slab(ctx, '#d8474a', x - 3, y + 6, w + 6, 12);
    slab(ctx, '#fff6dc', x + 10, y + 7, w - 20, 10);
    slab(ctx, '#d8c8a4', x + 10, y + 16, w - 20, 1);
    words(ctx, signed('phone'), x + w / 2, y + 15, 9, '#33303a');
  });
  // The queue. The second one has somebody waiting for it, and the third has brought nothing to read.
  const step = still ? 0 : t;
  person(ctx, 380, 326, FLEECE.stands, { face: -1, clock: step, talking: !still && t % 3 < 0.5 });
  person(ctx, 460, 336, FLEECE.looksUp, { face: 1, clock: step + 1 });
  person(ctx, 566, 328, FLEECE.lies, { face: -1, clock: step + 2, sitting: true });
  under(ctx, 566, 328, 22);
  // Its foot, on the stones, for the third time this minute.
  if (!still && t % 0.8 < 0.15) for (const [dx, dy] of [[-22, -4], [-28, -10], [-14, -8]]) slab(ctx, '#fff6dc', 380 + dx, 326 + dy, 4, 2);
}
