/**
 * Whoever is at the bridge: Ramon, two and a half metres of troll who used to do
 * other people's tax returns, and a goat who has stayed for the conversation.
 */
import { DUSK, ramp, rgb, Sheet, SUN, towards, type Look, type Moment, type Paint, type Picture, type Ramp } from './figure';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';

type Paints = Readonly<Record<string, Paint>>;
type Point = readonly [number, number];

/** What he is doing, or having done to him. */
export type Mood =
  /** Waiting with his fists up, saying it, saying it with everything he has, and pleased with himself. */
  | 'guard' | 'verse' | 'roar' | 'gloat'
  /** Hit once, twice, three times, and four. */
  | 'ooh' | 'sits' | 'tooth' | 'weeps'
  /** Listening for something, feeling his face, feeling for his buttons, and putting a man in a burn. */
  | 'hears' | 'face' | 'buttons' | 'shoves'
  /** With a hand over each of somebody else's ears. */
  | 'covers'
  /** Before all that and after it. */
  | 'stands' | 'mild' | 'shy' | 'brush' | 'goes';
/** How much of it he is still wearing: his glasses crooked, his tie out, tears. */
export type Hurt = 0 | 1 | 2 | 3 | 4;
export interface Ramon { mood: Mood; hurt: Hurt; combed: boolean; scarf: boolean }

/*
 * M m n  moss, lit, plain and shaded     S s d D  a face like a wall, lit to dark    N p P  his nose
 * b  brows    l  a heavy lid    w k  his eyes    u  the nights    g L  reading glasses
 * o O  his mouth, and in it    t T  teeth    r  a tongue    e  an ear    f F y  flowers
 */
export const RAMON_HEAD = `
  ..........MMM..MM..............
  ......MMMmMMMmMMMMMm...........
  ....MMMmmmMMmmmMMmmmMm.........
  ...MMmmnmmmmnmmmmmmnmmm........
  ..MMmmmnmmnmmmnmmnmmmmnn.......
  ..MmmnmmSSmnmSSSmmSSmmnn.......
  ..mmnmSSSSSSSSSSSSSSSSmn.......
  ..mnsSSSSSSSSSSSSSSSSSsn.......
  ..nsSSSSSSSbbSSSSbbSSSSsd......
  e.dsSSSSbbbbbSSSSbbbbbSSd.s....
  eednsSSbbbSSSSSSSSSSbbbSd.sd...
  eeedsSSSlllllSSSSSlllllSdssd...
  deeedsSSwwkkwSSSSSwwkkwSdsdd...
  .deeedsSwwkkwsNNNsSwkkwSddd....
  ..deedsSsuuusNNNNNNsuusSSd.....
  ...ddsgggggggNNNNppNggggggg....
  ...dsSgLLwwwgNNNppppPgLwwwg....
  ...dsSsgLwwgSNNNppppPdgwwg.....
  ...dsSSsgggSSNNpppppPdsggsd....
  ...dsSSSSSSssdppppPPddsssSd....
  ...dssSSSSSSssdPPPPdssssSsd....
  ...ddssSSSoooooooooooooosSd....
  ....ddssSootSSSSSSSSStoossd....
  ....dddssooSSSSSSSSSSSoosd.....
  .....ddddsssSSSSSSSSSSsdd......
  .......dddddssssssssdddd.......`;
