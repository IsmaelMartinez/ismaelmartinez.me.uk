/**
 * A circuit as the simulation and the renderer both read it: the centreline
 * resampled every `DS` metres with its curvature, banking, barriers and racing
 * line. DOM-free, and the single source for where the road, the run-off and
 * the walls are, so what a car hits is what the player sees.
 *
 * World axes are three.js's: x east, y up, z south. A heading `a` points along
 * (cos a, sin a) in (x, z), so a growing heading turns right, a positive
 * curvature is a right-hander and a positive lateral offset `d` is to the
 * right of the centreline.
 */
import { CIRCUIT_DATA } from './circuits.data';
import { CIRCUITS, type CircuitId, type CircuitDef } from './circuits';
import { clamp } from '../engine/math';

/** Metres between samples. */
export const DS = 2;
/** Metres past the start line at which the pit lane ends and the slip road out of it begins. */
export const PITS_END = 112;
/** Half a car's width, the margin kept from a wall. */
export const CAR_HALF = 0.95;
/** Grass between the start straight and the pit wall, metres: as little as there was, and a pit lane near enough to drive straight into. */
export const PIT_VERGE = 3.4;
/** Metres over which the road widens for a slip road `long` metres long, before it leaves and after it is back. */
export const flare = (long: number): number => Math.min(45, long * 0.4);
/** How far the stacked tyres stand out from the rail behind them. */
export const BELT = 0.95;

export interface Corner {
  from: number;
  apex: number;
  to: number;
  /** +1 right, -1 left. */
  dir: 1 | -1;
  /** Tightest radius on the racing line, metres. */
  radius: number;
}

export interface Track {
  id: CircuitId;
  def: CircuitDef;
  n: number;
  length: number;
  half: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  /** Unit tangent; the right-hand normal is (-tz, tx). */
  tx: Float32Array;
  tz: Float32Array;
  /** Signed curvature of the centreline, 1/m. */
  k: Float32Array;
  /** Climb per metre. */
  grade: Float32Array;
  /** Vertical curvature, 1/m: positive in a dip, negative over a crest. */
  dip: Float32Array;
  /** Cross-fall: how much the road drops per metre to the right. */
  bank: Float32Array;
  /** Distance from the centreline to the wall on each side, both positive. */
  wallL: Float32Array;
  wallR: Float32Array;
  /** Ground height at each wall. */
  wallYL: Float32Array;
  wallYR: Float32Array;
  /** 1 where the run-off on that side is a gravel trap. */
  trapL: Uint8Array;
  trapR: Uint8Array;
  /** What stands in front of the wall on each side: `BELT` where there are tyres, easing to nothing either end of them. */
  beltL: Float32Array;
  beltR: Float32Array;
  /** 1 where there is a kerb on that side. */
  kerbL: Uint8Array;
  kerbR: Uint8Array;
  /** Racing line: lateral offset and curvature. */
  line: Float32Array;
  lineK: Float32Array;
  corners: Corner[];
  /** Standing water: how deep at each sample, 0 to 1, and where across the road it lies. All zero in the dry. */
  water: Float32Array;
  waterD: Float32Array;
  /** Where the lap passes over itself, as sample indices (Suzuka). */
  bridge: { under: number; over: number } | null;
  /** Ground height anywhere, for the scenery. */
  heightAt(x: number, z: number, land?: number): number;
  /** Nearest sample to a point, by spatial hash; -1 beyond about 200 m. */
  nearest(x: number, z: number): { i: number; dist: number };
}

export const wrap = (i: number, n: number): number => ((i % n) + n) % n;

/** Shortest signed distance from `a` to `b` round a lap of `length`. */
export function gapTo(a: number, b: number, length: number): number {
  let g = (b - a) % length;
  if (g > length / 2) g -= length;
  if (g < -length / 2) g += length;
  return g;
}

export function smoothRing(a: Float32Array, sigma: number): Float32Array<ArrayBuffer> {
  const n = a.length;
  const r = Math.ceil(sigma * 2.6);
  const w: number[] = [];
  let sum = 0;
  for (let j = -r; j <= r; j++) {
    const v = Math.exp(-(j * j) / (2 * sigma * sigma));
    w.push(v);
    sum += v;
  }
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = -r; j <= r; j++) s += w[j + r] * a[wrap(i + j, n)];
    out[i] = s / sum;
  }
  return out;
}

