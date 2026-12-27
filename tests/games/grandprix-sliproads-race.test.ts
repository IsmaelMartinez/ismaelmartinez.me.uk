import { describe, it, expect } from 'vitest';
import { SAFE_KNOCK } from '../../src/games/grandprix/damage';
import { fromLine, goresOf, laneOf, pitSide, pitWall, tyresAt } from '../../src/games/grandprix/pits';
import { buildTrack, DS, wrap } from '../../src/games/grandprix/track';
import { callPit, createSession, putOnTrack, resetPlayer, tickSession, type RaceEvent, type Racer, type Session } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { SEASON, type CircuitId } from '../../src/games/grandprix/circuits';

const DT = 1 / 120;
const alone = (id: CircuitId): Session => {
  const s = createSession(buildTrack(id), { mode: 'race', laps: 3, entries: entriesOf(newCareer()).filter(e => e.player), difficulty: 'rookie', seed: 5, toll: 'damage' });
  s.phase = 'live';
  s.time = 60;
  return s;
};
/** Sets the car down at `u` metres from the line, `d` from the middle of the road towards the pits. */
const put = (s: Session, u: number, d: number, v: number): Racer => {
  const c = s.cars[0];
  putOnTrack(s.track, c, wrap(u, s.track.length), d * pitSide(s.track));
  c.vx = v;
  c.gear = 5;
  c.lap = 1;
  return c;
};

describe('driving into the pits, and past them', () => {
  it.each(SEASON)('leaves whoever runs wide on the road side of the wall at %s alone', id => {
    for (const called of [true, false]) {
      const s = alone(id);
      const t = s.track;
      const { nose } = goresOf(t).in;
      const tyres = tyresAt(t);
      // As far over the edge as goes by the tyres, or a metre and a half.
      const over = Math.min(1.6, tyres.d - tyres.half - 1.05 - t.half);
      const c = put(s, nose - 45, t.half + over, 45);
      if (called) callPit(s);
      for (let k = 0; k < 120 * 2; k++) {
        const u = fromLine(t, c.place.s);
        const [vx, d] = [c.vx, t.half + over];
        if (u < nose + 40) {
          putOnTrack(t, c, c.place.s, d * pitSide(t));
          c.vx = vx;
        }
        tickSession(s, { steer: 0, throttle: 1, brake: 0, boost: false }, DT);
        expect(c.pit, `${u}`).toBe(null);
        if (u > nose) expect(c.place.d * pitSide(t)).toBeLessThan(pitWall(t, u));
      }
      expect(c.vx).toBeGreaterThan(35);
    }
  });

  it.each(['montmelo', 'monaco', 'kyalami', 'spa'] as const)('stops a car that goes for the end of the wall at %s', id => {
    const s = alone(id);
    const t = s.track;
    const tyres = tyresAt(t);
    const c = put(s, tyres.from - 25, tyres.d, 45);
    const seen: RaceEvent[] = [];
    let far = -Infinity;
    for (let k = 0; k < 120; k++) {
      if (!seen.some(e => e.type === 'hit')) {
        const vx = c.vx;
        putOnTrack(t, c, c.place.s, tyres.d * pitSide(t));
        c.vx = vx;
      }
      seen.push(...tickSession(s, { steer: 0, throttle: 0.5, brake: 0, boost: false }, DT));
      far = Math.max(far, fromLine(t, c.place.s));
    }
    const hit = seen.find(e => e.type === 'hit');
    expect(hit?.type === 'hit' && hit.force).toBeGreaterThan(SAFE_KNOCK);
    expect(seen.filter(e => e.type === 'hit').length).toBeLessThan(4);
    expect(c.vx).toBeLessThan(15);
    expect(far).toBeLessThan(tyres.from);
    expect(c.health.parts.frontWing).toBeLessThan(1);
  });

  it('lets a car past the tyres that only brushes them', () => {
    for (const over of [-1, 1]) {
      const s = alone('montmelo');
      const t = s.track;
      const tyres = tyresAt(t);
      const c = put(s, tyres.from - 5, tyres.d + over * (tyres.half + 0.65), 40);
      const seen: RaceEvent[] = [];
      for (let k = 0; k < 90; k++) seen.push(...tickSession(s, { steer: 0, throttle: 0.5, brake: 0, boost: false }, DT));
      expect(seen.some(e => e.type === 'hit')).toBe(true);
      expect(c.vx).toBeGreaterThan(20);
      expect(Math.sign(c.place.d * pitSide(t) - pitWall(t, fromLine(t, c.place.s)))).toBe(over);
    }
  });

  it('keeps a call to the pits through being put back on the road, and says so when it is too late for one', () => {
    const s = alone('magnycours');
    const L = laneOf(s.track);
    const c = put(s, L.off - 200, 0, 30);
    callPit(s);
    resetPlayer(s);
    expect(c.boxing).toBe(true);
    expect(tickSession(s, { steer: 0, throttle: 0, brake: 0, boost: false }, DT).some(e => e.type === 'missedPit')).toBe(false);
    put(s, L.lane - 10, 0, 14);
    resetPlayer(s);
    expect(tickSession(s, { steer: 0, throttle: 0, brake: 0, boost: false }, DT).some(e => e.type === 'missedPit')).toBe(true);
    expect(c.boxing).toBe(false);
  });

  it('asks what is under each wheel, and not under the middle of the car', () => {
    const s = alone('montmelo');
    const t = s.track;
    const L = laneOf(t);
    // Two wheels over the edge before there is anywhere to go, and two on the circuit.
    const c = put(s, L.open - 40, t.half + 0.2, 20);
    tickSession(s, { steer: 0, throttle: 0, brake: 0, boost: false }, DT);
    expect(c.under.filter(on => on === 'road').length).toBe(2);
    // The same place across the mouth, where it is tarmac.
    put(s, goresOf(t).in.tip - 5, t.half + 0.2, 20);
    tickSession(s, { steer: 0, throttle: 0, brake: 0, boost: false }, DT);
    expect(c.under.every(on => on === 'road')).toBe(true);
    expect(DS).toBe(2);
  });
});
