/**
 * What a car is like, as five things anybody understands: how fast it is at the end of a straight, how hard it pulls, how much grip it
 * has, how readily it turns in, and how well it stays where it was put. All of it is worked out from the figures the car is driven by
 * (`teams.ts`, `temper.ts`) and nothing is made up, so whatever is changed there is seen here. Pure and DOM-free.
 */
import { driveForce, topSpeed } from './car';
import { TEAM_IDS, type TeamId } from './teams';
import { specFor, TEMPER } from './temper';

export type Trait = 'top' | 'pull' | 'grip' | 'agile' | 'calm';
export const TRAITS: readonly Trait[] = ['top', 'pull', 'grip', 'agile', 'calm'];

/** The figure itself, more of it being better. */
export const figure: Record<Trait, (t: TeamId) => number> = {
  /** km/h. */
  top: t => topSpeed(specFor(t, false)) * 3.6,
  /** Out of a bend taken at ninety, and on from there at a hundred and eighty. */
  pull: t => (driveForce(specFor(t, false), 25) + driveForce(specFor(t, false), 50)) / 2,
  grip: t => specFor(t, false).grip,
  /** The nose, which answers sooner the less there is to turn and the less it pushes on. */
  agile: t => -Math.log(TEMPER[t].feel.turn * TEMPER[t].feel.front),
  /** How much the rear axle has in hand and how soon it settles; a nose that gives up first is a warning; and what a lifted foot does to it. */
  calm: t => {
    const { rear, settle, front, power, lift } = TEMPER[t].feel;
    return rear / 0.15 + settle / 6 + (front - 1) - (power - 1) * 2 - lift * 8;
  }
};

/** What the least of the eight still has of its bar: they are all racing cars, and between the fastest and the slowest at the end of a straight there are six km/h. */
const LEAST = 0.45;
const scales = Object.fromEntries(TRAITS.map(k => {
  const all = TEAM_IDS.map(figure[k]);
  return [k, [Math.min(...all), Math.max(...all)]];
})) as Record<Trait, [number, number]>;
/** How much of its bar a car has: the best of the eight all of it, and the others in proportion to how far they are behind. */
export function traitOf(t: TeamId, k: Trait): number {
  const [least, most] = scales[k];
  return LEAST + ((1 - LEAST) * (figure[k](t) - least)) / (most - least);
}
/** Less than this between two cars is no difference that anybody would find on the road. */
const EVEN = 0.028;
/** Against the car somebody has now: more, less, or as good as the same. */
export function against(t: TeamId, mine: TeamId, k: Trait): 1 | 0 | -1 {
  // Its top speed is told in km/h, and two that read the same are the same.
  if (k === 'top' && Math.round(figure.top(t)) === Math.round(figure.top(mine))) return 0;
  const by = traitOf(t, k) - traitOf(mine, k);
  return by > EVEN ? 1 : by < -EVEN ? -1 : 0;
}
