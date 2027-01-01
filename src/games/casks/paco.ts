/**
 * Paco, who is looked at more than everybody else together and so is drawn by
 * himself. His head is a picture, a pixel at a time and looking to the right;
 * under it is the body everybody has (`body.ts`), posed from joints, with knees
 * and elbows that bend.
 */
import type { Act } from './acting';
import { HANDFUL, handful } from './icons';
import type { Item } from './beats';
import { mouthAt, phaseAt, stepAt, type Foot, ramp, rgb, Sheet, towards, DUSK, SUN, type Paint, type Picture, type Ramp } from './figure';
import * as body from './body';
import { DENIM, LEATHER as BROWN, MUSTARD, RUBBER as GUMBOOT, WHITE, type Spot } from './body';
import { hatOn } from './animals';
import { draw, joint, rowsOf } from './puppet';

export type Sky = 'sun' | 'rain' | 'wind' | 'fog';

interface PacoLook {
  face: 1 | -1;
  /** Sixteenths of two steps, or null when he stands. */
  phase: number | null;
  /** 0 shut, 1 half open, 2 wide open. */
  mouth: 0 | 1 | 2;
  hat: boolean;
  talking: boolean;
  /** Where his hand has got to as he talks. */
  lift: number;
  blink: boolean;
  breath: 0 | 1;
  casks: number;
  boot: boolean;
  /** Both his shoes, as it was before last night. */
  shod: boolean;
  pose: 'stand' | 'sand' | 'thrown';
  /** Out of a fountain, so his hair is flat. */
  wet: boolean;
  /** What the weather is doing to him, and how far it has got: a drop on its way down, a gust. */
  sky: Sky | null;
  beat: number;
  /** What he does with himself, what he did before, and how many thirds of the way there he is. */
  act: Act;
  was: Act;
  into: number;
  held: Item | null;
}

/*
 * H h D  hair, light to dark          S s d  skin, light to dark
 * b      a brow     l  a heavy lid    w k    the white and the black of an eye
 * u      last night, under the eyes   n      the light on his nose
 * t      stubble    m  his mouth
 */
export const HEAD = `
  .....HHhhh.....
  ...HHhhhHHhD...
  ..HHhhDhhHhhDh.
  .hHhhDDhhhDhHhD
  .hhhhhHHhhhhhDD
  .hhDDhDSSSSDDh.
  .DhhDSbbSSSbb..
  ..sSdSSSSSSSSs.
  ..dsSSllSSllS..
  ..dSSSwkSSwkSn.
  ...dsSuuSSSSnnn
  ...dstSSSSSSnn.
  ....dttmmmmmt..
  ....dtttttttt..
  .....ddtttt....`;
/** His hair with a fountain in it. */
const WET = rowsOf(`
  ...............
  ...............
  .....HHHhhh....
  ...HHhhhhhhhhD.
  ..hhhDhhhDhhhD.
  .hhDhhhDhhhDhhD
  .hDhhDShDSShDb.`);
/** His hair with the wind behind him, and in front. The wind always goes the same way; he is the one who turns. */
const BLOWN = {
  behind: [rowsOf(`
  .......HHhhh...
  ....HHhhhhHhhh.
  ..HHhhhhhhDhhhh
  .Hhhhhhhhhhhh.h
  .hhhhhhhDDhhhh.
  .hhDhhDSSDhDDhh`), rowsOf(`
  .......HHhh.hh.
  ....HHhhhhhhhhh
  ..HHhhhhhhDhhD.
  .Hhhhhhhhhhhhhh
  .hhhhhhhDDhhh.h
  .hhDhhDSSDhDh..`)],
  before: [rowsOf(`
  ..hh.HHhhh.....
  hhhhhhhHHhh....
  .hDhhhhhhhHHh..
  hhhhhhhDhhhhHh.
  .DhhhDhhhDDDDD.
  hhDhhDSSSSSSSS.`), rowsOf(`
  .hh..HHhhh.....
  .hhhhhhHHhh....
  hhDhhhhhhhHHh..
  .hhhhhhDhhhhHh.
  hDhhhDhhhDDDDD.
  .hDhhDSSSSSSSS.`)]
};
/** Every one of them for itself. */
const FRIZZ = rowsOf(`
  ..h....H..h....
  .hh.h.hH.hh..h.
  .hH.hhhH.hh.hh.
  ..hhhhhHhhhhh..
  h..hhHhhhhhhh.h
  hhhhhhhhhhhhhhh
  .HhhhhhHhhhhhh.
  hhhhhhhhhhhhhhD
  .hhhhhHHhhhhhDD
  hhDDhDSSSSDDhhh`);
/** His mouth when it is open, laid on the last three rows. */
export const OPEN: Record<1 | 2, string> = {
  1: `
  ....dttMMMMMt..
  ....dtttTTTtt..
  .....ddtttt....`,
  2: `
  ....dttEEEEEt..
  ....dttMMMMMt..
  .....ddTTTt....`
};
/* OLD: the trunk, the colours, `bulge` and `shoe`, below, are the short body's, for the modules that have not moved to `body.ts`. They go when the last one has. */
/*
 * o O q Q  his shirt, light to dark, open and half of it out of his trousers
 * V v      the vest under it           S s d  his neck
 * K G      belt and buckle
 */