function minRing(a: Float32Array, r: number): Float32Array<ArrayBuffer> {
  const n = a.length;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let m = Infinity;
    for (let j = -r; j <= r; j++) m = Math.min(m, a[wrap(i + j, n)]);
    out[i] = m;
  }
  return out;
}

const cubic = (a: number, b: number, c: number, d: number, t: number): number =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** Value noise, seeded by position alone, for hills that are the same every visit. */
export function noise2(x: number, z: number): number {
  const h = (i: number, j: number): number => {
    let v = Math.imul(i, 374761393) + Math.imul(j, 668265263);
    v = Math.imul(v ^ (v >>> 13), 1274126177);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967295;
  };
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fz = z - zi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = h(xi, zi) + (h(xi + 1, zi) - h(xi, zi)) * u;
  const b = h(xi, zi + 1) + (h(xi + 1, zi + 1) - h(xi, zi + 1)) * u;
  return a + (b - a) * v;
}

const CELL = 32;

/** `wet` builds the same road on a day of rain. */
export function buildTrack(id: CircuitId, wet = false): Track {
  const def: CircuitDef = wet ? { ...CIRCUITS[id], wet: true, sky: 'rain' } : CIRCUITS[id];
  const data = CIRCUIT_DATA[id];
  const nodes = data.nodes.split(' ').map(t => t.split(',').map(v => Number(v) / 10));
  const m = nodes.length;

  // A fine pass over the spline, then even spacing along it.
  const fine: number[][] = [];
  for (let i = 0; i < m; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(o => nodes[wrap(i + o, m)]);
    for (let s = 0; s < 12; s++) fine.push([0, 1, 2].map(q => cubic(a[q], b[q], c[q], d[q], s / 12)));
  }
  const cum = [0];
  for (let i = 1; i <= fine.length; i++) {
    const p = fine[i - 1];
    const q = fine[i % fine.length];
    cum.push(cum[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  const total = cum[fine.length];
  const n = Math.round(total / DS);
  const length = n * DS;
  let x = new Float32Array(n);
  let y = new Float32Array(n);
  let z = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++) {
    const at = (i / n) * total;
    while (cum[j + 1] < at) j++;
    const t = (at - cum[j]) / (cum[j + 1] - cum[j]);
    const p = fine[j];
    const q = fine[(j + 1) % fine.length];
    x[i] = p[0] + (q[0] - p[0]) * t;
    z[i] = -(p[1] + (q[1] - p[1]) * t);
    y[i] = p[2] + (q[2] - p[2]) * t;
  }
  x = smoothRing(x, 1.6);
  z = smoothRing(z, 1.6);
  y = smoothRing(y, 6);

  const tx = new Float32Array(n);
  const tz = new Float32Array(n);
  let grade = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = wrap(i - 1, n);
    const b = wrap(i + 1, n);
    const l = Math.hypot(x[b] - x[a], z[b] - z[a]) || 1;
    tx[i] = (x[b] - x[a]) / l;
    tz[i] = (z[b] - z[a]) / l;
    grade[i] = (y[b] - y[a]) / l;
  }
  grade = smoothRing(grade, 2);
  let k = new Float32Array(n);
  const dip = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = wrap(i - 1, n);
    const b = wrap(i + 1, n);
    k[i] = (tx[a] * tz[b] - tz[a] * tx[b]) / (2 * DS);
    dip[i] = (grade[b] - grade[a]) / (2 * DS);
  }
  k = smoothRing(k, 2.5);
  const bank = smoothRing(k.map(v => clamp(v * 3.4, -0.07, 0.07) * (def.camber ?? 1)), 10);

  const half = data.width / 2;

  // Spatial hash of the samples, shared by the walls and the terrain.
  const cells = new Map<number, number[]>();
  const keyOf = (cx: number, cz: number): number => (cx + 4096) * 8192 + cz + 4096;
  for (let i = 0; i < n; i++) {
    const key = keyOf(Math.floor(x[i] / CELL), Math.floor(z[i] / CELL));
    const list = cells.get(key);
    if (list) list.push(i);
    else cells.set(key, [i]);
  }
  const around = (px: number, pz: number, r: number, visit: (i: number, dist: number) => void): void => {
    const c0 = Math.floor((px - r) / CELL);
    const c1 = Math.floor((px + r) / CELL);
    const d0 = Math.floor((pz - r) / CELL);
    const d1 = Math.floor((pz + r) / CELL);
    for (let a = c0; a <= c1; a++) {
      for (let b = d0; b <= d1; b++) {
        const list = cells.get(keyOf(a, b));
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const i = list[k];
          const dx = x[i] - px;
          const dz = z[i] - pz;
          if (dx * dx + dz * dz > r * r * 1.0001) continue;
          const dist = Math.hypot(dx, dz);
          if (dist <= r) visit(i, dist);
        }
      }
    }
  };
  /** Whether any of the road's middle is within `r` of a place. */
  const crowded = (px: number, pz: number, r: number): boolean => {
    for (let a = Math.floor((px - r) / CELL); a <= Math.floor((px + r) / CELL); a++) {
      for (let b = Math.floor((pz - r) / CELL); b <= Math.floor((pz + r) / CELL); b++) {
        const list = cells.get(keyOf(a, b));
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const dx = x[list[k]] - px;
          const dz = z[list[k]] - pz;
          if (dx * dx + dz * dz <= r * r * 1.0001 && Math.hypot(dx, dz) <= r) return true;
        }
      }
    }
    return false;
  };

  let bridge: Track['bridge'] = null;
  for (let i = 0; i < n && !bridge; i += 2) {
    around(x[i], z[i], 4, j => {
      if (!bridge && Math.abs(gapTo(i * DS, j * DS, length)) > 200 && Math.abs(y[i] - y[j]) > 4) {
        bridge = y[i] < y[j] ? { under: i, over: j } : { under: j, over: i };
      }
    });
  }
  const spans = bridge as Track['bridge'];
  const onBridge = (i: number, reach: number): boolean =>
    spans !== null && Math.abs(gapTo(i, spans.over, n)) * DS < reach;

  const { line, lineK } = racingLine(x, z, tx, tz, half - CAR_HALF - 0.25);
  const corners = findCorners(lineK, n);

  // How much run-off each side wants, then what the neighbouring track leaves.
  const wantL = new Float32Array(n).fill(half + def.verge);
  const wantR = new Float32Array(n).fill(half + def.verge);
  const trapL = new Uint8Array(n);
  const trapR = new Uint8Array(n);
  const kerbL = new Uint8Array(n);
  const kerbR = new Uint8Array(n);
  for (const c of corners) {
    const span = wrap(c.to - c.from, n);
    const outer = c.dir > 0 ? wantL : wantR;
    const inner = c.dir > 0 ? kerbR : kerbL;
    const exit = c.dir > 0 ? kerbL : kerbR;
    const trap = c.dir > 0 ? trapL : trapR;
    // Fast, open bends need little; a slow corner after a straight wants the most.
    const room = def.runoff * clamp(1.25 - c.radius / 260, 0.25, 1);
    for (let q = -14; q <= span + 26; q++) {
      const i = wrap(c.from + q, n);
      const shape = clamp((q + 14) / 16, 0, 1) * clamp((span + 26 - q) / 22, 0, 1);
      outer[i] = Math.max(outer[i], half + def.verge + room * shape);
      if (def.gravel && c.radius < 220 && q > -4 && q < span + 18 && room > 5) trap[i] = 1;
    }
    for (let q = 0; q <= span; q++) inner[wrap(c.from + q, n)] = 1;
    for (let q = Math.floor(span * 0.75); q <= span + 16; q++) exit[wrap(c.from + q, n)] = 1;
  }
  // The pits have that side to themselves: no run-off pushes their wall out, and no gravel lies across the way in.
  // Between the slip roads the wall is the pit wall, and stands close (`pits.ts`).
  const pits = def.pitsLeft ? [wantL, trapL] : [wantR, trapR];
  const [off, lane, on] = def.pit;
  for (let u = off - flare(lane - off) - 12; u <= on + flare(on - PITS_END) + 12; u += DS) {
    const i = wrap(Math.round(u / DS), n);
    pits[0][i] = Math.min(pits[0][i], half + (u > off + 25 && u < on - 25 ? Math.min(def.verge, PIT_VERGE) : def.verge));
    pits[1][i] = 0;
  }
  // Nor does a kerb, or the hatching between the roads would be drawn over it, and a car turning in would be shaken by it. A scrap of one left over goes too.
  const lip = def.pitsLeft ? kerbL : kerbR;
  for (const [a, b] of [[off - flare(lane - off), off + (lane - off) * 0.8], [PITS_END + (on - PITS_END) * 0.2, on + flare(on - PITS_END)]]) {
    let [i, e] = [Math.floor(a / DS), Math.ceil(b / DS)];
    const run = (from: number, step: number): number => {
      let long = 0;
      while (lip[wrap(from + step * long, n)] && long < 10) long++;
      return long < 10 ? long : 0;
    };
    i -= run(i - 1, -1);
    e += run(e + 1, 1);
    for (; i <= e; i++) lip[wrap(i, n)] = 0;
  }
  const reach = (i: number, side: number, want: number): number => {
    if (spans && (onBridge(i, 34) || Math.abs(gapTo(i, spans.under, n)) * DS < 20)) return half + 1.4;
    let o = half + 1.2;
    for (; o < want; o += 1) {
      const px = x[i] - tz[i] * side * o;
      const pz = z[i] + tx[i] * side * o;
      if (crowded(px, pz, o - 0.25)) return Math.max(half + 0.9, o - 1.4);
    }
    return want;
  };
  let wallL = new Float32Array(n);
  let wallR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    wallL[i] = reach(i, -1, wantL[i]);
    wallR[i] = reach(i, 1, wantR[i]);
  }
  wallL = smoothRing(minRing(wallL, 5), 2.4);
  wallR = smoothRing(minRing(wallR, 5), 2.4);

  // Tyres where a car would arrive fastest: two samples to a stack, as `world.ts` sets them down.
  const belt = (trap: Uint8Array, wall: Float32Array): Float32Array => {
    const stood = new Float32Array(n);
    const wants = (i: number): boolean => Boolean(trap[wrap(i, n)]) && wall[wrap(i, n)] - half > 8;
    for (let i = 0; i < n; i += 2) {
      if (!wants(i)) continue;
      // How far into the bed: they stand where a car would come in, and the far end of it has the bare rail, but for a last few after a gap.
      let [past, whole] = [0, 0];
      while (past < n && wants(i - past - 2)) past += 2;
      for (whole = past; whole < n && wants(i + whole - past + 2);) whole += 2;
      const [share, more] = [0.5 + 0.16 * noise2(wrap(i - past, n) * 0.02 + whole, 3.1), whole > 60 ? 16 : 0];
      if (past > whole * share && (past < whole * share + 14 || past > whole * share + 14 + more)) continue;
      for (let q = 0; q < 3; q++) stood[wrap(i + q, n)] = BELT;
    }
    // A car sliding along the rail is led off it before the first stack, not knocked sideways by it.
    return stood.map((_, i) => {
      let most = 0;
      for (let q = -8; q <= 8; q++) most = Math.max(most, stood[wrap(i + q, n)] * Math.min(1, (9 - Math.abs(q)) / 8));
      return most;
    });
  };
  const beltL = belt(trapL, wallL);
  const beltR = belt(trapR, wallR);

  const nearest = (px: number, pz: number): { i: number; dist: number } => {
    for (const r of [24, 64, 200]) {
      let best = -1;
      let dist = Infinity;
      around(px, pz, r, (i, at) => {
        if (at < dist) {
          dist = at;
          best = i;
        }
      });
      if (best >= 0) return { i: best, dist };
    }
    return { i: -1, dist: Infinity };
  };

  // Everything beyond the walls is hills, pulled to the road where it is near.
  let meanY = 0;
  for (let i = 0; i < n; i++) meanY += y[i] / n;
  const hills = def.hills;
  const landscape = (px: number, pz: number): number =>
    meanY +
    hills * 2.2 * (noise2(px / 620 + 7.3, pz / 620 + 2.1) - 0.5) +
    hills * 0.7 * (noise2(px / 190 + 1.7, pz / 190 + 9.2) - 0.5);
  const rim = def.street ? half + 5 : 46;
  /** Heights by weight, the weights, and how far the nearest is. Kept here: as numbers of the function's own, every step of the sum would be one more thing for the page to clear away, and a circuit asks for a million. */
  const tally = new Float64Array(3);
  const heightAt = (px: number, pz: number, ground?: number): number => {
    tally.fill(0);
    tally[2] = Infinity;
    around(px, pz, 110, (i, dist) => {
      if (onBridge(i, 26)) return;
      const off = Math.max(0.6, dist - half);
      const w = 1 / (off * off * off * off);
      const d = clamp(-(px - x[i]) * tz[i] + (pz - z[i]) * tx[i], -half, half);
      tally[0] += w * (y[i] - d * bank[i]);
      tally[1] += w;
      tally[2] = Math.min(tally[2], dist);
    });
    const [sum, weight, near] = [tally[0], tally[1], tally[2]];
    const land = ground ?? landscape(px, pz);
    if (!weight) return land;
    const t = clamp((near - rim) / (def.street ? 34 : 62), 0, 1);
    return sum / weight - 0.06 + (land - sum / weight) * t * t * (3 - 2 * t);
  };
  const wallYL = new Float32Array(n);
  const wallYR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const l = onBridge(i, 34) ? NaN : heightAt(x[i] + tz[i] * wallL[i], z[i] - tx[i] * wallL[i]);
    const r = onBridge(i, 34) ? NaN : heightAt(x[i] - tz[i] * wallR[i], z[i] + tx[i] * wallR[i]);
    wallYL[i] = Number.isNaN(l) ? y[i] + half * bank[i] : l;
    wallYR[i] = Number.isNaN(r) ? y[i] - half * bank[i] : r;
  }

  // Water lies where the road dips and where chance put a hollow, on its lower side, and never at a bend's apex.
  const water = new Float32Array(n);
  const waterD = new Float32Array(n);
  if (def.wet) {
    for (let i = 0; i < n; i++) {
      const hollow = noise2(i / 21 + 3.7, n * 0.013) * 1.15 + clamp(dip[i] * 90, -0.25, 0.3);
      if (def.tunnel && i * DS > def.tunnel[0] - 20 && i * DS < def.tunnel[1] + 20) continue;
      water[i] = clamp((hollow - 0.84) * 5.5, 0, 1) * clamp(1.5 - Math.abs(lineK[i]) * 170, 0, 1);
      waterD[i] = (noise2(i / 60 + 41, 5.5) - 0.5 + clamp(bank[i] * 9, -0.45, 0.45)) * 1.5 * (half - 1);
    }
    water.set(smoothRing(water, 3));
  }

  return {
    id, def, n, length, half, x, y, z, tx, tz, k, grade, dip, bank, wallL, wallR, wallYL, wallYR,
    trapL, trapR, beltL, beltR, kerbL, kerbR, line, lineK, corners, water, waterD, bridge: spans, heightAt, nearest
  };
}

