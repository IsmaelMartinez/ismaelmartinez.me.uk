import { describe, it, expect } from 'vitest';
import { gridNeighbours, chebyshev } from '../../src/games/engine/grid2d';
import { rotatedDims, rotateTile, unrotateTile, rotatePoint } from '../../src/games/engine/iso';
import {
  CITY_W,
  CITY_H,
  MAX_LEVEL,
  DENSE_LEVEL,
  BRIDGE_COST,
  pathBetween,
  refusal,
  FILL_COST,
  createCity,
  canBuild,
  buildCost,
  build,
  cityIdx,
  TOOL_COSTS,
  type CityTile,
  type CityTool
} from '../../src/games/city/tiles';
import {
  carveRiver,
  carveLakes,
  carveCoast,
  plantForests,
  generateTerrain,
  type WaterStyle
} from '../../src/games/city/terrain';
import {
  computePowered,
  computeFireCover,
  computePoliceCover,
  roadAdjacent,
  cityStats,
  computeDemand,
  hasNatureNearby,
  hasSchoolNearby,
  growthStep,
  maxZoneLevel,
  SERVICE_RADIUS,
  CRIME_ONSET_POP,
  RESIDENTS_PER_LEVEL,
  DENSITY_UNLOCK_POP,
  DENSE_DEMAND_MIN,
  COM_JOB_SHARE,
  IND_JOB_SHARE,
  RES_DEMAND_BASE,
  type CityStats
} from '../../src/games/city/simulation';
import {
  monthlyIncome,
  monthlyExpenses,
  solvency,
  SERVICE_COST_PER_CAPITA,
  SERVICE_FREE_ALLOWANCE,
  SERVICE_DENSE_THRESHOLD
} from '../../src/games/city/budget';
import {
  targetCarCount,
  spawnCar,
  stepCar,
  computeCongestion,
  isCongested,
  CONGESTION_THRESHOLD
} from '../../src/games/city/traffic';
import {
  POP_MILESTONES,
  MILESTONE_GRANTS,
  METROPOLIS_INDEX
} from '../../src/games/city/milestones';
import {
  isFlammable,
  ignitionChance,
  startFire,
  stepFires,
  rollEvent,
  sumDemandModifiers,
  CITY_EVENTS,
  BURN_TICKS,
  BURN_TICKS_COVERED,
  EXTINGUISH_CHANCE,
  EVENT_GRACE_MONTHS,
  disasterIntensity,
  DISASTER_GRACE_MONTHS,
  tornadoChance,
  spawnTornado,
  stepTornado,
  wreckTile,
  TORNADO_TICKS,
  quakeChance,
  earthquakeDamage,
  QUAKE_RADIUS,
  type Fire,
  type Tornado
} from '../../src/games/city/disasters';
import { seededRandom } from './seeded-random';
import { musicTier, TIER_FLOORS, TIER_SCENES, CITY_MUSIC } from '../../src/games/city/music';

/**
 * The timeout for the two long-growth tests below. Measured for #440 on
 * 2026-10-02: 1.7 s and 1.4 s with the file run alone, and 4.6 s and 2.6 s
 * in a full suite run on a loaded machine, close to Vitest's 5 s default.
 */
const HEAVY = { timeout: 30000 };

describe('engine grid2d', () => {
  it('respects grid edges for neighbours', () => {
    expect(gridNeighbours(0, 4, 3).sort()).toEqual([1, 4]);
    expect(gridNeighbours(5, 4, 3).sort((a, b) => a - b)).toEqual([1, 4, 6, 9]);
    expect(gridNeighbours(11, 4, 3).sort((a, b) => a - b)).toEqual([7, 10]);
  });

  it('computes chessboard distance', () => {
    const a = cityIdx(3, 3);
    expect(chebyshev(a, cityIdx(3, 3), CITY_W)).toBe(0);
    expect(chebyshev(a, cityIdx(6, 4), CITY_W)).toBe(3);
    expect(chebyshev(a, cityIdx(4, 8), CITY_W)).toBe(5);
  });
});

describe('city tiles', () => {
  it('creates an empty city', () => {
    const tiles = createCity();
    expect(tiles).toHaveLength(CITY_W * CITY_H);
    expect(tiles.every(t => t.type === 'empty' && t.level === 0)).toBe(true);
  });

  it('builds only on empty land and bulldozes only structures', () => {
    const tiles = createCity();
    expect(canBuild(tiles, 2, 2, 'res')).toBe(true);
    expect(canBuild(tiles, 2, 2, 'bulldoze')).toBe(false);
    build(tiles, 2, 2, 'res');
    expect(canBuild(tiles, 2, 2, 'road')).toBe(false);
    expect(canBuild(tiles, 2, 2, 'bulldoze')).toBe(true);
    build(tiles, 2, 2, 'bulldoze');
    expect(tiles[cityIdx(2, 2)].type).toBe('empty');
  });

  it('bulldozing a developed zone resets its level', () => {
    const tiles = createCity();
    build(tiles, 2, 2, 'res');
    tiles[cityIdx(2, 2)].level = 3;
    build(tiles, 2, 2, 'bulldoze');
    expect(tiles[cityIdx(2, 2)].level).toBe(0);
  });

  it('prices every tool', () => {
    expect(TOOL_COSTS.power).toBe(500);
    expect(TOOL_COSTS.bulldoze).toBe(0);
  });
});

describe('city simulation', () => {
  it('powers tiles within the plant radius only', () => {
    const tiles = createCity();
    build(tiles, 5, 5, 'power');
    const powered = computePowered(tiles);
    expect(powered[cityIdx(5, 5)]).toBe(true);
    expect(powered[cityIdx(5 + SERVICE_RADIUS.power, 5)]).toBe(true);
    expect(powered[cityIdx(5 + SERVICE_RADIUS.power + 1, 5)]).toBe(false);
  });

  it('detects road adjacency', () => {
    const tiles = createCity();
    build(tiles, 3, 3, 'road');
    expect(roadAdjacent(tiles, cityIdx(4, 3))).toBe(true);
    expect(roadAdjacent(tiles, cityIdx(5, 3))).toBe(false);
  });

  it('aggregates population and jobs from zone levels', () => {
    const tiles = createCity();
    build(tiles, 1, 1, 'res');
    tiles[cityIdx(1, 1)].level = 2;
    build(tiles, 2, 1, 'com');
    tiles[cityIdx(2, 1)].level = 1;
    build(tiles, 3, 1, 'ind');
    tiles[cityIdx(3, 1)].level = 3;
    const stats = cityStats(tiles);
    expect(stats.population).toBe(2 * RESIDENTS_PER_LEVEL);
    expect(stats.jobs).toBe(6 + 24);
  });

  it('bootstraps a fresh city with residential demand only', () => {
    const demand = computeDemand(cityStats(createCity()));
    expect(demand.res).toBeGreaterThan(0);
    expect(demand.com).toBeLessThanOrEqual(0);
    expect(demand.ind).toBeLessThanOrEqual(0);
  });

  it('grows a serviced residential zone when demand is positive', () => {
    const tiles = createCity();
    build(tiles, 5, 5, 'power');
    build(tiles, 6, 6, 'road');
    build(tiles, 6, 5, 'res');
    const result = growthStep(tiles, () => 0); // random()=0 < growth probability
    expect(tiles[cityIdx(6, 5)].level).toBe(1);
    expect(result.grown).toEqual([cityIdx(6, 5)]);
    expect(result.decayed).toEqual([]);
  });

  it('does not grow zones without road or power', () => {
    const tiles = createCity();
    build(tiles, 5, 5, 'power');
    build(tiles, 6, 5, 'res'); // powered but no road
    build(tiles, 20, 12, 'road');
    build(tiles, 21, 12, 'res'); // road but unpowered
    growthStep(tiles, () => 0.99);
    expect(tiles[cityIdx(6, 5)].level).toBe(0);
    expect(tiles[cityIdx(21, 12)].level).toBe(0);

    // random()=0 also triggers decay of unserviced developed zones
    tiles[cityIdx(21, 12)].level = 2;
    growthStep(tiles, () => 0);
    expect(tiles[cityIdx(21, 12)].level).toBe(1);
  });

  it('gates level-2 residential on nearby nature (park, forest, or water)', () => {
    const tiles = createCity();
    build(tiles, 5, 5, 'power');
    build(tiles, 6, 6, 'road');
    build(tiles, 6, 5, 'res');
    tiles[cityIdx(6, 5)].level = 1;
    // Big job surplus to guarantee positive res demand
    build(tiles, 7, 6, 'ind');
    tiles[cityIdx(7, 6)].level = 3;
    growthStep(tiles, () => 0);
    expect(tiles[cityIdx(6, 5)].level).toBe(1);
    tiles[cityIdx(5, 4)].type = 'tree'; // forest counts as nature
    growthStep(tiles, () => 0);
    expect(tiles[cityIdx(6, 5)].level).toBe(2);
  });

  it('gates top-level residential on a nearby school', () => {
    const tiles = createCity();
    build(tiles, 5, 5, 'power');
    build(tiles, 6, 6, 'road');
    build(tiles, 6, 5, 'res');
    build(tiles, 5, 4, 'park');
    tiles[cityIdx(6, 5)].level = MAX_LEVEL - 1;
    build(tiles, 7, 6, 'ind');
    tiles[cityIdx(7, 6)].level = 3;
    growthStep(tiles, () => 0);
    expect(tiles[cityIdx(6, 5)].level).toBe(MAX_LEVEL - 1);
    build(tiles, 3, 3, 'school');
    growthStep(tiles, () => 0);
    expect(tiles[cityIdx(6, 5)].level).toBe(MAX_LEVEL);
  });

  it('detects nature and school coverage by radius', () => {
    const tiles = createCity();
    tiles[cityIdx(4, 4)].type = 'water';
    expect(hasNatureNearby(tiles, cityIdx(6, 6))).toBe(true);
    expect(hasNatureNearby(tiles, cityIdx(8, 8))).toBe(false);
    // Bridging the water keeps the riverfront bonus
    build(tiles, 4, 4, 'road');
    expect(tiles[cityIdx(4, 4)].type).toBe('bridge');
    expect(hasNatureNearby(tiles, cityIdx(6, 6))).toBe(true);
    build(tiles, 10, 10, 'school');
    expect(hasSchoolNearby(tiles, cityIdx(12, 12))).toBe(true);
    expect(hasSchoolNearby(tiles, cityIdx(0, 0))).toBe(false);
  });

  it('applies event demand modifiers before clamping', () => {
    const stats = cityStats(createCity());
    const base = computeDemand(stats);
    const boosted = computeDemand(stats, { com: 30, ind: -10 });
    expect(boosted.com).toBe(base.com + 30);
    expect(boosted.ind).toBe(base.ind - 10);
    expect(computeDemand(stats, { res: 500 }).res).toBe(50); // still clamped
  });
});