export const TRUNK = `
  .....oOsSSOo...
  ...oooOqsSVOOq.
  ..oooOOqVVVvOOq
  .oooOOOqVVVvqOq
  .ooOOOOqVVVvqOq
  .ooOOOqVVVVvqOq
  .ooOOOqVVVVvqOq
  .oOOOqqVVVvVvqq
  .oOOOOqVVVVVvqq
  .oOOOqOqVVVVvq.
  .oOOOOOqVVVvvq.
  .oOOOOqKKKGKKK.
  .oOOOqq........
  .oOOqOq........
  ..OOqq.........`;

export const SHIRT = ramp('#e08f3c', '#bd6f2c');
export const JEANS = ramp('#5f7db4', '#435a8c');
export const FAR_JEANS = ramp('#435a8c');
export const SKIN = ramp('#e8b088', '#c98a62');
export const FAR_SKIN = ramp('#cf9470');
const LEATHER = ramp('#9a5a30', '#74401f');
export const FAR_LEATHER = ramp('#7f4a28', '#5c341d');
export const RUBBER = ramp('#4fa65e', '#2f7040');
const HAIR: Paint = [70, 45, 38];
const S: Paint = rgb('#efba93');
export const PAINT: Record<string, Paint> = {
  h: HAIR, H: [118, 78, 56], D: [44, 27, 30], S, s: rgb('#dca078'), d: rgb('#b87a58'), n: [255, 214, 178], r: [226, 92, 74], R: [255, 168, 138], b: [50, 31, 32], l: rgb('#a86b50'), w: [255, 253, 246], k: [34, 24, 40],
  u: towards(S, [138, 92, 120], 0.42), t: towards(S, [92, 74, 84], 0.42), m: [112, 52, 48], M: [92, 24, 38], T: [218, 98, 96], E: [250, 244, 232],
  o: [245, 172, 88], O: [224, 143, 60], q: [184, 104, 42], Q: [146, 76, 40], V: [250, 242, 222], v: [214, 198, 180], K: [70, 44, 34], G: [240, 196, 84],
  f: [62, 80, 108], F: [150, 178, 198], j: [92, 132, 84], J: [150, 196, 120]
};

type Hand = 'relaxed' | 'open' | 'fist' | 'point' | 'palm' | 'flat' | 'edge';
type Mien = 'plain' | 'glad' | 'startled' | 'doubtful' | 'cross' | 'pained' | 'moved' | 'upward';
/** An elbow and a hand from their shoulder, and what the hand is doing. */
type Reach = readonly [elbowX: number, elbowY: number, x: number, y: number, hand?: Hand];
interface Posture {
  near: Reach;
  far: Reach;
  /** The far arm goes in front of his head. */
  over?: boolean;
  /** How far his shoulders are in front of his belt, and how far his knees have given. */
  lean?: number;
  dip?: number;
  /** His near foot and his far one. */
  feet?: readonly [number, number];
  /** Where his head has gone, and how far his nose is in the air. */
  head?: readonly [x: number, y: number, tilt: number];
  mien?: Mien;
  /** What he would have in it, if he had one: at that hand, `at` from it. */
  mimes?: { side: 'near' | 'far'; what: readonly string[]; at: readonly [number, number] };
  /** Which hand has something in it. */
  holds?: 'near' | 'far';
  /** Which of his arms go up and down while he talks, by how much. */
  waves?: readonly [near: number, far: number];
}

/* Elbows a little out, so that there is daylight between his arm and him. */
const HANGS: readonly [Reach, Reach] = [[-2, 6.8, -1.2, 13.2], [2.4, 6.6, 1.4, 13.2]];
/** The same on the sand: a hand on the ground behind him, and one on the knee that is up. */
const RESTS: readonly [Reach, Reach] = [[-3, 6, -7, 11, 'flat'], [4.5, 3.5, 9, -1.5]];
/** A haddock with its compliments, a baby nobody ordered, a lump on its way to being somebody, and the donkey's wee black book. */
const HADDOCK = rowsOf(`
  ..........fFf.
  ...fffff..fFf.
  ..fFFFFFffFf..
  .fFkFFFFFFFf..
  .fFFFFFFFffFf.
  KVVVVVVVVVVVVK
  .KvVVVVVVVVvK.
  ...KKKKKKKK...`);
const BUNDLE = rowsOf(`
  ...KKKK.......
  ..KsSSsKKKKK..
  .KSkSkSKVVVVK.
  .KSSTSSVVVvVvK
  .KKSSSVVvVVvvK
  ..KKVVVVVVvvK.
  ....KKKKKKKK..`);
const LUMP = rowsOf(`
  ...KJK..
  ..KjjjK.
  .KJjjjjK
  .KkjjkjK
  .KJjnnjK
  .KJkkkjK
  ..KJjjK.
  .KJjjjjK
  .KKKKKK.`);
const BLACK = rowsOf(`
  .KKKKK.KKKKK.
  KVVVVVKVVVVVK
  KVkkVVKVkkkVK
  KVVVVVKVVVVVK
  KVkkkVKVkkVVK
  KVVVVVKVTTTVK
  KkkkkkkkkkkkK`);
