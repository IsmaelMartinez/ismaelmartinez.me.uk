/** The places as they were in 1992, and what is built there without two faces in one plane or a line too thin for a phone. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { SEASON, type CircuitId } from '../../src/games/grandprix/circuits';
import { FRONT, Soup } from '../../src/games/grandprix/gl/build';
import { garagesAt } from '../../src/games/grandprix/gl/garage';
import { buildHouse } from '../../src/games/grandprix/gl/house';
import { LIVING } from '../../src/games/grandprix/gl/houses';
import { COVER, loadLand, type Land } from '../../src/games/grandprix/gl/land';
import { shops } from '../../src/games/grandprix/gl/street';
import { buildTunnel } from '../../src/games/grandprix/gl/tunnel';
import { seededRng } from '../../src/games/engine/math';
import { pitSide } from '../../src/games/grandprix/pits';
import { buildTrack, DS } from '../../src/games/grandprix/track';

/** The faces of a soup: four corners each, and which way it faces. */
const facesOf = (soup: Soup): { at: THREE.Vector3[]; n: THREE.Vector3; thin: number }[] => {
  const g = soup.geometry();
  const [p, index] = [g.getAttribute('position'), g.index!];
  return Array.from({ length: index.count / 6 }, (_, k) => {
    const at = [0, 1, 2, 5].map(e => new THREE.Vector3().fromBufferAttribute(p, index.getX(k * 6 + e)));
    const n = at[2].clone().sub(at[0]).cross(at[3].clone().sub(at[1])).normalize();
    return { at, n, thin: Math.min(at[0].distanceTo(at[1]), at[1].distanceTo(at[2]), at[2].distanceTo(at[3]), at[3].distanceTo(at[0])) };
  });
};

describe('the country round a circuit in its year', () => {
  beforeAll(() => vi.stubGlobal('fetch', (url: string) => Promise.resolve(new Response(readFileSync(`${process.cwd()}${url}`)))));
  afterAll(() => vi.unstubAllGlobals());
  /** How much of what lies `out` metres from the road on both sides is wood. */
  const wooded = (id: CircuitId, land: Land, from: number, to: number, out: number): number => {
    const t = buildTrack(id);
    let [all, wood] = [0, 0];
    for (let s = from; s < to; s += 20) for (const side of [-out, out]) {
      const i = Math.floor(s / DS) % t.n;
      all++;
      wood += Number(land.coverAt(t.x[i] - t.tz[i] * side, t.z[i] + t.tx[i] * side) === COVER.wood);
    }
    return wood / all;
  };
  it('has forest shut in both of Hockenheim’s long straights, and a wood over Imola’s dip', async () => {
    const old = await loadLand('hockenheim');
    expect(wooded('hockenheim', old, 700, 2300, 50)).toBeGreaterThan(0.95);
    expect(wooded('hockenheim', old, 3000, 5300, 50)).toBeGreaterThan(0.9);
    expect(wooded('imola', await loadLand('imola'), 2400, 2860, 45)).toBeGreaterThan(0.85);
  });
  it('has the copper dome behind Mexico’s last corners, and nothing at Imola’s rail', async () => {
    const dome = (await loadLand('mexico')).marks.filter(m => m.kind === 'dome');
    expect(dome).toHaveLength(1);
    const near = (id: CircuitId, x: number, z: number): number => {
      const t = buildTrack(id);
      return Math.min(...Array.from({ length: t.n }, (_, i) => Math.hypot(t.x[i] - x, t.z[i] - z)));
    };
    expect(near('mexico', dome[0].x, dome[0].z)).toBeLessThan(900);
    for (const m of (await loadLand('imola')).marks) expect(near('imola', m.x, m.z), m.kind).toBeGreaterThan(40);
  });
  it('has fields round Kyalami and Silverstone, and none of the sheds of today', async () => {
    for (const [id, most] of [['kyalami', 350], ['silverstone', 150]] as const) {
      const areas = (await loadLand(id)).blocks.map(({ foot }) => Math.abs(foot.reduce((sum, p, k) => sum + p[0] * foot[(k + 1) % foot.length][1] - foot[(k + 1) % foot.length][0] * p[1], 0)) / 2);
      expect(areas.length, id).toBeGreaterThan(2);
      expect(Math.max(...areas), id).toBeLessThanOrEqual(most);
    }
  });
  it('is lived in as each country is: pink walls by the Mediterranean only, and São Paulo on the skyline', () => {
    const south = new Set<CircuitId>(['monaco', 'imola', 'monza']);
    for (const id of SEASON) expect([...LIVING[id].homes, ...LIVING[id].blocks].includes(FRONT.plaster), id).toBe(south.has(id));
    const [share, , tall] = LIVING.interlagos.towers;
    for (const id of SEASON) if (id !== 'interlagos') {
      expect(LIVING[id].towers[0], id).toBeLessThan(share);
      expect(LIVING[id].towers[2], id).toBeLessThan(tall);
    }
  });
});

