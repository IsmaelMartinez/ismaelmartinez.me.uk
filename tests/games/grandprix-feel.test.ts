import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { airOver, bedsOf, blowAt, blowFrom, closeBy, createPassing, kerbHz, kerbOf, kerbSeen, makesWay, pushAt, revving, silent, thump } from '../../src/games/grandprix/feel';
import { attend, between, clearSide, createRig, HOMEWARD, type View } from '../../src/games/grandprix/gl/camera';
import { createSession, putOnTrack, type Racer } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { buildTrack, type Track } from '../../src/games/grandprix/track';
import { createTouch } from '../../src/games/grandprix/touch';

const DT = 1 / 60;
const dB = (v: number): number => 20 * Math.log10(v);
const still = { vx: 0, tow: 0, surface: 'road' as const, under: ['road', 'road', 'road', 'road'] as Racer['under'], place: { d: 6 } as Racer['place'], slide: 0, scrub: 0, spin: 0, lock: 0 };
const beds = (c: object, wet = false, inside = false, off = false) => bedsOf({ ...still, ...c }, wet, inside, off, silent());
const race = (id: 'montmelo' | 'monza' | 'monaco' = 'montmelo') => {
  const s = createSession(buildTrack(id), { mode: 'race', laps: 9, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 3 });
  s.phase = 'live';
  return s;
};
const TRACK = buildTrack('montmelo');
/** Puts somebody on the road, at speed. */
const put = (t: Track, c: Racer, at: number, d: number, v: number): void => {
  putOnTrack(t, c, (at + t.length) % t.length, d);
  Object.assign(c, { vx: v, vy: 0, lap: 1, gear: 5, pit: null });
};

describe('what is heard of the road', () => {
  it('tells a hundred kilometres an hour from two hundred and from three hundred and twenty', () => {
    const [slow, fast, flat] = [27.8, 55.6, 88.9].map(vx => beds({ vx }));
    for (const it of ['wind', 'road'] as const) {
      expect(dB(fast[it] / slow[it]), it).toBeGreaterThan(8);
      expect(dB(flat[it] / fast[it]), it).toBeGreaterThan(5);
    }
    // Where the speaker of a phone still has something to say, and climbing.
    expect(slow.windHz).toBeGreaterThan(600);
    expect(flat.windHz).toBeGreaterThan(slow.windHz * 1.8);
    // It takes the place of some of the engine and is not laid on top of it.
    expect(dB(airOver(88.9))).toBeLessThan(-1.5);
    expect(airOver(40)).toBe(1);
    expect(beds({ vx: 80 }, false, true).wind).toBeGreaterThan(beds({ vx: 80 }).wind);
  });

  it('has a sound of its own for a kerb, a slide in the dry and in the wet, and a tow', () => {
    const road = beds({ vx: 50 });
    expect(road.kerb).toBe(0);
    expect(beds({ vx: 50, surface: 'kerb' }).kerb).toBeGreaterThan(road.wind + road.road);
    // Two wheels on it is how a kerb is used, with the middle of the car still on the road.
    const two = (...on: number[]) => ({ ...still, vx: 50, under: [0, 1, 2, 3].map(w => (on.includes(w) ? 'kerb' : 'road')) as Racer['under'] });
    expect(beds(two(1, 3)).kerb).toBeGreaterThan(0);
    expect([two(1, 3), two(0, 2), two(3), two()].map(kerbOf)).toEqual([1, -1, 1, 0]);
    expect(kerbOf({ ...two(0, 2), surface: 'grass' })).toBe(0);
    // Quicker over it, quicker knocks for the ear; the eye is held at what sixty pictures a second can show.
    expect(kerbHz(80)).toBeCloseTo(2 * kerbHz(40), 6);
    expect(kerbSeen(30)).toBeGreaterThan(kerbSeen(15));
    expect(kerbSeen(95)).toBeLessThanOrEqual(12);
    for (const wet of [false, true]) {
      const at = (slide: number) => beds({ vx: 45, slide }, wet).slide;
      expect(at(0.15)).toBe(0);
      // A murmur first, while something can still be done about it.
      expect(at(0.35)).toBeGreaterThan(0);
      expect(at(0.35)).toBeLessThan(at(0.8) * 0.3);
      expect(at(0.8)).toBeGreaterThan(0.8);
    }
    expect(beds({ vx: 45, slide: 0.8 }, true).slideHz).toBeGreaterThan(2 * beds({ vx: 45, slide: 0.8 }).slideHz);
    expect(beds({ vx: 45, slide: 0.8 }, false, false, true).slide).toBe(0);
    expect(dB(beds({ vx: 80, tow: 0.9 }).wind / beds({ vx: 80 }).wind)).toBeLessThan(-4);
  });

  it('brings a car up close by and leaves the rest of the field as loud as it was', () => {
    expect(dB(closeBy(3))).toBeGreaterThan(6);
    expect(dB(closeBy(40))).toBeLessThan(0.1);
    expect(dB(makesWay(3))).toBeLessThan(-2);
    expect(makesWay(12)).toBe(1);
  });

  it('has the grid rev up as the lights come on, nobody in time with anybody else and nobody past the limiter', () => {
    const mean = (lights: number) => Array.from({ length: 600 }, (_, k) => revving(k % 5, lights, k / 20)).reduce((a, b) => a + b) / 600;
    expect(mean(5)).toBeGreaterThan(mean(0) + 2500);
    for (let k = 0; k < 24; k++) for (let c = 0; c < 20; c += 0.05) for (const lights of [0, 5]) {
      expect(revving(k, lights, c)).toBeGreaterThan(4000);
      expect(revving(k, lights, c)).toBeLessThan(13000);
    }
    expect(Math.abs(revving(1, 5, 3) - revving(2, 5, 3))).toBeGreaterThan(50);
  });
});

