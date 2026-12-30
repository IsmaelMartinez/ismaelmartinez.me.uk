/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initHotfixGame } from '../../src/games/hotfix';
import { createControls, releasePointerFocus } from '../../src/games/hotfix/input';
import { CITY, type Point } from '../../src/games/hotfix/map';
import { drawHud, drawPrompt, drawStick, textScale, type Hud } from '../../src/games/hotfix/render';
import { createRun, type RunState } from '../../src/games/hotfix/run';
import { createFrameDriver, hsPanelHtml, installCanvasContext, installJsdomShims, installLocalStorage, mountHtml, stubContext } from './dom-helpers';

vi.mock('../../src/games/engine/globalScores', async () => (await import('./dom-helpers')).mockGlobalScores());

/** The keyboard half of the controls, on a page that also has buttons and a text field. */
describe('HOTFIX keyboard, beside the page it lives on', () => {
  const cleanup: (() => void)[] = [];
  afterEach(() => {
    cleanup.splice(0).forEach(fn => fn());
    document.body.innerHTML = '';
  });

  function page() {
    document.body.innerHTML = '<button id="pause">p</button><button id="door">d</button><button id="fire">f</button><input id="initials"><canvas id="c"></canvas>';
    const canvas = document.getElementById('c') as HTMLCanvasElement;
    const controls = createControls(
      canvas,
      () => ({ x: 0, y: 0 }),
      (target, type, handler) => {
        target.addEventListener(type, handler as EventListener);
        cleanup.push(() => target.removeEventListener(type, handler as EventListener));
      },
      () => true,
      { action: document.getElementById('door'), handbrake: document.getElementById('fire') }
    );
    const press = (el: Element, key: string) => {
      const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      el.dispatchEvent(e);
      return e.defaultPrevented;
    };
    return { controls, press, pause: document.getElementById('pause')!, initials: document.getElementById('initials')! };
  }

  it('takes its keys from the page while a shift is on', () => {
    const { controls, press } = page();
    expect(press(document.body, ' ')).toBe(true);
    expect(controls.read().fire).toBe(true);
  });

  it('leaves Enter and Space to a button that has the focus, and still drives with the arrows', () => {
    const { controls, press, pause } = page();
    expect(press(pause, 'Enter')).toBe(false);
    expect(press(pause, ' ')).toBe(false);
    expect(controls.read()).toMatchObject({ action: false, fire: false });
    expect(press(pause, 'ArrowUp')).toBe(true);
    expect(controls.read().moveY).toBe(-1);
  });

  it('answers a touch button pressed from the keyboard or by a screen reader, once per press', () => {
    const { controls } = page();
    const click = (id: string, detail: number) =>
      document.getElementById(id)!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
    click('door', 0);
    expect(controls.read().action).toBe(true);
    expect(controls.read().action).toBe(false);
    click('fire', 0);
    expect(controls.read().fire).toBe(true);
    expect(controls.read().fire).toBe(false);
    // The click that trails a tap is not a second press: the pointer events have already had it.
    click('door', 1);
    expect(controls.read().action).toBe(false);
  });

  it('leaves every key to a text field', () => {
    const { controls, press, initials } = page();
    expect(press(initials, 'w')).toBe(false);
    expect(controls.read().moveY).toBe(0);
  });

  it('lets go of a button clicked with the mouse, so Space fires again, but not one pressed from the keyboard', () => {
    const { pause } = page();
    releasePointerFocus(document.body);
    pause.focus();
    pause.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(document.activeElement).toBe(pause);
    pause.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(document.activeElement).not.toBe(pause);
  });
});

/** A context that keeps where its words, boxes and circles land on the canvas, transform and all. */
function recorder() {
  let m = { x: 0, y: 0, s: 1 };
  const stack: (typeof m)[] = [];
  const words: { text: string; x: number; y: number; size: number }[] = [];
  const circles: Point[] = [];
  const ctx = Object.assign(stubContext(), {
    save: () => void stack.push({ ...m }),
    restore: () => void (m = stack.pop()!),
    translate: (x: number, y: number) => void (m = { ...m, x: m.x + x * m.s, y: m.y + y * m.s }),
    scale: (k: number) => void (m = { ...m, s: m.s * k }),
    measureText: (text: string) => ({ width: text.length * 6 }),
    arc: (x: number, y: number) => void circles.push({ x: m.x + x * m.s, y: m.y + y * m.s }),
    fillText: (text: string, x: number, y: number) =>
      void words.push({ text, x: m.x + x * m.s, y: m.y + y * m.s, size: m.s * Number(/(\d+)px/.exec(ctx.font)![1]) })
  });
  return { ctx, words, circles };
}

