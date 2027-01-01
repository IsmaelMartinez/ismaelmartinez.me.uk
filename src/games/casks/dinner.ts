/** Dinner at Can MacPuig, from the first plate to the last one washed: who sits where, what falls through whom, and what is stood in front of. */
import { armsOf, type Act } from './acting';
import { drawHat } from './animals';
import { drawChoir } from './choir';
import { candle, dish } from './elders';
import { DINNER, FERRAN, MORAG, type Guest, type Host } from './hosts';
import { drawBait, drawDelivery, drawPat, reaches } from './bait';
import { glow, oval, poly, slab, stroke, within, type Ctx } from './brush';
import { drier, hands, once, pendulum } from './inside';
import { diagram, drawing, mountain } from './helpings';
import { letters } from './letters';
import type { LineKey } from './lines/en';
import { CLOCK, crockery, DRESSER, PEG, SINK } from './manor';
import { AVIA as MORAGS, PACO } from './marks';
import { drawMeantime } from './meantime';
import { drawBliss, drawDog, drawLying, drawPaco, person } from './people';
import { inked, PIXEL } from './pixels';
import { CHAIR, RISES, SAT, seated, SETTLED } from './places';
import { farOff } from './uphill';
import type { Frame } from './render';
import { glassAt } from './still';
import type { Speaker, Story } from './story';
import { picture, steam } from './tones';

/** The table, and who has which side of it. */
const TABLE = { from: 216, to: 600, back: 246, front: 264, hem: 288, foot: 312 } as const;
const AVIA = { x: 404, y: 243, sink: 1178, floor: 300 } as const;
const GHOST = { x: 634, y: 290, sink: 1062 } as const;
const HOUND = { x: 352, y: 340, sink: 1296, door: 70 } as const;
const HIS = CHAIR[0];
/** The top of his head, when there is a table in front of the rest of him. */
export const SITS_AT = 178;
/** Where she comes to, to put something into his hands. */
const HANDS_OVER = 1040;
const ASIDE = 1116;
/** Where he stands to wash, which she has only ever seen from the front. */
export const SCRUBS = { x: 1160, y: 298 } as const;
/** Seconds that the washing takes to look at. */
const WASHES = 3.4;

export const WASHING: Partial<Record<LineKey, readonly [number, number]>> = { 'sink.one': [0.5, 0.9], 'sink.voice': [0.9, 0.96], 'sink.voice2': [0.9, 0.96], 'sink.done': [1, 1] };
/** How far he has got with every dish in the house, or null when he is not at it. */
export function scrubbing(f: Pick<Frame, 'cued' | 'line' | 'still'>): number | null {
  if (f.cued?.name === 'wash') return f.still ? 0.4 : Math.min(0.5, (f.cued.age / WASHES) * 0.5);
  const [from, to] = (f.line && WASHING[f.line.key]) ?? [];
  return from === undefined || to === undefined ? null : f.still ? to : from + (to - from) * Math.min(1, f.line!.age / 3);
}
/** Before anybody has been told to sit: he is on the mat, and the dog has the door. */
const arriving = (s: Story, paco: { x: number }): boolean => s.place === 'house' && paco.x < 214 && !s.count.emptied && !s.items.includes('plate') && !SETTLED(s);
/** Where what the dog says goes, which is never over anybody's face. */
export const dogWords = (s: Story, paco: { x: number }): { x: number; y: number; from?: number; beside?: boolean } =>
  arriving(s, paco) ? { x: HOUND.door + 14, y: 248 } : { x: HOUND.x - 10, y: 302, from: HOUND.x + (s.flags.given ? 62 : 40), beside: true };

/** And hers, when she has crossed the kitchen to put something into his hands. */
export const givesAt = (line: LineKey | null, paco: { x: number }): { x: number; y: number } | null =>
  line === 'sink.cloth' || line === 'sink.icecream' || line === 'sink.glass' ? { x: Math.max(HANDS_OVER, paco.x + 50), y: AVIA.floor - 88 } : null;

/** How far down the table goes under each helping, in the middle of it. */
const SAGS = [0, 1, 2, 3, 5] as const;
const sagAt = (sag: number, x: number): number => Math.round(sag * Math.max(0, 1 - ((x - HIS) / 190) ** 2)) * PIXEL;
/** The moment in which nothing in the house dares. */
const HUSH = /^(sink\.(clock|stands|sponge))$/;
const WAR = /^(war\.|tell\.avia\.war$)/;
const STUCK = /^sink\.(clock|stands|sponge)$/;

/** A chair from the side, its back to the left of it, or to the right. */
function chair(c: Ctx, x: number, way: 1 | -1): void {
  const at = (dx: number, w: number) => (way > 0 ? x + dx : x - dx - w);
  const [ink, dark, wood, lit, red] = ['#24141f', '#4a2a38', '#6a3f4a', '#94606a', '#a83c4a'];
  slab(c, ink, at(-24, 14), 188, 14, 124);
  slab(c, wood, at(-22, 10), 190, 10, 120);
  slab(c, lit, x + (way > 0 ? -22 : 12), 190, 3, 118);
  slab(c, ink, at(-24, 50), 264, 50, 14);
  slab(c, red, at(-20, 44), 264, 44, 6);
  slab(c, '#cf5a5c', at(-20, 44), 264, 44, 2);
  slab(c, dark, at(-22, 46), 270, 46, 6);
  slab(c, ink, at(14, 10), 276, 10, 36);
  slab(c, wood, at(16, 6), 276, 6, 34);
  slab(c, red, at(-12, 6), 200, 6, 56);
  slab(c, '#d9a24c', at(-23, 12), 182, 12, 7);
  slab(c, '#ffe08a', at(-23, 12), 182, 12, 2);
}

/** His, from the front: it has been pulled out for him since breakfast. */
function hisChair(c: Ctx): void {
  const [ink, wood, lit, red] = ['#24141f', '#6a3f4a', '#94606a', '#a83c4a'];
  slab(c, ink, HIS - 30, 184, 60, 80, [10, 10, 0, 0]);
  slab(c, wood, HIS - 28, 186, 56, 78, [8, 8, 0, 0]);
  slab(c, lit, HIS - 28, 192, 3, 72);
  slab(c, red, HIS - 20, 196, 40, 60, [6, 6, 0, 0]);
  slab(c, '#cf5a5c', HIS - 20, 200, 6, 56);
  for (const dx of [-28, -3, 22]) {
    slab(c, '#d9a24c', HIS + dx, 180, 6, 7);
    slab(c, '#ffe08a', HIS + dx, 180, 6, 2);
  }
}

/** The legs of the table. */
function legs(c: Ctx): void {
  const { from, to, front, foot } = TABLE;
  oval(c, 'rgba(20,10,20,0.34)', (from + to) / 2, foot + 1, (to - from) / 2 + 6, 9);
  for (const x of [from + 26, to - 40]) {
    slab(c, '#24141f', x, front, 16, foot - front);
    slab(c, '#6a3f4a', x + 2, front, 10, foot - front - 2);
    slab(c, '#94606a', x + 2, front, 3, foot - front - 2);
    slab(c, '#24141f', x - 3, foot - 8, 22, 8, 3);
    slab(c, '#6a3f4a', x - 1, foot - 7, 18, 4, 2);
  }
}
/** The top of it by itself, and with the cloth on. */
function table(c: Ctx, bare: boolean): void {
  const { from, to, back, front, hem } = TABLE;
  if (bare) {
    // She was married in it as well, and it shows.
    poly(c, '#24141f', from + 6, back - 2, to - 6, back - 2, to + 6, front + 10, from - 6, front + 10);
    poly(c, '#9a6048', from + 8, back, to - 8, back, to + 2, front, from - 2, front);
    for (const [y, x, w] of [[back + 4, 250, 120], [back + 9, 330, 170], [back + 13, 236, 90], [back + 6, 460, 100]]) slab(c, '#7a4638', x, y, w, 2);
    poly(c, '#c48a64', from + 8, back, to - 8, back, to - 7, back + 2, from + 7, back + 2);
    slab(c, '#5f3432', from - 2, front, to - from + 4, 8);
    slab(c, '#c48a64', from - 2, front, to - from + 4, 2);
    return;
  }
  poly(c, '#f3ecdc', from + 10, back, to - 10, back, to + 4, front, from - 4, front);
  poly(c, '#d3c8c6', from + 10, back, to - 10, back, to - 8, back + 2, from + 8, back + 2);
  poly(c, '#d9cec4', from - 4, front, to + 4, front, to, hem, from, hem);
  slab(c, '#fffaf0', from - 4, front, to - from + 8, 2);
  for (let i = 0; i < 9; i++) {
    const x = from + 14 + i * 42 + (i % 3) * 5;
    const wide = 6 + (i % 2) * 4;
    const lean = (i - 4) * 0.7;
    poly(c, '#b5a7ae', x, front + 2, x + 4, front + 2, x + wide + lean, hem, x - 4 + lean, hem);
    poly(c, '#978999', x, front + 4, x + 2, front + 4, x + 2 + lean, hem, x - 4 + lean, hem);
    poly(c, '#efe7da', x + 6, front + 2, x + 10, front + 2, x + wide + 10 + lean, hem, x + wide + lean, hem);
  }
  for (let x = from; x < to - 4; x += 10) {
    slab(c, '#fbf6fb', x, hem, 8, 4);
    slab(c, '#cfc4d6', x + 2, hem + 2, 4, 2);
    slab(c, '#fbf6fb', x + 2, hem + 4, 4, 2);
  }
}

