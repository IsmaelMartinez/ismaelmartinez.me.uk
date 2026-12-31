/**
 * The shapes of the field's cars: how several are laid into one, how one is made lighter, and the bodies of eight teams, which have most
 * of their corners in common and nearly all of their panels of their own.
 */
import * as THREE from 'three';
import { drained } from './slim';

/** Metres a corner may move by to make the tiny car. */
export const TINY = 0.06;

/** Done with a shape that only another one was made of: its numbers go at once, and not when the collector thinks of it. */
export function spent(g: THREE.BufferGeometry | null | undefined): void {
  if (!g) return;
  for (const a of [g.index, ...Object.values(g.attributes)]) if (a) drained(a.array);
  g.dispose();
}

/**
 * In a coarse shadow map a car close to throws the shadow of the tiny one, which nobody could tell from its own. That is
 * laid in the same shape after the real one, and either is drawn by where the drawing begins (`real` and `proxy`). `g` is used up; `light` is not.
 */
export function withProxy(g: THREE.BufferGeometry, light: THREE.BufferGeometry): THREE.BufferGeometry {
  const small = clustered(light, TINY);
  const both = joined([g, small]);
  const { real, lean } = g.userData as Partial<Ranges>;
  Object.assign(both.userData, { ...g.userData, real: real ?? [0, g.index!.count], lean, proxy: [g.index!.count, small.index!.count] });
  both.setDrawRange(...(both.userData as Ranges).real);
  spent(g);
  spent(small);
  return both;
}

/** What a shape of many layers has to draw: all of it, the same corners with fewer triangles between them, and a shadow. */
export type Ranges = Record<'real' | 'lean' | 'proxy', [number, number]>;
/**
 * Lays the same shape after itself with everything closer together than `cell` run into one of its own corners: a phone's own car is five metres off and
 * a dot there is a centimetre and a half. Nothing goes to the card for it but a list of corners.
 */
export function leaned(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const { index, kept } = clusters(g, cell);
  const all = g.index!.count;
  const both = new (g.index!.array.constructor as Uint32ArrayConstructor)(all + index.length);
  both.set(g.index!.array);
  for (let k = 0; k < index.length; k++) both[all + k] = kept[index[k]];
  drained(g.index!.array);
  g.setIndex(new THREE.BufferAttribute(both, 1));
  Object.assign(g.userData, { real: [0, all], lean: [all, index.length] });
  g.setDrawRange(0, all);
  return g;
}

/** An attribute as the numbers it reads from, however it is kept. */
export const laidOut = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): { array: THREE.TypedArray; step: number; from: number } =>
  a instanceof THREE.InterleavedBufferAttribute ? { array: a.data.array, step: a.data.stride, from: a.offset } : { array: a.array, step: a.itemSize, from: 0 };

type Numbers = { set(from: ArrayLike<number>, at: number): void; [k: number]: number };

/**
 * Several shapes as one. three.js has its own way of doing this, which makes a list of every corner's number one by one, and
 * a field has millions of them: here each list is made once and as long as it has to be. All of them have an index, and the
 * same attributes, kept in the same way.
 */
export function joined(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  const count = list.reduce((n, g) => n + g.attributes.position.count, 0);
  const index = new (count > 65535 ? Uint32Array : Uint16Array)(list.reduce((n, g) => n + g.index!.count, 0));
  let [at, first] = [0, 0];
  for (const g of list) {
    const { array } = g.index!;
    for (let k = 0; k < array.length; k++) index[at++] = array[k] + first;
    first += g.attributes.position.count;
  }
  out.setIndex(new THREE.BufferAttribute(index, 1));
  const names = Object.keys(list[0].attributes);
  for (const name of names) {
    const { itemSize, normalized } = list[0].attributes[name];
    const kind = laidOut(list[0].attributes[name]).array.constructor as Float32ArrayConstructor;
    const all = new kind(count * itemSize);
    let to = 0;
    for (const g of list) {
      const a = g.attributes[name];
      const own = a && laidOut(a);
      if (!own || a.itemSize !== itemSize || a.normalized !== normalized || own.array.constructor !== kind || Object.keys(g.attributes).length !== names.length) throw new Error(`shapes that cannot be joined: ${name}`);
      if (own.step === itemSize) (all as Numbers).set(own.array.length === a.count * itemSize ? own.array : own.array.subarray(0, a.count * itemSize), to);
      else for (let k = 0; k < a.count; k++) for (let q = 0; q < itemSize; q++) all[to + k * itemSize + q] = own.array[k * own.step + own.from + q];
      to += a.count * itemSize;
    }
    out.setAttribute(name, new THREE.BufferAttribute(all, itemSize, normalized));
  }
  return out;
}

/**
 * Which corners of a shape are left with everything closer together than `cell` run into one point, for where that is less than a pixel, and the
 * triangles there still are between those. Points that face different ways or wear different paint are kept apart, so that it is lit and coloured as
 * the whole one is. `ends`: how many of them are left of the first so many of the old ones.
 */
