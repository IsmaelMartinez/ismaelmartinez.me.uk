/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBest } from '../../src/games/engine/highscores';
import { completedGames } from '../../src/games/engine/progress';
import { bank, forgetLevel, helps, loadSettings, lowerLevel, saveSettings, usualLevel } from '../../src/games/grandprix/records';

const KEY = 'arcade-gp-settings';
const phone = (yes: boolean): void => void vi.stubGlobal('matchMedia', () => ({ matches: yes }));

describe('the level of graphics', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    forgetLevel();
  });

  it('starts a phone on the lightest and a computer on the best', () => {
    phone(true);
    expect(loadSettings().quality).toBe('auto');
    expect(usualLevel()).toBe('low');
    phone(false);
    expect(usualLevel()).toBe('high');
  });

  it('does not take the old default for a choice', () => {
    phone(true);
    for (const old of ['high', 'medium']) {
      localStorage.setItem(KEY, JSON.stringify({ quality: old, laps: 10 }));
      expect(loadSettings().quality).toBe('auto');
      expect(loadSettings().laps).toBe(10);
    }
    phone(false);
    localStorage.setItem(KEY, JSON.stringify({ quality: 'medium' }));
    expect(loadSettings().quality).toBe('medium');
  });

  it('keeps a choice made since, on a phone as well', () => {
    phone(true);
    saveSettings({ ...loadSettings(), quality: 'high' });
    expect(loadSettings().quality).toBe('high');
  });

  it('comes down a level at a time and remembers it', () => {
    phone(false);
    expect(lowerLevel(usualLevel())).toBe('medium');
    expect(usualLevel()).toBe('medium');
    expect(lowerLevel(usualLevel())).toBe('low');
    expect(lowerLevel(usualLevel())).toBeNull();
    expect(usualLevel()).toBe('low');
  });

  it('comes down in a browser that keeps nothing as well, until it is asked afresh', () => {
    phone(false);
    const refuse = (): never => {
      throw new Error('refused');
    };
    for (const how of ['getItem', 'setItem', 'removeItem'] as const) vi.spyOn(Storage.prototype, how).mockImplementation(refuse);
    lowerLevel(usualLevel());
    expect(usualLevel()).toBe('medium');
    forgetLevel();
    expect(usualLevel()).toBe('high');
  });
});

describe('help for the driver', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('neither settles the car nor brakes for anybody unasked, and is left as it was for whoever chose it', () => {
    expect(loadSettings()).toMatchObject({ steady: 'off', autoBrake: 'off', rainAsked: false });
    localStorage.setItem(KEY, JSON.stringify({ laps: 5, steady: false, autoBrake: true }));
    expect(loadSettings()).toMatchObject({ steady: 'off', autoBrake: 'on' });
    localStorage.setItem(KEY, JSON.stringify({ laps: 5 }));
    expect(loadSettings()).toMatchObject({ steady: 'off', autoBrake: 'off' });
    saveSettings({ ...loadSettings(), steady: 'wet', autoBrake: 'on', rainAsked: true });
    expect(loadSettings()).toMatchObject({ steady: 'wet', autoBrake: 'on', rainAsked: true });
  });

  it('goes where it was only ever there by default, and stays with whoever takes it', () => {
    const old = { laps: 5, steady: 'wet', autoBrake: 'wet', rainAsked: false };
    localStorage.setItem(KEY, JSON.stringify(old));
    expect(loadSettings()).toMatchObject({ steady: 'off', autoBrake: 'off' });
    // Saved since the brakes went, and before the slides did.
    localStorage.setItem(KEY, JSON.stringify({ ...old, autoBrake: 'off', unaided: true }));
    expect(loadSettings().steady).toBe('off');
    // Nor does it say that somebody wanted it if help was offered after a wet race: that is written down of whoever turned it down too.
    localStorage.setItem(KEY, JSON.stringify({ ...old, rainAsked: true }));
    expect(loadSettings()).toMatchObject({ steady: 'off', autoBrake: 'off' });
    // Chosen since, in the options or from that offer.
    saveSettings({ ...loadSettings(), steady: 'wet', autoBrake: 'wet' });
    expect(loadSettings()).toMatchObject({ steady: 'wet', autoBrake: 'wet' });
  });

  it('for the rain alone is none in the dry', () => {
    expect((['off', 'wet', 'on'] as const).map(h => [helps(h, false), helps(h, true)])).toEqual([[false, false], [false, true], [true, true]]);
  });
});

describe('what the arcade floor is told', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('keeps the most points, and counts the cabinet as played once there are any', () => {
    bank(0);
    expect(loadBest('grandprix')).toBe(0);
    expect(completedGames(['tanks', 'grandprix']).has('grandprix')).toBe(false);
    bank(10);
    bank(4);
    expect(loadBest('grandprix')).toBe(10);
    expect(completedGames(['tanks', 'grandprix']).has('grandprix')).toBe(true);
  });
});
