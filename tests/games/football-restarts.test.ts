import { describe, expect, it } from 'vitest';
import { ASSIST_WINDOW, DEFENCE_SET, NEUTRAL_INPUT, TRAP_Z, createMatch, padOf, shoot, throwTarget, tickMatch, type MatchInput, type MatchState } from '../../src/games/football/match';
import { CENTRE_X, CENTRE_Y, PITCH_L, PITCH_W, attackGoalY, dist, type Side } from '../../src/games/football/pitch';
import { RESTART_GAP, cornerMarkers, pickedMarker } from '../../src/games/football/setpieces';
import { competent } from './football-policies';
import { seededRandom } from './seeded-random';

const DT = 1 / 60;

/** A match with the ball just gone out at (x, y) off `last`, run on until it can be played. */
function restartAt(x: number, y: number, last: Side, humans: 1 | 2 = 1): MatchState {
  const m = createMatch({ rng: seededRandom(21), difficulty: 0.45, humans });
  for (let i = 0; i < 200; i++) tickMatch(m, DT);
  m.phase = 'play';
  m.owner = null;
  m.restart = null;
  Object.assign(m.ball, { x, y, z: 0, vx: 0, vy: 0, vz: 0 });
  m.lastTouch = last;
  tickMatch(m, DT);
  for (let i = 0; i < 200 && m.phase !== 'play'; i++) tickMatch(m, DT);
  return m;
}

const press = (over: Partial<MatchInput>): MatchInput => ({ ...NEUTRAL_INPUT, ...over });

describe('a throw-in', () => {
  it('roots the thrower to the line, whatever the stick does', () => {
    const m = restartAt(-3, CENTRE_Y, 1);
    expect(m.restart?.kind).toBe('throwIn');
    const taker = m.players[0][m.restart!.taker];
    for (let i = 0; i < 60; i++) tickMatch(m, DT, press({ x: 1, y: 1 }));
    expect(m.owner).toEqual({ side: 0, idx: m.restart!.taker });
    expect(taker.x).toBeLessThan(4);
    expect(taker.y).toBeCloseTo(CENTRE_Y, 0);
    expect(m.ball.x).toBe(taker.x);
    // The stick has turned him, though.
    expect(taker.fy).toBeGreaterThan(0.5);
  });

  it('goes to the man it points at, and the stick goes with it', () => {
    const m = restartAt(-3, CENTRE_Y, 1);
    for (let i = 0; i < 50; i++) tickMatch(m, DT);
    const mate = throwTarget(m, 0);
    expect(mate).toBeGreaterThan(0);
    tickMatch(m, DT, press({ c: true }));
    expect(m.restart).toBeNull();
    expect(m.ball.z).toBeGreaterThan(10);
    tickMatch(m, DT);
    expect(m.controlled).toBe(mate);
    let caught = false;
    for (let i = 0; i < 90 && !caught; i++) {
      tickMatch(m, DT);
      caught = m.owner?.side === 0 && m.owner.idx === mate;
    }
    expect(caught).toBe(true);
  });

  it('is played first time by a button pressed while it is still in the air', () => {
    for (const button of ['a', 'b', 'c'] as const) {
      const m = restartAt(-3, CENTRE_Y, 1);
      for (let i = 0; i < 50; i++) tickMatch(m, DT);
      const mate = throwTarget(m, 0);
      tickMatch(m, DT, press({ c: true }));
      for (let i = 0; i < 6; i++) tickMatch(m, DT);
      expect(m.ball.z, 'well up').toBeGreaterThan(10);
      let near = 0;
      while (dist(m.ball.x, m.ball.y, m.players[0][mate].x, m.players[0][mate].y) > 45 && near++ < 60) tickMatch(m, DT);
      expect(m.ball.z, 'still up').toBeGreaterThan(TRAP_Z);
      tickMatch(m, DT, press({ [button]: true }));
      expect(m.controlled, button).toBe(mate);
      expect(m.players[0][mate].slide, button).toBe(0);
      expect(padOf(m, 0)!.queued?.key, button).toBe(button);
    }
  });

  it('forgets a button kept for a ball that never came once there is a kick-off', () => {
    const m = createMatch({ halfSeconds: 5, humans: 2 });
    for (let i = 0; i < 9000 && m.phase !== 'halfTime'; i++) tickMatch(m, DT);
    expect(m.phase).toBe('halfTime');
    for (const side of [0, 1] as const) padOf(m, side)!.queued = { key: 'a', t: 0.2 };
    for (let i = 0; i < 9000 && m.phase !== 'kickoff'; i++) tickMatch(m, DT);
    expect([padOf(m, 0)!.queued, padOf(m, 1)!.queued]).toEqual([null, null]);
  });

  it('stays on the pitch, however fast the man it is for runs at the line', () => {
    for (let seed = 0; seed < 40; seed++) {
      const m = restartAt(-3, CENTRE_Y, 1);
      m.rng = seededRandom(seed);
      const mate = m.players[0][throwTarget(m, 0)];
      Object.assign(mate, { x: 30, fx: -1, fy: 0, speed: 105 });
      tickMatch(m, DT, press({ c: true }));
      let landed = false;
      for (let i = 0; i < 120 && !landed; i++) {
        tickMatch(m, DT);
        landed = m.ball.z <= 0 || m.owner !== null;
        expect(m.phase, `seed ${seed}`).toBe('play');
        expect(m.ball.x, `seed ${seed}`).toBeGreaterThan(0);
      }
      expect(landed).toBe(true);
    }
  });

  it('keeps the other side off the thrower', () => {
    const m = restartAt(-3, CENTRE_Y, 1);
    const { x, y } = m.restart!;
    for (let i = 0; i < 40; i++) tickMatch(m, DT);
    for (const p of m.players[1]) expect(dist(p.x, p.y, x, y)).toBeGreaterThan(RESTART_GAP - 4);
  });
});

