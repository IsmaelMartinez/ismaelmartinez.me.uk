/** Everybody who can move, each standing on the point given. */
import { oval, stroke, under, type Ctx } from './brush';
import type { Act } from './acting';
import { aloftPicture, type Aloft } from './aloft';
import { hamish, nuria, piper } from './fiesta';
import { boots, captain, CREW_CYCLE, dolors, fisher, quim } from './crew';
import { avia, ferran, granny, lawyer } from './elders';
import { FACES, HATS } from './faces';
import { figure, headPaint, HELD, type Dressed, type Look, type Moment, type Pose } from './figure';
import { GERALD } from './gerald';
import { paco } from './paco';
import { stamp } from './pixels';
import { drawings, type Drawing } from './puppet';
import type { Item, Weather } from './story';
import { mix } from './tones';

export type { Look, Pose };
export { strideOf } from './figure';
export { drawCask, drawCat, drawCrab, drawCushion, drawGull, drawHat, drawPancetta, drawSteak, drawTin, drawTowel } from './animals';
export { smudgeOf } from './animals';
export { drawCow, drawLeaving } from './cow';
export { drawBliss, drawDog, drawLying } from './dog';
export { drawDonkey } from './donkey';
export { drawSheep } from './flock';

export interface PacoPose {
  /** 1 to face right, -1 to face left. */
  face: 1 | -1;
  /** Metres of road, in steps; nought when he stands. */
  stride: number;
  walking: boolean;
  /** How much of a trot it is, which is how a long way is taken. */
  run?: number;
  talking: boolean;
  /** 0 standing, 1 sitting on the sand. */
  sitting: boolean;
  boot: boolean;
  /** Both his own shoes. */
  shod?: boolean;
  /** How many casks are down his trousers. */
  casks: number;
  clock: number;
  /** What he does with his arms and his face. Without it he only talks or stands. */
  act?: Act;
  /** What he did before, and how many thirds of the way from it he has come. */
  was?: Act;
  into?: number;
  /** What is in his hand, when he gives something or shows it. */
  held?: Item | null;
  /** The one off the steeple, from when he has it until he hangs it up. */
  hat?: boolean;
}

export function drawPaco(ctx: Ctx, x: number, y: number, p: PacoPose, turn = 0, wet = false, sky: Weather | null = null): void {
  if (!turn) oval(ctx, 'rgba(30,20,40,0.28)', x + (p.sitting ? 20 * p.face : 2), y, p.sitting ? 38 : 18, 4);
  const { canvas, ox, oy } = paco(p, turn ? 'thrown' : p.sitting ? 'sand' : 'stand', wet, sky);
  if (turn) stamp(ctx, canvas, x, y - 52, ox, oy - 26, turn);
  else stamp(ctx, canvas, x, y, ox, oy);
}

/** Paco with his arms round a steeple. */
export function drawAloft(ctx: Ctx, x: number, y: number, p: Aloft): void {
  const { canvas, ox, oy } = aloftPicture(p);
  stamp(ctx, canvas, x, y, ox, oy);
}

/** How long a head is on its way round, with its eyes shut, as everybody's are. */
const ROUND = 0.1;
const heads = new WeakMap<Look, { face: 1 | -1; to: 1 | -1; x: number; from: number; clock: number }>();
/**
 * Nobody is looking one way and then, all at once, the other: whoever has a
 * name shuts his eyes on the way, and two of them never do it in one breath.
 * With a clock that does not run there is no way between, only the one and the other.
 */
export function turning(look: Look, x: number, p: Pose): Pose {
  const to = p.face ?? 1;
  const was = heads.get(look);
  if (!p.clock || !was || Math.abs(was.x - x) > 40 || p.clock < was.clock || p.clock - was.clock > 0.4) {
    heads.set(look, { face: to, to, x, from: 0, clock: p.clock });
    return p;
  }
  was.x = x;
  was.clock = p.clock;
  if (to !== was.to) {
    was.to = to;
    was.from = p.clock + (Math.round(x / 20) % 3) * 0.08;
  }
  if (was.face === to) return p;
  if (p.clock >= was.from + ROUND) was.face = to;
  return { ...p, face: was.face, shut: p.clock >= was.from };
}

