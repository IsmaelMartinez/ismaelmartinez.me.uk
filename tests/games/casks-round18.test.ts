/** What was slow, said twice or got nowhere when it was played: each of these was a complaint once. */
import { describe, expect, it } from 'vitest';
import { fetchPast } from '../../src/games/casks/later';
import { step } from '../../src/games/casks/hints';
import { createStuck, longAway, parting, thread } from '../../src/games/casks/question';
import { choices, restore, run, type Story } from '../../src/games/casks/story';
import { ASIDE, halves, paintTitle, planks } from '../../src/games/casks/title';
import { LINES } from '../../src/games/casks/lines';
import { EARLY, LATE, pick, play, said, staged } from './casks-play';

await fetchPast();

const HOUR = 3600_000;
const dining = (more: Partial<Story> = {}): Story => Object.assign(staged('house', 'sun', LATE.filter(f => f !== 'washed' && f !== 'against' && f !== 'given'), []), more);

describe('Two Casks: the thread after a break', () => {
  it('has Fernando say where they were on the beach that night, once, however soon it is', () => {
    const s = staged('night', 'sun', ['cowGone'], []);
    const beats = thread(s, 60_000);
    expect(said(beats)).toEqual(['back.night']);
    run(s, beats);
    expect(thread(s, 60_000)).toEqual([]);
  });
  it('has him ask himself where he was after a day of it, and never after dinner', () => {
    const s = staged('harbour', 'sun', ['quest'], []);
    expect(thread(s, 2 * HOUR)).toEqual([]);
    expect(longAway(2 * HOUR)).toBe(false);
    expect(longAway(30 * HOUR)).toBe(true);
    const beats = thread(s, 30 * HOUR);
    expect(said(beats)).toEqual(['back.lost']);
    run(s, beats);
    expect(thread(restore(JSON.stringify(s))!, 30 * HOUR)).toEqual([]);
  });
  it('has the hint button lit when he has said so, and until he gets on or asks', () => {
    for (const quest of [false, true]) {
      const stuck = createStuck();
      stuck.begin('bill', 30 * HOUR);
      // What he says to himself is over, which is no help to anybody.
      stuck.tried('bill', false);
      expect(stuck.is(quest)).toBe(true);
      stuck.tried('boot', false);
      expect(stuck.is(quest)).toBe(false);
      stuck.begin('bill', 30 * HOUR);
      stuck.helped();
      expect(stuck.is(quest)).toBe(false);
      stuck.begin('bill', HOUR);
      for (let i = 0; i < 11; i++) stuck.tried('bill', true);
      expect(stuck.is(quest)).toBe(false);
      stuck.tried('bill', true);
      expect(stuck.is(quest)).toBe(quest);
    }
  });
  it('interrupts nobody', () => {
    expect(thread(Object.assign(staged('harbour', 'sun', ['quest'], []), { talk: 'captain' }), 90 * HOUR)).toEqual([]);
  });
});

describe('Two Casks: taps that got nowhere', () => {
  it('takes a press on the picture for goodbye where there is nothing else to say', () => {
    const s = Object.assign(staged('hill', 'sun', LATE, []), { talk: 'ramon' }) as Story;
    expect(choices(s).length).toBeGreaterThan(1);
    expect(parting(s)).toBeNull();
    s.asked = choices(s).map(c => `ramon.${c.id}`);
    s.talk = null;
    expect(parting(s)).toBeNull();
    // Whoever has nothing left but that.
    const alone = [...['captain', 'fisher', 'hamish', 'granny', 'mum']].map(talk => Object.assign(staged(talk === 'granny' ? 'pub' : talk === 'hamish' ? 'square' : 'harbour', 'sun', EARLY, []), { talk }) as Story);
    for (const a of alone) for (let i = 0; i < 60 && a.talk && choices(a).some(c => c.id !== 'bye'); i++) pick(a, choices(a).find(c => c.id !== 'bye')!.id);
    const last = alone.filter(a => a.talk && choices(a).length === 1);
    for (const a of last) expect(parting(a)).toBe(choices(a)[0].id === 'bye' ? 'bye' : null);
    expect(last.length).toBeGreaterThan(0);
  });
  it('has her stand up to him at the sink itself, and not only when she is asked', () => {
    const s = dining({ asked: ['avia.table'] });
    expect(play(s, 'use', 'basin')).toContain('use.basinAsk');
    expect(s.talk).toBe('washing');
    expect(s.duel.excuse).not.toBeNull();
  });
  it('says the notice on the door of the pub once, and is brief about it after', () => {
    const s = staged('harbour', 'sun', ['quest'], []);
    expect(play(s, 'use', 'door')).toEqual(['door.rule', 'door.shoe']);
    expect(play(s, 'use', 'door')).toEqual(['door.again']);
  });
});

