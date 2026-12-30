import { describe, expect, it, vi } from 'vitest';
import { createPace, drawnSize, homeOf, keepHome, RUNGS, skipped } from '../../src/games/grandprix/frames';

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
    for (const hz of [60, 90, 120, 144]) {
      for (const beat of [1, 2] as const) {
        const drawn: number[] = [];
        let last = 0;
        // Four seconds of refreshes, none quite on time.
        for (let k = 1; k <= hz * 4; k++) {
          const now = k / hz + (k % 2 ? 4e-4 : -4e-4);
          if (skipped(beat, now - last)) continue;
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