/** Anybody on the island who is not Paco. */
export function person(ctx: Ctx, x: number, y: number, look: Look, pose: Pose): void {
  const p = look.own && pose.stride === undefined ? turning(look, x, pose) : pose;
  if (!p.sitting) under(ctx, x, y, 21 * look.tall * (look.wide ?? 1));
  const { canvas, ox, oy } = figure(look, p);
  stamp(ctx, canvas, x, y, ox, oy);
}

/** Captain Montserrat McTavish, built like a harbour wall, with a mug that says nothing but thinks it. */
export function drawCaptain(ctx: Ctx, x: number, y: number, talking: boolean, clock: number, arms: Pose['arms'] = 'hold', look: Look = CAST.captain): void {
  person(ctx, x, y, look, { face: -1, talking, clock, arms });
  for (let i = 0; i < 2; i++) {
    const t = (clock * 0.4 + i / 2) % 1;
    if (t < 0.8) stroke(ctx, `rgba(255,255,255,${0.6 - t * 0.6})`, 2, x - 27 + Math.sin(t * 7 + i) * 2, y - 62 - t * 16, x - 27 + Math.sin(t * 7 + i + 1) * 2, y - 65 - t * 16);
  }
}

/** A pile of left boots, with or without the green one. */
export function drawBoots(ctx: Ctx, x: number, y: number, all: boolean): void {
  under(ctx, x, y, 38);
  const pile = boots(all);
  stamp(ctx, pile.canvas, x, y, pile.ox, pile.oy);
}

/** Angus, whose trumpet has been on the beach since last night. */
const HORNIST = { tall: 0.64, wide: 1.25, trunk: 'chain', top: ['#e0b04c', '#b98528'], under: '#f3ecdc', trim: '#a83a4c', buttons: '#7c4a24', legs: ['#5a4a3a', '#43372c'], shoes: '#33241f', hair: '#8a7060', face: 'horn', beard: '#e4dfd8', holds: 'horn' } as const satisfies Dressed;

/** Hamish with a man for a caber, and what he does after. */
export const HAMISH = Object.fromEntries((['winds', 'heaves', 'lets', 'looks', 'covers'] as const).map(how => [how, { own: (m: Moment) => hamish(m, how), tall: 0.84, wide: 1.45 }])) as Record<'winds' | 'heaves' | 'lets' | 'looks' | 'covers', Look>;

export const CAST = {
  dolors: { own: dolors, tall: 0.74, wide: 1.5, step: CREW_CYCLE / 8 },
  quim: { own: quim, tall: 0.64, wide: 1.15, step: CREW_CYCLE / 8 },
  granny: { own: granny, tall: 0.54, wide: 1.1 },
  lawyer: { own: lawyer, tall: 0.56, step: 5 },
  gerald: GERALD.shop,
  hamish: { own: hamish, tall: 0.84, wide: 1.45, step: 8 },
  nuria: { own: nuria, tall: 0.5, step: 5 },
  piper: { own: piper, tall: 0.62, wide: 1.1 },
  drummer: { tall: 0.6, trunk: 'tunic', top: ['#d9534a', '#a83a38'], trim: '#3f6a9c', buttons: '#f0c86a', legs: ['#3a3f52', '#2a2e3f'], shoes: '#241d28', hair: '#d9b060', face: 'mop', holds: 'drum' },
  horn: HORNIST,
  brolly: { ...HORNIST, holds: 'brolly' },
  avia: { own: avia, tall: 1.24, wide: 1.2 },
  ferran: { own: ferran, tall: 1.2 },
  captain: { own: captain, tall: 0.66, wide: 1.35, step: CREW_CYCLE / 8 },
  fisher: { own: fisher, tall: 0.62, wide: 1.15, step: CREW_CYCLE / 8 }
} as const satisfies Record<string, Look>;

