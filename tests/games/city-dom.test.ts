/** @vitest-environment jsdom */
/**
 * Microcity's terminal path, driven through the real page wiring.
 *
 * The defect these tests pin (issue #257): bankruptcy used to be the only way
 * out of a run, so `board.show()` — and with it every submission — was reached
 * exclusively by cities that had failed. A player whose city thrived could
 * never post a score and never even see the leaderboard, which lives inside
 * the game-over overlay. Measured over 25 audit runs, the survivors were
 * precisely the high scorers and none of them submitted anything.
 *
 * So the assertions below are about a *surviving* city reaching submission:
 * the treasury stays positive throughout, and the run still charts. Asserting
 * only that a retire button exists would not have caught it.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { initCityGame } from '../../src/games/city';
import { fetchGlobal, submitGlobal } from '../../src/games/engine/globalScores';
import { doneKey } from '../../src/games/engine/progress';
import { CITY_W, CITY_H } from '../../src/games/city/tiles';
import {
  createFrameDriver,
  hsPanelHtml,
  installCanvasContext,
  installJsdomShims,
  installLocalStorage,
  mountHtml,
  pressKey,
  stubContext
} from './dom-helpers';

vi.mock('../../src/games/engine/globalScores', async () =>
  (await import('./dom-helpers')).mockGlobalScores()
);

/**
 * Mocked so the music suite at the end of this file can observe the score's
 * start, stop, pause, layers and stingers without a real AudioContext.
 * Harmless to every other test in this file: none of them assert on sound.
 *
 * Built inside `vi.hoisted` because the mock factory below runs when
 * `initCityGame`'s own import of the engine's audio module is resolved,
 * which happens before this file's own bindings exist (see
 * `tests/api/scores.test.ts`'s `blob` for the same reasoning).
 */
const mockAudio = vi.hoisted(() => ({
  start: vi.fn(),
  stop: vi.fn(),
  toggleMusicMute: vi.fn(() => false),
  isMusicMuted: vi.fn(() => false),
  setMusicMuted: vi.fn(),
  toggleSfxMute: vi.fn(() => false),
  isSfxMuted: vi.fn(() => false),
  setSfxMuted: vi.fn(),
  playSfx: vi.fn<(name: string) => void>(),
  setTempo: vi.fn(),
  section: vi.fn(() => null),
  setLayer: vi.fn(),
  setSection: vi.fn(() => true),
  setScene: vi.fn<(name: string | null) => boolean>(() => true),
  setDanger: vi.fn(),
  playStinger: vi.fn<(name: string) => boolean>(() => true),
  playEnding: vi.fn<(name: string) => boolean>(() => true),
  setPaused: vi.fn(),
  dispose: vi.fn()
}));

vi.mock('../../src/games/engine/audio', async importOriginal => {
  const actual = await importOriginal<typeof import('../../src/games/engine/audio')>();
  return { ...actual, createGameAudio: vi.fn(() => mockAudio) };
});

// Mirrors the projection constants in src/games/city/game.ts, which are
// module-private. Tile picking below goes through the engine's own isoProject
// rather than re-deriving the isometric maths.
const HALF_W = 20;
const HALF_H = 10;
const ORIGIN_X = CITY_H * HALF_W;
const ORIGIN_Y = 60;
const CANVAS_W = (CITY_W + CITY_H) * HALF_W;
const CANVAS_H = (CITY_W + CITY_H) * HALF_H + ORIGIN_Y + 10;

/**
 * The runtime skeleton of src/pages/[lang]/fun/city.astro — every element the
 * game module looks up, plus one focusable node *outside* `#city-root` standing
 * in for the site chrome the layout wraps the game in. The overlay covers the
 * canvas and nothing else, so that link is somewhere a player can genuinely put
 * focus while the prompt is open. A static fixture, parsed rather than assigned,
 * so no live node ever renders it.
 */
