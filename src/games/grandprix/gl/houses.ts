/**
 * What people live in, country by country, which says where a circuit is before any sign does: the fronts of the houses and
 * of the taller blocks as often as they are listed, what the plaster is painted, what the roofs are covered with, how many
 * of them are flat and how many run to a gable, and the city there is on the skyline.
 */
import type { CircuitId } from '../circuits';
import { FRONT, type V3 } from './build';

// `plaster` is pink before anybody paints it, so it stays by the Mediterranean; `render` takes any paint.
const { shutters, balconies, plaster, glass, brick, flats, render } = FRONT;

export interface Living {
  homes: readonly number[];
  blocks: readonly number[];
  paint: readonly V3[];
  roofs: readonly V3[];
  /** Shares of the small houses with a flat roof and, of the rest, with a gable at each end and not a hip. */
  flat: number;
  gable: number;
  /** The course of stone they stand on. */
  foot: V3;
  /** How many have a chimney and what it is built of, how many a store or a garage at one end, and what goes round the garden. */
  yard: { stack: number; brick: V3; lean: number; edge: 'hedge' | 'wall' | 'fence' | 'none' };
  /** Houses that share their walls, each front painted by whoever lives behind it. */
  rows?: boolean;
  /** Tower blocks on the skyline: how many of what stands there, how far in from the edge of the map they begin and how tall they are, m. */
  towers: [share: number, inside: number, tall: number];
  /** The middle of the city, where it can be seen from the circuit. */
  centre?: Centre;
}

/** The middle of a city, metres east and south of the circuit's own middle. */
export interface Centre {
  at: [number, number];
  /** How far its blocks go to either side, along its streets and across them, and the way those run. */
  size: [number, number];
  turn: number;
  /** How many blocks, and how tall the tallest of them that has no line of its own. */
  many: number;
  tall: number;
  /** The towers everybody there would know, as they stood in 1992: half their length and width, height, paint, and the height of a roof that comes to a point. */
  known: readonly { at: [number, number]; half: [number, number]; tall: number; coat: V3; cap?: number }[];
}

const TILE: V3[] = [[0.4, 0.17, 0.09], [0.45, 0.18, 0.09], [0.48, 0.17, 0.09]];
const SLATE: V3[] = [[0.085, 0.09, 0.1], [0.11, 0.11, 0.12], [0.1, 0.095, 0.095]];
const BROWN: V3[] = [[0.2, 0.1, 0.07], [0.24, 0.12, 0.08], [0.13, 0.09, 0.075]];
const SHEET: V3[] = [[0.42, 0.42, 0.4], [0.36, 0.355, 0.34], [0.46, 0.44, 0.4]];
const WARM: V3 = [0.44, 0.4, 0.33];
const GREY: V3 = [0.34, 0.33, 0.31];
const FEW: Living['towers'] = [0.05, 0, 56];

const OCHRE: Living = {
  yard: { stack: 0.5, brick: [0.42, 0.26, 0.17], lean: 0.45, edge: 'wall' },
  homes: [shutters, plaster, plaster, render], blocks: [flats, flats, balconies, glass], roofs: TILE, flat: 0, gable: 0.4, foot: WARM, towers: FEW,
  paint: [[1, 0.86, 0.66], [1, 0.76, 0.58], [0.98, 0.94, 0.84], [0.95, 0.7, 0.54], [1, 0.9, 0.72], [0.93, 0.9, 0.86]]
};
const RIVIERA: Living = { ...OCHRE, homes: [shutters, balconies, plaster], blocks: [shutters, balconies, plaster, balconies, flats, glass], gable: 0 };
/** White under slate and dark tile, steep and gabled. */
const RHINE: Living = {
  yard: { stack: 0.95, brick: [0.26, 0.12, 0.08], lean: 0.5, edge: 'hedge' },
  homes: [render], blocks: [flats, render, glass], roofs: [...SLATE, BROWN[0], BROWN[2]], flat: 0.05, gable: 0.9, foot: GREY, towers: FEW,
  paint: [[1, 1, 0.98], [0.97, 0.95, 0.88], [0.95, 0.96, 0.98], [0.98, 0.9, 0.74], [0.9, 0.9, 0.88]]
};
const ENGLISH: Living = {
  yard: { stack: 1, brick: [0.3, 0.14, 0.09], lean: 0.55, edge: 'hedge' },
  homes: [brick, brick, render], blocks: [brick, glass], roofs: [BROWN[2], ...SLATE, BROWN[0]], flat: 0.05, gable: 0.7, foot: GREY, towers: FEW,
  paint: [[0.95, 0.92, 0.84], [0.96, 0.96, 0.94], [0.88, 0.84, 0.76]]
};

