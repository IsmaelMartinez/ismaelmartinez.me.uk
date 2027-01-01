/**
 * The man behind the plates: long, pale and in no hurry, with a cap he has not
 * had off since he came in. His head is a picture and the rest is the body
 * everybody has (`body.ts`). Until he has had his water nobody has seen any
 * more of him than an arm (`drier` in `inside.ts`).
 */
import * as body from './body';
import { mat, type Spot } from './body';
import { rgb, Sheet, stepAt, type Foot, type Look, type Moment, type Paint, type Picture } from './figure';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';

/** What he is at: looking out over the plates, standing, at the tap, with his hands wet, washing, in his coat, and on a quay. */
export type Job = 'peeks' | 'stands' | 'turns' | 'wet' | 'washes' | 'coat' | 'waves';

/*
 * C c K  his cap, and its peak    S s d n  skin that has had no sun since 1998, in the shade of the peak, with bags under it    b  brows    w k  eyes
 * M m u  a moustache that has been left to itself    h j  hair    p  a nose with a life of its own    t T  the mouth under all that
 */
export const PLUMBER_HEAD = `
  ....CCCCCCC.....
  ..CCCCccccccc...
  .CCcccccccccccc.
  .Ccccckcccccccck
  .ccccccccccckkkk
  .hhjKKKKKKKKKKKK
  .hjddddddddddKK.
  .hjdsbbbssdbbd..
  hhjssdwksssdwk..
  hSjssdwkSSndwk..
  SdSssdddSSnpdd..
  sdSssSSdSSnnpp..
  .dssSnSSdSnnpppp
  ..dssSSsMMppppd.
  ..ddssMMMMMMMMMm
  ..dddMMMuuumMMMm
  ...dddmmdSSSumm.
  ...dddssssSSsu..
  ....dddsssSSs...
  .....dddddss....`;
const OPEN: Record<1 | 2, string> = {
  1: `
  ...dddmttttttmm.
  ...dddssdttSsu..
  ....dddsssSSs...
  .....dddddss....`,
  2: `
  ...dddmttttttmm.
  ...dddsdtTTTtu..
  ....dddssttts...
  .....dddddss....`
};
const PAINT: Record<string, Paint> = Object.fromEntries(Object.entries({
  C: '#9fae8a', c: '#6f8068', k: '#241a30', K: '#46544c', S: '#f3cfb2', s: '#d8a68c', d: '#a0706a', n: '#ffe8cf', b: '#8a7f7c', w: '#fffdf6', M: '#efe6d8', m: '#c4b5a8', u: '#8f7f80', h: '#d2c6bb', j: '#9a8b8a', p: '#e88f7a', t: '#5c1828', T: '#d66262',
  W: '#fffaf0', r: '#e6503c'
}).map(([q, v]) => [q, rgb(v)]));
const SHIRT = mat('#5c5270 #a39ab2 #ddd6da #fffaf0');
const TWEED = mat('#2c1c20 #4e3638 #7a5a44 #a5825c');
const SKIN = mat('#5e3630 #a0706a #d8a68c #f3cfb2');
const OVERALL = mat('#1a2a48 #2f4b78 #4f78ab #7ea6cf');
const LEATHER = mat('#1f1522 #352a38 #5a4a52 #7c6a72');
const SCARF = mat('#5a1420 #a83040 #e6503c #ff9a78');
const BUTTON = mat('#6a4418 #b9803a #ffd95c #ffefa0');
const [STEEL, DULL, INK, DROP, PLATE, DISH] = ['#eef3f4', '#93a5b2', '#33283c', '#8ed8ec', '#d5e2ea', '#8fb4d0'].map(rgb);

/** From the ground to his hips, and how far a foot goes in a step. */
const HIP = -21;
const STEP = 8;