describe('a corner', () => {
  // It used to be given, and then turn into a goal kick on the tick it was
  // placed: the taker faced up the pitch and the ball at his feet was over the line.
  it('stays a corner until it is kicked, on all four flags', () => {
    for (const side of [0, 1] as const) {
      for (const x of [20, PITCH_W - 20]) {
        const goalY = attackGoalY(side, false);
        const m = restartAt(x, goalY === 0 ? -3 : PITCH_L + 3, (1 - side) as Side, 2);
        for (let i = 0; i < 30; i++) {
          tickMatch(m, DT);
          expect(m.restart?.kind).toBe('corner');
          expect(m.restart?.side).toBe(side);
        }
      }
    }
  });

  it('drops the ball in front of goal', () => {
    const m = restartAt(20, PITCH_L + 3, 1);
    tickMatch(m, DT, press({ a: true }));
    let nearest = Infinity;
    for (let i = 0; i < 90; i++) {
      tickMatch(m, DT);
      nearest = Math.min(nearest, dist(m.ball.x, m.ball.y, CENTRE_X, PITCH_L));
    }
    expect(nearest).toBeLessThan(80);
  });

  it('is headed at goal by the attacker who wins it, and away by the defender', () => {
    const won = { attacker: new Set<string>(), defender: new Set<string>() };
    for (const end of ['attacker', 'defender'] as const) {
      for (let seed = 0; seed < 30; seed++) {
        const m = createMatch({ rng: seededRandom(seed * 7919 + 5), difficulty: 0.45, humans: 2 });
        for (let i = 0; i < 100; i++) tickMatch(m, DT);
        // Side 0 goes for it with a man of side 1 beside him.
        const goalY = attackGoalY(end === 'attacker' ? 1 : 0, false);
        const y = goalY === 0 ? 30 : PITCH_L - 30;
        Object.assign(m, { phase: 'play', owner: null, restart: null, passInFlight: null, lastFromCross: true, setPiece: true, kickGrace: null, controlled: 4, manualHold: 1 });
        Object.assign(m.ball, { x: CENTRE_X, y, z: TRAP_Z + 8, vx: 0, vy: 0, vz: 0 });
        Object.assign(m.kickFrom, { x: 0, y: goalY });
        Object.assign(m.players[0][4], { x: CENTRE_X + 4, y, strike: 0, down: 0, slide: 0 });
        Object.assign(m.players[1][4], { x: CENTRE_X - 4, y, strike: 0, down: 0, slide: 0 });
        m.prev = { a: false, b: false, c: false };
        const events = tickMatch(m, DT, press({ a: true }));
        if (!events.some(e => e.type === 'strike' && e.side === 1)) continue;
        won[end].add(events.some(e => e.type === 'shot' && e.side === 1) ? 'shot' : 'cleared');
      }
    }
    expect([...won.attacker]).toEqual(['shot']);
    expect([...won.defender]).toEqual(['cleared']);
  });

  it('reads the stick as the screen shows it from either flag', () => {
    for (const x of [0, PITCH_W]) {
      const marks = cornerMarkers(PITCH_L, x, false, 0);
      const left = marks[pickedMarker(marks, -1)];
      const right = marks[pickedMarker(marks, 1)];
      expect(left.x).toBeLessThan(right.x);
      expect(pickedMarker(marks, 0)).toBe(1);
    }
  });

  it('comes about once a match, and is not a goal every time', () => {
    let corners = 0;
    let scored = 0;
    const MATCHES = 60;
    for (let seed = 0; seed < MATCHES; seed++) {
      const m = createMatch({ rng: seededRandom(500 + seed * 7919), difficulty: 0.45 });
      const play = competent();
      let since = Infinity;
      for (let t = 0; t < 20000 && m.phase !== 'over'; t++) {
        since += DT;
        for (const e of tickMatch(m, DT, play(m, DT))) {
          if (e.type === 'restart' && e.kind === 'corner' && e.side === 0) {
            corners++;
            since = 0;
          } else if (e.type === 'goal' && e.side === 0 && since < 5) scored++;
        }
      }
    }
    expect(corners / MATCHES).toBeGreaterThan(0.6);
    expect(corners / MATCHES).toBeLessThan(2.5);
    expect(scored).toBeGreaterThan(0);
    expect(scored / corners).toBeLessThan(0.4);
  }, 60_000);
});

