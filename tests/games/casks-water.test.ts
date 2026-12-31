import { describe, it, expect } from 'vitest';
import { seededRng } from '../../src/games/engine/math';
import { thirst, WATER_HINTS } from '../../src/games/casks/glass';
import { hint, step } from '../../src/games/casks/hints';
import { headIn, type Place } from '../../src/games/casks/places';
import { act, choices, choose, handle, restore, run, visible, type Flag, type Item, type Story } from '../../src/games/casks/story';
import { finish, follow, goTo, moanUntil, pick, play, said, staged, wander } from './casks-play';

/** Over the bridge and among the angels, with the bill long won and the sink still visited. */
const UP: Flag[] = ['cowGone', 'quest', 'sawHarbour', 'sawPub', 'meanwhile', 'bill', 'dominoes', 'sawSquare', 'fed', 'gullGone', 'agreed', 'hat', 'pancetta', 'down', 'sawHill', 'troll', 'crossed', 'sawStill', 'angels', 'sent'];
const after = (place: Place = 'pub', items: Item[] = ['full', 'empty', 'towel', 'boot', 'list', 'pancetta']): Story => {
  const s = staged(place, 'sun', UP, items);
  s.count.dishes = 6;
  s.asked.push('angels.first', 'angels.drink');
  return s;
};
/** Having said he would see to it. */
const asked = (place: Place = 'pub'): Story => {
  const s = after(place);
  s.asked.push('sink.won', 'water');
  return s;
};
/** What is only ever said about it by whoever has begun it. */
const ABOUT = /^(water|pour|fill|sip|glass|after|lions|van)\.|^(pend\.water|bye\.plumber|sink\.voice2|news\.served|hint\.(clean|fill|keep|serve)2?)$|Runs$|Window$/;
const quiet = (s: Story) => {
  if (s.talk) pick(s, choices(s).at(-1)!.id);
};

/** From a promise to a man putting on his coat, by whatever is to be seen on the screen. */
function fetch(s: Story): void {
  for (let i = 0; i < 40 && !s.flags.served; i++) {
    quiet(s);
    if (s.items.includes('water')) {
      if (s.place !== 'pub') moanUntil(s, 'rain', 'wind', 'fog');
      goTo(s, 'pub');
      play(s, 'give', 'sink', s.items.includes('water') ? 'water' : 'glass');
    } else if (s.items.includes('glass')) {
      goTo(s, 'harbour');
      moanUntil(s, 'rain');
      play(s, 'give', 'sky', 'glass');
    } else {
      if (s.place === 'beach') goTo(s, 'harbour');
      goTo(s, 'still');
      play(s, 'take', 'samples');
    }
  }
  expect(s.flags.served).toBe(true);
}

