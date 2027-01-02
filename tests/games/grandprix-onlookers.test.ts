/** Whoever watches without a seat, and how the circuits' stands differ: that nobody sits with their back to the road, inside a wall or in the pits, and that no two circuits have the same stands. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SEASON, type CircuitId } from '../../src/games/grandprix/circuits';
import { nothingYet } from '../../src/games/grandprix/gl/aloft';
import { beside, Chunks, Soup, type V3 } from '../../src/games/grandprix/gl/build';
import { loadLand } from '../../src/games/grandprix/gl/land';
import { aboard, balconies, banks, mounds, places, raised, row, yard } from '../../src/games/grandprix/gl/onlookers';
import { BANK, sat, seating, SHEET, STEPS } from '../../src/games/grandprix/gl/seats';
import { covered, HOUSE } from '../../src/games/grandprix/gl/stands';
import { fromLine, laneOf, pitSide } from '../../src/games/grandprix/pits';
import { buildTrack, DS, type Track } from '../../src/games/grandprix/track';

interface Face { at: THREE.Vector3; n: THREE.Vector3; told: number }
/** The middle of every quad, which way it faces and what its finish says. */
const faces = (soup: Soup): Face[] => {
  if (soup.empty) return [];
  const g = soup.geometry();
  const [p, fin, index] = [g.getAttribute('position'), g.getAttribute('aFin'), g.index!];
  return Array.from({ length: index.count / 6 }, (_, k) => {
    const c = [0, 1, 2, 5].map(e => new THREE.Vector3().fromBufferAttribute(p, index.getX(k * 6 + e)));
    return { at: c[0].clone().add(c[1]).add(c[2]).add(c[3]).multiplyScalar(0.25), n: c[2].clone().sub(c[0]).cross(c[3].clone().sub(c[1])).normalize(), told: fin.getY(index.getX(k * 6)) };
  });
};
const of = (c: Chunks): Face[] => c.soups.flatMap(s => (s ? faces(s) : []));
/** From a place to the nearest point of the road. */
const toRoad = (t: Track, x: number, z: number): THREE.Vector3 => {
  const { i } = t.nearest(x, z);
  return new THREE.Vector3(t.x[i] - x, 0, t.z[i] - z);
};

describe('the stands of the season', () => {
  it('are not one stand sixteen times', () => {
    const all = SEASON.map(id => HOUSE[id]);
    expect(new Set(all.map(h => h.main)).size).toBeGreaterThan(4);
    expect(new Set(all.map(h => JSON.stringify([h.main, h.seats, h.paint]))).size).toBe(SEASON.length);
    // Scaffold put up for the weekend has no roof, and that is what the streets have.
    for (const id of ['monaco', 'adelaide', 'montreal'] as CircuitId[]) expect(covered(HOUSE[id].main), id).toBe(false);
  });

  it('tell the shader who sits where in numbers that never run into one another', () => {
    for (const full of [0.01, 0.04, 0.5, 0.93, 1]) for (const dim of [0, 0.3, 0.6, 1]) {
      const v = sat(full, dim);
      expect(Math.floor(v)).toBeGreaterThanOrEqual(1);
      expect(Math.abs(Math.floor(v) - Math.max(1, full * 100))).toBeLessThanOrEqual(1);
      expect(v).toBeLessThan(STEPS - 1);
    }
    for (const flip of [false, true]) {
      const people = new Soup();
      const points = [0, 8, 16, 24].map(x => ({ a: [x, 1, 0] as V3, b: [x, 5, flip ? 8 : -8] as V3 }));
      seating({ points, flip, rows: 8, colour: [0.1, 0.1, 0.1], full: () => 0.6, seed: 3, people, steel: new Soup() });
      const all = faces(people);
      const rows = all.filter(f => Math.abs(f.told) < STEPS - 1);
      expect(rows.length).toBeGreaterThan(8);
      for (const f of rows) expect(f.told < 0).toBe(flip);
      expect(all.some(f => Math.abs(f.told) >= STEPS && Math.abs(f.told) < SHEET)).toBe(true);
    }
  });
});

