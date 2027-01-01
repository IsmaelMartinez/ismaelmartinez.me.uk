/** That what the words say somebody does is what is seen, and that nobody stands in front of what they are talking about. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { armsOf, heldFor, PLAYS, reactFor } from '../../src/games/casks/acting';
import { fetchPast } from '../../src/games/casks/later';
import { spotIn } from '../../src/games/casks/places';
import { cowOn, HOMEWARDS, type Frame } from '../../src/games/casks/render';
import { SHOUTS } from '../../src/games/casks/spyglass';
import { act, type Beat } from '../../src/games/casks/story';
import { hillShapes } from '../../src/games/casks/hill';
import { postOf } from '../../src/games/casks/wreck-art';
import { staged } from './casks-play';

await fetchPast();
const HALF = 18;

describe('Two Casks: what is said is what is seen', () => {
  it('has the cow fold her glasses and go while the words say so, and not after', () => {
    const beats = act(staged('beach', 'sun', []), 'moan', 'sky').concat(act(staged('beach', 'fog', []), 'moan', 'sky'), act(staged('beach', 'wind', []), 'moan', 'sky'));
    const told = beats.map((b: Beat) => ('line' in b ? b.line : b.cue));
    const at = told.indexOf('cow.leaves');
    expect(at).toBeGreaterThan(0);
    expect(told[at - 1]).toBe('leaves');
  });

  it('lets her get all the way home, whether or not anybody waits for the end of the line', () => {
    const story = staged('beach', 'rain', []);
    expect(cowOn({ story, leaving: null })).toBe('lies');
    expect(cowOn({ story, leaving: 1 })).toBe('goes');
    story.flags.cowGone = true;
    expect(cowOn({ story, leaving: 1 })).toBe('goes');
    expect(cowOn({ story, leaving: 2.5 })).toBeNull();
    expect(cowOn({ story, leaving: null })).toBeNull();
    expect(PLAYS['cow.leaves']).toBe(HOMEWARDS);
  });

  it('brings the suitcase all the way to him, wherever he has stopped', () => {
    const story = staged('wreck', 'sun', []);
    story.asked.push('tipped');
    for (const x of [300, 460, 524]) {
      const f = { story, paco: { x }, line: { key: 'tip.case', age: 9 }, still: false } as unknown as Frame;
      expect(postOf(f, 0).duty).toBe('carries');
      expect(Math.abs(postOf(f, 0).x - x), `him at ${x}`).toBeLessThan(80);
    }
  });

  it('gives him the bread that his hands have already started on', () => {
    for (const key of ['third.hands', 'third.oil'] as const) {
      expect(heldFor(key)).not.toBeNull();
      expect(reactFor(key, 'title')).toBe('inspect');
    }
    expect(armsOf('nuria', { speaking: 'nuria', line: { key: 'feed.good' } })).toBe('hold');
  });

  it('shows the bishop in the telescope', () => {
    expect(SHOUTS).toEqual(expect.arrayContaining(['teeth.sail', 'teeth.sail3']));
  });

  it('has somebody out in the fog on the hill, on whichever bank they are', () => {
    for (const flags of [[], ['crossed']]) {
      const out = hillShapes.out!(staged('hill', 'fog', flags as never), 0);
      expect(out).toHaveLength(3);
      for (const { x, eyes } of out) expect(Math.abs(eyes[0] - x)).toBeLessThan(60);
    }
  });

  it('keeps him from in front of the wind on the board, the sign at the gate, and Granny', () => {
    const hill = staged('hill', 'sun', ['crossed'] as never);
    // The last row of the board, which says how the wind is.
    for (const who of ['goat', 'flock'] as const) {
      const [x] = spotIn(hill, who).stand;
      expect(x - HALF, who).toBeGreaterThan(700);
    }
    expect(spotIn(hill, 'gate').stand[0] - HALF).toBeGreaterThan(1550);
    const shop = spotIn(staged('butcher', 'sun', []), 'granny');
    expect(shop.stand[0] - HALF).toBeGreaterThan(shop.box[0] + shop.box[2]);
  });

  it('dresses the captain on the quay in whatever she has on', () => {
    expect(readFileSync('src/games/casks/render.ts', 'utf8')).toMatch(/drawInspection\(.*herLook\(f\.story\)\)/);
  });
});
