import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGameAudio, type GameAudio } from '../../src/games/engine';
import { PLACE_NAMES } from '../../src/games/casks/places';
import { KNOCKS, PEALS } from '../../src/games/casks/knocks';
import { bedsFor, bent, CEILING, createSound, LATE, letsOut, MANNERS, PACES, playCue, playLine, rings, STEPS, type Shot, type Sound } from '../../src/games/casks/sound';
import { crowded, hushAt, LEVEL } from '../../src/games/casks/soundtrack';
import type { Cue, Weather } from '../../src/games/casks/story';
import type { LineKey } from '../../src/games/casks/lines/en';
import type { Stage } from '../../src/games/casks/scene';
import { EARLY, staged } from './casks-play';

/**
 * A context in which every recording is one flat line at full strength, so
 * that what comes out is nothing but the turning up and down: wherever that
 * jumps, a real recording clicks.
 */
class Dial {
  private moves: { kind: 'set' | 'line' | 'to'; at: number; to: number; pace: number }[] = [];
  constructor(public value: number) {}
  setValueAtTime(to: number, at: number) {
    this.add('set', to, at);
  }
  linearRampToValueAtTime(to: number, at: number) {
    this.add('line', to, at);
  }
  setTargetAtTime(to: number, at: number, pace: number) {
    this.add('to', to, at, pace);
  }
  private add(kind: 'set' | 'line' | 'to', to: number, at: number, pace = 0) {
    this.moves.push({ kind, at, to, pace });
    this.moves.sort((a, b) => a.at - b.at);
  }
  when(t: number): number {
    let [v, since] = [this.value, 0];
    let falling: { to: number; pace: number } | null = null;
    const held = (at: number) => (falling ? falling.to + (v - falling.to) * Math.exp(-(at - since) / falling.pace) : v);
    for (const m of this.moves) {
      if (m.at > t) return m.kind === 'line' && !falling ? v + ((m.to - v) * (t - since)) / (m.at - since) : held(t);
      const was = held(m.at);
      v = m.kind === 'to' ? was : m.to;
      falling = m.kind === 'to' ? m : null;
      since = m.at;
    }
    return held(t);
  }
}
class Knot {
  into: Knot[] = [];
  gain = new Dial(1);
  curve: Float32Array | null = null;
  connect(to: Knot) {
    to.into.push(this);
    return to;
  }
  out(t: number): number {
    const v = this.into.reduce((sum, k) => sum + k.out(t), 0) * this.gain.when(t);
    if (!this.curve) return v;
    const at = ((Math.max(-1, Math.min(1, v)) + 1) / 2) * (this.curve.length - 1);
    const i = Math.min(this.curve.length - 2, Math.floor(at));
    return this.curve[i] + (this.curve[i + 1] - this.curve[i]) * (at - i);
  }
}
class Flat extends Knot {
  buffer: { duration: number } | null = null;
  playbackRate = { value: 1 };
  from = Infinity;
  until = Infinity;
  start(at: number, offset = 0, long = Infinity) {
    this.from = at;
    this.until = at + Math.min(long, this.buffer!.duration - offset) / this.playbackRate.value;
  }
  stop(at: number) {
    this.until = Math.min(this.until, at);
  }
  out(t: number) {
    return t >= this.from && t < this.until ? 1 : 0;
  }
}

