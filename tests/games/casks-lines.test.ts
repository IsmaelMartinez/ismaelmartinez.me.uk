import { describe, it, expect } from 'vitest';
import { leftIn, self } from '../../src/games/casks/me';
import { hint } from '../../src/games/casks/hints';
import { seededRng } from '../../src/games/engine/math';
import { en } from '../../src/games/casks/lines/en';
import { sailAway, serene } from '../../src/games/casks/ferry';
import { HEADS, PLACE_NAMES, RAISED, type Place, type Spot } from '../../src/games/casks/places';
import { QUIPPED } from '../../src/games/casks/quips';
import { TWICE } from '../../src/games/casks/rooms';
import { AGAIN, AGAIN_NOW } from '../../src/games/casks/replies';
import {
  BLUNT, EXCUSES, ITEMS, NIGHTS, SPITE, TALKERS, VERBS, VERSES, act, begin, choices, choose, combine, createStory, handle, run, visible,
  type Beat, type Flag, type Item, type Speaker, type Story, type Talker, type Weather
} from '../../src/games/casks/story';
import { LEFT_OUT, POCKETS, lastNight } from '../../src/games/casks/lastbeach';
import { UPHILL, tuck } from '../../src/games/casks/uphill';
import { PATIENCE, dawdled } from '../../src/games/casks/morning';
import { WITNESSES, breakfast, comeIn, tuesday } from '../../src/games/casks/echoes';
import { SPEECH } from '../../src/games/casks/talk';
import { thread } from '../../src/games/casks/question';
import { goTo, landed } from '../../src/games/casks/ways';
import { EARLY, FOUND, LATE, flat, staged, wander } from './casks-play';