const PAGE_HTML = `
  <a id="site-nav-link" href="/en/">Home</a>
  <div id="city-root"
       data-t-retired="City Retired"
       data-t-retired-desc="You called time on a solvent city."
       data-t-obj-pop="{n} residents"
       data-t-low-funds="Low funds! The next monthly bill would empty the treasury."
       data-t-in-the-red="In the red! Balance the books this month or the city goes bankrupt.">
    <span id="money">£2500</span>
    <span id="balance"></span>
    <span id="population">0</span>
    <span id="jobs">0</span>
    <span id="month">1</span>
    <span id="record">0</span>
    <span id="objective"></span>
    <div id="canvas-scroll"><canvas id="game-canvas"></canvas></div>
    <div id="toast-area"></div>
    <div id="start-overlay"><button id="start-btn">Found</button></div>
    <div id="over-overlay" style="display: none;">
      <span id="over-icon">💸</span>
      <h2 id="over-title" tabindex="-1">Bankrupt!</h2>
      <p id="over-desc">The city treasury ran dry.</p>
      <p><strong id="final-months">0</strong><strong id="final-pop">0</strong></p>
      ${hsPanelHtml('city')}
      <button id="restart-btn">New City</button>
    </div>
    <div id="retire-overlay" style="display: none;" tabindex="-1"
         role="alertdialog"
         aria-labelledby="retire-confirm-title" aria-describedby="retire-confirm-desc">
      <h2 id="retire-confirm-title">Retire this city?</h2>
      <p id="retire-confirm-desc">The run ends here.</p>
      <button type="button" id="retire-cancel">Keep building</button>
      <button type="button" id="retire-confirm">Retire city</button>
    </div>
    <div class="toolbar">
      <button class="tool-btn active" data-tool="road"></button>
      <button class="tool-btn" data-tool="res"></button>
      <button class="tool-btn" data-tool="com"></button>
      <button class="tool-btn" data-tool="ind"></button>
      <button class="tool-btn" data-tool="power"></button>
      <button class="tool-btn" data-tool="park"></button>
      <button class="tool-btn" data-tool="bulldoze"></button>
    </div>
    <div class="demand-meter">
      <div id="demand-res"></div><div id="demand-com"></div><div id="demand-ind"></div>
    </div>
    <div class="speed-controls">
      <button class="speed-btn" data-speed="0"></button>
      <button class="speed-btn active" data-speed="1"></button>
      <button class="speed-btn" data-speed="3"></button>
    </div>
    <div class="run-controls">
      <button type="button" id="retire-btn" disabled><span aria-hidden="true">🏁</span> Retire</button>
    </div>
  </div>`;

const frames = createFrameDriver();
const { advance } = frames;

/** Selects a tool from the toolbar and clicks the tile at (x, y). */
function buildAt(tool: string, x: number, y: number): void {
  document.querySelector<HTMLButtonElement>(`.tool-btn[data-tool="${tool}"]`)!.click();
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  canvas.dispatchEvent(
    new MouseEvent('click', {
      clientX: ORIGIN_X + (x - y) * HALF_W,
      clientY: ORIGIN_Y + (x + y + 1) * HALF_H,
      bubbles: true
    })
  );
}

const money = () => Number(document.getElementById('money')!.textContent!.replace(/[^\d-]/g, ''));
const finalPop = () => document.getElementById('final-pop')!.textContent;
const panel = () => document.getElementById('highscores')!;
const overlayShown = () =>
  (document.getElementById('over-overlay') as HTMLElement).style.display === 'flex';

const retireBtn = () => document.getElementById('retire-btn') as HTMLButtonElement;
const confirmBtn = () => document.getElementById('retire-confirm') as HTMLButtonElement;
const cancelBtn = () => document.getElementById('retire-cancel') as HTMLButtonElement;
const promptShown = () =>
  (document.getElementById('retire-overlay') as HTMLElement).style.display === 'flex';
const monthShown = () => document.getElementById('month')!.textContent;
const objective = () => document.getElementById('objective')!.textContent;
const toasted = (text: string) =>
  Array.from(document.querySelectorAll('#toast-area .toast')).some(t =>
    (t.textContent ?? '').includes(text)
  );

const LOW_FUNDS = 'Low funds! The next monthly bill would empty the treasury.';
const IN_THE_RED = 'In the red! Balance the books this month or the city goes bankrupt.';
// The build handler's refusal. The fixture sets no `data-t-cant-afford`, so
// this is the module's own default.
const CANT_AFFORD = 'Not enough funds!';

const navLink = () => document.getElementById('site-nav-link') as HTMLAnchorElement;

/** Sends a key the way a player's keyboard would: from inside the dialog, bubbling. */
function pressInPrompt(key: string): void {
  pressKey(document.getElementById('retire-overlay')!, key);
}

/**
 * Retires the run the only way a player can: open the prompt, then confirm.
 * Every assertion about what retiring *posts* goes through this, so if the
 * guard were ever reduced back to a single click these would still pass —
 * which is why the guard has its own tests below rather than relying on this.
 */
function retire(): void {
  retireBtn().click();
  confirmBtn().click();
}

/**
 * Founds a solvent little city: one power plant, one road, and two homes
 * beside it. Two growth ticks take both homes to level 1 (16 residents), at
 * which point residential demand hits zero and the population settles — no
 * month boundary is crossed, so the treasury is never touched again.
 *
 * Terrain generation and the simulation both draw on Math.random, so each
 * phase runs under a constant that fixes the outcome: 0.9 rolls a coastline
 * down the left four columns and no forest (leaving the build sites clear),
 * and 0.05 clears the growth roll (demand 16/70) while staying above every
 * disaster's ceiling (fire ignition caps at 0.02, and month 1 is inside the
 * disaster and event grace periods).
 */
function foundCity(): void {
  vi.spyOn(Math, 'random').mockReturnValue(0.9);
  document.getElementById('start-btn')!.click();
  vi.spyOn(Math, 'random').mockReturnValue(0.05);
  buildAt('power', 10, 7);
  buildAt('road', 10, 8);
  buildAt('res', 9, 8);
  buildAt('res', 11, 8);
  advance(3);
}

