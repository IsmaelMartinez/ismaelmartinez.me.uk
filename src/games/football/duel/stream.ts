/**
 * A match on two phones, over a direct connection. The host's phone plays it
 * by the ordinary rules with the guest's stick in the second pad, and sends
 * the whole state thirty times a second. The guest's turns it round so that
 * its own side is side 0, which is why nothing that draws or plays sounds had
 * to learn that there are two people. Between two of them it steps the match
 * by itself, and the next one puts right whatever it got wrong. DOM-free.
 */
import { NEUTRAL_INPUT, createMatch, tickMatch, type MatchEvent, type MatchInput, type MatchState, type Pad } from '../match';
import { TEAM_SIZE } from '../pitch';
import type { Team } from '../teams';

const PAD = ['controlled', 'switchFlash', 'manualHold', 'charge', 'charging', 'aimLatchX', 'aimLatchY', 'queued', 'passStick', 'prev'] as const;
const padFrom = (m: Pad): Pad => Object.fromEntries(PAD.map(key => [key, m[key]])) as unknown as Pad;
const flip = <T>(pair: [T, T]): [T, T] => [pair[1], pair[0]];
const other = <T extends number | null>(side: T): T => (side === null ? side : 1 - (side as number)) as T;
const turned = <T extends { side: number }>(x: T): T => ({ ...x, side: 1 - x.side });
const turnedOrNull = <T extends { side: number }>(x: T | null): T | null => x && turned(x);

/** The same match with the sides called by each other's number. Nobody moves. */
export function mirrored(m: MatchState): MatchState {
  return {
    ...m,
    ...(m.guest ?? padFrom(m)),
    guest: padFrom(m),
    players: flip(m.players),
    owner: turnedOrNull(m.owner),
    restart: turnedOrNull(m.restart),
    swapped: !m.swapped,
    score: flip(m.score),
    teams: flip(m.teams),
    kits: flip(m.kits),
    keepers: flip(m.keepers),
    kickoffSide: other(m.kickoffSide),
    lastTouch: other(m.lastTouch),
    lastKicker: flip(m.lastKicker),
    passInFlight: other(m.passInFlight),
    assist: turnedOrNull(m.assist),
    lastOwnerSide: other(m.lastOwnerSide),
    kickGrace: turnedOrNull(m.kickGrace),
    winGrace: turnedOrNull(m.winGrace),
    winner: other(m.winner),
    goals: m.goals.map(turned)
  };
}

export function mirroredEvent(e: MatchEvent): MatchEvent {
  if (e.type === 'halfTime') return e;
  if (e.type === 'end') return { ...e, winner: other(e.winner) };
  if (e.type === 'goal') return { ...e, side: other(e.side), record: turned(e.record) };
  return { ...e, side: other(e.side) };
}

/** Left out of what is sent: each phone has its own, or knows it already. */
const KEPT = ['rng', 'log', 'stats', 'teams', 'kits'] as const;

interface Frame {
  /** Which of the room's games it belongs to: a line outlives a game, and its last messages can come late. */
  g: number;
  n: number;
  m: Partial<MatchState>;
  /** The host's stick, to step the match with until the next frame. */
  i: MatchInput;
  /** The latest events, each with its number, sent several times over since any frame may be lost. */
  e: [number, MatchEvent][];
}

const isInput = (v: unknown): v is MatchInput => {
  const i = v as MatchInput | null;
  return typeof i === 'object' && i !== null && Math.hypot(i.x, i.y) <= 1.01 && [i.a, i.b, i.c].every(b => typeof b === 'boolean');
};

/**
 * Whether `v` has everything `like` has, by kind, numbers finite. `like` is a
 * match nobody has touched yet, so what is null in it is what may be null.
 */
function shaped(like: unknown, v: unknown): boolean {
  if (typeof like === 'number') return Number.isFinite(v);
  if (like === null) return v === null || v === 0 || v === 1 || typeof v === 'object';
  if (typeof like !== 'object') return typeof v === typeof like;
  return typeof v === 'object' && v !== null && Object.keys(like).every(key => shaped((like as Record<string, unknown>)[key], (v as Record<string, unknown>)[key]));
}

