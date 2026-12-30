/**
 * Microcity growth simulation: power coverage, service coverage (schools,
 * fire stations), RCI demand, and the periodic step where zones develop or
 * decay.
 */
import { gridNeighbours, chebyshev } from '../engine/grid2d';
import { clamp } from '../engine/math';
import { CITY_W, CITY_H, MAX_LEVEL, DENSE_LEVEL, isZone, isRoad, type CityTile, type ZoneType } from './tiles';

/** How far each service reaches, in tiles on every side (a square, not a circle); the cursor draws it from here too. */
export const SERVICE_RADIUS = { power: 7, school: 6, firehouse: 6, police: 6 } as const;
export type ServiceType = keyof typeof SERVICE_RADIUS;
/** A developed district past this population starts to feel crime if it has no
 *  police station in reach. Below it, the early game is left alone — the same
 *  late-game-only philosophy as the per-capita service bill. */
export const CRIME_ONSET_POP = 250;
/** Per-tick chance an exposed developed zone loses a level to crime. */
const CRIME_DECAY_CHANCE = 0.05;
export const RESIDENTS_PER_LEVEL = 8;
const COM_JOBS_PER_LEVEL = 6;
const IND_JOBS_PER_LEVEL = 8;
/**
 * Population at which zones may densify past MAX_LEVEL to DENSE_LEVEL. Sits
 * midway up the milestone ladder (between the 250 and 500 rungs) so the
 * reward lands while there is still city left to build with it. It used to be
 * 600, which was the practical ceiling rather than a mid-game gate — almost
 * no run ever saw a level-4 block (issue #265).
 */
export const DENSITY_UNLOCK_POP = 300;
/** Densifying needs genuinely hot demand, not a merely positive bar. */
export const DENSE_DEMAND_MIN = 20;

function coverage(tiles: CityTile[], sourceType: ServiceType): boolean[] {
  const radius = SERVICE_RADIUS[sourceType];
  const sources: number[] = [];
  tiles.forEach((tile, i) => {
    if (tile.type === sourceType) sources.push(i);
  });
  return tiles.map((_, i) => sources.some(s => chebyshev(i, s, CITY_W) <= radius));
}

/** A tile is powered when any power plant sits within its reach. */
export function computePowered(tiles: CityTile[]): boolean[] {
  return coverage(tiles, 'power');
}

/** Fire-station coverage: fires here ignite less, spread less, die faster, and
 * are actively put out by the crews (see `stepFires`/`EXTINGUISH_CHANCE`). */
export function computeFireCover(tiles: CityTile[]): boolean[] {
  return coverage(tiles, 'firehouse');
}

/** Police coverage: a developed zone within reach of a station is safe
 * from the crime decay in `growthStep`. */
export function computePoliceCover(tiles: CityTile[]): boolean[] {
  return coverage(tiles, 'police');
}

export function roadAdjacent(tiles: CityTile[], i: number): boolean {
  return gridNeighbours(i, CITY_W, CITY_H).some(n => isRoad(tiles[n].type));
}

export interface CityStats {
  population: number;
  comJobs: number;
  indJobs: number;
  jobs: number;
}

export function cityStats(tiles: CityTile[]): CityStats {
  let population = 0;
  let comJobs = 0;
  let indJobs = 0;
  for (const tile of tiles) {
    if (tile.type === 'res') population += tile.level * RESIDENTS_PER_LEVEL;
    else if (tile.type === 'com') comJobs += tile.level * COM_JOBS_PER_LEVEL;
    else if (tile.type === 'ind') indJobs += tile.level * IND_JOBS_PER_LEVEL;
  }
  return { population, comJobs, indJobs, jobs: comJobs + indJobs };
}

export type Demand = Record<ZoneType, number>;

/**
 * Shares of the workforce the two job sides are expected to carry, as a
 * fraction of the population: three industrial jobs for every two commercial.
 * **They sum to exactly 1**, which is the same one-job-per-resident that
 * residential demand asks for below, and that identity is load-bearing rather
 * than tidy (issue #301).
 *
 * They used to be 0.35 and 0.55, summing to 0.9, so a city that had satisfied
 * both job sides still fell 0.1 jobs per head short of what its residents
 * wanted: residential demand was bounded by `RES_DEMAND_BASE - 0.1 × pop` and
 * crossed zero at population 160. Past there no zone of any type could grow,
 * and the only thing that ever unstuck a city was a disaster knocking
 * buildings down. Measured over the full loop with real prices and terrain: a
 * competent full-map build with disasters and politics off peaked at a median
 * 200, reached that peak in its sixth month, and then sat with zero growth for
 * 386 of the next 400; with them on the same build reached 1684.
 *
 * With the shares summing to 1 no such standstill exists at any size: satisfy
 * com and ind and total jobs are at least the population, which leaves
 * residential demand at `RES_DEMAND_BASE` — always positive. The city is then
 * held back by the things a player controls (land, power, roads, the zoning
 * mix, schools, congestion, and the bill for all of it) rather than by an
 * arithmetic ceiling. Any smaller sum only moves the deadlock to
 * `RES_DEMAND_BASE / (1 - sum)`; any larger one makes residential demand grow
 * with the city, which runs away.
 */
export const COM_JOB_SHARE = 0.4;
/** The rest of the workforce, 0.6. Derived rather than written out so the sum
 *  holds by construction: the split is one free parameter and not two, and the
 *  deadlock above was precisely the two halves drifting apart. */
