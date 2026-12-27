/** @vitest-environment jsdom */
/**
 * The picture must never touch the simulation: a run is seeded through
 * `Math.random`, so one draw spent on decoration would change every city that
 * follows it. These draw a full town, in every rotation and season and under
 * every disaster, with `Math.random` set to throw.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Rotation } from '../../src/games/engine';
import { createCityScene, makeView, seasonOf } from '../../src/games/city/scene';
import { createShowcase } from '../../src/games/city/showcase';
import { installCanvasContext, installJsdomShims, stubContext } from './dom-helpers';

describe('Microcity scene', () => {
  let restore: () => void;
  beforeEach(() => {
    restore = installCanvasContext();
    installJsdomShims();
  });
  afterEach(() => {
    restore();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('starts in spring and turns every three months', () => {
    expect([1, 3, 4, 7, 10, 12, 13].map(seasonOf)).toEqual([0, 0, 1, 2, 3, 3, 0]);
  });

  it('draws every rotation, season and disaster without a random draw', () => {
    vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('decoration drew from the run');
    });
    const town = createShowcase();
    for (let k = 0; k < 40; k++) town.update(0.1);
    expect(town.cars.length).toBeGreaterThan(0);
    town.tiles[40].type = 'rubble';
    const before = JSON.stringify(town.tiles);
    const scene = createCityScene();
    scene.resize(1);
    for (const rotation of [0, 1, 2, 3] as Rotation[]) {
      for (const month of [1, 4, 7, 10]) {
        scene.update(0.2);
        scene.draw(stubContext(), {
          ...town,
          rotation,
          view: makeView(rotation),
          month,
          burning: new Set([40, 100, 200]),
          powered: town.tiles.map((_, i) => i % 3 > 0),
          hasRoad: i => i % 5 > 0,
          tornado: { x: 5, y: 5, dx: 1, dy: 0, ticksLeft: 9 },
          crack: { idx: 90, fade: 0.5 }
        });
        scene.drawCursor(stubContext(), 60, true, 'school');
      }
    }
    expect(JSON.stringify(town.tiles)).toBe(before);
  });
});
