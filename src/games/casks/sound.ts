/**
 * Everything on the island that makes a noise. These are recordings, CC0, cut
 * by `scripts/casks/audio.sh`: beds that go on for as long as he is somewhere,
 * and things that happen once, all through the engine's effects channel.
 * Whatever starts and whatever stops does it over some thousandths of a second,
 * since a sound cut in the middle is a click, and nothing here crackles: with
 * no fire to be seen it was heard as a fault, twice.
 */
import type { GameAudio } from '../engine';
import { KNOCKS, PEALS } from './knocks';
import { outdoors, type Stage } from './scene';
import type { LineKey } from './lines/en';
import type { Hush } from './soundtrack';
import type { Place } from './places';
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
/** In how many straight pieces a bed comes in or goes out, so that the two of them together are as loud as either. */
const BENDS = 8;
/** Seconds that somebody is left to say something before a gull, a foghorn or a drip has anything to add. */
export const MANNERS = 1.5;
/** At what pace each goes in its turn, since there is one donkey and one pocket and both are heard all evening. */
export const PACES: Partial<Record<Cue, readonly number[]>> = { bray: [1, 0.92, 1.08, 0.85, 1.15], take: [1, 1.06, 0.94] };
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
/** How far into a recording what is to be heard of it begins, where it takes its time about it. */
export const LATE: Partial<Record<Shot, number>> = { gulp: 0.45, paper: 0.25, up: 0.4 };
/** Seconds that a footstep is listened to for. */
const STEP = 0.34;
/**
 * Where each footstep is in its recording, how much it is to be turned up or
 * down to come out like the others, and how long there is of it where the next
 * one comes too soon.
 */
export const STEPS = {
  sand: [[0.13], [0.67], [1.23], [1.76], [2.34], [2.86], [3.4], [3.93, 1, 0.28]],
  stone: [[0.07], [0.67], [1.24], [1.8], [2.37, 1.2], [2.98]],
  // There is a seventh, which is a stamp.
  wood: [[0.14], [0.76, 1.6], [1.42, 0.85], [2.18], [2.85, 1.1], [3.61, 0.83]],
  gravel: [[0], [0.96], [2.08], [3.26], [4.18]]
} as const satisfies Partial<Record<Shot, readonly (readonly [at: number, level?: number, long?: number])[]>>;
type Ground = keyof typeof STEPS;
/** What he walks on, and how loud he is on it. */
export const underfoot = (stage: Stage): [Ground, number] =>
  stage === 'beach' || stage === 'night' ? ['sand', 0.1]
  : stage === 'hill' ? ['gravel', 0.11]
  : stage === 'deck' || stage === 'pub' || stage === 'house' || stage === 'wreck' ? ['wood', stage === 'deck' ? 0.15 : 0.1]
  : ['stone', stage === 'still' || stage === 'shop' || stage === 'butcher' ? 0.095 : 0.13];

/** How loud each bed is, with a crowd in the shop where there is one, a little under the music, which is what he would hear from where he stands. */
export function bedsFor(stage: Stage, weather: Weather, hush: Hush = null, full = false): Partial<Record<Bed, number>> {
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
    // Three hundred and ten of them, being quiet on purpose no longer.
    ...(stage === 'butcher' && full && { pub: 0.06 }),
    ...(stage === 'hill' && { stream: 0.24 }),
    ...(stage === 'deck' && { waves: 0.36, engine: 0.14 }),
    ...(weather === 'rain' && { rain: 0.4 * out }),
    ...(weather === 'wind' && { wind: 0.42 * out })
  };
}

export type Play = (name: Shot, level: number, at?: number, from?: number, long?: number, rate?: number) => void;

/** The church's, played so fast that it is the size of a thimble. */
function tinkles(play: Play, at: number, level = 0.16): void {
  play('bell', level, at, 0, undefined, 4.2);
  play('bell', level * 0.62, at + 0.2, 0, undefined, 3.7);
}
/** A knuckle on a cask, which is a step with nobody on it, played slowly: his, and then, from inside, somebody else's. */
const KNUCKLE = STEPS.wood[0][0];
const knock = (play: Play, at: number, level: number, rate: number): void => play('wood', level, at, KNUCKLE, 0.2, rate);