export const LIVING: Record<CircuitId, Living> = {
  monaco: RIVIERA,
  imola: OCHRE,
  monza: OCHRE,
  // Catalan villages are stone and sand rather than pink, and the towns behind them flat-roofed.
  montmelo: { ...OCHRE, yard: { stack: 0.4, brick: [0.5, 0.38, 0.27], lean: 0.4, edge: 'wall' }, homes: [render, brick, render, shutters], flat: 0.35, gable: 0.7, paint: [[0.98, 0.92, 0.8], [0.9, 0.78, 0.6], [1, 0.98, 0.94], [0.94, 0.84, 0.68], [0.98, 0.95, 0.88]] },
  // Lime wash and orange tile.
  estoril: { ...OCHRE, yard: { stack: 0.8, brick: [0.68, 0.68, 0.66], lean: 0.5, edge: 'wall' }, homes: [render, render, render, balconies], roofs: [[0.52, 0.2, 0.09], [0.56, 0.22, 0.1], [0.5, 0.18, 0.085]], flat: 0.08, gable: 0.5, foot: [0.62, 0.61, 0.58], paint: [[1.12, 1.12, 1.1], [1.1, 1.09, 1.05], [1.12, 1.12, 1.1], [1.06, 1.06, 1.06], [1.1, 1.02, 0.84]] },
  hungaroring: { ...OCHRE, yard: { stack: 1, brick: [0.36, 0.2, 0.13], lean: 0.6, edge: 'fence' }, homes: [render], roofs: BROWN, gable: 0.75, foot: GREY, paint: [[1, 0.95, 0.8], [1, 0.9, 0.62], [0.97, 0.95, 0.88], [0.88, 0.9, 0.8], [0.96, 0.84, 0.66]] },
  hockenheim: RHINE,
  // The Ardennes: grey stone and slate.
  spa: { ...RHINE, homes: [render, brick, render], roofs: SLATE, flat: 0, gable: 0.6, foot: [0.27, 0.27, 0.265], paint: [[0.62, 0.61, 0.58], [0.74, 0.72, 0.68], [0.96, 0.96, 0.94], [0.56, 0.55, 0.53]] },
  // The Nivernais: pale stone and slate or brown tile.
  magnycours: { ...RHINE, homes: [render, render, balconies], roofs: [...BROWN, ...SLATE], flat: 0, gable: 0.7, foot: WARM, paint: [[0.95, 0.9, 0.78], [0.9, 0.86, 0.78], [1, 0.97, 0.9], [0.86, 0.8, 0.68]] },
  silverstone: ENGLISH,
  montreal: { ...ENGLISH, yard: { stack: 0.7, brick: [0.3, 0.15, 0.1], lean: 0.7, edge: 'none' }, homes: [brick, render], blocks: [flats, glass, brick, glass], flat: 0.55, towers: [0.3, 0, 66],
    centre: {
      at: [-3080, 380], size: [900, 560], turn: -1.0, many: 260, tall: 130,
      known: [
        { at: [-3298, 319], half: [24, 24], tall: 188, coat: [0.5, 0.55, 0.62] },
        { at: [-3111, 684], half: [24, 24], tall: 186, coat: [0.62, 0.58, 0.55], cap: 24 },
        { at: [-2721, 429], half: [21, 21], tall: 190, coat: [0.24, 0.22, 0.22] },
        { at: [-3509, 606], half: [21, 15], tall: 187, coat: [0.4, 0.42, 0.44] },
        { at: [-3494, 794], half: [22, 20], tall: 195, coat: [0.66, 0.66, 0.66] },
        { at: [-3010, 9], half: [23, 19], tall: 128, coat: [0.3, 0.3, 0.32] },
        { at: [-2955, -322], half: [22, 22], tall: 152, coat: [0.72, 0.68, 0.6] },
        { at: [-2815, -455], half: [26, 14], tall: 112, coat: [0.5, 0.5, 0.52] },
        { at: [-1840, -1450], half: [20, 20], tall: 107, coat: [0.42, 0.33, 0.27] }
      ]
    } },
  adelaide: { ...ENGLISH, yard: { stack: 0.6, brick: [0.36, 0.18, 0.11], lean: 0.8, edge: 'fence' }, homes: [brick, render, render], blocks: [glass, flats, brick], roofs: [...TILE, ...SHEET], flat: 0.05, gable: 0.4, foot: WARM, towers: [0.12, 0, 60],
    centre: {
      at: [-1800, -640], size: [620, 520], turn: 0, many: 150, tall: 78,
      known: [
        { at: [-1780, -630], half: [18, 18], tall: 132, coat: [0.62, 0.6, 0.56] },
        { at: [-1506, -741], half: [19, 19], tall: 103, coat: [0.16, 0.16, 0.18] },
        { at: [-2053, -464], half: [20, 15], tall: 104, coat: [0.6, 0.57, 0.52] }
      ]
    } },
  kyalami: { ...ENGLISH, yard: { stack: 0.2, brick: [0.38, 0.2, 0.13], lean: 0.7, edge: 'wall' }, homes: [render, brick, render], blocks: [flats, glass, brick], roofs: [...BROWN, SHEET[0]], flat: 0.1, gable: 0.5, foot: WARM },
  suzuka: { yard: { stack: 0, brick: [0.4, 0.4, 0.4], lean: 0.6, edge: 'wall' }, homes: [render, flats, render], blocks: [flats, flats, glass], roofs: [[0.12, 0.13, 0.16], [0.1, 0.105, 0.115], [0.15, 0.17, 0.22], [0.2, 0.13, 0.11]], flat: 0.2, gable: 0.4, foot: GREY, towers: FEW, paint: [[0.95, 0.94, 0.9], [0.88, 0.86, 0.8], [0.98, 0.98, 0.98], [0.82, 0.76, 0.68]] },
  // Bare concrete and flat roofs wall to wall, with somebody's strong blue or pink every few doors.
  mexico: {
    yard: { stack: 0, brick: [0.4, 0.38, 0.35], lean: 0.2, edge: 'wall' },
    homes: [render, render, flats], blocks: [flats, flats, glass, flats], roofs: SHEET, flat: 1, gable: 0, foot: [0.38, 0.37, 0.35], rows: true, towers: [0.08, 0, 48],
    paint: [[0.8, 0.79, 0.76], [0.94, 0.93, 0.9], [0.68, 0.67, 0.65], [0.9, 0.87, 0.8], [0.78, 0.77, 0.75], [0.98, 0.96, 0.92], [0.86, 0.36, 0.3], [0.74, 0.73, 0.71], [0.34, 0.56, 0.78], [0.96, 0.72, 0.3], [0.86, 0.85, 0.82], [0.9, 0.5, 0.58], [0.72, 0.71, 0.68], [0.42, 0.7, 0.6]]
  },
  // Brick that was never plastered, sheeted or flat, up every hill, and the towers of São Paulo behind them.
  interlagos: {
    yard: { stack: 0.1, brick: [0.4, 0.24, 0.16], lean: 0.5, edge: 'wall' },
    homes: [brick, render, brick, render, render], blocks: [flats, flats, render, flats, glass], roofs: [...SHEET, TILE[0]], flat: 0.62, gable: 0.6, foot: [0.4, 0.38, 0.35], towers: [0.5, 950, 84],
    paint: [[0.92, 0.91, 0.88], [0.98, 0.97, 0.94], [0.8, 0.79, 0.76], [0.94, 0.88, 0.74], [0.72, 0.82, 0.88], [0.88, 0.87, 0.84], [0.95, 0.82, 0.56], [0.78, 0.86, 0.76]]
  }
};
