import { describe, it, expect } from 'vitest';
import { riddles } from '../../src/games/casks/ferry';
import { hint, step } from '../../src/games/casks/hints';
import { en } from '../../src/games/casks/lines/en';
import type { Place } from '../../src/games/casks/places';
import { act, choices, combine, handle, run, visible, type Flag, type Item, type Story, type Weather } from '../../src/games/casks/story';
import { topics } from '../../src/games/casks/talk';
import { EARLY, LATE, butchers, follow, goTo, pick, play, said, staged } from './casks-play';

/** Down off the church, over the bridge and through with the dishes, with nothing done since. */
const WASHED: Flag[] = ['cowGone', 'quest', 'sawHarbour', 'sawPub', 'sawSquare', 'bill', 'fed', 'gullGone', 'agreed', 'hat', 'pancetta', 'down', 'sawHill', 'troll', 'crossed', 'sawStill', 'angels', 'sent', 'sawHouse', 'pegged', 'given', 'washed', 'lastNight', 'slept'];
const at = (place: Place, weather: Weather, flags: Flag[], items: Item[] = [], more: Partial<Story> = {}): Story => Object.assign(staged(place, weather, flags, items), more);
/** What Fernando says to somebody who asks this many times running. */
function asks(s: Story, n: number) {
  return Array.from({ length: n }, () => {
    const beats = hint(s);
    run(s, beats);
    return said(beats);
  });
}

