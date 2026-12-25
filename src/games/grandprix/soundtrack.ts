/**
 * The records the Grand Prix plays: real tracks by Kevin MacLeod, CC BY 4.0,
 * cut and levelled by `scripts/grandprix/music.sh`. One is loaded at a time,
 * when it is first wanted. The arcade engine still owns the audio context and
 * the music button; this follows both.
 */
import type { GameAudio } from '../engine/audio';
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

export interface Soundtrack {
  /** Changes to the menu's music or the race's; asking for what is already on changes nothing. */
  play(mood: Mood): void;
  /** Held back and muffled behind a menu, without losing its place. */
  pause(on: boolean): void;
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
  let live: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  let out: { ctx: BaseAudioContext; gain: GainNode; veil: BiquadFilterNode } | null = null;
  let paused = false;
  let level = -1;

  const fadeOut = (seconds: number): void => {
    if (!live || !out) return;
    const { source, gain } = live;
    live = null;
    source.onended = null;
    gain.gain.setTargetAtTime(0, out.ctx.currentTime, seconds / 3);
    source.stop(out.ctx.currentTime + seconds * 2);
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
    let buffer: AudioBuffer;
    try {
      buffer = await ctx.decodeAudioData(await load(tune.url));
    } catch {
      // No music, then; the race goes on. The next change of screen tries again.
      if (mine === token) mood = null;
      return;
    }
    // Something else was asked for while this one was loading.
    if (mine !== token) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    source.connect(gain).connect(desk.veil);
    source.onended = () => {
      if (mine !== token) return;
      live = null;
      void put(then ?? (next === 'podium' ? 'menu' : next));
    };
    source.start();
    live = { source, gain };
    level = -1;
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
    update() {
      if (!out || !mood) return;
      const want = audio.isMusicMuted() ? 0 : LEVEL[mood] * (paused ? 0.45 : 1);
      if (want === level) return;
      level = want;
      const now = out.ctx.currentTime;
      out.gain.gain.setTargetAtTime(want, now, 0.08);
      out.veil.frequency.setTargetAtTime(paused ? 520 : 20000, now, 0.08);
    },
    stop() {
      token++;
      mood = null;
      fadeOut(0.05);
    }
  };
}
