import { describe, it, expect } from 'vitest';
import { seededRng } from '../../src/games/engine/math';
import { carved } from '../../src/games/casks/bridge';
import type { Place, Spot } from '../../src/games/casks/places';
import { MANY, laidOut } from '../../src/games/casks/question';
import { BLUNT, VERSES, choices, choose, restore, run, type Item, type Story, type Weather } from '../../src/games/casks/story';
import { pending } from '../../src/games/casks/ferry';
import { SPEECH, topics } from '../../src/games/casks/talk';
import { LATE, finish, goTo, moanUntil, pick, play, staged, wander } from './casks-play';

/** Everything is done that has to be, the fare is in his pocket and he has asked nobody anything that he did not need to. */
const against = (): Story => {
  const side = ['paid', 'kissed', 'gerald', 'shod', 'waltz', 'danced', 'invited', 'courted', 'scarf', 'halo', 'band', 'dug', 'sawWreck', 'weekend', 'staying', 'done', 'hiding', 'metMum', 'pound', 'tide'];
  const s = staged('square', 'sun', LATE.filter(f => !side.includes(f)), ['receipt', 'towel', 'list', 'boot', 'full', 'tenner', 'table']);
  s.asked = ['moan.fog', 'moan.sun', 'moan.rain', 'moan.wind', 'hint', 'hamish.insult', 'angels.first', 'angels.drink', 'avia.first', 'avia.second', 'avia.which', 'avia.table', 'ferran.tell', 'regular.one'];
  s.verses = ['coat', 'chair', 'head', 'school'];
  return s;
};

/** Out of whatever he is in the middle of saying. */
function hush(s: Story): void {
  for (let i = 0; i < 60 && s.talk; i++) {
    const ids = choices(s).map(c => c.id);
    pick(s, ['bye', 'not', 'no', 'enough', 'um'].find(id => ids.includes(id)) ?? ids.at(-1)!);
  }
  expect(s.talk).toBeNull();
}

const WHERE: Record<string, readonly [Place, Spot]> = {
  captain: ['harbour', 'captain'], fisher: ['harbour', 'fisher'], mum: ['harbour', 'phone'], hamish: ['square', 'hamish'], nuria: ['square', 'nuria'],
  regular: ['pub', 'quim'], champion: ['pub', 'dolors'], granny: ['pub', 'granny'], gerald: ['shop', 'gerald'], donkey: ['pub', 'donkey']
};
/** Goes and asks somebody something, whatever stands between him and it. */
function put(s: Story, who: string, id: string): void {
  const [place, spot] = WHERE[who];
  hush(s);
  if (s.place !== place) goTo(s, place);
  if (place === 'harbour') moanUntil(s, 'sun', 'wind');
  for (let i = 0; i < 12 && s.talk !== who; i++) {
    if (!s.talk) play(s, 'talk', spot);
    if (s.talk === 'leaving') {
      expect(choices(s).map(c => c.id), `${who}.${id}`).toContain('else');
      pick(s, 'else');
    } else if (s.talk && s.talk !== who) hush(s);
  }
  // Quim and Dolors do not wait to be asked, once the other one has been.
  if (id === 'insult' && s.asked.includes(`${who}.insult`)) return;
  expect(s.talk, `${who}.${id}`).toBe(who);
  pick(s, id);
}
const once = (s: Story, who: string, id: string): void => {
  if (!s.asked.includes(`${who}.${id}`)) put(s, who, id);
};

