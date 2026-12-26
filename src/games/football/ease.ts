/**
 * The easy end of the cabinet.
 *
 * `difficulty` sharpens the CPU, but its bottom was never easy: every number in
 * match.ts was balanced against scripted players who react in 170 ms or less,
 * and a first-timer (`novice` in the test policies) lost 58 % of opening
 * matches at d = 0.25 and 51 % of them at d = 0. So there is a second dial that
 * leans on the scale for the player, whole in the opening match and fading as
 * the run goes on (`easeFor` in tournament.ts).
 *
 * Nothing here draws from an rng, and at an ease of 0 every factor is exactly
 * 1, so a match that is not eased is the match all the other proofs measure.
 */

/**
 * How much of the lean is left with the player `lead` goals up: all of it at a
 * goal, none of it at four. Somebody who is winning comfortably did not need
 * the help, and without this a good player put eleven past a group side.
 */
export const leadFade = (lead: number): number => Math.max(0, Math.min(1, (4 - lead) / 3));

/** The CPU's legs. */
export const paceEase = (e: number): number => 1 - 0.18 * e;
/** How much longer the CPU takes to decide, on the ball and in closing down. */
export const thinkEase = (e: number): number => 1 + 1.4 * e;
/** The CPU's appetite for a tackle, and its luck in one. */
export const theirTackleEase = (e: number): number => 1 - 0.8 * e;
/** The player's own luck in one, standing or sliding. */
export const ownTackleEase = (e: number): number => 1 + 0.6 * e;
/** The keeper at each end. */
export const theirKeeperEase = (e: number): number => 1 - 0.65 * e;
export const ownKeeperEase = (e: number): number => 1 + 0.6 * e;
/** How far from the middle of the goal, and so from the keeper, the CPU shoots. */
export const finishEase = (e: number): number => 1 - 0.6 * e;
/** The least a tap of A is worth: a new player taps, and a tap is a scuff. */
export const tapPower = (e: number): number => 0.35 + 0.4 * e;
/** How much of a hurried strike's error the player is charged. */
export const rushEase = (e: number): number => 1 - 0.6 * e;
