/**
 * The two waltzes on the pub floor. A couple is one picture, drawn from where
 * each of them is on the floor: they turn once in two bars, with a long step on
 * the one and up on their toes for the two and the three.
 */
import { hatOn } from './animals';
import { bones, foreleg, hoof, tuft } from './beast';
import { above, barrel, COAT, DONKEY_PAINT, ear, FAR, head as itsHead, hindleg, mane, MANE, tail } from './donkey';
import { oval, slab, type Ctx } from './brush';
import { BLOUSE, BLOUSE_SLEEVE, DOLORS, DOLORS_MOUTH, DOLORS_PAINT, FAR_BLOUSE, FAR_HAM, HAM, over } from './crew';
import { COLOURS, FACE } from './fernando';
import { mouthAt, ramp, rgb, Sheet, type Paint, type Picture, type Ramp } from './figure';
import { arm as sleeved, crease, facet, hand as palmed, tonesOf } from './limbs';
import { bulge, FAR_JEANS, FAR_SKIN, HEAD, JEANS, OPEN, PAINT, SHIRT, shoe, SKIN, TRUNK } from './paco';
import { stamp } from './pixels';
import { draw, drawings, joint, rowsOf, type Drawing } from './puppet';

export type Partner = 'donkey' | 'dolors';

/** The middle of the floor they have, in the pub. */
export const DANCE = [460, 328] as const;
/** Seconds to a beat, which is the pace of the record, and beats until they are back where they began. */
const BEAT = 60 / 95;
const ROUND = 6;
/** How many pictures there are to a beat. */
const FRAMES = 8;
/** How long they take to get hold of one another. */
export const HOLDING: Record<Partner, number> = { donkey: 1.7, dolors: 2.9 };

/* His back, in the letters of his front. */
const PACO_HEAD_BACK = rowsOf(`
  .....HHHhhD....
  ...HHHHhhhhhD..
  ..HHHhhhhHHhhD.
  .HHHhhhhHHHhhDD
  .HHhhhDhHHhhhDD
  .HHhhDDhHHhhhDD
  .HhhhDDhHhhhDD.
  .hhhhDDhhhhhDDD
  .hhhDDHHhhhDDD.
  .shhDHHhhhDDDD.
  .sShhHhhhDDDDs.
  .dSDhhhhDDhDSd.
  ..dSDhhDDhhDd..
  ....DSsDsSD....
  ....dsSSssd....`);
const PACO_TRUNK_BACK = rowsOf(`
  .....qSssSqo...
  ...oooqqqqOOOq.
  ..oooOOOOOOOOqq
  .oooOOOOOOOOOqq
  .ooOOOOOqOOOOqq
  .ooOOOOOqOOOOqq
  .ooOOOOOqOOOOqq
  .oOOOOOOqOOOOqq
  .oOOOOOqqOOOOqq
  .oOOOOOqOOOOqqq
  .oOOOOOOOOOOqq.
  .oOOOOOOOOOOqq.
  .oOOOqKKKKKKqq.
  .oOOqq.........
  ..qqq..........`);
/* Hers: the bun with its pin, and the strings of the second apron. */
const DOLORS_HEAD_BACK = rowsOf(`
  .....HHHhx.j......
  ....HHhhhhxjj.....
  ....Hhhhhhxj......
  ...HxxxxxxHHhx....
  ..HHHHHHhhhhhhx...
  .HHHHhhhhhhhhhhx..
  .HHhhhHhhhhxhhhx..
  .HhhhHHhhhhxxhhxx.
  .hhhHHhhhhhhxhhhx.
  .hhhHhhhhhhhxxhhx.
  ..hhhhhhhhhhhxxx..
  ..oxhhhhhhhhxxxo..
  ...xxxhhhhhxxxx...
  ....DDxxxxxxxD....
  ....ddDDDDDDdd....
  .....dssSSssd.....`);
