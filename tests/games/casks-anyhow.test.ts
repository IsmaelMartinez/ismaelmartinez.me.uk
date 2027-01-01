/**
 * Anything, in any order: a player who wanders with no plan, closes the page in
 * the middle of a sentence and opens it in another language. Nothing may be
 * said that is not so, every hint can be done, and it can always be finished.
 */
import { describe, expect, it } from 'vitest';
import { hint, step } from '../../src/games/casks/hints';
import { LINES } from '../../src/games/casks/lines';
import { en, type LineKey } from '../../src/games/casks/lines/en';
import { asking, whereabouts } from '../../src/games/casks/question';
import { ITEMS, VERBS, act, begin, choices, choose, combine, createStory, handle, restore, visible, type Beat, type Item, type Story } from '../../src/games/casks/story';
import { seededRng } from '../../src/games/engine/math';
import { follow, obey } from './casks-play';

const has = (s: Story, item: string): boolean => (s.items as string[]).includes(item);
const hatted = (s: Story): boolean => !!s.flags.bill || ['nuria.night', 'list.read'].some(a => s.asked.includes(a));
/** What has to be so at the moment that a line is said. */
const SO: Partial<Record<LineKey, (s: Story) => boolean>> = {
  'take.under': s => s.weather === 'sun',
  'take.under2': s => s.weather !== 'sun',
  'use.ferry': s => has(s, 'button'),
  'use.ferry2': s => !has(s, 'button') && !has(s, 'tenner'),
  'use.ferry3': s => has(s, 'tenner'),
  'use.angels': s => has(s, 'empty') && has(s, 'full'),
  'use.angels2': s => has(s, 'empty') !== has(s, 'full'),
  'use.angels3': s => !has(s, 'empty') && !has(s, 'full'),
  'show.sea.empty': s => has(s, 'boot'),
  'show.sea.empty2': s => !has(s, 'boot'),
  'use.hill': hatted,
  'use.hill2': s => !hatted(s),
  'ask.mum.casks': s => !has(s, 'table'),
  'ask.mum.cask': s => has(s, 'table'),
  'ask.mum.money': s => !has(s, 'tenner'),
  'ask.mum.food': s => !s.flags.given && !s.asked.includes('avia.table'),
  'tell.angels.bye': s => s.weather === 'sun',
  'tell.angels.bye2': s => s.weather !== 'sun',
  'ui.where.quest': hatted,
  'hint.at.still': s => s.place !== 'still',
  'hint.at.butcher': s => s.place !== 'butcher',
  'hint.back': s => s.place !== 'house',
  'hint.back2': s => s.place !== 'house'
};
/** What is done at her table, and is no use to anybody who is not at it. */
const TABLED = ['dinner', 'eat', 'ferran', 'away', 'dog', 'sink'].flatMap(id => [`hint.${id}`, `hint.${id}2`]);

/** What a story is made of, with what is only kept in the order it came in put in one. */
const gist = (s: Story) => ({ place: s.place, weather: s.weather, items: [...s.items].sort(), flags: Object.keys(s.flags).filter(f => s.flags[f as keyof Story['flags']] && f !== 'hiding' && f !== 'pegged').sort(), asked: [...s.asked].sort(), count: s.count, turn: s.turn });

