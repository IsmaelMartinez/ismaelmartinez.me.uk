/**
 * The little town behind the start card: an authored street plan on a seeded
 * map, so the first thing a visitor sees is what the game grows into. It has
 * its own rng from end to end and never touches the run's.
 */
import { hash01, seededRng } from '../engine';
import type { CityFrame } from './scene';
import { spawnCar, stepCar, type Car } from './traffic';
import { generateTerrain } from './terrain';
import { build, CITY_H, CITY_W, cityIdx, createCity, isRoad, type CityTool } from './tiles';

export function createShowcase(): Omit<CityFrame, 'rotation' | 'view'> & { update(dt: number): void } {
  const rng = seededRng(1989);
  const tiles = createCity();
  generateTerrain(tiles, rng);
  const at = (x: number, y: number) => tiles[cityIdx(x, y)];
  for (let x = 1; x < CITY_W - 1; x++) for (const y of [3, 7, 11]) build(tiles, x, y, 'road');
  for (let y = 3; y < 12; y++) for (const x of [1, 6, 11, 16, 22]) build(tiles, x, y, 'road');
  const landmarks: Record<number, CityTool> = {
    [cityIdx(20, 5)]: 'power',
    [cityIdx(7, 4)]: 'school',
    [cityIdx(12, 10)]: 'firehouse',
    [cityIdx(5, 8)]: 'police',
    [cityIdx(3, 5)]: 'park',
    [cityIdx(9, 5)]: 'park',
    [cityIdx(8, 9)]: 'park'
  };
  for (let y = 2; y < CITY_H - 1; y++) {
    for (let x = 0; x < CITY_W; x++) {
      const i = cityIdx(x, y);
      const tile = at(x, y);
      if (tile.type === 'water' || isRoad(tile.type)) continue;
      if (landmarks[i]) {
        build(tiles, x, y, landmarks[i]);
        continue;
      }
      if (tile.type === 'tree' || hash01(i, 5) < 0.16) continue;
      build(tiles, x, y, x > 16 ? 'ind' : x > 10 ? 'com' : 'res');
      // Denser toward the middle, the way a town grows.
      const pull = 1 - Math.abs(x - 11) / 13;
      tile.level = Math.min(4, Math.max(1, Math.round(pull * 3.2 + hash01(i, 6) * 1.6 - 0.6)));
    }
  }
  let cars: Car[] = [];
  return {
    tiles,
    month: 1,
    get cars() {
      return cars;
    },
    burning: new Set<number>(),
    powered: tiles.map(() => true),
    hasRoad: () => true,
    tornado: null,
    crack: null,
    update(dt) {
      cars = cars.filter(car => stepCar(tiles, car, dt, rng));
      if (cars.length < 14) {
        const car = spawnCar(tiles, rng);
        if (car) cars.push(car);
      }
    }
  };
}
