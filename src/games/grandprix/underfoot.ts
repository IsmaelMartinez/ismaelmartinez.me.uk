/**
 * How high what is drawn lies, which is not quite where the rules have the ground: the road and the verges as the strips of
 * `gl/world.ts` join them up, the kerbs, which stand proud of both, and the paving of the pits. The wheels stand on this
 * (`gl/cars.ts`), or they are under the road wherever the two part. The kerbs and verges are built from these same numbers.
 * Picture only, and DOM-free.
 */
import { clamp } from '../engine/math';
import { fromLine, goresOf, LAID, laneEdge, laneOf, lanePath, LANE_HALF, MIDDLE, outerAt, pitSide, pitWall } from './pits';
import { DS, groundY, locate, sampleAt, wrap, type Place, type Track } from './track';
import { CASTS, TRACKSIDE } from './trackside';

/** Where the verge's corners lie across it, from under the edge of the road to the foot of the wall. */
export const VERGE = [0, 0.12, 0.35, 0.65, 1] as const;
/** How far the paving of the pits stands above the ground at `d` from the middle of the road. */
export const laid = (t: Track, d: number): number => 0.034 * Math.min(1, Math.max(0.3, (d - t.half) * 2));

/** How high the boxes' paving stands at the wall, at either side of the lane, and out by the garages. */
export const PITS_UP = [0.012, 0.034, 0.034, 0.012] as const;
/** Metres past the nose of a slip road over which the tarmac between it and the circuit runs out. */
export const RUN = 16;
/** How far out that tarmac reaches, `u` metres from the line, by the nose at `nose` with the road going `way`. */
export function goreTo(t: Track, u: number, nose: number, way: number): number {
  const past = Math.max(0, ((u - nose) * way) / RUN);
  const to = Math.min(lanePath(t, u) - LANE_HALF, pitWall(t, u) + (past ? -0.05 : 9)) + (past ? 0 : 0.3);
  return t.half - 0.04 + Math.max(0, to - t.half) * (1 - Math.min(1, past) ** 2);
}
/** How far it stands above the ground at its outer edge: well under the slip road, never level with it. */
export const tarUp = (t: Track, d: number): number => laid(t, d - 0.3) - 0.008;

/** What the pits have laid over the ground at `out` from the middle towards them, `q` metres from the line: its height, or -Infinity. */
function paving(t: Track, pits: 1 | -1, s: number, q: number, out: number): number {
  const L = laneOf(t);
  if (q <= L.open || q >= L.shut) return -Infinity;
  let y = -Infinity;
  if (out >= Math.max(t.half - 0.04, lanePath(t, q) - LANE_HALF) && out <= laneEdge(t, q)) y = groundY(t, s, pits * out) + laid(t, out);
  const gore = goresOf(t);
  for (const [g, way] of [[gore.in, 1], [gore.out, -1]] as const) {
    if ((q - g.tip) * way < 0 || (q - g.nose) * way > RUN) continue;
    const from = t.half - 0.04;
    const to = goreTo(t, q, g.nose, way);
    if (out < from || out > to) continue;
    const low = groundY(t, s, pits * from) + 0.001;
    y = Math.max(y, low + ((groundY(t, s, pits * to) + tarUp(t, to) - low) * (out - from)) / Math.max(1e-6, to - from));
  }
  const over = out - pitWall(t, q);
  const foot = sampleAt(t, pits < 0 ? t.wallYL : t.wallYR, s);
  if (q >= LAID.from && q <= LAID.to) {
    if (over >= LAID.near) {
      // Level over the lane, and falling away to either side of it.
      const beyond = outerAt(t, q) - pitWall(t, q) + 0.6;
      const [a, b] = [MIDDLE - LANE_HALF, MIDDLE + LANE_HALF];
      const up = over < a ? 0.012 + (0.022 * (over - LAID.near)) / (a - LAID.near) : over < b ? 0.034 : Math.max(0.012, 0.034 - (0.022 * (over - b)) / Math.max(1e-6, beyond - b));
      y = Math.max(y, foot + up);
    }
  } else if (over > -0.3 && out <= outerAt(t, q)) y = Math.max(y, foot + 0.012);
  return y;
}

/** One length of kerb: the samples it runs from and to, and its section, as metres out from the road's edge and up. */
export interface Kerb { a: number; b: number; cast: [number, number][] }

