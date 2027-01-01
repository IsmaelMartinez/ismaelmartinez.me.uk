/**
 * Tea in the booth, thirty years late: the two of them through the little
 * window, in the frame that Paco's mother has, for as long as they are talking.
 */
import { hash01 } from '../engine';
import { mouthAt, rgb, Sheet, type Paint, type Picture } from './figure';
import type { LineKey } from './lines/en';
import { glow, poly, slab, stamp, within, type Ctx } from './pixels';
import { draw, drawings, rowsOf, type Drawing } from './puppet';
import type { Story } from './story';
import { picture } from './tones';

const PHOTO = { x: 366, y: 8, w: 264, h: 144 };
const IN = { x: PHOTO.x + 10, y: PHOTO.y + 10, w: PHOTO.w - 20, h: PHOTO.h - 20 };
/** Where their words begin, under it, and the middle of them; and the edge of it, for whoever is talking beside it. */
export const TEA_WORDS = { x: PHOTO.x + PHOTO.w / 2, y: PHOTO.y + PHOTO.h + 5, edge: PHOTO.x - 6 } as const;

/** Neither knows where to look; a cup goes over; and then they both do. */
type State = 'shy' | 'over' | 'fond';
const STATES: Partial<Record<LineKey, State>> = { 'court.evening': 'shy', 'court.rain': 'shy', 'court.luck': 'over', 'court.aye': 'fond', 'court.eye': 'fond' };
export const atTea = (s: Story, line: LineKey | null): boolean => s.place === 'harbour' && !!line && line in STATES;

/* B W w x his hair, combed with water; S s d l skin; r a cheek; N n his nose; e k an eye; m M T a mouth; P a plaster. */
const JAUME = rowsOf(`
  ........WWWWWWWw..........
  .....WWBBBWWWWWWWWw.......
  ...WWBBWWwWWBBBWWWWww.....
  ..WBBWWWwWWBBWWWWWWwWw....
  .WBWWWWwWWBWWWWwwwwwwww...
  .WBWWWwWWBWWWwwxddddxwww..
  .WWWWwWWBWWwxdsSSSSSSdww..
  .WWWwwWWWwxdSSSSSSSSSSdw..
  .WWwwWWwxdsSSSSSSSSSSSSd..
  .wWwwwwxdsSSSSSSSSSSSSSs..
  ..wwssdxdsSBBBBBSSSSBBBBs.
  .sSSsddxdSBBWWWWSSSSSWWWB.
  .sddSsdxdSSSSSSSSSSSSSSSs.
  .sdSssdxdSSllllSSSSSlllSs.
  .ssSssdxdSSeekkSSSNSekkSs.
  ..ssddWWdSSSSkkSSSNNSkkSs.
  ...ddWWWsrrrSSSSSNNNNSSrs.
  ...WWWBWrrrrrSSSSNNNNNnrd.
  ..WWBWWWWrrrWWWWSnNNNNnsd.
  ..WBWWWWWWWWBBBWWSnnnnsSd.
  ..WWWBWWWWWWWWWWWSSSSSSSd.
  ..WWBWWWWBWWWWWmmmmSSSSd..
  ..WWWWwWWWBWWWWWSSSSSSSd..
  ..wWWWWwWWWBWWWxsPPSSSd...
  ..xWWWWWwWWWWWWxssPPsd....
  ...WWBWWWWwWWWwxdddd......
  ...wWWBWWWWwWWwx..........
  ...xWWWWBWWWWWwx..........
  ....wWWwWWBWWwx...........
  ....xWWWWwWWWwx...........
  .....wWWWWWWwx............
  ......xWWwWwx.............
  .......xwwx...............`);
const JAUME_MOUTH = [[], rowsOf(`
  ..WWBWWWWBWWWWWMMMMSSSSd..
  ..WWWWwWWWBWWWWmTTmSSSSd..`), rowsOf(`
  ..WWBWWWWBWWWWMMMMMMSSSd..
  ..WWWWwWWWBWWWmMMMMmSSSd..`)];
