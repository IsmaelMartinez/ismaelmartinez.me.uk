/** Three questions about a piece of pancetta, in the dark, with the whole family singing. */
import { candle } from './elders';
import { glow, oval, poly, slab, stroke, type Ctx } from './brush';
import { rgb } from './figure';
import { DINNER, dinner } from './hosts';
import { FACE, FACE_PAINT, frame, KIN } from './inside';
import type { LineKey } from './lines/en';
import { drawDog, drawPaco } from './people';
import { rowsOf, type Drawing } from './puppet';
import type { Frame } from './render';
import type { Speaker } from './story';
import type { Act } from './acting';
import { picture } from './tones';

const [HIM, HOUND, FLOOR] = [236, 412, 334];
const SAID = /^(ask\.sure|sure\.|given\.(bye|gone|taste|dog)$)/;

/** Whether the room has gone. What comes in the middle of it goes by what it was a moment ago. */
export function choral(f: Pick<Frame, 'story' | 'line' | 'cued'>, was = false): boolean {
  const { story: s, line, cued } = f;
  if (s.place !== 'house' || s.away) return false;
  if (line) return SAID.test(line.key);
  return cued?.name === 'choir' || !!s.talk?.startsWith('sure') || (was && !!cued) || cued?.name === 'pancetta';
}
/** Where words go in there, on the picture: under the family and over the two it is about. */
export function choirMouth(who: Speaker): { x: number; y: number } {
  return who === 'paco' ? { x: HIM, y: FLOOR - 98 } : who === 'dog' ? { x: HOUND - 10, y: FLOOR - 92 } : { x: 320, y: 60 };
}

/** The one from the back of the photograph is not in the family, as far as anybody knows. */
const PIPES_PAINT = { k: '#2a1c2c', t: '#8a5a48', R: '#b03a48', G: '#3f7a5a' };
/** How many rows of their picture are a hat, which for tonight is another one. */
const HATS = [2, 0, 3, 0] as const;

const OPEN = ['..dmmmmmmmd..', '..ddMMMMMdd..', '..ddMRRRMdd..', '...ddMMMdd...', '....dssd.....'];

function singer(ctx: Ctx, i: number, x: number, y: number, sings: boolean, framed = true): void {
  const whole = () => {
    if (framed) {
      slab(ctx, '#4a2f46', x, y, 54, 64);
      slab(ctx, '#6d4a5e', x + 6, y + 6, 20, 36);
      slab(ctx, '#5a3c52', x + 26, y + 6, 10, 28);
    }
    const [left, top] = [x + 14, y + 20];
    const rows = rowsOf(FACE);
    if (sings) rows.splice(9, 4, ...OPEN);
    // Every eye is on the ceiling, as in church.
    picture(ctx, rows, { ...FACE_PAINT, M: '#33101f' }, left, top);
    for (const ex of [3, 7]) slab(ctx, '#2a1c2c', left + (ex + 0.5) * 2, top + 8, 4, 2);
    if (i === 4) {
      slab(ctx, '#8a7058', x + 6, y + 50, 42, 14);
      return;
    }
    const { over, at: [dx, dy], paint } = KIN[i];
    const lines = rowsOf(over).map((row, j) => (j < HATS[i] ? '.'.repeat(row.length) : row));
    picture(ctx, lines, paint, left + dx * 2, top + dy * 2);
  };
  if (framed) frame(ctx, x, y, 54, 64, whole);
  else whole();
}

