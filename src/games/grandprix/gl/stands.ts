/**
 * The grandstands: what each circuit's are built of and painted, who sits in them, and the building of one from the ribs it
 * stands on, which is the same for those of the map (`terraces`) and those that follow the road (`stand` in `world.ts`).
 * The seats themselves are `seats.ts`.
 */
import { CIRCUITS, type CircuitDef, type CircuitId } from '../circuits';
import { fromLine, pitSide } from '../pits';
import { DS, wrap, type Track } from '../track';
import { regions, type Site } from './around';
import { flatUv, stripUv, STRIPS } from './boards';
import { FRONT, bar, wall, type frontage, type Soup, type V3 } from './build';
import type { Aloft } from './aloft';
import type { Terrace } from './land';
import { seating, SHADED, SHEET } from './seats';

const CONCRETE: V3 = [0.46, 0.45, 0.43];
const FRAME: V3 = [0.3, 0.32, 0.36];
const TUBE: V3 = [0.52, 0.54, 0.56];
const DARK: V3 = [0.035, 0.036, 0.04];
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * How a stand is built. `shed`: a sheet roof on posts between the seats. `mast`: white steel hung from masts behind, with
 * nothing in front of anybody. `slab`: concrete, a thick roof reaching out over raking frames. `vault`: a roof bent from one
 * sheet. `bowl`: open terraces of concrete on frames. `tubes`: scaffolding with benches, up for the race and down after it.
 */
export type Kind = 'shed' | 'mast' | 'slab' | 'vault' | 'bowl' | 'tubes';
interface House {
  /** Along the start line, elsewhere under a roof, and elsewhere without one. */
  main: Kind; roofed: Kind; open: Kind;
  /** The two colours of its seats, and what is painted: edges of roofs, bands along the back. */
  seats: [V3, V3];
  paint: V3;
  /** What the home crowd wears, the share of them who do, and how warm it is there: over nought in straw hats, under it in jackets. */
  home: [V3, V3];
  share?: number;
  warm?: number;
  /** Metres of grass bank with people on them; a few at every circuit unless it says otherwise. */
  banks?: number;
  /** Metres of bank thrown up for them where the land is flat (`mounds` in `onlookers.ts`). */
  mounds?: number;
  /** And about how many metres of it along the straights of the first half of the lap, where a flat place would be all lawn and sky. */
  along?: number;
  /** The colours of the smoke they let off there on the great occasions. */
  smoke?: V3[];
}
const [RED, WHITE, NAVY, BLUE, GREEN, GOLD, GREY]: V3[] = [[0.46, 0.035, 0.03], [0.6, 0.6, 0.58], [0.04, 0.08, 0.26], [0.05, 0.17, 0.46], [0.03, 0.2, 0.1], [0.62, 0.42, 0.04], [0.32, 0.33, 0.35]];
export const HOUSE: Record<CircuitId, House> = {
  kyalami: { main: 'shed', roofed: 'shed', open: 'tubes', seats: [GREEN, GOLD], paint: [0.05, 0.24, 0.13], home: [GOLD, GREEN], warm: 0.3, banks: 600, mounds: 480 },
  mexico: { main: 'slab', roofed: 'slab', open: 'bowl', seats: [GREEN, RED], paint: [0.5, 0.1, 0.12], home: [GREEN, RED], warm: 0.45, mounds: 160, smoke: [[0.06, 0.28, 0.12], [0.62, 0.05, 0.04]] },
  interlagos: { main: 'slab', roofed: 'slab', open: 'tubes', seats: [BLUE, GOLD], paint: [0.06, 0.3, 0.14], home: [GOLD, GREEN], share: 0.35, warm: 0.2, banks: 700, mounds: 320, smoke: [[0.5, 0.38, 0.06], [0.06, 0.29, 0.12]] },
  montmelo: { main: 'mast', roofed: 'mast', open: 'bowl', seats: [GREY, RED], paint: [0.5, 0.06, 0.05], home: [GOLD, RED], warm: 0.2, banks: 600, mounds: 520 },
  imola: { main: 'shed', roofed: 'slab', open: 'tubes', seats: [RED, GREY], paint: [0.5, 0.05, 0.04], home: [RED, GOLD], share: 0.35, banks: 600, mounds: 160, smoke: [[0.62, 0.05, 0.04], [0.62, 0.6, 0.56], [0.06, 0.28, 0.12]] },
  monaco: { main: 'tubes', roofed: 'tubes', open: 'tubes', seats: [NAVY, WHITE], paint: [0.5, 0.05, 0.05], home: [WHITE, RED], warm: 0.2, banks: 160 },
  montreal: { main: 'tubes', roofed: 'shed', open: 'tubes', seats: [GREY, BLUE], paint: [0.1, 0.22, 0.5], home: [RED, WHITE] },
  magnycours: { main: 'vault', roofed: 'vault', open: 'bowl', seats: [BLUE, WHITE], paint: [0.07, 0.16, 0.5], home: [BLUE, WHITE], mounds: 360 },
  silverstone: { main: 'shed', roofed: 'shed', open: 'tubes', seats: [NAVY, RED], paint: [0.06, 0.12, 0.32], home: [WHITE, RED], warm: -0.4, banks: 2000, mounds: 520, along: 800 },
  hockenheim: { main: 'shed', roofed: 'mast', open: 'bowl', seats: [GREY, BLUE], paint: [0.12, 0.13, 0.15], home: [GOLD, RED], mounds: 120 },
  hungaroring: { main: 'vault', roofed: 'vault', open: 'bowl', seats: [RED, GREEN], paint: [0.5, 0.06, 0.05], home: [RED, GREEN], banks: 700, mounds: 420 },
  spa: { main: 'shed', roofed: 'shed', open: 'tubes', seats: [RED, GOLD], paint: [0.13, 0.07, 0.045], home: [RED, GOLD], warm: -0.5, banks: 700, mounds: 360 },
  monza: { main: 'slab', roofed: 'slab', open: 'tubes', seats: [GREY, RED], paint: [0.44, 0.42, 0.37], home: [RED, GOLD], share: 0.32, mounds: 140, smoke: [[0.62, 0.05, 0.04], [0.62, 0.6, 0.56], [0.06, 0.28, 0.12]] },
  estoril: { main: 'slab', roofed: 'slab', open: 'bowl', seats: [BLUE, WHITE], paint: [0.06, 0.2, 0.46], home: [GREEN, RED], warm: 0.35, banks: 400, mounds: 160 },
  suzuka: { main: 'mast', roofed: 'mast', open: 'bowl', seats: [BLUE, RED], paint: [0.62, 0.62, 0.6], home: [WHITE, RED], share: 0.25, banks: 400, mounds: 120 },
  adelaide: { main: 'tubes', roofed: 'tubes', open: 'tubes', seats: [GREEN, GOLD], paint: [0.04, 0.24, 0.13], home: [GOLD, GREEN], warm: 0.45, banks: 200 }
};
export const houseOf = (def: CircuitDef): House => HOUSE[(Object.keys(CIRCUITS) as CircuitId[]).find(id => CIRCUITS[id].name === def.name)!];

