/** @vitest-environment jsdom */
/** The menus by keyboard, pad and screen reader: where one stands, what is said of it, and what the picture does for whoever wants less motion. The drawing is stood in for. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHud } from '../../src/games/grandprix/hud';
import { createSession } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { STRINGS } from '../../src/games/grandprix/strings';
import { buildTrack } from '../../src/games/grandprix/track';
import { createTrail } from '../../src/games/grandprix/trail';

interface Drawn { flash: number; rush: number; blur: number }
const drawn: Drawn[] = [];
const rigs: { calm?: boolean }[] = [];
vi.mock('../../src/games/grandprix/gl/assets', () => ({ loadAssets: async () => ({}) }));
vi.mock('../../src/games/grandprix/gl/stage', () => ({
  createStage: () => {
    const nothing = (): void => {};
    const rig: Record<string, unknown> = { view: 'chase', salute: () => false, forget: nothing, kick: nothing, tv: () => false, intro: () => false, still: nothing, follow: nothing, camera: { position: { x: 0, y: 3, z: 0 }, fov: 50, aspect: 1.6 } };
    rigs.push(rig);
    const s = {
      busy: false, lost: false, least: 0, thrift: { mirror: 1, hud: 1, sight: 1 }, work: 0, strain: 0, fleet: null as unknown, world: null as unknown, fx: { spark: nothing, burst: nothing }, rig,
      load: async () => {
        s.world = { lights: nothing };
        s.fleet = { ghost: nothing, views: Array.from({ length: 16 }, () => ({ ride: [0], root: {} })) };
      },
      recast: async () => {}, resize: nothing, frame: (_c: unknown, _p: unknown, _dt: number, o: Drawn) => void drawn.push({ flash: o.flash, rush: o.rush, blur: o.blur }), strike: nothing, leave: nothing, cut: nothing, film: nothing, dispose: nothing,
      studio: () => ({ hang: nothing, dress: async () => true, draw: nothing, dispose: nothing })
    };
    return s;
  }
}));

const T = STRINGS.en;
const root = (): HTMLElement => document.querySelector('#gp')!;
const screen = (): HTMLElement => root().querySelector('.gp-screen')!;
const wait = (ms = 100): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
const button = (text: string): HTMLButtonElement => {
  const b = [...screen().querySelectorAll('button')].find(q => q.textContent!.includes(text));
  if (!b) throw new Error(`no ${text} in ${root().textContent}`);
  return b;
};
const focused = (): string => (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '');
const key = (code: string, from: EventTarget = document.activeElement ?? window): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true });
  from.dispatchEvent(e);
  return e;
};
/** As a keyboard does it: on the button, and then Enter, which the browser makes a click. */
const press = (text: string): void => {
  const b = button(text);
  b.focus();
  b.click();
};

