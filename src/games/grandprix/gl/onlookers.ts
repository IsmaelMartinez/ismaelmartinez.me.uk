/**
 * Whoever watches without a seat: on the grass banks behind the barriers, on the balconies of a street circuit and on the
 * boats moored beside it. They are strips of the same crowd that fills the stands (`seats.ts`), without the seats. All of
 * it takes its luck from where it is, never from the throws that the trees are planted by.
 */
import { hash01 } from '../../engine/canvas';
import { fromLine, laneOf, pitSide } from '../pits';
import { DS, wrap, type Track } from '../track';
import { beside, type Chunks, type Soup, type V3 } from './build';
import { COVER, type Land } from './land';
import { BANK, PITCH, ROWS, TALL } from './seats';
import type { Aloft } from './aloft';
import { houseOf } from './stands';

const CLOTH: V3[] = [[0.5, 0.04, 0.035], [0.05, 0.14, 0.42], [0.62, 0.45, 0.05], [0.05, 0.26, 0.13], [0.62, 0.61, 0.58], [0.55, 0.2, 0.04]];
const pick = (k: number, salt: number): V3 => CLOTH[Math.floor(hash01(k, salt) * CLOTH.length)];

/** A row of people from `a` to `b`, left to right as whoever is before them sees it. `at` is the seat it begins with and its number, where there is another row behind it: what a block does together goes over all of them. */
export function row(soup: Soup, a: V3, b: V3, fill: number, seed: number, at?: [u: number, id: number]): void {
  const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
  if (long < PITCH) return;
  const front: V3 = [(-(b[2] - a[2]) / long) * 0.85, 0.53, ((b[0] - a[0]) / long) * 0.85];
  const [u, id] = at ?? [Math.floor(hash01(seed, 5) * 900) * 2, Math.floor(hash01(seed, 6) * 1900)];
  soup.quad(a, b, [b[0], b[1] + TALL, b[2]], [a[0], a[1] + TALL, a[2]], [0.1, 0.1, 0.1], id, BANK + Math.round(fill * 100), [u, 0, u + long / PITCH, 0, u + long / PITCH, 1, u, 1], [front, front, front, front]);
}

/** An umbrella over somebody sitting at `p`. */
export function umbrella(soup: Soup, p: V3, k: number, r = 0.62, up = 1.42): void {
  const c = pick(k, 21);
  const at = (e: number): V3 => [p[0] + Math.cos((e * Math.PI) / 3) * r, p[1] + up, p[2] + Math.sin((e * Math.PI) / 3) * r];
  const top: V3 = [p[0], p[1] + up + r * 0.42, p[2]];
  // Two of its panes to a quad, and every other pair of them pale; and all there or not at all.
  soup.whole ||= r * 1.4;
  for (let e = 0; e < 6; e += 2) soup.quad(top, at(e + 2), at(e + 1), at(e), e === 2 ? [0.6, 0.6, 0.57] : c, 0.6);
  soup.whole = 0;
}

/** A dome tent, low and round. */
function tent(soup: Soup, x: number, y: number, z: number, k: number, lite: boolean): void {
  const c = pick(k, 23);
  const N = lite ? 5 : 8;
  soup.whole = 1.6;
  const ring = (e: number, r: number, up: number): V3 => [x + Math.cos((e / N) * Math.PI * 2) * r, y + up, z + Math.sin((e / N) * Math.PI * 2) * r];
  for (let e = 0; e < N; e++) {
    const tone = c.map(v => v * (e === 2 ? 0.3 : 1)) as V3;
    soup.quad(ring(e + 1, 1.35, -0.2), ring(e, 1.35, -0.2), ring(e, 1, 0.85), ring(e + 1, 1, 0.85), tone, 0.7);
    soup.quad(ring(e + 1, 1, 0.85), ring(e, 1, 0.85), [x, y + 1.25, z], [x, y + 1.25, z], c.map(v => Math.min(0.7, v * 1.15)) as V3, 0.7);
  }
  soup.whole = 0;
}