/** The pot, the wine, the bread, and what there is instead of meat. */
function supper(c: Ctx): void {
  dish(c, 392, 258);
  picture(c, `
    ............ggg....
    ............gLg....
    ............gLg....
    ............gGg....
    g..........gLGg....
    gG.........gLGg....
    .GG.......gLgGGg...
    ..GGG....gLgggGg...
    ....GGGGgLrrrrrGg..
    ......GGgrRRRRRrg..
    ........grRRRRRrg..
    .........rrrrrrr...`, { g: '#a9c4c4', G: '#86a3a8', L: '#f3fbf6', r: '#8a2438', R: '#c4485a' }, 300, 238);
  picture(c, `
    ....hhhhhhhh....
    ..hhbbybbybbbb..
    .hbbybbbybbybbb.
    .bbbbybbbybbbbB.
    .bbbbbbbbbbbbBB.
    ..BBBBBBBBBBBB..`, { h: '#ffd894', b: '#dfa050', y: '#ffe9b8', B: '#94582c' }, 432, 250);
  // The famous soup, which has been on since the wedding.
  for (const s of [-1, 1]) stroke(c, '#24202f', 6, 490 + s * 26, 234, 490 + s * 38, 236, 490 + s * 36, 246, 490 + s * 28, 246);
  for (const s of [-1, 1]) stroke(c, '#5b5778', 2, 490 + s * 26, 234, 490 + s * 38, 236, 490 + s * 36, 246, 490 + s * 28, 246);
  poly(c, '#24202f', 460, 230, 520, 230, 522, 244, 514, 256, 502, 260, 478, 260, 466, 256, 458, 244);
  poly(c, '#3a3650', 462, 230, 518, 230, 520, 244, 512, 254, 502, 258, 478, 258, 468, 254, 460, 244);
  poly(c, '#5b5778', 462, 230, 494, 230, 492, 246, 486, 258, 478, 258, 468, 254, 460, 244);
  poly(c, '#8f8cae', 465, 236, 470, 236, 469, 244, 472, 252, 467, 250, 463, 243);
  oval(c, '#24202f', 490, 229, 32, 8);
  oval(c, '#7d799c', 490, 228, 30, 7);
  oval(c, '#24202f', 490, 228, 27, 5);
  oval(c, '#c9742c', 490, 229, 26, 4);
  oval(c, '#eda443', 492, 230, 22, 3);
  // Two of whatever it is are looking back.
  for (const x of [478, 488]) picture(c, 'www wkw', { w: '#fff6dc', k: '#33202c' }, x, 225);
  slab(c, '#5f9a4a', 500, 227, 6, 2);
  slab(c, '#d9532a', 506, 230, 6, 2);
}

/** The table with dinner on it, and as much of a hollow in it as dinner makes. */
function laden(c: Ctx, sag: number): void {
  table(c, false);
  supper(c);
  if (!sag) return;
  const flat = document.createElement('canvas');
  [flat.width, flat.height] = [c.canvas.width, c.canvas.height];
  flat.getContext('2d')!.drawImage(c.canvas, 0, 0);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, flat.width, flat.height);
  // A column at a time.
  for (let x = 0; x < flat.width; x++) c.drawImage(flat, x, 0, 1, flat.height, x, sagAt(sag, LADEN[0] + x * PIXEL) / PIXEL, 1, flat.height);
  c.restore();
}
const LADEN = [196, 210, 424, 110] as const;

/** His place: he has been expected all day. */
function place(c: Ctx): void {
  oval(c, '#a99fb0', HIS, 259, 19, 5);
  oval(c, '#ffffff', HIS, 257, 19, 5);
  oval(c, '#dcd5e6', HIS, 257, 13, 3);
  picture(c, `
    ......w......
    ..w..www..w..
    ..wwwwwwwww..
    w.wwwswwsww.w
    wwwwsswwsswww
    .swwwwwwwwws.
    ..sssssssss..`, { w: '#ffffff', s: '#cfc6dc' }, HIS - 13, 244);
  for (const dx of [-26, 24]) slab(c, '#8f98a4', HIS + dx, 252, 2, 10);
  picture(c, 'S.S S.S SSS .S. .s.', { S: '#d9e2e6', s: '#8f98a4' }, HIS - 28, 248);
}

/** Something fed on soup at every meal since 1960. It leans, when there is a plate about. */
function plant(c: Ctx, lean: number): void {
  const [ink, deep, mid, lit] = ['#1e2a2c', '#2f5a48', '#4a8a58', '#86bf66'];
  const x = 768;
  const bend = (y: number) => lean * ((276 - y) / 110) ** 2 * 26;
  // The stem has a stomach.
  for (let y = 252; y > 160; y -= 2) {
    const w = 6 + Math.max(0, 8 - Math.abs(y - 220) / 3.4);
    const cx = x + bend(y);
    slab(c, ink, cx - w - 2, y, w * 2 + 4, 2);
    slab(c, mid, cx - w, y, w * 2, 2);
    slab(c, lit, cx - w, y, w * 0.7, 2);
    slab(c, deep, cx + w * 0.5, y, w * 0.5, 2);
  }
  // The belt.
  slab(c, '#5a3420', x + bend(222) - 14, 219, 28, 6);
  slab(c, '#a5683f', x + bend(222) - 14, 219, 28, 1);
  slab(c, '#f0c04c', x + bend(222) - 4, 218, 9, 8);
  slab(c, '#5a3420', x + bend(222) - 1, 220, 3, 4);
  const leaf = (lx: number, ly: number, dx: number, dy: number, size: number) => {
    const cx = lx + bend(ly);
    const [u, v] = [-dy, dx];
    const tip = [cx + dx * size, ly + dy * size];
    const side = (k: number, s: number): number[] => [cx + dx * size * k + u * size * s, ly + dy * size * k + v * size * s];
    poly(c, ink, cx - dx * 3, ly - dy * 3, ...side(0.3, 0.5), ...side(0.7, 0.42), tip[0] + dx * 4, tip[1] + dy * 4, ...side(0.7, -0.42), ...side(0.3, -0.5));
    poly(c, mid, cx, ly, ...side(0.32, 0.42), ...side(0.7, 0.34), ...tip, ...side(0.7, -0.34), ...side(0.32, -0.42));
    const up = v * 1 < 0 ? 1 : -1;
    poly(c, lit, cx, ly, ...side(0.32, 0.42 * up), ...side(0.7, 0.34 * up), ...tip);
    for (const k of [0.4, 0.62]) stroke(c, deep, 2, ...side(k, 0.08), ...side(k + 0.12, 0.36));
    stroke(c, deep, 2, cx, ly, tip[0], tip[1]);
  };
  leaf(x, 176, -0.94, 0.3, 34);
  leaf(x, 180, 0.94, 0.34, 32);
  leaf(x, 168, 0.86, -0.5, 36);
  leaf(x, 166, -0.86, -0.5, 36);
  leaf(x, 162, 0.36, -0.93, 34);
  leaf(x, 162, -0.4, -0.9, 30);
  // A face it has not got, and the chin that goes with it.
  oval(c, ink, x + bend(178), 184, 15, 12);
  oval(c, mid, x + bend(178), 183, 13, 10);
  oval(c, lit, x + bend(178) - 3, 179, 8, 5);
  stroke(c, deep, 2, x + bend(178) - 8, 189, x + bend(178), 192, x + bend(178) + 8, 189);
  // A soup tureen for a pot.
  slab(c, ink, x - 26, 246, 52, 6, 2);
  poly(c, ink, x - 24, 250, x + 24, 250, x + 18, 294, x - 18, 294);
  poly(c, '#c9b6c4', x - 22, 252, x + 22, 252, x + 16, 292, x - 16, 292);
  poly(c, '#fbf2f0', x - 22, 252, x - 8, 252, x - 7, 292, x - 16, 292);
  poly(c, '#8f7a94', x + 12, 252, x + 22, 252, x + 16, 292, x + 8, 292);
  slab(c, '#fbf2f0', x - 24, 247, 48, 4, 2);
  slab(c, '#5f7ea4', x - 20, 262, 40, 3);
  slab(c, '#5f7ea4', x - 18, 280, 36, 2);
  slab(c, '#c9742c', x + 4, 250, 5, 10);
}

