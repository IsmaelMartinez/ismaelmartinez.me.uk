import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Soup, type V3 } from '../../src/games/grandprix/gl/build';
import { seededRng } from '../../src/games/engine/math';

/** Every corner of every triangle, as the card would read it. */
const corners = (g: THREE.BufferGeometry, name: string, size: number): number[][] => {
  const a = g.getAttribute(name);
  return Array.from(g.index!.array, k => Array.from({ length: size }, (_, q) => a.getComponent(k, q)));
};

describe('shapes packed for the graphics card', () => {
  it('hands over the same triangles, corner for corner', () => {
    const rng = seededRng(3);
    const soup = new Soup();
    const want: { p: V3; c: V3; f: number[]; u: number[] }[] = [];
    for (let k = 0; k < 300; k++) {
      // The odd one is a lamp, and the odd one the last row of a stand.
      const f = [k % 50 === 7 ? 3936 + (k % 3) : rng(), k % 9 === 0 ? 2 : rng()];
      const c: V3 = [rng() * 0.02, rng(), rng() * 3];
      const at = Array.from({ length: 4 }, (): V3 => [rng() * 2000 - 1000, rng() * 60, rng() * 2000 - 1000]) as [V3, V3, V3, V3];
      const uv = Array.from({ length: 8 }, () => rng() * 400);
      soup.quad(...at, c, f[0], f[1], uv);
      for (const q of [0, 1, 2, 0, 2, 3]) want.push({ p: at[q], c, f, u: uv.slice(q * 2, q * 2 + 2) });
    }
    const g = soup.geometry();
    const [p, c, f, u, n] = [corners(g, 'position', 3), corners(g, 'color', 3), corners(g, 'aFin', 2), corners(g, 'uv', 2), corners(g, 'normal', 3)];
    expect(p).toHaveLength(want.length);
    want.forEach((w, k) => {
      w.p.forEach((v, q) => expect(p[k][q]).toBeCloseTo(v, 3));
      w.c.forEach((v, q) => expect(Math.abs(c[k][q] - v)).toBeLessThanOrEqual(v * 0.001));
      w.f.forEach((v, q) => expect(Math.abs(f[k][q] - v)).toBeLessThan(0.001));
      w.u.forEach((v, q) => expect(u[k][q]).toBeCloseTo(v, 3));
      expect(Math.hypot(...n[k])).toBeCloseTo(1, 3);
    });
  });

  it('counts the rows of a stand exactly, below nought as well', () => {
    for (const row of [1999, 3687, -3687]) {
      const soup = new Soup();
      soup.quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [1, 1, 1], row, 0.8);
      const fin = soup.geometry().getAttribute('aFin') as THREE.InterleavedBufferAttribute;
      expect(fin.getX(0)).toBe(row);
      // Node may have no half floats, so what was chosen is looked at too.
      expect(fin.data.array instanceof Float32Array).toBe(Math.abs(row) > 2000 || typeof Float16Array === 'undefined');
    }
  });

  it('shares the corners of a rail from piece to piece, and never two that differ', () => {
    const soup = new Soup();
    const up: V3 = [0, 1, 0];
    for (let k = 0; k < 10; k++) soup.quad([k, 0, 0], [k, 0, 1], [k + 1, 0, 1], [k + 1, 0, 0], [0.2, 0.2, 0.2], 0.5, 0, undefined, [up, up, up, up]);
    soup.quad([0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0], [0.3, 0.2, 0.2], 0.5, 0, undefined, [up, up, up, up]);
    const g = soup.geometry();
    expect(g.getAttribute('position').count).toBe(22 + 4);
    expect(g.index!.count).toBe(66);
    expect(g.getAttribute('uv')).toBeUndefined();
  });

  it('is empty once it has been handed over, and lets go of the numbers once they are sent', () => {
    const soup = new Soup();
    soup.box(5, 1, 5, 0.3, 2, 2, 2, [1, 1, 1]);
    const g = soup.geometry();
    expect(soup.empty).toBe(true);
    expect(g.boundingSphere!.radius).toBeGreaterThan(1.5);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    p.onUploadCallback();
    expect(p.array).toHaveLength(0);
    // The count is what a draw goes by.
    expect(p.count).toBe(20);
  });
});
