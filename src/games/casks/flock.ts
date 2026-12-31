/** Sheep that have come by air, and the cow, who has gone home. */
import { BACK, COW, COW_PAINT, GINGER, HOOF, HORN, HORN_TIP, JAW, LOCKS, lock, RUST, shape } from './animals';
import { figure, ramp, rgb, Sheet, type Look, type Moment, type Paint, type Picture } from './figure';
import { slab, under, words, type Ctx } from './brush';
import { stamp } from './pixels';
import { draw, rowsOf } from './puppet';

const WOOL = [rgb('#fffaec'), rgb('#e2d8da'), rgb('#aea0b4')] as const;
const FACE = ramp('#5b5468', '#3f3850');
const WHITE = rgb('#fffdf6');

export type Fleece = 'stands' | 'looksUp' | 'lies' | 'spread';

/** One of them, from the side: a cloud with a face at one end. */
export function sheep(m: Moment, how: Fleece): Picture {
  const sheet = new Sheet(m.face, 48, 44);
  const low = how === 'lies' ? 5 : 0;
  const step = m.phase === null ? 0 : Math.sin((m.phase / 8) * Math.PI);
  const leg = (x: number, near: boolean, way: number) => {
    const out = how === 'spread' ? Math.sign(x) * 3 : way * 3;
    sheet.limb(2, near ? FACE : ramp('#3f3850'), x, -7, x + out, -1);
  };
  if (!low) for (const x of [-6, 6]) leg(x + 1, false, -step);
  const top = -m.breath;
  sheet.next();
  const lumps = [[-8, -9, 4.4], [-5, -13, 4.6], [1, -14, 4.8], [6, -11, 4.6], [0, -9, 6], [-5, -7, 4], [6, -7, 4]] as const;
  for (let y = -20; y < -2; y++) {
    for (let x = -14; x < 14; x++) {
      let best = 9;
      let shade: Paint = WOOL[1];
      for (const [cx, cy, r] of lumps) {
        const d = Math.hypot(x - cx, y - cy) / r;
        if (d >= best || d > 1) continue;
        best = d;
        const k = (x - cx) / r + ((y - cy) / r) * 1.4;
        shade = k < -0.7 ? WOOL[0] : k > 0.75 ? WOOL[2] : y > -6 ? WOOL[2] : WOOL[1];
      }
      if (best < 1) sheet.dot(x, y + low + top, shade);
    }
  }
  if (!low) for (const x of [-7, 5]) leg(x, true, step);
  // A face like a boot with an opinion.
  const up = how === 'looksUp' ? -2 : how === 'lies' ? 3 : 0;
  const [hx, hy] = [8, -17 + low + top + up];
  sheet.next();
  sheet.box(hx, hy, 6, 8, FACE);
  sheet.box(hx + 6, hy + 2 + (how === 'looksUp' ? -1 : 0), 3, 5, FACE);
  sheet.box(hx - 4, hy + 2 + (m.blink ? 1 : 0), 4, 2, FACE[0]);
  sheet.next();
  sheet.box(hx - 1, hy - 3, 6, 3, WOOL[0]);
  sheet.box(hx + 3, hy - 2, 2, 2, WOOL[1]);
  if (how === 'lies' || m.blink) sheet.box(hx + 3, hy + 3, 3, 1, FACE[2]);
  else {
    sheet.box(hx + 3, hy + 1, 3, 3, WHITE);
    sheet.dot(hx + 5, hy + (how === 'looksUp' ? 1 : 2), FACE[2]);
  }
  if (m.mouth) sheet.box(hx + 5, hy + 7, 4, m.mouth, rgb('#c9565c'));
  return sheet.finish();
}
const looksLike = (how: Fleece): Look => ({ own: (m: Moment) => sheep(m, how), tall: 0.6, wide: 1.4 });
export const FLEECE: Record<Fleece, Look> = { stands: looksLike('stands'), looksUp: looksLike('looksUp'), lies: looksLike('lies'), spread: looksLike('spread') };

/** One of them with a number, and no idea what it is out of. */
export function judge(ctx: Ctx, x: number, y: number, mark: string | null, face: 1 | -1, clock: number, talking = false): void {
  if (mark !== null) {
    const cx = x + face * 24;
    slab(ctx, '#4a3238', cx - 1, y - 50, 4, 30);
    // A ten wants a wider card, and they have only the one.
    const half = mark.length > 1 ? 18 : 10;
    slab(ctx, '#2a2036', cx - half - 2, y - 70, half * 2 + 4, 26);
    slab(ctx, '#fffaea', cx - half, y - 68, half * 2, 22);
    slab(ctx, '#d8c8c4', cx - half, y - 48, half * 2, 2);
    words(ctx, mark, cx, y - 50, 12, '#b23f3c');
  }
  const p = figure(mark === null ? FLEECE.looksUp : FLEECE.stands, { face, clock, talking });
  under(ctx, x, y, 22);
  stamp(ctx, p.canvas, x, y, p.ox, p.oy);
}

