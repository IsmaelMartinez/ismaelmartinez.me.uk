import { describe, expect, it } from 'vitest';
import { CIRCUITS, SEASON, type CircuitId } from '../../src/games/grandprix/circuits';
import { buildTrack, CAR_HALF, type Track } from '../../src/games/grandprix/track';
import { behindWinner, classification, createSession, putOnTrack, tickSession, POINTS, type Entry, type RaceEvent, type Session } from '../../src/games/grandprix/race';
import { circuitOf, entriesOf, newCareer, nextSeason, parseCareer, recordRound, rivalChoices, seasonOver, standings, RIVAL_TARGET } from '../../src/games/grandprix/season';
import { DRIVERS, PLAYER, TEAMS } from '../../src/games/grandprix/teams';
import { composeInput, padSteer, shape, type Touch } from '../../src/games/grandprix/input';
import { engineLoop } from '../../src/games/grandprix/sound';
import { medalFor, medalTimes, TRIAL_TEAM } from '../../src/games/grandprix/medals';
import { STRINGS } from '../../src/games/grandprix/strings';
import { clocked } from '../../src/games/grandprix/pace';
import { lineDriver } from './grandprix-policies';

const DT = 1 / 120;
const built = new Map<CircuitId, Track>();
const track = (id: CircuitId): Track => {
  if (!built.has(id)) built.set(id, buildTrack(id));
  return built.get(id)!;
};
const alone: Entry[] = [{ driver: PLAYER, team: TRIAL_TEAM, player: true }];

/** Plays to the flag with a scripted driver. The guard is ten minutes of driving, whatever is under test. */
function play(s: Session, drive = lineDriver(0.95, true)): { events: RaceEvent[]; ticks: number } {
  const events: RaceEvent[] = [];
  let ticks = 0;
  while (s.phase !== 'done' && ticks < 72000) {
    events.push(...tickSession(s, drive(s), DT));
    ticks++;
  }
  return { events, ticks };
}

/** Metres a lap was in 1992. */
const RACED: Record<CircuitId, number> = {
  kyalami: 4261, mexico: 4421, interlagos: 4325, montmelo: 4747, imola: 5040, monaco: 3328, montreal: 4430, magnycours: 4250,
  silverstone: 5226, hockenheim: 6815, hungaroring: 3968, spa: 6974, monza: 5800, estoril: 4350, suzuka: 5859, adelaide: 3780
};

describe('the circuits', () => {
  it('has the hairpin at Monaco that smoothing once swallowed whole', () => {
    expect(1 / Math.max(...Array.from(track('monaco').k, Math.abs))).toBeLessThan(11);
  });


  it('makes a season of sixteen different ones', () => {
    expect(SEASON).toHaveLength(16);
    expect(new Set(SEASON).size).toBe(16);
  });

  it.each(SEASON.map(id => [id]))('%s is a closed road with room for a car, and a keyboard can lap it', id => {
    const t = track(id);
    // Every corner it had that year, and so the length.
    expect(Math.abs(t.length / RACED[id] - 1)).toBeLessThan(0.03);
    for (let i = 0; i < t.n; i++) {
      const j = (i + 1) % t.n;
      expect(Math.hypot(t.x[j] - t.x[i], t.z[j] - t.z[i])).toBeLessThan(3);
      expect(Math.min(t.wallL[i], t.wallR[i])).toBeGreaterThan(t.half);
      expect(Math.abs(t.line[i])).toBeLessThanOrEqual(t.half - CAR_HALF + 0.3);
    }
    const s = createSession(t, { mode: 'quali', laps: 1, entries: alone, difficulty: 'rookie', seed: 1 });
    const { events } = play(s);
    expect(s.phase).toBe('done');
    const lap = events.find(e => e.type === 'lap');
    expect(lap).toMatchObject({ best: true });
    // The medals are in reach: a careful driver on arrow keys takes at least bronze.
    expect(medalFor(medalTimes(t), s.cars[0].bestLap)).not.toBeNull();
    expect(events.filter(e => e.type === 'reset')).toEqual([]);
  });
});

