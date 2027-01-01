import { describe, expect, it } from 'vitest';
import { REPLIES, hint, step } from '../../src/games/casks/hints';
import { en } from '../../src/games/casks/lines/en';
import { questionOf } from '../../src/games/casks/question';
import { SPITE, act, choices, murky, restore, visible, type Item, type Weather } from '../../src/games/casks/story';
import { dawdled } from '../../src/games/casks/morning';
import { combine, run, type Story } from '../../src/games/casks/story';
import { goTo, pick, play, said, staged } from './casks-play';

const WEATHERS = Object.keys(SPITE) as Weather[];
const ALL_MOANED = WEATHERS.map(w => `moan.${w}`);
const DOWN = ['cowGone', 'quest', 'bill', 'hat', 'pancetta', 'down', 'sawHarbour', 'sawPub', 'sawSquare'] as const;
const told = (s: Story) => {
  const beats = hint(s);
  run(s, beats);
  return said(beats);
};

describe('Two Casks: the weather, asked for', () => {
  it('goes round by itself until he has had all four, and then whichever he begs it not to do', () => {
    const s = staged('harbour', 'fog', ['cowGone'], []);
    for (const next of ['sun', 'rain', 'wind', 'fog']) {
      play(s, 'moan', 'sky');
      expect([s.weather, s.talk]).toEqual([next, null]);
    }
    expect(play(s, 'moan', 'sky')).toEqual(['order.learn', 'order.ask1']);
    expect(s.weather).toBe('fog');
    expect(choices(s).map(c => c.id)).toEqual(['sun', 'rain', 'wind', 'shout', 'bye']);
    expect(pick(s, 'wind')).toEqual(['ask.weather.wind', 'order.wind']);
    expect([s.weather, s.talk]).toEqual(['wind', null]);
    // It does not need telling how it works again, and he does not work himself up to it every time.
    const built: string[] = [];
    for (const next of ['fog', 'sun', 'fog', 'sun']) {
      built.push(...play(s, 'moan', 'sky'));
      if (s.weather !== 'wind') expect(choices(s).find(c => c.id === 'wind')!.line).toBe('ask.weather.wind2');
      pick(s, next);
    }
    expect(built).toEqual(['order.ask2']);
  });

  it('is still shouted at by whoever likes that, and goes round to the next as ever', () => {
    for (const weather of WEATHERS) {
      const s = staged('beach', weather, ['cowGone'], []);
      s.asked = [...ALL_MOANED];
      play(s, 'moan', 'sky');
      expect(pick(s, 'shout').some(l => l.startsWith('moan.'))).toBe(true);
      expect([s.weather, s.talk]).toEqual([SPITE[weather], null]);
    }
  });

  it('does everything that turning by itself does', () => {
    // The cow goes in the rain.
    const cow = staged('beach', 'sun', [], []);
    cow.asked = [...ALL_MOANED];
    play(cow, 'moan', 'sky');
    expect(pick(cow, 'rain')).toContain('cow.gone');
    expect(cow.flags.cowGone).toBe(true);
    // Shut away with a steak that is waiting for a light, there is only the one that is coming.
    const hams = staged('butcher', 'fog', [...DOWN, 'crossed', 'angels', 'sent', 'given', 'washed', 'sawButcher', 'packed'], []);
    hams.asked = [...ALL_MOANED];
    play(hams, 'moan', 'sky');
    expect(hams.talk).not.toBe('weather');
    expect(hams.flags.aired).toBe(true);
  });

  it('is kept in the middle of being asked', () => {
    const s = staged('square', 'rain', ['cowGone'], []);
    s.asked = [...ALL_MOANED];
    play(s, 'moan', 'sky');
    const back = restore(JSON.stringify(s))!;
    expect(back.talk).toBe('weather');
    pick(back, 'wind');
    expect(back.weather).toBe('wind');
  });

  it('is asked for by whoever has a hint that needs one', () => {
    const s = staged('square', 'fog', ['cowGone', 'quest', 'bill', 'dominoes', 'fed', 'gullGone', 'agreed', 'sawHarbour', 'sawPub', 'sawSquare'], ['boot', 'empty', 'full', 'list', 'towel']);
    s.asked = [...ALL_MOANED];
    play(s, 'moan', 'sky');
    expect(told(s).at(-1)).toBe('hint.order');
    expect(step(s).move).toEqual({ say: 'wind' });
  });
});

