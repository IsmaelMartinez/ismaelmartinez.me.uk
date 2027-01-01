/** How far behind the winner everybody was, once the player is home and some are still out. DOM-free. */
import { classification, fullLaps, homeAt, winnerTime, type Session } from './race';

/** Seconds behind the winner, or whole laps. Whoever is still on the road is given the time the field takes for what they have left of it, and never less than whoever is ahead of them. */
export function gapsOf(s: Session): { car: number; laps: number; seconds: number }[] {
  const order = classification(s);
  const lead = s.cars[order[0]];
  const home = winnerTime(s, lead);
  let last = 0;
  return order.map(car => {
    const c = s.cars[car];
    const laps = Math.max(0, fullLaps(lead) - fullLaps(c));
    if (!laps) last = Math.max(last, homeAt(s, c) - home);
    return { car, laps, seconds: laps ? 0 : last };
  });
}
