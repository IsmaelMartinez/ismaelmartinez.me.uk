/** Eight cars that are eight characters, and no quicker or slower for it than their place in the ranking says. */
import { describe, expect, it } from 'vitest';
import { BASE, driveForce, newBody, newFooting, PLAIN, profileTime, scaleSpec, speedProfile, stepBody, topSpeed, WET_GRIP, type Feel } from '../../src/games/grandprix/car';
import { CIRCUITS, type CircuitId } from '../../src/games/grandprix/circuits';
import { effectsOf, hurtSpec, newCondition } from '../../src/games/grandprix/damage';
import { createSession, tickSession } from '../../src/games/grandprix/race';
import { PLAYER, TEAM_IDS, TEAMS } from '../../src/games/grandprix/teams';
import { specFor, TEMPER } from '../../src/games/grandprix/temper';
import { buildTrack } from '../../src/games/grandprix/track';
import { keyboardDriver } from './grandprix-policies';
import maker from '../../scripts/grandprix/engines.py?raw';

const DT = 1 / 120;
/** A key held for a while and let go of at one speed, as fast as a car turns there. */
function pressed(feel: Readonly<Feel>, wet = 0): { quick: number; beyond: number; whip: number; slip: number } {
  const b = Object.assign(newBody(), { vx: 45, gear: 4 });
  const f = Object.assign(newFooting(), { feel, wet });
  const yaw: number[] = [];
  let slip = 0;
  for (let k = 0; k < 264; k++) {
    stepBody(b, BASE, { steer: k < 144 ? 1 : 0, throttle: 0, brake: 0, boost: false }, f, false, DT);
    b.vx = 45;
    yaw.push(b.r);
    slip = Math.max(slip, Math.abs(Math.atan2(b.vy, b.vx)) * 57.3);
  }
  const held = yaw.slice(110, 144).reduce((a, r) => a + r) / 34;
  return { quick: yaw.findIndex(r => r > 0.9 * held) * DT, beyond: Math.max(...yaw) / held - 1, whip: Math.max(0, -Math.min(...yaw.slice(144))), slip };
}

describe('how the cars answer the hands', () => {
  it('leaves the car of the medals as it was, and the frightened hands one like it', () => {
    expect(TEMPER.albion.feel).toBe(PLAIN);
    expect(TEMPER.tyrone.feel).toBe(PLAIN);
    expect(PLAIN).toEqual({ turn: 1.9, rear: 0.13, settle: 5, front: 1, power: 1, lift: 0 });
  });
  it('is told apart, team from team', () => {
    const [plain, planted, heavy, nervous] = (['albion', 'didcot', 'rossa', 'azur'] as const).map(t => pressed(TEMPER[t].feel));
    expect(planted.beyond).toBeLessThan(plain.beyond * 0.8);
    expect(heavy.quick).toBeGreaterThan(plain.quick + 0.016);
    expect(nervous.beyond).toBeGreaterThan(plain.beyond * 1.15);
    expect(nervous.slip).toBeGreaterThan(plain.slip * 1.25);
  });
  it('and none of them is more than a pair of hands can hold', () => {
    for (const id of TEAM_IDS) {
      const { whip, slip } = pressed(TEMPER[id].feel);
      expect(slip, id).toBeLessThan(2.7);
      expect(whip, id).toBeLessThan(0.28);
    }
  });
  it('is one and the same car in the rain, to the last digit', () => {
    const plain = pressed(PLAIN, 1);
    for (const id of TEAM_IDS) {
      expect(pressed(TEMPER[id].feel, 1), id).toEqual(plain);
      expect(specFor(id, true), id).toEqual(scaleSpec(BASE, TEAMS[id].power, TEAMS[id].grip * WET_GRIP));
    }
  });
  it('is the car the player is sitting in that is stepped', () => {
    const t = buildTrack('montmelo');
    const lapped = (team: 'albion' | 'rossa'): number => {
      const s = createSession(t, { mode: 'trial', laps: 1, entries: [{ driver: PLAYER, team, player: true }], difficulty: 'rookie', seed: 1 });
      const me = s.cars[0];
      me.vx = 40;
      for (let k = 0; k < 24; k++) tickSession(s, { steer: 1, throttle: 0, brake: 0, boost: false }, DT);
      return me.r / me.vx;
    };
    expect(lapped('rossa')).toBeLessThan(lapped('albion') * 0.93);
  });
});

