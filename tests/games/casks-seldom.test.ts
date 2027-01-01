/** What was mended in the pictures of Two Casks after somebody had looked hard at them, and the small things that happen by themselves. */
import { describe, expect, it } from 'vitest';
import { rumour } from '../../src/games/casks/butcher-crowd';
import { turning as hams } from '../../src/games/casks/butcher-room';
import { shadowOf } from '../../src/games/casks/deck';
import { createPassers, ELBOWS } from '../../src/games/casks/passers';
import { CAST, turning } from '../../src/games/casks/people';
import { PLACES } from '../../src/games/casks/places';
import { swell } from '../../src/games/casks/pub';
import { sliding } from '../../src/games/casks/shop';
import { inspector } from '../../src/games/casks/wreck-art';

/** How much of ten minutes something is going on for, in tenths of a second. */
const share = (on: (t: number) => unknown): number => {
  let n = 0;
  for (let i = 1; i <= 6000; i++) if (on(i / 10)) n++;
  return n / 6000;
};

describe('Two Casks: the pictures', () => {
  it('has nobody look one way and, a frame later, the other', () => {
    const look = (clock: number, face: 1 | -1, who = CAST.dolors, x = 700) => turning(who, x, { clock, face });
    look(1, -1);
    const faces = Array.from({ length: 40 }, (_, i) => look(1 + (i + 1) / 60, 1));
    const shut = faces.filter(p => p.shut);
    expect(shut.length).toBeGreaterThan(3);
    expect(shut.length).toBeLessThan(10);
    // Shut on the way, and they open again the other way round.
    expect(faces.findIndex(p => p.face === 1)).toBe(faces.findLastIndex(p => p.shut));
    expect(faces.at(-1)).toEqual({ clock: 1 + 40 / 60, face: 1 });
  });

  it('never turns the two at the bar in the same frame', () => {
    const when = ([[CAST.dolors, 680], [CAST.quim, 590]] as const).map(([who, x]) => {
      turning(who, x, { clock: 9, face: -1 });
      for (let i = 1; i < 60; i++) if (turning(who, x, { clock: 9 + i / 60, face: 1 }).face === 1) return i;
      return -1;
    });
    expect(Math.abs(when[0] - when[1])).toBeGreaterThan(3);
  });

  it('turns them at once where nothing moves', () => {
    expect(turning(CAST.quim, 590, { clock: 0, face: -1 })).toEqual({ clock: 0, face: -1 });
    expect(turning(CAST.quim, 590, { clock: 0, face: 1 })).toEqual({ clock: 0, face: 1 });
  });

  it('leaves the phone and the church door free where nobody is walking', () => {
    for (const [place, id] of [['harbour', 'phone'], ['square', 'church']] as const) {
      const [x, , w] = PLACES[place][id]!.box;
      const door = id === 'church' ? [1120, 1164] : [x, x + w];
      for (const p of createPassers().step(place, 0, true, 60, false)) expect(p.x + ELBOWS < door[0] || p.x - ELBOWS > door[1], `${id} ${p.x}`).toBe(true);
    }
  });

  it('has somebody stop beside whoever stands looking at something, and give it up', () => {
    const walkers = createPassers();
    let looked = 0;
    let turned = 0;
    let most = 0;
    let run = 0;
    for (let i = 1; i < 60 * 240; i++) {
      const at = walkers.step('harbour', i / 60, false, 300, false, 1).find(p => p.looks);
      run = at ? run + 1 : 0;
      most = Math.max(most, run);
      if (at) looked++;
      if (at?.looks === -1) turned++;
    }
    expect(looked).toBeGreaterThan(60);
    expect(turned).toBeGreaterThan(5);
    expect(most / 60).toBeLessThan(3.1);
  });

  it('has whoever was looking get going, legs and all, when there is something on', () => {
    const walkers = createPassers();
    let i = 1;
    while (i < 60 * 240 && !walkers.step('harbour', i / 60, false, 300, false, 1).some(p => p.looks)) i++;
    const was = walkers.step('harbour', ++i / 60, false, 300, false, 1).find(p => p.looks)!;
    expect(was.looks).toBe(1);
    const walked = was.walked;
    for (let n = 0; n < 5; n++) expect(walkers.step('harbour', ++i / 60, false, 300, true, 1).every(p => !p.looks)).toBe(true);
    expect(was.walked).toBeGreaterThan(walked);
  });

  it('has no shadows on deck once the sun is down', () => {
    expect(shadowOf(1000)).toBe(0);
    expect(shadowOf(0)).toBeGreaterThan(0);
  });

  it('has small things happen seldom, and none of them with the clock stopped', () => {
    const quiet: Record<string, (t: number) => unknown> = { rumour: t => rumour(t) !== null, hams: t => hams(t)[1], swell, drawer: sliding, gull: inspector };
    for (const [name, on] of Object.entries(quiet)) {
      if (name !== 'swell') expect(on(0), name).toBeFalsy();
      expect(share(on), name).toBeGreaterThan(0.02);
      expect(share(on), name).toBeLessThan(0.3);
    }
  });

  it('never has the same drawer come out twice running, and always puts it back', () => {
    const outs = Array.from({ length: 12 }, (_, n) => sliding(n * 26 + 22)!);
    outs.slice(1).forEach((d, n) => expect([d.r, d.i]).not.toEqual([outs[n].r, outs[n].i]));
    for (const d of outs) expect(d.out).toBe(3);
    expect(sliding(23.9)!.out).toBe(0);
  });
});
