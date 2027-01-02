/** The end of the way home, played on the drawn figures sixty times a second: the driver climbing out and the crew who run in, with what every hand and foot did written down. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createArrival, driverAt, engineAt, mateAt, marshalAt, MATES, noisesOf, PODS, rollsIn, shotsOf, stirsAt, viewAt, wheelAt, type Arrival, type Place } from '../../src/games/grandprix/arrival';
import { createTroupe, loadShapes, WIDE, type Figure } from '../../src/games/grandprix/gl/figure';
import { lookOf } from '../../src/games/grandprix/gl/looks';

const BONES = ['hips', 'chest', 'head', 'upper.L', 'fore.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L', 'upper.R', 'fore.R', 'hand.R', 'thigh.R', 'shin.R', 'foot.R'];
const PARTS = ['foot.L', 'foot.R', 'hand.L', 'hand.R', 'head'] as const;
type Part = (typeof PARTS)[number];
let figure: Figure;
beforeAll(async () => {
  const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 100 }) : () => undefined), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, width: 1, height: 1 }) });
  const packed = readFileSync(new URL('../../src/games/grandprix/assets/crew.bin', import.meta.url)).toString('base64');
  const plain = new THREE.Texture();
  figure = { ...(await loadShapes(`data:application/octet-stream;base64,${packed}`)), mask: plain, normal: plain, staff: plain, staffN: plain, faces: plain, headMask: plain, headN: plain, most: 1e9 };
});

const DT = 1 / 60;
type Said = (t: number, n: number, at: (part: Part) => number[], was: ((part: Part) => number[]) | null) => void;
/** Number 0 is the driver, then the six who run in, then the marshal. The driver goes along with the car until it stands. */
function played(p: Arrival, say: Said): void {
  const people = createTroupe(figure, MATES + 2);
  const grey = new THREE.Color(0.2, 0.2, 0.2);
  for (let i = 0; i < MATES + 2; i++) people.wear(i, grey, grey, grey, 0, lookOf('albion', i, 'crew'));
  const s = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '', defines: {} };
  ((people.mesh.children[0] as THREE.Mesh).material as THREE.Material).onBeforeCompile(s as never, null as never);
  const store = s.uniforms.bones.value.image.data as Float32Array;
  const rest = PARTS.map(q => figure.rest[q as 'head'].from);
  let was: Float32Array | null = null;
  const from = (d: Float32Array, i: number) => (part: Part): number[] => {
    const q = rest[PARTS.indexOf(part)];
    const o = i * WIDE * 4 + BONES.indexOf(part) * 12;
    return [0, 4, 8].map(r => d[o + r] * q.x + d[o + r + 1] * q.y + d[o + r + 2] * q.z + d[o + r + 3]);
  };
  for (let t = 0; t < p.lasts; t += DT) {
    people.pose(0, { ...driverAt(p, t), dt: DT });
    for (let n = 0; n < MATES; n++) people.pose(n + 1, { ...mateAt(p, n, t), dt: DT });
    people.pose(MATES + 1, { ...marshalAt(p, t), dt: DT });
    people.flush();
    for (let i = 0; i < MATES + 2; i++) say(t, i, from(store, i), was && from(was, i));
    was = store.slice();
  }
}
const cast: [string, Arrival][] = [];
for (let k = 0; k < 24; k++) {
  const place = [1, 2, 1, 3][k % 4] as Place;
  cast.push([`${k} place ${place}`, createArrival(k * 7919 + 3, place, PODS[k % 8])]);
}

