/** Chance that is the same every time, and the one clap there is, for the crew, the garages and the podium alike. */

/** From 0 to 1, always the same for the same two numbers. */
export const lot = (a: number, b: number): number => {
  const s = Math.sin(a * 127.1 + b * 311.7 + 17.3) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * Clapping: how far each hand is from the middle, in metres, `t` seconds in. They meet at the skin and do not go through one another, come
 * together faster than they part, and nobody keeps time like a clock. The left one is held `CUPPED` higher, as a clap falls across the palm.
 */
export const CUPPED = 0.03;
export function claps(t: number, seed: number, wide = 0.11, size = 1): number {
  const tempo = 13.5 + 5 * lot(seed, 61);
  const apart = 0.5 - 0.5 * Math.cos(t * tempo + 0.9 * Math.sin(t * (1.3 + lot(seed, 62)) + seed));
  return 0.034 * size + wide * (0.8 + 0.4 * lot(seed, 63)) * apart ** 0.7;
}
