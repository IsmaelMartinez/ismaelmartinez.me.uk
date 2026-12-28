import { describe, it, expect } from 'vitest';
import { seededRng } from '../../src/games/engine/math';
import { LINES } from '../../src/games/casks/lines';
import { en, type LineKey } from '../../src/games/casks/lines/en';
import { PLACES, W, H } from '../../src/games/casks/places';
import {
  ITEMS, SPITE, VERBS, act, begin, choices, choose, createStory, handle, restore, run, visible,
  type Beat, type Item, type Story, type Verb, type Weather
} from '../../src/games/casks/story';
import type { Spot } from '../../src/games/casks/places';

const said = (beats: Beat[]): LineKey[] => beats.flatMap(b => ('line' in b ? [b.line] : []));

/** Does one thing as a player would, which means it has to be there to be done. */
function play(s: Story, verb: Verb, spot: Spot, item?: Item): LineKey[] {
  expect(visible(s), `${spot} on the ${s.place} in the ${s.weather}`).toContain(spot);
  const beats = act(s, verb, spot, item);
  run(s, beats);
  return said(beats);
}

function moanUntil(s: Story, weather: Weather): void {
  for (let i = 0; i < 4 && s.weather !== weather; i++) play(s, 'moan', 'sky');
  expect(s.weather).toBe(weather);
}

/** Plays from wherever a story has got to through to the pub, by what is on the screen alone. */
function finish(s: Story): void {
  while (s.talk) run(s, choose(s, 'bye'));
  if (!s.items.includes('boot') && !s.items.includes('tin')) {
    if (s.place === 'harbour') play(s, 'use', 'back');
    if (!s.flags.cowGone) moanUntil(s, 'rain');
    if (s.weather === 'fog') moanUntil(s, 'sun');
    if (!s.items.includes('towel')) play(s, 'take', 'towel');
    play(s, 'take', 'tin');
  }
  if (s.place === 'beach') {
    for (const cask of ['empty', 'full'] as const) if (!s.items.includes(cask)) play(s, 'take', cask);
    if (!s.flags.cowGone) moanUntil(s, 'rain');
    if (s.weather === 'fog') moanUntil(s, 'sun');
    play(s, 'use', 'path');
  }
  if (!s.flags.quest) {
    if (!visible(s).includes('captain')) moanUntil(s, 'wind');
    play(s, 'talk', 'captain');
    run(s, choose(s, 'bye'));
  }
  if (!s.items.includes('boot')) {
    moanUntil(s, 'fog');
    play(s, 'give', 'fisher', 'tin');
  }
  play(s, 'use', 'door');
}