/* What each of them has on his head for it, or hers, and it is not always a hat. */
const LIDS: readonly (readonly [rows: string, paint: Record<string, string>])[] = [
  ['....r....y....r.... ...yry..yry..yry... ..yyyyyyyyyyyyyyy.. ..YrYYrYYrYYrYYrY.. ..YYYYYYYYYYYYYYY..', { y: '#ffdf80', Y: '#c98a2e', r: '#e0524a' }],
  ['.....kkkkkkkkk..... ....kKKKkkkkkkk.... ....kKKkkkkkkkk.... ....kKkkkkkkkkk.... ....rrrrrrrrrrr.... ....RRRRRRRRRRR.... .KKKkkkkkkkkkkkkkk. ..kkkkkkkkkkkkkkk..', { k: '#33283e', K: '#7a6a88', r: '#c9453d', R: '#8a2a34' }],
  ['....bbbbbbbbbbb.... ..bBBBBbbbbbbbbbb.. ..bBBbbbbyybbbbbb.. ...bbbbbyyyybbbb... ...yyyyyyyyyyyyy... ....kkkkkkkkkkkkkk. .......KKKKKKKKKkk.', { b: '#35507f', B: '#6a8cb8', y: '#ffd96a', k: '#241c30', K: '#4a4258' }],
  ['.......ww.......... ......wwww......... ....ssRssRss....... ...sRssRssRss...... ..sRssRssRssRss.... ..RssRssRssRssRs... ..wwwwwwwwwwwwww... ..WWWWWWWWWWWWWW...', { w: '#fffaf0', W: '#cfc5d0', s: '#8fb0cc', R: '#d9707a' }],
  ['...k....k....k..... ...t....t....t..... ...tt...t...tt..... ...kRRRkRRRkRR..... ..RRGRRGRRGRRRGR... ..RGGGRGRGGGRRGRR.. ...RGRRRRRGRRRRR...', PIPES_PAINT]
];
/** For the test. */
export const LIDDED: readonly Drawing[] = LIDS.map(([rows, paint]) => [rowsOf(rows), Object.fromEntries(Object.entries(paint).map(([k, c]) => [k, rgb(c)]))] as const);
/** The two moments of it: when they look from him to Quim, and when they have seen enough. */
export const LOOKS_ROUND = [0.3, 1.3, 2.3] as const;
/**
 * The same five, out of the house for once, in a row on the wall behind the
 * last slice. `age` is how long they have been looking down at what is going
 * on: at the one, at the other, and then they sit. Null and they sing.
 */
export function drawBalcony(ctx: Ctx, x: number, y: number, age: number | null, t: number): void {
  for (let i = 0; i < 5; i++) {
    const left = x + i * 57;
    const down = age === null ? 0 : Math.max(0, age - LOOKS_ROUND[2] - i * 0.09);
    frame(ctx, left, y, 54, 64, () => {
      slab(ctx, '#4a2f46', left, y, 54, 64);
      slab(ctx, '#6d4a5e', left + 6, y + 6, 20, 36);
      ctx.save();
      ctx.translate(0, Math.round(Math.min(26, down * 110) / 2) * 2);
      const sings = age === null || age < LOOKS_ROUND[0];
      singer(ctx, i, left, y, sings && (!t || Math.sin(t * 3 + i) > -0.5), false);
      // Paco is to the right of them and Quim is to the left.
      if (!sings) for (const ex of [3, 7]) {
        slab(ctx, '#fffaf0', left + 14 + (ex - 0.5) * 2, y + 28, 6, 4);
        slab(ctx, '#2a1c2c', left + 14 + (ex + (age < LOOKS_ROUND[1] ? 1.5 : -0.5)) * 2, y + 28, 2, 4);
      }
      ctx.restore();
    });
  }
}