describe('Two Casks: said in the same words', () => {
  it('rings her button in two ways', () => {
    const s = staged('shop', 'sun', ['quest'], ['button']);
    s.place = 'harbour';
    expect(play(s, 'give', 'shop', 'button')).toEqual(['give.shopButton']);
    expect(play(s, 'give', 'shop', 'button')).toEqual(['give.shopButton2']);
  });
  it('sees something else at the second look at the tower, once somebody is on top of it as well', () => {
    for (const asked of [[], ['gap']]) {
      const s = Object.assign(staged('square', 'sun', LATE, []), { asked });
      const [first, second, third] = [0, 1, 2].map(() => play(s, 'look', 'tower').join());
      expect(second).not.toBe(first);
      expect(third).toBe(first);
    }
  });
  it('offers him another helping in her own words each time', () => {
    const s = dining({ items: ['plate'], count: { emptied: 1 } });
    const asked = [0, 1, 2, 3].map(n => {
      s.count = { ...s.count, emptied: n + 1 };
      s.items = [];
      s.talk = null;
      return play(s, 'talk', 'avia')[0];
    });
    expect(asked).toEqual(['avia.ask', 'avia.ask2', 'avia.ask3', 'avia.ask4']);
  });
  it('says the plate goes to the same man again, where it does', () => {
    const s = dining({ items: ['plate'], count: { ate: 1, ferran: 1 }, asked: ['far.off'] });
    expect(step(s)).toMatchObject({ hint: 'ferran', plain: 'hint.ferran3' });
    s.count = { ate: 1 };
    expect(step(s)).toMatchObject({ hint: 'ferran' });
    expect(step(s).plain).toBeUndefined();
  });
});

describe('Two Casks: the name of it', () => {
  /** Where anything is painted. */
  const painted = (title: string, back: boolean) => {
    const boxes: number[][] = [];
    let ox = 0;
    let oy = 0;
    const ctx = {
      canvas: { width: 320, height: 180 }, fillStyle: '', save: () => undefined, restore: () => undefined,
      getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: ox, f: oy }), setTransform: (...m: number[]) => void ([, , , , ox, oy] = m),
      fillRect: (x: number, y: number, w: number, h: number) => void boxes.push([x, y, x + w, y + h])
    };
    paintTitle({ width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement, title, back);
    const all = (i: number) => boxes.map(b => b[i]);
    return { left: Math.min(...all(0)), right: Math.max(...all(2)), foot: Math.max(...all(3)) };
  };
  it('goes to the corner of the sky for whoever comes back, in all three languages, and stays where it was for a beginner', () => {
    for (const lang of ['en', 'es', 'cat'] as const) {
      const title = LINES[lang]['ui.title'];
      const now = painted(title, true);
      expect(now.left, lang).toBeGreaterThanOrEqual(0);
      expect(now.right, lang).toBeLessThanOrEqual(ASIDE);
      expect(now.foot, lang).toBeLessThan(90);
      expect(painted(title, false).right).toBeGreaterThan(200);
      expect(planks(halves(title)[1], 92).join(' ')).toBe(halves(title)[1]);
    }
  });
});
