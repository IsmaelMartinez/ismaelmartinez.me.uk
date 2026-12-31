import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Soup, type V3 } from '../../src/games/grandprix/gl/build';
import { unpacked } from '../../src/games/grandprix/gl/pack';
import { enough, painted, plain, sent } from '../../src/games/grandprix/gl/slim';
import { seededRng } from '../../src/games/engine/math';

/** Every corner of every triangle, as the card would read it. */
const corners = (g: THREE.BufferGeometry, name: string, size: number): number[][] => {
  const a = g.getAttribute(name);
  return Array.from(g.index!.array, k => Array.from({ length: size }, (_, q) => a.getComponent(k, q)));
};

describe('a picture from a file', () => {
  it('goes the old way where the browser would spoil its edges, whatever name it goes by', () => {
    const phone = (os: string, tail: string): string => `Mozilla/5.0 (iPhone; CPU iPhone OS ${os} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${tail}`;
    const [crios, safari] = [phone('16_6', 'CriOS/120.0 Mobile/15E148 Safari/604.1'), phone('17_2', 'Version/17.2 Mobile/15E148 Safari/604.1')];
    const chrome = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
    expect([crios, safari, chrome].map(a => plain(a, true))).toEqual([true, true, false]);
    expect([crios, safari, chrome].map(a => plain(a, false))).toEqual([false, false, false]);
    expect(plain(phone('15_1', 'Version/15.1 Mobile/15E148 Safari/604.1'), false)).toBe(true);
  });
});

describe('shapes packed for the graphics card', () => {
  it('hands over the same triangles, corner for corner', () => {
    const rng = seededRng(3);
    const soup = new Soup();
    const want: { p: V3; c: V3; f: number[]; u: number[] }[] = [];
    for (let k = 0; k < 300; k++) {
      // The odd one is a lamp, and the odd one the last row of a stand.
      const f = [k % 50 === 7 ? 3936 + (k % 3) : rng(), k % 9 === 0 ? 2 : rng()];
      const c: V3 = [rng() * 0.02, rng(), rng() * 3];
      const at = Array.from({ length: 4 }, (): V3 => [rng() * 2000 - 1000, rng() * 60, rng() * 2000 - 1000]) as [V3, V3, V3, V3];
      const uv = Array.from({ length: 8 }, () => rng() * 400);
      soup.quad(...at, c, f[0], f[1], uv);
      for (const q of [0, 1, 2, 0, 2, 3]) want.push({ p: at[q], c, f, u: uv.slice(q * 2, q * 2 + 2) });
    }
    const g = soup.geometry();
    const [p, c, f, u, n] = [corners(g, 'position', 3), corners(g, 'color', 3), corners(g, 'aFin', 2), corners(g, 'uv', 2), corners(g, 'normal', 3)];
    expect(p).toHaveLength(want.length);
    want.forEach((w, k) => {
      w.p.forEach((v, q) => expect(p[k][q]).toBeCloseTo(v, 3));
      w.c.forEach((v, q) => expect(Math.abs(c[k][q] - v)).toBeLessThanOrEqual(v * 0.001));
      w.f.forEach((v, q) => expect(Math.abs(f[k][q] - v)).toBeLessThan(0.001));
      w.u.forEach((v, q) => expect(u[k][q]).toBeCloseTo(v, 3));
      expect(Math.hypot(...n[k])).toBeCloseTo(1, 3);
    });
  });

  it('counts the rows of a stand exactly, below nought as well', () => {
    for (const row of [1999, 3687, -3687]) {
      const soup = new Soup();
      soup.quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [1, 1, 1], row, 0.8);
      const fin = soup.geometry().getAttribute('aFin') as THREE.InterleavedBufferAttribute;
      expect(fin.getX(0)).toBe(row);
      // Node may have no half floats, so what was chosen is looked at too.
      expect(fin.data.array instanceof Float32Array).toBe(Math.abs(row) > 2000 || typeof Float16Array === 'undefined');
    }
  });

  it('shares the corners of a rail from piece to piece, and never two that differ', () => {
    const soup = new Soup();
    const up: V3 = [0, 1, 0];
    for (let k = 0; k < 10; k++) soup.quad([k, 0, 0], [k, 0, 1], [k + 1, 0, 1], [k + 1, 0, 0], [0.2, 0.2, 0.2], 0.5, 0, undefined, [up, up, up, up]);
    soup.quad([0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0], [0.3, 0.2, 0.2], 0.5, 0, undefined, [up, up, up, up]);
    const g = soup.geometry();
    expect(g.getAttribute('position').count).toBe(22 + 4);
    expect(g.index!.count).toBe(66);
    expect(g.getAttribute('uv')).toBeUndefined();
  });

  it('is empty once it has been handed over, and lets go of the numbers once they are sent', () => {
    const soup = new Soup();
    soup.box(5, 1, 5, 0.3, 2, 2, 2, [1, 1, 1]);
    const g = soup.geometry();
    expect(soup.empty).toBe(true);
    expect(g.boundingSphere!.radius).toBeGreaterThan(1.5);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    p.onUploadCallback();
    expect(p.array).toHaveLength(0);
    // The count is what a draw goes by.
    expect(p.count).toBe(20);
  });
});

