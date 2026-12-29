/** Everybody who can move, each standing on the point given. */
import { oval, slab, stroke, under, within, type Ctx } from './brush';
import { hamish, nuria, piper } from './fiesta';
import { barrel, boots, captain, dolors, fisher, quim } from './crew';
import { avia, ferran, granny, lawyer } from './elders';
import { FACES, HATS } from './faces';
import { figure, headPaint, HELD, trunkPaint, type Dressed, type Look, type Pose } from './figure';
import { TRUNKS } from './folk';
import { paco } from './paco';
import { stamp } from './pixels';
import { drawings, type Drawing } from './puppet';
import { mix, picture } from './tones';

export type { Look, Pose };
export { drawCask, drawCat, drawCow, drawCrab, drawDog, drawDonkey, drawGull, drawHat, drawLeaving, drawPancetta, drawSheep, drawSteak, drawTin, drawTowel } from './animals';

export interface PacoPose {
  /** 1 to face right, -1 to face left. */
  face: 1 | -1;
  /** Metres of road, in steps; nought when he stands. */
  stride: number;
  walking: boolean;
  talking: boolean;
  /** 0 standing, 1 sitting on the sand. */
  sitting: boolean;
  boot: boolean;
  /** How many casks are down his trousers. */
  casks: number;
  clock: number;
}

export function drawPaco(ctx: Ctx, x: number, y: number, p: PacoPose, turn = 0, aloft = false): void {
  if (!aloft && !turn) oval(ctx, 'rgba(30,20,40,0.28)', x + (p.sitting ? 18 * p.face : 2), y, p.sitting ? 34 : 17, 4);
  const { canvas, ox, oy } = paco(p, turn ? 'thrown' : aloft ? 'aloft' : p.sitting ? 'sand' : 'stand');
  if (turn) stamp(ctx, canvas, x, y - 40, ox, oy - 20, turn);
  else stamp(ctx, canvas, x, y, ox, oy);
}

/** Anybody on the island who is not Paco. */
export function person(ctx: Ctx, x: number, y: number, look: Look, p: Pose): void {
  if (!p.sitting) under(ctx, x, y, 21 * look.tall * (look.wide ?? 1));
  const { canvas, ox, oy } = figure(look, p);
  stamp(ctx, canvas, x, y, ox, oy);
}

/** The captain in her booth out of the rain, as much of her as the window shows, with her tea on the sill where it can steam the glass up. */
export function drawBooth(ctx: Ctx, talking: boolean, clock: number): void {
  within(ctx, 1292, 222, 52, 32, () => {
    slab(ctx, '#ffd98a', 1292, 222, 52, 32);
    person(ctx, 1326, 306, CAST.captain, { face: -1, talking, clock });
    slab(ctx, '#7c5638', 1292, 252, 52, 2);
    for (let i = 0; i < 2; i++) {
      const t = (clock * 0.35 + i / 2) % 1;
      const x = (k: number) => 1298 + i * 4 + Math.sin(k * 0.5 + i) * 2;
      const y = 240 - t * 14;
      if (t < 0.9) stroke(ctx, t < 0.5 ? '#ffffff' : '#fff0cc', 2, x(y), y, x(y - 3), y - 3, x(y - 6), y - 6);
    }
    picture(ctx, `
      kkkkkk..
      kTTTTkkk
      kWWwwk.k
      kWWwwk.k
      kWWwwkkk
      kWwwsk..
      .kkkk...`, { k: '#4a3a50', T: '#8a4a28', W: '#ffffff', w: '#dfe6ea', s: '#a9b6c4' }, 1294, 240);
  });
}

/** Captain Montserrat McTavish, built like a harbour wall, with a mug that says nothing but thinks it. */
export function drawCaptain(ctx: Ctx, x: number, y: number, talking: boolean, clock: number): void {
  person(ctx, x, y, CAST.captain, { face: -1, talking, clock, arms: 'hold' });
  for (let i = 0; i < 2; i++) {
    const t = (clock * 0.4 + i / 2) % 1;
    if (t < 0.8) stroke(ctx, `rgba(255,255,255,${0.6 - t * 0.6})`, 2, x - 27 + Math.sin(t * 7 + i) * 2, y - 50 - t * 16, x - 27 + Math.sin(t * 7 + i + 1) * 2, y - 53 - t * 16);
  }
}

