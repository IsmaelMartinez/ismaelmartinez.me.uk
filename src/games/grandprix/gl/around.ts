/**
 * Everything beyond the barriers that the map knows about: the hills and the
 * water, streets of houses, the grandstands where they really stand, and the
 * few things a circuit is recognised by.
 */
import * as THREE from 'three';
import { FRONT, Soup, plinth, wall, type V3 } from './build';
import { LIVING, type Living } from './houses';
import type { Aloft } from './crowd';
import { seating } from './seats';
import { COVER, coverTint, type Land, type Terrace } from './land';
import type { Surfaces } from './materials';
import { clamp, seededRng } from '../../engine/math';
import { noise2, type Track } from '../track';

export interface Site {
  t: Track;
  land: Land;
  mats: Surfaces;
  /** For a phone, which is better off with fewer and larger pieces. */
  lite: boolean;
  rng: () => number;
  /** What the people in the stands hold up. */
  aloft?: Aloft;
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
    let u = clamp(noise2(x / 900 + 11, z / 900) * 1.5 - 0.95 + town, 0, 1);
    if (t.def.street === 'riviera') {
      // Over the town the mountain is limestone, with pine and scrub wherever it can hold.
      const up = clamp((y - (land.sea ?? 0) - 90) / 160, 0, 1);
      const bare = clamp(noise2(x / 150, z / 150 + y / 60) * 2.4 - 0.95, 0, 1);
      u *= 1 - up;
      const hill = mix([0.05, 0.062, 0.03], [0.27, 0.25, 0.215], bare * (0.35 + 0.65 * up));
      return { y, c: mix(hill, [0.15, 0.142, 0.13], u * 0.6) };
    }
    return { y, c: mix(mix(turf(x, z), [0.026, 0.04, 0.018], m), [0.15, 0.142, 0.13], u * 0.75) };
  }, (x, z) => inside(lat, x, z, 100)), s.mats.far, false, false);

  // A city does not stop at the edge of the map.
  if (town > 0.45) {
    const soup = new Soup();
    const roofs = new Soup();
    const { blocks: fronts, homes, paint, roofs: covers, flat, towers: [share, reach, tall] } = LIVING[t.id];
    const cx = (land.x0 + land.x1) / 2;
    const cz = (land.z0 + land.z1) / 2;
    const r0 = Math.min(land.x1 - land.x0, land.z1 - land.z0) / 2;
    // Dice of its own: whatever is changed out there, the trees beside the road stay where they were.
    const rng = seededRng(t.n * 7919 + 1992);
    for (let k = 0; k < 2600; k++) {
      const a = rng() * Math.PI * 2;
      const high = rng() < share;
      // Towers stand in groups, the nearest of them among the streets the map has.
      const r = r0 + 40 + (high ? rng() * (1700 + reach) - reach : rng() ** 1.5 * 2600);
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      const near = inside(lat, x, z, -20);
      if (near && (!high || inside(box, x, z, -30) || ![COVER.town, COVER.grass].some(k => k === land.coverAt(x, z)))) continue;
      if (high && noise2(x / 330 + 7, z / 330) < 0.52) continue;
      const y = near ? land.heightAt(x, z) : land.farAt(x, z);
      if (land.sea !== null && (y < land.sea + 4 || (t.def.street === 'riviera' && y > land.sea + 110 + 120 * rng()))) continue;
      const v = 0.42 + 0.3 * rng();
      const turn = rng() * 1.5;
      const [l, w] = high ? [8 + rng() * 5, 7 + rng() * 4] : [7 + rng() * 11, 6 + rng() * 7];
      const top = y + (high ? tall * (0.5 + 0.5 * rng()) : 5 + rng() * 8);
      const [c, n] = [Math.cos(turn), Math.sin(turn)];
      const foot = [[-l, -w], [l, -w], [l, w], [-l, w]].map(([p, q]) => [x + c * p - n * q, z + n * p + c * q]);
      const roll = rng();
      const kinds = high ? fronts : homes;
      const tile = kinds[Math.floor(roll * kinds.length)];
      const coat = paint[Math.floor(((roll * 53) % 1) * paint.length)];
      const pale = high ? 0.92 + 0.12 * v : 0.62 + 0.45 * v;
      const tint = coat.map(c => pale * (high ? 0.55 + 0.45 * c : c)) as V3;
      const cover = covers[Math.floor(((roll * 31) % 1) * covers.length)];
      const slab: V3 = high || (roll * 17) % 1 < flat ? [v * 0.8, v * 0.77, v * 0.72] : cover;
      for (let e = 0; e < 4; e++) wall(soup, foot[e], foot[(e + 1) % 4], [y - 6, y - 6], [top, top], tile, tint, 2);
      const lid = foot.map(p => [p[0], top, p[1]] as V3);
      roofs.quad(lid[0], lid[1], lid[2], lid[3], slab, 0.9, 0, undefined, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]);
    }
    s.add(roofs.geometry(), s.mats.props, false, false);
    s.add(soup.geometry(), s.mats.facade, false, false);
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
const WIDER = 1.5;
/** Soups by place, so that what is behind the camera is not drawn. */
function regions(s: Site, material: THREE.Material): { at(x: number, z: number): Soup; done(): void } {
  const all = new Map<string, { soup: Soup; x: number; z: number }>();
  return {
    at(x, z) {
      const size = REGION * (s.lite ? WIDER : 1) * (inside(s.box, x, z, 60) ? 1 : 3);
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
    const ax = foot[i][0];
    const az = foot[i][1];
    const bx = foot[j][0];
    const bz = foot[j][1];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
  }
  return odd;
};

/** Paint for steel sheds, and the colour of their trim and doors. */
const SHED: [V3, V3][] = [
  [[0.84, 0.85, 0.86], [0.08, 0.16, 0.34]], [[0.8, 0.76, 0.66], [0.28, 0.12, 0.07]], [[0.5, 0.58, 0.66], [0.6, 0.6, 0.58]], [[0.62, 0.66, 0.6], [0.09, 0.2, 0.13]], [[0.88, 0.87, 0.82], [0.42, 0.07, 0.05]]
];
const DARK_GLASS: V3 = [0.03, 0.04, 0.05];

/** A shed: a concrete foot, painted steel sheet, a band at the eaves, doors to drive through, and a strip of windows. */
function shed(walls: Soup, trim: Soup, foot: number[][], ground: number, y: number, roll: number, close: boolean): void {
  const [paint, dark] = SHED[Math.floor(roll * SHED.length)];
  const m = foot.length;
  const turn = foot.reduce((q, p, k) => q + p[0] * foot[(k + 1) % m][1] - foot[(k + 1) % m][0] * p[1], 0) > 0 ? 1 : -1;
  const floor = ground + 1.2;
  const tall = y - floor;
  for (let k = 0; k < m; k++) {
    const p = foot[k];
    const q = foot[(k + 1) % m];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (long < 0.3) continue;
    const d = [(q[0] - p[0]) / long, (q[1] - p[1]) / long];
    const n = [d[1] * turn, -d[0] * turn];
    wall(walls, p, q, [ground, ground], [y, y], FRONT.steel, paint, close ? 24 : 4);
    if (!close) continue;
    const mid = (f: number, out: number): [number, number] => [p[0] + d[0] * f + n[0] * out, p[1] + d[1] * f + n[1] * out];
    /** Something let into the wall or standing proud of it: only as many of its sides as anybody could see, since there are thousands. `sides` 1 is its face, 2 its top as well, 4 its ends too. */
    const slab = (f: number, up: number, l: number, h: number, thick: number, c: V3, rough = 0.6, metal = 0, sides = 2): void => {
      const at = (e: number, out: number, y: number): V3 => {
        const [x, z] = mid(f + (e * l) / 2, out);
        return [x, up + y, z];
      };
      trim.quad(at(-1, thick, 0), at(1, thick, 0), at(1, thick, h), at(-1, thick, h), c, rough, metal);
      if (sides > 1) trim.quad(at(-1, thick, h), at(1, thick, h), at(1, 0, h), at(-1, 0, h), c, rough, metal);
      if (sides > 2) for (const e of [-1, 1]) trim.quad(at(e, 0, 0), at(e, thick, 0), at(e, thick, h), at(e, 0, h), c, rough, metal);
    };
    slab(long / 2, ground, long + 0.1, 2.1, 0.12, [0.42, 0.41, 0.39], 0.9);
    slab(long / 2, y - 0.55, long + 0.3, 0.75, 0.2, dark, 0.6, 0, 4);
    if (long < 7 || tall < 3) continue;
    const bays = Math.max(1, Math.floor(long / 13));
    const door = Math.min(4.2, tall - 1);
    const doors = Math.floor(roll * 7 + k) % 2 === 0;
    for (let e = 0; e < bays; e++) {
      const f = ((e + 0.5) * long) / bays;
      if (doors && (e + k) % 3 < 2) {
        slab(f, floor, 4.7, door + 0.3, 0.16, [0.5, 0.5, 0.49]);
        slab(f, floor, 4.2, door, 0.2, [dark[0] * 0.6 + 0.12, dark[1] * 0.6 + 0.12, dark[2] * 0.6 + 0.12], 0.5, 0.2);
        for (let r = 0.5; r < door; r += 0.5) slab(f, floor + r, 4.2, 0.05, 0.215, [0.1, 0.1, 0.11], 0.6, 0, 1);
        if (long / bays > 10) {
          slab(f + 4, floor, 1.15, 2.2, 0.18, dark, 0.5);
          slab(f + 4, floor + 2.7, 0.5, 0.25, 0.4, [0.7, 0.7, 0.68], 0.5, 0, 4);
        }
      } else if (tall > 4.2) {
        const w = (long / bays) * 0.72;
        const up = floor + Math.min(tall * 0.58, tall - 2);
        slab(f, up - 0.1, w + 0.2, 1.4, 0.13, [0.6, 0.6, 0.59]);
        slab(f, up, w, 1.2, 0.16, DARK_GLASS, 0.12, 0.3);
        for (let r = 1.5; r < w - 0.5; r += 1.5) slab(f - w / 2 + r, up, 0.07, 1.2, 0.17, [0.6, 0.6, 0.59], 0.6, 0, 1);
      }
    }
    // Downpipes at the corners.
    const [x, z] = mid(0.5, 0.2);
    trim.pole(x, ground, z, 0.08, y - ground - 0.4, [0.5, 0.5, 0.5], 0.5, 0.3, 5);
  }
}

/** A terrace of houses along every side of a block: a front to each twelve metres, with its own paint, and here and there a room or a water tank on the roof. */
function row(walls: Soup, trim: Soup, foot: number[][], ground: number, y: number, roll: number, living: Living, coatOf: (tile: number, tint: V3) => V3, close: boolean): void {
  const m = foot.length;
  const [cx, cz] = [0, 1].map(k => foot.reduce((q, p) => q + p[k], 0) / m);
  for (let k = 0; k < m; k++) {
    const p = foot[k];
    const q = foot[(k + 1) % m];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const parts = Math.max(1, Math.min(close ? 14 : 5, Math.round(long / 12)));
    for (let e = 0; e < parts; e++) {
      const own = (roll * 997 + k * 0.618 + e * 0.377) % 1;
      const at = (f: number): number[] => [p[0] + ((q[0] - p[0]) * f) / parts, p[1] + ((q[1] - p[1]) * f) / parts];
      const tile = living.homes[Math.floor(((own * 7) % 1) * living.homes.length)];
      wall(walls, at(e), at(e + 1), [ground, ground], [y, y], tile, coatOf(tile, living.paint[Math.floor(own * living.paint.length)]), 1);
      if (!close || long < 9 || own > 0.45) continue;
      const mid = at(e + 0.5);
      const far = Math.hypot(cx - mid[0], cz - mid[1]);
      if (far < 7) continue;
      const [x, z] = [mid[0] + ((cx - mid[0]) / far) * 4, mid[1] + ((cz - mid[1]) / far) * 4];
      const turn = Math.atan2(q[1] - p[1], q[0] - p[0]);
      if (own < 0.27) trim.box(x, y - 0.1, z, turn, 4 + own * 12, 2.7, 5, living.paint[Math.floor(own * 31) % living.paint.length].map(v => v * 0.6) as V3, 0.9, 0, false);
      else trim.pole(x, y, z, 0.62, 1.6, [0.035, 0.036, 0.04], 0.6, 0, 6);
    }
  }
}

export function buildings(s: Site): number {
  const { land, t } = s;
  const walls = regions(s, s.mats.facade);
  const tops = regions(s, s.mats.props);
  const living = LIVING[t.id];
  const margin = t.def.street ? 0.5 : 3;
  let stood = 0;
  for (const { foot, tall: mapped, style: known } of land.blocks) {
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
    // The map seldom knows how tall a building is. Out in the fields it is a farm or a cottage, not a block of flats.
    const country = !t.def.street && land.blocks.length < 2500;
    const tall = country ? Math.min(mapped, known === 1 ? 9 : land.coverAt(x, z) === COVER.town ? 8.5 : 5.8) : mapped;
    // Beside a circuit out of town, anything big and low is a garage, a store or a workshop, whatever the map calls it.
    const area = Math.abs(THREE.ShapeUtils.area(foot.map(p => new THREE.Vector2(p[0], p[1]))));
    const style = close && !t.def.street && known !== 1 && area > (country ? 190 : 420) && tall < 13 ? 1 : known;
    let ground = Infinity;
    for (const p of foot) ground = Math.min(ground, s.groundAt(p[0], p[1]));
    ground -= 1.2;
    const y = ground + 1.2 + tall;
    const roll = s.rng();
    const tint = living.paint[Math.floor(roll * living.paint.length)];
    const kinds = style === 2 || tall > 15 ? living.blocks : living.homes;
    const tile = kinds[Math.floor(((roll * 97) % 1) * kinds.length)];
    const soup = walls.at(x, z);
    const top = tops.at(x, z);
    // Brick and glass bring their own colour; what is plastered can be painted.
    const coatOf = (tile: number, tint: V3): V3 => (tile === FRONT.brick || tile === FRONT.glass ? [0.92 + 0.1 * roll, 0.94, 0.95] : tile === FRONT.flats ? [tint[0] * 0.4 + 0.58, tint[1] * 0.4 + 0.58, tint[2] * 0.4 + 0.58] : tint);
    const coat = coatOf(tile, tint);
    if (living.rows && style === 0) row(soup, top, foot, ground, y, roll, living, coatOf, close);
    else if (style === 1) shed(soup, top, foot, ground, y, roll, close);
    else for (let k = 0; k < m; k++) wall(soup, foot[k], foot[(k + 1) % m], [ground, ground], [y, y], tile, coat, close ? 12 : 3);
    if (close && style !== 1) {
      const turn = foot.reduce((q, p, k) => q + p[0] * foot[(k + 1) % m][1] - foot[(k + 1) % m][0] * p[1], 0) > 0 ? 1 : -1;
      for (let k = 0; k < m; k++) plinth(top, foot[k], foot[(k + 1) % m], s.groundAt, t.def.street ? 0.9 : 0.4, living.foot, turn);
    }
    const tiled = living.roofs[Math.floor(((roll * 41) % 1) * living.roofs.length)];
    const span = Math.min(Math.hypot(foot[1][0] - foot[0][0], foot[1][1] - foot[0][1]), Math.hypot(foot[2][0] - foot[1][0], foot[2][1] - foot[1][1]));
    if (m === 4 && style === 0 && tall < 16 && span < 17 && (roll * 61) % 1 >= living.flat) {
      // A ridge along the longer way, hipped at its ends or run out to a gable.
      const gable = (roll * 73) % 1 < living.gable;
      const run = gable ? 0 : 0.22;
      const flip = Math.hypot(foot[1][0] - foot[0][0], foot[1][1] - foot[0][1]) < Math.hypot(foot[2][0] - foot[1][0], foot[2][1] - foot[1][1]) ? 1 : 0;
      const c = [0, 1, 2, 3].map(k => foot[(k + flip) % 4]).map(p => [x + (p[0] - x) * 1.07, z + (p[1] - z) * 1.07]);
      const h = y + span * (gable ? 0.38 : 0.3);
      const mid = (a: number[], b: number[]): number[] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const e0 = mid(c[3], c[0]);
      const e1 = mid(c[1], c[2]);
      const r = (a: number[], b: number[]): V3 => [a[0] + (b[0] - a[0]) * run, h, a[1] + (b[1] - a[1]) * run];
      const r0 = r(e0, e1);
      const r1 = r(e1, e0);
      const at = (p: number[]): V3 => [p[0], y - 0.15, p[1]];
      top.quad(at(c[1]), at(c[0]), r0, r1, tiled, 0.85);
      top.quad(at(c[3]), at(c[2]), r1, r0, tiled, 0.85);
      if (gable) {
        // The wall goes up to the ridge, a little way in under the tiles.
        const face = coat.map(v => v * (tile === FRONT.brick ? 0.3 : 0.62)) as V3;
        for (const [a, b, r] of [[c[2], c[1], r1], [c[0], c[3], r0]] as [number[], number[], V3][]) {
          const shrink = (p: number[]): V3 => [x + (p[0] - x) / 1.07, y - 0.15, z + (p[1] - z) / 1.07];
          const peak: V3 = [x + (r[0] - x) / 1.07, h - 0.08, z + (r[2] - z) / 1.07];
          top.quad(shrink(a), shrink(b), peak, peak, face, 0.9);
        }
      } else {
        top.quad(at(c[2]), at(c[1]), r1, r1, tiled, 0.85);
        top.quad(at(c[0]), at(c[3]), r0, r0, tiled, 0.85);
      }
    } else {
      const flat: V3 = style === 1 ? [0.44, 0.45, 0.46] : [0.4, 0.385, 0.36];
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(foot.map(p => new THREE.Vector2(p[0], p[1])), [])) {
        const v = [a, b, c].map(k => [foot[k][0], y, foot[k][1]] as V3);
        top.quad(v[0], v[1], v[2], v[2], flat, 0.9, 0, undefined, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]);
      }
      if (close && style !== 1 && span > 9) top.box(x, y - 0.1, z, roll * 3, 3.5, 2.6, 2.8, [0.46, 0.45, 0.43], 0.9, 0, false);
    }
    if (close && style === 1 && area > 200) {
      // Vents along the roof, which is what breaks its line against the sky.
      const long = Math.hypot(foot[1][0] - foot[0][0], foot[1][1] - foot[0][1]);
      const a = Math.atan2(foot[1][1] - foot[0][1], foot[1][0] - foot[0][0]);
      for (let e = -1; e <= 1; e++) {
        const p = [x + Math.cos(a) * e * long * 0.27, z + Math.sin(a) * e * long * 0.27];
        if (within(foot, p[0], p[1])) top.box(p[0], y - 0.1, p[1], a, 2.4, 1.1, 1.6, [0.55, 0.56, 0.57], 0.5, 0.3, false);
      }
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

/** The end of a stand: sheeted in, a rail up the slope, a door under the seats and the frame showing. `a` is its front, `b` its back. */
export function stairs(clad: Soup, steel: Soup, a: number[], b: number[], ground: [number, number], y: number, rise: number): void {
  const deep = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const at = (f: number, up: number): V3 => [a[0] + (b[0] - a[0]) * f, up, a[1] + (b[1] - a[1]) * f];
  wall(clad, a, b, ground, [y, y + rise], FRONT.steel, [0.7, 0.7, 0.69]);
  const turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
  bar(steel, at(0, y + 0.1), at(1, y + rise + 0.1), 0.16, CONCRETE, 0);
  bar(steel, at(0, y + 1.1), at(1, y + rise + 1.1), 0.04, [0.6, 0.6, 0.6]);
  const low = (f: number): number => ground[0] + (ground[1] - ground[0]) * f;
  for (let f = 0; f <= 1.001; f += 1 / Math.max(2, Math.round(deep / 4))) bar(steel, at(f, low(f)), at(f, y + rise * f + 1.1), f > 0 && f < 0.99 ? 0.09 : 0.14, FRAME);
  const f = Math.min(0.86, 1 - 2.2 / deep);
  const head = y + rise * f - low(f) - 1.2;
  if (deep > 8 && head > 2.4) {
    const d = at(f, low(f) + 1);
    steel.box(d[0], d[1], d[2], turn, 2.6, 2.6, 0.3, [0.55, 0.55, 0.53], 0.7);
    steel.box(d[0], d[1], d[2], turn, 2.1, 2.3, 0.36, [0.03, 0.03, 0.035], 0.9);
  }
}

/** The back of a stand between two points of it, `out` pointing away from the seats: the frame it stands on, a painted band under the roof, and a concourse of openings at the foot. */
export function rear(clad: Soup, steel: Soup, p: number[], q: number[], out: number[], lo: [number, number], hi: [number, number], tint: V3, band: V3): void {
  wall(clad, p, q, lo, hi, FRONT.steel, [tint[0] * 0.7 + 0.24, tint[1] * 0.7 + 0.24, tint[2] * 0.7 + 0.24]);
  bar(steel, [p[0] + out[0] * 0.25, lo[0], p[1] + out[1] * 0.25], [p[0] + out[0] * 0.25, hi[0], p[1] + out[1] * 0.25], 0.16, FRAME);
  const turned = Math.atan2(q[1] - p[1], q[0] - p[0]);
  const wide = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const low = Math.max(...lo) + 1;
  const head = (hi[0] + hi[1]) / 2;
  const slab = (up: number, l: number, h: number, thick: number, colour: V3): void => steel.box((p[0] + q[0]) / 2 + out[0] * 0.06, up, (p[1] + q[1]) / 2 + out[1] * 0.06, turned, l, h, thick, colour, 0.75, 0, false);
  slab(head - 1.5, wide, 1.5, 0.2, band);
  if (head - low <= 6) return;
  slab(low - 1.5, wide, 4.9, 0.12, CONCRETE);
  slab(low, Math.max(1, wide - 1.6), 2.7, 0.18, [0.035, 0.036, 0.04]);
  slab(low + 3.4, wide, 0.3, 0.5, FRAME);
  if (head - low > 9) slab(low + 5.6, wide * 0.7, 1, 0.2, [0.04, 0.05, 0.06]);
}

const TUBE: V3 = [0.52, 0.54, 0.56];
/**
 * The back of a stand that goes up for the race and comes down after it, which is what a street circuit has: open
 * scaffolding under the seats, from the ground (`lo`) to the top row (`top`). `front` is where the first row starts.
 */
export function scaffold(steel: Soup, p: number[], q: number[], front: [number[], number[]], lo: (x: number, z: number) => number, top: number, first: number): void {
  const wide = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const bays = Math.max(1, Math.round(wide / 2.6));
  const at = (e: number, f: number): number[] => {
    const along = (m: number[], n: number[]): number[] => [m[0] + ((n[0] - m[0]) * e) / bays, m[1] + ((n[1] - m[1]) * e) / bays];
    const [b, a] = [along(p, q), along(front[0], front[1])];
    return [b[0] + (a[0] - b[0]) * f, b[1] + (a[1] - b[1]) * f];
  };
  const spot = (e: number, f: number, y: number): V3 => {
    const v = at(e, f);
    return [v[0], y, v[1]];
  };
  const under = (f: number): number => top - 0.5 - (top - first) * f;
  const RANKS = [0, 0.3, 0.6];
  for (let e = 0; e < bays; e++) {
    for (const f of RANKS) {
      const v = at(e, f);
      const foot = lo(v[0], v[1]);
      if (under(f) - foot < 1) continue;
      bar(steel, spot(e, f, foot - 0.5), spot(e, f, under(f)), 0.055, TUBE, 0.6);
      const next = at(e + 1, f);
      const base = Math.max(foot, lo(next[0], next[1])) + 0.5;
      for (let y = base; y < under(f); y += 2) bar(steel, spot(e, f, y), spot(e + 1, f, y), 0.035, TUBE, 0.6);
      // Braced corner to corner, every other bay leaning the other way.
      if (f === 0) for (let y = base, k = e; y + 2 < under(f); y += 2, k++) bar(steel, spot(e + (k % 2), f, y), spot(e + 1 - (k % 2), f, y + 2), 0.028, TUBE, 0.6);
    }
    // The raker the steps are bolted to, and ties back through the frame.
    bar(steel, spot(e, 0, under(0)), spot(e, 1, under(1)), 0.08, FRAME);
    const v = at(e, 0);
    for (let y = lo(v[0], v[1]) + 2.5; y < under(0) - 0.6; y += 2) bar(steel, spot(e, 0, y), spot(e, Math.min(0.95, (top - 0.5 - y) / (top - first)), y), 0.03, TUBE, 0.6);
  }
}

/** What the seats are made in: blue, red, green, grey, as they are bought by the thousand. */
export const SEATS: V3[] = [[0.05, 0.13, 0.38], [0.45, 0.04, 0.035], [0.32, 0.33, 0.35], [0.04, 0.2, 0.11]];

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

export interface Rib { a: number[]; b: number[]; y: number }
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

/** The grandstands, full, on their own ground and turned the way they are turned. Returns how many there was room for. */
export function terraces(s: Site): number {
  const { land } = s;
  const seats = regions(s, s.mats.crowd);
  const frame = regions(s, s.mats.props);
  const sheets = regions(s, s.mats.facade);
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
    for (const mapped of runs) {
      const r = eased(mapped, p => (inside(s.box, p[0], p[1]) ? s.clear(p[0], p[1], 2.4) : true));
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
      const clad = sheets.at(r[0].a[0], r[0].a[1]);
      const face = (soup: Soup, p: V3, q: V3, qu: V3, pu: V3, c: V3, rough: number, uv?: number[]): void => {
        if (flip) soup.quad(q, p, pu, qu, c, rough, 0, uv && [uv[2], uv[3], uv[0], uv[1], uv[6], uv[7], uv[4], uv[5]]);
        else soup.quad(p, q, qu, pu, c, rough, 0, uv);
      };
      const tint: V3 = roofed ? ([[0.66, 0.67, 0.68], [0.1, 0.2, 0.42], [0.5, 0.08, 0.06]][index % 3] as V3) : FRAME;
      const colour = SEATS[index % SEATS.length];
      seating({
        points: r.map(p => ({ a: [p.a[0], foot(p), p.a[1]], b: [p.b[0], foot(p) + rise, p.b[1]] })),
        flip, rows: Math.max(3, Math.round(deep / 0.82)), colour, hung: true, full: s.t.def.wet ? 0.78 : 0.92, seed: index * 7 + stood, people: seat, steel, flags: s.aloft
      });
      for (let k = 0; k < ends; k++) {
        const p = r[k];
        const q = r[k + 1];
        const [y0, y1] = [foot(p), foot(q)];
        const at = (o: number[], y: number): V3 => [o[0], y, o[1]];
        face(steel, at(p.a, ground(p.a)), at(q.a, ground(q.a)), at(q.a, y1 + 0.5), at(p.a, y0 + 0.5), CONCRETE, 0.9);
        const over = rise + (roofed ? 4.8 : 1.1);
        rear(clad, steel, p.b, q.b, [(p.b[0] - p.a[0]) / deep, (p.b[1] - p.a[1]) / deep], [ground(p.b), ground(q.b)], [y0 + over, y1 + over], tint, roofed ? tint : [0.12, 0.2, 0.36]);
        if (roofed) {
          const lip = (o: { a: number[]; b: number[] }): number[] => [o.a[0] + (o.b[0] - o.a[0]) * 0.06, o.a[1] + (o.b[1] - o.a[1]) * 0.06];
          const [l0, l1] = [lip(p), lip(q)];
          face(steel, at(l0, y0 + over + 0.7), at(l1, y1 + over + 0.7), at(q.b, y1 + over), at(p.b, y0 + over), [0.62, 0.63, 0.64], 0.6);
          face(steel, at(l0, y0 + over + 0.1), at(l1, y1 + over + 0.1), at(l1, y1 + over + 0.95), at(l0, y0 + over + 0.95), tint, 0.5);
          bar(steel, at(p.b, y0 + over - 0.25), at(l0, y0 + over + 0.4), 0.14, FRAME);
          for (const f of [0.35, 0.7]) {
            const m = (o: number[], e: number[], y: number): V3 => [o[0] + (e[0] - o[0]) * f, y + over + 0.7 * (1 - f) - 0.2, o[1] + (e[1] - o[1]) * f];
            bar(steel, m(l0, p.b, y0), m(l1, q.b, y1), 0.08, FRAME);
          }
          const c = [p.a[0] + (p.b[0] - p.a[0]) * 0.7, p.a[1] + (p.b[1] - p.a[1]) * 0.7];
          steel.pole(c[0], y0 + rise * 0.7, c[1], 0.13, rise * 0.3 + 4.9, [0.7, 0.7, 0.68], 0.5, 0.2, 5);
        }
        s.shade([p.a, q.a, q.b, p.b], rise + (roofed ? 6 : 1.5));
        for (let e = 0; e <= 1; e += 0.3) for (let f = 0; f <= 1; f += 3 / Math.max(3, deep)) {
          const m0 = [p.a[0] + (q.a[0] - p.a[0]) * e, p.a[1] + (q.a[1] - p.a[1]) * e];
          const m1 = [p.b[0] + (q.b[0] - p.b[0]) * e, p.b[1] + (q.b[1] - p.b[1]) * e];
          s.take(m0[0] + (m1[0] - m0[0]) * f, m0[1] + (m1[1] - m0[1]) * f);
        }
      }
      for (const p of [r[0], r[ends]]) {
        stairs(clad, steel, p.a, p.b, [ground(p.a), ground(p.b)], foot(p), rise);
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
  sheets.done();
  return stood;
}

/** A square bar between two points. */
function bar(soup: Soup, a: V3, b: V3, r: number, c: V3, metal = 0.3): void {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l = Math.hypot(dx, dy, dz) || 1;
  // Across it and level, then across both.
  const flat = Math.hypot(dx, dz);
  const [ux, uz] = flat / l < 0.01 ? [1, 0] : [dz / flat, -dx / flat];
  const [vx, vy, vz] = [(dy * uz) / l, (dz * ux - dx * uz) / l, (-dy * ux) / l];
  const at = (p: V3, k: number): V3 => {
    const e = k % 4 === 0 || k % 4 === 3 ? r : -r;
    const f = k % 4 < 2 ? r : -r;
    return [p[0] + ux * e + vx * f, p[1] + vy * f, p[2] + uz * e + vz * f];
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
  if (!soup.empty) s.add(soup.geometry(), s.mats.props, true);
}
