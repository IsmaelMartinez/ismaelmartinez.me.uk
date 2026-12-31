import { beforeAll, describe, it, expect } from 'vitest';
import { fetchPast } from '../../src/games/casks/later';
import { EXCUSES, choose, act, run, type Flag, type Item, type Story } from '../../src/games/casks/story';
import { sailAway } from '../../src/games/casks/ferry';
import { step } from '../../src/games/casks/hints';
import { en } from '../../src/games/casks/lines/en';
import { keepOff } from '../../src/games/casks/clear';
import { W, WIDTH } from '../../src/games/casks/places';
import { mouthOf } from '../../src/games/casks/render';
import { gapAt } from '../../src/games/casks/spyglass';
import { play, said, staged } from './casks-play';

const UP: Flag[] = ['cowGone', 'quest', 'bill', 'hat', 'pancetta', 'down', 'sawHarbour', 'sawPub', 'sawSquare', 'sawHill', 'sawStill', 'sawHouse', 'crossed', 'troll', 'angels', 'sent'];
const table = (count: Record<string, number>, items: Item[] = ['plate']): Story => Object.assign(staged('house', 'sun', [...UP], items), { count: { ...count } });
const FED: Flag[] = [...UP, 'given', 'pegged', 'washed', 'lastNight', 'slept', 'sawButcher', 'packed', 'aired', 'against'];

// The glass is among the pictures that come after the first beach.
beforeAll(fetchPast);

describe('Two Casks: dinner', () => {
  it('has something else in the way of every plate, and always a way round it', () => {
    const t = table({ ate: 1, ferran: 1, emptied: 2 });
    expect(play(t, 'give', 'ferran', 'plate')).toEqual(['ferran.looking', 'ferran.watched']);
    expect(play(t, 'give', 'ferran', 'plate')).toEqual(['ferran.looking2']);
    expect(t.items).toContain('plate');
    expect(step(t).move).toMatchObject({ verb: 'moan', spot: 'soup' });
    expect(play(t, 'moan', 'soup').at(-1)).toBe('war.away');
    expect(play(t, 'give', 'ferran', 'plate')).toContain('plate.clean3');
    expect(t.items).not.toContain('plate');
    // She is back.
    expect(t.asked).not.toContain('far.off');
  });

  it('goes to the war as ever when there is nothing to be got past her', () => {
    expect(play(table({ ate: 1 }), 'moan', 'soup')).not.toContain('war.away');
    expect(play(table({ ate: 1, ferran: 1 }, []), 'moan', 'soup')).not.toContain('war.away');
  });

  it('is waiting with the ladle for whoever gets up in the middle of it', () => {
    const s = table({ ate: 1, emptied: 1, questions: 1 }, []);
    expect(play(s, 'use', 'front')[0]).toMatch(/^front\.walk/);
    expect(s.place).toBe('hill');
    expect(play(s, 'use', 'gate')).toEqual(['gate.room', 'serve.2']);
    expect(s.items).toContain('plate');
    // A question that is owed comes first, or it would be lost.
    const owed = Object.assign(staged('hill', 'sun', UP, []), { count: { emptied: 1 } });
    expect(play(owed, 'use', 'gate')).toEqual(['gate.owed']);
    expect(owed.items).not.toContain('plate');
  });

  it('finds another note in every other place', () => {
    const s = table({ ate: 1 });
    const notes = (['clock', 'telescope', 'clock'] as const).map(spot => play(s, 'give', spot, 'plate').join());
    expect(new Set(notes).size).toBe(3);
  });

  it('goes on at the sink with what she has not said yet, and says why each answer wins', () => {
    const s = table({}, []);
    s.asked.push('avia.table');
    s.answers = [...EXCUSES];
    const put = new Set<string>();
    for (let bout = 0; bout < 3; bout++) {
      if (!s.talk) play(s, 'talk', 'avia');
      for (let i = 0; i < 3; i++) {
        const now = s.duel.excuse!;
        expect(put, `${bout} ${i}`).not.toContain(now);
        put.add(now);
        run(s, choose(s, EXCUSES.find(e => e !== now)!));
        if (!s.talk) break;
      }
    }
    expect(put.size).toBe(6);
    const hits = EXCUSES.map(e => en[`scr.hit.${e}`]);
    expect(new Set(hits).size).toBe(6);
  });

  it('stops the clock once, and for the one thing', () => {
    const stops = Object.entries(en).filter(([k, v]) => /^(plate|tell|sink|war|av|scr|serve|gate|front)\./.test(k) && /clock stops/i.test(v));
    expect(stops.map(([k]) => k)).toEqual(['sink.clock']);
  });
});

describe('Two Casks: the third row', () => {
  it('has them at the sink, eating in company, and sends him to the telescope', () => {
    const s = staged('hill', 'sun', FED, ['table', 'full']);
    expect(play(s, 'use', 'gate')).toEqual(['comp.table', 'comp.proud', 'comp.quiet', 'comp.fork', 'comp.look']);
  });

  it('holds round the one who is not in it, and he hears that it does', () => {
    const s = staged('house', 'sun', FED, ['table', 'full']);
    const heard = play(s, 'look', 'telescope');
    expect(heard.slice(0, 5)).toEqual(['gap.up', 'gap.arms', 'gap.shout', 'gap.back', 'gap.holds']);
    expect(heard.at(-1)).toBe('gap.eye');
    // Once, whichever way he looks through it.
    expect(play(s, 'use', 'telescope')).toEqual(['gap.after']);
    expect(play(s, 'look', 'telescope')).toEqual(['gap.after2']);
    // Nobody waves from the quay unless he has been seen not to be there.
    expect(said(sailAway(s))).toContain('bye.gap');
    expect(said(sailAway(staged('harbour', 'sun', FED, ['table', 'full'])))).not.toContain('bye.gap');
  });

  it('is not there to be seen before they have all sat down to it', () => {
    const early = staged('house', 'sun', FED.filter(f => f !== 'against'), ['full']);
    expect(said(act(early, 'look', 'telescope'))).not.toContain('gap.up');
  });

  it('keeps the words off the glass', () => {
    const s = staged('house', 'sun', FED, ['table']);
    expect(gapAt('gap.holds')).toBe(true);
    expect(keepOff(s, 'gap.holds', false, { x: 904, y: 324 })).toHaveLength(1);
    expect(gapAt('gap.still')).toBe(false);
    // And she who shouts from inside it is beside it.
    const [x] = keepOff(s, 'gap.shout', false, { x: 904, y: 324 })[0];
    const at = mouthOf('nuria', s, { x: 904, y: 324 }, false, WIDTH.house - W, 'gap.shout');
    expect(at.beside).toBe(true);
    expect(Math.abs(at.x - x)).toBeLessThan(24);
  });
});
