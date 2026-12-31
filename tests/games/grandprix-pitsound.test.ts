import { describe, expect, it, vi } from 'vitest';
import * as change from '../../src/games/grandprix/change';
import { mendsAt } from '../../src/games/grandprix/story';
import * as damage from '../../src/games/grandprix/damage';
import { jobs, newCondition, stopTime, WHEELS, type Condition, type Part } from '../../src/games/grandprix/damage';
import { PIT_LIMIT } from '../../src/games/grandprix/pits';
import { bake, bakeAll, createFollower, createPitSound, cues, spell, due, goneOf, LETS, levelOf, limited, NOISES, played, RECORDINGS, roomAt, VOICES, type Cue, type Noise, type Stop } from '../../src/games/grandprix/pitsound';
import { besideGo, createRaceSound, goOf, tuneOf } from '../../src/games/grandprix/sound';
import type { GameAudio } from '../../src/games/engine/audio';
import type { PitStop, Session } from '../../src/games/grandprix/race';

/** A car with that left of these parts, and everything else as new. */
const car = (parts: Partial<Record<Part, number>> = {}): Condition => ({ ...newCondition(), parts: { ...newCondition().parts, ...parts } });
const WORK: Record<string, Condition> = {
  tyres: car(),
  nose: car({ frontWing: 0.5 }),
  'no nose': car({ frontWing: 0 }),
  tail: car({ rearWing: 0.5 }),
  corners: car({ fl: 0.5, rr: 0 }),
  crash: car({ frontWing: 0, fr: 0 }),
  engine: car({ engine: 0.4 }),
  everything: car({ frontWing: 0.5, rearWing: 0.5, fl: 0.5, rr: 0, engine: 0.4 })
};
const stopOf = (c: Condition, late = 0, mood: Stop['mood'] = 'good', side: 1 | -1 = 1, luck = 0): Stop => ({ jobs: jobs(c), gone: goneOf(c), late, side, mood, luck, mends: mendsAt(pitOf(c, late), damage.planOf(c, side < 0)) });
const pitOf = (c: Condition, late = 0, off = 0.6): PitStop => {
  const total = late + stopTime(jobs(c));
  return { phase: 'stop', left: total, total, jobs: jobs(c), off, late, held: false, gain: late || Math.abs(off) > 0.35 ? 0 : 0.2 };
};
/** From when until when a car 1.2 m past its marks is pushed with 1.8 s to do it in. */
const DT = 1 / 60;
const SPELL = spell(1.2, 1.8);
const name = (c: Cue): string => `${c.noise} ${c.at.toFixed(3)} ${c.pan.toFixed(2)}`;
const all = (s: Stop): string[] => cues(s).map(name);
const count = (list: readonly Cue[], n: Noise): number => list.filter(c => c.noise === n).length;

/** The way the game runs a stop: the crew's clock goes down by the frame, the board waits, the car leaves, and paused frames are never heard. */
function hear(c: Condition, p: PitStop, frame: (n: number) => number, { hold = 0, pauseAt = Infinity }: { hold?: number; pauseAt?: number } = {}): { list: Cue[]; when: number[] } {
  const follow = createFollower();
  const list: Cue[] = [];
  const when: number[] = [];
  let held = 0;
  let waited = 0;
  const look = (dt: number): void => {
    for (const q of follow(p, c, 1, dt).cues) {
      list.push(q);
      when.push(p.phase === 'out' ? NaN : change.workClock(p));
    }
  };
  look(0);
  for (let n = 0; n < 4000 && p.phase === 'stop'; n++) {
    const dt = frame(n);
    // A paused game neither ticks nor listens, and a second look at the same moment says nothing new.
    if (change.workClock(p) > pauseAt && waited++ < 200) {
      if (waited % 9 === 0) look(0);
      continue;
    }
    p.held = p.left <= 0.25 && held < hold;
    if (p.held) held += dt;
    // The race goes by smaller steps than a slow frame, so the board is never run past.
    else p.left = p.left > 0.249 && held < hold ? Math.max(0.249, p.left - dt) : p.left - dt;
    if (p.left <= 0) p.phase = 'out';
    look(dt);
  }
  for (let n = 0; n < 4000 && n * 0.004 < 4; n++) look(frame(n));
  return { list, when };
}

