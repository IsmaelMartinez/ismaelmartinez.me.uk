/** The brakes that press themselves: whoever switches them on is the one least able to catch a car that has been let go too fast. */
import { describe, expect, it } from 'vitest';
import { CIRCUITS, type CircuitId } from '../../src/games/grandprix/circuits';
import { createSession, putOnTrack, tickSession } from '../../src/games/grandprix/race';
import type { Part } from '../../src/games/grandprix/damage';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { buildTrack, DS, type Track } from '../../src/games/grandprix/track';
import { lineDriver } from './grandprix-policies';

const DT = 1 / 120;
const alone = entriesOf(newCareer()).filter(e => e.player);
const laid = new Map<string, Track>();
const lay = (id: CircuitId, wet: boolean): Track => laid.get(id + wet) ?? laid.set(id + wet, buildTrack(id, wet)).get(id + wet)!;

interface Lap {
  /** Got round to the line, or a car that stops would pass for one that never went wrong. */
  done: boolean;
  time: number;
  hits: number;
  off: number;
  /** Seconds at speed the brakes were on for with nothing in the next 220 m that the car as it is has to slow down for. */
  dragged: number;
}
/** A lap with the foot flat on the throttle and arrow keys, in a car kept in that state: only the help brakes. */
function lap(t: Track, tyres: number, gone?: Part): Lap {
  const s = createSession(t, { mode: 'race', laps: 5, entries: alone, difficulty: 'pro', seed: 3, toll: 'damage', autoBrake: true });
  s.phase = 'live';
  const me = s.cars[0];
  const steer = lineDriver(0.9, true);
  putOnTrack(t, me, t.length - 300, t.line[t.n - 150]);
  Object.assign(me, { dist: -300, vx: me.profile[me.place.i] * 0.7, gear: 4 });
  const out: Lap = { done: false, time: 0, hits: 0, off: 0, dragged: 0 };
  for (; me.dist < t.length && out.time < 330; out.time += DT) {
    me.health.tyres = tyres;
    if (gone) me.health.parts[gone] = 0;
    for (const e of tickSession(s, { ...steer(s), throttle: 1, brake: 0, boost: false }, DT)) if (e.type === 'hit' && e.force > 0.14) out.hits++;
    if (me.under.every(q => q === 'grass' || q === 'gravel')) out.off += DT;
    const { line, road } = s.aid;
    if (me.brake > 0.1 && line && me.vx > 45 && Array.from({ length: 110 }, (_, q) => (me.place.i + q) % t.n).every(i => Math.min(line[i], road![i]) > me.vx + 1)) out.dragged += DT;
  }
  out.done = me.dist >= t.length;
  return out;
}

describe('braking help', () => {
  it.each(Object.keys(CIRCUITS) as CircuitId[])('gets a car round %s on what tyres and wings it has left, wet and dry', id => {
    for (const [wet, tyres, gone] of [[false, 0.1, undefined], [true, 0.3, undefined], [false, 1, 'frontWing'], [true, 0, 'rearWing']] as [boolean, number, Part | undefined][]) {
      const got = lap(lay(id, wet), tyres, gone);
      const what = `${id} ${wet ? 'wet' : 'dry'}, tyres ${tyres}${gone ? `, no ${gone}` : ''}`;
      expect(got.done, `${what}: finished`).toBe(true);
      expect(got.hits, `${what}: walls hit`).toBe(0);
      expect(got.off, `${what}: seconds off`).toBeLessThan(0.5);
      expect(got.dragged, `${what}: seconds braked on the straights`).toBeLessThan(0.2);
    }
  });

  it.each([[-1, 'left'], [1, 'right']])('never locks the front wheels with one of them on wet grass, on the %i side (%s)', side => {
    const t = lay('monza', true);
    const s = createSession(t, { mode: 'race', laps: 5, entries: alone, difficulty: 'pro', seed: 3, autoBrake: true });
    s.phase = 'live';
    const me = s.cars[0];
    // Where the road has to be braked for, held there with the nose turned out by a little: long enough for the feet to get to where they are sent.
    const apex = t.corners.reduce((a, q) => (me.profile[q.apex] < me.profile[a] ? q.apex : a), t.corners[0].apex);
    let at = apex;
    while (me.profile[(at - 1 + t.n) % t.n] > me.profile[at]) at = (at - 1 + t.n) % t.n;
    let [worst, most, seen] = [0, 0, 0];
    for (let k = 0; k < 60; k++) {
      const { lock, stop } = me;
      putOnTrack(t, me, ((at + 12) % t.n) * DS, side * (t.half - 0.7));
      Object.assign(me, { a: me.a + side * 0.09, vx: 72, gear: 6, soil: [0, 0, 0, 0], lock, stop });
      tickSession(s, { steer: 0, throttle: 1, brake: 0, boost: false }, DT);
      if (me.under.filter(q => q === 'grass').length === 1 && me.under[side < 0 ? 0 : 1] === 'grass') seen++;
      [worst, most] = [Math.max(worst, me.lock), Math.max(most, me.brake)];
    }
    expect(seen).toBeGreaterThan(50);
    expect(most).toBeGreaterThan(0.5);
    expect(worst).toBeLessThan(0.02);
  });

  it('costs a sound car no more than a few seconds of what the same driver does alone', () => {
    // A tidy driver who sees to the brakes at nine tenths laps Suzuka in 107 s and Kyalami in 86.
    expect(lap(lay('suzuka', false), 1).time).toBeLessThan(114);
    expect(lap(lay('kyalami', false), 1).time).toBeLessThan(92);
  });
});
