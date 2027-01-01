/**
 * Who goes by, and where. Everybody has a stretch of the street with nobody in
 * it who has a name and nothing on it that matters, and one person to a stretch,
 * so that no two of them ever meet, umbrellas and all. They come out of a door
 * or in from the edge, go along it, and are gone for a while.
 */
import { hash01 } from '../engine';

export type Street = 'harbour' | 'square';
interface Stretch {
  from: number;
  to: number;
  /** What there is at each end: the edge of the place, a door, or only somewhere to turn round. */
  ends: readonly [End, End];
  /** Units a second. */
  pace: number;
  /** How far down the picture, where there is something to go round. */
  low?: number;
  /** Where to stand about, when it is not half way. */
  stands?: number;
}
type End = 'edge' | 'door' | 'turn';

export const STRETCHES: Record<Street, readonly Stretch[]> = {
  harbour: [
    { from: -40, to: 372, ends: ['edge', 'door'], pace: 19 },
    // In and out of the arch, and short of the telephone box, whose sign a grown head would hide.
    { from: 550, to: 624, ends: ['door', 'turn'], pace: 14, stands: 596 },
    { from: 1490, to: 1740, ends: ['turn', 'edge'], pace: 17, low: 312 }
  ],
  square: [
    { from: 344, to: 462, ends: ['turn', 'door'], pace: 12 },
    { from: 1143, to: 1222, ends: ['door', 'turn'], pace: 11, stands: 1216 },
    { from: 1412, to: 1540, ends: ['turn', 'edge'], pace: 17 }
  ]
};
/** How far down the picture they walk. */
export const PATH = 295;
/** This near to Paco they think better of it. */
export const SHY = 60;
/** What an umbrella needs on each side. */
export const ELBOWS = 38;
/** How long it takes to go through a door, and to leave when there is something on. */
const THROUGH = 14;
const HURRY = 150;
/** For how long somebody stops to look at whatever Paco is looking at, and how much of that is thinking no more of it than it deserves. */
const [STOPS, SHAKES] = [2.9, 0.9];
/** Seconds after it is over before anybody shows a face. */
const QUIET = 3;

export interface Passer {
  x: number;
  /** Whose looks he has. */
  i: number;
  dir: 1 | -1;
  y: number;
  /** How far he has gone in all, which is what moves his legs. */
  walked: number;
  /** How much of him there is, in a doorway. */
  shown: number;
  /** Where he looks while he has stopped for something, which goes by nothing but what he sees. */
  looks?: 1 | -1;
}
interface Walker extends Passer {
  /** Seconds until he comes out. */
  away: number;
  outings: number;
  /** Seconds left of whatever he has stopped for, and none once he has given it up for this time. */
  stops: number;
}