describe('going by', () => {
  /** What is heard while one car goes from 30 m ahead to behind, or the other way about. */
  const by = (mine: number, theirs: number, d: number, from: number, more?: (me: Racer, o: Racer, k: number) => void) => {
    const s = race();
    const t = s.track;
    const [me, o] = [s.cars[s.player], s.cars[s.player ? 0 : 1]];
    const heard: { side: number; much: number; gap: number }[] = [];
    let [a, b] = [500, 500 + from];
    const it = createPassing((side, much) => heard.push({ side, much, gap: b - a }));
    for (let k = 0; k < 240; k++) {
      put(t, me, a, 0, mine);
      put(t, o, b, d, theirs);
      more?.(me, o, k);
      it.step(t, [me, o], 0, DT);
      a += mine * DT;
      b += theirs * DT;
    }
    return heard;
  };

  it('rushes by once, on the right side, just before they are level, whoever is the faster', () => {
    for (const [mine, theirs, from] of [[75, 55, 30], [55, 75, -30]]) for (const d of [-2.6, 2.6]) {
      const heard = by(mine, theirs, d, from);
      expect(heard).toHaveLength(1);
      expect(heard[0].side).toBe(Math.sign(d));
      expect(Math.abs(heard[0].gap)).toBeLessThan(2.5);
      expect(Math.sign(heard[0].gap)).toBe(Math.sign(from));
    }
    expect(by(80, 40, 2.6, 30)[0].much).toBeGreaterThan(by(60, 54, 2.6, 8)[0].much * 1.3);
  });

  it('says nothing of a car that creeps by, is across the road, in the pits, or put somewhere else', () => {
    expect(by(60, 58, 2.6, 4)).toHaveLength(0);
    expect(by(75, 55, 7, 30)).toHaveLength(0);
    expect(by(75, 55, 2.6, 30, (_, o) => { o.pit = {} as never; })).toHaveLength(0);
    const s = race();
    const heard: number[] = [];
    const it = createPassing(k => heard.push(k));
    const pair = [s.cars[s.player], s.cars[s.player ? 0 : 1]];
    for (const at of [560, 440, 560]) {
      put(s.track, pair[0], 500, 0, 70);
      put(s.track, pair[1], at, 2, 50);
      it.step(s.track, pair, 0, DT);
    }
    expect(heard).toHaveLength(0);
  });

  it('does not flutter for two who swap places all the time', () => {
    let n = 0;
    const s = race();
    const [me, o] = [s.cars[s.player], s.cars[s.player ? 0 : 1]];
    const it = createPassing(() => n++);
    for (let k = 0; k < 180; k++) {
      const q = Math.sin(k * 0.35);
      put(s.track, me, 500, 0, 60);
      put(s.track, o, 500 + 2 * q, 2.2, 60 + 6 * Math.cos(k * 0.35));
      it.step(s.track, [me, o], 0, DT);
    }
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThanOrEqual(2);
  });
});

