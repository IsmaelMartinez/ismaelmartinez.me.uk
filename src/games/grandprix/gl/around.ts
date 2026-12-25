/**
 * Everything beyond the barriers that the map knows about: the hills and the
 * water, streets of houses, the grandstands where they really stand, and the
 * few things a circuit is recognised by.
 */
import * as THREE from 'three';
import { Soup, type V3 } from './build';
import { COVER, coverTint, type Land } from './land';
import type { Surfaces } from './materials';
import { clamp } from '../../engine/math';
import { noise2, type Track } from '../track';

export interface Site {
  t: Track;
  land: Land;
  mats: Surfaces;
  rng: () => number;
  add(geo: THREE.BufferGeometry, m: THREE.Material, cast?: boolean, receive?: boolean): THREE.Mesh;
  /** The fine ground round the circuit, and the country's own beyond it. */
  groundAt(x: number, z: number): number;
  /** The box the fine ground covers. */
  box: { x0: number; z0: number; x1: number; z1: number };
  /** Whether a point is off the road, its walls and anything built, by `extra` metres. */
  clear(x: number, z: number, extra: number): boolean;
  take(x: number, z: number): void;
  shade(foot: number[][], high: number): void;
}

const inside = (b: Site['box'], x: number, z: number, by = 0): boolean => x > b.x0 + by && x < b.x1 - by && z > b.z0 + by && z < b.z1 - by;
const WARM = new Set(['mexico', 'interlagos', 'montmelo', 'imola', 'monaco', 'monza', 'estoril', 'hungaroring']);

