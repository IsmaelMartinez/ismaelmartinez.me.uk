/**
 * What a side does when it has scored, worked out and never simulated: the
 * rules hold everybody still from the moment the ball crosses the line until
 * the kick-off, so all of this is the picture's alone. DOM-free, and a pure
 * function of the goal and of the seconds since it.
 */
import { hash01 } from '../engine/canvas';
import { clamp } from '../engine/math';
import { GOAL_PAUSE, type MatchState } from './match';
import { CENTRE_X, CENTRE_Y, PITCH_L, PITCH_W, dist, type Side } from './pitch';
import { FACINGS, type Frame } from './sprites';
import { RUN_FRAMES } from './rig';

/**
 * How the man who got it takes it. `flag` is the summer of 1990's own, one hand
 * on his hip and a wiggle at the corner post, and Cameroon do nothing else.
 */
export type Party = 'wings' | 'knees' | 'flag' | 'punch';
const PARTIES: readonly Party[] = ['wings', 'knees', 'flag', 'punch'];

/** Seconds he takes to see it go in, and how fast he leaves then. */
const BEAT = 0.14;
const PACE = 112;
/** How far he slides on his knees, and for how long. */
const SKID = 34;
const SKID_TIME = 0.6;

export interface Reveller {
  /** Where he is drawn, on the pitch. */
  x: number;
  y: number;
  f: Frame;
}

/** Which one this goal gets: a scorer does not do the same thing twice running. */
export function partyFor(m: MatchState): Party {
  const goal = m.goals[m.goals.length - 1];
  if (!goal) return 'wings';
  if (m.teams[goal.side].code === 'CMR') return 'flag';
  const nth = m.goals.filter(g => g.side === goal.side).length;
  return PARTIES[(nth + Math.floor(hash01(m.teams[goal.side].code.charCodeAt(0), m.teams[goal.side].code.charCodeAt(1)) * 4)) % PARTIES.length];
}

const facingTo = (dx: number, dy: number): number =>
  Math.round((Math.atan2(dx, -dy) / (Math.PI * 2)) * FACINGS + FACINGS) % FACINGS;

const running = (d: number, from = 0): number => Math.floor(from + (d / 36) * RUN_FRAMES) % RUN_FRAMES;

/** Where the scorer is making for. */
function goalOf(m: MatchState, party: Party): { x: number; y: number; hero: number; side: Side } {
  const { side, scorer: hero } = m.goals[m.goals.length - 1];
  const p = m.players[side][hero];
  const left = p.x < CENTRE_X;
  const south = m.ball.y > CENTRE_Y;
  const flag = { x: left ? 15 : PITCH_W - 15, y: south ? PITCH_L - 12 : 14 };
  // Everything but the dance stops short of the flag, where the camera has room.
  const share = party === 'flag' ? 1 : 0.72;
  const x = p.x + (flag.x - p.x) * share;
  const y = p.y + (flag.y - p.y) * share - (party === 'flag' ? 0 : (south ? 1 : -1) * 26);
  return { x: clamp(x, 12, PITCH_W - 12), y: clamp(y, 14, PITCH_L - 12), hero, side };
}

