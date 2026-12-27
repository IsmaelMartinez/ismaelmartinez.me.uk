import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { lateralGrip } from '../../src/games/grandprix/car';
import { CIRCUITS, SEASON, type CircuitId } from '../../src/games/grandprix/circuits';
import { createFx, shaded } from '../../src/games/grandprix/gl/fx';
import { GLANCE, REAR_ASPECT, aimed, mirrorUv } from '../../src/games/grandprix/gl/mirror';
import { repeats, warnedOf, wallEnd } from '../../src/games/grandprix/gl/pitlane';
import { forgetting } from '../../src/games/grandprix/gl/stage';
import { besides, boxAt, fromLine, goresOf, laneOf, lanePath, PIT_LIMIT, pitSide } from '../../src/games/grandprix/pits';
import { createSession, putOnTrack, tickSession, type Session } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { TEAMS } from '../../src/games/grandprix/teams';
import { buildTrack, type Track } from '../../src/games/grandprix/track';
import { lineDriver } from './grandprix-policies';

const alone = (t: Track): Session => {
  const s = createSession(t, { mode: 'race', laps: 3, entries: entriesOf(newCareer()).filter(e => e.player), difficulty: 'pro', pace: 0.76, seed: 3, toll: 'tyres' });
  Object.assign(s, { phase: 'live', time: 60 });
  return s;
};

describe.each(SEASON.filter(id => CIRCUITS[id as CircuitId].exit))('the way out at %s', id => {
  it('has a bend in it that asks something of the car and lets it go', () => {
    const t = buildTrack(id as CircuitId);
    const L = laneOf(t);
    const s = alone(t);
    const me = s.cars[s.player];
    const from = (L.out - 10 + t.length) % t.length;
    putOnTrack(t, me, from, pitSide(t) * lanePath(t, L.out - 10));
    Object.assign(me, { vx: PIT_LIMIT - 1, gear: 2, stops: 1 });
    me.pit = { phase: 'out', left: 0, total: 4, jobs: [], off: 0, late: 0, held: false };
    const bot = lineDriver();
    let most = 0;
    let there = false;
    for (let k = 0; k < 12 * 120 && !there; k++) {
      const u = fromLine(t, me.place.s);
      for (const e of tickSession(s, bot(s), 1 / 120)) expect(e.type).not.toBe('hit');
      if (u > L.out) most = Math.max(most, Math.abs(me.ay) / lateralGrip(me.spec, me.vx));
      there = u > L.on;
    }
    expect(there).toBe(true);
    expect(most).toBeGreaterThan(0.5);
    expect(most).toBeLessThan(0.95);
  });
});

describe('what stands along it', () => {
  it('counts down to the limit wherever the way in is long enough to be fast on', () => {
    const long = SEASON.filter(id => warnedOf(buildTrack(id as CircuitId)).length);
    expect(long).toEqual(expect.arrayContaining(['monza', 'suzuka', 'montmelo', 'silverstone']));
    expect(long).not.toContain('spa');
    for (const id of long) {
      const t = buildTrack(id as CircuitId);
      const all = warnedOf(t);
      for (const u of all) expect(u).toBeGreaterThan(goresOf(t).in.tip + 40);
      expect(all).toEqual([...all].sort((a, b) => a - b));
    }
  });

  it('shows the lamps again where the roads part and where they are one', () => {
    for (const id of SEASON) {
      const t = buildTrack(id as CircuitId);
      const [[a], [b]] = repeats(t);
      expect(a).toBeLessThan(wallEnd(t));
      expect(a).toBeGreaterThan(laneOf(t).out);
      expect(b).toBeGreaterThan(a + 10);
      expect(b).toBeLessThan(laneOf(t).on);
    }
  });

  it('lights them for a car beside or behind, and for no other', () => {
    const t = buildTrack('suzuka');
    const L = laneOf(t);
    const at = (u: number): number => (u + t.length) % t.length;
    const mine = L.out + 90;
    expect(besides(t, mine, 58, at(mine - 25), 0, 76)).toBe(true);
    expect(besides(t, mine, 58, at(mine), 0, 74)).toBe(true);
    expect(besides(t, mine, 58, at(mine + 40), 0, 76)).toBe(false);
    expect(besides(t, mine, 58, at(mine - 185), 0, 70)).toBe(false);
    expect(besides(t, mine, 58, at(mine - 25), pitSide(t) * (t.half + 4), 76)).toBe(false);
    expect(besides(t, L.out - 20, 28, at(L.out - 40), 0, 70)).toBe(false);
  });
});

