/**
 * What can be seen from where. Half or more of a circuit that lies in front of a camera is behind a hill, a stand or a wood,
 * and is drawn all the same unless somebody knows better: a phone pays for every such draw. So it is worked out beforehand,
 * by looking round from every stretch of the road and of the pit lane (`scripts/grandprix/sights.js`), and kept as a list
 * for each. The lists hold for any camera that stands about where a driver's does, whichever way it looks, the mirrors'
 * included. From anywhere else, or of anything they do not know, everything is drawn.
 */
import type { CircuitId } from '../circuits';
import { fromLine, laneOffset, laneOf, pitSide, pitWall } from '../pits';
import { DS, groundY, wrap, type Track } from '../track';

const FILES = import.meta.glob<string>('../assets/sights/*.bin', { query: '?url', import: 'default', eager: true });

/** Metres of road, and of lane, to a list. */
export const STEP = 20;
/** Metres past the edge of the road, and over it, that a camera still counts as a driver's. */
const ASIDE = 3;
const HIGH = 4.6;
/** Nearer than this everything is drawn: a list is made for a stretch and not for a place, and what is close by moves most from one to the other. */
export const CLOSE = 60;
/** With more than this share of the circuit unknown to the lists it has been rebuilt since, and what used to stand in front of things may be gone. */
export const STRANGE = 0.12;

/** A thing that never moves, by what tells it from the others: what it is made of, where it is, how wide and of how many corners. */
export interface Thing {
  name: string;
  x: number;
  y: number;
  z: number;
  r: number;
  count: number;
}

export interface Lists {
  things: Thing[];
  /** Lists of the road, then those of the lane from `lane` metres from the line on. */
  road: number;
  lane: number;
  lanes: number;
  /** A bit for each thing, `wide` bytes to a list. */
  bits: Uint8Array;
}

/** How many bytes a list of `n` things takes. */
export const wideOf = (n: number): number => Math.ceil(n / 8);

/** Where the lane's lists begin, metres from the line, and how many there are, for the circuit as it is now. */
export function laneRows(t: Track): [number, number] {
  const L = laneOf(t);
  const from = Math.floor(L.open / STEP) * STEP;
  return [from, Math.ceil((L.shut - from) / STEP)];
}
export const roadRows = (t: Track): number => Math.ceil(t.length / STEP);

/** Which list to go by for a camera there, or -1 where none was made. */
export function rowAt(t: Track, l: Pick<Lists, 'road' | 'lane' | 'lanes'>, x: number, y: number, z: number): number {
  const { i } = t.nearest(x, z);
  if (i < 0) return -1;
  const dx = x - t.x[i];
  const dz = z - t.z[i];
  const s = wrap(i * DS + dx * t.tx[i] + dz * t.tz[i], t.length);
  const d = dz * t.tx[i] - dx * t.tz[i];
  const up = y - groundY(t, s, d);
  if (up < 0.3 || up > HIGH) return -1;
  if (Math.abs(d) < t.half + ASIDE) {
    const k = Math.floor(s / STEP);
    return k < l.road ? k : -1;
  }
  const u = fromLine(t, s);
  const k = Math.floor((u - l.lane) / STEP);
  if (d * pitSide(t) < 0 || k < 0 || k >= l.lanes) return -1;
  // As far over as a car goes that pulls in to its box, and the camera beside it.
  return Math.abs(d) < Math.abs(laneOffset(t, u, u)) + ASIDE ? l.road + k : -1;
}

/** Where to look round from for one list: across the road or the lane and at a seat's and a boom's height, every so often along it. */
export function eyesFor(t: Track, l: Pick<Lists, 'road' | 'lane'>, row: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  const at = (s: number, d: number, up: number): void => {
    const q = wrap(s, t.length);
    const i = Math.floor(q / DS) % t.n;
    const f = q - i * DS;
    out.push([t.x[i] + t.tx[i] * f - t.tz[i] * d, groundY(t, q, d) + up, t.z[i] + t.tz[i] * f + t.tx[i] * d]);
  };
  const edge = t.half + ASIDE - 0.5;
  if (row < l.road) {
    // From one side, the middle and the other by turns, since a list has its neighbours' in it as well. Past the edge is behind the wall in a tunnel: without the middle the town beyond the mouth of Monaco's was missing.
    at(row * STEP, [-edge, 0, edge][row % 3], [2.6, 1.6, 2.6][row % 3]);
    return out;
  }
  const u = l.lane + (row - l.road) * STEP;
  const side = pitSide(t);
  const wall = pitWall(t, u);
  at(u, side * (wall + 1), 2.8);
  at(u + STEP / 2, laneOffset(t, u + STEP / 2, u + STEP / 2) + side, 3);
  return out;
}

