import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createRear } from '../../src/games/grandprix/gl/mirror';
import { LIGHT } from '../../src/games/grandprix/gl/post';
import { warm } from '../../src/games/grandprix/gl/warm';

/** A renderer that draws nothing and remembers what it was shown. */
function rig() {
  const seen: { mesh: THREE.Mesh; count: number; pieces: number; shadows: boolean; film: unknown }[] = [];
  let target: unknown = null;
  const renderer = {
    autoClear: true, sortObjects: true, shadowMap: { autoUpdate: true, needsUpdate: false },
    getRenderTarget: () => target, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    setRenderTarget: (t: unknown) => (target = t),
    compile: vi.fn((s: THREE.Scene) => new Set(s.children.flatMap(o => (o as THREE.Mesh).material ?? []))),
    properties: { get: () => ({ currentProgram: { isReady: () => true } }) },
    render(s: THREE.Scene) {
      for (const o of s.children as THREE.Mesh[]) {
        if (!o.isMesh) continue;
        // As a stand of trees does, which would otherwise be drawn with nothing in it.
        o.onBeforeShadow(...([] as unknown as Parameters<THREE.Mesh['onBeforeShadow']>));
        const g = o.geometry as THREE.InstancedBufferGeometry;
        if (o.visible && !o.frustumCulled) seen.push({ mesh: o, count: g.drawRange.count, pieces: g.instanceCount ?? 1, shadows: renderer.shadowMap.autoUpdate, film: target });
      }
    },
    getContext: () => ({ fenceSync: () => ({}), flush() {}, clientWaitSync: () => 1, deleteSync() {}, TIMEOUT_EXPIRED: 2 })
  };
  const scene = new THREE.Scene();
  const look = new THREE.MeshBasicMaterial();
  const plain = new THREE.Mesh(new THREE.PlaneGeometry(), look);
  plain.castShadow = true;
  // Out of sight, inside something out of sight, with nothing in it yet.
  const cards = new THREE.InstancedBufferGeometry();
  cards.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
  cards.instanceCount = 0;
  const empty = new THREE.Mesh(cards, new THREE.MeshBasicMaterial());
  empty.visible = false;
  empty.onBeforeShadow = () => {
    cards.instanceCount = 0;
  };
  const hidden = new THREE.Group();
  hidden.visible = false;
  hidden.add(empty);
  plain.add(hidden);
  scene.add(new THREE.DirectionalLight(), plain);
  const later = new THREE.Mesh(new THREE.PlaneGeometry(), look);
  return { renderer, gl: renderer as unknown as THREE.WebGLRenderer, seen, scene, plain, empty, cards, later };
}

describe('warming a circuit up', () => {
  it.each([320, 640])('is for the very sorts of picture that are drawn later, the mirrors %i wide and the reflections included', async wide => {
    const { gl, seen, scene, plain } = rig();
    const sort = (t: unknown): string => {
      const { texture, samples, depthBuffer } = t as THREE.WebGLRenderTarget;
      return [texture.format, texture.type, samples, depthBuffer].join();
    };
    // What each of them draws into, by its own account.
    const used: string[] = [];
    const spy = { shadowMap: {}, autoClear: true, setRenderTarget: (t: unknown) => void (t && used.push(sort(t))), render() {}, clear() {}, getSize: (v: THREE.Vector2) => v, initRenderTarget() {} } as unknown as THREE.WebGLRenderer;
    const rear = createRear(spy, wide);
    rear.draw(scene, { x: 0, y: 0, z: 0, a: 0 } as never, 0, { visible: true }, 1);
    expect(used).toHaveLength(1);
    await warm(gl, scene, 4, [scene], () => true, undefined, undefined, rear.samples);
    const made = new Set(seen.filter(q => q.mesh === plain).map(q => sort(q.film)));
    expect(made).toContain(used[0]);
    expect(made).toContain([THREE.RGBAFormat, THREE.HalfFloatType, 4, true].join());
    // And the reflections, which are never smoothed.
    expect(made).toContain([LIGHT.format, LIGHT.type, 0, true].join());
  });
  it('draws everything there is and will be, shown or not, and leaves it as it was', async () => {
    const { renderer, gl, seen, scene, plain, empty, cards, later } = rig();
    const kids = scene.children;
    const hook = empty.onBeforeShadow;
    const last = vi.fn();
    await warm(gl, scene, 4, [scene, later], () => true, last);
    expect(new Set(seen.map(s => s.mesh))).toEqual(new Set([plain, empty, later]));
    // Three corners of one of each is enough.
    expect(seen.every(s => s.count === 3 && s.pieces === 1)).toBe(true);
    // Into both sorts of picture, and the shadow map only for what throws a shadow.
    expect(new Set(seen.map(s => (s.film as THREE.WebGLRenderTarget).samples))).toEqual(new Set([4, 0]));
    for (const s of seen) expect(s.shadows).toBe(s.mesh.castShadow);
    expect(last).toHaveBeenCalledOnce();

    expect(scene.children).toBe(kids);
    expect(scene.matrixWorldAutoUpdate).toBe(true);
    expect([empty.visible, empty.frustumCulled, cards.instanceCount, cards.drawRange.count]).toEqual([false, true, 0, Infinity]);
    expect(empty.onBeforeShadow).toBe(hook);
    expect(Object.hasOwn(plain, 'onBeforeShadow')).toBe(false);
    expect(plain.children).toHaveLength(1);
    // The shadow map holds nothing of the scene now, so whoever draws next has to lay it again.
    expect(renderer.shadowMap.needsUpdate).toBe(true);
    expect([renderer.autoClear, renderer.sortObjects, renderer.shadowMap.autoUpdate, gl.getRenderTarget()]).toEqual([true, true, true, null]);
  });

  it('stands down when a later load has overtaken it', async () => {
    const { gl, seen, scene } = rig();
    const last = vi.fn();
    await warm(gl, scene, 0, [scene], () => false, last);
    expect(seen).toHaveLength(0);
    expect(last).not.toHaveBeenCalled();
  });

  it('draws nothing more once overtaken while it waits for the card', async () => {
    const { renderer, gl, seen, scene } = rig();
    let mine = true;
    // The later load comes, and lets go of this one's shapes, while the shaders are still being worked on.
    renderer.getContext = () => ({ fenceSync: () => ({}), flush() {}, clientWaitSync: () => ((mine = false), 2), deleteSync() {}, TIMEOUT_EXPIRED: 2 });
    await warm(gl, scene, 4, [scene], () => mine);
    expect(seen).toHaveLength(0);
  });

  it('makes ready only what it is given, in the light of the whole scene', async () => {
    const { gl, seen, scene, later } = rig();
    await warm(gl, scene, 4, [later], () => true);
    expect(new Set(seen.map(s => s.mesh))).toEqual(new Set([later]));
  });
});
