import { describe, expect, it } from 'vitest';
import { createRig } from '../../src/games/grandprix/gl/camera';
import { mendsAt } from '../../src/games/grandprix/story';
import { createSession, lateFor, tickSession } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { lineDriver } from './grandprix-policies';
import { buildTrack } from '../../src/games/grandprix/track';
import { NOTHING, VISOR, VISOR_AT, WIPES, LID, BEAT, BOX, along, AWAY, braces, CLEAR, countOf, CREW, crumpled, faceOf, glanceOf, GUN, heldAt, HUBS, hung, JACK, lets, lever, luckOf, MANNERS, moodOf, moved, NOSE, OFF, ON, on, RATCHET, REACH, resting, RUN, scene, seconds, shoulder, shoved, stand, TAIL, THERE, tilt, walk, WATCH, wheelwork, wingTimes, type Man, type Mood, type P3, type Piece, type Prop, type Scene, type State, type Stop } from '../../src/games/grandprix/change';
import { jobs, newCondition, planOf, stopTime, WHEELS, type Part } from '../../src/games/grandprix/damage';

const CORNERS = [{ rear: false, y: 0.325, r: 0.325, half: 0.16 }, { rear: true, y: 0.335, r: 0.335, half: 0.225 }];
const STEP = 1 / 120;

/** How far a point is inside an upright wheel: positive is through the rubber. */
const inside = (p: P3, at: P3, r: number, half: number): number => Math.min(r - Math.hypot(p[0] - at[0], p[1] - at[1]), half - Math.abs(p[2] - at[2]));

describe.each(CORNERS)('a wheel change (rear: $rear)', ({ rear, y, r, half }) => {
  const up = (e: number): number => y + (e > 0.7 ? 0.075 : 0);
  const at = (e: number, state: State = 'fine') => wheelwork(e, e, state, rear, up(e), r, half);

  it('hands over from the car to the crew and back in the same place', () => {
    const off = at(OFF + 1e-4);
    const back = at(ON - 1e-4);
    expect(at(OFF - 1e-4).old).toBeNull();
    for (const w of [off.old!, back.fresh!.at]) expect(Math.hypot(w[0], w[1] - y - 0.075, w[2])).toBeLessThan(0.002);
    expect(back.fresh!.turn).toBeCloseTo(0, 3);
    expect(at(ON + 1e-4).fresh).toBeNull();
    expect(at(1.5, 'gone').old).toBeNull();
  });

  it('never puts one wheel through the other, or the gun through either', () => {
    for (let e = 0.4; e < 4.4; e += STEP) {
      const c = at(e);
      const fresh = c.fresh?.at;
      if (c.old && fresh) {
        const apart = Math.max(Math.abs(c.old[2] - fresh[2]) - 2 * half, Math.hypot(c.old[0] - fresh[0], c.old[1] - fresh[1]) - 2 * r);
        expect(apart, `wheels at ${e.toFixed(2)}`).toBeGreaterThan(-0.001);
      }
      for (const w of [c.old, fresh, e > OFF && e < ON ? null : ([0, up(e), 0] as P3)]) {
        if (!w) continue;
        for (let k = -GUN.nose; k <= GUN.tail; k += 0.05) {
          const p: P3 = [c.gun.at[0] + Math.sin(c.gun.turn) * k, c.gun.at[1] + Math.sin(c.gun.tip) * k, c.gun.at[2] + Math.cos(c.gun.turn) * Math.cos(c.gun.tip) * k];
          // The socket belongs in the dish of the wheel, on the nut and nowhere else.
          if (Math.hypot(p[0] - w[0], p[1] - w[1]) < 0.02 && p[2] - w[2] > half * 0.7) continue;
          expect(inside(p, w, r + GUN.r * 0.8, half - 0.05), `gun at ${e.toFixed(2)}`).toBeLessThan(0.001);
        }
      }
    }
  });

  it('keeps every hand on the outside of the rubber', () => {
    for (let e = 0.6; e < 2.9; e += STEP) {
      const c = at(e);
      for (const [who, wheel, turn] of [[c.puller, c.old, 0], [c.fitter, c.fresh?.at, c.fresh?.turn ?? 0]] as const) {
        // As the wheel has it, which may be turned a little; and a hand that is half closed is a few millimetres further out than where it is asked to be.
        for (const h of who.hands ?? []) if (wheel) {
          const [x, z] = [h[0] - wheel[0], h[2] - wheel[2]];
          const own: P3 = [wheel[0] + x * Math.cos(turn) + z * Math.sin(turn), h[1], wheel[2] - x * Math.sin(turn) + z * Math.cos(turn)];
          expect(inside(own, wheel, r, half), `at ${e.toFixed(2)}`).toBeLessThan(0.005);
        }
      }
    }
  });
});

// ---- the whole stop ------------------------------------------------------------

it('closes the hands over a tyre that is still on the car', () => {
  for (const e of [0.5, 0.7, 0.9]) {
    const s = scene({ e, T: 4.4, plan: NOTHING, dx: 0, dz: 0, togo: 0, go: 0, held: false, now: e });
    const on = s.asks.flatMap(m => [m.left, m.right].map((h, n) => ({ h, grip: m.grip![n] }))).filter(({ h }) => h && HUBS.some(([x, y, z]) => Math.abs(h[2] - z) < 0.2 && Math.abs(Math.hypot(h[0] - x, h[1] - y) - y) < 0.03));
    expect(on.length, `at ${e}`).toBeGreaterThanOrEqual(4);
    for (const { grip } of on) expect(grip, `at ${e}`).toBeGreaterThan(0.45);
  }
});

it('sees an old rear wing up on its end by both ends, and not with one of them stood by', () => {
  const plan = { ...NOTHING, rear: 'bent' as const };
  const asks = (e: number): Scene => scene({ e, T: 7.1, plan, dx: 0, dz: 0, togo: 0, go: 0, held: false, now: e });
  let level = 9;
  for (let e = 1.3; e < 2.32; e += 0.02) {
    const s = asks(e);
    const wing = s.wings.tail.old!;
    // The end on the lane's side, wherever it has got to, and the nearest hand of all to it.
    const [low, high] = [on(wing, [0, -0.41, -0.51]), on(wing, [0, 0.3, -0.51])];
    level = high[1] - low[1];
    const near = Math.min(...s.asks.flatMap(m => [m.left, m.right]).map(h => (h ? Math.min(...[0, 0.3, 0.6, 1].map(k => Math.hypot(...h.map((v, n) => v - low[n] - (high[n] - low[n]) * k)))) : 9)));
    expect(near, `at ${e.toFixed(2)}`).toBeLessThan(0.3);
  }
  // By then it is well on its way over.
  expect(level).toBeLessThan(0.55);
});

/** What there is of either wing, as boxes from its middle: planes, flaps, end plates and the skids below them. */
const BOXES: Record<'nose' | 'tail', number[][]> = {
  nose: [[-0.05, -0.12, -0.75, 0.3, -0.07, 0.75], [-0.28, -0.08, -0.62, -0.02, 0.11, -0.14], [-0.28, -0.08, 0.14, -0.02, 0.11, 0.62], [-0.2, -0.15, 0.745, 0.35, -0.02, 0.76], [-0.2, -0.15, -0.76, 0.35, -0.02, -0.745]],
  tail: [[-0.3, 0.04, -0.5, 0.2, 0.1, 0.5], [-0.31, 0.1, -0.5, -0.02, 0.3, 0.5], [-0.31, -0.405, 0.49, 0.3, 0.33, 0.51], [-0.31, -0.405, -0.51, 0.3, 0.33, -0.49]]
};
/** And what is left of one that was torn off: the middle of it in front, an end plate and a piece of plane behind. */
const LEFT: typeof BOXES = {
  nose: [[-0.05, -0.12, -0.12, 0.3, -0.07, 0.34], [-0.28, -0.08, 0.14, -0.02, 0.11, 0.3]],
  tail: [[-0.3, 0.04, 0.12, 0.2, 0.1, 0.5], [-0.31, 0.1, 0.2, -0.02, 0.3, 0.5], [-0.31, -0.405, 0.49, 0.3, 0.33, 0.51]]
};
const NAMES = ['nose', 'tail'] as const;
/** Where they are fastened, for a hand to be busy at with no wing there. */
const MOUNTS: Record<'nose' | 'tail', P3[]> = { nose: [[2.2, 0.25, 0.09], [2.2, 0.25, -0.09]], tail: [[-2.1, 0.42, 0.53], [-2.1, 0.42, -0.53]] };
const gap = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** A point as the wing has it, which is `on` the other way about. */
function off(p: Piece, v: P3): P3 {
  const [x, y, z] = [v[0] - p[0], v[1] - p[1], v[2] - p[2]];
  const [x1, z1] = [x * Math.cos(p[3]) - z * Math.sin(p[3]), x * Math.sin(p[3]) + z * Math.cos(p[3])];
  const [y1, z2] = [y * Math.cos(p[4]) + z1 * Math.sin(p[4]), -y * Math.sin(p[4]) + z1 * Math.cos(p[4])];
  return [x1 * Math.cos(p[5]) + y1 * Math.sin(p[5]), -x1 * Math.sin(p[5]) + y1 * Math.cos(p[5]), z2];
}
const toWing = (k: 'nose' | 'tail', p: Piece, v: P3, boxes = BOXES): number => {
  const q = off(p, v);
  return Math.min(...boxes[k].map(b => Math.hypot(...[0, 1, 2].map(i => Math.max(b[i] - q[i], 0, q[i] - b[i + 3])))));
};
/** How far a point is from a wheel, less than nothing inside it. */
const toWheel = (w: { at: P3; turn: number; tip: number; r: number; half: number }, v: P3): number => {
  const tip = (w.tip * Math.PI) / 2;
  const d = [v[0] - w.at[0], v[1] - w.at[1], v[2] - w.at[2]];
  const out = d[0] * Math.cos(w.turn) * Math.cos(tip) - d[1] * Math.sin(tip) + d[2] * Math.sin(w.turn) * Math.cos(tip);
  return Math.max(Math.sqrt(Math.max(0, d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - out ** 2)) - w.r, Math.abs(out) - w.half);
};
/** Somebody from the hips to the head, as balls. */
function trunk(m: Man): [P3, number][] {
  const s = shoulder(m, 1).map((v, i) => (v + shoulder(m, -1)[i]) / 2) as P3;
  const back = 0.12 * Math.min(1, Math.max(0, (0.86 - m.hip) / 0.35));
  const hips: P3 = [m.x - Math.cos(m.a) * back, m.hip, m.z - Math.sin(m.a) * back];
  const nod = 0.2 * Math.sin(m.lean * 1.1) + 0.05;
  return [...[0, 0.33, 0.67, 1].map(q => [hips.map((v, i) => v + (s[i] - v) * q) as P3, 0.11] as [P3, number]), [[s[0] + Math.cos(m.a) * nod, s[1] + 0.24 * Math.cos(m.lean * 1.1) + 0.02, s[2] + Math.sin(m.a) * nod], 0.12]];
}
function jackPoints(j: Prop): P3[] {
  const [c, s] = [Math.cos(j.turn), Math.sin(j.turn)];
  const along = (x: number, y: number, z: number): P3 => [j.at[0] + c * x - s * z, y, j.at[2] + s * x + c * z];
  const list: P3[] = [-0.15, 0, 0.15].map(z => lever(j, z));
  for (let q = 0; q < JACK.long; q += 0.12) list.push(along(JACK.pivot[0] + Math.cos(j.tip + JACK.bend) * q, JACK.pivot[1] + Math.sin(j.tip + JACK.bend) * q, 0));
  for (const x of [-0.18, 0.1, 0.38]) for (const z of [-0.14, 0.14]) list.push(along(x, 0.06, z));
  return list;
}

