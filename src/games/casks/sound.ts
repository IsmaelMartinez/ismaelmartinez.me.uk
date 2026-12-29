/**
 * Everything on the island that makes a noise. These are recordings, CC0, cut
 * by `scripts/casks/audio.sh`: beds that go on for as long as he is somewhere,
 * and things that happen once, all through the engine's effects channel.
 */
import type { GameAudio } from '../engine';
import type { Stage } from './scene';
import type { Cue, Speaker, Weather } from './story';

const FILES = import.meta.glob<string>('./assets/sound/*.mp3', { query: '?url', import: 'default', eager: true });
const urlOf = (name: string): string => FILES[`./assets/sound/${name}.mp3`];

const BEDS = ['waves', 'harbour', 'rain', 'wind', 'pub', 'fire'] as const;
export type Bed = (typeof BEDS)[number];
const SHOTS = [
  'foghorn', 'gull', 'moo', 'bray', 'ring', 'plates', 'door', 'paper', 'splash', 'cheer', 'gasp', 'laugh', 'thunder', 'harp', 'up', 'down', 'take', 'plop',
  'bell', 'sand', 'stone'
] as const;
export type Shot = (typeof SHOTS)[number];
/** Seconds over which the end of a bed is laid on its beginning. */
const LAP = 2;
/** Where each footstep is in its recording. */
const STEPS: Record<'sand' | 'stone', readonly number[]> = { sand: [0.14, 0.74, 1.34, 2.28, 2.88, 3.84], stone: [0.07, 0.67, 1.24, 1.8, 2.37, 2.98] };

/** How loud each bed is, a little under the music, which is what he would hear from where he stands. */
export function bedsFor(stage: Stage, weather: Weather): Partial<Record<Bed, number>> {
  // Nothing but the music under the talking there: a crackle and a draught with no fire or door in the picture were only noise.
  if (stage === 'house') return {};
  const out = stage === 'pub' || stage === 'shop' ? 0.2 : 1;
  return {
    ...(stage === 'beach' && { waves: 0.5 }),
    ...(stage === 'harbour' && { harbour: 0.36, waves: 0.16 }),
    ...(stage === 'pub' && { pub: 0.32, fire: 0.2 }),
    ...(stage === 'square' && { pub: 0.1 }),
    ...(weather === 'rain' && { rain: 0.4 * out }),
    ...(weather === 'wind' && { wind: 0.42 * out })
  };
}

export type Play = (name: Shot, level: number, at?: number, from?: number, long?: number, rate?: number) => void;

/** What a change sounds like. */
export function playCue(play: Play, name: Cue, weather: Weather): void {
  switch (name) {
    case 'weather':
      if (weather === 'rain') play('thunder', 0.6);
      else if (weather === 'fog') play('foghorn', 0.22);
      else play('harp', 0.16);
      break;
    case 'take': return play('take', 0.35);
    case 'drop': return play('plop', 0.4);
    case 'moo': return play('moo', 0.4);
    case 'steak':
    case 'pancetta': return play('harp', 0.45);
    case 'door': return play('door', 0.6);
    case 'hum': return play('laugh', 0.4);
    case 'ring': return play('ring', 0.3);
    case 'plates': return play('plates', 0.7);
    case 'bill': return play('paper', 0.7);
    case 'gasp': return play('gasp', 0.45);
    case 'bray': return play('bray', 0.3);
    case 'cheer': return play('cheer', 0.4);
    case 'throw':
      play('up', 0.14);
      return play('bell', 0.4, 1.35);
    case 'short':
      play('down', 0.14);
      return play('splash', 0.55, 1.2);
    case 'night':
    case 'now': return play('harp', 0.14);
    case 'meanwhile':
    case 'back': return play('harp', 0.2);
    case 'place':
    case 'end':
      break;
  }
}

export interface Sound {
  /** Fetches the short ones, so that the first of each is on time. */
  ready(): void;
  /** Once a frame: brings the beds in and out. */
  update(stage: Stage, weather: Weather): void;
  step(stage: Stage): void;
  /** Whoever says things without words. */
  voice(who: Speaker): void;
  cue(name: Cue, weather: Weather): void;
  /** The bell over the button shop's door. */
  tinkle(): void;
}

