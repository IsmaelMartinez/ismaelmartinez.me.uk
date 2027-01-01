/**
 * How the other side plays: that the figures on the team sheet are felt on the
 * pitch, and that a CPU side keeps the ball like a side and not like a pinball.
 */
import { describe, it, expect } from 'vitest';
import { cpuSpeed, dribbleTarget, HUMAN_SPEED, offBallTarget, planCarrier } from '../../src/games/football/ai';
import { createMatch, NEUTRAL_INPUT, slideChance, tackleBase, tickMatch, type MatchState } from '../../src/games/football/match';
import { attackDir, attackGoalY, CENTRE_X, CENTRE_Y, TEAM_SIZE } from '../../src/games/football/pitch';
import { cpuPace, paceOf, tackleOf, touchOf } from '../../src/games/football/ratings';
import { ALL_TEAMS, teamByCode, type Team } from '../../src/games/football/teams';
import { DT } from './football-paired';
import { POLICIES } from './football-policies';
import { seededRandom } from './seeded-random';

const ESP = teamByCode('ESP');
const ENG = teamByCode('ENG');

function play(i: number, teams: [Team, Team], difficulty: number, ease: number, each?: (m: MatchState) => void): MatchState {
  const m = createMatch({ rng: seededRandom(40000 + i * 131), difficulty, ease, teams });
  const policy = POLICIES[i % 2 ? 'novice' : 'competent']();
  for (let k = 0; m.phase !== 'over' && k < 14000; k++) {
    tickMatch(m, DT, policy(m, DT));
    each?.(m);
  }
  expect(m.phase).toBe('over');
  return m;
}

describe('the ratings of a side', () => {
  it('leaves the legs and the tackling of the two sides in the balance suites as they were', () => {
    for (const team of [ESP, ENG]) {
      expect(paceOf(team)).toBe(1);
      expect(tackleOf(team)).toBe(1);
      expect(cpuPace(90, team, HUMAN_SPEED)).toBe(90);
    }
  });

  it('never lets the CPU run with the player, whoever is playing whom', () => {
    for (const ours of ALL_TEAMS) {
      for (const theirs of ALL_TEAMS) {
        const legs = HUMAN_SPEED * paceOf(ours);
        expect(cpuPace(cpuSpeed(1), theirs, legs), `${ours.code} v ${theirs.code}`).toBeLessThan(legs);
      }
    }
  });

  it('carries the player\'s own men as fast as their rating says', () => {
    const run = (code: string): number => {
      const m = createMatch({ rng: seededRandom(1), difficulty: 0.5, teams: [teamByCode(code), ENG] });
      while (m.phase !== 'play') tickMatch(m, DT);
      m.owner = { side: 1, idx: 0 };
      const p = m.players[0][m.controlled];
      tickMatch(m, DT, { ...NEUTRAL_INPUT, x: 1 });
      return p.speed;
    };
    expect(run('ESP')).toBeCloseTo(HUMAN_SPEED);
    expect(run('CMR')).toBeGreaterThan(run('ESP') + 4);
    expect(run('SCO')).toBeLessThan(run('ESP') - 2);
  });

  it('never lets the CPU out-tackle the player, and makes no slide a certainty', () => {
    for (const ours of ALL_TEAMS) {
      for (const theirs of ALL_TEAMS) {
        for (const [difficulty, ease] of [[0.25, 1], [0.95, 0.25], [0.95, 0]]) {
          const m = createMatch({ rng: seededRandom(1), difficulty, ease, teams: [ours, theirs] });
          expect(tackleBase(m, 1), `${ours.code} v ${theirs.code}`).toBeLessThanOrEqual(tackleBase(m, 0));
          const carrier = { ...m.players[1][3], x: 100, y: 100, fx: 0, fy: 1, speed: 0 };
          const tackler = { ...m.players[0][3], x: 100, y: 108, speed: 0 };
          expect(slideChance(tackleBase(m, 0), carrier, tackler)).toBeLessThan(1);
        }
      }
    }
    const plain = (them: Team): number => tackleBase(createMatch({ rng: seededRandom(1), difficulty: 0.5, teams: [ESP, them] }), 1);
    expect(plain(teamByCode('ITA'))).toBeGreaterThan(plain(teamByCode('CMR')));
  });

  it('is felt in the goals: a quick side is harder to beat, a keen one harder to go through', () => {
    const N = 240;
    const difference = (side: 0 | 1, what: 'speed' | 'defence', value: number): number => {
      let gd = 0;
      for (let i = 0; i < N; i++) {
        const teams: [Team, Team] = [{ ...ESP }, { ...ENG }];
        teams[side] = { ...teams[side], [what]: value };
        const [us, them] = play(i, teams, 0.55, 0.5).score;
        gd += us - them;
      }
      return gd / N;
    };
    expect(difference(1, 'speed', 1) - difference(1, 'speed', 5), 'their speed').toBeGreaterThan(0.2);
    expect(difference(0, 'defence', 5) - difference(0, 'defence', 1), 'our defence').toBeGreaterThan(0.2);
    // 960 whole matches: from half a minute to over one, as the machine goes.
  }, 180_000);
});