describe('what stands there', () => {
  it('has no two faces in one plane at the mouths of the tunnel, which would take turns pixel by pixel', () => {
    const t = buildTrack('monaco');
    const [soup, fronts] = [new Soup(), new Soup()];
    buildTunnel(t, () => soup, () => fronts, () => false);
    const all = [...facesOf(soup), ...facesOf(fronts)];
    const ends = t.def.tunnel!.map(u => Math.round(u / DS));
    /** Upright faces a car sees on the way in, near either end. */
    const seen = all.filter(f => Math.abs(f.n.y) < 0.1 && ends.some(i => f.at.some(p => Math.hypot(p.x - t.x[i], p.z - t.z[i]) < 14)));
    expect(seen.length).toBeGreaterThan(40);
    const inside = (p: THREE.Vector3, f: { at: THREE.Vector3[]; n: THREE.Vector3 }): boolean => {
      const turn = f.at.map((a, k) => f.at[(k + 1) % 4].clone().sub(a).cross(p.clone().sub(a)).dot(f.n));
      return turn.every(v => v > 0.02) || turn.every(v => v < -0.02);
    };
    /** Places all over a face, its edges apart. */
    const all_ = (f: { at: THREE.Vector3[] }): THREE.Vector3[] => Array.from({ length: 256 }, (_, k) => {
      const [u, v] = [((k % 16) + 0.5) / 16, (Math.floor(k / 16) + 0.5) / 16];
      return f.at[0].clone().lerp(f.at[1], u).lerp(f.at[3].clone().lerp(f.at[2], u), v);
    });
    const clash = seen.flatMap((a, k) => seen.slice(k + 1).filter(b => {
      if (a.n.dot(b.n) < 0.9995 || Math.abs(b.at[0].clone().sub(a.at[0]).dot(a.n)) > 0.05) return false;
      return [[a, b], [b, a]].some(([f, g]) => all_(f).some(p => inside(p, g) && Math.abs(p.clone().sub(g.at[0]).dot(g.n)) < 0.01));
    }));
    expect(clash).toHaveLength(0);
  });

  /** How many upright strips there are that are less than 15 cm across. */
  const strips = (soup: Soup): number => facesOf(soup).filter(({ at }) => {
    const wide = Math.max(...at.map(p => Math.hypot(p.x - at[0].x, p.z - at[0].z)));
    return wide < 0.15 && Math.max(...at.map(p => p.y)) - Math.min(...at.map(p => p.y)) > wide * 2;
  }).length;
  it.each(['hungaroring', 'suzuka', 'monaco', 'montmelo'] as CircuitId[])('has fewer thin posts and bars on the pit building of %s for a phone', id => {
    const t = buildTrack(id);
    const heading = (i: number): number => Math.atan2(t.tz[((i % t.n) + t.n) % t.n], t.tx[((i % t.n) + t.n) % t.n]);
    const [high, low] = [false, true].map(lite => {
      const soup = new Soup();
      buildHouse({ t, side: pitSide(t), P: () => soup, boards: () => new Soup(), sheet: () => {}, heading, landAt: () => 0, built: garagesAt(() => true), lite });
      return strips(soup);
    });
    expect(high).toBeGreaterThan(300);
    expect(low).toBeLessThan(high * 0.65);
  });
  it('has awnings of one cloth in Monaco for a phone', () => {
    const street = (lite: boolean): number => {
      const soup = new Soup();
      shops(soup, [0, 0], [40, 0], [0, 1], () => 0, 0, 4.2, seededRng(4), lite);
      return facesOf(soup).filter(f => f.thin < 0.6).length;
    };
    expect(street(true)).toBeLessThan(street(false) * 0.6);
  });
});