/**
 * The #266 opening, near enough: a visitor who spends on plant and parkland
 * and never builds a tax base. Three surplus power plants and five parks bill
 * £176 a month against £24 in taxes, leaving £240 in the treasury — so the
 * books warn at month 2, go into the red at month 3, and end the run at month
 * 4. That is inside the political grace period (`EVENT_GRACE_MONTHS`, 4), so
 * no random windfall can rescue the city and change the answer, and inside
 * the disaster one (8) so nothing burns down either.
 */
function overspend(): void {
  buildAt('power', 14, 7);
  buildAt('power', 16, 7);
  buildAt('power', 18, 7);
  for (let x = 14; x <= 18; x++) buildAt('park', x, 2);
}

/**
 * A city one month away from the red, built so the grace month has something
 * to bulldoze. Founded from scratch rather than through `foundCity`, because
 * this one needs a tax base big enough that shedding the surplus actually
 * rescues it: a power plant at (14, 8), a six-tile street along y=8, and six
 * homes above it, which the first growth tick takes to level 1 — 48 residents
 * (below the 50 milestone, so no grant lands mid-arithmetic) paying £72 a
 * month against £46 of upkeep.
 *
 * On top of that sit the two mistakes: two surplus power plants (£40 a month
 * each, and the city already had power) and a dozen blocks zoned on row 0 with
 * no road within reach, which is £600 spent on land that can never develop and
 * so never pays anything back. £2460 of the £2500 goes out, and month 2's
 * books charge £126 against £72 of taxes: -£14, the grace month.
 */
function overbuild(): void {
  vi.spyOn(Math, 'random').mockReturnValue(0.9);
  document.getElementById('start-btn')!.click();
  vi.spyOn(Math, 'random').mockReturnValue(0.05);
  buildAt('power', 14, 8);
  for (let x = 8; x <= 13; x++) buildAt('road', x, 8);
  for (let x = 8; x <= 13; x++) buildAt('res', x, 7);
  buildAt('power', 16, 3);
  buildAt('power', 18, 3);
  for (let x = 8; x <= 19; x++) buildAt('res', x, 0);
}

beforeEach(() => {
  installLocalStorage();
  vi.clearAllMocks();
  vi.mocked(fetchGlobal).mockResolvedValue(null);
  vi.mocked(submitGlobal).mockResolvedValue({ status: 'ok', rank: 1, table: [] });
  installJsdomShims();
  installCanvasContext();
  frames.install();
  mountHtml(PAGE_HTML, { canvasSize: [CANVAS_W, CANVAS_H] });
  initCityGame();
  // The suite only got away with a clock started at zero while this file
  // happened to be scheduled early; see `syncClock` for the trap.
  frames.syncClock();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  mockAudio.start.mockClear();
  mockAudio.stop.mockClear();
  mockAudio.setScene.mockClear();
});

/** Where a tile's middle is on the canvas, and a pointer or mouse event there. */
const spot = (x: number, y: number) => ({
  clientX: ORIGIN_X + (x - y) * HALF_W,
  clientY: ORIGIN_Y + (x + y + 1) * HALF_H,
  bubbles: true
});
const board = () => document.getElementById('game-canvas') as HTMLCanvasElement;
const pick = (tool: string) => document.querySelector<HTMLButtonElement>(`.tool-btn[data-tool="${tool}"]`)!.click();
const point = (type: string, x: number, y: number, pointerType = 'mouse', buttons = 1) =>
  board().dispatchEvent(new PointerEvent(type, { ...spot(x, y), pointerType, buttons, button: type === 'pointermove' ? -1 : 0 }));
/** A tap as a browser reports it, with the mouse events it makes up afterwards. */
function tap(x: number, y: number): void {
  point('pointerdown', x, y, 'touch');
  point('pointerup', x, y, 'touch', 0);
  for (const type of ['mousemove', 'click', 'mouseleave']) board().dispatchEvent(new MouseEvent(type, spot(x, y)));
  advance(0.25);
}
/** Presses the mouse at the first tile, passes over the rest and lets go at the last. */
function drag(...tiles: [number, number][]): void {
  point('pointerdown', ...tiles[0]);
  for (const tile of tiles.slice(1)) point('pointermove', ...tile);
  const last = tiles[tiles.length - 1];
  point('pointerup', ...last, 'mouse', 0);
  board().dispatchEvent(new MouseEvent('click', spot(...last)));
  advance(0.25);
}