const isSide = (v: unknown): boolean => v === 0 || v === 1;
const isMan = (v: unknown): boolean => Number.isInteger(v) && (v as number) >= 0 && (v as number) < TEAM_SIZE;
const oneOf = (...all: string[]) => (v: unknown): boolean => all.includes(v as string);
const isBool = (v: unknown): boolean => typeof v === 'boolean';
type Check = (v: unknown) => boolean;
const orNull = (check: Check): Check => v => v === null || check(v);
const has = (fields: Record<string, Check>): Check => v =>
  typeof v === 'object' && v !== null && Object.entries(fields).every(([key, check]) => check((v as Record<string, unknown>)[key]));
const every = (check: Check): Check => v => Array.isArray(v) && v.length < 100 && v.every(check);

const isPoint = has({ x: Number.isFinite, y: Number.isFinite });
const isGrace = has({ side: isSide, idx: isMan, t: Number.isFinite });
const isContact = oneOf('ground', 'volley', 'header');
const isRestart = oneOf('throwIn', 'corner', 'goalKick');
const isGoal = has({ side: isSide, scorer: isMan, minute: Number.isFinite, contact: isContact, dribbled: isBool, fromCross: isBool });
const PAD_CHECKS: Record<string, Check> = {
  controlled: isMan,
  queued: orNull(has({ key: oneOf('a', 'b', 'c'), t: Number.isFinite })),
  passStick: orNull(isPoint)
};
/** A corner is aimed at one of its three marks, which are there from the moment it can be taken. */
const hasMarks = ({ phase, restart, markers }: Partial<MatchState>): boolean =>
  phase !== 'play' || restart?.kind !== 'corner' || markers?.length === 3;
/** What `shaped` cannot tell: whatever may be null, is a list, or says which side or which man. */
const isWhole = has({
  ...PAD_CHECKS,
  guest: has(PAD_CHECKS),
  owner: orNull(has({ side: isSide, idx: isMan })),
  phase: oneOf('kickoff', 'play', 'goal', 'restart', 'halfTime', 'over'),
  restart: orNull(has({ kind: isRestart, side: isSide, x: Number.isFinite, y: Number.isFinite, keeperTakes: isBool, deadline: Number.isFinite, elapsed: Number.isFinite, taker: isMan })),
  markers: every(isPoint),
  half: isSide,
  players: every(side => Array.isArray(side) && side.length === TEAM_SIZE),
  keepers: every(has({ dive: orNull(has({ fromX: Number.isFinite, targetX: Number.isFinite, budget: Number.isFinite, elapsed: Number.isFinite, late: Number.isFinite })) })),
  kickoffSide: isSide,
  lastTouch: isSide,
  lastKicker: every(isMan),
  lastContact: isContact,
  passInFlight: orNull(isSide),
  passTarget: v => v === -1 || isMan(v),
  assist: orNull(has({ side: isSide, t: Number.isFinite })),
  lastOwnerSide: orNull(isSide),
  kickGrace: orNull(isGrace),
  winGrace: orNull(isGrace),
  // Two people play this, so the machine never has one.
  cpuPlan: v => v === null,
  winner: orNull(isSide),
  goals: every(isGoal)
});

const EVENTS: Record<string, Check> = {
  kickoff: has({ side: isSide }),
  strike: has({ side: isSide, kind: oneOf('pass', 'loft', 'shot', 'header', 'clear', 'throw') }),
  goal: has({ side: isSide, record: isGoal }),
  shot: has({ side: isSide, onTarget: isBool, contact: isContact }),
  save: has({ side: isSide, caught: isBool }),
  post: has({ side: isSide }),
  restart: has({ side: isSide, kind: isRestart }),
  tackle: has({ side: isSide, won: isBool }),
  turnover: has({ side: isSide }),
  halfTime: () => true,
  end: has({ winner: orNull(isSide), pendingShootout: isBool })
};
const isEvent: Check = v => {
  const type = (v as Partial<MatchEvent> | null)?.type;
  return typeof type === 'string' && Object.hasOwn(EVENTS, type) && EVENTS[type](v);
};

