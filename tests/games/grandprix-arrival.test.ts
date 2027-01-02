/** The end of the way home, played on the drawn figures sixty times a second: the driver climbing out and the crew who run in, with what every hand and foot did written down. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { teamCheers, createArrival, driverAt, engineAt, mateAt, marshalAt, MATES, noisesOf, rollsIn, shotsOf, stirsAt, viewAt, wheelAt, type Arrival, type Place, stanceOf } from '../../src/games/grandprix/arrival';
import { createTroupe, loadShapes, WIDE, type Figure } from '../../src/games/grandprix/gl/figure';
import { lookOf } from '../../src/games/grandprix/gl/looks';

const BONES = ['hips', 'chest', 'head', 'upper.L', 'fore.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L', 'upper.R', 'fore.R', 'hand.R', 'thigh.R', 'shin.R', 'foot.R'];
const PARTS = ['foot.L', 'foot.R', 'hand.L', 'hand.R', 'head', 'upper.L', 'upper.R', 'shin.L', 'shin.R'] as const;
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
type Where = (part: Part, tip?: boolean) => number[];
type Said = (t: number, n: number, at: Where, was: Where | null) => void;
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
  const from = (d: Float32Array, i: number) => (part: Part, tip = false): number[] => {
    // Where the bone begins, or ends.
    const q = tip ? new THREE.Vector3(...figure.facts.bones[part][1]) : rest[PARTS.indexOf(part)];
    const o = i * WIDE * 4 + BONES.indexOf(part) * 12;
    return [0, 4, 8].map(r => d[o + r] * q.x + d[o + r + 1] * q.y + d[o + r + 2] * q.z + d[o + r + 3]);
  };
  for (let t = 0; t < p.lasts; t += DT) {
    people.pose(0, { ...driverAt(p, t), anew: p.skips > 0 && t >= p.down && t - DT < p.down, dt: DT });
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
  cast.push([`${k} place ${place}`, createArrival(k * 7919 + 3, place, k % 8)]);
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
    expect(second).toBeLessThan(7.35);
    expect(win).toBeGreaterThan(second + 0.3);
    expect(win).toBeLessThan(8.9);
    const told = Array.from({ length: 200 }, (_, k) => {
      const p = createArrival(k * 7919 + 3, 1);
      return [p.up, p.before, p.far, ...p.mates.map(m => m.deed)].join();
    });
    // Two arms, two sides, two ends and which of two has the helmet: which gesture, and not how many.
    expect(new Set(told).size).toBe(16);
    const shots = shotsOf(createArrival(30, 1));
    shots.slice(1).forEach((q, k) => expect(q.from - shots[k].from).toBeGreaterThan(0.6));
  });
});

/** The padded edge of the cockpit, as `brim` in `scripts/grandprix/car.py` draws it, and the bead on it. */
const RIM = Array.from({ length: 180 }, (_, k) => {
  const [c, s] = [Math.cos((k * Math.PI) / 90), Math.sin((k * Math.PI) / 90)];
  const [x, z] = [0.115 + 0.475 * Math.sign(c) * Math.abs(c) ** 0.8, 0.222 * Math.sign(s) * Math.abs(s) ** 0.78];
  return [x, 0.614 + 0.012 * (1 - Math.abs(z) / 0.222) - 0.012 * Math.max(0, x) + 0.03 * Math.max(0, Math.min(1, (-0.12 - x) / 0.12)), z];
});
const toRim = (q: number[]): number => Math.min(...RIM.map(r => Math.hypot(q[0] - r[0], q[1] - r[1], q[2] - r[2])));
/** The roll hoop, the lip of the air box over it and the cover running back from them. */
const toHoop = ([x, y, z]: number[]): number => Math.hypot(Math.max(-0.55 - x, 0, x + 0.3), Math.max(0.8 - y, 0, y - 0.99), Math.max(Math.abs(z) - 0.17, 0));
const onCar = (q: number[]): boolean => Math.min(toRim(q), toHoop(q)) < 0.09;