export interface Banks {
  t: Track;
  lite: boolean;
  people: Chunks;
  things: Chunks;
  landAt: (x: number, z: number) => number;
  /** Whether that place is off everything built, and no tree stands in it. */
  free: (x: number, z: number) => boolean;
  /** Takes the flags they have brought. */
  flags: Aloft;
}
/** Samples to a length of bank, metres from one row to the next, and how far behind the barrier the first is. */
const [LONG, APART, BEHIND] = [4, 1.7, 3.4];

/** They are drawn as they sit on a chair, so on the grass they go down by as much as one is high. */
const SUNK = 0.3;

/** The boards on a barrier end this high over its foot, and the shoulders of whoever sits on the grass are this far over the ground. */
const [BOARDS, SHOULDERS] = [1.88, 0.8];
/** No further than this behind the barrier does anybody begin. */
const FURTHEST = 12;

/**
 * How far behind the barrier the first row sits at each length of the road, on one side, and how many rows there are. A bank
 * begins only where the slope or a thrown-up mound has carried its shoulders over the boards: nobody sits where the road
 * cannot see them.
 */
export function rowsAt(o: Pick<Banks, 't' | 'landAt' | 'free'>, side: 1 | -1, most: number): { first: number; rows: number }[] {
  const { t } = o;
  const steep = t.def.street === 'riviera' ? 1.1 : 0.62;
  const spot = (k: number, out: number): { p: V3; y: number } => {
    const p = beside(t, k * LONG, side, out, 0);
    return { p, y: o.landAt(p[0], p[2]) };
  };
  return Array.from({ length: Math.floor(t.n / LONG) }, (_, k) => {
    let first = BEHIND;
    while (first <= FURTHEST && spot(k, first).y < spot(k, first).p[1] + BOARDS - SHOULDERS) first += 0.6;
    if (first > FURTHEST) return { first, rows: 0 };
    const at = Array.from({ length: most + 1 }, (_, r) => spot(k, first + r * APART));
    let rows = 0;
    while (rows < most) {
      const [a, b] = [at[rows], at[rows + 1]];
      const rise = (b.y - a.y) / APART;
      if (!o.free(a.p[0], a.p[2]) || rise > steep || rise < -0.02) break;
      rows++;
    }
    return { first, rows: rows > 2 && at[rows - 1].y - at[0].y > 0.05 * (rows - 1) * APART ? rows : 0 };
  });
}

