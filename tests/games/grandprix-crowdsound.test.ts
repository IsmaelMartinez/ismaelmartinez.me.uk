/** What the people in the stands sound like: that it follows how loud they are and where they sit, that no two of the rounds come together again, and that nothing of it is made in a race or left behind after one. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { AT_ONCE, createCrowdSound, crowdAt, openAt, partsOf, recordAll, recording, TAKES, type Take } from '../../src/games/grandprix/crowdsound';
import { silence, type Shock, type Uproar } from '../../src/games/grandprix/gl/mood';
import { createRaceSound } from '../../src/games/grandprix/sound';
import { seededRng } from '../../src/games/engine/math';
import type { GameAudio } from '../../src/games/engine/audio';
import { browser, type Node, type Param } from './grandprix-speaker';

const takes = Object.keys(TAKES) as Take[];
const made = {} as Record<Take, Float32Array>;
beforeAll(async () => {
  for (const take of takes) {
    const work = recording(take);
    let q = work.next();
    while (!q.done) q = work.next();
    made[take] = q.value;
  }
  let turns = 0;
  const ticking = setInterval(() => turns++, 0);
  await recordAll();
  clearInterval(ticking);
  // The page has had its turn between, many times over.
  expect(turns).toBeGreaterThan(20);
}, 60000);

const uproar = (more: Partial<Uproar>): Uproar => ({ ...silence(), level: 1, near: 1, ...more });
/** Somebody to listen, with every source and what it goes through. */
const open = (seed = 5) => {
  const b = browser();
  const out = b.node('out');
  const live: { node: Node; take: Take; at: number; loop: boolean; cut: number | null; rate: number }[] = [];
  const plain = b.ctx.createBufferSource;
  b.ctx.createBufferSource = () => {
    const src = plain();
    const one = { node: src, take: 'murmur' as Take, at: 0, loop: false, cut: null as number | null, rate: 1 };
    src.start = (at: number) => {
      const { length } = src.buffer as { length: number };
      one.take = takes.find(t => Math.round(TAKES[t].last * TAKES[t].rate) === length)!;
      [one.at, one.loop, one.rate] = [at, Boolean(src.loop), (src.playbackRate as Param).value];
      live.push(one);
    };
    src.stop = (at: number) => (one.cut = at);
    return src;
  };
  const sound = createCrowdSound(b.ctx as unknown as BaseAudioContext, out as unknown as AudioNode, seededRng(seed));
  const next = (n: Node): Node => [...n.to][0] as Node;
  const run = (seconds: number, u: Uproar, busy = false, left = 1, country = 'GBR'): void => {
    for (let n = 0; n < seconds * 20; n++) {
      b.ctx.currentTime += 0.05;
      sound.update(u, 0.3, left, busy, country);
    }
  };
  run(0.1, uproar({ level: 0, near: 0 }));
  const air = next(next(live[0].node));
  const all = next(air);
  return { ...b, out, live, sound, run, next, air: air.frequency as Param, all: all.gain as Param, pan: next(all).pan as Param };
};

