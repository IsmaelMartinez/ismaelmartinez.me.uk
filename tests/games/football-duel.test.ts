/**
 * CALCIO '90 between two phones: a whole match played on the host's phone and
 * watched on the guest's, a shootout neither can cheat at, and the room that
 * finds the friend, falls back to penalties and signs the result, over a relay
 * that lives in this file.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMatch, tickMatch, type MatchEvent, type MatchState } from '../../src/games/football/match';
import * as match from '../../src/games/football/match';
import { attackGoalY } from '../../src/games/football/pitch';
import { DUEL_WINDOW, chooseKick, createShootout, isDecided } from '../../src/games/football/shootout';
import { teamByCode, type Team } from '../../src/games/football/teams';
import { createLiveMatch, mirrored, mirroredEvent } from '../../src/games/football/duel/stream';
import { newNote, nextNote, readNote, type Note } from '../../src/games/football/duel/note';
import { pickHash, resolveKick, salted, takerOf } from '../../src/games/football/duel/penalties';
import * as penalties from '../../src/games/football/duel/penalties';
import * as league from '../../src/games/football/duel/league';
import { ownPub, sign, signedBy } from '../../src/games/football/duel/league';
import { keepSeat, newSeat, openSession, savedSeat, type Seat, type Session } from '../../src/games/football/duel/session';
import { fragment, readInvite } from '../../src/games/football/duel/panel';
import { newKey, openRoom } from '../../src/games/tanks/duel/room';
import { startRelays } from '../../src/games/tanks/duel/relays';
import { POLICIES, type Policy } from './football-policies';
import { seededRandom } from './seeded-random';

const STILL = { x: 0, y: 0, a: false, b: false, c: false };
const pair: [Team, Team] = [teamByCode('ESP'), teamByCode('ITA')];
/** What a person can see of a match. */
const picture = (m: MatchState) => ({
  men: m.players.map(side => side.map(p => [p.x, p.y])),
  ball: [m.ball.x, m.ball.y, m.ball.z],
  owner: m.owner,
  restart: m.restart && [m.restart.kind, m.restart.side],
  goals: [attackGoalY(0, m.swapped), attackGoalY(1, m.swapped)],
  phase: m.phase,
  score: m.score,
  clock: m.clock,
  controlled: [m.controlled, m.guest?.controlled]
});

describe('the other side of a match', () => {
  it('turns a match round and back into itself', () => {
    const m = createMatch({ humans: 2, rng: seededRandom(7), teams: pair });
    const [home, away] = [POLICIES.competent(), POLICIES.competent()];
    for (let i = 0; i < 2400; i++) tickMatch(m, 1 / 60, home(m, 1 / 60), away(mirrored(m), 1 / 60));
    const seen = mirrored(m);
    expect(seen.players[0]).toBe(m.players[1]);
    expect(seen.controlled).toBe(m.guest!.controlled);
    expect(attackGoalY(0, seen.swapped)).toBe(attackGoalY(1, m.swapped));
    expect(mirrored(seen)).toEqual(m);
  });

  it('turns every event with it', () => {
    expect(mirroredEvent({ type: 'end', winner: 0, pendingShootout: false })).toEqual({ type: 'end', winner: 1, pendingShootout: false });
    expect(mirroredEvent({ type: 'end', winner: null, pendingShootout: true })).toEqual({ type: 'end', winner: null, pendingShootout: true });
    expect(mirroredEvent({ type: 'kickoff', side: 0 })).toEqual({ type: 'kickoff', side: 1 });
    expect(mirroredEvent({ type: 'halfTime' })).toEqual({ type: 'halfTime' });
  });
});

