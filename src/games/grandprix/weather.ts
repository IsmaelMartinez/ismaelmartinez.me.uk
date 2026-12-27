/**
 * Rain or shine, race by race. The season's weather is drawn from what has
 * happened in it so far, so a round forecast wet is still wet after the page is
 * closed and opened, and no two careers get the same year. Pure and DOM-free.
 */
import { CIRCUITS, type CircuitId } from './circuits';
import type { Career } from './season';

/** The option: as it comes, or always one or the other. */
export type Forecast = 'auto' | 'dry' | 'wet';

/** An even spread of 0 to 1 from any text. */
function draw(text: string): number {
  let h = 2166136261;
  for (let k = 0; k < text.length; k++) h = Math.imul(h ^ text.charCodeAt(k), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const rains = (id: CircuitId, luck: number, forecast: Forecast): boolean => (forecast === 'auto' ? luck < CIRCUITS[id].rain : forecast === 'wet');

/** Whether the round about to be run is a wet one. */
export function wetRound(c: Career, id: CircuitId, forecast: Forecast): boolean {
  // Nobody's first race is run in the rain, unless they ask for it.
  if (!c.titles && !c.round && forecast === 'auto') return false;
  const before = c.results[c.results.length - 1]?.join() ?? '';
  return rains(id, draw(`${c.titles}/${c.round}/${before}`), forecast);
}