describe('what each is good at', () => {
  it('is paid for: no lap of any circuit moves by more than 0.15 per cent', () => {
    for (const c of Object.keys(CIRCUITS) as CircuitId[]) {
      const t = buildTrack(c);
      for (const id of TEAM_IDS) {
        const was = profileTime(t, speedProfile(t, scaleSpec(BASE, TEAMS[id].power, TEAMS[id].grip)));
        expect(Math.abs(profileTime(t, speedProfile(t, specFor(id, false))) / was - 1), `${id} at ${c}`).toBeLessThan(0.0015);
      }
    }
  });
  it('is to be felt: a V8 out of a hairpin, and the long engine at the end of a straight', () => {
    const plain = (id: 'verdant' | 'rossa') => scaleSpec(BASE, TEAMS[id].power, TEAMS[id].grip);
    expect(driveForce(specFor('verdant', false), 27)).toBeGreaterThan(driveForce(plain('verdant'), 27) * 1.05);
    expect(driveForce(specFor('rossa', false), 27)).toBeLessThan(driveForce(plain('rossa'), 27) * 0.97);
    const top = (id: 'verdant' | 'rossa'): number => topSpeed(specFor(id, false)) / topSpeed(plain(id));
    expect(top('rossa')).toBeGreaterThan(1);
  });
  it('makes no difference to a getaway, in the pits or off the grid', () => {
    for (const id of TEAM_IDS) expect(driveForce(specFor(id, false), 17) / specFor(id, false).grip, id).toBeCloseTo(driveForce(BASE, 17) / BASE.grip, 9);
  });
  it('is not lost with the first knock', () => {
    const hurt = hurtSpec(specFor('rossa', false), effectsOf(newCondition()));
    expect([hurt.low, hurt.top]).toEqual([-0.05, 0.03]);
  });
  it('is the same for the car that is driven as for the one that is reckoned with', () => {
    // Out of the same corner on the same throttle, the wheels straight: what is on paper is what the tyres do.
    const gains = (id: 'verdant' | 'rossa'): number => {
      const b = Object.assign(newBody(), { vx: 24, gear: 2 });
      const spec = specFor(id, false);
      for (let k = 0; k < 60; k++) stepBody(b, spec, { steer: 0, throttle: 1, brake: 0, boost: false }, newFooting(), false, DT);
      return b.vx - 24;
    };
    expect(gains('verdant')).toBeGreaterThan(gains('rossa') * 1.04);
  });
});

it('can be driven by somebody at a keyboard, the nervous one as well', () => {
  const t = buildTrack('suzuka');
  const laps = (team: 'albion' | 'azur'): number => {
    const all: number[] = [];
    for (let n = 1; n < 10; n++) {
      const s = createSession(t, { mode: 'quali', laps: 1, entries: [{ driver: PLAYER, team, player: true }], difficulty: 'rookie', seed: 1 });
      const bot = keyboardDriver({ lag: 0.2, tap: 0.11, pace: 0.9, hold: 0.4, seed: n * 97 });
      for (let k = 0; k < 30000 && s.phase !== 'done'; k++) tickSession(s, bot(s), DT);
      all.push(s.cars[0].bestLap / profileTime(t, s.cars[0].profile));
    }
    return all.sort((a, b) => a - b)[4];
  };
  expect(laps('azur')).toBeLessThan(laps('albion') * 1.02);
});

describe('their voices', () => {
  it('are eight, and those who share an engine are a good way apart', () => {
    for (const a of TEAM_IDS) for (const b of TEAM_IDS) {
      if (a >= b || TEAMS[a].engine !== TEAMS[b].engine) continue;
      expect(Math.abs(TEMPER[a].voice.pitch - TEMPER[b].voice.pitch), `${a} and ${b}`).toBeGreaterThan(0.018);
      expect(Math.abs(TEMPER[a].voice.body - TEMPER[b].voice.body), `${a} and ${b}`).toBeGreaterThanOrEqual(0.5);
    }
  });
  it('rise with the number of cylinders', () => {
    const of = (n: number): number[] => TEAM_IDS.filter(t => TEAMS[t].engine === n).map(t => TEMPER[t].voice.pitch);
    expect(Math.max(...of(8))).toBeLessThan(Math.min(...of(10)));
    expect(Math.max(...of(10))).toBeLessThan(Math.min(...of(12)));
  });
  it('and the V12 is cut the brighter of the two that come of one recording', () => {
    const row = (n: number): number[] => maker.match(new RegExp(`\\n    ${n}: \\[([^\\]]+)\\]`))![1].split(',').map(Number);
    const [ten, twelve] = [row(10), row(12)];
    // From 1800 to 4800 Hz.
    for (const k of [7, 8, 9, 10]) expect(twelve[k] - ten[k]).toBeGreaterThanOrEqual(3);
  });
});
