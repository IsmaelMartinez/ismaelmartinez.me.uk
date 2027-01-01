/**
 * The two waltzes on the pub floor. A couple is one picture, drawn from where
 * each of them is on the floor: they turn once in two bars, with a long step on
 * the one and up on their toes for the two and the three.
 */
import { hatOn } from './animals';
import { bones, foreleg, hoof, tuft } from './beast';
import { above, barrel, COAT, DONKEY_PAINT, ear, FAR, head as itsHead, hindleg, mane, MANE, tail } from './donkey';
import { oval, slab, type Ctx } from './brush';
import { DOLORS, DOLORS_MOUTH, DOLORS_PAINT, FAR_RED, HAM_SKIN, over, RED_BLOUSE } from './crew';
import * as body from './body';
import { DENIM, mat, MUSTARD, SKIN as HIS, WHITE as CUFF, type Spot as Dot } from './body';
import { COLOURS, FACE } from './fernando';
import { mouthAt, ramp, rgb, Sheet, type Paint, type Picture, type Ramp } from './figure';
import { cask, foot as shod, HEAD, jacket, jacketBack, OPEN, PAINT } from './paco';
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

/* What she has on, in her own colours (`crew.ts`). */
const PLUM = mat('#33213a #432a4c #694268 #8a5884');
const LINEN = mat('#6e5a68 #aca0b4 #e6dfe0 #fbf8ee');
const SATIN = ramp('#e23a48', '#a8243c');
const FAR_SATIN = ramp('#a8243c');
const GILT = rgb('#ffd968');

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

const HIP = { paco: -24, dolors: -21, donkey: -20 } as const;
/** From the hip up to the shoulders. */
const LONG = { paco: 10, dolors: 12, donkey: 14 } as const;
const down = (z: number): number => Math.round(z * 0.4);
/** To the right or the left, whichever they have more of. */
const wayOf = (face: Spot): 1 | -1 => (face[0] >= -0.01 ? 1 : -1);
const backOf = (p: { face: Spot }): boolean => p.face[1] < -0.62;

/** On a beach at night, with nobody to see, the donkey stands up as tall as it is. */
const hipOf = (p: Pose): number => HIP[p.who] - (p.who === 'donkey' && p.awake ? 4 : 0);

/** Her from the neck to the waist: a blouse, and the bib of the apron over it, or its straps crossed behind. */
export function bodice(sheet: Sheet, up: number, hip: number, by = 0, back = false): void {
  const trunk: body.Torso = { top: [by, up], hem: [0, hip], sh: 11.5, waist: 8, low: 10 };
  const on = body.torso(sheet, trunk, RED_BLOUSE);
  if (back) {
    for (const side of [-1, 1]) body.paint(sheet, body.both(body.tube([[side * 8, up + 2], [-side * 7, hip - 2]], [3, 3]), on), LINEN, { flat: 2, patch: true });
  } else {
    body.paint(sheet, body.poly([by - 4, up], [by + 4, up], [by + 0.5, up + 6]), HAM_SKIN, { flat: 2, patch: true });
    body.paint(sheet, body.both(body.poly([by - 5, up + 7], [by + 6, up + 7], [8, hip], [-7, hip]), on), LINEN, { dim: 0.22 });
    for (const side of [-1, 1]) body.line(sheet, LINEN, 2, [by + side * 5, up + 7], [by + side * 6, up + 1], on);
  }
  body.band(sheet, on, hip - 2, LINEN, 1, 2);
}
/** One of her arms, with the sleeve rolled to above the elbow. */
export function herArm(sheet: Sheet, shoulder: Dot, elbow: Dot, wrist: Dot, far = false, widths: readonly [number, number, number] = [7.4, 6, 4.8]): void {
  body.arm(sheet, { shoulder, elbow, wrist, sleeve: far ? FAR_RED : RED_BLOUSE, skin: HAM_SKIN, widths, to: 0.25, far });
}

/** A shoulder: 1 for the left one. */
function shoulder(p: Pose, side: 1 | -1): At {
  const wide = { paco: 6, dolors: 9, donkey: 6 }[p.who];
  return [p.at[0] + p.face[1] * wide * side + (p.who === 'donkey' ? p.face[0] * 3 : 0), hipOf(p) - LONG[p.who] - p.rise + down(p.at[1])];
}

