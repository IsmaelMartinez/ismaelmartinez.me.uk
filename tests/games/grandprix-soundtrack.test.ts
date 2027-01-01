/** @vitest-environment jsdom */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createGameAudio, type GameAudio } from '../../src/games/engine/audio';
import type { Order } from '../../src/games/engine/records';
import { createJukebox } from '../../src/games/grandprix/jukebox';
import { DEFAULTS } from '../../src/games/grandprix/records';
import { options, pause } from '../../src/games/grandprix/screens';
import { ALIKE, artistOf, createOrder, createSoundtrack, MUSIC_CREDITS, TUNES, type Mood } from '../../src/games/grandprix/soundtrack';
import { STRINGS } from '../../src/games/grandprix/strings';

/** Just enough of a browser's audio to see what is playing and how loud. */
function deck() {
  const played: { url: string; end: () => void; stopped: boolean }[] = [];
  const param = () => ({ value: 1, setTargetAtTime(v: number) { this.value = v; } });
  const node = (extra = {}) => ({ connect: (to: unknown) => to, ...extra });
  const gains: { gain: { value: number } }[] = [];
  const filters: { frequency: { value: number } }[] = [];
  const ctx = {
    currentTime: 0, destination: node(),
    createGain: () => { const g = node({ gain: param() }) as unknown as { gain: { value: number } }; gains.push(g); return g; },
    createBiquadFilter: () => { const f = node({ type: '', frequency: param() }); filters.push(f as unknown as (typeof filters)[number]); return f; },
    decodeAudioData: async (b: unknown) => b,
    createBufferSource: () => {
      const me = { url: '', end: () => src.onended?.(), stopped: false };
      const src = node({ buffer: null as unknown, onended: null as null | (() => void), start: () => { me.url = src.buffer as string; played.push(me); }, stop: () => { me.stopped = true; } }) as unknown as { buffer: unknown; onended: null | (() => void) };
      return src;
    }
  };
  let muted = false;
  const audio = { effectsBus: () => ({ ctx }), isMusicMuted: () => muted } as unknown as GameAudio;
  return { played, gains, filters, audio, mute: (on: boolean) => { muted = on; } };
}
const settle = () => new Promise(r => setTimeout(r, 0));
/** One after another as they stand, so that a test knows what to expect. */
const asListed = (): Order<Mood> => {
  const at = { menu: 0, race: 0, podium: 0 };
  return { next: mood => TUNES[mood][at[mood] % TUNES[mood].length], took: mood => void at[mood]++ };
};
const make = (d: ReturnType<typeof deck>) => createSoundtrack(d.audio, async url => url as unknown as ArrayBuffer, asListed());
beforeEach(() => localStorage.clear());

