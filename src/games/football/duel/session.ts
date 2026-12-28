/**
 * One phone's end of a room for two: the notes through the relays, the direct
 * connection when the phones can have one, the game being played, and its
 * result signed for the league. Loaded only when somebody plays this way.
 *
 * The host decides what is played. It asks for the match, and settles for
 * penalties when the phones have not found each other in time or lose each
 * other later.
 */
import { newKey, openRoom, isKey, type Room, type Side } from '../../tanks/duel/room';
import { KEEP_SECONDS, startRelays, type Relays } from '../../tanks/duel/relays';
import { DUEL_WINDOW, chooseKick, createShootout, isDecided, landKick, tickShootout, type ShootoutEvent, type ShootoutState } from '../shootout';
import type { MatchEvent, MatchInput } from '../match';
import { teamByCode, type Team } from '../teams';
import { canConnect, openDirect, type Direct } from './direct';
import { ownPub, sign, signedBy, submitResult } from './league';
import { newNote, nextNote, readNote, type Kind, type Note } from './note';
import { MOST_KICKS, lastKick, pickHash, resolveKick, salted, takerOf, type Pick } from './penalties';
import type { Result, Table, Verdict } from './result';
import { createLiveMatch, type LiveMatch } from './stream';

const SAVED = 'football-duel';
/** How long the phones are given to find each other directly. */
export const DIRECT_MS = 9000;
/** Silence after which a match is given up. */
const LOST_SECONDS = 12;

export interface Seat {
  key: string;
  side: Side;
  /** What the host would like to play. */
  want: Kind;
  stamp: number;
  mine: Note;
  theirs: Note | null;
  /** This side's choices, the ones not yet said included. */
  picks: Pick[];
}

export const newSeat = (side: Side, want: Kind, team: string, name: string, key = newKey()): Seat => ({
  key, side, want, stamp: 0, mine: newNote(team, name, ownPub()), theirs: null, picks: []
});

export function keepSeat(seat: Seat | null): void {
  try {
    for (const store of [sessionStorage, localStorage]) {
      if (seat) store.setItem(SAVED, JSON.stringify(seat));
      else store.removeItem(SAVED);
    }
  } catch {
    // Then a reload loses the room and nothing else does.
  }
}

/**
 * The seat this tab had in this room before it was reloaded, or another tab
 * before it was closed: the invitation opened again has to find its place in
 * the shootout, not begin it anew. Another tab's seat counts only once
 * somebody has joined, so that a room can be tried out in two tabs.
 */
export function savedSeat(key: string): Seat | null {
  const read = (from: 'sessionStorage' | 'localStorage'): Seat | null => {
    try {
      const seat = JSON.parse(globalThis[from].getItem(SAVED) ?? 'null') as Seat | null;
      return seat && isKey(seat.key) && seat.key === key && readNote(seat.mine) && Array.isArray(seat.picks) ? seat : null;
    } catch {
      return null;
    }
  };
  const elsewhere = () => {
    const seat = read('localStorage');
    return seat?.theirs && seat.stamp > Date.now() / 1000 - KEEP_SECONDS ? seat : null;
  };
  return read('sessionStorage') ?? elsewhere();
}

/**
 * What a new note does to the one held. Within a game the lists only grow: a
 * hash that changed after this phone showed its own choice is a cheat, and a
 * note with less in it than the last is an old one.
 */
function against(held: Note | null, note: Note): 'news' | 'old' | 'cheat' {
  if (!held || note.game > held.game) return 'news';
  if (note.game < held.game) return 'old';
  if (held.commits.some((hash, i) => i < note.commits.length && note.commits[i] !== hash)) return 'cheat';
  return note.commits.length < held.commits.length || note.reveals.length < held.reveals.length ? 'old' : 'news';
}

/** Before there is a game; looking for each other; playing; at the end; and for good. */
export type Stage = 'waiting' | 'meeting' | 'playing' | 'over' | 'gone';
export type End = 'left' | 'lost' | 'cheat';

export interface Session {
  readonly stage: Stage;
  readonly kind: Kind | null;
  /** Own first, once both are known. */
  readonly teams: [Team, Team] | null;
  readonly names: [string, string];
  readonly live: LiveMatch | null;
  readonly shootout: ShootoutState | null;
  /** Why it is `over` without a score, or `gone`. */
  readonly end: End | null;
  /** Own first. Null for a game that was cut off. */
  readonly score: [number, number] | null;
  readonly league: { verdict: Verdict | null; table: Table | null };
  /** Whether this side has asked for another, and whether the other has. */
  readonly again: { mine: boolean; theirs: boolean };
  /** Whether the other phone has a choice still to make or to send. */
  readonly pending: boolean;
  /** Whether no relay is of any use. */
  unreachable(): boolean;
  step(dt: number, input: MatchInput): { match: MatchEvent[]; kicks: ShootoutEvent[] };
  rematch(): void;
  leave(): void;
  /** Lets go of the network and says nothing, for a page being left. */
  close(): void;
}

