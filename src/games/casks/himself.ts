/** Whether a press was meant for him: whatever he is carrying can be used on himself, and the first thing anybody tries is to press him. */
import type { Spot } from './places';

type Box = readonly [x: number, y: number, w: number, h: number];

/** How far he reaches to either side, and how tall he is, sitting down or not. */
const HALF = 20;
const TALL = 84;
/** Anything no wider than this is smaller than he is, and a press on it is for it. */
const SMALL = 60;

/** Where he can be pressed, in the units of the place, with `up` for ground that lies higher than the floor does. */
export const bodyOf = (him: { x: number; y: number }, up = 0): Box => [him.x - HALF, him.y - up - TALL, 2 * HALF, TALL];

/**
 * `on` is what the press landed on as well, if anything. What he has walked up
 * to keeps what is meant for it, and so does a small thing he stands before.
 */
export function onHimself(p: { x: number; y: number }, [x, y, w, h]: Box, on: { spot: Spot; box: Box } | null, about: Spot | null): boolean {
  if (p.x < x || p.x > x + w || p.y < y || p.y > y + h) return false;
  return !on || on.spot === 'sky' || (on.spot !== about && on.box[2] > SMALL);
}
