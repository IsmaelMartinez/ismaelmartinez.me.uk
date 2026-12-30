/**
 * A referee for the pit stop: whole stops played through the pedals and the
 * wheel, by a driver of its own, and judged by what a player would see. It
 * knows how a stop is meant to go and not how it is made to.
 */
import { describe, it, expect, vi } from 'vitest';
import { buildTrack, DS, gapTo, wrap, type Track } from '../../src/games/grandprix/track';
import { callPit, createSession, putOnTrack, tickSession, type Entry, type RaceEvent, type Racer, type Session } from '../../src/games/grandprix/race';
import { jobs, newCondition, WHEELS, type Part } from '../../src/games/grandprix/damage';
import { workClock } from '../../src/games/grandprix/change';
import { boxAt, fromLine, laneOf, lanePace, lanePath, pitSide } from '../../src/games/grandprix/pits';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { TEAMS, TEAM_IDS, type TeamId } from '../../src/games/grandprix/teams';
import type { CircuitId } from '../../src/games/grandprix/circuits';
import type { DriveInput } from '../../src/games/grandprix/car';
import { clamp, seededRng } from '../../src/games/engine/math';

// Whole races on a machine that may be busy with something else.
vi.setConfig({ testTimeout: 60000 });

const DT = 1 / 120;
const tracks = new Map<string, Track>();
const track = (id: CircuitId, wet = false): Track => {
  const key = `${id}${wet}`;
  if (!tracks.has(key)) tracks.set(key, buildTrack(id, wet));
  return tracks.get(key)!;
};
/** Two pits on the right and two on the left, dry and in the rain. */
const PITS: [CircuitId, boolean][] = (['monaco', 'silverstone', 'kyalami', 'montreal'] as const).flatMap((id): [CircuitId, boolean][] => [[id, false], [id, true]]);
const NAMED = PITS.map(([id, wet]) => ({ id, wet, name: `${id}, ${wet ? 'wet' : 'dry'}` }));

const EVERYBODY = entriesOf(newCareer());
const mine = (team?: TeamId): Entry => ({ ...EVERYBODY.find(e => e.player)!, ...(team ? { team } : {}) });
const race = (t: Track, entries: Entry[], laps = 3, seed = 4, toll: 'tyres' | 'damage' = 'damage'): Session => {
  const s = createSession(t, { mode: 'race', laps, entries, difficulty: 'pro', seed, toll });
  s.phase = 'live';
  return s;
};
const at = (s: Session, c: Racer): number => fromLine(s.track, c.place.s);
/** Metres still to go to a car's own marks. */
const togo = (s: Session, c: Racer): number => boxAt(TEAMS[c.entry.team].rank) - at(s, c);
/** Sets a car down `u` metres from the line on its way round, at the end of a lap if that is before it. */
const setDown = (s: Session, c: Racer, u: number, v: number, lap = 0): void => {
  const t = s.track;
  putOnTrack(t, c, wrap(u, t.length), t.line[wrap(Math.round(u / DS), t.n)]);
  c.dist = (lap + (u < 0 ? 1 : 0)) * t.length + u;
  c.lap = lap;
  c.vx = v;
  c.gear = 3;
};
/** The player alone on the way to the pits, called in. */
const arriving = (id: CircuitId, wet = false, o: { team?: TeamId; others?: Entry[]; laps?: number; lap?: number } = {}): Session => {
  const s = race(track(id, wet), [mine(o.team), ...(o.others ?? [])], o.laps);
  s.time = 60;
  setDown(s, s.cars[0], laneOf(s.track).off - 140, 38, o.lap);
  callPit(s);
  return s;
};

type Pedals = { throttle: number; brake: number };
/** What the feet do near the box, given the metres to go. */
type Feet = (togo: number, c: Racer) => Pedals;
const FLAT: Pedals = { throttle: 1, brake: 0 };
const OFF: Pedals = { throttle: 0, brake: 0 };
const HARD: Pedals = { throttle: 0, brake: 1 };

/** On the brake at so many metres to go and not off it again. */
const brakesAt = (metres: number): Feet => {
  let down = false;
  return left => ((down ||= left <= metres) ? HARD : FLAT);
};
/** Brakes when it has to and feels its way up to the marks, as anyone would the second time. */
const careful = (wet: boolean): Feet => (left, c) => {
  const pull = wet ? 7 : 10;
  if (c.vx > 0.05 && (c.vx * c.vx) / (2 * pull) + c.vx * 0.05 > left - 0.05) return HARD;
  return c.vx < 1 + left * 0.8 ? FLAT : OFF;
};

