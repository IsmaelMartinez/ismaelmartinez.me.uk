/**
 * How the pit crew move from one picture to the next: whole stops played on the figures themselves, sixty times a second,
 * with what every hand and foot did written down. Nothing here looks at how it is worked out.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { clamp } from '../../src/games/engine/math';
import { CREW, resting, RUN, scene, stand, walk, WATCH } from '../../src/games/grandprix/change';
import { jobs, newCondition, planOf, stopTime, type Part } from '../../src/games/grandprix/damage';
import { createTroupe, loadShapes, WIDE, type Figure, type Troupe } from '../../src/games/grandprix/gl/figure';
import { lookOf } from '../../src/games/grandprix/gl/looks';

const BONES = ['hips', 'chest', 'head', 'upper.L', 'fore.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L', 'upper.R', 'fore.R', 'hand.R', 'thigh.R', 'shin.R', 'foot.R'] as const;
type Bone = (typeof BONES)[number];
let figure: Figure;

beforeAll(async () => {
  const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 100 }) : () => undefined), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, width: 1, height: 1 }) });
  const packed = readFileSync(new URL('../../src/games/grandprix/assets/crew.bin', import.meta.url)).toString('base64');
  const plain = new THREE.Texture();
  figure = { ...(await loadShapes(`data:application/octet-stream;base64,${packed}`)), mask: plain, normal: plain, staff: plain, staffN: plain, faces: plain, headMask: plain, headN: plain, most: 1e9 };
});

const sheet = (people: Troupe): Float32Array => {
  const s = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '', defines: {} };
  ((people.mesh.children[0] as THREE.Mesh).material as THREE.Material).onBeforeCompile(s as never, null as never);
  return s.uniforms.bones.value.image.data as Float32Array;
};
const START: Record<string, Bone> = { 'ankle.L': 'foot.L', 'ankle.R': 'foot.R', 'wrist.L': 'hand.L', 'wrist.R': 'hand.R', 'head': 'head' };

interface Frame { e: number; at: Record<string, number[]>[]; body: { x: number; z: number; run: number; hip: number }[]; free: boolean[][] }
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
  const dt = 1 / 60;
  const frames: Frame[] = [];
  for (let e = -4; e < T + 9; e += dt) {
    const back = e > T + WATCH;
    const s = back ? resting(e, kept) : scene({ e, T, plan, luck, dx: 0, dz: 0, togo: Math.max(0, -e * 20) - 3.2 * Math.max(0, e - T) ** 2, go: e > T ? 1 : 0, held: false, now: e, away: e > T ? e - T : undefined });
    walk(men, s.asks, dt);
    men.forEach((m, i) => people.pose(i, { x: m.x, y: 0, z: m.z, a: m.a, hip: m.hip, lean: m.lean, step: m.stride, run: clamp(m.pace / RUN, 0, 1), left: m.left, right: m.right, look: m.look, dt, up: m.up, grip: back ? undefined : s.asks[i].grip }));
    frames.push({
      e, body: men.map(m => ({ x: m.x, z: m.z, run: m.pace / RUN, hip: m.hip })),
      at: men.map((_, i) => Object.fromEntries(Object.entries(START).map(([k, b]) => [k, point(i, b)]))),
      free: men.map(m => [m.left, m.right].map(h => !h))
    });
  }
  people.dispose();
  return frames;
}
const gap = (a: number[], b: number[]): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const STOPS: [string, Partial<Record<Part, number>>, number][] = [['tyres alone', {}, 0], ['a front wing gone', { frontWing: 0 }, 1], ['both wings bent and an engine to see to', { frontWing: 0.2, rearWing: 0.2, engine: 0.3 }, 2]];

describe.each(STOPS)('a stop for %s', (_, broken, luck) => {
  let frames: Frame[];
  beforeAll(() => void (frames = played(broken, luck)));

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