describe('the soundtrack', () => {
  it('plays a different track each race, goes on to the next when one ends, and lets the podium finish', async () => {
    const d = deck();
    const m = make(d);
    m.play('menu'); await settle();
    m.play('race'); await settle();
    m.play('race'); await settle();
    expect(d.played.map(q => q.url)).toEqual([TUNES.menu[0].url, TUNES.race[0].url]);
    expect(d.played[0].stopped).toBe(true);
    d.played[1].end(); await settle();
    expect(d.played[2].url).toBe(TUNES.race[1].url);
    m.play('podium'); await settle();
    m.play('menu'); await settle();
    expect(d.played.at(-1)!.url).toBe(TUNES.podium[0].url);
    d.played.at(-1)!.end(); await settle();
    expect(d.played.at(-1)!.url).toBe(TUNES.menu[1].url);
  });

  it('has the next track in hand before one ends, and fetches it no more than once', async () => {
    const d = deck();
    const asked: string[] = [];
    const m = createSoundtrack(d.audio, async url => (asked.push(url), url as unknown as ArrayBuffer), asListed());
    m.play('race'); await settle();
    expect(asked).toEqual([TUNES.race[0].url, TUNES.race[1].url]);
    d.played[0].end(); await settle();
    expect(d.played[1].url).toBe(TUNES.race[1].url);
    expect(asked).toEqual([0, 1, 2].map(k => TUNES.race[k].url));
    // Had for the race, and not wanted: the menu's own comes, and the race's is still next when there is one.
    m.play('menu'); await settle();
    m.play('race'); await settle();
    expect(d.played.at(-1)!.url).toBe(TUNES.race[2].url);
  });

  it('fetches it again if it did not arrive the first time', async () => {
    const d = deck();
    let tries = 0;
    const m = createSoundtrack(d.audio, async url => {
      if (url === TUNES.race[1].url && !tries++) throw new Error('no line');
      return url as unknown as ArrayBuffer;
    }, asListed());
    m.play('race'); await settle();
    d.played[0].end(); await settle();
    expect(d.played[1].url).toBe(TUNES.race[1].url);
  });

  it('goes on to the next when asked, lets go of what was still coming, and is heard clearly behind the pause menu', async () => {
    const d = deck();
    const gone: boolean[] = [];
    const m = createSoundtrack(d.audio, (url, signal) => {
      signal.addEventListener('abort', () => gone.push(true));
      return url === TUNES.race[1].url ? new Promise(() => {}) : Promise.resolve(url as unknown as ArrayBuffer);
    }, asListed());
    expect(m.now()).toBeNull();
    m.skip(); await settle();
    expect(d.played).toHaveLength(0);
    m.play('race'); await settle(); m.update();
    const full = d.gains[0].gain.value;
    expect(m.now()).toBe(TUNES.race[0]);
    m.pause(true); m.update();
    expect(d.gains[0].gain.value).toBeLessThan(full);
    m.skip();
    // Its name at once, while it is on its way.
    expect(m.now()).toBe(TUNES.race[1]);
    expect(d.played[0].stopped).toBe(true);
    m.skip(); await settle(); m.update();
    expect(gone.length).toBeGreaterThan(0);
    expect(d.played.at(-1)!.url).toBe(TUNES.race[2].url);
    expect([d.gains[0].gain.value, d.filters[0].frequency.value]).toEqual([full, 20000]);
    m.pause(false); m.pause(true); m.update();
    expect(d.gains[0].gain.value).toBeLessThan(full);
  });

  it('can be asked for another after one that would not load', async () => {
    const d = deck();
    let line = false;
    const m = createSoundtrack(d.audio, async url => {
      if (!line) throw new Error('no line');
      return url as unknown as ArrayBuffer;
    }, asListed());
    m.play('race'); await settle();
    expect(m.now()).toBeNull();
    line = true;
    m.skip(); await settle();
    expect(m.now()).toBe(TUNES.race[1]);
    expect(d.played).toHaveLength(1);
  });

  it('starts only the last thing asked for when a slow download is overtaken', async () => {
    const d = deck();
    const m = make(d);
    m.play('menu');
    m.play('race');
    await settle();
    expect(d.played.map(q => q.url)).toEqual([TUNES.race[0].url]);
  });

  it('follows the music button and drops behind the pause menu', async () => {
    const d = deck();
    const m = make(d);
    m.play('race'); await settle();
    m.update();
    const loud = d.gains[0].gain.value;
    expect(loud).toBeGreaterThan(0);
    m.pause(true); m.update();
    expect(d.gains[0].gain.value).toBeLessThan(loud);
    d.mute(true); m.update();
    expect(d.gains[0].gain.value).toBe(0);
    d.mute(false); m.pause(false); m.update();
    expect(d.gains[0].gain.value).toBe(loud);
  });

  it('gives way to a pit stop without losing its place, in a race and nowhere else', async () => {
    const d = deck();
    const m = make(d);
    m.play('race'); await settle();
    m.update();
    const [desk, full] = [d.gains[0].gain, d.gains[0].gain.value];
    m.duck(0.4); m.update();
    expect(desk.value).toBeCloseTo(full * 0.4, 6);
    expect(d.filters[0].frequency.value).toBeCloseTo(1800, 0);
    m.pause(true); m.update();
    expect(d.filters[0].frequency.value).toBeLessThan(1000);
    m.pause(false); m.duck(1); m.update();
    expect([desk.value, d.filters[0].frequency.value]).toEqual([full, 20000]);
    expect(d.played).toHaveLength(1);
    expect(d.played[0].stopped).toBe(false);
    // Whoever leaves in the middle of a stop has the menu's tune whole.
    m.duck(0.4); m.play('menu'); await settle(); m.update();
    expect(desk.value).toBeGreaterThan(full);
  });

  it('credits every track by its artist and licence, in the game, beside the files and in the notices', () => {
    const files = ['CREDITS.md', 'NOTICES.txt'].map(f => readFileSync(`src/games/grandprix/${f}`, 'utf8'));
    const all = Object.values(TUNES).flat();
    expect(MUSIC_CREDITS.flatMap(q => q.titles).sort()).toEqual(all.map(q => q.title).sort());
    for (const { name, link, licence, titles } of MUSIC_CREDITS) for (const text of files) for (const owed of [name, link, licence[1], ...titles.map(q => `“${q}”`)]) expect(text, owed).toContain(owed);
  });

  // It was 34 MB for twenty-four, to keep the repository and the site light. The owner asked for twenty or thirty more, so it
  // is what fifty of them weigh and little besides. A visitor fetches one at a time, as it is wanted, whatever the sum.
  it('is all there, and all of it under 68 MB', () => {
    const files = Object.values(TUNES).flat().map(q => `.${q.url.split('?')[0]}`);
    expect(new Set(files).size).toBe(files.length);
    for (const f of files) expect(existsSync(f), f).toBe(true);
    // Nor anything in the folder that is on no list: it would be carried about with nobody credited for it.
    expect(readdirSync('src/games/grandprix/assets/music').sort()).toEqual(files.map(f => f.slice(f.lastIndexOf('/') + 1)).sort());
    expect(files.reduce((sum, f) => sum + statSync(f).size, 0)).toBeLessThan(68e6);
  });
});

