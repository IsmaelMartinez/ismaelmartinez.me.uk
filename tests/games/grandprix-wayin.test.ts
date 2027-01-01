/**
 * The way into the pits as somebody with late hands finds it, and the way back into the race: the end of the pit wall in the wet,
 * being caught on it, calls that can no longer be kept, the softer set, the road to the first bend, and a rival who never stops.
 */
import { describe, expect, it } from 'vitest';
import { callPit, createSession, limited, lineUp, nextLap, offersSoft, pressPit, putOnTrack, softFor, softLasts, tickSession, type RaceEvent, type Session } from '../../src/games/grandprix/race';
import { buildTrack, DS, gapTo, sampleAt, type Track } from '../../src/games/grandprix/track';
import { CIRCUITS, type CircuitId } from '../../src/games/grandprix/circuits';
import { fromLine, goresOf, laneOf, lanePath, PIT_LIMIT, pitSide, tyresAt } from '../../src/games/grandprix/pits';
import { effectsOf, mend, newCondition, SOFT } from '../../src/games/grandprix/damage';
import { lifeOf, softPays, stopPays } from '../../src/games/grandprix/stops';
import { createContest, type Contest } from '../../src/games/grandprix/forecast';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { keyboardDriver, lineDriver } from './grandprix-policies';

const DT = 1 / 120;
const ALL = Object.keys(CIRCUITS) as CircuitId[];
const tracks = new Map<string, Track>();
const lay = (id: CircuitId, wet = false): Track => {
  const key = `${id}${wet}`;
  if (!tracks.has(key)) tracks.set(key, buildTrack(id, wet));
  return tracks.get(key)!;
};
const alone = (id: CircuitId, o: { wet?: boolean; seed?: number; laps?: number; toll?: 'none' | 'tyres' | 'damage' } = {}): Session => {
  const s = createSession(lay(id, o.wet), { mode: 'race', laps: o.laps ?? 4, entries: entriesOf(newCareer()).filter(e => e.player), difficulty: 'pro', seed: o.seed ?? 3, toll: o.toll ?? 'damage', steady: true });
  s.phase = 'live';
  s.time = 60;
  return s;
};
/** On the second lap, `u` metres from the line and `d` across the road. */
const setDown = (s: Session, u: number, d: number, v: number): void => {
  const [t, c] = [s.track, s.cars[0]];
  putOnTrack(t, c, t.length + u, d);
  Object.assign(c, { lap: 1, dist: t.length * 2 + u, vx: v, gear: 4 });
};

