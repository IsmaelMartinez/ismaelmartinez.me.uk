import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createTroupe, loadShapes, type Figure, type P3, type Pose, type Troupe } from '../../src/games/grandprix/gl/figure';
import type { Soup } from '../../src/games/grandprix/gl/build';
import { driverLook, lookOf, type Look } from '../../src/games/grandprix/gl/looks';
import { bayAt, buildAwning, FLOOR, garagesAt, kitAt, lampsOn } from '../../src/games/grandprix/gl/garage';
import { Soup as RealSoup } from '../../src/games/grandprix/gl/build';
import { buildPaddock, type Mate } from '../../src/games/grandprix/gl/paddock';
import { CIRCUITS } from '../../src/games/grandprix/circuits';
import { BOX, boxAt, fromLine, PAVED, pitSide } from '../../src/games/grandprix/pits';
import { DRIVERS, TEAM_IDS, TEAMS } from '../../src/games/grandprix/teams';
import { buildTrack, DS } from '../../src/games/grandprix/track';

/** Bones in the order of the sheet they are written to. */
const BONES = ['hips', 'chest', 'head', 'upper.L', 'fore.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L', 'upper.R', 'fore.R', 'hand.R', 'thigh.R', 'shin.R', 'foot.R', 'grip.L', 'grip.R'] as const;
type Bone = (typeof BONES)[number];
let figure: Figure;

beforeAll(async () => {
  // Nothing here is drawn: the names of the backers go on a canvas that keeps nothing.
  const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 100 }) : () => undefined), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, width: 1, height: 1 }) });
  const packed = readFileSync(new URL('../../src/games/grandprix/assets/crew.bin', import.meta.url)).toString('base64');
  const plain = new THREE.Texture();
  figure = { ...(await loadShapes(`data:application/octet-stream;base64,${packed}`)), mask: plain, normal: plain, staff: plain, staffN: plain, faces: plain, headMask: plain, headN: plain, most: 1e9 };
});

const standing: Pose = { x: 0, y: 0, z: 0, a: 0, hip: 0.93, lean: 0.03, step: 0, run: 0, left: null, right: null };
/** The numbers the card is sent for a troupe's bones. */
const sheet = (people: Troupe): Float32Array => {
  const mesh = people.mesh.children[0] as THREE.Mesh;
  const s = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '', defines: {} };
  (mesh.material as THREE.Material).onBeforeCompile(s as never, null as never);
  return s.uniforms.bones.value.image.data as Float32Array;
};
/** Where a point of the figure as modelled has got to. */
const reads = (people: Troupe): ((i: number, bone: Bone, p: THREE.Vector3) => THREE.Vector3) => {
  const store = sheet(people);
  return (i, bone, p) => {
    const o = (i * BONES.length + BONES.indexOf(bone)) * 12;
    const row = (r: number): number => store[o + r * 4] * p.x + store[o + r * 4 + 1] * p.y + store[o + r * 4 + 2] * p.z + store[o + r * 4 + 3];
    return new THREE.Vector3(row(0), row(1), row(2));
  };
};
const troupe = (look?: Look): { people: Troupe; at: ReturnType<typeof reads> } => {
  const people = createTroupe(figure, 1);
  const grey = new THREE.Color(0.2, 0.2, 0.2);
  people.wear(0, grey, grey, grey, 0, look);
  return { people, at: reads(people) };
};
/** Every corner of one of the shapes where the bones have taken it. */
const skinned = (people: Troupe, g: THREE.BufferGeometry): Float32Array => {
  const store = sheet(people);
  const [place, bone, weight] = ['position', 'aBone', 'aWeight'].map(n => g.attributes[n]);
  const out = new Float32Array(place.count * 3);
  for (let k = 0; k < place.count; k++) for (let q = 0; q < 4; q++) {
    const w = weight.getComponent(k, q);
    const o = bone.getComponent(k, q) * 12;
    for (let r = 0; r < 3; r++) out[k * 3 + r] += w * (store[o + r * 4] * place.getX(k) + store[o + r * 4 + 1] * place.getY(k) + store[o + r * 4 + 2] * place.getZ(k) + store[o + r * 4 + 3]);
  }
  return out;
};
const build = (high: number, wide = 1): Look => ({ ...lookOf('albion', 1, 'crew'), high, wide });