const SCARF = rowsOf(`
  .K.....K.
  .kK...Kk.
  ..kRrRk..
  ..RVRVR..
  ..rvrvr..
  ..RVRVR..
  ..rvrvr..
  ..R.R.R..`);
const RING = rowsOf(`
  .wVw.
  ..V..
  .GGG.
  G...G
  G...G
  .GGG.`);
const MIMED = [HADDOCK, BUNDLE, LUMP, BLACK, SCARF, RING];

/** Every pose he has. A new one is a line here and a name in `acting.ts`. */
export const POSTURES: Readonly<Record<Act, Posture>> = {
  rest: { near: HANGS[0], far: HANGS[1] },
  talk: { near: HANGS[0], far: [2.5, 7.5, 9.5, 6, 'palm'], waves: [0, -1] },
  give: { near: HANGS[0], far: [5, 7, 10, 3, 'palm'], lean: 2, feet: [-7, 8], holds: 'far', mien: 'glad' },
  receive: { near: [4, 8, 13, 6, 'palm'], far: [4, 6, 9, 3, 'palm'], lean: 1, head: [1, 0, -0.12], holds: 'near', mien: 'glad' },
  inspect: { near: [2, 8, 7, 9, 'relaxed'], far: [6, 4, 8, -3, 'relaxed'], head: [0, 0, 0], holds: 'far', mien: 'doubtful' },
  recoil: { near: [5, 5, 13, -1, 'open'], far: [7, -1, 11, -10, 'open'], lean: -4, dip: 1, feet: [-10, 6], head: [-1, 0, 0.1], mien: 'startled' },
  point: { near: HANGS[0], far: [6, 2, 13, -2, 'point'], lean: 1, waves: [0, -0.7] },
  shrug: { near: [-4.5, 6, -8, 1.5, 'palm'], far: [4.5, 6, 8.5, 1.5, 'palm'], head: [0, 1, 0], mien: 'doubtful', waves: [-0.5, -0.5] },
  lookUp: { near: [-4, 7, -7, 13, 'open'], far: [4, 7, 7, 12, 'open'], lean: -1, head: [-1, 0, 0.26], mien: 'upward' },
  shakeFist: { near: [-5, 7, -1, 13], far: [6, -1.5, 8.5, -13, 'fist'], lean: -1, head: [-1, 0, 0.26], mien: 'upward', waves: [0, 1] },
  shadeEyes: { near: [-5, 7, -1, 13], far: [6, -4.5, 0.5, -12.5, 'flat'], over: true, lean: 1, head: [0, 0, 0.14], mien: 'plain' },
  scratchHead: { near: [-5, -5.5, 1, -13, 'fist'], far: HANGS[1], head: [0, 0, 0.12], mien: 'doubtful', waves: [0.7, 0] },
  handOnHeart: { near: [-3, 7, 6, 4, 'flat'], far: HANGS[1], head: [0, 0, 0.14], mien: 'moved' },
  triumph: { near: [-6, -3.5, -7.5, -14.5, 'fist'], far: [6.5, -3.5, 8.5, -14.5, 'fist'], feet: [-8, 7], head: [0, 0, 0.16], mien: 'glad', waves: [1, 1] },
  whisper: { near: HANGS[0], far: [7, 3, 4, -6, 'edge'], lean: 4, dip: 1, feet: [-7, 8], head: [1, 1, 0], mien: 'plain' },
  wince: { near: [-2, -5, 6, -11, 'fist'], far: [2, 8, 1, 12], lean: 1, dip: 1, head: [0, 2, -0.2], mien: 'pained' },
  handsOnHips: { near: [-7, 6, -1, 11, 'fist'], far: [7, 6, 1, 11, 'fist'], feet: [-7, 6], head: [0, 0, 0.08], mien: 'cross' },
  armsFolded: { near: [-1.5, 9.5, 11, 8, 'fist'], far: [3, 7.5, -9.5, 5, 'flat'], over: true, head: [0, 0, 0.08], mien: 'cross' },
  explain: { near: [4, 8, 13, 8, 'open'], far: [7, 3, 13, -3, 'open'], waves: [-1.4, 1.4] },
  think: { near: [4, 9, 10, -3, 'fist'], far: [3, 9, -3, 10], head: [0, 0, 0.16], mien: 'doubtful' },
  serves: { near: [-6, 6, -1, 13, 'fist'], far: [8, 2, 14, -5, 'palm'], mimes: { side: 'far', what: HADDOCK, at: [-5, -10] }, lean: 1, feet: [-7, 6], head: [0, 0, 0.12], mien: 'glad', waves: [0, 0.8] },
  dandles: { near: [4, 8, 14, 5, 'flat'], far: [5, 8, 4, 8, 'flat'], over: true, mimes: { side: 'near', what: BUNDLE, at: [-7, -7] }, lean: 1, head: [1, 1, -0.12], mien: 'moved', waves: [1, 1] },
  kneads: { near: [3, 8, 12, 6, 'fist'], far: [3, 7, 8, 2, 'fist'], over: true, mimes: { side: 'near', what: LUMP, at: [-2, -10] }, lean: 3, dip: 1, feet: [-7, 7], head: [1, 1, -0.1], mien: 'cross', waves: [1, -1] },
  reads: { near: [6, 6, 15, 2, 'point'], far: [5, 6, 10, 3, 'palm'], mimes: { side: 'far', what: BLACK, at: [-3, -8] }, lean: 1, head: [1, 1, -0.12], mien: 'doubtful', waves: [0.8, 0] },
  pinches: { near: [8, 2, 13, -10, 'fist'], far: [8, 1, 15, -4, 'open'], over: true, lean: -3, dip: 1, feet: [-10, 6], head: [-1, 0, 0.12], mien: 'pained', waves: [0, 2] },
  lapels: { near: [-6, 7, 4, 4, 'fist'], far: [5, 7, -3, 4, 'fist'], over: true, lean: -2, feet: [-7, 7], head: [0, 0, 0.26], mien: 'upward' },
  kisses: { near: HANGS[0], far: [6, 2, 7, -7, 'open'], lean: 3, feet: [-7, 8], head: [1, 0, 0], mien: 'moved', waves: [0, 1.4] },
  measures: { near: [7, 3, 14, -9, 'flat'], far: [7, 1, 13, -13, 'flat'], over: true, lean: 1, head: [0, 0, 0.1], mien: 'doubtful', waves: [0.7, 0.7] },
  flaps: { near: [-8, -0.5, -13, -5, 'flat'], far: [8, -0.5, 13, -5, 'flat'], lean: 1, feet: [-8, 7], head: [1, 0, 0.16], mien: 'upward', waves: [2, 2] },
  knits: { near: [3, 8, 11, 3, 'fist'], far: [3, 8, 8, 3, 'fist'], over: true, mimes: { side: 'near', what: SCARF, at: [-1, -5] }, lean: 1, head: [1, 1, -0.12], mien: 'plain', waves: [1, -1] },
  proposes: { near: [-4, 7, 7, 4, 'flat'], far: [7, 3, 15, -1, 'palm'], mimes: { side: 'far', what: RING, at: [-1, -8] }, dip: 8, lean: 2, feet: [-10, 10], head: [0, 0, 0.18], mien: 'moved' },
  downs: { near: [-5, 6, 3, 10, 'fist'], far: [8, 3, 13, 8, 'palm'], lean: 1, feet: [-7, 6], head: [0, 0, 0.1], mien: 'cross', waves: [0, 1.6] },
  ebbs: { near: [-8, 2, -14, -3, 'open'], far: [5, 5, 1, 11, 'open'], lean: -3, feet: [-10, 4], head: [-1, 0, 0.1], mien: 'startled', waves: [1.4, 1] },
  gulps: { near: HANGS[0], far: [9, 2, 4, -7, 'fist'], over: true, lean: -2, head: [-1, 0, 0.24], mien: 'upward' },
  frazzled: { near: [-7, 1.5, -11, 5.5, 'open'], far: [7, 1.5, 12, 4.5, 'open'], lean: -1, feet: [-8, 6], mien: 'startled' },
  hears: { near: [-7, -2, -3, -13, 'flat'], far: [5, 6, 11, 8, 'palm'], lean: 2, dip: 1, feet: [-7, 6], head: [1, 0, 0.1], mien: 'startled' }
};
/** What a mood does to his face: rows to put in the place of the ones there are, and a mouth for when it is shut. */
const MIENS: Readonly<Record<Mien, Readonly<Record<number, string>>>> = {
  plain: {},
  glad: { 11: '...dstSSSSSmnn.', 12: '....dtmEEEEmt..', 13: '....dttmmmmtt..' },
  startled: { 5: '.hhDDhDbbSSbbh.', 6: '.DhhDSSSSSSSS..', 8: '..dsSSwwSSwwS..', 9: '..dSSSwkSSwkSn.', 10: '...dsSwwSSwwnnn', 12: '....dtttMMMtt..', 13: '....dtttMMMtt..' },
  doubtful: { 6: '.DhhDSSSSSSbb..', 7: '..sSdSbbSSSSSs.', 5: '.hhDDhDSSSbDDh.', 12: '....dtttmmmmt..', 13: '....dtttttttm..' },
  cross: { 6: '.DhhDbbSSSSbb..', 7: '..sSdSSbSSbSSs.' },
  pained: { 6: '.DhhDSSbSSbSS..', 7: '..sSdSbSSSSbSs.', 8: '..dsSbSSSSSbS..', 9: '..dSSSbbSSbSSn.', 10: '...dsbuuSSSbnnn', 12: '....dtmEmEmEm..', 13: '....dttmmmmmt..' },
  moved: { 6: '.DhhDSSbSSbSS..', 7: '..sSdSbSSSSbSs.', 8: '..dsSSSSSSSSS..', 9: '..dSSSbbSSbbSn.', 12: '....dtttmmmmt..', 11: '...dstSSSSSmnn.' },
  upward: { 5: '.hhDDhDbbSSbbh.', 6: '.DhhDSSSSSSSS..', 7: '..sSdSwkSSwkSs.', 8: '..dsSSwwSSwwS..', 9: '..dSSSuuSSuuSn.', 10: '...dsSSSSSSSnnn' }
};
const between = (a: number, b: number, k: number): number => a + (b - a) * k;
/** One pose on its way to another. The face and the hands change half way there. */
function posture(was: Act, act: Act, into: number, sand: boolean): Posture {
  const [a, b] = [was, act].map((which): Posture => {
    const p = POSTURES[which];
    if (!sand) return p;
    const lower = (r: Reach, side: 0 | 1) => (r[3] >= 10 ? RESTS[side] : r);
    return { ...p, near: lower(p.near, 0), far: lower(p.far, 1) };
  });
  const k = into / 3;
  if (k >= 1) return b;
  const late = k > 0.5 ? b : a;
  const reach = (p: Reach, q: Reach, hand?: Hand): Reach => [between(p[0], q[0], k), between(p[1], q[1], k), between(p[2], q[2], k), between(p[3], q[3], k), hand];
  const [ah, bh] = [a.head ?? [0, 0, 0], b.head ?? [0, 0, 0]];
  const [af, bf] = [a.feet ?? STANCE, b.feet ?? STANCE];
  return {
    ...late, near: reach(a.near, b.near, late.near[4]), far: reach(a.far, b.far, late.far[4]), lean: between(a.lean ?? 0, b.lean ?? 0, k), dip: between(a.dip ?? 0, b.dip ?? 0, k),
    head: [between(ah[0], bh[0], k), between(ah[1], bh[1], k), between(ah[2], bh[2], k)], feet: [between(af[0], bf[0], k), between(af[1], bf[1], k)]
  };
}
/** Where his feet are when he stands: his weight on the one behind, and the other one out in front. */
const STANCE = [-5.5, 6.5] as const;

