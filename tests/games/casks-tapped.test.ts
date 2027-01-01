import { describe, it, expect } from 'vitest';
import { createActing } from '../../src/games/casks/acting';
import { pending, riddles } from '../../src/games/casks/ferry';
import { en, type LineKey } from '../../src/games/casks/lines/en';
import { spotIn, type Place, type Spot } from '../../src/games/casks/places';
import { AGAIN, AGAIN_NOW, THRICE } from '../../src/games/casks/replies';
import { act, choose, run, visible, type Flag, type Item, type Story, type Verb } from '../../src/games/casks/story';
import { LATE, said, staged } from './casks-play';

const does = (s: Story, verb: Verb, spot: Spot, item?: Item): string[] => {
  const beats = act(s, verb, spot, item);
  run(s, beats);
  return said(beats);
};
const ALL: readonly Verb[] = ['look', 'take', 'use', 'talk', 'moan'];
const shrugs = (keys: string[]): boolean => !keys.length || keys.some(k => /^(no|enough)\./.test(k));
const PARTY: Flag[] = [...LATE.filter(f => f !== 'against' && f !== 'vegFed'), 'aired'];

/** How much of a button can be pressed, with whatever lies over it taken away. */
function free(s: Story, spot: Spot): number {
  const there = visible(s);
  const over = there.slice(there.indexOf(spot) + 1).map(other => spotIn(s, other).box);
  const [x, y, w, h] = spotIn(s, spot).box;
  let open = 0;
  let all = 0;
  for (let px = x + 1; px < x + w; px += 2) for (let py = y + 1; py < y + h; py += 2) {
    all++;
    if (!over.some(([a, b, c, d]) => px >= a && px < a + c && py >= b && py < b + d)) open++;
  }
  return open / all;
}

describe('Two Casks: what is under a finger', () => {
  it('is whoever is standing there, and not the counter behind them', () => {
    for (const s of [staged('butcher', 'sun', PARTY), staged('butcher', 'sun', LATE)]) {
      for (const who of ['quim', 'captain', 'dolors', 'hamish', 'lawyer', 'fisher', 'granny', 'nuria', 'carme'] as const) {
        if (visible(s).includes(who)) expect(free(s, who), who).toBeGreaterThan(0.6);
      }
    }
  });

  it('is more than half of everything that is small, wherever he is', () => {
    for (const place of ['beach', 'harbour', 'pub', 'square', 'shop', 'hill', 'still', 'house', 'butcher', 'wreck'] as Place[]) for (const flags of [['cowGone', 'quest'], LATE, PARTY] as Flag[][]) {
      const s = staged(place, 'sun', flags, []);
      for (const spot of visible(s)) if (!['sky', 'sea', 'hill'].includes(spot)) expect(free(s, spot), `${place}: ${spot}`).toBeGreaterThan(0.5);
    }
  });

  it('has an answer of its own to everything, for what used to be only a picture', () => {
    for (const [place, spot] of [['square', 'cushion'], ['butcher', 'chart'], ['pub', 'darts'], ['wreck', 'register']] as const) {
      const s = () => staged(place, 'sun', LATE, ['button']);
      expect(visible(s()), spot).toContain(spot);
      const heard = ALL.map(verb => does(s(), verb, spot));
      expect(heard.filter(shrugs), spot).toEqual([]);
      expect(new Set(heard.flat()).size, spot).toBe(ALL.length);
      expect(does(s(), 'give', spot, 'button'), spot).toEqual([`quip.on.${spot}.any`]);
    }
  });

  it('is a cushion only once he has moved out, and not in the fog', () => {
    expect(visible(staged('square', 'sun', ['fed']))).not.toContain('cushion');
    expect(visible(staged('square', 'fog', ['fed', 'gullGone']))).not.toContain('cushion');
  });

  it('is a needle that knows what day it is', () => {
    for (const verb of ALL) {
      const before = does(staged('butcher', 'sun', PARTY), verb, 'scales');
      const after = does(staged('butcher', 'sun', LATE), verb, 'scales');
      expect(after, verb).toHaveLength(1);
      expect(after, verb).not.toEqual(before);
      expect(after[0], verb).toMatch(/After$/);
    }
    expect(does(staged('butcher', 'sun', LATE, ['button']), 'give', 'scales', 'button')).toEqual(['scales.anyAfter']);
    expect(does(staged('butcher', 'sun', LATE, ['full']), 'give', 'scales', 'full')).toEqual(['scales.cask']);
  });

  it('has a steak in a crowd that answers each verb in its own way', () => {
    expect(new Set(ALL.flatMap(verb => does(staged('butcher', 'sun', PARTY), verb, 'steak'))).size).toBe(ALL.length);
  });
});

