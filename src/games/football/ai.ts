/**
 * Movement and decisions for everyone the stick is not steering: the human's
 * five off-ball teammates and the whole CPU side.
 *
 * The speed ledger lives here and it is a hard rule, asserted by a unit test:
 * `cpuSpeed(d) < HUMAN_SPEED` for every d in [0, 1], for every pairing of sides
 * once their speed ratings are in it (`cpuPace` in ratings.ts), and a carrier is slower
 * than a free runner. The player is never out-run and never out-tackled
 * (`tackleBase` in match.ts);
 * difficulty buys the CPU better decisions, not faster legs.
 */
import { clamp } from '../engine/math';
import {
  hypot,
  PITCH_W,
  PITCH_L,
  CENTRE_X,
  GOAL_HALF,
  TEAM_SIZE,
  anchorFor,
  attackGoalY,
  attackDir,
  ownGoalY,
  dist,
  type Point,
  type Side
} from './pitch';
import { RESTART_GAP, supportSpot } from './setpieces';
import { feetOf, passLove, pressOf, touchOf, wingFrom } from './ratings';
import { finishEase, thinkEase } from './ease';
import { ASSIST_WINDOW, airMeetPoint, padOf, type MatchState, type PlayerState } from './match';

/** Top speed of the player under the stick, in a side of middling speed (`paceOf` in ratings.ts). */
export const HUMAN_SPEED = 108;
/** Carrying the ball costs 15% of your pace, so dribbling is never the plan. */
export const DRIBBLE_FACTOR = 0.85;
/** Off-ball AI runs a shade below top speed, human side and CPU side alike. */
export const OFFBALL_FACTOR = 0.95;

/**
 * CPU pace: 88.5 at d=0.25, 99.3 at d=0.85, always under HUMAN_SPEED. Not the
 * place to make it easier: with legs that grew by 13 and not by 18, running with
 * the ball beat passing it, and a pass was worth 0.05 points a match and not 0.2.
 */
export function cpuSpeed(d: number): number {
  return 84 + 18 * clamp(d, 0, 1);
}

/** Base slide-tackle success. The human's is fixed; the CPU's tops out below. Both before the sides' defence ratings. */
export const HUMAN_TACKLE_BASE = 0.6;
export function cpuTackleBase(d: number): number {
  return 0.28 + 0.24 * clamp(d, 0, 1);
}

/** CPU thinking time: 0.30 s at d=0.25 down to 0.12 s at d=0.85. */
export function cpuLatency(d: number): number {
  return clamp(0.375 - 0.3 * clamp(d, 0, 1), 0.1, 0.4);
}

/**
 * How far from goal a shot is still a shot rather than a clearance.
 *
 * Tighter than the specification's 230 px, which is 44 % of the length of the
 * pitch, and the change is the single biggest lever against the audit's
 * dominant strategy. Shot *value* could not be the lever: 7.3 pins a shot from
 * 240 px at 0.15-0.28 against one from 140 px at 0.30-0.45, so a speculative
 * effort from range is deliberately worth two thirds of a good one and a
 * player who takes half as many again of them comes out ahead on volume
 * however the conversion curve is shaped. What has to go is the *count*: A
 * pressed from three quarters of the way up the pitch is now the clearance the
 * position deserves, so hammering the button from anywhere buys hoofs rather
 * than chances, and the shot count converges on the five to ten a match 7.4
 * asks for whatever cadence the button is being hit at. 190 px is the
 * specification's own idea of a shooting position — it is the range its
 * `competent` player is described as shooting from.
 */
export const SHOOT_RANGE = 190;

/** Seconds a pressed teammate chases regardless of shape. */
export const PRESS_TIME = 1.2;