const THIGH = 11.2;
const SHIN = 11;
/** Where his hips are when he stands up straight, and how far a foot goes to either side of them in a step. */
const HIP = -24;
const STEP = 11;
/** How much road two steps of his cover, in units of a place, so that his feet stay where he puts them. */
export const CYCLE = 4 * STEP * 2;
/** From his hips to the top of his shoulders. */
const TRUNK_LONG = 13;
/** Where his shoulders hang from, on the near side and the far one, beside the middle of his collar. */
const SHOULDER = { near: -6.2, far: 6.6 };
const collarY = (dip: number, breath: number): number => HIP + dip - TRUNK_LONG - breath;

/** Where the hand that has something in it is, for something that he is doing: pixels in front of him and, less than nought, above the ground. */
export function handOf(act: Act, breath: number): Spot {
  const p = POSTURES[act];
  const side = p.holds === 'near' ? 'near' : 'far';
  const reach = p[side];
  return [1 + (p.lean ?? 0) + SHOULDER[side] + reach[2], collarY(p.dip ?? 0, breath) + 2.6 + reach[3]];
}
/*
 * A cask down a trouser leg, in denim: 0 what lies over a hoop, 1 to 3 from the light to the dark,
 * 4 what is under a hoop and in a fold, 5 the seam down the outside of it.
 */
