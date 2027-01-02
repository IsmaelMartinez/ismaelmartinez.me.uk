/** The recorded movement that the people wear after the flag: that the file is sound, that what turns and mirrors it does no more than that, and that it is credited. */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Figure } from '../../src/games/grandprix/gl/figure';
import { ARM, AT, eased, facesOf, LEG, lifts, moment, MOTION_CREDIT, steadies, turnHead, WIDE, type Recorded, type TakeName } from '../../src/games/grandprix/motion';
import { pressed } from '../../src/games/grandprix/ceremony';
import { readFigure } from './grandprix-figures';

let figure: Figure;
let all: [TakeName, Recorded][];
beforeAll(async () => {
  figure = await readFigure();
  all = Object.entries(figure.takes) as [TakeName, Recorded][];
});
/** Where the directions in a moment begin: all but the hips, the ankles and how far out the knees are. */
const WAYS = Array.from({ length: WIDE / 3 }, (_, k) => k * 3).filter(q => q !== AT.hips && (q < AT.legs || (q - AT.legs) % LEG === 6));
const long = (r: ArrayLike<number>, q: number): number => Math.hypot(r[q], r[q + 1], r[q + 2]);
const here = { x: 0, z: 0, a: Math.PI / 2 };
const row = (): Float32Array => new Float32Array(WIDE);

describe('a take', () => {
  it('is six of them, and every moment of each is somebody who stands on the floor', () => {
    expect(all.map(([name]) => name).sort()).toEqual(['greets', 'lifts', 'listens', 'met', 'stands', 'waits']);
    for (const [name, r] of all) for (let k = 0; k < r.count; k++) {
      const m = r.rows.subarray(k * WIDE, (k + 1) * WIDE);
      const where = `${name} ${k}`;
      for (const q of WAYS) expect(Math.abs(long(m, q) - 1), `${where}, ${q}`).toBeLessThan(0.01);
      expect(m[AT.hips + 1] / r.legs, where).toBeGreaterThan(0.75);
      expect(m[AT.hips + 1] / r.legs, where).toBeLessThan(1.06);
      for (const q of [AT.legs, AT.legs + LEG]) {
        expect(m[q + 1], where).toBeGreaterThan(-0.04);
        // No leg is longer than it is.
        expect(Math.hypot(m[q] - m[0], m[q + 1] - m[1], m[q + 2] - m[2]), where).toBeLessThan(r.legs * 1.12);
      }
    }
  });
  it('moves from each of its moments to the next at a pace of a body, the seam of one that goes round included', () => {
    for (const [name, r] of all) for (let k = 1; k < r.count + Number(r.round); k++) for (let q = 0; q < WIDE; q += 3) {
      const [a, b] = [k - 1, k % r.count].map(n => r.rows.subarray(n * WIDE + q, n * WIDE + q + 3));
      // Metres a second for what is a place, and for a way how fast its end goes round at arm's length. Arms are the quickest.
      expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * r.fps, `${name} ${k} ${q}`).toBeLessThan(q >= AT.arms && q < AT.legs ? 16 : 9);
    }
  });
  it('can be done with the other hand, which is its reflection, and twice is as it was', () => {
    const r = figure.takes.stands;
    const [plain, other] = [moment(r, 2.3, here, row()), moment(r, 2.3, { ...here, flip: true }, row())];
    // He looks along z: his left is along x.
    for (let n = 0; n < 2; n++) for (const k of [0, 3, 6, 9]) [-1, 1, 1].forEach((s, e) => expect(other[AT.arms + n * ARM + k + e]).toBeCloseTo(s * plain[AT.arms + (1 - n) * ARM + k + e], 5));
    for (const k of [0, 3, 6]) [-1, 1, 1].forEach((s, e) => expect(other[AT.legs + k + e]).toBeCloseTo(s * plain[AT.legs + LEG + k + e], 5));
  });
  it('is turned and put where he is to stand, and nothing else about it changes', () => {
    const r = figure.takes.waits;
    const [a, b] = [moment(r, 1.1, here, row()), moment(r, 1.1, { x: 3, z: -2, a: 0.4 }, row())];
    for (let q = 0; q < WIDE; q += 3) expect(b[q + 1]).toBeCloseTo(a[q + 1], 5);
    expect(Math.hypot(b[AT.hips] - 3, b[AT.hips + 2] + 2)).toBeCloseTo(Math.hypot(a[0], a[2]), 5);
    expect(Math.sin(facesOf(b) - facesOf(a) - (0.4 - Math.PI / 2))).toBeCloseTo(0, 5);
  });
  it('stands at its end if it does not go round', () => {
    const r = figure.takes.met;
    expect([...moment(r, 99, here, row())]).toEqual([...moment(r, (r.count - 1) / r.fps, here, row())]);
  });
});

describe('a head', () => {
  it('is turned, lifted and steadied without coming off', () => {
    for (let t = 0; t < 7; t += 0.5) {
      const m = moment(figure.takes.stands, t, here, row());
      const was = facesOf(m);
      steadies(m, 0.4);
      const on = Math.atan2(m[AT.chest + 5], m[AT.chest + 3]);
      expect(Math.abs(Math.sin(facesOf(m) - on))).toBeLessThan(Math.abs(Math.sin(was - on)) + 1e-6);
      expect(m[AT.head + 1]).toBeGreaterThan(0.95);
      const before = facesOf(m);
      turnHead(m, 0.3);
      expect(facesOf(m) - before).toBeCloseTo(0.3, 2);
      const chin = m[AT.head + 4];
      lifts(m, 0.2);
      expect(m[AT.head + 4]).toBeGreaterThan(chin + 0.1);
      for (const q of [AT.head, AT.head + 3]) expect(long(m, q)).toBeCloseTo(1, 2);
      expect(m[AT.head] * m[AT.head + 3] + m[AT.head + 1] * m[AT.head + 4] + m[AT.head + 2] * m[AT.head + 5]).toBeCloseTo(0, 2);
    }
  });
});

describe('what goes by it', () => {
  it('sets off and arrives without a jolt', () => {
    expect([eased(1, 2, 0), eased(1, 2, 1), eased(1, 2, 1.5), eased(1, 2, 2), eased(1, 2, 9)]).toEqual([0, 0, 0.5, 1, 1]);
    expect(eased(1, 2, 1.01)).toBeLessThan(1e-4);
  });
  it('has the weight go up in the hands of whoever lifted it, and never down again', () => {
    let was = 0;
    const r = figure.takes.lifts;
    for (let t = 0; t < r.count / r.fps; t += 0.01) {
      const now = pressed(r, t);
      expect(now).toBeGreaterThanOrEqual(was);
      expect(now - was, `at ${t.toFixed(2)}`).toBeLessThan(0.025);
      was = now;
    }
    expect(was).toBeGreaterThan(0.999);
  });
  it('is credited as it asks to be, wherever the others are', () => {
    const read = (file: string): string => readFileSync(new URL(`../../src/games/grandprix/${file}`, import.meta.url), 'utf8').replace(/\s+/g, ' ');
    for (const file of ['CREDITS.md', 'NOTICES.txt']) expect(read(file)).toContain(MOTION_CREDIT);
    expect(MOTION_CREDIT).toContain('mocap.cs.cmu.edu');
    expect(read('screens.ts')).toContain('${T.motionCredit}: ${MOTION_CREDIT}');
  });
});