describe('Two Casks: what there is in the fog', () => {
  it('has the gate as a grey shape that can be walked into, and not through', () => {
    const s = staged('square', 'fog', [...DOWN], ['full', 'empty']);
    expect(visible(s)).toContain('hill');
    expect(murky(s, 'hill')).toBe(true);
    expect(play(s, 'look', 'hill')).toEqual(['murk.look']);
    expect([play(s, 'use', 'hill'), play(s, 'talk', 'hill'), play(s, 'take', 'hill')].flat()).toEqual(['murk.gate', 'murk.gate2', 'murk.gate3']);
    expect(s.place).toBe('square');
    s.weather = 'sun';
    expect(murky(s, 'hill')).toBe(false);
    play(s, 'use', 'hill');
    expect(s.place).toBe('hill');
  });

  it('keeps the way into the wreck for whoever has been in it', () => {
    expect(visible(staged('beach', 'fog', ['cowGone', 'dug'], []))).not.toContain('wreck');
    const s = staged('beach', 'fog', ['cowGone', 'dug', 'sawWreck'], []);
    expect(visible(s)).toContain('wreck');
    play(s, 'use', 'wreck');
    expect(s.place).toBe('wreck');
  });
});

describe('Two Casks: over the hill by air', () => {
  it('is caught by the troll, properly the first time and in passing after that', () => {
    const s = staged('square', 'sun', [...DOWN, 'crossed', 'troll', 'sawHill'], ['full']);
    const go = () => {
      if (s.place !== 'square') goTo(s, 'square');
      play(s, 'talk', 'hamish');
      if (!s.talk) play(s, 'talk', 'hamish');
      return pick(s, 'hill');
    };
    const first = go();
    expect(first).toEqual(expect.arrayContaining(['throw.hup2', 'hup.mine', 'hup.bride', 'hup.score']));
    expect(s.place).toBe('hill');
    const [second, third] = [go(), go()];
    expect(second).not.toContain('hup.mine');
    expect(second.at(-1)).not.toBe(third.at(-1));
    expect(s.place).toBe('hill');
  });

  it('is not on offer to whoever the troll has yet to make friends with', () => {
    const s = staged('square', 'sun', [...DOWN, 'troll', 'sawHill'], ['full']);
    play(s, 'talk', 'hamish');
    if (!s.talk) play(s, 'talk', 'hamish');
    expect(choices(s).map(c => c.id)).not.toContain('hill');
  });
});

describe('Two Casks: a hint that knows where he is', () => {
  const inTalk = (talk: Story['talk'], place: Story['place'], flags: Parameters<typeof staged>[2] = [], items: Item[] = []) => Object.assign(staged(place, 'sun', flags, items), { talk });

  it('nudges towards one of the replies that are up, and never sends him to whom he is talking to', () => {
    for (const s of [inTalk('captain', 'harbour'), inTalk('nuria', 'square', ['quest']), inTalk('hamish', 'square', ['quest', 'bill']), inTalk('granny', 'pub'), inTalk('fisher', 'harbour', ['quest'])]) {
      for (let i = 0; i < 3; i++) {
        const { move } = step(s);
        expect('say' in move && choices(s).map(c => c.id).includes(move.say), `${s.talk}`).toBe(true);
        expect(told(s).filter(l => /talk to (the captain|núria|hamish|the fisherman)/i.test(en[l]))).toEqual([]);
      }
    }
  });

  it('has a nudge and a plain word for everything there is to be said', () => {
    for (const id of REPLIES) for (const line of [`hint.${id}`, `hint.${id}2`]) expect(Object.keys(en)).toContain(line);
  });

  it('leaves the question over the replies alone', () => {
    const lines = (beats: ReturnType<typeof hint>) => beats.flatMap(b => ('line' in b ? [b] : []));
    // The troll with one that nobody has the answer to, where a goat and a narrator join in as well.
    const bridge = Object.assign(staged('hill', 'sun', ['sawHill', 'troll'], []), { talk: 'troll', duel: { excuse: 'born', right: 0, wrong: 0 } }) as Story;
    const sky = Object.assign(staged('square', 'sun', [], []), { talk: 'weather', asked: [...ALL_MOANED] }) as Story;
    for (const [s, over] of [[bridge, 'troll.rhyme'], [sky, 'order.ask1']] as const) {
      for (let i = 0; i < 4; i++) {
        const beats = hint(s);
        run(s, beats);
        expect(questionOf(lines(beats), s.talk, s.talk!, over)).toBe(over);
      }
    }
  });

  it('stays with one end until it has said it straight', () => {
    const s = staged('harbour', 'sun', [...DOWN, 'crossed', 'angels', 'sent', 'sawHill', 'sawStill', 'sawHouse', 'given', 'washed', 'sawButcher', 'packed', 'aired', 'vegFed', 'against'], ['table', 'tenner', 'boot']);
    const lines = Array.from({ length: 30 }, () => told(s)).flat();
    const [tea, tea2] = [lines.indexOf('hint.tea'), lines.indexOf('hint.tea2')];
    expect(tea).toBeGreaterThan(-1);
    expect(tea2).toBeGreaterThan(tea);
    expect(lines.slice(tea + 1, tea2).filter(l => /^hint\.(owe|dance|gerald|hup|scarf|wicked|speech|halo)/.test(l))).toEqual([]);
  });
});

