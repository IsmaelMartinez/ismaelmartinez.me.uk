/**
 * The pit lane as it is seen: the slip roads off and on, their barriers and
 * signs, the pit wall, and a box for every team with its air lines, tyres and
 * tools. Everything stands where `pits.ts` says cars and crews go. The garages
 * behind it are `world.ts`'s, and the people at work are `crew.ts`'s.
 */
import * as THREE from 'three';
import type { Soup, V3 } from './build';
import { beside, type Chunks } from './build';
import type { Surfaces } from './materials';
import { painted } from './slim';
import { BOX, boxAt, LANE_HALF, laneOf, lanePath, MIDDLE, openAt, outerAt, PAVED, pitSide, pitWall } from '../pits';
import { TEAM_IDS, TEAMS } from '../teams';
import { DS, groundY, type Track } from '../track';

export interface PitSite {
  t: Track;
  mats: Surfaces;
  P(i: number): Soup;
  signs: Chunks;
  fence: Chunks;
  add(geo: THREE.BufferGeometry, m: THREE.Material, cast?: boolean, receive?: boolean): THREE.Mesh;
  strip(from: number, to: number, cols: number, at: (i: number, c: number) => { p: V3; road?: number[]; more?: number[]; pool?: number[] }): THREE.BufferGeometry;
  person(p: V3, a: number, suit: V3, trim: V3, hat: V3, holds?: number): void;
  heading(i: number): number;
  /** The garages' first and last samples. */
  from: number;
  to: number;
}

/** Over the boxes: where the crews' air lines hang from, in the box's own metres (ahead, up, towards the garage). */
export const GANTRY = { x: 1.46, y: 3.05, z: 1.1 } as const;

const STEEL: V3 = [0.42, 0.43, 0.45];
const DARK: V3 = [0.09, 0.09, 0.1];
const CHALK: V3 = [0.6, 0.6, 0.58];
const YELLOW: V3 = [0.72, 0.5, 0.02];
const RUBBER: V3 = [0.03, 0.03, 0.033];

/** Sheet of signs: 4 by 4 quarters, the lower half eight team names two to a row. */
const COL = { inRight: [0, 0, 2], inLeft: [2, 0, 2], limit: [0, 1, 1], free: [1, 1, 1], pits: [2, 1, 1], stripes: [3, 1, 1] } as const;
const quarter = ([x, y, w]: readonly [number, number, number]): number[] => [x / 4 + 0.003, y / 4 + 0.003, (x + w) / 4 - 0.003, (y + 1) / 4 - 0.003];
const nameUv = (k: number): number[] => [(k % 2) / 2 + 0.003, 0.5 + (k >> 1) / 8 + 0.003, (k % 2) / 2 + 0.497, 0.5 + ((k >> 1) + 1) / 8 - 0.003];

export function createPitSigns(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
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
  const tex = painted(new THREE.CanvasTexture(canvas));
  tex.flipY = false;
  return tex;
}