/** How far a car has got that long after it was let go. */
const went = (since: number): number => 3.2 * Math.max(0, since) ** 2;

type Broken = Partial<Record<Part, number>>;
const STOPS: [string, Broken, number, number?][] = [
  ['tyres alone', {}, 0], ['a front wing gone', { frontWing: 0 }, 0], ['a front wing bent', { frontWing: 0.2 }, 0], ['a rear wing gone', { rearWing: 0 }, 0], ['a rear wing bent', { rearWing: 0.2 }, 0],
  ['an engine to see to', { engine: 0.3 }, 0], ['an engine to see to and a front wing gone', { engine: 0.3, frontWing: 0 }, 0],
  ['an engine to see to and a rear wing bent', { engine: 0.3, rearWing: 0.2 }, 0],
  ['everything at once', { frontWing: 0.2, rearWing: 0.2, engine: 0.3, fl: 0.3, fr: 0, rl: 0.3, rr: 0 }, 0], ['a front wing bent and a corner with it', { frontWing: 0.2, fl: 0.4 }, 0], ['a front wing bent and a wheel gone', { frontWing: 0.2, fr: 0 }, 0], ['a front wing and a wheel gone', { frontWing: 0, fl: 0 }, 0], ['a front wing bent, short of the marks', { frontWing: 0.2 }, -2.6], ['both wings bent, past the marks', { frontWing: 0.2, rearWing: 0.2 }, 1.5],
  // Every way the corners share the work out between them.
  ...[1, 2, 3].flatMap(luck => [['tyres alone', {}], ['both wings bent', { frontWing: 0.2, rearWing: 0.2 }], ['an engine to see to and a front wing gone', { engine: 0.3, frontWing: 0 }]].map(([name, broken]) => [`${name}, shared out otherwise (${luck})`, broken, 0, luck] as [string, Broken, number, number])),
  // From four on they are the same again with a nut that takes the gun twice.
  ...[4, 5, 6, 7].map(luck => [`tyres alone and a nut that takes the gun twice (${luck})`, {}, 0, luck] as [string, Broken, number, number])
];
const snagged = (luck = 0): number => (luck > 3 ? countOf(luck).indexOf(4) : -1);

/** Plays one from before the car is there until it is away, and writes down whatever is wrong with it. */
function watch(broken: Broken, dx: number, luck = 0) {
  const c = newCondition();
  Object.assign(c.parts, broken);
  const plan = planOf(c);
  const T = stopTime(jobs(c));
  const mends = mendsAt({ phase: 'stop', left: T, total: T, jobs: jobs(c), off: 0, late: 0, held: false }, plan);
  const seen = { through: new Set<string>(), close: 9, packed: 9, pair: '', reach: 0, far: '', who: '', still: new Set<string>(), loose: new Set<string>(), carried: 0, empty: new Set<string>(), jumps: new Set<string>(), idle: { nose: 0, tail: 0 }, inTheWay: new Set<string>(), pins: new Set<string>(), last: { nose: 0, tail: 0 }, reached: { nose: 0, tail: 0 }, T };
  const men = Array.from({ length: CREW }, (_, i) => stand(i));
  const states = { nose: plan.front, tail: plan.rear };
  const dt = 1 / 60;
  let was: { s: Scene; men: Man[] } | null = null;
  // Where everybody was, and since when they have hardly moved from it.
  const kept: { e: number; of: number[] }[] = [];
  for (let n = 0, e = -3; e < T + 2.6; n++, e += dt) {
    // Coming down the lane until nought, which is time enough to get to their places.
    const o: Stop = { e, T, plan, mends, luck, snag: snagged(luck), dx, dz: 0, togo: Math.max(0, -e * 10) - dx - went(e - T), go: e > T ? 1 : 0, held: false, now: e };
    const s = scene(o);
    walk(men, s.asks, dt);
    if (e < -0.4) continue;
    const at = `at ${e.toFixed(2)}`;
    men.forEach((m, i) => {
      for (const [h, side] of [[m.left, 1], [m.right, -1]] as const) if (h && e > 0 && gap(h, shoulder(m, side)) > seen.reach) [seen.reach, seen.far] = [gap(h, shoulder(m, side)), `${i} ${side > 0 ? 'left' : 'right'} ${at}`];
      for (let k = 0; k < i; k++) {
        const d = Math.hypot(m.x - men[k].x, m.z - men[k].z);
        if (d < seen.close) [seen.close, seen.who] = [d, `${i} and ${k} ${at}`];
        if (e > 0.6 && m.hip < 0.75 && men[k].hip < 0.75 && d < seen.packed) [seen.packed, seen.pair] = [d, `${i} and ${k} ${at}`];
      }
      const of = [m.x, m.hip, m.z, ...(m.left ?? [0, 0, 0]), ...(m.right ?? [0, 0, 0])];
      // The wheels, the wings and the last of the work are watched apart from who is running to it.
      if (!kept[i] || e < 0.6 || [0, 3, 6].some(q => Math.hypot(...[0, 1, 2].map(n => of[q + n] - kept[i].of[q + n])) > 0.03)) kept[i] = { e, of };
      else if (e - kept[i].e > 1.6 && e < T) seen.still.add(`${i} ${at}`);
      if ((e < 0 || (e > T - CLEAR && e < T + 1.5)) && Math.abs(m.z) < 1.3 && m.x > -3 && m.x < 7) seen.inTheWay.add(`${i} ${at}`);
      if (!was) return;
      const b = was.men[i];
      if (Math.hypot(m.x - b.x, m.z - b.z) / dt > RUN * 1.06) seen.jumps.add(`${i} runs ${at}`);
      if (Math.abs(m.hip - b.hip) / dt > 3 || Math.abs(m.lean - b.lean) / dt > 9) seen.jumps.add(`${i} bends ${at}`);
    });
    // Neither end is in the air without its jack under it.
    s.jacks.forEach((j, k) => s.lift[k] > 0.03 && (Math.abs(j.at[2]) > 0.05 || Math.abs(Math.abs(j.at[0]) - 2.35) > 0.15) && seen.jumps.add(`${k ? 'rear' : 'front'} end up by itself ${at}`));
    for (const k of NAMES) {
      if (states[k] === 'fine') continue;
      const w = s.wings[k];
      const own: Piece = [...(k === 'nose' ? NOSE : TAIL), 0, 0, 0].map((v, i) => (i === 1 ? v + s.lift[k === 'nose' ? 0 : 1] : i === 5 ? tilt(s.lift) : v));
      const hands = men.flatMap(m => [m.left, m.right].filter(h => h !== null));
      const before = was?.s.wings[k];
      const speed = (a?: Piece | null, b?: Piece | null): number => (a && b ? Math.max(...[-0.5, 0.5].map(z => gap(on(a, [0.2, 0, z]), on(b, [0.2, 0, z])))) / dt : 0);
      let busy = hands.some(h => MOUNTS[k].some(p => gap(p, h) < 0.2)) || (w.car !== 'gone' && hands.some(h => toWing(k, own, h) < 0.08));
      for (const [name, p, q] of [['old', w.old, before?.old], ['new', w.fresh, before?.fresh]] as const) {
        if (!p) continue;
        const v = speed(p, q);
        if (v > 4.6) seen.jumps.add(`${name} ${k} ${at}`);
        const held = hands.filter(h => toWing(k, p, h, name === 'old' && states[k] === 'gone' ? LEFT : BOXES) < 0.08).length;
        // Off the car and on the move, the front one lies on two hands, against the underside of it and somewhere along its chord, or is held by its ends.
        if (k === 'nose' && (name === 'new' || states[k] === 'bent') && v > 0.2 && p[1] > 0.85 && gap(p, own) > 0.9) {
          seen.carried++;
          const under = hands.filter(h => {
            const [x, y, z] = off(p, h);
            return x > -0.2 && x < 0.35 && Math.abs(z) < 0.79 && (Math.abs(z) > 0.73 ? Math.abs(y + 0.05) < 0.1 : x > -0.02 && Math.abs(y + 0.125) < 0.025);
          });
          if (under.length < 2) seen.loose.add(`${name} ${k} ${at}`);
        }
        // It moves only in somebody's hands.
        if (v > 0.02 && !held) seen.empty.add(`${name} ${k} ${at}`);
        if (v > 0.2 && held) busy = true;
      }
      // From when they can start to the last time anybody touches it.
      if (busy) {
        seen.idle[k] = Math.max(seen.idle[k], e - Math.max(0, seen.last[k]));
        seen.last[k] = e;
      }
      if (w.car === 'fine' && was?.s.wings[k].car !== 'fine' && e > 1) seen.reached[k] = e;
      if (w.car !== 'gone') MOUNTS[k].forEach((p, i) => s.tools.some(t => t.runs > 0.9 && gap([p[0], p[1] + own[1] - (k === 'nose' ? NOSE : TAIL)[1], p[2]], t.pin) < 0.03 && Math.abs(gap(t.pin, men[t.who][t.hand] ?? [9, 9, 9]) - RATCHET) < 0.03) && seen.pins.add(`${k} ${seen.reached[k] ? 'done up' : 'undone'} ${i}`));
      // Handed over from the car, and back to it, where it sits there.
      for (const [p, so] of [[w.old, (before?.car === 'bent' || before?.car === 'torn') && !before.old], [before?.fresh, w.car === 'fine' && before?.car !== 'fine']] as const) if (p && so && gap(p, own) > 0.06) seen.jumps.add(`${k} ${at}`);
    }
    was = { s, men: men.map(m => ({ ...m })) };
    if (n % 3) continue;

    const wheels = s.wheels.flatMap((w, i) => {
      const size = i > 1 ? { r: 0.335, half: 0.225 } : { r: 0.325, half: 0.16 };
      const own = !w.off && !(plan.wheels[i] === 'gone' && e < 1) ? [{ at: [HUBS[i][0], HUBS[i][1] + s.lift[i > 1 ? 1 : 0] * 0.75, HUBS[i][2]] as P3, turn: (Math.sign(HUBS[i][2]) * Math.PI) / 2, tip: 0, name: `car's ${WHEELS[i]}` }] : [];
      return [...own, ...(w.old ? [{ ...w.old, name: `old ${WHEELS[i]}` }] : []), ...(w.fresh ? [{ ...w.fresh, name: `new ${WHEELS[i]}` }] : [])].map(v => ({ ...v, ...size }));
    });
    const poles = s.jacks.flatMap(jackPoints);
    const bodies = men.map(trunk);
    bodies.forEach((b, i) => {
      for (const w of wheels) if (b.some(([v, r]) => toWheel(w, v) < r - 0.05)) seen.through.add(`${i} and ${w.name} ${at}`);
      if (b.some(([v, r]) => poles.some(p => gap(p, v) < r - 0.02) && i !== 12 && i !== 13)) seen.through.add(`${i} and a jack ${at}`);
    });
    for (const k of NAMES) {
      const w = s.wings[k];
      for (const [name, p] of [['old', w.old], ['new', w.fresh]] as const) {
        if (!p) continue;
        const boxes = name === 'old' && plan[k === 'nose' ? 'front' : 'rear'] === 'gone' ? LEFT : BOXES;
        const points = boxes[k].flatMap(b => [0, 0.25, 0.5, 0.75, 1].flatMap(q => [0, 1].flatMap(x => [0, 1].map(y => on(p, [b[x * 3], b[1 + y * 3], b[2] + (b[5] - b[2]) * q])))));
        if (points.some(v => v[1] < -0.01)) seen.through.add(`${name} ${k} and the ground ${at}`);
        for (const x of wheels) if (points.some(v => toWheel(x, v) < -0.01)) seen.through.add(`${name} ${k} and ${x.name} ${at}`);
        if (poles.some(v => toWing(k, p, v, boxes) < 0.01)) seen.through.add(`${name} ${k} and a jack ${at}`);
        if (name === 'old' && w.fresh && points.some(v => toWing(k, w.fresh!, v) < 0.01)) seen.through.add(`old and new ${k} ${at}`);
        bodies.forEach((b, i) => b.some(([v, r]) => toWing(k, p, v, boxes) < r - 0.04) && seen.through.add(`${name} ${k} and ${i} ${at}`));
      }
    }
  }
  return seen;
}