const JAUME_SMILES = rowsOf(`
  ..WWWBWWWWWWWWWWWSSSmSSSd.
  ..WWBWWWWBWWWWmMMMMmSSSd..
  ..WWWWwWWWBWWWWmTTmSSSSd..`);
/** Down at his cup, which has never let him down. */
const JAUME_DOWN = rowsOf(`
  .sdSssdxdSSSSSSSSSSSSSSSs.
  .ssSssdxdSSllllSSSNSlllSs.
  ..ssddWWdSSSekkSSNNSSkkSs.`);
const JAUME_GLAD = rowsOf(`
  .sdSssdxdSSSllSSSSSSllSSs.
  .ssSssdxdSSlSSlSSSNlSSlSs.
  ..ssddWWdSSSSSSSSSNNSSSSs.`);

/* 1 2 3 her cap; G g K the gold on it; P p its peak; b a brow; and an earring. */
const CAPTAIN = rowsOf(`
  .......111111222222.......
  ....1111112222222222222...
  ..111112222222222222222222
  .11112222222222GGG2222222.
  .1112222222222GKKKG222223.
  .11222222222222GKG2222233.
  .11222222222G22GKG22G2233.
  ..3222222222GGGGKGGGG333..
  ..33222222222GGGGGGG3333..
  ..gGGGGGGGGGGGGGGGGGGGPP..
  .WWgggggggggggggggPPPPPPP.
  WWWWxddddddddddPPPPPPPPPPP
  WWBWwxdsSSSSSSSSSpppppppp.
  WBWWwxdsSSbbbbSSSSSbbbSs..
  WWWwWxdsSbSSSSbSSSbSSSbs..
  WWWwWxdsSSllllSSSSSlllSS..
  WWwWWxdsSSeekkSSSSSekkSS..
  wWWWwxdsSSSSkkSSSNSSkkSSN.
  wWWwWxxdSSSSSSSSSNNSSSSNN.
  .WWWwssxSrrrSSSSSNNNSSSNn.
  .wWWwsGxrrrrrSSSSSnnnSrrs.
  ..wWWwGxsrrrSSSSSSSSSSrs..
  ..xwWWwxdsSSSSSmmmmmSSSd..
  ...xwWwxddsSSSSSSSSSSSd...
  ....xwWwxdddsSSSSSSSSd....
  ......xwwx.ddddsSSSSd.....
  ............ddddddd.......`);
const CAPTAIN_MOUTH = [[], rowsOf(`
  ..xwWWwxdsSSSSSMMMMMSSSd..
  ...xwWwxddsSSSSSTTTSSSd...`), rowsOf(`
  ..xwWWwxdsSSSSMMMMMMMSSd..
  ...xwWwxddsSSSMMMMMMSSd...
  ....xwWwxdddsSSTTTTSSd....`)];
const CAPTAIN_SMILES = rowsOf(`
  ..wWWwGxsrrrSSmSSSSSmSrs..
  ..xwWWwxdsSSSSSmmmmmSSSd..`);
/** Out of the window, where there is only the harbour, which she knows. */
const CAPTAIN_AWAY = rowsOf(`
  WWWwWxdsSSllllSSSSSlllSS..
  WWwWWxdsSSkkeeSSSSSkkeSS..
  wWWWwxdsSSkkSSSSSNSkkSSSN.`);
const CAPTAIN_GLAD = rowsOf(`
  WWWwWxdsSSSllSSSSSSSllSS..
  WWwWWxdsSSlSSlSSSSSlSSlS..
  wWWWwxdsSSSSSSSSSNSSSSSSN.`);