/** Every line of the speech, every picture, every rude word that is asked for, the tea, the case, the dance and the kiss. */
function everything(s: Story): void {
  for (const who of SPEECH) once(s, who, 'speech');
  for (const who of ['captain', 'fisher', 'hamish', 'nuria'] as const) once(s, who, 'night');
  once(s, 'regular', 'was');
  if (!s.flags.gerald) put(s, 'granny', 'free');
  if (!s.flags.shod) {
    once(s, 'gerald', 'shoe');
    put(s, 'gerald', 'form');
    while (s.talk) pick(s, choices(s)[0].id);
  }
  once(s, 'gerald', 'night');
  if (!s.flags.danced) put(s, 'champion', 'dance');
  for (const who of ['captain', 'fisher', 'mum', 'hamish', 'nuria', 'regular', 'champion', 'granny', 'gerald']) once(s, who, 'insult');
  once(s, 'granny', 'earrings');
  if (!s.flags.courted) {
    if (!s.flags.invited) {
      once(s, 'captain', 'luck');
      once(s, 'fisher', 'her');
      if (!s.asked.includes('told')) {
        put(s, 'captain', 'msg');
        pick(s, 'true');
      }
      put(s, 'fisher', 'tea');
    }
    hush(s);
    if (s.place !== 'harbour') goTo(s, 'harbour');
    moanUntil(s, 'rain');
    expect(s.flags.courted).toBe(true);
  }
  if (!s.asked.includes('captain.case')) {
    s.asked.push('wreck');
    s.asked.push('captain.home');
    put(s, 'captain', 'case');
  }
  once(s, 'champion', 'kiss');
  hush(s);
}

describe('Two Casks: whoever is ready to leave can still talk', () => {
  it('gives him everything there is to ask her, however many times he has been waved off', () => {
    for (const ended of [0, 1, 3]) {
      const s = against();
      s.count.ended = ended;
      goTo(s, 'harbour');
      play(s, 'talk', 'captain');
      expect(choices(s).map(c => c.id)).toEqual(['all', 'else', ...(ended ? ['last'] : []), 'not']);
      expect(pick(s, 'else')).toEqual(['ask.leaving.else', 'else.captain']);
      expect(choices(s).map(c => c.id)).toEqual(expect.arrayContaining(['night', 'luck', 'speech', 'insult', 'bye']));
      everything(s);
      expect(s.flags).toMatchObject({ courted: true, danced: true, shod: true, kissed: true });
      expect(pending(s)).not.toContain('pend.tea');
    }
  });

  it('never loses one of them, wherever he has wandered to and whatever he has been doing', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const rng = seededRng(seed * 7919);
      let s = against();
      if (seed % 3 === 0) s.count.ended = seed % 5;
      if (seed % 4 === 0) s.flags.tide = true;
      for (let i = 0; i < (seed % 8) * 60; i++) {
        const next = structuredClone(s);
        wander(next, rng, 1);
        // The boat takes him back to where he was before it.
        if (next.flags.done || next.place === 'deck') Object.assign(s, { talk: null, count: { ...s.count, ended: (s.count.ended ?? 0) + 1 } });
        else s = next;
      }
      everything(s);
    }
  });

  it('nor whoever comes to it by himself, from the beach', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = restore(JSON.stringify(Object.assign(staged('beach', 'fog', [], ['button', 'receipt', 'trumpet']))))!;
      wander(s, seededRng(seed * 104729), 250);
      if (s.flags.done || s.place === 'deck') continue;
      const before = structuredClone(s);
      finish(before);
      const back = structuredClone(before);
      if (!back.flags.done) everything(back);
    }
  });

  it('sees what to do about the tea from what she says at the gangway', () => {
    const s = against();
    goTo(s, 'harbour');
    expect(topics(s, 'fisher')).not.toContain('ninety');
    // She says it before anybody can say yes, and once is as often as she can.
    expect(play(s, 'talk', 'captain')).toContain('pend.tea');
    expect(pick(s, 'not')).not.toContain('pend.tea');
    play(s, 'talk', 'fisher');
    expect(pick(s, 'ninety')).toContain('ninety.kettle');
    pick(s, 'bye');
    play(s, 'talk', 'captain');
    pick(s, 'else');
    expect(choices(s).map(c => c.id)).toContain('msg');
  });

  it('gets the old man up at once if it is raining when he is told', () => {
    const s = staged('harbour', 'rain', ['quest', 'bill', 'troll'], ['boot']);
    s.asked = ['captain.luck', 'fisher.her', 'told'];
    s.talk = 'fisher';
    const heard = pick(s, 'tea');
    expect(heard).toEqual(expect.arrayContaining(['tea.now', 'court.stands', 'court.eye']));
    expect(heard).not.toContain('tea.rain');
    expect(s.flags.courted).toBe(true);
  });

  it('shows whoever asks her out in the rain, or brings her the case, who is missing', () => {
    const s = staged('harbour', 'rain', ['quest'], ['boot']);
    expect(play(s, 'talk', 'captain')).toEqual(['booth.rain']);
    expect(play(s, 'talk', 'booth')).toEqual(['booth.cup']);
    const holding = staged('harbour', 'rain', ['quest', 'hat'], ['boot', 'case', 'table', 'tenner']);
    expect(play(holding, 'give', 'captain', 'case')).toEqual(['booth.cup']);
    expect(play(holding, 'use', 'booth', 'case')).toEqual(['booth.cup']);
  });
});

