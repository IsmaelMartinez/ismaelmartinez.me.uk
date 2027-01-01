/**
 * What tells you where you are: the buildings and the works that each circuit is known by, those out of the map's own list and
 * those that somebody who has been there would look for. All of them go in one draw.
 */
import * as THREE from 'three';
import type { CircuitId } from '../circuits';
import type { Site } from './around';
import { Soup, bar, type V3 } from './build';
import { inside } from './land';
import { clamp, seededRng } from '../../engine/math';

const STONE: V3 = [0.56, 0.52, 0.44];
const COPPER_GREEN: V3 = [0.19, 0.34, 0.27];
const SLATE: V3 = [0.13, 0.14, 0.16];

/** What stands on a church tower: a slate pyramid, an onion of green copper, or next to nothing on a tower of its own. */
type Cap = 'spire' | 'onion' | 'campanile';
/** Where it stands, the way it lies, how long and wide it is, how high its tower goes, and what it is made of. Out of the map. */
type Church = [x: number, z: number, a: number, long: number, wide: number, tall: number, cap: Cap, wall: V3, roof: V3];

const BRICK: V3 = [0.38, 0.21, 0.13];
const TILES: V3 = [0.34, 0.14, 0.075];
const LIME: V3 = [0.72, 0.66, 0.52];

export const CHURCHES: Partial<Record<CircuitId, readonly Church[]>> = {
  spa: [[-1338, -2091, 0.51, 36, 16, 34, 'spire', [0.3, 0.29, 0.27], SLATE]],
  magnycours: [[1349, 1090, 2.58, 34, 13, 32, 'spire', STONE, [0.24, 0.13, 0.09]]],
  hockenheim: [[-1487, 1259, 0.87, 40, 18, 46, 'spire', [0.6, 0.5, 0.42], SLATE]],
  hungaroring: [[-768, -1420, 0.15, 32, 14, 34, 'onion', LIME, TILES], [1501, 1130, 2.37, 24, 10, 20, 'onion', LIME, TILES]],
  imola: [[293, -811, 1.56, 36, 16, 34, 'campanile', BRICK, TILES], [632, -14, 1.38, 16, 9, 15, 'campanile', [0.55, 0.42, 0.28], TILES], [-122, -1392, 0.6, 66, 26, 44, 'campanile', BRICK, TILES], [-298, -1131, 2.04, 42, 17, 38, 'campanile', BRICK, TILES]],
  monaco: [[-212, 753, 1.74, 72, 24, 34, 'campanile', [0.72, 0.7, 0.64], [0.5, 0.48, 0.44]]],
  montreal: [[992, 480, 1.59, 40, 17, 44, 'spire', [0.4, 0.39, 0.37], [0.45, 0.47, 0.48]]]
};

/** A frame to build in: `at` metres along `a` from a place, across it and up. */
const framed = (x: number, y: number, z: number, a: number) => (along: number, up: number, across: number): V3 => [x + Math.cos(a) * along - Math.sin(a) * across, y + up, z + Math.sin(a) * along + Math.cos(a) * across];

/** A pyramid, or with rounds of its own whatever is turned on a square: `rings` are half widths and heights from the foot up. */
function turned(soup: Soup, at: (l: number, y: number, w: number) => V3, along: number, across: number, rings: readonly (readonly [number, number])[], c: V3, rough = 0.7): void {
  const spot = (k: number, [r, y]: readonly [number, number]): V3 => at(along + [-r, r, r, -r][k % 4], y, across + [-r, -r, r, r][k % 4]);
  for (let e = 1; e < rings.length; e++) for (let k = 0; k < 4; k++) soup.quad(spot(k + 1, rings[e - 1]), spot(k, rings[e - 1]), spot(k, rings[e]), spot(k + 1, rings[e]), c, rough);
}