/** What a line sounds like that has something in it to be heard. */
export function playLine(play: Play, line: LineKey): void {
  // From the harbour, once everything has stopped to listen.
  if (line === 'mumcall.quiet') play('faraway', 0.13, 1.8);
  // The square, hoarse, and the quay.
  if (line === 'hat.crowd') play('cheer', 0.35, 0.15);
  if (line === 'sail.fernando') play('cheer', 0.18, 0.15);
  if (line === 'pub.crowd') play('cheer', 0.4);
  if (line === 'sink.clock') play('drip', 0.4, 2.2);
  // A slip out and a glass in; a drop that comes and one that goes; and what twenty-eight years of thirst sounds like through crockery.
  if (line === 'water.slip') play('paper', 0.24, 0.5);
  if (line === 'water.back') play('plop', 0.3, 1.4);
  if (line === 'water.drip') play('drip', 0.3, 1.3);
  if (line === 'pour.share' || line === 'sip.gone' || line === 'sip.gone2') {
    play('gulp', 0.3, 0.2);
    play('sigh', 0.16, 1.1);
  }
  if (line === 'glass.drinks') for (let i = 0; i < 3; i++) play('gulp', 0.34, 0.15 + i * 0.8, undefined, undefined, 1 - i * 0.06);
  if (line === 'glass.lovely') play('plates', 0.42);
  // Under a gravy boat, among plates, which go when it does.
  if (line === 'glass.phone') {
    play('ring', 0.24, 0.1);
    for (const at of [0.15, 0.4, 0.65]) play('plates', 0.35, at, 0.14, 0.2);
  }
  if (line === 'glass.turn') play('chain', 0.2, 0.7, 0, 0.35, 1.3);
  if (line === 'glass.pipes') for (let i = 0; i < 4; i++) play('gulp', 0.24 - i * 0.05, 0.2 + i * 0.4, undefined, undefined, 0.7 - i * 0.07);
  if (line === 'lions.cough') {
    play('sigh', 0.2, 0.1, 0, 0.5, 0.6);
    play('splash', 0.36, 1);
    play('cheer', 0.1, 1.6);
  }
  if (line === 'hide.wind' || line === 'shut.bell') tinkles(play, 0.35);
  if (line === 'pack.bell') PEALS.forEach((at, i) => tinkles(play, at, 0.16 - i * 0.015));
  if (line === 'sail.knock') {
    for (const at of KNOCKS.his) knock(play, at, 0.5, 0.7);
    for (const at of KNOCKS.back) knock(play, at, 0.25, 0.55);
  }
  // Into the silence, and not before it.
  if (line === 'slice.silence') play('plates', 0.5, 0.4);
  // They begin when it is said that they do, and once more, a long way off, with their hats in their hands.
  if (line === 'sure.two') play('choir', 0.5);
  if (line === 'sure.three') play('choir', 0.2);
  if (line === 'waiter.snip' || line === 'crab.snip') play('snap', 0.25);
  if (line === 'angels.snore') {
    play('sigh', 0.2, 0.2, 0, undefined, 0.5);
    play('snap', 0.12, 1.9);
  }
  // The table, taking it badly.
  if (line.startsWith('serve.')) play('hatch', 0.12 + Number(line.slice(-1)) * 0.05, 0.6);
}

/** What a change sounds like, the so-manieth time it is heard. */
export function playCue(play: Play, name: Cue, weather: Weather, hush: Hush = null, time = 0): void {
  const paces = PACES[name];
  const pace = paces?.[time % paces.length];
  switch (name) {
    case 'weather':
      if (weather === 'rain') play('thunder', 0.6);
      else if (weather === 'fog') play('foghorn', 0.22);
      else play('harp', 0.16);
      break;
    case 'take': return play('take', 0.25, 0, undefined, undefined, pace);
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
    case 'plates': return play('plates', 0.4);
    case 'bill': return play('paper', 0.2);
    // There is only a goat up there to do it.
    case 'gasp': return hush ? undefined : play('gasp', 0.45);
    case 'bray': return play('bray', 0.3, 0, undefined, undefined, pace);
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
    case 'bell': return tinkles(play, 0.1);
    case 'sail': return play('horn', 0.3, 0.3);
    case 'place':
    case 'end':
    case 'leaves':
    case 'hat':
    case 'stand':
    case 'dance':
    case 'hush':
    case 'sit':
    case 'rise':
    case 'follow':
    case 'cross':
    case 'shows':
    // They have not been told what to sing.
    case 'seats':
      break;
    // Out it comes, and what it was full of goes back.
    case 'catch':
      play('plop', 0.35, 0.55);
      play('drip', 0.14, 1.25);
      return play('drip', 0.09, 1.7, 0, undefined, 0.9);
    case 'climb': return play('drip', 0.3);
    case 'caught':
      play('down', 0.14);
      return play('cheer', 0.25);
    case 'putDown':
      break;
  }
}

/** Whether he has let himself out by a door that is heard on the way in. The two shops have a bell for it. */
export const letsOut = (from: Place, to: Place): boolean => (from === 'pub' || from === 'still' || from === 'house' || from === 'wreck') && to !== 'night' && to !== 'deck';

/** Whether the bell over a shop's door goes as he does. The first time into the butcher's it has a line to itself, and rings with that. */
export const rings = (from: Place, to: Place, opened: boolean): boolean => from === 'shop' || to === 'shop' || from === 'butcher' || (to === 'butcher' && opened);

/** Seconds from one gull or foghorn to the next, and from one drop to the next once the first few have been heard. */
const GAPS = [19, 31, 24, 43, 27] as const;
const DROPS = [9, 13, 10, 14, 11] as const;
const FEW = 5;

