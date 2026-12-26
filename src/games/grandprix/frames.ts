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
  { scale: 0.55, detail: 0.6, shine: false }
];

/** A frame that took longer than this was late for a 60 Hz screen. */
const LATE = 1 / 50;
/** Frames judged together: under half a second of them. */
const WINDOW = 24;
/** Seconds with hardly a late frame before trying for more, and the longest that wait grows to. */
const PATIENCE = 10;
const LONGEST = 160;
/** A rung that gives way within this long of being climbed to was one too many. */
const TRIAL = 8;

export interface Pace {
  readonly rung: number;
  /** One frame. True when the rung has changed. */
  frame(dt: number): boolean;
  /** While something is being made ready the frames say nothing about the machine, nor for a moment after it. */
  hold(on: boolean): void;
}

export function createPace(): Pace {
  let rung = 0;
  let hush = 2;
  let times: number[] = [];
  /** Seconds since it last changed, and seconds without a bad stretch. */
  let since = 0;
  let calm = 0;
  let wait = PATIENCE;
  let climbed = false;
  /** How long a frame took before the first step down, and whether going down turned out not to help. */
  let before = 0;
  let vain = false;
  /** Seconds that verdict stands: something else may have been slow just then. Longer each time it comes out the same. */
  let lapse = LONGEST / 8;
  const move = (to: number): true => {
    rung = to;
    since = calm = 0;
    times = [];
    // The change itself is not judged either.
    hush = Math.max(hush, 0.15);
    return true;
  };
  return {
    get rung() {
      return rung;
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
      calm += dt;
      times.push(dt);
      if (times.length < WINDOW) return false;
      const sorted = times.sort((a, b) => a - b);
      const late = sorted.filter(v => v > LATE).length;
      const middle = sorted[WINDOW >> 1];
      times = [];
      // One long frame is a hitch; a third of them is a machine that cannot keep up.
      if (late * 3 >= WINDOW) {
        calm = 0;
        if (vain && since < lapse) return false;
        vain = false;
        if (climbed && since < TRIAL) wait = Math.min(LONGEST, wait * 2);
        climbed = false;
        if (!rung) before = middle;
        if (rung < RUNGS.length - 1) return move(Math.min(RUNGS.length - 1, rung + (middle > 1 / 28 ? 2 : 1)));
        // As slow at the bottom as it was at the top: the screen or the browser is holding it (a phone saving its battery does), and the picture is better kept.
        if (before && middle > before * 0.92) {
          vain = true;
          lapse = Math.min(LONGEST * 4, lapse * 2);
          return move(0);
        }
        return false;
      }
      if (vain) vain = since < lapse;
      if (late > 1) calm = 0;
      if (rung && calm > wait) {
        climbed = true;
        return move(rung - 1);
      }
      return false;
    }
  };
}

/** The size to draw a `w` by `h` window at: as sharp as the screen up to `sharp`, and never more than `most` pixels. */
export function drawnSize(w: number, h: number, ratio: number, sharp: number, most: number): [number, number] {
  const p = Math.min(Math.min(ratio, sharp), Math.sqrt(most / (w * h)));
  return [Math.max(2, Math.round(w * p)), Math.max(2, Math.round(h * p))];
}