const SLEEVES = [['#7aa684', '#4f7a5e', '#2f4e48'], ['#8a6c98', '#5c4468', '#38284a'], ['#b89a78', '#8a7058', '#5a4248'], ['#f07a68', '#c9453d', '#8a2a3c'], ['#fffaf0', '#e4dccc', '#a898a6']] as const;
/** Off, and up over the top of the frame, by a hand that comes out of the picture for it. `k` is how far. */
function doffs(ctx: Ctx, i: number, x: number, y: number, k: number): void {
  const [rows, paint] = LIDS[i];
  const tall = rows.split(' ').length * 2;
  const up = Math.round(k * 17) * 2;
  const foot = y + 18 - up;
  // A sleeve with a light side and a dark one, the cuff of a good shirt, and the back of a hand.
  if (up > 6) {
    const [lit, own, dark] = SLEEVES[i];
    slab(ctx, '#2a1c2c', x + 20, foot + 2, 16, Math.max(4, y - foot - 4));
    slab(ctx, own, x + 22, foot + 2, 12, Math.max(2, y - foot - 4));
    slab(ctx, lit, x + 22, foot + 2, 4, Math.max(2, y - foot - 4));
    slab(ctx, dark, x + 30, foot + 2, 4, Math.max(2, y - foot - 4));
    slab(ctx, '#2a1c2c', x + 16, foot - 10, 24, 14, 2);
    slab(ctx, '#fffaf0', x + 20, foot, 16, 2);
    slab(ctx, '#c9bccb', x + 30, foot, 6, 2);
    slab(ctx, '#eab892', x + 18, foot - 8, 20, 6);
    slab(ctx, '#c98a6c', x + 22, foot - 2, 14, 2);
  }
  picture(ctx, rows, paint, x + 8, foot - tall);
  // The fingers are in front, and the thumb is wherever thumbs go.
  if (up > 6) {
    for (const dx of [22, 26, 30, 34]) {
      slab(ctx, '#ffdcb8', x + dx, foot - 8, 2, 4);
      slab(ctx, '#c98a6c', x + dx + 2, foot - 8, 2, 4);
    }
    slab(ctx, '#ffdcb8', x + 18, foot - 6, 2, 4);
  }
}
/** They have thought of everything, except of not coming. */
function sandwich(ctx: Ctx, x: number, y: number, bites: boolean): void {
  picture(ctx, bites ? '...ccccccc.. ..cCccccccc. ...lLlLlLll. ..rRrRrRrrr. ..CCCCCCCCC. .hh......hh. .hhh....hhh.' : '.ccccccccc.. cCccccccccc. lLlLlLlLlll. rRrRrRrRrrr. CCCCCCCCCCC. .hh......hh. .hhh....hhh.', { c: '#e8b468', C: '#b57f46', l: '#7fae54', L: '#5a8a3e', r: '#e2584c', R: '#ffb09a', h: '#eab892' }, x + 15, y + 46);
}

/** A slice of the thing itself. */
const SLICE = `
  .rffrrfffrrrffr.
  rfPffrPPffrrPffr
  rPPrffPrrPffPrPr
  rfrrPffrrrPffrPr
  .rffrrPffrrPffr.`;
const SLICE_PAINT = { r: '#a83440', f: '#fff0dc', P: '#e8807a' };

/** It gives light, as it always has. */
function radiance(ctx: Ctx, x: number, y: number, t: number): void {
  for (let i = 0; i < 10; i++) {
    const a = i * 0.6283 + t * 0.3;
    const long = 78 + (i % 2) * 26;
    poly(ctx, 'rgba(255,226,140,0.2)', x, y, x + Math.cos(a - 0.12) * long, y + Math.sin(a - 0.12) * long, x + Math.cos(a + 0.12) * long, y + Math.sin(a + 0.12) * long);
  }
  glow(ctx, x, y, 84, '255,214,120');
  glow(ctx, x, y, 44, '255,240,190');
}

