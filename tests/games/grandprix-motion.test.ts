/**
 * How the pit crew move from one picture to the next: whole stops played on the figures themselves, sixty times a second,
 * with what every hand and foot did written down. Nothing here looks at how it is worked out.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { clamp } from '../../src/games/engine/math';
import { countOf, CREW, gunOf, HUBS, resting, RUN, scene, stand, walk, WATCH, type Piece } from '../../src/games/grandprix/change';
import { jobs, newCondition, planOf, stopTime, type Part } from '../../src/games/grandprix/damage';
import { mendsAt } from '../../src/games/grandprix/story';
import { createTroupe, handOf, loadShapes, WIDE, type Figure, type Troupe } from '../../src/games/grandprix/gl/figure';
import { lookOf } from '../../src/games/grandprix/gl/looks';

const BONES = ['hips', 'chest', 'head', 'upper.L', 'fore.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L', 'upper.R', 'fore.R', 'hand.R', 'thigh.R', 'shin.R', 'foot.R'] as const;
type Bone = (typeof BONES)[number];
let figure: Figure;

beforeAll(async () => {
  const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 100 }) : () => undefined), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, width: 1, height: 1 }) });
  const packed = readFileSync(new URL('../../src/games/grandprix/assets/crew.bin', import.meta.url)).toString('base64');
  const plain = new THREE.Texture();
  figure = { ...(await loadShapes(`data:application/octet-stream;base64,${packed}`)), mask: plain, normal: plain, staff: plain, staffN: plain, faces: plain, headMask: plain, headN: plain, takes: {} as Figure['takes'], most: 1e9 };
});

const sheet = (people: Troupe): Float32Array => {
  const s = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '', defines: {} };
  ((people.mesh.children[0] as THREE.Mesh).material as THREE.Material).onBeforeCompile(s as never, null as never);
  return s.uniforms.bones.value.image.data as Float32Array;
};
const START: Record<string, Bone> = { 'ankle.L': 'foot.L', 'ankle.R': 'foot.R', 'wrist.L': 'hand.L', 'wrist.R': 'hand.R', head: 'head', hips: 'hips' };

interface Frame { e: number; treads: (((number[] | null)[]) | null)[]; at: Record<string, number[]>[]; body: { x: number; z: number; run: number; hip: number }[]; rests: number[]; turned: number[]; free: boolean[][]; hands: { palm: number[]; faces: number[] }[][]; wheels: ReturnType<typeof scene>['wheels'] | null; legs: number[][][]; stub: Piece | null; tools: ReturnType<typeof scene>['tools']; guns: (ReturnType<typeof gunOf>)[]; fists: number[][][] }
/** Every ankle, wrist and head of a crew through a whole stop, from the call until they stand by the garage again. */
function played(broken: Partial<Record<Part, number>>, luck = 0): Frame[] {
  const c = newCondition();
  Object.assign(c.parts, broken);
  const plan = planOf(c);
  const T = stopTime(jobs(c));
  const kept = [0, 1, 2, 3].map(w => !(w % 2) && plan.wheels[w] !== 'gone');
  const men = Array.from({ length: CREW }, (_, i) => stand(i));
  const people = createTroupe(figure, CREW);
  const grey = new THREE.Color(0.2, 0.2, 0.2);
  men.forEach((_, i) => people.wear(i, grey, grey, grey, 0, lookOf('albion', i, 'crew')));
  const store = sheet(people);
  const point = (i: number, bone: Bone): number[] => {
    const { from: p } = figure.rest[bone];
    const o = i * WIDE * 4 + BONES.indexOf(bone) * 12;
    return [0, 4, 8].map(r => store[o + r] * p.x + store[o + r + 1] * p.y + store[o + r + 2] * p.z + store[o + r + 3]);
  };
  // The middle of an open palm, and which way it faces: the right hand is the left one in a mirror.
  const { wrist, along, palm } = handOf(figure);
  const middle = wrist.clone().addScaledVector(along, 0.09).addScaledVector(palm, 0.014);
  const handAt = (i: number, side: 'L' | 'R'): { palm: number[]; faces: number[] } => {
    const o = i * WIDE * 4 + BONES.indexOf(`hand.${side}`) * 12;
    const of = (v: THREE.Vector3, w: number): number[] => [0, 4, 8].map(r => store[o + r] * (side === 'L' ? v.x : -v.x) + store[o + r + 1] * v.y + store[o + r + 2] * v.z + w * store[o + r + 3]);
    const f = of(palm, 0);
    const long = Math.hypot(...f);
    return { palm: of(middle, 1), faces: f.map(n => n / long) };
  };
  /** The middle of what a hand is closed round. */
  const fist = (i: number, side: 'L' | 'R'): number[] => {
    const o = i * WIDE * 4 + BONES.indexOf(`hand.${side}`) * 12, v = wrist.clone().addScaledVector(along, 0.09).addScaledVector(palm, 0.034);
    return [0, 4, 8].map(r => store[o + r] * (side === 'L' ? v.x : -v.x) + store[o + r + 1] * v.y + store[o + r + 2] * v.z + store[o + r + 3]);
  };
  // Which way the head is turned from the hips.
  const facing = (i: number, bone: Bone): number => {
    const o = i * WIDE * 4 + BONES.indexOf(bone) * 12;
    return Math.atan2(store[o + 10], store[o + 2]);
  };
  const dt = 1 / 60;
  const mends = mendsAt({ phase: 'stop', left: T, total: T, jobs: jobs(c), off: 0, late: 0, held: false }, plan);
  const frames: Frame[] = [];
  for (let e = -4; e < T + 9; e += dt) {
    const back = e > T + WATCH;
    const s = back ? resting(e, kept) : scene({ e, T, plan, mends, luck, snag: luck > 3 ? countOf(luck).indexOf(4) : -1, dx: 0, dz: 0, togo: Math.max(0, -e * 20) - 3.2 * Math.max(0, e - T) ** 2, go: e > T ? 1 : 0, held: false, now: e, away: e > T ? e - T : undefined });
    walk(men, s.asks, dt);
    men.forEach((m, i) => people.pose(i, { x: m.x, y: 0, z: m.z, a: m.a, hip: m.hip, lean: m.lean, step: m.stride, run: clamp(m.pace / RUN, 0, 1), left: m.left, right: m.right, look: m.look, dt, up: m.up, grip: back ? undefined : s.asks[i].grip, faces: back ? undefined : s.asks[i].faces, rests: m.rests, gun: gunOf(s, men, i) }));
    frames.push({
      legs: men.map((_, i) => (['thigh.L', 'shin.L', 'foot.L', 'thigh.R', 'shin.R', 'foot.R'] as const).map(b => point(i, b))), stub: 'wings' in s ? s.wings.tail.old ?? null : null, tools: 'tools' in s ? s.tools : [],
      guns: [0, 3, 6, 9].map(i => gunOf(s, men, i)), fists: [0, 3, 6, 9].map(i => [fist(i, 'L'), fist(i, 'R')]),
      rests: men.map(m => m.rests ?? 0), e, body: men.map(m => ({ x: m.x, z: m.z, run: m.pace / RUN, hip: m.hip })),
      at: men.map((_, i) => Object.fromEntries(Object.entries(START).map(([k, b]) => [k, point(i, b)]))),
      turned: men.map((_, i) => facing(i, 'head') - facing(i, 'hips')),
      free: men.map(m => [m.left, m.right].map(h => !h)),
      treads: men.map((_, i) => (back ? null : s.asks[i].faces!.map(v => (Math.hypot(...v) ? [...v] : null)))),
      hands: men.map((_, i) => [handAt(i, 'L'), handAt(i, 'R')]), wheels: back ? null : (s as ReturnType<typeof scene>).wheels
    });
  }
  people.dispose();
  return frames;
}
const gap = (a: number[], b: number[]): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Whoever has a foot in a wheel that lies on the ground, or on its edge, from the stop until three seconds after the go. */
function trodden(frames: Frame[], T: number): string[] {
  const said = new Set<string>();
  for (const f of frames) if (f.e > 0 && f.e < T + 3) f.wheels?.forEach((w, k) => {
    for (const v of [w.old, w.fresh]) if (v && v.tip > 0.5 && v.at[1] < 0.5) f.at.forEach((now, i) => {
      for (const n of ['ankle.L', 'ankle.R']) if (Math.hypot(now[n][0] - v.at[0], now[n][2] - v.at[2]) < (k > 1 ? 0.335 : 0.325) + 0.12) said.add(`${n} of ${i} in ${k}, ${(f.e - T).toFixed(1)} s after the go`);
    });
  });
  return [...said];
}
const STOPS: [string, Partial<Record<Part, number>>, number][] = [['tyres alone', {}, 0], ['a front wing gone', { frontWing: 0 }, 1], ['both wings bent and an engine to see to', { frontWing: 0.2, rearWing: 0.2, engine: 0.3 }, 2]];

