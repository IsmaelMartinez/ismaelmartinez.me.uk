import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pieceOf, reelOf, type Piece } from '../../src/games/engine/mp3';
import type { GameAudio } from '../../src/games/engine/audio';
import { createSoundtrack, TUNES } from '../../src/games/grandprix/soundtrack';

const DIR = 'src/games/grandprix/assets/music/';
const songs = readdirSync(DIR);
const read = (f: string): Uint8Array => new Uint8Array(readFileSync(DIR + f));
const pieces = (bytes: Uint8Array): Piece[] => {
  const reel = reelOf(bytes)!;
  const all: Piece[] = [];
  for (let k = 0, p; (p = pieceOf(reel, k)); k++) all.push(p);
  return all;
};

describe('a song in pieces', () => {
  it.each(songs)('%s: they follow on from one another and leave nothing out', f => {
    const bytes = read(f);
    const { frames, frame } = reelOf(bytes)!;
    const all = pieces(bytes);
    expect(frames.at(-1)).toBeGreaterThan(bytes.length - 200);
    expect(all.at(-1)!.to).toBe(frames.at(-1));
    expect(all.at(-1)!.fall).toBe(0);
    expect(all[0]).toMatchObject({ at: 0, rise: 0 });
    // At 112 kilobits a second.
    expect(all.at(-1)!.at + all.at(-1)!.long).toBeCloseTo((frames.at(-1)! - frames[0]) / 14000, 1);
    for (let k = 1; k < all.length; k++) {
      const [was, now] = [all[k - 1], all[k]];
      // One fades out for exactly as long as the next fades in.
      expect(was.at + was.long - was.fall).toBeCloseTo(now.at, 9);
      expect(now.rise).toBe(was.fall);
      // The sound it was given in front, which is not to be heard.
      expect(frames.indexOf(now.to) - frames.indexOf(now.from)).toBe(Math.round(now.back / frame) + 8);
    }
    // What the page has decoded at a time.
    for (const p of all) expect(p.back).toBeLessThan(9);
  });

  it('makes nothing of a file that is something else', () => {
    expect(reelOf(new Uint8Array(4000))).toBeNull();
    expect(reelOf(new Uint8Array(0))).toBeNull();
  });
});

describe('playing it', () => {
  function deck() {
    const laid: { size: number; at: number; from: number; long: number; end: () => void; stopped: boolean; fades: [number, number][] }[] = [];
    let decodes = 0;
    let broken = -1;
    const param = () => ({ value: 1, ramps: [] as [number, number][], setTargetAtTime() {}, setValueAtTime(v: number, at: number) { this.ramps.push([v, at]); }, linearRampToValueAtTime(v: number, at: number) { this.ramps.push([v, at]); } });
    const node = (extra = {}) => ({ connect: (to: unknown) => to, gain: param(), frequency: param(), ...extra });
    const ctx = {
      currentTime: 0, destination: node(), createGain: node, createBiquadFilter: node,
      decodeAudioData: async (b: ArrayBuffer) => {
        if (decodes++ === broken) throw new Error('no');
        return { duration: 9, size: b.byteLength };
      },
      createBufferSource: () => {
        const me = { size: 0, at: 0, from: 0, long: 0, fades: [] as [number, number][], end: () => src.onended?.(), stopped: false };
        const src = node({ buffer: null, onended: null, connect: (to: { gain: { value: number; ramps: [number, number][] } }) => { me.fades = to.gain.ramps; return to; }, start: (at: number, from: number, long: number) => { Object.assign(me, { at, from, long }); me.size = src.buffer!.size; laid.push(me); }, stop: () => { me.stopped = true; } }) as unknown as { buffer: { size: number } | null; onended: null | (() => void) };
        return src;
      }
    };
    const asked: string[] = [];
    const audio = { effectsBus: () => ({ ctx }), isMusicMuted: () => false } as unknown as GameAudio;
    const m = createSoundtrack(audio, async url => {
      asked.push(url);
      return read(url.split('/').at(-1)!.split('?')[0]).slice().buffer as ArrayBuffer;
    }, { next: mood => TUNES[mood][0], took() {} });
    return { laid, asked, m, clock: ctx, breakAt: (k: number) => void (broken = k) };
  }
  const settle = () => new Promise(r => setTimeout(r, 5));

  it('has two pieces in hand, then the next song', async () => {
    const d = deck();
    d.m.play('podium');
    await settle();
    const all = pieces(read('pump.mp3'));
    expect(all.length).toBeGreaterThan(5);
    for (let k = 0; k < all.length; k++) {
      expect(d.laid).toHaveLength(Math.min(all.length, k + 2));
      expect(d.laid[k].at - d.laid[0].at).toBeCloseTo(all[k].at, 6);
      expect(d.laid[k].size).toBe(all[k].to - all[k].from);
      // Past the frames it was only given to get going, and handed over by a fade each way.
      expect(d.laid[k].from).toBeCloseTo(9 - all[k].back, 9);
      expect(d.laid[k].long).toBeCloseTo(all[k].long, 9);
      const { at, fades } = d.laid[k];
      expect(fades.slice(0, 2)).toEqual(k ? [[0, at], [1, at + all[k].rise]] : [[1, at + all[k].long - all[k].fall], [0, at + all[k].long]]);
      if (k && all[k].fall) expect(fades.at(-1)).toEqual([0, at + all[k].long]);
      // The next song is fetched with half a minute left, and that one time does for when it begins.
      expect(d.asked).toHaveLength(k + 4 < all.length ? 1 : 2);
      d.laid[k].end();
      await settle();
    }
    expect(d.asked).toEqual([TUNES.podium[0].url, TUNES.menu[0].url]);
  });

  it('stops every piece at once, and lays no more of a song that is over', async () => {
    const d = deck();
    d.m.play('menu');
    await settle();
    d.m.stop();
    expect(d.laid.map(q => q.stopped)).toEqual([true, true]);
    d.laid[0].end();
    await settle();
    expect(d.laid).toHaveLength(2);
  });

  it('comes back in where the song would have been when the page was held up', async () => {
    const d = deck();
    d.m.play('menu');
    await settle();
    const p = pieces(read('eighties-action.mp3'))[2];
    d.clock.currentTime = d.laid[0].at + p.at + 1.5;
    d.laid[0].end();
    await settle();
    expect(d.laid[2].at).toBeCloseTo(d.clock.currentTime, 6);
    expect(d.laid[2].from).toBeCloseTo(9 - p.back + 1.5, 6);
    expect(d.laid[2].long).toBeCloseTo(p.long - 1.5, 6);
  });

  it('stops for good when a piece cannot be decoded half way, rather than play every other one', async () => {
    const d = deck();
    d.breakAt(2);
    d.m.play('menu');
    await settle();
    d.laid[0].end();
    await settle();
    expect(d.laid[1].stopped).toBe(true);
    d.laid[1].end();
    await settle();
    expect(d.laid).toHaveLength(2);
    d.m.play('menu');
    await settle();
    expect(d.laid).toHaveLength(4);
  });

  it('gives up on a song it cannot decode, and may be asked again', async () => {
    const d = deck();
    d.breakAt(0);
    d.m.play('menu');
    await settle();
    expect(d.laid).toHaveLength(0);
    d.m.play('menu');
    await settle();
    expect(d.laid).toHaveLength(2);
  });
});