/** The same mouth for other occasions. Each takes the place of the last five rows. */
const MOUTHS = {
  half: `
  ...ddssSSSooooooooooooooSSd....
  ....ddssSotOOOOOOOOOOtosssd....
  ....dddssotOrrrrrrrOOtosSd.....
  .....ddddsooooooooooosSdd......
  .......dddddssssssssdddd.......`,
  wide: `
  ...ddssSSoooooooooooooooSSd....
  ....ddsSotOTTTTTTTTTOtoSSsd....
  ....ddssotOOOOOOOOOOOtossd.....
  ....dddssoOOrrrrrrrOOossd......
  .....dddssoorrrrrrroossdd......
  ......ddddsoooooooossddd.......
  .......dddddssssssssdd.........`,
  roar: `
  ...dsSSoooooooooooooooooSsd....
  ...dsSotOTTTTTTTTTTTTOtoSsd....
  ...ddsotOOOOOOOOOOOOOOtosd.....
  ....dsooOOOOOOOOOOOOOOoosd.....
  ....ddsoOOOrrrrrrrrOOOosd......
  ....dddsoOrrrrrrrrrrOosdd......
  .....dddsoottrrrrrttoosdd......
  ......ddddsooooooooosddd.......
  .......dddddssssssssdd.........`,
  smile: `
  ...ddsSoSSSSSSSSSSSSSSSoSsd....
  ....dssSoooSSSSSSSSSooosssd....
  ....dddssSootoooootooSSssd.....
  .....ddddssSSooooooSSSsdd......
  .......dddddssssssssdddd.......`,
  grin: `
  ...ddsoSSSSSSSSSSSSSSSSoSsd....
  ....dsoooooooooooooooooossd....
  ....ddsotTTTTTTTTTTTTtosSd.....
  .....dddsoorrrrrrrrooSsdd......
  .......ddddsoooooossdddd.......`,
  small: `
  ...ddssSSSSSSSSSSSSSSSSSSsd....
  ....ddssSSSSSoooooSSSSSsssd....
  ....dddsSSSSoOOOOOoSSSSsSd.....
  .....ddddssSSoooooSSSssdd......
  .......dddddssssssssdddd.......`
} as const;
/** His brows and his eyes: rows nine to fifteen. */
const EYES = {
  cross: `
  ..nsSSbbSSSSSSSSSSSSSSSbbd.....
  e.dsSSbbbbbSSSSSSSSbbbbbd.s....
  eednsSSSbbbbbSSSSbbbbbSSd.sd...
  eeedsSSSlllbbSSSSbbllllSdssd...
  deeedsSSwwwkkSSSSkkwwwwSdsdd...
  .deeedsSwwwkksNNNskkwwwSddd....
  ..deedsSsuuusNNNNNNsuusSSd.....`,
  round: `
  ..nsSSSSSbbbbSSSSbbbbSSSsd.....
  e.dsSSSbbbSSSSSSSSSSbbbSd.s....
  eednsSSSSwwwwSSSSSwwwwSSd.sd...
  eeedsSSSwwwwwwSSSwwwwwwSdssd...
  deeedsSSwwkkwwSSSwwkkwwSdsdd...
  .deeedsSwwkkwwNNNwwkkwwSddd....
  ..deedsSswwwwNNNNNNwwwwSSd.....`,
  shut: `
  ..nsSSSSSSSbbSSSSbbSSSSsd......
  e.dsSSSSbbbbbSSSSbbbbbSSd.s....
  eednsSSbbbSSSSSSSSSSbbbSd.sd...
  eeedsSSSllllSSSSSSllllSSdssd...
  deeedsSllllllSSSSllllllSdsdd...
  .deeedsSbbbbbsNNNsbbbbbSddd....
  ..deedsSsuuusNNNNNNsuusSSd.....`,
  glad: `
  ..nsSSSSbbbbSSSSSSbbbbSSsd.....
  e.dsSSSbbSSbbSSSSbbSSbbSd.s....
  eednsSSSSSSSSSSSSSSSSSSSd.sd...
  eeedsSSSSbbbSSSSSSSbbbSSdssd...
  deeedsSSbbSbbSSSSSbbSbbSdsdd...
  .deeedsSbSSSbsNNNsbSSSbSddd....
  ..deedsSsuuusNNNNNNsuusSSd.....`,
  away: `
  ..nsSSSSSSSbbSSSSbbSSSSsd......
  e.dsSSSSbbbbbSSSSbbbbbSSd.s....
  eednsSSbbbSSSSSSSSSSbbbSd.sd...
  eeedsSSSlllllSSSSSlllllSdssd...
  deeedsSSkkwwwSSSSSkkwwwSdsdd...
  .deeedsSkkwwwsNNNsSkkwwSddd....
  ..deedsSsuuusNNNNNNsuusSSd.....`
} as const;
/** What a mother can do in twenty minutes, down a telephone: rows one to eight. */
const COMBED = rowsOf(`
  ...............................
  .........MMMMMMMMMMm...........
  .....MMMMMmmmmMMMMMMmmm........
  ...MMMmmmmmmMmmmmmmMMmmmn......
  ..MMmmmmMMMnmmmmMMmmmmmmnn.....
  ..MmmmMMmmnSmmmmmmmMmmmmnn.....
  ..mmmMmmnnSSSSnnmmmmmmmmn......
  ..mnsnnSSSSSSSSSSSnnnnnsn......`);
const PAINT: Paints = Object.fromEntries(Object.entries({
  M: '#c3dc6a', m: '#86b04e', n: '#4f7f46', S: '#c4c8bd', s: '#a2a7a4', d: '#777a86', D: '#565468', N: '#dcbfb0', p: '#bf9896', P: '#92707c', b: '#4a6b3e', l: '#8d8f96', w: '#fffdf2', k: '#2a2036', u: '#8a8698',
  g: '#e0a83c', L: '#e4f6f6', o: '#4a3048', O: '#6a2338', t: '#fff3cf', T: '#f0dcae', r: '#d9727a', e: '#b08a94', f: '#fff6e4', F: '#ee8fb0', y: '#f6c84a'
}).map(([k, v]) => [k, rgb(v)]));
const FLOWER = ['.f.f. ffyff .fyf. .f.f.', '.F.F. FFyFF .FyF. .F.F.'].map(rowsOf);

const STONE = ramp('#a9aeaa', '#7d808a');
const FAR_STONE = ramp('#83858f', '#62626f');
const CLOTH = ramp('#eee4d4', '#c3b6be');
const FAR_CLOTH = ramp('#c9bcc4', '#a294a8');
const TROUSERS = ramp('#6a6c8c', '#484864');
const FAR_TROUSERS = ramp('#4c4c68', '#38364e');
const NAIL = rgb('#f6e2a4');
const TIE = [rgb('#f07a62'), rgb('#cf4440'), rgb('#96303f')] as const;
const TEAR = [rgb('#ffffff'), rgb('#8fd0ea')] as const;
const MOSS = [PAINT.M, PAINT.m, PAINT.n] as const;