describe('Two Casks: a reply waits for what it is about', () => {
  const asks = (s: Story, who: Story['talk']) => choices(Object.assign(s, { talk: who })).map(c => c.line);

  it('has his name, his last words and the war to go by', () => {
    const s = staged('harbour', 'sun', ['quest'], []);
    expect(asks(s, 'fisher')).not.toContain('ask.fisher.name');
    s.items.push('boot');
    expect(asks(s, 'fisher')).toContain('ask.fisher.name');
    const house = staged('house', 'sun', ['sawHouse'], ['plate']);
    expect(asks(house, 'ferran')).toEqual(['ask.ferran.long', 'ask.ferran.bye']);
    expect(asks(house, 'avia')).not.toContain('ask.avia.war');
    house.talk = null;
    play(house, 'moan', 'dog');
    house.asked.push('ferran.long');
    expect(asks(house, 'ferran')).toEqual(expect.arrayContaining(['ask.ferran.said', 'ask.ferran.war']));
    expect(asks(house, 'avia')).toContain('ask.avia.war');
  });

  it('asks for no insult against a friend, nor for one too many', () => {
    const s = staged('harbour', 'sun', ['quest', 'bill', 'troll'], ['boot']);
    for (const who of ['captain', 'fisher', 'mum', 'hamish', 'nuria', 'regular', 'champion', 'granny', 'gerald'] as const) {
      delete s.flags.crossed;
      s.verses = [];
      expect(asks(s, who)).toContain(`ask.${who}.insult`);
      s.flags.crossed = true;
      expect(asks(s, who).filter(line => line.startsWith('ask.short.insult'))).toHaveLength(1);
      expect(asks(s, who)).not.toContain(`ask.${who}.insult`);
      s.verses = [...VERSES, ...BLUNT];
      expect(asks(s, who).filter(line => line.includes('insult'))).toEqual([]);
    }
  });

  it('puts what he is past behind the line for it, however short the list is', () => {
    const s = Object.assign(staged('harbour', 'sun', ['quest', 'bill', 'hat', 'troll', 'crossed', 'sawHouse', 'given'], ['boot', 'table']), { talk: 'mum' as const });
    const { list, away } = laidOut('mum', choices(s), false, s);
    const ids = list.map(c => c.id);
    for (const old of ['food', 'casks', 'home', 'boot']) expect(ids).not.toContain(old);
    expect(ids.length).toBeLessThan(MANY);
    expect(ids).toEqual(expect.arrayContaining(['plates', 'bye']));
    expect(away).toBeGreaterThan(3);
    expect(new Set(laidOut('mum', choices(s), true, s).list)).toEqual(new Set(choices(s)));
    // With nothing new to tell her there is nothing to put them behind.
    const quiet = Object.assign(staged('harbour', 'sun', ['quest', 'hat'], []), { talk: 'mum' as const });
    expect(laidOut('mum', choices(quiet), false, quiet).away).toBe(0);
  });

  it('lets the choir come before it comes back', () => {
    const s = Object.assign(staged('house', 'sun', ['sawHouse'], ['plate', 'pancetta']), { weather: 'sun' as Weather });
    play(s, 'give', 'dog', 'pancetta');
    pick(s, 'no');
    expect(play(s, 'give', 'dog', 'pancetta')).toEqual(['dog.back2']);
    expect(pick(s, 'yes')).toContain('sure.two');
    pick(s, 'no');
    expect(play(s, 'give', 'dog', 'pancetta')).toEqual(['dog.back']);
  });
});

