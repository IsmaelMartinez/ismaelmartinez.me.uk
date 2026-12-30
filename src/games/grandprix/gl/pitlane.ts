/**
 * The pit lane as it is seen: the slip roads off and on, their barriers and
 * signs, the pit wall, and a box for every team with its air lines, tyres and
 * tools. Everything stands where `pits.ts` says cars and crews go. The garages
 * behind it are `world.ts`'s, what and who is in them and on the wall
 * `paddock.ts`'s, and those who change the wheels `crew.ts`'s.
 */
import * as THREE from 'three';
import type { V3 } from './build';
import { beside, Lamps, Soup, type Chunks } from './build';
import { railing, RAIL_OUT } from './barriers';
import type { Pose } from './figure';
import { FAR_OFF, LAID, type Surfaces } from './materials';
import { painted } from './slim';
import { BOX, boxAt, fromLine, gateAt, goresOf, LANE_HALF, laneEdge, laneOf, lanePath, LETTERS, MIDDLE, outerAt, PAVED, pitSide, pitWall, tyresAt, wordsOn } from '../pits';
import type { CircuitDef } from '../circuits';
import { TEAM_IDS, TEAMS } from '../teams';
import { DS, groundY, wrap, type Track } from '../track';

export interface PitSite {
  t: Track;
  mats: Surfaces;
  P(i: number): Soup;
  signs: Chunks;
  fence: Chunks;
  /** Steel barriers. */
  rails: Chunks;
  /** For what is too thin to throw a shadow. */
  slender: Chunks;
  add(geo: THREE.BufferGeometry, m: THREE.Material, cast?: boolean, receive?: boolean): THREE.Mesh;
  strip(from: number, to: number, cols: number, at: (i: number, c: number) => { p: V3; road?: number[]; more?: number[]; pool?: number[] }, o?: { split?: number | number[] }): THREE.BufferGeometry;
  /** Has the ground of the boxes painted from these shapes, once. */
  paint(parts: THREE.BufferGeometry[]): void;
  heading(i: number): number;
  /** The garages' first and last samples. */
  from: number;
  to: number;
  /** For a card or a screen that would lose what is thin. */
  lite: boolean;
}

/** Over the boxes: where the crews' air lines hang from, in the box's own metres (ahead, up, towards the garage). */
export const GANTRY = { x: 1.46, y: 3.05, z: 1.1 } as const;

const STEEL: V3 = [0.42, 0.43, 0.45];
const DARK: V3 = [0.09, 0.09, 0.1];
const CHALK: V3 = [0.6, 0.6, 0.58];
const RUBBER: V3 = [0.03, 0.03, 0.033];
const YELLOW: V3 = [0.62, 0.43, 0.02];
/** Paint on tarmac, which is never as white as a new line; and in the rain, where it has to be told from a road that shines, whiter and dull. */
const PAINT: V3 = [0.5, 0.5, 0.485];
const SOAKED: V3 = [0.92, 0.92, 0.9];

/** How high over the ground the board at the pit wall begins: over the chase camera, which follows a car right along the wall. */
const SIGN_FOOT = 3.1;
/** And the beam with the lights over the way out. */
export const BEAM = 4.2;

/** Sheet of signs, 4 by 6 cells: two rows of signs, eight team names two to a cell, the boards that count down to the way in, and the circuit's own name over half a row. */
export const ROWS = 6;
const COL = { inRight: [0, 0, 2], inLeft: [2, 0, 2], limit: [0, 1, 1], free: [1, 1, 1], pits: [2, 1, 1], stripes: [3, 1, 1], three: [0, 4, 1], two: [1, 4, 1], one: [2, 4, 1], arrows: [3, 4, 1] } as const;
const quarter = ([x, y, w]: readonly [number, number, number]): number[] => [x / 4 + 0.003, y / ROWS + 0.003, (x + w) / 4 - 0.003, (y + 1) / ROWS - 0.003];
export const nameUv = (k: number): number[] => [(k % 2) / 2 + 0.003, (2 + (k >> 1) / 2) / ROWS + 0.003, (k % 2) / 2 + 0.497, (2.5 + (k >> 1) / 2) / ROWS - 0.003];
/** The name of the place, as it is painted on the wall of its lane. */
const PLACE = [0.002, 5 / ROWS + 0.002, 0.998, 5.5 / ROWS - 0.002];
/** So many bars before the line where the limit begins, as on a motorway: no figures, or they would be taken for the limit's own. */
const barUv = (bars: number): number[] => [(3 - bars) / 8 + 0.003, 5.5 / ROWS + 0.003, (4 - bars) / 8 - 0.003, 1 - 0.003];
/**
 * Metres before that line at which they stand, and where a car at the end of a long way in has to be on the brakes: only where there is
 * a way in to be fast on. In a short one the line comes as soon as the road is straight.
 */
export const WARNED = [96, 64, 32] as const;
export const warnedOf = (t: Track): number[] => {
  const L = laneOf(t);
  return L.in - L.lane < 60 ? [] : WARNED.map(m => L.in - m).filter(u => u > goresOf(t).in.tip + 42);
};
/** Metres before the way in at which each of them stands. */
const COUNTED = [[300, COL.three], [200, COL.two], [100, COL.one]] as const;

/** How far the slip road opens beyond the circuit's own edge where that edge is not painted as one line, and otherwise nought. */
export function broken(t: Track, u: number): number {
  const L = laneOf(t);
  const gore = goresOf(t);
  return (u > L.open && u < gore.in.tip) || (u > gore.out.free && u < L.shut) ? Math.max(0, laneEdge(t, u) - t.half) : 0;
}

/**
 * Whether the circuit's own white line is painted at a sample on the pits' side: left out across the way in, and across
 * the end of the way out, from where a car coming out may cross it.
 */
export const edgeLine = (t: Track) => (i: number): boolean => broken(t, fromLine(t, wrap(i, t.n) * DS)) < 0.01;

export function createPitSigns(def: CircuitDef): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256 * ROWS;
  const c = canvas.getContext('2d')!;
  const FONT = '"Arial Black", "Helvetica Neue", Impact, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const text = (s: string, x: number, y: number, size: number, room: number, ink: string, style = '900'): void => {
    c.save();
    c.fillStyle = ink;
    c.font = `${style} ${size}px ${FONT}`;
    c.translate(x, y);
    c.scale(Math.min(1.1, room / c.measureText(s).width), 1);
    c.fillText(s, 0, 0);
    c.restore();
  };
  // PIT LANE, with its arrow, one for each side.
  for (const [x, dir] of [[0, 1], [512, -1]]) {
    c.fillStyle = def.lane.board;
    c.fillRect(x, 0, 512, 256);
    c.strokeStyle = '#f4f4ef';
    c.lineWidth = 10;
    c.strokeRect(x + 14, 14, 484, 228);
    text('PIT', x + 256 - dir * 84, 92, 104, 250, '#f4f4ef');
    text('LANE', x + 256 - dir * 84, 184, 80, 250, '#f4f4ef');
    c.save();
    c.translate(x + 256 + dir * 148, 128);
    c.scale(dir, 1);
    c.fillStyle = '#f4f4ef';
    c.beginPath();
    for (const [a, b] of [[-62, 62], [-18, 62], [-18, 8], [16, -26], [40, -2], [62, -76], [-14, -56], [8, -34], [-62, 10]]) c.lineTo(a, b);
    c.fill();
    c.restore();
  }
  // Down to the limit, and free of it.
  for (const k of [0, 1]) {
    const x = k * 256 + 128;
    c.fillStyle = '#d9d8d2';
    c.fillRect(k * 256, 256, 256, 256);
    c.fillStyle = k ? '#26272b' : '#c4161c';
    c.beginPath();
    c.arc(x, 384, 118, 0, 7);
    c.fill();
    c.fillStyle = '#f4f3ee';
    c.beginPath();
    c.arc(x, 384, k ? 108 : 86, 0, 7);
    c.fill();
    text('100', x, 390, 88, k ? 150 : 142, k ? '#85868a' : '#111');
    if (k) {
      c.strokeStyle = '#26272b';
      c.lineWidth = 9;
      for (const o of [-24, -8, 8, 24]) {
        c.beginPath();
        c.moveTo(x - 66 + o, 384 + 66 + o);
        c.lineTo(x + 66 + o, 384 - 66 + o);
        c.stroke();
      }
    }
  }
  c.fillStyle = def.lane.board;
  c.fillRect(512, 256, 256, 256);
  text('P', 640, 394, 200, 200, '#f4f4ef');
  // Black and yellow, for the end of a wall.
  c.fillStyle = '#f0c419';
  c.fillRect(768, 256, 256, 256);
  c.save();
  c.beginPath();
  c.rect(768, 256, 256, 256);
  c.clip();
  c.fillStyle = '#15161a';
  for (let k = -3; k < 6; k++) {
    c.beginPath();
    for (const [a, b] of [[0, 512], [44, 512], [300, 256], [256, 256]]) c.lineTo(768 + a + k * 88, b);
    c.fill();
  }
  c.restore();
  TEAM_IDS.forEach((id, k) => {
    const team = TEAMS[id];
    const [x, y] = [(k % 2) * 512, 512 + (k >> 1) * 128];
    c.fillStyle = team.base;
    c.fillRect(x, y, 512, 128);
    c.fillStyle = team.second === team.base ? team.accent : team.second;
    c.fillRect(x, y + 106, 512, 22);
    const [r, g, b] = [1, 3, 5].map(q => parseInt(team.base.slice(q, q + 2), 16));
    text(team.name.toUpperCase(), x + 256, y + 58, 84, 440, r * 0.3 + g * 0.6 + b * 0.1 > 130 ? '#15161a' : '#f4f3ee', 'italic 900');
  });
  // So far to the way in, in bars that can be counted long before the figures can be read.
  COUNTED.forEach(([metres], k) => {
    const x = k * 256;
    c.fillStyle = def.lane.board;
    c.fillRect(x, 1024, 256, 256);
    c.strokeStyle = '#f4f4ef';
    c.lineWidth = 9;
    c.strokeRect(x + 11, 1035, 234, 234);
    c.fillStyle = '#f4f4ef';
    const bars = 3 - k;
    for (let q = 0; q < bars; q++) {
      const o = x + 128 + (q - (bars - 1) / 2) * 62;
      c.beginPath();
      for (const [a, b] of [[-34, 1160], [2, 1160], [34, 1050], [-2, 1050]]) c.lineTo(o + a, b);
      c.fill();
    }
    text(String(metres), x + 128, 1218, 82, 190, '#f4f4ef');
  });
  // Chevrons, for the outside of the way in.
  c.fillStyle = '#e9b90f';
  c.fillRect(768, 1024, 256, 256);
  c.fillStyle = '#15161a';
  for (const o of [0, 128]) {
    c.beginPath();
    for (const [a, b] of [[14, 1024], [64, 1024], [114, 1152], [64, 1280], [14, 1280], [64, 1152]]) c.lineTo(768 + o + a, b);
    c.fill();
  }
  // Where this is, between two bands of the colour of its kerbs.
  c.fillStyle = '#e4e2da';
  c.fillRect(0, 1280, 1024, 128);
  c.fillStyle = def.kerb[0];
  for (const y of [1280, 1396]) c.fillRect(0, y, 1024, 12);
  text(def.name.toUpperCase(), 512, 1348, 92, 900, '#1a1b1f', 'italic 900');
  for (const bars of [3, 2, 1]) {
    const x = (3 - bars) * 128;
    c.fillStyle = '#e4e2da';
    c.fillRect(x, 1408, 128, 128);
    c.fillStyle = '#c4161c';
    for (let q = 0; q < bars; q++) {
      const o = x + 64 + (q - (bars - 1) / 2) * 34;
      c.beginPath();
      for (const [a, b] of [[-28, 1520], [-8, 1520], [28, 1424], [8, 1424]]) c.lineTo(o + a, b);
      c.fill();
    }
  }
  const tex = painted(new THREE.CanvasTexture(canvas));
  tex.flipY = false;
  return tex;
}

