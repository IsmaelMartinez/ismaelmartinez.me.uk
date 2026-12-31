/** @vitest-environment jsdom */
/** The showroom by itself, with a stage that draws nothing: what is heard of the cars in it, and when. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Stage } from '../../src/games/grandprix/gl/stage';
import type { Racer } from '../../src/games/grandprix/race';
import { createShowroom, type Host } from '../../src/games/grandprix/showroom';
import { showOf } from '../../src/games/grandprix/sound';
import { STRINGS } from '../../src/games/grandprix/strings';
import { DRIVERS, TEAM_IDS, type TeamId } from '../../src/games/grandprix/teams';
import { buildTrack } from '../../src/games/grandprix/track';

const DT = 1 / 60;
const later = (): Promise<void> => new Promise(r => setTimeout(r));

describe('the engine of a car on show', () => {
  /** The last thing each team's engine was told, and the cars still being fetched. */
  let told: [TeamId, number][] = [];
  let coming: { go(r: Racer): void; fail(): void }[] = [];
  let up = true;
  let room: ReturnType<typeof createShowroom>;
  const track = buildTrack('montmelo');
  const stage = { show: (cars: Racer[]) => cars, film: () => {}, frame: () => {} } as unknown as Stage;
  const host: Host = {
    stage: () => (up ? { stage, track } : null),
    fetch: () => new Promise((go, no) => void coming.push({ go, fail: () => no(new Error('gone')) })),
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
    coming.pop()!.go({} as Racer);
    await later();
    run(1.5);
    expect(sounds()).toBe(true);
  };
  beforeEach(async () => {
    Element.prototype.scrollIntoView = () => {};
    [told, coming, up] = [[], [], true];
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

  it('stops when the circuit goes from under the car', () => {
    up = false;
    run(0.1);
    expect(sounds()).toBe(false);
  });
});