/** The same for the shader that dresses the crowd: colours as it is to have them written. */
export function audience(def: CircuitDef): { home: string; away: string; second: string; share: number; warm: number } {
  const { home, seats, share = 0.2, warm = 0 } = houseOf(def);
  const said = (c: V3): string => c.map(v => v.toFixed(3)).join(', ');
  return { home: said(home[0]), away: said(home[1]), second: said(seats[1]), share, warm };
}

/** One rib of a stand: the foot of its front row, the back of its last one, the level of the first step and of the ground before and behind. */
export interface Rib { a: number[]; b: number[]; y: number }
export interface Frame extends Rib { ga: number; gb: number }
export interface Build {
  kind: Kind;
  house: House;
  ribs: Frame[];
  /** The ribs run from right to left, as seen from the front. */
  flip: boolean;
  rows: number;
  rise: number;
  /** Share of seats taken in the middle of it. */
  full: number;
  seed: number;
  /** Where these ribs begin and how long the whole of it is, in metres: a long one is built in pieces. */
  from?: number;
  long?: number;
  /** Whether a road runs where its back can be seen. */
  behind: boolean;
  wet: boolean;
  lite: boolean;
  soups: { people: Soup; steel: Soup; clad: Soup; boards: Soup };
  /** Takes what it would like to have written along its front wall: two corners at the foot, the part of a strip between them, and which board they are of. */
  hoard?: (a: V3, b: V3, u: number, v: number, board: number) => void;
  ground: (x: number, z: number) => number;
  flags?: Aloft;
}

/** A place on a rib: `u` metres back from the front row and `up` over its first step. */
const on = (p: Frame, u: number, up: number): V3 => {
  const deep = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) || 1;
  return [p.a[0] + ((p.b[0] - p.a[0]) * u) / deep, p.y + up, p.a[1] + ((p.b[1] - p.a[1]) * u) / deep];
};
const between = (p: Frame, q: Frame, f: number): Frame => {
  const mix = (a: number, b: number): number => a + (b - a) * f;
  return { a: [mix(p.a[0], q.a[0]), mix(p.a[1], q.a[1])], b: [mix(p.b[0], q.b[0]), mix(p.b[1], q.b[1])], y: mix(p.y, q.y), ga: mix(p.ga, q.ga), gb: mix(p.gb, q.gb) };
};
const depth = (p: Rib): number => Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);

/** How far over the last row the back edge of a roof is. */
export const covered = (kind: Kind): boolean => kind !== 'tubes' && kind !== 'bowl';
export const headroom = (deep: number): number => clamp(2.6 + deep * 0.1, 3, 5);

/** The line of a roof from its back edge to its lip: how far from the back edge of the seats, how high over the last row, and how thick it is. */
export function section(kind: Kind, deep: number, rise: number): [number, number, number][] {
  const over = rise + headroom(deep);
  if (kind === 'mast') return [[deep + 0.3, over - 0.2, 0.3], [deep * 0.55, over + 0.15, 0.26], [deep * 0.2, over + 1.1, 0.22], [-1.2, over + 2.1, 0.18]];
  if (kind === 'slab') return [[deep + 0.5, over + 0.1, 1.15], [deep * 0.5, over + 0.35, 0.8], [0.2, over + 0.8, 0.42]];
  if (kind === 'vault') return [0, 0.22, 0.48, 0.76, 1].map(f => [deep + 0.4 - f * (deep + 0.6), over - 0.3 + Math.sin(f * 2.5) * (1 + deep * 0.05) - f * 0.4, 0.2]);
  return [[deep + 0.3, over, 0.25], [deep * 0.06, over + 0.7, 0.25]];
}

