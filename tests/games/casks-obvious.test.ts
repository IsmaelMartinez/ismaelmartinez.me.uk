import { describe, expect, it } from 'vitest';
import { hint, step, type Move } from '../../src/games/casks/hints';
import { leftIn, past, self, served } from '../../src/games/casks/me';
import { stillWaits, waitsFor } from '../../src/games/casks/order';
import { PLACES, WIDTH, type Place, type Spot } from '../../src/games/casks/places';
import { VERBS, VERSES, act, combine, createStory, handle, run, visible, type Beat, type Flag, type Item, type Story, type Verb } from '../../src/games/casks/story';
import { EARLY, LATE, follow, said, staged } from './casks-play';

/** All that has come of it, whatever was said on the way. */
const standing = ({ place, weather, items, flags, talk, verses, answers, count }: Story): string => JSON.stringify([place, weather, [...items].sort(), flags, talk, verses, answers, count.ate ?? 0, count.ferran ?? 0]);
const after = (s: Story, go: (s: Story) => Beat[]): Story => {
  const then = structuredClone(s);
  run(then, go(then));
  return then;
};

/** Every other way of meaning the same thing. */
function ways(move: Move): [string, (s: Story) => Beat[]][] {
  if ('say' in move) return [];
  if ('join' in move) return [['the other way round', s => combine(s, move.join[1], move.join[0])]];
  if ('self' in move) {
    return [
      ...(['use', 'give'] as const).flatMap((verb): [string, (s: Story) => Beat[]][] => [
        [`${verb} himself`, s => self(s, verb)], [`${verb} the table`, s => act(s, verb, 'dinner')], [`${verb} it on the table`, s => act(s, verb, 'dinner', move.self)]
      ])
    ];
  }
  const { verb, spot, item } = move;
  return item ? (['use', 'give'] as const).filter(v => v !== verb).map(v => [`${v} it`, s => act(s, v, spot, item)]) : [];
}

const Q: Flag[] = ['cowGone', 'quest', 'bill', 'sawHarbour', 'sawPub', 'sawSquare'];
const PARTY: Flag[] = [...LATE.slice(0, LATE.indexOf('washed') + 1), 'sawButcher', 'packed', 'aired'];
const lines = (place: Place, verb: Verb, spot: Spot, item?: Item, flags: Flag[] = Q, items: Item[] = item ? [item] : []) => said(act(staged(place, 'sun', flags, items), verb, spot, item));