describe('a match on two phones', () => {
  /** Two phones with `lose` of all that is said between them lost, played by two people. */
  function playTwo(lose: number, seed: number) {
    vi.spyOn(Math, 'random').mockImplementation(seededRandom(seed));
    const drop = seededRandom(99 + seed);
    const wire: { to: 'host' | 'guest'; text: string; at: number }[] = [];
    let now = 0;
    const lay = (to: 'host' | 'guest') => (text: string) => {
      if (drop() >= lose) wire.push({ to, text, at: now + 2 });
    };
    const host = createLiveMatch(true, pair, lay('guest'), 0, 12);
    const guest = createLiveMatch(false, [pair[1], pair[0]], lay('host'), 0, 12);
    // The scripted players push past the rim of the stick on a diagonal, which no real one can.
    const person = (): Policy => {
      const plays = POLICIES.competent();
      return (m, dt) => {
        const { x, y, ...buttons } = plays(m, dt);
        const reach = Math.max(1, Math.hypot(x, y));
        return { x: x / reach, y: y / reach, ...buttons };
      };
    };
    const [home, away] = [person(), person()];
    const heard: MatchEvent[][] = [[], []];
    let apart = 0;
    /** Ticks of open play; everybody is put back in his place for the first of them, which takes a moment to be heard. */
    let open = 0;
    for (; now < 9000 && !(host.over() && guest.over()); now++) {
      heard[0].push(...host.step(1 / 60, home(host.state, 1 / 60)));
      heard[1].push(...guest.step(1 / 60, away(guest.state, 1 / 60)));
      for (const said of wire.filter(w => w.at <= now)) (said.to === 'host' ? host : guest).hear(said.text);
      wire.splice(0, wire.length, ...wire.filter(w => w.at > now));
      open = host.state.phase === 'play' ? open + 1 : 0;
      if (open < 15) continue;
      const [a, b] = [host.state.players[1], guest.state.players[0]];
      apart = Math.max(apart, ...a.map((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y)));
    }
    heard[1].push(...guest.step(1 / 60, STILL));
    vi.restoreAllMocks();
    return { host, guest, heard, now, apart };
  }

  it.each([1, 4, 9, 14])('is the same match on both, from kick-off to the whistle, with a fifth of it lost (%i)', seed => {
    const { host, guest, heard, now, apart } = playTwo(0.2, seed);
    expect(now).toBeLessThan(9000);
    expect(guest.state.score).toEqual([host.state.score[1], host.state.score[0]]);
    expect(guest.state.clock).toBe(host.state.clock);
    // Its own man never stands far from where the host has him: 30.5 at the most over sixty seeds.
    expect(apart).toBeLessThan(33);
    const goals = (events: MatchEvent[], side: number) => events.filter(e => e.type === 'goal' && e.side === side).length;
    expect(goals(heard[1], 0)).toBe(goals(heard[0], 1));
    expect(heard[1].filter(e => e.type === 'kickoff').length).toBe(heard[0].filter(e => e.type === 'kickoff').length);
    expect(heard[1].filter(e => e.type === 'end')).toHaveLength(1);
  });

  it('turns round at half-time the same way on both', () => {
    const m = createMatch({ humans: 2, halfSeconds: 1 });
    const step = (of: MatchState) => tickMatch(of, 1 / 60, STILL, STILL);
    for (let i = 0; i < 9000 && m.phase !== 'halfTime'; i++) step(m);
    expect(m.phase).toBe('halfTime');
    const theirs = mirrored(structuredClone({ ...m, rng: null }) as unknown as MatchState);
    for (let i = 0; i < 9000 && m.half === 0; i++) {
      step(m);
      step(theirs);
    }
    expect([m.half, m.swapped, m.kickoffSide]).toEqual([1, true, 1]);
    expect([theirs.half, theirs.swapped, theirs.kickoffSide]).toEqual([1, false, 0]);
    expect(theirs.players).toEqual([m.players[1], m.players[0]]);
  });

  it('waits for a phone that goes quiet, and counts how long it has', () => {
    const host = createLiveMatch(true, pair, () => {});
    host.hear(JSON.stringify({ g: 0, n: 1, i: STILL }));
    for (let i = 0; i < 300; i++) host.step(1 / 60, STILL);
    const { clock, phase } = host.state;
    for (let i = 0; i < 300; i++) host.step(1 / 60, STILL);
    expect([host.state.clock, host.state.phase]).toEqual([clock, phase]);
    expect(host.silence()).toBeCloseTo(10);
  });

  it('believes nothing that is not a frame', () => {
    let last = '';
    const host = createLiveMatch(true, pair, text => (last = text));
    const guest = createLiveMatch(false, [pair[1], pair[0]], () => {});
    host.hear(JSON.stringify({ g: 0, n: 1, i: STILL }));
    for (let i = 0; i < 4; i++) host.step(1 / 60, STILL);
    const good = JSON.parse(last);
    const before = picture(guest.state);
    for (const bad of ['', '[]', 'null', '{"n":9}', JSON.stringify({ ...good, m: { ...good.m, ball: { x: null } } }),
      JSON.stringify({ ...good, m: { ...good.m, players: [[], []] } }), JSON.stringify({ ...good, i: { ...STILL, x: 50 } }),
      // What may be null is not anything else instead, and a side or a man is one there is.
      ...[
        { owner: {} }, { owner: { side: 2, idx: 1 } }, { owner: { side: 0, idx: 40 } }, { restart: {} }, { assist: 1 }, { kickGrace: { side: 0 } }, { winGrace: [] },
        { queued: {} }, { passStick: {} }, { guest: null }, { controlled: 7 }, { passTarget: 9 }, { lastKicker: [1, 12] }, { phase: 'tea' }, { half: 3 },
        { winner: {} }, { passInFlight: {} }, { cpuPlan: {} }, { goals: [null] }, { markers: [{}] },
        { keepers: good.m.keepers.map((k: object) => ({ ...k, dive: {} })) }, { players: good.m.players.map((side: object[]) => [...side, side[0]]) }
      ].map(wrong => JSON.stringify({ ...good, m: { ...good.m, ...wrong } }))]) {
      guest.hear(bad);
    }
    expect(picture(guest.state)).toEqual(before);
    expect(guest.silence()).toBe(0);
    guest.step(1 / 60, STILL);
    expect(guest.silence()).toBeGreaterThan(0);
    guest.hear(JSON.stringify({ ...good, e: [null, [1, null], [2, { type: 'goal', side: 0 }], [3, { type: 'toString' }], [4, { type: 'post', side: 1 }]] }));
    expect(guest.silence()).toBe(0);
    expect(guest.step(1 / 60, STILL)).toEqual([{ type: 'post', side: 0 }]);
  });

  it('hears of a corner from the moment it is given, and never of one with nowhere to aim', () => {
    let last = '';
    const host = createLiveMatch(true, pair, text => (last = text));
    const guest = createLiveMatch(false, [pair[1], pair[0]], () => {});
    const both = () => {
      host.step(1 / 60, STILL);
      last = '';
      host.hear(JSON.stringify({ g: 0, n: ++said, i: STILL }));
      host.step(1 / 60, STILL);
    };
    let said = 0;
    for (let i = 0; i < 200 && host.state.phase !== 'play'; i++) both();
    // The home side puts it out over its own line, so the corner is the guest's.
    const m = host.state;
    Object.assign(m, { owner: null, lastTouch: 0, passInFlight: null });
    Object.assign(m.ball, { x: 60, y: attackGoalY(1, m.swapped) + Math.sign(attackGoalY(1, m.swapped) - 200) * 12, z: 0, vx: 0, vy: 0, vz: 0 });
    const phases = new Set<string>();
    for (let i = 0; i < 90; i++) {
      both();
      if (!last || m.restart?.kind !== 'corner') continue;
      guest.step(1 / 60, STILL);
      guest.hear(last);
      expect(guest.silence(), m.phase).toBe(0);
      phases.add(m.phase);
    }
    expect([...phases]).toEqual(['restart', 'play']);
    expect(guest.state.markers).toHaveLength(3);
    const bad = JSON.parse(last);
    for (const markers of [[], bad.m.markers.slice(1)]) {
      guest.step(1 / 60, STILL);
      guest.hear(JSON.stringify({ ...bad, n: bad.n + 100, m: { ...bad.m, markers } }));
      expect(guest.silence()).toBeGreaterThan(0);
    }
  });

  it('gets over a match that no phone could have sent', () => {
    let last = '';
    const host = createLiveMatch(true, pair, text => (last = text));
    const guest = createLiveMatch(false, [pair[1], pair[0]], () => {});
    host.hear(JSON.stringify({ g: 0, n: 1, i: STILL }));
    for (let i = 0; i < 60; i++) host.step(1 / 60, STILL);
    guest.hear(last);
    guest.step(1 / 60, STILL);
    const guess = vi.spyOn(match, 'tickMatch').mockImplementation(() => {
      throw new TypeError('no such man');
    });
    expect(guest.step(1 / 60, STILL)).toEqual([]);
    expect(guess).toHaveBeenCalled();
    guess.mockRestore();
    host.step(1 / 60, STILL);
    host.step(1 / 60, STILL);
    guest.hear(last);
    expect(guest.silence()).toBe(0);
  });

  it('hears nothing of the last game in this one', () => {
    let last = '';
    const old = createLiveMatch(true, pair, text => (last = text), 3);
    for (let i = 0; i < 40; i++) old.step(1 / 60, STILL);
    const guest = createLiveMatch(false, [pair[1], pair[0]], () => {}, 4);
    const host = createLiveMatch(true, pair, () => {}, 4);
    guest.step(1 / 60, STILL);
    host.step(1 / 60, STILL);
    guest.hear(last);
    host.hear(JSON.stringify({ g: 3, n: 5000, i: STILL }));
    expect([guest.silence(), host.silence()]).toEqual([1 / 60, 1 / 60]);
    host.hear(JSON.stringify({ g: 4, n: 1, i: STILL }));
    expect(host.silence()).toBe(0);
  });

  it('keeps one match for the picture from the first frame to the last', () => {
    let last = '';
    const host = createLiveMatch(true, pair, text => (last = text));
    const guest = createLiveMatch(false, [pair[1], pair[0]], () => {});
    const { state } = guest;
    host.hear(JSON.stringify({ g: 0, n: 1, i: STILL }));
    for (let i = 0; i < 60; i++) {
      host.step(1 / 60, { ...STILL, x: 1 });
      guest.hear(last);
    }
    expect(guest.state).toBe(state);
    expect(state.phaseTimer).toBe(host.state.phaseTimer);
    expect(state.players[1]).toEqual(host.state.players[0]);
  });
});