/** Builds one stand, or a stretch of one. */
export function erect(o: Build): void {
  const { kind, ribs, flip, rise, rows, house, lite, seed } = o;
  const { people, steel, clad, boards } = o.soups;
  const roofed = covered(kind);
  const deep = ribs.reduce((q, p) => q + depth(p), 0) / ribs.length;
  const over = rise + (roofed ? headroom(deep) : 1.1);
  const start = o.from ?? 0;
  const long = o.long ?? ribs.slice(1).reduce((q, p, k) => q + Math.hypot(p.a[0] - ribs[k].a[0], p.a[1] - ribs[k].a[1]), 0);
  /** From left to right as seen from the road, whichever way the ribs run. */
  const face = (soup: Soup, p: V3, q: V3, qu: V3, pu: V3, c: V3, rough: number, uv?: number[], metal = 0): void => {
    if (flip) soup.quad(q, p, pu, qu, c, rough, metal, uv && [uv[2], uv[3], uv[0], uv[1], uv[6], uv[7], uv[4], uv[5]]);
    else soup.quad(p, q, qu, pu, c, rough, metal, uv);
  };
  // Emptier towards its ends, and in the wet in the two rows that no roof reaches.
  const full = (u: number, j: number): number => {
    const end = clamp(Math.min(start + u, long - start - u) / 14, 0, 1);
    return o.full * (0.6 + 0.4 * end) * (o.wet && j < 2 ? 0.5 : 1);
  };
  const colour: V3 = house.seats[0];
  seating({
    points: ribs.map(p => ({ a: on(p, 0, 0), b: on(p, depth(p), rise) })),
    flip, rows, colour, full, seed, people, steel, lite, flags: o.flags,
    dim: roofed ? j => 0.1 + 0.55 * ((j + 1) / rows) ** 1.6 : undefined,
    mouth: rows > 13 ? Math.round(rows * 0.42) : undefined
  });

  let along = start;
  for (let k = 0; k < ribs.length - 1; k++) {
    const [p, q] = [ribs[k], ribs[k + 1]];
    const wide = Math.hypot(p.a[0] - q.a[0], p.a[1] - q.a[1]);
    // The wall before the first row, and along the top of it a painted band for whatever is to be written there.
    const low = (r: Frame): number => r.ga - r.y;
    const wallC: V3 = kind === 'tubes' ? [0.2, 0.21, 0.22] : CONCRETE;
    face(steel, on(p, -0.1, low(p)), on(q, -0.1, low(q)), on(q, -0.1, 0.42), on(p, -0.1, 0.42), wallC, 0.9);
    face(steel, on(p, -0.12, 0.42), on(q, -0.12, 0.42), on(q, 0.22, 0.42), on(p, 0.22, 0.42), [0.55, 0.54, 0.51], 0.85);
    const plain: V3 = [colour[0] * 0.75 + 0.02, colour[1] * 0.75 + 0.02, colour[2] * 0.75 + 0.02];
    face(steel, on(p, -0.14, -0.72), on(q, -0.14, -0.72), on(q, -0.14, 0.38), on(p, -0.14, 0.38), plain, 0.7);
    if (o.hoard) {
      // Eight metres and eight tenths to a board, two of them alike and then a gap.
      const BOARD = 8.8;
      for (let e = Math.floor(along / BOARD); e * BOARD < along + wide; e++) {
        if (e % 5 === 4 || (e + 1) * BOARD > start + long) continue;
        const [u, v] = [Math.max(0, (along - e * BOARD) / BOARD), Math.min(1, (along + wide - e * BOARD) / BOARD)];
        if (v - u < 0.01) continue;
        const f = (w: number): V3 => on(between(p, q, clamp(((e + w) * BOARD - along) / wide, 0, 1)), -0.19, -0.72);
        o.hoard(...(flip ? [f(v), f(u), 1 - v, 1 - u] : [f(u), f(v), u, v]) as [V3, V3, number, number], e);
      }
    }

    // The back.
    const out = [(p.b[0] - p.a[0]) / depth(p), (p.b[1] - p.a[1]) / depth(p)];
    const [d0, d1] = [depth(p), depth(q)];
    if (kind === 'tubes') scaffolding(o, p, q, rise);
    else if (kind === 'slab' || kind === 'bowl') frames(o, p, q, rise, over);
    else rear(clad, steel, p.b, q.b, out, [p.gb, q.gb], [p.y + over, q.y + over], house.paint, house.paint, o.behind);

    if (roofed) {
      const line = section(kind, deep, rise);
      // The wall behind the last row, darker the further it is from the light.
      const wallAt = (r: Frame, d: number, up: number): V3 => on(r, d - 0.06, up);
      const pane = (v: V3[], c: V3[], uv: number[]): void => {
        // Always the way somebody on the seats would see it.
        const [e, f] = [[v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]], [v[3][0] - v[1][0], v[3][1] - v[1][1], v[3][2] - v[1][2]]];
        const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
        const away = n[0] * out[0] + n[2] * out[1] + n[1] * 1.5 > 0;
        const order = away ? [1, 0, 3, 2] : [0, 1, 2, 3];
        people.shaded(order.map(w => v[w]), order.map(w => c[w]), 0, SHEET, order.flatMap(w => [uv[w * 2], uv[w * 2 + 1]]));
      };
      const paleness = kind === 'slab' ? 0.8 : 1;
      const lit = (f: number): V3 => [0.52 * f * paleness, 0.53 * f * paleness, 0.54 * f * paleness];
      const [u0, u1] = [along, along + wide];
      pane([wallAt(p, d0, rise), wallAt(q, d1, rise), wallAt(q, d1, over + 0.1), wallAt(p, d0, over + 0.1)], [lit(0.34), lit(0.34), lit(0.24), lit(0.24)], [u0, 0, u1, 0, u1, over - rise, u0, over - rise]);
      let run = 0;
      for (let e = 0; e < line.length - 1; e++) {
        const [r, s] = [line[e], line[e + 1]];
        const far = (v: number): number => clamp(1 - v / deep, 0, 1);
        const step = Math.hypot(s[0] - r[0], s[1] - r[1]);
        face(steel, on(p, s[0], s[1]), on(q, s[0], s[1]), on(q, r[0], r[1]), on(p, r[0], r[1]), kind === 'slab' ? [0.42, 0.41, 0.385] : [0.6, 0.61, 0.62], 0.6);
        pane([on(p, r[0], r[1] - r[2]), on(q, r[0], r[1] - r[2]), on(q, s[0], s[1] - s[2]), on(p, s[0], s[1] - s[2])],
          [lit(0.26 + 0.74 * far(r[0]) ** 1.4), lit(0.26 + 0.74 * far(r[0]) ** 1.4), lit(0.26 + 0.74 * far(s[0]) ** 1.4), lit(0.26 + 0.74 * far(s[0]) ** 1.4)],
          kind === 'slab' ? [0.5, run, 0.5, run, 0.5, run + step, 0.5, run + step] : [u0, run, u1, run, u1, run + step, u0, run + step]);
        run += step;
      }
      // Its edge: a deep board of concrete leaning out, or a painted one with a dark gutter over it.
      const [lu, lh, lt] = line[line.length - 1];
      const [foot, head, lean] = kind === 'slab' ? [lh - lt, lh + 0.75, -0.55] : [lh - lt - 0.25, lh + 0.5, -0.05];
      const edge: V3 = kind === 'slab' ? [house.paint[0] * 0.35 + 0.27, house.paint[1] * 0.35 + 0.265, house.paint[2] * 0.35 + 0.25] : house.paint;
      face(steel, on(p, lu, foot), on(q, lu, foot), on(q, lu + lean, head), on(p, lu + lean, head), edge, 0.6);
      face(steel, on(p, lu + lean, head), on(q, lu + lean, head), on(q, lu + lean + 0.45, head), on(p, lu + lean + 0.45, head), kind === 'slab' ? edge : DARK, 0.7);
      trusses(o, p, q, line, along);
      // Lamps, a row of them back from the edge.
      if (!lite) {
        const b = line[Math.max(0, line.length - 2)];
        const f = 0.45;
        const [cu, ch] = [b[0] + (lu - b[0]) * f, b[1] - b[2] + (lh - lt - b[1] + b[2]) * f - 0.06];
        const w = Math.min(1.4, wide * 0.25) / wide;
        const [g, h] = [between(p, q, 0.5 - w / 2), between(p, q, 0.5 + w / 2)];
        steel.quad(on(g, cu, ch), on(h, cu, ch), on(h, cu + 0.3, ch), on(g, cu + 0.3, ch), [1.5, 1.4, 1.15], 1, 2);
      }
    }
    along += wide;
  }

  // Written across the edge of the roof: whose circuit it is in the middle, and a sponsor either side.
  if (roofed) {
    const [lu, lh, lt] = section(kind, deep, rise).at(-1)!;
    const foot = kind === 'slab' ? lh - lt + 0.12 : lh - lt - 0.2;
    const tall = kind === 'slab' ? 0.95 : 0.75;
    const lean = kind === 'slab' ? -0.55 / (0.75 + lt) : 0;
    let at = start;
    for (let k = 0; k < ribs.length - 1; k++) {
      const [p, q] = [ribs[k], ribs[k + 1]];
      const wide = Math.hypot(p.a[0] - q.a[0], p.a[1] - q.a[1]);
      const place = Math.floor((at + wide / 2) / 26);
      if (Math.floor((at - wide / 2) / 26) !== place && wide > 4) {
        const named = wrap(place, 3) === 1;
        const [u0, v0, u1, v1] = named ? flatUv('name') : stripUv(wrap(seed * 5 + place * 3, STRIPS));
        const w = (tall * (named ? 5.8 : 8)) / 2 / wide;
        const f = Math.min(0.49, w);
        const [g, h] = [between(p, q, 0.5 - f), between(p, q, 0.5 + f)];
        const t = tall * (f / w);
        face(boards, on(g, lu - 0.04, foot), on(h, lu - 0.04, foot), on(h, lu - 0.04 + lean * t, foot + t), on(g, lu - 0.04 + lean * t, foot + t), [1, 1, 1], 0.6, flip ? [u1, v1, u0, v1, u0, v0, u1, v0] : [u0, v1, u1, v1, u1, v0, u0, v0]);
      }
      at += wide;
    }
  }

  for (const [p, end] of [[ribs[0], start < 0.5], [ribs[ribs.length - 1], along > long - 1]] as const) {
    if (!end) continue;
    if (kind === 'tubes') gable(o, p, rise);
    else stairs(clad, steel, p.a, p.b, [p.ga, p.gb], p.y, rise, house.paint);
  }
}

