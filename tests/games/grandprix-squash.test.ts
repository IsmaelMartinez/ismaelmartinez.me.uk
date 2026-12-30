import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { levels, squash } from '../../src/games/grandprix/gl/squash';

describe('packing textures', () => {
  it('goes down to a single pixel, as the card expects of a full set of copies', () => {
    expect(levels(4096, 512)).toHaveLength(13);
    expect(levels(4096, 512).at(-1)).toEqual([1, 1]);
    expect(levels(2560, 2048).slice(-3)).toEqual([[5, 4], [2, 2], [1, 1]]);
  });

  it('leaves a texture alone where there is no card to do it', () => {
    const image = { width: 64, height: 64 };
    const t = new THREE.Texture(image as HTMLImageElement);
    t.colorSpace = THREE.SRGBColorSpace;
    expect(squash(t, 'cover')).toBe(t);
    expect(t.image).toBe(image);
    expect(t).toMatchObject({ format: THREE.RGBAFormat, flipY: true, generateMipmaps: true });
    expect('isCompressedTexture' in t).toBe(false);
  });
});

describe('packing what the card has painted itself', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  /** A card that packs nothing and passes its own examination: it gives back the last picture it was handed. */
  function card() {
    vi.resetModules();
    let held: Uint8ClampedArray | null = null;
    const got: { y: number; tall: number; first: number; long: number }[] = [];
    const does: Record<string, unknown> = {
      getExtension: (name: string) => (name.includes('bptc') ? { COMPRESSED_RGBA_BPTC_UNORM_EXT: 1 } : null),
      getProgramParameter: () => true, isContextLost: () => false, getParameter: () => 8192, getError: () => 0, NO_ERROR: 0, UNSIGNED_BYTE: 5, UNSIGNED_INT: 6,
      texImage2D: (...a: unknown[]) => void (a.length === 6 && (held = (a[5] as ImageData).data)),
      readPixels: (...a: unknown[]) => void (a[5] === 5 && (a[6] as Uint8Array).set(held!)),
      texSubImage2D: (_t: number, _l: number, _x: number, y: number, _w: number, tall: number, _f: number, _k: number, part: Uint8Array) => void got.push({ y, tall, first: part[0], long: part.length })
    };
    const gl = new Proxy(does, { get: (o, k) => (k in o ? o[k as string] : () => ({})) });
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => gl }) });
    vi.stubGlobal('ImageData', class { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } });
    return got;
  }
  const shot = { width: 64, height: 600 } as THREE.WebGLRenderTarget;
  const renderer = (which: number[] = []) => ({
    readRenderTargetPixelsAsync: async (_t: unknown, _x: number, y: number, _w: number, _h: number, into: THREE.TypedArray, _c?: number, n = 0) => {
      which.push(n);
      into[0] = Math.floor(y / 128) + 1;
      return into;
    }
  });

  it('fetches it by strips, every row once and in order, and never holds the whole of it', async () => {
    const got = card();
    const { squashShot } = await import('../../src/games/grandprix/gl/squash');
    const which: number[] = [];
    const t = await squashShot(renderer(which) as never, shot, 1, () => false);
    expect(t).toMatchObject({ isCompressedTexture: true, image: { width: 64, height: 600 } });
    expect(new Set(which)).toEqual(new Set([1]));
    let next = 0;
    got.forEach((g, k) => {
      expect([g.y, g.first]).toEqual([next, k + 1]);
      expect(g.long).toBe(g.tall * 64 * 4);
      expect(g.tall).toBeLessThan(shot.height / 4);
      next += g.tall;
    });
    expect(next).toBe(shot.height);
  });
  it('stops once nobody wants it, and says so where nothing can be packed', async () => {
    const got = card();
    const { squashShot } = await import('../../src/games/grandprix/gl/squash');
    let asked = 0;
    expect(await squashShot(renderer() as never, shot, 0, () => ++asked > 1)).toBeNull();
    expect(got).toHaveLength(1);
    vi.unstubAllGlobals();
    vi.resetModules();
    const again = await import('../../src/games/grandprix/gl/squash');
    expect(await again.squashShot(renderer() as never, shot, 0, () => false)).toBeNull();
  });
});