describe('what the picture does with a knock, the boost and a kerb', () => {
  it('knows which side a blow came from', () => {
    const s = race();
    const t = s.track;
    const [me, o] = [s.cars[s.player], s.cars[s.player ? 0 : 1]];
    const from = (d: number, gap: number): [number, number] => {
      put(t, me, 500, 0, 60);
      put(t, o, 500 + gap, d, 60);
      return blowFrom(t, me, [me, o], [0, 0]);
    };
    expect(from(1.9, 0)[1]).toBeLessThan(-0.95);
    expect(from(-1.9, 1)[1]).toBeGreaterThan(0.95);
    // Into the back of somebody, and somebody into the back of the player.
    expect(from(0.2, 4.6)[0]).toBeLessThan(-0.95);
    expect(from(0.2, -4.6)[0]).toBeGreaterThan(0.95);
    // Nobody near: whichever wall is.
    put(t, o, 900, 0, 60);
    for (const side of [-1, 1]) {
      const i = me.place.i;
      put(t, me, 500, side * ((side < 0 ? t.wallL : t.wallR)[i] - 1.2), 60);
      expect(blowFrom(t, me, [me, o], [0, 0])[1] * side).toBeLessThan(-0.9);
    }
  });

  /** The camera's place beside the car, ahead and to the right, frame by frame. */
  const follow = (view: View, each: (me: Racer, k: number, rig: ReturnType<typeof createRig>, o: Racer) => void, frames = 60) => {
    const s = race();
    const t = s.track;
    const [me, o] = [s.cars[s.player], s.cars[s.player ? 0 : 1]];
    const rig = createRig();
    rig.view = view;
    rig.camera.aspect = 1.78;
    attend(rig.camera, [me, o], me);
    const dir = new THREE.Vector3();
    return Array.from({ length: 90 + frames }, (_, k) => {
      put(t, me, 200 + k * 60 * DT, 0, 60);
      put(t, o, 900, 0, 60);
      each(me, k - 90, rig, o);
      rig.follow(t, me, DT, false);
      const [x, z] = [rig.camera.position.x - me.x, rig.camera.position.z - me.z];
      const [c, n] = [Math.cos(me.a), Math.sin(me.a)];
      rig.camera.getWorldDirection(dir);
      return { ahead: x * c + z * n, right: z * c - x * n, fov: rig.camera.fov, nod: dir.y };
    }).slice(90);
  };

  it('swings away from a knock at once, once, and is home in a quarter of a second', () => {
    for (const side of [-1, 1]) for (const view of ['chase', 'cockpit'] as const) {
      const path = (hit: boolean) => follow(view, (me, k, rig, o) => {
        put(TRACK, o, 200 + (k + 90) * 60 * DT, side * 1.9, 60);
        if (hit && k === 0) rig.kick(0.5);
      }, 40).map(q => q.right);
      const [with_, without] = [path(true), path(false)];
      const off = with_.map((v, k) => (v - without[k]) * -side);
      const most = Math.max(...off);
      expect(most).toBeGreaterThan(view === 'chase' ? 0.07 : 0.02);
      expect(most).toBeLessThan(view === 'chase' ? 0.13 : 0.05);
      expect(off.indexOf(most)).toBeLessThanOrEqual(4);
      expect(Math.min(...off)).toBeGreaterThan(-0.006);
      expect(Math.max(...off.slice(18).map(Math.abs))).toBeLessThan(0.006);
    }
    expect(blowAt(0)).toBe(0);
    expect(blowAt(0.05)).toBeCloseTo(1, 2);
    expect(blowAt(0.3)).toBe(0);
  });

  it('answers the boost within a tenth of a second', () => {
    const on = follow('chase', (me, k) => (me.boosting = k >= 0 && k < 40), 80);
    const off = follow('chase', me => (me.boosting = false), 80);
    expect(off[7].ahead - on[7].ahead).toBeGreaterThan(0.2);
    expect(on[7].fov - off[7].fov).toBeGreaterThan(4);
    // And home again, while it is still on.
    expect(off[60].ahead - on[60].ahead).toBeLessThan(0.03);
    expect(on[79].fov - off[79].fov).toBeGreaterThan(0.3);
    expect(pushAt(0.13)).toBeGreaterThan(0.95);
    expect(pushAt(1)).toBe(0);
  });

  it('nods over a kerb at a pace the eye can follow, and by very little', () => {
    const nods = (v: number): { turns: number; most: number } => {
      const [on, off] = [true, false].map(kerb => follow('chase', me => {
        me.surface = kerb ? 'kerb' : 'road';
        me.vx = v;
      }, 120).map(q => q.nod));
      const d = on.map((q, k) => q - off[k]);
      let turns = 0;
      for (let k = 2; k < d.length; k++) if (d[k - 1] > d[k - 2] && d[k - 1] >= d[k] && d[k - 1] > 0.0008) turns++;
      return { turns: turns / 2, most: Math.max(...d.map(Math.abs)) };
    };
    const [slow, fast] = [nods(25), nods(80)];
    expect(slow.turns).toBeGreaterThan(4.5);
    expect(slow.turns).toBeLessThan(8);
    expect(fast.turns).toBeGreaterThan(slow.turns * 1.5);
    expect(fast.turns).toBeLessThan(13);
    for (const q of [slow, fast]) expect(q.most).toBeLessThan(0.004);
    for (let u = 0; u < 3; u += 0.1) expect(thump(u)).toBeGreaterThanOrEqual(0);
  });
});

