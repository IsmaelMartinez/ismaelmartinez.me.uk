import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Soup, type V3 } from '../../src/games/grandprix/gl/build';
import { railing, RAILS, RAIL_TOP, stacked, stackShape } from '../../src/games/grandprix/gl/barriers';

describe('a stack of tyres', () => {
  const corners = (g: THREE.BufferGeometry, [start, count]: [number, number]): THREE.Vector3[] => Array.from({ length: count }, (_, k) => new THREE.Vector3().fromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute, g.index!.getX(start + k)));
  it.each([true, false])('is a whole one from near by, from far off and to the sun (lite %s)', lite => {
    const g = stackShape(lite);
    const { near, far, shade } = g.userData as Record<string, [number, number]>;
    expect(near[0] + near[1]).toBe(far[0]);
    expect(far[0] + far[1]).toBe(shade[0]);
    expect(shade[0] + shade[1]).toBe(g.index!.count);
    // There are thousands in one picture: sixteen triangles from far off, and on a phone four for the shadow.
    expect(far[1] / 3).toBeLessThanOrEqual(16);
    if (lite) expect(shade[1] / 3).toBeLessThanOrEqual(4);
    for (const range of [near, far, shade]) {
      const box = new THREE.Box3().setFromPoints(corners(g, range));
      expect(box.min.y).toBeCloseTo(0, 2);
      expect(box.max.y).toBeCloseTo(1.045, 1);
      // As wide along the wall whichever it is, so that nothing is seen to change when one is swapped for the other.
      for (const v of [box.max.z, -box.min.z]) expect(v).toBeGreaterThan(0.36);
      for (const v of [box.max.z, -box.min.z]) expect(v).toBeLessThan(0.43);
      // And towards the road, but for what throws the shadow, which keeps behind both or they would lie in it.
      if (range === shade && lite) expect(box.max.x).toBeLessThan(0);
      else expect(box.max.x).toBeGreaterThan(0.36);
    }
  });
  it('is swapped for its lighter one stretch by stretch, on the same numbers', () => {
    const shape = stackShape(true);
    const [a, b] = [0, 100].map(x => stacked(shape, new THREE.MeshBasicMaterial(), [{ p: [x, 0, 0], turn: 0, colour: [1, 0, 0] }, { p: [x + 1, 0, 0], turn: 1, colour: [1, 0, 0] }]));
    a.geometry.setDrawRange(...(shape.userData.far as [number, number]));
    expect([b.geometry.drawRange.start, b.geometry.drawRange.count]).toEqual(shape.userData.near);
    expect(a.geometry.getAttribute('position')).toBe(b.geometry.getAttribute('position'));
    expect(a.geometry.index).toBe(b.geometry.index);
    // Left out of the picture by where its own stacks are, not by the shape they share.
    expect(b.boundingSphere!.center.x).toBeCloseTo(100.5, 0);
    expect(b.boundingSphere!.radius).toBeLessThan(3.5);
  });
});

/** The shader's own words, read as sums: enough of the language for these few lines. */
function railAt(x: number, y: number, px: [number, number], front: number): [number, number, number] {
  const js = RAILS.replace(/\/\*\*?[^]*?\*\/|\/\/.*/g, '')
    .replace(/float across_\(float d, float wide, float px\)/, 'function across_(d, wide, px)')
    .replace(/vec3 rail\(vec2 at, vec2 px, float front\)/, 'function rail(at, px, front)')
    .replace(/\bfloat (?=\w+ =)/g, 'let ').replace(/return vec3\(([^]*?)\);\s*}/, 'return [$1]; }');
  const make = new Function('clamp', 'min', 'abs', 'fract', 'smoothstep', 'mix', 'cos', 'sin', `${js}; return rail;`) as (...f: unknown[]) => (at: object, px: object, front: number) => [number, number, number];
  const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
  return make(clamp, Math.min, Math.abs, (v: number) => v - Math.floor(v), (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); },
    (a: number, b: number, t: number) => a + (b - a) * t, Math.cos, Math.sin)({ x, y }, { x: px[0], y: px[1] }, front);
}

describe('a steel rail', () => {
  const heights = Array.from({ length: 97 }, (_, k) => (k + 0.5) / 97 * RAIL_TOP);
  const spread = (px: [number, number]): number => {
    const light = heights.map(y => railAt(1.3, y, px, 1)[1]);
    return Math.max(...light) - Math.min(...light);
  };
  it('has folds beside the car and none where they are finer than the picture', () => {
    expect(spread([0.004, 0.004])).toBeGreaterThan(0.35);
    // A rail nine or ten pixels high, as a phone shows it from sixty metres: anything left here breaks into dashes.
    expect(spread([0.4, 0.1])).toBeLessThan(0.12);
    expect(Math.max(...heights.map(y => Math.abs(railAt(1.3, y, [0.4, 0.1], 1)[0])))).toBeLessThan(0.001);
  });
  it('gets no darker or lighter on the way there', () => {
    const mean = (px: [number, number]): number => heights.reduce((s, y) => s + railAt(1.3, y, px, 1)[1], 0) / heights.length;
    expect(Math.abs(mean([0.4, 0.1]) - mean([0.004, 0.004]))).toBeLessThan(0.03);
  });
  // The shader tells its front from its back by the normal, and a shape turns that to the way its corners go round.
  it.each([1, -1])('looks at the road whichever side of it it stands on (%s)', side => {
    for (const turn of [0, 1, 2.5, 4]) {
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const way: V3 = [s * side, 0, -c * side];
      const foot = (along: number): V3 => [c * along - s * side * 5, 0, s * along + c * side * 5];
      const soup = new Soup();
      railing(soup, foot(0), foot(4), 8, 12, [way, way], [1, 0.5]);
      const g = soup.geometry();
      const [p, n, uv] = ['position', 'normal', 'uv'].map(k => g.getAttribute(k));
      for (let k = 0; k < 4; k++) {
        expect(n.getX(k) * way[0] + n.getZ(k) * way[2]).toBeCloseTo(1, 2);
        // And what is painted on it stays where it was: metres along the road, from the foot up, and as high as it is left at either end.
        const along = p.getX(k) * c + p.getZ(k) * s;
        expect(uv.getX(k)).toBeCloseTo(8 + along, 3);
        expect(p.getY(k)).toBeCloseTo(uv.getY(k) * (along > 2 ? 0.5 : 1), 3);
      }
    }
  });
  it('makes up its mind round a bend so tight that its two ends face apart', () => {
    for (const [a, b] of [[[0, 0, 0], [4, 0, 0]], [[4, 0, 0], [0, 0, 0]]] as [V3, V3][]) {
      const soup = new Soup();
      railing(soup, a, b, 0, 4, [[0.8, 0, 0.6], [0.95, 0, -0.31]]);
      const n = soup.geometry().getAttribute('normal');
      for (let k = 0; k < 4; k++) expect(Number.isFinite(n.getX(k))).toBe(true);
    }
  });
});
