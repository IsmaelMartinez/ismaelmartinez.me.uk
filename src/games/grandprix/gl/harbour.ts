/** What lies along the water in a town: the quay it laps against, and the boats moored off it. */
import type { Soup, V3 } from './build';

type At = (along: number, across: number, up: number) => V3;

const WHITE: V3 = [0.78, 0.78, 0.76];
const TEAK: V3 = [0.42, 0.29, 0.17];
const GLASS: V3 = [0.012, 0.018, 0.024];

/** Half the beam and the height of the deck edge at a place along the hull, stern (0) to stem (1). */
const beam = (u: number): number => (u < 0.55 ? 0.9 + 0.1 * Math.sin((u / 0.55) * Math.PI * 0.5) : Math.cos(((u - 0.55) / 0.45) * Math.PI * 0.5) ** 0.72);
const sheer = (u: number): number => 0.78 + 0.34 * u * u;

/** A cabin: a block whose front leans back, narrower at the top, with a band of dark glass round it. */
function cabin(s: Soup, at: At, from: number, to: number, half: number, y: number, h: number, rake: number, paint: V3): void {
  const ring = (t: number): V3[] => {
    const w = half * (1 - 0.16 * t);
    const f = to - rake * t;
    const b = from + rake * 0.18 * t;
    return [at(b, -w, y + h * t), at(f - w * 0.35, -w, y + h * t), at(f, -w * 0.55, y + h * t), at(f, w * 0.55, y + h * t), at(f - w * 0.35, w, y + h * t), at(b, w, y + h * t)];
  };
  const levels: [number, V3, number][] = [[0, paint, 0.25], [0.44, GLASS, 0.05], [0.8, paint, 0.25], [1, paint, 0.25]];
  for (let k = 0; k < 3; k++) {
    const a = ring(levels[k][0]);
    const b = ring(levels[k + 1][0]);
    for (let q = 0; q < 6; q++) s.quad(a[q], a[(q + 1) % 6], b[(q + 1) % 6], b[q], levels[k][1], levels[k][2], k === 1 ? 0.2 : 0);
  }
  const roof = ring(1);
  s.quad(roof[0], roof[1], roof[4], roof[5], paint, 0.3);
  s.quad(roof[1], roof[2], roof[3], roof[4], paint, 0.3);
}