/** Keys and no more: steers for a point on its way, and the pedals are all or nothing. */
function hands(s: Session, feet: Feet, from = 34): DriveInput {
  const t = s.track;
  const c = s.cars[s.player];
  const L = laneOf(t);
  const u = at(s, c);
  const near = togo(s, c);
  const inside = Boolean(c.pit) || (c.boxing && u > L.off - 45 && u < 0);
  const look = clamp(c.vx * 0.45, 7, 40);
  const i = wrap(c.place.i + Math.round(look / DS), t.n);
  const d = inside ? pitSide(t) * lanePath(t, clamp(u + look, L.off, L.on)) : t.line[i];
  const [x, z] = [t.x[i] - t.tz[i] * d - c.x, t.z[i] + t.tx[i] * d - c.z];
  const turn = Math.atan2(z, x) - c.a;
  const bend = (2 * Math.sin(turn)) / Math.hypot(x, z);
  const most = Math.min(1 / 7.5, (c.spec.grip + c.spec.downforce * c.vx * c.vx) / Math.max(1, c.vx * c.vx));
  const steer = clamp(bend / most / c.hurt.front, -1, 1);
  if (c.pit?.phase === 'stop') return { steer: 0, throttle: 0, brake: 0, boost: false };
  if (c.pit?.phase === 'in' && c.boxing && near < from) return { steer, ...feet(near, c), boost: false };
  const slow = t.def.wet ? 6 : 11;
  let brake = 0;
  for (let m = 2; m < 150; m += 4) {
    const v = Math.min(inside || (c.boxing && u < 0) ? lanePace(t, u + m) : 90, c.pit ? 90 : c.profile[wrap(c.place.i + Math.round(m / DS), t.n)] * 0.85);
    if (c.vx > v && c.vx * c.vx - v * v > 2 * slow * m) brake = 1;
  }
  // Not into the back of anybody, out on the road where nothing else sees to that.
  for (const o of s.cars) {
    const gap = gapTo(c.place.s, o.place.s, t.length);
    if (o !== c && gap > 0 && gap < 40 && Math.abs(o.place.d - c.place.d) < 2.6 && c.vx > o.vx + Math.max(-2, (gap - 9) * 0.7)) brake = 1;
  }
  return { steer, throttle: brake ? 0 : 1, brake, boost: false };
}

interface Seen {
  events: RaceEvent[];
  /** Seconds it took, or null if the runaway guard was what ended it. */
  took: number | null;
}
/** Drives until `over`, or for a number of seconds that nothing in the race knows about. */
function play(s: Session, input: (s: Session) => DriveInput, over: (e: RaceEvent[]) => boolean, limit = 120, watch?: (e: RaceEvent[]) => void): Seen {
  const events: RaceEvent[] = [];
  for (let k = 0; k < limit * 120; k++) {
    const e = tickSession(s, input(s), DT);
    events.push(...e);
    watch?.(e);
    if (over(e)) return { events, took: k * DT };
  }
  return { events, took: null };
}
const says = (e: RaceEvent[], phase: 'in' | 'stop' | 'go', car = 0): boolean => e.some(q => q.type === 'pit' && q.car === car && q.phase === phase);

