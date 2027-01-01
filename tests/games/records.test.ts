import { describe, expect, it } from 'vitest';
import type { GameAudio } from '../../src/games/engine';
import { createRecords } from '../../src/games/engine/records';

const param = () => ({ value: 0, last: -1, setTargetAtTime(v: number) { this.last = v; }, setValueAtTime() {}, linearRampToValueAtTime() {} });
const node = () => ({ gain: param(), frequency: param(), type: '', connect<T>(to: T) { return to; }, start() {}, stop() {}, onended: null, buffer: null });

describe('the records', () => {
  it('go quiet for a moment and come back, with the music button heard over both', async () => {
    const gains: ReturnType<typeof node>[] = [];
    const ctx = {
      currentTime: 0, destination: node(), createBufferSource: node, createBiquadFilter: node,
      createGain: () => (gains.push(node()), gains.at(-1)), decodeAudioData: async () => ({ duration: 9 })
    };
    let muted = false;
    const audio = { effectsBus: () => ({ ctx, out: node() }), isMusicMuted: () => muted } as unknown as GameAudio;
    const music = createRecords<'a'>(audio, { tunes: { a: [{ title: 'A', url: 'a' }] }, level: { a: 0.4 }, load: async () => new ArrayBuffer(8) });
    const loud = () => (music.update(), gains[0].gain.last);
    music.play('a');
    await new Promise(done => setTimeout(done));
    expect(loud()).toBe(0.4);
    music.hush(true);
    expect(loud()).toBe(0);
    music.hush(false);
    expect(loud()).toBe(0.4);
    muted = true;
    expect(loud()).toBe(0);
  });

  it('take turns as they stand and are fetched when they begin, where nobody asks for anything else', async () => {
    const asked: string[] = [];
    const sources: { onended: null | (() => void) }[] = [];
    const ctx = {
      currentTime: 0, destination: node(), createGain: node, createBiquadFilter: node, decodeAudioData: async () => ({ duration: 9 }),
      createBufferSource: () => (sources.push(node()), sources.at(-1))
    };
    const audio = { effectsBus: () => ({ ctx, out: node() }), isMusicMuted: () => false } as unknown as GameAudio;
    const tunes = { a: [{ title: 'A', url: 'a' }, { title: 'B', url: 'b' }] };
    const music = createRecords<'a'>(audio, { tunes, level: { a: 0.4 }, load: async url => (asked.push(url), new ArrayBuffer(8)) });
    const settle = () => new Promise(done => setTimeout(done));
    music.play('a');
    await settle();
    for (const heard of [['a'], ['a', 'b'], ['a', 'b', 'a']]) {
      expect(asked).toEqual(heard);
      sources.at(-1)!.onended!();
      await settle();
    }
  });

  it('fetch nothing while the music is off, and begin what was last asked for when it comes on', async () => {
    const asked: string[] = [];
    const sources: { onended: null | (() => void) }[] = [];
    const ctx = {
      currentTime: 0, destination: node(), createGain: node, createBiquadFilter: node, decodeAudioData: async () => ({ duration: 9 }),
      createBufferSource: () => (sources.push(node()), sources.at(-1))
    };
    let muted = true;
    const audio = { effectsBus: () => ({ ctx, out: node() }), isMusicMuted: () => muted } as unknown as GameAudio;
    const tunes = { a: [{ title: 'A', url: 'a' }, { title: 'B', url: 'b' }], won: [{ title: 'W', url: 'w' }] };
    const music = createRecords<'a' | 'won'>(audio, { tunes, level: { a: 0.4, won: 0.4 }, once: { won: 'a' }, ahead: true, load: async url => (asked.push(url), new ArrayBuffer(8)) });
    const settle = async () => (music.update(), await new Promise(done => setTimeout(done)));
    music.play('won');
    await settle();
    // What would have been played once is over with when something else is asked for.
    music.play('a');
    await settle();
    expect(asked).toEqual([]);
    expect(music.now()?.title).toBe('A');
    music.skip();
    expect(music.now()?.title).toBe('B');
    muted = false;
    await settle();
    expect(asked).toEqual(['b', 'a']);
    expect(sources).toHaveLength(1);
    // Switched off half way: it turns to its end in silence, and nothing follows it.
    muted = true;
    sources[0].onended!();
    await settle();
    expect(asked).toEqual(['b', 'a']);
    expect(sources).toHaveLength(1);
    muted = false;
    await settle();
    expect(asked).toEqual(['b', 'a', 'a', 'b']);
    expect(sources).toHaveLength(2);
  });
});