const HEAD = 16;
/** One file: how many of everything, the names, the things, the bits. */
export function written(l: Lists): Uint8Array {
  const names = [...new Set(l.things.map(q => q.name))];
  const text = new TextEncoder().encode(names.join('\n'));
  const body = HEAD + ((text.length + 3) & ~3);
  const out = new Uint8Array(body + l.things.length * 16 + l.bits.length);
  const view = new DataView(out.buffer);
  [l.things.length, l.road, l.lane, l.lanes].forEach((v, k) => view.setInt16(k * 2, v, true));
  view.setUint32(8, text.length, true);
  out.set(text, HEAD);
  l.things.forEach((q, k) => {
    const at = body + k * 16;
    [q.x, q.y, q.z, q.r].forEach((v, e) => view.setInt16(at + e * 2, Math.round(v * 4), true));
    view.setUint32(at + 8, q.count, true);
    view.setUint32(at + 12, names.indexOf(q.name), true);
  });
  out.set(l.bits, body + l.things.length * 16);
  return out;
}
export function read(file: ArrayBuffer): Lists {
  const view = new DataView(file);
  const [count, road, lane, lanes] = [0, 2, 4, 6].map(at => view.getInt16(at, true));
  const long = view.getUint32(8, true);
  const names = new TextDecoder().decode(new Uint8Array(file, HEAD, long)).split('\n');
  const body = HEAD + ((long + 3) & ~3);
  const things = Array.from({ length: count }, (_, k): Thing => {
    const at = body + k * 16;
    const [x, y, z, r] = [0, 2, 4, 6].map(e => view.getInt16(at + e, true) / 4);
    return { name: names[view.getUint32(at + 12, true)], x, y, z, r, count: view.getUint32(at + 8, true) };
  });
  const bits = new Uint8Array(file, body + count * 16);
  // One that broke off on the way would say of everything past its end that it cannot be seen.
  if (!count || bits.length !== (road + lanes) * wideOf(count)) throw new Error('not the whole of it');
  return { things, road, lane, lanes, bits };
}

/** For each thing there is, which of the lists' it is, or -1. Nothing at all when too much is not what it was. */
export function known(things: readonly Thing[], l: Lists, most = STRANGE): Int16Array | null {
  const left = new Map<string, number[]>();
  l.things.forEach((q, k) => {
    const key = `${q.name} ${q.count}`;
    const some = left.get(key);
    if (some) some.push(k);
    else left.set(key, [k]);
  });
  let strange = 0;
  const out = new Int16Array(things.length).fill(-1);
  things.forEach((q, k) => {
    const some = left.get(`${q.name} ${q.count}`) ?? [];
    const at = some.findIndex(e => {
      const o = l.things[e];
      return Math.abs(o.x - q.x) < 0.5 && Math.abs(o.y - q.y) < 0.5 && Math.abs(o.z - q.z) < 0.5 && Math.abs(o.r - q.r) < 0.5;
    });
    if (at < 0) strange++;
    else out[k] = some.splice(at, 1)[0];
  });
  // Those that went missing stood in front of something as well.
  const gone = l.things.length - (things.length - strange);
  return Math.max(strange, gone) > most * l.things.length ? null : out;
}

export const seenIn = (l: Lists, row: number, k: number): boolean => (l.bits[row * wideOf(l.things.length) + (k >> 3)] & (1 << (k & 7))) !== 0;

/** Milliseconds that a circuit waits for its lists. */
const WAITS = 6000;
/** The lists of a circuit; none if there are none or they do not come, in time and whole, and then everything is drawn. */
export async function loadSights(id: CircuitId): Promise<Lists | null> {
  const url = FILES[`../assets/sights/${id}.bin`];
  if (!url) return null;
  let late: ReturnType<typeof setTimeout> | undefined;
  try {
    const come = fetch(url).then(async file => (file.ok ? read(await file.arrayBuffer()) : null)).catch(() => null);
    return await Promise.race([come, new Promise<null>(r => void (late = setTimeout(r, WAITS, null)))]);
  } finally {
    clearTimeout(late);
  }
}

/** With a longer lens than this against a normal one, as a television camera's, things can be made out that the lists were not made for. */
const WIDE = 1.35;
/** Metres beyond which a phone's mirror shows only what the rest stands on, and how many dots wide a thing has to be in it. */
const BEHIND = 250;
const DOTS = 4;
/** What a mirror has no use for: too thin, or only a dark line under something. */
const THIN = new Set(['tufts', 'footing', 'fence', 'rail', 'lamps']);
const BASE = new Set(['ground', 'water']);
interface Spot {
  x: number;
  y: number;
  z: number;
}

