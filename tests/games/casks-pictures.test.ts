/** What the picture has to have done by the time the words say that it has been done. */
import { describe, expect, it } from 'vitest';
import { COMES, attitude } from '../../src/games/casks/angels';
import { RING } from '../../src/games/casks/butcher-art';
import { HOUR } from '../../src/games/casks/deck';
import { HEADS } from '../../src/games/casks/places';
import type { Frame } from '../../src/games/casks/render';
import { postOf } from '../../src/games/casks/wreck-art';

describe('what is said is what is drawn', () => {
  it('puts the bread to bed under both claws when it comes rubbed already', () => {
    const at = (key: string, age: number) => postOf({ story: { asked: [], flags: {}, count: {} }, paco: { x: 400 }, line: { key, age }, still: false } as unknown as Frame, 0).duty;
    expect(at('tip.rubbed', 0.2)).toBe('stands');
    expect(at('tip.rubbed', 2)).toBe('rubbed');
    expect(at('tip.case', 2.5)).toBe('carries');
  });

  it('gives whoever sails a second time his seat while there is still a sun', () => {
    for (const key of ['sail.seat', 'sail.sunset', 'sail.tuesday', 'sail.settles', 'sail.peg'] as const) expect(HOUR[key], key).toBeLessThan(HOUR['sail.sea']!);
    expect(HOUR['sail.seat']).toBeLessThanOrEqual(HOUR['sail.settles']!);
  });

  it('has the glass come to a hand, and leave it empty', () => {
    const at = (age: number, still = false) => attitude('gordon', 'pour.share', age, 0, still);
    expect([at(0.2), at(COMES + 0.5), at(COMES + 1.5), at(0, true)]).toEqual(['point', 'offers', 'emptied', 'emptied']);
  });

  it('stands them round the counter at different depths, with their words over their own heads', () => {
    const feet = Object.values(RING);
    expect(new Set(feet).size).toBe(feet.length);
    // The lawyer is behind Hamish, and to be seen past him.
    expect(RING.lawyer).toBeLessThan(RING.hamish);
    expect(Math.abs(HEADS.butcher.lawyer![0] - HEADS.butcher.hamish![0])).toBeGreaterThan(20);
  });
});
