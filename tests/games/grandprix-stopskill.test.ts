/** What there is to be good at in a pit stop: when the brake goes down, the line where the limit begins, and the one where it ends. */
import { describe, expect, it } from 'vitest';
import { approach, callPit, calls, createSession, fineFor, gainFor, landing, lineUp, MARKS, nextLap, putOnTrack, tickSession, type RaceEvent, type Session } from '../../src/games/grandprix/race';
import { effectsOf } from '../../src/games/grandprix/damage';
import { fromLine, goresOf, laneOf, lanePath, PIT_LIMIT, pitSide } from '../../src/games/grandprix/pits';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { buildTrack, DS, type Track } from '../../src/games/grandprix/track';
import type { DriveInput } from '../../src/games/grandprix/car';
import { seededRng } from '../../src/games/engine/math';
import { SEASON, type CircuitId } from '../../src/games/grandprix/circuits';
import { TEAM_IDS, TEAMS } from '../../src/games/grandprix/teams';
import { lineDriver } from './grandprix-policies';

const DT = 1 / 120;
const FLAT: DriveInput = { steer: 0, throttle: 1, brake: 0, boost: false };
const HARD: DriveInput = { steer: 0, throttle: 0, brake: 1, boost: false };
const FLAT_FEET = { throttle: 1, brake: 0 };
const NONE: DriveInput = { steer: 0, throttle: 0, brake: 0, boost: false };
const laid = new Map<string, Track>();
const track = (id: CircuitId, wet = false): Track => laid.get(id + wet) ?? laid.set(id + wet, buildTrack(id, wet)).get(id + wet)!;
/** On the road, `before` metres short of the slip road, called in on a worn set. */
const coming = (t: Track, o: { help?: boolean; thumbs?: boolean; laps?: number; lap?: number; before?: number; v?: number } = {}): Session => {
  const s = createSession(t, { mode: 'race', laps: o.laps ?? 5, entries: entriesOf(newCareer()).filter(e => e.player), difficulty: 'rookie', seed: 5, toll: 'tyres', autoBrake: o.help });
  s.thumbs = Boolean(o.thumbs);
  s.phase = 'live';
  s.time = 60;
  const c = s.cars[0];
  const at = (laneOf(t).off - (o.before ?? 60) + 2 * t.length) % t.length;
  putOnTrack(t, c, at, t.line[Math.floor(at / DS)]);
  c.lap = o.lap ?? 1;
  c.dist = c.lap * t.length + at;
  c.vx = o.v ?? 45;
  c.gear = 5;
  c.health.tyres = 0.3;
  c.hurt = effectsOf(c.health);
  c.boxing = true;
  return s;
};
const u = (s: Session): number => fromLine(s.track, s.cars[s.player].place.s);
type Said = Extract<RaceEvent, { type: 'pit' }>;
/** The way in by the bot and the last of it by `feet`, until the crew say `until`. */
const drive = (s: Session, feet: (due: number, t: number) => DriveInput, until: 'stop' | 'go' = 'stop', limit = 60): Said | null => {
  const bot = lineDriver();
  for (let k = 0; k < limit / DT; k++) {
    const way = approach(s);
    const e = tickSession(s, way ? feet(way.due, k * DT) : s.cars[0].pit?.phase === 'stop' ? FLAT : bot(s), DT);
    const at = e.find((q): q is Said => q.type === 'pit' && q.phase === until);
    if (at) return at;
  }
  return null;
};
/** Sees the card light up `cue` seconds before the brake is due, and has a foot on it so much later. */
const reacts = (cue: number, after: number, hold = 9) => {
  let at = Infinity;
  return (due: number, t: number): DriveInput => {
    if (due <= cue) at = Math.min(at, t + after);
    return t >= at && t < at + hold ? HARD : FLAT;
  };
};