describe('what is heard of a stop', () => {
  it('is cut up by any two moments without a sound lost or said twice', () => {
    for (const work of Object.values(WORK)) {
      const s = stopOf(work, 1.3, 'perfect');
      for (const step of [0.004, 1 / 60, 0.1, 0.37]) {
        const got: Cue[] = [];
        for (let n = 0; n < 15 / step; n++) got.push(...due(s, -2 + n * step, -2 + (n + 1) * step));
        expect(got.map(name)).toEqual(all(s));
      }
      // The moment itself belongs to what comes before it.
      const c = cues(s)[5];
      expect(due(s, c.at - 1e-6, c.at)).toContain(c);
      expect(due(s, c.at, c.at + 1e-6)).not.toContain(c);
    }
  });

  it('sounds every one of them once, at any frame rate, late, held and through a pause', () => {
    const frames = [() => 1 / 144, () => 1 / 60, () => 1 / 30, () => 0.1, (n: number) => 0.004 + 0.09 * Math.abs(Math.sin(n * 12.9898))];
    for (const work of Object.values(WORK)) for (const frame of frames) for (const late of [0, 0.7, 1.8]) for (const hold of [0, 1.5]) {
      const { list } = hear(work, pitOf(work, late, late > 1 ? 1.2 : late ? 0.9 : 0.1), frame, { hold, pauseAt: 1.9 });
      expect(list.filter(c => c.noise !== 'horn').map(name)).toEqual(all({ ...stopOf(work, late, hold ? 'held' : late ? 'poor' : 'perfect'), push: late > 1 ? SPELL : undefined, luck: change.luckOf(late > 1 ? 1.2 : late ? 0.9 : 0.1) }));
      // And once more, shorter, for one who is kept for long.
      expect(count(list, 'horn')).toBe(hold ? 2 : 0);
    }
  });

  it('keeps to the crew and not to the wall clock', () => {
    const { list, when } = hear(WORK.nose, pitOf(WORK.nose, 1.8, 1.5), () => 1 / 60, { hold: 2, pauseAt: 2 });
    let looked = 0;
    list.forEach((c, k) => {
      if (Number.isNaN(when[k])) return;
      looked++;
      expect(when[k] - c.at).toBeGreaterThanOrEqual(0);
      expect(when[k] - c.at).toBeLessThan(1 / 60 + 1e-6);
    });
    expect(looked).toBeGreaterThan(40);
    // The board goes up when the car may leave, and not while it is held.
    expect(when[list.findIndex(c => c.noise === 'board')]).toBeGreaterThan(stopTime(jobs(WORK.nose)) - 0.05);
  });

  it('comes in on the way when a stop is come upon half way, and not with all of it at once', () => {
    const p = pitOf(WORK.tyres);
    p.left -= 2.5;
    const { list } = hear(WORK.tyres, p, () => 1 / 60);
    expect(list.map(name)).toEqual(all(stopOf(WORK.tyres)).filter((_, k) => cues(stopOf(WORK.tyres))[k].at > 2.5));
    const gone = createFollower()({ ...pitOf(WORK.tyres), left: -0.01, phase: 'out' }, WORK.tyres, 1, 0.02);
    expect(gone.cues).toHaveLength(0);
  });

  it('claps no car that has been let go and still stands there, until it goes', () => {
    for (const off of [0.6, 0]) {
      const p = pitOf(WORK.tyres, 0, off);
      const follow = createFollower();
      follow(p, WORK.tyres, 1, 0);
      const list: string[] = [];
      for (; p.left > 0; p.left -= DT) list.push(...follow(p, WORK.tyres, 1, DT).cues.map(q => q.noise));
      p.phase = 'out';
      const says = (moved: boolean): string[] => Array.from({ length: 120 }, () => follow(p, WORK.tyres, 1, DT, false, moved).cues.map(q => q.noise)).flat();
      const stands = says(false);
      expect(stands).toContain(off ? 'gogo' : 'shout');
      expect(stands).not.toContain('clap');
      expect(stands).not.toContain('radio');
      expect(says(true).filter(q => q === 'clap').length).toBeGreaterThan(2);
    }
  });

  it('has the work in it that there is to do', () => {
    const plain = cues(stopOf(WORK.tyres));
    for (const n of ['loosen', 'thud', 'hub', 'tighten'] as const) expect(count(plain, n)).toBe(4);
    for (const n of ['click', 'seat', 'slap', 'free', 'set', 'ratchet', 'latch', 'shout', 'radio', 'here', 'knock'] as const) expect(count(plain, n)).toBe(0);
    expect(count(plain, 'jack')).toBe(2);
    expect(count(plain, 'drop')).toBe(2);
    // Off and on again at every corner, in that order, left on the left.
    for (const at of new Set(plain.filter(c => c.noise === 'loosen').map(c => c.pan))) {
      const here = plain.filter(c => c.pan === at && ['loosen', 'thud', 'hub', 'tighten'].includes(c.noise)).map(c => c.noise);
      expect(here).toHaveLength(4);
      expect(here.filter(n => n !== 'thud')).toEqual(['loosen', 'hub', 'tighten']);
      expect(here.indexOf('thud')).toBeGreaterThan(0);
    }
    expect(new Set(plain.filter(c => c.noise === 'tighten').map(c => c.rate)).size).toBe(4);
    const nose = cues(stopOf(WORK.nose));
    expect(nose.filter(c => ['free', 'set', 'seat'].includes(c.noise)).map(c => c.noise)).toEqual(['free', 'set', 'seat']);
    // A ratchet at either pin, twice to undo it and twice to do it up.
    expect(count(nose, 'ratchet')).toBe(8);
    // What is left of one that was torn off is taken off as well, and what carried it seen to while there is time.
    const stub = cues(stopOf(WORK['no nose']));
    expect(['free', 'set', 'seat', 'ratchet', 'slap'].map(n => count(stub, n as Noise))).toEqual([1, 1, 1, 8, 2]);
    // A wheel that is not there is not taken off, and its corner is mended.
    const corners = cues(stopOf(WORK.corners));
    expect([count(corners, 'loosen'), count(corners, 'thud'), count(corners, 'tighten')]).toEqual([3, 3, 4]);
    expect(count(corners, 'ratchet')).toBeGreaterThan(3);
    expect(count(cues(stopOf(WORK.tyres, 0, 'perfect')), 'clap')).toBeGreaterThan(4);
  });

  it('is over with the guns and the wings before the car comes down and goes', () => {
    for (const work of Object.values(WORK)) {
      const s = stopOf(work);
      const T = stopTime(s.jobs as damage.Job[]);
      const list = cues(s);
      const drop = Math.max(...list.filter(c => c.noise === 'drop').map(c => c.at));
      for (const c of list) if (['loosen', 'hub', 'tighten', 'ratchet', 'seat', 'latch'].includes(c.noise)) expect(c.at).toBeLessThan(drop);
      // And then there is nothing but what they have to say about it.
      const done = list.filter(c => !['clap', 'gogo'].includes(c.noise));
      expect(done[done.length - 1]).toMatchObject({ noise: 'board', at: T - LETS });
      expect(Math.min(...list.filter(c => !done.includes(c)).map(c => c.at))).toBeGreaterThan(T);
    }
  });

  it('has numbers that do not come out of the list itself', () => {
    const before = (late: number): number => cues(stopOf(WORK.tyres, late)).filter(c => c.noise === 'step' && c.at < 0).length;
    // Feet on their way to a car off its marks, and none to one that is on them.
    expect(before(1.8)).toBeGreaterThanOrEqual(10);
    expect(before(0)).toBe(0);
    const claps = (off: number): Cue[] => hear(WORK.tyres, pitOf(WORK.tyres, 0, off), () => 1 / 60).list.filter(c => c.noise === 'clap');
    // Two or three of them are content with an ordinary one.
    expect(claps(0.36)).toHaveLength(3);
    expect(claps(-0.36)).toHaveLength(3);
    // One by one for a perfect one, and never a rattle of them.
    for (const off of [0.29, -0.29]) {
      const at = claps(off).map(c => c.at);
      expect(at).toHaveLength(6);
      at.slice(1).forEach((t, k) => expect(t - at[k]).toBeGreaterThan(0.14));
    }
    // Not into the noise it goes with, and still while it is in the lane.
    const first = claps(0)[0].at - pitOf(WORK.tyres).total;
    expect(first).toBeGreaterThan(0.5);
    expect(first).toBeLessThan(1);
    for (const [work, wing] of [[WORK.nose, 1], [WORK.tail, 0.88]] as const) {
      const list = cues(stopOf(work));
      const [free, seat, slap] = (['free', 'seat', 'slap'] as const).map(n => list.find(c => c.noise === n)!.at);
      const clicks = list.filter(c => c.noise === 'ratchet').map(c => c.at);
      expect(clicks.filter(at => at > 0.2 && at < free)).toHaveLength(4);
      expect(clicks.filter(at => at > seat && at < slap)).toHaveLength(4);
      expect(list.find(c => c.noise === 'seat')!.rate).toBe(wing);
    }
  });

  it('cheers a stop on the marks, and not one that the car was taken to', () => {
    const cheers = (given: boolean): number => {
      const { list } = hear(WORK.tyres, { ...pitOf(WORK.tyres), off: 0, given, gain: given ? 0 : 0.2 }, () => 1 / 60);
      return list.filter(c => name(c).startsWith('clap')).length;
    };
    expect(cheers(false)).toBeGreaterThan(5);
    expect(cheers(true)).toBeLessThan(4);
  });

  it('gives only the last half second to whoever looks again after a while', () => {
    const p = pitOf(WORK.tyres);
    const follow = createFollower();
    follow(p, WORK.tyres, 1, 0);
    p.left -= 3;
    const { cues: list } = follow(p, WORK.tyres, 1, 0.016);
    expect(list.length).toBeGreaterThan(0);
    for (const c of list) expect(c.at).toBeGreaterThan(2.5);
    expect(cues(stopOf(WORK.tyres)).filter(c => c.at > 0.5 && c.at < 2.5).length).toBeGreaterThan(8);
  });

  it('swaps the crew over for pits on the left, and leaves the car as it is', () => {
    const right = cues(stopOf(WORK.tyres)).filter(c => c.noise === 'loosen');
    const left = cues(stopOf(WORK.tyres, 0, 'good', -1)).filter(c => c.noise === 'loosen');
    expect(right).toHaveLength(4);
    expect(new Set(right.map(c => Math.sign(c.pan))).size).toBe(2);
    expect(left.map(c => c.pan)).toEqual(right.map(c => -c.pan));
  });
});

