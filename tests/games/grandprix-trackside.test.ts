/** What lies along the road: that no two circuits have the same of it, that the marshals stand where they are wanted, and that they show the flag they ought to. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BASE, speedProfile } from '../../src/games/grandprix/car';
import { CIRCUITS, type CircuitId } from '../../src/games/grandprix/circuits';
import { createMarshals, FLAG } from '../../src/games/grandprix/flags';
import { GONE, wearOf } from '../../src/games/grandprix/gl/marks';
import { createCloths, crewOf } from '../../src/games/grandprix/gl/posts';
import type { Pose } from '../../src/games/grandprix/gl/figure';
import { BELT, buildTrack, DS, gapTo, type Track } from '../../src/games/grandprix/track';
import { brakeBoards, CASTS, postsOf, rubberOf, TRACKSIDE } from '../../src/games/grandprix/trackside';
import source from '../../src/games/grandprix/gl/materials.ts?raw';
import type { Racer } from '../../src/games/grandprix/race';

const CIRCUIT_IDS = Object.keys(CIRCUITS) as CircuitId[];
const tracks = new Map(CIRCUIT_IDS.map(id => [id, buildTrack(id)]));
const spread = (v: number[]): number => Math.max(...v) / Math.min(...v);

describe('what each circuit has beside the road', () => {
  it('is its own: the tarmac from dark to pale, and no two alike in tarmac, kerbs and tyres together', () => {
    const all = CIRCUIT_IDS.map(id => TRACKSIDE[id]);
    expect(spread(all.map(l => l.tar[1]))).toBeGreaterThan(1.8);
    expect(new Set(all.map(l => l.kerb.cast)).size).toBeGreaterThan(2);
    expect(new Set(all.map(l => l.post.kind)).size).toBe(4);
    expect(new Set(all.map(l => JSON.stringify([l.tar, l.kerb, l.belt]))).size).toBe(CIRCUIT_IDS.length);
  });

  it('keeps every kerb as wide as the rules take it to be, whatever its shape, and starting level with the road', () => {
    const casts = Object.values(CASTS);
    for (const c of casts) {
      expect(c).toHaveLength(casts[0].length);
      // The last of it that can be driven on, and where its back meets the ground.
      expect([c[3][0], c[4][0]]).toEqual([casts[0][3][0], casts[0][4][0]]);
      expect(Math.abs(c[0][1])).toBeLessThan(0.02);
    }
  });

  it('never paints a kerb that flashes: what would be gone after two pictures is of one colour, and what is driven through a bend at still shows its blocks', () => {
    const [, from, to] = /smoothstep\(([\d.]+), ([\d.]+), pace \/ \$\{f1\(local\.kerb\.block\)\}\)/.exec(source)!.map(Number);
    /** How much is left of the difference between its two colours, by how fast a car goes and how many pictures a second there are. */
    const left = (id: CircuitId, v: number, rate: number): number => {
      const f = Math.min(1, Math.max(0, (v / rate / TRACKSIDE[id].kerb.block - from) / (to - from)));
      return 1 - f * f * (3 - 2 * f);
    };
    for (const id of CIRCUIT_IDS) {
      for (const rate of [60, 30]) for (let v = 5; v <= 95; v += 5) {
        // Red in one picture, white in the next and red again: a block and the one after it gone by in two.
        if (v / rate / TRACKSIDE[id].kerb.block >= 0.499) expect(left(id, v, rate), `${id} ${v}`).toBeLessThan(0.01);
      }
      expect(left(id, 45, 60), id).toBeGreaterThan(0.99);
    }
  });

  it('leaves the end of the gravel beds with a bare rail, for a quarter of their length or so', () => {
    const share: number[] = [];
    for (const [id, t] of tracks) {
      if (t.def.street) continue;
      let [bed, stacks] = [0, 0];
      for (const [trap, belt] of [[t.trapL, t.beltL], [t.trapR, t.beltR]]) for (let i = 0; i < t.n; i++) {
        bed += trap[i] ? 1 : 0;
        stacks += trap[i] && belt[i] > BELT * 0.99 ? 1 : 0;
      }
      expect(stacks / bed, id).toBeGreaterThan(0.4);
      expect(stacks / bed, id).toBeLessThan(0.96);
      share.push(stacks / bed);
    }
    expect(share.reduce((a, b) => a + b) / share.length).toBeLessThan(0.82);
  });
});

