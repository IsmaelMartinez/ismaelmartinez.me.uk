import { describe, expect, it } from 'vitest';
import { CALLS, createTeller, createWall, LEAST, STALE } from '../../src/games/grandprix/tell';

const up = (t: ReturnType<typeof createTeller>, now: number): string => t.look(now)?.text ?? '';

describe('whose the one line for words is', () => {
  it('lets what is due now cut in, and gives a line that had hardly begun its turn afterwards', () => {
    const t = createTeller();
    t.tell(0, 'news', 'final lap');
    expect(up(t, 0)).toBe('final lap');
    t.tell(0.3, 'side', 'keep right');
    expect(up(t, 0.3)).toBe('keep right');
    expect(up(t, 3.4)).toBe('final lap');
    // Read already: it does not come back.
    t.tell(5, 'broke', 'wheel gone');
    expect(up(t, 5)).toBe('wheel gone');
    expect(up(t, 7.7)).toBe('');
  });
  it('lets what matters less wait, the best of it only, and yields early to something better', () => {
    const t = createTeller();
    t.tell(0, 'hint', 'boost');
    t.tell(0.1, 'praise', 'apex');
    t.tell(0.2, 'wall', 'pit now');
    t.tell(0.3, 'news', 'visit');
    expect(up(t, LEAST - 0.1)).toBe('boost');
    expect(up(t, LEAST)).toBe('pit now');
    expect(up(t, 9)).toBe('');
  });
  it('drops what is out of date, by the clock or because it is no longer so', () => {
    const t = createTeller();
    t.hold('duel', 'hold him off');
    t.tell(0, 'wall', 'pit now');
    expect(up(t, 0)).toBe('hold him off');
    t.hold('duel', '');
    expect(up(t, STALE + 0.1)).toBe('');
    let so = true;
    t.tell(10, 'wall', 'stuck behind', { so: () => so });
    expect(up(t, 10)).toBe('stuck behind');
    so = false;
    expect(up(t, 10.1)).toBe('');
  });
  it('has what is held up back once an interruption is over', () => {
    const t = createTeller();
    t.hold('tip', 'stop in the green');
    t.hold('wait', 'roll forward');
    expect(up(t, 0)).toBe('roll forward');
    t.hold('wait', '');
    t.tell(1, 'answer', 'too late');
    expect(up(t, 1)).toBe('too late');
    expect(up(t, 9)).toBe('stop in the green');
    // Nothing of praise or news over something that has to be done.
    t.tell(9, 'praise', 'apex');
    expect(up(t, 9)).toBe('stop in the green');
  });
  it('reports a line as seen once it has been up for long enough to be read, and never one that was not', () => {
    const t = createTeller();
    const seen: string[] = [];
    const ask = (now: number, name: string): void => t.tell(now, 'hint', name, { seen: () => seen.push(name) });
    // Out of date before its turn came.
    t.hold('duel', 'hold him off');
    ask(0, 'waiting');
    for (let now = 0; now < 4; now += 0.1) t.look(now);
    t.hold('duel', '');
    t.look(4.1);
    expect(seen).toEqual([]);
    // Cut off at once and never back.
    ask(10, 'cut');
    t.look(10);
    t.tell(10.2, 'broke', 'wheel gone');
    t.tell(10.4, 'wall', 'pit now');
    for (let now = 10.2; now < 20; now += 0.1) t.look(now);
    expect(seen).toEqual([]);
    ask(20, 'read');
    t.look(20 + LEAST - 0.1);
    expect(seen).toEqual([]);
    t.look(20 + LEAST);
    t.look(21.5);
    expect(seen).toEqual(['read']);
  });
  it('says another of the same kind in its place, and not after it', () => {
    const t = createTeller();
    t.tell(0, 'news', 'one');
    t.tell(0.1, 'news', 'two');
    expect(up(t, 0.1)).toBe('two');
    expect(up(t, 2.6)).toBe('');
  });
});

describe('what the pit wall puts into words', () => {
  it('is two calls a race at the most, and what the others do is a light at their row', () => {
    const wall = createWall();
    expect(['foePits', 'cameOut', 'tyresDone', 'stopEarly'].map(q => wall(q as 'foePits'))).toEqual(['row', 'stops', '', '']);
    expect(['stopOrNext', 'undercut', 'stopNow', 'foeCover'].filter(q => wall(q as 'undercut') === 'call')).toHaveLength(CALLS);
  });
});