describe('the brake for the box', () => {
  it.each([['montmelo', false], ['montmelo', true], ['silverstone', true], ['kyalami', false]] as const)('stops ordinary people about where they meant to at %s, wet %s', (id, wet) => {
    const rng = seededRng(7);
    const normal = (): number => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
    const off = Array.from({ length: 40 }, () => {
      const s = coming(track(id, wet));
      expect(drive(s, reacts(0.3, Math.max(0.1, 0.28 + 0.09 * normal())))).not.toBeNull();
      return s.cars[0].pit!.off;
    });
    const mean = off.reduce((a, b) => a + b) / off.length;
    expect(Math.abs(mean)).toBeLessThan(0.15);
    const perfect = off.filter(d => Math.abs(d) <= MARKS.perfect).length;
    // Within reach and never a gift.
    expect(perfect).toBeGreaterThan(20);
    expect(perfect).toBeLessThan(39);
    expect(off.filter(d => Math.abs(d) <= MARKS.good).length).toBeGreaterThan(33);
  });

  it.each([false, true])('comes due once, and evenly, wet %s', wet => {
    const s = coming(track('montmelo', wet));
    let was = 9;
    let worst = 0;
    drive(s, due => {
      if (was < 1.4) worst = Math.max(worst, Math.abs(was - due - DT));
      was = due;
      return FLAT;
    });
    expect(worst).toBeLessThan(0.04);
    expect(was).toBeLessThan(-0.5);
  });

  it('goes by the moment, sooner being shorter and later longer, all the way', () => {
    let was = -Infinity;
    for (let e = 0.9; e >= -0.45; e -= 0.01) {
      const at = landing(e, false)!;
      expect(at).toBeGreaterThan(was);
      was = at;
    }
    expect([landing(1, false), landing(-0.5, false)]).toEqual([undefined, undefined]);
    expect(landing(0.9, false)).toBeGreaterThan(-MARKS.short);
  });

  it('gives whoever is on the marks seconds, more of them the nearer', () => {
    expect(gainFor(0)).toBeCloseTo(0.5);
    expect(gainFor(MARKS.perfect)).toBeCloseTo(0.2);
    expect(gainFor(MARKS.perfect + 0.01)).toBe(0);
    const best = coming(track('montmelo'));
    const good = coming(track('montmelo'));
    drive(best, reacts(0, 0), 'go');
    drive(good, reacts(0, 0.22), 'go');
    const [a, b] = [best.cars[0], good.cars[0]];
    expect(b.pit!.off).toBeGreaterThan(MARKS.perfect);
    expect(b.pit!.off).toBeLessThan(MARKS.good);
    expect(a.pit!.clock).toBeLessThan(b.pit!.clock! - 0.35);
    expect(a.quickest).toBe(a.pit!.clock);
    expect(b.quickest).toBeCloseTo(4.4, 1);
  });

  it.each([['help', { help: true }], ['thumbs', { thumbs: true }]] as const)('with %s wants one tap, and is no worse without it', (_, o) => {
    const none = coming(track('montmelo'), o);
    drive(none, () => FLAT, 'go');
    expect(Math.abs(none.cars[0].pit!.off)).toBeLessThan(MARKS.good);
    expect([none.cars[0].pit!.given, none.cars[0].pit!.gain]).toEqual([true, 0]);
    const tap = coming(track('montmelo'), o);
    drive(tap, reacts(0.3, 0.28, 0.1), 'go');
    expect(Math.abs(tap.cars[0].pit!.off)).toBeLessThan(MARKS.perfect);
    expect(tap.cars[0].pit!.given).toBeFalsy();
    expect(tap.cars[0].quickest).toBeLessThan(none.cars[0].quickest - 0.3);
    const wild = coming(track('montmelo'), o);
    drive(wild, reacts(1.2, 0, 0.1), 'go');
    expect(Math.abs(wild.cars[0].pit!.off)).toBeLessThan(MARKS.good);
  });
});

describe('somebody parked in the lane', () => {
  it.each([0.02, 0.5, 0.98])('is driven to their crew and served, with luck at %d', luck => {
    const s = coming(track('montmelo'));
    s.aim = () => luck;
    const c = s.cars[0];
    const bot = lineDriver();
    let served = false;
    for (let k = 0; k < 60 / DT && c.pit?.phase !== 'out'; k++) {
      const parked = c.pit?.phase === 'in' && u(s) > laneOf(s.track).lane + 20;
      for (const e of tickSession(s, parked ? { ...NONE, brake: (c.pit!.idle ?? 0) > 0.5 ? 0 : 1 } : bot(s), DT)) if (e.type === 'pit' && e.phase === 'stop') served = true;
    }
    expect(served).toBe(true);
    expect([c.pit!.given, c.pit!.gain]).toEqual([true, 0]);
  });
});

