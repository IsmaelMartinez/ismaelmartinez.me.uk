/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SEASON } from '../../src/games/grandprix/circuits';
import { createPhoto, createTripod, LENS, REACH, type Held } from '../../src/games/grandprix/photo';
import { createSession, putOnTrack, type Racer } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { HULL } from '../../src/games/grandprix/showcase';
import { STRINGS } from '../../src/games/grandprix/strings';
import { buildTrack, DS, groundY, locate } from '../../src/games/grandprix/track';

const T = STRINGS.en;
const field = (id: (typeof SEASON)[number]) => createSession(buildTrack(id), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'pro', seed: 1, toll: 'none' });

describe('a photograph', () => {
  it.each(SEASON)('is never taken from a wall, the ground or a car at %s, wherever the camera is pushed', id => {
    const s = field(id);
    const t = s.track;
    const me = s.cars[s.player];
    for (let k = 0; k < 24; k++) {
      // Close by a wall and with somebody alongside and behind.
      const at = (t.length * k) / 24;
      const i = Math.floor(at / DS) % t.n;
      putOnTrack(t, me, at, k % 2 ? 1.4 - t.wallL[i] : t.wallR[i] - 1.4);
      putOnTrack(t, s.cars[0], (at + 1) % t.length, me.place.d + (k % 2 ? 2.4 : -2.4));
      putOnTrack(t, s.cars[1], (at - 7 + t.length) % t.length, me.place.d);
      const tripod = createTripod(t, s.cars, me, [me.x - 6, me.y + 2, me.z], 60);
      for (let f = 0; f < 90; f++) {
        tripod.turn(0.35, Math.sin(f) * 0.4);
        tripod.closer(f % 30 < 15 ? 0.8 : 1.3);
        const [x, y, z] = tripod.spot().from;
        const name = `${at.toFixed(0)} m, ${f}`;
        const p = locate(t, x, z, me.place.i, { ...me.place });
        const over = y - groundY(t, p.s, p.d);
        expect(p.d, name).toBeGreaterThan(-t.wallL[p.i]);
        expect(p.d, name).toBeLessThan(t.wallR[p.i]);
        expect(over, name).toBeGreaterThan(0.2);
        expect(over, name).toBeLessThan(REACH.high + 0.3);
        for (const c of s.cars) {
          const [dx, dz] = [x - c.x, z - c.z];
          const ahead = dx * Math.cos(c.a) + dz * Math.sin(c.a);
          const out = Math.abs(dz * Math.cos(c.a) - dx * Math.sin(c.a));
          expect(ahead < HULL.ahead && ahead > -HULL.behind && out < HULL.half && y < c.y + HULL.tall, name).toBe(false);
        }
        expect(Math.hypot(x - me.x, y - me.y, z - me.z)).toBeLessThan(REACH.far + 1);
      }
    }
  });

  it('begins where the picture was, and moves by no more than it is pushed', () => {
    const s = field('monza');
    const me = s.cars[s.player];
    putOnTrack(s.track, me, 900, 0);
    s.cars.forEach((c, k) => c !== me && putOnTrack(s.track, c, 2000 + k * 20, 0));
    const from: [number, number, number] = [me.x - Math.cos(me.a) * 6, me.y + 2.2, me.z - Math.sin(me.a) * 6];
    const tripod = createTripod(s.track, s.cars, me, from, 90);
    const at = tripod.spot().from;
    expect(Math.hypot(at[0] - from[0], at[1] - from[1], at[2] - from[2])).toBeLessThan(0.05);
    expect(tripod.fov).toBe(LENS[1]);
    let was = at;
    for (let k = 0; k < 120; k++) {
      tripod.turn(0.05, 0);
      const now = tripod.spot().from;
      expect(Math.hypot(now[0] - was[0], now[2] - was[2])).toBeLessThan(1.2);
      was = now;
    }
  });
});

describe('the camera on its screen', () => {
  let frames: number[] = [];
  const still = vi.fn();
  const make = (cars: Racer[], more: Partial<Held> = {}) => {
    const s = field('monza');
    s.cars.forEach((c, k) => putOnTrack(s.track, c, k === s.player ? 900 : 2000 + k * 20, 0));
    const stage = { world: {}, busy: false, lost: false, renderer: { domElement: document.createElement('canvas') }, rig: { still, camera: { position: { x: s.cars[s.player].x - 5, y: s.cars[s.player].y + 2, z: s.cars[s.player].z }, fov: 60, aspect: 1.6 } }, frame: (_: unknown, __: unknown, dt: number) => void frames.push(dt) };
    return createPhoto(T, { stage: () => stage as never, track: s.track, cars: cars.length ? cars : s.cars, player: s.player, laps: 3, title: 'Monza', shine: false, back: () => {}, ...more });
  };
  beforeEach(() => {
    frames = [];
    still.mockClear();
    Element.prototype.setPointerCapture = () => {};
  });
  afterEach(() => vi.unstubAllGlobals());

  it('lets no time pass in the race, however long somebody looks', () => {
    const s = field('monza');
    const before = JSON.stringify(s.cars);
    const photo = make(s.cars);
    for (let k = 0; k < 60; k++) {
      photo.key('ArrowLeft');
      photo.frame(1 / 60, [0.5, 0.2, 0, -0.4]);
    }
    expect(frames).toHaveLength(60);
    expect(frames.every(dt => dt === 0)).toBe(true);
    expect(JSON.stringify(s.cars)).toBe(before);
  });

  it('goes round with one finger, closer with two apart, and by the lens', () => {
    const photo = make([]);
    const far = (): number => {
      photo.frame(1 / 60, []);
      const [from, to] = still.mock.lastCall!;
      return Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2]);
    };
    const poke = (type: string, id: number, x: number, y: number): void => {
      photo.el.querySelector('.gp-view')!.dispatchEvent(Object.assign(new Event(type), { pointerId: id, clientX: x, clientY: y }));
    };
    const first = far();
    const from = still.mock.lastCall![0];
    poke('pointerdown', 1, 100, 100);
    poke('pointermove', 1, 160, 100);
    expect(far()).toBeCloseTo(first, 1);
    expect(still.mock.lastCall![0]).not.toEqual(from);
    const was = far();
    poke('pointerdown', 2, 200, 100);
    poke('pointermove', 2, 240, 100);
    expect(far()).toBeLessThan(was);
    // To the right on the slider is closer, a longer lens.
    const slide = photo.el.querySelector('input')!;
    slide.value = '65';
    slide.dispatchEvent(new Event('input'));
    far();
    expect(still.mock.lastCall![2]).toBe(LENS[0] + LENS[1] - 65);
  });
});
