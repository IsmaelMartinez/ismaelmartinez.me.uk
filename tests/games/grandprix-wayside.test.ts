import { describe, expect, it } from 'vitest';
import { Chunks } from '../../src/games/grandprix/gl/build';
import { chevronsOf, pointers } from '../../src/games/grandprix/gl/pitlane';
import { buildWayside, waysides } from '../../src/games/grandprix/gl/wayside';
import { fromLine, laneOf, outerAt, pitSide, pitWall } from '../../src/games/grandprix/pits';
import { CIRCUITS, SEASON, type CircuitId, type TreeKind } from '../../src/games/grandprix/circuits';
import { buildTrack, DS, groundY, locate, wrap, type Place, type Track } from '../../src/games/grandprix/track';

/** Everything that stands along the slip roads: its corners from the line, beyond the barrier and above the ground there, and the trees asked for. */
function along(t: Track, free: (x: number, z: number) => boolean = () => true, lite = false): { corners: number[][]; trees: { u: number; out: number; kind: TreeKind | 'shrub'; tall: number }[]; quads: number } {
  const P = new Chunks(t);
  const side = pitSide(t);
  const spot: Place = { i: 0, s: 0, d: 0 };
  const where = (x: number, z: number, from = -1): [number, number] => {
    let near = from;
    if (near < 0) for (let i = 0, best = Infinity; i < t.n; i++) {
      const d = (x - t.x[i]) ** 2 + (z - t.z[i]) ** 2;
      if (d < best) [best, near] = [d, i];
    }
    locate(t, x, z, near, spot);
    const u = fromLine(t, spot.s);
    return [u, spot.d * side - outerAt(t, u)];
  };
  let asked = 0;
  const trees: { u: number; out: number; kind: TreeKind | 'shrub'; tall: number }[] = [];
  buildWayside({
    t, P: i => P.at(i), free, crown: () => 0.3, lite,
    groundAt: (x, z) => {
      const [u] = where(x, z);
      return groundY(t, wrap(Math.round(u / DS), t.n) * DS, 0);
    },
    spot: (u, out) => {
      asked = out - outerAt(t, u) + pitWall(t, u);
      const i = wrap(Math.round(u / DS), t.n);
      const d = side * (pitWall(t, u) + out);
      const past = u - Math.round(u / DS) * DS;
      return [t.x[i] - t.tz[i] * d + t.tx[i] * past, t.z[i] + t.tx[i] * d + t.tz[i] * past];
    },
    plant: (x, z, kind, tall) => {
      trees.push({ u: where(x, z)[0], out: asked, kind, tall });
    }
  });
  let quads = 0;
  const corners: number[][] = [];
  for (const soup of P.soups.filter(Boolean)) {
    const g = soup.geometry();
    const p = g.getAttribute('position');
    quads += g.index!.count / 6;
    for (let k = 0; k < p.count; k += 5) corners.push(where(p.getX(k), p.getZ(k)));
  }
  return { corners, trees, quads };
}