const BARREL = rowsOf(`
  ...112223...
  ..11122233..
  .1111222533.
  000001222333
  444444444444
  111142225333
  111412225333
  114112225433
  000001222333
  444444444444
  .1112222533.
  ..11222533..
  ...222333...`);
/** With its staves straight, its hoops standing out, and the cloth pulled tight between the two. */
export function bulge(sheet: Sheet, cx: number, cy: number, c: Ramp): void {
  sheet.next();
  const tones = [towards(c[0], SUN, 0.2), c[0], c[1], c[2], towards(c[2], DUSK, 0.3), towards(c[2], DUSK, 0.12)];
  const [x, y] = [Math.round(cx) - 6, Math.round(cy) - 6];
  BARREL.forEach((row, j) => [...row].forEach((q, i) => q !== '.' && sheet.dot(x + i, y + j, tones[Number(q)])));
}

/** A cask down his own trouser leg: the denim swells round it, and the hoops show through in two straight bands. */
function cask(sheet: Sheet, x: number, y: number, far: boolean): void {
  const on = body.paint(sheet, body.poly([x - 2, y - 8], [x + 2, y - 8], [x + 5, y - 3], [x + 5, y + 2], [x + 2, y + 7], [x - 2, y + 7], [x - 5, y + 2], [x - 5, y - 3]), DENIM, { far, onto: !far, dim: 0.34 });
  for (const row of [y - 3, y + 3]) {
    body.band(sheet, on, row, DENIM, 1);
    body.band(sheet, on, row - 1, DENIM, far ? 2 : 3);
  }
}