describe('Two Casks: the first five minutes', () => {
  it('plays from the beach to the pub door', () => {
    const s = run(createStory(), begin());
    expect(visible(s)).not.toContain('path');
    play(s, 'moan', 'sky');
    expect(s.weather).toBe('sun');
    // The cow is in the way until it rains, and the casks may not be left behind.
    expect(play(s, 'use', 'path')).toEqual(['path.cow']);
    expect(play(s, 'moan', 'sky')).toContain('cow.gone');
    expect(play(s, 'use', 'path')).toEqual(['path.casks']);
    play(s, 'take', 'empty');
    play(s, 'take', 'full');
    play(s, 'take', 'towel');
    play(s, 'take', 'tin');
    play(s, 'use', 'path');
    expect(s.place).toBe('harbour');

    // He is going home, not to the pub, and the captain is not coming out in this.
    expect(play(s, 'use', 'door')).toEqual(['door.why']);
    expect(visible(s)).not.toContain('captain');
    expect(play(s, 'talk', 'booth')).toEqual(['booth.rain']);
    play(s, 'moan', 'sky');
    expect(play(s, 'talk', 'captain')).toContain('cap.rule');
    run(s, choose(s, 'bye'));
    expect(play(s, 'use', 'door')).toEqual(['door.rule', 'door.shoe']);

    // The fisherman has his pride, and only the fog covers it.
    expect(play(s, 'give', 'fisher', 'tin')).toContain('trade.seen');
    expect(s.items).toContain('tin');
    play(s, 'moan', 'sky');
    play(s, 'give', 'fisher', 'tin');
    expect(s.items).toContain('boot');
    expect(s.items).toContain('oil');
    expect(s.items).not.toContain('tin');
    expect(play(s, 'use', 'door')).toContain('pub.sink');
    expect(s.flags.done).toBe(true);
  });

  it('can be finished from wherever a player wanders to', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rng = seededRng(seed * 7919);
      const pick = <T>(from: readonly T[]): T => from[Math.floor(rng() * from.length)];
      const s = run(createStory(), begin());
      for (let i = 0; i < 120 && !s.flags.done; i++) {
        if (s.talk) run(s, choose(s, pick(choices(s)).id));
        else if (rng() < 0.15) run(s, handle(s, pick(VERBS), pick(s.items)));
        else run(s, act(s, pick(VERBS), pick(visible(s)), rng() < 0.3 ? pick(s.items) : undefined));
      }
      if (!s.flags.done) finish(s);
      expect(s.flags.done, `seed ${seed}`).toBe(true);
    }
  });

  it('has an answer for every verb on everything, in every weather', () => {
    for (const place of ['beach', 'harbour'] as const) {
      for (const weather of Object.keys(SPITE) as Weather[]) {
        for (const cowGone of [false, true]) {
          const fresh = (): Story => {
            const s = createStory();
            s.place = place;
            s.weather = weather;
            if (cowGone) s.flags.cowGone = true;
            return s;
          };
          for (const spot of visible(fresh())) {
            for (const verb of VERBS) expect(act(fresh(), verb, spot).length, `${verb} ${spot}`).toBeGreaterThan(0);
            for (const item of ITEMS) {
              const s = fresh();
              s.items = [item];
              if (visible(s).includes(spot)) expect(act(s, 'use', spot, item).length, `${item} on ${spot}`).toBeGreaterThan(0);
            }
          }
        }
      }
    }
  });

  it('never opens the full cask', () => {
    const s = createStory();
    for (let i = 0; i < 9; i++) {
      const lines = play(s, 'use', 'full');
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatch(/^notyet\./);
    }
  });

  it('says every line it has, and has every line it says', () => {
    // Everything the rules can say is written out in the module, whole or as a
    // family (`look.${spot}`), so a line nobody can reach shows up here.
    const heard = new Set<string>();
    const listen = (beats: Beat[]) => said(beats).forEach(l => heard.add(l));
    for (let seed = 1; seed <= 400; seed++) {
      const rng = seededRng(seed * 104729);
      const pick = <T>(from: readonly T[]): T => from[Math.floor(rng() * from.length)];
      const s = createStory();
      const go = (beats: Beat[]) => {
        listen(beats);
        run(s, beats);
      };
      go(begin());
      for (let i = 0; i < 300 && !s.flags.done; i++) {
        if (s.talk) {
          choices(s).forEach(c => heard.add(c.line));
          go(choose(s, pick(choices(s)).id));
        } else if (rng() < 0.25) go(handle(s, pick(VERBS), pick(s.items)));
        else go(act(s, pick(VERBS), pick(visible(s)), rng() < 0.3 ? pick(s.items) : undefined));
      }
    }
    const laden = createStory();
    laden.items = [...ITEMS];
    for (const item of ITEMS) for (const verb of VERBS) listen(handle(laden, verb, item));
    const spoken = Object.keys(en).filter(k => !/^(ui|verb|spot)\./.test(k) && !/^item\.\w+$/.test(k));
    expect(spoken.filter(k => !heard.has(k))).toEqual([]);
    expect([...heard].filter(k => !(k in en))).toEqual([]);
  });

  it('has the same lines in three languages, none of them left in English', () => {
    const keys = Object.keys(en).sort();
    for (const lang of ['es', 'cat'] as const) {
      expect(Object.keys(LINES[lang]).sort()).toEqual(keys);
      const same = keys.filter(k => en[k as LineKey] === LINES[lang][k as LineKey] && en[k as LineKey].length > 14 && !/HA!|♪/.test(en[k as LineKey]));
      expect(same).toEqual([]);
      for (const key of keys) expect(LINES[lang][key as LineKey].trim(), `${lang} ${key}`).not.toBe('');
    }
  });

  it('keeps everything that can be pointed at inside the picture', () => {
    for (const place of Object.values(PLACES)) {
      for (const [spot, { box: [x, y, w, h], stand }] of Object.entries(place)) {
        expect(x >= 0 && y >= 0 && x + w <= W && y + h <= H, spot).toBe(true);
        expect(stand > 0 && stand < W, spot).toBe(true);
      }
    }
  });

  it('carries on a saved story, and refuses one it cannot read', () => {
    const s = run(createStory(), begin());
    play(s, 'moan', 'sky');
    play(s, 'take', 'full');
    expect(restore(JSON.stringify(s))).toEqual(s);
    for (const bad of [null, '', '{', '{}', '[]', 'null', '{"place":"moon"}', '{"place":"beach","weather":"toString"}']) expect(restore(bad)).toBeNull();
    s.flags.done = true;
    expect(restore(JSON.stringify(s))).toBeNull();
  });
});