describe('Two Casks: looking again', () => {
  it('goes round as many things as there are to say, and knows them all', () => {
    for (const what of [...AGAIN, ...AGAIN_NOW, ...THRICE]) expect(en, what).toHaveProperty([`look2.${what}`]);
    for (const what of THRICE) expect(en, what).toHaveProperty([`look3.${what}`]);
    for (const key of Object.keys(en).filter(k => k.startsWith('look3.') && !/telescope|family/.test(k))) expect(THRICE).toContain(key.slice(6));
  });

  it('says a second thing and a third about whoever is met most, and begins again', () => {
    for (const [place, spot] of [['harbour', 'captain'], ['harbour', 'fisher'], ['pub', 'dolors'], ['pub', 'quim'], ['square', 'hamish'], ['square', 'nuria'], ['square', 'cat'], ['beach', 'prints'], ['beach', 'chair']] as const) {
      const s = staged(place, 'sun', ['cowGone', 'quest'], []);
      expect([0, 1, 2, 3].flatMap(() => does(s, 'look', spot))).toEqual([`look.${spot}`, `look2.${spot}`, `look3.${spot}`, `look.${spot}`]);
    }
  });

  it('does the same for the sky, and for what is not as he found it', () => {
    const s = staged('harbour', 'sun', ['cowGone', 'quest'], ['boot']);
    expect([0, 1, 2].flatMap(() => does(s, 'look', 'sky'))).toEqual(['look.sun', 'look2.sun', 'look3.sun']);
    expect([0, 1, 2].flatMap(() => does(s, 'look', 'captain'))).toEqual(['look.captainLips', 'look2.captainLips', 'look.captainLips']);
    s.weather = 'rain';
    expect([0, 1].flatMap(() => does(s, 'look', 'sky'))).toEqual(['look.rain', 'look2.rain']);
  });

  it('has a second look for everybody in the house and up the hill', () => {
    for (const [place, spots] of [['house', ['clock', 'ferran', 'dog', 'avia', 'plant', 'basin']], ['hill', ['troll', 'burn']], ['still', ['angels', 'samples', 'hook', 'patch']]] as [Place, Spot[]][]) for (const spot of spots) {
      const s = staged(place, 'sun', ['cowGone', 'quest', 'hat', 'down'], []);
      expect([0, 1].flatMap(() => does(s, 'look', spot))).toEqual([`look.${spot}`, `look2.${spot}`]);
    }
  });
});

/** What the card at the end calls it, and what the captain does. */
const SAME: Partial<Record<LineKey, readonly LineKey[]>> = {
  'ui.open.week': ['todo.week'], 'ui.open.paid': ['pend.paid'], 'ui.open.kiss': ['pend.kiss'], 'ui.open.tea': ['pend.tea', 'pend.teaRain'], 'ui.open.weekend': ['pend.weekend', 'pend.case'], 'ui.open.water': ['pend.water', 'pend.thirst'],
  'ui.open.dance': ['pend.dance'], 'ui.open.shoe': ['pend.gerald'], 'ui.open.scarf': ['pend.troll'], 'ui.open.halo': ['pend.halo'], 'ui.open.band': ['pend.band'], 'ui.open.nights': ['pend.nights'], 'ui.open.speech': ['pend.speech'],
  'ui.open.rude': ['pend.rude'], 'ui.open.wars': ['pend.war', 'pend.wars'], 'ui.open.gap': ['pend.gap']
};
describe('Two Casks: what the captain knows once he has sailed', () => {
  it('is everything that the card at the end has a riddle for', () => {
    for (const less of [[], ['courted', 'weekend'], ['weekend'], ['served', 'danced', 'scarf'], ['paid', 'halo', 'band', 'shod', 'courted', 'weekend']] as Flag[][]) for (const asked of [[], ['water', 'captain.case'], ['week.fed']]) {
      const s = Object.assign(staged('harbour', 'sun', LATE.filter(f => !less.includes(f)), ['table', 'tenner']), { asked });
      const open = new Set(Array.from({ length: 8 }, (_, i) => riddles({ ...s, count: { ended: i + 1 } })).flat());
      const told = pending({ ...s, count: { ended: 1 } });
      expect(open.size).toBeGreaterThan(3);
      for (const riddle of open) expect(told.some(line => SAME[riddle]?.includes(line)), riddle).toBe(true);
      expect(told.length).toBeGreaterThanOrEqual(open.size);
    }
  });

  it('is not given away to whoever has not', () => {
    const s = staged('harbour', 'sun', LATE, ['table', 'tenner']);
    expect(pending(s).filter(line => /weekend|thirst|nights|speech|rude|war$|gap|week$/.test(line))).toEqual([]);
  });

  it('comes a few at a time when he asks what there is left to do, and none of it twice', () => {
    const s = Object.assign(staged('harbour', 'sun', LATE, ['table']), { count: { ended: 1 } });
    const told: string[] = [];
    for (let i = 0; i < 12; i++) {
      s.talk = 'captain';
      const beats = choose(s, 'todo');
      told.push(...said(beats).filter(k => /^(pend|todo)\./.test(k)));
      run(s, beats);
    }
    expect(told).toEqual(expect.arrayContaining(['todo.week', 'pend.nights', 'pend.speech', 'pend.gap']));
    expect(new Set(told).size).toBe(told.length);
  });
});

describe('Two Casks: an answer that would do for anything', () => {
  it('says what is being held out, and it is in his hand', () => {
    for (const [place, spot, item] of [['square', 'hamish', 'button'], ['pub', 'quim', 'towel'], ['square', 'cat', 'button']] as [Place, Spot, Item][]) {
      const s = staged(place, 'sun', ['cowGone', 'quest'], [item]);
      const beat = act(s, 'give', spot, item).find(b => 'line' in b);
      if (!beat || !('line' in beat)) throw new Error('nothing was said');
      expect(beat.line).toMatch(/\.any/);
      expect(beat.held).toBe(item);
      const shown = (held?: Item) => createActing()({ story: s, paco: { x: 600, face: 1, walking: false }, speaking: beat.who, line: { key: beat.line, held }, clock: 5, still: false });
      expect(shown(beat.held)).toMatchObject({ held: item, act: 'give' });
      expect(shown()).toMatchObject({ held: null });
    }
  });
});