describe.each(STOPS)('a stop for %s', (_, broken, luck) => {
  let frames: Frame[];
  beforeAll(() => void (frames = played(broken, luck)));

  it('lays a palm on the tread it has hold of, and not the edge of a hand', () => {
    const off: number[] = [];
    const since = new Map<string, number>();
    for (const f of frames) f.treads.forEach((both, i) => [0, 1].forEach(n => {
      const v = both?.[n];
      const k = `${i} ${n}`;
      since.set(k, v ? (since.get(k) ?? 0) + 1 : 0);
      // Once it has had a third of a second to get there.
      if (v && since.get(k)! > 20) off.push(v.reduce((sum, u, q) => sum + u * f.hands[i][n].faces[q], 0));
    }));
    expect(off.length).toBeGreaterThan(500);
    off.sort((a, b) => a - b);
    expect(off[Math.floor(off.length * 0.1)]).toBeGreaterThan(0.75);
  });
  it('never moves a foot faster than a foot goes', () => {
    const jumps: string[] = [];
    for (let k = 1; k < frames.length; k++) frames[k].at.forEach((now, i) => {
      const [a, b] = [frames[k - 1], frames[k]];
      const body = Math.hypot(b.body[i].x - a.body[i].x, b.body[i].z - a.body[i].z);
      for (const f of ['ankle.L', 'ankle.R']) {
        const d = gap(now[f], a.at[i][f]);
        // Somebody at a run throws the free foot forward at about three times his own pace.
        if (d > Math.max(0.105, 3 * body)) jumps.push(`${d.toFixed(2)} ${f} of ${i} at ${b.e.toFixed(2)} run ${b.body[i].run.toFixed(2)} hip ${b.body[i].hip.toFixed(2)}`);
      }
    });
    expect(jumps).toEqual([]);
  });
  it('never moves a hand faster than a hand goes', () => {
    const jumps: string[] = [];
    for (let k = 1; k < frames.length; k++) frames[k].at.forEach((now, i) => {
      const [a, b] = [frames[k - 1], frames[k]];
      for (const h of ['wrist.L', 'wrist.R']) {
        const body = Math.hypot(b.body[i].x - a.body[i].x, b.body[i].z - a.body[i].z);
        const v = (gap(now[h], a.at[i][h]) - body) * 60;
        if (v > 9) jumps.push(`${v.toFixed(1).padStart(4, '0')} m/s ${h} of ${i} at ${b.e.toFixed(2)} run ${b.body[i].run.toFixed(2)} ${a.free[i]} ${b.free[i]}`);
      }
    });
    expect(jumps).toEqual([]);
  });
  it('has nobody hold a hand up in the air where a knee might be', () => {
    const [bad, held] = [new Set<string>(), new Map<string, number>()];
    let seen = 0;
    for (const f of frames) for (let i = 0; i < CREW; i++) for (const n of [0, 1]) {
      const key = `${i} ${n ? 'right' : 'left'}`;
      const long = f.rests[i] & (1 << n) ? (held.get(key) ?? 0) + 1 : 0;
      held.set(key, long);
      if (long < 40) continue;
      seen++;
      // From the palm to the bone of the thigh it is on, at the nearest: a leg in its overalls, and hardly any air.
      const [hip, knee] = [f.legs[i][n * 3], f.legs[i][n * 3 + 1]];
      const { palm } = f.hands[i][n];
      const way = knee.map((v, k) => v - hip[k]);
      const u = clamp(way.reduce((s, v, k) => s + v * (palm[k] - hip[k]), 0) / way.reduce((s, v) => s + v * v, 0), 0, 1);
      const d = gap(palm, hip.map((v, k) => v + way[k] * u));
      if (d > 0.13) bad.add(`${key} ${d.toFixed(3)} at ${f.e.toFixed(2)}`);
    }
    expect(seen).toBeGreaterThan(150);
    expect([...bad]).toEqual([]);
  });
  it('gets up and goes down as somebody does who weighs something', () => {
    const wrong: string[] = [];
    for (let k = 2; k < frames.length; k++) if (frames[k].e > -3.8) frames[k].at.forEach((now, i) => {
      const [a, b] = [frames[k - 2].at[i].hips, frames[k - 1].at[i].hips];
      const c = now.hips;
      const at = `of ${i} at ${frames[k].e.toFixed(2)}`;
      if (Math.abs(c[1] - b[1]) > 0.034) wrong.push(`${((c[1] - b[1]) * 100).toFixed(1)} cm up or down in a picture ${at}`);
      // Nor does a run end from one picture to the next: his hips go on over his feet.
      const jolt = Math.hypot(c[0] - 2 * b[0] + a[0], c[2] - 2 * b[2] + a[2]) * 3600;
      if (jolt > 120) wrong.push(`${jolt.toFixed(0)} m/s2 along the ground ${at}`);
    });
    expect(wrong).toEqual([]);
  });
  it('turns nobody\'s head faster than a neck does', () => {
    const wrong: string[] = [];
    for (let k = 1; k < frames.length; k++) frames[k].turned.forEach((now, i) => {
      const by = now - frames[k - 1].turned[i];
      const speed = Math.abs(Math.atan2(Math.sin(by), Math.cos(by))) * 60 * (180 / Math.PI);
      if (speed > 580) wrong.push(`${speed.toFixed(0)} degrees a second, ${i} at ${frames[k].e.toFixed(2)}`);
    });
    expect(wrong).toEqual([]);
  });
  it('has every gun in a hand round its handle from the call to the end, and the other hand under it', () => {
    const wrong: string[] = [];
    const under = [0, 0, 0, 0];
    const lapse = new Map<string, number>();
    for (const f of frames) f.guns.forEach((g, w) => {
      const [k, m] = [Math.cos(g!.tip), Math.sin(g!.tip)];
      const nose = new THREE.Vector3(k * Math.cos(g!.turn), -m, k * Math.sin(g!.turn)), up = new THREE.Vector3(m * Math.cos(g!.turn), k, m * Math.sin(g!.turn)), at = new THREE.Vector3(...g!.at);
      const off = (p: number[], a: THREE.Vector3, along: THREE.Vector3): [number, number] => {
        const d = new THREE.Vector3(...p).sub(a), u = d.dot(along);
        return [d.addScaledVector(along, -u).length(), u];
      };
      // The handle leans back from the motor; it is seventeen centimetres long.
      const handle = up.clone().applyAxisAngle(new THREE.Vector3().crossVectors(up, nose), 0.18);
      const [far, u] = off(f.fists[w][g!.trigger], at.clone().addScaledVector(up, -0.13).addScaledVector(nose, -0.075), handle);
      const free = f.hands[w * 3][1 - g!.trigger];
      const [round] = off(free.palm, at, nose);
      const bad = far > 0.025 || Math.abs(u) > 0.05 || (g!.both && (round < 0.05 || round > 0.08 || free.faces[0] * up.x + free.faces[1] * up.y + free.faces[2] * up.z < 0.6));
      const since = lapse.get(`${w}`);
      if (g!.both) under[w]++;
      if (!bad) lapse.delete(`${w}`);
      else if (since === undefined) lapse.set(`${w}`, f.e);
      else if (f.e - since > 0.4) wrong.push(`${w} at ${f.e.toFixed(2)}: ${(far * 100).toFixed(1)} cm off, ${(u * 100).toFixed(1)} along; ${g!.both} ${(round * 100).toFixed(1)} faces ${free.faces.map(v => v.toFixed(1))}`);
    });
    for (const n of under) expect(n).toBeGreaterThan(60 * 5);
    expect(wrong).toEqual([]);
  });
  it('has nobody standing in a wheel that lies there', () => {
    expect(trodden(frames, stopTime(jobs(Object.assign(newCondition(), { parts: { ...newCondition().parts, ...broken } }))))).toEqual([]);
  });
  it('leaves a foot that is down where it is', () => {
    // Slid along the ground, all told, by anybody.
    const slid = new Map<string, number>();
    for (let k = 1; k < frames.length; k++) frames[k].at.forEach((now, i) => {
      for (const f of ['ankle.L', 'ankle.R']) {
        const [p, q] = [frames[k - 1].at[i][f], now[f]];
        const flat = Math.hypot(p[0] - q[0], p[2] - q[2]);
        if (Math.max(p[1], q[1]) < 0.085 && flat > 0.002) slid.set(`${f} of ${i}`, (slid.get(`${f} of ${i}`) ?? 0) + flat);
      }
    });
    const worst = [...slid].sort((a, b) => b[1] - a[1]);
    expect(worst[0][1]).toBeLessThan(0.15);
  });
});