/**
 * The waves that crinkle a puddle's outline and a drying line's edges: radians a metre along and across, where each begins,
 * and how much of it there is. The road's shader is written from these very numbers, so what is felt is what is seen.
 */
export const RIPPLES = [[0.7, 1.1, 1.3, 0.3], [1.3, -1.7, 4, 0.28], [2.3, 1.2, 2.1, 0.3], [0.9, -3.1, 5.4, 0.18], [3.7, -0.9, 0.7, 0.14]] as const;
/** The two slower ones that take a puddle's middle from side to side and make it fat and thin: as above, with no across. */
export const MEANDER = [0.33, 2, 0.75] as const;
export const GIRTH = [0.47, 5, 0.25] as const;
/** How a puddle is made up: the road's own water against how far off its middle (in `half`s, squared), the waves, and what has dried of it; and where there is little water it is `thin` everywhere, not merely small. */
export const PUDDLE = { fill: 1.55, half: 2.35, crinkle: 0.75, dries: 1, thin: 1.25 } as const;
/** And the line that dries: a wheel's track either side of it, how soft its edges, and how dry it may ever be. */
export const DRYING = { clear: 0.6, wet: 2.1, ragged: 0.35, track: 0.84, tyre: 0.55, most: 0.85, heat: 0.45, hollow: 0.35 } as const;

