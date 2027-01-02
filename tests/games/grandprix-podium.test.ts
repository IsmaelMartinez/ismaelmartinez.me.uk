/** What happens on the podium: the pure half of it by itself, and then on the figures and through the cameras that are really used. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createTroupe, handOf, loadShapes, WIDE, type Figure, type P3 } from '../../src/games/grandprix/gl/figure';
import { driverLook, helmeted, type Look } from '../../src/games/grandprix/gl/looks';
import { celebrates as does, createCeremony, CUPS, gaze, PLAIN, podiumShot as shotOf, shotAt, stirOf, STEPS, underfoot, type Ceremony, type Story } from '../../src/games/grandprix/ceremony';
import { cheers, createFans, homesOf, HOSTS, placesOf } from '../../src/games/grandprix/fans';
import { between, HEARD, noiseOf } from '../../src/games/grandprix/feastsound';
import { CAR, picture } from '../../src/games/grandprix/gl/feastfilms';
import { createShower } from '../../src/games/grandprix/gl/shower';
import { DRESSINGS } from '../../src/games/grandprix/gl/staging';
import { createHome } from '../../src/games/grandprix/gl/home';
import { createPodium, helmetIn, STEM, wornOn } from '../../src/games/grandprix/gl/podium';
import { createSession, type Racer } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { DRIVERS, TEAM_IDS } from '../../src/games/grandprix/teams';
import { buildTrack } from '../../src/games/grandprix/track';

const BONES = ['hips', 'chest', 'head', 'upper.L', 'fore.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L', 'upper.R', 'fore.R', 'hand.R', 'thigh.R', 'shin.R', 'foot.R'] as const;
type Bone = (typeof BONES)[number];
let figure: Figure;
beforeAll(async () => {
  const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 100 }) : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop: () => undefined }) : () => undefined), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, width: 1, height: 1 }) });
  const packed = readFileSync(new URL('../../src/games/grandprix/assets/crew.bin', import.meta.url)).toString('base64');
  const plain = new THREE.Texture();
  figure = { ...(await loadShapes(`data:application/octet-stream;base64,${packed}`)), mask: plain, normal: plain, staff: plain, staffN: plain, faces: plain, headMask: plain, headN: plain, most: 1e9 };
});
const gap = (a: P3 | null, b: P3 | null): number => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) : 9);
/** As many races as are looked at, the last of them won for a title. */
const SEEDS = [1, 2, 3, 6];
/** Three of the others, a rival beaten by a length, a climb from the back to third, and a title. */
const TOLD: Partial<Story>[] = [{}, { mine: 0, rival: 1, gap: 0.5, duel: -1 }, { mine: 2, gained: 9 }, { mine: 0, rival: 2, title: true }];
const PLANS = SEEDS.map((s, k) => createCeremony(s, { ...PLAIN, ...TOLD[k] }));
/** The whole of it, and as much of the rest. */
const ALL = Array.from({ length: 60 * 40 }, (_, k) => k / 60);