describe('two people at it', () => {
  it('gives each their own man, and moves only theirs', () => {
    const m = createMatch({ rng: seededRandom(3), humans: 2 });
    for (let i = 0; i < 120; i++) tickMatch(m, DT);
    const guest = padOf(m, 1)!;
    const host = padOf(m, 0)!;
    guest.manualHold = host.manualHold = 5;
    m.passInFlight = null;
    m.owner = null;
    Object.assign(m.ball, { x: 12, y: 12, z: 0, vx: 0, vy: 0, vz: 0 });
    const hers = m.players[1][guest.controlled];
    const his = m.players[0][host.controlled];
    const from = { hx: hers.x, sx: his.x };
    for (let i = 0; i < 12; i++) tickMatch(m, DT, NEUTRAL_INPUT, press({ x: 1 }));
    expect(hers.x - from.hx).toBeGreaterThan(8);
    expect(his.x).toBeCloseTo(from.sx, 3);
  });

  it('has no second pad when the machine is playing', () => {
    expect(padOf(createMatch(), 1)).toBeNull();
  });

  it('plays to full time', () => {
    const m = createMatch({ rng: seededRandom(9), humans: 2 });
    let t = 0;
    for (; t < 20000 && m.phase !== 'over'; t++) tickMatch(m, DT, press({ y: 1, a: t % 40 < 8 }), press({ y: -1, a: t % 40 < 8 }));
    expect(m.phase).toBe('over');
  });
});