/** Auld Jaume, his barrel and his rod. */
export function drawFisher(ctx: Ctx, x: number, y: number, talking: boolean, clock: number, sway: number): void {
  under(ctx, x + 6, y, 30);
  const seat = barrel();
  stamp(ctx, seat.canvas, x, y, seat.ox, seat.oy);
  person(ctx, x, y - 28, CAST.fisher, { face: 1, talking, clock, sitting: true, arms: 'hold' });
  const tip = Math.sin(clock * 1.3) * 2 * sway;
  const bob = Math.sin(clock * 1.7) * 1.4 * sway;
  stroke(ctx, '#a87c48', 3.4, x + 22, y - 48, x + 34, y - 66);
  stroke(ctx, '#7a5a34', 2, x + 34, y - 66, x + 50, y - 86, x + 60, y - 95 + tip * 0.5, x + 72, y - 101 + tip);
  stroke(ctx, 'rgba(255,255,255,0.7)', 1, x + 72, y - 101 + tip, x + 74, y - 78 + bob);
  slab(ctx, '#f6f2e6', x + 72, y - 80 + bob, 4, 2);
  slab(ctx, '#d8402f', x + 72, y - 78 + bob, 4, 4);
}

/** A pile of left boots, with or without the green one. */
export function drawBoots(ctx: Ctx, x: number, y: number, all: boolean): void {
  under(ctx, x, y, 38);
  const pile = boots(all);
  stamp(ctx, pile.canvas, x, y, pile.ox, pile.oy);
}

export const CAST = {
  dolors: { own: dolors, tall: 0.74, wide: 1.5 },
  quim: { own: quim, tall: 0.64, wide: 1.15 },
  granny: { own: granny, tall: 0.54, wide: 1.1 },
  lawyer: { own: lawyer, tall: 0.56 },
  hamish: { own: hamish, tall: 0.84, wide: 1.45 },
  nuria: { own: nuria, tall: 0.5 },
  piper: { own: piper, tall: 0.62, wide: 1.1 },
  drummer: { tall: 0.6, trunk: 'tunic', top: ['#d9534a', '#a83a38'], trim: '#3f6a9c', buttons: '#f0c86a', legs: ['#3a3f52', '#2a2e3f'], shoes: '#241d28', hair: '#d9b060', face: 'mop', holds: 'drum' },
  horn: { tall: 0.64, wide: 1.25, trunk: 'chain', top: ['#e0b04c', '#b98528'], under: '#f3ecdc', trim: '#a83a4c', buttons: '#7c4a24', legs: ['#5a4a3a', '#43372c'], shoes: '#33241f', hair: '#8a7060', face: 'horn', beard: '#e4dfd8', holds: 'horn' },
  avia: { own: avia, tall: 1.24, wide: 1.2 },
  ferran: { own: ferran, tall: 1.2 },
  captain: { own: captain, tall: 0.66, wide: 1.35 },
  fisher: { own: fisher, tall: 0.62, wide: 1.15 }
} as const satisfies Record<string, Look>;

