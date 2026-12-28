import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GameAudio } from '../../src/games/engine/audio';
import { createSoundtrack, MUSIC_CREDIT, TUNES } from '../../src/games/grandprix/soundtrack';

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
const make = (d: ReturnType<typeof deck>) => createSoundtrack(d.audio, async url => url as unknown as ArrayBuffer);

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
    expect(d.played.at(-1)!.url).toBe(TUNES.menu[0].url);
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

  it('credits every track, in the game and beside the files', () => {
    const notes = readFileSync('src/games/grandprix/CREDITS.md', 'utf8');
    for (const q of Object.values(TUNES).flat()) {
      expect(MUSIC_CREDIT.text).toContain(q.title);
      expect(notes).toContain(q.title);
      expect(existsSync(`.${q.url.split('?')[0]}`)).toBe(true);
    }
  });
});
