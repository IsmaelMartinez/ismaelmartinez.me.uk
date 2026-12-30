import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COUNTED_ORDER,
  legacyClearedFromScore,
  levelSelectItems,
  loadClearedLevels,
  saveClearedLevels
} from '../../src/games/lemmings/progress';
import { LEVELS } from '../../src/games/lemmings/levels';

const IDS = LEVELS.map(level => level.id);
const open = (cleared: Iterable<string>, ids = IDS) =>
  levelSelectItems(ids, new Set(cleared)).filter(item => item.unlocked).map(item => ids[item.index]);

describe('Critter Rescue level unlocking', () => {
  it('has one entry for each level, numbered from one, and the first always open', () => {
    const items = levelSelectItems(['a', 'b', 'c'], new Set());
    expect(items).toEqual([
      { index: 0, number: 1, unlocked: true },
      { index: 1, number: 2, unlocked: false },
      { index: 2, number: 3, unlocked: false }
    ]);
  });

  it('opens what has been cleared and whatever follows it', () => {
    expect(open(['a', 'c'], ['a', 'b', 'c', 'd', 'e'])).toEqual(['a', 'b', 'c', 'd']);
    expect(open(IDS)).toEqual(IDS);
  });

  describe('legacyClearedFromScore', () => {
    it('reads a small integer table score as pre-rework level progress', () => {
      expect(legacyClearedFromScore(1, 13)).toBe(1);
      expect(legacyClearedFromScore(9, 13)).toBe(9);
      expect(legacyClearedFromScore(13, 13)).toBe(13);
    });

    it('rejects point scores and out-of-range values', () => {
      // Post-rework scores are at least RESCUE_POINTS (100) per critter.
      expect(legacyClearedFromScore(100, 13)).toBe(0);
      expect(legacyClearedFromScore(2450, 13)).toBe(0);
      expect(legacyClearedFromScore(14, 13)).toBe(0);
      expect(legacyClearedFromScore(0, 13)).toBe(0);
      expect(legacyClearedFromScore(-2, 13)).toBe(0);
      expect(legacyClearedFromScore(3.5, 13)).toBe(0);
      expect(legacyClearedFromScore(NaN, 13)).toBe(0);
    });
  });
});

describe('what was cleared before there were thirty-five levels', () => {
  let kept: Map<string, string>;
  beforeEach(() => {
    kept = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value)
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('knows the old levels by names that are all still in the campaign', () => {
    expect(COUNTED_ORDER).toHaveLength(25);
    expect(COUNTED_ORDER.filter(id => !IDS.includes(id))).toEqual([]);
  });

  it.each([1, 5, 10, 25])('leaves every one of %i cleared levels open, and calls no new one cleared', count => {
    kept.set('critter-cleared-levels', String(count));
    const cleared = loadClearedLevels(0);
    expect([...cleared]).toEqual(COUNTED_ORDER.slice(0, count));
    expect(open(cleared)).toEqual(expect.arrayContaining([...cleared]));
  });

  it('reads the count once, and what is kept by name from then on', () => {
    kept.set('critter-cleared-levels', '2');
    const cleared = loadClearedLevels(0);
    cleared.add('thin-ice');
    saveClearedLevels(cleared);
    kept.set('critter-cleared-levels', '25');
    expect(loadClearedLevels(0)).toEqual(new Set(['first-steps', 'over-the-wall', 'thin-ice']));
  });

  it('reads the older table entry when there is no count, and no score of points', () => {
    expect(loadClearedLevels(3).size).toBe(3);
    kept.clear();
    expect(loadClearedLevels(2450).size).toBe(0);
  });

  it('starts from nothing where storage cannot be used', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    expect(loadClearedLevels(0).size).toBe(0);
    expect(() => saveClearedLevels(new Set(['first-steps']))).not.toThrow();
  });
});