function church(soup: Soup, y: number, [x, z, a, long, wide, tall, cap, wall, roof]: Church): void {
  const at = framed(x, y, z, a);
  const eaves = Math.min(tall * 0.36, wide * 0.8);
  const ridge = eaves + wide * 0.42;
  const [l, w] = [long / 2, wide / 2];
  soup.box(x, y - 4, z, a, long, eaves + 4, wide, wall);
  for (const e of [-1, 1]) {
    const [p, q] = [at(-l * e, eaves - 0.3, (w + 0.5) * e), at(l * e, eaves - 0.3, (w + 0.5) * e)];
    soup.quad(p, q, at(l * e, ridge, 0), at(-l * e, ridge, 0), roof);
    soup.quad(at(l * e, eaves, -w * e), at(l * e, eaves, w * e), at(l * e, ridge, 0), at(l * e, ridge, 0), wall);
    // Tall windows between the buttresses.
    for (let k = -2; k <= 2; k++) {
      const [m, half] = [(k * long) / 5.6, 0.8];
      soup.quad(at(m - half * e, eaves * 0.28, (w + 0.05) * e), at(m + half * e, eaves * 0.28, (w + 0.05) * e), at(m + half * e, eaves * 0.8, (w + 0.05) * e), at(m - half * e, eaves * 0.8, (w + 0.05) * e), [0.05, 0.055, 0.07], 0.3);
    }
  }
  const half = cap === 'campanile' ? Math.max(1.8, tall * 0.075) : Math.max(2.4, tall * 0.085);
  // A bell tower stands beside its church, any other at the end of it.
  const [ta, tw] = cap === 'campanile' ? [-l * 0.6, w + half + 0.6] : [-l - half * 0.7, 0];
  const top = tall * (cap === 'spire' ? 0.55 : cap === 'onion' ? 0.68 : 0.86);
  const [tx, , tz] = at(ta, 0, tw);
  soup.box(tx, y - 4, tz, a, half * 2, top + 4, half * 2, wall);
  // The belfry, open on every side.
  for (let k = 0; k < 4; k++) {
    const side = framed(tx, y, tz, a + (k * Math.PI) / 2);
    const [o, b] = [half + 0.05, half * 0.45];
    soup.quad(side(-b, top * 0.8, o), side(b, top * 0.8, o), side(b, top * 0.94, o), side(-b, top * 0.94, o), [0.035, 0.035, 0.04], 0.9);
  }
  const caps = {
    spire: [[1.1, 0], [0.62, 0.3], [0, 1]],
    onion: [[1.2, 0], [0.8, 0.16], [1.02, 0.34], [0.78, 0.55], [0.26, 0.7], [0, 1]],
    campanile: [[1.18, 0], [1.18, 0.12], [0, 1]]
  }[cap];
  turned(soup, at, ta, tw, caps.map(([r, up]) => [r * half, top + up * (tall - top)] as const), cap === 'spire' ? SLATE : cap === 'onion' ? COPPER_GREEN : roof);
}

