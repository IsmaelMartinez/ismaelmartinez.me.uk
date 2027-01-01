/** What stands along the road throws its shadow once, and whatever moves throws it every time. */
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { casters, createStanding } from '../../src/games/grandprix/gl/standing';

vi.mock('../../src/games/grandprix/gl/slim', () => ({
  shadowTarget: (_: unknown, light: THREE.DirectionalLight) => {
    light.shadow.camera.updateProjectionMatrix();
    return { name: 'kept', depthTexture: { name: 'kept', dispose() {} }, dispose() {} };
  }
}));

const thing = (name: string, x = 0, more: Partial<THREE.Mesh> = {}): THREE.Mesh => Object.assign(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2).translate(x, 0, 0)), { name, castShadow: true }, more);

const SIZE = 1024;

describe('the shadows of a phone', () => {
  /** What was drawn into which map, in the order it was. */
  let log: string[];
  const world = new THREE.Group().add(thing('wall'), thing('far', 300), thing('grass', 0, { castShadow: false }), thing('crowd', 0, { frustumCulled: false }), new THREE.Group().add(thing('stand', 20)));
  const [wall, , , , inner] = world.children;
  const hidden = inner.children[0];
  const cars = new THREE.Group().add(thing('car'));
  const scene = new THREE.Scene().add(world, cars);
  const light = new THREE.DirectionalLight();
  const [across, upward, sun] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)];
  const map = { autoUpdate: true, needsUpdate: false } as THREE.WebGLShadowMap;
  let bound = '';
  /** Which part of the layer was copied, and the shadow's own matrix while the layer was drawn. */
  let copied = new THREE.Box2();
  const layer = new THREE.Matrix4();
  const named = (o: unknown): string => (o as { name: string }).name;
  const renderer = {
    shadowMap: map, setRenderTarget: (o: unknown) => void (bound = named(o)),
    clear: () => void log.push(`wipe ${bound}`), copyTextureToTexture: (a: unknown, b: unknown, from: THREE.Box2) => {
      log.push(`${named(a)} to ${named(b)}`);
      copied = from.clone();
    }
  } as unknown as THREE.WebGLRenderer;
  /** As the renderer does it: nothing unless it is due, the map wiped, and then whatever is in the box. */
  const render = (_: unknown, what: THREE.Object3D): void => {
    if (!map.needsUpdate) return;
    map.needsUpdate = false;
    light.shadow.updateMatrices(light);
    if (named(light.shadow.map) === 'kept') layer.copy(light.shadow.matrix);
    renderer.setRenderTarget(light.shadow.map as THREE.WebGLRenderTarget);
    renderer.clear();
    const draw = (o: THREE.Object3D): void => {
      if (!o.visible) return;
      if (o instanceof THREE.Mesh && o.castShadow && (!o.frustumCulled || light.shadow.getFrustum().intersectsObject(o))) log.push(`${o.name} in ${bound}`);
      o.children.forEach(draw);
    };
    draw(what);
  };
  const standing = createStanding(renderer, render as never);
  const spot = new THREE.Vector3();
  const frame = (x: number): string[] => {
    log = [];
    standing.box(spot.set(x, 0, 0), across, upward, sun, 92 / SIZE);
    light.target.position.copy(spot);
    light.position.copy(spot).addScaledVector(sun, 100);
    light.updateMatrixWorld();
    light.target.updateMatrixWorld();
    standing.draw([light], scene, new THREE.Camera(), now => {
      hidden.visible = now;
    });
    return log;
  };
  beforeEach(() => {
    const c = light.shadow.camera;
    [c.left, c.right, c.top, c.bottom, c.near, c.far] = [-46, 46, 46, -46, 1, 260];
    light.shadow.mapSize.setScalar(SIZE);
    light.shadow.map = { name: 'own', depthTexture: { name: 'own' } } as never;
    scene.updateMatrixWorld(true);
    hidden.visible = false;
    standing.of(world, light);
  });
  const STILL = ['wipe kept', 'wall in kept', 'stand in kept'];
  const MOVING = ['kept to own', 'car in own', 'crowd in own'];

  it('are those of what stands still, laid once, and those of whatever moves over a copy of them', () => {
    expect(casters(world).map(l => l.map(o => o.name))).toEqual([['wall', 'far', 'stand'], ['crowd']]);
    // What is hidden in the picture is in the way of the sun all the same, and hidden again after.
    expect(frame(0)).toEqual([...STILL, ...MOVING]);
    expect(hidden.visible).toBe(false);
    expect(frame(0.5)).toEqual(MOVING);
    expect(light.shadow.map).toMatchObject({ name: 'own' });
    expect(renderer.clear).not.toBe(undefined);
    expect(log.filter(l => l.startsWith('wipe'))).toEqual([]);
  });
  it('are laid again every few metres, while the map itself goes along with the camera a square at a time', () => {
    let laid = 0;
    let was = NaN;
    for (let x = 0; x < 100; x += 1.4) {
      laid += Number(frame(x).includes('wipe kept'));
      // Where the shadows end is never a jump from where it was, or it would be seen to hop over a stand.
      expect(Math.abs(spot.x - x)).toBeLessThan(0.05);
      // And whatever is copied lies exactly where the map has it.
      const [in_, out] = [new THREE.Vector3(x + 7, 3, -12).applyMatrix4(layer), new THREE.Vector3(x + 7, 3, -12).applyMatrix4(light.shadow.matrix)];
      expect(copied.getSize(new THREE.Vector2()).toArray()).toEqual([SIZE, SIZE]);
      expect(in_.x * (SIZE + 96) - copied.min.x).toBeCloseTo(out.x * SIZE, 3);
      expect(in_.y * (SIZE + 96) - copied.min.y).toBeCloseTo(out.y * SIZE, 3);
      expect(in_.z).toBeCloseTo(out.z, 6);
      expect(Math.min(copied.min.x, copied.min.y)).toBeGreaterThanOrEqual(0);
      expect(Math.max(copied.max.x, copied.max.y)).toBeLessThanOrEqual(SIZE + 96);
      was = spot.x;
    }
    expect(was).toBeGreaterThan(95);
    expect(laid).toBeLessThan(15);
    expect(laid).toBeGreaterThan(9);
    expect([light.shadow.mapSize.x, light.shadow.camera.right]).toEqual([SIZE, 46]);
  });
  it('are laid again when something in the box has come into view or gone, and not for what is out of reach', () => {
    frame(0);
    world.children[1].visible = false;
    expect(frame(0)).toEqual(MOVING);
    wall.visible = false;
    expect(frame(0)).toEqual(['wipe kept', 'stand in kept', ...MOVING]);
    wall.visible = world.children[1].visible = true;
  });
  it('do for once and no longer when a mirror asked for them, which has left things out', () => {
    map.autoUpdate = false;
    wall.visible = false;
    frame(0);
    map.autoUpdate = true;
    expect(frame(0)).toContain('wipe kept');
    wall.visible = true;
    frame(0);
    expect(frame(0)).toEqual(MOVING);
  });
});