/** What carries a roof: from the road, half of what tells one stand from another. */
function trusses(o: Build, p: Frame, q: Frame, line: [number, number, number][], along: number): void {
  const { kind, rise } = o;
  const { steel } = o.soups;
  const deep = depth(p);
  const lip = line[line.length - 1];
  const roof = (u: number): number => {
    const e = Math.max(1, line.findIndex(v => v[0] <= u + 1e-6));
    const [r, s] = [line[e - 1], line[e]];
    return r[1] - r[2] + ((s[1] - s[2] - r[1] + r[2]) * (u - r[0])) / (s[0] - r[0] || 1);
  };
  const paint: V3 = kind === 'mast' ? [0.68, 0.69, 0.68] : kind === 'vault' ? [0.6, 0.61, 0.6] : [0.42, 0.44, 0.46];
  const ribbon = (r: Frame, u: number, up: number, v: number, vp: number, w: number, c: V3): void => {
    steel.quad(on(r, u, up - w), on(r, v, vp - w), on(r, v, vp + w), on(r, u, up + w), c, 0.55, SHADED);
  };
  const seat = (u: number): number => (rise * u) / deep;
  if (kind === 'slab') {
    // Ribs cast under it, deep at the back and gone at the edge.
    const back = line[0];
    steel.quad(on(p, back[0], roof(back[0]) - 1.1), on(p, lip[0] + 0.6, roof(lip[0] + 0.6) - 0.12), on(p, lip[0] + 0.6, roof(lip[0] + 0.6) + 0.05), on(p, back[0], roof(back[0]) + 0.05), [0.33, 0.325, 0.31], 0.9, SHADED);
    return;
  }
  const back = deep - 0.1;
  const tall = kind === 'mast' ? 0.9 : 1.25;
  // On a phone, and from afar, a lattice is lines too thin to draw: a plate that tapers as it does.
  const [f0, f1] = kind === 'mast' ? [deep * 0.12, back] : [lip[0] + 0.5, back];
  const drop = (u: number): number => tall * (0.18 + 0.82 * clamp((u - f0) / (f1 - f0), 0, 1));
  if (o.lite) steel.quad(on(p, f1, roof(f1) - drop(f1)), on(p, f0, roof(f0) - drop(f0)), on(p, f0, roof(f0) + 0.04), on(p, f1, roof(f1) + 0.04), paint.map(v => v * 0.8) as V3, 0.7, SHADED);
  else {
    const N = Math.max(3, Math.round((f1 - f0) / 2.6));
    for (let e = 0; e < N; e++) {
      const [u, v] = [e, e + 1].map(g => f0 + ((f1 - f0) * g) / N);
      ribbon(p, u, roof(u) - drop(u), v, roof(v) - drop(v), 0.06, paint);
      ribbon(p, e % 2 ? v : u, roof(e % 2 ? v : u) - drop(e % 2 ? v : u), e % 2 ? u : v, roof(e % 2 ? u : v) - 0.05, 0.045, paint);
    }
    // One beam runs the length of the roof and ties them together.
    const w = f0 + (f1 - f0) * 0.4;
    steel.quad(on(p, w, roof(w) - drop(w)), on(q, w, roof(w) - drop(w)), on(q, w, roof(w) - drop(w) + 0.14), on(p, w, roof(w) - drop(w) + 0.14), paint, 0.55, SHADED);
  }
  if (kind === 'mast') {
    // A mast behind the last row, and the rods that the edge of the roof hangs from.
    const top = roof(deep) + 5.2;
    const m = on(p, deep + 0.75, 0);
    if (o.lite) {
      // Its rods are thinner than a dot from anywhere a phone sees them, and round a roof far off they were a cloud of white crumbs: one plate, as wide as a dot
      // from the other end of a straight and no lighter than the sky behind it.
      const [e, g] = [Math.max(0.1, Math.hypot(q.a[0] - p.a[0], q.a[1] - p.a[1])), [q.a[0] - p.a[0], q.a[1] - p.a[1]]];
      const mast = (y: number, w: number): V3 => [m[0] + (g[0] / e) * w, y, m[2] + (g[1] / e) * w];
      const [foot, head] = [p.gb, p.y + top];
      steel.quad(mast(foot, -0.35), mast(foot, 0.35), mast(head, 0.2), mast(head, -0.2), [0.44, 0.45, 0.47], 0.8);
      return;
    }
    steel.pole(m[0], p.gb, m[2], 0.24, p.y + top - p.gb, paint, 0.45, 0.2, 6, 0.14);
    for (const u of [deep * 0.2, deep * 0.6]) bar(steel, on(p, deep + 0.75, top - 0.3), on(p, u, roof(u) + 0.2), 0.045, paint, 0.2);
    bar(steel, on(p, deep + 0.75, top - 0.3), on(p, deep + 0.75 + Math.min(4, top * 0.3), p.gb - p.y), 0.05, paint, 0.2);
    return;
  }
  // Posts between the seats, every other rib.
  if (Math.round(along / 6) % 2 && o.lite) return;
  const u = deep * (kind === 'vault' ? 0.8 : 0.7);
  const c = on(p, u, seat(u) - 0.3);
  steel.pole(c[0], c[1], c[2], 0.12, p.y + roof(u) - drop(u) - c[1] + 0.1, paint, 0.5, SHADED, 5);
}