/**
 * How long a defence takes to transfer its press onto the man who has just
 * received a pass, and the floor under it for the player's own side.
 *
 * This is what a pass buys, and until it existed a pass bought nothing: the
 * defenders re-aimed at the new carrier on the very frame the ball reached
 * him, so the receiver was closed down as hard as the passer had been and the
 * only thing changing hands was the risk of the ball being cut out. Measured
 * with paired common random numbers, passing was a net loss at three of the
 * four difficulties. A defence has to see the ball travel, decide who is
 * going, and turn; the man on the end of a completed pass gets that moment,
 * which is exactly the moment 6.4's rush terms are graded on.
 *
 * It is a *decision latency*, so on the CPU's side it is one of the four
 * channels 6.8 allows difficulty to flow through — a d = 0.85 defence
 * transfers in half the time a d = 0.25 one does — and the human's own side
 * gets the fixed, decent floor for the same reason its press coordination is
 * fixed: difficulty is the CPU's handicap, not a global dial.
 */
const HUMAN_PRESS_REACT = 0.16;
function pressReact(human: boolean, difficulty: number, ease: number): number {
  return human ? HUMAN_PRESS_REACT : cpuLatency(difficulty) * thinkEase(ease);
}

/**
 * True while `side` is still adjusting to a pass the *other* side has just
 * completed. `assist` is set the instant a teammate takes a pass in and runs
 * for `ASSIST_WINDOW`; the press transfer is the first slice of that window.
 */
function transferring(m: MatchState, side: Side): boolean {
  if (!m.assist || !m.owner || m.assist.side !== m.owner.side || m.assist.side === side) {
    return false;
  }
  return m.assist.t > ASSIST_WINDOW - pressReact(!!padOf(m, side), m.difficulty, m.ease);
}

/**
 * How far the second-nearest defender commits to the press, 0 = hold the
 * covering position, 1 = in the carrier's face beside the first man. The
 * player's side is a fixed, decent 0.6; the CPU's rises with difficulty, which
 * is 6.8's "press coordination" channel and the strongest of the four.
 */
const HUMAN_BACKING = 1;

/**
 * The outfielder who should go for a loose ball. Whoever just kicked it is
 * skipped: he is standing on top of it and cannot re-capture during his grace
 * window, so letting him "chase" his own pass parks the intended receiver on
 * his formation anchor and hands half of all passes to the opposition.
 */
function chaserFor(m: MatchState, side: Side, x: number, y: number): number {
  let best = -1;
  let bestD = Infinity;
  for (let idx = 1; idx < TEAM_SIZE; idx++) {
    if (m.kickGrace && m.kickGrace.side === side && m.kickGrace.idx === idx) continue;
    const p = m.players[side][idx];
    if (p.down > 0) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = idx;
    }
  }
  return best;
}

/**
 * The two outfielders of `side` closest to a point, nearest first, packed as
 * `first * TEAM_SIZE + second` — unpacked by `nearer` and `nextNearer`.
 *
 * Two men and one running scan rather than a ranked array, because this is the
 * hottest function in the simulation: it runs for every off-ball player on both
 * sides on every tick, and building six `[idx, d]` tuples and sorting them was
 * about a sixth of the whole cost of a headless match. The scan keeps the
 * stable sort's tie-break — equal distances leave the lower shirt in front.
 */
function twoNearest(m: MatchState, side: Side, x: number, y: number): number {
  let first = -1;
  let firstD = Infinity;
  let second = -1;
  let secondD = Infinity;
  for (let idx = 1; idx < TEAM_SIZE; idx++) {
    const p = m.players[side][idx];
    const d = dist(p.x, p.y, x, y);
    if (d < firstD) {
      second = first;
      secondD = firstD;
      first = idx;
      firstD = d;
    } else if (d < secondD) {
      second = idx;
      secondD = d;
    }
  }
  return first * TEAM_SIZE + second;
}

/** Nearest shirt out of a `twoNearest` pair. */
function nearer(pair: number): number {
  return Math.floor(pair / TEAM_SIZE);
}

