/** @vitest-environment jsdom */
/** The word about the boost at the end of the limit, through the real screens: it comes by the road, with the line, from the first box and from the last. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STRINGS } from '../../src/games/grandprix/strings';
import { brakeFor, calls, type Session } from '../../src/games/grandprix/race';
import { fromLine, laneOf } from '../../src/games/grandprix/pits';
import { lineDriver } from './grandprix-policies';

vi.mock('../../src/games/grandprix/gl/assets', () => ({ loadAssets: async () => ({}) }));
vi.mock('../../src/games/grandprix/gl/stage', () => ({
  createStage: () => {
    const nothing = (): void => {};
    return {
      gone: false, busy: false, lost: false, least: 0, 
      // A hurried phone, whose figures are brought up to date every third frame, but never round the box.
      thrift: { mirror: 1, hud: 3, sight: 1 }, work: 0, strain: 0, fleet: { ghost: nothing, views: Array.from({ length: 16 }, () => ({ ride: [0], root: { position: { x: 0, y: 0, z: 0 } } })) }, world: { lights: nothing }, fx: { spark: nothing, burst: nothing },
      rig: { view: 'chase', salute: () => false, forget: nothing, kick: nothing, tv: () => false, box: () => false, intro: () => false, follow: nothing, camera: { position: { x: 0, z: 0 } } },
      load: async () => {}, recast: async () => {}, resize: nothing, frame: nothing, strike: nothing, studio: () => ({ hang: nothing, dress: async () => true, draw: nothing, dispose: nothing }), leave: nothing, cut: nothing, film: nothing, podium: (cars: unknown) => cars, show: (cars: unknown) => cars, dispose: nothing
    };
  }
}));

const T = STRINGS.en;
const root = (): HTMLElement => document.querySelector('#gp')!;
const press = (text: string): void => [...root().querySelectorAll('button')].find(q => q.textContent!.startsWith(text))!.click();
const HINT = T.awayTip.replace('{key}', T.space);

describe('the word about the line on the way out', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
    Element.prototype.scrollIntoView = () => {};
    document.body.innerHTML = '<div id="gp"></div>';
    vi.resetModules();
  }, 20000);
  afterEach(() => {
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }, 20000);

  /** How many of the two signs of a call to the pits, the button and the tag, were lit on the way in. */
  let called = 0;
  /** Whether the tyres were kept from wearing right down, on the way in and on the way out. */
  const nursed: boolean[] = [];
  const late = { from: -1, for: -1 };
  /** One stop from the slip road to the way out: at which seconds from the line there was the word, the light and the watch. */
  const visit = async (circuit: string, car: number, stops: number, boost = false): Promise<{ at: number; hint: boolean; lit: boolean; watch: boolean; call: number }[]> => {
    let calling = 0;
    late.from = late.for = -1;
    localStorage.clear();
    localStorage.setItem('arcade-gp-settings', JSON.stringify({ toll: 'tyres', weather: 'dry', stops, knowsStops: true }));
    const { initGrandPrix } = await import('../../src/games/grandprix/game');
    const seen: { at: number; hint: boolean; lit: boolean; watch: boolean; call: number }[] = [];
    let set = false;
    const bot = lineDriver();
    initGrandPrix(root(), T, s => {
      const me = s.cars[s.player];
      const t = s.track;
      const L = laneOf(t);
      if (s.mode !== 'race' || s.demo) return { steer: 0, throttle: 0, brake: 0, boost: false };
      if (!set) {
        set = true;
        // The rest of the field is nowhere near, and the race is a lap old.
        s.phase = 'live';
        s.time = 100;
        put(s, L.off - 60);
        me.boxing = true;
      }
      const u = fromLine(t, me.place.s);
      // From when the press would count to when the card says so, in milliseconds.
      const way = brakeFor(s);
      if (way && calls(s, way) && late.from < 0) late.from = performance.now();
      if (late.from >= 0 && late.for < 0 && root().querySelector('.gp-box.now')) late.for = performance.now() - late.from;
      if (me.pit) calling = root().querySelectorAll('.gp-pitb.called, .gp-pitb.soft, .tag.on, .tag.soft').length;
      if (me.pit?.phase === 'in' || me.pit?.phase === 'out') nursed[me.pit.phase === 'in' ? 0 : 1] = s.nursed;
      if (me.pit?.phase === 'in') called = Math.max(called, calling);
      if (me.pit?.phase === 'out' && u < L.on) {
        const at = (u - L.out) / Math.max(5, me.vx);
        const hud = root().querySelector('.gp-hud')!;
        seen.push({ at, hint: hud.querySelector('.gp-say')!.textContent!.includes(HINT), lit: root().classList.contains('gp-line') && Boolean(hud.querySelector('.boost.line')), watch: hud.querySelectorAll('.gp-say > *').length > 1, call: calling });
      }
      const i = bot(s);
      return { ...i, boost: boost && me.pit?.phase === 'out' && u > L.out - 2 };
    });
    await vi.advanceTimersByTimeAsync(500);
    press(T.single);
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    root().querySelectorAll<HTMLElement>('.gp-swatch')[car].click();
    root().querySelector<HTMLElement>('.gp-show .way')!.click();
    await vi.advanceTimersByTimeAsync(200);
    [...root().querySelectorAll<HTMLElement>('.gp-circuits .gp-card')].find(q => q.textContent!.includes(circuit))!.click();
    await vi.advanceTimersByTimeAsync(200);
    root().querySelector<HTMLElement>('.gp-row .way')!.click();
    await vi.advanceTimersByTimeAsync(200);
    for (let k = 0; k < 60 && !(seen.length && !seen.at(-1)!.at.toString().startsWith('-') && seen.at(-1)!.at > 0.5); k++) {
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
      await vi.advanceTimersByTimeAsync(1000);
    }
    return seen;
  };
  const put = (s: Session, u: number): void => {
    const [t, me] = [s.track, s.cars[s.player]];
    const at = Math.floor((((t.length + u) % t.length) / t.length) * t.n);
    s.cars.forEach((c, k) => {
      if (c === me) return;
      const q = Math.floor(((t.length * 0.3 + k * 40) / t.length) * t.n);
      Object.assign(c, { x: t.x[q], z: t.z[q], lap: 0, dist: t.length * 0.3 + k * 40, softs: false, stops: 1 });
      c.place.i = q;
      c.place.s = t.length * 0.3 + k * 40;
      c.place.d = 0;
      c.vx = 30;
    });
    Object.assign(me, { x: t.x[at], y: t.y[at], z: t.z[at], a: Math.atan2(t.tz[at], t.tx[at]), lap: 0, dist: t.length + u, vx: 30, vy: 0, r: 0, gear: 3 });
    me.place.i = at;
    me.place.s = (t.length + u) % t.length;
    me.place.d = 0;
  };

  // The shortest and the longest way from a box to the line, and Monaco, whose lane bends.
  it.each([['Monaco', 0], ['Monaco', 7], ['Imola', 0], ['Imola', 7], ['Spa', 7], ['Monza', 7]])('is up for the whole of the last second before the line at %s from the box of car %i, and not after it', async (circuit, car) => {
    const seen = await visit(circuit, car, 0);
    const last = seen.filter(q => q.at > -1 && q.at < -0.03);
    expect(last.length).toBeGreaterThan(20);
    expect(last.filter(q => !q.hint).length, JSON.stringify(last.slice(0, 5))).toBeLessThan(2);
    expect(last.filter(q => q.watch)).toEqual([]);
    // The call to the pits is lit on the way in and answered at the box: on the way out the one button to press is the boost. A frame is what it takes to go.
    expect(called).toBe(2);
    // And the call to brake is up in the frame after it counts, on a phone that reads its figures every third frame as well.
    expect(late.from).toBeGreaterThan(0);
    expect(late.for, 'the card never came').toBeGreaterThanOrEqual(0);
    expect(late.for).toBeLessThan(20);
    expect(seen.slice(2).filter(q => q.call)).toEqual([]);
    expect(seen.filter(q => q.at > 0.1 && q.hint)).toEqual([]);
    expect(seen.filter(q => q.at < -2.2 && q.hint)).toEqual([]);
    // The light is for the moment in which the press counts, and for no other.
    expect(seen.filter(q => q.at < -0.23 && q.lit)).toEqual([]);
    expect(seen.filter(q => q.at > -0.15 && q.at < 0.12 && !q.lit)).toEqual([]);
    expect(seen.filter(q => q.at > 0.25 && q.lit)).toEqual([]);
  }, 40000);

  it('is not said to somebody who has done it three times, who has the light all the same', async () => {
    const seen = await visit('Imola', 0, 3);
    expect(seen.length).toBeGreaterThan(20);
    expect(seen.some(q => q.hint)).toBe(false);
    expect(seen.some(q => q.lit)).toBe(true);
  }, 40000);

  it('is followed, after the first stop there ever was, by the one word that worn tyres cost grip from now on', async () => {
    await visit('Imola', 0, 0);
    const kept = (): boolean => JSON.parse(localStorage.getItem('arcade-gp-settings')!).knowsWear;
    expect(kept()).toBe(false);
    // And it is so: nothing holds the new set up any more.
    expect(nursed).toEqual([true, false]);
    let up = 0;
    for (let k = 0; k < 160; k++) {
      await vi.advanceTimersByTimeAsync(100);
      if (root().querySelector('.gp-say')!.textContent!.includes(T.wornTip)) up++;
      // It is not known before it could be read.
      if (up && up < 10) expect(kept()).toBe(false);
    }
    expect(up).toBeGreaterThan(25);
    // Once, or once more when it had hardly begun as something else cut in.
    expect(up).toBeLessThan(60);
    expect(kept()).toBe(true);
  }, 40000);

  it('goes with the press', async () => {
    const seen = await visit('Imola', 0, 0, true);
    expect(seen.filter(q => q.at > 0.05 && (q.hint || q.lit))).toEqual([]);
    expect(seen.some(q => q.hint)).toBe(true);
  }, 40000);
});
