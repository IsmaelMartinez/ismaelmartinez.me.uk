import { describe, it, expect } from 'vitest';
import type { Spot } from '../../src/games/casks/places';
import { ENOUGH, WARS } from '../../src/games/casks/rooms';
import { VERBS, act, choose, combine, handle, run, visible, type Beat, type Flag, type Item, type Story } from '../../src/games/casks/story';
import { onward, staged } from './casks-play';

const lines = (beats: Beat[]): string[] => beats.flatMap(b => ('line' in b ? [b.line] : []));
const go = (s: Story, beats: Beat[]): string[] => {
  const said = lines(beats);
  run(s, beats);
  return said;
};
const quay = (flags: Flag[] = [], items: Item[] = ['table', 'tenner']): Story => staged('harbour', 'sun', ['quest', 'hat', 'crossed', 'sent', 'sawHouse', 'washed', 'against', ...flags], items);
const table = (flags: Flag[] = [], items: Item[] = ['plate', 'empty', 'boot', 'towel', 'pancetta']): Story => staged('house', 'sun', ['hat', 'crossed', 'angels', 'sent', 'sawHouse', ...flags], items);

describe('the ferry', () => {
  it('never goes without his say so, whichever way he goes about it', () => {
    for (const ask of [(s: Story) => act(s, 'talk', 'captain'), (s: Story) => act(s, 'use', 'ferry'), (s: Story) => act(s, 'give', 'captain', 'tenner'), (s: Story) => act(s, 'use', 'ferry', 'table')]) {
      const s = quay();
      go(s, ask(s));
      expect(s.talk).toBe('leaving');
      expect(s.flags.done).toBeUndefined();
      go(s, choose(s, 'not'));
      expect(s.talk).toBeNull();
      expect(s.place).toBe('harbour');
      expect(s.items).toContain('tenner');
      go(s, ask(s));
      go(s, choose(s, 'all'));
      // He has done hardly anything for anybody, and she makes sure.
      expect(s.flags.done).toBeUndefined();
      go(s, choose(s, 'all'));
      onward(s);
      expect(s.flags.done).toBe(true);
    }
  });

  it('is told about everything he would leave undone, and nothing that is done', () => {
    const s = quay(['scarf', 'halo']);
    const heard = new Set<string>();
    for (let i = 0; i < 4; i++) {
      go(s, act(s, 'talk', 'captain'));
      const said = go(s, choose(s, 'not')).filter(l => l.startsWith('pend.') && l !== 'pend.tide');
      expect(said.length).toBeLessThanOrEqual(3);
      said.forEach(l => heard.add(l));
    }
    expect([...heard].sort()).toEqual(['pend.band', 'pend.dance', 'pend.gerald', 'pend.paid', 'pend.tea']);
    const done = quay(['scarf', 'halo', 'band', 'danced', 'shod', 'paid', 'kissed', 'courted']);
    go(done, act(done, 'talk', 'captain'));
    expect(go(done, choose(done, 'not'))).toContain('pend.none');
  });

  it('waits for the one against, and stays in for the rain', () => {
    const early = quay();
    delete early.flags.against;
    go(early, act(early, 'talk', 'captain'));
    expect(early.talk).not.toBe('leaving');
    const wet = quay();
    wet.weather = 'rain';
    expect(go(wet, act(wet, 'use', 'ferry'))).toEqual(['sail.rain']);
    expect(wet.talk).toBeNull();
  });

  it('has a short way home for whoever has been home before', () => {
    const s = quay();
    s.count.ended = 1;
    go(s, act(s, 'talk', 'captain'));
    const said = go(structuredClone(s), choose(s, 'last'));
    expect(said.filter(l => l.startsWith('bye.'))).toEqual([]);
    // What the two of them had to say on the way they have said.
    expect(said).toContain('sail.settles');
    expect(said).not.toContain('sail.this');
    expect(said.length).toBeLessThan(30);
  });
});

