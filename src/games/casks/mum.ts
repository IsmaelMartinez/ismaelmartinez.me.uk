/**
 * Paco's mother, at home, on the telephone in her kitchen: a photograph in the
 * corner of the picture for as long as the call lasts. She is made the way the
 * others are, larger, because nobody looks at her from across a street.
 */
import { drawHat } from './animals';
import * as body from './body';
import { DENIM, SKIN as HIS_SKIN, WHITE, type Spot } from './body';
import { mouthAt, rgb, Sheet, type Paint, type Picture, type Ramp } from './figure';
import type { LineKey } from './lines/en';
import { crease, facet } from './planes';
import { glow, oval, poly, slab, stamp, within, type Ctx } from './pixels';
import { cask, foot, HEAD as FACE, jacket, OPEN as SAYS, PAINT as BODY } from './paco';
import { draw, drawings, rowsOf, type Drawing } from './puppet';
import type { Story } from './story';
import { picture } from './tones';

/** The photograph, in units of the picture: the paper, and the kitchen inside it. */
const PHOTO = { x: 416, y: 8, w: 214, h: 124 };
const IN = { x: PHOTO.x + 10, y: PHOTO.y + 10, w: PHOTO.w - 20, h: PHOTO.h - 20 };
/** Where her words begin, under it, and the middle of them. */
export const MUM_WORDS = { x: PHOTO.x + PHOTO.w / 2, y: PHOTO.y + PHOTO.h + 5 } as const;

/** What is said on the telephone before the questions start and after they are over. */
const CALL: readonly LineKey[] = ['mum.hello', 'mum.fine', 'mum.eaten', 'mum.again', 'mum.morag', 'tell.mum.bye', 'tell.mum.bye2', 'tell.mum.bye3', 'tell.mum.bye4', 'tell.mum.bye5', 'idle.mum'];
export const onThePhone = (s: Story, line: LineKey | null): boolean => s.place === 'harbour' && (s.talk === 'mum' || (!!line && CALL.includes(line)));
/** The same, from when he puts his money in, or somebody else's. */
export const inTheBox = (s: Story, line: LineKey | null, cue: string | null = null): boolean => onThePhone(s, line) || (s.place === 'harbour' && (line === 'mum.charges' || cue === 'ring'));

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
const PAINT: Readonly<Record<string, Paint>> = {
  H: rgb('#8a5a48'), h: rgb('#613a38'), x: rgb('#3f2630'), g: rgb('#c9bcb8'), S: rgb('#f4c4a0'), s: rgb('#dc9f80'), d: rgb('#b4745f'), l: rgb('#8a4c48'), b: rgb('#4a2a30'),
  e: [255, 253, 246], k: [34, 24, 40], r: rgb('#ee9484'), n: rgb('#ffd9b8'), o: rgb('#fffaf0'), R: rgb('#c9364a'), M: [88, 24, 38], T: [218, 98, 96], E: [250, 244, 232]
};
/** Her skin, her housecoat and the gingham over it. */
const SKIN = body.mat('#6b382c #ad6a56 #eeb08c #ffd6b4');
const COAT = body.mat('#21364e #40728f #5f9fb8 #8cc4d6');
const APRON = body.mat('#7a2a3c #c98592 #f2aea4 #fffdf4');
const RED = rgb('#c9364a');
const FLOWER = rgb('#fff2c0');
/** From the bottom of the picture to her shoulders. */
const TALL = 21;
const BAKELITE: Ramp = [rgb('#7f7596'), rgb('#443b56'), rgb('#231c30')];
const WOOD: Ramp = [rgb('#eabb78'), rgb('#c28646'), rgb('#7e4c2c')];
const BOWL: Ramp = [rgb('#fffaea'), rgb('#e6d6bc'), rgb('#a8927f')];

