/**
 * What a Grand Prix sounds like: recorded engines (`engines.ts`), and tyres,
 * wind, kerbs, the crowd (`crowdsound.ts`) and the crew (`pitsound.ts`) synthesised. All of it goes through the effects
 * channel, so the effects toggle silences it live.
 */
import type { EffectsBus, GameAudio } from '../engine/audio';
import type { Noise } from './arrival';
import { clamp, seededRng } from '../engine/math';
import { IDLE, REDLINE } from './car';
import { createBarks, createEngines, turn, type Cylinders, type Engines, type Recording } from './engines';
import { BESIDE, createBeside } from './beside';
import { smooth } from './change';
import { createCrowdSound, recordAll, type CrowdSound } from './crowdsound';
import { airOver, bedsOf, closeBy, createPassing, LEAD, makesWay, revving, silent } from './feel';
import { bakeAll, createPitSound, limited, roomAt, type PitSound } from './pitsound';
import { pitSide } from './pits';
import type { Uproar } from './gl/mood';
import type { Cue } from './home';
import type { Racer, Session } from './race';
import { touches } from './ride';
import { TEAMS, type TeamId } from './teams';
import { TEMPER, type Temper } from './temper';
import { RANK, myTurn } from './turns';

/** Revs the loops are built at; playback rate does the rest. */
const LOOP_RPM = 9000;
/** Engines and beds against the one-shots, set by measurement: flat out, the car sits about 5 dB over the tune. */
const ENGINE = 0.29;
/** The recorded engines, set to be as loud as the synthesised ones over the same drive. */
const RECORDED = 1.45;
const BED = 0.4;
/** What a tow takes off the player's own engine, and the buffeting that comes up in its place against the other beds: set by measurement, to leave the whole no louder. */
const TOWED = 0.4;
const WAKE = 1.5;
/**
 * Where a bang is bent over and where it stops, of full scale. Under the first it is as it was; nothing of it, not two at once, goes past
 * the second, which leaves room for the engine and the loudest of the records on top.
 */
export const KNEE = 0.34;
export const CEILING = 0.515;
/** As far in as the bender reads: two bangs in one go come to some four times full scale. */
const REACHES = 4;

/** What a bang of `x` comes out as: untouched to `KNEE`, then bent ever flatter towards `CEILING`. Pure. */
export const bent = (x: number): number => {
  const over = Math.abs(x) - KNEE;
  return over <= 0 ? x : Math.sign(x) * (KNEE + (CEILING - KNEE) * Math.tanh(over / (CEILING - KNEE)));
};

/** Rivals that are heard one by one, and how far off, m. */
const VOICES = 4;
const REACH = 130;
/** Seconds of a start for which the field is louder and the player's own engine lower, if they have not changed up before. */
const OPENING = 7;

/**
 * The moment a stop is for: how much louder the player's own engine is than on the road (`gain`), how much deeper (`body`, dB), how far
 * above its own revs it is heard as the wheels break loose (`flare`), and the tyres' part of it (`tear`, 0 to 1). It opens with the
 * board and is over two seconds later. Nothing of this is in the car. Pure.
 */
export function goOf(p: { phase: string; gone?: number } | null, spin: number): { gain: number; body: number; flare: number; tear: number } {
  const t = p?.phase === 'out' ? p.gone ?? 9 : 9;
  if (t > 2) return { gain: 1, body: 0, flare: 1, tear: 0 };
  const q = 1 - clamp((t - 0.4) / 1.5, 0, 1);
  const eased = q * q * (3 - 2 * q);
  return {
    gain: 1 + (1.15 + 0.75 * Math.exp(-t * 2.6)) * eased, body: 4 * eased,
    // The first gear bites at two thirds of the revs it was held at; the ear is let down there over a third of a second and not in one frame.
    flare: 1 + (0.34 * Math.exp(-t * 7) + 0.1 * clamp(spin, 0, 1)) * eased,
    tear: clamp((spin - 0.2) * 2.4, 0, 1) * eased
  };
}

/** And what is left then of everybody else, crowd and engines, for the four tenths of a second in which it breaks out: some five decibels less, and back again before it is missed. Pure. */
export function besideGo(p: { phase: string; gone?: number } | null): number {
  const t = p?.phase === 'out' ? p.gone ?? 9 : 9;
  return 0.55 + 0.45 * clamp((t - 0.4) / 0.5, 0, 1);
}

/**
 * What is left of the music while the crew are at the car: 1 on the road, `UNDER` from the moment the car swings into its box until the
 * engine has had its say, and whole again two seconds after the go. A tune at full level lies on just what a stop is told by. Pure.
 */
export const UNDER = 0.4;
export function tuneOf(p: { phase: string; drawn?: boolean; gone?: number } | null): number {
  if (!p || (p.phase === 'in' && !p.drawn)) return 1;
  const q = p.phase === 'out' ? clamp(((p.gone ?? 9) - 0.6) / 1.2, 0, 1) : 0;
  return UNDER + (1 - UNDER) * q * q * (3 - 2 * q);
}

/** What is taken out of the engines and out of everything else, dB round 1100 Hz, while the crew say "Go!": the word lives there. */
export const WORD_ROOM = -14;

/**
 * One loop of a synthesised engine, which stands in until the recordings are
 * there, or if they never come: every cylinder's exhaust pulse, a ringing decay, laid
 * end to end over whole cycles so the loop closes on itself. The cylinders
 * differ a little from each other and always in the same way, which is what
 * puts the growl under the scream. Pure.
 */