/** The bridge north of the island, a cantilever of green steel: its deck from bank to bank, and over the ship canal the two peaks everybody knows it by. */
function cantilever(soup: Soup, groundAt: Site['groundAt'], lite: boolean): void {
  const GREEN: V3 = [0.15, 0.25, 0.2];
  const LINE: [number, number][] = [[800, -1860], [640, -1935], [325, -1918], [-113, -1865], [-536, -1815], [-760, -1814], [-1072, -1884], [-1763, -2148], [-2454, -2413]];
  const deckAt = (x: number): number => 46 - 34 * Math.min(1, Math.max(0, (x - 200) / 700)) - 26 * Math.min(1, Math.max(0, (-1900 - x) / 600));
  /** Where it goes over the channel, the two piers of it, and how high the steel stands over the deck. */
  const PIERS = [-1210, -1520];
  const peak = (x: number): number => {
    const near = Math.min(...PIERS.map(p => Math.abs(x - p)));
    return x < PIERS[1] - 130 || x > PIERS[0] + 130 ? 0 : 12 + 44 * Math.max(0, 1 - near / 125) ** 1.35;
  };
  const step = lite ? 40 : 20;
  for (let e = 1; e < LINE.length; e++) {
    const [p, q] = [LINE[e - 1], LINE[e]];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = Math.max(1, Math.round(long / step));
    const [sx, sz] = [-(q[1] - p[1]) / long, (q[0] - p[0]) / long];
    for (let k = 0; k < n; k++) {
      const spot = (f: number, side: number, up: number): V3 => {
        const x = p[0] + ((q[0] - p[0]) * f) / n;
        return [x + sx * side, deckAt(x) + up, p[1] + ((q[1] - p[1]) * f) / n + sz * side];
      };
      const [a, b] = [spot(k, 0, 0), spot(k + 1, 0, 0)];
      const [ha, hb] = [peak(a[0]), peak(b[0])];
      for (const side of [-9, 9]) {
        const d = side > 0 ? 1 : -1;
        soup.quad(spot(k + (d > 0 ? 0 : 1), side, -2.4), spot(k + (d > 0 ? 1 : 0), side, -2.4), spot(k + (d > 0 ? 1 : 0), side, 0.6), spot(k + (d > 0 ? 0 : 1), side, 0.6), GREEN, 0.6, 0.2);
        // Truss: below the deck where it only has to be carried, over it at the channel, which is all of it that a phone is shown.
        if (lite && !ha && !hb) continue;
        const [ya, yb] = ha || hb ? [ha, hb] : [-9, -9];
        bar(soup, spot(k, side, ya), spot(k + 1, side, yb), 0.8, GREEN);
        bar(soup, spot(k, side, 0), spot(k, side, ya), 0.45, GREEN);
        if (k % 2) bar(soup, spot(k, side, 0), spot(k + 1, side, yb), 0.45, GREEN);
        else bar(soup, spot(k, side, ya), spot(k + 1, side, 0), 0.45, GREEN);
      }
      soup.quad(spot(k, -9, 0.4), spot(k, 9, 0.4), spot(k + 1, 9, 0.4), spot(k + 1, -9, 0.4), [0.2, 0.2, 0.2]);
      soup.quad(spot(k, 9, -2.4), spot(k, -9, -2.4), spot(k + 1, -9, -2.4), spot(k + 1, 9, -2.4), [0.1, 0.13, 0.11]);
      const between = a[0] < PIERS[0] - 20 && a[0] > PIERS[1] + 20;
      if (k % (lite ? 2 : 4) === 0 && !between) {
        const foot = groundAt(a[0], a[2]);
        if (a[1] - foot > 6) soup.box(a[0], foot - 6, a[2], Math.atan2(sz, sx), 20, a[1] - foot + (ha || hb ? 4 : -3), 4, [0.42, 0.4, 0.36]);
      }
    }
  }
}

/** Boxes of pale concrete piled up beside the river as if by a child, a flat in each. */
function habitat(soup: Soup, y: number, rng: () => number): void {
  const at = framed(-1344, y, 499, 1.42);
  for (let k = -13; k <= 13; k++) {
    const high = 3 + Math.round(8 * Math.abs(Math.sin(k * 0.36 + 1.1)) * (0.8 + 0.2 * rng()));
    for (let f = 0; f < high; f++) {
      const off = ((f * 5 + k * 3) % 7) * 2.4 - 7 + (high - f) * 1.1;
      const [x, h, z] = at(k * 10.4, f * 3.6, off);
      const pale = 0.44 + 0.1 * rng();
      soup.box(x, h, z, 1.42 + (k + f) % 2 * (Math.PI / 2), 11.5, 3.5, 5.6, [pale, pale * 0.95, pale * 0.86]);
      const w = framed(x, h, z, 1.42 + (k + f) % 2 * (Math.PI / 2));
      soup.quad(w(-3.8, 0.7, 2.85), w(2.6, 0.7, 2.85), w(2.6, 2.7, 2.85), w(-3.8, 2.7, 2.85), [0.04, 0.045, 0.055], 0.3);
      soup.quad(w(2.6, 0.7, -2.85), w(-3.8, 0.7, -2.85), w(-3.8, 2.7, -2.85), w(2.6, 2.7, -2.85), [0.04, 0.045, 0.055], 0.3);
    }
  }
}

