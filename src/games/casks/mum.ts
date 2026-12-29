/**
 * Paco's mother, at home, on the telephone in her kitchen: a photograph in the
 * corner of the picture for as long as the call lasts. She is made the way the
 * others are, larger, because nobody looks at her from across a street.
 */
import { mouthAt, ramp, rgb, Sheet, towards, type Paint, type Picture, type Ramp } from './figure';
import type { LineKey } from './lines/en';
import { oval, poly, slab, stamp, stroke, within, type Ctx } from './pixels';
import { draw, drawings, rowsOf, type Drawing } from './puppet';
import type { Story } from './story';
import { picture } from './tones';

/** The photograph, in units of the picture: the paper, and the kitchen inside it. */
const PHOTO = { x: 416, y: 8, w: 214, h: 124 };
const IN = { x: PHOTO.x + 10, y: PHOTO.y + 10, w: PHOTO.w - 20, h: PHOTO.h - 20 };
/** Where her words begin, under it, and the middle of them. */
export const MUM_WORDS = { x: PHOTO.x + PHOTO.w / 2, y: PHOTO.y + PHOTO.h + 5 } as const;

/** What is said on the telephone before the questions start and after they are over. */
const CALL: readonly LineKey[] = ['mum.hello', 'mum.fine', 'mum.eaten', 'mum.again', 'tell.mum.bye', 'idle.mum'];
export const onThePhone = (s: Story, line: LineKey | null): boolean => s.place === 'harbour' && (s.talk === 'mum' || (!!line && CALL.includes(line)));

/* H h x her hair, with the grey in it g; S s d l skin; b brows; e k an eye; r her cheeks; n her nose; o a pearl; R m M T E a mouth. */
const HEAD = rowsOf(`
  .........hHHHh..........
  ......hHHhHHHHhHHh......
  ....hHHHHhHHHhHHHHgg....
  ...hHHhhxHHhxHHhhggHx...
  ..hHHhxhHHhxhHHhxhgghx..
  .hHhhxhHHhhxhhhxhhhghhx.
  .HHhxhHHhxhhHhxhhHhxhhx.
  hHhxhhHhhxxxxxxxxhhhxhx.
  hhhxhHhhxdSSSSSSSxxhhxx.
  HHhhxhhxdSSSSSSSSSSxxx..
  hHhxhhhxdSbbbSSSSbbSx...
  hhhxhhxsdbSSSSSSSSSb....
  xhhhxhxssdSkkkSSSkkS....
  xHHhxxssSdSekkSSSekSn...
  hHhxhxdsSdSekkSSSekSnn..
  hhxhxxddsSSSSSSSSSSSnnn.
  .hhxxxooSrrrSSSSSSrnnn..
  .xhhx.oosrrrSSSSSSrrd...
  ..xx....dsSSSSSSSSSS....
  ........dsSSSSRRRRSs....
  .........dsSSSSrrSSd....
  .........dddsSSSssd.....
  ...........dddddd.......`);
const OPEN = [[], rowsOf(`
  ........dsSSSRMMMMRs....
  .........dsSSSRTTRSd....`), rowsOf(`
  ........dsSSRMEEEMRs....
  .........dsSRMMMMMRd....
  .........dddsRTTTRd.....
  ...........dddddd.......`)];
const BROWS_UP = rowsOf(`
  HHhhxhhxdSbSSSSSSSbxxx..
  hHhxhhhxdSSbbSSSbbSSx...
  hhhxhhxsdSSSSbSSbSSS....`);
const EYES_SHUT = rowsOf(`
  xhhhxhxssdSSSSSSSSSS....
  xHHhxxssSdlSSSlSlSSln...
  hHhxhxdsSdSlllSSSllSnn..`);