const FACE = { l: rgb('#6e3b3c'), e: [255, 253, 246], k: [34, 24, 40], M: [88, 24, 38], T: [226, 112, 104], W: rgb('#efeae2'), w: rgb('#cfc7ca'), x: rgb('#9c8fa4'), B: rgb('#fffdf6') } satisfies Record<string, Paint>;
const HIS: Readonly<Record<string, Paint>> = { ...FACE, S: rgb('#e8b490'), s: rgb('#cf8f6c'), d: rgb('#a56a4c'), r: rgb('#e0846a'), N: rgb('#f09a7c'), n: rgb('#cc6a56'), m: rgb('#8a3c3c'), P: rgb('#f6e2c0') };
const HERS: Readonly<Record<string, Paint>> = {
  ...FACE, S: rgb('#f8c8a8'), s: rgb('#e0a184'), d: rgb('#bd7a62'), r: rgb('#ee8c78'), N: rgb('#ffdcc0'), n: rgb('#d9947a'), m: rgb('#a8404a'), b: rgb('#a89ca8'),
  1: rgb('#5a83b4'), 2: rgb('#34537e'), 3: rgb('#20314f'), G: rgb('#ffd766'), g: rgb('#c08a2c'), K: rgb('#fff0b8'), P: rgb('#1d1a2c'), p: rgb('#5d6684')
};

const swap = (rows: readonly string[], at: number, by: readonly string[]): readonly string[] => [...rows.slice(0, at), ...by, ...rows.slice(at + by.length)];
const kept = new Map<string, Picture>();
function head(who: 'fisher' | 'captain', state: State, mouth: 0 | 1 | 2, shut: boolean): Picture {
  const name = [who, state, mouth, shut].join();
  const had = kept.get(name);
  if (had) return had;
  const his = who === 'fisher';
  let rows: readonly string[] = his ? JAUME : CAPTAIN;
  const [eyes, lips] = his ? [13, 21] : [15, 22];
  if (state === 'fond' || shut) rows = swap(rows, eyes, his ? JAUME_GLAD : CAPTAIN_GLAD);
  else if (state === 'shy') rows = swap(rows, eyes, his ? JAUME_DOWN : CAPTAIN_AWAY);
  if (mouth) rows = swap(rows, lips, (his ? JAUME_MOUTH : CAPTAIN_MOUTH)[mouth]);
  else if (state === 'fond') rows = swap(rows, lips - 1, his ? JAUME_SMILES : CAPTAIN_SMILES);
  const sheet = new Sheet(his ? 1 : -1, 40, 44);
  draw(sheet, his ? HIS : HERS, rows, -13, -rows.length - 2);
  const made = sheet.finish();
  kept.set(name, made);
  return made;
}

/* A right boot, seen from the side it would like to be seen from. */
const BOOT = rowsOf(`
  .LLLLLd
  .Llllld
  .Llllld
  .Llllld
  LLlllld
  Llllldd
  lllllld
  sssssss`);
const BOOTS = [['#b48ac4', '#8b6a9a', '#4a3a62'], ['#e8805a', '#c4603f', '#7c3338'], ['#7f9ac4', '#5a7098', '#35436a'], ['#cf9455', '#a8713e', '#5a3428'], ['#9294a8', '#6a6c80', '#3c3c50'], ['#dccb74', '#b8a452', '#6a5a3a']];
const CUP = rowsOf(`
  .kkkkkkkk...
  kTTTTTTTTkk.
  kWWTTTTwwk.k
  kBWWWWwwwk.k
  kBWWWWwwwkk.
  kBWWWWwwsk..
  .kWWWwwsk...
  ..kkkkkk....`);
const CUPS = [{ k: '#5a4658', T: '#9a5230', B: '#ffffff', W: '#f6f4ee', w: '#dfe0e6', s: '#a9b0c4' }, { k: '#5a2438', T: '#9a5230', B: '#ffc0a8', W: '#f08a78', w: '#d9604f', s: '#a83c4a' }];
const FLOWERS = rowsOf(`
  .....yy.......pp...
  ....yoOy.....pPPp..
  .rr..yy..ww..pPPp..
  rRRr.g..wyyw..pp...
  rRRr.g...ww..g..yy.
  .rr..gg..g..gg.yoOy
  ..g.G.g.gg..g...yy.
  ..gg.Ggg.G.gg..g...
  ...gggGggGggggg....
  ....LLLLLLLLLd.....
  ....LGGGGGGGgd.....
  .....LGGGGGgd......
  .....LGGGGGgd......
  .....LGGGGGgd......
  ....LGGGGGGgd......
  .LLLGGGGGGGgd......
  LGGGGGGGGGggd......
  GGGGGGGGgggdd......
  kkkkkkkkkkkkk......`);
