/**
 * Where everything is, in the picture's own 640 x 360. The page lays a real
 * button over each of these, so a mouse, a thumb, the Tab key and a screen
 * reader all find the same things.
 */
export const W = 640;
export const H = 360;

export type Place = 'beach' | 'harbour';

export const SPOTS = [
  'sky', 'sea', 'thistle', 'gull', 'path', 'towel', 'tin', 'cow', 'empty', 'full',
  'ferry', 'booth', 'sign', 'door', 'boots', 'tomatoes', 'back', 'fisher', 'captain'
] as const;
export type Spot = (typeof SPOTS)[number];

export interface SpotPlace {
  /** x, y, width and height of the button. */
  box: readonly [number, number, number, number];
  /** Where Paco stands for it. */
  stand: number;
}

/** Later ones lie on top, so the sky comes first and what stands in front of it after. */
export const PLACES: Record<Place, Partial<Record<Spot, SpotPlace>>> = {
  beach: {
    sky: { box: [150, 4, 330, 100], stand: 300 },
    sea: { box: [4, 172, 220, 52], stand: 130 },
    gull: { box: [44, 122, 58, 50], stand: 140 },
    path: { box: [524, 106, 112, 84], stand: 560 },
    thistle: { box: [446, 194, 46, 66], stand: 420 },
    towel: { box: [476, 268, 130, 38], stand: 450 },
    tin: { box: [520, 264, 46, 34], stand: 490 },
    cow: { box: [474, 192, 148, 104], stand: 432 },
    empty: { box: [178, 220, 62, 84], stand: 268 },
    full: { box: [330, 220, 62, 84], stand: 304 }
  },
  harbour: {
    sky: { box: [216, 4, 260, 90], stand: 330 },
    sea: { box: [232, 176, 156, 52], stand: 300 },
    ferry: { box: [404, 98, 232, 104], stand: 470 },
    gull: { box: [322, 120, 56, 48], stand: 330 },
    sign: { box: [396, 188, 58, 74], stand: 420 },
    booth: { box: [540, 160, 92, 138], stand: 500 },
    door: { box: [66, 168, 72, 132], stand: 106 },
    tomatoes: { box: [146, 248, 62, 50], stand: 214 },
    back: { box: [2, 262, 48, 90], stand: 30 },
    boots: { box: [330, 256, 54, 46], stand: 392 },
    fisher: { box: [262, 194, 70, 106], stand: 372 },
    captain: { box: [484, 178, 56, 122], stand: 448 }
  }
};