function clusters(g: THREE.BufferGeometry, cell: number, marks: readonly number[] = []): { index: Uint16Array | Uint32Array; kept: Uint32Array; ends: number[] } {
  const { position, normal, uv, color } = g.attributes;
  const n = position.count;
  /** What tells one point from another, in whole numbers: its cell, the way it faces, and its paint and shade where it has any. */
  const TELLS = 12;
  const tells = new Int32Array(n * TELLS);
  // A table of its own, for there are half a million of them, and a key and an entry for each was forty megabytes a circuit.
  const slots = new Int32Array(2 ** Math.ceil(Math.log2(Math.max(4, n * 2)))).fill(-1);
  const to = new Uint32Array(n);
  const kept = new Uint32Array(n);
  let points = 0;
  for (let k = 0; k < n; k++) {
    const o = points * TELLS;
    tells[o] = Math.round(position.getX(k) / cell);
    tells[o + 1] = Math.round(position.getY(k) / cell);
    tells[o + 2] = Math.round(position.getZ(k) / cell);
    tells[o + 3] = Math.round(normal.getX(k) * 1.2);
    tells[o + 4] = Math.round(normal.getY(k) * 1.2);
    tells[o + 5] = Math.round(normal.getZ(k) * 1.2);
    if (uv) {
      tells[o + 6] = Math.round(uv.getX(k) * 24);
      tells[o + 7] = Math.round(uv.getY(k) * 24);
    }
    if (color) {
      tells[o + 8] = Math.round(Math.sqrt(color.getX(k)) * 4);
      tells[o + 9] = Math.round(Math.sqrt(color.getY(k)) * 4);
      tells[o + 10] = Math.round(Math.sqrt(color.getZ(k)) * 4);
      // And which piece of the paint it is, or one would run into the next through all there are between them.
      if (color.itemSize > 3) tells[o + 11] = Math.round(color.getW(k) * 16);
    }
    let h = 0;
    for (let q = 0; q < TELLS; q++) h = Math.imul(h ^ tells[o + q], 0x9e3779b1) ^ (h >>> 15);
    let s = (h ^ (h >>> 13)) & (slots.length - 1);
    for (; slots[s] >= 0; s = (s + 1) & (slots.length - 1)) {
      const p = slots[s] * TELLS;
      let q = 0;
      while (q < TELLS && tells[p + q] === tells[o + q]) q++;
      if (q === TELLS) break;
    }
    if (slots[s] < 0) {
      slots[s] = points;
      kept[points++] = k;
    }
    to[k] = slots[s];
  }
  /** Whether two of the kept ones are in one cell. */
  const near = (a: number, b: number): boolean => tells[a * TELLS] === tells[b * TELLS] && tells[a * TELLS + 1] === tells[b * TELLS + 1] && tells[a * TELLS + 2] === tells[b * TELLS + 2];
  const count = g.index ? g.index.count : position.count;
  const index = new (points > 65535 ? Uint32Array : Uint16Array)(count);
  let used = 0;
  const ends: number[] = [];
  for (let i = 0; i < count; i += 3) {
    while (marks[ends.length] === i) ends.push(used);
    const a = to[g.index ? g.index.getX(i) : i];
    const b = to[g.index ? g.index.getX(i + 1) : i + 1];
    const c = to[g.index ? g.index.getX(i + 2) : i + 2];
    if (!near(a, b) && !near(b, c) && !near(a, c)) {
      index[used++] = a;
      index[used++] = b;
      index[used++] = c;
    }
  }
  while (ends.length < marks.length) ends.push(used);
  const out = { index: index.slice(0, used), kept: kept.slice(0, points), ends };
  for (const a of [index, tells, slots, to, kept]) drained(a);
  return out;
}

/** The shape that makes. */
export function clustered(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  return only(g, clusters(g, cell));
}
function only(g: THREE.BufferGeometry, { index, kept }: { index: Uint16Array | Uint32Array; kept: Uint32Array }): THREE.BufferGeometry {
  const points = kept.length;
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    // As they were kept, whatever that is, so that the two can be joined.
    const own = laidOut(a);
    const list = new (own.array.constructor as Float32ArrayConstructor)(points * a.itemSize);
    for (let at = 0; at < points; at++) for (let q = 0; q < a.itemSize; q++) list[at * a.itemSize + q] = own.array[kept[at] * own.step + own.from + q];
    out.setAttribute(name, new THREE.BufferAttribute(list, a.itemSize, a.normalized));
  }
  out.setIndex(new THREE.BufferAttribute(index, 1));
  drained(kept);
  return out;
}

/** What one car is made of, in the order it is drawn in: its nose, what is always there, and its tail. */
export type Built = readonly [nose: readonly THREE.BufferGeometry[], body: readonly THREE.BufferGeometry[], tail: readonly THREE.BufferGeometry[]];
/** By which wings are on it, 1 the front and 2 the rear, and then the nose and the tail by themselves. */
export interface Body { whole: THREE.BufferGeometry[]; nose: THREE.BufferGeometry; tail: THREE.BufferGeometry }