const FLOWERS_PAINT = { y: '#ffd75c', o: '#e8953c', O: '#b86a2c', p: '#c98ad0', P: '#8f58a8', r: '#f0705e', R: '#c23f45', w: '#fffdf4', g: '#3f8a4c', G: '#4fa65e', L: '#9ddc8c', d: '#245a3a', k: '#1f3a30' };

/** A cup, and what goes up from it, which leans `towards` the other one. */
function cup(ctx: Ctx, which: 0 | 1, x: number, y: number, clock: number, lean: number): void {
  slab(ctx, 'rgba(70,30,30,0.35)', x - 8, y, 24, 2);
  picture(ctx, CUP, CUPS[which], x - 10, y - 16);
  for (let i = 0; i < 7; i++) {
    const k = i / 7;
    const at = x - 2 + Math.round((Math.sin(k * 6 - clock * 2.4 + which) * 3 + lean * k * k) / 2) * 2;
    slab(ctx, `rgba(255,252,240,${0.75 - k * 0.6})`, at, y - 22 - i * 4, 4 - (i > 4 ? 2 : 0), 4);
  }
}

/* What each of them has their arms in: the shade, the plain and the lit of it. */
const JERSEY = ['#2d566e', '#3f7a94', '#5f9db4'] as const;
const OILSKIN = ['#cc8f22', '#f2c23c', '#ffde72'] as const;

