/**
 * The pit lane as it is seen: the slip roads off and on, their barriers and
 * signs, the pit wall, and a box for every team with its air lines, tyres and
 * tools. Everything stands where `pits.ts` says cars and crews go. The garages
 * behind it are `world.ts`'s, what and who is in them and on the wall
 * `paddock.ts`'s, and those who change the wheels `crew.ts`'s.
 */
import * as THREE from 'three';
import type { V3 } from './build';
import { beside, Soup, type Chunks } from './build';
import type { Pose } from './figure';
import type { Surfaces } from './materials';
import { painted } from './slim';
import { BOX, boxAt, fromLine, gateAt, goresOf, LANE_HALF, laneEdge, laneOf, lanePath, LETTERS, MIDDLE, outerAt, PAVED, pitSide, pitWall, tyresAt, wordsOn } from '../pits';
import { TEAM_IDS, TEAMS } from '../teams';
import { DS, groundY, wrap, type Track } from '../track';

export interface PitSite {
  t: Track;
  mats: Surfaces;
  P(i: number): Soup;
  signs: Chunks;
  fence: Chunks;
  add(geo: THREE.BufferGeometry, m: THREE.Material, cast?: boolean, receive?: boolean): THREE.Mesh;
  strip(from: number, to: number, cols: number, at: (i: number, c: number) => { p: V3; road?: number[]; more?: number[]; pool?: number[] }): THREE.BufferGeometry;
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
const YELLOW: V3 = [0.72, 0.5, 0.02];
const RUBBER: V3 = [0.03, 0.03, 0.033];
/** Paint on tarmac, which is never as white as a new line. */
const PAINT: V3 = [0.5, 0.5, 0.485];

/** How high over the ground the board at the pit wall begins: over the chase camera, which follows a car right along the wall. */
const SIGN_FOOT = 3.1;

/** Sheet of signs, 4 by 5 cells: two rows of signs, eight team names two to a cell, and the boards that count down to the way in. */
const ROWS = 5;
const COL = { inRight: [0, 0, 2], inLeft: [2, 0, 2], limit: [0, 1, 1], free: [1, 1, 1], pits: [2, 1, 1], stripes: [3, 1, 1], three: [0, 4, 1], two: [1, 4, 1], one: [2, 4, 1], arrows: [3, 4, 1] } as const;
const quarter = ([x, y, w]: readonly [number, number, number]): number[] => [x / 4 + 0.003, y / ROWS + 0.003, (x + w) / 4 - 0.003, (y + 1) / ROWS - 0.003];
const nameUv = (k: number): number[] => [(k % 2) / 2 + 0.003, (2 + (k >> 1) / 2) / ROWS + 0.003, (k % 2) / 2 + 0.497, (2.5 + (k >> 1) / 2) / ROWS - 0.003];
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

export function createPitSigns(): THREE.Texture {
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
    c.fillStyle = '#1146a6';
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
  c.fillStyle = '#1146a6';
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
    c.fillStyle = '#1146a6';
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
  const tex = painted(new THREE.CanvasTexture(canvas));
  tex.flipY = false;
  return tex;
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
const wallEnd = (t: Track): number => Math.floor((goresOf(t).out.nose - 4) / DS / 2) * 2 * DS;
/** Whether the barrier on the pits' side of a sample is the slip road's and not the circuit's own, or there is none. */
export const ownRail = (t: Track): ((i: number) => boolean) => {
  const [a, b] = mouths(t);
  const gore = goresOf(t);
  return i => {
    const u = fromLine(t, wrap(i, t.n) * DS);
    return gateAt(t, i) || (u >= a && u < gore.in.tip) || (u >= wallEnd(t) && u < b && u > 0);
  };
};

/** The lights at the way out: green, or blue and flashing while somebody is coming by on the circuit, with a marshal's flag beside them. */
export interface WayOut {
  /** Whoever stands there, for the world to put among its people, and to pose again whenever `show` says so. */
  marshal: Pose;
  /** `time` in seconds, for the flashing. */
  show(coming: boolean, time: number): boolean;
  dispose(): void;
}

export function buildPitLane(site: PitSite): WayOut {
  const { t, mats, P, signs, fence, heading } = site;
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
  const deep = (i: number): number => (i > site.from - 4 && i < site.to + 10 ? 25 : outerAt(t, i * DS) - pitWall(t, i * DS) + 0.6);
  // It rises out of the circuit's own surface, on which it begins.
  const laid = (d: number): number => 0.034 * Math.min(1, Math.max(0.3, (d - t.half) * 2));
  for (let q = first; q < last; q += 32) {
    const end = Math.min(last, q + 32);
    site.add(site.strip(q, end, 4, (i, c0) => {
      const c = side > 0 ? c0 : 3 - c0;
      return { p: beside(t, i, side, c === 0 ? -0.3 : c === 1 ? deep(i) * 0.5 : deep(i) + (c === 3 ? 0.5 : 0), c === 3 ? -2 : 0.012) };
    }), mats.ground);
    // A road like the circuit's, with its own painted edges. Where it leaves the circuit it is only as wide as what is off it.
    site.add(site.strip(q, end, 5, (i, c0) => {
      const u = i * DS;
      const edge = laneEdge(t, u);
      const mid = (edge + inner(u)) / 2;
      const wide = (edge - inner(u)) / 2;
      // Its outer line lies over the circuit's to begin with, and then peels off it.
      const near = Math.max(Math.min(t.half - 0.04, edge - 0.45), inner(u));
      const d = near + ((edge - near) * (side > 0 ? c0 : 4 - c0)) / 4;
      // Numbered from far away, so that no grid is painted on it.
      return { p: spotOn(i, d, laid(d)), road: [u + 4000, side * (d - mid), side * (lanePath(t, u) - mid), wide], more: [0.35, 1], pool: [0, 0] };
    }), mats.road);
  }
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
      return { p: spotOn(i, d, far < 0.5 ? 0.001 : laid(d - 0.3) - 0.008), road: [u + 4000, side * d, side * 90, 60], more: [0, 1], pool: [0, 0] };
    }), mats.road);
  }

  // ---- barriers ---------------------------------------------------------------
  const SHAPE: [number, number][] = [];
  for (const y of [0.18, 0.5, 0.82]) SHAPE.push([0.1, y - 0.15], [-0.02, y - 0.13], [-0.02, y - 0.05], [0.06, y], [-0.02, y + 0.05], [-0.02, y + 0.13], [0.1, y + 0.15]);
  const rail = (a: number, b: number, off: (u: number) => number, high = (_: number): number => 1): void => {
    for (let u = a; u < b; u += 4) {
      for (let from = u; from < Math.min(b, u + 4); from += 2) {
        const to = Math.min(b, from + 2);
        for (let k = 0; k < SHAPE.length - 1; k++) {
          const [p, q] = [SHAPE[k], SHAPE[k + 1]];
          P(I(u)).quad(at(from, off(from) + p[0], p[1] * high(from)), at(to, off(to) + p[0], p[1] * high(to)), at(to, off(to) + q[0], q[1] * high(to)), at(from, off(from) + q[0], q[1] * high(from)), STEEL, 0.42, 0.75);
        }
      }
      const p = at(u, off(u) + 0.17, -0.4);
      P(I(u)).box(p[0], p[1], p[2], seam(u), 0.12, 0.4 + 1.02 * high(u), 0.12, [0.2, 0.2, 0.22], 0.5, 0.6);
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
  for (let u = Math.ceil(solid[0] / 2) * 2; u < solid[1]; u += 2) {
    for (const [p, q, c] of [[[0, -0.3], [0.02, 1.05], [0.62, 0.61, 0.58]], [[0.02, 1.05], [0.36, 1.05], [0.6, 0.06, 0.05]], [[0.36, 1.05], [0.4, -0.3], [0.62, 0.61, 0.58]]] as [number[], number[], V3][]) {
      const colour = c[0] === 0.6 && Math.floor(u / 4) % 2 ? CHALK : c;
      P(I(u)).quad(at(u, p[0], p[1]), at(u + 2, p[0], p[1]), at(u + 2, q[0], q[1]), at(u, q[0], q[1]), colour, 0.8);
    }
    const q = at(u, 0.2, 1.05);
    const r = at(u + 2, 0.2, 1.05);
    fence.at(I(u)).quad(q, r, [r[0], r[1] + 1.3, r[2]], [q[0], q[1] + 1.3, q[2]], [1, 1, 1], 0.5, 0.6, [u / 2, 0, u / 2 + 1, 0, u / 2 + 1, 0.65, u / 2, 0.65]);
    if (u % 4 === 0) P(I(u)).pole(q[0], q[1], q[2], 0.035, 1.35, STEEL, 0.4, 0.8, 5);
  }

  // Where the wall begins again after the way in, and ends before the way out: a stack of tyres with a striped face.
  const upright = (u: number, o: number, w: number, foot: number, tall: number, uv: number[], out = -1): void => {
    // `out` -1 faces an arriving driver.
    const p = at(u, o, foot);
    const h = seam(u);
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
  for (const [u, w] of [[L.off - 70, 1.8], [L.off - 6, 2.2]]) {
    upright(u, back(u) + w, w, 1.35, w, arrow);
    for (const s of [0.35, 1.65]) post(u, back(u) + w * s, 1.35 + w);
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
  // The barrier that turns the lane in, marked where it stands square to whoever comes too fast.
  for (let u = gore.in.tip - 6; u < Math.min(gore.in.tip + 34, near - 10, told - 20); u += 10) {
    upright(u, edge(u) + 0.55, 0.45, 1.05, 0.9, side > 0 ? flipped(quarter(COL.arrows)) : quarter(COL.arrows));
    post(u, edge(u) + 0.55, 1.3);
  }
  for (const [u, o] of [[L.in, 0.2], [told, edge(told) + 0.75]]) {
    upright(u, o, 0.5, 1.45, 1, quarter(COL.limit));
    post(u, o, 2.4);
  }
  // The lights at the way out, on either side of the lane, and a marshal with a blue flag.
  const green = new THREE.MeshBasicMaterial({ color: 0, fog: false });
  const blue = new THREE.MeshBasicMaterial({ color: 0, fog: false });
  let flag: THREE.Mesh;
  let marshal: Pose;
  let wave: (out: boolean, time: number) => void;
  {
    const u = L.out - 2;
    const h = seam(u);
    const lamps = [new Soup(), new Soup()];
    for (const o of [edge(u) + 0.45, 0.2]) {
      const p = at(u, o, 0);
      P(I(u)).pole(p[0], p[1] - 0.4, p[2], 0.05, 2.7, STEEL, 0.4, 0.8, 6);
      P(I(u)).box(p[0], p[1] + 2.25, p[2], h, 0.2, 1.42, 0.52, DARK, 0.6, 0, false);
      // The end of the limit, on the same post.
      upright(u - 0.08, o, 0.48, 1.22, 0.96, quarter(COL.free));
      const lamp = (soup: Soup, y: number, color?: V3): void => {
        const q: V3[] = [];
        for (let k = 0; k < 13; k++) q.push([p[0] - Math.cos(h) * 0.13 + Math.sin(h) * Math.cos(k * 0.5236) * 0.17, p[1] + y + Math.sin(k * 0.5236) * 0.17, p[2] - Math.sin(h) * 0.13 - Math.cos(h) * Math.cos(k * 0.5236) * 0.17]);
        const c: V3 = [p[0] - Math.cos(h) * 0.13, p[1] + y, p[2] - Math.sin(h) * 0.13];
        for (let k = 0; k < 12; k += 2) soup.quad(c, q[k + 2], q[k + 1], q[k], color, 0.3);
      };
      // Red over green over blue; the red is only for a race that has been stopped.
      lamp(P(I(u)), 3.41, [0.035, 0.004, 0.004]);
      lamp(lamps[0], 2.95);
      lamp(lamps[1], 2.49);
    }
    lamps.forEach((soup, k) => site.add(soup.geometry(), [green, blue][k], false, false));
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
  const mark = (s0: number, s1: number, o0: number, o1: number, c: V3, up = 0.05): void => {
    const p: [V3, V3, V3, V3] = [at(s0, o0, up), at(s1, o0, up), at(s1, o1, up), at(s0, o1, up)];
    if (side > 0) p.reverse();
    P(I(s0)).quad(...p, c, 0.7);
  };
  /** A patch of paint on the road between two places along it and two offsets towards the pits, which follow it round a bend. */
  const lay = (u0: number, u1: number, d0: (u: number) => number, d1: (u: number) => number, c = PAINT): void => {
    for (let u = u0; u < u1 - 0.01; ) {
      const e = Math.min(u1, (I(u + 0.01) + 1) * DS);
      const p: [V3, V3, V3, V3] = [on(u, d0(u), 0.05), on(e, d0(e), 0.05), on(e, d1(e), 0.05), on(u, d1(u), 0.05)];
      // Face up, whichever way round they came.
      const up = (p[1][2] - p[0][2]) * (p[3][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[3][2] - p[0][2]);
      if (up < 0) p.reverse();
      P(I(u)).quad(...p, c, 0.7);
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
    let x = -([...word].reduce((sum, q) => sum + TALL[q][0] * WIDE, 0) + GAP * (word.length - 1)) / 2;
    for (const letter of word) {
      const [w, strokes] = TALL[letter];
      const from = x;
      // Left to right as it is driven at, which on the left is outwards.
      for (const [a, b, c, d] of strokes) lay(u + c * LETTERS, u + d * LETTERS, v => mid(v) + side * (from + a * WIDE), v => mid(v) + side * (from + b * WIDE));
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
        P(I(u)).quad(...p, PAINT, 0.7);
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
    const trim = new THREE.Color(team.second).toArray() as V3;
    const own = P(i);
    const h = seam(s);
    /** In the box's own metres: ahead, and beyond its middle towards the garage. */
    const spot = (x: number, z: number, up = 0): V3 => at(s + x, BOX + z, up);

    // The car's place: a frame, a line for the nose, a tick for each axle, and the team's colour to aim at.
    for (const z of [-1.55, 1.55]) mark(s - 3.1, s + 2.9, BOX + z - 0.05, BOX + z + 0.05, CHALK);
    mark(s + 2.78, s + 2.9, BOX - 1.5, BOX + 1.5, CHALK);
    for (const x of [1.42, -1.5]) for (const z of [-1.32, 1.32]) mark(s + x - 0.05, s + x + 0.05, BOX + z - 0.18, BOX + z + 0.18, YELLOW);
    mark(s + 3.05, s + 3.6, BOX - 1.5, BOX + 1.5, paint);
    mark(s + 3.6, s + 3.85, BOX - 1.5, BOX + 1.5, trim);
    // Chevrons coming out of the lane, so that the box can be found at speed.
    for (let q = 0; q < 3; q++) mark(s - 8 - q * 3.2, s - 6.6 - q * 3.2, BOX - 1.7 - q * 0.75, BOX - 1.45 - q * 0.75, paint);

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
    }
    boom(spot(-GANTRY.x, 3.3, 3.2), spot(GANTRY.x, 3.3, 3.2), 0.09, DARK);

    // Tyres in their blankets, on a rack; a cabinet of tools; the bottles; and a fire extinguisher.
    for (const [x, z0, n] of [[5.1, 2.7, 4], [-5.4, 2.7, 4]] as const) {
      const r = spot(x, z0 + 0.35);
      own.box(r[0], r[1], r[2], h, 1.9, 0.07, 0.95, DARK, 0.5, 0.5, false);
      for (let q = 0; q < n; q++) {
        const p = spot(x + (q % 2 ? 0.46 : -0.46), z0 + 0.35, 0.08 + Math.floor(q / 2) * 0.47);
        own.pole(p[0], p[1], p[2], 0.34, 0.45, x > 0 ? RUBBER : paint, x > 0 ? 0.85 : 0.75, 0, 18);
        own.lid(p[0], p[1] + 0.45, p[2], 0.34, x > 0 ? RUBBER : paint, 0.85, 18);
        own.lid(p[0], p[1] + 0.455, p[2], 0.17, [0.5, 0.5, 0.52], 0.35, 18);
        if (x < 0) own.pole(p[0], p[1] + 0.19, p[2], 0.345, 0.05, trim, 0.7, 0, 18);
      }
    }
    const cab = spot(3.4, 3.1);
    own.box(cab[0], cab[1] + 0.08, cab[2], h, 1.0, 0.95, 0.55, paint, 0.35, 0.1, false);
    for (let q = 0; q < 5; q++) {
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
  const [warn, dark] = [new THREE.Color(0.25, 0.9, 9), new THREE.Color(0.002, 0.004, 0.024)];
  let was: boolean | null = null;
  /** When the last of them had gone by: the hand takes a moment to come down. */
  let since = -1;
  const show = (coming: boolean, time: number): boolean => {
    const beat = Math.floor(time * 5) % 2;
    green.color.copy(coming ? dull : lit);
    blue.color.copy(coming && beat ? warn : dark);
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
      green.dispose();
      blue.dispose();
    }
  };
}
