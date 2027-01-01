/**
 * The ground of a circuit as it is drawn: the map's own land, laid to the road
 * beside it, settled between two roads, dug out under a stand and sunk where
 * the road and its verges lie over it. Numbers only, so that a test can ask.
 */
import { clamp } from '../../engine/math';
import { DS, gapTo, groundY, type Track } from '../track';
import { fromLine, laneOf, outerAt, pitSide } from '../pits';
import { COVER, type Land } from './land';
import { mounds, raised } from './onlookers';

/** Metres between two points it is worked out at; it is drawn at half that near the road. */
export const GRID = 10;
const MARGIN = 420;
/** Squares to a side of one piece of it. */
export const BLOCK = 48;

/** The least of a list, or with `way` -1 the greatest, turned over. */
function least(a: Float32Array, way = 1): number {
  let m = Infinity;
  for (let i = 0; i < a.length; i++) m = Math.min(m, a[i] * way);
  return m;
}

/** For every point of the land, how far the road is (400 where it is out of reach) and which sample of it is the nearest, laid outward from the road. */
function nearRoad(t: Track, x0: number, z0: number, nx: number, nz: number): [Float32Array, Int32Array] {
  const near = new Float32Array(nx * nz).fill(1e9);
  const who = new Int32Array(nx * nz).fill(-1);
  const reach = 34;
  for (let i = 0; i < t.n; i += 2) {
    const ci = Math.round((t.x[i] - x0) / GRID);
    const cj = Math.round((t.z[i] - z0) / GRID);
    for (let b = Math.max(0, cj - reach); b <= Math.min(nz - 1, cj + reach); b++) {
      for (let a = Math.max(0, ci - reach); a <= Math.min(nx - 1, ci + reach); a++) {
        const q = (x0 + a * GRID - t.x[i]) ** 2 + (z0 + b * GRID - t.z[i]) ** 2;
        const k = b * nx + a;
        if (q < near[k]) {
          near[k] = q;
          who[k] = i;
        }
      }
    }
  }
  for (let k = 0; k < near.length; k++) near[k] = near[k] > 1e8 ? 400 : Math.sqrt(near[k]);
  return [near, who];
}

/** What the ground is drawn as at a place: the corners of the triangle it lies in, by their numbers, and how much of each. */
function corners(x: number, z: number, x0: number, z0: number, fx: number): [number, number, number, number, number, number] {
  const [u, v] = [((x - x0) * 2) / GRID, ((z - z0) * 2) / GRID];
  const [a, b] = [Math.floor(u), Math.floor(v)];
  const [p, q, k] = [u - a, v - b, b * fx + a];
  // The fold runs as `patch` in `world.ts` lays it.
  return p + q < 1 ? [k, k + 1, k + fx, 1 - p - q, p, q] : [k + fx + 1, k + fx, k + 1, p + q - 1, 1 - p, 1 - q];
}

/** How far below the road and its verges the ground is kept, metres. */
const UNDER = 0.1;

/**
 * Nothing of a hillside comes in over the barrier. One that rises steeply behind it is a fold between a point at its foot and one
 * five metres up, and that fold cut through the verge, or lay over the barrier altogether: each such triangle is let down
 * by as much as it stands too high, and the slope begins behind the wall.
 */
function keepUnder(t: Track, drawn: Float32Array, out: Float32Array, i: number, x0: number, z0: number, fx: number, lane: (d: number, u: number) => number): void {
  const s = i * DS;
  const u = fromLine(t, s);
  for (const side of [-1, 1]) {
    const far = Math.max(side < 0 ? t.wallL[i] : t.wallR[i], lane(side, u)) + 0.3;
    for (let d = 0; d < far + 1; d++) {
      const off = Math.min(d, far) * side;
      const [a, b, c, p, q, r] = corners(t.x[i] - t.tz[i] * off, t.z[i] + t.tx[i] * off, x0, z0, fx);
      const over = drawn[a] * p + drawn[b] * q + drawn[c] * r - (groundY(t, s, off) - UNDER);
      if (over > 0) for (const k of [a, b, c]) {
        drawn[k] -= over;
        out[k] -= over;
      }
    }
  }
}

