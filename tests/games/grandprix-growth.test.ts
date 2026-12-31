import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createSward } from '../../src/games/grandprix/gl/sward';
import { createGrove, detailFor, type Planted, type TreeKit } from '../../src/games/grandprix/gl/trees';
import { seededRng } from '../../src/games/engine/math';

/** What the card holds of an attribute, kept only by the stretches it is sent. */
function card(at: THREE.BufferAttribute): { data: Float32Array; sent: number; draw(): void } {
  let version = -1;
  const c = {
    data: new Float32Array(at.array.length),
    sent: 0,
    draw() {
      if (version === at.version) return;
      const all = version < 0 || !at.updateRanges.length;
      for (const { start, count } of all ? [{ start: 0, count: at.array.length }] : at.updateRanges) {
        c.data.set(at.array.slice(start, start + count) as Float32Array, start);
        c.sent += count * 4;
      }
      at.clearUpdateRanges();
      version = at.version;
    }
  };
  return c;
}

const attribute = (o: THREE.Object3D, name: string): THREE.BufferAttribute => (o as THREE.Mesh).geometry.getAttribute(name) as THREE.BufferAttribute;

describe('the grass round the camera', () => {
  const ground = (x: number, z: number): number | null => (Math.sin(x * 0.4) + Math.cos(z * 0.3) > 0 ? x * 0.01 : null);
  const tufts = (data: Float32Array): string[] => {
    const all: string[] = [];
    for (let k = 0; k < data.length; k += 4) if (data[k + 3]) all.push(data.slice(k, k + 4).join());
    return all.sort();
  };
  const grow = (): ReturnType<typeof createSward> => createSward(new THREE.Material(), new THREE.Vector4(), 96, ground);

  it('is the same after a drive as if it had been planted there, for a fraction of what it holds', () => {
    const camera = new THREE.PerspectiveCamera();
    const sward = grow();
    const kept = card(attribute(sward.mesh, 'aTuft'));
    const rng = seededRng(3);
    let a = 0;
    sward.update(camera);
    kept.draw();
    kept.sent = 0;
    const steps = 160;
    for (let k = 0; k < steps; k++) {
      a += (rng() - 0.5) * 0.3;
      camera.position.x += Math.cos(a) * 1.4;
      camera.position.z += Math.sin(a) * 1.4;
      camera.rotation.y = -a - Math.PI / 2;
      camera.updateMatrixWorld();
      sward.update(camera);
      if (k % 3) kept.draw();
    }
    kept.draw();
    const fresh = grow();
    fresh.update(camera);
    const want = tufts(attribute(fresh.mesh, 'aTuft').array as Float32Array);
    expect(want.length).toBeGreaterThan(500);
    expect(tufts(kept.data)).toEqual(want);
    expect(kept.sent / steps).toBeLessThan(kept.data.byteLength * 0.25);
  });
});