describe('the film after the flag', () => {
  it('rides with the player first, whatever place it was, on a side with nobody in the way', () => {
    const s = race('monza');
    const t = s.track;
    const [me, o] = [s.cars[s.player], s.cars[s.player ? 0 : 1]];
    for (const side of [-1, 1]) {
      const rig = createRig();
      attend(rig.camera, [me, o], me);
      let cuts = 0;
      for (let k = 0; k < 600; k++) {
        const at = 300 + k * 70 * DT;
        put(t, me, at, 0, 70);
        put(t, o, at + 3, side * 3, 70);
        me.finished = 100;
        if (rig.tv(t, me, DT)) {
          cuts++;
          rig.snap();
        }
        if (k * DT > HOMEWARD - 0.1) continue;
        const p = rig.camera.position;
        expect(p.distanceTo(new THREE.Vector3(me.x, me.y, me.z))).toBeLessThan(7);
        const over = (p.z - me.z) * Math.cos(me.a) - (p.x - me.x) * Math.sin(me.a);
        expect(over * side, 'on the free side').toBeLessThan(-1);
      }
      expect(cuts).toBeGreaterThan(1);
      expect(cuts).toBeLessThan(4);
    }
    // And it is over as soon as somebody comes to stand in front of the car.
    const rig = createRig();
    attend(rig.camera, [me, o], me);
    for (let k = 0; k < 240; k++) {
      put(t, me, 300 + k * 70 * DT, 0, 70);
      put(t, o, 300 + k * 70 * DT + (k < 170 ? 40 : 8), 0, 70);
      me.finished = 100;
      if (rig.tv(t, me, DT)) rig.snap();
      const near = rig.camera.position.distanceTo(new THREE.Vector3(me.x, me.y, me.z)) < 7;
      if (k < 168 || k > 175) expect(near, String(k)).toBe(k < 170);
    }
    me.finished = 0;
  });

  it('gives way to a car that slows down into the lens', () => {
    const s = race('monza');
    const t = s.track;
    const [me, o] = [s.cars[s.player], s.cars[s.player ? 0 : 1]];
    for (const side of [-1, 1]) {
      const rig = createRig();
      attend(rig.camera, [me, o], me);
      let [ahead, rode] = [45, 0];
      put(t, me, 300, -side * 1.5, 70);
      for (let k = 0; k < 300; k++) {
        // As quick as the player at the flag, and off the throttle a moment later: past the camera within two seconds.
        const v = k < 40 ? 70 : 40;
        ahead += (v - 70) * DT;
        put(t, me, 300 + k * 70 * DT, -side * 1.5, 70);
        put(t, o, 300 + k * 70 * DT + ahead, side * 1.5, v);
        me.finished = 100;
        if (rig.tv(t, me, DT)) rig.snap();
        const p = rig.camera.position;
        if (Math.hypot(p.x - me.x, p.z - me.z) < 8) rode++;
        expect(Math.hypot(p.x - o.x, p.z - o.z), `${side}, ${k}`).toBeGreaterThan(2.6);
      }
      expect(rode).toBeGreaterThan(40);
    }
    me.finished = 0;
  });

  it('knows a side that is free from one that is not', () => {
    const s = race('monza');
    const t = s.track;
    const [me, a, b] = s.cars.slice(0, 3);
    put(t, me, 400, 0, 60);
    put(t, a, 405, 3, 60);
    put(t, b, 900, -3, 60);
    expect(clearSide(t, me, [me, a, b])).toBe(-1);
    put(t, b, 380, -3, 72);
    // Not there yet, but by the end of it.
    expect(clearSide(t, me, [me, a, b])).toBe(0);
    expect(between(t, 480, -8, me, [me, a, b])).toBe(false);
    put(t, a, 430, 3, 60);
    expect(between(t, 480, 8, me, [me, a, b])).toBe(true);
  });
});

