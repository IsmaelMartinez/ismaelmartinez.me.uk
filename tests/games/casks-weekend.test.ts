import { describe, it, expect } from 'vitest';
import { seededRng } from '../../src/games/engine/math';
import { hint, step } from '../../src/games/casks/hints';
import { HEADS, INDOORS, PLACES, type Spot } from '../../src/games/casks/places';
import { SPITE, act, choices, choose, handle, restore, run, visible, type Flag, type Item, type Story, type Weather } from '../../src/games/casks/story';
import { nextOf } from '../../src/games/casks/weekend';
import { finish, follow, goTo, moanUntil, onward, pick, play, said, staged, wander } from './casks-play';

/** The tea drunk in the booth, and the rest of the island still to do. */
const TEA: Flag[] = ['cowGone', 'quest', 'sawHarbour', 'invited', 'courted'];
const after = (items: Item[] = ['empty', 'full', 'towel', 'list', 'boot', 'oil', 'button']): Story => staged('harbour', 'sun', TEA, items);
/** What is only ever said about it by whoever has begun it. */
const ABOUT = /^(case|dig|hinge|four|aboard|tip|waiter)\.|\.(unpacked|staying|fisher3|captainCoat|boothCoat)$|^(sail\.(monday|missed)|booth\.coat|pend\.case|hint\.(sand|hinge|four|oiled|tip|unpack)2?)$/;

/** Everything from the number on the boat to where the captain can put it down. */
function fetch(s: Story, tip: 'pound' | 'tomato' = 'tomato'): void {
  for (let i = 0; i < 40 && !s.items.includes('case'); i++) {
    if (s.talk) pick(s, choices(s).at(-1)!.id);
    if (!s.asked.includes('captain.case')) {
      if (!s.asked.includes('wreck')) {
        goTo(s, 'beach');
        moanUntil(s, 'sun', 'rain', 'wind');
        play(s, 'look', 'wreck');
      }
      goTo(s, 'harbour');
      moanUntil(s, 'sun', 'fog', 'wind');
      play(s, 'talk', 'captain');
      pick(s, 'case');
      if (s.talk) pick(s, 'bye');
    } else if (!s.flags.dug) {
      goTo(s, 'beach');
      moanUntil(s, 'wind');
    } else if (!s.flags.sawWreck && s.items.includes('four')) {
      goTo(s, 'beach');
      moanUntil(s, 'sun', 'rain', 'wind');
      play(s, 'use', 'wreck', 'four');
    } else if (!s.flags.sawWreck && !s.asked.includes('hinge')) {
      goTo(s, 'beach');
      moanUntil(s, 'sun', 'rain', 'wind');
      play(s, 'use', 'wreck');
    } else if (!s.flags.sawWreck) {
      goTo(s, 'harbour');
      moanUntil(s, 'sun', 'wind', 'fog');
      play(s, 'talk', 'fisher');
      pick(s, 'hinge');
      if (s.talk) pick(s, 'bye');
    } else {
      if (!s.items.includes(tip)) {
        goTo(s, 'harbour');
        play(s, 'take', 'tomatoes');
      }
      goTo(s, 'wreck');
      play(s, 'give', 'waiter', tip);
    }
  }
  expect(s.items).toContain('case');
}

function home(s: Story): void {
  goTo(s, 'harbour');
  moanUntil(s, 'rain');
  if (s.talk) pick(s, 'bye');
  if (!s.flags.weekend) play(s, 'give', 'booth', 'case');
  expect(s.flags.weekend).toBe(true);
}

