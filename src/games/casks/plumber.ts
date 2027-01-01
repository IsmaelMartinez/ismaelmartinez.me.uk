/**
 * The man behind the plates: long, pale and in no hurry, with a cap he has not
 * had off since he came in. Made the way the others are, a head and a trunk that
 * are pictures and joints for the rest. Until he has had his water nobody has
 * seen any more of him than an arm (`drier` in `inside.ts`).
 */
import { ramp, rgb, Sheet, type Look, type Moment, type Paint, type Picture, type Ramp } from './figure';
import { arm, farOf, leg, shoe, type Grip, type Spot } from './limbs';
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
/*
 * W w v  shirt    B b D  the bib and its braces    y  what they are done up with    r R  a rule in his pocket    q  a cloth
 */
const TRUNK = `
  ....WWwvWWw....
  ..WWBwwvvwBbw..
  .WWWBWwwwwBbwv.
  .WWWBWWwwwBbwv.
  .WWwyBbbbbybwv.
  .WWwBBbbbbbbDv.
  .WwwBrbbbbbbDv.
  .WwvBrRbDDDbDv.
  ..wvBrRbbbbbDv.
  ..vBBBbbbbbbDv.
  ..vBBbbbbbbbDD.
  ..BBBbDbbbbbDD.
  ..BBbbDbbbbbDD.
  ..BBbbDDbbbbDD.
  ..BBbbbbDbbbDD.
  ...Bbbb..bbbD..`;
/*
 * G g e  a coat that has hung behind plates    y  its buttons    W v  the shirt    r  a scarf
 */
const COAT = `
  ....rrrRRrr....
  ..GGrRRrrrRgg..
  .GGGgWrrRvggge.
  .GGGggWrRvggee.
  .GGgggrRvggyee.
  .GGggggrgggggee
  .GGggggregyggee
  .Ggggggregggeee
  .GGggggegggyeee
  .GGgeeeegggggee
  .GGgeggegeeeeee
  .GGggggegyggeee
  .GGgggggeggggee
  .GGgggggegggeee
  .GGGgggegggggee
  .GGggggegggggee
  .GGggggeggggeee
  .GGgggee.gggge.
  ..Ggge....gge..`;
const PAINT: Record<string, Paint> = Object.fromEntries(Object.entries({
  C: '#9fae8a', c: '#6f8068', k: '#241a30', K: '#46544c', S: '#f3cfb2', s: '#d8a68c', d: '#a0706a', n: '#ffe8cf', b: '#8a7f7c', w: '#fffdf6', M: '#efe6d8', m: '#c4b5a8', u: '#8f7f80', h: '#d2c6bb', j: '#9a8b8a', p: '#e88f7a', t: '#5c1828', T: '#d66262',
  W: '#fffaf0', v: '#a9a3b8', B: '#7ea6cf', D: '#2f4b78', y: '#ffd95c', r: '#e6503c', R: '#a83040', G: '#a5825c', g: '#7a5a44', e: '#4e3638'
}).map(([q, v]) => [q, rgb(v)]));
const SUIT: Record<string, Paint> = { ...PAINT, b: rgb('#4f78ab'), w: rgb('#ddd6da'), r: rgb('#ffd27a'), R: rgb('#b9803a') };

const SHIRT: Ramp = [rgb('#fffaf0'), rgb('#ddd6da'), rgb('#a39ab2')];
const TWEED: Ramp = [rgb('#a5825c'), rgb('#7a5a44'), rgb('#4e3638')];
const SKIN: Ramp = [rgb('#f3cfb2'), rgb('#d8a68c'), rgb('#a0706a')];
const TROUSERS: Ramp = [rgb('#7ea6cf'), rgb('#4f78ab'), rgb('#2f4b78')];
const LEATHER = ramp('#5a4a52', '#352a38');
const [STEEL, DULL, INK, DROP, PLATE, DISH] = ['#eef3f4', '#93a5b2', '#33283c', '#8ed8ec', '#d5e2ea', '#8fb4d0'].map(rgb);

