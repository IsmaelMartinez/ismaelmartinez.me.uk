/**
 * The pits: a slip road off the circuit, a lane of its own beyond the wall of
 * the start straight, and a slip road back. The rules drive cars down it and
 * the renderer paves it, both from here. DOM-free.
 */
import { clamp } from '../engine/math';
import { CAR_HALF, flare, sampleAt, wrap, DS, PITS_END, type Track } from './track';

/**
 * Metres from the start line, negative before it: where a car may leave the
 * road, is beyond the wall, must be down to the limit, may speed up again, and
 * is back. Where the first two are is each circuit's own (`circuits.ts`).
 * The road begins to widen for them at `open` and is itself again at `shut`.
 */
export interface Lane {
  open: number;
  off: number;
  lane: number;
  in: number;
  out: number;
  on: number;
  shut: number;
}
const lanes = new WeakMap<Track, Readonly<Lane>>();
/** Asked for by every car many times a frame, so each circuit keeps its own. */
export function laneOf(t: Track): Readonly<Lane> {
  let L = lanes.get(t);
  if (!L) {
    const [off, lane, on] = t.def.pit;
    L = { open: off - flare(lane - off), off, lane, in: Math.max(lane, -150), out: PITS_END, on, shut: on + flare(on - PITS_END) };
    lanes.set(t, L);
  }
  return L;
}
/** The lane's middle and the boxes', metres beyond the wall, half the lane's width, and how wide the paving is. */
export const MIDDLE = 4.1;
export const BOX = 8.7;
export const LANE_HALF = 2.9;
export const PAVED = 12.4;
/**
 * The ground of the pit lane and before the garages, from its first slab to its last: metres from the line, and beyond the
 * wall. Nothing of it ever changes, so it is painted once, while the circuit loads, into one sheet that lies along it
 * (`paintPits`), and what is drawn in a race only reads that. Each pixel of it once cost as much as four of the circuit's.
 */
export const LAID = { from: -120, to: 110, near: -0.3, far: 13.1, wide: 4096, tall: 512, low: 256 } as const;
/** m/s: 100 km/h, brisker than the real thing so that a stop is never dull. */
export const PIT_LIMIT = 28;
/** How far before its box a car swings out of the lane, and how far after it is back. It is straight for the last of it. */
export const SWING = [25, 7] as const;

/** Which side they are on, as at the real place: 1 is the right of a driver on the straight. */
export const pitSide = (t: Track): 1 | -1 => (t.def.pitsLeft ? -1 : 1);

/** Signed distance from the start line. */
export const fromLine = (t: Track, s: number): number => (s > t.length / 2 ? s - t.length : s);

/** Where a team's crew waits, in metres from the line. `rank` counts from 1. */
export const boxAt = (rank: number): number => 84 - (rank - 1) * 25;

/** How far the teams' stands reach out over the lane from the pit wall, and what a car keeps clear of there: nothing but the wall itself beyond them. */
export const STAND = 1.25;
export const ledge = (u: number): number => 0.4 + (STAND - 0.4) * Math.min(ease((u - (boxAt(8) - 16)) / 10), ease((boxAt(1) + 16 - u) / 10));

const ease = (u: number): number => {
  const q = clamp(u, 0, 1);
  return q * q * (3 - 2 * q);
};
/** The same with no kink at either end, for the bends of the slip roads. */
const glide = (u: number): number => {
  const q = clamp(u, 0, 1);
  return q * q * q * (10 - 15 * q + 6 * q * q);
};
export const pitWall = (t: Track, u: number): number => sampleAt(t, pitSide(t) < 0 ? t.wallL : t.wallR, (u + t.length) % t.length);

