/**
 * Gerald, of the button shop: thin, tidy, and done up as far as he goes. Made
 * the way the others are, a head and a trunk that are pictures and joints for
 * the rest, with a drawing for each of the few things he does with his hands.
 */
import { ramp, rgb, Sheet, type Look, type Moment, type Paint, type Picture, type Ramp } from './figure';
import { arm, crease, farOf, leg, shoe, type Grip, type Spot } from './limbs';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';

/** What he is busy with. */
export type Job = 'shop' | 'write' | 'sharpen' | 'show' | 'fold' | 'shoe' | 'white' | 'soup' | 'wave' | 'watch' | 'push0' | 'push1' | 'push2';

/*
 * H h D  hair, combed by a ruler    S s d n  skin    p  his cheeks    b  brows
 * g      the frames    w k  his eyes    L  the light on the glass    m  his mouth
 */
export const GERALD_HEAD = `
  ..hhhhhhhhhh..
  .hhHHHHHHHhhh.
  hhhHHHhhhhhhD.
  hhhhDDDDDDDDD.
  hhDSSbbSSSbbS.
  hDdSggggSgggg.
  sSdggLwkggLwk.
  sddSgwwkggwwk.
  .dSSggggnnggg.
  .dSSSSSSSSnnn.
  ..dpSSSSSSSS..
  ..ddSSSmmmSS..
  ..dddSSSSSSS..
  ....ddSSS.....
  ....ddSSS.....`;
const OPEN: Record<1 | 2, string> = {
  1: `
  ..ddpSSSSSSS..
  ..ddSSmMMMmS..
  ..dddSSTTSSS..`,
  2: `
  ..ddSSmEEEEm..
  ..ddSSmMMMMm..
  ..dddSmTTTmS..`
};
/** What a customer does to him. */
const SMILE = `
  ..dpSSmSSSSm..
  ..ddSSSmmmmS..
  ..dddSSSSSSS..`;
/*
 * W w v  shirt and collar    V u U  waistcoat    B b  its buttons, eight of them    Y y  a tape measure, in case
 */
const TRUNK = `
  ...WWwvWWw...
  wWWWWWBbWWWWv
  wWWYVWWWuYWWv
  WWwYVVBbuYUUv
  .WvYVVuuuYUU.
  .WvVYuBbuYUv.
  ..vVYuuuuYU..
  ..vVyuBbuyU..
  ..VVyuuuuyU..
  ..VVyuBbuyU..
  ..VVYuuuuYU..
  ..uVYuBbuYU..
  ..UUUUBUUUU..
  ..VVYuBbuYU..
  ..VVuuu.uUU..
  ...Vu....UU..`;
const PAINT: Record<string, Paint> = Object.fromEntries(Object.entries({
  H: '#b69249', h: '#926d49', D: '#494949', S: '#ffdbb6', s: '#ffb692', d: '#b66d49', n: '#ffdbb6', p: '#ee9f8c', b: '#6f5650', g: '#7a4238', w: '#fffdf6', k: '#241a30', L: '#bfe2ee', m: '#8d4a4c', M: '#5c1828', T: '#d66262', E: '#faf4e8',
  W: '#fffaf0', v: '#c9c2cf', V: '#5fa39a', u: '#3b7c7a', U: '#27585f', B: '#ffe28a', Y: '#ffd95c', y: '#c98a2e'
}).map(([k, v]) => [k, rgb(v)]));
/** The same without a drop of blood in him: somebody has sat on it. */
const WHITE: Record<string, Paint> = { ...PAINT, S: rgb('#f3ece6'), s: rgb('#dcd3d2'), d: rgb('#b3a8b2'), n: rgb('#ffffff'), p: rgb('#dcd3d2'), m: rgb('#8a7680') };

const SHIRT: Ramp = [rgb('#fffaf0'), rgb('#e2dbdc'), rgb('#a79db6')];
const FAR_SHIRT: Ramp = [rgb('#cfc7d2'), rgb('#b5abc0'), rgb('#857b9c')];
const SKIN: Ramp = [rgb('#ffdbb6'), rgb('#ffb692'), rgb('#b66d49')];
const TROUSERS: Ramp = [rgb('#7d7a9a'), rgb('#57536f'), rgb('#383350')];
const FAR_TROUSERS = farOf(TROUSERS);
const LEATHER = ramp('#5a3a44', '#38242e');
const GARTER = rgb('#d9534a');
const PAPER = rgb('#fffaf0');
const INK = rgb('#8a7a86');

/** Polished, on its way back to whoever it belongs to. */
export const SHOE = rowsOf(`
  .iiii.........
  LLlliie.......
  LlllleLe......
  LllllleLel....
  dlllllllLhhL..
  dllllllllhLLl.
  ddlllllllllllL
  dddddddddddddd
  ssssssssssssss
  sss...sssssss.`);