describe.each(STOPS)('a stop with %s', (_, broken, dx, luck) => {
  const seen = watch(broken, dx, luck);
  const wings = NAMES.filter(k => broken[k === 'nose' ? 'frontWing' : 'rearWing'] !== undefined);

  it('puts nothing through anything, and nobody through anybody', () => {
    expect([...seen.through]).toEqual([]);
    expect(seen.close, seen.who).toBeGreaterThan(0.36);
    // Two who kneel at their work have room for their elbows, and a hand less for a moment where one passes behind the other with a stub.
    expect(seen.packed, seen.pair).toBeGreaterThan(broken.rearWing === 0 ? 0.39 : 0.45);
  });
  it('is somebody at work wherever one looks', () => {
    expect([...seen.still]).toEqual([]);
  });
  it('moves without a jump, and nothing by itself', () => {
    expect([...seen.jumps]).toEqual([]);
    expect([...seen.empty]).toEqual([]);
    expect([...seen.loose]).toEqual([]);
    expect(seen.carried > 60).toBe(broken.frontWing !== undefined);
    expect(seen.reach, seen.far).toBeLessThan(REACH + 0.07);
  });
  it('leaves nobody in the way of the car', () => {
    expect([...seen.inTheWay]).toEqual([]);
    expect(AWAY).toBeGreaterThan(1.3);
  });
  it('takes as long as the work does, and never leaves a wing alone', () => {
    for (const k of wings) {
      expect(seen.idle[k], k).toBeLessThan(0.5);
      expect(seen.reached[k], k).toBeGreaterThan(2);
      expect(seen.last[k], k).toBeGreaterThan(seen.reached[k] + 0.4);
      expect(seen.last[k], k).toBeLessThan(seen.T - CLEAR);
      // Both sides of it, before it comes off and after the new one is on.
      for (const i of [0, 1]) for (const what of ['undone', 'done up']) expect([...seen.pins]).toContain(`${k} ${what} ${i}`);
    }
  });
});

it('comes down on its springs as something heavy does, further than it stands, with its wheels on the ground, and is still before it goes', () => {
  const plan = planOf(newCondition());
  const T = stopTime(jobs(newCondition()));
  for (const k of [0, 1] as const) {
    const lift = (e: number): number => scene({ e, T, plan, dx: 0, dz: 0, togo: 0, go: 0, held: false, now: e }).lift[k];
    let low = 0;
    for (let e = 2.6; e < 3.6; e += 0.005) low = Math.min(low, lift(e));
    expect(low).toBeLessThan(-0.04);
    expect(low).toBeGreaterThan(-0.07);
    expect(Math.abs(lift(T - 0.4))).toBeLessThan(0.004);
    // And up on its jacks it gives as a wheel is driven home.
    const at = Array.from({ length: 100 }, (_, n) => lift(1.9 + n * 0.005));
    expect(Math.max(...at) - Math.min(...at)).toBeGreaterThan(0.003);
  }
  expect([hung(-0.05), hung(0)]).toEqual([0, 0]);
  expect(hung(0.1)).toBeCloseTo(0.075, 5);
});

describe('coming and going', () => {
  it.each(STOPS)('is without a jump of a hand and round one another, for %s', (_, broken, __, luck) => {
    const c = newCondition();
    Object.assign(c.parts, broken);
    const plan = planOf(c);
    const T = stopTime(jobs(c));
    const mends = mendsAt({ phase: 'stop', left: T, total: T, jobs: jobs(c), off: 0, late: 0, held: false }, plan);
    const kept = [0, 1, 2, 3].map(w => !(w % 2) && plan.wheels[w] !== 'gone');
    const men = Array.from({ length: CREW }, (_, i) => stand(i));
    const dt = 1 / 60;
    const [jumps, crossed, clapped] = [new Set<string>(), new Set<string>(), new Set<number>()];
    let [close, placed, home] = [9, -9, 0];
    let who = '';
    let last = 0;
    // Called four seconds out, and watched until they stand by the garage again.
    for (let e = -4; e < T + 11; e += dt) {
      const back = e > T + WATCH;
      const s = back ? resting(e, kept) : scene({ e, T, plan, mends, luck, snag: snagged(luck), dx: 0, dz: 0, togo: Math.max(0, -e * 20) - went(e - T), go: e > T ? 1 : 0, held: false, now: e });
      const was = men.map(m => ({ ...m }));
      walk(men, s.asks, dt);
      men.forEach((m, i) => {
        const at = `${i} at ${e.toFixed(2)}`;
        for (let k = 0; k < i; k++) if (Math.hypot(m.x - men[k].x, m.z - men[k].z) < close) [close, who] = [Math.hypot(m.x - men[k].x, m.z - men[k].z), `${k} and ${at}`];
        if (Math.hypot(m.x - s.asks[i].x, m.z - s.asks[i].z) > 0.05) [placed, home, last] = e < 0 ? [e, home, last] : [placed, e - T, i];
        // As the body has them: whoever runs or turns takes them along.
        const own = (b: Man, h: P3 | null): P3 | null => h && along({ ...b }, { x: 0, z: 0, a: 0 }, h);
        const [l, r2] = [own(m, m.left), own(m, m.right)];
        for (const [h, b] of [[l, own(was[i], was[i].left)], [r2, own(was[i], was[i].right)]]) if (e > T - 0.5 && h && b && gap(h, b) / dt > 5.5) jumps.add(at);
        // Folded arms are over one another by a little; anything more is somebody else's hands.
        if (l && r2 && Math.abs(l[0] - r2[0]) < 0.12 && Math.abs(l[1] - r2[1]) < 0.12 && l[2] - r2[2] > 0.15) crossed.add(at);
        if (e > T + 0.9 && !back && l && r2 && l[1] > 1.25 && r2[1] > 1.25 && gap(l, r2) < 0.3) clapped.add(i);
      });
    }
    expect([...jumps]).toEqual([]);
    expect([...crossed]).toEqual([]);
    expect(close, who).toBeGreaterThan(0.34);
    // In their places little more than a second after the call.
    expect(placed).toBeLessThan(-2.5);
    // Back at a walk, and nobody left standing about.
    expect(home).toBeGreaterThan(WATCH + 1.5);
    expect(home, `${last}`).toBeLessThan(9);
    expect(clapped.size).toBeGreaterThan(1);
    expect(clapped.size).toBeLessThan(6);
  });
});

describe('a car off its marks', () => {
  it.each([[-2.6, 1.8], [-1.8, 1], [1.2, 1], [1.5, 1.8]])('is run to, %f m from them with %f s to spare, and nobody runs into anybody', (dx, late) => {
    const c = newCondition();
    Object.assign(c.parts, { frontWing: 0.2, rearWing: 0.2, engine: 0.3 });
    const plan = planOf(c);
    const men = Array.from({ length: CREW }, (_, i) => stand(i));
    const dt = 1 / 60;
    const hits = new Set<string>();
    let [fastest, close, behind] = [0, 9, 9];
    const knelt: number[] = [];
    const stood = new Map<number, number>();
    for (let e = -late - 2.5; e < 0; e += dt) {
      const here = e >= -late;
      const o: Stop = { e: here ? e : -9, T: 7, plan, dx: here ? dx : 0, dz: 0, had: here ? [0, 0] : undefined, late, togo: Math.max(0, (-late - e) * 8) - dx, go: 0, held: false, now: e };
      const s = scene(o);
      // As `gl/crew.ts` sends them.
      const asks = s.asks.map((a, i) => {
        const [k] = moved(o, late, i, a.x);
        const [left, right] = [a.left, a.right].map(v => v && ([v[0] + k, v[1], v[2]] as P3));
        return { ...a, x: a.x + k, left, right, k };
      });
      const was = men.map(m => [m.x, m.z]);
      walk(men, asks, dt);
      if (!here) {
        men.forEach((m, i) => (knelt[i] = m.hip));
        continue;
      }
      men.forEach((m, i) => {
        if (!stood.has(i) && knelt[i] < 0.66 && m.hip > knelt[i] + 0.05) stood.set(i, e + late);
        fastest = Math.max(fastest, Math.hypot(m.x - was[i][0], m.z - was[i][1]) / dt);
        for (let k = 0; k < i; k++) close = Math.min(close, Math.hypot(m.x - men[k].x, m.z - men[k].z));
      });
      behind = Math.max(...men.map((m, i) => Math.hypot(m.x - asks[i].x, m.z - asks[i].z)));
      const bodies = men.map(trunk);
      s.wheels.forEach((w, n) => {
        const v = w.fresh!;
        const [a, m] = [asks[v.who], men[v.who]];
        const wheel = { at: along(a, m, [v.at[0] + a.k, v.at[1], v.at[2]]), turn: v.turn + m.a - a.a, tip: v.tip, r: 0.33, half: n > 1 ? 0.225 : 0.16 };
        bodies.forEach((b, i) => i !== v.who && b.some(([q, r]) => toWheel(wheel, q) < r - 0.05) && hits.add(`${i} and ${WHEELS[n]} at ${e.toFixed(2)}`));
      });
    }
    // They all see it at once, and it shows at once.
    expect(stood.size).toBeGreaterThan(5);
    for (const [i, at] of stood) expect(at, `${i}`).toBeLessThan(0.45);
    // At a run, and there in time with everything they need.
    expect(fastest).toBeGreaterThan(3.5);
    expect(fastest).toBeLessThan(RUN * 1.06);
    expect(behind).toBeLessThan(0.05);
    expect(close).toBeGreaterThan(0.34);
    expect([...hits]).toEqual([]);
  });
});

