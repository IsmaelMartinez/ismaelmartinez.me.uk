/**
 * The season: sixteen rounds in the order of the 1992 calendar, each with what
 * makes it that place. Geometry comes from `circuits.data.ts`; everything here
 * is dressing and character. DOM-free.
 */
import type { CIRCUIT_DATA } from './circuits.data';

export type CircuitId = keyof typeof CIRCUIT_DATA;
export type Sky = 'day' | 'gold' | 'soft' | 'rain' | 'dusk';
/**
 * What can be planted. Some stand for their neighbours, which look the same at speed: `maple` for ash, lime and
 * plane, `oak` for elm and cottonwood, `beech` for hornbeam, `holm` for cork oak and camphor, `willow` for the
 * pepper trees of Mexico, `bloom` for whatever flowers purple on race day (jacaranda, quaresmeira).
 */
export type TreeKind =
  | 'oak' | 'maple' | 'beech' | 'birch' | 'poplar' | 'willow' | 'umbrella' | 'cypress' | 'holm' | 'olive'
  | 'gum' | 'thorn' | 'canopy' | 'parana' | 'bloom' | 'sugi' | 'fir' | 'pine' | 'palm';
/** Kinds and how many of each, relative to one another. */
export type Planting = Partial<Record<TreeKind, number>>;

type Tint = [number, number, number];

export interface CircuitDef {
  name: string;
  /** Three-letter country code, shown on the calendar. */
  country: string;
  laps: number;
  sky: Sky;
  /** How often it rains on race day, 0 to 1. */
  rain: number;
  /** Set on the track that is being driven, never in the table below. */
  wet?: boolean;
  /** Turns the sky so the sun sits where the circuit looks best, radians. */
  sun: number;
  /**
   * How the light of this place bends that sky, over what every circuit under it has: how high the sun stands (degrees), how
   * strong it is, the colour of the dome and of the air along the horizon (linear multipliers), how thick that air is
   * against the usual, and saturation and warmth of the picture. A day of rain is the same everywhere.
   */
  light?: { el?: number; power?: number; dome?: Tint; horizon?: Tint; haze?: number; grade?: [number, number] };
  /** What the hills on the horizon are covered with, linear, and the height in metres above the circuit from which they are white. */
  hillside?: Tint;
  snow?: number;
  /** Grass beside the road before the wall, metres. */
  verge: number;
  /** Extra room outside a slow corner, metres. */
  runoff: number;
  gravel: boolean;
  /** Height of the hills around the circuit, metres. */
  hills: number;
  camber?: number;
  /** Tint of the grass, linear multipliers, the colour of the earth under it, linear, and from 0 to 1 how much of that shows. */
  grass: Tint;
  soil: Tint;
  bare: number;
  /** What grows in the woods, and what is planted in parks, gardens and along streets: from the plant records round each circuit (`scripts/grandprix/flora.py`). */
  woods: Planting;
  planted: Planting;
  /** 0 to 1: how thickly the trees stand. */
  forest: number;
  /** City circuits get walls and buildings to the kerb. */
  street?: 'riviera' | 'city';
  water?: boolean;
  /** The pits are on the left of the start straight. */
  pitsLeft?: boolean;
  /** Metres from the line at which the slip road to the pits leaves the circuit, is beyond the wall, and is back on it. */
  pit: [off: number, lane: number, on: number];
  /** The way out where it is more than a line drawn from the one to the other: metres it runs on beside the circuit before it turns to it, and metres it swings wide first. */
  exit?: [late: number, wide: number];
  /** What the pit lane is built of: its wall, the ground of its signs, the tint of what lies before the garages (linear multipliers), and what that is where it is not big slabs: old tarmac dug up and patched, or concrete brushed across with a painted band along the doors. */
  lane: { wall: 'bare' | 'white' | 'old'; board: string; slab: [number, number, number]; floor?: 'tar' | 'brushed' };
  /** Lap distances of a tunnel, metres. */
  tunnel?: [number, number];
  kerb: [string, string];
}

const [NAVY, GREEN, INK, CRIMSON] = ['#1146a6', '#0b5c3a', '#17191d', '#a3161b'];
const RED: [string, string] = ['#c4161c', '#f1efe8'];
const BLUE: [string, string] = ['#1d4fa8', '#f1efe8'];