describe('Microcity building by hand', () => {
  beforeEach(() => {
    // A coast down the four columns on the left, and no trees.
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    document.getElementById('start-btn')!.click();
  });

  it('draws a road by dragging, joined up even where the mouse skipped tiles', () => {
    drag([8, 8], [13, 8], [13, 10]);
    expect(money()).toBe(2500 - 8 * 10);
  });

  it('builds once for a click that comes with its pointer events', () => {
    drag([8, 8]);
    expect(money()).toBe(2490);
  });

  it('stops a road at the bank, unless the line began on water', () => {
    drag([6, 8], [2, 8], [6, 9]);
    expect(money()).toBe(2500 - 3 * 10);
    drag([3, 5], [2, 5]);
    expect(money()).toBe(2470 - 2 * 50);
  });

  it('starts afresh when a line leaves the map and comes back, and ends with the button', () => {
    drag([8, 8], [8, -3], [12, 10]);
    expect(money()).toBe(2490);
    point('pointerdown', 8, 11);
    point('pointermove', 9, 11, 'mouse', 0);
    point('pointermove', 10, 11);
    advance(0.25);
    expect(money()).toBe(2480);
  });

  it('keeps the dear buildings to one click', () => {
    pick('power');
    drag([8, 8], [12, 8]);
    expect(money()).toBe(2000);
  });

  it('says once that the money has run out, and ends the line there', () => {
    buildAt('power', 10, 2);
    buildAt('power', 12, 2);
    buildAt('power', 14, 2);
    buildAt('power', 16, 2);
    pick('ind');
    drag([8, 8], [20, 8]);
    expect(money()).toBe(0);
    expect(mockAudio.playSfx.mock.calls.filter(([name]) => name === 'hit')).toHaveLength(1);
    expect(toasted(CANT_AFFORD)).toBe(true);
  });

  it('takes two taps on a tile, and says so', () => {
    pick('power');
    tap(10, 8);
    expect(money()).toBe(2500);
    expect(toasted('Tap the same tile again')).toBe(true);
    tap(11, 8);
    expect(money()).toBe(2500);
    tap(11, 8);
    expect(money()).toBe(2000);
  });

  it('does not pile the same notice up when one tile after another is tapped', () => {
    const notices = () => Array.from(document.querySelectorAll('#toast-area > *')).filter(t => t.textContent!.startsWith('Tap the same')).length;
    tap(10, 8);
    tap(12, 8);
    expect(notices()).toBe(1);
    // The second time it can be read is still to come.
    document.getElementById('toast-area')!.replaceChildren();
    advance(4);
    tap(14, 8);
    expect(notices()).toBe(1);
  });

  it('keeps the tapped tile marked, with its price, after the mouse events that follow a tap', () => {
    const words: string[] = [];
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = (() => {
      const c = stubContext();
      c.fillText = text => void words.push(text);
      return c;
    }) as unknown as HTMLCanvasElement['getContext'];
    mountHtml(PAGE_HTML, { canvasSize: [CANVAS_W, CANVAS_H] });
    frames.install();
    initCityGame();
    frames.syncClock();
    HTMLCanvasElement.prototype.getContext = real;
    document.getElementById('start-btn')!.click();
    pick('res');
    tap(10, 8);
    expect(words).toContain('£50');
    words.length = 0;
    pick('com');
    advance(0.25);
    expect(words).toEqual([]);
  });

  it('says why a tile will not take a tool, at the first tap or click, and is quiet where there is nothing to say', () => {
    buildAt('road', 10, 8);
    buildAt('road', 10, 8);
    buildAt('bulldoze', 12, 8);
    expect(document.querySelectorAll('.toast')).toHaveLength(0);
    buildAt('res', 10, 8);
    expect(toasted('Clear it first')).toBe(true);
    buildAt('res', 10, 8);
    expect(document.querySelectorAll('.toast')).toHaveLength(1);
    pick('power');
    tap(1, 8);
    expect(toasted('Fill it first')).toBe(true);
    expect(toasted('Tap the same')).toBe(false);
  });

  it('keeps the balance of a month under the funds', () => {
    const balance = document.getElementById('balance')!;
    expect(balance.textContent).toBe('+£0/mo');
    buildAt('power', 10, 7);
    expect(balance.textContent).toBe('−£40/mo');
    expect(balance.classList.contains('negative')).toBe(true);
  });

  it('gives the country beside the map the colour of its season', () => {
    const ground = () => document.getElementById('city-root')!.style.getPropertyValue('--city-ground');
    advance(0.25);
    const spring = ground();
    expect(spring).toBeTruthy();
    advance(9 * 20 + 1);
    expect(monthShown()).toBe('10');
    expect(ground()).not.toBe(spring);
  });
});

