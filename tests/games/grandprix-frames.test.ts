import { describe, expect, it, vi } from 'vitest';
import { seededRng } from '../../src/games/engine/math';
import { createPace, drawnSize, homeOf, keepHome, RUNGS, skipped, THRIFT } from '../../src/games/grandprix/frames';

/** Plays `seconds` on a 60 Hz screen, where a frame that takes `cost(rung)` waits for the next refresh, and for the one after at half the rate. */
function play(pace: ReturnType<typeof createPace>, seconds: number, cost: (rung: number) => number): number {
  let changes = 0;
  for (let t = 0; t < seconds;) {
    const dt = Math.max(pace.beat, Math.ceil(cost(pace.rung) * 60 - 1e-6)) / 60;
    if (pace.frame(dt)) changes++;
    t += dt;
  }
  return changes;
}

describe('the picture giving way to the frame rate', () => {
  it('leaves a machine that keeps up alone', () => {
    const pace = createPace();
    expect(play(pace, 60, () => 0.012)).toBe(0);
    expect(pace.rung).toBe(0);
  });

  it('is quick to find a rung that a slower one can hold', () => {
    const pace = createPace();
    // Half of it goes by the number of pixels.
    play(pace, 5, r => 0.009 + 0.012 * RUNGS[r].scale ** 2);
    expect(pace.rung).toBeGreaterThan(0);
    expect(pace.rung).toBeLessThan(RUNGS.length - 1);
    const held = pace.rung;
    expect(0.009 + 0.012 * RUNGS[held].scale ** 2).toBeLessThan(1 / 60);
  });

  it('does not mind one long frame now and then', () => {
    const pace = createPace();
    for (let k = 0; k < 3000; k++) pace.frame(k % 90 ? 1 / 60 : 0.1);
    expect(pace.rung).toBe(0);
  });

  it('judges nothing while a circuit is made ready', () => {
    const pace = createPace();
    pace.hold(true);
    expect(play(pace, 20, () => 0.05)).toBe(0);
    pace.hold(false);
    play(pace, 5, () => 0.05);
    expect(pace.rung).toBeGreaterThan(0);
  });

  it('climbs back after a hard stretch', () => {
    const pace = createPace();
    play(pace, 6, () => 0.03);
    expect(pace.rung).toBeGreaterThan(0);
    play(pace, 120, () => 0.012);
    expect(pace.rung).toBe(0);
  });

  it('does not go on hunting between a rung that holds and one that does not', () => {
    const pace = createPace();
    const changes = play(pace, 600, r => (r < 2 ? 0.02 : 0.014));
    expect(changes).toBeLessThan(16);
  });

  it('keeps the picture when the screen itself is what holds it to thirty', () => {
    const pace = createPace();
    play(pace, 12, () => 0.033);
    expect(pace.rung).toBe(0);
    // And hardly ever tries again.
    expect(play(pace, 600, () => 0.033)).toBeLessThan(20);
  });

  it('holds an even thirty when even the smallest picture is late, and says that the level is too much', () => {
    const pace = createPace();
    // Slow in proportion to what is drawn, and never under a sixtieth.
    const cost = (r: number): number => 0.016 + 0.024 * RUNGS[r].scale ** 2;
    play(pace, 20, cost);
    expect(pace.beat).toBe(2);
    expect(cost(pace.rung)).toBeLessThan(1 / 30);
    expect(pace.strain).toBeGreaterThan(5);
    // At a tenth of the load it finds its way back to every refresh.
    play(pace, 400, r => cost(r) / 10);
    expect(pace.beat).toBe(1);
    expect(pace.rung).toBe(0);
  });

  it('does not blame the level when it is the screen that is slow', () => {
    const pace = createPace(3);
    play(pace, 120, () => 0.033);
    expect(pace.strain).toBe(0);
    // And an even thirty that is easily kept is no reason to draw less.
    expect(pace.rung).toBeLessThan(4);
  });

  it('leaves a 50 Hz screen at fifty', () => {
    const pace = createPace();
    for (let k = 0; k < 5000; k++) pace.frame(1 / 50 + (k % 2 ? 1e-4 : -1e-4));
    expect(pace.beat).toBe(1);
    expect(pace.rung).toBe(0);
  });

  it('draws an even thirty at half the rate, whatever the screen, and every refresh otherwise', () => {
    const thirty = createPace();
    play(thirty, 20, () => 0.033);
    expect(thirty.beat).toBe(2);
    for (const hz of [60, 90, 120, 144]) {
      for (const beat of [1, 2] as const) {
        const drawn: number[] = [];
        const least = beat === 2 ? thirty.least : createPace().least;
        let last = 0;
        // Four seconds of refreshes, none quite on time.
        for (let k = 1; k <= hz * 4; k++) {
          const now = k / hz + (k % 2 ? 4e-4 : -4e-4);
          if (skipped(least, now - last)) continue;
          drawn.push(now - last);
          last = now;
        }
        const rate = beat === 1 ? hz : 30;
        expect(drawn.length / 4, `${hz} Hz`).toBeGreaterThan(rate * 0.95);
        expect(drawn.length / 4, `${hz} Hz`).toBeLessThan(rate * 1.02);
        expect(Math.max(...drawn) - Math.min(...drawn)).toBeLessThan(0.002);
      }
    }
  });

  it('gives way again after a while in which nothing would have helped', () => {
    const pace = createPace();
    const cost = (r: number): number => 0.009 + 0.012 * RUNGS[r].scale ** 2;
    play(pace, 20, cost);
    const held = pace.rung;
    expect(held).toBeGreaterThan(0);
    play(pace, 12, () => 0.025);
    expect(pace.rung).toBe(0);
    play(pace, 60, cost);
    expect(pace.rung).toBe(held);
  });
});

