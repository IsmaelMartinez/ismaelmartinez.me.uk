/**
 * What really surrounds each circuit, from `scripts/grandprix/surroundings.py`:
 * the lie of the land, woods, water, streets, houses and grandstands. The game
 * keeps its own road; everything here is where the map says it is.
 */
import { loadPack, type Packed } from './pack';
import { clamp } from '../../engine/math';
import type { CircuitId } from '../circuits';

const FILES = import.meta.glob<string>('../assets/land/*.bin', { query: '?url', import: 'default', eager: true });

/** The order the script numbers them in. */
export const COVER = { grass: 0, wood: 1, water: 2, town: 3, yard: 4, field: 5, sand: 6, scrub: 7, paved: 8 } as const;

export interface Mark {
  kind: string;
  x: number;
  z: number;
  h: number;
  line?: number[];
}
export interface Block {
  /** x, z round the outline. */
  foot: [number, number][];
  tall: number;
  /** 0 a house, 1 a shed or hall, 2 an office or tower. */
  style: number;
}
export interface Terrace {
  front: [number, number][];
  back: [number, number][];
  roof: boolean;
}

interface Head {
  x0: number;
  z0: number;
  step: number;
  nx: number;
  nz: number;
  cell: number;
  cw: number;
  ch: number;
  farStep: number;
  farN: number;
  farX: number;
  farZ: number;
  sea: number | null;
  marks: Mark[];
}

export interface Land extends Head {
  x1: number;
  z1: number;
  cover: Uint8Array;
  heightAt(x: number, z: number): number;
  farAt(x: number, z: number): number;
  coverAt(x: number, z: number): number;
  /** Level of the water at a corner of the height grid, or null where there is none. */
  waterAt(a: number, b: number): number | null;
  blocks: Block[];
  terraces: Terrace[];
  roads: { wide: number; line: [number, number][] }[];
  trees: Packed;
  /** What stands on the horizon: `skyline.ts` reads it. */
  ridge: Packed;
}

const undo = (d: Packed, w: number): Float32Array => {
  const out = new Float32Array(d.length);
  for (let i = 0; i < d.length; i++) out[i] = (i % w ? out[i - 1] : 0) + d[i] / 10;
  return out;
};

const kept = new Map<CircuitId, Promise<Land>>();

export function loadLand(id: CircuitId): Promise<Land> {
  let p = kept.get(id);
  if (!p) {
    // Only the last one, or a season would keep all sixteen.
    kept.clear();
    p = read(id);
    p.catch(() => kept.delete(id));
    kept.set(id, p);
  }
  return p;
}

async function read(id: CircuitId): Promise<Land> {
  const { head, data } = await loadPack<Head>(FILES[`../assets/land/${id}.bin`]);
  const near = undo(data.height, head.nx);
  const far = undo(data.far, head.farN);
  const grid = (h: Float32Array, w: number, l: number, u: number, v: number): number => {
    const q = clamp(u, 0, w - 1.001);
    const r = clamp(v, 0, l - 1.001);
    const a = Math.floor(q);
    const b = Math.floor(r);
    const k = b * w + a;
    const y0 = h[k] + (h[k + 1] - h[k]) * (q - a);
    const y1 = h[k + w] + (h[k + w + 1] - h[k + w]) * (q - a);
    return y0 + (y1 - y0) * (r - b);
  };
  const line = (d: Packed, at: number, count: number): [number, number][] => Array.from({ length: count }, (_, k) => [d[at + k * 2] / 10, d[at + k * 2 + 1] / 10]);
  const blocks: Block[] = [];
  for (let k = 0, d = data.buildings; k < d.length; ) {
    blocks.push({ foot: line(d, k + 3, d[k]), tall: d[k + 1] / 10, style: d[k + 2] });
    k += 3 + d[k] * 2;
  }
  const roads: Land['roads'] = [];
  for (let k = 0, d = data.roads; k < d.length; ) {
    roads.push({ wide: d[k + 1] / 10, line: line(d, k + 2, d[k]) });
    k += 2 + d[k] * 2;
  }
  const terraces: Terrace[] = [];
  for (let k = 0, d = data.stands; k < d.length; ) {
    terraces.push({ front: line(d, k + 2, d[k]), back: line(d, k + 2 + d[k] * 2, d[k]), roof: d[k + 1] > 0 });
    k += 2 + d[k] * 4;
  }
  const cover = data.cover as Uint8Array;
  return {
    ...head, cover, blocks, roads, terraces, trees: data.trees, ridge: data.ridge,
    x1: head.x0 + (head.nx - 1) * head.step,
    z1: head.z0 + (head.nz - 1) * head.step,
    heightAt: (x, z) => grid(near, head.nx, head.nz, (x - head.x0) / head.step, (z - head.z0) / head.step),
    farAt: (x, z) => grid(far, head.farN, head.farN, (x - head.farX) / head.farStep, (z - head.farZ) / head.farStep),
    coverAt(x, z) {
      const a = Math.floor((x - head.x0) / head.cell);
      const b = Math.floor((z - head.z0) / head.cell);
      return a < 0 || b < 0 || a >= head.cw || b >= head.ch ? COVER.grass : cover[b * head.cw + a];
    },
    waterAt(a, b) {
      const v = data.level[b * head.nx + a];
      return v <= -32768 ? null : v / 10;
    }
  };
}