/** The pit wall itself, which along the slip roads is not there yet or no more. */
const barAt = (t: Track, u: number): number => pitWall(t, clamp(u, t.def.pit[1], PITS_END));
/** How far along a slip road is, 0 on the circuit to 1 in the lane, if it turns off `early` metres before it has to. The way out may stay in the lane for `late` metres first. */
const inside = (L: Lane, u: number, early = 0, late = 0): number =>
  u < 0 ? glide((u - L.off + early) / (L.lane - L.off + early)) : 1 - glide((u - L.out - late) / (L.on - L.out - late + early));

/** How far the way out swings away from the circuit before it turns back to it, where it does (`exit` in `circuits.ts`): from half of what it runs on for, once a car has had its shove at the line, to where it is well on its way across. */
const bow = (t: Track, L: Lane, u: number): number => {
  const [late, wide] = t.def.exit ?? [0, 0];
  const from = L.out + late * 0.5;
  const q = (u - from) / ((L.on - from) * 0.62);
  return q <= 0 || q >= 1 ? 0 : wide * 64 * (q * (1 - q)) ** 3;
};

/** How far from the centreline the middle of the lane is, on the pits' own side. */
export function lanePath(t: Track, u: number): number {
  const road = t.half - 1.7;
  const L = laneOf(t);
  return road + (barAt(t, u) + MIDDLE - road) * inside(L, u, 0, t.def.exit?.[0]) + bow(t, L, u);
}

/**
 * The far edge of the lane's road. Along a slip road it leaves the circuit's own edge well before the lane does, which
 * gives the way in a mouth as wide as two cars and the way out room to spare.
 */
export function laneEdge(t: Track, u: number): number {
  const L = laneOf(t);
  return t.half + (barAt(t, u) + MIDDLE + LANE_HALF - t.half) * inside(L, u, u < 0 ? L.off - L.open : L.shut - L.on, t.def.exit?.[0]) + bow(t, L, u);
}

/** Signed offset from the centreline of a car in the lane, `u` metres from the line; `box` is where it pulls in. */
export function laneOffset(t: Track, u: number, box: number): number {
  const pulled = ease((SWING[0] - Math.abs(u - box)) / (SWING[0] - SWING[1]));
  return pitSide(t) * (lanePath(t, u) + (BOX - MIDDLE) * pulled);
}

/** The outer edge of the pits' ground: a barrier along the slip roads, the garages between them. Never nearer than the circuit's own wall. */
export function outerAt(t: Track, u: number): number {
  const wall = pitWall(t, u);
  const L = laneOf(t);
  if (u <= L.open || u >= L.shut) return wall;
  const wide = ease((u + 132) / 14) * (1 - ease((u - 106) / 14));
  const edge = laneEdge(t, u) + 0.8;
  // From where the circuit's own barrier stood, so that the one runs into the other.
  const from = u < 0 ? pitWall(t, L.open) : pitWall(t, L.shut);
  const by = u < 0 ? ease((u - L.open) / (L.lane - L.open)) : 1 - ease((u - L.out) / (L.shut - L.out));
  return Math.max(wall, edge, from + (barAt(t, u) + MIDDLE + LANE_HALF + 0.8 - from) * by) + (PAVED - MIDDLE - LANE_HALF - 0.8) * wide;
}

/** Whether the wall between road and lane stands open there. */
export const openAt = (t: Track, u: number): boolean => outerAt(t, u) > pitWall(t, u) + 0.6 && lanePath(t, u) - 3.3 < pitWall(t, u);
export const gateAt = (t: Track, i: number): boolean => openAt(t, fromLine(t, wrap(i, t.n) * DS));

