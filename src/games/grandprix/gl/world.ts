/**
 * Builds a circuit: road, kerbs, run-off, barriers, stands, trees, buildings
 * and the land it all sits on, from nothing but the pure `Track`. Everything
 * is placed by a seeded roll, so a circuit is the same place on every visit.
 */
import * as THREE from 'three';
import type { Assets } from './assets';
import type { SkyRig } from './sky';
import { Chunks, CHUNK, FRONT, Lamps, Soup, beside, joined, plinth, frontage, sweep, wall as front, type Finish, type V3 } from './build';
import { railing, RAIL_OUT, stacked, stackShape, type Stack } from './barriers';
import { createTroupe } from './figure';
import { lookOf } from './looks';
import { BAY, bayAt, buildShell, garagesAt, glowOf } from './garage';
import { buildHouse, HOUSES } from './house';
import { buildPaddock, type Mate } from './paddock';
import { fly, homeOf, nothingYet, torches } from './aloft';
import { buildings, countryside, waters, type Site } from './around';
import { landmarks } from './landmarks';
import { aboard, balconies, banks, mounds, raised, yard, type Front } from './onlookers';
import { covered, erect, facing, hangUp, houseOf, section, seenBehind, terraces, type Hoarding } from './stands';
import { fallOf, pavement, shops } from './street';
import { COVER, CROWDED, builtUp, coverTint, inside as within, type Land } from './land';
import { createBoards, flatUv, hoardingUv, signUv, stripUv, HOARDINGS, STRIPS, STRIP_START } from './boards';
import { createGrove, type GroveQuality, type Planted } from './trees';
import { createSurfaces, type GroundMap, type Surfaces } from './materials';
import { hash01 } from '../../engine/canvas';
import { clamp, seededRng } from '../../engine/math';
import { BELT, DS, KERB_WIDTH, gapTo, groundY, locate, noise2, surfaceAt, wrap, type Place, type Track } from '../track';
import { BASE, speedProfile } from '../car';
import { createMarshals, type Marshals } from '../flags';
import { BALD, CASTS, postsOf, rubberOf, TRACKSIDE, wornBeside } from '../trackside';
import { beam, buildPost, cone, crane, createCloths, crewOf, photographers, tender, type Post } from './posts';
import { createWear, GONE, wearOf } from './marks';
import { seatsOf } from './mood';
import type { CircuitDef, Planting, TreeKind } from '../circuits';
import { TEAM_IDS, TEAMS, type TeamId } from '../teams';
import { boxAt, fromLine, laneEdge, laneOf, LANE_HALF, lanePath, outerAt, PAVED, pitSide, pitWall } from '../pits';
import { quay, yacht } from './harbour';
import { enough, painted, sender, settled } from './slim';
import { createSward } from './sward';
import { parkings, visitors } from './visitors';
import { hillAir, ridges } from './skyline';
import { buildWayside, waysides } from './wayside';
import { buildTunnel } from './tunnel';
import { buildPitLane, createPitSigns, edgeLine, screened, facesAt, facingBoard, ownRail, type WayOut } from './pitlane';
import { squash } from './squash';
import { createWatch, leaveOut, type Lists, type Thing } from './sights';

export interface World {
  scene: THREE.Group;
  surfaces: Surfaces;
  /** Settled once every sheet painted for it at load is where it is to stay: nothing is shown before. */
  laid: Promise<unknown>;
  map: GroundMap;
  /** Start lights: how many of the five columns are lit. */
  lights(count: number): void;
  /** The lights at the end of the pit lane: green, unless somebody is coming by on the circuit. */
  pitExit(coming: boolean): void;
  /** Told every frame how the cars are getting on, they show the flags it calls for. */
  readonly marshals: Marshals;
  readonly posts: readonly Post[];
  /** `lens` is how much longer than the usual one the lens is, `centre` where the shadow map looks. */
  /** Whether there are branches within reach of a place. */
  leafy(x: number, z: number): boolean;
  update(time: number, camera: THREE.Camera, lens: number, centre: THREE.Vector3, detail?: number, pixels?: number): void;
  /** What stands still and can be left out where it cannot be seen, and what each is known by. */
  readonly still: { mesh: THREE.Mesh; thing: Thing }[];
  /** Goes by these lists of what can be seen from where from now on, or draws everything. False if they are of some other circuit. */
  look(lists: Lists | null): boolean;
  /** Puts what was left out by them in the way of the sun, for as long as its shadows are being drawn, and takes it out again. */
  cast(now: boolean): void;
  /** Leaves out what is too small, too thin or too far off to be made out in a mirror a few dozen dots high, `sharp` dots to a metre seen from a metre away. Null puts it back. */
  small(from: THREE.Vector3 | null, sharp?: number, half?: number): void;
  /** The level of the nearest water in front of the camera, if any is near enough to show what stands on its far bank. */
  pond(eye: THREE.PerspectiveCamera): number | null;
  dispose(): void;
}

/** The least of a list, or with `way` -1 the greatest, turned over. */
function least(a: Float32Array, way = 1): number {
  let m = Infinity;
  for (let i = 0; i < a.length; i++) m = Math.min(m, a[i] * way);
  return m;
}

/** For every point of the land, how far the road is (400 where it is out of reach) and which sample of it is the nearest, laid outward from the road. */
function nearRoad(t: Track, x0: number, z0: number, nx: number, nz: number): [Float32Array, Int32Array] {
  const near = new Float32Array(nx * nz).fill(1e9);
  const who = new Int32Array(nx * nz).fill(-1);
  const reach = 34;
  for (let i = 0; i < t.n; i += 2) {
    const ci = Math.round((t.x[i] - x0) / GRID);
    const cj = Math.round((t.z[i] - z0) / GRID);
    for (let b = Math.max(0, cj - reach); b <= Math.min(nz - 1, cj + reach); b++) {
      for (let a = Math.max(0, ci - reach); a <= Math.min(nx - 1, ci + reach); a++) {
        const q = (x0 + a * GRID - t.x[i]) ** 2 + (z0 + b * GRID - t.z[i]) ** 2;
        const k = b * nx + a;
        if (q < near[k]) {
          near[k] = q;
          who[k] = i;
        }
      }
    }
  }
  for (let k = 0; k < near.length; k++) near[k] = near[k] > 1e8 ? 400 : Math.sqrt(near[k]);
  return [near, who];
}

