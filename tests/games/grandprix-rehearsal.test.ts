/** The scenes after the flag: built a piece at a time for whoever may come to ask for them, and the shaders that outlive whoever had them compiled. */
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InParts } from '../../src/games/grandprix/gl/podium';
import { byAndBy, createRehearsal } from '../../src/games/grandprix/gl/rehearsal';
import { holding } from '../../src/games/grandprix/gl/warm';
import type { Racer } from '../../src/games/grandprix/race';

let clock = 0;
let gone: string[] = [];
/** Something of `parts` pieces, each of which takes `each` milliseconds. */
function* work(name: string, parts: number, each: number): InParts<never> {
  const own = { dispose: () => void gone.push(name) };
  for (let k = 0; k < parts; k++) {
    clock += each;
    yield [own];
  }
  return { ...own, name, group: { name } } as never;
}
const cars = [] as Racer[];

describe('a scene that is made ready before it is on', () => {
  afterEach(() => vi.restoreAllMocks());
  const begin = () => {
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    [clock, gone] = [0, []];
    const spells: number[] = [];
    let was = 0;
    let next: (() => void) | null = null;
    const ready = vi.fn(async () => {});
    const it = createRehearsal(ready, () => new Promise(r => {
      spells.push(clock - was);
      next = () => ((was = clock), r());
    }));
    return { it, ready, spells, async frames(n: number) {
      for (let k = 0; k < n; k++) {
        next?.();
        await Promise.resolve();
        await new Promise(r => setTimeout(r));
      }
    } };
  };

  it('is built a few milliseconds at a time, and then it is there', async () => {
    const { it: r, ready, spells, frames } = begin();
    const done = r.begin('podium', cars, 'one', () => work('podium', 40, 2));
    expect(clock).toBe(4);
    await frames(30);
    await done;
    expect(Math.max(...spells)).toBeLessThanOrEqual(4);
    expect(ready).toHaveBeenCalledOnce();
    const made = r.take('podium', cars, 'one', () => work('another', 1, 300));
    expect(made).toMatchObject({ name: 'podium' });
    expect(clock).toBe(80);
    // It is the caller's now.
    r.drop();
    expect(gone).toEqual([]);
  });
  it('is made there and then for whoever cannot wait for it, or wants another', async () => {
    const { it: r, ready, frames } = begin();
    void r.begin('home', cars, 'one', () => work('half', 40, 2));
    expect(r.take('home', cars, 'one', () => work('whole', 3, 1))).toMatchObject({ name: 'whole' });
    await frames(3);
    expect(gone).toEqual(['half']);
    expect(ready).not.toHaveBeenCalled();
    const done = r.begin('home', cars, 'one', () => work('other', 1, 1));
    await done;
    expect(r.take('home', [], 'one', () => work('their own', 1, 1))).toMatchObject({ name: 'their own' });
    expect(gone).toEqual(['half', 'other']);
  });
  it('is thrown away if it is dropped in the moment in which it was finished', async () => {
    const { it: r, ready } = begin();
    const done = r.begin('home', cars, 'one', () => work('small', 1, 1));
    r.drop();
    await done;
    expect(gone).toEqual(['small']);
    expect(ready).not.toHaveBeenCalled();
  });
  it('throws away what there is of it if the resting itself is called off', async () => {
    begin();
    await expect(byAndBy(work('left', 9, 9), async () => Promise.reject(new Error('over')))).rejects.toThrow('over');
    expect(gone).toEqual(['left']);
  });
});

describe('the shaders', () => {
  it('stay after whoever had them compiled is gone, until they are let go of', () => {
    gone = [];
    const [plain, whole] = [new THREE.MeshStandardMaterial({ name: 'plain' }), new THREE.ShaderMaterial({ name: 'whole' })];
    // As the renderer finds out that one is no longer used.
    for (const m of [plain, whole]) m.addEventListener('dispose', () => void gone.push(m.name));
    const release = holding([new THREE.Group().add(new THREE.Mesh(undefined, plain), new THREE.Mesh(undefined, [whole, plain]))]);
    plain.dispose();
    whole.dispose();
    expect(gone).toEqual([]);
    release();
    release();
    expect(gone).toEqual(['plain', 'whole']);
  });
});
