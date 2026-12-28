/**
 * What a Grand Prix sounds like: recorded engines (`engines.ts`), and tyres,
 * wind, kerbs, the crowd and the crew (`pitsound.ts`) synthesised. All of it goes through the effects
 * channel, so the effects toggle silences it live.
 */
import type { EffectsBus, GameAudio } from '../engine/audio';
import { clamp, seededRng } from '../engine/math';
import { IDLE, REDLINE } from './car';
import { createBarks, createEngines, turn, type Cylinders, type Engines, type Recording } from './engines';
import { BESIDE, createBeside } from './beside';
import { bakeAll, createPitSound, limited, roomAt, type PitSound } from './pitsound';
import { gapTo } from './track';
import { pitSide } from './pits';
import type { Session } from './race';
import { TEAMS } from './teams';

/** Revs the loops are built at; playback rate does the rest. */
const LOOP_RPM = 9000;
/** Engines and beds against the one-shots, set by measurement: flat out, the car sits about 5 dB over the tune. */
const ENGINE = 0.29;
/** The recorded engines, set to be as loud as the synthesised ones over the same drive. */
const RECORDED = 1.45;
const BED = 0.4;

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

export interface RaceSound {
  /** Makes beforehand what would otherwise be made in the first frames of a race. To be waited for behind a loading screen; without it they still are. */
  prepare(): Promise<void>;
  /** Every frame while a session is on screen. */
  update(s: Session, dt: number, inside: boolean): void;
  /** Holds or releases everything that sustains. */
  hush(on: boolean): void;
  beep(high: boolean): void;
  hit(force: number, wall: boolean): void;
  chime(good: boolean): void;
  cheer(level: number): void;
  tick(): void;
  /** Through standing water. */
  splash(force: number): void;
  stop(): void;
}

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
  let engines: Engines | null = null;
  let bark: ReturnType<typeof createBarks> | null = null;
  const loops = new Map<number, AudioBuffer>();
  let mine: Voice | null = null;
  const others = new Map<number, Voice>();
  let noise: AudioBuffer | null = null;
  let box: PitSound | null = null;
  /** What the pit lane's limiter does to the player's engine: a gate, and how deep it cuts. */
  let stutter: { gate: GainNode; depth: GainNode } | null = null;
  const beds: Record<string, { gain: GainNode; filter: BiquadFilterNode }> = {};
  /** The voice that goes through it. */
  let through: Voice | null = null;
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
    master.connect(squash).connect(out);
    motor = ctx.createGain();
    motor.gain.value = 1;
    const hold = ctx.createDynamicsCompressor();
    hold.threshold.value = -10;
    hold.ratio.value = 2.5;
    hold.attack.value = 0.01;
    hold.release.value = 0.15;
    motor.connect(hold).connect(out);
    bark = createBarks(ctx, motor);
    box = createPitSound(ctx, master);
    engines = createEngines(ctx, load);
    for (const file of [8, 10, 12, 'barks'] as const) engines.get(file);
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = noise.getChannelData(0);
    const rng = seededRng(77);
    for (let i = 0; i < d.length; i++) d[i] = rng() * 2 - 1;
    const bed = (name: string, type: BiquadFilterType, hz: number, q: number): void => {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = hz;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(master!);
      source.start(0, rng() * 2);
      beds[name] = { gain, filter };
    };
    bed('wind', 'bandpass', 700, 0.5);
    bed('squeal', 'bandpass', 1150, 9);
    bed('rumble', 'lowpass', 120, 1);
    bed('gravel', 'bandpass', 2300, 0.7);
    bed('brakes', 'bandpass', 480, 1.4);
    bed('rain', 'highpass', 3200, 0.5);
    bed('crowd', 'bandpass', 900, 0.8);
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
  const voice = (cylinders: Cylinders, rpm: number, own: boolean): Voice => {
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
    body.gain.value = 0;
    filter.connect(body).connect(gain).connect(pan).connect(motor!);
    const tape = engines!.get(cylinders);
    return { ...(tape ? turn(ctx, tape, cylinders, rpm, filter, own) : synth(cylinders, rpm, filter)), recorded: Boolean(tape), filter, body, gain, pan, cylinders };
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
  /** Faded, not cut, which would click. */
  const drop = (v: Voice): void => {
    const now = bus!.ctx.currentTime;
    v.gain.gain.cancelScheduledValues(now);
    v.gain.gain.setTargetAtTime(0, now, 0.02);
    v.stop(now + 0.15);
  };
  /** Whether a voice is still the right one: of this engine, and off the tape if there is one by now. */
  const fits = (v: Voice, cylinders: Cylinders): boolean => v.cylinders === cylinders && (v.recorded || !engines!.get(cylinders));
  const to = (p: AudioParam, v: number, time = 0.03): void => {
    p.setTargetAtTime(v, bus!.ctx.currentTime, time);
  };
  const burst = (type: BiquadFilterType, hz: number, last: number, level: number, slide = 1): void => {
    if (!ready() || hushed) return;
    const { ctx } = bus!;
    const at = ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(hz, at);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, hz * slide), at + last);
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, at);
    g.gain.exponentialRampToValueAtTime(0.0008, at + last);
    s.connect(f).connect(g).connect(master!);
    s.start(at, Math.random() * 2, last + 0.05);
  };
  const tone = (hz: number, last: number, level: number, type: OscillatorType = 'square', delay = 0, slide = 1): void => {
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
    o.connect(g).connect(master!);
    o.start(at);
    o.stop(at + last + 0.02);
  };

  return {
    prepare: bakeAll,
    update(s, dt, inside) {
      if (!ready()) return;
      const L = bus!.level;
      const me = s.cars[s.player];
      clock += dt;
      const cyl = TEAMS[me.entry.team].engine;
      if (mine && !fits(mine, cyl)) {
        drop(mine);
        mine = null;
      }
      mine ??= voice(cyl, me.rpm, true);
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
      // It makes a little room for them on the radio, for the count, and for the car coming down.
      const room = box!.radio() ? 0.55 : me.pit && idle ? roomAt(me.pit, me.health, pitSide(s.track)) : 1;
      mine.set(Math.min(REDLINE, me.rpm * (me.boosting ? 1.02 : 1) * go.flare), load, 0.012);
      to(mine.filter.frequency, mine.recorded ? (inside ? 9000 : 18000) : 1300 + 2600 * revs + load * (inside ? 7200 : 4800), 0.03);
      to(mine.body.gain, (mine.recorded && inside ? 3 : 0) + go.body, 0.03);
      to(mine.gain.gain, L * RECORDED * limiter * go.gain * room * (idle ? 1 + 0.5 * me.throttle : 1), 0.012);
      const pipes: Recording | null = engines!.get('barks');
      // Unburnt fuel in the pipes: the crackle when the driver lifts.
      if (load < 0.1 && lift > 0.6 && revs > 0.45 && me.shift <= 0) for (let k = 0; k < 3; k++) {
        if (pipes) bark!(pipes, L * RECORDED * (0.125 + 0.15 * Math.random()), 1.15 + 0.5 * Math.random(), 0.04 + 0.26 * Math.random());
        else setTimeout(() => burst('bandpass', 300 + Math.random() * 500, 0.07, L * 0.5, 0.5), 40 + Math.random() * 260);
      }
      // And one for each change down.
      if (me.gear < gear && load < 0.3 && me.vx > 12) {
        if (pipes) bark!(pipes, L * RECORDED * 0.52, 0.92 + 0.16 * Math.random());
        else burst('bandpass', 240 + Math.random() * 160, 0.11, L * 0.85, 0.5);
      }
      gear = me.gear;
      // Stones against the floor.
      if (me.surface === 'gravel' && Math.random() < dt * 26 * clamp(me.vx / 25, 0, 1)) burst('bandpass', 1600 + Math.random() * 3200, 0.03, L * (0.15 + Math.random() * 0.5), 0.8);
      lift += (load - lift) * Math.min(1, dt * 16);

      beside.step(s.track, me, s.cars, dt);
      const near = s.cars
        .map((c, k) => ({ c, k, d: Math.hypot(c.x - me.x, c.z - me.z) }))
        .filter(o => o.k !== s.player && o.d < 130)
        // One already heard stays a little longer than it would come in, or two at the edge take turns.
        .sort((a, b) => a.d * (others.has(a.k) ? 0.8 : 1) - b.d * (others.has(b.k) ? 0.8 : 1))
        .slice(0, 4);
      // A voice keeps to its car while that is near, so that two cars swapping places swap nothing else.
      for (const [k, v] of others) {
        const o = near.find(q => q.k === k);
        if (o && fits(v, TEAMS[o.c.entry.team].engine)) continue;
        drop(v);
        others.delete(k);
      }
      for (const o of near) {
        let v = others.get(o.k);
        if (!v) others.set(o.k, v = voice(TEAMS[o.c.entry.team].engine, o.c.rpm, false));
        const ahead = gapTo(me.place.s, o.c.place.s, s.track.length);
        const side = Math.sin(Math.atan2(o.c.z - me.z, o.c.x - me.x) - me.a);
        // Doppler: a car being caught ahead sounds sharp, one dropping back flat.
        const closing = (me.vx - o.c.vx) * Math.sign(ahead);
        v.set(o.c.rpm * (1 + clamp(closing / 330, -0.16, 0.16)), o.c.throttle, 0.03);
        to(v.filter.frequency, 900 + 5200 * clamp(1 - o.d / 110, 0, 1), 0.05);
        // Whoever the player is held for goes by right beside them.
        // And whoever is at the player's elbow as they come back on to the road is heard there before they can be seen.
        const near = me.pit?.phase === 'stop' && me.pit.held ? 1.6 : 1 + (o.c === beside.car ? 0.9 * beside.much : 0);
        to(v.gain.gain, (othersLeft * near * L * RECORDED * 0.62) / (1 + (o.d / 9) ** 1.25), 0.05);
        to(v.pan.pan, clamp(side * Math.min(1, o.d / 5), -0.9, 0.9), 0.05);
      }

      const pace = clamp(me.vx / 90, 0, 1.1);
      const wet = s.track.def.wet;
      const off = me.under.filter(q => q === 'grass' || q === 'gravel').length > 1;
      // In somebody's slipstream the air goes quiet.
      to(beds.wind.gain.gain, L * BED * 0.3 * pace ** 2.2 * (1 - 0.6 * me.tow), 0.15);
      to(beds.wind.filter.frequency, 380 + 900 * pace, 0.1);
      to(beds.squeal.gain.gain, L * BED * go.tear * (wet ? 1.1 : 0.9) + (wet || off ? 0 : L * BED * 0.95 * clamp((Math.max(me.slide, me.scrub * 0.85, me.spin * 0.7, me.lock * 0.9) - 0.25) * 1.3, 0, 1) * clamp(me.vx / 14, 0, 1)), 0.03);
      to(beds.squeal.filter.frequency, wet && go.tear ? 3200 : 1050 + 260 * me.slide + 60 * Math.sin(clock * 37) - 220 * go.tear, 0.03);
      // Pads on hot discs: a growl that falls with the speed.
      to(beds.brakes.gain.gain, L * BED * 0.75 * me.brake * clamp((me.vx - 4) / 30, 0, 1), 0.05);
      to(beds.brakes.filter.frequency, 240 + 9 * me.vx, 0.05);
      const buzz = me.surface === 'kerb' ? 0.55 + 0.45 * Math.sign(Math.sin((me.place.s / 0.9) * Math.PI)) : 0;
      to(beds.rumble.gain.gain, L * BED * (buzz * 2.6 + (off ? 1.4 : 0.22 * pace)) * clamp(me.vx / 20, 0, 1), 0.012);
      to(beds.gravel.gain.gain, off ? L * BED * 0.7 * clamp(me.vx / 30, 0, 1) : wet ? L * BED * 0.34 * pace : 0, 0.05);
      to(beds.rain.gain.gain, wet ? L * BED * 0.1 : 0, 0.3);
      const stands = clamp(1 - Math.abs(gapTo(me.place.s, 0, s.track.length)) / 260, 0, 1);
      to(beds.crowd.gain.gain, L * BED * (0.05 + 0.2 * stands) * (s.phase === 'grid' ? 1.3 : 1) * othersLeft, othersLeft < 1 ? 0.05 : 0.4);
      if (!hushed) box!.update(s, dt, inside, L);
    },
    hush(on) {
      hushed = on;
      if (bus) for (const desk of [master!, motor!]) to(desk.gain, on ? 0 : 1, 0.06);
    },
    beep(high) {
      tone(high ? 1320 : 660, high ? 0.7 : 0.2, (bus?.level ?? 0.2) * 0.55);
    },
    hit(force, wall) {
      const L = bus?.level ?? 0.2;
      burst('lowpass', wall ? 420 : 700, 0.22 + force * 0.3, L * (0.7 + 2 * force), 0.3);
      if (force > 0.25) burst('bandpass', 2600, 0.16, L * force * 1.4, 0.6);
      tone(90, 0.18, L * force, 'sine', 0, 0.5);
    },
    chime(good) {
      const L = (bus?.level ?? 0.2) * 0.3;
      (good ? [1047, 1568, 2093] : [1047, 1319]).forEach((hz, k) => tone(hz, 0.13, L, 'triangle', k * 0.055));
    },
    cheer(level) {
      const L = bus?.level ?? 0.2;
      burst('bandpass', 1100, 2.6, L * level, 0.75);
      burst('bandpass', 1900, 1.8, L * level * 0.5, 0.8);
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
      others.forEach(drop);
      mine = null;
      others.clear();
      if (bus) for (const b of Object.values(beds)) to(b.gain.gain, 0, 0.1);
    }
  };
}
