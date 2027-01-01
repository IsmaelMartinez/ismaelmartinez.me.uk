/** The wheels of a field, which are drawn all together: that each keeps what is its own. */
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { merge, SPOKE, spokesLast } from '../../src/games/grandprix/gl/makes';
import type { Surfaces } from '../../src/games/grandprix/gl/materials';
import { createWheels, sidewall, type Turning } from '../../src/games/grandprix/gl/wheels';

const dull: object = new Proxy({}, { get: () => (): unknown => dull, set: () => true });
beforeAll(() => void vi.stubGlobal('document', { createElement: () => ({ getContext: () => dull }) }));
afterAll(() => void vi.unstubAllGlobals());

const disc = (layers = false): THREE.BufferGeometry => {
  const g = merge([{ geometry: new THREE.CylinderGeometry(0.3, 0.3, 0.2, 9).setAttribute('color', new THREE.BufferAttribute(new Float32Array(200 * 3).fill(0.8), 3)), material: 'tyre' }], [])!;
  if (layers) Object.assign(g.userData, { real: [0, 30], lean: [30, 12], proxy: [42, 6] });
  return g;
};
const mats = { car: <T extends THREE.Material>(m: T): T => m } as unknown as Surfaces;
const make = (coarse = false, room = 12) => {
  const shapes = { wheels: { front: disc(coarse), rear: disc(coarse) }, hubs: { front: disc(coarse), rear: disc(coarse) }, walls: { front: sidewall(0.325, 0.16), rear: sidewall(0.335, 0.225) } };
  return { shapes, wheels: createWheels(shapes, mats, new THREE.Texture(), false, coarse, room) };
};
const has = (more: Partial<Turning> = {}): Turning => ({ soil: new THREE.Vector4(), spin: 0, soft: false, own: false, ...more });
const own = (m: THREE.InstancedMesh, k: number): number[] => [...m.geometry.getAttribute('aOwn').array.slice(k * 4, k * 4 + 4)].map(v => Number(v.toFixed(4)));
const place = (x: number): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(x, 0, 0);

describe('wheels that are drawn all together', () => {
  it('are a handful of draws however many there are, and each has its own mud, speed and set', () => {
    const { wheels } = make();
    for (let k = 0; k < 8; k++) wheels.wheel(place(k), k % 2 === 0, has({ soil: new THREE.Vector4(k / 10, 0, 0, 0), spin: k, soft: k === 2, own: k === 4 }), false, true);
    const out = wheels.lots.filter(l => l.count);
    expect(out).toHaveLength(4);
    for (const l of out) {
      expect(l.count).toBe(4);
      const first = Math.round(new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(l.instanceMatrix.array)).x);
      for (let k = 0; k < 4; k++) {
        const which = first + k * 2;
        expect(own(l, k)).toEqual([which, Number(which === 4), Number(which === 2), 0]);
        expect(l.geometry.getAttribute('aSoil').getX(k)).toBeCloseTo(which / 10, 6);
      }
    }
    wheels.clear();
    expect(wheels.lots.every(l => l.count === 0)).toBe(true);
  });
  it('know which of them are turned inside out, and how hot a disc is', () => {
    const { wheels } = make();
    wheels.hub(place(1), true, 0.5, true);
    wheels.hub(place(1).multiply(new THREE.Matrix4().makeScale(-1, 1, 1)), true, 0.25, false);
    const lot = wheels.lots.find(l => l.count === 2)!;
    expect(own(lot, 0)).toEqual([0, 1, 0, 0.5]);
    expect(own(lot, 1)).toEqual([0, 2, 0, 0.25]);
  });
  it('are the lighter layer for a car some way off, where nobody can read them, and a light one again in the shadow', () => {
    const { wheels } = make(true);
    wheels.wheel(place(0), true, has(), true, false);
    const out = wheels.lots.filter(l => l.count);
    expect(out).toHaveLength(1);
    const { drawRange } = out[0].geometry;
    expect(drawRange).toMatchObject({ start: 30, count: 12 });
    const call = (name: 'onBeforeShadow' | 'onAfterShadow'): void => (out[0][name] as () => void)();
    call('onBeforeShadow');
    expect(drawRange).toMatchObject({ start: 42, count: 6 });
    call('onAfterShadow');
    expect(drawRange).toMatchObject({ start: 30, count: 12 });
  });
  it('throw their shadows with a material of their own, or the renderer looks its one for everybody up again at every turn', () => {
    for (const coarse of [false, true]) expect(make(coarse).wheels.lots.filter(l => l.castShadow).map(l => Boolean(l.customDepthMaterial))).not.toContain(false);
  });
  it('do without their spokes for as long as every one of them goes too fast for spokes to be seen', () => {
    const { shapes } = make();
    const part = (material: string) => ({ geometry: new THREE.BoxGeometry(), material });
    const front = spokesLast(merge([part('spoke'), part('tyre')], [])!);
    // Laid in another order, with nothing lost: twelve triangles of each, the spokes at the end.
    const codes = Array.from(front.index!.array, v => Math.round(front.attributes.color.getW(v) * 255) === SPOKE);
    expect(codes).toEqual(Array.from({ length: 72 }, (_, k) => k >= 36));
    const wheels = createWheels({ ...shapes, wheels: { front, rear: front } }, mats, new THREE.Texture(), false, false, 12);
    const drawn = (...spins: number[]): number => {
      wheels.clear();
      for (const spin of spins) wheels.wheel(place(0), true, has({ spin }), false, false);
      return wheels.lots.find(l => l.count)!.geometry.drawRange.count;
    };
    expect([drawn(2, 2), drawn(2, 0.2), drawn(0.2, 2), drawn(3)]).toEqual([36, 72, 72, 36]);
  });
  it('leave out what there is no room for, and leave the shapes they borrowed when they go', () => {
    const { shapes, wheels } = make(false, 2);
    for (let k = 0; k < 5; k++) wheels.wheel(place(k), true, has(), false, true);
    expect(Math.max(...wheels.lots.map(l => l.count))).toBe(2);
    let gone = 0;
    for (const g of [shapes.wheels.front, shapes.walls.front]) g.addEventListener('dispose', () => gone++);
    wheels.dispose();
    expect(gone).toBe(0);
    expect(shapes.wheels.front.getAttribute('position').count).toBeGreaterThan(0);
  });
});