describe('the order of the tracks', () => {
  /** What so many races play, with the page closed and opened again after each of them. */
  const visits = (n: number, mood: Mood = 'race'): string[] => Array.from({ length: n }, () => {
    const order = createOrder();
    const it = order.next(mood);
    expect(order.next(mood)).toBe(it);
    order.took(mood, it);
    return it.title;
  });

  it.each(['menu', 'race', 'podium'] as const)('%s: plays every one before any twice, over visit after visit, and in another order each time', mood => {
    const n = TUNES[mood].length;
    const rounds = Array.from({ length: 12 }, () => visits(n, mood));
    for (const r of rounds) expect(new Set(r).size).toBe(n);
    expect(new Set(rounds.map(r => r.join())).size).toBeGreaterThan(1);
    const all = rounds.flat();
    all.forEach((q, k) => expect(k && all[k - 1]).not.toBe(q));
  });

  it('keeps apart the ones that sound most alike', () => {
    const titles = TUNES.race.map(q => q.title);
    for (const q of ALIKE.flat()) expect(titles).toContain(q);
    const all = visits(titles.length * 40);
    for (let k = 1; k < all.length; k++) expect(ALIKE.some(p => p.includes(all[k]) && p.includes(all[k - 1])), `${all[k - 1]}, ${all[k]}`).toBe(false);
  });

  it.each(['menu', 'race', 'podium'] as const)('%s: gives whoever was listening before there were more all the newer ones first', mood => {
    const first = { menu: 5, race: 15, podium: 4 }[mood];
    const [old, newer] = [TUNES[mood].slice(0, first), TUNES[mood].slice(first)].map(l => l.map(q => q.title));
    // What was kept then: part of the way round the old ones, or just done with them.
    for (const round of [old.slice(0, 2), []]) {
      localStorage.setItem('arcade-gp-heard', JSON.stringify({ [mood]: { round, last: old.at(-1) } }));
      expect(visits(newer.length, mood).sort()).toEqual([...newer].sort());
      // And then the whole lot again, old and new.
      expect(new Set(visits(TUNES[mood].length, mood)).size).toBe(TUNES[mood].length);
    }
  });

  it('goes on without storage, and takes no notice of what it cannot read', () => {
    for (const bad of ['nonsense', 'null', '[]', '{"race":7}', '{"race":{"round":7}}', '{"race":{"round":"x"}}', '{"race":null}', '{"race":{"round":["a track long gone"],"last":"a track long gone"}}']) {
      localStorage.setItem('arcade-gp-heard', bad);
      expect(TUNES.race, bad).toContain(createOrder().next('race'));
    }
    const shut = [vi.spyOn(Storage.prototype, 'getItem'), vi.spyOn(Storage.prototype, 'setItem')];
    shut.forEach(q => q.mockImplementation(() => {
      throw new Error('private');
    }));
    const order = createOrder();
    const heard = TUNES.race.map(() => {
      const it = order.next('race');
      order.took('race', it);
      return it;
    });
    expect(new Set(heard).size).toBe(TUNES.race.length);
    shut.forEach(q => q.mockRestore());
  });

  it('is what the game plays by', async () => {
    const firsts = new Set<string>();
    for (let k = 0; k < TUNES.menu.length; k++) {
      const d = deck();
      createSoundtrack(d.audio, async url => url as unknown as ArrayBuffer).play('menu');
      await settle();
      firsts.add(d.played[0].url);
    }
    expect(firsts.size).toBe(TUNES.menu.length);
  });
});