describe('a CPU side on the ball', () => {
  it('brings a pass under control before it gives it on, and seldom straight back', () => {
    let received = 0;
    let returned = 0;
    let soonest = Infinity;
    for (let i = 0; i < 40; i++) {
      let strikes = 0;
      let had = { idx: -1, giver: -1, t: 0 };
      play(i, [ESP, ENG], 0.85, 0.15, m => {
        for (; strikes < m.log.length; strikes++) {
          const e = m.log[strikes];
          if (e.type !== 'strike' || e.side !== 1 || e.kind !== 'pass' || had.giver < 0) continue;
          received++;
          soonest = Math.min(soonest, had.t);
          // Where it really goes, which is not to be worked out again from the aim.
          if (m.passTarget === had.giver) returned++;
        }
        const o = m.owner;
        if (!o || o.side !== 1 || o.idx === 0) had = { idx: -1, giver: -1, t: 0 };
        else had = { idx: o.idx, giver: m.giver, t: m.held };
      });
    }
    expect(received).toBeGreaterThan(40);
    expect(soonest).toBeGreaterThan(touchOf(ENG) - 2 * DT);
    expect(returned / received, 'given straight back').toBeLessThan(0.15);
  });

  it('kicks it to the man it picked, not to the giver beside him', () => {
    const m = alone({}, () => 0.5);
    const dir = attackDir(1, m.swapped);
    m.sinceDead = 60;
    Object.assign(m.players[1][3], { x: CENTRE_X, y: CENTRE_Y });
    Object.assign(m.ball, { x: CENTRE_X, y: CENTRE_Y });
    // The giver is nearer and as free, so whoever aims again finds him first.
    Object.assign(m.players[1][4], { x: CENTRE_X - 12, y: CENTRE_Y + dir * 60 });
    Object.assign(m.players[1][5], { x: CENTRE_X + 12, y: CENTRE_Y + dir * 90 });
    Object.assign(m.players[0][2], { x: CENTRE_X, y: CENTRE_Y - dir * 25 });
    m.giver = 4;
    expect(planCarrier(m, 1, 3)).toMatchObject({ action: 'pass', target: 5 });
    tickMatch(m, DT);
    expect(m.kicker).toBe(3);
    expect(m.passTarget).toBe(5);
  });

  it('crosses from the wing to a man in the box, and only then', () => {
    const m = createMatch({ rng: seededRandom(3), difficulty: 0.65, teams: [ESP, ENG] });
    const goal = attackGoalY(1, m.swapped);
    const dir = attackDir(1, m.swapped);
    m.phase = 'play';
    // Everybody out of the way, then one on the wing and one in front of goal.
    for (const side of [0, 1] as const) {
      for (let i = 1; i < TEAM_SIZE; i++) Object.assign(m.players[side][i], { x: 20 + i * 6, y: CENTRE_Y - dir * 150 });
    }
    // Two of them stand between the winger and the goal, or he would shoot.
    Object.assign(m.players[1][3], { x: CENTRE_X - 110, y: goal - dir * 90 });
    Object.assign(m.players[0][1], { x: CENTRE_X - 80, y: goal - dir * 65 });
    Object.assign(m.players[0][2], { x: CENTRE_X - 75, y: goal - dir * 60 });
    m.owner = { side: 1, idx: 3 };
    m.held = 2;
    expect(planCarrier(m, 1, 3).target, 'nobody to cross to').not.toBe(6);
    Object.assign(m.players[1][6], { x: CENTRE_X + 40, y: goal - dir * 60 });
    expect(planCarrier(m, 1, 3)).toMatchObject({ action: 'loft', target: 6 });
    // Not from the first touch.
    m.held = 0;
    expect(planCarrier(m, 1, 3).action).toBe('dribble');
  });

  it('has quick sides that go down the wings more than slow ones', () => {
    const wide = (code: string): number => {
      let out = 0;
      let all = 0;
      for (let i = 0; i < 60; i++) {
        play(i, [ESP, teamByCode(code)], 0.65, 0.35, m => {
          if (m.owner?.side !== 1 || m.owner.idx === 0 || m.restart) return;
          const p = m.players[1][m.owner.idx];
          if (Math.abs(attackGoalY(1, m.swapped) - p.y) > 260) return;
          all++;
          if (Math.abs(p.x - CENTRE_X) > 70) out++;
        });
      }
      return out / all;
    };
    expect(wide('CMR')).toBeGreaterThan(wide('SCO') + 0.05);
  });

  /** The CPU's no. 3 on the ball in front of goal, everybody else out of the way. */
  function alone(them: Partial<Team>, rng: () => number): MatchState {
    const m = createMatch({ rng, difficulty: 0.65, teams: [ESP, { ...ENG, ...them }] });
    const goal = attackGoalY(1, m.swapped);
    const dir = attackDir(1, m.swapped);
    m.phase = 'play';
    for (const side of [0, 1] as const) {
      for (let i = 1; i < TEAM_SIZE; i++) Object.assign(m.players[side][i], { x: 20 + i * 6, y: CENTRE_Y - dir * 150 });
    }
    Object.assign(m.players[1][3], { x: CENTRE_X + 10, y: goal - dir * 120 });
    m.owner = { side: 1, idx: 3 };
    m.held = 2;
    return m;
  }

  it('shoots nearer to where it aims, and goes further round a man, the more skill it has', () => {
    const off = (skill: number): number => {
      const [wild, true_] = [0.95, 0.5].map(roll => planCarrier(alone({ skill }, () => roll), 1, 3));
      expect(wild.action).toBe('shoot');
      return Math.abs(wild.aim - true_.aim);
    };
    expect(off(5)).toBeLessThan(off(2) * 0.7);

    const round = (skill: number): number => {
      const m = alone({ skill }, () => 0.5);
      const p = m.players[1][3];
      const straight = dribbleTarget(m, 1, 3).x;
      Object.assign(m.players[0][2], { x: p.x - 10, y: p.y + attackDir(1, m.swapped) * 30 });
      return Math.abs(dribbleTarget(m, 1, 3).x - straight);
    };
    expect(round(5)).toBeGreaterThan(round(2) * 1.5);
  });

  it('sends its second man in sooner the better it defends', () => {
    const gap = (defence: number): number => {
      const m = alone({ defence }, () => 0.5);
      const carrier = m.players[0][3];
      Object.assign(carrier, { x: CENTRE_X, y: CENTRE_Y });
      m.owner = { side: 0, idx: 3 };
      Object.assign(m.ball, { x: carrier.x, y: carrier.y });
      const back = -attackDir(1, m.swapped);
      Object.assign(m.players[1][1], { x: CENTRE_X, y: CENTRE_Y + back * 30 });
      Object.assign(m.players[1][2], { x: CENTRE_X + 50, y: CENTRE_Y + back * 50 });
      const at = offBallTarget(m, 1, 2);
      return Math.hypot(at.x - carrier.x, at.y - carrier.y);
    };
    expect(gap(5)).toBeLessThan(gap(4) - 1);
    expect(gap(4)).toBeLessThan(gap(3) - 1);
  });

  it('remembers only a team-mate as the one who gave the ball', () => {
    let given = 0;
    for (let i = 0; i < 12; i++) {
      let read = 0;
      let last = { side: -1, idx: -1 };
      let had: string | null = null;
      let before = -1;
      play(i, [ESP, ENG], 0.65, 0.35, m => {
        for (; read < m.log.length; read++) {
          const e = m.log[read];
          // A ball taken in within the tick it was struck in leaves no kicker behind.
          if (e.type === 'strike') last = { side: e.side, idx: m.kicker >= 0 ? m.kicker : before };
        }
        const o = m.owner && !m.restart && m.phase === 'play' ? m.owner : null;
        const now = o ? `${o.side}${o.idx}` : null;
        if (o && now !== had && m.giver >= 0) {
          given++;
          expect(last).toEqual({ side: o.side, idx: m.giver });
        }
        had = now;
        before = m.owner?.idx ?? -1;
      });
    }
    expect(given).toBeGreaterThan(50);
  });
});
