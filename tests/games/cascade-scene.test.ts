/** @vitest-environment jsdom */
/**
 * The two promises Cascade's scenery makes to the rest of the cabinet: the
 * gorge changes with the tune's level bands, and drawing it never touches
 * Math.random, which the piece bag also draws from.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { THEMES, drawAir, drawWater, paintScene, themeIndex } from '../../src/games/cascade/scene';
import { createTileSheet } from '../../src/games/cascade/tiles';
import { TUNES, tuneFor } from '../../src/games/cascade/music';
import { installCanvasContext, stubContext } from './dom-helpers';

afterEach(() => vi.restoreAllMocks());

describe('Cascade scenery', () => {
  it('has a gorge per tune and changes them at the same levels', () => {
    expect(THEMES).toHaveLength(TUNES.length);
    for (let level = 1; level <= 25; level++) {
      expect(themeIndex(level), `level ${level}`).toBe(TUNES.indexOf(tuneFor(level)));
    }
  });

  it('paints every gorge and block face without drawing from Math.random', () => {
    const restore = installCanvasContext();
    const random = vi.spyOn(Math, 'random');
    const ctx = stubContext();
    for (const theme of THEMES) {
      paintScene(ctx, theme, { next: 'Next', title: 'Cascade' });
      drawAir(ctx, theme, 12.5);
      drawWater(ctx, theme, 900, 1, 5);
    }
    createTileSheet().rebuild(2);
    expect(random).not.toHaveBeenCalled();
    restore();
  });
});
