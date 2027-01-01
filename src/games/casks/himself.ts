/** Whether a press was meant for him: whatever he is carrying can be used on himself, and the first thing anybody tries is to press him. */
import type { Spot } from './places';

type Box = readonly [x: number, y: number, w: number, h: number];

/** How far he reaches to either side, and how tall he is, sitting down or not. */
const HALF = 20;
const TALL = 108;
/** Anything no wider than this is smaller than he is, and a press on it is for it. */
const SMALL = 60;

/** Where he can be pressed, in the units of the place, with `up` for how much higher he is drawn than where he stands. What is in front of him then is his too. */
export const bodyOf = (him: { x: number; y: number }, up = 0): Box => [him.x - HALF, him.y - up - TALL, 2 * HALF, TALL + up];

/**
 * `on` is what the press landed on as well, if anything, and `beside` what it
 * only just missed. What he has walked up to keeps what is meant for it, and a
 * small thing he stands before keeps that and whatever lands next to it.
 */
export function onHimself(p: { x: number; y: number }, [x, y, w, h]: Box, on: { spot: Spot; box: Box } | null, about: Spot | null, beside: Box | null = null): boolean {
  if (p.x < x || p.x > x + w || p.y < y || p.y > y + h || (beside && beside[2] <= SMALL)) return false;
  return !on || on.spot === 'sky' || (on.spot !== about && on.box[2] > SMALL);
}