describe('up the hill', () => {
  it('has something of its own to say about everything, to look, take, use and moan', () => {
    for (const place of ['hill', 'still', 'house'] as const) {
      for (const flags of [['crossed', 'troll'], ['crossed', 'troll', 'angels', 'sent', 'sawHouse', 'washed']] as Flag[][]) {
        for (const spot of visible(staged(place, 'sun', flags, []))) {
          // The weather is everybody's.
          if (spot === 'sea' || (spot === 'sky' && place !== 'house')) continue;
          for (const verb of VERBS.filter(v => v !== 'give' && v !== 'talk')) {
            const s = staged(place, 'sun', flags, []);
            const beats = act(s, verb, spot);
            const said = lines(beats);
            // A door says it by opening.
            expect(beats.length, `${verb} ${spot}`).toBeGreaterThan(0);
            expect(said.filter(l => l.startsWith('no.')), `${verb} ${spot} in the ${place}`).toEqual([]);
          }
        }
      }
    }
  });

  it('has something to say to whatever everybody tries on everything', () => {
    for (const place of ['hill', 'still', 'house'] as const) {
      const items: Item[] = ['halo', 'ticket', 'receipt', 'towel', 'pancetta', 'list', 'boot'];
      for (const spot of visible(staged(place, 'sun', ['crossed', 'troll'], items))) {
        if (spot === 'sea' || (spot === 'sky' && place !== 'house')) continue;
        const said = items.map(item => lines(act(staged(place, 'sun', ['crossed', 'troll'], items), 'use', spot, item)));
        for (const [i, line] of said.entries()) expect(line.filter(l => l.startsWith('no.')), `${items[i]} on ${spot}`).toEqual([]);
        if (spot === 'goat' || spot === 'cow') expect(new Set(said.slice(0, 6).map(String)).size).toBe(6);
      }
    }
  });

  it('calls night night in the house, whatever it is outside', () => {
    for (const weather of ['fog', 'rain', 'wind', 'sun'] as const) {
      const s = staged('house', weather, ['sawHouse'], []);
      expect(lines(act(s, 'look', 'sky'))).toEqual(['look.night']);
    }
  });

  it('hears a cauliflower go into anything', () => {
    for (const [where, line] of [['empty', 'tuck.empty'], ['boot', 'tuck.boot'], ['towel', 'tuck.towel']] as const) {
      const s = table();
      const said = go(s, combine(s, 'plate', where));
      expect(said[0]).toBe(line);
      expect(said[1]).toMatch(/^tuck\.thud/);
      expect(s.items).toContain('plate');
    }
  });

  it('has a war for everything he moans about, and asks him about his own when they run out', () => {
    const s = table([], ['plate', 'cloth']);
    const seen: string[] = [];
    const there = visible(s);
    const about = (what: (typeof WARS)[number]) => go(s, what === 'plate' || what === 'cloth' ? handle(s, 'moan', what) : act(s, 'moan', what as Spot));
    const first = WARS.slice(0, ENOUGH);
    for (const what of WARS) if (what !== 'plate' && what !== 'cloth') expect(there).toContain(what);
    for (const what of first) seen.push(...about(what));
    // Moaning twice about the same thing gets another one, before she has sat down.
    for (const what of first) expect(seen.filter(l => l === `war.${what}`), what).toHaveLength(1);
    expect(seen.filter(l => l === 'war.you')).toHaveLength(1);
    expect(seen.indexOf('war.you')).toBeGreaterThan(seen.indexOf(`war.${WARS[ENOUGH - 1]}`));
    // That was every war she had, and she does not find another one behind the dresser.
    const after = WARS.slice(ENOUGH).concat(first).flatMap(about).filter(l => l.startsWith('war.'));
    expect(new Set(after)).toEqual(new Set(['war.after1', 'war.after2', 'war.after3']));
    const early = table([], ['plate', 'cloth']);
    const more = Array.from({ length: 6 }, () => go(early, act(early, 'moan', 'soup')).find(l => /^war\.(more|again|soup)/.test(l)));
    expect(new Set(more).size).toBe(6);
  });

  it('has her say what she knows while he is out of the room, and only once', () => {
    const s = table(['washed'], []);
    const said = Array.from({ length: 5 }, () => go(s, act(s, 'talk', 'avia')));
    expect(said.filter(l => l.includes('knows.place'))).toHaveLength(1);
    expect(said[0]).not.toContain('knows.place');
  });

  it('makes less of the dog the second time', () => {
    const s = table();
    const first = go(s, act(s, 'give', 'dog', 'plate'));
    go(s, choose(s, 'no'));
    const second = go(s, act(s, 'give', 'dog', 'plate'));
    expect(second).toContain('dog.back2');
    expect(second.length).toBeLessThan(first.length);
    expect(s.talk).toBe('sure1');
  });
});
