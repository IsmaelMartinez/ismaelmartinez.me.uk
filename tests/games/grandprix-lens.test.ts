import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createPost } from '../../src/games/grandprix/gl/post';
import type { SkyRig } from '../../src/games/grandprix/gl/sky';

const SKY = { sun: new THREE.Vector3(0, 1, 0), sunColor: new THREE.Color(1, 1, 1), mood: { grade: [1, 0], exposure: 1 } } as unknown as SkyRig;
type Pass = { to: THREE.WebGLRenderTarget | null; look: THREE.ShaderMaterial | undefined; map: THREE.Texture | null; first: number };

/** One frame of 1280 x 720 as a renderer is told of it: every pass, where it goes and what it reads. */
function frame(wet: boolean, lite: boolean, dry = false): Pass[] {
  const passes: Pass[] = [];
  let to: THREE.WebGLRenderTarget | null = null;
  const renderer = {
    autoClear: true,
    setRenderTarget: (t: THREE.WebGLRenderTarget | null) => void (to = t),
    render(scene: THREE.Scene) {
      const look = (scene.children[0] as THREE.Mesh | undefined)?.material as THREE.ShaderMaterial | undefined;
      passes.push({ to, look, map: look?.uniforms.map?.value ?? null, first: look?.uniforms.first?.value ?? 0 });
    },
    clear: () => void passes.push({ to, look: undefined, map: null, first: 0 }),
    getClearAlpha: () => 1, getClearColor: () => {}, setClearColor: () => {}
  };
  const post = createPost(renderer as unknown as THREE.WebGLRenderer, 4, false, new THREE.Texture(), lite);
  post.sky(SKY, wet);
  post.size(1280, 720);
  const camera = new THREE.PerspectiveCamera();
  post.render(new THREE.Scene(), camera, { time: 0, dt: 1 / 60, rush: 0, flash: 0, fade: 1, blur: 0, dry });
  post.dispose();
  return passes;
}

describe('a drop on the lens', () => {
  it.each([true, false])('shows a small, soft copy of the whole picture, made anew in every frame before it is read (low: %s)', lite => {
    const passes = frame(true, lite);
    const last = passes.at(-1)!;
    expect(last.to).toBeNull();
    const soft = last.look!.uniforms.soft.value as THREE.Texture;
    const at = passes.findIndex(p => p.to?.texture === soft);
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(passes.length - 1);
    expect(passes[at].map).toBe(passes[0].to!.texture);
    // All of it, and not only what is bright enough to bloom, or a drop over a wood is black.
    expect(passes[at].first).toBe(0);
    expect(passes[at].to!.width).toBe(320);
    expect(soft.generateMipmaps).toBe(true);
    expect(soft.minFilter).toBe(THREE.LinearMipmapLinearFilter);
    // The picture itself, dot by dot, is what the black splinters came from.
    const rain = /#ifdef RAIN([\s\S]*?)#endif/.exec(last.look!.fragmentShader)![1];
    expect(rain).toMatch(/textureGrad\(soft,/);
    expect(rain).not.toMatch(/\(map,/);
  });

  it('lets go of the target it had when it is to be smoother, and only then', () => {
    let target: THREE.WebGLRenderTarget | null = null;
    const renderer = { autoClear: true, setRenderTarget: (t: THREE.WebGLRenderTarget | null) => void (target ??= t), render: () => {}, clear: () => {}, getClearAlpha: () => 1, getClearColor: () => {}, setClearColor: () => {} };
    const post = createPost(renderer as unknown as THREE.WebGLRenderer, 0, false, new THREE.Texture(), true);
    post.sky(SKY, false);
    post.size(640, 360);
    post.render(new THREE.Scene(), new THREE.PerspectiveCamera(), { time: 0, dt: 1 / 60, rush: 0, flash: 0, fade: 1, blur: 0 });
    let gone = 0;
    target!.addEventListener('dispose', () => gone++);
    for (const [n, times] of [[4, 1], [4, 1], [0, 2]]) {
      post.smooth(n);
      expect([target!.samples, gone]).toEqual([n, times]);
    }
    expect([target!.width, target!.viewport.z]).toEqual([640, 640]);
    post.dispose();
  });

  it('falls on nothing that is under a roof, though a wet circuit stands behind it', () => {
    const passes = frame(true, true, true);
    const { lens, soft } = passes.at(-1)!.look!.uniforms;
    const onLens = passes.filter(p => p.to?.texture === lens.value);
    // Wiped, and nothing laid on it.
    expect(onLens.map(p => p.look)).toEqual([undefined]);
    expect(passes.some(p => p.to?.texture === soft.value)).toBe(false);
  });

  it('costs a dry circuit nothing', () => {
    const passes = frame(false, true);
    const soft = passes.at(-1)!.look!.uniforms.soft.value as THREE.Texture;
    expect(passes.some(p => p.to?.texture === soft)).toBe(false);
    expect((soft.image as { width: number }).width).toBe(2);
  });
});