let calm = false;
let pads: { buttons: number[] }[] = [];
const boot = async (keep = false): Promise<void> => {
  if (!keep) localStorage.clear();
  vi.resetModules();
  const { initGrandPrix } = await import('../../src/games/grandprix/game');
  initGrandPrix(root(), T);
  await wait(500);
};
beforeEach(() => {
  vi.useFakeTimers();
  calm = false;
  pads = [];
  drawn.length = rigs.length = 0;
  const node = (): unknown => new Proxy(function () {} as unknown as Record<string, unknown>, {
    get: (_, k) => (k === 'state' ? 'running' : k === 'currentTime' ? 0 : k === 'sampleRate' ? 8000 : k === 'then' ? undefined : k === Symbol.toPrimitive ? () => 0 : k === 'getChannelData' ? () => new Float32Array(8000) : node()),
    apply: () => node(), construct: () => node() as object, set: () => true
  });
  vi.stubGlobal('AudioContext', function () { return node(); });
  vi.stubGlobal('fetch', () => new Promise(() => {}));
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('matchMedia', (q: string) => ({ get matches() { return calm && q.includes('reduced-motion'); }, addEventListener() {} }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({ getExtension: () => null })) as never);
  Object.defineProperty(navigator, 'getGamepads', {
    configurable: true,
    value: () => pads.map(p => ({ index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: p.buttons.map(value => ({ value })) }))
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

describe('the way back', () => {
  it('ends on the button one set out from, and the way on begins at the red one', async () => {
    await boot();
    expect(focused()).toContain(T.newSeason);
    for (const from of [T.options, T.how, T.single]) {
      press(from);
      await wait();
      key('Escape');
      await wait();
      expect(focused(), from).toContain(from);
    }
    // Forward again, and it is the screen's own first once more, not where it was left.
    press(T.options);
    await wait();
    const first = focused();
    screen().querySelector<HTMLButtonElement>('.gp-flag')!.click();
    key('Escape');
    await wait();
    press(T.options);
    await wait();
    expect(focused()).toBe(first);
  });

  it('comes back from the cars to the car, and from a screen within a screen one step at a time', async () => {
    await boot();
    press(T.single);
    await wait();
    const car = screen().querySelector<HTMLButtonElement>('.gp-mycar')!;
    car.focus();
    car.click();
    await wait(500);
    key('Escape');
    await wait();
    expect(document.activeElement).toBe(screen().querySelector('.gp-mycar'));
    key('Escape');
    await wait();
    expect(focused()).toContain(T.single);
    press(T.options);
    await wait();
    const who = screen().querySelector<HTMLButtonElement>('.gp-who')!;
    who.focus();
    who.click();
    await wait();
    key('Escape');
    await wait();
    expect(document.activeElement).toBe(screen().querySelector('.gp-who'));
    key('Escape');
    await wait();
    expect(focused()).toContain(T.options);
  });

  it('is the same button when its words have changed, as the one with a new name on it', async () => {
    await boot();
    press(T.options);
    await wait();
    const who = screen().querySelector<HTMLButtonElement>('.gp-who')!;
    who.focus();
    who.click();
    await wait();
    const field = screen().querySelector('input')!;
    field.value = 'Pep';
    field.dispatchEvent(new Event('input'));
    key('Escape');
    await wait();
    expect(screen().querySelector('.gp-who')!.getAttribute('aria-label')).toContain('Pep');
    expect(document.activeElement).toBe(screen().querySelector('.gp-who'));
  });

  it('is found for a mouse that gives no button the keyboard, as one that presses and then reaches for the keys', async () => {
    await boot();
    button(T.how).click();
    await wait();
    key('Escape');
    await wait();
    expect(focused()).toContain(T.how);
  });

  it('keeps the keyboard where it was when a screen is drawn again in place', async () => {
    await boot();
    press(T.newSeason);
    await wait();
    const qualify = button(T.qualify);
    qualify.focus();
    window.dispatchEvent(new StorageEvent('storage', { key: 'arcade-gp-career' }));
    await wait();
    expect(button(T.qualify)).not.toBe(qualify);
    expect(document.activeElement).toBe(button(T.qualify));
  });

  it('forgets a screen that nobody asked for, and one that was left behind a drive', () => {
    const go = createTrail();
    const make = (title: string, cls = ''): HTMLElement => {
      const el = document.createElement('section');
      el.className = cls;
      el.innerHTML = `<h2>${title}</h2><button class="a">one</button><button class="b">two</button>`;
      document.body.append(el);
      return el;
    };
    const [home, there] = [make('Home'), make('There')];
    const two = home.querySelector('.b')!;
    go(null, null, home, false);
    go(home, two, there, false);
    const back = make('Home');
    expect(go(there, null, back, false)()).toBe(back.querySelector('.b'));
    go(back, back.querySelector('.b'), there, false);
    expect(go(there, null, make('Home'), true)()).toBeNull();
    const again = make('Home');
    go(null, null, again, false);
    go(again, again.querySelector('.b'), make('Wait', 'gp-load'), false);
    expect(go(null, null, make('Home'), false)()).toBeNull();
  });
});

describe('where a screen puts the keyboard', () => {
  it('opens the options on a setting, and on the way back to the race from its pause menu', async () => {
    await boot();
    press(T.options);
    await wait();
    expect(document.activeElement!.closest('.gp-group')).not.toBeNull();
    expect(document.activeElement!.getAttribute('aria-pressed')).toBe('true');
    key('Escape');
    await wait();
    await drive();
    key('Escape');
    await wait();
    press(T.options);
    await wait();
    expect(focused()).toContain(T.resume);
    key('Escape');
    await wait();
    // Back in the pause menu, on the button that led out of it.
    expect(focused()).toContain(T.options);
  });

  it('walks past what lies in a fold that is shut, which takes no focus in a browser', async () => {
    // jsdom lays nothing out, so the three that matter are given a place: one under another, the shut one between.
    vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const more = this.closest('.gp-more');
      const top = !more ? (this.getAttribute('aria-pressed') === 'true' && this.textContent === T.chase ? 0 : -999) : this.tagName === 'SUMMARY' ? 100 : 50;
      return { left: 0, top, width: 40, height: 20 } as DOMRect;
    });
    await boot();
    press(T.options);
    await wait();
    button(T.chase).focus();
    key('ArrowDown');
    expect(document.activeElement!.tagName).toBe('SUMMARY');
  });

  it('is on the name for who is driving, with the flag that is chosen brought into sight, and P is a letter there', async () => {
    const seen: Element[] = [];
    Element.prototype.scrollIntoView = function (this: Element) { seen.push(this); };
    await boot();
    press(T.options);
    await wait();
    screen().querySelector<HTMLButtonElement>('.gp-who')!.click();
    await wait();
    const field = screen().querySelector('input')!;
    expect(document.activeElement).toBe(field);
    expect(seen).toContain(screen().querySelector('.gp-nation[aria-pressed="true"]'));
    expect(key('KeyP').defaultPrevented).toBe(false);
    expect(screen().querySelector('input')).toBe(field);
  });

  it('is on the flag for a pad, which has nothing to type with, and a pad finds its way back as a keyboard does', async () => {
    pads = [{ buttons: new Array<number>(17).fill(0) }];
    const tap = async (k: number): Promise<void> => {
      pads[0].buttons[k] = 1;
      await wait();
      pads[0].buttons[k] = 0;
      await wait();
    };
    await boot();
    await tap(16);
    (button(T.options)).focus();
    await tap(0);
    expect(document.activeElement!.closest('.gp-group')).not.toBeNull();
    screen().querySelector<HTMLButtonElement>('.gp-who')!.focus();
    await tap(0);
    expect(document.activeElement).toBe(screen().querySelector('.gp-nation[aria-pressed="true"]'));
    await tap(1);
    expect(document.activeElement).toBe(screen().querySelector('.gp-who'));
    await tap(1);
    expect(screen().classList.contains('gp-title')).toBe(true);
    expect(focused()).toContain(T.options);
  });
});

/** Time attack, off the line and at speed. */
async function drive(): Promise<void> {
  press(T.trial);
  await wait(200);
  screen().querySelector<HTMLElement>('.gp-row .way')!.click();
  await wait(2500);
  key('Enter', window);
  await wait(1500);
}

describe('what a screen reader is told', () => {
  it('has every screen as a named thing with a heading, and those that ask or tell as dialogues', async () => {
    await boot();
    const named = (role: string, name: string): void => {
      expect(screen().getAttribute('role'), name).toBe(role);
      expect(screen().getAttribute('aria-label'), name).toContain(name);
      expect(screen().querySelector('h1, h2'), name).not.toBeNull();
      expect(screen().contains(document.activeElement), name).toBe(true);
    };
    named('group', 'Super Paddock');
    for (const [from, name] of [[T.options, T.options], [T.how, T.how], [T.single, T.single]]) {
      press(from);
      await wait();
      named('group', name);
      key('Escape');
      await wait();
    }
    press(T.newSeason);
    await wait();
    named('group', T.round.split('{')[0]);
    key('Escape');
    await wait();
    await drive();
    key('Escape');
    await wait();
    named('dialog', T.paused);
    const screens = await import('../../src/games/grandprix/screens');
    const go = (): void => {};
    for (const el of [screens.ask('Really?', 'Yes', 'No', go, go), screens.moved(T, go), screens.lost(T, go, go), screens.unfetched(T, go)]) {
      expect(el.getAttribute('role')).toBe('alertdialog');
      expect(el.querySelector('[role]')).toBeNull();
    }
    for (const el of [screens.homeCard(T, 'keys'), screens.photo(T, 50, [20, 80], { lens: go, save: go, back: go }).el]) expect(el.querySelector('h2')!.textContent).toBeTruthy();
    for (const el of root().querySelectorAll('canvas')) expect(el.getAttribute('aria-hidden')).toBe('true');
  });

  it('is told a line once, politely, however often it is looked at', () => {
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1 });
    const hud = createHud(STRINGS.en);
    hud.bind(s, null);
    s.phase = 'live';
    const line = hud.el.querySelector('.gp-say')!;
    expect(line.getAttribute('role')).toBe('status');
    hud.update(s, 10);
    hud.tell('news', 'Final lap');
    hud.update(s, 10.01);
    expect(line.textContent).toBe('Final lap');
    const said = line.firstElementChild;
    for (let k = 1; k < 30; k++) hud.update(s, 10.01 + k / 60);
    expect(line.firstElementChild).toBe(said);
    expect([...hud.el.querySelectorAll('[role=status], [aria-live]')].map(e => e.className)).toEqual(['gp-say', 'gp-shout']);
  });

  it('tells the dots on the map apart by their shapes', () => {
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1 });
    const rival = s.cars.findIndex((_, k) => k !== s.player);
    const hud = createHud(STRINGS.en);
    hud.bind(s, s.cars[rival].entry.driver.id);
    const map = hud.el.querySelector('.gp-mini svg')!;
    const dots = [...map.children].slice(2);
    expect(dots).toHaveLength(s.cars.length);
    const [mine, foe, rest] = [dots.at(-1)!, dots.at(-2)!, dots.slice(0, -2)];
    expect(mine.querySelectorAll('circle[fill=none]').length).toBeGreaterThan(0);
    expect(foe.tagName).toBe('path');
    for (const d of rest) expect([d.tagName, d.children.length]).toEqual(['circle', 0]);
    expect(map.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('whoever has asked for less motion', () => {
  it('has no rush, no flash and little blur in the race, from the moment they ask, and it all comes back', async () => {
    await boot();
    await drive();
    key('ArrowUp', window);
    await wait(8000);
    const was = drawn.at(-1)!;
    expect(was.rush).toBeGreaterThan(0.1);
    expect(was.blur).toBe(1);
    expect(rigs.at(-1)!.calm).toBe(false);
    calm = true;
    await wait(200);
    expect(drawn.at(-1)).toEqual({ flash: 0, rush: 0, blur: 0.25 });
    expect(rigs.at(-1)!.calm).toBe(true);
    calm = false;
    await wait(200);
    expect(drawn.at(-1)!.blur).toBe(1);
    expect(rigs.at(-1)!.calm).toBe(false);
  });
});