/** Everybody on the grass, with what they have brought. Returns how many metres of bank they fill. */
export function banks(o: Banks): number {
  const { t, lite } = o;
  const house = houseOf(t.def);
  const n = Math.floor(t.n / LONG);
  const lengths: { side: 1 | -1; from: number; to: number; worth: number; rows: ReturnType<typeof rowsAt> }[] = [];
  for (const side of [-1, 1] as const) {
    const rows = rowsAt(o, side, lite ? 5 : 8);
    for (let k = 0; k < n; k++) {
      if (!rows[k].rows) continue;
      let to = k;
      while (to + 1 < n && rows[to + 1].rows && to - k < 24) to++;
      if (to - k >= 3) {
        // They come for the corners, and stand where a car goes wide.
        const mid = ((k + to) / 2) * LONG;
        const near = Math.min(...t.corners.map(c => {
          const off = Math.abs(mid - c.apex);
          return Math.min(off, t.n - off) + (c.dir === side ? 40 : 0) + Math.min(90, c.radius / 4);
        }));
        lengths.push({ side, from: k, to, worth: near, rows });
      }
      k = to;
    }
  }
  let metres = 0;
  const most = house.banks ?? 260;
  for (const { side, from, to, rows } of lengths.sort((a, b) => a.worth - b.worth)) {
    if (metres > most) break;
    metres += (to - from) * LONG * 2;
    for (let k = from; k < to; k++) {
      const [i, j] = [k * LONG, (k + 1) * LONG];
      const end = Math.min(k - from, to - 1 - k);
      const count = Math.min(rows[k].rows, rows[k + 1].rows);
      for (let r = 0; r < count; r++) {
        const [a, b] = [i, j].map((e, q): V3 => {
          const p = beside(t, e, side, rows[k + q].first + r * APART + 0.5 * Math.sin(e * 0.7 + r * 2.1), 0);
          return [p[0], o.landAt(p[0], p[2]) - SUNK, p[2]];
        });
        // Inside a tight bend the back rows would be folded over one another.
        if ((b[0] - a[0]) * t.tx[i] + (b[2] - a[2]) * t.tz[i] < 4) continue;
        // Thickest at the fence and in the middle, and thinning out up the hill.
        const fill = (0.5 - (r / count) * 0.24) * (end ? 1 : 0.55) * (t.def.wet ? 0.8 : 1);
        // Seats are counted along the bank from left to right, and its rows from the fence.
        const [l, m] = side < 0 ? [a, b] : [b, a];
        const seat = ((side < 0 ? k - from : to - 1 - k) * LONG * DS) / PITCH;
        row(o.people.at(i), l, m, fill, i * 11 + r, [seat, (from % 45) * ROWS + r]);
        // They have come with tents and long poles: the country's own flags, larger than in any stand.
        if (hash01(i * 5 + r, side > 0 ? 45 : 46) < 0.1) {
          const f = 0.2 + 0.6 * hash01(i + r * 3, 47);
          const out = Math.hypot(b[0] - a[0], b[2] - a[2]);
          o.flags.spots.push({ what: 'flag', first: hash01(i + r, 48) * 0.5, luck: hash01(i * 3 + r, 49), p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f], n: [-(m[2] - l[2]) / out, 0.5, (m[0] - l[0]) / out], look: [hash01(i + r, 50) < 0.8 ? Math.floor(hash01(i + r, 51) * 2) : 2 + Math.floor(hash01(i + r, 52) * 8), 1.35 + 0.65 * hash01(i + r, 53), 0] });
        }
        for (let e = 0; e < (t.def.wet ? 3 : 1); e++) {
          const luck = hash01(i * 3 + r * 17 + e * 5, 31 + (side > 0 ? 1 : 0));
          if (luck > (t.def.wet ? (lite ? 0.2 : 0.42) : lite ? 0.02 : 0.06)) continue;
          const f = 0.15 + e * 0.3 + hash01(i + r, 33 + e) * 0.2;
          umbrella(o.things.at(i), [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f], i + r + e, t.def.wet ? 0.6 : 1.05, t.def.wet ? 1.42 : 1.9);
        }
      }
      // Camped behind the last row, two or three to a corner.
      const p = beside(t, i, side, rows[k].first + count * APART + 2.2, 0);
      if (hash01(i, 41) < 0.4 && o.free(p[0], p[2])) tent(o.things.at(i), p[0], o.landAt(p[0], p[2]), p[2], i, lite);
    }
  }
  return metres;
}

/** A balcony as `world.ts` hands it over: the two ends of a house's front at the level of its first flats, how many floors there are, and the way it looks. */
export interface Front { p: number[]; q: number[]; out: number[]; first: number; floors: number; i: number }