describe('HOTFIX words in the picture', () => {
  const hud: Hud = { job: 'A long call out', banner: '', bannerLeft: 0, bannerColor: '', paused: '', signal: '', bash: '' };
  const draw = (scale: number) => {
    const run = createRun(1);
    run.job = { def: { time: 90 }, timeLeft: 60 } as RunState['job'];
    const { ctx, words } = recorder();
    drawHud(ctx, run, hud, 0, 0, scale);
    return words;
  };

  it('grows them on a phone and nowhere else', () => {
    expect([1200, 756, 560].map(textScale)).toEqual([1, 1, 1]);
    expect(textScale(338)).toBe(1.6);
    expect(textScale(0)).toBe(1);
  });

  it('keeps the job in the middle on a desktop, and under the health on a phone, clear of the map', () => {
    const [desk] = draw(1);
    expect(desk).toMatchObject({ x: 320, y: 18, size: 12 });
    const phone = draw(1.6);
    const job = phone.find(w => w.text.startsWith('A long'))!;
    const health = phone.find(w => w.text === '❤')!;
    expect(job.size).toBeCloseTo(19.2);
    expect(job.y).toBeGreaterThan(health.y + 20);
    expect(job.x).toBeLessThan(250);
  });

  it('keeps a prompt inside the town on show', () => {
    const { ctx, words } = recorder();
    drawPrompt(ctx, 'Enter: get in', 2, 3, 1.6, { x0: 0, y0: 0, x1: 400, y1: 300 });
    expect(words[0].x).toBeGreaterThan(70);
    expect(words[0].y).toBeGreaterThan(8);
  });

  it('draws the stick inside the picture when the thumb is beside it', () => {
    const { ctx, circles } = recorder();
    drawStick(ctx, { x: 200, y: 520 }, { x: 220, y: 520 });
    expect(circles[0]).toEqual({ x: 200, y: 364 });
    expect(circles[1]).toEqual({ x: 220, y: 364 });
  });
});

/** The page's own elements, as src/pages/[lang]/fun/hotfix.astro has them. */
const JOBS_TEXT = Object.fromEntries(['x'].map(id => [id, { title: '', brief: '' }]));
const PAGE = `<div id="hotfix-root" data-t-jobs='${JSON.stringify(JOBS_TEXT)}' data-t-places='{"lighthouse":"el Faro","docks":"els Molls","basilica":"la Basílica"}'
  data-t-ui='{"objPhone":"RINGING","objWait":"QUIET","objGoto":"Ve a {place}"}'>
  <span id="cash"></span><span id="mult"></span><span id="clock"></span><span id="heat"></span><span id="record"></span>
  <p id="objective"></p>
  <div class="game-area"><canvas id="game-canvas"></canvas><div id="toast-area"></div>
    <div id="start-overlay" class="game-overlay"><button id="start-btn"></button></div>
    <div id="over-overlay" class="game-overlay" style="display: none"><span id="final-score"></span><span id="final-jobs"></span><span id="final-bugs"></span>
      ${hsPanelHtml('hotfix')}<button id="again-btn" class="btn-primary btn-large"></button></div></div>
  <button id="pause-btn"></button><p id="hotfix-hint">the page's hint</p></div>`;