describe('Two Casks: refusals that fit', () => {
  it('has a word of its own for each thing beyond the bridge, once', () => {
    const s = staged('hill', 'sun', ['sawHill', 'troll'], []);
    for (const spot of ['still', 'gate', 'cow', 'signpost', 'flock'] as const) {
      if (!visible(s).includes(spot)) continue;
      expect(play(s, 'use', spot)).toEqual([`far.${spot}`]);
      expect(play(s, 'use', spot)[0]).toMatch(/^hill\.bridge/);
    }
  });

  it('says of a person only what can be said of a person', () => {
    const seen = new Set<string>();
    for (let turn = 0; turn < 12; turn++) for (const who of ['band', 'lawyer', 'hamish', 'nuria'] as const) {
      const s = staged('square', 'sun', ['quest'], []);
      if (!visible(s).includes(who)) continue;
      s.turn = turn;
      said(act(s, 'use', who)).forEach(l => seen.add(l));
    }
    for (const line of ['no.use4', 'no.use5', 'no.use6']) expect([...seen]).not.toContain(line);
  });

  it('has the crab look at each of the wrong things in its own way', () => {
    const give = (item: Item) => said(act(staged('beach', 'sun', ['cowGone'], [item]), 'give', 'crab', item));
    const lines = (['button', 'towel', 'tomato', 'trumpet', 'full'] as Item[]).map(i => give(i).join());
    expect(new Set(lines).size).toBe(lines.length);
  });

  it('gives him one tomato for his nerves, and takes it back into account', () => {
    const s = staged('harbour', 'sun', ['quest'], ['bread']);
    play(s, 'take', 'tomatoes');
    expect([s.items.includes('tomato'), s.count.spare]).toEqual([true, 1]);
    run(s, combine(s, 'bread', 'tomato'));
    expect(pick(s, 'slice')).toContain('slice.spare');
    expect(s.items).toContain('tomato');
    run(s, combine(s, 'bread', 'tomato'));
    pick(s, 'rub');
    expect(s.items).toContain('rubbed');
    expect(s.items).not.toContain('tomato');
  });

  it('does not tell him he has complained about nothing, when he has complained about everything else', () => {
    const last = (moaned: boolean) => {
      const s = staged('beach', 'fog', [], ['button', 'receipt']);
      s.asked = [];
      const heard: string[] = [];
      for (let i = 0; i < 40 && !s.asked.includes('pushed'); i++) {
        const beats = dawdled(s, act(s, moaned && i < 2 ? 'moan' : 'look', 'sea'));
        heard.push(...said(beats));
        run(s, beats);
      }
      return heard;
    };
    expect(last(false)).toContain('push.worried');
    expect(last(true)).toContain('push.wrong');
    expect(last(true)).not.toContain('push.worried');
  });
});