describe("the winner's wreath", () => {
  it('goes round the neck and lies on the cloth, from behind the collar to the knot', () => {
    const { index } = figure.near;
    const at = figure.near.getAttribute('position');
    const corner = (k: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(at, index!.getX(k));
    const cloth = Array.from({ length: index!.count / 3 }, (_, k) => new THREE.Triangle(corner(k * 3), corner(k * 3 + 1), corner(k * 3 + 2)));
    const near = new THREE.Vector3();
    const stem = STEM.getSpacedPoints(40);
    for (const p of stem) {
      const least = Math.min(...cloth.map(c => c.closestPointToPoint(p, near).distanceTo(p)));
      // Away from the middle of the trunk there is none of it left: a collar has a lining, so which way the nearest bit faces says nothing.
      const away = new THREE.Ray(p, new THREE.Vector3(p.x * 0.5, p.y - Math.min(1.38, p.y), p.z - 0.03).normalize());
      const where = p.toArray().map(v => v.toFixed(3)).join();
      expect(cloth.some(c => away.intersectTriangle(c.a, c.b, c.c, false, near)), `inside at ${where}`).toBe(false);
      expect(least, `sunk at ${where}`).toBeGreaterThan(0.006);
      expect(least, `in the air at ${where}`).toBeLessThan(0.03);
    }
    // Behind the neck at the one end, and the knot above the belt at the other.
    expect(stem[0].z).toBeLessThan(figure.facts.neck[2] - 0.08);
    expect(stem[0].y).toBeGreaterThan(1.48);
    expect(stem.at(-1)!.y).toBeGreaterThan(1.1);
  });
});

describe('what the three of them do', () => {
  it('puts nobody and nothing anywhere else from one picture to the next, the seam included', () => {
    for (const plan of PLANS) for (const n of [0, 1, 2]) {
      let was = does(plan, n, 0);
      const jumps: string[] = [];
      for (const t of [...ALL.slice(1), NaN, ...ALL.slice(0, 600).map(t => t + plan.until - 5)]) {
        if (Number.isNaN(t)) {
          was = does(plan, n, plan.until - 5);
          continue;
        }
        const now = does(plan, n, t);
        const d: [string, number][] = [
          ['cup', gap(now.cup.at, was.cup.at)], ['bottle', gap(now.bottle.at, was.bottle.at)], ['body', Math.hypot(now.pose.x - was.pose.x, now.pose.z - was.pose.z)], ['height', Math.abs(now.pose.y - was.pose.y) * 0.9],
          ['turn', Math.abs(now.pose.a - was.pose.a) * 0.5], ['hip', Math.abs(now.pose.hip - was.pose.hip)], ['tilt', Math.abs(now.cup.tilt - was.cup.tilt) * 0.5]
        ];
        for (const [what, v] of d) if (v > 0.075) jumps.push(`${n} ${what} at ${t.toFixed(2)}: ${v.toFixed(2)}`);
        was = now;
      }
      expect(jumps.slice(0, 20)).toEqual([]);
    }
  });
  it('hardly ever has the three of them with their arms alike while their cups are up', () => {
    for (const plan of PLANS) {
      let [same, all] = [0, 0];
      for (const t of ALL) {
        const w = [0, 1, 2].map(n => does(plan, n, t));
        if (w.some(v => v.up < 0.9)) continue;
        all++;
        if (new Set(w.map(({ pose: p }) => [p.left![1] - p.y > 1.6, p.right![1] - p.y > 1.6].join())).size === 1) same++;
      }
      expect(all / 60).toBeGreaterThan(0.6);
      expect(same / all).toBeLessThan(0.35);
    }
  });
  it('opens three bottles, each in the hands of whoever sprays, and not until the cups have been up', () => {
    for (const plan of PLANS) for (const n of [0, 1, 2]) {
      const opens = ALL.filter(t => does(plan, n, t).bottle.open > 0.5);
      expect(opens[0]).toBeGreaterThan(plan.lifts[0] + 3);
      expect(opens.length / 60).toBeGreaterThan(2);
      for (const t of opens) {
        const { pose, bottle } = does(plan, n, t);
        const neck = bottle.at.map((v, q) => v + bottle.way[q] * 0.31) as P3;
        expect(gap(neck, pose.right)).toBeLessThan(0.02);
        // His left is under it.
        expect(gap(bottle.at, pose.left)).toBeLessThan(0.08);
      }
    }
  });
  it('shows whoever it is about by himself on an upright screen, all three at once on a wide one, and no picture for longer than six seconds', () => {
    for (const plan of PLANS) {
      const run = (tall: boolean): string[] => Array.from({ length: Math.floor(plan.from * 20) }, (_, k) => shotOf(plan, k / 20, tall) as string).filter((s, k, all) => !k || s !== all[k - 1]);
      expect(run(true)).toEqual(expect.arrayContaining(['given', ['one', 'two', 'three'][Math.max(0, plan.story.mine)], 'bottles']));
      expect(run(false)).toEqual(expect.arrayContaining(['given', 'over', 'close', 'bottles']));
      for (const tall of [false, true]) for (let t = 0; t < plan.until; t += 0.25) {
        const { what, from, to } = shotAt(plan, t, tall);
        expect(to - from, `${what} at ${from}`).toBeLessThanOrEqual(6);
        expect(to - from, `${what} at ${from}`).toBeGreaterThan(0.8);
      }
    }
  });
  it('is another ceremony for another race by which gestures are done, and the same one for the same', () => {
    const plans = Array.from({ length: 24 }, (_, k) => createCeremony(1000 + k));
    expect(new Set(plans.map(p => p.told.join())).size).toBeGreaterThan(20);
    for (const [k, p] of plans.entries()) expect(does(createCeremony(1000 + k), 0, 20)).toEqual(does(p, 0, 20));
  });
  /** A hand above its own waist with nothing in it to account for it. */
  const busy = (plan: Ceremony, n: number, t: number): boolean => {
    const { pose: p } = does(plan, n, t);
    return [p.left, p.right].some(h => h && h[1] - p.y > 1.1);
  };
  const many = Array.from({ length: 16 }, (_, k) => createCeremony(71 * k + 5, { ...PLAIN, ...TOLD[k % 4] }));
  it('has one of them at a time do one thing in the rest, every seven to ten seconds, and never the same one twice running', () => {
    for (const plan of many) {
      const starts: { n: number; at: number }[] = [];
      const was = [false, false, false];
      let [still, all] = [0, 0];
      // Two rounds and a bit, seams and all.
      for (let t = plan.from; t < plan.from + 60; t += 0.05) {
        const now = [0, 1, 2].map(n => busy(plan, n, t));
        expect(now.filter(Boolean).length, `at ${t.toFixed(2)}`).toBeLessThan(2);
        now.forEach((b, n) => {
          if (b && !was[n]) starts.push({ n, at: t });
          was[n] = b;
        });
        all++;
        if (!now.includes(true)) still++;
      }
      expect(starts.length).toBeGreaterThanOrEqual(6);
      for (const [k, q] of starts.slice(1).entries()) {
        expect(q.at - starts[k].at, `${q.at}`).toBeGreaterThan(7);
        expect(q.at - starts[k].at, `${q.at}`).toBeLessThan(10.6);
        expect(q.n).not.toBe(starts[k].n);
      }
      expect(still / all).toBeGreaterThan(0.75);
    }
  });
  it('has each of them look one way a while and then another, and not stare through the rest', () => {
    for (const n of [0, 1, 2]) {
      let still = 0;
      const seen = new Set<number>();
      // Twelve seconds, which is as long as anybody is likely to watch.
      for (let t = 30; t < 42; t += 0.1) {
        const [a, b] = [gaze(t, n), gaze(t + 0.1, n)];
        if (a === b) {
          still++;
          seen.add(a);
        }
        expect(Math.abs(b - a), 'no snap of the head').toBeLessThan(0.35);
      }
      expect(seen.size).toBeGreaterThan(2);
      expect(still).toBeGreaterThan(75);
    }
    for (const mine of [-1, 0, 2]) {
      const c = createCeremony(11, { ...PLAIN, mine });
      for (const n of [0, 1, 2]) {
        const ways: number[] = [];
        for (let t = c.from + 0.5; t < c.from + 12; t += 0.25) {
          const { x, z, look } = does(c, n, t).pose;
          ways.push(Math.atan2(look![2] - z, look![0] - x));
        }
        expect(Math.max(...ways) - Math.min(...ways), `mine ${mine}, step ${n}`).toBeGreaterThan(0.7);
      }
    }
  });
  it('holds a cup overhead without a hop, a sway or a swing', () => {
    for (const plan of many) for (const n of [0, 1, 2]) {
      // Less the moment of getting there and of setting off again.
      const held = ALL.filter(t => t < plan.from && does(plan, n, t).up > 0.999).slice(20, -20);
      if (held.length < 30) continue;
      const w = held.map(t => does(plan, n, t));
      for (const [what, of, by] of [['feet', (v: typeof w[number]) => v.pose.y, 0.001], ['turn', (v: typeof w[number]) => v.pose.a, 0.001], ['tilt', (v: typeof w[number]) => v.cup.tilt, 0.02], ['side', (v: typeof w[number]) => v.cup.at[0], 0.06]] as const) {
        const list = w.map(of);
        expect(Math.max(...list) - Math.min(...list), `${n} ${what}`).toBeLessThan(by);
      }
    }
  });
  it('does not have the player wave again who has just waved from the car', () => {
    for (let seed = 0; seed < 20; seed++) for (const mine of [0, 1, 2]) {
      const plan = createCeremony(seed, { ...PLAIN, mine, waved: true });
      const p = plan.parts[mine];
      // The hand is shut for a fist and open for a wave, as he comes up. A winner has had a fist up on the seat since, and waves.
      expect(p.hands[1].grip.at(p.arrives), `${seed} ${mine}`)[mine ? 'toBeGreaterThan' : 'toBeLessThan'](mine ? 0.8 : 0.4);
    }
  });
  it('has no fist up beside a cup', () => {
    for (let seed = 0; seed < 40; seed++) for (const mine of [0, 1, 2]) {
      const plan = createCeremony(seed, { ...PLAIN, mine });
      for (const p of plan.parts) for (const f of p.hands) expect(f.much.at(plan.lifts[0] + 2.5), `${seed} ${mine}`).toBeLessThan(0.05);
    }
  });
  it('has one of the other two, at the most, lift a hand on the way up', () => {
    for (const plan of many) {
      const others = [0, 1, 2].filter(n => n !== plan.story.mine && ALL.some(t => t < plan.parts[n].gives - 1 && busy(plan, n, t)));
      expect(others.length).toBeLessThan(2);
    }
  });
  it('is what the stands get up for: cups and bottles, and not what a clock says', () => {
    for (const plan of PLANS) {
      const at = (t: number): number => stirOf(plan, t);
      // Up for the cup and for the bottles, wherever in this ceremony those come.
      // The winner may kiss his first.
      for (const t of plan.lifts.filter(t => t < plan.until - 5)) expect(Math.max(...[1.5, 2.5, 3.5].map(d => at(t + d))), `cup at ${t}`).toBeGreaterThan(0.9);
      for (const [from, to] of plan.wars) expect(at((from + to) / 2), `bottle at ${from}`).toBeGreaterThan(0.85);
      // Down again between, where nothing is done for them, and never from one picture to the next.
      const all = Array.from({ length: Math.floor(plan.until * 10) }, (_, k) => at(k / 10));
      expect(Math.min(...all.slice(20))).toBeLessThan(0.45);
      expect(Math.max(...all.slice(1).map((v, k) => Math.abs(v - all[k])))).toBeLessThan(0.25);
      const quiet = all.filter(v => v < 0.6).length / all.length;
      expect(quiet).toBeGreaterThan(0.12);
      expect(quiet).toBeLessThan(0.75);
    }
    const when = (plan: Ceremony): string => Array.from({ length: 200 }, (_, t) => (stirOf(plan, t / 5) > 0.7 ? 1 : 0)).join('');
    expect(new Set(PLANS.map(when)).size).toBeGreaterThan(2);
  });
});

describe('what a ceremony is made of', () => {
  const many = Array.from({ length: 12 }, (_, k) => createCeremony(400 + 61 * k, { ...PLAIN, ...TOLD[k % 4] }));
  it('has the cups up within eight seconds, the bottles open once, and is at rest in little more than twenty', () => {
    for (const plan of many) {
      expect(plan.lifts).toHaveLength(1);
      expect(plan.lifts[0]).toBeLessThan(8);
      expect(plan.wars).toHaveLength(1);
      expect(plan.from).toBeGreaterThan(18);
      expect(plan.from).toBeLessThan(23);
      // After that nothing is sprayed, opened or thrown again, however long somebody looks on.
      for (let t = plan.from; t < plan.until + 40; t += 0.25) expect([0, 1, 2].some(n => does(plan, n, t).bottle.open > 0)).toBe(false);
      expect(plan.cues.every(q => q.at < plan.from)).toBe(true);
    }
  });
  it('aims the foam at a face, wets the winner and pays the other two back', () => {
    const share: number[] = [];
    for (const plan of many) {
      let [hits, all] = [0, 0];
      const back = new Set<number>();
      const shower = createShower({ bursts: plan.bursts, inks: ['#fff'], wet: false, lite: true, gold: false, road: new THREE.Vector3() });
      const [from, to] = [plan.wars[0][0] - 1, plan.wars[0][1] + 0.5];
      for (let t = from; t < to; t += 1 / 60) {
        const w = [0, 1, 2].map(n => does(plan, n, t));
        const heads = w.map(({ pose: p }): P3 => [p.x + 0.06 * Math.cos(p.a) + p.lean * 0.7 * Math.cos(p.a), p.y + 1.66 * (p.hip / 0.932), p.z + p.lean * 0.7]);
        w.forEach((v, n) => shower.foam(n, v.bottle, 1 / 60, t, heads));
        if (t < plan.wars[0][0] + 0.8 || t > plan.wars[0][1] - 0.3) continue;
        w.forEach(({ bottle: b }, n) => {
          if (b.open < 0.5) return;
          const neck = b.at.map((v, i) => v + b.way[i] * 0.31) as P3;
          let best = 9;
          for (let age = 0; age < 0.8; age += 0.01) {
            const go = (1 - Math.exp(-1.7 * age)) / 1.7 * 6.4;
            const p: P3 = [neck[0] + b.way[0] * go, neck[1] + b.way[1] * go - 3.4 * age * age, neck[2] + b.way[2] * go];
            heads.forEach((h, m) => {
              if (m === n) return;
              const d = gap(p, h);
              if (d < best) best = d;
              if (!n && d < 0.25) back.add(m);
            });
          }
          if (n) {
            all++;
            if (best < 0.25) hits++;
          }
        });
      }
      share.push(hits / all);
      expect(hits / all, plan.told.join()).toBeGreaterThan(0.5);
      expect(back.size, plan.told.join()).toBe(2);
      expect(shower.hits[0]).toBeGreaterThan(40);
      shower.dispose();
    }
    expect(share.reduce((a, b) => a + b) / share.length).toBeGreaterThan(0.6);
  });
  it('has them look at one another, and whoever is looked at look back', () => {
    for (const plan of many) {
      let [faces, all] = [0, 0];
      for (const n of [0, 1, 2]) for (let t = plan.lifts[0]; t < plan.from; t += 0.1) {
        const { pose } = does(plan, n, t);
        if (!pose.look) continue;
        all++;
        const others = [0, 1, 2].filter(m => m !== n).map(m => does(plan, m, t).pose);
        // Within twelve degrees of another man's face, from his own eyes.
        const eye: P3 = [pose.x, pose.y + 1.7 * (pose.hip / 0.932), pose.z];
        const way = (p: P3): THREE.Vector3 => new THREE.Vector3(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]).normalize();
        if (others.some(o => way(pose.look as P3).angleTo(way([o.x, o.y + 1.7 * (o.hip / 0.932), o.z])) < 0.21)) faces++;
      }
      expect(faces / all, plan.told.join()).toBeGreaterThan(0.38);
      for (const q of plan.talks) expect(q.to - q.from).toBeGreaterThan(0.5);
    }
  });
  it('is heard when it is seen, each thing once, however long the pictures take', () => {
    for (const plan of many) {
      const heard: number[] = [];
      for (let t = 0; t < plan.until; t += 0.041) heard.push(...between(plan.cues, t, t + 0.041).map(q => q.at));
      expect(heard.length).toBe(plan.cues.filter(q => q.at > 0 && q.at <= plan.until + 0.04).length);
      for (const n of [0, 1, 2]) {
        const opens = ALL.find(t => does(plan, n, t).bottle.open > 0.05)!;
        const corks = plan.cues.filter(q => q.what === 'cork' && Math.abs(q.x - STEPS[n].x) < 0.01);
        expect(corks.length).toBe(1);
        expect(Math.abs(corks[0].at - opens)).toBeLessThan(0.06);
      }
      expect(plan.cues.every(q => HEARD.includes(q.what))).toBe(true);
    }
    for (const q of HEARD) {
      const wave = noiseOf(q);
      expect(Math.max(...wave)).toBeGreaterThan(0.3);
      expect(wave.every(v => Math.abs(v) <= 1)).toBe(true);
      expect(Math.abs(wave.at(-1)!)).toBeLessThan(0.01);
    }
  });
  it('is made something of by every circuit, no two alike', () => {
    const looks = Object.values(DRESSINGS).map(d => [d.wall, d.side, d.stripe, ...d.props].join());
    expect(new Set(looks).size).toBe(16);
    expect(new Set(Object.values(DRESSINGS).map(d => d.wall)).size).toBe(16);
  });
  it('keeps everybody upright on the stairs', () => {
    for (const plan of many) for (const n of [0, 1, 2]) for (let t = 0; t < plan.parts[n].arrives; t += 0.05) {
      const { pose } = does(plan, n, t);
      expect(Math.abs(pose.y - underfoot(pose.x, pose.z)), `${n} at ${t.toFixed(2)}`).toBeLessThan(0.12);
    }
  });
});