/** `land` has its stands turned to the road already (`facing` in `stands.ts`). */
export function groundOf(t: Track, land: Land) {
  const { def, n } = t;
  const pits = pitSide(t);
  const L = laneOf(t);
  const x0 = least(t.x) - MARGIN;
  const z0 = least(t.z) - MARGIN;
  const x1 = -least(t.x, -1);
  const z1 = -least(t.z, -1);
  const nx = Math.ceil((x1 + MARGIN - x0) / GRID) + 1;
  const nz = Math.ceil((z1 + MARGIN - z0) / GRID) + 1;
  // Distance to the road and the nearest sample, splatted outward from it.
  const [near, who] = nearRoad(t, x0, z0, nx, nz);

  const wet = (x: number, z: number): boolean => land.coverAt(x, z) === COVER.water;

  /** The share of the ground round a place that is under water. */
  const bankAt = (x: number, z: number): number => {
    let under = 0;
    for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) under += Number(wet(x + q * 7, z + r * 7));
    return under / 9;
  };

  const h = new Float32Array(nx * nz);
  const drop = new Float32Array(nx * nz);
  // By the row, here and below: a function that is called again and again is made fast, and the one great one this is in is not, and leaves every number it works out behind it as litter.
  const raise = (b: number): void => {
    for (let a = 0; a < nx; a++) {
      const k = b * nx + a;
      const x = x0 + a * GRID;
      const z = z0 + b * GRID;
      let y = t.heightAt(x, z, land.heightAt(x, z));
      const past = who[k] < 0 ? 99 : near[k] - Math.max(t.wallL[who[k]], t.wallR[who[k]]);
      if (land.sea !== null) y = Math.max(y, land.sea + 1.2);
      if (def.street ? past > 6 && wet(x, z) : past > 0) {
        const level = land.waterAt(clamp(Math.round((x - land.x0) / land.step), 0, land.nx - 1), clamp(Math.round((z - land.z0) / land.step), 0, land.nz - 1));
        // The bank goes down as the water comes nearer and the barrier falls behind, or each square of the map is a step of its own.
        const deep = def.street ? 1 : level === null ? 0 : bankAt(x, z) * clamp((past - 1) / 9, 0, 1);
        const under = Math.min(y, level ?? y) - 2.2;
        if (deep > 0) y = wet(x, z) ? y + (under - y) * Math.min(1, deep * 1.7) : Math.max(y + (under - y) * deep, Math.min(y, (level ?? y) + 0.2));
      }
      h[k] = y;
      if (who[k] >= 0 && near[k] < 60) {
        const i = who[k];
        const side = -(x - t.x[i]) * t.tz[i] + (z - t.z[i]) * t.tx[i];
        const wall = side < 0 ? t.wallL[i] : t.wallR[i];
        // Under the road and its verges the land steps down out of sight.
        if (near[k] < wall + GRID * 0.75) drop[k] = near[k] < wall ? 2.2 : 0.7;
        const at = fromLine(t, i * DS);
        if (side * pits > 0 && at > L.open - 8 && at < L.shut + 8 && near[k] < Math.max(outerAt(t, at), at > -180 && at < 118 ? wall + 25 : 0) + GRID * 0.7) drop[k] = Math.max(drop[k], 0.8);
      }
    }
  };
  for (let b = 0; b < nz; b++) raise(b);
  /** How far a place is behind the barriers of the nearest piece of road. */
  const behind = (x: number, z: number): number => {
    const u = clamp((x - x0) / GRID, 0, nx - 1.001);
    const v = clamp((z - z0) / GRID, 0, nz - 1.001);
    const k = Math.floor(v) * nx + Math.floor(u);
    const p = u % 1;
    const q = v % 1;
    const i = who[Math.round(v) * nx + Math.round(u)];
    return i < 0 ? 99 : (near[k] * (1 - p) + near[k + 1] * p) * (1 - q) + (near[k + nx] * (1 - p) + near[k + nx + 1] * p) * q - Math.max(t.wallL[i], t.wallR[i]);
  };
  const levelAt = (x: number, z: number): number | null => land.waterAt(clamp(Math.round((x - land.x0) / land.step), 0, land.nx - 1), clamp(Math.round((z - land.z0) / land.step), 0, land.nz - 1)) ?? land.sea;
  // Where two pieces of road at different heights share the ground between them it would fold like a tent: let it settle into a slope.
  {
    const still = new Uint8Array(nx * nz);
    const settle = (b: number): void => {
      for (let k = b * nx; k < (b + 1) * nx; k++) still[k] = who[k] < 0 || near[k] - Math.max(t.wallL[who[k]], t.wallR[who[k]]) < GRID * 1.1 || wet(x0 + (k - b * nx) * GRID, z0 + b * GRID) ? 1 : 0;
    };
    for (let b = 0; b < nz; b++) settle(b);
    const was = new Float32Array(h.length);
    const ease = (b: number): void => {
      for (let a = 1; a < nx - 1; a++) {
        const k = b * nx + a;
        if (still[k]) continue;
        const mean = (was[k - 1] + was[k + 1] + was[k - nx] + was[k + nx]) / 4;
        h[k] += (mean - was[k]) * 0.6 * clamp(1.6 - near[k] / 110, 0, 1);
      }
    };
    for (let round = 0; round < 6; round++) {
      was.set(h);
      for (let b = 1; b < nz - 1; b++) ease(b);
    }
  }
  // A town meets its water at a quay (`harbour.ts`), so the ground itself stops short of the edge.
  if (def.street) {
    const was = h.slice();
    for (let b = 1; b < nz - 1; b++) for (let a = 1; a < nx - 1; a++) {
      const k = b * nx + a;
      const [x, z] = [x0 + a * GRID, z0 + b * GRID];
      if (wet(x, z) || behind(x, z) < 6) continue;
      const by = [k - 1, k + 1, k - nx, k + nx, k - nx - 1, k - nx + 1, k + nx - 1, k + nx + 1].some(q => wet(x0 + (q % nx) * GRID, z0 + Math.floor(q / nx) * GRID) && behind(x0 + (q % nx) * GRID, z0 + Math.floor(q / nx) * GRID) > 6);
      const sea = levelAt(x, z);
      if (by && sea !== null && was[k] < sea + 5) h[k] = sea - 2;
    }
  }
  // Drawn at half the step it is worked out on, and bent rather than folded between one point and the next.
  const fx = nx * 2 - 1;
  const fz = nz * 2 - 1;
  let fine: Float32Array | null = null;
  const landAt = (x: number, z: number): number => {
    const f = fine ? 2 : 1;
    const w = fine ? fx : nx;
    const from = fine ?? h;
    const u = clamp(((x - x0) / GRID) * f, 0, w - 1.001);
    const v = clamp(((z - z0) / GRID) * f, 0, (fine ? fz : nz) - 1.001);
    const a = Math.floor(u);
    const b = Math.floor(v);
    const p = (q: number, r: number): number => from[r * w + q];
    const y0 = p(a, b) + (p(a + 1, b) - p(a, b)) * (u - a);
    const y1 = p(a, b + 1) + (p(a + 1, b + 1) - p(a, b + 1)) * (u - a);
    return y0 + (y1 - y0) * (v - b);
  };
  const cellOf = (x: number, z: number): number => {
    const a = Math.round((x - x0) / GRID);
    const b = Math.round((z - z0) / GRID);
    return a < 0 || b < 0 || a >= nx || b >= nz ? -1 : b * nx + a;
  };

  // And banks are thrown up beside the corners of a flat circuit, for whoever has no seat.
  for (const m of mounds(t, land)) for (let k = 0; k < h.length; k++) {
    const i = who[k];
    if (i < 0 || near[k] > 80) continue;
    const [x, z] = [x0 + (k % nx) * GRID - t.x[i], z0 + Math.floor(k / nx) * GRID - t.z[i]];
    if ((z * t.tx[i] - x * t.tz[i]) * m.side > 0) h[k] += raised(m, n, i, near[k] - (m.side < 0 ? t.wallL[i] : t.wallR[i]));
  }
  // A stand cut into a hillside: the ground is dug out from under its seats before any of it is drawn.
  {
    const dug = new Map<number, number>();
    for (const { front, back } of land.terraces) {
      for (let q = 0; q < front.length - 1; q++) for (let e = 0; e < 1; e += 0.25) {
        const lerp = (l: [number, number][] | number[][], c: number): number => l[q][c] + (l[q + 1][c] - l[q][c]) * e;
        const a = [lerp(front, 0), lerp(front, 1)];
        const b = [lerp(back, 0), lerp(back, 1)];
        const deep = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const foot = landAt(a[0], a[1]);
        for (let m = 0; m <= deep + GRID * 1.2; m += GRID * 0.5) {
          const [x, z] = [a[0] + ((b[0] - a[0]) * m) / deep, a[1] + ((b[1] - a[1]) * m) / deep];
          const most = foot + 0.6 + Math.min(m * 0.42, deep * 0.42, 11);
          for (const [p, r] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            const k = (Math.floor((z - z0) / GRID) + r) * nx + Math.floor((x - x0) / GRID) + p;
            if (cellOf(x, z) < 0 || k < 0 || k >= h.length || who[k] < 0 || near[k] < Math.max(t.wallL[who[k]], t.wallR[who[k]]) + 1) continue;
            dug.set(k, Math.min(dug.get(k) ?? Infinity, most));
          }
        }
      }
    }
    for (const [k, y] of dug) h[k] = Math.min(h[k], y);
  }

  /** Whether a square of the land is near enough to the road to be drawn finely. */
  const fineBlock = new Uint8Array(Math.ceil((nx - 1) / BLOCK) * Math.ceil((nz - 1) / BLOCK));
  const blockOf = (a: number, b: number): number => Math.floor(b / BLOCK) * Math.ceil((nx - 1) / BLOCK) + Math.floor(a / BLOCK);
  const refine = (b: number): void => {
    for (let a = 0; a < nx - 1; a++) if (near[b * nx + a] < 90) fineBlock[blockOf(a, b)] = 1;
  };
  for (let b = 0; b < nz - 1; b++) refine(b);
  /** The ground as it is drawn: at the fine step, sunk where the road and its verges lie over it. */
  const drawn = new Float32Array(fx * fz);
  {
    const out = new Float32Array(fx * fz);
    /** How far a point may leave the straight line between its neighbours: not at all beside the road, or it would come up through the verge. */
    const free = (k: number): number => (who[k] < 0 ? 1 : clamp((near[k] - Math.max(t.wallL[who[k]], t.wallR[who[k]]) - 4) / 14, 0, 1));
    const along = (k: number, d: number, first: boolean, last: boolean): number => {
      const mean = (h[k] + h[k + d]) / 2;
      return first || last ? mean : mean + ((h[k] + h[k + d] - h[k - d] - h[k + 2 * d]) / 16) * Math.min(free(k), free(k + d));
    };
    const bend = (b: number): void => {
      for (let a = 0; a < fx; a++) {
        const p = a >> 1;
        const q = b >> 1;
        const k = q * nx + p;
        const at = b * fx + a;
        if (!(a & 1) && !(b & 1)) {
          out[at] = h[k];
          drawn[at] = h[k] - drop[k];
          continue;
        }
        // Where a fine square meets a coarse one its edge is as straight as the other's.
        const edge = (a & 1 ? q % BLOCK === 0 && q > 0 && q < nz - 1 : false) || (b & 1 ? p % BLOCK === 0 && p > 0 && p < nx - 1 : false);
        const loose = fineBlock[blockOf(Math.min(p, nx - 2), Math.min(q, nz - 2))] && !((!(a & 1) || !(b & 1)) && edge);
        let y: number;
        let sunk: number;
        if (a & 1 && b & 1) {
          // The middle of a square lies on the fold its two triangles share, and is bent along both.
          y = (h[k + 1] + h[k + nx]) / 2;
          if (loose) {
            const l = along(k, nx, q === 0, q >= nz - 2) + along(k + 1, nx, q === 0, q >= nz - 2) + along(k, 1, p === 0, p >= nx - 2) + along(k + nx, 1, p === 0, p >= nx - 2);
            const c = (l - (h[k] + h[k + 1] + h[k + nx] + h[k + nx + 1]) / 2) / 2;
            y += (c - y) * Math.min(free(k), free(k + 1), free(k + nx), free(k + nx + 1));
          }
          sunk = (drop[k + 1] + drop[k + nx]) / 2;
        } else {
          const d = a & 1 ? 1 : nx;
          const first = (a & 1 ? p : q) === 0;
          const last = a & 1 ? p >= nx - 2 : q >= nz - 2;
          y = loose ? along(k, d, first, last) : (h[k] + h[k + d]) / 2;
          sunk = (drop[k] + drop[k + d]) / 2;
        }
        out[at] = y;
        drawn[at] = y - sunk;
      }
    };
    for (let b = 0; b < fz; b++) bend(b);
    // Two roads close together at different heights: the ground belongs to the lower one as far as its own barrier.
    const F = GRID / 2;
    const lower = (i: number): void => {
      const wide = Math.max(t.wallL[i], t.wallR[i]) + F * 1.45;
      for (let b = Math.max(0, Math.ceil((t.z[i] - wide - z0) / F)); b <= Math.min(fz - 1, (t.z[i] + wide - z0) / F); b++) {
        for (let a = Math.max(0, Math.ceil((t.x[i] - wide - x0) / F)); a <= Math.min(fx - 1, (t.x[i] + wide - x0) / F); a++) {
          const owner = who[(b >> 1) * nx + (a >> 1)];
          if (owner < 0 || Math.abs(gapTo(owner, i, n)) * DS < 60 || (t.bridge && Math.abs(gapTo(i, t.bridge.over, n)) * DS < 60)) continue;
          const [dx, dz] = [x0 + a * F - t.x[i], z0 + b * F - t.z[i]];
          const d = dz * t.tx[i] - dx * t.tz[i];
          if (Math.abs(dx * t.tx[i] + dz * t.tz[i]) > DS || Math.abs(d) > (d < 0 ? t.wallL[i] : t.wallR[i]) + F * 1.45) continue;
          const most = t.y[i] - clamp(d, -t.half, t.half) * t.bank[i] - 0.5;
          const at = b * fx + a;
          drawn[at] = Math.min(drawn[at], most);
          out[at] = Math.min(out[at], most + 0.4);
        }
      }
    };
    for (let i = 0; i < n; i++) lower(i);
    for (let i = 0; i < n; i++) keepUnder(t, drawn, out, i, x0, z0, fx, (d, u) => d * pits > 0 && u > L.open && u < L.shut ? outerAt(t, u) : 0);
    fine = out;
  }

  /** The height of the ground that is drawn there, whether or not the road lies over it. */
  const drawnAt = (x: number, z: number): number => {
    const [a, b, c, p, q, r] = corners(x, z, x0, z0, fx);
    return drawn[a] * p + drawn[b] * q + drawn[c] * r;
  };
  return { x0, z0, nx, nz, fx, fz, near, who, wet, behind, levelAt, landAt, cellOf, drawn, drawnAt, fine: fine!, isFine: (a: number, b: number): boolean => fineBlock[blockOf(a, b)] === 1 };
}