/** The front door with the dog at it, wider when he has had a look at who it is, and shut again behind them with everything there is. */
function opened(c: Ctx, line: LineKey | null, age: number, still: boolean): void {
  const since = still ? 9 : age;
  const shut = line === 'house.thin' ? Math.min(1, since / 0.35) : line === 'house.paco' || line === 'house.know' ? 1 : 0;
  // Lock after lock after lock.
  if (shut === 1) {
    const n = line === 'house.thin' ? Math.floor((since - 0.4) / 0.13) : 99;
    const at = [[58, 116], [78, 132], [82, 146], [50, 180], [82, 174], [72, 156], [70, 208], [82, 226], [88, 244], [66, 240], [80, 260]][n];
    if (at) for (const [dx, dy] of [[-10, 0], [8, 0], [0, -10], [0, 8]]) slab(c, '#fff0b8', at[0] + dx, at[1] + dy, 4, 4);
    return;
  }
  const wide = Math.round((line === 'house.dog' ? (since < 1 ? 0.5 : Math.min(1, 0.5 + (since - 1) * 1.6)) : line ? 1 : 0.5) * (1 - shut) * 30) * PIXEL;
  // Out there it is still whatever time it was.
  slab(c, '#1a1838', 22, 104, 76, 172);
  slab(c, '#26305e', 22, 104, 76, 90);
  slab(c, '#34487c', 22, 150, 76, 50);
  for (const [x, y] of [[32, 114], [50, 126], [72, 112], [88, 132], [60, 146]]) slab(c, '#dfe6ff', x, y, 2, 2);
  within(c, 22, 104, 76, 172, () => {
    oval(c, '#1f3a46', 88, 204, 46, 26);
    oval(c, '#2a4c50', 24, 216, 48, 26);
    slab(c, '#2a4c50', 22, 222, 76, 54);
    // The way down, and the wall along it.
    poly(c, '#6f6b8c', 22, 276, 74, 276, 60, 246, 42, 228, 44, 212, 38, 212, 34, 230, 38, 248);
    poly(c, '#9a95b4', 22, 276, 30, 276, 44, 248, 38, 230, 40, 212, 38, 212, 34, 230, 38, 248);
    slab(c, '#1a2c3a', 22, 206, 12, 6);
  });
  slab(c, '#33202c', 22, 104, 76, 2);
  // The door itself, coming in towards whoever is looking.
  const to = 98 - Math.max(8, 76 - wide);
  if (wide < 70) {
    const by = Math.round(wide / 5);
    poly(c, '#1a1220', 98, 104, to - 2, 104 + by * 0.2, to - 2, 278 + by, 98, 278);
    poly(c, '#7a3f3c', 98, 106, to, 106 + by * 0.2, to, 276 + by, 98, 276);
    poly(c, '#a8604f', to, 106 + by * 0.2, to + 3, 106, to + 3, 276 + by, to, 276 + by);
    for (const [y, w] of [[120, 0.8], [146, 0.4], [172, 0.5], [206, 0.7], [226, 0.4], [258, 0.6]] as const) {
      slab(c, '#33283f', 98 - (98 - to) * w - 2, y, (98 - to) * w * 0.8, 9);
      slab(c, y === 146 || y === 226 ? '#f0c04c' : '#a9a0bd', 98 - (98 - to) * w, y + 2, Math.max(2, (98 - to) * w * 0.8 - 4), 4);
    }
  }
}

/** A paw on the top of his own head, for comparison. */
function measures(c: Ctx, x: number, y: number, k: number): void {
  if (k < 0) return;
  const up = Math.round((1 - Math.min(1, k * 2.4)) * 12) * PIXEL;
  for (const [color, w] of [['#33202c', 16], ['#a5683f', 12]] as const) stroke(c, color, w, x + 24, y - 40, x + 30, y - 62, x + 16, y - 80 + up);
  for (const [color, w] of [['#33202c', 14], ['#efe2d2', 10]] as const) stroke(c, color, w, x + 16, y - 80 + up, x - 2, y - 88 + up);
  picture(c, '...kkkkkk... .kkwwwwwwkk. kwwWwwWwwwwk kwWWwWWwwwwk kwwkwwkwwwsk .kkkkkkkkkk.', { k: '#33202c', w: '#f4e8da', W: '#ffffff', s: '#cbb8b4' }, x - 22, y - 96 + up);
  if (!up) for (let i = 0; i < 4; i++) slab(c, '#fff0b8', x - 44 - i * 14, y - 84, 8, 2);
}

/** What stands between them for the last round: a small table with a clean conscience. */
function net(c: Ctx): void {
  oval(c, 'rgba(20,10,20,0.34)', 1062, 316, 40, 5);
  slab(c, '#24141f', 1056, 276, 12, 38);
  slab(c, '#6a3f4a', 1058, 276, 6, 36);
  poly(c, '#24141f', 1042, 316, 1056, 306, 1068, 306, 1082, 316);
  oval(c, '#24141f', 1062, 274, 40, 9);
  oval(c, '#94606a', 1062, 272, 38, 7);
  oval(c, '#c48a64', 1060, 270, 34, 5);
  // The cup he has had since the Christmas of '51.
  picture(c, 'wwwww. wwwwdw wwwwdw .wwd.. sssssss', { w: '#fbf7ee', d: '#a99fb0', s: '#d9d0dc' }, 1072, 260);
}

/** How it stands: him on the left, her with her comb on the right, and under each how many it takes. */
function score(ctx: Ctx, [his, hers]: readonly [number, number], fresh: number, last: 0 | 1 | null): void {
  once(ctx, 'house score', 1120, 98, 118, 62, c => {
    slab(c, '#33293c', 1178, 98, 2, 10);
    slab(c, 'rgba(24,10,24,0.4)', 1128, 110, 108, 50);
    slab(c, '#5a3420', 1124, 106, 108, 50);
    slab(c, '#a5683f', 1124, 106, 108, 2);
    slab(c, '#a5683f', 1124, 106, 2, 50);
    slab(c, '#2b3a3c', 1128, 110, 100, 42);
    slab(c, '#1c2830', 1128, 110, 100, 2);
    picture(c, ...PACO, 1132, 118);
    picture(c, ...MORAGS, 1206, 116);
    slab(c, '#8fa39c', 1177, 124, 6, 4);
  });
  const wet = fresh < 0.7;
  const digit = (n: number, x: number, side: 0 | 1) => {
    if (wet && last === side && fresh < 0.12) return;
    letters(ctx, String(n), x, wet && last === side ? 142 : 144, wet && last === side ? '#ffe08a' : '#fffdf0', 3);
  };
  digit(his, 1163, 0);
  digit(hers, 1196, 1);
  for (const [x, all, n] of [[1148, 4, his], [1189, 2, hers]] as const) for (let i = 0; i < all; i++) slab(ctx, i < n ? '#ffe08a' : '#50666a', x + i * 8, 146, 6, 3);
}

/** A pile of them that has begun to think of itself as a tower. */
function pile(ctx: Ctx, x: number, foot: number, n: number, sway: number, clean: boolean): void {
  const dirt = clean ? { h: '#ffffff', w: '#eef4f8', d: '#9fb0c4', b: '#eef4f8' } : { h: '#e8dcc0', w: '#cdb89a', d: '#7a6470', b: '#a86a3a' };
  for (let i = 0; i < n; i++) {
    const lean = Math.round((sway * i * i) / 90 + (i % 3) - 1) * 2;
    picture(ctx, i % 5 === 4 ? '.hhhhhhh.. hwwwwwwwdd hwwbbwwwd. .hwwwwwd.. ..ddddd...' : i % 3 ? '.hhhhhhhhhh. hwwwbbwwwwwd .dddddddddd.' : '..hhhhhhhh.. .hwbwwwwbwd. ..dddddddd..', dirt, x - 12 + lean, foot - (i + 1) * 5);
  }
}

/** Foam, in heaps: the shade of all of it first, and then the light. */
function suds(ctx: Ctx, t: number, x: number, y: number, wide: number, high: number): void {
  const blobs = Array.from({ length: Math.round(wide / 9) }, (_, i) => {
    const k = (i + 0.5) / Math.round(wide / 9);
    const h = Math.sin(k * Math.PI);
    return [x + k * wide, y - h * high * (0.5 + ((i * 7) % 5) / 9) + Math.sin(t * 2 + i) * 1.4, 7 + ((i * 5) % 4)] as const;
  });
  for (const [c, dx, dy, dr] of [['#7f96b8', 0, 2, 2], ['#c9daec', 0, 0, 0], ['#ffffff', -2, -2, -3]] as const) for (const [bx, by, r] of blobs) oval(ctx, c, bx + dx, by + dy, r + dr);
}
function bubbles(ctx: Ctx, t: number, x: number, y: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const k = (t * 0.32 + i / n) % 1;
    const r = 2 + (i % 3) * 2;
    const [bx, by] = [x + ((i * 37) % 90) - 45 + Math.sin(k * 7 + i) * 8, y - k * 120];
    if (k > 0.94) continue;
    oval(ctx, '#8fb4d9', bx, by, r + 1);
    oval(ctx, '#dff0fb', bx, by, r - 1);
    slab(ctx, '#ffffff', bx - r / 2, by - r / 2, 2, 2);
  }
}
/** So clean that it can be heard. */
function glint(ctx: Ctx, x: number, y: number, k: number): void {
  const r = Math.round(Math.max(0, Math.sin(k)) * 4) * 2;
  if (r < 2) return;
  slab(ctx, '#fffbe4', x - r, y, r * 2 + 2, 2);
  slab(ctx, '#fffbe4', x, y - r, 2, r * 2 + 2);
}

