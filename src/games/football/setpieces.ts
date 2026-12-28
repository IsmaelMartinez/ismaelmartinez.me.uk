/**
 * The only three stoppages CALCIO '90 has: throw-in, corner kick, goal kick.
 * There are no fouls, no free kicks, no offside and no referee entity, so this
 * module is purely "the ball left the field, who restarts and from where".
 *
 * The perspective set-piece screens of the original are cut: all three resolve
 * inside the normal view behind a banner word. The taker stands over the ball
 * until he plays it, both sides take up places for it, and nobody may go near
 * him, because a restart the taker can walk away from is not one.
 */
import { clamp } from '../engine/math';
import {
  hypot,
  PITCH_W,
  PITCH_L,
  CENTRE_X,
  GOAL_HALF,
  SIX_DEPTH,
  CORNER_R,
  attackDir,
  ownGoalY,
  type Side
} from './pitch';

export type RestartKind = 'throwIn' | 'corner' | 'goalKick';

/** The ball is untacklable this long after a restart is placed. */
export const THROW_PROTECT = 1.5;
/** A thrower must release inside this, or it goes automatically. */
export const THROW_DEADLINE = 3;
/** A keeper idling on a goal kick clears automatically after this. */
export const GOAL_KICK_DEADLINE = 2.5;
/** Seconds the banner holds while the taker is placed; the clock is paused. */
export const RESTART_PAUSE = 0.5;
/** A corner's is longer: the box has to fill before anybody can meet one. */
export const CORNER_PAUSE = 1.2;
export const restartPause = (kind: RestartKind): number => (kind === 'corner' ? CORNER_PAUSE : RESTART_PAUSE);
/** How far opponents keep from the taker. */
export const RESTART_GAP = 34;
/** How long the CPU holds a restart, so that there is time to pick a man up. */
export const CPU_RESTART_DELAY: Record<RestartKind, number> = { throwIn: 0.7, corner: 0.9, goalKick: 9 };

/** The height a throw leaves the hands at, and how far a long one goes. */
export const THROW_Z = 20;
export const THROW_LONG = 150;

/** Long enough to clear the men waiting at the edge of the box, who headed a shorter one straight back in. */
export const GOAL_KICK_SPEED = 290;
export const GOAL_KICK_LIFT = 310;

export interface RestartSpec {
  kind: RestartKind;
  /** The side awarded the restart. */
  side: Side;
  /** Where the ball is placed. */
  x: number;
  y: number;
  /** True when the taker must be the keeper (goal kicks only). */
  keeperTakes: boolean;
  /** Seconds before the taker releases automatically. */
  deadline: number;
}

/**
 * Which restart a ball leaving the field earns, or null while it is still in
 * play. `lastTouch` is the side that touched it last, so a throw goes the
 * other way and a goal line is a corner or a goal kick depending on who put it
 * out. Goals are detected before this is ever consulted.
 */
export function boundaryRestart(
  ballX: number,
  ballY: number,
  lastTouch: Side,
  swapped: boolean
): RestartSpec | null {
  const other = (1 - lastTouch) as Side;
  if (ballX < 0 || ballX > PITCH_W) {
    return {
      kind: 'throwIn',
      side: other,
      x: ballX < 0 ? 0 : PITCH_W,
      y: clamp(ballY, 4, PITCH_L - 4),
      keeperTakes: false,
      deadline: THROW_DEADLINE
    };
  }
  if (ballY >= 0 && ballY <= PITCH_L) return null;

  const line = ballY < 0 ? 0 : PITCH_L;
  // Whoever defends this line concedes a corner if they put it out themselves.
  const defending: Side = ownGoalY(0, swapped) === line ? 0 : 1;
  if (lastTouch === defending) {
    const dir = attackDir(defending, swapped);
    return {
      kind: 'corner',
      side: other,
      x: ballX < CENTRE_X ? CORNER_R / 2 : PITCH_W - CORNER_R / 2,
      y: line + dir * (CORNER_R / 2),
      keeperTakes: false,
      deadline: THROW_DEADLINE
    };
  }
  const dir = attackDir(defending, swapped);
  return {
    kind: 'goalKick',
    side: defending,
    x: clamp(ballX, CENTRE_X - GOAL_HALF, CENTRE_X + GOAL_HALF),
    y: line + dir * (SIX_DEPTH - 4),
    keeperTakes: true,
    deadline: GOAL_KICK_DEADLINE
  };
}

export interface CornerMarker {
  x: number;
  y: number;
}

