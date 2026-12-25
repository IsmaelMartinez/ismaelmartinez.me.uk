/**
 * The season: sixteen rounds in the order of the 1992 calendar, each with what
 * makes it that place. Geometry comes from `circuits.data.ts`; everything here
 * is dressing and character. DOM-free.
 */
import type { CIRCUIT_DATA } from './circuits.data';

export type CircuitId = keyof typeof CIRCUIT_DATA;
export type Sky = 'day' | 'gold' | 'soft' | 'rain' | 'dusk';
export type TreeKind = 'broad' | 'round' | 'fir' | 'pine' | 'dry' | 'jacaranda' | 'palm';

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
  /** Grass beside the road before the wall, metres. */
  verge: number;
  /** Extra room outside a slow corner, metres. */
  runoff: number;
  gravel: boolean;
  /** Height of the hills around the circuit, metres. */
  hills: number;
  camber?: number;
  /** Tint of the grass, linear multipliers. */
  grass: [number, number, number];
  trees: TreeKind[];
  /** 0 to 1: how thickly the trees stand. */
  forest: number;
  /** City circuits get walls and buildings to the kerb. */
  street?: 'riviera' | 'city';
  water?: boolean;
  /** The pits are on the left of the start straight. */
  pitsLeft?: boolean;
  /** Lap distances of a tunnel, metres. */
  tunnel?: [number, number];
  kerb: [string, string];
}

const RED: [string, string] = ['#c4161c', '#f1efe8'];
const BLUE: [string, string] = ['#1d4fa8', '#f1efe8'];

export const CIRCUITS: Record<CircuitId, CircuitDef> = {
  kyalami: {
    name: 'Kyalami', country: 'RSA', pitsLeft: true, laps: 3, rain: 0.15, sky: 'day', sun: 0.6, verge: 9, runoff: 22, gravel: true, hills: 26,
    grass: [1.15, 1.0, 0.62], trees: ['dry', 'broad'], forest: 0.25, kerb: RED
  },
  mexico: {
    name: 'Mexico City', country: 'MEX', laps: 3, rain: 0.15, sky: 'soft', sun: 2.2, verge: 8, runoff: 18, gravel: true, hills: 10,
    camber: 2.4, grass: [1.08, 1.0, 0.68], trees: ['round', 'broad', 'jacaranda'], forest: 0.5, kerb: RED
  },
  interlagos: {
    name: 'Interlagos', country: 'BRA', pitsLeft: true, laps: 3, rain: 0.45, sky: 'day', sun: 3.6, verge: 8, runoff: 18, gravel: true, hills: 24,
    grass: [0.86, 1.06, 0.62], trees: ['broad', 'round'], forest: 0.35, kerb: ['#e0b21a', '#1c7a3e']
  },
  montmelo: {
    name: 'Montmeló', country: 'ESP', laps: 3, rain: 0.2, sky: 'gold', sun: 1.2, verge: 10, runoff: 26, gravel: true, hills: 40,
    grass: [1.12, 1.0, 0.64], trees: ['pine', 'dry', 'broad'], forest: 0.4, kerb: RED
  },
  imola: {
    name: 'Imola', country: 'SMR', laps: 3, rain: 0.25, sky: 'soft', sun: 0.2, verge: 8, runoff: 20, gravel: true, hills: 36,
    grass: [0.92, 1.05, 0.66], trees: ['broad', 'round', 'pine'], forest: 0.75, kerb: RED
  },
  monaco: {
    name: 'Monaco', country: 'MON', laps: 3, rain: 0.3, sky: 'day', sun: 2.7, verge: 1.2, runoff: 3, gravel: false, hills: 60,
    grass: [1, 1, 0.8], trees: ['palm', 'pine'], forest: 0.12, street: 'riviera', water: true, tunnel: [1610, 1880],
    kerb: RED
  },
  montreal: {
    name: 'Montréal', country: 'CAN', pitsLeft: true, laps: 3, rain: 0.35, sky: 'day', sun: 5.0, verge: 5, runoff: 12, gravel: true, hills: 6,
    grass: [0.88, 1.06, 0.7], trees: ['round', 'broad', 'fir'], forest: 0.7, water: true, kerb: RED
  },
  magnycours: {
    name: 'Magny-Cours', country: 'FRA', pitsLeft: true, laps: 3, rain: 0.3, sky: 'soft', sun: 4.1, verge: 10, runoff: 24, gravel: true, hills: 14,
    grass: [0.92, 1.05, 0.68], trees: ['round', 'broad'], forest: 0.3, kerb: BLUE
  },
  silverstone: {
    name: 'Silverstone', country: 'GBR', laps: 3, rain: 0.45, sky: 'soft', sun: 1.7, verge: 11, runoff: 28, gravel: true, hills: 7,
    grass: [0.86, 1.06, 0.7], trees: ['round', 'broad'], forest: 0.2, kerb: RED
  },
  hockenheim: {
    name: 'Hockenheim', country: 'GER', laps: 3, rain: 0.35, sky: 'day', sun: 3.0, verge: 7, runoff: 18, gravel: true, hills: 6,
    grass: [0.88, 1.03, 0.7], trees: ['fir', 'pine', 'fir', 'broad'], forest: 1, kerb: RED
  },
  hungaroring: {
    name: 'Hungaroring', country: 'HUN', laps: 3, rain: 0.2, sky: 'gold', sun: 3.4, verge: 9, runoff: 20, gravel: true, hills: 34,
    grass: [1.14, 1.0, 0.62], trees: ['round', 'dry', 'broad'], forest: 0.35, kerb: RED
  },
  spa: {
    name: 'Spa', country: 'BEL', laps: 3, rain: 0.6, sky: 'soft', sun: 0.9, verge: 8, runoff: 22, gravel: true, hills: 110,
    grass: [0.8, 1.0, 0.72], trees: ['fir', 'fir', 'pine', 'round'], forest: 1, kerb: RED
  },
  monza: {
    name: 'Monza', country: 'ITA', laps: 3, rain: 0.2, sky: 'gold', sun: 4.4, verge: 8, runoff: 24, gravel: true, hills: 6,
    grass: [0.96, 1.04, 0.66], trees: ['broad', 'round', 'broad'], forest: 1, kerb: RED
  },
  estoril: {
    name: 'Estoril', country: 'POR', laps: 3, rain: 0.25, sky: 'day', sun: 5.6, verge: 8, runoff: 20, gravel: true, hills: 44,
    grass: [1.18, 1.0, 0.6], trees: ['pine', 'dry'], forest: 0.4, kerb: RED
  },
  suzuka: {
    name: 'Suzuka', country: 'JPN', laps: 3, rain: 0.4, sky: 'dusk', sun: 2.4, verge: 8, runoff: 22, gravel: true, hills: 30,
    grass: [0.92, 1.03, 0.7], trees: ['round', 'pine', 'broad'], forest: 0.6, kerb: RED
  },
  adelaide: {
    name: 'Adelaide', country: 'AUS', laps: 3, rain: 0.35, sky: 'gold', sun: 0.4, verge: 2.2, runoff: 9, gravel: false, hills: 5,
    grass: [1.05, 1.03, 0.66], trees: ['jacaranda', 'broad', 'palm'], forest: 0.45, street: 'city', kerb: RED
  }
};

export const SEASON: readonly CircuitId[] = [
  'kyalami', 'mexico', 'interlagos', 'montmelo', 'imola', 'monaco', 'montreal', 'magnycours',
  'silverstone', 'hockenheim', 'hungaroring', 'spa', 'monza', 'estoril', 'suzuka', 'adelaide'
];
