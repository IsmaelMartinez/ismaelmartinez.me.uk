/** Dinner at Can MacPuig, from the first plate to the last one washed: who sits where, what falls through whom, and what is stood in front of. */
import { armsOf } from './acting';
import { drawChoir } from './choir';
import { candle, dish, feast } from './elders';
import { DINNER, dinner, FERRAN, MORAG, type Guest, type Host } from './hosts';
import { glow, oval, poly, slab, stroke, type Ctx } from './brush';
import { drier, hands, house, once, pendulum } from './inside';
import { letters } from './letters';
import type { LineKey } from './lines/en';
import { CLOCK, crockery, DRESSER, SINK } from './manor';
import { CAST, drawBliss, drawDog, drawPaco, person } from './people';
import { PIXEL } from './pixels';
import { SETTLED } from './places';
import type { Frame } from './render';
import type { Speaker } from './story';
import { picture } from './tones';

/** The table, and who has which side of it. */
const TABLE = { from: 216, to: 600, back: 246, front: 264, hem: 288, foot: 312 } as const;
const AVIA = { x: 404, y: 243, sink: 1178, floor: 300 } as const;
const GHOST = { x: 634, y: 290, sink: 1062 } as const;
const HOUND = { x: 262, y: 338, sink: 1210 } as const;
const ASIDE = 1116;
/** Where he stands to wash, which she has only ever seen from the front. */
export const SCRUBS = { x: 1160, y: 298 } as const;
/** Seconds that the washing takes to look at. */
const WASHES = 3.4;

const WASHING: Partial<Record<LineKey, readonly [number, number]>> = { 'sink.one': [0.5, 0.7], 'sink.two': [0.7, 0.9], 'sink.voice': [0.94, 0.94], 'sink.done': [1, 1] };
/** How far he has got with every dish in the house, or null when he is not at it. */
export function scrubbing(f: Pick<Frame, 'cued' | 'line' | 'still'>): number | null {
  if (f.cued?.name === 'wash') return f.still ? 0.4 : Math.min(0.5, (f.cued.age / WASHES) * 0.5);
  const [from, to] = (f.line && WASHING[f.line.key]) ?? [];
  return from === undefined || to === undefined ? null : f.still ? to : from + (to - from) * Math.min(1, f.line!.age / 3);
}
/** The moment in which nothing in the house dares. */
const HUSH = /^(sink\.(clock|stands|sponge)|war\.(the|there)|tell\.avia\.war|plate\.back)$/;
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

