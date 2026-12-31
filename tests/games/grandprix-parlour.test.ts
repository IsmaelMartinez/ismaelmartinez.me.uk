/** @vitest-environment jsdom */
/** The showroom by itself, with a stage that draws nothing: what is heard of the cars in it, and when. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Shot, Studio } from '../../src/games/grandprix/gl/studio';
import type { Entry } from '../../src/games/grandprix/race';
import { createShowroom, type Host } from '../../src/games/grandprix/showroom';
import { showOf } from '../../src/games/grandprix/sound';
import { STRINGS } from '../../src/games/grandprix/strings';
import { DRIVERS, TEAM_IDS, type TeamId } from '../../src/games/grandprix/teams';

const DT = 1 / 60;
const later = (): Promise<void> => new Promise(r => setTimeout(r));

describe('the engine of a car on show', () => {
  /** The last thing each team's engine was told, and the cars still being fetched. */
  let told: [TeamId, number][] = [];
  let coming: { go(): void; fail(): void }[] = [];
  let wanted: TeamId[] = [];
  let up = true;
  let shot: Shot | null = null;
  let room: ReturnType<typeof createShowroom>;
  const studio: Studio = {
    hang: () => {}, dispose: () => {}, busy: false, draw: s => void (shot = s),
    dress: ({ team }) => (wanted.push(team), new Promise((go, no) => void coming.push({ go: () => go(true), fail: () => no(new Error('gone')) })))
  };
  const host: Host = {
    studio: () => (up ? studio : null),
    entry: team => ({ team, driver: DRIVERS[0] }) as Entry,
    engine: (team, t) => void told.push([team, t]),
    crew: () => DRIVERS.slice(0, 2), tick: () => {}, done: () => {}
  };
  const run = (seconds: number): void => {
    for (let k = 0; k < seconds * 60; k++) room.frame(DT);
  };
  /** Whether anything is left sounding by what was said last. */
  const sounds = (): boolean => told.length > 0 && showOf(told.at(-1)![1]) !== null;
  /** The next car asked for has come, and has stood until its engine is up. */
  const started = async (): Promise<void> => {
    run(0.5);
    coming.pop()!.go();
    await later();
    run(2.5);
    expect(sounds()).toBe(true);
  };
  beforeEach(async () => {
    [told, coming, wanted, up] = [[], [], [], true];
    room = createShowroom(STRINGS.en, 'faenza', host);
    document.body.replaceChildren(room.el);
    await started();
  });
  afterEach(() => void vi.restoreAllMocks());

  it('stops as another car is asked for, not when that has come', async () => {
    room.el.querySelectorAll<HTMLElement>('.gp-swatch')[0].click();
    expect(sounds()).toBe(false);
    run(3);
    expect(sounds()).toBe(false);
    // Nor when it cannot be had at all.
    coming.pop()!.fail();
    await later();
    run(3);
    expect(sounds()).toBe(false);
    room.step(1);
    await started();
    expect(told.at(-1)![0]).toBe(TEAM_IDS[1]);
  });

  it('never lights the studio over a car that is not the one named', async () => {
    room.el.querySelectorAll<HTMLElement>('.gp-swatch')[0].click();
    run(0.4);
    expect(shot!.light).toBe(0);
    // On to another while the first is still on its way.
    room.step(1);
    coming.pop()!.go();
    await later();
    run(0.3);
    expect(shot!.light).toBe(0);
    coming.pop()!.go();
    await later();
    run(0.5);
    expect(shot!.light).toBeGreaterThan(0.5);
    expect(room.el.classList).not.toContain('gp-drawn');
  });

  it('goes back out of a close picture before it goes out of the room', () => {
    const done = vi.spyOn(host, 'done');
    room.el.querySelector<HTMLElement>('.gp-look')!.click();
    expect(room.el.classList).toContain('gp-near');
    room.el.querySelector<HTMLElement>('.gp-row .back')!.click();
    expect(room.el.classList).not.toContain('gp-near');
    expect(done).not.toHaveBeenCalled();
    room.el.querySelector<HTMLElement>('.gp-row .back')!.click();
    expect(done).toHaveBeenCalledWith(null);
  });

  it('never shows another car under the name of the one somebody went straight back to', async () => {
    room.step(-1);
    run(0.4);
    const other = coming.pop()!;
    room.step(1);
    run(0.3);
    expect(shot!.light).toBe(0);
    other.go();
    await later();
    run(0.3);
    expect(shot!.light).toBe(0);
    // The old one was let go of when the other was made, so it is asked for again.
    expect(wanted.at(-1)).toBe('faenza');
    coming.pop()!.go();
    await later();
    run(2.5);
    expect(shot!.light).toBe(1);
    expect(told.at(-1)![0]).toBe('faenza');
  });

  it('has the focus go along with the row, so that the next press is not for the car one came from', () => {
    const row = [...room.el.querySelectorAll<HTMLElement>('.gp-swatch')];
    row[7].focus();
    room.key('ArrowRight');
    room.key('ArrowRight');
    expect(document.activeElement).toBe(row[1]);
    const hear = room.el.querySelector<HTMLElement>('.gp-hear')!;
    hear.focus();
    room.key('ArrowRight');
    expect(document.activeElement).toBe(hear);
    expect(hear.textContent).toContain('V12');
  });

  it('says in words what the bars say, and what they are measured against', () => {
    const rows = (): string[] => [...room.el.querySelectorAll('.gp-trait')].map(q => q.getAttribute('aria-label')!);
    const against = (): string => room.el.querySelector('.versus')!.textContent!;
    expect(rows()[0]).toBe('Top speed 323 km/h');
    expect(against()).toBe('Your car');
    room.step(1);
    expect(rows()[0]).toBe('Top speed 329 km/h, better than your car');
    expect(rows()[3]).toMatch(/^Agility \d+%, worse than your car$/);
    expect(against()).toBe('Compared with your Faenza');
    expect(room.el.querySelector('.gp-trait em')!.textContent).toContain('329');
  });

  it('shows the drawing of a car only where there never is a studio, and its shape until then', () => {
    up = false;
    run(0.5);
    expect(room.el.className).toMatch(/gp-drawn/);
    expect(room.el.className).not.toMatch(/gp-plain/);
    run(2);
    expect(room.el.className).toMatch(/gp-plain/);
  });

  it('stops when the card goes from under the car', () => {
    up = false;
    run(0.1);
    expect(sounds()).toBe(false);
  });
});