/** A boat `len` metres long, floating at `level`, its bow towards `a`. */
export function yacht(s: Soup, x: number, z: number, level: number, a: number, len: number, rng: () => number): void {
  const sail = len < 16 && rng() < 0.5;
  const wide = len * (sail ? 0.145 : 0.125);
  const tall = len * (sail ? 0.085 : 0.1) + 0.35;
  const c = Math.cos(a);
  const n = Math.sin(a);
  const at: At = (l, b, y) => [x + c * (l - 0.5) * len - n * b * wide, level + y, z + n * (l - 0.5) * len + c * b * wide];
  const paint: V3 = rng() < 0.78 ? WHITE : rng() < 0.6 ? [0.012, 0.022, 0.06] : [0.10, 0.105, 0.11];
  const boot: V3 = ([[0.02, 0.03, 0.09], [0.22, 0.02, 0.02], [0.02, 0.02, 0.024]] as V3[])[Math.floor(rng() * 3)];
  const N = 9;
  for (const side of [-1, 1]) {
    const p = (k: number, t: number): V3 => {
      const u = k / N;
      // The sides flare out from the water, and the stem rakes forward.
      return at(u + (u > 0.6 ? (u - 0.6) * 0.2 * t : 0), side * beam(u) * (0.74 + 0.26 * Math.sqrt(t)), t * sheer(u) * tall - (t ? 0 : 0.35));
    };
    const face = (k: number): V3 => {
      const u = Math.min(1, Math.max(0, k / N));
      const slope = ((beam(Math.min(1, u + 0.06)) - beam(Math.max(0, u - 0.06))) / 0.12) * (wide / len);
      const nx = -slope;
      const l = Math.hypot(nx, 1);
      return [(c * nx - n * side) / l, -0.25, (n * nx + c * side) / l];
    };
    for (let k = 0; k < N; k++) {
      for (const [t0, t1] of [[0, 0.13], [0.13, 0.45], [0.45, 0.8], [0.8, 1]]) {
        // Antifouling at the water, with a line painted over it.
        const tone: V3 = t0 === 0 ? boot : t0 === 0.8 ? [paint[0] * 0.92, paint[1] * 0.92, paint[2] * 0.92] : paint;
        s.quad(p(k, t0), p(k + 1, t0), p(k + 1, t1), p(k, t1), tone, 0.16, 0, undefined, [face(k), face(k + 1), face(k + 1), face(k)]);
      }
      const deck = (q: number, b: number): V3 => { const e = p(q, 1); const m = at(q / N, 0, sheer(q / N) * tall); return [m[0] + (e[0] - m[0]) * b, m[1] - 0.05, m[2] + (e[2] - m[2]) * b]; };
      s.quad(deck(k, 0), deck(k + 1, 0), deck(k + 1, 0.96), deck(k, 0.96), k < 6 ? TEAK : WHITE, 0.6);
    }
    if (len > 14 && !sail) {
      // Portholes run together at this size into a dark line.
      s.quad(at(0.3, side * 1.005, tall * 0.42), at(0.62, side * 1.0, tall * 0.44), at(0.6, side * 1.012, tall * 0.62), at(0.32, side * 1.012, tall * 0.6), GLASS, 0.06, 0.2);
    }
  }
  s.quad(at(0, -beam(0) * 0.76, -0.35), at(0, beam(0) * 0.76, -0.35), at(0, beam(0), sheer(0) * tall), at(0, -beam(0), sheer(0) * tall), paint, 0.2);
  const y = tall * 0.8;
  if (sail) {
    cabin(s, at, 0.32, 0.66, 0.5, y, len * 0.045, 0.1, WHITE);
    const m = at(0.55, 0, y);
    s.pole(m[0], m[1], m[2], 0.075, len * 1.2, [0.7, 0.7, 0.7], 0.35, 0.5, 5);
    // The sail, stowed along the boom under its cover.
    const b = at(0.33, 0, y + len * 0.115);
    s.box(b[0], b[1], b[2], a, len * 0.42, 0.26, 0.24, rng() < 0.5 ? [0.02, 0.06, 0.2] : [0.6, 0.58, 0.5], 0.8);
    for (const [l, q] of [[0.99, 0], [0.55, -0.9], [0.55, 0.9], [0.02, 0]]) {
      const foot = at(l, q, y + 0.2);
      const top: V3 = [m[0], m[1] + len * 1.17, m[2]];
      s.quad(foot, [foot[0] + 0.03, foot[1], foot[2] + 0.03], [top[0] + 0.03, top[1], top[2] + 0.03], top, [0.4, 0.4, 0.42], 0.4, 0.6);
    }
    return;
  }
  const h = Math.min(2.3, len * 0.09) + 0.25;
  // Each deck is set back from the one below and runs aft over it as a roof.
  const decks = len > 22 ? 3 : len > 14 ? 2 : 1;
  const plan = [[0.2, 0.76, 0.76, 0.17], [0.24, 0.58, 0.58, 0.15], [0.29, 0.44, 0.42, 0.07]];
  for (let k = 0; k < decks; k++) {
    const [a0, a1, half, rake] = plan[k];
    cabin(s, at, a0, a1, half, y + h * 0.88 * k, h * 0.88, rake, WHITE);
    const lid = y + h * 0.88 * (k + 1);
    const eave = half * 0.98;
    const back = Math.max(0.05, a0 - 0.13 + k * 0.03);
    const p = [at(back, -eave, lid), at(a0 + 0.2, -eave, lid), at(a0 + 0.2, eave, lid), at(back, eave, lid)];
    s.quad(p[0], p[1], p[2], p[3], WHITE, 0.3);
    const low = p.map(v => [v[0], v[1] - 0.14, v[2]] as V3);
    s.quad(low[3], low[2], low[1], low[0], [0.3, 0.3, 0.3], 0.5);
    for (const [m, q] of [[0, 1], [2, 3], [3, 0]]) s.quad(low[m], low[q], p[q], p[m], WHITE, 0.3);
  }
  // A rail along the foredeck.
  for (const side of [-1, 1]) for (let k = 5; k < N; k++) {
    const e = (q: number, up: number): V3 => at(Math.min(1, q / N) * 0.985 + 0.03, side * beam(Math.min(0.97, q / N)) * 0.95, sheer(q / N) * tall + up);
    s.quad(e(k, 0.62), e(k + 1, 0.62), e(k + 1, 0.67), e(k, 0.67), [0.6, 0.6, 0.62], 0.25, 0.8);
    s.quad(e(k + 1, 0.67), e(k, 0.67), e(k, 0.62), e(k + 1, 0.62), [0.6, 0.6, 0.62], 0.25, 0.8);
  }
  const roof = y + h * 0.88 * decks;
  for (const q of [-0.4, 0.4]) {
    const f = at(0.3, q, roof - 0.1);
    s.pole(f[0], f[1], f[2], 0.05, 0.9, WHITE, 0.3, 0.2, 5);
  }
  const arch = at(0.3, 0, roof + 0.75);
  s.box(arch[0], arch[1], arch[2], a, 0.35, 0.12, wide * 1.0, WHITE, 0.3);
  s.pole(arch[0], arch[1], arch[2], 0.02, 1.6, [0.6, 0.6, 0.6], 0.4, 0.4, 4);
}

