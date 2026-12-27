import { describe, it, expect } from 'vitest';
import { createMatch } from '../../src/games/football/match';
import * as ease from '../../src/games/football/ease';
import {
  createRun,
  difficultyFor,
  easeFor,
  type RunState,
} from '../../src/games/football/tournament';
import { TEAMS } from '../../src/games/football/teams';
import { POLICIES } from './football-policies';
import { playMatch } from './football-paired';
import { seededRandom } from './seeded-random';

/** The difficulty and the ease of each match of a run, in the order they come. */
function schedule(): { name: string; difficulty: number; ease: number }[] {
  const base = createRun(seededRandom(1), 'ESP');
  const at = (name: string, over: Partial<RunState>) => {
    const run = { ...base, ...over };
    return { name, difficulty: difficultyFor(run), ease: easeFor(run) };
  };
  return [
    at('opener', { matchday: 0 }),
    at('second', { matchday: 1 }),
    at('third', { matchday: 2 }),
    at('semi', { stage: 'semi' }),
    at('final', { stage: 'final' }),
  ];
}

describe('the ease of a run', () => {
  it('starts at full and falls with every match', () => {
    const steps = schedule().map(s => s.ease);
    expect(steps[0]).toBe(1);
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeLessThan(steps[i - 1]);
    expect(steps[4]).toBeGreaterThan(0);
  });

  it('is worth nothing at nought, so the balance suites measure the plain game', () => {
    for (const [name, value] of Object.entries(ease)) {
      if (!name.endsWith('Ease')) continue;
      expect((value as (e: number) => number)(0), name).toBe(1);
    }
    const plain = createMatch({ rng: seededRandom(5), difficulty: 0.5 });
    expect(plain.ease).toBe(0);
  });

  it('stops leaning on a match the player is running away with', () => {
    expect(ease.leadFade(0)).toBe(1);
    expect(ease.leadFade(-3)).toBe(1);
    expect(ease.leadFade(2)).toBeLessThan(1);
    expect(ease.leadFade(4)).toBe(0);
  });
});

describe('a first-timer', () => {
  const MATCHES = 150;
  const player = TEAMS.findIndex(t => t.code === 'ESP');
  const rival = TEAMS.findIndex(t => t.code === 'ENG');
  const played = schedule().map(step => {
    let wins = 0;
    let losses = 0;
    let most = 0;
    for (let i = 0; i < MATCHES; i++) {
      const { match } = playMatch(
        POLICIES.novice(),
        step.difficulty,
        7000 + i * 131,
        [TEAMS[player], TEAMS[rival]],
        false,
        step.ease
      );
      const [us, them] = match.score;
      if (us > them) wins++;
      if (us < them) losses++;
      most = Math.max(most, us, them);
    }
    return { ...step, wins: wins / MATCHES, losses: losses / MATCHES, most };
  });

  it('usually wins the opener and seldom loses it', () => {
    expect(played[0].wins).toBeGreaterThan(0.55);
    expect(played[0].losses).toBeLessThan(0.18);
  });

  it('finds the final far harder than the opener, but not hopeless', () => {
    const [opener, , third, semi, final] = played;
    expect(third.wins).toBeLessThan(opener.wins);
    expect(semi.wins).toBeLessThan(third.wins);
    expect(final.wins).toBeLessThan(semi.wins);
    expect(final.wins).toBeGreaterThan(0.05);
  });

  it('never sees a score in double figures', () => {
    for (const step of played) expect(step.most, step.name).toBeLessThan(10);
  });
});