/** Up in arms, telling the receiver to its face, stirring, looking in the oven, shouting to the rest of the house, and a hand on her heart, which does not last. */
export type Mood = 'up' | 'point' | 'stir' | 'oven' | 'away' | 'heart';
const MOODS: Partial<Record<LineKey, Mood>> = {
  'mum.hello': 'up', 'mum.again': 'point', 'idle.mum': 'point', 'tell.mum.food': 'point', 'food.war': 'up', 'food.lentil': 'point', 'tell.mum.money': 'up', 'money.war': 'heart', 'tell.mum.casks': 'point', 'casks.coat': 'up',
  'tell.mum.home': 'oven', 'home.oil': 'point', 'tell.mum.boot': 'up', 'mboot.rinsed': 'heart', 'tell.mum.sliced': 'up', 'sliced.knew': 'point', 'tell.mum.church': 'up',
  'tell.mum.bread': 'heart', 'bread.rubbed': 'heart', 'bread.oil': 'heart', 'bread.after': 'heart', 'bread.fine': 'away', 'church.good': 'heart', 'tell.mum.bye': 'heart'
};
export const moodFor = (line: LineKey | null): Mood => (line && MOODS[line]) || 'stir';

type At = readonly [number, number];
/** For each mood: the near elbow and hand, which has the receiver, and the far ones, which have the spoon if there is an end of it to give. */
export const ARMS: Record<Mood, readonly [At, At, At, At, At | null]> = {
  up: [[-14, 13], [-8, -4], [15, 6], [15, -7], [18, -22]],
  // The receiver up where it can hear, and the spoon under it, at whoever is in there.
  point: [[-17, 8], [-21, -6], [15, 13], [6, 16], [-16, 13]],
  stir: [[-14, 13], [-8, -4], [16, 13], [12, 3], [15, 14]],
  oven: [[15, 13], [9, -2], [-15, 13], [-25, 16], null],
  away: [[-15, 13], [-16, 1], [15, 6], [16, -7], [18, -21]],
  heart: [[-14, 13], [-8, -4], [14, 14], [1, 9], null]
};

/* Her hands, which are larger than anybody's in the street: shut round something, and laid flat, both to the right. */
const HANDS = {
  fist: ['.kkkk..', 'kllllk.', 'klskkkk', 'klssssk', 'ksskkkk', 'ksssdk.', '.kkkk..'],
  flat: ['.kkkk...', 'kllllkk.', 'klssssskk', 'kssskkkkk', 'kssssssdk', '.kkkkkkk.']
} as const;
const fingers = (sheet: Sheet, kind: keyof typeof HANDS, [x, y]: Spot, back = false): void => body.stamp(sheet, HANDS[kind], x - (back ? 5 : 3), y - 3, SKIN, back);

/** Her housecoat with its flowers and its white collar, and the apron with a red edge. */
function housecoat(sheet: Sheet, up: number): void {
  const on = body.torso(sheet, { top: [0, up + 2], hem: [0, 1], sh: 11.5, waist: 9.5, low: 11.5 }, COAT);
  for (const [x, y] of [[-9, 8], [-10, 17], [-8, 13], [8, 9], [9, 15], [7, 19]]) {
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (body.has(on, x + dx, up + y + dy)) sheet.dot(x + dx, up + y + dy, FLOWER);
  }
  const apron = body.both(body.poly([-5, up + 5], [5, up + 5], [5.5, up + 11], [8, up + 11], [8.5, 2], [-8.5, 2], [-8, up + 11], [-5.5, up + 11]), on);
  body.paint(sheet, apron, APRON, { flat: 3, patch: true });
  for (let y = up + 5; y < 1; y++) {
    for (let x = -9; x <= 9; x++) {
      const checks = +((x + 100) % 4 < 2) + +((y + 100) % 4 < 2);
      if (checks && body.has(apron, x, y)) sheet.dot(x, y, APRON[3 - checks]);
    }
  }
  for (const k of [[-5, up + 5, -5, up + 11], [4, up + 5, 4, up + 11], [-8, up + 11, -8, 1], [7, up + 11, 7, 1], [-8, up + 11, 7, up + 11], [-4, up + 14, 3, up + 14], [-4, up + 14, -4, up + 18], [3, up + 14, 3, up + 18], [-4, up + 18, 3, up + 18]]) {
    crease(sheet, RED, k[0], k[1], k[2], k[3]);
  }
  body.paint(sheet, body.poly([-7, up + 2], [-1, up + 2], [-3, up + 7]), WHITE, { flat: 3 });
  body.paint(sheet, body.poly([1, up + 2], [7, up + 2], [3, up + 7]), WHITE, { flat: 2 });
}

