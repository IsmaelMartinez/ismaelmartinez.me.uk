/** @vitest-environment jsdom */
/** What a phone does to a race that a desk does not: it swipes back, turns round, rings, and has a finger's own idea of when sound may start. Through the real screens. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STRINGS } from '../../src/games/grandprix/strings';

vi.mock('../../src/games/grandprix/gl/assets', () => ({ loadAssets: async () => ({}) }));
const card = vi.hoisted(() => ({ lost: false }));
vi.mock('../../src/games/grandprix/gl/stage', () => ({
  createStage: () => {
    const nothing = (): void => {};
    return {
      get lost() { return card.lost; },
      busy: false, least: 0, thrift: { mirror: 1, hud: 1, sight: 1 }, work: 0, strain: 0, fleet: { ghost: nothing, views: Array.from({ length: 16 }, () => ({ ride: [0], root: { position: { x: 0, y: 0, z: 0 } } })) }, world: { lights: nothing }, fx: { spark: nothing, burst: nothing },
      rig: { view: 'chase', salute: () => false, forget: nothing, kick: nothing, tv: () => false, box: () => false, intro: () => false, follow: nothing, camera: { position: { x: 0, z: 0 } } },
      load: async () => {}, recast: async () => {}, resize: nothing, frame: nothing, strike: nothing, studio: () => ({ hang: nothing, dress: async () => true, draw: nothing, dispose: nothing }), leave: nothing, cut: nothing, film: nothing, podium: (cars: unknown) => cars, show: (cars: unknown) => cars, dispose: nothing
    };
  }
}));

const T = STRINGS.en;
const root = (): HTMLElement => document.querySelector('#gp')!;
const press = (text: string): void => {
  const b = [...root().querySelectorAll('button')].find(q => q.textContent!.includes(text));
  if (!b) throw new Error(`no ${text} in ${root().textContent}`);
  b.click();
};
const finger = (kind: string): void => void root().querySelector('.gp-touch')!.dispatchEvent(Object.assign(new Event(kind, { bubbles: true, cancelable: true }), { pointerId: 1, pointerType: 'touch', clientX: 0, clientY: 0 }));
const paused = (): boolean => root().textContent!.includes(T.paused);
const onTitle = (): boolean => root().querySelector('.gp-title') !== null;
const wait = (ms = 500): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);

/** An iPhone's sound: it starts only while `may` is set, and a call can take it. */
class Ears extends EventTarget {
  static one: Ears | null = null;
  static may = false;
  state = 'suspended';
  currentTime = 0;
  sampleRate = 100;
  destination = {};
  constructor() {
    super();
    Ears.one = this;
    const node = (): unknown => new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'getChannelData' ? () => new Float32Array(300) : node()), apply: node, set: () => true });
    return new Proxy(this, { get: (on, k) => (k in on ? (typeof (on as never)[k] === 'function' ? ((on as never)[k] as () => void).bind(on) : (on as never)[k]) : node()) });
  }
  async resume(): Promise<void> {
    if (!Ears.may) throw new Error('not from here');
    this.state = 'running';
  }
  async suspend(): Promise<void> {}
  async close(): Promise<void> {}
}

