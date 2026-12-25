/**
 * Builds a circuit: road, kerbs, run-off, barriers, stands, trees, buildings
 * and the land it all sits on, from nothing but the pure `Track`. Everything
 * is placed by a seeded roll, so a circuit is the same place on every visit.
 */
import * as THREE from 'three';
import type { Assets } from './assets';
import type { SkyRig } from './sky';
import { Chunks, CHUNK, FRONT, Soup, beside, sweep, wall as front, type Finish, type V3 } from './build';
import { createTroupe, type Pose } from './figure';
import { buildings, countryside, landmarks, stairs, terraces, waters, type Site } from './around';
import { COVER, coverTint, type Land } from './land';
import { createBoards, createFence, hoardingUv, signUv, stripUv, HOARDINGS, STRIPS, STRIP_START } from './boards';
import { createSurfaces, type GroundMap, type Surfaces } from './materials';
import { clamp, seededRng } from '../../engine/math';
import { DS, KERB_WIDTH, gapTo, groundY, noise2, wrap, type Track } from '../track';
import { BASE, speedProfile } from '../car';
import type { Planting, TreeKind } from '../circuits';
import { boxAt, fromLine, gateAt, LANE, PAVED, pitSide } from '../pits';
import { TEAMS } from '../teams';

export interface World {
  scene: THREE.Group;
  surfaces: Surfaces;
  map: GroundMap;
  /** Start lights: how many of the five columns are lit. */
  lights(count: number): void;
  update(time: number, eye: THREE.Vector3): void;
  dispose(): void;
}

/** Where each tree is on the sheet (five to a row), how large its square of the sheet stands in metres, and its crown's radius as a share of that. */
const TILE: Record<TreeKind | 'shrub', { tile: number; h: [number, number]; r: number }> = {
  oak: { tile: 0, h: [14, 20], r: 0.45 },
  maple: { tile: 1, h: [11, 17], r: 0.38 },
  beech: { tile: 2, h: [18, 26], r: 0.27 },
  birch: { tile: 3, h: [12, 18], r: 0.21 },
  poplar: { tile: 4, h: [17, 27], r: 0.11 },
  willow: { tile: 5, h: [10, 15], r: 0.46 },
  umbrella: { tile: 6, h: [11, 18], r: 0.4 },
  cypress: { tile: 7, h: [9, 17], r: 0.1 },
  holm: { tile: 8, h: [7, 12], r: 0.44 },
  olive: { tile: 9, h: [5, 8], r: 0.42 },
  gum: { tile: 10, h: [16, 28], r: 0.28 },
  thorn: { tile: 11, h: [8, 13], r: 0.46 },
  canopy: { tile: 12, h: [14, 21], r: 0.46 },
  parana: { tile: 13, h: [16, 24], r: 0.31 },
  bloom: { tile: 14, h: [8, 13], r: 0.44 },
  sugi: { tile: 15, h: [19, 30], r: 0.16 },
  fir: { tile: 16, h: [16, 27], r: 0.2 },
  pine: { tile: 17, h: [14, 23], r: 0.25 },
  palm: { tile: 18, h: [8, 13], r: 0.24 },
  shrub: { tile: 19, h: [1.3, 2.8], r: 0.45 }
};

const CONCRETE: Finish = { color: [0.46, 0.45, 0.43], rough: 0.9 };
const STEEL: Finish = { color: [0.36, 0.375, 0.39], rough: 0.46, metal: 0.72 };
const STEEL_DARK: Finish = { color: [0.24, 0.25, 0.27], rough: 0.5, metal: 0.7 };
const WHITE: Finish = { color: [0.72, 0.72, 0.7], rough: 0.6 };
const RUBBER: Finish = { color: [0.03, 0.03, 0.033], rough: 0.85 };
const GLASS: Finish = { color: [0.03, 0.045, 0.06], rough: 0.08, metal: 0.4 };
const GLOW = 2;

const GRID = 10;
const MARGIN = 420;