/** A hand like a shovel, with what the job did to its nails. */
function hand(sheet: Sheet, [x, y]: Point, how: 'hangs' | 'fist' | 'open' | 'points' | 'flat' | 'palm', c: Ramp): void {
  const [hx, hy] = [Math.round(x), Math.round(y)];
  sheet.next();
  if (how === 'fist') {
    sheet.box(hx - 4, hy - 4, 9, 8, c);
    for (const dy of [-2, 0, 2]) sheet.box(hx + 1, hy + dy, 4, 1, c[2]);
    sheet.dot(hx + 4, hy - 4, NAIL);
    return;
  }
  if (how === 'points') {
    sheet.box(hx - 4, hy - 3, 8, 7, c);
    sheet.box(hx + 4, hy - 3, 6, 3, c);
    sheet.box(hx + 10, hy - 3, 2, 2, NAIL);
    for (const dy of [1, 3]) sheet.box(hx, hy + dy, 4, 1, c[2]);
    return;
  }
  if (how === 'open') {
    sheet.box(hx - 4, hy - 3, 9, 7, c);
    for (const [dx, h] of [[-4, 4], [-1, 6], [2, 5]]) {
      sheet.box(hx + dx, hy - 3 - h, 2, h, c);
      sheet.box(hx + dx, hy - 4 - h, 2, 1, NAIL);
    }
    sheet.box(hx + 5, hy - 2, 3, 2, c);
    sheet.dot(hx + 8, hy - 3, NAIL);
    return;
  }
  if (how === 'palm') {
    // Cupped, over something that is not to hear.
    sheet.box(hx - 3, hy - 4, 7, 8, c);
    for (const dx of [-2, 0, 2]) sheet.box(hx + dx, hy - 7, 2, 4, c);
    sheet.box(hx + 4, hy - 1, 2, 3, c);
    return;
  }
  if (how === 'flat') {
    sheet.box(hx - 4, hy - 3, 10, 6, c);
    for (const dy of [-2, 0, 2]) sheet.box(hx + 6, hy + dy, 1, 1, NAIL);
    for (const dy of [-1, 1]) sheet.box(hx + 1, hy + dy, 5, 1, c[2]);
    return;
  }
  sheet.box(hx - 4, hy - 3, 9, 6, c);
  for (const dx of [-4, -1, 2]) {
    sheet.box(hx + dx, hy + 3, 2, 4, c);
    sheet.box(hx + dx, hy + 6, 2, 1, NAIL);
  }
}

/** A sleeve that gave up at the elbow, and an arm that did not. */
function arm(sheet: Sheet, from: Point, elbow: Point, to: Point, how: Parameters<typeof hand>[2], near: boolean): void {
  const [skin, cloth] = near ? [STONE, CLOTH] : [FAR_STONE, FAR_CLOTH];
  sheet.limb(8, skin, ...elbow, ...to);
  sheet.limb(10, cloth, ...from, from[0] + (elbow[0] - from[0]) * 0.7, from[1] + (elbow[1] - from[1]) * 0.7);
  // Moss, on the shoulder, where he does not have to look at it.
  const [x, y] = [Math.round(from[0]), Math.round(from[1])];
  sheet.next();
  for (const [dx, dy, w, c] of [[-5, -5, 9, 0], [-6, -4, 11, 1], [-6, -3, 6, 1], [2, -3, 4, 2], [-5, -2, 3, 2], [0, -2, 2, 1], [-7, -2, 1, 1], [-4, -1, 2, 2], [-7, -1, 1, 2], [3, -2, 1, 2], [3, -1, 1, 1], [-3, -6, 4, 0]] as const) sheet.box(x + dx, y + dy, w, 1, MOSS[near ? c : Math.min(2, c + 1)]);
  hand(sheet, to, how, skin);
}

function leg(sheet: Sheet, near: boolean, hip: Point, foot: Point, bent = 0): void {
  const cloth = near ? TROUSERS : FAR_TROUSERS;
  const skin = near ? STONE : FAR_STONE;
  const long = Math.max(6.4, Math.hypot(foot[0] - hip[0], foot[1] - 4 - hip[1]) / 2 + 0.6);
  const [kx, ky] = joint(...hip, foot[0], foot[1] - 4, long, long, 1);
  sheet.limb(8, skin, kx, ky, foot[0], foot[1] - 4);
  sheet.limb(11, cloth, ...hip, kx + bent, ky);
  // Where they stop, which is not where they stopped when he bought them.
  sheet.next();
  for (let i = 0; i < 11; i++) sheet.box(kx + bent - 5 + i, ky + 4, 1, 1 + ((i * 7) % 3), cloth[i < 3 ? 0 : i > 7 ? 2 : 1]);
  sheet.next();
  sheet.box(foot[0] - 6, foot[1] - 4, 12, 5, skin);
  sheet.box(foot[0] + 6, foot[1] - 2, 5, 3, skin);
  sheet.join();
  for (const dx of [3, 6, 9]) {
    sheet.box(foot[0] + dx, foot[1] - 1, 2, 2, NAIL);
    sheet.dot(foot[0] + dx + 1, foot[1], towards(NAIL, DUSK, 0.3));
  }
}