/** The same, where the page works `work(thrift, rung)` seconds for a frame and the card keeps up with any picture. Says for how many seconds there was each rung. */
function slog(pace: ReturnType<typeof createPace>, seconds: number, work: (thrift: number, rung: number) => number): number[] {
  const rungs = RUNGS.map(() => 0);
  for (let t = 0; t < seconds;) {
    const own = work(pace.thrift, pace.rung);
    const dt = Math.max(pace.beat, Math.ceil(own * 60 - 1e-6)) / 60;
    pace.frame(dt, own);
    rungs[pace.rung] += dt;
    t += dt;
  }
  return rungs;
}

describe('a page that has more to do than the card', () => {
  it('leaves out work before it leaves out sharpness, and is at sixty again', () => {
    const pace = createPace(3);
    const rungs = slog(pace, 20, k => [0.019, 0.0175, 0.0155][k]);
    expect(pace.thrift).toBe(THRIFT.length - 1);
    expect(pace.beat).toBe(1);
    // Never a softer picture on the way, which would have been as much work.
    expect(rungs.slice(4)).toEqual([0, 0, 0]);
  });
  it('goes to an even thirty with the picture it has when there is too much of it whatever is left out, and tries for sixty without touching the picture', () => {
    const pace = createPace(3);
    const rungs = slog(pace, 300, k => 0.03 - 0.002 * k);
    expect(pace.beat).toBe(2);
    // But for one look at whether that would have helped.
    expect(rungs[4] + rungs[5] + rungs[6]).toBeLessThan(1.5);
    // That is for the level to answer for: one with less in it is less work.
    expect(pace.strain).toBeGreaterThan(200);
  });
  it('has the smaller picture all the same where the work turns out to be waiting for the card', () => {
    const pace = createPace(3);
    slog(pace, 20, (_, rung) => [0.03, 0.028, 0.026, 0.024, 0.02, 0.015, 0.014][rung]);
    expect([pace.rung, pace.beat]).toEqual([5, 1]);
  });
  it('has everything back once there is time for it', () => {
    const pace = createPace(3);
    slog(pace, 20, () => 0.018);
    expect(pace.thrift).toBeGreaterThan(0);
    slog(pace, 200, () => 0.005);
    expect([pace.thrift, pace.beat, pace.rung]).toEqual([0, 1, 0]);
  });
});