type P = readonly number[];
interface Seen {
  lift: [number, number];
  wheels: { off: boolean; old?: { at: P } | null; gun: { at: P } }[];
  wings: Record<'nose' | 'tail', { car: string; old?: P | null }>;
}
/** The whole crew as it is drawn (`scene` in `change.ts`), once that is there: what is heard has to be what is seen, and the other way round. */
const { scene, HUBS } = change as unknown as { scene?: (o: object) => Seen; HUBS: P[] };
const { planOf } = damage as unknown as { planOf: (c: Condition, left?: boolean) => object };
/** Everything in a stop that has a moment of its own, by what it is and where: [what, from, until]. */
function watch(c: Condition, side: 1 | -1, luck: number): [string, number, number][] {
  const T = stopTime(jobs(c));
  const plan = planOf(c, side < 0);
  const step = 0.02;
  const film = Array.from({ length: Math.ceil(T / step) + 1 }, (_, n) => scene!({ e: n * step, T, plan, luck, dx: 0, dz: 0, togo: 0, go: 0, held: false, now: 0 }));
  const out: [string, number, number][] = [];
  /** Every time that begins to be so, and until when it is. */
  const runs = (what: string, so: (s: Seen) => boolean): void => {
    for (let n = 1, from = -1; n <= film.length; n++) {
      const is = n < film.length && so(film[n]);
      if (is && from < 0 && !so(film[n - 1])) from = n;
      else if (!is && from >= 0) {
        out.push([what, from * step, n * step]);
        from = -1;
      }
    }
  };
  /** When something comes to rest for good. */
  const rests = (what: string, y: (s: Seen) => number | undefined): void => {
    const last = y(film[film.length - 1]);
    if (last === undefined) return;
    let n = film.length - 1;
    while (n && Math.abs((y(film[n - 1]) ?? 9) - last) < 0.02) n--;
    out.push([what, n * step, n * step]);
  };
  WHEELS.forEach((part, k) => {
    const w = side > 0 ? k : k ^ 1;
    runs(`gun ${part}`, s => Math.hypot(s.wheels[w].gun.at[0] - HUBS[w][0], Math.abs(s.wheels[w].gun.at[2] - HUBS[w][2]) - (w > 1 ? 0.46 : 0.425)) < 0.03);
    runs(`hub ${part}`, s => !s.wheels[w].off);
    // One that is stood in the lane hops when it meets the ground.
    const lies = film[film.length - 1].wheels[w].old?.at[1];
    if (lies !== undefined && lies > 0.3) {
      const met = film.findIndex(s => s.wheels[w].old && Math.abs(s.wheels[w].old!.at[1] - lies) < 0.006) * step;
      out.push([`thud ${part}`, met, met]);
    } else rests(`thud ${part}`, s => s.wheels[w].old?.at[1]);
  });
  for (const [k, end] of ['front', 'rear'].entries()) {
    runs(`jack ${end}`, s => s.lift[k] > 0.03);
    runs(`drop ${end}`, s => s.lift[k] < 0.05);
  }
  for (const wing of ['nose', 'tail'] as const) {
    runs(`free ${wing}`, s => s.wings[wing].car === 'gone');
    runs(`seat ${wing}`, s => s.wings[wing].car !== 'gone');
    rests(`set ${wing}`, s => s.wings[wing].old?.[1]);
  }
  return out;
}

const spots: Partial<Record<Noise, (c: Cue) => string>> = (() => {
  const wheel = (c: Cue): string => WHEELS[(c.pan > 0 ? 1 : 0) + (Math.abs(c.pan) > 0.8 ? 2 : 0)];
  const end = (c: Cue): string => (c.pan < 0 ? 'front' : 'rear');
  const wing = (c: Cue): string => (c.rate < 0.95 ? 'tail' : 'nose');
  return {
    loosen: c => `gun ${wheel(c)}`, tighten: c => `gun ${wheel(c)}`, hub: c => `hub ${wheel(c)}`, thud: c => `thud ${wheel(c)}`,
    jack: c => `jack ${end(c)}`, drop: c => `drop ${end(c)}`, free: c => `free ${wing(c)}`, seat: c => `seat ${wing(c)}`, set: c => `set ${wing(c)}`
  };
})();
const STATES = { fine: 1, bent: 0.5, gone: 0 };
const both: [string, Condition, 1 | -1][] = [];
for (const [a, frontWing] of Object.entries(STATES)) for (const [b, fl] of Object.entries(STATES)) for (const rr of [1, 0]) both.push([`nose ${a}, front wheel ${b}${rr ? '' : ', rear wheel gone'}`, car({ frontWing, fl, rr }), 1]);
for (const [a, rearWing] of Object.entries(STATES)) both.push([`tail ${a}, both front wheels and the engine`, car({ rearWing, fl: 0.5, fr: 0, engine: 0.4 }), 1], [`the same with a nose bent, pits on the left`, car({ frontWing: 0.5, rearWing, fr: 0, rl: 0.5 }), -1]);
describe.runIf(scene && 'planOf' in damage)('what is heard and what is seen', () => {
  it.each([['tail', { rearWing: 0.5 }, -2.1], ['engine', { engine: 0.4 }, -1.05]] as [string, Partial<Record<Part, number>>, number][])('slap when a hand comes down on it: %s', (_, parts, x) => {
    const c = car(parts);
    const T = stopTime(jobs(c));
    // The highest hand there, which goes up and down over it.
    const high = (e: number): number => {
      const { asks } = scene!({ e, T, plan: planOf(c), dx: 0, dz: 0, togo: 0, go: 0, held: false, now: e }) as unknown as { asks: { z: number; left: P | null; right: P | null }[] };
      return Math.max(...asks.filter(a => a.z < 0).flatMap(a => [a.left, a.right]).filter(h => h !== null).filter(h => Math.abs(h[0] - x) < 0.3 && Math.abs(h[2]) < 0.75 && h[1] < 1.3).map(h => h[1]));
    };
    const slaps = cues(stopOf(c)).filter(q => q.noise === 'slap');
    expect(slaps).toHaveLength(_ === 'tail' ? 2 : 4);
    const first = _ === 'tail' ? slaps[0].at : (slaps[0].at + slaps[1].at) / 2;
    expect(high(first)).toBeLessThan(high(first - 0.06) - (_ === 'tail' ? 0.05 : 0));
    // On a wing it is one good one, and then that hand is an arm in the air.
    if (_ === 'tail') return;
    expect(high(first)).toBeLessThan(high(first + 0.06) - 0.03);
  });

  it.each([['a rear wing bent', { rearWing: 0.5 }], ['a rear wing gone', { rearWing: 0 }], ['a front wing bent', { frontWing: 0.5 }], ['a front wing gone', { frontWing: 0 }], ['both bent', { frontWing: 0.5, rearWing: 0.5 }], ['an engine', { engine: 0.4 }], ['everything', { frontWing: 0, rearWing: 0, fl: 0, rr: 0.5, engine: 0.4 }]] as [string, Partial<Record<Part, number>>][])('never fall silent before the last of it is home: %s', (_, parts) => {
    const list = cues(stopOf(car(parts)));
    const home = list.filter(c => ['seat', 'hub'].includes(c.noise) || (c.noise === 'latch' && c.rate < 1)).at(-1)!.at;
    const at = list.map(c => c.at).filter(e => e > 0.45 && e <= home);
    expect(home).toBeGreaterThan(3);
    at.slice(1).forEach((e, k) => expect(e - at[k], `after ${at[k].toFixed(2)}`).toBeLessThan(0.62));
  });

  it.each(both.map((q, k) => [...q, k % 4] as const))('are the same things at the same moments: %s', (_, c, side, luck) => {
    const seen = watch(c, side, luck).sort((a, b) => a[1] - b[1]);
    const heard = cues(stopOf(c, 0, 'good', side, luck)).filter(q => spots[q.noise]).map(q => [spots[q.noise]!(q), q.at] as const);
    // As many of each, so none is missing and none is made up.
    expect(heard.map(q => q[0]).sort()).toEqual(seen.map(q => q[0]).sort());
    expect(heard.length).toBeGreaterThan(15);
    for (const what of new Set(heard.map(q => q[0]))) {
      const [h, s] = [heard.filter(q => q[0] === what), seen.filter(q => q[0] === what)];
      h.forEach(([, at], k) => {
        const [, from, until] = s[k];
        const say = `${what} heard at ${at.toFixed(2)}, seen at ${from.toFixed(2)}`;
        if (what.startsWith('gun')) {
          // It works for as long as it is on the nut.
          expect(at, say).toBeGreaterThan(from - 0.03);
          expect(at + 0.3, say).toBeLessThan(until);
        } else expect(Math.abs(at - from), say).toBeLessThan(0.13);
      });
    }
  }, 60000);
});

