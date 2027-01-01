/**
 * Gerald, of the button shop: long, tidy, and done up as far as he goes. His
 * head is a picture and the rest is the body everybody has (`body.ts`), with a
 * drawing for each of the few things he does with his hands.
 */
import * as body from './body';
import { mat, type Spot } from './body';
import { rgb, Sheet, stepAt, type Foot, type Look, type Moment, type Paint, type Picture, type Ramp } from './figure';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';

/** What he is busy with. */
export type Job = 'shop' | 'write' | 'sharpen' | 'show' | 'fold' | 'shoe' | 'white' | 'soup' | 'wave' | 'watch' | 'push0' | 'push1' | 'push2';

/*
 * H h D  hair, combed by a ruler    S s d n  skin    p  his cheeks    b  brows
 * g      the frames    w k  his eyes    L  the light on the glass    m  his mouth
 */
export const GERALD_HEAD = `
  .....hhhhhh....
  ...hhhHHHHHhh..
  ..hhHHHhhhhhHh.
  .hhhhDHhhhhhhhh
  .hhhhhDDhhhhhhD
  .hhDhDSSSSSSSh.
  .hDDdSSSSSSSSS.
  .hDdSSbbSSSbbS.
  .hDdSgggSSSggg.
  sSDggLwwgggLwwg
  dSsSgwwkgSgwwkg
  .dsSgwwkgSgwwkg
  ..dsSgggSSSggg.
  ..dsSSSSSSSSSS.
  ..dssSSSSSSnnn.
  ..ddspSSSSSnnnn
  ...dspSSSSSSnn.
  ...ddsSSSSmmmS.
  ....ddsSSSSSS..
  .....ddssSSS...`;
const OPEN: Record<1 | 2, string> = {
  1: `
  ...ddsSSmMMMm..
  ....ddsSSTTS...
  .....ddssSSS...`,
  2: `
  ...ddsSmEEEEm..
  ....dsSmMMMMm..
  .....ddsSTTS...`
};
/** What a customer does to him. */
const SMILE = `
  ...ddsSmSSSSm..
  ....ddsSmmmmS..
  .....ddssSSS...`;
const PAINT: Record<string, Paint> = Object.fromEntries(Object.entries({
  H: '#b9a184', h: '#8d7360', D: '#5f4a4a', S: '#f6d0b0', s: '#e4b092', d: '#bd8472', n: '#ffe2c4', p: '#ee9f8c', b: '#6f5650', g: '#7a4238', w: '#fffdf6', k: '#241a30', L: '#bfe2ee', m: '#8d4a4c', M: '#5c1828', T: '#d66262', E: '#faf4e8',
  W: '#fffaf0', v: '#c9c2cf', V: '#5fa39a', u: '#3b7c7a', U: '#27585f', B: '#ffe28a', Y: '#ffd95c', y: '#c98a2e'
}).map(([k, v]) => [k, rgb(v)]));
/** The same without a drop of blood in him: somebody has sat on it. */
const WHITE: Record<string, Paint> = { ...PAINT, S: rgb('#f3ece6'), s: rgb('#dcd3d2'), d: rgb('#b3a8b2'), n: rgb('#ffffff'), p: rgb('#dcd3d2'), m: rgb('#8a7680') };

const SHIRT = mat('#5c5270 #a79db6 #e2dbdc #fffaf0');
const SKIN = mat('#6b382c #b27464 #ecb698 #fbd3b6');
const WAISTCOAT = mat('#12262e #27585f #3b7c7a #5fa39a');
const TROUSERS = mat('#1e1830 #383350 #57536f #7d7a9a');
const LEATHER = mat('#1f1522 #38242e #5a3a44 #7c5660');
const GARTER = mat('#5a1c24 #a8343a #d9534a #f08070');
const TAPE = mat('#6a4418 #c98a2e #ffd95c #ffefa0');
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

/** An elbow and where the hand is to be: the wrist stops short of that. A garter keeps the cuff out of the work. */
function sleeve(sheet: Sheet, from: Spot, elbow: Spot, hand: Spot, grip: body.HandName, far: boolean): void {
  const long = Math.hypot(hand[0] - elbow[0], hand[1] - elbow[1]) || 1;
  const wrist = body.go(hand, [(elbow[0] - hand[0]) / long, (elbow[1] - hand[1]) / long], 1.6);
  body.arm(sheet, { shoulder: from, elbow, wrist, sleeve: SHIRT, skin: SKIN, widths: [6.4, 5.4, 4.6], cuff: SHIRT, grip, far });
  const [dx, dy] = [elbow[0] - from[0], elbow[1] - from[1]];
  const k = 2 / (Math.hypot(dx, dy) || 1);
  const [x, y] = body.between(from, elbow, 0.55);
  body.line(sheet, GARTER, far ? 1 : 2, [x + dy * k, y - dx * k], [x - dy * k, y + dx * k]);
}

/** From the ground to his hips, and how far a foot goes in a step, which is what the pub walks him by. */
const HIP = -20;
const STEP = 6;