/**
 * A last corner that turns towards the pits carries the board at the way in out of the picture just when it is wanted. There another
 * stands across the road, behind the barrier that the car is pointing at: where, in metres from the line, or null for a circuit that needs none.
 */
export function facingBoard(t: Track): number | null {
  const side = pitSide(t);
  const { off } = laneOf(t);
  const from = off - 60;
  const j = wrap(Math.round(from / DS), t.n);
  /** Degrees to the pits' side of straight ahead, and how far. */
  const seen = (p: V3): [number, number] => {
    const [x, z] = [p[0] - t.x[j], p[2] - t.z[j]];
    return [(Math.atan2((z * t.tx[j] - x * t.tz[j]) * side, x * t.tx[j] + z * t.tz[j]) * 180) / Math.PI, Math.hypot(x, z)];
  };
  const i = Math.round((off - 6) / DS);
  if (seen(beside(t, i, side, Math.max(0, outerAt(t, off - 6) - pitWall(t, off - 6)) + 2.9, 0))[0] < 40) return null;
  let best: number | null = null;
  let least = 12;
  for (let u = Math.ceil((from + 20) / DS) * DS; u < off + 60; u += DS) {
    const [turn, far] = seen(beside(t, u / DS, -side as 1 | -1, 0.9, 0));
    if (far > 28 && far < 110 && Math.abs(turn + 3) < least) [best, least] = [u, Math.abs(turn + 3)];
  }
  return best;
}

/** Where the boards stand that point the way in, metres from the line. */
export const pointers = (t: Track): [number, number] => [laneOf(t).off - 70, laneOf(t).off - 6];
/** Whether a net and its posts, on the pits' side at a lap distance, would hang across one of them for whoever has to read it, from ninety metres before it on. */
export const screened = (t: Track, s: number): boolean => pointers(t).some(u => fromLine(t, s) > u - 92 && fromLine(t, s) < u + 6);

/** How sharply the slip road turns at a place, one over its radius in metres: more than nought towards the pits, less away from them. */
export function bendAt(t: Track, u: number): number {
  const [a, b, c] = [-6, 0, 6].map(e => lanePath(t, u + e));
  const road = t.k[wrap(Math.round(u / DS), t.n)] * pitSide(t);
  return road / Math.max(0.3, 1 - b * road) + (a - 2 * b + c) / 36;
}
/** Tighter than this a bend of the way in has to be braked for by whoever has only just left the circuit. */
const SHARP = 0.0115;
/**
 * Where chevrons mark the bends of the way in, metres from the line, and whether they are on the barrier beyond the lane or on
 * the wall between it and the circuit: always on the outside of a bend, which is where a car goes that comes too fast. A slip road that
 * leaves a road as good as straight turns back beside it, and the far barrier turns it in; one that leaves in a corner may have
 * most of that corner still to come, with the wall on the outside.
 */
export function chevronsOf(t: Track): { u: number; far: boolean }[] {
  const { tip, nose } = goresOf(t).in;
  const told = Math.min(laneOf(t).in, -134);
  const out: { u: number; far: boolean }[] = [];
  for (let u = tip - 6; u < Math.min(tip + 34, told - 20); u += 10) if (bendAt(t, u) < 0) out.push({ u, far: true });
  for (let u = nose + 14; u < told - 20; u += 8) if (bendAt(t, u) > SHARP) out.push({ u, far: false });
  return out;
}

const flipped = ([u0, v0, u1, v1]: number[]): number[] => [u1, v0, u0, v1];

/**
 * Where the barrier along each slip road begins and ends, metres from the line: it takes over from the circuit's own while
 * the two still lie together, at a sample at which that has a joint.
 */
export const mouths = (t: Track): [number, number] => [joint(t, laneOf(t).open), Math.floor(laneOf(t).shut / DS / 2) * 2 * DS];
/** The first joint of the circuit's own barrier from `u` metres before the line. Samples are counted there from the end of the lap, whose number may be odd. */
function joint(t: Track, u: number): number {
  const i = Math.ceil(u / DS);
  return (i + ((((i + t.n) % 2) + 2) % 2)) * DS;
}
/** Metres from the line to the last joint of the wall between the lane and the circuit from which four more reach no farther than the wall does. */
export const wallEnd = (t: Track): number => Math.floor((goresOf(t).out.nose - 4) / DS / 2) * 2 * DS;
/** Where the blue lamps are repeated along the way out, metres from the line and beyond the wall's. */
export const repeats = (t: Track): [number, number][] => {
  const { free } = goresOf(t).out;
  return [[wallEnd(t) - 1, 0.2], [free, outerAt(t, free) - pitWall(t, free) + 0.45]];
};
/** Whether the barrier on the pits' side of a sample is the slip road's and not the circuit's own, or there is none. */
export const ownRail = (t: Track): ((i: number) => boolean) => {
  const [a, b] = mouths(t);
  const gore = goresOf(t);
  return i => {
    const u = fromLine(t, wrap(i, t.n) * DS);
    return gateAt(t, i) || (u >= a && u < gore.in.tip) || (u >= wallEnd(t) && u < b && u > 0);
  };
};

/**
 * How many faces a board `long` metres from `u` on has on the pits' side of the circuit: none in front of the boards that point the way in,
 * nor where it would cut into the limit's signs; both between the slip road and the circuit, where whoever is in the lane is beside its back; and else one.
 */
export function facesAt(t: Track, u: number, long: number): 0 | 1 | 2 {
  const L = laneOf(t);
  if (u >= Math.max(L.lane, goresOf(t).in.nose) + 14 && u + long <= L.in - 25) return 2;
  return u + long > L.off - 100 && u < L.in + 14 ? 0 : 1;
}

/** The lights at the way out: green, or blue and flashing while somebody is coming by on the circuit, with a marshal's flag beside them. */
export interface WayOut {
  /** Whoever stands there, for the world to put among its people, and to pose again whenever `show` says so. */
  marshal: Pose;
  /** `time` in seconds, for the flashing. */
  show(coming: boolean, time: number): boolean;
  dispose(): void;
}

/**
 * A tyre round its middle `p`, `half` as wide as it is: tread between two shoulders that are drawn in, so that a row or a stack of them
 * is dark between one and the next. `axle` is which way it is turned, level, and without one it lies flat. Of its ends `ends` tells
 * which are in view: 1 the first (or the upper one), 2 the second.
 */