export function engineLoop(cylinders: number, rate: number, seed: number): Float32Array<ArrayBuffer> {
  const rng = seededRng(seed);
  const cycles = 20;
  const cycle = (120 / LOOP_RPM) * rate;
  const n = Math.round(cycle * cycles);
  const out = new Float32Array(n);
  const each = Array.from({ length: cylinders }, () => ({ level: 0.72 + 0.56 * rng(), late: (rng() - 0.5) * 0.1, ring: 0.92 + 0.16 * rng() }));
  const span = cycle / cylinders;
  // Longer pipes for fewer cylinders: a V8 rings lower and slower than a V12.
  const pipe = { 8: 620, 10: 760, 12: 880 }[cylinders] ?? 700;
  for (let k = 0; k < cycles * cylinders; k++) {
    const c = each[k % cylinders];
    const at = ((k + c.late) * n) / (cycles * cylinders);
    const level = c.level * (0.94 + 0.12 * rng());
    const long = Math.min(n, Math.ceil(span * 7));
    for (let q = 0; q < long; q++) {
      const t = q / rate;
      const rise = Math.min(1, q / (span * 0.1));
      const v = rise * (Math.exp(-t * 900) * 1.1 + Math.exp(-t * 420) * Math.sin(2 * Math.PI * pipe * c.ring * t) * 0.8 + Math.exp(-t * 700) * Math.sin(2 * Math.PI * pipe * 2.7 * c.ring * t) * 0.45);
      out[(Math.floor(at) + q + n) % n] += v * level;
    }
  }
  let mean = 0;
  for (const v of out) mean += v / n;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    out[i] = Math.tanh((out[i] - mean) * 1.3);
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < n; i++) out[i] /= peak || 1;
  return out;
}

/** An engine started for somebody to hear: it settles, is opened up twice, higher the second time, and is off again. Revs, throttle and how loud, or nothing before and after. Pure. */
export const SHOWN = 2.4;
export function showOf(t: number): { rpm: number; gas: number; gain: number } | null {
  if (t < 0 || t >= SHOWN) return null;
  const stab = (from: number, peak: number, falls: number): number => (t < from ? 0 : t < peak ? smooth(from, peak, t) : Math.exp(-(t - peak) / falls));
  const [one, two] = [stab(0.4, 0.64, 0.2), stab(1.02, 1.32, 0.24)];
  const gas = (t > 0.4 && t < 0.64) || (t > 1.02 && t < 1.32) ? 1 : 0;
  return { rpm: IDLE + Math.max((11000 - IDLE) * one, (12700 - IDLE) * two), gas, gain: smooth(0, 0.12, t) * (1 - smooth(1.95, SHOWN, t)) };
}

export interface RaceSound {
  /** Makes beforehand what would otherwise be made in the first frames of a race. To be waited for behind a loading screen; without it they still are. */
  prepare(): Promise<void>;
  /** Every frame while a session is on screen. `uproar` is how loud the stands are here (`uproarOf` in `gl/mood.ts`). */
  update(s: Session, dt: number, inside: boolean, uproar?: Uproar): void;
  /** The stands alone, every frame of a scene in which nobody drives. */
  stands(uproar: Uproar): void;
  /** An engine on show, every frame: `t` seconds since it was started for whoever is looking. Nothing once it is off again. */
  show(team: TeamId, t: number): void;
  /** The player's as it is brought to its board: revs, throttle and how loud, or nothing. */
  runs(team: TeamId, now: { rpm: number; gas: number; gain: number } | null): void;
  /** What people do and what they do it to, on the way home and at the end of it. `pan` is the side it is on, -1 to 1. */
  heard(what: Cue['what'] | Noise, pan?: number): void;
  /** Holds or releases everything that sustains. */
  hush(on: boolean): void;
  beep(high: boolean): void;
  hit(force: number, wall: boolean): void;
  /** `wait` is seconds from now, for what would otherwise be rung over the crew's "Go!". */
  chime(good: boolean, wait?: number): void;
  cheer(level: number, wait?: number): void;
  tick(): void;
  /** Through standing water. */
  splash(force: number): void;
  stop(): void;
}

type Tone = Temper['voice'];
/** Nobody's in particular. */
const ANYONE: Tone = { pitch: 1, body: 0, air: 15000, pops: 1 };
/** How much of an engine's top the ear is let have, against the plainest of them. */
const airy = (tone: Tone): number => 0.6 + (0.4 * tone.air) / ANYONE.air;

interface Voice {
  /** Revs, throttle, and how quickly to get there. */
  set(rpm: number, load: number, time: number): void;
  stop(at: number): void;
  recorded: boolean;
  filter: BiquadFilterNode;
  body: BiquadFilterNode;
  gain: GainNode;
  pan: StereoPannerNode;
  cylinders: Cylinders;
  /** What makes it that team's and no other's, and the gear it was last heard in. */
  tone: Tone;
  gear: number;
}