const HZ = 60;
const WEATHERS: readonly Weather[] = ['sun', 'rain', 'wind', 'fog'];
function rig(load: (url: string) => Promise<ArrayBuffer> = () => Promise.resolve(new ArrayBuffer(0))) {
  const speakers = new Knot();
  const sources: Flat[] = [];
  const ctx = {
    currentTime: 0,
    createGain: () => new Knot(),
    createWaveShaper: () => new Knot(),
    createBufferSource: () => {
      const made = new Flat();
      sources.push(made);
      return made;
    },
    decodeAudioData: () => Promise.resolve({ duration: 6 })
  };
  const audio = { effectsBus: () => ({ ctx, out: speakers, level: 1 }) } as unknown as GameAudio;
  const sound = createSound(audio, load);
  /** So many seconds of it, a frame at a time. */
  const go = async (seconds: number, each: (sound: Sound, t: number) => void): Promise<void> => {
    const from = ctx.currentTime;
    for (let i = 0; i < seconds * HZ; i++) {
      ctx.currentTime = from + i / HZ;
      each(sound, i / HZ);
      for (let k = 0; k < 6; k++) await Promise.resolve();
    }
    ctx.currentTime = from + seconds;
  };
  /** The furthest it moves in a quarter of a thousandth of a second, before the bend, which would hide a cut under whatever else is on. */
  const jump = (from: number, to: number): number => {
    const down = speakers.into[0].into[0];
    const at = (t: number): number => down.out(t) / down.gain.value;
    let [most, was] = [0, at(from)];
    for (let t = from; t < to; t += 0.00025) {
      const v = at(t);
      most = Math.max(most, Math.abs(v - was));
      was = v;
    }
    return most;
  };
  return { ctx, speakers, sources, sound, go, jump };
}
/** What one source is let through at, by the gain that is its own. */
const own = (source: Flat, speakers: Knot): Knot => {
  const seek = (k: Knot): Knot | null => (k.into.includes(source) ? k : k.into.reduce<Knot | null>((found, next) => found ?? seek(next), null));
  return seek(speakers)!;
};
const CUES: Cue[] = ['weather', 'take', 'drop', 'pack', 'swig', 'moo', 'door', 'hum', 'ring', 'plates', 'bill', 'gasp', 'bray', 'cheer', 'throw', 'short', 'interval', 'dunk', 'bleat', 'hook', 'wake', 'choir', 'seats', 'eat', 'wash', 'bell', 'sail', 'climb', 'caught'];

