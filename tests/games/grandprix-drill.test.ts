/** @vitest-environment jsdom */
/** A visit to the pits as a thing to be good at: what it is timed by, what it is marked for, the practice of it, and who makes way. */
import { beforeEach, describe, expect, it } from 'vitest';
import { CIRCUITS, type CircuitId } from '../../src/games/grandprix/circuits';
import { approach, brakeFor, calls, createDrill, createSession, crewTime, flagged, MARKS, pointless, putOnTrack, resetPlayer, tickSession, waited, type PitStop, type RaceEvent, type Session, type Visit } from '../../src/games/grandprix/race';
import { createOutlook } from '../../src/games/grandprix/forecast';
import { fromLine, laneOf } from '../../src/games/grandprix/pits';
import { drillTimes, medalFor, PERFECT, TRIAL_TEAM } from '../../src/games/grandprix/medals';
import { awardDrill, bestVisit, drilled, medals, offerVisit } from '../../src/games/grandprix/records';
import { drilled as card } from '../../src/games/grandprix/screens';
import { createHud } from '../../src/games/grandprix/hud';
import { STRINGS } from '../../src/games/grandprix/strings';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { buildTrack, type Track } from '../../src/games/grandprix/track';
import { lineDriver } from './grandprix-policies';

const DT = 1 / 120;
const laid = new Map<string, Track>();
const lay = (id: CircuitId, wet = false): Track => laid.get(id + wet) ?? laid.set(id + wet, buildTrack(id, wet)).get(id + wet)!;
const alone = entriesOf(newCareer()).filter(e => e.player).map(e => ({ ...e, team: TRIAL_TEAM as typeof e.team }));

/** Seconds late on each brake, whether the revs are right, and whether the boost is pressed at the line. */
interface Hands {
  late?: number;
  revs?: boolean;
  press?: boolean;
  help?: boolean;
}
/** One go at the practice, to its end: the visit, and what else there was. */
function go(id: CircuitId, h: Hands = {}, wet = false, see: (s: Session) => void = () => {}): { visit: Visit; events: RaceEvent[]; s: Session } {
  const s = createDrill(lay(id, wet), { entries: alone, difficulty: 'pro', seed: 3, autoBrake: h.help });
  const me = s.cars[0];
  const bot = lineDriver();
  const L = laneOf(s.track);
  const events: RaceEvent[] = [];
  for (let k = 0; k < 80 / DT; k++) {
    const i = { ...bot(s) };
    const u = fromLine(s.track, me.place.s);
    const way = me.pit?.phase === 'in' ? brakeFor(s) : null;
    if (way) {
      const foot = !h.help && way.due <= -(h.late ?? 0);
      [i.throttle, i.brake] = foot ? [0, 1] : [1, 0];
    }
    if (me.pit?.phase === 'stop' && h.revs === false) i.throttle = 0;
    if (me.pit?.phase === 'out') i.boost = h.press !== false && u >= L.out - 0.5 && u < L.out + 30;
    see(s);
    for (const e of tickSession(s, i, DT)) {
      events.push(e);
      if (e.type === 'visit') return { visit: e.visit, events, s };
    }
  }
  throw new Error(`${id}: never came out`);
}

const stood: PitStop = { phase: 'out', left: 0, total: 4.4, jobs: [], off: 0, late: 0, held: false };

beforeEach(() => localStorage.clear());