describe('Two Casks: what comes of it afterwards', () => {
  it('has his mother say something of her own to each of the best things he has done', () => {
    for (const [flag, id] of [['courted', 'tea'], ['weekend', 'weekend'], ['paid', 'paid'], ['danced', 'danced'], ['scarf', 'calls']] as const) {
      const s = staged('harbour', 'sun', ['quest', 'metMum'], []);
      expect(topics(s, 'mum')).not.toContain(id);
      s.flags[flag] = true;
      expect(topics(s, 'mum')).toContain(id);
    }
  });

  it('gives the two of them something new to say in the dry, after the tea and after the case', () => {
    const s = staged('harbour', 'sun', ['quest', 'bill', 'courted'], ['boot']);
    for (const [who, tea, later] of [['captain', 'tea', 'coat'], ['fisher', 'said', 'monday']] as const) {
      delete s.flags.weekend;
      expect(topics(s, who)).toContain(tea);
      expect(topics(s, who)).not.toContain(later);
      s.flags.weekend = true;
      expect(topics(s, who)).toContain(later);
      s.asked = [...s.asked, ...['fare', 'where', 'night', 'left', 'home', 'luck', 'speech', 'tea', 'coat', 'case', 'return', 'name', 'her', 'said', 'monday'].map(id => `${who}.${id}`)];
      const idle = Array.from({ length: 4 }, () => {
        const [line] = play(s, 'talk', who);
        hush(s);
        return line;
      });
      expect(new Set(idle).size).toBe(3);
      expect(idle[0]).not.toBe(idle[1]);
    }
  });

  it('comes to the dance in one conversation, once he has two shoes on', () => {
    const s = staged('pub', 'fog', ['quest', 'bill', 'shod', 'crossed', 'sent', 'given'], ['boot'] as Item[]);
    play(s, 'talk', 'donkey');
    expect(s.talk).toBe('donkey');
    pick(s, 'bye');
    play(s, 'talk', 'dolors');
    if (!s.talk) play(s, 'talk', 'dolors');
    expect(pick(s, 'dance')[0]).toBe('ask.champion.dance2');
    expect(s.flags.danced).toBe(true);
  });

  it('carves the line that he has just won with, and shouts that one after him', () => {
    for (const last of ['coat', 'string', 'park'] as const) {
      const s = staged('hill', 'sun', ['troll', 'crossed'], []);
      s.verses = [...VERSES];
      for (const v of VERSES) s.count[`used.${v}`] = 1;
      Object.assign(s, { talk: 'troll', duel: { excuse: last, right: 3, wrong: 0, song: [] } });
      const beats = choose(s, last);
      expect(beats.flatMap(b => ('line' in b ? [b.line] : []))).toContain('fri.carves');
      run(s, beats);
      expect(carved(s)).toBe(last);
    }
  });

  it('says it another way the second time', () => {
    const s = staged('harbour', 'sun', ['quest', 'metMum'], []);
    s.asked = topics(s, 'mum').map(id => `mum.${id}`);
    expect(play(s, 'talk', 'phone').at(-1)).not.toBe(play(s, 'talk', 'phone').at(-1));
    const pub = staged('pub', 'sun', ['quest', 'bill'], []);
    const byes = [0, 1, 2].map(() => {
      play(pub, 'talk', 'dolors');
      return pick(pub, 'bye').at(-1);
    });
    expect(byes).toEqual(['tell.champion.bye', 'tell.champion.bye2', 'tell.champion.bye']);
    const hill = staged('hill', 'sun', ['troll'], ['button']);
    expect(new Set([0, 1, 2, 3].map(() => play(hill, 'give', 'troll', 'button')[0])).size).toBe(4);
  });
});