describe('a race', () => {
  const run = (seed: number, pace: number): { s: Session; events: RaceEvent[]; place: number } => {
    const field = entriesOf(newCareer());
    const s = createSession(track('interlagos'), { mode: 'race', laps: 2, entries: field, difficulty: 'rookie', seed });
    const { events } = play(s, lineDriver(pace, false));
    return { s, events, place: s.cars[s.player].position };
  };

  it('runs from five lights to the flag, and driving well moves the player up from the back', () => {
    const { s, events, place } = run(3, 0.97);
    expect(events.filter(e => e.type === 'light')).toHaveLength(5);
    expect(events.filter(e => e.type === 'go')).toHaveLength(1);
    expect(s.phase).toBe('done');
    expect(place).toBeLessThanOrEqual(6);
    expect(events.filter(e => e.type === 'pass' && e.gained).length).toBeGreaterThanOrEqual(10);
    const order = classification(s);
    expect(new Set(order).size).toBe(16);
    expect(order[place - 1]).toBe(s.player);
  });

  it('is lost by driving slowly, so the place is earned', () => {
    expect(run(3, 0.7).place).toBeGreaterThan(run(3, 0.97).place + 5);
  });

  it('plays out the same for the same seed', () => {
    const a = run(11, 0.95);
    const b = run(11, 0.95);
    expect(a.s.time).toBe(b.s.time);
    expect(classification(a.s)).toEqual(classification(b.s));
  });

  it('places everyone by the distance raced, whoever passes the flag first', () => {
    const t = track('monza');
    const s = createSession(t, { mode: 'race', laps: 3, entries: entriesOf(newCareer()).slice(-5), difficulty: 'rookie', seed: 4 });
    s.phase = 'live';
    s.time = 400;
    const [winner, second, lappedA, lappedB, lateRival] = [0, 1, 2, 3, 4].map(k => (k === 0 ? (s.player + 1) % 5 : k === 1 ? s.player : (s.player + k) % 5));
    const put = (k: number, lap: number, share: number): void => {
      const c = s.cars[k];
      putOnTrack(t, c, share * t.length, (k - 2) * 2);
      c.lap = lap;
      c.dist = (lap + share) * t.length;
      c.vx = 60;
      c.lapStart = 300;
    };
    // The winner is home. Two cars a lap down reach the line before the player does; another still has more of the race done than they have.
    put(winner, 2, 0.9999);
    put(second, 2, 0.985);
    put(lappedA, 1, 0.998);
    put(lappedB, 1, 0.996);
    put(lateRival, 2, 0.5);
    const events: RaceEvent[] = [];
    for (let k = 0; k < 2400 && !s.cars[s.player].finished; k++) events.push(...tickSession(s, { steer: 0, throttle: 1, brake: 0, boost: false }, DT));
    const flags = events.filter(e => e.type === 'finish');
    expect(flags.map(e => e.car)).toEqual([winner, lappedA, lappedB, second]);
    expect(flags.at(-1)).toMatchObject({ car: s.player, position: 2 });
    expect(classification(s)).toEqual([winner, second, lateRival, lappedA, lappedB]);
  });

  it('shows the flag to whoever follows the winner over the line in the same step, and not to whoever led them', () => {
    const t = track('monza');
    const s = createSession(t, { mode: 'race', laps: 3, entries: entriesOf(newCareer()).slice(-4), difficulty: 'rookie', seed: 4 });
    s.phase = 'live';
    s.time = 400;
    // Metres short of the line, for a step that covers about one.
    const put = (k: number, lap: number, short: number): void => {
      const c = s.cars[k];
      putOnTrack(t, c, t.length - short, (k - 1.5) * 3);
      c.lap = lap;
      c.dist = (lap + 1) * t.length - short;
      c.vx = 60;
      c.lapStart = 300;
    };
    put(0, 1, 0.3);
    put(3, 2, 0.2);
    put(1, 1, 0.1);
    put(2, 1, 900);
    const events = tickSession(s, { steer: 0, throttle: 1, brake: 0, boost: false }, 1 / 60);
    expect(events.filter(e => e.type === 'lap').map(e => e.car)).toEqual([1, 3, 0]);
    expect(events.filter(e => e.type === 'finish').map(e => e.car)).toEqual([3, 0]);
  });

  it('gives the gap to the winner in laps to the lapped and in seconds to the rest', () => {
    const t = track('monza');
    const s = createSession(t, { mode: 'race', laps: 3, entries: entriesOf(newCareer()).slice(-5), difficulty: 'rookie', seed: 4 });
    s.time = 310;
    const put = (k: number, position: number, lap: number, on: number, finished = 0): void => {
      Object.assign(s.cars[k], { position, lap, dist: lap * t.length + on, finished, vx: 50 });
    };
    // The winner has been slowing down for ten seconds and most of a kilometre.
    put(0, 1, 3, 800, 300);
    put(1, 2, 3, 300, 304);
    put(2, 3, 2, t.length - 500);
    put(3, 4, 2, 100, 301);
    put(4, 5, 1, 900);
    expect(behindWinner(s, 0)).toEqual({ laps: 0, seconds: 0 });
    expect(behindWinner(s, 1)).toEqual({ laps: 0, seconds: 4 });
    // Ten seconds after the flag and five hundred metres still to go, for which it is given what the field takes, whatever its own speed is just then.
    expect(behindWinner(s, 2).laps).toBe(0);
    expect(behindWinner(s, 2).seconds).toBeCloseTo(10 + clocked(s.clock, t.length, 3 * t.length) - clocked(s.clock, t.length, 3 * t.length - 500), 6);
    expect(behindWinner(s, 2).seconds).toBeGreaterThan(14);
    expect(behindWinner(s, 3)).toEqual({ laps: 1, seconds: 0 });
    expect(behindWinner(s, 4)).toEqual({ laps: 1, seconds: 0 });
  });

  it('goes nowhere for a player who does not touch the controls', () => {
    const s = createSession(track('monza'), { mode: 'race', laps: 1, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 2 });
    for (let k = 0; k < 60 * 120; k++) tickSession(s, { steer: 0, throttle: 0, brake: 0, boost: false }, DT);
    expect(s.cars[s.player].position).toBe(16);
    expect(s.cars[s.player].lap).toBeLessThan(1);
  });

  it('drives itself as a demo', () => {
    const s = createSession(track('monza'), { mode: 'race', laps: 9, entries: entriesOf(newCareer()), difficulty: 'pro', seed: 2, demo: true });
    s.phase = 'live';
    for (let k = 0; k < 40 * 120; k++) tickSession(s, { steer: 0, throttle: 0, brake: 0, boost: false }, DT);
    expect(s.cars[s.player].dist).toBeGreaterThan(1200);
  });
});