describe('those at the foot of it', () => {
  const COUNT = 14;
  const crews = PLANS.map((plan, k) => {
    const fans = createFans(plan, COUNT, SEEDS[k]);
    const spots = homesOf(fans).map(({ x, z }) => ({ x, z, y: 0, a: Math.atan2(-0.4 - z, -x * 0.9) }));
    return { plan, fans, spots };
  });
  it('are mostly the player\'s own, who come and stand at his step, and leave his car and the lane before it alone', () => {
    for (const { plan, fans, spots } of crews) {
      const mine = Math.max(0, plan.story.mine);
      expect(fans.filter(f => f.own === mine).length).toBeGreaterThanOrEqual(7);
      const t = plan.lifts[0] + 6;
      const at = fans.map((f, n) => ({ own: f.own, ...cheers(plan, fans, spots, n, t) }));
      const near = at.filter(p => Math.abs(p.x - STEPS[mine].x) < 1.2 && p.z < 1.6);
      expect(near.length).toBeGreaterThanOrEqual(4);
      expect(near.filter(p => p.own === mine).length).toBeGreaterThanOrEqual(3);
      for (let u = 0; u < plan.until; u += 0.5) for (let n = 0; n < COUNT + HOSTS; n++) {
        const p = cheers(plan, fans, spots, n, u);
        expect(p.z < CAR.z - 1 || Math.abs(p.x - CAR.x) > 2.9, `${n} at ${u}: ${p.x} ${p.z}`).toBe(true);
      }
    }
  });
  /** What he is at with his hands, as it is seen. */
  const at = (p: ReturnType<typeof cheers>): string => (p.films ? 'films' : p.fold ? 'folds' : p.left && p.right ? 'claps' : p.right ? 'arm' : 'stands');
  it('do the one thing each, clap and then stand, and leap about not at all', () => {
    for (const { plan, fans, spots } of crews) fans.forEach((f, n) => {
      const seen: string[] = [];
      for (let t = 0; t < plan.from + 40; t += 0.1) {
        const p = cheers(plan, fans, spots, n, t);
        expect(p.y).toBe(0);
        expect(Math.abs(p.hip - 0.93)).toBeLessThan(0.01);
        const now = at(p);
        if (now !== seen.at(-1)) seen.push(now);
      }
      // A filmer's camera goes up at once; a clapper has one arm once at the most, and stands at the end of it.
      expect(seen.join(' ')).toMatch(f.does === 'film' ? /^(stands )?films$/ : f.does === 'folds' ? /^folds$/ : /^claps( arm( claps)?)?( stands)?$/);
      if (f.does === 'claps') expect(seen.at(-1)).toBe('stands');
    });
  });
  it('has nobody standing in anybody else', () => {
    for (const { plan, fans, spots } of crews) {
      const close: string[] = [];
      for (let t = 0; t < plan.until; t += 0.25) {
        const at = Array.from({ length: COUNT + HOSTS }, (_, n) => cheers(plan, fans, spots, n, t));
        at.forEach((a, n) => at.slice(n + 1).forEach((b, m) => {
          if (Math.hypot(a.x - b.x, a.z - b.z) < 0.2) close.push(`${n} ${n + 1 + m} at ${t}: ${Math.hypot(a.x - b.x, a.z - b.z).toFixed(2)}`);
        }));
      }
      expect(close.slice(0, 12)).toEqual([]);
    }
  });
  const places = homesOf(placesOf(0, 16, false)).map(({ x, z }) => ({ x, z, y: 0, a: Math.atan2(-0.4 - z, -x * 0.9) }));
  it('has one or two of them, and no more, hold an arm up once as the cups go up', () => {
    for (const plan of PLANS) for (const seed of [5, 9, 31]) {
      const fans = createFans(plan, 16, seed);
      const up = fans.filter((_, n) => ALL.some(t => t < plan.from && at(cheers(plan, fans, places, n, t)) === 'arm'));
      expect(up.length).toBeGreaterThanOrEqual(1);
      expect(up.length).toBeLessThanOrEqual(2);
      for (const f of up) expect(Math.abs(f.raise!.from - plan.lifts[0])).toBeLessThan(1.5);
    }
  });
  it('moves nobody by leaps and bounds', () => {
    const [plan] = PLANS;
    const fans = createFans(plan, 16, 5);
    const jumps: string[] = [];
    fans.forEach((_, n) => {
      let was = cheers(plan, fans, places, n, 0);
      for (const t of ALL.slice(1)) {
        const now = cheers(plan, fans, places, n, t);
        for (const [what, v] of [['body', Math.hypot(now.x - was.x, now.z - was.z)], ['height', Math.abs(now.y - was.y)], ['hip', Math.abs(now.hip - was.hip)], ['turn', Math.abs(now.a - was.a) * 0.5]] as const) if (v > 0.065) jumps.push(`${n} ${what} at ${t.toFixed(2)}: ${v.toFixed(2)}`);
        was = now;
      }
    });
    expect(jumps.slice(0, 6)).toEqual([]);
  });
});

