/**
 * What a Grand Prix sounds like, synthesised: engines built one firing stroke
 * at a time, tyres, wind, kerbs and the crowd. All of it goes through the
 * effects channel, so the effects toggle silences it live.
 */
import type { EffectsBus, GameAudio } from '../engine/audio';
import { clamp, seededRng } from '../engine/math';
import { IDLE, REDLINE } from './car';
import { gapTo } from './track';
import type { Session } from './race';
import { TEAMS } from './teams';

/** Revs the loops are built at; playback rate does the rest. */
const LOOP_RPM = 9000;
/** Engines and beds against the one-shots, set by measurement: flat out, the car sits about 5 dB over the tune. */
const ENGINE = 0.29;
const BED = 0.4;

/**
 * One loop of an engine: every cylinder's exhaust pulse, a ringing decay, laid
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
  /** Every frame while a session is on screen. */
  update(s: Session, dt: number, inside: boolean): void;
  /** Holds or releases everything that sustains. */
  hush(on: boolean): void;
  beep(high: boolean): void;
  hit(force: number, wall: boolean): void;
  chime(good: boolean): void;
  cheer(level: number): void;
  tick(): void;
  /** The rattle of a wheel gun. */
  gun(): void;
  /** Through standing water. */
  splash(force: number): void;
  stop(): void;
}

interface Voice {
  source: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  pan: StereoPannerNode;
  cylinders: number;
}