export function createPassers() {
  let where: Street | null = null;
  let last = 0;
  let all: Walker[] = [];
  /** Where Paco was, and for how long he has been there. */
  let stands = 0;
  let stood = 0;

  const exits = (s: Stretch) => ([0, 1] as const).filter(e => s.ends[e] !== 'turn');
  const at = (s: Stretch, e: 0 | 1) => (e ? s.to : s.from);

  function enter(w: Walker, n: number, s: Stretch): void {
    const ways = exits(s);
    const e = ways[w.outings++ % ways.length];
    w.x = at(s, e);
    w.dir = e ? -1 : 1;
    w.i = n * 5 + w.outings * 3;
    w.stops = STOPS;
  }

  /** Whoever stands about looking at something has somebody come and look at it too. He does not see it. */
  function stops(w: Walker, s: Stretch, dt: number, paco: number, face: 1 | -1, stood: number): boolean {
    w.looks = undefined;
    if (!w.stops) return false;
    const begun = w.stops < STOPS;
    const near = Math.abs(w.x - paco);
    if (!begun && (stood < 3 || near < SHY + 12 || near > 170 || w.x - s.from < THROUGH + 4 || s.to - w.x < THROUGH + 4)) return false;
    w.stops = near < SHY + 4 || stood < 3 ? 0 : Math.max(0, w.stops - dt);
    if (!w.stops) return false;
    // Two seconds of that, and then his head goes from side to side.
    const shakes = Math.floor((SHAKES - w.stops) / 0.22);
    w.looks = w.stops < SHAKES && shakes % 2 ? (face > 0 ? -1 : 1) : face;
    return true;
  }

  /** Nobody comes out of a door into his face. */
  const free = (x: number, paco: number) => Math.abs(x - paco) >= SHY + 10;

  function go(w: Walker, n: number, s: Stretch, dt: number, paco: number, clear: boolean): void {
    if (w.away > 0) {
      w.away = clear ? Math.max(QUIET, w.away) : w.away - dt;
      if (w.away > 0) return;
      enter(w, n, s);
      if (!free(w.x, paco)) w.away = 1;
      return;
    }
    if (clear || Math.abs(w.x - paco) < SHY) {
      // Out by the nearest way, and past nobody to get there if there is another.
      const ways = [...exits(s)].sort((a, b) => Math.abs(at(s, a) - w.x) - Math.abs(at(s, b) - w.x));
      const out = clear ? ways[0] : (ways.find(e => (at(s, e) - w.x) * (paco - w.x) <= 0) ?? null);
      w.dir = out === null ? (w.x < paco ? -1 : 1) : at(s, out) > w.x ? 1 : -1;
    } else if (Math.abs(w.x + w.dir * 8 - paco) < SHY + 8 && (paco - w.x) * w.dir > 0) w.dir = w.dir > 0 ? -1 : 1;
    const step = dt * (clear ? HURRY : s.pace);
    w.x += w.dir * step;
    w.walked += step;
    for (const e of [0, 1] as const) {
      if (e ? w.x < s.to : w.x > s.from) continue;
      w.x = at(s, e);
      if (s.ends[e] === 'turn') w.dir = e ? -1 : 1;
      else if (w.dir > 0 === !!e) w.away = clear ? QUIET : 4 + hash01(n * 7 + w.outings, 61) * 9;
    }
  }

  return {
    /** Everybody there is to see. `clear` is for when there is something on. */
    step(street: Street, clock: number, still: boolean, paco: number, clear: boolean, face: 1 | -1 = 1): Passer[] {
      const stretches = STRETCHES[street];
      if (street !== where || clock < last) {
        where = street;
        all = stretches.map((s, n) => {
          const w: Walker = { x: s.from + (0.25 + hash01(n, 63) * 0.5) * (s.to - s.from), y: s.low ?? PATH, i: n * 5, dir: n % 2 ? 1 : -1, walked: 0, shown: 1, away: 0, outings: n, stops: STOPS };
          if (clear || !free(w.x, paco)) w.away = 2 + n;
          return w;
        });
        last = clock;
      }
      // With nothing moving they stand about in the middle of their stretch, or are not there.
      if (still) return clear ? [] : stretches.map((s, n): Passer => ({ x: s.stands ?? (Math.max(20, s.from) + s.to) / 2, y: s.low ?? PATH, i: n * 5, dir: n % 2 ? 1 : -1, walked: 0, shown: 1 })).filter(w => free(w.x, paco));
      const dt = Math.min(0.1, clock - last);
      last = clock;
      stood = paco === stands ? stood + dt : 0;
      stands = paco;
      all.forEach((w, n) => {
        // Whoever is called away in the middle of looking looks where he goes, and uses his legs.
        if (clear) w.looks = undefined;
        if (clear || w.away > 0 || !stops(w, stretches[n], dt, paco, face, stood)) go(w, n, stretches[n], dt, paco, clear);
      });
      all.forEach((w, n) => {
        const s = stretches[n];
        const deep = Math.min(THROUGH, ...exits(s).filter(e => s.ends[e] === 'door').map(e => Math.abs(at(s, e) - w.x)));
        w.shown = Math.ceil(Math.max(0.1, deep / THROUGH) * 4) / 4;
      });
      return all.filter(w => w.away <= 0);
    }
  };
}
