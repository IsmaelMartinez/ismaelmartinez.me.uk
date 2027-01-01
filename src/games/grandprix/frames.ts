/**
 * Keeps the frames coming. When the machine falls behind, the picture gives way a rung at a time and comes back when there
 * is room for it. Nothing here is heard or seen of by itself: the stage reads the rung and draws accordingly.
 */

export interface Rung {
  /** Share of the full width and height that is drawn. */
  scale: number;
  /** How far off things are still drawn in full. */
  detail: number;
  /** Whether the world is drawn again for the wet road and the water. */
  shine: boolean;
}

export const RUNGS: readonly Rung[] = [
  { scale: 1, detail: 1, shine: true },
  { scale: 0.88, detail: 0.9, shine: true },
  { scale: 0.76, detail: 0.8, shine: true },
  { scale: 0.76, detail: 0.7, shine: false },
  { scale: 0.66, detail: 0.6, shine: false },
  { scale: 0.55, detail: 0.6, shine: false },
  { scale: 0.46, detail: 0.5, shine: false }
];

/** What it takes to be worth a page's while: each of these leaves work out that is the processor's and not the card's, the first what nobody misses. */
export interface Thrift {
  /** Frames from one part of a phone's mirror to the next. */
  mirror: number;
  /** Frames from one look of the instruments to the next. */
  hud: number;
  /** How far off a car is still one of many pieces, of what it is otherwise. */
  sight: number;
}
export const THRIFT: readonly Thrift[] = [
  { mirror: 1, hud: 1, sight: 1 },
  { mirror: 2, hud: 2, sight: 1 },
  { mirror: 2, hud: 3, sight: 0.7 }
];

/** A frame that took longer than this was late: on a 60 Hz screen, on a 50 Hz one, and on one of 90 that shows every second refresh. */
const LATE = 1 / 42;
/** Frames judged together: under half a second of them. */
const WINDOW = 24;
/** So many late ones among them are more than a hitch, if it is so for this many windows running. */
const SOME = 3;
const RUNNING = 3;
/** Shares of a sixtieth of a second: with more work than the first in it a frame is late by the processor's doing, with more than the second whatever is drawn, and with less than the third there is room for more. */
const BUSY = 0.6;
const FULL = 0.9;
const ROOM = 0.42;
/** Seconds with hardly a late frame before trying for more, and the longest that wait grows to. */
const PATIENCE = 10;
const LONGEST = 160;
/** A rung that gives way within this long of being climbed to was one too many. */
const TRIAL = 8;
/** Where the picture begins once it has twice the time for each frame. */
const HALVED = 3;
/** Held for this many seconds, a rung is what this machine can do. */
const SETTLED = 30;
/** Seconds from one frame to the next, at the least: on a phone no more than some sixty a second, whatever its screen shows, since every one above is heat; every second refresh of one that shows ninety and cannot keep it up; and an even thirty. */
const HAND = 0.0098;
const EVERY_OTHER = 0.0125;
const THIRTY = 0.03;

export interface Pace {
  readonly rung: number;
  /** Which of `THRIFT` it is at. */
  readonly thrift: number;
  /** 2 while only thirty frames a second are to be drawn: an even thirty looks smoother than anything between that and sixty. */
  readonly beat: 1 | 2;
  /** Seconds to let go by between two frames, for `skipped`. */
  readonly least: number;
  /** Seconds it has spent at half the rate for want of anything better, all told: this level of picture asks too much of the machine. */
  readonly strain: number;
  /** The rung to begin on the next time, once that is known: a phone that has shown what it can do need not climb to it, or fall down to it, all over again. */
  readonly home: number | null;
  /** One frame, and how many seconds the page itself worked for it. True when the rung has changed. */
  frame(dt: number, work?: number): boolean;
  /** While something is being made ready the frames say nothing about the machine, nor for a moment after it. */
  hold(on: boolean): void;
}