/** `lift` is what she says it with, or how far round the bowl she has got. */
export function motherAs(mood: Mood, mouth: 0 | 1 | 2, lift: number, breath: number, shut: boolean): Picture {
  const sheet = new Sheet(-1, 72, 66);
  const up = -TALL - breath;
  const [ne, nh, fe, fh, tip] = ARMS[mood];
  const by = mood === 'stir' || mood === 'heart' || mood === 'oven' ? 0 : lift;
  const round = mood === 'stir' ? lift : 0;
  /** An arm of hers, rolled up, and where its hand is to go. */
  const arm = (x: number, e: At, h: At, rise = 0, far = false): Spot => {
    const elbow: Spot = [e[0], up + e[1]];
    const hand: Spot = [h[0], up + h[1] - rise];
    const [dx, dy] = [elbow[0] - hand[0], elbow[1] - hand[1]];
    const wrist = body.go(hand, [dx, dy], Math.min(0.5, 2 / (Math.hypot(dx, dy) || 1)));
    body.arm(sheet, { shoulder: [x, up + 6], elbow, wrist, sleeve: COAT, skin: SKIN, widths: [7.6, 6.8, 5.8], to: 0.5, far });
    return hand;
  };
  const spoon = () => {
    if (!tip) return;
    const [x, y] = [tip[0] + round, up + tip[1] - by];
    const [hx, hy] = [fh[0] + round, up + fh[1] - by];
    const [bx, ey] = [hx + (hx - tip[0]) * 0.4, hy + (hy - (up + tip[1] - by)) * 0.4];
    sheet.next();
    crease(sheet, WOOD[2], bx + 1, ey, x + 1, y);
    crease(sheet, WOOD[0], bx, ey, x, y);
    sheet.next();
    if (mood === 'point') {
      facet(sheet, WOOD[1], x + 1, y - 2, x - 5, y - 3, x - 8, y - 1, x - 8, y + 2, x - 5, y + 3, x + 1, y + 2);
      facet(sheet, WOOD[0], x + 1, y - 2, x - 5, y - 3, x - 8, y - 1, x - 8, y, x + 1, y - 1);
      facet(sheet, WOOD[2], x - 6, y, x - 1, y, x - 2, y + 2, x - 5, y + 2);
    } else {
      facet(sheet, WOOD[1], x - 1, y + 2, x - 3, y - 1, x - 3, y - 5, x - 1, y - 7, x + 2, y - 7, x + 4, y - 5, x + 4, y - 1, x + 2, y + 2);
      facet(sheet, WOOD[0], x - 1, y + 2, x - 3, y - 1, x - 3, y - 5, x - 1, y - 7, x, y - 7, x - 1, y - 4);
      facet(sheet, WOOD[2], x + 1, y - 5, x + 3, y - 4, x + 3, y - 1, x + 1, y + 1);
    }
  };
  const far = () => {
    const at = arm(8, fe, [fh[0] + round, fh[1]], by, true);
    fingers(sheet, 'fist', at, at[0] < fe[0]);
  };
  // One hand on the cooker to bend down by, so it is the other one that has the receiver.
  const bent = mood === 'oven';
  const front = mood !== 'up' && mood !== 'away' && !bent;
  if (bent) {
    fingers(sheet, 'flat', arm(-9, fe, fh), true);
  } else if (!front) {
    spoon();
    far();
  }
  housecoat(sheet, up);
  let rows = HEAD;
  if (mood === 'up' || mood === 'point') rows = [...rows.slice(0, 9), ...BROWS_UP, ...rows.slice(12)];
  if (shut || mood === 'heart' || mood === 'away') rows = [...rows.slice(0, 12), ...EYES_SHUT, ...rows.slice(15)];
  if (mouth) rows = [...rows.slice(0, 19), ...OPEN[mouth], ...(mouth === 1 ? rows.slice(21) : [])];
  // To the receiver's face, or to the oven, and either is on the other side.
  const turned = mood === 'point' || bent;
  if (turned) rows = rows.map(r => [...r].reverse().join(''));
  draw(sheet, PAINT, rows, bent ? -15 : turned ? -11 : -13, up - 20 + (mood === 'heart' ? 1 : bent ? 4 : 0));
  if (mood === 'heart') {
    fingers(sheet, 'flat', arm(8, fe, fh), true);
  } else if (front) {
    spoon();
    far();
  }
  if (mood === 'stir') {
    // What is in it is nobody's business until it is on the table.
    sheet.next();
    sheet.box(5, up + 12, 21, 2, BOWL[0]);
    sheet.box(21, up + 13, 5, 1, BOWL[2]);
    sheet.next();
    facet(sheet, BOWL[1], 6, up + 14, 25, up + 14, 24, up + 18, 20, up + 23, 11, up + 23, 7, up + 18);
    facet(sheet, BOWL[0], 6, up + 14, 11, up + 14, 11, up + 18, 13, up + 23, 11, up + 23, 7, up + 18);
    facet(sheet, BOWL[2], 20, up + 14, 25, up + 14, 24, up + 18, 20, up + 23, 17, up + 23, 20, up + 18);
    sheet.box(7, up + 16, 4, 2, rgb('#8fc8da'));
    sheet.box(11, up + 16, 9, 2, rgb('#5f9fb8'));
    sheet.box(20, up + 16, 4, 2, rgb('#3f6f90'));
  }
  // The receiver, and the hand that has it.
  arm(bent ? 8 : -9, ne, nh, 0, bent);
  const [hx, hy] = [nh[0], up + nh[1]];
  sheet.next();
  // An ear, a mouth and a handle, all of it cast in one.
  facet(sheet, BAKELITE[1], hx - 2, hy - 8, hx, hy - 10, hx + 5, hy - 10, hx + 5, hy - 5, hx + 2, hy - 5, hx + 2, hy + 5, hx + 6, hy + 5, hx + 6, hy + 9, hx, hy + 9, hx - 2, hy + 7);
  facet(sheet, BAKELITE[0], hx - 2, hy - 8, hx, hy - 10, hx + 5, hy - 10, hx + 5, hy - 9, hx, hy - 8, hx - 1, hy + 7, hx - 2, hy + 7);
  sheet.box(hx + 4, hy - 9, 1, 4, BAKELITE[2]);
  sheet.box(hx + 1, hy + 8, 5, 1, BAKELITE[2]);
  fingers(sheet, 'fist', [hx, hy], bent);
  return sheet.finish();
}