/** A sheet of ground over a lattice, leaving out the cells that `skip` names. */
function sheet(x0: number, z0: number, step: number, nx: number, nz: number, at: (x: number, z: number) => { y: number; c: V3 }, skip: (x: number, z: number) => boolean): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const index: number[] = [];
  for (let b = 0; b < nz; b++) {
    for (let a = 0; a < nx; a++) {
      const x = x0 + a * step;
      const z = z0 + b * step;
      const v = at(x, z);
      pos.push(x, v.y, z);
      col.push(...v.c);
      const p = b * nx + a;
      if (a < nx - 1 && b < nz - 1 && !skip(x + step / 2, z + step / 2)) index.push(p, p + nx, p + 1, p + 1, p + nx, p + nx + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** The country: a middle sheet with the map's own fields and woods, and the far hills. */
export function countryside(s: Site): void {
  const { land, box, t } = s;
  const g = t.def.grass;
  let town = 0;
  let wood = 0;
  let dry = 1;
  for (const c of land.cover) {
    if (c === COVER.water) continue;
    dry++;
    if (c === COVER.town || c === COVER.yard) town++;
    if (c === COVER.wood) wood++;
  }
  town = Math.max(town / dry, Math.min(1, land.blocks.length / 5000));
  wood /= dry;
  const turf = (x: number, z: number): V3 => {
    const f = noise2(x / 420, z / 420 + 4);
    return [(0.07 + 0.06 * f) * g[0], (0.088 + 0.045 * f) * g[1], 0.032 * g[2]];
  };
  const mix = (a: V3, b: V3, q: number): V3 => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q];
  const STEP = 40;
  s.add(sheet(land.x0, land.z0, STEP, Math.floor((land.x1 - land.x0) / STEP) + 1, Math.floor((land.z1 - land.z0) / STEP) + 1, (x, z) => {
    const kind = land.coverAt(x, z);
    const [r, gg, b, much] = coverTint(kind, noise2(x / 190 + 3, z / 190));
    let y = land.heightAt(x, z);
    if (inside(box, x, z, 6)) y = Math.min(y, s.groundAt(x, z)) - 2.5;
    if (kind === COVER.water) y -= 4;
    return { y, c: mix(turf(x, z), [r, gg, b], much) };
  }, (x, z) => inside(box, x, z, 30)), s.mats.far, false, false);
  const lat = { x0: land.x0 + 60, z0: land.z0 + 60, x1: land.x1 - 60, z1: land.z1 - 60 };
  s.add(sheet(land.farX, land.farZ, land.farStep, land.farN, land.farN, (x, z) => {
    let y = land.farAt(x, z);
    const sea = land.sea !== null && y < land.sea + 1.5;
    if (sea) y -= 40;
    if (inside(lat, x, z, -40)) y = Math.min(y, land.heightAt(x, z)) - 9;
    const n = noise2(x / 520 + 5, z / 520);
    const m = clamp(n * 1.7 - 0.95 + wood * 1.2, 0, 1);
    const u = clamp(noise2(x / 900 + 11, z / 900) * 1.5 - 0.95 + town, 0, 1);
    return { y, c: mix(mix(turf(x, z), [0.026, 0.04, 0.018], m), [0.15, 0.142, 0.13], u * 0.75) };
  }, (x, z) => inside(lat, x, z, 100)), s.mats.far, false, false);

  // A city does not stop at the edge of the map.
  if (town > 0.45) {
    const soup = new Soup();
    const cx = (land.x0 + land.x1) / 2;
    const cz = (land.z0 + land.z1) / 2;
    const r0 = Math.min(land.x1 - land.x0, land.z1 - land.z0) / 2;
    for (let k = 0; k < 2600; k++) {
      const a = s.rng() * Math.PI * 2;
      const r = r0 + 40 + s.rng() ** 1.5 * 2600;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      if (inside(lat, x, z, -20)) continue;
      const y = land.farAt(x, z);
      if (land.sea !== null && y < land.sea + 4) continue;
      const high = noise2(x / 600, z / 600) > 0.66 && s.rng() < 0.3;
      const v = 0.42 + 0.3 * s.rng();
      soup.box(x, y - 6, z, s.rng() * 1.5, 14 + s.rng() * 22, (high ? 24 + s.rng() * 34 : 5 + s.rng() * 8) + 6, 12 + s.rng() * 14, [v, v * 0.95, v * 0.88], 0.9, 0, false);
    }
    s.add(soup.geometry(), s.mats.props, false, false);
  }
}

/** Rivers, lakes and the sea, each at its own level. */
export function waters(s: Site): void {
  const { land } = s;
  if (land.sea !== null) {
    const sea = new THREE.PlaneGeometry(24000, 24000).rotateX(-Math.PI / 2);
    sea.translate((land.x0 + land.x1) / 2, land.sea - 0.1, (land.z0 + land.z1) / 2);
    s.add(sea, s.mats.water);
  }
  const pos: number[] = [];
  const seen = new Map<number, number>();
  const index: number[] = [];
  const corner = (a: number, b: number): number => {
    const k = b * land.nx + a;
    let v = seen.get(k);
    if (v === undefined) {
      seen.set(k, (v = pos.length / 3));
      pos.push(land.x0 + a * land.step, land.waterAt(a, b)!, land.z0 + b * land.step);
    }
    return v;
  };
  for (let b = 0; b < land.nz - 1; b++) {
    for (let a = 0; a < land.nx - 1; a++) {
      const w = [land.waterAt(a, b), land.waterAt(a + 1, b), land.waterAt(a, b + 1), land.waterAt(a + 1, b + 1)];
      if (w.some(v => v === null) || (land.sea !== null && w.every(v => Math.abs(v! - land.sea!) < 0.7))) continue;
      const x = land.x0 + a * land.step;
      const z = land.z0 + b * land.step;
      let wet = false;
      for (let q = -4; q <= land.step + 4 && !wet; q += 7) for (let r = -4; r <= land.step + 4 && !wet; r += 7) wet = land.coverAt(x + q, z + r) === COVER.water;
      if (!wet) continue;
      const p = corner(a, b);
      const q = corner(a + 1, b);
      const r = corner(a, b + 1);
      const u = corner(a + 1, b + 1);
      index.push(p, r, q, q, r, u);
    }
  }
  if (!index.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  geo.setIndex(index);
  s.add(geo, s.mats.water);
}

const REGION = 280;
/** Soups by place, so that what is behind the camera is not drawn. */
function regions(s: Site, material: THREE.Material): { at(x: number, z: number): Soup; done(): void } {
  const all = new Map<string, { soup: Soup; x: number; z: number }>();
  return {
    at(x, z) {
      const size = inside(s.box, x, z, 60) ? REGION : REGION * 3;
      const key = `${size},${Math.floor(x / size)},${Math.floor(z / size)}`;
      let r = all.get(key);
      if (!r) all.set(key, (r = { soup: new Soup(), x, z }));
      return r.soup;
    },
    done() {
      for (const r of all.values()) {
        if (r.soup.empty) continue;
        const near = inside(s.box, r.x, r.z, 60);
        s.add(r.soup.geometry(), material, near, near);
      }
    }
  };
}

const within = (foot: number[][], x: number, z: number): boolean => {
  let odd = false;
  for (let i = 0, j = foot.length - 1; i < foot.length; j = i++) {
    const [ax, az] = foot[i];
    const [bx, bz] = foot[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
};

export function buildings(s: Site): number {
  const { land, t } = s;
  const walls = regions(s, s.mats.facade);
  const tops = regions(s, s.mats.props);
  const warm = WARM.has(t.id);
  const PAINT: V3[] = warm
    ? [[1, 0.86, 0.66], [1, 0.76, 0.58], [0.98, 0.94, 0.84], [0.95, 0.7, 0.54], [1, 0.9, 0.72], [0.93, 0.9, 0.86]]
    : [[0.9, 0.86, 0.78], [0.78, 0.55, 0.44], [0.94, 0.93, 0.9], [0.8, 0.76, 0.7], [0.7, 0.5, 0.42]];
  const margin = t.def.street ? 0.5 : 3;
  let stood = 0;
  for (const { foot, tall, style } of land.blocks) {
    const m = foot.length;
    const x = foot.reduce((q, p) => q + p[0], 0) / m;
    const z = foot.reduce((q, p) => q + p[1], 0) / m;
    const close = inside(s.box, x, z, 0);
    if (close) {
      let free = s.clear(x, z, margin);
      for (let k = 0; k < m && free; k++) {
        const p = foot[k];
        const q = foot[(k + 1) % m];
        const parts = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 6));
        for (let e = 0; e < parts && free; e++) free = s.clear(p[0] + ((q[0] - p[0]) * e) / parts, p[1] + ((q[1] - p[1]) * e) / parts, margin);
      }
      if (!free) continue;
    }
    stood++;
    let ground = Infinity;
    for (const p of foot) ground = Math.min(ground, s.groundAt(p[0], p[1]));
    ground -= 1.2;
    const y = ground + 1.2 + tall;
    const up = y - ground;
    const roll = s.rng();
    const tint = PAINT[Math.floor(roll * PAINT.length)];
    const tile = style === 2 && (t.id !== 'monaco' || roll < 0.3) ? 3 : Math.floor(((roll * 97) % 1) * 3);
    const soup = walls.at(x, z);
    const top = tops.at(x, z);
    const hall: V3 = [[0.55, 0.56, 0.57], [0.62, 0.6, 0.55], [0.4, 0.45, 0.5], [0.58, 0.5, 0.42]][Math.floor(roll * 4)] as V3;
    for (let k = 0; k < m; k++) {
      const p = foot[k];
      const q = foot[(k + 1) % m];
      if (style === 1) {
        top.quad([q[0], ground, q[1]], [p[0], ground, p[1]], [p[0], y, p[1]], [q[0], y, q[1]], hall, 0.75);
        continue;
      }
      const parts = clamp(Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 12), 1, close ? 12 : 3);
      const u0 = tile / 4 + 0.001;
      const u1 = (tile + 1) / 4 - 0.001;
      for (let e = 0; e < parts; e++) {
        const A = [p[0] + ((q[0] - p[0]) * e) / parts, p[1] + ((q[1] - p[1]) * e) / parts];
        const B = [p[0] + ((q[0] - p[0]) * (e + 1)) / parts, p[1] + ((q[1] - p[1]) * (e + 1)) / parts];
        soup.quad([B[0], ground, B[1]], [A[0], ground, A[1]], [A[0], y, A[1]], [B[0], y, B[1]], tint, 0.8, 0, [u1, 0, u0, 0, u0, up / 12, u1, up / 12]);
      }
    }
    const tiled: V3 = warm ? [0.4 + roll * 0.08, 0.17, 0.09] : [[0.13, 0.13, 0.14], [0.26, 0.13, 0.09], [0.17, 0.14, 0.12]][Math.floor(roll * 3)] as V3;
    const span = Math.min(Math.hypot(foot[1][0] - foot[0][0], foot[1][1] - foot[0][1]), Math.hypot(foot[2][0] - foot[1][0], foot[2][1] - foot[1][1]));
    if (m === 4 && style === 0 && tall < 16 && span < 17) {
      // A ridge along the longer way, hipped at its ends.
      const flip = Math.hypot(foot[1][0] - foot[0][0], foot[1][1] - foot[0][1]) < Math.hypot(foot[2][0] - foot[1][0], foot[2][1] - foot[1][1]) ? 1 : 0;
      const c = [0, 1, 2, 3].map(k => foot[(k + flip) % 4]).map(p => [x + (p[0] - x) * 1.07, z + (p[1] - z) * 1.07]);
      const h = y + span * 0.3;
      const mid = (a: number[], b: number[]): number[] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const e0 = mid(c[3], c[0]);
      const e1 = mid(c[1], c[2]);
      const r = (a: number[], b: number[]): V3 => [a[0] + (b[0] - a[0]) * 0.22, h, a[1] + (b[1] - a[1]) * 0.22];
      const r0 = r(e0, e1);
      const r1 = r(e1, e0);
      const at = (p: number[]): V3 => [p[0], y - 0.15, p[1]];
      top.quad(at(c[1]), at(c[0]), r0, r1, tiled, 0.85);
      top.quad(at(c[3]), at(c[2]), r1, r0, tiled, 0.85);
      top.quad(at(c[2]), at(c[1]), r1, r1, tiled, 0.85);
      top.quad(at(c[0]), at(c[3]), r0, r0, tiled, 0.85);
    } else {
      const flat: V3 = style === 1 ? [hall[0] * 0.8, hall[1] * 0.8, hall[2] * 0.82] : [0.4, 0.385, 0.36];
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(foot.map(p => new THREE.Vector2(p[0], p[1])), [])) {
        const v = [a, b, c].map(k => [foot[k][0], y, foot[k][1]] as V3);
        top.quad(v[0], v[1], v[2], v[2], flat, 0.9, 0, undefined, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]);
      }
      if (close && style !== 1 && span > 9) top.box(x, y - 0.1, z, roll * 3, 3.5, 2.6, 2.8, [0.46, 0.45, 0.43], 0.9, 0, false);
    }
    if (close) {
      s.shade(foot, tall);
      const xs = foot.map(p => p[0]);
      const zs = foot.map(p => p[1]);
      for (let a = Math.min(...xs); a <= Math.max(...xs); a += 3) for (let b = Math.min(...zs); b <= Math.max(...zs); b += 3) if (within(foot, a, b)) s.take(a, b);
    }
  }
  walls.done();
  tops.done();
  return stood;
}

