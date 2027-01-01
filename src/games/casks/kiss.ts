/** A promise kept: his lips on her rubber glove, across the bar, and what a rubber glove tastes of. */
import { hatOn } from './animals';
import { oval, slab, stroke, type Ctx } from './brush';
import { BLOUSE, BLOUSE_SLEEVE, DOLORS, DOLORS_MOUTH, DOLORS_PAINT, FAR_BLOUSE, FAR_HAM, HAM, over } from './crew';
import { mouthAt, ramp, rgb, Sheet, towards, type Picture } from './figure';
import type { LineKey } from './lines/en';
import { bulge, FAR_JEANS, FAR_SKIN, HEAD, JEANS, PAINT, SHIRT, shoe, SKIN, TRUNK } from './paco';
import { stamp } from './pixels';
import { arm as sleeved, hand as palmed } from './limbs';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';
import { picture } from './tones';

const RUBBER = ramp('#f6d24a', '#c9942a');
const SLEEVE = ramp('#bd6f2c');
/** Where the two of them are, which is where he goes to talk to her. */
const HIM = [664, 316] as const;
const HER = [734, 240] as const;
/** Seconds that he stays there, which are one or two more than anybody needs. */
const HOLD = 1.7;

/** His face at it: his eyes shut, and as much mouth as there is. */
const PUCKER = over(over(rowsOf(HEAD), 5, rowsOf(`
  .hDsSSSSSSS..
  .dSsSllSSll..`)), 9, rowsOf(`
  ..dtttttSRrm.
  ..dttttttrm..
  ..ddttttt....`));
/** And straight after it. */
const SOUR = over(rowsOf(HEAD), 4, rowsOf(`
  .hhDbSSSSSbD.
  .hDsSbkSkbSS.
  .dSsSSkSkSSS.
  .dSsSkSSSkSn.
  ..dsSSSSSnnn.
  ..dtttmmtt...
  ..dttmTTmt...
  ...ddtTTt....`));
const LEMON = { ...PAINT, S: towards(PAINT.S, [236, 226, 92], 0.46), s: towards(PAINT.s, [206, 196, 70], 0.46), d: towards(PAINT.d, [150, 140, 60], 0.4), n: towards(PAINT.n, [250, 244, 140], 0.5) };
/** Hers, turned to the room, and her eyes back round at him. */
const ASKANCE = over(DOLORS, 8, rowsOf(`
  ..HhxxdSSSSSbbb...
  ..xhxdSbbbSSSSS...
  ..xhxdSSklSSSkl...
  ..xxsdSSkeSSSken..
  ...sddSSSSSSSSnn..
  ...odsrrSSSSSrn...
  ...oddrSSRRRRSS...`)).map(r => [...r].reverse().join(''));

type Glove = 'held' | 'shown' | 'hip';

function her(glove: Glove, askance: boolean, mouth: 0 | 1 | 2, lift: number): Picture {
  const sheet = new Sheet(-1);
  const up = -18;
  if (glove === 'shown') {
    // The hand itself, for him to think it over.
    sleeved(sheet, { from: [9, up + 5], elbow: [15, up + 9], hand: [19, up + 1 - lift], sleeve: FAR_BLOUSE, skin: FAR_HAM, w: 6, bare: 5, ends: 'rolled', size: 2 });
    sheet.next();
    sheet.box(17, up - 3 - lift, 6, 4, RUBBER);
    sheet.box(17, up - 9 - lift, 6, 6, RUBBER);
    for (const [x, y, h] of [[17, -13, 4], [19, -14, 5], [21, -13, 4], [23, -7, 3]]) {
      sheet.next();
      sheet.box(x, up + y - lift, 2, h, RUBBER);
    }
  }
  draw(sheet, DOLORS_PAINT, BLOUSE, -11, up);
  const rows = askance ? ASKANCE : mouth ? over(DOLORS, 14, DOLORS_MOUTH[mouth]) : DOLORS;
  draw(sheet, DOLORS_PAINT, rows, askance ? -7 : -6, up - 14);
  sleeved(sheet, { from: [-9, up + 5], elbow: [-16, up + 11], hand: [-7, up + 16], sleeve: BLOUSE_SLEEVE, skin: HAM, w: 6, bare: 5, ends: 'rolled', size: 2 });
  palmed(sheet, glove === 'hip' ? RUBBER : HAM, -7, up + 16, 'fist', 2);
  return sheet.finish();
}