export function createSound(audio: GameAudio, load: (url: string) => Promise<ArrayBuffer> = async url => (await fetch(url)).arrayBuffer()): Sound {
  const kept = new Map<string, Promise<AudioBuffer | null>>();
  const get = (name: string): Promise<AudioBuffer | null> => {
    const ctx = audio.effectsBus()?.ctx;
    if (!ctx) return Promise.resolve(null);
    let buffer = kept.get(name);
    if (!buffer) {
      // A sound that cannot be had is one sound fewer.
      buffer = load(urlOf(name)).then(bytes => ctx.decodeAudioData(bytes)).catch(() => null);
      kept.set(name, buffer);
    }
    return buffer;
  };

  const play: Play = (name, level, at = 0, from = 0, long, rate = 1) => {
    const bus = audio.effectsBus();
    if (!bus) return;
    const due = bus.ctx.currentTime + at;
    void get(name).then(buffer => {
      const now = bus.ctx.currentTime;
      // One that took too long to arrive would only confuse.
      if (!buffer || now > due + 0.6) return;
      const source = bus.ctx.createBufferSource();
      const gain = bus.ctx.createGain();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      gain.gain.value = level;
      source.connect(gain).connect(bus.out);
      if (long === undefined) source.start(Math.max(now, due), from);
      else source.start(Math.max(now, due), from, long);
    });
  };

  interface Running { gain: GainNode; level: number; next: number; buffer: AudioBuffer | null; asked: boolean }
  const beds = new Map<Bed, Running>();
  let paces = 0;
  /** When the next gull or foghorn is due, by the clock of the sound itself. */
  let far = 0;

  return {
    ready() {
      for (const name of SHOTS) void get(name);
    },
    update(stage, weather) {
      const bus = audio.effectsBus();
      if (!bus) return;
      const { ctx, out } = bus;
      const now = ctx.currentTime;
      const want = bedsFor(stage, weather);
      for (const name of BEDS) {
        const level = want[name] ?? 0;
        let bed = beds.get(name);
        if (!bed) {
          if (!level) continue;
          const gain = ctx.createGain();
          gain.gain.value = 0;
          gain.connect(out);
          beds.set(name, (bed = { gain, level: 0, next: 0, buffer: null, asked: false }));
        }
        const on = bed;
        if (level !== on.level) {
          on.level = level;
          on.gain.gain.setTargetAtTime(level, now, 0.6);
        }
        if (!level) continue;
        if (!on.asked) {
          on.asked = true;
          void get(name).then(buffer => void (on.buffer = buffer));
        }
        if (!on.buffer || now < on.next - 0.5) continue;
        const from = Math.max(now, on.next);
        const long = on.buffer.duration;
        const source = ctx.createBufferSource();
        const edge = ctx.createGain();
        source.buffer = on.buffer;
        edge.gain.value = 0;
        edge.gain.setValueAtTime(0, from);
        edge.gain.linearRampToValueAtTime(1, from + LAP);
        edge.gain.setValueAtTime(1, from + long - LAP);
        edge.gain.linearRampToValueAtTime(0, from + long);
        source.connect(edge).connect(on.gain);
        source.start(from);
        on.next = from + long - LAP;
      }
      if (now > far) {
        const outside = stage !== 'pub' && stage !== 'shop' && stage !== 'house';
        if (far && outside) play(weather === 'fog' ? 'foghorn' : 'gull', weather === 'fog' ? 0.14 : 0.07);
        far = now + 19 + (paces % 7) * 2;
      }
    },
    step(stage) {
      const ground = stage === 'beach' ? 'sand' : 'stone';
      const spots = STEPS[ground];
      play(ground, ground === 'sand' ? 0.3 : stage === 'pub' || stage === 'shop' ? 0.16 : 0.22, 0, spots[(paces++ * 5) % spots.length], 0.34);
    },
    voice(who) {
      if (who === 'gull') play('gull', 0.3);
    },
    cue(name, weather) {
      playCue(play, name, weather);
    },
    tinkle() {
      // The church's, played so fast that it is the size of a thimble.
      play('bell', 0.16, 0.1, 0, undefined, 4.2);
      play('bell', 0.1, 0.3, 0, undefined, 3.7);
    }
  };
}