/** The pavilion France built for the world's fair on the next island: a drum of white fins that lean out as they go up. */
function pavilion(soup: Soup, y: number, lite: boolean): void {
  const N = lite ? 40 : 72;
  const at = (k: number, r: number, up: number): V3 => [46 + Math.cos((k / N) * Math.PI * 2) * r * 1.15, y + up, -124 + Math.sin((k / N) * Math.PI * 2) * r];
  const [WHITE, GLASS]: V3[] = [[0.74, 0.74, 0.72], [0.2, 0.15, 0.07]];
  for (let k = 0; k < N; k++) {
    for (const [r, lo, hi] of [[35, 0, 9], [31, 9, 19], [25, 19, 28]]) {
      soup.quad(at(k + 1, r, lo), at(k, r, lo), at(k, r, hi), at(k + 1, r, hi), GLASS, 0.18, 0.4);
      soup.quad(at(k + 1, r + 2.5, hi - 0.9), at(k, r + 2.5, hi - 0.9), at(k, r + 2.5, hi), at(k + 1, r + 2.5, hi), WHITE, 0.6);
      soup.quad(at(k + 1, r + 2.5, hi), at(k, r + 2.5, hi), at(k, 0, hi + 0.2), at(k + 1, 0, hi + 0.2), [0.5, 0.5, 0.49], 0.8);
    }
    const lean = Math.sin(k * 0.52) * 3;
    bar(soup, at(k, 35.5, -1), at(k + 0.4, 38 + lean, 22 + Math.sin(k * 0.26) * 6), 0.24, WHITE, 0);
  }
}

/** A roller coaster of white tube in the pleasure park behind the pits: up a chain, and round and down in waves. */
function coaster(soup: Soup, groundAt: Site['groundAt'], lite: boolean): void {
  const N = lite ? 60 : 110;
  const spot = (k: number, side = 0): V3 => {
    const a = ((k % N) / N) * Math.PI * 2;
    const r = 1 + 0.24 * Math.cos(a * 3);
    const [x, z] = [800 + Math.cos(a) * (76 * r + side), -262 + Math.sin(a) * (44 * r + side)];
    return [x, groundAt(800, -262) + 9 + 27 * (0.5 + 0.5 * Math.cos(a * 4 + 0.6)) * (0.45 + 0.55 * Math.cos(a / 2) ** 2), z];
  };
  for (let k = 0; k < N; k++) {
    for (const side of [-0.7, 0.7]) bar(soup, spot(k, side), spot(k + 1, side), 0.13, [0.68, 0.09, 0.07]);
    bar(soup, spot(k), spot(k + 1), 0.24, [0.72, 0.72, 0.74]);
    if (k % 2) continue;
    const top = spot(k);
    const foot = groundAt(top[0], top[2]) - 1;
    for (const lean of [-1, 1]) bar(soup, [top[0] + lean * (top[1] - foot) * 0.14, foot, top[2] + lean], top, 0.17, [0.74, 0.74, 0.76]);
    if (top[1] - foot > 12) bar(soup, [top[0] - 1.6, (top[1] + foot) / 2, top[2]], [top[0] + 1.6, (top[1] + foot) / 2, top[2]], 0.12, [0.74, 0.74, 0.76]);
  }
}

