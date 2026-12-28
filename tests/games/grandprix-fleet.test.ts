import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { joined, lies, merge, shod, sidewall, withProxy, type CarView } from '../../src/games/grandprix/gl/cars';
import { buildTrack, DS, groundY, sampleAt } from '../../src/games/grandprix/track';

/** A car as the marking of its wheels sees it: new, on the harder tyres, and standing still. */
const fresh = () => ({
  v: { soft: [false, false, false, false], sets: { old: false, fresh: false }, work: null, spun: { front: { value: 0 }, rear: { value: 0 } } } as unknown as CarView,
  c: { softs: false, pit: null, health: { soft: false } } as unknown as Omit<Parameters<typeof shod>[1], 'pit'> & { pit: { phase: string } | null }
});
const wear = (v: CarView, c: ReturnType<typeof fresh>['c'], own: boolean): void => shod(v, c as Parameters<typeof shod>[1], own);
const off = (...which: number[]) => ({ lift: [0, 0], off: [0, 1, 2, 3].map(w => which.includes(w)), nose: 'fine', tail: 'fine' }) as unknown as CarView['work'];

it('lies on the road as that does under it, uphill, across the camber and sideways', () => {
  const t = buildTrack('spa');
  const got = new THREE.Quaternion();
  for (const [s, d, askew] of [[0, 0, 0], [900, 4, 0.3], [1400, -5, -1.2], [2600, 2, 3], [t.length - 3, -9, 0.1]]) {
    const i = Math.floor(s / DS);
    const a = Math.atan2(t.tz[i], t.tx[i]) + askew;
    lies(got, t, { a, place: { i, s, d } } as Parameters<typeof lies>[2]);
    const [nose, side] = [[1, 0, 0], [0, 0, 1]].map(v => new THREE.Vector3(...v).applyQuaternion(got));
    // Its nose is where it is heading, and a metre along either way it is as much higher as the road is there.
    expect(Math.atan2(nose.z, nose.x)).toBeCloseTo(Math.atan2(Math.sin(a), Math.cos(a)), 5);
    const across = (groundY(t, s, d + 0.7) - groundY(t, s, d - 0.7)) / 1.4;
    const climbs = sampleAt(t, t.grade, s) * Math.cos(askew) + across * Math.sin(askew);
    expect(nose.y / Math.hypot(nose.x, nose.z)).toBeCloseTo(climbs, 5);
    expect(nose.dot(side)).toBeCloseTo(0, 6);
    expect(side.y).toBeCloseTo(across * Math.cos(askew) - sampleAt(t, t.grade, s) * Math.sin(askew), 2);
  }
});

describe('the ring of the softer tyres', () => {
  it('comes with the wheel that is put on, one corner after another, and stays when the car is let go', () => {
    const { v, c } = fresh();
    c.softs = true;
    c.pit = { phase: 'in' };
    wear(v, c, true);
    expect(v.soft).toEqual([false, false, false, false]);
    expect(v.sets).toEqual({ old: false, fresh: true });
    c.pit = { phase: 'stop' };
    v.work = off();
    wear(v, c, true);
    expect(v.soft).toEqual([false, false, false, false]);
    v.work = off(2);
    wear(v, c, true);
    v.work = off(1);
    wear(v, c, true);
    expect(v.soft).toEqual([false, true, true, false]);
    v.work = off(0, 3);
    wear(v, c, true);
    // The rules have it done by now, and have forgotten that it was asked for.
    c.softs = false;
    c.health.soft = true;
    v.work = off();
    wear(v, c, true);
    c.pit = { phase: 'out' };
    wear(v, c, true);
    expect(v.soft).toEqual([true, true, true, true]);
    c.pit = null;
    wear(v, c, true);
    expect(v.soft).toEqual([true, true, true, true]);
  });
  it('goes with the old ones when harder ones are put on', () => {
    const { v, c } = fresh();
    c.health.soft = true;
    wear(v, c, true);
    expect(v.soft).toEqual([true, true, true, true]);
    c.pit = { phase: 'in' };
    wear(v, c, true);
    expect(v.sets).toEqual({ old: true, fresh: false });
    c.pit = { phase: 'stop' };
    v.work = off(0, 1, 2, 3);
    wear(v, c, true);
    expect(v.soft).toEqual([false, false, false, false]);
  });
  it('is on a rival only once it is known, and never comes or goes on a wheel that can be read', () => {
    const { v, c } = fresh();
    c.softs = true;
    c.pit = { phase: 'in' };
    wear(v, c, false);
    expect(v.sets.fresh).toBe(false);
    c.health.soft = true;
    c.pit = { phase: 'out' };
    wear(v, c, false);
    expect(v.soft).toEqual([false, false, false, false]);
    v.spun.front.value = 0.5;
    wear(v, c, false);
    expect(v.soft).toEqual([true, true, true, true]);
  });
  it('is the same shape, with the lettering where it was', () => {
    const [plain, soft] = [sidewall(0.33, 0.2), sidewall(0.33, 0.2, true)];
    expect([...soft.getAttribute('position').array]).toEqual([...plain.getAttribute('position').array]);
    const [a, b] = [plain.getAttribute('uv'), soft.getAttribute('uv')];
    let least = Infinity;
    for (let k = 0; k < a.count; k++) {
      const by = b.getX(k) - a.getX(k);
      expect(by).toBeCloseTo(Math.round(by), 5);
      expect(b.getY(k)).toBe(a.getY(k));
      least = Math.min(least, b.getX(k) - Math.max(0, a.getX(k)));
    }
    // Told apart in the shader from anything the plain one has.
    expect(least).toBeGreaterThan(4);
  });
});