describe('the way in', () => {
  /** Called in a kilometre before the slip road, with the hands and feet of a person: how often the end of the wall was met, and who got to the box. */
  const come = (id: CircuitId, wet: boolean, seed: number, pace: number) => {
    const s = alone(id, { wet, seed });
    const [t, c, L] = [s.track, s.cars[0], laneOf(s.track)];
    const from = L.off - 700;
    setDown(s, from, t.line[Math.floor((t.length + from) / DS)], 0);
    c.vx = c.profile[c.place.i] * 0.7;
    c.boxing = true;
    const hands = keyboardDriver({ lag: 0.2, tap: 0.09, pace, hold: 0.45, seed, pits: true });
    let [nose, wall, strayed] = [0, 0, false];
    for (let k = 0; k < 60 / DT; k++) {
      const u = fromLine(t, c.place.s);
      if (u > L.off - 60 && u < L.off - 50 && Math.abs(c.place.d) > t.half + 0.5) strayed = true;
      for (const e of tickSession(s, hands(s), DT)) {
        if (e.type === 'hit' && e.force > 0.14 && u > L.off - 30 && u < L.in) {
          if (Math.abs(fromLine(t, c.place.s) - tyresAt(t).from) < 5) nose = 1;
          else wall = 1;
        }
        if (e.type === 'pit' && e.phase === 'stop') return { nose, wall, strayed, served: true };
        if (e.type === 'missedPit' || e.type === 'reset') return { nose, wall, strayed, served: false };
      }
    }
    return { nose, wall, strayed, served: false };
  };

  it('does not put late hands into the end of the pit wall in the rain, at any circuit', () => {
    const got = ALL.flatMap(id => [1, 2, 3, 4].map(seed => ({ id, seed, ...come(id, true, seed, 0.72) }))).filter(q => !q.strayed);
    expect(got.length).toBeGreaterThan(40);
    const what = JSON.stringify(got.filter(q => q.nose || !q.served));
    // Without what the limiter does there it is one in nine for the tyres, and two in five for one trouble or another.
    expect(got.filter(q => q.nose || q.wall || !q.served).length / got.length, what).toBeLessThan(0.18);
    expect(got.filter(q => q.nose).length / got.length, what).toBeLessThan(0.07);
    expect(got.filter(q => !q.served).length / got.length, what).toBeLessThan(0.05);
  });

  it('leaves whoever called and then drove on along the road alone, in the rain as well', () => {
    /** Seconds from half a kilometre before the slip road to well past the end of the wall, for somebody who keeps to the circuit. */
    const takes = (id: CircuitId, called: boolean): number => {
      const s = alone(id, { wet: true });
      const [t, c, L] = [s.track, s.cars[0], laneOf(s.track)];
      const from = L.off - 500;
      setDown(s, from, t.line[Math.floor((t.length + from) / DS)], 0);
      c.vx = c.profile[c.place.i] * 0.7;
      c.boxing = called;
      const hands = keyboardDriver({ lag: 0.2, tap: 0.09, pace: 0.9, hold: 0.45, seed: 1 });
      let k = 0;
      for (; k < 60 / DT && fromLine(t, c.place.s) < goresOf(t).in.nose + 60; k++) tickSession(s, hands(s), DT);
      return k * DT;
    };
    for (const id of ['montreal', 'imola', 'adelaide', 'monza'] as const) expect(takes(id, true) - takes(id, false), id).toBeLessThan(1);
  });

  it('leans on whoever is far too fast for the bends of a long slip road, and leaves the line to them', () => {
    // Many of them, since a handful says nothing: it is one in seven, and three in four without what leans on them.
    const got = Array.from({ length: 60 }, (_, n) => come('montmelo', false, n * 7 + 1, 0.85));
    expect(got.filter(q => q.wall || q.nose).length).toBeLessThan(17);
  });

  it.each(ALL)('frees whoever is caught on the end of the pit wall at %s, still called in, within five seconds', id => {
    const t = lay(id);
    const y = tyresAt(t);
    const side = pitSide(t);
    for (const off of [-0.5, 0, 0.5]) for (const steer of [-1, 0, 1]) {
      const s = alone(id);
      const c = s.cars[0];
      setDown(s, y.from - 6, side * (y.d + off), 35);
      c.boxing = true;
      let [hit, out] = [-1, -1];
      for (let k = 0; k < 40 / DT && out < 0; k++) {
        const e = tickSession(s, { steer: steer * side, throttle: 1, brake: 0, boost: false }, DT);
        if (hit < 0 && e.some(q => q.type === 'hit')) hit = k;
        if (fromLine(t, c.place.s) > y.to + 6) out = k;
      }
      expect(hit).toBeGreaterThanOrEqual(0);
      expect((out - hit) * DT, `${off} ${steer}`).toBeLessThan(5);
      expect(out).toBeGreaterThan(0);
      expect(c.boxing && c.pit?.phase === 'in').toBe(true);
      expect(Math.abs(c.place.d * side - lanePath(t, fromLine(t, c.place.s)))).toBeLessThan(2.5);
    }
  });

  it('does not tell anybody that they are boxing now when they can no longer get there', () => {
    let [kept, next] = [0, 0];
    for (const id of ALL) for (let call = -100; call <= 60; call += 20) {
      const s = alone(id);
      const [t, c, L] = [s.track, s.cars[0], laneOf(s.track)];
      const from = L.off - 700;
      setDown(s, from, t.line[Math.floor((t.length + from) / DS)], c.profile[Math.floor((t.length + from) / DS)] * 0.7);
      const bot = keyboardDriver({ lag: 0.2, tap: 0.09, pace: 0.85, hold: 0.45, seed: 1, pits: true });
      let called = false;
      let end = '';
      for (let k = 0; k < 40 / DT && !end; k++) {
        if (!called && fromLine(t, c.place.s) >= L.off + call) {
          called = callPit(s);
          if (nextLap(s)) end = 'next';
        }
        for (const e of tickSession(s, bot(s), DT) as RaceEvent[]) {
          if (e.type === 'missedPit') end = 'missed';
          if (e.type === 'pit' && e.phase === 'in') end = 'in';
        }
      }
      expect(end, `${id}, called ${call} m past the start of the slip road`).not.toBe('missed');
      if (end === 'in') kept++;
      else if (end === 'next') next++;
    }
    expect(kept).toBeGreaterThan(70);
    expect(next).toBeGreaterThan(30);
  });

  it('keeps the car at the limit once it has been braked down to it, and gives no line to brake for in the rain', () => {
    for (const wet of [false, true]) {
      const s = alone('monza', { wet });
      const [t, c, L] = [s.track, s.cars[0], laneOf(s.track)];
      setDown(s, L.lane + 10, pitSide(t) * lanePath(t, L.lane + 10), 50);
      c.boxing = true;
      const bot = lineDriver(0.93);
      let [braked, fastest, cards, lamp] = [false, 0, 0, 0];
      for (let k = 0; k < 20 / DT && fromLine(t, c.place.s) < L.in; k++) {
        if (lineUp(s)) cards++;
        const slow = c.vx < PIT_LIMIT + 0.8;
        braked ||= slow;
        if (braked) fastest = Math.max(fastest, c.vx);
        if (braked && limited(s)) lamp++;
        // Down to the limit far too soon, and then the foot goes flat again.
        tickSession(s, { ...bot(s), throttle: braked ? 1 : 0, brake: braked ? 0 : 1 }, DT);
      }
      expect(cards > 0).toBe(!wet);
      if (wet) continue;
      expect(braked).toBe(true);
      expect(fastest).toBeLessThan(PIT_LIMIT + 1.5);
      expect(lamp).toBeGreaterThan(20);
    }
  });
});