/** The back of a concrete stand: raking frames, floors and stairs between them, open to whoever walks up. */
function frames(o: Build, p: Frame, q: Frame, rise: number, over: number): void {
  const { steel } = o.soups;
  const [d0, d1] = [depth(p), depth(q)];
  const [lo0, lo1] = [p.gb - p.y, q.gb - q.y];
  const slab = (u: number, a: number, b: number, c: V3): void => steel.quad(on(p, d0 + u, a), on(q, d1 + u, a), on(q, d1 + u, b), on(p, d0 + u, b), c, 0.9);
  const cast: V3 = [0.4, 0.39, 0.365];
  if (!o.behind) return slab(0.1, Math.min(lo0, lo1), over, cast);
  // In the dark between the frames, with the edge of a floor every three metres and a parapet along the top.
  steel.quad(on(p, d0 + 0.1, lo0), on(q, d1 + 0.1, lo1), on(q, d1 + 0.1, over), on(p, d0 + 0.1, over), [0.1, 0.1, 0.1], 0.95);
  slab(0.7, over - 1.3, over, cast);
  for (let y = over - 4.6; y > Math.max(lo0, lo1) + 2.4; y -= 3.3) slab(0.7, y, y + 0.95, cast);
  for (const r of [p, between(p, q, 0.5)]) {
    const d = depth(r);
    const g = r.gb - r.y;
    const lean = clamp((over - g) * 0.22, 1, 3);
    steel.quad(on(r, d, g), on(r, d + 0.7 + lean, g), on(r, d + 0.9, over), on(r, d, over), [0.36, 0.35, 0.33], 0.9);
    if (!o.lite) bar(steel, on(r, d + 0.7 + lean, g), on(r, d + 0.9, over), 0.2, [0.43, 0.42, 0.39], 0);
  }
}

/** The end of a stand of tubes: nobody has clad it, and the light comes through. */
function gable(o: Build, p: Frame, rise: number): void {
  const { steel } = o.soups;
  const deep = depth(p);
  const low = (u: number): number => o.ground(on(p, u, 0)[0], on(p, u, 0)[2]) - p.y - 0.3;
  const top = (u: number): number => (rise * u) / deep - 0.35;
  bar(steel, on(p, 0, top(0)), on(p, deep, top(deep)), 0.1, FRAME);
  bar(steel, on(p, 0, top(0) + 1.4), on(p, deep, top(deep) + 1.4), 0.04, TUBE, 0.4);
  const n = Math.max(2, Math.round(deep / 3));
  for (let e = 0; e <= n; e++) {
    const u = (deep * e) / n;
    bar(steel, on(p, u, low(u)), on(p, u, top(u) + 1.4), 0.05, TUBE, 0.4);
    if (e && top(u) - low(u) > 2) bar(steel, on(p, u, low(u) + 0.2), on(p, u - deep / n, top(u - deep / n)), 0.035, TUBE, 0.4);
  }
  for (let y = 2.2; y < rise; y += 2.2) bar(steel, on(p, deep, y - 0.4), on(p, clamp((y / rise) * deep, 0, deep), y - 0.4), 0.035, TUBE, 0.4);
}