interface Stop {
  /** Metres past the marks where the car stood, by the map. */
  rest: number;
  /** Seconds from standing still to being let go, and how many of them the board was down for traffic. */
  stood: number;
  held: number;
  /** The longest job there was to do when it stopped. */
  longest: number;
  /** Metres it was moved while it was worked on. */
  shifted: number;
  /** Metres the crew had pushed it by then, towards its marks, and the most it ever went away from them. */
  pushed: number;
  strayed: number;
  furthest: number;
  told: number;
}
/** One stop, from the slip road until the car is let go; null if it was never served. */
function stop(s: Session, feet: Feet, limit = 60): Stop | null {
  const c = s.cars[s.player];
  let r: Stop | null = null;
  let [x, z] = [0, 0];
  let furthest = -99;
  let done = false;
  play(s, q => hands(q, feet), () => done, limit, e => {
    if (c.pit?.phase === 'in' && c.boxing) furthest = Math.max(furthest, -togo(s, c));
    if (says(e, 'stop')) {
      r = { rest: -togo(s, c), stood: 0, held: 0, longest: Math.max(...jobs(c.health).map(j => j.seconds)), shifted: 0, pushed: 0, strayed: 0, furthest, told: c.pit!.off };
      [x, z] = [c.x, c.z];
    } else if (r) {
      r.stood += DT;
      if (c.pit?.held) r.held += DT;
      const by = Math.abs(r.rest) - Math.abs(togo(s, c));
      r.strayed = Math.max(r.strayed, r.pushed - by);
      r.pushed = Math.max(r.pushed, by);
      // Until the time is up that a car off its marks costs, nobody works on it; and for a moment longer, before any gun is on a nut, it may still be rolling the last of the way.
      if (r.stood < c.pit!.late + 0.27) [x, z] = [c.x, c.z];
      if (says(e, 'go')) done = true;
      else r.shifted = Math.max(r.shifted, Math.hypot(c.x - x, c.z - z));
    }
  });
  return done ? r : null;
}
/** Seconds a stop cost over its longest job. */
const lost = (r: Stop): number => r.stood - r.held - r.longest;
/** How far two cars are into one another, m: the shallowest way out, or nought when they are apart. */
function into(a: Racer, b: Racer): number {
  const [L, W] = [2.2, 1.02];
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  if (Math.abs(dx) + Math.abs(dz) > 7) return 0;
  const apart = Math.abs(Math.cos(a.a - b.a));
  const across = Math.abs(Math.sin(a.a - b.a));
  let least = Infinity;
  for (const o of [a, b]) {
    const [cos, sin] = [Math.cos(o.a), Math.sin(o.a)];
    least = Math.min(least, L + L * apart + W * across - Math.abs(dx * cos + dz * sin), W + W * apart + L * across - Math.abs(dz * cos - dx * sin));
  }
  return Math.max(0, least);
}
const pairs = (s: Session, each: (a: Racer, b: Racer, key: number) => void): void => {
  for (let j = 0; j < s.cars.length; j++) for (let k = j + 1; k < s.cars.length; k++) each(s.cars[j], s.cars[k], j * 100 + k);
};
/** The worst any two cars are into one another with both of them in the pits. */
const crowding = (s: Session): number => {
  let worst = 0;
  pairs(s, (a, b) => a.pit && b.pit && (worst = Math.max(worst, into(a, b))));
  return worst;
};
/**
 * How long one car is well inside another with only one of them in the pits, s: call `look` every tick and read `longest`. A knock is over in a moment, and driving through somebody is not.
 */
const through = (): { look: (s: Session) => void; longest: number; met: boolean } => {
  const run = new Map<number, number>();
  const seen = {
    longest: 0,
    met: false,
    look(s: Session): void {
      pairs(s, (a, b, key) => {
        if (Boolean(a.pit) === Boolean(b.pit)) return;
        if (Math.hypot(a.x - b.x, a.z - b.z) < 9) seen.met = true;
        const long = into(a, b) > 0.5 ? (run.get(key) ?? 0) + DT : 0;
        run.set(key, long);
        seen.longest = Math.max(seen.longest, long);
      });
    }
  };
  return seen;
};

/** Pedals out of a hat, a new pair every tenth of a second to a second and a bit, or for as long as `most`. */
const wild = (seed: number, most = 1.2): Feet => {
  const rng = seededRng(seed);
  let left = 0;
  let now = OFF;
  return () => {
    if ((left -= DT) <= 0) {
      left = 0.1 + rng() * (most - 0.1);
      now = [FLAT, FLAT, HARD, OFF, { throttle: 1, brake: 1 }, { throttle: rng(), brake: 0 }, { throttle: 0, brake: rng() }][Math.floor(rng() * 7)];
    }
    return now;
  };
};
/** What the crew lose getting to a car that is so far past its marks, or short of them, s; or gain, right on them. */
const owed = (off: number): number => 2.1 * clamp((Math.abs(off) - 0.8) / ((off > 0 ? 1.5 : 2.6) - 0.8), 0, 1) - (Math.abs(off) <= 0.35 ? 0.5 - (0.3 * Math.abs(off)) / 0.35 : 0);

