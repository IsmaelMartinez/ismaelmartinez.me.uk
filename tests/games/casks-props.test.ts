/** What the picture shows while something is being said about it: that it is there, once, and in nobody's face. */
import { describe, expect, it } from 'vitest';
import { fetchPast } from '../../src/games/casks/later';
import { PLAYS } from '../../src/games/casks/acting';
import { settling } from '../../src/games/casks/butcher-art';
import { choirMouth } from '../../src/games/casks/choir';
import { keepOff, onlookers } from '../../src/games/casks/clear';
import { SETS } from '../../src/games/casks/deck';
import { drains, unfolding } from '../../src/games/casks/dinner';
import { warm } from '../../src/games/casks/hill';
import { LINES } from '../../src/games/casks/lines';
import type { LineKey } from '../../src/games/casks/lines/en';
import { CAST } from '../../src/games/casks/people';
import { FOLLOWS, hatted, HEADS, PLACES } from '../../src/games/casks/places';
import { mouthOf, type Frame } from '../../src/games/casks/render';
import { WRITTEN } from '../../src/games/casks/signs';
import { answered } from '../../src/games/casks/uphill';
import { herLook } from '../../src/games/casks/wreck-out';
import { staged } from './casks-play';

// What is past the bridge comes by itself in the game, and has to be here for this.
await fetchPast();

const saying = (story: Frame['story'], key: LineKey, age: number, still = false) => ({ story, line: { key, age }, cued: null, still }) as unknown as Frame;

describe('Two Casks: things that are in the picture', () => {
  it('puts nothing on the sign before he has thought of it', () => {
    const s = staged('hill', 'sun', ['crossed', 'scarf']);
    for (const key of ['scarf.on', 'scarf.cow'] as const) expect(warm(saying(s, key, 5)), key).toBe(false);
    expect(warm(saying(s, 'scarf.keep', 0.2))).toBe(false);
    expect(warm(saying(s, 'scarf.keep', PLAYS['scarf.keep']!))).toBe(true);
    expect(warm(saying(s, 'scarf.keep', 0, true))).toBe(true);
    expect(warm({ story: s, line: null, still: false })).toBe(true);
    expect(warm({ story: staged('hill', 'sun', ['crossed']), line: null, still: false })).toBe(false);
  });

  it('has on the gate every word that he reads off it', () => {
    const on = (what: string) => WRITTEN.find(w => w.lang === 'en' && w.what === what)!.text;
    const [top, under] = [...LINES.en['look.gate'].matchAll(/“([^”]+)”/g)].map(m => m[1]);
    for (const what of ['beware', 'soup']) expect(top).toContain(on(what));
    expect(under).toBe(`${on('second1')} ${on('second2')}.`);
    for (const lang of ['es', 'cat'] as const) {
      const own = (what: string) => WRITTEN.find(w => w.lang === lang && w.what === what)!.text;
      expect(LINES[lang]['look.gate']).toContain(`${own('second1')} ${own('second2')}`);
    }
  });

  it('sits the shop down one after the other, with nobody left standing', () => {
    const s = staged('butcher', 'sun', ['aired', 'vegFed']);
    const all = ['hamish', 'granny', 'fisher', 'lawyer', 'dolors', 'quim', 'carme', 'nuria'] as const;
    for (const who of all) {
      let last = 0;
      for (let age = 0; age <= PLAYS['cut.plate']!; age += 0.1) {
        const now = settling(saying(s, 'cut.plate', age), who);
        expect(now).toBeGreaterThanOrEqual(last);
        last = now;
      }
      expect(settling(saying(s, 'cut.plate', PLAYS['cut.plate']!), who), who).toBe(1);
      expect(settling(saying(s, 'cut.plate', 0), who), who).toBeLessThan(0.2);
    }
    expect(new Set(all.map(who => settling(saying(s, 'cut.plate', 0.5), who))).size).toBeGreaterThan(3);
  });

  it('serves nobody by standing in front of somebody else', () => {
    const { nuria, carme, granny } = PLACES.butcher;
    for (const spot of [nuria!, carme!, granny!]) for (const { box: [x, , w] } of [nuria!, carme!, granny!]) {
      const his = spot.stand[0];
      expect(his + 20 <= x || his >= x + w - 2 || (spot === granny && x === granny!.box[0]), `${his} and ${x}`).toBe(true);
    }
  });

  it('keeps his words off the row of faces in the sun', () => {
    expect(onlookers(staged('butcher', 'sun', ['aired']), 'veg.now')).toEqual(expect.arrayContaining(['nuria', 'carme', 'granny', 'fisher', 'lawyer']));
  });

  it('keeps words off the slate at the sink for as long as there is something on it', () => {
    const s = staged('house', 'sun', []);
    expect(keepOff(s, null, true, { x: 990, y: 324 })).toEqual([]);
    expect(keepOff({ ...s, talk: 'washing' }, null, true, { x: 990, y: 324 })).toHaveLength(1);
    expect(keepOff(s, 'scr.hit3', false, { x: 990, y: 324 })).toHaveLength(1);
  });

  it('dresses her for a weekend from the day that she has had one', () => {
    expect(herLook(staged('harbour', 'sun', []))).toBe(CAST.captain);
    expect(herLook(staged('harbour', 'sun', ['weekend']))).not.toBe(CAST.captain);
  });

  it('leaves time for the sun to go down and for a tablecloth to come open', () => {
    expect(PLAYS['sail.pause']).toBeGreaterThan(SETS);
    expect(unfolding('sink.cloth', PLAYS['sink.cloth']!)).toBe(true);
    expect(unfolding('sink.cloth', 0.3)).toBe(false);
  });

  it('has him drink before the clock starts, and look at it afterwards', () => {
    const s = staged('house', 'sun', ['washed']);
    expect(drains(saying(s, 'sink.pause', 0.4))).toBe('gulps');
    expect(drains(saying(s, 'sink.pause', PLAYS['sink.pause']!))).toBe('inspect');
    expect(drains(saying(s, 'sink.more', 0.4))).toBeNull();
  });

  it('takes him through to the kitchen after everybody else', () => {
    const s = staged('house', 'sun', []);
    const beats = answered(s, 'avia.table', [], () => [])!;
    expect(beats.flatMap(b => ('cue' in b && b.cue ? [b.cue] : []))).toEqual(['rise', 'follow']);
    s.asked.push('avia.table');
    s.talk = null;
    // Near enough to be in the one picture with her.
    expect(FOLLOWS[0]).toBeGreaterThan(860);
    expect(HEADS.house.avia![0]).toBeLessThan(FOLLOWS[0]);
  });

  it('gives a dog his own words in the dark', () => {
    const s = staged('house', 'sun', ['given']);
    const at = mouthOf('dog', s, { x: 276, y: 322 }, false, 96, 'given.dog', 1);
    expect(at).toEqual({ x: 96 + choirMouth('dog').x, y: choirMouth('dog').y });
    expect(choirMouth('dog').x).toBeGreaterThan(choirMouth('paco').x + 100);
    expect(choirMouth('dog').y).toBeGreaterThan(200);
  });

  it('has his hat on his head from the steeple to the peg, from however close', () => {
    expect(hatted(staged('harbour', 'rain', ['hat']))).toBe(true);
    expect(hatted(staged('harbour', 'rain', ['hat', 'pegged']))).toBe(false);
    expect(hatted(staged('harbour', 'rain', []))).toBe(false);
  });
});