/* Q q u her housecoat with its flowers f; W its collar; A a c R a gingham apron with a red edge. */
const COAT = rowsOf(`
  .........dsSSSs.........
  ......QQQWdsSSWQQq......
  ....QQQqqWWdsWWqQqqu....
  ...QQqqRqqWWWWqqqRqquu..
  ..QQqqqRAqqWWqqqARqqquu.
  ..QqqfqRAAAAAAAAARqfqqu.
  .QQqqqqRAAcAAcAAcRqqqquu
  .QqqqqqRcccccccccRqqqquu
  .QqfqqqRAAcAAcAAcRqqfquu
  .QqqqqqRAAcAAcAAcRqqqquu
  .qqqqqqRcccccccccRqqqqu.
  ..qqfqRAAAcAAcAAcARqfqu.
  ..uRRRRRRRRRRRRRRRRRRu..
  ..QqRAAcAAcAAcAAcAARqu..
  .QqqRcccccccccccccRRqqu.
  .QqfRAAcAAcAAcAAcAaRfqu.
  .QqqRAAcAARRRRRcAAaRqqu.
  QqqqRccccRcccccRccaRqqqu
  QqfqRAAcARAcAAcRAAaRqfqu
  QqqqRAAcARAcAAcRAAaRqqqu
  QqqqRccccRRRRRRRccaRqqqu`);
const PAINT: Readonly<Record<string, Paint>> = {
  H: rgb('#8a5a48'), h: rgb('#613a38'), x: rgb('#3f2630'), g: rgb('#c9bcb8'), S: rgb('#f4c4a0'), s: rgb('#dc9f80'), d: rgb('#b4745f'), l: rgb('#8a4c48'), b: rgb('#4a2a30'),
  e: [255, 253, 246], k: [34, 24, 40], r: rgb('#ee9484'), n: rgb('#ffd9b8'), o: rgb('#fffaf0'), R: rgb('#c9364a'), M: [88, 24, 38], T: [218, 98, 96], E: [250, 244, 232],
  Q: rgb('#8cc4d6'), q: rgb('#5f9fb8'), u: rgb('#40728f'), f: rgb('#fff2c0'), W: rgb('#fffaf0'), A: rgb('#fffdf4'), a: rgb('#d8d3dc'), c: rgb('#f0b4a8')
};
const SLEEVE = ramp('#7ab4c8', '#4f8aa6');
const FAR_SLEEVE = ramp('#5f9fb8', '#40728f');
const SKIN = ramp('#f0ba96', '#cc8c70');
const FAR_SKIN = ramp('#dda284', '#b4745f');
const BAKELITE = ramp('#4a4258', '#2a2436');
const WOOD: Ramp = ramp('#c98f50', '#96602f');

/** Up in arms, saying it, hearing him out, telling the kitchen, and pleased, which does not last. */
export type Mood = 'up' | 'tell' | 'listen' | 'away' | 'soft';
const UP: readonly LineKey[] = ['mum.hello', 'mum.again', 'idle.mum', 'tell.mum.food', 'food.war', 'tell.mum.money', 'tell.mum.casks', 'casks.coat', 'tell.mum.boot', 'tell.mum.sliced', 'tell.mum.church'];
const SOFT: readonly LineKey[] = ['tell.mum.bread', 'bread.rubbed', 'bread.after', 'church.good', 'tell.mum.bye'];
export function moodFor(line: LineKey | null, talking: boolean): Mood {
  if (line === 'bread.fine') return 'away';
  if (line && SOFT.includes(line)) return 'soft';
  return talking ? (line && UP.includes(line) ? 'up' : 'tell') : 'listen';
}

type At = readonly [number, number];
/** For each mood: the near elbow and hand, which has the receiver, and the far ones, which have the spoon, and where the bowl of that is. */
const ARMS: Record<Mood, readonly [At, At, At, At, At]> = {
  up: [[-14, 12], [-8, -4], [14, 4], [14, -6], [18, -19]],
  tell: [[-14, 12], [-8, -4], [14, 12], [17, 5], [22, -6]],
  listen: [[-14, 12], [-8, -4], [13, 12], [9, 13], [12, 2]],
  away: [[-14, 12], [-15, 3], [14, 6], [15, -4], [17, -17]],
  soft: [[-14, 12], [-8, -4], [13, 12], [7, 9], [16, 1]]
};

