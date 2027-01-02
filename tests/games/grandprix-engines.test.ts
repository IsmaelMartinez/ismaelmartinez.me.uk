import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GameAudio } from '../../src/games/engine/audio';
import { REDLINE } from '../../src/games/grandprix/car';
import { BARKS, LOOPS, RATE } from '../../src/games/grandprix/engines.data';
import { createEngines, ENGINE_CREDIT, FILES, findTick, mix, share, trueRpm, type Cylinders } from '../../src/games/grandprix/engines';
import { laneOf } from '../../src/games/grandprix/pits';
import type { Session } from '../../src/games/grandprix/race';
import { createRaceSound, showOf, SHOWN } from '../../src/games/grandprix/sound';
import { TEMPER } from '../../src/games/grandprix/temper';
import { TEAMS } from '../../src/games/grandprix/teams';
import { buildTrack } from '../../src/games/grandprix/track';

const settle = () => new Promise(r => setTimeout(r, 0));
const ENGINES = [8, 10, 12] as const;

/** Enough of a browser's audio to see which loops turn, how fast, how loud, and whether they were stopped. */
interface Node { to?: Node; gain: { value: number }; level?: true }
interface Made { file: string; rate: { value: number; times: number[] }; loop: boolean; stopped: boolean; from: number; until: number; at: number; offset: number; node: Node }
const LATE = 0.031;
function desk() {
  const made: Made[] = [];
  const gains: Node[] = [];
  const param = () => ({
    value: 0, times: [] as number[], cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {},
    setTargetAtTime(v: number, _: number, time: number) { this.value = v; this.times.push(time); }
  });
  const node = (extra = {}) => ({ connect(to: Node) { (this as unknown as Node).to = to; return to; }, disconnect() {}, gain: param(), frequency: param(), Q: param(), pan: param(), threshold: param(), ratio: param(), attack: param(), release: param(), ...extra });
  const quiet = { sampleRate: 1000, getChannelData: () => { const d = new Float32Array(3000); d[LATE * 1000] = 0.8; return d; } };
  const ctx = {
    currentTime: 0, sampleRate: 1000, createGain: () => { const g = node({ level: true }); gains.push(g as unknown as Node); return g; }, createBiquadFilter: node, createStereoPanner: node, createDynamicsCompressor: node, createWaveShaper: node, createOscillator: () => node({ start() {}, stop() {}, detune: param() }),
    createBuffer: () => ({ ...quiet, file: 'made here', copyToChannel() {} }),
    decodeAudioData: async (b: unknown) => ({ ...quiet, file: b }),
    createBufferSource: () => {
      const rate = param();
      const src = node({ buffer: null, loop: false, loopStart: 0, loopEnd: 0, playbackRate: rate, start: (at = 0, offset = 0) => {
        Object.assign(me, { file: src.buffer!.file, loop: src.loop, from: src.loopStart, until: src.loopEnd, at, offset });
        made.push(me);
      }, stop: () => { me.stopped = true; } }) as unknown as Node & { buffer: { file: string } | null; loop: boolean; loopStart: number; loopEnd: number };
      const me: Made = { file: '', rate, loop: false, stopped: false, from: 0, until: 0, at: 0, offset: 0, node: src };
      return src;
    }
  };
  return { made, gains, clock: ctx, ctx: ctx as unknown as BaseAudioContext, audio: { effectsBus: () => ({ ctx, out: node(), level: 0.5 }) } as unknown as GameAudio };
}
/** What reaches the speakers of a source, through every gain on its way. */
const loud = (q: Made): number => {
  let v = 1;
  for (let n = q.node.to; n; n = n.to) if (n.level) v *= n.gain.value;
  return v;
};
type Team = keyof typeof TEAMS;
const teamOf = (n: Cylinders): Team => (Object.keys(TEAMS) as Team[]).find(k => TEAMS[k].engine === n)!;
const car = (team: Team, x = 0) => ({
  x, z: 0, a: 0, entry: { team }, shift: 0, throttle: 1, rpm: 11000, boosting: false, gear: 3, vx: 50, ax: 0, surface: 'road', under: ['road', 'road', 'road', 'road'],
  place: { i: 0, s: 500 + x, d: 0 }, tow: 0, slide: 0, scrub: 0, spin: 0, lock: 0, brake: 0
});
const race = (...cars: ReturnType<typeof car>[]) => ({ cars, player: 0, phase: 'live', track: { length: 5000, n: 2500, dip: [0], corners: [], def: { wet: false } } }) as unknown as Session;
const bytes = async (url: string) => url as unknown as ArrayBuffer;
const turning = (d: ReturnType<typeof desk>, file: string) => d.made.filter(q => q.file === file && q.loop && !q.stopped);

