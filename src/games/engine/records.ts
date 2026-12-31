/**
 * Plays records: real tracks, for a cabinet whose music is not a score. One is
 * loaded at a time, when it is first wanted, and decoded a few seconds ahead of
 * itself (`mp3.ts`). The arcade engine still owns the audio context and the
 * music button; this follows both.
 */
import type { GameAudio } from './audio';
import { pieceOf, reelOf } from './mp3';

export interface Tune {
  title: string;
  url: string;
}

export interface Shelf<M extends string> {
  /** What there is for each mood. Where there are several they take turns. */
  tunes: Record<M, readonly Tune[]>;
  level: Record<M, number>;
  /** Moods whose record is played once, and what comes after it. */
  once?: Partial<Record<M, M>>;
  /** Moods that go softer when asked to (`duck`); the others take no notice. */
  ducks?: readonly M[];
  /** Seconds for one record to make way for another. */
  fade?: number;
  load?: (url: string) => Promise<ArrayBuffer>;
}

/** What the licence asks to be said wherever Kevin MacLeod's tracks are played. */
export const creditFor = (tunes: Record<string, readonly Tune[]>) =>
  ({
    text: `“${[...new Set(Object.values(tunes).flat().map(q => q.title))].join('”, “')}” Kevin MacLeod (incompetech.com)`,
    licence: 'https://creativecommons.org/licenses/by/4.0/'
  }) as const;

/** What is left of its highs at four tenths of its level: a tune at half its strength still has cymbals where a wheel nut has its ring. */
const VEIL = 1800 / 20000;

const fetched = async (url: string): Promise<ArrayBuffer> => (await fetch(url)).arrayBuffer();

export interface Records<M extends string> {
  /** Changes to another mood's music; asking for what is already on changes nothing. */
  play(mood: M): void;
  /** Held back and muffled behind a menu, without losing its place. */
  pause(on: boolean): void;
  /** Brought down to nothing for a moment of quiet, and up again, while the record goes on turning. */
  hush(on: boolean): void;
  /** How much of a tune is left, from 0 to 1, for as long as something else is to be heard: it goes softer and further off, without losing its place. */
  duck(share: number): void;
  /** Brought down to nothing at once, for a page that is going out of sight, and up again. */
  rest(on: boolean): void;
  /** Every frame: keeps up with the music button. */
  update(): void;
  stop(): void;
}