describe('who they are', () => {
  it('gives a crew no two neighbours alike and hardly a closed helmet', () => {
    for (const id of TEAM_IDS) {
      const crew = Array.from({ length: 18 }, (_, i) => lookOf(id, i, 'crew'));
      for (let i = 1; i < 18; i++) expect(crew[i].face).not.toBe(crew[i - 1].face);
      expect(new Set(crew.map(l => l.face)).size).toBeGreaterThan(9);
      const lids = crew.filter(l => l.helmet).length;
      expect(lids).toBeGreaterThan(0);
      expect(lids).toBeLessThan(5);
      expect(Math.max(...crew.map(l => l.high)) - Math.min(...crew.map(l => l.high))).toBeGreaterThan(0.06);
    }
  });
  it('is the same person at every race', () => expect(lookOf('faenza', 4, 'staff')).toEqual(lookOf('faenza', 4, 'staff')));
  it('puts no beard on a woman', () => {
    for (const id of TEAM_IDS) for (let i = 0; i < 40; i++) {
      const l = lookOf(id, i, 'staff');
      if (figure.facts.faces[l.face].woman) expect([l.beard, l.tache]).toEqual([0, 0]);
    }
  });
});

// What people in the pits are asked to do with their hands, ahead, to the left and up.
const JOBS: [string, Partial<Pose>][] = [
  ['nothing', {}],
  ['arms folded', { fold: true }],
  ['a hand to the headset', { ear: 'right' }],
  ['a wheel carried', { left: [0.36, 1.05, -0.26], right: [0.36, 1.05, 0.26], grip: 0.2 }],
  ['a board against the chest', { left: [0.24, 1.18, -0.06], grip: 0.6 }],
  ['a radio at the mouth', { right: [0.17, 1.46, 0.02] }],
  ['one hand across', { left: [0.26, 1.12, 0.1] }],
  ['a pole down to the ground', { left: [0.45, 0.85, 0.02], right: [0.4, 1.05, 0.05] }],
  ['clapping', { left: [0.33, 1.25, -0.03], right: [0.33, 1.25, 0.03], grip: 0.1 }],
  ['a fist in the air', { right: [0.2, 1.95, 0.22] }],
  ['a desk', { lean: 0.14, left: [0.36, 0.99, -0.14], right: [0.36, 0.99, 0.12], flat: true }],
  ['a wheel gun', { hip: 0.5, lean: 0.5, left: [0.5, 0.36, 0.0], right: [0.42, 0.4, 0.1] }]
];
const BUILDS = [[0.93, 0.9], [1, 1], [1.06, 1.14]];
/** Holds a pose until everything has come to rest. */
const settle = (people: Troupe, more: Partial<Pose>, n = 60): void => {
  for (let k = 0; k < n; k++) people.pose(0, { ...standing, ...more, dt: 1 / 60 });
};