export async function openSession(seat: Seat, changed: () => void, relayHosts?: readonly string[]): Promise<Session> {
  const room: Room = await openRoom(seat.key);
  const host = seat.side === 'host';
  // A choice the page was closed on before it could be sworn to was never made.
  seat.picks.length = Math.min(seat.picks.length, seat.mine.commits.length);
  let stage: Stage = 'waiting';
  let end: End | null = null;
  let relays: Relays | null = null;
  let direct: Direct | null = null;
  let live: LiveMatch | null = null;
  let shootout: ShootoutState | null = null;
  let score: [number, number] | null = null;
  let league: Session['league'] = { verdict: null, table: null };
  let kicks: ShootoutEvent[] = [];
  /** Kicks this phone has put into the count, and whether it is working one out. */
  let landed = 0;
  let resolving = false;
  /** The game whose result this phone has sent in. */
  let sent = -1;
  /** Whether this side has asked for another, which its note says only once `settled` allows it. */
  let wants = false;
  let gone = false;
  let deadline: ReturnType<typeof setTimeout> | undefined;

  const say = () => {
    if (gone) return;
    keepSeat(seat);
    relays?.send(seat.mine);
  };
  const teams = (): [Team, Team] | null => (seat.theirs ? [teamByCode(seat.mine.team), teamByCode(seat.theirs.team)] : null);
  /** The other side's note, when it is about the game being played here. */
  const theirs = (): Note | null => (seat.theirs?.game === seat.mine.game ? seat.theirs : null);

  function stop(why: End, final = true): void {
    if (gone) return;
    end = why;
    stage = final ? 'gone' : 'over';
    if (final) shut(false);
    changed();
  }

  /** Gives the match up, and the line with it, so that neither phone plays on alone and the next game is penalties. */
  function lose(): void {
    stop('lost', false);
    direct?.close();
  }

  function shut(leaving: boolean): void {
    if (gone) return;
    clearTimeout(deadline);
    gone = true;
    direct?.close();
    const goodbye = (sig: string): void => {
      if (leaving) {
        seat.mine = { ...seat.mine, sig, left: true };
        relays?.send(seat.mine);
      }
      relays?.close();
    };
    // A result still being signed goes with the goodbye, or it counts for neither of them.
    const result = leaving && stage === 'over' && !seat.mine.sig ? resultNow() : null;
    if (result) void sign(result).then(goodbye, () => goodbye(''));
    else goodbye(seat.mine.sig);
  }

  /* -- which game, and its beginning -- */

  function connect(): void {
    if (direct || !canConnect()) return;
    direct = openDirect(
      host,
      sdp => {
        seat.mine.sdp = sdp;
        say();
      },
      text => live?.hear(text),
      () => {
        if (host && direct?.isOpen() && stage === 'meeting') settle('match');
        else follow();
        changed();
      }
    );
  }

  /** The host has made up its mind. */
  function settle(kind: Kind): void {
    if (seat.mine.kind) return;
    clearTimeout(deadline);
    seat.mine.kind = kind;
    say();
    begin(kind);
  }

  function begin(kind: Kind): void {
    const pair = teams();
    if (!pair || stage === 'playing' || gone) return;
    stage = 'playing';
    end = null;
    score = null;
    league = { verdict: null, table: league.table };
    kicks = [];
    landed = 0;
    live = null;
    shootout = null;
    if (kind === 'match') {
      live = createLiveMatch(host, pair, text => direct?.send(text), seat.mine.game);
    } else {
      shootout = createShootout();
      shootout.turn = takerOf(0, seat.mine.game) === seat.side ? 0 : 1;
      shootout.timer = DUEL_WINDOW;
      if (seat.picks.length > 0) shootout.phase = 'strike';
    }
    keepSeat(seat);
    changed();
  }

  /** Moves on with whatever is now known of both sides. */
  function follow(): void {
    const them = seat.theirs;
    if (gone || !them) return;
    // Whoever leaves a match drops the line first, so it may already look lost.
    if (them.left && stage === 'playing' && shootout) {
      // He may have seen the end of it before leaving: `resolve` says whether there is one.
      void resolve();
      return;
    }
    if (them.left && (stage !== 'over' || end === 'lost' || wants)) {
      // What he signed on his way out still counts.
      void finish();
      return stop('left');
    }
    if (stage === 'waiting') {
      stage = 'meeting';
      if (host && (seat.mine.kind ?? seat.want) === 'pens') {
        if (seat.mine.kind) begin('pens');
        else settle('pens');
      } else if (host) {
        connect();
        deadline = setTimeout(() => settle('pens'), direct ? DIRECT_MS : 0);
      }
      changed();
    }
    if (!host && ((stage === 'meeting' && theirs()?.kind === 'match' && direct?.isClosed()) || (live && stage === 'playing' && them.ready > seat.mine.game))) {
      // The host plays a match this phone has no line for, or has given up on the one it is still playing.
      return lose();
    }
    if (them.sdp && (host || seat.want === 'match')) {
      connect();
      direct?.hear(them.sdp);
    }
    if (wants && seat.mine.ready <= seat.mine.game && settled(them)) {
      seat.mine.ready = seat.mine.game + 1;
      say();
    }
    if (seat.mine.ready > seat.mine.game && them.ready > seat.mine.game) {
      // The last signature can come with his wish for another: the result is taken up before the game is left.
      void finish();
      nextGame();
    }
    const now = theirs();
    if (!host && stage === 'meeting' && now?.kind) {
      // The guest's end of the line can open a moment after the host's.
      if (now.kind === 'pens' || direct?.isOpen()) begin(now.kind);
    }
    if (stage === 'playing' && shootout) void resolve();
    void finish();
  }

  /**
   * Whether the game played can be left behind. The next one's note takes this
   * one's place on the relays, signature and all, so nobody is ready for it
   * before he holds both. The other side says it is ready without having signed
   * only when it saw no end to the match, and then it never will.
   */
  function settled(them: Note): boolean {
    return !score || !!(seat.mine.sig && theirs()?.sig) || them.ready > seat.mine.game;
  }

  function nextGame(): void {
    // Without a line between them there is nothing to play a match over.
    const kind: Kind = seat.want === 'match' && direct?.isOpen() ? 'match' : 'pens';
    seat.mine = nextNote(seat.mine, seat.mine.game + 1);
    seat.mine.kind = null;
    seat.picks = [];
    // Or a guest waiting for the host's word would be asking for the one after.
    wants = false;
    stage = 'meeting';
    if (host) settle(kind);
    else say();
  }

  /* -- penalties -- */

  async function choose(pick: Pick): Promise<void> {
    seat.picks.push(pick);
    seat.mine.commits.push(await pickHash(pick, seat.side, seat.mine.game, seat.picks.length - 1));
    say();
    await resolve();
  }

  /** Says what was chosen once the other side can no longer change its own, and plays every kick both have shown. */
  async function resolve(): Promise<void> {
    if (resolving || !shootout) return;
    resolving = true;
    try {
      for (;;) {
        const them = theirs();
        if (!them || !shootout || gone) return;
        const { mine, picks } = seat;
        const shown = Math.min(mine.commits.length, them.commits.length);
        if (mine.reveals.length < shown) {
          mine.reveals = picks.slice(0, shown);
          say();
        }
        if (shootout.phase !== 'strike' || !mine.reveals[landed] || !them.reveals[landed]) return;
        const [own, his] = [mine.reveals[landed], them.reveals[landed]];
        if ((await pickHash(his, host ? 'guest' : 'host', mine.game, landed)) !== them.commits[landed]) return stop('cheat');
        const taking = shootout.turn === 0;
        const [taker, keeper] = taking ? [own, his] : [his, own];
        const before = shootout.kicks.at(-1);
        const result = before && landed === MOST_KICKS - 1 ? lastKick(before.result) : await resolveKick(taker, keeper);
        landed++;
        landKick(shootout, taker.zone, keeper.zone, result, kicks);
        changed();
      }
    } finally {
      resolving = false;
      // Nothing more comes from somebody who has left, and what is already here may not be enough.
      const known = Math.min(seat.mine.reveals.length, theirs()?.reveals.length ?? 0);
      if (seat.theirs?.left && stage === 'playing' && shootout && landed >= known && !isDecided(shootout)) stop('left');
    }
  }

  /* -- the end -- */

  function resultNow(): Result | null {
    const them = theirs();
    const at = host ? seat.mine.at : them?.at;
    if (!them || !score || !at) return null;
    const [a, b] = [
      { pub: seat.mine.pub, name: seat.mine.name },
      { pub: them.pub, name: them.name }
    ];
    return {
      id: `${room.name}.${seat.mine.game}`,
      kind: live ? 'match' : 'pens',
      at,
      host: host ? a : b,
      guest: host ? b : a,
      score: host ? score : [score[1], score[0]]
    };
  }

  function finished(mine: number, his: number): void {
    if (stage !== 'playing') return;
    stage = 'over';
    score = [mine, his];
    // Once only: after a reload the signatures are over the time it was given then.
    if (host) seat.mine.at ||= Math.floor(Date.now() / 1000);
    changed();
    void finish();
  }

  /** Signs the result as soon as it is known, and sends it once both have. */
  async function finish(): Promise<void> {
    const result = stage === 'over' ? resultNow() : null;
    const them = theirs();
    if (!result || !them) return;
    const { mine } = seat;
    const { game } = mine;
    if (!mine.sig) {
      const sig = await sign(result);
      if (mine !== seat.mine || mine.sig) return;
      mine.sig = sig;
      say();
      // He may have asked for another while it was being signed.
      follow();
    }
    // By now the next game may be on, whose note has neither.
    if (sent >= game || !them.sig || !(await signedBy(result, them.sig, them.pub)) || sent >= game) return;
    sent = game;
    // Both send it, a little apart, in case one of them has gone.
    if (!host) await new Promise(done => setTimeout(done, 1500));
    const told = await submitResult(result, host ? [mine.sig, them.sig] : [them.sig, mine.sig]);
    if (game !== seat.mine.game) return;
    league = told;
    changed();
  }

  relays = await startRelays(
    room,
    seat.side,
    {
      changed,
      stamped(second) {
        seat.stamp = second;
        if (!gone) keepSeat(seat);
      },
      message(value) {
        const note = readNote(value);
        if (!note || gone) return;
        // Whoever joined first has the seat; the key it signs with stays his.
        if (seat.theirs && seat.theirs.pub !== note.pub) return;
        const is = against(seat.theirs, note);
        if (note.left && seat.theirs && is !== 'news') seat.theirs.left = true;
        else if (is === 'cheat') return stop('cheat');
        else if (is === 'old') return;
        else seat.theirs = note;
        keepSeat(seat);
        follow();
        changed();
      }
    },
    seat.stamp,
    relayHosts
  );
  say();
  // A room taken up again after a reload already knows the other side.
  if (seat.theirs) {
    if ((seat.mine.kind ?? theirs()?.kind) === 'match') {
      // The line went with the page, and what was played over it with the line.
      stage = 'over';
      end = 'lost';
    }
    follow();
  }

  return {
    get stage() {
      return stage;
    },
    get kind() {
      return live ? 'match' : shootout ? 'pens' : seat.mine.kind;
    },
    get teams() {
      return teams();
    },
    get names() {
      return [seat.mine.name, seat.theirs?.name ?? ''] as [string, string];
    },
    get live() {
      return live;
    },
    get shootout() {
      return shootout;
    },
    get end() {
      return end;
    },
    get score() {
      return score;
    },
    get league() {
      return league;
    },
    get again() {
      return { mine: wants || seat.mine.ready > seat.mine.game, theirs: (theirs()?.ready ?? 0) > seat.mine.game };
    },
    get pending() {
      return shootout ? shootout.phase === 'strike' : (live?.silence() ?? 0) > 1.5;
    },
    unreachable: () => relays?.down() ?? false,
    step(dt, input) {
      if (live && (stage === 'playing' || (host && direct?.isOpen()))) {
        // After the end the host goes on saying so, until the guest has heard.
        const match = live.step(dt, input);
        if (stage === 'playing') {
          if (live.over()) finished(...live.state.score);
          else if (direct?.isClosed() || live.silence() > LOST_SECONDS) lose();
        }
        return { match, kicks: [] };
      }
      if (shootout && stage === 'playing') {
        const before = shootout.phase;
        const choice = chooseKick(shootout, dt, input);
        if (choice) void choose(salted(choice));
        if (before === 'result') {
          kicks.push(...tickShootout(shootout, dt, input));
          if ((shootout.phase as string) === 'aim') {
            shootout.timer = DUEL_WINDOW;
            // A reload finds the kicks already chosen and goes through them.
            if (seat.picks.length > landed) {
              shootout.phase = 'strike';
              void resolve();
            }
          }
        }
        const out = kicks;
        kicks = [];
        if (shootout.over) finished(...shootout.score);
        return { match: [], kicks: out };
      }
      return { match: [], kicks: [] };
    },
    rematch() {
      if (stage !== 'over') return;
      if (seat.theirs?.left) return stop('left');
      wants = true;
      follow();
      changed();
    },
    leave() {
      keepSeat(null);
      shut(true);
    },
    close: () => shut(false)
  };
}