describe('stopping at the marks', () => {
  it.each(['monaco', 'silverstone', 'kyalami', 'montreal'] as const)('is served where the car rests at %s, and pays for how far off that is', id => {
    const seen: Stop[] = [];
    // By turns at the last box and at the first, so that one is after the line and the other before it.
    for (const wet of [false, true]) (wet ? [1, 4, 6, 8, 12, 15] : [1, 5, 7, 8, 14, 17]).forEach((metres, k) => {
      const r = stop(arriving(id, wet, { team: TEAM_IDS[k % 2 ? 7 : 0] }), brakesAt(metres), 40);
      if (r) seen.push(r);
    });
    expect(seen.length).toBeGreaterThan(9);
    for (const r of seen) {
      expect(r.told).toBeCloseTo(r.rest, 1);
      expect(r.shifted).toBeLessThan(0.02);
      // One that is well off is pushed, only ever to its marks and never past them.
      expect(r.strayed).toBeLessThan(0.01);
      expect(r.pushed).toBeLessThanOrEqual(Math.abs(r.rest) + 0.01);
      if (owed(r.rest) > 1.1) expect(Math.abs(r.rest) - r.pushed, `${r.rest}`).toBeLessThan(0.4);
      if (Math.abs(r.rest) < 0.8) expect(r.pushed).toBeLessThan(0.01);
      expect(r.furthest).toBeLessThanOrEqual(1.51);
      expect(r.rest).toBeGreaterThan(-2.65);
      expect(r.held).toBe(0);
      if (Math.abs(r.rest) < 0.78) expect(lost(r)).toBeLessThan(0.03);
      expect(Math.abs(lost(r) - owed(r.told))).toBeLessThan(0.03);
    }
    // Perfect, merely good, too long and too short all have to have happened for that to mean anything.
    const some = (from: number, to: number): boolean => seen.some(r => r.rest >= from && r.rest <= to);
    expect([some(-0.3, 0.3), some(-0.8, -0.3) || some(0.3, 0.8), some(0.95, 1.5), some(-2.6, -0.95)]).toEqual([true, true, true, true]);
    for (const side of [1, -1]) {
      const worse = seen.filter(r => r.rest * side > 0).sort((a, b) => Math.abs(a.rest) - Math.abs(b.rest));
      worse.slice(1).forEach((r, k) => expect(lost(r)).toBeGreaterThan(lost(worse[k]) - 0.02));
    }
  });

  it.each(NAMED)('can be done on the marks by anyone who takes care at $name', ({ id, wet }) => {
    const r = stop(arriving(id, wet), careful(wet));
    expect(Math.abs(r!.rest)).toBeLessThan(0.3);
    expect(lost(r!)).toBeLessThan(0.03);
  });

  it('waits for a car that stopped far too short, and serves it once it has come on', () => {
    const s = arriving('silverstone');
    const c = s.cars[0];
    const early = brakesAt(26);
    play(s, q => hands(q, early), () => Boolean(c.pit) && togo(s, c) < 30 && c.vx < 0.05, 60);
    expect(togo(s, c)).toBeGreaterThan(2.7);
    expect(play(s, () => ({ steer: 0, throttle: 0, brake: 1, boost: false }), e => says(e, 'stop'), 3).took).toBeNull();
    expect(Math.abs(stop(s, careful(false))!.rest)).toBeLessThan(0.3);
  });

  it.each(NAMED)('never runs on into the crew at $name, and is served with the foot still down', ({ id, wet }) => {
    for (const team of [TEAM_IDS[0], TEAM_IDS[7]]) {
      const s = arriving(id, wet, { team });
      const c = s.cars[0];
      let furthest = -99;
      // Flat to the floor from the slip road on, and never off it.
      const r = play(s, q => hands(q, () => FLAT, 999), e => says(e, 'go'), 40, () => {
        if (c.pit?.phase === 'in') furthest = Math.max(furthest, -togo(s, c));
      });
      expect(furthest).toBeGreaterThan(0.8);
      expect(furthest).toBeLessThanOrEqual(1.51);
      expect(r.took).not.toBeNull();
    }
  });

  it('gets in and out again whatever the pedals do', () => {
    let served = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const [id, wet] = PITS[seed % PITS.length];
      const s = arriving(id, wet, { team: TEAM_IDS[seed % 8] });
      const c = s.cars[0];
      // Every third one is somebody who leaves a foot where it is for seconds on end.
      const feet = wild(seed, seed % 3 ? 1.2 : 5);
      let furthest = -99;
      let went = false;
      const r = play(s, q => {
        const h = hands(q, () => OFF, 999);
        return c.pit ? { ...h, ...feet(0, c) } : h;
      }, e => (went ||= says(e, 'go')) && !c.pit, 150, () => {
        if (c.pit?.phase === 'in' && c.boxing) furthest = Math.max(furthest, -togo(s, c));
      });
      expect(r.took, `seed ${seed}`).not.toBeNull();
      expect(furthest).toBeLessThanOrEqual(1.51);
      expect(c.health).toEqual(newCondition());
      if (went) served++;
    }
    expect(served).toBe(24);
  });
});