/** `start` is the rung to begin on: a phone works its way up to its sharpest and not down from it. `hand`: a thing held in the hand, which gets hot. */
export function createPace(start = 0, hand = false): Pace {
  let rung = start;
  let thrift = 0;
  let beat: 1 | 2 = 1;
  let strain = 0;
  let hush = 2;
  let times: number[] = [];
  let works: number[] = [];
  /** Seconds since the rung last changed, since the beat did, and without a bad stretch. */
  let since = 0;
  let held = 0;
  let calm = 0;
  /** Windows running with some late frames in them, and whether that has been found to be past help. */
  let uneven = 0;
  let resigned = false;
  /** It is at half the rate because a smaller picture came no faster, which says nothing against the level. */
  let capped = false;
  let wait = PATIENCE;
  let climbed = false;
  /** That climb was to a sharper picture, and not to work that had been left out, and how long a frame took before it. */
  let sharper = 0;
  /** How long a frame took before the first step down of a run of them, and which rung that was from. */
  let before = 0;
  let from = start;
  /** Going down did not help: the picture is better kept. */
  let vain = false;
  /** Seconds of half the rate before the whole of it is tried again: something else may have been slow just then. Longer each time it comes out the same. */
  let lapse = 0;
  let next = LONGEST / 8;
  /** It is the processor, which no smaller picture helps, and how much it had to do before that was tried. */
  let bound = false;
  let tried = 0;
  /** Every second refresh of a screen that shows ninety, and for how many good seconds before all of them are tried again. */
  let halved = false;
  let again90 = 40;
  const begin = (): void => {
    since = calm = uneven = 0;
    times = [];
    works = [];
    // The change itself is not judged either.
    hush = Math.max(hush, 0.15);
  };
  const move = (to: number): boolean => {
    const changed = to !== rung;
    rung = to;
    begin();
    return changed;
  };
  const keep = (to: 1 | 2): void => {
    beat = to;
    held = before = 0;
    vain = climbed = resigned = false;
  };
  /** Back to the picture that kept every refresh up. */
  const blunt = (): boolean => {
    wait = Math.min(LONGEST, wait * 2);
    climbed = false;
    sharper = 0;
    return move(rung + 1);
  };
  const spare = (to: number): false => {
    thrift = to;
    begin();
    return false;
  };
  return {
    get rung() {
      return rung;
    },
    get thrift() {
      return thrift;
    },
    get beat() {
      return beat;
    },
    get least() {
      return beat === 2 ? THIRTY : halved ? EVERY_OTHER : hand ? HAND : 0;
    },
    get strain() {
      return strain;
    },
    get home() {
      // Whatever holds a capped machine back is no rung's fault. One that is too slow begins half way down and never at the bottom, from where it could not be told that a smaller picture helps.
      if (beat === 2) return capped ? null : HALVED;
      return since > SETTLED ? Math.min(rung, HALVED) : null;
    },
    hold(on) {
      hush = on ? Infinity : 2;
      times = [];
      works = [];
    },
    frame(dt, work = 0) {
      if (!(dt > 0)) return false;
      if (hush > 0) {
        hush -= dt;
        return false;
      }
      since += dt;
      held += dt;
      calm += dt;
      if (beat === 2 && !capped) strain += dt;
      times.push(dt);
      works.push(work);
      if (times.length < WINDOW) return false;
      const limit = LATE * beat * (beat === 2 ? 0.96 : 1);
      const behind = works.filter((_, k) => times[k] > limit);
      const sorted = times.sort((a, b) => a - b);
      const late = behind.length;
      const middle = sorted[WINDOW >> 1];
      const mean = sorted.reduce((a, v) => a + v, 0) / WINDOW;
      /** How much of a frame's time the page itself needs; of the late ones, where there are enough of them to be judged. If only those are too much for it, all of them together say that it has nothing to do, and the picture would pay for it. */
      const judged = late >= SOME ? behind : works;
      const load = (judged.sort((a, b) => a - b)[judged.length >> 1] * 60) / beat;
      times = [];
      works = [];
      // A sharper picture that only comes at every other refresh of a quick screen is an even one, and still not worth it.
      if (hand && !halved && beat === 1 && sharper && since < TRIAL && late < SOME && middle > sharper * 1.4) return blunt();
      // A screen that shows ninety, and now and then only every other refresh of it: that is a judder, and all of every other one are none.
      if (hand && !halved && beat === 1 && sorted[2] < 0.0125 && sorted[2] > HAND) {
        uneven = sorted.filter(v => v > sorted[2] * 1.5).length > SOME ? uneven + 1 : 0;
        if (uneven >= RUNNING) {
          if (sharper && since < TRIAL) return blunt();
          halved = true;
          begin();
          return false;
        }
        // And one that has no such judder is like any other from here on.
        if (uneven) return false;
      }
      // One long frame is a hitch; a third of them is a machine that cannot keep up, and a few in every window running are as well.
      const bad = late * 3 >= WINDOW;
      uneven = !bad && late >= SOME ? uneven + 1 : 0;
      if (bad || (uneven >= RUNNING && !resigned)) {
        calm = uneven = 0;
        if (vain) return false;
        const over = climbed && since < TRIAL;
        if (over) wait = Math.min(LONGEST, wait * 2);
        climbed = false;
        sharper = 0;
        // The processor has too much to do, and a smaller picture would be as much work.
        if (load > BUSY && thrift < THRIFT.length - 1) return spare(thrift + 1);
        if (load > FULL && (bound || !over)) {
          // That look at a smaller picture is over, and it was as much work.
          if (!bad && tried && load > tried * 0.9) {
            bound = resigned = true;
            tried = 0;
            return move(from);
          }
          resigned = !bad;
          vain = bad && beat === 2;
          if (resigned || vain) return false;
          // A browser that waits for the card looks like a page that works, so that much is tried, once a visit: whether a far smaller picture is less of it.
          if (!bound && !tried) {
            [tried, from] = [load, rung];
            return move(Math.min(RUNGS.length - 1, rung + 2));
          }
          bound ||= load > tried * 0.9;
          if (bound) rung = from;
          tried = 0;
          const back = bound;
          keep(2);
          capped = false;
          lapse = next;
          next = Math.min(LONGEST * 4, next * 2);
          begin();
          return back;
        }
        if (!before) [before, from] = [bad ? middle : mean, rung];
        // A few late ones are not worth a picture half as sharp, if that brings nothing.
        if (!bad && (rung >= RUNGS.length - 1 || (rung > from + 1 && mean > before * 0.95))) {
          resigned = true;
          before = 0;
          return move(from);
        }
        // Having found once that nothing helps, the way back down to that is one step and not all of them; if it does help this time, the way up is quicker.
        const again = capped && beat === 1 && held < TRIAL;
        if (again) wait = PATIENCE / 2;
        if (rung < RUNGS.length - 1) return move(again ? RUNGS.length - 1 : Math.min(RUNGS.length - 1, rung + (middle > beat / 28 ? 2 : 1)));
        // As slow at the bottom as it was further up: the browser is holding it (a phone saving its battery does).
        const useless = middle > before * 0.92;
        if (beat === 2) {
          vain = useless;
          return useless && move(start);
        }
        keep(2);
        capped = useless;
        lapse = next;
        // A screen that only shows thirty will not change its mind.
        next = Math.min(LONGEST * 4, next * (useless ? 4 : 2));
        return move(useless ? start : HALVED);
      }
      if (late > 1) calm = 0;
      if (beat === 2 && held > lapse && calm > 2) {
        keep(1);
        since = calm = 0;
        return false;
      }
      if (halved && beat === 1 && calm > again90) {
        halved = false;
        again90 *= 2;
        return spare(thrift);
      }
      if (calm > wait) {
        resigned = false;
        tried = 0;
        // First what has been left out, as long as there is time for it.
        if (thrift && load < ROOM) {
          climbed = true;
          sharper = 0;
          return spare(thrift - 1);
        }
        if (rung) {
          climbed = true;
          sharper = middle;
          before = 0;
          return move(rung - 1);
        }
      }
      return false;
    }
  };
}

