/** What the race itself sounds like, as far as it can be held without an ear: that a crash stays under full scale, and that a tow is heard. */
import { describe, expect, it } from 'vitest';
import type { GameAudio } from '../../src/games/engine/audio';
import { createSession } from '../../src/games/grandprix/race';
import { singleGrid } from '../../src/games/grandprix/season';
import { bent, CEILING, createRaceSound, KNEE } from '../../src/games/grandprix/sound';
import { buildTrack } from '../../src/games/grandprix/track';
import { browser, type Node, type Param } from './grandprix-speaker';

const LEVEL = 0.336;
function room() {
  const b = browser();
  const out = b.node('out');
  const sound = createRaceSound({ effectsBus: () => ({ ctx: b.ctx, out, level: LEVEL }) } as unknown as GameAudio, () => Promise.reject(new Error('none')));
  return { ...b, out, sound };
}
/** Whether every way from here leads to the speakers, and through a bender. One that leads nowhere is silent, which is no better. */
const held = (from: Node, out: Node, bender = false): boolean => (from === out ? bender : from.to.size > 0 && [...from.to].every(n => held(n as Node, out, bender || from.kind === 'bend')));

describe('a crash', () => {
  it('is as it was while it is quiet, and then bends over and never reaches full scale with the loudest of the records on top', () => {
    for (const x of [0, 0.1, -0.2, KNEE]) expect(bent(x)).toBe(x);
    let was = 0;
    for (let x = 0; x <= 4; x += 0.01) {
      expect(bent(x)).toBeGreaterThanOrEqual(was);
      expect(bent(-x)).toBeCloseTo(-bent(x), 10);
      was = bent(x);
    }
    expect(was).toBeLessThanOrEqual(CEILING);
    // The records peak at -0.4 dB and are played at 0.4, and the engine, knocked back, is a tenth.
    expect(CEILING + 0.4 * 10 ** (-0.4 / 20) + 0.1).toBeLessThan(1);
    expect(CEILING).toBeGreaterThan(0.5);
  });

  it('goes to the speakers by way of the bender, crack, weight and thump, and nothing of it round the side', () => {
    const r = room();
    r.sound.beep(false);
    const before = r.nodes.length;
    r.sound.hit(1, true);
    const made = r.nodes.slice(before).filter(n => n.kind === 'source' || n.kind === 'tone');
    expect(made.length).toBeGreaterThanOrEqual(5);
    for (const n of made) expect(held(n, r.out), n.kind).toBe(true);
  });
});

describe('a slipstream', () => {
  const race = () => {
    const r = room();
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: singleGrid('albion', 7), difficulty: 'pro', seed: 11 });
    const me = s.cars[s.player];
    s.phase = 'live';
    s.time = 30;
    Object.assign(me, { vx: 60, throttle: 1, rpm: 11000, gear: 4, shift: 0, surface: 'road' });
    for (const c of s.cars) if (c !== me) c.x += 5000;
    const run = (tow: number, frames = 60): void => {
      me.tow = tow;
      for (let n = 0; n < frames; n++) r.sound.update(s, 1 / 60, false);
    };
    run(0);
    const pan = r.nodes.find(n => n.kind === 'pan')!;
    const engine = r.nodes.find(n => n.kind === 'gain' && n.to.has(pan))!.gain as Param;
    const filter = r.nodes.find(n => n.kind === 'filter' && (n.frequency as Param).value === 420)!;
    const wake = (([...filter.to][0] as Node).gain as Param);
    return { run, engine, wake };
  };

  it('takes more than a third off the player\'s own engine and puts gusts of wind in its place, and nothing of them without one', () => {
    const r = race();
    const alone = r.engine.value;
    expect(r.wake.value).toBe(0);
    const heard: number[] = [];
    for (let n = 0; n < 120; n++) {
      r.run(1, 1);
      if (n > 60) heard.push(r.wake.value);
    }
    expect(r.engine.value / alone).toBeLessThan(0.65);
    expect(r.engine.value / alone).toBeGreaterThan(0.5);
    // It comes in gusts: never gone, and well over twice as loud at the top as at the bottom.
    expect(Math.min(...heard)).toBeGreaterThan(0);
    expect(Math.max(...heard)).toBeGreaterThan(Math.min(...heard) * 2.5);
  });

  it('lets go over a moment and not in one frame, when the car ahead is lost sight of all at once', () => {
    const r = race();
    const alone = r.engine.value;
    r.run(1);
    const towed = r.engine.value;
    r.run(0, 1);
    expect(r.engine.value - towed).toBeLessThan((alone - towed) * 0.2);
    r.run(0);
    expect(r.engine.value).toBeCloseTo(alone, 3);
    expect(r.wake.value).toBeCloseTo(0, 3);
  });
});
