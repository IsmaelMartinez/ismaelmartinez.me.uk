/**
 * The road under the hotel: a lit tube with ribs, a tiled dado and pipes along
 * its ceiling, and the building that stands on it. Inside, the light is worked
 * out here and painted on (`GLOW`), since the sun never reaches it.
 */
import { DS, type Track } from '../track';
import { FRONT, beside, wall, type Soup, type V3 } from './build';

const GLOW = 2;
/** Samples between lamps. */
const LAMP = 5;
const HIGH = 5.3;
const WARM: V3 = [1, 0.80, 0.52];

export function buildTunnel(t: Track, soup: (i: number) => Soup, fronts: (i: number) => Soup, wet: (x: number, z: number) => boolean): void {
  const from = Math.floor(t.def.tunnel![0] / DS);
  const span = Math.floor((t.def.tunnel![1] - t.def.tunnel![0]) / DS);
  const to = from + span;
  const turn = (i: number): number => Math.atan2(t.tz[i], t.tx[i]);

  /** Light falling on a place `m` samples along, `o` out from the barrier and `up` above its foot, on a surface facing (fo, fu). */
  const lit = (m: number, o: number, up: number, fo: number, fu: number): number => {
    let sum = 0.13;
    const first = Math.round((m - 2) / LAMP);
    for (let k = first - 2; k <= first + 2; k++) {
      const dx = (m - 2 - k * LAMP) * DS;
      const dl = -0.32 - o;
      const dy = HIGH - 0.75 - up;
      const q = dx * dx + dl * dl + dy * dy + 0.5;
      sum += (Math.max(0.1, (fo * dl + fu * dy) / Math.sqrt(q)) * 7.4) / q;
    }
    // Day comes in at the ends.
    const end = Math.min(m, span - m) * DS;
    return Math.min(1.5, sum) + 0.7 * Math.exp(-end / 7);
  };
  /** One strip of the lining between two places in the cross-section. */
  const strip = (side: 1 | -1, a: [number, number], b: [number, number], face: [number, number], paint: (m: number) => V3): void => {
    for (let m = 0; m < span; m++) {
      const i = from + m;
      const corners = [beside(t, i, side, a[0], a[1]), beside(t, i + 1, side, a[0], a[1]), beside(t, i + 1, side, b[0], b[1]), beside(t, i, side, b[0], b[1])];
      const tone = paint(m);
      const c = ([[m, a], [m + 1, a], [m + 1, b], [m, b]] as [number, [number, number]][]).map(([q, p]): V3 => {
        const l = lit(q, p[0], p[1], face[0], face[1]);
        const cool = Math.exp((-Math.min(q, span - q) * DS) / 7);
        return [0, 1, 2].map(k => tone[k] * l * (WARM[k] + (1 - WARM[k]) * cool)) as V3;
      });
      const s = soup(i);
      if (side > 0) s.shaded([corners[1], corners[0], corners[3], corners[2]], [c[1], c[0], c[3], c[2]], 0.7, GLOW);
      else s.shaded(corners as [V3, V3, V3, V3], c as [V3, V3, V3, V3], 0.7, GLOW);
    }
  };
  const TILE = (m: number): V3 => (m % 3 === 0 ? [0.47, 0.455, 0.41] : [0.52, 0.505, 0.46]);
  const RAW = (m: number): V3 => (Math.floor(m / 4) % 2 ? [0.22, 0.205, 0.18] : [0.245, 0.23, 0.2]);
  for (const side of [-1, 1] as const) {
    strip(side, [0.3, -1], [0.3, 0.95], [-1, 0], () => [0.16, 0.15, 0.14]);
    strip(side, [0.3, 0.95], [0.3, 1.12], [-1, 0], () => [0.45, 0.06, 0.04]);
    for (const [lo, hi] of [[1.12, 1.9], [1.9, 2.7], [2.7, 3.4]]) strip(side, [0.3, lo], [0.3, hi], [-1, 0], TILE);
    strip(side, [0.3, 3.4], [0.3, 4.2], [-1, 0], RAW);
    strip(side, [0.3, 4.2], [0.3, HIGH], [-1, 0], RAW);
    let last: [number, number] = [0.3, HIGH];
    for (const o of [-1.1, -2.4, -4, -6, -9]) {
      const next: [number, number] = [o, HIGH + 0.55];
      strip(side, last, next, [0, -1], m => { const r = RAW(m); return [r[0] * 0.8, r[1] * 0.8, r[2] * 0.8]; });
      last = next;
    }
    for (let m = 2; m < span - 1; m++) {
      const i = from + m;
      const a = turn(i);
      if ((m - 2) % LAMP === 0) {
        const p = beside(t, i, side, -0.3, HIGH - 0.72);
        soup(i).box(p[0], p[1], p[2], a, 2.5, 0.13, 0.2, [7, 5.7, 3.7], 0.5, GLOW, false);
        const q = beside(t, i, side, -0.3, HIGH - 0.59);
        soup(i).box(q[0], q[1], q[2], a, 2.7, 0.12, 0.34, [0.05, 0.047, 0.04], 0.5, GLOW, false);
      }
      if ((m - 2) % (LAMP * 2) === LAMP) {
        // A rib: a pier on the wall carrying a beam across.
        const p = beside(t, i, side, 0.12, 0.95);
        const l = lit(m, 0, 2.6, -1, 0);
        soup(i).box(p[0], p[1], p[2], a, 0.7, HIGH - 0.9, 0.44, [0.27 * l, 0.225 * l, 0.15 * l], 0.8, GLOW, false);
        const b = beside(t, i, side, -5, HIGH - 0.02);
        soup(i).box(b[0], b[1], b[2], a, 0.7, 0.62, 10.6, [0.085, 0.07, 0.047], 0.8, GLOW, false);
      }
    }
    // Pipes under the ceiling.
    for (const [o, r] of [[-1.5, 0.13], [-1.95, 0.08]]) for (let m = 0; m < span; m += 2) {
      const p = beside(t, from + m + 1, side, o, HIGH + 0.2);
      soup(from + m).box(p[0], p[1], p[2], turn(from + m + 1), DS * 2.02, r * 2, r * 2, [0.10, 0.087, 0.062], 0.5, GLOW, false);
    }
  }

  // The hotel. It follows the road, a floor or two stepping back as it goes up.
  const CREAM: V3 = [1, 0.96, 0.88];
  const STEP = 6;
  const tiers = [[4.2, 0, 14], [1.2, 14, 23]];
  const edge = (i: number, side: 1 | -1, out: number): number[] => { const p = beside(t, i, side, out, 0); return [p[0], p[2]]; };
  let base = 0;
  for (let i = from; i <= to; i++) base = Math.max(base, t.y[i % t.n]);
  base += HIGH + 0.9;
  for (let k = 0; k < tiers.length; k++) {
    const [out, lo, hi] = tiers[k];
    const [i0, i1] = [from + k * 9, to - k * 9];
    for (let i = i0; i < i1; i += STEP) {
      const j = Math.min(i1, i + STEP);
      for (const side of [-1, 1] as const) {
        const [a, b] = side < 0 ? [edge(j, -1, out), edge(i, -1, out)] : [edge(i, 1, out), edge(j, 1, out)];
        const foot = k ? base + lo : Math.min(t.wallYL[i], t.wallYR[i], base - 6) - (wet(a[0], a[1]) ? 6 : 3);
        // From the ground up to the first floor it is plain stone; windows begin above the road.
        if (!k) {
          const face: V3 = [0.46, 0.43, 0.37];
          soup(i).quad([b[0], foot, b[1]], [a[0], foot, a[1]], [a[0], base, a[1]], [b[0], base, b[1]], face, 0.9);
        }
        wall(fronts(i), a, b, [base + lo, base + lo], [base + hi, base + hi], FRONT.flats, CREAM);
        // A pale line at every floor's edge.
        for (let y = base + lo; y <= base + hi + 0.1; y += (hi - lo) / 3) {
          const q0 = beside(t, i, side, out + 0.55, 0);
          const q1 = beside(t, j, side, out + 0.55, 0);
          const [c, d] = side < 0 ? [q1, q0] : [q0, q1];
          soup(i).quad([d[0], y - 0.35, d[2]], [c[0], y - 0.35, c[2]], [c[0], y + 0.35, c[2]], [d[0], y + 0.35, d[2]], [0.62, 0.6, 0.55], 0.8);
          soup(i).quad([c[0], y + 0.35, c[2]], [a[0], y + 0.35, a[1]], [b[0], y + 0.35, b[1]], [d[0], y + 0.35, d[2]], [0.55, 0.53, 0.48], 0.8, 0, undefined, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]);
        }
      }
      const [a, b, c, d] = [edge(i, -1, out), edge(j, -1, out), edge(j, 1, out), edge(i, 1, out)];
      const y = base + hi;
      const up: V3 = [0, 1, 0];
      soup(i).quad([a[0], y, a[1]], [d[0], y, d[1]], [c[0], y, c[1]], [b[0], y, b[1]], [0.42, 0.4, 0.36], 0.95, 0, undefined, [up, up, up, up]);
    }
    for (const [i, first] of [[i0, true], [i1, false]] as [number, boolean][]) {
      const [l, r] = [edge(i, -1, out), edge(i, 1, out)];
      const [a, b] = first ? [l, r] : [r, l];
      // Where the road runs away downhill the front reaches down after it.
      const foot = k ? base + lo : Math.min(t.wallYL[i % t.n], t.wallYR[i % t.n]) + HIGH + 1.4;
      wall(fronts(Math.min(i, to - 1)), a, b, [foot, foot], [base + hi, base + hi], FRONT.flats, CREAM);
      wall(fronts(Math.min(i, to - 1)), b, a, [foot, foot], [base + hi, base + hi], FRONT.flats, CREAM);
    }
  }
  // The mouths: a deep pale frame round a dark edge.
  for (const [i, dir] of [[from, -1], [to, 1]]) {
    const a = turn(i % t.n);
    const s = soup(i === to ? to - 1 : from);
    const [l, r] = [beside(t, i, -1, 4.2, 0), beside(t, i, 1, 4.2, 0)];
    const mid: V3 = [(l[0] + r[0]) / 2 + Math.cos(a) * dir * 0.5, 0, (l[2] + r[2]) / 2 + Math.sin(a) * dir * 0.5];
    const across = Math.hypot(r[0] - l[0], r[2] - l[2]);
    const top = Math.min(t.wallYL[i % t.n], t.wallYR[i % t.n]) + HIGH - 0.35;
    s.box(mid[0], top, mid[2], a, 1.6, 2.5, across + 1.2, [0.6, 0.57, 0.5], 0.85, 0, false);
    for (const side of [-1, 1] as const) {
      const p = beside(t, i, side, 2.45, -3);
      s.box(p[0] + Math.cos(a) * dir * 0.4, p[1], p[2] + Math.sin(a) * dir * 0.4, a, 1.4, HIGH + 3, 4.3, [0.5, 0.47, 0.41], 0.9, 0, false);
      // Red and white on the corner the cars see.
      for (let k = 0; k < 5; k++) {
        const q = beside(t, i, side, 0.42, 1 + k * 0.5);
        s.box(q[0] + Math.cos(a) * dir * 1.12, q[1], q[2] + Math.sin(a) * dir * 1.12, a, 0.05, 0.5, 0.3, k % 2 ? [0.7, 0.7, 0.68] : [0.6, 0.04, 0.03], 0.6, 0, false);
      }
    }
  }
}