/**
 * The quay: a wall of stone with a pale coping, following the edge of the
 * water. The edge is found on a grid and cut across its corners, so a harbour
 * drawn in squares still curves. What it hands back is how far out over the
 * water a place is, half way up the scale at the wall, for the water to break on.
 */
export function quay(box: [number, number, number, number], step: number, wet: (x: number, z: number) => boolean, open: (x: number, z: number) => boolean, level: (x: number, z: number) => number | null, soup: (x: number, z: number) => Soup): { map: Uint8Array; w: number; d: number } {
  const [x0, z0, x1, z1] = box;
  const nx = Math.floor((x1 - x0) / step);
  const nz = Math.floor((z1 - z0) / step);
  const is = new Uint8Array((nx + 1) * (nz + 1));
  for (let b = 0; b <= nz; b++) for (let a = 0; a <= nx; a++) is[b * (nx + 1) + a] = wet(x0 + a * step, z0 + b * step) ? 1 : 0;
  // How wet it is round about, so that the line between runs smoothly.
  const soft = (a: number, b: number): number => {
    let sum = 0;
    let w = 0;
    for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) {
      if (a + p < 0 || b + q < 0 || a + p > nx || b + q > nz) continue;
      const k = 1 / (1 + p * p + q * q);
      sum += k * is[(b + q) * (nx + 1) + a + p];
      w += k;
    }
    return sum / w - 0.5;
  };
  const f = new Float32Array(is.length);
  const map = new Uint8Array(is.length);
  for (let b = 0; b <= nz; b++) for (let a = 0; a <= nx; a++) {
    const k = b * (nx + 1) + a;
    f[k] = soft(a, b);
    map[k] = Math.round((f[k] + 0.5) * 255);
  }
  // Paving from the edge back to where the ground itself begins.
  const by = new Uint8Array(is.length);
  for (let b = 0; b <= nz; b++) for (let a = 0; a <= nx; a++) {
    if (!is[b * (nx + 1) + a]) continue;
    for (let q = -5; q <= 5; q++) for (let p = -5; p <= 5; p++) if (a + p >= 0 && b + q >= 0 && a + p <= nx && b + q <= nz) by[(b + q) * (nx + 1) + a + p] = 1;
  }
  const FLAG: V3 = [0.36, 0.345, 0.315];
  for (let b = 0; b < nz; b++) {
    for (let a = 0; a < nx; a++) {
      const k0 = b * (nx + 1) + a;
      if (!by[k0]) continue;
      const v = [f[b * (nx + 1) + a], f[b * (nx + 1) + a + 1], f[(b + 1) * (nx + 1) + a + 1], f[(b + 1) * (nx + 1) + a]];
      const at = [[0, 0], [1, 0], [1, 1], [0, 1]];
      const cut: number[][] = [];
      for (let k = 0; k < 4; k++) {
        const m = (k + 1) % 4;
        if (v[k] > 0 === v[m] > 0) continue;
        const t = v[k] / (v[k] - v[m]);
        cut.push([x0 + (a + at[k][0] + (at[m][0] - at[k][0]) * t) * step, z0 + (b + at[k][1] + (at[m][1] - at[k][1]) * t) * step]);
      }
      if (v.some(q => q <= 0) && open(x0 + (a + 0.5) * step, z0 + (b + 0.5) * step)) {
        const sea = level(x0 + (a + 0.5) * step, z0 + (b + 0.5) * step);
        const ring: V3[] = [];
        for (let k = 0; k < 4 && sea !== null; k++) {
          const m = (k + 1) % 4;
          const on = (t: number): V3 => [x0 + (a + at[k][0] + (at[m][0] - at[k][0]) * t) * step, sea + 1.33, z0 + (b + at[k][1] + (at[m][1] - at[k][1]) * t) * step];
          if (v[k] <= 0) ring.push(on(0));
          if (v[k] > 0 !== v[m] > 0) ring.push(on(v[k] / (v[k] - v[m])));
        }
        if (ring.length > 2) {
          const s = soup(ring[0][0], ring[0][2]);
          const up: [V3, V3, V3, V3] = [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]];
          ring.reverse();
          for (let k = 1; k < ring.length - 1; k += 2) s.quad(ring[0], ring[k], ring[k + 1], ring[Math.min(k + 2, ring.length - 1)], FLAG, 0.9, 0, undefined, up);
        }
      }
      if (cut.length !== 2) continue;
      const [p, q] = cut;
      const sea = level((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
      if (sea === null) continue;
      const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (long < 0.05) continue;
      let ox = (q[1] - p[1]) / long;
      let oz = -(q[0] - p[0]) / long;
      // `o` points out over the water.
      const wetter = (v[1] + v[2] - v[0] - v[3]) * ox + (v[2] + v[3] - v[0] - v[1]) * oz;
      if (wetter < 0) [ox, oz] = [-ox, -oz];
      const top = sea + 1.35;
      const s = soup(p[0], p[1]);
      const e = (c: number[], out: number, y: number): V3 => [c[0] + ox * out, y, c[1] + oz * out];
      const stone: V3 = [0.30, 0.27, 0.225];
      const cope: V3 = [0.50, 0.475, 0.43];
      s.quad(e(p, 0, sea - 3), e(q, 0, sea - 3), e(q, 0, sea + 0.25), e(p, 0, sea + 0.25), [0.07, 0.075, 0.05], 0.5);
      s.quad(e(p, 0, sea + 0.25), e(q, 0, sea + 0.25), e(q, 0, top - 0.3), e(p, 0, top - 0.3), stone, 0.95);
      s.quad(e(p, 0.12, top - 0.3), e(q, 0.12, top - 0.3), e(q, 0.12, top), e(p, 0.12, top), cope, 0.85);
      s.quad(e(p, 0.12, top), e(q, 0.12, top), e(q, -1.1, top), e(p, -1.1, top), cope, 0.85);
      s.quad(e(p, -1.1, top), e(q, -1.1, top), e(q, -1.1, sea - 2), e(p, -1.1, sea - 2), stone, 0.95);
    }
  }
  return { map, w: nx + 1, d: nz + 1 };
}