describe('the recordings of the people', () => {
  it('are nobody\'s and nothing\'s number, begin and end without a click, and are as loud as one another', () => {
    for (const take of takes) {
      const d = made[take];
      expect(d.every(Number.isFinite), take).toBe(true);
      const round = ['murmur', 'shouts', 'claps'].includes(take);
      expect(d.reduce((a, v) => Math.max(a, Math.abs(v)), 0), take).toBeLessThanOrEqual(1);
      const rms = Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length);
      if (round) {
        expect(rms, take).toBeGreaterThan(0.11);
        expect(rms, take).toBeLessThan(0.15);
        // They go round without a seam: the step there is no larger than those within.
        const steps = Array.from(d.subarray(1), (v, k) => Math.abs(v - d[k])).sort((a, b) => a - b);
        expect(Math.abs(d[0] - d[d.length - 1]), take).toBeLessThan(steps[Math.floor(steps.length * 0.999)]);
      } else expect(Math.max(Math.abs(d[0]), Math.abs(d[d.length - 1])), take).toBeLessThan(0.02);
    }
  });
  it('never come round together while anybody listens', () => {
    const [a, b, c] = (['murmur', 'shouts', 'claps'] as const).map(t => Math.round(TAKES[t].last * 10));
    const gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : x);
    const both = (x: number, y: number): number => (x * y) / gcd(x, y);
    expect(both(both(a, b), c) / 10).toBeGreaterThan(3600);
  });
  it('fall in a fright: the ooh is lower at its end than at its beginning, and has breath before it', () => {
    const [d, rate] = [made.ooh, TAKES.ooh.rate];
    // How often it goes through nought says how high it is, near enough, once the air is taken off it.
    const low = (from: number, to: number): number => {
      let [x, y, n, was] = [0, 0, 0, 0];
      for (let i = Math.round(from * rate); i < to * rate; i++) {
        x += 0.03 * (d[i] - x);
        y += 0.03 * (x - y);
        if (y > 0 && was <= 0) n++;
        was = y;
      }
      return n / (to - from);
    };
    expect(low(0.5, 0.8)).toBeGreaterThan(low(1.2, 1.5) * 1.1);
    const loud = (from: number, to: number): number => Math.sqrt(d.slice(from * rate, to * rate).reduce((a, v) => a + v * v, 0) / ((to - from) * rate));
    expect(loud(0.02, 0.15)).toBeLessThan(loud(0.5, 0.9) * 0.4);
  });
  it('take no more room than they were let', () => {
    expect(takes.reduce((a, t) => a + made[t].length * 4, 0)).toBeLessThan(2.1 * 2 ** 20);
  });
});