export interface LiveMatch {
  /** The match as this phone sees it, its own side being side 0. */
  readonly state: MatchState;
  hear(text: string): void;
  step(dt: number, input: MatchInput): MatchEvent[];
  /** Seconds since the other phone was last heard. */
  silence(): number;
  over(): boolean;
}

/** `teams` with this phone's own first, and `game` the number of it in the room. */
export function createLiveMatch(host: boolean, teams: [Team, Team], send: (text: string) => void, game = 0, halfSeconds?: number): LiveMatch {
  const played = createMatch({ humans: 2, difficulty: 0.5, teams: host ? teams : flip(teams), halfSeconds });
  // The one object for the whole match: the picture takes another for another match, and starts everybody's stride again.
  const state = host ? played : mirrored(played);
  const like: Partial<MatchState> = JSON.parse(JSON.stringify(state));
  for (const key of KEPT) delete like[key];
  let theirs: MatchInput = NEUTRAL_INPUT;
  let newest = 0;
  let sent = 0;
  let quiet = 0;
  let ticks = 0;
  let numbered = 0;
  let recent: [number, MatchEvent][] = [];
  let heard = 0;
  let arrived: MatchEvent[] = [];
  let ended = false;

  function frame(input: MatchInput): string {
    const m: Partial<MatchState> = { ...state };
    for (const key of KEPT) delete m[key];
    return JSON.stringify({ g: game, n: ++sent, m, i: input, e: recent } satisfies Frame);
  }

  function hear(text: string): void {
    let said: Partial<Frame>;
    try {
      said = JSON.parse(text) as Partial<Frame>;
    } catch {
      return;
    }
    if (!said || said.g !== game || !Number.isSafeInteger(said.n) || (said.n as number) <= newest || !isInput(said.i)) return;
    if (host) {
      theirs = said.i;
    } else {
      if (!shaped(like, said.m) || !isWhole(said.m) || !hasMarks(said.m!) || !Array.isArray(said.e)) return;
      const { rng, log, stats, teams: mine, kits } = state;
      // Only what a match has, whatever else came with it.
      const known = Object.fromEntries(Object.keys(like).map(key => [key, said.m![key as keyof MatchState]]));
      Object.assign(state, mirrored({ ...state, ...known }), { rng, log, stats, teams: mine, kits });
      log.length = 0;
      theirs = said.i;
      for (const entry of said.e.slice(-12)) {
        if (!Array.isArray(entry)) continue;
        const [number, event] = entry;
        if (!Number.isSafeInteger(number) || number <= heard || !isEvent(event)) continue;
        heard = number;
        arrived.push(mirroredEvent(event));
      }
      ended = state.phase === 'over';
    }
    newest = said.n as number;
    quiet = 0;
  }

  return {
    get state() {
      return state;
    },
    hear,
    silence: () => quiet,
    over: () => (host ? state.phase === 'over' : ended),
    step(dt, input) {
      quiet += dt;
      ticks++;
      if (!host) {
        send(JSON.stringify({ g: game, n: ++sent, i: input }));
        // It guesses for a moment and no longer: a lost friend stands still.
        if (quiet < 0.25 && state.phase !== 'over') {
          try {
            tickMatch(state, dt, input, theirs);
          } catch {
            // Only a guess, and the next message puts it right. Checked as each is, a tampered phone may still say what no match could.
          }
        }
        const events = arrived;
        arrived = [];
        return events;
      }
      // Nobody plays on against a phone that has gone quiet.
      const events = newest > 0 && quiet < 1.5 ? tickMatch(state, dt, input, theirs) : [];
      for (const event of events) recent.push([++numbered, event]);
      recent = recent.slice(-12);
      if (ticks % 2 === 0) send(frame(input));
      return events;
    }
  };
}