describe('a sound that did not come', () => {
  it('is asked for again after a while, and not with every frame', async () => {
    vi.useFakeTimers();
    try {
      let online = false;
      let asks = 0;
      const { go, sources } = rig(() => (asks++, online ? Promise.resolve(new ArrayBuffer(0)) : Promise.reject(new Error('no network'))));
      const waves = (): Promise<void> => go(1, on => on.update('beach', 'sun', null, false));
      await waves();
      const first = asks;
      await waves();
      expect(asks).toBe(first);
      expect(sources).toHaveLength(0);
      online = true;
      await vi.advanceTimersByTimeAsync(11_000);
      await waves();
      expect(asks).toBe(2 * first);
      expect(sources.length).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('no sound begins or ends with a click', () => {
  it('opens and shuts every step, wherever it is cut out of its recording', async () => {
    for (const stage of PLACE_NAMES) {
      const { sources, speakers, sound, go } = rig();
      sound.ready();
      await go(4, (s, t) => Math.round(t * HZ) % 15 === 0 && s.step(stage));
      expect(sources.length, stage).toBeGreaterThan(12);
      for (const source of sources) {
        const { gain } = own(source, speakers);
        const [from, until] = [source.from, source.until];
        expect(until - from).toBeLessThan(0.5);
        const loud = gain.when((from + until) / 2);
        expect(loud, stage).toBeGreaterThan(0.05);
        expect(gain.when(from)).toBe(0);
        expect(gain.when(from + 0.002)).toBeLessThan(loud / 2);
        expect(gain.when(until - 0.011)).toBeLessThan(loud / 50);
        // And not in one go, either: it dies away.
        expect(gain.when(until - 0.06)).toBeLessThan(loud * 0.6);
      }
    }
  });

  it('opens and shuts everything else that happens once, at whatever pace it is played', async () => {
    const { sources, speakers, go } = rig();
    await go(30, (s, t) => Math.round(t * HZ) % 60 === 0 && CUES[t] && s.cue(CUES[t], 'rain'));
    expect(sources.length).toBeGreaterThan(CUES.length);
    for (const source of sources) {
      const { gain } = own(source, speakers);
      expect(gain.when(source.from)).toBe(0);
      expect(gain.when(source.until - 0.0001)).toBeLessThan(0.02);
    }
  });

  it('goes in and out of the pub as fast as a door will swing, with everything at once, and never jumps', async () => {
    const { jump, go, ctx } = rig();
    await go(30, (s, t) => {
      const k = Math.floor(t * 1.7);
      const stage: Stage = k % 2 ? 'square' : 'pub';
      s.update(stage, WEATHERS[k % WEATHERS.length], k % 11 === 10 ? 'all' : null);
      if (Math.round(t * HZ) % 15 === 0) s.step(stage);
      if (Math.round(t * HZ) % 25 === 0) s.cue(CUES[k % CUES.length], 'rain');
    });
    // The softest step cut dead is a tenth, and the quickest there should be is half its strength over five thousandths of a second.
    expect(jump(0, ctx.currentTime)).toBeLessThan(0.06);
  });

  it('lays a bed over its own beginning without a step', async () => {
    for (const stage of ['beach', 'pub', 'deck'] as const) {
      const { jump, go, sources } = rig();
      await go(22, s => s.update(stage, 'rain'));
      expect(sources.length).toBeGreaterThan(8);
      // The quickest thing in it is a gull a long way off, coming in over its five thousandths.
      expect(jump(0, 21), stage).toBeLessThan(0.004);
    }
  });

  it('is as loud where a bed meets its own beginning as anywhere else', async () => {
    const { go, sources, speakers } = rig();
    await go(12, s => s.update('pub', 'sun'));
    const beds = sources.filter(s => s.buffer && s.until - s.from > 5).sort((a, b) => a.from - b.from);
    const [one, two] = beds.map(s => own(s, speakers).gain);
    expect(two).toBeDefined();
    // Two stretches of a noise have nothing to do with one another, so it is their powers that add up.
    for (let t = beds[1].from + 0.01; t < beds[0].until - 0.01; t += 0.05) expect(one.when(t) ** 2 + two.when(t) ** 2).toBeGreaterThan(0.94);
  });

  it('lets somebody begin before a gull, a foghorn or a drip has anything to add', async () => {
    const { go, sources, sound } = rig();
    sound.ready();
    await go(12, s => s.update('still', 'sun'));
    const due = sources.map(s => s.from);
    expect(due.length).toBeGreaterThan(2);
    const again = rig();
    again.sound.ready();
    const spoken = due[1] - 0.1;
    let told = false;
    await again.go(12, (s, t) => {
      if (!told && t >= spoken) {
        told = true;
        s.line('hat.yes');
      }
      s.update('still', 'sun');
    });
    const then = again.sources.map(s => s.from);
    expect(then[0]).toBeCloseTo(due[0], 1);
    expect(then[1]).toBeGreaterThan(spoken + MANNERS - 0.05);
  });

  it('is down before the page goes to sleep, and comes up again', async () => {
    const { ctx, speakers, sound, go, jump } = rig();
    const pub = (s: Sound) => s.update('pub', 'sun');
    // Before its end is laid on its beginning, where two flat lines are more than one.
    await go(3.5, pub);
    const loud = speakers.out(3.49);
    expect(loud).toBeGreaterThan(0.2);
    sound.rest(true);
    ctx.currentTime += 0.09;
    expect(speakers.out(ctx.currentTime)).toBeLessThan(loud / 1000);
    // Asleep, its clock stands still.
    sound.rest(false);
    await go(2, pub);
    expect(speakers.out(ctx.currentTime - 0.01)).toBeGreaterThan(loud * 0.8);
    expect(jump(3.4, ctx.currentTime)).toBeLessThan(0.03);
  });
});

describe('how loud it can get', () => {
  it('holds all of it under a ceiling that leaves the loudest music its room', () => {
    for (let v = 0; v < 12; v += 0.01) {
      expect(bent(v)).toBeLessThanOrEqual(CEILING);
      expect(bent(-v)).toBeCloseTo(-bent(v));
    }
    expect(bent(0.4)).toBe(0.4);
    // The loudest moment in any of the records, as they come out of their files, is 1.1 dB over.
    expect(CEILING + Math.max(...Object.values(LEVEL)) * 10 ** (1.1 / 20)).toBeLessThan(1);
  });

  it('stays there with everything there is at once', async () => {
    const { speakers, go, ctx } = rig();
    await go(3, (s, t) => {
      s.update('pub', 'rain');
      if (t === 2) for (const cue of CUES) s.cue(cue, 'rain');
    });
    for (let t = 0; t < ctx.currentTime + 2; t += 0.01) expect(Math.abs(speakers.out(t))).toBeLessThanOrEqual(CEILING + 1e-6);
  });
});

describe('what is behind the talking', () => {
  it('has no fire in it: crackling was heard as a fault, first in the house and then in the pub', () => {
    const script = readFileSync('scripts/casks/audio.sh', 'utf8');
    const beds = [...script.matchAll(/^also bed (\w+)/gm)].map(m => m[1]).sort();
    const heard = new Set<string>();
    for (const stage of [...PLACE_NAMES, 'night', 'house'] as Stage[]) for (const weather of WEATHERS) for (const bed of Object.keys(bedsFor(stage, weather))) heard.add(bed);
    expect([...heard].sort()).toEqual(beds);
    expect(beds).not.toContain('fire');
    expect(readdirSync('src/games/casks/assets/sound').filter(f => /fire|crackl/.test(f))).toEqual([]);
    // And whatever still knocks in one is held down as it is cut.
    expect(script).toMatch(/\nbed\(\)[^\n]*\n(?: .*\n)*?.*\[high\]\$hold=0\.09/);
  });
});

/** What a line or a cue asks for: each recording, how loud, and when. */
const askedFor = (does: (play: (name: Shot, level: number, at?: number, from?: number, long?: number, rate?: number) => void) => unknown) => {
  const all: { name: Shot; level: number; at: number; rate: number }[] = [];
  does((name, level, at = 0, _from, _long, rate = 1) => void all.push({ name, level, at, rate }));
  return all;
};
const line = (key: LineKey) => askedFor(play => playLine(play, key));

describe('what is seen to make a noise makes one', () => {
  it('knocks on the cask when his hand does, and has the answer from inside it softer and lower', () => {
    const heard = line('sail.knock');
    expect(heard.map(h => h.at)).toEqual([...KNOCKS.his, ...KNOCKS.back]);
    const [his, , back] = heard;
    expect(back.level).toBeLessThanOrEqual(his.level / 2);
    expect(back.rate).toBeLessThan(his.rate);
  });
  it('rings the bell that will not stop for as long as it shakes, and never evenly', () => {
    const at = [...new Set(line('pack.bell').map(h => h.at))].filter(t => PEALS.includes(t as never));
    expect(at).toEqual([...PEALS]);
    const gaps = PEALS.slice(1).map((t, i) => +(t - PEALS[i]).toFixed(2));
    expect(new Set(gaps).size).toBeGreaterThan(2);
    expect(line('hide.wind').map(h => h.name)).toEqual(['bell', 'bell']);
  });
  it('has the claw, the snore, and a plate for the silence to be broken with', () => {
    for (const key of ['waiter.snip', 'crab.snip'] as const) expect(line(key).map(h => h.name)).toEqual(['snap']);
    expect(line('angels.snore')[0]).toMatchObject({ name: 'sigh', rate: 0.5 });
    expect(line('slice.silence')).toMatchObject([{ name: 'plates', at: 0.4 }]);
    expect(Math.min(...line('glass.phone').filter(h => h.name === 'plates').map(h => h.level))).toBeGreaterThan(0.3);
  });
  it('has a crowd heard wherever one shouts, and the fish come out of the water when it is seen to', () => {
    for (const key of ['pub.crowd', 'hat.crowd', 'sail.fernando'] as const) expect(line(key).map(h => h.name), key).toEqual(['cheer']);
    const fish = askedFor(play => playCue(play, 'catch', 'fog'));
    expect(fish[0]).toMatchObject({ name: 'plop', at: 0.55 });
  });
  it('never brays twice alike running, nor puts two things in a pocket with one noise', async () => {
    for (const name of ['bray', 'take'] as const) {
      const { sound, sources, go } = rig();
      sound.ready();
      const n = PACES[name]!.length;
      await go(n * 2, (s, t) => Math.abs(t - Math.round(t)) < 1e-6 && s.cue(name, 'sun'));
      const paces = sources.map(s => s.playbackRate.value);
      expect(paces.length).toBe(n * 2);
      expect(new Set(paces).size).toBe(n);
      paces.slice(1).forEach((p, i) => expect(p).not.toBe(paces[i]));
    }
  });
  it('has the angels begin when it is said that they do, and not while he is still being asked', () => {
    expect(askedFor(play => playCue(play, 'seats', 'sun'))).toEqual([]);
    const [two, three] = [line('sure.two'), line('sure.three')];
    expect([two, three].flat().map(h => h.name)).toEqual(['choir', 'choir']);
    expect(three[0].level).toBeLessThan(two[0].level / 2);
  });
  it('is quiet for whoever says that it goes quiet', () => {
    for (const key of ['slice.silence', 'cut.plate', 'cut.knife', 'cut.thin'] as const) expect(hushAt(key, null), key).toBe('all');
    expect(Object.keys(bedsFor('butcher', 'sun', 'all', true))).toEqual([]);
  });
  it('fills the shop with people while they are in it, and lets them go again', () => {
    const packed = [...EARLY, 'hat', 'crossed', 'washed', 'sawButcher', 'packed'] as const;
    expect(crowded(staged('butcher', 'sun', [...packed]))).toBe(false);
    expect(crowded(staged('butcher', 'sun', [...packed, 'aired']))).toBe(true);
    expect(crowded(staged('square', 'sun', [...packed, 'aired']))).toBe(false);
    expect(crowded(staged('butcher', 'sun', [...packed, 'aired', 'vegFed', 'against']))).toBe(false);
    expect(bedsFor('butcher', 'sun', null, true).pub).toBeGreaterThan(0.03);
    expect(bedsFor('butcher', 'sun').pub).toBeUndefined();
  });
  it('comes in and goes out with the crowd without a step in it', async () => {
    const { go, jump, sources, ctx } = rig();
    await go(6, (s, t) => s.update('butcher', 'sun', t > 4 ? 'all' : null, t > 1));
    expect(sources.length).toBeGreaterThan(0);
    expect(jump(0, ctx.currentTime)).toBeLessThan(0.004);
  });
  it('shuts a door behind him where one opened, and not where there is a bell for it', () => {
    for (const from of ['pub', 'still', 'house', 'wreck'] as const) expect(letsOut(from, 'hill'), from).toBe(true);
    for (const from of ['shop', 'butcher', 'beach', 'square', 'deck'] as const) expect(letsOut(from, 'harbour'), from).toBe(false);
    expect(letsOut('pub', 'night')).toBe(false);
  });
  it('rings the bell of a shop once, and not again with the line that is about it', () => {
    const heard: string[] = [];
    playLine(name => void heard.push(name), 'shut.bell');
    expect(heard).toContain('bell');
    expect(rings('square', 'butcher', false)).toBe(false);
    expect(rings('square', 'butcher', true)).toBe(true);
    expect([rings('butcher', 'square', true), rings('harbour', 'shop', false), rings('shop', 'harbour', false)]).toEqual([true, true, true]);
    expect(rings('square', 'harbour', true)).toBe(false);
  });
});

describe('steps and small things', () => {
  it('treads softly where it is the story that walks him', async () => {
    const { sound, sources, speakers, go } = rig();
    sound.ready();
    const n = STEPS.wood.length;
    let foot = 0;
    // Twice through all of them, so that the same foot is compared with itself.
    await go(n + 1, (s, t) => t % 0.5 < 1e-6 && foot < 2 * n && s.step('pub', foot++ < n ? 1 : 0.7));
    const loud = sources.map(s => own(s, speakers).gain.when((s.from + s.until) / 2));
    expect(loud.length).toBe(2 * n);
    for (let i = 0; i < n; i++) expect(loud[i + n] / loud[i]).toBeCloseTo(0.7);
  });

  it('drips less the longer it has been heard, and never calls out at the same distance twice running', async () => {
    const starts = async (stage: Stage, seconds: number) => {
      const { go, sources } = rig();
      await go(seconds, s => s.update(stage, stage === 'still' ? 'sun' : 'fog'));
      return sources.filter(s => s.until - s.from < 7).map(s => s.from);
    };
    const drops = (await starts('still', 70)).filter((t, i, all) => i === 0 || t - all[i - 1] > 1);
    const gaps = drops.slice(1).map((t, i) => t - drops[i]);
    expect(gaps[0]).toBeLessThan(4);
    expect(gaps.at(-1)).toBeGreaterThan(8);
  }, 20_000);

  const NO_FFMPEG = spawnSync('ffmpeg', ['-version']).status !== 0;
  /** How loud a recording is from one moment to another, in decibels, a hundredth of a second at a time where it is asked for. */
  const samples = (name: string): Float32Array => {
    const { stdout } = spawnSync('ffmpeg', ['-v', 'error', '-i', `src/games/casks/assets/sound/${name}.mp3`, '-f', 'f32le', '-ac', '1', '-ar', '22050', '-'], { maxBuffer: 1 << 26 });
    return new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.byteLength - (stdout.byteLength % 4)));
  };
  const loudness = (all: Float32Array, from: number, long: number): number => {
    const cut = all.subarray(Math.round(from * 22050), Math.round((from + long) * 22050));
    return 20 * Math.log10(Math.sqrt(cut.reduce((sum, v) => sum + v * v, 0) / cut.length) + 1e-9);
  };
  it.skipIf(NO_FFMPEG)('has every foot come down as hard as the last, whatever it was recorded at', () => {
    for (const [ground, steps] of Object.entries(STEPS)) {
      const all = samples(ground);
      const loud = (steps as readonly (readonly [number, number?, number?])[]).map(([from, level = 1, long = 0.34]) => loudness(all, from, long) + 20 * Math.log10(level));
      expect(Math.max(...loud) - Math.min(...loud), `${ground}: ${loud.map(l => l.toFixed(1))}`).toBeLessThan(4);
    }
  });
  it.skipIf(NO_FFMPEG)('begins with something in the first tenth of a second, wherever the recording takes its time', () => {
    for (const [name, from] of Object.entries(LATE)) {
      const all = samples(name);
      const most = Math.max(...Array.from({ length: Math.floor(all.length / 2205) }, (_, i) => loudness(all, i / 10, 0.1)));
      expect(loudness(all, from, 0.15), name).toBeGreaterThan(most - 14);
      expect(loudness(all, 0, 0.1), name).toBeLessThan(most - 10);
    }
  });
});

describe('an unhurried cabinet', () => {
  afterEach(() => void vi.unstubAllGlobals());
  it('is given a longer buffer, and is left to put itself to sleep', () => {
    const asked: unknown[] = [];
    const suspend = vi.fn(() => Promise.resolve());
    class Fake extends EventTarget {
      state = 'running';
      currentTime = 0;
      destination = {};
      suspend = suspend;
      constructor(how?: unknown) {
        super();
        asked.push(how);
      }
      createGain() {
        return { gain: new Dial(1), connect: () => undefined, disconnect: () => undefined };
      }
    }
    const page = Object.assign(new EventTarget(), { hidden: true });
    vi.stubGlobal('window', { AudioContext: Fake });
    vi.stubGlobal('AudioContext', Fake);
    vi.stubGlobal('document', page);
    createGameAudio({ tracks: [], unhurried: true }).effectsBus();
    expect(asked).toEqual([{ latencyHint: 'balanced' }]);
    page.dispatchEvent(new Event('visibilitychange'));
    expect(suspend).not.toHaveBeenCalled();
    createGameAudio({ tracks: [] }).effectsBus();
    expect(asked[1]).toBeUndefined();
    page.dispatchEvent(new Event('visibilitychange'));
    expect(suspend).toHaveBeenCalledOnce();
  });
});