describe('Microcity retire control', () => {
  it('lets a solvent city end its run and reach the shared board', async () => {
    foundCity();
    expect(document.getElementById('population')!.textContent).toBe('16');
    // The whole point: this city is not failing. Bankruptcy — the only
    // terminal state before the fix — is nowhere in sight.
    expect(money()).toBeGreaterThan(0);
    expect(overlayShown()).toBe(false);

    expect(retireBtn().disabled).toBe(false);
    retire();

    expect(money()).toBeGreaterThan(0);
    expect(overlayShown()).toBe(true);
    expect(document.getElementById('over-title')!.textContent).toBe('City Retired');
    expect(finalPop()).toBe('16');
    // The leaderboard is inside this overlay, so opening it is what makes the
    // board visible to a player who was never going bankrupt.
    expect(panel().hidden).toBe(false);

    const form = document.querySelector<HTMLFormElement>('.hs-entry')!;
    expect(form.hidden).toBe(false);
    document.querySelector<HTMLInputElement>('.hs-input')!.value = 'IMR';
    form.dispatchEvent(new Event('submit', { cancelable: true }));

    expect(submitGlobal).toHaveBeenCalledWith('city', 'IMR', 16);
    expect(localStorage.getItem(doneKey('city'))).toBe('1');
  });

  it('posts the same peak population a bankruptcy would', async () => {
    foundCity();
    const retiredPop = (() => {
      retire();
      return finalPop();
    })();
    expect(submitGlobal).not.toHaveBeenCalled();
    document.querySelector<HTMLInputElement>('.hs-input')!.value = 'IMR';
    document
      .querySelector<HTMLFormElement>('.hs-entry')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    const retiredScore = vi.mocked(submitGlobal).mock.calls[0][2];

    // Same city, same population, run into the ground instead: the overspend
    // above leaves the treasury unable to cover its own upkeep, and the run
    // ends at the month-4 books, one grace month after it went into the red.
    vi.mocked(submitGlobal).mockClear();
    document.getElementById('restart-btn')!.click();
    foundCity();
    overspend();
    advance(70);

    expect(money()).toBeLessThan(0);
    expect(overlayShown()).toBe(true);
    expect(document.getElementById('over-title')!.textContent).toBe('Bankrupt!');
    document.querySelector<HTMLInputElement>('.hs-input')!.value = 'IMR';
    document
      .querySelector<HTMLFormElement>('.hs-entry')!
      .dispatchEvent(new Event('submit', { cancelable: true }));

    // Retiring is neither a discount nor a bonus: both terminal paths post
    // peakPop, so the control cannot be farmed for a score the city never had.
    expect(finalPop()).toBe(retiredPop);
    expect(vi.mocked(submitGlobal).mock.calls[0][2]).toBe(retiredScore);
  });

  it('banks nothing for a city that never grew', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    document.getElementById('start-btn')!.click();
    retire();

    expect(finalPop()).toBe('0');
    expect(document.querySelector<HTMLFormElement>('.hs-entry')!.hidden).toBe(true);
    expect(submitGlobal).not.toHaveBeenCalled();
  });

  it('does nothing before a run has started', () => {
    expect(retireBtn().disabled).toBe(true);
    retireBtn().click();

    expect(promptShown()).toBe(false);
    expect(overlayShown()).toBe(false);
    expect(panel().hidden).toBe(true);
    expect(submitGlobal).not.toHaveBeenCalled();
  });
});

/**
 * The other end of the run, and the one a first-time visitor actually met
 * (issue #266): the treasury emptying. Measured over the audit's runs, random
 * plonking went bankrupt 40 times out of 40 inside a minute and scored zero,
 * because the loss was instant and silent — the affordability guard refuses to
 * spend money you do not have, but nothing ever mentioned the money you were
 * about to owe, and the first negative balance ended the run.
 *
 * So these play the ruinous opening through to its end and assert what the
 * player is told on the way: a warning while the city can still act on it, a
 * grace month with the run still live, and only then the overlay. The pair
 * matters — the second test does the one thing the warning is for and the same
 * city is still standing at the month the first one dies.
 */
describe('Microcity solvency warnings (#266)', () => {
  it('warns, then gives one grace month, before ending the run', () => {
    foundCity();
    overspend();

    // Month 2: still solvent, but the bill just charged would take it under.
    advance(27);
    expect(monthShown()).toBe('2');
    expect(money()).toBeGreaterThanOrEqual(0);
    expect(toasted(LOW_FUNDS)).toBe(true);
    expect(overlayShown()).toBe(false);
    // The goal strip is still the goal strip while the city is in the black.
    expect(objective()).toContain('residents');

    // Month 3: overdrawn. The run does not end here — it is told, in the one
    // place on the page that says what to do next, and given the month.
    advance(20);
    expect(monthShown()).toBe('3');
    expect(money()).toBeLessThan(0);
    expect(toasted(IN_THE_RED)).toBe(true);
    expect(objective()).toBe(IN_THE_RED);
    expect(overlayShown()).toBe(false);
    expect(retireBtn().disabled).toBe(false);

    // Month 4: still overdrawn, and now it ends.
    advance(20);
    expect(monthShown()).toBe('4');
    expect(overlayShown()).toBe(true);
    expect(document.getElementById('over-title')!.textContent).toBe('Bankrupt!');
  });

  it('warns early enough that acting on it saves the city', () => {
    foundCity();
    overspend();
    advance(27);
    expect(toasted(LOW_FUNDS)).toBe(true);

    // What the warning is for: bulldoze the three plants the city never needed.
    // Upkeep drops from £176 to £56 against the same £24 of taxes.
    buildAt('bulldoze', 14, 7);
    buildAt('bulldoze', 16, 7);
    buildAt('bulldoze', 18, 7);

    // Month 4 is where the untouched city above is on the game-over overlay.
    advance(40);
    expect(monthShown()).toBe('4');
    expect(overlayShown()).toBe(false);
    expect(money()).toBeGreaterThan(0);
    expect(objective()).toContain('residents');
  });

  /**
   * The grace month is only a chance to act if the free tool still works while
   * the treasury is negative. The build handler refused every tool whose cost
   * exceeded `money`, and bulldoze costs 0 — which is greater than any negative
   * balance — so the one move the ultimatum asks for was the one move an
   * overdrawn city could not make. The test above bulldozes a month earlier,
   * while the city is still in the black, so it never touched this.
   */
  it('lets an overdrawn city bulldoze its way out of the grace month', () => {
    overbuild();
    advance(21);

    // The grace month: overdrawn, told so, and still running.
    expect(monthShown()).toBe('2');
    expect(money()).toBeLessThan(0);
    expect(toasted(IN_THE_RED)).toBe(true);
    expect(overlayShown()).toBe(false);

    // Demolishing the two surplus plants costs nothing, so a negative treasury
    // must not refuse it.
    buildAt('bulldoze', 16, 3);
    buildAt('bulldoze', 18, 3);
    expect(toasted(CANT_AFFORD)).toBe(false);

    // Both plants are off the books: next month is billed £46, not £126.
    advance(20);
    expect(monthShown()).toBe('3');
    expect(toasted('Upkeep -£46')).toBe(true);

    // Which is what the grace month was for — the city is solvent again and
    // the run carries on.
    expect(money()).toBeGreaterThan(0);
    expect(overlayShown()).toBe(false);
    expect(objective()).toContain('residents');
  });
});

