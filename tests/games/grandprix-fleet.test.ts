import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { joined, leaned, withProxy, type Ranges } from '../../src/games/grandprix/gl/bodies';
import { behind, caked, lies, shod, type CarView } from '../../src/games/grandprix/gl/cars';
import { merge } from '../../src/games/grandprix/gl/makes';
import { inHand, shapesFor } from '../../src/games/grandprix/gl/shapes';
import { over } from '../../src/games/grandprix/gl/slim';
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

it('has everybody in its mirrors but those who are well in front, whichever way it goes', () => {
  const car = new THREE.Object3D();
  car.position.set(300, 20, -80);
  for (const a of [0, 1.1, 2.9, -2]) {
    car.rotation.y = -a;
    car.updateMatrixWorld();
    const at = (ahead: number, aside: number): boolean => behind(car, new THREE.Vector3(300 + Math.cos(a) * ahead - Math.sin(a) * aside, 20, -80 + Math.sin(a) * ahead + Math.cos(a) * aside));
    expect([at(-30, 2), at(-3, -4), at(4, 3), at(8, 0), at(40, -5)]).toEqual([true, true, true, false, false]);
  }
});

it('puts clean tyres on a car that has been over the grass, and carries the muddy ones away', () => {
  const four = (): THREE.Vector4[] => Array.from({ length: 4 }, () => new THREE.Vector4());
  const v = { dirt: { body: new THREE.Vector4(), wheels: four() }, changed: [false, false, false, false], work: null, spun: { front: { value: 0 }, rear: { value: 0 } } } as unknown as CarView;
  const c = { soil: [1, 1, 1, 1], vx: 0, pit: { phase: 'in' } } as unknown as { soil: [number, number, number, number]; vx: number; pit: { phase: string } | null };
  const worn = four().map(dirt => ({ dirt }));
  const step = (): void => caked(v, c as unknown as Parameters<typeof caked>[1], 1 / 60, true, worn);
  const mud = (list: readonly THREE.Vector4[]): number[] => list.map(q => Math.min(q.x, q.y));
  step();
  c.pit = { phase: 'stop' };
  v.work = off();
  for (let n = 0; n < 60; n++) step();
  expect(Math.min(...mud(v.dirt.wheels))).toBeGreaterThan(0.85);
  // One corner is quicker than the rest: it is clean from the moment the old wheel is off, and theirs are as they were.
  v.work = off(1);
  step();
  v.work = off();
  step();
  expect(Math.max(v.dirt.wheels[1].x, v.dirt.wheels[1].y)).toBe(0);
  for (const w of [0, 2, 3]) expect(mud(v.dirt.wheels)[w]).toBeGreaterThan(0.85);
  expect(mud(worn.map(q => q.dirt))[1]).toBeGreaterThan(0.85);
  v.work = off(0, 2, 3);
  step();
  v.work = off();
  step();
  // The rules have the old ones until it goes, and then it goes.
  c.soil = [0, 0, 0, 0];
  c.pit = { phase: 'out' };
  step();
  expect(v.dirt.wheels.map(q => q.x + q.y)).toEqual([0, 0, 0, 0]);
  // What lies there does not pick up what the car picks up later on.
  c.soil = [0.5, 0, 0, 0];
  step();
  expect(v.dirt.wheels[0].x).toBe(0.5);
  expect(mud(worn.map(q => q.dirt))[0]).toBeGreaterThan(0.85);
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
    expect(both.index!.count).toBeGreaterThan(both.userData.real[1]);
  });
  it('is laid three times over on a phone: whole, with fewer triangles between the same corners, and as a shadow', () => {
    const wheel = (): THREE.BufferGeometry => merge([{ geometry: new THREE.TorusGeometry(0.3, 0.12, 20, 60).setAttribute('color', new THREE.BufferAttribute(new Float32Array(21 * 61 * 3).fill(0.8), 3)), material: 'tyre' }], [])!;
    const whole = wheel().index!.count;
    const both = withProxy(leaned(wheel(), 0.05), wheel());
    const { real, lean, proxy } = both.userData as Ranges;
    expect(real).toEqual([0, whole]);
    expect(lean[0]).toBe(whole);
    expect(lean[1]).toBeLessThan(whole / 2);
    expect(lean[1]).toBeGreaterThan(whole / 20);
    expect(proxy[0]).toBe(lean[0] + lean[1]);
    expect(proxy[0] + proxy[1]).toBe(both.index!.count);
    expect(both.drawRange).toEqual({ start: 0, count: whole });
    // Each corner of the lighter one is one of the whole one's own, so nothing of it is off the shape.
    const at = both.getAttribute('position');
    const reach = Math.max(...Array.from({ length: lean[1] }, (_, k) => both.index!.getX(lean[0] + k)));
    expect(reach).toBeLessThan(21 * 61);
    const p = new THREE.Vector3();
    for (let k = 0; k < lean[1]; k++) {
      p.fromBufferAttribute(at as THREE.BufferAttribute, both.index!.getX(lean[0] + k));
      expect(Math.hypot(Math.hypot(p.x, p.y) - 0.3, p.z)).toBeCloseTo(0.12, 4);
    }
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

describe('a shape that draws from the corners of another', () => {
  /** What goes off the card with a shape: the renderer wipes whatever is on it at that moment. */
  const wiped = (g: THREE.BufferGeometry): string[] => {
    const names: string[] = [];
    g.addEventListener('dispose', () => names.push(...Object.keys(g.attributes)));
    g.dispose();
    return names;
  };
  it('leaves them on the card when it goes, and takes them with it when nobody else is to have them', () => {
    const lent = new THREE.BoxGeometry();
    const mine = over(lent, 'uv');
    mine.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(48), 2));
    expect(wiped(mine)).toEqual(['uv']);
    expect(Object.keys(lent.attributes)).toContain('position');
    const given = new THREE.BoxGeometry();
    given.userData.given = true;
    expect(wiped(over(given))).toEqual(Object.keys(lent.attributes));
  });
  it('is one car\'s alone before there is a circuit, whose shapes go for good, and whose model is put away again even if it is given up', async () => {
    let out = 0;
    const kit = { car: new Map(), unpack: async () => void out++, putAway: () => void out-- } as unknown as Parameters<typeof shapesFor>[0];
    await expect(shapesFor(kit, true, 'didcot', async () => {
      throw new Error('overtaken');
    })).rejects.toThrow();
    expect(out).toBe(0);
    expect(inHand(kit as never, true)).toBeNull();
  });
});