describe('the season', () => {
  const finish = (first: string[], c = newCareer()): string[] => [...first, ...Object.keys(c.seats).filter(id => !first.includes(id))];

  it('seats sixteen drivers two to a team, the player in the slowest car', () => {
    const c = newCareer();
    const seats = Object.values(c.seats);
    expect(seats).toHaveLength(16);
    for (const team of Object.keys(TEAMS)) expect(seats.filter(s => s === team)).toHaveLength(2);
    expect(TEAMS[c.seats.you].rank).toBe(8);
  });

  it('pays the first six', () => {
    const c = newCareer();
    const order = finish(['you']);
    recordRound(c, order);
    expect(order.slice(0, 7).map(id => c.points[id] ?? 0)).toEqual([...POINTS, 0]);
    expect(standings(c)[0]).toMatchObject({ id: 'you', points: 10, wins: 1 });
  });

  it("hands over the rival's car after the duel is won, and only then", () => {
    const c = newCareer();
    c.rival = rivalChoices(c)[0];
    const [rival, theirs, mine] = [c.rival, c.seats[c.rival], c.seats.you];
    for (let k = 1; k < RIVAL_TARGET; k++) expect(recordRound(c, finish(['you', rival], c)).seat).toBeNull();
    expect(recordRound(c, finish(['you', rival], c))).toMatchObject({ duel: 'won', seat: { up: true, to: theirs } });
    expect([c.seats.you, c.seats[rival], c.rival, c.duel]).toEqual([theirs, mine, null, 0]);
  });

  it('moves a beaten player down a team', () => {
    const c = newCareer();
    const out = Object.keys(c.seats).find(id => c.seats[id] === 'verdant')!;
    [c.seats.you, c.seats[out]] = ['verdant', c.seats.you];
    c.rival = rivalChoices(c)[0];
    const rival = c.rival;
    for (let k = 0; k < RIVAL_TARGET; k++) recordRound(c, finish([rival, 'you'], c));
    expect(c.seats.you).toBe('tyrone');
  });

  it('can be played from the back row to the title, and starts again with the seat kept', () => {
    let c = newCareer();
    while (!seasonOver(c)) {
      expect(CIRCUITS[circuitOf(c)]).toBeDefined();
      c.rival ??= rivalChoices(c)[0];
      recordRound(c, finish(['you'], c));
      c = parseCareer(JSON.stringify(c))!;
      expect(new Set(Object.keys(c.seats)).size).toBe(16);
    }
    expect(c.round).toBe(16);
    expect(TEAMS[c.seats.you].rank).toBe(1);
    const next = nextSeason(c);
    expect(next).toMatchObject({ round: 0, titles: 1, points: {} });
    expect(next.seats.you).toBe(c.seats.you);
  });

  it('refuses a save it cannot trust', () => {
    const good = newCareer();
    expect(parseCareer(JSON.stringify(good))).toEqual(good);
    expect(parseCareer(null)).toBeNull();
    expect(parseCareer('{"version":1')).toBeNull();
    expect(parseCareer(JSON.stringify({ ...good, round: 17 }))).toBeNull();
    expect(parseCareer(JSON.stringify({ ...good, seats: { you: 'albion' } }))).toBeNull();
    expect(parseCareer(JSON.stringify({ ...good, rival: 'nobody' }))).toBeNull();
    expect(parseCareer(JSON.stringify({ ...good, points: null }))).toBeNull();
    expect(parseCareer(JSON.stringify({ ...good, wins: null }))).toBeNull();
  });

  it('gives every driver their own name, number and code', () => {
    const all = [PLAYER, ...DRIVERS];
    for (const key of ['id', 'name', 'short', 'number'] as const) expect(new Set(all.map(d => d[key])).size, key).toBe(all.length);
  });
});