describe('the softer set', () => {
  it('is the second press, and the third one is never mind', () => {
    const s = alone('monza', { toll: 'tyres' });
    const c = s.cars[0];
    setDown(s, 900, 0, 60);
    expect([pressPit(s), c.softs]).toEqual([true, false]);
    expect([pressPit(s), c.softs]).toEqual([true, true]);
    expect([pressPit(s), c.softs]).toEqual([false, false]);
    for (const o of [{ wet: true, toll: 'tyres' }, { toll: 'none' }] as const) {
      const q = alone('monza', o);
      setDown(q, 900, 0, 60);
      expect(offersSoft(q)).toBe(false);
      pressPit(q);
      expect(pressPit(q)).toBe(false);
    }
  });

  it('may still be asked for on the slip road, where a second press is no change of mind', () => {
    const s = alone('montmelo');
    const [t, c] = [s.track, s.cars[0]];
    const u = goresOf(t).in.nose - 20;
    setDown(s, u, lanePath(t, u) * pitSide(t), 25);
    c.boxing = true;
    tickSession(s, { throttle: 0, brake: 0, steer: 0, boost: false }, DT);
    expect(c.pit?.phase).toBe('in');
    expect([pressPit(s), c.softs, c.boxing]).toEqual([true, true, true]);
    expect([pressPit(s), c.softs, c.boxing]).toEqual([false, false, false]);
  });

  it('holds better, is gone sooner, and is what the crew put on', () => {
    const c = newCondition();
    mend(c, true);
    expect(effectsOf(c).grip).toBeCloseTo(SOFT.grip);
    mend(c);
    expect(effectsOf(c).grip).toBe(1);
    const worn = [false, true].map(soft => {
      const s = alone('monza', { toll: 'tyres' });
      setDown(s, 900, 0, 60);
      mend(s.cars[0].health, soft);
      const bot = lineDriver(0.8);
      for (let k = 0; k < 20 / DT; k++) tickSession(s, bot(s), DT);
      return 1 - s.cars[0].health.tyres;
    });
    expect(worn[1] / worn[0]).toBeGreaterThan(1.7);
    expect(worn[1] / worn[0]).toBeLessThan(2.3);
  });

  it('is on the car after a stop it was called for, and called for no longer', () => {
    const s = alone('monza', { toll: 'tyres' });
    const [t, c, L] = [s.track, s.cars[0], laneOf(s.track)];
    setDown(s, L.off - 300, 0, 60);
    pressPit(s);
    pressPit(s);
    const bot = lineDriver(0.93);
    for (let k = 0; k < 60 / DT && !(c.stops && !c.pit); k++) tickSession(s, bot(s), DT);
    expect(fromLine(t, c.place.s)).toBeGreaterThan(0);
    expect([c.stops, c.health.soft, c.softs, c.boxing]).toEqual([1, true, false, false]);
  });

  it('is offered only for a stop from which it lasts to the flag, and otherwise says what it is good for', () => {
    for (const laps of [3, 5, 10]) {
      let offers = 0;
      for (let lap = 0; lap < laps - 1; lap++) for (const u of [900, -20]) {
        const s = alone('monza', { toll: 'tyres', laps });
        const c = s.cars[0];
        setDown(s, u, 0, 60);
        c.lap = lap;
        c.boxing = true;
        const { good, togo } = softFor(s);
        // Past the way in the call is for the next time round, and so is what the tyres are for.
        expect(togo).toBe(laps - lap - 1 - (nextLap(s) ? 1 : 0));
        expect(good).toBeLessThanOrEqual(lifeOf(laps) * SOFT.life);
        if (togo < 1) continue;
        expect(softLasts(s), `${laps} laps, ${togo} to go`).toBe(togo <= good);
        if (softLasts(s)) offers++;
      }
      expect(offers, `${laps}`).toBeGreaterThan(0);
    }
  });

  it('is settled for a rival as it turns in, on the lap it is good for and no other', () => {
    let [soft, hard] = [0, 0];
    for (const seed of [104729, 209458]) {
      const s = createSession(lay('montmelo'), { mode: 'race', laps: 5, entries: entriesOf(newCareer()), difficulty: 'pro', seed, toll: 'tyres' });
      const wants = s.cars.map(c => c.softs);
      const bot = lineDriver(0.9);
      const was = s.cars.map((): boolean | undefined => undefined);
      for (let k = 0; k < 60 * 420 && soft + hard < 40; k++) {
        tickSession(s, bot(s), 1 / 60);
        s.cars.forEach((c, n) => {
          if (n === s.player) return;
          if (c.pit?.phase === 'in' && was[n] === undefined) {
            was[n] = c.pit.soft;
            expect(c.pit.soft).toBe(wants[n] && softPays(5, c.lap + 1));
            if (c.pit.soft) soft++;
            else hard++;
          }
          if (c.pit?.phase === 'out' && was[n] !== undefined && c.stops === 1) expect(Boolean(c.health.soft)).toBe(was[n]);
        });
      }
    }
    expect(soft).toBeGreaterThan(1);
    expect(hard).toBeGreaterThan(5);
  });

  it('pays for a late stop and never for an early one, and leaves a stop itself worth making', () => {
    for (const laps of [3, 5, 10]) {
      const good = Array.from({ length: laps - 1 }, (_, k) => k + 1).filter(lap => softPays(laps, lap));
      expect(good.length, `${laps}`).toBeGreaterThan(0);
      expect(good[0]).toBeGreaterThan(laps / 2);
      // Once it pays it goes on paying.
      expect(good).toEqual(Array.from({ length: laps - good[0] }, (_, k) => good[0] + k));
      expect(stopPays(1 - (laps / 2) / lifeOf(laps), laps / 2, laps)).toBe(true);
    }
  });
});