/** His shirt, how much of him there is inside it, and the tie he hopes nobody has seen. `top` is where his neck is. */
function trunk(sheet: Sheet, top: number, hip: number, out: boolean, breath: number): void {
  const tall = hip - top;
  const across = (j: number): Point => {
    const k = j / tall;
    const belly = Math.sin(Math.min(1, k * 1.08) * Math.PI) ** 0.8;
    return [Math.round(-13 - belly * 5 - (k < 0.18 ? (k - 0.18) * -20 : 0) * -1), Math.round(13 + belly * (7 + breath) - (k < 0.14 ? (0.14 - k) * 40 : 0))];
  };
  sheet.next();
  const [lit, mid, dark] = CLOTH;
  for (let j = 0; j < tall; j++) {
    const [l, r] = across(j);
    for (let x = l; x <= r; x++) {
      const u = (x - l) / (r - l);
      let c: Paint = u < 0.24 - j * 0.002 ? lit : u < 0.66 ? mid : dark;
      if (u > 0.9) c = towards(dark, DUSK, 0.24);
      // Stripes, as he was asked to wear.
      if ((x + 40) % 5 === 0) c = towards(c, rgb('#8a96c4'), 0.34);
      sheet.dot(x, top + j, c);
    }
  }
  // It is a size too small, and has said so between the buttons.
  for (const [i, dy] of [[0, 0.5], [1, 0.68], [2, 0.86]] as const) {
    const y = top + Math.round(tall * dy);
    sheet.box(5, y - 2, 3, 1, dark);
    sheet.box(4, y - 1, 5, 2, STONE[1]);
    sheet.box(5, y + 1, 3, 1, STONE[0]);
    sheet.dot(6, y - 4, rgb('#fff6dc'));
    sheet.dot(7, y - 4, towards(dark, DUSK, 0.5));
    for (const [dx, w] of [[-2, 3], [10, 3]]) sheet.box(dx, y - 1 + (i % 2), w, 1, dark);
  }
  // Pens, in a pocket: a blue, a black and a red one that he never got over.
  sheet.box(-9, top + 9, 8, 7, lit);
  sheet.box(-9, top + 9, 8, 1, dark);
  sheet.box(-1, top + 10, 1, 6, dark);
  for (const [dx, c] of [[-8, '#4f7fb4'], [-6, '#3a3048'], [-4, '#d9443f']] as const) sheet.box(dx, top + 6, 1, 4, rgb(c));
  // A collar, one half of it up.
  sheet.next();
  for (let j = 0; j < 4; j++) {
    sheet.box(-2 + j, top - 1 + j, 6 - j, 1, lit);
    sheet.box(8, top - 1 + j, 7 - j, 1, mid);
  }
  sheet.next();
  const tie = (x: number, y: number, w: number, i: number) => {
    sheet.box(x, y, w, 1, i % 4 === 3 ? rgb('#ffd98a') : TIE[1]);
    sheet.dot(x, y, TIE[0]);
    sheet.dot(x + w - 1, y, TIE[2]);
  };
  for (let j = 0; j < 3; j++) tie(4 + (j > 1 ? 1 : 0), top + 1 + j, 5 - (j > 1 ? 2 : 0), 0);
  if (out) {
    // Over his shoulder, or out in front, which is a matter of public record.
    for (let j = 0; j < 19; j++) tie(5 + Math.round(Math.sin(j / 4) * 1.6 + j * 0.16), top + 4 + j, j < 14 ? 4 + Math.round(j / 6) : 19 - j, j);
  } else for (let j = 0; j < 8; j++) tie(4 - (j > 5 ? 0 : 0), top + 4 + j, 4 + Math.round(j / 5), j);
  // His belt, on its last hole, and string for the rest.
  const [l, r] = across(tall - 1);
  sheet.next();
  sheet.box(l, hip - 2, r - l + 1, 3, rgb('#5a3a34'));
  sheet.box(l, hip - 2, r - l + 1, 1, rgb('#8a5c48'));
  sheet.box(3, hip - 3, 5, 5, rgb('#e0a83c'));
  sheet.box(4, hip - 2, 3, 3, rgb('#5a3a34'));
}

/** Red and cream, and smelling of cow. */
function scarfOn(sheet: Sheet, top: number, swing: number): void {
  const [red, cream]: Ramp[] = [ramp('#d9443f', '#a92f42'), ramp('#fbf0d6', '#d8c0b4')];
  const band = (x: number, y: number, i: number, k: 0 | 1 | 2) => sheet.dot(x, y, (Math.floor(i / 4) % 2 ? cream : red)[k]);
  sheet.next();
  for (let x = -13; x <= 15; x++) {
    const sag = Math.round(4 - ((x - 1) / 9) ** 2);
    for (let j = 0; j < 8; j++) band(x, top - 5 + sag + j, x + 40 + (j >> 1), j < 2 ? 0 : j > 5 ? 2 : 1);
  }
  sheet.next();
  for (let j = 0; j < 24; j++) {
    const x = -9 + Math.round(Math.sin(j / 7 + swing) * 1.2);
    for (let i = 0; i < 10; i++) band(x + i, top + 2 + j, j, i < 2 ? 0 : i > 7 ? 2 : 1);
  }
  for (let i = 0; i < 10; i += 2) sheet.box(-9 + i + Math.round(Math.sin(24 / 7 + swing) * 1.2), top + 26, 1, 3, cream[1]);
}