const BLOUSE_BACK = rowsOf(`
  .........ddssdd.........
  ....QQQQqDddDDqqqu......
  ..QQQAAqqqqqqqqAAquu....
  .QQqqAAAqqqqqqAAAqquu...
  .QqqqqAAAqqqqAAAqqqqu...
  QQqqqquAAAqqAAAqqqqquu..
  QqqqqqquAAAAAAqqqqqquu..
  QqqqqqqquAAAAqqqqqqquu..
  QqqqqqqqqAAAAuqqqqqquu..
  QqqqqqqqAAAAAAuqqqqquu..
  uqqqqqqAAAuuAAAuqqqquu..
  .uuqqqAAAuuuuAAAuqquu...
  ..uCCCCCCCCCCCCCCCCcu...
  ..uAAAAAauAAuAAAAaauu...
  ..uAAaaAAcAAcAAaaAauu...
  ..uAAAAAaqAAqaAAAAcuu...
  ..uuqqqqAAAqAAAqqquuu...
  ...uqqqAAAuquAAAqquu....`);
/** Her face with nobody to serve. */
const DOLORS_SOFT = over(over(DOLORS, 8, rowsOf(`
  .hhxdSSbbbSSSbbx..
  .xhxdSbSSSSSbSS...`)), 13, rowsOf(`
  ..oDsrrSRSSSSrnn..`));
/* The donkey from behind, stood on end. X is the cross on its back, which goes all the way down. */
const DONKEY_TRUNK_BACK = rowsOf(`
  .....NNMXXMMM.....
  ...NNNMMXXMMMDD...
  ..NXXXXXXXXXXXXD..
  .NNXXXXXXXXXXXXDD.
  .NNMMMMMXXMMMMMDD.
  .NNMMMMMXXMMMMMDD.
  .NNNMMMMXXMMMMDDD.
  .NNMMMMDXXMMMMDDD.
  .NNMMMMMXXMMMDDDD.
  ..NMMMMMXXMMMMDD..
  ..NMMMMMXXMMMMDD..
  .NNNNMMMXXNNMMMDD.
  .NNNNNMMXXNNNMMDD.
  NNNNNMMMXXNNMMMDDD
  NNNNMMMMXXMMMMMDDD
  NNNMMMMDXXMMMMDDDD
  .NMMMMDDXXDMMMDDD.
  .DMMMDDDDDDDMDDD..
  ..DDDDD..DDDDDD...`);
const DONKEY_HEAD_BACK = rowsOf(`
  .....NNXXXMM.....
  ...NNNNXXXMMMM...
  ..NNNNXXXXXMMMD..
  .NNNNMXXXXMMMMMD.
  .NNNMMMXXXXMMMMD.
  .NNMMMXXXXMMMMDD.
  .NNMMMMXXXXMMMDD.
  .NMMMMXXXXMMMMDD.
  ..NMMMMXXXXMMDD..
  ..NMMMXXXXMMMDD..
  ...NMMMXXXXMDD...
  ...NMMXXXXMMMD...
  ...NMMMXXXXMMD...
  ..NNMMXXXXMMMDD..`);
const ITS_BACK = { ...DONKEY_PAINT, X: MANE[1] };

const PLUM: Ramp = [rgb('#8a5884'), rgb('#694268'), rgb('#432a4c')];
const LINEN = ramp('#fbf8ee', '#d9d2d4');
const SATIN = ramp('#e23a48', '#a8243c');
const FAR_SATIN = ramp('#a8243c');
const GILT = rgb('#ffd968');
const SLEEVE = ramp('#bd6f2c');

/** A point on the floor: across it, and towards us. */
type Spot = readonly [x: number, z: number];
type At = readonly [x: number, y: number];

/** The floor, on which somebody can be put with their front to the right (1) or the left (-1). */
class Floor extends Sheet {
  private about = 0;
  private way: 1 | -1 = 1;
  constructor() {
    super(1, 116, 96);
  }
  put(x: number, way: 1 | -1 = 1): void {
    this.about = Math.round(x);
    this.way = way;
  }
  private on = (x: number): number => this.about + (this.way > 0 ? Math.round(x) : -Math.round(x));
  override dot(x: number, y: number, c: Ramp | Paint): void {
    super.dot(this.on(x), y, c);
  }
  override tint(x: number, y: number, c: Ramp | Paint): void {
    super.tint(this.on(x), y, c);
  }
}

const ease = (k: number): number => {
  const q = Math.min(1, Math.max(0, k));
  return q * q * (3 - 2 * q);
};
/** Between the numbers given for the beats of a bar. */
const along = (v: number, ...stops: readonly At[]): number => {
  const i = Math.max(1, stops.findIndex(([at]) => at >= v));
  const [[a, p], [b, q]] = [stops[i - 1], stops[i]];
  return p + (q - p) * ease((v - a) / (b - a));
};