export const SHOE_COLOURS = { L: '#d08a4c', l: '#9a5a30', d: '#6a381f', s: '#3d2417', i: '#4a2818', e: '#f6e8c8', h: '#fff0c8' };
const SHOE_PAINT = Object.fromEntries(Object.entries(SHOE_COLOURS).map(([k, v]) => [k, rgb(v)]));

type Point = Spot;

function sleeve(sheet: Sheet, c: Ramp, from: Point, elbow: Point, hand: Point, grip: Grip): void {
  arm(sheet, { from, elbow, hand, sleeve: c, skin: SKIN, w: 4, grip });
  // A garter, to keep the cuff out of the work.
  const [dx, dy] = [elbow[0] - from[0], elbow[1] - from[1]];
  const k = 2.4 / Math.max(1, Math.hypot(dx, dy));
  const [x, y] = [from[0] + dx * 0.55, from[1] + dy * 0.55];
  crease(sheet, GARTER, x + dy * k, y - dx * k, x - dy * k, y + dx * k);
}

/** Where his legs begin, and where his hands and whatever is in them are measured from, which is not as high. */
const HIP = -21;
const BENCH = -18;

function legs(sheet: Sheet, phase: number | null): void {
  const turn = phase === null ? 0 : (phase / 16) * Math.PI * 2;
  for (const side of [1, -1] as const) {
    const x = phase === null ? side * 3.5 - 1 : Math.sin(turn) * side * 6.5;
    const up = phase === null ? 0 : Math.max(0, Math.cos(turn) * side) * 3;
    const back = phase !== null && Math.sin(turn) * side < -0.5 && up > 0;
    const [kx, ky] = joint(side * 1.6, HIP, x, -3 - up, 9.7, 9.5, 1);
    leg(sheet, { hip: [side * 1.6, HIP], knee: phase === null ? [x + 1, -12] : [kx, ky], foot: [x, -3 - up], cloth: side > 0 ? FAR_TROUSERS : TROUSERS, w: 4, hem: 4 });
    shoe(sheet, side > 0 ? farOf(LEATHER) : LEATHER, rgb('#1f1522'), x, -up, { small: true, tip: back });
  }
}

