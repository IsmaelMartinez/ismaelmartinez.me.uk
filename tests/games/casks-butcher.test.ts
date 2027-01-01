import { describe, it, expect } from 'vitest';
import { seededRng } from '../../src/games/engine/math';
import { CALLERS, HAM_SAYS, detained } from '../../src/games/casks/butcher';
import { hint, step } from '../../src/games/casks/hints';
import { headIn, HEADS, INDOORS, PLACES, spotIn, type Spot } from '../../src/games/casks/places';
import { SPITE, act, choices, choose, restore, run, visible, type Flag, type Item, type Story, type Weather } from '../../src/games/casks/story';
import { butchers, follow, goTo, join, moanUntil, pick, play, said, staged, wander } from './casks-play';

/** The dishes done, a table under his arm and the fare in his pocket. */
const WASHED: Flag[] = ['cowGone', 'quest', 'bill', 'hat', 'pancetta', 'down', 'sawHarbour', 'sawPub', 'sawSquare', 'sawHill', 'sawStill', 'sawHouse', 'crossed', 'troll', 'angels', 'sent', 'given', 'washed'];
const ashore = (): Story => staged('harbour', 'sun', WASHED, ['full', 'boot', 'table', 'tenner']);

describe('Two Casks: the one against', () => {
  it('is pressed and spoken to where those two sit once they have been fed', () => {
    const [standing, sitting] = [staged('butcher', 'sun', [...WASHED, 'aired'], []), staged('butcher', 'sun', [...WASHED, 'aired', 'vegFed'], [])];
    for (const who of ['nuria', 'carme'] as const) {
      const [[x, y], [left, top, wide, high]] = [headIn(sitting, who)!, spotIn(sitting, who).box];
      expect(y).toBeGreaterThan(headIn(standing, who)![1]);
      expect(Math.abs(x - left - wide / 2)).toBeLessThan(wide / 3);
      expect(y).toBeGreaterThanOrEqual(top);
      expect(y).toBeLessThan(top + high / 4);
    }
    const [a, b] = [spotIn(sitting, 'nuria').box, spotIn(sitting, 'carme').box];
    expect(a[0] + a[2]).toBeLessThanOrEqual(b[0]);
  });

  it('plays from the tide that is not in to the last slice', () => {
    const s = ashore();
    expect(play(s, 'talk', 'captain')).toEqual(['tide.ten', 'tide.made', 'tide.stall']);
    expect(play(s, 'talk', 'captain')).toEqual(['tide.again']);
    pick(s, 'bye');
    expect(s.flags.done).toBeUndefined();

    goTo(s, 'square');
    play(s, 'use', 'stall');
    expect(s.place).toBe('square');
    goTo(s, 'pub');
    play(s, 'talk', 'quim');
    expect(pick(s, 'one')).toContain('key.lock');
    expect(s.items).toContain('key');
    pick(s, 'bye');
    goTo(s, 'square');
    expect(play(s, 'use', 'stall', 'key')).toContain('shut.hello');
    expect(s.place).toBe('butcher');
    expect(s.items).not.toContain('key');
    expect(play(s, 'look', 'steak')).toEqual(['look.steak', 'steak.learn']);

    // While they can see one another nobody is hungry.
    for (const [weather, line] of [['sun', 'hide.sun'], ['rain', 'hide.rain'], ['wind', 'hide.wind']] as const) {
      moanUntil(s, weather);
      expect(play(s, 'use', 'hams')).toContain(line);
      expect(s.flags.hiding).toBeUndefined();
      expect(s.talk).toBeNull();
    }
    moanUntil(s, 'fog');
    expect(play(s, 'use', 'hams')).toEqual(['hide.up', 'in.hamish', 'ham.look', 'ham.cow', 'ham.hear']);
    expect(s.flags.hiding).toBe(true);
    // Whatever else a ham says gets it an answer and no confession, and can be said once.
    expect(pick(s, 'moo')).toEqual(['ask.hook1.moo', 'tell.hook1.moo']);
    expect(choices(s).map(c => c.id)).toEqual(['nothing', 'sorry', 'ears']);
    expect(pick(s, 'nothing')).toEqual(expect.arrayContaining(['own.wanted', 'in.dolors', 'ham.cries']));
    expect(pick(s, 'curing')).toEqual(['ask.hook2.curing', 'tell.hook2.curing', 'cure.no', 'cure.hush']);
    expect(pick(s, 'hand')).toEqual(expect.arrayContaining(['own.holding', 'own.other', 'in.fisher']));
    expect(pick(s, 'warm')).toEqual(expect.arrayContaining(['own.swallow', 'in.quim']));
    expect(pick(s, 'free')).toEqual(expect.arrayContaining(['own.me', 'own.fresh', 'pack.queue', 'pack.dark']));
    expect(s.flags).toMatchObject({ packed: true });
    expect(s.flags.hiding).toBeUndefined();

    // Nobody is there as long as nobody can be seen, and there is no way out through them.
    expect(visible(s)).not.toContain('dolors');
    play(s, 'use', 'street');
    expect(s.place).toBe('butcher');
    const seen = [...play(s, 'moan', 'sky'), ...pick(s, 'lawyer'), ...pick(s, 'all')];
    expect(s.weather).toBe('sun');
    expect(seen).toContain('tell.others.lawyer');
    expect(seen).toEqual(expect.arrayContaining(['air.see', 'air.we', 'air.others', 'air.bill', 'air.first']));
    for (const who of ['hamish', 'dolors', 'fisher', 'quim', 'granny', 'nuria', 'carme'] as const) expect(visible(s)).toContain(who);

    // The two who meant it go first, and properly.
    expect(play(s, 'use', 'steak')).toEqual(['steak.first']);
    expect(s.talk).toBeNull();
    expect(play(s, 'talk', 'dolors')).toEqual(['got.bread']);
    expect(play(s, 'talk', 'fisher')).toEqual(['got.tomato']);
    expect(play(s, 'give', 'nuria', 'bread')).toEqual(['veg.dry']);
    // His hands need no telling by now.
    expect(join(s, 'bread', 'tomato')).toEqual(['third.hands', 'third.dry']);
    expect(play(s, 'give', 'carme', 'rubbed')).toEqual(['veg.nooil']);
    expect(play(s, 'talk', 'granny')).toEqual(['got.oil']);
    expect(join(s, 'rubbed', 'goodoil')).toEqual(['third.oil', 'third.done']);
    expect(play(s, 'give', 'carme', 'sandwich')).toContain('veg.first');

    // This time slicing is right.
    expect(play(s, 'use', 'steak')).toEqual(['steak.now']);
    expect(pick(s, 'rub')).toContain('tell.steak.rub');
    expect(pick(s, 'whole')).toContain('whole.asking');
    const fed = pick(s, 'slice');
    // Everybody has some, and he had none and says so, and it is one of the two who puts food in his hand.
    const at = (line: string) => fed.indexOf(line as (typeof fed)[number]);
    expect(at('cut.hamish')).toBeGreaterThan(-1);
    expect(at('crumb.goon')).toBeGreaterThan(at('crumb.quim'));
    expect(at('crumb.smelled')).toBeGreaterThan(at('crumb.goon'));
    expect(at('crumb.half')).toBeGreaterThan(at('crumb.sits'));
    expect(fed.slice(-2)).toEqual(['tue.queue', 'tue.boat']);
    expect(s.place).toBe('square');
    expect(detained(s)).toBe(false);

    // The island is another one.
    expect(play(s, 'look', 'stall')).toEqual(['look.stallTuesday']);
    goTo(s, 'pub');
    expect(s.asked).toContain('news.round');
    goTo(s, 'square');
    expect(s.asked).toContain('news.tuesday');
    play(s, 'use', 'stall');
    expect(visible(s)).toContain('carme');
    expect(visible(s)).not.toContain('steak');
    goTo(s, 'harbour');
    moanUntil(s, 'sun');
    expect(play(s, 'look', 'poster')).toEqual(['look.posterTuesday']);
    expect(play(s, 'talk', 'captain')).not.toContain('tide.again');
  });

  it('can be left, closed and come back to at any moment, and always be finished', () => {
    for (let seed = 1; seed <= 80; seed++) {
      let s = ashore();
      s.place = 'pub';
      play(s, 'talk', 'quim');
      pick(s, 'one');
      pick(s, 'bye');
      goTo(s, 'square');
      play(s, 'use', 'stall', 'key');
      wander(s, seededRng(seed * 7919), seed * 3);
      // Nobody can be trusted to have closed the page between two sentences.
      s = restore(JSON.stringify(s)) ?? s;
      while (s.talk && !s.flags.done && choices(s).length && !/^(hook|steak)/.test(s.talk)) run(s, choose(s, choices(s).at(-1)!.id));
      if (s.flags.done) continue;
      while (s.talk) pick(s, s.talk === 'steak' ? 'slice' : HAM_SAYS[CALLERS[Number(s.talk.at(-1)) - 1]]);
      butchers(s);
      expect(s.flags.against, `seed ${seed}`).toBe(true);
    }
  });

  it('can be found by hints alone, from the tide to the captain', () => {
    const s = ashore();
    const given = new Set<string>();
    for (let i = 0; i < 60 && !s.flags.against; i++) {
      for (let asked = 0; asked < 3; asked++) {
        const beats = hint(s);
        said(beats).forEach(line => given.add(line));
        run(s, beats);
      }
      follow(s, step(s).move);
    }
    expect(s.flags.against).toBe(true);
    for (const id of ['key', 'shut', 'hide', 'hamHamish', 'hamDolors', 'hamFisher', 'hamQuim', 'air', 'loaf', 'chop', 'drop', 'third', 'veg', 'steak']) for (const which of ['', '2']) expect([...given]).toContain(`hint.${id}${which}`);
  });

  it('comes back as himself if the page was closed while he was a ham', () => {
    const s = restore(JSON.stringify(staged('butcher', 'fog', [...WASHED, 'sawButcher', 'hiding'], [])))!;
    expect(s.flags.hiding).toBeUndefined();
    run(s, act(s, 'use', 'hams'));
    expect(s.talk).toBe('hook1');
    const back = restore(JSON.stringify(s))!;
    expect(back.talk).toBe('hook1');
    pick(back, 'nothing');
    expect(back.talk).toBe('hook2');
  });

  it('never runs out of what the two at the door are owed', () => {
    const s = staged('butcher', 'sun', [...WASHED, 'sawButcher', 'packed', 'aired'], []);
    for (let i = 0; i < 3; i++) {
      for (const who of ['dolors', 'fisher', 'granny'] as const) play(s, 'talk', who);
      expect(s.items).toEqual(expect.arrayContaining<Item>(['bread', 'tomato', 'goodoil']));
      s.items = [];
    }
  });

  it('has the square\'s weather, and a head in it for everybody who speaks', () => {
    expect(INDOORS).toContain('butcher');
    for (const weather of Object.keys(SPITE) as Weather[]) {
      const s = staged('butcher', weather, [...WASHED, 'sawButcher'], []);
      play(s, 'moan', 'sky');
      expect(s.weather).toBe(SPITE[weather]);
    }
    for (const who of ['hamish', 'dolors', 'fisher', 'quim', 'granny', 'nuria', 'carme', 'lawyer', 'crowd', 'captain'] as const) expect(HEADS.butcher[who], who).toBeDefined();
    for (const spot of Object.keys(PLACES.butcher) as Spot[]) expect(PLACES.butcher[spot]!.box[2]).toBeGreaterThanOrEqual(44);
  });
});
