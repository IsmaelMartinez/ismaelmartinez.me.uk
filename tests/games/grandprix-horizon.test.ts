/** What tells one circuit from another at a glance: the hills on its horizon, its light, its earth, its city, its houses and what is parked there. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CIRCUITS, SEASON, type CircuitId } from '../../src/games/grandprix/circuits';
import { Soup, plinth, type V3 } from '../../src/games/grandprix/gl/build';
import { farCity } from '../../src/games/grandprix/gl/city';
import { STOREY, floorOf, furnish, storeys } from '../../src/games/grandprix/gl/cottage';
import { LIVING } from '../../src/games/grandprix/gl/houses';
import { CHURCHES } from '../../src/games/grandprix/gl/landmarks';
import { COVER, CROWDED, builtUp, coverTint, inside, loadLand, type Land } from '../../src/games/grandprix/gl/land';
import { airOver, BANDS, HILLS_FROM, ridges, THICKEST } from '../../src/games/grandprix/gl/skyline';
import source from '../../src/games/grandprix/gl/materials.ts?raw';
import type { Site } from '../../src/games/grandprix/gl/around';
import type { SkyRig } from '../../src/games/grandprix/gl/sky';
import { caravan, parkings, saloon, tent } from '../../src/games/grandprix/gl/visitors';
import { seededRng } from '../../src/games/engine/math';
import { fromLine, laneOf } from '../../src/games/grandprix/pits';
import { buildTrack, DS, type Track } from '../../src/games/grandprix/track';

const sky = { sun: new THREE.Vector3(0.5, 0.6, 0.3).normalize(), sunColor: new THREE.Color(1, 0.9, 0.8), horizon: new THREE.Color(0.6, 0.7, 0.8), mood: { power: 3, haze: 0.00036 } } as unknown as SkyRig;
const quads = (g: THREE.BufferGeometry): number => g.index!.count / 6;

beforeAll(() => vi.stubGlobal('fetch', (url: string) => Promise.resolve(new Response(readFileSync(`${process.cwd()}${url}`)))));
afterAll(() => vi.unstubAllGlobals());

describe('the horizon', () => {
  /** The highest that is seen that way, in degrees over the ground of the circuit, within `wide` degrees of a bearing. */
  const height = (land: Land, bearing: number, wide = 12): number => {
    const round = land.ridge.length / BANDS / 2;
    const eye = land.farAt(land.farX + ((land.farN - 1) * land.farStep) / 2, land.farZ + ((land.farN - 1) * land.farStep) / 2);
    let most = 0;
    for (let b = 0; b < BANDS; b++) for (let k = 0; k < round; k++) {
      const o = (b * round + k) * 2;
      if (land.ridge[o] && Math.abs((((k * 360) / round - bearing + 540) % 360) - 180) < wide) most = Math.max(most, (Math.atan2(land.ridge[o + 1] - eye, land.ridge[o] * 10) * 180) / Math.PI);
    }
    return most;
  };
  it.each<[CircuitId, string, number, number]>([
    ['montreal', 'Mont Royal', 273, 1.8], ['montmelo', 'the Montseny', 33, 2.5], ['mexico', 'the Ajusco', 219, 2.6], ['mexico', 'the volcanoes', 117, 2.3], ['monza', 'the Alps', 11, 2.2],
    ['suzuka', 'the mountains of Suzuka', 331, 2.2], ['adelaide', 'the ranges east of the city', 110, 2.8], ['estoril', 'the Serra de Sintra', 4, 3.5], ['hockenheim', 'the Odenwald', 56, 1.5], ['monaco', 'the Maritime Alps', 0, 8]
  ])('of %s has %s on it', async (id, _, bearing, least) => {
    expect(height(await loadLand(id), bearing)).toBeGreaterThan(least);
  });
  it('is flat at Silverstone, open to the sea at Monaco, and never hides a hill behind the ground that is drawn', async () => {
    expect(ridges(buildTrack('silverstone'), await loadLand('silverstone'), sky)).toBeNull();
    expect(height(await loadLand('monaco'), 160)).toBe(0);
    for (const id of SEASON) {
      const { ridge } = await loadLand(id);
      for (let k = 0; k < ridge.length; k += 2) if (ridge[k] && ridge[k] * 10 < HILLS_FROM - 400) throw new Error(`${id}: ${ridge[k]}`);
    }
  });
  it('is one small shape, half of it on a phone, furthest hills first, thickest at the foot, and gone in the rain', async () => {
    const land = await loadLand('mexico');
    const t = buildTrack('mexico');
    const [all, half] = [ridges(t, land, sky)!, ridges(t, land, sky, 2)!];
    expect(quads(all) * 2).toBeLessThan(18000);
    expect(quads(half)).toBeLessThan(quads(all) * 0.56);
    expect(ridges(buildTrack('mexico', true), land, sky)).toBeNull();
    const [p, veil, index] = [all.getAttribute('position'), all.getAttribute('veil'), all.index!];
    const far = (k: number): number => Math.hypot(p.getX(index.getX(k)), p.getZ(index.getX(k)));
    expect(far(0)).toBeGreaterThan(29000);
    expect(far(index.count - 1)).toBeLessThan(9000);
    let clearest = 1;
    const tops: Record<'near' | 'far', number[]> = { near: [], far: [] };
    for (let k = 0; k < p.count; k += 4) {
      const out = Math.hypot(p.getX(k), p.getZ(k));
      if (out > 30000) tops.far.push(veil.getX(k + 3));
      else if (out < 9000) tops.near.push(veil.getX(k + 3));
      expect(veil.getX(k)).toBeGreaterThanOrEqual(veil.getX(k + 3));
      expect(1 - veil.getX(k)).toBeGreaterThan((1 - veil.getX(k + 3)) * 0.5);
      expect(veil.getX(k + 3)).toBeLessThan(0.95);
      clearest = Math.min(clearest, veil.getX(k + 3));
    }
    expect(clearest).toBeLessThan(0.6);
    // The further off, the more of a hill the air has taken.
    expect(Math.min(...tops.far)).toBeGreaterThan(Math.min(...tops.near) + 0.1);
  });
  it('is never clearer than the land in front of it, which would be a snowfield or a lake then, and the land itself only grows paler', async () => {
    for (const id of SEASON) {
      const [t, land] = [buildTrack(id), await loadLand(id)];
      const haze = 0.00032 * (CIRCUITS[id].light?.haze ?? 1);
      const geo = ridges(t, land, { ...sky, mood: { ...sky.mood, haze } } as SkyRig, 6);
      if (!geo) continue;
      const [p, veil] = [geo.getAttribute('position'), geo.getAttribute('veil')];
      const [cx, cz] = [land.farX, land.farZ].map(v => v + ((land.farN - 1) * land.farStep) / 2);
      const eye = land.farAt(cx, cz);
      let near = 0;
      for (let k = 0; k < p.count; k++) {
        const out = Math.hypot(p.getX(k) - cx, p.getZ(k) - cz);
        const front = airOver(haze, HILLS_FROM, (p.getY(k) - eye) / out);
        near = Math.max(near, veil.getX(k) - front);
        if (veil.getX(k) < front - 1e-6) throw new Error(`${id}: ${veil.getX(k)} before ${front}`);
      }
      expect(near, id).toBeLessThan(0.45);
    }
    for (const slope of [0, 0.03, 0.1]) for (let far = 200; far < 12000; far += 200) expect(airOver(0.0004, far + 200, slope)).toBeGreaterThanOrEqual(airOver(0.0004, far, slope));
    expect(airOver(0.0019, 9000, 0)).toBeLessThanOrEqual(THICKEST);
    // In the shader's words, as it is for the land and the trees.
    const line = /float hazeDeep = (.*?);\s*float hazeAmt = \$\{[^?]*\? `(.*?)` :/s.exec(source)!;
    const [e, ease] = [Math.exp, /smoothstep\((0\.004), (0\.06), hazeDir\.y\)/.exec(source)!];
    const deep = new Function('fogDensity', 'vFogDepth', 'pow', `return ${line[1]};`)(0.0004, 2600, Math.pow) as number;
    const flat = new Function('exp', 'hazeDeep', `return ${line[2].replace(/\$\{THICKEST\.toFixed\(2\)\}/g, String(THICKEST))};`)(e, deep) as number;
    expect(flat).toBeCloseTo(airOver(0.0004, 2600, 0), 6);
    expect(source).toContain('hazeAmt *= 1.0 - ${(hills ? RELIEF : 0.45).toFixed(2)} * smoothstep(0.004, 0.06, hazeDir.y)');
    expect(Number(ease[2]) - Number(ease[1])).toBeCloseTo(0.056, 6);
  });
  it('has snow on the Alps and on the volcanoes and on nothing else', () => {
    expect(SEASON.filter(id => CIRCUITS[id].snow).sort()).toEqual(['mexico', 'monza']);
  });
});