describe('penalties on two phones', () => {
  it('rolls the same dice on both, and other dice for other salts', async () => {
    const [taker, keeper] = [salted({ zone: 1, power: 0.8 }), salted({ zone: 1, power: 0 })];
    expect(await resolveKick(taker, keeper)).toBe(await resolveKick({ ...taker }, { ...keeper }));
    const seen = new Set<string>();
    for (let i = 0; i < 80; i++) seen.add(await resolveKick(salted({ zone: 1, power: 0.8 }), keeper));
    expect(seen.size).toBeGreaterThan(1);
  });

  it('says nothing of a choice in its hash', async () => {
    const choice = { zone: 2, power: 0.5 };
    expect(await pickHash(salted(choice), 'host', 0, 0)).not.toBe(await pickHash(salted(choice), 'host', 0, 0));
  });

  it('swears to a choice for one side, one game and one kick', async () => {
    const pick = salted({ zone: 2, power: 0.5 });
    const all = [pickHash(pick, 'host', 0, 0), pickHash(pick, 'guest', 0, 0), pickHash(pick, 'host', 1, 0), pickHash(pick, 'host', 0, 1)];
    expect(new Set(await Promise.all(all)).size).toBe(4);
  });

  it('takes turns, and takes turns at going first', () => {
    expect([0, 1, 2].map(kick => takerOf(kick, 0))).toEqual(['host', 'guest', 'host']);
    expect(takerOf(0, 1)).toBe('guest');
  });

  it('chooses for whoever cannot make up his mind', () => {
    const s = createShootout();
    s.timer = DUEL_WINDOW;
    let ticks = 0;
    let choice = null;
    while (!choice && ticks < 2000) {
      choice = chooseKick(s, 1 / 60, STILL);
      ticks++;
    }
    expect(choice?.zone).toBe(2);
    expect(ticks / 60).toBeCloseTo(DUEL_WINDOW, 0);
    expect(s.phase).toBe('strike');
  });
});