function build(mood: Mood, mouth: 0 | 1 | 2, lift: number, breath: number, shut: boolean): Picture {
  const sheet = new Sheet(-1, 64, 66);
  const up = -COAT.length - breath;
  const [ne, nh, fe, fh, tip] = ARMS[mood];
  const by = mood === 'listen' || mood === 'soft' ? 0 : lift;
  const arm = (x: number, sleeve: Ramp, skin: Ramp, e: At, h: At, rise: number) => {
    sheet.limb(4, skin, (e[0] + h[0]) / 2, up + (e[1] + h[1]) / 2 - rise, h[0], up + h[1] - rise);
    sheet.limb(6, sleeve, x, up + 6, e[0], up + e[1], e[0] + (h[0] - e[0]) * 0.35, up + e[1] + (h[1] - e[1]) * 0.35);
  };
  const fist = (skin: Ramp, [x, y]: At, rise: number) => {
    sheet.next();
    sheet.box(x - 2, up + y - 2 - rise, 5, 5, skin);
    for (const j of [0, 2]) sheet.box(x - 1, up + y - 1 + j - rise, 3, 1, towards(skin[1], skin[2], 0.5));
  };
  const spoon = () => {
    sheet.limb(2, WOOD, fh[0] + (fh[0] - tip[0]) * 0.4, up + fh[1] + (fh[1] - tip[1]) * 0.4 - by, tip[0], up + tip[1] - by);
    sheet.next();
    sheet.box(tip[0] - 2, up + tip[1] - 5 - by, 5, 6, WOOD);
    sheet.box(tip[0] - 1, up + tip[1] - 6 - by, 3, 8, WOOD);
  };
  const front = mood === 'listen' || mood === 'soft';
  if (!front) {
    spoon();
    arm(8, FAR_SLEEVE, FAR_SKIN, fe, fh, by);
    fist(FAR_SKIN, fh, by);
  }
  draw(sheet, PAINT, COAT, -12, up);
  let rows = HEAD;
  if (mood === 'up') rows = [...rows.slice(0, 9), ...BROWS_UP, ...rows.slice(12)];
  if (shut || mood === 'soft' || mood === 'away') rows = [...rows.slice(0, 12), ...EYES_SHUT, ...rows.slice(15)];
  if (mouth) rows = [...rows.slice(0, 19), ...OPEN[mouth], ...(mouth === 1 ? rows.slice(21) : [])];
  // To be heard by the rest of the house, she turns round.
  if (mood === 'away') rows = rows.map(r => [...r].reverse().join(''));
  draw(sheet, PAINT, rows, mood === 'away' ? -11 : -13, up - 20 + (mood === 'soft' ? 1 : 0));
  if (front) {
    spoon();
    arm(8, FAR_SLEEVE, FAR_SKIN, fe, fh, by);
    fist(FAR_SKIN, fh, by);
  }
  // The receiver, and the hand that has it.
  arm(-9, SLEEVE, SKIN, ne, nh, 0);
  const [hx, hy] = [nh[0], up + nh[1]];
  sheet.limb(3, BAKELITE, hx - 1, hy - 7, hx + 1, hy + 5);
  sheet.join();
  sheet.box(hx - 1, hy - 9, 5, 4, BAKELITE);
  sheet.box(hx, hy + 4, 6, 4, BAKELITE);
  fist(SKIN, nh, 0);
  return sheet.finish();
}

const kept = new Map<string, Picture>();
function mother(mood: Mood, talking: boolean, clock: number): Picture {
  const mouth = talking ? mouthAt({ talking, clock }) : 0;
  const key = [mood, mouth, talking ? Math.round(Math.sin(clock * 6) * 1.5) : 0, Math.sin(clock * 1.9) > 0.3 ? 1 : 0, Math.sin(clock * 1.7) > 0.98] as const;
  const name = key.join();
  let made = kept.get(name);
  if (!made) kept.set(name, (made = build(...key)));
  return made;
}