describe('light and earth', () => {
  it('are nobody else’s', () => {
    const gap = (a: readonly number[], b: readonly number[]): number => Math.hypot(...a.map((v, k) => v - b[k]));
    for (const a of SEASON) for (const b of SEASON) {
      if (a >= b) continue;
      const [p, q] = [CIRCUITS[a], CIRCUITS[b]];
      const lights = [p, q].map(d => [...(d.light?.dome ?? [1, 1, 1]), ...(d.light?.horizon ?? [1, 1, 1]), d.light?.haze ?? 1, (d.light?.el ?? 40) / 20]);
      expect(gap(p.soil, q.soil) * 5 + gap(p.grass, q.grass) + (p.sky === q.sky ? gap(lights[0], lights[1]) : 1), `${a} ${b}`).toBeGreaterThan(0.2);
    }
  });
  it('are red and bare at Kyalami, and dark and green at Spa', () => {
    const red = (id: CircuitId): number => CIRCUITS[id].soil[0] / CIRCUITS[id].soil[1];
    expect(Math.max(...SEASON.map(red))).toBe(red('kyalami'));
    expect(red('kyalami')).toBeGreaterThan(2.5);
    expect(Math.min(...SEASON.map(id => CIRCUITS[id].bare))).toBe(CIRCUITS.spa.bare);
    const [k, s] = [coverTint(COVER.yard, 0.5, CIRCUITS.kyalami), coverTint(COVER.yard, 0.5, CIRCUITS.spa)];
    expect(k[0] / k[2]).toBeGreaterThan((s[0] / s[2]) * 1.8);
  });
  it('never take the sun far from where the sky’s picture has it', () => {
    const usual = { day: 44, soft: 38, gold: 13, rain: 30, dusk: 9 };
    for (const id of SEASON) expect(Math.abs((CIRCUITS[id].light?.el ?? usual[CIRCUITS[id].sky]) - usual[CIRCUITS[id].sky]), id).toBeLessThan(15);
  });
});