function legs(sheet: Sheet, phase: number | null): void {
  const turn = phase === null ? 0 : (phase / 16) * Math.PI * 2;
  for (const side of [1, -1] as const) {
    const x = phase === null ? side * 3.6 - 1 : Math.sin(turn) * side * 6.5;
    const up = phase === null ? 0 : Math.max(0, Math.cos(turn) * side) * 3;
    const [kx, ky] = joint(side * 1.8, -20, x, -3 - up, 9.2, 9, 1);
    leg(sheet, { hip: [side * 1.8, -20], knee: phase === null ? [x + 1, -12] : [kx, ky], foot: [x, -3 - up], cloth: side > 0 ? farOf(TROUSERS) : TROUSERS, w: 6, hem: 5 });
    shoe(sheet, side > 0 ? farOf(LEATHER) : LEATHER, rgb('#1f1522'), x, -up, { small: true, tip: phase !== null && Math.sin(turn) * side < -0.5 && up > 0 });
  }
}

export function plumber(m: Moment, job: Job): Picture {
  const sheet = new Sheet(m.face);
  const hip = -20;
  legs(sheet, m.phase);
  const up = hip - 15;
  const coated = job === 'coat';
  const reach = (side: 'far' | 'near', elbow: Spot, to: Spot, grip: Grip) => {
    const from: Spot = side === 'far' ? [5, up + 4] : [-3, up + 5];
    const c = coated ? TWEED : SHIRT;
    arm(sheet, { from, elbow: [from[0] + elbow[0], from[1] + elbow[1]], hand: [to[0], hip + to[1]], sleeve: side === 'far' ? farOf(c) : c, skin: SKIN, w: 5, ends: coated ? 'cuff' : 'rolled', grip });
  };

  // What the far arm does goes on behind him.
  if (job === 'waves') reach('far', [6, 0], [14, -23 - m.lift], 'fist');
  else if (job === 'wet') reach('far', [7, 1], [13, -16 - m.breath], 'open');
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
  else reach('far', [2, 8], [7, 1], 'loose');

  draw(sheet, coated ? PAINT : SUIT, rowsOf(coated ? COAT : TRUNK), -7, up - 1);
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
    reach('near', [-7, 2], [-11, -15 - m.breath], 'open');
    sheet.next();
    for (const [x, y] of [[-12, -9], [-9, -7], [12, -10], [15, -8]]) sheet.box(x, hip + y + m.breath, 1, 2, DROP);
  } else if (job === 'washes') {
    // Round and round with the cloth, and some of it has got as far as his elbow.
    sheet.next();
    sheet.box(10 + m.lift, hip - 19, 5, 4, rgb('#ffd95c'));
    sheet.box(10 + m.lift, hip - 16, 5, 1, rgb('#c98a2e'));
    reach('near', [2, 9], [9 + m.lift, -16], 'fist');
    sheet.next();
    for (const [x, y] of [[-3, -11], [-1, -9], [1, -11], [6, -13], [13, -14], [16, -13]]) sheet.box(x, hip + y, 2, 2, STEEL);
  } else if (coated) reach('near', [-1, 8], m.talking ? [8, -7 - m.lift] : [-3, 1], m.talking ? 'open' : 'loose');
  else if (m.phase !== null) reach('near', [-1, 8], [-4 + Math.sin((m.phase / 8) * Math.PI) * 4, 1], 'loose');
  else if (m.talking) reach('near', [2, 8], [10, -8 - m.lift], 'palm');
  else reach('near', [-2, 8], [-3, 1], 'loose');
  return sheet.finish();
}

const JOBS: readonly Job[] = ['peeks', 'stands', 'turns', 'wet', 'washes', 'coat', 'waves'];
/** One of him for each thing he does, since whoever is drawn is known by their look. */
export const PLUMBER = Object.fromEntries(JOBS.map(job => [job, { own: (m: Moment) => plumber(m, job), tall: 0.66, wide: 0.95 }])) as Record<Job, Look>;

/** For the test. */
export const FITTER: readonly Drawing[] = [...drawings(PAINT, PLUMBER_HEAD, OPEN[1], OPEN[2], COAT), ...drawings(SUIT, TRUNK)];
