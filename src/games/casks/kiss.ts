/** A promise kept: his lips on her rubber glove, across the bar, and what a rubber glove tastes of. */
import { hatOn } from './animals';
import * as body from './body';
import { DENIM, mat, MUSTARD, SKIN, WHITE, type Spot } from './body';
import { oval, slab, stroke, type Ctx } from './brush';
import { DOLORS, DOLORS_MOUTH, DOLORS_PAINT, over } from './crew';
import { HAM_SKIN } from './crew';
import { bodice, herArm } from './dance';
import { mouthAt, ramp, rgb, Sheet, towards, type Picture } from './figure';
import type { LineKey } from './lines/en';
import { cask, foot, HEAD, jacket, PAINT } from './paco';
import { stamp } from './pixels';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';
import { picture } from './tones';

const RUBBER = ramp('#f6d24a', '#c9942a');
const GLOVE = mat('#6a4a12 #c9942a #f6d24a #fff0a0');
/** Where the two of them are, which is where he goes to talk to her. */
const HIM = [664, 316] as const;
const HER = [734, 240] as const;
/** Seconds that he stays there, which are one or two more than anybody needs. */
const HOLD = 1.7;

/** His face at it: his eyes shut, and as much mouth as there is. */
const PUCKER = over(over(rowsOf(HEAD), 8, rowsOf(`
  ..dsSSSSSSSSS..
  ..dSSSlllSllln.`)), 11, rowsOf(`
  ...dstSSSSSSnn.
  ....dtttttSRrm.
  ....dtttttttm..`));
/** And straight after it. */
const SOUR = over(rowsOf(HEAD), 7, rowsOf(`
  ..sSSSSSSSSSSs.
  ..dkkSSSSkkSS..
  ..dSSkSSkSSSSn.
  ...kkSSSSkkSnnn
  ...dstSSSSSSnn.
  ....dtttmmtt...
  ....dttmTTm....
  .....ddtTTt....`));
const LEMON = { ...PAINT, S: towards(PAINT.S, [236, 226, 92], 0.46), s: towards(PAINT.s, [206, 196, 70], 0.46), d: towards(PAINT.d, [150, 140, 60], 0.4), n: towards(PAINT.n, [250, 244, 140], 0.5) };
/** Hers, turned to the room, and her eyes back round at him. */
const ASKANCE = over(DOLORS, 8, rowsOf(`
  .hhxdSSSSSSbbbxx..
  .xhxdSbbbSSSSSS...
  ..xddSklSSSSklS...
  ..sdsSkeSSSSkeSn..
  ..ddsSSSSSSSSSnnn.
  ..oDsrrSSSSSSrnn..
  ...oddrSSRRRRSSs..`)).map(r => [...r].reverse().join(''));

type Glove = 'held' | 'shown' | 'hip';

function her(glove: Glove, askance: boolean, mouth: 0 | 1 | 2, lift: number): Picture {
  const sheet = new Sheet(-1);
  const up = -18;
  const widths = [8, 6.8, 5.4] as const;
  if (glove === 'shown') {
    // The hand itself, for him to think it over.
    herArm(sheet, [9.5, up + 5], [16, up + 9], [19, up + 1 - lift], false, widths);
    sheet.next();
    sheet.box(17, up - 3 - lift, 6, 4, RUBBER);
    sheet.box(17, up - 9 - lift, 6, 6, RUBBER);
    for (const [x, y, h] of [[17, -13, 4], [19, -14, 5], [21, -13, 4], [23, -7, 3]]) {
      sheet.next();
      sheet.box(x, up + y - lift, 2, h, RUBBER);
    }
  }
  bodice(sheet, up, 0);
  const rows = askance ? ASKANCE : mouth ? over(DOLORS, 14, DOLORS_MOUTH[mouth]) : DOLORS;
  sheet.next();
  draw(sheet, DOLORS_PAINT, rows, askance ? -10 : -9, up - 15);
  herArm(sheet, [-9.5, up + 5], [-16, up + 11], [-7, up + 15], false, widths);
  if (glove === 'hip') body.paint(sheet, body.tube([[-8, up + 14], [-5, up + 18]], [6.4, 6]), GLOVE);
  else body.hand(sheet, 'fist', [-6, up + 16], HAM_SKIN);
  return sheet.finish();
}

