import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { lightened, shared, type Body, type Built, type Ranges } from '../../src/games/grandprix/gl/bodies';

/** A ball with a colour and a finish to every corner, as the parts of a car have. */
function lump(x: number, r: number, fine = 12): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, fine, fine).translate(x, 0.5, 0);
  const n = g.attributes.position.count;
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.5), 3));
  return g;
}
const count = (g: THREE.BufferGeometry): number => g.index!.count;
/** Where the corners are that a range of a list draws: how far back and how far ahead. */
function reach(g: THREE.BufferGeometry, [from, n]: readonly [number, number]): [number, number] {
  const xs = Array.from({ length: n }, (_, k) => g.attributes.position.getX(g.index!.getX(from + k)));
  return [xs.reduce((a, b) => Math.min(a, b)), xs.reduce((a, b) => Math.max(a, b))];
}
const ranges = (g: THREE.BufferGeometry): Ranges => g.userData as Ranges;

describe('the bodies of the teams', () => {
  const [tub, noseA, noseB, tailA, tailB] = [lump(0, 1), lump(2, 0.3), lump(2, 0.4, 16), lump(-2, 0.3), lump(-2, 0.4, 16)];
  const cars: Built[] = [[[noseA], [tub], [tailA]], [[noseB], [tub], [tailB]]];
  const light: Built = [[lump(2, 0.3, 5)], [lump(0, 1, 5)], [lump(-2, 0.3, 5)]];
  const made = shared(cars, 0.2, light).map(make => make());

  it('keep what they have in common once, and every corner once for all its wings', () => {
    const all = made.flatMap((b: Body) => [...b.whole, b.nose, b.tail]);
    for (const name of ['position', 'normal', 'color']) expect(new Set(all.map(g => g.attributes[name])).size, name).toBe(1);
    expect(made[0].whole[0].attributes.position.count).toBe([tub, noseA, noseB, tailA, tailB, ...light.flat()].reduce((n, g) => n + g.attributes.position.count, 0));
    for (const b of made) expect(new Set([...b.whole, b.nose, b.tail].map(g => g.index)).size).toBe(1);
    expect(made[0].whole[0].index).not.toBe(made[1].whole[0].index);
  });
  it('are drawn with the wings that are on them, near, further away and as a shadow', () => {
    made.forEach((b, k) => {
      const [nose, body, tail] = cars[k].map(list => list.reduce((n, g) => n + count(g), 0));
      expect(b.whole.map(g => ranges(g).real[1])).toEqual([body, nose + body, body + tail, nose + body + tail]);
      expect([ranges(b.nose).real[1], ranges(b.tail).real[1]]).toEqual([nose, tail]);
      for (const layer of ['real', 'lean', 'proxy'] as const) {
        const r = k && layer !== 'proxy' ? 0.4 : 0.3;
        const near = (g: THREE.BufferGeometry, to: [number, number]): void => reach(g, ranges(g)[layer]).forEach((v, q) => expect(Math.abs(v - to[q]), `${k} ${layer}`).toBeLessThan(0.3));
        near(b.whole[0], [-1, 1]);
        near(b.whole[1], [-1, 2 + r]);
        near(b.whole[2], [-2 - r, 1]);
        near(b.whole[3], [-2 - r, 2 + r]);
        near(b.nose, [2 - r, 2 + r]);
        near(b.tail, [-2 - r, -2 + r]);
      }
      const g = b.whole[3];
      expect(ranges(g).lean[1]).toBeLessThan(ranges(g).real[1] * 0.8);
      expect([g.drawRange.start, g.drawRange.count]).toEqual(ranges(g).real);
    });
  });
  it('throw one shadow between them while they are whole, and their own when they are not', () => {
    expect(made[0].whole[3].userData.shade).toBeDefined();
    expect(made[0].whole[3].userData.shade).toBe(made[1].whole[3].userData.shade);
    for (const b of made) for (const g of [...b.whole.slice(0, 3), b.nose, b.tail]) expect(g.userData.shade).toBeUndefined();
  });
  it('are kept in as many lots as short numbers can count', () => {
    const own = [0.3, 0.35, 0.4].map(r => lump(2, r, 160));
    const many = shared(own.map((nose): Built => [[nose], [tub], [tailA]])).map(make => make());
    // Twenty-six thousand corners each: two of them go together, and the third has a lot of its own.
    expect(many.map(b => b.whole[3].attributes.position === many[0].whole[3].attributes.position)).toEqual([true, true, false]);
    for (const [k, b] of many.entries()) {
      expect(b.whole[3].index!.array).toBeInstanceOf(Uint16Array);
      expect(reach(b.nose, ranges(b.nose).real)[1]).toBeCloseTo(2 + [0.3, 0.35, 0.4][k], 2);
    }
  });
  it('can be run together for a phone, with each of them still able to come off', () => {
    const b = lightened(cars[1], 0.25);
    const sizes = b.whole.map(g => ranges(g).real[1]);
    expect(sizes[3]).toBeLessThan(ranges(made[1].whole[3]).real[1] * 0.8);
    expect(sizes[0] + ranges(b.nose).real[1]).toBe(sizes[1]);
    expect(sizes[1] + ranges(b.tail).real[1]).toBe(sizes[3]);
    expect(reach(b.whole[0], ranges(b.whole[0]).real)[1]).toBeLessThan(1.2);
    expect(reach(b.nose, ranges(b.nose).real)[0]).toBeGreaterThan(1.4);
  });
});