describe('the practice of a stop', () => {
  // When this fails because a pit lane was moved, the figures it prints are the new ones for `PERFECT`.
  it.each(Object.keys(CIRCUITS) as CircuitId[])('has at %s the times a perfect one takes, and gold in reach of a good one', id => {
    for (const wet of [false, true]) {
      const { visit } = go(id, {}, wet);
      expect(Math.abs(visit.time - PERFECT[id][Number(wet)]), `${id} ${wet ? 'wet' : 'dry'}: ${visit.time.toFixed(2)}`).toBeLessThan(0.3);
      expect(medalFor(drillTimes(id, wet), visit.time)).toBe('gold');
      expect(Object.values(visit.marks).filter(Boolean).every(m => m === 'good')).toBe(true);
    }
  });

  it('gives no gold for letting the car do it, and marks what there was to be had', () => {
    for (const id of ['montmelo', 'suzuka', 'monaco'] as const) {
      const { visit } = go(id, { help: true, press: false });
      expect(medalFor(drillTimes(id, false), visit.time)).not.toBe('gold');
      expect(visit.marks).toMatchObject({ line: '', box: 'fair', exit: 'fair' });
      const poor = go(id, { late: 0.4, revs: false, press: false }).visit;
      expect(poor.marks.box).toBe('bad');
      expect(poor.marks.away).toBe('bad');
      expect(poor.time).toBeGreaterThan(visit.time);
    }
  });

  it('is over with nothing to show for whoever drives by', () => {
    const s = createDrill(lay('monza'), { entries: alone, difficulty: 'pro', seed: 3 });
    s.cars[0].boxing = false;
    const bot = lineDriver();
    for (let k = 0; k < 20 / DT; k++) expect(tickSession(s, bot(s), DT).some(e => e.type === 'visit')).toBe(false);
    expect(s.visit).toBeNull();
  });

  it('keeps the best of each circuit, wet and dry apart, and medals that are never lost', () => {
    expect(offerVisit('spa', false, 21.004)).toBeNull();
    expect(offerVisit('spa', false, 20.5)).toBe(21);
    expect(offerVisit('spa', false, 22)).toBe(20.5);
    expect([bestVisit('spa', false), bestVisit('spa', true), bestVisit('monza', false)]).toEqual([20.5, null, null]);
    expect(offerVisit('spa', true, 23)).toBeNull();
    expect([bestVisit('spa', false), bestVisit('spa', true)]).toEqual([20.5, 23]);
    expect([awardDrill('spa', false, 'silver'), awardDrill('spa', false, 'bronze'), awardDrill('spa', false, 'gold'), awardDrill('spa', true, 'bronze')]).toEqual([true, false, true, true]);
    expect([drilled(false), drilled(true), medals()]).toEqual([{ spa: 'gold' }, { spa: 'bronze' }, {}]);
    localStorage.setItem('arcade-gp-visits', '{"spa":-4');
    expect(bestVisit('spa', false)).toBeNull();
  });

  it('puts another go first on the card, and says in every language how far off the next medal was', () => {
    for (const T of Object.values(STRINGS)) {
      let again = 0;
      const visit: Visit = { from: 0, time: PERFECT.spa[0] + 0.6, wait: 0, plain: true, served: true, marks: { line: '', box: 'good', away: 'fair', exit: 'bad' } };
      const el = card(T, 'spa', { visit, stop: 4.1, had: visit.time + 0.3, times: drillTimes('spa', false), medal: 'silver' }, () => again++, () => {}, () => {});
      el.querySelector<HTMLElement>('.gp-btn.main')!.click();
      expect(again).toBe(1);
      expect(el.querySelectorAll('.gp-btn.back')).toHaveLength(1);
      expect(el.textContent).toContain('0.25 s');
      expect(el.textContent).toContain('\u22120.30');
      expect([...el.querySelectorAll('.gp-marks span')].map(q => q.className)).toEqual(['good', 'fair', 'bad']);
      // Whoever hears the card instead of seeing it is told the same.
      expect([...el.querySelectorAll('.gp-marks span')].map(q => q.lastChild!.textContent)).toEqual([T.mGood, T.mFair, T.mBad].map(m => `: ${m}`));
    }
  });
});

describe('the gauge and the card', () => {
  it('say the same: the needle is on the marks when the brake is due, with help and without, wet and dry', () => {
    for (const help of [false, true]) for (const wet of [false, true]) for (const id of ['montmelo', 'kyalami'] as const) {
      let at: number | null = null;
      go(id, { help }, wet, s => {
        const way = approach(s);
        if (way && at === null && way.due <= 0) at = way.rest;
      });
      expect(at, `${id} ${help ? 'helped' : 'by hand'}`).not.toBeNull();
      expect(Math.abs(at!), `${id} ${help ? 'helped' : 'by hand'} ${wet ? 'wet' : 'dry'}`).toBeLessThan(MARKS.perfect);
    }
  });
});

/** A race with its stop at the end of the first lap, until the player has been out for a moment. */
function race(id: CircuitId, seed: number): { held: number; hits: number; visit: Visit | null } {
  const s = createSession(lay(id), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'pro', seed, toll: 'tyres' });
  const me = s.cars[s.player];
  const bot = lineDriver(0.93, true);
  const out = { held: 0, hits: 0, visit: null as Visit | null };
  for (let k = 0; k < 60 * 300; k++) {
    if (s.phase === 'live' && !me.lap && !me.pit && !me.stops && me.place.s > s.track.length * 0.55) me.boxing = true;
    if (me.pit?.phase === 'stop' && me.pit.held) out.held += 1 / 60;
    for (const e of tickSession(s, bot(s), 1 / 60)) {
      if (e.type === 'hit' && me.pit && e.force > 0) out.hits++;
      if (e.type === 'visit') out.visit = e.visit;
    }
    if (out.visit) return out;
  }
  return out;
}

