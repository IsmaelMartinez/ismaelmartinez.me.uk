/**
 * Rows of seats and the people in them, the same for every stand: real steps, with an upright strip along each for
 * the seats and whoever is sitting there. The strip's shader (`crowd` in `materials.ts`) seats a person every
 * `PITCH` metres and leaves a gangway every `AISLE` seats; the steps and rails of the gangway are built here.
 */
import type { Soup, V3 } from './build';
import { aloft, type Aloft } from './crowd';

/** Metres from one seat to the next, and how tall the strip is. Tied to the sheet `scripts/grandprix/crowd.py` draws. */
export const PITCH = 0.6;
export const TALL = 2.2;
/** Seats from one gangway to the next, and how many of them it takes up. */
export const AISLE = 22;
export const GAP = 2;

export interface Seating {
  /** Along the stand: the foot of the front row and the top of the back one, as seen from the front, left to right unless `flip`. */
  points: { a: V3; b: V3 }[];
  flip: boolean;
  rows: number;
  colour: V3;
  /** Panels along the front wall. */
  hung: boolean;
  /** Share of seats taken. */
  full: number;
  /** Tells one stand from another. */
  seed: number;
  people: Soup;
  steel: Soup;
  /** Takes the flags and what else is held up over this stand. */
  flags?: Aloft;
}

const STEP: V3 = [0.4, 0.395, 0.38];
const RISER: V3 = [0.27, 0.27, 0.265];
const NOSE: V3 = [0.62, 0.5, 0.08];
const RAIL: V3 = [0.62, 0.63, 0.64];