/** The arm she lends him, in front of the bar. */
function lent(): Picture {
  const sheet = new Sheet(-1);
  herArm(sheet, [9.5, -13], [14, -7], [18, 2], false, [8, 6.8, 5.4]);
  return sheet.finish();
}

/** The glove on the end of it, limp, as for a duke, or as for a dog. */
const LIMP = `
  .kkkkkkkkk..
  kYYYYyyyyok.
  .kyyyyyook..
  ..kYyyyok...
  .kYyyyyyok..
  kYyyyyyyokk.
  kYyyyyyooyok
  kYyyyyyookyk
  kyyyyyyookok
  kyokyokyokk.
  kyokyokyok..
  kyokyokyok..
  .kykyokyok..
  ..k.kykyk...
  .....k.k....`;
const LIMP_PAINT = { k: '#4a2a24', Y: '#fff0a0', y: '#f6d24a', o: '#c9942a' };

interface Him { casks: number; boot: boolean; shod?: boolean; hat?: boolean }

function him(p: Him, sour: boolean, shake: number): Picture {
  const sheet = new Sheet(1);
  const look = { shod: !!p.shod, boot: p.boot };
  const leg = (hip: Spot, knee: Spot, ankle: Spot, far = false) => body.leg(sheet, { hip, knee, ankle, cloth: DENIM, widths: [6.6, 5.4, 4.4], far });
  if (sour) {
    for (const near of [false, true]) {
      const x = near ? 3 : -4;
      leg([x * 0.8, -23], joint(x * 0.8, -23, x, -2, 11.2, 11, 1), [x, -2], !near);
      foot(sheet, look, near ? 'near' : 'far', { x, up: 0, as: 'flat' });
      if (p.casks > +near) cask(sheet, near ? 4 : -4, -15, !near);
    }
  } else {
    // One foot goes up behind by itself. Nobody has ever found out why.
    leg([-2, -23], [-6, -13], [-15, -16], true);
    foot(sheet, look, 'far', { x: -16, up: 12, as: 'toedown' });
    if (p.casks) cask(sheet, -4, -15, true);
    leg([2, -23], [4, -12], [2, -2]);
    foot(sheet, look, 'near', { x: 2, up: 0, as: 'toedown' });
    if (p.casks > 1) cask(sheet, 4, -15, false);
  }
  // Bowed over it, or straight again and shuddering.
  const [top, up] = sour ? [-1 + shake, -37] : [7, -34];
  const arm = (near: boolean, elbow: Spot, wrist: Spot, grip: body.HandName) => {
    const [x, y] = [top + (near ? -6 : 5), up + 3];
    body.arm(sheet, { shoulder: [x, y], elbow: [x + elbow[0], y + elbow[1]], wrist: [x + wrist[0], y + wrist[1]], sleeve: MUSTARD, skin: SKIN, widths: [6, 5.2, 4.6], cuff: WHITE, grip, flip: wrist[0] < elbow[0], far: !near });
  };
  // A hand behind his back is what makes it a bow.
  if (sour) arm(false, [4, 6], [10, 1], 'open');
  else arm(false, [-7, 7], [-15, 8], 'fist');
  jacket(sheet, false, { top: [top, up], hem: [0, -22], sh: 7.4, waist: 5.8, low: 6.6 });
  const rows = sour ? SOUR : PUCKER;
  const [left, high] = [top - (sour ? 7 : 5), up - rows.length + 1];
  draw(sheet, sour ? LEMON : PAINT, rows, left, high);
  if (p.hat) hatOn(sheet, left + 7, high + 4);
  if (sour) arm(true, [5, 7], [9, -1], 'open');
  else arm(true, [5, 7], [11, 3], 'hold');
  return sheet.finish();
}

const kept = new Map<string, Picture>();
function show(ctx: Ctx, [x, y]: readonly [number, number], key: string, make: () => Picture): void {
  let made = kept.get(key);
  if (!made) kept.set(key, (made = make()));
  stamp(ctx, made.canvas, x, y, made.ox, made.oy);
}