/**
 * What the ground is made of away from the circuit, as a tint and how much of it shows. Nobody levels a bank to park on it:
 * whatever the map says, a yard gives way to grass as the ground tilts (`steep`), and `worn` breaks up a flat one. What is dug or trodden is the colour of the earth there.
 */
export function coverTint(kind: number, patch: number, { soil, bare }: { soil: readonly number[]; bare: number }, steep = 0, worn = 0.5): [number, number, number, number] {
  /** A colour with that much of the place's own earth in it. */
  const earthy = (c: [number, number, number], q: number, dim: number, much: number): [number, number, number, number] => [c[0] + (soil[0] * dim - c[0]) * q, c[1] + (soil[1] * dim - c[1]) * q, c[2] + (soil[2] * dim - c[2]) * q, much];
  const level = clamp((0.11 - steep) / 0.05, 0, 1);
  switch (kind) {
    case COVER.wood: return [0.045, 0.047, 0.022, 0.8];
    case COVER.town: return [0.13, 0.128, 0.112, 0.45];
    case COVER.yard: return earthy([0.185, 0.17, 0.142], 0.45 + 0.4 * bare, 1, (0.26 + 0.5 * worn) * level);
    case COVER.field: return patch < 0.35 ? [0.21, 0.165, 0.075, 0.9] : patch < 0.6 ? earthy([0.12, 0.085, 0.052], 0.9, 0.8, 0.85) : [0.1, 0.135, 0.032, 0.8];
    case COVER.sand: return [0.42, 0.35, 0.24, 0.9];
    case COVER.scrub: return earthy([0.105, 0.1, 0.045], 0.6 * bare, 0.8, 0.7);
    case COVER.paved: return [0.128, 0.126, 0.122, Math.min(1, 0.72 + 0.4 * worn) * level];
    case COVER.water: return [0.09, 0.085, 0.06, 0.9];
    default: return [0.09, 0.12, 0.035, 0];
  }
}

/** Whether a point is in a box, `by` metres or more from its edge. */
export const inside = (b: { x0: number; z0: number; x1: number; z1: number }, x: number, z: number, by = 0): boolean => x > b.x0 + by && x < b.x1 - by && z > b.z0 + by && z < b.z1 - by;

/**
 * The share of the ground round each square of the cover map that has a building on it, over some forty metres: the map calls
 * whatever lies between the houses of a town grass, and it is anything but a lawn.
 */
export function builtUp(land: Pick<Land, 'blocks' | 'x0' | 'z0' | 'cw' | 'ch' | 'cell'>): (k: number) => number {
  const { cw, ch, cell } = land;
  const sum = new Float32Array((cw + 1) * (ch + 1));
  for (const { foot } of land.blocks) {
    let [x, z, area] = [0, 0, 0];
    foot.forEach((p, k) => {
      const q = foot[(k + 1) % foot.length];
      [x, z, area] = [x + p[0] / foot.length, z + p[1] / foot.length, area + (p[0] * q[1] - q[0] * p[1]) / 2];
    });
    const [a, b] = [Math.floor((x - land.x0) / cell), Math.floor((z - land.z0) / cell)];
    if (a >= 0 && b >= 0 && a < cw && b < ch) sum[(b + 1) * (cw + 1) + a + 1] += Math.min(Math.abs(area), 1200) / (cell * cell);
  }
  for (let b = 1; b <= ch; b++) for (let a = 1; a <= cw; a++) sum[b * (cw + 1) + a] += sum[(b - 1) * (cw + 1) + a] + sum[b * (cw + 1) + a - 1] - sum[(b - 1) * (cw + 1) + a - 1];
  const R = Math.max(1, Math.round(20 / cell));
  return k => {
    const [a, b] = [k % cw, Math.floor(k / cw)];
    const [a0, a1, b0, b1] = [Math.max(0, a - R), Math.min(cw, a + R + 1), Math.max(0, b - R), Math.min(ch, b + R + 1)];
    return (sum[b1 * (cw + 1) + a1] - sum[b0 * (cw + 1) + a1] - sum[b1 * (cw + 1) + a0] + sum[b0 * (cw + 1) + a0]) / ((a1 - a0) * (b1 - b0));
  };
}
/** From what share of it the ground between houses is yards and streets. */
export const CROWDED = 0.15;