describe('on the figures', () => {
  /** The three of them as they are drawn, at every picture of it. */
  const drawn = (each: (t: number, at: (i: number, bone: Bone, p: THREE.Vector3) => THREE.Vector3, w: ReturnType<typeof does>[]) => void, plan = PLANS[0]): void => {
    const people = createTroupe(figure, 3);
    const grey = new THREE.Color(0.2, 0.2, 0.2);
    DRIVERS.slice(1, 4).forEach((d, i) => people.wear(i, grey, grey, grey, 0, { ...driverLook(d), high: 1, wide: 1 } as Look));
    const s = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '', defines: {} };
    ((people.mesh.children[0] as THREE.Mesh).material as THREE.Material).onBeforeCompile(s as never, null as never);
    const store = s.uniforms.bones.value.image.data as Float32Array;
    const at = (i: number, bone: Bone, p: THREE.Vector3): THREE.Vector3 => {
      const o = i * WIDE * 4 + BONES.indexOf(bone) * 12;
      return new THREE.Vector3(...([0, 4, 8].map(r => store[o + r] * p.x + store[o + r + 1] * p.y + store[o + r + 2] * p.z + store[o + r + 3]) as P3));
    };
    for (const t of ALL) {
      const w = [0, 1, 2].map(n => does(plan, n, t));
      w.forEach((v, n) => people.pose(n, { ...v.pose, dt: 1 / 60 }));
      if (t > 0.5) each(t, at, w);
    }
    people.dispose();
  };
  const palm = (side: 'L' | 'R'): THREE.Vector3 => {
    const { wrist, along, palm } = handOf(figure);
    const v = wrist.clone().addScaledVector(along, 0.09).addScaledVector(palm, 0.028);
    return side === 'L' ? v : v.setX(-v.x);
  };
  it.each([0, 3])('has every cup and bottle in the hand that is said to have it, %i', k => {
    let off = 0;
    const lost: string[] = [];
    drawn((t, at, w) => {
      const p = [0, 1, 2].map(n => at(n, 'hand.R', palm('R')));
      w.forEach((v, n) => {
        if (v.bottle.open > 0.6) off = Math.max(off, p[n].distanceTo(new THREE.Vector3(...v.bottle.at).addScaledVector(new THREE.Vector3(...v.bottle.way), 0.31)));
        // Up over the head it is in his outer hand by the ear.
        if (n && v.up > 0.98) {
          const s = n === 1 ? 'R' : 'L';
          const ear = new THREE.Vector3((n === 1 ? -1 : 1) * CUPS[n].ear, CUPS[n].up, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), v.cup.tilt).applyAxisAngle(new THREE.Vector3(0, 1, 0), v.cup.turn).add(new THREE.Vector3(...v.cup.at));
          const d = at(n, `hand.${s}`, palm(s)).distanceTo(ear);
          if (d > 0.05) lost.push(`${n} at ${t.toFixed(2)}: ${d.toFixed(2)}`);
        }
      });
    }, PLANS[k]);
    expect(off).toBeLessThan(0.06);
    expect(lost).toEqual([]);
  });
  it.each([0, 1, 3])('keeps the foot of a cup out of the arm that holds it up, and everybody on the podium, %i', k => {
    const plan = PLANS[k];
    let [least, when] = [9, ''];
    let [near, whom] = [9, ''];
    const off: string[] = [];
    drawn((t, at, w) => {
      for (const n of [0, 1, 2]) {
        const v = w[n];
        for (const s of ['foot.L', 'foot.R'] as const) {
          const foot = at(n, s, figure.rest[s].from);
          // On his own step.
          const own = n === 0 ? [-0.92, 0.92] : n === 1 ? [-2.9, -0.95] : [0.95, 2.9];
          const [from, to] = own;
          if (t < Math.max(...plan.parts.map(p => p.arrives)) + 0.5) continue;
          if (foot.x < from || foot.x > to || Math.abs(foot.z) > 0.68) off.push(`${n} at ${t.toFixed(2)}: ${foot.x.toFixed(2)} ${foot.z.toFixed(2)}`);
        }
        // Whoever has the player's helmet on is that much wider: sixteen centimetres from the middle of it, bowl and foot alike.
        if (n) {
          const head = at(n, 'head', new THREE.Vector3(0, figure.rest.head.from.y + 0.11, figure.rest.head.from.z + 0.02));
          for (let q = 0; q < 24; q++) for (const [r, up] of [[0.34, 0], [0.34, 0.07], [0.33, 0.6], [0.36, 0.86], [0.41, 1]]) {
            const d = new THREE.Vector3(Math.cos((q * Math.PI) / 12) * r, up, Math.sin((q * Math.PI) / 12) * r).multiplyScalar(CUPS[n].tall).applyAxisAngle(new THREE.Vector3(0, 0, 1), v.cup.tilt).applyAxisAngle(new THREE.Vector3(0, 1, 0), v.cup.turn).add(new THREE.Vector3(...v.cup.at)).distanceTo(head);
            if (d < near) [near, whom] = [d, `${n} at ${t.toFixed(2)}, ${v.up.toFixed(2)} up`];
          }
        }
        if (!n || v.up < 0.6) continue;
        const s = n === 1 ? 'R' : 'L';
        const arm = new THREE.Line3(at(n, `fore.${s}`, figure.rest[`fore.${s}`].from), at(n, `hand.${s}`, figure.rest[`hand.${s}`].from));
        for (let q = 0; q < 24; q++) for (const up of [0, 0.03]) {
          const p = new THREE.Vector3(Math.cos((q * Math.PI) / 12) * 0.34 * CUPS[n].tall, up, Math.sin((q * Math.PI) / 12) * 0.34 * CUPS[n].tall).applyAxisAngle(new THREE.Vector3(0, 0, 1), v.cup.tilt).applyAxisAngle(new THREE.Vector3(0, 1, 0), v.cup.turn).add(new THREE.Vector3(...v.cup.at));
          const d = arm.closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p);
          if (d < least) [least, when] = [d, `${n} at ${t.toFixed(2)}, ${v.up.toFixed(2)} up`];
        }
      }
    }, PLANS[k]);
    expect(off.slice(0, 5)).toEqual([]);
    expect(least, when).toBeGreaterThan(0.05);
    expect(near, whom).toBeGreaterThan(0.16);
  });
});