function face(m: Moment, { mood, hurt, combed }: Ramon): string[] {
  const rows = rowsOf(RAMON_HEAD);
  const eyes = (of: keyof typeof EYES) => rows.splice(8, 7, ...rowsOf(EYES[of]));
  if (mood === 'roar' || mood === 'verse' || mood === 'guard' || mood === 'shoves' || mood === 'covers') eyes('cross');
  else if (mood === 'ooh' || mood === 'hears') eyes('round');
  else if (mood === 'weeps' || mood === 'gloat') eyes('glad');
  else if (mood === 'tooth') eyes('shut');
  else if (mood === 'buttons') eyes('shut');
  else if (mood === 'shy') eyes('away');
  if (m.blink && !['weeps', 'gloat', 'tooth', 'ooh', 'hears'].includes(mood)) eyes('shut');
  if (combed) rows.splice(0, 8, ...COMBED);
  const open = m.mouth;
  const mouth: keyof typeof MOUTHS | null =
    mood === 'roar' || mood === 'shoves' || mood === 'covers' ? (open ? 'roar' : 'wide')
    : mood === 'verse' ? (open === 2 ? 'roar' : open ? 'wide' : 'half')
    : mood === 'gloat' || mood === 'weeps' ? (open ? 'wide' : 'grin')
    : mood === 'ooh' || mood === 'hears' ? (open === 2 ? 'half' : 'small')
    : open === 2 ? 'wide' : open ? 'half' : mood === 'mild' || mood === 'shy' || mood === 'brush' ? 'smile' : null;
  if (mouth) rows.splice(-5, 5, ...rowsOf(MOUTHS[mouth]));
  if (hurt > 1 && !combed) {
    // His glasses have come down on one side.
    for (const j of [15, 16, 17, 18]) rows[j] = rows[j].slice(0, 5) + rows[j].slice(5, 13).replace(/[gLw]/g, 's') + rows[j].slice(13);
    const lens = ['ggggggg', 'gLLwwwg', '.gLwwg.', '..ggg..'];
    lens.forEach((r, i) => (rows[17 + i] = rows[17 + i].slice(0, 5) + [...r].map((c, q) => (c === '.' ? rows[17 + i][5 + q] : c)).join('') + rows[17 + i].slice(12)));
  }
  return rows;
}