/** Where a dance has got to, in beats from its beginning. */
interface Bar {
  /** How far round they are: 0 with him on the left. */
  turn: number;
  /** How high they are on their toes, in pixels. */
  rise: number;
  middle: Spot;
}
function barAt(beats: number): Bar {
  const u = ((beats % ROUND) + ROUND) % ROUND;
  const [half, v] = [Math.floor(u / 3), u % 3];
  const turn = Math.PI * (half + along(v, [0, 0], [0.8, 0.14], [1, 0.16], [1.8, 0.68], [2, 0.72], [2.7, 1], [3, 1]));
  const a = (u / ROUND) * Math.PI * 2;
  return { turn, rise: along(v, [0, 0], [0.4, -2], [1, -1], [1.6, 1], [2.2, 3], [2.6, 3], [3, 0]), middle: [Math.sin(a) * 5, Math.cos(a) * 3] };
}

const APART: Record<Partner, number> = { donkey: 12.5, dolors: 11 };
/** Where one of the two is, and which way they face: across the floor and towards us. */
function stands(bar: Bar, first: boolean, apart: number): { at: Spot; face: Spot } {
  const s = first ? -1 : 1;
  const [c, d] = [Math.cos(bar.turn), Math.sin(bar.turn)];
  return { at: [bar.middle[0] + s * c * apart, bar.middle[1] - s * d * apart], face: [-s * c, s * d] };
}

interface Foot { at: Spot; up: number }
/** Where their feet are: each stays where it was put until it is its turn, every other beat. */
function feetAt(beats: number, first: boolean, apart: number, wide: number): [Foot, Foot] {
  const k = Math.floor(beats);
  const plant = (beat: number, foot: 0 | 1): Spot => {
    const { at, face } = stands(barAt(beat + 1 - 1e-6), first, apart);
    const s = foot ? wide : -wide;
    return [at[0] - face[1] * s, at[1] + face[0] * s];
  };
  // A foot turns with the rest of them, or they would be on their knees by the two.
  const [here, there] = [stands(barAt(beats), first, apart), 0.5];
  const near = (at: Spot, foot: 0 | 1): Spot => {
    const s = foot ? wide : -wide;
    return [at[0] + (here.at[0] - here.face[1] * s - at[0]) * there, at[1] + (here.at[1] + here.face[0] * s - at[1]) * there];
  };
  return ([0, 1] as const).map((foot): Foot => {
    const lead = first ? 0 : 1;
    const mine = (((k + foot + lead) % 2) + 2) % 2 === 0;
    if (!mine) return { at: near(plant(k - 1, foot), foot), up: 0 };
    const q = ease((beats - k) / 0.7);
    const [a, b] = [plant(k - 2, foot), plant(k, foot)];
    return { at: near([a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q], foot), up: Math.sin(q * Math.PI) * 3 };
  }) as [Foot, Foot];
}

interface Pose {
  who: 'paco' | Partner;
  at: Spot;
  face: Spot;
  feet: readonly [Foot, Foot];
  rise: number;
  mouth: 0 | 1 | 2;
  shut: boolean;
  boot: boolean;
  hat: boolean;
  /** How many casks he has down his trousers. */
  casks: number;
  /** Him, the night before, with his eyes open. */
  awake?: boolean;
  /** A step of the skirt or the tail. */
  sway: number;
}

const HIP = { paco: -16, dolors: -24, donkey: -15 } as const;
/** From the hip up to the shoulders. */
const LONG = { paco: 8, dolors: 13, donkey: 14 } as const;
const down = (z: number): number => Math.round(z * 0.4);
/** To the right or the left, whichever they have more of. */
const wayOf = (face: Spot): 1 | -1 => (face[0] >= -0.01 ? 1 : -1);
const backOf = (p: { face: Spot }): boolean => p.face[1] < -0.62;

/** On a beach at night, with nobody to see, the donkey stands up as tall as it is. */
const hipOf = (p: Pose): number => HIP[p.who] - (p.who === 'donkey' && p.awake ? 7 : 0);

/** A shoulder: 1 for the left one. */
function shoulder(p: Pose, side: 1 | -1): At {
  const wide = { paco: 5, dolors: 9, donkey: 6 }[p.who];
  return [p.at[0] + p.face[1] * wide * side + (p.who === 'donkey' ? p.face[0] * 3 : 0), hipOf(p) - LONG[p.who] - p.rise + down(p.at[1])];
}