// From four on with a nut that takes the gun twice.
describe.each([0, 1, 2, 3, 4, 5, 6, 7])('whichever corner is the quick one (%i)', luck => {
  let frames: Frame[];
  beforeAll(() => void (frames = played({}, luck)));

  it('has every wheel that is off the ground in two hands, low down, with their palms on the rubber', () => {
    const wrong: string[] = [];
    const since = new Map<string, number>();
    let seen = 0;
    for (const f of frames) f.wheels?.forEach((wheel, w) => {
      const r = w > 1 ? 0.335 : 0.325;
      ([['old', wheel.old, w * 3 + 1], ['new', wheel.fresh, w * 3 + 2]] as const).forEach(([which, v, i]) => {
        // From where it is clear of the axle until it is let down, or home on the next one.
        if (!v || f.e < 1 || v.tip > 0.02 || v.at[1] < r + 0.02 || Math.abs(v.at[2] - HUBS[w][2]) < 0.14) return;
        seen++;
        f.hands[i].forEach((h, n) => {
          const [ax, az] = [Math.cos(v.turn), Math.sin(v.turn)];
          const d = [h.palm[0] - v.at[0], h.palm[1] - v.at[1], h.palm[2] - v.at[2]];
          const u = d[0] * ax + d[2] * az;
          const out = [d[0] - u * ax, d[1], d[2] - u * az];
          const far = Math.hypot(...out);
          const inwards = -(h.faces[0] * out[0] + h.faces[1] * out[1] + h.faces[2] * out[2]) / far;
          const [off, half] = [far - r, w > 1 ? 0.225 : 0.16];
          if (Math.abs(off) <= 0.04 && inwards > 0.55 && Math.abs(u) <= half && out[1] < 0.04) return;
          // It gives a little for as long as it takes to catch it, or to set it down.
          const who = `${which} ${w} hand ${n}`;
          const lapse = since.get(who);
          if (lapse === undefined || f.e - lapse > 0.12) since.set(who, f.e);
          else if (f.e - lapse > 0.06 || Math.abs(off) > 0.05) wrong.push(`${who} at ${f.e.toFixed(2)}: ${(off * 100).toFixed(1)} cm off, along ${u.toFixed(2)}, up ${out[1].toFixed(2)}, facing in ${inwards.toFixed(2)}`);
        });
      });
    });
    expect(seen).toBeGreaterThan(100);
    expect(wrong).toEqual([]);
  });
  it('has every gun in a hand round its handle from the call to the end, and the other hand under it', () => {
    const wrong: string[] = [];
    const under = [0, 0, 0, 0];
    const lapse = new Map<string, number>();
    for (const f of frames) f.guns.forEach((g, w) => {
      const [k, m] = [Math.cos(g!.tip), Math.sin(g!.tip)];
      const nose = new THREE.Vector3(k * Math.cos(g!.turn), -m, k * Math.sin(g!.turn)), up = new THREE.Vector3(m * Math.cos(g!.turn), k, m * Math.sin(g!.turn)), at = new THREE.Vector3(...g!.at);
      const off = (p: number[], a: THREE.Vector3, along: THREE.Vector3): [number, number] => {
        const d = new THREE.Vector3(...p).sub(a), u = d.dot(along);
        return [d.addScaledVector(along, -u).length(), u];
      };
      // The handle leans back from the motor; it is seventeen centimetres long.
      const handle = up.clone().applyAxisAngle(new THREE.Vector3().crossVectors(up, nose), 0.18);
      const [far, u] = off(f.fists[w][g!.trigger], at.clone().addScaledVector(up, -0.13).addScaledVector(nose, -0.075), handle);
      const free = f.hands[w * 3][1 - g!.trigger];
      const [round] = off(free.palm, at, nose);
      const bad = far > 0.025 || Math.abs(u) > 0.05 || (g!.both && (round < 0.05 || round > 0.08 || free.faces[0] * up.x + free.faces[1] * up.y + free.faces[2] * up.z < 0.6));
      const since = lapse.get(`${w}`);
      if (g!.both) under[w]++;
      if (!bad) lapse.delete(`${w}`);
      else if (since === undefined) lapse.set(`${w}`, f.e);
      else if (f.e - since > 0.4) wrong.push(`${w} at ${f.e.toFixed(2)}: ${(far * 100).toFixed(1)} cm off, ${(u * 100).toFixed(1)} along; ${g!.both} ${(round * 100).toFixed(1)} faces ${free.faces.map(v => v.toFixed(1))}`);
    });
    for (const n of under) expect(n).toBeGreaterThan(60 * 5);
    expect(wrong).toEqual([]);
  });
  it('has nobody standing in a wheel that lies there', () => {
    expect(frames.some(f => f.wheels?.some(w => w.old && w.old.tip > 0.5))).toBe(true);
    expect(trodden(frames, stopTime(jobs(newCondition())))).toEqual([]);
  });
  it('has nobody on his feet beside the car with his legs a long way apart', () => {
    const wide = new Map<number, number>();
    const said: string[] = [];
    for (const f of frames) f.at.forEach((now, i) => {
      const [l, r] = [now['ankle.L'], now['ankle.R']];
      const apart = Math.hypot(l[0] - r[0], l[2] - r[2]);
      const long = apart > 0.75 && f.body[i].hip > 0.8 && f.body[i].run < 0.25 && f.e > 0 && f.e < 5 ? (wide.get(i) ?? 0) + 1 / 60 : 0;
      wide.set(i, long);
      if (long > 0.1) said.push(`${i} at ${f.e.toFixed(2)}: ${apart.toFixed(2)} m, hip ${f.body[i].hip.toFixed(2)} run ${f.body[i].run.toFixed(2)}`);
    });
    expect(said).toEqual([]);
  });
});

