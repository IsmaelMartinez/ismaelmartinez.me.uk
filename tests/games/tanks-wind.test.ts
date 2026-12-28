/**
 * What each level of Tank Duel tells the player: how far the wind can be
 * trusted from one turn to the next, and how much of the shot is drawn.
 */
import { describe, expect, it } from 'vitest';
import type { Difficulty } from '../../src/games/tanks/ai';
import { barrelTip, createMatch, fire, startRound, tickMatch, HEIGHT, WIDTH } from '../../src/games/tanks/match';
import { flightLine, simulateShot } from '../../src/games/tanks/physics';
import { seededRng } from '../../src/games/engine';

const LEVELS: Difficulty[] = ['rookie', 'gunner', 'veteran'];

/** The wind of every turn of many rounds, as the match itself blows it. */
function winds(difficulty: Difficulty): number[][] {
  const rounds: number[][] = [];
  for (let seed = 1; seed <= 40; seed++) {
    const m = createMatch({ mode: '2p', difficulty, random: seededRng(seed * 7919) });
    startRound(m);
    const round = [m.wind];
    for (let turn = 0; turn < 12; turn++) {
      // Straight off the field, so that nobody is hurt and the round goes on.
      Object.assign(m.tanks[m.current], { angle: m.current ? 45 : 135, power: 100 });
      fire(m);
      for (let i = 0; m.phase === 'fly' && i < 5000; i++) tickMatch(m, 1 / 60);
      expect(m.phase).toBe('aim');
      round.push(m.wind);
    }
    rounds.push(round);
  }
  return rounds;
}

const changes = (rounds: number[][]) => rounds.flatMap(r => r.slice(1).map((w, i) => Math.abs(w - r[i])));
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

describe('the wind on each level', () => {
  const blown = Object.fromEntries(LEVELS.map(l => [l, winds(l)])) as Record<Difficulty, number[][]>;

  it('hardly moves on rookie, drifts on gunner and is anybody\'s guess on veteran', () => {
    expect(Math.max(...changes(blown.rookie))).toBe(3);
    expect(Math.max(...changes(blown.gunner))).toBe(12);
    expect(mean(changes(blown.veteran))).toBeGreaterThan(25);
  });

  it('blows harder with every level, both ways, and not at the same strength every round', () => {
    const strongest = LEVELS.map(l => Math.max(...blown[l].flat().map(Math.abs)));
    expect(strongest).toEqual([14, 34, 50]);
    for (const l of LEVELS) {
      expect(Math.min(...blown[l].flat())).toBeLessThan(0);
      expect(new Set(blown[l].map(r => r[0])).size).toBeGreaterThan(8);
    }
  });

  it('lets a rookie use the last shot again: the same aim lands within a hull of where it did', () => {
    const flat = new Array<number>(WIDTH).fill(300);
    const lands = (wind: number) => simulateShot(flat, WIDTH, HEIGHT, 100, 286, 60, 55, wind)!.x;
    const slip = (l: Difficulty) => Math.max(...blown[l].flatMap(r => r.slice(2).map((w, i) => Math.abs(lands(w) - lands(r[i])))));
    expect(slip('rookie')).toBeLessThan(34);
    expect(slip('veteran')).toBeGreaterThan(200);
  });
});

describe('the line of flight', () => {
  const flat = new Array<number>(WIDTH).fill(400);
  const from = { x: 100, y: 370 };

  it('follows the shell past the top of its flight and stops short of the ground', () => {
    const line = flightLine(flat, from, 60, 60, 10);
    const top = Math.min(...line.map(p => p.y));
    const end = line[line.length - 1];
    expect(end.y).toBeGreaterThan(top + 5);
    expect(end.y).toBeLessThan(300);
    expect(simulateShot(flat, WIDTH, HEIGHT, from.x, from.y, 60, 60, 10)!.x - end.x).toBeGreaterThan(60);
  });

  it('is the very path the shell then takes', () => {
    const m = createMatch({ mode: '2p', difficulty: 'rookie', random: seededRng(4242) });
    startRound(m);
    m.wind = 14;
    const tank = m.tanks[m.current];
    tank.angle = m.current ? 115 : 65;
    tank.power = 60;
    const line = flightLine(m.ground, barrelTip(tank), tank.angle, tank.power, m.wind);
    fire(m);
    const flown: { x: number; y: number }[] = [];
    const [shot] = m.shots;
    while (flown.length < line.length - 1) {
      tickMatch(m, 1 / 60);
      flown.push(...shot.trail.slice(-2));
    }
    expect(line.length).toBeGreaterThan(200);
    line.slice(1).forEach((p, i) => {
      expect(p.x).toBeCloseTo(flown[i].x, 6);
      expect(p.y).toBeCloseTo(flown[i].y, 6);
    });
  });

  it('bends with the wind', () => {
    const end = (wind: number) => flightLine(flat, from, 60, 60, wind).at(-1)!.x;
    expect(end(14)).toBeGreaterThan(end(0) + 5);
    expect(end(-14)).toBeLessThan(end(0) - 5);
  });

  it('ends at a hill in the way', () => {
    const hill = flat.map((y, x) => (x > 180 ? 100 : y));
    expect(flightLine(hill, from, 45, 60, 0).at(-1)!.x).toBeLessThan(181);
  });

  it('keeps the landing of a flat shot to itself', () => {
    for (const angle of [0, 5, 10, 170, 180]) {
      for (const power of [10, 40, 70, 100]) {
        const from = { x: angle < 90 ? 80 : 720, y: 365 };
        const line = flightLine(flat, from, angle, power, 0);
        const lands = simulateShot(flat, WIDTH, HEIGHT, from.x, from.y, angle, power, 0)!;
        const shown = Math.abs(line.at(-1)!.x - from.x) / Math.abs(lands.x - from.x);
        expect(shown, `${angle} at ${power}`).toBeGreaterThan(0.5);
        expect(shown, `${angle} at ${power}`).toBeLessThan(0.75);
      }
    }
  });

  it('is long enough to see on a flat shot', () => {
    expect(flightLine(new Array<number>(WIDTH).fill(1000), from, 5, 40, 0).length).toBeGreaterThan(80);
  });
});