function body(sheet: Floor, p: Pose): void {
  const { who, at, face } = p;
  const [way, back] = [wayOf(face), backOf(p)];
  const y = down(at[1]);
  const hip = hipOf(p) - p.rise + y;
  // The foot that is farther off first.
  const order = [...p.feet].sort((a, b) => a.at[1] - b.at[1]);
  order.forEach((foot, i) => {
    const near = i === 1;
    const [fx, fy] = [foot.at[0], down(foot.at[1]) - foot.up];
    const toes = p.rise > 1 && foot.up < 1;
    const hx = at[0] + (near ? 1 : -1) * way * (who === 'paco' ? 2 : 3);
    sheet.put(0);
    if (who === 'paco') {
      const [kx, ky] = joint(hx, hip + 1, fx, fy - 3 - +toes, 7, 7, way);
      const c = near ? JEANS : FAR_JEANS;
      sheet.limb(6, c, hx, hip + 1, kx, ky);
      sheet.limb(5, c, kx, ky, fx, fy - 4);
      if (p.casks > i) {
        sheet.put(hx + way * (near ? 3 : -3), way);
        bulge(sheet, 0, hip + 7, c);
      }
      sheet.join();
      sheet.put(fx, way);
      // The left one is the one he lost.
      shoe(sheet, p.feet[1] === foot, p.boot, 0, fy, toes);
    } else if (who === 'dolors') {
      sheet.limb(5, near ? HAM : FAR_HAM, hx, hip + 8, fx, fy - 4);
      sheet.put(fx, way);
      const c = near ? SATIN : FAR_SATIN;
      sheet.next();
      sheet.box(-2, fy - 4, 5, 1, c);
      sheet.dot(1, fy - 4, GILT);
      if (toes) {
        sheet.box(-2, fy - 3, 3, 2, c);
        sheet.box(0, fy - 1, 5, 2, c);
        sheet.box(-2, fy - 1, 1, 2, c[2]);
      } else {
        sheet.box(-2, fy - 2, 3, 1, c);
        sheet.box(-2, fy - 1, 7, 1, c);
        sheet.box(1, fy, 5, 1, c);
        sheet.box(-2, fy, 1, 1, c[2]);
      }
    } else {
      // It is drawn the other way about, with the light in front of it.
      sheet.put(0, way > 0 ? -1 : 1);
      hindleg(sheet, near ? COAT : FAR, [-way * (at[0] + (fx - at[0]) * 0.5) + 2, hip - 1], [-way * fx, fy - +toes]);
      hoof(sheet, -way * fx, fy, 5, toes || foot.up > 1.5);
    }
  });

  const up = hip - 12;
  sheet.put(at[0], way);
  if (who === 'paco') {
    sheet.next();
    sheet.box(-5, hip - 1, 12, 4, JEANS);
    draw(sheet, PAINT, back ? PACO_TRUNK_BACK : rowsOf(TRUNK), -7, up);
    let rows: readonly string[] = back ? PACO_HEAD_BACK : p.awake ? FACE : rowsOf(HEAD);
    if (!back && p.mouth) rows = over([...rows], rows.length - 3, rowsOf(OPEN[p.mouth]));
    if (!back && p.shut) rows = over([...rows], 8, [rows[8].replace(/l/g, 'S'), rows[9].replace(/[wk]/g, 'l')]);
    draw(sheet, p.awake ? COLOURS : PAINT, rows, -6, up - rows.length + 2);
    if (p.hat) hatOn(sheet, 1, up - rows.length + 5);
  } else if (who === 'dolors') {
    // A skirt with some way in it, and the apron over that.
    const flare = Math.abs(p.sway);
    const hem = hip + 17 - +(flare > 1);
    const [l, r] = [-12 - Math.max(0, -p.sway), 11 + Math.max(0, p.sway)];
    sheet.modelled = true;
    sheet.next();
    const [plum, linen] = [tonesOf(PLUM), tonesOf(LINEN)];
    facet(sheet, plum[1], -9, hip - 1, 9, hip - 1, r, hem, l, hem);
    facet(sheet, plum[0], -9, hip - 1, -6, hip - 1, l + 4, hem, l, hem);
    facet(sheet, plum[3], 6, hip - 1, 9, hip - 1, r, hem, r - 5, hem);
    // Folds, that open on the way to the floor and swing after her.
    for (const k of back ? [-0.5, -0.05, 0.4] : [-0.62, 0.66]) {
      const [top, foot] = [Math.round(k * 8), Math.round(k * (k < 0 ? -l : r))];
      facet(sheet, plum[3], top, hip + 1, top + 1, hip + 1, foot + 2, hem, foot - 1, hem);
      crease(sheet, plum[4], top + 1, hip + 1, foot + 2, hem - 1);
    }
    sheet.box(l + 1, hem, r - l - 2, 1, linen[2]);
    if (!back) {
      sheet.next();
      const [al, ar] = [-6 + p.sway, 11 + p.sway];
      facet(sheet, linen[0], -7, hip - 1, 9, hip - 1, ar, hem - 3, al, hem - 3);
      facet(sheet, linen[2], 6, hip - 1, 9, hip - 1, ar, hem - 3, ar - 4, hem - 3);
      for (const x of [-3, 2]) {
        facet(sheet, linen[2], x, hip + 1, x + 1, hip + 1, x + 2 + p.sway, hem - 3, x + p.sway, hem - 3);
        crease(sheet, linen[3], x + 1, hip + 2, x + 2 + p.sway, hem - 4);
      }
      sheet.box(al, hem - 3, ar - al, 1, linen[2]);
    }
    draw(sheet, DOLORS_PAINT, (back ? BLOUSE_BACK : BLOUSE).slice(0, 17), -12, hip - 17);
    if (back) {
      // What is left of the bow.
      sheet.next();
      sheet.limb(2, LINEN, -1, hip, -3 + p.sway, hip + 8);
      sheet.limb(2, LINEN, 1, hip, 2 + p.sway, hip + 10);
    }
    let rows: readonly string[] = back ? DOLORS_HEAD_BACK : p.mouth ? over(DOLORS_SOFT, 13, [DOLORS[13], ...DOLORS_MOUTH[p.mouth]]) : DOLORS_SOFT;
    if (!back && p.shut) rows = over([...rows], 10, [rows[10].replace(/[lk]/g, 'S'), rows[11].replace(/[ek]/g, 'l')]);
    draw(sheet, DOLORS_PAINT, rows, -9, hip - 32);
  } else {
    const top = hip - 18;
    const crown = top - 17;
    if (back) {
      const its = (side: 1 | -1) => {
        sheet.put(at[0] + side * way, side > 0 ? way : way > 0 ? -1 : 1);
        ear(sheet, -4, crown + 3, 'far', 'easy', 0);
      };
      its(1);
      its(-1);
      sheet.put(at[0], way);
      draw(sheet, ITS_BACK, DONKEY_TRUNK_BACK, -8, top);
      draw(sheet, ITS_BACK, DONKEY_HEAD_BACK, -8, crown + 1);
      bones(sheet, COAT, [[0, hip - 3, 3], [p.sway * 0.6, hip + 4, 2]]);
      tuft(sheet, MANE, p.sway * 0.6 - 1, hip + 4, 4, p.sway + 1, 7);
    } else {
      sheet.put(at[0], way > 0 ? -1 : 1);
      tail(sheet, 8, hip - 6, p.sway);
      ear(sheet, 0, crown + 1, 'far', 'easy', 0);
      barrel(sheet, hip, 19, 0, () => sheet.next(), 0.84);
      above(sheet, -14, crown, [2, top + 4]);
      sheet.join();
      mane(sheet, [3, crown + 2], [8, top + 3]);
      itsHead(sheet, -14, crown, { mouth: p.mouth, eyes: p.shut ? 'shut' : 'open', bearing: 'easy', turn: 0 });
    }
  }
  sheet.put(0);
}