/** What it came up a church in: shut, open, and with nothing in it. */
function handkerchief(ctx: Ctx, how: 'shut' | 'open' | 'empty', x: number, y: number): void {
  const [ink, white, blue, shade] = ['#33283f', '#fbf8ff', '#6d8fc4', '#c4bcd6'];
  if (how === 'empty') {
    poly(ctx, ink, x - 12, y - 6, x + 14, y - 8, x + 12, y + 16, x + 4, y + 10, x - 2, y + 20, x - 14, y + 10);
    poly(ctx, white, x - 10, y - 4, x + 12, y - 6, x + 10, y + 12, x + 4, y + 7, x - 2, y + 16, x - 11, y + 8);
    poly(ctx, shade, x + 2, y - 4, x + 12, y - 6, x + 10, y + 12, x + 4, y + 7);
    slab(ctx, blue, x - 10, y, 20, 2);
    return;
  }
  if (how === 'open') {
    poly(ctx, ink, x - 26, y - 4, x - 14, y - 6, x, y + 18, x + 14, y - 6, x + 26, y - 4, x + 18, y + 8, x + 8, y + 10, x, y + 22, x - 8, y + 10, x - 18, y + 8);
    poly(ctx, white, x - 22, y - 2, x + 22, y - 2, x + 16, y + 6, x + 6, y + 8, x, y + 18, x - 6, y + 8, x - 16, y + 6);
    poly(ctx, shade, x, y - 2, x + 22, y - 2, x + 16, y + 6, x + 6, y + 8, x, y + 18);
    for (const dx of [-14, 12]) slab(ctx, blue, x + dx, y + 2, 4, 2);
    picture(ctx, SLICE, SLICE_PAINT, x - 16, y - 12);
    return;
  }
  poly(ctx, ink, x - 14, y + 8, x - 16, y - 6, x - 6, y - 14, x - 12, y - 24, x, y - 18, x + 12, y - 24, x + 7, y - 14, x + 16, y - 6, x + 14, y + 8);
  poly(ctx, white, x - 12, y + 6, x - 14, y - 5, x - 4, y - 13, x - 8, y - 20, x, y - 15, x + 8, y - 20, x + 5, y - 13, x + 14, y - 5, x + 12, y + 6);
  poly(ctx, shade, x + 2, y + 6, x + 4, y - 13, x + 8, y - 20, x + 5, y - 13, x + 14, y - 5, x + 12, y + 6);
  slab(ctx, blue, x - 12, y, 24, 2);
  slab(ctx, blue, x - 6, y - 8, 2, 14);
  slab(ctx, blue, x - 6, y - 14, 12, 3);
}

/** On his back under a moon that is mostly fat: what he was, before there were sofas. */
function wolf(ctx: Ctx, t: number, k: number): void {
  // What he thinks it in, growing out of his head.
  for (const [x, y, r] of [[412, 254, 5], [428, 238, 8], [438, 212, 11]]) if (k > 0.15) for (const [c, more] of [['#0e0818', 2], ['#3f4f86', 0]] as const) oval(ctx, c, x, y, r + more, (r + more) * 0.8);
  if (k < 0.3) return;
  const puffs = [[190, 164, 46], [240, 130, 54], [320, 116, 60], [402, 130, 54], [450, 166, 44], [394, 196, 46], [320, 204, 48], [248, 198, 46]] as const;
  for (const [c, more] of [['#0e0818', 3], ['#8f9cd0', 0], ['#2a356a', -5]] as const) puffs.forEach(([x, y, r]) => oval(ctx, c, x, y, r + more, (r + more) * 0.8));
  slab(ctx, '#2a356a', 200, 110, 240, 100);
  for (const [x, y] of [[200, 140], [222, 116], [252, 100], [290, 92], [380, 96], [430, 140], [444, 168], [236, 152]]) slab(ctx, '#dfe6ff', x, y, 2, 2);
  // It goes round and round, as the best ones do.
  oval(ctx, '#7a2434', 346, 132, 31);
  oval(ctx, '#b03a48', 346, 132, 29);
  for (let i = 0; i < 100; i++) {
    const a = i * 0.19 + (t * 0.12);
    const r = 2 + i * 0.25;
    slab(ctx, i % 9 < 7 ? '#fff0dc' : '#f0a49a', 346 + Math.cos(a) * r - 2, 132 + Math.sin(a) * r - 2, 4, 4);
  }
  poly(ctx, '#121a3c', 184, 196, 212, 200, 244, 194, 262, 176, 292, 172, 316, 192, 380, 198, 446, 194, 424, 212, 396, 228, 356, 232, 320, 238, 282, 232, 246, 230, 216, 214);
  poly(ctx, '#5a6cb0', 244, 196, 262, 176, 292, 172, 304, 183, 290, 176, 264, 180, 248, 197);
  // Head up, one foot forward, and the same collar.
  picture(ctx, `
    .......kk..........
    ......kkk..........
    .....kkkk..........
    ....kkkkk.k........
    ...kkkkkkkk........
    ..kkkkkkkkk........
    ....kkkkkkkk.......
    .....rrrrkkkk......
    .....kkkkkkkkkk....
    .....kkkkkkkkkkkkk.
    ......kkkkkkkkkkkkk
    ......kkkkkkkkkkkkk
    ......kkk.kkkkkkkkk
    ......kk...k..kk.kk
    .....kkk..kk..kk.k.
    .....kk...kk..kkkk.
    ....kkk...kkk.kk.kk`, { k: '#0c1028', r: '#d9443f' }, 264, 142);
  // What he says, which is a word they all know up there.
  for (let i = 0; i < 3; i++) {
    const q = (t * 0.5 + i / 3) % 1;
    const [x, y] = [260 - q * 34, 146 - q * 26];
    const r = 3 + Math.round(q * 4) * 2;
    if (q < 0.9) stroke(ctx, '#c9d4ff', 2, x + r * 0.3, y - r, x - r * 0.6, y - r * 0.6, x - r, y + r * 0.3);
  }
}