describe('what comes in off the network', () => {
  const note = newNote('ESP', 'ISM', 'a'.repeat(64));

  it('reads its own notes', () => {
    expect(readNote(JSON.parse(JSON.stringify(note)))).toEqual(note);
    expect(nextNote({ ...note, sig: 'x', commits: ['y'] }, 3)).toMatchObject({ game: 3, ready: 3, sig: '', commits: [], team: 'ESP' });
  });

  it.each([
    ['nothing', null], ['no such side', { ...note, team: 'ZZZ' }], ['markup for a name', { ...note, name: '<b>' }],
    ['a short key', { ...note, pub: 'ab' }], ['an unknown game', { ...note, kind: 'chess' }], ['a choice never sworn to', { ...note, reveals: [salted({ zone: 1, power: 1 })] }],
    ['a corner that is not there', { ...note, commits: ['a'.repeat(64)], reveals: [{ ...salted({ zone: 1, power: 1 }), zone: 9 }] }],
    ['more kicks than there are', { ...note, commits: Array(200).fill('a'.repeat(64)) }], ['a book', { ...note, sdp: 'x'.repeat(20_000) }]
  ])('turns away %s', (_, bad) => expect(readNote(bad)).toBeNull());

  it('reads an invitation and nothing else', () => {
    const key = newKey();
    expect(readInvite(fragment(key, 'pens'))).toEqual({ key, kind: 'pens' });
    for (const bad of ['', '#duel=' + key + '.hills', '#calcio=' + key, '#calcio=xyz.match']) expect(readInvite(bad)).toBeNull();
  });
});

/* -- the room -- */

/** The relay: keeps the newest event of each key and tells whoever asked for it. */
const relay = { kept: new Map<string, { pubkey: string; created_at: number }>(), open: new Set<FakeSocket>() };
class FakeSocket {
  static OPEN = 1;
  readyState = 0;
  wants = '';
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  onclose?: () => void;
  constructor() {
    relay.open.add(this);
    setTimeout(() => {
      this.readyState = 1;
      this.onopen?.();
    }, 1);
  }
  tell = (event: unknown) => setTimeout(() => this.onmessage?.({ data: JSON.stringify(['EVENT', 'duel', event]) }), 1);
  send(text: string) {
    const [what, second, filter] = JSON.parse(text);
    if (what === 'REQ') {
      this.wants = filter.authors[0];
      if (relay.kept.has(this.wants)) this.tell(relay.kept.get(this.wants));
    } else {
      relay.kept.set(second.pubkey, second);
      for (const other of relay.open) if (other.wants === second.pubkey) other.tell(second);
    }
  }
  close() {
    relay.open.delete(this);
    this.readyState = 3;
  }
}

/** Two halves of a direct connection that opens as soon as each has heard the other. */
const lines: FakePeer[] = [];
class FakePeer {
  iceGatheringState = 'complete';
  connectionState = 'new';
  localDescription: { sdp: string } | null = null;
  other: FakePeer | null = null;
  channel = {
    readyState: 'connecting', bufferedAmount: 0,
    onopen: () => {}, onclose: () => {}, onmessage: (_: { data: string }) => {},
    send: (text: string) => void setTimeout(() => this.other?.channel.onmessage({ data: text }), 1)
  };
  constructor() {
    lines.push(this);
  }
  createDataChannel = () => this.channel;
  createOffer = async () => ({ sdp: `line-${lines.indexOf(this)}` });
  createAnswer = this.createOffer;
  setLocalDescription = async (d: { sdp: string }) => void (this.localDescription = d);
  setRemoteDescription = async ({ type, sdp }: { type: string; sdp: string }) => {
    this.other = lines[Number(sdp.split('-')[1])];
    if (type !== 'answer') return;
    for (const end of [this, this.other]) {
      end.channel.readyState = 'open';
      end.channel.onopen();
    }
  };
  close() {
    if (this.channel.readyState === 'closed') return;
    this.channel.readyState = 'closed';
    if (this.other) {
      this.other.connectionState = 'failed';
      this.other.channel.readyState = 'closed';
      this.other.channel.onclose();
    }
  }
}

const store = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
};