/** The scorer, `t` seconds after it went in. */
function heroAt(m: MatchState, t: number): Reveller & { there: boolean } {
  const party = partyFor(m);
  const to = goalOf(m, party);
  const p = m.players[to.side][to.hero];
  const all = dist(p.x, p.y, to.x, to.y);
  const ux = all > 0 ? (to.x - p.x) / all : 0;
  const uy = all > 0 ? (to.y - p.y) / all : 1;
  const facing = facingTo(ux, uy);
  const skid = party === 'knees' ? Math.min(SKID, all) : 0;
  const gone = Math.max(0, t - BEAT) * PACE;
  if (gone < all - skid) {
    const f: Frame = { do: gone === 0 ? 'cheer' : party === 'wings' ? 'wheel' : party === 'punch' ? 'fists' : 'run', at: gone === 0 ? 0 : running(gone), facing: gone === 0 ? 8 : facing };
    return { x: p.x + ux * gone, y: p.y + uy * gone, f, there: false };
  }
  /** Seconds since he got there. */
  const since = t - BEAT - (all - skid) / PACE;
  if (party === 'knees') {
    const slid = skid * (1 - (1 - clamp(since / SKID_TIME, 0, 1)) ** 2);
    const at = all - skid + slid;
    return { x: p.x + ux * at, y: p.y + uy * at, f: { do: 'kneel', at: since < SKID_TIME ? 0 : 1 + (Math.floor(since * 5) % 2), facing: since < SKID_TIME ? facing : 8 }, there: true };
  }
  const f: Frame =
    party === 'flag'
      ? { do: 'dance', at: Math.floor(since * 7) % 4, facing: to.x < CENTRE_X ? 7 : 9 }
      : party === 'punch'
        ? { do: 'leap', at: Math.floor(since * 4.5) % 3, facing: 8 }
        : { do: 'cheer', at: [0, 1, 0, 2][Math.floor(since * 7) % 4], facing: 8 };
  return { x: to.x, y: to.y, f, there: true };
}

/** Where each of the others ends up, round him and on his field side, near ones first. */
const RING: ReadonlyArray<readonly [number, number]> = [[13, -3], [6, -13], [-7, -13], [20, -14], [-2, -23]];

/**
 * One of the scoring side `t` seconds after the goal, or null for a man the
 * party leaves where he is: a keeper, or one still picking himself up.
 */
export function revellerAt(m: MatchState, side: Side, idx: number, t: number): Reveller | null {
  const goal = m.goals[m.goals.length - 1];
  if (!goal || goal.side !== side || goal.scorer === 0 || idx === 0) return null;
  const p = m.players[side][idx];
  // The scorer gets up whatever he was doing: a second tap of the button had him sliding as it went in.
  if (idx === goal.scorer) return heroAt(m, t);
  if (p.slide > 0 || p.down > 0) return null;
  const to = goalOf(m, partyFor(m));
  // He is made for where he will be, so nobody has to turn on his heel.
  const slot = (idx - 1 - (idx > goal.scorer ? 1 : 0)) % RING.length;
  const inward = to.x < CENTRE_X ? 1 : -1;
  const up = m.ball.y > CENTRE_Y ? 1 : -1;
  const x = clamp(to.x + RING[slot][0] * inward, 8, PITCH_W - 8);
  const y = clamp(to.y + RING[slot][1] * up, 8, PITCH_L - 8);
  const all = dist(p.x, p.y, x, y);
  // They see it a moment later than he does, and not all at once.
  const start = 0.3 + hash01(idx, 71) * 0.25;
  // Whoever has the length of the pitch to come runs as hard as it takes to be there before it is over.
  const gone = Math.max(0, t - start) * Math.max(PACE - 8, all / (GOAL_PAUSE - 0.3 - start));
  if (gone === 0) return { x: p.x, y: p.y, f: { do: 'cheer', at: 0, facing: 8 } };
  if (gone < all) {
    const f: Frame = { do: idx % 3 === 1 ? 'fists' : idx % 3 === 2 ? 'wheel' : 'run', at: running(gone, idx * 3), facing: facingTo(x - p.x, y - p.y) };
    return { x: p.x + ((x - p.x) / all) * gone, y: p.y + ((y - p.y) / all) * gone, f };
  }
  const beat = Math.floor(t * 6 + idx);
  const f: Frame =
    slot < 2
      ? { do: 'hug', at: beat % 2, facing: facingTo(to.x - x, to.y - y) }
      : { do: slot % 2 ? 'leap' : 'cheer', at: beat % 3, facing: 8 };
  return { x, y, f };
}

/** What the picture should be looking at while it goes on. */
export function partyFocus(m: MatchState, t: number): { x: number; y: number } | null {
  const goal = m.goals[m.goals.length - 1];
  // A beat on the ball in the net first.
  if (!goal || goal.scorer === 0 || t < 0.35) return null;
  return heroAt(m, t);
}