describe('a few frames late all the time', () => {
  /** Every `n`th frame of a 60 Hz screen missed, unless `helped`. */
  const limp = (pace: ReturnType<typeof createPace>, seconds: number, missed: (k: number) => boolean, work: number, helped: () => boolean): void => {
    let k = 0;
    for (let t = 0; t < seconds; k++) {
      const dt = missed(k) && !helped() ? 2 / 60 : 1 / 60;
      pace.frame(dt, work);
      t += dt;
    }
  };
  it.each([['48 a second', (k: number) => k % 4 === 0], ['46 a second', (k: number) => [0, 3, 7, 10, 14, 17, 21].includes(k % 24)]] as const)('is seen to at %s, by less work or by a smaller picture', (_, missed) => {
    const work = createPace(3);
    limp(work, 15, missed, 0.013, () => work.thrift > 0);
    expect([work.thrift, work.rung, work.beat]).toEqual([1, 2, 1]);
    const card = createPace(3);
    limp(card, 9, missed, 0.004, () => card.rung > 3);
    expect(card.rung).toBeGreaterThan(3);
    // It tries for more now and then, and seldom once that has come to nothing.
    let sharp = 0;
    for (let k = 0; k < 200; k++) {
      limp(card, 1, missed, 0.004, () => card.rung > 3);
      sharp += Number(card.rung < 4);
    }
    expect(sharp).toBeLessThan(20);
    expect(card.beat).toBe(1);
  });
  it('is not made blurrier and sharper again where only the late ones have too much to do', () => {
    const changes = (late: (k: number) => boolean): number[] => {
      const pace = createPace(3);
      const seen = [3];
      for (let t = 0, k = 0; t < 25; k++) {
        const heavy = late(k);
        t += heavy ? 2 / 60 : 1 / 60;
        pace.frame(heavy && pace.beat === 1 ? 2 / 60 : pace.beat / 60, heavy ? 0.02 : 0.012);
        if (seen.at(-1) !== pace.rung) seen.push(pace.rung);
      }
      return seen;
    };
    expect(changes(k => k % 4 === 0)).toEqual([3]);
    // By chance a third of them in some half second: it looks once whether a smaller picture is less work, and no more.
    for (let seed = 1; seed < 9; seed++) {
      const rng = seededRng(seed * 7919);
      expect(changes(() => rng() < 0.25).length, `${seed}`).toBeLessThanOrEqual(3);
    }
  });
  it('is left alone where nothing helps: no softer picture for good, and no thirty', () => {
    const pace = createPace(3);
    limp(pace, 60, k => k % 4 === 0, 0.004, () => false);
    expect([pace.rung, pace.beat]).toEqual([3, 1]);
  });
});

describe('a screen quicker than sixty', () => {
  /** Seconds on a phone of `hz` whose frames take `cost`. Says how many a second were drawn in the last ten, and the longest and the shortest gap among them. */
  const held = (hz: number, cost: number | ((rung: number) => number), seconds = 30, pace = createPace(3, true)): [rate: number, spread: number, pace: ReturnType<typeof createPace>] => {
    let last = 0;
    let free = 0;
    const gaps: number[] = [];
    for (let k = 1; k < hz * seconds; k++) {
      const now = k / hz;
      // A frame that is still being worked on lets the refresh go by.
      if (now < free - 1e-9 || skipped(pace.least, now - last)) continue;
      // Now and then one takes half as long again.
      free = now + (typeof cost === 'number' ? cost : cost(pace.rung)) * (k % 3 ? 1 : 1.5);
      pace.frame(now - last, 0.004);
      if (now > seconds - 10) gaps.push(now - last);
      last = now;
    }
    return [gaps.length / 10, Math.max(...gaps) - Math.min(...gaps), pace];
  };
  it('is drawn on sixty or seventy times a second and no more: the rest is heat', () => {
    expect(held(120, 0.004)[0]).toBeCloseTo(60, 0);
    expect(held(144, 0.004)[0]).toBeCloseTo(72, 0);
    expect(held(60, 0.004)[0]).toBeCloseTo(60, 0);
  });
  it('has all ninety of one that shows ninety if it can keep them up, and an even forty-five if it cannot', () => {
    expect(held(90, 0.004)[0]).toBeCloseTo(90, 0);
    const [rate, spread] = held(90, 0.0085);
    expect(rate).toBeCloseTo(45, 0);
    expect(spread).toBeLessThan(0.002);
  });
  it('works its way up to the sharpest picture at ninety as at sixty, and has everything back after a slow stretch', () => {
    for (const hz of [60, 90, 120]) expect(held(hz, 0.004, 60)[2].rung, `${hz}`).toBe(0);
    const pace = createPace(6, true);
    for (let k = 0; k < 300; k++) pace.frame(1 / 30, 0.02);
    expect(pace.thrift).toBe(2);
    held(90, 0.004, 400, pace);
    expect([pace.rung, pace.thrift]).toEqual([0, 0]);
  });
  it('does not have a sharper picture at the price of every other frame', () => {
    const [rate, , pace] = held(90, rung => (rung < 2 ? 0.0135 : 0.005), 200);
    expect(rate).toBeGreaterThan(85);
    expect(pace.rung).toBe(2);
    // Nor where it is only now and then that it has too much to do.
    expect(held(90, rung => (rung < 2 ? 0.0085 : 0.005), 200)[2].rung).toBe(2);
  });
  it('is left to a machine that stands on a desk', () => {
    expect(createPace().least).toBe(0);
  });
});

