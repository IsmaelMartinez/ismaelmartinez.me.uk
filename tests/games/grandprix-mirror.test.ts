/** A phone's mirror is made a part at a time (`gl/mirror.ts`), so that no frame has all of it to do. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createRear, PARTS } from '../../src/games/grandprix/gl/mirror';
import type { Racer } from '../../src/games/grandprix/race';

const car = (x: number): Racer => ({ x, y: 0, z: 0, a: 0 }) as unknown as Racer;

function rig(): { log: string[]; draw: (x: number, every: number, light: boolean) => void; own: THREE.Group; seen: boolean[]; back: boolean[]; renderer: { autoClear: boolean }; texture: THREE.Texture } {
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
  return { log, own, seen, back, renderer, texture: rear.texture, draw: (x, every, light) => rear.draw(new THREE.Scene(), car(x), 0, own, every, 0, light ? told : null) };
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
  it('is drawn in one go on a faster machine', () => {
    const { log, draw } = rig();
    [1, 2, 3, 4].forEach(x => draw(x, 2, false));
    expect(log).toEqual(['shown wiped 0.6', 'shown wiped 2.6']);
  });
});
