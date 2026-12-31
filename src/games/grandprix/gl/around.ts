/**
 * Everything beyond the barriers that the map knows about: the hills and the
 * water, streets of houses, the grandstands where they really stand, and the
 * few things a circuit is recognised by.
 */
import * as THREE from 'three';
import { FRONT, Soup, plinth, wall, type V3 } from './build';
import { farCity } from './city';
import { LIVING, type Living } from './houses';
import { floorOf, furnish, storeys } from './cottage';
import type { Aloft } from './crowd';
import { HILLS_FROM } from './skyline';
import { COVER, coverTint, inside, type Land } from './land';
import type { Surfaces } from './materials';
import { clamp } from '../../engine/math';
import type { TreeKind } from '../circuits';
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
  /** A tree of its own, `tall` metres high. */
  plant(x: number, z: number, kind: TreeKind, tall: number): void;
}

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
  const mix = (a: V3, b: V3, q: number): V3 => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q];
  const turf = (x: number, z: number): V3 => {
    const f = noise2(x / 420, z / 420 + 4);
    const worn = clamp(noise2(x / 130 + 9, z / 130) * 2.4 - 1.35, 0, 1) * t.def.bare * 0.8;
    return mix([(0.07 + 0.06 * f) * g[0], (0.088 + 0.045 * f) * g[1], 0.032 * g[2]], t.def.soil, worn);
  };
  const STEP = 40;
  s.add(sheet(land.x0, land.z0, STEP, Math.floor((land.x1 - land.x0) / STEP) + 1, Math.floor((land.z1 - land.z0) / STEP) + 1, (x, z) => {
    const kind = land.coverAt(x, z);
    const [r, gg, b, much] = coverTint(kind, noise2(x / 190 + 3, z / 190), t.def);
    let y = land.heightAt(x, z);
    if (inside(box, x, z, 6)) y = Math.min(y, s.groundAt(x, z)) - 2.5;
    if (kind === COVER.water) y -= 4;
    return { y, c: mix(turf(x, z), [r, gg, b], much) };
  }, (x, z) => inside(box, x, z, 30)), s.mats.far, false, false);
  const lat = { x0: land.x0 + 60, z0: land.z0 + 60, x1: land.x1 - 60, z1: land.z1 - 60 };
  const [midX, midZ] = [land.farX, land.farZ].map(v => v + ((land.farN - 1) * land.farStep) / 2);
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
  }, (x, z) => inside(lat, x, z, 100) || Math.hypot(x - midX, z - midZ) > HILLS_FROM), s.mats.far, false, false);

  // A city does not stop at the edge of the map.
  farCity(s, town);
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
export function regions(s: Site, material: THREE.Material, wider = WIDER): { at(x: number, z: number): Soup; done(): void } {
  const all = new Map<string, { soup: Soup; x: number; z: number }>();
  return {
    at(x, z) {
      const size = REGION * (s.lite ? wider : 1) * (inside(s.box, x, z, 60) ? 1 : 3);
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

/** Every three metres of what a footprint covers. */
function inner(foot: number[][], f: (x: number, z: number) => void): void {
  const xs = foot.map(p => p[0]);
  const zs = foot.map(p => p[1]);
  for (let a = Math.min(...xs); a <= Math.max(...xs); a += 3) for (let b = Math.min(...zs); b <= Math.max(...zs); b += 3) if (within(foot, a, b)) f(a, b);
}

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

/** How far from the road a house is still looked at, and how far on a phone, which gets no more of it than a chimney. */
const LOOKED_AT = 150;
const LOOKED_AT_LITE = 90;

export function buildings(s: Site): number {
  const { land, t } = s;
  const walls = regions(s, s.mats.facade);
  const tops = regions(s, s.mats.props);
  const living = LIVING[t.id];
  const margin = t.def.street ? 0.5 : 3;
  let stood = 0;
  // Where there is a building already, in squares of three metres.
  const built = new Set<number>();
  const square = (x: number, z: number): number => Math.round(x / 3) * 100003 + Math.round(z / 3);
  for (const { foot } of land.blocks) if (inside(s.box, foot[0][0], foot[0][1])) inner(foot, (x, z) => built.add(square(x, z)));
  const free = (x: number, z: number): boolean => inside(s.box, x, z, 4) && !built.has(square(x, z)) && s.clear(x, z, 1.5);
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
    const levels = foot.map(p => s.groundAt(p[0], p[1]));
    const low = Math.min(...levels);
    /** Somebody's house, and not a shed or one of a row: it stands on a floor of its own and is whole storeys high. */
    const house = close && style !== 1 && !living.rows && t.def.street !== 'riviera';
    const floor = floorOf(low, Math.max(...levels));
    const ground = house ? floor : low - 1.2;
    const y = house ? floor + storeys(low + tall - floor) : low + tall;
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
      for (let k = 0; k < m; k++) plinth(top, foot[k], foot[(k + 1) % m], s.groundAt, t.def.street ? 0.9 : 0.4, living.foot, turn, house ? floor : undefined, s.lite ? 9 : 4);
    }
    const tiled = living.roofs[Math.floor(((roll * 41) % 1) * living.roofs.length)];
    const span = Math.min(Math.hypot(foot[1][0] - foot[0][0], foot[1][1] - foot[0][1]), Math.hypot(foot[2][0] - foot[1][0], foot[2][1] - foot[1][1]));
    const flip = m === 4 && Math.hypot(foot[1][0] - foot[0][0], foot[1][1] - foot[0][1]) < Math.hypot(foot[2][0] - foot[1][0], foot[2][1] - foot[1][1]) ? 1 : 0;
    const ridge = m === 4 && style === 0 && tall < 16 && span < 17 && (roll * 61) % 1 >= living.flat;
    const gable = (roll * 73) % 1 < living.gable;
    const h = ridge ? y + span * (gable ? 0.38 : 0.3) : y;
    if (ridge) {
      // A ridge along the longer way, hipped at its ends or run out to a gable.
      const run = gable ? 0 : 0.22;
      const c = [0, 1, 2, 3].map(k => foot[(k + flip) % 4]).map(p => [x + (p[0] - x) * 1.07, z + (p[1] - z) * 1.07]);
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
    const road = house && m === 4 && tall < 16 ? t.nearest(x, z) : null;
    if (road && road.i >= 0 && road.dist < (s.lite ? LOOKED_AT_LITE : LOOKED_AT)) {
      const turn = foot.reduce((q, p, k) => q + p[0] * foot[(k + 1) % m][1] - foot[(k + 1) % m][0] * p[1], 0) > 0 ? 1 : -1;
      furnish(top, { foot, floor, eaves: y, top: h, first: flip, turn, ridge, roll, living, coat, roof: tiled }, s.groundAt, free, s.lite);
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
      inner(foot, s.take);
    }
  }
  walls.done();
  tops.done();
  return stood;
}