describe('city terrain', () => {
  it('carves a river that reaches both edges without gaps', () => {
    const tiles = createCity();
    carveRiver(tiles, seededRandom(7));
    const waterInColumn = (x: number) =>
      Array.from({ length: CITY_H }, (_, y) => tiles[cityIdx(x, y)].type).filter(t => t === 'water').length;
    for (let x = 0; x < CITY_W; x++) expect(waterInColumn(x)).toBeGreaterThan(0);
  });

  it('plants forests only on empty land', () => {
    const tiles = createCity();
    carveRiver(tiles, seededRandom(3));
    const waterBefore = tiles.filter(t => t.type === 'water').length;
    plantForests(tiles, seededRandom(9));
    expect(tiles.filter(t => t.type === 'water').length).toBe(waterBefore);
    expect(tiles.filter(t => t.type === 'tree').length).toBeGreaterThan(0);
  });

  it('carves a vertical river that reaches top and bottom without gaps', () => {
    const tiles = createCity();
    carveRiver(tiles, seededRandom(7), true);
    const waterInRow = (y: number) =>
      Array.from({ length: CITY_W }, (_, x) => tiles[cityIdx(x, y)].type).filter(t => t === 'water').length;
    for (let y = 0; y < CITY_H; y++) expect(waterInRow(y)).toBeGreaterThan(0);
  });

  it('grows lakes of a sensible size', () => {
    for (const seed of [1, 8, 15, 22, 29]) {
      const tiles = createCity();
      carveLakes(tiles, seededRandom(seed));
      const water = tiles.filter(t => t.type === 'water').length;
      expect(water).toBeGreaterThanOrEqual(6);
      expect(water).toBeLessThanOrEqual(30);
    }
  });

  it('floods a single edge with a coastline', () => {
    for (const seed of [2, 9, 16, 23, 30]) {
      const tiles = createCity();
      carveCoast(tiles, seededRandom(seed));
      const water: { x: number; y: number }[] = [];
      tiles.forEach((t, i) => {
        if (t.type === 'water') water.push({ x: i % CITY_W, y: Math.floor(i / CITY_W) });
      });
      expect(water.length).toBeGreaterThanOrEqual(Math.min(CITY_W, CITY_H));
      // Every water tile hugs a board edge (coast depth never exceeds 4).
      for (const { x, y } of water) {
        const edgeDist = Math.min(x, y, CITY_W - 1 - x, CITY_H - 1 - y);
        expect(edgeDist).toBeLessThan(4);
      }
    }
  });

  it('generates deterministic terrain from a seeded random', () => {
    const a = createCity();
    const b = createCity();
    generateTerrain(a, seededRandom(11));
    generateTerrain(b, seededRandom(11));
    expect(a).toEqual(b);
  });

  it('rolls varied water styles while always leaving plenty of buildable land', () => {
    const styles = new Set<WaterStyle>();
    // Seeds spread by a large prime: the LCG's first draw (the style roll)
    // barely moves across small consecutive seeds.
    for (let seed = 1; seed <= 40; seed++) {
      const tiles = createCity();
      styles.add(generateTerrain(tiles, seededRandom(seed * 104729)));
      const water = tiles.filter(t => t.type === 'water').length;
      const empty = tiles.filter(t => t.type === 'empty').length;
      expect(water).toBeGreaterThanOrEqual(6);
      expect(water).toBeLessThanOrEqual(100);
      expect(empty).toBeGreaterThanOrEqual(180);
    }
    expect(styles).toEqual(new Set(['river', 'lake', 'coast']));
  });
});

describe('city bridges', () => {
  it('allows only roads on water, priced as bridges', () => {
    const tiles = createCity();
    tiles[cityIdx(4, 4)].type = 'water';
    expect(canBuild(tiles, 4, 4, 'res')).toBe(false);
    expect(canBuild(tiles, 4, 4, 'park')).toBe(false);
    expect(canBuild(tiles, 4, 4, 'bulldoze')).toBe(false);
    expect(canBuild(tiles, 4, 4, 'road')).toBe(true);
    expect(buildCost(tiles, 4, 4, 'road')).toBe(BRIDGE_COST);
    expect(buildCost(tiles, 5, 4, 'road')).toBe(TOOL_COSTS.road);
  });

  it('builds bridges over water and restores water when demolished', () => {
    const tiles = createCity();
    tiles[cityIdx(4, 4)].type = 'water';
    build(tiles, 4, 4, 'road');
    expect(tiles[cityIdx(4, 4)].type).toBe('bridge');
    expect(roadAdjacent(tiles, cityIdx(5, 4))).toBe(true);
    build(tiles, 4, 4, 'bulldoze');
    expect(tiles[cityIdx(4, 4)].type).toBe('water');
  });

  it('lets cars drive across bridges', () => {
    const tiles = createCity();
    build(tiles, 3, 3, 'road');
    tiles[cityIdx(4, 3)].type = 'bridge';
    build(tiles, 5, 3, 'road');
    const random = seededRandom(5);
    const car = spawnCar(tiles, random)!;
    expect(car).not.toBeNull();
    for (let i = 0; i < 100; i++) expect(stepCar(tiles, car, 0.1, random)).toBe(true);
  });

  it('only allows filling water, priced flat', () => {
    const tiles = createCity();
    tiles[cityIdx(4, 4)].type = 'water';
    expect(canBuild(tiles, 4, 4, 'fill')).toBe(true);
    expect(canBuild(tiles, 5, 4, 'fill')).toBe(false); // empty land, nothing to fill
    expect(buildCost(tiles, 4, 4, 'fill')).toBe(FILL_COST);
  });

  it('permanently converts filled water to empty land', () => {
    const tiles = createCity();
    tiles[cityIdx(4, 4)].type = 'water';
    build(tiles, 4, 4, 'fill');
    expect(tiles[cityIdx(4, 4)].type).toBe('empty');
    expect(canBuild(tiles, 4, 4, 'res')).toBe(true);
    // Unlike a bridge, bulldozing filled land does not bring the river back
    expect(canBuild(tiles, 4, 4, 'bulldoze')).toBe(false);
  });
});

