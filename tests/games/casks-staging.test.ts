/** What happens between the words up the hill: that it is asked for, in its order, and that nothing is lost by it. */
import { describe, expect, it } from 'vitest';
import { actFor } from '../../src/games/casks/acting';
import { VERSES } from '../../src/games/casks/beats';
import type { LineKey } from '../../src/games/casks/lines/en';
import { act, choose, run, type Beat, type Story } from '../../src/games/casks/story';
import { wake } from '../../src/games/casks/uphill';
import { staged } from './casks-play';

/** Words and changes to the picture, in the order they come. */
const told = (beats: Beat[]): string[] => beats.flatMap(b => ('line' in b ? [b.line as string] : b.cue ? [`(${b.cue})`] : []));
const between = (list: string[], from: string, to: string): string[] => list.slice(list.indexOf(from) + 1, list.indexOf(to));

const bout = (excuse: string, right: number, wrong: number): Story =>
  Object.assign(staged('hill', 'sun', ['cowGone', 'quest', 'hat', 'down', 'sawHill', 'troll']), { talk: 'troll', verses: [...VERSES], duel: { excuse, right, wrong, song: [] } });

describe('Two Casks: staging', () => {
  it('gives every insult a gesture of its own', () => {
    const poses = VERSES.map(v => actFor(`cv.${v}` as LineKey));
    expect(poses).not.toContain('talk');
    expect(poses).not.toContain('rest');
    expect(new Set(poses).size).toBe(VERSES.length);
  });

  it('stops everything before the telephone, and lets him over once the troll is back', () => {
    const list = told(choose(bout('final', 4, 0), 'wait'));
    expect(between(list, 'cv.wait', 'mumcall.quiet')).toEqual(['(hush)']);
    expect(list.indexOf('mumcall.goes')).toBeLessThan(list.indexOf('mumcall.back'));
    expect(list.indexOf('(cross)')).toBeGreaterThan(list.indexOf('mumcall.cross'));
    expect(list.indexOf('mumcall.how')).toBeGreaterThan(list.indexOf('(cross)'));
  });

  it('has him say his piece in the water, and climb out of it afterwards', () => {
    const list = told(choose(bout('plate', 1, 2), 'sorry'));
    const from = list.indexOf('(dunk)');
    expect(from).toBeGreaterThan(list.indexOf('tro.lost'));
    expect(list[from + 1]).toMatch(/^burn\./);
    expect(list[from + 2]).toBe('(climb)');
  });

  it('puts both casks back where they were before anybody is introduced', () => {
    const s = staged('still', 'sun', ['cowGone', 'quest', 'hat', 'down', 'crossed', 'hung', 'stood']);
    s.items = [];
    const beats = wake();
    expect(told(beats).indexOf('(pack)')).toBeLessThan(told(beats).indexOf('wake.look'));
    run(s, beats);
    expect([...s.items].sort()).toEqual(['empty', 'full']);
    expect(s.flags.hung ?? s.flags.stood).toBeUndefined();
  });

  it('makes room on the quay for a table before it is looked at', () => {
    const s = staged('harbour', 'sun', ['cowGone', 'quest', 'hat', 'down', 'crossed', 'angels', 'sent', 'washed', 'against', 'given', 'courted'], ['full', 'table', 'tenner', 'ticket']);
    const first = act(s, 'use', 'ferry');
    run(s, first);
    const list = [...told(first), ...(s.talk === 'leaving' ? told(choose(s, 'all')) : [])];
    expect(list.indexOf('(shows)')).toBe(list.indexOf('sail.declare') - 1);
    expect(list).toContain('sail.looks');
  });
});
