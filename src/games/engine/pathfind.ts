/**
 * Breadth-first pathfinding over a flat W×H tile grid (index = y * w + x).
 *
 * Line Hold's marchers and HOTFIX's city both route through it. Walkability is
 * a predicate on the tile index so each game keeps its own tile model — the
 * engine never needs to know what a "tile" is.
 */
import { gridNeighbours } from './grid2d';

export interface BfsResult {
  dist: Int32Array;
  parent: Int32Array;
}

/** Distances/parents from `start` across walkable tiles; -1 = unreachable. */
export function bfsFrom(
  w: number,
  h: number,
  walkable: (i: number) => boolean,
  start: number
): BfsResult {
  const size = w * h;
  const dist = new Int32Array(size).fill(-1);
  const parent = new Int32Array(size).fill(-1);
  if (start < 0 || start >= size || !walkable(start)) return { dist, parent };
  dist[start] = 0;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    for (const n of gridNeighbours(i, w, h)) {
      if (dist[n] === -1 && walkable(n)) {
        dist[n] = dist[i] + 1;
        parent[n] = i;
        queue.push(n);
      }
    }
  }
  return { dist, parent };
}