describe('a room for two', () => {
  const sessions: Session[] = [];
  beforeEach(() => {
    relay.kept.clear();
    relay.open.clear();
    lines.length = 0;
    const deaf = { addEventListener() {}, removeEventListener() {}, hidden: false };
    vi.stubGlobal('document', deaf);
    vi.stubGlobal('window', deaf);
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.stubGlobal('sessionStorage', store());
    vi.stubGlobal('localStorage', store());
  });
  afterEach(() => {
    vi.restoreAllMocks();
    for (const s of sessions.splice(0)) s.close();
    vi.unstubAllGlobals();
  });

  const enter = async (seat: Seat) => {
    const s = await openSession(seat, () => {}, ['wss://here']);
    sessions.push(s);
    return s;
  };
  const until = (what: () => unknown, message: string) => vi.waitFor(() => expect(what(), message).toBeTruthy(), { timeout: 8000, interval: 5 });
  async function room(want: 'match' | 'pens') {
    const seats = [newSeat('host', want, 'ESP', 'ISM'), newSeat('guest', want, 'ITA', 'ANA')];
    seats[1].key = seats[0].key;
    const host = await enter(seats[0]);
    const guest = await enter(seats[1]);
    await until(() => host.stage === 'playing' && guest.stage === 'playing', 'both are playing');
    return { host, guest, seats };
  }
  /** Both keep choosing until one has won. */
  async function shootItOut(...both: Session[]) {
    let tick = 0;
    await until(() => {
      tick++;
      // Two hundred ticks of thinking a turn pass in no time here.
      for (let i = 0; i < 40; i++) both.forEach((s, at) => s.step(1 / 60, { ...STILL, x: ((tick * (at + 3)) % 5) / 2 - 1, a: i % 20 < 12 }));
      return both.every(s => s.stage === 'over');
    }, 'the shootout is over');
  }

  it('plays penalties to the end, says the same on both phones, signs it, and plays again', async () => {
    const { host, guest, seats } = await room('pens');
    expect([host.kind, guest.kind]).toEqual(['pens', 'pens']);
    expect(host.names).toEqual(['ISM', 'ANA']);
    expect(guest.teams?.map(t => t.code)).toEqual(['ITA', 'ESP']);
    expect(host.shootout!.turn).not.toBe(guest.shootout!.turn);
    await shootItOut(host, guest);
    expect(guest.score).toEqual([host.score![1], host.score![0]]);
    expect(host.score![0]).not.toBe(host.score![1]);
    await until(() => host.league.verdict && guest.league.verdict, 'both have both signatures');
    expect(host.league.verdict, 'not the real site').toBe('practice');
    expect(seats[0].theirs!.sig).toBe(seats[1].mine.sig);

    host.rematch();
    await until(() => guest.again.theirs, 'the other phone is asked');
    expect(guest.stage).toBe('over');
    guest.rematch();
    await until(() => host.stage === 'playing' && guest.stage === 'playing', 'another is on');
    expect(host.shootout!.score).toEqual([0, 0]);
    expect(host.shootout!.turn, 'the other one goes first').toBe(1);
  });

  it.each(['saved', 'scored'] as const)('has a winner even when every kick is %s', async all => {
    vi.spyOn(penalties, 'resolveKick').mockResolvedValue(all);
    const { host, guest } = await room('pens');
    const kicks = () => host.shootout!.kicks.length;
    await shootItOut(host, guest);
    expect(kicks()).toBe(80);
    expect(Math.abs(host.score![0] - host.score![1])).toBe(1);
    expect(guest.score).toEqual([host.score![1], host.score![0]]);
    await until(() => host.league.verdict && guest.league.verdict, 'signed by both');
  }, 20_000);

  it('sends the result in though both want another at once', async () => {
    const { host, guest, seats } = await room('pens');
    const sent = vi.spyOn(league, 'submitResult');
    let tick = 0;
    await until(() => {
      tick++;
      for (let i = 0; i < 40; i++) {
        [host, guest].forEach((s, at) => {
          s.step(1 / 60, { ...STILL, x: ((tick * (at + 3)) % 5) / 2 - 1, a: i % 20 < 12 });
          // In the very tick it ends, with nothing signed.
          if (s.stage === 'over' && !s.again.mine) {
            s.rematch();
            expect(s.again.mine).toBe(true);
          }
        });
      }
      return seats.every(s => s.mine.game === 1);
    }, 'the next game is on');
    await until(() => sent.mock.calls.length === 2, 'both send the last one');
    for (const [result, sigs] of sent.mock.calls) {
      expect(result.id.endsWith('.0')).toBe(true);
      expect(await signedBy(result, sigs[0], result.host.pub)).toBe(true);
      expect(await signedBy(result, sigs[1], result.guest.pub)).toBe(true);
    }
  });

  it('asks for one more game at a time', async () => {
    vi.stubGlobal('RTCPeerConnection', FakePeer);
    const { host, guest, seats } = await room('match');
    lines[0].close();
    await until(() => {
      [host, guest].forEach(s => s.step(1 / 60, STILL));
      return host.stage === 'over' && guest.stage === 'over';
    }, 'the line is lost');
    host.rematch();
    await until(() => guest.again.theirs, 'the guest is asked');
    guest.rematch();
    await until(() => host.stage === 'playing' && guest.stage === 'playing', 'they carry on');
    expect(seats.map(s => [s.mine.game, s.mine.ready])).toEqual([[1, 1], [1, 1]]);
    expect([host.again, guest.again]).toEqual(Array(2).fill({ mine: false, theirs: false }));
  });

  it('says so when the friend leaves instead of playing another', async () => {
    const { host, guest } = await room('pens');
    await shootItOut(host, guest);
    await until(() => host.league.verdict && guest.league.verdict, 'signed by both');
    host.rematch();
    guest.leave();
    await until(() => host.stage === 'gone', 'the host is told');
    expect(host.end).toBe('left');
  });

  it('sends the result in when the last signature brings the wish for another with it', async () => {
    const { host, guest, seats } = await room('pens');
    const sent = vi.spyOn(league, 'submitResult');
    // Nobody signs until both have seen the end, and from then on the host hears nothing.
    let pen = () => {};
    const ready = new Promise<void>(done => (pen = done));
    const really = league.sign;
    vi.spyOn(league, 'sign').mockImplementation(async result => {
      await ready;
      return really(result);
    });
    const [ear] = relay.open;
    const { tell } = ear;
    await shootItOut(host, guest);
    ear.tell = () => setTimeout(() => {}, 0);
    pen();
    host.rematch();
    await until(() => seats[0].mine.sig && seats[1].mine.sig && seats[1].theirs?.sig, 'both have signed');
    guest.rematch();
    await until(() => seats[1].mine.ready === 1, 'the guest is ready');
    expect([seats[0].mine.game, seats[0].theirs!.sig]).toEqual([0, '']);
    await until(() => sent.mock.calls.length === 1, 'the guest has sent it');
    ear.tell = tell;
    tell(relay.kept.get(ear.wants)!);
    await until(() => seats[0].mine.game === 1, 'the next game is on');
    await until(() => sent.mock.calls.length === 2, 'the host sends it as well');
    expect(sent.mock.calls[1]).toEqual(sent.mock.calls[0]);
  });

  it('does not take a button still held from the last kick for a new one', async () => {
    const { host, guest } = await room('pens');
    const down = { ...STILL, a: true };
    const both = [host, guest];
    await until(() => {
      // The keeper dives on a press and the taker shoots as he lets go, and both hold it ever after.
      for (let i = 0; i < 20; i++) both.forEach(s => s.step(1 / 60, s.shootout!.kicks.length === 0 && i % 20 < 6 ? STILL : down));
      return both.every(s => s.shootout!.kicks.length === 1 && s.shootout!.phase === 'aim');
    }, 'the second kick');
    for (let i = 0; i < 60; i++) both.forEach(s => s.step(1 / 60, down));
    expect(both.map(s => [s.shootout!.phase, s.shootout!.charge])).toEqual([['aim', 0], ['aim', 0]]);
  });

  it('falls back to penalties when the phones cannot reach each other', async () => {
    const { host, guest } = await room('match');
    expect([host.kind, guest.kind]).toEqual(['pens', 'pens']);
  });

  it('plays a match when they can, and gives it up when the line is lost', async () => {
    vi.stubGlobal('RTCPeerConnection', FakePeer);
    const { host, guest } = await room('match');
    expect([host.kind, guest.kind]).toEqual(['match', 'match']);
    await until(() => {
      host.step(1 / 60, STILL);
      guest.step(1 / 60, STILL);
      return guest.live!.state.clock > 1;
    }, 'the guest sees the clock run');
    lines[0].close();
    await until(() => {
      guest.step(1 / 60, STILL);
      host.step(1 / 60, STILL);
      return guest.stage === 'over' && host.stage === 'over';
    }, 'both have noticed');
    expect([host.end, host.score, guest.score]).toEqual(['lost', null, null]);
    host.rematch();
    guest.rematch();
    await until(() => host.stage === 'playing' && guest.stage === 'playing', 'they carry on');
    expect([host.kind, guest.kind]).toEqual(['pens', 'pens']);
  });

  it('finds its place again after a reload in the middle of a shootout', async () => {
    const { host, guest, seats } = await room('pens');
    let turns = 0;
    await until(() => {
      turns++;
      for (let i = 0; i < 40; i++) [host, guest].forEach(s => s.step(1 / 60, { ...STILL, x: (turns % 5) / 2 - 1, a: i % 20 < 12 }));
      return host.shootout!.kicks.length >= 3 && guest.shootout!.kicks.length >= 3;
    }, 'three kicks have been taken');
    const before = guest.shootout!.kicks.slice(0, 3);
    guest.close();
    const again = await enter(JSON.parse(JSON.stringify(seats[1])) as Seat);
    await shootItOut(host, again);
    expect(again.shootout!.kicks.slice(0, 3)).toEqual(before);
    expect(again.score).toEqual([host.score![1], host.score![0]]);
  });

  it('does not take up a match again that was lost with the page', async () => {
    const seat = newSeat('guest', 'match', 'ITA', 'ANA');
    seat.theirs = { ...newNote('ESP', 'ISM', ownPub()), kind: 'match' };
    const s = await enter(seat);
    expect([s.stage, s.end]).toEqual(['over', 'lost']);
  });

  it('waits for the host after a reload between a lost match and the next game', async () => {
    const seat = newSeat('guest', 'match', 'ITA', 'ANA');
    seat.theirs = { ...newNote('ESP', 'ISM', ownPub()), kind: 'match' };
    seat.mine = nextNote(seat.mine, 1);
    const s = await enter(seat);
    expect([s.stage, s.end]).toEqual(['meeting', null]);
  });

  it('plays out a shootout that was decided before the friend left', async () => {
    const { host, guest, seats } = await room('pens');
    const sent = vi.spyOn(league, 'submitResult');
    let tick = 0;
    const play = (s: Session, at: number, i: number) => s.step(1 / 60, { ...STILL, x: ((tick * (at + 3)) % 5) / 2 - 1, a: i % 20 < 12 });
    // The guest's page sleeps whenever its own part in a kick is done, so it is never past one the host has seen.
    await until(() => {
      tick++;
      for (let i = 0; i < 40; i++) {
        play(host, 0, i);
        if (host.stage !== 'over' && !(guest.shootout!.phase === 'result' && isDecided(guest.shootout!))) play(guest, 1, i);
      }
      return host.stage === 'over';
    }, 'the host has seen the end');
    expect(guest.stage).toBe('playing');
    await until(() => seats[1].theirs?.sig, 'the host has signed');
    host.leave();
    await until(() => seats[1].theirs?.left, 'the guest hears of it');
    await until(() => {
      play(guest, 1, 0);
      return guest.stage !== 'playing';
    }, 'the guest wakes');
    expect(guest.stage).toBe('over');
    expect(guest.score).toEqual([host.score![1], host.score![0]]);
    await until(() => sent.mock.calls.length === 1, 'the result is sent in all the same');
  });

  it('signs the result of a game that is left the moment it ends', async () => {
    const { host, guest, seats } = await room('pens');
    const sent = vi.spyOn(league, 'submitResult');
    let pen = () => {};
    const ready = new Promise<void>(done => (pen = done));
    const really = league.sign;
    vi.spyOn(league, 'sign').mockImplementation(async result => {
      await ready;
      return really(result);
    });
    await shootItOut(host, guest);
    host.leave();
    pen();
    await until(() => seats[1].theirs?.left, 'the guest hears of it');
    expect(seats[1].theirs!.sig).not.toBe('');
    await until(() => sent.mock.calls.length > 0, 'the result is sent in');
  });

  it('stops when the friend leaves in the middle of a shootout', async () => {
    const { host, guest } = await room('pens');
    guest.leave();
    await until(() => host.stage === 'gone', 'the host is told');
    expect(host.end).toBe('left');
  });

  it('asks again for a choice the page was closed on before it was sworn to', async () => {
    const { host, guest, seats } = await room('pens');
    guest.close();
    const seat = JSON.parse(JSON.stringify(seats[1])) as Seat;
    seat.picks.push(salted({ zone: 1, power: 0.5 }));
    await shootItOut(host, await enter(seat));
  });

  it('stops at a kick that was changed after it was sworn to', async () => {
    const { host, guest, seats } = await room('pens');
    // The guest shows a corner other than the one it sent the hash of.
    await until(() => {
      host.step(1 / 60, { ...STILL, a: Math.random() < 0.5 });
      if (seats[1].mine.commits.length < 1) guest.step(1 / 60, { ...STILL, a: Math.random() < 0.5 });
      if (seats[1].picks[0]) seats[1].picks[0] = { ...seats[1].picks[0], zone: 4, power: 0.123 };
      return host.stage === 'gone';
    }, 'the host has stopped');
    expect(host.end).toBe('cheat');
  });

  /** Someone on the guest's side of the room with code of his own: he sends what he likes. */
  async function stranger(answer: (host: Note, mine: Note) => Promise<Partial<Note> | null>) {
    const seat = newSeat('host', 'pens', 'ESP', 'ISM');
    const mine = { ...newNote('ITA', 'BAD', 'c'.repeat(64)) };
    const opened = await openRoom(seat.key);
    let busy = false;
    const relays = await startRelays(opened, 'guest', {
      changed() {}, stamped() {},
      async message(value) {
        const host = readNote(value);
        if (!host || busy) return;
        busy = true;
        const next = await answer(host, mine);
        busy = false;
        if (next) relays.send(Object.assign(mine, next));
      }
    }, 0, ['wss://here']);
    sessions.push({ close: () => relays.close() } as Session);
    const host = await enter(seat);
    relays.send(mine);
    const ends = () => until(() => {
      for (let i = 0; i < 40; i++) host.step(1 / 60, { ...STILL, a: i % 20 < 12 });
      return host.stage === 'gone' || host.shootout?.over || host.shootout!.kicks.length > 2;
    }, 'something came of it');
    await until(() => host.stage === 'playing', 'the host plays');
    return { host, ends };
  }

  it('stops at a hash that is changed once the other choice has been seen', async () => {
    const { host, ends } = await stranger(async (his, mine) => {
      const shown = his.reveals.at(-1);
      const kick = his.commits.length - 1;
      if (kick >= 0 && his.reveals.length <= kick && mine.commits.length <= kick) return { commits: [...mine.commits, 'd'.repeat(64)] };
      if (!shown || mine.reveals.length >= his.reveals.length) return null;
      const pick = salted({ zone: shown.zone, power: 0 });
      return { commits: [...mine.commits.slice(0, kick), await pickHash(pick, 'guest', 0, kick)], reveals: [...mine.reveals, pick] };
    });
    await ends();
    expect([host.stage, host.end]).toEqual(['gone', 'cheat']);
  });

  it("stops at the host's own hash sent back to it", async () => {
    const { host, ends } = await stranger(async his => (his.commits.length ? { commits: his.commits, reveals: his.reveals } : null));
    await ends();
    expect([host.stage, host.end]).toEqual(['gone', 'cheat']);
  });

  it('finds its place when the invitation is opened again in another tab', async () => {
    const { host, guest, seats } = await room('pens');
    await until(() => {
      for (let i = 0; i < 40; i++) [host, guest].forEach(s => s.step(1 / 60, { ...STILL, a: i % 20 < 12 }));
      return guest.shootout!.kicks.length >= 2;
    }, 'two kicks have been taken');
    const { kicks } = guest.shootout!;
    guest.close();
    keepSeat(seats[1]);
    vi.stubGlobal('sessionStorage', store());
    const seat = savedSeat(seats[1].key);
    expect(seat?.side).toBe('guest');
    const again = await enter(seat!);
    await shootItOut(host, again);
    expect(again.shootout!.kicks.slice(0, 2)).toEqual(kicks.slice(0, 2));
    expect(again.score).toEqual([host.score![1], host.score![0]]);
  });

  it('lets a room be tried in two tabs, until somebody has joined', () => {
    const seat = newSeat('host', 'pens', 'ESP', 'ISM');
    keepSeat(seat);
    expect(savedSeat(seat.key)?.side).toBe('host');
    vi.stubGlobal('sessionStorage', store());
    expect(savedSeat(seat.key)).toBeNull();
    keepSeat({ ...seat, theirs: seat.mine, stamp: Date.now() / 1000 - 2 * 86400 });
    vi.stubGlobal('sessionStorage', store());
    expect(savedSeat(seat.key), 'from the day before yesterday').toBeNull();
  });

  it('still knows the result as signed after the host reloads', async () => {
    const { host, guest, seats } = await room('pens');
    await shootItOut(host, guest);
    await until(() => host.league.verdict && guest.league.verdict, 'signed by both');
    host.close();
    const at = seats[0].mine.at;
    const clock = vi.spyOn(Date, 'now').mockReturnValue((at + 100) * 1000);
    const again = await enter(JSON.parse(JSON.stringify(seats[0])) as Seat);
    await until(() => {
      again.step(1 / 60, STILL);
      for (let i = 0; i < 60; i++) again.step(1 / 60, STILL);
      return again.league.verdict;
    }, 'the reloaded host has the verdict');
    clock.mockRestore();
  });

  it('gives a match up on both phones when one of them went quiet for too long', async () => {
    vi.stubGlobal('RTCPeerConnection', FakePeer);
    const { host, guest } = await room('match');
    for (let i = 0; i < 60 * 13; i++) host.step(1 / 60, STILL);
    expect([host.stage, host.end]).toEqual(['over', 'lost']);
    await until(() => {
      guest.step(1 / 60, STILL);
      return guest.stage === 'over';
    }, 'the guest does not play on alone');
    expect(guest.end).toBe('lost');
    guest.rematch();
    host.rematch();
    await until(() => host.stage === 'playing' && guest.stage === 'playing', 'they carry on');
    expect([host.kind, guest.kind]).toEqual(['pens', 'pens']);
  });

  it.each(['pens', 'match'] as const)('says so when the friend leaves (%s)', async kind => {
    vi.stubGlobal('RTCPeerConnection', FakePeer);
    const { host, guest } = await room(kind);
    expect(host.kind).toBe(kind);
    guest.leave();
    // The line is seen to have gone before the word arrives.
    host.step(1 / 60, STILL);
    await until(() => host.stage === 'gone', 'the host has heard');
    expect(host.end).toBe('left');
  });
});

describe('a signed result', () => {
  it('holds for its own player and its own score only', async () => {
    const me = { pub: ownPub(), name: 'ISM' };
    const result = { id: `${'a'.repeat(32)}.0`, kind: 'pens' as const, at: 1, host: me, guest: { pub: 'b'.repeat(64), name: 'ANA' }, score: [3, 2] as [number, number] };
    const sig = await sign(result);
    expect(await signedBy(result, sig, me.pub)).toBe(true);
    expect(await signedBy({ ...result, score: [5, 2] }, sig, me.pub)).toBe(false);
    expect(await signedBy(result, sig, result.guest.pub)).toBe(false);
    expect(await signedBy(result, 'zz', me.pub)).toBe(false);
  });
});