/** One square of the land between points `a0`, `b0` and `a1`, `b1` of the fine step, with every `step`th of them, and at step 1 the same again by every other point (`far` numbers after the first `all`). */
function patch(
  drawn: Float32Array, ground: Float32Array, fx: number, fz: number, a0: number, b0: number, a1: number, b1: number, step: number, x0: number, z0: number
): { geo: THREE.BufferGeometry; all: number; far: number } {
  const w = (a1 - a0) / step + 1;
  const d = (b1 - b0) / step + 1;
  const pos = new Float32Array(w * d * 3);
  const nor = new Int16Array(w * d * 4);
  for (let b = b0, k = 0; b <= b1; b += step) {
    for (let a = a0; a <= a1; a += step, k++) {
      pos[k * 3] = x0 + (a * GRID) / 2;
      pos[k * 3 + 1] = drawn[b * fx + a] - 0.04;
      pos[k * 3 + 2] = z0 + (b * GRID) / 2;
      // The slope is taken over a wider patch than one square, so that a bank is lit as a bank and not as folded paper.
      let sx = 0;
      let sz = 0;
      for (let q = -2; q <= 2; q++) {
        for (let r = 1; r <= 3; r++) {
          const m = ((3 - Math.abs(q)) * r) / 252;
          const row = clamp(b + q, 0, fz - 1) * fx;
          const col = clamp(a + q, 0, fx - 1);
          sx += m * (ground[row + Math.max(0, a - r)] - ground[row + Math.min(fx - 1, a + r)]);
          sz += m * (ground[Math.max(0, b - r) * fx + col] - ground[Math.min(fz - 1, b + r) * fx + col]);
        }
      }
      const l = 32767 / Math.sqrt(sx * sx + (GRID * GRID) / 4 + sz * sz);
      nor[k * 4] = Math.round(sx * l);
      nor[k * 4 + 1] = Math.round((GRID / 2) * l);
      nor[k * 4 + 2] = Math.round(sz * l);
    }
  }
  const count = (by: number): number => Math.ceil((w - 1) / by) * Math.ceil((d - 1) / by) * 6;
  const all = count(1);
  const far = step === 1 ? count(2) : 0;
  const index = new Uint16Array(all + far);
  let at = 0;
  for (const by of step === 1 ? [1, 2] : [1]) {
    for (let b = 0; b < d - 1; b += by) {
      for (let a = 0; a < w - 1; a += by) {
        const p = b * w + a;
        index[at] = p;
        index[at + 1] = index[at + 4] = p + w * by;
        index[at + 2] = index[at + 3] = p + by;
        index[at + 5] = p + w * by + by;
        at += 6;
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.setDrawRange(0, all);
  return { geo, all, far };
}

/** How tall each tree grows, in metres, and its crown's radius as a share of that. */
const SIZE: Record<TreeKind | 'shrub', { h: [number, number]; r: number }> = {
  oak: { h: [14, 20], r: 0.45 },
  maple: { h: [11, 17], r: 0.38 },
  beech: { h: [18, 26], r: 0.27 },
  birch: { h: [12, 18], r: 0.21 },
  poplar: { h: [17, 27], r: 0.11 },
  willow: { h: [10, 15], r: 0.46 },
  umbrella: { h: [11, 18], r: 0.4 },
  cypress: { h: [9, 17], r: 0.1 },
  holm: { h: [7, 12], r: 0.44 },
  olive: { h: [5, 8], r: 0.42 },
  gum: { h: [16, 28], r: 0.28 },
  thorn: { h: [8, 13], r: 0.46 },
  canopy: { h: [14, 21], r: 0.46 },
  parana: { h: [16, 24], r: 0.31 },
  bloom: { h: [8, 13], r: 0.44 },
  sugi: { h: [19, 30], r: 0.16 },
  fir: { h: [16, 27], r: 0.2 },
  pine: { h: [14, 23], r: 0.25 },
  palm: { h: [8, 13], r: 0.24 },
  shrub: { h: [1.3, 2.8], r: 0.45 }
};

const CONCRETE: Finish = { color: [0.46, 0.45, 0.43], rough: 0.9 };
const STEEL: Finish = { color: [0.36, 0.375, 0.39], rough: 0.46, metal: 0.72 };
const STEEL_DARK: Finish = { color: [0.24, 0.25, 0.27], rough: 0.5, metal: 0.7 };
/** What the teams' lorries are painted. */
const LIVERIES: V3[] = [[0.7, 0.7, 0.68], [0.5, 0.04, 0.03], [0.06, 0.13, 0.36], [0.62, 0.45, 0.05], [0.05, 0.05, 0.06], [0.05, 0.26, 0.14]];
const WHITE: Finish = { color: [0.72, 0.72, 0.7], rough: 0.6 };
const GLASS: Finish = { color: [0.03, 0.045, 0.06], rough: 0.08, metal: 0.4 };

const GRID = 10;
const MARGIN = 420;
/** Metres of water to a shape. */
const BERTH = 160;

/** `breathe` lets the page draw, and hear a key, between one stretch of the work and the next. Should it fail, nobody wants the circuit any more: what there is of it goes, and so does its failure to whoever asked. */
export async function createWorld(t: Track, assets: Assets, mapped: Land, sky: SkyRig, quality: { sheet: number; trees: number; sward: number; speck: number; sight: number; shadow: number; lite: boolean } & GroveQuality, renderer: THREE.WebGLRenderer, mine?: TeamId, rest: () => Promise<void> = async () => {}): Promise<World> {
  /** What there is to let go of so far. */
  let release = (): void => {};
  const breathe = (): Promise<void> => rest().catch((why: unknown) => {
    release();
    throw why;
  });
  const { def, n, half } = t;
  const land: Land = { ...mapped, terraces: mapped.terraces.map(s => facing(t, s)) };
  const pits = pitSide(t);
  const L = laneOf(t);
  /** Beside the pits or one of their slip roads. */
  const byPits = (i: number): boolean => {
    const u = fromLine(t, wrap(i, n) * DS);
    return u > L.open && u < L.shut;
  };
  const scene = new THREE.Group();
  const rng = seededRng(def.name.length * 7919 + n);
  const roll = (a: number, b: number): number => a + (b - a) * rng();

  // ---- the land -----------------------------------------------------------
  const x0 = least(t.x) - MARGIN;
  const z0 = least(t.z) - MARGIN;
  const x1 = -least(t.x, -1);
  const z1 = -least(t.z, -1);
  const nx = Math.ceil((x1 + MARGIN - x0) / GRID) + 1;
  const nz = Math.ceil((z1 + MARGIN - z0) / GRID) + 1;
  // Distance to the road and the nearest sample, splatted outward from it.
  const [near, who] = nearRoad(t, x0, z0, nx, nz);

  const wet = (x: number, z: number): boolean => land.coverAt(x, z) === COVER.water;

  /** The share of the ground round a place that is under water. */
  const bankAt = (x: number, z: number): number => {
    let under = 0;
    for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) under += Number(wet(x + q * 7, z + r * 7));
    return under / 9;
  };

  const h = new Float32Array(nx * nz);
  const drop = new Float32Array(nx * nz);
  /** Everybody who is not in the crowd: engineers, marshals, photographers. */
  const people: Mate[] = [];
  /** Somebody behind a camera, both hands up at it. */
  const filming = (p: V3, a: number): void => {
    const hand = (side: number): V3 => [p[0] + Math.cos(a) * 0.3 - Math.sin(a) * side, p[1] + 1.36, p[2] + Math.sin(a) * 0.3 + Math.cos(a) * side];
    const pose = { x: p[0], y: p[1], z: p[2], a, hip: 0.897, lean: 0.124, step: people.length, run: 0, left: hand(-0.07), right: hand(0.07) };
    people.push({ pose, suit: [0.05, 0.07, 0.12], trim: [0.4, 0.4, 0.4], hat: [0.5, 0.5, 0.48], team: null, look: lookOf(null, people.length, 'marshal') });
  };
  // By the row, here and below: a function that is called again and again is made fast, and the one great one this is in is not, and leaves every number it works out behind it as litter.
  const raise = (b: number): void => {
    for (let a = 0; a < nx; a++) {
      const k = b * nx + a;
      const x = x0 + a * GRID;
      const z = z0 + b * GRID;
      let y = t.heightAt(x, z, land.heightAt(x, z));
      const past = who[k] < 0 ? 99 : near[k] - Math.max(t.wallL[who[k]], t.wallR[who[k]]);
      if (land.sea !== null) y = Math.max(y, land.sea + 1.2);
      if (def.street ? past > 6 && wet(x, z) : past > 0) {
        const level = land.waterAt(clamp(Math.round((x - land.x0) / land.step), 0, land.nx - 1), clamp(Math.round((z - land.z0) / land.step), 0, land.nz - 1));
        // The bank goes down as the water comes nearer and the barrier falls behind, or each square of the map is a step of its own.
        const deep = def.street ? 1 : level === null ? 0 : bankAt(x, z) * clamp((past - 1) / 9, 0, 1);
        const under = Math.min(y, level ?? y) - 2.2;
        if (deep > 0) y = wet(x, z) ? y + (under - y) * Math.min(1, deep * 1.7) : Math.max(y + (under - y) * deep, Math.min(y, (level ?? y) + 0.2));
      }
      h[k] = y;
      if (who[k] >= 0 && near[k] < 60) {
        const i = who[k];
        const side = -(x - t.x[i]) * t.tz[i] + (z - t.z[i]) * t.tx[i];
        const wall = side < 0 ? t.wallL[i] : t.wallR[i];
        // Under the road and its verges the land steps down out of sight.
        if (near[k] < wall + GRID * 0.75) drop[k] = near[k] < wall ? 2.2 : 0.7;
        const at = fromLine(t, i * DS);
        if (side * pits > 0 && at > L.open - 8 && at < L.shut + 8 && near[k] < Math.max(outerAt(t, at), at > -180 && at < 118 ? wall + 25 : 0) + GRID * 0.7) drop[k] = Math.max(drop[k], 0.8);
      }
    }
  };
  for (let b = 0; b < nz; b++) raise(b);
  /** How far a place is behind the barriers of the nearest piece of road. */
  const behind = (x: number, z: number): number => {
    const u = clamp((x - x0) / GRID, 0, nx - 1.001);
    const v = clamp((z - z0) / GRID, 0, nz - 1.001);
    const k = Math.floor(v) * nx + Math.floor(u);
    const p = u % 1;
    const q = v % 1;
    const i = who[Math.round(v) * nx + Math.round(u)];
    return i < 0 ? 99 : (near[k] * (1 - p) + near[k + 1] * p) * (1 - q) + (near[k + nx] * (1 - p) + near[k + nx + 1] * p) * q - Math.max(t.wallL[i], t.wallR[i]);
  };
  const levelAt = (x: number, z: number): number | null => land.waterAt(clamp(Math.round((x - land.x0) / land.step), 0, land.nx - 1), clamp(Math.round((z - land.z0) / land.step), 0, land.nz - 1)) ?? land.sea;
  // Where two pieces of road at different heights share the ground between them it would fold like a tent: let it settle into a slope.
  {
    const still = new Uint8Array(nx * nz);
    const settle = (b: number): void => {
      for (let k = b * nx; k < (b + 1) * nx; k++) still[k] = who[k] < 0 || near[k] - Math.max(t.wallL[who[k]], t.wallR[who[k]]) < GRID * 1.1 || wet(x0 + (k - b * nx) * GRID, z0 + b * GRID) ? 1 : 0;
    };
    for (let b = 0; b < nz; b++) settle(b);
    const was = new Float32Array(h.length);
    const ease = (b: number): void => {
      for (let a = 1; a < nx - 1; a++) {
        const k = b * nx + a;
        if (still[k]) continue;
        const mean = (was[k - 1] + was[k + 1] + was[k - nx] + was[k + nx]) / 4;
        h[k] += (mean - was[k]) * 0.6 * clamp(1.6 - near[k] / 110, 0, 1);
      }
    };
    for (let round = 0; round < 6; round++) {
      was.set(h);
      for (let b = 1; b < nz - 1; b++) ease(b);
    }
  }
  // A town meets its water at a quay (`harbour.ts`), so the ground itself stops short of the edge.
  if (def.street) {
    const was = h.slice();
    for (let b = 1; b < nz - 1; b++) for (let a = 1; a < nx - 1; a++) {
      const k = b * nx + a;
      const [x, z] = [x0 + a * GRID, z0 + b * GRID];
      if (wet(x, z) || behind(x, z) < 6) continue;
      const by = [k - 1, k + 1, k - nx, k + nx, k - nx - 1, k - nx + 1, k + nx - 1, k + nx + 1].some(q => wet(x0 + (q % nx) * GRID, z0 + Math.floor(q / nx) * GRID) && behind(x0 + (q % nx) * GRID, z0 + Math.floor(q / nx) * GRID) > 6);
      const sea = levelAt(x, z);
      if (by && sea !== null && was[k] < sea + 5) h[k] = sea - 2;
    }
  }
  // Drawn at half the step it is worked out on, and bent rather than folded between one point and the next.
  const fx = nx * 2 - 1;
  const fz = nz * 2 - 1;
  let fine: Float32Array | null = null;
  const landAt = (x: number, z: number): number => {
    const f = fine ? 2 : 1;
    const w = fine ? fx : nx;
    const from = fine ?? h;
    const u = clamp(((x - x0) / GRID) * f, 0, w - 1.001);
    const v = clamp(((z - z0) / GRID) * f, 0, (fine ? fz : nz) - 1.001);
    const a = Math.floor(u);
    const b = Math.floor(v);
    const p = (q: number, r: number): number => from[r * w + q];
    const y0 = p(a, b) + (p(a + 1, b) - p(a, b)) * (u - a);
    const y1 = p(a, b + 1) + (p(a + 1, b + 1) - p(a, b + 1)) * (u - a);
    return y0 + (y1 - y0) * (v - b);
  };
  const cellOf = (x: number, z: number): number => {
    const a = Math.round((x - x0) / GRID);
    const b = Math.round((z - z0) / GRID);
    return a < 0 || b < 0 || a >= nx || b >= nz ? -1 : b * nx + a;
  };

  // And banks are thrown up beside the corners of a flat circuit, for whoever has no seat.
  for (const m of mounds(t, land)) for (let k = 0; k < h.length; k++) {
    const i = who[k];
    if (i < 0 || near[k] > 80) continue;
    const [x, z] = [x0 + (k % nx) * GRID - t.x[i], z0 + Math.floor(k / nx) * GRID - t.z[i]];
    if ((z * t.tx[i] - x * t.tz[i]) * m.side > 0) h[k] += raised(m, n, i, near[k] - (m.side < 0 ? t.wallL[i] : t.wallR[i]));
  }
  // A stand cut into a hillside: the ground is dug out from under its seats before any of it is drawn.
  {
    const dug = new Map<number, number>();
    for (const { front, back } of land.terraces) {
      for (let q = 0; q < front.length - 1; q++) for (let e = 0; e < 1; e += 0.25) {
        const lerp = (l: [number, number][] | number[][], c: number): number => l[q][c] + (l[q + 1][c] - l[q][c]) * e;
        const a = [lerp(front, 0), lerp(front, 1)];
        const b = [lerp(back, 0), lerp(back, 1)];
        const deep = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const foot = landAt(a[0], a[1]);
        for (let m = 0; m <= deep + GRID * 1.2; m += GRID * 0.5) {
          const [x, z] = [a[0] + ((b[0] - a[0]) * m) / deep, a[1] + ((b[1] - a[1]) * m) / deep];
          const most = foot + 0.6 + Math.min(m * 0.42, deep * 0.42, 11);
          for (const [p, r] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            const k = (Math.floor((z - z0) / GRID) + r) * nx + Math.floor((x - x0) / GRID) + p;
            if (cellOf(x, z) < 0 || k < 0 || k >= h.length || who[k] < 0 || near[k] < Math.max(t.wallL[who[k]], t.wallR[who[k]]) + 1) continue;
            dug.set(k, Math.min(dug.get(k) ?? Infinity, most));
          }
        }
      }
    }
    for (const [k, y] of dug) h[k] = Math.min(h[k], y);
  }

  const BLOCK = 48;
  /** Whether a square of the land is near enough to the road to be drawn finely. */
  const fineBlock = new Uint8Array(Math.ceil((nx - 1) / BLOCK) * Math.ceil((nz - 1) / BLOCK));
  const blockOf = (a: number, b: number): number => Math.floor(b / BLOCK) * Math.ceil((nx - 1) / BLOCK) + Math.floor(a / BLOCK);
  const refine = (b: number): void => {
    for (let a = 0; a < nx - 1; a++) if (near[b * nx + a] < 90) fineBlock[blockOf(a, b)] = 1;
  };
  for (let b = 0; b < nz - 1; b++) refine(b);
  /** The ground as it is drawn: at the fine step, sunk where the road and its verges lie over it. */
  const drawn = new Float32Array(fx * fz);
  {
    const out = new Float32Array(fx * fz);
    /** How far a point may leave the straight line between its neighbours: not at all beside the road, or it would come up through the verge. */
    const free = (k: number): number => (who[k] < 0 ? 1 : clamp((near[k] - Math.max(t.wallL[who[k]], t.wallR[who[k]]) - 4) / 14, 0, 1));
    const along = (k: number, d: number, first: boolean, last: boolean): number => {
      const mean = (h[k] + h[k + d]) / 2;
      return first || last ? mean : mean + ((h[k] + h[k + d] - h[k - d] - h[k + 2 * d]) / 16) * Math.min(free(k), free(k + d));
    };
    const bend = (b: number): void => {
      for (let a = 0; a < fx; a++) {
        const p = a >> 1;
        const q = b >> 1;
        const k = q * nx + p;
        const at = b * fx + a;
        if (!(a & 1) && !(b & 1)) {
          out[at] = h[k];
          drawn[at] = h[k] - drop[k];
          continue;
        }
        // Where a fine square meets a coarse one its edge is as straight as the other's.
        const edge = (a & 1 ? q % BLOCK === 0 && q > 0 && q < nz - 1 : false) || (b & 1 ? p % BLOCK === 0 && p > 0 && p < nx - 1 : false);
        const loose = fineBlock[blockOf(Math.min(p, nx - 2), Math.min(q, nz - 2))] && !((!(a & 1) || !(b & 1)) && edge);
        let y: number;
        let sunk: number;
        if (a & 1 && b & 1) {
          // The middle of a square lies on the fold its two triangles share, and is bent along both.
          y = (h[k + 1] + h[k + nx]) / 2;
          if (loose) {
            const l = along(k, nx, q === 0, q >= nz - 2) + along(k + 1, nx, q === 0, q >= nz - 2) + along(k, 1, p === 0, p >= nx - 2) + along(k + nx, 1, p === 0, p >= nx - 2);
            const c = (l - (h[k] + h[k + 1] + h[k + nx] + h[k + nx + 1]) / 2) / 2;
            y += (c - y) * Math.min(free(k), free(k + 1), free(k + nx), free(k + nx + 1));
          }
          sunk = (drop[k + 1] + drop[k + nx]) / 2;
        } else {
          const d = a & 1 ? 1 : nx;
          const first = (a & 1 ? p : q) === 0;
          const last = a & 1 ? p >= nx - 2 : q >= nz - 2;
          y = loose ? along(k, d, first, last) : (h[k] + h[k + d]) / 2;
          sunk = (drop[k] + drop[k + d]) / 2;
        }
        out[at] = y;
        drawn[at] = y - sunk;
      }
    };
    for (let b = 0; b < fz; b++) bend(b);
    // Two roads close together at different heights: the ground belongs to the lower one as far as its own barrier.
    const F = GRID / 2;
    const lower = (i: number): void => {
      const wide = Math.max(t.wallL[i], t.wallR[i]) + F * 1.45;
      for (let b = Math.max(0, Math.ceil((t.z[i] - wide - z0) / F)); b <= Math.min(fz - 1, (t.z[i] + wide - z0) / F); b++) {
        for (let a = Math.max(0, Math.ceil((t.x[i] - wide - x0) / F)); a <= Math.min(fx - 1, (t.x[i] + wide - x0) / F); a++) {
          const owner = who[(b >> 1) * nx + (a >> 1)];
          if (owner < 0 || Math.abs(gapTo(owner, i, n)) * DS < 60 || (t.bridge && Math.abs(gapTo(i, t.bridge.over, n)) * DS < 60)) continue;
          const [dx, dz] = [x0 + a * F - t.x[i], z0 + b * F - t.z[i]];
          const d = dz * t.tx[i] - dx * t.tz[i];
          if (Math.abs(dx * t.tx[i] + dz * t.tz[i]) > DS || Math.abs(d) > (d < 0 ? t.wallL[i] : t.wallR[i]) + F * 1.45) continue;
          const most = t.y[i] - clamp(d, -t.half, t.half) * t.bank[i] - 0.5;
          const at = b * fx + a;
          drawn[at] = Math.min(drawn[at], most);
          out[at] = Math.min(out[at], most + 0.4);
        }
      }
    };
    for (let i = 0; i < n; i++) lower(i);
    fine = out;
  }

  await breathe();
  // ---- the sheet: gravel, tarmac, sunlight ----------------------------------
  const size = quality.sheet;
  const wide = Math.max((nx - 1) * GRID, (nz - 1) * GRID);
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = size;
  // A page keeps the memory of a canvas for as long as it has a size.
  release = () => void (sheet.width = sheet.height = 0);
  const g = sheet.getContext('2d')!;
  const px = size / wide;
  g.fillStyle = 'rgb(0,0,255)';
  g.fillRect(0, 0, size, size);
  g.setTransform(px, 0, 0, px, -x0 * px, -z0 * px);
  const shadeRun = def.wet ? 0 : Math.min(3.2, Math.sqrt(1 - sky.sun.y ** 2) / sky.sun.y);
  const shx = -Math.cos(def.sun) * shadeRun;
  const shz = -Math.sin(def.sun) * shadeRun;
  const poly = (p: number[][]): void => {
    g.beginPath();
    p.forEach(([a, b], k) => (k ? g.lineTo(a, b) : g.moveTo(a, b)));
    g.closePath();
    g.fill();
  };
  /** The shadow of a block with this footprint and height. */
  const shade = (foot: number[][], high: number): void => {
    if (!shadeRun) return;
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = 'rgb(255,255,26)';
    const top = foot.map(([a, b]) => [a + shx * high, b + shz * high]);
    g.beginPath();
    foot.forEach((p, k) => {
      const q = (k + 1) % foot.length;
      const quad = [p, foot[q], top[q], top[k]];
      // All one path, wound the same way, so overlaps do not darken twice.
      const area = quad.reduce((s, [a, b], m) => s + a * quad[(m + 1) % 4][1] - quad[(m + 1) % 4][0] * b, 0);
      if (area < 0) quad.reverse();
      quad.forEach(([a, b], m) => (m ? g.lineTo(a, b) : g.moveTo(a, b)));
      g.closePath();
    });
    g.fill('nonzero');
  };
  /** How steeply the ground lies, taken over 16 m. */
  const tiltAt = (x: number, z: number): number => {
    const at = cellOf(x, z) < 0 ? land.heightAt : landAt;
    return Math.hypot(at(x + 8, z) - at(x - 8, z), at(x, z + 8) - at(x, z - 8)) / 16;
  };
  const flat = (i: number, side: number, out: number): number[] => {
    const j = wrap(i, n);
    return [t.x[j] - t.tz[j] * side * out, t.z[j] + t.tx[j] * side * out];
  };

  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (const { wide, line } of land.roads) {
    // The map gives every track nine metres, and a kart track or a skid pan so wide is one grey blot on its hill.
    const w = wide === 9 && line.reduce((q, p, k) => q + (k ? Math.hypot(p[0] - line[k - 1][0], p[1] - line[k - 1][1]) : 0), 0) < 500 ? 5 : wide;
    // A railway is two lines of gravel; everything else is tarmac.
    g.strokeStyle = w < 0 ? 'rgb(255,0,255)' : 'rgb(0,255,255)';
    g.lineWidth = Math.max(Math.abs(w), 1.5 / px);
    if (w < 0 || w > 6.5 || def.street) {
      g.beginPath();
      line.forEach(([a, b], k) => (k ? g.lineTo(a, b) : g.moveTo(a, b)));
      g.stroke();
      continue;
    }
    // A lane that goes up a bank is no more than two worn ruts, not a ribbon of tarmac laid over the hill, and the
    // aisles of a car park in a meadow are ruts on any slope at all.
    const bank = w < 5 ? 0.035 : 0.09;
    for (let k = 1; k < line.length; k++) {
      const [[a, b], [c, d]] = [line[k - 1], line[k]];
      const parts = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / 12));
      for (let e = 0; e < parts; e++) {
        const at = (f: number): [number, number] => [a + (c - a) * f, b + (d - b) * f];
        const [p, q, m] = [at(e / parts), at((e + 1) / parts), at((e + 0.5) / parts)];
        const steep = tiltAt(m[0], m[1]) > bank;
        // And a farm track or a footpath is a worn strip of earth wherever it goes, which the grass has half taken back.
        const worn = w < 4;
        g.strokeStyle = worn ? 'rgb(112,0,255)' : steep ? 'rgb(124,0,255)' : 'rgb(0,255,255)';
        g.lineWidth = Math.max(worn ? w * 0.5 : steep ? w * 0.6 : w, 1.5 / px);
        g.beginPath();
        g.moveTo(...p);
        g.lineTo(...q);
        g.stroke();
      }
    }
  }
  // Inside the barriers it is the circuit's own ground, and beside a slip road as far as the barrier there.
  const circuit = (i: number, side: 1 | -1): number => (side === pits && byPits(i) ? outerAt(t, fromLine(t, wrap(i, n) * DS)) : (side < 0 ? t.wallL : t.wallR)[wrap(i, n)]) + 1.5;
  g.fillStyle = 'rgb(0,0,255)';
  for (let i = 0; i < n; i += 4) poly([flat(i, -1, circuit(i, -1)), flat(i + 5, -1, circuit(i + 5, -1)), flat(i + 5, 1, circuit(i + 5, 1)), flat(i, 1, circuit(i, 1))]);
  g.globalCompositeOperation = 'lighter';
  if (def.street) {
    g.strokeStyle = 'rgb(0,255,0)';
    g.lineWidth = def.street === 'riviera' ? 40 : 34;
    g.beginPath();
    for (let i = 0; i < n; i += 3) g.lineTo(t.x[i], t.z[i]);
    g.closePath();
    g.stroke();
  }
  g.fillStyle = 'rgb(255,0,0)';
  for (const side of [-1, 1] as const) {
    const trap = side < 0 ? t.trapL : t.trapR;
    const wall = side < 0 ? t.wallL : t.wallR;
    for (let i = 0; i < n; i++) {
      if (!trap[i]) continue;
      let e = i;
      while (e < n - 1 && trap[e + 1]) e++;
      const p: number[][] = [];
      for (let q = i; q <= e; q++) p.push(flat(q, side, half + 3.2 + 2.2 * Math.max(0, 1 - Math.min(q - i, e - q) / 6)));
      for (let q = e; q >= i; q--) p.push(flat(q, side, Math.max(half + 3.4, wall[q] - 0.4)));
      if (e - i > 4) poly(p);
      i = e;
    }
  }

  // Hard standing under the slip roads, and no gravel in the way of them. The road itself is laid on top (`pitlane.ts`), and hides this ragged edge under its own.
  {
    const p: number[][] = [];
    const [a, b] = [Math.ceil(L.open / DS), Math.floor(L.shut / DS)];
    for (let q = a; q <= b; q++) p.push(flat(q, pits, Math.max(half - 0.2, lanePath(t, q * DS) - LANE_HALF - 0.2)));
    for (let q = b; q >= a; q--) p.push(flat(q, pits, laneEdge(t, q * DS) - 0.35));
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = 'rgb(0,255,255)';
    poly(p);
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgb(0,255,0)';
    poly(p);
  }

  // ---- the road --------------------------------------------------------------
  const pace = speedProfile(t, BASE);
  const local = TRACKSIDE[t.id];
  const rubber = rubberOf(t, pace);
  const inTunnel = (i: number): number => {
    if (!def.tunnel) return 0;
    const s = wrap(i, n) * DS;
    return clamp((s - def.tunnel[0]) / 24, 0, 1) * clamp((def.tunnel[1] - s) / 24, 0, 1);
  };
  const underBridge = (i: number): number => (t.bridge && Math.abs(gapTo(i, t.bridge.under, n)) * DS < half + 3 ? 1 : 0);
  const dark = (i: number): number => 1 - 0.55 * underBridge(i);

  const strip = (
    from: number, to: number, cols: number, at: (i: number, c: number) => { p: V3; road?: number[]; more?: number[]; pool?: number[]; side?: number[] }, o: { split?: number | number[]; by?: number } = {}
  ): THREE.BufferGeometry => {
    const corners = (to - from + 1) * cols;
    let pos = new Float32Array(0);
    let road = pos;
    let more = pos;
    let pool = pos;
    let side = new Int16Array(0);
    // Several strips in one, with nothing across the gaps.
    const gaps = [o.split].flat();
    const whole = [1, ...(o.by ? [o.by] : [])].reduce((sum, by) => sum + Math.ceil((to - from) / by), 0) * (cols - 1 - gaps.filter(c => c && c < cols).length) * 6;
    const index = new (corners > 65535 ? Uint32Array : Uint16Array)(whole);
    let put = 0;
    for (let i = from, k = 0; i <= to; i++) {
      for (let c = 0; c < cols; c++, k++) {
        const v = at(i, c);
        if (!k) {
          pos = new Float32Array(corners * 3);
          if (v.road) road = new Float32Array(corners * 4);
          if (v.more) more = new Float32Array(corners * 2);
          if (v.pool) pool = new Float32Array(corners * 2);
          if (v.side) side = new Int16Array(corners * 4);
        }
        pos.set(v.p, k * 3);
        if (v.road) road.set(v.road, k * 4);
        if (v.more) more.set(v.more, k * 2);
        if (v.pool) pool.set(v.pool, k * 2);
        if (v.side) side.set(v.side, k * 4);
      }
    }
    const rows = (by: number): number => {
      const at = put;
      for (let i = 0; i < to - from; i += by) {
        for (let c = 0; c < cols - 1; c++) {
          if (gaps.includes(c + 1)) continue;
          const a = i * cols + c;
          const b = Math.min(i + by, to - from) * cols + c;
          // Offsets grow to the right, samples forward: this winding faces up.
          index[put] = a;
          index[put + 1] = index[put + 4] = a + 1;
          index[put + 2] = index[put + 3] = b;
          index[put + 5] = b + 1;
          put += 6;
        }
      }
      return put - at;
    };
    const geo = new THREE.BufferGeometry();
    const all = rows(1);
    // The same by every so many samples, for when it is far away.
    if (o.by) geo.userData.far = [all, rows(o.by)];
    geo.setDrawRange(0, all);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (road.length) geo.setAttribute('aRoad', new THREE.BufferAttribute(road, 4));
    if (more.length) geo.setAttribute('aMore', new THREE.BufferAttribute(more, 2));
    if (pool.length) geo.setAttribute('aPool', new THREE.BufferAttribute(pool, 2));
    if (side.length) geo.setAttribute('aSide', new THREE.BufferAttribute(side, 4));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.computeVertexNormals();
    return geo;
  };

  const map: GroundMap = { texture: new THREE.CanvasTexture(sheet), box: new THREE.Vector4(x0, z0, 1 / wide, 1 / wide), cover: coverMap(land, def, (x, z) => {
    const k = cellOf(x, z);
    return k < 0 || who[k] < 0 || near[k] > Math.max(t.wallL[who[k]], t.wallR[who[k]]) + 7;
  }, tiltAt), coverBox: new THREE.Vector4(land.x0, land.z0, 1 / (land.cw * land.cell), 1 / (land.ch * land.cell)),
    shore: shoreMap(drawn, fx, fz, (a, b) => levelAt(x0 + (a * GRID) / 2, z0 + (b * GRID) / 2)), shoreBox: new THREE.Vector4(x0, z0, 2 / GRID, 0), quay: { value: null }, quayBox: { value: new THREE.Vector4() } };
  map.texture.flipY = false;
  map.texture.anisotropy = 4;
  const lettered = (tex: THREE.Texture): THREE.Texture => {
    tex.colorSpace = THREE.SRGBColorSpace;
    return squash(tex);
  };
  const boardsTex = lettered(createBoards(`GRAN PREMI · ${def.name.toUpperCase()}`, def.name.toUpperCase(), HOUSES[t.id].band, HOUSES[t.id].ink));
  const mats = createSurfaces(assets, def, local, sky, map, land.sea !== null, boardsTex, lettered(createPitSigns(def)), quality.lite, !def.wet && land.ridge.length > 0);
  /** A phone has half the rows of dots for the same picture, so a thing is as small in it at half the distance. */
  const coarser = quality.lite ? 0.5 : 1;
  /** Shapes that are drawn by fewer triangles from `out` metres on, and where each lot of them lies. */
  const thin: { mesh: THREE.Mesh; near: [number, number]; far: [number, number]; out: number }[] = [];
  /** Grass that has shrunk to nothing by this many metres. */
  const short: [THREE.Mesh, number][] = [];
  const { send, done } = sender(renderer);
  const unbuilt = (): void => {
    scene.traverse(o => void (o as THREE.Mesh).geometry?.dispose());
    mats.dispose();
    sheet.width = sheet.height = 0;
    done();
  };
  release = unbuilt;
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, cast = false, receive = true): THREE.Mesh => {
    const mesh = new THREE.Mesh(settled(geo), m);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    send(mesh.geometry);
    return mesh;
  };

  const lined = edgeLine(t);
  const worn = [-1, 1].map(side => wornBeside(t, side as 1 | -1));
  // What there is little of to a stretch comes in longer ones on a phone, for which it is the draws that cost.
  const LONG = quality.lite ? CHUNK * 2 : CHUNK;
  for (let from = 0; from < n; from += LONG) {
    const to = Math.min(n, from + LONG);
    // The line along the edge is only broken for the pits, and only in a column of its own: that is told of a wider road, on which the line would lie farther out.
    const mouth = byPits(from) || byPits(to);
    // The grid is painted on the last of the lap, so distance counts up to the line from below: over whole pieces, or a lap's worth of paint lies across the row where it changes.
    const before = from > 0 && to * DS > t.length - 200 ? t.length : 0;
    const COLS = [-1, ...(mouth && pits < 0 ? [-0.9] : []), -0.5, 0, 0.5, ...(mouth && pits > 0 ? [0.9] : []), 1];
    add(
      strip(from, to, COLS.length, (i, c) => {
        const j = wrap(i, n);
        const d = COLS[c] * half;
        const s = i * DS;
        return {
          p: [t.x[j] - t.tz[j] * d, t.y[j] - d * t.bank[j], t.z[j] + t.tx[j] * d],
          road: [s - before, d, t.line[j], mouth && COLS[c] === pits && !lined(i) ? half + 3 : half], more: [rubber[j], dark(j) + inTunnel(j)], pool: [inTunnel(j) ? 0 : t.water[j], t.waterD[j]]
        };
      }),
      mats.road
    );
    // Verges: from just under the tarmac to a little behind the wall, both sides in one.
    const U = [0, 0.12, 0.35, 0.65, 1, 1.0001, 1.0002];
    add(
      strip(from, to, U.length * 2, (i, c0) => {
        const side = c0 < U.length ? -1 : 1;
        const c = side > 0 ? c0 - U.length : U.length - 1 - c0;
        const j = wrap(i, n);
        const wall = side < 0 ? t.wallL[j] : t.wallR[j];
        const foot = side < 0 ? t.wallYL[j] : t.wallYR[j];
        const beyond = c === 5 ? 1.6 : c === 6 ? 2.4 : 0;
        const d = side * (half - 0.05 + (wall - half + 0.05) * Math.min(1, U[c]) + beyond);
        const y = c === 0 ? t.y[j] - d * t.bank[j] - 0.02 : c === 6 ? foot - 3 : c >= 4 ? foot : groundY(t, j * DS, d) - 0.015;
        const [kerb, wear] = side < 0 ? [t.kerbL, worn[0]] : [t.kerbR, worn[1]];
        return { p: [t.x[j] - t.tz[j] * d, y, t.z[j] + t.tx[j] * d], side: [wear[j] * 100, (Math.abs(d) - half) * 100, kerb[j] * 100, (wall - half) * 100] };
      }, { split: U.length }),
      mats.ground
    );
  }

  await breathe();
  // Kerbs: a raised lip with a flat back, tapered in and out, and bent as a curve rather than from sample to sample.
  const FINE = 4;
  /** The point `d` metres off the middle of the road, between samples as smoothly as at them. */
  const curveAt = (at: number, d: number): [number, number] => {
    const i = Math.floor(at);
    const f = at - i;
    let x = 0;
    let z = 0;
    for (let k = 0; k < 4; k++) {
      const q = wrap(i - 1 + k, n);
      const w = k === 0 ? -0.5 * f + f * f - 0.5 * f ** 3 : k === 1 ? 1 - 2.5 * f * f + 1.5 * f ** 3 : k === 2 ? 0.5 * f + 2 * f * f - 1.5 * f ** 3 : -0.5 * f * f + 0.5 * f ** 3;
      x += w * (t.x[q] - t.tz[q] * d);
      z += w * (t.z[q] + t.tx[q] * d);
    }
    return [x, z];
  };
  /** Both sides' of a stretch are one shape. */
  const lips: THREE.BufferGeometry[][] = [];
  for (const side of [-1, 1] as const) {
    const kerb = side < 0 ? t.kerbL : t.kerbR;
    const lipped = (i: number): boolean => Boolean(kerb[wrap(i, n)]);
    let start = 0;
    while (start < n && lipped(start)) start++;
    for (let q = 0; q < n; q++) {
      if (!lipped(start + q)) continue;
      let e = q;
      while (e < n && lipped(start + e + 1)) e++;
      const a = start + q;
      const b = start + e;
      if (b - a > 3) {
        // The slow bends have the steeper one, where somebody would cut across.
        const slow = t.corners.some(c => c.radius < 75 && wrap(c.apex - a, n) <= b - a);
        const K: [number, number][] = CASTS[slow ? local.kerb.tight : local.kerb.cast];
        for (let from = a; from < b; from += CHUNK) {
          (lips[Math.floor(wrap(from, n) / LONG)] ??= []).push(
            strip(from * FINE, Math.min(b, from + CHUNK) * FINE, K.length, (at, c0) => {
              const c = side > 0 ? c0 : K.length - 1 - c0;
              const i = at / FINE;
              const j = i % n;
              const lift = clamp(Math.min(i - a, b - i) / 4, 0, 1);
              const w = K[c][0] * (0.35 + 0.65 * lift);
              const d = side * (half + w);
              const edge = groundY(t, j * DS, side * half);
              const base = edge + (groundY(t, j * DS, d) - edge) * 0.6;
              const [x, z] = curveAt(j, d);
              return { p: [x, base + K[c][1] * (0.25 + 0.75 * lift), z], road: [i * DS, Math.max(0, K[c][0]), 0, half] };
            }, { by: FINE })
          );
        }
      }
      q = e;
    }
  }

  // What cars have left there. The rain washes the little of it away that could be seen in it.
  const worked: THREE.Mesh[] = [];
  const wear = createWear();
  if (!def.wet) for (const geo of wearOf(t, local, LONG, quality.lite).values()) {
    const mesh = new THREE.Mesh(geo, wear);
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = -1;
    scene.add(mesh);
    send(geo);
    worked.push(mesh);
    short.push([mesh, GONE * (quality.lite ? 0.4 : 0.9)]);
  }

  lips.forEach(some => {
    const lip = add(joined(some), mats.kerb);
    const far = lip.geometry.userData.far as [number, number];
    thin.push({ mesh: lip, near: [0, far[0]], far, out: quality.lite ? 60 : 160 });
  });

  // ---- land mesh ---------------------------------------------------------------
  for (let b0 = 0; b0 < nz - 1; b0 += BLOCK) {
    for (let a0 = 0; a0 < nx - 1; a0 += BLOCK) {
      const a1 = Math.min(nx - 1, a0 + BLOCK);
      const b1 = Math.min(nz - 1, b0 + BLOCK);
      const step = fineBlock[blockOf(a0, b0)] ? 1 : 2;
      const { geo, all, far } = patch(drawn, fine!, fx, fz, a0 * 2, b0 * 2, a1 * 2, b1 * 2, step, x0, z0);
      const block = add(geo, mats.ground);
      if (step === 1) thin.push({ mesh: block, near: [0, all], far: [all, far], out: coarser * 420 });
    }
  }
  await breathe();
  // ---- what stands beside the road ------------------------------------------------
  const props = new Chunks(t, LONG);
  const boards = new Chunks(t, LONG * (quality.lite ? 2 : 1));
  const signs = new Chunks(t, LONG);
  const crowd = new Chunks(t, quality.lite ? LONG * 8 : LONG);
  const aloft = nothingYet(homeOf(def.country));
  const facade = new Chunks(t, quality.lite ? LONG * 2 : LONG);
  const fence = new Chunks(t, LONG);
  const rails = new Chunks(t, LONG);
  const P = (i: number): Soup => props.at(i);
  /**
   * For posts and wires that throw no shadow. Under a low sun each would lay a line as thin as itself right across the road, which
   * from a car is less than a row of pixels: a field of dots that crawl. What they stand beside throws one that can be seen.
   */
  const slender = new Chunks(t, LONG);
  /** What stands under the roof of the garages, a team to a soup and pairs of let bays: small enough to be out of the picture together, and in no sun's way. */
  const rooms = new Map<number, Soup>();
  const inside = (u: number): Soup => {
    const k = Math.floor((u - boxAt(1) + BAY / 2) / (BAY * 2));
    return rooms.get(k) ?? rooms.set(k, new Soup()).get(k)!;
  };
  const glow = glowOf(def);

  /** Ground taken by something solid, on a 4 m lattice. */
  const taken = new Set<number>();
  const cell = (x: number, z: number): number => Math.floor((x - x0) / 4) * 8192 + Math.floor((z - z0) / 4);
  /** Whether a point is clear of every road, its walls, and `extra` metres more. */
  const clear = (x: number, z: number, extra: number): boolean => {
    if (taken.has(cell(x, z))) return false;
    const k = cellOf(x, z);
    if (k < 0) return false;
    if (near[k] > 70) return true;
    const hit = t.nearest(x, z);
    if (hit.i < 0) return true;
    const side = -(x - t.x[hit.i]) * t.tz[hit.i] + (z - t.z[hit.i]) * t.tx[hit.i];
    return hit.dist > (side < 0 ? t.wallL[hit.i] : t.wallR[hit.i]) + extra;
  };
  /** Where the grandstands are, which no tree may put its crown through. */
  const stands = new Set<number>();
  const claim = (foot: number[][], also?: Set<number>): void => {
    const [a, b, , d] = foot;
    const lu = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const lv = Math.hypot(d[0] - a[0], d[1] - a[1]);
    for (let u = 0; u <= lu + 2; u += 2) {
      for (let v = 0; v <= lv + 2; v += 2) {
        const p = Math.min(1, u / lu);
        const q = Math.min(1, v / lv);
        const c = cell(a[0] + (b[0] - a[0]) * p + (d[0] - a[0]) * q, a[1] + (b[1] - a[1]) * p + (d[1] - a[1]) * q);
        taken.add(c);
        also?.add(c);
      }
    }
  };
  /** Whether a strip beside samples [from, from+span] between two offsets beyond the wall is free. */
  const roomFor = (from: number, span: number, side: 1 | -1, a: number, b: number): boolean => {
    for (let q = 0; q <= span; q += 3) {
      if (inTunnel(from + q) || underBridge(from + q) || (t.bridge && Math.abs(gapTo(from + q, t.bridge.over, n)) * DS < 60)) return false;
      for (let o = a; o <= b; o += 3) {
        const p = beside(t, from + q, side, o, 0);
        if (!clear(p[0], p[2], 1.5) || wet(p[0], p[2])) return false;
      }
    }
    return true;
  };

  /** Trees that were asked for by whoever built something. */
  const wayside: [number, number, TreeKind | 'shrub', number][] = [];
  const site: Site = {
    t, land, mats, lite: quality.lite, rng, add, clear, shade, aloft, plant: (...tree) => void wayside.push(tree),
    groundAt: (x, z) => (cellOf(x, z) >= 0 ? landAt(x, z) : within(land, x, z) ? land.heightAt(x, z) : land.farAt(x, z)),
    box: { x0, z0, x1: x0 + (nx - 1) * GRID, z1: z0 + (nz - 1) * GRID },
    take: (x, z) => void taken.add(cell(x, z))
  };
  // Nothing the map has there may stand on the pits, which are the game's own. Given back afterwards to what is built for them.
  const held: number[] = [];
  for (let u = L.off - 90; u < L.shut + 10; u += 2) for (let o = 0; o < (u > -140 && u < 116 ? 27 : outerAt(t, u) - pitWall(t, u) + 5); o += 2) {
    const p = beside(t, Math.round(u / DS), pits, o, 0);
    const c = cell(p[0], p[2]);
    if (taken.has(c)) continue;
    taken.add(c);
    held.push(c);
  }
  countryside(site);
  const hills = hillAir(sky);
  const ridge = ridges(t, land, sky, quality.lite ? 3 : 1);
  if (ridge) {
    const mesh = add(ridge, hills, false, false);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3.5;
  }
  waters(site);
  for (const c of held) taken.delete(c);

  await breathe();
  // Barriers.
  const street = Boolean(def.street);
  const theirs = ownRail(t);
  const rows: Stack[][] = [];
  for (const side of [-1, 1] as const) {
    const stood = side < 0 ? t.beltL : t.beltR;
    for (let i = 0; i < n; i += 2) {
      // The pit wall is `pitlane.ts`'s.
      if (side === pits && (theirs(i) || (fromLine(t, i * DS) > Math.max(L.lane, L.in) + 2 && fromLine(t, i * DS) < L.out - 8))) continue;
      const over = t.bridge && Math.abs(gapTo(i, t.bridge.over, n)) * DS < 40;
      if (over || (street && noise2(Math.floor(i / 40), side * 3 + 9) < 0.55)) {
        sweep(t, P, {
          from: i, span: 2, step: 2, side, shape: [[-0.12, -0.4], [-0.04, 0.35], [0, over ? 1.15 : 0.98], [0.3, over ? 1.15 : 0.98], [0.4, -0.6]],
          finish: [CONCRETE, { color: [0.6, 0.59, 0.56], rough: 0.85 }, CONCRETE]
        });
      } else {
        const way = [i, i + 2].map((q): V3 => [t.tz[wrap(q, n)] * side, 0, -t.tx[wrap(q, n)] * side]) as [V3, V3];
        railing(rails.at(i), beside(t, i, side, RAIL_OUT, 0), beside(t, i + 2, side, RAIL_OUT, 0), i * DS, (i + 2) * DS, way);
      }
      // Stacked tyres where a car would arrive fastest.
      if (Math.min(stood[i], stood[wrap(i + 2, n)]) > BELT - 0.01) {
        const belt = local.belt.pair[Math.floor((i * DS) / local.belt.long) % 2];
        // Shoulder to shoulder on the outside of a bend as well, where the same length of road has more wall to it.
        const [near, next] = [beside(t, i, side, -0.52, 0), beside(t, i + 2, side, -0.52, 0)];
        const stacks = clamp(Math.round(Math.hypot(next[0] - near[0], next[2] - near[2]) / 0.8), 2, 16);
        // Not too long, and one side at a time, so that what is out of the picture, too far for its round shoulders or out of the sun's reach is not drawn along with the rest.
        const row = (rows[Math.floor(i / LONG) * 2 + (side > 0 ? 1 : 0)] ??= []);
        // They stand with their faces to the road, which is all there is of those far off.
        const turn = Math.atan2(t.tx[i] * side, t.tz[i] * side);
        for (let q = 0; q < stacks; q++) {
          const at = i + (q * 2) / stacks;
          const [a, b] = [0, 1].map(e => beside(t, Math.floor(at) + e, side, -0.52, -0.05));
          const f = at % 1;
          row.push({ p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f], turn, colour: belt });
        }
      }
    }
  }

  const shape = stackShape(quality.lite);
  const manyCast = new THREE.MeshDepthMaterial();
  for (const row of rows) {
    if (!row) continue;
    const mesh = stacked(shape, mats.propsMany, row);
    mesh.castShadow = mesh.receiveShadow = true;
    // Its own for the same reason that its paint is.
    mesh.customDepthMaterial = manyCast;
    scene.add(mesh);
    const { near, far, shade } = shape.userData as Record<'near' | 'far' | 'shade', [number, number]>;
    thin.push({ mesh, near, far, out: quality.lite ? 30 : 70 });
    // Its shadow is a dozen squares of the map across, which has no room for a round shoulder.
    let was = near;
    mesh.onBeforeShadow = () => {
      const { start, count } = mesh.geometry.drawRange;
      was = [start, count];
      mesh.geometry.setDrawRange(...shade);
    };
    mesh.onAfterShadow = () => mesh.geometry.setDrawRange(...was);
  }

  // The tunnel (`tunnel.ts` builds it, once there are fronts to build it with).
  if (def.tunnel) {
    const from = Math.floor(def.tunnel[0] / DS);
    const span = Math.floor((def.tunnel[1] - def.tunnel[0]) / DS);
    for (let i = from; i < from + span; i += 4) for (const side of [-1, 1] as const) for (const o of [1, 3, 5]) { const q = beside(t, i, side, o, 0); taken.add(cell(q[0], q[2])); }
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = 'rgb(255,255,0)';
    const p: number[][] = [];
    for (let i = from; i <= from + span; i++) p.push(flat(i, -1, t.wallL[i] + 1));
    for (let i = from + span; i >= from; i--) p.push(flat(i, 1, t.wallR[i] + 1));
    poly(p);
    // Red over green, which nothing else is, tells the cars they are indoors.
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgb(255,255,0)';
    poly(p);
  }

  // The crossing: a deck under the upper road.
  if (t.bridge) {
    const from = t.bridge.over - 20;
    for (const side of [-1, 1] as const) {
      sweep(t, P, { from, span: 40, step: 2, side, shape: [[0.4, 1.15], [0.45, -1.5], [-9, -1.5]], finish: [{ color: [0.5, 0.49, 0.46], rough: 0.9 }] });
      for (const q of [8, 32]) {
        const p = beside(t, from + q, side, -4, -9);
        P(from + q).box(p[0], p[1], p[2], Math.atan2(t.tz[wrap(from + q, n)], t.tx[wrap(from + q, n)]), 1.2, 8, 9, CONCRETE.color);
      }
    }
    const foot = [flat(from + 8, -1, half + 2), flat(from + 32, -1, half + 2), flat(from + 32, 1, half + 2), flat(from + 8, 1, half + 2)];
    shade(foot, 5.5);
  }

  const heading = (i: number): number => Math.atan2(t.tz[wrap(i, n)], t.tx[wrap(i, n)]);

  /** The strip between a stand and the wall, kept free of whatever would block its view once every stand is up. */
  const aprons: number[][][] = [];
  /** Stands in a row are claimed together, by `settle`, or each would keep the next one out. */
  const seated: number[][][] = [];
  const settle = (): void => seated.splice(0).forEach(p => claim(p, stands));
  const house = houseOf(def);
  /** The side of the start line that is across from the pits. */
  const fans = -pits as 1 | -1;
  let written: Hoarding[] = [];
  /** A stand full of people, following the road. */
  const stand = (from: number, span: number, side: 1 | -1, rows: number, roof: boolean): boolean => {
    const deep = rows * 0.82;
    const rise = rows * 0.46;
    if (!roomFor(from, span, side, 4, 6 + deep)) return false;
    // Not where the hill comes up through the seats.
    for (let q = 0; q <= span; q += 4) for (const f of [0.35, 0.7, 1]) {
      const p = beside(t, from + q, side, 4.4 + deep * f, 2.1 + rise * f);
      if (landAt(p[0], p[2]) > p[1] - 0.2) return false;
    }
    const kind = roof ? house.main : house.open;
    const ribs = Array.from({ length: Math.floor(span / 4) + 1 }, (_, e) => {
      const [a, b] = [4.4, 4.4 + deep].map(o => beside(t, from + e * 4, side, o, 2.1));
      return { a: [a[0], a[2]], b: [b[0], b[2]], y: a[1], ga: landAt(a[0], a[2]) - 1, gb: landAt(b[0], b[2]) - 1 };
    });
    const behind = seenBehind(t, ribs);
    const full = (fans === side && Math.abs(fromLine(t, wrap(from, n) * DS)) < 400 ? 0.97 : 0.8) * (def.wet ? 0.85 : 1);
    // In stretches, so that each is drawn with the road beside it; a whole number of gangways would be better still.
    for (let q = 0; q < span; q += 12) {
      erect({
        kind, house, ribs: ribs.slice(q / 4, q / 4 + 4), flip: side > 0, rows, rise, full, seed: from + q, from: q * DS, long: span * DS, behind, wet: !!def.wet, lite: quality.lite,
        soups: { people: crowd.at(from + q), steel: P(from + q), clad: facade.at(from + q), boards: boards.at(from + q) }, ground: landAt, flags: aloft
      });
    }
    banner(from, Math.floor(span / 4), side, 4.12, 0.7, Math.floor(rng() * 12), 1.25);
    if (roof) {
      // Whichever way its sheets used to be painted: every tree since stands where the throws after this one put it.
      rng();
      const lip = covered(kind) ? section(kind, deep, rise).at(-1)! : [deep, rise + 0.6];
      for (let q = 0; q <= span; q += 12) {
        const f = beside(t, from + q, side, 4.4 + lip[0], 2.1 + lip[1] + 0.4);
        slender.at(from + q).pole(f[0], f[1], f[2], 0.04, 3.4, WHITE.color, 0.5, 0.2, 4);
        const a = heading(from + q);
        const c: V3 = [[0.62, 0.05, 0.05], [0.65, 0.5, 0.04], [0.05, 0.16, 0.5], [0.6, 0.6, 0.58]][Math.floor(rng() * 4)] as V3;
        const w = 1.7;
        P(from + q).quad([f[0], f[1] + 2.3, f[2]], [f[0] + Math.cos(a) * w, f[1] + 2.15, f[2] + Math.sin(a) * w + 0.3], [f[0] + Math.cos(a) * w, f[1] + 3.2, f[2] + Math.sin(a) * w + 0.3], [f[0], f[1] + 3.35, f[2]], c, 0.8);
      }
    }
    for (let q = 0; q < span; q += 4) {
      const e = Math.min(span, q + 4);
      const p = (i: number, o: number): number[] => {
        const v = beside(t, i, side, o, 0);
        return [v[0], v[2]];
      };
      const foot = [p(from + q, 4), p(from + e, 4), p(from + e, 5 + deep), p(from + q, 5 + deep)];
      seated.push(foot);
      aprons.push([p(from + q, 0), p(from + e, 0), p(from + e, 4), p(from + q, 4)]);
    }
    // Nor just past its ends, where a trunk still stands before the seats for anyone driving up.
    for (const [e, f] of [[-8, 0], [span, span + 8]]) {
      const at = (i: number, o: number): number[] => {
        const v = beside(t, from + i, side, o, 0);
        return [v[0], v[2]];
      };
      aprons.push([at(e, 0), at(f, 0), at(f, 4), at(e, 4)]);
    }
    const line = (o: number): number[][] => Array.from({ length: Math.floor(span / 4) + 1 }, (_, q) => {
      const v = beside(t, from + q * 4, side, o, 0);
      return [v[0], v[2]];
    });
    shade([...line(4.4), ...line(5 + deep).reverse()], rise + (roof && covered(kind) ? 6 : 1));
    return true;
  };

  const vacant = frontage(n);
  /** A run of the same board, end to end. */
  const banner = (from: number, count: number, side: 1 | -1, out: number, up: number, k: number, tall = 1.0, long = 4): void => {
    const [u0, v0, u1, v1] = stripUv(k);
    for (let q = 0; q < count; q++) {
      const i = from + q * long;
      if (side === pits && (theirs(i) || theirs(i + long))) continue;
      // Nor in front of the boards that point the way in, nor of the one that says how fast.
      const faces = side === pits ? facesAt(t, fromLine(t, wrap(i, n) * DS), long * DS) : 1;
      if (!faces) continue;
      if (side === pits && [300, 200, 100].some(m => Math.abs(fromLine(t, wrap(i + long / 2, n) * DS) - L.off + m) < 12)) continue;
      if (!vacant(i, long, side, out, up, tall)) continue;
      for (let e = 0; e < long; e += 2) {
        const a = beside(t, i + e, side, out, up);
        const b = beside(t, i + e + 2, side, out, up);
        const f = (p: number): number => (side < 0 ? u0 + (u1 - u0) * p : u1 - (u1 - u0) * p);
        const s = e / long;
        const r = (e + 2) / long;
        const hi = (p: V3): V3 => [p[0], p[1] + tall, p[2]];
        // The painted face is the one towards the road, whichever side it stands on.
        if (side > 0) boards.at(i).quad(b, a, hi(a), hi(b), [1, 1, 1], 0.6, 0, [f(r), v1, f(s), v1, f(s), v0, f(r), v0]);
        else boards.at(i).quad(a, b, hi(b), hi(a), [1, 1, 1], 0.6, 0, [f(s), v1, f(r), v1, f(r), v0, f(s), v0]);
        if (faces < 2) continue;
        // Those in the lane beside it see their backs: there they have another face, on posts that stand on the rail.
        const [c, d] = [beside(t, i + e, side, out + 0.12, up - 0.12), beside(t, i + e + 2, side, out + 0.12, up - 0.12)];
        const top = (p: V3): V3 => [p[0], p[1] + tall + 0.12, p[2]];
        if (side > 0) boards.at(i).quad(c, d, top(d), top(c), [1, 1, 1], 0.6, 0, [f(1 - s), v1, f(1 - r), v1, f(1 - r), v0, f(1 - s), v0]);
        else boards.at(i).quad(d, c, top(c), top(d), [1, 1, 1], 0.6, 0, [f(1 - r), v1, f(1 - s), v1, f(1 - s), v0, f(1 - r), v0]);
        const foot = beside(t, i + e, side, out + 0.06, -0.3);
        P(i).pole(foot[0], foot[1], foot[2], 0.045, up + tall + 0.34, STEEL.color, 0.5, 0.5, 5);
      }
    }
  };
  const netting = (from: number, span: number, side: 1 | -1, out: number, foot: number, tall: number): void => {
    for (let q = 0; q < span; q += 2) {
      const i = from + q;
      // Never across the mouth of the pits.
      if (side === pits && (theirs(i) || theirs(i + 2) || screened(t, i * DS))) continue;
      const a = beside(t, i, side, out, foot);
      const b = beside(t, i + 2, side, out, foot);
      fence.at(i).quad(a, b, [b[0], b[1] + tall, b[2]], [a[0], a[1] + tall, a[2]], [1, 1, 1], 0.5, 0.6, [q, 0, q + 2, 0, q + 2, tall / 2, q, tall / 2]);
      if (q % 4 === 0) slender.at(i).pole(a[0], a[1] - 0.6, a[2], 0.05, tall + 0.7, STEEL.color, 0.45, 0.7, 4);
    }
  };

  /** What a camera must not be put behind: where, and how much room it wants. */
  const clutter: [number, number, number][] = [];

  /** The trees along the slip roads, planted after all the others. */

  // Start line: the pits, the main stand opposite.
  let wayOut: WayOut | null = null;
  let coming = false;
  /** Which of the people has the flag there. */
  let flagman = 0;
  {
    /** The garages stand this much further back than their own drawing, to leave the lane its room. */
    const G = PAVED - 8.2;
    const fits = (q: number): boolean => roomFor(q, 6, pits, 6 + G, 22 + G);
    // Asked once, before the lane in front of them is claimed: after that no ground there is free.
    const stood = garagesAt(fits);
    const { from, to } = stood;
    // Claimed together at the end, or each length of it would keep the next one out.
    const garages: number[][][] = [];
    for (let q = from; q < to; q += 6) {
      if (!stood.has(q)) continue;
      buildShell(t, inside((q + 3) * DS), pits, q, heading(q + 3), glow);
      // What is in them is the teams' (`paddock.ts`). It once took nine numbers from here, and every tree since stands where the ones after them put it.
      for (let e = 0; e < 9; e++) rng();
      const foot = [0, 6].map(e => beside(t, q + e, pits, G + 7, 0)).concat([6, 0].map(e => beside(t, q + e, pits, G + 21, 0)));
      garages.push(foot.map(p => [p[0], p[2]]));
      shade(foot.map(p => [p[0], p[2]]), 7.4);
    }
    buildHouse({ t, side: pits, P, boards: i => boards.at(i), sheet: (i, a, b, lo, hi, tile, tint) => front(facade.at(i), a, b, lo, hi, tile, tint), heading, landAt, built: stood, lite: quality.lite });
    // The pit lane and paddock are paved.
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgb(0,255,0)';
    const lane: number[][] = [];
    // Past the garages it narrows to the slip roads, and is not cut off square across a field.
    const depth = (q: number): number => {
      const f = clamp(Math.max(from - 2 - q, q - to - 2) / 16, 0, 1);
      return outerAt(t, q * DS) + 0.5 + Math.max(0, pitWall(t, q * DS) + 38 - outerAt(t, q * DS)) * (1 - f * f * (3 - 2 * f));
    };
    for (let q = from - 18; q <= to + 18; q++) lane.push(flat(q, pits, pitWall(t, q * DS) - 0.2));
    for (let q = to + 18; q >= from - 18; q--) lane.push(flat(q, pits, depth(q)));
    if (to - from > 30) poly(lane);
    const yard: number[][] = [];
    for (let q = -68; q <= 58; q++) yard.push(flat(q, pits, pitWall(t, q * DS) - 0.3));
    for (let q = 58; q >= -68; q--) yard.push(flat(q, pits, outerAt(t, q * DS)));
    poly(yard);
    wayOut = buildPitLane({ t, mats, paint: parts => mats.paintPits(renderer, parts, u => bayAt(stood, u), mine && TEAMS[mine].rank), P, signs, fence, rails, slender, add, strip, heading, from, to, lite: quality.lite });
    flagman = people.length;
    people.push({ pose: wayOut.marshal, suit: [0.62, 0.2, 0.02], trim: [0.62, 0.62, 0.6], hat: [0.6, 0.6, 0.58], team: null, look: lookOf(null, people.length, 'marshal') });
    garages.forEach(p => claim(p));
    buildWayside({
      t, P, lite: quality.lite, groundAt: site.groundAt, crown: kind => SIZE[kind].r,
      spot: (u, out) => {
        const i = Math.floor(u / DS);
        const [a, b] = [beside(t, i, pits, out, 0), beside(t, i + 1, pits, out, 0)];
        const f = u / DS - i;
        return [a[0] + (b[0] - a[0]) * f, a[2] + (b[2] - a[2]) * f];
      },
      free: (x, z) => clear(x, z, 0.5) && !wet(x, z), plant: site.plant
    });
    for (const [a, b] of waysides(t)) for (let u = a; u < b; u += 6) claim([0, 6, 6, 0].map((e, c) => flat(Math.round((u + e) / DS), pits, outerAt(t, u + e) + (c < 2 ? 2 : 10))));
    for (let q = Math.floor(L.open / DS); q < L.shut / DS; q += 4) claim([flat(q, pits, pitWall(t, q * DS)), flat(q + 4, pits, pitWall(t, q * DS + 8)), flat(q + 4, pits, outerAt(t, q * DS + 8) + 1), flat(q, pits, outerAt(t, q * DS) + 1)]);
    people.push(...buildPaddock({ t, P, heading, garages: stood, signs: i => signs.at(i), boards: i => boards.at(i), lite: quality.lite, inside, glow, mine }));
    // Nothing stands in front of the board that points the way in.
    const board = Math.floor(L.off / DS);
    claim([flat(board - 45, pits, half), flat(board + 4, pits, half), flat(board + 4, pits, outerAt(t, L.off) + 9), flat(board - 45, pits, half + 14)]);
    const other = facingBoard(t);
    if (other !== null) {
      // Nor of the one across the road, as it is seen from sixty metres before the way in.
      const [q, eye] = [Math.floor(other / DS), flat(Math.round((L.off - 60) / DS), pits, 0)];
      const p = flat(q, -pits, (pits > 0 ? t.wallL : t.wallR)[wrap(q, n)] + 1);
      clutter.push([p[0], p[1], 9]);
      const a = Math.atan2(p[1] - eye[1], p[0] - eye[0]);
      const by = (e: number, ahead: number): number[] => [p[0] - Math.sin(a) * e + Math.cos(a) * ahead, p[1] + Math.cos(a) * e + Math.sin(a) * ahead];
      claim([by(-3, 1), by(3, 1), by(3, -30), by(-3, -30)]);
    }
    written = terraces({ ...site, take: (x, z) => { taken.add(cell(x, z)); stands.add(cell(x, z)); } }, boards.at(0));
    landmarks(site);
    for (let q = -90; q < 66; q += 24) if (!stand(q, 24, fans, 18, true)) for (const e of [0, 12]) stand(q + e, 12, fans, 9, false);
    settle();
    netting(-94, 164, fans, 0.5, 0.9, 2.6);
    banner(-90, 36, fans, 0.35, 0.02, 0, 0.92);
    for (let q = -60; q < 48; q += 28) banner(q, 6, pits, -0.03, 0.08, 2 + ((q + 60) / 28) % 12, 0.9);
  }

  // The start gantry and its lights.
  const red = new Lamps();
  const redGlass = new THREE.MeshBasicMaterial({ name: 'lamps', vertexColors: true, fog: false });
  {
    const truss = (i: number, up: number, depth: number, k: number): V3 => {
      // Its feet are behind the barriers, and on the pit wall where that is all there is between two roads.
      const [a, b] = ([-1, 1] as const).map(side => beside(t, i, side, side === pits && byPits(i) ? 0.2 : 0.9, 0));
      const s = P(i);
      const top = Math.max(a[1], b[1]) + up;
      // One stout leg on each side: a pair of thin ones laid two lines a hand apart across the road.
      for (const p of [a, b]) s.box(p[0], p[1] - 1, p[2], heading(i), 0.9, top - p[1] + 1, 0.26, [0.34, 0.35, 0.37], 0.5, 0.5);
      const cx = (a[0] + b[0]) / 2;
      const cz = (a[2] + b[2]) / 2;
      clutter.push([cx, cz, 105]);
      const across = Math.atan2(b[2] - a[2], b[0] - a[0]);
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
      s.box(cx, top - 0.1, cz, across, len + 0.6, depth + 0.2, 0.9, [0.1, 0.1, 0.12], 0.5, 0.3, false);
      const [u0, v0, u1, v1] = stripUv(k);
      const sizeU = Math.min(len, depth * 8);
      for (const face of [-1, 1]) {
        const ox = Math.cos(heading(i)) * face * 0.47;
        const oz = Math.sin(heading(i)) * face * 0.47;
        const r = [Math.cos(across) * sizeU * 0.5, Math.sin(across) * sizeU * 0.5];
        const L: V3 = [cx - r[0] + ox, top, cz - r[1] + oz];
        const R: V3 = [cx + r[0] + ox, top, cz + r[1] + oz];
        const [l, rr] = face < 0 ? [u0, u1] : [u1, u0];
        const up1 = (p: V3): V3 => [p[0], p[1] + depth, p[2]];
        // Wound so that both faces look outwards.
        if (face < 0) boards.at(i).quad(L, R, up1(R), up1(L), [1, 1, 1], 0.6, 0, [l, v1, rr, v1, rr, v0, l, v0]);
        else boards.at(i).quad(R, L, up1(L), up1(R), [1, 1, 1], 0.6, 0, [rr, v1, l, v1, l, v0, rr, v0]);
      }
      shade([[a[0], a[2]], [b[0], b[2]], [b[0] + 0.8, b[2] + 0.8], [a[0] + 0.8, a[2] + 0.8]], up + depth);
      return [cx, top, cz];
    };
    const c = truss(3, 5.6, 1.7, STRIP_START);
    const a = heading(3);
    for (let k = 0; k < 5; k++) {
      const o = (k - 2) * 0.62;
      const x = c[0] - Math.sin(a) * o - Math.cos(a) * 0.62;
      const z = c[2] + Math.cos(a) * o - Math.sin(a) * 0.62;
      P(3).box(x + Math.cos(a) * 0.12, c[1] - 1.22, z + Math.sin(a) * 0.12, a, 0.16, 1.12, 0.52, [0.02, 0.02, 0.022], 0.7, 0, false);
      for (const y of [-0.4, -0.88]) {
        const o: V3 = [x + Math.cos(a) * 0.03, c[1] + y, z + Math.sin(a) * 0.03];
        red.disc(k, o, Array.from({ length: 21 }, (_, e): V3 => {
          const [across, up] = [Math.cos(e * 0.314159) * 0.17, Math.sin(e * 0.314159) * 0.17];
          return [o[0] + Math.sin(a) * across, o[1] + up, o[2] - Math.cos(a) * across];
        }));
      }
    }
    add(red.geometry(), redGlass, false, false);
    // Two sponsors' bridges out on the lap, over straights.
    let made = 0;
    for (let i = Math.floor(n * 0.22); i < n * 0.93 && made < 2; i += 7) {
      if (inTunnel(i) || underBridge(i) || (t.bridge && Math.abs(gapTo(i, t.bridge.over, n)) < 60)) continue;
      if (Math.abs(t.k[i]) < 0.0006 && pace[i] > 62 && t.wallL[i] + t.wallR[i] < half * 2 + def.verge * 2 + 3) {
        const c = truss(i, 5.4, 2.4, [0, 2, 5, 7][(made + def.name.length) % 4]);
        // What carries it is to be seen above the cloth: a lattice, a bow of steel tube, or nothing, as at the start.
        const kind = (made + Math.round(t.length)) % 3;
        const [a, reach, paint] = [heading(i), (t.wallL[i] + t.wallR[i]) / 2 + 0.9, local.post.kind === 'hut' ? local.post.paint : local.post.second];
        const over = (q: number, y: number): V3 => [c[0] - Math.sin(a) * reach * q, c[1] + 2.5 + y, c[2] + Math.cos(a) * reach * q];
        const steps = quality.lite ? 8 : 14;
        if (kind < 2) for (let q = 0; q < steps; q++) {
          const [f, g] = [(q / steps) * 2 - 1, ((q + 1) / steps) * 2 - 1];
          if (kind) {
            beam(P(i), over(f, 1.9 * (1 - f * f)), over(g, 1.9 * (1 - g * g)), 0.17, paint);
            beam(P(i), over(g, 0), over(g, 1.9 * (1 - g * g)), 0.07, paint);
          }
          else {
            beam(P(i), over(f, 1.1), over(g, 1.1), 0.08, paint);
            beam(P(i), over(f, q % 2 ? 1.1 : 0), over(g, q % 2 ? 0 : 1.1), 0.06, paint);
          }
        }
        made++;
        i += Math.floor(n * 0.33);
      }
    }
  }

  // Brake boards count down to where the profile starts to turn in. They come before whatever is only there to be looked at.
  for (const c of t.corners) {
    const outer = -c.dir as 1 | -1;
    let peak = c.from;
    for (let q = 0; q < 160 && pace[wrap(peak - 1, n)] > pace[peak]; q++) peak = wrap(peak - 1, n);
    if (pace[peak] - pace[c.apex] > 14) {
      [150, 100, 50].forEach((m, q) => {
        const i = wrap(c.from - Math.round(m / DS), n);
        if (inTunnel(i)) return;
        // Between linked bends there is no time to read one, and none is put up.
        if ([0, 10, 20, 30].some(b => Math.abs(t.k[wrap(i - b, n)]) > (b ? 0.012 : 0.006))) return;
        // A slip road to the pits takes that side for itself.
        const u = fromLine(t, i * DS);
        const by = outer === pits && u > L.open - 10 && u < L.shut + 10 ? (-outer as 1 | -1) : outer;
        // Nothing else to be read hangs behind it, as a driver sees it.
        vacant(i - 1, 4, by, 0.35, 0.98, 0.9);
        const p = beside(t, i, by, street ? 0.2 : -1.6, street ? 1 : 0);
        const a = heading(i);
        const [u0, v0, u1, v1] = signUv(q);
        const w = 0.62;
        const l = (s: number, y: number): V3 => [p[0] - Math.sin(a) * s * w, p[1] + y, p[2] + Math.cos(a) * s * w];
        boards.at(i).quad(l(-1, 0.35), l(1, 0.35), l(1, 1.6), l(-1, 1.6), [1, 1, 1], 0.6, 0, [u0, v1, u1, v1, u1, v0, u0, v0]);
        P(i).pole(p[0], p[1] - 0.2, p[2], 0.05, 0.6, STEEL_DARK.color);
      });
    }
  }

  // The marshals choose their places before any more boards are hung, and nothing is hung in front of them.
  const posts = postsOf(t).filter(p => !inTunnel(p.i) && !underBridge(p.i)).map((p): Post => ({ ...p, side: p.side === pits && byPits(p.i) ? fans : p.side }));
  for (const p of posts) vacant(p.i - 2, 6, p.side, 0.35, 0.98, 1.4);
  // Corners: a stand outside the good ones, hoardings, boards on the rail.
  t.corners.forEach((c, k) => {
    const outer = -c.dir as 1 | -1;
    const span = wrap(c.to - c.from, n);
    const brand = (k * 5 + def.name.length) % STRIPS;
    const run = Math.floor((span + 24) / 4);
    if (!inTunnel(c.apex)) banner(c.from + Math.floor(span * 0.3), Math.max(4, Math.min(16, run)), outer, 0.35, street ? 1.0 : 0.98, brand, 0.9);
    if (!street && k % 3 === 0) banner(c.apex - 8, 4, c.dir, 0.35, 0.98, (brand + 3) % STRIPS, 0.9);
    if (c.radius < 170) {
      const at = c.apex + Math.floor(span * 0.2);
      // The map knows where the stands are; only a street circuit's go up and come down with the race.
      if (k % 2 === 0 && land.terraces.length < 8) {
        for (const [q, len, rows] of [[-12, 28, 15], [-6, 18, 11]]) if (stand(at + q, len, outer, rows, rows > 12)) break;
        settle();
        netting(at - 14, 36, outer, 0.5, 0.9, 2.6);
      }
      // Hoardings on legs, square to an arriving driver.
      const [u0, v0, u1, v1] = hoardingUv((k + 2) % HOARDINGS);
      const p = beside(t, wrap(c.apex + 4, n), outer, 8, 0);
      const a = heading(c.from);
      const y = landAt(p[0], p[2]);
      if (clear(p[0], p[2], 4) && !def.street) {
        clutter.push([p[0], p[2], 15]);
        const w = 7;
        const l = (s: number, up: number): V3 => [p[0] - Math.sin(a) * s * w, y + up, p[2] + Math.cos(a) * s * w];
        boards.at(c.apex).quad(l(-1, 2.6), l(1, 2.6), l(1, 6.1), l(-1, 6.1), [1, 1, 1], 0.6, 0, [u0, v1, u1, v1, u1, v0, u0, v0]);
        for (const s of [-0.8, 0, 0.8]) {
          const q = l(s, -1);
          P(c.apex).pole(q[0] + Math.cos(a) * 0.15, q[1], q[2] + Math.sin(a) * 0.15, 0.12, 6.8, STEEL_DARK.color);
        }
        taken.add(cell(p[0], p[2]));
      }
    }
  });
  aprons.forEach(p => claim(p, stands));
  // Straights: spaced runs of boards.
  const own = def.name.charCodeAt(1) * 1.7 + def.name.length;
  const logos: number[][] = [];
  /** Whether grass at sample `i`, `d` across, would stand on a painted name. */
  const onLogo = (i: number, d: number): boolean => {
    const out = Math.abs(d) - half;
    return out > 1.8 && out < 4.6 && logos.some(l => l[1] * d > 0 && Math.abs(gapTo(i, l[0] + 4, n)) < 5);
  };
  for (let i = 90 + (def.name.charCodeAt(2) % 23); i < n - 100; i += 46) {
    if (inTunnel(i) || underBridge(i)) continue;
    const side = noise2(i * 0.37 + own, 4.4) < 0.5 ? 1 : -1;
    // Sponsors painted on the grass, as they were.
    for (const s of [-1, 1] as const) {
      const wall = s < 0 ? t.wallL : t.wallR;
      const trap = s < 0 ? t.trapL : t.trapR;
      const q = i + 26;
      if (street || wall[wrap(q, n)] - half < 6 || trap[wrap(q, n)] || trap[wrap(q + 8, n)] || noise2(q + own, s * 7) < 0.52 || (s === pits && (byPits(q) || byPits(q + 8)))) continue;
      const [u0, v0, u1, v1] = stripUv(Math.floor(noise2(q * 1.3 + own, s + 5) * STRIPS));
      const at = (e: number, o: number): V3 => {
        const j = wrap(q + e, n);
        const d = s * (half + o);
        return [t.x[j] - t.tz[j] * d, groundY(t, j * DS, d) + 0.03, t.z[j] + t.tx[j] * d];
      };
      logos.push([q, s]);
      for (let e = 0; e < 8; e += 2) {
        const f = (p: number): number => (s < 0 ? u0 + (u1 - u0) * (p / 8) : u1 - (u1 - u0) * (p / 8));
        // Face up on either side of the road.
        const [near, far, lo, hi] = s < 0 ? [2, 4.4, v1, v0] : [4.4, 2, v0, v1];
        boards.at(q).quad(at(e, near), at(e + 2, near), at(e + 2, far), at(e, far), [0.46, 0.5, 0.42], 1, 0, [f(e), lo, f(e + 2), lo, f(e + 2), hi, f(e), hi], [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]);
      }
    }
    if (Math.abs(t.k[i]) < 0.002) banner(i, 6, side as 1 | -1, 0.35, street ? 1.0 : 0.98, Math.floor(noise2(i + own, 1.5) * STRIPS), 0.9);
    // There were posts here once that took two numbers each, and every tree since stands where the ones after them put it.
    const p = beside(t, i, -side as 1 | -1, 2.6, 0);
    if (!street && clear(p[0], p[2], 1)) for (let e = 0; e < 2; e++) rng();
  }

  // The marshals, with everything they need to get a car out of the way, and the photographers who hope for one.
  const kit = { t, P, slender: (i: number) => slender.at(i), heading, lite: quality.lite };
  const [flagmen, watched]: [number[], [number, number, number][]] = [[], []];
  for (const p of posts) {
    buildPost(kit, p, local.post);
    flagmen.push(people.length);
    people.push(...crewOf(kit, p, local.post, people.length));
    const at = beside(t, p.i, p.side, 1.8, 0);
    clutter.push([at[0], at[2], 13]);
    // Nobody can see a flag behind a tree.
    for (const back of [0, 6, 12, 20, 30]) {
      const q = beside(t, p.i - back, p.side, 2, 0);
      watched.push([q[0], q[2], back ? 3 : 4.5]);
    }
  }
  if (!street) {
    const slow = t.corners.filter(c => c.radius < 110 && !inTunnel(c.apex)).sort((x, y) => x.radius - y.radius);
    let [bays, cameras] = [0, 0];
    for (const c of slow) {
      const outer = -c.dir as 1 | -1;
      if (outer === pits && [c.apex, c.to, c.to + 12].some(byPits)) continue;
      const by = c.to + 4;
      if (cameras < (quality.lite ? 3 : 5) && posts.every(p => Math.abs(gapTo(by, p.i, n)) > 6)) {
        people.push(...photographers(kit, by, outer, people.length));
        cameras++;
      }
      // Room for a lorry on level ground beyond the rail, past the end of the bend.
      const i = c.to + 14;
      const spot = (ahead: number, out: number): V3 => {
        const q = beside(t, i + ahead, outer, out, 0);
        return [q[0], landAt(q[0], q[2]), q[2]];
      };
      if (bays >= (quality.lite ? 3 : 5)) continue;
      const corners = [spot(-3, 3.5), spot(3, 3.5), spot(3, 9), spot(-3, 9)];
      const [lo, hi] = [Math.min(...corners.map(q => q[1])), Math.max(...corners.map(q => q[1]))];
      if (hi - lo > 1 || corners.some(q => !clear(q[0], q[2], 1.5) || wet(q[0], q[2]))) continue;
      bays++;
      crane(P(i), spot(0, 6.2), heading(i) + Math.PI + outer * 0.35, 10.5);
      tender(P(i), spot(-6, 3.4), heading(i - 6) + (bays % 2 ? Math.PI : 0), local.post.second);
      for (let e = 0; e < 4; e++) cone(P(i), spot(e * 2 - 3, 2 + (e % 2) * 0.3));
      const m = spot(0, 6);
      clutter.push([m[0], m[2], 16]);
      for (const q of [m, spot(-6, 3.4), spot(4, 3)]) watched.push([q[0], q[2], 7]);
    }
  }
  const marshals = createMarshals(t, posts);

  await breathe();
  // Town: blocks along the road, then up the hill behind.
  buildings(site);
  if (def.tunnel) buildTunnel(t, P, i => facade.at(i), wet);
  if (def.street === 'riviera') {
    const riviera = true;
    const PAINT: V3[] = riviera
      ? [[1, 0.86, 0.62], [1, 0.74, 0.55], [0.98, 0.93, 0.82], [0.96, 0.68, 0.5], [1, 0.9, 0.7], [0.92, 0.88, 0.84]]
      : [[0.8, 0.72, 0.62], [0.86, 0.86, 0.88], [0.72, 0.56, 0.46], [0.9, 0.86, 0.78]];
    const fronts: Front[] = [];
    const block = (x: number, z: number, a: number, l: number, w: number, floors: number, soup: Soup, roofs: Soup, side: 1 | -1, from: number, to: number, gap: number): boolean => {
      const c = Math.cos(a);
      const s = Math.sin(a);
      const at = (p: number, q: number): number[] => [x + c * p * l * 0.5 - s * q * w * 0.5, z + s * p * l * 0.5 + c * q * w * 0.5];
      const foot = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
      for (const p of [-1, -0.5, 0, 0.5, 1]) for (const q of [-1, 0, 1]) {
        const v = at(p, q);
        const k = cellOf(v[0], v[1]);
        if (!clear(v[0], v[1], 2.2) || k < 0 || wet(v[0], v[1])) return false;
      }
      claim(foot);
      // The flats start above a floor of shops, which stands on the pavement at its highest.
      const pave = fallOf(t, from, to, side, side < 0);
      const street = Math.max(...[0, 0.25, 0.5, 0.75, 1].map(pave)) + 4.1;
      const low = Math.min(...foot.map(p => landAt(p[0], p[1])), pave(0), pave(1)) - 1.5;
      const ground = street - Math.ceil((street - low) / 3) * 3;
      const top_ = street + (floors - 1) * 3;
      const tall = top_ - ground;
      const tint = PAINT[Math.floor(rng() * PAINT.length)];
      const tile = riviera ? (rng() < 0.9 ? Math.floor(rng() * 3) : FRONT.flats) : rng() < 0.6 ? 3 : Math.floor(rng() * 3);
      for (let k = 0; k < 4; k++) {
        const p = foot[k];
        const q = foot[(k + 1) % 4];
        if (k === (side > 0 ? 0 : 2)) {
          front(soup, p, q, [street, street], [top_, top_], tile, tint);
          shops(roofs, p, q, [s * side, -c * side], pave, low, street, rng, quality.lite);
          fronts.push({ p, q, out: [s * side, -c * side], first: street, floors: floors - 1, i: from });
        } else {
          front(soup, p, q, [ground, ground], [top_, top_], tile, tint);
          plinth(roofs, p, q, landAt, 1, [0.47, 0.42, 0.335]);
        }
      }
      pavement(t, roofs, from, to, side, gap + 0.6);
      const y = ground + tall;
      if (riviera && tile < 3 && rng() < 0.75) {
        // Terracotta, hipped.
        const e = 0.7;
        const o = (p: number, q: number, up: number, k: number): V3 => {
          const v = [x + c * p * (l * 0.5 * k + e * (k === 1 ? 1 : 0)) - s * q * (w * 0.5 * (k === 1 ? 1 : 0.02) + e * (k === 1 ? 1 : 0)), z + s * p * (l * 0.5 * k + e * (k === 1 ? 1 : 0)) + c * q * (w * 0.5 * (k === 1 ? 1 : 0.02) + e * (k === 1 ? 1 : 0))];
          return [v[0], y + up, v[1]];
        };
        const rr = Math.max(0.12, 1 - w / l);
        const t0: V3 = [0.42 + rng() * 0.08, 0.17, 0.085];
        const top = w * 0.2;
        roofs.quad(o(-1, 1, 0, 1), o(1, 1, 0, 1), o(1, 1, top, rr), o(-1, 1, top, rr), t0, 0.85);
        roofs.quad(o(1, -1, 0, 1), o(-1, -1, 0, 1), o(-1, -1, top, rr), o(1, -1, top, rr), t0, 0.85);
        roofs.quad(o(1, 1, 0, 1), o(1, -1, 0, 1), o(1, -1, top, rr), o(1, 1, top, rr), t0, 0.85);
        roofs.quad(o(-1, -1, 0, 1), o(-1, 1, 0, 1), o(-1, 1, top, rr), o(-1, -1, top, rr), t0, 0.85);
      } else {
        roofs.box(x, y - 0.05, z, a, l + 0.7, 0.55, w + 0.7, [0.6, 0.57, 0.52], 0.9, 0, false);
        roofs.box(x + roll(-2, 2), y + 0.4, z + roll(-2, 2), a, l * 0.3, 2.4, w * 0.35, [0.5, 0.49, 0.47]);
        if (rng() < 0.4) roofs.box(x + roll(-4, 4), y + 0.4, z + roll(-3, 3), a, 2, 1.2, 1.6, [0.35, 0.36, 0.38], 0.5, 0.5);
      }
      shade(foot, tall);
      return true;
    };
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < n; ) {
        const l = 12 * (rng() < 0.45 ? 2 : 1);
        const step = Math.ceil(l / DS / 2);
        const mid = i + step;
        const w = roll(11, 15);
        const gap = riviera ? roll(3, 6) : roll(9, 16);
        const p = beside(t, mid, side, gap + w / 2, 0);
        const ok = !inTunnel(mid) && (riviera || rng() < 0.5) && block(p[0], p[2], heading(mid), l - 0.4, w, riviera ? Math.floor(roll(4, 8.9)) : Math.floor(roll(2, 7.9)), facade.at(mid), P(mid), side, i, i + step * 2, gap);
        i += ok ? step * 2 : 4;
      }
    }
    balconies(fronts, crowd, props, (def.street === 'riviera' ? 0.2 : 0.09) * (quality.lite ? 0.45 : 1));
  }

  // Boats: a harbour full of them at Monaco, a few wherever else there is water enough.
  {
    const harbour = riviera(def.street);
    // By where they lie and not by the stretch of road they were found from: a boat over the bay has little of it to be seen, and one far off made a stretch as wide as the circuit.
    const afloat = new Map<string, Soup>();
    const water = (x: number, z: number): Soup => {
      const key = `${Math.floor(x / BERTH)},${Math.floor(z / BERTH)}`;
      return afloat.get(key) ?? afloat.set(key, new Soup()).get(key)!;
    };
    const moored: V3[] = [];
    /** On one boat in two near enough to see the race from, people are watching it. */
    const party = (x: number, z: number, level: number, a: number, len: number): void => {
      const c = cellOf(x, z);
      const k = Math.round(x * 7 + z * 3);
      if (!harbour || c < 0 || who[c] < 0 || near[c] > 120 || len < 9 || hash01(k, 61) < 0.45) return;
      // Behind the cabin, or on the roof of the first deck of one that is large enough to have more (`harbour.ts`).
      const up = len > 16;
      const aft = (up ? 0.36 : 0.4) * len;
      const deck = (len * 0.1 + 0.35) * 0.8 + (up ? (Math.min(2.3, len * 0.09) + 0.25) * 0.88 : 0);
      aboard(crowd.at(who[c]), x - Math.cos(a) * aft, level + deck + 0.05, z - Math.sin(a) * aft, len * 0.17, [t.x[who[c]], t.z[who[c]]], k);
      mats.mood.boats.push(x, z);
    };
    if (harbour) {
      // Pontoons, with the smaller boats stern to them down both sides.
      const run = 0.7 + Math.PI / 2;
      const [ux, uz] = [Math.cos(run), Math.sin(run)];
      for (let k = 0, laid = 0; k < 1500 && laid < 9; k++) {
        const i = Math.floor(rng() * n);
        const p = beside(t, i, rng() < 0.5 ? -1 : 1, 20 + rng() * 150, 0);
        const long = roll(36, 64);
        const lv = land.waterAt(clamp(Math.round((p[0] - land.x0) / land.step), 0, land.nx - 1), clamp(Math.round((p[2] - land.z0) / land.step), 0, land.nz - 1));
        let open = lv !== null;
        for (let e = -long / 2 - 4; open && e <= long / 2 + 4; e += 6) for (const w of [-15, 0, 15]) {
          const [x, z] = [p[0] + ux * e - uz * w, p[2] + uz * e + ux * w];
          const c = cellOf(x, z);
          if (c < 0 || near[c] < 16 || !wet(x, z) || moored.some(m => Math.hypot(m[0] - x, m[2] - z) < m[1] * 0.5 + 6)) { open = false; break; }
        }
        if (!open || lv === null) continue;
        laid++;
        water(p[0], p[2]).box(p[0], lv + 0.1, p[2], run, long, 0.45, 2.2, [0.42, 0.38, 0.32], 0.85);
        for (let e = -long / 2; e <= long / 2; e += 9) for (const w of [-1.2, 1.2]) water(p[0], p[2]).pole(p[0] + ux * e - uz * w, lv - 0.5, p[2] + uz * e + ux * w, 0.13, 2.2, [0.5, 0.5, 0.48], 0.7, 0, 6);
        for (let e = -long / 2 + 2.4; e < long / 2 - 1; e += 4.3) for (const w of [-1, 1]) {
          if (rng() < 0.14) continue;
          const len = roll(9, 14.5);
          const reach = w * (1.9 + len / 2);
          const lie = run + (w * Math.PI) / 2 + roll(-0.03, 0.03);
          yacht(water(p[0], p[2]), p[0] + ux * e - uz * reach, p[2] + uz * e + ux * reach, lv, lie, len, rng);
          party(p[0] + ux * e - uz * reach, p[2] + uz * e + ux * reach, lv, lie, len);
        }
        for (let e = -long / 2; e <= long / 2; e += 8) moored.push([p[0] + ux * e, 34, p[2] + uz * e]);
      }
    }
    for (let k = 0, out = 0; k < 1600 && out < (harbour ? 60 : 10); k++) {
      const i = Math.floor(rng() * n);
      const p = beside(t, i, rng() < 0.5 ? -1 : 1, 12 + rng() ** 1.4 * 260, 0);
      const c = cellOf(p[0], p[2]);
      if (c < 0 || near[c] < 24 || [[0, 0], [16, 0], [-16, 0], [0, 16], [0, -16]].some(([a, b]) => !wet(p[0] + a, p[2] + b))) continue;
      const lv = land.waterAt(clamp(Math.round((p[0] - land.x0) / land.step), 0, land.nx - 1), clamp(Math.round((p[2] - land.z0) / land.step), 0, land.nz - 1));
      if (lv === null) continue;
      const level = lv;
      const len = harbour ? 8 + 20 * rng() ** 1.6 : roll(5, 9);
      if (!clear(p[0], p[2], len * 0.7) || moored.some(m => Math.hypot(m[0] - p[0], m[2] - p[2]) < (m[1] + len) * 0.5)) continue;
      out++;
      moored.push([p[0], len, p[2]]);
      // Boats at anchor all lie to the same wind.
      const a = harbour ? 0.7 + (rng() < 0.12 ? Math.PI : 0) + roll(-0.22, 0.22) : heading(i) + (rng() < 0.7 ? Math.PI / 2 : roll(0, 6));
      yacht(water(p[0], p[2]), p[0], p[2], level, a, len, rng);
      party(p[0], p[2], level, a, len);
    }
    if (street) {
      const edge = quay([x0, z0, x0 + (nx - 1) * GRID, z0 + (nz - 1) * GRID], 5, (x, z) => behind(x, z) > 1.5 && wet(x, z), (x, z) => behind(x, z) > 0.5, levelAt, water);
      const tex = painted(new THREE.DataTexture(edge.map, edge.w, edge.d, THREE.RedFormat));
      tex.minFilter = tex.magFilter = THREE.LinearFilter;
      tex.unpackAlignment = 1;
      tex.needsUpdate = true;
      map.quay.value = tex;
      map.quayBox.value.set(x0 - 2.5, z0 - 2.5, 1 / (edge.w * 5), 1 / (edge.d * 5));
    }
    for (const soup of afloat.values()) add(soup.geometry(), mats.props, true);
  }

  // The teams' lorries, side by side on the flat yards of the paddock. Their places come from the map, so no other draw shifts.
  if (!street) {
    const parked: number[][] = [];
    for (let i = 0; i < n && parked.length < 6; i += 10) for (const side of [-1, 1] as const) for (const out of [12, 22, 34, 48]) {
      const along = heading(i);
      const [ux, uz] = [Math.cos(along), Math.sin(along)];
      const c = beside(t, i, side, out + 8, 0);
      if (parked.length >= 6 || parked.some(q => Math.hypot(q[0] - c[0], q[1] - c[2]) < 130)) continue;
      const row = 3 + Math.floor(noise2(i * 0.7, out) * 4);
      // Room for the whole row, all of it yard and nearly level.
      const spot = (e: number, f: number): [number, number] => [c[0] + ux * e - uz * f, c[2] + uz * e + ux * f];
      const level = landAt(c[0], c[2]);
      let fits = true;
      for (let e = -row * 2.4; fits && e <= row * 2.4; e += 2.4) for (let f = -9; f <= 9; f += 3) {
        const [x, z] = spot(e, f);
        const kind = land.coverAt(x, z);
        if ((kind !== COVER.yard && kind !== COVER.paved) || !clear(x, z, 3) || Math.abs(landAt(x, z) - level) > 0.5) fits = false;
      }
      if (!fits) continue;
      parked.push([c[0], c[2]]);
      for (let k = 0; k < row; k++) shade([[-1.25, -7.8], [1.25, -7.8], [1.25, 7.8], [-1.25, 7.8]].map(([e, f]) => spot((k - (row - 1) / 2) * 4.6 + e, f)), 3.9);
      claim([spot(-row * 2.4, -9), spot(row * 2.4, -9), spot(row * 2.4, 9), spot(-row * 2.4, 9)]);
      for (let k = 0; k < row; k++) {
        const e = (k - (row - 1) / 2) * 4.6;
        const die = noise2(i + k * 3.1, out + 7);
        const paint = LIVERIES[(row + i + Math.floor(k / 2)) % LIVERIES.length];
        const a = along + Math.PI / 2;
        const lorry = P(i);
        const put = (f: number, r: number, up: number, l: number, tall: number, w: number, colour: V3, rough = 0.5, metal = 0.1): void => {
          const [x, z] = spot(e + r, f);
          lorry.box(x, landAt(...spot(e, 0)) + up, z, a, l, tall, w, colour, rough, metal, false);
        };
        const shift = (die - 0.5) * 1.2;
        put(shift - 1.6, 0, 1.2, 12.4, 2.75, 2.5, paint, 0.4);
        put(shift - 1.6, 0, 1.2, 12.44, 0.14, 2.54, [0.4, 0.41, 0.43], 0.4, 0.5);
        put(shift - 0.9, 0, 0.5, 5.4, 0.72, 2.36, paint, 0.45);
        // The cab: a gap behind it, the roof leaning up to the trailer, dark glass, a pale bumper.
        put(shift + 5.4, 0, 0.8, 4, 0.3, 1.1, [0.05, 0.05, 0.06]);
        put(shift + 6.45, 0, 0.85, 1.95, 2.35, 2.42, paint, 0.35);
        put(shift + 6.15, 0, 3.2, 1.3, 0.55, 2.2, paint, 0.4);
        put(shift + 6.85, 0, 2.02, 1.24, 0.86, 2.3, GLASS.color, 0.12);
        put(shift + 6.95, 0, 2.02, 0.62, 0.8, 2.46, GLASS.color, 0.12);
        put(shift + 6.7, 0, 0.45, 1.66, 0.42, 2.46, [0.45, 0.45, 0.44], 0.5);
        for (const f of [-6.6, -5.45, -4.3, 4.2, 6.4]) for (const r of [1, -1]) {
          const hub = landAt(...spot(e, 0)) + 0.5;
          const rim = (at: number, big: number, colour: V3): void => {
            const p = Array.from({ length: 8 }, (_, q): V3 => {
              const [x, z] = spot(e - r * at, shift + f + r * Math.cos((q + 0.5) * 0.7854) * big);
              return [x, hub + Math.sin((q + 0.5) * 0.7854) * big, z];
            });
            for (const [k0, k1, k2, k3] of [[0, 1, 2, 3], [0, 3, 4, 7], [4, 5, 6, 7]]) lorry.quad(p[k0], p[k1], p[k2], p[k3], colour, 0.9);
          };
          put(shift + f, -r * 1.05, 0.12, 0.76, 0.78, 0.36, [0.02, 0.02, 0.022], 0.95);
          rim(1.25, 0.5, [0.02, 0.02, 0.022]);
          rim(1.27, 0.24, [0.4, 0.4, 0.42]);
        }
        const [u0, v0, u1, v1] = stripUv((i + Math.floor(k / 2) * 5) % STRIPS);
        for (const r of [1, -1]) {
          const y = landAt(...spot(e, 0)) + 1.75;
          const [p, q] = [spot(e - r * 1.262, shift - 1.6 - r * 6), spot(e - r * 1.262, shift - 1.6 + r * 6)];
          boards.at(i).quad([p[0], y, p[1]], [q[0], y, q[1]], [q[0], y + 1.5, q[1]], [p[0], y + 1.5, p[1]], [0.9, 0.9, 0.9], 0.5, 0, [u0, v1, u1, v1, u1, v0, u0, v0]);
        }
      }
    }
  }

  visitors(site, parkings(site, (x, z) => clear(x, z, 4) && !wet(x, z)), o => scene.add(o));
  hangUp(written, t, vacant, boards);
  rails.meshes(mats.rail, scene, true, true, send);
  slender.meshes(mats.props, scene, false, true, send);
  for (const soup of rooms.values()) add(soup.geometry(), mats.props);
  signs.meshes(mats.signs, scene, true, true, send);
  facade.meshes(mats.facade, scene, true, true, send);
  for (const m of fence.meshes(mats.fence, scene, false, true, send)) m.renderOrder = 4;

  await breathe();
  // ---- trees -------------------------------------------------------------------
  const grown: Planted[] = [];
  const leafShade = blob(rng);
  /** Whether a stand looks out over this place at the road: nobody sells seats behind a tree. */
  const screens = (x: number, z: number): boolean => {
    const c = cellOf(x, z);
    const i = c < 0 ? -1 : who[c];
    if (i < 0 || near[c] > 60) return false;
    const away = Math.atan2(z - t.z[i], x - t.x[i]);
    for (const turn of [0, -0.35, 0.35, -0.7, 0.7]) {
      for (let out = 4; out <= 40; out += 4) if (stands.has(cell(x + Math.cos(away + turn) * out, z + Math.sin(away + turn) * out))) return true;
    }
    return false;
  };
  /** Whether a tree whose boughs reach that far would hang over a slip road, where a driver has to find a way in between barriers. */
  const slips: number[][] = [];
  for (const [a, b] of [[L.open, L.lane], [L.out, L.shut]]) for (let q = Math.floor(a / DS) - 5; q * DS < b; q += 3) slips.push(flat(q, pits, laneEdge(t, q * DS)));
  const shades = (x: number, z: number, wide: number): boolean => slips.some(p => Math.hypot(p[0] - x, p[1] - z) < wide);
  const plant = (px: number, pz: number, kind: TreeKind | 'shrub', grow = 1, exactly = 0): void => {
    const spec = SIZE[kind];
    const tall = exactly || roll(spec.h[0], spec.h[1]) * grow;
    let [x, z] = [px, pz];
    // Any other crown passes over the barrier, but a willow's hangs down to the grass on the far side of it.
    const want = tall * spec.r + 1;
    if (kind === 'willow' && behind(x, z) < want) {
      const { i, dist } = t.nearest(x, z);
      if (i < 0 || dist < 1) return;
      const push = (want - behind(x, z)) / dist;
      [x, z] = [x + (x - t.x[i]) * push, z + (z - t.z[i]) * push];
      if (!clear(x, z, want - 1.5) || wet(x, z)) return;
    }
    if (tall > 3) for (let k = 0; k < 16; k++) {
      const out = tall * spec.r * (k % 2 ? 0.5 : 1);
      if (stands.has(cell(x + Math.cos(k * 0.393) * out, z + Math.sin(k * 0.393) * out))) return;
    }
    // The longest boughs reach half as far again as the crown is drawn on the ground.
    if (tall > 3 && (screens(x, z) || shades(x, z, tall * spec.r * 1.6 + 1))) return;
    const y = site.groundAt(x, z);
    // Trees nobody ever drives close to are photographs all the time: in a wood that is all but the first few rows.
    const c = cellOf(x, z);
    const [tone, yaw] = [rng(), rng() * Math.PI * 2];
    if (watched.some(([a, b, r]) => Math.abs(a - x) < r + tall * spec.r && Math.hypot(a - x, b - z) < r + tall * spec.r * 0.6)) return;
    grown.push({ x, y: y - 0.05, z, tall, kind, tone, yaw, far: c < 0 || who[c] < 0 || near[c] > Math.max(t.wallL[who[c]], t.wallR[who[c]]) + (land.coverAt(x, z) === COVER.wood ? 26 : 65) });
    const r = tall * spec.r;
    g.globalCompositeOperation = 'multiply';
    // Its shadow: from the trunk out along the light, and the dark beneath it.
    const seen = cellOf(x, z) >= 0;
    if (shadeRun && tall > 3 && seen) {
      const len = Math.hypot(shx, shz) * tall;
      g.save();
      g.translate(x, z);
      g.rotate(Math.atan2(shz, shx));
      g.globalAlpha = 0.92;
      g.drawImage(leafShade, len * 0.12, -r * 0.95, Math.max(len, r * 1.6), r * 1.9);
      g.restore();
    }
    if (tall > 3 && seen) {
      g.globalAlpha = 0.6;
      g.drawImage(leafShade, x - r * 0.9, z - r * 0.9, r * 1.8, r * 1.8);
      g.globalAlpha = 1;
    }
  };
  const from = (mix: Planting, at: number): TreeKind => {
    const kinds = Object.entries(mix) as [TreeKind, number][];
    let left = at * kinds.reduce((sum, k) => sum + k[1], 0);
    return (kinds.find(k => (left -= k[1]) < 0) ?? kinds[0])[0];
  };
  const pick = (): TreeKind => from(def.planted, rng());
  // A wood is made of stands: mostly one kind for some way, then mostly another.
  const wild = (x: number, z: number): TreeKind =>
    from(def.woods, rng() < 0.35 ? rng() : noise2(Math.floor((x + 14 * Math.sin(z / 23)) / 55), Math.floor((z + 14 * Math.sin(x / 31)) / 55)));
  const native = (x: number, z: number, kind: number): TreeKind => (kind === COVER.wood || kind === COVER.scrub ? wild(x, z) : pick());
  const PITCH = 8.5;
  const sow = (z: number): void => {
    for (let x = x0 + 10; x < x0 + (nx - 1) * GRID - 10; x += PITCH) {
      const qx = x + roll(-3.6, 3.6);
      const qz = z + roll(-3.6, 3.6);
      const k = cellOf(qx, qz);
      if (k < 0) continue;
      const out = near[k];
      const kind = land.coverAt(qx, qz);
      if (kind === COVER.water || kind === COVER.paved) continue;
      // Woods where the woods are, thick at the edge the driver sees; a garden tree here and there in town.
      const thick = kind === COVER.wood ? (out < 70 ? 0.95 : out < 140 ? 0.6 : 0.32) : kind === COVER.scrub ? 0.12 : kind === COVER.town ? 0.05 : kind === COVER.yard || kind === COVER.field ? 0.008 : out < 90 ? 0.02 + def.forest * 0.05 : 0.012;
      const tilt = def.street === 'riviera' ? Math.hypot(landAt(qx + 5, qz) - landAt(qx - 5, qz), landAt(qx, qz + 5) - landAt(qx, qz - 5)) : 0;
      const slopes = tilt > 4.2;
      // Undergrowth: along the edge of a wood, and all over a bank in Monte Carlo.
      if (rng() < quality.trees * (tilt > 1.6 ? 0.8 : kind === COVER.wood && out < 75 ? 0.55 : 0)) {
        const [ux, uz] = [x + roll(-4.2, 4.2), z + roll(-4.2, 4.2)];
        if (behind(ux, uz) > 1.6 && clear(ux, uz, 1.4) && !wet(ux, uz)) plant(ux, uz, 'shrub', roll(0.55, 1.1));
      }
      if (slopes && rng() < 0.62) {
        if (clear(qx, qz, 2.5)) plant(qx, qz, rng() < 0.5 ? 'shrub' : wild(qx, qz), roll(0.55, 0.85));
        continue;
      }
      const want = thick * (0.35 + 0.65 * quality.trees);
      const die = rng();
      if (die > want) {
        if (((out < 50 && !street && die > 0.985) || (kind === COVER.scrub && die > 0.8)) && clear(qx, qz, 3)) plant(qx, qz, 'shrub');
        continue;
      }
      if (out < 60 ? !clear(qx, qz, kind === COVER.wood ? 4 : 7) : taken.has(cell(qx, qz))) continue;
      plant(qx, qz, native(qx, qz, kind), out > 160 ? 1.15 : 1);
    }
  };
  for (let z = z0 + 10; z < z0 + (nz - 1) * GRID - 10; z += PITCH) sow(z);
  // Every tree somebody mapped.
  for (let k = 0; k < land.trees.length; k += 2) {
    const [x, z] = [land.trees[k] / 10, land.trees[k + 1] / 10];
    if (cellOf(x, z) >= 0 && clear(x, z, 1.5) && !wet(x, z)) plant(x, z, native(x, z, land.coverAt(x, z)), 0.85);
  }
  // And the woods that go on past the edge of the fine ground.
  for (let z = land.z0 + 8; z < land.z1; z += 17) {
    for (let x = land.x0 + 8; x < land.x1; x += 17) {
      const qx = x + roll(-8, 8);
      const qz = z + roll(-8, 8);
      if (cellOf(qx, qz) >= 0) continue;
      const kind = land.coverAt(qx, qz);
      if (rng() < (kind === COVER.wood ? 0.6 : kind === COVER.town ? 0.12 : kind === COVER.water || kind === COVER.paved ? 0 : 0.02) * quality.trees) plant(qx, qz, native(qx, qz, kind), kind === COVER.wood ? 1.45 : 1.1);
    }
  }
  for (const [x, z, kind, tall] of wayside) plant(x, z, kind, 1, tall);
  // A street circuit is planted by a gardener, in rows.
  if (street) {
    for (let i = 0; i < n; i += 7) {
      for (const side of [-1, 1] as const) {
        // The board that points into the pits is not to be hunted for behind a trunk.
        if (side === pits && fromLine(t, wrap(i, n) * DS) > L.off - 100 && fromLine(t, wrap(i, n) * DS) < L.lane) continue;
        const p = beside(t, i, side, 1.9, 0);
        if (inTunnel(i) || rng() < 0.45 || !clear(p[0], p[2], 1.4)) continue;
        plant(p[0], p[2], pick(), 0.8);
      }
    }
  }
  // Between the trees, once they are all planted: people on the banks, and what a race weekend brings with it.
  {
    const lot = (x: number, z: number): number => Math.floor(x / 2) * 8192 + Math.floor(z / 2);
    const trunks = new Set(grown.map(p => lot(p.x, p.z)));
    const site = { t, lite: quality.lite, things: props, landAt, free: (x: number, z: number) => clear(x, z, 1.2) && !wet(x, z) && !trunks.has(lot(x, z)) };
    const seated = (i: number, side: 1 | -1): boolean => stands.has(cell(beside(t, i, side, 9, 0)[0], beside(t, i, side, 9, 0)[2]));
    const busy = street ? [] : yard({ ...site, shows: boards, uv: flatUv('lap'), seated, man: filming });
    for (const p of busy) clutter.push([p[0], p[2], 9]);
    banks({ ...site, people: crowd, flags: aloft, free: (x, z) => site.free(x, z) && busy.every(p => Math.hypot(p[0] - x, p[2] - z) > 4.5) });
  }
  mats.mood.torches = torches(aloft, house);
  if (aloft.spots.length) {
    const cloth = new Soup();
    fly(aloft, cloth, { x: t.x[0], z: t.z[0] }, quality.lite ? 0.5 : 1);
    // One draw for all of them round the circuit, and none that a list of what is to be seen has to know.
    const flags = add(cloth.geometry(), mats.flags, false, false);
    flags.frustumCulled = false;
    flags.userData.moves = true;
  }
  props.meshes(mats.props, scene, true, true, send);
  boards.meshes(mats.boards, scene, true, true, send);
  crowd.meshes(mats.crowd, scene, false, true, send);
  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const grove = createGrove(renderer, assets.trees, mats, sky, Boolean(def.wet), grown, quality);
  scene.add(grove.group);
  release = () => (grove.dispose(), unbuilt());
  // Grass that stands up: tufts along the verges, thicker at the foot of the barriers.
  for (let from = 0; from < n; from += CHUNK) {
    const spots: number[] = [];
    const to = Math.min(n, from + CHUNK);
    for (let q = 0; q < (to - from) * 9 * quality.trees; q++) {
      const s = from + rng() * (to - from);
      const i = Math.floor(s) % n;
      const side = rng() < 0.5 ? -1 : 1;
      const wall = (side < 0 ? t.wallL : t.wallR)[i];
      if (street || (side < 0 ? t.trapL : t.trapR)[i] || inTunnel(i) || (side === pits && byPits(i))) continue;
      const kerb = (side < 0 ? t.kerbL : t.kerbR)[i] ? KERB_WIDTH : 0;
      const lo = half + 0.25 + kerb;
      if (wall - lo < 1) continue;
      const foot = rng() < 0.4;
      const o = foot ? wall - 0.1 - rng() * 0.5 : lo + rng() ** 1.7 * (wall - lo - 0.4);
      const d = side * o;
      if (onLogo(i, d)) continue;
      const f = s - Math.floor(s);
      const j = wrap(i + 1, n);
      spots.push(t.x[i] + (t.x[j] - t.x[i]) * f - t.tz[i] * d, groundY(t, s * DS, d) - 0.03, t.z[i] + (t.z[j] - t.z[i]) * f + t.tx[i] * d, (foot ? 0.34 : 0.17) * (0.7 + rng() * 0.8));
    }
    if (!spots.length) continue;
    short.push([add(sprout(quad, spots), mats.tufts, false, true), 120]);
  }
  await breathe();
  // Reeds and rough grass where a lake or a river meets its bank.
  if (!street) {
    const beds = new Map<string, number[]>();
    const step = quality.trees > 0.7 ? 1.5 : 2.4;
    const bed = (x: number): void => {
      for (let z = z0; z < z0 + (nz - 1) * GRID; z += step) {
        const c = cellOf(x, z);
        if (c < 0 || near[c] < 14 || noise2(x / 26, z / 26) < 0.3) continue;
        const level = levelAt(x, z);
        if (level === null || !(wet(x, z) || wet(x + 9, z) || wet(x - 9, z) || wet(x, z + 9) || wet(x, z - 9))) continue;
        const qx = x + rng() * step;
        const qz = z + rng() * step;
        const y = landAt(qx, qz);
        const up = y - level;
        if (up < -0.45 || up > 0.7 || !clear(qx, qz, 0.8)) continue;
        const key = `${Math.floor(qx / 160)},${Math.floor(qz / 160)}`;
        if (!beds.has(key)) beds.set(key, []);
        beds.get(key)!.push(qx, y - 0.05, qz, (up < 0.25 ? 1.15 : 0.6) * (0.6 + 0.7 * rng()));
      }
    };
    for (let x = x0; x < x0 + (nx - 1) * GRID; x += step) bed(x);
    for (const all of beds.values()) short.push([add(sprout(quad, all), mats.tufts, false, true), 310]);
  }
  squash(painted(map.texture), 'apart').needsUpdate = true;

  const spot: Place = { i: 0, s: 0, d: 0 };
  const sward = quality.sward && !street ? createSward(mats.sward, mats.focus, quality.sward, (x, z) => {
    const c = cellOf(x, z);
    if (c < 0 || who[c] < 0 || near[c] > 60) return null;
    locate(t, x, z, who[c], spot);
    const { i, s, d } = spot;
    const out = Math.abs(d) - half;
    const kerb = (d < 0 ? t.kerbL : t.kerbR)[i] ? KERB_WIDTH : 0;
    if (out < 0.12 + kerb || Math.abs(d) > (d < 0 ? t.wallL : t.wallR)[i] + 0.5 || inTunnel(i) || surfaceAt(t, i, Math.abs(d) < half + 3.2 ? d : d + Math.sign(d) * 0.35) !== 'grass') return null;
    if (d * pits > 0 && byPits(i)) return null;
    if (onLogo(i, d)) return null;
    // Where cars run over it hardly a tuft is left.
    if (out - kerb < BALD.edge - 0.24 * local.kept + BALD.worn * worn[d < 0 ? 0 : 1][i] && Math.abs(x * 37.7 + z * 91.3) % 1 < 0.85) return null;
    return groundY(t, s, d);
  }) : null;
  if (sward) scene.add(sward.mesh);

  // A phone draws the nearest few in full, and the rest of any crew as they are seen from afar.
  assets.figure.most = quality.lite ? 10 : 99;
  assets.figure.wet = Boolean(t.def.wet);
  const folk = createTroupe(assets.figure, Math.max(1, people.length));
  people.forEach(({ pose, suit, trim, hat, team, look, lit }, i) => {
    folk.wear(i, new THREE.Color(...suit), new THREE.Color(...trim), new THREE.Color(...hat), team ? TEAM_IDS.indexOf(team) : -1, look, lit);
    folk.pose(i, pose);
  });
  /** How far off anybody is seen to move, and which way the camera looks. */
  const alive = quality.lite ? 26 : 45;
  const ahead = new THREE.Vector3();
  let before = 0;
  const last = new THREE.Vector3(1e9, 0, 0);
  scene.add(folk.mesh);
  const cloths = createCloths(t, posts, flagmen.map((k, n) => people.slice(k, flagmen[n + 1] ?? k + 2).filter((_, e) => e < (quality.lite && street ? 1 : 2)).map(p => p.pose)), heading, mats.time, quality.lite ? 6 : 10);
  scene.add(cloths.mesh);
  const waving = (k: number, n: number): void => folk.pose(flagmen[k] + n, people[flagmen[k] + n].pose);

  const pools: number[] = [];
  for (let b = 0; b < land.nz; b += 2) {
    for (let a = 0; a < land.nx; a += 2) {
      const level = land.waterAt(a, b);
      const x = land.x0 + a * land.step;
      const z = land.z0 + b * land.step;
      if (level !== null && land.coverAt(x, z) === COVER.water) pools.push(x, z, level);
    }
  }
  // Everything built of quads, near the road or far from it: so much of each is drawn as can be made out.
  const built: THREE.Mesh[] = [];
  // Nothing much smaller than a grain of the shadow map leaves a mark on it.
  const grain = ((92 / quality.shadow) * (quality.lite ? 3.5 : 2.5)) ** 2;
  scene.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry.userData.steps || m.material === mats.crowd) return;
    built.push(m);
    let had = 0;
    m.onBeforeShadow = () => {
      had = m.geometry.drawRange.count;
      m.geometry.drawRange.count = enough(m.geometry, grain);
    };
    m.onAfterShadow = () => void (m.geometry.drawRange.count = had);
  });
  done();
  // Whatever lies still, but for what is drawn over the rest and hides nothing.
  const still: World['still'] = [];
  const moving = new Set<THREE.Object3D>();
  folk.mesh.traverse(o => void moving.add(o));
  scene.traverse(o => {
    const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
    if (!m.isMesh || !m.frustumCulled || m.userData.moves || moving.has(m) || m.material.transparent) return;
    const ball = m.geometry.boundingSphere;
    if (!ball || ball.radius > 4000) return;
    const c = ball.center.clone().applyMatrix4(m.matrix);
    still.push({ mesh: m, thing: { name: m.material.name, x: c.x, y: c.y, z: c.z, r: ball.radius, count: (m.geometry.index?.count ?? 0) + (m.geometry instanceof THREE.InstancedBufferGeometry ? m.geometry.instanceCount : 0) } });
  });
  /** Those that are gone through before the lists are, and have been told already whether anything of them could be made out. */
  const sized = new Set<THREE.Object3D>(built);
  const watch = createWatch(t, still.map(q => q.thing));
  const loose = scene.children.filter(o => !still.some(q => q.mesh === o));
  /** What was left out for the mirror. */
  const spared: THREE.Object3D[] = [];
  /** What is not to be seen from here: a stand behind the trees may throw its shadow as far as the road all the same. */
  const unseen: THREE.Object3D[] = [];
  let lake: number | null = null;
  const gaze = new THREE.Vector3();
  const looked = new THREE.Vector3(1e9, 0, 0);
  const lookedAt = new THREE.Vector3();

  const lit = new THREE.Color(9, 0.35, 0.12);
  const off = new THREE.Color(0.02, 0.003, 0.003);
  for (let k = 0; k < 5; k++) red.light(k, off);
  mats.mood.seats = seatsOf(scene, mats.crowd);
  return {
    scene, surfaces: mats, map, laid: Promise.all([mats.laid(), grove.laid]),
    leafy: (x, z) => grown.some(p => p.tall > 3 && Math.hypot(p.x - x, p.z - z) < 2 + p.tall * 0.5) || clutter.some(([cx, cz, r]) => Math.hypot(cx - x, cz - z) < r),
    lights(count) {
      for (let k = 0; k < 5; k++) red.light(k, k < count ? lit : off);
    },
    marshals, posts,
    pitExit(now) {
      coming = now;
    },
    still,
    look: watch.use,
    cast(now) {
      for (let k = 0; k < unseen.length; k++) unseen[k].visible = now;
    },
    small(from, sharp = 200, half = -1) {
      for (const o of spared) o.visible = true;
      spared.length = 0;
      if (!from) return;
      if (folk.mesh.visible) spared.push(folk.mesh);
      for (const m of worked) if (m.visible) spared.push(m);
      let kept = 0;
      for (let k = 0; k < still.length; k++) {
        const { mesh } = still[k];
        if (!mesh.visible) continue;
        if (watch.spare(k, from, sharp) || (half >= 0 && (mesh.parent === scene ? kept++ % 2 : 1) !== half)) spared.push(mesh);
      }
      // Whatever is not on the lists, the trees above all, goes with the second half.
      if (half === 0) for (const o of loose) if (o.visible) spared.push(o);
      for (const o of spared) o.visible = false;
    },
    update(time, camera, lens, centre, detail, pixels = 1080) {
      assets.figure.view = camera as THREE.PerspectiveCamera;
      const eye = camera.position;
      // How many pixels a metre covers from a metre away, and so what nobody could make out from anywhere.
      const sharp = (pixels / 2) * (lens / 0.62);
      const away = (m: THREE.Mesh): number => {
        const ball = m.geometry.boundingSphere!;
        return Math.max(0, ball.center.distanceTo(eye) - ball.radius);
      };
      for (const m of built) {
        const least = quality.speck * (away(m) / sharp) ** 2;
        const g = m.geometry;
        g.setDrawRange(0, enough(g, least));
        m.visible = g.drawRange.count > 0;
      }
      // Nothing that a hill or a wood hides from this stretch of road is asked for, unless it is near.
      leaveOut(still, watch.look(eye, lens), sized, unseen);
      for (const it of thin) {
        const lot = away(it.mesh) > it.out * lens ? it.far : it.near;
        it.mesh.geometry.setDrawRange(lot[0], lot[1]);
      }
      for (const it of short) if (away(it[0]) >= it[1]) it[0].visible = false;
      grove.update(eye, lens, centre, detail);
      // The teams at work, for as long as there is somebody to see it.
      const dt = clamp(time - before, 0, 0.1);
      before = time;
      camera.getWorldDirection(ahead);
      for (let i = 0; i < people.length; i++) {
        const { pose, act } = people[i];
        if (!act) continue;
        const x = pose.x - eye.x;
        const z = pose.z - eye.z;
        const far = Math.sqrt(x * x + z * z);
        if (far > alive || (far > 4 && x * ahead.x + z * ahead.z < far * 0.2)) continue;
        act(time, dt, centre, assets.figure.went);
        folk.pose(i, pose);
      }
      folk.flush(eye, 240 * quality.sight, quality.lite ? 7.5 : 26 * quality.sight, centre);
      mats.time.value = time;
      // One that has cut to somewhere else has not flown there.
      mats.went.value.copy(eye).sub(last);
      if (mats.went.value.lengthSq() > 144) mats.went.value.set(0, 0, 0);
      mats.pace.value += (mats.went.value.length() - mats.pace.value) * Math.min(1, dt * 8);
      last.copy(eye);
      if (wayOut?.show(coming, time)) folk.pose(flagman, wayOut.marshal);
      cloths.update(marshals.shown, time, eye, waving);
      sward?.update(camera);
    },
    pond(eye) {
      eye.getWorldDirection(gaze);
      const p = eye.position;
      // It is looked for again only once the camera has moved or turned.
      if (looked.distanceToSquared(p) < 36 && gaze.dot(lookedAt) > 0.99) return lake;
      looked.copy(p);
      lookedAt.copy(gaze);
      lake = null;
      let best = 380;
      for (let k = 0; k < pools.length; k += 3) {
        const x = pools[k] - p.x;
        const z = pools[k + 1] - p.z;
        const far = Math.hypot(x, z);
        if (far < best && pools[k + 2] < p.y - 0.3 && (far < 30 || x * gaze.x + z * gaze.z > far * 0.55)) {
          best = far;
          lake = pools[k + 2];
        }
      }
      return lake;
    },
    dispose() {
      scene.traverse(o => {
        (o as THREE.Mesh).geometry?.dispose();
        // Where the copies stand is no part of their shape.
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
      redGlass.dispose();
      manyCast.dispose();
      wear.dispose();
      (cloths.mesh.material as THREE.Material).dispose();
      wayOut?.dispose();
      folk.dispose();
      grove.dispose();
      sward?.dispose();
      hills.dispose();
      mats.dispose();
    }
  };
}

const riviera = (s: string | undefined): boolean => s === 'riviera';

/** A soft, broken blot: the shadow of leaves. Darkens the blue channel only. */
function blob(rng: () => number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  for (let k = 0; k < 90; k++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 46;
    const s = 7 + rng() * 13;
    const x = 64 + Math.cos(a) * r;
    const y = 64 + Math.sin(a) * r;
    const f = g.createRadialGradient(x, y, 0, x, y, s);
    f.addColorStop(0, 'rgba(255,255,20,0.42)');
    f.addColorStop(1, 'rgba(255,255,20,0)');
    g.fillStyle = f;
    g.fillRect(x - s, y - s, s * 2, s * 2);
  }
  return c;
}

/** Cards of grass: x, y, z and height for each. */
function sprout(quad: THREE.BufferGeometry, spots: number[]): THREE.InstancedBufferGeometry {
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, quad.getAttribute(k));
  geo.setAttribute('aTuft', new THREE.InstancedBufferAttribute(new Float32Array(spots), 4));
  geo.instanceCount = spots.length / 4;
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (let i = 0; i < spots.length; i += 4) box.expandByPoint(v.set(spots[i], spots[i + 1], spots[i + 2]));
  geo.boundingSphere = box.expandByScalar(2).getBoundingSphere(new THREE.Sphere());
  return geo;
}

