import { describe, expect, it } from 'vitest';
import type { Flag, Item, Story } from '../../src/games/casks/beats';
import type { Place, Spot } from '../../src/games/casks/places';
import { act } from '../../src/games/casks/story';
import type { Verb, Weather } from '../../src/games/casks/story';
import { LATE, play, staged } from './casks-play';

const at = (place: Place, weather: Weather, flags: Flag[], items: Item[] = [], more: Partial<Story> = {}): Story => Object.assign(staged(place, weather, flags, items), more);
const DAY: Flag[] = ['cowGone', 'quest'];
const UP: Flag[] = LATE.filter(f => f !== 'against' && f !== 'washed' && f !== 'packed' && f !== 'aired' && f !== 'vegFed');
const over = (s: Story, times: number, verb: Verb, spot: Spot, item?: Item): string[] => Array.from({ length: times }, () => play(s, verb, spot, item).join('+'));

describe('Two Casks: poked at more than once', () => {
  it('does not begin with an "and" about a snail nobody was looking for', () => {
    const steps: [Place, Spot][] = [['harbour', 'up'], ['square', 'down'], ['hill', 'lane']];
    const met = (verb: Verb, direct: boolean) => {
      const s = at('harbour', 'sun', LATE);
      return steps.flatMap(([place, way]) => { s.place = place; return play(s, verb, direct ? 'snail' : way).filter(k => k.startsWith('snail.')); });
    };
    expect(met('look', false)).toEqual(['snail.first', 'snail.second', 'snail.third']);
    expect(met('look', true)).toEqual(['snail.firstAlone', 'snail.second', 'snail.thirdAlone']);
    expect(met('talk', false)).toEqual(['snail.firstAlone', 'snail.second', 'snail.thirdAlone']);
  });
  it('has something else to say on a second look', () => {
    const seen: [Place, Spot][] = [['beach', 'prints'], ['beach', 'chair'], ['beach', 'trumpet'], ['pub', 'loaf'], ['pub', 'ham'], ['pub', 'sink'], ['square', 'fountain'], ['harbour', 'poster'], ['harbour', 'bollard'], ['harbour', 'tally']];
    for (const [place, spot] of seen) {
      expect(over(at(place, 'sun', DAY, [], { asked: ['fisher.night'] }), 2, 'look', spot), spot).toEqual([`look.${spot}`, `look2.${spot}`]);
    }
    for (const spot of ['scales', 'counter', 'slate'] as const) expect(over(at('butcher', 'sun', [...UP, 'washed']), 2, 'look', spot), spot).toEqual([`look.${spot}`, `look2.${spot}`]);
    expect(over(at('wreck', 'sun', LATE), 2, 'look', 'belts')).toEqual(['look.belts', 'look2.belts']);
  });
  it('sees what the weather does to them', () => {
    expect(play(at('beach', 'wind', DAY), 'look', 'prints')).toEqual(['look.printsWind']);
    expect(play(at('beach', 'rain', DAY), 'look', 'camp')).toEqual(['look.campRain']);
    expect(play(at('square', 'wind', DAY), 'look', 'banner')).toEqual(['look.bannerWind']);
  });
  it('does not turn the telescope round for ever, nor sniff the same two glasses', () => {
    expect(over(at('house', 'sun', UP), 6, 'use', 'telescope')).toEqual(['use.telescope', 'use.telescope2+use.telescope3', 'use.telescope4', 'use.telescope5', 'use.telescope6', 'use.telescope4']);
    const asleep = UP.filter(f => f !== 'angels' && f !== 'hung' && f !== 'sent');
    expect(over(at('still', 'sun', asleep), 5, 'use', 'samples')).toEqual(['use.samples', 'use.samples2', 'use.samples3', 'use.samples4', 'use.samples3']);
    expect(over(at('still', 'sun', UP), 5, 'use', 'samples').at(-1)).toBe('use.samples5');
  });
  it('is not told the same thing by the steak whatever is done to it', () => {
    const s = at('butcher', 'sun', [...UP, 'washed', 'packed', 'aired']);
    expect((['take', 'talk', 'moan'] as const).map(verb => play(s, verb, 'steak').join())).toEqual(['steak.reach', 'steak.tell', 'steak.wait']);
    expect(play(s, 'take', 'street')).toEqual(['quip.take.streetFull']);
    expect(play(s, 'talk', 'street')).toEqual(['quip.talk.street']);
    // On the Tuesday there is nobody left out there with a fork.
    expect(play(at('butcher', 'sun', LATE), 'take', 'street')).not.toContain('quip.take.streetFull');
  });
  it('gets an answer from the house about the thing he spoke to, and the next time from her', () => {
    const s = at('house', 'sun', UP);
    for (const spot of ['clock', 'plant', 'soup'] as const) {
      const [first, then] = over(s, 2, 'talk', spot);
      expect(first).toBe(`quip.talk.${spot}`);
      expect(then).toMatch(/^talk\.house/);
    }
    expect(play(at('house', 'sun', [...UP, 'washed']), 'talk', 'clock').join()).toMatch(/^talk\.house/);
  });
  it('knows what it is that he is holding out', () => {
    for (const [place, spot, item, said] of [['square', 'stall', 'pancetta', 'quip.on.stall.pancetta'], ['pub', 'menu', 'pancetta', 'quip.on.menu.pancetta'], ['square', 'banner', 'towel', 'quip.on.banner.towel'], ['harbour', 'poster', 'boot', 'quip.on.poster.any']] as [Place, Spot, Item, string][]) {
      expect(play(at(place, 'sun', DAY, [item]), 'use', spot, item)).toEqual([said]);
    }
  });
  it('has it in his hand while he says what came of it', () => {
    for (const spot of ['poster', 'light'] as Spot[]) {
      const [beat] = act(at('harbour', 'sun', DAY, ['boot']), 'use', spot, 'boot');
      expect(beat).toMatchObject({ line: `quip.on.${spot}.any`, held: 'boot' });
    }
  });
  it('is asked about a cask once, and only where a cask is no use, and shrugs from then on', () => {
    const [first, then, after, last] = over(at('beach', 'sun', DAY, ['empty']), 4, 'use', 'light', 'empty');
    expect(first).toBe('quip.cask');
    expect(then).toMatch(/^no\.with/);
    expect(after).toMatch(/^no\.with/);
    expect(last).toMatch(/^no\.with/);
    // Holding it out to the sheep first takes nothing from his own, nor the other way round.
    const island = at('hill', 'sun', UP, ['full']);
    expect(play(island, 'use', 'flock', 'full')).toEqual(['quip.cask.flock']);
    island.place = 'beach';
    expect(play(island, 'use', 'light', 'full')).toEqual(['quip.cask']);
    expect(play(at('house', 'sun', UP, ['full']), 'use', 'clock', 'full')).toEqual(['quip.cask.house']);
    expect(play(at('hill', 'sun', UP, ['full']), 'use', 'flock', 'full')).toEqual(['quip.cask.flock']);
    expect(play(at('harbour', 'sun', DAY, ['empty']), 'use', 'captain', 'empty')).toEqual(['cap.abandon']);
  });
});