function tyre(soup: Soup, p: V3, axle: [number, number] | null, half: number, color: V3, ends: number): void {
  const N = axle ? 12 : 10;
  const at = (k: number, r: number, off: number): V3 => {
    const [c, s] = [Math.cos((k / N) * Math.PI * 2) * r, Math.sin((k / N) * Math.PI * 2) * r];
    return axle ? [p[0] + axle[0] * off - axle[1] * c, p[1] + s, p[2] + axle[1] * off + axle[0] * c] : [p[0] + c, p[1] + off, p[2] + s];
  };
  // Seen from outside whichever way it is turned.
  const face = (a: V3, b: V3, c: V3, d: V3, colour: V3, rough: number, metal: number, out: number, n?: [V3, V3, V3, V3]): void =>
    out > 0 ? soup.quad(a, b, c, d, colour, rough, metal, undefined, n) : soup.quad(d, c, b, a, colour, rough, metal, undefined, n && [n[3], n[2], n[1], n[0]]);
  /** Which way the round of it faces there, leaning `over` to one end. */
  const out = (k: number, over: number): V3 => {
    const [c, s, l] = [Math.cos((k / N) * Math.PI * 2), Math.sin((k / N) * Math.PI * 2), Math.hypot(1, over)];
    return axle ? [(axle[0] * over - axle[1] * c) / l, s / l, (axle[1] * over + axle[0] * c) / l] : [c / l, over / l, s / l];
  };
  const dir = axle ? 1 : -1;
  const wall = color.map(c => c * 0.8 + 0.008) as V3;
  const [R, S, IN] = [0.33, half * 0.74, 0.175];
  for (let k = 0; k < N; k++) {
    const band = (r0: number, o0: number, r1: number, o1: number, colour: V3, rough: number, metal = 0, n?: [V3, V3, V3, V3]): void => face(at(k, r0, o0), at(k + 1, r0, o0), at(k + 1, r1, o1), at(k, r1, o1), colour, rough, metal, dir, n);
    const round = (a: number, b: number): [V3, V3, V3, V3] => [out(k, a), out(k + 1, a), out(k + 1, b), out(k, b)];
    band(R, -S, R, S, color, 0.8, 0, round(-0.25, 0.25));
    for (const e of [-1, 1]) {
      const seen = ends & (axle ? (e < 0 ? 1 : 2) : e > 0 ? 1 : 0);
      if (e < 0) band(R - 0.045, -half, R, -S, wall, 0.75, 0, round(-1.6, -0.25));
      else band(R, S, R - 0.045, half, wall, 0.75, 0, round(0.25, 1.6));
      if (!seen) continue;
      // The side, the rim's lip, and a dish going in behind it with the hub at the bottom.
      const ring = (r0: number, o0: number, r1: number, o1: number, colour: V3, rough: number, metal = 0): void => (e < 0 ? band(r1, o1 * e, r0, o0 * e, colour, rough, metal) : band(r0, o0, r1, o1, colour, rough, metal));
      ring(R - 0.045, half, IN, half - 0.012, wall, 0.75);
      ring(IN, half - 0.012, IN - 0.022, half - 0.02, [0.5, 0.49, 0.45], 0.35, 0.6);
      if (k % 2 === 0) face(at(k, IN - 0.022, e * (half - 0.05)), at(k + 1, IN - 0.022, e * (half - 0.05)), at(k + 2, IN - 0.022, e * (half - 0.05)), at(k, 0, e * (half - 0.05)), [0.17, 0.165, 0.15], 0.4, 0.6, -dir * e);
      if (k === 0) face(at(0, 0.05, e * (half - 0.02)), at(3, 0.05, e * (half - 0.02)), at(N / 2, 0.05, e * (half - 0.02)), at(N - 3, 0.05, e * (half - 0.02)), [0.4, 0.4, 0.4], 0.35, 0.8, -dir * e);
    }
  }
}

/**
 * A tyre lying in its electric blanket round `p`, its middle: quilted cloth pulled tight over the tread by a strap, and a flap over the
 * hub where there is nothing on top. The seams are where two panels meet and are turned from one another, and nothing thinner.
 */
function blanket(soup: Soup, p: V3, turn: number, cloth: V3, label: V3, open: boolean): void {
  const N = 12;
  const STRAP: V3 = [0.018, 0.018, 0.02];
  const rib = Math.PI / N;
  const at = (a: number, r: number, up: number): V3 => [p[0] + Math.cos(a) * r, p[1] + up, p[2] + Math.sin(a) * r];
  const way = (a: number, up: number): V3 => [Math.cos(a) * Math.sqrt(1 - up * up), up, Math.sin(a) * Math.sqrt(1 - up * up)];
  for (let k = 0; k < N; k++) {
    const mid = turn + (k * 2 + 1) * rib;
    const tone = 0.86 + 0.28 * ((k * 5) % 7) / 6;
    const shade = (k === 2 ? label : cloth).map(c => c * tone) as V3;
    for (const e of [-1, 1]) {
      const [a, b] = e < 0 ? [mid - rib, mid] : [mid, mid + rib];
      const r = (q: number): number => (q === mid ? 0.352 : 0.332);
      // Round, and leaning into its seam at either edge.
      const n = (q: number): number => (q === mid ? q : q + e * 0.55);
      const band = (r0: number, y0: number, l0: number, r1: number, y1: number, l1: number, c: V3): void =>
        soup.quad(at(b, r(b) - r0, y0), at(a, r(a) - r0, y0), at(a, r(a) - r1, y1), at(b, r(b) - r1, y1), c, 0.95, 0, undefined, [way(n(b), l0), way(n(a), l0), way(n(a), l1), way(n(b), l1)]);
      band(0.03, -0.205, -0.5, 0, -0.15, -0.1, shade);
      band(0, -0.15, -0.1, 0.002, -0.028, 0, shade);
      band(-0.006, -0.028, 0, -0.006, 0.028, 0, STRAP);
      band(0.002, 0.028, 0, 0, 0.15, 0.1, shade);
      band(0, 0.15, 0.1, 0.05, 0.205, 0.75, shade);
      if (open) soup.quad(at(b, r(b) - 0.05, 0.205), at(a, r(a) - 0.05, 0.205), at(a, 0.02, 0.185), at(b, 0.02, 0.185), shade, 0.95, 0, undefined, [way(b, 0.93), way(a, 0.93), way(a + e * 0.4, 0.96), way(b + e * 0.4, 0.96)]);
    }
  }
  // The buckle.
  const [a, b] = [turn + rib * 4.6, turn + rib * 5.4];
  soup.quad(at(b, 0.365, -0.034), at(a, 0.365, -0.034), at(a, 0.365, 0.034), at(b, 0.365, 0.034), [0.5, 0.5, 0.48], 0.5, 0.3);
}

/** A hose or a lead through these points. */
function line(soup: Soup, points: V3[], thick: number, color: V3, sides = 3): void {
  const ring = points.map((p, k) => {
    const [a, b] = [points[Math.max(0, k - 1)], points[Math.min(points.length - 1, k + 1)]];
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const x = new THREE.Vector3(Math.abs(d.y) > 0.8 ? 1 : 0, Math.abs(d.y) > 0.8 ? 0 : 1, 0).cross(d).normalize();
    const y = new THREE.Vector3().crossVectors(d, x);
    return Array.from({ length: sides }, (_, e): V3 => {
      const [c, s] = [Math.cos((e / sides) * Math.PI * 2) * thick, Math.sin((e / sides) * Math.PI * 2) * thick];
      return [p[0] + x.x * c + y.x * s, p[1] + x.y * c + y.y * s, p[2] + x.z * c + y.z * s];
    });
  });
  for (let k = 0; k + 1 < ring.length; k++) for (let e = 0; e < sides; e++) soup.quad(ring[k][e], ring[k][(e + 1) % sides], ring[k + 1][(e + 1) % sides], ring[k + 1][e], color, 0.55);
}

