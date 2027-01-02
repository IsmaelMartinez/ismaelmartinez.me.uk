/** What the hands and heads of those who are pleased may do: few gestures, none of them a toy's, and a driver who can be found. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createArrival, driverAt, marshalAt, mateAt, MATES, shotsOf, viewAt, type Place } from '../../src/games/grandprix/arrival';
import { celebrates, createCeremony, PLAIN } from '../../src/games/grandprix/ceremony';
import { cheers, createFans, homesOf, HOSTS } from '../../src/games/grandprix/fans';
import { hangerAt, HANGERS } from '../../src/games/grandprix/home';
import { createTroupe, loadShapes, WIDE, type Figure } from '../../src/games/grandprix/gl/figure';
import { helmeted, lookOf } from '../../src/games/grandprix/gl/looks';
import { DRIVERS } from '../../src/games/grandprix/teams';

const BONES = ['hips', 'chest', 'head', 'upper.L', 'fore.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L', 'upper.R', 'fore.R', 'hand.R', 'thigh.R', 'shin.R', 'foot.R'];
let figure: Figure;
beforeAll(async () => {
  const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 100 }) : k === 'createRadialGradient' ? () => ({ addColorStop: () => undefined }) : () => undefined), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, width: 1, height: 1 }) });
  const packed = readFileSync(new URL('../../src/games/grandprix/assets/crew.bin', import.meta.url)).toString('base64');
  const plain = new THREE.Texture();
  figure = { ...(await loadShapes(`data:application/octet-stream;base64,${packed}`)), mask: plain, normal: plain, staff: plain, staffN: plain, faces: plain, headMask: plain, headN: plain, most: 1e9 };
});
const DT = 1 / 60;
const grey = new THREE.Color(0.2, 0.2, 0.2);
const troupe = (n: number, own: number) => {
  const people = createTroupe(figure, n);
  for (let i = 0; i < n; i++) people.wear(i, grey, grey, grey, 0, i === own ? helmeted(DRIVERS[0], [0.5, 0.5, 0], true) : lookOf('albion', i, 'crew'));
  const s = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '', defines: {} };
  ((people.mesh.children[0] as THREE.Mesh).material as THREE.Material).onBeforeCompile(s as never, null as never);
  const store = s.uniforms.bones.value.image.data as Float32Array;
  const at = (i: number, bone: string): THREE.Vector3 => {
    const q = figure.rest[bone as 'head'].from;
    const o = i * WIDE * 4 + BONES.indexOf(bone) * 12;
    return new THREE.Vector3(...[0, 4, 8].map(r => store[o + r] * q.x + store[o + r + 1] * q.y + store[o + r + 2] * q.z + store[o + r + 3]) as [number, number, number]);
  };
  const m = new THREE.Matrix4();
  const pitch = (i: number): number => { people.skull(i, m); const f = new THREE.Vector3(0, 0, 1).transformDirection(m); return (-Math.asin(f.y) * 180) / Math.PI; };
  return { people, at, pitch };
};
/** How many hands were up, how many of those at the end of a straight arm, how often both were up and how often one was then the other's reflection. */
interface Tally { raised: number; straight: number; both: number; mirrored: number }
const fresh = (): Tally => ({ raised: 0, straight: 0, both: 0, mirrored: 0 });
function arms(t: Tally, at: (bone: string) => THREE.Vector3): void {
  const across = at('upper.R').sub(at('upper.L')).setY(0).normalize();
  const middle = at('upper.L').add(at('upper.R')).multiplyScalar(0.5);
  const up: THREE.Vector3[] = [];
  for (const side of ['L', 'R']) {
    const [a, b, c] = [at(`upper.${side}`), at(`fore.${side}`), at(`hand.${side}`)];
    if (c.y < a.y + 0.1) continue;
    up.push(c.clone().sub(middle));
    t.raised++;
    if (a.sub(b).angleTo(c.sub(b)) > (155 * Math.PI) / 180) t.straight++;
  }
  if (up.length < 2 || up[0].distanceTo(up[1]) <= 0.2) return;
  t.both++;
  if (up[0].addScaledVector(across, -2 * up[0].dot(across)).distanceTo(up[1]) < 0.05) t.mirrored++;
}
const share = (part: number, of: number): number => part / Math.max(1, of);

const TOLD = [{ mine: 0 }, { mine: 0, rival: 1, gap: 0.5, duel: -1 }, { mine: 2, gained: 9 }, { mine: 0, rival: 2, title: true }, { mine: 1 }];
const FANS = 12;
/** Five podiums from end to end, once for all who ask. */
function podiums() {
  const [three, all] = [fresh(), fresh()];
  let pitch = -90;
  const lengths: number[] = [];
  TOLD.forEach((told, k) => {
    const plan = createCeremony([1, 2, 3, 6, 11][k], { ...PLAIN, ...told });
    lengths.push(plan.from);
    const T = troupe(3 + FANS + HOSTS, plan.story.mine);
    const glad = createFans(plan, FANS, 5 + k);
    const homes = homesOf(glad).map(({ x, z }) => ({ x, z, y: 0, a: Math.atan2(-0.4 - z, -x * 0.9) }));
    for (let t = 0; t < plan.until; t += DT) {
      for (let n = 0; n < 3; n++) T.people.pose(n, { ...celebrates(plan, n, t).pose, dt: DT });
      for (let n = 0; n < FANS + HOSTS; n++) T.people.pose(3 + n, { ...cheers(plan, glad, homes, n, t), dt: DT });
      T.people.flush();
      for (let i = 0; i < 3 + FANS; i++) arms(all, b => T.at(i, b));
      for (let i = 0; i < 3; i++) arms(three, b => T.at(i, b));
      pitch = Math.max(pitch, T.pitch(plan.story.mine));
    }
  });
  return { three, all, pitch, lengths };
}