/** Along each slip road, metres from the line: where its inner edge parts from the circuit (`tip`) and where the pit wall begins or ends beyond it (`nose`). */
export interface Gores {
  in: { tip: number; nose: number };
  /** Up to `free` the circuit's line is one to stay behind: from there a car on its way out crosses it. */
  out: { tip: number; nose: number; free: number };
}
const gores = new WeakMap<Track, Gores>();
export function goresOf(t: Track): Gores {
  let g = gores.get(t);
  if (!g) {
    const L = laneOf(t);
    const find = (u: number, step: number, there: (u: number) => boolean): number => {
      while (!there(u) && Math.abs(u) < 900) u += step;
      return u;
    };
    const parted = (u: number): boolean => lanePath(t, u) - LANE_HALF > t.half;
    const walled = (u: number): boolean => !openAt(t, u);
    const [a, b] = [find(L.off, 0.5, parted), find(L.on, -0.5, parted)];
    g = {
      in: { tip: a, nose: find(a, 0.5, walled) },
      out: { tip: b, nose: find(b, -0.5, walled), free: find(b, 0.5, u => lanePath(t, u + 0.5) - CAR_HALF - 0.2 < t.half) }
    };
    gores.set(t, g);
  }
  return g;
}

/**
 * Which way a car has gone, `d` metres from the middle of the road towards the pits: it is in the pits once it is right off
 * the circuit where the slip road is, and out on the road when the pit wall is between. In the mouth and on the hatching it may
 * still go either way, and on the way out it is on its way: that is null, and it goes on doing what it did.
 */
export function sideOf(t: Track, u: number, d: number): 'pits' | 'road' | null {
  const L = laneOf(t);
  if (u < L.off || u > L.on || d < t.half - 0.4) return 'road';
  const { in: a, out: b } = goresOf(t);
  if (u > a.nose && u < b.nose && d < pitWall(t, u)) return 'road';
  if (u > L.out) return null;
  return u > a.nose || d > Math.max(t.half + 2 * CAR_HALF, lanePath(t, u) - LANE_HALF) ? 'pits' : null;
}

/**
 * The stack of tyres in front of the pit wall's end, as whoever comes in too late meets it: metres from the line to its face
 * and to its back, how far its middle is from the road's, and half its width: two tyres, or in Monaco the one that there is room for.
 * It keeps out of the slip road, which is narrowing beside it.
 */
export const tyresAt = (t: Track): { from: number; to: number; d: number; half: number } => {
  const { nose } = goresOf(t).in;
  const from = nose - 3.1;
  const lane = lanePath(t, from) - LANE_HALF;
  const half = lane - t.half > 1.9 ? 0.7 : 0.35;
  return { from, to: nose, d: Math.min(pitWall(t, nose) + 0.2, lane - half - 0.25), half };
};

/** Metres of road that a painted letter and a painted arrow are long: as a car is, so that they stand up straight for somebody sitting half a metre off the ground. */
export const LETTERS = 7.5;
export const ARROW = 6.4;
/** What is painted on the way in, by where each begins. A short one has no room for a second arrow. */
export const wordsOn = (t: Track): { arrows: number[]; pit: number; limit: number } => {
  const L = laneOf(t);
  const { tip } = goresOf(t).in;
  return { arrows: L.lane - L.off < 95 ? [tip - 13] : [tip - 13, tip + 13], pit: tip - 1, limit: L.in - 11 };
};
/** Whether `u` metres from the line there is something of that to be read, which nothing else is to be drawn over, nor in the few metres between one word and the next. */
export function writtenAt(t: Track, u: number): boolean {
  const { arrows, pit, limit } = wordsOn(t);
  const last = arrows.length > 1 ? arrows[1] + ARROW : pit + LETTERS;
  return (u > arrows[0] - 1 && u < last + 1) || (u > limit - 1 && u < limit + LETTERS + 1);
}

/** Seconds that a car let go at the lights takes to be back on the circuit. */
function leaving(t: Track): number {
  const L = laneOf(t);
  let v = PIT_LIMIT;
  let time = 0;
  for (let u = L.out; u < L.on; u++) {
    v = Math.min(lanePace(t, u), Math.sqrt(v * v + 22));
    time += 1 / v;
  }
  return time;
}
const leaves = new WeakMap<Track, number>();
/**
 * Whether a car on the circuit, `d` from its middle at `v` m/s, will be at the end of the way out about when somebody passing
 * the lights now is: what they warn of. One that is by already, or will be long before or after, is nobody's business.
 */