export function gerald(m: Moment, job: Job): Picture {
  const sheet = new Sheet(m.face);
  const hip = m.sitting ? 0 : BENCH;
  if (!m.sitting) legs(sheet, m.phase);
  const up = m.sitting ? -19 : HIP - 16;
  const [far, near]: [Point, Point] = [[4, up + 4], [-3, up + 4]];
  const happy = job === 'shoe' || job === 'sharpen';
  const reach = (side: 'far' | 'near', elbow: Point, to: Point, how: Grip = 'fist') => {
    const from = side === 'far' ? far : near;
    sleeve(sheet, side === 'far' ? FAR_SHIRT : SHIRT, from, [from[0] + elbow[0], from[1] + elbow[1] + 2], [to[0], hip + to[1]], how);
  };
  const paper = (x: number, y: number, w: number, h: number, lines: number) => {
    sheet.next();
    sheet.box(x, hip + y, w, h, PAPER);
    for (let i = 0; i < lines; i++) sheet.box(x + 1, hip + y + 1 + i * 2, w - 2 - (i % 3), 1, INK);
  };

  // What the far arm does goes on behind him.
  if (job === 'show') {
    reach('far', [5, 1], [14, -13]);
    paper(12, -26, 9, 12, 5);
  } else if (job === 'wave') reach('far', [5, -2], [11, -22 - m.lift], 'open');
  else if (job === 'watch') reach('far', [6, 7], [12, -14]);
  // One of four thousand, from the top of the three that stick.
  else if (job === 'push0' || job === 'push1' || job === 'push2') reach('far', [5, job === 'push0' ? 1 : 4], [14, { push0: -19, push1: -13, push2: -7 }[job]], 'flat');
  else if (job === 'write' || job === 'sharpen') reach('far', [4, 6], [9, -2], 'flat');
  else if (job === 'soup') reach('far', [4, 6], [8, -3], 'flat');
  else if (job === 'shoe') reach('far', [4, 6], [12, -6]);
  else if (job === 'white') reach('far', [7, 1], [14, -14], 'open');
  else if (m.phase !== null || !m.sitting) reach('far', [2, 6], [6 - (m.phase === null ? 0 : Math.sin((m.phase / 8) * Math.PI) * 4), 0], 'loose');
  else reach('far', [3, 6], [9, -1], 'flat');

  // On its way back his far hand goes by behind his legs, or it would meet the near one in front of them.
  if (m.phase !== null) legs(sheet, m.phase);
  // Sat down, there is a button or two more of him than shows when he stands.
  const trunk = rowsOf(TRUNK);
  if (m.sitting) trunk.splice(9, 0, ...trunk.slice(8, 11));
  draw(sheet, PAINT, trunk, -6, up);
  const rows = rowsOf(GERALD_HEAD);
  const open = job === 'white' ? 2 : m.mouth;
  if (open) rows.splice(10, 3, ...rowsOf(OPEN[open]));
  else if (happy) rows.splice(10, 3, ...rowsOf(SMILE));
  if (m.blink || job === 'sharpen') for (const j of [6, 7]) rows[j] = rows[j].replace(/[wkL]/g, j === 7 ? 'd' : 'S');
  const nod = job === 'write' || job === 'watch' ? 1 : 0;
  draw(sheet, job === 'white' ? WHITE : PAINT, rows, -6 + nod, up - rows.length + 1 + nod - m.breath);
  if (job === 'soup' || job === 'wave') {
    // The napkin she tucked in for him in March.
    sheet.next();
    for (const [dy, w] of [[0, 8], [1, 9], [2, 9], [3, 8], [4, 7], [5, 5], [6, 3]]) sheet.box(-1 + ((9 - w) >> 1), up + 1 + dy, w, 1, dy > 3 ? rgb('#e3dbe0') : PAPER);
    for (const [dx, dy] of [[1, 2], [5, 2], [3, 4]]) sheet.dot(dx, up + 1 + dy, rgb('#e07a5a'));
  }

  if (job === 'write') {
    paper(6, -1, 11, 2, 0);
    const x = 11 + m.lift * 2;
    reach('near', [1, 8], [x, -2 - Math.abs(m.lift)]);
    sheet.limb(1, [rgb('#f6c04c'), rgb('#f6c04c'), rgb('#f6c04c')], x + 1, hip - 2 - Math.abs(m.lift), x + 5, hip - 9 - Math.abs(m.lift));
    sheet.dot(x + 5, hip - 10 - Math.abs(m.lift), rgb('#e8756a'));
  } else if (job === 'sharpen') {
    reach('near', [1, 7], [6, -7]);
    sheet.next();
    sheet.box(8, hip - 8, 7 - m.lift, 1, rgb('#f6c04c'));
    sheet.box(15 - m.lift, hip - 8, 2, 1, rgb('#5a3a30'));
    for (let i = 0; i < 3; i++) sheet.dot(12 + i * 2, hip - 5 + ((i + m.lift + 3) % 3) * 2, rgb('#f0d9a8'));
  } else if (job === 'shoe') {
    draw(sheet, SHOE_PAINT, SHOE, 9, hip - 15 - m.lift);
    reach('near', [2, 7], [11, -5 - m.lift]);
  } else if (job === 'fold') {
    reach('near', [-1, 7], [4, -9]);
    paper(3, -14, 4, 4, 1);
  } else if (job === 'watch') {
    reach('near', [1, 7], [6, -7]);
    sheet.next();
    sheet.box(8, hip - 11, 5, 2, rgb('#5a3a30'));
    sheet.box(9, hip - 12, 3, 3, rgb('#ffe28a'));
    sheet.dot(10, hip - 11, rgb('#7a4238'));
  } else if (job === 'soup' || job === 'wave') {
    reach('near', [0, 8], [9, -6 - (job === 'soup' ? m.breath * 3 : 0)]);
    sheet.limb(1, [rgb('#e6e9ee'), rgb('#c3ccd3'), rgb('#c3ccd3')], 11, hip - 7 - (job === 'soup' ? m.breath * 3 : 0), 14, hip - 5 - (job === 'soup' ? m.breath * 4 : 0));
  } else if (job === 'white') reach('near', [-7, 1], [-11, -14], 'open');
  else if (m.phase !== null) reach('near', [-1, 6], [-4 + Math.sin((m.phase / 8) * Math.PI) * 4, 0], 'loose');
  else if (m.talking) reach('near', [2, 7], [10, -9 - m.lift], 'open');
  else if (!m.sitting) reach('near', [-1, 6], [-3, 0], 'loose');
  else reach('near', [-1, 7], [2, -1], 'flat');
  return sheet.finish();
}

const JOBS: readonly Job[] = ['shop', 'write', 'sharpen', 'show', 'fold', 'shoe', 'white', 'soup', 'wave', 'watch', 'push0', 'push1', 'push2'];
/** One of him for each thing he does, since whoever is drawn is known by their look. */
export const GERALD = Object.fromEntries(JOBS.map(job => [job, { own: (m: Moment) => gerald(m, job), tall: 0.6, wide: 0.9 }])) as Record<Job, Look>;

/** For the test. */
export const KEEPER: readonly Drawing[] = [...drawings(PAINT, GERALD_HEAD, OPEN[1], OPEN[2], SMILE, TRUNK), [SHOE, SHOE_PAINT]];
