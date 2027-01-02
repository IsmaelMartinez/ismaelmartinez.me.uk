/** @vitest-environment jsdom */
/** When help is offered to somebody who keeps losing the car, through the real screens. The drawing is stood in for, and the spins are handed in. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { STRINGS } from '../../src/games/grandprix/strings';
import type { RaceEvent, Session } from '../../src/games/grandprix/race';
import { newCareer, standings } from '../../src/games/grandprix/season';

vi.mock('../../src/games/grandprix/gl/assets', () => ({ loadAssets: async () => ({}) }));
vi.mock('../../src/games/grandprix/gl/stage', () => ({
  createStage: () => {
    const nothing = (): void => {};
    return {
      gone: false, busy: false, lost: false, least: 0, thrift: { mirror: 1, hud: 1, sight: 1 }, work: 0, strain: 0, fleet: { ghost: nothing, views: Array.from({ length: 16 }, () => ({ ride: [0], root: {} })) }, world: { lights: nothing }, fx: { spark: nothing, burst: nothing },
      rig: { view: 'chase', salute: () => false, forget: nothing, kick: nothing, tv: () => false, intro: () => false, follow: nothing, camera: { position: { x: 0, z: 0 } } },
      load: async () => {}, recast: async () => {}, prepare: async () => {}, resize: nothing, frame: nothing, strike: nothing, studio: () => ({ hang: nothing, dress: async () => true, draw: nothing, dispose: nothing }), leave: nothing, cut: nothing, film: nothing, podium: (cars: unknown) => cars, show: (cars: unknown) => cars, dispose: nothing
    };
  }
}));
const more = vi.hoisted(() => ({ events: [] as unknown[] }));
vi.mock('../../src/games/grandprix/race', async real => {
  const race = await real<typeof import('../../src/games/grandprix/race')>();
  return { ...race, tickSession: (...a: Parameters<typeof race.tickSession>) => [...race.tickSession(...a), ...(more.events.splice(0) as RaceEvent[])] };
});

const T = STRINGS.en;
const root = (): HTMLElement => document.querySelector('#gp')!;
const press = (text: string): void => [...root().querySelectorAll('button')].find(q => q.textContent!.startsWith(text))!.click();
const saved = () => JSON.parse(localStorage.getItem('arcade-gp-settings')!);
let last: Session | null = null;
let flag = false;

/** Out into a race of a season so many rounds old, in the rain, with both helps off. */
async function out(rounds: number): Promise<void> {
  const c = newCareer();
  const order = standings(c).map(q => q.id);
  Object.assign(c, { round: rounds, results: Array.from({ length: rounds }, () => order) });
  localStorage.setItem('arcade-gp-career', JSON.stringify(c));
  localStorage.setItem('arcade-gp-settings', JSON.stringify({ toll: 'none', laps: 3, weather: 'wet', steady: false, autoBrake: false }));
  const { initGrandPrix } = await import('../../src/games/grandprix/game');
  initGrandPrix(root(), T, s => {
    last = s;
    if (flag) {
      s.phase = 'done';
      Object.assign(s.cars[s.player], { finished: 1, lap: s.laps });
    }
    return { steer: 0, throttle: 1, brake: 0, boost: false };
  });
  await vi.advanceTimersByTimeAsync(500);
  press(T.carryOn);
  await vi.advanceTimersByTimeAsync(500);
  press(T.raceFrom.split('{')[0]);
  await vi.advanceTimersByTimeAsync(1500);
  expect(last!.track.def.wet).toBe(true);
  more.events.push({ type: 'spun' }, { type: 'spun' }, { type: 'spun' });
  // The film before the lights comes first.
  for (let k = 0; k < 60 && more.events.length; k++) await vi.advanceTimersByTimeAsync(500);
  expect(more.events).toHaveLength(0);
}
async function home(): Promise<HTMLElement> {
  flag = true;
  // The films after the flag are passed over as somebody would who has seen them.
  for (let k = 0; k < 40 && !root().querySelector('.gp-results'); k++) {
    await vi.advanceTimersByTimeAsync(1000);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter' }));
  }
  return root();
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
  Element.prototype.scrollIntoView = () => {};
  document.body.innerHTML = '<div id="gp"></div>';
  localStorage.clear();
  last = null;
  flag = false;
  more.events.length = 0;
  vi.resetModules();
}, 20000);
afterEach(() => {
  document.dispatchEvent(new Event('astro:before-swap'));
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
}, 20000);

it('is a card after a race in the rain, once', async () => {
  await out(3);
  expect((await home()).textContent).toContain(T.rainHard);
  expect(saved().rainAsked).toBe(true);
}, 30000);

it('is kept for another day after the last race of a season, which has no next one to offer it for', async () => {
  await out(15);
  const page = await home();
  expect(page.textContent).not.toContain(T.rainHard);
  expect(page.textContent).toContain(T.steadyHint);
  expect(saved().rainAsked).toBeFalsy();
}, 30000);

it('is no longer spoken of in the pause once it has been turned on there', async () => {
  await out(3);
  window.dispatchEvent(new Event('blur'));
  expect(root().textContent).toContain(T.steadyHint);
  press(T.options);
  const label = [...root().querySelectorAll('*')].find(q => q.children.length === 0 && q.textContent === T.steady)!;
  const on = [...label.parentElement!.querySelectorAll('button')].find(q => q.textContent === T.on);
  (on ?? label.closest('button')!).click();
  expect(saved().steady).not.toBe('off');
  press(T.back);
  expect(root().textContent).toContain(T.restart);
  expect(root().textContent).not.toContain(T.steadyHint);
}, 30000);