/** Whether a refresh of the screen, so long after the last frame drawn, is one to sit out (`least` of a pace): an even thirty on a screen of 60, 90, 120 or 144 Hz alike. */
export const skipped = (least: number, since: number): boolean => since < least;

/** The size to draw a `w` by `h` window at: as sharp as the screen up to `sharp`, and never more than `most` pixels. */
export function drawnSize(w: number, h: number, ratio: number, sharp: number, most: number): [number, number] {
  const p = Math.min(Math.min(ratio, sharp), Math.sqrt(most / (w * h)));
  return [Math.max(2, Math.round(w * p)), Math.max(2, Math.round(h * p))];
}

const HOME = 'arcade-gp-sharpness';
const homes = (): Record<string, unknown> => {
  try {
    return (JSON.parse(localStorage.getItem(HOME) ?? '{}') as Record<string, unknown> | null) ?? {};
  } catch {
    return {};
  }
};
/** Which rung this level of picture ended on the last time, on this device. */
export function homeOf(level: string, otherwise: number): number {
  const rung = homes()[level];
  return Number.isInteger(rung) && (rung as number) >= 0 && (rung as number) < RUNGS.length ? (rung as number) : otherwise;
}
export function keepHome(level: string, rung: number): void {
  try {
    localStorage.setItem(HOME, JSON.stringify({ ...homes(), [level]: rung }));
  } catch {
    // Private mode, or full: it finds its rung again the next time.
  }
}