describe('city disasters', () => {
  function firePlayground() {
    const tiles = createCity();
    build(tiles, 5, 5, 'ind');
    tiles[cityIdx(5, 5)].level = 2;
    build(tiles, 6, 5, 'res');
    tiles[cityIdx(6, 5)].level = 1;
    tiles[cityIdx(5, 6)].type = 'tree';
    return tiles;
  }

  it('classifies flammable tiles', () => {
    const tiles = firePlayground();
    expect(isFlammable(tiles[cityIdx(5, 5)])).toBe(true); // developed industry
    expect(isFlammable(tiles[cityIdx(5, 6)])).toBe(true); // tree
    expect(isFlammable({ type: 'school', level: 0 })).toBe(true);
    expect(isFlammable({ type: 'firehouse', level: 0 })).toBe(true);
    expect(isFlammable({ type: 'res', level: 0 })).toBe(false); // undeveloped zone
    expect(isFlammable({ type: 'road', level: 0 })).toBe(false);
    expect(isFlammable({ type: 'water', level: 0 })).toBe(false);
    expect(isFlammable({ type: 'power', level: 0 })).toBe(false); // fireproof by design
  });

  it('burns civic buildings down to rubble', () => {
    const tiles = createCity();
    build(tiles, 5, 5, 'school');
    const cover = tiles.map(() => false);
    const result = stepFires(tiles, [{ idx: cityIdx(5, 5), ticks: 1 }], cover, () => 0.999);
    expect(result.burnedOut).toEqual([cityIdx(5, 5)]);
    expect(tiles[cityIdx(5, 5)].type).toBe('rubble');
  });

  it('scales ignition chance with flammable tiles, halved under fire cover', () => {
    const empty = createCity();
    expect(ignitionChance(empty, empty.map(() => false))).toBe(0);
    const tiles = firePlayground();
    // ind level 2 weighs 3, res level 1 and tree weigh 1 each
    expect(ignitionChance(tiles, tiles.map(() => false))).toBeCloseTo(5 * 0.0004);
    expect(ignitionChance(tiles, tiles.map(() => true))).toBeCloseTo(2.5 * 0.0004);
  });

  it('starts fires on flammable tiles, burning shorter under fire cover', () => {
    const tiles = firePlayground();
    const noCover = tiles.map(() => false);
    const fire = startFire(tiles, noCover, () => 0)!;
    expect(isFlammable(tiles[fire.idx])).toBe(true);
    expect(fire.ticks).toBe(BURN_TICKS);
    const covered = tiles.map(() => true);
    expect(startFire(tiles, covered, () => 0)!.ticks).toBe(BURN_TICKS_COVERED);
    expect(startFire(createCity(), noCover, () => 0)).toBeNull();
  });

  it('spreads to flammable neighbours and burns tiles down', () => {
    const tiles = firePlayground();
    const cover = tiles.map(() => false);
    let fires: Fire[] = [{ idx: cityIdx(5, 5), ticks: 1 }];
    // random()=0 → guaranteed spread to both flammable neighbours; the
    // source burns out this tick and leaves rubble.
    const result = stepFires(tiles, fires, cover, () => 0);
    expect(result.burnedOut).toEqual([cityIdx(5, 5)]);
    expect(tiles[cityIdx(5, 5)].type).toBe('rubble');
    expect(tiles[cityIdx(5, 5)].level).toBe(0);
    expect(result.spread.sort((a, b) => a - b)).toEqual([cityIdx(6, 5), cityIdx(5, 6)].sort((a, b) => a - b));
    expect(result.fires).toHaveLength(2);

    // Burn everything down: trees vanish, buildings leave rubble
    fires = result.fires;
    for (let i = 0; i < BURN_TICKS + 1; i++) {
      fires = stepFires(tiles, fires, cover, () => 0.999).fires;
    }
    expect(fires).toHaveLength(0);
    expect(tiles[cityIdx(6, 5)].type).toBe('rubble');
    expect(tiles[cityIdx(5, 6)].type).toBe('empty');
  });

  it('dampens spread when either side of the boundary has fire cover', () => {
    const tiles = firePlayground();
    // Cover the flammable neighbours but not the burning source, so the fire
    // isn't simply put out — the covered boundary should still dampen the jump.
    const cover = tiles.map((_, i) => i === cityIdx(6, 5) || i === cityIdx(5, 6));
    // 0.15 sits between SPREAD_CHANCE_COVERED (0.08) and SPREAD_CHANCE (0.22):
    // without the neighbour-side dampening the fire would jump
    const result = stepFires(tiles, [{ idx: cityIdx(5, 5), ticks: 5 }], cover, () => 0.15);
    expect(result.spread).toEqual([]);
    const uncovered = tiles.map(() => false);
    const unprotected = stepFires(tiles, [{ idx: cityIdx(5, 5), ticks: 5 }], uncovered, () => 0.15);
    expect(unprotected.spread.length).toBeGreaterThan(0);
  });

  it('sends fire crews to put covered fires out, sparing the tile', () => {
    const tiles = firePlayground();
    const covered = tiles.map(() => true);
    // A roll below EXTINGUISH_CHANCE means the crews reach it this tick: the
    // fire is out, the tile untouched, and a fire being fought never spreads.
    const roll = EXTINGUISH_CHANCE / 2;
    const out = stepFires(tiles, [{ idx: cityIdx(5, 5), ticks: 5 }], covered, () => roll);
    expect(out.extinguished).toEqual([cityIdx(5, 5)]);
    expect(out.fires).toEqual([]);
    expect(out.burnedOut).toEqual([]);
    expect(out.spread).toEqual([]);
    expect(tiles[cityIdx(5, 5)].type).toBe('ind'); // saved, not burnt to rubble
    expect(tiles[cityIdx(5, 5)].level).toBe(2);

    // A roll at/above the chance means the crews miss it this tick: it behaves
    // like an ordinary covered fire and just loses one tick.
    const missed = stepFires(tiles, [{ idx: cityIdx(5, 5), ticks: 5 }], covered, () => 0.999);
    expect(missed.extinguished).toEqual([]);
    expect(missed.fires).toEqual([{ idx: cityIdx(5, 5), ticks: 4 }]);

    // An uncovered fire gets no help and always burns to the end.
    const uncovered = tiles.map(() => false);
    const doomed = stepFires(tiles, [{ idx: cityIdx(5, 5), ticks: 1 }], uncovered, () => roll);
    expect(doomed.extinguished).toEqual([]);
    expect(doomed.burnedOut).toEqual([cityIdx(5, 5)]);
  });

  it('protects a just-extinguished tile from same-tick reignition by a neighbour', () => {
    const tiles = firePlayground();
    // Two adjacent fires: the industry tile is covered (crews reach it), the
    // residential neighbour is not (it keeps burning and tries to spread).
    const cover = tiles.map((_, i) => i === cityIdx(5, 5));
    // random()=0 extinguishes the covered fire and would spread the uncovered
    // one to every flammable neighbour — including the tile just put out.
    const result = stepFires(
      tiles,
      [{ idx: cityIdx(5, 5), ticks: 5 }, { idx: cityIdx(6, 5), ticks: 5 }],
      cover,
      () => 0
    );
    expect(result.extinguished).toContain(cityIdx(5, 5));
    // The neighbour must not reignite the saved tile the same tick.
    expect(result.spread).not.toContain(cityIdx(5, 5));
    expect(result.fires.some(f => f.idx === cityIdx(5, 5))).toBe(false);
    expect(tiles[cityIdx(5, 5)].type).toBe('ind'); // saved, still standing
  });

  it('never spreads when random rolls high, and drops bulldozed fires', () => {
    const tiles = firePlayground();
    const cover = tiles.map(() => false);
    const result = stepFires(tiles, [{ idx: cityIdx(5, 5), ticks: 5 }], cover, () => 0.999);
    expect(result.spread).toEqual([]);
    expect(result.fires).toHaveLength(1);

    build(tiles, 5, 5, 'bulldoze');
    const after = stepFires(tiles, result.fires, cover, () => 0);
    expect(after.fires).toEqual([]);
    expect(after.burnedOut).toEqual([]);
  });

  it('rubble blocks building until bulldozed', () => {
    const tiles = createCity();
    tiles[cityIdx(2, 2)].type = 'rubble';
    expect(canBuild(tiles, 2, 2, 'res')).toBe(false);
    expect(canBuild(tiles, 2, 2, 'bulldoze')).toBe(true);
    build(tiles, 2, 2, 'bulldoze');
    expect(canBuild(tiles, 2, 2, 'res')).toBe(true);
  });

  it('computes fire-station coverage', () => {
    const tiles = createCity();
    build(tiles, 5, 5, 'firehouse');
    const cover = computeFireCover(tiles);
    expect(cover[cityIdx(5, 5)]).toBe(true);
    expect(cover[cityIdx(11, 5)]).toBe(true);
    expect(cover[cityIdx(12, 5)]).toBe(false);
  });

  it('rolls no events during the grace period, then from the event table', () => {
    expect(rollEvent(EVENT_GRACE_MONTHS, () => 0)).toBeNull();
    expect(rollEvent(EVENT_GRACE_MONTHS + 1, () => 0.99)).toBeNull(); // failed chance roll
    const event = rollEvent(EVENT_GRACE_MONTHS + 1, () => 0);
    expect(event).toBe(CITY_EVENTS[0]);
  });

  it('sums demand modifiers across active events', () => {
    const festival = CITY_EVENTS.find(e => e.id === 'festival')!;
    const strike = CITY_EVENTS.find(e => e.id === 'strike')!;
    const total = sumDemandModifiers([
      { event: festival, monthsLeft: 2 },
      { event: strike, monthsLeft: 1 }
    ]);
    expect(total).toEqual({ res: 15, com: 20, ind: -30 });
    expect(sumDemandModifiers([])).toEqual({});
  });
});

