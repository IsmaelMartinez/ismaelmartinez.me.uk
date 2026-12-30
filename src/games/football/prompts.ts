/**
 * What each button would do if it were pressed now. The three buttons mean
 * different things with the ball, without it, under a cross and over a set
 * piece, as they did on the cabinet this follows, and nobody should have to
 * learn that from a slide tackle he did not ask for. Asked of the rules and
 * never worked out twice: `comingTo` and `canAirStrike` are the branches.
 */
import { SHOOT_RANGE, canAirStrike, comingTo, keeperHolds, padOf, passTarget, type MatchState } from './match';
import { CENTRE_X, attackGoalY, dist, type Side } from './pitch';

/** In the order the page's one string of them is written in. */
export const VERBS = ['shoot', 'clear', 'cross', 'pass', 'tackle', 'press', 'switch', 'header', 'long', 'short', 'kick'] as const;
export type Verb = (typeof VERBS)[number];
export type Prompt = readonly [a: Verb, b: Verb, c: Verb];

export function promptFor(m: MatchState, side: Side = 0): Prompt {
  const r = m.restart;
  if (r && r.side === side) {
    if (r.kind === 'throwIn') return ['long', 'long', 'short'];
    if (r.kind === 'corner') return ['cross', 'cross', 'short'];
    return ['kick', 'kick', 'kick'];
  }
  if (keeperHolds(m, side)) return ['kick', 'kick', passTarget(m, side) < 0 ? 'kick' : 'short'];
  const pad = padOf(m, side);
  if (!pad) return ['tackle', 'press', 'switch'];
  const p = m.players[side][pad.controlled];
  const owns = m.owner?.side === side && m.owner.idx === pad.controlled;
  // A ball about to reach him is as good as his: a press is kept for it. One still far off is not.
  const his = owns || comingTo(m, side, p, false);
  const strike = dist(p.x, p.y, CENTRE_X, attackGoalY(side, m.swapped)) <= SHOOT_RANGE ? 'shoot' : 'clear';
  const heads = !owns && (canAirStrike(m, side, pad.controlled) || (!his && comingTo(m, side, p, true)));
  return [heads ? 'header' : his ? strike : 'tackle', his ? 'cross' : 'press', his ? 'pass' : 'switch'];
}