describe('the arrival', () => {
  it('has nobody\'s hand, foot or head jump, no foot in the ground or in the car, and no foot slide while it is planted', () => {
    const most: Record<string, [number, string]> = {};
    const note = (what: string, v: number, where: string): void => void (v > (most[what]?.[0] ?? -1) && (most[what] = [v, where]));
    for (const [name, p] of cast) played(p, (t, n, at, was) => {
      const where = `${name}, number ${n} at ${t.toFixed(2)}`;
      if (was && t > 0.1) for (const q of PARTS) {
        const [a, b] = [at(q), was(q)];
        note(`${n ? 'their' : 'the driver\'s'} ${q.split('.')[0]}`, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / DT, where);
      }
      for (const q of ['foot.L', 'foot.R'] as const) {
        const f = at(q);
        note('sunk', 0.06 - f[1], where);
        // The side pod is as high as it is from the cockpit's edge out to 0.68 m.
        if (Math.abs(f[0] + 0.2) < 0.7 && Math.abs(f[2]) < 0.6 && Math.abs(f[2]) > 0.32) note('in the pod', p.pod + 0.05 - f[1], where);
        const [now, then] = n ? [null, null] : [driverAt(p, t).feet, driverAt(p, Math.max(0, t - DT)).feet];
        const k = q === 'foot.L' ? 0 : 1;
        if (was && t > 0.5 && now && then && now[k].every((v, e) => v === then[k][e])) note('slides', Math.hypot(...f.map((v, e) => v - was(q)[e])), where);
      }
    });
    // A hand that is thrown up does eight metres a second, and the foot of somebody who runs in more; what jumps does thirty.
    for (const [what, top] of Object.entries({ 'the driver\'s foot': 5.5, 'the driver\'s hand': 9, 'the driver\'s head': 4.2, 'their foot': 14, 'their hand': 11, 'their head': 4, sunk: 0.02, 'in the pod': 0.02, slides: 0.01 })) expect(most[what][0], `${what}: ${most[what]?.[1]}`).toBeLessThan(top);
  });

  it('stands the camera still for whoever is calm, and only turns it', () => {
    for (const [name, p] of cast) {
      const shots = shotsOf(p);
      let moved = 0;
      for (let k = 0; k < shots.length; k++) {
        const [a, b] = [shots[k].from + 0.01, (shots[k + 1]?.from ?? p.lasts) - 0.01];
        expect(viewAt(p, shots, b, 16 / 9, true).eye, name).toEqual(viewAt(p, shots, a, 16 / 9, true).eye);
        expect(viewAt(p, shots, b, 16 / 9, true).fov, name).toBe(viewAt(p, shots, a, 16 / 9, true).fov);
        moved += Math.hypot(...viewAt(p, shots, b, 16 / 9).eye.map((v, e) => v - viewAt(p, shots, a, 16 / 9).eye[e]));
      }
      expect(moved, name).toBeGreaterThan(0.1);
    }
  });

  it('has the driver\'s head in every picture, however the screen is held, and his hands when they are up', () => {
    const out: string[] = [];
    const camera = new THREE.PerspectiveCamera();
    const at_ = new THREE.Vector3();
    for (const [name, p] of cast) {
      const shots = shotsOf(p);
      const since = (t: number, shot: number): number => t - shots[shot].from;
      played(p, (t, n, at) => {
        if (n || t < p.stops) return;
        for (const aspect of [16 / 9, 2.16, 4 / 3, 390 / 844]) for (const calm of [false, true]) {
          const q = viewAt(p, shots, t, aspect, calm);
          if (since(t, q.shot) < 0.1) continue;
          camera.fov = q.fov;
          camera.aspect = aspect;
          camera.position.set(...q.eye);
          camera.lookAt(...q.at);
          camera.updateProjectionMatrix();
          camera.updateMatrixWorld();
          for (const [part, up] of [['head', 0.16], ['hand.L', 0.08], ['hand.R', 0.08]] as const) {
            const [x, y, z] = at(part);
            // A hand that hangs may be cut off, or what is behind somebody's back.
            if (part !== 'head' && (y < at('head')[1] || q.shot > 2 && q.shot < 5)) continue;
            at_.set(x, y + up, z).project(camera);
            const off = Math.max(Math.abs(at_.x), Math.abs(at_.y));
            if (off > 1) out.push(`${name} ${part} at ${t.toFixed(2)}, picture ${q.shot}, ${aspect.toFixed(2)}: ${at_.x.toFixed(2)} ${at_.y.toFixed(2)}`);
          }
        }
      });
    }
    expect(out).toEqual([]);
  });

  it('keeps everybody who runs in out of the car, and of the way of it until it stands', () => {
    for (const [name, p] of cast) for (let t = 0; t < p.lasts; t += 0.05) {
      const { togo } = rollsIn(p, t);
      for (let n = 0; n <= MATES; n++) {
        const m = n < MATES ? mateAt(p, n, t) : marshalAt(p, t);
        // From the nose to the tail, and as wide as its wheels; the driver gets down between them, beside the tub.
        const along = m.x + togo;
        const wheels = Math.abs(along) > 0.95 && along > -2.3 && along < 2.8;
        if (t < p.stops || wheels) expect(Math.abs(m.z) > (Math.abs(along) > 3 ? 0 : 1.08), `${name}, number ${n} at ${t.toFixed(2)}: ${m.x.toFixed(2)} ${m.z.toFixed(2)}`).toBe(true);
        else expect(Math.abs(m.z), `${name}, number ${n} at ${t.toFixed(2)}`).toBeGreaterThan(0.95);
      }
    }
  });

  it('brings the car to its board without a jolt and takes the wheel off it once it stands, and the engine is dead by then', () => {
    for (const [, p] of cast) {
      let was = rollsIn(p, 0);
      let held = wheelAt(p, p.stops);
      for (let t = DT; t < p.lasts; t += DT) {
        const now = rollsIn(p, t);
        expect(now.togo).toBeLessThanOrEqual(was.togo);
        expect(Math.abs(was.togo - now.togo) / DT).toBeLessThan(8);
        if (t > p.stops) expect(now.togo).toBe(0);
        was = now;
        const wheel = wheelAt(p, t);
        if (t <= p.stops) expect(wheel).toEqual(held);
        expect(Math.hypot(...wheel.at.map((v, k) => v - held.at[k])) / DT).toBeLessThan(3);
        held = wheel;
      }
      expect(engineAt(p, p.stops - 0.5)).not.toBeNull();
      expect(engineAt(p, p.off)).toBeNull();
      expect(p.off).toBeGreaterThan(p.stops);
    }
  });

  it('has every sound at the moment of what is seen, in order, and none after its end', () => {
    for (const [name, p] of cast) {
      const all = noisesOf(p);
      expect(all.map(q => q.at)).toEqual([...all.map(q => q.at)].sort((a, b) => a - b));
      const at = (what: string): number => all.find(q => q.what === what)!.at;
      expect(Math.abs(at('cut') - p.stops)).toBeLessThan(0.04);
      // The boot is on the pod, and the feet on the ground, when they are heard.
      expect(driverAt(p, at('land')).feet![0][1]).toBeLessThan(0.03);
      expect(driverAt(p, at('land') - 0.1).feet![0][1]).toBeGreaterThan(0.03);
      expect(Math.abs(driverAt(p, at('boot')).feet![1][1] - p.pod), name).toBeLessThan(0.02);
      // And nothing between the last of the engine and the roar but the metal and the wheel.
      expect(all.filter(q => q.at > p.stops + 0.05 && q.at < p.stands - 0.1).every(q => ['tick', 'click', 'clunk'].includes(q.what))).toBe(true);
      if (p.place === 1) expect(all.some(q => q.what === 'slap')).toBe(true);
      expect(all.at(-1)!.at).toBeLessThan(p.lasts);
      expect(stirsAt(p, p.stops + 0.3)).toBeLessThan(stirsAt(p, p.stands + 0.2) / 2);
    }
  });

  it('is as long as it is worth, and never the same twice', () => {
    const [win, second] = [createArrival(30, 1), createArrival(30, 2)].map(p => p.lasts);
    expect(second).toBeLessThan(6.5);
    expect(win).toBeGreaterThan(second + 0.3);
    expect(win).toBeLessThan(7.2);
    const told = Array.from({ length: 200 }, (_, k) => {
      const p = createArrival(k * 7919 + 3, 1);
      return [p.up, p.turns, p.before, p.far, ...p.mates.map(m => m.deed)].join();
    });
    expect(new Set(told).size).toBeGreaterThan(110);
    const shots = shotsOf(createArrival(30, 1));
    shots.slice(1).forEach((q, k) => expect(q.from - shots[k].from).toBeGreaterThan(0.6));
  });
});

describe('who gets out of the car', () => {
  it('is the same man as on the podium, in the same helmet, whoever won and whoever else is there', () => {
    // Nobody in that scene is given looks by his number in the crew but the crew.
    for (const scene of ['home', 'podium']) {
      const source = readFileSync(new URL(`../../src/games/grandprix/gl/${scene}.ts`, import.meta.url), 'utf8');
      expect(source).toMatch(/helmeted\((field\[mine\]\.entry\.)?driver, \[.*\], Boolean\(helmet\)\)/);
      expect(source).toMatch(/wornOn\(helmet/);
    }
  });
});