describe('view rotation', () => {
  it('swaps dimensions on quarter turns', () => {
    expect(rotatedDims(24, 14, 0)).toEqual({ w: 24, h: 14 });
    expect(rotatedDims(24, 14, 1)).toEqual({ w: 14, h: 24 });
    expect(rotatedDims(24, 14, 2)).toEqual({ w: 24, h: 14 });
    expect(rotatedDims(24, 14, 3)).toEqual({ w: 14, h: 24 });
  });

  it('rotateTile and unrotateTile are inverses over the whole grid', () => {
    for (let rot = 0; rot < 4; rot++) {
      for (let y = 0; y < CITY_H; y++) {
        for (let x = 0; x < CITY_W; x++) {
          const v = rotateTile(x, y, CITY_W, CITY_H, rot);
          const dims = rotatedDims(CITY_W, CITY_H, rot);
          expect(v.x).toBeGreaterThanOrEqual(0);
          expect(v.x).toBeLessThan(dims.w);
          expect(v.y).toBeGreaterThanOrEqual(0);
          expect(v.y).toBeLessThan(dims.h);
          expect(unrotateTile(v.x, v.y, CITY_W, CITY_H, rot)).toEqual({ x, y });
        }
      }
    }
  });

  it('keeps fractional points inside their rotated tile', () => {
    for (let rot = 0; rot < 4; rot++) {
      const v = rotateTile(3, 7, CITY_W, CITY_H, rot);
      const p = rotatePoint(3.25, 7.75, CITY_W, CITY_H, rot);
      expect(Math.floor(p.tx)).toBe(v.x);
      expect(Math.floor(p.ty)).toBe(v.y);
    }
  });
});

describe('city budget', () => {
  it('taxes residents and jobs', () => {
    expect(monthlyIncome({ population: 100, jobs: 40, comJobs: 16, indJobs: 24 })).toBe(190);
  });

  it('charges upkeep for infrastructure only', () => {
    const tiles = createCity();
    build(tiles, 0, 0, 'road');
    build(tiles, 1, 0, 'road');
    build(tiles, 2, 0, 'power');
    build(tiles, 3, 0, 'park');
    build(tiles, 4, 0, 'res');
    expect(monthlyExpenses(tiles)).toBe(1 + 1 + 40 + 3);
  });

  it('charges upkeep for services and bridges', () => {
    const tiles = createCity();
    build(tiles, 0, 0, 'school');
    build(tiles, 1, 0, 'firehouse');
    tiles[cityIdx(2, 0)].type = 'water';
    build(tiles, 2, 0, 'road'); // becomes a bridge
    expect(monthlyExpenses(tiles)).toBe(15 + 12 + 3);
  });
});

describe('city traffic', () => {
  it('scales car count with population, capped', () => {
    expect(targetCarCount(0)).toBe(0);
    expect(targetCarCount(80)).toBe(2);
    expect(targetCarCount(100000)).toBe(14);
  });

  it('spawns cars only when a drivable road exists', () => {
    const tiles = createCity();
    expect(spawnCar(tiles, seededRandom())).toBeNull();
    build(tiles, 3, 3, 'road');
    // A single isolated road tile has no exit, so still nothing to drive
    expect(spawnCar(tiles, seededRandom())).toBeNull();
    build(tiles, 4, 3, 'road');
    const car = spawnCar(tiles, seededRandom());
    expect(car).not.toBeNull();
    expect(tiles[car!.from].type).toBe('road');
    expect(tiles[car!.to].type).toBe('road');
  });

  it('keeps cars on the road network as they wander', () => {
    const tiles = createCity();
    for (let x = 2; x <= 8; x++) build(tiles, x, 3, 'road');
    for (let y = 3; y <= 7; y++) build(tiles, 5, y, 'road');
    const random = seededRandom(7);
    const car = spawnCar(tiles, random)!;
    for (let i = 0; i < 200; i++) {
      expect(stepCar(tiles, car, 0.1, random)).toBe(true);
      expect(tiles[car.from].type).toBe('road');
      expect(tiles[car.to].type).toBe('road');
      expect(car.progress).toBeGreaterThanOrEqual(0);
      expect(car.progress).toBeLessThan(1);
    }
  });

  it('despawns cars when their road is bulldozed', () => {
    const tiles = createCity();
    build(tiles, 3, 3, 'road');
    build(tiles, 4, 3, 'road');
    const car = spawnCar(tiles, seededRandom())!;
    build(tiles, car.to % CITY_W, Math.floor(car.to / CITY_W), 'bulldoze');
    expect(stepCar(tiles, car, 0.1, seededRandom())).toBe(false);
  });
});

describe('city chaos — difficulty ramp', () => {
  it('holds all disasters back through the grace months', () => {
    expect(disasterIntensity(1, 5000)).toBe(0);
    expect(disasterIntensity(DISASTER_GRACE_MONTHS, 5000)).toBe(0);
    expect(tornadoChance(disasterIntensity(4, 0))).toBe(0);
    expect(quakeChance(disasterIntensity(4, 0))).toBe(0);
  });

  it('ramps with the city age and size and caps at 1', () => {
    const young = disasterIntensity(DISASTER_GRACE_MONTHS + 2, 100);
    const older = disasterIntensity(DISASTER_GRACE_MONTHS + 20, 100);
    const bigger = disasterIntensity(DISASTER_GRACE_MONTHS + 20, 1200);
    expect(young).toBeGreaterThan(0);
    expect(older).toBeGreaterThan(young);
    expect(bigger).toBeGreaterThan(older);
    expect(disasterIntensity(999, 999999)).toBeLessThanOrEqual(1);
  });
});

describe('city chaos — tornado', () => {
  it('touches down on an edge with a heading into the map', () => {
    for (let seed = 1; seed < 20; seed++) {
      const t = spawnTornado(seededRandom(seed));
      expect(t.ticksLeft).toBe(TORNADO_TICKS);
      expect(t.x).toBeGreaterThanOrEqual(0);
      expect(t.x).toBeLessThan(CITY_W);
      expect(t.y).toBeGreaterThanOrEqual(0);
      expect(t.y).toBeLessThan(CITY_H);
      // At least one axis carries real speed
      expect(Math.abs(t.dx) + Math.abs(t.dy)).toBeGreaterThan(0.5);
    }
  });

  it('knocks a developed zone down one level, to rubble at level 1', () => {
    const tall = { type: 'res' as const, level: 3 };
    expect(wreckTile(tall)).toBe(true);
    expect(tall.level).toBe(2);
    const shack = { type: 'com' as const, level: 1 };
    expect(wreckTile(shack)).toBe(true);
    expect(shack.type).toBe('rubble');
  });

  it('flattens civic buildings, tears out trees, and spares power/roads/water', () => {
    for (const type of ['school', 'firehouse', 'police', 'park'] as const) {
      const civic = { type, level: 0 };
      expect(wreckTile(civic), type).toBe(true);
      expect(civic.type).toBe('rubble');
    }
    const tree = { type: 'tree' as const, level: 0 };
    expect(wreckTile(tree)).toBe(true);
    expect(tree.type).toBe('empty');
    for (const type of ['power', 'road', 'water', 'bridge', 'empty', 'rubble'] as const) {
      const tile = { type, level: 0 };
      expect(wreckTile(tile), type).toBe(false);
      expect(tile.type).toBe(type);
    }
  });

  it('drifts along its heading, wrecking what it passes over', () => {
    const tiles = createCity();
    build(tiles, 6, 5, 'res');
    tiles[cityIdx(6, 5)].level = 2;
    const tornado: Tornado = { x: 5, y: 5, dx: 1, dy: 0, ticksLeft: 10 };
    // Zero jitter: random() always 0.5
    const step = stepTornado(tiles, tornado, () => 0.5);
    expect(step.tornado?.x).toBe(6);
    expect(step.wrecked).toEqual([cityIdx(6, 5)]);
    expect(tiles[cityIdx(6, 5)].level).toBe(1);
  });

  it('blows out when its clock runs down or it leaves the map', () => {
    const tiles = createCity();
    const dying: Tornado = { x: 5, y: 5, dx: 0, dy: 0, ticksLeft: 1 };
    expect(stepTornado(tiles, dying, () => 0.5).tornado).toBeNull();
    const leaving: Tornado = { x: CITY_W - 0.2, y: 5, dx: 2, dy: 0, ticksLeft: 10 };
    expect(stepTornado(tiles, leaving, () => 0.5).tornado).toBeNull();
  });
});

