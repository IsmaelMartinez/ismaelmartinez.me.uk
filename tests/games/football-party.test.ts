import { describe, expect, it } from 'vitest';
import { GOAL_PAUSE, NEUTRAL_INPUT, createMatch, tickMatch, type MatchState } from '../../src/games/football/match';
import { partyFocus, partyFor, revellerAt } from '../../src/games/football/party';
import { PITCH_L, PITCH_W, TEAM_SIZE, dist } from '../../src/games/football/pitch';
import { ACTIONS } from '../../src/games/football/rig';
import { teamByCode } from '../../src/games/football/teams';
import { seededRandom } from './seeded-random';

const DT = 1 / 60;

function scored(code: string, before: number, x = 200): MatchState {
  const m = createMatch({ rng: seededRandom(5), teams: [teamByCode(code), teamByCode('ARG')] });
  for (let i = 0; i < before; i++) m.goals.push({ side: 0, scorer: 6, minute: 3, contact: 'ground', dribbled: false, fromCross: false });
  m.phase = 'play';
  m.owner = null;
  m.restart = null;
  m.lastKicker[0] = 6;
  m.kickGrace = { side: 0, idx: 6, t: 9 };
  Object.assign(m.players[0][6], { x, y: PITCH_L - 90 });
  Object.assign(m.ball, { x: 172, y: PITCH_L - 1, z: 5, vx: 0, vy: 400, vz: 0 });
  m.keepers[1].contested = true;
  while (m.phase === 'play') tickMatch(m, DT);
  expect(m.phase).toBe('goal');
  return m;
}

describe('a goal and what follows it', () => {
  it('takes four goals to come round to the same celebration, and Cameroon dance every time', () => {
    expect(new Set([0, 1, 2, 3].map(n => partyFor(scored('ITA', n)))).size).toBe(4);
    for (const n of [0, 1, 2]) expect(partyFor(scored('CMR', n))).toBe('flag');
  });

  it('gets everybody there in the time there is, on the pitch and not on top of each other', () => {
    for (let n = 0; n < 4; n++) {
      for (const x of [110, 230]) {
        const m = scored('ITA', n, x);
        const last = [];
        for (let idx = 1; idx < TEAM_SIZE; idx++) {
          let from: { x: number; y: number } = m.players[0][idx];
          for (let t = 0; t <= GOAL_PAUSE; t += DT) {
            const at = revellerAt(m, 0, idx, t)!;
            // Nobody is ever moved further in a frame than he can run.
            expect(dist(at.x, at.y, from.x, from.y)).toBeLessThan(3);
            expect(at.x).toBeGreaterThan(0);
            expect(at.x).toBeLessThan(PITCH_W);
            expect(at.y).toBeLessThan(PITCH_L);
            if (at.f.do in ACTIONS) expect(at.f.at ?? 0).toBeLessThan(ACTIONS[at.f.do as keyof typeof ACTIONS].length);
            from = at;
          }
          last.push(from);
        }
        for (let i = 0; i < last.length; i++) for (let j = 0; j < i; j++) expect(dist(last[i].x, last[i].y, last[j].x, last[j].y)).toBeGreaterThan(6);
        // The man himself has finished running by the end of it.
        const hero = revellerAt(m, 0, 6, GOAL_PAUSE)!;
        expect(['cheer', 'kneel', 'dance', 'leap']).toContain(hero.f.do);
        expect(partyFocus(m, GOAL_PAUSE)).toMatchObject({ x: hero.x, y: hero.y });
      }
    }
  });

  it('has the scorer up and running though he was sliding when it went in, and leaves another who is', () => {
    const m = scored('ITA', 0);
    m.players[0][6].slide = 0.3;
    m.players[0][3].slide = 0.3;
    expect(revellerAt(m, 0, 6, 2)).not.toBeNull();
    expect(revellerAt(m, 0, 3, 2)).toBeNull();
  });

  it('leaves the other side out of it', () => {
    const m = scored('ITA', 0);
    expect(revellerAt(m, 1, 3, 1)).toBeNull();
  });

  it('goes on to the kick-off at a button, once it has been seen', () => {
    const m = scored('ITA', 0);
    const tap = { ...NEUTRAL_INPUT, a: true };
    tickMatch(m, DT, tap);
    tickMatch(m, DT);
    expect(m.phase).toBe('goal');
    for (let t = 0; t < 1.1; t += DT) tickMatch(m, DT);
    expect(m.phase).toBe('goal');
    tickMatch(m, DT, tap);
    expect(m.phase).not.toBe('goal');
  });
});