export interface Sound {
  /** Fetches the short ones, so that the first of each is on time. */
  ready(): void;
  /** Once a frame: brings the beds in and out. */
  update(stage: Stage, weather: Weather, hush?: Hush, full?: boolean): void;
  /** One foot down, softer where it is the story that walks him. */
  step(stage: Stage, soft?: number): void;
  /** The door behind him. */
  shut(): void;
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

/** How long before a sound that did not come is asked for again, in milliseconds. */
const AGAIN = 10_000;

export function createSound(audio: GameAudio, load: (url: string) => Promise<ArrayBuffer> = async url => (await fetch(url)).arrayBuffer()): Sound {
  const kept = new Map<string, Promise<AudioBuffer | null>>();
  const get = (name: string): Promise<AudioBuffer | null> => {
    const ctx = audio.effectsBus()?.ctx;
    if (!ctx) return Promise.resolve(null);
    let buffer = kept.get(name);
    if (!buffer) {
      // A sound that cannot be had is one sound fewer, until it is asked for again.
      buffer = load(urlOf(name)).then(bytes => ctx.decodeAudioData(bytes)).catch(() => {
        setTimeout(() => kept.delete(name), AGAIN);
        return null;
      });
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

  const play: Play = (name, level, at = 0, from = LATE[name] ?? 0, long, rate = 1) => {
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
  /** How many gulls or foghorns there have been, and how many drops since he came in where it drips. */
  let calls = 0;
  let drops = 0;
  let there: Stage | null = null;
  /** When the next gull or foghorn is due, by the clock of the sound itself. */
  let far = 0;
  /** When somebody last began to say something. */
  let said = -Infinity;
  const heard = new Map<Cue, number>();
  let quiet: Hush = null;

  return {
    ready() {
      for (const name of SHOTS) void get(name);
    },
    update(stage, weather, hush = null, full = false) {
      quiet = hush;
      const bus = audio.effectsBus();
      if (!bus) return;
      const { ctx, out } = bus;
      const now = ctx.currentTime;
      const want = bedsFor(stage, weather, hush, full);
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
          void get(name).then(buffer => {
            on.buffer = buffer;
            if (!buffer) setTimeout(() => (on.asked = false), AGAIN);
          });
        }
        if (!on.buffer || now < on.next - 0.5) continue;
        const from = Math.max(now, on.next);
        const long = on.buffer.duration;
        const source = ctx.createBufferSource();
        const edge = ctx.createGain();
        source.buffer = on.buffer;
        edge.gain.value = 0;
        edge.gain.setValueAtTime(0, from);
        for (let i = 1; i <= BENDS; i++) edge.gain.linearRampToValueAtTime(Math.sin((i / BENDS) * (Math.PI / 2)), from + (LAP * i) / BENDS);
        edge.gain.setValueAtTime(1, from + long - LAP);
        for (let i = 1; i <= BENDS; i++) edge.gain.linearRampToValueAtTime(i === BENDS ? 0 : Math.cos((i / BENDS) * (Math.PI / 2)), from + long - LAP + (LAP * i) / BENDS);
        source.connect(edge).connect(on.gain);
        source.start(from);
        on.next = from + long - LAP;
      }
      // In the distillery it is something dripping, never quite when it is expected, and less and less once it has been heard.
      if (stage === 'still' && there !== 'still') {
        far = Math.min(far || Infinity, now + 3);
        drops = 0;
      }
      there = stage;
      if (now > far && now - said > MANNERS) {
        if (far && !hush) {
          if (stage === 'still') play('drip', 0.09, 0, 0, undefined, 0.85 + (drops % 3) * 0.1);
          else if (outdoors(stage)) play(weather === 'fog' ? 'foghorn' : 'gull', weather === 'fog' ? 0.14 : 0.07);
        }
        far = now + (stage !== 'still' ? GAPS[calls++ % GAPS.length] : ++drops < FEW ? 3 : DROPS[drops % DROPS.length]);
      }
    },
    step(stage, soft = 1) {
      const [ground, level] = underfoot(stage);
      const spots: readonly (readonly [number, number?, number?])[] = STEPS[ground];
      const [from, even = 1, long = STEP] = spots[(paces++ * 11) % spots.length];
      play(ground, level * soft * even, 0, from, long);
    },
    shut() {
      play('door', 0.25);
    },
    voice(who) {
      if (who === 'gull') play('gull', 0.3);
    },
    cue(name, weather) {
      const time = heard.get(name) ?? 0;
      heard.set(name, time + 1);
      playCue(play, name, weather, quiet, time);
    },
    line(line) {
      said = audio.effectsBus()?.ctx.currentTime ?? said;
      playLine(play, line);
    },
    rest(on) {
      if (!desk) return;
      desk.gain.gain.setTargetAtTime(on ? 0 : 1, desk.ctx.currentTime, on ? 0.012 : 0.06);
    },
    tinkle() {
      tinkles(play, 0.1);
    }
  };
}