/** Second-nearest shirt out of a `twoNearest` pair. */
function nextNearer(pair: number): number {
  return pair % TEAM_SIZE;
}

/**
 * Bitmask of the two most advanced outfielders of `side`, `skipIdx` excluded:
 * the same top two by `y * dir`, ties to the lower shirt, that a stable
 * descending sort gave.
 *
 * A mask rather than an array because both callers only ever ask whether one
 * shirt is among them, and both were building, filtering and sorting a fresh
 * seven-element array for every off-ball player on every tick.
 */
function advancedMask(m: MatchState, side: Side, skipIdx: number, dir: 1 | -1): number {
  let first = -1;
  let firstK = -Infinity;
  let second = -1;
  let secondK = -Infinity;
  for (let i = 1; i < TEAM_SIZE; i++) {
    if (i === skipIdx) continue;
    const k = m.players[side][i].y * dir;
    if (k > firstK) {
      second = first;
      secondK = firstK;
      first = i;
      firstK = k;
    } else if (k > secondK) {
      second = i;
      secondK = k;
    }
  }
  return (first >= 0 ? 1 << first : 0) | (second >= 0 ? 1 << second : 0);
}

/** How far ahead of, and to the side of, the carrier the short option stands. */
const SUPPORT_AHEAD = 46;
const SUPPORT_WIDE = 62;
/** How far a runner steps off a defender who is standing in his lane. */
const DRIFT_MAX = 40;
const DRIFT_R = 34;
/**
 * How near goal a ball has to be dropping for a second man to attack it, and
 * how far past it he stands. This is the back-post run: he is not competing
 * with the first man for the same header, he is behind him for the one that
 * is missed or flicked on.
 */
const BACK_POST_R = 150;
const BACK_POST_OFFSET = 26;

