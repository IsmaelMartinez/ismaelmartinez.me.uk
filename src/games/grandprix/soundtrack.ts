/**
 * The records the Grand Prix plays: real tracks by Kevin MacLeod, CC BY 4.0,
 * cut and levelled by `scripts/grandprix/music.sh`. One is loaded at a time,
 * when it is first wanted, and decoded a few seconds ahead of itself (`mp3.ts`). The arcade engine still owns the audio context and
 * the music button; this follows both.
 */
import type { GameAudio } from '../engine/audio';
import { pieceOf, reelOf } from './mp3';
import action from './assets/music/eighties-action.mp3?url';
import blown from './assets/music/blown-away.mp3?url';
import exhilarate from './assets/music/exhilarate.mp3?url';
import freak from './assets/music/furious-freak.mp3?url';
import pump from './assets/music/pump.mp3?url';
import ready from './assets/music/ready-aim-fire.mp3?url';
import shiny from './assets/music/shiny-tech.mp3?url';

export type Mood = 'menu' | 'race' | 'podium';
export interface Tune {
  title: string;
  url: string;
}

export const TUNES: Record<Mood, readonly Tune[]> = {
  menu: [{ title: 'Eighties Action', url: action }],
  race: [
    { title: 'Exhilarate', url: exhilarate }, { title: 'Blown Away', url: blown }, { title: 'Ready Aim Fire', url: ready },
    { title: 'Furious Freak', url: freak }, { title: 'Shiny Tech', url: shiny }
  ],
  podium: [{ title: 'Pump', url: pump }]
};
/** What the licence asks to be said wherever the tracks are played. */
export const MUSIC_CREDIT = {
  text: `“${[...new Set(Object.values(TUNES).flat().map(q => q.title))].join('”, “')}” Kevin MacLeod (incompetech.com)`,
  licence: 'https://creativecommons.org/licenses/by/4.0/'
} as const;

/** Under the engine in a race, a little more present in the menus. */
const LEVEL: Record<Mood, number> = { menu: 0.5, race: 0.4, podium: 0.6 };

/** What is left of its highs at four tenths of its level: a tune at half its strength still has cymbals where a wheel nut has its ring. */
const VEIL = 1800 / 20000;

export interface Soundtrack {
  /** Changes to the menu's music or the race's; asking for what is already on changes nothing. */
  play(mood: Mood): void;
  /** Held back and muffled behind a menu, without losing its place. */
  pause(on: boolean): void;
  /** How much of a race's tune is left, from 0 to 1, for as long as something else is to be heard: it goes softer and further off, without losing its place. */
  duck(share: number): void;
  /** Every frame: keeps up with the music button. */
  update(): void;
  stop(): void;
}

export function createSoundtrack(audio: GameAudio, load: (url: string) => Promise<ArrayBuffer> = async url => (await fetch(url)).arrayBuffer()): Soundtrack {
  let mood: Mood | null = null;
  /** What to go on to once this one ends. */
  let then: Mood | null = null;
  let turn = 0;
  let token = 0;
  let live: { sources: Set<AudioBufferSourceNode>; gain: GainNode } | null = null;
  let out: { ctx: BaseAudioContext; gain: GainNode; veil: BiquadFilterNode } | null = null;
  let paused = false;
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

  const put = async (next: Mood): Promise<void> => {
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
    fadeOut(0.5);
    const list = TUNES[next];
    const tune = list[next === 'race' ? turn++ % list.length : 0];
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
      void put(then ?? (next === 'podium' ? 'menu' : next));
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
      // The podium has its moment before the menu's tune comes back.
      if (next === 'menu' && mood === 'podium') then = 'menu';
      else void put(next);
    },
    pause(on) {
      paused = on;
    },
    duck(to) {
      share = to;
    },
    update() {
      if (!out || !mood) return;
      const left = mood === 'race' ? share : 1;
      const want = audio.isMusicMuted() ? 0 : LEVEL[mood] * (paused ? 0.45 : 1) * left;
      if (want === level) return;
      level = want;
      const now = out.ctx.currentTime;
      // Down in half a second and not in one go, as if a door had closed on it.
      const time = left < 1 && !paused ? 0.16 : 0.08;
      out.gain.gain.setTargetAtTime(want, now, time);
      out.veil.frequency.setTargetAtTime(paused ? 520 : 20000 * VEIL ** ((1 - left) / 0.6), now, time);
    },
    stop() {
      token++;
      mood = null;
      fadeOut(0.05);
    }
  };
}