describe('what is too small to be seen', () => {
  const soup = new Soup();
  // Sides of 8 m down to 6 cm, the small ones first.
  const sides = [0.0625, 0.25, 1, 2, 8];
  for (const s of sides) soup.quad([0, 0, 0], [s, 0, 0], [s, s, 0], [0, s, 0], [1, 1, 1], 0.5, 0);
  const g = soup.geometry();

  it('comes last, so that leaving it out is a shorter draw', () => {
    const wide = Array.from({ length: sides.length }, (_, k) => {
      const c = corners(g, 'position', 3).slice(k * 6, k * 6 + 6).map(p => p[0]);
      return Math.max(...c) - Math.min(...c);
    });
    expect([...wide].sort((a, b) => b - a)).toEqual(wide);
    expect(wide).toHaveLength(sides.length);
  });

  it('is left out by its area and nothing bigger with it', () => {
    expect(enough(g, 0)).toBe(sides.length * 6);
    let last = Infinity;
    for (const least of [0.001, 0.1, 0.9, 3, 60]) {
      const n = enough(g, least);
      expect(n % 6).toBe(0);
      expect(n).toBeLessThanOrEqual(last);
      expect(n / 6).toBeGreaterThanOrEqual(sides.filter(s => s * s >= least).length);
      last = n;
    }
    // Whatever the distance, the very largest stay.
    expect(enough(g, 1000)).toBe(6);
    expect(enough(g, 3)).toBeLessThan(sides.length * 6);
  });

  it('stays when it is part of something that is not', () => {
    const wall = new Soup();
    const tread = (): void => wall.quad([0, 0, 0], [0.25, 0, 0], [0.25, 0.25, 0], [0, 0.25, 0], [1, 1, 1], 0.5, 0);
    tread();
    wall.whole = 1;
    tread();
    wall.whole = 0;
    tread();
    const g = wall.geometry();
    expect(enough(g, 0.9)).toBe(6);
    expect(enough(g, 0)).toBe(18);
  });
});