/**
 * The three landing markers a held cross picks between: near post, centre, far
 * post. The manual's "coordinating numbers 1-5" is reduced to three because
 * five do not read at this zoom.
 */
export function cornerMarkers(goalY: number, cornerX: number, swapped: boolean, side: Side): CornerMarker[] {
  const dir = attackDir(side, swapped);
  const near = cornerX < CENTRE_X ? CENTRE_X - GOAL_HALF * 0.6 : CENTRE_X + GOAL_HALF * 0.6;
  const far = cornerX < CENTRE_X ? CENTRE_X + GOAL_HALF * 0.9 : CENTRE_X - GOAL_HALF * 0.9;
  return [
    { x: near, y: goalY - dir * 18 },
    { x: CENTRE_X, y: goalY - dir * 30 },
    { x: far, y: goalY - dir * 42 }
  ];
}

/**
 * Which of `markers` a stick held at `x` means: the one furthest that way *on
 * the screen*, and the middle one for a stick at rest. The markers themselves
 * run near post to far, which on a corner from the right is right to left.
 */
export function pickedMarker(markers: readonly CornerMarker[], x: number): number {
  if (markers.length < 3 || Math.abs(x) <= 0.4) return 1;
  return markers[0].x < markers[2].x === x < 0 ? 0 : 2;
}

/** Where a taker looks before anybody touches the stick: into play and up the pitch. */
export function facingFrom(r: { x: number }, dir: 1 | -1): { x: number; y: number } {
  return { x: (r.x < CENTRE_X ? 1 : -1) * 0.8, y: dir * 0.6 };
}

/** The stick turned into a thrower's facing: he may look along the line, never out of play. */
export function throwFacing(lineX: number, stickX: number, stickY: number): { x: number; y: number } {
  const inward = lineX < CENTRE_X ? 1 : -1;
  const x = Math.max(0.2, stickX * inward);
  const len = hypot(x, stickY) || 1;
  return { x: (x / len) * inward, y: stickY / len };
}

/** Pace and lift for a throw of `range`: to a man's feet, or long and at his head. */
export function throwArc(range: number, long: boolean): { pace: number; vz: number } {
  const t = clamp(range / (long ? 200 : 190), 0.26, 0.8);
  const end = long ? 14 : 1;
  return { pace: range / t, vz: (end - THROW_Z) / t + (720 * t) / 2 };
}

/**
 * Where `slot` of the side taking a restart goes, or null to keep his place in
 * the team. Slots count from the most forward man left once the taker is out.
 */
export function supportSpot(r: RestartSpec, slot: number, swapped: boolean): { x: number; y: number } | null {
  const dir = attackDir(r.side, swapped);
  const inward = r.x < CENTRE_X ? 1 : -1;
  if (r.kind === 'throwIn') {
    // One up the line, one square, one behind him: three ways to throw it.
    const at = [[24, 78], [62, 26], [46, -44]][slot];
    return at ? { x: r.x + inward * at[0], y: clamp(r.y + dir * at[1], 14, PITCH_L - 14) } : null;
  }
  if (r.kind !== 'corner') return null;
  const goalY = dir === 1 ? PITCH_L : 0;
  const marks = cornerMarkers(goalY, r.x, swapped, r.side);
  // Three to attack the ball, each starting outside the mark he will run on to.
  if (slot < 3) return { x: marks[slot].x + inward * 8, y: marks[slot].y - dir * 20 };
  if (slot === 3) return { x: r.x + inward * 46, y: goalY - dir * 30 };
  return { x: CENTRE_X, y: goalY - dir * 170 };
}

/**
 * A goal kick with a neutral stick goes straight up the middle, faithful to
 * the manual. Any held direction wins instead.
 */
export function goalKickAim(stickX: number, stickY: number, dir: 1 | -1): { x: number; y: number } {
  const len = hypot(stickX, stickY);
  if (len < 0.2) return { x: 0, y: dir };
  return { x: stickX / len, y: stickY / len };
}

/** True through the opening of a restart, when even a loose ball is the taker's. */
export function isProtected(elapsed: number): boolean {
  return elapsed < THROW_PROTECT;
}

/** A throw-in is always lofted and can never score directly. */
export function throwCannotScore(kind: RestartKind): boolean {
  return kind === 'throwIn';
}

/** The near touchline a ball at `x` went out over, for placing the taker. */
export function touchlineFor(x: number): number {
  return x < CENTRE_X ? 0 : PITCH_W;
}