const kept = new Map<string, Picture>();
function mother(mood: Mood, talking: boolean, clock: number): Picture {
  const mouth = talking ? mouthAt({ talking, clock }) : 0;
  const key = [mood, mouth, mood === 'stir' ? Math.round(Math.sin(clock * 3.4) * 2) : talking ? Math.round(Math.sin(clock * 6) * 1.5) : 0, Math.sin(clock * 1.9) > 0.3 ? 1 : 0, Math.sin(clock * 1.7) > 0.98] as const;
  const name = key.join();
  let made = kept.get(name);
  if (!made) kept.set(name, (made = motherAs(...key)));
  return made;
}

const DINNER = `
  ......hh......
  ....hhwwww....
  ..hhwwwwwwdd..
  .hwwwwwwwwwwd.
  kkkkkkkkkkkkkk
  hhwwwwwwwwwwdd
  .kwwwwwwwwddk.
  ...kddddddk...`;
const DINNER_PAINT = { h: '#ffffff', w: '#f3ece6', d: '#b9a2a0', k: '#8a3a28' };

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
  picture(ctx, DINNER, DINNER_PAINT, 155, 74);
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

/** Something hung in curls between two points: a bead of dark and one of light for each turn, and a line of ink behind the lot. */
function coil(ctx: Ctx, size: number, at: (k: number) => At, long: number, light: string, dark: string, ink: string): void {
  const n = Math.round(long / (size * 0.8));
  const spots = Array.from({ length: n + 1 }, (_, i) => at(i / n).map(v => Math.round(v / 2) * 2) as unknown as At);
  for (const [x, y] of spots) slab(ctx, ink, x - size, y - size, size * 2, size * 2, size > 2 ? 3 : 0);
  spots.forEach(([x, y], i) => slab(ctx, i % 2 ? dark : light, x - size + 2, y - size + 2, size * 2 - 4, size * 2 - 4));
}

/** The cord, which hangs in one long bend from the telephone to her hand. */
function cord(ctx: Ctx, [x1, y1]: At, clock: number): void {
  const deep = 26 + Math.sin(clock * 1.6) * 2;
  coil(ctx, 4, k => [26 + (x1 - 26) * k - Math.sin(k * Math.PI) * 6, 54 + (y1 - 54) * k + Math.sin(k * Math.PI) * deep], Math.abs(x1 - 26) + deep * 1.5, '#a99fc0', '#5f5478', '#241e30');
}