describe('the helmet of whoever is the player', () => {
  /** Cars with a helmet in each, as `cars.ts` leaves them: near, and a poorer one for farther off. */
  const cars = [0, 1, 2].map(k => {
    const car = new THREE.Group();
    // `gl/materials.ts` names the player's own after the others.
    const paint = new THREE.MeshStandardMaterial({ name: k === 1 ? 'lid-still' : 'lid', userData: { coat: { of: 'lid' } } });
    const [near, far] = [new THREE.SphereGeometry(0.13), new THREE.SphereGeometry(0.13, 6, 4)].map(g => new THREE.Mesh(g.translate(-0.1, 0.743, 0), paint));
    car.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'trim' })), new THREE.Group().add(near), far);
    return { car, near };
  });
  const field = (mine: number): Racer[] => [0, 1, 2].map(k => ({ entry: { team: TEAM_IDS[k], driver: k === mine ? { ...DRIVERS[0], id: 'you' } : DRIVERS[k + 1] } })) as unknown as Racer[];

  it('is a closed one in every picture of him, whoever drives', () => {
    // A figure with a helmet on has no head drawn at all, so there is no face to be seen past it.
    for (const d of DRIVERS) for (const own of [true, false]) expect(helmeted(d, [1, 1, 0], own)).toMatchObject({ helmet: true, cap: false, own });
  });
  it.each([0, 1, 2])('is the one out of his own car, on his head from the stairs to the end, and is given back whole, step %i', step => {
    let gone = 0;
    for (const { near } of cars) for (const o of [near.geometry, near.material as THREE.Material]) (o as THREE.BufferGeometry).addEventListener('dispose', () => void gone++);
    const top = [0, 2];
    top.splice(step, 0, 1);
    const podium = createPodium(buildTrack('montmelo'), figure, new THREE.Vector3(0.4, 0.8, 0.3), field(1), 1, top, 'x', 3, {}, helmetIn(cars[1].car));
    const helmets = podium.group.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && ['worn', 'helmet', 'cap'].includes(o.name));
    expect(helmets).toHaveLength(1);
    expect(helmets[0].geometry).toBe(cars[1].near.geometry);
    expect(helmets[0].material).toBe(cars[1].near.material);
    const plan = createCeremony(3, { ...PLAIN, mine: step, tall: top.map(k => (k === 1 ? 1 : driverLook(field(1)[k].entry.driver).high!)) as [number, number, number] });
    const middle = new THREE.Vector3();
    let furthest = 0;
    for (let k = 0; k < 60 * 30; k++) {
      podium.update(1 / 60, new THREE.Vector3(0, 3, 30));
      expect(helmets[0].visible).toBe(true);
      const { pose } = does(plan, step, (k + 1) / 60);
      middle.set(-0.0985, 0.7435, 0).applyMatrix4(helmets[0].matrix);
      if (k > 30) furthest = Math.max(furthest, Math.hypot(middle.x - pose.x, middle.z - pose.z));
      expect(middle.y - pose.y).toBeGreaterThan(0.75);
    }
    expect(furthest).toBeLessThan(0.75);
    podium.dispose();
    expect(gone).toBe(0);
  });
  it('faces the way he does, and can be read in a scene that is mirrored', () => {
    const it = helmetIn(cars[1].car)!;
    for (const mirrored of [false, true]) {
      const { mesh, follow } = wornOn(it, mirrored);
      follow(new THREE.Matrix4());
      // Ahead is along x in the car and along z on a figure.
      expect(new THREE.Vector3(1, 0, 0).transformDirection(mesh.matrix).z).toBeCloseTo(1);
      expect(Math.sign(mesh.matrix.determinant())).toBe(mirrored ? -1 : 1);
    }
  });
});