const CONCRETE: V3 = [0.46, 0.45, 0.43];
const FRAME: V3 = [0.3, 0.32, 0.36];

/** The grandstands, full, on their own ground and turned the way they are turned. Returns how many there was room for. */
export function terraces(s: Site): number {
  const { land } = s;
  const seats = regions(s, s.mats.crowd);
  const frame = regions(s, s.mats.props);
  let stood = 0;
  land.terraces.forEach((stand, index) => {
    // Where the road here is wider than the map's, the front rows give way.
    let run: { a: number[]; b: number[]; y: number }[] = [];
    const runs: (typeof run)[] = [];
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
    for (const r of runs) {
      stood++;
      const ends = r.length - 1;
      const deep = r.reduce((q, p) => q + Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]), 0) / r.length;
      const rise = Math.min(deep * 0.52, 13);
      const roofed = stand.roof || (deep > 13 && index % 2 === 0);
      // One level for the whole of it, unless the ground falls away beneath.
      const lo = Math.min(...r.map(p => p.y));
      const hi = Math.max(...r.map(p => p.y));
      const foot = (p: { y: number }): number => (hi - lo < 2.5 ? hi : p.y) + 1.7;
      const ground = (p: number[]): number => s.groundAt(p[0], p[1]) - 1;
      // Seen from the front, whichever way along it the map runs; judged on all of it, since a trimmed end can lie.
      let turn = 0;
      for (let k = 0; k < ends; k++) {
        const [p, q] = [r[k], r[k + 1]];
        turn += (p.b[0] - p.a[0]) * (q.a[1] + q.b[1] - p.a[1] - p.b[1]) - (p.b[1] - p.a[1]) * (q.a[0] + q.b[0] - p.a[0] - p.b[0]);
      }
      const flip = turn < 0;
      const seat = seats.at(r[0].a[0], r[0].a[1]);
      const steel = frame.at(r[0].a[0], r[0].a[1]);
      const face = (soup: Soup, p: V3, q: V3, qu: V3, pu: V3, c: V3, rough: number, uv?: number[]): void => {
        if (flip) soup.quad(q, p, pu, qu, c, rough, 0, uv && [uv[2], uv[3], uv[0], uv[1], uv[6], uv[7], uv[4], uv[5]]);
        else soup.quad(p, q, qu, pu, c, rough, 0, uv);
      };
      const tint: V3 = roofed ? ([[0.66, 0.67, 0.68], [0.1, 0.2, 0.42], [0.5, 0.08, 0.06]][index % 3] as V3) : FRAME;
      let along = 0;
      for (let k = 0; k < ends; k++) {
        const p = r[k];
        const q = r[k + 1];
        const len = Math.hypot(q.a[0] - p.a[0], q.a[1] - p.a[1]);
        const [y0, y1] = [foot(p), foot(q)];
        const at = (o: number[], y: number): V3 => [o[0], y, o[1]];
        const u0 = along / 32;
        const u1 = (along + len) / 32;
        const v = deep / 0.82 / 4;
        face(seat, at(p.a, y0), at(q.a, y1), at(q.b, y1 + rise), at(p.b, y0 + rise), [1, 1, 1], 0.95, [u0, 0, u1, 0, u1, v, u0, v]);
        face(steel, at(p.a, ground(p.a)), at(q.a, ground(q.a)), at(q.a, y1 + 0.5), at(p.a, y0 + 0.5), CONCRETE, 0.9);
        const over = rise + (roofed ? 4.8 : 1.1);
        face(steel, at(q.b, ground(q.b)), at(p.b, ground(p.b)), at(p.b, y0 + over), at(q.b, y1 + over), tint, 0.7);
        if (roofed) {
          const lip = (o: { a: number[]; b: number[] }): number[] => [o.a[0] + (o.b[0] - o.a[0]) * 0.06, o.a[1] + (o.b[1] - o.a[1]) * 0.06];
          const [l0, l1] = [lip(p), lip(q)];
          face(steel, at(l0, y0 + over + 0.7), at(l1, y1 + over + 0.7), at(q.b, y1 + over), at(p.b, y0 + over), [0.62, 0.63, 0.64], 0.6);
          face(steel, at(l0, y0 + over + 0.1), at(l1, y1 + over + 0.1), at(l1, y1 + over + 0.95), at(l0, y0 + over + 0.95), tint, 0.5);
          const c = [p.a[0] + (p.b[0] - p.a[0]) * 0.7, p.a[1] + (p.b[1] - p.a[1]) * 0.7];
          steel.pole(c[0], y0 + rise * 0.7, c[1], 0.13, rise * 0.3 + 4.9, [0.7, 0.7, 0.68], 0.5, 0.2, 5);
        }
        // Gangways up through the seats.
        if (k % 2) {
          const d = [(q.a[0] - p.a[0]) / len, (q.a[1] - p.a[1]) / len];
          const e = (o: number[], y: number, f: number): V3 => [o[0] + d[0] * f, y + 0.12, o[1] + d[1] * f];
          face(steel, e(p.a, y0, -0.55), e(p.a, y0, 0.55), e(p.b, y0 + rise, 0.55), e(p.b, y0 + rise, -0.55), CONCRETE, 0.9);
        }
        along += len;
        s.shade([p.a, q.a, q.b, p.b], rise + (roofed ? 6 : 1.5));
        for (let e = 0; e <= 1; e += 0.3) for (let f = 0; f <= 1; f += 3 / Math.max(3, deep)) {
          const m0 = [p.a[0] + (q.a[0] - p.a[0]) * e, p.a[1] + (q.a[1] - p.a[1]) * e];
          const m1 = [p.b[0] + (q.b[0] - p.b[0]) * e, p.b[1] + (q.b[1] - p.b[1]) * e];
          s.take(m0[0] + (m1[0] - m0[0]) * f, m0[1] + (m1[1] - m0[1]) * f);
        }
      }
      for (const p of [r[0], r[ends]]) {
        steel.quad([p.a[0], ground(p.a), p.a[1]], [p.b[0], ground(p.b), p.b[1]], [p.b[0], foot(p) + rise, p.b[1]], [p.a[0], foot(p), p.a[1]], CONCRETE, 0.9);
        const pole = [p.b[0], p.b[1]];
        steel.pole(pole[0], foot(p) + rise, pole[1], 0.05, 7.5, [0.7, 0.7, 0.7], 0.5, 0.3, 4);
        const c = [[0.62, 0.05, 0.05], [0.65, 0.5, 0.04], [0.05, 0.16, 0.5], [0.6, 0.6, 0.58]][(index + ends) % 4] as V3;
        const y = foot(p) + rise + 6;
        steel.quad([pole[0], y, pole[1]], [pole[0] + 1.8, y - 0.15, pole[1] + 0.6], [pole[0] + 1.8, y + 1.1, pole[1] + 0.6], [pole[0], y + 1.25, pole[1]], c, 0.8);
      }
    }
  });
  seats.done();
  frame.done();
  return stood;
}