function standing(sheet: Floor, p: Pose): void {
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
    const hx = at[0] + (near ? 1 : -1) * way * 3;
    sheet.put(0);
    if (who === 'paco') {
      const ankle: Dot = [fx, fy - 2 - +toes];
      body.leg(sheet, { hip: [hx, hip], knee: joint(hx, hip, ankle[0], ankle[1], 11.2, 11, way), ankle, cloth: DENIM, widths: [6.6, 5.4, 4.4], far: !near });
      if (p.casks > i) cask(sheet, hx + way * (near ? 2 : -2), hip + 10, !near);
      sheet.put(fx, way);
      // The left one is the one he lost.
      shod(sheet, { shod: false, boot: p.boot }, p.feet[1] === foot ? 'near' : 'far', { x: 0, up: -fy, as: toes ? 'toedown' : 'flat' });
    } else if (who === 'dolors') {
      body.paint(sheet, body.tube([[hx, hip + 8], [fx, fy - 3]], [5.4, 3.4]), HAM_SKIN, { far: !near });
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

  sheet.put(at[0], way);
  if (who === 'paco') {
    const y0 = hip - 13;
    const trunk: body.Torso = { top: [1, y0], hem: [0, hip + 1], sh: 7.4, waist: 5.8, low: 6.6 };
    body.neck(sheet, [1, y0 - 2], HIS);
    if (back) jacketBack(sheet, trunk);
    else jacket(sheet, false, trunk);
    let rows: readonly string[] = back ? PACO_HEAD_BACK : p.awake ? FACE : rowsOf(HEAD);
    if (!back && p.mouth) rows = over([...rows], rows.length - 3, rowsOf(OPEN[p.mouth]));
    if (!back && p.shut) rows = over([...rows], 8, [rows[8].replace(/l/g, 'S'), rows[9].replace(/[wk]/g, 'l')]);
    draw(sheet, p.awake ? COLOURS : PAINT, rows, -6, y0 - rows.length);
    if (p.hat) hatOn(sheet, 1, y0 - rows.length + 4);
  } else if (who === 'dolors') {
    // A skirt with some way in it, and the apron over that.
    const flare = Math.abs(p.sway);
    const hem = hip + 14 - +(flare > 1);
    const [l, r] = [-12 - Math.max(0, -p.sway), 11 + Math.max(0, p.sway)];
    const skirt = body.paint(sheet, body.poly([-9, hip - 2], [9, hip - 2], [r + 1, hem + 1], [l, hem + 1]), PLUM, { dim: 0.22 });
    // Folds, that open on the way to the floor and swing after her.
    for (const k of back ? [-0.5, -0.05, 0.4] : [-0.62, 0.66]) body.line(sheet, PLUM, 1, [k * 8, hip + 1], [k * (k < 0 ? -l : r) + 1, hem - 1], skirt);
    body.band(sheet, skirt, hem - 1, LINEN, 2);
    if (!back) {
      const apron = body.paint(sheet, body.poly([-7, hip - 1], [9, hip - 1], [11 + p.sway, hem - 2], [-6 + p.sway, hem - 2]), LINEN, { dim: 0.25 });
      for (const x of [-3, 3]) body.line(sheet, LINEN, 1, [x, hip + 1], [x + p.sway, hem - 4], apron);
    }
    bodice(sheet, hip - 17, hip, 0, back);
    if (back) {
      // What is left of the bow.
      for (const x of [-1, 1]) body.paint(sheet, body.tube([[x, hip], [x * 2.5 + p.sway, hip + 9]], [2.4, 2]), LINEN, { flat: 2 });
    }
    sheet.next();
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
    herArm(sheet, [x, y], [ex, ey], to, !near);
    hand(sheet, p, to);
    return;
  }
  sleeve(sheet, [x, y], [ex, ey], to, near);
  hand(sheet, p, to);
}
const sleeve = (sheet: Floor, shoulder: At, elbow: At, wrist: At, near: boolean): void =>
  body.arm(sheet, { shoulder, elbow, wrist, sleeve: MUSTARD, skin: HIS, widths: [6, 5.2, 4.6], cuff: CUFF, far: !near });
function hand(sheet: Floor, p: Pose, at: At): void {
  const [x, y] = [Math.round(at[0]), Math.round(at[1])];
  sheet.put(0);
  sheet.next();
  if (p.who === 'donkey') {
    hoof(sheet, x, y + 2);
  } else if (p.who === 'dolors') body.hand(sheet, 'fist', [x, y], HAM_SKIN);
  else body.hand(sheet, 'fist', [x, y], HIS);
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
  const wide = (who: Partner | 'paco') => ({ paco: 5, dolors: 5, donkey: 4 })[who];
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
  const round: At = [ox - c * (s.who === 'dolors' ? 3 : 2), HIP.paco - now.rise - 6 + down(other.at[1])];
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
  const parts: [number, () => void][] = [[his.at[1], () => standing(sheet, his)], [other.at[1], () => standing(sheet, other)], [now.middle[1] - c * 8, clasp], [now.middle[1] + c * 8, hold]];
  for (const [, paint] of parts.sort((a, b) => a[0] - b[0])) paint();
  // A hand on the back that is turned to us.
  if (!s.open && d > 0.55) hand(sheet, other, onto);
  if (!s.open && d < -0.55) {
    const side = other.at[0] - (s.who === 'dolors' ? 9 : 8);
    sleeve(sheet, [side, round[1] + 2], [side + 3, round[1] + 1], [side + 7, round[1]], true);
    hand(sheet, his, [side + 8, round[1] - 1]);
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
  standing(sheet, p);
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
  ...drawings(PAINT, PACO_HEAD_BACK), ...drawings(DOLORS_PAINT, DOLORS_HEAD_BACK, DOLORS_SOFT), ...drawings(ITS_BACK, DONKEY_TRUNK_BACK, DONKEY_HEAD_BACK), ...drawings(LINEN_PAINT, HANG, OVERHEAD)
];