describe('what stands along the slip roads', () => {
  const all = new Map<string, string>();
  it.each(SEASON.filter(id => id !== 'monaco'))('is beyond the barrier at %s, both ways, and is not much', id => {
    const t = buildTrack(id as CircuitId);
    const { corners, trees, quads } = along(t);
    for (const [from, to] of waysides(t)) {
      expect(to - from).toBeGreaterThan(20);
      expect(corners.some(c => c[0] > from - 2 && c[0] < to + 2) || trees.some(c => c.u > from - 2 && c.u < to + 2), `${from}`).toBe(true);
    }
    // Nothing reaches the barrier or the signs' feet behind it, let alone the lane.
    for (const [u, out] of corners) expect(out, `${u}`).toBeGreaterThan(1.3);
    const L = laneOf(t);
    for (const tree of trees.filter(k => k.kind !== 'shrub')) {
      expect(tree.out - tree.tall * 0.3 * 1.6, `${tree.u}`).toBeGreaterThan(1);
      expect(tree.u < 0 ? tree.u : L.off + 1, 'before the board').toBeGreaterThan(L.off);
    }
    // Only what grows there: a row of violet jacarandas at Suzuka is the first thing one sees, and every kind more is photographed at load.
    const grows = new Set<string>(['shrub', ...Object.keys(CIRCUITS[id].woods), ...Object.keys(CIRCUITS[id].planted)]);
    expect(trees.map(k => k.kind).filter(k => !grows.has(k))).toEqual([]);
    expect(quads).toBeLessThan(9000);
    all.set(id, `${Math.round(quads / 50)} ${trees.map(k => k.kind).join()}`);
  });
  it('leaves the boards that point the way in to be read past the tubs of Adelaide', () => {
    const t = buildTrack('adelaide');
    const tubs = along(t).trees.filter(k => k.kind === 'shrub' && k.u < 0);
    expect(tubs.length).toBeGreaterThan(3);
    for (const { u } of tubs) for (const p of pointers(t)) expect(u > p - 44 && u < p + 2, `${u.toFixed(0)} before ${p.toFixed(0)}`).toBe(false);
  });
  it('is not the same anywhere', () => expect(new Set(all.values()).size).toBe(15));
  it('goes nowhere that something else is, and leaves no odd bits of wall', () => {
    const t = buildTrack('estoril');
    let k = 0;
    // One place in seven taken leaves no dozen metres together.
    const some = along(t, () => ++k % 7 !== 0);
    expect(along(t, () => false)).toEqual({ corners: [], trees: [], quads: 0 });
    expect(some.quads).toBeLessThan(along(t).quads * 0.2);
  });
  it('keeps the trees of a phone well behind the banners', () => {
    for (const id of ['suzuka', 'montreal'] as const) {
      const t = buildTrack(id);
      const nearest = (lite: boolean): number => Math.min(...along(t, undefined, lite).trees.filter(k => k.u < 0 && k.kind !== 'shrub').map(k => k.out));
      expect(nearest(true), id).toBeGreaterThan(nearest(false) + 12);
    }
    // Where there are none they stay where they are.
    const spa = buildTrack('spa');
    const [near, far] = [false, true].map(lite => Math.min(...along(spa, undefined, lite).trees.map(k => k.out)));
    expect(far).toBeLessThan(near + 4);
  });
  it('has walls and fences whose tops do not go up and down with every hump, and whose feet are in the ground', () => {
    for (const id of ['estoril', 'silverstone', 'interlagos'] as const) {
      const t = buildTrack(id);
      const P = new Chunks(t);
      const hump = (u: number): number => 0.35 * Math.sin((u / 11) * Math.PI);
      const side = pitSide(t);
      let u0 = 0;
      buildWayside({
        t, P: i => P.at(i), free: () => true, crown: () => 0.3, lite: false, plant: () => undefined,
        spot: (u, out) => {
          u0 = u;
          const i = wrap(Math.round(u / DS), t.n);
          const d = side * (pitWall(t, u) + out);
          const past = u - Math.round(u / DS) * DS;
          return [t.x[i] - t.tz[i] * d + t.tx[i] * past, t.z[i] + t.tx[i] * d + t.tz[i] * past];
        },
        groundAt: () => 100 + hump(u0)
      });
      // Per metre of the way: the highest and the lowest point there.
      const [top, foot] = [new Map<number, number>(), new Map<number, number>()];
      const [from, to] = waysides(t)[0];
      for (const soup of P.soups.filter(Boolean)) {
        const p = soup.geometry().getAttribute('position');
        const spot: Place = { i: 0, s: 0, d: 0 };
        for (let k = 0; k < p.count; k++) {
          let [near, best] = [0, Infinity];
          for (let m = Math.floor(from / DS) - 8; m < to / DS + 8; m++) {
            const i = wrap(m, t.n);
            const d = (p.getX(k) - t.x[i]) ** 2 + (p.getZ(k) - t.z[i]) ** 2;
            if (d < best) [best, near] = [d, i];
          }
          locate(t, p.getX(k), p.getZ(k), near, spot);
          const u = Math.round(fromLine(t, spot.s) / 4);
          if (u * 4 < from + 24 || u * 4 > to - 24) continue;
          top.set(u, Math.max(top.get(u) ?? -Infinity, p.getY(k)));
          foot.set(u, Math.min(foot.get(u) ?? Infinity, p.getY(k)));
        }
      }
      if (id !== 'silverstone') expect(Math.max(...top.values()) - Math.min(...top.values()), id).toBeLessThan(0.45);
      for (const [u, y] of foot) expect(y, `${id} ${u * 4}`).toBeLessThan(100 + hump(u * 4) + 0.02);
      expect(foot.size).toBeGreaterThan(6);
    }
  });
  it('hangs no banner behind the arrows round the bend', () => {
    for (const id of ['suzuka', 'montreal'] as const) {
      const t = buildTrack(id);
      const cloth = along(t).corners.filter(c => c[0] < 0);
      expect(cloth.length, id).toBeGreaterThan(30);
      expect(chevronsOf(t).length, id).toBeGreaterThan(0);
      for (const { u } of chevronsOf(t)) expect(cloth.filter(c => c[0] > u + 0.5 && c[0] < u + 10), `${id} ${u}`).toEqual([]);
    }
  });
});