/** The nearest opponent to a point, or null when the side is somehow empty. */
function nearestOpponentTo(
  m: MatchState,
  side: Side,
  x: number,
  y: number
): PlayerState | null {
  let best: PlayerState | null = null;
  let bestD = Infinity;
  for (let idx = 1; idx < TEAM_SIZE; idx++) {
    const o = m.players[1 - side][idx];
    const d = dist(o.x, o.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return best;
}

/** How far to step aside from the defender nearest a run's destination. */
function drift(m: MatchState, side: Side, x: number, y: number): number {
  const marker = nearestOpponentTo(m, side, x, y);
  if (!marker) return 0;
  const gap = dist(marker.x, marker.y, x, y);
  if (gap >= DRIFT_R) return 0;
  const away = marker.x > x ? -1 : 1;
  return away * DRIFT_MAX * (1 - gap / DRIFT_R);
}

/**
 * The teammate who offers the short option: the nearest to the carrier who is
 * not one of the two making runs beyond him, `advanced` being their mask from
 * `advancedMask`. It is passed in rather than computed here because the caller
 * has already worked it out for its own branch, and it is the same two men.
 */
function supportFor(m: MatchState, side: Side, carrierIdx: number, advanced: number): number {
  const carrier = m.players[side][carrierIdx];
  let best = -1;
  let bestD = Infinity;
  for (let idx = 1; idx < TEAM_SIZE; idx++) {
    if (idx === carrierIdx || (advanced & (1 << idx)) !== 0) continue;
    const d = dist(m.players[side][idx].x, m.players[side][idx].y, carrier.x, carrier.y);
    if (d < bestD) {
      bestD = d;
      best = idx;
    }
  }
  return best;
}

/** Outfield shirts from the front of the 2-3-1 to the back. */
const FORWARD_FIRST: readonly number[] = [6, 4, 3, 5, 2, 1];

/**
 * Where a man goes for a throw-in or a corner. The side taking it spreads out
 * to be found; the other marks goal-side of each of them, and keeps one man up
 * the pitch for a corner so that clearing it is worth something.
 */
function restartSpot(m: MatchState, side: Side, idx: number, anchor: Point): Point | null {
  const r = m.restart;
  if (!r || r.kind === 'goalKick') return null;
  let slot = 0;
  for (const shirt of FORWARD_FIRST) {
    if (shirt === idx) break;
    if (r.side !== side || shirt !== r.taker) slot++;
  }
  if (r.side === side) return supportSpot(r, slot, m.swapped);
  // The back men take the front ones, so the forward is the one left over.
  const mark = r.kind === 'corner' ? [-1, 4, 2, 3, 0, 1][slot] : [-1, -1, 2, 1, 0, -1][slot];
  if (r.kind === 'corner' && slot === 0) return { x: CENTRE_X, y: ownGoalY(side, m.swapped) + attackDir(side, m.swapped) * 190 };
  const spot = mark >= 0 ? supportSpot(r, mark, m.swapped) : null;
  if (!spot) return anchor;
  const own = ownGoalY(side, m.swapped);
  const gx = CENTRE_X - spot.x;
  const gy = own - spot.y;
  const len = hypot(gx, gy) || 1;
  const off = r.kind === 'corner' ? 12 : 13;
  const at = { x: spot.x + (gx / len) * off, y: spot.y + (gy / len) * off };
  const d = dist(at.x, at.y, r.x, r.y);
  if (d >= RESTART_GAP) return at;
  return { x: r.x + ((at.x - r.x) / (d || 1)) * RESTART_GAP, y: r.y + ((at.y - r.y) / (d || 1)) * RESTART_GAP };
}

/**
 * Where an off-ball outfielder wants to be. The drifting formation anchor is
 * the default; chasing a loose ball, making a run into space, offering a short
 * option and pressing the carrier are the four overrides.
 */
export function offBallTarget(m: MatchState, side: Side, idx: number): Point {
  const p = m.players[side][idx];
  const ball = m.ball;
  const anchor = anchorFor(side, idx, ball.x, ball.y, m.swapped);
  const player = m.players[side][idx];

  const placed = m.restart ? restartSpot(m, side, idx, anchor) : null;
  if (placed) return placed;

  if (player.press > 0 && m.owner && m.owner.side !== side) {
    const carrier = m.players[m.owner.side][m.owner.idx];
    return { x: carrier.x, y: carrier.y };
  }

  if (!m.owner) {
    // A ball in the air is attacked where it comes down to head height, not
    // where it is now. This is the receiving half of the cross, and it is the
    // half that makes crossing a weapon: the ball is never steered onto a man,
    // a man runs onto the ball. Without it a lofted ball played into the box
    // arrived with the nearest forward still tracking a lead point a fifth of a
    // second ahead of a ball that was going to travel for another half second,
    // and the cross-and-header move 7.4 wants a share of the goals from could
    // not happen however the ball was weighted.
    // A throw to a man's feet is his alone.
    const meet = m.passInFlight === side && m.passTarget < 0 ? airMeetPoint(ball) : null;
    if (meet) {
      // Two men attack a ball in the box, not one. A single runner meets a
      // cross often enough to make crossing work and not often enough to make
      // it worth the possession it costs — measured across the ladder, a
      // player who crossed scored 4.747 points a match against 4.773 for the
      // same player who never did. A second man at the back post is what an
      // attacking side actually does with a ball in the air, and it is the
      // difference between the verb paying and the verb not quite paying.
      const pair = twoNearest(m, side, meet.x, meet.y);
      if (idx === nearer(pair)) return meet;
      if (idx === nextNearer(pair) && Math.abs(meet.y - attackGoalY(side, m.swapped)) < BACK_POST_R) {
        const away = meet.x < CENTRE_X ? 1 : -1;
        return { x: clamp(meet.x + away * BACK_POST_OFFSET, 20, PITCH_W - 20), y: meet.y };
      }
      return anchor;
    }
    // One outfielder goes for it, aiming where the ball will be rather than
    // where it is; everyone else keeps shape.
    const lead = { x: ball.x + ball.vx * 0.22, y: ball.y + ball.vy * 0.22 };
    // A pass has an intended receiver, and he is the one who runs onto it.
    if (m.passInFlight === side && m.passTarget === idx) return lead;
    if (m.passInFlight === side && m.passTarget >= 0) return anchor;
    if (chaserFor(m, side, lead.x, lead.y) === idx) return lead;
    return anchor;
  }

  if (m.owner.side === side) {
    if (m.owner.idx === idx) return { x: p.x, y: p.y };
    const carrier = m.players[side][m.owner.idx];
    const dir = attackDir(side, m.swapped);
    const goalY = attackGoalY(side, m.swapped);
    // The two most advanced players run into the attacking third, pulling away
    // from the carrier's lateral position so a pass has somewhere to go.
    const advanced = advancedMask(m, side, m.owner.idx, dir);
    if ((advanced & (1 << idx)) !== 0) {
      const away = carrier.x < CENTRE_X ? 1 : -1;
      const lane = clamp(CENTRE_X + away * (40 + (idx % 2) * 46), 24, PITCH_W - 24);
      const depth = goalY - dir * (60 + (idx % 2) * 34);
      // Step off the man marking the lane rather than standing on him. A
      // runner who arrives in the same place every time is a runner the pass
      // is never on to, and a receiver who is not in space is why passing was
      // a net loss: the ball was correctly aimed at a man who was covered.
      return { x: clamp(lane + drift(m, side, lane, depth), 24, PITCH_W - 24), y: clamp(depth, 16, PITCH_L - 16) };
    }
    // One man always offers a short option, pulled into the space away from
    // whoever is closing the carrier down. Without him the only pass on was a
    // forty-yard ball to a marked forward.
    if (idx === supportFor(m, side, m.owner.idx, advanced)) {
      const marker = nearestOpponentTo(m, side, carrier.x, carrier.y);
      const away = marker && marker.x > carrier.x ? -1 : 1;
      const sx = clamp(carrier.x + away * SUPPORT_WIDE, 20, PITCH_W - 20);
      const sy = clamp(carrier.y + dir * SUPPORT_AHEAD, 16, PITCH_L - 16);
      // He steps off his own marker for the same reason the runners beyond him
      // do, and leaving him out of it was the gap in the first pass at this:
      // the short option is the pass a pressed carrier actually plays, so a
      // short option standing on a defender is the pass that gets cut out. It
      // is the difference between passing paying at every difficulty and
      // passing paying everywhere except the one where you most need it.
      return { x: clamp(sx + drift(m, side, sx, sy), 20, PITCH_W - 20), y: sy };
    }
    return anchor;
  }

  // Defending: the nearest cut the carrier off, the rest drop between ball and
  // goal. Nobody presses a keeper who is holding it — crowding his six-yard
  // box would turn every goal kick into a gift.
  //
  // How many converge is one of the four channels difficulty is allowed to
  // flow through (6.8), and it is the strongest of them: two defenders closing
  // a carrier down at once is a trap he cannot dribble out of, so the CPU only
  // earns the second presser from the semi-final on. The human's own side
  // always presses with two — difficulty is the CPU's handicap, not a global
  // dial, and weakening the player's defence would show up as goals against.
  const carrier = m.players[m.owner.side][m.owner.idx];
  const own = ownGoalY(side, m.swapped);
  const pair = twoNearest(m, side, carrier.x, carrier.y);
  // The second man's commitment is graded rather than switched on at a
  // threshold: at d = 0.25 he mostly holds the covering position and at d =
  // 0.85 he is in the carrier's face alongside the first.
  const backing = padOf(m, side) ? HUMAN_BACKING : clamp(0.45 * (m.difficulty - 0.25) + pressOf(m.teams[side]), 0, 1) * (1 - m.ease);
  // Nobody has transferred onto the new man yet: hold the covering position
  // for the moment it takes to react to the ball having moved.
  const commit =
    transferring(m, side)
      ? 0
      : idx === nearer(pair)
        ? 1
        : idx === nextNearer(pair)
          ? backing
          : 0;
  if (commit > 0 && m.owner.idx !== 0) {
    // They cannot out-run him — the speed ledger forbids it — so they run at
    // where he is going rather than where he is. Chasing a carrier's heels is
    // what let the audited build be dribbled through end to end.
    const gx = CENTRE_X - carrier.x;
    const gy = own - carrier.y;
    const glen = hypot(gx, gy) || 1;
    const lead = clamp(dist(p.x, p.y, carrier.x, carrier.y) * 0.55, 0, 44);
    const cut = {
      x: clamp(carrier.x + (gx / glen) * lead, 8, PITCH_W - 8),
      y: clamp(carrier.y + (gy / glen) * lead, 8, PITCH_L - 8)
    };
    if (commit >= 1) return cut;
    const hold = coverPoint(anchor, ball, own);
    return {
      x: hold.x + (cut.x - hold.x) * commit,
      y: hold.y + (cut.y - hold.y) * commit
    };
  }
  return coverPoint(anchor, ball, own);
}

/** Where a defender who is not pressing sits: between the ball and his goal. */
function coverPoint(anchor: Point, ball: { x: number; y: number }, own: number): Point {
  return {
    x: clamp((anchor.x + ball.x) / 2, 12, PITCH_W - 12),
    y: clamp(anchor.y * 0.45 + (ball.y * 0.35 + own * 0.2), 12, PITCH_L - 12)
  };
}

type CarrierAction = 'shoot' | 'pass' | 'loft' | 'dribble';

export interface CarrierPlan {
  action: CarrierAction;
  /** Aim in [-1, 1] across the goal mouth; the player's envelope exactly. */
  aim: number;
  power: number;
  /** Teammate index for a pass. */
  target: number;
}

/**
 * How crowded the corridor from `p` to the goal mouth is. Exported because the
 * attract-mode driver asks the same question of side 0 — a shot into three
 * defenders is a wasted shot whoever is holding the stick.
 */
export function laneBlockers(m: MatchState, side: Side, p: PlayerState): number {
  const goalY = attackGoalY(side, m.swapped);
  const dir = attackDir(side, m.swapped);
  let blockers = 0;
  for (let idx = 1; idx < TEAM_SIZE; idx++) {
    const o = m.players[1 - side][idx];
    if ((o.y - p.y) * dir <= 0) continue;
    if ((goalY - o.y) * dir < 0) continue;
    const t = clamp((o.y - p.y) / ((goalY - p.y) || 1), 0, 1);
    const lineX = p.x + (CENTRE_X - p.x) * t;
    if (Math.abs(o.x - lineX) < 20) blockers++;
  }
  return blockers;
}

/** What giving the ball straight back costs an option, in points of `passScore`. */
const RETURN_COST = 90;

/** Score a teammate as a pass option: forward, open and not too far. */
function passScore(m: MatchState, side: Side, from: PlayerState, idx: number): number {
  const mate = m.players[side][idx];
  const dir = attackDir(side, m.swapped);
  const d = dist(from.x, from.y, mate.x, mate.y);
  if (d < 26 || d > 260) return -Infinity;
  let score = (mate.y - from.y) * dir * 0.6 - d * 0.2;
  // Straight back to the man it came from is how two of them kept it between them.
  if (idx === m.giver) score -= RETURN_COST;
  for (let o = 1; o < TEAM_SIZE; o++) {
    const opp = m.players[1 - side][o];
    const t = clamp(
      ((opp.x - from.x) * (mate.x - from.x) + (opp.y - from.y) * (mate.y - from.y)) / (d * d),
      0,
      1
    );
    const lx = from.x + (mate.x - from.x) * t;
    const ly = from.y + (mate.y - from.y) * t;
    if (dist(opp.x, opp.y, lx, ly) < 20) score -= 110;
    if (dist(opp.x, opp.y, mate.x, mate.y) < 24) score -= 40;
  }
  return score;
}

/** Where a man is out on the wing, how near the goal line he crosses from, and the box he aims at. */
const WING_X = 70;
const CROSS_DEPTH = 185;
const CROSS_BOX_X = 90;
const CROSS_BOX_Y = 105;

/** The man in the box a cross from the wing is for, the one furthest from anybody, or -1. */
function crossFor(m: MatchState, side: Side, idx: number): number {
  const p = m.players[side][idx];
  const goalY = attackGoalY(side, m.swapped);
  if (Math.abs(p.x - CENTRE_X) < WING_X || Math.abs(goalY - p.y) > CROSS_DEPTH) return -1;
  let best = -1;
  let room = -1;
  for (let i = 1; i < TEAM_SIZE; i++) {
    const mate = m.players[side][i];
    if (i === idx || mate.down > 0) continue;
    if (Math.abs(mate.x - CENTRE_X) > CROSS_BOX_X || Math.abs(goalY - mate.y) > CROSS_BOX_Y) continue;
    const marker = nearestOpponentTo(m, side, mate.x, mate.y);
    const free = marker ? dist(marker.x, marker.y, mate.x, mate.y) : 0;
    if (free > room) {
      room = free;
      best = i;
    }
  }
  return best;
}

/**
 * The CPU carrier's plan, recomputed every `cpuLatency(d)` seconds. Its aim
 * envelope is identical to the player's; only its error shrinks with
 * difficulty. The old build let the CPU aim at corners the player was
 * structurally forbidden from reaching, which was the least fair line in it.
 */
export function planCarrier(m: MatchState, side: Side, idx: number): CarrierPlan {
  const p = m.players[side][idx];
  const d = m.difficulty;
  const goalY = attackGoalY(side, m.swapped);
  const goalDist = dist(p.x, p.y, CENTRE_X, goalY);
  const keeper = m.players[1 - side][0];

  // The lane gate is the same at every difficulty. Loosening it with d made
  // the CPU shoot through traffic and turned the curve into a cliff; shot
  // *selection* is the channel difficulty flows through, and a clear lane is
  // what good selection means.
  // Inside the box one body in the corridor is worth shooting through; from
  // range the lane still has to be clean. The gate does not loosen with
  // difficulty — shooting through traffic is not better decision-making, and
  // tying it to `d` turned the curve into a cliff when it was tried.
  const traffic = goalDist < 150 ? 1 : 0;
  if (goalDist < SHOOT_RANGE && laneBlockers(m, side, p) <= traffic) {
    // Place it away from the keeper, with the error shrinking as d rises. The
    // envelope is the player's exactly, and the clamp keeps a confident CPU
    // inside its own frame rather than aiming at the post as d approaches 1.
    const away = keeper.x <= CENTRE_X ? 1 : -1;
    // Aimed at the gap beside the keeper rather than at the post itself: the
    // envelope runs to +-(GOAL_HALF + 14), so a confident 0.7 put the ball on
    // the woodwork and the CPU's best-placed shots were its wasteful ones.
    // The spread is tighter than it was at every difficulty, and the reason is
    // the round's own arithmetic rather than a difficulty decision: the work
    // that made the player's keeper stand on the angle made *both* keepers
    // better, and the CPU — which cannot be handed pace (6.9) and whose other
    // three channels move its chances rather than its finishing — stopped
    // scoring. It conceded 0.45 to 0.70 a match against 7.2's 0.5-2.6 and a
    // competent player was champion in 57 % of runs against a 12-32 % ask.
    // Shot accuracy is one of the four channels 6.8 does allow, its baseline
    // is not written down anywhere, and a CPU whose best-placed shots landed
    // a third of the way to the post was not being handicapped, it was being
    // bad at football.
    const aim = clamp(
      away * (0.32 + 0.22 * d) + (m.rng() * 2 - 1) * ((0.12 + 0.38 * (1 - d)) / feetOf(m.teams[side])),
      -0.78,
      0.78
    ) * (side === 1 ? finishEase(m.ease) : 1);
    const power = clamp(0.45 + goalDist / 320 + 0.15 * d, 0.35, 1);
    return { action: 'shoot', aim, power, target: -1 };
  }

  // He brings it under control first: passed on at the first touch, as it was
  // nine times in ten in a final, the ball was a pinball and nobody could be
  // near the man who had it.
  if (m.held < touchOf(m.teams[side])) return { action: 'dribble', aim: 0, power: 0, target: -1 };

  const cross = crossFor(m, side, idx);
  if (cross > 0) return { action: 'loft', aim: 0, power: 0.7, target: cross };

  let best = -1;
  let bestScore = -Infinity;
  for (let i = 1; i < TEAM_SIZE; i++) {
    if (i === idx) continue;
    const score = passScore(m, side, p, i);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }

  const pressed = m.players[1 - side].some((o, i) => i > 0 && dist(o.x, o.y, p.x, p.y) < 30);
  // A hard CPU backs itself: it only lets go of the ball when the pass is
  // clearly better than carrying it, which is what gets it into shooting
  // positions against a side that presses with two all match.
  const wantsPass = best >= 0 && (pressed || bestScore > 24 + 50 * d - passLove(m.teams[side]));
  if (wantsPass) {
    const mate = m.players[side][best];
    const far = dist(p.x, p.y, mate.x, mate.y) > 150;
    return {
      action: far ? 'loft' : 'pass',
      aim: 0,
      power: clamp(dist(p.x, p.y, mate.x, mate.y) / 230, 0.3, 1),
      target: best
    };
  }
  return { action: 'dribble', aim: 0, power: 0, target: -1 };
}

/** How far from the middle a winger runs. */
const WING_LANE = 112;
/** How near the goal line he gives up waiting for somebody to cross to and cuts in. */
const WING_END = 50;

/** Where a dribbling CPU carrier steers: at goal, drifting to the open lane. */
export function dribbleTarget(m: MatchState, side: Side, idx: number): Point {
  const p = m.players[side][idx];
  const goalY = attackGoalY(side, m.swapped);
  const goalDist = Math.abs(goalY - p.y);
  // With the ball out wide he stays there until he can cross.
  const outside = Math.abs(p.x - CENTRE_X) > wingFrom(m.teams[side]) && goalDist > WING_END;
  const flank = p.x < CENTRE_X ? -1 : 1;
  const lane = CENTRE_X + flank * (outside ? WING_LANE : GOAL_HALF);
  // Running *at* the nearest defender is what a bad carrier does. Stepping
  // round him is decision quality, so how far the CPU bothers is one of 6.8's
  // difficulty channels — and it is what opens the shooting lane its own gate
  // insists on, which is why a hard CPU gets shots at all against a side that
  // always presses with two.
  let nearest = -1;
  let nearestD = Infinity;
  for (let o = 1; o < TEAM_SIZE; o++) {
    const opp = m.players[1 - side][o];
    const d = dist(opp.x, opp.y, p.x, p.y);
    if (d < nearestD) {
      nearestD = d;
      nearest = o;
    }
  }
  let evade = 0;
  if (nearest >= 0 && nearestD < 70) {
    const opp = m.players[1 - side][nearest];
    const away = opp.x <= p.x ? 1 : -1;
    evade = away * 30 * m.difficulty * feetOf(m.teams[side]) * (1 - nearestD / 70);
  }
  return {
    x: clamp((goalDist < 170 && !outside ? CENTRE_X + (lane - CENTRE_X) * 0.35 : lane) + evade, 16, PITCH_W - 16),
    y: goalY
  };
}