describe('getting out of the car', () => {
  const nine = ([1, 2, 3] as const).flatMap(place => [1, 3, 44].map(seed => createArrival(seed, place)));
  const SIDES = ['L', 'R'] as const;
  interface Driver { t: number; shins: number[][][]; palm: number[][]; wrist: number[][]; neck: number[]; shoulder: number[][]; a: number }
  let seen: { p: Arrival; all: Driver[] }[];
  beforeAll(() => {
    seen = nine.map(p => {
      const all: Driver[] = [];
      played(p, (t, n, at) => {
        if (n) return;
        const wrist = SIDES.map(s => at(`hand.${s}`));
        all.push({ t, shins: SIDES.map(s => [at(`shin.${s}`), at(`foot.${s}`)]), wrist, palm: SIDES.map((s, k) => at(`hand.${s}`, true).map((v, e) => (v + wrist[k][e]) / 2)), neck: at('head'), shoulder: SIDES.map(s => at(`upper.${s}`)), a: driverAt(p, t).a });
      });
      return { p, all };
    });
  }, 30_000);
  /** Ahead, up and to the right, as the driver has them. */
  const body = (a: number, q: number[], from: number[]): number[] => {
    const [x, y, z] = q.map((v, e) => v - from[e]);
    return [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
  };

  it('never moves a wrist more than a hand\'s length in a sixtieth of a second', () => {
    for (const { p, all } of seen) for (let k = 7; k < all.length; k++) for (const s of [0, 1]) {
      const [now, was] = [all[k], all[k - 1]].map(f => body(f.a, f.wrist[s], f.neck));
      expect(Math.hypot(...now.map((v, e) => v - was[e])), `place ${p.place} at ${all[k].t.toFixed(2)}, ${SIDES[s]}`).toBeLessThan(0.1);
    }
  });

  it('has no arm trailing behind him unless its hand has hold of the car, or is just taking hold', () => {
    for (const { p, all } of seen) for (let k = 1; k < all.length; k++) for (const s of [0, 1]) {
      const f = all[k];
      const reaches = toHoop(f.palm[s]) < 0.4 && toHoop(f.palm[s]) < toHoop(all[k - 1].palm[s]);
      if (!onCar(f.palm[s]) && !reaches) expect(body(f.a, f.wrist[s], f.shoulder[s])[0], `place ${p.place} at ${f.t.toFixed(2)}, ${SIDES[s]}`).toBeGreaterThan(-0.08);
    }
  });

  it('has a hand on the car from the moment a foot leaves the seat until he steps down off the side pod', () => {
    for (const { p, all } of seen) {
      let [spell, longest] = [0, 0];
      for (const f of all) if (f.t >= p.over && f.t < p.over + 1.14) longest = Math.max(longest, (spell = f.palm.some(onCar) ? 0 : spell + DT));
      expect(longest, `place ${p.place}`).toBeLessThanOrEqual(0.3);
    }
  });

  it('gets out in a body\'s own time, a limb after the other, and no quicker', () => {
    for (const p of nine) {
      expect(p.down - p.off, `place ${p.place}`).toBeGreaterThan(3.9);
      expect(p.down - p.over).toBeGreaterThan(1.8);
      // While he is on his way out one foot or the other is on something, always.
      for (let t = p.over; t < p.down; t += DT) {
        const now = driverAt(p, t).feet!;
        const then = driverAt(p, t - DT).feet!;
        const still = [0, 1].filter(k => now[k].every((v, e) => Math.abs(v - then[k][e]) < 1e-4));
        if (still.length) for (const k of still) expect([0.17, p.pod, 0].some(h => Math.abs(now[k][1] - h) < 0.01), `place ${p.place} at ${t.toFixed(2)}: ${now[k]}`).toBe(true);
      }
      // Not both feet off whatever they were on for more than a moment: he steps, he does not hop.
      let spell = 0;
      for (let t = p.over; t < p.down; t += DT) {
        const moves = [0, 1].every(k => driverAt(p, t).feet![k].some((v, e) => Math.abs(v - driverAt(p, t - DT).feet![k][e]) > 1e-3));
        spell = moves ? spell + DT : 0;
        expect(spell, `place ${p.place} at ${t.toFixed(2)}`).toBeLessThan(0.1);
      }
    }
  });

  it('lifts his legs clear of the cockpit\'s side, and puts neither foot nor shin through it', () => {
    for (const { p, all } of seen) for (const f of all) {
      if (f.t < p.over || f.t > p.down) continue;
      for (const [knee, ankle] of f.shins) for (let k = 0; k <= 10; k++) {
        const [x, y, z] = knee.map((v, e) => v + (ankle[e] - v) * (k / 10));
        if (x > -0.3 && x < 0.5 && Math.abs(z) > 0.19 && Math.abs(z) < 0.26) expect(y, `place ${p.place} at ${f.t.toFixed(2)}: ${x.toFixed(2)} ${z.toFixed(2)}`).toBeGreaterThan(0.64);
      }
    }
  });

  it('ducks before a foot leaves the seat, and does not step over the side bolt upright', () => {
    for (const { p, all } of seen) {
      const high = (t: number): number => all.find(q => q.t >= t)!.neck[1];
      expect(high(p.stands + 0.1) - high(p.over), `place ${p.place}`).toBeGreaterThan(0.2);
    }
  });

  it('pushes himself up off the sides of the cockpit, palms down and hands half open', () => {
    for (const { p, all } of seen) {
      const f = all.find(q => q.t > p.stands - 0.45)!;
      for (const s of [0, 1]) expect(toRim(f.palm[s]), `place ${p.place}, ${SIDES[s]}`).toBeLessThan(0.07);
      expect(driverAt(p, f.t)).toMatchObject({ flat: true, grip: 0.4 });
    }
  });

  const over = (p: Arrival, t: number, side: 'left' | 'right'): number => driverAt(p, t)[side]![1] - driverAt(p, t).y - driverAt(p, t).hip;
  it('makes one gesture for a win, on the seat: one arm, up once, held, and down once', () => {
    for (const p of nine) for (const side of ['right', 'left'] as const) {
      let [ups, was] = [0, false];
      const held: number[] = [];
      for (let t = p.stands - 0.35; t < p.lasts; t += DT) {
        // Above his chest is a gesture, and a hand that is nowhere in particular hangs.
        const high = driverAt(p, t)[side] !== null && over(p, t, side) > 0.55;
        if (high && !was) ups++;
        was = high;
        if (high && t > p.stands + 0.3 && t < p.goes) held.push(over(p, t, side));
      }
      expect(ups, `place ${p.place} ${side}`).toBe(side === 'right' && p.place === 1 ? 1 : 0);
      // It stays where it got to: no pumping, and no second thoughts.
      if (held.length) expect(Math.max(...held) - Math.min(...held), `place ${p.place}`).toBeLessThan(0.01);
    }
    for (const p of nine) if (p.place === 1) expect(p.goes - p.stands).toBeGreaterThan(0.85);
    // Anybody else straightens up and gets out.
    else expect(p.goes - p.stands, `place ${p.place}`).toBeLessThan(0.5);
  });
  it('stands still up there and on the ground: no turning from side to side, and nothing in his hands once he is down', () => {
    for (const p of nine) {
      for (let t = p.stands - 0.35; t < p.goes - 0.2; t += DT) expect(driverAt(p, t).a - stanceOf(p, t).a, `place ${p.place}`).toBe(0);
      for (let t = p.down; t < p.lasts; t += DT) expect([driverAt(p, t).left, driverAt(p, t).right]).toEqual([null, null]);
    }
  });
  it('has the knees in it as the winner\'s arm gets there, or only his arm is glad', () => {
    for (const p of nine.filter(q => q.place === 1)) {
      const hips = Array.from({ length: 30 }, (_, k) => driverAt(p, p.stands + 0.05 + k * DT).hip);
      expect(0.92 - Math.min(...hips)).toBeGreaterThan(0.04);
      expect(driverAt(p, p.goes - 0.05).hip - Math.min(...hips)).toBeGreaterThan(0.02);
    }
  });
});

describe('the ones who run in, and the one who waves the car in', () => {
  it('have the team behind them glad as the car goes by, and quiet for the pictures', () => {
    expect(teamCheers(true, 3, false)).toBe(true);
    expect(teamCheers(true, 1, true)).toBe(false);
    expect(teamCheers(true, 4, false)).toBe(false);
    expect(teamCheers(false, 1, false)).toBe(false);
  });
  const all = ([1, 2, 3] as const).flatMap(place => [1, 3, 44].map(seed => createArrival(seed, place)));
  it('lay a hand on him and leave it there, or pat twice and stop, and the rest clap, with no hand up by the helmet', () => {
    for (const p of all) {
      expect(p.mates.map(m => m.deed).sort()).toEqual(['clap', 'clap', 'clap', 'hug', 'pat', 'stand']);
      expect(p.thumps.length).toBeLessThanOrEqual(2);
      // The helmet begins some 1.65 up: it is all one sees of him.
      p.mates.forEach((m, n) => {
        for (let t = m.comes + 0.25; t < p.lasts; t += DT) for (const side of ['left', 'right'] as const) expect(mateAt(p, n, t)[side]?.[1] ?? 0, `${m.deed} at ${t.toFixed(2)}`).toBeLessThan(1.65);
      });
      p.mates.forEach((m, n) => {
        if (m.deed === 'clap') return;
        if (m.deed === 'stand') expect(mateAt(p, n, p.lasts).left ?? mateAt(p, n, p.lasts).right).toBeNull();
        // Nobody's two hands are both busy: one to a shoulder.
        else for (let t = m.comes; t < p.lasts; t += DT) expect([mateAt(p, n, t).left, mateAt(p, n, t).right].filter(Boolean).length, `${m.deed} at ${t.toFixed(2)}`).toBe(1);
        // Two pats of 0.46 s at the slowest, and then it does not stir.
        const from = m.comes + 1.2;
        for (let t = from; t < from + 1; t += DT) for (const side of ['left', 'right'] as const) {
          expect(mateAt(p, n, t)[side]?.[1] ?? 0, `${m.deed} at ${t.toFixed(2)}`).toBeCloseTo(mateAt(p, n, from)[side]?.[1] ?? 0, 2);
        }
      });
    }
  });
  it('do not hop, nor raise an arm before they set off', () => {
    for (const p of all) p.mates.forEach((m, n) => {
      for (let t = 0; t < p.lasts; t += DT) {
        const now = mateAt(p, n, t);
        expect(now.y).toBe(0);
        if (t < m.goes) for (const hand of [now.left, now.right]) if (hand) expect(hand[1]).toBeLessThan(1.45);
      }
    });
  });
  it('has the marshal beckon once, and then stand', () => {
    for (const p of all) {
      let [times, was] = [0, false];
      for (let t = 0; t < p.stops - 0.35; t += DT) {
        const out = marshalAt(p, t).right![1] > 1.55;
        if (out && !was) times++;
        was = out;
      }
      expect(times).toBe(1);
      for (let t = p.stops + 0.4; t < p.lasts; t += DT) expect([marshalAt(p, t).left, marshalAt(p, t).right]).toEqual([null, null]);
    }
  });
});

describe('the climb on an upright screen', () => {
  const pairs = ([1, 2, 3] as const).flatMap(place => [1, 3, 44].map(seed => [createArrival(seed, place), createArrival(seed, place, 0, true)] as const));
  it('is seen as far as the first leg over, and then cut to him on the ground among them', () => {
    for (const [wide, tall] of pairs) {
      expect(wide.skips).toBe(0);
      expect(wide.down - tall.down).toBeCloseTo(tall.skips, 6);
      expect(tall.skips).toBeGreaterThan(1.3);
      // Over sooner still than the cut makes it.
      expect(tall.lasts).toBeLessThan(wide.lasts - tall.skips + 0.01);
      // One foot is over the side on the pod, and the next moment both are on the ground.
      expect(driverAt(tall, tall.down - DT).feet![1][1]).toBeCloseTo(tall.pod, 1);
      for (const foot of driverAt(tall, tall.down + 0.05).feet!) expect(foot[1]).toBeLessThan(0.02);
      const shots = shotsOf(tall);
      expect(shots).toHaveLength(shotsOf(wide).length);
      expect(shots.at(-1)!.from).toBe(tall.down);
      shots.slice(1).forEach((q, k) => expect(q.from - shots[k].from).toBeGreaterThan(0.6));
      expect(noisesOf(tall).filter(q => q.what === 'land' || (q.what === 'boot' && q.at >= tall.down))).toEqual([]);
    }
  });
  it('cuts to him already among them, and is not long about leaving him there', () => {
    for (const [, tall] of pairs) {
      for (const m of tall.mates.slice(0, 3)) expect(m.comes, `place ${tall.place}`).toBeLessThan(tall.down + 0.1);
      expect(tall.lasts - tall.down).toBeLessThan(1.1);
    }
  });
  it('has him in the middle of the tall picture as he gets out, and is there at once after the cut', () => {
    const camera = new THREE.PerspectiveCamera(50, 390 / 844);
    for (const [, p] of pairs) {
      const shots = shotsOf(p);
      let was: number[] | null = null;
      played(p, (t, n, at) => {
        if (n) return;
        const head = at('head');
        if (t >= p.goes + 0.2) {
          const q = viewAt(p, shots, t, camera.aspect);
          camera.fov = q.fov;
          camera.position.set(...q.eye);
          camera.lookAt(...q.at);
          camera.updateProjectionMatrix();
          camera.updateMatrixWorld();
          const on = new THREE.Vector3(head[0], head[1] + 0.16, head[2]).project(camera);
          expect(Math.max(Math.abs(on.x), Math.abs(on.y)), `place ${p.place} at ${t.toFixed(2)}`).toBeLessThan(0.9);
        }
        // From the first frame after the cut he is where he will be standing: he does not walk over from the pod.
        if (t >= p.down && t < p.down + 0.2) {
          if (was) expect(Math.hypot(head[0] - was[0], head[2] - was[2])).toBeLessThan(0.05);
          was = [...head];
        } else if (t >= p.down + 0.2) was = null;
      });
    }
  });
});

describe('somebody standing still', () => {
  const all = ([1, 2, 3] as const).flatMap(place => [1, 3, 44].flatMap(seed => [createArrival(seed, place), createArrival(seed, place, 0, true)]));
  it('breathes, and looks round once at whoever is patting him', () => {
    for (const p of all) {
      const then: number[] = [];
      for (let t = p.down; t < p.lasts; t += DT) then.push(driverAt(p, t).hip - stanceOf(p, t).hip);
      expect(Math.max(...then) - Math.min(...then), 'his chest rises').toBeGreaterThan(0.008);
      const [was, is] = [driverAt(p, p.down).look!, driverAt(p, p.lasts - DT).look!];
      expect(Math.hypot(is[0] - was[0], is[2] - was[2]), 'his helmet turns').toBeGreaterThan(0.8);
      // And there it stays.
      expect(driverAt(p, p.held + 0.5).look).toEqual(is);
    }
  });
  it('turns his helmet along the stand while his one arm is up', () => {
    for (const p of all) if (p.place === 1) expect(Math.abs(driverAt(p, p.stands).look![2] - driverAt(p, p.goes - 0.01).look![2])).toBeGreaterThan(5);
  });
  it('stirs the stands without a step in it, cut or not', () => {
    for (const p of all) for (let t = p.stands + 0.2; t < p.lasts; t += DT) expect(Math.abs(stirsAt(p, t + DT) - stirsAt(p, t)), `at ${t.toFixed(2)}`).toBeLessThan(0.05);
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