/** An arm from a shoulder to wherever the hand has to be. */
function arm(sheet: Floor, p: Pose, side: 1 | -1, to: At, near: boolean, bend: 1 | -1, by = 0): void {
  const [ax, y] = shoulder(p, side);
  const x = ax + by;
  const reach = { paco: 7.5, dolors: 8, donkey: 9 }[p.who];
  const [ex, ey] = joint(x, y, to[0], to[1], reach, reach, bend);
  sheet.put(0);
  if (p.who === 'donkey') {
    foreleg(sheet, near ? COAT : FAR, [x, y], to, bend, 6);
    return;
  }
  if (p.who === 'dolors') {
    sleeved(sheet, { from: [x, y], elbow: [ex, ey], hand: to, sleeve: near ? BLOUSE_SLEEVE : FAR_BLOUSE, skin: near ? HAM : FAR_HAM, w: 7, bare: 5, ends: 'rolled' });
    hand(sheet, p, to, near);
    return;
  }
  sheet.limb(3, near ? SKIN : FAR_SKIN, ex, ey, to[0], to[1]);
  hand(sheet, p, to, near);
  sheet.limb(5, near ? SHIRT : SLEEVE, x, y, ex, ey);
}
function hand(sheet: Floor, p: Pose, at: At, near: boolean): void {
  const [x, y] = [Math.round(at[0]), Math.round(at[1])];
  sheet.put(0);
  sheet.next();
  if (p.who === 'donkey') {
    hoof(sheet, x, y + 2);
  } else if (p.who === 'dolors') palmed(sheet, near ? HAM : FAR_HAM, x, y, 'fist');
  else sheet.box(x - 1, y - 1, 4, 3, near ? SKIN : FAR_SKIN);
}