describe('Two Casks: a glass of water', () => {
  it('plays from a slip of paper to a peg', () => {
    const s = after();
    expect(play(s, 'use', 'sink')).toEqual(['use.sinkWon', 'use.sinkWon2', 'use.sinkWon3']);
    expect(play(s, 'use', 'sink')).toEqual(['water.bill', 'water.slip', 'water.since', 'water.order', 'water.me', 'water.tap']);
    // There is no clean glass down there, and no tap to put one under.
    expect(play(s, 'use', 'sink')).toEqual(['water.wash', 'water.back', 'water.wee']);
    expect(play(s, 'talk', 'sink')).toEqual(['water.wash2']);

    goTo(s, 'still');
    expect(play(s, 'take', 'samples')).toEqual(['water.hand', 'pour.wants', 'pour.again', 'pour.polite', 'pour.share', 'pour.done', 'pour.clean']);
    expect(s.items).toContain('glass');
    // One is all he needs.
    expect(play(s, 'take', 'samples')).toEqual(['take.samples']);

    // Whatever else is wet is not it.
    goTo(s, 'hill');
    expect(play(s, 'give', 'burn', 'glass')).toEqual(['show.burn.glass']);
    goTo(s, 'square');
    expect(play(s, 'use', 'fountain', 'glass')).toEqual(['show.fountain.glass', 'show.fountain.glass2']);
    for (const [weather, line] of [['fog', 'fill.fog'], ['sun', 'fill.sunny'], ['wind', 'fill.wind']] as const) {
      s.weather = weather;
      expect(play(s, 'give', 'sky', 'glass')).toEqual([line]);
    }
    goTo(s, 'pub');
    expect(play(s, 'use', 'sink', 'glass')).toEqual(['water.drip', 'water.man']);

    // It does as he asks, notices, and stops; and in the sun it goes up on the way.
    goTo(s, 'harbour');
    moanUntil(s, 'rain');
    expect(play(s, 'give', 'sky', 'glass')).toEqual(['fill.hold', 'fill.full', 'fill.thanks', 'fill.stops', 'fill.sun']);
    expect(s.weather).toBe('sun');
    expect(s.items).toContain('water');
    expect(play(s, 'use', 'door')).toEqual(expect.arrayContaining(['sip.gone', 'sip.share']));
    expect(s.items).toContain('glass');
    expect(s.items).not.toContain('water');

    // Insulted again, it keeps them off it.
    goTo(s, 'harbour');
    moanUntil(s, 'rain');
    expect(said(handle(s, 'use', 'glass'))).toContain('fill.again');
    play(s, 'give', 'sky', 'glass');
    moanUntil(s, 'rain');
    expect(play(s, 'use', 'door')).not.toContain('sip.gone2');
    expect(play(s, 'give', 'dolors', 'water')).toEqual(['show.dolors.water']);
    const served = play(s, 'give', 'sink', 'water');
    expect(served.slice(0, 6)).toEqual(['glass.here', 'glass.takes', 'glass.drinks', 'glass.lovely', 'glass.tap', 'glass.job']);
    expect(served.at(-1)).toBe('glass.kept');
    expect(s.flags.served).toBe(true);
    expect(s.items).not.toContain('water');
    expect(s.items).not.toContain('glass');

    // And it stays served.
    expect(play(s, 'look', 'sink')).toEqual(['look.sinkWindow']);
    expect(play(s, 'use', 'sink')).toEqual(['after.turns']);
    expect(play(s, 'talk', 'sink')).toEqual(['after.glass']);
    expect(play(s, 'use', 'out')).toEqual(expect.not.arrayContaining(['sip.gone']));
    moanUntil(s, 'sun');
    goTo(s, 'square');
    expect(s.asked).toContain('news.lions');
    expect(play(s, 'look', 'fountain')).toEqual(['look.fountainRuns']);
    goTo(s, 'harbour');
    expect(s.asked).toContain('news.van');
    expect(play(s, 'look', 'van')).toEqual(['look.van']);
  });

  it('is Gordon who empties the glass, and nobody who has to be shown with whisky in him', () => {
    const s = asked('still');
    expect(JSON.stringify(act(s, 'take', 'samples'))).toContain('pour.share');
    expect(JSON.stringify(act(s, 'take', 'samples'))).not.toContain('swig');
  });

  it('says what it has to say at the sink without using up what Morag has to say about him', () => {
    const s = asked();
    s.flags.served = s.flags.washed = true;
    play(s, 'talk', 'sink');
    play(s, 'talk', 'sink');
    expect(s.count.after ?? 0).toBe(0);
  });

  it('adds up: his bill and hers are a pound apart, which is the price of a glass', async () => {
    const { en } = await import('../../src/games/casks/lines/en');
    // A pound a night from 1998, and the seven nights there are too many in that.
    expect(en['glass.board']).toContain('Ten thousand, two hundred and twenty-seven');
    expect(28 * 365 + 7).toBe(10227);
    expect(en['glass.callout']).toContain('Ten thousand, two hundred and twenty-eight');
  });

  it('is seen through by whoever does no more than the hints say, from wherever he is', () => {
    for (const place of ['pub', 'harbour', 'square', 'hill', 'still', 'beach'] as const) {
      const s = asked(place);
      const heard = new Set<string>();
      for (let i = 0; i < 60 && !s.flags.served; i++) {
        const id = thirst(s);
        // What he is here for is said first, all of it, and then what he has begun besides.
        for (let n = 0; n < 4 && !s.talk && step(s).hint !== id; n++) run(s, hint(s));
        const now = step(s);
        if (!s.talk) expect(now.hint).toBe(id);
        const nudge = hint(s);
        said(nudge).forEach(l => heard.add(l));
        run(s, nudge);
        follow(s, now.move);
        for (const key of Object.keys(s.count)) if (key.startsWith('hint.')) delete s.count[key];
      }
      expect(s.flags.served, place).toBe(true);
      for (const id of WATER_HINTS) expect([...heard]).toContain(`hint.${id}`);
    }
    // Told in plain words, he is left to it.
    const other = asked('still');
    for (let i = 0; i < 6 && !other.count['hint.clean2']; i++) run(other, hint(other));
    expect(other.count['hint.clean2']).toBe(1);
    expect(step(other).hint).not.toBe('clean');
    // And nobody is sent after a glass that nobody is awake to empty.
    const early = asked('pub');
    delete early.flags.angels;
    expect(thirst(early)).toBeNull();
  });

  it('is asked for by name among the angels, and waits for them to wake', () => {
    const s = asked('still');
    play(s, 'talk', 'angels');
    expect(choices(s).map(c => c.id)).toContain('glass');
    expect(pick(s, 'glass')).toEqual(['ask.angels.glass', 'pour.wants', 'pour.again', 'pour.polite', 'pour.share', 'pour.done', 'pour.clean']);
    expect(s.items).toContain('glass');
    const early = asked('still');
    delete early.flags.angels;
    expect(play(early, 'use', 'samples')).toEqual(['water.hand', 'water.asleep']);
    expect(early.items).not.toContain('glass');
  });

  it('is never mentioned to whoever has not asked', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = after(seed % 2 ? 'pub' : 'still');
      // He has better things to do than go back to a sink.
      const heard: string[] = [];
      const rng = seededRng(seed * 7919);
      for (let i = 0; i < 140; i++) {
        const spots = visible(s).filter(spot => spot !== 'sink');
        const beats = s.talk ? choose(s, choices(s)[Math.floor(rng() * choices(s).length)].id) : act(s, (['look', 'use', 'take', 'talk', 'moan'] as const)[Math.floor(rng() * 5)], spots[Math.floor(rng() * spots.length)]);
        heard.push(...said(beats));
        run(s, beats);
      }
      expect(heard.filter(l => ABOUT.test(l))).toEqual([]);
    }
  });

  it('can be left, closed and come back to at any moment, and cannot be lost', () => {
    for (let seed = 1; seed <= 60; seed++) {
      let s = asked((['pub', 'still', 'square'] as const)[seed % 3]);
      if (seed % 4) s.items.push(seed % 2 ? 'glass' : 'water');
      wander(s, seededRng(seed * 104729), 20 + seed * 2);
      s = restore(JSON.stringify(s)) ?? s;
      // One glass, full or empty, for as long as he has not handed it over.
      const glasses = s.items.filter(i => i === 'glass' || i === 'water').length;
      expect(glasses).toBeLessThanOrEqual(1);
      if (seed % 4 && !s.flags.served) expect(glasses, `seed ${seed}`).toBe(1);
      if (s.place === 'night' || s.flags.done) continue;
      while (s.talk) pick(s, s.talk === 'dolors' ? (s.duel.excuse === 'final' ? 'pay' : 'um') : choices(s).at(-1)!.id);
      if (s.place !== 'house' && s.place !== 'butcher' && s.place !== 'deck' && !s.flags.served) fetch(s);
      if (!s.flags.done) finish(s);
      expect(s.flags.done).toBe(true);
    }
  });

  it('does not hold up whoever would rather not, and has him on the quay for whoever saw to it', () => {
    for (const see of [false, true]) {
      const s = asked();
      if (see) fetch(s);
      const seen: string[] = [];
      const before = structuredClone(s);
      finish(s);
      expect(s.flags.done).toBe(true);
      expect(!!s.flags.served).toBe(see);
      // The way out, told again from where he stood on the quay.
      const quay = { ...before, flags: { ...s.flags }, items: [...s.items, 'table', 'tenner'] as Item[], asked: [...s.asked], place: 'harbour' as const, weather: 'sun' as const, talk: null };
      delete quay.flags.done;
      run(quay, act(quay, 'talk', 'captain'));
      seen.push(...pick(quay, 'all'));
      while (quay.talk) seen.push(...pick(quay, 'bye'));
      expect(seen.includes('bye.plumber')).toBe(see);
      expect(seen.includes('sail.arm')).toBe(!see);
    }
  });

  it('has a head for his words to go over wherever he says any', () => {
    for (const place of ['pub', 'deck'] as const) expect(headIn(staged(place, 'sun', ['served']), 'plumber')).toBeDefined();
  });
});
