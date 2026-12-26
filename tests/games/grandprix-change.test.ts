import { describe, expect, it } from 'vitest';
import { createRig } from '../../src/games/grandprix/gl/camera';
import { createSession, tickSession } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { lineDriver } from './grandprix-policies';
import { buildTrack } from '../../src/games/grandprix/track';
import { GUN, OFF, ON, REACH, wheelOff, wheelwork, type P3 } from '../../src/games/grandprix/change';

const CORNERS = [{ rear: false, y: 0.325, r: 0.325, half: 0.16 }, { rear: true, y: 0.335, r: 0.335, half: 0.225 }];
const STEP = 1 / 120;

/** How far a point is inside an upright wheel: positive is through the rubber. */
const inside = (p: P3, at: P3, r: number, half: number): number => Math.min(r - Math.hypot(p[0] - at[0], p[1] - at[1]), half - Math.abs(p[2] - at[2]));

describe.each(CORNERS)('a wheel change (rear: $rear)', ({ rear, y, r, half }) => {
  const at = (e: number) => wheelwork(e, 0, rear, y + (e > 0.7 ? 0.1 : 0), r, half, 1);

  it('hands over from the car to the crew and back in the same place', () => {
    const off = at(OFF + 1e-4);
    const on = at(ON - 1e-4);
    expect(wheelOff(OFF - 1e-4, 0)).toBe(false);
    expect(wheelOff(OFF + 1e-4, 0)).toBe(true);
    for (const w of [off.old!, on.fresh!]) {
      expect(Math.hypot(w.at[0], w.at[1] - y - 0.1, w.at[2])).toBeLessThan(0.002);
    }
    expect(at(ON + 1e-4).fresh).toBeNull();
  });

  it('never puts one wheel through the other, or the gun through either', () => {
    for (let e = 0.4; e < 4.4; e += STEP) {
      const c = at(e);
      if (c.old && c.fresh) {
        const [a, b] = [c.old, c.fresh];
        // Tipping over, it is taken as wide as it can be either way.
        const deep = half + (a.tip > 0 ? r - half : 0) * Math.sin((a.tip * Math.PI) / 2);
        const apart = Math.max(Math.abs(a.at[2] - b.at[2]) - half - deep, Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) - 2 * r);
        expect(apart, `wheels at ${e.toFixed(2)}`).toBeGreaterThan(-0.001);
      }
      const wheels = [c.old?.tip === 0 ? c.old.at : null, c.fresh?.at ?? null, wheelOff(e, 0) ? null : ([0, y + (e > 0.7 ? 0.1 : 0), 0] as P3)];
      for (const w of wheels) {
        if (!w) continue;
        for (let k = -GUN.nose; k <= GUN.tail; k += 0.05) {
          const p: P3 = [c.gun.at[0] + Math.sin(c.gun.turn) * k, c.gun.at[1], c.gun.at[2] + Math.cos(c.gun.turn) * k];
          // The socket belongs in the dish of the wheel, on the nut and nowhere else.
          if (Math.hypot(p[0] - w[0], p[1] - w[1]) < 0.02 && p[2] - w[2] > half * 0.7) continue;
          expect(inside(p, w, r + GUN.r * 0.8, half - 0.05), `gun at ${e.toFixed(2)}`).toBeLessThan(0.001);
        }
      }
    }
  });

  it('keeps every hand on the outside of the rubber and within reach of its owner', () => {
    for (let e = 0.6; e < 2.9; e += STEP) {
      const c = at(e);
      for (const [who, wheel] of [[c.puller, c.old?.tip === 0 ? c.old.at : null], [c.fitter, c.fresh?.at ?? null]] as const) {
        if (!who.hands) continue;
        for (const h of who.hands) {
          if (wheel) expect(inside(h, wheel, r, half)).toBeLessThan(0);
          expect(Math.hypot(h[0] - who.x, h[2] - who.z), `reach at ${e.toFixed(2)}`).toBeLessThan(REACH);
        }
      }
    }
  });
});

describe('the other cars', () => {
  it.each([['montmelo', false], ['spa', true], ['monaco', false]] as const)('drive without a shake at %s (wet: %s)', (id, wet) => {
    const s = createSession(buildTrack(id, wet), { mode: 'race', laps: 2, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 4 });
    s.phase = 'live';
    const last = s.cars.map(c => ({ a: c.a, turn: 0 }));
    let shakes = 0;
    let sharpest = 0;
    const idle = { ...lineDriver(0.9)(s) };
    const drive = lineDriver(0.9);
    // As drawn: sixty pictures a second, two steps to each, through the start and the first corners, where they are all in one another's way.
    for (let k = 0; k < 60 * 30; k++) {
      Object.assign(idle, drive(s));
      tickSession(s, idle, 1 / 120);
      tickSession(s, idle, 1 / 120);
      s.cars.forEach((c, q) => {
        if (q === s.player) return;
        const turn = Math.atan2(Math.sin(c.a - last[q].a), Math.cos(c.a - last[q].a)) * 60;
        if (turn * last[q].turn < 0 && Math.abs(turn - last[q].turn) > 0.5) shakes++;
        sharpest = Math.max(sharpest, Math.abs(turn));
        last[q] = { a: c.a, turn };
      });
    }
    // It was several times a second for every car before they had any weight sideways.
    expect(shakes).toBeLessThan(6);
    expect(sharpest).toBeLessThan(2.2);
  });
});

describe('the driver', () => {
  it('is only out of the picture when the camera is in the helmet', () => {
    const t = buildTrack('montmelo');
    const s = createSession(t, { mode: 'race', laps: 1, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1 });
    const me = s.cars[s.player];
    const rig = createRig();
    // Whoever drives from the cockpit still sees the film between races from outside.
    rig.view = 'cockpit';
    rig.follow(t, me, 1 / 60, false);
    expect(rig.seated(me)).toBe(true);
    for (let k = 0; k < 900; k++) {
      rig.tv(t, me, 1 / 60);
      expect(rig.seated(me)).toBe(false);
    }
    rig.box(me, 0.5, 1);
    expect(rig.seated(me)).toBe(false);
    for (const u of [0, 0.3, 0.5, 0.7]) {
      rig.intro(t, me, u);
      expect(rig.seated(me)).toBe(false);
    }
  });
});
