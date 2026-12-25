import { describe, it, expect } from 'vitest';
import { keepStage, muzzleHeight } from '../../src/games/towerdefense/structures';
import { placeScenery } from '../../src/games/towerdefense/scene';
import { createTdMap } from '../../src/games/towerdefense/path';
import { START_LIVES } from '../../src/games/towerdefense/economy';
import { MAX_LEVEL, TOWER_KINDS } from '../../src/games/towerdefense/towers';

describe('Line Hold art tells the truth about the run', () => {
  it('marks the keep from the first life lost, and only ever gets worse', () => {
    expect(keepStage(START_LIVES, START_LIVES)).toBe(0);
    expect(keepStage(START_LIVES - 1, START_LIVES)).toBe(1);
    const stages = Array.from({ length: START_LIVES + 1 }, (_, lost) => keepStage(START_LIVES - lost, START_LIVES));
    expect(stages).toEqual([...stages].sort((a, b) => a - b));
    expect(new Set(stages).size).toBe(5);
  });

  it('grows every tower at every level', () => {
    for (const kind of TOWER_KINDS) {
      for (let level = 2; level <= MAX_LEVEL; level++) {
        expect(muzzleHeight(kind, level)).toBeGreaterThan(muzzleHeight(kind, level - 1));
      }
    }
  });

  it('never stands a tree where a tower or a marcher could go', () => {
    const map = createTdMap();
    const scenery = placeScenery(map);
    expect(scenery.size).toBeGreaterThan(10);
    for (const tile of scenery.keys()) expect(map.path[tile] || map.buildable[tile]).toBe(false);
  });
});