export function buildPitLane(site: PitSite): void {
  const { t, mats, P, signs, fence, person, heading } = site;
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

  // ---- the ground, and the road laid over it --------------------------------
  const first = Math.floor(L.off / DS) - 1;
  const last = Math.ceil(L.on / DS) + 1;
  const deep = (i: number): number => (i >= site.from && i <= site.to ? 25 : outerAt(t, i * DS) - pitWall(t, i * DS) + 0.6);
  for (let q = first; q < last; q += 32) {
    site.add(site.strip(q, Math.min(last, q + 32), 4, (i, c0) => {
      const c = side > 0 ? c0 : 3 - c0;
      return { p: beside(t, i, side, c === 0 ? -0.3 : c === 1 ? deep(i) * 0.5 : deep(i) + (c === 3 ? 0.5 : 0), c === 3 ? -2 : 0.012) };
    }), mats.ground);
    // A road like the circuit's, with its own painted edges. Where it leaves the circuit it is only as wide as what is off it.
    const N = [-1, -0.5, 0, 0.5, 1];
    site.add(site.strip(q, Math.min(last, q + 32), 5, (i, c0) => {
      const u = i * DS;
      const mid = lanePath(t, u);
      const d = Math.max(t.half - 0.04, mid + N[side > 0 ? c0 : 4 - c0] * LANE_HALF);
      const j = ((i % t.n) + t.n) % t.n;
      return {
        p: [t.x[j] - t.tz[j] * side * d, groundY(t, j * DS, side * d) + (d < t.half ? 0.002 : 0.034), t.z[j] + t.tx[j] * side * d],
        // Numbered from far away, so that no grid is painted on it.
        road: [u + 4000, side * (d - mid), 0, LANE_HALF], more: [0.35, 1], pool: [0, 0]
      };
    }), mats.road);
  }

  // ---- barriers ---------------------------------------------------------------
  const SHAPE: [number, number][] = [];
  for (const y of [0.18, 0.5, 0.82]) SHAPE.push([0.1, y - 0.15], [-0.02, y - 0.13], [-0.02, y - 0.05], [0.06, y], [-0.02, y + 0.05], [-0.02, y + 0.13], [0.1, y + 0.15]);
  const rail = (a: number, b: number, off: (u: number) => number, face = 1): void => {
    for (let u = a; u < b; u += 4) {
      const e = Math.min(b, u + 4);
      for (let k = 0; k < SHAPE.length - 1; k++) {
        const [p, q] = [SHAPE[k], SHAPE[k + 1]];
        P(I(u)).quad(at(u, off(u) + p[0] * face, p[1]), at(e, off(e) + p[0] * face, p[1]), at(e, off(e) + q[0] * face, q[1]), at(u, off(u) + q[0] * face, q[1]), STEEL, 0.42, 0.75);
      }
      const p = at(u, off(u) + 0.17 * face, -0.4);
      P(I(u)).box(p[0], p[1], p[2], seam(u), 0.12, 1.42, 0.12, [0.2, 0.2, 0.22], 0.5, 0.6);
    }
  };
  const edge = (u: number): number => outerAt(t, u) - pitWall(t, u);
  const shut = [site.from * DS - 1, site.to * DS + 1];
  let a = L.off;
  while (edge(a) < 0.3) a++;
  let b = L.on;
  while (edge(b) < 0.3) b--;
  rail(a, Math.max(a, shut[0]), edge);
  rail(Math.min(b, shut[1]), b, edge);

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
  let nose = Math.round(L.lane);
  while (openAt(t, nose)) nose++;
  while (!openAt(t, nose - 1)) nose--;
  for (let row = 0; row < 4; row++) for (let k = 0; k < 2; k++) for (let high = 0; high < 3; high++) {
    const p = at(nose - 0.6 - row * 0.68, 0.2 + (k - 0.5) * 0.7, high * 0.34);
    P(I(nose)).pole(p[0], p[1], p[2], 0.33, 0.33, high === 1 ? (row % 2 ? CHALK : [0.6, 0.05, 0.04]) : RUBBER, 0.85, 0, 10);
    if (high === 2) P(I(nose)).lid(p[0], p[1] + 0.33, p[2], 0.33, RUBBER, 0.85, 10);
  }
  upright(nose - 3.1, 0.2, 0.7, 0, 1.05, quarter(COL.stripes));
  upright(nose - 3.14, 0.2, 0.45, 1.15, 0.9, quarter(COL.pits));
  // Cones along the edge of the slip road, on the grass between it and the circuit.
  for (let u = L.off + (L.lane - L.off) * 0.42; u < nose - 5; u += 6) {
    const o = lanePath(t, u) - LANE_HALF - 0.45 - pitWall(t, u);
    if (lanePath(t, u) - LANE_HALF - 0.45 < t.half + 0.9) continue;
    const d = lanePath(t, u) - LANE_HALF - 0.45;
    const p = at(u, o, 0);
    const y = groundY(t, (u + t.length) % t.length, side * d);
    P(I(u)).pole(p[0], y, p[2], 0.17, 0.55, [0.85, 0.16, 0.02], 0.6, 0, 8, 0.03);
    P(I(u)).pole(p[0], y + 0.24, p[2], 0.115, 0.12, CHALK, 0.6, 0, 8, 0.09);
    P(I(u)).box(p[0], y, p[2], seam(u), 0.36, 0.04, 0.36, RUBBER, 0.8);
  }

  // ---- signs --------------------------------------------------------------------
  const post = (u: number, o: number, high: number): void => {
    const p = at(u, o, -0.4);
    P(I(u)).pole(p[0] + Math.cos(seam(u)) * 0.06, p[1], p[2] + Math.sin(seam(u)) * 0.06, 0.05, high + 0.4, STEEL, 0.4, 0.8, 6);
  };
  /** Behind the circuit's own wall while there is one, and the slip road's after that. */
  const back = (u: number): number => Math.max(0, edge(u)) + 0.7;
  for (const [ahead, w] of [[70, 1.5], [6, 2.1]]) {
    const u = L.off - ahead;
    upright(u, back(u) + w, w, 1.35, w, quarter(side > 0 ? COL.inRight : COL.inLeft));
    for (const s of [0.35, 1.65]) post(u, back(u) + w * s, 1.35 + w);
  }
  for (const o of [edge(L.in) + 0.75, 0.2]) {
    upright(L.in, o, 0.5, 1.45, 1, quarter(COL.limit));
    post(L.in, o, 2.4);
    upright(L.out, o, 0.5, 1.45, 1, quarter(COL.free));
    post(L.out, o, 2.4);
  }
  // The light at the way out, which is green for as long as there is a race.
  {
    const p = at(L.out - 2, edge(L.out) + 0.5, 0);
    P(I(L.out)).pole(p[0], p[1], p[2], 0.05, 2.2, STEEL, 0.4, 0.8, 6);
    const h = seam(L.out);
    P(I(L.out)).box(p[0], p[1] + 2.2, p[2], h, 0.24, 0.85, 0.36, DARK, 0.6);
    for (const [y, c] of [[2.72, [0.06, 0.005, 0.005]], [2.3, [0.1, 5, 0.9]]] as [number, V3][]) P(I(L.out)).box(p[0] - Math.cos(h) * 0.13, p[1] + y, p[2] - Math.sin(h) * 0.13, h, 0.03, 0.24, 0.24, c, 0.4, c[1] > 1 ? 2 : 0);
  }

  // ---- paint --------------------------------------------------------------------
  const mark = (s0: number, s1: number, o0: number, o1: number, c: V3, up = 0.05): void => {
    const p: [V3, V3, V3, V3] = [at(s0, o0, up), at(s1, o0, up), at(s1, o1, up), at(s0, o1, up)];
    if (side > 0) p.reverse();
    P(I(s0)).quad(...p, c, 0.7);
  };
  for (const u of [L.in, L.out]) for (const [d, w] of [[0, 0.35], [0.7, 0.12]]) mark(u + d, u + d + w, MIDDLE - LANE_HALF + 0.3, MIDDLE + LANE_HALF - 0.3, u < 0 ? CHALK : [0.1, 0.42, 0.14]);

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
    // Two who watch from the door.
    const sum = paint[0] + paint[1] + paint[2];
    const kit: V3 = sum > 2.2 ? [0.62, 0.62, 0.6] : [Math.max(0.03, paint[0]), Math.max(0.03, paint[1]), Math.max(0.03, paint[2])];
    [6.7, -7].forEach((x, q) => person(spot(x, 3, 0.02), h - side * 1.57 + (q ? 0.5 : -0.4), kit, trim, trim));

    // The timing stand on the wall: screens, a roof in the colours, and somebody reading them.
    const w = at(s + 2, 0.78, 0);
    own.box(w[0], w[1] + 0.92, w[2], h, 2.6, 0.06, 0.55, DARK, 0.4, 0.3, false);
    for (const x of [-0.8, 0, 0.8]) {
      const p = at(s + 2 + x, 0.6, 1.0);
      own.box(p[0], p[1], p[2], h, 0.62, 0.42, 0.1, DARK, 0.5);
      const g = at(s + 2 + x, 0.66, 1.05);
      own.box(g[0], g[1], g[2], h, 0.54, 0.32, 0.01, [0.12, 0.5, 0.75], 0.4, 2, false);
    }
    own.box(w[0], w[1] + 2.42, w[2], h, 3, 0.1, 1.1, sum > 2.2 ? [0.62, 0.62, 0.6] : paint, 0.5, 0, false);
    for (const x of [-1.4, 1.4]) {
      const p = at(s + 2 + x, 0.5, 0);
      own.pole(p[0], p[1], p[2], 0.04, 2.45, STEEL, 0.4, 0.8, 6);
    }
  });
}
