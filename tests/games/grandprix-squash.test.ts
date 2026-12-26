import { describe, expect, it } from 'vitest';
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
