import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { merge, shod, sidewall, withProxy, type CarView } from '../../src/games/grandprix/gl/cars';

/** A car as the marking of its wheels sees it: new, on the harder tyres, and standing still. */
const fresh = () => ({
  v: { soft: [false, false, false, false], sets: { old: false, fresh: false }, work: null, spun: { front: { value: 0 }, rear: { value: 0 } } } as unknown as CarView,
  c: { softs: false, pit: null, health: { soft: false } } as unknown as Omit<Parameters<typeof shod>[1], 'pit'> & { pit: { phase: string } | null }
});
const wear = (v: CarView, c: ReturnType<typeof fresh>['c'], own: boolean): void => shod(v, c as Parameters<typeof shod>[1], own);
const off = (...which: number[]) => ({ lift: [0, 0], off: [0, 1, 2, 3].map(w => which.includes(w)), nose: 'fine', tail: 'fine' }) as unknown as CarView['work'];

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
  it('leaves the asset it was made of whole, and drops the copies on the way', () => {
    const parts = [{ geometry: box(), material: 'carbon' }, { geometry: box(), material: 'white' }];
    const before = parts.map(p => arrays(p.geometry).map(a => a.byteLength));
    const copies: THREE.BufferGeometry[] = [];
    for (const { geometry } of parts) {
      const clone = geometry.clone.bind(geometry);
      geometry.clone = () => {
        const c = clone();
        copies.push(c);
        return c;
      };
    }
    const one = merge(parts, [])!;
    expect(parts.map(p => arrays(p.geometry).map(a => a.byteLength))).toEqual(before);
    expect(copies).toHaveLength(2);
    for (const c of copies) expect(arrays(c).every(a => a.byteLength === 0)).toBe(true);
    expect(one.getAttribute('position').count).toBe(parts.reduce((n, p) => n + p.geometry.getAttribute('position').count, 0));
  });
});