interface Step {
  who: Partner;
  beats: number;
  /** Standing still, at the end of a bar. */
  still: boolean;
  /** How far they are from having hold of one another, and how far apart that leaves them. */
  open: number;
  talks: readonly [0 | 1 | 2, 0 | 1 | 2];
  shut: readonly [boolean, boolean];
  boot: boolean;
  hat: boolean;
  casks: number;
  awake: boolean;
}

function build(s: Step): Picture {
  const sheet = new Floor();
  const apart = APART[s.who] + s.open * 9;
  const now = barAt(s.beats);
  const wide = (who: Partner | 'paco') => ({ paco: 3, dolors: 5, donkey: 4 })[who];
  const one = (who: Partner | 'paco', first: boolean): Pose => {
    const at = stands(now, first, apart);
    const turning = barAt(s.beats + 0.15).turn - barAt(s.beats - 0.15).turn;
    return {
      who, ...at, rise: s.still ? 0 : now.rise, feet: feetAt(s.still ? s.beats - 0.001 : s.beats, first, apart, wide(who)),
      mouth: s.talks[first ? 0 : 1], shut: s.shut[first ? 0 : 1], boot: s.boot, hat: s.hat, casks: s.casks, awake: s.awake, sway: s.still ? 0 : Math.round(Math.max(-3, Math.min(3, turning * 6 * (at.face[1] < 0 ? 1 : -1))))
    };
  };
  const [his, other] = [one('paco', true), one(s.who, false)];
  const [c, d] = [Math.cos(now.turn), Math.sin(now.turn)];
  const blend = (a: At, b: At): At => [a[0] + (b[0] - a[0]) * s.open, a[1] + (b[1] - a[1]) * s.open];
  const rest = (p: Pose, side: 1 | -1): At => {
    const [x, y] = shoulder(p, side);
    return [x + p.face[0] * 5, y + 11];
  };
  // His left hand and their right one, out to the side; his right round them, and their left on his shoulder.
  const high = shoulder(his, 1)[1] - (s.who === 'dolors' ? 5 : 6);
  const joined: At = [now.middle[0] - d * (s.who === 'dolors' ? 26 : 24), high + down(now.middle[1] - c * 9)];
  const [sx, sy] = shoulder(his, -1);
  const [ox] = shoulder(other, 1);
  const round: At = [ox - c * (s.who === 'dolors' ? 3 : 2), HIP.paco - now.rise - 10 + down(other.at[1])];
  const onto: At = [sx - c * 3 + d * 2, sy + 1];
  const [clasp, hold] = [
    () => {
      arm(sheet, other, -1, blend(joined, rest(other, -1)), c < 0, d < 0 ? -1 : 1);
      arm(sheet, his, 1, blend(joined, rest(his, 1)), c < 0, d < 0 ? 1 : -1);
    },
    () => {
      arm(sheet, his, -1, blend(round, rest(his, -1)), c > 0, c > 0 ? -1 : 1);
      arm(sheet, other, 1, blend(onto, rest(other, 1)), c > 0, c > 0 ? 1 : -1);
    }
  ];
  const parts: [number, () => void][] = [[his.at[1], () => body(sheet, his)], [other.at[1], () => body(sheet, other)], [now.middle[1] - c * 8, clasp], [now.middle[1] + c * 8, hold]];
  for (const [, paint] of parts.sort((a, b) => a[0] - b[0])) paint();
  // A hand on the back that is turned to us.
  if (!s.open && d > 0.55) hand(sheet, other, onto, true);
  if (!s.open && d < -0.55) {
    const side = other.at[0] - (s.who === 'dolors' ? 9 : 8);
    sheet.limb(3, SKIN, side + 3, round[1] + 1, side + 7, round[1]);
    hand(sheet, his, [side + 8, round[1] - 1], true);
    sheet.limb(5, SHIRT, side, round[1] + 2, side + 3, round[1] + 1);
  }
  return sheet.finish();
}