describe('Two Casks: the weekend', () => {
  it('plays from the number on a boat to three cups', () => {
    const s = after();
    // Nothing is asked of him that he has not looked at.
    play(s, 'talk', 'captain');
    expect(choices(s).map(c => c.id)).not.toContain('case');
    pick(s, 'home');
    pick(s, 'bye');
    goTo(s, 'beach');
    expect(play(s, 'look', 'wreck')).toEqual(['look.wreckHome']);
    goTo(s, 'harbour');
    moanUntil(s, 'sun');
    play(s, 'talk', 'captain');
    expect(pick(s, 'case')).toEqual(['ask.captain.case', 'tell.captain.case', 'case.left', 'case.round', 'case.raining']);
    pick(s, 'bye');

    // The hatch is under the beach, and there is one who can shift a beach.
    goTo(s, 'beach');
    expect(s.weather).not.toBe('wind');
    expect(play(s, 'look', 'wreck')).toEqual(['look.wreckSand']);
    expect(play(s, 'use', 'wreck')).toEqual(['use.wreckSand']);
    expect(play(s, 'use', 'wreck', 'empty')).toEqual(['wreck.cask']);
    moanUntil(s, 'rain');
    expect(play(s, 'moan', 'sky')).toEqual(expect.arrayContaining(['dig.wind', 'dig.chair']));
    expect(visible(s)).not.toContain('chair');
    moanUntil(s, 'sun');
    expect(play(s, 'look', 'chair')).toEqual(['look.chairBack']);
    expect(play(s, 'look', 'chair')).not.toEqual(['look.chairBack']);

    // The hinge, and who would want to help.
    expect(play(s, 'use', 'wreck')).toEqual(['use.wreckHinge']);
    s.items.push('goodoil');
    expect(play(s, 'use', 'wreck', 'oil')).toEqual(['hinge.oil']);
    expect(play(s, 'use', 'wreck', 'goodoil')).toEqual(['hinge.good']);
    expect(s.items).toEqual(expect.arrayContaining(['oil', 'goodoil']));
    goTo(s, 'harbour');
    play(s, 'talk', 'fisher');
    expect(pick(s, 'hinge')).toEqual(['ask.fisher.hinge', 'tell.fisher.hinge', 'hinge.kept', 'hinge.four', 'hinge.care', 'hinge.fight']);
    pick(s, 'bye');
    expect(s.items).toContain('four');
    goTo(s, 'beach');
    expect(play(s, 'use', 'wreck', 'four')).toEqual(expect.arrayContaining(['four.opens', 'four.thanks', 'aboard.laid', 'aboard.him']));
    expect(s.place).toBe('wreck');
    expect(s.items).not.toContain('four');

    // He wants a tip, and he can give change.
    expect(play(s, 'take', 'case')).toEqual(['take.case']);
    expect(play(s, 'talk', 'waiter')).toEqual(['talk.waiter', 'waiter.snip', 'waiter.says']);
    expect(play(s, 'give', 'waiter', 'button')).toEqual(['show.waiter.button']);
    expect(play(s, 'give', 'case', 'boot')).toEqual(['show.waiter.boot']);
    expect(s.items).not.toContain('case');
    s.items.push('pound');
    expect(play(s, 'give', 'waiter', 'pound')).toEqual(['tip.pound', 'tip.change', 'tip.case', 'tip.light']);
    // Dolors is owed that one.
    expect(s.items).toEqual(expect.arrayContaining(['pound', 'case']));
    expect(visible(s)).not.toContain('case');
    expect(play(s, 'look', 'waiter')).toEqual(['look.waiterDone']);
    play(s, 'use', 'hatch');
    expect(s.place).toBe('beach');
    expect(play(s, 'look', 'wreck')).toEqual(['look.wreckOpen']);

    // It is not for opening on a quay.
    goTo(s, 'harbour');
    moanUntil(s, 'sun');
    delete s.flags.courted;
    expect(play(s, 'give', 'captain', 'case')).toEqual(['show.captain.case']);
    expect(s.items).toContain('case');
    // And with him in there already, she is not one to wait for the weather.
    s.flags.courted = true;
    expect(play(structuredClone(s), 'give', 'captain', 'case').slice(0, 3)).toEqual(['case.sees', 'case.pours', 'case.here']);
    moanUntil(s, 'rain');
    expect(play(s, 'give', 'booth', 'case')).toEqual([
      'case.here', 'case.quiet', 'case.bigger', 'case.opens', 'case.both', 'case.ticket', 'case.stirs', 'case.use', 'case.time', 'case.beach', 'case.missed', 'case.stamp',
      'case.pity', 'case.kettle', 'case.you', 'case.way'
    ]);
    expect(s.items).not.toContain('case');
    expect(play(s, 'look', 'booth')).toEqual(['look.boothCoat']);
    expect(play(s, 'talk', 'booth')).toEqual(['booth.coat']);
    expect(play(s, 'talk', 'booth')).not.toEqual(['booth.coat']);
    moanUntil(s, 'sun');
    expect(play(s, 'look', 'captain')).toEqual(['look.captainCoat']);
    goTo(s, 'wreck');
    expect(play(s, 'look', 'waiter')).toEqual(['look.waiterMonday']);

    // And it pays on the way out.
    s.place = 'harbour';
    finish(s);
    expect(s.flags.done).toBe(true);
  });

  it('takes a tomato as well, and rubs it as it should be rubbed', () => {
    const s = after();
    fetch(s, 'tomato');
    expect(s.asked).toContain('tipped');
    expect(s.count.spare).toBe(0);
    // The roll stays red, the notice stays straight, and it is only him who minds.
    expect(s.asked).toContain('rubbed');
    play(s, 'use', 'notice');
    expect(s.asked).toContain('straight');
    home(s);
  });

  it('can be begun with one foot on the gangway, and the boat waits', () => {
    const gone: Flag[] = [...TEA, 'bill', 'hat', 'pancetta', 'down', 'sawPub', 'sawSquare', 'sawHill', 'crossed', 'angels', 'sent', 'sawHouse', 'given', 'washed', 'tide', 'sawButcher', 'packed', 'aired', 'vegFed', 'against'];
    const s = staged('harbour', 'sun', gone, ['full', 'boot', 'table', 'tenner']);
    play(s, 'talk', 'captain');
    expect(s.talk).toBe('leaving');
    expect(choices(s).map(c => c.id)).toEqual(['all', 'case', 'else', 'not']);
    expect(pick(s, 'case')).toContain('case.raining');
    expect(s.talk).toBeNull();
    expect(s.flags.done).toBeUndefined();
    // Now she has something of her own on the list of what he has not seen to.
    play(s, 'talk', 'captain');
    expect(choices(s).map(c => c.id)).toEqual(['all', 'else', 'not']);
    expect(pick(s, 'not')).toContain('pend.case');
    fetch(s);
    home(s);
    moanUntil(s, 'sun');
    play(s, 'talk', 'captain');
    expect(pick(s, 'all')).toContain('sail.many');
    const away = [...pick(s, 'all'), ...onward(s)];
    const at = (line: string) => away.indexOf(line as (typeof away)[number]);
    expect(at('sail.monday')).toBe(at('sail.1974') + 1);
    expect(at('sail.missed')).toBe(at('sail.monday') + 1);
    expect(away).toContain('bye.fisher3');
    expect(away).not.toContain('bye.fisher');
    expect(s.flags.done).toBe(true);
  });

  it('is never mentioned to whoever has not asked', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = after();
      s.asked.push('captain.case.never');
      const heard: string[] = [];
      const rng = seededRng(seed * 7919);
      for (let i = 0; i < 160; i++) {
        const spots = visible(s);
        const options = s.talk ? choices(s).filter(c => c.id !== 'case') : [];
        const beats = s.talk ? choose(s, options[Math.floor(rng() * options.length)].id) : act(s, (['look', 'use', 'talk', 'moan'] as const)[Math.floor(rng() * 4)], spots[Math.floor(rng() * spots.length)]);
        heard.push(...said(beats));
        run(s, beats);
      }
      expect(heard.filter(l => ABOUT.test(l))).toEqual([]);
    }
    const s = after();
    finish(s);
    expect(s.asked).not.toContain('captain.case');
  });

  it('can be left, closed and come back to at any moment, and both stories always finish', () => {
    for (let seed = 1; seed <= 80; seed++) {
      let s = after();
      s.asked.push('wreck', 'captain.home', 'captain.case');
      if (seed % 3 === 1) Object.assign(s.flags, { dug: true });
      if (seed % 3 === 2) {
        Object.assign(s.flags, { dug: true, sawWreck: true });
        s.place = 'wreck';
      }
      wander(s, seededRng(seed * 104729), 20 + seed * 2);
      s = restore(JSON.stringify(s)) ?? s;
      if (s.talk === 'tomato') pick(s, 'rub');
      while (s.talk) pick(s, s.talk === 'quim' && s.duel.excuse ? 'um' : s.talk === 'dolors' ? (s.duel.excuse === 'final' ? 'pay' : 'um') : s.talk === 'troll' && s.flags.crossed ? 'enough' : choices(s).at(-1)!.id);
      if (!s.flags.weekend) {
        fetch(s);
        home(s);
      }
      finish(s);
      expect(s.flags.done).toBe(true);
    }
  });

  it('comes back to him where he left it, in the wreck with the case on his arm', () => {
    const s = after();
    fetch(s);
    expect(s.place).toBe('wreck');
    const back = restore(JSON.stringify(s))!;
    expect(back).toEqual(s);
    expect(back.items).toContain('case');
    home(back);
  });

  it('is finished by whoever does no more than the hints say, and does not hold up whoever would rather not', () => {
    const s = after();
    s.asked.push('wreck', 'captain.home', 'captain.case');
    const heard = new Set<string>();
    for (let i = 0; i < 60 && !s.flags.weekend; i++) {
      const id = nextOf(s);
      if (!['beach', 'harbour', 'wreck'].includes(s.place)) goTo(s, 'harbour');
      const now = step(s);
      // In the middle of a word with somebody, that comes first.
      if (!s.talk) expect(now.hint).toBe(id);
      const nudge = hint(s);
      said(nudge).forEach(l => heard.add(l));
      run(s, nudge);
      follow(s, now.move);
      // A nudge is about one thing at a time, and he may hear the next one from the start.
      for (const key of Object.keys(s.count)) if (key.startsWith('hint.')) delete s.count[key];
    }
    expect(s.flags.weekend).toBe(true);
    for (const id of ['sand', 'hinge', 'four', 'oiled', 'tip', 'unpack']) expect([...heard]).toContain(`hint.${id}`);

    // Told in plain words, he is left to it, and the next hint is about the hat again.
    const other = after();
    other.asked.push('wreck', 'captain.home', 'captain.case');
    for (let i = 0; i < 2; i++) run(other, hint(other));
    expect(other.count['hint.sand2']).toBe(1);
    expect(step(other).hint).not.toBe('sand');
  });

  it('has everything in the saloon within reach, an answer to everything, and a way out in every weather', () => {
    expect(INDOORS).toContain('wreck');
    for (const weather of Object.keys(SPITE) as Weather[]) {
      for (const tipped of [false, true]) {
        const s = staged('wreck', weather, [...TEA, 'dug', 'sawWreck'], ['tomato', 'pound', 'towel']);
        if (tipped) s.asked.push('tipped');
        const spots = visible(s);
        expect(spots.includes('case')).toBe(!tipped);
        for (const spot of spots) {
          expect(PLACES.wreck[spot as Spot]).toBeDefined();
          for (const verb of ['look', 'take', 'use', 'talk', 'moan'] as const) expect(said(act(structuredClone(s), verb, spot)).length + Number(spot === 'hatch' && verb === 'use'), `${verb} ${spot}`).toBeGreaterThan(0);
        }
        play(s, 'use', 'hatch');
        expect(s.place).toBe('beach');
      }
    }
    expect(HEADS.wreck.crab).toBeDefined();
    const s = after(['case', 'four']);
    expect(said(handle(s, 'use', 'case'))).toEqual(['use.case']);
    expect(said(handle(s, 'look', 'four'))).toEqual(['item.four.look']);
  });
});