/** Enough of a site for whoever builds on it. */
const siteOf = (t: Track, land: Land, lite = false): Site & { made: THREE.BufferGeometry[]; took: [number, number][] } => {
  const made: THREE.BufferGeometry[] = [];
  const took: [number, number][] = [];
  return {
    t, land, lite, made, took, rng: seededRng(1), mats: {} as Site['mats'], box: { x0: -900, z0: -900, x1: 900, z1: 900 },
    add: g => (made.push(g), new THREE.Mesh(g)), groundAt: (x, z) => land.heightAt(x, z), clear: () => true, take: (x, z) => void took.push([x, z]), shade: () => {}, plant: () => {}
  };
};

describe('a city beside the circuit', () => {
  it('stands across the river from Montreal, west of Adelaide’s park, and nowhere in the country', async () => {
    const tallest = async (id: CircuitId, town: number, lite = false): Promise<{ x: number; z: number; up: number; n: number }> => {
      const [t, land] = [buildTrack(id), await loadLand(id)];
      const s = siteOf(t, land, lite);
      farCity(s, town);
      if (!s.made.length) return { x: 0, z: 0, up: 0, n: 0 };
      const p = s.made[0].getAttribute('position');
      let best = { x: 0, z: 0, up: 0 };
      for (let k = 0; k < p.count; k++) {
        const up = p.getY(k) - (inside(land, p.getX(k), p.getZ(k)) ? land.heightAt(p.getX(k), p.getZ(k)) : land.farAt(p.getX(k), p.getZ(k)));
        if (up > best.up) best = { x: p.getX(k), z: p.getZ(k), up };
      }
      return { ...best, n: s.made.reduce((q, g) => q + quads(g), 0) };
    };
    const [m, a] = [await tallest('montreal', 0.32), await tallest('adelaide', 0.6)];
    expect(m.up).toBeGreaterThan(180);
    expect(m.x).toBeLessThan(-2400);
    expect(Math.abs(m.z)).toBeLessThan(1000);
    expect(a.up).toBeGreaterThan(125);
    expect(a.x).toBeLessThan(-1200);
    expect((await tallest('montreal', 0.32, true)).n).toBeLessThan(m.n * 0.5);
    expect((await tallest('spa', 0.1)).n).toBe(0);
  });
  it('has no towers in its old streets that were built since', async () => {
    const tall = (await loadLand('adelaide')).blocks.filter(b => b.tall > 45);
    expect(tall).toHaveLength(0);
  });
  it('has no plain block of the map standing where a landmark is built in full', async () => {
    const built: [CircuitId, number, number][] = [['monaco', -416, 644], ['monaco', 14, 713], ['montreal', 46, -124], ['mexico', -1061, -281]];
    for (const [id, list] of Object.entries(CHURCHES)) for (const [x, z] of list) built.push([id as CircuitId, x, z]);
    expect(built.length).toBeGreaterThan(12);
    for (const [id, x, z] of built) {
      const near = (await loadLand(id)).blocks.filter(b => Math.hypot(...[0, 1].map(q => b.foot.reduce((sum, p) => sum + p[q], 0) / b.foot.length - [x, z][q])) < 9);
      expect(near.length, `${id} ${x} ${z}`).toBe(0);
    }
  });
  it('has streets and yards between its houses and not a lawn', () => {
    const land = { x0: 0, z0: 0, cw: 40, ch: 40, cell: 8, blocks: Array.from({ length: 36 }, (_, k) => { const [x, z] = [(k % 6) * 14, Math.floor(k / 6) * 14]; return { foot: [[x, z], [x + 9, z], [x + 9, z + 9], [x, z + 9]] as [number, number][], tall: 6, style: 0 }; }) };
    const among = builtUp(land as unknown as Land);
    expect(among(5 * 40 + 5)).toBeGreaterThan(CROWDED);
    expect(among(30 * 40 + 30)).toBe(0);
  });
});