/** Two of the relatives, who have heard their name, or somebody's. */
const EARS = `
  ....................gggg...
  ...................gggggg..
  ....hhhhhh.........gGGGgg..
  ..hhHHhhhhhh....ggggGGgggg.
  .hhHhhhhhhhhh..gggGGgggggGg
  .hHhhhhhhhhhh.gggGggggggggG
  hhhhhhhhhhhhhhggGgggggggggG
  hhhhhhhhhhhhhhggggggggggggG
  hhhhhhhhhhhhshgggggggggggsG
  hhhhhhhhhhhhsSgggggggggggsS
  .hhhhhhhhhhhhs.gggggggggggs
  .hhhhhhhhhhhhh.ggggggggggg.`;
const EARS_PAINT: Readonly<Record<string, Paint>> = { h: rgb('#5a3a3e'), H: rgb('#8a5a50'), g: rgb('#d3c8d2'), G: rgb('#a094b2'), s: rgb('#dc9f80'), S: rgb('#b4745f') };

/** `age` is how long the call has been in the picture. */
export function drawMum(ctx: Ctx, line: LineKey | null, talking: boolean, clock: number, age: number): void {
  const { x, y, w, h } = PHOTO;
  const mood = moodFor(line);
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
      const [mx, my] = [mood === 'oven' ? 108 : mood === 'point' ? 104 : 92, IN.h + 2];
      if (mood === 'oven') {
        // It is still in there, and still warm.
        slab(ctx, '#fff0b4', 152, 69, 34, 20, 3);
        slab(ctx, '#ffd35c', 152, 87, 34, 2);
        picture(ctx, DINNER, DINNER_PAINT, 155, 74);
        glow(ctx, 168, 82, 40, '255,220,130');
      }
      const { canvas, ox, oy } = mother(mood, talking, clock);
      const [, hold] = ARMS[mood];
      telephone(ctx);
      stamp(ctx, canvas, mx, my, ox, oy);
      cord(ctx, [mx - (hold[0] + 5) * 2, my + (hold[1] + 8 - TALL) * 2], clock);
      if (mood === 'away') {
        const all = once('relatives', () => {
          const sheet = new Sheet(1, 36, 24);
          draw(sheet, EARS_PAINT, rowsOf(EARS), -14, -12);
          return sheet.finish();
        });
        stamp(ctx, all.canvas, 30, IN.h + 2, all.ox, all.oy);
      }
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
export const MUM: readonly Drawing[] = drawings(PAINT, HEAD, OPEN[1], OPEN[2], BROWS_UP, EYES_SHUT).concat(drawings(EARS_PAINT, EARS));

// ---------------------------------------------------------------- his end of it

/** Where he stands in the box in the harbour, in units. */
const CALLER = { x: 686, y: 300 } as const;
type Caller = { talking: boolean; casks: number; boot: boolean; shod?: boolean; hat?: boolean; clock: number };

function squeezed(p: Omit<Caller, 'clock'> & { mouth: 0 | 1 | 2; loud: boolean; blink: boolean }): Picture {
  const sheet = new Sheet(1, 48, 64);
  const shod = { boot: p.boot, shod: !!p.shod };
  // One leg in, bent, with a cask against the glass.
  body.leg(sheet, { hip: [-2, -11], knee: [-6, -13], ankle: [-3, -3], cloth: DENIM, far: true });
  if (p.casks) cask(sheet, -4, -11, true);
  foot(sheet, shod, 'far', { x: -3, up: 1, as: 'flat' });
  // The arm there is no use for, down beside him.
  body.arm(sheet, { shoulder: [6, -19], elbow: [7, -13], wrist: [6, -8], sleeve: body.MUSTARD, skin: HIS_SKIN, cuff: WHITE, grip: 'swing', far: true });
  body.neck(sheet, [0, -24], HIS_SKIN);
  jacket(sheet, false, { top: [0, -22], hem: [0, -10], sh: 7, waist: 5.8, low: 6.4 });
  const rows = rowsOf(FACE);
  if (p.mouth) rows.splice(-3, 3, ...rowsOf(SAYS[p.mouth]));
  if (p.loud || p.blink) {
    rows[8] = rows[8].replace(/l/g, 'S');
    rows[9] = rows[9].replace(/[wk]/g, 'l');
  }
  draw(sheet, BODY, rows, -6 + (p.loud ? 1 : 0), -40);
  // The receiver, at his ear, or a little way off it when that will do.
  const x = p.loud ? -8 : -6;
  sheet.next();
  sheet.box(x, -34, 2, 9, BAKELITE);
  sheet.box(x, -35, 4, 3, BAKELITE);
  sheet.box(x, -27, 5, 3, BAKELITE);
  body.arm(sheet, { shoulder: [-5, -19], elbow: [-7, -14], wrist: [x + 1, -27], sleeve: body.MUSTARD, skin: HIS_SKIN, widths: [6, 5.2, 4.4], cuff: WHITE, grip: 'fist' });
  return sheet.finish();
}

/** The leg that will not go in, with what is down it. */
function outside(casks: number, boot: boolean, shod: boolean): Picture {
  const sheet = new Sheet(1, 48, 64);
  body.leg(sheet, { hip: [1, -15], knee: [11, -12], ankle: [14, -3], cloth: DENIM, widths: [7.6, 6.4, 5] });
  if (casks > 1) cask(sheet, 12, -10, false);
  foot(sheet, { boot, shod }, 'near', { x: 14, up: 0, as: 'flat' });
  return sheet.finish();
}

const calls = new Map<string, Picture>();
const once = (name: string, make: () => Picture): Picture => calls.get(name) ?? calls.set(name, make()).get(name)!;

/** Paco in the telephone box, as far as he goes. What is of the box goes through `tinted`, which puts the weather on it. */
export function drawCaller(ctx: Ctx, p: Caller, line: LineKey | null, tinted: (draw: (c: Ctx) => void) => void): void {
  const { x, y } = CALLER;
  const loud = !p.talking && !!line && ['up', 'point', 'away'].includes(moodFor(line)) && line !== 'mum.hello';
  const look = { talking: p.talking, casks: p.casks, boot: p.boot, shod: !!p.shod, mouth: mouthAt(p), loud, blink: Math.sin(p.clock * 1.6) > 0.985 };
  tinted(c => {
    // Lit from the top, which is the only thing in it that works.
    slab(c, '#3f2434', 670, 220, 32, 74);
    slab(c, '#8fb4b4', 672, 222, 28, 68);
    poly(c, '#c4e0d4', 672, 222, 700, 222, 694, 262, 678, 262);
    slab(c, '#fff6cf', 678, 222, 16, 2);
    // The door, which stays open for as long as his leg does.
    poly(c, '#6b1a2c', 704, 214, 726, 220, 726, 306, 704, 298);
    poly(c, '#d9484a', 706, 217, 724, 222, 724, 303, 706, 296);
    for (let r = 0; r < 4; r++) poly(c, r % 2 ? '#a9ccd0' : '#c9e4e2', 710, 224 + r * 17, 720, 227 + r * 17, 720, 240 + r * 17, 710, 237 + r * 17);
  });
  const him = once(Object.values(look).join(), () => squeezed(look));
  within(ctx, 670, 220, 32, 74, () => {
    stamp(ctx, him.canvas, x, y - 6, him.ox, him.oy);
    const from = x - (loud ? 14 : 8);
    coil(ctx, 2, k => [from + Math.sin(k * 3) * 6 - k * 4, y - 60 + k * 40 + Math.sin(p.clock * 1.6) * k], 42, '#d9d0ea', '#5f5478', '#241e30');
  });
  tinted(c => {
    // The glass in front of him: two bars, where there is nothing to see, and the light on it.
    for (const by of [254, 272]) slab(c, '#c8383c', 670, by, 32, 2);
    slab(c, '#c8383c', 685, 256, 2, 36);
    slab(c, '#eef8f2', 672, 222, 2, 12);
    slab(c, '#eef8f2', 674, 222, 6, 2);
    slab(c, '#7a2030', 662, 293, 40, 5);
    slab(c, '#d9484a', 662, 293, 40, 1);
  });
  // There is no room in there for a hat as well.
  if (p.hat) drawHat(ctx, x, 192, null);
  const leg = once(`leg${p.casks}`, () => outside(p.casks, p.boot, !!p.shod));
  stamp(ctx, leg.canvas, x + 4, y + 4, leg.ox, leg.oy);
}