describe('the work', () => {
  /** A stop with these parts gone, watched all the way for anything mended early. */
  const mended = (gone: Part[], late = false): { stood: number; longest: number; clock: number[] } => {
    const s = arriving('kyalami', false);
    const c = s.cars[0];
    play(s, q => hands(q, careful(false)), () => Boolean(c.pit), 60);
    for (const p of gone) c.health.parts[p] = 0;
    c.health.tyres = 0.3;
    const was = structuredClone(c.health);
    const longest = Math.max(...jobs(was).map(j => j.seconds));
    let from = 0;
    const clock: number[] = [];
    const feet = late ? brakesAt(1) : careful(false);
    play(s, q => hands(q, feet), e => says(e, 'go'), 60, e => {
      if (says(e, 'stop')) from = s.time;
      if (says(e, 'go')) return;
      expect(c.health).toEqual(was);
      if (c.pit?.phase === 'stop') clock.push(workClock(c.pit));
    });
    expect(c.health).toEqual(newCondition());
    expect(from).toBeGreaterThan(0);
    return { stood: s.time - from, longest, clock };
  };

  it.each<Part[][]>([[[]], [['frontWing']], [['rearWing']], [['rl']], [['engine']], [['frontWing', 'fr']], [['frontWing', 'rearWing', 'fl', 'rr', 'engine']]])('takes as long as the longest job with %j gone, and mends it all at the end', gone => {
    const r = mended(gone);
    // And a little less, for a car right on its marks.
    expect(r.stood).toBeGreaterThan(r.longest - 0.51);
    expect(r.stood).toBeLessThan(r.longest - 0.19);
    // By a watch, and not by what the game says of itself: nobody is to sit there wondering whether anything is being done.
    const [least, most] = [[3.8, 5], [4.3, 7.5]][gone.length] ?? [4.8, 9.5];
    expect(r.stood).toBeGreaterThan(least);
    expect(r.stood).toBeLessThan(most);
    if (!gone.length) return;
    const tyres = mended([]).stood;
    expect(r.stood).toBeGreaterThan(tyres + 0.3);
    // Everybody works at once. One job may have to wait a moment for another to be out of its way, and never for all of it.
    const alone = gone.map(p => mended([p]).stood);
    expect(r.stood).toBeGreaterThan(Math.max(...alone) - 0.03);
    expect(r.stood).toBeLessThan(Math.max(...alone) + 2);
  });

  it('runs the crew by a clock that only goes forwards, and starts it when they get to the car', () => {
    const { clock, longest } = mended(['frontWing'], true);
    clock.slice(1).forEach((e, k) => expect(e).toBeGreaterThanOrEqual(clock[k]));
    expect(clock[0]).toBeLessThan(-0.5);
    expect(clock.at(-1)!).toBeCloseTo(longest, 1);
  });

  it.each(WHEELS)('gets a car in without its %s wheel, and sends it out with four', wheel => {
    for (const [id, wet] of [PITS[2], PITS[7]]) {
      const s = arriving(id, wet);
      const c = s.cars[0];
      c.health.parts[wheel] = 0;
      const r = stop(s, careful(wet));
      expect(r, id).not.toBeNull();
      expect(Math.abs(r!.rest)).toBeLessThan(0.8);
      expect(c.health).toEqual(newCondition());
      expect(play(s, q => hands(q, careful(wet)), () => !c.pit, 30).took).not.toBeNull();
      expect(c.vx).toBeGreaterThan(20);
    }
  });
});

