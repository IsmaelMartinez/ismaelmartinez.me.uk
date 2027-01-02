/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { glowing, createHud, markChips } from '../../src/games/grandprix/hud';
import { approach, callStands, createSession, HOME, lateFor, pressPit, putOnTrack, tickSession, wrongWay, type Visit } from '../../src/games/grandprix/race';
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
    hud.bind(s, null);
    s.phase = 'live';
    me.lap = 0;
    me.position = 9;
    hud.update(s, 10);
    expect(hud.el.textContent).toContain('Lap 1');
    hud.sector(31.5, -0.25);
    me.lap = 1;
    me.position = 8;
    hud.update(s, 11);
    expect(hud.el.querySelector('.gp-lap .good')!.textContent).toContain('0.25');
    expect(hud.el.textContent).toContain('Lap 2');
    expect(hud.el.querySelector('.gp-place b')!.textContent).toContain('8');
    hud.update(s, 14);
    expect(hud.el.querySelector('.gp-lap b')!.textContent).toBe('');
  });

  it('has one line for words, with what matters most in it, and the seconds in it change without a new one', () => {
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1 });
    const hud = createHud(STRINGS.en);
    hud.bind(s, null);
    s.phase = 'live';
    const line = (): string[] => [...hud.el.querySelectorAll('.gp-say > *')].map(p => p.textContent!);
    hud.update(s, 10);
    expect(line()).toEqual([]);
    hud.tell('praise', 'Perfect apex');
    hud.tell('news', 'Final lap');
    hud.tell('broke', 'Wheel gone: pit', { tone: 'bad' });
    hud.update(s, 10.1);
    expect(line()).toEqual(['Wheel gone: pit']);
    // One after the other, straight on, and never two of them.
    hud.tell('side', 'Pits: keep left', { way: -1 });
    hud.update(s, 10.2);
    expect(line()).toEqual(['Pits: keep left']);
    hud.hush();
    const duel = { car: 3, by: 0.44, first: true, road: 1 };
    s.duel = duel as unknown as typeof s.duel;
    hud.update(s, 11);
    const was = hud.el.querySelector('.gp-say p');
    expect(line()[0]).toMatch(/0\.4 s$/);
    duel.by = 0.31;
    hud.update(s, 11.1);
    expect(line()[0]).toMatch(/0\.3 s$/);
    expect(hud.el.querySelector('.gp-say p')).toBe(was);
  });

  it('says that it is the wrong way before the car is put back for it, and not of a car that is only turned round', () => {
    const track = buildTrack('monza');
    const s = createSession(track, { mode: 'trial', laps: 1, entries: entriesOf(newCareer()).filter(e => e.player), difficulty: 'rookie', seed: 1 });
    const me = s.cars[s.player];
    s.phase = 'live';
    putOnTrack(track, me, 700, 0);
    me.a += Math.PI;
    me.vx = 0;
    const foot = (throttle: number) => ({ steer: 0, throttle, brake: 0, boost: false, up: false, down: false });
    const drive = (throttle: number, seconds: number): { said: number; back: number } => {
      let [said, back] = [0, 0];
      for (let t = 0; t < seconds && !back; t += 1 / 120) {
        if (tickSession(s, foot(throttle), 1 / 120).some(e => e.type === 'reset')) back = t;
        if (wrongWay(s)) said += 1 / 120;
      }
      return { said, back };
    };
    expect(drive(0, 1).said).toBe(0);
    const { said, back } = drive(1, 5);
    expect(back).toBeGreaterThan(0);
    expect(said).toBeGreaterThan(0.6);
    // Back on the road and the right way round there is nothing to say.
    expect(drive(1, 3)).toEqual({ said: 0, back: 0 });
  });

  it('keeps the call to the pits lit for as long as it stands, and no longer', () => {
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 5, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1, toll: 'tyres' });
    const me = s.cars[s.player];
    s.phase = 'live';
    me.lap = 1;
    putOnTrack(s.track, me, 1000, 0);
    expect(callStands(s)).toBe(false);
    pressPit(s);
    expect(callStands(s)).toBe(true);
    const pit = { left: 0, total: 0, jobs: [], off: 0, late: 0, held: false };
    me.pit = { ...pit, phase: 'in' };
    expect(callStands(s)).toBe(true);
    me.boxing = false;
    expect(callStands(s)).toBe(false);
    me.pit.again = true;
    expect(callStands(s)).toBe(true);
    expect(callStands({ ...s, cars: s.cars.map(c => (c === me ? { ...c, pit: { ...pit, phase: 'stop' as const } } : c)) })).toBe(true);
    me.pit.phase = 'out';
    expect(callStands(s)).toBe(false);
  });

  it('reads how far it is to the marks, what came of it, and what the crew have left to do', () => {
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1, toll: 'damage' });
    const me = s.cars[s.player];
    const hud = createHud(STRINGS.en);
    hud.bind(s, null);
    s.phase = 'live';
    me.lap = 1;
    const gauge = hud.el.querySelector<HTMLElement>('.gp-box')!;
    const said = (): string => hud.el.querySelector('.gp-say')!.textContent!;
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
    expect(said()).toContain('Roll forward');
    expect(revs.hidden).toBe(true);

    me.health.parts.frontWing = 0;
    const list = jobs(me.health);
    const late = lateFor(1.1);
    const total = late + stopTime(list);
    me.pit = { phase: 'stop', left: total - 0.5, total, jobs: list, off: 1.1, late, held: false };
    hud.update(s, 11);
    expect(said()).toContain(`1.1 m long: +${late.toFixed(1)} s`);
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
    me.pit.left = HOME + 0.1;
    hud.update(s, 12.5);
    expect(revs.hidden).toBe(false);
    // Everything is done and the board is still down: it says for whom.
    me.pit.left = 0.24;
    me.pit.held = true;
    me.pit.wait = { by: 3, time: 0.1, past: [] };
    hud.update(s, 13);
    expect(done()).toEqual(['Tyres', 'Front wing']);
    expect(said()).toContain(s.cars[3].entry.driver.name.split(' ').at(-1)!);
    me.pit.phase = 'out';
    hud.update(s, 14);
    expect(gauge.hidden).toBe(true);
    expect(said()).toBe('');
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
      hud.bind(s, null);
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
    hud.bind(s, s.cars[them].entry.driver.id);
    const fore = hud.el.querySelector<HTMLElement>('.gp-fore')!;
    const row = (k: number) => [...hud.el.querySelectorAll('.gp-tower p')].find(p => p.textContent!.includes(s.cars[k].entry.driver.short))!;
    let t = 10;
    // Nobody has stopped: there is nothing to foretell.
    hud.update(s, t);
    expect([fore.hidden, hud.el.querySelectorAll('.done').length]).toEqual([true, 0]);
    me.stops = 1;
    for (let k = 0; k < 30; k++) hud.update(s, (t += 0.2));
    expect(fore.hidden).toBe(false);
    expect(fore.textContent).toBe('P1');
    expect(hud.el.querySelector('.gp-tower .me')!.className).toContain('done');
    expect(row(them).className).not.toContain('done');
    s.cars[them].pit = { phase: 'stop', left: 3, total: 4, jobs: [{ part: 'tyres', seconds: 4 }], off: 0, late: 0, held: false };
    hud.update(s, (t += 1));
    expect(row(them).textContent).toContain('PIT');
    expect(hud.el.querySelector('.gp-strip .foe')!.textContent).toContain('PIT');
    // Whoever is raced to the exit has that in their row in place of the gap.
    s.cars[them].pit = null;
    s.duel = { car: them, by: -0.6, first: false };
    hud.update(s, (t += 1));
    expect(row(them).textContent).toMatch(/\u22120\.6$/);
    expect(row(them).className).toContain('behind');
    // Up the lane it is a figure in their row; a word only once the two are on the same piece of road.
    expect(hud.el.querySelector('.gp-say')!.textContent).toBe('');
    // In the pits it says where the car will come out, as the forecast has it.
    s.duel = null;
    me.pit = { phase: 'stop', left: 3, total: 4, jobs: [{ part: 'tyres', seconds: 4 }], off: 0, late: 0, held: false };
    const L = s.track.length;
    putOnTrack(s.track, me, 5, 20);
    me.dist = L + 5;
    for (let k = 0; k < 5; k++) hud.update(s, (t += 0.2));
    expect(fore.textContent).toBe(`Out P${forecast(s)!.place}`);
  });

  it('says what a visit was worth part by part', () => {
    const visit = { from: 0, time: 23.41, wait: 0, plain: true, served: true, marks: { line: 'fair', box: 'bad', away: 'fair', exit: 'good' }, cost: { line: 0.2, box: 0.44 }, way: 5, helped: false, parts: [9, 5, 9] } as Visit;
    const chips = (v: Visit): string[] => markChips(STRINGS.en, v).map(q => q.textContent!.replace(/:.*/, ''));
    // Where it is known how much, that and no sign; and a sign where it is not.
    expect(chips(visit)).toEqual(['Line +0.2', 'Box +0.4', '\u2013Getaway', '\u2713Exit']);
    // Nothing wrong at the line and yet slow to it: that is where the time went, and it is told in place of the line.
    expect(chips({ ...visit, marks: { ...visit.marks, line: 'good' }, cost: { line: 0, box: 0, way: 0.71 } })[0]).toBe('Way in +0.7');
    expect(chips({ ...visit, marks: { ...visit.marks, line: 'good' }, cost: { line: 0, box: 0, way: 0.2 } })[0]).toBe('\u2713Line');
  });

  it('lights the place up as it changes, and takes back what is no longer so', () => {
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1, toll: 'tyres' });
    const hud = createHud(STRINGS.en);
    hud.bind(s, null);
    s.phase = 'live';
    hud.update(s, 10);
    const n = hud.el.querySelector('.gp-place b')!;
    const boost = hud.el.querySelector('.boost')!;
    hud.flash('place', true);
    hud.flash('boost', false);
    hud.update(s, 10.5);
    expect([n.className, boost.className]).toEqual(['lit up', 'boost lit down']);
    hud.update(s, 11.3);
    expect([n.className, boost.className]).toEqual(['', 'boost']);
    // The time of a stop stands beside the clock for a moment, and in the middle there is nothing.
    hud.note('3.92 s', 'good', 3);
    hud.update(s, 13);
    expect(hud.el.querySelector('.gp-lap .good')!.textContent).toBe('3.92 s');
    hud.update(s, 14.4);
    expect(hud.el.querySelector('.gp-lap b')!.textContent).toBe('');
    hud.tell('answer', 'one');
    hud.tell('news', 'two');
    hud.unsay('answer');
    hud.update(s, 14.5);
    expect(hud.el.querySelector('.gp-say')!.textContent).toBe('two');
  });

  it('strikes the clock through from the moment a timed lap is lost, and stands at the time of a good one', () => {
    const s = createSession(buildTrack('monza'), { mode: 'trial', laps: 3, entries: entriesOf(newCareer()).filter(e => e.player), difficulty: 'rookie', seed: 1 });
    const hud = createHud(STRINGS.en);
    hud.bind(s, null, { title: 'Time attack' });
    Object.assign(s, { phase: 'live', time: 40 });
    Object.assign(s.cars[s.player], { lap: 0, lapStart: 0 });
    const clock = hud.el.querySelector('.gp-clock b')!;
    hud.update(s, 1);
    expect([clock.className, clock.textContent]).toEqual(['', '0:40.000']);
    s.cleanLap = false;
    hud.update(s, 1.1);
    expect(clock.className).toBe('lost');
    hud.lap(83.2, 'gold');
    hud.update(s, 2);
    expect([clock.className, clock.textContent]).toEqual(['gold', '1:23.200']);
  });

  it('asks for patience and not for the throttle while a team mate is in the box', () => {
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1, toll: 'tyres' });
    const me = s.cars[s.player];
    const mate = s.cars.find(c => c !== me && c.entry.team === me.entry.team)!;
    const box = boxAt(TEAMS[me.entry.team].rank);
    for (const lang of ['en', 'es', 'cat'] as const) {
      const hud = createHud(STRINGS[lang]);
      hud.bind(s, null);
      s.phase = 'live';
      const gauge = hud.el.querySelector<HTMLElement>('.gp-box')!;
      const [marks] = [...gauge.querySelectorAll<HTMLElement>('.band')];
      putOnTrack(s.track, mate, (s.track.length + box) % s.track.length, laneOffset(s.track, box, box));
      mate.pit = { phase: 'stop', left: 3, total: 5, jobs: [], off: 0, late: 0, held: false };
      putOnTrack(s.track, me, (s.track.length + box - 6) % s.track.length, laneOffset(s.track, box - 6, box));
      Object.assign(me, { boxing: true, vx: 0, lap: 1, pit: { phase: 'in', left: 0, total: 0, jobs: [], off: 0, late: 0, held: false } });
      hud.update(s, 10);
      const said = (): string => hud.el.querySelector('.gp-say')!.textContent!;
      expect(said()).toContain(mate.entry.driver.name.split(' ').at(-1)!);
      // For how much longer, too.
      expect(gauge.querySelector('b')!.textContent).toBe(`3${STRINGS[lang].point}0 s`);
      expect(said()).not.toContain(STRINGS[lang].rollOn);
      expect(marks.hidden).toBe(true);
      // They have gone, and now it is the player who has to move.
      putOnTrack(s.track, mate, (s.track.length + box + 30) % s.track.length, laneOffset(s.track, box + 30, box));
      mate.pit.phase = 'out';
      hud.update(s, 11);
      expect(said()).toContain(STRINGS[lang].rollOn);
      expect(marks.hidden).toBe(false);
    }
  });

  it('shows neutral while the car stands at its box', () => {
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1, toll: 'tyres' });
    const me = s.cars[s.player];
    const hud = createHud(STRINGS.en);
    hud.bind(s, null);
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

  it('counts the stop the rival has still to make into the figure in his row, and has his time at the box there while he is in', () => {
    const entries = entriesOf(newCareer());
    const id = entries.find(e => !e.player)!.driver.id;
    const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries, difficulty: 'rookie', seed: 1, toll: 'tyres', foe: id });
    const [me, foe] = [s.cars[s.player], s.cars[s.foe]];
    const hud = createHud(STRINGS.en);
    hud.bind(s, id);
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
    let clock = 10;
    const look = (): string => {
      // Not everything is written at every frame.
      for (let k = 0; k < 12; k++) hud.update(s, (clock += 0.1));
      const row = hud.el.querySelector('.gp-strip .foe')!;
      return `${row.querySelector('b')!.textContent}${row.classList.contains('net') ? ' net' : ''}${row.classList.contains('slow') ? ' slow' : ''}`;
    };
    expect(look()).toMatch(/^\+[\d.]+ net$/);
    foe.pit = { phase: 'stop', left: 2, total: 5, jobs: [], off: 0, late: 0, held: false, clock: 3.14 };
    expect(look()).toBe('PIT 3.1');
    foe.pit.clock = 4.6;
    expect(look()).toBe('PIT 4.6 slow');
    Object.assign(foe, { pit: null, stops: 1, joined: 99, quickest: 4.6 });
    put(foe, 1900);
    expect(look()).toMatch(/^\+[\d.]+ net$/);
    // Nothing left to come: his row is the gap on the road again.
    s.time = 110;
    expect(look()).toMatch(/^\+[\d.]+$/);
  });
});