function legs(sheet: Sheet, phase: number | null, hip: number): void {
  const u = phase === null ? 0 : phase / 16;
  for (const far of [true, false]) {
    const foot: Foot = phase === null ? { x: far ? 4.5 : -4.5, up: 0, as: 'flat' } : stepAt(u + (far ? 0.5 : 0), STEP, 2.4);
    const hx = far ? 3 : -3;
    const ankle: Spot = [foot.x, -2 - foot.up];
    // The one he walks or stands on is straight.
    const knee: Spot = foot.up ? joint(hx, hip, ankle[0], ankle[1], 9.6, 9.2, 1) : [(hx + ankle[0]) / 2 + 0.4, (hip + ankle[1]) / 2];
    body.leg(sheet, { hip: [hx, hip], knee, ankle, cloth: TROUSERS, widths: [7.8, 6.6, 5.4], far });
    body.shoe(sheet, foot.as, foot.x, -Math.round(foot.up), LEATHER, far);
  }
}

/** Shirt, waistcoat with its eight buttons, and a tape measure round the neck, in case. */
function trunk(sheet: Sheet, up: number): void {
  const t: body.Torso = { top: [0.5, up], hem: [0, up + 16], sh: 9.2, waist: 7, low: 8.6 };
  body.neck(sheet, [0.5, up - 3], SKIN);
  const on = body.torso(sheet, t, WAISTCOAT);
  body.front(sheet, on, t, SHIRT, { top: 2.6, low: 0.5, bottom: up + 6 });
  for (const y of [7, 9, 11, 13]) body.dots(sheet, TAPE, 3, [[-1, up + y], [2, up + y]], on);
  for (const side of [-1, 1]) body.line(sheet, TAPE, side < 0 ? 2 : 1, [0.5 + side * 3.5, up + 1], [0.5 + side * 2.5, up + 11], on);
  body.collar(sheet, [1, up], SHIRT);
}

export function gerald(m: Moment, job: Job): Picture {
  const sheet = new Sheet(m.face);
  const walking = m.phase !== null;
  // Lowest with his legs apart, and highest going over the one he stands on.
  const bob = walking ? Math.round(Math.abs(Math.cos((m.phase! / 16) * Math.PI * 2)) * 1.4) : 0;
  const hip = m.sitting ? 0 : HIP + bob;
  const up = hip - 15;
  const [far, near]: [Spot, Spot] = [[7, up + 3], [-7, up + 3]];
  const happy = job === 'shoe' || job === 'sharpen';
  const reach = (side: 'far' | 'near', elbow: Spot, to: Spot, how: body.HandName = 'fist') => {
    const from = side === 'far' ? far : near;
    sleeve(sheet, from, [from[0] + elbow[0], from[1] + elbow[1]], [to[0], hip + to[1]], how, side === 'far');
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
  else if (m.talking && job === 'shop') reach('far', [5, 6], [15, -9 - m.lift], 'open');
  else if (m.phase !== null || !m.sitting) reach('far', [2, 7], [6 - (m.phase === null ? 0 : Math.sin((m.phase / 8) * Math.PI) * 4), 1], 'hang');
  else reach('far', [3, 6], [9, -1], 'flat');

  if (!m.sitting) legs(sheet, m.phase, hip);
  trunk(sheet, up - m.breath);
  const rows = rowsOf(GERALD_HEAD);
  const open = job === 'white' ? 2 : m.mouth;
  if (open) rows.splice(-3, 3, ...rowsOf(OPEN[open]));
  else if (happy) rows.splice(-3, 3, ...rowsOf(SMILE));
  if (m.blink || job === 'sharpen') for (const j of [9, 10, 11]) rows[j] = rows[j].replace(/[wkL]/g, j === 10 ? 'd' : 'S');
  const nod = job === 'write' || job === 'watch' ? 1 : 0;
  draw(sheet, job === 'white' ? WHITE : PAINT, rows, -7 + nod, up - rows.length + 1 + nod - m.breath);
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
    sheet.limb(1, [rgb('#f6c04c'), rgb('#f6c04c'), rgb('#f6c04c')] as Ramp, x + 1, hip - 2 - Math.abs(m.lift), x + 5, hip - 9 - Math.abs(m.lift));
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
  else if (m.phase !== null) reach('near', [-1, 7], [-5 + Math.sin((m.phase / 8) * Math.PI) * 4, 1], 'hang');
  else if (m.talking && job !== 'shop') reach('near', [2, 7], [10, -9 - m.lift], 'open');
  else if (!m.sitting) reach('near', [-1.5, 7.5], [-5, 1], 'hang');
  else reach('near', [-1, 7], [2, -1], 'flat');
  return sheet.finish();
}

const JOBS: readonly Job[] = ['shop', 'write', 'sharpen', 'show', 'fold', 'shoe', 'white', 'soup', 'wave', 'watch', 'push0', 'push1', 'push2'];
/** One of him for each thing he does, since whoever is drawn is known by their look. */
export const GERALD = Object.fromEntries(JOBS.map(job => [job, { own: (m: Moment) => gerald(m, job), tall: 0.6, wide: 0.9, step: STEP }])) as Record<Job, Look>;

/** For the test. */
export const KEEPER: readonly Drawing[] = [...drawings(PAINT, GERALD_HEAD, OPEN[1], OPEN[2], SMILE), [SHOE, SHOE_PAINT]];
