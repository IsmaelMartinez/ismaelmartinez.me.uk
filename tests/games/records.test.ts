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
});