/** The whole of it, over the picture. Says whether there was any of it to show. */
export function drawChoir(ctx: Ctx, f: Frame, t: number, was: boolean): boolean {
  if (!choral(f, was)) return false;
  const { story: s, line: said, cued, still } = f;
  const line: LineKey | null = said?.key ?? null;
  const age = said?.age ?? 0;
  const turn = s.talk === 'sure3' || line === 'sure.three' || line?.startsWith('ask.sure3') ? 3 : s.talk === 'sure2' || line === 'sure.two' || line?.startsWith('ask.sure2') ? 2 : 1;
  const opened = line === 'ask.sure3.yes' || line === 'given.bye' || (cued?.name === 'pancetta' && !line);
  const bites = cued?.name === 'eat' && !line ? (still ? 0.6 : cued.age) : null;
  const eaten = !!line && /^given\.(gone|taste|dog)$/.test(line);
  const grown = eaten || bites !== null || opened;
  const dreams = line === 'given.dog';

  slab(ctx, '#140a20', 0, 0, 640, 360);
  // The room, as far as it can still be made out.
  for (let x = 20; x < 640; x += 40) slab(ctx, '#1a0e2a', x, 0, 20, 240);
  poly(ctx, '#1e1130', 0, 240, 640, 240, 640, 360, 0, 360);
  slab(ctx, '#2a1836', 0, 238, 640, 2);
  // One light for the two of them, from nowhere.
  poly(ctx, 'rgba(255,214,150,0.09)', 270, 0, 370, 0, 560, 338, 90, 338);
  poly(ctx, 'rgba(255,214,150,0.09)', 296, 0, 344, 0, 510, 338, 140, 338);
  oval(ctx, '#3a2036', 324, 338, 236, 24);
  oval(ctx, '#5f3040', 324, 338, 212, 19);
  oval(ctx, '#7d3f48', 324, 338, 178, 14);

  const comes = still || cued?.name !== 'choir' ? 1 : Math.min(1, cued.age / 1.1);
  if (!dreams) {
    // They come out of the dark from the outside in.
    const seats = [[0, 58, 112], [1, 172, 88], [4, 293, 76], [2, 414, 88], [3, 528, 112]] as const;
    seats.forEach(([i, x, y], n) => {
      const order = Math.abs(n - 2);
      if (comes < 0.8 - order * 0.3) return;
      const singing = (turn > 1 || grown) && !eaten && (still ? n % 2 === 0 : Math.sin(t * 3 + n * 1.3) > -0.35);
      const sway = still ? 0 : Math.round(Math.sin(t * 1.5 + n * 0.5)) * 2;
      glow(ctx, x + 27, y + 40, 62, '255,190,110');
      singer(ctx, i, x + sway, y, singing);
      // On it goes for the first of it, and off it comes together, more or less.
      const off = turn < 3 && !grown ? 0 : line === 'sure.three' && !still ? Math.min(1, Math.max(0, (age - 0.25 - order * 0.12) / 0.35)) : 1;
      doffs(ctx, i, x + sway, y, off);
      if (turn === 1 && !grown && (s.count.offered ?? 0) > 1) sandwich(ctx, x + sway, y, !singing && !still && Math.sin(t * 5 + n) > 0);
    });
    for (const [x, y] of [[142, 190], [262, 166], [378, 166], [498, 190]]) if (comes > 0.5) candle(ctx, x, y, still ? 0 : t);
    if ((turn > 1 || grown) && !eaten && !still) for (let i = 0; i < 5; i++) {
      const k = (t * 0.28 + i / 5) % 1;
      if (k > 0.05 && k < 0.9) picture(ctx, i % 2 ? '..kk. ..k.k ..k.. kkk.. kkk..' : '..kkkk ..k..k ..k..k kkkkkk kk.kk.', { k: ['#ffe0a0', '#c9a4d9', '#a4c4e8'][i % 3] }, 96 + i * 108 + Math.sin(k * 7 + i) * 10, 118 - k * 56 + (i % 2) * 20);
    }
  }

  // The dinner it would be the making of.
  const bare = bites !== null ? bites > 0.45 : eaten;
  if (bare) {
    picture(ctx, dinner(1).slice(-3), DINNER, 304, FLOOR - 4);
    const r = still ? 6 : Math.round(Math.max(0, Math.sin(t * 4)) * 4) * 2;
    if (r) for (const [w, h] of [[r * 2, 2], [2, r * 2]]) slab(ctx, '#fffbe4', 334 - w / 2, FLOOR - 4 - h / 2, w, h);
  } else picture(ctx, dinner(3), DINNER, 304, FLOOR + 2 - dinner(3).length * 2);

  if (dreams) wolf(ctx, still ? 0 : t, still ? 1 : age * 1.4);
  if (dreams) {
    // At nobody else, and with everything he has.
    drawDog(ctx, HOUND, FLOOR, false, still ? 0 : f.clock, -1, 0);
    if (still || Math.sin(t * 5) > -0.4) for (const [dx, dy] of [[-28, -66], [-6, -62]]) for (const [w, h] of [[8, 2], [2, 8]]) slab(ctx, '#fff0b8', HOUND + dx - w / 2, FLOOR + dy - h / 2, w, h);
  } else {
    // Down, and up again, and that was that.
    const down = bites !== null && bites > 0.2 && bites < 0.55;
    const bends = opened && !still ? Math.round(Math.sin(t * 6)) * 2 : 0;
    drawDog(ctx, down ? HOUND - 34 : HOUND, FLOOR + (down ? 8 : 0), down || (opened && !still && Math.sin(t * 6) > 0), still ? 0 : down ? 0.12 : f.clock, -1, bare && !down ? 0 : 2);
    if (bends && opened) slab(ctx, '#d9f0f8', HOUND - 36, FLOOR - 40, 2, 8);
    if (down) for (const [x, y, dx, dy] of [[322, 300, -16, -12], [336, 292, 2, -18], [350, 300, 14, -10]]) stroke(ctx, '#fff0c4', 2, x, y, x + dx, y + dy);
  }

  if (opened) radiance(ctx, HIM + 24, FLOOR - (line === 'given.bye' ? 52 : 68), still ? 0 : t);
  const act: Act = line === 'given.bye' ? 'handOnHeart' : line === 'given.taste' ? 'wince' : dreams ? 'rest' : line === 'given.gone' || bites !== null ? 'recoil' : line === 'ask.sure3.yes' ? 'inspect' : line?.endsWith('.no') ? 'handOnHeart' : line === 'ask.sure2.yes' ? 'think' : 'inspect';
  drawPaco(ctx, HIM, FLOOR, { ...f.paco, face: 1, walking: false, act, was: act, into: 3, held: null, clock: still && !f.paco.talking ? 0 : f.clock });
  const holds = act === 'handOnHeart' ? [HIM + 22, FLOOR - 44] : [HIM + 24, FLOOR - 60];
  if (eaten || (bites !== null && bites > 0.3)) handkerchief(ctx, 'empty', HIM + 20, FLOOR - (act === 'recoil' ? 66 : 44));
  else handkerchief(ctx, opened || bites !== null ? 'open' : 'shut', holds[0], holds[1]);
  // Going, one drop at a time.
  if ((line === 'given.taste' || line === 'given.bye') && !still) {
    const k = (t * 0.8) % 1;
    slab(ctx, '#a9dcf0', HIM + 10, FLOOR - 74 + k * 30, 2, 4);
  }
  // The curtain, such as it is.
  if (comes < 1) slab(ctx, `rgba(20,10,32,${Math.ceil((1 - comes) * 4) / 5})`, 0, 0, 640, 360);
  return true;
}