export function buildPitLane(site: PitSite): WayOut {
  const { t, mats, P, signs, fence, slender, heading } = site;
  const side = pitSide(t);
  const L = laneOf(t);
  const I = (u: number): number => Math.floor(u / DS);
  /** A point `u` metres along, `o` beyond the wall and `up` above its foot. */
  const at = (u: number, o: number, up: number): V3 => {
    const i = I(u);
    const f = u / DS - i;
    const a = beside(t, i, side, o, up);
    const b = beside(t, i + 1, side, o, up);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  };
  const seam = (u: number): number => heading(I(u));

  const gore = goresOf(t);
  /** A point on the road or beside it, `d` metres from its middle towards the pits. */
  const spotOn = (i: number, d: number, up: number): V3 => {
    const j = wrap(i, t.n);
    return [t.x[j] - t.tz[j] * side * d, groundY(t, j * DS, side * d) + up, t.z[j] + t.tx[j] * side * d];
  };
  const on = (u: number, d: number, up: number): V3 => {
    const i = I(u);
    const f = u / DS - i;
    const [p, q] = [spotOn(i, d, up), spotOn(i + 1, d, up)];
    return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f];
  };
  const inner = (u: number): number => lanePath(t, u) - LANE_HALF;

  // ---- the ground, and the road laid over it --------------------------------
  const first = Math.ceil(L.open / DS);
  const last = Math.floor(L.shut / DS);
  // It rises out of the circuit's own surface, on which it begins.
  const laid = (d: number): number => 0.034 * Math.min(1, Math.max(0.3, (d - t.half) * 2));
  const beyond = (i: number): number => outerAt(t, i * DS) - pitWall(t, i * DS) + 0.6;
  type Spot = ReturnType<Parameters<PitSite['strip']>[3]>;
  /** What is paved beside the lane, `o` beyond the wall. The racing line is nowhere near it, nor the edge of any road. */
  const apron = (i: number, o: number, up = 0.012): Spot => ({ p: beside(t, i, side, o, up), road: [i * DS + FAR_OFF, side * o, side * 900, 90], more: [0, 1], pool: [-2, o] });
  /** And the lane itself, `f` of the way across: a road like the circuit's with its own painted edges. Where it leaves the circuit that is only as wide as what is off it. */
  const across = (i: number, f: number): Spot => {
    const u = i * DS;
    const edge = laneEdge(t, u);
    const [mid, wide] = [(edge + inner(u)) / 2, (edge - inner(u)) / 2];
    // Its outer line lies over the circuit's to begin with, and then peels off it.
    const near = Math.max(Math.min(t.half - 0.04, edge - 0.45), inner(u));
    const d = near + (edge - near) * f;
    return { p: spotOn(i, d, laid(d)), road: [u + FAR_OFF, side * (d - mid), side * (lanePath(t, u) - mid), wide], more: [0.8, 1], pool: [-1, d - pitWall(t, u)] };
  };
  const turned = (k: number, cols: number): number => (side > 0 ? k : cols - 1 - k);
  const [boxes, past] = [LAID.from / DS, LAID.to / DS];
  // Along the slip roads, in one draw: the paving outside the lane as far as the barrier, the lane, and what there is between it and the wall. None of
  // it lies under any other, or every pixel would be worked out twice.
  const SPLIT = side > 0 ? [2, 7] : [3, 8];
  for (const [from, to] of [[first, boxes], [past, last]]) for (let q = from; q < to; q += 32) {
    site.add(site.strip(q, Math.min(to, q + 32), 10, (i, k0) => {
      const k = turned(k0, 10);
      const wall = pitWall(t, i * DS);
      if (k < 2) return apron(i, k ? Math.max(-0.3, inner(i * DS) - wall + 0.1) : -0.3);
      if (k < 7) return across(i, (k - 2) / 4);
      return apron(i, [Math.max(-0.3, laneEdge(t, i * DS) - wall - 0.1), beyond(i), beyond(i) + 0.5][k - 7], k === 9 ? -2 : undefined);
    }, { split: SPLIT }), mats.road);
  }
  // Between them, before the boxes, one sheet from the wall to the doors, with everything that is to be seen on it painted beforehand (`materials.ts`).
  site.paint([
    site.strip(boxes, past, 2, (i, k) => apron(i, k ? LAID.far : LAID.near)),
    site.strip(boxes, past, 5, (i, k) => across(i, k / 4))
  ]);
  const EDGES = [LAID.near, MIDDLE - LANE_HALF, MIDDLE + LANE_HALF];
  for (let q: number = boxes; q < past; q += 58) {
    site.add(site.strip(q, Math.min(past, q + 58), 5, (i, k0) => {
      const k = turned(k0, 5);
      return apron(i, EDGES[k] ?? beyond(i) + (k === 4 ? 0.5 : 0), k === 4 ? -2 : k === 1 || k === 2 ? 0.034 : undefined);
    }), mats.pits);
  }
  // And under the garages and behind them.
  site.add(site.strip(site.from - 3, site.to + 9, 3, (i, c0) => {
    const c = side > 0 ? c0 : 2 - c0;
    return { p: beside(t, i, side, [beyond(i) - 0.1, 25, 25.5][c], c === 2 ? -2 : 0.012) };
  }), mats.ground);
  // Between the two, as far as the wall and running out beside it, tarmac to be painted on: well under the edge of the slip road, never level with it.
  const RUN = 16;
  for (const [tip, nose, way] of [[gore.in.tip, gore.in.nose, 1], [gore.out.tip, gore.out.nose, -1]] as const) {
    const [q, e] = [tip, nose + way * RUN].sort((a, b) => a - b);
    site.add(site.strip(Math.floor(q / DS), Math.ceil(e / DS), 2, (i, c0) => {
      const u = i * DS;
      const past = Math.max(0, ((u - nose) * way) / RUN);
      const to = Math.min(inner(u), pitWall(t, u) + (past ? -0.05 : 9)) + (past ? 0 : 0.3);
      const far = side > 0 ? c0 : 1 - c0;
      const d = t.half - 0.04 + far * Math.max(0, to - t.half) * (1 - Math.min(1, past) ** 2);
      return { p: spotOn(i, d, far < 0.5 ? 0.001 : laid(d - 0.3) - 0.008), road: [u + FAR_OFF, side * d, side * 90, 60], more: [0, 1], pool: [0, 0] };
    }), mats.road);
  }

  // ---- barriers ---------------------------------------------------------------
  const rail = (a: number, b: number, off: (u: number) => number, high = (_: number): number => 1): void => {
    for (let u = a; u < b; u += 4) {
      // In one length where it is as good as straight, and else in two.
      const end = Math.min(b, u + 4);
      const bow = Math.abs(off(u) + off(end) - 2 * off((u + end) / 2)) / 2 + Math.abs(t.k[wrap(I(u + 2), t.n)]) * 2;
      const step = bow < 0.03 ? 4 : 2;
      for (let from = u; from < end; from += step) {
        const to = Math.min(b, from + step);
        // Its folds are read along its own face, and that is where the light falls on them: a rail that swings away from the road has to say which way it looks.
        const foot = (v: number): V3 => at(v, off(v) + RAIL_OUT, 0);
        const way = [from, to].map((v): V3 => {
          const [p, q] = [foot(v - 1), foot(v + 1)];
          const l = Math.hypot(q[0] - p[0], q[2] - p[2]);
          return [((q[2] - p[2]) / l) * side, 0, (-(q[0] - p[0]) / l) * side];
        }) as [V3, V3];
        railing(site.rails.at(I(u)), foot(from), foot(to), from + FAR_OFF, to + FAR_OFF, way, [high(from), high(to)]);
      }
    }
  };
  const edge = (u: number): number => outerAt(t, u) - pitWall(t, u);
  // Each runs from the circuit's own, which stops for it (`ownRail`), to where the ground opens out to the garages, and ends against the wall between two of them.
  const [a, b] = mouths(t);
  const [near, far] = [Math.max(-120, site.from * DS) - 0.35, Math.min(108, (site.from + Math.ceil((site.to - site.from) / 6) * 6) * DS) + 0.35];
  rail(a, near, edge);
  rail(far, b, edge);

  // The one between the lane and the circuit is brought down to the ground where it ends, away from the lane.
  const stop = wallEnd(t);
  const away = Math.min(0.25, (pitWall(t, stop) - t.half - 0.5) / 4);
  rail(stop, stop + 4, u => -away * (u - stop), u => 1.02 - 0.24 * (u - stop));

  // The wall between the road and the lane: steel until the limit, then a concrete one with a fence on it.
  const solid = [Math.max(L.lane, L.in) + 4, L.out - 8];
  const CAP = -1;
  const RAW: V3 = { bare: [0.62, 0.61, 0.58], white: [0.8, 0.8, 0.77], old: [0.5, 0.485, 0.45] }[t.def.lane.wall] as V3;
  // In the colours of the circuit's own kerbs, as somebody with the same two pots of paint would do it.
  const cap = t.def.kerb.map(c => new THREE.Color(c).toArray().map(v => v * 0.72) as V3);
  for (let u = Math.ceil(solid[0] / 2) * 2; u < solid[1]; u += 2) {
    for (const [p, q, c] of [[[0, -0.3], [0.02, 1.05], RAW], [[0.02, 1.05], [0.36, 1.05], [CAP, 0, 0]], [[0.36, 1.05], [0.4, -0.3], RAW]] as [number[], number[], V3][]) {
      // Cast in lengths, no two quite of a colour.
      const cast = 0.94 + 0.12 * (((Math.floor(u / 4) * 7) % 5) / 4);
      const colour = c[0] === CAP ? (Math.floor(u / 4) % 2 ? cap[1] : cap[0]) : (c.map(v => v * cast) as V3);
      P(I(u)).quad(at(u, p[0], p[1]), at(u + 2, p[0], p[1]), at(u + 2, q[0], q[1]), at(u, q[0], q[1]), colour, 0.8);
    }
    const q = at(u, 0.2, 1.05);
    const r = at(u + 2, 0.2, 1.05);
    // A dark joint between two lengths, which a small picture would only break into dashes that jump about; and black along the foot where wheels have been.
    if (u % 4 === 0 && !site.lite) P(I(u)).quad(at(u, 0.384, 1.04), at(u + 0.05, 0.384, 1.04), at(u + 0.05, 0.402, 0.02), at(u, 0.402, 0.02), [0.10, 0.10, 0.095], 0.95);
    P(I(u)).quad(at(u, 0.396, 0.27), at(u + 2, 0.396, 0.27), at(u + 2, 0.405, 0.01), at(u, 0.405, 0.01), [0.21, 0.205, 0.195], 0.9);
    fence.at(I(u)).quad(q, r, [r[0], r[1] + 1.3, r[2]], [q[0], q[1] + 1.3, q[2]], [1, 1, 1], 0.5, 0.6, [u / 2, 0.336, u / 2 + 1, 0.336, u / 2 + 1, 0.986, u / 2, 0.986]);
    if (u % 4 === 0) slender.at(I(u)).pole(q[0], q[1], q[2], site.lite ? 0.05 : 0.035, 1.35, STEEL, site.lite ? 0.8 : 0.4, site.lite ? 0 : 0.8, 5);
  }

  // The name of the place on its first lengths, for whoever drives in: before the first of the teams' stands.
  {
    const from = Math.ceil(solid[0] / 2) * 2 + 2;
    const long = Math.min(8, Math.floor((-109 - from) / 2) * 2);
    const [u0, v0, u1, v1] = PLACE;
    for (let q = 0; q < long; q += 2) {
      const [f, g] = [q, q + 2].map(e => (side > 0 ? e / long : 1 - e / long)).map(e => u0 + (u1 - u0) * e);
      const [p, r, m, n] = [at(from + q, 0.4, 0.29), at(from + q + 2, 0.4, 0.29), at(from + q + 2, 0.385, 0.97), at(from + q, 0.385, 0.97)];
      if (side > 0) signs.at(I(from + q)).quad(p, r, m, n, [1, 1, 1], 0.7, 0, [f, v1, g, v1, g, v0, f, v0]);
      else signs.at(I(from + q)).quad(r, p, n, m, [1, 1, 1], 0.7, 0, [g, v1, f, v1, f, v0, g, v0]);
    }
  }

  // Where the wall begins again after the way in, and ends before the way out: a stack of tyres with a striped face.
  const upright = (u: number, o: number, w: number, foot: number, tall: number, uv: number[], out = -1, look = u): void => {
    // `out` -1 faces an arriving driver, and `look` is from where along the road, if it is seen across a bend.
    const p = at(u, o, foot);
    const h = seam(look);
    const l = (s: number, y: number): V3 => [p[0] - Math.sin(h) * s * w, p[1] + y, p[2] + Math.cos(h) * s * w];
    const [u0, v0, u1, v1] = uv;
    if (out < 0) signs.at(I(u)).quad(l(-1, 0), l(1, 0), l(1, tall), l(-1, tall), [1, 1, 1], 0.5, 0, [u0, v1, u1, v1, u1, v0, u0, v0]);
    else signs.at(I(u)).quad(l(1, 0), l(-1, 0), l(-1, tall), l(1, tall), [1, 1, 1], 0.5, 0, [u0, v1, u1, v1, u1, v0, u0, v0]);
  };
  const nose = gore.in.nose;
  const tyres = tyresAt(t);
  /** The middle of the stack from the wall's line: it stands along the edge of the slip road, which is still closing in on the wall. */
  const stacked = (u: number): number => Math.min(0.2, inner(u) - tyres.half - 0.25 - pitWall(t, u));
  for (let row = 0; row < 4; row++) for (const o of tyres.half > 0.5 ? [-0.35, 0.35] : [0]) for (let high = 0; high < 3; high++) {
    const u = tyres.to - 0.6 - row * 0.68;
    const p = at(u, stacked(u) + o, high * 0.34);
    P(I(nose)).pole(p[0], p[1], p[2], 0.33, 0.33, high === 1 ? (row % 2 ? CHALK : [0.6, 0.05, 0.04]) : RUBBER, 0.85, 0, 10);
    if (high === 2) P(I(nose)).lid(p[0], p[1] + 0.33, p[2], 0.33, RUBBER, 0.85, 10);
  }
  upright(tyres.from, tyres.d - pitWall(t, tyres.from), tyres.half, 0, 1.05, quarter(COL.stripes));
  // From behind it a length of rail leads to where the wall begins.
  {
    let start = joint(t, nose);
    while (gateAt(t, start / DS)) start += 2 * DS;
    const from = tyres.to - 0.3;
    rail(from, start, u => (stacked(from) * (start - u)) / (start - from));
  }
  // A cone before them, no farther out than whoever is still turning in at the last moment may cut across the hatching.
  if (inner(nose - 6) - t.half > 1.3) {
    const u = nose - 6;
    const p = on(u, (t.half + inner(u)) / 2, 0.03);
    P(I(u)).pole(p[0], p[1], p[2], 0.17, 0.55, [0.85, 0.16, 0.02], 0.6, 0, 8, 0.03);
    P(I(u)).pole(p[0], p[1] + 0.24, p[2], 0.115, 0.12, CHALK, 0.6, 0, 8, 0.09);
    P(I(u)).box(p[0], p[1], p[2], seam(u), 0.36, 0.04, 0.36, RUBBER, 0.8);
  }

  // ---- signs --------------------------------------------------------------------
  const post = (u: number, o: number, high: number): void => {
    const p = at(u, o, -0.4);
    P(I(u)).pole(p[0] + Math.cos(seam(u)) * 0.1, p[1], p[2] + Math.sin(seam(u)) * 0.1, 0.05, high + 0.4, STEEL, 0.4, 0.8, 6);
  };
  /** Behind the circuit's own wall while there is one, and the slip road's after that. */
  const back = (u: number): number => Math.max(0, edge(u)) + 0.7;
  const arrow = quarter(side > 0 ? COL.inRight : COL.inLeft);
  /** On a phone held upright a sign is a few pixels wide: there they are bigger, on the same feet. */
  const grown = site.lite ? 1.4 : 1;
  for (const [k, u] of pointers(t).entries()) {
    const w = (k ? 2.2 : 1.8) * grown;
    // Higher where there is a wall in front of it, as there is in a town.
    const foot = t.def.street ? 2.2 : 1.35;
    upright(u, back(u) + w, w, foot, w, arrow);
    for (const s of [0.35, 1.65]) post(u, back(u) + w * s, foot + w);
  }
  /** A beam across the lane on two posts, higher than whoever follows a car, `room` metres of it over that; which way it lies. */
  const beam = (w: number, a: number, b: number, room: number): number => {
    const [near, far] = [at(w, a, -0.4), at(w, b, -0.4)];
    for (const p of [near, far]) P(I(w)).pole(p[0], p[1], p[2], 0.075, BEAM + 0.62 + room, STEEL, 0.45, 0.6, 8);
    const lie = Math.atan2(far[2] - near[2], far[0] - near[0]);
    // Thin enough that under a low sun they would lay a row of dots across the lane.
    for (const up of [0, 0.36]) slender.at(I(w)).box((near[0] + far[0]) / 2, (near[1] + far[1]) / 2 + 0.4 + BEAM + room + up, (near[2] + far[2]) / 2, lie, Math.hypot(far[0] - near[0], far[2] - near[2]), 0.09, 0.09, STEEL, 0.45, 0.6);
    return lie;
  };
  const over = facingBoard(t);
  if (over !== null) {
    const p = beside(t, I(over), -side as 1 | -1, 0.95, 0);
    const j = wrap(I(L.off - 60), t.n);
    const a = Math.atan2(p[2] - t.z[j], p[0] - t.x[j]);
    const l = (s: number, y: number, back = 0): V3 => [p[0] - Math.sin(a) * s + Math.cos(a) * back, p[1] + y, p[2] + Math.cos(a) * s + Math.sin(a) * back];
    const [u0, v0, u1, v1] = arrow;
    // Over whatever is hung on that barrier.
    signs.at(I(over)).quad(l(-2.6, 2.15), l(2.6, 2.15), l(2.6, 4.75), l(-2.6, 4.75), [1, 1, 1], 0.5, 0, [u0, v1, u1, v1, u1, v0, u0, v0]);
    for (const s of [-1.8, 1.8]) P(I(over)).pole(...l(s, -0.5, 0.1), 0.06, 5.2, STEEL, 0.4, 0.8, 6);
  }
  // Counted down to, in front of the barrier or, where that is far off, no farther from the road than it can be read.
  for (const [ahead, cell] of COUNTED) {
    const u = L.off - ahead;
    const j = wrap(I(u), t.n);
    const wall = pitWall(t, u);
    const o = Math.min(-1.6, t.half + 5.2 - wall);
    if (t.def.street) {
      upright(u, 0.75, 0.62, 1.15, 1.24, quarter(cell));
      post(u, 0.75, 1.6);
    } else if (wall + o > t.half + ((side < 0 ? t.kerbL : t.kerbR)[j] ? 2 : 1)) {
      const p = on(u, wall + o, 0);
      const lift = p[1] - at(u, o, 0)[1];
      upright(u, o, 1.1, 0.7 + lift, 2.2, quarter(cell));
      for (const s of [-0.8, 0.8]) P(I(u)).pole(p[0] + Math.cos(seam(u)) * 0.1 - Math.sin(seam(u)) * s, p[1] - 0.2, p[2] + Math.sin(seam(u)) * 0.1 + Math.cos(seam(u)) * s, 0.045, 1.2, STEEL, 0.4, 0.8, 5);
    }
  }
  // And at the wall itself, on a mast that stands on it: over the grass beside it as far as there is any, and high enough for a car and whoever follows it to pass under.
  {
    const [lo, hi] = [Math.max(-2.2, t.half + 0.35 - pitWall(t, nose + 2)), 0.75];
    const w = (hi - lo) / 2;
    upright(nose + 2, lo + w, w, SIGN_FOOT, w, arrow);
    post(nose + 2, 0.2, SIGN_FOOT + w);
  }
  // Where the sign for the limit stands on the far side: no later than the barrier runs beside the lane, since from there it falls back to the garages.
  const told = Math.min(L.in, -134);
  // The bends of the way in, marked where whatever is outside them stands square to whoever comes too fast.
  for (const { u, far } of chevronsOf(t)) {
    // Over the wall they are bigger, being read from farther off, and stand on the circuit's side of it.
    const w = far ? 0.45 : 0.55;
    const o = far ? edge(u) + 0.55 : 0.1 - w;
    upright(u, o, w, far ? 1.05 : 1.15, w * 2, side > 0 === far ? flipped(quarter(COL.arrows)) : quarter(COL.arrows), -1, far ? u : u - 14);
    // On a dark board, or before an open door they are yellow on yellow.
    const [x, y, z] = at(u + 0.05, o, (far ? 1.05 : 1.15) + w);
    P(I(u)).box(x, y - w - 0.09, z, seam(far ? u : u - 14), 0.05, w * 2 + 0.18, w * 2 + 0.18, DARK, 0.7);
    post(u, o, 1.3);
  }
  for (const [u, o] of [[L.in, 0.2], [told, edge(told) + 0.75]]) {
    const w = site.lite ? 0.68 : 0.5;
    upright(u, o, w, 1.45, w * 2, quarter(COL.limit));
    post(u, o, 1.45 + w * 2);
  }
  // Over the line where the limit begins it hangs once more, on a beam, so that it stands against the sky and over the nose for whoever is still far off.
  {
    const w = site.lite ? 1.1 : 0.9;
    const [from, to] = [0.2, edge(L.in) + 0.45];
    const lie = beam(L.in + 0.4, from, to, 0);
    upright(L.in, (from + to) / 2, w, BEAM - 0.05, w * 2, quarter(COL.limit));
    const [x, y, z] = at(L.in + 0.06, (from + to) / 2, BEAM - 0.1);
    P(I(L.in)).box(x, y, z, lie, w * 2 + 0.1, w * 2 + 0.1, 0.06, DARK, 0.6);
  }
  // And counted down to on the far barrier, which is the one that a car on the way in is pointing at.
  warnedOf(t).forEach((u, k) => {
    const w = site.lite ? 0.75 : 0.55;
    upright(u, edge(u) + 0.6 + w, w, 1.15, w * 2, barUv(3 - k));
    post(u, edge(u) + 0.6 + w, 1.4);
  });
  // The lights at the way out, on either side of the lane, and a marshal with a blue flag.
  const glass = new THREE.MeshBasicMaterial({ name: 'lamps', vertexColors: true, fog: false });
  /** The green ones and the blue. */
  const lamps = new Lamps();
  let flag: THREE.Mesh;
  let marshal: Pose;
  let wave: (out: boolean, time: number) => void;
  {
    const u = L.out - 2;
    const h = seam(u);
    for (const o of [edge(u) + 0.45, 0.2]) {
      const p = at(u, o, 0);
      P(I(u)).pole(p[0], p[1] - 0.4, p[2], 0.05, 2.7, STEEL, 0.4, 0.8, 6);
      P(I(u)).box(p[0], p[1] + 2.25, p[2], h, 0.2, 1.42, 0.52, DARK, 0.6, 0, false);
      // The end of the limit, on the same post.
      upright(u - 0.08, o, 0.48, 1.22, 0.96, quarter(COL.free));
      const lamp = (y: number, lot: number | V3): void => {
        const q: V3[] = [];
        for (let k = 0; k < 13; k++) q.push([p[0] - Math.cos(h) * 0.13 + Math.sin(h) * Math.cos(k * 0.5236) * 0.17, p[1] + y + Math.sin(k * 0.5236) * 0.17, p[2] - Math.sin(h) * 0.13 - Math.cos(h) * Math.cos(k * 0.5236) * 0.17]);
        const c: V3 = [p[0] - Math.cos(h) * 0.13, p[1] + y, p[2] - Math.sin(h) * 0.13];
        if (typeof lot === 'number') lamps.disc(lot, c, q);
        else for (let k = 0; k < 12; k += 2) P(I(u)).quad(c, q[k + 2], q[k + 1], q[k], lot, 0.3);
      };
      // Red over green over blue; the red is only for a race that has been stopped.
      lamp(3.41, [0.035, 0.004, 0.004]);
      lamp(2.95, 0);
      lamp(2.49, 1);
    }
    // The same again on a beam over the lane, higher than whoever follows a car: it stays in the narrowest picture until the car is under it.
    {
      const w = u + 12;
      const [near, far] = [at(w, 0.2, 0), at(w, edge(w) + 0.45, 0)];
      const lie = beam(w, 0.2, edge(w) + 0.45, 0);
      const long = Math.hypot(far[0] - near[0], far[2] - near[2]);
      const [mx, my, mz] = [(near[0] + far[0]) / 2, (near[1] + far[1]) / 2 + BEAM, (near[2] + far[2]) / 2];
      const tilt = (far[1] - near[1]) / long;
      const [ux, uz] = [Math.cos(lie), Math.sin(lie)];
      const g = seam(w);
      for (const e of [-1.55, 1.55]) {
        const [x, y, z] = [mx + ux * e, my + tilt * e, mz + uz * e];
        P(I(w)).box(x, y - 0.13, z, lie, 1.24, 0.62, 0.2, DARK, 0.6);
        for (const [k, o] of [[0, -0.3], [1, 0.3]]) {
          const c: V3 = [x + ux * o - Math.cos(g) * 0.13, y + 0.18, z + uz * o - Math.sin(g) * 0.13];
          const q = Array.from({ length: 13 }, (_, n): V3 => [c[0] + Math.sin(g) * Math.cos(n * 0.5236) * 0.22, c[1] + Math.sin(n * 0.5236) * 0.22, c[2] - Math.cos(g) * Math.cos(n * 0.5236) * 0.22]);
          lamps.disc(k, c, q);
        }
      }
    }
    // The blue ones twice more on the way, where the driver is looking by then: on the end of the wall between the two roads, and where they are one.
    for (const [w, o] of repeats(t)) {
      const big = site.lite ? 1.35 : 1;
      const p = at(w, o, 0);
      const g = seam(w);
      P(I(w)).pole(p[0], p[1] - 0.4, p[2], 0.045, 2.0, STEEL, 0.4, 0.8, 6);
      P(I(w)).box(p[0], p[1] + 1.42, p[2], g, 0.14, 0.86 * big, 0.42 * big, DARK, 0.6, 0);
      for (const e of [-0.21, 0.21]) {
        const c: V3 = [p[0] - Math.cos(g) * 0.1, p[1] + 1.42 + (0.43 + e) * big, p[2] - Math.sin(g) * 0.1];
        const q = Array.from({ length: 13 }, (_, n): V3 => [c[0] + Math.sin(g) * Math.cos(n * 0.5236) * 0.15 * big, c[1] + Math.sin(n * 0.5236) * 0.15 * big, c[2] - Math.cos(g) * Math.cos(n * 0.5236) * 0.15 * big]);
        lamps.disc(1, c, q);
      }
    }
    site.add(lamps.geometry(), glass, false, false);
    // He stands behind the rail, clear of the post, and looks up the circuit for them. The hand towards the road has the flag.
    const spot = u + 4;
    const p = at(spot, edge(spot) + 1.75, 0);
    const [sin, cos] = [Math.sin(h), Math.cos(h)];
    /** From where he stands: ahead of him, which is back along the lane, towards the road, and up. */
    const reach = (ahead: number, over: number, up: number): V3 => [p[0] - cos * ahead + sin * side * over, p[1] + up, p[2] - sin * ahead - cos * side * over];
    marshal = { x: p[0], y: p[1], z: p[2], a: h + Math.PI - side * 0.35, hip: 0.925, lean: 0.03, step: 0, run: 0, left: null, right: null };
    // Built round his hand and lying across the road, so that it can be swung there.
    const cloth: V3 = [0.02, 0.1, 0.55];
    const soup = new Soup();
    soup.pole(0, -0.12, 0, 0.018, 1.17, DARK, 0.6);
    const c = (x: number, y: number): V3 => [Math.sin(x * 5) * 0.11 * x, 0.32 + y * 0.72 - x * x * 0.12, side * -0.95 * x];
    for (let q = 0; q < 6; q++) {
      const v: [V3, V3, V3, V3] = [c(q / 6, 0), c((q + 1) / 6, 0), c((q + 1) / 6, 1), c(q / 6, 1)];
      soup.quad(v[0], v[1], v[2], v[3], cloth, 0.8);
      soup.quad(v[3], v[2], v[1], v[0], cloth, 0.8);
    }
    flag = site.add(soup.geometry(), mats.props, false, false);
    // Its shape is round his hand and not where it hangs, so it cannot be judged by how far off that is: it is drawn whole.
    delete flag.geometry.userData.steps;
    flag.userData.moves = true;
    const hand = new THREE.Vector3();
    const facing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -h);
    const [turn, open, rolled, ahead, across] = [new THREE.Quaternion(), new THREE.Vector3(1, 1, 1), new THREE.Vector3(0.4, 1, 0.09), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)];
    wave = (out, time) => {
      const beat = Math.sin(time * 7);
      // Swung in front of him, or rolled up and held down at his side.
      const at = out ? reach(0.3 + 0.04 * beat, 0.42 + 0.13 * beat, 1.36 + 0.05 * Math.cos(time * 14)) : reach(0.14, 0.3, 0.94);
      hand.set(...at);
      marshal[side > 0 ? 'right' : 'left'] = at;
      if (out) turn.setFromAxisAngle(ahead, side * (0.15 + 0.75 * beat));
      else turn.setFromAxisAngle(across, 2.5);
      // Where it is in the world is set outright: the circuit is taken not to move, and nobody works it out again (`stage.ts`).
      flag.matrixWorld.copy(flag.matrix.compose(hand, turn.premultiply(facing), out ? open : rolled));
    };
    wave(false, 0);
  }

  // ---- paint --------------------------------------------------------------------
  // It throws no shadow: a low sun would lay it on itself, dot by dot, and it would crawl like cloth.
  const mark = (s0: number, s1: number, o0: number, o1: number, c: V3, up = 0.05): void => {
    const p: [V3, V3, V3, V3] = [at(s0, o0, up), at(s1, o0, up), at(s1, o1, up), at(s0, o1, up)];
    if (side > 0) p.reverse();
    slender.at(I(s0)).quad(...p, c, 0.7);
  };
  /** A patch of paint on the road between two places along it and two offsets towards the pits, which follow it round a bend. */
  const glare = !t.def.wet && (t.def.sky === 'gold' || t.def.sky === 'dusk');
  const [white, matt] = t.def.wet ? [SOAKED, 1.35] : [PAINT, glare ? 1.2 : 0.7];
  const PANEL = LANE_HALF - 0.55;
  const lay = (u0: number, u1: number, d0: (u: number) => number, d1: (u: number) => number, c = white, up = 0.05): void => {
    for (let u = u0; u < u1 - 0.01; ) {
      const e = Math.min(u1, (I(u + 0.01) + 1) * DS);
      const p: [V3, V3, V3, V3] = [on(u, d0(u), up), on(e, d0(e), up), on(e, d1(e), up), on(u, d1(u), up)];
      // Face up, whichever way round they came.
      const sky = (p[1][2] - p[0][2]) * (p[3][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[3][2] - p[0][2]);
      if (sky < 0) p.reverse();
      slender.at(I(u)).quad(...p, c, matt);
      u = e;
    }
  };
  /** Each letter's width and its strokes, across from its left and up from its foot, as parts of a full one. */
  const TALL: Record<string, [number, number[][]]> = {
    P: [1, [[0, 0.24, 0, 1], [0.24, 1, 0.85, 1], [0.24, 1, 0.42, 0.57], [0.76, 1, 0.57, 0.85]]], I: [0.24, [[0, 0.24, 0, 1]]],
    T: [1, [[0, 1, 0.85, 1], [0.38, 0.62, 0, 0.85]]], 1: [0.4, [[0.16, 0.4, 0, 1], [0, 0.16, 0.74, 0.88]]],
    0: [1, [[0, 0.24, 0, 1], [0.76, 1, 0, 1], [0.24, 0.76, 0.85, 1], [0.24, 0.76, 0, 0.15]]]
  };
  const [WIDE, GAP] = [1.14, 0.42];
  const write = (word: string, u: number, mid: (u: number) => number): void => {
    // Against a low sun the road is as white as any paint: there it is written on a black ground of its own, dull as soot.
    if (glare) lay(u - 0.5, u + LETTERS + 0.5, v => mid(v) - PANEL, v => mid(v) + PANEL, [0.022, 0.022, 0.023]);
    let x = -([...word].reduce((sum, q) => sum + TALL[q][0] * WIDE, 0) + GAP * (word.length - 1)) / 2;
    for (const letter of word) {
      const [w, strokes] = TALL[letter];
      const from = x;
      // Left to right as it is driven at, which on the left is outwards.
      for (const [a, b, c, d] of strokes) lay(u + c * LETTERS, u + d * LETTERS, v => mid(v) + side * (from + a * WIDE), v => mid(v) + side * (from + b * WIDE), white, glare ? 0.068 : 0.05);
      x += w * WIDE + GAP;
    }
  };
  const point = (u: number, mid: (u: number) => number): void => {
    lay(u, u + 3.4, v => mid(v) - 0.13, v => mid(v) + 0.13);
    lay(u + 3.4, u + 6.4, v => mid(v) - 0.62 * (1 - (v - u - 3.4) / 3), v => mid(v) + 0.62 * (1 - (v - u - 3.4) / 3));
  };
  const middle = (u: number): number => Math.max(lanePath(t, u), (t.half + laneEdge(t, u)) / 2);
  const words = wordsOn(t);
  for (const u of words.arrows) point(u, middle);
  write('PIT', words.pit, middle);
  // And how fast, just before the line.
  write('100', words.limit, u => lanePath(t, u));
  // One bold bar across it where a car that has used all of a long way in has to be on the brakes.
  if (warnedOf(t).length > 1) lay(L.in - WARNED[1], L.in - WARNED[1] + 1.1, u => inner(u) + 0.35, u => inner(u) + 2 * LANE_HALF - 0.35);
  // Hatching where the roads part and where they meet, each arm lying back from the traffic.
  for (const [tip, end, way] of [[gore.in.tip, nose - 4, 1], [gore.out.tip, gore.out.nose, -1]] as const) {
    for (let u = tip + way * 5; (end - u) * way > 0; u += way * 4.5) {
      const [lo, hi] = [t.half + 0.1, inner(u) - 0.02];
      if (hi - lo < 0.5) continue;
      const w = hi - lo;
      const m = (lo + hi) / 2;
      const back = way * w * 0.45;
      for (const e of [lo, hi]) {
        const p: [V3, V3, V3, V3] = [on(u, m, 0.05), on(u + back, e, 0.05), on(u + back + way * 1.1, e, 0.05), on(u + way * 1.1, m, 0.05)];
        const up = (p[1][2] - p[0][2]) * (p[3][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[3][2] - p[0][2]);
        if (up < 0) p.reverse();
        slender.at(I(u)).quad(...p, white, matt);
      }
    }
  }
  // Dashes for the circuit's own line, from where the slip road's has parted from it.
  // On a phone a far one is a row or two of pixels and comes and goes, so there they are bigger.
  const [long, wide] = site.lite ? [4.5, 0.27] : [3, 0.18];
  for (const [a, b] of [[L.open, gore.in.tip], [gore.out.free + 2, L.shut]]) for (let u = a; u < b - long; u += long + 5) {
    if (broken(t, u) > 0.55 && broken(t, u + long) > 0.55) lay(u, u + long, () => t.half - 0.12 - wide, () => t.half - 0.12);
  }
  for (const u of [L.in, L.out]) for (const [d, w] of [[0, 0.5], [0.9, 0.25]]) mark(u + d, u + d + w, MIDDLE - LANE_HALF + 0.3, MIDDLE + LANE_HALF - 0.3, u < 0 ? CHALK : [0.1, 0.42, 0.14]);

  // ---- a box for every team ---------------------------------------------------
  TEAM_IDS.forEach((id, k) => {
    const team = TEAMS[id];
    const s = boxAt(team.rank);
    const i = I(s);
    const paint = new THREE.Color(team.base).toArray() as V3;
    const own = P(i);
    const h = seam(s);
    /** In the box's own metres: ahead, and beyond its middle towards the garage. */
    const spot = (x: number, z: number, up = 0): V3 => at(s + x, BOX + z, up);

    // Two booms over the car with the air lines on them, held up by one frame.
    const boom = (p: V3, q: V3, thick: number, c: V3): void => {
      const long = Math.hypot(q[0] - p[0], q[2] - p[2]);
      own.box((p[0] + q[0]) / 2, p[1] - thick / 2, (p[2] + q[2]) / 2, Math.atan2(q[2] - p[2], q[0] - p[0]), long, thick, thick, c, 0.4, 0.3, false);
    };
    for (const x of [GANTRY.x, -GANTRY.x]) {
      const foot = spot(x, 3.3);
      own.pole(foot[0], foot[1], foot[2], 0.055, 3.25, DARK, 0.45, 0.6, 8);
      own.pole(foot[0], foot[1], foot[2], 0.15, 0.03, DARK, 0.45, 0.6, 8);
      boom(spot(x, 3.35, 3.2), spot(x, -1.25, 3.2), 0.09, paint);
      // A stay from the post, and a pulley at each end.
      for (let q = 0; q < 6; q++) {
        const [m, n] = [q / 6, (q + 1) / 6].map(f => spot(x, 3.3 - 1.1 * f, 2.35 + 0.8 * f));
        own.quad([m[0], m[1], m[2]], [n[0], n[1], n[2]], [n[0], n[1] + 0.05, n[2]], [m[0], m[1] + 0.05, m[2]], DARK, 0.45, 0.6);
      }
      for (const z of [-GANTRY.z, GANTRY.z]) {
        const p = spot(x, z, GANTRY.y);
        own.pole(p[0], p[1], p[2], 0.05, 0.12, STEEL, 0.35, 0.8, 8);
      }
      // What there is of each line that is not let down: gathered in loops along the boom, up from a reel at the foot of the post.
      const air: V3 = x > 0 ? [0.5, 0.04, 0.03] : [0.05, 0.16, 0.5];
      for (let q = 0; q < 3; q++) {
        const from = 3.0 - q * 0.62;
        const low = 0.26 + 0.09 * Math.sin(q * 2.1 + x + k);
        line(own, [0, 0.2, 0.5, 0.8, 1].map(f => spot(x + 0.05, from - f * 0.62, 3.09 - 4 * low * f * (1 - f))), 0.017, air);
      }
      line(own, [spot(x + 0.07, 3.3, 3.05), spot(x + 0.09, 3.27, 1.6), spot(x + 0.07, 3.24, 0.32)], 0.017, air, 4);
    }
    // The team's name across the end of the first boom, square to whoever is looking for it.
    {
      const p = spot(-GANTRY.x - 0.06, -0.12, 3.24);
      const across = (z: number, up: number, back = 0): V3 => {
        const e = spot(-GANTRY.x - 0.06 + back, z, 3.24);
        return [e[0], p[1] + up, e[2]];
      };
      const [u0, v0, u1, v1] = nameUv(k);
      const [l, r] = side > 0 ? [-1.32, 1.08] : [1.08, -1.32];
      signs.at(i).quad(across(l, 0), across(r, 0), across(r, 0.6), across(l, 0.6), [1, 1, 1], 0.4, 0, [u0, v1, u1, v1, u1, v0, u0, v0]);
      // And from the other side, for whoever looks back along the lane and for the pictures of a car leaving; with a frame between the two.
      signs.at(i).quad(across(r, 0, 0.12), across(l, 0, 0.12), across(l, 0.6, 0.12), across(r, 0.6, 0.12), [1, 1, 1], 0.4, 0, [u0, v1, u1, v1, u1, v0, u0, v0]);
      for (const [a, b, c, d] of [[l, 0.6, r, 0.6], [r, 0, l, 0], [l, 0, l, 0.6], [r, 0.6, r, 0]]) own.quad(across(a, b), across(a, b, 0.12), across(c, d, 0.12), across(c, d), STEEL, 0.45, 0.6);
    }
    boom(spot(-GANTRY.x, 3.3, 3.2), spot(GANTRY.x, 3.3, 3.2), 0.09, DARK);

    // Slicks on a rack, side by side as one drives up to them; and a set in its blankets, plugged in. A cabinet of tools; the bottles; a fire extinguisher.
    const cloth = paint.map(c => c * 0.2 + 0.036) as V3;
    const label = paint.map(c => c * 0.5 + 0.12) as V3;
    {
      const r = spot(5.1, 3.05);
      for (const z of [-0.2, 0.2]) {
        const p = spot(5.1, 3.05 + z);
        own.box(p[0], p[1] + 0.05, p[2], h, 1.95, 0.05, 0.05, DARK, 0.5, 0.5, false);
      }
      own.box(r[0], r[1], r[2], h, 0.05, 0.06, 0.6, DARK, 0.5, 0.5, false);
      for (let q = 0; q < 4; q++) tyre(own, spot(4.4 + q * 0.47, 3.05, 0.4), [Math.cos(h), Math.sin(h)], 0.21, RUBBER, !q ? 1 : q > 2 ? 2 : 0);
      const [stack, high] = [spot(-5.3, 3.0), spot(-6.05, 3.05)];
      for (let q = 0; q < 2; q++) blanket(own, [stack[0], stack[1] + 0.21 + q * 0.42, stack[2]], h + q * 0.7, cloth, label, q === 1);
      blanket(own, [high[0], high[1] + 0.21, high[2]], h + 1.9, cloth, label, true);
      // The heater's box on top, and its lead.
      own.box(high[0], high[1] + 0.43, high[2], h + 0.4, 0.3, 0.2, 0.22, YELLOW, 0.5, 0, true);
      line(own, [spot(-5.9, 2.98, 0.5), spot(-5.55, 2.75, 0.62), spot(-5.42, 2.68, 0.72)], 0.014, DARK);
    }
    const cab = spot(3.4, 3.1);
    own.box(cab[0], cab[1] + 0.08, cab[2], h, 1.0, 0.95, 0.55, paint, 0.35, 0.1, false);
    // The gaps between its drawers, thinner than anything a phone can show.
    if (!site.lite) for (let q = 0; q < 5; q++) {
      const p = spot(3.4, 2.81, 0.2 + q * 0.16);
      own.box(p[0], p[1], p[2], h, 0.9, 0.012, 0.02, STEEL, 0.3, 0.9, false);
    }
    own.box(cab[0], cab[1] + 1.03, cab[2], h, 1.04, 0.04, 0.6, DARK, 0.6);
    for (const [x, c] of [[-3.5, [0.35, 0.36, 0.38]], [-3.25, [0.35, 0.36, 0.38]], [-3.0, [0.03, 0.2, 0.09]]] as [number, V3][]) {
      const p = spot(x, 3.2);
      own.pole(p[0], p[1], p[2], 0.115, 1.25, c, 0.4, 0.3, 10);
      own.pole(p[0], p[1] + 1.25, p[2], 0.115, 0.12, c, 0.4, 0.3, 10, 0.04);
      own.pole(p[0], p[1] + 1.37, p[2], 0.05, 0.1, STEEL, 0.3, 0.9, 6);
    }
    const ext = spot(2.55, 3.2);
    own.pole(ext[0], ext[1], ext[2], 0.09, 0.5, [0.62, 0.03, 0.025], 0.35, 0, 10);
    own.pole(ext[0], ext[1] + 0.5, ext[2], 0.05, 0.12, DARK, 0.4, 0, 6);

    // Between one box and the next, where nobody drives and nobody works: what the last stop left lying about, never the same twice.
    {
      const q = [k * 7 % 5, k * 3 % 4, k % 2];
      const x = 8.9 + q[1] * 0.35;
      const flat = (dx: number, z: number, up: number, r: number): void => tyre(own, spot(x + dx, z, up), null, r, RUBBER, 1);
      flat(0, 2.6 + q[2] * 0.3, 0.2, 0.2);
      if (q[0] % 2) flat(0.12, 2.68 + q[2] * 0.3, 0.6, 0.2);
      flat(0.86, 2.35 + q[0] * 0.12, 0.2, 0.19);
      // A coil of hose with its end run out, a bucket and a broom against it.
      const coil: V3 = k % 3 ? [0.05, 0.16, 0.5] : [0.5, 0.04, 0.03];
const round = (turn: number, r: number): V3 => spot(x + 2.3 + Math.cos(turn) * r, 2.45 + Math.sin(turn) * r, 0.03 + 0.006 * turn);
      // Its end leaves the last turn along it, and curves away over the ground.
      const [turns, step] = site.lite ? [2, 0.52] : [3, 0.45];
      const [last, end] = [Math.round((turns * Math.PI * 2 + 0.6) / step), (turns * Math.PI * 2 + 0.6)];
      const out = 0.29 + 0.014 * end;
      const tail = [[0.18, 0.02], [0.42, 0.12], [0.62, 0.3], [0.76, 0.42], [0.96, 0.44]].map(([a, b]): V3 => spot(x + 2.3 + Math.cos(end) * out - Math.sin(end) * a + Math.cos(end) * b, 2.45 + Math.sin(end) * out + Math.cos(end) * a + Math.sin(end) * b, 0.028));
      line(own, [...Array.from({ length: last + 1 }, (_, e) => round((e / last) * end, 0.29 + 0.014 * (e / last) * end)), ...tail], site.lite ? 0.03 : 0.02, coil, 4);
      if (q[1] !== 1) {
        const b = spot(x + 1.55, 3.05);
        own.pole(b[0], b[1], b[2], 0.12, 0.27, q[2] ? [0.5, 0.06, 0.04] : STEEL, 0.5, 0.2, 9, 0.15);
        own.lid(b[0], b[1] + 0.2, b[2], 0.135, [0.05, 0.055, 0.06], 0.1, 8);
        line(own, [spot(x + 1.72, 2.95, 0.03), spot(x + 1.62, 3.42, 1.35)], 0.016, [0.42, 0.28, 0.12], 4);
      }
      if (q[0] > 2) for (const e of [0, 0.42]) {
        const c = spot(x + 4 + e, 3.1 - e * 0.4);
        own.pole(c[0], c[1] + 0.03, c[2], 0.13, 0.46, [0.8, 0.15, 0.02], 0.6, 0, 7, 0.025);
        own.box(c[0], c[1], c[2], h + e, 0.29, 0.03, 0.29, RUBBER, 0.8);
      }
    }

    // The name over the door.
    if (i > site.from && i < site.to) {
      const [u0, v0, u1, v1] = nameUv(k);
      const [p, q] = [at(s - 2.9, PAVED - 0.52, 3.3), at(s + 2.9, PAVED - 0.52, 3.3)];
      const hi = (v: V3): V3 => [v[0], v[1] + 0.95, v[2]];
      if (side > 0) signs.at(i).quad(q, p, hi(p), hi(q), [1, 1, 1], 0.4, 0, [u0, v1, u1, v1, u1, v0, u0, v0]);
      else signs.at(i).quad(p, q, hi(q), hi(p), [1, 1, 1], 0.4, 0, [u0, v1, u1, v1, u1, v0, u0, v0]);
    }
  });

  const [lit, dull] = [new THREE.Color(0.1, 5, 0.9), new THREE.Color(0.002, 0.016, 0.005)];
  // Between two flashes they still glow: whoever has only a glance for them must not find them out.
  const [warn, low, dark] = [new THREE.Color(0.25, 0.9, 9), new THREE.Color(0.05, 0.2, 1.7), new THREE.Color(0.002, 0.004, 0.024)];
  let was: boolean | null = null;
  /** When the last of them had gone by: the hand takes a moment to come down. */
  let since = -1;
  const show = (coming: boolean, time: number): boolean => {
    const beat = Math.floor(time * 5) % 2;
    lamps.light(0, coming ? dull : lit);
    lamps.light(1, coming ? (beat ? warn : low) : dark);
    if (was && !coming) since = time;
    const moved = coming || was === null || (since >= 0 && time >= since && time - since < 0.5);
    if (moved) wave(coming, time);
    was = coming;
    return moved;
  };
  show(false, 0);
  return {
    marshal: marshal!,
    show,
    dispose() {
      glass.dispose();
    }
  };
}