/** Parties on the balconies of a street of flats, a few metres of one in every few bays, with something hung over the rail. */
export function balconies(fronts: readonly Front[], people: Chunks, things: Chunks, share: number): number {
  let made = 0;
  for (const { p, q, out, first, floors, i } of fronts) {
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [ux, uz] = [(q[0] - p[0]) / long, (q[1] - p[1]) / long];
    const bays = Math.floor(long / 4);
    for (let f = 0; f < Math.min(3, floors); f++) for (let b = 0; b < bays; b++) {
      const k = i * 31 + f * 7 + b;
      if (hash01(k, 51) > share) continue;
      const [y, half] = [first + f * 3 + 0.12, 1.55];
      const mid = ((b + 0.5) * long) / bays;
      const at = (e: number, d: number, up: number): V3 => [p[0] + ux * (mid + e) + out[0] * d, y + up, p[1] + uz * (mid + e) + out[1] * d];
      const soup = things.at(i);
      const c = pick(k, 53);
      // Left to right as it is seen from the street.
      const turn = uz * out[0] - ux * out[1] > 0 ? 1 : -1;
      const [l, r] = [half * turn, -half * turn];
      soup.quad(at(l, 1.05, -0.14), at(r, 1.05, -0.14), at(r, 0, -0.14), at(l, 0, -0.14), [0.4, 0.38, 0.34], 0.9);
      soup.quad(at(l, 1.05, -0.14), at(r, 1.05, -0.14), at(r, 1.05, 0.04), at(l, 1.05, 0.04), [0.6, 0.57, 0.5], 0.9);
      soup.quad(at(l, 1.05, 0.9), at(r, 1.05, 0.9), at(r, 1.05, 0.97), at(l, 1.05, 0.97), [0.12, 0.13, 0.14], 0.5);
      const w = 0.55 + hash01(k, 55) * 0.4;
      soup.quad(at(l * w, 1.08, 0.05), at(r * w, 1.08, 0.05), at(r * w, 1.08, 0.78), at(l * w, 1.08, 0.78), c, 0.9);
      row(people.at(i), at(l * 0.86, 0.72, 0.1), at(r * 0.86, 0.72, 0.1), 0.8, k);
      made++;
    }
  }
  return made;
}

/** Those on the after deck of a boat, turned to the road at `to`. */
export function aboard(soup: Soup, x: number, y: number, z: number, wide: number, to: [number, number], seed: number): void {
  const [dx, dz] = [to[0] - x, to[1] - z];
  const l = Math.hypot(dx, dz) || 1;
  const e = wide / 2;
  row(soup, [x - (dz / l) * e, y, z + (dx / l) * e], [x + (dz / l) * e, y, z - (dx / l) * e], 0.8, seed);
}

/** How high an earth bank is thrown up, how far behind the barrier its brow is, and where it has run out again, in metres. */
const [HIGH, BROW, SPENT] = [3.4, 17, 38];

export interface Mound { side: 1 | -1; from: number; to: number }

/**
 * Where a flat circuit has had banks thrown up for the crowd: outside its corners, from a little before the apex on, where
 * there is open grass, no stand, no house and no other road. `banks` in `stands.ts` says how many metres of them it has.
 */
export function mounds(t: Track, land: Pick<Land, 'coverAt' | 'terraces' | 'blocks' | 'heightAt'>): Mound[] {
  const most = houseOf(t.def).mounds ?? 0;
  const out: Mound[] = [];
  const L = laneOf(t);
  const open = (i: number, side: 1 | -1): boolean => {
    for (const d of [3, 12, 24, SPENT]) {
      const [x, , z] = beside(t, i, side, d, 0);
      const kind = land.coverAt(x, z);
      if (kind !== COVER.grass && kind !== COVER.scrub && kind !== COVER.field && kind !== COVER.yard) return false;
      if (land.terraces.some(q => [...q.front, ...q.back].some(p => Math.hypot(p[0] - x, p[1] - z) < 14))) return false;
      if (land.blocks.some(q => q.foot.some(p => Math.hypot(p[0] - x, p[1] - z) < 9))) return false;
      const away = t.nearest(x, z).i;
      if (Math.min(Math.abs(away - i), t.n - Math.abs(away - i)) > 30) return false;
    }
    const at = fromLine(t, i * DS);
    return side !== pitSide(t) || at < L.open - 30 || at > L.shut + 30;
  };
  let left = most / DS;
  /** The longest open run between two samples on one side, no longer than `long`, and long enough to be worth a digger. */
  const run = (side: 1 | -1, a: number, b: number, long: number, fits: (i: number) => boolean): Mound | null => {
    let best: Mound | null = null;
    for (let from = a, k = a; k <= b; k++) {
      if (k === b || k - from > long || !fits(wrap(k, t.n)) || !open(wrap(k, t.n), side)) {
        if (k - from > Math.max(18, best ? best.to - best.from : 0)) best = { side, from, to: k };
        from = k + 1;
      }
    }
    return best;
  };
  const taken = (m: Mound): boolean => out.some(q => q.side === m.side && Math.abs(q.from - m.from) < 140);
  for (const c of [...t.corners].sort((a, b) => a.radius - b.radius)) {
    if (left < 18) break;
    const best = run(-c.dir as 1 | -1, c.apex - 40, c.apex + 90, left, () => true);
    if (!best || taken(best)) continue;
    out.push(best);
    left -= best.to - best.from;
  }
  // Then the straights, the longest first, on whichever side of each there is most room.
  const straight = (i: number): boolean => Math.abs(t.k[i]) < 0.004;
  let along = (houseOf(t.def).along ?? 0) / DS;
  if (along < 60) return out;
  const runs: Mound[] = [];
  for (let from = 0; from < t.n / 2; from += 150) for (const side of [-1, 1] as const) {
    const m = run(side, from, from + 150, 150, straight);
    if (m && m.to - m.from > 60) runs.push(m);
  }
  for (const m of runs.sort((a, b) => b.to - b.from - (a.to - a.from))) {
    if (along < 60) break;
    if (taken(m) || out.some(q => Math.abs(q.from - m.from) < 80)) continue;
    out.push(m);
    // The last one is not cut short to fit: half a bank looks like one that was given up.
    along -= m.to - m.from;
  }
  return out;
}