export function shoe(sheet: Sheet, near: boolean, boot: boolean, x: number, y: number, tip: boolean, shod = false): void {
  const [fx, fy] = [Math.round(x), Math.round(y)];
  sheet.next();
  if (near || boot || shod) {
    const brown = near || shod;
    const c = near ? LEATHER : shod ? FAR_LEATHER : RUBBER;
    const sole = rgb(brown ? '#3d2417' : '#e6dcc4');
    if (!brown) sheet.box(fx - 2, fy - 7, 5, 6, c);
    if (tip) {
      sheet.box(fx - 2, fy - 2, 4, 3, c);
      sheet.box(fx, fy, 4, 2, c);
      sheet.box(fx - 2, fy + 1, 2, 1, sole);
      return;
    }
    sheet.box(fx - 2, fy - 3, 5, 1, c);
    sheet.box(fx - 2, fy - 2, 8, 2, c);
    sheet.box(fx - 2, fy, 8, 1, sole);
    if (brown) sheet.dot(fx + 2, fy - 3, rgb('#f0e2c4'));
    return;
  }
  // The other one is still out there somewhere.
  if (tip) {
    sheet.box(fx - 1, fy - 2, 3, 3, FAR_SKIN);
    sheet.box(fx + 1, fy, 3, 2, FAR_SKIN);
    return;
  }
  sheet.box(fx - 2, fy - 2, 5, 1, FAR_SKIN);
  sheet.box(fx - 2, fy - 1, 7, 2, FAR_SKIN);
  sheet.dot(fx + 5, fy, FAR_SKIN[1]);
  sheet.dot(fx + 3, fy, FAR_SKIN[2]);
}

/* His left foot: a bare one, flat or on its toes. */
const BAREFOOT = rowsOf('.kssk... .ksssskk kllsssdk .kkkkkk.');
const BARETOES = rowsOf('.kk.. .klk. .klsk .ksdk ..kkk');
const BAREUP = rowsOf('.kk. klsk klsk kssk kdsk .kk.');

/** What is on the end of a leg: the shoe he has, and on the other the other one, a fisherman's boot or nothing. */
function foot(sheet: Sheet, p: PacoLook, side: 'near' | 'far', { x, up, as }: Foot): void {
  const y = -Math.round(up);
  const far = side === 'far';
  if (!far || p.shod) return body.shoe(sheet, as, x, y, BROWN, far);
  if (p.boot) {
    body.paint(sheet, body.tube([[x - 0.5, y - 12], [x, y - 2]], [6.4, 5.4]), GUMBOOT);
    body.paint(sheet, body.poly([x - 4, y - 12], [x + 3, y - 12], [x + 3, y - 11], [x - 4, y - 11]), GUMBOOT, { flat: 3, patch: true });
    return body.shoe(sheet, as, x, y, GUMBOOT);
  }
  // The other one is still out there somewhere.
  const rows = as === 'flat' ? BAREFOOT : BARETOES;
  body.stamp(sheet, rows, Math.round(x) - 2, y - rows.length + 1, body.SKIN);
}