describe('the size it is drawn at', () => {
  it('follows the screen until that is too much', () => {
    expect(drawnSize(1280, 720, 1, 2, 3.7e6)).toEqual([1280, 720]);
    expect(drawnSize(844, 390, 3, 2, 3.7e6)).toEqual([1688, 780]);
    const [w, h] = drawnSize(1920, 1080, 2, 2, 3.7e6);
    expect(w * h).toBeLessThan(3.72e6);
    expect(w / h).toBeCloseTo(16 / 9, 2);
  });
});

describe('what a machine is known to manage', () => {
  it('is the rung it has held for half a minute, and not one it is only trying', () => {
    const pace = createPace(3);
    play(pace, 25, () => 1 / 60);
    expect(pace.home).toBe(null);
    // Sixty at the sharpest and no reason to come down.
    play(pace, 90, () => 1 / 60);
    expect([pace.rung, pace.home]).toEqual([0, 0]);
  });
  it('is never so far down that a smaller picture could not be tried, or a level that is too much would never be found out', () => {
    // Late on every rung but the smallest ones, and then every one of them as well.
    const once = createPace(3);
    play(once, 120, rung => (rung < 5 ? 1 / 40 : 1 / 60));
    expect(once.rung).toBeGreaterThan(3);
    expect(once.home).toBe(3);
  });
  it('is half way down for one that only managed thirty, so that its level is still found to be too much, and says nothing of one held back by something else', () => {
    const slow = createPace(3);
    play(slow, 20, rung => 1 / 24 / (1 + rung * 0.06));
    expect([slow.beat, slow.home]).toEqual([2, 3]);
    const again = createPace(slow.home!);
    play(again, 20, rung => 1 / 24 / (1 + rung * 0.06));
    expect(again.strain).toBeGreaterThan(5);
    const saving = createPace(3);
    play(saving, 20, () => 1 / 30);
    expect([saving.beat, saving.home]).toEqual([2, null]);
  });
  it('is kept for each level by itself, and rubbish is not believed', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    expect(homeOf('low', 3)).toBe(3);
    keepHome('low', 1);
    keepHome('high', 5);
    expect([homeOf('low', 3), homeOf('high', 0), homeOf('medium', 0)]).toEqual([1, 5, 0]);
    for (const bad of ['{', 'null', '{"low":9}', '{"low":"1"}', '{"low":1.5}']) {
      kept.set([...kept.keys()][0], bad);
      expect(homeOf('low', 3), bad).toBe(3);
    }
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('private'); }, setItem: () => { throw new Error('private'); } });
    expect(() => keepHome('low', 2)).not.toThrow();
    expect(homeOf('low', 3)).toBe(3);
    vi.unstubAllGlobals();
  });
});