/** How much the ground is raised `past` metres behind the barrier beside sample `i`. */
export function raised(m: Mound, n: number, i: number, past: number): number {
  const at = wrap(i - m.from, n);
  const long = m.to - m.from;
  if (at > long || past < 2 || past > SPENT) return 0;
  const soft = (v: number): number => v * v * (3 - 2 * v);
  const end = soft(Math.min(1, Math.min(at, long - at) / 9));
  return HIGH * end * (past < BROW ? Math.min(1, (past - 2) / (BROW - 5)) : 1 - soft((past - BROW) / (SPENT - BROW)));
}

export interface Yard extends Pick<Banks, 't' | 'landAt' | 'free' | 'things' | 'lite'> {
  /** For the pictures on a screen. */
  shows: Chunks;
  uv: number[];
  man: (p: V3, a: number) => void;
  /** Whether a stand is beside the road there. */
  seated: (i: number, side: 1 | -1) => boolean;
}
const STEEL: V3 = [0.36, 0.37, 0.38];

/** Where along the road, and on which side, there is room for something `wide` metres round, `past` metres behind the barrier; the best place by `worth` first. */
export function places(o: Pick<Banks, 't' | 'landAt' | 'free'>, past: number, wide: number, worth: (i: number, side: 1 | -1) => number): { i: number; side: 1 | -1; p: V3 }[] {
  const { t } = o;
  const L = laneOf(t);
  const found: { i: number; side: 1 | -1; p: V3; w: number }[] = [];
  for (let i = 0; i < t.n; i += 6) for (const side of [-1, 1] as const) {
    const at = fromLine(t, i * DS);
    if (side === pitSide(t) && at > L.open - 60 && at < L.shut + 40) continue;
    const w = worth(i, side);
    if (w <= 0) continue;
    const p = beside(t, i, side, past, 0);
    const y = o.landAt(p[0], p[2]);
    const flat = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => {
      const [x, z] = [p[0] + a * wide, p[2] + b * wide];
      return o.free(x, z) && Math.abs(o.landAt(x, z) - y) < 0.35 * wide;
    });
    if (flat && Math.abs(t.nearest(p[0], p[2]).i - i) < 30) found.push({ i, side, p: [p[0], y, p[2]], w });
  }
  return found.sort((a, b) => b.w - a.w).map(({ i, side, p }) => ({ i, side, p }));
}
/** The best few of them that are not on top of one another. */
function few<T extends { p: V3 }>(all: T[], most: number, apart: number): T[] {
  const kept: T[] = [];
  for (const q of all) if (kept.length < most && kept.every(k => Math.hypot(k.p[0] - q.p[0], k.p[2] - q.p[2]) > apart)) kept.push(q);
  return kept;
}

