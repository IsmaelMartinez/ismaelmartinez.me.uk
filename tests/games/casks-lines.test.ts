import { describe, it, expect } from 'vitest';
import { seededRng } from '../../src/games/engine/math';
import { en } from '../../src/games/casks/lines/en';
import { HEADS, PLACE_NAMES, RAISED, type Place } from '../../src/games/casks/places';
import { AGAIN } from '../../src/games/casks/replies';
import {
  BLUNT, EXCUSES, ITEMS, NIGHTS, SPITE, TALKERS, VERBS, VERSES, act, begin, choices, choose, combine, createStory, handle, run, visible,
  type Beat, type Flag, type Item, type Speaker, type Story, type Talker, type Weather
} from '../../src/games/casks/story';
import { UPHILL } from '../../src/games/casks/uphill';
import { EARLY, FOUND, LATE, flat, staged, wander } from './casks-play';

describe('Two Casks: everything there is to say', () => {
  const COUNTED = ['dishes', 'war', 'burn', 'goat', 'ferran', 'pudding', 'ate', 'full', 'emptied', 'tomato', 'bread', 'thistle', 'ow', 'pound', 'splash', 'rubbed', 'sliced', 'lawyer', 'trumpet', 'meanwhile', 'lost', ...AGAIN.map(spot => `look.${spot}`), ...VERBS.map(v => `no.${v}`), 'no.with'];
  const ASKED = Object.keys(SPITE).map(w => `moan.${w}`);
  /** Every question that has been put to somebody. */
  const KNOWN = [...Object.keys(en).filter(k => k.startsWith('ask.')).map(k => k.slice(4)), ...Object.keys(SPITE).map(w => `turned.${w}`), 'told', 'hint'];

  it('says every line it has, and has every line it says', () => {
    const heard = new Set<string>();
    const speakers = new Map<Speaker, Set<Place | 'house'>>();
    let where = createStory();
    const listen = (beats: Beat[]) => {
      // Only what changes something needs a story of its own to change.
      const s = beats.some(b => 'change' in b) ? structuredClone(where) : where;
      for (const b of beats) {
        if ('change' in b) b.change(s);
        else {
          heard.add(b.line);
          speakers.set(b.who, (speakers.get(b.who) ?? new Set()).add(s.away ? 'house' : s.place));
        }
      }
    };
    listen(begin());
    // Everything done to everything, early and late, and every conversation followed down.
    const few = FOUND.filter(i => i !== 'list' && i !== 'bread' && i !== 'boot');
    const before: [Flag[], Item[]][] = [
      [[], ['button']], [['cowGone'], ['button', 'receipt']], [['cowGone'], ['empty', 'towel', 'list']], [['quest', 'bill'], ['boot', 'rubbed', 'oil']], [['cowGone', 'quest', 'cowSeen', 'tasted'], ['boot', 'towel', 'empty', 'full', 'oil']],
      [['fed'], FOUND], [['dominoes', 'cowGone'], ['button', 'towel']], [['bill', 'fed', 'gullGone'], FOUND], [EARLY, FOUND], [['cowGone', 'quest', 'invited'], ['boot']], [EARLY, FOUND.filter(i => i !== 'ticket')], [['quest', 'fed', 'gullGone', 'agreed'], ['pound', 'towel']], [['cowGone', 'quest'], few], [['bill', 'paid'], ['list']], [['bill', 'kissed'], ['list']], [[...EARLY, 'hat', 'down', 'troll'], ['boot']]
    ];
    const down: Flag[] = ['cowGone', 'quest', 'hat', 'pancetta', 'down', 'sawHarbour', 'sawPub', 'sawSquare', 'bill'];
    const over: Flag[] = [...down, 'sawHill', 'troll', 'crossed'];
    const after: [Flag[], Item[]][] = [
      [down, ['full', 'empty', 'pancetta', 'boot']], [[...down, 'sawHill', 'troll'], ['towel', 'full', 'empty', 'thistle', 'tenner']], [over, ['full', 'empty', 'towel', 'boot']], [[...over, 'sawStill', 'hung'], ['empty', 'boot']], [[...over, 'stood'], ['full', 'boot']], [[...over, 'hung', 'stood'], ['boot', 'table']],
      [[...over, 'angels', 'sent'], ['full', 'empty', 'pancetta', 'halo']], [[...over, 'angels', 'sent', 'sawHouse'], ['plate', 'pancetta', 'boot']], [[...over, 'angels', 'sent', 'sawHouse', 'given'], ['plate', 'cloth', 'full', 'tenner']], [LATE, [...ITEMS]], [LATE.filter(f => f !== 'hung' && f !== 'stood'), ['boot', 'tenner', 'full']]
    ];
    for (const place of PLACE_NAMES) {
      // Indoors the weather is somebody else's, but for the one place it is let in.
      const weathers = place === 'pub' || place === 'shop' || place === 'house' ? (['fog', 'sun'] as const) : (Object.keys(SPITE) as Weather[]);
      const uphill = UPHILL.includes(place);
      for (const weather of weathers) {
        for (const [flags, items] of uphill ? after : [...before, ...after.slice(0, 3), ...after.slice(-2)]) {
          const every = (turns: readonly number[], then: (s: Story) => Beat[]) => {
            // The first times, and the later ones, when he has done it all before and asked it all.
            for (const turn of turns) {
              const s = staged(place, weather, flags, items);
              s.turn = turn;
              for (const what of COUNTED) s.count[what] = turn;
              s.count.moans = [0, 4, 8, 9, 12, 16, 20, 24][turn];
              if (turn > 2) s.asked.push(...ASKED, 'fisher.bite', ...(turn > 5 ? KNOWN : []));
              where = s;
              listen(then(s));
            }
          };
          const [often, seldom] = [[0, 1, 2, 3, 4, 5, 6, 7, 8], [0, 1, 2, 3, 6]];
          for (const spot of visible(staged(place, weather, flags, items))) {
            for (const verb of VERBS) every(often, s => act(s, verb, spot));
            for (const item of items) for (const verb of ['use', 'give'] as const) every(seldom, s => act(s, verb, spot, item));
          }
          if (weather !== 'fog') continue;
          for (const item of items) {
            for (const verb of VERBS) every(often, s => handle(s, verb, item));
            for (const two of items) every(seldom, s => combine(s, item, two));
          }
        }
      }
    }
    where = staged('pub', 'fog', ['quest'], ['boot']);
    where.answers = [...EXCUSES];
    for (const go of [() => act(where, 'talk', 'dolors'), ...Array.from({ length: 4 }, () => () => choose(where, flat(where)))]) {
      const beats = go();
      listen(beats);
      run(where, beats);
    }
    // And every conversation there is, whatever he has with him and whatever he has heard before.
    const TABLE: Record<Talker, Place> = { captain: 'harbour', fisher: 'harbour', mum: 'harbour', message: 'harbour', hamish: 'square', nuria: 'square', quim: 'pub', dolors: 'pub', tomato: 'pub', regular: 'pub', champion: 'pub', donkey: 'pub', granny: 'pub', gerald: 'shop', form1: 'shop', form2: 'shop', form3: 'shop', troll: 'hill', ramon: 'hill', angels: 'still', ferran: 'house', avia: 'house', washing: 'house', sure1: 'house', sure2: 'house', sure3: 'house' };
    for (const talk of TALKERS) {
      for (const items of [['boot'], [...ITEMS], FOUND, ITEMS.filter(i => i !== 'boot' && i !== 'list')] as Item[][]) {
        for (const asked of [[], ['captain.luck', 'fisher.her', 'told', 'gerald.shoe'], ['angels.first', 'granny.halo', 'ferran.long', 'avia.first'], ['angels.halo'], ['angels.halo', 'granny.halo', 'angels.admit'], ['avia.first', 'avia.second'], ['avia.first', 'avia.second', 'avia.which']]) {
          for (const flags of [[], ['quest', 'bill'], ['bill', 'waltz'], ['fed'], ['troll', 'bill'], ['crossed', 'sent', 'washed', 'hat']] as Flag[][]) {
            for (let turn = 0; turn < 3; turn++) {
              const s = staged(TABLE[talk], 'sun', flags, items);
              Object.assign(s, { talk, asked: [...asked], turn, count: { sliced: turn, rubbed: turn }, excuses: [...EXCUSES], answers: [...EXCUSES], verses: [...VERSES, ...BLUNT] });
              if (talk === 'quim' || talk === 'dolors') s.duel = { excuse: talk === 'dolors' && turn ? 'final' : EXCUSES[turn], right: 0, wrong: 0 };
              if (talk === 'troll') s.duel = { excuse: turn ? 'final' : VERSES[0], right: 0, wrong: 0 };
              if (talk === 'washing') s.duel = { excuse: turn ? 'final' : EXCUSES[0], right: 0, wrong: 0 };
              for (const { id, line } of choices(s)) {
                heard.add(line);
                where = structuredClone(s);
                listen(choose(where, id));
              }
            }
          }
        }
      }
    }
    // Both of the bouts up the hill, won and lost, from wherever they begin.
    for (let turn = 0; turn < 12; turn++) {
      for (const wrong of [false, true]) {
        const bridge = Object.assign(staged('hill', 'sun', ['troll']), { turn, verses: [...VERSES], count: { burn: turn } });
        const sink = Object.assign(staged('house', 'sun', ['sawHouse']), { turn, asked: ['avia.table'], items: [], count: { pudding: turn } });
        for (const [s, who] of [[bridge, 'troll'], [sink, 'avia']] as const) {
          where = s;
          for (let i = 0; i < 9 && (i === 0 || s.talk); i++) {
            const now = s.duel.excuse;
            const right = now === 'final' ? (who === 'troll' ? 'wait' : 'pay') : now!;
            const other = who === 'troll' ? VERSES : EXCUSES;
            const beats = i === 0 ? act(s, 'talk', who) : choose(s, wrong ? (other.find(id => id !== now) as string) : right);
            listen(beats);
            run(s, beats);
          }
        }
      }
    }
    // The first time in the shop, a tomato cut up in it, the last of the memories, and a speech half remembered.
    const once = (s: Story, beats: (s: Story) => Beat[]) => {
      where = s;
      listen(beats(s));
    };
    once(staged('harbour', 'sun', ['gerald']), s => act(s, 'use', 'shop'));
    once(Object.assign(staged('shop', 'sun', []), { talk: 'tomato' }), s => choose(s, 'slice'));
    once(Object.assign(staged('shop', 'sun', []), { talk: 'gerald', asked: NIGHTS.filter(n => n !== 'gerald').map(n => `last.${n}`) }), s => choose(s, 'night'));
    once(Object.assign(staged('square', 'wind', ['bill', 'fed', 'gullGone', 'agreed']), { talk: 'hamish', asked: ['captain.speech'] }), s => choose(s, 'throw'));
    once(Object.assign(staged('square', 'wind', ['bill', 'fed', 'gullGone', 'agreed']), { talk: 'hamish', asked: ['named'] }), s => choose(s, 'throw'));
    once(Object.assign(staged('harbour', 'sun', [], ['bread', 'tomato']), { count: { rubbed: 1 } }), s => combine(s, 'bread', 'tomato'));
    once(Object.assign(staged('house', 'sun', [], ['plate']), { count: { ate: 1 } }), s => handle(s, 'use', 'plate'));
    once(staged('harbour', 'sun', ['quest', 'hat', 'sent'], ['table']), s => act(s, 'use', 'captain', 'table'));
    once(staged('harbour', 'sun', ['quest', 'sawPub', 'shod'], ['boot']), s => act(s, 'use', 'door'));
    once(staged('harbour', 'sun', ['quest', 'sawSquare', 'gerald']), s => act(s, 'use', 'up'));
    for (let seed = 1; seed <= 160; seed++) {
      const s = staged((['harbour', 'pub', 'square'] as const)[seed % 3], (Object.keys(SPITE) as Weather[])[seed % 4], ([['quest', 'sawPub', 'sawSquare', 'fed', 'bill'], ['cowGone', 'quest'], ['quest', 'bill', 'sawPub'], ['quest', 'sawPub']] as Flag[][])[(seed >> 1) % 4], seed % 5 ? [...ITEMS] : seed % 2 ? ['boot', 'tomato', 'bread'] : ['boot', 'button', 'tomato', 'bread']);
      where = s;
      for (let i = 0; i < 4; i++) wander(s, seededRng(seed * 104729 + i), 60, beats => {
        if (s.talk) choices(s).forEach(c => heard.add(c.line));
        listen(beats);
      });
    }
    const spoken = Object.keys(en).filter(k => !/^(ui|verb|spot|hint|fernando)\./.test(k) && !/^item\.\w+$/.test(k));
    expect(spoken.filter(k => !heard.has(k))).toEqual([]);
    expect([...heard].filter(k => !(k in en))).toEqual([]);
    // And whoever speaks has a head in that place for the words to go over.
    for (const [who, places] of speakers) {
      if (who === 'paco' || who === 'fernando' || who === 'title') continue;
      for (const place of places) if (!(place === 'square' && who in RAISED.heads)) expect(HEADS[place][who], `${who} in the ${place}`).toBeDefined();
    }
  }, 180000);
});