export function seating(o: Seating): void {
  const { points, rows, people, steel, flip } = o;
  const mix = (a: V3, b: V3, f: number): V3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  /** On row `j`'s step, `f` of the way back along it, `up` above it. */
  const on = (p: { a: V3; b: V3 }, j: number, f: number, up: number): V3 => {
    const g = mix(p.a, p.b, (j + f) / rows);
    return [g[0], p.a[1] + ((p.b[1] - p.a[1]) * j) / rows + up, g[2]];
  };
  const face = (soup: Soup, p: V3, q: V3, qu: V3, pu: V3, c: V3, rough: number, metal = 0, uv?: number[], n?: V3): void => {
    const ns = n && ([n, n, n, n] as [V3, V3, V3, V3]);
    if (flip) soup.quad(q, p, pu, qu, c, rough, metal, uv && [uv[2], uv[3], uv[0], uv[1], uv[6], uv[7], uv[4], uv[5]], ns);
    else soup.quad(p, q, qu, pu, c, rough, metal, uv, ns);
  };
  let along = 0;
  for (let k = 0; k < points.length - 1; k++) {
    const p = points[k];
    const q = points[k + 1];
    const len = Math.hypot((p.a[0] + p.b[0] - q.a[0] - q.b[0]) / 2, (p.a[2] + p.b[2] - q.a[2] - q.b[2]) / 2);
    const back: V3 = [p.b[0] - p.a[0], 0, p.b[2] - p.a[2]];
    const l = Math.hypot(back[0], back[2]) || 1;
    // Leaning up a little, so that the sky lights them as it would a row of heads and shoulders.
    const out: V3 = [(-back[0] / l) * 0.85, 0.53, (-back[2] / l) * 0.85];
    const [u0, u1] = [along / PITCH, (along + len) / PITCH];
    for (let j = 0; j < rows; j++) {
      const lift = (p.b[1] - p.a[1]) / rows;
      const lower = j ? -lift : -0.3;
      face(steel, on(p, j, 0, lower), on(q, j, 0, lower), on(q, j, 0, 0), on(p, j, 0, 0), RISER, 0.95);
      face(steel, on(p, j, 0, 0), on(q, j, 0, 0), on(q, j, 1, 0), on(p, j, 1, 0), STEP, 0.92);
      face(people, on(p, j, 0.62, 0), on(q, j, 0.62, 0), on(q, j, 0.62, TALL), on(p, j, 0.62, TALL), o.colour, j + (o.seed % 97) * 41, flip ? -o.full : o.full, [u0, 0, u1, 0, u1, 1, u0, 1], out);
    }
    if (o.flags) {
      const step = (u: number, j: number): V3 => {
        const f = (u * PITCH - along) / len;
        return on({ a: mix(p.a, q.a, f), b: mix(p.b, q.b, f) }, j, 0.62, 0);
      };
      aloft(o.flags, step, u0, u1, rows, out, o.seed + k * 13);
    }
    // Gangways: a step between each two rows with a painted edge, and a rail up the middle.
    for (let g = Math.ceil(u0 / AISLE); g * AISLE + GAP <= u1; g++) {
      const at = (e: number): { a: V3; b: V3 } => {
        const f = ((g * AISLE + e) * PITCH - along) / len;
        return { a: mix(p.a, q.a, f), b: mix(p.b, q.b, f) };
      };
      const [m, n, mid] = [at(0.15), at(GAP - 0.15), at(GAP / 2)];
      const half = (p.b[1] - p.a[1]) / rows / 2;
      for (let j = 0; j < rows; j++) {
        face(steel, on(m, j, 0.55, 0), on(n, j, 0.55, 0), on(n, j, 0.55, half), on(m, j, 0.55, half), RISER, 0.95);
        face(steel, on(m, j, 0.55, half), on(n, j, 0.55, half), on(n, j, 1, half), on(m, j, 1, half), STEP, 0.92);
        face(steel, on(m, j, 0.55, half + 0.01), on(n, j, 0.55, half + 0.01), on(n, j, 0.63, half + 0.01), on(m, j, 0.63, half + 0.01), NOSE, 0.7);
        face(steel, on(m, j, 0, 0.01), on(n, j, 0, 0.01), on(n, j, 0.08, 0.01), on(m, j, 0.08, 0.01), NOSE, 0.7);
        if (j % 3 === 1) {
          const c = on(mid, j, 0.3, 0);
          steel.pole(c[0], c[1], c[2], 0.025, 1, RAIL, 0.4, 0.5, 3);
        }
      }
      const [c, d] = [on(mid, 1, 0.3, 1), on(mid, rows - 1, 0.3, 1)];
      face(steel, [c[0], c[1] - 0.03, c[2]], [d[0], d[1] - 0.03, d[2]], [d[0], d[1] + 0.03, d[2]], [c[0], c[1] + 0.03, c[2]], RAIL, 0.4, 0.5);
      face(steel, [d[0], d[1] - 0.03, d[2]], [c[0], c[1] - 0.03, c[2]], [c[0], c[1] + 0.03, c[2]], [d[0], d[1] + 0.03, d[2]], RAIL, 0.4, 0.5);
    }
    // The parapet is hung with panels in the seats' colour and white.
    if (o.hung) {
      const n = Math.max(1, Math.round(len / 3));
      for (let e = 0; e < n; e++) {
        const [m, w] = [(e + 0.03) / n, (e + 0.97) / n].map(f => ({ a: mix(p.a, q.a, f), b: mix(p.b, q.b, f) }));
        const c: V3 = (Math.floor(along / 3) + e) % 3 ? [o.colour[0] * 1.3 + 0.02, o.colour[1] * 1.3 + 0.02, o.colour[2] * 1.3 + 0.02] : [0.7, 0.7, 0.68];
        face(steel, on(m, 0, -0.08, -0.85), on(w, 0, -0.08, -0.85), on(w, 0, -0.08, 0.25), on(m, 0, -0.08, 0.25), c, 0.6);
      }
    }
    // A rail along the front, over the parapet.
    for (const up of [0.55, 1.05]) {
      const [c, d] = [on(p, 0, 0.12, up), on(q, 0, 0.12, up)];
      face(steel, c, d, [d[0], d[1] + 0.05, d[2]], [c[0], c[1] + 0.05, c[2]], RAIL, 0.4, 0.5);
    }
    for (let e = 0; e < len; e += 2) {
      const f = e / len;
      const c = on({ a: mix(p.a, q.a, f), b: mix(p.b, q.b, f) }, 0, 0.12, 0);
      steel.pole(c[0], c[1], c[2], 0.025, 1.1, RAIL, 0.4, 0.5, 3);
    }
    along += len;
  }
}
