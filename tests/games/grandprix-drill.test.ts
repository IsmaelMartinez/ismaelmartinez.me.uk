/** @vitest-environment jsdom */
/** A visit to the pits as a thing to be good at: what it is timed by, what it is marked for, the practice of it, and who makes way. */
import { beforeEach, describe, expect, it } from 'vitest';
import { CIRCUITS, type CircuitId } from '../../src/games/grandprix/circuits';
import { approach, brakeFor, calls, createDrill, createSession, crewTime, flagged, MARKS, pointless, putOnTrack, resetPlayer, runUp, tickSession, waited, type PitStop, type RaceEvent, type Session, type Visit } from '../../src/games/grandprix/race';
import { createOutlook } from '../../src/games/grandprix/forecast';
import { fromLine, laneOf } from '../../src/games/grandprix/pits';
import { drillTimes, medalFor, perfectVisit, raceTimes, TRIAL_TEAM, wayLost } from '../../src/games/grandprix/medals';
import { awardDrill, bestParts, bestVisit, drilled, medals, offerParts, offerVisit } from '../../src/games/grandprix/records';
import { drilled as card } from '../../src/games/grandprix/screens';
import { createHud } from '../../src/games/grandprix/hud';
import { STRINGS } from '../../src/games/grandprix/strings';
import { seededRng } from '../../src/games/engine/math';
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
  /** And presses the brake all the same. */
  taps?: boolean;
  /** Driven by a thumb: the car brakes for the line by itself, and a tap with the board is the getaway. */
  thumb?: boolean;
  /** With arrow keys, at that share of the pace, and what else the feet are to be told. */
  pace?: number;
}
/** One go at the practice, to its end: the visit, and what else there was. */
function go(id: CircuitId, h: Hands = {}, wet = false, see: (s: Session) => void = () => {}): { visit: Visit; events: RaceEvent[]; s: Session } {
  const s = createDrill(lay(id, wet), { entries: alone, difficulty: 'pro', seed: 3, autoBrake: h.help });
  s.thumbs = Boolean(h.thumb);
  const me = s.cars[0];
  const bot = lineDriver(h.pace, Boolean(h.pace));
  const L = laneOf(s.track);
  const events: RaceEvent[] = [];
  for (let k = 0; k < 80 / DT; k++) {
    const i = { ...bot(s) };
    const u = fromLine(s.track, me.place.s);
    const way = me.pit?.phase === 'in' ? brakeFor(s) : null;
    if (way) {
      const foot = (!h.help || h.taps) && way.due <= -(h.late ?? 0);
      [i.throttle, i.brake] = foot ? [0, 1] : [1, 0];
    }
    if (me.pit?.phase === 'stop' && h.revs === false) i.throttle = 0;
    if (me.pit?.phase === 'out') i.boost = (h.thumb && h.revs !== false && me.pit.gone! < 0.1) || h.press !== false && u >= L.out - 0.5 && u < L.out + 30;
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
  // When this fails because a pit lane was moved, the figures it prints are the new ones for `PERFECT` and `PERFECT_HELPED`.
  it.each(Object.keys(CIRCUITS) as CircuitId[])('has at %s the times a perfect one takes, and gold in reach of a good one', id => {
    for (const wet of [false, true]) for (const how of [{}, { thumb: true }, { help: true, taps: true }] as Hands[]) {
      const { visit } = go(id, how, wet);
      const helped = Boolean(how.thumb || how.help);
      const what = `${id} ${wet ? 'wet' : 'dry'} ${JSON.stringify(how)}: ${visit.time.toFixed(2)}`;
      expect(visit.helped, what).toBe(helped);
      // The way in is the best there is as well, with next to nothing to spare either way.
      expect(wayLost(id, wet, helped, visit.way), what).toBeLessThan(0.15);
      expect(wayLost(id, wet, helped, visit.way + 0.3), what).toBeGreaterThan(0.2);
      expect(Math.abs(visit.time - perfectVisit(id, wet, helped)), what).toBeLessThan(0.1);
      expect(medalFor(drillTimes(id, wet, helped), visit.time), what).toBe('gold');
      expect(Object.values(visit.marks).filter(Boolean).every(m => m === 'good'), what).toBe(true);
      expect(visit.parts.reduce((a, q) => a + q, 0)).toBeCloseTo(visit.time, 5);
      expect(Math.min(...visit.parts)).toBeGreaterThan(3);
    }
    // Four tenths late on the brake is not gold, whichever way it is done.
    for (const how of [{}, { thumb: true }] as Hands[]) expect(medalFor(drillTimes(id, false, Boolean(how.thumb)), go(id, { ...how, late: 0.4 }).visit.time), id).not.toBe('gold');
  });

  it('counts a visit as helped when the help is only switched on for the way out', () => {
    for (const on of ['autoBrake', 'thumbs'] as const) {
      const { visit } = go('spa', {}, false, s => { if (s.visit?.served) s[on] = true; });
      expect(visit.helped, on).toBe(true);
    }
    expect(go('spa', {}, false).visit.helped).toBe(false);
  });

  it.each(Object.keys(CIRCUITS) as CircuitId[])('begins at %s on a straight, a moment before the slip road, and gets a beginner with arrow keys to the box', id => {
    for (const wet of [false, true]) {
      const t = lay(id, wet);
      const back = runUp(t);
      const at = Math.round((laneOf(t).off - back) / 2);
      expect(back).toBeGreaterThanOrEqual(100);
      // Hockenheim is bends all the way: the gentlest of them it is.
      for (let k = 0; k < 10; k++) expect(1 / Math.abs(t.lineK[(at + k + t.n) % t.n]), id).toBeGreaterThan(id === 'hockenheim' ? 100 : 139);
      for (const pace of [0.72, 0.8, 0.86]) {
        let to = 0;
        const { visit, events } = go(id, { pace }, wet, s => (to ||= s.visit ? s.time - 60 : 0));
        expect(visit.served).toBe(true);
        expect(events.filter(e => e.type === 'hit' && e.force > 0.14)).toEqual([]);
        expect(to, `${id}: seconds to the slip road`).toBeLessThan(13);
      }
    }
  });

  it.each(['montmelo', 'suzuka', 'monaco'] as const)('has gold in reach in a race at %s in the quickest car and in the slowest, and not for a quarter of a second late on both brakes by hand', id => {
    for (const team of ['albion', 'emerald', 'faenza'] as const) for (const late of [0, 0.25]) for (const thumb of [false, true]) {
      const entries = alone.map(e => ({ ...e, team: team as typeof e.team }));
      const s = createSession(lay(id), { mode: 'race', laps: 3, entries, difficulty: 'pro', seed: 3, toll: 'tyres' });
      const [me, t, L] = [s.cars[0], s.track, laneOf(s.track)];
      Object.assign(s, { phase: 'live', time: 60, thumbs: thumb });
      const from = t.length + L.off - 400;
      putOnTrack(t, me, from, t.line[Math.floor(from / 2) % t.n]);
      Object.assign(me, { lap: 0, dist: from, vx: me.profile[me.place.i] * 0.9, gear: 5, boxing: true });
      me.health.tyres = 0.55;
      const bot = lineDriver();
      let visit: Visit | null = null;
      for (let k = 0; k < 70 / DT && !visit; k++) {
        const i = { ...bot(s) };
        const u = fromLine(t, me.place.s);
        const way = me.pit?.phase === 'in' ? brakeFor(s) : null;
        if (way) [i.throttle, i.brake] = way.due <= -late ? [0, 1] : [1, 0];
        if (me.pit?.phase === 'out') i.boost = (thumb && me.pit.gone! < 0.1) || (u >= L.out - 0.5 && u < L.out + 30);
        for (const e of tickSession(s, i, DT)) if (e.type === 'visit') visit = e.visit;
      }
      const medal = medalFor(raceTimes(id, false, visit!.helped, team), visit!.time);
      const what = `${team} ${late} ${thumb}: ${visit!.time.toFixed(2)}`;
      if (!late) expect(medal, what).toBe('gold');
      else if (!thumb) expect(medal, what).not.toBe('gold');
      if (late && !thumb) expect(medal, what).not.toBeNull();
    }
  });

  it('has a medal for quick hands, for usual ones and for slow ones', () => {
    /** Somebody who sees the card light up and has a foot down so much later, give or take, and is not always right about the rest. */
    const people = { quick: [0.25, 0.05, 0.07, 0.85], usual: [0.4, 0.09, 0.14, 0.6], slow: [0.6, 0.13, 0.25, 0.35] } as const;
    const rate = (who: keyof typeof people): { gold: number; silver: number; bronze: number } => {
      const [react, spread, press, right] = people[who];
      const got = (['kyalami', 'montmelo', 'spa', 'monza', 'suzuka', 'monaco'] as const).flatMap((id, n) => [1, 2, 3, 4, 5, 6].map(m => {
        const rng = seededRng(7919 * m + 104729 * (n + 1));
        const near = (by: number): number => by * Math.sqrt(-2 * Math.log(rng() + 1e-9)) * Math.cos(2 * Math.PI * rng());
        const [first, second, off, revs] = [react + near(spread), react + near(spread), near(press), rng() < right];
        const s = createDrill(lay(id), { entries: alone, difficulty: 'pro', seed: 3 });
        const [me, bot, L] = [s.cars[0], lineDriver(0.9, true), laneOf(s.track)];
        const lit = [0, 0];
        for (let k = 0; k < 80 / DT; k++) {
          const i = { ...bot(s) };
          const u = fromLine(s.track, me.place.s);
          const way = me.pit?.phase === 'in' ? brakeFor(s) : null;
          if (way) {
            const j = way.line ? 0 : 1;
            if (calls(s, way)) lit[j] ||= s.time;
            [i.throttle, i.brake] = lit[j] && s.time - lit[j] >= [first, second][j] ? [0, 1] : [1, 0];
          }
          if (me.pit?.phase === 'stop' && !revs) i.throttle = 0;
          if (me.pit?.phase === 'out') i.boost = u < L.out ? (u - L.out) / Math.max(5, me.vx) >= off : (me.pit.free ?? 0) >= off;
          const e = tickSession(s, i, DT).find(q => q.type === 'visit');
          if (e?.type === 'visit') return medalFor(drillTimes(id, false), e.visit.time);
        }
        return null;
      }));
      const share = (...of: string[]): number => got.filter(q => q && of.includes(q)).length / got.length;
      return { gold: share('gold'), silver: share('gold', 'silver'), bronze: share('gold', 'silver', 'bronze') };
    };
    const [quick, usual, slow] = [rate('quick'), rate('usual'), rate('slow')];
    const what = JSON.stringify({ quick, usual, slow });
    expect(quick.gold, what).toBeGreaterThan(0.3);
    expect(quick.gold, what).toBeLessThan(0.75);
    expect(usual.gold, what).toBeLessThan(0.25);
    expect(usual.silver, what).toBeGreaterThan(0.3);
    expect(usual.silver, what).toBeLessThan(0.7);
    expect(slow.silver, what).toBeLessThan(0.3);
    expect(slow.bronze, what).toBeGreaterThan(0.4);
  });

  it('gives no gold for letting the car do it, and marks what there was to be had', () => {
    for (const id of ['montmelo', 'suzuka', 'monaco'] as const) {
      const { visit } = go(id, { help: true, press: false });
      expect(medalFor(drillTimes(id, false, true), visit.time)).not.toBe('gold');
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
    // What the car helped with is another matter, and has a list of its own.
    expect(offerVisit('spa', false, 21, true)).toBeNull();
    expect([bestVisit('spa', false), bestVisit('spa', false, true)]).toEqual([20.5, 21]);
    expect([offerParts('spa', false, [11.5, 4.2, 4.1]), offerParts('spa', false, [11.9, 3.9, 4.0]), bestParts('spa', false), bestParts('spa', false, true)]).toEqual([null, [11.5, 4.2, 4.1], [11.5, 3.9, 4], null]);
    localStorage.setItem('arcade-gp-visits', '{"spa":-4');
    expect(bestVisit('spa', false)).toBeNull();
  });

  it('puts another go first on the card, and says in every language how far off the next medal was', () => {
    for (const T of Object.values(STRINGS)) {
      let again = 0;
      const flawless = perfectVisit('spa', false);
      const visit: Visit = { from: 0, time: flawless + 0.55, wait: 0, plain: true, served: true, marks: { line: '', box: 'good', away: 'fair', exit: 'bad' }, cost: { line: 0, box: 0 }, way: 0, helped: false, parts: [11.5, 4.1, flawless + 0.55 - 15.6] };
      const told = (over: object): HTMLElement => card(T, 'spa', { visit, had: visit.time + 0.3, parts: [11.3, 4.2, 3.8], times: drillTimes('spa', false), flawless, medal: 'bronze', won: 'bronze', ...over }, () => again++, () => {}, () => {});
      const el = told({});
      el.querySelector<HTMLElement>('.gp-btn.main')!.click();
      expect(again).toBe(1);
      expect(el.querySelectorAll('.gp-btn.back')).toHaveLength(1);
      expect(el.querySelector('.gp-ahead')!.textContent).toContain(`0${T.point}05 s`);
      expect(el.querySelector('.gp-big')!.textContent).toBe(`\u22120${T.point}30`);
      expect([...el.querySelectorAll('.gp-marks span')].map(q => q.className)).toEqual(['good', 'fair', 'bad']);
      // Whoever hears the card instead of seeing it is told the same.
      expect([...el.querySelectorAll('.gp-marks span')].map(q => q.lastChild!.textContent)).toEqual([T.mGood, T.mFair, T.mBad].map(m => `: ${m}`));
      expect([...el.querySelectorAll('.gp-parts small')].slice(0, 2).map(q => q.textContent)).toEqual([`+0${T.point}20`, `\u22120${T.point}10`]);
      // The mark is on the step it has reached, and near its far end.
      const at = parseFloat(el.querySelector<HTMLElement>('.gp-ladder i')!.style.left);
      expect(at).toBeGreaterThan(28);
      expect(at).toBeLessThan(33.4);
      expect(el.textContent).not.toContain(T.flawless);
      // Only whoever has gold is told that there is something beyond it, and then it is what is left to do.
      const top = told({ won: 'gold', medal: 'gold', visit: { ...visit, time: flawless + 0.08 } });
      expect(top.querySelectorAll('.gp-ladder p')).toHaveLength(4);
      expect(top.querySelector('.gp-ahead')!.textContent).toContain(`0${T.point}08 s`);
      expect(told({ won: 'gold', medal: 'gold', visit: { ...visit, time: flawless - 0.02 } }).querySelector('.gp-tally .gp-medal')!.textContent).toBe(T.flawless);
      expect(told({ visit: null, medal: null }).querySelector('.gp-ladder i')).toBeNull();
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
    hud.bind(s, null);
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
    const visit: Visit = { from: 0, time: 11.11, wait: 0, plain: false, served: true, marks: { line: '', box: 'good', away: 'fair', exit: 'fair' }, cost: { line: 0, box: 0 }, way: 0, helped: false, parts: [4, 4, 3.11] };
    const of = (had: number | null, plain: boolean): string => {
      const text = card(T, 'spa', { visit: { ...visit, plain }, had, parts: [3.9, 4, 3], times: drillTimes('spa', false), flawless: perfectVisit('spa', false), medal: null, won: null }, () => {}, () => {}, () => {}).querySelector('.gp-facts')?.textContent ?? '';
      return text.slice(text.indexOf(T.yourBest));
    };
    expect(of(null, true)).toContain('11.11 s');
    expect(of(22.22, true)).toContain('11.11 s');
    expect(of(22.22, false)).toContain('22.22 s');
    expect(of(null, false)).not.toContain(T.yourBest);
    // Nor is a best of the parts made with one that did not count.
    expect(of(11.2, true)).toContain(T.bestParts);
    expect(of(22.22, false)).not.toContain(T.bestParts);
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
      // Just the two of them, so that nobody else is in the lane to crawl behind.
      const all = entriesOf(newCareer());
      const s = createSession(lay('monza'), { mode: 'race', laps: 3, entries: all.filter(e => e.team === all.find(q => q.player)!.team), difficulty: 'pro', seed: 7919, toll: 'tyres', autoBrake: true });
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
    // And in none of the parts it is made of.
    expect(kept.parts[0] - clear.parts[0]).toBeLessThan(4);
    expect(Math.abs(kept.parts[1] - clear.parts[1])).toBeLessThan(0.5);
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
      let [seen, since, shown, ends] = [0, 0, 0, 0];
      for (let k = 0; k < 60 * 900 && !me.finished; k++) {
        if (s.phase === 'live' && me.lap === (laps === 3 ? 0 : 2) && !me.pit && !me.stops && me.place.s > s.track.length * 0.55) me.boxing = true;
        tickSession(s, bot(s), 1 / 60);
        if (k % 12) continue;
        const o = see(s);
        const busy = s.cars.filter(c => c.pit).length + 100 * s.cars.reduce((n, c) => n + c.stops, 0);
        if (busy !== seen) [seen, since] = [busy, s.time];
        if (o) [shown, ends] = o.turn === 'end' ? [shown, ends || s.time] : [s.time, ends];
        if (!o || o.turn === 'end') continue;
        // Nobody behind the player has anything to say in it.
        expect(ends).toBe(0);
        told++;
        expect(o.from).toBeLessThanOrEqual(o.to);
        const now = o.from + o.to;
        const turn = mid ? Math.sign(now - mid) : 0;
        if (turn && way && turn !== way) back++;
        way = turn || way;
        mid = now;
      }
      expect(told).toBeGreaterThan(20);
      // Over with the last of the stops at the latest, and never still there on the last lap.
      expect(shown, `${id} ${seed}`).toBeLessThan(since + 3);
      expect(shown, `${id} ${seed}`).toBeLessThan(me.finished - me.lastLap + 3);
      expect(back, `${id} ${seed}`).toBeLessThanOrEqual(2);
    }
  });
});