export function createWorld(t: Track, assets: Assets, land: Land, sky: SkyRig, quality: { sheet: number; trees: number }): World {
  const { def, n, half } = t;
  const pits = pitSide(t);
  const scene = new THREE.Group();
  const rng = seededRng(def.name.length * 7919 + n);
  const roll = (a: number, b: number): number => a + (b - a) * rng();

  // ---- the land -----------------------------------------------------------
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  let low = Infinity;
  for (let i = 0; i < n; i++) {
    x0 = Math.min(x0, t.x[i]);
    x1 = Math.max(x1, t.x[i]);
    z0 = Math.min(z0, t.z[i]);
    z1 = Math.max(z1, t.z[i]);
    low = Math.min(low, t.y[i]);
  }
  x0 -= MARGIN;
  z0 -= MARGIN;
  const nx = Math.ceil((x1 + MARGIN - x0) / GRID) + 1;
  const nz = Math.ceil((z1 + MARGIN - z0) / GRID) + 1;
  // Distance to the road and the nearest sample, splatted outward from it.
  const near = new Float32Array(nx * nz).fill(1e9);
  const who = new Int32Array(nx * nz).fill(-1);
  const reach = 34;
  for (let i = 0; i < n; i += 2) {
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

  const wet = (x: number, z: number): boolean => land.coverAt(x, z) === COVER.water;

  const h = new Float32Array(nx * nz);
  const drop = new Float32Array(nx * nz);
  /** Everybody who is not in the crowd: mechanics, marshals, photographers. */
  const people: [Pose, V3, V3, V3][] = [];
  /** `holds` is how far the hands are up in front, for a camera or a flag. */
  const person = (p: V3, a: number, suit: V3, trim: V3, hat: V3, holds = 0): void => {
    const hand = (side: number): V3 => [p[0] + Math.cos(a) * 0.3 - Math.sin(a) * side, p[1] + 1.05 + holds * 0.45, p[2] + Math.sin(a) * 0.3 + Math.cos(a) * side];
    people.push([{ x: p[0], y: p[1], z: p[2], a, hip: 0.925 - 0.04 * holds, lean: 0.04 + holds * 0.12, step: people.length, run: 0, left: holds ? hand(-0.07) : null, right: holds ? hand(0.07) : null }, suit, trim, hat]);
  };
  for (let b = 0; b < nz; b++) {
    for (let a = 0; a < nx; a++) {
      const k = b * nx + a;
      const x = x0 + a * GRID;
      const z = z0 + b * GRID;
      let y = t.heightAt(x, z, land.heightAt(x, z));
      const past = who[k] < 0 ? 99 : near[k] - Math.max(t.wallL[who[k]], t.wallR[who[k]]);
      if (land.sea !== null) y = Math.max(y, land.sea + 0.9);
      if (past > 6 && wet(x, z)) {
        const level = land.waterAt(clamp(Math.round((x - land.x0) / land.step), 0, land.nx - 1), clamp(Math.round((z - land.z0) / land.step), 0, land.nz - 1));
        y = Math.min(y, level ?? y) - 2.2;
      }
      h[k] = y;
      if (who[k] >= 0 && near[k] < 60) {
        const i = who[k];
        const side = -(x - t.x[i]) * t.tz[i] + (z - t.z[i]) * t.tx[i];
        const wall = side < 0 ? t.wallL[i] : t.wallR[i];
        // Under the road and its verges the land steps down out of sight.
        if (near[k] < wall + GRID * 0.75) drop[k] = near[k] < wall ? 2.2 : 0.7;
        const at = fromLine(t, i * DS);
        if (side * pits > 0 && at > LANE.off - 8 && at < LANE.on + 8 && near[k] < wall + PAVED + GRID * 0.7) drop[k] = Math.max(drop[k], 0.8);
      }
    }
  }
  const landAt = (x: number, z: number): number => {
    const u = clamp((x - x0) / GRID, 0, nx - 1.001);
    const v = clamp((z - z0) / GRID, 0, nz - 1.001);
    const a = Math.floor(u);
    const b = Math.floor(v);
    const p = (q: number, r: number): number => h[r * nx + q];
    const y0 = p(a, b) + (p(a + 1, b) - p(a, b)) * (u - a);
    const y1 = p(a, b + 1) + (p(a + 1, b + 1) - p(a, b + 1)) * (u - a);
    return y0 + (y1 - y0) * (v - b);
  };
  const cellOf = (x: number, z: number): number => {
    const a = Math.round((x - x0) / GRID);
    const b = Math.round((z - z0) / GRID);
    return a < 0 || b < 0 || a >= nx || b >= nz ? -1 : b * nx + a;
  };

  // ---- the sheet: gravel, tarmac, sunlight ----------------------------------
  const size = quality.sheet;
  const wide = Math.max((nx - 1) * GRID, (nz - 1) * GRID);
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = size;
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
  const flat = (i: number, side: number, out: number): number[] => {
    const j = wrap(i, n);
    return [t.x[j] - t.tz[j] * side * out, t.z[j] + t.tx[j] * side * out];
  };

  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (const { wide: w, line } of land.roads) {
    // A railway is two lines of gravel; everything else is tarmac.
    g.strokeStyle = w < 0 ? 'rgb(255,0,255)' : 'rgb(0,255,255)';
    g.lineWidth = Math.max(Math.abs(w), 1.5 / px);
    g.beginPath();
    line.forEach(([a, b], k) => (k ? g.lineTo(a, b) : g.moveTo(a, b)));
    g.stroke();
  }
  // Inside the barriers it is the circuit's own ground.
  g.fillStyle = 'rgb(0,0,255)';
  for (let i = 0; i < n; i += 4) poly([flat(i, -1, t.wallL[i] + 1.5), flat(i + 5, -1, t.wallL[wrap(i + 5, n)] + 1.5), flat(i + 5, 1, t.wallR[wrap(i + 5, n)] + 1.5), flat(i, 1, t.wallR[i] + 1.5)]);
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

  // Tarmac where cars leave for the pits and come back.
  {
    const wall = pits < 0 ? t.wallL : t.wallR;
    const ends = [LANE.off, LANE.in + 6, LANE.out - 6, LANE.on].map(m => Math.round(m / DS));
    for (const [a, b] of [[ends[0], ends[1]], [ends[2], ends[3]]]) {
      const p: number[][] = [];
      for (let q = a; q <= b; q++) p.push(flat(q, pits, half - 0.2));
      for (let q = b; q >= a; q--) p.push(flat(q, pits, wall[wrap(q, n)] + 1));
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = 'rgb(0,255,255)';
      poly(p);
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = 'rgb(0,255,0)';
      poly(p);
    }
  }

  // ---- the road --------------------------------------------------------------
  const pace = speedProfile(t, BASE);
  const rubber = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const slow = pace[i] - pace[wrap(i + 6, n)];
    rubber[i] = clamp(0.3 + slow * 0.16 + Math.abs(t.lineK[i]) * 38, 0, 1);
  }
  const inTunnel = (i: number): number => {
    if (!def.tunnel) return 0;
    const s = wrap(i, n) * DS;
    return clamp((s - def.tunnel[0]) / 24, 0, 1) * clamp((def.tunnel[1] - s) / 24, 0, 1);
  };
  const underBridge = (i: number): number => (t.bridge && Math.abs(gapTo(i, t.bridge.under, n)) * DS < half + 3 ? 1 : 0);
  const dark = (i: number): number => 1 - 0.55 * underBridge(i);

  const strip = (
    from: number, to: number, cols: number, at: (i: number, c: number) => { p: V3; road?: number[]; more?: number[]; pool?: number[] }, wide_ = false
  ): THREE.BufferGeometry => {
    const pos: number[] = [];
    const road: number[] = [];
    const more: number[] = [];
    const pool: number[] = [];
    const index: number[] = [];
    for (let i = from; i <= to; i++) {
      for (let c = 0; c < cols; c++) {
        const v = at(i, c);
        pos.push(...v.p);
        if (v.road) road.push(...v.road);
        if (v.more) more.push(...v.more);
        if (v.pool) pool.push(...v.pool);
      }
    }
    for (let i = 0; i < to - from; i++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = i * cols + c;
        const b = a + cols;
        // Offsets grow to the right, samples forward: this winding faces up.
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (road.length) geo.setAttribute('aRoad', new THREE.Float32BufferAttribute(road, 4));
    if (more.length) geo.setAttribute('aMore', new THREE.Float32BufferAttribute(more, 2));
    if (pool.length) geo.setAttribute('aPool', new THREE.Float32BufferAttribute(pool, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();
    if (wide_) geo.computeBoundingSphere();
    return geo;
  };

  const map: GroundMap = { texture: new THREE.CanvasTexture(sheet), box: new THREE.Vector4(x0, z0, 1 / wide, 1 / wide), cover: coverMap(land, def.street, (x, z) => {
    const k = cellOf(x, z);
    return k < 0 || who[k] < 0 || near[k] > Math.max(t.wallL[who[k]], t.wallR[who[k]]) + 7;
  }), coverBox: new THREE.Vector4(land.x0, land.z0, 1 / (land.cw * land.cell), 1 / (land.ch * land.cell)) };
  map.texture.flipY = false;
  map.texture.anisotropy = 4;
  const boardsTex = createBoards(`GRAN PREMI · ${def.name.toUpperCase()}`);
  const mats = createSurfaces(assets, def, sky, map, boardsTex, createFence());
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, cast = false, receive = true): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    return mesh;
  };

  const COLS = [-1, -0.5, 0, 0.5, 1];
  for (let from = 0; from < n; from += CHUNK) {
    const to = Math.min(n, from + CHUNK);
    add(
      strip(from, to, COLS.length, (i, c) => {
        const j = wrap(i, n);
        const d = COLS[c] * half;
        const s = i * DS;
        // The grid is painted on the last of the lap, so distance counts up to the line from below.
        const at = s > t.length - 200 && from > 0 ? s - t.length : s;
        return {
          p: [t.x[j] - t.tz[j] * d, t.y[j] - d * t.bank[j], t.z[j] + t.tx[j] * d],
          road: [at, d, t.line[j], half], more: [rubber[j], inTunnel(j) ? -inTunnel(j) : dark(j)], pool: [inTunnel(j) ? 0 : t.water[j], t.waterD[j]]
        };
      }),
      mats.road
    );
    for (const side of [-1, 1] as const) {
      // Verge: from just under the tarmac to a little behind the wall.
      const U = [0, 0.12, 0.35, 0.65, 1, 1.0001, 1.0002];
      add(
        strip(from, to, U.length, (i, c0) => {
          const c = side > 0 ? c0 : U.length - 1 - c0;
          const j = wrap(i, n);
          const wall = side < 0 ? t.wallL[j] : t.wallR[j];
          const foot = side < 0 ? t.wallYL[j] : t.wallYR[j];
          const beyond = c === 5 ? 1.6 : c === 6 ? 2.4 : 0;
          const d = side * (half - 0.05 + (wall - half + 0.05) * Math.min(1, U[c]) + beyond);
          const y = c === 0 ? t.y[j] - d * t.bank[j] - 0.02 : c === 6 ? foot - 3 : c >= 4 ? foot : groundY(t, j * DS, d) - 0.015;
          return { p: [t.x[j] - t.tz[j] * d, y, t.z[j] + t.tx[j] * d] };
        }),
        mats.ground
      );
    }
  }

  // Kerbs: a raised lip with a flat back, tapered in and out.
  const K: [number, number][] = [[-0.12, 0.004], [0.06, 0.035], [0.45, 0.075], [KERB_WIDTH, 0.05], [KERB_WIDTH + 0.12, -0.06]];
  for (const side of [-1, 1] as const) {
    const kerb = side < 0 ? t.kerbL : t.kerbR;
    let start = 0;
    while (start < n && kerb[start]) start++;
    for (let q = 0; q < n; q++) {
      if (!kerb[wrap(start + q, n)]) continue;
      let e = q;
      while (e < n && kerb[wrap(start + e + 1, n)]) e++;
      const a = start + q;
      const b = start + e;
      if (b - a > 3) {
        for (let from = a; from < b; from += CHUNK) {
          add(
            strip(from, Math.min(b, from + CHUNK), K.length, (i, c0) => {
              const c = side > 0 ? c0 : K.length - 1 - c0;
              const j = wrap(i, n);
              const lift = clamp(Math.min(i - a, b - i) / 4, 0, 1);
              const w = K[c][0] * (0.35 + 0.65 * lift);
              const d = side * (half + w);
              const base = t.y[j] - side * half * t.bank[j] + (groundY(t, j * DS, d) - (t.y[j] - side * half * t.bank[j])) * 0.6;
              return { p: [t.x[j] - t.tz[j] * d, base + K[c][1] * (0.25 + 0.75 * lift), t.z[j] + t.tx[j] * d], road: [i * DS, Math.max(0, K[c][0]), 0, half] };
            }),
            mats.kerb
          );
        }
      }
      q = e;
    }
  }

  // ---- land mesh ---------------------------------------------------------------
  const BLOCK = 48;
  for (let b0 = 0; b0 < nz - 1; b0 += BLOCK) {
    for (let a0 = 0; a0 < nx - 1; a0 += BLOCK) {
      const a1 = Math.min(nx - 1, a0 + BLOCK);
      const b1 = Math.min(nz - 1, b0 + BLOCK);
      const pos: number[] = [];
      const nor: number[] = [];
      const index: number[] = [];
      const w = a1 - a0 + 1;
      for (let b = b0; b <= b1; b++) {
        for (let a = a0; a <= a1; a++) {
          const k = b * nx + a;
          pos.push(x0 + a * GRID, h[k] - drop[k] - 0.04, z0 + b * GRID);
          const l = h[b * nx + Math.max(0, a - 1)];
          const r = h[b * nx + Math.min(nx - 1, a + 1)];
          const u = h[Math.max(0, b - 1) * nx + a];
          const v = h[Math.min(nz - 1, b + 1) * nx + a];
          const e = new THREE.Vector3(l - r, GRID * 2, u - v).normalize();
          nor.push(e.x, e.y, e.z);
        }
      }
      for (let b = 0; b < b1 - b0; b++) {
        for (let a = 0; a < a1 - a0; a++) {
          const p = b * w + a;
          index.push(p, p + w, p + 1, p + 1, p + w, p + w + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setIndex(index);
      add(geo, mats.ground);
    }
  }
  // ---- what stands beside the road ------------------------------------------------
  const props = new Chunks(t);
  const boards = new Chunks(t);
  const crowd = new Chunks(t);
  const facade = new Chunks(t);
  const fence = new Chunks(t);
  const P = (i: number): Soup => props.at(i);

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
  const claim = (foot: number[][]): void => {
    const [a, b, , d] = foot;
    const lu = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const lv = Math.hypot(d[0] - a[0], d[1] - a[1]);
    for (let u = 0; u <= lu + 2; u += 2) {
      for (let v = 0; v <= lv + 2; v += 2) {
        const p = Math.min(1, u / lu);
        const q = Math.min(1, v / lv);
        taken.add(cell(a[0] + (b[0] - a[0]) * p + (d[0] - a[0]) * q, a[1] + (b[1] - a[1]) * p + (d[1] - a[1]) * q));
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

  const site: Site = {
    t, land, mats, rng, add, clear, shade,
    groundAt: (x, z) => (cellOf(x, z) < 0 ? land.heightAt(x, z) : landAt(x, z)),
    box: { x0, z0, x1: x0 + (nx - 1) * GRID, z1: z0 + (nz - 1) * GRID },
    take: (x, z) => void taken.add(cell(x, z))
  };
  countryside(site);
  waters(site);

  // Barriers.
  const street = Boolean(def.street);
  const railShape: [number, number][] = [];
  for (const y of [0.18, 0.5, 0.82]) {
    railShape.push([0.1, y - 0.15], [-0.02, y - 0.13], [-0.02, y - 0.05], [0.06, y], [-0.02, y + 0.05], [-0.02, y + 0.13], [0.1, y + 0.15]);
  }
  for (const side of [-1, 1] as const) {
    const trap = side < 0 ? t.trapL : t.trapR;
    const wall = side < 0 ? t.wallL : t.wallR;
    for (let i = 0; i < n; i += 2) {
      if (side === pits && gateAt(t, i)) continue;
      const over = t.bridge && Math.abs(gapTo(i, t.bridge.over, n)) * DS < 40;
      if (over || (street && noise2(Math.floor(i / 40), side * 3 + 9) < 0.55)) {
        sweep(t, P, {
          from: i, span: 2, step: 2, side, shape: [[-0.12, -0.4], [-0.04, 0.35], [0, over ? 1.15 : 0.98], [0.3, over ? 1.15 : 0.98], [0.4, -0.6]],
          finish: [CONCRETE, { color: [0.6, 0.59, 0.56], rough: 0.85 }, CONCRETE]
        });
      } else {
        sweep(t, P, { from: i, span: 2, step: 2, side, shape: railShape, finish: [STEEL] });
        const p = beside(t, i, side, 0.17, -0.4);
        P(i).box(p[0], p[1], p[2], Math.atan2(t.tz[i], t.tx[i]), 0.12, 1.42, 0.12, STEEL_DARK.color, 0.5, 0.6);
      }
      // Stacked tyres where a car would arrive fastest.
      if (trap[i] && wall[i] - half > 8) {
        const belt = Math.floor(i / 4) % 2 ? [0.62, 0.05, 0.04] : [0.68, 0.68, 0.65];
        for (let q = 0; q < 5; q++) {
          const at = i + (q * 2) / 5;
          const lerp = (o: number, up: number): V3 => {
            const a = beside(t, Math.floor(at), side, o, up);
            const b = beside(t, Math.floor(at) + 1, side, o, up);
            const f = at % 1;
            return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
          };
          const c = lerp(-0.52, -0.05);
          P(i).pole(c[0], c[1], c[2], 0.4, 0.42, RUBBER.color, 0.85, 0, 7, 0.42);
          P(i).pole(c[0], c[1] + 0.42, c[2], 0.42, 0.3, belt as V3, 0.7, 0, 7, 0.42);
          P(i).pole(c[0], c[1] + 0.72, c[2], 0.42, 0.34, RUBBER.color, 0.85, 0, 7, 0.38);
          P(i).lid(c[0], c[1] + 1.04, c[2], 0.4, [0.012, 0.012, 0.013], 0.9, 6);
        }
      }
    }
  }

  // Tunnel: walls, a roof, and an arcade on the seaward side.
  if (def.tunnel) {
    const from = Math.floor(def.tunnel[0] / DS);
    const span = Math.floor((def.tunnel[1] - def.tunnel[0]) / DS);
    const inner: Finish = { color: [0.5, 0.42, 0.32], rough: 0.7 };
    for (const side of [-1, 1] as const) {
      sweep(t, P, { from, span, step: 2, side, shape: [[0.3, -1], [0.3, 5.4], [-9, 6.4], [-14, 6.5]], finish: [inner, { color: [0.4, 0.33, 0.25], rough: 0.9 }] });
      sweep(t, P, { from, span, step: 2, side, shape: [[1.2, -4], [1.2, 7.6], [-14, 7.8]], finish: [CONCRETE] });
      for (let i = from + 2; i < from + span; i += 5) {
        const a = beside(t, i, side, -0.1, 4.7);
        P(i).box(a[0], a[1], a[2], Math.atan2(t.tz[i], t.tx[i]), 3.6, 0.18, 0.3, [5, 3.5, 1.7], 0.5, GLOW, false);
      }
      for (const i of [from, from + span]) {
        const a = beside(t, i, side, -6, 5.6);
        P(i).box(a[0], a[1], a[2], Math.atan2(t.tz[i], t.tx[i]), 1.4, 2.6, 16, [0.55, 0.5, 0.42], 0.9, 0, false);
      }
    }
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

  /** A roofed stand full of people, following the road. */
  const stand = (from: number, span: number, side: 1 | -1, rows: number, roof: boolean): boolean => {
    const deep = rows * 0.82;
    const rise = rows * 0.46;
    if (!roomFor(from, span, side, 4, 6 + deep)) return false;
    const seatU = 1 / 16;
    sweep(t, i => crowd.at(i), {
      from, span, side, finish: [{ color: [1, 1, 1] }],
      // Wound to face the road from either side, or the people on the right would only be there from behind.
      ...(side < 0
        ? { shape: [[4.4, 2.1], [4.4 + deep, 2.1 + rise]], uv: { along: seatU, v: [0, rows / 4] } }
        : { shape: [[4.4 + deep, 2.1 + rise], [4.4, 2.1]], uv: { along: seatU, v: [rows / 4, 0] } })
    });
    const steel: Finish = { color: [0.3, 0.32, 0.36], rough: 0.7, metal: 0.2 };
    sweep(t, P, { from, span, step: 2, side, shape: [[4.2, -3], [4.2, 2.3], [4.4, 2.3], [4.4, 2.0]], finish: [CONCRETE] });
    sweep(t, P, { from, span, step: 2, side, shape: [[4.4 + deep, 1.9 + rise], [4.6 + deep, 1.9 + rise + (roof ? 4.6 : 1.1)], [4.8 + deep, 1.9 + rise + (roof ? 4.6 : 1.1)]], finish: [steel] });
    for (let q = 0; q < span; q += 6) {
      const [a, b] = [q, Math.min(span, q + 6)].map(e => beside(t, from + e, side, 4.8 + deep, 0));
      const over = 1.9 + rise + (roof ? 4.6 : 1.1);
      front(facade.at(from + q), [a[0], a[2]], [b[0], b[2]], [a[1] - 4, b[1] - 4], [a[1] + over, b[1] + over], FRONT.steel, [0.62, 0.66, 0.72]);
    }
    if (roof) {
      const y = 2 + rise + 4.6;
      const colour: Finish = { color: rng() < 0.5 ? [0.66, 0.67, 0.68] : [0.1, 0.2, 0.42], rough: 0.5, metal: 0.2 };
      sweep(t, P, { from, span, step: 2, side, shape: [[3.6, y - 0.4], [3.6, y + 0.35], [5 + deep, y + 0.05], [5 + deep, y - 0.25], [3.6, y - 0.4]], finish: [WHITE, colour, WHITE, { color: [0.35, 0.36, 0.38] }], cap: true });
      for (let q = 0; q <= span; q += 6) {
        const p = beside(t, from + q, side, 4.4 + deep * 0.62, rise * 0.62 + 1.6);
        P(from + q).pole(p[0], p[1], p[2], 0.13, y - rise * 0.62 - 1.8, WHITE.color, 0.5, 0.2, 6);
        if (q % 12 === 0) {
          const f = beside(t, from + q, side, 4, y);
          P(from + q).pole(f[0], f[1], f[2], 0.04, 3.4, WHITE.color, 0.5, 0.2, 4);
          const a = heading(from + q);
          const c: V3 = [[0.62, 0.05, 0.05], [0.65, 0.5, 0.04], [0.05, 0.16, 0.5], [0.6, 0.6, 0.58]][Math.floor(rng() * 4)] as V3;
          const w = 1.7;
          P(from + q).quad([f[0], f[1] + 2.3, f[2]], [f[0] + Math.cos(a) * w, f[1] + 2.15, f[2] + Math.sin(a) * w + 0.3], [f[0] + Math.cos(a) * w, f[1] + 3.2, f[2] + Math.sin(a) * w + 0.3], [f[0], f[1] + 3.35, f[2]], c, 0.8);
        }
      }
    }
    for (const q of [0, span]) {
      const a = beside(t, from + q, side, 4.2, -3);
      const b = beside(t, from + q, side, 4.8 + deep, -4);
      const c = beside(t, from + q, side, 4.8 + deep, 2 + rise);
      const d = beside(t, from + q, side, 4.2, 2.1);
      stairs(facade.at(from + q), P(from + q), [a[0], a[2]], [b[0], b[2]], [a[1], b[1]], d[1], c[1] - d[1]);
    }
    for (let q = 0; q < span; q += 4) {
      const e = Math.min(span, q + 4);
      const p = (i: number, o: number): number[] => {
        const v = beside(t, i, side, o, 0);
        return [v[0], v[2]];
      };
      const foot = [p(from + q, 4), p(from + e, 4), p(from + e, 5 + deep), p(from + q, 5 + deep)];
      claim(foot);
    }
    const line = (o: number): number[][] => Array.from({ length: Math.floor(span / 4) + 1 }, (_, q) => {
      const v = beside(t, from + q * 4, side, o, 0);
      return [v[0], v[2]];
    });
    shade([...line(4.4), ...line(5 + deep).reverse()], rise + (roof ? 6 : 1));
    return true;
  };

  /** A run of the same board, end to end. */
  const banner = (from: number, count: number, side: 1 | -1, out: number, up: number, k: number, tall = 1.0, long = 4): void => {
    const [u0, v0, u1, v1] = stripUv(k);
    for (let q = 0; q < count; q++) {
      const i = from + q * long;
      if (side === pits && (gateAt(t, i) || gateAt(t, i + long))) continue;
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
      }
    }
  };
  const netting = (from: number, span: number, side: 1 | -1, out: number, foot: number, tall: number): void => {
    for (let q = 0; q < span; q += 2) {
      const i = from + q;
      const a = beside(t, i, side, out, foot);
      const b = beside(t, i + 2, side, out, foot);
      fence.at(i).quad(a, b, [b[0], b[1] + tall, b[2]], [a[0], a[1] + tall, a[2]], [1, 1, 1], 0.5, 0.6, [q, 0, q + 2, 0, q + 2, tall / 2, q, tall / 2]);
      if (q % 4 === 0) P(i).pole(a[0], a[1] - 0.6, a[2], 0.05, tall + 0.7, STEEL.color, 0.45, 0.7, 4);
    }
  };

  // Start line: the pits, the main stand opposite.
  const fans = -pits as 1 | -1;
  {
    let from = -84;
    let to = 50;
    const fits = (q: number): boolean => roomFor(q, 6, pits, 6, 22);
    while (from < -12 && !fits(from)) from += 6;
    while (to > 12 && !fits(to)) to -= 6;
    // Claimed together at the end, or each length of it would keep the next one out.
    const garages: number[][][] = [];
    for (let q = from; q < to; q += 6) {
      if (!fits(q)) continue;
      const wallc: Finish = { color: [0.62, 0.61, 0.58], rough: 0.8 };
      sweep(t, P, { from: q, span: 6, step: 2, side: pits, shape: [[8, 3.3], [8, 4.2], [8.6, 4.2]], finish: [{ color: q % 12 ? [0.6, 0.06, 0.05] : [0.66, 0.66, 0.64], rough: 0.5 }, WHITE] });
      sweep(t, P, { from: q, span: 6, step: 2, side: pits, shape: [[8.6, 4.2], [8.6, 6.8]], finish: [GLASS] });
      // Mullions, a balcony rail, and the gutter's shadow line.
      for (let e = 0; e < 6; e++) {
        const m = beside(t, q + e, pits, 8.52, 4.2);
        P(q).box(m[0], m[1], m[2], heading(q + e), 0.09, 2.6, 0.12, WHITE.color, 0.5, 0.2);
        const r = beside(t, q + e, pits, 7.95, 4.2);
        P(q).pole(r[0], r[1], r[2], 0.03, 1, STEEL.color, 0.4, 0.8, 4);
      }
      sweep(t, P, { from: q, span: 6, step: 2, side: pits, shape: [[7.9, 5.16], [7.9, 5.24], [8.0, 5.24]], finish: [STEEL] });
      sweep(t, P, { from: q, span: 6, step: 2, side: pits, shape: [[7.2, 6.8], [7.2, 7.3], [21, 7.7], [21, -3]], finish: [WHITE, { color: [0.4, 0.41, 0.43], rough: 0.7 }, wallc] });
      sweep(t, P, { from: q, span: 6, step: 2, side: pits, shape: [[7.2, 6.8], [8.6, 6.8]], finish: [WHITE] });
      // A garage: lit inside, shutters up.
      sweep(t, P, { from: q, span: 6, step: 6, side: pits, shape: [[14, 0], [14, 3.3], [8, 3.3]], finish: [{ color: [0.5, 0.5, 0.48] }, { color: [0.7, 0.7, 0.66], rough: 0.5, metal: 0 }] });
      for (const e of [0, 6]) {
        const a = beside(t, q + e, pits, 11, 0);
        P(q + e).box(a[0], a[1], a[2], heading(q + e), 0.7, 3.3, 6.2, wallc.color, 0.8);
      }
      const lamp = beside(t, q + 3, pits, 10.5, 3.1);
      P(q).box(lamp[0], lamp[1], lamp[2], heading(q + 3), 7, 0.08, 0.35, [3.2, 3.3, 3.5], 0.5, GLOW, false);
      const c = beside(t, q + 3, pits, 11, 0);
      const team: V3[] = [[0.5, 0.05, 0.04], [0.04, 0.12, 0.42], [0.55, 0.42, 0.03], [0.05, 0.3, 0.15], [0.6, 0.6, 0.58]];
      P(q).box(c[0] + roll(-1, 1), c[1], c[2] + roll(-1, 1), heading(q) + pits * 1.45, 4.1, 0.6, 1.1, team[Math.floor(rng() * 5)], 0.35);
      for (let m = 0; m < 2; m++) {
        const w = beside(t, q + 1 + m * 3, pits, roll(8.2, 10), 0.02);
        person(w, heading(q) - pits * roll(1, 2.2), team[Math.floor(rng() * 5)], [0.06, 0.06, 0.08], team[Math.floor(rng() * 5)]);
      }
      const foot = [0, 6].map(e => beside(t, q + e, pits, 7, 0)).concat([6, 0].map(e => beside(t, q + e, pits, 21, 0)));
      garages.push(foot.map(p => [p[0], p[2]]));
      shade(foot.map(p => [p[0], p[2]]), 7.4);
    }
    // The building's two ends: sheeted, with a way in and a window upstairs. The back gets doors and windows of its own.
    const built = (q: number): boolean => q >= from && q < to && (q - from) % 6 === 0 && fits(q);
    for (let q = from; q < to; q += 6) {
      if (!built(q)) continue;
      const sheet: V3 = [0.86, 0.86, 0.84];
      for (const [e, out] of [[0, -1], [6, 1]]) {
        if (built(q + (out < 0 ? -6 : 6))) continue;
        const i = q + e;
        const a = heading(i);
        const at = (o: number, up: number, by = 0): V3 => {
          const p = beside(t, i, pits, o, up);
          return [p[0] + Math.cos(a) * out * (0.4 + by), p[1], p[2] + Math.sin(a) * out * (0.4 + by)];
        };
        const [c, d] = [at(7.7, 0), at(21.05, 0)];
        front(facade.at(i), [c[0], c[2]], [d[0], d[2]], [c[1] - 1, d[1] - 3], [c[1] + 7.1, d[1] + 7.6], FRONT.steel, sheet);
        const slab = (o: number, up: number, w: number, h: number, thick: number, colour: V3, rough = 0.6): void => {
          const p = at(o, up, thick / 2);
          P(i).box(p[0], p[1], p[2], a, thick, h, w, colour, rough, 0, false);
        };
        slab(14.4, 3.45, 13.5, 0.5, 0.16, [0.55, 0.06, 0.05]);
        slab(14.4, -0.5, 13.5, 1.1, 0.14, [0.42, 0.41, 0.39], 0.9);
        slab(11, 4.5, 4.4, 1.7, 0.12, WHITE.color);
        slab(11, 4.6, 4.2, 1.5, 0.15, GLASS.color, 0.12);
        slab(18.6, 0, 1.3, 2.4, 0.18, [0.1, 0.14, 0.24]);
        slab(11.6, 0, 4, 3, 0.18, [0.34, 0.35, 0.37], 0.5);
        for (let r = 0.5; r < 3; r += 0.5) slab(11.6, r, 4, 0.05, 0.21, [0.12, 0.12, 0.13]);
      }
      const [c, d] = [beside(t, q, pits, 21.06, 0), beside(t, q + 6, pits, 21.06, 0)];
      front(facade.at(q), [c[0], c[2]], [d[0], d[2]], [c[1] - 3, d[1] - 3], [c[1] + 7.65, d[1] + 7.65], FRONT.steel, sheet);
      const w = beside(t, q + 3, pits, 21.1, 0);
      P(q).box(w[0], w[1] + 4.6, w[2], heading(q + 3), 8, 1.4, 0.12, GLASS.color, 0.12, 0, false);
      if (q % 12) P(q).box(w[0], w[1] - 0.5, w[2], heading(q + 3), 3.6, 3.5, 0.14, [0.34, 0.35, 0.37], 0.5, 0, false);
    }
    // The pit lane and paddock are paved.
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgb(0,255,0)';
    const lane: number[][] = [];
    for (let q = from - 20; q <= to + 20; q += 2) lane.push(flat(q, pits, (pits < 0 ? t.wallL : t.wallR)[wrap(q, n)] - 0.2));
    for (let q = to + 20; q >= from - 20; q -= 2) lane.push(flat(q, pits, (pits < 0 ? t.wallL : t.wallR)[wrap(q, n)] + 34));
    if (to - from > 30) poly(lane);
    // The lane itself: flat paving from the wall to the garages, a painted edge, and a box for every team.
    const a0 = Math.round(LANE.off / DS);
    const a1 = Math.round(LANE.on / DS);
    const paved: number[][] = [];
    for (let q = a0; q <= a1; q++) paved.push(flat(q, pits, (pits < 0 ? t.wallL : t.wallR)[wrap(q, n)] - 0.3));
    for (let q = a1; q >= a0; q--) paved.push(flat(q, pits, (pits < 0 ? t.wallL : t.wallR)[wrap(q, n)] + PAVED));
    poly(paved);
    const deep = (q: number): number => (q >= from && q <= to ? 21 : PAVED);
    for (let q = a0; q < a1; q += 32) {
      const O = [-0.3, PAVED * 0.5, 1, 1.0001];
      add(strip(q, Math.min(a1, q + 32), O.length, (i, c0) => {
        const c = pits > 0 ? c0 : O.length - 1 - c0;
        return { p: beside(t, i, pits, c > 1 ? deep(i) + (c === 3 ? 0.5 : 0) : O[c], c === 3 ? -2 : 0.012) };
      }), mats.ground);
    }
    const mark = (s0: number, s1: number, o0: number, o1: number, c: V3): void => {
      const at = (s: number, o: number): V3 => {
        const f = s / DS;
        const i = Math.floor(f);
        const u = beside(t, i, pits, o, 0.03);
        const v = beside(t, i + 1, pits, o, 0.03);
        return [u[0] + (v[0] - u[0]) * (f - i), u[1] + (v[1] - u[1]) * (f - i), u[2] + (v[2] - u[2]) * (f - i)];
      };
      const p: [V3, V3, V3, V3] = [at(s0, o0), at(s1, o0), at(s1, o1), at(s0, o1)];
      if (pits > 0) p.reverse();
      P(Math.floor(s0 / DS)).quad(...p, c, 0.7);
    };
    const chalk: V3 = [0.6, 0.6, 0.58];
    for (let s = LANE.in; s < LANE.out; s += 4) mark(s, s + 4, 1.35, 1.47, chalk);
    for (let s = LANE.in + 10; s < LANE.out - 10; s += 6) mark(s, s + 3, 3.75, 3.85, chalk);
    for (const team of Object.values(TEAMS)) {
      const s = boxAt(team.rank);
      const paint = new THREE.Color(team.base).toArray() as V3;
      const trim = new THREE.Color(team.second).toArray() as V3;
      for (const [p, q, o, r] of [[-3, 3, 6.55, 6.75], [-3, -2.8, 4.25, 6.75], [2.8, 3, 4.25, 6.75]]) mark(s + p, s + q, o, r, chalk);
      mark(s + 2.2, s + 2.75, 4.4, 6.45, paint);
      mark(s + 1.75, s + 2.05, 4.4, 6.45, trim);
      // The crew's gantry with the air lines, and their name in colour over the door.
      const i = Math.floor(s / DS);
      const p = beside(t, i, pits, 7.75, 0);
      P(i).pole(p[0], p[1], p[2], 0.06, 3.1, STEEL_DARK.color, 0.5, 0.6, 6);
      const m = beside(t, i, pits, 6.4, 3.0);
      P(i).box(m[0], m[1], m[2], heading(i), 0.12, 0.12, 2.8, paint, 0.4, 0, false);
      if (i > from && i < to) {
        const d = beside(t, i, pits, 7.92, 3.32);
        P(i).box(d[0], d[1], d[2], heading(i), 7, 0.78, 0.1, paint, 0.35, 0, false);
        P(i).box(d[0], d[1] + 0.1, d[2], heading(i), 7.05, 0.12, 0.14, trim, 0.35, 0, false);
      }
      // Lollipop, jacks, a rack of tyres.
      for (let k = 0; k < 4; k++) {
        const q = beside(t, i + 3, pits, 7.9 + (k % 2) * 0.72, 0.34 * Math.floor(k / 2) * 1.4);
        P(i).pole(q[0], q[1], q[2], 0.33, 0.4, RUBBER.color, 0.85, 0, 14);
        P(i).lid(q[0], q[1] + 0.4, q[2], 0.33, RUBBER.color, 0.85, 14);
        P(i).lid(q[0], q[1] + 0.405, q[2], 0.18, [0.4, 0.4, 0.42], 0.4, 14);
      }
      // Two of the crew at the garage door. The ones who do the work are in `crew.ts`.
      const kit: V3 = paint[0] + paint[1] + paint[2] > 2.2 ? [0.62, 0.62, 0.6] : [Math.max(0.03, paint[0]), Math.max(0.03, paint[1]), Math.max(0.03, paint[2])];
      [4.6, -5.2].forEach((ds, k) => {
        const w0 = beside(t, i + Math.round(ds / DS), pits, 7.6, 0.02);
        person(w0, heading(i) - pits * 1.57 + (k ? 0.5 : -0.4), kit, trim, trim);
      });
      // The timing stand on the wall.
      const w = beside(t, i + 1, pits, 0.85, 0);
      P(i).box(w[0], w[1] + 0.9, w[2], heading(i), 2.6, 0.9, 0.5, [0.16, 0.17, 0.19], 0.5, 0.3);
      P(i).box(w[0], w[1] + 2.5, w[2], heading(i), 3, 0.1, 1.2, paint, 0.5, 0, false);
      for (const e of [-1.35, 1.35]) P(i).pole(w[0] + Math.cos(heading(i)) * e, w[1], w[2] + Math.sin(heading(i)) * e, 0.04, 2.5, STEEL.color, 0.4, 0.8, 4);
    }
    for (let q = a0; q < a1; q += 4) claim([flat(q, pits, (pits < 0 ? t.wallL : t.wallR)[wrap(q, n)]), flat(q + 4, pits, (pits < 0 ? t.wallL : t.wallR)[wrap(q + 4, n)]), flat(q + 4, pits, (pits < 0 ? t.wallL : t.wallR)[wrap(q + 4, n)] + PAVED + 1), flat(q, pits, (pits < 0 ? t.wallL : t.wallR)[wrap(q, n)] + PAVED + 1)]);
    garages.forEach(claim);
    terraces(site);
    landmarks(site);
    for (let q = -90; q < 66; q += 24) if (!stand(q, 24, fans, 18, true)) for (const e of [0, 12]) stand(q + e, 12, fans, 9, false);
    netting(-94, 164, fans, 0.5, 0.9, 2.6);
    banner(-90, 36, fans, 0.35, 0.02, 0, 0.92);
    for (let q = -84; q < 56; q += 28) banner(q, 7, pits, 0.3, 1.0, 2 + ((q + 84) / 28) % 12, 0.8);
  }

  // The start gantry and its lights.
  const red: THREE.MeshBasicMaterial[] = [];
  {
    const truss = (i: number, up: number, depth: number, k: number): V3 => {
      const a = beside(t, i, -1, 0.9, 0);
      const b = beside(t, i, 1, 0.9, 0);
      const s = P(i);
      const top = Math.max(a[1], b[1]) + up;
      for (const p of [a, b]) for (const o of [-0.4, 0.4]) s.pole(p[0] + Math.cos(heading(i)) * o, p[1] - 1, p[2] + Math.sin(heading(i)) * o, 0.11, top - p[1] + 1, STEEL.color, 0.4, 0.8, 6);
      const cx = (a[0] + b[0]) / 2;
      const cz = (a[2] + b[2]) / 2;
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
    const disc = new THREE.CircleGeometry(0.17, 20);
    for (let k = 0; k < 5; k++) {
      const m = new THREE.MeshBasicMaterial({ color: 0x140303, fog: false });
      red.push(m);
      const o = (k - 2) * 0.62;
      const x = c[0] - Math.sin(a) * o - Math.cos(a) * 0.62;
      const z = c[2] + Math.cos(a) * o - Math.sin(a) * 0.62;
      P(3).box(x + Math.cos(a) * 0.12, c[1] - 1.22, z + Math.sin(a) * 0.12, a, 0.16, 1.12, 0.52, [0.02, 0.02, 0.022], 0.7, 0, false);
      for (const y of [-0.4, -0.88]) {
        const mesh = add(disc, m, false, false);
        mesh.position.set(x + Math.cos(a) * 0.03, c[1] + y, z + Math.sin(a) * 0.03);
        mesh.rotation.y = -a - Math.PI / 2;
        mesh.updateMatrix();
      }
    }
    // Two sponsors' bridges out on the lap, over straights.
    let made = 0;
    for (let i = Math.floor(n * 0.22); i < n * 0.93 && made < 2; i += 7) {
      if (inTunnel(i) || underBridge(i) || (t.bridge && Math.abs(gapTo(i, t.bridge.over, n)) < 60)) continue;
      if (Math.abs(t.k[i]) < 0.0006 && pace[i] > 62 && t.wallL[i] + t.wallR[i] < half * 2 + def.verge * 2 + 3) {
        truss(i, 5.4, 2.4, [0, 2, 5, 7][(made + def.name.length) % 4]);
        made++;
        i += Math.floor(n * 0.33);
      }
    }
  }

  // Corners: brake boards, a stand outside the good ones, hoardings, boards on the rail.
  t.corners.forEach((c, k) => {
    const outer = -c.dir as 1 | -1;
    const span = wrap(c.to - c.from, n);
    // Brake boards count down to where the profile starts to turn in.
    let peak = c.from;
    for (let q = 0; q < 160 && pace[wrap(peak - 1, n)] > pace[peak]; q++) peak = wrap(peak - 1, n);
    if (pace[peak] - pace[c.apex] > 14) {
      [150, 100, 50].forEach((m, q) => {
        const i = wrap(c.from - Math.round(m / DS), n);
        if (inTunnel(i)) return;
        const p = beside(t, i, outer, street ? 0.2 : -1.6, street ? 1 : 0);
        const a = heading(i);
        const [u0, v0, u1, v1] = signUv(q);
        const w = 0.62;
        const l = (s: number, y: number): V3 => [p[0] - Math.sin(a) * s * w, p[1] + y, p[2] + Math.cos(a) * s * w];
        boards.at(i).quad(l(-1, 0.35), l(1, 0.35), l(1, 1.6), l(-1, 1.6), [1, 1, 1], 0.6, 0, [u0, v1, u1, v1, u1, v0, u0, v0]);
        P(i).pole(p[0], p[1] - 0.2, p[2], 0.05, 0.6, STEEL_DARK.color);
      });
    }
    const brand = (k * 5 + def.name.length) % STRIPS;
    const run = Math.floor((span + 24) / 4);
    if (!inTunnel(c.apex)) banner(c.from + Math.floor(span * 0.3), Math.max(4, Math.min(16, run)), outer, 0.35, street ? 1.0 : 0.98, brand, 0.9);
    if (!street && k % 3 === 0) banner(c.apex - 8, 4, c.dir, 0.35, 0.98, (brand + 3) % STRIPS, 0.9);
    if (c.radius < 170) {
      const at = c.apex + Math.floor(span * 0.2);
      // The map knows where the stands are; only a street circuit's go up and come down with the race.
      if (k % 2 === 0 && land.terraces.length < 8) {
        for (const [q, len, rows] of [[-12, 28, 15], [-6, 18, 11]]) if (stand(at + q, len, outer, rows, rows > 12)) break;
        netting(at - 14, 36, outer, 0.5, 0.9, 2.6);
      }
      // Hoardings on legs, square to an arriving driver.
      const [u0, v0, u1, v1] = hoardingUv((k + 2) % HOARDINGS);
      const p = beside(t, wrap(c.apex + 4, n), outer, 8, 0);
      const a = heading(c.from);
      const y = landAt(p[0], p[2]);
      if (clear(p[0], p[2], 4) && !def.street) {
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
  // Straights: spaced runs of boards, marshal posts with their fire tender orange.
  for (let i = 90; i < n - 100; i += 46) {
    if (inTunnel(i) || underBridge(i)) continue;
    const side = noise2(i * 0.37, 4.4) < 0.5 ? 1 : -1;
    // Sponsors painted on the grass, as they were.
    for (const s of [-1, 1] as const) {
      const wall = s < 0 ? t.wallL : t.wallR;
      const trap = s < 0 ? t.trapL : t.trapR;
      const q = i + 26;
      if (street || wall[wrap(q, n)] - half < 6 || trap[wrap(q, n)] || trap[wrap(q + 8, n)] || noise2(q, s * 7) < 0.42 || (s === pits && (gateAt(t, q) || gateAt(t, q + 8)))) continue;
      const [u0, v0, u1, v1] = stripUv(Math.floor(noise2(q * 1.3, s + 5) * STRIPS));
      const at = (e: number, o: number): V3 => {
        const j = wrap(q + e, n);
        const d = s * (half + o);
        return [t.x[j] - t.tz[j] * d, groundY(t, j * DS, d) + 0.03, t.z[j] + t.tx[j] * d];
      };
      for (let e = 0; e < 8; e += 2) {
        const f = (p: number): number => (s < 0 ? u0 + (u1 - u0) * (p / 8) : u1 - (u1 - u0) * (p / 8));
        boards.at(q).quad(at(e, 2), at(e + 2, 2), at(e + 2, 4.4), at(e, 4.4), [1, 1, 1], 0.95, 0, [f(e), v1, f(e + 2), v1, f(e + 2), v0, f(e), v0], [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]);
      }
    }
    if (Math.abs(t.k[i]) < 0.002) banner(i, 6, side as 1 | -1, 0.35, street ? 1.0 : 0.98, Math.floor(noise2(i, 1.5) * STRIPS), 0.9);
    const p = beside(t, i, -side as 1 | -1, 2.6, 0);
    if (!street && clear(p[0], p[2], 1)) {
      P(i).box(p[0], p[1] - 0.3, p[2], heading(i), 1.7, 1.35, 1.4, [0.5, 0.5, 0.48], 0.7);
      P(i).box(p[0], p[1] + 1.05, p[2], heading(i), 1.72, 0.22, 1.42, [0.62, 0.2, 0.03], 0.7);
      for (const [q, r] of [[-0.8, -0.65], [0.8, -0.65], [0.8, 0.65], [-0.8, 0.65]]) P(i).pole(p[0] + Math.cos(heading(i)) * q - Math.sin(heading(i)) * r, p[1] + 1.2, p[2] + Math.sin(heading(i)) * q + Math.cos(heading(i)) * r, 0.04, 1.1, STEEL.color, 0.5, 0.5, 4);
      P(i).box(p[0], p[1] + 2.25, p[2], heading(i), 2.1, 0.1, 1.8, WHITE.color, 0.6);
      const m = beside(t, i + 2, -side as 1 | -1, 1.6, 0);
      person(m, heading(i) + Math.PI + side * 0.5, [0.72, 0.24, 0.03], [0.6, 0.6, 0.58], [0.7, 0.7, 0.68], rng() < 0.4 ? 0.25 : 0);
      // And a photographer, down by the rail.
      if (rng() < 0.5) {
        const f = beside(t, i + 5, -side as 1 | -1, 0.9, 0);
        person(f, heading(i) + Math.PI + side * 0.4, [0.3, 0.27, 0.2], [0.1, 0.12, 0.2], [0.05, 0.05, 0.06], 1);
        P(i).box(f[0] - Math.cos(heading(i)) * 0.42, f[1] + 1.3, f[2] - Math.sin(heading(i)) * 0.42, heading(i), 0.4, 0.13, 0.13, [0.03, 0.03, 0.035], 0.4);
      }
    }
  }

  // Town: blocks along the road, then up the hill behind.
  buildings(site);
  if (def.street === 'riviera') {
    const riviera = true;
    const PAINT: V3[] = riviera
      ? [[1, 0.86, 0.62], [1, 0.74, 0.55], [0.98, 0.93, 0.82], [0.96, 0.68, 0.5], [1, 0.9, 0.7], [0.92, 0.88, 0.84]]
      : [[0.8, 0.72, 0.62], [0.86, 0.86, 0.88], [0.72, 0.56, 0.46], [0.9, 0.86, 0.78]];
    const block = (x: number, z: number, a: number, l: number, w: number, floors: number, soup: Soup, roofs: Soup): boolean => {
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
      const ground = Math.min(...foot.map(p => landAt(p[0], p[1]))) - 1.5;
      const tall = floors * 3 + 1.5;
      const tint = PAINT[Math.floor(rng() * PAINT.length)];
      const tile = riviera ? (rng() < 0.9 ? Math.floor(rng() * 3) : FRONT.flats) : rng() < 0.6 ? 3 : Math.floor(rng() * 3);
      for (let k = 0; k < 4; k++) {
        const p = foot[k];
        const q = foot[(k + 1) % 4];
        front(soup, p, q, [ground, ground], [ground + tall, ground + tall], tile, tint);
      }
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
        const ok = !inTunnel(mid) && (riviera || rng() < 0.5) && block(p[0], p[2], heading(mid), l - 0.4, w, riviera ? Math.floor(roll(4, 8.9)) : Math.floor(roll(2, 7.9)), facade.at(mid), P(mid));
        i += ok ? step * 2 : 4;
      }
    }
  }

  // Boats: a harbour full of them at Monaco, a few wherever else there is water enough.
  {
    const harbour = riviera(def.street);
    for (let k = 0, afloat = 0; k < 900 && afloat < (harbour ? 110 : 10); k++) {
      const i = Math.floor(rng() * n);
      const p = beside(t, i, rng() < 0.5 ? -1 : 1, 12 + rng() ** 1.4 * 260, 0);
      const c = cellOf(p[0], p[2]);
      if (c < 0 || near[c] < 24 || [[0, 0], [16, 0], [-16, 0], [0, 16], [0, -16]].some(([a, b]) => !wet(p[0] + a, p[2] + b))) continue;
      const lv = land.waterAt(clamp(Math.round((p[0] - land.x0) / land.step), 0, land.nx - 1), clamp(Math.round((p[2] - land.z0) / land.step), 0, land.nz - 1));
      if (lv === null) continue;
      const level = lv;
      afloat++;
      const len = harbour ? roll(9, 26) : roll(5, 9);
      if (!clear(p[0], p[2], len * 0.7)) continue;
      const a = heading(i) + (rng() < 0.7 ? Math.PI / 2 : roll(0, 6));
      const soup = P(i);
      const w = len * 0.24;
      const deck = level + len * 0.075;
      const at = (l: number, b: number, y: number): V3 => [p[0] + Math.cos(a) * l * len - Math.sin(a) * b * w, y, p[2] + Math.sin(a) * l * len + Math.cos(a) * b * w];
      const hull: [number, number][] = [[-0.5, 0.42], [-0.1, 0.5], [0.22, 0.42], [0.42, 0.18], [0.54, 0]];
      const paint: V3 = rng() < 0.8 ? [0.82, 0.82, 0.8] : [0.03, 0.06, 0.16];
      for (let q = 0; q < 4; q++) {
        for (const b of [-1, 1]) {
          const [l0, w0] = hull[q];
          const [l1, w1] = hull[q + 1];
          soup.quad(at(l0, b * w0 * 0.8, level - 0.4), at(l1 * 0.94, b * w1 * 0.7, level - 0.4), at(l1, b * w1, deck + l1 * 0.6), at(l0, b * w0, deck), paint, 0.25);
          soup.quad(at(l0, 0, deck), at(l1, 0, deck + l1 * 0.6), at(l1, b * w1, deck + l1 * 0.6), at(l0, b * w0, deck), [0.5, 0.36, 0.22], 0.6);
        }
      }
      soup.quad(at(-0.5, -0.4, level - 0.4), at(-0.5, 0.4, level - 0.4), at(-0.5, 0.42, deck), at(-0.5, -0.42, deck), paint, 0.25);
      const cab = at(-0.12, 0, deck);
      soup.box(cab[0], deck, cab[2], a, len * 0.46, len * 0.055, w * 0.66, [0.85, 0.85, 0.83], 0.3);
      soup.box(cab[0], deck + len * 0.055, cab[2], a, len * 0.4, len * 0.03, w * 0.62, GLASS.color, 0.08, 0.4);
      soup.box(cab[0], deck + len * 0.085, cab[2], a, len * 0.36, len * 0.02, w * 0.7, [0.85, 0.85, 0.83], 0.3);
      if (rng() < 0.35) soup.pole(cab[0], deck, cab[2], 0.07, len * 1.15, WHITE.color, 0.4, 0.3, 5);
    }
  }

  props.meshes(mats.props, scene, true);
  boards.meshes(mats.boards, scene, true);
  crowd.meshes(mats.crowd, scene, false);
  facade.meshes(mats.facade, scene, true);
  for (const m of fence.meshes(mats.fence, scene)) m.renderOrder = 4;

  // ---- trees -------------------------------------------------------------------
  const REGION = 260;
  const regions = new Map<number, number[]>();
  const leafShade = blob(rng);
  const plant = (x: number, z: number, kind: TreeKind | 'shrub', grow = 1): void => {
    const spec = TILE[kind];
    const tall = roll(spec.h[0], spec.h[1]) * grow;
    const y = site.groundAt(x, z);
    // Far from the road the groups are larger: they are all in view or none is.
    const wide = cellOf(x, z) < 0 ? REGION * 3 : REGION;
    const key = (wide > REGION ? 1e5 : 0) + Math.floor((x - land.x0) / wide) * 256 + Math.floor((z - land.z0) / wide);
    const list = regions.get(key) ?? [];
    list.push(x, y, z, tall, spec.tile, rng(), rng() < 0.5 ? -1 : 1);
    regions.set(key, list);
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
  for (let z = z0 + 10; z < z0 + (nz - 1) * GRID - 10; z += PITCH) {
    for (let x = x0 + 10; x < x0 + (nx - 1) * GRID - 10; x += PITCH) {
      const qx = x + roll(-3.6, 3.6);
      const qz = z + roll(-3.6, 3.6);
      const k = cellOf(qx, qz);
      if (k < 0) continue;
      const out = near[k];
      const kind = land.coverAt(qx, qz);
      if (kind === COVER.water || kind === COVER.paved) continue;
      // Woods where the woods are, thick at the edge the driver sees; a garden tree here and there in town.
      const grown = kind === COVER.wood ? (out < 70 ? 0.95 : out < 140 ? 0.6 : 0.32) : kind === COVER.scrub ? 0.12 : kind === COVER.town ? 0.05 : kind === COVER.yard || kind === COVER.field ? 0.008 : out < 90 ? 0.02 + def.forest * 0.05 : 0.012;
      const want = grown * (0.35 + 0.65 * quality.trees);
      const die = rng();
      if (die > want) {
        if (((out < 50 && !street && die > 0.985) || (kind === COVER.scrub && die > 0.8)) && clear(qx, qz, 3)) plant(qx, qz, 'shrub');
        continue;
      }
      if (out < 60 ? !clear(qx, qz, kind === COVER.wood ? 4 : 7) : taken.has(cell(qx, qz))) continue;
      plant(qx, qz, native(qx, qz, kind), out > 160 ? 1.15 : 1);
    }
  }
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
  // A street circuit is planted by a gardener, in rows.
  if (street) {
    for (let i = 0; i < n; i += 7) {
      for (const side of [-1, 1] as const) {
        const p = beside(t, i, side, 1.9, 0);
        if (inTunnel(i) || rng() < 0.45 || !clear(p[0], p[2], 1.4)) continue;
        plant(p[0], p[2], pick(), 0.8);
      }
    }
  }
  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  for (const list of regions.values()) {
    const count = list.length / 7;
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('normal', quad.getAttribute('normal'));
    geo.setAttribute('uv', quad.getAttribute('uv'));
    const a = new Float32Array(count * 4);
    const b = new Float32Array(count * 3);
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (let k = 0; k < count; k++) {
      a.set(list.slice(k * 7, k * 7 + 4), k * 4);
      b.set(list.slice(k * 7 + 4, k * 7 + 7), k * 3);
      box.expandByPoint(v.set(list[k * 7], list[k * 7 + 1], list[k * 7 + 2]));
      box.expandByPoint(v.set(list[k * 7], list[k * 7 + 1] + list[k * 7 + 3], list[k * 7 + 2]));
    }
    geo.setAttribute('aTree', new THREE.InstancedBufferAttribute(a, 4));
    geo.setAttribute('aKind', new THREE.InstancedBufferAttribute(b, 3));
    geo.instanceCount = count;
    geo.boundingSphere = box.expandByScalar(12).getBoundingSphere(new THREE.Sphere());
    add(geo, mats.trees, false, false);
  }
  // Grass that stands up: tufts along the verges, thicker at the foot of the barriers.
  for (let from = 0; from < n; from += CHUNK) {
    const spots: number[] = [];
    const to = Math.min(n, from + CHUNK);
    for (let q = 0; q < (to - from) * 9 * quality.trees; q++) {
      const s = from + rng() * (to - from);
      const i = Math.floor(s) % n;
      const side = rng() < 0.5 ? -1 : 1;
      const wall = (side < 0 ? t.wallL : t.wallR)[i];
      if (street || (side < 0 ? t.trapL : t.trapR)[i] || inTunnel(i) || (side === pits && fromLine(t, i * DS) > LANE.off - 4 && fromLine(t, i * DS) < LANE.on + 4)) continue;
      const kerb = (side < 0 ? t.kerbL : t.kerbR)[i] ? KERB_WIDTH : 0;
      const lo = half + 0.25 + kerb;
      if (wall - lo < 1) continue;
      const foot = rng() < 0.4;
      const o = foot ? wall - 0.1 - rng() * 0.5 : lo + rng() ** 1.7 * (wall - lo - 0.4);
      const d = side * o;
      const f = s - Math.floor(s);
      const j = wrap(i + 1, n);
      spots.push(t.x[i] + (t.x[j] - t.x[i]) * f - t.tz[i] * d, groundY(t, s * DS, d) - 0.03, t.z[i] + (t.z[j] - t.z[i]) * f + t.tx[i] * d, (foot ? 0.34 : 0.17) * (0.7 + rng() * 0.8));
    }
    if (!spots.length) continue;
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('normal', quad.getAttribute('normal'));
    geo.setAttribute('uv', quad.getAttribute('uv'));
    geo.setAttribute('aTuft', new THREE.InstancedBufferAttribute(new Float32Array(spots), 4));
    geo.instanceCount = spots.length / 4;
    const m = Math.floor((from + to) / 2) % n;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(t.x[m], t.y[m], t.z[m]), CHUNK * DS * 0.5 + 45);
    add(geo, mats.tufts, false, true);
  }
  map.texture.needsUpdate = true;

  const folk = createTroupe(assets.figure, Math.max(1, people.length));
  people.forEach(([pose, ...worn], i) => {
    folk.pose(i, pose);
    folk.wear(i, ...(worn.map(c => new THREE.Color(...c)) as [THREE.Color, THREE.Color, THREE.Color]));
  });
  scene.add(folk.mesh);

  const lit = new THREE.Color(9, 0.35, 0.12);
  const off = new THREE.Color(0.02, 0.003, 0.003);
  return {
    scene, surfaces: mats, map,
    lights(count) {
      red.forEach((m, k) => m.color.copy(k < count ? lit : off));
    },
    update(time, eye) {
      folk.flush(eye, 240);
      mats.time.value = time;
    },
    dispose() {
      scene.traverse(o => (o as THREE.Mesh).geometry?.dispose());
      for (const m of red) m.dispose();
      folk.dispose();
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

/** What the ground is made of beyond the barriers, as a picture the ground's shader tints itself with. */
function coverMap(land: Land, street: string | undefined, open: (x: number, z: number) => boolean): THREE.DataTexture {
  const px = new Uint8Array(land.cw * land.ch * 4);
  for (let b = 0; b < land.ch; b++) {
    for (let a = 0; a < land.cw; a++) {
      const x = land.x0 + (a + 0.5) * land.cell;
      const z = land.z0 + (b + 0.5) * land.cell;
      const k = b * land.cw + a;
      // There is no lawn in Monte Carlo to speak of.
      const kind = riviera(street) && land.cover[k] === COVER.grass ? COVER.yard : land.cover[k];
      const [r, gg, bb, much] = coverTint(kind, noise2(x / 190 + 3, z / 190));
      // Square roots, because dark colours need the steps.
      px.set([Math.sqrt(r) * 255, Math.sqrt(gg) * 255, Math.sqrt(bb) * 255, open(x, z) ? much * 255 : 0], k * 4);
    }
  }
  const map = new THREE.DataTexture(px, land.cw, land.ch, THREE.RGBAFormat);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