/** The booth from the outside, in units from the top left corner of its glass. */
function window(ctx: Ctx, state: State, says: 'fisher' | 'captain' | null, clock: number, since: number): void {
  const { w, h } = IN;
  slab(ctx, '#a8663c', 0, 0, w, h);
  poly(ctx, '#c98648', 66, 0, 178, 0, 214, h, 30, h);
  poly(ctx, '#e2a45c', 98, 0, 146, 0, 168, h, 76, h);
  for (let x = 14; x < w; x += 28) slab(ctx, 'rgba(90,40,34,0.28)', x, 0, 2, h);
  // Thirty years of them, and every one for the same foot.
  for (const [r, y] of [30, 58, 86].entries()) {
    for (let i = 0; i < 14; i++) {
      const [L, l, d] = BOOTS[(i * 5 + r * 2) % 6];
      const x = 4 + i * 17 + ((r * 7) % 9);
      if (hash01(i + r * 20, 91) > 0.9) continue;
      picture(ctx, BOOT, { L, l, d, s: '#2c1c2a' }, x, y - 16);
    }
    slab(ctx, '#6a3428', 0, y, w, 4);
    slab(ctx, '#e8b06a', 0, y, w, 1);
    slab(ctx, 'rgba(70,28,36,0.35)', 0, y + 4, w, 4);
  }
  // The lamp between them.
  slab(ctx, '#4a2430', 121, 0, 2, 10);
  poly(ctx, '#3f6f5a', 110, 18, 118, 8, 126, 8, 134, 18);
  poly(ctx, '#6fa882', 110, 18, 118, 8, 121, 8, 118, 18);
  slab(ctx, '#fff3c0', 114, 18, 16, 4);
  glow(ctx, 122, 22, state === 'fond' ? 86 : 64, '255,226,140');

  const near = state === 'fond' ? 6 : 0;
  const breath = (i: number) => (Math.sin(clock * 1.8 + i) > 0.2 ? 2 : 0);
  const talks = (who: 'fisher' | 'captain') => (says === who ? mouthAt({ talking: true, clock }) : 0);
  const blinks = (i: number) => Math.sin(clock * 1.6 + i) > 0.985;
  // Him, in the best of his jerseys, which is the jersey.
  {
    const [x, y] = [62 + near, breath(0)];
    poly(ctx, '#1e2c3c', x - 40, h, x - 34, 88 + y, x - 18, 76 + y, x + 20, 76 + y, x + 34, 88 + y, x + 38, h);
    poly(ctx, '#3f7a94', x - 38, h, x - 32, 89 + y, x - 17, 78 + y, x + 19, 78 + y, x + 32, 89 + y, x + 36, h);
    poly(ctx, '#5f9db4', x - 38, h, x - 32, 89 + y, x - 17, 78 + y, x - 8, 78 + y, x - 22, 92 + y, x - 26, h);
    for (const q of [90, 102]) slab(ctx, '#e6eeea', x - 32, q + y, 64, 4);
    for (const q of [90, 102]) slab(ctx, '#a9bcc6', x + 18, q + y, 16, 4);
    const him = head('fisher', state, talks('fisher'), blinks(0));
    stamp(ctx, him.canvas, x, 94 + y + (state === 'shy' && says !== 'fisher' ? 2 : 0), him.ox, him.oy);
    // He has been out in it since 1996.
    if (state !== 'fond') for (let i = 0; i < 3; i++) {
      const k = (clock * 0.7 + i / 3) % 1;
      slab(ctx, '#cfeaf2', x - 22 + i * 20, 42 + i * 6 + k * k * 46, 2, 4);
    }
  }
  // Her, in what she has worn to be looked at in all weathers.
  {
    const [x, y] = [184 - near, breath(2)];
    poly(ctx, '#5a3418', x - 40, h, x - 36, 90 + y, x - 20, 78 + y, x + 20, 78 + y, x + 36, 88 + y, x + 42, h);
    poly(ctx, '#f2c23c', x - 38, h, x - 34, 91 + y, x - 19, 80 + y, x + 19, 80 + y, x + 34, 89 + y, x + 40, h);
    poly(ctx, '#ffde72', x - 38, h, x - 34, 91 + y, x - 19, 80 + y, x - 8, 80 + y, x - 24, 94 + y, x - 28, h);
    poly(ctx, '#cc8f22', x + 24, 90 + y, x + 34, 89 + y, x + 40, h, x + 28, h);
    poly(ctx, '#48618c', x - 12, 78 + y, x + 12, 78 + y, x + 2, 94 + y, x - 4, 94 + y);
    slab(ctx, '#a5661f', x - 2, 94 + y, 2, 30);
    slab(ctx, '#ffd766', x - 6, 100 + y, 8, 4);
    const her = head('captain', state, talks('captain'), blinks(2));
    stamp(ctx, her.canvas, x, 88 + y, her.ox, her.oy);
  }
  // What they lean on, and what is on it.
  slab(ctx, '#4a2430', 0, 108, w, 2);
  slab(ctx, '#e0a860', 0, 110, w, 4);
  slab(ctx, '#a86a3c', 0, 114, w, h - 114);
  picture(ctx, FLOWERS, FLOWERS_PAINT, 2, 76);
  // His stays where it is. Hers is the one that goes over, and it is for him.
  const k = state === 'shy' ? 0 : state === 'over' ? Math.min(1, Math.max(0, since - 0.3) / 0.7) : 1;
  const slid = Math.round((146 - k * 32) / 2) * 2;
  const pull = state === 'fond' ? 14 : 0;
  hand(ctx, 1, 92 + pull, 110, JERSEY, '#e8b490', '#a56a4c');
  if (state === 'shy') hand(ctx, -1, 172, 110, OILSKIN, '#f8c8a8', '#bd7a62');
  else hand(ctx, -1, slid + (state === 'over' ? 20 : 12), 110, OILSKIN, '#f8c8a8', '#bd7a62');
  cup(ctx, 1, slid - (state === 'fond' ? 2 : 0), 110, clock, state === 'fond' ? 8 : 0);
  cup(ctx, 0, state === 'fond' ? 132 : 222, 110, clock, state === 'fond' ? -8 : 0);
}

/* A hand resting on the sill, thumb underneath: S skin, s its shade, k the line round it. */
const HAND = rowsOf(`
  kkkkkk...
  SSSSSSkk.
  SSSSSSSSk
  SSSSssssk
  SSSSSSSSk
  SSSsssskk
  kSSSSkk..
  .kkkk....`);
const HAND_LEFT = HAND.map(row => [...row].reverse().join(''));