/** The part of a run in three that is wanted: without its nose it begins later, without its tail it ends sooner. */
const run = (from: number, [a, b, c]: readonly number[], whole: number): [number, number] => {
  const first = whole & 1 ? 0 : a;
  return [from + first, (whole & 2 ? c : b) - first];
};
const longest = (list: readonly THREE.BufferGeometry[]): number => list.reduce((n, g) => n + g.index!.count, 0);

/** Every one of these is a run of the same list of corners, so that a car with a wing off costs next to nothing. `runs`: where each layer begins, and its ends. */
function bodies(g: THREE.BufferGeometry, runs: Partial<Record<keyof Ranges, [from: number, ends: readonly number[]]>>, shade?: object): Body {
  const cutTo = (range: (from: number, ends: readonly number[]) => [number, number]): THREE.BufferGeometry => {
    const own = new THREE.BufferGeometry();
    own.setIndex(g.index);
    for (const [name, a] of Object.entries(g.attributes)) own.setAttribute(name, a);
    own.boundingSphere = g.boundingSphere;
    for (const [layer, [from, ends]] of Object.entries(runs)) own.userData[layer] = range(from, ends);
    own.setDrawRange(...(own.userData as Ranges).real);
    return own;
  };
  const whole = [0, 1, 2, 3].map(w => cutTo((from, ends) => run(from, ends, w)));
  // Whole ones throw the same shadow, whoever's they are: on so coarse a map nobody could say whose it is.
  if (shade) whole[3].userData.shade = shade;
  return { whole, nose: cutTo((from, [a]) => [from, a]), tail: cutTo((from, [, b, c]) => [from + b, c - b]) };
}

/**
 * Bodies that share what they have in common: every corner is kept once, and a car is a list of them. With a `cell` each list has a lighter one after
 * it (`leaned`), and with a `light` car that one's, which is the shadow of them all (`withProxy`). What goes in is not used up. Each
 * is made when it is asked for, so that the page can draw between one and the next.
 */
export function shared(cars: readonly Built[], cell = 0, light?: Built): (() => Body)[] {
  // As many to a pool as it can hold with numbers of two bytes: what the pools then have twice weighs a sixth of what longer numbers would.
  const pools: Built[][] = [];
  for (const car of cars) {
    const last = pools.at(-1);
    if (last && [...cornersOf([...last, car], light)].reduce((n, g) => n + g.attributes.position.count, 0) <= 65535) last.push(car);
    else pools.push([car]);
  }
  const shade = {};
  return pools.flatMap(of => pooled(of, shade, cell, light));
}
/** The shapes that some cars are made of, each of them once. */
const cornersOf = (cars: readonly Built[], light?: Built): Set<THREE.BufferGeometry> => new Set([...cars.flat(2), ...(light?.flat() ?? [])]);

function pooled(cars: readonly Built[], shade: object, cell: number, light?: Built): (() => Body)[] {
  const all = [...cornersOf(cars, light)];
  const pool = joined(all);
  pool.computeBoundingSphere();
  drained(pool.index!.array);
  const first = new Map<THREE.BufferGeometry, number>();
  let n = 0;
  for (const g of all) {
    first.set(g, n);
    n += g.attributes.position.count;
  }
  const Kind = n > 65535 ? Uint32Array : Uint16Array;
  const ends = (car: Built): number[] => car.map((_, k) => longest(car.slice(0, k + 1).flat()));
  return cars.map(car => () => {
    const list = car.flat();
    const own = ends(car);
    const real = own[2];
    let [lean, its, kept]: [ReturnType<typeof clusters> | null, number[], number[]] = [null, [], []];
    if (cell) {
      const one = joined(list);
      lean = clusters(one, cell, own);
      its = lean.ends;
      // From its place in this car to its place among them all.
      kept = list.flatMap(g => Array.from({ length: g.attributes.position.count }, (_, k) => first.get(g)! + k));
      spent(one);
    }
    const index = new Kind(real + (lean?.index.length ?? 0) + (light ? longest(light.flat()) : 0));
    let at = 0;
    const lay = (g: THREE.BufferGeometry): void => {
      const from = first.get(g)!;
      const { array } = g.index!;
      for (let k = 0; k < array.length; k++) index[at++] = array[k] + from;
    };
    list.forEach(lay);
    if (lean) for (const k of lean.index) index[at++] = kept[lean.kept[k]];
    const proxy = at;
    light?.flat().forEach(lay);
    const g = new THREE.BufferGeometry();
    g.setIndex(new THREE.BufferAttribute(index, 1));
    for (const [name, a] of Object.entries(pool.attributes)) g.setAttribute(name, a);
    g.boundingSphere = pool.boundingSphere;
    return bodies(g, { real: [0, own], ...(lean && { lean: [real, its] }), ...(light && { proxy: [proxy, ends(light)] }) }, light && shade);
  });
}

/** The three of a car as one each with everything closer than `cell` run together, by themselves or as a body. */
export function lightened(car: Built, cell: number): Body {
  const one = joined(car.flat());
  const less = clusters(one, cell, car.map((_, k) => longest(car.slice(0, k + 1).flat())));
  const g = only(one, less);
  g.computeBoundingSphere();
  spent(one);
  return bodies(g, { real: [0, less.ends] });
}