/** The back of a stand that goes up for the race and comes down after it: open scaffolding under the seats, from the ground to the top row. */
function scaffolding(o: Build, p: Frame, q: Frame, rise: number): void {
  const { steel } = o.soups;
  const [d0, d1] = [depth(p), depth(q)];
  const top = rise - 0.45;
  steel.quad(on(p, d0, top - 0.4), on(q, d1, top - 0.4), on(q, d1, rise + 1.1), on(p, d0, rise + 1.1), [0.16, 0.17, 0.18], 0.85);
  if (!o.behind) return steel.quad(on(p, d0 * 0.9, p.gb - p.y), on(q, d1 * 0.9, q.gb - q.y), on(q, d1 * 0.9, top), on(p, d0 * 0.9, top), [0.1, 0.105, 0.11], 0.95);
  const bays = Math.max(1, Math.round(Math.hypot(p.b[0] - q.b[0], p.b[1] - q.b[1]) / (o.lite ? 4.4 : 2.9)));
  // Tubes as flat strips: the one side of them that shows is all that is ever seen.
  const tube = (a: V3, b: V3, r: number): void => {
    const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    if (Math.abs(dy) > Math.hypot(dx, dz)) {
      const l = Math.hypot(q.b[0] - p.b[0], q.b[1] - p.b[1]) || 1;
      const [ux, uz] = [((q.b[0] - p.b[0]) / l) * r, ((q.b[1] - p.b[1]) / l) * r];
      steel.quad([a[0] - ux, a[1], a[2] - uz], [a[0] + ux, a[1], a[2] + uz], [b[0] + ux, b[1], b[2] + uz], [b[0] - ux, b[1], b[2] - uz], TUBE, 0.5, 0.6);
    } else steel.quad([a[0], a[1] - r, a[2]], [b[0], b[1] - r, b[2]], [b[0], b[1] + r, b[2]], [a[0], a[1] + r, a[2]], TUBE, 0.5, 0.6);
  };
  for (let e = 0; e < bays; e++) {
    const [r, s] = [between(p, q, e / bays), between(p, q, (e + 1) / bays)];
    for (const f of o.lite ? [1, 0.55] : [1, 0.7, 0.4]) {
      const [u, v] = [depth(r) * f, depth(s) * f];
      const spot = on(r, u, 0);
      const foot = o.ground(spot[0], spot[2]) - r.y;
      const under = rise * f - 0.45;
      if (under - foot < 1) continue;
      tube(on(r, u, foot - 0.4), on(r, u, under), 0.06);
      for (let y = foot + 1.6; y < under; y += 2.1) tube(on(r, u, y), on(s, v, y), 0.04);
      if (f === 1) for (let y = foot, k = e; y + 2.1 < under; y += 2.1, k++) tube(on(k % 2 ? s : r, k % 2 ? v : u, y), on(k % 2 ? r : s, k % 2 ? u : v, y + 2.1), 0.035);
    }
  }
}

/** How deep the sheet under the seats is at the end of a stand, and how far apart the floors of its frame. */
const [SKIRT, FLOOR] = [1.5, 3.2];

/**
 * The end of a stand: a band of its own paint that follows the seats up, and under it the dark inside with the frame
 * standing in front of it. `a` is its front, `b` its back.
 */
function stairs(clad: Soup, steel: Soup, a: number[], b: number[], ground: [number, number], y: number, rise: number, paint: V3): void {
  const deep = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const at = (f: number, up: number): V3 => [a[0] + (b[0] - a[0]) * f, up, a[1] + (b[1] - a[1]) * f];
  const low = (f: number): number => ground[0] + (ground[1] - ground[0]) * f;
  const under = (f: number): number => Math.max(low(f), y + rise * f - SKIRT);
  wall(clad, a, b, [under(0), under(1)], [y, y + rise], FRONT.steel, paint);
  wall(clad, a, b, ground, [under(0), under(1)], FRONT.steel, [0.16, 0.165, 0.18]);
  bar(steel, at(0, y + 0.1), at(1, y + rise + 0.1), 0.16, CONCRETE, 0);
  bar(steel, at(0, y + 1.1), at(1, y + rise + 1.1), 0.04, [0.6, 0.6, 0.6]);
  for (let f = 0; f <= 1.001; f += 1 / Math.max(2, Math.round(deep / 4))) bar(steel, at(f, low(f)), at(f, y + rise * f + 1.1), f > 0 && f < 0.99 ? 0.09 : 0.14, FRAME);
  // A tie across the frame at each floor, as far forward as there is room under the seats.
  for (let up = FLOOR; up < rise; up += FLOOR) {
    const from = clamp((low(1) + up + SKIRT - y) / rise, 0, 1);
    if (from < 0.9) bar(steel, at(from, low(from) + up), at(1, low(1) + up), 0.14, FRAME, 0);
  }
}

/** The back of a stand between two points of it, `out` pointing away from the seats: the frame it stands on, a painted band under the roof, and a concourse of openings at the foot. */
function rear(clad: Soup, steel: Soup, p: number[], q: number[], out: number[], lo: [number, number], hi: [number, number], tint: V3, band: V3, behind: boolean): void {
  wall(clad, p, q, lo, hi, FRONT.steel, [tint[0] * 0.7 + 0.24, tint[1] * 0.7 + 0.24, tint[2] * 0.7 + 0.24]);
  bar(steel, [p[0] + out[0] * 0.25, lo[0], p[1] + out[1] * 0.25], [p[0] + out[0] * 0.25, hi[0], p[1] + out[1] * 0.25], 0.16, FRAME);
  const turned = Math.atan2(q[1] - p[1], q[0] - p[0]);
  const wide = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const low = Math.max(...lo) + 1;
  const head = (hi[0] + hi[1]) / 2;
  const slab = (up: number, l: number, h: number, thick: number, colour: V3): void => steel.box((p[0] + q[0]) / 2 + out[0] * 0.06, up, (p[1] + q[1]) / 2 + out[1] * 0.06, turned, l, h, thick, colour, 0.75, 0, false);
  slab(head - 1.5, wide, 1.5, 0.2, band);
  if (head - low <= 6 || !behind) return;
  slab(low - 1.5, wide, 4.9, 0.12, CONCRETE);
  slab(low, Math.max(1, wide - 1.6), 2.7, 0.18, [0.035, 0.036, 0.04]);
  slab(low + 3.4, wide, 0.3, 0.5, FRAME);
  if (head - low > 9) slab(low + 5.6, wide * 0.7, 1, 0.2, [0.04, 0.05, 0.06]);
}

/**
 * A stand as it stands to the road: its seats on the side that is nearer, judged by all of its ribs. The map tells one side
 * from the other by a single place in the middle, which a long one by a forest road got the wrong way round.
 */
export function facing(t: Track, s: Terrace): Terrace {
  const off = (p: number[]): number => {
    let least = Infinity;
    for (let i = 0; i < t.n; i += 2) least = Math.min(least, (t.x[i] - p[0]) ** 2 + (t.z[i] - p[1]) ** 2);
    return Math.sqrt(least);
  };
  const lean = s.front.reduce((sum, p, k) => sum + Math.sign(off(s.back[k]) - off(p)), 0);
  return lean < 0 ? { ...s, front: s.back, back: s.front } : s;
}