it('leaves little behind for the collector while a crew is at work', () => {
  const people = createTroupe(figure, CREW);
  const men = Array.from({ length: CREW }, (_, i) => stand(i));
  const plan = planOf(newCondition());
  const T = stopTime(jobs(newCondition()));
  const dt = 1 / 60;
  // Worked out beforehand, since what the choreography makes is not what is weighed.
  const poses: Parameters<Troupe['pose']>[1][][] = [];
  for (let e = -1; e < T + 1; e += dt) {
    const s = scene({ e, T, plan, luck: 0, dx: 0, dz: 0, togo: 0, go: 0, held: false, now: e });
    walk(men, s.asks, dt);
    poses.push(men.map((m, i) => ({ x: m.x, y: 0, z: m.z, a: m.a, hip: m.hip, lean: m.lean, step: m.stride, run: clamp(m.pace / RUN, 0, 1), left: m.left, right: m.right, look: m.look, dt, up: m.up, grip: s.asks[i].grip, faces: s.asks[i].faces && [[...s.asks[i].faces[0]], [...s.asks[i].faces[1]]] as [[number, number, number], [number, number, number]] })));
  }
  const eye = new THREE.Vector3(3, 1.6, 6);
  const [weighed, sends]: number[][] = [[], []];
  for (let round = 0; round < 10; round++) for (let k = 0; k + 10 <= poses.length; k += 10) {
    const before = process.memoryUsage().heapUsed;
    for (let j = k; j < k + 10; j++) {
      for (let i = 0; i < CREW; i++) people.pose(i, poses[j][i]);
      people.flush(eye);
    }
    // Sending them off by itself, with a few wheels and jacks set down as well.
    const between = process.memoryUsage().heapUsed;
    for (let j = 0; j < 10; j++) {
      for (let q = 0; q < 8; q++) people.blot(1.5, 0.1, q + 0.5, 0.5, 0.5, 0.4);
      people.flush(eye, 200, 26, eye);
    }
    const sent = (process.memoryUsage().heapUsed - between) / 10 / 1024;
    if (sent > 0 && round > 5) sends.push(sent);
    // Less than nothing where the collector came by in the middle of it; and the first few times round it is not yet compiled.
    const more = (between - before) / 10 / 1024 / CREW;
    if (more > 0 && round > 5) weighed.push(more);
  }
  people.dispose();
  // Kilobytes for each of them in a picture: it was twenty when every picture made its lists and its functions anew, and seven while posing was one long function; it is about three and a half.
  expect(weighed.sort((a, b) => a - b)[weighed.length >> 1]).toBeLessThan(4.8);
  // And all of them together, once posed: seven while every picture had its own functions and lists, and less than one now.
  expect(sends.sort((a, b) => a - b)[sends.length >> 1]).toBeLessThan(2.5);
});