describe('a call that comes too late', () => {
  const past = (s: Session): number => goresOf(s.track).in.nose + 3 - u(s);
  /** Straight on past the way in. */
  const by = (s: Session): RaceEvent[] => {
    const all: RaceEvent[] = [];
    for (let k = 0; k < 30 / DT && past(s) > 0 && past(s) < 800; k++) {
      const c = s.cars[0];
      c.place.d = 0;
      putOnTrack(s.track, c, c.place.s, 0);
      c.vx = 45;
      all.push(...tickSession(s, FLAT, DT));
    }
    return all;
  };
  it('is kept for the next lap, and said once', () => {
    const s = coming(track('silverstone'));
    expect(by(s).filter(e => e.type === 'missedPit')).toEqual([{ type: 'missedPit', again: true }]);
    expect(s.cars[0].boxing).toBe(true);
    expect(nextLap(s)).toBe(true);
    // And the button still takes it back.
    expect(callPit(s)).toBe(false);
  });
  it('is one for the next lap from the start, where there is no getting over any more', () => {
    const s = coming(track('silverstone'));
    s.cars[0].boxing = false;
    const at = (goresOf(s.track).in.tip - 12 + s.track.length) % s.track.length;
    putOnTrack(s.track, s.cars[0], at, 0);
    s.cars[0].vx = 60;
    expect(callPit(s)).toBe(true);
    expect(nextLap(s)).toBe(true);
    s.cars[0].lap++;
    expect(nextLap(s)).toBe(false);
  });
  it('is too late for good when there is no lap left to stop on', () => {
    const s = coming(track('silverstone'), { laps: 3, lap: 1 });
    expect(by(s).filter(e => e.type === 'missedPit')).toEqual([{ type: 'missedPit', again: false }]);
    expect(s.cars[0].boxing).toBe(false);
  });
});

describe('the lines of the limit', () => {
  /** From the slip road to well past the first line: seconds that takes, and what was said. */
  const over = (feet: (s: Session) => DriveInput): { took: number; cost: number; v: number } => {
    const s = coming(track('silverstone'));
    const bot = lineDriver();
    const L = laneOf(s.track);
    let [took, cost, v] = [0, 0, 0];
    for (let k = 0; k < 30 / DT && !(u(s) > L.in + 70 && u(s) < 0); k++) {
      const c = s.cars[0];
      const free = c.pit && u(s) > L.lane - 10;
      for (const e of tickSession(s, free ? { ...bot(s), ...FLAT_FEET, ...feet(s) } : bot(s), DT)) if (e.type === 'speeding') cost = e.cost;
      if (c.pit && !v && u(s) >= L.in) v = c.vx;
      took += DT;
    }
    return { took, cost, v };
  };
  it('cost whoever leaves it to the limiter', () => {
    let down = false;
    const well = over(s => {
      const way = lineUp(s);
      down = Boolean(way) && (down || way!.due <= 0);
      return down ? { ...HARD, steer: lineDriver()(s).steer } : ({} as DriveInput);
    });
    const never = over(() => ({}) as DriveInput);
    expect(well.cost).toBe(0);
    expect(well.v).toBeGreaterThan(PIT_LIMIT - 4);
    expect(never.cost).toBeCloseTo(fineFor(never.v - PIT_LIMIT), 1);
    expect(never.cost).toBeGreaterThan(0.2);
    // It has to be worth the braking.
    expect(never.took + never.cost - well.took).toBeGreaterThan(0.12);
    const s = coming(track('silverstone'));
    const feet = reacts(0, 0);
    expect(drive(s, (due, t) => {
      if (s.cars[0].pit) s.cars[0].pit.fine = 0.6;
      return feet(due, t);
    }, 'go')).not.toBeNull();
    expect(s.cars[0].pit!.clock).toBeCloseTo(4.4 + 0.6 - s.cars[0].pit!.gain!, 1);
  });
  it.each(SEASON.filter(id => laneOf(track(id)).in - laneOf(track(id)).lane >= 60))('are best braked for at %s when the card says so, and a hair later costs a hair', id => {
    /** From the slip road until the crew are at work, with the foot that late on the brake: what the way in takes. */
    const took = (late: number): number => {
      const s = coming(track(id));
      const bot = lineDriver();
      const L = laneOf(s.track);
      let [t, since] = [0, 0];
      for (; t < 40 && !(s.cars[0].pit && u(s) >= L.in + 90 && u(s) < 0); t += DT) {
        const way = lineUp(s);
        if (way && (way.due <= Math.max(0, -late) || since)) since += DT;
        const down = since > Math.max(0, late);
        tickSession(s, s.cars[0].pit ? { ...bot(s), ...(way && down ? HARD : FLAT), steer: bot(s).steer } : bot(s), DT);
      }
      return t + (s.cars[0].pit!.fine ?? 0);
    };
    const all = [-0.3, -0.2, -0.1, 0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6].map(took);
    expect(Math.min(...all), all.map(q => q.toFixed(2)).join(' ')).toBeGreaterThan(all[3] - 0.04);
    for (let k = 4; k < all.length; k++) expect(Math.abs(all[k] - all[k - 1]), all.map(q => q.toFixed(2)).join(' ')).toBeLessThan(k > 9 ? 0.25 : 0.17);
    expect(all.at(-1)! - all[3]).toBeGreaterThan(0.3);
    expect([fineFor(1), fineFor(40)]).toEqual([0, 0.9]);
  });
  it('are not shouted about at somebody who is braking for them in dabs', () => {
    let [n, flips, was, lit] = [0, 0, false, 0];
    over(s => {
      const way = lineUp(s);
      const now = Boolean(way) && calls(s, way);
      if (now && !was) flips++;
      if (now) lit++;
      was = now;
      const near = way && way.due < 0.5;
      return near ? { ...(n++ % 20 < 12 ? HARD : FLAT), steer: lineDriver()(s).steer } : ({} as DriveInput);
    });
    expect(n).toBeGreaterThan(40);
    expect([flips, lit]).toEqual([0, 0]);
    // To somebody who does nothing it is said, and once.
    [flips, was] = [0, false];
    over(s => {
      const way = lineUp(s);
      const now = Boolean(way) && calls(s, way);
      if (now && !was) flips++;
      was = now;
      return {} as DriveInput;
    });
    expect(flips).toBe(1);
  });
  it('give a shove to a boost right at the second one, and only there', () => {
    const away = (late: number): boolean => {
      const s = coming(track('silverstone'));
      const c = s.cars[0];
      const L = laneOf(s.track);
      const at = (L.out - 40 + s.track.length) % s.track.length;
      putOnTrack(s.track, c, at, pitSide(s.track) * lanePath(s.track, L.out - 40));
      c.vx = PIT_LIMIT;
      c.boxing = false;
      c.pit = { phase: 'out', left: 0, total: 4.4, jobs: [], off: 0, late: 0, held: false };
      const bot = lineDriver();
      for (let k = 0; k < 5 / DT; k++) if (tickSession(s, { ...bot(s), throttle: 1, brake: 0, boost: u(s) > L.out + late * PIT_LIMIT }, DT).some(e => e.type === 'away' && e.well)) return true;
      return false;
    };
    expect([away(-0.5), away(-0.1), away(0.1), away(0.5)]).toEqual([false, true, true, false]);
  });
});