describe('the mirrors on the way out', () => {
  /** Pixels of a 1080-line picture that a car takes up in the mirror of that side, some 285 of them wide; 0 when it is outside the glass. */
  const inGlass = (back: number, aside: number, glance: number): number => {
    const camera = new THREE.PerspectiveCamera(17, REAR_ASPECT, 0.3, 900);
    aimed(camera, { x: 0, y: 0, z: 0, a: 0 }, 0, glance);
    camera.updateMatrixWorld();
    const glass = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -1, 0, 1, -1, 0, 0, -0.5, 0, 0, 0.5, 0, 1, 1, 0, 0, 1]), 3));
    const uv = mirrorUv(glass).getAttribute('uv');
    const [from, to] = [uv.getX(2), uv.getX(0)].sort((a, b) => a - b);
    const xs = [-2.2, 2.2].flatMap(l => [-1, 1].map(w => new THREE.Vector3(-back + l, 0.5, aside + w).project(camera).x / 2 + 0.5));
    // Seen in a mirror, left is right: the picture is laid the other way about, and only how much of it shows matters here.
    const [lo, hi] = [Math.min(...xs), Math.max(...xs)];
    const shown = Math.max(0, Math.min(hi, Math.max(to, 1 - from)) - Math.max(lo, Math.min(from, 1 - to)));
    return (shown / 0.58) * 285;
  };
  it('show a car that is coming up beside, sooner and longer than they would straight back', () => {
    for (const side of [-1, 1]) {
      expect(inGlass(40, side * 12, side)).toBeGreaterThan(20);
      expect(inGlass(15, side * 12, side)).toBeGreaterThan(20);
      expect(inGlass(15, side * 12, 0)).toBeLessThan(20);
    }
    expect(Math.atan(GLANCE) * 57.3).toBeGreaterThan(10);
  });
});

describe('smoke in the box', () => {
  beforeAll(() => {
    const pen: unknown = new Proxy(() => pen, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(1 << 20) : pen), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) });
  });
  afterAll(() => vi.unstubAllGlobals());

  it('is in the shade where the box is', () => {
    const t = buildTrack('montmelo');
    const L = Math.hypot(1, 0.3);
    // The sun low behind the garages, then high over the road.
    const i = Math.round(((boxAt(3) + t.length) % t.length) / 2);
    const [ox, oz] = [-t.tz[i] * pitSide(t), t.tx[i] * pitSide(t)];
    expect(shaded(t, { x: ox / L, y: 0.3 / L, z: oz / L }, boxAt(3))).toBe(true);
    expect(shaded(t, { x: ox * 0.1, y: 0.99, z: oz * 0.1 }, boxAt(3))).toBe(false);
  });

  it('starts at the tyres and lies on the ground, and is no whiter than the shade it is in', () => {
    const t = buildTrack('montmelo');
    const s = alone(t);
    const me = s.cars[s.player];
    const box = boxAt(TEAMS[me.entry.team].rank);
    const i = Math.round(((box + t.length) % t.length) / 2) % t.n;
    const run = (low: number): { lying: number; far: number; bright: number } => {
      const sun = new THREE.Vector3(-t.tz[i] * pitSide(t), low, t.tx[i] * pitSide(t)).normalize();
      const fx = createFx(t, { sun, horizon: new THREE.Color(0.6, 0.65, 0.7), sunColor: new THREE.Color(1, 0.9, 0.8), mood: { power: 10, exposure: 1 } } as never, 1);
      putOnTrack(t, me, (box + t.length) % t.length, pitSide(t) * lanePath(t, box));
      Object.assign(me, { vx: 0, boxing: false });
      me.pit = { phase: 'stop', left: 0.2, total: 4, jobs: [{ part: 'tyres', seconds: 4 }], off: 0, late: 0, held: false };
      const cloud = fx.group.children.map(o => (o as THREE.Mesh).geometry).find(g => g?.getAttribute('aVel'))!;
      const [pos, vel, col] = ['aPos', 'aVel', 'aCol'].map(k => cloud.getAttribute(k));
      const seen = new Set<number>();
      const out = { lying: 0, far: 0, bright: 0 };
      const camera = new THREE.PerspectiveCamera();
      camera.position.set(me.x, me.y + 2, me.z);
      for (let k = 0; k < 90; k++) {
        tickSession(s, { steer: 0, throttle: 1, brake: 0, boost: false }, 1 / 60);
        fx.update(s.cars, s.player, 1 / 60, camera, false, false);
        for (let q = 0; q < vel.count; q++) if (vel.getW(q) < -7000 && !seen.has(q)) {
          seen.add(q);
          out.lying++;
          const [dx, dz] = [pos.getX(q) - me.x, pos.getZ(q) - me.z];
          const along = dx * Math.cos(me.a) + dz * Math.sin(me.a);
          out.far = Math.max(out.far, -along, Math.abs(dz * Math.cos(me.a) - dx * Math.sin(me.a)));
          out.bright += col.getX(q) + col.getY(q) + col.getZ(q);
        }
      }
      fx.dispose();
      return { ...out, bright: out.bright / out.lying };
    };
    const [dark, open] = [run(0.2), run(6)];
    expect(dark.lying).toBeGreaterThan(20);
    // The rear axle is a metre and three quarters behind the middle of the car.
    expect(dark.far).toBeLessThan(2.9);
    expect(dark.bright).toBeLessThan(open.bright * 0.6);
  });
});

it('lets go of what a lost card held without asking the new one to delete it', () => {
  const asked: string[] = [];
  class Card {
    deleteTexture(): void {
      asked.push('texture');
    }
    deleteBuffer(): void {
      asked.push('buffer');
    }
  }
  const gl = new Card();
  expect(() => forgetting(gl, () => {
    gl.deleteTexture();
    gl.deleteBuffer();
    throw new Error('on the way');
  })).toThrow('on the way');
  expect(asked).toEqual([]);
  gl.deleteTexture();
  expect(asked).toEqual(['texture']);
});