describe('the rubber on the line', () => {
  it('is thick where they brake and thin where they do not, and full almost nowhere', () => {
    for (const [id, t] of tracks) {
      const much = [...rubberOf(t, speedProfile(t, BASE))].sort((a, b) => a - b);
      expect(much[0], id).toBeGreaterThanOrEqual(0);
      expect(much[much.length - 1], id).toBeLessThanOrEqual(1);
      expect(much[t.n >> 1], id).toBeLessThan(0.65);
      expect(much.filter(v => v > 0.9).length / t.n, id).toBeLessThan(0.07);
      expect(much[Math.floor(t.n * 0.95)] - much[Math.floor(t.n * 0.1)], id).toBeGreaterThan(0.35);
    }
  });

  it('comes and goes over tens of metres, with no edge across the road', () => {
    for (const [id, t] of tracks) {
      const much = rubberOf(t, speedProfile(t, BASE));
      let jump = 0;
      for (let i = 0; i < t.n; i++) jump = Math.max(jump, Math.abs(much[(i + 1) % t.n] - much[i]));
      expect(jump, id).toBeLessThan(0.12);
    }
  });
});

describe('what locked wheels have left', () => {
  it('lies on the road and in the gravel, in no more triangles than a tree or two for a phone', () => {
    for (const id of ['montmelo', 'spa', 'monaco'] as const) {
      const t = tracks.get(id)!;
      for (const lite of [true, false]) {
        let triangles = 0;
        let floating = 0;
        for (const g of wearOf(t, TRACKSIDE[id], 64, lite).values()) {
          triangles += g.index!.count / 3;
          for (const v of g.getAttribute('position').array) if (!Number.isFinite(v)) floating++;
        }
        expect(floating).toBe(0);
        expect(triangles, `${id} ${lite}`).toBeLessThan(lite ? 3000 : 11000);
        expect(triangles, `${id} ${lite}`).toBeGreaterThan(200);
      }
    }
    expect(GONE).toBeLessThan(200);
  });
});

describe('the marshals', () => {
  it('have a post before the bends and never two together, a dozen or two a lap', () => {
    for (const [id, t] of tracks) {
      const posts = postsOf(t);
      expect(posts.length, id).toBeGreaterThan(9);
      expect(posts.length, id).toBeLessThan(27);
      const gaps = posts.map((p, k) => ((posts[(k + 1) % posts.length].i - p.i + t.n) % t.n) * DS);
      expect(Math.min(...gaps), id).toBeGreaterThan(100);
      expect(Math.max(...gaps), id).toBeLessThan(620);
    }
  });

  const t: Track = tracks.get('montmelo')!;
  const posts = postsOf(t);
  const pace = speedProfile(t, BASE);
  const car = (i: number, vx: number, more: object = {}): Racer => {
    const at = ((i % t.n) + t.n) % t.n;
    return { vx, lap: 1, dist: 2 * t.length + at * DS, finished: false, pit: null, place: { i: at, s: at * DS, d: 0 }, profile: pace, ...more } as unknown as Racer;
  };
  const after = (cars: Racer[], seconds: number, m = createMarshals(t, posts)): typeof m => {
    for (let s = 0; s < seconds; s += 1 / 60) m.update(cars, 1 / 60);
    return m;
  };
  /** Whose post comes last before sample `i`. */
  const before = (i: number, back = 0): number => {
    const near = posts.map((p, k) => [gapTo(p.i, i, t.n), k]).filter(([g]) => g > 0).sort((a, b) => a[0] - b[0]);
    return near[back][1];
  };

  it('wave the yellow before a car that stands, hold it at the post before that, and put both away once it has gone', () => {
    const at = posts[5].i + 40;
    const m = after([car(at, 0)], 2);
    expect(m.shown[before(at)]).toBe(FLAG.waved);
    expect(m.shown[before(at, 1)]).toBe(FLAG.yellow);
    expect([...m.shown].filter(f => f !== FLAG.none)).toHaveLength(2);
    after([car(at, 60)], 0.5, m);
    expect(m.shown[before(at)]).toBe(FLAG.waved);
    after([car(at, 60)], 4, m);
    expect([...m.shown].every(f => f === FLAG.none)).toBe(true);
  });

  it('leave the yellow out for a while even if the car goes on the moment the flag is up', () => {
    const at = posts[5].i + 40;
    const m = createMarshals(t, posts);
    for (let n = 0; n < 200 && !m.shown.some(Boolean); n++) m.update([car(at, 0)], 1 / 60);
    after([car(at, 60)], 2, m);
    expect(m.shown[before(at)]).toBe(FLAG.waved);
  });

  it('show nothing for a grid that waits, a car in the pits or one that has finished, nor for a moment of slowness', () => {
    const at = posts[5].i + 40;
    for (const c of [car(at, 0, { lap: -1, dist: -20 }), car(at, 0, { finished: true })]) expect([...after([c], 3).shown].some(Boolean)).toBe(false);
    expect([...after([car(at, 0)], 0.3).shown].some(Boolean)).toBe(false);
  });

  it('wave all they have to whoever comes by on the way home from a race, but never where somebody is in trouble', () => {
    const at = posts[5].i - 20;
    const home = car(at, 20, { finished: 90 });
    const m = after([home], 0.1);
    expect(m.shown[5]).toBe(FLAG.home);
    expect([...m.shown].filter(f => f === FLAG.home).length).toBeLessThan(5);
    // Somebody stands just beyond that post.
    expect(after([home, car(posts[5].i + 40, 0)], 2).shown[5]).toBe(FLAG.waved);
    const quiet = createMarshals(t, posts);
    quiet.update([home], 1 / 60, false);
    expect([...quiet.shown].some(Boolean)).toBe(false);
  });

  it('show the blue at the next post to somebody about to be lapped, and to nobody in a fight for a place', () => {
    const at = posts[6].i - 30;
    const slow = car(at, 50);
    const leader = car(at - 25, 60, { lap: 2, dist: 3 * t.length + (at - 25) * DS });
    expect(after([slow, leader], 1).shown[6]).toBe(FLAG.blue);
    expect([...after([slow, car(at - 25, 60)], 1).shown].some(f => f === FLAG.blue)).toBe(false);
  });
});