/**
 * A stand on a bend, drawn out from the few points the map has of it into an even curve of one depth: joined straight
 * across, the edge of its roof is a saw. A straight one is only evened out.
 */
export function eased(run: Rib[], free: (p: number[]) => boolean): Rib[] {
  const mid = run.map(p => [(p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2]);
  const at = [0];
  let bend = 0;
  for (let k = 1; k < run.length; k++) {
    at.push(at[k - 1] + Math.hypot(mid[k][0] - mid[k - 1][0], mid[k][1] - mid[k - 1][1]));
    if (k < 2) continue;
    const [u, v] = [k - 1, k].map(q => Math.atan2(mid[q][1] - mid[q - 1][1], mid[q][0] - mid[q - 1][0]));
    bend += Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u)));
  }
  const long = at[at.length - 1];
  const count = Math.max(1, Math.round(long / (bend > 0.12 ? 5 : 9)));
  // Each rib as its foot, the way it points, how deep it is and the ground under it, so that every one of them can be smoothed.
  let line = Array.from({ length: count + 1 }, (_, e) => {
    const u = (long * e) / count;
    const k = Math.min(run.length - 2, Math.max(0, at.findIndex(q => q > u) - 1 + (u >= long ? run.length : 0)));
    const f = (u - at[k]) / Math.max(1e-6, at[k + 1] - at[k]);
    const mix = (p: number, q: number): number => p + (q - p) * f;
    const [p, q] = [run[k], run[k + 1]];
    const [a, b] = [[mix(p.a[0], q.a[0]), mix(p.a[1], q.a[1])], [mix(p.b[0], q.b[0]), mix(p.b[1], q.b[1])]];
    const deep = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [a[0], a[1], (b[0] - a[0]) / deep, (b[1] - a[1]) / deep, deep, mix(p.y, q.y)];
  });
  for (let pass = 0; pass < 3; pass++) {
    line = line.map((p, k) => p.map((v, c) => {
      const [before, after] = [line[k - 1], line[k + 1]];
      if (before && after) return (before[c] + 2 * v + after[c]) / 4;
      // The ends stay where they are, but point and reach as their neighbours do.
      return c > 1 && c < 5 ? (v + (before ?? after)[c]) / 2 : v;
    }));
  }
  return line.map(([x, z, dx, dz, deep, y]) => {
    const l = Math.hypot(dx, dz);
    const [ux, uz] = [dx / l, dz / l];
    let give = 0;
    while (give < deep - 3.5 && !free([x + ux * give, z + uz * give])) give += 0.5;
    return { a: [x + ux * give, z + uz * give], b: [x + ux * deep, z + uz * deep], y };
  });
}

/** Whether anybody on the road could be looking at the back of this. */
export function seenBehind(t: Track, r: readonly Rib[]): boolean {
  return [0, r.length >> 1, r.length - 1].some(k => {
    const { a, b } = r[k];
    const deep = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [ux, uz] = [(b[0] - a[0]) / deep, (b[1] - a[1]) / deep];
    for (let i = 0; i < t.n; i += 4) {
      const [x, z] = [t.x[i] - b[0], t.z[i] - b[1]];
      const far = Math.hypot(x, z);
      if (far < 320 && x * ux + z * uz > Math.max(4, far * 0.12)) return true;
    }
    return false;
  });
}

/** Whether a stand of the map is one of those along the start line. */
export function byTheLine(t: Track, r: readonly Rib[]): boolean {
  const { a } = r[r.length >> 1];
  const near = t.nearest(a[0], a[1]);
  if (near.i < 0) return false;
  const s = near.i > t.n / 2 ? near.i - t.n : near.i;
  return s > -230 && s < 150;
}

/** Whether it is one the garages stand in front of: with the whole pit building before it, nobody has ever seen who sits there. */
export function behindThePits(t: Track, r: readonly Rib[]): boolean {
  const { a } = r[r.length >> 1];
  const { i } = t.nearest(a[0], a[1]);
  const side = (a[1] - t.z[i]) * t.tx[i] - (a[0] - t.x[i]) * t.tz[i];
  const u = fromLine(t, i * DS);
  return side * pitSide(t) > 0 && u > -84 * DS && u < 30 * DS;
}

/** Pieces of one board, left to right as they are read, and what is painted on it. */
export interface Hoarding { brand: number; parts: { a: V3; b: V3; u: number; v: number }[] }

/** How steep each kind is: metres up to a metre back. */
const RAKE: Record<Kind, number> = { shed: 0.52, mast: 0.56, slab: 0.6, vault: 0.5, bowl: 0.44, tubes: 0.48 };
const inside = (b: Site['box'], x: number, z: number): boolean => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;