/** A wave that comes round a whole number of times a lap, or there would be a step at the line. */
const wave = (t: Track, s: number, k: number): number => Math.round((k * t.length) / (2 * Math.PI)) * ((2 * Math.PI) / t.length) * s;
const smooth = (a: number, b: number, v: number): number => {
  const q = clamp((v - a) / (b - a), 0, 1);
  return q * q * (3 - 2 * q);
};
const ripple = (t: Track, s: number, d: number): number => {
  let sum = 0;
  for (const [k, across, from, size] of RIPPLES) sum += size * Math.sin(wave(t, s, k) + across * d + from);
  return sum;
};

/** How dry the road is here, 0 to 1, when the whole field's driving has come to `by`: the racing line only, the wheel tracks first, more where `rubber` is laid and less in a hollow. */
export function driedAt(t: Track, rubber: ArrayLike<number>, s: number, d: number, by: number): number {
  if (!by) return 0;
  const off = Math.abs(d - sampleAt(t, t.line, s));
  if (off > DRYING.wet + 1) return 0;
  const band = 1 - smooth(DRYING.clear, DRYING.wet, off + DRYING.ragged * ripple(t, s, d));
  const wheel = Math.max(0, 1 - ((off - DRYING.track) / DRYING.tyre) ** 2);
  const heat = 0.75 + DRYING.heat * sampleAt(t, rubber, s) - DRYING.hollow * sampleAt(t, t.water, s);
  return band * Math.min(DRYING.most, by * heat * (0.6 + 0.8 * wheel));
}