/** Twelve people with somewhere to be. */
const PASSERS: readonly Dressed[] = [
  { tall: 0.68, wide: 0.9, trunk: 'jumper', top: ['#4f86a8', '#386480'], trim: '#e8dcc0', legs: ['#5a5068', '#3f3850'], shoes: '#7a4a30', hair: '#4a332b', face: 'lad', stance: 'pocket' },
  { tall: 0.62, wide: 0.94, trunk: 'blouse', top: ['#d9695c', '#a8443f'], trim: '#f6ead0', belt: '#7a3a34', buttons: '#f6ead0', skirt: ['#e6b64e', '#b8852e'], hem: 0.62, legs: ['#7a5a6a', '#5a4052'], shoes: '#5a3a34', feet: 'boot', hair: '#dcae58', face: 'long', skin: ['#f2c8a8', '#d39a7a'] },
  { tall: 0.6, wide: 1.05, trunk: 'cardigan', top: ['#6fa86a', '#4a7d4c'], trim: '#8fc07a', under: '#f6ead0', skirt: ['#8a6aa8', '#654c80'], hem: 0.78, legs: ['#5a4a5a', '#43384a'], shoes: '#6a3a30', feet: 'pump', hair: '#cf6a30', face: 'topknot', skin: ['#f4cdb0', '#d59f80'], holds: 'glass' },
  { tall: 0.56, wide: 1.25, trunk: 'jersey', top: ['#e6b445', '#b8842a'], hoops: '#f6f2e6', under: '#f6f2e6', legs: ['#6a5a4a', '#4d4136'], shoes: '#3a2c2a', hair: '#6a4028', hat: 'cap', hatColour: '#75634c', face: 'man', holds: 'glass' },
  { tall: 0.62, wide: 1, trunk: 'coat', top: ['#7d62a0', '#594478'], trim: '#c9564a', legs: ['#4a4a5a', '#35354a'], shoes: '#33272b', hair: '#a8a0a6', beard: '#b8b2b4', hat: 'tammy', hatColour: '#33405a', face: 'oldbeard', stoop: 1, holds: 'stick' },
  { tall: 0.64, wide: 0.92, trunk: 'trench', top: ['#ece2ca', '#c0ad8c'], trim: '#a83a4c', under: '#a83a4c', belt: '#9c7f5c', buttons: '#7a5a44', legs: ['#3f4a62', '#2c344a'], shoes: '#7a2f3a', feet: 'boot', hair: '#33262c', hat: 'beret', hatColour: '#a83348', face: 'bob', skin: ['#f2c8a8', '#d39a7a'], holds: 'glass' },
  { tall: 0.58, wide: 1.2, trunk: 'dress', top: ['#3f86b0', '#2c5f86'], trim: '#f0c04c', skirt: ['#3f86b0', '#2c5f86'], hem: 0.72, legs: ['#8a5a3c', '#6a4028'], bare: true, shoes: '#d9564a', feet: 'pump', hair: '#3a2830', band: '#f6cf5a', face: 'curls', skin: ['#a86e48', '#7f4c34'] },
  { tall: 0.5, wide: 1.1, trunk: 'shawl', top: ['#6a5a78', '#4c405a'], trim: '#b8685a', apron: '#ece4d4', skirt: ['#4f4660', '#393248'], hem: 0.86, legs: ['#4a4048', '#383038'], shoes: '#33272b', hair: '#ddd6ce', beard: '#ddd6ce', face: 'scarf', hatColour: '#4f8a86', band: '#3a6a68', skin: ['#ecbd9c', '#c99274'], stoop: 1, holds: 'stick' },
  { tall: 0.6, wide: 1.4, trunk: 'braces', top: ['#8fb07a', '#648656'], trim: '#a8443f', rolled: true, legs: ['#4f5672', '#3a3f58'], belt: '#5a3826', shoes: '#4a3026', feet: 'boot', hair: '#c9642c', face: 'burly', skin: ['#eeb290', '#c98466'], holds: 'glass' },
  { tall: 0.58, wide: 1, trunk: 'tweed', top: ['#b58a4e', '#856034'], under: '#f0e6cc', trim: '#7a3a4a', buttons: '#5a4028', legs: ['#6f6a5c', '#524c44'], shoes: '#5a3626', hair: '#a59c98', hat: 'cap', hatColour: '#8a6a44', face: 'jowls', skin: ['#e6ab88', '#bd7c60'], stoop: 1, stance: 'behind' },
  { tall: 0.4, wide: 0.9, trunk: 'dungarees', top: ['#f3e6c8', '#cdb692'], trim: '#d9564a', rolled: true, legs: ['#4f7fae', '#365c86'], shoes: '#d9443f', hair: '#8a4a2a', band: '#f0c04c', face: 'pigtails', skin: ['#f2c8a8', '#d39a7a'] },
  { tall: 0.64, wide: 1.1, trunk: 'waistcoat', top: ['#4a5f52', '#33463d'], under: '#f3ecdc', trim: '#a83a4c', sleeve: ['#f3ecdc', '#cbbfaa'], rolled: true, skirt: ['#4f9474', '#356b56'], tartan: '#e6b64e', hem: 0.5, legs: ['#e9b48c', '#c98d68'], bare: true, socks: '#ece2ca', shoes: '#33272b', hair: '#b5562c', face: 'jaw' }
];
const passing = new Map<number, Dressed>();