describe('HOTFIX on its page', () => {
  const frames = createFrameDriver();
  let restore: () => void;
  const scale = vi.fn();
  /** Tells the game that its picture has changed size. */
  let resized: () => void;
  const run = () => (window as unknown as { hotfixDev: { getRun(): RunState } }).hotfixDev.getRun();
  const text = (id: string) => document.getElementById(id)!.textContent;
  const touch = (type: string, x: number, y: number, on: Element = document.querySelector('.game-area')!) =>
    on.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 7, pointerType: 'touch', bubbles: true, cancelable: true }));

  beforeEach(() => {
    installLocalStorage();
    installJsdomShims();
    restore = installCanvasContext();
    // One context for all, so that what is drawn can be looked at.
    const ctx = Object.assign(stubContext(), { scale });
    HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
    scale.mockClear();
    frames.install();
    window.location.hash = '#dev';
    HTMLElement.prototype.setPointerCapture = () => {};
    const watchers: (() => void)[] = [];
    resized = () => watchers.forEach(seen => seen());
    vi.stubGlobal('ResizeObserver', class {
      constructor(seen: () => void) {
        watchers.push(seen);
      }
      observe() {}
      disconnect() {}
    });
    // Every job answers with the same words here; which job rings is the seed's.
    const jobs = new Proxy({}, { get: () => ({ title: 'JOB', brief: 'the brief' }) });
    const parse = JSON.parse;
    vi.spyOn(JSON, 'parse').mockImplementation((raw, ...rest) => (raw === JSON.stringify(JOBS_TEXT) ? jobs : parse(raw, ...rest)));
    mountHtml(PAGE, { canvasSize: [640, 400] });
    initHotfixGame();
    frames.syncClock();
    document.getElementById('start-btn')!.click();
  });
  afterEach(() => {
    document.dispatchEvent(new Event('astro:before-swap'));
    window.location.hash = '';
    restore();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  /** Walks into a ringing box, so that a job is on. */
  function answer(): void {
    const phone = CITY.phones[0];
    Object.assign(run().player, { x: phone.x, y: phone.y });
    frames.step();
    expect(run().job).toBeTruthy();
  }
  /** Leaves the job with one errand, already done where the player stands. */
  function finish(): void {
    const job = run().job!;
    job.def = { ...job.def, stages: [{ type: 'squash', place: 'mercat', count: 0 }] } as unknown as typeof job.def;
    job.stage = 0;
    job.count = 0;
    frames.step();
    expect(run().jobsDone).toBe(1);
  }

  it('takes the brief away when the job is done, and says the line is quiet until the next call', () => {
    expect(text('objective')).toBe('RINGING');
    answer();
    expect(text('hotfix-hint')).toContain('the brief');
    finish();
    expect(text('hotfix-hint')).toBe("the page's hint");
    expect(text('objective')).toBe('QUIET');
    // Off the box, or the next call is answered the moment it rings.
    run().player.x += 200;
    frames.advance(3);
    expect(text('objective')).toBe('RINGING');
  });

  it('takes the brief away when the job is lost and when the shift is over', () => {
    answer();
    run().job!.timeLeft = 0;
    frames.step();
    expect(text('hotfix-hint')).toBe("the page's hint");
    frames.advance(3);
    answer();
    run().clock = 0.01;
    frames.step();
    expect(document.getElementById('over-overlay')!.style.display).toBe('flex');
    expect(text('hotfix-hint')).toBe("the page's hint");
  });

  it('runs the article of a place together with the word before it', () => {
    answer();
    const job = run().job!;
    const sentTo = (place: string) => {
      job.def = { ...job.def, stages: [{ type: 'goto', place }] } as unknown as typeof job.def;
      job.stage = 0;
      frames.step();
      return text('objective');
    };
    expect(sentTo('lighthouse')).toBe('Ve al Faro');
    expect(sentTo('docks')).toBe('Ve als Molls');
    expect(sentTo('basilica')).toBe('Ve a la Basílica');
  });

  it('lights the clock and the bonus when a job adds to them', () => {
    const lit = (id: string) => document.getElementById(id)!.classList.contains('gained');
    answer();
    expect(lit('clock')).toBe(false);
    finish();
    expect(lit('clock')).toBe(true);
    expect(lit('mult')).toBe(true);
  });

  it('is steered from the bands beside the picture, but not through a card or a button', () => {
    const { x } = run().player;
    touch('pointerdown', 300, 700, document.getElementById('over-overlay')!);
    touch('pointermove', 360, 700);
    frames.step(2);
    expect(run().player.x).toBe(x);
    touch('pointerdown', 300, 700);
    touch('pointermove', 360, 700);
    frames.step(2);
    expect(run().player.x).toBeGreaterThan(x);
  });

  it('sizes its words to the picture again when that alone changes, as when a card goes', () => {
    answer();
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    Object.defineProperty(canvas, 'clientWidth', { value: 350, configurable: true });
    frames.step();
    expect(scale).not.toHaveBeenCalledWith(1.6, 1.6);
    resized();
    frames.step();
    expect(scale).toHaveBeenCalledWith(1.6, 1.6);
  });

  it('starts the next shift on Enter without also getting into a car', () => {
    run().clock = 0.01;
    frames.step();
    const over = document.getElementById('over-overlay')!;
    const again = document.getElementById('again-btn')!;
    over.getClientRects = again.getClientRects = () => ({ length: over.style.display === 'none' ? 0 : 1 }) as DOMRectList;
    over.getBoundingClientRect = () => ({ top: 0, bottom: 300, height: 300 }) as DOMRect;
    const last = run();
    const enter = (repeat: boolean) =>
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat, bubbles: true, cancelable: true }));
    enter(false);
    expect(run()).not.toBe(last);
    const mine = run().cars[0];
    const beside = () => Object.assign(run().player, { x: mine.x, y: mine.y + 16 });
    beside();
    frames.step(1, 20);
    expect(run().player.car).toBeNull();
    // Held on after the card has gone.
    enter(true);
    beside();
    frames.step(1, 20);
    expect(run().player.car).toBeNull();
    enter(false);
    beside();
    frames.step(1, 20);
    expect(run().player.car).toBe(mine);
  });

  it('goes on after a pause with a tap on a band', () => {
    document.getElementById('pause-btn')!.click();
    const { clock } = run();
    frames.step(2);
    expect(run().clock).toBe(clock);
    touch('pointerdown', 300, 700);
    frames.step(2);
    expect(run().clock).toBeLessThan(clock);
  });
});