describe('who stands on a post', () => {
  it('is one man in a hut, where a second is half a man on its wall, and two in a tent', () => {
    const t = tracks.get('monza')!;
    const kit = { t, heading: () => 0, lite: false } as unknown as Parameters<typeof crewOf>[0];
    const p = postsOf(t)[0];
    const crew = (kind: string): number => crewOf(kit, p, { ...TRACKSIDE.monza.post, kind } as Parameters<typeof crewOf>[2], 0).length;
    expect([crew('hut'), crew('tent')]).toEqual([1, 2]);
  });
});

describe('the flags in their hands', () => {
  const posts = Array.from({ length: 4 }, (_, k) => ({ i: k, side: 1 as const, corner: 0 }));
  const rig = () => {
    const men = posts.map((_, k) => [0, 1].map(e => ({ x: k * 5, y: 0, z: e, a: 0.3, hip: 0.93, lean: 0, step: 0, run: 0, left: null, right: null, fold: e === 1 }) as Pose));
    const c = createCloths(tracks.get('monza')!, posts, men, () => 0, { value: 0 }, 6);
    const moved: string[] = [];
    return { men, c, moved, show: (...f: number[]) => (moved.length = 0, c.update(Uint8Array.from(f), 1, new THREE.Vector3(), (k, n) => void moved.push(`${k}/${n}`))) };
  };
  it('are never one short of a warning because somebody is greeted before it', () => {
    const { men, c, show } = rig();
    show(FLAG.home, FLAG.home, FLAG.home, FLAG.waved);
    expect(c.mesh.count).toBe(6);
    const at = new THREE.Matrix4();
    const x = Array.from({ length: 6 }, (_, k) => (c.mesh.getMatrixAt(k, at), at.elements[12]));
    expect(x.some(v => Math.abs(v - men[3][0].x) < 1)).toBe(true);
  });
  it('are put down by whoever cheered as soon as there is a warning at the post', () => {
    const { men, moved, show } = rig();
    show(FLAG.home, 0, 0, 0);
    const other = men[0][1];
    expect([other.fold, other.left !== null]).toEqual([false, true]);
    show(FLAG.waved, 0, 0, 0);
    expect(other).toMatchObject({ fold: true, left: null, right: null, a: 0.3 });
    expect(moved).toContain('0/1');
    // Once is enough.
    show(FLAG.waved, 0, 0, 0);
    expect(moved).toEqual(['0/0']);
  });
});

describe.each(CIRCUIT_IDS)('the brake boards at %s', id => {
  const t = tracks.get(id)!;
  const boards = brakeBoards(t, speedProfile(t, BASE)).sort((a, b) => a.i - b.i);

  it('only count down between one corner and the next, and never a single number by itself', () => {
    for (const [k, b] of boards.entries()) {
      const was = boards[(k + boards.length - 1) % boards.length];
      const ahead = (from: number, to: number): number => (((to - from) % t.n) + t.n) % t.n;
      const between = t.corners.some(c => ahead(was.i, c.apex) < ahead(was.i, b.i));
      if (!between) expect(b.m, `${was.m} at ${was.i * DS} and then ${b.m} at ${b.i * DS}`).toBeLessThan(was.m);
      const next = boards[(k + 1) % boards.length];
      expect([was, next].some(o => o.side === b.side && Math.abs(gapTo(o.i, b.i, t.n)) * DS <= 102), `${b.m} by itself at ${b.i * DS}`).toBe(true);
    }
  });

  it('say how far it is to a corner', () => {
    for (const b of boards) expect(t.corners.some(c => Math.abs((gapTo(b.i, c.from, t.n)) * DS - b.m) <= DS), `${b.m} at ${b.i * DS}`).toBe(true);
  });
});