export function createRaceSound(audio: GameAudio): RaceSound {
  let bus: EffectsBus | null = null;
  let master: GainNode | null = null;
  const loops = new Map<number, AudioBuffer>();
  let mine: Voice | null = null;
  let others: Voice[] = [];
  let noise: AudioBuffer | null = null;
  const beds: Record<string, { gain: GainNode; filter: BiquadFilterNode }> = {};
  let hushed = false;
  let lift = 0;
  let gear = 1;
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
    for (const c of [8, 10, 12]) {
      const data = engineLoop(c, ctx.sampleRate, c * 31);
      const b = ctx.createBuffer(1, data.length, ctx.sampleRate);
      b.copyToChannel(data, 0);
      loops.set(c, b);
    }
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

  const voice = (cylinders: number): Voice => {
    const { ctx } = bus!;
    const source = ctx.createBufferSource();
    source.buffer = loops.get(cylinders)!;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const pan = ctx.createStereoPanner();
    source.connect(filter).connect(gain).connect(pan).connect(master!);
    source.start();
    return { source, filter, gain, pan, cylinders };
  };
  const drop = (v: Voice): void => {
    v.source.stop();
    v.pan.disconnect();
  };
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
    update(s, dt, inside) {
      if (!ready()) return;
      const L = bus!.level;
      const me = s.cars[s.player];
      clock += dt;
      const cyl = TEAMS[me.entry.team].engine;
      if (mine && mine.cylinders !== cyl) {
        drop(mine);
        mine = null;
      }
      mine ??= voice(cyl);
      const revs = clamp((me.rpm - IDLE) / (REDLINE - IDLE), 0, 1);
      // On the stop the limiter chops; on the shift the drive goes away for a moment.
      const limiter = revs > 0.985 && Math.sin(clock * 160) > 0.2 ? 0.55 : 1;
      const load = me.shift > 0 ? 0.15 : me.throttle;
      to(mine.source.playbackRate, (me.rpm / LOOP_RPM) * (1 + (me.boosting ? 0.02 : 0)), 0.012);
      to(mine.filter.frequency, 1300 + 2600 * revs + load * (inside ? 7200 : 4800), 0.03);
      to(mine.gain.gain, L * ENGINE * (0.32 + 0.36 * load + 0.2 * revs) * limiter, 0.02);
      // Unburnt fuel in the pipes: the crackle when the driver lifts.
      if (load < 0.1 && lift > 0.6 && revs > 0.45) for (let k = 0; k < 3; k++) setTimeout(() => burst('bandpass', 300 + Math.random() * 500, 0.07, L * 0.5, 0.5), 40 + Math.random() * 260);
      // And one for each change down.
      if (me.gear < gear && load < 0.3 && me.vx > 12) burst('bandpass', 240 + Math.random() * 160, 0.11, L * 0.85, 0.5);
      gear = me.gear;
      // Stones against the floor.
      if (me.surface === 'gravel' && Math.random() < dt * 26 * clamp(me.vx / 25, 0, 1)) burst('bandpass', 1600 + Math.random() * 3200, 0.03, L * (0.15 + Math.random() * 0.5), 0.8);
      lift += (load - lift) * Math.min(1, dt * 16);

      const near = s.cars
        .map((c, k) => ({ c, k, d: Math.hypot(c.x - me.x, c.z - me.z) }))
        .filter(o => o.k !== s.player && o.d < 130)
        .sort((a, b) => a.d - b.d)
        .slice(0, 4);
      while (others.length < 4) others.push(voice([10, 8, 12, 10][others.length]));
      others.forEach((v, k) => {
        const o = near[k];
        if (!o) {
          to(v.gain.gain, 0, 0.08);
          return;
        }
        const ahead = gapTo(me.place.s, o.c.place.s, s.track.length);
        const side = Math.sin(Math.atan2(o.c.z - me.z, o.c.x - me.x) - me.a);
        // Doppler: a car being caught ahead sounds sharp, one dropping back flat.
        const closing = (me.vx - o.c.vx) * Math.sign(ahead);
        to(v.source.playbackRate, (o.c.rpm / LOOP_RPM) * (1 + clamp(closing / 330, -0.16, 0.16)), 0.03);
        to(v.filter.frequency, 900 + 5200 * clamp(1 - o.d / 110, 0, 1), 0.05);
        to(v.gain.gain, (L * ENGINE * 0.62 * (0.5 + 0.5 * o.c.throttle)) / (1 + (o.d / 9) ** 1.25), 0.05);
        to(v.pan.pan, clamp(side * Math.min(1, o.d / 5), -0.9, 0.9), 0.05);
      });

      const pace = clamp(me.vx / 90, 0, 1.1);
      const wet = s.track.def.wet;
      const off = me.under.filter(q => q === 'grass' || q === 'gravel').length > 1;
      // In somebody's slipstream the air goes quiet.
      to(beds.wind.gain.gain, L * BED * 0.3 * pace ** 2.2 * (1 - 0.6 * me.tow), 0.15);
      to(beds.wind.filter.frequency, 380 + 900 * pace, 0.1);
      to(beds.squeal.gain.gain, wet || off ? 0 : L * BED * 0.95 * clamp((Math.max(me.slide, me.scrub * 0.85, me.spin * 0.7, me.lock * 0.9) - 0.25) * 1.3, 0, 1) * clamp(me.vx / 14, 0, 1), 0.05);
      to(beds.squeal.filter.frequency, 1050 + 260 * me.slide + 60 * Math.sin(clock * 37), 0.03);
      // Pads on hot discs: a growl that falls with the speed.
      to(beds.brakes.gain.gain, L * BED * 0.75 * me.brake * clamp((me.vx - 4) / 30, 0, 1), 0.05);
      to(beds.brakes.filter.frequency, 240 + 9 * me.vx, 0.05);
      const buzz = me.surface === 'kerb' ? 0.55 + 0.45 * Math.sign(Math.sin((me.place.s / 0.9) * Math.PI)) : 0;
      to(beds.rumble.gain.gain, L * BED * (buzz * 2.6 + (off ? 1.4 : 0.22 * pace)) * clamp(me.vx / 20, 0, 1), 0.012);
      to(beds.gravel.gain.gain, off ? L * BED * 0.7 * clamp(me.vx / 30, 0, 1) : wet ? L * BED * 0.34 * pace : 0, 0.05);
      to(beds.rain.gain.gain, wet ? L * BED * 0.1 : 0, 0.3);
      const stands = clamp(1 - Math.abs(gapTo(me.place.s, 0, s.track.length)) / 260, 0, 1);
      to(beds.crowd.gain.gain, L * BED * (0.05 + 0.2 * stands) * (s.phase === 'grid' ? 1.3 : 1), 0.4);
    },
    hush(on) {
      hushed = on;
      if (master && bus) to(master.gain, on ? 0 : 1, 0.06);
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
    gun() {
      // Air through a turbine, and the hammer behind it.
      const L = bus?.level ?? 0.2;
      burst('bandpass', 3400, 0.46, L * 0.9, 1.5);
      tone(520, 0.42, L * 0.12, 'sawtooth', 0, 2.1);
      for (let k = 0; k < 11; k++) setTimeout(() => {
        burst('bandpass', 1500 + Math.random() * 500, 0.03, L * 1.1, 0.6);
        tone(150, 0.022, L * 0.3, 'square', 0, 0.6);
      }, k * 34);
    },
    stop() {
      if (mine) drop(mine);
      others.forEach(drop);
      mine = null;
      others = [];
      if (bus) for (const b of Object.values(beds)) to(b.gain.gain, 0, 0.1);
    }
  };
}