/** Her sunglasses, put up for something that has to be seen properly. */
const PEERING = rowsOf(COW).map((row, j, all) => {
  const plain = (r: string) => r.replace(/[Xx]/g, 'G');
  if (j >= 4 && j <= 8) return [...plain(row)].map((c, i) => (/[Xx]/.test(all[j + 5][i] ?? '') ? all[j + 5][i] : c)).join('');
  if (j < 9 || j > 13) return plain(row);
  const eyes = ['.....................', '...EEEE.....EEEE.....', '...EKKE.....EKKE.....', '...EKKE.....EKKE.....', '.....................'][j - 9];
  return [...plain(row)].map((c, i) => (c !== '.' && 'EK'.includes(eyes[i] ?? '.') ? eyes[i] : c)).join('');
});

/** At home, with her feet up, a cup of something and the sun where she had it put. */
function lounging(m: Moment, peers = false): Picture {
  const sheet = new Sheet(m.face, 112, 96);
  const wood = ramp('#c99a5e', '#8a5a3e');
  const cloth = [ramp('#fbf0d6', '#dcc8bc'), ramp('#4f9dab', '#33708c')];
  // The chair: two sticks one way, two the other, and a man at the shop who showed her once.
  sheet.limb(3, wood, 36, -47, 2, 0);
  sheet.limb(3, wood, -4, -14, 26, 0);
  sheet.next();
  for (let i = 0; i < 60; i++) {
    const k = i / 59;
    const [x, y] = [36 - k * 40, -47 + k * 33 + Math.sin(k * Math.PI) * 9];
    for (let j = 0; j < 7; j++) sheet.dot(x, y + j, cloth[Math.floor(i / 6) % 2][j < 2 ? 0 : j > 4 ? 2 : 1]);
  }
  // A stool, for the feet.
  sheet.limb(2, wood, -36, -8, -38, 0);
  sheet.limb(2, wood, -26, -8, -24, 0);
  sheet.next();
  sheet.box(-40, -11, 18, 4, wood);
  // Her tail, over the side.
  sheet.limb(3, RUST, 20, -15, 28, -12, 29 + m.lift, -7);
  lock(sheet, RUST, 27 + m.lift, -8, 8, m.lift, 5);
  sheet.limb(8, RUST, 10, -16, -8, -18, -26, -14);
  sheet.next();
  shape(sheet, GINGER[1], 2, -12, -2, -20, 4, -32, 12, -40, 24, -40, 28, -30, 24, -17, 14, -11);
  shape(sheet, GINGER[2], 4, -12, 14, -18, 26, -28, 24, -17, 14, -11);
  for (const [x, y, long, lean] of [[2, -28, 13, -2], [7, -31, 15, -2], [12, -30, 15, -1], [17, -31, 14, 1], [22, -33, 13, 2]]) {
    lock(sheet, y % 2 ? LOCKS : BACK, x, y - m.breath, long, lean, 6);
    sheet.join();
  }
  sheet.limb(8, GINGER, 8, -14, -10, -16, -28, -14);
  for (const [x, y] of [[-31, -18], [-34, -21]]) {
    sheet.next();
    sheet.box(x - 3, y, 5, 7, HOOF);
  }
  // The cup, saucer and all.
  const cup = m.talking ? -26 - m.lift : -28 + m.breath;
  sheet.limb(6, GINGER, 6, -29, -4, -20, -14, cup + 5);
  sheet.next();
  sheet.box(-18, cup + 4, 5, 4, HOOF);
  sheet.next();
  sheet.box(-22, cup + 2, 13, 2, ramp('#ffffff', '#c9c2d2'));
  sheet.box(-19, cup - 4, 8, 6, ramp('#ffffff', '#c9c2d2'));
  sheet.box(-19, cup - 2, 8, 1, rgb('#d9443f'));
  sheet.box(-21, cup - 3, 2, 3, rgb('#c9c2d2'));
  // And her head, against the back of it.
  const [hx, top] = [0, -62 - m.breath];
  for (const s of [-1, 1]) {
    const x = (dx: number) => hx + 12 + s * dx;
    sheet.limb(4, HORN, x(8), top + 7, x(15), top + 7);
    sheet.limb(3, HORN, x(15), top + 7, x(20), top + 4, x(22), top);
    sheet.join();
    sheet.limb(2, HORN_TIP, x(22), top - 1, x(23), top - 4);
    sheet.join();
  }
  sheet.next();
  shape(sheet, GINGER, hx + 1, top + 9, hx - 8, top + 11, hx - 9, top + 14, hx - 5, top + 16, hx + 1, top + 14);
  sheet.next();
  shape(sheet, RUST, hx + 23, top + 9, hx + 31, top + 11, hx + 33, top + 14, hx + 29, top + 16, hx + 23, top + 14);
  const rows = peers ? PEERING : rowsOf(COW);
  draw(sheet, COW_PAINT, rowsOf(JAW[m.mouth]), hx, top + rows.length);
  sheet.join();
  draw(sheet, COW_PAINT, rows, hx, top);
  return sheet.finish();
}
const LOUNGING: Look = { own: m => lounging(m), tall: 1 };
const PEERS: Look = { own: m => lounging(m, true), tall: 1 };

export function drawCowHome(ctx: Ctx, x: number, y: number, talking: boolean, clock: number, peers = false): void {
  under(ctx, x - 6, y, 66);
  const p = figure(peers ? PEERS : LOUNGING, { face: 1, clock, talking });
  stamp(ctx, p.canvas, x, y, p.ox, p.oy);
}