describe('time attack', () => {
  const twoLaps = (mode: 'trial' | 'quali', cut: boolean): { s: Session; laps: Extract<RaceEvent, { type: 'lap' }>[] } => {
    const s = createSession(track(SEASON[0]), { mode, laps: 99, entries: alone, difficulty: 'rookie', seed: 1 });
    const drive = lineDriver(0.95, true);
    const laps: Extract<RaceEvent, { type: 'lap' }>[] = [];
    let away = false;
    for (let k = 0; k < 72000 && laps.length < (mode === 'trial' ? 2 : 1); k++) {
      const me = s.cars[s.player];
      if (cut && !away && me.lap === 0 && me.dist > 600) {
        // Off beyond the kerb with the wheel held over, then the ordinary driver brings it back.
        const hard = { steer: 1, throttle: 1, brake: 0, boost: false };
        for (let n = 0; n < 1200 && s.cleanLap; n++) tickSession(s, hard, DT);
        away = !s.cleanLap;
      }
      for (const e of tickSession(s, drive(s), DT)) if (e.type === 'lap') laps.push(e);
    }
    return { s, laps };
  };

  it('gives nothing for a lap that left the road, and starts afresh on the next', () => {
    const { s, laps } = twoLaps('trial', true);
    expect(laps.map(l => [l.clean, l.best])).toEqual([[false, false], [true, true]]);
    expect(s.cars[0].bestLap).toBe(laps[1].time);
    expect(s.bestTrace).not.toBeNull();
  });

  it('still gives a qualifier the only time they have', () => {
    const { s, laps } = twoLaps('quali', true);
    expect(s.cars[0].bestLap).toBe(laps[0].time);
  });
});