export function createRecords<M extends string>(audio: GameAudio, { tunes, level: levels, once = {}, ducks = [], fade = 0.5, load = fetched }: Shelf<M>): Records<M> {
  let mood: M | null = null;
  /** What to go on to once this one ends. */
  let then: M | null = null;
  const turns: Partial<Record<M, number>> = {};
  let token = 0;
  let live: { sources: Set<AudioBufferSourceNode>; gain: GainNode } | null = null;
  let out: { ctx: BaseAudioContext; gain: GainNode; veil: BiquadFilterNode } | null = null;
  let paused = false;
  let hushed = false;
  let share = 1;
  let level = -1;

  const fadeOut = (seconds: number): void => {
    if (!live || !out) return;
    const { sources, gain } = live;
    live = null;
    gain.gain.setTargetAtTime(0, out.ctx.currentTime, seconds / 3);
    for (const source of sources) {
      source.onended = null;
      source.stop(out.ctx.currentTime + seconds * 2);
    }
  };

  /** No music, then; the race goes on. The next change of screen tries again. */
  const failed = (mine: number): void => {
    if (mine !== token) return;
    token++;
    mood = null;
    fadeOut(0.5);
  };

  const put = async (next: M): Promise<void> => {
    const bus = audio.effectsBus();
    if (!bus) return;
    const { ctx } = bus;
    let desk = out;
    if (!desk) {
      const veil = ctx.createBiquadFilter();
      veil.type = 'lowpass';
      veil.frequency.value = 20000;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      veil.connect(gain).connect(ctx.destination);
      out = desk = { ctx, gain, veil };
    }
    mood = next;
    then = null;
    const mine = ++token;
    fadeOut(fade);
    const list = tunes[next];
    const turn = turns[next] ?? 0;
    turns[next] = turn + 1;
    const tune = list[turn % list.length];
    let bytes: ArrayBuffer;
    try {
      bytes = await load(tune.url);
    } catch {
      return failed(mine);
    }
    // Something else was asked for while this one was loading.
    if (mine !== token) return;
    const reel = reelOf(new Uint8Array(bytes));
    const gain = ctx.createGain();
    gain.connect(desk.veil);
    /** When the song began, once it has. */
    let began = 0;
    const over = (): void => {
      if (mine !== token) return;
      live = null;
      void put(then ?? once[next] ?? next);
    };
    /** Decodes a piece and lines it up behind the one before; the one after is asked for once this is the only one left to play. */
    const lay = async (k: number): Promise<void> => {
      const piece = reel && pieceOf(reel, k);
      let buffer: AudioBuffer;
      try {
        buffer = await ctx.decodeAudioData(piece ? bytes.slice(piece.from, piece.to) : bytes);
      } catch {
        return failed(mine);
      }
      if (mine !== token) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      if (!live) {
        live = { sources: new Set(), gain };
        began = ctx.currentTime + 0.05;
        level = -1;
      }
      const { sources } = live;
      sources.add(source);
      const more = Boolean(reel && pieceOf(reel, k + 1));
      source.onended = () => {
        sources.delete(source);
        if (!more) over();
        else if (mine === token && reel && pieceOf(reel, k + 2)) void lay(k + 2);
      };
      if (!piece) {
        source.connect(gain);
        source.start(began);
        return;
      }
      // A page held up for longer than it had in hand comes back in where the song would have been.
      const late = Math.max(0, ctx.currentTime - began - piece.at);
      const from = began + piece.at + late;
      const until = began + piece.at + piece.long;
      const edge = ctx.createGain();
      source.connect(edge).connect(gain);
      if (piece.rise) {
        // Shut from the outset: the first sample can come a hair before the time it was asked for, and would click.
        edge.gain.value = 0;
        edge.gain.setValueAtTime(0, from);
        edge.gain.linearRampToValueAtTime(1, from + piece.rise);
      }
      if (piece.fall) {
        edge.gain.setValueAtTime(1, Math.max(from + piece.rise, until - piece.fall));
        edge.gain.linearRampToValueAtTime(0, Math.max(from + piece.rise, until));
      }
      source.start(from, Math.max(0, buffer.duration - piece.back) + late, Math.max(0.01, piece.long - late));
    };
    await lay(0);
    if (mine === token && live && reel && pieceOf(reel, 1)) void lay(1);
  };

  return {
    play(next) {
      if (next === mood) return;
      // What is played once has its moment before what follows it.
      if (mood !== null && once[mood] === next) then = next;
      else void put(next);
    },
    pause(on) {
      paused = on;
    },
    hush(on) {
      hushed = on;
    },
    duck(to) {
      share = to;
    },
    rest(on) {
      out?.gain.gain.setTargetAtTime(on ? 0 : Math.max(0, level), out.ctx.currentTime, on ? 0.012 : 0.06);
    },
    update() {
      if (!out || !mood) return;
      const left = ducks.includes(mood) ? share : 1;
      const want = audio.isMusicMuted() || hushed ? 0 : levels[mood] * (paused ? 0.45 : 1) * left;
      if (want === level) return;
      level = want;
      const now = out.ctx.currentTime;
      // Down in half a second and not in one go, as if a door had closed on it.
      const time = left < 1 && !paused ? 0.16 : 0.08;
      out.gain.gain.setTargetAtTime(want, now, hushed ? 0.35 : time);
      out.veil.frequency.setTargetAtTime(paused ? 520 : 20000 * VEIL ** ((1 - left) / 0.6), now, time);
    },
    stop() {
      token++;
      mood = null;
      fadeOut(0.05);
    }
  };
}