describe('through the cameras', () => {
  it.each([[16 / 9], [390 / 780], [844 / 390]])('has whoever a picture is of large enough to be seen, %f', aspect => {
    for (const plan of PLANS) for (const stand of [-1, 1] as const) {
      const small: string[] = [];
      for (let t = 0; t < plan.from; t += 0.5) {
        const p = picture(plan, t, t, aspect, stand);
        const far = Math.hypot(...p.from.map((v, i) => v - p.to[i]));
        // How much of the height of the screen somebody of 1.8 m takes where the picture is looking.
        const high = 1.8 / (2 * far * Math.tan((p.fov * Math.PI) / 360));
        if (high < 0.28 && p.what !== 'wide') small.push(`${p.what} at ${t}: ${high.toFixed(2)}`);
        expect(p.from.every(Number.isFinite) && p.from[1] > 1).toBe(true);
      }
      expect(small.slice(0, 6)).toEqual([]);
    }
  });
  it.each([0, 1, 2])('has the player in the picture for most of it on an upright phone, and never away for long, as number %i of the three', mine => {
    const camera = new THREE.PerspectiveCamera(40, 390 / 844, 0.2);
    const [by, longest]: [Record<string, number>, number[]] = [{}, []];
    let [seen, all, rests, inRest] = [0, 0, 0, 0];
    for (let k = 0; k < 24; k++) {
      const plan = createCeremony(k * 7919 + 13, { ...PLAIN, mine, rival: mine ? 0 : 1, gained: 2 });
      let [away, most] = [0, 0];
      for (let t = plan.parts[mine].arrives; t < plan.until; t += 0.1) {
        const p = picture(plan, t, t, camera.aspect, k % 2 ? 1 : -1);
        camera.fov = p.fov;
        camera.position.set(...p.from);
        camera.lookAt(...p.to);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        const w = does(plan, mine, t).pose;
        const head = new THREE.Vector3(w.x + 0.1 * Math.cos(w.a), w.y + 1.68 * (w.hip / 0.932), w.z + 0.05).project(camera);
        const there = Math.abs(head.x) < 0.95 && Math.abs(head.y) < 0.97 && head.z < 1;
        away = there ? 0 : away + 0.1;
        most = Math.max(most, away);
        if (!there) by[p.what] = (by[p.what] ?? 0) + 0.1 / 24;
        if (t < plan.from) [seen, all] = [seen + Number(there), all + 1];
        else [inRest, rests] = [inRest + Number(there), rests + 1];
      }
      longest.push(most);
    }
    longest.sort((a, b) => a - b);
    const where = JSON.stringify(by);
    expect(seen / all, where).toBeGreaterThan(0.65);
    expect(inRest / rests, where).toBeGreaterThan(0.6);
    expect(longest[12], where).toBeLessThan(9);
    expect(longest[23], where).toBeLessThan(14);
  });
  it.each([[16 / 9, 0], [16 / 9, 1], [16 / 9, 3], [390 / 844, 0], [390 / 844, 2]])('keeps every cup off every face in the close pictures, %f, %i', (aspect, which) => {
    const plan = PLANS[which];
    const t = buildTrack('montmelo');
    const field = [0, 1, 2].map(k => ({ entry: { team: TEAM_IDS[k], driver: DRIVERS[k + 1] } })) as unknown as Racer[];
    const podium = createPodium(t, figure, new THREE.Vector3(0.4, 0.8, 0.3), field, -1, [0, 1, 2], 'x', SEEDS[which], TOLD[which]);
    podium.group.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera(40, aspect);
    const seen = (p: THREE.Vector3): [number, number] => {
      const v = podium.group.localToWorld(p.clone()).project(camera);
      return [v.x, v.y];
    };
    const hidden: string[] = [];
    let close = 0;
    for (let k = 0; k < 60 * 30; k++) {
      podium.update(1 / 60, new THREE.Vector3(0, 3, 30));
      podium.view(camera);
      camera.updateMatrixWorld();
      const now = k / 60;
      const shot = shotOf(plan, now, aspect < 1);
      if (!['one', 'two', 'three', 'close', 'hit'].includes(shot)) continue;
      close++;
      for (const n of [0, 1, 2]) {
        const w = does(plan, n, now + 1 / 60);
        const head = new THREE.Vector3(w.pose.x + 0.1 * Math.cos(w.pose.a), w.pose.y + 1.68 * (w.pose.hip / 0.932), w.pose.z + 0.05);
        const [x, y] = seen(head);
        if (Math.abs(x) > 1 || Math.abs(y) > 1) continue;
        const wide = Math.abs(seen(head.clone().add(new THREE.Vector3(0.09, 0, 0)))[0] - x);
        const high = Math.abs(seen(head.clone().add(new THREE.Vector3(0, 0.11, 0)))[1] - y);
        for (const m of [0, 1, 2]) {
          const c = does(plan, m, now + 1 / 60).cup;
          const { tall } = CUPS[m];
          for (let q = 0; q < 12; q++) for (const [r, up] of [[0.34, 0], [0.3, 0.5], [0.42, 1]]) {
            const p = new THREE.Vector3(Math.cos((q * Math.PI) / 6) * r * tall, up * tall, Math.sin((q * Math.PI) / 6) * r * tall).applyAxisAngle(new THREE.Vector3(0, 0, 1), c.tilt).add(new THREE.Vector3(...c.at));
            const [u, v] = seen(p);
            if (Math.abs(u - x) < wide && Math.abs(v - y) < high) hidden.push(`cup ${m} before face ${n} at ${now.toFixed(2)}`);
          }
        }
      }
    }
    podium.dispose();
    expect(close / 60).toBeGreaterThan(4);
    // As it goes up past his chin it crosses it for a picture or two.
    expect(new Set(hidden).size, [...new Set(hidden)].join()).toBeLessThan(5);
  });

  it.each([16 / 9, 4 / 3])('has the three cups that stand on the steps whole in the picture while the bottles are open, %f', aspect => {
    const which: number = 1;
    const plan = PLANS[which];
    const field = [0, 1, 2].map(k => ({ entry: { team: TEAM_IDS[k], driver: DRIVERS[k + 1] } })) as unknown as Racer[];
    const podium = createPodium(buildTrack('montmelo'), figure, new THREE.Vector3(0.4, 0.8, 0.3), field, -1, [0, 1, 2], 'x', SEEDS[which], TOLD[which]);
    podium.group.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera(40, aspect);
    const p = new THREE.Vector3();
    let [pictures, side, low] = [0, 0, 9];
    for (let k = 1; k < 60 * 24; k++) {
      podium.update(1 / 60, new THREE.Vector3(0, 3, 30));
      podium.view(camera);
      camera.updateMatrixWorld();
      // The same picture just before and just after, or it may be the one next to it.
      if ([-0.04, 0, 0.04].some(d => shotOf(plan, k / 60 + d, aspect < 1) !== 'bottles')) continue;
      pictures++;
      for (const m of [0, 1, 2]) {
        const { at, turn } = does(plan, m, k / 60).cup;
        const { ear, tall, up } = CUPS[m];
        for (const [r, y] of [[ear, up], [-ear, up], [0.34 * tall, 0], [-0.34 * tall, 0]]) {
          podium.group.localToWorld(p.set(r * Math.cos(turn) + at[0], y + at[1], at[2] - r * Math.sin(turn))).project(camera);
          side = Math.max(side, Math.abs(p.x));
          low = Math.min(low, p.y);
        }
      }
    }
    podium.dispose();
    expect(pictures / 60).toBeGreaterThan(0.8);
    expect(side).toBeLessThan(0.92);
    expect(low).toBeGreaterThan(-0.92);
  });

  it('stands its camera still within each picture for whoever is calm, on the podium itself', () => {
    const field = [0, 1, 2].map(k => ({ entry: { team: TEAM_IDS[k], driver: DRIVERS[k + 1] } })) as unknown as Racer[];
    const podium = createPodium(buildTrack('montmelo'), figure, new THREE.Vector3(0.4, 0.8, 0.3), field, -1, [0, 1, 2], 'x', SEEDS[1], TOLD[1]);
    const moved = [false, true].map(() => 0);
    const cameras = [false, true].map(() => new THREE.PerspectiveCamera(40, 16 / 9));
    const was = [new THREE.Vector3(), new THREE.Vector3()];
    for (let k = 0; k < 60 * 20; k++) {
      podium.update(1 / 60, new THREE.Vector3(0, 3, 30));
      cameras.forEach((camera, c) => {
        const cut = podium.view(camera, Boolean(c));
        // The second to ask is never told of the cut, so it goes by how far it was moved.
        const by = camera.position.distanceTo(was[c]);
        if (k && !cut && by < 0.3) moved[c] += by;
        was[c].copy(camera.position);
      });
    }
    podium.dispose();
    expect(moved[0]).toBeGreaterThan(1);
    expect(moved[1]).toBeLessThan(1e-6);
  });

  it('stands its camera still within each picture of the arrival too', () => {
    const track = buildTrack('montmelo');
    const s = createSession(track, { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1 });
    const home = createHome(track, figure, s.cars, s.player, [s.player, 1, 2], 7, new THREE.Object3D(), null);
    const cameras = [false, true].map(() => new THREE.PerspectiveCamera(40, 16 / 9));
    const moved = [0, 0];
    const was = [new THREE.Vector3(), new THREE.Vector3()];
    for (let k = 0; k < 60 * 6; k++) {
      home.update(1 / 60, new THREE.Vector3(0, 3, 30));
      cameras.forEach((camera, c) => {
        home.view(camera, Boolean(c));
        const by = camera.position.distanceTo(was[c]);
        if (k && by < 0.3) moved[c] += by;
        was[c].copy(camera.position);
      });
    }
    home.dispose();
    expect(moved[0]).toBeGreaterThan(0.2);
    expect(moved[1]).toBeLessThan(1e-6);
  });

  it.each([390 / 844, 390 / 660])('has the player\'s car whole in the first picture on an upright phone, %f', aspect => {
    const which: number = 1;
    const plan = PLANS[which];
    const field = [0, 1, 2].map(k => ({ entry: { team: TEAM_IDS[k], driver: DRIVERS[k + 1] } })) as unknown as Racer[];
    const podium = createPodium(buildTrack('montmelo'), figure, new THREE.Vector3(0.4, 0.8, 0.3), field, -1, [0, 1, 2], 'x', SEEDS[which], TOLD[which]);
    podium.group.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera(40, aspect);
    const p = new THREE.Vector3();
    const across = (x: number, y: number, z: number): number => podium.group.localToWorld(p.set(x, y, z)).project(camera).x;
    let pictures = 0;
    for (let k = 1; k < 60 * 3; k++) {
      podium.update(1 / 60, new THREE.Vector3(0, 3, 30));
      podium.view(camera);
      camera.updateMatrixWorld();
      if ([-0.04, 0, 0.04].some(d => shotOf(plan, k / 60 + d, true) !== shotOf(plan, k / 60, true))) continue;
      const shot = shotOf(plan, k / 60, true);
      // From its nose to its tail, and large enough to be what the picture is about.
      if (shot === 'wide' && k > 60) {
        pictures++;
        const [nose, tail] = [across(-1.25 - 2.3, 0.3, 3.1), across(-1.25 + 2.3, 0.3, 3.1)];
        expect(Math.max(-nose, tail), `${(k / 60).toFixed(2)}`).toBeLessThan(1.02);
        expect(tail - nose).toBeGreaterThan(1.2);
      }
    }
    podium.dispose();
    expect(pictures / 60).toBeGreaterThan(0.3);
  });
});