function legs(sheet: Sheet, phase: number | null, hip: number): void {
  const u = phase === null ? 0 : phase / 16;
  for (const far of [true, false]) {
    const foot: Foot = phase === null ? { x: far ? 5 : -5, up: 0, as: 'flat' } : stepAt(u + (far ? 0.5 : 0), STEP, 3);
    const hx = far ? 3 : -3;
    const ankle: Spot = [foot.x, -2 - foot.up];
    // The one he walks or stands on is straight.
    const knee: Spot = foot.up ? joint(hx, hip, ankle[0], ankle[1], 10, 9.6, 1) : [(hx + ankle[0]) / 2 + 0.4, (hip + ankle[1]) / 2];
    body.leg(sheet, { hip: [hx, hip], knee, ankle, cloth: OVERALL, widths: [8, 6.8, 5.8], far });
    body.shoe(sheet, foot.as, foot.x, -Math.round(foot.up), LEATHER, far);
  }
}

/** His shirt, with the bib and braces of his overalls over it and the rule in the bib, or the coat that has hung behind the plates. */
function trunk(sheet: Sheet, up: number, coated: boolean): void {
  const t: body.Torso = { top: [0.5, up], hem: [0, up + (coated ? 20 : 16)], sh: 9.4, waist: coated ? 8 : 7.6, low: coated ? 9 : 8 };
  body.neck(sheet, [0.5, up - 3], SKIN);
  const on = body.torso(sheet, t, coated ? TWEED : SHIRT);
  if (coated) {
    body.front(sheet, on, t, SCARF, { top: 2.6, low: 0.8, bottom: up + 9, lapel: TWEED });
    body.line(sheet, TWEED, 0, [1, up + 9], [1, up + 20], on);
    body.dots(sheet, BUTTON, 2, [[3, up + 10], [3, up + 13], [3, up + 16]], on);
  } else {
    body.paint(sheet, body.both(body.poly([-3.5, up + 4], [5.5, up + 4], [5.5, up + 11], [10, up + 11], [10, up + 17], [-9, up + 17], [-9, up + 11], [-3.5, up + 11]), on), OVERALL, { onto: true });
    for (const [x, to] of [[-3, -6], [4, 7]]) for (const dx of [0, 1]) body.line(sheet, OVERALL, dx ? 2 : 1, [x + dx, up + 4], [to + dx, up + 1], on);
    body.dots(sheet, BUTTON, 2, [[-2, up + 5], [3, up + 5]]);
    body.line(sheet, SCARF, 2, [-1, up + 7], [-1, up + 10]);
    body.line(sheet, SCARF, 1, [0, up + 7], [0, up + 10]);
  }
  body.collar(sheet, [1, up], SHIRT);
}