/** A square bar between two points. */
function bar(soup: Soup, a: V3, b: V3, r: number, c: V3, metal = 0.3): void {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const u = new THREE.Vector3(d.z, 0, -d.x);
  if (u.lengthSq() < 1e-4) u.set(1, 0, 0);
  u.normalize();
  const v = new THREE.Vector3().crossVectors(d, u);
  const at = (p: V3, k: number): V3 => {
    const [e, f] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][k % 4];
    return [p[0] + (u.x * e + v.x * f) * r, p[1] + (u.y * e + v.y * f) * r, p[2] + (u.z * e + v.z * f) * r];
  };
  for (let k = 0; k < 4; k++) soup.quad(at(a, k), at(a, k + 1), at(b, k + 1), at(b, k), c, 0.5, metal);
}

/** Towers, a big wheel, the old banking: what tells you where you are. */
export function landmarks(s: Site): void {
  const soup = new Soup();
  for (const m of s.land.marks) {
    const y = s.groundAt(m.x, m.z);
    if (m.kind === 'biosphere') {
      const ball = new THREE.IcosahedronGeometry(38, 6);
      const p = ball.getAttribute('position');
      const seen = new Set<string>();
      const at = (k: number): V3 => [m.x + p.getX(k), y + 25 + p.getY(k), m.z + p.getZ(k)];
      for (let k = 0; k < p.count; k += 3) {
        for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
          const [q, r] = [at(k + a), at(k + b)];
          const key = [q, r].map(v => v.map(c => c.toFixed(0)).join()).sort().join('|');
          if (seen.has(key) || q[1] < y - 2) continue;
          seen.add(key);
          bar(soup, q, r, 0.22, [0.62, 0.64, 0.66], 0.5);
        }
      }
      ball.dispose();
      for (const [dy, r, h] of [[4, 14, 5], [13, 18, 4], [22, 15, 4], [30, 9, 4]]) soup.pole(m.x, y + dy, m.z, r, h, [0.5, 0.52, 0.54], 0.4, 0.3, 14);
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
      const L: [number, number][] = [];
      for (let k = 0; k < m.line.length; k += 2) L.push([m.line[k], m.line[k + 1]]);
      let turn = 0;
      for (let k = 1; k < L.length - 1; k++) turn += (L[k][0] - L[k - 1][0]) * (L[k + 1][1] - L[k][1]) - (L[k][1] - L[k - 1][1]) * (L[k + 1][0] - L[k][0]);
      const out = turn > 0 ? 1 : -1;
      const long = L.reduce((q, p, k) => q + (k ? Math.hypot(p[0] - L[k - 1][0], p[1] - L[k - 1][1]) : 0), 0);
      const bends = Math.abs(turn) > 60 && long > 60;
      const SHAPE = bends ? [[-5, 0.1], [-1.5, 0.8], [1.5, 2.3], [4.4, 5.4], [4.9, 5.4], [5.4, -1]] : [[-5, 0.1], [5, 0.1], [5.2, -1]];
      const cut = (k: number): V3[] => {
        const p = L[Math.max(0, k - 1)];
        const q = L[Math.min(L.length - 1, k + 1)];
        const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        const nx = ((q[1] - p[1]) / d) * out;
        const nz = (-(q[0] - p[0]) / d) * out;
        const g = s.groundAt(L[k][0], L[k][1]);
        return SHAPE.map(([o, h]) => [L[k][0] + nx * o, g + h, L[k][1] + nz * o]);
      };
      for (let k = 0; k < L.length - 1; k++) {
        const [a, b] = [cut(k), cut(k + 1)];
        if (![...a, ...b].every(p => !inside(s.box, p[0], p[2]) || s.clear(p[0], p[2], 2))) continue;
        for (let q = 0; q < SHAPE.length - 1; q++) soup.quad(a[q], a[q + 1], b[q + 1], b[q], [0.36, 0.355, 0.34], 0.95);
        const w = Math.max(1, Math.hypot(b[0][0] - a[0][0], b[0][2] - a[0][2]) / 3);
        for (let e = 0; e <= w; e++) for (let q = 0; q < SHAPE.length; q += 2) s.take(a[q][0] + ((b[q][0] - a[q][0]) * e) / w, a[q][2] + ((b[q][2] - a[q][2]) * e) / w);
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
  if (!soup.empty) s.add(soup.geometry(), s.mats.props, true);
}