/** Everybody, sent to wherever the car stands as `gl/crew.ts` sends them. */
const placed = (o: Stop, s: Scene) => s.asks.map((a, i) => {
  const [x, z] = moved(o, 0, i, a.x);
  const [left, right] = [a.left, a.right].map(v => v && ([v[0] + x, v[1], v[2] + z] as P3));
  return { ...a, x: a.x + x, z: a.z + z, left, right };
});

describe('a car a little off its marks', () => {
  const plan = planOf(newCondition());
  // Short and past, braked for hard and rolled up to gently, and not quite straight.
  it.each([-0.95, -0.75, -0.5, 0.5, 0.75, 0.95].flatMap(dx => [[dx, 8], [dx, 3.5]]))('stops %f m from them, slowing by %f m/s2, with everybody already there', (dx, slows) => {
    const men = Array.from({ length: CREW }, (_, i) => stand(i));
    const dt = 1 / 60;
    const [T, dz] = [4.4, 0.25];
    const o: Stop = { e: -9, T, plan, dx: 0, dz: 0, togo: 99, go: 0, held: false, now: 0 };
    let [fastest, close, inTheWay] = [0, 9, 0];
    for (let e = -4; e < 1.2; e += dt) {
      const v = Math.min(16, Math.max(0, -e * slows));
      const back = v < 16 ? (v * v) / 2 / slows : 256 / 2 / slows + (-e - 16 / slows) * 16;
      o.now = e;
      o.togo = back - dx;
      if (e < 0) braces(o, dx - back, dz, v, v < 16 ? slows : 0, dt);
      else Object.assign(o, { e, dx, dz, had: o.had ?? [o.dx, o.dz] });
      const s = scene(o);
      const asks = placed(o, s);
      const was = men.map(m => [m.x, m.z]);
      walk(men, asks, dt);
      // From the last metres on: before that they run out to their places.
      if (back > 6) continue;
      men.forEach((m, i) => {
        fastest = Math.max(fastest, Math.hypot(m.x - was[i][0], m.z - was[i][1]) / dt);
        if (e < 0 && Math.abs(m.z) < 1.2 && m.x > dx - back - 2.4) inTheWay++;
        for (let k = 0; k < i; k++) close = Math.min(close, Math.hypot(m.x - men[k].x, m.z - men[k].z));
      });
      // The gun is on the nut by now, and so are they at the wheel.
      if (e > 0.5 && e < 0.52) for (const w of [0, 1, 2, 3]) {
        const [m, a] = [men[w * 3], asks[w * 3]];
        expect(Math.hypot(m.x - a.x, m.z - a.z), WHEELS[w]).toBeLessThan(0.06);
        const [gun, hub] = [s.wheels[w].gun.at, HUBS[w]];
        expect(Math.hypot(gun[0] - hub[0], gun[1] - hub[1]), WHEELS[w]).toBeLessThan(0.05);
      }
    }
    expect(fastest).toBeLessThan(RUN * 1.06);
    expect(close).toBeGreaterThan(0.34);
    expect(inTheWay).toBe(0);
  });
});

describe('a car that is slow to leave', () => {
  // At once, after a while, and after so long that the driver must have left the room.
  it.each([0, 1.6, 6, 25])('stands there for another %f s, and nobody walks through it', waits => {
    const plan = planOf(Object.assign(newCondition(), { parts: { ...newCondition().parts, frontWing: 0.2 } }));
    const T = 6.8;
    const men = Array.from({ length: CREW }, (_, i) => stand(i));
    const dt = 1 / 60;
    const o: Stop = { e: 0, T, plan, dx: 0, dz: 0, had: [0, 0], togo: 0, go: 0, held: false, now: 0 };
    let [home, waved, clapped] = [-9, 0, -9];
    for (let real = 0; real < T + waits + 14; real += dt) {
      const x = went(real - T - waits);
      Object.assign(o, { now: real, togo: -x });
      if (real < T) o.e = real;
      else lets(o, dt);
      const back = o.e > T + WATCH;
      if (back && home < 0) home = real - T - waits;
      walk(men, (back ? resting(real, [true, false, true, false]) : scene(o)).asks, dt);
      if (real < T) continue;
      // The board stays up, and the car has all the room it needs.
      expect(o.go).toBe(1);
      men.forEach((m, i) => expect(Math.abs(m.z) > 1.15 || Math.abs(m.x - x) > 2.75, `${i} at ${real.toFixed(2)}`).toBe(true));
      if (x === 0 && men.some(m => m.right && m.right[1] > 1.2 && m.right[0] > m.x + 0.35)) waved++;
      if (x > 0 && clapped < 0 && men.some(m => m.left && m.right && m.left[1] > 1.25 && m.right[1] > 1.25 && gap(m.left, m.right) < 0.3)) clapped = x;
    }
    // Whoever does not go is waved on, and they clap a car that has gone, not one that has yet to.
    expect(waved / 60).toBeGreaterThan(waits > 1 ? 0.3 * waits - 0.4 : -1);
    if (!waits) expect(waved).toBe(0);
    expect(clapped).toBeGreaterThan(2.5);
    expect(home).toBeGreaterThan(WATCH);
    expect(home).toBeLessThan(WATCH + 2);
  });
});

describe('a new driver at the box', () => {
  it('is clapped by most of them and has a hand on the shoulder, and then they stand easy', () => {
    const men = Array.from({ length: CREW }, (_, i) => stand(i));
    const dt = 1 / 60;
    const [clapped, up] = [new Set<number>(), new Set<number>()];
    let [shoulders, close, fast] = [0, 9, 0];
    for (let e = 0; e < 12; e += dt) {
      const was = men.map(m => ({ ...m }));
      walk(men, resting(e, [false, false, false, false], e + 0.01).asks, dt);
      men.forEach((m, i) => {
        for (let k = 0; k < i; k++) close = Math.min(close, Math.hypot(m.x - men[k].x, m.z - men[k].z));
        for (const h of ['left', 'right'] as const) if (e > 0.5 && m[h] && was[i][h]) fast = Math.max(fast, gap(m[h]!, was[i][h]!) / dt);
        if (m.left && m.right && m.left[1] > 1.2 && gap(m.left, m.right) < 0.3 && m.left[1] < 1.5 && e > 1.4 && e < 6 && Math.abs(m.left[1] - m.right[1]) < 0.05) clapped.add(i);
        if (Math.max(m.left?.[1] ?? 0, m.right?.[1] ?? 0) > 1.75) up.add(i);
        // Nobody is in the car, and nobody but the one with the hand near it.
        expect(Math.abs(m.z), `${i} at ${e.toFixed(1)}`).toBeGreaterThan(0.95);
      });
      if (men.some(m => m.left && gap(m.left, [-0.3, 0.76, 0.24]) < 0.09)) shoulders += dt;
    }
    expect(clapped.size).toBeGreaterThanOrEqual(7);
    expect(up.size).toBeGreaterThanOrEqual(5);
    expect(shoulders).toBeGreaterThan(1.5);
    expect(close).toBeGreaterThan(0.36);
    expect(fast).toBeLessThan(6.5);
    // As they were before anybody came.
    const plain = resting(12, [false, false, false, false]).asks;
    men.forEach((m, i) => expect(Math.hypot(m.x - plain[i].x, m.z - plain[i].z), String(i)).toBeLessThan(0.06));
  });
  it('and nobody vanishes for a picture that is taken twice', () => {
    const men = Array.from({ length: CREW }, (_, i) => stand(i));
    for (const dt of [1 / 60, 0, 1 / 60]) walk(men, resting(1, [true, false, true, false]).asks, dt);
    for (const m of men) for (const v of [m.x, m.z, m.a, m.hip, m.lean, m.pace, m.stride]) expect(v).not.toBeNaN();
  });
});

describe('a car that comes home among the first three', () => {
  it('has the four with a gun raise the hand that is free, for as long as the others are glad', () => {
    const quiet = resting(8, [false, false, false, false]).asks;
    const glad = resting(8, [false, false, false, false], 0, 8).asks;
    for (const i of [0, 3, 6, 9]) {
      const top = (a: typeof glad): number => Math.max(a[i].left![1], a[i].right![1]);
      expect(top(glad), `${i}`).toBeGreaterThan(top(quiet) + 0.4);
    }
  });
});

describe('whoever is at the engine', () => {
  it('has his fingers round what he holds, and his other hand on the car', () => {
    const plan: Stop['plan'] = { front: 'fine', rear: 'fine', engine: true, wheels: ['fine', 'fine', 'fine', 'fine'] };
    const T = 6.4;
    for (let e = 1.6; e < 3.4; e += 0.05) {
      const s = scene({ e, T, plan, dx: 0, dz: 0, go: 0 } as Stop);
      const m = s.asks[16];
      const said = e.toFixed(2);
      for (const [n, h] of [m.left!, m.right!].entries()) {
        const box = Math.min(...[s.boxes?.old, s.boxes?.fresh].map(b => (b ? gap(b, h) : 9)));
        if (box < 0.12) expect(m.grip![n], said).toBeGreaterThan(0.6);
        // Nothing in it, then: it is on the body, or on its way.
        else if (n === 0 && ((e > 1.95 && e < 1.98) || e > 3.5)) expect(gap(h, [-0.76, 0.8, -0.18]), said).toBeLessThan(0.12);
      }
    }
    const held = scene({ e: 1.35, T, plan, dx: 0, dz: 0, go: 0 } as Stop);
    for (const i of [16, VISOR]) expect(Math.min(...held.asks[i].grip!), String(i)).toBeGreaterThan(0.5);
    // And round the lid, where the cover stays on.
    const lid = scene({ e: 3.1, T, plan: { ...plan, rear: 'bent' }, dx: 0, dz: 0, go: 0, mends: 3 } as Stop);
    expect(lid.asks[VISOR].grip![1]).toBeGreaterThan(0.5);
  });
});

describe('a wing that has been hit', () => {
  it.each([['nose', NOSE, 0.752, [0.35, -0.15, 0.15]], ['tail', TAIL, 0.5, [0.3, -0.4, 0.33]]] as const)('is bent at one end and undone where it always was: %s', (k, mid, z, [long, low, high]) => {
    const moves = (p: P3): number => gap(p, crumpled(k, p));
    for (const m of MOUNTS[k]) expect(moves([m[0] - mid[0], m[1] - mid[1], m[2]])).toBeLessThan(0.02);
    expect(moves([0, high, z])).toBe(0);
    expect(moves([0, high, -z])).toBeGreaterThan(0.1);
    // Its plate leans, and is as flat as it was: one side of it would come through the other.
    const [a, b, c, ...rest] = ([[-long, low], [long, low], [-long, high], [long, high], [0.05, (low + high) / 2]] as const).map(([x, y]) => crumpled(k, [x, y, -z]));
    const [u, v] = [b, c].map(q => q.map((m, i) => m - a[i]));
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const q of rest) expect(Math.abs(n.reduce((sum, m, i) => sum + m * (q[i] - a[i]), 0)) / Math.hypot(...n)).toBeLessThan(0.002);
  });
});