describe('the board', () => {
  /** Whoever has a box so far back that they have been served and are well clear of it by the time they come past the first one. */
  const LAST = EVERYBODY.filter(e => !e.player && TEAMS[e.team].rank > 5);
  /** The player served at the box furthest on, and others coming by so many metres behind it as the work ends. */
  const letGo = (id: CircuitId, wet: boolean, behind: number[]): { held: number; worst: number; slowest: number; took: number | null } => {
    const s = arriving(id, wet, { team: TEAM_IDS[0], others: LAST.slice(0, behind.length) });
    const c = s.cars[0];
    const others = s.cars.slice(1);
    others.forEach((o, k) => setDown(s, o, 1200 + 60 * k, 40, 1));
    play(s, q => hands(q, careful(wet)), e => says(e, 'stop'), 60);
    play(s, () => ({ steer: 0, throttle: 0, brake: 0, boost: false }), () => c.pit!.left < 0.4, 20);
    const box = at(s, c);
    others.forEach((o, k) => {
      setDown(s, o, box - behind[k], 26, 1);
      // Or it would be swinging in to its own crew on the way past.
      expect(-togo(s, o)).toBeGreaterThan(7);
      const d = pitSide(s.track) * lanePath(s.track, at(s, o));
      putOnTrack(s.track, o, o.place.s, d);
      o.pit = { ...c.pit!, phase: 'out' };
    });
    let held = 0;
    let worst = 0;
    let slowest = 99;
    let gone = false;
    const r = play(s, q => hands(q, careful(wet)), () => gone && !c.pit && others.every(o => !o.pit), 60, e => {
      if (!gone && c.pit?.held) held += DT;
      gone ||= says(e, 'go');
      worst = Math.max(worst, crowding(s));
      for (const o of others) if (o.pit && at(s, o) < box + 30) slowest = Math.min(slowest, o.vx);
    });
    return { held, worst, slowest, took: r.took };
  };

  it.each(NAMED)('stays down for a car that is passing at $name, and goes up at once for one that is not', ({ id, wet }) => {
    let waited = 0;
    let free = 0;
    for (let behind = -20; behind <= 100; behind += 20) {
      const r = letGo(id, wet, [behind]);
      expect(r.took, `${behind} m`).not.toBeNull();
      expect(r.worst).toBeLessThan(0.05);
      // Whoever can lift for the player does, and nobody has to stand on the brakes for it.
      expect(r.slowest, `${behind} m`).toBeGreaterThan(14);
      expect(r.held).toBeLessThan(0.9);
      if (r.held) waited++;
      else free++;
      if (behind < 0 || behind >= 85) expect(r.held).toBe(0);
    }
    expect(waited).toBeGreaterThan(0);
    expect(free).toBeGreaterThan(2);
  });

  it('does not wait for ever for a queue of them, nor go into it', () => {
    // Two of the queues that are the hardest to judge: the board has had enough of waiting just as somebody is nearly there.
    for (const [id, wet] of PITS) for (const first of [24, 28]) {
      const r = letGo(id, wet, [0, 22, 44, 66, 88].map(m => first + m));
      expect(r.took).not.toBeNull();
      expect(r.held).toBeLessThan(0.9);
      expect(r.worst, `${id}, ${wet ? 'wet' : 'dry'}, ${first} m`).toBeLessThan(0.05);
    }
  });
});