describe('a house', () => {
  const slope = (x: number): number => x * 0.12;
  const foot = [[0, 0], [12, 0], [12, 8], [0, 8]];
  it('stands level on whole storeys, its floor never under the ground but by a whole one', () => {
    for (const [low, high] of [[0, 0], [2, 3.1], [5, 9.5], [-4, 3]]) {
      const floor = floorOf(low, high);
      expect(floor - low).toBeGreaterThan(0);
      expect(floor - low).toBeLessThan(STOREY + 0.26);
      expect(Math.abs(((high + 0.25 - floor) / STOREY) % 1)).toBeCloseTo(0, 6);
    }
    for (const tall of [1, 4, 5.8, 8.5, 12]) expect(storeys(tall) % STOREY).toBe(0);
  });
  it('has a foot that goes up to its floor all the way round', () => {
    const soup = new Soup();
    const floor = floorOf(slope(0), slope(12));
    for (let k = 0; k < 4; k++) plinth(soup, foot[k], foot[(k + 1) % 4], slope, 0.4, [1, 1, 1], 1, floor);
    const p = soup.geometry().getAttribute('position');
    const tops = new Map<string, number>();
    for (let k = 0; k < p.count; k++) { const at = `${p.getX(k).toFixed(2)},${p.getZ(k).toFixed(2)}`; tops.set(at, Math.max(tops.get(at) ?? -99, p.getY(k))); }
    for (const y of tops.values()) expect(y).toBeGreaterThanOrEqual(floor - 1e-4);
  });
  const furnished = (id: CircuitId, roll: number, free: (x: number, z: number) => boolean, lite = false): THREE.BufferAttribute | null => {
    const soup = new Soup();
    const coat: V3 = [0.9, 0.9, 0.9];
    furnish(soup, { foot, floor: 0.25, eaves: 6.25, top: 9, first: 0, turn: 1, ridge: true, roll, living: LIVING[id], coat, roof: [0.3, 0.1, 0.1] }, () => 0, free, lite);
    return soup.empty ? null : (soup.geometry().getAttribute('position') as THREE.BufferAttribute);
  };
  it('keeps its garden off the road, and has no more than a chimney on a phone', () => {
    for (let roll = 0.01; roll < 1; roll += 0.07) {
      const p = furnished('silverstone', roll, x => x > -3)!;
      for (let k = 0; k < p.count; k++) expect(p.getX(k)).toBeGreaterThan(-3.6);
      expect(furnished('silverstone', roll, () => true, true)!.count).toBeLessThanOrEqual(24);
      expect(furnished('silverstone', roll, () => true)!.count).toBeGreaterThan(60);
    }
  });
  it('is kept another way in each country', () => {
    const chimneys = (id: CircuitId): number => Array.from({ length: 60 }, (_, k) => furnished(id, (k + 0.5) / 60, () => true, true)).filter(Boolean).length;
    expect(chimneys('silverstone')).toBe(60);
    expect(chimneys('suzuka')).toBe(0);
    expect(chimneys('kyalami')).toBeLessThan(30);
  });
});