describe('four guns and the go', () => {
  it('has one gun before the others, another one another time, and no two starting as one', () => {
    const leads = new Set<number>();
    for (let luck = 0; luck < 4; luck++) for (const noise of ['loosen', 'tighten'] as const) {
      const guns = cues(stopOf(WORK.tyres, 0, 'good', 1, luck)).filter(c => c.noise === noise);
      const loud = [...guns].sort((a, b) => b.level - a.level);
      expect(loud[1].level / loud[0].level).toBeLessThan(0.75);
      leads.add(loud[0].pan);
      const at = guns.map(c => c.at).sort((a, b) => a - b);
      expect(at[3] - at[0], `${luck}`).toBeGreaterThan(0.22);
      for (let k = 1; k < 4; k++) expect(at[k] - at[k - 1]).toBeGreaterThan(0.02);
      expect(new Set(guns.map(c => c.take)).size).toBeGreaterThan(1);
    }
    expect(leads.size).toBe(4);
  });
  it('is never quiet for long while there are hands at work', () => {
    for (let luck = 0; luck < 4; luck++) {
      const list = cues(stopOf(WORK.tyres, 0, 'good', 1, luck));
      const [first, last] = [list.find(c => c.noise === 'loosen')!.at, list.filter(c => c.noise === 'tighten').at(-1)!.at];
      const spans = list.filter(c => c.at >= first && c.at <= last).map(c => [c.at, c.at + bake(c.noise).length / 24000 / c.rate * 0.6]).sort((a, b) => a[0] - b[0]);
      let end = spans[0][1];
      for (const [a, b] of spans) {
        expect(a - end, `${luck} at ${end.toFixed(2)}`).toBeLessThan(0.2);
        end = Math.max(end, b);
      }
    }
  });
  it('tells three recordings of a gun apart, and slaps the wet', () => {
    expect(bake('loosen', 8000, 1)).not.toEqual(bake('loosen', 8000, 0));
    const [dry, wet] = [cues(stopOf(WORK.tyres)), cues({ ...stopOf(WORK.tyres), wet: true })];
    expect(count(dry, 'splat')).toBe(0);
    expect(count(wet, 'splat')).toBeGreaterThan(8);
    expect(wet.filter(c => c.noise !== 'splat').map(c => c.at)).toEqual(dry.map(c => c.at));
  });
  it('says what they make of it in one word, and never two', () => {
    const says = (mood: Stop['mood']): number[] => (['shout', 'radio', 'gogo', 'call'] as const).map(n => count(cues(stopOf(WORK.tyres, 0, mood)), n));
    expect([says('perfect'), says('good'), says('poor'), says('held')]).toEqual([[1, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [0, 0, 0, 1]]);
  });
  it('gives the go to the engine: twice as loud from the first moment, over in two seconds, and nothing at any other time', () => {
    const out = (gone: number, spin = 0) => goOf({ phase: 'out', gone }, spin);
    expect(out(0).gain).toBeGreaterThan(2.2);
    for (let t = 0; t < 0.6; t += 0.05) expect(out(t).gain).toBeGreaterThan(1.9);
    for (let t = 0; t < 2.5; t += 1 / 60) expect(Math.abs(out(t + 1 / 60).gain - out(t).gain)).toBeLessThan(0.06);
    // It does not fall by a third in one frame, as the revs do.
    expect(out(0).flare).toBeGreaterThan(1.25);
    expect(out(0.2, 0.6).tear).toBeGreaterThan(0.5);
    expect(out(0.2, 0).tear).toBe(0);
    // And everybody else gives way to it, five decibels and for less than a second.
    expect(20 * Math.log10(besideGo({ phase: 'out', gone: 0.1 }))).toBeLessThan(-4);
    expect(20 * Math.log10(besideGo({ phase: 'out', gone: 0.38 }))).toBeLessThan(-4);
    for (const p of [null, { phase: 'stop', gone: 0.2 }, { phase: 'out' }, { phase: 'out', gone: 1 }]) expect(besideGo(p)).toBe(1);
    for (const p of [null, { phase: 'stop', gone: 0.2 }, { phase: 'in' }, { phase: 'out' }, { phase: 'out', gone: 2.1 }]) expect(goOf(p, 1)).toEqual({ gain: 1, body: 0, flare: 1, tear: 0 });
  });
});

describe('the sounds themselves', () => {
  it('are made without a click at either end, or anything that is no number', () => {
    for (const rate of [8000, 24000, 48000]) for (const n of NOISES) {
      const d = bake(n, rate);
      const peak = d.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
      expect(peak).toBeGreaterThan(0.9);
      expect(peak).toBeLessThanOrEqual(1);
      expect(Math.abs(d[0])).toBeLessThan(0.05);
      expect(Math.abs(d[d.length - 1])).toBeLessThan(1e-3);
      // It has died away by itself, and is not cut off by its end.
      expect(d.slice(-Math.round(rate * 0.02)).reduce((a, v) => Math.max(a, Math.abs(v)), 0), n).toBeLessThan(0.12);
    }
    expect(bake('clap', 8000)).toEqual(bake('clap', 8000));
  });

  it('keeps the limiter to a car the limiter is holding', () => {
    const pit = { ...pitOf(WORK.tyres), phase: 'out' as const };
    expect(limited({ pit, vx: PIT_LIMIT, brake: 0 })).toBe(true);
    expect(limited({ pit: null, vx: PIT_LIMIT, brake: 0 })).toBe(false);
    expect(limited({ pit, vx: PIT_LIMIT, brake: 0.8 })).toBe(false);
    expect(limited({ pit, vx: 12, brake: 0 })).toBe(false);
    expect(limited({ pit: pitOf(WORK.tyres), vx: PIT_LIMIT, brake: 0 })).toBe(false);
  });
});

/** Enough of a browser's audio to see what plays, and through what. */
interface Param { value: number; setTargetAtTime(v: number): void; setValueAtTime(v: number): void; linearRampToValueAtTime(v: number): void; exponentialRampToValueAtTime(v: number): void; cancelScheduledValues(): void }
interface Node { kind: string; to: Set<unknown>; connect<T>(to: T): T; disconnect(): void; [k: string]: unknown }
interface Played { at: number; until: number; gain: Param; pan: Param; desk: Node; cut: boolean; length: number }
function browser() {
  const param = (value = 0): Param => ({ value, setTargetAtTime(v) { this.value = v; }, setValueAtTime(v) { this.value = v; }, linearRampToValueAtTime(v) { this.value = v; }, exponentialRampToValueAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
  const nodes: Node[] = [];
  const made: Played[] = [];
  const count = { buffers: 0 };
  const node = (kind: string): Node => {
    const n: Node = {
      kind, to: new Set(), connect(to) { n.to.add(to); return to; }, disconnect() { n.to.clear(); },
      ...Object.fromEntries(['frequency', 'Q', 'pan', 'threshold', 'ratio', 'attack', 'release', 'detune'].map(k => [k, param()])), gain: param(1), playbackRate: param(1), start() {}, stop() {}
    };
    nodes.push(n);
    return n;
  };
  const next = (n: Node): Node => [...n.to][0] as Node;
  const ctx = {
    currentTime: 0, sampleRate: 8000, createBiquadFilter: () => node('filter'), createStereoPanner: () => node('pan'), createGain: () => node('gain'),
    createOscillator: () => node('tone'), createDynamicsCompressor: () => node('squash'),
    createBuffer: (_: number, length: number, rate: number) => { count.buffers++; return { length, rate, copyToChannel() {}, getChannelData: () => new Float32Array(length) }; },
    decodeAudioData: () => Promise.reject(new Error('no recordings here')),
    createBufferSource: () => {
      const src = node('source');
      let me: Played;
      src.start = (at = 0) => {
        const b = src.buffer as { length: number; rate: number };
        const [gain, pan] = [next(src), next(next(src))];
        // The crew's are the only ones made with so many samples a second.
        if (b.rate === 24000) made.push(me = { at, until: at + b.length / 24000 / (src.playbackRate as Param).value, gain: gain.gain as Param, pan: pan.pan as Param, desk: next(pan), cut: false, length: b.length });
      };
      src.stop = () => { if (me) me.cut = true; };
      return src;
    }
  };
  return { made, nodes, count, ctx, node };
}
function room() {
  const b = browser();
  const out = b.node('out');
  return { ...b, out, sound: createPitSound(b.ctx as unknown as BaseAudioContext, out as unknown as AudioNode) };
}
const lane = (...cars: [Condition, PitStop | null, z?: number][]): Session => ({ player: 0, pits: true, track: { def: {} }, cars: cars.map(([health, pit, z = 0], k) => ({ x: z ? 0 : k * 25, z, a: 0, pit, health })) }) as unknown as Session;
function play(r: ReturnType<typeof room>, s: Session, inside = false, seconds = 13): void {
  for (let t = 0; t < seconds; t += 1 / 60) {
    r.sound.update(s, 1 / 60, inside, 1);
    r.ctx.currentTime += 1 / 60;
    for (const { pit: p } of s.cars) if (p?.phase === 'stop' && (p.left -= 1 / 60) <= 0) p.phase = 'out';
  }
}
const most = (made: { at: number; until: number }[]): number => Math.max(...made.map(a => made.filter(b => b.at <= a.at && b.until > a.at).length));

describe('playing them', () => {
  it('leaves none of the player\'s out, with never too many at once, whoever else is in', () => {
    const r = room();
    play(r, lane([WORK.everything, pitOf(WORK.everything, 1.8, 0.1)], [WORK.everything, pitOf(WORK.everything)], [WORK.everything, pitOf(WORK.everything)]));
    expect(most(r.made)).toBeLessThanOrEqual(VOICES);
    const alone = room();
    play(alone, lane([WORK.everything, pitOf(WORK.everything, 1.8, 0.1)]));
    expect(alone.made).toHaveLength(cues({ ...stopOf(WORK.everything, 1.8, 'poor') }).length);
    expect(r.made.length).toBeGreaterThan(alone.made.length);
  });

  it('is softer in the helmet and at somebody else\'s box, and not there at all far off', () => {
    const loud = (pits: (PitStop | null)[], inside = false): number => {
      const r = room();
      play(r, lane(...pits.map(p => [WORK.tyres, p] as [Condition, PitStop | null])), inside);
      return r.made.reduce((a, q) => a + q.gain.value, 0);
    };
    const open = loud([pitOf(WORK.tyres)]);
    expect(loud([null, pitOf(WORK.tyres)])).toBeLessThan(open * 0.5);
    expect(loud([null, pitOf(WORK.tyres)])).toBeGreaterThan(0);
    expect(loud([null, null, null, pitOf(WORK.tyres)])).toBe(0);
  });

  it('leaves what is said outside the helmet, and has what is done to the car through the seat', () => {
    const [open, shut] = [false, true].map(inside => {
      const r = room();
      play(r, lane([WORK.tyres, pitOf(WORK.tyres)]), inside, 4);
      return (n: Noise): Played[] => r.made.filter(q => q.length === bake(n).length);
    });
    const level = (list: Played[]): number => list.reduce((a, q) => a + q.gain.value, 0) / list.length;
    expect(level(shut('step'))).toBeLessThan(level(open('step')) * 0.6);
    expect(level(shut('hub'))).toBeGreaterThan(level(open('hub')) * 0.8);
    // Each wheel going home and each jack is felt as well, on its own side.
    expect(open('thump')).toHaveLength(0);
    expect(shut('thump').length).toBeGreaterThanOrEqual(8);
    expect(new Set(shut('thump').map(q => Math.sign(q.pan.value))).size).toBe(2);
    for (const [a, b] of [['tighten', 4000], ['step', 3000]] as const) expect((shut(a)[0].desk.frequency as Param).value).toBeLessThan(b);
  });

  it('is silent at once when it is cut', () => {
    const r = room();
    play(r, lane([WORK.tyres, pitOf(WORK.tyres)]), false, 0.8);
    r.sound.cut();
    const sounding = r.made.filter(q => q.until > r.ctx.currentTime);
    expect(sounding.length).toBeGreaterThan(3);
    for (const q of sounding) expect(q).toMatchObject({ cut: true, gain: { value: 0 } });
  });

  const horns = (r: ReturnType<typeof room>): Played[] => r.made.filter(q => q.length === bake('horn').length);
  it('puts another team on the side it is on, and has no horn or applause there', () => {
    for (const z of [12, -12]) {
      const r = room();
      const p = pitOf(WORK.tyres, 0, 0);
      p.held = true;
      play(r, lane([WORK.tyres, null], [WORK.tyres, p, z]));
      expect(r.made.length).toBeGreaterThan(20);
      for (const q of r.made) expect(q.pan.value * z).toBeGreaterThan(0);
      expect(horns(r)).toHaveLength(0);
      expect(r.made.length).toBeLessThanOrEqual(cues(stopOf(WORK.tyres)).length);
    }
  });

  it('gives the player the horn whole, in the helmet as well, and the crew through its padding', () => {
    const [open, shut] = [false, true].map(inside => {
      const r = room();
      const p = pitOf(WORK.tyres);
      p.held = true;
      play(r, lane([WORK.tyres, p]), inside, 2);
      return r;
    });
    for (const r of [open, shut]) {
      expect(horns(r)).toHaveLength(2);
      expect(horns(r)[0].desk).toBe(r.out);
    }
    expect(horns(shut)[0].gain.value).toBe(horns(open)[0].gain.value);
    const crew = (r: ReturnType<typeof room>): Played => r.made.find(q => q.desk !== r.out)!;
    expect((crew(shut).desk.frequency as Param).value).toBeLessThan(4000);
    expect((crew(open).desk.frequency as Param).value).toBeGreaterThan(12000);
  });

  it('leaves the applause behind with the crew when the car goes', () => {
    const claps = (pace: number): Played[] => {
      const r = room();
      const s = lane([WORK.tyres, { ...pitOf(WORK.tyres, 0, 0), left: 0.02 }]);
      for (let n = 0; n < 150; n++) {
        play(r, s, false, 1 / 61);
        // It has to have gone before anybody claps it, and one of them goes no further than that.
        if (s.cars[0].pit!.phase === 'out') s.cars[0].x += s.cars[0].x ? pace / 60 : 0.2;
      }
      return r.made.filter(q => q.length === bake('clap').length);
    };
    const [stays, goes] = [claps(0), claps(15)];
    expect(goes).toHaveLength(stays.length);
    const share = goes.map((q, k) => q.gain.value / stays[k].gain.value);
    expect(share[0]).toBeGreaterThan(0.4);
    expect(share[share.length - 1]).toBeLessThan(share[0] * 0.75);
    expect(share[share.length - 1]).toBeLessThan(0.4);
  });

  it('spreads what a slow frame brings, but not far', () => {
    const r = room();
    const p = pitOf(WORK.tyres);
    p.left -= 2.34;
    const s = lane([WORK.tyres, p]);
    r.sound.update(s, 0.016, false, 1);
    p.left -= 0.4;
    r.sound.update(s, 0.4, false, 1);
    const starts = r.made.map(q => q.at);
    expect(starts.length).toBeGreaterThan(3);
    expect(new Set(starts.map(at => at.toFixed(3))).size).toBeGreaterThan(2);
    expect(Math.max(...starts)).toBeLessThanOrEqual(0.1);
  });

  it('makes them one a frame, or none at all where there are no stops or they are made already', async () => {
    const r = room();
    const s = lane([WORK.tyres, null]);
    s.pits = false;
    r.sound.update(s, 1 / 60, false, 1);
    expect(r.count.buffers).toBe(0);
    s.pits = true;
    for (let n = 1; n <= RECORDINGS + 5; n++) {
      r.sound.update(s, 1 / 60, false, 1);
      expect(r.count.buffers).toBe(Math.min(n, RECORDINGS));
    }
    let turns = 0;
    const ticking = setInterval(() => turns++, 0);
    await bakeAll();
    clearInterval(ticking);
    // The page has had its turn between them.
    expect(turns).toBeGreaterThan(5);
    // And what is made then is what is played: every sample of one goes through this as it is made.
    const work = vi.spyOn(Math, 'tanh');
    const later = room();
    later.sound.update(s, 1 / 60, false, 1);
    expect(later.count.buffers).toBe(1);
    expect(work).not.toHaveBeenCalled();
    work.mockRestore();
  });

  it('has a level for every one', () => {
    for (const n of NOISES) expect(levelOf(n)).toBeGreaterThan(0.1);
  });
});

describe('the noise of the stands', () => {
  const open = () => {
    const b = browser();
    const out = b.node('out');
    // What is asked of a level, and in how many seconds it is to be there.
    const asked: [Param, number, number][] = [];
    const audio = { effectsBus: () => ({ ctx: b.ctx, out, level: 0.3 }) } as unknown as GameAudio;
    const sound = createRaceSound(audio, () => Promise.reject(new Error('none')));
    const me = { x: 0, z: 0, a: 0, entry: { team: 'didcot' }, shift: 0, throttle: 0.3, rpm: 9000, boosting: false, gear: 1, vx: 60, ax: 0, surface: 'road', under: ['road', 'road', 'road', 'road'], place: { i: 0, s: 60, d: 0 }, tow: 0, slide: 0, scrub: 0, spin: 0, lock: 0, brake: 0, pit: null, health: WORK.tyres };
    const s = { cars: [me], player: 0, pits: false, phase: 'live', track: { length: 5000, n: 2500, dip: [0], corners: [], def: { pit: [-300, -200, 260] } } } as unknown as Session;
    sound.update(s, 1 / 60, false, 0);
    for (const n of b.nodes) for (const p of [n.gain, n.frequency] as Param[]) {
      const plain = p.setTargetAtTime.bind(p);
      p.setTargetAtTime = ((v: number, _at: number, long: number) => { asked.push([p, v, long]); plain(v); }) as Param['setTargetAtTime'];
    }
    /** The bed's own level: the only one a scene without cars has anything to say to. */
    const bed = (): Param => {
      asked.length = 0;
      sound.stands(1);
      return asked.find(q => q[1] < 1)![0];
    };
    return { ...b, out, sound, s, asked, bed: bed() };
  };
  it('follows how loud they are, in a race and on the podium alike, and never at once', () => {
    const r = open();
    const at = (go: () => void): number => (r.asked.length = 0, go(), r.bed.value);
    const drive = [0, 0.7, 1.4, 2.5].map(u => at(() => r.sound.update(r.s, 1 / 60, false, u)));
    for (let k = 1; k < drive.length; k++) expect(drive[k]).toBeGreaterThan(drive[k - 1] * 1.4);
    // Nobody there is as good as silence, but the country is not dead either.
    expect(drive[0]).toBeGreaterThan(0);
    expect(drive[3] / drive[0]).toBeGreaterThan(10);
    expect(at(() => r.sound.stands(1.4))).toBeCloseTo(drive[2], 5);
    expect(r.asked.length).toBeGreaterThan(0);
    for (const [, , long] of r.asked) expect(long).toBeGreaterThan(0.25);
  });
  it('is over with the race, and shut off with everything else', () => {
    const r = open();
    r.sound.stands(2);
    expect(r.bed.value).toBeGreaterThan(0);
    r.sound.stop();
    expect(r.bed.value).toBe(0);
    // By way of the one gain that everything of the race goes through, which is what a hidden page shuts, and then of the effects' own.
    const ways: Node[][] = [[r.nodes.find(n => n.gain === r.bed)!]];
    while (ways[0].at(-1) !== r.out) ways[0].push([...ways[0].at(-1)!.to][0] as Node);
    const shut = ways[0].slice(1, -1).find(n => n.kind === 'gain')!;
    r.sound.hush(true);
    expect((shut.gain as Param).value).toBe(0);
  });
  it('takes breath before it cheers', () => {
    const r = open();
    const [had, begun] = [r.nodes.length, [] as number[]];
    const make = r.ctx.createGain;
    r.ctx.createGain = () => {
      const n = make();
      const p = n.gain as Param;
      const plain = p.setValueAtTime.bind(p);
      p.setValueAtTime = ((v: number) => (begun.push(v), plain(v))) as Param['setValueAtTime'];
      return n;
    };
    r.sound.cheer(1.6);
    expect(r.nodes.length).toBeGreaterThan(had);
    expect(begun).toEqual([0, 0]);
  });
});

describe('the desk they share with the engine', () => {
  const race = () => {
    const b = browser();
    const out = b.node('out');
    const audio = { effectsBus: () => ({ ctx: b.ctx, out, level: 0.3 }) } as unknown as GameAudio;
    const sound = createRaceSound(audio, () => Promise.reject(new Error('none')));
    const pit = { ...pitOf(WORK.tyres), phase: 'in' as PitStop['phase'] };
    const me = { x: 0, z: 0, a: 0, entry: { team: 'didcot' }, shift: 0, throttle: 0.3, rpm: 9000, boosting: false, gear: 1, vx: PIT_LIMIT, ax: 0, surface: 'road', under: ['road', 'road', 'road', 'road'], place: { i: 0, s: 60, d: 0 }, tow: 0, slide: 0, scrub: 0, spin: 0, lock: 0, brake: 0, pit: pit as PitStop | null, health: WORK.tyres };
    const s = { cars: [me], player: 0, pits: true, phase: 'live', track: { length: 5000, n: 2500, dip: [0], corners: [], def: { pit: [-300, -200, 260] } } } as unknown as Session;
    const tick = (): void => {
      sound.update(s, 1 / 60, false);
      b.ctx.currentTime += 1 / 60;
    };
    /** The panner of every engine there has been, newest last, and the gate, which is what the beat's depth plays on. */
    const pans = (): Node[] => b.nodes.filter(n => n.kind === 'pan' && ![...b.nodes].some(g => g.kind === 'gain' && g.to.has(n) && b.nodes.some(q => q.kind === 'source' && q.to.has(g) && (q.buffer as { rate?: number } | null)?.rate === 24000)));
    const depth = (): Node => b.nodes.find(n => n.kind === 'gain' && [...n.to].some(t => b.nodes.some(g => g.gain === t)))!;
    const gate = (): Node => b.nodes.find(g => depth().to.has(g.gain))!;
    return { ...b, sound, me, tick, pans, depth, gate };
  };

  it('holds the engine by the limiter in the lane, and lets it go outside', () => {
    const r = race();
    r.me.vx = 60;
    r.tick();
    expect(r.depth()).toBeUndefined();
    r.me.vx = PIT_LIMIT;
    r.tick();
    expect([(r.depth().gain as Param).value, (r.gate().gain as Param).value]).toEqual([0.34, 0.66]);
    expect([...r.pans()[0].to]).toEqual([r.gate()]);
    r.me.pit = null;
    r.tick();
    expect([(r.depth().gain as Param).value, (r.gate().gain as Param).value]).toEqual([0, 1]);
    expect([...r.pans()[0].to]).toEqual([r.gate()]);
  });

  it('puts whatever engine comes next through the same gate and nowhere else', () => {
    const r = race();
    r.tick();
    // Another engine, and then the same one again after a silence.
    r.me.entry.team = 'albion';
    r.tick();
    r.sound.stop();
    r.tick();
    expect(r.pans()).toHaveLength(3);
    for (const p of r.pans()) expect([...p.to]).toEqual([r.gate()]);
  });

  it.each([0, 2])('makes room for the crew over the radio when they are heard, and only then, with a driver who waits %f s after the board', waits => {
    const r = race();
    const pit = r.me.pit = { ...pitOf(WORK.tyres, 0, 0), left: 0.3 };
    const long = bake('radio').length;
    let [said, full] = [-1, 0];
    const heard: number[] = [];
    for (let n = 0; n < 300; n++) {
      if (pit.phase === 'stop' && (pit.left -= 1 / 60) <= 0) Object.assign(pit, { phase: 'out', gone: 0 });
      else if (pit.phase === 'out') pit.gone! += 1 / 60;
      if ((pit.gone ?? 0) > waits) r.me.x += 0.1;
      r.tick();
      const engine = [...r.nodes].find(g => g.kind === 'gain' && [...g.to].includes(r.pans()[0]))!.gain as Param;
      const now = (pit.gone ?? 0);
      if (said < 0 && r.made.some(q => q.length === long)) said = now;
      if (said >= 0 && now > said + 0.03 && now < said + 0.38) heard.push(engine.value / goOf(pit, 0).gain);
      else if (now > 2.6 && (said < 0 || now > said + 0.5)) full ||= engine.value;
      // Nowhere else is anything taken off it, with the words still to come least of all.
      if (now > 0.9 && said < 0) expect(engine.value / goOf(pit, 0).gain).toBeCloseTo(0.3 * 1.45, 3);
    }
    // As the board goes and a second later, or as much later as the car is.
    expect(said).toBeCloseTo(waits ? waits + 0.9 : 1.5, 1);
    expect(full).toBeGreaterThan(0);
    expect(heard.length).toBeGreaterThan(15);
    for (const v of heard) expect(v / full).toBeCloseTo(0.55, 3);
  });

  it('starts nothing of the crew while it is hushed, and goes on from there', () => {
    const r = race();
    r.tick();
    r.me.pit!.phase = 'stop';
    const run = (n: number): number => {
      const before = r.made.length;
      for (let k = 0; k < n; k++) {
        r.me.pit!.left -= 1 / 60;
        r.tick();
      }
      return r.made.length - before;
    };
    // The guns come on half a second in, while nothing may be heard.
    expect(run(20)).toBeGreaterThan(2);
    r.sound.hush(true);
    expect(run(30)).toBe(0);
    r.sound.hush(false);
    expect(run(60)).toBeGreaterThan(5);
  });
});

describe.each([0, 1, 2, 3])('the count to the go, whichever corner is the quick one (%i)', luck => {
  it.each(Object.entries(WORK))('is four calls, evenly, each higher than the last, and then nothing until the board: %s', (_, c) => {
    for (const [side, mood] of [[1, 'good'], [-1, 'good'], [1, 'perfect'], [-1, 'poor']] as const) {
      const list = cues(stopOf(c, 0, mood, side, luck));
      const T = stopTime(jobs(c));
      const calls = list.filter(q => q.noise === 'clear');
      expect(calls).toHaveLength(4);
      calls.forEach((q, k) => {
        expect(q.at).toBeCloseTo(T - 0.28 * (4 - k), 5);
        if (k) expect(q.rate).toBeGreaterThan(calls[k - 1].rate * 1.08);
        // Kept as it was written, whatever is done to the other recordings.
        for (const seed of [1, 7, 99]) expect(played(q, seed)).toEqual({ rate: q.rate, level: q.level, late: 0 });
      });
      expect(new Set(calls.map(q => q.pan)).size).toBe(4);
      expect(list.filter(q => q.noise === 'board').map(q => q.at)).toEqual([T - LETS]);
      expect(list.filter(q => q.at > calls[3].at && q.at < T - LETS).map(q => q.noise)).toEqual([]);
      // Each comes from whoever puts an arm up at that moment, and all four are up together at the end of it.
      const plan = planOf(c, side < 0);
      const high = (w: number, e: number): boolean => {
        const m = scene!({ e, T, plan, luck, dx: 0, dz: 0, togo: 0, go: 0, held: false, now: e }) as unknown as { asks: { left: P | null; right: P | null }[] };
        return [m.asks[w * 3].left, m.asks[w * 3].right].some(h => h !== null && h[1] > 1.75);
      };
      for (const q of calls) {
        const k = (q.pan > 0 ? 1 : 0) + (Math.abs(q.pan) > 0.6 ? 2 : 0);
        const w = side > 0 ? k : k ^ 1;
        expect(high(w, q.at - 0.1), `${w} at ${q.at.toFixed(2)}`).toBe(false);
        expect(high(w, q.at + 0.12), `${w} at ${q.at.toFixed(2)}`).toBe(true);
        expect(high(w, T - 0.01)).toBe(true);
      }
    }
  });
});

/** How strong a recording is from `from` seconds in, above 350 Hz or all of it, as an average over `long`. */
function strength(d: Float32Array, rate: number, from = 0, long = 9, above = 0): number {
  // Two gentle steps of a high-pass are enough to tell a thud from a ring.
  const k = above ? 1 / (1 + (2 * Math.PI * above) / rate) : 0;
  let [x1, y1, x2, y2, sum, n] = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < d.length; i++) {
    const a = above ? k * (y1 + d[i] - x1) : d[i];
    x1 = d[i];
    y1 = a;
    const b = above ? k * (y2 + a - x2) : a;
    x2 = a;
    y2 = b;
    if (i / rate < from || i / rate >= from + long) continue;
    sum += b * b;
    n++;
  }
  return n ? sum / n : 0;
}

it('has something in every sound of the work for a speaker that knows nothing below 350 Hz', () => {
  for (const n of ['hub', 'seat', 'slap', 'set', 'knock', 'board', 'bite', 'again', 'loosen', 'tighten', 'free', 'latch', 'click', 'ratchet'] as const) {
    const d = bake(n);
    expect(strength(d, 24000, 0, 9, 350) / strength(d, 24000), n).toBeGreaterThan(1 / 3);
  }
});

it('tells a nut that has not taken by what is heard: a bite that stops short, a shout, and a second one over everything else', () => {
  const c = car({});
  for (const luck of [0, 1, 2, 3]) for (const side of [1, -1] as const) {
    const w = change.countOf(luck).indexOf(4);
    const list = cues({ ...stopOf(c, 0, 'good', side, luck), snag: w });
    const plain = cues(stopOf(c, 0, 'good', side, luck));
    const [bite, oi, again] = (['bite', 'oi', 'again'] as const).map(n => list.filter(q => q.noise === n));
    expect([bite.length, oi.length, again.length]).toEqual([1, 1, 1]);
    // From one corner, one after another, and all of it in the time there was.
    expect(new Set([bite[0].pan, again[0].pan, oi[0].pan].map(Math.sign)).size).toBe(1);
    expect(bite[0].at).toBeLessThan(oi[0].at);
    expect(oi[0].at).toBeLessThan(again[0].at);
    const calls = (all: readonly Cue[]): number[] => all.filter(q => q.noise === 'clear' || q.noise === 'drop' || q.noise === 'board').map(q => q.at);
    expect(calls(list)).toEqual(calls(plain));
    // Six decibels over whatever else goes on during it, the car coming down apart.
    const [from, until] = [again[0].at, again[0].at + 0.3];
    const power = (q: Cue): number => {
      const d = bake(q.noise, 24000, q.take ?? 0);
      const at = Math.max(0, from - q.at) * q.rate;
      const long = Math.max(0, Math.min(until, q.at + d.length / 24000 / q.rate) - Math.max(from, q.at)) / (until - from);
      return strength(d, 24000, at, 0.3 * q.rate, 350) * (q.level * levelOf(q.noise)) ** 2 * long;
    };
    const rest = list.filter(q => q !== again[0] && q.noise !== 'drop' && q.at < until).reduce((sum, q) => sum + power(q), 0);
    expect(10 * Math.log10(power(again[0]) / rest), `${luck}`).toBeGreaterThan(6);
  }
});

it('takes the music down for the crew: all of it on the road, four tenths at the box, and back two seconds after the go', () => {
  for (const p of [null, { phase: 'in' }, { phase: 'in', drawn: false }, { phase: 'out' }, { phase: 'out', gone: 2 }]) expect(tuneOf(p)).toBe(1);
  // Through the go itself as well.
  for (const p of [{ phase: 'in', drawn: true }, { phase: 'stop' }, { phase: 'stop', drawn: true }, { phase: 'out', gone: 0 }, { phase: 'out', gone: 0.6 }]) expect(tuneOf(p)).toBeCloseTo(0.4, 6);
  for (let t = 0; t < 2.5; t += 1 / 60) {
    const by = tuneOf({ phase: 'out', gone: t + 1 / 60 }) - tuneOf({ phase: 'out', gone: t });
    expect(by).toBeGreaterThanOrEqual(0);
    expect(by).toBeLessThan(0.02);
  }
});

it('has a nut that takes the gun twice about one stop in five, at the front, seen and heard alike and at no cost', () => {
  const c = car({});
  const [T, plan] = [stopTime(jobs(c)), damage.planOf(c)];
  const offs = Array.from({ length: 700 }, (_, k) => k / 1000 - 0.35);
  const snags = offs.filter(off => change.snagOf(off, plan) >= 0);
  expect(snags.length / offs.length).toBeGreaterThan(0.12);
  expect(snags.length / offs.length).toBeLessThan(0.25);
  for (const luck of [0, 1, 2, 3]) expect(snags.some(off => change.luckOf(off) === luck)).toBe(true);
  // With anything broken there is enough to look at.
  for (const other of [WORK.nose, WORK.engine, WORK.corners]) expect(snags.some(off => change.snagOf(off, damage.planOf(other)) >= 0)).toBe(false);
  for (const luck of [0, 1, 2, 3]) {
    const off = snags.find(q => change.luckOf(q) === luck)!;
    const w = change.snagOf(off, plan);
    expect(w).toBeLessThan(2);
    const nut = change.HUBS[w];
    // How far off the nut the gun is: on it twice, and gone for good before that end of the car comes down.
    const gun = (e: number, snag: number): number => {
      const s = scene!({ e, T, plan, luck, snag, dx: 0, dz: 0, togo: 0, go: 0, held: false, now: e }) as unknown as Seen;
      return Math.hypot(s.wheels[w].gun.at[0] - nut[0], Math.abs(s.wheels[w].gun.at[2] - nut[2]) - 0.425);
    };
    const visits = (snag: number): number => {
      let n = 0;
      for (let e = 1.9; e < 3.3; e += 0.01) if (gun(e, snag) < 0.025 && gun(e - 0.01, snag) >= 0.025) n++;
      return n;
    };
    expect(visits(-1)).toBe(1);
    expect(visits(w)).toBe(2);
    expect(gun(change.lands(plan, T)[0], w)).toBeGreaterThan(0.025);
    const heard = (snag: number): number[] => cues({ ...stopOf(c, 0, 'good', 1, luck), snag }).filter(q => ['tighten', 'bite', 'again'].includes(q.noise)).map(q => q.at);
    expect(heard(w)).toHaveLength(5);
    expect(Math.max(...heard(w))).toBeLessThan(T - 1.3);
    expect(heard(-1)).toHaveLength(4);
  }
});

it('makes room in the engine for each call and for the car coming down, and for nothing else at the end of it', () => {
  const c = car({});
  const T = stopTime(jobs(c));
  const p: PitStop = { phase: 'stop', left: T, total: T, jobs: jobs(c), off: 0, late: 0, held: false };
  const at = (e: number): number => roomAt(Object.assign(p, { left: T - e }), c, 1);
  for (const q of cues(stopOf(c)).filter(q => q.noise === 'clear' || q.noise === 'drop')) expect(at(q.at + 0.05), `${q.noise} at ${q.at.toFixed(2)}`).toBeLessThan(0.75);
  expect(at(T - 0.05)).toBe(1);
  // Held up for somebody in the lane, with the clock standing in the middle of the last call.
  expect(at(T - 0.25)).toBeLessThan(0.75);
  p.held = true;
  expect(at(T - 0.25)).toBe(1);
  p.held = false;
  expect(at(2)).toBe(1);
});