/** Monte Carlo over the harbour: the Casino with its two towers and green copper roofs, the prince's palace on the Rock, and the museum that grows out of the cliff. */
function principality(soup: Soup, groundAt: Site['groundAt']): void {
  const CREAM: V3 = [0.72, 0.62, 0.45];
  {
    const y = groundAt(214, -222);
    const a = 0.62 - Math.PI / 2;
    const at = framed(214, y, -222, a);
    const block = (l: number, w: number, long: number, wide: number, up: number, c = CREAM): void => {
      const p = at(l, 0, w);
      soup.box(p[0], y - 5, p[2], a, long, up + 5, wide, c);
    };
    block(0, 0, 44, 30, 15);
    block(0, -17, 20, 6, 18);
    turned(soup, at, 0, 0, [[13, 15], [11, 21], [6, 25], [0, 26]], COPPER_GREEN, 0.55);
    for (const e of [-1, 1]) {
      block(e * 13, -15, 6.4, 6.4, 22);
      turned(soup, at, e * 13, -15, [[3.9, 22], [3.9, 22.8], [2.4, 23], [2.4, 26], [3.1, 26.2], [2.7, 28.2], [1.2, 30], [0.5, 30.6], [0, 34]], COPPER_GREEN, 0.55);
    }
    for (let k = -8; k <= 8; k++) for (const [lo, hi] of [[2, 6.6], [8.6, 12.6]]) {
      const w = -15.06 - (Math.abs(k) < 4 ? 5 : 0);
      if (Math.abs(k) > 4 && Math.abs(k) < 7) continue;
      soup.quad(at(k * 2.5 + 0.7, lo, w), at(k * 2.5 - 0.7, lo, w), at(k * 2.5 - 0.7, hi, w), at(k * 2.5 + 0.7, hi, w), [0.06, 0.055, 0.05], 0.3);
    }
    // Its other three sides, which are what the road up from the harbour comes towards.
    const DARK: V3 = [0.06, 0.055, 0.05];
    for (const [lo, hi] of [[2, 6.6], [8.6, 12.6]]) {
      for (let k = -8; k <= 8; k++) soup.quad(at(k * 2.5 - 0.7, lo, 15.06), at(k * 2.5 + 0.7, lo, 15.06), at(k * 2.5 + 0.7, hi, 15.06), at(k * 2.5 - 0.7, hi, 15.06), DARK, 0.3);
      for (let k = -4; k <= 4; k++) {
        soup.quad(at(22.06, lo, k * 3 + 0.7), at(22.06, lo, k * 3 - 0.7), at(22.06, hi, k * 3 - 0.7), at(22.06, hi, k * 3 + 0.7), DARK, 0.3);
        soup.quad(at(-22.06, lo, k * 3 - 0.7), at(-22.06, lo, k * 3 + 0.7), at(-22.06, hi, k * 3 + 0.7), at(-22.06, hi, k * 3 - 0.7), DARK, 0.3);
      }
    }
    for (const [y0, high, out] of [[7.3, 0.5, 0.5], [13.6, 1.1, 1.2]]) {
      const c = at(0, 0, 0);
      soup.box(c[0], y + y0, c[2], a, 44 + out, high, 30 + out, [0.78, 0.7, 0.55]);
    }
  }
  {
    // The palace, ochre and white behind its battlements, along the edge of the Rock towards the harbour.
    const y = Math.max(...[[-423, 641], [-380, 610], [-450, 600]].map(([x, z]) => groundAt(x, z)));
    const at = framed(-405, y, 632, 0.75);
    const block = (l: number, w: number, long: number, wide: number, up: number, c: V3, teeth: boolean): void => {
      const p = at(l, 0, w);
      soup.box(p[0], y - 12, p[2], 0.75, long, up + 12, wide, c);
      if (!teeth) return;
      for (const e of [-1, 1]) {
        for (let k = 0; k * 2.4 < long; k++) { const q = at(l - long / 2 + 0.7 + k * 2.4, 0, w + (e * (wide - 1)) / 2); soup.box(q[0], y + up, q[2], 0.75, 1.3, 1.5, 1, c); }
        for (let k = 0; k * 2.4 < wide; k++) { const q = at(l + (e * (long - 1)) / 2, 0, w - wide / 2 + 0.7 + k * 2.4); soup.box(q[0], y + up, q[2], 0.75, 1, 1.5, 1.3, c); }
      }
    };
    const [PALE, OCHRE]: V3[] = [[0.74, 0.68, 0.56], [0.66, 0.5, 0.3]];
    block(0, 0, 96, 16, 15, OCHRE, false);
    block(-46, 30, 16, 60, 15, PALE, false);
    for (const [l, w, up] of [[-44, 0, 26], [-10, -4, 24], [28, 0, 27], [48, 4, 22]]) block(l, w, 11, 11, up, PALE, true);
    for (let k = -18; k <= 18; k++) for (const [lo, hi] of [[3, 5.6], [8.4, 11.4]]) for (const w of [-8.06, 8.06]) {
      const e = w < 0 ? -1 : 1;
      soup.quad(at(k * 2.5 - 0.6 * e, lo, w), at(k * 2.5 + 0.6 * e, lo, w), at(k * 2.5 + 0.6 * e, hi, w), at(k * 2.5 - 0.6 * e, hi, w), [0.1, 0.085, 0.07], 0.5);
    }
  }
  {
    const y = groundAt(15, 700);
    const at = framed(15, y, 712, 2.49);
    const p = at(0, 0, 0);
    soup.box(p[0], y - 40, p[2], 2.49, 98, 60, 22, [0.72, 0.68, 0.58]);
    soup.box(p[0], y - 40, p[2], 2.49, 24, 68, 26, [0.75, 0.71, 0.61]);
    for (let k = -9; k <= 9; k++) for (const w of [-11.06, 11.06]) {
      const e = w < 0 ? -1 : 1;
      const o = Math.abs(k) < 3 ? w + 2 * e : w;
      soup.quad(at(k * 5 - 1.3 * e, 2, o), at(k * 5 + 1.3 * e, 2, o), at(k * 5 + 1.3 * e, 15, o), at(k * 5 - 1.3 * e, 15, o), [0.09, 0.08, 0.075], 0.4);
    }
  }
}