export function ramon(m: Moment, how: Ramon): Picture {
  const { mood, hurt, combed, scarf } = how;
  const sheet = new Sheet(m.face, 116, 104);
  const down = mood === 'sits';
  const lean = mood === 'roar' ? 3 : mood === 'verse' || mood === 'shoves' ? 2 : mood === 'ooh' ? -3 : 0;
  const hip = down ? -8 : -20;
  const top = hip - 27 - m.breath + (mood === 'guard' ? Math.abs(m.lift) : 0);
  const step = m.phase === null ? 0 : Math.sin((m.phase / 8) * Math.PI);
  const up = m.phase === null ? 0 : Math.cos((m.phase / 8) * Math.PI);

  const reach = (near: boolean, elbow: Point, to: Point, hold: Parameters<typeof hand>[2]) => {
    const from: Point = [(near ? -13 : 15) + lean, top + 7];
    arm(sheet, from, [from[0] + elbow[0], from[1] + elbow[1]], [to[0] + lean, top + to[1]], hold, near);
  };
  const l = m.lift;
  // The far arm goes on first, with whatever it is doing.
  if (mood === 'guard') reach(false, [4, 9], [27, 9 - l * 2], 'fist');
  else if (mood === 'verse') reach(false, [9, 3], [35, 4 - l], 'points');
  else if (mood === 'roar') reach(false, [9, -7], [27, -21 - l], 'open');
  else if (mood === 'shoves') reach(false, [9, 2], [35, 6], 'open');
  else if (mood === 'covers') reach(false, [7, 8], [10, 13], 'palm');
  else if (mood === 'gloat') reach(false, [8, 9], [15, 20], 'flat');
  else if (mood === 'ooh') reach(false, [9, 0], [29, -9], 'open');
  else if (mood === 'hears') reach(false, [7, 9], [21, 25], 'hangs');
  else if (mood === 'buttons') reach(false, [8, 9], [11, 17 + l], 'fist');
  else if (mood === 'mild' || mood === 'shy') reach(false, [6, 10], m.talking && mood === 'mild' ? [27, 10 - l] : [9, 22], m.talking && mood === 'mild' ? 'open' : 'fist');
  else if (m.phase !== null) reach(false, [3, 11], [18 - step * 7, 22], 'fist');
  else if (m.talking) reach(false, [8, 6], [30, 8 - l], 'open');
  else reach(false, [4, 11], [20, 27], 'hangs');

  if (down) {
    leg(sheet, false, [6, -6], [30, 0]);
    leg(sheet, true, [-4, -6], [24, 0]);
  } else if (m.phase !== null) {
    leg(sheet, false, [6, hip + 4], [6 - step * 11, -Math.max(0, -up) * 4]);
    leg(sheet, true, [-6, hip + 4], [-3 + step * 11, -Math.max(0, up) * 4]);
  } else {
    const wide = mood === 'guard' || mood === 'roar' || mood === 'verse' || mood === 'shoves' ? 4 : 0;
    leg(sheet, false, [7, hip + 4], [10 + wide, 0]);
    leg(sheet, true, [-7, hip + 4], [-10 - wide, 0]);
  }
  trunk(sheet, top, hip, hurt > 2 && !combed, m.breath);

  const rows = face(m, how);
  const bow = mood === 'buttons' ? 4 : mood === 'shy' ? 2 : mood === 'tooth' ? 2 : mood === 'gloat' || mood === 'weeps' ? -2 : 0;
  const [hx, hy] = [-12 + lean * 2 + (mood === 'buttons' ? 3 : 0), top - 24 + bow];
  if (scarf) scarfOn(sheet, top, m.lift * 0.4);
  draw(sheet, PAINT, rows, hx, hy);
  // His other ear, which hears less well and hangs lower.
  if (combed) for (const [i, [x, y]] of ([[1, 4], [22, 3]] as const).entries()) draw(sheet, PAINT, FLOWER[i], hx + x - 1, hy + y);
  if (!combed) {
    // Something that has taken root.
    sheet.next();
    for (const [x, y, c] of [[12, -1, 'n'], [12, -2, 'n'], [13, -3, 'n'], [10, -5, 'F'], [11, -6, 'f'], [12, -6, 'F'], [13, -5, 'F'], [14, -4, 'F'], [11, -5, 'f'], [12, -4, 'F'], [12, -5, 'F'], [15, -2, 'm']] as const) sheet.dot(hx + x, hy + y, PAINT[c]);
  }
  if (hurt > 0 && !combed && mood !== 'roar') {
    // One tear that he would put down to the damp, and later more of them.
    sheet.next();
    const fall = (x: number, y: number, long: number) => {
      sheet.box(hx + x, hy + y, 2, long, TEAR[1]);
      sheet.box(hx + x, hy + y, 1, Math.max(1, long - 1), TEAR[0]);
    };
    fall(7, 15 + (m.breath ? 1 : 0), 2);
    if (hurt > 3 || mood === 'weeps') {
      fall(6, 14, 8);
      fall(23, 14, 6);
      fall(3 - l, 9 + l, 2);
      fall(28 + l, 8 - l, 2);
    }
  }

  // And the near one in front of him.
  if (mood === 'guard') reach(true, [-1, 11], [9, 12 + l * 2], 'fist');
  else if (mood === 'verse') reach(true, [-5, 10], [-6, 17], 'fist');
  else if (mood === 'roar') reach(true, [-9, -6], [-25, -20 - l], 'open');
  else if (mood === 'shoves') reach(true, [6, 8], [27, 12], 'open');
  else if (mood === 'covers') reach(true, [-8, 8], [-9, 13], 'palm');
  else if (mood === 'gloat') reach(true, [-4, 11], [6, 21 + l], 'flat');
  else if (mood === 'ooh') reach(true, [-6, 9], [0, 10], 'flat');
  else if (mood === 'sits') reach(true, [-4, 10], [-22, 27], 'flat');
  else if (mood === 'tooth') reach(true, [-6, 6], [-8, -4], 'flat');
  else if (mood === 'weeps') reach(true, [-6, 9], [2, 9 + l], 'flat');
  else if (mood === 'hears') reach(true, [-9, -1], [-14, -11], 'open');
  else if (mood === 'face') reach(true, [-7, 5], [-6, -5 + l], 'flat');
  else if (mood === 'buttons') reach(true, [-4, 11], [1, 15 - l], 'fist');
  else if (mood === 'brush') {
    reach(true, [-9, -3], [-13, -19 + l * 2], 'fist');
    sheet.next();
    sheet.box(-10, top - 27 + l * 2, 3, 8, rgb('#5d9448'));
    sheet.box(-12, top - 31 + l * 2, 7, 5, rgb('#b678ac'));
    sheet.box(-12, top - 31 + l * 2, 3, 3, rgb('#e6b4dc'));
  } else if (mood === 'mild' || mood === 'shy') reach(true, [-4, 12], [3, 23], 'fist');
  else if (m.phase !== null) reach(true, [-3, 11], [-15 + step * 9, 22], 'fist');
  else reach(true, [-4, 12], [-18, 28], 'hangs');
  void SUN;
  return sheet.finish();
}