/** One that is on its marks, played with everybody running to it as they do, and shown a frame at a time. */
function play(broken: Broken, look: (o: Stop, s: Scene, men: Man[]) => void, more: Partial<Stop> = {}): number {
  const c = newCondition();
  Object.assign(c.parts, broken);
  const T = stopTime(jobs(c));
  const men = Array.from({ length: CREW }, (_, i) => stand(i));
  for (let e = -3; e < T; e += 1 / 60) {
    const o: Stop = { e, T, plan: planOf(c), dx: 0, dz: 0, togo: Math.max(0, -e * 10), go: 0, held: false, now: e, ...more };
    const s = scene(o);
    walk(men, s.asks, 1 / 60);
    look(o, s, men);
  }
  return T;
}
const hands = (m: Man): P3[] => [m.left, m.right].filter(h => h !== null);

describe('what is seen of it from outside', () => {
  const WINGS: [string, Broken, 'nose' | 'tail'][] = [['front wing gone', { frontWing: 0 }, 'nose'], ['front wing bent', { frontWing: 0.4 }, 'nose'], ['rear wing gone', { rearWing: 0 }, 'tail'], ['rear wing bent', { rearWing: 0.4 }, 'tail']];
  it.each(WINGS)('ends with a slap and two arms in the air before the camera is back in the car: %s', (_, broken, end) => {
    let [slap, arms] = [9, 9];
    const T = play(broken, (o, s, men) => {
      if (s.wings[end].car !== 'fine') return;
      const [y, own] = [s.lift[end === 'nose' ? 0 : 1], end === 'nose' ? NOSE : TAIL];
      const home: Piece = [own[0], own[1] + y, own[2], 0, 0, tilt(s.lift)];
      // From above, and not one of the pins below it.
      if (o.e > 1 && men.some(m => hands(m).some(h => h[1] > home[1] - 0.08 && toWing(end, home, h) < 0.05))) slap = Math.min(slap, o.e);
      if (o.e > 1 && men.filter(m => Math.abs(m.x) > 1.9 && hands(m).some(h => h[1] > Math.max(shoulder(m, 1)[1], 0.9) + 0.25)).length >= 2) arms = Math.min(arms, o.e);
    });
    // It is back in it 1.2 seconds before the car goes (`gl/camera.ts`).
    expect(slap).toBeLessThan(T - 1.2 - 0.2);
    expect(arms).toBeLessThan(T - 1.2 - 0.02);
  });

  it.each([0.9, 1, 1.03])('has the hand come down on the end plate, however high that is: %s', plate => {
    let on = 9;
    play({ rearWing: 0.4 }, (o, s, men) => {
      const [x, y, z] = [TAIL[0], plate + s.lift[1], 0.49];
      if (o.e > 1 && s.wings.tail.car === 'fine') on = Math.min(on, ...men.flatMap(hands).filter(h => h[1] > y - 0.05).map(h => gap(h, [x, y, Math.sign(h[2]) * z])));
    }, { plate });
    expect(on).toBeLessThan(0.06);
  });

  it.each(WINGS)('has somebody at the wing until the count is about to begin, and the new one never hangs there: %s', (_, broken, end) => {
    const own = end === 'nose' ? NOSE : TAIL;
    let [last, still, longest] = [0, 0, 0];
    let was: Piece | null = null;
    const T = play(broken, (o, s, men) => {
      if (o.e < 0) return;
      const w = s.wings[end];
      const y = s.lift[end === 'nose' ? 0 : 1];
      const home: Piece = [own[0], own[1] + y, own[2], 0, 0, tilt(s.lift)];
      // The two who do it up, and not whoever leans on it or passes by.
      if ((end === 'nose' ? [18, 15] : [16, 19]).some(i => hands(men[i]).some(h => toWing(end, w.fresh ?? home, h) < 0.12))) last = o.e;
      // Within half a metre of its place it is always on its way there, or being put right.
      if (w.car !== 'fine' && w.fresh && gap(w.fresh.slice(0, 3) as P3, home.slice(0, 3) as P3) < 0.5) {
        const moved = was ? gap(w.fresh.slice(0, 3) as P3, was.slice(0, 3) as P3) + 0.4 * (Math.abs(w.fresh[3] - was[3]) + Math.abs(w.fresh[4] - was[4]) + Math.abs(w.fresh[5] - was[5])) : 1;
        still = moved * 60 < 0.05 ? still + 1 / 60 : 0;
        longest = Math.max(longest, still);
      }
      was = w.fresh;
    });
    expect(T - 4 * BEAT - 0.14 - last).toBeLessThan(0.2);
    expect(longest).toBeLessThan(0.25);
  });

  it('sees to an engine whatever else is broken', () => {
    for (const front of [1, 0.4, 0]) for (const rear of [1, 0.4, 0]) {
      let works = 0;
      play({ frontWing: front, rearWing: rear, engine: 0.3 }, (o, _s, men) => {
        if (o.e > 0 && men.some(m => Math.abs(m.z) < 1.3 && hands(m).some(h => Math.abs(h[0] + 0.85) < 0.6 && Math.abs(h[2]) < 0.5 && h[1] > 0.7 && h[1] < 1.1))) works += 1 / 60;
      });
      expect(works, `front ${front}, rear ${rear}`).toBeGreaterThan(1.4);
    }
  });

  it('has the guns of the end that has a wing to come out of the way of it, on a knee', () => {
    for (const [broken, guns] of [[{ rearWing: 0.4 }, [6, 9]], [{ rearWing: 0 }, []], [{ frontWing: 0.4 }, [0, 3]]] as [Broken, number[]][]) {
      const down = guns.map(() => 0);
      play(broken, (o, _s, men) => guns.forEach((i, k) => {
        if (o.e > 3 && men[i].hip < 0.6 && Math.abs(men[i].z) > 1.6) down[k] += 1 / 60;
      }));
      for (const [k, d] of down.entries()) expect(d, `${guns[k]}`).toBeGreaterThan(0.45);
    }
  });

  it.each([['a rear wing bent', { rearWing: 0.4 }], ['both wings bent', { frontWing: 0.4, rearWing: 0.4 }], ['everything', { frontWing: 0, rearWing: 0, fl: 0, rr: 0.4, engine: 0.3 }], ['a wheel gone', { fr: 0 }]] as [string, Broken][])('is nobody left standing like a post while it lasts: %s', (_, broken) => {
    const was: P3[][] = [];
    const moves = new Map<number, Set<number>>();
    const T = play(broken, (o, _s, men) => {
      if (o.e < 0) return;
      const q = Math.floor(o.e * 4);
      men.forEach((m, i) => {
        const now = [[m.x, 0, m.z] as P3, ...hands(m)];
        const old = was[i];
        if (old?.length === now.length && now.some((v, k) => Math.hypot(v[0] - old[k][0], v[1] - old[k][1], v[2] - old[k][2]) * 60 > 0.22)) (moves.get(q) ?? moves.set(q, new Set()).get(q)!).add(i);
        was[i] = now;
      });
    });
    // Until the hush before it goes.
    for (let q = 1; q < Math.floor((T - 0.6) * 4); q++) expect(moves.get(q)?.size ?? 0, `${q / 4} s`).toBeGreaterThanOrEqual(8);
    // The board man among them, now and then.
    expect([...moves].filter(([, who]) => who.has(14)).length).toBeGreaterThan(4);
  });

  it('has nobody down on his haunches with his hands in the air, nor anybody stopped as by a wall or moved in a picture', () => {
    for (const broken of [{}, { frontWing: 0.5 }, { frontWing: 0 }, { rearWing: 0.5 }, { rearWing: 0 }, { frontWing: 0.5, rearWing: 0.5 }, { engine: 0 }, { fl: 0 }] as Broken[]) {
      const c = newCondition();
      Object.assign(c.parts, broken);
      const [T, plan] = [stopTime(jobs(c)), planOf(c)];
      const idle = new Map<number, number>();
      let before: number[][] | null = null;
      let pace: number[][] | null = null;
      for (let e = 0; e < T; e += 1 / 60) {
        const { asks } = scene({ e, T, plan, dx: 0, dz: 0, togo: 0, go: 0, held: false, now: e });
        const v = before && asks.map((m, i) => [(m.x - before![i][0]) * 60, (m.z - before![i][1]) * 60]);
        asks.forEach((m, i) => {
          const name = `${i} at ${e.toFixed(2)} with ${JSON.stringify(broken)}`;
          idle.set(i, m.hip < 0.72 && !m.left && !m.right ? (idle.get(i) ?? 0) + 1 / 60 : 0);
          expect(idle.get(i), name).toBeLessThan(0.4);
          // From one picture to the next nobody loses or finds more than what a gun kicks him by as it lets go.
          if (v && pace) expect(Math.hypot(v[i][0] - pace[i][0], v[i][1] - pace[i][1]), name).toBeLessThan(1.25);
        });
        pace = v;
        before = asks.map(m => [m.x, m.z]);
      }
    }
  });

  it('has the burnt box out of the engine in one hand and the new one in with the other, never by themselves', () => {
    let [old, fresh, home] = [0, 0, 0];
    play({ engine: 0.4 }, (o, s, men) => {
      const box = s.boxes;
      if (!box) return;
      const held = (v: P3): boolean => men.flatMap(hands).some(h => Math.hypot(h[0] - v[0], h[1] - v[1], h[2] - v[2]) < 0.17);
      const sits = (v: P3): boolean => Math.hypot(v[0] - BOX.at[0], v[1] - BOX.at[1] - s.lift[1], v[2] - BOX.at[2]) < 0.06;
      for (const v of [box.old, box.fresh]) if (v) expect(held(v) || sits(v), `${o.e.toFixed(2)}`).toBe(true);
      if (box.old && !sits(box.old)) old++;
      if (box.fresh && !sits(box.fresh)) fresh++;
      if (box.fresh && sits(box.fresh)) home ||= o.e;
    });
    expect(old / 60).toBeGreaterThan(1);
    expect(fresh / 60).toBeGreaterThan(0.25);
    expect(Math.abs(home - BOX.in)).toBeLessThan(0.1);
  });

  it('has the cover off the engine in two pairs of hands, and on again where it was', () => {
    const seen: number[] = [];
    let was: Piece | null = null;
    const T = play({ engine: 0.4 }, (o, s, men) => {
      const c = s.cover;
      if (c) {
        seen.push(o.e);
        // Off it and back to it without a jump, and never without a hand on it.
        const near = men.flatMap(hands).filter(h => Math.hypot(h[0] - c[0], h[1] - c[1], h[2] - c[2]) < 0.42).length;
        expect(near, `${o.e.toFixed(2)}`).toBeGreaterThanOrEqual(2);
        expect(Math.hypot(c[0] - (was ?? [-1.17 - tilt(s.lift) * 0.74])[0], c[1] - (was?.[1] ?? 0.74 + s.lift[1]), c[2] - (was?.[2] ?? 0))).toBeLessThan(0.08);
      } else if (was) expect(Math.hypot(was[2], was[1] - 0.74 - s.lift[1])).toBeLessThan(0.05);
      was = c ?? null;
    });
    expect(seen.length / 60).toBeGreaterThan(2.5);
    expect(seen.at(-1)).toBeLessThan(T - 1.4 - 0.5);
    // With a wing to change those two are needed there.
    play({ engine: 0.4, rearWing: 0.4 }, (_, s) => expect(s.cover ?? null).toBeNull());
  });

  it('has a hand on the rubber wherever somebody waits at a new wheel', () => {
    const [on, all] = [Array(4).fill(0), Array(4).fill(0)];
    play({ frontWing: 0.4, rearWing: 0.4 }, (o, s, men) => {
      men.slice(0, 12).forEach((m, i) => {
        const w = Math.floor(i / 3);
        // He is there for a second or so, the front later than the back.
        if (Math.abs(o.e - (w > 1 ? 3.55 : 4.75)) > 0.15) return;
        if (s.wheels[w].off || m.hip > 0.75 || Math.hypot(m.x - HUBS[w][0], m.z - HUBS[w][2]) > 0.95) return;
        const [r, half] = w > 1 ? [0.335, 0.225] : [0.325, 0.16];
        const wheel = { at: [HUBS[w][0], HUBS[w][1] + s.lift[w > 1 ? 1 : 0] * 0.8, HUBS[w][2]] as P3, turn: Math.PI / 2, tip: 0, r, half };
        all[w]++;
        if (hands(m).some(h => Math.abs(toWheel(wheel, h)) < 0.03)) on[w]++;
      });
    });
    expect(all.filter(n => n > 10).length).toBe(2);
    all.forEach((n, w) => n > 10 && expect(on[w] / n, WHEELS[w]).toBeGreaterThan(0.6));
  });

  it('is no fence at the end: they stand near and far, and most of them move', () => {
    for (const broken of [{}, { frontWing: 0.4 }, { rearWing: 0.4 }, { engine: 0.4 }]) {
      const frames: Man[][] = [];
      const T = play(broken, (_, __, men) => void frames.push(men.map(m => ({ ...m }))));
      const at = (left: number): Man[] => frames[Math.round((T - left + 3) * 60)];
      const z = at(0.2).map(m => Math.abs(m.z));
      const mean = z.reduce((a, b) => a + b) / z.length;
      expect(Math.sqrt(z.reduce((a, b) => a + (b - mean) ** 2, 0) / z.length)).toBeGreaterThan(0.35);
      for (const left of [0.65, 0.45, 0.25]) {
        const [a, b] = [at(left), at(left - 0.2)];
        const moves = a.filter((m, i) => Math.max(Math.hypot(m.x - b[i].x, m.z - b[i].z), Math.abs(m.hip - b[i].hip), ...hands(m).map((h, k) => gap(h, hands(b[i])[k] ?? h))) > 0.02).length;
        expect(moves, `${left} s before`).toBeGreaterThanOrEqual(10);
      }
    }
  });

  it('keeps a held car with a flat hand, and looks at what it is held for', () => {
    const comes: P3 = [-20, 0.8, -4];
    play({}, (o, s) => {
      if (o.e < o.T - 0.1) return;
      const board = s.asks[14];
      expect(board.look).toEqual(comes);
      expect(board.right![1]).toBeGreaterThan(1.3);
      expect(gap(board.right!, s.board.grip)).toBeGreaterThan(0.3);
      expect([0, 3, 6, 9].filter(i => hands(s.asks[i] as unknown as Man).some(h => h[1] > 1.35)).length).toBe(4);
    }, { held: true, comes });
  });
});

