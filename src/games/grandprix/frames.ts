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

/** A frame that took longer than this was late, on a 60 Hz screen and on a 50 Hz one. */
const LATE = 1 / 45;
/** Frames judged together: under half a second of them. */
const WINDOW = 24;
/** Seconds with hardly a late frame before trying for more, and the longest that wait grows to. */
const PATIENCE = 10;
const LONGEST = 160;
/** A rung that gives way within this long of being climbed to was one too many. */
const TRIAL = 8;
/** Where the picture begins once it has twice the time for each frame. */
const HALVED = 3;
/** Held for this many seconds, a rung is what this machine can do. */
const SETTLED = 30;

export interface Pace {
  readonly rung: number;
  /** 2 while only thirty frames a second are to be drawn: an even thirty looks smoother than anything between that and sixty. */
  readonly beat: 1 | 2;
  /** Seconds it has spent at half the rate for want of anything better, all told: this level of picture asks too much of the machine. */
  readonly strain: number;
  /** The rung to begin on the next time, once that is known: a phone that has shown what it can do need not climb to it, or fall down to it, all over again. */
  readonly home: number | null;
  /** One frame. True when the rung has changed. */
  frame(dt: number): boolean;
  /** While something is being made ready the frames say nothing about the machine, nor for a moment after it. */
  hold(on: boolean): void;
}

/** `start` is the rung to begin on: a phone works its way up to its sharpest and not down from it. */
export function createPace(start = 0): Pace {
  let rung = start;
  let beat: 1 | 2 = 1;
  let strain = 0;
  let hush = 2;
  let times: number[] = [];
  /** Seconds since the rung last changed, since the beat did, and without a bad stretch. */
  let since = 0;
  let held = 0;
  let calm = 0;
  /** It is at half the rate because a smaller picture came no faster, which says nothing against the level. */
  let capped = false;
  let wait = PATIENCE;
  let climbed = false;
  /** How long a frame took before the first step down of a run of them. */
  let before = 0;
  /** Going down did not help: the picture is better kept. */
  let vain = false;
  /** Seconds of half the rate before the whole of it is tried again: something else may have been slow just then. Longer each time it comes out the same. */
  let lapse = 0;
  let next = LONGEST / 8;
  const move = (to: number): boolean => {
    const changed = to !== rung;
    rung = to;
    since = calm = 0;
    times = [];
    // The change itself is not judged either.
    hush = Math.max(hush, 0.15);
    return changed;
  };
  const keep = (to: 1 | 2): void => {
    beat = to;
    held = before = 0;
    vain = climbed = false;
  };
  return {
    get rung() {
      return rung;
    },
    get beat() {
      return beat;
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
    },
    frame(dt) {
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
      if (times.length < WINDOW) return false;
      const sorted = times.sort((a, b) => a - b);
      const late = sorted.filter(v => v > LATE * beat * (beat === 2 ? 0.96 : 1)).length;
      const middle = sorted[WINDOW >> 1];
      times = [];
      // One long frame is a hitch; a third of them is a machine that cannot keep up.
      if (late * 3 >= WINDOW) {
        calm = 0;
        if (vain) return false;
        if (climbed && since < TRIAL) wait = Math.min(LONGEST, wait * 2);
        climbed = false;
        before ||= middle;
        // Having found once that nothing helps, the way back down to that is one step and not all of them; if it does help this time, the way up is quicker.
        const again = capped && beat === 1 && held < TRIAL;
        if (again) wait = PATIENCE / 2;
        if (rung < RUNGS.length - 1) return move(again ? RUNGS.length - 1 : Math.min(RUNGS.length - 1, rung + (middle > beat / 28 ? 2 : 1)));
        // As slow at the bottom as it was further up: the processor or the browser is holding it (a phone saving its battery does).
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
      if (rung && calm > wait) {
        climbed = true;
        before = 0;
        return move(rung - 1);
      }
      return false;
    }
  };
}

/** Whether a refresh of the screen, so long after the last frame drawn, is one to sit out: an even thirty on a screen of 60, 90, 120 or 144 Hz alike. */
export const skipped = (beat: 1 | 2, since: number): boolean => beat === 2 && since < 0.03;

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
