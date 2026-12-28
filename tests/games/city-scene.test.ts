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
import { createOutskirts, MARGIN } from '../../src/games/city/country';
import { generateTerrain } from '../../src/games/city/terrain';
import { CITY_H, CITY_W, cityIdx, createCity } from '../../src/games/city/tiles';
import { isoProject, seededRng } from '../../src/games/engine';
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

  it('shows how far a service would reach, cut at the edge of the map, and only for a service', () => {
    const town = createShowcase();
    const scene = createCityScene();
    scene.resize(1);
    const view = makeView(0);
    scene.draw(stubContext(), { ...town, rotation: 0, view });
    const corners = (tool: string, i: number) => {
      const c = stubContext();
      const seen: string[] = [];
      c.moveTo = c.lineTo = (x, y) => void seen.push(`${Math.round(x)},${Math.round(y)}`);
      scene.drawCursor(c, i, false, tool);
      return seen;
    };
    const at = (x: number, y: number) => `${Math.round(isoProject(view, x, y).x)},${Math.round(isoProject(view, x, y).y)}`;
    // Six tiles either way of (10, 7) for a school, and the plant's seven run off the top.
    expect(corners('school', cityIdx(10, 7))).toEqual(expect.arrayContaining([at(4, 1), at(17, 1), at(17, 14), at(4, 14)]));
    expect(corners('power', cityIdx(10, 3))).toEqual(expect.arrayContaining([at(3, 0), at(18, 0), at(18, 11), at(3, 11)]));
    expect(corners('road', cityIdx(10, 7))).not.toContain(at(4, 1));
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

describe('the country round the map', () => {
  const maps = Array.from({ length: 60 }, (_, seed) => {
    const tiles = createCity();
    const style = generateTerrain(tiles, seededRng((seed + 1) * 104729));
    return { tiles, style, land: createOutskirts(tiles) };
  });
  const off = (x: number, y: number) => x < 0 || y < 0 || x >= CITY_W || y >= CITY_H;

  it('has open sea on a coast and nowhere else, and green land on every map', () => {
    expect(new Set(maps.map(m => m.style))).toEqual(new Set(['river', 'lake', 'coast']));
    for (const { style, land } of maps) {
      if (style === 'coast') expect(land.sea).not.toBeNull();
      if (style === 'river') expect(land.sea).toBeNull();
      let green = 0;
      let all = 0;
      for (let y = -MARGIN; y < CITY_H + MARGIN; y++) {
        for (let x = -MARGIN; x < CITY_W + MARGIN; x++) {
          if (!off(x, y)) continue;
          all++;
          if (!land.wet(x, y)) green++;
        }
      }
      expect(green / all).toBeGreaterThan(land.sea === null ? 0.7 : 0.4);
    }
  });

  it('carries every river on from the edge to the end of the country in one piece', () => {
    for (const { tiles, land } of maps) {
      if (land.sea !== null) continue;
      for (let y = 0; y < CITY_H; y++) {
        if (tiles[cityIdx(0, y)].type !== 'water') continue;
        expect(land.wet(-1, y)).toBe(true);
        // Only by the sides of tiles: water that meets at a corner is a dam.
        const seen = new Set([`-1,${y}`]);
        const queue: [number, number][] = [[-1, y]];
        let reach = 0;
        for (let at = queue.pop(); at; at = queue.pop()) {
          reach = Math.min(reach, at[0]);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const [nx, ny] = [at[0] + dx, at[1] + dy];
            if (nx >= 0 || nx < -10 || ny < -10 || ny > CITY_H + 10 || seen.has(`${nx},${ny}`) || !land.wet(nx, ny)) continue;
            seen.add(`${nx},${ny}`);
            queue.push([nx, ny]);
          }
        }
        expect(reach).toBeLessThanOrEqual(-6);
      }
    }
  });

  it('stays as the city was founded, whatever is filled in or built at the edge', () => {
    const { tiles, land } = maps.find(m => m.style === 'coast')!;
    const all = () => {
      const out: boolean[] = [];
      for (let y = -4; y < CITY_H + 4; y++) for (let x = -4; x < CITY_W + 4; x++) if (off(x, y)) out.push(land.wet(x, y));
      return out;
    };
    const before = all();
    tiles.forEach(tile => (tile.type = 'empty'));
    expect(all()).toEqual(before);
  });
});