/** All of him in a telephone box, which was built for somebody else: his cheek on the glass, his knees up, and a comb. */
function folded(m: Moment, combed: boolean): Picture {
  const sheet = new Sheet(1, 92, 112);
  const nod = m.talking ? Math.max(0, m.lift) : 0;
  // Knees out to both sides, since there is nowhere else.
  for (const [near, hx, kx, ky, fx] of [[false, 8, 25, -43, 17], [true, -5, -24, -41, -18]] as const) {
    const [cloth, skin] = near ? [TROUSERS, STONE] : [FAR_TROUSERS, FAR_STONE];
    sheet.limb(9, skin, kx, ky + 4, fx, -5);
    sheet.limb(12, cloth, hx, -24, kx, ky, kx - Math.sign(kx) * 1, ky + 16);
    sheet.next();
    for (let i = 0; i < 12; i++) sheet.box(kx - Math.sign(kx) - 6 + i, ky + 20, 1, 1 + ((i * 7) % 3), cloth[i < 3 ? 0 : i > 8 ? 2 : 1]);
    sheet.next();
    sheet.box(fx - 8, -4, 17, 5, skin);
    for (const dx of [-7, -3, 1, 5]) sheet.box(fx + dx, -1, 2, 2, NAIL);
  }
  trunk(sheet, -62, -24, false, m.breath);
  arm(sheet, [17, -55], [27, -44], [19, -70 + nod], 'fist', false);
  const rows = face(m, { mood: 'shy', hurt: 0, combed, scarf: false });
  // His head on one side, for want of height.
  const [hx, hy] = [-29, -88 + nod];
  draw(sheet, PAINT, rows, hx, hy, i => Math.round((i - 15) * 0.2));
  sheet.next();
  // Where he meets the glass there is more of him than there was.
  for (const [dy, w] of [[8, 2], [9, 3], [10, 4], [11, 4], [12, 5], [13, 5], [14, 5], [15, 4], [16, 4], [17, 3], [18, 2]] as const) sheet.box(hx - 2, hy + dy + 3, w, 1, dy > 14 ? PAINT.s : PAINT.S);
  // The receiver, which is lost in that hand.
  sheet.next();
  sheet.limb(3, ramp('#4a4358', '#2a2438'), hx + 29, hy + 4, hx + 32, hy + 9, hx + 31, hy + 17, hx + 26, hy + 20);
  hand(sheet, [19, -70 + nod], 'fist', FAR_STONE);
  if (combed) arm(sheet, [-13, -54], [-19, -44], [2, -43], 'flat', true);
  else {
    const y = -87 + m.lift * 3;
    arm(sheet, [-13, -54], [-26, -62], [-20, y + 4], 'fist', true);
    sheet.next();
    sheet.box(-16, y - 1, 14, 2, rgb('#7a3040'));
    for (let i = 0; i < 14; i += 2) sheet.box(-16 + i, y + 1, 1, 3, rgb('#b8485a'));
  }
  return sheet.finish();
}
/** The same man before a comb and after it. */
export const FOLDED: readonly [Look, Look] = [{ own: m => folded(m, false), tall: 1 }, { own: m => folded(m, true), tall: 1 }];

const looks = new Map<string, Look>();
/** One of him for each thing he does, since whoever is drawn is known by their look. */
export function ramonAs(how: Ramon): Look {
  const key = [how.mood, how.hurt, how.combed, how.scarf].join();
  let look = looks.get(key);
  if (!look) looks.set(key, (look = { own: (m: Moment) => ramon(m, how), tall: 1.15, wide: 1.5 }));
  return look;
}

/* ---- the goat ---- */

export type Goat = 'chews' | 'laughs' | 'bleats' | 'prays' | 'limp' | 'stares';

/*
 * W w v V  its coat, lit to dark      B b  a brown patch     n  its nose    Y k  an eye that lies on its side
 * m M T    its mouth      p  inside an ear
 */
const GOAT_HEAD = `
  ....WWWWw.....
  ..BWWWWWWw....
  .BBBWWWWWWw...
  BBBBBWWWWWww..
  bBBkkkkWWWWww.
  bBBYkkYWWWWWww
  vbBYYYYWWWWWWw
  vwbBBBWWWWWnnW
  .vwbbWWWWWWnnn
  ..vwwWWWWWwwnn
  ..vvwwwwwwwwww
  ...vvvwwwwwww.`;
const JAWS = {
  shut: `
  ....vvmmmmmmm.
  ....vvwwwwww..
  .....vvwww....`,
  side: `
  ....vvmmmmmmm.
  .....vvwwwwww.
  ......vvwww...`,
  open: `
  ....vvMMMMMMm.
  ....vMTTTTMm..
  ....vvwwwwww..
  .....vvwww....`,
  wide: `
  ...vvMMMMMMMMm
  ...vMMMMMMMMm.
  ...vMTTTTTMm..
  ....vwwwwwwv..
  .....vvwwv....`
} as const;
const GOAT_PAINT: Paints = Object.fromEntries(Object.entries({
  W: '#fffaec', w: '#e4d9d4', v: '#b5a7b4', V: '#85788c', B: '#c98a54', b: '#94603f', n: '#e8a49c', Y: '#ffd35c', k: '#2a2036', m: '#6a4450', M: '#5c1c34', T: '#e2817f', p: '#eba59c'
}).map(([k, v]) => [k, rgb(v)]));
const COAT: Ramp = [GOAT_PAINT.W, GOAT_PAINT.w, GOAT_PAINT.v];
const FAR_COAT: Ramp = [GOAT_PAINT.w, GOAT_PAINT.v, GOAT_PAINT.V];
const HORN = ramp('#c9b48e', '#8c7468');
const HOOF = rgb('#3a2c38');