describe('the setting for the music', () => {
  it('is on for whoever has never touched it, and is remembered', () => {
    expect(createGameAudio({ tracks: [] }).isMusicMuted()).toBe(false);
    createGameAudio({ tracks: [] }).toggleMusicMute();
    expect(createGameAudio({ tracks: [] }).isMusicMuted()).toBe(true);
  });

  it('has its place in the options and on the pause menu', () => {
    const [T, go] = [STRINGS.en, () => {}];
    for (const el of [options(T, { ...DEFAULTS }, go, go), options(T, { ...DEFAULTS }, go, go, go), pause(T, '', true, go, go, go, go)]) expect(el.querySelectorAll('.gp-music')).toHaveLength(1);
  });

  it.each(Object.entries(STRINGS))('%s: says whether it is on and what is playing, and keeps up with the button in the corner', (_, T) => {
    let on = true;
    let tune = TUNES.race[0];
    const box = createJukebox(T, { music: { now: () => tune, skip: () => void (tune = TUNES.race[5]) }, on: () => on, flip: () => void (on = !on) });
    const [flag, next] = box.el.querySelectorAll('button');
    const deck = box.el.querySelector<HTMLElement>('.gp-tune')!;
    expect(flag.textContent).toBe(T.musicCredit);
    expect(flag.getAttribute('aria-checked')).toBe('true');
    expect(deck.textContent).toContain(TUNES.race[0].title);
    expect(next.textContent).toBe(T.nextTrack);
    next.click();
    expect(deck.textContent).toContain(TUNES.race[5].title);
    expect(deck.textContent).toContain(artistOf(TUNES.race[5]));
    flag.click();
    expect([on, flag.getAttribute('aria-checked'), deck.hidden]).toEqual([false, 'false', true]);
    // Switched by the other button, and a track that has ended by itself.
    on = true;
    tune = TUNES.race[2];
    box.update();
    expect([flag.getAttribute('aria-checked'), deck.hidden]).toEqual(['true', false]);
    expect(deck.textContent).toContain(TUNES.race[2].title);
  });
});