/** Her kitchen, in units from its own top left corner. */
function kitchen(ctx: Ctx, clock: number): void {
  const { w, h } = IN;
  slab(ctx, '#f0c04e', 0, 0, w, h);
  // The lamp is over the table, so the wall is lightest in the middle.
  poly(ctx, '#ffdc78', 44, 0, 140, 0, 176, 66, 14, 66);
  slab(ctx, '#d99a3a', 0, 0, w, 4);
  // Tiles, as high as a splash of oil goes.
  slab(ctx, '#d9b98a', 0, 64, w, h - 64);
  for (let r = 0; r < 4; r++) for (let i = 0; i < 17; i++) slab(ctx, (i + r) % 2 ? '#fff6dc' : '#9fcbb8', i * 12 - 4, 66 + r * 12, 10, 10);
  slab(ctx, '#a8683a', 0, 62, w, 4);
  slab(ctx, '#f6cf8a', 0, 62, w, 2);
  // A string of garlic, and a saint who has heard all about Paco.
  picture(ctx, '..g.. .wWw. wwWWw .wWw. wwWWw .wWw. ..W..', { g: '#8a6a3a', w: '#fffdf0', W: '#d8c4b8' }, 50, 8);
  slab(ctx, '#7a4a2c', 128, 8, 20, 26);
  slab(ctx, '#e2b04e', 128, 8, 20, 2);
  slab(ctx, '#e2b04e', 128, 8, 2, 26);
  picture(ctx, '.yyyy. yhhhhy yhsshy .hsHh. .bBbb. bbBbbB bbBbbB bbBbbB', { y: '#ffe48a', h: '#5a3a38', s: '#f0c0a0', H: '#5a3a38', b: '#5f86b8', B: '#3f6090' }, 132, 13);
  // The cooker behind her.
  slab(ctx, 'rgba(90,40,30,0.3)', 134, 58, 6, h);
  slab(ctx, '#fdf8ee', 140, 54, w - 140, h);
  slab(ctx, '#c4bcc8', 140, 54, 2, h);
  slab(ctx, '#ffffff', 138, 50, w - 138, 4);
  slab(ctx, '#a9a2b4', 138, 54, w - 138, 2);
  for (const [i, x] of [146, 156, 166, 176, 186].entries()) {
    slab(ctx, '#3a3040', x, 57, 6, 4);
    slab(ctx, i === 2 ? '#e8504a' : '#8a8294', x + 2, 57, 2, 2);
  }
  // A plate with another on top of it, since he went out for bread.
  slab(ctx, '#3a2a34', 148, 65, 42, 34, 4);
  slab(ctx, '#d9702c', 150, 67, 38, 30, 3);
  slab(ctx, '#ffb84a', 152, 69, 34, 14, 3);
  slab(ctx, '#7a3424', 150, 91, 38, 2);
  picture(ctx, `
    ......hh......
    ....hhwwww....
    ..hhwwwwwwdd..
    .hwwwwwwwwwwd.
    kkkkkkkkkkkkkk
    hhwwwwwwwwwwdd
    .kwwwwwwwwddk.
    ...kddddddk...`, { h: '#ffffff', w: '#f3ece6', d: '#b9a2a0', k: '#8a3a28' }, 155, 74);
  slab(ctx, '#a9a2b4', 146, 62, 46, 2);
  // Something on the go, as always.
  picture(ctx, `
    ......kk......
    ..PPPPPPPPpp..
    .kkkkkkkkkkkk.
    kkPrrrrrrrRkkk
    k.PrrrrrrrRk.k
    ..PrrrrrrrR...
    ..kRRRRRRRk...`, { k: '#4a2430', P: '#ff9a7c', p: '#c9493f', r: '#d9534a', R: '#9c3040' }, 156, 36);
  for (let i = 0; i < 3; i++) {
    const k = (clock * 0.4 + i / 3) % 1;
    const r = 5 * (1 - k) * Math.min(1, k * 5);
    if (r > 1) oval(ctx, '#fff6e0', 164 + i * 5 + Math.sin(clock * 2 + i * 2) * 3, 34 - k * 28, r);
  }
}

