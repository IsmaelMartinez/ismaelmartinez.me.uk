/**
 * Everything on the island that makes a noise. These are recordings, CC0, cut
 * by `scripts/casks/audio.sh`: beds that go on for as long as he is somewhere,
 * and things that happen once, all through the engine's effects channel.
 * Whatever starts and whatever stops does it over some thousandths of a second,
 * since a sound cut in the middle is a click, and nothing here crackles: with
 * no fire to be seen it was heard as a fault, twice.
 */
import type { GameAudio } from '../engine';
import { outdoors, type Stage } from './scene';
import type { LineKey } from './lines/en';
import type { Hush } from './soundtrack';
import type { Cue, Speaker, Weather } from './story';

// Never written into the script, as a small one would be: the page's policy lets nothing be fetched from there.
const FILES = import.meta.glob<string>('./assets/sound/*.mp3', { query: '?url&no-inline', import: 'default', eager: true });
const urlOf = (name: string): string => FILES[`./assets/sound/${name}.mp3`];

const BEDS = ['waves', 'harbour', 'rain', 'wind', 'pub', 'stream', 'engine'] as const;
export type Bed = (typeof BEDS)[number];
const SHOTS = [
  'foghorn', 'gull', 'moo', 'bray', 'ring', 'plates', 'door', 'paper', 'splash', 'cheer', 'gasp', 'laugh', 'thunder', 'harp', 'up', 'down', 'take', 'plop',
  'bell', 'sand', 'stone', 'wood', 'gravel', 'dunk', 'bleat', 'chain', 'hatch', 'wings', 'feathers', 'choir', 'snap', 'gulp', 'wash', 'horn', 'drip', 'tada', 'sigh', 'faraway'
] as const;
export type Shot = (typeof SHOTS)[number];
/** Seconds over which the end of a bed is laid on its beginning. */
const LAP = 2;
/** How long one that happens once takes to be there, and how long to go, at its own end and where it is cut. */
const [RISE, FALL, CUT] = [0.005, 0.02, 0.12];
/** All of it together goes no higher than this, however many come at once, which leaves the music room above it. */
export const CEILING = 0.47;
/** Up to here it is left as it is. */
const KNEE = 0.4;
/** What is above the knee bent over, so that it leans on the ceiling and does not hit it. */
export const bent = (v: number): number => {
  const over = Math.abs(v) - KNEE;
  return over <= 0 ? v : Math.sign(v) * (KNEE + (CEILING - KNEE) * Math.tanh(over / (CEILING - KNEE)));
};
/** The loudest that the bend is worked out for: past it the browser holds the last value. */
const MOST = 3;
/** Where each footstep is in its recording. */
const STEPS = {
  sand: [0.13, 0.67, 1.23, 1.76, 2.34, 2.86, 3.4, 3.93],
  stone: [0.07, 0.67, 1.24, 1.8, 2.37, 2.98],
  wood: [0.14, 0.76, 1.42, 2.18, 2.85, 3.61, 4.28],
  gravel: [0, 0.96, 2.08, 3.26, 4.18]
} as const satisfies Partial<Record<Shot, readonly number[]>>;
type Ground = keyof typeof STEPS;
/** What he walks on, and how loud he is on it. */
export const underfoot = (stage: Stage): [Ground, number] =>
  stage === 'beach' || stage === 'night' ? ['sand', 0.1]
  : stage === 'hill' ? ['gravel', 0.11]
  : stage === 'deck' || stage === 'pub' || stage === 'house' || stage === 'wreck' ? ['wood', stage === 'deck' ? 0.15 : 0.1]
  : ['stone', stage === 'still' || stage === 'shop' || stage === 'butcher' ? 0.095 : 0.13];

/** How loud each bed is, a little under the music, which is what he would hear from where he stands. */
export function bedsFor(stage: Stage, weather: Weather, hush: Hush = null): Partial<Record<Bed, number>> {
  if (hush === 'all') return {};
  if (hush === 'sea') return { waves: 0.2 };
  // Nothing but the music under the talking there: a crackle and a draught with no fire or door in the picture were only noise.
  if (stage === 'house') return {};
  // Whatever the weather is doing by now, it was a fine night.
  if (stage === 'night') return { waves: 0.4 };
  const out = outdoors(stage) ? 1 : 0.2;
  return {
    ...(stage === 'beach' && { waves: 0.5 }),
    ...(stage === 'harbour' && { harbour: 0.36, waves: 0.16 }),
    // Through the side of it.
    ...(stage === 'wreck' && { waves: 0.16 }),
    ...(stage === 'pub' && { pub: 0.3 }),
    ...(stage === 'square' && { pub: 0.1 }),
    ...(stage === 'hill' && { stream: 0.24 }),
    ...(stage === 'deck' && { waves: 0.36, engine: 0.14 }),
    ...(weather === 'rain' && { rain: 0.4 * out }),
    ...(weather === 'wind' && { wind: 0.42 * out })
  };
}