export interface Watch {
  /** Goes by these lists from now on, or by none. False if they are of some other circuit. */
  use(l: Lists | null): boolean;
  /** Which of the things are to be drawn, a 1 for each, for a camera at `eye`. What the others throw a shadow on may be seen all the same: that is for whoever draws the sun's map. */
  look(eye: Spot, lens: number): Uint8Array;
  /** Whether one of them can be left out of a mirror a few dozen dots high, `sharp` dots to a metre seen from a metre away. */
  spare(k: number, from: Spot, sharp: number): boolean;
}

/** The lists of the stretches before and after one: round the line on the road, and in the pit lane no further than its ends. */
export function beside(l: Pick<Lists, 'road' | 'lanes'>, row: number): [number, number] {
  if (row < l.road) return [(row + l.road - 1) % l.road, (row + 1) % l.road];
  return [Math.max(l.road, row - 1), Math.min(l.road + l.lanes - 1, row + 1)];
}
export function createWatch(t: Track, things: readonly Thing[]): Watch {
  // Where each is and how wide, in one row: asked for every frame, and numbers read off things one by one are litter.
  const where = new Float32Array(things.flatMap(q => [q.x, q.y, q.z, q.r]));
  const thin = new Uint8Array(things.map(q => (THIN.has(q.name) ? 1 : 0)));
  const base = new Uint8Array(things.map(q => (BASE.has(q.name) ? 1 : 0)));
  const on = new Uint8Array(things.length).fill(1);
  /** What the list gone by at present says of each. */
  const listed = new Uint8Array(things.length).fill(1);
  let lists: Lists | null = null;
  let which: Int16Array | null = null;
  let row = -1;
  let [sx, sy, sz] = [1e9, 0, 0];
  return {
    use(l) {
      // Nor by those of a road of another length, whose stretches are not these.
      which = l && l.road === roadRows(t) ? known(things, l) : null;
      lists = which && l;
      row = -1;
      listed.fill(1);
      sx = 1e9;
      return lists !== null;
    },
    look(eye, lens) {
      const ex = eye.x;
      const ey = eye.y;
      const ez = eye.z;
      if (lists && which && (sx - ex) ** 2 + (sy - ey) ** 2 + (sz - ez) ** 2 > 0.25) {
        [sx, sy, sz] = [ex, ey, ez];
        const now = rowAt(t, lists, ex, ey, ez);
        if (now !== row && now >= 0) {
          // And whatever is to be seen from the stretches beside this one: through a gap between two trees a stand may be in view for a few metres, none of which was looked from.
          const [a, b] = beside(lists, now);
          for (let k = 0; k < on.length; k++) {
            const q = which[k];
            listed[k] = q < 0 || seenIn(lists, now, q) || seenIn(lists, a, q) || seenIn(lists, b, q) ? 1 : 0;
          }
        }
        row = now;
      }
      if (row < 0 || lens > WIDE) return on.fill(1);
      for (let k = 0; k < on.length; k++) {
        const o = k * 4;
        const x = where[o];
        const y = where[o + 1];
        const z = where[o + 2];
        const r = where[o + 3];
        on[k] = listed[k] || (x - ex) ** 2 + (y - ey) ** 2 + (z - ez) ** 2 < (r + CLOSE) ** 2 ? 1 : 0;
      }
      return on;
    },
    spare(k, from, sharp) {
      const o = k * 4;
      const r = where[o + 3];
      const away = (where[o] - from.x) ** 2 + (where[o + 1] - from.y) ** 2 + (where[o + 2] - from.z) ** 2;
      if (away < r * r * 0.25) return false;
      return thin[k] === 1 || away > ((2 * r * sharp) / DOTS) ** 2 || (!base[k] && away > (r + BEHIND) ** 2);
    }
  };
}

/** What a thing on the list is drawn as. */
interface Shown {
  visible: boolean;
  castShadow: boolean;
}
/**
 * Shows those that are wanted and none of the others. `sized` have been told already whether anything of them could be made out,
 * and are not shown again if not. Of what is left out `unseen` has in the end whatever throws a shadow, which has to be in the
 * way of the sun all the same: with it low a stand behind the trees darkens the road a hundred metres off.
 */
export function leaveOut<T extends Shown>(some: readonly { mesh: T }[], wanted: Uint8Array, sized: ReadonlySet<object>, unseen: T[]): void {
  unseen.length = 0;
  for (let k = 0; k < some.length; k++) {
    const { mesh } = some[k];
    if (!sized.has(mesh)) mesh.visible = true;
    if (wanted[k] || !mesh.visible) continue;
    mesh.visible = false;
    if (mesh.castShadow) unseen.push(mesh);
  }
}
