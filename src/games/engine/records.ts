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
  /** `signal` says that something else has been asked for in the meantime. */
  load?: (url: string, signal: AbortSignal) => Promise<ArrayBuffer>;
  /** Whose turn it is, where they are not to take turns as they stand. `next` may be asked more than once before that one is taken. */
  order?: Order<M>;
  /** Whether the next one is fetched before this one is over, so that it follows at once. */
  ahead?: boolean;
}

export interface Order<M extends string> {
  next(mood: M): Tune;
  took(mood: M, tune: Tune): void;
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
  /** Goes on to what would have come next. Asked for behind a menu, the new one is heard clearly until the menu closes. */
  skip(): void;
  /** What is playing, or on its way. */
  now(): Tune | null;
  /** Brought down to nothing at once, for a page that is going out of sight, and up again. */
  rest(on: boolean): void;
  /** Every frame: keeps up with the music button. */
  update(): void;
  stop(): void;
}

export function createRecords<M extends string>(audio: GameAudio, { tunes, level: levels, once = {}, ducks = [], fade = 0.5, load = fetched, order, ahead = false }: Shelf<M>): Records<M> {
  let mood: M | null = null;
  /** What to go on to once this one ends. */
  let then: M | null = null;
  const turns: Partial<Record<M, number>> = {};
  let token = 0;
  let live: { sources: Set<AudioBufferSourceNode>; gain: GainNode } | null = null;
  let out: { ctx: BaseAudioContext; gain: GainNode; veil: BiquadFilterNode } | null = null;
  let tune: Tune | null = null;
  /** The mood of the last one, for whoever asks for another after it has failed. */
  let was: M | null = null;
  /** Lets go of whatever is being fetched. */
  let way = new AbortController();
  let early: { tune: Tune; bytes: Promise<ArrayBuffer | null> } | null = null;
  /** Nothing is begun, or fetched, while the music is off: whatever would have been waits for the button. */
  let waiting = false;
  let paused = false;
  let clear = false;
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
    mood = tune = null;
    fadeOut(0.5);
  };

  const upNext = (list: readonly Tune[], of: M): Tune => order?.next(of) ?? list[(turns[of] ?? 0) % list.length];
  const after = (of: M): M => then ?? once[of] ?? of;
  const lookAhead = (of: M): void => {
    const next = after(of);
    const it = upNext(tunes[next], next);
    if (early?.tune === it) return;
    if (early) way.abort();
    if (way.signal.aborted) way = new AbortController();
    // Fetched again when its turn comes, if it does not arrive.
    early = { tune: it, bytes: load(it.url, way.signal).catch(() => null) };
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
    mood = was = next;
    then = null;
    const mine = ++token;
    fadeOut(fade);
    const it = (tune = upNext(tunes[next], next));
    waiting = audio.isMusicMuted();
    if (waiting) {
      early = null;
      way.abort();
      return;
    }
    turns[next] = (turns[next] ?? 0) + 1;
    order?.took(next, it);
    const had = early?.tune === it ? early.bytes : null;
    early = null;
    if (!had) {
      way.abort();
      way = new AbortController();
    }
    const { signal } = way;
    let bytes: ArrayBuffer;
    try {
      bytes = (await had) ?? (await load(it.url, signal));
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
      void put(after(next));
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
      // With half a minute of it left, or as soon as there is less.
      if (ahead && !audio.isMusicMuted() && !(reel && pieceOf(reel, k + 3))) lookAhead(next);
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
      if (mood !== null && !waiting && once[mood] === next) then = next;
      else void put(next);
    },
    pause(on) {
      paused = on;
      clear = false;
    },
    hush(on) {
      hushed = on;
    },
    duck(to) {
      share = to;
    },
    skip() {
      const from = mood ?? was;
      if (from === null) return;
      clear = paused;
      if (waiting && tune) {
        order?.took(from, tune);
        turns[from] = (turns[from] ?? 0) + 1;
      }
      void put(after(from));
    },
    now: () => tune,
    rest(on) {
      out?.gain.gain.setTargetAtTime(on ? 0 : Math.max(0, level), out.ctx.currentTime, on ? 0.012 : 0.06);
    },
    update() {
      if (!out || !mood) return;
      if (waiting && !audio.isMusicMuted()) void put(mood);
      const held = paused && !clear;
      const left = ducks.includes(mood) ? share : 1;
      const want = audio.isMusicMuted() || hushed ? 0 : levels[mood] * (held ? 0.45 : 1) * left;
      if (want === level) return;
      level = want;
      const now = out.ctx.currentTime;
      // Down in half a second and not in one go, as if a door had closed on it.
      const time = left < 1 && !held ? 0.16 : 0.08;
      out.gain.gain.setTargetAtTime(want, now, hushed ? 0.35 : time);
      out.veil.frequency.setTargetAtTime(held ? 520 : 20000 * VEIL ** ((1 - left) / 0.6), now, time);
    },
    stop() {
      token++;
      waiting = false;
      mood = was = tune = null;
      early = null;
      way.abort();
      fadeOut(0.05);
    }
  };
}