describe('the gestures of one who is looked at', () => {
  const VIEWPORT = 390 / 844;
  const RACES = Array.from({ length: 12 }, (_, k) => createCeremony(2000 + k * 13, { ...PLAIN, ...TOLD[k % 4], mine: k % 3 }));

  it('keeps the player in every picture of an upright screen, at the edge at least', () => {
    const out: string[] = [];
    for (const plan of RACES) {
      const mine = plan.story.mine;
      for (let t = 0.5; t < plan.until; t += 0.25) {
        const { what } = shotAt(plan, t, true);
        const w = does(plan, mine, t);
        const tall = w.pose.hip / 0.932;
        const head = new THREE.Vector3(w.pose.x, w.pose.y + 1.66 * tall, w.pose.z);
        const chest = new THREE.Vector3(w.pose.x, w.pose.y + 1.25 * tall, w.pose.z);
        for (const stand of [-1, 1] as const) {
          const p = picture(plan, t, t, VIEWPORT, stand);
          const camera = new THREE.PerspectiveCamera(p.fov, VIEWPORT);
          camera.position.set(...p.from);
          camera.lookAt(...p.to);
          camera.updateMatrixWorld();
          const seen = [head, chest].some(q => {
            const v = q.clone().project(camera);
            return Math.abs(v.x) <= 1.05 && Math.abs(v.y) <= 1 && v.z < 1;
          });
          if (!seen) out.push(`${what} ${mine} ${t.toFixed(2)}`);
        }
      }
    }
    const by: Record<string, number> = {};
    for (const l of out) by[l.split(" ").slice(0, 2).join(" ")] = (by[l.split(" ").slice(0, 2).join(" ")] ?? 0) + 1;
    expect(by).toEqual({});
  });
  it('has his cup in the upright picture from behind him as it is pressed up, whichever side the stand is on', () => {
    let [out, all] = [0, 0];
    for (const plan of RACES.filter(c => c.story.mine === 0)) for (let t = plan.lifts[0]; t < plan.from; t += 0.1) {
      if (shotAt(plan, t, true).what !== 'over') continue;
      const { cup } = does(plan, 0, t);
      for (const stand of [-1, 1] as const) {
        const p = picture(plan, t, t, VIEWPORT, stand);
        const camera = new THREE.PerspectiveCamera(p.fov, VIEWPORT);
        camera.position.set(...p.from);
        camera.lookAt(...p.to);
        camera.updateMatrixWorld();
        const v = new THREE.Vector3(cup.at[0], cup.at[1] + CUPS[0].up, cup.at[2]).project(camera);
        all++;
        if (Math.abs(v.x) > 0.8) out++;
      }
    }
    expect(all).toBeGreaterThan(100);
    expect(out / all).toBeLessThan(0.05);
  });
  it('and does not lose the winner for it as the cups go up', () => {
    let lost = 0;
    for (const plan of RACES.filter(c => c.story.mine > 0)) for (let t = 0.5; t < plan.until; t += 0.25) {
      if (shotAt(plan, t, true).what !== 'over') continue;
      const w = does(plan, 0, t);
      for (const stand of [-1, 1] as const) {
        const p = picture(plan, t, t, VIEWPORT, stand);
        const camera = new THREE.PerspectiveCamera(p.fov, VIEWPORT);
        camera.position.set(...p.from);
        camera.lookAt(...p.to);
        camera.updateMatrixWorld();
        const v = new THREE.Vector3(w.pose.x, w.pose.y + 1.25 * (w.pose.hip / 0.932), w.pose.z).project(camera);
        if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || v.z > 1) lost++;
      }
    }
    expect(lost).toBe(0);
  });
});