describe('awkward stops', () => {
  it.each([TEAM_IDS[7], TEAM_IDS[0]])('lets a race end in the pits, with %s called in on the last lap', team => {
    for (const [id, wet] of [PITS[0], PITS[5]]) {
      const s = arriving(id, wet, { team, laps: 2, lap: 1 });
      const c = s.cars[0];
      const r = play(s, q => hands(q, careful(wet)), e => e.some(q => q.type === 'finish'), 60);
      expect(r.took).not.toBeNull();
      expect(s.phase).toBe('done');
      // The box before the line is reached first, and the one after it is not wanted any more.
      expect(says(r.events, 'go')).toBe(boxAt(TEAMS[team].rank) < 0);
      // And the car finds its way out again by itself.
      expect(play(s, () => ({ steer: 0, throttle: 0, brake: 0, boost: false }), () => !c.pit && at(s, c) > laneOf(s.track).out, 60).took).not.toBeNull();
      expect(Math.abs(c.place.d)).toBeLessThan(s.track.half + 0.5);
    }
  });

  it('takes nobody in who called and thought better of it, and everybody who changed their mind back', () => {
    for (const [id, wet] of PITS) {
      const s = arriving(id, wet);
      const c = s.cars[0];
      expect(callPit(s)).toBe(false);
      const by = play(s, q => hands(q, careful(wet)), () => at(s, c) > 0, 60);
      expect(by.took).not.toBeNull();
      expect(by.events.some(e => e.type === 'pit')).toBe(false);
      const b = arriving(id, wet);
      callPit(b);
      expect(callPit(b)).toBe(true);
      expect(stop(b, careful(wet))).not.toBeNull();
    }
  });

  it('drives a car straight through that cancels in the lane, and serves one that calls again there', () => {
    for (const again of [false, true]) for (const [id, wet] of PITS) {
      // The furthest box, so that there is a lane to change one's mind in.
      const s = arriving(id, wet, { team: TEAM_IDS[0] });
      const c = s.cars[0];
      play(s, q => hands(q, careful(wet)), () => Boolean(c.pit), 60);
      expect(callPit(s)).toBe(false);
      if (again) {
        play(s, q => hands(q, careful(wet)), () => togo(s, c) < 90, 60);
        expect(callPit(s)).toBe(true);
      }
      const r = play(s, q => hands(q, careful(wet)), () => !c.pit, 60);
      expect(r.took).not.toBeNull();
      expect(says(r.events, 'go')).toBe(again);
      expect(at(s, c)).toBeGreaterThan(laneOf(s.track).out);
    }
  });

  it('comes to an end of some sort for somebody who cannot make up their mind', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const [id, wet] = PITS[seed % PITS.length];
      const s = arriving(id, wet, { team: TEAM_IDS[seed % 8] });
      const c = s.cars[0];
      const rng = seededRng(seed);
      const r = play(s, q => {
        if (rng() < 0.03) callPit(s);
        return hands(q, careful(wet));
      }, () => !c.pit && at(s, c) > laneOf(s.track).out && at(s, c) < 600, 90);
      expect(r.took, `seed ${seed}`).not.toBeNull();
    }
  });

  it.each([['ahead', 12], ['ahead', 30], ['behind', -30]] as const)('serves two cars of one team that come in together, the other one %s by %i m', (_, gap) => {
    let closest = 99;
    for (const [id, wet] of PITS) {
      const me = mine();
      const mate = EVERYBODY.find(e => e.team === me.team && !e.player)!;
      const s = arriving(id, wet, { others: [mate] });
      const [c, o] = s.cars;
      setDown(s, o, at(s, c) + gap, 38);
      o.boxing = true;
      const went: number[] = [];
      let worst = 0;
      let nearest = 99;
      const r = play(s, q => hands(q, careful(wet)), () => went.length === 2 && !c.pit && !o.pit, 90, e => {
        for (const q of e) if (q.type === 'pit' && q.phase === 'go') went.push(q.car);
        worst = Math.max(worst, crowding(s));
        if (c.pit && o.pit && c.vx + o.vx < 0.05) nearest = Math.min(nearest, Math.hypot(c.x - o.x, c.z - o.z));
        // One crew, one car.
        expect(c.pit?.phase === 'stop' && o.pit?.phase === 'stop').toBe(false);
      });
      expect(r.took, id).not.toBeNull();
      expect(went.sort()).toEqual([0, 1]);
      expect(worst, id).toBeLessThan(0.1);
      // Whoever waits does it with daylight in front: a car is 4.8 m long with its wings on.
      expect(nearest, id).toBeGreaterThan(4.8);
      closest = Math.min(closest, nearest);
    }
    // Somebody did have to wait, or that says nothing.
    expect(closest).toBeLessThan(12);
  });

  it.each([-8, -14, 8, 14, 20])('lets nobody drive through anybody on the way in, with a rival at %i m', gap => {
    let mixed = 0;
    let hits = 0;
    for (const [id, wet] of PITS) {
      const s = arriving(id, wet, { others: [EVERYBODY[0]] });
      const [c, o] = s.cars;
      setDown(s, o, at(s, c) + gap, 38);
      o.boxing = true;
      const seen = through();
      const r = play(s, q => {
        const h = hands(q, careful(wet));
        // With the rival in front the player never lifts, or there would be nothing to see.
        return gap > 0 && !c.pit ? { ...h, ...FLAT } : h;
      }, () => at(s, c) > laneOf(s.track).lane, 60, e => {
        seen.look(s);
        if (o.pit && !c.pit) {
          mixed++;
          hits += e.filter(q => q.type === 'hit' && !q.wall).length;
        }
      });
      expect(r.took, id).not.toBeNull();
      expect(seen.longest, `${id}, ${wet ? 'wet' : 'dry'}`).toBeLessThan(0.1);
    }
    expect(mixed).toBeGreaterThan(0);
    // Running into the back of somebody is felt.
    if (gap > 0) expect(hits).toBeGreaterThan(0);
  });

  it.each([['the player', true], ['a rival', false]] as const)('lets %s out on to the road without anybody driving through anybody', (_, me) => {
    let met = 0;
    let touched = 0;
    for (const [id, wet] of PITS) for (const behind of [40, 50, 60, 70, 80]) {
      const s = race(track(id, wet), [mine(), EVERYBODY[0], EVERYBODY[2]]);
      s.time = 60;
      const [out, by, away] = me ? s.cars : [s.cars[2], s.cars[1], s.cars[0]];
      const from = laneOf(s.track).out - 5;
      setDown(s, away, 1500, 40, 1);
      setDown(s, by, from - behind, 50, 1);
      setDown(s, out, from, 26, 1);
      putOnTrack(s.track, out, out.place.s, pitSide(s.track) * lanePath(s.track, from));
      out.pit = { phase: 'out', left: 0, total: 0, jobs: [], off: 0, late: 0, held: false };
      const seen = through();
      let alongside = false;
      const r = play(s, q => hands(q, careful(wet)), () => !out.pit, 20, () => {
        seen.look(s);
        alongside ||= Math.abs(gapTo(out.place.s, by.place.s, s.track.length)) < 6;
      });
      expect(r.took, id).not.toBeNull();
      expect(seen.longest, `${id}, ${wet ? 'wet' : 'dry'}, ${behind} m`).toBeLessThan(0.1);
      if (alongside) met++;
      if (seen.met) touched++;
    }
    // They were side by side often enough for this to say something, and hardly ever ran into one another.
    expect(met).toBeGreaterThan(9);
    expect(touched).toBeLessThan(6);
  });

  it.each([['short of the box', false], ['on the way out', true]] as const)('does not leave the field shut in behind a player who stops %s and goes no further', (_, after) => {
    const s = arriving('silverstone', false, { team: TEAM_IDS[after ? 7 : 3], others: EVERYBODY.filter(e => !e.player).slice(0, 5) });
    const c = s.cars[0];
    const others = s.cars.slice(1);
    others.forEach((o, k) => setDown(s, o, 1200 + 20 * k, 40));
    if (after) expect(stop(s, careful(false))).not.toBeNull();
    let parked = false;
    const waits = (q: Session): DriveInput => {
      parked ||= Boolean(c.pit) && togo(s, c) < (after ? -25 : 45);
      return parked ? { steer: 0, ...HARD, boost: false } : hands(q, careful(false));
    };
    play(s, waits, () => parked && c.vx < 0.05, 60);
    // Still in the lane, with its box well ahead or well behind.
    expect(Math.abs(togo(s, c))).toBeGreaterThan(15);
    others.forEach((o, k) => {
      setDown(s, o, laneOf(s.track).off - 60 - 14 * k, 38);
      o.boxing = true;
    });
    const r = play(s, waits, () => others.every(o => !o.pit && at(s, o) > laneOf(s.track).on), 60);
    // Two stops one after the other and the length of the lane take them half of that: a minute is for ever.
    expect(r.took).not.toBeNull();
  });
});