export type Play = (name: Shot, level: number, at?: number, from?: number, long?: number, rate?: number) => void;

/** What a line sounds like that has something in it to be heard. */
export function playLine(play: Play, line: LineKey): void {
  // From the harbour, once everything has stopped to listen.
  if (line === 'mumcall.quiet') play('faraway', 0.13, 1.8);
  if (line === 'sink.clock') play('drip', 0.4, 2.2);
  // A slip out and a glass in; a drop that comes and one that goes; and what twenty-eight years of thirst sounds like through crockery.
  if (line === 'water.slip') play('paper', 0.24, 0.5);
  if (line === 'water.back') play('plop', 0.3, 1.4);
  if (line === 'water.drip') play('drip', 0.3, 1.3);
  if (line === 'pour.share' || line === 'sip.gone' || line === 'sip.gone2') {
    play('gulp', 0.3, 0.2);
    play('sigh', 0.16, 1.1);
  }
  if (line === 'glass.drinks') for (let i = 0; i < 3; i++) play('gulp', 0.34, 0.15 + i * 0.8, 0, undefined, 1 - i * 0.06);
  if (line === 'glass.lovely') play('plates', 0.2);
  // Under a gravy boat, among plates.
  if (line === 'glass.phone') {
    play('ring', 0.24, 0.1);
    play('plates', 0.08, 0.3);
  }
  if (line === 'glass.turn') play('chain', 0.2, 0.7, 0, 0.35, 1.3);
  if (line === 'glass.pipes') for (let i = 0; i < 4; i++) play('gulp', 0.24 - i * 0.05, 0.2 + i * 0.4, 0, undefined, 0.7 - i * 0.07);
  if (line === 'lions.cough') {
    play('sigh', 0.2, 0.1, 0, 0.5, 0.6);
    play('splash', 0.36, 1);
    play('cheer', 0.1, 1.6);
  }
  // The table, taking it badly.
  if (line.startsWith('serve.')) play('hatch', 0.12 + Number(line.slice(-1)) * 0.05, 0.6);
}

/** What a change sounds like. */
export function playCue(play: Play, name: Cue, weather: Weather, hush: Hush = null): void {
  switch (name) {
    case 'weather':
      if (weather === 'rain') play('thunder', 0.6);
      else if (weather === 'fog') play('foghorn', 0.22);
      else play('harp', 0.16);
      break;
    case 'take': return play('take', 0.25);
    case 'drop': return play('plop', 0.4);
    case 'pack':
      play('wood', 0.25, 0.65, 0, 0.6);
      return play('wood', 0.25, 1.35, 0, 0.6, 0.85);
    case 'swig':
      play('gulp', 0.5);
      return play('feathers', 0.4, 1);
    case 'moo': return play('moo', 0.4);
    case 'steak':
    case 'cauliflower':
    case 'pancetta': return play('harp', 0.45);
    case 'door': return play('door', 0.34);
    case 'hum': return play('laugh', 0.4);
    case 'ring': return hush ? play('faraway', 0.16) : play('ring', 0.3);
    case 'plates': return play('plates', 0.38);
    case 'bill': return play('paper', 0.2);
    // There is only a goat up there to do it.
    case 'gasp': return hush ? undefined : play('gasp', 0.45);
    case 'bray': return play('bray', 0.3);
    case 'cheer': return play('cheer', 0.4);
    case 'throw':
      play('up', 0.14);
      return play('bell', 0.4, 1.35);
    case 'short':
      play('down', 0.14);
      return play('splash', 0.55, 1.2);
    case 'moon':
    case 'night':
    case 'now': return play('harp', 0.14);
    case 'meanwhile':
    case 'back': return play('harp', 0.2);
    case 'interval':
      play('tada', 0.3);
      return play('sigh', 0.35, 1.5);
    case 'dunk':
      play('down', 0.14);
      return play('dunk', 0.5, 0.85);
    case 'bleat': return play('bleat', 0.3);
    case 'hook':
      play('chain', 0.22);
      return play('hatch', 0.45, 1.3);
    case 'wake':
      play('wings', 0.5);
      return play('feathers', 0.35, 0.6);
    case 'choir': return play('choir', 0.5);
    case 'eat':
      play('snap', 0.28);
      return play('gulp', 0.35, 0.4);
    case 'wash': return play('wash', 0.4);
    case 'bell':
      // The church's, played so fast that it is the size of a thimble.
      play('bell', 0.16, 0.1, 0, undefined, 4.2);
      return play('bell', 0.1, 0.3, 0, undefined, 3.7);
    case 'sail': return play('horn', 0.3, 0.3);
    case 'place':
    case 'end':
    case 'leaves':
    case 'catch':
    case 'hat':
    case 'stand':
    case 'dance':
    case 'hush':
    case 'sit':
    case 'rise':
    case 'follow':
    case 'cross':
    case 'shows':
      break;
    case 'climb': return play('drip', 0.3);
    case 'caught':
      play('down', 0.14);
      return play('cheer', 0.25);
    case 'putDown':
      break;
  }
}