/** One of them alone and on the way over, on their own two feet. */
function buildAlone(who: Partner, phase: number, way: 1 | -1, squat: number): Picture {
  const sheet = new Floor();
  const step = (k: number): Foot => ({ at: [Math.cos(k * Math.PI * 2) * 5 * way, 0], up: Math.max(0, -Math.sin(k * Math.PI * 2)) * 3 });
  const p: Pose = {
    who, at: [0, 0], face: [way, 0], feet: phase < 0 ? [{ at: [-4, 0], up: 0 }, { at: [4, 0], up: 0 }] : [step(phase / 8), step(phase / 8 + 0.5)],
    rise: -squat, mouth: 0, shut: false, boot: false, hat: false, casks: 0, sway: phase < 0 ? 0 : Math.round(Math.sin((phase / 8) * Math.PI * 2) * 2)
  };
  // She is turned a little to us, so one shoulder is behind her and the other before.
  const by = (near: boolean): number => (who === 'dolors' ? (near ? -8 : 8) * way : 0);
  const hang = (side: 1 | -1, near: boolean): At => {
    const [x, y] = shoulder(p, side);
    const swing = phase < 0 ? 0 : Math.cos((phase / 8) * Math.PI * 2) * side * 4;
    return who === 'donkey' ? [x + way * 8, y + 4 + side] : [x + by(near) + swing + way * (near ? 0 : 1), y + 14];
  };
  arm(sheet, p, way > 0 ? 1 : -1, hang(way > 0 ? 1 : -1, false), false, way > 0 ? 1 : -1, by(false));
  body(sheet, p);
  arm(sheet, p, way > 0 ? -1 : 1, hang(way > 0 ? -1 : 1, true), true, way > 0 ? 1 : -1, by(true));
  return sheet.finish();
}

const kept = new Map<string, Picture>();
function show(ctx: Ctx, x: number, y: number, key: string, make: () => Picture): void {
  let picture = kept.get(key);
  if (!picture) {
    if (kept.size > 400) kept.clear();
    kept.set(key, (picture = make()));
  }
  stamp(ctx, picture.canvas, x, y, picture.ox, picture.oy);
}

export function drawAlone(ctx: Ctx, x: number, y: number, who: Partner, stride: number | null, way: 1 | -1, squat = 0): void {
  const phase = stride === null ? -1 : ((Math.floor(stride * 8) % 8) + 8) % 8;
  oval(ctx, 'rgba(30,14,34,0.32)', x, y, who === 'dolors' ? 26 : 22, 4);
  show(ctx, x, y, ['alone', who, phase, way, squat].join(), () => buildAlone(who, phase, way, squat));
}

export interface Couple {
  who: Partner;
  /** Seconds they have been at it. */
  age: number;
  /** They have stopped, and stand there. */
  stopped: boolean;
  open: number;
  /** Which of them speaks, if either does. */
  talking: 'paco' | Partner | null;
  /** Her eyes, for the last of it. */
  shut: boolean;
  boot: boolean;
  hat: boolean;
  /** What he has down his trousers, which waltzes as well. */
  casks?: number;
  clock: number;
  /** Fernando, and not whoever he will be in the morning; and where they are, when it is not the floor of the pub. */
  awake?: boolean;
  at?: readonly [number, number];
}

