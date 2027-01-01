/** What happens between the words up the hill: that it is asked for, in its order, and that nothing is lost by it. */
import { describe, expect, it } from 'vitest';
import { fetchPast } from '../../src/games/casks/later';
import { actFor, PLAYS } from '../../src/games/casks/acting';
import { VERSES } from '../../src/games/casks/beats';
import { callerIn } from '../../src/games/casks/butcher-art';
import { dodge, keepOff, onlookers, type Box } from '../../src/games/casks/clear';
import { KNOCKS } from '../../src/games/casks/knocks';
import { LINES } from '../../src/games/casks/lines';
import type { LineKey } from '../../src/games/casks/lines/en';
import { HEADS, MARK, W, WIDTH } from '../../src/games/casks/places';
import { ARM_OUT, reachAt } from '../../src/games/casks/porthole';
import { directed } from '../../src/games/casks/render';
import { SHOUTS, VIEW } from '../../src/games/casks/spyglass';
import { act, choose, run, type Beat, type Story } from '../../src/games/casks/story';
import { wake } from '../../src/games/casks/uphill';
import { staged } from './casks-play';

// What is past the bridge comes by itself in the game, and has to be here for this.
await fetchPast();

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
    s.count.ended = 1;
    const first = act(s, 'use', 'ferry');
    run(s, first);
    const list = [...told(first), ...(s.talk === 'leaving' ? told(choose(s, 'all')) : [])];
    expect(list.indexOf('(shows)')).toBe(list.indexOf('sail.declare') - 1);
    expect(list).toContain('sail.looks');
  });

  it('keeps everybody who speaks at the meal in the picture, whoever has just come in at the door', () => {
    const s = staged('butcher', 'sun', ['cowGone', 'quest', 'hat', 'down', 'crossed', 'aired']);
    s.asked.push('steak.slice');
    const paco = { x: 768, y: 326 };
    for (const line of Object.keys(LINES.en).filter(k => /^(crumb|tue)\./.test(k)) as LineKey[]) {
      // The nearest of them sits at 316, and the last of them where he stands himself.
      expect(directed(s, paco, line, 1), line).toBe(WIDTH.butcher - W);
    }
    expect(WIDTH.butcher - W).toBeLessThan(618 - 60);
  });

  it('has both angels in one picture for as long as they are talking, however short the words are', () => {
    const s = staged('still', 'sun', ['cowGone', 'quest', 'hat', 'down', 'crossed', 'angels']);
    const lines = (Object.keys(LINES.en) as LineKey[]).filter(k => /^(wake|drink)\./.test(k));
    const at = new Set(lines.map(line => directed(s, { x: 684, y: 326 }, line, 1)));
    expect(at.size).toBe(1);
    const [left] = at;
    for (const who of ['gordon', 'remei'] as const) {
      expect(HEADS.still[who]![0]).toBeGreaterThan(left! + 40);
      expect(HEADS.still[who]![0]).toBeLessThan(left! + W - 40);
    }
  });

  it('puts him on a mark that is on nobody before the sun comes in', () => {
    for (const [who, [x]] of Object.entries(HEADS.butcher).filter(([who]) => who !== 'crowd')) expect(Math.abs(x - MARK[0]), who).toBeGreaterThan(44);
  });

  it('lets nobody come in at the shop door who is on a hook already', () => {
    const s = staged('butcher', 'fog', ['cowGone', 'quest', 'hat', 'down', 'crossed']);
    const caller = (line: LineKey | null, age = 0) => callerIn({ story: s, line: line && { key: line, age }, still: false });
    expect(caller(null)).toBe('hamish');
    expect(caller('hide.up')).toBeNull();
    expect(caller('own.shove', 2)).toBeNull();
    s.asked.push('ham.hamish');
    expect(caller(null)).toBe('dolors');
    expect(caller('own.up')).toBeNull();
  });

  it('has the arm out of the porthole take the cup away and bring it back dry', () => {
    const table = [470, 250] as const;
    expect(reachAt('sail.knock', 1, false, table)).toBeNull();
    expect(reachAt('sail.arm', 0.5, false, table)).toMatchObject({ mug: table, held: false });
    const drying = reachAt('sail.arm', 2.5, false, table)!;
    expect(drying).toMatchObject({ rubs: true, held: true });
    expect(drying.mug).not.toEqual(table);
    expect(reachAt('sail.arm', ARM_OUT, false, table)).toMatchObject({ mug: table, held: false });
    // Two knocks, a wait, and two that nobody on deck has given.
    expect(KNOCKS.back).toHaveLength(KNOCKS.his.length);
    expect(KNOCKS.back[0]).toBeGreaterThan(KNOCKS.his[1] + 0.5);
  });

  it('asks to go on only once what there is to see has been seen', () => {
    for (const [line, seconds] of Object.entries(PLAYS)) {
      expect(LINES.en, line).toHaveProperty([line]);
      expect(seconds, line).toBeGreaterThan(1);
    }
    expect(PLAYS['sail.arm']).toBeGreaterThanOrEqual(ARM_OUT);
    expect(PLAYS['sail.knock']).toBeGreaterThan(KNOCKS.back[1]);
  });

  it('keeps words off what is seen through a telescope, and off the faces of those who only look on', () => {
    const paco = { x: 262, y: 316 };
    const ship = staged('deck', 'sun', ['cowGone', 'quest', 'hat', 'down', 'crossed']);
    const frame: Box = [0, 0, 640, 360];
    for (const line of SHOUTS) {
      const [x, y, w, h] = dodge([10, 90, 330, 60], keepOff(ship, line, false, paco), frame);
      expect(x >= VIEW.x + VIEW.r || y + h <= VIEW.y - VIEW.r || y >= VIEW.y + VIEW.r || x + w <= VIEW.x - VIEW.r, line).toBe(true);
    }
    expect(keepOff(ship, 'sail.arm', false, paco)).toHaveLength(0);
    const home = staged('pub', 'sun', ['cowGone', 'quest']);
    home.away = true;
    expect(keepOff(home, 'mean.sent', false, paco)).toHaveLength(1);
    expect(keepOff(home, 'mean.soup', false, paco)).toHaveLength(0);
    const bar = staged('pub', 'sun', ['cowGone', 'quest']);
    bar.talk = 'quim';
    expect(onlookers(bar, null)).toContain('dolors');
    const shop = staged('butcher', 'fog', ['cowGone', 'quest', 'hat', 'down', 'crossed', 'hiding']);
    shop.asked.push('ham.hamish', 'ham.dolors');
    expect([...onlookers(shop, null)].sort()).toEqual(['dolors', 'hamish']);
  });
});