describe('a shape made out of others', () => {
  const box = (): THREE.BufferGeometry => {
    const g = new THREE.BoxGeometry(1, 0.4, 0.4, 6, 4, 4);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(0.8), 3));
    return g;
  };
  const arrays = (g: THREE.BufferGeometry): ArrayBufferView[] => [g.index!, ...Object.values(g.attributes)].map(a => a.array as unknown as ArrayBufferView);
  it('uses up the one it is laid behind and not the light one, which others need', () => {
    const plain = (): THREE.BufferGeometry => merge([{ geometry: box(), material: 'carbon' }], [])!;
    const [g, light] = [plain(), plain()];
    const [mine, kept] = [arrays(g), arrays(light)];
    const both = withProxy(g, light);
    expect(mine.every(a => a.byteLength === 0)).toBe(true);
    expect(kept.every(a => a.byteLength > 0)).toBe(true);
    expect(arrays(both).every(a => a.byteLength > 0)).toBe(true);
    expect(both.index!.count).toBeGreaterThan(both.userData.real);
  });
  it('leaves the asset it was made of whole, and makes no copy of it on the way', () => {
    const parts = [{ geometry: box(), material: 'carbon' }, { geometry: box(), material: 'white' }];
    const before = parts.map(p => arrays(p.geometry).map(a => a.byteLength));
    for (const { geometry } of parts) {
      geometry.clone = () => {
        throw new Error('a copy');
      };
    }
    const one = merge(parts, [])!;
    expect(parts.map(p => arrays(p.geometry).map(a => a.byteLength))).toEqual(before);
    const mine = arrays(one).map(a => a.buffer);
    expect(parts.some(p => arrays(p.geometry).some(a => mine.includes(a.buffer)))).toBe(false);
    expect(one.getAttribute('position').count).toBe(parts.reduce((n, p) => n + p.geometry.getAttribute('position').count, 0));
  });
  it('is joined as three.js would join it, only without its lists', () => {
    const small = box();
    const n = small.getAttribute('position').count;
    // One of them kept as whole numbers side by side with others, as a file has them.
    const lot = new THREE.InterleavedBuffer(new Float32Array(n * 5).map((_, k) => k), 5);
    const [a, b] = [small, new THREE.SphereGeometry(1, 300, 230)];
    a.deleteAttribute('color');
    a.setAttribute('uv', new THREE.InterleavedBufferAttribute(lot, 2, 3));
    for (const list of [[a], [a, b, a]]) {
      const [mine, theirs] = [joined(list), mergeGeometries(list)!];
      expect(Object.keys(mine.attributes)).toEqual(Object.keys(theirs.attributes));
      for (const [q, r] of [[mine.index!, theirs.index!], ...Object.keys(mine.attributes).map(k => [mine.attributes[k], theirs.attributes[k]])]) {
        expect([q.itemSize, q.normalized, q.count, q.array.constructor]).toEqual([r.itemSize, r.normalized, r.count, r.array.constructor]);
        expect(q.array.every((v, k) => v === r.array[k])).toBe(true);
      }
    }
    expect(joined([b]).index!.array).toBeInstanceOf(Uint32Array);
    expect(() => joined([a, box()])).toThrow('cannot be joined');
  });
});