describe('what nobody asked for', () => {
  it.each(SEASON)('is no fine at %s for a line that was never called', id => {
    for (const wet of [false, true]) {
      const s = coming(buildTrack(id, wet), { before: 250, v: 30 });
      const bot = lineDriver();
      let asked = false;
      for (let k = 0; k < 40 / DT && u(s) < laneOf(s.track).in + 15; k++) {
        asked ||= lineUp(s) !== null;
        const way = bot(s);
        const e = tickSession(s, s.cars[0].pit && u(s) > laneOf(s.track).lane - (wet ? 20 : 50) ? { ...way, throttle: 1, brake: 0 } : way, DT);
        if (e.some(q => q.type === 'speeding')) expect(asked, `wet ${wet}`).toBe(true);
      }
      expect(s.cars[0].pit?.fine, `wet ${wet}`).toBeDefined();
    }
  });

  it('is no praise for a stop the car makes by itself after the flag', () => {
    const t = track('montmelo');
    const mine = entriesOf(newCareer()).filter(e => e.player);
    mine[0].team = TEAM_IDS.find(q => TEAMS[q].rank === 4)!;
    const s = createSession(t, { mode: 'race', laps: 2, entries: mine, difficulty: 'rookie', seed: 5, toll: 'tyres' });
    s.phase = 'live';
    const bot = lineDriver();
    let gone: Said | undefined;
    for (let k = 0; k < 400 / DT && !gone; k++) {
      s.cars[0].boxing ||= s.cars[0].lap === 1 && !s.cars[0].pit;
      gone = tickSession(s, bot(s), DT).find((q): q is Said => q.type === 'pit' && q.phase === 'go');
    }
    expect(gone).toBeDefined();
    expect(s.cars[0].finished).toBeGreaterThan(0);
    expect(s.cars[0].pit).toMatchObject({ given: true, gain: 0 });
  });
});