/** The height of the ground as it is drawn, and the level of the water nearest to it: what a shore is worked out from. */
function shoreMap(ground: Float32Array, w: number, d: number, level: (a: number, b: number) => number | null): THREE.DataTexture {
  const px = new Float32Array(w * d * 2);
  for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) {
    const k = b * w + a;
    px[k * 2] = ground[k] - 0.04;
    px[k * 2 + 1] = level(a, b) ?? -9999;
  }
  const map = painted(new THREE.DataTexture(px, w, d, THREE.RGFormat, THREE.FloatType));
  map.needsUpdate = true;
  return map;
}

/** What the ground is made of beyond the barriers, as a picture the ground's shader tints itself with. */
function coverMap(land: Land, def: CircuitDef, open: (x: number, z: number) => boolean, tilt: (x: number, z: number) => number): THREE.DataTexture {
  const px = new Uint8Array(land.cw * land.ch * 4);
  const among = builtUp(land);
  const row = (b: number): void => {
    for (let a = 0; a < land.cw; a++) {
      const x = land.x0 + (a + 0.5) * land.cell;
      const z = land.z0 + (b + 0.5) * land.cell;
      const k = b * land.cw + a;
      // There is no lawn in Monte Carlo to speak of.
      const lawn = land.cover[k] === COVER.grass;
      const kind = lawn && riviera(def.street) ? COVER.yard : lawn && among(k) > CROWDED ? COVER.town : land.cover[k];
      const steep = riviera(def.street) || (kind !== COVER.yard && kind !== COVER.paved) ? 0 : tilt(x, z);
      const [r, gg, bb, much] = coverTint(kind, noise2(x / 190 + 3, z / 190), def, steep, noise2(x / 21, z / 21));
      // Square roots, because dark colours need the steps.
      px[k * 4] = Math.sqrt(r) * 255;
      px[k * 4 + 1] = Math.sqrt(gg) * 255;
      px[k * 4 + 2] = Math.sqrt(bb) * 255;
      px[k * 4 + 3] = open(x, z) ? much * 255 : 0;
    }
  };
  for (let b = 0; b < land.ch; b++) row(b);
  const map = painted(new THREE.DataTexture(px, land.cw, land.ch, THREE.RGBAFormat));
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