/** The arm she lends him, in front of the bar. */
function lent(): Picture {
  const sheet = new Sheet(-1);
  sleeved(sheet, { from: [9, -13], elbow: [13, -7], hand: [18, 2], sleeve: FAR_BLOUSE, skin: HAM, w: 6, bare: 5, ends: 'rolled', size: 2 });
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
  const hip = sour ? -17 : -19;
  const lean = sour ? -1 + shake : 2;
  if (sour) {
    for (const near of [false, true]) {
      const [x, c] = near ? [3, JEANS] : [-4, FAR_JEANS];
      const [kx, ky] = joint(x * 0.8, hip + 1, x, -3, 6.7, 6.6, 1);
      sheet.limb(5, c, x * 0.8, hip + 1, kx, ky);
      sheet.limb(4, c, kx, ky, x, -4);
      sheet.join();
      shoe(sheet, near, p.boot && !near, x, 0, false, p.shod);
      if (p.casks > +near) bulge(sheet, near ? 5 : -4, hip + 7, c);
    }
  } else {
    // One foot goes up behind by itself. Nobody has ever found out why.
    sheet.limb(5, FAR_JEANS, -2, hip + 1, -4, hip + 7);
    sheet.limb(4, FAR_JEANS, -4, hip + 7, -11, hip + 6);
    sheet.join();
    sheet.next();
    const c = p.boot ? ramp('#4fa65e', '#2f7040') : p.shod ? ramp('#7f4a28', '#5c341d') : FAR_SKIN;
    sheet.box(-15, hip + 2, 4, p.boot || p.shod ? 7 : 6, c);
    if (p.boot || p.shod) sheet.box(-16, hip + 2, 1, 7, rgb(p.boot ? '#e6dcc4' : '#3d2417'));
    if (p.casks) bulge(sheet, -3, hip + 7, FAR_JEANS);
    sheet.limb(5, JEANS, 2, hip + 1, 3, hip + 8);
    sheet.limb(4, JEANS, 3, hip + 8, 2, -5);
    sheet.join();
    shoe(sheet, true, false, 2, 0, true);
    if (p.casks > 1) bulge(sheet, 5, hip + 7, JEANS);
  }
  sheet.next();
  sheet.box(-4, hip - 1, 10, 4, JEANS);
  if (p.casks) sheet.box(-6, hip + 1, 14, 2, JEANS);
  const up = hip - 13;
  const arm = (near: boolean, elbow: readonly [number, number], hand: readonly [number, number]) => {
    const [x, y] = [(near ? -1.5 : 5) + lean, up + 4];
    const skin = near ? SKIN : FAR_SKIN;
    sheet.limb(3, skin, x + elbow[0], y + elbow[1], x + hand[0], y + hand[1]);
    sheet.next();
    sheet.box(Math.round(x + hand[0]) - 1, Math.round(y + hand[1]) - 1, 4, 3, skin);
    sheet.limb(4, near ? SHIRT : SLEEVE, x, y, x + elbow[0], y + elbow[1]);
  };
  // A hand behind his back is what makes it a bow.
  arm(false, sour ? [4, 5] : [-6, 7], sour ? [9, 1] : [-13, 8]);
  draw(sheet, PAINT, rowsOf(TRUNK), -7 + lean, up);
  // His head is craned forward for it, and back where it belongs after.
  const left = (sour ? -5 : -3) + lean;
  draw(sheet, sour ? LEMON : PAINT, sour ? SOUR : PUCKER, left, up - 11);
  if (p.hat) hatOn(sheet, left + 6, up - 9);
  arm(true, sour ? [5, 5] : [6, 6], sour ? [8, -1] : [12, 1]);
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
