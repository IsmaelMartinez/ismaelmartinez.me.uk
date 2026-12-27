import { describe, expect, it } from 'vitest';
import { callPit, createSession, putOnTrack, resetPlayer, tickSession, timeGap, type RaceEvent, type Session } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { goresOf, laneOf, lanePath, pitSide } from '../../src/games/grandprix/pits';
import { buildTrack } from '../../src/games/grandprix/track';
import { lineDriver } from './grandprix-policies';

describe('the rivals\' stops, in a whole race', () => {
  it('are spread over both laps of a race of three, one car of a team at a time, and one or two stay out', () => {
    const s = createSession(buildTrack('monaco'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 20, toll: 'tyres' });
    s.phase = 'live';
    const bot = lineDriver(0.93);
    const on = [0, 0, 0, 0];
    const off: number[] = [];
    let most = 0;
    let shared = 0;
    let muddled = 0;
    for (let k = 0; k < 600 * 60 && !s.cars[s.player].finished; k++) {
      for (const e of tickSession(s, bot(s), 1 / 60)) {
        if (e.type !== 'pit' || e.car === s.player) continue;
        if (e.phase === 'in') on[s.cars[e.car].lap + 1]++;
        if (e.phase === 'stop') off.push(s.cars[e.car].pit!.off);
      }
      const inside = s.cars.filter(c => c.pit);
      most = Math.max(most, inside.length);
      const stopped = inside.filter(c => c.pit!.phase === 'stop').map(c => c.entry.team);
      if (new Set(stopped).size < stopped.length) shared++;
      if (k % 60) continue;
      const order = s.cars.map((_, q) => q).filter(q => !s.cars[q].finished).sort((a, b) => s.cars[a].position - s.cars[b].position);
      if (order.some((q, n) => n > 0 && timeGap(s, order[0], q) < timeGap(s, order[0], order[n - 1]))) muddled++;
    }
    expect(s.cars[s.player].finished).toBeGreaterThan(0);
    // Fifteen at once is what it was, when they all waited for the same amount of wear.
    expect(on[1]).toBeGreaterThan(4);
    expect(on[2]).toBeGreaterThan(4);
    expect(on[1] + on[2]).toBeLessThan(15);
    expect(on[1] + on[2]).toBeGreaterThan(11);
    expect(most).toBeLessThan(10);
    expect(shared).toBe(0);
    // The board, with half of them standing in the lane: nobody further down it is nearer.
    expect(muddled).toBe(0);
    // They miss their marks like anybody, some short of them and some long.
    expect(Math.min(...off)).toBeLessThan(-0.15);
    expect(Math.max(...off)).toBeGreaterThan(0.15);
    s.cars.forEach((c, k) => k !== s.player && expect(c.stops).toBeLessThan(2));
  }, 30000);
});

const NONE = { steer: 0, throttle: 0, brake: 0, boost: false };
const alone = (id: 'spa' | 'monaco'): Session => {
  const s = createSession(buildTrack(id), { mode: 'race', laps: 3, entries: entriesOf(newCareer()).filter(e => e.player), difficulty: 'rookie', seed: 4, toll: 'tyres' });
  s.phase = 'live';
  return s;
};
/** The player so far from the line and from the middle of the road, towards the pits, and what a moment there brings. */
const put = (s: Session, u: number, d: number): RaceEvent[] => {
  const c = s.cars[0];
  putOnTrack(s.track, c, (s.track.length + u) % s.track.length, d * pitSide(s.track));
  c.vx = 20;
  return tickSession(s, NONE, 1 / 120);
};

describe('a call for the pits', () => {
  it('outlives being put back on the road, and is served', () => {
    const s = alone('monaco');
    const me = s.cars[0];
    const bot = lineDriver(0.93);
    for (let k = 0; k < 300 * 60 && !me.stops; k++) {
      if (k === 600) expect(callPit(s)).toBe(true);
      if (k === 1200) resetPlayer(s);
      tickSession(s, bot(s), 1 / 60);
    }
    expect(me.stops).toBe(1);
    expect(me.lap).toBeLessThan(2);
  });

  it('is not made by running wide beside the slip road, and not lost by it', () => {
    const s = alone('spa');
    const me = s.cars[0];
    const L = laneOf(s.track);
    put(s, L.off + 15, s.track.half + 3);
    expect(me.pit).toBeNull();
    me.boxing = true;
    put(s, L.off + 15, s.track.half + 3);
    expect(me.pit?.phase).toBe('in');
    put(s, L.off + 22, s.track.half - 2);
    expect(me.pit).toBeNull();
    expect(me.boxing).toBe(true);
    // The way in goes by: now it is told.
    expect(put(s, goresOf(s.track).in.nose + 3, 0).map(e => e.type)).toContain('missedPit');
    // With another lap to go the crew wait for it, and say so once.
    expect(me.boxing).toBe(true);
    expect(put(s, goresOf(s.track).in.nose + 6, 0).map(e => e.type)).not.toContain('missedPit');
    me.boxing = false;
    // And whoever steers into the lane without a word is stopped for all the same.
    put(s, L.lane - 5, lanePath(s.track, L.lane - 5));
    expect(me.pit?.phase).toBe('in');
    expect(me.boxing).toBe(true);
  });
});

describe('the gap between two cars', () => {
  it('is the time the road between them takes, however slow either of them is at that moment', () => {
    const s = createSession(buildTrack('monaco'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 4 });
    const [a, b] = s.cars;
    a.dist = 2100;
    b.dist = 2000;
    a.vx = b.vx = 60;
    const gap = timeGap(s, 0, 1);
    b.vx = 3;
    expect(timeGap(s, 0, 1)).toBe(gap);
    expect(gap).toBeGreaterThan(100 / 85);
    expect(gap).toBeLessThan(100 / 12);
    a.dist = 2000 + s.track.length;
    expect(timeGap(s, 0, 1)).toBeCloseTo(s.clock[s.track.n], 3);
    expect(timeGap(s, 1, 0)).toBeCloseTo(-s.clock[s.track.n], 3);
  });
});