/** The telephone on the wall. */
function telephone(ctx: Ctx): void {
  slab(ctx, 'rgba(120,60,30,0.3)', 18, 18, 24, 38);
  slab(ctx, '#241e30', 14, 14, 24, 38, 3);
  slab(ctx, '#4a4258', 16, 16, 20, 34, 2);
  slab(ctx, '#7a7088', 16, 16, 20, 2);
  slab(ctx, '#7a7088', 16, 16, 2, 32);
  slab(ctx, '#241e30', 14, 20, 24, 4);
  for (const x of [12, 36]) slab(ctx, '#8a8298', x, 16, 4, 6);
  oval(ctx, '#f3ecdc', 26, 36, 9);
  for (let i = 0; i < 8; i++) slab(ctx, '#3a3040', 25 + Math.round(Math.cos(i * 0.785) * 3) * 2, 35 + Math.round(Math.sin(i * 0.785) * 3) * 2, 2, 2);
  oval(ctx, '#c9493f', 26, 36, 3);
}

/** The cord, which hangs in one long bend in front of everything, all of it in curls. */
function cord(ctx: Ctx, [x1, y1]: At, clock: number): void {
  const pts: number[] = [];
  const n = 13 * 8;
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const deep = Math.sin(k * Math.PI);
    const a = (i / 8) * Math.PI * 2;
    pts.push(26 + (x1 - 26) * k - deep * 4 + Math.cos(a) * 4.4, 54 + (y1 - 54) * k + deep * (30 + Math.sin(clock * 1.6) * 2) + Math.sin(a) * 4);
  }
  stroke(ctx, '#2a2436', 2, ...pts);
}

/** `age` is how long the call has been in the picture. */
export function drawMum(ctx: Ctx, line: LineKey | null, talking: boolean, clock: number, age: number): void {
  const { x, y, w, h } = PHOTO;
  const mood = moodFor(line, talking);
  // It opens like a shutter, in three goes.
  const open = age < 0.07 ? 0.2 : age < 0.14 ? 0.6 : 1;
  const tall = Math.round((h * open) / 4) * 4;
  within(ctx, x - 4, y + (h - tall) / 2 - 4, w + 12, tall + 12, () => {
    slab(ctx, 'rgba(30,14,40,0.5)', x + 6, y + 6, w, h);
    slab(ctx, '#5a4048', x - 2, y - 2, w + 4, h + 4);
    slab(ctx, '#fff6e2', x, y, w, h);
    slab(ctx, '#d6c4ac', x, y + h - 2, w, 2);
    slab(ctx, '#d6c4ac', x + w - 2, y, 2, h);
    slab(ctx, '#7a5a50', IN.x - 2, IN.y - 2, IN.w + 4, IN.h + 4);
    within(ctx, IN.x, IN.y, IN.w, IN.h, () => {
      ctx.save();
      ctx.translate(IN.x, IN.y);
      kitchen(ctx, clock);
      const [mx, my] = [92, IN.h + 2];
      const { canvas, ox, oy } = mother(mood, talking, clock);
      const [, hold] = ARMS[mood];
      telephone(ctx);
      stamp(ctx, canvas, mx, my, ox, oy);
      cord(ctx, [mx - (hold[0] + 5) * 2, my + (hold[1] + 8 - COAT.length) * 2], clock);
      ctx.restore();
    });
    // The corners that hold it in the album.
    for (const [cx, cy, sx, sy] of [[x - 2, y - 2, 1, 1], [x + w + 2, y - 2, -1, 1], [x - 2, y + h + 2, 1, -1], [x + w + 2, y + h + 2, -1, -1]] as const) {
      poly(ctx, '#3a2834', cx, cy, cx + 22 * sx, cy, cx, cy + 22 * sy);
      poly(ctx, '#7a5a5c', cx, cy, cx + 16 * sx, cy, cx, cy + 16 * sy);
    }
  });
}

/** For the test. */
export const MUM: readonly Drawing[] = drawings(PAINT, HEAD, OPEN[1], OPEN[2], BROWS_UP, EYES_SHUT, COAT);