export interface Sound {
  /** Fetches the short ones, so that the first of each is on time. */
  ready(): void;
  /** Once a frame: brings the beds in and out. */
  update(stage: Stage, weather: Weather, hush?: Hush): void;
  step(stage: Stage): void;
  /** Whoever says things without words. */
  voice(who: Speaker): void;
  cue(name: Cue, weather: Weather): void;
  /** A line as it goes up, for the few that can be heard. */
  line(line: LineKey): void;
  /** The bell over the button shop's door. */
  tinkle(): void;
  /** Brought down to nothing at once, for a page that is going out of sight, and up again. */
  rest(on: boolean): void;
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

  /** Where everything meets: what can be turned down, and what holds it under the ceiling. */
  let desk: { ctx: BaseAudioContext; gain: GainNode } | null = null;
  const deskOf = (ctx: BaseAudioContext, out: AudioNode): GainNode => {
    if (desk?.ctx !== ctx) {
      const [gain, down, bend] = [ctx.createGain(), ctx.createGain(), ctx.createWaveShaper()];
      // The bend takes from -1 to 1, so what goes in is brought to that.
      down.gain.value = 1 / MOST;
      bend.curve = Float32Array.from({ length: 4097 }, (_, i) => bent((i / 2048 - 1) * MOST));
      gain.connect(down).connect(bend).connect(out);
      desk = { ctx, gain };
    }
    return desk.gain;
  };

  const play: Play = (name, level, at = 0, from = 0, long, rate = 1) => {
    const bus = audio.effectsBus();
    if (!bus) return;
    const due = bus.ctx.currentTime + at;
    void get(name).then(buffer => {
      const now = bus.ctx.currentTime;
      // One that took too long to arrive would only confuse.
      if (!buffer || now > due + 0.6) return;
      const { ctx } = bus;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      // What is asked for is counted in the recording, and what is heard goes by its pace.
      const heard = Math.min(long ?? Infinity, buffer.duration - from) / rate;
      const start = Math.max(now, due);
      const end = start + heard;
      const fall = Math.min(long === undefined ? FALL : CUT, heard / 2);
      // Shut from the outset: the first sample can come a hair before the time it was asked for.
      gain.gain.value = 0;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(level, start + Math.min(RISE, heard / 2));
      gain.gain.setValueAtTime(level, end - fall);
      gain.gain.linearRampToValueAtTime(0, end);
      source.connect(gain).connect(deskOf(ctx, bus.out));
      source.start(start, from);
      source.stop(end + 0.01);
    });
  };

  interface Running { gain: GainNode; level: number; next: number; buffer: AudioBuffer | null; asked: boolean }
  const beds = new Map<Bed, Running>();
  let paces = 0;
  let drops = 0;
  /** When the next gull or foghorn is due, by the clock of the sound itself. */
  let far = 0;
  let quiet: Hush = null;

  return {
    ready() {
      for (const name of SHOTS) void get(name);
    },
    update(stage, weather, hush = null) {
      quiet = hush;
      const bus = audio.effectsBus();
      if (!bus) return;
      const { ctx, out } = bus;
      const now = ctx.currentTime;
      const want = bedsFor(stage, weather, hush);
      for (const name of BEDS) {
        const level = want[name] ?? 0;
        let bed = beds.get(name);
        if (!bed) {
          if (!level) continue;
          const gain = ctx.createGain();
          gain.gain.value = 0;
          gain.connect(deskOf(ctx, out));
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
      // In the distillery it is something dripping, slowly, and never quite when it is expected.
      if (stage === 'still') far = Math.min(far, now + 5);
      if (now > far) {
        if (far && !hush) {
          if (stage === 'still') play('drip', 0.09, 0, 0, undefined, 0.85 + (drops % 3) * 0.1);
          else if (outdoors(stage)) play(weather === 'fog' ? 'foghorn' : 'gull', weather === 'fog' ? 0.14 : 0.07);
        }
        far = now + (stage === 'still' ? 2.2 + (drops++ % 5) * 0.6 : 19 + (paces % 7) * 2);
      }
    },
    step(stage) {
      const [ground, level] = underfoot(stage);
      const spots = STEPS[ground];
      play(ground, level, 0, spots[(paces++ * 11) % spots.length], 0.34);
    },
    voice(who) {
      if (who === 'gull') play('gull', 0.3);
    },
    cue(name, weather) {
      playCue(play, name, weather, quiet);
    },
    line(line) {
      playLine(play, line);
    },
    rest(on) {
      if (!desk) return;
      desk.gain.gain.setTargetAtTime(on ? 0 : 1, desk.ctx.currentTime, on ? 0.012 : 0.06);
    },
    tinkle() {
      // The church's, played so fast that it is the size of a thimble.
      play('bell', 0.16, 0.1, 0, undefined, 4.2);
      play('bell', 0.1, 0.3, 0, undefined, 3.7);
    }
  };
}