describe('on a phone', () => {
  let size = [844, 390];
  let seen: (() => void)[] = [];
  let watched: Element[] = [];
  let steps = 1;
  const swipe = (): void => {
    steps--;
    window.dispatchEvent(new Event('popstate'));
  };
  beforeEach(async () => {
    vi.useFakeTimers();
    size = [844, 390];
    seen = [];
    watched = [];
    steps = 1;
    card.lost = false;
    Ears.one = null;
    Ears.may = false;
    vi.stubGlobal('AudioContext', Ears);
    vi.stubGlobal('fetch', async () => new Response(new ArrayBuffer(8)));
    vi.stubGlobal('ResizeObserver', class { constructor(f: () => void) { seen.push(f); } observe(e: Element) { watched.push(e); } disconnect() {} });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ left: 0, top: 0, right: size[0], bottom: size[1], width: size[0], height: size[1] }) as DOMRect);
    vi.spyOn(history, 'pushState').mockImplementation(() => void steps++);
    vi.spyOn(history, 'back').mockImplementation(() => void steps--);
    Element.prototype.scrollIntoView = () => {};
    document.body.innerHTML = '<div id="gp"></div>';
    localStorage.clear();
    localStorage.setItem('arcade-gp-settings', JSON.stringify({ weather: 'dry', starts: 9 }));
    vi.resetModules();
    const { initGrandPrix } = await import('../../src/games/grandprix/game');
    initGrandPrix(root(), T, () => ({ steer: 0, throttle: 0, brake: 0, boost: false }));
    await wait();
  }, 20000);
  afterEach(() => {
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  /** From the title into a race, with a thumb. */
  const race = async (): Promise<void> => {
    finger('pointerdown');
    press(T.newSeason);
    press(T.qualify);
    await wait(1500);
    expect(paused() || onTitle()).toBe(false);
  };

  it('does not say Pit in the car’s strip, beside the pads’ own button, even before a thumb has touched anything', async () => {
    await wait();
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse'), addEventListener: () => {}, removeEventListener: () => {} }));
    document.dispatchEvent(new Event('astro:before-swap'));
    document.body.innerHTML = '<div id="gp"></div>';
    vi.resetModules();
    const { initGrandPrix } = await import('../../src/games/grandprix/game');
    initGrandPrix(root(), T, () => ({ steer: 0, throttle: 0, brake: 0, boost: false }));
    await wait();
    expect(root().classList.contains('gp-touching')).toBe(true);
  });

  it('a swipe back pauses the race and goes on with it, and leaves the page only from the title', async () => {
    expect(steps).toBe(1);
    await race();
    expect(steps).toBe(2);
    swipe();
    expect([paused(), steps]).toEqual([true, 2]);
    swipe();
    expect([paused(), steps]).toEqual([false, 2]);
    swipe();
    press(T.quit);
    await wait();
    // Out of the menus one by one, by their own way back.
    for (let k = 0; k < 4 && !onTitle(); k++) swipe();
    expect(onTitle()).toBe(true);
    // From there it takes the one step that was the game's and the one before it.
    swipe();
    expect(steps).toBeLessThanOrEqual(0);
  });

  it('a swipe back while the graphics card is gone changes nothing: the race is still paused when the picture is back', async () => {
    await race();
    card.lost = true;
    await wait(300);
    expect(paused()).toBe(true);
    swipe();
    await wait(300);
    card.lost = false;
    await wait(300);
    expect([paused(), steps]).toEqual([true, 2]);
  });

  it('a page loaded again in a race takes over the step it had laid, so that one swipe from the title leaves', async () => {
    const laid = vi.spyOn(history, 'state', 'get').mockReturnValue({ paddock: true });
    const { createWayBack } = await import('../../src/games/grandprix/wayback');
    const before = steps;
    let heard = (): void => {};
    const way = createWayBack(f => void (heard = f), () => {});
    way.within(true);
    expect(steps).toBe(before);
    way.within(false);
    // The browser has taken that step by itself, and the game takes the one that is left.
    heard();
    expect(steps).toBe(before - 1);
    laid.mockRestore();
  });

  it('turning it round in a race pauses it, and a change of size alone does not', async () => {
    seen.forEach(f => f());
    await race();
    const boost = root().querySelector('.gp-boostb')!;
    boost.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerId: 7 }));
    expect(boost.classList.contains('on')).toBe(true);
    size = [844, 340];
    seen.forEach(f => f());
    expect(paused()).toBe(false);
    size = [390, 844];
    seen.forEach(f => f());
    expect(paused()).toBe(true);
    // Whatever was held is not held any more: the finger may never be heard of again.
    expect(boost.classList.contains('on')).toBe(false);
  });

  it('that tells of its notch only after it has been turned has everything moved out of its way then', () => {
    const edges = root().querySelector<HTMLElement>('.gp-edges')!;
    // The one thing whose size goes with the notch, which leaves that of the game alone.
    expect(watched).toContain(edges);
    seen.forEach(f => f());
    const at = (): string => root().style.getPropertyValue('--in');
    const was = at();
    root().style.setProperty('--nl', '59px');
    seen.forEach(f => f());
    expect([was, at()]).toEqual(['30px', '65px']);
  });

  it.each([['for the way down to the car', false], ['at once for whoever cuts them short', true]])('has the pads off its opening films, and back %s', async (_, cut) => {
    finger('pointerdown');
    press(T.newSeason);
    press(T.raceFrom.split('{')[0].trim());
    await wait(1300);
    const pads = root().querySelector<HTMLElement>('.gp-touch')!;
    expect(pads.hidden).toBe(true);
    if (cut) finger('pointerdown');
    else {
      await wait(1000);
      expect(pads.hidden).toBe(true);
      await wait(3000);
    }
    expect(pads.hidden).toBe(false);
  });

  it('sound starts with whichever part of a press the browser takes for one', async () => {
    finger('pointerdown');
    await wait(50);
    expect(Ears.one!.state).toBe('suspended');
    Ears.may = true;
    finger('pointerup');
    await wait(50);
    expect(Ears.one!.state).toBe('running');
  });

  it('a call pauses the race, and the next touch after it brings the sound back', async () => {
    Ears.may = true;
    await race();
    expect(Ears.one!.state).toBe('running');
    Ears.may = false;
    Ears.one!.state = 'interrupted';
    Ears.one!.dispatchEvent(new Event('statechange'));
    expect(paused()).toBe(true);
    finger('pointerup');
    await wait(50);
    expect(Ears.one!.state).toBe('interrupted');
    Ears.may = true;
    finger('pointerup');
    await wait(50);
    expect(Ears.one!.state).toBe('running');
  });
});
