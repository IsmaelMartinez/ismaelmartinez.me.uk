import { describe, expect, it } from 'vitest';
import { TEAM_IDS, type TeamId } from '../../src/games/grandprix/teams';
import { TEMPER } from '../../src/games/grandprix/temper';
import { against, figure, TRAITS, traitOf, type Trait } from '../../src/games/grandprix/traits';
import { createChange, COMES, createStand, GOES, whole } from '../../src/games/grandprix/showcase';

const by = (k: Trait): TeamId[] => [...TEAM_IDS].sort((a, b) => traitOf(b, k) - traitOf(a, k));

describe('what the bars say of a car', () => {
  it('says what the car does, and agrees with what is said of it in words', () => {
    // The fastest with the most grip, the fast one on the straights, the first out of a slow corner, the slowest of all.
    expect([by('top')[0], by('grip')[0], by('pull')[0], by('agile')[0], by('calm')[0]]).toEqual(['albion', 'albion', 'verdant', 'verdant', 'didcot']);
    expect(by('top').indexOf('rossa')).toBeLessThan(3);
    expect(by('agile').at(-1)).toBe('rossa');
    expect(by('calm').at(-1)).toBe('azur');
    // Soft and slow to turn in, but not short of power: two others pull less.
    expect(by('calm')[1]).toBe('emerald');
    expect(by('agile').slice(-2)).toEqual(['emerald', 'rossa']);
    expect(by('pull').slice(0, 5)).toContain('emerald');
    expect([by('top').at(-1), by('grip').at(-1)]).toEqual(['faenza', 'faenza']);
    // Somewhere between seventy and ninety metres a second, which is what such a car did.
    for (const t of TEAM_IDS) expect(figure.top(t)).toBeGreaterThan(300);
  });

  it('follows the figures a car is driven by, and fills the bar for the best of them', () => {
    for (const k of TRAITS) {
      const all = TEAM_IDS.map(t => traitOf(t, k));
      expect(Math.max(...all), k).toBeCloseTo(1, 9);
      // Two in a hundred at the end of a straight is no reason to show the slowest as broken down.
      expect(Math.min(...all), k).toBeGreaterThan(0.4);
    }
    const feel = TEMPER.tyrone.feel;
    const was = figure.calm('tyrone');
    try {
      TEMPER.tyrone.feel = { ...feel, rear: feel.rear + 0.05 };
      expect(figure.calm('tyrone')).toBeGreaterThan(was);
    } finally {
      TEMPER.tyrone.feel = feel;
    }
  });

  it('is measured against the car somebody has', () => {
    for (const k of TRAITS) for (const a of TEAM_IDS) {
      expect(against(a, a, k)).toBe(0);
      for (const b of TEAM_IDS) expect(against(a, b, k)).toBe(-against(b, a, k) || 0);
    }
    expect(against('albion', 'faenza', 'top')).toBe(1);
    expect(against('rossa', 'faenza', 'agile')).toBe(-1);
  });
});

