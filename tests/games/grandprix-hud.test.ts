/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { createHud } from '../../src/games/grandprix/hud';
import { createSession } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { STRINGS } from '../../src/games/grandprix/strings';
import { buildTrack } from '../../src/games/grandprix/track';

describe('what is read while driving', () => {
  it('keeps the place and the lap up to date while a sector time is showing', () => {
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1 });
    const me = s.cars[s.player];
    const hud = createHud(STRINGS.en);
    hud.bind(s, null, null);
    s.phase = 'live';
    me.lap = 0;
    me.position = 9;
    hud.update(s, 10);
    expect(hud.el.textContent).toContain('Lap 1');
    hud.sector(31.5, -0.25);
    me.lap = 1;
    me.position = 8;
    hud.update(s, 11);
    expect(hud.el.querySelector('.gp-times .down')!.textContent).toContain('0.25');
    expect(hud.el.textContent).toContain('Lap 2');
    expect(hud.el.querySelector('.pos')!.textContent).toContain('8');
    hud.update(s, 13);
    expect(hud.el.querySelector('.gp-times .down')!.textContent).toBe('');
  });

  it('says news of one kind once, and small things only into a silence', () => {
    const hud = createHud(STRINGS.en);
    const said = (): string[] => [...hud.el.querySelectorAll('.gp-say p')].map(p => p.textContent!);
    hud.murmur('Perfect apex');
    hud.murmur('Perfect apex');
    expect(said()).toEqual(['Perfect apex']);
    hud.say('P9', 'good', 1, 'place');
    hud.say('P8', 'good', 1, 'place');
    hud.murmur('Perfect apex again');
    expect(said()).toEqual(['Perfect apex', 'P8']);
    hud.say('Final lap', 'good');
    expect(said()).toContain('P8');
  });
});