describe('city chaos — earthquake', () => {
  function developedCity() {
    const tiles = createCity();
    for (let x = 2; x < 20; x++) {
      for (let y = 2; y < 12; y++) {
        build(tiles, x, y, 'res');
        tiles[cityIdx(x, y)].level = 2;
      }
    }
    return tiles;
  }

  it('damages tiles only within the radius of the epicentre', () => {
    const tiles = developedCity();
    const quake = earthquakeDamage(tiles, seededRandom(7));
    expect(quake.damaged.length).toBeGreaterThan(0);
    for (const i of quake.damaged) {
      expect(chebyshev(quake.epicentre, i, CITY_W)).toBeLessThanOrEqual(QUAKE_RADIUS);
    }
  });

  it('only ignites tiles that can actually burn', () => {
    const tiles = developedCity();
    const quake = earthquakeDamage(tiles, seededRandom(11));
    for (const i of quake.ignited) {
      expect(isFlammable(tiles[i])).toBe(true);
    }
  });

  it('finds nothing to break in an empty city', () => {
    const tiles = createCity();
    const quake = earthquakeDamage(tiles, seededRandom(3));
    expect(quake.damaged).toEqual([]);
    expect(quake.ignited).toEqual([]);
  });
});

describe('city density (level-4 zones)', () => {
  it('caps zones at MAX_LEVEL until the population unlock', () => {
    expect(maxZoneLevel({ population: 0, comJobs: 0, indJobs: 0, jobs: 0 })).toBe(MAX_LEVEL);
    expect(
      maxZoneLevel({ population: DENSITY_UNLOCK_POP - 1, comJobs: 0, indJobs: 0, jobs: 0 })
    ).toBe(MAX_LEVEL);
    expect(
      maxZoneLevel({ population: DENSITY_UNLOCK_POP, comJobs: 0, indJobs: 0, jobs: 0 })
    ).toBe(DENSE_LEVEL);
  });

  /** A serviced res tile at MAX_LEVEL inside a metropolis with hot demand. */
  function metropolis() {
    const tiles = createCity();
    build(tiles, 5, 5, 'power');
    build(tiles, 6, 6, 'road');
    build(tiles, 6, 5, 'res');
    build(tiles, 5, 4, 'park');
    build(tiles, 3, 3, 'school');
    // A thriving late-game city keeps a police station: past CRIME_ONSET_POP an
    // unpoliced developed district would bleed to crime, so densification (a
    // late-game reward) assumes the safety pillar is in place.
    build(tiles, 6, 4, 'police');
    tiles[cityIdx(6, 5)].level = MAX_LEVEL;
    // Backdrop population and jobs (need not be serviced to count in stats):
    // enough residents to clear the unlock and enough jobs for hot res demand.
    for (let x = 10; x < 22; x++) {
      build(tiles, x, 2, 'res');
      tiles[cityIdx(x, 2)].level = 8;
      build(tiles, x, 10, 'ind');
      tiles[cityIdx(x, 10)].level = 11;
    }
    return tiles;
  }

  it('lets a serviced zone densify to level 4 in a big city with hot demand', () => {
    const tiles = metropolis();
    const stats = cityStats(tiles);
    expect(stats.population).toBeGreaterThanOrEqual(DENSITY_UNLOCK_POP);
    expect(computeDemand(stats).res).toBeGreaterThanOrEqual(DENSE_DEMAND_MIN);
    growthStep(tiles, () => 0);
    expect(tiles[cityIdx(6, 5)].level).toBe(DENSE_LEVEL);
    // And DENSE_LEVEL is the ceiling — another tick must not exceed it.
    growthStep(tiles, () => 0);
    expect(tiles[cityIdx(6, 5)].level).toBe(DENSE_LEVEL);
  });

  it('refuses to densify while the city is still small', () => {
    const tiles = createCity();
    build(tiles, 5, 5, 'power');
    build(tiles, 6, 6, 'road');
    build(tiles, 6, 5, 'res');
    build(tiles, 5, 4, 'park');
    build(tiles, 3, 3, 'school');
    tiles[cityIdx(6, 5)].level = MAX_LEVEL;
    build(tiles, 7, 6, 'ind');
    tiles[cityIdx(7, 6)].level = 3;
    growthStep(tiles, () => 0);
    expect(tiles[cityIdx(6, 5)].level).toBe(MAX_LEVEL);
  });
});

describe('city police and crime', () => {
  it('prices and bills the police station', () => {
    expect(TOOL_COSTS.police).toBe(275);
    const tiles = createCity();
    build(tiles, 0, 0, 'police');
    build(tiles, 5, 0, 'firehouse');
    // Infrastructure upkeep only (no stats): police 14 + firehouse 12.
    expect(monthlyExpenses(tiles)).toBe(14 + 12);
  });

  it('covers tiles within reach of a station and no further', () => {
    const tiles = createCity();
    build(tiles, 5, 5, 'police');
    const cover = computePoliceCover(tiles);
    expect(cover[cityIdx(5, 5)]).toBe(true);
    expect(cover[cityIdx(5 + SERVICE_RADIUS.police, 5)]).toBe(true);
    expect(cover[cityIdx(5 + SERVICE_RADIUS.police + 1, 5)]).toBe(false);
  });

  // A serviced, developed res tile plus enough backdrop residents to cross
  // CRIME_ONSET_POP while staying under the densification unlock, so the tile
  // can only lose ground to crime, never gain a level this tick.
  function exposedCity() {
    const tiles = createCity();
    build(tiles, 5, 5, 'power');
    build(tiles, 6, 6, 'road');
    build(tiles, 6, 5, 'res');
    tiles[cityIdx(6, 5)].level = 3;
    // Four backdrop blocks, not five: crime starts at 250 and densification
    // now unlocks at 300, so the window this fixture has to sit inside is
    // 50 residents wide.
    for (let x = 10; x < 14; x++) {
      build(tiles, x, 2, 'res');
      tiles[cityIdx(x, 2)].level = 8;
    }
    return tiles;
  }

  it('bleeds a developed, unpoliced district once the city is large', () => {
    const tiles = exposedCity();
    const stats = cityStats(tiles);
    expect(stats.population).toBeGreaterThanOrEqual(CRIME_ONSET_POP);
    expect(stats.population).toBeLessThan(DENSITY_UNLOCK_POP);
    // random()=0 clears any positive crime chance.
    const result = growthStep(tiles, () => 0);
    expect(result.crimeDecayed).toContain(cityIdx(6, 5));
    expect(tiles[cityIdx(6, 5)].level).toBe(2);
  });

  it('holds the district when a police station is in reach', () => {
    const tiles = exposedCity();
    build(tiles, 6, 4, 'police');
    const result = growthStep(tiles, () => 0);
    expect(result.crimeDecayed).toHaveLength(0);
    expect(tiles[cityIdx(6, 5)].level).toBe(3);
  });

  it('never touches a small city, even unpoliced', () => {
    const tiles = createCity();
    build(tiles, 5, 5, 'power');
    build(tiles, 6, 6, 'road');
    build(tiles, 6, 5, 'res');
    tiles[cityIdx(6, 5)].level = 3;
    const stats = cityStats(tiles);
    expect(stats.population).toBeLessThan(CRIME_ONSET_POP);
    const result = growthStep(tiles, () => 0);
    expect(result.crimeDecayed).toHaveLength(0);
    expect(tiles[cityIdx(6, 5)].level).toBe(3);
  });
});

describe('city per-capita running costs', () => {
  it('bills population past the free allowance only when stats are supplied', () => {
    const tiles = createCity();
    build(tiles, 0, 0, 'road');
    build(tiles, 1, 0, 'power');
    const tileBill = 1 + 40;
    // No stats → infrastructure upkeep only (the back-compat path).
    expect(monthlyExpenses(tiles)).toBe(tileBill);
    // Population past the allowance is billed per-capita.
    const stats = { population: 300, comJobs: 60, indJobs: 90, jobs: 150 };
    const billed = 300 + 150 - SERVICE_FREE_ALLOWANCE;
    expect(monthlyExpenses(tiles, stats)).toBe(tileBill + Math.round(billed * SERVICE_COST_PER_CAPITA));
    // A small city under the allowance pays no per-capita — the early game is safe.
    const small = { population: 60, comJobs: 20, indJobs: 20, jobs: 40 };
    expect(monthlyExpenses(tiles, small)).toBe(tileBill);
  });

  it('keeps a big city on a thin margin — the per-capita bill dwarfs flat upkeep', () => {
    const tiles = createCity();
    build(tiles, 0, 0, 'power');
    build(tiles, 2, 0, 'power');
    build(tiles, 4, 0, 'school');
    build(tiles, 6, 0, 'firehouse');
    const stats = { population: 1200, comJobs: 400, indJobs: 400, jobs: 800 };
    const income = monthlyIncome(stats);
    const flatBill = monthlyExpenses(tiles); // the old infrastructure-only model
    const fullBill = monthlyExpenses(tiles, stats); // with the per-capita bill
    // The per-capita term dominates the flat upkeep at scale...
    expect(fullBill - flatBill).toBeGreaterThan(flatBill);
    // ...cutting the surplus far below the old runaway (income − flat bill), so
    // a disaster's lost income + rebuild spend can now drain the treasury.
    expect(income - fullBill).toBeLessThan((income - flatBill) / 2);
    // A lean big city still survives steady-state — bankruptcy is for shocks.
    expect(income - fullBill).toBeGreaterThan(0);
  });
});