describe('a race in which everybody stops', () => {
  it.each([PITS[0], PITS[5]])('at %s, wet %s: gets everybody served, nobody through anybody, and ends', (id, wet) => {
    const s = race(track(id, wet), EVERYBODY, 2, 4, 'tyres');
    const n = s.cars.length;
    s.time = 60;
    // The field as it is at the end of a first lap, nose to tail on the way to the slip road.
    s.cars.forEach((c, k) => setDown(s, c, laneOf(s.track).off - 180 - 13 * k, 45));
    const L = laneOf(s.track);
    const went = new Set<number>();
    const still = Array<number>(n).fill(0);
    const [waited, inside, served] = [[...still], [...still], [...still]];
    let worst = 0;
    let busiest = 0;
    const mixed = through();
    const r = play(s, q => hands(q, careful(wet)), () => s.phase === 'done', 500, e => {
      for (const q of e) if (q.type === 'pit' && q.phase === 'go') went.add(q.car);
      s.cars.forEach((c, k) => {
        const u = at(s, c);
        if (c.lap === 0 && u > L.off - 600 && u < L.off - 100 && !c.pit) c.boxing = true;
        if (c.pit) inside[k] += DT;
        if (c.pit?.phase === 'stop' && !c.pit.held) served[k] += DT;
        // From one standstill to the next move, and being served counts from when the crew begin.
        still[k] = c.pit && c.vx < 0.3 && !says(e, 'stop', k) ? still[k] + DT : 0;
        waited[k] = Math.max(waited[k], still[k]);
      });
      busiest = Math.max(busiest, s.cars.filter(c => c.pit).length);
      worst = Math.max(worst, crowding(s));
      mixed.look(s);
    });
    expect(r.took).not.toBeNull();
    expect(mixed.longest).toBeLessThan(0.1);
    expect(went.size).toBe(n);
    expect(busiest).toBeGreaterThan(8);
    expect(worst).toBeLessThan(0.3);
    // Tyres are all there is to do, nobody stops worse than the crew can put up with, and a perfect stop saves half a second at the most.
    expect(Math.min(...served)).toBeGreaterThan(3.88);
    expect(Math.max(...served)).toBeLessThan(6.3);
    // The longest anyone can be made to stand is behind a team-mate: 4.4 s of tyres, 2.1 s for stopping badly, ten cars going
    // by at 0.7 s each before the board goes up, and a second to clear the box.
    expect(Math.max(...waited)).toBeLessThan(14.2);
    // Which can happen once behind their own box and now and then behind somebody else's queue.
    expect(Math.max(...inside)).toBeLessThan(45);
  });
});