describe('the recorded engines', () => {
  it('has a file for every engine on the grid', () => {
    for (const t of Object.values(TEAMS)) expect(LOOPS[t.engine].length).toBeGreaterThan(0);
    for (const n of ENGINES) expect(FILES[n]).toContain(`/v${n}.mp3`);
    expect(FILES.barks).toContain('/barks.mp3');
  });

  it.each(ENGINES)('%i cylinders: loops of whole cycles, one after another in the file, at the revs they claim', n => {
    let end = 0;
    for (const q of LOOPS[n]) {
      expect(Number.isInteger(q.cycles)).toBe(true);
      expect(Math.abs(trueRpm(q) / q.rpm - 1)).toBeLessThan(0.0001);
      expect(q.start).toBeGreaterThan(end);
      end = q.start + q.length;
    }
  });

  it('was cut from the files that are there', () => {
    for (const [name, last] of [...ENGINES.map(n => [`v${n}`, LOOPS[n].at(-1)!] as const), ['barks', BARKS.at(-1)!] as const]) {
      const seconds = (statSync(`src/games/grandprix/assets/engines/${name}.mp3`).size * 8) / 96000;
      const end = (last.start + last.length) / RATE;
      expect(seconds, name).toBeGreaterThan(end);
      expect(seconds, name).toBeLessThan(end + 0.4);
    }
  });

  it('keeps every bark apart from the next', () => {
    for (let k = 1; k < BARKS.length; k++) expect(BARKS[k].start).toBeGreaterThan(BARKS[k - 1].start + BARKS[k - 1].length);
  });

  it('crosses from band to band with nothing lost and no jump', () => {
    const bands = [5600, 8200, 11000, 13600];
    let was = share(bands, 4200);
    for (let rpm = 4200; rpm <= REDLINE * 1.03; rpm += 10) {
      const now = share(bands, rpm);
      expect(now.reduce((a, b) => a + b)).toBeCloseTo(1, 9);
      now.forEach((w, k) => {
        expect(w).toBeGreaterThanOrEqual(0);
        expect(Math.abs(w - was[k])).toBeLessThan(0.01);
      });
      was = now;
    }
    expect(share(bands, 8200)).toEqual([0, 1, 0, 0]);
  });

  it('sounds the pull under throttle, the overrun off it, and the idle only at idle', () => {
    const loops = LOOPS[10];
    const heard = (rpm: number, load: number) => [...new Set([...mix(loops, rpm, load)].flatMap((v, k) => (v > 0.001 ? [loops[k].kind] : [])))];
    expect(heard(11000, 1)).toEqual(['on']);
    expect(heard(11000, 0)).toEqual(['off']);
    expect(heard(4200, 0)).toEqual(['idle']);
  });

  it.each([0, 529, 1105, 2257])('finds its place when a decoder puts %i samples in front', late => {
    const d = new Float32Array(RATE);
    d[882 + late] = 0.8;
    d.fill(0.99, 882 + late + BARKS[0].start + 100);
    expect(findTick({ sampleRate: RATE, getChannelData: () => d }) * RATE).toBeCloseTo(882 + late, 3);
  });

  it('asks again for a file that did not come', async () => {
    const d = desk();
    let tries = 0;
    const e = createEngines(d.ctx, async url => {
      if (++tries === 1) throw new Error('offline');
      return bytes(url);
    });
    // It is asked about every frame; one failure must not become a request a frame.
    for (let k = 0; k < 20; k++) { expect(e.get(8)).toBeNull(); await settle(); }
    expect(tries).toBe(1);
    d.clock.currentTime = 11;
    e.get(8);
    await settle();
    expect(e.get(8)).not.toBeNull();
    expect(tries).toBe(2);
  });

  it.each(ENGINES)('%i cylinders: the synthesised engine stands in, then hands over to the recording', async n => {
    const d = desk();
    const s = createRaceSound(d.audio, bytes);
    s.update(race(car(teamOf(n))), 0.016, false);
    expect(turning(d, FILES[n])).toHaveLength(0);
    const before = d.made.filter(q => q.file === 'made here' && q.loop && !q.stopped).length;
    await settle();
    s.update(race(car(teamOf(n))), 0.016, false);
    expect(turning(d, FILES[n])).toHaveLength(LOOPS[n].length);
    expect(d.made.filter(q => q.file === 'made here' && q.loop && !q.stopped)).toHaveLength(before - 1);
    turning(d, FILES[n]).forEach((q, k) => {
      const want = LOOPS[n][k];
      expect(q.from).toBeCloseTo(LATE + want.start / RATE, 9);
      expect(q.until - q.from).toBeCloseTo(want.length / RATE, 9);
      expect(q.offset).toBe(q.from);
      expect(q.at).toBeGreaterThan(0);
    });
    expect(new Set(turning(d, FILES[n]).map(q => q.at)).size).toBe(1);
  });

  it('is heard, and goes quiet with everything else', async () => {
    const d = desk();
    const s = createRaceSound(d.audio, bytes);
    const now = race(car(teamOf(8)), { ...car(teamOf(12), 15), throttle: 0, rpm: 4200 });
    s.update(now, 0.016, false);
    await settle();
    s.update(now, 0.016, false);
    const level = (n: Cylinders): number => turning(d, FILES[n]).reduce((sum, q) => sum + loud(q), 0);
    expect(level(8)).toBeGreaterThan(0.2);
    // A rival on the grid idles; it is not silent.
    expect(level(12)).toBeGreaterThan(0.01);
    s.hush(true);
    expect(level(8)).toBe(0);
    expect(level(12)).toBe(0);
  });

  it('lets the one at the player\'s elbow be heard as they come out of the pits, for a moment and on its side', async () => {
    const t = buildTrack('montmelo');
    const L = laneOf(t);
    /** The rival's level all the way out on to the road, with the way out ending there or with the player on the road all along. */
    const heard = async (out: boolean): Promise<number[]> => {
      const d = desk();
      const s = createRaceSound(d.audio, bytes);
      const all: number[] = [];
      const [me, o] = [car(teamOf(8)), { ...car(teamOf(12), -8), z: 4 }];
      for (let k = 0; k < 260; k++) {
        const u = L.on - 60 + (k * 50) / 60;
        Object.assign(me, { place: { s: u, d: 0 }, pit: out && u < L.on ? { phase: 'out' } : null });
        Object.assign(o, { place: { s: u - 8, d: 4 } });
        s.update({ cars: [me, o], player: 0, phase: 'live', track: t } as unknown as Session, 1 / 60, false);
        if (k < 3) await settle();
        else all.push(turning(d, FILES[12]).reduce((sum, q) => sum + loud(q), 0));
      }
      return all;
    };
    const [out, there] = [await heard(true), await heard(false)];
    const more = out.map((v, k) => v / there[k]);
    expect(Math.max(...more)).toBeGreaterThan(1.7);
    expect(Math.max(...more)).toBeLessThan(2);
    expect(more.filter(v => v > 1.001).length / 60).toBeLessThan(1.5);
    for (const [k, v] of more.entries()) if (k) expect(Math.abs(v - more[k - 1])).toBeLessThan(0.08);
    expect(more[0]).toBeCloseTo(1, 6);
    expect(more.at(-1)).toBeCloseTo(1, 6);
  });

  it('barks once for a change down', async () => {
    const d = desk();
    const s = createRaceSound(d.audio, bytes);
    const barks = () => d.made.filter(q => q.file === FILES.barks);
    s.update(race(car(teamOf(8))), 0.016, false);
    await settle();
    const down = race({ ...car(teamOf(8)), gear: 2, throttle: 0, shift: 0.05 });
    s.update(down, 0.016, false);
    s.update(down, 0.016, false);
    expect(barks()).toHaveLength(1);
    expect(loud(barks()[0])).toBeGreaterThan(0.1);
    expect(BARKS.map(b => LATE + b.start / RATE)).toContain(barks()[0].offset);
  });

  it('hears a rival near by change down, from where it is, and lift for every change', async () => {
    const d = desk();
    const s = createRaceSound(d.audio, bytes);
    const barks = () => d.made.filter(q => q.file === FILES.barks);
    const me = car(teamOf(8));
    const now = (gear: number, x: number, shift = 0) => s.update(race(me, { ...car(teamOf(12), x), gear, shift }), 0.016, false);
    now(3, 20);
    await settle();
    for (let k = 0; k < 40; k++) now(3, 20);
    const on = turning(d, FILES[12]).reduce((a, q) => a + loud(q), 0);
    now(4, 20, 0.1);
    expect(turning(d, FILES[12]).reduce((a, q) => a + loud(q), 0)).toBeLessThan(on * 0.9);
    // Up is a lift and no more; down is a bark, once.
    expect(barks()).toHaveLength(0);
    now(3, 20, 0.1);
    now(3, 20, 0.05);
    expect(barks()).toHaveLength(1);
    expect(loud(barks()[0])).toBeGreaterThan(0.01);
    expect(loud(barks()[0])).toBeLessThan(0.3);
    now(3, 90);
    now(2, 90, 0.1);
    expect(barks()).toHaveLength(1);
  });

  it('hears the player\'s own floor on the road, and only there', async () => {
    const d = desk();
    const s = createRaceSound(d.audio, bytes);
    const level = (dip: number): number => {
      const now = race({ ...car(teamOf(8)), vx: 80 });
      Object.assign(now.track, { dip: [dip] });
      s.update(now, 0.016, false);
      // One hiss feeds many beds, so they are weighed at their own faders.
      return d.gains.reduce((a, g) => a + g.gain.value, 0);
    };
    level(0);
    await settle();
    const clear = level(0);
    expect(level(0.004)).toBeGreaterThan(clear + 0.15);
    expect(level(0)).toBeCloseTo(clear, 6);
  });

  it('turns all of a car\'s loops as one', async () => {
    const d = desk();
    const s = createRaceSound(d.audio, bytes);
    s.update(race(car(teamOf(12))), 0.016, false);
    await settle();
    for (const rpm of [6000, 12345]) s.update(race({ ...car(teamOf(12)), rpm }), 0.016, false);
    const loops = turning(d, FILES[12]);
    loops.forEach((q, k) => expect(q.rate.value * trueRpm(LOOPS[12][k])).toBeCloseTo(12345 * TEMPER[teamOf(12)].voice.pitch, 6));
    expect(new Set(loops.flatMap(q => q.rate.times)).size).toBe(1);
  });

  it('starts each car on show in its own team\'s voice, and lets go of the one before', async () => {
    const d = desk();
    const s = createRaceSound(d.audio, bytes);
    s.show('albion', 0);
    await settle();
    for (const team of Object.keys(TEAMS) as Team[]) {
      const { engine } = TEAMS[team];
      const { pitch, air } = TEMPER[team].voice;
      for (let k = 0; k < 3; k++) s.show(team, 0.5 + k / 60);
      const loops = turning(d, FILES[engine]);
      expect(ENGINES.map(n => turning(d, FILES[n]).length), team).toEqual(ENGINES.map(n => (n === engine ? LOOPS[n].length : 0)));
      for (const q of loops) expect(q.rate.value * trueRpm(LOOPS[engine].find(w => Math.abs(q.until - q.from - w.length / RATE) < 1e-9)!), team).toBeCloseTo(showOf(0.5 + 2 / 60)!.rpm * pitch, 6);
      expect((loops[0].node.to!.to as unknown as { frequency: { value: number } }).frequency.value, team).toBe(air);
    }
    s.show('faenza', SHOWN);
    expect(ENGINES.flatMap(n => turning(d, FILES[n]))).toHaveLength(0);
  });

  it('gives each rival its own team\'s engine, whoever is nearest', async () => {
    const d = desk();
    const s = createRaceSound(d.audio, bytes);
    const me = car(teamOf(10));
    s.update(race(me, car(teamOf(12), 20), car(teamOf(8), 40)), 0.016, false);
    await settle();
    const count = () => ENGINES.map(n => turning(d, FILES[n]).length);
    s.update(race(me, car(teamOf(12), 20), car(teamOf(8), 40)), 0.016, false);
    expect(count()).toEqual([3, LOOPS[10].length, 3]);
    const made = d.made.length;
    s.update(race(me, car(teamOf(12), 40), car(teamOf(8), 20)), 0.016, false);
    expect(d.made.length).toBe(made);
    s.update(race(me, car(teamOf(12), 40), { ...car(teamOf(8), 20), rpm: 7000 }), 0.016, false);
    const heard = 7000 * TEMPER[teamOf(8)].voice.pitch;
    expect(turning(d, FILES[8]).map(q => Math.round(q.rate.value * trueRpm(LOOPS[8].find(w => Math.abs(q.until - q.from - w.length / RATE) < 1e-9)!)))).toEqual([heard, heard, heard].map(Math.round));
    s.update(race(me, car(teamOf(12), 400), car(teamOf(8), 20)), 0.016, false);
    expect(count()).toEqual([3, LOOPS[10].length, 0]);
  });

  it('does not swap voices back and forth for two cars at the edge of hearing', async () => {
    const d = desk();
    const s = createRaceSound(d.audio, bytes);
    const pack = (fourth: number, fifth: number) => race(car(teamOf(10)), ...[10, 20, 30, fourth, fifth].map(x => car(teamOf(8), x)));
    s.update(pack(50, 51), 0.016, false);
    await settle();
    s.update(pack(50, 51), 0.016, false);
    const made = d.made.length;
    s.update(pack(51, 50), 0.016, false);
    expect(d.made.length).toBe(made);
    s.update(pack(90, 50), 0.016, false);
    expect(d.made.length).toBe(made + 3);
  });

  it('gives way to a knock for a moment, and to the wind with speed', async () => {
    const d = desk();
    const s = createRaceSound(d.audio, bytes);
    const level = (vx: number): number => {
      for (let k = 0; k < 90; k++) s.update(race({ ...car(teamOf(8)), vx }), 1 / 60, false);
      return turning(d, FILES[8]).reduce((a, q) => a + loud(q), 0);
    };
    level(30);
    await settle();
    const [slow, fast] = [level(30), level(88)];
    expect(fast).toBeLessThan(slow * 0.85);
    s.hit(1, false);
    s.update(race({ ...car(teamOf(8)), vx: 88 }), 1 / 60, false);
    const struck = turning(d, FILES[8]).reduce((n, q) => n + loud(q), 0);
    expect(struck).toBeLessThan(fast * 0.75);
    expect(level(88)).toBeCloseTo(fast, 3);
  });

  it('is credited wherever the licence asks', () => {
    for (const f of ['CREDITS.md', 'NOTICES.txt']) {
      const text = readFileSync(`src/games/grandprix/${f}`, 'utf-8');
      for (const owed of [ENGINE_CREDIT.text, ENGINE_CREDIT.source, ENGINE_CREDIT.licence, ...ENGINE_CREDIT.free.split(', ')]) expect(text, `${f}: ${owed}`).toContain(owed);
    }
  });

  it('races on with the synthesised engine if nothing can be fetched, and stops everything when told', async () => {
    const d = desk();
    const s = createRaceSound(d.audio, async () => { throw new Error('offline'); });
    const now = race(car(teamOf(8)), car(teamOf(12), 15));
    for (let k = 0; k < 3; k++) { s.update(now, 0.016, false); await settle(); }
    const beds = 2;
    expect(turning(d, 'made here')).toHaveLength(beds + 2);
    s.stop();
    expect(turning(d, 'made here')).toHaveLength(beds);
  });
});