describe('city traffic congestion', () => {
  it('scores a road by the developed-zone levels it serves and flags it over threshold', () => {
    const tiles = createCity();
    build(tiles, 5, 5, 'road');
    build(tiles, 4, 5, 'res');
    tiles[cityIdx(4, 5)].level = 4;
    build(tiles, 6, 5, 'com');
    tiles[cityIdx(6, 5)].level = 4;
    const load = computeCongestion(tiles);
    expect(load[cityIdx(5, 5)]).toBe(8); // 4 + 4
    expect(load[cityIdx(5, 5)]).toBeGreaterThan(CONGESTION_THRESHOLD);
    expect(isCongested(load[cityIdx(5, 5)])).toBe(true);
    expect(load[cityIdx(4, 5)]).toBe(0); // non-road tiles score 0

    // A road serving a single small zone stays clear.
    build(tiles, 5, 9, 'road');
    build(tiles, 4, 9, 'res');
    tiles[cityIdx(4, 9)].level = 2;
    const clear = computeCongestion(tiles);
    expect(clear[cityIdx(5, 9)]).toBe(2);
    expect(isCongested(clear[cityIdx(5, 9)])).toBe(false);
  });

  it('bars a metropolis zone from densifying when its sole road is congested', () => {
    // A serviced res tile at MAX_LEVEL in a big city with hot demand densifies
    // to DENSE_LEVEL — unless the only road serving it is choked.
    const clear = metropolis();
    growthStep(clear, () => 0);
    expect(clear[cityIdx(6, 5)].level).toBe(DENSE_LEVEL); // no congestion → densifies

    const tiles = metropolis();
    const congested = new Array(tiles.length).fill(false);
    congested[cityIdx(6, 6)] = true; // the tile's only road neighbour
    growthStep(tiles, () => 0, {}, congested);
    expect(tiles[cityIdx(6, 5)].level).toBe(MAX_LEVEL); // choked → capped
  });

  it('still grows a choked low-level zone (slower) — only densification is barred', () => {
    const tiles = createCity();
    build(tiles, 5, 5, 'power');
    build(tiles, 6, 6, 'road');
    build(tiles, 6, 5, 'res');
    build(tiles, 5, 4, 'park'); // nature so level 1 can form
    build(tiles, 7, 6, 'ind');
    tiles[cityIdx(7, 6)].level = 3; // job surplus → positive res demand
    const congested = new Array(tiles.length).fill(false);
    congested[cityIdx(6, 6)] = true;
    // random()=0 < min(0.45, demand/70) × 0.4 → the choked zone still grows.
    growthStep(tiles, () => 0, {}, congested);
    expect(tiles[cityIdx(6, 5)].level).toBe(1);
  });

  /** A serviced res tile at MAX_LEVEL inside a metropolis with hot demand —
   *  mirrors the density suite's fixture; its sole road neighbour is (6,6). */
  function metropolis() {
    const tiles = createCity();
    build(tiles, 5, 5, 'power');
    build(tiles, 6, 6, 'road');
    build(tiles, 6, 5, 'res');
    build(tiles, 5, 4, 'park');
    build(tiles, 3, 3, 'school');
    // Policed, like a real thriving city: past CRIME_ONSET_POP an unpoliced
    // developed district would bleed to crime before it could densify.
    build(tiles, 6, 4, 'police');
    tiles[cityIdx(6, 5)].level = MAX_LEVEL;
    for (let x = 10; x < 22; x++) {
      build(tiles, x, 2, 'res');
      tiles[cityIdx(x, 2)].level = 8;
      build(tiles, x, 10, 'ind');
      tiles[cityIdx(x, 10)].level = 11;
    }
    return tiles;
  }
});

describe('city milestones', () => {
  it('pairs each population milestone with a rising cash grant', () => {
    expect(MILESTONE_GRANTS).toHaveLength(POP_MILESTONES.length);
    for (let i = 1; i < POP_MILESTONES.length; i++) {
      expect(POP_MILESTONES[i]).toBeGreaterThan(POP_MILESTONES[i - 1]);
      expect(MILESTONE_GRANTS[i]).toBeGreaterThan(MILESTONE_GRANTS[i - 1]);
    }
    expect(MILESTONE_GRANTS.every(g => g > 0)).toBe(true);
    expect(METROPOLIS_INDEX).toBe(POP_MILESTONES.length - 1);
  });
});

/**
 * The best layout the rules allow, as the ordered list of clicks that builds
 * it: roads on a perfect dominating set — `(2x + y) % 5 === 0` puts every
 * remaining tile orthogonally beside one — with two plants blanketing the
 * grid, schools/police/parks placed for full coverage, and everything else
 * zoned. Service spine first, then zones, which is the order a player follows.
 *
 * A plan rather than a finished board because the two suites below need the
 * same city built two different ways: all at once, and a few tiles at a time
 * (see the deadlock suite for why the difference matters).
 */
function maximisedPlan(): [number, number, CityTool][] {
  const isRoadCell = (x: number, y: number) => (2 * x + y) % 5 === 0;
  const taken = new Set<number>();
  const plan: [number, number, CityTool][] = [];
  /** Queues a building at the first free, non-road tile from (x, y)
   *  rightwards. It steps rather than skipping because four of the service
   *  buildings below sit on a road cell of the dominating pattern, and a
   *  fixture that dropped those would quietly under-cover the city it
   *  claims is maximised while still passing. */
  const place = (x: number, y: number, tool: CityTool) => {
    let cx = x;
    while (cx < CITY_W && (isRoadCell(cx, y) || taken.has(cityIdx(cx, y)))) cx++;
    if (cx >= CITY_W) throw new Error(`no room for a ${tool} on row ${y}`);
    taken.add(cityIdx(cx, y));
    plan.push([cx, y, tool]);
  };
  place(7, 7, 'power');
  place(16, 7, 'power');
  for (const [sx, sy] of [
    [5, 3],
    [5, 10],
    [18, 3],
    [18, 10]
  ]) {
    place(sx, sy, 'school');
    place(sx + 1, sy, 'police');
  }
  for (const px of [3, 10, 17, 21]) for (const py of [3, 10]) place(px, py, 'park');
  for (let y = 0; y < CITY_H; y++)
    for (let x = 0; x < CITY_W; x++) if (isRoadCell(x, y)) plan.push([x, y, 'road']);
  let n = 0;
  for (let y = 0; y < CITY_H; y++)
    for (let x = 0; x < CITY_W; x++) {
      if (isRoadCell(x, y) || taken.has(cityIdx(x, y))) continue;
      // 40 / 25 / 35 residential / commercial / industrial, interleaved so
      // no quarter of the map is single-use.
      const r = n++ % 100;
      place(x, y, r < 40 ? 'res' : r < 65 ? 'com' : 'ind');
    }
  return plan;
}

/** The whole plan applied at once — a finished city on a fresh board. */
function maximisedCity(): CityTile[] {
  const tiles = createCity();
  for (const [x, y, tool] of maximisedPlan()) build(tiles, x, y, tool);
  return tiles;
}

/**
 * The ladder used to top out at 2000 and nothing ever reached it (issue #265):
 * the metropolis grant never paid, the win banner never appeared, and the goal
 * strip parked forever on a target no city could hit. Monotonicity — all this
 * suite asserted before — cannot see that, because an unreachable ladder is
 * perfectly monotonic. So this plays a city instead, with the top rung inside
 * what it reached.
 */
describe('city milestone ladder reachability (#265)', () => {
  /** Grows the maximised city for `ticks`, returning its peak population — the
   *  number this cabinet scores and the ladder is measured against — and the
   *  highest level any zone reached.
   *
   *  The budget is a real one since #301: this board used to stop moving
   *  around tick 46 and every tick after that was dead weight, while now the
   *  last rise lands between ticks 307 and 444 across these seeds. 600 ticks
   *  is a little over half an hour of city time at GROWTH_INTERVAL. */
  function playOut(seed: number, ticks = 600): { peak: number; densest: number } {
    const tiles = maximisedCity();
    const random = seededRandom(seed);
    let peak = 0;
    let densest = 0;
    for (let t = 0; t < ticks; t++) {
      growthStep(tiles, random, {}, computeCongestion(tiles).map(isCongested));
      peak = Math.max(peak, cityStats(tiles).population);
      for (const tile of tiles) {
        if (tile.type === 'res' || tile.type === 'com' || tile.type === 'ind') {
          densest = Math.max(densest, tile.level);
        }
      }
    }
    return { peak, densest };
  }

  it('lets a maximised city reach the metropolis rung', HEAVY, () => {
    const top = POP_MILESTONES[METROPOLIS_INDEX];
    for (const seed of [1, 7919, 15838]) {
      expect(playOut(seed).peak).toBeGreaterThanOrEqual(top);
    }
  });

  it('unlocks high density on the way up rather than at the ceiling', () => {
    // A mid-game reward has to sit below the win, or the only cities that ever
    // see a level-4 block are the ones that have already finished.
    expect(DENSITY_UNLOCK_POP).toBeLessThan(POP_MILESTONES[METROPOLIS_INDEX]);
    expect(playOut(1).densest).toBe(DENSE_LEVEL);
  });
});