describe('the length of a stop', () => {
  const list = (broken: Broken) => {
    const c = newCondition();
    Object.assign(c.parts, broken);
    return jobs(c);
  };
  it('is what the choreography takes', () => {
    for (const [, broken] of STOPS) {
      const plan = planOf(Object.assign(newCondition(), { parts: { ...newCondition().parts, ...broken } }));
      const s = seconds(plan);
      for (const j of list(broken)) {
        const k = WHEELS.indexOf(j.part as (typeof WHEELS)[number]);
        expect(j.seconds, j.part).toBe(j.part === 'tyres' ? s.tyres : j.part === 'frontWing' ? s.front : j.part === 'rearWing' ? s.rear : j.part === 'engine' ? s.engine : s.wheels[k]);
      }
    }
  });
  it('is longer for a wing that has to come off first than for one that has gone', () => {
    expect(stopTime(list({}))).toBe(4.4);
    expect(stopTime(list({ frontWing: 0 }))).toBeLessThan(stopTime(list({ frontWing: 0.2 })));
    expect(stopTime(list({ rearWing: 0 }))).toBeLessThan(stopTime(list({ rearWing: 0.2 })));
  });
});

describe('the other cars', () => {
  it.each([['montmelo', false], ['spa', true], ['monaco', false]] as const)('drive without a shake at %s (wet: %s)', (id, wet) => {
    const s = createSession(buildTrack(id, wet), { mode: 'race', laps: 2, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 4 });
    s.phase = 'live';
    const last = s.cars.map(c => ({ a: c.a, turn: 0 }));
    let shakes = 0;
    let sharpest = 0;
    const idle = { ...lineDriver(0.9)(s) };
    const drive = lineDriver(0.9);
    // As drawn: sixty pictures a second, two steps to each, through the start and the first corners, where they are all in one another's way.
    for (let k = 0; k < 60 * 30; k++) {
      Object.assign(idle, drive(s));
      tickSession(s, idle, 1 / 120);
      tickSession(s, idle, 1 / 120);
      s.cars.forEach((c, q) => {
        if (q === s.player) return;
        const turn = Math.atan2(Math.sin(c.a - last[q].a), Math.cos(c.a - last[q].a)) * 60;
        if (turn * last[q].turn < 0 && Math.abs(turn - last[q].turn) > 0.5) shakes++;
        sharpest = Math.max(sharpest, Math.abs(turn));
        last[q] = { a: c.a, turn };
      });
    }
    // It was several times a second for every car before they had any weight sideways.
    expect(shakes).toBeLessThan(6);
    expect(sharpest).toBeLessThan(2.2);
  });
});

describe('the driver', () => {
  it('is only out of the picture when the camera is in the helmet', () => {
    const t = buildTrack('montmelo');
    const s = createSession(t, { mode: 'race', laps: 1, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1 });
    const me = s.cars[s.player];
    const rig = createRig();
    // Whoever drives from the cockpit still sees the film between races from outside.
    rig.view = 'cockpit';
    rig.follow(t, me, 1 / 60, false);
    expect(rig.seated(me)).toBe(true);
    for (let k = 0; k < 900; k++) {
      rig.tv(t, me, 1 / 60);
      expect(rig.seated(me)).toBe(false);
    }
    rig.box(me, 0.5, 1, t);
    expect(rig.seated(me)).toBe(false);
    for (const u of [0, 0.3, 0.5, 0.7]) {
      rig.intro(t, me, u);
      expect(rig.seated(me)).toBe(false);
    }
  });
});

describe('the weight and the hurry of it', () => {
  const NONE: Broken = {};
  const T = stopTime(jobs(newCondition()));
  /** Every tenth from before the car is in to after it has gone: how fast all the middles and all the hands go, added up. */
  const lively = (luck: number): Map<number, number> => {
    const men = Array.from({ length: CREW }, (_, i) => stand(i));
    const sum = new Map<number, number>();
    const dt = 1 / 120;
    for (let e = -3; e < T + 1; e += dt) {
      const o: Stop = { e, T, plan: planOf(newCondition()), luck, dx: 0, dz: 0, togo: Math.max(0, -e * 10) - went(e - T), go: e > T ? 1 : 0, held: false, now: e };
      const was = men.map(m => [m.x, m.hip, m.z, m.lean]);
      walk(men, scene(o).asks, dt);
      const k = Math.floor(e * 10);
      men.forEach((m, i) => sum.set(k, (sum.get(k) ?? 0) + (Math.hypot(m.x - was[i][0], m.hip - was[i][1], m.z - was[i][2]) + 0.45 * Math.abs(m.lean - was[i][3])) / 12 / dt));
    }
    return sum;
  };

  it('has no dead moment between the car going up and the wheels coming off, nor when it goes', () => {
    for (let luck = 0; luck < MANNERS.length; luck++) {
      const v = lively(luck);
      for (let k = 4; k < 9; k++) expect(v.get(k), `${k / 10} s, ${luck}`).toBeGreaterThan(5);
      // The rush of a car going past them shows in all of them at once.
      const go = Math.floor(T * 10);
      expect(Math.max(...[0, 1, 2, 3, 4].map(k => v.get(go + k) ?? 0)), `the go, ${luck}`).toBeGreaterThan(9);
    }
  });

  it('is four corners and not one four times: one is first and one is last, and not always the same', () => {
    const [firsts, lasts] = [new Set<number>(), new Set<number>()];
    for (let luck = 0; luck < MANNERS.length; luck++) {
      const at = [0, 0, 0, 0];
      play(NONE, (o, s) => s.wheels.forEach((w, k) => { if (w.off) at[k] ||= o.e; }), { luck });
      const order = [0, 1, 2, 3].sort((a, b) => at[a] - at[b]);
      expect(at[order[1]] - at[order[0]], `${luck}`).toBeGreaterThan(0.03);
      expect(at[order[3]] - at[order[2]], `${luck}`).toBeGreaterThan(0.03);
      firsts.add(order[0]);
      lasts.add(order[3]);
    }
    expect(firsts.size).toBeGreaterThan(1);
    expect(lasts.size).toBeGreaterThan(1);
    // Where the car stops says which it is, so all four come up.
    expect(new Set(Array.from({ length: 200 }, (_, k) => luckOf((k - 100) / 130))).size).toBe(MANNERS.length);
  });

  it.each([['tyres alone', NONE], ['both wings bent', { frontWing: 0.2, rearWing: 0.2 }]] as [string, Broken][])('closes no hand on nothing: %s', (_, broken) => {
    const wrong = new Set<string>();
    let shut = 0;
    play(broken, (o, s) => {
      if (o.e < 0) return;
      s.asks.forEach((a, i) => ([a.left, a.right] as const).forEach((h, n) => {
        const grip = a.grip?.[n];
        if (!h || grip === undefined || grip <= 0.6) return;
        shut++;
        if (!heldAt(s, h)) wrong.add(`${i} at ${o.e.toFixed(1)}`);
      }));
    });
    expect(shut).toBeGreaterThan(100);
    expect([...wrong]).toEqual([]);
  });

  it('is pushed to its marks by four with their hands on the rubber, and none of them in the wing', () => {
    for (const [off, late] of [[1.45, 1.6], [-1.8, 1.4], [-2.6, 1.8]]) {
      const men = Array.from({ length: CREW }, (_, i) => stand(i));
      const T = 4.4;
      const dt = 1 / 60;
      const all = shoved(off, late, 0, 99);
      expect(Math.sign(all)).toBe(-Math.sign(off));
      let [on1, frames, was] = [0, 0, 0];
      // Out of the garage and down, before it comes.
      for (let e = -late - 3; e < -late; e += dt) walk(men, scene({ e: -9, T, plan: planOf(newCondition()), dx: 0, dz: 0, late, togo: Math.max(0, (-late - e) * 8) - off, go: 0, held: false, now: e }).asks, dt);
      for (let e = -late; e < 0; e += dt) {
        const done = shoved(off, late, 0, e + late);
        expect(Math.abs(done - was) / dt, 'no faster than four can push').toBeLessThan(2.5);
        was = done;
        const o: Stop = { e, T, plan: planOf(newCondition()), dx: off + done, dz: 0, had: [0, 0], late, push: Math.abs(all - done) < 0.01 ? 0 : all - done, togo: -off - done, go: 0, held: false, now: e };
        const s = scene(o);
        const asks = s.asks.map((a, i) => {
          const [x] = moved(o, late, i, a.x);
          const [left, right] = [a.left, a.right].map(v => v && ([v[0] + x, v[1], v[2]] as P3));
          return { ...a, x: a.x + x, left, right };
        });
        walk(men, asks, dt);
        if (Math.abs(done) < 0.35 || !o.push) continue;
        frames++;
        for (const [w, i] of [[0, 1], [1, 4], [2, 7], [3, 10]]) {
          const hub = HUBS[w];
          const x = hub[0] + o.dx;
          const r = hub[1];
          const near = hands(men[i]).filter(h => Math.abs(Math.hypot(h[0] - x, h[1] - r) - r) < 0.14 && Math.abs(h[2] - hub[2]) < 0.3);
          if (near.length) on1++;
          expect(Math.abs(men[i].z), `${i} at ${e.toFixed(2)}`).toBeGreaterThan(w < 2 ? 0.97 : 0.8);
        }
      }
      expect(frames).toBeGreaterThan(10);
      expect(on1 / frames / 4, `${off}`).toBeGreaterThan(0.75);
    }
  });
});

