/** What comes off a car, and that cutting it out holds nobody up. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cut } from '../../src/games/grandprix/gl/cover';

/** A ball with a colour in sixteen bits and a normal in whole numbers, as the shapes of a car are kept. */
function ball(fine: number, r = 1): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, fine, fine);
  const { count } = g.attributes.position;
  g.setAttribute('color', new THREE.BufferAttribute(Uint16Array.from({ length: count * 4 }, (_, k) => (k % 4 === 3 ? 5 * 257 : Math.round((g.attributes.position.getX(k >> 2) + 1) * 30000))), 4, true));
  g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(g.attributes.normal.array, v => Math.round(v * 127)), 3, true));
  return g;
}
const area = (g: THREE.BufferGeometry): number => {
  const [p, i] = [g.attributes.position, g.index!];
  const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
  let sum = 0;
  for (let k = 0; k < i.count; k += 3) {
    [a, b, c].forEach((v, q) => v.fromBufferAttribute(p, i.getX(k + q)));
    sum += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return sum;
};

describe('a shape that is cut', () => {
  const g = ball(60);
  const half = cut(g, [[[1, 0, 0], 0.013]]);
  it('ends on the cut, and lacks nothing on the side that is kept', () => {
    const p = half.attributes.position;
    let least = Infinity;
    for (let k = 0; k < p.count; k++) least = Math.min(least, p.getX(k));
    expect(least).toBeCloseTo(0.013, 6);
    // Archimedes: the skin of a ball beyond a plane goes by how thick the cap is.
    expect(area(half) / area(g)).toBeCloseTo((1 - 0.013) / 2, 3);
    expect(area(cut(g, [[[1, 0, 0], 0.2], [[0, 1, 0], 0.1]])) + area(cut(g, [[[1, 0, 0], 0.2], [[0, -1, 0], -0.1]]))).toBeCloseTo(area(cut(g, [[[1, 0, 0], 0.2]])), 5);
  });
  it('is kept as it was, with what a corner on the cut has in between', () => {
    for (const [name, a] of Object.entries(g.attributes)) {
      const b = half.attributes[name] as THREE.BufferAttribute;
      expect(b.array.constructor, name).toBe((a as THREE.BufferAttribute).array.constructor);
      expect([b.itemSize, b.normalized], name).toEqual([a.itemSize, a.normalized]);
    }
    const [p, c] = [half.attributes.position, half.attributes.color];
    for (let k = 0; k < p.count; k++) {
      expect(c.getX(k)).toBeCloseTo(((p.getX(k) + 1) * 30000) / 65535, 3);
      expect(c.getW(k)).toBeCloseTo(5 / 255, 6);
    }
  });
  it('keeps a corner once however many triangles meet in it', () => {
    expect(half.attributes.position.count).toBeLessThan(g.attributes.position.count * 0.65);
  });
});
