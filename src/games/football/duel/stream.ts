/**
 * A match on two phones, over a direct connection. The host's phone plays it
 * by the ordinary rules with the guest's stick in the second pad, and sends
 * the whole state thirty times a second. The guest's turns it round so that
 * its own side is side 0, which is why nothing that draws or plays sounds had
 * to learn that there are two people. Between two of them it steps the match
 * by itself, and the next one puts right whatever it got wrong. DOM-free.
 */
import { NEUTRAL_INPUT, createMatch, tickMatch, type MatchEvent, type MatchInput, type MatchState, type Pad } from '../match';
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

export interface LiveMatch {
  /** The match as this phone sees it, its own side being side 0. */
  readonly state: MatchState;
  hear(text: string): void;
  step(dt: number, input: MatchInput): MatchEvent[];
  /** Seconds since the other phone was last heard. */
  silence(): number;
  over(): boolean;
}

/** `teams` with this phone's own first. */
export function createLiveMatch(host: boolean, teams: [Team, Team], send: (text: string) => void, halfSeconds?: number): LiveMatch {
  const played = createMatch({ humans: 2, difficulty: 0.5, teams: host ? teams : flip(teams), halfSeconds });
  let state = host ? played : mirrored(played);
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
    return JSON.stringify({ n: ++sent, m, i: input, e: recent } satisfies Frame);
  }

  function hear(text: string): void {
    let said: Partial<Frame>;
    try {
      said = JSON.parse(text) as Partial<Frame>;
    } catch {
      return;
    }
    if (!said || !Number.isSafeInteger(said.n) || (said.n as number) <= newest || !isInput(said.i)) return;
    if (host) {
      theirs = said.i;
    } else {
      if (!shaped(like, said.m) || !Array.isArray(said.e)) return;
      const { rng, log, stats, teams: mine, kits } = state;
      state = { ...mirrored({ ...state, teams: flip(mine), kits: flip(kits), ...said.m }), rng, log, stats, teams: mine, kits };
      log.length = 0;
      theirs = said.i;
      for (const [number, event] of said.e) {
        if (number <= heard || typeof event?.type !== 'string') continue;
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
        send(JSON.stringify({ n: ++sent, i: input }));
        // It guesses for a moment and no longer: a lost friend stands still.
        if (quiet < 0.25 && state.phase !== 'over') tickMatch(state, dt, input, theirs);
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