describe('a pass to feet', () => {
  /** Passed square to a man 80 px off with the stick held that way, then `after` on the stick. */
  function pass(after: Partial<MatchInput>, sinceDead = 10) {
    const m = createMatch({ rng: seededRandom(3), difficulty: 0.25 });
    m.phase = 'play';
    for (const side of m.players) side.forEach((p, i) => Object.assign(p, { x: 20 + i * 4, y: 20 }));
    const [from, to] = [m.players[0][5], m.players[0][6]];
    Object.assign(from, { x: 120, y: CENTRE_Y, fx: 1, fy: 0 });
    Object.assign(to, { x: 200, y: CENTRE_Y + 14 });
    m.owner = { side: 0, idx: 5 };
    m.controlled = 5;
    Object.assign(m.ball, { x: 124, y: CENTRE_Y, z: 0 });
    m.sinceDead = sinceDead;
    tickMatch(m, DT, press({ x: 1 }));
    tickMatch(m, DT, press({ x: 1, c: true }));
    tickMatch(m, DT, press({ x: 1 }));
    expect(m.controlled).toBe(6);
    const start = { x: to.x, y: to.y };
    for (let i = 0; i < 12; i++) tickMatch(m, DT, press(after));
    return { moved: { x: to.x - start.x, y: to.y - start.y } };
  }

  it('is met by its man while the thumb is still where it was when it went', () => {
    // It was played behind him, and he goes across for it though the stick points along the pitch.
    for (const stick of [{ x: 1 }, {}]) expect(pass(stick).moved.y).toBeGreaterThan(10);
  });

  it('is left to the player as soon as he steers another way', () => {
    const { moved } = pass({ y: -1 });
    expect(moved.y).toBeLessThan(-10);
    expect(Math.abs(moved.x)).toBeLessThan(1);
  });
});

describe('a defence that is set', () => {
  /** How often a shot off a pass goes in, `sinceDead` seconds after play began. */
  const scored = (sinceDead: number) => {
    let goals = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const m = createMatch({ rng: seededRandom(seed * 97), difficulty: 0.55 });
      m.phase = 'play';
      const goalY = attackGoalY(0, m.swapped);
      const dir = Math.sign(goalY - CENTRE_Y);
      m.players[0].forEach((p, i) => Object.assign(p, { x: 10 + i, y: CENTRE_Y }));
      m.players[1].forEach((p, i) => i > 0 && Object.assign(p, { x: 10 + i, y: CENTRE_Y }));
      Object.assign(m.players[0][6], { x: CENTRE_X, y: goalY - dir * 90, fx: 0, fy: dir });
      m.owner = { side: 0, idx: 6 };
      m.controlled = 6;
      Object.assign(m.ball, { x: CENTRE_X, y: goalY - dir * 86, z: 0 });
      m.assist = { side: 0, t: ASSIST_WINDOW };
      m.sinceDead = sinceDead;
      shoot(m, 0, 0.8, 0.9, 'ground');
      for (let i = 0; i < 90 && m.phase === 'play' && !m.owner; i++) tickMatch(m, DT);
      goals += m.score[0];
    }
    return goals / 400;
  };

  it('is not caught out by the first pass after a dead ball', () => {
    const [set, open] = [scored(0), scored(DEFENCE_SET)];
    expect(open - set, `${set} set against ${open} in open play`).toBeGreaterThan(0.1);
  });

  it('has had its moment once play has run on, and not before', () => {
    const m = createMatch({ rng: seededRandom(5) });
    while (m.phase !== 'play') tickMatch(m, DT);
    expect(m.sinceDead).toBeLessThan(0.1);
    for (let i = 0; i < 60; i++) tickMatch(m, DT);
    expect(m.sinceDead).toBeCloseTo(1, 1);
    const dead = restartAt(-3, CENTRE_Y, 1);
    tickMatch(dead, DT);
    expect(dead.sinceDead).toBe(0);
  });
});