export function createRaceSound(audio: GameAudio, load: (url: string) => Promise<ArrayBuffer> = async url => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  return r.arrayBuffer();
}): RaceSound {
  let bus: EffectsBus | null = null;
  let master: GainNode | null = null;
  /** The engines have a desk of their own: the limiter that holds the bangs would flatten them. */
  let motor: GainNode | null = null;
  /** And so have the bangs: held like the rest, and then their tops bent over, so that no crash goes over full scale. */
  let crash: GainNode | null = null;
  /** The crew's word has one of its own, and both of the others are hollowed out for it. */
  let word: GainNode | null = null;
  let hollow: BiquadFilterNode[] = [];
  let engines: Engines | null = null;
  let bark: ReturnType<typeof createBarks> | null = null;
  const loops = new Map<number, AudioBuffer>();
  let mine: Voice | null = null;
  const others = new Map<number, Voice>();
  /** The nearest of them, and how far off, nearest first: filled anew every frame and never made anew. */
  const near = new Int32Array(VOICES);
  const far = new Float64Array(VOICES);
  const level = silent();
  /** On the grid and off it, everybody else at once, from the left and from the right. */
  let field: [Voice, Voice] | null = null;
  /** The player's own engine as it gives way: to a knock, and to somebody beside it. */
  let stunned = 0;
  let stun = 1;
  let beset = 1;
  let moving = 1;
  /** How deep in somebody's wake, as the ear has it: a car that is lost sight of all at once does not let go of the sound all at once. */
  let wake = 0;
  /** Seconds the boost has been on, and how long the car is still taken to be lying along a wall. */
  let shoved = 0;
  let scraping = 0;
  let noise: AudioBuffer | null = null;
  let box: PitSound | null = null;
  let crowd: CrowdSound | null = null;
  /** What the pit lane's limiter does to the player's engine: a gate, and how deep it cuts. */
  let stutter: { gate: GainNode; depth: GainNode } | null = null;
  const beds: Record<string, { gain: GainNode; filter: BiquadFilterNode }> = {};
  /** The voice that goes through it. */
  let through: Voice | null = null;
  /** The same for the knocks of a kerb, which are as many a second as the car goes over. */
  let ribs: { beat: OscillatorNode; depth: GainNode; tone: GainNode } | null = null;
  /** The people in the stands, from the first time that any are asked for. */
  const people = (): CrowdSound => (crowd ??= createCrowdSound(bus!.ctx, master!));
  let hushed = false;
  let lift = 0;
  let gear = 1;
  const beside = createBeside(BESIDE.heard);
  let clock = 0;

  const ready = (): EffectsBus | null => {
    if (bus) return bus;
    bus = audio.effectsBus();
    if (!bus) return null;
    const { ctx, out } = bus;
    master = ctx.createGain();
    master.gain.value = 1;
    const squash = ctx.createDynamicsCompressor();
    squash.threshold.value = -16;
    squash.ratio.value = 5;
    word = ctx.createGain();
    word.gain.value = 1;
    word.connect(out);
    hollow = [0, 1].map(() => {
      const f = ctx.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = 1100;
      f.Q.value = 0.6;
      f.gain.value = 0;
      f.connect(out);
      return f;
    });
    master.connect(squash).connect(hollow[0]);
    crash = ctx.createGain();
    crash.gain.value = 1;
    const catches = ctx.createDynamicsCompressor();
    catches.threshold.value = squash.threshold.value;
    catches.ratio.value = squash.ratio.value;
    const into = ctx.createGain();
    into.gain.value = 1 / REACHES;
    const bender = ctx.createWaveShaper();
    bender.curve = Float32Array.from({ length: 2049 }, (_, k) => bent((k / 1024 - 1) * REACHES));
    crash.connect(catches).connect(into).connect(bender).connect(hollow[0]);
    motor = ctx.createGain();
    motor.gain.value = 1;
    const hold = ctx.createDynamicsCompressor();
    hold.threshold.value = -10;
    hold.ratio.value = 2.5;
    hold.attack.value = 0.01;
    hold.release.value = 0.15;
    motor.connect(hold).connect(hollow[1]);
    bark = createBarks(ctx, motor);
    box = createPitSound(ctx, master, word, load);
    engines = createEngines(ctx, load);
    for (const file of [8, 10, 12, 'barks'] as const) engines.get(file);
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = noise.getChannelData(0);
    const rng = seededRng(77);
    for (let i = 0; i < d.length; i++) d[i] = rng() * 2 - 1;
    // Two tapes for all of them, each heard through whichever filters are open.
    const tapes = [0, 1].map(() => {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      return source;
    });
    const bed = (tape: 0 | 1, name: string, type: BiquadFilterType, hz: number, q: number): void => {
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = hz;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      tapes[tape].connect(filter).connect(gain).connect(master!);
      beds[name] = { gain, filter };
    };
    bed(0, 'wind', 'bandpass', 700, 0.7);
    bed(1, 'road', 'bandpass', 700, 0.9);
    bed(0, 'kerb', 'bandpass', 900, 0.8);
    bed(1, 'squeal', 'bandpass', 1150, 9);
    bed(1, 'boost', 'bandpass', 900, 1.6);
    bed(0, 'rumble', 'lowpass', 120, 1);
    bed(1, 'gravel', 'bandpass', 2300, 0.7);
    bed(0, 'brakes', 'bandpass', 480, 1.4);
    bed(0, 'rain', 'highpass', 3200, 0.5);
    // Where the player's engine has least to say, and a telephone can still say something.
    bed(1, 'wake', 'bandpass', 420, 0.9);
    for (const tape of tapes) tape.start(0, rng() * 2);
    return bus;
  };

  const synth = (cylinders: Cylinders, rpm: number, to: AudioNode): Pick<Voice, 'set' | 'stop'> => {
    const { ctx } = bus!;
    let b = loops.get(cylinders);
    if (!b) {
      const data = engineLoop(cylinders, ctx.sampleRate, cylinders * 31);
      b = ctx.createBuffer(1, data.length, ctx.sampleRate);
      b.copyToChannel(data, 0);
      loops.set(cylinders, b);
    }
    const source = ctx.createBufferSource();
    source.buffer = b;
    source.loop = true;
    source.playbackRate.value = rpm / LOOP_RPM;
    const level = ctx.createGain();
    level.gain.value = 0;
    source.connect(level).connect(to);
    source.start();
    return {
      set(revs, gas, time) {
        source.playbackRate.setTargetAtTime(revs / LOOP_RPM, ctx.currentTime, time);
        level.gain.setTargetAtTime((ENGINE / RECORDED) * (0.32 + 0.36 * gas + 0.2 * clamp((revs - IDLE) / (REDLINE - IDLE), 0, 1)), ctx.currentTime, 0.02);
      },
      stop: at => source.stop(at)
    };
  };
  const voice = (cylinders: Cylinders, rpm: number, own: boolean, tone = ANYONE): Voice => {
    const { ctx } = bus!;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const pan = ctx.createStereoPanner();
    // Sitting in front of it, the engine is heard through the car as well.
    const body = ctx.createBiquadFilter();
    body.type = 'lowshelf';
    body.frequency.value = 320;
    body.gain.value = tone.body;
    filter.connect(body).connect(gain).connect(pan).connect(motor!);
    const tape = engines!.get(cylinders);
    return { ...(tape ? turn(ctx, tape, cylinders, rpm * tone.pitch, filter, own) : synth(cylinders, rpm * tone.pitch, filter)), recorded: Boolean(tape), filter, body, gain, pan, cylinders, tone, gear: 0 };
  };
  /** Made when the limiter first holds a car. It cuts by the sound's own clock, since the frames are far too coarse for it. */
  const limiting = (on: boolean): void => {
    if (!stutter) {
      if (!on) return;
      const { ctx } = bus!;
      const gate = ctx.createGain();
      gate.connect(motor!);
      const beat = ctx.createOscillator();
      beat.type = 'square';
      beat.frequency.value = 17;
      // Rounded a little, or every cut is a click.
      const soft = ctx.createBiquadFilter();
      soft.type = 'lowpass';
      soft.frequency.value = 130;
      const depth = ctx.createGain();
      depth.gain.value = 0;
      beat.connect(soft).connect(depth).connect(gate.gain);
      beat.start();
      stutter = { gate, depth };
    }
    to(stutter.depth.gain, on ? 0.34 : 0, 0.03);
    to(stutter.gate.gain, on ? 0.66 : 1, 0.03);
    if (mine && through !== mine) {
      mine.pan.disconnect();
      mine.pan.connect(stutter.gate);
      through = mine;
    }
  };
  /** Made when a kerb is first touched, and beating by the sound's own clock as well: noise let through a rib at a time, and the hum the ribs make. */
  const clatter = (much: number, hz: number): void => {
    const { gain, filter } = beds.kerb;
    if (!ribs) {
      if (!much) return;
      const { ctx } = bus!;
      const beat = ctx.createOscillator();
      beat.type = 'square';
      const soft = ctx.createBiquadFilter();
      soft.type = 'lowpass';
      soft.frequency.value = 700;
      const depth = ctx.createGain();
      depth.gain.value = 0;
      const tone = ctx.createGain();
      tone.gain.value = 0;
      beat.connect(soft).connect(depth).connect(gain.gain);
      beat.connect(tone).connect(filter);
      beat.start();
      ribs = { beat, depth, tone };
    }
    if (much) to(ribs.beat.frequency, hz, 0.02);
    to(gain.gain, much * 0.55, 0.012);
    to(ribs.depth.gain, much * 0.45, 0.012);
    to(ribs.tone.gain, much ? 0.5 : 0, 0.012);
  };
  /** Faded, not cut, which would click. */
  const drop = (v: Voice): void => {
    const now = bus!.ctx.currentTime;
    v.gain.gain.cancelScheduledValues(now);
    v.gain.gain.setTargetAtTime(0, now, 0.02);
    v.stop(now + 0.15);
  };
  /** Whether a voice is still the right one: of this team's engine, and off the tape if there is one by now. */
  const fits = (v: Voice, team: TeamId): boolean => v.tone === TEMPER[team].voice && (v.recorded || !engines!.get(v.cylinders));
  const voiceOf = (c: Racer, own: boolean): Voice => voice(TEAMS[c.entry.team].engine, c.rpm, own, TEMPER[c.entry.team].voice);
  const to = (p: AudioParam, v: number, time = 0.03): void => {
    p.setTargetAtTime(v, bus!.ctx.currentTime, time);
  };
  const burst = (type: BiquadFilterType, hz: number, last: number, level: number, slide = 1, rises = 0, side = 0, q = 1, delay = 0, desk: GainNode | null = null): void => {
    if (!ready() || hushed) return;
    const { ctx } = bus!;
    const at = ctx.currentTime + delay;
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(hz, at);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, hz * slide), at + last);
    const g = ctx.createGain();
    // Whoever shouts takes breath first; what is struck does not.
    g.gain.setValueAtTime(rises ? 0 : level, at);
    if (rises) g.gain.linearRampToValueAtTime(level, at + rises);
    g.gain.exponentialRampToValueAtTime(0.0008, at + last);
    s.connect(f).connect(g);
    if (side) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = side;
      g.connect(pan).connect(desk ?? master!);
    } else g.connect(desk ?? master!);
    s.start(at, Math.random() * 2, last + 0.05);
  };
  /** Air parted by another car: up to its loudest as they are level, and away, from the side it is on. */
  const whoosh = (side: 1 | -1, much: number): void => {
    if (!ready() || hushed) return;
    const { ctx } = bus!;
    const at = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.9;
    f.frequency.setValueAtTime(1900, at);
    f.frequency.exponentialRampToValueAtTime(480, at + 0.42);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0008, at);
    g.gain.exponentialRampToValueAtTime(bus!.level * 2.3 * much, at + LEAD);
    g.gain.exponentialRampToValueAtTime(0.0008, at + 0.46);
    const pan = ctx.createStereoPanner();
    pan.pan.value = 0.85 * side;
    s.connect(f).connect(g).connect(pan).connect(master!);
    s.start(at, Math.random() * 2, 0.5);
  };
  const passing = createPassing(whoosh);
  /** Notes that are still to come: whoever leaves before then does not take them along. */
  let due: OscillatorNode[] = [];
  const tone = (hz: number, last: number, level: number, type: OscillatorType = 'square', delay = 0, slide = 1, desk: GainNode | null = null): void => {
    if (!ready() || hushed) return;
    const { ctx } = bus!;
    const at = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(hz, at);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(hz * slide, at + last);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(level, at + 0.005);
    g.gain.setValueAtTime(level, at + last * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0008, at + last);
    o.connect(g).connect(desk ?? master!);
    o.start(at);
    o.stop(at + last + 0.02);
    if (delay) {
      due.push(o);
      o.onended = () => void (due = due.filter(d => d !== o));
    }
  };

  /** The nearest rivals. One already heard stays a little longer than it would come in, or two at the edge take turns. */
  const find = (s: Session, me: Racer): void => {
    near.fill(-1);
    far.fill(Infinity);
    for (let k = 0; k < s.cars.length; k++) {
      if (k === s.player) continue;
      const d = Math.hypot(s.cars[k].x - me.x, s.cars[k].z - me.z);
      if (d >= REACH) continue;
      const by = d * (others.has(k) ? 0.8 : 1);
      let n = VOICES;
      while (n > 0 && by < far[n - 1]) n--;
      if (n === VOICES) continue;
      for (let q = VOICES - 1; q > n; q--) {
        near[q] = near[q - 1];
        far[q] = far[q - 1];
      }
      near[n] = k;
      far[n] = by;
    }
    for (let n = 0; n < VOICES && near[n] >= 0; n++) if (others.has(near[n])) far[n] /= 0.8;
  };
  /** The rest of the grid behind the nearest four: two engines a little apart in pitch, for as long as the start lasts. */
  const crowdOf = (s: Session, pack: number, L: number): void => {
    if (!pack || s.cars.length < VOICES + 2) {
      if (field) field.forEach(drop);
      field = null;
      return;
    }
    if (!field) {
      if (!engines!.get(10)) return;
      field = [voice(10, 5000, false), voice(8, 5000, false)];
      field.forEach((v, n) => (v.pan.pan.value = n ? 0.7 : -0.7));
    }
    let rpm = 0;
    let gas = 0;
    for (const c of s.cars) {
      rpm += c.rpm / s.cars.length;
      gas += c.throttle / s.cars.length;
    }
    for (let n = 0; n < 2; n++) {
      if (s.phase === 'grid') field[n].set(revving(n + 20, s.lights, clock), 0.45, 0.08);
      else field[n].set(rpm * (n ? 1.045 : 0.965), gas, s.time < 1 ? 0.14 : 0.05);
      to(field[n].filter.frequency, 2600, 0.05);
      to(field[n].gain.gain, L * RECORDED * 0.75 * pack, 0.08);
    }
  };
  /** Whether the player is still up against the wall they hit. */
  const lies = (s: Session, me: Racer): boolean => {
    const { wallL, wallR, beltL, beltR } = s.track;
    const i = me.place.i;
    return me.vx > 4 && (me.place.d < 0 ? wallL[i] - beltL[i] : wallR[i] - beltR[i]) - Math.abs(me.place.d) < 1.35;
  };

  return {
    prepare: async () => {
      void myTurn(RANK.sound).then(recordAll);
      await bakeAll();
    },
    update(s, dt, inside, uproar) {
      if (!ready()) return;
      const L = bus!.level;
      const me = s.cars[s.player];
      clock += dt;
      if (mine && !fits(mine, me.entry.team)) {
        drop(mine);
        mine = null;
      }
      mine ??= voiceOf(me, true);
      const { tone } = mine;
      const revs = clamp((me.rpm - IDLE) / (REDLINE - IDLE), 0, 1);
      // On the stop the limiter chops; on the shift the drive goes away for a moment.
      const limiter = revs > 0.985 && Math.sin(clock * 160) > 0.2 ? 0.55 : 1;
      const lane = limited(me);
      limiting(lane);
      const idle = me.pit?.phase === 'stop';
      // Held by the limiter it pulls as hard one moment as the next; at the box there is nothing for it to pull.
      const load = lane ? 0.5 : me.shift > 0 ? Math.min(0.12, me.throttle) : me.throttle * (idle ? 0.85 : 1);
      const go = goOf(me.pit, me.spin);
      const othersLeft = besideGo(me.pit);
      // It makes a little room for them on the radio, and for the car coming down.
      const room = box!.radio() ? 0.55 : me.pit && idle ? roomAt(me.pit, me.health, pitSide(s.track)) : 1;
      // Off the grid it is one of sixteen until it has changed up for the first time.
      const opening = s.phase === 'grid' || (s.phase === 'live' && s.time < OPENING && me.gear < 2 && s.mode === 'race' && !me.pit);
      /** And how much of the start is still about it: the ones beside it are at its elbows, and then the field strings out. */
      const pack = me.pit || s.mode !== 'race' ? 0 : s.phase === 'grid' ? 1 : s.phase === 'live' ? 1 - smooth(3, OPENING, s.time) : 0;
      stunned = Math.max(0, stunned - dt);
      wake += (me.tow - wake) * Math.min(1, dt * 7);
      if (me.boosting) shoved += dt;
      else {
        // The breath it lets go of at the end.
        if (shoved > 0.25) burst('bandpass', 2300, 0.38, L * 0.42, 0.3);
        shoved = 0;
      }
      find(s, me);
      // At the box it is the crew that is to be heard, and whoever stands at the next one is no louder than before.
      moving += (Number(!idle) - moving) * Math.min(1, dt * 4);
      beset += ((near[0] < 0 || me.pit ? 1 : makesWay(far[0])) - beset) * Math.min(1, dt * 9);
      const own = airOver(me.vx) * beset * (1 - TOWED * wake) * (opening ? 0.77 : 1) * (stunned ? stun : 1) * (1 + 0.42 * Math.min(1, shoved / 0.1));
      mine.set(Math.min(REDLINE, me.rpm * (me.boosting ? 1.025 : 1) * go.flare) * tone.pitch, load, 0.012);
      to(mine.filter.frequency, mine.recorded ? (inside ? 9000 * airy(tone) : tone.air) : 1300 + 2600 * revs + load * (inside ? 7200 : 4800), 0.03);
      to(mine.body.gain, (mine.recorded && inside ? 3 : 0) + go.body + tone.body, 0.03);
      to(mine.gain.gain, L * RECORDED * limiter * go.gain * room * own * (idle ? 1 + 0.5 * me.throttle : 1), stunned > 0.05 ? 0.004 : 0.012);
      const pipes: Recording | null = engines!.get('barks');
      // Unburnt fuel in the pipes: the crackle when the driver lifts, of some more than of others.
      if (load < 0.1 && lift > 0.6 && revs > 0.45 && me.shift <= 0) for (let k = Math.round(1 + 2 * tone.pops); k > 0; k--) {
        if (pipes) bark!(pipes, L * RECORDED * (0.125 + 0.15 * Math.random()), 1.15 + 0.5 * Math.random(), 0.04 + 0.26 * Math.random());
        else setTimeout(() => burst('bandpass', 300 + Math.random() * 500, 0.07, L * 0.5, 0.5), 40 + Math.random() * 260);
      }
      // And one for each change down.
      if (me.gear < gear && load < 0.3 && me.vx > 12) {
        if (pipes) bark!(pipes, L * RECORDED * (0.34 + 0.18 * tone.pops), (0.92 + 0.16 * Math.random()) * tone.pitch);
        else burst('bandpass', 240 + Math.random() * 160, 0.11, L * 0.85, 0.5);
      }
      gear = me.gear;
      // Stones against the floor.
      if (me.surface === 'gravel' && Math.random() < dt * 26 * clamp(me.vx / 25, 0, 1)) burst('bandpass', 1600 + Math.random() * 3200, 0.03, L * (0.15 + Math.random() * 0.5), 0.8);
      lift += (load - lift) * Math.min(1, dt * 16);

      beside.step(s.track, me, s.cars, dt);
      // A voice keeps to its car while that is near, so that two cars swapping places swap nothing else.
      for (const [k, v] of others) {
        if (near.includes(k) && fits(v, s.cars[k].entry.team)) continue;
        drop(v);
        others.delete(k);
      }
      for (let n = 0; n < VOICES && near[n] >= 0; n++) {
        const k = near[n];
        const d = far[n];
        const c = s.cars[k];
        let v = others.get(k);
        if (!v) others.set(k, v = voiceOf(c, false));
        const away = Math.atan2(c.z - me.z, c.x - me.x) - me.a;
        const side = Math.sin(away);
        // Doppler, by as much of it as is towards the ear and half as much again as there is: a car being caught ahead sounds sharp, one dropping back flat.
        const closing = (me.vx - c.vx) * Math.cos(away);
        const held = s.phase === 'grid';
        // Held at the lights they are not silent: each has its own foot, and none of it is on any gauge.
        if (held) v.set(revving(k, s.lights, clock), 0.45, 0.06);
        else v.set(c.rpm * v.tone.pitch * (1 + clamp(closing / 220, -0.16, 0.16)), c.shift > 0 ? Math.min(0.12, c.throttle) : c.throttle, s.time < 1 && pack ? 0.12 : 0.03);
        // The one whose tail the player is tucked in under is heard with nothing in between.
        const clear = clamp(1 - d / 110, 0, 1);
        const led = d < 45 && Math.cos(away) > 0.9 ? me.tow * clear : 0;
        // A change down is heard of the nearest two, each through its own pipes, from where it is.
        if (n < 2 && pipes && c.gear < v.gear && c.vx > 12 && d < 45) bark!(pipes, 0.3 + 0.2 * v.tone.pops, (0.92 + 0.16 * Math.random()) * v.tone.pitch, 0, v.gain);
        v.gear = c.gear;
        to(v.filter.frequency, (900 + 5200 * clear + 8000 * Math.max(clamp(1 - d / 14, 0, 1), led)) * airy(v.tone), 0.05);
        // Whoever the player is held for goes by right beside them.
        // And whoever is at the player's elbow as they come back on to the road is heard there before they can be seen.
        const lifted = me.pit?.phase === 'stop' && me.pit.held ? 1.6 : (1 + (c === beside.car ? 0.9 * beside.much : 0)) * (1 + (Math.max(closeBy(d), 1 + 2.4 * pack) * (1 + 0.7 * led) - 1) * moving);
        to(v.gain.gain, (othersLeft * lifted * (stunned ? stun : 1) * L * RECORDED * 0.62) / (1 + (d / 9) ** 1.25), 0.05);
        to(v.pan.pan, clamp(side * Math.min(1, d / 3), -0.9, 0.9), 0.05);
      }
      crowdOf(s, pack, L);
      if (s.phase === 'live') passing.step(s.track, s.cars, s.player, dt);

      const pace = clamp(me.vx / 90, 0, 1.1);
      const wet = s.track.def.wet;
      let loose = 0;
      for (const q of me.under) if (q === 'grass' || q === 'gravel') loose++;
      const off = loose > 1;
      bedsOf(me, Boolean(wet), inside, off, level);
      const B = L * BED;
      // In a wake it comes in gusts, which is how one knows it for one: a chop where there was a rush.
      to(beds.wind.gain.gain, B * level.wind * (1 + 0.9 * me.tow * Math.sin(clock * 58)), me.tow > 0.1 ? 0.02 : 0.12);
      to(beds.wind.filter.frequency, level.windHz, 0.1);
      // And under it the buffeting: the air the car ahead has stirred, slapping at this one, never twice quite alike.
      to(beds.wake.gain.gain, B * WAKE * wake * (1 + 0.5 * Math.sin(clock * 58) + 0.3 * Math.sin(clock * 23)), 0.015);
      to(beds.road.gain.gain, B * level.road, 0.08);
      to(beds.road.filter.frequency, level.roadHz, 0.1);
      clatter(B * level.kerb, level.kerbHz);
      const tearing = go.tear > level.slide;
      to(beds.squeal.gain.gain, B * (go.tear * (wet ? 1.1 : 0.9) + (tearing ? 0 : level.slide)), 0.03);
      to(beds.squeal.filter.frequency, tearing ? (wet ? 3200 : 1050 + 260 * me.slide - 220 * go.tear) : level.slideHz + (wet ? 0 : 60 * Math.sin(clock * 37)), 0.03);
      to(beds.squeal.filter.Q, tearing ? 9 : level.slideQ, 0.03);
      // A push from behind: air that is torn open, climbing for as long as it takes to be believed.
      to(beds.boost.gain.gain, shoved ? B * (0.85 + 0.75 * Math.exp(-shoved * 3)) : 0, shoved ? 0.03 : 0.06);
      to(beds.boost.filter.frequency, 900 + 1700 * clamp(shoved / 0.7, 0, 1), 0.05);
      // Pads on hot discs: a growl that falls with the speed.
      to(beds.brakes.gain.gain, B * 0.75 * me.brake * clamp((me.vx - 4) / 30, 0, 1), 0.05);
      to(beds.brakes.filter.frequency, 240 + 9 * me.vx, 0.05);
      to(beds.rumble.gain.gain, B * ((level.kerb ? 1.8 : 0) + (off ? 1.4 : 0.22 * pace)) * clamp(me.vx / 20, 0, 1), 0.012);
      // Along a wall it grinds for as long as it lies there.
      scraping = scraping > 0 && lies(s, me) ? 0.12 : Math.max(0, scraping - dt);
      // And under the floor, where the road drives the car on to it.
      const floor = touches(s.track, me);
      to(beds.gravel.gain.gain, (off ? B * 0.7 * clamp(me.vx / 30, 0, 1) : wet ? B * 0.34 * pace : 0) + (scraping ? B * 1.5 * clamp(me.vx / 40, 0, 1) : 0) + B * 1.3 * floor, floor ? 0.015 : 0.05);
      to(beds.rain.gain.gain, wet ? B * 0.1 : 0, 0.3);
      if (uproar) people().update(uproar, L, othersLeft, Boolean(me.pit) || box!.radio(), s.track.def.country);
      if (!hushed) box!.update(s, dt, inside, L);
      // After them, so that the room is there in the frame the word begins.
      const said = box!.saying();
      for (const f of hollow) to(f.gain, said ? WORD_ROOM : 0, said ? 0.01 : 0.08);
    },
    stands(uproar) {
      if (ready()) people().update(uproar, bus!.level);
    },
    show(team, t) {
      this.runs(team, showOf(t));
    },
    runs(team, now) {
      // Another one starts afresh, and the last is let go of.
      if (mine && (!now || !fits(mine, team))) {
        drop(mine);
        mine = null;
      }
      if (!now || !ready()) return;
      const { voice: tone } = TEMPER[team];
      mine ??= voice(TEAMS[team].engine, now.rpm, true, tone);
      const revs = clamp((now.rpm - IDLE) / (REDLINE - IDLE), 0, 1);
      mine.set(now.rpm * tone.pitch, now.gas * 0.9, 0.02);
      to(mine.filter.frequency, mine.recorded ? tone.air : 1300 + 2600 * revs + now.gas * 4800, 0.03);
      to(mine.gain.gain, bus!.level * RECORDED * now.gain * (0.42 + 0.4 * revs), 0.03);
      const pipes: Recording | null = engines!.get('barks');
      if (lift && !now.gas && pipes) for (let k = Math.round(1 + 2 * tone.pops); k > 0; k--) bark!(pipes, bus!.level * RECORDED * (0.12 + 0.12 * Math.random()), 1.1 + 0.4 * Math.random(), 0.05 + 0.2 * Math.random());
      lift = now.gas;
    },
    hush(on) {
      hushed = on;
      if (bus) for (const desk of [master!, motor!, word!, crash!]) to(desk.gain, on ? 0 : 1, 0.06);
    },
    beep(high) {
      tone(high ? 1320 : 660, high ? 0.7 : 0.2, (bus?.level ?? 0.2) * 0.55);
    },
    hit(force, wall) {
      if (!ready()) return;
      const L = bus!.level;
      // First the crack of it, with everything else out of the way, and then the weight.
      stunned = 0.07 + 0.05 * force;
      stun = 1 - 0.55 * clamp(0.35 + 1.4 * force, 0, 1);
      if (wall) scraping = 0.3;
      const bang = (type: BiquadFilterType, hz: number, last: number, level: number, slide: number): void => burst(type, hz, last, level, slide, 0, 0, 1, 0, crash);
      bang('bandpass', 1500 + 900 * force, 0.05 + 0.03 * force, L * (2.8 + 3.6 * force), 0.55);
      if (force > 0.35) bang('highpass', 2400, 0.07, L * force * 2, 0.5);
      bang('lowpass', wall ? 420 : 700, 0.22 + force * 0.3, L * (0.7 + 2 * force), 0.3);
      if (force > 0.25) bang('bandpass', 2600, 0.16, L * force * 1.4, 0.6);
      tone(90, 0.18, L * force, 'sine', 0, 0.5, crash);
    },
    chime(good, wait = 0) {
      const L = (bus?.level ?? 0.2) * 0.3;
      (good ? [1047, 1568, 2093] : [1047, 1319]).forEach((hz, k) => tone(hz, 0.13, L, 'triangle', wait + k * 0.055));
    },
    cheer(level, wait) {
      if (ready() && !hushed) people().cheer(level, bus!.level, wait);
    },
    heard(what, pan = 0) {
      const L = bus?.level ?? 0.2;
      switch (what) {
        case 'shout':
          for (const [hz, l, d] of [[620, 1, 0], [840, 0.8, 0.05], [1150, 0.5, 0.11]]) burst('bandpass', hz, 0.6, L * l * 0.9, 1.15, 0.05 + d, pan, 5);
          break;
        case 'claps':
          for (let k = 0; k < 9; k++) burst('bandpass', 1300 + 700 * Math.random(), 0.05, L * (0.5 - 0.03 * k), 1, 0, pan, 1.4, k * 0.115 + 0.05 * Math.random());
          break;
        case 'horn':
          // One of those out of a can, two notes that do not quite agree.
          for (const hz of [466, 554]) tone(hz, 0.75, L * 0.1, 'sawtooth', 0, 0.985);
          break;
        case 'cut':
          burst('lowpass', 240, 0.22, L * 1.1, 0.5);
          break;
        case 'tick':
          // Hot metal, as it cools.
          tone(3100 + 500 * Math.random(), 0.03, L * 0.05, 'triangle');
          break;
        case 'click':
          burst('highpass', 2600, 0.03, L * 0.8);
          tone(1900, 0.03, L * 0.12);
          break;
        case 'clunk':
          burst('bandpass', 520, 0.1, L * 1.4, 0.8);
          tone(210, 0.07, L * 0.2, 'triangle');
          break;
        case 'boot':
          burst('lowpass', 420, 0.09, L * 1.3, 0.6);
          break;
        case 'land':
          burst('lowpass', 210, 0.16, L * 1.8, 0.6);
          burst('bandpass', 1500, 0.07, L * 0.4);
          break;
        case 'slap':
          burst('bandpass', 900, 0.07, L * 1.3, 0.75);
          burst('lowpass', 300, 0.08, L * 0.8);
          break;
        case 'roar':
          this.cheer(1.9);
      }
    },
    tick() {
      tone(880, 0.045, (bus?.level ?? 0.2) * 0.2, 'triangle');
    },
    splash(force) {
      const L = bus?.level ?? 0.2;
      burst('highpass', 1500, 0.55, L * force * 1.1, 0.5);
      burst('lowpass', 520, 0.35, L * force * 1.6, 0.4);
    },
    stop() {
      if (mine) drop(mine);
      box?.cut();
      // Cut short in the middle of the "Go!", nobody would be back to fill the hollow, and every scene after would be heard through it.
      for (const f of hollow) to(f.gain, 0, 0.02);
      crowd?.stop();
      for (const o of due) o.stop();
      due = [];
      others.forEach(drop);
      field?.forEach(drop);
      mine = field = null;
      others.clear();
      passing.forget();
      stunned = shoved = scraping = wake = 0;
      if (ribs) for (const g of [ribs.depth, ribs.tone]) to(g.gain, 0, 0.05);
      if (bus) for (const b of Object.values(beds)) to(b.gain.gain, 0, 0.1);
    }
  };
}