/** The room goes down round somebody: everything outside a lozenge of light, in two steps. */
function dim(ctx: Ctx, camera: number, x: number, y: number, wide: number, dark: number): void {
  for (const more of [0, 26]) {
    for (let j = 0; j < 360; j += 4) {
      const k = 1 - Math.abs(j - y) / (170 + more);
      const half = k > 0 ? Math.round((Math.min(1, k * 1.8) * (wide + more)) / 8) * 8 : 0;
      const [l, r] = [Math.max(camera, x - half), Math.min(camera + 640, x + half)];
      if (l > camera) slab(ctx, `rgba(18,8,38,${dark})`, camera, j, l - camera, 4);
      if (r < camera + 640) slab(ctx, `rgba(18,8,38,${dark})`, r, j, camera + 640 - r, 4);
    }
  }
}

/** What he is carrying, once he has been given it, and how much of it there is. */
const portion = (f: Frame): number => (f.story.count.emptied ?? 0) + 1;

const HIT = /^scr\.hit/;
const MISS = /^(scr\.(miss|pay)|pud\.sit$)/;

const CLOTH = 'wwwwwwwwwwwwww wWWWWWWWWWWWWs wwwwwwwwwwwwss wWWWWrrWWWWWWs wwwwrrrrwwwwss wWWWWrrWWWWWWs ssssssssssssss s.s.s.s.s.s.s.';
const LINEN = { w: '#efe7da', W: '#fffaf0', s: '#a99fb0', r: '#c9565c' };
const NOTE = 'kkkkkkkkkkkkkk kbbbbbbbbbbbbk kbWWbbooobWWbk kbWbboOOobbWbk kbWWbbooobWWbk kbbbbbbbbbbbbk kkkkkkkkkkkkkk';
const MONEY = { k: '#3a2838', b: '#d9905a', W: '#fff0d0', o: '#a85a34', O: '#ffd9a0' };
/** When it leaves her hands as something the size of a book, and how long it is about getting to the size that it is. */
const OPENS = 1.5;
export const unfolding = (line: LineKey | null, age: number): boolean => line === 'sink.cloth' && age > OPENS;
/** Lace along an edge of it, with the room showing through. */
function lace(c: Ctx, x: number, y: number, long: number, down: boolean): void {
  for (let i = 0; i < long; i += 16) {
    const [px, py] = down ? [x, y + i + 8] : [x + i + 8, y];
    oval(c, '#b8a6ac', px, py, 9);
    oval(c, '#fffdf6', px, py, 8);
    oval(c, '#7a5468', px + (down ? (x < 320 ? -3 : 3) : 0), py + (down ? 0 : 3), 3);
  }
}
/** Four fingers over the top of it, and a cuff behind them. */
function holds(c: Ctx, x: number, y: number): void {
  slab(c, '#2a1c36', x - 16, y - 14, 34, 12);
  for (let i = 0; i < 4; i++) {
    slab(c, '#8a5a58', x - 15 + i * 8, y - 12, 9, 22, 4);
    slab(c, '#f3ceb2', x - 14 + i * 8, y - 11, 6, 19, 3);
    slab(c, '#ffe6d4', x - 14 + i * 8, y - 10, 2, 10);
  }
}
/** Her good one, which is bigger than anybody expects a tablecloth to be: sideways, sideways again, and then down as far as there is. */
function unfolds(ctx: Ctx, age: number, still: boolean): void {
  if (age < OPENS) return;
  const k = still ? 9 : age - OPENS;
  const folds = k < 0.22 ? 0 : k < 0.44 ? 1 : 2;
  const half = [74, 148, 290][folds];
  const drop = folds < 2 ? 0 : Math.min(1, (k - 0.44) / 0.4);
  // It bounces at the end of it, having some weight.
  const swing = still || drop < 1 ? 0 : Math.round(Math.max(0, 1 - (k - 0.84) * 2) * Math.sin(k * 16) * 4) * 2;
  const [l, r, y] = [320 - half, 320 + half, [196, 144, 92][folds]];
  const foot = Math.round((y + 78 + drop * drop * 172 + swing) / 2) * 2;
  // Whoever is behind it, from the eyes up.
  if (folds === 2) inked(ctx, 'house behind cloth', 0, 500, y, [60, 80, 60, 20], c => {
    // Her bun, with the comb in it, and the rest pulled back as tight as it goes.
    poly(c, '#5e2c30', -22, -62, -14, -70, -8, -66, -12, -50, -20, -50);
    poly(c, '#a4553a', -20, -61, -14, -67, -10, -65, -14, -52, -18, -52);
    poly(c, '#e4dce4', -8, -68, 4, -74, 16, -72, 24, -62, 22, -50, 12, -44, -6, -44, -12, -54);
    poly(c, '#ffffff', -8, -67, 4, -73, 10, -72, -2, -62, -6, -52, -11, -54);
    poly(c, '#a8a0b4', 16, -72, 24, -62, 22, -50, 12, -44, 6, -44, 16, -54);
    stroke(c, '#a8a0b4', 2, 0, -58, 6, -64, 12, -62, 10, -56);
    poly(c, '#ded6dc', -28, -48, -14, -54, 18, -54, 32, -46, 42, -30, 44, -8, 40, 14, -40, 14, -44, -8, -40, -32);
    poly(c, '#ffffff', -28, -47, -14, -53, 0, -53, -18, -42, -30, -26, -34, -6, -42, -8, -39, -32);
    poly(c, '#a8a0b4', 32, -46, 42, -30, 44, -8, 40, 14, 30, 14, 34, -10, 28, -30, 18, -40);
    for (const x of [-10, 6]) stroke(c, '#b9b0c2', 2, x, -34, x + 4, -50);
    // A brow with a lot of evenings in it, and the side of her that the lamp is not on.
    poly(c, '#f3ceb2', -32, 14, -32, -14, -24, -28, -8, -34, 14, -34, 26, -26, 32, -12, 32, 14);
    poly(c, '#ffe6d4', -30, 0, -30, -14, -23, -27, -8, -32, 0, -32, -18, -22, -24, -10, -26, 4);
    poly(c, '#d29c88', 26, -26, 32, -12, 32, 14, 24, 14, 26, -8, 20, -28);
    slab(c, '#d29c88', -8, -24, 18, 2);
    for (const x of [-16, 14]) {
      poly(c, '#8a5a24', x - 14, -14, x - 10, -20, x + 10, -20, x + 14, -14, x + 14, -2, x + 10, 4, x - 10, 4, x - 14, -2);
      poly(c, '#e0a83e', x - 12, -13, x - 9, -18, x + 9, -18, x + 12, -13, x + 12, -3, x + 9, 2, x - 9, 2, x - 12, -3);
      poly(c, '#fff8e8', x - 10, -12, x - 8, -16, x + 8, -16, x + 10, -12, x + 10, -4, x + 8, 0, x - 8, 0, x - 10, -4);
      poly(c, '#d8ccd8', x - 10, -12, x - 8, -16, x + 8, -16, x + 10, -12);
      slab(c, '#2a1c36', x - 4, -12, 8, 10);
      slab(c, '#ffffff', x - 4, -12, 4, 4);
    }
    slab(c, '#8a5a24', -4, -10, 6, 2);
    poly(c, '#8a8098', -28, -22, -10, -26, -8, -22, -26, -18);
    poly(c, '#8a8098', 6, -26, 24, -24, 26, -20, 8, -22);
  });
  slab(ctx, 'rgba(24,10,34,0.34)', l + 8, y + 8, r - l, foot - y + 12);
  lace(ctx, l, y + 8, foot - y - 8, true);
  lace(ctx, r, y + 8, foot - y - 8, true);
  lace(ctx, l, foot, r - l, false);
  slab(ctx, '#f8f1e6', l, y, r - l, foot - y);
  slab(ctx, '#ffffff', l, y, r - l, 3);
  // Three generations of having been put away the same way: a square that stands up beside a square that lies back.
  const down = folds < 2 ? [] : [y + 80, y + 164].filter(at => at < foot - 6);
  for (let i = 0; i < 4 * (folds === 2 ? 2 : 1); i++) {
    const wide = (r - l) / (folds === 2 ? 8 : 4);
    [y, ...down].forEach((top, j) => {
      const low = down[j] ?? foot;
      if ((i + j) % 2) slab(ctx, '#ece0d8', l + i * wide, top + 2, wide, low - top - 2);
      else poly(ctx, '#fffcf4', l + i * wide, low, l + i * wide, top + 2, l + (i + 1) * wide, top + 2);
    });
  }
  for (let i = 1; i < (folds === 2 ? 8 : 4); i++) {
    const x = l + (i * (r - l)) / (folds === 2 ? 8 : 4);
    slab(ctx, '#cbb9b8', x, y + 2, 2, foot - y - 2);
    slab(ctx, '#ffffff', x + 2, y + 2, 2, foot - y - 2);
  }
  for (const at of down) {
    slab(ctx, '#cbb9b8', l, at, r - l, 2);
    slab(ctx, '#ffffff', l, at + 2, r - l, 2);
  }
  // A line of red stitching a hand's breadth in from the edge, by somebody with an evening to spare.
  for (let x = l + 14; x < r - 14; x += 10) slab(ctx, '#d9707a', x, foot - 14, 6, 2);
  for (let j = y + 12; j < foot - 14; j += 10) for (const x of [l + 12, r - 14]) slab(ctx, '#d9707a', x, j, 2, 6);
  for (const x of folds === 2 ? [500 - 74, 500 + 74] : [l + 16, r - 16]) holds(ctx, x, y);
  // She has the two hands. The other end of it is on a peg, as it is when it has been washed.
  if (folds === 2) {
    const x = l + 22;
    poly(ctx, '#3a2430', x - 8, y - 18, x + 8, y - 18, x + 7, y + 16, x - 7, y + 16);
    poly(ctx, '#c98f52', x - 6, y - 16, x - 1, y - 16, x - 1, y + 14, x - 5, y + 14);
    poly(ctx, '#9a6436', x + 1, y - 16, x + 6, y - 16, x + 5, y + 14, x + 1, y + 14);
    poly(ctx, '#f0c68a', x - 6, y - 16, x - 4, y - 16, x - 3, y + 12, x - 5, y + 12);
    slab(ctx, '#d8dce4', x - 7, y - 4, 14, 2);
    slab(ctx, '#6a5a6a', x - 7, y - 2, 14, 2);
  }
  if (drop < 0.7) return;
  // Two hearts, a year, and a stain that is older than anybody.
  for (const hx of [238, 306]) picture(ctx, '.rr.rr. rRrrrrr rrrrrrr .rrrrr. ..rrr.. ...r...', { r: '#c9565c', R: '#f0a0a0' }, hx, y + 104);
  letters(ctx, '1951', 280, y + 154, '#c9565c', 3);
  oval(ctx, '#dcc090', 484, y + 128, 27, 17);
  oval(ctx, '#f8f1e6', 484, y + 127, 22, 13);
}