describe('what is left of a wing that was torn off', () => {
  /** An end plate, the piece of plane it carries and the flap on that, from the middle of the whole wing. */
  const LEFT = [[-0.3, 0.04, 0.12, 0.2, 0.1, 0.5], [-0.31, 0.1, 0.2, -0.02, 0.3, 0.5], [-0.31, -0.405, 0.49, 0.3, 0.33, 0.51]];
  const inIt = (p: Piece, v: number[]): boolean => {
    const [x, y, z] = [v[0] - p[0], v[1] - p[1], v[2] - p[2]];
    const [x1, z1] = [x * Math.cos(p[3]) - z * Math.sin(p[3]), x * Math.sin(p[3]) + z * Math.cos(p[3])];
    const [y1, z2] = [y * Math.cos(p[4]) + z1 * Math.sin(p[4]), -y * Math.sin(p[4]) + z1 * Math.cos(p[4])];
    const q = [x1 * Math.cos(p[5]) + y1 * Math.sin(p[5]), -x1 * Math.sin(p[5]) + y1 * Math.cos(p[5]), z2];
    return LEFT.some(b => q.every((n, k) => n > b[k] && n < b[k + 3]));
  };
  it.each([['the rear one', { rearWing: 0 }], ['both', { frontWing: 0, rearWing: 0 }]] as const)('has nobody\'s leg in it, and no ratchet out in a hand that is full: %s', (_, broken) => {
    const frames = played(broken);
    const legs = new Set<string>();
    const loose = new Set<string>();
    let seen = 0;
    for (const f of frames) {
      if (f.stub && f.e > 0.8) {
        seen++;
        f.legs.forEach((l, i) => [0, 1, 3, 4].forEach(k => [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9].forEach(q => inIt(f.stub!, l[k].map((v, n) => v + (l[k + 1][n] - v) * q)) && legs.add(`${i} at ${f.e.toFixed(1)}`))));
      }
      for (const t of f.tools) if (t.out > 0.9 && f.e > 0.6 && f.e < 2.6) {
        const wrist = f.at[t.who][t.hand === 'left' ? 'wrist.L' : 'wrist.R'];
        if (gap(wrist, [...t.pin]) > 0.5) loose.add(`${t.who} at ${f.e.toFixed(1)}`);
      }
    }
    expect(seen).toBeGreaterThan(60);
    expect([...legs]).toEqual([]);
    expect([...loose]).toEqual([]);
  });
});