describe('from one car to the next', () => {
  it('begins in the dark, and is in its place and in the light in little more than half a second', () => {
    const c = createChange();
    expect([c.dark, c.light]).toEqual([true, 0]);
    c.come();
    expect(c.light).toBe(0);
    expect(c.ahead).toBeLessThan(-1);
    let last = c.ahead;
    for (let t = 0; t < COMES; t += 0.02) {
      c.tick(0.02);
      // It rolls in and stops, and never goes back.
      expect(c.ahead).toBeGreaterThanOrEqual(last);
      last = c.ahead;
    }
    expect(c.light).toBe(1);
    expect(Math.abs(c.ahead)).toBeLessThan(0.01);
  });

  it('is dark only when the old car has gone, so that no car is seen to turn into another', () => {
    const c = createChange();
    c.come();
    c.tick(2);
    c.go();
    expect([c.light, c.ahead, c.dark]).toEqual([1, 0, false]);
    let light = 1;
    for (let t = 0; t < GOES + 0.01; t += 0.01) {
      if (c.dark) expect(c.light).toBe(0);
      expect(c.light).toBeLessThanOrEqual(light);
      light = c.light;
      // Whoever runs through them asks again on the way.
      c.go();
      c.tick(0.01);
    }
    expect(c.dark).toBe(true);
    expect(GOES).toBeLessThan(0.25);
  });

  it('jumps nowhere when it is sent away while it is still coming', () => {
    const c = createChange();
    c.come();
    c.tick(COMES * 0.3);
    const was = c.light;
    c.go();
    expect(Math.abs(c.light - was)).toBeLessThan(0.12);
  });
  it('goes on from where the car and the lamps are, however far they had come', () => {
    for (const come of [0.05, 0.186, 0.4, 0.7, 2]) {
      const c = createChange();
      c.come();
      c.tick(come);
      let was = [c.light, c.ahead, c.sweep];
      const here = was;
      c.go();
      [c.light, c.ahead, c.sweep].forEach((v, k) => expect(v, `${come}`).toBeCloseTo(here[k], 9));
      while (!c.dark) {
        c.tick(0.005);
        const now = [c.light, c.ahead, c.sweep];
        // Out of the light it only ever rolls on.
        expect(now[1]).toBeGreaterThanOrEqual(was[1]);
        expect(now[1] - was[1], `${come}`).toBeLessThan(0.6);
        was = now;
      }
      expect(c.light).toBe(0);
    }
  });

  it('moves nothing for whoever asked for that', () => {
    const c = createChange(true);
    c.come();
    for (let k = 0; k < 30; k++) {
      expect([c.ahead, c.sweep]).toEqual([0, 0]);
      c.tick(0.02);
    }
    c.go();
    c.tick(0.1);
    expect(c.ahead).toBe(0);
  });
  it('calls neither of two cars faster when their km/h read the same', () => {
    expect(against('emerald', 'faenza', 'top')).toBe(0);
    expect(against('albion', 'faenza', 'top')).toBe(1);
  });
});

describe('a car in the studio', () => {
  const room = { top: 0.1, foot: 0.3 };
  it('goes all the way round by hand, and to and fro by its nose when it is left alone', () => {
    const s = createStand(true);
    let round = 0;
    let last = s.turn;
    for (let k = 0; k < 40; k++) {
      s.drag(-0.1, 0.016);
      round += Math.atan2(Math.sin(s.turn - last), Math.cos(s.turn - last));
      last = s.turn;
    }
    expect(round).toBeGreaterThan(2 * Math.PI);
    s.look(1.7, room, 1);
    for (let t = 0; t < 60; t += 0.05) s.tick(0.05);
    for (let t = 0; t < 60; t += 0.05) {
      s.tick(0.05);
      expect(s.turn).toBeGreaterThan(0.35);
      expect(s.turn).toBeLessThan(1.3);
    }
  });

  it('comes nearer with two fingers, no nearer than it can stand, and back with the whole of it', () => {
    const s = createStand(true);
    s.hold(true);
    const at = (): number => (s.tick(1), s.look(1.7, room, 1).fov);
    const far = at();
    s.zoom(2);
    expect(at()).toBeLessThan(far * 0.6);
    s.zoom(50);
    expect(at()).toBeGreaterThan(far * 0.35);
    s.zoom(0.001);
    expect(at()).toBeCloseTo(far, 0);
  });

  it('turns by itself for nobody who asked for less movement, and by hand for them as well', () => {
    const s = createStand(true, true);
    const was = s.turn;
    for (let t = 0; t < 20; t += 0.05) s.tick(0.05);
    expect(s.turn).toBeCloseTo(was, 9);
    s.drag(-0.1, 0.016);
    expect(s.turn).not.toBe(was);
  });

  it('is seen from further off than at its box, which has a wall', () => {
    const off = (free: boolean): number => Math.hypot(...whole(1.2, 1.7, room, free).from);
    expect(off(true)).toBeGreaterThan(off(false) + 2);
  });
});