describe('what is heard of them', () => {
  it('is louder, higher and more of a shout the more goes on, and comes from their side', () => {
    const r = open();
    const at = (u: Partial<Uproar>): { all: number; air: number; pan: number } => (r.run(0.05, uproar(u)), { all: r.all.value, air: r.air.value, pan: r.pan.value });
    const drive = [0, 0.7, 1.4, 2.5].map(level => at({ level }).all);
    for (let k = 1; k < drive.length; k++) expect(drive[k]).toBeGreaterThan(drive[k - 1] * 1.4);
    expect(drive[0]).toBeGreaterThan(0);
    expect(at({ near: 1 }).air).toBeGreaterThan(at({ near: 0.1 }).air * 2);
    expect(openAt(0)).toBe(900);
    expect(at({ side: 0.9 }).pan).toBeGreaterThan(0.5);
    expect(at({ side: -0.9 }).pan).toBeLessThan(-0.5);
    // Never in one ear alone.
    expect(Math.abs(at({ side: -1 }).pan)).toBeLessThanOrEqual(0.7);
    expect(partsOf(2, 1).shouts).toBeGreaterThan(partsOf(0.4, 0).shouts * 2);
    expect(partsOf(0.4, 0).murmur).toBeGreaterThan(partsOf(2, 1).murmur * 2);
    expect(20 * Math.log10(crowdAt(2.4) / crowdAt(1))).toBeGreaterThan(7);
  });
  it('is one gasp for one fright, and none for what they had started at before anybody listened', () => {
    const r = open();
    const count = (take: Take): number => r.live.filter(q => q.take === take && !q.loop).length;
    r.run(1, uproar({ starts: 0 }));
    const start = (what: Shock, starts: number): void => r.run(1.5, uproar({ what, starts, much: 0.8 }), true);
    start('gasp', 1);
    expect(count('ooh')).toBe(1);
    r.run(4, uproar({ what: 'gasp', starts: 1, much: 0.8 }), true);
    expect(count('ooh')).toBe(1);
    start('groan', 2);
    expect(count('ooh')).toBe(2);
    // The same breath, and a good deal lower.
    const [gasp, groan] = r.live.filter(q => q.take === 'ooh');
    expect(groan.rate).toBeLessThan(gasp.rate * 0.9);
    start('laugh', 3);
    expect(count('laugh')).toBe(1);
    const before = r.live.length;
    r.run(6, uproar({ what: 'laugh', starts: 3 }), true);
    start('roar', 4);
    expect(r.live.length).toBe(before + 2);
    const other = open();
    other.sound.stop();
    other.run(1, uproar({ what: 'gasp', starts: 7 }), true);
    expect(other.live.filter(q => q.take === 'ooh')).toHaveLength(0);
  });
  it('cheers when it is told to, so that a word can be said first', () => {
    const r = open();
    const had = r.live.length;
    r.sound.cheer(0.8, 0.3, 1.2);
    expect(r.live.slice(had).map(q => q.at - r.ctx.currentTime)).toEqual([expect.closeTo(1.2, 5), expect.closeTo(1.2, 5)]);
  });

  it('has a horn, a whistle, drums or a song over it, seldom and never after the same time, and none while somebody is to be understood or where nobody sits', () => {
    const over = (seconds: number, u: Partial<Uproar>, busy = false): { take: Take; at: number }[] => {
      const r = open(11);
      r.run(seconds, uproar(u), busy);
      return r.live.filter(q => ['horn', 'whistle', 'drums', 'song'].includes(q.take));
    };
    expect(over(300, {}, true)).toEqual([]);
    expect(over(300, { near: 0.05 })).toEqual([]);
    const race = over(900, {});
    expect(new Set(race.map(q => q.take)).size).toBeGreaterThan(2);
    // A horn may be blown two or three times running, which is one of them.
    const times = race.map(q => q.at).filter((t, k, all) => !k || t - all[k - 1] > 4);
    const gaps = times.slice(1).map((t, k) => t - times[k]);
    expect(Math.min(...gaps)).toBeGreaterThan(6);
    expect(gaps.reduce((a, b) => a + b, 0) / gaps.length).toBeGreaterThan(14);
    expect(new Set(gaps.map(g => g.toFixed(1))).size).toBeGreaterThan(gaps.length * 0.7);
    expect(over(300, { feast: 1 }).length).toBeGreaterThan(over(300, {}).length * 2);
  });
  it('brings a song that has begun down with the rest, for the flags or for the pit wall', () => {
    const r = open(11);
    const over = (): (typeof r.live)[number] | undefined => r.live.find(q => ['horn', 'whistle', 'drums', 'song'].includes(q.take));
    while (!over()) r.run(1, uproar({ feast: 1 }));
    // Its own gain, its side, and then the one that all of them go through.
    const top = r.next(r.next(r.next(over()!.node))).gain as Param;
    expect(top.value).toBe(1);
    r.run(0.05, uproar({ feast: 1 }), false, 0.28);
    expect(top.value).toBeCloseTo(0.28);
    r.run(0.05, uproar({ feast: 1 }), true);
    expect(top.value).toBeCloseTo(0.3);
  });
  it('knows at the podium, where nobody names it, which country this is', () => {
    const drums = (named: string): number => {
      const r = open(3);
      r.run(1, uproar({}), false, 1, named);
      r.run(400, uproar({ feast: 1 }), false, 1, '');
      const over = r.live.filter(q => ['horn', 'whistle', 'drums', 'song'].includes(q.take));
      return over.filter(q => q.take === 'drums').length / over.length;
    };
    expect(drums('BRA')).toBeGreaterThan(drums('GBR') + 0.15);
  });
  it('has the boats answer whoever has won, for a quarter of a minute, each on its own note', () => {
    const r = open();
    const boats = (): typeof r.live => r.live.filter(q => q.take === 'boat');
    r.run(5, uproar({ boats: 0.9 }));
    const quiet = boats().length;
    expect(quiet).toBeLessThan(2);
    r.run(14, uproar({ boats: 0.9, starts: 1, what: 'roar', much: 1 }));
    expect(boats().length).toBeGreaterThan(quiet + 6);
    expect(new Set(boats().map(q => q.rate)).size).toBeGreaterThan(3);
    const then = boats().length;
    r.run(18, uproar({ boats: 0.9, starts: 1 }));
    expect(boats().length).toBeLessThan(then + 4);
  });
  it('is never more than a handful at a time', () => {
    const r = open();
    let most = 0;
    for (let k = 1; k < 200; k++) {
      r.run(0.3, uproar({ starts: k, what: (['gasp', 'applause', 'laugh', 'groan'] as const)[k % 4], much: 1, feast: 1, boats: 1 }));
      most = Math.max(most, r.live.filter(q => (q.cut ?? 0) - 0.02 > r.ctx.currentTime).length);
    }
    expect(most).toBeGreaterThan(2);
    expect(most).toBeLessThanOrEqual(AT_ONCE);
  });
  it('gives way in the same breath as everybody else, and stops with the race', () => {
    const r = open();
    r.run(1, uproar({}));
    const full = r.all.value;
    r.run(0.05, uproar({}), false, 0.55);
    expect(r.all.value).toBeCloseTo(full * 0.55, 1);
    r.run(0.2, uproar({ starts: 1, what: 'gasp', much: 1 }));
    r.sound.stop();
    expect(r.all.value).toBe(0);
    expect(r.live.filter(q => !q.loop).every(q => q.cut !== null)).toBe(true);
  });
});