describe('Two Casks: the obvious thing works', () => {
  it('goes to what he stands before when it does something there and nothing on him', () => {
    const s = createStory();
    const went: string[] = [];
    for (let moves = 0; moves < 400 && !s.flags.done; moves++) {
      const { move } = step(s);
      if ('spot' in move && move.item) {
        expect(past(s, move.item, move.spot), JSON.stringify(move)).toBe(true);
        went.push(`${move.item} ${move.spot}`);
      }
      // What is for himself stays his, whatever is behind him.
      if ('self' in move) for (const spot of visible(s)) expect(past(s, move.self, spot), `${move.self} ${spot}`).toBe(false);
      follow(s, move);
    }
    expect(went).toEqual(expect.arrayContaining(['key stall', 'message sea', 'empty patch']));
    // Nor only what gets him on: a word he would have had anyway, or a door he would have gone through, is meant for them as well.
    const noted = staged('hill', 'sun', Q, ['receipt']);
    noted.verses.push(VERSES[0]);
    expect(past(noted, 'receipt', 'troll')).toBe(true);
    expect(past(staged('harbour', 'sun', Q, ['boot']), 'boot', 'door')).toBe(true);
    // And what is no use there is his to say something about.
    expect(past(staged('harbour', 'sun', Q, ['towel']), 'towel', 'door')).toBe(false);
  });

  it('gets on by every natural way of making each move there is, from one end of it to the other', () => {
    const s = createStory();
    const tried = new Set<string>();
    for (let moves = 0; moves < 400 && !s.flags.done; moves++) {
      for (let asked = 0; asked < 3; asked++) run(s, hint(s));
      const { move, hint: id } = step(s);
      const meant = standing(after(s, x => (follow(x, move), [])));
      for (const [how, go] of ways(move)) {
        expect(standing(after(s, go)), `${id}: ${JSON.stringify(move)}, ${how}`).toBe(meant);
        tried.add(`${id} ${how}`);
      }
      follow(s, move);
    }
    expect(s.flags.done).toBe(true);
    expect(tried.size).toBeGreaterThan(24);
    expect([...tried].filter(t => t.startsWith('eat'))).toHaveLength(6);
  });

  it('has something to say for himself to every verb, and for last night as well', () => {
    for (const verb of VERBS) {
      expect(said(self(staged('harbour', 'sun', Q, ['full']), verb))).toEqual([`me.${verb}`]);
      expect(said(self(staged('night', 'sun', [], []), verb))).toEqual([`nt.me.${verb}`]);
    }
    // What he says he has is what he has.
    expect(said(self(staged('harbour', 'sun', Q, ['full', 'empty', 'boot']), 'look'))).toEqual(['me.lookAll']);
    for (const items of [['full', 'boot'], ['empty', 'full']] as Item[][]) expect(said(self(staged('harbour', 'sun', Q, items), 'look'))).toEqual(['me.look']);
  });

  it('eats only where there is a place laid for it', () => {
    const dinner = staged('house', 'sun', PARTY.filter(f => f !== 'washed' && f !== 'packed' && f !== 'aired'), ['plate', 'pancetta']);
    expect(served(dinner)).toBe(true);
    expect(visible(dinner)).toContain('dinner');
    expect(visible(Object.assign(staged('house', 'sun', LATE), { asked: ['avia.table'] }))).not.toContain('dinner');
    expect(said(self(dinner, 'look'))).toEqual(['me.look']);
    expect(said(handle(dinner, 'use', 'pancetta'))).toEqual(['use.pancettaSat']);
    expect(said(handle(staged('hill', 'sun', LATE, ['pancetta']), 'use', 'pancetta'))).toEqual(['use.pancetta']);
  });

  it('keeps whoever a verb was pressed on for the thing that is pressed next, and only until something has come of it', () => {
    expect(waitsFor('give', null, 'granny', 'a')).toEqual({ verb: 'give', to: 'granny', then: 'a' });
    expect(waitsFor('use', null, 'self', 'a')).toEqual({ verb: 'use', to: 'self', then: 'a' });
    for (const verb of [null, 'look', 'talk', 'take', 'moan'] as const) expect(waitsFor(verb, null, 'granny', 'a')).toBeNull();
    expect(waitsFor('give', 'button', 'granny', 'a')).toBeNull();
    const waits = waitsFor('give', null, 'granny', 'a');
    expect(stillWaits(waits, 'a')).toBe(waits);
    expect(stillWaits(waits, 'b')).toBeNull();
  });

  it('says once that a thing he has only looked at is still in his trousers, and only to whoever had the right idea', () => {
    const s = staged('pub', 'sun', Q, ['button', 'boot']);
    expect(leftIn(s, 'boot', 'granny')).toEqual([]);
    expect(leftIn(s, 'button', 'quim')).toEqual([]);
    expect(leftIn(s, 'button', 'loaf')).toEqual([]);
    // Whoever would have come to the same by a word with them is told nothing.
    const bridge = Object.assign(staged('hill', 'sun', [...EARLY, 'hat', 'down', 'sawHill', 'troll'], ['receipt']), { verses: ['coat'] });
    expect(leftIn(bridge, 'receipt', 'troll')).toEqual([]);
    const beats = leftIn(s, 'button', 'granny');
    expect(said(beats)).toEqual(['me.left']);
    expect(s.items).toContain('button');
    run(s, beats);
    expect(leftIn(s, 'button', 'granny')).toEqual([]);
  });

  it('gives him what his bread lacks, from whoever has it, by holding the bread out to them', () => {
    for (const verb of ['use', 'give'] as const) {
      for (const [who, item, lead, gets] of [['granny', 'rubbed', 'got.dry', 'goodoil'], ['granny', 'bread', 'got.dry', 'goodoil'], ['fisher', 'bread', 'got.just', 'tomato'], ['dolors', 'tomato', 'got.loose', 'bread']] as const) {
        const s = staged('butcher', 'sun', PARTY, [item]);
        const beats = act(s, verb, who, item);
        run(s, beats);
        expect(said(beats)[0]).toBe(lead);
        expect([...s.items].sort()).toEqual([item, gets].sort());
      }
    }
    expect(lines('butcher', 'give', 'quim', 'bread', PARTY)).toEqual(['party.them']);
    expect(lines('butcher', 'give', 'quim', 'tenner', PARTY)).toEqual(['party.any']);
    // And nobody points those two out to themselves.
    for (const who of ['nuria', 'carme'] as const) expect(lines('butcher', 'give', who, 'goodoil', PARTY)).toEqual(['party.any']);
  });

  it('says what is wrong with it and what would be right', () => {
    for (const verb of ['use', 'give'] as const) {
      expect(lines('pub', verb, 'granny', 'bread')).toEqual(['gran.dry']);
      for (const item of ['tenner', 'boot', 'towel'] as const) expect(lines('square', verb, 'stall', item)).toEqual([`give.stall.${item}`]);
      for (const spot of ['gull', 'hat'] as const) for (const item of ['bread', 'rubbed', 'sandwich'] as const) expect(lines('square', verb, spot, item)).toEqual(['lure.veg']);
      expect(lines('beach', verb, 'full', 'towel', ['cowGone'])).toEqual(['make.towel', 'make.towel2']);
      expect(lines('butcher', verb, 'hams', 'boot', ['sawButcher'])).toEqual(['give.hams']);
    }
    for (const cask of ['full', 'empty'] as const) {
      expect(said(combine(staged('hill', 'sun', Q, ['towel', cask]), 'towel', cask))).toEqual(['make.towel', 'make.towel2']);
      // He has been told what it would take, and has one.
      expect(said(combine(staged('hill', 'sun', Q, ['towel', cask, 'table']), cask, 'towel'))).toEqual(['make.towel']);
    }
    expect(lines('butcher', 'use', 'hooks', undefined, ['sawButcher'])).toEqual(['use.hooks']);
    expect(lines('butcher', 'use', 'counter', undefined, ['sawButcher'])).toContain('use.counter2');
  });

  it('trades over the boots as it would with the man himself', () => {
    const fog = (verb: Verb) => after(staged('harbour', 'fog', ['cowGone', 'quest'], ['tin']), s => act(s, verb, 'boots', 'tin'));
    for (const verb of ['use', 'give'] as const) expect(fog(verb).items).toContain('boot');
  });

  it('goes into the bout by what is written on the back of the receipt', () => {
    const s = Object.assign(staged('hill', 'sun', [...EARLY, 'hat', 'down', 'sawHill', 'troll'], ['receipt']), { verses: ['coat'] });
    const beats = act(s, 'give', 'troll', 'receipt');
    run(s, beats);
    expect(said(beats).slice(0, 2)).toEqual(['troll.notes', 'troll.notes2']);
    expect(s.talk).toBe('troll');
  });

  it('points at the one word for the moon that she comes out for', () => {
    const night = () => staged('night', 'sun', [], ['tin']);
    expect(said(act(night(), 'talk', 'sky'))).toEqual(['nt.talk.sky']);
    expect(said(act(night(), 'use', 'sky'))).toEqual(['nt.use.sky']);
    const s = night();
    const first = act(s, 'use', 'donkey', 'tin');
    run(s, first);
    expect(said(first)).toEqual(['nt.not.tin']);
    expect(said(act(s, 'use', 'donkey', 'tin'))).not.toEqual(['nt.not.tin']);
  });

  it('has the bill on the floor of the pub for as long as it is there', () => {
    expect(visible(staged('pub', 'sun', Q, []))).toContain('bill');
    expect(visible(staged('pub', 'sun', Q.filter(f => f !== 'bill'), []))).not.toContain('bill');
    expect(visible(staged('pub', 'sun', [...Q, 'paid'], []))).not.toContain('bill');
    // From the door to the far end of the bar, and with room under it for a finger that is after Quim.
    const [x, , w] = PLACES.pub.bill!.box;
    expect(x).toBeLessThan(100);
    expect(x + w).toBeLessThan(WIDTH.pub);
  });

  it('has nothing he cannot do without that is too small for a thumb', () => {
    // On a phone on its side a unit of the place is a little over a pixel.
    for (const [place, spot] of [['pub', 'loaf'], ['pub', 'eggs'], ['house', 'basin'], ['harbour', 'bollard'], ['wreck', 'service'], ['wreck', 'roll']] as const) {
      const [, , w, h] = PLACES[place][spot]!.box;
      expect(Math.min(w, h), spot).toBeGreaterThanOrEqual(38);
    }
  });
});