const known = new WeakMap<Track, [(Kerb | null)[], (Kerb | null)[]]>();
const lengths = new WeakMap<Track, [Kerb[], Kerb[]]>();
/** Every length of kerb there is, on the left and on the right. */
export function kerbsOf(t: Track): [Kerb[], Kerb[]] {
  let all = lengths.get(t);
  if (all) return all;
  const { n } = t;
  const local = TRACKSIDE[t.id];
  all = [t.kerbL, t.kerbR].map(kerb => {
    const out: Kerb[] = [];
    const lipped = (i: number): boolean => Boolean(kerb[wrap(i, n)]);
    let start = 0;
    while (start < n && lipped(start)) start++;
    for (let q = 0; q < n; q++) {
      if (!lipped(start + q)) continue;
      let e = q;
      while (e < n && lipped(start + e + 1)) e++;
      const [a, b] = [start + q, start + e];
      // The slow bends have the steeper one, where somebody would cut across.
      if (b - a > 3) out.push({ a, b, cast: CASTS[t.corners.some(c => c.radius < 75 && wrap(c.apex - a, n) <= b - a) ? local.kerb.tight : local.kerb.cast] });
      q = e;
    }
    return out;
  }) as [Kerb[], Kerb[]];
  lengths.set(t, all);
  return all;
}

/** How much of its width and height a length of kerb has `i` samples along: it rises from nothing much at either end. */
const risen = (k: Kerb, i: number): number => clamp(Math.min(i - k.a, k.b - i) / 4, 0, 1);

/** Corner `c` of a kerb's section `i` samples along, not only whole ones: how far from the middle of the road, and how high. */
export function kerbCorner(t: Track, side: 1 | -1, k: Kerb, i: number, c: number, out: { d: number; y: number }): { d: number; y: number } {
  const lift = risen(k, i);
  const s = (i % t.n) * DS;
  out.d = side * (t.half + k.cast[c][0] * (0.35 + 0.65 * lift));
  const edge = groundY(t, s, side * t.half);
  // Bedded a little above where the verge falls away.
  out.y = edge + (groundY(t, s, out.d) - edge) * 0.6 + k.cast[c][1] * (0.25 + 0.75 * lift);
  return out;
}

/** One sample's section of road and verge at `d`. */
function section(t: Track, j: number, d: number): number {
  const across = Math.abs(d);
  if (across <= t.half) return t.y[j] - d * t.bank[j];
  const side = Math.sign(d);
  const wall = side < 0 ? t.wallL[j] : t.wallR[j];
  const foot = side < 0 ? t.wallYL[j] : t.wallYR[j];
  const from = t.half - 0.05;
  const wide = wall - from;
  const u = (across - from) / wide;
  let c = 1;
  while (c < VERGE.length - 1 && VERGE[c] < u) c++;
  const edge = t.y[j] - side * t.half * t.bank[j];
  /** Corner `c` of the verge: the first is tucked under the road. */
  const high = (c: number): number => {
    const x = from + wide * VERGE[c];
    if (!c) return t.y[j] - side * x * t.bank[j] - 0.02;
    if (c === VERGE.length - 1) return foot;
    return edge + (foot - edge) * clamp((x - t.half) / Math.max(0.5, wall - t.half), 0, 1) - 0.015;
  };
  const low = high(c - 1);
  return low + (high(c) - low) * clamp((u - VERGE[c - 1]) / (VERGE[c] - VERGE[c - 1]), 0, 1);
}