/** The table by itself, and with the cloth on it. */
function table(c: Ctx, bare: boolean): void {
  const { from, to, back, front, hem, foot } = TABLE;
  oval(c, 'rgba(20,10,20,0.34)', (from + to) / 2, foot + 1, (to - from) / 2 + 6, 9);
  for (const x of [from + 26, to - 40]) {
    slab(c, '#24141f', x, front, 16, foot - front);
    slab(c, '#6a3f4a', x + 2, front, 10, foot - front - 2);
    slab(c, '#94606a', x + 2, front, 3, foot - front - 2);
    slab(c, '#24141f', x - 3, foot - 8, 22, 8, 3);
    slab(c, '#6a3f4a', x - 1, foot - 7, 18, 4, 2);
  }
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

/** His place: he has been expected all day. */
function place(c: Ctx): void {
  oval(c, '#a99fb0', 252, 259, 19, 5);
  oval(c, '#ffffff', 252, 257, 19, 5);
  oval(c, '#dcd5e6', 252, 257, 13, 3);
  picture(c, `
    ......w......
    ..w..www..w..
    ..wwwwwwwww..
    w.wwwswwsww.w
    wwwwsswwsswww
    .swwwwwwwwws.
    ..sssssssss..`, { w: '#ffffff', s: '#cfc6dc' }, 239, 244);
  for (const [x, w] of [[226, 2], [276, 2]]) slab(c, '#8f98a4', x, 252, w, 10);
  picture(c, 'S.S S.S SSS .S. .s.', { S: '#d9e2e6', s: '#8f98a4' }, 224, 248);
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
    picture(c, '..hhhhh.. .hhHhhhh. hhHhhhhhh hhhssssh. hsssssss. .sskssks. .ssssssnn .stttttt. ..ttttt..', { h: '#6e4a38', H: '#a87850', s: '#f0c8a0', n: '#ffe2c0', t: '#b8907c', k: '#2a1c2c' }, 1132, 118);
    picture(c, '...hhh... c.hHHh... Cc.hhh... .hhhhhhh. hhHHHhhhh hsssssshh .gkgsgkgh nssssssh. .srrssso. ..ssss...', { h: '#ded6dc', H: '#ffffff', c: '#a4553a', C: '#a4553a', s: '#f3ceb2', n: '#ffe2c8', k: '#2a1c36', g: '#d9a83e', r: '#9c3a48', o: '#ffffff' }, 1206, 116);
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

const HIT = /^scr\.hit\d$/;
const MISS = /^(scr\.(miss\d|pay)|pud\.sit)$/;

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

  function away(ctx: Ctx, f: Frame, t: number, says: (who: Speaker) => boolean): void {
    once(ctx, 'close by', 0, 0, 640, 360, house);
    pendulum(ctx, t);
    const own = (who: Speaker): number => (f.still && f.speaking !== who ? 0 : f.clock);
    person(ctx, 288, 234, CAST.avia, { face: 1, clock: own('avia'), talking: says('avia'), sitting: true, arms: 'hold' });
    // What is behind him shows through, and he gives a little light of his own.
    const drift = 226 + Math.sin(t * 1.2) * 3;
    glow(ctx, 490, drift - 44, 62, '150,226,240');
    ctx.save();
    ctx.globalAlpha = 0.88;
    person(ctx, 490, drift, CAST.ferran, { face: -1, clock: own('ferran'), talking: says('ferran'), sitting: true, arms: 'hold' });
    ctx.restore();
    feast(ctx, t, !!f.story.flags.hat);
    drawDog(ctx, 188, 332, says('dog'), own('dog'));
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
    if (line === 'sink.glass') return 'pours';
    if (line === 'sink.never' || line === 'use.basin') return 'guards';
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
    if (HIT.test(line)) [marks[0], last] = [Number(line.slice(-1)), 0];
    else if (line === 'sink.clock') [marks[0], last] = [4, 0];
    else if (line === 'pud.sit') [marks[1], last] = [2, 1];
    else if (MISS.test(line)) [marks[1], last] = [duel.wrong + 1, 1];
  }

  function draw(ctx: Ctx, f: Frame, t: number, says: (who: Speaker) => boolean): void {
    const s = f.story;
    if (s.away) return away(ctx, f, t, says);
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
    const by = f.paco.x - 768;
    const lean = carries && Math.abs(by) < 110 ? (by > 0 ? -1 : 1) : 0;
    once(ctx, `plant ${lean}`, 700, 110, 140, 190, c => plant(c, lean));

    once(ctx, 'his chair', 156, 176, 60, 140, c => chair(c, 186, 1));
    once(ctx, 'ghost chair', 600, 176, 64, 140, c => chair(c, 638, -1));

    // What has gone through Ferran, on its way or there.
    const eaten = s.count.ferran ?? 0;
    const falls = f.cued?.name === 'eat' && !choir && !f.still ? f.cued.age : null;
    for (let i = 0; i < eaten; i++) {
      if (falls !== null && i === eaten - 1 && falls < 1) continue;
      picture(ctx, dinner(i ? 2 : 3), DINNER, 620 - i * 2, 268 - i * 20 - dinner(i ? 2 : 3).length * 2);
    }

    const ferran = (how: Guest, x: number, y: number, face: 1 | -1, shows = 1) => {
      if (shows <= 0) return;
      const drift = y + (how === 'inside' ? 0 : Math.round(Math.sin(t * 1.2) * 1.5) * PIXEL);
      ctx.save();
      ctx.globalAlpha = shows;
      glow(ctx, x, drift - 46, 44, '150,226,240');
      ctx.globalAlpha = 0.86 * shows;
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
      const how: Guest = falls !== null || line === 'ferran.one' ? 'eats' : eaten ? 'full' : 'waits';
      // Some words he takes under the table, by the shortest way.
      const under = line === 'tell.avia.war' || line === 'war.dont' ? (f.still ? 1 : Math.min(1, age * 1.6)) : 0;
      ferran(under ? 'inside' : how, GHOST.x - under * 84, GHOST.y + under * 34, -1, sink ? 1 - gone / 0.6 : 1);
      if (falls !== null) drops(GHOST.x, 236, 262, falls);
    }

    // Behind the table, and then the table.
    const how = hostess(line, f, sink);
    const looks: 1 | -1 = f.paco.x < AVIA.x ? -1 : 1;
    if (!sink) person(ctx, AVIA.x, AVIA.y, MORAG[how], { face: line?.startsWith('fer') ? 1 : looks, clock: own('avia'), talking: says('avia'), sitting: true });
    once(ctx, washed ? 'bare table' : 'table', 196, 240, 424, 84, c => table(c, washed));
    if (washed) {
      for (const [x, y] of [[262, 256], [300, 260], [470, 254], [540, 258]]) slab(ctx, '#e8c890', x, y, 4, 2);
    } else once(ctx, 'supper', 280, 212, 260, 60, supper);
    if (!carries && !washed) once(ctx, 'his place', 216, 236, 74, 34, place);
    if (!washed) {
      dish(ctx, 576, 256);
      // Steam, which goes by getting smaller.
      for (let i = 0; i < 4; i++) {
        const k = (t * 0.3 + i / 4) % 1;
        const r = 6 * Math.sin(Math.min(1, k * 1.6 + 0.25) * Math.PI * 0.5) * (1 - k);
        if (r > 1) oval(ctx, 'rgba(255,238,220,0.34)', 480 + i * 8 + Math.sin(t * 1.6 + i * 2 + k * 5) * 5, 214 - k * 56, r + 2, r + 1);
      }
    }
    for (const x of [284, 548]) candle(ctx, x, 260, hush ? 0 : t);

    // The kitchen: the drop, the net, and whoever stands for the sink.
    drip(ctx, t, hush);
    if (sink) kitchen(ctx, f, line, age, how, gone, t, says, ferran, own, scrub);

    // The dog, whose eyes go wherever a pocket goes.
    if (line !== 'plate.back') {
      // He goes along after her, and does not get up for it.
      const way = sink ? Math.min(HOUND.sink, HOUND.x + gone * 330) : HOUND.x;
      const hops = sink && way < HOUND.sink;
      const [dx, dy] = [way, (sink ? 346 : HOUND.y) - (hops ? Math.round(Math.abs(Math.sin(gone * 12)) * 5) * PIXEL : 0)];
      const match = sink && !washed;
      const nearHim = Math.abs(f.paco.x - dx) < 130;
      const wants = s.items.includes('pancetta') && !s.flags.given;
      if (s.flags.given && !match) drawBliss(ctx, sink ? HOUND.sink - 28 : dx, dy, own('dog'));
      else {
        const face: 1 | -1 = hops ? 1 : match ? serving(f, line) : f.paco.x < dx ? -1 : 1;
        drawDog(ctx, dx, dy, says('dog'), own('dog'), face, wants ? (nearHim ? 2 : 1) : match ? 1 : 0);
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
      const shows = Math.min(1, Math.max(0, (gone - 0.5) / 0.6));
      const does: Guest = line === 'scr.hit3' ? 'claps' : stands ? 'stands' : washed ? 'full' : 'inside';
      if (!stands) ferran(does, GHOST.sink, 292, sees, shows);
      once(ctx, 'net', 1016, 254, 92, 70, net);
      // Up, and out through the middle of it.
      if (stands) ferran(does, GHOST.sink, 306 - (f.still || line === 'sink.sponge' ? 14 : Math.min(14, age * 20)), sees);
    }

    if (scrub !== null) return washes(ctx, f, line, scrub, t);
    // She has never been known to walk so fast.
    const k = gone * 330;
    const x = AVIA.x + k;
    if (x < AVIA.sink) {
      person(ctx, x, 296, MORAG.waits, { face: 1, clock: f.clock, stride: k * 0.16 });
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
      person(ctx, 1172, 284, MORAG.washes, { face: 1, clock: own('avia') * 1.6, talking: !f.still });
      suds(ctx, t + 3, SINK.x + 46, SINK.y + 16, 50, 12);
      if (!f.still) bubbles(ctx, t, 1186, 216, 6);
      // It is THAT tune.
      for (let i = 0; i < 2; i++) {
        const q = (t * 0.3 + i / 2) % 1;
        if (q > 0.06 && q < 0.92) picture(ctx, '..kk. ..k.k ..k.. kkk.. kkk..', { k: '#33405f' }, 1150 - q * 26 + Math.sin(q * 9) * 6, 196 - q * 60);
      }
    } else {
      // The last one she holds on to the tap for.
      const x = how === 'clings' ? AVIA.sink - 34 : AVIA.sink - (how === 'offers' ? Math.round(Math.min(1, f.still ? 1 : age / 2.4) * 30) * PIXEL : 0);
      person(ctx, x, AVIA.floor, MORAG[how], { face: -1, clock: line && HUSH.test(line) && !says('avia') ? 0 : own('avia'), talking: says('avia') });
      if (how === 'clings') {
        for (const [c, w] of [['#1c1426', 9], ['#3a3048', 5]] as const) stroke(ctx, c, w, x + 8, 258, x + 20, 250, x + 26, 224);
        slab(ctx, '#4a2636', x + 22, 208, 14, 14);
        slab(ctx, '#f3ceb2', x + 24, 210, 10, 10);
        for (const dy of [3, 7]) slab(ctx, '#c08a7c', x + 26, 210 + dy, 8, 1);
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
    if (line === 'sink.voice') {
      ctx.save();
      ctx.translate(284, -10);
      drier(ctx, t);
      ctx.restore();
    }
    person(ctx, ASIDE, 302, line === 'sink.done' ? MORAG.reels : MORAG.waits, { face: 1, clock: f.still ? 0 : f.clock });
    suds(ctx, t, SINK.x + 12, SINK.y + 2, 88, 30);
    // He enjoys it for a while, and then he remembers who he is.
    const act = line === 'sink.one' ? 'explain' : line === 'sink.two' ? 'wince' : line === 'sink.voice' ? 'recoil' : line === 'sink.done' ? 'triumph' : (['explain', 'triumph', 'explain', 'wince'] as const)[Math.floor(age / 0.85) % 4];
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
    has: f => f.story.place === 'house' && !f.story.away && scrubbing(f) !== null,
    front(ctx, f, t) {
      const s = f.story;
      if (s.away || s.place !== 'house') return;
      const { x, y, face, walking, stride } = f.paco;
      if (s.items.includes('plate')) {
        // In both hands, and level, because she is looking.
        const rows = dinner(portion(f));
        const bob = walking ? Math.round(Math.abs(Math.sin(stride)) * 1) * PIXEL : 0;
        const [px, py] = [x + face * 22, y - 42 - bob];
        for (const [c, w] of [['#4a2636', 8], ['#e08f3c', 5]] as const) stroke(ctx, c, w, x + face * 2, y - 56 - bob, x + face * 10, y - 44 - bob);
        picture(ctx, rows, DINNER, px - 18, py - rows.length * 2 + 4);
        for (const dx of [-10, 6]) {
          slab(ctx, '#7a4636', px + dx - 1, py + 1, 10, 7);
          slab(ctx, '#efba93', px + dx + 1, py + 2, 6, 4);
        }
        if (!f.still) for (let i = 0; i < 3; i++) {
          const k = (t * 0.5 + i / 3) % 1;
          if (k < 0.8) slab(ctx, 'rgba(255,244,226,0.55)', px - 8 + i * 8 + Math.round(Math.sin(k * 8 + i)) * 2, py - rows.length * 2 - 2 - k * 18, 2, 4);
        }
      }
      if (f.line?.key === 'sink.pause' || (f.cued?.name === 'drop' && s.flags.washed)) picture(ctx, 'wwwww w...d woood wooOd wooOd .ddd.', { w: '#ffffff', d: '#8fb0ba', o: '#f0b04c', O: '#c9772e' }, x + face * 14 - 5, y - 74);
    },
    over(ctx, f, t) {
      choir = drawChoir(ctx, f, t, choir);
    }
  };
}