/** The jacket, open over a white shirt, or side on when he walks, with a sliver of it down the front. */
function jacket(sheet: Sheet, side: boolean, t: body.Torso): void {
  const [x, y0] = [Math.round(t.top[0]), Math.round(t.top[1])];
  const hem = Math.round(t.hem[1]);
  const coat = body.torso(sheet, t, MUSTARD);
  if (side) {
    for (const [y, [, right]] of body.ends(coat)) {
      if (y >= hem - 2) continue;
      body.dots(sheet, WHITE, 3, [[right - 2, y]]);
      body.dots(sheet, WHITE, 2, [[right - 1, y]]);
    }
    body.band(sheet, coat, hem - 2, MUSTARD, 1);
    body.collar(sheet, [x, y0], WHITE);
    return;
  }
  const shirt = body.front(sheet, coat, t, WHITE, { fx: 1, top: 2.4, low: 1.3, bottom: hem - 3, lapel: MUSTARD });
  const belt = Math.round(body.middle(t, hem - 3) + 0.5);
  body.band(sheet, coat, hem - 3, MUSTARD, 1);
  body.band(sheet, shirt, hem - 3, BROWN, 2);
  body.dots(sheet, MUSTARD, 3, [[belt, hem - 3]]);
  body.band(sheet, coat, hem - 1, MUSTARD, 0);
  body.collar(sheet, [x, y0], WHITE);
}
function buildPaco(p: PacoLook): Picture {
  const sheet = new Sheet(p.face);
  const sand = p.pose === 'sand';
  const walking = p.phase !== null;
  const turn = p.phase === null ? 0 : p.phase / 16;
  const pose = posture(p.was, p.act, p.into, sand);
  const feet = pose.feet ?? STANCE;
  const near: Foot = walking ? stepAt(turn, STEP, 4.6) : { x: feet[0], up: 0, as: 'flat' };
  const far: Foot = walking ? stepAt(turn + 0.5, STEP, 4.6) : { x: feet[1], up: 0, as: 'flat' };
  const dip = Math.round(pose.dip ?? 0);
  // Lowest with his legs apart, and highest going over the one he stands on.
  const bob = walking ? Math.round((Math.abs(near.x - far.x) / (2 * STEP)) * 2.4) : dip;
  const hip = sand ? -4 : HIP + bob;
  const windy = p.sky === 'wind' && p.pose === 'stand';
  const lean = (walking ? 1 : 0) - (windy ? p.face : 0);
  const over = Math.round(pose.lean ?? 0);
  const up = hip - TRUNK_LONG - p.breath;
  const neck = 1 + over + lean - (sand ? 2 : 0);
  const trunk: body.Torso = walking
    ? { top: [neck + 0.5, up], hem: [0, hip + 1], sh: 5.8, waist: 5, low: 5.6 }
    : { top: [neck, up], hem: [lean, hip + 1], sh: 7.4, waist: 5.8, low: 6.6 };

  const leg = (side: 'near' | 'far', hx: number, f: Foot) => {
    const ankle: Spot = [f.x, -2 - f.up];
    // The one he walks on is straight.
    const knee: Spot = walking && !f.up ? [(hx + ankle[0]) / 2 + 0.6, (hip + ankle[1]) / 2] : joint(hx, hip, ankle[0], ankle[1], THIGH, SHIN, 1);
    body.leg(sheet, { hip: [hx, hip], knee, ankle, cloth: DENIM, widths: [6.6, 5.4, 4.4], far: side === 'far' });
    foot(sheet, p, side, f);
  };

  const arm = (side: 'near' | 'far', [ax, ay, bx, by, kind = 'relaxed']: Reach) => {
    const dark = side === 'far';
    const x = walking ? trunk.top[0] + (dark ? 2 : -0.8) : neck + SHOULDER[side];
    const y = up + 2.6;
    // Nothing of him goes under the sand.
    const clear = (v: number, most: number) => (sand ? Math.min(v, most) : v);
    const elbow: Spot = [x + ax, clear(y + ay, -3)];
    const wrist: Spot = [x + bx, clear(y + by, -4)];
    const level = Math.abs(wrist[0] - elbow[0]) >= Math.abs(wrist[1] - elbow[1]);
    const low = wrist[1] > elbow[1];
    const grip: body.HandName = kind === 'relaxed' ? (!low ? 'swing' : walking ? 'swing' : 'hang') : kind === 'point' && !level ? 'finger' : kind;
    const flip = bx < 0 ? kind !== 'relaxed' : dark && grip === 'hang';
    const [hx, hy] = [Math.round(wrist[0]), Math.round(wrist[1])];
    if (p.held && pose.holds === side) {
      // Standing on his palm, or between his finger and his thumb.
      const [left, top] = [hx + (kind === 'palm' ? (flip ? -HANDFUL : 0) : -1), hy - HANDFUL + (kind === 'palm' ? -1 : 3)];
      sheet.next();
      handful(p.held).forEach((c, i) => c && sheet.dot(left + (i % HANDFUL), top + Math.floor(i / HANDFUL), rgb(c)));
    }
    if (pose.mimes?.side === side && p.into >= 3) draw(sheet, PAINT, pose.mimes.what, hx + pose.mimes.at[0], hy + pose.mimes.at[1]);
    body.arm(sheet, { shoulder: [x, y], elbow, wrist, sleeve: MUSTARD, skin: body.SKIN, widths: [6, 5.2, 4.6], cuff: WHITE, grip, flip, far: dark });
  };
  /** An arm that swings with his step, the other way from the leg under it. */
  const swung = (ahead: number): Reach => {
    const at = ahead * 0.6;
    const bend = at + 0.15 + Math.max(0, at) * 0.9;
    const [ex, ey] = [Math.sin(at) * 7, Math.cos(at) * 7];
    return [ex, ey, ex + Math.sin(bend) * 7, ey + Math.cos(bend) * 7];
  };
  const swing = Math.cos(turn * Math.PI * 2);
  const waved = ([ax, ay, bx, by, kind]: Reach, by_: number): Reach => [ax, ay, bx, by + p.lift * by_, kind];
  const acts = !walking && p.pose !== 'thrown' && (p.act !== 'rest' || p.into < 3);
  const forward = !sand && (p.pose === 'thrown' || (acts && pose.far[2] > 2.5));
  const farArm = (): void => {
    if (p.pose === 'thrown') arm('far', [6, -3, 9, -13.5, 'open']);
    else if (acts) arm('far', waved(pose.far, pose.waves?.[1] ?? 0));
    else if (sand) arm('far', RESTS[1]);
    else arm('far', walking ? swung(swing) : HANGS[1]);
  };
  if (!pose.over && !sand && !forward) farArm();

  body.neck(sheet, [neck, up - 2], body.SKIN);
  if (sand) {
    // One leg out along the sand, and one knee up to lean on.
    body.leg(sheet, { hip: [2, -3], knee: [15, -3], ankle: [28, -2], cloth: DENIM, widths: [6, 4.6, 4], far: true });
    body.stamp(sheet, BAREUP, 28, -7, body.SKIN);
  } else {
    leg('far', (walking ? 1.5 : 3) + lean, far);
    if (p.casks) cask(sheet, Math.round(far.x * 0.45 + 2), hip + 10 - Math.round(far.up * 0.3), true);
    leg('near', (walking ? -1.5 : -3) + lean, near);
    if (p.casks > 1) cask(sheet, Math.round(near.x * 0.45 - 3), hip + 10 - Math.round(near.up * 0.3), false);
  }
  // Whatever of his jacket is not done up goes with the wind.
  if (windy) {
    const way = p.face < 0 ? -1 : 1;
    const tip = way * (18 + p.beat);
    body.paint(sheet, body.poly([way * 4, up + 7], [tip, hip - 7 - p.beat * 2], [way * 11, hip], [way * 3, hip + 3]), MUSTARD, { lying: true });
  }
  jacket(sheet, walking, trunk);
  if (!pose.over && forward) farArm();

  const rows = rowsOf(HEAD);
  if (p.wet || p.sky === 'rain') rows.splice(0, WET.length, ...WET);
  if (p.sky === 'wind') rows.splice(0, 6, ...BLOWN[p.face > 0 ? 'behind' : 'before'][p.beat]);
  if (p.sky === 'sun') for (const j of [9, 10, 11]) rows[j] = rows[j].replace(/n(?=n*\.*$)/g, j === 9 ? 'R' : 'r');
  if (acts) for (const [j, row] of Object.entries(MIENS[pose.mien ?? 'plain'])) rows[Number(j)] = row;
  if (p.mouth) rows.splice(-3, 3, ...rowsOf(OPEN[p.mouth]));
  if (p.blink) {
    rows[8] = rows[8].replace(/l/g, 'S');
    rows[9] = rows[9].replace(/[wk]/g, 'l');
  }
  if (p.act === 'frazzled' && p.into >= 3) rows.splice(0, 6, ...FRIZZ);
  const [aside, down, nose] = (acts && pose.head) || [0, 0, 0];
  const [left, top] = [neck - 7 - (windy ? p.face : 0) + Math.round(aside), up - rows.length + Math.round(down)];
  // Where the near knee is up, it is in front of all of him but that.
  if (sand) {
    body.leg(sheet, { hip: [3, -5], knee: [15, -14], ankle: [21, -3], cloth: DENIM, widths: [6, 4.8, 4] });
    body.shoe(sheet, 'flat', 21, 0, BROWN);
  }
  draw(sheet, PAINT, rows, left, top, nose ? i => Math.round((i - 7) * nose) : undefined);
  // It leaves when he does, and a little ahead of him.
  if (p.hat) hatOn(sheet, left + 7, top + (p.pose === 'thrown' ? -6 : 4));
  // From the end of his nose to his shoe, a drop at a time.
  if (p.sky === 'rain' && p.beat) {
    sheet.piece();
    const y = top + [0, 12, 27, 47][p.beat];
    for (let i = 0; i < (p.beat === 1 ? 1 : 2); i++) sheet.dot(left + 15, y + i, [190, 226, 244]);
  }

  if (pose.over || sand) farArm();
  if (p.pose === 'thrown') arm('near', [-6, -3, -8.5, -13, 'open']);
  else if (acts) arm('near', waved(pose.near, pose.waves?.[0] ?? 0));
  else if (sand) arm('near', RESTS[0]);
  else arm('near', walking ? swung(-swing) : HANGS[0]);
  return sheet.finish();
}