/** The grandstands, full, on their own ground and turned the way they are turned. Returns what they would have written along their fronts. */
export function terraces(s: Site, boards: Soup): Hoarding[] {
  const { land, lite, t } = s;
  const house = houseOf(t.def);
  // There is so little in each on a phone that a draw costs it more than what lies out of the picture.
  const seats = regions(s, s.mats.crowd, 4);
  const frame = regions(s, s.mats.props, 2);
  const sheets = regions(s, s.mats.facade, 2);
  const written = new Map<number, Hoarding>();
  let stood = 0;
  land.terraces.forEach((stand, index) => {
    // Where the road here is wider than the map's, the front rows give way.
    let run: Rib[] = [];
    const runs: Rib[][] = [];
    stand.front.forEach((a0, k) => {
      const b = stand.back[k];
      let a: number[] = a0;
      let deep = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const u = [(b[0] - a[0]) / deep, (b[1] - a[1]) / deep];
      const free = (p: number[]): boolean => (inside(s.box, p[0], p[1]) ? s.clear(p[0], p[1], 2.4) : true);
      while (deep > 3.5 && !free(a)) {
        a = [a[0] + u[0], a[1] + u[1]];
        deep -= 1;
      }
      if (deep > 3.5 && free(b) && free([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])) run.push({ a, b, y: s.groundAt(a[0], a[1]) });
      else {
        if (run.length > 1) runs.push(run);
        run = [];
      }
    });
    if (run.length > 1) runs.push(run);
    for (const mapped of runs) {
      const r = eased(mapped, p => (inside(s.box, p[0], p[1]) ? s.clear(p[0], p[1], 2.4) : true));
      stood++;
      const ends = r.length - 1;
      const deep = r.reduce((q, p) => q + depth(p), 0) / r.length;
      const main = byTheLine(t, r);
      // A few rows on a frame have no roof.
      const roof = deep > 7 && (stand.roof || (deep > 13 && index % 2 === 0));
      const kind = main && (roof || house.main === 'tubes') ? house.main : roof ? house.roofed : house.open;
      const rise = Math.min(deep * RAKE[kind], 14);
      // One level for the whole of it, unless the ground falls away beneath.
      const lo = Math.min(...r.map(p => p.y));
      const hi = Math.max(...r.map(p => p.y));
      const ground = (p: number[]): number => s.groundAt(p[0], p[1]) - 1;
      // Seen from the front, whichever way along it the map runs; judged on all of it, since a trimmed end can lie.
      let turn = 0;
      for (let k = 0; k < ends; k++) {
        const [p, q] = [r[k], r[k + 1]];
        turn += (p.b[0] - p.a[0]) * (q.a[1] + q.b[1] - p.a[1] - p.b[1]) - (p.b[1] - p.a[1]) * (q.a[0] + q.b[0] - p.a[0] - p.b[0]);
      }
      const at = (soups: ReturnType<typeof regions>): Soup => soups.at(r[0].a[0], r[0].a[1]);
      const [brand, own] = [index * 5 + 3, stood];
      const hidden = behindThePits(t, r);
      if (!hidden) erect({
        kind, house, rise, flip: turn < 0, lite, wet: !!t.def.wet, seed: index * 7 + stood,
        ribs: r.map(p => ({ a: p.a, b: p.b, y: (hi - lo < 2.5 ? hi : p.y) + 1.7, ga: ground(p.a), gb: ground(p.b) })),
        rows: clamp(Math.round(deep / 0.82), 3, 38),
        full: (main ? 0.97 : [0.9, 0.62, 0.8, 0.5, 0.86][index % 5]) * (t.def.wet ? 0.85 : 1),
        behind: seenBehind(t, r),
        soups: { people: at(seats), steel: at(frame), clad: at(sheets), boards },
        hoard: (a, b, u, v, board) => {
          const k = own * 1000 + board;
          const one = written.get(k) ?? { brand: (brand + Math.floor((board % 5) / 2) * 3 + Math.floor(board / 5) * 5) % STRIPS, parts: [] };
          one.parts.push({ a, b, u, v });
          written.set(k, one);
        },
        ground: s.groundAt, flags: s.aloft
      });
      for (let k = 0; k < ends; k++) {
        const [p, q] = [r[k], r[k + 1]];
        if (!hidden) s.shade([p.a, q.a, q.b, p.b], rise + (covered(kind) ? 6 : 1.5));
        for (let e = 0; e <= 1; e += 0.3) for (let f = 0; f <= 1; f += 3 / Math.max(3, deep)) {
          const m0 = [p.a[0] + (q.a[0] - p.a[0]) * e, p.a[1] + (q.a[1] - p.a[1]) * e];
          const m1 = [p.b[0] + (q.b[0] - p.b[0]) * e, p.b[1] + (q.b[1] - p.b[1]) * e];
          s.take(m0[0] + (m1[0] - m0[0]) * f, m0[1] + (m1[1] - m0[1]) * f);
        }
      }
      const steel = at(frame);
      for (const p of hidden ? [] : [r[0], r[ends]]) {
        const y0 = (hi - lo < 2.5 ? hi : p.y) + 1.7 + rise;
        const pole = [p.b[0], p.b[1]];
        steel.pole(pole[0], y0, pole[1], 0.05, 7.5, [0.7, 0.7, 0.7], 0.5, 0.3, 4);
        const c = [[0.62, 0.05, 0.05], [0.65, 0.5, 0.04], [0.05, 0.16, 0.5], [0.6, 0.6, 0.58]][(index + ends) % 4] as V3;
        const y = y0 + 6;
        steel.quad([pole[0], y, pole[1]], [pole[0] + 1.8, y - 0.15, pole[1] + 0.6], [pole[0] + 1.8, y + 1.1, pole[1] + 0.6], [pole[0], y + 1.25, pole[1]], c, 0.8);
      }
    }
  });
  seats.done();
  frame.done();
  sheets.done();
  return [...written.values()];
}


/**
 * Hangs the boards that the stands would have along their fronts, once those of the barriers are up: one that would be read
 * behind another is left out, and there the wall shows its own paint. A stand well back from the road stands on its own.
 */
export function hangUp(written: readonly Hoarding[], t: Track, vacant: ReturnType<typeof frontage>, boards: { at(i: number): Soup }): number {
  let hung = 0;
  for (const { brand, parts } of written) {
    const spots = parts.flatMap(p => [p.a, p.b]).map(p => ({ p, ...t.nearest(p[0], p[2]) })).filter(q => q.i >= 0);
    if (!spots.length) continue;
    const { p, i, dist } = spots[0];
    const side = -(p[0] - t.x[i]) * t.tz[i] + (p[2] - t.z[i]) * t.tx[i] < 0 ? -1 : 1;
    const out = dist - (side < 0 ? t.wallL : t.wallR)[i];
    const from = Math.min(...spots.map(q => q.i));
    const long = Math.max(...spots.map(q => q.i)) - from + 1;
    if (out < 14 && long < 12 && !vacant(from, long, side, out, p[1] - t.y[i], 1.1)) continue;
    hung++;
    const [u0, v0, u1, v1] = stripUv(brand);
    const at = (f: number): number => u0 + (u1 - u0) * f;
    for (const { a, b, u, v } of parts) boards.at(from).quad(a, b, [b[0], b[1] + 1.1, b[2]], [a[0], a[1] + 1.1, a[2]], [1, 1, 1], 0.6, 0, [at(u), v1, at(v), v1, at(v), v0, at(u), v0]);
  }
  return hung;
}
