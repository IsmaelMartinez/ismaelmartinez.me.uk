/** @vitest-environment jsdom */
/** The gamepad: which of them is read, what it does in the real screens, and what is said about it. The drawing is stood in for. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { composeInput, createPads, glances, PAD, PAD_NAMES, type Plugged, type Touch } from '../../src/games/grandprix/input';
import { STRINGS } from '../../src/games/grandprix/strings';

const backs: boolean[] = [];
const turns: number[] = [];
vi.mock('../../src/games/grandprix/gl/assets', () => ({ loadAssets: async () => ({}) }));
vi.mock('../../src/games/grandprix/gl/stage', () => ({
  createStage: () => {
    const nothing = (): void => {};
    const studio = { hang: nothing, dress: async () => true, draw: (q: { look: { from: number[] } }) => void turns.push(Math.atan2(q.look.from[2], q.look.from[0])), dispose: nothing };
    const s = {
      busy: false, lost: false, least: 0, thrift: { mirror: 1, hud: 1, sight: 1 }, work: 0, strain: 0, fleet: null as unknown, world: null as unknown, fx: { spark: nothing, burst: nothing },
      rig: {
        view: 'chase', salute: () => false, forget: nothing, kick: nothing, tv: () => false, intro: () => false, still: nothing,
        follow: (_t: unknown, _me: unknown, _dt: number, back: boolean) => void backs.push(back),
        camera: { position: { x: 0, y: 3, z: 0 }, fov: 50, aspect: 1.6 }
      },
      load: async () => {
        s.world = { lights: nothing };
        s.fleet = { ghost: nothing, views: Array.from({ length: 16 }, () => ({ ride: [0], root: {} })) };
      },
      recast: async () => {}, resize: nothing, frame: nothing, strike: nothing, leave: nothing, cut: nothing, film: nothing, dispose: nothing,
      studio: () => studio
    };
    return s;
  }
}));

interface Fake { index: number; connected: boolean; mapping: string; axes: number[]; v: number[]; shook: number }
const fake = (index: number, mapping = 'standard'): Fake => ({ index, connected: true, mapping, axes: [0, 0, 0, 0], v: new Array<number>(17).fill(0), shook: 0 });
const plugged = (p: Fake): Plugged => ({ index: p.index, connected: p.connected, mapping: p.mapping, axes: [...p.axes], buttons: p.v.map(value => ({ value })) });
const still: Touch = { steer: 0, gas: false, brake: false, boost: false, active: false, auto: false };

describe('which pad is in hand', () => {
  it('is the one last used, and a stick that drifts uses nothing', () => {
    const pads = createPads();
    const [a, b] = [fake(0), fake(1)];
    const read = (): number | undefined => pads.read([plugged(a), plugged(b)]).pad?.index;
    a.axes[0] = 0.2;
    expect(read()).toBeUndefined();
    b.v[7] = 1;
    expect(read()).toBe(1);
    b.v[7] = 0;
    expect(read()).toBe(1);
    a.axes[0] = 0.25;
    expect(read()).toBe(1);
    a.axes[0] = 0.9;
    expect(read()).toBe(0);
    // Held over, it does not take it back from a button on the other.
    b.v[0] = 1;
    expect(read()).toBe(1);
    expect(read()).toBe(1);
  });

  it('is said to be lost when it goes, once, and one alone needs no choosing', () => {
    const pads = createPads();
    const a = fake(0);
    expect(pads.read([plugged(a)])).toMatchObject({ pad: { index: 0 }, lost: false });
    expect(pads.read([null])).toMatchObject({ pad: null, lost: true });
    expect(pads.read([null]).lost).toBe(false);
    a.v[9] = 1;
    const back = pads.read([null, plugged({ ...a, index: 1 })]);
    expect(back.pad?.index).toBe(1);
    expect(back.was[9] ?? 0).toBe(0);
  });

  it('is never one that is laid out some other way, which is only noticed', () => {
    const pads = createPads();
    const odd = fake(0, '');
    expect(pads.read([plugged(odd)])).toMatchObject({ pad: null, odd: false });
    odd.v[0] = 1;
    expect(pads.read([plugged(odd)])).toMatchObject({ pad: null, odd: true });
  });

  it('drives by the table, and looks back with the right stick in or pulled', () => {
    const p = { axes: [0, 0, 0, 0], buttons: new Array<number>(17).fill(0) };
    expect(glances(p)).toBe(false);
    p.buttons[PAD.behind[0]] = 1;
    expect(glances(p)).toBe(true);
    p.buttons[PAD.behind[0]] = 0;
    p.axes[3] = 0.9;
    expect(glances(p)).toBe(true);
    p.axes[3] = -0.9;
    expect(glances(p)).toBe(false);
    for (const k of PAD.gas) expect(composeInput(new Set(), { ...p, buttons: p.buttons.map((_, i) => (i === k ? 1 : 0)) }, still).throttle).toBe(1);
  });
});

const T = STRINGS.en;
const root = (): HTMLElement => document.querySelector('#gp')!;
const press = (text: string): void => {
  const b = [...root().querySelectorAll('button')].find(q => q.textContent!.includes(text));
  if (!b) throw new Error(`no ${text} in ${root().textContent}`);
  b.click();
};
const wait = (ms = 100): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);

describe('a pad in the real screens', () => {
  let pads: (Fake | null)[] = [];
  let sound = 'suspended';
  let muted = false;
  let calm = false;
  let coarse = false;
  const tap = async (k: number, i = 0): Promise<void> => {
    pads[i]!.v[k] = 1;
    await wait();
    pads[i]!.v[k] = 0;
    await wait();
  };
  const paused = (): boolean => root().textContent!.includes(T.paused);
  const shakes = (): number => pads[0]!.shook;
  const boot = async (): Promise<void> => {
    localStorage.clear();
    if (muted) localStorage.setItem('arcade-sfx-muted', '1');
    vi.resetModules();
    const { initGrandPrix } = await import('../../src/games/grandprix/game');
    initGrandPrix(root(), T);
    await wait(500);
  };
  const drive = async (): Promise<void> => {
    press(T.trial);
    await wait(200);
    root().querySelector<HTMLElement>('.gp-row .way')!.click();
    await wait(2500);
    await tap(0);
    pads[0]!.v[7] = 1;
    await wait(1500);
  };
  beforeEach(() => {
    vi.useFakeTimers();
    sound = 'suspended';
    muted = calm = coarse = false;
    backs.length = turns.length = 0;
    pads = [fake(0)];
    const node = (): unknown => new Proxy(function () {} as unknown as Record<string, unknown>, {
      get: (_, k) => (k === 'state' ? sound : k === 'currentTime' ? 0 : k === 'sampleRate' ? 8000 : k === 'then' ? undefined : k === Symbol.toPrimitive ? () => 0 : k === 'getChannelData' ? () => new Float32Array(8000) : node()),
      apply: () => node(), construct: () => node() as object, set: () => true
    });
    vi.stubGlobal('AudioContext', function () { return node(); });
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: (calm && q.includes('reduced-motion')) || (coarse && q.includes('coarse')), addEventListener() {} }));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => pads.map(p => p && { ...plugged(p), vibrationActuator: { playEffect: () => (p.shook++, Promise.resolve()) } })
    });
    Element.prototype.scrollIntoView = () => {};
    document.body.innerHTML = '<div id="gp"></div>';
  });
  afterEach(() => {
    document.dispatchEvent(new Event('astro:before-swap'));
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('pauses the race when it goes, says so, and works at once when it is back', async () => {
    await boot();
    await drive();
    expect(paused()).toBe(false);
    pads = [null];
    await wait(200);
    expect(paused()).toBe(true);
    expect(root().textContent).toContain(T.padGone);
    pads = [fake(0)];
    await wait();
    await tap(PAD.pause[0]);
    expect(paused()).toBe(false);
  });

  it('leaves the race alone when the one that goes was not being driven with', async () => {
    await boot();
    await drive();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp' }));
    pads = [null];
    await wait(200);
    expect(paused()).toBe(false);
  });

  it('follows whoever pressed last, and shakes only theirs', async () => {
    pads = [fake(0), fake(1)];
    pads[0]!.axes[0] = 0.2;
    await boot();
    press(T.trial);
    await wait(200);
    root().querySelector<HTMLElement>('.gp-row .way')!.click();
    await wait(2500);
    await tap(0, 1);
    pads[1]!.v[7] = 1;
    await wait(20000);
    expect(pads[1]!.shook).toBeGreaterThan(0);
    expect(pads[0]!.shook).toBe(0);
    expect(backs.at(-1)).toBe(false);
    pads[1]!.v[PAD.behind[0]] = 1;
    await wait(300);
    expect(backs.at(-1)).toBe(true);
    await tap(PAD.pause[0], 1);
    expect(paused()).toBe(true);
  });

  for (const why of ['effects off', 'less motion'] as const) {
    it(`does not shake with ${why}`, async () => {
      muted = why === 'effects off';
      calm = why === 'less motion';
      await boot();
      await drive();
      await wait(20000);
      expect(shakes()).toBe(0);
    });
  }

  it('asks for a click or a key on the title while there is no sound, and then no longer', async () => {
    await boot();
    expect(root().textContent).not.toContain(T.padSound);
    await tap(PAD.left[0]);
    await wait(700);
    expect(root().querySelector('.gp-title .gp-padline')?.textContent).toBe(T.padSound);
    sound = 'running';
    await wait();
    expect(root().querySelector('.gp-padline')).toBeNull();
  });

  it('asks the browser what is printed on the keys, and names them so', async () => {
    Object.defineProperty(navigator, 'keyboard', { configurable: true, value: { getLayoutMap: async () => new Map([['KeyW', 'z']]) } });
    await boot();
    press(T.how);
    expect([...root().querySelectorAll('.gp-keys dt')].map(d => d.textContent)).toContain(`\u2191 ${T.orWord} Z`);
    delete (navigator as { keyboard?: unknown }).keyboard;
  });

  it('asks for a touch and for no key where there are thumbs', async () => {
    coarse = true;
    await boot();
    await tap(PAD.left[0]);
    await wait(700);
    expect(root().querySelector('.gp-title .gp-padline')?.textContent).toBe(T.padSoundTap);
  });

  it('says that it does not know a pad that is laid out some other way, and does nothing with it', async () => {
    pads = [fake(0, '')];
    await boot();
    const before = root().innerHTML;
    pads[0]!.v[PAD.pause[0]] = pads[0]!.v[0] = pads[0]!.v[13] = 1;
    await wait(300);
    expect(root().querySelector('.gp-title .gp-padline')?.textContent).toBe(T.padStrange);
    root().querySelector('.gp-padline')!.remove();
    pads[0]!.v.fill(0);
    await wait(300);
    expect(root().innerHTML.replace(/<p class="gp-note gp-padline".*?<\/p>/, '')).toBe(before);
  });

  it('stops saying so once that pad is unplugged', async () => {
    pads = [fake(0, '')];
    await boot();
    pads[0]!.v[0] = 1;
    await wait(300);
    expect(root().querySelector('.gp-padline')).not.toBeNull();
    pads = [null];
    await wait(300);
    expect(root().querySelector('.gp-padline')).toBeNull();
  });

  it('lists every button in how to drive for whoever holds one', async () => {
    await boot();
    await tap(PAD.left[0]);
    press(T.how);
    const list = root().querySelector('.gp-lead .gp-keys')!.textContent!;
    for (const q of [T.kSteer, T.kGas, T.kBrake, T.kBoost, T.kPit, T.kGears, T.kView, T.kBehind, T.kReset, T.kPause]) expect(list).toContain(q);
    for (const keys of Object.values(PAD)) for (const k of keys) expect(list).toContain(PAD_NAMES[k]);
  });

  it('changes the lens of a photograph with the shoulders', async () => {
    await boot();
    await drive();
    pads[0]!.v[7] = 0;
    await tap(PAD.pause[0]);
    press(T.photo);
    await wait(200);
    const lens = (): number => Number(root().querySelector<HTMLInputElement>('input[type=range]')!.value);
    const was = lens();
    await tap(5);
    expect(lens()).toBe(was + 5);
    await tap(4);
    await tap(4);
    expect(lens()).toBe(was - 5);
  });

  it('turns the car on show with the right stick', async () => {
    calm = true;
    await boot();
    press(T.single);
    await wait(200);
    root().querySelector<HTMLElement>('.gp-mycar')!.click();
    await wait(1500);
    const was = turns.at(-1)!;
    await wait(500);
    expect(turns.at(-1)).toBeCloseTo(was, 5);
    pads[0]!.axes[2] = 1;
    await wait(500);
    pads[0]!.axes[2] = 0;
    expect(Math.abs(turns.at(-1)! - was)).toBeGreaterThan(0.2);
  });
});