/** Depth of the water under a wheel, 0 to 1, where the road is `dried` that much. Lobes and ragged ends, now and then a bit by itself. */
export function waterAt(t: Track, s: number, d: number, dried = 0): number {
  const deep = sampleAt(t, t.water, s);
  if (!deep) return 0;
  const off = d - sampleAt(t, t.waterD, s) + MEANDER[2] * Math.sin(wave(t, s, MEANDER[0]) + MEANDER[1]);
  const q = off / (PUDDLE.half * (1 + GIRTH[2] * Math.sin(wave(t, s, GIRTH[0]) + GIRTH[1])));
  return clamp(PUDDLE.fill * deep - q * q + PUDDLE.crinkle * ripple(t, s, d) - PUDDLE.dries * dried, 0, 1) * Math.min(1, PUDDLE.thin * deep);
}

/** The smoothest path that fits the road: least bending, solved coarse to fine. */
function racingLine(
  x: Float32Array, z: Float32Array, tx: Float32Array, tz: Float32Array, room: number
): { line: Float32Array; lineK: Float32Array } {
  const n = x.length;
  const e = new Float32Array(n);
  const px = Float32Array.from(x);
  const pz = Float32Array.from(z);
  for (const [stride, rounds] of [[24, 60], [12, 80], [6, 100], [3, 70]]) {
    for (let round = 0; round < rounds; round++) {
      for (let i = 0; i < n; i++) {
        const a = wrap(i - stride, n);
        const b = wrap(i + stride, n);
        const c = wrap(i - 2 * stride, n);
        const d = wrap(i + 2 * stride, n);
        const gx = (4 * (px[a] + px[b]) - px[c] - px[d]) / 6 - px[i];
        const gz = (4 * (pz[a] + pz[b]) - pz[c] - pz[d]) / 6 - pz[i];
        e[i] = clamp(e[i] + 0.9 * (-gx * tz[i] + gz * tx[i]), -room, room);
        px[i] = x[i] - tz[i] * e[i];
        pz[i] = z[i] + tx[i] * e[i];
      }
    }
  }
  const line = smoothRing(e, 4);
  const lineK = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    px[i] = x[i] - tz[i] * line[i];
    pz[i] = z[i] + tx[i] * line[i];
  }
  for (let i = 0; i < n; i++) {
    const a = wrap(i - 3, n);
    const b = wrap(i + 3, n);
    const ux = px[i] - px[a];
    const uz = pz[i] - pz[a];
    const vx = px[b] - px[i];
    const vz = pz[b] - pz[i];
    const lu = Math.hypot(ux, uz);
    const lv = Math.hypot(vx, vz);
    lineK[i] = Math.asin(clamp((ux * vz - uz * vx) / (lu * lv), -1, 1)) / ((lu + lv) / 2);
  }
  return { line, lineK: smoothRing(lineK, 2) };
}