describe('the desk of the race', () => {
  it('lets them through its own gain, which is what a hidden page shuts, and asks for them only where there are any', () => {
    const b = browser();
    const out = b.node('out');
    const sound = createRaceSound({ effectsBus: () => ({ ctx: b.ctx, out, level: 0.3 }) } as unknown as GameAudio, () => Promise.reject(new Error('none')));
    sound.stands(uproar({}));
    const air = b.nodes.find(n => n.kind === 'pan')!;
    const way = [air];
    while (way.at(-1) !== out) way.push([...way.at(-1)!.to][0] as Node);
    const shut = way.slice(1, -1).find(n => n.kind === 'gain')!;
    expect((shut.gain as Param).value).toBeGreaterThan(0);
    sound.hush(true);
    expect((shut.gain as Param).value).toBe(0);
    const had = b.nodes.length;
    sound.cheer(1.6);
    expect(b.nodes.length).toBe(had);
    sound.hush(false);
    sound.cheer(1.6);
    expect(b.nodes.length).toBeGreaterThan(had);
  });
});

describe('who makes the recordings', () => {
  it('is somebody beside the page, and the page does what they leave undone', async () => {
    vi.resetModules();
    let ended = 0;
    vi.stubGlobal('Worker', class {
      onmessage: ((e: { data: unknown }) => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        setTimeout(() => {
          this.onmessage!({ data: ['murmur', new Float32Array(3)] });
          this.onerror!();
        });
      }
      terminate(): void {
        ended++;
      }
    });
    const again = await import('../../src/games/grandprix/crowdsound');
    await again.recordAll();
    vi.unstubAllGlobals();
    expect(ended).toBe(1);
    // All of them are there, the one that came first as it came.
    const b = browser();
    const lengths = new Set<number>();
    const plain = b.ctx.createBuffer;
    b.ctx.createBuffer = (n: number, length: number, rate: number) => (lengths.add(length), plain(n, length, rate));
    again.createCrowdSound(b.ctx as unknown as BaseAudioContext, b.node('out') as unknown as AudioNode).update(uproar({}), 0.3);
    expect([...lengths]).toEqual([3, Math.round(TAKES.shouts.last * TAKES.shouts.rate), Math.round(TAKES.claps.last * TAKES.claps.rate)]);
  });
  it('is through once the last of them has come, and the page has made none', async () => {
    vi.resetModules();
    const ended = vi.fn();
    vi.stubGlobal('Worker', class {
      onmessage: ((e: { data: unknown }) => void) | null = null;
      terminate = ended;
      constructor() {
        setTimeout(() => Object.keys(TAKES).forEach((take, k) => this.onmessage!({ data: [take, new Float32Array(k + 1)] })));
      }
    });
    const again = await import('../../src/games/grandprix/crowdsound');
    const made = again.recordAll().then(() => 'made');
    expect(await Promise.race([made, new Promise(r => setTimeout(() => r('still at it'), 300))])).toBe('made');
    vi.unstubAllGlobals();
    expect(ended).toHaveBeenCalledOnce();
  });
});