describe('the trees round the camera', () => {
  /** A trunk and a row of sprays. */
  const kit = (): TreeKit => {
    const data: TreeKit['data'] = {};
    for (const w of [0, 1]) {
      data[`oak${w}w`] = new Int16Array([0, 0, 0, 3200, -1, 0, 500, 0, 2400, 0, 300, 800, 0, 160, 1]);
      data[`oak${w}p`] = new Int16Array(Array.from({ length: 100 }, (_, k) => [k, 600 + k * 5, 0, 4000]).flat());
      data[`oak${w}d`] = new Int8Array(Array.from({ length: 100 }, () => [0, 127, 0, 0, 0, 127]).flat());
      data[`oak${w}t`] = new Uint8Array(Array.from({ length: 100 }, (_, k) => [0, k * 2.5]).flat());
    }
    const none = new THREE.Texture();
    return { trees: { oak: { h: 12, k: 100, bark: 0 } }, data, sprays: none, spraysN: none, bark: none };
  };
  const target = { width: 1920, height: 1080 };
  const renderer = {
    getRenderTarget: () => target, setRenderTarget: vi.fn(), getClearColor: (c: THREE.Color) => c, getClearAlpha: () => 1,
    setClearColor: vi.fn(), render: vi.fn(), autoClear: true, shadowMap: { enabled: true }
  } as unknown as THREE.WebGLRenderer;
  const rng = seededRng(8);
  const list: Planted[] = Array.from({ length: 900 }, () => ({ x: (rng() - 0.5) * 900, y: 0, z: (rng() - 0.5) * 300, tall: 14, kind: 'oak' as const, tone: rng(), yaw: 1, far: false }));
  const surfaces = { time: { value: 0 }, dress: (m: THREE.Material) => m } as never;
  const sky = { sun: new THREE.Vector3(0, 1, 0) } as never;

  it('are all there at every distance, in the picture and in the mirror, and only what changed is sent', () => {
    const grove = createGrove(renderer, kit(), surfaces, sky, false, list, { near: 115, shot: 8, samples: 4, cast: true, lite: false });
    const meshes = grove.group.children.filter(o => attribute(o, 'aAlong')) as THREE.Mesh<THREE.InstancedBufferGeometry>[];
    const lists = meshes.map(m => ({ m, light: m.geometry.drawRange.start > 0, tree: card(attribute(m, 'aTree')) }));
    // The shadows are one draw of pictures, with a list of their own.
    const casters = grove.group.children.filter(o => o.customDepthMaterial) as THREE.Mesh<THREE.InstancedBufferGeometry>[];
    expect(casters).toHaveLength(1);
    const caster = { m: casters[0], tree: card(attribute(casters[0], 'aTree')) };
    expect(lists.map(l => l.light)).toEqual([false, true, false, true]);
    for (const { m } of lists.filter(l => l.light)) {
      const { start, count } = m.geometry.drawRange;
      expect(count).toBeLessThan(start * 0.5);
    }
    const camera = new THREE.PerspectiveCamera(70, 16 / 9);
    const back = new THREE.PerspectiveCamera(20, 4);
    const centre = new THREE.Vector3();
    /** Which of the list a camera is given, as the full copy or as the light one. */
    const given = (light: boolean, c: THREE.Camera): Set<string> => {
      const all = new Set<string>();
      for (const l of lists) {
        if (l.light !== light || !l.m.visible) continue;
        l.m.onBeforeRender(renderer, null as never, c, null as never, null as never, null as never);
        for (let k = 0; k < l.m.geometry.instanceCount; k++) all.add(`${l.tree.data[k * 4]},${l.tree.data[k * 4 + 2]}`);
      }
      return all;
    };
    const key = (p: Planted): string => `${Math.fround(p.x)},${Math.fround(p.z)}`;
    const look = new THREE.Vector3();
    const frustum = new THREE.Frustum();
    let checked = 0;
    for (let x = -300; x < 300; x += 1.4) {
      camera.position.set(x, 3, 10);
      camera.lookAt(x + 50, 2, 14);
      back.position.set(x + 6, 1, 10);
      back.lookAt(x - 50, 1, 10);
      camera.updateMatrixWorld();
      back.updateMatrixWorld();
      centre.set(x + 30, 0, 10);
      grove.update(camera.position, 1, centre);
      for (const l of [...lists, caster]) l.tree.draw();
      // On a small phone the picture itself is hardly taller than a mirror's.
      target.width = x % 2 < 1 ? 1920 : 400;
      target.height = x % 2 < 1 ? 1080 : 200;
      const full = given(false, camera);
      const light = given(true, camera);
      target.width = 768;
      target.height = 183;
      expect(given(false, back).size).toBe(0);
      const mirrored = given(true, back);
      const sees = (c: THREE.Camera, p: Planted): boolean => frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)).intersectsSphere(new THREE.Sphere(look.set(p.x, 7, p.z), 7));
      for (const p of list) {
        const away = Math.hypot(p.x - x, p.z - 10);
        if (away < 115 && sees(camera, p)) {
          checked++;
          if (away < 115 * 0.38) expect(full.has(key(p))).toBe(true);
          if (away > 115 * 0.38 * 0.8) expect(light.has(key(p))).toBe(true);
        }
        if (Math.hypot(p.x - x - 6, p.z - 10) < 115 / 2 && sees(back, p)) expect(mirrored.has(key(p))).toBe(true);
      }
      const shaded = new Set<string>();
      caster.m.onBeforeShadow(renderer, null as never, null as never, null as never, null as never, null as never, null as never);
      for (let k = 0; k < caster.m.geometry.instanceCount; k++) shaded.add(`${caster.tree.data[k * 4]},${caster.tree.data[k * 4 + 2]}`);
      caster.m.onBeforeRender(renderer, null as never, camera, null as never, null as never, null as never);
      expect(caster.m.geometry.instanceCount).toBe(0);
      for (const p of list) if (Math.hypot(p.x - centre.x, p.z - centre.z) < 70) expect(shaded.has(key(p))).toBe(true);
    }
    expect(checked).toBeGreaterThan(3000);
    // A frame's share of the five lists of positions, where each used to go whole every few metres.
    const sent = [...lists, caster].reduce((n, l) => n + l.tree.sent, 0) / 429;
    expect(sent).toBeLessThan(2000);
  });

  it('are modelled less far out on a smaller picture', () => {
    expect(detailFor(2160)).toBe(1);
    expect(detailFor(1440)).toBeCloseTo(0.8);
    expect(detailFor(720)).toBe(0.6);
  });
});