describe('what is felt in the hands', () => {
  const car = { vx: 60, surface: 'road' as Racer['surface'], under: ['road', 'road', 'road', 'road'] as Racer['under'], place: { d: 6 } as Racer['place'], gear: 5, shift: 0, boosting: false, slide: 0, rpm: 10000, pit: null };
  /** Every rumble and buzz of a second of this. */
  const second = (touch: ReturnType<typeof createTouch>, c: Partial<typeof car>) => {
    const felt: { force: number; ms: number; buzz: number }[] = [];
    for (let k = 0; k < 60; k++) {
      const f = touch.step({ ...car, ...c }, DT);
      if (f.force || f.buzz) felt.push({ ...f });
    }
    return felt;
  };

  it('is nothing on a road, a knock a block on a kerb, and a tremble that grows with a slide', () => {
    const touch = createTouch();
    expect(second(touch, {})).toHaveLength(0);
    const kerb = second(touch, { surface: 'kerb' });
    expect(kerb.length).toBeGreaterThan(10);
    expect(kerb.length).toBeLessThan(15);
    // A phone, which cannot be gentle, says it once.
    expect(kerb.filter(f => f.buzz)).toHaveLength(1);
    const [little, much] = [0.4, 0.9].map(slide => second(createTouch(), { slide }));
    expect(much[5].force).toBeGreaterThan(little[5].force * 1.4);
    // No gap to be felt between one and the next.
    expect(little.length * little[1].ms).toBeGreaterThan(1000);
    expect(second(touch, { gear: 6 })).toHaveLength(1);
  });

  it('puts a knock before all of it, and asks no phone for more than four a second', () => {
    const touch = createTouch();
    second(touch, {});
    expect(touch.event(1, 300)).toBeLessThanOrEqual(40);
    expect(touch.event(0.12, 40)).toBe(0);
    for (let k = 0; k < 17; k++) expect(touch.step({ ...car, surface: 'kerb', slide: 0.9 }, DT).force).toBe(0);
    let buzzes = 0;
    for (let k = 0; k < 120; k++) if (touch.step({ ...car, surface: k % 4 < 2 ? 'kerb' : 'road', boosting: k % 6 < 3 }, DT).buzz) buzzes++;
    expect(buzzes).toBeGreaterThan(3);
    expect(buzzes).toBeLessThanOrEqual(8);
  });
});