const corner = { d: 0, y: 0 };
/** How high what is drawn lies, `s` metres round the lap and `d` from the middle of the road. */
export function drawnY(t: Track, s: number, d: number): number {
  const { n } = t;
  const f = ((s / DS) % n + n) % n;
  const i = Math.floor(f);
  const u = f - i;
  const here = section(t, i, d);
  let y = here + (section(t, (i + 1) % n, d) - here) * u;

  const pits = pitSide(t);
  if (d * pits > 0) y = Math.max(y, paving(t, pits, f * DS, fromLine(t, f * DS), d * pits));

  const side = d < 0 ? 0 : 1;
  if (Math.abs(d) <= t.half - 0.12) return y;
  let at = known.get(t);
  if (!at) {
    at = kerbsOf(t).map(list => {
      const by = Array<Kerb | null>(n).fill(null);
      for (const k of list) for (let j = k.a; j < k.b; j++) by[j % n] = k;
      return by;
    }) as [(Kerb | null)[], (Kerb | null)[]];
    known.set(t, at);
  }
  const k = at[side][i];
  if (!k) return y;
  // Along the run as it is counted, which may be past the line.
  const along = f < k.a % n ? f + n : f;
  // A kerb is bent as a curve between the samples, where the road goes straight from one to the next.
  const [a, b, c, e] = [(i + n - 1) % n, i, (i + 1) % n, (i + 2) % n];
  const bow = (p: Float32Array): number => p[b] + 0.5 * u * (p[c] - p[a] + u * (2 * p[a] - 5 * p[b] + 4 * p[c] - p[e] + u * (3 * (p[b] - p[c]) + p[e] - p[a]))) - p[b] - (p[c] - p[b]) * u;
  const across = Math.abs(d - (bow(t.z) * t.tx[i] - bow(t.x) * t.tz[i]));
  let [was, high] = [Infinity, 0];
  for (let c = 0; c < k.cast.length; c++) {
    kerbCorner(t, side ? 1 : -1, k, along, c, corner);
    const x = Math.abs(corner.d);
    if (across <= x) {
      if (across >= was) y = Math.max(y, high + ((corner.y - high) * (across - was)) / (x - was));
      break;
    }
    [was, high] = [x, corner.y];
  }
  return y;
}

/** How far the jacks have a car that stands at `y` off the ground: what the drawn ground adds is not theirs, and an eye in the car gets that by itself. */
export const jacked = (v: { root: { position: { y: number } }; ride: Float32Array }, y: number): number => v.root.position.y - v.ride[0] - y;

/** Where along a tyre's width it is felt for, as shares of half of it, and how much short of the full radius the rounded shoulder is there, m. */
const TREAD = [[0, 0], [-0.8, 0.003], [0.8, 0.003], [-0.96, 0.016], [0.96, 0.016]] as const;
/** What a tyre gives where it meets the road, m. */
export const SINK = 0.004;
const spot: Place = { i: 0, s: 0, d: 0 };
/**
 * Where a point of the world is on the strips the road is drawn with: they run straight from the cross-section at one
 * sample to that at the next, which in a bend is not quite where `locate` has it, and on the edge of a kerb that is enough.
 */
export function drawnAt(t: Track, x: number, z: number, from: number, out: Place): Place {
  locate(t, x, z, from, out);
  let [i, u, d] = [out.i, (out.s - out.i * DS) / DS, out.d];
  if (u > 1) u -= t.n;
  for (let turn = 0; turn < 3; turn++) {
    while (u < 0) [i, u] = [wrap(i - 1, t.n), u + 1];
    while (u >= 1) [i, u] = [wrap(i + 1, t.n), u - 1];
    const j = wrap(i + 1, t.n);
    const [dx, dz] = [t.x[j] - t.x[i], t.z[j] - t.z[i]];
    const [nx, nz] = [-t.tz[i] - (t.tz[j] - t.tz[i]) * u, t.tx[i] + (t.tx[j] - t.tx[i]) * u];
    const [ex, ez] = [x - t.x[i] - dx * u, z - t.z[i] - dz * u];
    d = (ex * nx + ez * nz) / (nx * nx + nz * nz);
    const [ax, az] = [dx - (t.tz[j] - t.tz[i]) * d, dz + (t.tx[j] - t.tx[i]) * d];
    u += ((ex - nx * d) * ax + (ez - nz * d) * az) / (ax * ax + az * az);
  }
  out.i = i;
  out.s = (i + u) * DS;
  out.d = d;
  return out;
}
/**
 * How high the middle of a wheel has to be to stand on what is drawn: `x` and `z` are where it is, `from` a sample near there,
 * (`ax`, `ay`, `az`) the way its axle lies, `half` half its width and `R` its radius. The highest thing anywhere under its width holds it up.
 * With no width it is felt for under its middle alone.
 */
export function perch(t: Track, from: number, x: number, z: number, ax: number, ay: number, az: number, half: number, R: number): number {
  drawnAt(t, x, z, from, spot);
  const { i, s, d } = spot;
  // The axle, along the road and across it.
  const along = ax * t.tx[i] + az * t.tz[i];
  const over = -ax * t.tz[i] + az * t.tx[i];
  let most = -Infinity;
  for (let k = 0; k < (half ? TREAD.length : 1); k++) {
    const q = TREAD[k][0] * half;
    const y = drawnY(t, s + along * q, d + over * q) + R - TREAD[k][1] - ay * q;
    if (y > most) most = y;
  }
  return most - SINK;
}