describe('what the people came in', () => {
  it('stands in rows off the road, clear of the pits, and by the hundred', async () => {
    const said: string[] = [];
    for (const id of SEASON) {
      const [t, land] = [buildTrack(id), await loadLand(id)];
      const box = { x0: Math.min(...t.x) - 330, x1: Math.max(...t.x) + 330, z0: Math.min(...t.z) - 330, z1: Math.max(...t.z) + 330 };
      const room = (x: number, z: number): boolean => inside(box, x, z, 10) && land.coverAt(x, z) !== COVER.water;
      const s = { ...siteOf(t, land), box };
      const spots = parkings(s, room);
      const few = parkings({ ...s, lite: true }, room);
      said.push(`${id} ${spots.length} ${few.length} ${spots.filter(p => p.kind !== 'car').length}`);
      expect(spots.length, id).toBeLessThan(480);
      expect(few.length, id).toBeLessThan(110);
      const L = laneOf(t);
      for (const p of spots) {
        const { i, dist } = t.nearest(p.x, p.z);
        if (i >= 0) expect(dist, id).toBeGreaterThan(24);
        const at = fromLine(t, i * DS);
        if (i >= 0 && at > L.open && at < L.shut) expect(dist, `${id} in the pits`).toBeGreaterThan(30);
      }
    }
    if (process.env.SAY) (await import('node:fs')).writeFileSync(process.env.SAY, said.join('\n'));
    expect(said.filter(q => Number(q.split(' ')[1]) > 150).length).toBeGreaterThan(9);
    expect(said).toContain('monaco 0 0 0');
  });
  it('is small enough to be drawn by the hundred, and stands on the ground', () => {
    for (const [make, most] of [[saloon, 60], [() => saloon(true), 32], [tent, 6], [caravan, 24]] as const) {
      const g = make();
      g.computeBoundingBox();
      expect(quads(g)).toBeLessThanOrEqual(most);
      expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.03);
      expect(g.boundingBox!.max.y).toBeLessThan(2.5);
    }
  });
});
