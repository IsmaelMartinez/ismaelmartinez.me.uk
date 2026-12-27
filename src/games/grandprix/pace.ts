/** The best lap as a clock: when it came by any point of the circuit. DOM-free. */
import { gapTo, locate, type Place, type Track } from './track';
import { TRACE_STEP } from './race';

/** From a recorded lap, a function from metres round the circuit to seconds into that lap. */
export function lapClock(t: Track, trace: readonly number[]): (s: number) => number {
  const n = Math.floor(trace.length / 4);
  const at = new Float64Array(n);
  const here: Place = { i: 0, s: 0, d: 0 };
  let was = 0;
  let gone = 0;
  for (let k = 0; k < n; k++) {
    locate(t, trace[k * 4], trace[k * 4 + 2], here.i, here);
    gone += gapTo(was, here.s, t.length);
    // Never backwards: ground lost in a spin stands still on the clock until it is made up.
    at[k] = Math.max(k ? at[k - 1] : 0, gone);
    was = here.s;
  }
  return s => {
    let a = 0;
    let b = n - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (at[m] <= s) a = m;
      else b = m;
    }
    const step = at[b] - at[a];
    return (a + (step > 1e-6 ? Math.min(1, Math.max(0, (s - at[a]) / step)) : 0)) * TRACE_STEP;
  };
}

/** Seconds into the race a car driving as the field does would be, `dist` metres from the start: `clock` is seconds into a lap at each sample. */
export function clocked(clock: Float32Array, length: number, dist: number): number {
  const n = clock.length - 1;
  const laps = dist / length;
  const p = (laps - Math.floor(laps)) * n;
  const i = Math.min(n - 1, Math.floor(p));
  return Math.floor(laps) * clock[n] + clock[i] + (clock[i + 1] - clock[i]) * (p - i);
}
