import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadPack } from '../../src/games/grandprix/gl/pack';
import { createGrove, LENS, type Growth, type Planted, type TreeKit } from '../../src/games/grandprix/gl/trees';

/** One picture of one tree as it was asked for: what of it was drawn, with which shader, and where its leaves came out in the picture. */
interface Shot { from: number; until: number; shader: string; wide: number; top: number; foot: number; above: number }

describe('the photographs that stand for the trees in the distance', () => {
  const shots: Shot[] = [];
  let kinds: Growth[] = [];
  /** What the trees themselves are drawn with, close to. */
  let near = '';

  beforeAll(async () => {
    const file = readFileSync(new URL('../../src/games/grandprix/assets/trees.bin', import.meta.url));
    const { head, data } = await loadPack<{ trees: TreeKit['trees'] }>(`data:application/octet-stream;base64,${file.toString('base64')}`);
    kinds = Object.keys(head.trees).sort() as Growth[];
    const none = new THREE.Texture();
    const p = new THREE.Vector3();
    const target = { width: 1920, height: 1080 };
    const renderer = {
      getRenderTarget: () => target, setRenderTarget: () => {}, getClearColor: (c: THREE.Color) => c, getClearAlpha: () => 1, setClearColor: () => {}, autoClear: true, shadowMap: { enabled: true },
      render(scene: THREE.Scene, camera: THREE.Camera) {
        const mesh = scene.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
        const { index, attributes, drawRange } = mesh.geometry;
        if (!attributes.aAlong) return;
        camera.updateMatrixWorld();
        const shot: Shot = { from: drawRange.start, until: index!.count, shader: mesh.material.fragmentShader, wide: 0, top: -1, foot: p.set(0, 0, 0).project(camera).y, above: p.set(0, 10, 0).project(camera).y };
        for (let k = drawRange.start; k < index!.count; k++) {
          const v = index!.getX(k);
          // Only leaves: the foot of a trunk may well stand out of the picture.
          if ((attributes.aMeta as THREE.BufferAttribute).getZ(v)) continue;
          p.fromBufferAttribute(attributes.position, v).project(camera);
          shot.wide = Math.max(shot.wide, Math.abs(p.x));
          shot.top = Math.max(shot.top, p.y);
        }
        shots.push(shot);
      }
    } as unknown as THREE.WebGLRenderer;
    const surfaces = {
      time: { value: 0 },
      dress(m: THREE.Material, ...rest: unknown[]) {
        const shader = { uniforms: {}, vertexShader: THREE.ShaderChunk.meshphysical_vert, fragmentShader: '#include <map_fragment>\n#include <alphatest_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_end>' };
        for (const f of rest) if (typeof f === 'function') f(shader);
        if (shader.fragmentShader.includes('leafN = normalize(mix(leafN')) near = shader.fragmentShader;
        return m;
      }
    } as never;
    const list: Planted[] = kinds.flatMap(kind => [0, 1].map(k => ({ x: k * 20, y: 0, z: 0, tall: 14, kind, tone: k / 977 + 0.0001, yaw: 0, far: false })));
    createGrove(renderer, { trees: head.trees, data, sprays: none, spraysN: none, bark: none }, surfaces, { sun: new THREE.Vector3(0, 1, 0) } as never, false, list, { near: 115, shot: 64, samples: 4, cast: false, lite: false });
  });

  it('are of the copy they take over from, eight of each tree there is', () => {
    expect(kinds.length).toBeGreaterThanOrEqual(20);
    expect(shots).toHaveLength(kinds.length * 2 * 8);
    for (const s of shots) {
      expect(s.from).toBeGreaterThan(0);
      expect(s.until - s.from).toBeLessThan(s.from);
    }
  });

  it('are taken from about where that happens, with the whole crown in the picture and the tree at its own height in it', () => {
    expect(LENS.far).toBeGreaterThan(30);
    expect(LENS.far).toBeLessThan(75);
    shots.forEach((s, k) => {
      const name = kinds[k >> 4];
      expect(s.wide, name).toBeLessThanOrEqual(1);
      expect(s.top, name).toBeLessThanOrEqual(1);
      // And from one side or another it fills it, or it is taken in fewer dots than there are.
      const all = shots.slice((k >> 3) * 8, (k >> 3) * 8 + 8);
      expect(Math.max(...all.map(o => Math.max(o.wide, (o.top + 1) / 2))), name).toBeGreaterThan(0.9);
      expect(s.foot, name).toBeCloseTo(-1, 5);
    });
    // Nearer than the trunk is larger, which is what a crown seen from infinitely far off has not got.
    const spread = new Set(shots.slice(0, 16).map(s => s.wide.toFixed(4)));
    expect(spread.size).toBeGreaterThan(8);
  });

  it('have their leaves turned to the light as those close to are, or a crown goes dark as its picture takes over', () => {
    const turned = (glsl: string, n: string): number => Number(new RegExp(`normalize\\(mix\\(${n}, normalize\\(vOut\\), (?:vMeta\\.z > 0\\.5 \\? 0\\.0 : )?([\\d.]+)\\)\\)`).exec(glsl)?.[1]);
    expect(turned(near, 'leafN')).toBeGreaterThan(0.4);
    expect(turned(shots[0].shader, 'n')).toBe(turned(near, 'leafN'));
  });
});