/** Twelve people with somewhere to be. */
const PASSERS: readonly Dressed[] = [
  { tall: 0.68, wide: 0.9, trunk: 'jumper', top: ['#4f86a8', '#386480'], trim: '#e8dcc0', legs: ['#5a5068', '#3f3850'], shoes: '#7a4a30', hair: '#4a332b', face: 'lad' },
  { tall: 0.62, wide: 0.94, trunk: 'blouse', top: ['#d9695c', '#a8443f'], trim: '#f6ead0', belt: '#7a3a34', buttons: '#f6ead0', skirt: ['#e6b64e', '#b8852e'], hem: 0.62, legs: ['#7a5a6a', '#5a4052'], shoes: '#5a3a34', feet: 'boot', hair: '#dcae58', face: 'long', skin: ['#f2c8a8', '#d39a7a'] },
  { tall: 0.6, wide: 1.05, trunk: 'cardigan', top: ['#6fa86a', '#4a7d4c'], trim: '#8fc07a', under: '#f6ead0', skirt: ['#8a6aa8', '#654c80'], hem: 0.78, legs: ['#5a4a5a', '#43384a'], shoes: '#6a3a30', feet: 'pump', hair: '#cf6a30', face: 'topknot', skin: ['#f4cdb0', '#d59f80'], holds: 'glass' },
  { tall: 0.56, wide: 1.25, trunk: 'jersey', top: ['#e6b445', '#b8842a'], hoops: '#f6f2e6', under: '#f6f2e6', legs: ['#6a5a4a', '#4d4136'], shoes: '#3a2c2a', hair: '#6a4028', hat: 'cap', hatColour: '#75634c', face: 'man', holds: 'glass' },
  { tall: 0.62, wide: 1, trunk: 'coat', top: ['#7d62a0', '#594478'], trim: '#c9564a', legs: ['#4a4a5a', '#35354a'], shoes: '#33272b', hair: '#a8a0a6', beard: '#b8b2b4', hat: 'tammy', hatColour: '#33405a', face: 'oldbeard', stoop: 1, holds: 'stick' },
  { tall: 0.64, wide: 0.92, trunk: 'trench', top: ['#ece2ca', '#c0ad8c'], trim: '#a83a4c', under: '#a83a4c', belt: '#9c7f5c', buttons: '#7a5a44', legs: ['#3f4a62', '#2c344a'], shoes: '#7a2f3a', feet: 'boot', hair: '#33262c', hat: 'beret', hatColour: '#a83348', face: 'bob', skin: ['#f2c8a8', '#d39a7a'], holds: 'glass' },
  { tall: 0.58, wide: 1.2, trunk: 'dress', top: ['#3f86b0', '#2c5f86'], trim: '#f0c04c', skirt: ['#3f86b0', '#2c5f86'], hem: 0.72, legs: ['#8a5a3c', '#6a4028'], bare: true, shoes: '#d9564a', feet: 'pump', hair: '#3a2830', band: '#f6cf5a', face: 'curls', skin: ['#a86e48', '#7f4c34'] },
  { tall: 0.5, wide: 1.1, trunk: 'shawl', top: ['#6a5a78', '#4c405a'], trim: '#b8685a', apron: '#ece4d4', skirt: ['#4f4660', '#393248'], hem: 0.86, legs: ['#4a4048', '#383038'], shoes: '#33272b', hair: '#ddd6ce', beard: '#ddd6ce', face: 'scarf', hatColour: '#4f8a86', band: '#3a6a68', skin: ['#ecbd9c', '#c99274'], stoop: 1, holds: 'stick' },
  { tall: 0.6, wide: 1.4, trunk: 'braces', top: ['#8fb07a', '#648656'], trim: '#a8443f', rolled: true, legs: ['#4f5672', '#3a3f58'], belt: '#5a3826', shoes: '#4a3026', feet: 'boot', hair: '#c9642c', face: 'burly', skin: ['#eeb290', '#c98466'], holds: 'glass' },
  { tall: 0.58, wide: 1, trunk: 'tweed', top: ['#b58a4e', '#856034'], under: '#f0e6cc', trim: '#7a3a4a', buttons: '#5a4028', legs: ['#6f6a5c', '#524c44'], shoes: '#5a3626', hair: '#a59c98', hat: 'cap', hatColour: '#8a6a44', face: 'jowls', skin: ['#e6ab88', '#bd7c60'], stoop: 1 },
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
  quiet.set(i, made);
  return made;
}

/** Every head, hat and trunk on whoever wears it, and what they hold, for the test. */
export const FOLK: readonly Drawing[] = [
  ...([...PASSERS, CAST.drummer, CAST.horn] as readonly Dressed[]).flatMap(look => [
    ...drawings(headPaint(look), FACES[look.face], ...(look.hat ? [HATS[look.hat]] : [])), ...drawings(trunkPaint(look), TRUNKS[look.trunk ?? 'jumper'].rows)
  ]),
  ...Object.values(HELD)
];