export function plumber(m: Moment, job: Job): Picture {
  const sheet = new Sheet(m.face);
  const hip = HIP + (m.phase === null ? 0 : Math.round(Math.abs(Math.cos((m.phase / 16) * Math.PI * 2)) * 1.6));
  legs(sheet, m.phase, hip);
  const up = hip - 15;
  const coated = job === 'coat';
  // An elbow and where the hand is to be: the wrist stops short of that.
  const reach = (side: 'far' | 'near', elbow: Spot, to: Spot, grip: body.HandName) => {
    const far = side === 'far';
    const from: Spot = far ? [7, up + 3] : [-6.5, up + 3];
    const bend: Spot = [from[0] + elbow[0], from[1] + elbow[1]];
    const end: Spot = [to[0], hip + to[1]];
    const long = Math.hypot(end[0] - bend[0], end[1] - bend[1]) || 1;
    // A hand that holds something sits on the spot; one that hangs goes on down from it.
    const wrist = body.go(end, [(bend[0] - end[0]) / long, (bend[1] - end[1]) / long], grip === 'hang' ? 0 : 1.6);
    body.arm(sheet, { shoulder: from, elbow: bend, wrist, sleeve: coated ? TWEED : SHIRT, skin: SKIN, widths: [6.4, 5.4, 4.6], cuff: coated ? SHIRT : undefined, to: coated ? 1 : 0.35, grip: grip === 'hang' ? undefined : grip, far });
    // Close up under the wrist, or there is daylight between the two.
    if (grip === 'hang') body.hand(sheet, grip, wrist, SKIN);
  };

  // What the far arm does goes on behind him.
  if (job === 'waves') reach('far', [6, 0], [14, -23 - m.lift], 'fist');
  else if (job === 'wet') reach('far', [5, 7], [13, -16 - m.breath], 'open');
  else if (job === 'peeks') reach('far', [5, 5], [11, -8], 'flat');
  else if (job === 'washes') {
    // A plate by the rim of it, half out of the water.
    reach('far', [6, 5], [17, -17], 'fist');
    sheet.next();
    for (const [y, x, w] of [[-29, 12, 5], [-28, 10, 9], [-27, 9, 11], [-26, 8, 12], [-25, 8, 13], [-24, 8, 13], [-23, 8, 13], [-22, 9, 12], [-21, 9, 11], [-20, 10, 9], [-19, 12, 5]]) {
      sheet.box(x, hip + y + 6 - m.lift, w, 1, STEEL);
      if (y > -28 && y < -20) sheet.box(x + 2, hip + y + 6 - m.lift, w - 4, 1, y === -27 || y === -21 ? DISH : PLATE);
      sheet.box(x + w - 1, hip + y + 6 - m.lift, 1, 1, DULL);
    }
  }
  else if (job === 'turns') reach('far', [6, 4], [15, -18], 'flat');
  else reach('far', [2, 7], [7, 3], 'hang');

  trunk(sheet, up - m.breath, coated);
  const rows = rowsOf(PLUMBER_HEAD);
  if (m.mouth) rows.splice(-4, 4, ...rowsOf(OPEN[m.mouth as 1 | 2]));
  if (m.blink || job === 'turns') for (const j of [8, 9]) rows[j] = rows[j].replace(/[wk]/g, j === 9 ? 'd' : 's');
  const nod = job === 'washes' ? 1 : 0;
  draw(sheet, PAINT, rows, -8 + nod, up - rows.length + 1 + nod - m.breath);

  if (job === 'turns') {
    // The one spanner, which has been in his back pocket all along.
    const y = hip - 18 - m.lift;
    sheet.limb(2, [STEEL, DULL, INK], 13, y, 20, y - 4);
    sheet.box(20, y - 8, 2, 3, STEEL);
    sheet.box(23, y - 7, 2, 3, DULL);
    reach('near', [4, 5], [12, -17 - m.lift], 'fist');
  } else if (job === 'wet') {
    reach('near', [-5, 8], [-12, -15 - m.breath], 'open');
    sheet.piece();
    for (const [x, y] of [[-12, -9], [-9, -7], [12, -10], [15, -8]]) sheet.box(x, hip + y + m.breath, 1, 2, DROP);
  } else if (job === 'washes') {
    // Round and round with the cloth, and some of it has got as far as his elbow.
    sheet.next();
    sheet.box(10 + m.lift, hip - 19, 5, 4, rgb('#ffd95c'));
    sheet.box(10 + m.lift, hip - 16, 5, 1, rgb('#c98a2e'));
    reach('near', [2, 9], [9 + m.lift, -16], 'fist');
    sheet.piece();
    for (const [x, y] of [[-3, -11], [-1, -9], [1, -11], [6, -13], [13, -14], [16, -13]]) sheet.box(x, hip + y, 2, 2, STEEL);
  } else if (coated) reach('near', [-1, 8], m.talking ? [8, -7 - m.lift] : [-4, 3], m.talking ? 'open' : 'hang');
  else if (m.phase !== null) reach('near', [-1, 7], [-5 + Math.sin((m.phase / 8) * Math.PI) * 4, 3], 'hang');
  else if (m.talking) reach('near', [2, 8], [10, -8 - m.lift], 'palm');
  else reach('near', [-1.5, 7], [-5, 3], 'hang');
  return sheet.finish();
}

const JOBS: readonly Job[] = ['peeks', 'stands', 'turns', 'wet', 'washes', 'coat', 'waves'];
/** One of him for each thing he does, since whoever is drawn is known by their look. */
export const PLUMBER = Object.fromEntries(JOBS.map(job => [job, { own: (m: Moment) => plumber(m, job), tall: 0.66, wide: 0.95 }])) as Record<Job, Look>;

/** For the test. */
export const FITTER: readonly Drawing[] = [...drawings(PAINT, PLUMBER_HEAD, OPEN[1], OPEN[2])];