const kept = new Map<string, Picture>();

/** How he is to be drawn. `was` and `into` say what he did before and how many thirds of the way he has come from it. */
interface Now {
  face: 1 | -1;
  stride: number;
  walking: boolean;
  talking: boolean;
  casks: number;
  boot: boolean;
  shod?: boolean;
  clock: number;
  act?: Act;
  was?: Act;
  into?: number;
  held?: Item | null;
  hat?: boolean;
}

/** Paco as he is at this moment, made once for each pose there is. */
export function paco(p: Now, pose: PacoLook['pose'], wet = false, sky: Sky | null = null): Picture {
  const phase = p.walking && pose === 'stand' ? phaseAt(p.stride) : null;
  const act = phase !== null || pose === 'thrown' ? 'rest' : (p.act ?? (p.talking ? 'talk' : 'rest'));
  const into = phase === null && p.was && p.was !== act ? Math.min(3, p.into ?? 3) : 3;
  const waves = !!POSTURES[act].waves && (p.talking || act === 'triumph' || act === 'shakeFist' || act === 'scratchHead' || act === 'dandles');
  const look: PacoLook = {
    face: p.face, phase, pose, wet, sky, beat: sky === 'rain' ? Math.floor(p.clock * 5) % 9 % 4 : sky === 'wind' ? Math.floor(p.clock * 7) % 2 : 0, casks: p.casks, boot: p.boot, shod: !!p.shod, talking: p.talking,
    mouth: pose === 'thrown' ? 2 : mouthAt(p), hat: !!p.hat,
    lift: waves ? Math.round(Math.sin(p.clock * (act === 'talk' || act === 'explain' ? 5 : 9)) * 1.5) : 0,
    blink: pose === 'sand' ? !p.talking && act === 'rest' : pose === 'stand' && Math.sin(p.clock * 1.6) > 0.985,
    breath: phase === null && Math.sin(p.clock * 1.9) > 0.2 ? 1 : 0,
    act, was: into < 3 ? p.was! : act, into, held: (POSTURES[act].holds && p.held) || null
  };
  const key = Object.values(look).join();
  let picture = kept.get(key);
  if (!picture) {
    if (kept.size > 500) kept.clear();
    kept.set(key, (picture = buildPaco(look)));
  }
  return picture;
}

/** Only the colours, for the test that looks for letters with none. */
export const PACO_ROWS = [...MIMED, ...[HEAD, OPEN[1], OPEN[2], TRUNK].map(rowsOf), WET, FRIZZ, ...BLOWN.behind, ...BLOWN.before, ...Object.values(MIENS).map(rows => Object.values(rows)).filter(rows => rows.length)];
export const PACO_PAINT = PAINT;
