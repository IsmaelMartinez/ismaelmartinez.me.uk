import { describe, it, expect } from 'vitest';
import { createRig } from '../../src/games/grandprix/gl/camera';
import { buildTrack } from '../../src/games/grandprix/track';
import { createSession, tickSession } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import type { CircuitId } from '../../src/games/grandprix/circuits';

const DT = 1 / 60;
const NO = { steer: 0, throttle: 0, brake: 0, boost: false };
const field = (id: CircuitId, demo: boolean) => createSession(buildTrack(id), { mode: 'race', laps: 99, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 3, demo });

describe('the director', () => {
  it.each(['monza', 'monaco', 'suzuka'] as const)('holds its shots at %s, and only jumps when it says so', id => {
    const s = field(id, true);
    s.phase = 'live';
    const rig = createRig();
    const me = s.cars[s.player];
    const was = rig.camera.position.clone();
    let cuts = 0;
    let since = 0;
    let shortest = Infinity;
    for (let f = 0; f < 60 * 60; f++) {
      for (let k = 0; k < 2; k++) tickSession(s, NO, DT / 2);
      was.copy(rig.camera.position);
      const cut = rig.tv(s.track, me, DT);
      // As the stage does on every cut: this is what once made each frame a new one.
      if (cut) rig.snap();
      if (cut) {
        if (cuts > 1) shortest = Math.min(shortest, since);
        cuts++;
        since = 0;
      } else expect(rig.camera.position.distanceTo(was)).toBeLessThan(3);
      since += DT;
    }
    expect(cuts).toBeGreaterThan(8);
    expect(cuts).toBeLessThan(40);
    expect(shortest).toBeGreaterThan(1);
  });

  it('salutes a winner in one shot', () => {
    const s = field('monza', true);
    s.phase = 'live';
    const rig = createRig();
    let cuts = 0;
    for (let f = 0; f < 120; f++) {
      tickSession(s, NO, DT);
      if (!rig.salute(s.track, s.cars[s.player], f * DT, DT)) continue;
      cuts++;
      rig.snap();
    }
    expect(cuts).toBe(1);
  });

  it.each(['monaco', 'monza'] as const)('opens a race at %s with one cut, clear of every car, and lands on the driving view', id => {
    const s = field(id, false);
    const rig = createRig();
    const me = s.cars[s.player];
    const was = rig.camera.position.clone();
    let cuts = 0;
    for (let f = 0; f <= 330; f++) {
      was.copy(rig.camera.position);
      if (rig.intro(s.track, me, f / 330)) {
        cuts++;
        rig.snap();
      } else expect(rig.camera.position.distanceTo(was)).toBeLessThan(0.35);
      for (const c of s.cars) {
        const dx = rig.camera.position.x - c.x;
        const dz = rig.camera.position.z - c.z;
        const along = Math.abs(dx * Math.cos(c.a) + dz * Math.sin(c.a));
        const beside = Math.abs(-dx * Math.sin(c.a) + dz * Math.cos(c.a));
        expect(along < 2.6 && beside < 1.15).toBe(false);
      }
    }
    expect(cuts).toBe(2);
    was.copy(rig.camera.position);
    rig.follow(s.track, me, DT, false);
    expect(rig.camera.position.distanceTo(was)).toBeLessThan(0.05);
  });

  it('rides in front of a winner in one shot, though every cut comes back to it', () => {
    const s = field('monza', true);
    s.phase = 'live';
    const rig = createRig();
    const me = s.cars[s.player];
    let cuts = 0;
    for (let f = 0; f < 240; f++) {
      for (let k = 0; k < 2; k++) tickSession(s, NO, DT / 2);
      if (rig.salute(s.track, me, f * DT, DT)) {
        cuts++;
        rig.snap();
      }
    }
    expect(cuts).toBe(1);
  });
});