describe('the hands', () => {
  const idle: Touch = { steer: 0, gas: false, brake: false, boost: false, active: false, auto: false };
  it('reads arrows and letters alike, and lets the brake win', () => {
    expect(composeInput(new Set(['ArrowLeft', 'KeyW']), null, idle)).toEqual({ steer: -1, throttle: 1, brake: 0, boost: false });
    const both = composeInput(new Set(['KeyD', 'ArrowUp', 'ArrowDown', 'Space']), null, idle);
    expect(both).toMatchObject({ steer: 1, brake: 1, boost: true });
    expect(both.throttle).toBeLessThan(0.2);
  });
  it('ignores a loose stick and reaches full lock at the stop', () => {
    expect(shape(0.06)).toBe(0);
    expect(shape(1)).toBeCloseTo(1);
    expect(shape(-0.5)).toBeCloseTo(-shape(0.5));
    expect(composeInput(new Set(), { axes: [0.5], buttons: [0, 0, 0, 0, 0, 0, 0, 0.7] }, idle).throttle).toBe(0.7);
  });
  it('gives a thumb its own throttle, and none until it asks', () => {
    const on = { ...idle, active: true };
    expect(composeInput(new Set(), null, { ...on, steer: 1 })).toMatchObject({ steer: 1, throttle: 0, brake: 0 });
    expect(composeInput(new Set(), null, { ...on, gas: true })).toMatchObject({ throttle: 1, brake: 0 });
    const both = composeInput(new Set(), null, { ...on, gas: true, brake: true });
    expect(both.brake).toBe(1);
    expect(both.throttle).toBeLessThan(0.2);
  });
  it('holds the throttle for a thumb until it brakes, if asked to in the options', () => {
    const auto = { ...idle, active: true, auto: true };
    expect(composeInput(new Set(), null, auto)).toMatchObject({ throttle: 1, brake: 0 });
    expect(composeInput(new Set(), null, { ...auto, brake: true })).toMatchObject({ throttle: 0, brake: 1 });
    // The option is a touch one: hands on a keyboard are left alone.
    expect(composeInput(new Set(), null, { ...auto, active: false }).throttle).toBe(0);
  });
  it('reads a thumb on the steering pad: nothing in the middle, full lock well before the end', () => {
    expect(padSteer(0.05)).toBe(0);
    expect(padSteer(0.6)).toBe(1);
    expect(padSteer(-1)).toBe(-1);
    expect(padSteer(-0.3)).toBeCloseTo(-padSteer(0.3));
    expect(padSteer(0.3)).toBeGreaterThan(0.2);
    expect(padSteer(0.3)).toBeLessThan(0.7);
  });
});

describe('the engine note', () => {
  it.each([8, 10, 12])('%i cylinders: a full-level loop with no click at the seam', n => {
    const a = engineLoop(n, 44100, 3);
    let peak = 0;
    let step = 0;
    for (let i = 0; i < a.length; i++) {
      peak = Math.max(peak, Math.abs(a[i]));
      if (i) step = Math.max(step, Math.abs(a[i] - a[i - 1]));
    }
    expect(peak).toBeCloseTo(1, 5);
    expect(Math.abs(a[0] - a[a.length - 1])).toBeLessThanOrEqual(step);
  });
});

describe('the words', () => {
  it('fills the same blanks in every language', () => {
    const blanks = (s: string): string[] => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const lang of ['es', 'cat'] as const) {
      for (const [key, en] of Object.entries(STRINGS.en)) expect(blanks(STRINGS[lang][key as keyof typeof STRINGS.en]), `${lang}.${key}`).toEqual(blanks(en));
    }
  });
});