/**
 * The guard. Retiring is irreversible and the control sits among buttons a
 * player uses constantly, so a single stray click must not be able to end a
 * city that took minutes to build. These tests are about the click that does
 * *not* end the run: what the first one does instead, and that the city on the
 * other side of a cancel is the same city, still running.
 */
describe('Microcity retire confirmation', () => {
  it('asks first: one click on Retire ends nothing', () => {
    foundCity();
    retireBtn().click();

    expect(promptShown()).toBe(true);
    // Nothing terminal has happened: no overlay, no board, no submission.
    expect(overlayShown()).toBe(false);
    expect(panel().hidden).toBe(true);
    expect(submitGlobal).not.toHaveBeenCalled();
  });

  it('holds the run still while it asks, so nothing can end it behind the prompt', () => {
    foundCity();
    const before = money();
    retireBtn().click();

    // A stray build lands on the canvas under the prompt, and a whole month of
    // wall time passes. Both are no-ops: the simulation is paused, which is
    // what stops a bankruptcy from firing a second overlay behind this one.
    buildAt('road', 10, 9);
    advance(25);

    expect(monthShown()).toBe('1');
    expect(money()).toBe(before);
    expect(overlayShown()).toBe(false);
  });

  it('cancelling leaves the run live and unharmed', () => {
    foundCity();
    const before = money();
    const peak = document.getElementById('population')!.textContent;

    retireBtn().click();
    cancelBtn().click();

    expect(promptShown()).toBe(false);
    expect(overlayShown()).toBe(false);
    expect(panel().hidden).toBe(true);
    expect(submitGlobal).not.toHaveBeenCalled();
    expect(retireBtn().disabled).toBe(false);

    // The city is buildable again, so the run really did come back rather than
    // being left paused — and it still ends on the peak it had before the scare.
    buildAt('road', 10, 9);
    advance(0.25); // the treasury readout is painted by the loop, not the click
    expect(money()).toBe(before - 10);

    retire();
    expect(overlayShown()).toBe(true);
    expect(finalPop()).toBe(peak);
  });

  it('cancels on Escape', () => {
    foundCity();
    retireBtn().click();
    pressInPrompt('Escape');

    expect(promptShown()).toBe(false);
    expect(overlayShown()).toBe(false);
    expect(submitGlobal).not.toHaveBeenCalled();
  });

  it('opens on the safe answer and hands focus back on cancel', () => {
    foundCity();
    retireBtn().click();
    // Cancel takes focus, so the key a keyboard user presses first keeps the city.
    expect(document.activeElement).toBe(cancelBtn());

    // Tab stays inside the two answers rather than escaping to the toolbar.
    pressInPrompt('Tab');
    expect(document.activeElement).toBe(confirmBtn());
    pressInPrompt('Tab');
    expect(document.activeElement).toBe(cancelBtn());

    cancelBtn().click();
    expect(document.activeElement).toBe(retireBtn());
  });

  /**
   * The trap has to reach as far as focus can go. The overlay is painted over
   * the canvas, so it covers neither the toolbar nor the site chrome around the
   * game: a player can open the prompt and then click a nav link, and focus
   * leaves `#city-root` entirely. A trap scoped to the root stops seeing keys at
   * that moment — Escape does nothing and Tab walks out into the page behind a
   * dialog that is still on screen — which strands a keyboard-only player in
   * front of a prompt none of their keys can answer.
   */
  it('keeps trapping once focus has left the game root', () => {
    foundCity();
    retireBtn().click();

    navLink().focus();
    expect(document.activeElement).toBe(navLink());

    // Tab from out there is answered by the dialog, not by the page: the
    // browser's own focus move is suppressed and the safe answer is re-entered.
    expect(pressKey(navLink(), 'Tab').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(cancelBtn());
    pressKey(cancelBtn(), 'Tab');
    expect(document.activeElement).toBe(confirmBtn());

    // And Escape still dismisses from outside the root.
    navLink().focus();
    expect(pressKey(navLink(), 'Escape').defaultPrevented).toBe(true);
    expect(promptShown()).toBe(false);
    expect(overlayShown()).toBe(false);
    expect(submitGlobal).not.toHaveBeenCalled();

    // Closed means released: the page gets its own keys back, so Tab outside a
    // prompt that is no longer open is the browser's again.
    expect(pressKey(navLink(), 'Tab').defaultPrevented).toBe(false);
  });

  it('ends the run only on the second, deliberate click', () => {
    foundCity();
    retireBtn().click();
    confirmBtn().click();

    expect(promptShown()).toBe(false);
    expect(overlayShown()).toBe(true);
    expect(document.getElementById('over-title')!.textContent).toBe('City Retired');
    expect(finalPop()).toBe('16');
  });

  /**
   * The other half of the care the cancel path already takes. Confirming tears
   * down the prompt that held focus, so something in the result has to catch
   * it: left alone the keyboard lands on `document.body`, the next Tab restarts
   * at the top of the document instead of in the overlay that just appeared,
   * and a screen reader is told nothing about how the run ended.
   */
  it('moves focus into the result on confirm', () => {
    // A city with nothing to post, so the board asks for no initials and the
    // overlay's own heading is the only thing that can be holding focus.
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    document.getElementById('start-btn')!.click();
    retire();

    expect(document.activeElement).not.toBe(document.body);
    expect(document.getElementById('over-overlay')!.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(document.getElementById('over-title'));
  });

  it('hands that focus straight to the initials prompt when the run charts', () => {
    foundCity();
    retire();

    // Ordering, not decoration: the heading takes focus before the board opens,
    // so a run with a name to enter still ends up in the box it must type into.
    expect(document.getElementById('over-overlay')!.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(document.querySelector('.hs-input'));
  });

  /**
   * The trap lives on the document, which survives a ClientRouter swap even
   * though this page's DOM does not. Retiring it on `astro:before-swap` — the
   * same idiom every other document-reaching listener here uses — is what stops
   * a dead prompt from swallowing the next page's keys until one is pressed.
   */
  it('releases the trap when the page swaps out from under an open prompt', () => {
    foundCity();
    retireBtn().click();
    expect(pressKey(navLink(), 'Tab').defaultPrevented).toBe(true);

    document.dispatchEvent(new Event('astro:before-swap'));

    expect(pressKey(navLink(), 'Tab').defaultPrevented).toBe(false);
    expect(pressKey(navLink(), 'Escape').defaultPrevented).toBe(false);
  });
});

/**
 * The score answers the city (#378, #411): its piece follows the population
 * through `musicTier` and `setScene`, disasters and the grace month land stingers, and every
 * way a live run is held still muffles the music with `setPaused` instead of
 * stopping it, which would start the pass over on resume.
 */
describe('Microcity music', () => {
  /** Every piece the game has asked the score for, in order. */
  const scenes = () => mockAudio.setScene.mock.calls.map(c => c[0]);
  const stingers = (name: string) => mockAudio.playStinger.mock.calls.filter(c => c[0] === name).length;
  const lastPause = () => mockAudio.setPaused.mock.calls.at(-1)?.[0];
  const speed = (value: string) =>
    document.querySelector<HTMLButtonElement>(`.speed-btn[data-speed="${value}"]`)!.click();
  const population = () => Number(document.getElementById('population')!.textContent);

  /**
   * A town in the making: a power plant, a fifteen-tile street along y=8, a
   * home on every tile above it, and five shops and four works below it for
   * the jobs that let the homes fill. The first growth ticks take it past
   * 120, the second milestone, and the grants it earns on the way keep it
   * solvent.
   */
  function foundTown(): void {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    document.getElementById('start-btn')!.click();
    vi.spyOn(Math, 'random').mockReturnValue(0.05);
    buildAt('power', 12, 5);
    for (let x = 5; x <= 19; x++) buildAt('road', x, 8);
    for (let x = 5; x <= 19; x++) buildAt('res', x, 7);
    for (let x = 5; x <= 9; x++) buildAt('com', x, 9);
    for (let x = 10; x <= 13; x++) buildAt('ind', x, 9);
  }

  it('opens every city on the village piece, the order that start() plays from its top', () => {
    foundCity();
    expect(mockAudio.start).toHaveBeenCalledTimes(1);
    expect(scenes()).toEqual([]);
  });

  it('moves to the town piece as the city becomes a town, and back to the village when it is torn down', () => {
    foundTown();
    expect(scenes()).toEqual([]);

    advance(2);
    expect(population()).toBeGreaterThanOrEqual(120);
    // Asked once, however many growth ticks the town then lives through.
    expect(scenes()).toEqual(['town']);

    for (let x = 5; x <= 12; x++) buildAt('bulldoze', x, 7);
    advance(0.25); // the population readout is painted by the loop, not the click
    expect(population()).toBeLessThan(96);
    expect(scenes()).toEqual(['town', null]);
  });

  it('starts a new city on the village piece after a town, without asking for a scene', () => {
    foundTown();
    advance(2);
    expect(scenes()).toEqual(['town']);
    retire();
    mockAudio.setScene.mockClear();
    document.getElementById('restart-btn')!.click();
    expect(mockAudio.start).toHaveBeenCalledTimes(2);
    expect(scenes()).toEqual([]);
  });

  it('muffles the music at the pause speed and lifts it again, without stopping the score', () => {
    foundCity();
    speed('0');
    expect(lastPause()).toBe(true);
    speed('3');
    expect(lastPause()).toBe(false);
    expect(mockAudio.stop).not.toHaveBeenCalled();
    expect(mockAudio.start).toHaveBeenCalledTimes(1);
  });

  it('muffles the music while the retire prompt is open', () => {
    foundCity();
    retireBtn().click();
    expect(lastPause()).toBe(true);
    cancelBtn().click();
    expect(lastPause()).toBe(false);

    // Paused at speed 0 behind the prompt, cancelling it leaves the run paused.
    retireBtn().click();
    speed('0');
    cancelBtn().click();
    expect(lastPause()).toBe(true);
    speed('1');
    expect(lastPause()).toBe(false);
    expect(mockAudio.stop).not.toHaveBeenCalled();
  });

  /**
   * The speed toolbar sits beside the canvas rather than inside `.game-area`,
   * so neither the start overlay nor the game-over overlay covers it and a
   * click there always reaches the handler, whatever `phase` is. Outside a
   * live run the phase owns the music, so a click must not muffle it.
   */
  it('leaves the music alone when the speed toolbar is clicked outside a live run', () => {
    speed('0');
    expect(mockAudio.setPaused).not.toHaveBeenCalledWith(true);

    foundCity();
    retire();
    expect(mockAudio.playEnding).toHaveBeenCalledTimes(1);
    expect(lastPause()).toBe(false);
    speed('0');
    expect(lastPause()).toBe(false);
    expect(mockAudio.start).toHaveBeenCalledTimes(1);
  });

  it('marks the slide into the red with a stinger, once, on the grace month', () => {
    foundCity();
    overspend();
    advance(27);
    expect(toasted(LOW_FUNDS)).toBe(true);
    expect(stingers('red')).toBe(0);

    advance(20);
    expect(toasted(IN_THE_RED)).toBe(true);
    expect(stingers('red')).toBe(1);
  });

  describe('the ending (#417)', () => {
    const endings = () => mockAudio.playEnding.mock.calls.map(c => c[0]);
    const effects = () => mockAudio.playSfx.mock.calls.map(c => c[0]);

    it('ends a retired city on its own phrase, in place of the effect and the stop', () => {
      foundCity();
      retire();
      expect(endings()).toEqual(['retired']);
      expect(effects()).not.toContain('score');
      expect(mockAudio.stop).not.toHaveBeenCalled();
    });

    it('lifts the retire prompt’s muffle before the phrase, so it is not played through it', () => {
      foundCity();
      retire();
      const lift = mockAudio.setPaused.mock.calls.findIndex(c => c[0] === false);
      expect(lift).toBeGreaterThanOrEqual(0);
      expect(mockAudio.setPaused.mock.invocationCallOrder.at(-1)!).toBeLessThan(
        mockAudio.playEnding.mock.invocationCallOrder[0]
      );
    });

    it('ends a bankrupt city on the other phrase', () => {
      foundCity();
      overspend();
      advance(70);
      expect(overlayShown()).toBe(true);
      expect(endings()).toEqual(['bankrupt']);
      expect(effects()).not.toContain('gameover');
      expect(mockAudio.stop).not.toHaveBeenCalled();
    });

    it('falls back to the effect and a stop when the phrase cannot play (muted music)', () => {
      foundCity();
      mockAudio.playEnding.mockReturnValueOnce(false);
      retire();
      expect(effects()).toContain('score');
      expect(mockAudio.stop).toHaveBeenCalledTimes(1);

      document.getElementById('restart-btn')!.click();
      foundCity();
      overspend();
      mockAudio.playEnding.mockReturnValueOnce(false);
      advance(70);
      expect(effects()).toContain('gameover');
      expect(mockAudio.stop).toHaveBeenCalledTimes(2);
    });
  });

  it('marks a fire breaking out with a stinger', () => {
    foundCity();
    expect(stingers('fire')).toBe(0);
    // Under the two homes' ignition chance (0.0008).
    vi.spyOn(Math, 'random').mockReturnValue(0.0001);
    advance(1.3);
    // The fixture sets no `data-t-fire-alert`, so this is the module's default.
    expect(toasted('Fire has broken out!')).toBe(true);
    expect(stingers('fire')).toBe(1);
  });
});
