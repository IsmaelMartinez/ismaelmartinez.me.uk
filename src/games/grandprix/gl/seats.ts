/**
 * Rows of seats and the people in them, the same for every stand: one sloping sheet for the steps, and an upright strip
 * along each row for the seats and whoever is sitting there. The shader of both (`crowd` in `materials.ts`) seats a person
 * every `PITCH` metres, leaves a gangway every `AISLE` seats and draws the treads of it, so that a step costs no geometry.
 */
import { underLamps, type Soup, type V3 } from './build';
import { aloft, type Aloft } from './aloft';

/** Metres from one seat to the next, and how tall the strip is. Tied to the sheet `scripts/grandprix/crowd.py` draws. */
export const PITCH = 0.6;
export const TALL = 2.2;
/** Seats from one gangway to the next, and how many of them it takes up. */
export const AISLE = 22;
export const GAP = 2;
/** Rows a stand may have before its numbers run into the next one's. */
export const ROWS = 41;

/**
 * What a strip of the `crowd` material is, in the second number of its finish. For seats that is how full they are in
 * hundredths, and after the point how much of the daylight a roof takes from them; less than nought where the seats run the
 * other way. Over `STEPS` it is the steps under them, over `SHEET` a roof seen from below, and over `BANK` people on grass.
 */
export const STEPS = 200;
export const SHEET = 300;
export const BANK = 400;
export const sat = (full: number, dim = 0): number => Math.round(Math.min(1, Math.max(0, full)) * 100) + Math.min(0.9375, Math.round(dim * 16) / 16);

export interface Seating {
  /** Along the stand: the foot of the front row and the top of the back one, as seen from the front, left to right unless `flip`. */
  points: { a: V3; b: V3 }[];
  flip: boolean;
  rows: number;
  colour: V3;
  /** Share of seats taken, `u` metres along and on row `j`. */
  full: (u: number, j: number) => number;
  /** How much of the daylight does not reach row `j`, from nought to one. */
  dim?: (j: number) => number;
  /** Tells one stand from another. */
  seed: number;
  people: Soup;
  steel: Soup;
  /** For a phone: no rails, which are thinner than a dot there from anywhere. */
  lite?: boolean;
  /** Every so many gangways has a way in from under the seats, on this row. */
  mouth?: number;
  /** Takes the flags and what else is held up over this stand. */
  flags?: Aloft;
}

const TREAD: V3 = [0.4, 0.395, 0.38];
const RAIL: V3 = [0.3, 0.31, 0.32];
const DARK: V3 = [0.03, 0.031, 0.035];
/** The finish of what a stand's roof keeps the sun off: painted, and with hardly any lamplight on it. */
export const SHADED = underLamps(0, 0.12);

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
  const finish = o.dim ? SHADED : 0;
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
    const first = (o.seed % 97) * ROWS;
    const lift = (p.b[1] - p.a[1]) / rows;
    // Through the foot of every strip, or the steps would show between two rows.
    const at = (g: { a: V3; b: V3 }, r: number): V3 => {
      const v = mix(g.a, g.b, r / rows);
      return [v[0], g.a[1] + ((g.b[1] - g.a[1]) * (r - 0.62)) / rows, v[2]];
    };
    face(people, at(p, 0), at(q, 0), at(q, rows), at(p, rows), TREAD, first, flip ? -STEPS : STEPS, [u0, 0, u1, 0, u1, rows, u0, rows]);
    // The same from below: what is under it lies in its shadow.
    face(steel, at(p, 0), at(q, 0), at(q, rows), at(p, rows), DARK, 0.95);
    for (let j = 0; j < rows; j++) {
      const told = sat(o.full(along + len / 2, j), o.dim?.(j));
      face(people, on(p, j, 0.62, 0), on(q, j, 0.62, 0), on(q, j, 0.62, TALL), on(p, j, 0.62, TALL), o.colour, j + first, flip ? -told : told, [u0, 0, u1, 0, u1, 1, u0, 1], out);
    }
    if (o.flags) {
      const step = (u: number, j: number): V3 => {
        const f = (u * PITCH - along) / len;
        return on({ a: mix(p.a, q.a, f), b: mix(p.b, q.b, f) }, j, 0.62, 0);
      };
      aloft(o.flags, step, u0, u1, rows, out, o.seed + k * 13, first);
    }
    for (let g = Math.ceil(u0 / AISLE); g * AISLE + GAP <= u1; g++) {
      const across = (e: number): { a: V3; b: V3 } => {
        const f = ((g * AISLE + e) * PITCH - along) / len;
        return { a: mix(p.a, q.a, f), b: mix(p.b, q.b, f) };
      };
      const j = o.mouth;
      if (j && g % 2 === 0) {
        // A way in: walls either side of a dark door, and its roof running back into the steps above.
        const [m, n, wm, wn] = [across(0.12), across(GAP - 0.12), across(-0.16), across(GAP + 0.16)];
        const high = Math.min(2.15, lift * (rows - j - 1));
        const reach = high / lift;
        face(steel, on(m, j, 0.1, 0), on(n, j, 0.1, 0), on(n, j, 0.1, high - 0.25), on(m, j, 0.1, high - 0.25), DARK, 0.95, finish);
        face(steel, on(wm, j, 0.05, high - 0.25), on(wn, j, 0.05, high - 0.25), on(wn, j, 0.05, high + 0.3), on(wm, j, 0.05, high + 0.3), TREAD, 0.9, finish);
        face(steel, on(wm, j, 0.05, high), on(wn, j, 0.05, high), on(wn, j, reach, high), on(wm, j, reach, high), TREAD, 0.9, finish);
        for (const w of [wm, wn]) face(steel, on(w, j, 0.05, 0), on(w, j, reach, high), on(w, j, reach, high + 0.1), on(w, j, 0.05, high + 0.3), TREAD, 0.9, finish);
      }
      if (o.lite) continue;
      const mid = across(GAP / 2);
      const from = j && g % 2 === 0 ? j + 5 : 1;
      if (from >= rows - 2) continue;
      const [c, d] = [on(mid, from, 0.3, 1), on(mid, rows - 1, 0.3, 1)];
      face(steel, [c[0], c[1] - 0.03, c[2]], [d[0], d[1] - 0.03, d[2]], [d[0], d[1] + 0.03, d[2]], [c[0], c[1] + 0.03, c[2]], RAIL, 0.4, finish || 0.5);
    }
    if (!o.lite) {
      // A rail along the front, over the parapet.
      for (const up of [0.55, 1.05]) {
        const [c, d] = [on(p, 0, 0.12, up), on(q, 0, 0.12, up)];
        face(steel, c, d, [d[0], d[1] + 0.05, d[2]], [c[0], c[1] + 0.05, c[2]], RAIL, 0.4, 0.5);
      }
      for (let e = 0; e < len - 1; e += 4) {
        const f = e / len;
        const c = on({ a: mix(p.a, q.a, f), b: mix(p.b, q.b, f) }, 0, 0.12, 0);
        steel.pole(c[0], c[1], c[2], 0.03, 1.1, RAIL, 0.4, 0.5, 3);
      }
    }
    along += len;
  }
}