/** Something of thin pieces that is seen from far off as one: every piece counts for as much as `area` square metres of wall. */
function whole(soup: Soup, area: number, build: () => void): void {
  soup.whole = area;
  build();
  soup.whole = 0;
}

/** The ones of each circuit that the map only has as a name. */
function known(s: Site, soup: Soup): void {
  const { t, land, lite } = s;
  const ground = (x: number, z: number): number => (inside(s.box, x, z) || inside(land, x, z) ? s.groundAt(x, z) : land.farAt(x, z));
  whole(soup, 12, () => { for (const c of CHURCHES[t.id] ?? []) church(soup, ground(c[0], c[1]), c); });
  if (t.id === 'montreal') {
    // Across the river, where no shadow of theirs is ever seen, and on one side of the picture only.
    const over = new Soup();
    whole(over, 60, () => cantilever(over, ground, lite));
    habitat(over, ground(-1344, 499), seededRng(1967));
    s.add(over.geometry(), s.mats.props, false, false);
    whole(soup, 6, () => pavilion(soup, ground(46, -124), lite));
  } else if (t.id === 'suzuka') whole(soup, 6, () => coaster(soup, ground, lite));
  else if (t.id === 'monaco') whole(soup, 8, () => principality(soup, ground));
}

/** Towers, a big wheel, the old banking: what the map has a place for, and then the rest. */
export function landmarks(s: Site): void {
  const soup = new Soup();
  for (const m of s.land.marks) {
    const y = s.groundAt(m.x, m.z);
    if (m.kind === 'biosphere') {
      const ball = new THREE.IcosahedronGeometry(38, s.lite ? 4 : 6);
      const p = ball.getAttribute('position');
      const seen = new Set<string>();
      const at = (k: number): V3 => [m.x + p.getX(k), y + 25 + p.getY(k), m.z + p.getZ(k)];
      for (let k = 0; k < p.count; k += 3) {
        for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
          const [q, r] = [at(k + a), at(k + b)];
          const key = [q, r].map(v => v.map(c => c.toFixed(0)).join()).sort().join('|');
          if (seen.has(key) || q[1] < y - 2) continue;
          seen.add(key);
          bar(soup, q, r, s.lite ? 0.3 : 0.22, [0.62, 0.64, 0.66], 0.5);
        }
      }
      ball.dispose();
      for (const [dy, r, h] of [[4, 14, 5], [13, 18, 4], [22, 15, 4], [30, 9, 4]]) soup.pole(m.x, y + dy, m.z, r, h, [0.5, 0.52, 0.54], 0.4, 0.3, 14);
    } else if (m.kind === 'dome') {
      // A sports palace: a drum of leaning piers and over it a shallow dome of folded copper sheets.
      const R = 82;
      const at = (k: number, e: number, r: number, up: number): V3 => {
        const q = ((k + e / 2) / 40) * Math.PI * 2;
        return [m.x + Math.cos(q) * r, y + up, m.z + Math.sin(q) * r];
      };
      const RINGS = 9;
      for (let k = 0; k < 40; k++) {
        soup.quad(at(k + 1, 0, R + 4, -3), at(k, 0, R + 4, -3), at(k, 0, R, 9), at(k + 1, 0, R, 9), [0.36, 0.35, 0.33], 0.9);
        soup.quad(at(k + 1, 0, R, 8), at(k, 0, R, 8), at(k, 0, R - 5, 13), at(k + 1, 0, R - 5, 13), [0.06, 0.065, 0.07], 0.35);
        if (k % 2 === 0) bar(soup, at(k, 0, R + 13, -2), at(k, 0, R + 1, 13), 0.9, [0.5, 0.48, 0.45], 0);
      }
      const COPPER: V3[] = [[0.4, 0.13, 0.045], [0.33, 0.11, 0.04], [0.45, 0.155, 0.055], [0.29, 0.105, 0.05]];
      const spot = (k: number, ring: number, out = 0): V3 => {
        const f = 1 - ring / RINGS;
        return at(k, ring % 2, (R + 2) * f, 12 + (m.h - 12) * (1 - f * f) + out);
      };
      for (let ring = 0; ring < RINGS; ring++) for (let k = 0; k < 40; k++) {
        // Each sheet is a pyramid of its own, so that every one of them takes the sun another way.
        const c = [spot(k, ring), spot(k + 1, ring), spot(k + 1, ring + 1), spot(k, ring + 1)];
        const tip: V3 = [0, 1, 2].map(q => (c[0][q] + c[1][q] + c[2][q] + c[3][q]) / 4 + (q === 1 ? 2.1 : 0)) as V3;
        for (let e = 0; e < 4; e++) soup.quad(c[(e + 1) % 4], c[e], tip, tip, COPPER[(k * 3 + ring * 5 + (e >> 1)) % 4], 0.42, 0.55);
      }
    } else if (m.kind === 'big_wheel') {
      const near = s.t.nearest(m.x, m.z);
      const a = near.i < 0 ? 0 : Math.atan2(s.t.z[near.i] - m.z, s.t.x[near.i] - m.x) + Math.PI / 2;
      const R = 23;
      const hub: V3 = [m.x, y + R + 4, m.z];
      const at = (k: number, r: number, off: number): V3 => [hub[0] + Math.cos(a) * Math.cos(k) * r - Math.sin(a) * off, hub[1] + Math.sin(k) * r, hub[2] + Math.sin(a) * Math.cos(k) * r + Math.cos(a) * off];
      const N = 28;
      for (let k = 0; k < N; k++) {
        const [p, q] = [(k / N) * Math.PI * 2, ((k + 1) / N) * Math.PI * 2];
        for (const off of [-1.6, 1.6]) {
          bar(soup, at(p, R, off), at(q, R, off), 0.2, [0.7, 0.7, 0.72]);
          bar(soup, at(p, R - 2.2, off), at(q, R - 2.2, off), 0.12, [0.7, 0.7, 0.72]);
          if (k % 2 === 0) bar(soup, at(p, 0.5, off), at(p, R, off), 0.09, [0.7, 0.7, 0.72]);
        }
        const g = at(p, R + 0.6, 0);
        soup.box(g[0], g[1] - 2.6, g[2], a, 2, 2.1, 2, [[0.62, 0.06, 0.05], [0.06, 0.2, 0.55], [0.7, 0.55, 0.05], [0.1, 0.4, 0.2]][k % 4] as V3, 0.4);
      }
      for (const off of [-3.4, 3.4]) for (const d of [-11, 11]) bar(soup, at(0, 0, off * 0.6), [hub[0] + Math.cos(a) * d - Math.sin(a) * off, y - 1, hub[2] + Math.sin(a) * d + Math.cos(a) * off], 0.45, [0.72, 0.72, 0.74]);
    } else if (m.kind === 'banking' && m.line) {
      // Monza's old oval, steep and grey, standing among the trees.
      const mapped: [number, number][] = [];
      for (let k = 0; k < m.line.length; k += 2) mapped.push([m.line[k], m.line[k + 1]]);
      let turn = 0;
      for (let k = 1; k < mapped.length - 1; k++) turn += (mapped[k][0] - mapped[k - 1][0]) * (mapped[k + 1][1] - mapped[k][1]) - (mapped[k][1] - mapped[k - 1][1]) * (mapped[k + 1][0] - mapped[k][0]);
      const out = turn > 0 ? 1 : -1;
      const long = mapped.reduce((q, p, k) => q + (k ? Math.hypot(p[0] - mapped[k - 1][0], p[1] - mapped[k - 1][1]) : 0), 0);
      const bends = Math.abs(turn) > 60 && long > 60;
      const STEP = 8;
      const L = mapped.slice(0, -1).flatMap((p, k): [number, number][] => {
        const q = mapped[k + 1];
        const parts = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / STEP));
        return Array.from({ length: parts }, (_, e) => [p[0] + ((q[0] - p[0]) * e) / parts, p[1] + ((q[1] - p[1]) * e) / parts]);
      });
      L.push(mapped[mapped.length - 1]);
      const SHAPE = bends ? [[-5, 0.1], [-1.5, 0.8], [1.5, 2.3], [4.4, 5.4], [4.9, 5.4], [5.4, -1]] : [[-5, 0.1], [5, 0.1], [5.2, -1]];
      const spot = (k: number, o: number): [number, number] => {
        const p = L[Math.max(0, k - 1)];
        const q = L[Math.min(L.length - 1, k + 1)];
        const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        return [L[k][0] + ((q[1] - p[1]) / d) * out * o, L[k][1] - ((q[0] - p[0]) / d) * out * o];
      };
      // Asked of the whole length before any of it is built, or each piece would keep the next one out; and a wall
      // that high is no neighbour for a stand's front row.
      const room = L.map((_, k) => [...SHAPE.map(v => v[0]), ...(bends ? [-18, -11, 11, 18] : [])].every(o => {
        const p = spot(k, o);
        return !inside(s.box, p[0], p[1]) || s.clear(p[0], p[1], 2);
      }));
      for (let from = 0; from < L.length; from++) {
        if (!room[from]) continue;
        let to = from;
        while (room[to + 1]) to++;
        // It comes up out of the ground and goes back into it, rather than ending in a sawn-off block.
        const up = (k: number): number => {
          const f = bends ? clamp((Math.min(k - from, to - k) * STEP) / 48, 0, 1) : 1;
          return f * f * (3 - 2 * f);
        };
        const cut = (k: number): V3[] => {
          const g = s.groundAt(L[k][0], L[k][1]);
          return SHAPE.map(([o, h]) => {
            const p = spot(k, o);
            return [p[0], g + (h > 0 ? 0.1 + (h - 0.1) * up(k) : h), p[1]];
          });
        };
        if (!bends || (to - from) * STEP > 60) for (let k = from; k < to; k++) {
          const [a, b] = [cut(k), cut(k + 1)];
          for (let q = 0; q < SHAPE.length - 1; q++) soup.quad(a[q], a[q + 1], b[q + 1], b[q], [0.36, 0.355, 0.34], 0.95);
          for (let e = 0; e <= 3; e++) for (let q = 0; q < SHAPE.length; q += 2) s.take(a[q][0] + ((b[q][0] - a[q][0]) * e) / 3, a[q][2] + ((b[q][2] - a[q][2]) * e) / 3);
        }
        from = to;
      }
    } else if (['tower', 'communications_tower', 'water_tower', 'chimney', 'lighthouse', 'mast'].includes(m.kind)) {
      if (inside(s.box, m.x, m.z) && !s.clear(m.x, m.z, 4)) continue;
      const tall = clamp(m.h || (m.kind === 'chimney' ? 32 : m.kind === 'water_tower' ? 28 : 20), 8, 150);
      if (m.kind === 'water_tower') {
        soup.pole(m.x, y - 1, m.z, 1.7, tall * 0.72 + 1, [0.62, 0.61, 0.58], 0.9, 0, 12, 1.4);
        soup.pole(m.x, y + tall * 0.7, m.z, 1.6, tall * 0.13, [0.62, 0.61, 0.58], 0.9, 0, 14, 5);
        soup.pole(m.x, y + tall * 0.83, m.z, 5, tall * 0.14, [0.66, 0.65, 0.62], 0.9, 0, 14, 4.6);
        soup.lid(m.x, y + tall * 0.97, m.z, 4.6, [0.5, 0.5, 0.48], 0.9, 14);
      } else if (m.kind === 'chimney') soup.pole(m.x, y - 1, m.z, 1.6, tall + 1, [0.42, 0.24, 0.18], 0.9, 0, 12, 1);
      else soup.pole(m.x, y - 1, m.z, 0.5 + tall * 0.008, tall + 1, [0.5, 0.51, 0.53], 0.5, 0.5, 6, 0.18);
    }
  }
  known(s, soup);
  if (!soup.empty) s.add(soup.geometry(), s.mats.props, true);
}