describe('how they move', () => {
  it('stands on a straight leg, and lets the other one rest', () => {
    for (const [high, wide] of BUILDS) {
      const { people, at } = troupe(build(high, wide));
      const bend = (s: 'L' | 'R'): number => {
        const [hip, knee, ankle] = [at(0, `thigh.${s}`, figure.rest[`thigh.${s}`].from), at(0, `shin.${s}`, figure.rest[`shin.${s}`].from), at(0, `foot.${s}`, figure.rest[`foot.${s}`].from)];
        return (knee.clone().sub(hip).angleTo(ankle.sub(knee)) * 180) / Math.PI;
      };
      let [least, most] = [0, 0];
      for (let k = 0; k < 1500; k++) {
        people.pose(0, { ...standing, dt: 1 / 30 });
        if (k < 30) continue;
        least = Math.max(least, Math.min(bend('L'), bend('R')));
        most = Math.max(most, bend('L'), bend('R'));
      }
      expect(least).toBeLessThan(8);
      expect(most).toBeLessThan(28);
      expect(most).toBeGreaterThan(8);
      people.dispose();
    }
  });
  it('has the shoulders of a man in overalls and not of one in armour, with his elbows near his sides', () => {
    const { people, at } = troupe(build(1));
    for (let k = 0; k < 90; k++) people.pose(0, { ...standing, dt: 1 / 60 });
    const all = skinned(people, figure.near);
    const over = (lo: number, hi: number): number => {
      let [a, b] = [9, -9];
      for (let k = 0; k < all.length; k += 3) if (all[k + 1] > lo && all[k + 1] < hi) [a, b] = [Math.min(a, all[k + 2]), Math.max(b, all[k + 2])];
      return b - a;
    };
    expect(over(1.3, 1.5)).toBeLessThan(0.52);
    expect(over(1.3, 1.5)).toBeGreaterThan(0.42);
    const [l, r] = (['fore.L', 'fore.R'] as const).map(b => at(0, b, figure.rest[b].from));
    expect(Math.abs(l.z - r.z)).toBeLessThan(0.5);
    people.dispose();
  });
  it('keeps the arms out of the ribs, whatever the hands are doing', () => {
    // How far the chest comes out all round, at every other centimetre, from the overalls themselves.
    const [place, bone, weight] = ['position', 'aBone', 'aWeight'].map(n => figure.near.attributes[n]);
    const [low, high] = [1.08, 1.4];
    const ribs = new Map<number, number>();
    const slot = (x: number, y: number, z: number): number => Math.round((y - low) / 0.04) * 100 + Math.round((Math.atan2(x, z - 0.03) + Math.PI) / (Math.PI / 12)) % 24;
    for (let k = 0; k < place.count; k++) {
      if (BONES[bone.getComponent(k, 0)] !== 'chest' || weight.getComponent(k, 0) < 0.8 || place.getY(k) < low || place.getY(k) > high) continue;
      const [x, y, z] = [place.getX(k), place.getY(k), place.getZ(k)];
      ribs.set(slot(x, y, z), Math.max(ribs.get(slot(x, y, z)) ?? 0, Math.hypot(x, z - 0.03)));
    }
    expect(ribs.size).toBeGreaterThan(90);
    for (const [high_, wide] of BUILDS) for (const [job, more] of JOBS) {
      const { people, at } = troupe(build(high_, wide));
      settle(people, more);
      const o = 12 * BONES.indexOf('chest');
      const m = sheet(people);
      const back = new THREE.Matrix4().set(m[o], m[o + 1], m[o + 2], m[o + 3], m[o + 4], m[o + 5], m[o + 6], m[o + 7], m[o + 8], m[o + 9], m[o + 10], m[o + 11], 0, 0, 0, 1).invert();
      for (const s of ['L', 'R'] as const) {
        const [elbow, wrist] = [at(0, `fore.${s}`, figure.rest[`fore.${s}`].from), at(0, `hand.${s}`, figure.rest[`hand.${s}`].from)];
        for (const t of [0, 0.25, 0.5, 0.75, 1]) {
          const p = elbow.clone().lerp(wrist, t).applyMatrix4(back);
          if (p.y < low || p.y > high) continue;
          const out = ribs.get(slot(p.x, p.y, p.z));
          // The middle of the arm, which is some four centimetres thick there itself.
          if (out) expect(Math.hypot(p.x, p.z - 0.03) - out, `${job} ${s} ${t} ${high_}`).toBeGreaterThan(0.015);
        }
      }
      people.dispose();
    }
  });
  it('puts the palms where they are asked to be, to a finger’s breadth', () => {
    for (const [high, wide] of BUILDS) for (const [job, more] of JOBS) {
      const { people } = troupe(build(high, wide));
      settle(people, more, 120);
      const now = skinned(people, figure.near);
      for (const [s, goal] of [['L', more.left], ['R', more.right]] as const) {
        if (!goal) continue;
        let near = 9;
        for (let k = 0; k < now.length / 3; k++) {
          const b = BONES[figure.near.attributes.aBone.getComponent(k, 0)];
          if (b === `hand.${s}` || b === `grip.${s}`) near = Math.min(near, Math.hypot(now[k * 3] - goal[0], now[k * 3 + 1] - goal[1], now[k * 3 + 2] - goal[2]));
        }
        expect(near, `${job} ${s} ${high}`).toBeLessThan(0.02);
      }
      people.dispose();
    }
  });
  it('tears no cloth at the armpits, the elbows or the seat', () => {
    for (const [name, g] of [['overalls', figure.near], ['shirt', figure.shirt]] as const) for (const [job, more] of JOBS) {
      const { people } = troupe(build(1));
      settle(people, more);
      const now = skinned(people, g);
      const [place, code, index] = [g.attributes.position, g.attributes.aCode, g.index!];
      let worst = 0;
      for (let k = 0; k < index.count; k++) {
        const [a, b] = [index.getX(k), index.getX(k % 3 === 2 ? k - 2 : k + 1)];
        const c = code.getX(a);
        if (c !== 0 && c !== 7) continue;
        const rest = Math.hypot(place.getX(a) - place.getX(b), place.getY(a) - place.getY(b), place.getZ(a) - place.getZ(b));
        const then = Math.hypot(now[a * 3] - now[b * 3], now[a * 3 + 1] - now[b * 3 + 1], now[a * 3 + 2] - now[b * 3 + 2]);
        // An edge of a few millimetres may do as it likes; what shows is one that has grown by inches.
        worst = Math.max(worst, then / Math.max(rest, 0.012));
      }
      expect(worst, `${name}, ${job}`).toBeLessThan(3);
      people.dispose();
    }
  });
  it('has a left hand that closes the way the right one does', () => {
    for (const g of [figure.near, figure.shirt]) {
      const [place, bone, weight] = ['position', 'aBone', 'aWeight'].map(n => g.attributes[n]);
      const sum = { L: new THREE.Vector3(), R: new THREE.Vector3() };
      const all = { L: 0, R: 0 };
      for (let k = 0; k < place.count; k++) for (let q = 0; q < 4; q++) {
        const s = BONES[bone.getComponent(k, q)] === 'grip.L' ? 'L' : BONES[bone.getComponent(k, q)] === 'grip.R' ? 'R' : null;
        if (!s) continue;
        sum[s].addScaledVector(new THREE.Vector3().fromBufferAttribute(place, k), weight.getComponent(k, q));
        all[s] += weight.getComponent(k, q);
      }
      const [l, r] = [sum.L.divideScalar(all.L), sum.R.divideScalar(all.R)];
      expect(l.distanceTo(r.setX(-r.x))).toBeLessThan(0.008);
    }
  });
  it('plants a foot and leaves it there while the body walks over it', () => {
    for (const [run, speed] of [[0.25, 1.4], [1, 4.2]]) {
      const { people, at } = troupe(build(1));
      const dt = 1 / 120;
      const foot = new THREE.Vector3().copy(figure.rest['foot.L'].from).setY(0.02);
      let [down, slid, x] = [0, 0, 0];
      let was: THREE.Vector3 | null = null;
      for (let k = 0; k < 360; k++) {
        x += speed * dt;
        people.pose(0, { ...standing, x, run, dt });
        const now = at(0, 'foot.L', foot);
        const flat = now.y < 0.035;
        if (k > 60 && flat) {
          down++;
          if (was) slid += Math.hypot(now.x - was.x, now.z - was.z);
        }
        was = flat ? now : null;
      }
      expect(down).toBeGreaterThan(60);
      // Of the ground covered with that foot down it slides over next to none.
      expect(slid / (down * speed * dt)).toBeLessThan(0.16);
      people.dispose();
    }
  });
  it('brings the palm to what it is to hold, whatever the build', () => {
    for (const [high, wide] of [[0.93, 0.9], [1, 1], [1.06, 1.12]]) {
      const { people, at } = troupe(build(high, wide));
      for (const goal of [[0.42, 1.1, -0.2], [0.35, 0.75, -0.1], [0.2, 1.55, -0.15]] as P3[]) {
        const right: P3 = [goal[0], goal[1], -goal[2]];
        for (let k = 0; k < 90; k++) people.pose(0, { ...standing, right, dt: 1 / 60 });
        const { from } = figure.rest['hand.R'];
        const palm = at(0, 'hand.R', from.clone().lerp(figure.rest['grip.R'].from, 0.9));
        expect(palm.distanceTo(new THREE.Vector3(...right))).toBeLessThan(0.06);
      }
      people.dispose();
    }
  });
  it('takes a hand from one thing to the next without a jump, and to the headset wherever the head is turned', () => {
    const { people, at } = troupe(build(1));
    const palm = (): THREE.Vector3 => at(0, 'hand.R', figure.rest['hand.R'].from);
    const cup = new THREE.Vector3(-0.112, 1.632, 0.055);
    const look: P3 = [2, 1.6, 3];
    let was: THREE.Vector3 | null = null;
    let most = 0;
    for (let k = 0; k < 240; k++) {
      const what = [{}, { right: [0.4, 1.1, 0.2] as P3 }, { ear: 'right' as const }, {}][Math.floor(k / 60)];
      people.pose(0, { ...standing, look, ...what, dt: 1 / 60 });
      const now = palm();
      if (was) most = Math.max(most, now.distanceTo(was));
      was = now;
      if (k === 179) expect(now.distanceTo(at(0, 'head', cup))).toBeLessThan(0.12);
    }
    expect(most).toBeLessThan(0.08);
    expect(most).toBeGreaterThan(0.01);
    people.dispose();
  });
  it('lays both hands palm down, however far he is turned from the desk', () => {
    const { people, at } = troupe(build(1));
    for (const a of [0, -0.6, -1.4]) {
      for (let k = 0; k < 60; k++) people.pose(0, { ...standing, a, sit: true, hip: 0.72, lean: 0.16, left: [0.33, 1.03, -0.16], right: [0.31, 1.03, 0.1], flat: true, dt: 1 / 60 });
      for (const [s, q] of [['L', 1], ['R', -1]] as const) {
        // As modelled the thumb is to the front, so the palm looks across to the other hand.
        const { from } = figure.rest[`hand.${s}`];
        const [wrist, thumb, knuckles] = [from, from.clone().add(new THREE.Vector3(0, 0, 0.1)), figure.rest[`grip.${s}`].from].map(o => at(0, `hand.${s}`, o));
        expect(new THREE.Vector3().crossVectors(knuckles.sub(wrist), thumb.sub(wrist)).multiplyScalar(q).normalize().y, `${s} ${a}`).toBeLessThan(-0.6);
      }
    }
    people.dispose();
  });
  it('turns the head to what is looked at, and no further than a neck goes', () => {
    const { people, at } = troupe(build(1));
    const facing = (look: P3): number => {
      for (let k = 0; k < 120; k++) people.pose(0, { ...standing, look, dt: 1 / 60 });
      const c = figure.rest.head.from;
      const d = at(0, 'head', c.clone().add(new THREE.Vector3(0, 0, 0.1))).sub(at(0, 'head', c));
      return Math.atan2(d.z, d.x);
    };
    expect(facing([5, 1.6, 0])).toBeCloseTo(0, 0);
    expect(facing([5, 1.6, 5])).toBeCloseTo(Math.PI / 4, 1);
    expect(Math.abs(facing([-5, 1.6, -3]))).toBeLessThan(1.7);
    people.dispose();
  });
  it('never lets a pose come apart, on a stool, on one knee or on the run', () => {
    const { people } = troupe(build(0.95));
    for (const more of [{ sit: true, hip: 0.72 }, { hip: 0.45, lean: 0.6 }, { run: 1, step: 2 }, { left: [0, 1, 0] as P3, right: [3, 0, 3] as P3 }]) {
      people.pose(0, { ...standing, ...more, dt: 1 / 60 });
      const store = sheet(people);
      expect(store.every(Number.isFinite)).toBe(true);
      expect(Math.max(...store.map(Math.abs))).toBeLessThan(6);
    }
    people.dispose();
  });
});