describe('what the driver sees of them', () => {
  it('is somebody in front of him who says when what is behind him is off and on, and a glance in the mirror for it', () => {
    for (const broken of [{ rearWing: 0.4 }, { rearWing: 0 }, { engine: 0.3 }] as Broken[]) {
      const high: Record<string, number> = { waits: 0, off: 0, home: 0 };
      const c = newCondition();
      Object.assign(c.parts, broken);
      const it = wingTimes(planOf(c)).rear;
      const T = play(broken, (o, _s, men) => {
        const [off, home] = it ? [it.off, it.home] : [BOX.out, o.T - 2.3];
        const [m] = [men[18]];
        if (o.e < 0.9 && !it) return;
        // Ahead of the front wheels, where the one at the corner is not before him, and not in the way.
        if (o.e > 0.9 && o.e < home + 0.5) expect(Math.atan2(m.z, m.x + 0.13)).toBeLessThan(0.45);
        const h = m.right;
        if (!h) return;
        if (Math.abs(o.e - off - 0.3) < 0.2) high.off = Math.max(high.off, h[1]);
        if (Math.abs(o.e - home + 0.2) < 0.2) high.home = Math.max(high.home, h[1]);
        if (h[1] > 1.45) high.waits += 1 / 60;
      });
      expect(high.off, JSON.stringify(broken)).toBeGreaterThan(1.62);
      expect(high.home).toBeGreaterThan(1.62);
      expect(high.waits).toBeGreaterThan(2);
      const plan = planOf(c);
      const [off, home] = it ? [it.off, it.home] : [BOX.out, T - 2.3];
      expect(glanceOf(off + 0.3, T, plan)).toBeGreaterThan(0.95);
      expect(glanceOf(home - 0.1, T, plan)).toBeGreaterThan(0.95);
      // And for the count he looks where he is going.
      for (const e of [0.05, T - 1.2, T]) expect(glanceOf(e, T, plan)).toBeLessThan(0.1);
    }
    expect(glanceOf(1, 7, planOf(newCondition()))).toBe(0);
  });

  it('is all four beats of the count from the seat, and from outside only the four who give it', () => {
    const up = (m: Man): boolean => hands(m).some(h => h[1] > shoulder(m, 1)[1] + 0.25);
    for (const luck of [0, 1, 2, 3]) for (const seat of [true, false]) {
      const at: Record<number, number> = {};
      const T = play({}, (o, _s, men) => {
        for (const i of [12, 14]) if (o.e > 1 && up(men[i])) at[i] ??= o.e;
      }, { luck, seat });
      if (!seat) {
        expect(Object.keys(at)).toHaveLength(0);
        continue;
      }
      // The board for the one at the back on its side, and whoever has the jack for the other.
      for (const [i, w] of [[14, 2], [12, 3]]) expect(Math.abs(at[i] - (T - BEAT * countOf(luck)[w])), `${i}, ${luck}`).toBeLessThan(0.12);
    }
  });

  /** Where the eye is in the seat, and what its picture takes in from side to side and up and down, as tangents (`gl/camera.ts`). */
  const EYE: P3 = [-0.13, 0.815, 0];
  const [WIDE, TALL] = [Math.tan((33 * Math.PI) / 180) * 1.78, Math.tan((33 * Math.PI) / 180)];
  it.each([['tyres alone', {}], ['a front wing', { frontWing: 0.3 }], ['a rear wing', { rearWing: 0.3 }], ['the engine and a front wing', { engine: 0.3, frontWing: 0.3 }]] as [string, Broken][])('is no hand before the visor for longer than it takes to wipe it: %s', (_, broken) => {
    let [seen, near] = [0, 9];
    play(broken, (o, _s, men) => {
      if (o.e < 0) return;
      const before = men.flatMap(hands).filter(h => {
        const [x, y, z] = [h[0] - EYE[0], h[1] - EYE[1], h[2]];
        return x > 0.05 && gap(h, EYE) < 0.75 && Math.abs(z) / x < WIDE * 0.8 && Math.abs(y) / x < TALL * 0.8;
      });
      if (before.length) seen += 1 / 60;
      near = Math.min(near, ...before.map(h => gap(h, EYE)));
    });
    expect(seen).toBeLessThan(0.6);
    // And it is wiped, by whoever has nothing worse to see to.
    if (!broken.frontWing) expect(near).toBeLessThan(0.36);
  });
});

describe('what they make of it', () => {
  const MOODS: Mood[] = ['perfect', 'poor', 'held'];
  const T = 4.4;
  /** Everybody for two seconds after it has gone. */
  const film = (mood: Mood, luck = 0): Man[][] => {
    const men = Array.from({ length: CREW }, (_, i) => stand(i));
    const frames: Man[][] = [];
    const o: Stop = { e: -3, T, plan: planOf(newCondition()), luck, mood, dx: 0, dz: 0, togo: 30, go: 0, held: false, now: 0 };
    for (let t = -3; t < T + 3.2; t += 1 / 60) {
      Object.assign(o, { now: t, togo: Math.max(0, -t * 10) - went(t - T) });
      // On the clock they have in a race, which waits for the car to be out of the way before anybody's feet may move.
      if (t < T) o.e = t;
      else {
        o.e = Math.max(o.e, T);
        lets(o, 1 / 60);
      }
      walk(men, scene(o).asks, 1 / 60);
      if (t > T) frames.push(men.map(m => ({ ...m })));
    }
    return frames;
  };
  it('is one word for whoever shows it and whoever sounds it', () => {
    expect(moodOf({ off: 0.1, gain: 0.2, late: 0 })).toBe('perfect');
    expect(moodOf({ off: 0.6, gain: 0, late: 0 })).toBe('good');
    // What nobody was allowed to do sooner is not the driver's doing.
    expect(moodOf({ off: 0.6, gain: 0, late: 0.8, fine: 0.8 })).toBe('good');
    expect(moodOf({ off: -1.5, gain: 0, late: 0.8 })).toBe('poor');
    expect(moodOf({ off: 0.1, gain: 0.2, late: 0 }, 1)).toBe('held');
  });
  it.each(MOODS)('is seen in at least five of them when it is %s, on both sides of the car and in the first second', mood => {
    for (let luck = 0; luck < MANNERS.length; luck++) {
      const [usual, now] = [film('good', luck), film(mood, luck)];
      const differs = new Set<number>();
      now.slice(0, 60).forEach((men, n) => men.forEach((m, i) => {
        const b = usual[n][i];
        const own = (q: Man, k: 'left' | 'right'): P3 => q[k] ?? [q.x, q.hip - 0.1, q.z];
        if (Math.max(gap(own(m, 'left'), own(b, 'left')), gap(own(m, 'right'), own(b, 'right'))) > 0.3) differs.add(i);
      }));
      expect(differs.size, `${luck}`).toBeGreaterThanOrEqual(5);
      const sides = [...differs].map(i => Math.sign(now[0][i].z));
      expect(new Set(sides).size).toBe(2);
    }
  });
  it('claps no car that was a trial to them', () => {
    const claps = (mood: Mood): number => {
      // Together and apart, several times over.
      const beats = Array.from({ length: CREW }, () => 0);
      let was: boolean[] = [];
      for (const men of film(mood)) {
        const near = men.map(m => Boolean(m.left && m.right && m.left[1] > 1.1 && gap(m.left, m.right) < 0.16));
        near.forEach((q, i) => (beats[i] += Number(q && was[i] === false)));
        was = near;
      }
      return beats.filter(n => n > 3).length;
    };
    expect(claps('good')).toBeGreaterThan(0);
    expect(claps('poor')).toBe(0);
    expect(claps('held')).toBe(0);
  });
});

describe('the places a stop is worked out in', () => {
  it('are nobody else\'s afterwards: what has been handed out never changes', () => {
    const c = newCondition();
    Object.assign(c.parts, { frontWing: 0.2, rearWing: 0.2, engine: 0.3 });
    const [plan, T, men] = [planOf(c), stopTime(jobs(c)), Array.from({ length: CREW }, (_, i) => stand(i))];
    const kept: { what: string; is: unknown; was: string }[] = [];
    const keep = (what: string, is: unknown): void => void kept.push({ what, is, was: JSON.stringify(is) });
    for (let k = 0; k * STEP * 2 < T + 4; k++) {
      const e = k * STEP * 2 - 1;
      const s = scene({ e, T, plan, luck: 1, snag: -1, dx: 0.4, dz: 0.1, togo: Math.max(0, -e * 20), go: e > T ? 1 : 0, held: false, now: e, away: e > T ? e - T : undefined });
      if (k % 40 === 0) {
        keep(`the scene at ${e}`, s);
        for (const m of men) {
          keep('a hand', [m.left, m.right]);
          for (const side of [1, -1] as const) keep('a shoulder', shoulder(m, side));
        }
        keep('what is carried', along(s.asks[4], men[4], [1, 0.5, 2]));
      }
      walk(men, s.asks, STEP * 2);
    }
    expect(kept.length).toBeGreaterThan(500);
    expect([...new Set(kept.filter(q => JSON.stringify(q.is) !== q.was).map(q => q.what))]).toEqual([]);
    // And no two people have the one hand between them.
    const own = men.flatMap(m => [m.left, m.right, m.goals.left, m.goals.right]).filter(Boolean);
    expect(new Set(own).size).toBe(own.length);
  });
});