export const CIRCUITS: Record<CircuitId, CircuitDef> = {
  kyalami: {
    name: 'Kyalami', country: 'RSA', pitsLeft: true, pit: [-215, -128, 240], exit: [20, 1], lane: { wall: 'white', board: GREEN, slab: [1.3, 1.14, 0.94] }, laps: 3, rain: 0.15, sky: 'day', sun: 0.6, verge: 9, runoff: 22, gravel: true, hills: 26,
    grass: [1.5, 1.06, 0.54], soil: [0.27, 0.088, 0.04], bare: 0.9,
    woods: { thorn: 4, gum: 3, canopy: 1 }, planted: { thorn: 4, canopy: 3, gum: 2, willow: 1 }, forest: 0.25, kerb: RED,
    light: { el: 52, power: 1.08, dome: [0.84, 0.93, 1.08], horizon: [0.96, 0.98, 1.02], haze: 0.6 }, hillside: [0.12, 0.095, 0.045]
  },
  mexico: {
    name: 'Mexico City', country: 'MEX', pit: [-330, -215, 300], exit: [70, 2], lane: { wall: 'white', board: GREEN, slab: [1.35, 1.3, 1.22] }, laps: 3, rain: 0.15, sky: 'soft', sun: 2.2, verge: 8, runoff: 18, gravel: true, hills: 10,
    camber: 2.4, grass: [1.18, 1.0, 0.68], soil: [0.175, 0.148, 0.115], bare: 0.75,
    woods: { gum: 4, cypress: 1, maple: 1, willow: 1 }, planted: { gum: 5, maple: 2, willow: 2, bloom: 2, palm: 1, cypress: 1 }, forest: 0.5, kerb: RED,
    light: { el: 46, power: 1.1, dome: [1.03, 0.98, 0.9], horizon: [1.04, 0.9, 0.7], haze: 1.2 }, hillside: [0.07, 0.072, 0.042], snow: 2450
  },
  interlagos: {
    name: 'Interlagos', country: 'BRA', pitsLeft: true, pit: [-335, -240, 230], lane: { wall: 'old', board: NAVY, slab: [0.95, 0.92, 0.9], floor: 'tar' }, laps: 3, rain: 0.45, sky: 'day', sun: 3.6, verge: 8, runoff: 18, gravel: true, hills: 24,
    grass: [0.84, 1.06, 0.56], soil: [0.2, 0.085, 0.045], bare: 0.55,
    woods: { canopy: 6, gum: 2, parana: 1, bloom: 1 }, planted: { canopy: 5, bloom: 1, palm: 1, parana: 1, gum: 1 }, forest: 0.35, kerb: ['#e0b21a', '#1c7a3e'],
    light: { el: 50, dome: [1.08, 1.07, 1.02], horizon: [1.3, 1.24, 1.08], haze: 1.15 }
  },
  montmelo: {
    name: 'Montmeló', country: 'ESP', pit: [-545, -430, 310], exit: [80, 2.2], lane: { wall: 'bare', board: NAVY, slab: [1.25, 1.15, 1] }, laps: 3, rain: 0.2, sky: 'gold', sun: 1.2, verge: 10, runoff: 26, gravel: true, hills: 40,
    grass: [1.26, 1.03, 0.62], soil: [0.27, 0.19, 0.115], bare: 0.6,
    woods: { umbrella: 5, holm: 5, oak: 1 }, planted: { holm: 3, umbrella: 3, maple: 2, olive: 2, cypress: 2, poplar: 2 }, forest: 0.4, kerb: RED,
    light: { haze: 0.8 }, hillside: [0.05, 0.064, 0.034]
  },
  imola: {
    name: 'Imola', country: 'SMR', pit: [-206, -126, 280], exit: [40, 1.6], lane: { wall: 'old', board: NAVY, slab: [1.05, 1, 0.94], floor: 'tar' }, laps: 3, rain: 0.25, sky: 'soft', sun: 0.2, verge: 8, runoff: 20, gravel: true, hills: 36,
    grass: [0.96, 1.04, 0.64], soil: [0.17, 0.125, 0.08], bare: 0.3,
    woods: { oak: 5, maple: 3, beech: 1 }, planted: { maple: 3, oak: 2, umbrella: 2, cypress: 2, poplar: 2, olive: 1 }, forest: 0.75, kerb: RED,
    light: { power: 1.08, dome: [1.02, 1, 0.95], horizon: [1.06, 1, 0.9] }
  },
  monaco: {
    name: 'Monaco', country: 'MON', pit: [-226, -160, 220], lane: { wall: 'white', board: CRIMSON, slab: [0.72, 0.74, 0.78], floor: 'brushed' }, laps: 3, rain: 0.3, sky: 'day', sun: 2.7, verge: 1.2, runoff: 3, gravel: false, hills: 60,
    grass: [1, 1, 0.8], soil: [0.24, 0.19, 0.13], bare: 0.3,
    woods: { umbrella: 4, holm: 4, olive: 2 }, planted: { palm: 6, olive: 1, umbrella: 1, cypress: 1 }, forest: 0.12, street: 'riviera', water: true, tunnel: [1660, 2050],
    kerb: RED,
    light: { power: 1.05, dome: [0.92, 0.98, 1.05], haze: 0.75 }, hillside: [0.13, 0.13, 0.095]
  },
  montreal: {
    name: 'Montréal', country: 'CAN', pitsLeft: true, pit: [-226, -140, 280], exit: [40, 1.2], lane: { wall: 'bare', board: NAVY, slab: [1.15, 1.16, 1.18] }, laps: 3, rain: 0.35, sky: 'day', sun: 5.0, verge: 5, runoff: 12, gravel: true, hills: 6,
    grass: [0.84, 1.06, 0.66], soil: [0.13, 0.1, 0.072], bare: 0.2,
    woods: { maple: 6, oak: 4, birch: 1, fir: 1 }, planted: { maple: 5, oak: 3, willow: 2, birch: 1, fir: 1 }, forest: 0.7, water: true, kerb: RED,
    light: { el: 48, dome: [0.92, 0.98, 1.05], horizon: [1.02, 1.03, 1], haze: 0.55 }, hillside: [0.035, 0.066, 0.026]
  },
  magnycours: {
    name: 'Magny-Cours', country: 'FRA', pitsLeft: true, pit: [-206, -126, 300], lane: { wall: 'white', board: NAVY, slab: [1.1, 1.08, 1.04], floor: 'brushed' }, laps: 3, rain: 0.3, sky: 'soft', sun: 4.1, verge: 10, runoff: 24, gravel: true, hills: 14,
    grass: [0.96, 1.06, 0.64], soil: [0.18, 0.135, 0.085], bare: 0.25,
    woods: { oak: 6, beech: 2, maple: 2 }, planted: { oak: 3, poplar: 2, maple: 2, willow: 1 }, forest: 0.3, kerb: BLUE,
    light: { el: 46, power: 1.18, dome: [0.92, 0.98, 1.06], haze: 0.85 }
  },
  silverstone: {
    name: 'Silverstone', country: 'GBR', pit: [-330, -225, 190], lane: { wall: 'bare', board: INK, slab: [0.74, 0.76, 0.79] }, laps: 3, rain: 0.45, sky: 'soft', sun: 1.7, verge: 11, runoff: 28, gravel: true, hills: 7,
    grass: [0.76, 1.05, 0.6], soil: [0.1, 0.074, 0.05], bare: 0.15,
    woods: { oak: 4, maple: 4, birch: 2 }, planted: { oak: 3, maple: 3, birch: 1, willow: 1 }, forest: 0.2, kerb: RED,
    light: { power: 0.95, dome: [0.92, 0.97, 1.04], horizon: [0.92, 0.97, 1.04], haze: 0.9 }
  },
  hockenheim: {
    name: 'Hockenheim', country: 'GER', pit: [-226, -136, 240], exit: [20, 0.8], lane: { wall: 'bare', board: NAVY, slab: [1.05, 1.06, 1.07] }, laps: 3, rain: 0.35, sky: 'day', sun: 3.0, verge: 7, runoff: 18, gravel: true, hills: 6,
    grass: [0.86, 1.02, 0.68], soil: [0.24, 0.185, 0.12], bare: 0.4,
    woods: { pine: 9, birch: 2, beech: 1 }, planted: { pine: 3, maple: 2, birch: 2, oak: 1, poplar: 1 }, forest: 1, kerb: RED,
    light: { dome: [1.05, 1.03, 0.98], horizon: [1.16, 1.1, 0.96], haze: 1.15 }, hillside: [0.035, 0.055, 0.028]
  },
  hungaroring: {
    name: 'Hungaroring', country: 'HUN', pit: [-226, -140, 290], exit: [60, 1.7], lane: { wall: 'bare', board: NAVY, slab: [1, 1, 1] }, laps: 3, rain: 0.2, sky: 'gold', sun: 3.4, verge: 9, runoff: 20, gravel: true, hills: 34,
    grass: [1.34, 1.04, 0.56], soil: [0.215, 0.165, 0.105], bare: 0.55,
    woods: { oak: 5, maple: 4, beech: 1 }, planted: { maple: 4, poplar: 2, oak: 2, pine: 1 }, forest: 0.35, kerb: RED,
    light: { el: 17, dome: [1.05, 1, 0.92], horizon: [1.04, 0.98, 0.86], haze: 1.2 }
  },
  spa: {
    name: 'Spa', country: 'BEL', pit: [-200, -122, 176], lane: { wall: 'old', board: INK, slab: [0.76, 0.78, 0.8], floor: 'tar' }, laps: 3, rain: 0.6, sky: 'soft', sun: 0.9, verge: 8, runoff: 22, gravel: true, hills: 110,
    grass: [0.66, 0.96, 0.66], soil: [0.085, 0.066, 0.048], bare: 0.15,
    woods: { fir: 7, beech: 3, birch: 1, pine: 1 }, planted: { beech: 2, maple: 2, birch: 2, fir: 2, oak: 1 }, forest: 1, kerb: RED,
    light: { power: 0.9, dome: [0.86, 0.95, 1], horizon: [0.84, 0.94, 0.98], haze: 1.2 }, hillside: [0.02, 0.036, 0.022]
  },
  monza: {
    name: 'Monza', country: 'ITA', pit: [-345, -245, 320], exit: [90, 3], lane: { wall: 'old', board: GREEN, slab: [1.2, 1.08, 0.92], floor: 'tar' }, laps: 3, rain: 0.2, sky: 'gold', sun: 4.4, verge: 8, runoff: 24, gravel: true, hills: 6,
    grass: [0.96, 1.04, 0.64], soil: [0.165, 0.125, 0.082], bare: 0.3,
    woods: { oak: 5, beech: 4, maple: 3 }, planted: { maple: 3, oak: 3, beech: 1, poplar: 1 }, forest: 1, kerb: RED,
    light: { haze: 0.9 }, hillside: [0.075, 0.085, 0.07], snow: 2600
  },
  estoril: {
    name: 'Estoril', country: 'POR', pit: [-345, -245, 285], exit: [50, 1.7], lane: { wall: 'white', board: NAVY, slab: [1.35, 1.24, 1.06] }, laps: 3, rain: 0.25, sky: 'day', sun: 5.6, verge: 8, runoff: 20, gravel: true, hills: 44,
    grass: [1.34, 1.04, 0.56], soil: [0.29, 0.19, 0.105], bare: 0.65,
    woods: { umbrella: 5, holm: 3, gum: 3 }, planted: { umbrella: 4, holm: 2, olive: 2, cypress: 1, palm: 1 }, forest: 0.4, kerb: RED,
    light: { el: 50, power: 1.1, dome: [0.92, 0.99, 1.05], horizon: [1.04, 1.05, 1.04], haze: 0.6 }, hillside: [0.045, 0.058, 0.03]
  },
  suzuka: {
    name: 'Suzuka', country: 'JPN', pit: [-345, -245, 310], exit: [60, 2.2], lane: { wall: 'white', board: INK, slab: [0.92, 0.86, 0.8], floor: 'brushed' }, laps: 3, rain: 0.4, sky: 'dusk', sun: 2.4, verge: 8, runoff: 22, gravel: true, hills: 30,
    grass: [0.88, 1.03, 0.68], soil: [0.16, 0.115, 0.075], bare: 0.3,
    woods: { sugi: 5, holm: 4, maple: 2, pine: 1 }, planted: { holm: 3, maple: 3, pine: 2, sugi: 1 }, forest: 0.6, kerb: RED,
    light: { el: 23, power: 1.6, dome: [1.75, 1.62, 1.52], haze: 0.85 }, hillside: [0.03, 0.05, 0.03]
  },
  adelaide: {
    name: 'Adelaide', country: 'AUS', pit: [-224, -140, 215], lane: { wall: 'bare', board: GREEN, slab: [1.3, 1.2, 1.06] }, laps: 3, rain: 0.35, sky: 'gold', sun: 0.4, verge: 2.2, runoff: 9, gravel: false, hills: 5,
    grass: [1.4, 1.1, 0.56], soil: [0.22, 0.165, 0.11], bare: 0.6,
    woods: { gum: 6, olive: 1, pine: 1 }, planted: { gum: 4, oak: 3, bloom: 2, maple: 2, palm: 1, olive: 1 }, forest: 0.45, street: 'city', kerb: RED,
    light: { haze: 0.75 }, hillside: [0.11, 0.095, 0.045]
  }
};

export const SEASON: readonly CircuitId[] = [
  'kyalami', 'mexico', 'interlagos', 'montmelo', 'imola', 'monaco', 'montreal', 'magnycours',
  'silverstone', 'hockenheim', 'hungaroring', 'spa', 'monza', 'estoril', 'suzuka', 'adelaide'
];