function findCorners(lineK: Float32Array, n: number): Corner[] {
  const out: Corner[] = [];
  const sign = (i: number): number => {
    const v = lineK[wrap(i, n)];
    return Math.abs(v) < 1 / 330 ? 0 : Math.sign(v);
  };
  let start = 0;
  while (start < n && sign(start) !== 0) start++;
  for (let i = start; i < start + n; ) {
    const s = sign(i);
    if (!s) {
      i++;
      continue;
    }
    let j = i;
    let apex = i;
    while (sign(j) === s && j < start + n) {
      if (Math.abs(lineK[wrap(j, n)]) > Math.abs(lineK[wrap(apex, n)])) apex = j;
      j++;
    }
    if (j - i >= 5) {
      out.push({
        from: wrap(i, n), apex: wrap(apex, n), to: wrap(j - 1, n), dir: s as 1 | -1,
        radius: 1 / Math.abs(lineK[wrap(apex, n)])
      });
    }
    i = j;
  }
  return out;
}

export interface Place {
  /** Sample index and the distance past it. */
  i: number;
  s: number;
  d: number;
}

/** Follows a point from a known sample, so a crossing or a hairpin never steals it. */
export function locate(t: Track, px: number, pz: number, from: number, out: Place): Place {
  let best = from;
  let dist = Infinity;
  for (let o = -8; o <= 8; o++) {
    const i = wrap(from + o, t.n);
    const q = (px - t.x[i]) ** 2 + (pz - t.z[i]) ** 2;
    if (q < dist) {
      dist = q;
      best = i;
    }
  }
  const ex = px - t.x[best];
  const ez = pz - t.z[best];
  const along = clamp(ex * t.tx[best] + ez * t.tz[best], -DS, DS);
  out.i = best;
  out.s = (best * DS + along + t.length) % t.length;
  out.d = -ex * t.tz[best] + ez * t.tx[best];
  return out;
}

