/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { createHud } from '../../src/games/grandprix/hud';
import { approach, createSession, HOME, lateFor, MARKS, putOnTrack, tickSession } from '../../src/games/grandprix/race';
import { jobs, stopTime } from '../../src/games/grandprix/damage';
import { boxAt, laneOffset } from '../../src/games/grandprix/pits';
import { TEAMS } from '../../src/games/grandprix/teams';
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

  it('reads how far it is to the marks, what came of it, and what the crew have left to do', () => {
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1, toll: 'damage' });
    const me = s.cars[s.player];
    const hud = createHud(STRINGS.en);
    hud.bind(s, null, null);
    s.phase = 'live';
    me.lap = 1;
    const gauge = hud.el.querySelector<HTMLElement>('.gp-box')!;
    const [marks, revs] = [...gauge.querySelectorAll<HTMLElement>('.band')];
    const needle = (): number => parseFloat(marks.querySelector('i')!.style.left);
    const box = boxAt(TEAMS[me.entry.team].rank);
    const at = (before: number, v: number): void => {
      putOnTrack(s.track, me, (s.track.length + box - before) % s.track.length, laneOffset(s.track, box - before, box));
      me.pit = { phase: 'in', left: 0, total: 0, jobs: [], off: 0, late: 0, held: false };
      me.boxing = true;
      me.vx = v;
      hud.update(s, 10);
    };
    at(200, 28);
    expect(gauge.hidden).toBe(true);
    at(40, 27);
    expect(gauge.hidden).toBe(false);
    expect(gauge.textContent).toContain('40 m');
    const far = needle();
    at(12, 16);
    expect(needle()).toBeGreaterThan(far);
    // Stopped too soon to be served.
    at(4, 0);
    expect(gauge.textContent).toContain('Roll forward');
    expect(revs.hidden).toBe(true);

    me.health.parts.frontWing = 0;
    const list = jobs(me.health);
    const late = lateFor(1.1);
    const total = late + stopTime(list);
    me.pit = { phase: 'stop', left: total - 0.5, total, jobs: list, off: 1.1, late, held: false };
    hud.update(s, 11);
    expect(gauge.textContent).toContain(`1.1 m long: +${late.toFixed(1)} s`);
    const done = (): string[] => [...gauge.querySelectorAll('.jobs .done')].map(q => q.textContent!);
    expect([...gauge.querySelectorAll('.jobs span')].map(q => q.textContent)).toEqual(['Tyres', 'Front wing']);
    expect(done()).toEqual([]);
    me.pit.left = total - late - 5;
    hud.update(s, 12);
    expect(done()).toEqual(['Tyres']);
    expect(revs.hidden).toBe(false);
    expect(gauge.textContent).toContain(me.pit.left.toFixed(1));
    // The words stay out of the picture on a small screen until the player has their own view back; the revs come before that.
    const brief = (left: number): boolean => {
      me.pit!.left = left;
      hud.update(s, 12.5);
      return gauge.classList.contains('brief');
    };
    expect([total - 0.5, 3, HOME + 0.1, HOME - 0.1].map(brief)).toEqual([false, true, true, false]);
    brief(HOME + 0.1);
    expect(revs.hidden).toBe(false);
    // Everything is done and the board is still down: it says for whom.
    me.pit.left = 0.24;
    me.pit.held = true;
    me.pit.wait = { by: 3, time: 0.1, past: [] };
    hud.update(s, 13);
    expect(done()).toEqual(['Tyres', 'Front wing']);
    expect(gauge.textContent).toContain(s.cars[3].entry.driver.short);
    me.pit.phase = 'out';
    hud.update(s, 14);
    expect(gauge.hidden).toBe(true);
  });

  it('shouts for the brakes over the whole card, once, and only to whoever is to press them', () => {
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1, toll: 'damage' });
    const me = s.cars[s.player];
    const box = boxAt(TEAMS[me.entry.team].rank);
    s.phase = 'live';
    s.autoBrake = s.thumbs = false;
    /** The whole of the way in, frame by frame, braking when `foot` says so; what stood in the big place at each. */
    const drive = (foot: (rest: number, down: boolean) => boolean): { word: string; lit: boolean; rest: number; braking: boolean }[] => {
      const hud = createHud(STRINGS.en);
      hud.bind(s, null, null);
      const gauge = hud.el.querySelector<HTMLElement>('.gp-box')!;
      const seen = [];
      me.health.tyres = 1;
      putOnTrack(s.track, me, (s.track.length + box - 45) % s.track.length, laneOffset(s.track, box - 45, box));
      Object.assign(me, { boxing: true, vx: 20, vy: 0, gear: 3, lap: 1, brake: 0, pit: { phase: 'in', left: 0, total: 0, jobs: [], off: 0, late: 0, held: false } });
      let down = false;
      for (let k = 0; k < 1200 && approach(s); k++) {
        const { rest } = approach(s)!;
        down = foot(rest, down);
        tickSession(s, { steer: 0, throttle: 0, brake: down ? 1 : 0, boost: false }, 1 / 120);
        const way = approach(s);
        if (!way) break;
        hud.update(s, 10 + k / 120);
        seen.push({ word: gauge.querySelector('b')!.textContent!, lit: gauge.classList.contains('now'), rest: way.rest, braking: me.brake > 0.1 });
      }
      return seen;
    };
    const late = drive((rest, down) => down || rest > -0.5);
    const lit = late.filter(q => q.lit);
    // Long enough to be heard and answered: a third of a second or so.
    expect(lit.length).toBeGreaterThan(18);
    expect(lit[0].rest).toBeLessThan(-3);
    expect(late.every(q => (q.word === STRINGS.en.brakeNow) === q.lit)).toBe(true);
    // Never while the foot is down, and it turns to the metres that are left.
    expect(lit.some(q => q.braking)).toBe(false);
    expect(late.at(-1)!.word).toMatch(/ m$/);
    // Nothing to shout about to somebody who was there first.
    expect(drive((rest, down) => down || rest > -6).some(q => q.lit)).toBe(false);
    // One who has touched the brake and let go again knows, until it really is time.
    let presses = 0;
    const dab = drive(rest => rest > -3.5 && presses++ < 10);
    const touched = dab.findIndex((q, k) => q.braking && dab[k - 1]?.lit);
    expect(touched).toBeGreaterThan(0);
    const again = dab.slice(touched).filter(q => q.lit);
    expect(again.length).toBeGreaterThan(0);
    expect(again.every(q => q.rest > -MARKS.good - 0.05)).toBe(true);
    s.autoBrake = true;
    expect(drive(() => false).some(q => q.lit)).toBe(false);
  });

  it('asks for patience and not for the throttle while a team mate is in the box', () => {
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1, toll: 'tyres' });
    const me = s.cars[s.player];
    const mate = s.cars.find(c => c !== me && c.entry.team === me.entry.team)!;
    const box = boxAt(TEAMS[me.entry.team].rank);
    for (const lang of ['en', 'es', 'cat'] as const) {
      const hud = createHud(STRINGS[lang]);
      hud.bind(s, null, null);
      s.phase = 'live';
      const gauge = hud.el.querySelector<HTMLElement>('.gp-box')!;
      const [marks] = [...gauge.querySelectorAll<HTMLElement>('.band')];
      putOnTrack(s.track, mate, (s.track.length + box) % s.track.length, laneOffset(s.track, box, box));
      mate.pit = { phase: 'stop', left: 3, total: 5, jobs: [], off: 0, late: 0, held: false };
      putOnTrack(s.track, me, (s.track.length + box - 6) % s.track.length, laneOffset(s.track, box - 6, box));
      Object.assign(me, { boxing: true, vx: 0, lap: 1, pit: { phase: 'in', left: 0, total: 0, jobs: [], off: 0, late: 0, held: false } });
      hud.update(s, 10);
      expect(gauge.textContent).toContain(mate.entry.driver.short);
      // For how much longer, too.
      expect(gauge.querySelector('b')!.textContent).toBe('3.0 s');
      expect(gauge.textContent).not.toContain(STRINGS[lang].rollOn);
      expect(marks.hidden).toBe(true);
      // They have gone, and now it is the player who has to move.
      putOnTrack(s.track, mate, (s.track.length + box + 30) % s.track.length, laneOffset(s.track, box + 30, box));
      mate.pit.phase = 'out';
      hud.update(s, 11);
      expect(gauge.textContent).toContain(STRINGS[lang].rollOn);
      expect(marks.hidden).toBe(false);
    }
  });

  it('shows neutral while the car stands at its box', () => {
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1, toll: 'tyres' });
    const me = s.cars[s.player];
    const hud = createHud(STRINGS.en);
    hud.bind(s, null, null);
    s.phase = 'live';
    me.lap = 1;
    const gear = (): string => hud.el.querySelector('.gear')!.textContent!;
    me.gear = 1;
    me.pit = { phase: 'stop', left: 3, total: 5, jobs: jobs(me.health), off: 0, late: 0, held: false };
    hud.update(s, 10);
    expect(gear()).toBe('N');
    me.pit.phase = 'out';
    hud.update(s, 11);
    expect(gear()).toBe('1');
  });
});