export function comingBy(t: Track, s: number, d: number, v: number): boolean {
  const L = laneOf(t);
  const u = fromLine(t, s);
  if (d * pitSide(t) > t.half + 0.5 || v < 12 || u > L.out) return false;
  let mine = leaves.get(t);
  if (mine === undefined) leaves.set(t, (mine = leaving(t)));
  const after = (L.on - u) / v - mine;
  return after > -0.8 && after < 2.2;
}

/** The same for somebody who is past the lights, `mine` metres from the line at `mv` m/s: whether the car at `s` is beside or behind and will be where the roads meet as they are. Those further on have lamps of their own. */
export function besides(t: Track, mine: number, mv: number, s: number, d: number, v: number): boolean {
  const L = laneOf(t);
  const u = fromLine(t, s);
  if (d * pitSide(t) > t.half + 0.5 || v < 12 || mine < L.out || mine > L.shut || u > mine + 8 || mine - u > 190) return false;
  const after = (L.on - u) / v - (L.on - mine) / Math.max(20, mv + (L.on - mine) * 0.06);
  return after > -1.6 && after < 1.8;
}

/** On the slip road or the lane itself, or on the hatching where a slip road and the circuit part, given an offset towards the pits. A car half over the edge of the circuit with the mouth beside it counts too. */
export function onLane(t: Track, u: number, d: number): boolean {
  const L = laneOf(t);
  if (u < L.open || u > L.shut) return false;
  const edge = laneEdge(t, u);
  return d > pitWall(t, u) + 0.3 || (d < edge + 0.3 && d > (openAt(t, u) ? t.half - Math.min(1.1, edge - t.half) : lanePath(t, u) - LANE_HALF - 0.3));
}

/** Metres beyond the end of the pit wall by when a car is pointing down the lane again. */
export const PAST = 17;
const paces = new WeakMap<Track, Float32Array>();
/** The speed to be doing in the lane: what its bends allow, wet or dry, the limit, and in time for both. A car takes them nearly as hard as any other bend, a little less so on the way in, where it is braking as well. */
export function lanePace(t: Track, u: number): number {
  const L = laneOf(t);
  if (u < L.off || u > L.on) return 90;
  let v = paces.get(t);
  if (!v) {
    const n = Math.ceil(L.on - L.off) + 1;
    v = new Float32Array(n);
    const side = pitSide(t);
    const [OUT, hold] = [14.4, t.def.wet ? 0.72 : 1];
    for (let k = 0; k < n; k++) {
      const at = L.off + k;
      const [a, b, c] = [-6, 0, 6].map(e => side * lanePath(t, clamp(at + e, L.off, L.on)));
      const road = sampleAt(t, t.k, (at + t.length) % t.length);
      const bend = Math.abs(road / Math.max(0.3, 1 - b * road) + (a - 2 * b + c) / 36);
      // On the way out a car gathers speed all along, and with it what presses it down.
      v[k] = at > L.out
        ? Math.min(75, Math.sqrt(OUT * hold / Math.max(1e-4, bend - 0.0033 * hold)))
        : Math.min(75, Math.sqrt((t.def.wet ? 9 : 17) / Math.max(1e-4, bend)), at >= L.in ? PIT_LIMIT : 90);
    }
    // In the wet nobody gathers speed again between the bends of the way in: the end of the pit wall stands right beside the second.
    if (t.def.wet) for (let k = 1; k < n && L.off + k < goresOf(t).in.nose + PAST; k++) v[k] = Math.min(v[k], v[k - 1]);
    for (let k = n - 2; k >= 0; k--) v[k] = Math.min(v[k], Math.sqrt(v[k + 1] ** 2 + 2 * (t.def.wet ? 8 : 17)));
    paces.set(t, v);
  }
  return v[clamp(Math.round(u - L.off), 0, v.length - 1)];
}
