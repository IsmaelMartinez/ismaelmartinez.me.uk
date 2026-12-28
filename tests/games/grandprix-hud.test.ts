/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { createHud } from '../../src/games/grandprix/hud';
import { approach, createSession, HOME, lateFor, putOnTrack, tickSession } from '../../src/games/grandprix/race';
import { jobs, stopTime } from '../../src/games/grandprix/damage';
import { boxAt, laneOffset } from '../../src/games/grandprix/pits';
import { TEAMS } from '../../src/games/grandprix/teams';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { forecast } from '../../src/games/grandprix/forecast';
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
    me.pit.clock = 5.63;
    hud.update(s, 12);
    expect(done()).toEqual(['Tyres']);
    expect(revs.hidden).toBe(false);
    // By a watch that runs up, as on television.
    expect(gauge.querySelector('b')!.textContent).toBe('5.6');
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
    const drive = (foot: (due: number, lit: boolean, t: number) => boolean): { word: string; lit: boolean; due: number; braking: boolean }[] => {
      const hud = createHud(STRINGS.en);
      hud.bind(s, null, null);
      const gauge = hud.el.querySelector<HTMLElement>('.gp-box')!;
      const seen = [];
      me.health.tyres = 1;
      putOnTrack(s.track, me, (s.track.length + box - 45) % s.track.length, laneOffset(s.track, box - 45, box));
      Object.assign(me, { boxing: true, vx: 20, vy: 0, gear: 3, lap: 1, brake: 0, foot: 0, pit: { phase: 'in', left: 0, total: 0, jobs: [], off: 0, late: 0, held: false } });
      let lit = false;
      for (let k = 0; k < 1200 && approach(s); k++) {
        const down = foot(approach(s)!.due, lit, k / 120);
        tickSession(s, { steer: 0, throttle: down ? 0 : 1, brake: down ? 1 : 0, boost: false }, 1 / 120);
        const way = approach(s);
        if (!way) break;
        hud.update(s, 10 + k / 120);
        lit = gauge.classList.contains('now');
        seen.push({ word: gauge.querySelector('b')!.textContent!, lit, due: way.due, braking: down });
      }
      return seen;
    };
    const flips = (seen: { lit: boolean }[]): number => seen.filter((q, k) => q.lit && !seen[k - 1]?.lit).length;
    // Somebody who takes a quarter of a second to answer it.
    const reacts = (): ((due: number, lit: boolean, t: number) => boolean) => {
      let at = Infinity;
      return (_, lit, t) => t >= (at = Math.min(at, lit ? t + 0.25 : Infinity));
    };
    const usual = drive(reacts());
    expect(usual.length).toBeGreaterThan(60);
    expect(flips(usual)).toBe(1);
    // In time to be seen and answered.
    expect(usual.find(q => q.lit)!.due).toBeGreaterThan(0.24);
    expect(usual.every(q => (q.word === STRINGS.en.brakeNow) === q.lit)).toBe(true);
    // Never while the foot is down, and it turns to the metres that are left.
    expect(usual.some(q => q.lit && q.braking)).toBe(false);
    expect(usual.at(-1)!.word).toMatch(/ m$/);
    // The car slows down for its turn by itself, and that is no answer: nobody braking, it stays on until the car stands.
    const never = drive(() => false);
    expect(flips(never)).toBe(1);
    expect(never.some(q => q.lit && q.due < -0.6)).toBe(true);
    // Nothing to shout about to somebody who was there first.
    expect(flips(drive(due => due < 0.5))).toBe(0);
    // With help it is one tap that is asked for, once, and not for ever.
    s.autoBrake = true;
    const helped = drive(() => false);
    expect(flips(helped)).toBe(1);
    expect(helped.every(q => !q.lit || q.due > -0.5)).toBe(true);
  });

  it('tells who has been in, who is in, and what place there is to come of it', () => {
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1, toll: 'tyres' });
    const hud = createHud(STRINGS.en);
    const me = s.cars[s.player];
    s.phase = 'live';
    s.time = 60;
    s.cars.forEach((c, k) => {
      const at = s.track.length * 0.4 + (c === me ? 0 : 60 + k * 20);
      putOnTrack(s.track, c, at, 0);
      Object.assign(c, { lap: 1, dist: s.track.length + at, vx: 50 });
      c.health.tyres = 0.5;
    });
    s.cars.forEach(c => (c.position = 1 + s.cars.filter(o => o.dist > c.dist).length));
    const them = s.cars.findIndex(c => c.position === 15);
    hud.bind(s, s.cars[them].entry.driver.id, null);
    const fore = hud.el.querySelector<HTMLElement>('.gp-fore')!;
    const row = (k: number) => [...hud.el.querySelectorAll('.gp-tower p')].find(p => p.textContent!.includes(s.cars[k].entry.driver.short))!;
    let t = 10;
    // Nobody has stopped: there is nothing to foretell.
    hud.update(s, t);
    expect([fore.hidden, hud.el.querySelectorAll('.done').length]).toEqual([true, 0]);
    me.stops = 1;
    for (let k = 0; k < 30; k++) hud.update(s, (t += 0.2));
    expect(fore.hidden).toBe(false);
    expect(fore.textContent).toBe('P1 after the stops');
    expect(hud.el.querySelector('.gp-tower .me')!.className).toContain('done');
    expect(row(them).className).not.toContain('done');
    s.cars[them].pit = { phase: 'stop', left: 3, total: 4, jobs: [{ part: 'tyres', seconds: 4 }], off: 0, late: 0, held: false };
    hud.update(s, (t += 1));
    expect(row(them).textContent).toContain('PIT');
    expect(hud.el.querySelector('.gp-foe')!.textContent).toContain('PIT');
    // Whoever is raced to the exit has their gap there and nowhere else.
    s.cars[them].pit = null;
    s.duel = { car: them, by: -0.6, first: false };
    hud.update(s, (t += 1));
    expect(row(them).textContent).not.toMatch(/\d\.\d/);
    expect(hud.el.querySelector('.gp-race')!.textContent).toMatch(/^At the exit: behind .+0\.6 s$/);
    // In the pits it says where the car will come out, as the forecast has it.
    s.duel = null;
    me.pit = { phase: 'stop', left: 3, total: 4, jobs: [{ part: 'tyres', seconds: 4 }], off: 0, late: 0, held: false };
    const L = s.track.length;
    putOnTrack(s.track, me, 5, 20);
    me.dist = L + 5;
    for (let k = 0; k < 5; k++) hud.update(s, (t += 0.2));
    expect(fore.textContent).toBe(`Out in P${forecast(s)!.place}`);
  });

  it('stops the watch when the car is let go, and says what the stop was worth', () => {
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1, toll: 'tyres' });
    const hud = createHud(STRINGS.en);
    hud.bind(s, null, null);
    s.phase = 'live';
    hud.update(s, 10);
    const card = hud.el.querySelector<HTMLElement>('.gp-told')!;
    expect(card.hidden).toBe(true);
    hud.told({ time: 3.9166, stop: 'Perfect stop', away: '', news: 'Your best stop here', kind: 'good' });
    hud.update(s, 11);
    expect(card.hidden).toBe(false);
    expect(card.querySelector('b')!.textContent).toBe('3.92 s');
    expect([...card.querySelectorAll('span')].map(q => q.textContent)).toEqual(['Perfect stop']);
    expect(card.textContent).toContain('best stop here');
    hud.update(s, 14);
    expect(card.hidden).toBe(true);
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

  it('counts the stop the rival has still to make, his time at the box beside the player\u2019s, and where he comes out', () => {
    const entries = entriesOf(newCareer());
    const id = entries.find(e => !e.player)!.driver.id;
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries, difficulty: 'rookie', seed: 1, toll: 'tyres', foe: id });
    const [me, foe] = [s.cars[s.player], s.cars[s.foe]];
    const hud = createHud(STRINGS.en);
    hud.bind(s, id, null, { duel: 1 });
    s.phase = 'live';
    s.time = 100;
    const L = s.track.length;
    const put = (c: typeof me, at: number): void => {
      putOnTrack(s.track, c, at, 0);
      Object.assign(c, { lap: 1, dist: L + at, vx: 60 });
    };
    s.cars.forEach((c, k) => put(c, 1500 + k * 20));
    put(me, 2000);
    put(foe, 2300);
    Object.assign(me, { stops: 1, quickest: 4.13 });
    foe.health.tyres = 0.4;
    const chip = hud.el.querySelector('.gp-foe .stop')!;
    let clock = 10;
    const look = (): string => {
      // Not everything is written at every frame.
      for (let k = 0; k < 12; k++) hud.update(s, (clock += 0.1));
      return (chip as HTMLElement).hidden ? '' : `${chip.textContent}${chip.classList.contains('good') ? ' good' : ''}`;
    };
    expect(look()).toMatch(/^Must stop: \+[\d.]+ s good$/);
    foe.pit = { phase: 'stop', left: 2, total: 5, jobs: [], off: 0, late: 0, held: false, clock: 3.14 };
    expect(look()).toBe('3.1 \u00b7 you 4.13');
    foe.pit.clock = 4.6;
    expect(look()).toBe('4.6 \u00b7 you 4.13 good');
    Object.assign(foe, { pit: null, stops: 1, joined: 99, quickest: 4.6 });
    put(foe, 1900);
    expect(look()).toMatch(/^Back out: \+[\d.]+ s good$/);
    s.time = 110;
    expect(look()).toBe('');
  });
});
