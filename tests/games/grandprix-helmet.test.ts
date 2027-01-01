import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { helmetIn, wornOn } from '../../src/games/grandprix/gl/podium';
import { carParts, type P3 } from './grandprix-model';

const parts = carParts();
const corners = (part: string, ...stuff: string[]): P3[] => parts.get(part)!.filter(p => !stuff.length || stuff.includes(p.stuff)).flatMap(p => p.at);
const span = (list: readonly P3[], k: 0 | 1 | 2): [number, number] => [Math.min(...list.map(p => p[k])), Math.max(...list.map(p => p[k]))];
/** The middle of the head in the car, as helmet.py has it: ahead and up. */
const [HX, HZ] = [-0.1, 0.738];

describe('the shape of the helmet', () => {
  const shell = corners('driver', 'helmet');
  const foot = span(shell, 1)[0];

  it('is no ball: drawn in at the sides, with a chin bar standing out past the brow', () => {
    const [right, left] = span(shell, 2);
    expect(left - right).toBeLessThan(0.255);
    const chin = span(shell.filter(p => p[1] < HZ - 0.05), 0)[1];
    // The ball it was reached 0.145 ahead at its middle, and less at the chin.
    expect(chin).toBeGreaterThan(HX + 0.153);
    expect(chin).toBeGreaterThan(span(shell.filter(p => p[1] > HZ + 0.05), 0)[1] + 0.012);
  });
  it('stands on a level foot, and is as tall as the crew and the camera over it expect', () => {
    for (const round of [(p: P3) => p[0] > HX + 0.08, (p: P3) => p[0] < HX - 0.08, (p: P3) => Math.abs(p[2]) > 0.08]) expect(span(shell.filter(round), 1)[0] - foot).toBeLessThan(0.02);
    expect(span(shell, 1)[1]).toBeCloseTo(HZ + 0.1357, 2);
  });
  it('is closed at the foot over dark cloth that goes down into the collar and spreads there: pale and straight it was a stovepipe', () => {
    expect(corners('lid', 'white')).toEqual([]);
    const cloth = corners('lid', 'pad').filter(p => p[1] < foot - 0.005);
    const wide = (list: readonly P3[]) => span(list, 2)[1] - span(list, 2)[0];
    const low = span(cloth, 1)[0];
    expect(low).toBeLessThan(foot - 0.05);
    expect(wide(cloth.filter(p => p[1] < low + 0.005))).toBeGreaterThan(wide(cloth.filter(p => p[1] > low + 0.03)) + 0.015);
  });
  it('wears its seal and pivots close, or from behind they stand out like ears', () => {
    expect(span(corners('lid', 'dark'), 2)[1] - span(shell, 2)[1]).toBeLessThan(0.006);
  });
});

describe('the helmet taken out of a car', () => {
  /** As `cars.ts` has a driver: on his head group the trim and then the shell, and a poorer dome beside a figure for farther off. */
  function car() {
    const lid = new THREE.MeshStandardMaterial({ userData: { coat: { of: 'lid' } } });
    const [trim, dome] = [new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), new THREE.Mesh(new THREE.SphereGeometry(), lid)];
    const head = new THREE.Group().add(trim, dome);
    head.name = 'head';
    return { root: new THREE.Group().add(new THREE.Group().add(head), new THREE.Group().add(new THREE.Mesh(), new THREE.Mesh(new THREE.SphereGeometry(), lid))), trim, dome };
  }

  it('brings its rim, seal and balaclava with it, and they go where the shell goes, the mirrored scene included', () => {
    for (const mirrored of [false, true]) {
      const { root, trim, dome } = car();
      const { mesh, follow } = wornOn(helmetIn(root)!, mirrored);
      expect(mesh.geometry).toBe(dome.geometry);
      const [worn] = mesh.children as THREE.Mesh[];
      expect(worn.geometry).toBe(trim.geometry);
      expect(worn.material).toBe(trim.material);
      follow(new THREE.Matrix4().makeTranslation(1, 2, 3));
      mesh.updateMatrixWorld(true);
      expect(worn.matrixWorld.elements).toEqual(mesh.matrix.elements);
      expect(worn.castShadow).toBe(true);
    }
  });
});