/**
 * The per-capita bill was calibrated against a demand model that deadlocked a
 * city near a couple of hundred people. Once #306 let jobs converge on
 * population, a head brought in 2.5 in tax and cost 1.8 to service, so a
 * saturated city banked 0.7 a head every month for the rest of the run and the
 * treasury stopped meaning anything: a played 400-month run ended on £530,000
 * (issue #309). These pin the property that fixes it — growth past the dense
 * threshold pays for itself and no more — rather than the constants that
 * happen to express it today.
 */
describe('city treasury at scale (#309)', () => {
  /** A city the demand model has settled: the two job shares sum to exactly 1
   *  (see the deadlock suite), so this is one job per resident. `jobs` is
   *  derived from the two sides rather than restated as `population`, so the
   *  fixture still holds if the split is ever retuned. */
  const settled = (population: number): CityStats => {
    const comJobs = population * COM_JOB_SHARE;
    const indJobs = population * IND_JOB_SHARE;
    return { population, comJobs, indJobs, jobs: comJobs + indJobs };
  };

  it('bills a head added to a big city at least what that head pays in tax', () => {
    const tiles = createCity();
    build(tiles, 0, 0, 'power');
    for (const population of [600, 1000, 1600, 2400]) {
      const before = settled(population);
      const after = settled(population + 100);
      // Both sides of the marginal comparison sit past the threshold, which is
      // counted in residents *and* jobs.
      expect(before.population + before.jobs).toBeGreaterThan(SERVICE_DENSE_THRESHOLD);
      const extraTax = monthlyIncome(after) - monthlyIncome(before);
      const extraBill = monthlyExpenses(tiles, after) - monthlyExpenses(tiles, before);
      expect(extraBill).toBeGreaterThanOrEqual(extraTax);
    }
  });

  it("keeps a saturated city's whole monthly surplus under the price of one power plant", () => {
    const tiles = maximisedCity();
    const random = seededRandom(1);
    for (let t = 0; t < 600; t++) {
      growthStep(tiles, random, {}, computeCongestion(tiles).map(isCongested));
    }
    const stats = cityStats(tiles);
    expect(stats.population).toBeGreaterThan(POP_MILESTONES[METROPOLIS_INDEX]);
    const surplus = monthlyIncome(stats) - monthlyExpenses(tiles, stats);
    // Solvent — a competent metropolis is not doomed by its own size...
    expect(surplus).toBeGreaterThan(0);
    // ...but a month of it does not buy a power plant, so what a disaster took
    // is still rebuilt out of savings rather than out of pocket change.
    expect(surplus).toBeLessThan(TOOL_COSTS.power);
  });

  it('leaves a city that is still growing on the rate it always paid', () => {
    const tiles = createCity();
    build(tiles, 0, 0, 'road');
    build(tiles, 1, 0, 'power');
    const flat = monthlyExpenses(tiles);
    const growing = settled(400);
    expect(growing.population + growing.jobs).toBeLessThan(SERVICE_DENSE_THRESHOLD);
    // Nothing under the threshold moved: the squeeze is on a finished city, so
    // fixing the runaway by charging the whole city more is ruled out here.
    const billed = growing.population + growing.jobs - SERVICE_FREE_ALLOWANCE;
    expect(monthlyExpenses(tiles, growing)).toBe(flat + Math.round(billed * SERVICE_COST_PER_CAPITA));
    // And it keeps a working surplus — a growing city can still afford to zone.
    expect(monthlyIncome(growing) - monthlyExpenses(tiles, growing)).toBeGreaterThan(TOOL_COSTS.ind);
  });
});

/**
 * The demand model used to deadlock (issue #301). `computeDemand` asked for a
 * job per resident but only ever aimed to supply 0.9 of one, so past a
 * population of 160 a city that had satisfied both job sides could not grow,
 * and nothing of any type grew again for the rest of the run. The only thing
 * that ever unstuck it was a disaster knocking buildings down, which is a game
 * growing because it is being destroyed.
 */
describe('city demand deadlock (#301)', () => {
  /** As far as the old model ever got on this board. Its arithmetic fixed
   *  point sat at 160 people; per-tick overshoot carried the worst of forty
   *  seeded runs of the full loop to 264, and this fixture — which zones
   *  faster than a player could afford to, so its quanta overshoot further —
   *  to 536. The bar below is double that, and the fixed model clears it
   *  nearly fivefold. */
  const OLD_CEILING = 536;

  /**
   * The same maximised layout, laid down the way a player lays it: the service
   * spine first, then zones three tiles at a time. Incremental zoning is what
   * makes the deadlock visible — drop the whole board on at once and every
   * zone develops in lockstep, so population and jobs leap in quanta big
   * enough to carry the city past the pin before it can settle onto it.
   */
  function playWhileZoning(seed: number, ticks = 600): number[] {
    const tiles = createCity();
    const zones: [number, number, CityTool][] = [];
    for (const [x, y, tool] of maximisedPlan()) {
      if (tool === 'res' || tool === 'com' || tool === 'ind') zones.push([x, y, tool]);
      else build(tiles, x, y, tool);
    }
    const random = seededRandom(seed);
    const pops: number[] = [];
    let next = 0;
    for (let t = 0; t < ticks; t++) {
      if (t % 4 === 0) {
        for (let k = 0; k < 3 && next < zones.length; k++, next++) {
          const [x, y, tool] = zones[next];
          build(tiles, x, y, tool);
        }
      }
      growthStep(tiles, random, {}, computeCongestion(tiles).map(isCongested));
      pops.push(cityStats(tiles).population);
    }
    return pops;
  }

  it('leaves a city that has satisfied both job sides still wanting residents', () => {
    // The deadlock in one line. Commercial and industrial each aim at their
    // share of the population, so a city that has met both has exactly as many
    // jobs as people — and residential still wants RES_DEMAND_BASE households
    // more, at any size. The old shares summed to 0.9, which made that
    // quantity `16 - 0.1 × population` and turned it negative at 160 people,
    // from where no zone of any type could grow again. The industrial share is
    // derived from the commercial one, so this line is here to catch anyone
    // replacing that derivation with a second hand-written literal.
    expect(COM_JOB_SHARE + IND_JOB_SHARE).toBeCloseTo(1, 10);
    for (const population of [160, 250, 600, 1000, 2500]) {
      const comJobs = population * COM_JOB_SHARE;
      const indJobs = population * IND_JOB_SHARE;
      const demand = computeDemand({ population, comJobs, indJobs, jobs: comJobs + indJobs });
      expect(demand.com).toBeCloseTo(0, 6);
      expect(demand.ind).toBeCloseTo(0, 6);
      expect(demand.res).toBeCloseTo(RES_DEMAND_BASE, 6);
    }
  });

  it('keeps a city growing with nothing helping it and nothing hitting it', HEAVY, () => {
    // No disasters, no political events, no grants — just a good layout being
    // zoned. This used to stop dead: 160 people, then nothing for the rest of
    // the run however much land was left, and the run's whole score came from
    // whatever a tornado later shook loose.
    for (const seed of [1, 7919, 15838]) {
      const pops = playWhileZoning(seed);
      expect(Math.max(...pops)).toBeGreaterThan(OLD_CEILING * 2);
      // And it climbs the whole way rather than lurching once and stopping:
      // the longest stretch of ticks with no growth, while there is still land
      // being zoned, stays short. Under the old model it was the rest of the
      // run.
      let stall = 0;
      let longest = 0;
      for (let t = 1; t < 300; t++) {
        stall = pops[t] > pops[t - 1] ? 0 : stall + 1;
        longest = Math.max(longest, stall);
      }
      expect(longest).toBeLessThan(120);
    }
  });
});

/**
 * Bankruptcy used to be instant and silent: the first negative balance ended
 * the run, and nothing on screen ever projected the bill that did it (issue
 * #266). These are the two steps that replaced it.
 */
