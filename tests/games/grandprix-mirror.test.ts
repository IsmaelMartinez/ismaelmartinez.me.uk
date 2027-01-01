/** A phone's mirror is made a part at a time (`gl/mirror.ts`), so that no frame has all of it to do. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { aimed, createRear, mirrorUv, PARTS, REAR_ASPECT } from '../../src/games/grandprix/gl/mirror';
import { MIRRORED } from '../../src/games/grandprix/layout';
import type { Racer } from '../../src/games/grandprix/race';

const car = (x: number): Racer => ({ x, y: 0, z: 0, a: 0 }) as unknown as Racer;

function rig(): { log: string[]; draw: (x: number, every: number, light: boolean, apart?: number) => void; own: THREE.Group; seen: boolean[]; back: boolean[]; renderer: { autoClear: boolean }; texture: THREE.Texture } {
  const log: string[] = [];
  const seen: boolean[] = [];
  const back: boolean[] = [];
  const own = new THREE.Group();
  let at: THREE.WebGLRenderTarget | null = null;
  const renderer = {
    autoClear: true, shadowMap: { autoUpdate: true }, initRenderTarget: () => {},
    setRenderTarget: (t: THREE.WebGLRenderTarget | null) => void (at = t),
    render: (_: unknown, c: THREE.Camera) => {
      seen.push(own.visible);
      log.push(`${at!.texture === rear.texture ? 'shown' : 'hidden'} ${renderer.autoClear ? 'wiped' : 'over'} ${c.position.x.toFixed(1)}`);
    },
    copyTextureToTexture: (from: THREE.Texture, to: THREE.Texture) => void log.push(from !== to && to === rear.texture ? 'copied' : 'wrong')
  };
  const rear = createRear(renderer as unknown as THREE.WebGLRenderer, 256);
  const told = (from: THREE.Vector3 | null, _: number, part: number): void => {
    log.push(`${from ? 'before' : 'after'} ${part}`);
    // The soft shadows of the field are gathered again once it is over, and the car's own was missing from the road in that frame.
    if (!from) back.push(own.visible);
  };
  return { log, own, seen, back, renderer, texture: rear.texture, draw: (x, every, light, apart) => rear.draw(new THREE.Scene(), car(x), 0, own, every, 0, light ? told : null, apart) };
}

describe('a mirror made in parts', () => {
  it('is put together out of sight and shown when all of it is there, what stands there from one place and what moves from where the car is by then', () => {
    const { log, draw, seen, back, own, renderer } = rig();
    [10, 20, 30].forEach(x => draw(x, 3, true));
    expect(log).toEqual([
      'before 0', 'hidden wiped 9.6', 'after 0',
      'before 1', 'hidden over 9.6', 'after 1',
      'before 2', 'hidden over 29.6', 'after 2', 'copied'
    ]);
    expect(seen).toEqual([false, false, false]);
    expect(back).toEqual([true, true, true]);
    expect([own.visible, renderer.autoClear]).toEqual([true, true]);
  });
  it('is finished once begun, however seldom it is wanted, and then waits', () => {
    const { log, draw } = rig();
    const frames = Array.from({ length: 16 }, (_, k) => {
      const was = log.length;
      draw(k, 8, true);
      return log.length > was;
    });
    expect(frames.map(Number).join('')).toBe('1110000011100000');
    expect(PARTS).toBe(3);
  });
  it('takes every second frame off where the page is short of time, and is still finished', () => {
    const { log, draw } = rig();
    const frames = Array.from({ length: 12 }, (_, k) => {
      const was = log.length;
      draw(k, 3, true, 2);
      return log.length > was;
    });
    expect(frames.map(Number).join('')).toBe('101010101010');
    expect(log.filter(l => l === 'copied')).toHaveLength(2);
  });
  it('is drawn in one go on a faster machine', () => {
    const { log, draw } = rig();
    [1, 2, 3, 4].forEach(x => draw(x, 2, false));
    expect(log).toEqual(['shown wiped 0.6', 'shown wiped 2.6']);
  });
});

describe('left and right in the mirrors', () => {
  /** How far across the rear camera's own picture, 0 to 1, a car is seen that is 14 m behind and 1.5 m to the driver's right (1) or left (-1), whichever way they are heading. */
  const across = (side: number, a: number): number => {
    const camera = new THREE.PerspectiveCamera(17, REAR_ASPECT, 0.3, 900);
    aimed(camera, { x: 40, y: 0, z: -7, a }, 0, 0);
    camera.updateMatrixWorld();
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    return new THREE.Vector3(40 - cos * 14 - sin * 1.5 * side, 0.6, -7 - sin * 14 + cos * 1.5 * side).project(camera).x / 2 + 0.5;
  };
  const HEADINGS = [0, 1, 2.5, 4, 5.5];

  it('shows whoever is behind on the right at the right of the mirror over the picture', () => {
    // The shader's own line, asked where on the glass it reads a place in the picture.
    const [, middle, times] = /^vec2\(([\d.]+)\) \+ p \* vec2\((-?[\d.]+), 0\.5\)$/.exec(MIRRORED)!.map(Number);
    for (const a of HEADINGS) {
      for (const side of [1, -1]) {
        const on = (across(side, a) - middle) / times;
        expect(on * side, `heading ${a}, side ${side}`).toBeGreaterThan(0.1);
        expect(Math.abs(on)).toBeLessThan(1);
      }
    }
    expect(readFileSync('src/games/grandprix/gl/post.ts', 'utf8')).toContain('texture2D(rear, ${MIRRORED})');
  });

  it('and in the one on that side of the car, nearer its outer edge the further aside they are', () => {
    // Two panes, from 0.5 to 0.8 m either side of the middle of the car, whose right is +z.
    const z = [0.5, 0.8, -0.5, -0.8];
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(z.flatMap((v, i) => [0, i % 2, v]), 3));
    const uv = mirrorUv(g).getAttribute('uv');
    const [innerRight, outerRight, innerLeft, outerLeft] = z.map((_, i) => uv.getX(i));
    for (const a of HEADINGS) {
      const [right, left] = [across(1, a), across(-1, a)];
      expect((right - innerRight) / (outerRight - innerRight)).toBeGreaterThan(0.2);
      expect((right - innerRight) / (outerRight - innerRight)).toBeLessThan(1);
      expect((left - innerLeft) / (outerLeft - innerLeft)).toBeGreaterThan(0.2);
      expect((left - innerLeft) / (outerLeft - innerLeft)).toBeLessThan(1);
    }
  });
});
