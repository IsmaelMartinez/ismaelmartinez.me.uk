/** The brakes that press themselves: whoever switches them on is the one least able to catch a car that has been let go too fast. */
import { describe, expect, it } from 'vitest';
import { CIRCUITS, type CircuitId } from '../../src/games/grandprix/circuits';
import { createSession, putOnTrack, tickSession } from '../../src/games/grandprix/race';
import type { Part } from '../../src/games/grandprix/damage';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { buildTrack, type Track } from '../../src/games/grandprix/track';
import { lineDriver } from './grandprix-policies';

const DT = 1 / 120;
const alone = entriesOf(newCareer()).filter(e => e.player);
const laid = new Map<string, Track>();
const lay = (id: CircuitId, wet: boolean): Track => laid.get(id + wet) ?? laid.set(id + wet, buildTrack(id, wet)).get(id + wet)!;

interface Lap {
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
  const out: Lap = { time: 0, hits: 0, off: 0, dragged: 0 };
  for (; me.dist < t.length && out.time < 330; out.time += DT) {
    me.health.tyres = tyres;
    if (gone) me.health.parts[gone] = 0;
    for (const e of tickSession(s, { ...steer(s), throttle: 1, brake: 0, boost: false }, DT)) if (e.type === 'hit' && e.force > 0.14) out.hits++;
    if (me.under.every(q => q === 'grass' || q === 'gravel')) out.off += DT;
    const { line, road } = s.aid;
    if (me.brake > 0.1 && line && me.vx > 45 && Array.from({ length: 110 }, (_, q) => (me.place.i + q) % t.n).every(i => Math.min(line[i], road![i]) > me.vx + 1)) out.dragged += DT;
  }
  return out;
}

describe('braking help', () => {
  it.each(Object.keys(CIRCUITS) as CircuitId[])('gets a car round %s on what tyres and wings it has left, wet and dry', id => {
    for (const [wet, tyres, gone] of [[false, 0.1, undefined], [true, 0.3, undefined], [false, 1, 'frontWing'], [true, 0, 'rearWing']] as [boolean, number, Part | undefined][]) {
      const got = lap(lay(id, wet), tyres, gone);
      const what = `${id} ${wet ? 'wet' : 'dry'}, tyres ${tyres}${gone ? `, no ${gone}` : ''}`;
      expect(got.hits, `${what}: walls hit`).toBe(0);
      expect(got.off, `${what}: seconds off`).toBeLessThan(0.5);
      expect(got.dragged, `${what}: seconds braked on the straights`).toBeLessThan(0.2);
    }
  });

  it('costs a sound car no more than a few seconds of what the same driver does alone', () => {
    // A tidy driver who sees to the brakes at nine tenths laps Suzuka in 107 s and Kyalami in 86.
    expect(lap(lay('suzuka', false), 1).time).toBeLessThan(114);
    expect(lap(lay('kyalami', false), 1).time).toBeLessThan(92);
  });
});
