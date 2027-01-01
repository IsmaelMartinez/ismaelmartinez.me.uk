/** How far behind the winner everybody was, once the player is home and some are still out. DOM-free. */
import { clocked } from './pace';
import { classification, flagTime, type Racer, type Session } from './race';

/** Seconds behind the winner, or whole laps. Whoever is still on the road is given the time the field takes for what they have left of it. */
export function gapsOf(s: Session): { car: number; laps: number; seconds: number }[] {
  const order = classification(s);
  const lead = s.cars[order[0]];
  // Everyone stops at their next crossing once the flag is out.
  const full = (c: Racer): number => (c.finished ? c.lap : c.lap + 1);
  const home = lead.finished ? flagTime(lead) : s.time;
  const at = (dist: number): number => clocked(s.clock, s.track.length, dist);
  return order.map(car => {
    const c = s.cars[car];
    const laps = Math.max(0, full(lead) - full(c));
    return { car, laps, seconds: laps || c === lead ? 0 : c.finished ? flagTime(c) - home : s.time - home + at(full(c) * s.track.length) - at(c.dist) };
  });
}