/** He drinks it, and only then has he time to look at it. */
const DRAINS = 1.3;
export const drains = (f: Frame): Act | null => (f.line?.key === 'sink.pause' ? (!f.still && f.line.age < DRAINS ? 'gulps' : 'inspect') : f.cued?.name === 'drop' && f.story.flags.washed && f.story.place === 'house' && !f.story.away ? 'inspect' : null);
/** The clock in the hall, in a frame of its own: ten past four, as it has been, and then all of the evening at once. */
function catches(ctx: Ctx, age: number, t: number, still: boolean): void {
  const [x, y, w, h] = [472, 92, 146, 196];
  slab(ctx, 'rgba(20,8,30,0.45)', x + 6, y + 8, w, h);
  slab(ctx, '#33202c', x - 4, y - 4, w + 8, h + 8);
  slab(ctx, '#f0c86a', x - 2, y - 2, w + 4, h + 4);
  const goes = still ? 1 : Math.min(1, Math.max(0, age - DRAINS) / 1.9);
  within(ctx, x, y, w, h, () => {
    slab(ctx, '#4a2f5a', x, y, w, h);
    for (let i = 0; i < 6; i++) slab(ctx, '#583a68', x + i * 28, y, 12, h);
    const wood = ['#33182c', '#54303c', '#7c4c50', '#a8686a'];
    slab(ctx, wood[0], x + 14, y + 10, 118, h);
    slab(ctx, wood[2], x + 17, y + 13, 112, h);
    slab(ctx, wood[3], x + 17, y + 13, 112, 4);
    slab(ctx, wood[1], x + 121, y + 17, 8, h);
    slab(ctx, wood[0], x + 40, y + 128, 66, 80);
    const [cx, cy] = [x + 73, y + 69];
    // The part of it that goes, once it does.
    const by = goes > 0 && !still ? Math.round(Math.sin(t * 5) * 9) * 2 : 0;
    stroke(ctx, '#a5702c', 3, cx, y + 126, cx + by, y + 174);
    oval(ctx, '#8a5a2c', cx + by, y + 178, 14);
    oval(ctx, '#f0c04c', cx + by - 1, y + 177, 11);
    slab(ctx, '#fff0b8', cx + by - 6, y + 170, 4, 4);
    slab(ctx, wood[1], x + 17, y + 122, 104, 8);
    for (const [c, r] of [['#6a4420', 50], ['#d39c42', 47], ['#8a5a2c', 42], ['#f6ecd0', 40]] as const) oval(ctx, c, cx, cy, r);
    for (let i = 0; i < 12; i++) {
      const [s, c] = [Math.sin((i * Math.PI) / 6), Math.cos((i * Math.PI) / 6)];
      stroke(ctx, '#6a4048', i % 3 ? 2 : 4, cx + s * 34, cy - c * 34, cx + s * (i % 3 ? 37 : 30), cy - c * (i % 3 ? 37 : 30));
    }
    const minutes = 250 + 917 * goes * goes * (3 - 2 * goes);
    for (const [turn, long, thick] of [[minutes / 720, 18, 5], [minutes / 60, 30, 3]] as const) {
      const a = turn * Math.PI * 2;
      stroke(ctx, '#33182c', thick, cx, cy, cx + Math.sin(a) * long, cy - Math.cos(a) * long);
    }
    oval(ctx, '#d39c42', cx, cy, 4);
  });
}

export interface Manor {
  /** Everybody there and whatever moves, on the far side of Paco. */
  draw(ctx: Ctx, f: Frame, t: number, says: (who: Speaker) => boolean): void;
  /** What he has in his hands, on this side of him. */
  front(ctx: Ctx, f: Frame, t: number): void;
  /** Over everything, on the picture and not in the place: what a dog does to a man. */
  over(ctx: Ctx, f: Frame, t: number): void;
  /** Whether Paco is somewhere in all this already. */
  has(f: Frame): boolean;
}

