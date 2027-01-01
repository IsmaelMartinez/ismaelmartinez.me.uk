/** The picture the wet road has of the world: what is left out of it, that all of it is back afterwards, and that nobody goes through the whole circuit for it in every frame. */
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Surfaces } from '../../src/games/grandprix/gl/materials';
import { createShine, type ShineUniforms } from '../../src/games/grandprix/gl/shine';

const uniforms = (): ShineUniforms => ({ shineMap: { value: null }, shineMat: { value: new THREE.Matrix4() }, shinePlane: { value: new THREE.Vector4() }, shineOn: { value: 0 } });
const mats = Object.fromEntries(['road', 'pits', 'ground', 'tufts', 'sward', 'kerb', 'water', 'wall'].map(k => [k, new THREE.Material()]));
const to = { ...mats, shine: uniforms(), pond: uniforms() } as unknown as Surfaces;

const circuit = () => {
  const world = new THREE.Group();
  const put = (name: string, m: string, x: number): THREE.Mesh => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2).translate(x, 0, 0), mats[m]);
    o.geometry.computeBoundingSphere();
    Object.assign(o, { name, matrixAutoUpdate: false });
    world.add(o);
    return o;
  };
  for (const m of ['road', 'ground', 'kerb', 'water']) put(m, m, 0);
  put('stand', 'wall', 40);
  put('hill', 'wall', 700);
  put('gone', 'wall', 10).visible = false;
  return world;
};

describe('what a lake or a wet road shows', () => {
  const drawn: string[][] = [];
  const all = (o: THREE.Object3D): string[] => o.children.flatMap(c => (c.visible ? [c.name] : []));
  const world = circuit();
  const scene = new THREE.Scene().add(world);
  const spray = new THREE.Object3D();
  const renderer = { shadowMap: { autoUpdate: true }, setRenderTarget() {}, render: () => void drawn.push([...all(world), ...(spray.visible ? ['spray'] : [])]) } as unknown as THREE.WebGLRenderer;
  const eye = new THREE.PerspectiveCamera(60, 1.6, 0.1, 900);
  eye.position.set(0, 3, 0);
  const shine = createShine(renderer, 0.5);

  it('is everything but itself, what is too far off, the spray, and what nobody had on show', () => {
    shine.of(world, to);
    const cars: (THREE.Vector3 | null)[] = [];
    const [before, walk] = [all(world), vi.spyOn(world, 'traverse')];
    shine.water(scene, eye, 0, to, from => void cars.push(from && from.clone()), spray);
    expect(drawn.at(-1)).toEqual(['road', 'ground', 'kerb', 'stand']);
    // The cars are told where it is seen from, and then that it is over.
    expect(cars.map(c => c?.toArray() ?? null)).toEqual([[0, 3, 0], null]);
    expect(all(world)).toEqual(before);
    expect(spray.visible).toBe(true);
    expect(renderer.shadowMap.autoUpdate).toBe(true);
    expect(to.pond.shineOn.value).toBe(1);
    expect(walk).not.toHaveBeenCalled();
  });

  it('does for as many frames as it is asked to, where it was taken, until there is a cut', () => {
    shine.of(world, to);
    const again = (lasts?: number): number => {
      const was = drawn.length;
      to.pond.shineOn.value = 0;
      shine.water(scene, eye, 0, to, () => {}, spray, lasts);
      expect(to.pond.shineOn.value).toBe(1);
      return drawn.length - was;
    };
    expect([again(3), again(3), again(3), again(3)]).toEqual([1, 0, 0, 1]);
    // The water looks its place up by where the picture was taken, and not by where the eye has gone since.
    const from = to.pond.shineMat.value.clone();
    eye.position.x += 1.4;
    eye.rotation.y += 0.01;
    expect(again(3)).toBe(0);
    expect(to.pond.shineMat.value).toEqual(from);
    eye.rotation.y += 0.5;
    expect(again(3)).toBe(1);
    eye.position.x += 30;
    expect(again(3)).toBe(1);
    eye.fov = 30;
    eye.updateProjectionMatrix();
    expect(again(3)).toBe(1);
    // What comes in at the edge meanwhile is in it: whatever is at the very side of the picture is well inside this one.
    const side = new THREE.Vector3(1, -0.5, 0.5).unproject(eye).sub(eye.position);
    const p = eye.position.clone().addScaledVector(side, -eye.position.y / side.y);
    const q = new THREE.Vector4(p.x, 0, p.z, 1).applyMatrix4(to.pond.shineMat.value);
    expect(Math.abs((q.x / q.w) * 2 - 1)).toBeCloseTo(0.94, 2);
    // A picture of another size, a wet road or the studio's floor in between, and another circuit: each time it is taken afresh.
    shine.size(200, 100);
    expect(again(3)).toBe(1);
    shine.of(world, to);
    expect(again(3)).toBe(1);
    expect([again(), again(), again()]).toEqual([0, 0, 1]);
    eye.fov = 60;
    eye.position.set(0, 3, 0);
    eye.rotation.set(0, 0, 0);
    eye.updateProjectionMatrix();
  });

  it('is nothing to somebody under it, and nothing of a circuit that is gone', () => {
    const was = drawn.length;
    shine.water(scene, eye, 5, to, () => {}, spray);
    expect(drawn).toHaveLength(was);
    expect(to.pond.shineOn.value).toBe(0);
    shine.dispose();
    shine.water(scene, eye, 0, to, () => {}, spray);
    expect(drawn.at(-1)).toContain('water');
  });
});