/** A sleeve along the sill, cuffed, with a hand on the end of it. */
function hand(ctx: Ctx, dir: 1 | -1, x: number, y: number, [shade, plain, lit]: readonly [string, string, string], skin: string, dark: string): void {
  const at = (d: number, down: number) => [x - dir * d, y + down] as const;
  poly(ctx, '#2c1c2a', ...at(48, -12), ...at(38, -18), ...at(8, -13), ...at(8, 6), ...at(34, 10), ...at(46, 8));
  poly(ctx, plain, ...at(46, -10), ...at(38, -16), ...at(10, -11), ...at(10, 4), ...at(34, 8), ...at(44, 6));
  poly(ctx, lit, ...at(46, -10), ...at(38, -16), ...at(10, -11), ...at(10, -7), ...at(38, -11), ...at(44, -7));
  poly(ctx, shade, ...at(10, -1), ...at(36, 1), ...at(44, -3), ...at(44, 6), ...at(34, 8), ...at(10, 4));
  slab(ctx, shade, Math.min(x - dir * 14, x - dir * 10), y - 12, 4, 16);
  picture(ctx, dir > 0 ? HAND : HAND_LEFT, { S: skin, s: dark, k: '#2c1c2a' }, x - 9 - dir * 2, y - 12);
}

/** The glass, with the weather on the outside of it. */
function glass(ctx: Ctx, clock: number): void {
  const { w, h } = IN;
  for (const [x, wide] of [[40, 16], [62, 6], [176, 22]]) poly(ctx, 'rgba(230,246,250,0.13)', x + 40, 0, x + 40 + wide, 0, x + wide - 20, h, x - 20, h);
  // Drops that stay, and some that have made up their minds.
  for (let i = 0; i < 26; i++) {
    const [x, y] = [Math.round(hash01(i, 93) * (w / 2)) * 2, Math.round(hash01(i, 94) * (h / 2)) * 2];
    slab(ctx, 'rgba(60,70,100,0.4)', x, y + 2, 4, 2);
    slab(ctx, 'rgba(226,242,248,0.85)', x, y, 2 + (i % 2) * 2, 2);
  }
  for (let i = 0; i < 9; i++) {
    const long = h + 90;
    const y = ((hash01(i, 95) * long + clock * (26 + hash01(i, 96) * 40)) % long) - 40;
    const x = Math.round((hash01(i, 97) * w + Math.sin(y * 0.08 + i) * 3) / 2) * 2;
    slab(ctx, 'rgba(214,234,244,0.34)', x, y - 26, 2, 26);
    slab(ctx, 'rgba(236,248,252,0.9)', x, y, 2, 6);
    slab(ctx, 'rgba(60,70,100,0.45)', x + 2, y + 2, 2, 4);
  }
}

/** `age` is how long the picture has been up, `since` how long this has been said for. */
export function drawTeatime(ctx: Ctx, line: LineKey, says: 'fisher' | 'captain' | null, clock: number, age: number, since: number): void {
  const { x, y, w, h } = PHOTO;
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
      window(ctx, STATES[line] ?? 'fond', says, clock, since);
      glass(ctx, clock);
      ctx.restore();
    });
    for (const [cx, cy, sx, sy] of [[x - 2, y - 2, 1, 1], [x + w + 2, y - 2, -1, 1], [x - 2, y + h + 2, 1, -1], [x + w + 2, y + h + 2, -1, -1]] as const) {
      poly(ctx, '#3a2834', cx, cy, cx + 22 * sx, cy, cx, cy + 22 * sy);
      poly(ctx, '#7a5a5c', cx, cy, cx + 16 * sx, cy, cx, cy + 16 * sy);
    }
  });
}

/** For the test. */
export const TEA: readonly Drawing[] = [
  ...drawings(HIS, JAUME, JAUME_MOUTH[1], JAUME_MOUTH[2], JAUME_SMILES, JAUME_DOWN, JAUME_GLAD),
  ...drawings(HERS, CAPTAIN, CAPTAIN_MOUTH[1], CAPTAIN_MOUTH[2], CAPTAIN_SMILES, CAPTAIN_AWAY, CAPTAIN_GLAD)
];