describe('city solvency', () => {
  it('leaves a city that can pay its way alone', () => {
    expect(solvency(500, 40, false)).toBe('ok');
    // Losing money is fine while the treasury can absorb it.
    expect(solvency(500, -100, false)).toBe('ok');
  });

  it('warns the month before the treasury cannot cover its own bill', () => {
    expect(solvency(90, -100, false)).toBe('lowFunds');
    // Exactly break-even survives, so the warning is about going under.
    expect(solvency(100, -100, false)).toBe('ok');
  });

  it('gives one grace month before ending the run', () => {
    expect(solvency(-10, -100, false)).toBe('grace');
    expect(solvency(-10, -100, true)).toBe('bankrupt');
  });

  it('clears the grace when the city climbs back into the black', () => {
    // Overdrawn last month, solvent this month: the reprieve is spent per
    // slide, not per run, so the next slide gets its own grace month.
    expect(solvency(200, 40, true)).toBe('ok');
    expect(solvency(90, -100, true)).toBe('lowFunds');
  });
});

describe('Microcity music tiers (#378)', () => {
  it('reads the village, the town and the metropolis off the milestone ladder', () => {
    expect(TIER_FLOORS).toEqual([0, POP_MILESTONES[1], POP_MILESTONES[METROPOLIS_INDEX]]);
    expect(TIER_FLOORS).toEqual([0, 120, 1000]);
  });

  it('climbs a tier the moment its floor is reached, several at once if it must', () => {
    expect(musicTier(0, 0)).toBe(0);
    expect(musicTier(119, 0)).toBe(0);
    expect(musicTier(120, 0)).toBe(1);
    expect(musicTier(999, 1)).toBe(1);
    expect(musicTier(1000, 1)).toBe(2);
    expect(musicTier(1500, 0)).toBe(2);
  });

  it('falls back only a fifth below the floor, so a city at a threshold does not flap', () => {
    // A town that loses a block to a fire is still a town.
    expect(musicTier(110, 1)).toBe(1);
    expect(musicTier(96, 1)).toBe(1);
    expect(musicTier(95, 1)).toBe(0);
    expect(musicTier(850, 2)).toBe(2);
    expect(musicTier(799, 2)).toBe(1);
    // A metropolis razed to a hamlet drops all the way.
    expect(musicTier(10, 2)).toBe(0);
  });

  const form = CITY_MUSIC.form!;
  /** Every section a tier's piece plays: the order for the village, a scene's order otherwise. */
  const piece = (tier: number) => {
    const scene = TIER_SCENES[tier];
    return (scene === null ? form.order : form.scenes![scene].order).map(name => form.sections[name]);
  };
  const perc = CITY_MUSIC.tracks.findIndex(t => t.name === 'perc');
  /** The drum hits in each bar of one pass of a tier's piece. */
  const hitsPerBar = (tier: number): number[] => {
    const bars: number[] = [];
    let at = 0;
    for (const note of piece(tier).flatMap(lines => lines[perc])) {
      const bar = Math.floor(at / 4 + 1e-9);
      bars[bar] = (bars[bar] ?? 0) + (note.drum ? 1 : 0);
      at += note.beats;
    }
    return Array.from(bars, b => b ?? 0);
  };

  it('plays a piece of its own in each tier: the village as the order, the others as scenes', () => {
    expect(TIER_SCENES).toHaveLength(TIER_FLOORS.length);
    expect(TIER_SCENES[0]).toBeNull();
    expect(TIER_SCENES.slice(1)).toEqual(Object.keys(form.scenes!));
    // No two tiers share a section: a separate piece, not one tune gaining layers.
    const used = TIER_SCENES.map((_, tier) => new Set(piece(tier)));
    for (let a = 0; a < used.length; a++) {
      for (let b = a + 1; b < used.length; b++) expect([...used[a]].filter(s => used[b].has(s))).toEqual([]);
    }
  });

  it('rises in tempo and in percussion as the city grows, the village with none', () => {
    const tempi = TIER_SCENES.map(scene => (scene === null ? CITY_MUSIC.tempo : form.scenes![scene].tempo));
    expect(tempi.every((t, i) => i === 0 || t! > tempi[i - 1]!)).toBe(true);
    expect(Math.max(...hitsPerBar(0))).toBe(0);
    expect(Math.min(...hitsPerBar(1))).toBeGreaterThan(0);
    // The metropolis's sparest bar is busier than the town's busiest.
    expect(Math.min(...hitsPerBar(2))).toBeGreaterThan(Math.max(...hitsPerBar(1)));
  });

  it('rests after every so many passes of every piece, so a long city is not constant music', () => {
    expect(form.rest?.after).toBeGreaterThan(0);
    expect(form.rest?.beats).toBeGreaterThan(0);
    for (const scene of TIER_SCENES.slice(1)) {
      expect(form.scenes![scene!].rest?.after, scene!).toBeGreaterThan(0);
      expect(form.scenes![scene!].rest?.beats, scene!).toBeGreaterThan(0);
    }
  });

  const beats = (line: { beats: number }[]) => line.reduce((sum, note) => sum + note.beats, 0);
  const sounding = (line: { freq: number }[]) => line.filter(note => note.freq > 0);
  const semitone = (freq: number) => Math.round(12 * Math.log2(freq / 440)) + 69;
  const lead = CITY_MUSIC.tracks.findIndex(t => t.name === 'lead');
  const bass = CITY_MUSIC.tracks.findIndex(t => t.name === 'bass');

  it('founds every city on a short intro that steps into the village hook (#417)', () => {
    const intro = form.intro!;
    expect(intro).toHaveLength(CITY_MUSIC.tracks.length);
    const length = beats(intro[lead]);
    expect(length).toBeGreaterThanOrEqual(4);
    expect(length).toBeLessThanOrEqual(8);
    // Its last note sits a step above the statement's first, so the hook follows on.
    const last = sounding(intro[lead]).at(-1)!.freq;
    const first = sounding(form.sections[form.order[0]][lead])[0].freq;
    expect(semitone(last) - semitone(first)).toBeGreaterThanOrEqual(1);
    expect(semitone(last) - semitone(first)).toBeLessThanOrEqual(2);
  });

  it('ends a run on a phrase of its own for each way gameOver ends one, both home on F (#417)', () => {
    for (const reason of ['bankrupt', 'retired']) {
      const phrase = CITY_MUSIC.stingers![reason];
      expect(phrase, reason).toHaveLength(CITY_MUSIC.tracks.length);
      expect(beats(phrase[lead]), reason).toBeLessThanOrEqual(8);
      // A pitch class of 5 is F, the cabinet's tonic.
      expect(semitone(sounding(phrase[bass]).at(-1)!.freq) % 12, reason).toBe(5);
    }
  });

  const keys = CITY_MUSIC.tracks.findIndex(t => t.name === 'keys');
  /** Where each pitched note of a line starts, in beats. */
  const onsets = (line: { freq: number; beats: number }[]) => {
    const out: number[] = [];
    let at = 0;
    for (const note of line) {
      if (note.freq > 0) out.push(at);
      at += note.beats;
    }
    return out;
  };

  it('frames every city in 3/4, as SimCity opens on its waltz, and keeps the tier pieces in 4/4 (#438)', () => {
    const frames = { founding: form.intro!, bankrupt: CITY_MUSIC.stingers!.bankrupt, retired: CITY_MUSIC.stingers!.retired };
    for (const [name, lines] of Object.entries(frames)) {
      const length = beats(lines[lead]);
      expect(length % 3, name).toBe(0);
      for (const line of lines) expect(beats(line), name).toBe(length);
      const bars = Array.from({ length: length / 3 }, (_, bar) => bar * 3);
      // Oom on every downbeat in the bass and nowhere else, pah-pah on two and three in the keys.
      expect(onsets(lines[bass]), name).toEqual(bars);
      expect(onsets(lines[keys]), name).toEqual(bars.flatMap(at => [at + 1, at + 2]));
    }
    // The tier pieces stay in common time, as Oka's Village and Town are.
    expect(form.beatsPerBar ?? 4).toBe(4);
  });
});

describe('Microcity building helpers', () => {
  it('joins two tiles side by side all the way', () => {
    const [a, b] = [cityIdx(3, 2), cityIdx(9, 6)];
    const path = [a, ...pathBetween(a, b)];
    expect(path[path.length - 1]).toBe(b);
    for (let k = 1; k < path.length; k++) {
      const [dx, dy] = [(path[k] % CITY_W) - (path[k - 1] % CITY_W), Math.floor(path[k] / CITY_W) - Math.floor(path[k - 1] / CITY_W)];
      expect(Math.abs(dx) + Math.abs(dy)).toBe(1);
    }
    expect(pathBetween(a, a)).toEqual([]);
  });

  it('explains only the refusals a player can do something about', () => {
    const on = (type: Parameters<typeof refusal>[0]['type']) => ({ type, level: 0 });
    expect(refusal(on('water'), 'res')).toBe('fill');
    expect(refusal(on('tree'), 'road')).toBe('clear');
    expect(refusal(on('rubble'), 'park')).toBe('clear');
    expect(refusal(on('bridge'), 'road')).toBeNull();
    expect(refusal(on('res'), 'res')).toBeNull();
    expect(refusal(on('empty'), 'bulldoze')).toBeNull();
    expect(refusal(on('road'), 'fill')).toBeNull();
  });
});