export function drawCouple(ctx: Ctx, p: Couple): void {
  const beats = Math.floor((p.age / BEAT) * FRAMES) / FRAMES;
  const { middle, turn } = barAt(beats);
  const [x, y] = p.at ?? DANCE;
  // One shadow for the pair of them, and a darker one under each.
  oval(ctx, 'rgba(30,14,34,0.26)', x + middle[0] * 2, y + down(middle[1] * 0.6) * 2 + 2, 24 + APART[p.who] * 2, 7);
  for (const s of [-1, 1]) oval(ctx, 'rgba(30,14,34,0.32)', x + (middle[0] + s * Math.cos(turn) * APART[p.who]) * 2, y + down((middle[1] - s * Math.sin(turn) * APART[p.who]) * 0.6) * 2, 24, 4);
  const mouth = (who: 'paco' | Partner) => mouthAt({ talking: p.talking === who, clock: p.clock });
  const blink = (k: number) => Math.sin(p.clock * 1.6 + k) > 0.985;
  const step: Step = {
    who: p.who, beats: ((beats % ROUND) + ROUND) % ROUND, still: p.stopped, open: Math.round(p.open * 6) / 6, boot: p.boot, hat: p.hat, casks: p.casks ?? 0, awake: !!p.awake,
    talks: [mouth('paco'), mouth(p.who)], shut: [blink(0), p.shut || blink(2)]
  };
  show(ctx, x, y, Object.values(step).join(), () => build(step));
  if (p.who !== 'donkey' || p.stopped || p.open) return;
  // Whatever he is wet with leaves him on the turn.
  const v = beats % 3;
  if (v < 1 || v > 2.4) return;
  const k = (v - 1) / 1.4;
  for (let i = 0; i < 7; i++) {
    const a = turn + i * 0.9;
    const [dx, dy] = [Math.cos(a) * (28 + k * 30), Math.sin(a) * 6 - 58 + i * 5 + k * k * 30];
    slab(ctx, i % 2 ? '#8cc4dc' : '#dff4fa', x + middle[0] * 2 + dx * 1.6, y + dy, 2, k > 0.5 ? 2 : 4);
  }
}

/** The seconds at which a dance that is to stop is at the end of a bar. */
export const barAfter = (age: number): number => Math.ceil(age / (BEAT * 3) - 0.02) * BEAT * 3;
/** Which beat of three it is, for whoever conducts. */
export const beatOf = (age: number): 0 | 1 | 2 => (Math.floor(age / BEAT) % 3) as 0 | 1 | 2;

const HANG = rowsOf(`
  ...wWWWWWWWWWWw...
  ..wWWWWWWWWWWWWc..
  ..WWWWWWWWWWWWWc..
  .wWWWcWWWWWWcWWWc.
  .WWWWcWWWWWWcWWWc.
  .WWWWcWWWWWWcWWWc.
  .WWWcWWWWWWWcWWWc.
  .WWWcWWWWWWWcWWWcs
  .WWWcWWWWWWWWcWWcs
  sWWWcWWWWWWWWcWWcs
  sWWcWWWWWWWWWcWWcs
  sWWcWWWWWWWWWcWWc.
  s.cccWWWWWWWcccc..
  s....ccccccc......`);
const OVERHEAD = rowsOf(`
  .......wWWWWWWWWWWw.......
  .....wWWWWWWWWWWWWWWw.....
  ....wWWWWcWWWWWWcWWWWc....
  ...wWWWWcWWWWWWWWcWWWWc...
  ..wWWWWcWWWWWWWWWWcWWWWc..
  ..WWWWccccccccccccccWWWc..
  .wWWWcc............ccWWWc.
  .WWWcc..............ccWWc.
  .WWcc................ccWc.
  .Wcc..................ccc.
  .cs....................sc.
  .s......................s.`);
const LINEN_PAINT = { W: rgb('#fbf8ee'), w: rgb('#ffffff'), c: rgb('#aca0b4'), s: rgb('#d9d2d4') };
/** The first apron: on its way over her head, or hung on the taps. */
export function drawApron(ctx: Ctx, x: number, y: number, over: boolean): void {
  show(ctx, x, y, `apron${over}`, () => {
    const sheet = new Sheet(1, 40, 30);
    const rows = over ? OVERHEAD : HANG;
    draw(sheet, LINEN_PAINT, rows, -(rows[0].length >> 1), -rows.length);
    return sheet.finish();
  });
}

/** Every drawing in it, for the test. */
export const DANCERS: readonly Drawing[] = [
  ...drawings(PAINT, PACO_HEAD_BACK, PACO_TRUNK_BACK), ...drawings(DOLORS_PAINT, DOLORS_HEAD_BACK, DOLORS_SOFT, BLOUSE_BACK), ...drawings(ITS_BACK, DONKEY_TRUNK_BACK, DONKEY_HEAD_BACK), ...drawings(LINEN_PAINT, HANG, OVERHEAD)
];