describe('the pit wall and the garages', () => {
  /** Everybody there on one circuit, with nothing built round them. */
  const paddock = (id: 'montmelo' | 'interlagos', wet = false): { mates: Mate[]; t: ReturnType<typeof buildTrack>; car: (rank: number, away: number) => THREE.Vector3 } => {
    const t = buildTrack(id, wet);
    const nothing = new Proxy({}, { get: () => () => undefined }) as unknown as Soup;
    const heading = (i: number): number => Math.atan2(t.tz[(i + t.n) % t.n], t.tx[(i + t.n) % t.n]);
    const mates = buildPaddock({ t, P: () => nothing, heading, garages: garagesAt(() => true), signs: () => nothing, boards: () => nothing });
    /** What the shadows are drawn round while a team's car is `away` metres short of its box. */
    const car = (rank: number, away: number): THREE.Vector3 => {
      const i = (Math.floor((boxAt(rank) - away) / DS) + t.n) % t.n;
      const side = pitSide(t);
      const d = side * ((side > 0 ? t.wallR : t.wallL)[i] + BOX);
      const a = heading(i);
      return new THREE.Vector3(t.x[i] - t.tz[i] * d + Math.cos(a) * 24, t.y[i], t.z[i] + t.tx[i] * d + Math.sin(a) * 24);
    };
    return { mates, t, car };
  };
  /** What somebody can be seen to be about. */
  const about = ({ pose: p }: Mate): string => [p.fold, p.ear, p.flat, p.up, Boolean(p.left), Boolean(p.right), p.lean.toFixed(2), p.look?.map(v => v.toFixed(0)).join()].join();

  it('has something else to do every few seconds, each in his own time', () => {
    const { mates, car } = paddock('montmelo');
    const far = car(1, 900);
    const did = mates.map(() => new Set<string>());
    const was = mates.map(about);
    let [most, all] = [0, 0];
    for (let k = 0; k < 60 * 20; k++) {
      let begun = 0;
      mates.forEach((m, n) => {
        m.act!(k / 60, 1 / 60, far);
        const now = about(m);
        did[n].add(now);
        if (k && now !== was[n]) begun++;
        was[n] = now;
      });
      most = Math.max(most, begun);
      all += begun;
    }
    expect(Math.min(...did.map(d => d.size))).toBeGreaterThanOrEqual(2);
    expect(did.filter(d => d.size > 2).length / did.length).toBeGreaterThan(0.75);
    // Of sixty people never more than a few at the same moment.
    expect(most).toBeLessThan(mates.length / 8);
    expect(all).toBeGreaterThan(mates.length * 4);
  });
  it('watches the car, but never all of them at once', () => {
    const { mates, car } = paddock('montmelo');
    const { rank } = TEAMS.rossa;
    const mine = mates.filter(m => m.team === 'rossa');
    const at = car(rank, 0);
    const h = new THREE.Vector3();
    let [least, most, sum] = [1, 0, 0];
    for (let k = 0; k < 60 * 30; k++) {
      let eyes = 0;
      for (const m of mine) {
        m.act!(k / 60, 1 / 60, at);
        if (m.pose.look && h.set(...m.pose.look).distanceTo(new THREE.Vector3(at.x, 0, at.z).setY(m.pose.look[1])) > 23.9 && Math.abs(h.y - at.y - 0.55) < 1e-6) eyes++;
      }
      if (k < 300) continue;
      least = Math.min(least, eyes / mine.length);
      most = Math.max(most, eyes / mine.length);
      sum += eyes / mine.length / 1500;
    }
    // Most of them, it being their own; each of them looks away now and then.
    expect(sum).toBeGreaterThan(0.6);
    expect(sum).toBeLessThan(0.95);
    expect(most - least).toBeGreaterThan(0.15);
  });
  it('is not the same picture at every team', () => {
    const { mates, t } = paddock('montmelo');
    const pictures = TEAM_IDS.map(id => mates.filter(m => m.team === id).map(m => {
      const u = boxAt(TEAMS[id].rank);
      const i = (Math.floor(u / DS) + t.n) % t.n;
      return `${((m.pose.x - t.x[i]) * t.tx[i] + (m.pose.z - t.z[i]) * t.tz[i]).toFixed(0)}`;
    }).join());
    expect(new Set(pictures).size).toBeGreaterThanOrEqual(4);
    expect(fromLine(t, 5)).toBe(5);
  });
  it('gives nobody a hold he cannot reach, on either side of the road', () => {
    for (const id of ['montmelo', 'interlagos'] as const) {
      const { mates, car } = paddock(id);
      const people = createTroupe(figure, mates.length);
      const grey = new THREE.Color(0.2, 0.2, 0.2);
      mates.forEach((m, i) => people.wear(i, grey, grey, grey, 0, m.look));
      const at = reads(people);
      const far = car(1, 900);
      const held = mates.map(() => [0, 0]);
      const was = mates.map((): (readonly [number, number, number] | null)[] => [null, null]);
      let [asked, worst] = [0, ''];
      let most = 0;
      for (let k = 0; k < 60 * 24; k++) mates.forEach((m, i) => {
        m.act!(k / 60, 1 / 60, far);
        people.pose(i, { ...m.pose, dt: 1 / 60 });
        ([['L', m.pose.left], ['R', m.pose.right]] as const).forEach(([s, goal], n) => {
          // Once he has had time to get there from the last one.
          held[i][n] = goal && was[i][n] && Math.hypot(...goal.map((v, q) => v - was[i][n]![q])) < 0.06 ? held[i][n] + 1 : 0;
          was[i][n] = goal;
          if (held[i][n] < 50 || k % 6) return;
          asked++;
          const { from } = figure.rest[`hand.${s}`];
          // The palm, or the knuckles where it is a fist.
          const d = at(i, `hand.${s}`, from.clone().lerp(figure.rest[`grip.${s}`].from, 0.75)).distanceTo(new THREE.Vector3(...goal!));
          if (d > most) [most, worst] = [d, `${m.team} ${i} ${s} ${JSON.stringify(m.pose.flat ?? '')}`];
        });
      });
      expect(asked).toBeGreaterThan(1000);
      expect(most, `${id} ${worst}`).toBeLessThan(0.09);
      people.dispose();
    }
  });
  it('puts jackets on those out in the rain, and on nobody under a roof', () => {
    expect(paddock('montmelo').mates.some(m => m.look.coat)).toBe(false);
    const { mates } = paddock('montmelo', true);
    const coats = mates.filter(m => m.look.coat);
    expect(coats.length).toBeGreaterThan(12);
    expect(coats.length).toBeLessThan(mates.length / 2);
    expect(coats.every(m => !m.look.shirt)).toBe(true);
  });
  it('knows every driver by sight but the player', () => {
    for (const d of DRIVERS) expect(driverLook(d)?.face).toBeTypeOf('number');
    expect(driverLook({ ...DRIVERS[0], id: 'you' })).toBeUndefined();
  });
});