describe('back in the race', () => {
  it('goes on being told who the player is racing until the first bend, and somebody gets by now and then', () => {
    let [fights, longest, swaps, touches] = [0, 0, 0, 0];
    for (const id of ['mexico', 'montmelo', 'interlagos', 'montreal', 'monza'] as const) for (const seed of [1, 2, 3, 4]) {
      const order = [...entriesOf(newCareer())];
      const me = order.splice(order.findIndex(e => e.player), 1)[0];
      order.splice(2 + seed * 2, 0, me);
      const s = createSession(lay(id), { mode: 'race', laps: 3, entries: order, difficulty: 'pro', pace: 0.78, seed: seed * 104729 + 777, toll: 'tyres' });
      const c = s.cars[s.player];
      const bot = lineDriver(0.93, true);
      let [began, first] = [-1, false];
      for (let k = 0; k < 300 * 60; k++) {
        if (s.phase === 'live' && c.lap === 1 && !c.stops && !c.pit && c.place.s > s.track.length * 0.55) c.boxing = true;
        const was = s.duel;
        const e = tickSession(s, bot(s), 1 / 60);
        if (s.duel?.road) {
          if (began < 0) [began, first] = [s.time, s.duel.first];
          longest = Math.max(longest, s.time - began);
          touches += e.filter(q => q.type === 'hit' && !q.wall).length;
          const gap = gapTo(c.place.s, s.cars[s.duel.car].place.s, s.track.length);
          expect(s.duel.first).toBe(gap < 0);
        } else if (began >= 0) {
          fights++;
          if (was!.first !== first) swaps++;
          break;
        }
        if (c.stops && !c.pit && s.time - c.joined > 6) break;
      }
    }
    expect(fights).toBeGreaterThan(8);
    expect(longest).toBeGreaterThan(2);
    expect(longest).toBeLessThan(7.1);
    expect(swaps).toBeGreaterThan(0);
    expect(touches / fights).toBeLessThan(0.3);
  });

  it('is not run into from behind by the one it is racing for braking early for that bend', () => {
    const hit: string[] = [];
    let near = 0;
    for (const id of ['hungaroring', 'suzuka', 'montmelo', 'mexico', 'silverstone', 'estoril'] as const) for (const back of [14, 18, 22, 26]) for (const dares of [true, false]) {
      const t = lay(id);
      const all = entriesOf(newCareer());
      const s = createSession(t, { mode: 'race', laps: 3, entries: [all.find(e => e.player)!, all.find(e => !e.player)!], difficulty: 'pro', seed: 5, toll: 'tyres' });
      Object.assign(s, { phase: 'live', time: 60, duel: { car: 1, by: -0.2, first: true, road: true, dares } });
      const [c, o] = s.cars;
      // Out of the pits and over to the line, with the other one coming up it at his own pace and with boost to spend.
      const on = laneOf(t).on;
      setDown(s, on, pitSide(t) * (t.half - 1.8), 66);
      c.joined = s.time;
      putOnTrack(t, o, t.length + on - back, sampleAt(t, t.line, t.length + on - back));
      Object.assign(o, { vx: o.profile[o.place.i], gear: 6, boost: 0.9, lap: c.lap, dist: c.dist - back });
      // The bend is braked for as somebody does who is new to it: hard, and a good way before they would have to.
      const bot = lineDriver(0.93);
      let foot = false;
      for (let k = 0; k < 5 / DT; k++) {
        const want = Array.from({ length: 45 }, (_, q) => Math.sqrt((c.profile[(c.place.i + q) % t.n] * 0.8) ** 2 + 2 * 30 * q * DS));
        foot = c.vx > Math.min(...want) + (foot ? -2 : 0) && c.vx > 22;
        // Whoever is slower than the one in front has not run into them: that is the one in front moving over onto a car beside them.
        const faster = o.vx > c.vx;
        const e = tickSession(s, foot ? { ...bot(s), throttle: 0, brake: 1 } : bot(s), DT);
        const gap = gapTo(c.place.s, o.place.s, t.length);
        if (gap < 0 && gap > -12 && foot) near++;
        if (e.some(q => q.type === 'hit' && !q.wall && q.force > 0.3) && gap < -4 && faster) hit.push(`${id} from ${back} m, ${dares ? 'daring' : 'not daring'}`);
      }
    }
    expect(near).toBeGreaterThan(200);
    expect(hit).toEqual([]);
  });

  it('tells of a rival who never stops only once he has driven past the last way in that pays', () => {
    const entries = entriesOf(newCareer());
    const foe = entries.find(e => !e.player)!.driver.id;
    const s = createSession(lay('monza'), { mode: 'race', laps: 5, entries, difficulty: 'pro', seed: 4, toll: 'tyres', foe });
    s.phase = 'live';
    const [me, them] = [s.cars[s.player], s.cars[s.foe]];
    const L = s.track.length;
    me.stops = 1;
    const at = (laps: number): Contest | null => {
      for (const [c, d] of [[me, laps * L + 100], [them, laps * L]] as const) Object.assign(c, { dist: d, lap: Math.floor(d / L) });
      them.health.tyres = Math.max(0, 1 - laps / lifeOf(5));
      return look.look(s);
    };
    const look = createContest();
    expect(at(1.5)?.kind).toBe('theirs');
    expect(at(2.5)?.kind).toBe('theirs');
    const late = at(4.2);
    expect(late?.kind).toBe('stays');
    expect(late!.cost).toBeGreaterThan(0.5);
  });
});

describe('the limiter of the wet way in', () => {
  it('holds nobody back on a straight, least of all with boost', () => {
    for (const autoBrake of [false, true]) {
      const t = lay('hockenheim');
      const s = alone('hockenheim');
      s.autoBrake = autoBrake;
      const me = s.cars[0];
      const steer = lineDriver(0.93, true);
      const from = me.dist;
      let top = 0;
      let lifted = 0;
      for (let time = 0; me.dist < from + t.length && time < 200; time += DT) {
        const does = steer(s);
        const flat = does.throttle > 0.9 && does.brake < 0.05;
        me.boost = 1;
        tickSession(s, { ...does, boost: flat && me.vx > 60 }, DT);
        top = Math.max(top, me.vx);
        if (flat && !autoBrake && me.vx > 80 && me.throttle < 0.9) lifted += DT;
      }
      // Its own car runs out of breath at some 89.6 m/s; the shove of the boost is worth more than a metre on top of that.
      expect(top, `help ${autoBrake}`).toBeGreaterThan(90.4);
      expect(lifted, 'seconds the throttle was taken away').toBe(0);
    }
  });
});