/** An array's value between samples. */
export function sampleAt(t: Track, a: ArrayLike<number>, s: number): number {
  const f = s / DS;
  const i = Math.floor(f);
  const u = a[wrap(i, t.n)];
  return u + (a[wrap(i + 1, t.n)] - u) * (f - i);
}

/** Height of the driving surface at a lap distance and offset. */
export function groundY(t: Track, s: number, d: number): number {
  const side = Math.abs(d);
  const b = sampleAt(t, t.bank, s);
  const y = sampleAt(t, t.y, s);
  if (side <= t.half) return y - d * b;
  const left = d < 0;
  const wall = sampleAt(t, left ? t.wallL : t.wallR, s);
  const edge = y - Math.sign(d) * t.half * b;
  const u = clamp((side - t.half) / Math.max(0.5, wall - t.half), 0, 1);
  return edge + (sampleAt(t, left ? t.wallYL : t.wallYR, s) - edge) * u;
}

export type Surface = 'road' | 'kerb' | 'grass' | 'gravel' | 'paving';

export const KERB_WIDTH = 1.1;

export function surfaceAt(t: Track, i: number, d: number): Surface {
  const side = Math.abs(d);
  if (side <= t.half) return 'road';
  const kerb = d < 0 ? t.kerbL[i] : t.kerbR[i];
  if (kerb && side <= t.half + KERB_WIDTH) return 'kerb';
  const trap = d < 0 ? t.trapL[i] : t.trapR[i];
  // The trap starts a car's width past the verge, which in a town is paved.
  return trap && side > t.half + 3.2 ? 'gravel' : t.def.street ? 'paving' : 'grass';
}