/** Whoever happens to be passing. */
export function passer(i: number): Dressed {
  const known = passing.get(i);
  if (known) return known;
  const look: Dressed = { ...PASSERS[i % PASSERS.length] };
  passing.set(i, look);
  return look;
}

const quiet = new Map<number, Dressed>();
/** The same, going by in the street: in the colours of the street, so that nobody takes them for somebody to talk to. */
export function stranger(i: number): Dressed {
  const known = quiet.get(i);
  if (known) return known;
  const dull = (v: unknown): unknown => (Array.isArray(v) ? v.map(dull) : typeof v === 'string' && v[0] === '#' ? mix(v, '#b4a698', 0.5) : v);
  const look = PASSERS[i % PASSERS.length];
  const made = Object.fromEntries(Object.entries({ skin: ['#e9b48c', '#c98d68'], ...look }).map(([k, v]) => [k, dull(v)])) as unknown as Dressed;
  // Farther off, and so smaller.
  made.tall = look.tall * 0.86;
  quiet.set(i, made);
  return made;
}

const keen = new Map<number, Dressed>();
/** And once a man has been up the steeple: each with something to show for it, to wear, to wave or to eat. */
export function fan(i: number): Dressed {
  const known = keen.get(i);
  if (known) return known;
  const look = stranger(i);
  const how = i % 3;
  const made: Dressed = how === 0 && FACES[look.face][0].length === HATS.paper[0].length ? { ...look, hat: 'paper', hatColour: '#ddd2bd', band: '#a8504a' } : { ...look, holds: how === 1 ? 'bread' : 'pennant' };
  keen.set(i, made);
  return made;
}

/** Every head and hat on whoever wears it, and what they hold, for the test. */
export const FOLK: readonly Drawing[] = [
  ...([...PASSERS, CAST.drummer, CAST.horn, CAST.brolly] as readonly Dressed[]).flatMap(look => [
    ...drawings(headPaint(look), FACES[look.face], ...(look.hat ? [HATS[look.hat]] : []))
  ]),
  ...Object.values(HELD)
];