describe('making way for the player', () => {
  it('leaves hardly anybody standing for the traffic, never for long, and touches nobody', () => {
    const all = (['montmelo', 'silverstone', 'estoril', 'suzuka'] as const).flatMap(id => [1, 2, 3, 4, 5, 6].map(n => race(id, n * 7919)));
    expect(all.every(r => r.visit)).toBe(true);
    expect(all.filter(r => r.held > 0.2).length).toBeLessThanOrEqual(2);
    expect(Math.max(...all.map(r => r.held))).toBeLessThan(0.9);
    expect(all.reduce((n, r) => n + r.hits, 0)).toBe(0);
  });

  it('puts the wait on nobody’s watch', () => {
    const p: PitStop = { phase: 'stop', left: 0, total: 4.4, jobs: [], off: 0, late: 0, held: true, clock: 5.2, wait: { by: 1, time: 0.8, past: [] } };
    expect(crewTime(p)).toBeCloseTo(4.4, 5);
    const s = createSession(lay('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'pro', seed: 1, toll: 'tyres' });
    s.phase = 'live';
    const hud = createHud(STRINGS.en);
    hud.bind(s, null, null);
    s.cars[s.player].pit = p;
    hud.update(s, 1);
    expect(hud.el.querySelector('.gp-box b')!.textContent).toBe('4.4');
  });
});

describe('a visit that is not what it should be', () => {
  it('says so of a line crossed too fast', () => {
    const s = createDrill(lay('monza'), { entries: alone, difficulty: 'pro', seed: 3 });
    const me = s.cars[s.player];
    const bot = lineDriver();
    const seen: RaceEvent[] = [];
    for (let k = 0; k < 40 / DT && !seen.some(e => e.type === 'speeding'); k++) seen.push(...tickSession(s, { ...bot(s), throttle: 1, brake: 0 }, DT));
    expect(seen.some(e => e.type === 'speeding')).toBe(true);
    expect(me.pit!.fine).toBeGreaterThan(0);
    expect(s.visit!.marks.line).toBe('bad');
  });

  it('has no time for a car that was put back on the road after its stop', () => {
    for (const drill of [false, true]) {
      const s = createDrill(lay('monza'), { entries: alone, difficulty: 'pro', seed: 3, autoBrake: true });
      const bot = lineDriver();
      const seen: RaceEvent[] = [];
      for (let k = 0; k < 80 / DT && !seen.some(e => e.type === 'visit'); k++) {
        const e = tickSession(s, bot(s), DT);
        seen.push(...e);
        if (!e.some(q => q.type === 'pit' && q.phase === 'go')) continue;
        s.drill = drill;
        resetPlayer(s);
      }
      const told = seen.find(e => e.type === 'visit');
      if (drill) expect(told).toMatchObject({ visit: { plain: false } });
      else expect(told).toBeUndefined();
    }
  });

  it('shows the best that is kept, and not one that did not count', () => {
    const T = STRINGS.en;
    const visit: Visit = { from: 0, time: 11.11, wait: 0, plain: false, served: true, marks: { line: '', box: 'good', away: 'fair', exit: 'fair' } };
    const of = (had: number | null, plain: boolean): string => {
      const text = card(T, 'spa', { visit: { ...visit, plain }, stop: 4.1, had, times: drillTimes('spa', false), medal: null }, () => {}, () => {}, () => {}).querySelector('.gp-facts')!.textContent!;
      return text.slice(text.indexOf(T.yourBest));
    };
    expect(of(null, true)).toContain('11.11 s');
    expect(of(22.22, true)).toContain('11.11 s');
    expect(of(22.22, false)).toContain('22.22 s');
    expect(of(null, false)).not.toContain(T.yourBest);
  });

  it('is still timed to its end for somebody who stood on the slip road for more than a minute', () => {
    const s = createDrill(lay('monza'), { entries: alone, difficulty: 'pro', seed: 3, autoBrake: true });
    const me = s.cars[0];
    const bot = lineDriver();
    let still = 70;
    let told: Visit | null = null;
    for (let k = 0; k < 170 / DT && !told; k++) {
      const u = fromLine(s.track, me.place.s);
      // Slow enough before the paint begins to stop between there and the lane itself.
      const stand = still > 0 && !me.pit && (s.offAt >= 0 || (u > laneOf(s.track).off - 200 && u < laneOf(s.track).off && me.vx > 4));
      if (s.offAt >= 0) still -= DT;
      for (const e of tickSession(s, stand ? { ...bot(s), throttle: 0, brake: 1 } : bot(s), DT)) if (e.type === 'visit') told = e.visit;
    }
    expect(told, 'timed at all').not.toBeNull();
    expect(told!.time).toBeGreaterThan(70);
  });

  it('leaves out the time stood behind a team-mate who has the box', () => {
    const run = (blocked: number): Visit => {
      const s = createSession(lay('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'pro', seed: 7919, toll: 'tyres', autoBrake: true });
      const me = s.cars[s.player];
      const mate = s.cars.find(c => c !== me && c.entry.team === me.entry.team)!;
      const bot = lineDriver(0.93, true);
      let left = blocked;
      for (let k = 0; k < 60 * 300; k++) {
        if (s.phase === 'live' && !me.lap && !me.pit && !me.stops && me.place.s > s.track.length * 0.55) me.boxing = true;
        const events = tickSession(s, bot(s), 1 / 60);
        for (const e of events) if (e.type === 'visit') return e.visit;
        if (!s.visit || s.visit.served || left <= 0 || me.pit?.phase !== 'in') continue;
        // Held on the marks of the box for so long, from when the player comes near.
        const L = laneOf(s.track);
        if (fromLine(s.track, me.place.s) < L.in) continue;
        left -= 1 / 60;
        const ahead = 14;
        const at = left > 0 ? me.place.s + (me.vx > 1 ? ahead : 6) : me.place.s + 400;
        putOnTrack(s.track, mate, at % s.track.length, me.place.d);
        mate.vx = 0;
        mate.pit = left > 0 ? { ...stood, phase: 'stop', left: 9, total: 9 } : null;
      }
      throw new Error('never came out');
    };
    const [clear, kept] = [run(0), run(8)];
    expect(kept.wait).toBeGreaterThan(4);
    expect(kept.time - clear.time).toBeLessThan(4);
  });

  it('knows whom the player was kept waiting for once they have gone by', () => {
    expect(waited({ ...stood, wait: { by: -1, time: 0.7, past: [3, 5] } })).toEqual({ by: 5, time: 0.7 });
    expect(waited({ ...stood, wait: { by: -1, time: 0.05, past: [3] } })).toBeNull();
    expect(waited(stood)).toBeNull();
  });
});

describe('the last lap', () => {
  it('asks whoever calls a sound car in whether they mean it, and has no box to brake for', () => {
    const s = createSession(lay('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'pro', seed: 1, toll: 'damage' });
    const me = s.cars[s.player];
    s.phase = 'live';
    me.lap = 1;
    expect(pointless(s)).toBe(false);
    me.lap = 2;
    expect(pointless(s)).toBe(true);
    // One that is falling apart may be brought home that way.
    me.health.parts.frontWing = 0.1;
    expect(pointless(s)).toBe(false);
    const L = laneOf(s.track);
    const at = s.track.length + L.off + 20;
    putOnTrack(s.track, me, at, 0);
    // The nearest box beyond the line: the flag comes first.
    me.entry.team = TRIAL_TEAM;
    Object.assign(me, { boxing: true, vx: 28, pit: { phase: 'in', left: 0, total: 0, jobs: [], off: 0, late: 0, held: false } });
    expect(flagged(s)).toBe(true);
    expect(approach(s)).toBeNull();
    expect(calls(s, approach(s))).toBe(false);
  });
});

describe('the place after the stops', () => {
  it.each([['spa', 5], ['montmelo', 3], ['suzuka', 3]] as const)('goes back on itself at %s twice in a race at the most', (id, laps) => {
    for (const seed of [7919, 15838]) {
      const s = createSession(lay(id), { mode: 'race', laps, entries: entriesOf(newCareer()), difficulty: 'pro', seed, toll: 'tyres' });
      const me = s.cars[s.player];
      const bot = lineDriver(0.93, true);
      const see = createOutlook();
      let [mid, way, back, told] = [0, 0, 0, 0];
      for (let k = 0; k < 60 * 900 && !me.finished; k++) {
        if (s.phase === 'live' && me.lap === (laps === 3 ? 0 : 2) && !me.pit && !me.stops && me.place.s > s.track.length * 0.55) me.boxing = true;
        tickSession(s, bot(s), 1 / 60);
        const o = k % 12 ? null : see(s);
        if (!o) continue;
        told++;
        expect(o.from).toBeLessThanOrEqual(o.to);
        const now = o.from + o.to;
        const turn = mid ? Math.sign(now - mid) : 0;
        if (turn && way && turn !== way) back++;
        way = turn || way;
        mid = now;
      }
      expect(told).toBeGreaterThan(20);
      expect(back, `${id} ${seed}`).toBeLessThanOrEqual(2);
    }
  });
});
