/**
 * What the figures on the team sheet are worth in a match.
 *
 * Skill (accuracy) and the keeper always counted. Speed and defence were drawn
 * on the sheet and read by nothing on the pitch, so Cameroon ran like Scotland.
 * A middling side is the measure, and the factors are 1 for it: three for speed
 * and skill, four for defence. That is England, whom the balance suites play
 * against; Spain, the side they play as, differs only in having a skill of four.
 *
 * Pace and tackling count for both sides, the rest for the CPU's alone.
 *
 * Nothing here draws from an rng.
 */
import type { Team } from './teams';

/** A side's legs, as a share of what a middling one runs. */
export const paceOf = (team: Team): number => 1 + 0.03 * (team.speed - 3);

/** The CPU's legs differ by more, since what caps them is the player's (`cpuPace`). */
const cpuLegs = (team: Team): number => 1 + 0.05 * (team.speed - 3);

/** The CPU never quite runs with the player, however quick its side is. */
const CPU_SHARE = 0.96;

/** What the CPU runs at: its own pace by its rating, held under the player's. */
export const cpuPace = (base: number, team: Team, human: number): number =>
  Math.min(base * cpuLegs(team), human * CPU_SHARE);

/** A side's luck in a tackle, standing or sliding. */
export const tackleOf = (team: Team): number => 1 + 0.2 * (team.defence - 4);

/** How much more of a CPU side's second man joins the first on the ball. */
export const pressOf = (team: Team): number => 0.18 * (team.defence - 4);

/** Seconds a CPU player needs to bring a pass under control before he gives it on. */
export const touchOf = (team: Team): number => 0.42 - 0.08 * (team.skill - 3);

/** How much sooner a skilful side gives the ball than it carries it, in points of `passScore`. */
export const passLove = (team: Team): number => 6 * (team.skill - 3);

/** A CPU side's feet: how well it goes round a man, and how near its shots go to where they are aimed. */
export const feetOf = (team: Team): number => 1 + 0.25 * (team.skill - 3);

/** How far from the middle a man has to be to stay out there with the ball: a quick side goes wide sooner. */
export const wingFrom = (team: Team): number => 70 - 15 * (team.speed - 3);