describe('the garages', () => {
  it('are the ones that stood when they were built, whatever is claimed in front of them later', () => {
    let free = true;
    const b = garagesAt(q => free && q !== 0);
    free = false;
    expect([b.from, b.to]).toEqual([-84, 50]);
    expect(b.at(boxAt(1))).toBe(true);
    expect(bayAt(b, boxAt(1))).toBe(true);
    expect(b.at(1)).toBe(false);
    expect(b.at(-400)).toBe(false);
  });
  /** What a team's box is given on a circuit, as the corners of its quads: how far ahead, how far beyond the pit wall, how high, and the light on them. */
  const corners = (soup: RealSoup, k: ReturnType<typeof kitAt>): { x: number; o: number; up: number; lit: number }[] => {
    const g = soup.geometry();
    const [p, f] = [g.getAttribute('position'), g.getAttribute('aFin')];
    const zero = k.spot(0, 0);
    const [c, s] = [Math.cos(k.h), Math.sin(k.h)];
    return Array.from({ length: p.count }, (_, i) => {
      const [dx, dz] = [p.getX(i) - zero[0], p.getZ(i) - zero[2]];
      return { x: dx * c + dz * s, o: (dz * c - dx * s) * k.side, up: p.getY(i) - zero[1], lit: f.getY(i) };
    });
  };
  it('are dressed and lit behind every box of every circuit, and nothing of them is in the lane', () => {
    for (const id of Object.keys(CIRCUITS) as (keyof typeof CIRCUITS)[]) {
      const t = buildTrack(id);
      const heading = (i: number): number => Math.atan2(t.tz[(i + t.n) % t.n], t.tx[(i + t.n) % t.n]);
      const soups = new Map<number, RealSoup>();
      const P = (i: number): RealSoup => soups.get(i) ?? soups.set(i, new RealSoup()).get(i)!;
      const other = new RealSoup();
      let free = true;
      const garages = garagesAt(() => free);
      free = false;
      const mates = buildPaddock({ t, P, heading, garages, signs: () => other, boards: () => other });
      for (let rank = 1; rank <= 8; rank++) {
        const at = Math.floor(boxAt(rank) / DS);
        const all = corners(P(at), kitAt(t, P(at), pitSide(t), boxAt(rank), heading(at)));
        const inside = all.filter(c => c.o > PAVED + 0.4 && c.lit > 4.3);
        expect(inside.length, `${id} ${rank}`).toBeGreaterThan(4000);
        // The cabinet at the wall of the box and what else stands beyond the car, but nothing where the car is.
        expect(all.filter(c => Math.abs(c.x) < 2.5 && c.o > BOX - 1 && c.o < BOX + 1.6).length, `${id} ${rank}`).toBe(0);
      }
      expect(mates.filter(m => m.lit).length, id).toBeGreaterThanOrEqual(16);
      expect(mates.filter(m => m.lit).every(m => m.pose.y !== undefined)).toBe(true);
    }
  });
  it('are brightest under their tubes, dim at the door, and dark over the tubes', () => {
    const floor = (o: number): number => lampsOn(o, FLOOR, 0, 1, 0);
    expect(floor(1.6)).toBeGreaterThan(floor(-0.1) * 1.5);
    expect(lampsOn(5.7, 1.6, -1, 0, 0)).toBeGreaterThan(0.6);
    expect(lampsOn(3, 3.3, 0, -1, 0)).toBeLessThan(lampsOn(5.7, 1.6, -1, 0, 0) * 0.6);
  });
  it('are awnings where there is no room for them, which leave the car its box and the road behind its barrier', () => {
    const nothing = new RealSoup();
    for (const id of ['monaco', 'interlagos'] as const) {
      const t = buildTrack(id);
      const heading = (i: number): number => Math.atan2(t.tz[(i + t.n) % t.n], t.tx[(i + t.n) % t.n]);
      for (const team of TEAM_IDS) {
        const u = boxAt(TEAMS[team].rank);
        const soup = new RealSoup();
        const k = kitAt(t, soup, pitSide(t), u, heading(Math.floor(u / DS)));
        buildAwning(k, team, nothing, nothing);
        const all = corners(soup, k);
        expect(Math.max(...all.map(c => c.up))).toBeGreaterThan(2.8);
        // Behind the barrier is another road here and there.
        expect(Math.max(...all.map(c => c.o)), `${id} ${team}`).toBeLessThan(PAVED + 0.35);
        // Nobody walks into its poles: they are over by the barrier, and its roof is above every head.
        const out = all.filter(c => c.up < 2 && c.o < PAVED - 0.65);
        expect(out.filter(c => Math.abs(c.x) < 2.1 || c.o < BOX + 1.2).map(c => [c.x, c.o, c.up].map(v => v.toFixed(2)).join()).slice(0, 4), `${id} ${team}`).toEqual([]);
      }
    }
  });
});