describe('the glow for a car that is hard to see', () => {
  const s = createSession(buildTrack('monza'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1 });
  const me = s.cars[s.player];
  const them = s.cars[(s.player + 1) % s.cars.length];
  /** What is lit with that one so many metres behind and to the right, and everybody else a long way off. */
  const lit = (behind: number, right = 3, time = 30, phase: typeof s.phase = 'live'): number[] => {
    Object.assign(s, { time, phase });
    for (const c of s.cars) putOnTrack(s.track, c, 3000, 0);
    putOnTrack(s.track, me, 900, 0);
    putOnTrack(s.track, them, 900 - behind, right);
    return [...glowing(s)];
  };

  it('comes with a nose at the rear wheels and not before, at half strength, on the side it is on', () => {
    expect(lit(26)).toEqual([0, 0, 0]);
    expect(lit(8.5)).toEqual([0, 0, 0]);
    expect(lit(6)[2]).toBeGreaterThan(0.1);
    expect(lit(6)[2]).toBeLessThan(0.4);
    expect(lit(3)).toEqual([0, 0, 0.5]);
    expect(lit(3, -3)).toEqual([0.5, 0, 0]);
    expect(lit(5, 0)[1]).toBeGreaterThan(0);
    expect(lit(-6)).toEqual([0, 0, 0]);
  });

  it('is off on the grid, in the first five seconds and from the flag on', () => {
    expect(lit(3, 3, 0, 'grid')).toEqual([0, 0, 0]);
    expect(lit(3, 3, 4.9)).toEqual([0, 0, 0]);
    expect(lit(3, 3, 5.1)[2]).toBe(0.5);
    me.finished = 200;
    expect(lit(3)).toEqual([0, 0, 0]);
    me.finished = 0;
  });
});