describe('Two Casks: everything there is to say', () => {
  const COUNTED = [...QUIPPED, ...TWICE, 'served.self', 'carme', 'band', 'books', 'gran', 'asks', 'nt.cow', 'friendly', 'rang', 'parps', 'party.captain', 'party.lawyer', ...['sat', 'knock', 'queue', 'church', 'till', 'eggs', 'rules', 'camp', 'pots'].map(what => `aside.${what}`), 'byes', 'dishes', 'war', 'war.more', 'idle.mum', 'idle.captain', 'idle.fisher', 'idle.champion', 'idle.regular', 'idle.ferran', 'refused', 'shown.troll', 'after', 'after.sink', 'offered', 'far', 'telescope', 'look.plate', 'look.night', 'hook', 'book', 'samples', 'sampled', 'trapdoor', 'signpost', 'look.sky', 'look.goat', 'look.still', 'look.flock', 'look.cow', 'look.copper', 'look.soup', 'look.front', 'look.trapdoor', 'look.coats', 'leaving', 'burn', 'goat', 'ferran', 'pudding', 'ate', 'full', 'emptied', 'tomato', 'bread', 'thistle', 'ow', 'pound', 'splash', 'rubbed', 'sliced', 'lawyer', 'trumpet', 'meanwhile', 'lost', 'hid', 'steak', 'got.bread', 'got.tomato', 'got.goodoil', ...['hamish', 'dolors', 'fisher', 'quim', 'granny'].map(who => `party.${who}`), ...[...AGAIN, ...AGAIN_NOW, 'clock', 'ferran', 'dog', 'avia', 'plant', 'basin', 'troll', 'angels'].map(what => `look.${what}`),  ...VERBS.map(v => `no.${v}`), 'no.with'];
  const ASKED = Object.keys(SPITE).map(w => `moan.${w}`);
  /** Everything done so many times, which nobody changes: whatever changes a story is given one of its own first. */
  const TIMES = Array.from({ length: 9 }, (_, turn) => Object.freeze(Object.fromEntries(COUNTED.map(what => [what, turn])))) as Story['count'][];
  /** The news he is bringing, as if everybody had already had what is older than the last of it. */
  const OLD_NEWS = Object.keys(en).filter(k => /^stir\.(bridge|angels|dinner|dishes)\.[a-z]+$/.test(k));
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
    const byTurn = Array.from({ length: 9 }, (_, turn) => ({
      turn, count: Object.freeze({ ...TIMES[turn], moans: [0, 4, 8, 9, 12, 16, 20, 24][turn] }) as Story['count'],
      asked: turn > 2 ? [...ASKED, 'fisher.bite', ...(turn > 5 ? KNOWN : [])] : []
    }));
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
      // That beach has its turn below, in the hands of whoever it belongs to.
      if (place === 'night') continue;
      // Indoors the weather is somebody else's, but for the one place it is let in.
      const weathers = place === 'pub' || place === 'shop' || place === 'house' ? (['fog', 'sun'] as const) : (Object.keys(SPITE) as Weather[]);
      const uphill = UPHILL.includes(place);
      for (const weather of weathers) {
        for (const [flags, items] of uphill ? after : [...before, ...after.slice(0, 3), ...after.slice(-2)]) {
          const every = (turns: readonly number[], then: (s: Story) => Beat[]) => {
            // The first times, and the later ones, when he has done it all before and asked it all.
            for (const turn of turns) {
              const s = Object.assign(staged(place, weather, flags, items), byTurn[turn]);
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
    // The butcher's by itself, at every stage of it, and the four who tell a ham about it.
    const eaten: Flag[] = [...over, 'angels', 'sent', 'sawHouse', 'given', 'washed', 'sawButcher'];
    for (const flags of [eaten, [...eaten, 'packed'], [...eaten, 'packed', 'aired'], [...eaten, 'packed', 'aired', 'vegFed'], [...eaten, 'packed', 'aired', 'vegFed', 'against']] as Flag[][]) {
      for (const weather of Object.keys(SPITE) as Weather[]) {
        for (const items of [[], ['bread', 'tomato', 'rubbed', 'fishy', 'goodoil', 'sandwich', 'button', 'full']] as Item[][]) {
          for (const place of ['butcher', 'square', 'harbour'] as const) {
            const stage = (turn: number) => Object.assign(staged(place, weather, flags, items), { turn, count: TIMES[turn] });
            for (const spot of visible(stage(0))) {
              for (let turn = 0; turn < 4; turn++) {
                for (const verb of VERBS) for (const item of [undefined, ...items]) {
                  if (item && verb !== 'use' && verb !== 'give') continue;
                  where = stage(turn);
                  listen(act(where, verb, spot, item));
                }
              }
            }
          }
        }
      }
    }
    for (let done = 0; done < 4; done++) {
      where = Object.assign(staged('butcher', 'fog', eaten, []), { asked: ['hamish', 'dolors', 'fisher', 'quim'].slice(0, done).map(who => `ham.${who}`) });
      listen(act(where, 'use', 'hams'));
    }
    // The key to it, and the captain with time on her hands.
    where = Object.assign(staged('pub', 'fog', eaten.filter(f => f !== 'sawButcher'), []), { talk: 'regular' });
    choices(where).forEach(c => heard.add(c.line));
    listen(choose(where, 'one'));
    for (const said of [[], ['tide']] as Flag[][]) {
      where = staged('harbour', 'sun', [...eaten, ...said], ['table', 'tenner']);
      listen(act(where, 'talk', 'captain'));
    }
    where = staged('pub', 'fog', ['quest'], ['boot']);
    where.answers = [...EXCUSES];
    for (const go of [() => act(where, 'talk', 'dolors'), ...Array.from({ length: 4 }, () => () => choose(where, flat(where)))]) {
      const beats = go();
      listen(beats);
      run(where, beats);
    }
    // And every conversation there is, whatever he has with him and whatever he has heard before.
    const TABLE: Record<Talker, Place> = { weather: 'harbour', bill: 'pub', steeple: 'square', wave: 'deck', captain: 'harbour', fisher: 'harbour', mum: 'harbour', message: 'harbour', leaving: 'harbour', hamish: 'square', nuria: 'square', quim: 'pub', dolors: 'pub', tomato: 'pub', regular: 'pub', champion: 'pub', donkey: 'pub', granny: 'pub', gerald: 'shop', form1: 'shop', form2: 'shop', form3: 'shop', troll: 'hill', ramon: 'hill', angels: 'still', ferran: 'house', avia: 'house', washing: 'house', sure1: 'house', sure2: 'house', sure3: 'house', hook1: 'butcher', hook2: 'butcher', hook3: 'butcher', hook4: 'butcher', steak: 'butcher', others: 'butcher', lead: 'night', lid: 'night', notes: 'pub' };
    for (const talk of TALKERS) {
      for (const items of [['boot'], [...ITEMS], FOUND, ITEMS.filter(i => i !== 'boot' && i !== 'list')] as Item[][]) {
        for (const asked of [[], ['captain.luck', 'fisher.her', 'told', 'gerald.shoe'], ['angels.first', 'granny.halo', 'ferran.long', 'avia.first'], ['angels.halo'], ['angels.halo', 'granny.halo', 'angels.admit'], ['avia.first', 'avia.second'], ['avia.first', 'avia.second', 'avia.which'], ['pend.tea', 'fisher.ninety', 'war.dog', 'ferran.long', 'choir', 'step']]) {
          for (const flags of [[], ['quest', 'bill'], ['bill', 'waltz'], ['fed'], ['troll', 'bill'], ['crossed', 'sent', 'washed', 'hat'], ['crossed', 'against'], ['troll', 'crossed', 'hat', 'shod', 'courted', 'weekend', 'paid', 'danced', 'scarf']] as Flag[][]) {
            for (let turn = 0; turn < 3; turn++) {
              const s = staged(TABLE[talk], 'sun', flags, items);
              Object.assign(s, { talk, asked: [...asked], turn, count: { sliced: turn, rubbed: turn }, excuses: [...EXCUSES], answers: [...EXCUSES], verses: talk === 'troll' || talk === 'ramon' || turn > 1 ? [...VERSES, ...BLUNT] : [] });
              if (talk === 'quim') s.answers = EXCUSES.slice(0, turn * 2);
              if (talk === 'dolors') s.duel = { excuse: turn ? 'final' : EXCUSES[turn], right: 0, wrong: 0 };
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
    const once = (s: Story, beats: (s: Story) => Beat[]) => {
      where = s;
      listen(beats(s));
    };
    // What comes back: which war it was, a name on a sign, a form for everything, and Tuesday.
    const eight = WITNESSES.map(who => `${who}.war`);
    for (const who of WITNESSES) {
      const s = Object.assign(staged(TABLE[who], 'sun', ['quest', 'bill', 'gerald'], []), { talk: who, asked: ['avia.war', ...eight.filter(w => w !== `${who}.war`)] });
      choices(s).forEach(c => heard.add(c.line));
      once(s, x => choose(x, 'war'));
    }
    once(Object.assign(staged('house', 'sun', LATE), { asked: eight }), s => act(s, 'talk', 'avia'));
    once(Object.assign(staged('hill', 'sun', ['troll', 'crossed']), { count: { rosette: 1 } }), s => act(s, 'talk', 'troll'));
    once(Object.assign(staged('hill', 'sun', ['troll', 'crossed']), { asked: ['troll.named'] }), s => act(s, 'look', 'bridge'));
    once(Object.assign(staged('harbour', 'sun', LATE), { asked: SPEECH.map(who => `${who}.speech`) }), () => goTo(Object.assign(staged('harbour', 'sun', LATE), { asked: [...SPEECH.map(who => `${who}.speech`), ...Object.keys(en).filter(k => k.startsWith('news.'))] }), 'pub'));
    // What the two angels have between them, what the top of the tower is asking for now, and whoever bides their time in the pub.
    for (const [place, talk, ids] of [['still', 'angels', ['wings', 'sock', 'egg']], ['square', 'nuria', ['claim', 'claim2', 'claim3']]] as [Place, Talker, string[]][]) {
      const s = Object.assign(staged(place, 'sun', LATE), { talk }) as Story;
      for (const id of ids) once(s, x => { choices(x).forEach(c => heard.add(c.line)); const beats = choose(x, id); run(x, beats); return beats; });
    }
    for (const [spot, other] of [['quim', 'champion'], ['dolors', 'regular']] as [Spot, string][]) once(Object.assign(staged('pub', 'sun', LATE), { asked: [`${other}.insult`] }), s => act(s, 'talk', spot));
    // What is no longer so is not said, and has something else in its place.
    for (let n = 0; n < 5; n++) once(Object.assign(staged('harbour', 'sun', LATE), { talk: 'captain', count: { 'byes.captain': n } }), s => choose(s, 'bye'));
    once(Object.assign(staged('still', 'rain', LATE), { talk: 'angels' }), s => choose(s, 'bye'));
    for (const snored of [0, 1]) once(Object.assign(staged('still', 'rain', ['crossed']), { count: { snored } }), s => act(s, 'talk', 'angels'));
    for (const n of [0, 1]) once(Object.assign(staged('house', 'sun', LATE), { count: { 'plate.plant': n } }), s => act(s, 'give', 'plant', 'plate'));
    once(staged('harbour', 'sun', LATE, ['full']), s => thread(s, 31 * 24 * 3600_000));
    for (const asked of [[], ['hint.hook', 'hint.hook2']] as string[][]) for (const told of [2, 4]) once(Object.assign(staged('square', 'sun', ['cowGone', 'quest', 'bill', 'hat', 'down', 'troll', 'crossed', 'sawHill', 'sawStill'], ['full', 'empty']), { asked: [...asked], count: { 'hint.hook2': told } }), hint);
    const counter = staged('shop', 'sun', ['gerald', 'sawShop']);
    for (let i = 0; i < 3; i++) for (const spot of ['father', 'calendar', 'shopdoor', 'sofa', 'drawers', 'till', 'shelf'] as const) once(counter, s => { const beats = act(s, 'moan', spot); run(s, beats); return beats; });
    for (const flags of [['quest'], ['quest', 'bill'], ['quest', 'bill', 'hat'], ['quest', 'bill', 'hat', 'washed'], ['quest', 'hat', 'washed', 'against', 'crossed', 'bill']] as Flag[][]) for (const todo of [0, 1, 2]) {
      once(Object.assign(staged('harbour', 'sun', flags), { talk: 'captain', count: { todo } }) as Story, s => choose(s, 'todo'));
    }
    const back = (place: Place, items: Item[] = []) => Object.assign(staged(place, 'sun', LATE, items), { count: { ended: 1 } });
    once(staged('harbour', 'sun', LATE), () => breakfast());
    once(back('square'), () => tuesday());
    once(back('butcher'), () => comeIn());
    once(back('square', ['list']), s => act(s, 'use', 'hamish', 'list'));
    once(back('harbour'), s => act(s, 'look', 'bollard'));
    for (const spot of ['hamish', 'dolors'] as const) for (const verb of ['look', 'talk'] as const) once(back('butcher'), s => act(s, verb, spot));
    for (const item of [undefined, 'bread', 'fishy', 'rubbed'] as const) once(back('butcher', item && [item]), s => act(s, item ? 'give' : 'talk', 'carme', item));
    for (const [verb, spot, turn] of [['talk', 'carme', 0], ['talk', 'carme', 1], ['look', 'slate', 0]] as const) once(Object.assign(back('butcher'), { asked: ['week.fed'], turn }), s => act(s, verb, spot));
    for (const asked of [[], ['captain.war'], eight]) {
      const asks = Object.assign(back('harbour', ['table']), { asked: [...asked] });
      for (let n = 0; n < 60; n++) once(asks, s => { const beats = hint(s); run(s, beats); return beats; });
    }
    // Every answer to everything the troll sings, the first time and the next, for his toll and for fun.
    const plain: string[] = [...VERSES, ...BLUNT];
    // And whoever says the same wrong thing at the end of a bout twice, or the one that nobody minds hearing.
    for (const n of [0, 1, 2]) {
      const last = (place: Place, talk: Talker, excuse: string) => Object.assign(staged(place, 'sun', ['quest', 'troll']), { talk, verses: plain, answers: [...EXCUSES], count: { cold: n, hasty: n, weary: n }, duel: { excuse, right: 3, wrong: 0, song: [] } }) as Story;
      once(last('pub', 'dolors', 'final'), s => choose(s, 'wallet'));
      once(last('hill', 'troll', 'final'), s => choose(s, 'sorry'));
      once(last('hill', 'troll', 'park'), s => choose(s, 'tired'));
    }
    for (const crossed of [false, true]) {
      for (const now of plain) {
        for (const id of [...plain, 'sorry', 'enough']) {
          for (let n = 0; n < 7; n++) {
            const heardIt = n ? [`tro.miss.${now}.${id}`, ...(n > 1 ? [`tro.miss.any.${id}`] : [])] : [];
            const s = Object.assign(staged('hill', 'sun', ['troll', ...(crossed ? (['crossed'] as const) : [])]), {
              talk: 'troll', verses: plain.filter(v => v === now || v === id), asked: heardIt, count: { missed: n % 5, burn: n % 4 },
              duel: { excuse: now, right: crossed ? n * 2 : n % 4, wrong: n > 1 && n < 6 ? 2 : n % 2, song: n % 2 ? [] : ['undone', 'coat'] }
            }) as Story;
            if (!choices(s).some(c => c.id === id)) continue;
            where = structuredClone(s);
            listen(choose(where, id));
          }
        }
      }
    }
    for (let books = 0; books < 4; books++) once(Object.assign(staged('hill', 'sun', ['troll']), { verses: ['chair'], count: { goat: 2, books } }), s => act(s, 'talk', 'goat'));
    // Ramon with nothing else to talk about, the goat, and whoever lent him something and wants to know how it went.
    for (let turn = 0; turn < 3; turn++) {
      for (const verses of [[], plain]) {
        for (const flags of [['troll'], ['troll', 'crossed'], ['troll', 'crossed', 'scarf']] as Flag[][]) {
          const up = () => Object.assign(staged('hill', 'sun', flags), { turn, verses, asked: ['sign', 'goat', 'call', 'job'].map(id => `ramon.${id}`), count: { goat: turn, friendly: turn } });
          for (const who of ['troll', 'goat'] as const) once(up(), s => act(s, 'talk', who));
          if (flags.length > 1) once(Object.assign(up(), { talk: 'ramon' }), s => (choices(s).forEach(c => heard.add(c.line)), choose(s, 'bout')));
        }
      }
    }
    // And with something to talk about, after a bout or two.
    for (const friendly of [1, 2]) once(Object.assign(staged('hill', 'sun', ['troll', 'crossed']), { count: { friendly } }), s => act(s, 'talk', 'troll'));
    for (const place of ['harbour', 'pub', 'square', 'shop'] as const) {
      const lent = staged(place, 'sun', ['quest', 'bill', 'troll', 'crossed'], ['boot']);
      lent.verses = plain;
      for (const v of plain) lent.count[`used.${v}`] = 1;
      for (let i = 0; i < 8; i++) for (const spot of visible(lent)) {
        const beats = act(lent, 'talk', spot);
        where = lent;
        listen(beats);
        run(lent, beats);
        lent.talk = null;
        lent.place = place;
      }
    }
    // Something nobody has told him the answer to, the last of a song that ran out, and somebody calling from the foot of the tower.
    for (const now of plain) for (let n = 0; n < 3; n++) for (const song of [[], ['coat']]) {
      once(Object.assign(staged('hill', 'sun', ['troll']), { talk: 'troll', count: { free: n }, duel: { excuse: now, right: 0, wrong: 0, song } }) as Story, s => choose(s, 'sorry'));
    }
    once(staged('hill', 'sun', ['troll'], ['receipt']), s => act(s, 'use', 'lane'));
    // And whoever has the last of the plain ones, for somebody who asks twice.
    for (const last of BLUNT) {
      const packed = Object.assign(staged('harbour', 'sun', ['cowGone', 'quest', 'bill', 'dominoes', 'fed', 'gullGone', 'agreed', 'hat', 'pancetta', ...over, 'scarf', 'sent', 'sawHouse', 'given', 'washed', 'against'], ['table', 'tenner', 'receipt', 'boot']), { verses: plain.filter(v => v !== last) });
      for (let n = 0; n < 60; n++) once(packed, s => { const beats = hint(s); run(s, beats); return beats; });
    }
    // What he has written down, a little of it and all of it, and what is cut in the bridge.
    for (const verses of [['coat'], plain]) once(Object.assign(staged('pub', 'sun', [], ['receipt']), { verses }), s => handle(s, 'look', 'receipt'));
    for (const read of [0, 1]) once(Object.assign(staged('hill', 'sun', ['troll', 'crossed']), { count: { carved: 1, read } }), s => act(s, 'look', 'bridge'));
    // Bout after bout for the fun of it, as the news from down the hill comes in, won, half won and lost.
    for (const right of [4, 2, 0]) {
      const pal = Object.assign(staged('hill', 'sun', ['troll', 'crossed']), { verses: [...plain] }) as Story;
      const since: Flag[] = ['scarf', 'sawHouse', 'washed', 'against'];
      for (let n = 0; n < 24; n++) {
        if (n % 4 === 3 && since.length) pal.flags[since.shift()!] = true;
        pal.talk = 'ramon';
        for (let i = 0; i < 6 && pal.talk; i++) {
          const beats = choose(pal, i === 0 ? 'bout' : i <= right ? pal.duel.excuse! : 'sorry');
          where = pal;
          listen(beats);
          run(pal, beats);
        }
        expect(pal.talk).toBeNull();
      }
    }
    // And all of Quim's lessons, over and over.
    for (let turn = 0; turn < 12; turn++) {
      const taught = Object.assign(staged('pub', 'sun', ['quest']), { turn, excuses: ['wallet', 'last'], answers: [], count: { lost: turn } }) as Story;
      for (let i = 0; i < 9 && taught.answers.length < EXCUSES.length; i++) {
        const beats = taught.talk ? choose(taught, choices(taught)[0].id) : act(taught, 'talk', 'quim');
        where = taught;
        listen(beats);
        run(taught, beats);
      }
    }
    once(Object.assign(staged('harbour', 'sun', [...over, 'scarf'], ['table', 'tenner']), { talk: 'leaving', count: { 'used.door': 1 } }), s => choose(s, 'all'));
    once(staged('deck', 'sun', []), s => serene(s, 'sail.pause'));
    // And every excuse to every excuse, over the bar and over the sink.
    for (const [who, place] of [['dolors', 'pub'], ['washing', 'house']] as const) {
      for (const now of [...EXCUSES, 'final'] as const) {
        for (const id of [...EXCUSES, 'pay', 'um', 'how']) {
          for (let n = 0; n < 4; n++) {
            for (const wrong of [0, 1]) {
              const s = Object.assign(staged(place, 'sun', place === 'pub' ? ['quest'] : ['sawHouse']), {
                talk: who, answers: [...EXCUSES], asked: ['avia.table', ...(n > 1 ? Object.keys(en).filter(k => /^(dol|scr)\.miss\./.test(k)) : [])], count: { lost: n, pudding: n, early: n }, turn: n,
                duel: { excuse: now, right: now === 'final' ? 3 : 0, wrong }
              }) as Story;
              if (!choices(s).some(c => c.id === id)) continue;
              choices(s).forEach(c => heard.add(c.line));
              where = structuredClone(s);
              listen(choose(where, id));
            }
          }
        }
      }
    }
    // The captain, whatever he is leaving undone and however often he has left, and all of them on the quay.
    for (const flags of [[], ['paid', 'gerald'], ['gerald', 'washed', 'against', 'halo', 'courted', 'danced', 'waltz', 'band', 'scarf', 'shod', 'paid', 'kissed'], ['gerald', 'washed', 'against', 'waltz']] as Flag[][]) {
      for (let n = 0; n < 4; n++) {
        const quay = (items: Item[] = ['table', 'tenner', 'ticket']) => Object.assign(staged('harbour', 'sun', ['quest', 'hat', 'crossed', ...flags], items), { count: { ended: n, leaving: n, lawyer: n, 'used.coat': n } });
        once(Object.assign(quay(['ticket']), { asked: ['ticket'] }), s => act(s, 'use', 'ferry'));
        once(quay(), s => act(s, 'talk', 'captain'));
        once(quay(), s => act(s, 'use', 'ferry', 'ticket'));
        once(quay(), s => act(s, 'use', 'ferry'));
        const s = Object.assign(quay(), { talk: 'leaving' as const });
        for (const { id, line } of choices(s)) {
          heard.add(line);
          once(structuredClone(s), at => choose(at, id));
        }
      }
    }
    // In the house: the war about everything twice over, the light on a cauliflower, and what she says when Ferran is out of the room.
    for (const told of [[], ['ferran.tell']]) {
      const s = Object.assign(staged('house', 'sun', ['sawHouse', 'sent'], ['plate', 'cloth']), { asked: [...told] }) as Story;
      const go = (beats: Beat[]) => {
        where = s;
        listen(beats);
        run(s, beats);
      };
      for (let i = 0; i < 3; i++) {
        for (const spot of visible(s)) go(act(s, 'moan', spot));
        for (const item of s.items) go(handle(s, 'moan', item));
        go(handle(s, 'look', 'plate'));
      }
      once(Object.assign(structuredClone(s), { talk: 'ferran' }), at => choose(at, 'war'));
    }
    for (let n = 0; n < 4; n++) for (const asked of [[], ['hums'], ['hums', 'hums.law']]) {
      for (const verb of ['talk', 'use', 'look'] as const) for (const spot of ['avia', 'basin', 'ferran'] as const) once(Object.assign(staged('house', 'sun', ['sawHouse', 'washed'], []), { asked: [...asked], count: { after: n }, turn: n }), s => act(s, verb, spot));
    }
    once(Object.assign(staged('square', 'sun', ['quest', 'hat'], []), { count: { signpost: 1 } }), s => act(s, 'use', 'down'));
    once(staged('house', 'sun', ['crossed', 'sent'], []), s => act(s, 'use', 'front'));
    once(staged('still', 'sun', ['crossed', 'sent', 'angels'], []), s => act(s, 'use', 'yard'));
    once(staged('harbour', 'sun', ['quest', 'sawSquare', 'gerald'], []), s => act(s, 'use', 'up'));
    // Fish, held up to a roof and to two sleepers.
    for (const spot of ['hook', 'angels'] as const) once(staged('still', 'sun', ['crossed'], ['tin']), s => act(s, 'use', spot, 'tin'));
    // The first time in the shop, a tomato cut up in it, the last of the memories, and a speech half remembered.
    once(staged('harbour', 'sun', ['gerald']), s => act(s, 'use', 'shop'));
    once(Object.assign(staged('shop', 'sun', []), { talk: 'tomato' }), s => choose(s, 'slice'));
    once(Object.assign(staged('butcher', 'sun', [...eaten, 'packed', 'aired']), { talk: 'tomato' }), s => choose(s, 'slice'));
    once(Object.assign(staged('butcher', 'sun', [...eaten, 'packed', 'aired']), { talk: 'others', asked: ['told.veg'] }), s => choose(s, 'all'));
    once(staged('beach', 'sun', ['cowGone'], ['empty', 'full', 'towel']), s => act(s, 'use', 'path'));
    once(Object.assign(staged('harbour', 'sun', ['quest', 'hat', 'crossed', 'gerald', 'washed', 'against', 'halo', 'courted', 'danced', 'weekend', 'served', 'shod'], ['table', 'tenner']), { talk: 'leaving' }), s => choose(s, 'all'));
    once(Object.assign(staged('shop', 'sun', []), { talk: 'gerald', asked: NIGHTS.filter(n => n !== 'gerald').map(n => `last.${n}`) }), s => choose(s, 'night'));
    once(Object.assign(staged('square', 'wind', ['bill', 'fed', 'gullGone', 'agreed']), { talk: 'hamish', asked: ['captain.speech'] }), s => choose(s, 'throw'));
    once(Object.assign(staged('square', 'wind', ['bill', 'fed', 'gullGone', 'agreed']), { talk: 'hamish', asked: ['named'] }), s => choose(s, 'throw'));
    once(Object.assign(staged('harbour', 'sun', [], ['bread', 'tomato']), { count: { rubbed: 1 } }), s => combine(s, 'bread', 'tomato'));
    once(Object.assign(staged('house', 'sun', [], ['plate']), { count: { ate: 1 } }), s => handle(s, 'use', 'plate'));
    once(staged('harbour', 'sun', ['quest', 'hat', 'sent'], ['table']), s => act(s, 'use', 'captain', 'table'));
    once(staged('harbour', 'sun', ['quest', 'sawPub', 'shod'], ['boot']), s => act(s, 'use', 'door'));
    once(staged('harbour', 'sun', ['quest', 'sawSquare', 'gerald'], []), s => act(s, 'use', 'up'));
    // What everybody makes of each thing he has been up to, and everything he can tell his mother.
    const DONE: readonly (readonly [Flag[], Item[], string[]])[] = [
      [['crossed'], [], []], [['crossed', 'sent'], [], []], [['crossed', 'given'], [], []], [['crossed', 'washed'], [], []], [['crossed', 'washed', 'given'], ['table'], OLD_NEWS]
    ];
    for (const [flags, items, asked] of DONE) {
      for (const [place, spots] of [['pub', ['dolors', 'quim', 'granny', 'lawyer', 'donkey', 'cat', 'tenant']], ['square', ['nuria', 'hamish', 'band', 'tower']], ['harbour', ['captain', 'fisher', 'bollard']], ['shop', ['gerald']]] as [Place, Spot[]][]) {
        for (const spot of spots) once(Object.assign(staged(place, 'sun', ['cowGone', 'quest', 'bill', 'fed', 'gerald', 'shod', 'hat', ...flags], items), { asked: [...asked] }), s => act(s, 'talk', spot));
      }
    }
    for (const [flags, items, asked] of [
      [['sawHouse', 'sent', 'crossed', 'shod'], ['boot'], ['mum.boot', 'avia.table']], [['staying', 'hat', 'shod'], ['boot'], ['captain.home', 'wreck', 'mum.bye4', 'mum.bye5']], [['sawHouse', 'given', 'washed'], ['table'], []],
      [['crossed'], [], []], [['sawHouse', 'crossed'], [], []], [['fed'], [], []]
    ] as [Flag[], Item[], string[]][]) {
      for (const [talk, place] of [['mum', 'harbour'], ['captain', 'harbour'], ['fisher', 'harbour'], ['nuria', 'square']] as [Talker, Place][]) {
        const s = Object.assign(staged(place, 'sun', ['cowGone', 'quest', ...flags], items), { talk, asked });
        for (const { id, line } of choices(s)) {
          heard.add(line);
          once(structuredClone(s), at => choose(at, id));
        }
      }
    }
    for (const [place, flags, count] of [['harbour', ['quest'], 0], ['harbour', ['quest'], 1], ['shop', [], 5]] as [Place, Flag[], number][]) {
      once(Object.assign(staged(place, 'sun', ['cowGone', ...flags], []), { count: { 'aside.queue': count, 'aside.till': count } }), s => act(s, 'use', place === 'shop' ? 'till' : 'booth'));
    }
    once(staged('still', 'sun', ['quest', 'hat', 'sawHill', 'troll', 'crossed', 'sawStill', 'angels', 'sent'], ['pancetta']), s => act(s, 'use', 'yard'));
    once(staged('beach', 'sun', ['cowGone', 'quest', 'crossed'], ['list']), s => act(s, 'look', 'crab'));
    once(Object.assign(staged('harbour', 'sun', ['cowGone', 'quest', 'bill', 'meanwhile'], []), { place: 'pub', asked: ['captain.home', 'fisher.bite'] }), s => act(s, 'use', 'out'));
    for (let seed = 1; seed <= 160; seed++) {
      const s = staged((['harbour', 'pub', 'square'] as const)[seed % 3], (Object.keys(SPITE) as Weather[])[seed % 4], ([['quest', 'sawPub', 'sawSquare', 'fed', 'bill'], ['cowGone', 'quest'], ['quest', 'bill', 'sawPub'], ['quest', 'sawPub']] as Flag[][])[(seed >> 1) % 4], seed % 5 ? [...ITEMS] : seed % 2 ? ['boot', 'tomato', 'bread'] : ['boot', 'button', 'tomato', 'bread']);
      where = s;
      for (let i = 0; i < 4; i++) wander(s, seededRng(seed * 104729 + i), 60, beats => {
        if (s.talk) choices(s).forEach(c => heard.add(c.line));
        listen(beats);
      });
    }
    // The weather begged for, and shouted at, by somebody who has had it all before.
    for (const place of ['harbour', 'butcher'] as const) for (const weather of Object.keys(SPITE) as Weather[]) for (let turn = 0; turn < 8; turn++) {
      const s = Object.assign(staged(place, weather, ['cowGone'], []), { talk: 'weather', asked: [...ASKED, ...(turn < 4 ? [] : Object.keys(SPITE).map(w => `turned.${w}`))], count: { moans: [4, 8, 9, 12, 13, 16, 20, 24][turn], ...Object.fromEntries(Object.keys(SPITE).map(w => [`order.${w}`, turn])) } }) as Story;
      for (const { id, line } of choices(s)) {
        heard.add(line);
        once(structuredClone(s), at => choose(at, id));
      }
      once(Object.assign(structuredClone(s), { talk: null, count: { ...s.count, order: turn } }), at => act(at, 'moan', 'sky'));
    }
    // Up the hill by air, as often as he likes, and the bridge once everything beyond it has had its own word.
    for (const n of [0, 1, 2]) once(Object.assign(staged('square', 'sun', ['quest', 'hat', 'troll', 'crossed'], []), { talk: 'hamish', count: { flown: n, caught: n } }), s => choose(s, 'hill'));
    for (const n of [0, 1, 2]) once(Object.assign(staged('hill', 'sun', ['troll'], []), { asked: ['far.still'], count: { far: n } }), s => act(s, 'use', 'still'));
    once(Object.assign(staged('harbour', 'sun', [], ['bread', 'tomato']), { talk: 'tomato', count: { spare: 1 } }), s => choose(s, 'slice'));
    once(Object.assign(createStory(), { count: { dawdles: PATIENCE, grumbles: 1 } }), s => dawdled(s, act(s, 'look', 'sea')));
    // And whoever wakes up and does not complain.
    once(Object.assign(createStory(), { count: { dawdles: PATIENCE } }), s => dawdled(s, act(s, 'look', 'sea')));
    // And the night before, from the first tin to the last guest.
    const night: Flag[] = ['cowGone', 'quest', 'crossed', 'washed', 'lastNight'];
    const seen: Flag[] = [...night, 'laid', 'tucked', 'guarded', 'thrown', 'bottled', 'waltzed', 'lidded'];
    for (const [flags, items, asked] of [
      [night, [...POCKETS], []], [[...night, 'laid'], ['tin', 'message'], []], [[...night, 'laid', 'tucked', 'thrown'], ['message', 'paint'], ['nt.grip']],
      ...LEFT_OUT.map(f => [seen.filter(g => g !== f), ['message', 'paint'], ['nt.grip']] as const), [seen, ['button', 'receipt'], []], [[...seen, 'blanket'], ['button', 'receipt'], []]
    ] as unknown as [Flag[], Item[], string[]][]) {
      for (let turn = 0; turn < 4; turn++) {
        const stage = () => Object.assign(staged('night', 'sun', flags, items), { asked: [...asked], turn, pockets: [], count: Object.fromEntries(['nt.tin', 'nt.tins', 'nt.sea', 'nt.with', 'nt.fond', 'nt.sky', 'nt.keep', 'nt.tries', 'nt.count', 'nt.cow', ...VERBS.map(v => `nt.no.${v}`)].map(what => [what, turn])) });
        for (const spot of visible(stage())) {
          for (const verb of VERBS) once(stage(), s => act(s, verb, spot));
          for (const item of items) once(stage(), s => act(s, 'give', spot, item));
        }
        for (const item of items) {
          for (const verb of VERBS) once(stage(), s => handle(s, verb, item));
          for (const two of items) once(stage(), s => combine(s, item, two));
        }
      }
    }
    once(staged('house', 'sun', ['cowGone', 'quest', 'crossed'], ['boot']), s => lastNight(s));
    for (const place of ['beach', 'pub'] as const) once(Object.assign(staged('harbour', 'sun', ['cowGone', 'quest', 'bill', 'sawPub', 'sawSquare', 'slept'], ['boot']), { asked: OLD_NEWS }), s => act(s, 'use', place === 'pub' ? 'door' : 'back'));
    // The weekend, from the number on a boat to a coat on a hook, with everything there is to hold out to a crab.
    const [toldOf, tea]: [string[], Flag[]] = [['captain.home', 'wreck', 'captain.case'], ['cowGone', 'quest', 'invited', 'courted']];
    const stages: [Flag[], Item[], string[]][] = [
      [tea, [], ['captain.home']], [tea, [], []], [tea, [], ['captain.home', 'wreck']], [tea, ['full', 'towel'], toldOf], [[...tea, 'dug'], ['oil', 'goodoil', 'towel'], toldOf], [[...tea, 'dug'], ['oil'], [...toldOf, 'hinge']],
      [[...tea, 'dug'], ['four'], [...toldOf, 'hinge']], [[...tea, 'dug', 'sawWreck'], [...ITEMS].filter(i => i !== 'case' && i !== 'four'), toldOf], [[...tea, 'dug', 'sawWreck'], ['case', 'pound', 'tomato'], [...toldOf, 'tipped']],
      [[...tea, 'dug', 'sawWreck', 'weekend'], ['pound'], [...toldOf, 'tipped']], [[...tea, 'dug', 'sawWreck', 'weekend'], [], [...toldOf, 'tipped', 'coat', 'crab.cousin', 'chair.back']]
    ];
    for (const [flags, items, asked] of stages) {
      for (const place of ['wreck', 'beach', 'harbour'] as const) {
        if (place === 'wreck' && !flags.includes('sawWreck')) continue;
        for (const weather of Object.keys(SPITE) as Weather[]) {
          for (let turn = 0; turn < 4; turn++) {
            const stage = () => Object.assign(staged(place, weather, flags, items), { asked: [...asked], turn, count: { ...TIMES[turn], service: turn } });
            for (const spot of visible(stage())) {
              for (const verb of VERBS) once(stage(), s => act(s, verb, spot));
              if (turn < 2) for (const item of items) once(stage(), s => act(s, 'give', spot, item));
            }
            for (const item of items) for (const verb of VERBS) once(stage(), s => handle(s, verb, item));
          }
          if (place !== 'harbour') continue;
          for (const talk of ['captain', 'fisher', 'leaving'] as const) {
            const s = Object.assign(staged(place, weather, flags, items), { asked: [...asked], talk });
            for (const { id, line } of choices(s)) {
              heard.add(line);
              once(structuredClone(s), at => choose(at, id));
            }
          }
        }
      }
    }
    once(Object.assign(staged('harbour', 'wind', [...tea], []), { asked: [...toldOf] }), s => act(s, 'use', 'back'));
    once(staged('harbour', 'sun', ['quest', 'cowGone', 'sawPub', 'against'], ['boot']), s => act(s, 'use', 'door'));
    for (const place of ['pub', 'square'] as const) once(Object.assign(staged('harbour', 'sun', ['weekend', 'quest', 'cowGone', 'sawPub', 'sawSquare'], ['boot']), { asked: OLD_NEWS }), s => act(s, 'use', place === 'pub' ? 'door' : 'up'));
    // What everybody has to say to a man who has been seen off already, or has come down that hill without his hat and with his nose open.
    for (const [place, by, spot] of [['square', 'harbour', 'up'], ['pub', 'harbour', 'door'], ['shop', 'harbour', 'shop'], ['house', 'hill', 'gate'], ['hill', 'house', 'front'], ['square', 'harbour', 'up']] as [Place, Place, Spot][]) {
      const s = Object.assign(staged(by, 'sun', [...over, 'sent', 'gerald', 'sawShop', 'sawHouse', 'pegged', 'washed'], ['boot']), { count: { ended: place === 'hill' ? 0 : 1 } });
      for (let i = 0; i < 4; i++) {
        once(s, at => act(at, 'use', spot));
        run(s, act(s, 'use', spot));
        s.place = by;
      }
    }
    // Thrown about for nothing but the speed of it, and three of each thing that has worn out.
    for (const where_ of ['harbour', 'beach', 'hill']) for (let hup = 0; hup < 3; hup++) once(Object.assign(staged('square', 'sun', over, ['boot']), { talk: 'hamish', count: { hup } }), s => (choices(s).forEach(c => heard.add(c.line)), choose(s, where_)));
    for (let n = 9; n < 22; n++) {
      const worn = () => Object.assign(staged('beach', 'sun', ['cowGone', 'quest', 'sawPub'], ['full', 'empty', 'boot', 'button']), { count: Object.fromEntries(['take', 'use', 'give', 'talk', 'moan', 'with'].map(v => [`no.${v}`, n]).concat(QUIPPED.map(what => [what, 1]))) });
      for (const spot of visible(worn())) for (const verb of VERBS) once(worn(), s => act(s, verb, spot));
      once(worn(), s => combine(s, 'boot', 'button'));
      once(worn(), s => handle(s, 'moan', 'button'));
    }
    for (let lid = 0; lid < 16; lid++) for (const place of ['beach', 'hill'] as const) once(Object.assign(staged(place, 'sun', []), { count: { lid } }), s => handle(s, 'use', 'full'));
    for (const items of [['tenner', 'list'], ['pound', 'list'], ['list']] as Item[][]) once(staged('pub', 'sun', ['quest', 'bill'], items), s => handle(s, 'look', 'list'));
    once(Object.assign(staged('pub', 'sun', ['quest'], ['list']), { asked: ['hamish.night'] }), s => handle(s, 'look', 'list'));
    once(staged('pub', 'sun', ['quest', 'bill'], ['tenner']), s => act(s, 'give', 'dolors', 'tenner'));
    for (const item of ['boot', 'tin'] as const) once(staged('beach', 'sun', ['cowGone'], [item]), s => act(s, 'give', 'crab', item));
    once(Object.assign(staged('house', 'sun', ['sawHouse'], []), { asked: ['avia.table'] }), s => act(s, 'use', 'basin'));
    // Both of them with all of it said, told of the tea in the rain, and a choir that has been in before.
    for (const spot of ['captain', 'fisher'] as const) once(Object.assign(staged('harbour', 'sun', ['quest', 'courted', 'weekend'], ['boot']), { asked: KNOWN }), s => act(s, 'talk', spot));
    once(Object.assign(staged('harbour', 'rain', ['quest'], ['boot']), { talk: 'fisher', asked: ['told'] }), s => choose(s, 'tea'));
    once(Object.assign(staged('house', 'sun', ['sawHouse'], ['plate', 'pancetta']), { count: { offered: 1 }, asked: ['choir'] }), s => act(s, 'give', 'dog', 'pancetta'));
    // A glass of water, from a slip of paper to a man on a quay with a tea towel, and four lions.
    const uphillToo: Flag[] = [...over, 'sawStill', 'angels', 'sent'];
    for (const [flags, items, asked] of [
      [uphillToo, [], ['sink.won']], [uphillToo, [], ['sink.won', 'water']], [uphillToo, [], ['sink.won', 'water', 'water.wash']], [over, [], ['water']],
      [uphillToo, ['glass'], ['water']], [uphillToo, ['glass'], ['water', 'filled']], [uphillToo, ['water'], ['water']], [[...uphillToo, 'served'], [], ['water', 'news.lions']]
    ] as [Flag[], Item[], string[]][]) {
      for (const place of ['pub', 'still', 'harbour', 'square', 'hill', 'house'] as const) for (const weather of Object.keys(SPITE) as Weather[]) for (let n = 0; n < 3; n++) {
        const stage = () => Object.assign(staged(place, weather, flags, [...items, 'boot']), { asked: [...asked], count: { dishes: 6, sips: n, after: n } });
        for (const spot of visible(stage())) {
          for (const verb of VERBS) once(stage(), s => act(s, verb, spot));
          for (const item of items) once(stage(), s => act(s, 'give', spot, item));
        }
        for (const item of items) for (const verb of VERBS) once(stage(), s => handle(s, verb, item));
        if (n < 2) once(stage(), s => { for (let i = 0; i < n; i++) run(s, hint(s)); return hint(s); });
        for (const talk of ['angels', 'mum', 'leaving'] as const) for (const { id, line } of n || weather !== 'sun' || place !== (talk === 'angels' ? 'still' : 'harbour') ? [] : choices(Object.assign(stage(), { talk }))) {
          heard.add(line);
          once(Object.assign(stage(), { talk }), s => choose(s, id));
        }
      }
    }
    for (const [place, spot] of [['pub', 'door'], ['square', 'up']] as const) once(Object.assign(staged('harbour', 'sun', [...uphillToo, 'served'], ['boot']), { asked: [`news.${place}`, ...OLD_NEWS] }), s => act(s, 'use', spot));
    once(staged('beach', 'sun', [...uphillToo, 'served'], ['boot', 'full', 'empty']), s => act(s, 'use', 'path'));
    for (const n of [0, 1]) once(Object.assign(staged('harbour', 'sun', [...uphillToo], ['boot', 'table']), { asked: ['hint.sail', 'sink.won'], count: { 'hint.unserved': n } }), s => hint(s));
    once(staged('harbour', 'sun', [...uphillToo, 'served', 'washed'], ['table', 'tenner']), s => sailAway(s));
    once(Object.assign(staged('house', 'sun', [...over, 'sent', 'sawHouse', 'served'], []), { talk: 'washing', duel: { excuse: 'final', right: 3, wrong: 0 }, answers: [...EXCUSES], asked: ['avia.table'] }), s => choose(s, 'pay'));
    // The bill to its end, the speech in all its lengths, and whoever there is to wave at.
    for (const id of ['more', 'pull', 'back']) once(Object.assign(staged('pub', 'sun', ['quest'], ['boot']), { talk: 'bill', count: { pulled: Number(id === 'pull') } }), s => choose(s, id));
    for (const heard of [SPEECH, SPEECH.slice(0, 1)]) once(Object.assign(staged('square', 'wind', [...EARLY, 'hat', 'pancetta'], ['boot']), { talk: 'steeple', asked: heard.map(who => `${who}.speech`) }), s => choose(s, 'speak'));
    for (let n = 0; n < 3; n++) once(Object.assign(staged('square', 'wind', LATE.filter(f => f !== 'served'), ['full', 'table']), { talk: 'hamish', count: { flights: n, flown: 3 } }), s => choose(s, 'beach'));
    for (const less of [[], ['shod', 'danced', 'courted', 'weekend']] as Flag[][]) {
      const boat = (): Story => Object.assign(staged('deck', 'sun', LATE.filter(f => !less.includes(f)), ['full']), { talk: 'wave', asked: ['week.fed', 'gap'], count: { lawyer: 1, ended: 1, carved: 1 } });
      for (const { id } of choices(boat())) once(boat(), s => choose(s, id));
    }
    once(Object.assign(staged('harbour', 'sun', LATE, ['full', 'table', 'tenner']), { talk: 'leaving', asked: ['week.fed'], count: { ended: 1 } }), s => choose(s, 'last'));
    // Whoever has asked her about hers, or had them all, or has done as he was told not to with a cauliflower.
    for (const asked of [['war.you'], ['gap'], ['war.you', 'gap']]) for (let after = 0; after < 9; after++) {
      once(Object.assign(staged('house', 'sun', LATE, []), { asked: [...asked], count: { after } }), s => act(s, 'talk', 'avia'));
      for (let turn = 0; turn < 4; turn++) once(Object.assign(staged('house', 'sun', LATE, []), { asked: [...asked, 'ferran.long', 'ferran.said', 'ferran.war', 'ferran.tell'], count: { ferran: 2 }, turn }), s => act(s, 'talk', 'ferran'));
    }
    once(staged('square', 'sun', LATE.filter(f => f !== 'pegged'), ['list']), s => handle(s, 'look', 'list'));
    once(Object.assign(staged('square', 'sun', LATE, []), { count: { 'byes.hamish': 1 }, asked: OLD_NEWS }), s => act(s, 'talk', 'hamish'));
    for (let n = 0; n < 6; n++) once(Object.assign(staged('house', 'sun', ['sawHouse'], ['plate', 'full', 'empty']), { asked: ['war.soup'], count: { 'war.more': n } }), s => act(s, 'moan', 'soup'));
    once(Object.assign(staged('house', 'sun', ['sawHouse'], ['plate']), { asked: ['war.you'], count: { ferran: 1 } }), s => act(s, 'moan', 'soup'));
    for (const tucks of [0, 1]) once(Object.assign(staged('house', 'sun', ['sawHouse'], ['plate', 'empty']), { count: { tucks } }), s => tuck(s, 'empty')!);
    // What is left on her list, for whoever has been asked to tea and has been round everybody.
    once(Object.assign(staged('harbour', 'sun', [...EARLY, 'hat', 'invited'].filter(f => f !== 'courted') as Flag[], ['boot']), { talk: 'captain', asked: ['todo.hill', 'pend.paid', 'pend.kiss'] }), s => choose(s, 'todo'));
    once(Object.assign(staged('harbour', 'sun', LATE, ['table']), { talk: 'captain', asked: ['todo.none', ...WITNESSES.map(who => `${who}.war`)] }), s => choose(s, 'todo'));
    for (const who of ['quim', 'dolors', 'fisher', 'granny'] as const) for (const asked of [[], [`week.${who}`]]) once(Object.assign(staged('butcher', 'sun', LATE, []), { asked: [...asked], count: { ended: 1 } }), s => act(s, 'talk', who));
    // Her table, from the second plate on: the two notes left, the plate that has to go by her, and getting up in the middle of it.
    const dinner: Flag[] = ['cowGone', 'quest', 'crossed', 'sent', 'sawHouse'];
    for (let n = 0; n < 4; n++) once(Object.assign(staged('house', 'sun', dinner, ['plate']), { count: { hides: n, ate: 1, ferran: 1 } }), s => act(s, 'give', 'clock', 'plate'));
    for (let n = 0; n < 2; n++) for (const asked of [[], ['far.off']]) once(Object.assign(staged('house', 'sun', dinner, ['plate']), { asked: [...asked], count: { ate: 1, ferran: 1, emptied: 2, 'ferran.looking': n } }), s => act(s, 'give', 'ferran', 'plate'));
    once(Object.assign(staged('house', 'sun', dinner, ['plate']), { count: { ate: 1, ferran: 1 } }), s => act(s, 'moan', 'soup'));
    for (const turn of [0, 1]) once(Object.assign(staged('house', 'sun', dinner, []), { turn }), s => act(s, 'use', 'front'));
    for (const questions of [0, 1]) once(Object.assign(staged('hill', 'sun', dinner, []), { count: { emptied: 1, questions } }), s => act(s, 'use', 'gate'));
    for (const excuse of EXCUSES) for (const pudding of [0, 1]) for (const right of [0, 1, 2]) once(Object.assign(staged('house', 'sun', dinner, []), { talk: 'washing', duel: { excuse, right, wrong: 0 }, answers: [...EXCUSES], count: { pudding }, asked: pudding ? ['avia.table', ...EXCUSES.map(e => `av.${e}`)] : ['avia.table'] }), s => choose(s, excuse));
    // The third row, from the house and from under it, and the promise on a cask with something else beneath it.
    const company: Flag[] = [...dinner, 'washed', 'against', 'sawButcher'];
    once(Object.assign(staged('hill', 'sun', company, ['table']), { count: { ended: 1 } }), s => act(s, 'use', 'gate'));
    for (const [asked, gap] of [[[], 0], [['gap'], 0], [['gap'], 1]] as [string[], number][]) once(Object.assign(staged('house', 'sun', company, ['table']), { asked, count: { gap } }), s => act(s, 'use', 'telescope'));
    once(staged('house', 'sun', [...dinner, 'washed'], ['table']), s => act(s, 'look', 'telescope'));
    once(Object.assign(staged('square', 'sun', [...company, 'hat', 'down'], ['table']), { asked: ['gap'] }), s => act(s, 'look', 'tower'));
    once(Object.assign(staged('harbour', 'sun', company, ['table', 'tenner']), { asked: ['gap'] }), s => sailAway(s));
    for (const asked of ['lid.sorry', 'lid.drink']) once(Object.assign(staged('harbour', 'sun', [...dinner, 'slept'], ['full']), { asked: [asked] }), s => handle(s, 'look', 'full'));
    // Somebody who is always there first, and a set of teeth, all the way to the boat.
    for (const [place, spot] of [['harbour', 'up'], ['square', 'down'], ['hill', 'lane']] as const) for (const met of [[], ['snail.up'], ['snail.down'], ['snail.up', 'snail.down']]) {
      once(Object.assign(staged(place, 'sun', LATE, []), { asked: [...met] }), s => act(s, 'look', spot));
      once(Object.assign(staged(place, 'sun', LATE, []), { asked: [...met] }), s => act(s, 'look', 'snail'));
    }
    for (const [place, spot] of [['shop', 'shelf'], ['pub', 'eggs']] as const) once(Object.assign(staged(place, 'sun', ['quest'], []), { asked: [`teeth.${spot}`], count: { [`look.${spot}`]: 1 } }), s => act(s, 'look', spot));
    once(Object.assign(staged('deck', 'sun', LATE, ['full']), { talk: 'wave', asked: ['snail.up', 'snail.lane', 'teeth.shelf', 'teeth.church'] }), s => choose(s, 'bye'));
    // A second look at what has to be known of first, or is only there until he has eaten.
    once(Object.assign(staged('harbour', 'sun', ['quest'], []), { asked: ['fisher.night'], count: { 'look.bollard': 1 } }), s => act(s, 'look', 'bollard'));
    once(Object.assign(staged('house', 'sun', ['sawHouse'], []), { count: { 'look.ferran': 1 } }), s => act(s, 'look', 'ferran'));
    // The third of them, all in one go and in two.
    for (const items of [['bread', 'tomato', 'goodoil'], ['bread', 'tomato'], ['rubbed', 'goodoil']] as Item[][]) once(staged('butcher', 'sun', [...eaten, 'packed', 'aired'], items), s => combine(s, items[0], items[1]));
    for (const caught of [1, 2]) once(Object.assign(staged('square', 'sun', over, ['boot']), { talk: 'hamish', count: { caught } }), s => choose(s, 'hill'));
    // Working himself up to it, a pound under a plate, the way back for whoever has sailed, and half a tuesday from either side.
    for (const order of [0, 4, 8]) once(Object.assign(staged('beach', 'sun', ['cowGone'], []), { asked: [...ASKED, 'order'], count: { order } }), s => act(s, 'moan', 'sky'));
    once(Object.assign(staged('wreck', 'sun', LATE, []), { asked: ['waiter'] }), s => act(s, 'use', 'tables'));
    once(Object.assign(staged('harbour', 'sun', LATE, ['full', 'table']), { count: { ended: 1 } }), s => landed(s));
    for (const half of ['bread', 'tomato'] as const) once(Object.assign(staged('butcher', 'sun', LATE, ['full', 'table', half]), { count: { ended: 1 } }), s => act(s, 'give', 'carme', half));
    // The hundredth shout at each of them, from whoever only came out to shout.
    for (const weather of Object.keys(SPITE) as Weather[]) for (let moans = 0; moans < 40; moans += 2) {
      once(Object.assign(staged('harbour', weather, ['quest']), { talk: 'weather', asked: [...ASKED, 'order'], count: { moans } }), s => choose(s, 'shout'));
    }
    // What can be heard from the road and by a candle, what is said again another way, and somebody small.
    for (const heard of [[], ['news.supper'], ['news.supper', 'news.supper2']]) once(Object.assign(staged('square', 'sun', ['quest', 'hat', 'down', 'crossed', 'sawHill'], ['boot']), { asked: [...OLD_NEWS.filter(id => !id.startsWith('news.supper')), ...heard] }), s => act(s, 'use', 'hill'));
    once(Object.assign(staged('harbour', 'sun', LATE, ['boot']), { asked: [...OLD_NEWS, ...['served', 'round', 'tea', 'unpacked', 'wink', 'shod', 'fed', 'splash', 'troll', 'whole'].map(id => `news.${id}`)] }), s => act(s, 'use', 'door'));
    for (let n = 0; n < 2; n++) once(Object.assign(staged('square', 'sun', ['quest'], []), { asked: KNOWN.filter(id => id !== 'nuria.night'), count: { 'idle.hamish': n } }), s => act(s, 'talk', 'hamish'));
    once(staged('house', 'sun', LATE, []), s => act(s, 'take', 'coats'));
    once(Object.assign(staged('wreck', 'sun', LATE, ['button', 'pound']), { asked: ['tipped', 'waiter'], count: { 'enough.waiter': 1 } }), s => act(s, 'give', 'waiter', 'pound'));
    once(Object.assign(staged('beach', 'sun', ['cowGone', 'quest'], ['button']), { asked: ['captain.home', 'wreck', 'captain.case'], count: { pushed: 1 } }), s => act(s, 'use', 'wreck', 'button'));
    once(staged('harbour', 'sun', LATE, ['button']), s => act(s, 'give', 'snail', 'button'));
    for (let n = 0; n < 4; n++) once(Object.assign(staged('square', 'sun', LATE.filter(f => !['against'].includes(f)), []), { count: { 'byes.hamish': n }, asked: OLD_NEWS }), s => act(s, 'talk', 'hamish'));
    for (let n = 0; n < 4; n++) once(Object.assign(staged('square', 'sun', LATE, []), { talk: 'hamish', count: { flights: n } }), s => choose(s, 'beach'));
    once(Object.assign(staged('hill', 'sun', LATE, []), { talk: 'ramon', count: { 'byes.ramon': 1 } }), s => choose(s, 'bye'));
    for (const [flags, asked] of [[LATE, []], [LATE.filter(f => !['against', 'courted'].includes(f)), ['sink.won']], [[...LATE], ['sink.won']]] as [Flag[], string[]][]) for (const ended of [0, 1]) once(Object.assign(staged('harbour', 'sun', flags, ['table']), { talk: 'captain', asked, count: { ended } }), s => choose(s, 'todo'));
    once(Object.assign(staged('harbour', 'sun', ['quest'], []), { asked: ['rule'] }), s => act(s, 'use', 'door'));
    once(staged('night', 'sun', ['cowGone'], []), s => thread(s, 0));
    once(staged('harbour', 'sun', ['quest'], []), s => thread(s, 1e9));
    // Himself, this morning and last night, and whoever has what his bread lacks.
    for (const verb of VERBS) for (const s of [staged('harbour', 'sun', ['quest'], ['full']), staged('harbour', 'sun', ['quest'], ['empty', 'full', 'boot']), staged('night', 'sun', [], [])]) once(s, x => self(x, verb));
    once(staged('pub', 'sun', ['quest', 'bill'], ['button']), s => leftIn(s, 'button', 'granny'));
    for (const [who, item] of [['granny', 'rubbed'], ['fisher', 'bread'], ['dolors', 'tomato']] as const) once(staged('butcher', 'sun', [...eaten, 'packed', 'aired'], [item]), s => act(s, 'give', who, item));
    once(Object.assign(staged('hill', 'sun', ['hat', 'down', 'sawHill', 'troll'], ['receipt']), { verses: ['coat'] }), s => act(s, 'give', 'troll', 'receipt'));
    const spoken = Object.keys(en).filter(k => !/^(ui|verb|spot|hint|fernando)\./.test(k) && !/^item\.\w+$/.test(k));
    expect(spoken.filter(k => !heard.has(k))).toEqual([]);
    expect([...heard].filter(k => !(k in en))).toEqual([]);
    // And whoever speaks has a head in that place for the words to go over.
    for (const [who, places] of speakers) {
      if (who === 'paco' || who === 'fernando' || who === 'title') continue;
      // Núria is only ever in the house by telescope, and is spoken for in casks-company.
      for (const place of places) if (!(place === 'square' && who in RAISED.heads) && !(place === 'house' && who === 'nuria')) expect(HEADS[place][who], `${who} in the ${place}`).toBeDefined();
    }
  }, 180000);
});