/** Whether the two of them are at it, so that nobody else draws him. */
export const kissing = (line: LineKey | null): boolean => line === 'kiss.smack' || line === 'kiss.then';
/** Whether her glove is out, before it and after. */
export const gloved = (line: LineKey | null): boolean => kissing(line) || line === 'tell.champion.kiss' || line === 'kiss.run';
/** Whether it has got to the lemon, by when everybody is looking. Where nothing moves by itself, that is the next line. */
export const lemon = (line: LineKey | null, age: number, still: boolean): boolean => line === 'kiss.then' || line === 'kiss.run' || (line === 'kiss.smack' && !still && age > HOLD);

/** Her, behind the bar. */
export function drawHer(ctx: Ctx, line: LineKey | null, age: number, still: boolean, talking: boolean, clock: number): void {
  const glove: Glove = line === 'tell.champion.kiss' ? 'shown' : lemon(line, age, still) ? 'hip' : 'held';
  const mouth = mouthAt({ talking, clock });
  const lift = talking ? Math.round(Math.sin(clock * 5)) : 0;
  const askance = line === 'kiss.smack' && (glove === 'held' || age < HOLD + 0.5);
  show(ctx, HER, ['her', glove, askance, mouth, lift].join(), () => her(glove, askance, mouth, lift));
}

/** Him, and the hand, in front of it; and a domino that somebody had been about to play. */
export function drawKiss(ctx: Ctx, line: LineKey | null, age: number, still: boolean, p: Him, clock: number): void {
  const sour = lemon(line, age, still);
  if (sour) dropped(ctx, still || line !== 'kiss.smack' ? 9 : age - HOLD);
  if (!kissing(line)) return;
  const since = line === 'kiss.smack' ? age - HOLD : 9;
  oval(ctx, 'rgba(30,20,40,0.28)', HIM[0] + 2, HIM[1], sour ? 17 : 13, 4);
  const shake = sour && !still && since < 1.2 ? (Math.floor(clock * 14) % 2) : 0;
  show(ctx, HIM, ['him', sour, shake, p.casks, p.boot, !!p.shod, !!p.hat].join(), () => him(p, sour, shake));
  if (!sour) {
    show(ctx, HER, 'lent', lent);
    picture(ctx, LIMP, LIMP_PAINT, 684, 238);
  }
  if (sour && since < 1.4) for (const [a, b, c, d] of [[692, 238, 700, 232], [694, 250, 704, 250], [690, 262, 698, 268]]) stroke(ctx, '#ffe45e', 2, a, b, c, d);
}

/** From table four, on its edge, and then on its face. */
function dropped(ctx: Ctx, age: number): void {
  const k = Math.min(1, age / 1.1);
  const x = Math.round((372 + (1 - (1 - k) ** 2) * 74) / 2) * 2;
  const hop = k < 1 ? Math.abs(Math.sin(k * Math.PI * 3)) * 26 * (1 - k) : 0;
  const y = 334 - Math.round(hop / 2) * 2;
  oval(ctx, 'rgba(24,10,24,0.34)', x + 8, 336, 10, 2);
  const paint = { k: '#3a2230', w: '#fffaf0', W: '#cdbf9f', p: '#3a2b34' };
  if (k < 1 && Math.floor(k * 9) % 2) picture(ctx, 'kkkkkk kwpwWk kwwwWk kppppk kwwwWk kpwpWk kkkkkk', paint, x + 2, y - 12);
  else picture(ctx, 'kkkkkkkkkk kwpwpwwpwk kwwwpwpwwk kWWWpWWWWk kkkkkkkkkk', paint, x, y - 8);
  if (age < 0.3) slab(ctx, '#fff0c4', x - 6, y - 2, 4, 2);
}

/** For the test. */
export const KISS: readonly Drawing[] = [...drawings(PAINT, PUCKER), ...drawings(LEMON, SOUR), ...drawings(DOLORS_PAINT, ASKANCE), ...drawings(Object.fromEntries(Object.entries(LIMP_PAINT).map(([k, c]) => [k, rgb(c)])), rowsOf(LIMP))];