export function createManor(): Manor {
  /** When she got up to stand in front of the sink, or that she always was there. */
  let left: number | null = null;
  let there: boolean | null = null;
  let marks: [number, number] = [0, 0];
  let last: 0 | 1 | null = null;
  let choir = false;
  /** When he sat down. */
  let down: number | null = null;

  /** He is down behind it as soon as he gets there, a little at a time. */
  const sitsAt = (f: Frame): boolean => seated(f.story, f.paco) && !f.paco.walking && !f.story.away;
  /** On his way in behind it, or out from there. */
  const behindIt = (f: Frame): boolean => (f.cued?.name === 'rise' || f.cued?.name === 'sit') && !f.still && f.paco.x <= CHAIR[0] && f.paco.x > RISES[0] + 34;
  function dines(ctx: Ctx, f: Frame, eats: number | null): void {
    down ??= f.clock;
    const rise = f.still ? 1 : Math.min(1, (f.clock - down) / 0.22);
    const chews = eats !== null && eats < 1.6 && !f.still;
    ctx.save();
    ctx.beginPath();
    ctx.rect(HIS - 80, 100, 160, 152);
    ctx.clip();
    drawPaco(ctx, HIS, SAT + Math.round((1 - rise) * 20) * PIXEL - (chews ? Math.round(Math.abs(Math.sin(eats * 14))) * PIXEL : 0), {
      ...f.paco, face: 1, casks: 0, walking: false, talking: f.paco.talking || chews, sitting: false
    });
    ctx.restore();
  }

  function hostess(line: LineKey | null, f: Frame, sink: boolean): Host {
    const { talk, duel, flags } = f.story;
    const speaks = f.speaking === 'avia';
    if (!sink) {
      if (line?.startsWith('serve.')) return 'serves';
      if (WAR.test(line ?? '') || (speaks && (line === 'house.thin' || line === 'avia.pancetta' || line === 'given.avia'))) return 'leans';
      return speaks && armsOf('avia', f) !== 'down' ? 'ladles' : 'sits';
    }
    if (line === 'sink.sponge') return 'offers';
    if (line === 'sink.cloth' || line === 'sink.icecream') return 'gives';
    if (line === 'sink.rewash') return 'washes';
    if (line === 'sink.glass') return 'pours';
    if (line === 'sink.never' || line === 'use.basin' || line === 'use.basin2') return 'guards';
    if (HIT.test(line ?? '') || line === 'av.granny') return 'reels';
    if (duel.excuse === 'final' || STUCK.test(line ?? '') || line === 'av.final') return 'clings';
    if (talk === 'washing') return speaks ? 'strikes' : 'guards';
    if (MISS.test(line ?? '') || WAR.test(line ?? '')) return 'strikes';
    return flags.washed && !speaks ? 'washes' : 'waits';
  }

  /** What was written down goes up with the line that earns it. */
  function keep(f: Frame, line: LineKey | null): void {
    const { talk, duel } = f.story;
    if (talk === 'washing' && !line) marks = [duel.right, duel.wrong];
    if (!line) return;
    if (HIT.test(line)) [marks[0], last] = [duel.right + 1, 0];
    else if (line === 'sink.clock') [marks[0], last] = [4, 0];
    else if (line === 'pud.sit') [marks[1], last] = [2, 1];
    else if (MISS.test(line)) [marks[1], last] = [duel.wrong + 1, 1];
  }

  function draw(ctx: Ctx, f: Frame, t: number, says: (who: Speaker) => boolean): void {
    const s = f.story;
    if (s.away) return drawMeantime(ctx, f, t, says);
    if (s.flags.pegged) drawHat(ctx, ...PEG, null);
    const line = f.line?.key ?? null;
    const age = f.line?.age ?? 0;
    const own = (who: Speaker): number => (f.still && f.speaking !== who ? 0 : f.clock);
    const hush = HUSH.test(line ?? '');
    const washed = !!s.flags.washed;
    const scrub = scrubbing(f);
    keep(f, line);

    // Up from the table once, and never back to it.
    const sink = SETTLED(s);
    if (sink && there === false) left = f.clock;
    if (!sink) left = null;
    there = sink;
    const gone = left === null ? 9 : f.still ? 9 : f.clock - left;

    // The clock: ten past four till the last plate, and then whatever it really is.
    ctx.save();
    ctx.translate(CLOCK, 56);
    pendulum(ctx, hush ? 0 : t);
    hands(ctx, washed ? 447 + Math.floor(t * 0.5) : 250);
    ctx.restore();
    if (washed) crockery(ctx, 3, 2);

    // A cloud from the chimney of the pot, and the plant having its doubts.
    const carries = s.items.includes('plate');
    if (!sitsAt(f)) down = null;
    const by = f.paco.x - 768;
    const lean = carries && Math.abs(by) < 110 ? (by > 0 ? -1 : 1) : 0;
    const sits = sitsAt(f);
    once(ctx, `plant ${lean}`, 700, 110, 140, 190, c => plant(c, lean));

    // The table goes down with a helping, and a little further before it has made up its mind.
    const emptied = s.count.emptied ?? 0;
    const serves = line?.startsWith('serve.') ?? false;
    const [lands, eats] = [serves ? (f.still ? 9 : age) : 9, line === 'plate.good' ? (f.still ? 9 : age) : null];
    const load = sink || washed ? 0 : serves ? emptied + 1 : carries && sits ? portion(f) : eats !== null && eats < 1.6 ? emptied : 0;
    const sag = Math.max(0, SAGS[Math.min(4, load)] - (serves && lands < 0.5 ? (lands < 0.3 ? 9 : -1) : 0));

    if (arriving(s, f.paco)) opened(ctx, line, age, f.still);
    once(ctx, 'his chair', 236, 176, 80, 90, hisChair);
    once(ctx, 'ghost chair', 600, 176, 64, 140, c => chair(c, 638, -1));

    // What has gone through Ferran is on the chair behind him, more of it every time.
    const eaten = s.count.ferran ?? 0;
    const falls = f.cued?.name === 'eat' && !choir && !f.still ? f.cued.age - 0.45 : null;
    // The first time, nobody sees where it went until we are told.
    const secret = eaten === 1 && (line === 'ferran.one' || (f.cued?.name === 'eat' && !choir));
    const told = line === 'ferran.chair' && !f.still ? Math.max(0, age - 0.3) : null;
    if (eaten && !secret) {
      const [now, before] = [Math.min(4, eaten + 1), eaten > 1 ? eaten : 0];
      const k = falls === null && told === null ? 1 : Math.min(1, Math.max(0, (told ?? falls!) / 0.7));
      if (before && k < 1) mountain(ctx, 652, 268, before);
      if (k > 0.05) mountain(ctx, 652, 268, now, k);
      if (k === 1) for (const [x, y] of [[690, 304], [706, 312], [606, 314]].slice(0, eaten + 1)) picture(ctx, '.Ww. WWwv wvvv', DINNER, x, y);
    }

    const ferran = (how: Guest, x: number, y: number, face: 1 | -1, shows = 1) => {
      if (shows <= 0) return;
      const drift = y + (how === 'inside' ? 0 : Math.round(Math.sin(t * 1.2) * 1.5) * PIXEL);
      ctx.save();
      ctx.globalAlpha = shows;
      glow(ctx, x, drift - 46, 44, '150,226,240');
      // Nor the dresser, for as long as it takes to look at one's hands.
      ctx.globalAlpha = line === 'gap.hands' ? (f.still || (age > 0.9 && age < 4.3) ? 1 : 0.62) : 0.86 * shows;
      person(ctx, x, drift, FERRAN[how], { face, clock: own('ferran'), talking: says('ferran'), sitting: true });
      ctx.restore();
    };
    const drops = (x: number, from: number, to: number, k: number) => {
      for (let i = 0; i < 7; i++) {
        const q = Math.min(1, Math.max(0, k * 1.6 - i * 0.09));
        if (q <= 0 || q >= 1) continue;
        picture(ctx, '.Ww. WWwv wvvv', DINNER, x + ((i * 5) % 11) - 8 + q * 10, from + q * q * (to - from));
      }
    };
    if (!sink || gone < 0.6) {
      const how: Guest = reaches(line, age, f.still) ? 'reaches' : (falls !== null && falls > 0) || line === 'ferran.one' || line === 'ferran.two' ? 'eats' : eaten ? 'full' : 'waits';
      // Some words he takes under the table, by the shortest way.
      const under = line === 'tell.avia.war' || line === 'war.dont' ? (f.still ? 1 : Math.min(1, age * 1.6)) : 0;
      ferran(under ? 'inside' : how, GHOST.x - under * 84, GHOST.y + under * 34, -1, sink ? 1 - gone / 0.6 : 1);
      if (falls !== null && falls > 0 && !secret) drops(GHOST.x, 236, 262, falls);
      if (told) drops(GHOST.x, 236, 262, told);
    }

    // Behind the table, and then the table.
    const how = hostess(line, f, sink);
    const looks: 1 | -1 = f.paco.x < AVIA.x ? -1 : 1;
    if (!sink) person(ctx, AVIA.x, AVIA.y, MORAG[how], { face: line?.startsWith('fer') || farOff(s) ? 1 : looks, clock: own('avia'), talking: says('avia'), sitting: true });
    if (sits) dines(ctx, f, eats);
    else if (behindIt(f)) {
      // Along behind it, with his napkin still in.
      ctx.save();
      ctx.beginPath();
      // The cloth hides what is behind it, and below its edge he is only to be seen beside it.
      ctx.rect(100, 100, 260, TABLE.front - 100);
      ctx.rect(100, TABLE.front, TABLE.from - 100, 342 - TABLE.front);
      ctx.clip();
      drawPaco(ctx, f.paco.x, SAT + Math.round(((CHAIR[1] - SAT) / PIXEL) * Math.min(1, Math.max(0, (236 - f.paco.x) / 36))) * PIXEL, { ...f.paco, walking: true, sitting: false });
      ctx.restore();
    }
    once(ctx, 'legs', 196, 260, 424, 64, legs);
    if (washed) {
      once(ctx, 'bare table', 196, 240, 424, 84, c => table(c, true));
      for (const [x, y] of [[262, 256], [300, 260], [470, 254], [540, 258]]) slab(ctx, '#e8c890', x, y, 4, 2);
    } else {
      once(ctx, `table ${sag}`, ...LADEN, c => laden(c, sag));
      dish(ctx, 576, 256);
      steam(ctx, 492, 214, f.still ? 0.4 : t);
    }
    for (const x of [344, 548]) candle(ctx, x, 260 + sagAt(sag, x), hush ? 0 : t);
    if (!sink && !washed) {
      const foot = 260 + sagAt(sag, HIS);
      const slides = f.cued?.name === 'eat' && !choir ? (f.still ? 9 : f.cued.age / 0.45) : 9;
      if (serves) mountain(ctx, HIS, foot, emptied + 1, Math.min(1, lands / 0.9));
      else if (carries && sits) mountain(ctx, HIS, foot, portion(f));
      else if (eats !== null) mountain(ctx, HIS, foot, emptied, eats < 1.6 ? 0.99 - eats / 1.6 : 0);
      // Along the table, past everybody, to the only one who asked for it.
      else if (slides < 1) mountain(ctx, HIS + (584 - HIS) * slides * slides, 260, emptied);
      else if (!carries) once(ctx, 'his place', 236, 236, 80, 34, place);
      // And there it is in front of him, going down.
      if (line === 'ferran.one' || line === 'ferran.two') mountain(ctx, 584, 260, emptied, f.still ? 0.5 : Math.max(0, 0.99 - age / 2.6));
    }

    // The length of the table, and nothing on it feels him go by.
    if (line === 'ftell.knew' && !sink) drawPat(ctx, [GHOST.x - 10, GHOST.y - 34], [f.paco.x + 16, sits ? 246 : f.paco.y - 54], age, f.still);
    // The kitchen: the drop, the net, and whoever stands for the sink.
    if (!sink && !washed) once(ctx, 'bait', 1130, 194, 56, 52, c => drawBait(c, 1158, SINK.y + 2));
    drip(ctx, t, hush);
    if (line === 'plate.trapdoor') drawDelivery(ctx, age, f.still);
    if (sink) kitchen(ctx, f, line, age, how, gone, t, says, ferran, own, scrub);

    // The dog, whose eyes go wherever a pocket goes.
    if (line !== 'plate.back') {
      // He goes along after her, and does not get up for it.
      const comes = f.cued?.name === 'sit' && !f.still ? Math.min(1, f.cued.age / 0.9) : 1;
      const way = sink ? Math.min(HOUND.sink, HOUND.x + gone * 330) : arriving(s, f.paco) && f.cued?.name !== 'sit' ? HOUND.door : HOUND.door + (HOUND.x - HOUND.door) * comes;
      const hops = (sink && way < HOUND.sink) || (!sink && comes < 1);
      const [dx, dy] = [way, (way === HOUND.door ? 330 : sink ? 344 : HOUND.y) - (hops ? Math.round(Math.abs(Math.sin((sink ? gone : comes) * 12)) * 5) * PIXEL : 0)];
      const match = sink && !washed;
      const nearHim = Math.abs(f.paco.x - dx) < 130;
      const wants = s.items.includes('pancetta') && !s.flags.given;
      const boot = line === 'dog.friend2';
      if (line === 'dog.waits') drawLying(ctx, dx + 20, dy, says('dog'), own('dog'), -1);
      else if (boot) drawLying(ctx, sink ? f.paco.x + 58 : HIS + 66, sink ? f.paco.y + 6 : dy, says('dog'), own('dog'), -1);
      else if (s.flags.given && !match) drawBliss(ctx, dx, dy, own('dog'));
      else {
        const face: 1 | -1 = hops || way === HOUND.door ? 1 : match ? -serving(f, line) as 1 | -1 : f.paco.x < dx ? -1 : 1;
        // At him, at his pocket, and at him.
        const nose = line === 'dog.says' && !f.still ? (age % 3 > 1 && age % 3 < 2 ? 0 : 2) : wants ? (nearHim ? 2 : 1) : match ? 1 : 0;
        if (line === 'serve.4' || line === 'serve.2') measures(ctx, dx, dy, f.still ? 9 : age - 1);
        drawDog(ctx, dx, dy, says('dog'), own('dog'), face, nose);
        // It is out of his hands.
        const k = (t * 0.7) % 1;
        if (wants && nearHim && !f.still && k < 0.8) slab(ctx, '#d9f0f8', dx + face * 32, dy - 42 + (k > 0.4 ? (k - 0.4) * 90 : 0), 2, k > 0.4 ? 4 : 2 + Math.round(k * 5) * 2);
      }
    }

    const war = WAR.test(line ?? '');
    if (war && !sink) {
      // In the war there was hardly any light either.
      dim(ctx, f.camera, (AVIA.x + f.paco.x) / 2, 210, 60 + Math.abs(AVIA.x - f.paco.x) / 2, f.still || age > 0.16 ? (hush ? 0.4 : 0.3) : 0.18);
    } else if (hush && !STUCK.test(line ?? '')) dim(ctx, f.camera, f.paco.x, 250, 80, 0.3);
    else if (sink && (STUCK.test(line ?? '') || war)) dim(ctx, f.camera, STUCK.test(line ?? '') ? 1150 : 1100, 220, line === 'sink.clock' ? 90 : 150, line === 'sink.clock' ? 0.36 : 0.24);
    else if (s.talk === 'washing') dim(ctx, f.camera, 1086, 230, 158, 0.16);
    if (line === 'sink.clock') drop(ctx, 0);
  }

  /** Which way a head goes that is following this. */
  const serving = (f: Frame, line: LineKey | null): 1 | -1 => (f.speaking === 'avia' || /^(av|scr)\./.test(line ?? '') ? 1 : f.speaking === 'paco' || f.story.talk === 'washing' ? -1 : 1);

  function drop(ctx: Ctx, fallen: number): void {
    const [x, y] = [SINK.x + 53, SINK.y - 1 + fallen];
    picture(ctx, '.w. wWb bbb .b.', { w: '#ffffff', W: '#e4f6fb', b: '#7fb8dc' }, x - 2, y);
  }
  function drip(ctx: Ctx, t: number, hush: boolean): void {
    if (hush) return drop(ctx, 0);
    const k = (t * 0.55) % 1;
    if (k < 0.7) slab(ctx, '#a9dcf0', SINK.x + 52, SINK.y, 2, 2 + Math.round(k * 2) * 2);
    else if (k < 0.8) slab(ctx, '#e4f6fb', SINK.x + 48, SINK.y + 3, 10, 1);
  }

  function kitchen(
    ctx: Ctx, f: Frame, line: LineKey | null, age: number, how: Host, gone: number, t: number, says: (who: Speaker) => boolean,
    ferran: (how: Guest, x: number, y: number, face: 1 | -1, shows?: number) => void, own: (who: Speaker) => number, scrub: number | null
  ): void {
    const s = f.story;
    const washed = !!s.flags.washed;
    if (s.talk === 'washing' || HIT.test(line ?? '') || MISS.test(line ?? '') || STUCK.test(line ?? '')) score(ctx, marks, line && (HIT.test(line) || MISS.test(line) || line === 'sink.clock') ? age : 1, last);

    // He prompts from inside the furniture, where nobody would look.
    const prompts = line === 'sink.prompt';
    const sees = serving(f, line);
    if (prompts) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(DRESSER.x + 6, DRESSER.y + 6, DRESSER.w - 12, 122);
      ctx.clip();
      ferran('inside', DRESSER.x + 46, DRESSER.y + 120, -1);
      ctx.restore();
      once(ctx, 'cup shelf', DRESSER.x + 4, DRESSER.y + 74, DRESSER.w - 8, 8, c => {
        slab(c, '#a87060', DRESSER.x + 4, DRESSER.y + 76, DRESSER.w - 8, 3);
        slab(c, '#54343f', DRESSER.x + 4, DRESSER.y + 79, DRESSER.w - 8, 2);
      });
    } else {
      const stands = line === 'sink.stands' || line === 'sink.sponge';
      // Shoulders, for whoever is standing on them.
      const bears = line === 'gap.back' || line === 'gap.holds';
      const shows = Math.min(1, Math.max(0, (gone - 0.5) / 0.6));
      const claps = line === 'scr.hit3';
      const gazes = line === 'gap.hands';
      const does: Guest = claps ? 'claps' : gazes ? 'hands' : stands || bears ? 'stands' : washed ? 'full' : 'inside';
      if (!stands) ferran(does, GHOST.sink, claps ? 276 : gazes ? 278 : bears ? 292 - (f.still || line === 'gap.holds' ? 6 : Math.min(3, Math.floor(age * 6)) * PIXEL) : 292, line?.startsWith('gap.') ? -1 : line === 'sink.ferran' ? (f.paco.x > GHOST.sink ? 1 : -1) : sees, shows);
      // It would be deafening.
      if (claps) for (const [dx, dy, w, h] of [[-34, 226, 10, 2], [-30, 212, 8, 2], [50, 226, 10, 2], [46, 212, 8, 2], [6, 194, 2, 8]]) if (f.still || Math.sin(t * 12) > 0) slab(ctx, '#e4f6fb', GHOST.sink + dx, dy, w, h);
      once(ctx, 'net', 1016, 254, 92, 70, net);
      // Up, and out through the middle of it.
      if (stands) ferran(does, GHOST.sink, 306 - (f.still || line === 'sink.sponge' ? 14 : Math.min(14, age * 20)), sees);
    }

    if (scrub !== null) return washes(ctx, f, line, scrub, t);
    // She has never been known to walk so fast. Her skirt allows no such stride, so her boots are left to three a second.
    const k = gone * 330;
    const x = AVIA.x + k;
    if (x < AVIA.sink) {
      person(ctx, x, 296, MORAG.waits, { face: 1, clock: f.clock, stride: gone * 3 * Math.PI * 2 });
      return;
    }
    if (how === 'washes') {
      suds(ctx, t, SINK.x + 14, SINK.y + 4, 80, 14);
      once(ctx, 'step', 1150, 280, 56, 24, c => {
        slab(c, '#24141f', 1154, 282, 48, 20);
        slab(c, '#a5744a', 1156, 284, 44, 4);
        slab(c, '#7a5238', 1156, 288, 44, 12);
        slab(c, '#24141f', 1168, 290, 20, 12);
      });
      person(ctx, 1172, 284, MORAG.washes, { face: 1, clock: own('avia') * 1.6, talking: says('avia') || !f.still });
      // From one side to the other, and then back, and they were clean to begin with.
      const n = f.still ? 9 : Math.round(9 + Math.sin(t * 0.35) * 8);
      pile(ctx, 1136, SINK.y + 4, n, 0, true);
      pile(ctx, 1226, SINK.y + 4, 18 - n, 0, true);
      // Over her hands, and no nearer to her nose than that.
      suds(ctx, t + 3, SINK.x + 78, SINK.y + 28, 26, 6);
      if (!f.still) bubbles(ctx, t, 1186, 216, 6);
      // It is THAT tune.
      for (let i = 0; i < 2; i++) {
        const q = (t * 0.3 + i / 2) % 1;
        if (q > 0.06 && q < 0.92) picture(ctx, '..kk. ..k.k ..k.. kkk.. kkk..', { k: '#33405f' }, 1150 - q * 26 + Math.sin(q * 9) * 6, 196 - q * 60);
      }
    } else {
      // The last one she holds on to the tap for.
      const hands = givesAt(line, f.paco);
      const near = hands?.x ?? 0;
      const steps = line === 'sink.cloth' && !f.still ? Math.min(1, age / 0.8) : 1;
      if (hands && steps < 1) return person(ctx, 1160 + (near - 1160) * steps, AVIA.floor, MORAG.waits, { face: -1, clock: f.clock, stride: age * 11 });
      const x = hands ? near : how === 'clings' ? AVIA.sink - 34 : AVIA.sink - (how === 'offers' ? Math.round(Math.min(1, f.still ? 1 : age / 2.4) * 30) * PIXEL : 0);
      person(ctx, x, AVIA.floor, MORAG[how], { face: -1, clock: line && HUSH.test(line) && !says('avia') ? 0 : own('avia'), talking: says('avia') });
      const [hx, hy] = [x - 28, AVIA.floor - 34];
      if (line === 'sink.cloth' && !f.still && age < 1.7) picture(ctx, CLOTH, LINEN, hx - 12, hy - 14);
      if (line === 'sink.icecream') {
        const k = f.still ? 1 : Math.min(1, Math.max(0, (age - 1) * 2.5));
        const [tx, ty] = [f.paco.x + 24, f.paco.y - 72];
        picture(ctx, NOTE, MONEY, hx - 10 + (tx - hx) * k, hy - 10 + (ty - hy) * k - Math.sin(k * Math.PI) * 16);
      }
      if (how === 'clings') {
        // Up from the shoulder, straight at the elbow, and four fingers over the top of it.
        poly(ctx, '#1b1228', x + 4, 262, x + 2, 252, x + 14, 246, x + 20, 220, x + 34, 220, x + 28, 254, x + 14, 264);
        poly(ctx, '#30253f', x + 6, 260, x + 6, 254, x + 16, 248, x + 22, 222, x + 32, 222, x + 26, 252, x + 14, 262);
        poly(ctx, '#4b3d5d', x + 6, 254, x + 16, 248, x + 22, 222, x + 26, 222, x + 20, 250, x + 8, 256);
        poly(ctx, '#1b1228', x + 14, 262, x + 24, 250, x + 28, 234, x + 28, 252, x + 16, 262);
        slab(ctx, '#e6dcea', x + 22, 220, 10, 4);
        picture(ctx, '..kkkkk. .kHskSk. kHskSkdk kHsksksk ksssssdk .ksssdk. .kHsdk.. .kHsdk..', { k: '#4a2636', H: '#ffe6cf', s: '#f3ceb2', S: '#f3ceb2', d: '#c08a7c' }, x + 18, 206);
      }
    }
    if (washed) for (const [i, [gx, gy]] of [[1040, 108], [1092, 196], [1168, 224], [992, 92], [1066, 190], [1212, 230], [1018, 96]].entries()) glint(ctx, gx, gy, t * 2.2 + i * 1.9);
  }

  /** Him, at the sink, on purpose. */
  function washes(ctx: Ctx, f: Frame, line: LineKey | null, k: number, t: number): void {
    const ALL = 26;
    const done = Math.round(k * ALL);
    const age = f.cued?.age ?? f.line?.age ?? 0;
    const wobble = f.still ? 0 : Math.sin(t * 2.4) * 5;
    pile(ctx, 1136, SINK.y + 4, ALL - done, wobble, false);
    pile(ctx, 1224, SINK.y + 4, done, -wobble * 0.7, true);
    // From behind the last plate.
    const behind = line === 'sink.voice' || line === 'sink.voice2';
    if (behind) {
      ctx.save();
      ctx.translate(284, -10);
      drier(ctx, t);
      ctx.restore();
    }
    person(ctx, ASIDE, 302, line === 'sink.done' ? MORAG.reels : MORAG.waits, { face: 1, clock: f.still ? 0 : f.clock });
    suds(ctx, t, SINK.x + 12, SINK.y + 2, 88, 30);
    // He enjoys it for a while, and then he remembers who he is.
    const act = line === 'sink.one' ? 'explain' : line === 'sink.voice' || line === 'sink.voice2' ? 'recoil' : line === 'sink.done' ? 'triumph' : (['explain', 'triumph', 'explain', 'wince'] as const)[Math.floor(age / 0.85) % 4];
    const rubs = act === 'explain' && !f.still ? Math.round(Math.sin(t * 16)) * PIXEL : 0;
    const face: 1 | -1 = line === 'sink.done' || line === 'sink.one' ? -1 : 1;
    drawPaco(ctx, SCRUBS.x + rubs, SCRUBS.y, { ...f.paco, face, walking: false, act, was: act, into: 3, held: null, clock: f.still && !f.paco.talking ? 0 : f.clock });
    if (act === 'triumph') picture(ctx, '....hhhhh.... ..hhwwwwwhh.. .hwwbbbbbwwh. .hwbwwwwwbwd. hwbwwwwwwwbwd hwbwwwwwwwbwd hwbwwwwwwwbwd .hwbwwwwwbwd. .hwwbbbbbwwd. ..ddwwwwwdd.. ....ddddd....', { h: '#ffffff', w: '#eef4f8', b: '#7f9cc4', d: '#9fb0c4' }, SCRUBS.x + face * 18 - 12, SCRUBS.y - 122);
    suds(ctx, t + 2, SINK.x + 34, SINK.y + 22, 64, 16);
    for (const [x, y] of [[1146, 298], [1180, 304], [1206, 300]]) suds(ctx, t, x, y, 26, 5);
    if (!f.still) bubbles(ctx, t, 1180, 208, 13);
    for (let i = 0; i < 4; i++) glint(ctx, 1220 + ((i * 7) % 12), SINK.y - 10 - i * 24, done > 5 + i * 5 ? t * 4 + i * 1.7 : 0);
  }

  return {
    draw,
    has: f => f.story.place === 'house' && !f.story.away && (scrubbing(f) !== null || sitsAt(f) || behindIt(f)),
    front(ctx, f) {
      const s = f.story;
      if (s.away || s.place !== 'house') return;
      const { x, y, face, walking, stride } = f.paco;
      if (s.items.includes('plate') && !sitsAt(f)) {
        // In both hands, and level, because she is looking.
        const bob = walking ? Math.round(Math.abs(Math.sin(stride)) * 1) * PIXEL : 0;
        const [px, py] = [x + face * 20, y - 56 - bob];
        for (const [c, w] of [['#4a2636', 8], ['#bd8a36', 5]] as const) stroke(ctx, c, w, x + face * 2, y - 72 - bob, x + face * 10, y - 58 - bob);
        mountain(ctx, px, py, portion(f));
        for (const dx of [-10, 6]) {
          slab(ctx, '#7a4636', px + dx - 1, py + 1, 10, 7);
          slab(ctx, '#efba93', px + dx + 1, py + 2, 6, 4);
        }
      }
      if (f.line?.key === 'sink.cloth' && (f.still || f.line.age > 2.4)) {
        // He is left with it.
        picture(ctx, CLOTH, LINEN, x + face * 16 - 14, y - 76);
        for (const dx of [-8, 8]) slab(ctx, '#efba93', x + face * 16 + dx - 2, y - 62, 6, 4);
      }
      const act = drains(f);
      if (act) {
        const [gx, gy] = glassAt(f, act);
        const full = act === 'gulps' || f.line?.key !== 'sink.pause';
        picture(ctx, act === 'gulps' ? 'wwww. wooOw .wOOd ..wdd' : 'wwwww w...d woood wooOd wooOd .ddd.', { w: '#ffffff', d: '#8fb0ba', o: full ? '#f0b04c' : '#dceef0', O: full ? '#c9772e' : '#c4dce2' }, gx, gy - 2);
      }
    },
    over(ctx, f, t) {
      choir = drawChoir(ctx, f, t, choir);
      const line = f.line?.key ?? null;
      if (line && !f.story.away && drawing(line)) diagram(ctx, 366, 188, line, f.line!.age, t, f.still);
      if (line === 'sink.cloth') unfolds(ctx, f.line!.age, f.still);
      if (line === 'sink.pause') catches(ctx, f.line!.age, t, f.still);
    }
  };
}