describe('Two Casks: what people know', () => {
  it('never points at what the weather is hiding', () => {
    // From every place there is a hint for, in every weather, early and late.
    for (const flags of [['cowGone', 'quest'], EARLY, [...EARLY, 'hat', 'down'], WASHED, LATE] as Flag[][]) {
      for (const place of ['beach', 'harbour', 'pub', 'square', 'hill', 'still', 'house'] as const) {
        for (const weather of ['fog', 'sun', 'rain', 'wind'] as const) {
          for (const items of [['empty', 'full', 'boot', 'list'], ['table', 'full', 'boot', 'list', 'tenner']] as Item[][]) {
            const s = at(place, weather, flags, items);
            const { move } = step(s);
            if ('spot' in move) expect(visible(s), `${place} ${weather}`).toContain(move.spot);
          }
        }
      }
    }
    // The road is behind the fog in the square, so the fog comes first, and is said first.
    const s = at('square', 'fog', [...EARLY, 'hat', 'pancetta', 'down'], ['empty', 'full', 'boot']);
    expect(asks(s, 2).map(lines => lines.slice(-2))).toEqual([['hint.first', 'hint.hill'], ['hint.first2', 'hint.hill2']]);
    expect(step(s).move).toEqual({ verb: 'moan', spot: 'sky' });
    play(s, 'moan', 'sky');
    expect(asks(s, 1)[0]).toEqual(['hint.hill2']);
  });

  it('goes by halves where the whole of it would be a jump', () => {
    const steak = at('butcher', 'sun', [...WASHED, 'sawButcher', 'packed', 'aired', 'vegFed'], ['table']);
    expect(asks(steak, 3).map(l => l.at(-1))).toEqual(['hint.steak', 'hint.steakHalf', 'hint.steak2']);
    const sink = at('house', 'sun', WASHED.filter(f => f !== 'washed'), [], { asked: ['avia.table'] });
    expect(asks(sink, 3).map(l => l.at(-1))).toEqual(['hint.sink', 'hint.sinkHalf', 'hint.sink2']);
  });

  it('keeps out of a telephone call', () => {
    const s = at('harbour', 'sun', ['cowGone', 'quest', 'metMum'], ['empty', 'full'], { talk: 'mum' });
    expect(asks(s, 2).map(l => l.at(-1))).toEqual(['hint.mum', 'hint.mum2']);
  });

  it('sends nobody on an errand that is done', () => {
    const errands = (flags: Flag[], items: Item[] = []) => {
      const s = at('harbour', 'sun', [...WASHED, 'against', ...flags], ['table', 'tenner', 'boot', ...items]);
      return asks(s, 40).flat();
    };
    const plain = errands([]);
    expect(plain.indexOf('hint.tea')).toBeLessThan(plain.indexOf('hint.tea2'));
    expect(plain).toEqual(expect.arrayContaining(['hint.owe', 'hint.dance', 'hint.hup']));
    expect(errands(['waltz'])).toContain('hint.danceHer');
    expect(errands(['waltz'])).not.toContain('hint.dance');
    expect(errands(['kissed'])).toContain('hint.owePound');
    expect(errands(['kissed'])).not.toContain('hint.owe');
    expect(errands([], ['pound'])).toContain('hint.owePay');
    expect(errands(['invited'])).toContain('hint.teaRain');
    const done = errands(['courted', 'danced', 'waltz', 'paid', 'kissed']);
    expect(done.filter(k => /^hint\.(tea|dance|owe)/.test(k))).toEqual([]);
  });

  it('keeps a list that knows what he knows', () => {
    const list = (flags: Flag[], items: Item[] = [], asked: string[] = []) => said(handle(at('pub', 'sun', flags, ['list', ...items], { asked }), 'look', 'list'));
    expect(list([])).toEqual(expect.arrayContaining(['promise.caber', 'promise.hat']));
    expect(list(['bill'], [], ['hamish.night'])).toEqual(expect.arrayContaining(['promise.caber2', 'promise.hat2', 'kept.bill']));
    expect(list(['bill'], ['pound'])).toContain('kept.billPound');
    expect(list(['bill', 'kissed'], ['tenner'])).toContain('kept.billTen');
    expect(list(['bill', 'paid', 'kissed', 'hat'], ['tenner'])).toEqual(expect.arrayContaining(['kept.billAll', 'kept.hat']));
  });

  it('has Hamish remember whom he has thrown, and throw him anywhere he likes from then on', () => {
    const early = topics(at('square', 'sun', ['bill']), 'hamish');
    const late = topics(at('square', 'sun', WASHED), 'hamish');
    for (const old of ['caber', 'sport', 'throw']) {
      expect(early).toContain(old);
      expect(late).not.toContain(old);
    }
    expect(topics(at('square', 'sun', ['hat', 'bill']), 'hamish')).not.toContain('harbour');
    for (const place of ['harbour', 'beach'] as const) {
      const s = at('square', 'fog', WASHED, ['table', 'full'], { asked: ['bridge', 'angels', 'dinner', 'dishes', 'table'].map(e => `stir.${e}.hamish`) });
      expect(play(s, 'talk', 'hamish')).toContain('hamish.thrown');
      const flown = pick(s, place);
      expect(flown).toEqual(expect.arrayContaining(['hup.delivery', 'throw.hup2']));
      expect([s.place, s.talk, s.count.flown]).toEqual([place, null, 1]);
      goTo(s, 'square');
      play(s, 'talk', 'hamish');
      expect(pick(s, place)).not.toContain('hup.delivery');
    }
  });

  it('gives the captain nothing to be asked that he has had answered', () => {
    expect(topics(at('harbour', 'sun', ['quest']), 'captain')).toEqual(expect.arrayContaining(['fare', 'where']));
    const late = topics(at('harbour', 'sun', WASHED, ['tenner']), 'captain');
    expect(late).not.toContain('fare');
    expect(late).not.toContain('where');
  });

  it('takes his hat off him, and lets him find out on the way down', () => {
    const s = at('house', 'sun', WASHED, ['cloth', 'empty', 'full', 'tenner', 'boot']);
    expect(play(s, 'use', 'front')).toEqual(['bare.wind', 'bare.head']);
    // The steak calls first, and by itself: nobody has to have been to see the captain.
    expect(play(s, 'use', 'lane')).toEqual(['smell.nose', 'smell.hope', 'smell.no', 'smell.quim', 'smell.wheesht']);
    follow(s, { join: ['cloth', 'empty'] });
    expect(step(s).hint).toBe('key');
    goTo(s, 'harbour');
    expect(play(s, 'use', 'up')).toEqual(['bare.where', 'bare.on', 'bare.church']);
    butchers(s);
    expect(s.flags.tide).toBeUndefined();
  });

  it('lets his hands make the third one by themselves', () => {
    const shop = (items: Item[]) => at('butcher', 'sun', [...WASHED, 'sawButcher', 'packed', 'aired'], items);
    const s = shop(['bread', 'tomato', 'goodoil', 'table']);
    const beats = combine(s, 'tomato', 'bread');
    run(s, beats);
    expect(said(beats)).toEqual(['third.hands', 'third.done']);
    expect(beats.some(b => 'who' in b && b.who === 'fernando')).toBe(false);
    expect([s.items, s.talk]).toEqual([['table', 'sandwich'], null]);
    // Without the oil they stop, and wait for it.
    const dry = shop(['bread', 'tomato']);
    run(dry, combine(dry, 'bread', 'tomato'));
    expect(dry.items).toEqual(['rubbed']);
    dry.items.push('goodoil');
    expect(said(combine(dry, 'rubbed', 'goodoil'))).toEqual(['third.oil', 'third.done']);
  });

  it('wears out no answer more than twice, and makes one joke in three of the cask', () => {
    const s = at('beach', 'sun', ['cowGone', 'quest'], ['boot', 'towel']);
    const heard = Array.from({ length: 30 }, () => {
      const beats = act(s, 'talk', 'rules');
      run(s, beats);
      return beats;
    }).flat();
    const lines = heard.flatMap(b => ('line' in b ? [b] : []));
    for (const key of new Set(lines.filter(b => b.who === 'paco').map(b => b.line))) expect(lines.filter(b => b.line === key).length, key).toBeLessThanOrEqual(2);
    expect(lines.at(-1)!.who).toBe('fernando');
    const lid = Array.from({ length: 9 }, () => play(s, 'use', 'full')[0]);
    expect(lid.filter(k => /not\.? ?yet/i.test(en[k]))).toHaveLength(3);
  });

  it('has a word for whatever nearly works, and for a dog with nothing left to ask', () => {
    const tries: [Place, 'crab' | 'gull' | 'dolors' | 'dog' | 'basin', Item, string][] = [['beach', 'crab', 'boot', 'crab.boot'], ['beach', 'crab', 'tin', 'crab.tin'], ['square', 'gull', 'oil', 'show.gull.oil'], ['pub', 'dolors', 'tenner', 'show.dolors.tenner'], ['house', 'dog', 'receipt', 'show.dog.given'], ['house', 'basin', 'boot', 'use.basinAsk']];
    for (const [place, spot, item, line] of tries) {
      const flags: Flag[] = place === 'house' ? WASHED.filter(f => f !== 'washed') : ['cowGone', 'quest', 'bill'];
      expect(said(act(at(place, 'sun', flags, [item], { asked: place === 'house' ? ['avia.table'] : [] }), 'give', spot, item))[0]).toBe(line);
    }
    // Whoever has let go of his bottle is not after anything any more.
    expect(said(act(at('beach', 'sun', ['cowGone'], ['list', 'tin']), 'give', 'crab', 'tin'))).toEqual(['talk.crab2']);
  });

  it('shows everybody the arm in the washing-up, and the sign over the dent', () => {
    expect(play(at('harbour', 'sun', ['quest', 'cowGone'], ['boot']), 'use', 'door')).toContain('pub.arm');
    expect(visible(at('beach', 'fog', ['sawPub'], ['empty', 'full']))).toContain('slept');
    for (const s of [at('beach', 'sun', [], ['empty', 'full']), at('beach', 'sun', ['sawPub'], ['full'])]) expect(visible(s)).not.toContain('slept');
  });

  it('notices when he comes back, and says at the end what is still open', () => {
    const s = at('harbour', 'sun', [...WASHED, 'against'], ['table', 'tenner', 'ticket', 'boot'], { count: { ended: 1 } });
    expect(play(s, 'use', 'up')).toContain('week.today');
    goTo(s, 'harbour');
    expect(play(s, 'use', 'up')).toContain('back.quick');
    goTo(s, 'harbour');
    expect(play(s, 'use', 'door')).toContain('back.goodbye');
    goTo(s, 'harbour');
    play(s, 'talk', 'captain');
    expect(choices(s).map(c => c.id)).toContain('all');
    expect(pick(s, 'all')).toEqual(expect.arrayContaining(['sail.staying', 'sail.keep']));
    const open = (ended: number, flags: Flag[] = []) => riddles(at('deck', 'sun', [...WASHED, 'served' as Flag, ...flags], [], { count: { ended } }));
    expect(open(1)).toEqual(['ui.open.paid', 'ui.open.tea', 'ui.open.dance']);
    expect(open(2)).not.toEqual(open(1));
    expect(open(1, ['paid', 'kissed', 'danced', 'courted'])).toEqual(['ui.open.weekend', 'ui.open.shoe', 'ui.open.scarf']);
  });
});
