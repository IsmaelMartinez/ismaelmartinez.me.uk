import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CIRCUITS } from '../../src/games/grandprix/circuits';
import { createRig } from '../../src/games/grandprix/gl/camera';
import { createSignBoard, layOut } from '../../src/games/grandprix/gl/signal';
import { boxAt, fromLine, pitSide, pitWall, STAND } from '../../src/games/grandprix/pits';
import { callPit, createSession, putOnTrack, tickSession, type Session } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { createSignal, grown, GROWS, lapsFor, PAINT, SHOWN, SIGNAL, wordFor } from '../../src/games/grandprix/signal';
import { TEAMS } from '../../src/games/grandprix/teams';
import { buildTrack, DS } from '../../src/games/grandprix/track';
import { lineDriver } from './grandprix-policies';

const field = (id: keyof typeof CIRCUITS, laps: number): Session => {
  const s = createSession(buildTrack(id), { mode: 'race', laps, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 5, toll: 'tyres' });
  s.phase = 'live';
  s.lights = 5;
  return s;
};

describe('the board at the pit wall', () => {
  it('promises no lap to a car a lap down once the winner is home', () => {
    const s = field('montmelo', 5);
    const [t, me] = [s.track, s.cars[s.player]];
    putOnTrack(t, me, t.length - 150, 0);
    me.dist = t.length * 4 - 150;
    me.lap = 3;
    const word = (): unknown => wordFor(t, me, lapsFor(s.cars, s.player, s.laps));
    expect(word()).toMatchObject({ togo: 1 });
    s.cars[(s.player + 1) % 16].finished = 400;
    expect(word()).toBeNull();
    expect(lapsFor(s.cars, s.player, 0)).toBe(0);
  });
  it.each(['montmelo', 'montreal'] as const)('says the place and the laps that are left on every lap but the last, and never at the start, at %s', id => {
    const s = field(id, 3);
    const [t, me, drive] = [s.track, s.cars[s.player], lineDriver(0.9, false)];
    const board = createSignal();
    const told: { lap: number; togo: number; seconds: number; from: number }[] = [];
    let was = 0;
    for (let k = 0; k < 60 * 60 * 9 && !me.finished; k++) {
      tickSession(s, drive(s), 1 / 60);
      board.step(t, me, s.laps, 1 / 60);
      const u = boxAt(TEAMS[me.entry.team].rank) - fromLine(t, me.place.s);
      if (board.up && !was && board.word && !board.word.box) told.push({ lap: me.lap, togo: board.word.togo, seconds: 0, from: u });
      if (board.up > 0.99) {
        told.at(-1)!.seconds += 1 / 60;
        // It is the only thing on that wall that is meant for whoever is still to come.
        expect(u).toBeGreaterThan(-12);
      }
      was = board.up;
    }
    expect(me.finished).toBeGreaterThan(0);
    expect(told.map(q => q.togo)).toEqual([2, 1]);
    for (const q of told) {
      expect(q.from).toBeGreaterThan(SHOWN - 12);
      expect(q.seconds, 'time to read it in').toBeGreaterThan(2);
    }
  });

  it('tells whoever has called to come in, is not changed while it can be read, and is down for whoever is in the lane', () => {
    const s = field('montmelo', 6);
    const [t, me] = [s.track, s.cars[s.player]];
    const box = boxAt(TEAMS[me.entry.team].rank);
    const put = (u: number, d: number): void => {
      const at = (box - u + t.length) % t.length;
      putOnTrack(t, me, at, d);
      me.lap = box - u < 0 ? 1 : 2;
      me.dist = me.lap * t.length + at;
    };
    me.position = 7;
    put(200, 0);
    expect(wordFor(t, me, 6)).toEqual({ box: false, place: 7, togo: 4 });
    put(20, 0);
    expect(wordFor(t, me, 6)).toEqual({ box: false, place: 7, togo: 4 });
    expect(wordFor(t, me, 0)).toBeNull();
    const board = createSignal();
    put(200, 0);
    for (let k = 0; k < 60; k++) board.step(t, me, 6, 1 / 60);
    expect(board.up).toBe(1);
    me.position = 6;
    put(60, 0);
    board.step(t, me, 6, 1 / 60);
    expect(board.word).toEqual({ box: false, place: 7, togo: 4 });
    callPit(s);
    expect(me.boxing).toBe(true);
    put(180, 0);
    board.step(t, me, 6, 1 / 60);
    expect(board.word).toEqual({ box: true });
    // On the other side of the wall there is no need to be told.
    put(60, pitSide(t) * (pitWall(t, box - 60) + 4));
    expect(wordFor(t, me, 6)).toBeNull();
    for (let k = 0; k < 30; k++) board.step(t, me, 6, 1 / 60);
    expect(board.up).toBe(0);
  });

  it.each(Object.keys(CIRCUITS) as (keyof typeof CIRCUITS)[])('hangs on the lane\'s side of the wall over everybody\'s head, with nothing in front of it from the road, whoever\'s it is, at %s', id => {
    const t = buildTrack(id);
    const side = pitSide(t);
    const wide = SIGNAL.half * Math.cos(SIGNAL.turn);
    expect(SIGNAL.o - wide).toBeGreaterThan(0);
    // What is beyond the stands is over the lane, and high enough for whoever is in that.
    if (SIGNAL.o + wide > STAND) expect(SIGNAL.up).toBeGreaterThan(1.4);
    /** A box's own axes: along the road there, and out from the wall. */
    const frame = (rank: number) => {
      const i = Math.floor(((boxAt(rank) + t.length) % t.length) / DS);
      return { i, wall: pitWall(t, boxAt(rank)), at: (x: number, o: number): [number, number] => [t.x[i] + t.tx[i] * x - t.tz[i] * side * (pitWall(t, boxAt(rank)) + o), t.z[i] + t.tz[i] * x + t.tx[i] * side * (pitWall(t, boxAt(rank)) + o)] };
    };
    const ranks = Object.values(TEAMS).map(q => q.rank);
    const stands = ranks.map(frame);
    const hidden = new Set<string>();
    for (const rank of ranks) {
      const own = frame(rank);
      for (const far of [60, 45, 30, 15]) for (const d of [-0.7, 0, 0.6]) for (const eye of [1, 2.4]) {
        const i = (own.i - Math.round(far / DS) + t.n) % t.n;
        const from = [t.x[i] - t.tz[i] * side * d * t.half, t.z[i] + t.tx[i] * side * d * t.half];
        // As large as it is seen on an upright phone, and at its own size.
        for (const k of [1, grown(far, 1.02)]) for (const across of [-0.9 * k, 0.9 * k]) for (const up of [SIGNAL.up, SIGNAL.up + SIGNAL.tall * k]) {
          const to = own.at(SIGNAL.x + across * SIGNAL.half * Math.sin(SIGNAL.turn), SIGNAL.o - GROWS.over * (k - 1) + across * wide);
          for (let f = 0; f < 0.99; f += 0.005) {
            const [x, y, z] = [from[0] + (to[0] - from[0]) * f, eye + (up - eye) * f, from[1] + (to[1] - from[1]) * f];
            for (const q of stands) {
              const [dx, dz] = [x - t.x[q.i], z - t.z[q.i]];
              const [along, out] = [dx * t.tx[q.i] + dz * t.tz[q.i], (dz * t.tx[q.i] - dx * t.tz[q.i]) * side - q.wall];
              if (Math.abs(along - 1.5) < 1.8 && out > 0.3 && out < STAND && y < 2.9) hidden.add(`${rank}'s from ${far} m${k > 1 ? ', grown' : ''}`);
            }
          }
        }
      }
    }
    // The straight at Monaco is a bend, but there a car takes more than a second for the rest of the way.
    expect([...hidden].filter(q => id !== 'monaco' || !/60 m|45 m, grown/.test(q)), 'behind another stand').toEqual([]);
  });

  it.each([['a phone held upright', 0.46, 844], ['a phone on its side', 2.16, 390], ['a screen that is wide', 1.78, 900]] as const)('can be read for long enough at full speed from behind the car, two figures and all, on %s', (_, aspect, high) => {
    const short: string[] = [];
    // The narrowest there is with a figure on it.
    const least = Math.min(...layOut({ box: false, place: 12, togo: 10 }).filter(q => /\d/.test(q.sign)).map(q => (q.at[1] - q.at[0]) * SIGNAL.half * Math.cos(SIGNAL.turn)));
    for (const id of Object.keys(CIRCUITS) as (keyof typeof CIRCUITS)[]) {
      const s = field(id, 5);
      const [t, me] = [s.track, s.cars[s.player]];
      const box = boxAt(TEAMS[me.entry.team].rank);
      const rig = createRig();
      rig.view = 'chase';
      rig.camera.aspect = aspect;
      const i = Math.floor(((box + SIGNAL.x + t.length) % t.length) / DS);
      const out = pitSide(t) * (pitWall(t, box + SIGNAL.x) + SIGNAL.o);
      const foot = new THREE.Vector3(t.x[i] - t.tz[i] * out, t.y[i] + SIGNAL.up, t.z[i] + t.tx[i] * out);
      let seconds = 0;
      for (let u = 200; u > 0; u -= 78 / 60) {
        const at = (box - u + t.length) % t.length;
        putOnTrack(t, me, at, t.line[Math.floor(at / DS)]);
        me.vx = 78;
        rig.follow(t, me, 1 / 60, false);
        rig.camera.updateMatrixWorld();
        const { elements: e } = rig.camera.projectionMatrix;
        const far = foot.distanceTo(rig.camera.position);
        const k = grown(far, e[5]);
        const it_ = foot.clone().setY(foot.y + (SIGNAL.tall / 2) * k).project(rig.camera);
        const px = (metres: number): number => (metres * k * e[5] * high) / 2 / far;
        const [tall, wide] = [px((SIGNAL.tall / 2) * 0.88), px(least * 0.9)];
        if (Math.abs(it_.x) + (SIGNAL.half * k * e[0]) / far < 1 && it_.y + (SIGNAL.tall / 2) * k * e[5] / far < 1 && tall >= high * 0.014 && wide >= high * 0.0065) seconds += 1 / 60;
      }
      if (seconds < 0.8) short.push(`${id} ${seconds.toFixed(2)}`);
    }
    expect(short).toEqual([]);
  });

  describe('as it is written', () => {
    afterEach(() => void vi.unstubAllGlobals());
    it.each([1, -1] as const)('reads from left to right for whoever comes along, with the pits at %s, and the arrow points to them', side => {
      const c = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ actualBoundingBoxLeft: 40, actualBoundingBoxRight: 40, actualBoundingBoxAscent: 100, actualBoundingBoxDescent: 0 }) : () => undefined), set: () => true });
      vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => c }) });
      const it_ = createSignBoard(side);
      const read = (): { sign: string; at: number; low: boolean; turned: boolean }[] => {
        const [pos, uv] = [it_.mesh.geometry.getAttribute('position'), it_.mesh.geometry.getAttribute('uv')];
        return Array.from({ length: 6 }, (_, k) => k * 4).filter(k => pos.getZ(k) !== pos.getZ(k + 1)).map(k => {
          // Where it is seen: the crew's own group is a mirror image where the pits are on the left.
          const [a, b] = [pos.getZ(k) * side, pos.getZ(k + 1) * side];
          const [u, v] = [(uv.getX(k) + uv.getX(k + 1)) / 2, (uv.getY(k) + uv.getY(k + 2)) / 2];
          return { sign: 'PL0123456789BOX>'[Math.floor(u * 8) + 8 * Math.floor(v * 2)], at: (a + b) / 2, low: pos.getY(k) < -0.5, turned: b > a !== uv.getX(k + 1) > uv.getX(k) };
        }).sort((p, q) => Number(p.low) - Number(q.low) || p.at - q.at);
      };
      it_.write({ box: false, place: 12, togo: 7 });
      expect(read().map(q => q.sign).join('')).toBe('P12L7');
      expect(read().every(q => !q.turned)).toBe(true);
      it_.write({ box: true });
      expect(read().map(q => q.sign).join('')).toBe('BOX>');
      expect(read().slice(0, 3).every(q => !q.turned)).toBe(true);
      expect(read()[3].turned).toBe(side < 0);
      // The shader has the same figures as whoever works out how large it is seen, and is told how light it is; and it is all one draw.
      const look = it_.mesh.material as THREE.ShaderMaterial;
      expect(it_.mesh.children).toEqual([]);
      for (const n of [GROWS.from, GROWS.most, GROWS.over]) expect(look.vertexShader).toContain(n.toFixed(2));
      const lamp = createSignBoard(side, PAINT.rain);
      expect((lamp.mesh.material as THREE.ShaderMaterial).uniforms.lit.value).toBe(PAINT.rain);
      expect(Math.max(PAINT.rain, PAINT.dusk)).toBeLessThan(0.7 * PAINT.day);
      lamp.dispose();
      it_.dispose();
    });
  });
});