describe('what the page lets go of once the card has it', () => {
  afterEach(() => void vi.unstubAllGlobals());

  it('is every number of a shape, and nothing a draw goes by', () => {
    const g = sent(new THREE.BoxGeometry(2, 2, 2));
    const counts = Object.values(g.attributes).map(a => a.count);
    for (const a of [g.index!, ...Object.values(g.attributes)] as THREE.BufferAttribute[]) {
      expect(a.array.length).toBeGreaterThan(0);
      a.onUploadCallback();
      expect(a.array).toHaveLength(0);
    }
    expect(Object.values(g.attributes).map(a => a.count)).toEqual(counts);
    expect(g.index!.count).toBe(36);
    expect(g.boundingSphere!.radius).toBeCloseTo(Math.sqrt(3), 6);
  });

  it('is given back there and then, and not when the collector comes by', () => {
    const soup = new Soup();
    for (let k = 0; k < 40; k++) soup.quad([k, 0, 0], [k + 1, 0, 0], [k + 1, 1, 0], [k, 1, 0]);
    const raw = (soup as unknown as { list: Float32Array }).list;
    const g = soup.geometry();
    expect(raw.buffer.byteLength).toBe(0);
    const { array } = g.getAttribute('position') as THREE.BufferAttribute;
    expect(array.length).toBeGreaterThan(0);
    (g.getAttribute('position') as THREE.BufferAttribute).onUploadCallback();
    expect(array.buffer.byteLength).toBe(0);
  });

  it('is left to the others when several shapes out of one file share a piece of memory', () => {
    const file = new Float32Array(24).fill(1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(file.buffer, 0, 12), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(file.buffer, 48, 12), 3));
    sent(g);
    (g.getAttribute('position') as THREE.BufferAttribute).onUploadCallback();
    expect(g.getAttribute('normal').array[0]).toBe(1);
  });

  it('is a picture that can be closed, closed', () => {
    const close = vi.fn();
    class Bitmap { width = 64; height = 32; close = close; }
    vi.stubGlobal('ImageBitmap', Bitmap);
    vi.stubGlobal('HTMLCanvasElement', class {});
    vi.stubGlobal('HTMLImageElement', class {});
    const t = painted(new THREE.Texture(new Bitmap() as unknown as HTMLImageElement));
    t.onUpdate!(t);
    expect(close).toHaveBeenCalledOnce();
    expect(t.image).toEqual({ width: 64, height: 32 });
  });

  it('is not what is written to again', () => {
    const g = new THREE.PlaneGeometry();
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    p.setUsage(THREE.DynamicDrawUsage);
    sent(g);
    p.onUploadCallback();
    expect(p.array).toHaveLength(12);
  });

  it('keeps one dot of a sheet painted in the page, which can be sent again without the card refusing it', () => {
    vi.stubGlobal('HTMLCanvasElement', class {});
    vi.stubGlobal('HTMLImageElement', class {});
    vi.stubGlobal('ImageData', class { constructor(public width: number, public height: number) {} });
    const t = painted(new THREE.Texture(new ImageData(1024, 1024) as unknown as HTMLImageElement));
    t.onUpdate!(t);
    expect(t.image).toBeInstanceOf(ImageData);
    const { width, height } = t.image;
    expect([width, height]).toEqual([1, 1]);
  });

  it('is a picture from a file, but for its size', () => {
    class Picture { width = 64; height = 32; src = 'x'; }
    vi.stubGlobal('HTMLImageElement', Picture);
    vi.stubGlobal('HTMLCanvasElement', class {});
    const t = painted(new THREE.Texture(new Picture() as unknown as HTMLImageElement));
    t.onUpdate!(t);
    expect(t.image).toEqual({ width: 64, height: 32 });
    expect(t.image).not.toBeInstanceOf(Picture);
  });
});

describe('the car on its way to a phone', () => {
  it('is packed, comes out as a model again, and is no larger than the cars of eight teams may be', async () => {
    const file = readFileSync(new URL('../../src/games/grandprix/assets/car.glb', import.meta.url));
    expect(file.length).toBeLessThan(2.2e6);
    for (const body of [file, gunzipSync(file)]) {
      vi.stubGlobal('fetch', async () => new Response(new Uint8Array(body)));
      const all = await unpacked('car.glb');
      expect(new TextDecoder().decode(new Uint8Array(all, 0, 4)), 'whether or not a server unpacked it').toBe('glTF');
      expect(all.byteLength).toBe(new DataView(all).getUint32(8, true));
    }
    vi.unstubAllGlobals();
  });
});