describe('what they make of a stop, on their faces', () => {
  const o = (mood: Mood | undefined, since: number): Stop => ({ e: 4.4 + since, T: 4.4, plan: planOf(newCondition()), dx: 0, dz: 0, togo: -5, go: 1, held: false, now: 0, away: since > 0 ? since : undefined, mood });
  const all = (mood: Mood | undefined, since: number) => Array.from({ length: CREW }, (_, i) => faceOf(o(mood, since), i));
  it('goes with what their hands say, and only once the car has gone', () => {
    for (const mood of [undefined, 'good', 'perfect', 'poor', 'held'] as const) for (const since of [-3, -0.5, 6]) expect(all(mood, since).every(f => !f), `${mood} ${since}`).toBe(true);
    expect(all('good', 1).every(f => !f)).toBe(true);
    for (const f of all('perfect', 1)) expect(f!.smile).toBeGreaterThan(0.8);
    // An arm in the air is a smile to whoever poses them, and must not be when it is shaken at somebody.
    for (const mood of ['poor', 'held'] as const) for (const f of all(mood, 0.8)) {
      expect(f!.smile).toBe(0);
      expect(f!.strain).toBeGreaterThan(0.5);
    }
  });
});

describe('a wheel that lies on the ground', () => {
  // Their feet are followed in grandprix-motion.test.ts; this is where they stand, whatever is broken and whoever is the quick one.
  it.each(['good', 'perfect', 'poor', 'held'] as const)('has nobody standing in it until the car is long gone, when it went %s', mood => {
    const said = new Set<string>();
    let lies = 0;
    for (const wings of [{}, { frontWing: 0 }, { rearWing: 0.2 }, { frontWing: 0.2, rearWing: 0, engine: 0.3 }] as Partial<Record<Part, number>>[]) for (const wheels of [{}, { fl: 0.3, fr: 0 }, { rr: 0.3, rl: 0.3 }] as Partial<Record<Part, number>>[]) for (const [luck, dx] of [[0, 0], [1, 1], [2, -1.2], [3, 0]]) {
      const c = newCondition();
      Object.assign(c.parts, wings, wheels);
      const [plan, T, men] = [planOf(c), stopTime(jobs(c)), Array.from({ length: CREW }, (_, i) => stand(i))];
      for (let e = -2; e < T + 3; e += 1 / 20) {
        const s = scene({ e, T, plan, luck, snag: -1, dx, dz: 0, mood, togo: Math.max(0, -e * 20) - 3.2 * Math.max(0, e - T) ** 2, go: e > T ? 1 : 0, held: false, now: e, away: e > T ? e - T : undefined });
        walk(men, s.asks, 1 / 20);
        if (e > 0) s.wheels.forEach((w, k) => [w.old, w.fresh].forEach(v => {
          if (!v || v.tip < 0.5 || v.at[1] > 0.5) return;
          lies++;
          men.forEach((m, i) => { if (Math.hypot(m.x - v.at[0], m.z - v.at[2]) < CORNERS[k >> 1].r + 0.12) said.add(`${i} in ${k}, ${JSON.stringify(c.parts)}, ${dx} off`); });
        }));
      }
    }
    expect(lies).toBeGreaterThan(1000);
    expect([...said]).toEqual([]);
  }, 60000);
});

describe('a car that has to be pushed', () => {
  it('is where the work starts by the time it starts, nearly, with nobody\'s hands needed before they are there', () => {
    // As much time as the rules give it (`lateFor` in `race.ts`).
    for (const off of [-2, -2.2, -2.6, 1.2, 1.5, 1.9]) {
      const late = lateFor(off);
      const at = (since: number): number => off + shoved(off, late, 0, since);
      expect(Math.abs(at(late)), `${off}`).toBeLessThan(0.62);
      expect(Math.abs(at(late + 0.27)), `${off}`).toBeLessThan(0.45);
      expect(Math.abs(at(99))).toBeGreaterThanOrEqual(THERE - 1e-9);
      expect(shoved(off, late, 0, 0.35)).toBe(0);
      // The time a rule keeps them off it for is not spent pushing.
      expect(shoved(off, late + 1, 1, 1.35)).toBe(0);
    }
  });
});

describe('the lid in the cover of an engine beside a wing', () => {
  const WINGS = [{ frontWing: 0 }, { frontWing: 0.4 }, { rearWing: 0 }, { rearWing: 0.4 }, { frontWing: 0.4, rearWing: 0.4 }, { frontWing: 0, rearWing: 0, fl: 0 }, { rearWing: 0.4, rr: 0 }];
  it.each(WINGS.flatMap(w => [[JSON.stringify(w), w, false], [JSON.stringify(w), w, true]] as const))('is moved by a hand, which works inside it while it is open: %s, pits on the left %s', (_, broken, left) => {
    const c = newCondition();
    Object.assign(c.parts, { engine: 0.3, ...broken });
    const [plan, list] = [planOf(c, left), jobs(c)];
    const T = stopTime(list);
    const mends = mendsAt({ phase: 'stop', left: T, total: T, jobs: list, off: 0, late: 0, held: false }, plan);
    const men = Array.from({ length: CREW }, (_, i) => stand(i));
    const seen = { moves: 0, works: 0, most: 0 };
    for (let e = -3; e < mends + LID.shut + 0.1; e += 1 / 60) {
      const s = scene({ e, T, plan, mends, luck: 0, snag: -1, dx: 0, dz: 0, togo: Math.max(0, -e * 10), go: 0, held: false, now: e });
      walk(men, s.asks, 1 / 60);
      if (e < 0.4) continue;
      const lid = s.lid!;
      seen.most = Math.max(seen.most, lid.open);
      const u = e - mends;
      const hands = men.flatMap(m => [m.left, m.right]).filter((h): h is P3 => h !== null);
      // How far the nearest of all their hands is from the lid as it stands, from its hinge to its edge.
      const a = lid.open - LID.lean;
      const off = Math.min(...hands.map(h => Math.min(...Array.from({ length: 11 }, (_, k) => (k / 10) * LID.tall).map(q => Math.hypot(h[0] - lid.at[0], h[1] - lid.at[1] - q * Math.cos(a), (h[2] - lid.at[2]) * lid.side - q * Math.sin(a))))));
      if (lid.open > 0.02 && (u < 0.12 || u > LID.shut - 0.06)) {
        seen.moves++;
        expect(off, `by itself at ${u.toFixed(2)}`).toBeLessThan(0.06);
      }
      // In as far as the wrist, and through the hole and nowhere else.
      if (u > 0.42 && u < LID.out - 0.04) {
        seen.works++;
        const [ahead, up, deep] = hands.map(h => [Math.abs(h[0] - lid.at[0]), h[1] - lid.at[1], (h[2] - lid.at[2]) * lid.side]).sort((p, q) => Math.hypot(...p) - Math.hypot(...q))[0];
        expect(deep, `in the engine at ${u.toFixed(2)}`).toBeLessThan(0);
        expect(ahead).toBeLessThan(LID.wide / 2);
        expect(up > 0 && up < LID.tall, `through its hole at ${u.toFixed(2)}, ${up}`).toBe(true);
      }
    }
    expect(seen.most).toBeGreaterThan(2);
    expect(seen.moves).toBeGreaterThan(5);
    expect(seen.works).toBeGreaterThan(15);
  });
});

describe('the visor', () => {
  it('is wiped from one side to the other by a hand that is on it, and with the hand whose palm is turned to it', () => {
    const at = (e: number): Scene => scene({ e, T: 5, plan: NOTHING, dx: 0, dz: 0, togo: 0, go: 0, held: false, now: e });
    const men = Array.from({ length: CREW }, (_, i) => stand(i));
    let [least, most, was, way, turns] = [9, -9, 9, 0, 0];
    for (let e = -4; e < WIPES[0] + WIPES[1]; e += 1 / 60) {
      walk(men, at(e).asks, 1 / 60);
      if (e < WIPES[0] + 0.03) continue;
      const m = men[VISOR];
      const [x, y, z] = [m.right![0] - VISOR_AT[0], m.right![1] - VISOR_AT[1], m.right![2] - VISOR_AT[2]];
      // The helmet is some fourteen centimetres from its middle to its visor, and a hand is three thick.
      expect(Math.hypot(x, z), `at ${e.toFixed(2)}`).toBeGreaterThan(0.155);
      expect(Math.hypot(x, z), `at ${e.toFixed(2)}`).toBeLessThan(0.215);
      expect(Math.abs(y)).toBeLessThan(0.07);
      [least, most] = [Math.min(least, z), Math.max(most, z)];
      if (was < 9 && Math.abs(z - was) > 0.002 && Math.sign(z - was) !== way) [way, turns] = [Math.sign(z - was), turns + Number(way !== 0)];
      was = z;
    }
    expect(least).toBeLessThan(0.03);
    expect(most).toBeGreaterThan(0.14);
    // Over and back, and over again.
    expect(turns).toBeGreaterThan(1);
  });
});

describe('a nut that takes the gun twice', () => {
  it('costs nobody anything, and is looked at by those who had finished there', () => {
    const c = newCondition();
    const plan = planOf(c);
    const T = stopTime(jobs(c));
    for (const luck of [4, 5, 6, 7]) {
      const w = snagged(luck);
      const run = (snag: number, e: number) => structuredClone(scene({ e, T, plan, luck, snag, dx: 0, dz: 0, togo: Math.max(0, -e * 10) - went(e - T), go: e > T ? 1 : 0, held: false, now: e }));
      for (let e = -2; e < 0; e += 0.05) run(w, e);
      // The car comes down and goes at the very same moment.
      for (let e = 0; e < T; e += 0.05) {
        const [a, b] = [run(w, e), run(-1, e)];
        expect(a.lift, `at ${e.toFixed(2)}`).toEqual(b.lift);
        expect(a.wheels.filter((_, k) => k !== w)).toEqual(b.wheels.filter((_, k) => k !== w));
      }
      // Whoever had finished with it, and the man with the board, look back at the nut for a moment.
      const hub = HUBS[w];
      let most = 0;
      for (let e = 2; e < 3.4; e += 1 / 60) {
        const eyes = (snag: number): number => run(snag, e).asks.filter(q => q.look && Math.hypot(q.look[0] - hub[0], q.look[2] - hub[2]) < 0.1).length;
        most = Math.max(most, eyes(w) - eyes(-1));
      }
      expect(most, `corner ${w}`).toBeGreaterThan(1);
      // The gun comes off the nut and goes back to it.
      const kicks = (snag: number): number => Math.max(...Array.from({ length: 30 }, (_, k) => 2.36 + k * 0.01).map(e => Math.abs(run(snag, e).wheels[w].gun.at[2] - run(snag, e - 0.01).wheels[w].gun.at[2])));
      expect(kicks(w)).toBeGreaterThan(kicks(-1) * 1.5);
    }
  });
});