describe('the banks', () => {
  beforeAll(() => vi.stubGlobal('fetch', (url: string) => Promise.resolve(new Response(readFileSync(`${process.cwd()}${url}`)))));
  afterAll(() => vi.unstubAllGlobals());

  it('are thrown up clear of the pits, of the stands and of every other piece of road, and run out without a step', async () => {
    let made = 0;
    for (const id of ['silverstone', 'montmelo', 'kyalami', 'magnycours'] as CircuitId[]) {
      const [t, land] = [buildTrack(id), await loadLand(id)];
      const [L, all] = [laneOf(t), mounds(t, land)];
      made += all.length;
      expect(all.reduce((m, q) => m + (q.to - q.from) * DS, 0), id).toBeLessThanOrEqual(HOUSE[id].mounds! + (HOUSE[id].along ?? 0) + DS * all.length);
      for (const m of all) for (let i = m.from; i < m.to; i += 3) {
        const at = fromLine(t, ((i + t.n) % t.n) * DS);
        expect(m.side === pitSide(t) && at > L.open && at < L.shut, `${id} ${i}`).toBe(false);
        const [x, , z] = beside(t, i, m.side, 14, 0);
        for (const q of land.terraces) for (const p of [...q.front, ...q.back]) expect(Math.hypot(p[0] - x, p[1] - z)).toBeGreaterThan(12);
        const near = t.nearest(x, z).i;
        expect(Math.min(Math.abs(near - i), t.n - Math.abs(near - i)), `${id} ${i}`).toBeLessThan(40);
      }
      const m = all[0];
      for (let past = 0; past < 45; past += 0.5) for (let i = m.from - 4; i < m.to + 4; i++) {
        const y = raised(m, t.n, i, past);
        expect(Math.abs(raised(m, t.n, i, past + 0.5) - y)).toBeLessThan(0.35);
        expect(Math.abs(raised(m, t.n, i + 1, past) - y)).toBeLessThan(0.65);
        if (past < 2 || past > 40) expect(y).toBe(0);
      }
    }
    expect(made).toBeGreaterThan(6);
  }, 60000);

  it('are full of people who look at the road, stand on the grass behind the barrier, and leave a house alone', () => {
    const t = buildTrack('silverstone');
    // All of the country slopes up from the road, but there is a house on it.
    const landAt = (x: number, z: number): number => t.y[t.nearest(x, z).i] + Math.max(0, t.nearest(x, z).dist - 12) * 0.25 + 2;
    const at = beside(t, t.corners[0].apex, -t.corners[0].dir as 1 | -1, 9, 0);
    const free = (x: number, z: number): boolean => Math.hypot(x - at[0], z - at[2]) > 12;
    const crowd = (): Chunks => {
      const people = new Chunks(t);
      const metres = banks({ t, lite: false, people, things: new Chunks(t), flags: nothingYet(), landAt, free });
      expect(metres).toBeGreaterThan(300);
      return people;
    };
    const all = of(crowd());
    expect(all.length).toBeGreaterThan(300);
    for (const f of all) {
      expect(f.told).toBeGreaterThan(BANK);
      expect(f.told).toBeLessThanOrEqual(BANK + 100);
      const { i, dist } = t.nearest(f.at.x, f.at.z);
      expect(dist).toBeGreaterThan(Math.min(t.wallL[i], t.wallR[i]) + 1);
      expect(Math.hypot(f.at.x - at[0], f.at.z - at[2])).toBeGreaterThan(7);
    }
    // But for a few between two pieces of road, who can look at only one of them.
    expect(all.filter(f => f.n.dot(toRoad(t, f.at.x, f.at.z)) <= 0).length / all.length).toBeLessThan(0.03);
    // Their luck is the place's own: the same people every time, whoever else has thrown a dice before.
    expect(of(crowd()).map(f => f.at.toArray().join())).toEqual(all.map(f => f.at.toArray().join()));
  }, 30000);

  it('have a screen, cameras and stalls that face the road, none of them on the pits side', () => {
    const t = buildTrack('silverstone');
    const [things, shows] = [new Chunks(t), new Chunks(t)];
    const men: [V3, number][] = [];
    yard({ t, lite: false, things, shows, uv: [0, 0, 1, 1], landAt: (x, z) => t.y[t.nearest(x, z).i], free: () => true, man: (p, a) => men.push([p, a]), seated: () => true });
    const screens = of(shows);
    expect(screens).toHaveLength(2);
    expect(men.length).toBeGreaterThan(2);
    for (const f of screens) expect(f.n.dot(toRoad(t, f.at.x, f.at.z).normalize())).toBeGreaterThan(0.9);
    for (const [p, a] of men) {
      expect(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).dot(toRoad(t, p[0], p[2]).normalize())).toBeGreaterThan(0.9);
      expect(p[1] - t.y[t.nearest(p[0], p[2]).i]).toBeGreaterThan(3);
    }
  });

  it('and nothing of all that ever stands where the pits are', () => {
    // On open grass, where nothing but the pits themselves keeps it away.
    const open = { coverAt: () => 0, terraces: [], blocks: [], heightAt: () => 0 };
    for (const id of SEASON) {
      const t = buildTrack(id);
      const L = laneOf(t);
      const inPits = (i: number, side: number): boolean => {
        const u = fromLine(t, ((i + t.n) % t.n) * DS);
        return side === pitSide(t) && u > L.open && u < L.shut;
      };
      for (const { i, side } of places({ t, landAt: (x, z) => t.y[t.nearest(x, z).i], free: () => true }, 7, 3, () => 1)) expect(inPits(i, side), `${id} ${i}`).toBe(false);
      for (const m of mounds(t, open as never)) for (let i = m.from; i < m.to; i++) expect(inPits(i, m.side), `${id} bank ${i}`).toBe(false);
    }
  });
});

describe('those on a balcony or a boat', () => {
  it('are turned to whoever drives by', () => {
    const t = buildTrack('monaco');
    const people = new Chunks(t);
    // One front looks north and the next south, given from either end.
    const fronts = [[0, 20, -1], [20, 0, -1], [0, 20, 1], [20, 0, 1]].map(([p, q, out], k) => ({ p: [p, 0], q: [q, 0], out: [0, out], first: 5, floors: 5, i: k * 64 }));
    expect(balconies(fronts, people, new Chunks(t), 1)).toBe(60);
    for (const [k, f] of fronts.entries()) for (const q of faces(people.at(k * 64))) {
      expect(q.n.z * f.out[1]).toBeGreaterThan(0.9);
      expect(q.at.z * f.out[1]).toBeGreaterThan(0.2);
    }
    for (const to of [[30, 0], [-30, 5], [0, 40], [3, -40]] as [number, number][]) {
      const soup = new Soup();
      aboard(soup, 0, 1, 0, 4, to, 3);
      expect(faces(soup)[0].n.dot(new THREE.Vector3(to[0], 0, to[1]).normalize())).toBeGreaterThan(0.9);
    }
    const none = new Soup();
    row(none, [0, 0, 0], [0.1, 0, 0], 1, 1);
    expect(none.empty).toBe(true);
  });
});
