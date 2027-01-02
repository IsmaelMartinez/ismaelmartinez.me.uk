import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { CIRCUITS, SEASON } from '../../src/games/grandprix/circuits';
import { buildTrack } from '../../src/games/grandprix/track';
import { profileTime, speedProfile } from '../../src/games/grandprix/car';
import { createSession, specFor, tickSession } from '../../src/games/grandprix/race';
import { newCareer, recordRound } from '../../src/games/grandprix/season';
import { medalTimes, medalFor, TRIAL_TEAM } from '../../src/games/grandprix/medals';
import { PLAYER } from '../../src/games/grandprix/teams';
import { boxAt, laneOffset, pitSide } from '../../src/games/grandprix/pits';
import { rains, wetRound } from '../../src/games/grandprix/weather';
import { seededRng } from '../../src/games/engine/math';
import { lineDriver } from './grandprix-policies';

describe('the weather', () => {
  it('rains where it rains, and always or never if asked to', () => {
    for (const id of SEASON) {
      expect(rains(id, CIRCUITS[id].rain - 0.001, 'auto')).toBe(CIRCUITS[id].rain > 0);
      expect(rains(id, CIRCUITS[id].rain, 'auto')).toBe(false);
      expect([rains(id, 0.999, 'wet'), rains(id, 0, 'dry')]).toEqual([true, false]);
    }
  });

  it('holds to its forecast for a round, and gives seasons different weather', () => {
    const years = Array.from({ length: 40 }, (_, k) => {
      const luck = seededRng(k + 1);
      const c = newCareer();
      const names = Object.keys(c.seats);
      return SEASON.map(id => {
        const wet = wetRound(c, id, 'auto');
        expect(wetRound(JSON.parse(JSON.stringify(c)), id, 'auto')).toBe(wet);
        // Another result, another sky over the next round.
        recordRound(c, names.map(n => ({ n, at: luck() })).sort((a, b) => a.at - b.at).map(q => q.n));
        return wet;
      });
    });
    const rainy = years.map(y => y.filter(Boolean).length);
    expect(new Set(years.map(y => y.join())).size).toBeGreaterThan(20);
    const mean = rainy.reduce((a, b) => a + b, 0) / years.length;
    const meant = SEASON.reduce((a, id) => a + CIRCUITS[id].rain, 0);
    expect(Math.abs(mean - meant)).toBeLessThan(1);
    expect(mean).toBeGreaterThan(1);
  });

  it.each(SEASON.map(id => [id]))('%s can be lapped in the wet, more slowly, for a medal', id => {
    const dry = buildTrack(id);
    const wet = buildTrack(id, true);
    expect(dry.water.some(v => v > 0)).toBe(false);
    expect(wet.water.some(v => v > 0.3)).toBe(true);
    const ideal = (t: typeof dry, rain: boolean): number => profileTime(t, speedProfile(t, specFor(TRIAL_TEAM, rain)));
    expect(ideal(wet, true)).toBeGreaterThan(ideal(dry, false) * 1.05);
    const s = createSession(wet, { mode: 'quali', laps: 1, entries: [{ driver: PLAYER, team: TRIAL_TEAM, player: true }], difficulty: 'rookie', seed: 1 });
    const drive = lineDriver(0.9, true);
    for (let k = 0; k < 40000 && s.phase !== 'done'; k++) tickSession(s, drive(s), 1 / 120);
    expect(s.phase).toBe('done');
    expect(medalFor(medalTimes(wet), s.cars[0].bestLap)).not.toBeNull();
  });
});

describe('the places', () => {
  it('puts the pits on the side they are really on', () => {
    const left = SEASON.filter(id => pitSide(buildTrack(id)) < 0);
    expect(left).toEqual(['kyalami', 'interlagos', 'montreal', 'magnycours']);
    for (const id of SEASON) {
      const t = buildTrack(id);
      expect(Math.sign(laneOffset(t, boxAt(3), boxAt(3)))).toBe(pitSide(t));
    }
  }, 30000);

  it.each(SEASON.map(id => [id]))('%s stands on its own piece of the map, and its road is dry land', id => {
    const raw = gunzipSync(readFileSync(new URL(`../../src/games/grandprix/assets/land/${id}.bin`, import.meta.url)));
    const size = raw.readUInt32LE(0);
    const head = JSON.parse(raw.toString('utf8', 4, 4 + size)) as { x0: number; z0: number; nx: number; nz: number; step: number; cell: number; cw: number; ch: number; sections: [string, string, number, number][] };
    const part = (name: string): [Buffer, number] => {
      const [, kind, count, at] = head.sections.find(q => q[0] === name)!;
      const wide = kind === 'u1' ? 1 : 2;
      const last = Math.max(...head.sections.map(q => q[3] + q[2] * (q[1] === 'u1' ? 1 : 2)));
      const from = raw.length - ((last + 3) & ~3) + at;
      return [raw.subarray(from, from + count * wide), count];
    };
    const [cover, cells] = part('cover');
    expect(cells).toBe(head.cw * head.ch);
    const t = buildTrack(id);
    let off = 0;
    for (let i = 0; i < t.n; i += 4) {
      const a = Math.floor((t.x[i] - head.x0) / head.cell);
      const b = Math.floor((t.z[i] - head.z0) / head.cell);
      expect(Math.min(a, b, head.cw - 1 - a, head.ch - 1 - b)).toBeGreaterThan(100);
      if (cover[b * head.cw + a] === 2) off++;
    }
    expect(off).toBe(0);
    // No lake stands over the road.
    const [level] = part('level');
    let over = -Infinity;
    for (let b = 0; b < head.nz; b++) {
      for (let a = 0; a < head.nx; a++) {
        const v = level.readInt16LE((b * head.nx + a) * 2);
        if (v <= -32768) continue;
        for (let i = 0; i < t.n; i += 5) {
          if (Math.hypot(t.x[i] - head.x0 - a * head.step, t.z[i] - head.z0 - b * head.step) < 45) over = Math.max(over, v / 10 - t.y[i]);
        }
      }
    }
    expect(over).toBeLessThan(-0.8);
    // And there is something to see from it. Kyalami lies in open veld, with a few farms and few roads.
    expect(part('buildings')[1]).toBeGreaterThan(id === 'kyalami' ? 300 : 1000);
    expect(part('roads')[1]).toBeGreaterThan(id === 'kyalami' ? 300 : 1000);
  });
});