/** Twenty-four arrivals, the driver in the player's own closed helmet. */
function arrivals() {
  const [all, driver] = [fresh(), fresh()];
  let [pitch, away, hidden, masked] = [-90, 0, 0, 0];
  for (let k = 0; k < 24; k++) {
    const p = createArrival(k * 7919 + 3, [1, 2, 1, 3][k % 4] as Place, k % 8);
    const T = troupe(MATES + 2, 0);
    const shots = shotsOf(p);
    for (let t = 0; t < p.lasts; t += DT) {
      T.people.pose(0, { ...driverAt(p, t), dt: DT });
      for (let n = 0; n < MATES; n++) T.people.pose(n + 1, { ...mateAt(p, n, t), dt: DT });
      T.people.pose(MATES + 1, { ...marshalAt(p, t), dt: DT });
      T.people.flush();
      for (let i = 0; i < MATES + 2; i++) arms(all, b => T.at(i, b));
      if (t >= p.stands) arms(driver, b => T.at(0, b));
      pitch = Math.max(pitch, T.pitch(0));
      if (t <= p.lasts - 2) continue;
      const eye = new THREE.Vector3(...viewAt(p, shots, t, 16 / 9).eye);
      const chest = T.at(0, 'hips').lerp(T.at(0, 'head'), 0.5);
      const ahead = T.at(0, 'upper.R').sub(T.at(0, 'upper.L')).setY(0).normalize();
      // Once he is down and has had the moment it takes to turn.
      if (t > p.down + 0.6 && new THREE.Vector3(ahead.z, 0, -ahead.x).angleTo(eye.clone().sub(chest).setY(0)) > (50 * Math.PI) / 180) away++;
      const near = new THREE.Vector3();
      // His middle and, once it is up, the fist that is all he has to say: both to be seen.
      const marks = [chest, ...(t > Math.max(p.lasts - 1, p.down + 0.45) ? [T.at(0, 'hand.R')] : [])];
      for (const mark of marks) {
        const sight = new THREE.Line3(eye, mark);
        for (let i = 1; i < MATES + 2; i++) for (const bone of ['hips', 'chest', 'head', 'hand.L', 'hand.R', 'fore.L', 'fore.R']) {
          const q = T.at(i, bone);
          const along = sight.closestPointToPointParameter(q, true);
          if (along < 0.93 && sight.at(along, near).distanceTo(q) < (bone.startsWith('hand') || bone.startsWith('fore') ? 0.08 : 0.2)) [hidden, masked] = mark === chest ? [hidden + 1, masked] : [hidden, masked + 1];
          // Nor is the fist inside somebody, from whatever side one looks.
          if (mark !== chest && mark.distanceTo(q) < (bone === 'hips' || bone === 'chest' || bone === 'head' ? 0.2 : 0.06)) masked++;
        }
      }
    }
  }
  return { all, driver, pitch, away, hidden, masked };
}

describe('the gestures of those who are pleased', () => {
  let podium: ReturnType<typeof podiums>;
  let arrival: ReturnType<typeof arrivals>;
  beforeAll(() => {
    podium = podiums();
    arrival = arrivals();
  }, 60_000);

  it('tips a closed helmet no further than it can go without the chin going into the chest', () => {
    expect(podium.pitch).toBeLessThanOrEqual(35.5);
    expect(arrival.pitch).toBeLessThanOrEqual(35.5);
  });
  it('hardly ever holds two raised hands as one and its reflection', () => {
    for (const t of [podium.three, podium.all, arrival.all, arrival.driver]) expect(share(t.mirrored, t.both)).toBeLessThan(0.1);
  });
  it('keeps a raised hand inside the full reach of its arm', () => {
    expect(share(arrival.all.straight, arrival.all.raised)).toBeLessThan(0.02);
    expect(share(podium.all.straight, podium.all.raised)).toBeLessThan(0.01);
  });
  it('leaves the driver to be seen at the end of the arrival, facing whoever looks', () => {
    expect(arrival.away).toBe(0);
    expect(arrival.hidden).toBe(0);
    expect(arrival.masked).toBe(0);
  });
  it('does not make the podium any longer', () => {
    for (const from of podium.lengths) expect(from).toBeLessThan(21.5);
  });
  it('has the wall team reach out and down, and not stiff', () => {
    const wall = fresh();
    for (const place of [1, 3, 5, 12]) {
      const T = troupe(HANGERS, -1);
      for (let t = -1; t < 5; t += DT) {
        for (let n = 0; n < HANGERS; n++) T.people.pose(n, { ...hangerAt(n, t, place, t + 1), step: 0, run: 0, dt: DT });
        T.people.flush();
        for (let n = 0; n < HANGERS; n++) arms(wall, b => T.at(n, b));
      }
    }
    expect(share(wall.straight, wall.raised)).toBeLessThan(0.03);
    expect(share(wall.mirrored, wall.both)).toBeLessThan(0.1);
  });
});