/** What else a race weekend brings with it: a screen for a stand to watch, cameras on scaffolds, and stalls behind the banks. Returns where the first two stand. */
export function yard(o: Yard): V3[] {
  const { t, lite } = o;
  const taken: V3[] = [];
  const clear = (all: { i: number; side: 1 | -1; p: V3 }[]): typeof all => all.filter(q => taken.every(k => Math.hypot(k[0] - q.p[0], k[2] - q.p[2]) > 16));
  /** How near the apex of a corner `i` is, with the outside of it before the inside. */
  const corner = (i: number, side: 1 | -1, ahead: number): number => Math.max(...t.corners.map(c => {
    const off = Math.abs(wrap(i - c.apex - ahead + t.n / 2, t.n) - t.n / 2);
    return (c.dir === side ? 0.4 : 1) * (1 - off / 60);
  }));
  // Left to right for whoever it faces, and it faces along `a`.
  const frame = (p: V3, a: number) => (along: number, out: number, up: number): V3 => [p[0] + Math.sin(a) * along + Math.cos(a) * out, p[1] + up, p[2] - Math.cos(a) * along + Math.sin(a) * out];
  const toRoad = (i: number, side: 1 | -1): number => Math.atan2(t.tz[i], t.tx[i]) - (side * Math.PI) / 2;

  // A screen of six metres by four on a frame, square to those who sit opposite.
  for (const { i, side, p } of few(places(o, 7, 3, (i, side) => (o.seated(i, -side as 1 | -1) ? 1 + corner(i, side, 20) : 0)), lite ? 1 : 2, 500)) {
    taken.push(p);
    const s = o.things.at(i);
    const at = frame(p, toRoad(i, side));
    const box = (l0: number, l1: number, o0: number, o1: number, u0: number, u1: number, c: V3): void => {
      s.quad(at(l0, o1, u0), at(l1, o1, u0), at(l1, o1, u1), at(l0, o1, u1), c, 0.6);
      s.quad(at(l1, o0, u0), at(l0, o0, u0), at(l0, o0, u1), at(l1, o0, u1), c, 0.6);
      s.quad(at(l1, o1, u0), at(l1, o0, u0), at(l1, o0, u1), at(l1, o1, u1), c, 0.6);
      s.quad(at(l0, o0, u0), at(l0, o1, u0), at(l0, o1, u1), at(l0, o0, u1), c, 0.6);
      s.quad(at(l0, o1, u1), at(l1, o1, u1), at(l1, o0, u1), at(l0, o0, u1), c, 0.6);
    };
    box(-3.25, 3.25, -1, 0, 3.6, 8.1, [0.05, 0.052, 0.056]);
    for (const l of [-2.6, 2.4]) for (const q of [-1, -0.2]) box(l, l + 0.2, q, q + 0.2, -0.5, 3.6, STEEL);
    const [u0, v0, u1, v1] = o.uv;
    o.shows.at(i).quad(at(-3, 0.02, 3.85), at(3, 0.02, 3.85), at(3, 0.02, 7.85), at(-3, 0.02, 7.85), [1.5, 1.5, 1.5], 0.6, 0, [u0, v1, u1, v1, u1, v0, u0, v0]);
  }

  // A camera and whoever works it, on a tower of scaffold at the way out of a corner.
  for (const { i, side, p } of few(clear(places(o, 3.6, 1.6, (i, side) => corner(i, side, 24))), lite ? 2 : 4, 350)) {
    taken.push(p);
    const s = o.things.at(i);
    const a = toRoad(i, side);
    const at = frame(p, a);
    const high = 3.4;
    for (const l of [-1.1, 1.1]) for (const q of [-1, 1]) { const f = at(l, q, -0.5); s.pole(f[0], f[1], f[2], 0.045, high + 1.5, STEEL, 0.5, 0.4, 4); }
    s.quad(at(-1.2, 1.1, high), at(1.2, 1.1, high), at(1.2, -1.1, high), at(-1.2, -1.1, high), [0.3, 0.24, 0.17], 0.9);
    s.quad(at(-1.2, -1.1, high - 0.08), at(1.2, -1.1, high - 0.08), at(1.2, 1.1, high - 0.08), at(-1.2, 1.1, high - 0.08), [0.16, 0.13, 0.1], 0.9);
    // Cloth round the foot of the rail, as wind-break and as somewhere to say who it belongs to.
    s.quad(at(-1.15, 1.08, high), at(1.15, 1.08, high), at(1.15, 1.08, high + 0.85), at(-1.15, 1.08, high + 0.85), pick(i, 71), 0.85);
    for (const l of [-1.15, 1.15]) for (const turn of [1, -1]) s.quad(at(l, turn, high), at(l, -turn, high), at(l, -turn, high + 0.85), at(l, turn, high + 0.85), pick(i, 71), 0.85);
    for (let k = 0; k < 5; k++) for (const turn of [1, -1]) s.quad(at(1.12, 0.25 * turn, k * 0.65 + 0.3), at(1.12, -0.25 * turn, k * 0.65 + 0.3), at(1.12, -0.25 * turn, k * 0.65 + 0.36), at(1.12, 0.25 * turn, k * 0.65 + 0.36), STEEL, 0.5);
    const c = at(0, 0.55, high + 1.15);
    s.pole(c[0], c[1] - 1.15, c[2], 0.05, 1.1, [0.06, 0.06, 0.065], 0.5, 0.2, 4);
    s.box(c[0], c[1], c[2], a, 0.7, 0.34, 0.26, [0.07, 0.072, 0.078], 0.5);
    umbrella(s, at(0, -0.2, high), i, 1.15, 2.25);
    o.man(at(0, -0.12, high), a);
  }

  // Stalls and a marquee where the paths meet behind the crowd.
  for (const { i, side, p } of few(clear(places(o, 46, 6, (i, side) => corner(i, side, 0))), lite ? 2 : 5, 260)) {
    const s = o.things.at(i);
    const at = frame(p, toRoad(i, side));
    for (let k = 0; k < 3; k++) {
      const [l0, l1] = [-7.5 + k * 5.2, -3.3 + k * 5.2];
      const c = pick(i + k, 73);
      const pale: V3 = [0.62, 0.61, 0.57];
      const wall = (a: V3, b: V3, up: number, tone: V3): void => s.quad(a, b, [b[0], b[1] + up, b[2]], [a[0], a[1] + up, a[2]], tone, 0.8);
      // Open over the counter, with a dark inside; or, for one of them, a marquee.
      wall(at(l0, 1.4, -0.3), at(l1, 1.4, -0.3), 1.35, c);
      wall(at(l0, 1, 1.05), at(l1, 1, 1.05), 1.3, [0.06, 0.055, 0.05]);
      wall(at(l1, 1.4, -0.3), at(l1, -1.4, -0.3), 2.7, pale);
      wall(at(l0, -1.4, -0.3), at(l0, 1.4, -0.3), 2.7, pale);
      wall(at(l1, -1.4, -0.3), at(l0, -1.4, -0.3), 2.7, pale);
      const [m, top] = [(l0 + l1) / 2, 3.3];
      for (let e = 0; e < 6; e++) {
        const [f0, f1] = [e, e + 1].map(v => l0 + ((l1 - l0) * v) / 6);
        s.quad(at(f0, 2.3, 2.05), at(f1, 2.3, 2.05), at(m + (f1 - m) * 0.9, 0, top), at(m + (f0 - m) * 0.9, 0, top), e % 2 ? c : pale, 0.8);
      }
      s.quad(at(l1, -1.5, 2.35), at(l0, -1.5, 2.35), at(m + (l0 - m) * 0.9, 0, top), at(m + (l1 - m) * 0.9, 0, top), pale, 0.8);
    }
  }
  return taken;
}