export const IND_JOB_SHARE = 1 - COM_JOB_SHARE;
/**
 * Households the city has room for beyond the jobs it can offer. Bootstraps a
 * fresh city off zero, and once the job sides are balanced it is the whole of
 * residential demand — the steady immigration pressure that keeps a well-run
 * city growing.
 */
export const RES_DEMAND_BASE = 16;

/**
 * Classic coupled RCI demand, clamped to ±50. People move in where there are
 * jobs; shops want customers; industry wants workers. `modifier` layers
 * temporary event effects (festivals, strikes…) on top before clamping.
 */
export function computeDemand(stats: CityStats, modifier: Partial<Demand> = {}): Demand {
  return {
    res: clamp(stats.jobs + RES_DEMAND_BASE - stats.population + (modifier.res ?? 0), -50, 50),
    com: clamp(stats.population * COM_JOB_SHARE - stats.comJobs + (modifier.com ?? 0), -50, 50),
    ind: clamp(stats.population * IND_JOB_SHARE - stats.indJobs + (modifier.ind ?? 0), -50, 50)
  };
}

/**
 * Parks, forests, and riverfront all count as desirable nature. Bridges
 * still sit over water, so building one doesn't cost homes their river view.
 */
export function hasNatureNearby(tiles: CityTile[], i: number, radius = 3): boolean {
  return tiles.some(
    (tile, j) =>
      (tile.type === 'park' || tile.type === 'tree' || tile.type === 'water' || tile.type === 'bridge') &&
      chebyshev(i, j, CITY_W) <= radius
  );
}

export function hasSchoolNearby(tiles: CityTile[], i: number): boolean {
  return tiles.some((tile, j) => tile.type === 'school' && chebyshev(i, j, CITY_W) <= SERVICE_RADIUS.school);
}

/**
 * The level zones may currently grow to: MAX_LEVEL for most of a city's
 * life, DENSE_LEVEL once the population clears DENSITY_UNLOCK_POP — the
 * late-game "denser zones" reward for a thriving metropolis.
 */
export function maxZoneLevel(stats: CityStats): number {
  return stats.population >= DENSITY_UNLOCK_POP ? DENSE_LEVEL : MAX_LEVEL;
}

/**
 * One growth tick. Serviced zones (powered + next to a road) develop while
 * demand for their type is positive; unserviced developed zones decay.
 * Residential needs nature (park, forest, or riverfront) nearby to pass
 * level 1 and a school nearby to reach the top levels. Densifying beyond
 * MAX_LEVEL additionally needs a big city (maxZoneLevel) and hot demand.
 *
 * `congested` (per-tile, from traffic.ts) throttles the late game: a zone
 * *all* of whose adjacent roads are congested grows slower and is barred from
 * densifying past MAX_LEVEL — one uncongested road frontage relieves it, so a
 * dense district needs a road grid, not a single choked spine. Omitted (the
 * default empty array) means no congestion, i.e. every existing caller's
 * behaviour is unchanged.
 *
 * Returns the tile indices that changed so the UI can celebrate (or mourn)
 * them.
 */
export function growthStep(
  tiles: CityTile[],
  random: () => number = Math.random,
  demandModifier: Partial<Demand> = {},
  congested: boolean[] = []
): { grown: number[]; decayed: number[]; crimeDecayed: number[] } {
  const powered = computePowered(tiles);
  const policed = computePoliceCover(tiles);
  const stats = cityStats(tiles);
  const demand = computeDemand(stats, demandModifier);
  const cap = maxZoneLevel(stats);
  const grown: number[] = [];
  const decayed: number[] = [];
  const crimeDecayed: number[] = [];

  tiles.forEach((tile, i) => {
    if (!isZone(tile.type)) return;
    const serviced = powered[i] && roadAdjacent(tiles, i);
    if (!serviced) {
      if (tile.level > 0 && random() < 0.08) {
        tile.level--;
        decayed.push(i);
      }
      return;
    }
    // Crime: a developed district with no police station in reach hollows out
    // once the city is large. A "hold what you built" pressure, distinct from
    // the school gate on growth — an exposed zone still grows, it just bleeds a
    // level now and then until it is policed. Gated on population and level so
    // the early and mid game are never touched.
    if (
      tile.level >= 2 &&
      !policed[i] &&
      stats.population >= CRIME_ONSET_POP &&
      random() < CRIME_DECAY_CHANCE
    ) {
      tile.level--;
      decayed.push(i);
      crimeDecayed.push(i);
      return;
    }
    // Traffic-choked: every road serving this zone is congested, with no
    // relief route. Throttles growth and caps development at MAX_LEVEL.
    const roads = gridNeighbours(i, CITY_W, CITY_H).filter(n => isRoad(tiles[n].type));
    const choked = roads.length > 0 && roads.every(n => congested[n] === true);
    if (tile.level >= cap || demand[tile.type] <= 0) return;
    if (tile.level >= MAX_LEVEL && demand[tile.type] < DENSE_DEMAND_MIN) return;
    if (choked && tile.level >= MAX_LEVEL) return;
    if (tile.type === 'res') {
      if (tile.level === 1 && !hasNatureNearby(tiles, i)) return;
      if (tile.level >= MAX_LEVEL - 1 && !hasSchoolNearby(tiles, i)) return;
    }
    if (random() < Math.min(0.45, demand[tile.type] / 70) * (choked ? 0.4 : 1)) {
      tile.level++;
      grown.push(i);
    }
  });

  return { grown, decayed, crimeDecayed };
}