export function goat(m: Moment, what: Goat): Picture {
  const sheet = new Sheet(m.face, 84, 74);
  const limp = what === 'limp';
  const glad = what === 'laughs';
  const y = limp ? 13 : 0;
  const hop = glad ? 1 + m.lift : 0;
  const line = (x: number, near: boolean, foot: number, lift = 0) => {
    const c = near ? COAT : FAR_COAT;
    sheet.limb(4, c, x, -13 - hop, x + (foot - x) * 0.4, -7 - lift);
    sheet.limb(3, c, x + (foot - x) * 0.4, -7 - lift, foot, -2 - lift);
    sheet.join();
    sheet.next();
    sheet.box(foot - 1, -1 - lift, 3, 2, HOOF);
  };
  if (limp) {
    // On its side, on purpose, with its legs straight out.
    for (const [x, d] of [[-9, 0], [-5, 2], [6, 0], [10, 2]]) {
      sheet.limb(3, d ? COAT : FAR_COAT, x, -4, x + 1, -17 + d);
      sheet.next();
      sheet.box(x, -20 + d, 3, 2, HOOF);
    }
  } else {
    line(-9, false, -8);
    line(7, false, glad ? 12 : 9, glad ? 5 : 0);
  }
  // A tail that is up whatever happens.
  sheet.limb(3, COAT, -14, -21 + y - hop, -17, -26 + y - hop - Math.abs(m.lift));
  // Its coat, which hangs in points along the bottom.
  sheet.next();
  const top = -25 - m.breath + y - hop;
  for (let i = -15; i < 12; i++) {
    const back = Math.round(Math.abs(i + 2) > 9 ? (Math.abs(i + 2) - 9) * 0.7 : 0);
    const long = 13 + ((i * 5 + 90) % 4) + (i > 5 ? 2 : 0);
    for (let j = back; j < long; j++) {
      const k = j / long;
      const patch = Math.hypot((i + 7) / 6, (j - 4) / 5) < 1;
      const c = patch ? (k > 0.45 ? 'b' : 'B') : k < 0.3 ? 'W' : k < 0.72 ? 'w' : 'v';
      sheet.dot(i, top + j, GOAT_PAINT[(i * 3 + 90) % 7 === 0 && k > 0.2 && !patch ? 'v' : c]);
    }
  }
  if (!limp) {
    line(-12, true, -13);
    line(4, true, glad ? 7 : 5, glad ? 8 : 0);
  }
  // Its head, on a neck with a beard to it.
  const toss = glad ? -4 : what === 'bleats' && m.mouth ? -1 : 0;
  const [hx, hy] = limp ? [9, -14] : [9 + (glad ? -2 : 0), -42 + toss - hop - m.breath];
  if (!limp) sheet.limb(8, COAT, 8, -19 - hop, 13, hy + 13);
  // Horns, back over its ears, with rings on them for each year it has been right.
  for (const [dx, c] of [[4, ramp('#8c7468')], [1, HORN]] as const) {
    sheet.limb(3, c, hx + dx + 3, hy + 1, hx + dx, hy - 5, hx + dx - 5, hy - 8, hx + dx - 9, hy - 6);
    for (const [x, py] of [[2, -1], [0, -4], [-3, -7]]) sheet.box(hx + dx + x, hy + py, 2, 1, HORN[2]);
  }
  sheet.limb(3, COAT, hx + 1, hy + 3, hx - 5, hy + 5 + (m.blink ? -1 : 0));
  sheet.dot(hx - 4, hy + 5, GOAT_PAINT.p);
  const rows = rowsOf(GOAT_HEAD);
  if (what === 'prays' || glad || limp || m.blink) {
    rows[4] = rows[4].replace(/k/g, 'B');
    rows[5] = rows[5].replace(/[kY]/g, glad ? 'b' : 'B');
    rows[6] = rows[6].replace(/Y/g, glad ? 'B' : 'k');
  }
  const chew = what === 'chews' && !m.talking;
  const jaw = rowsOf(JAWS[glad ? (m.mouth === 1 ? 'open' : 'wide') : m.mouth === 2 ? 'wide' : m.mouth ? 'open' : chew && m.lift ? 'side' : 'shut']);
  draw(sheet, GOAT_PAINT, [...rows, ...jaw], hx, hy);
  sheet.next();
  const by = hy + 11 + jaw.length;
  for (const [i, long] of [5, 7, 6, 4].entries()) for (let j = 0; j < long; j++) sheet.dot(hx + 5 + i - (j > 4 ? 1 : 0), by + j, i < 2 ? GOAT_PAINT.W : GOAT_PAINT.v);
  // The zip. It hangs out of the corner of its mouth, and it is nobody's business whose it was.
  if (!limp && !glad) {
    sheet.next();
    const swing = m.lift;
    for (let j = 0; j < 12; j++) {
      const x = hx + 11 + Math.round((swing * j) / 9);
      sheet.box(x, hy + 13 + j, 3, 1, rgb(j % 2 ? '#4a6fa8' : '#6a90c4'));
      sheet.dot(x + 1, hy + 13 + j, rgb(j % 2 ? '#ffe9a0' : '#c9952f'));
    }
    sheet.box(hx + 11 + swing, hy + 25, 3, 3, rgb('#f0c04c'));
    sheet.dot(hx + 12 + swing, hy + 26, rgb('#7a4c2c'));
  }
  return sheet.finish();
}

const WHATS: readonly Goat[] = ['chews', 'laughs', 'bleats', 'prays', 'limp', 'stares'];
export const GOATS = Object.fromEntries(WHATS.map(what => [what, { own: (m: Moment) => goat(m, what), tall: 0.8, wide: 1.3 }])) as Record<Goat, Look>;

/** For the test. */
export const BRIDGE: readonly Drawing[] = [
  ...drawings(PAINT, RAMON_HEAD, ...Object.values(MOUTHS), ...Object.values(EYES).map(e => e), COMBED), ...FLOWER.map((f): Drawing => [f, PAINT]), ...drawings(GOAT_PAINT, GOAT_HEAD, ...Object.values(JAWS))
];