/** Goes at it for so many moves, and answers with the story, whatever has been done to it in between. */
function anyhow(seed: number, moves: number, seen: Set<string>): Story {
  const rng = seededRng(seed * 104729);
  const any = <T>(from: readonly T[]): T => from[Math.floor(rng() * from.length)];
  const lang = () => any(['en', 'es', 'cat'] as const);
  let tongue = lang();
  let s = createStory();
  const where = () => `seed ${seed}, in ${s.place}, ${s.weather}, with ${s.items}`;
  const reload = () => {
    const now = gist(s);
    const talking = s.talk;
    const back = restore(JSON.stringify(s));
    expect(back, where()).not.toBeNull();
    expect(gist(back!), where()).toEqual(now);
    // Either he is still talking to them, with the same to say, or he can go up to them again.
    if (talking && back!.talk) {
      expect(back!.talk, where()).toBe(talking);
      seen.add(`kept ${talking}`);
    }
    if (talking === 'steeple') expect(back!.talk, where()).toBe(talking);
    s = back!;
    tongue = lang();
    seen.add(tongue);
    checkLine(whereabouts(s));
  };
  const checkLine = (line: LineKey) => {
    expect(en[line], `${line}: ${where()}`).toBeTypeOf('string');
    // The others follow English, and where they have it they have something in it.
    const put = LINES[tongue][line] as string | undefined;
    if (put !== undefined) expect(put.trim(), `${tongue} ${line}`).not.toBe('');
    seen.add(line);
    if (SO[line]) expect(SO[line](s), `${line}: ${where()}`).toBe(true);
    if (TABLED.includes(line)) expect(s.place, line).toBe('house');
  };
  const go = (beats: Beat[]) => {
    expect(beats.length, where()).toBeGreaterThan(0);
    const put = s.talk;
    for (const beat of beats) {
      if ('change' in beat) beat.change(s);
      else checkLine(beat.line);
    }
    expect(new Set(s.items).size, where()).toBe(s.items.length);
    for (const item of s.items) expect(ITEMS, where()).toContain(item);
    if (s.talk && s.talk !== put) {
      expect(choices(s).length, `${s.talk}: ${where()}`).toBeGreaterThan(0);
      asking(s, null);
    }
  };
  // The same thing twice is the thing by itself, as it is on the page.
  const pair = (one: Item, two: Item): Beat[] => (one === two ? handle(s, 'use', one) : combine(s, one, two));
  const ask = () => {
    const goal = step(s);
    const { move } = goal;
    // It can be done here and now: it is there to be pressed, and he has what it takes.
    if ('spot' in move) {
      expect(s.talk ? [move.spot] : visible(s), `${goal.hint}: ${where()}`).toContain(move.spot);
      if ('item' in move && move.item) expect(s.items, `${goal.hint}: ${where()}`).toContain(move.item);
    }
    if ('say' in move) expect(choices(s).map(c => c.id), `${goal.hint}: ${where()}`).toContain(move.say);
    if ('self' in move) expect(s.items, `${goal.hint}: ${where()}`).toContain(move.self);
    go(hint(s));
  };
  go(begin());
  // Some of them have got a good way before they lose their heads.
  for (let i = (seed % 16) * 8; i > 0 && !s.flags.done; i--) follow(s, step(s).move);
  for (let i = 0; i < moves && !s.flags.done; i++) {
    if (rng() < 0.07) reload();
    if (rng() < 0.15) ask();
    const dice = rng();
    if (s.talk) go(choose(s, any(choices(s)).id));
    else if (dice < 0.08 && s.items.length) go(handle(s, any(VERBS), any(s.items)));
    else if (dice < 0.18 && s.items.length) go(pair(any(s.items), any(s.items)));
    // Now and then he does what would get him on, or he would be on the beach all day.
    else if (dice < 0.24) {
      const { move } = step(s);
      if ('spot' in move) go(act(s, move.verb, move.spot, 'item' in move ? (move.item as never) : undefined));
      else go(act(s, any(VERBS), any(visible(s))));
    } else go(act(s, any(VERBS), any(visible(s)), dice < 0.6 && s.items.length ? any(s.items) : undefined));
  }
  return s;
}

describe('Two Casks: anyhow', () => {
  const seen = new Set<string>();

  it('says nothing that is not so, through reloads and languages and in any order, and can still be finished', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const s = anyhow(seed, 200 + seed * 3, seen);
      if (s.flags.done) continue;
      // By the hints alone, since whoever has lost his way altogether has nothing else.
      obey(s);
      expect(s.flags.done, `seed ${seed}`).toBe(true);
    }
  });

  it('has been to enough of it for that to mean something', () => {
    for (const lang of ['en', 'es', 'cat']) expect(seen).toContain(lang);
    expect([...seen].filter(k => k.startsWith('kept ')).length).toBeGreaterThan(8);
    // Every line with a condition on it but the rarest has been said.
    const missed = Object.keys(SO).filter(line => !seen.has(line));
    expect(missed.length, missed.join()).toBeLessThan(5);
  });
});
