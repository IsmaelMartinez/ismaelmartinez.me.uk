import { describe, expect, it } from 'vitest';
import { COVER, LID, NOSE, STUB, TAIL } from '../../src/games/grandprix/change';
import { LENS } from '../../src/games/grandprix/gl/cars';
import { PIPES } from '../../src/games/grandprix/gl/fx';
import { PIECE } from '../../src/games/grandprix/gl/livery';
import { FOOT } from '../../src/games/grandprix/ride';
import { LEVER } from '../../src/games/grandprix/shifts';
import { TEAM_IDS, TEAMS, type TeamId } from '../../src/games/grandprix/teams';
import { carParts, partsOf, type P3, type Piece } from './grandprix-model';

const parts = carParts();
const pieces = (names: readonly string[]): Piece[] => names.flatMap(n => parts.get(n) ?? []);
const triangles = (list: readonly Piece[]): number => list.reduce((n, p) => n + p.corners.length / 3, 0);
const faces = (list: readonly Piece[]): [P3, P3, P3][] => list.flatMap(p => Array.from({ length: p.corners.length / 3 }, (_, k): [P3, P3, P3] => [p.at[p.corners[k * 3]], p.at[p.corners[k * 3 + 1]], p.at[p.corners[k * 3 + 2]]]));
const minus = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const along = (a: P3, d: P3, t: number): P3 => [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t];
const apart = (a: P3, b: P3): number => Math.hypot(...minus(a, b));

/** How far a point is from a face: to its plane if it is over it, else to the nearest of its sides. */
function off(p: P3, [a, b, c]: readonly [P3, P3, P3]): number {
  const [u, v, w] = [minus(b, a), minus(c, a), minus(p, a)];
  const [uu, uv, vv, wu, wv] = [dot(u, u), dot(u, v), dot(v, v), dot(w, u), dot(w, v)];
  const d = uu * vv - uv * uv;
  const [s, t] = d > 1e-14 ? [(vv * wu - uv * wv) / d, (uu * wv - uv * wu) / d] : [-1, -1];
  if (s >= 0 && t >= 0 && s + t <= 1) return apart(p, along(along(a, u, s), v, t));
  return Math.min(...([[a, b], [b, c], [c, a]] as const).map(([m, n]) => {
    const e = minus(n, m);
    return apart(p, along(m, e, Math.max(0, Math.min(1, dot(minus(p, m), e) / (dot(e, e) || 1)))));
  }));
}
const nearest = (p: P3, list: readonly [P3, P3, P3][]): number => list.reduce((n, f) => Math.min(n, off(p, f)), 9);
/** The height of the highest of the faces over a point of the ground. */
function top(list: readonly [P3, P3, P3][], x: number, z: number): number {
  let high = -1;
  for (const [a, b, c] of list) {
    const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
    if (Math.abs(d) < 1e-12) continue;
    const s = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d;
    const t = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d;
    if (s >= 0 && t >= 0 && s + t <= 1) high = Math.max(high, a[1] + (b[1] - a[1]) * s + (c[1] - a[1]) * t);
  }
  return high;
}

/** How far they are turned, and the wheels: how far ahead, how far out, how large and half as wide as they are. */
const LOCK = 0.42; // `LOCK` in car.ts
const WHEELS = [[1.42, 0.86, 0.325, 0.16], [-1.5, 0.8, 0.335, 0.225]] as const;

describe('the outline of each team', () => {
  const DOT = 0.0125;
  const [WIDE, HIGH] = [420, 96];
  /** All of it in black from `turn` round the car, which is what somebody sixty metres away has of it. */
  function black(list: readonly [P3, P3, P3][], turn: number): Uint8Array {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const map = new Uint8Array(WIDE * HIGH);
    const fill = (points: (readonly [number, number])[]): void => {
      const ys = points.map(p => p[1]);
      for (let y = Math.max(0, Math.ceil(Math.min(...ys))); y <= Math.min(HIGH - 1, Math.floor(Math.max(...ys))); y++) {
        let [from, to] = [WIDE, -1];
        points.forEach((p, k) => {
          const q = points[(k + 1) % points.length];
          if ((p[1] - y) * (q[1] - y) > 0) return;
          for (const x of p[1] === q[1] ? [p[0], q[0]] : [p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1])]) [from, to] = [Math.min(from, x), Math.max(to, x)];
        });
        for (let x = Math.max(0, Math.round(from)); x <= Math.min(WIDE - 1, Math.round(to)); x++) map[y * WIDE + x] = 1;
      }
    };
    const seen = ([x, y, z]: P3): readonly [number, number] => [(x * s + z * c) / DOT + WIDE / 2, y / DOT];
    for (const f of list) fill(f.map(seen));
    for (const [x, z, r, half] of WHEELS) for (const side of [1, -1]) for (let k = 0; k < 24; k++) {
      const rim = [k, k + 1].map(q => [x + r * Math.cos((q * Math.PI) / 12), r + r * Math.sin((q * Math.PI) / 12)] as const);
      for (const e of [-half, half]) fill([[x, r, side * z + e] as const, ...rim.map(([a, b]) => [a, b, side * z + e] as const)].map(seen));
      fill([...rim.map(([a, b]) => [a, b, side * z - half] as const), ...rim.map(([a, b]) => [a, b, side * z + half] as const).reverse()].map(seen));
    }
    return map;
  }
  const edge = (m: Uint8Array): number[] => [...m.keys()].filter(k => m[k] && (k % WIDE === 0 || k % WIDE === WIDE - 1 || !m[k - 1] || !m[k + 1] || !m[k - WIDE] || !m[k + WIDE]));
  /** How much of either's edge has none of the other's within three centimetres. */
  function differ(a: Set<number>, b: Set<number>): number {
    let far = 0;
    for (const [mine, theirs] of [[a, b], [b, a]]) for (const k of mine) {
      let close = false;
      for (let dy = -2; dy <= 2 && !close; dy++) for (let dx = -2; dx <= 2 && !close; dx++) close = theirs.has(k + dy * WIDE + dx);
      if (!close) far++;
    }
    return far / (a.size + b.size);
  }
  it.each([['near', false], ['far', true]] as const)('is its own from ahead, from the side and from between the two: the %s one', (_, far) => {
    const same = pieces(['driver', 'lid']);
    const views = [0, Math.PI / 2, 0.6];
    const all = TEAM_IDS.map(id => {
      const list = faces([...same, ...pieces(partsOf(id, far))]);
      return views.map(v => new Set(edge(black(list, v))));
    });
    // The rear has the outline of the front, seen from as far as that.
    const alike: string[] = [];
    all.forEach((a, i) => all.slice(i + 1).forEach((b, k) => {
      const by = views.map((_, v) => differ(a[v], b[v]));
      if (by.filter(q => q >= 0.08).length < 2 || by[2] < 0.08) alike.push(`${TEAM_IDS[i]} ${TEAM_IDS[i + k + 1]} ${by.map(q => (q * 100).toFixed(1))}`);
    }));
    expect(alike).toEqual([]);
  });
});

/** Where its pods begin (`front` in shapes.py). */
const START: Record<TeamId, number> = { albion: 0.6, didcot: 0.42, rossa: 0.14, verdant: 0.42, tyrone: 0.32, azur: 0.54, emerald: 0.27, faenza: 0.38 };

describe.each(TEAM_IDS)('the car of %s', (id: TeamId) => {
  const names = partsOf(id);
  const [nose, tail, body] = [faces(pieces([`nose_${id}`])), faces(pieces([`tail_${id}`])), faces(pieces(names.slice(0, 3)))];
  const sides = [1, -1];

  it('has all its parts, and no more of them than can be drawn', () => {
    for (const n of [...names, ...partsOf(id, true)]) expect(parts.has(n), n).toBe(true);
    expect(triangles(pieces(names))).toBeLessThan(64000);
    expect(triangles(pieces(partsOf(id, true)))).toBeLessThan(7700);
  });
  it('is as wide, as long and as low as the rules say', () => {
    for (const [far, list] of [[false, names], [true, partsOf(id, true)]] as const) for (const [x, y, z] of pieces(list).flatMap(p => p.at)) {
      expect(x).toBeGreaterThan(-2.46);
      expect(x).toBeLessThan(2.46);
      // The camera over it looks out from 1.22.
      expect(y).toBeLessThan(1.08);
      expect(y, `${far}`).toBeGreaterThan(-0.005);
      expect(Math.abs(z)).toBeLessThan(0.84);
    }
  });
  it('leaves the front wheels room to be turned', () => {
    const [x0, z0, r, half] = WHEELS[0];
    const inside: string[] = [];
    // Points along the sides of the faces as well: a plate has none but at its corners.
    const points = nose.flatMap(f => f.flatMap((a, k) => [0, 0.25, 0.5, 0.75].map(t => along(a, minus(f[(k + 1) % 3], a), t))));
    for (let lock = -LOCK; lock <= LOCK + 1e-9; lock += LOCK / 6) for (const side of sides) {
      const [c, s] = [Math.cos(lock), Math.sin(lock)];
      for (const [x, y, z] of points) {
        const [dx, dz] = [x - x0, z - side * z0];
        const [ahead, out] = [dx * c + dz * s, dz * c - dx * s];
        if (Math.hypot(ahead, y - r) < r + 0.005 && Math.abs(out) < half + 0.005) inside.push([lock, x, y, z].map(v => v.toFixed(2)).join(' '));
      }
    }
    expect(inside).toEqual([]);
  });
  it('has something wherever the crew take hold of it', () => {
    const at = (mid: P3, [x, y, z]: P3): P3 => [mid[0] + x, mid[1] + y, mid[2] + z];
    const missed: string[] = [];
    const holds = (what: string, p: P3, list: typeof nose, close: number): void => {
      const d = nearest(p, list);
      if (d > close) missed.push(`${what} ${d.toFixed(3)}`);
    };
    for (const s of sides) {
      for (const [what, p, close] of [
        ['the edge that is carried', [0.31, -0.03, s * 0.74], 0.03], ['the top of the plate', [0.12, 0.03, s * 0.77], 0.045], ['under the plane', [0.34, -0.05, s * 0.22], 0.06]
      ] as const) holds(what, at(NOSE, p), nose, close);
      for (const [what, p, close] of [
        ['the plate ahead', [0.13, -0.41, s * 0.51], 0.03], ['the plate behind', [-0.2, -0.41, s * 0.51], 0.03], ['the back of it', [-0.3, 0.02, s * 0.5], 0.035]
      ] as const) holds(what, at(TAIL, p), tail, close);
      // Pushed back into place by it, and slapped once it is there.
      expect(top(tail, TAIL[0], s * 0.5)).toBeCloseTo(TEAMS[id].plate, 2);
    }
    // The pins stay on the car, and the foot for the jack does.
    for (const s of sides) holds('the pins', at(NOSE, [0.15, 0.05, s * 0.085]), body, 0.015);
    holds('what the jack is under', [2.2, 0.12, 0], body, 0.02);
    for (const end of ['nose', 'tail'] as const) for (const hold of STUB[end].holds) holds(`the stub of the ${end}`, at(end === 'nose' ? NOSE : TAIL, hold), end === 'nose' ? nose : tail, 0.08);
    expect(missed).toEqual([]);
  });
  it('has a cover that hands lie on, wherever theirs are', () => {
    const high = top(body, COVER[0], 0);
    expect(high).toBeGreaterThan(0.8);
    expect(high).toBeLessThan(0.9);
    expect(nearest(LID.at, body)).toBeLessThan(0.03);
  });
  it('has the skin of its pods whole, with nothing of the inside coming out through it', () => {
    // From the side, over all of it that carries the names: the first thing met is paint.
    const met: string[] = [];
    const list = pieces(names.slice(0, 3)).flatMap(p => faces([p]).filter(f => f.some(q => q[2] > 0)).map(f => ({ f, stuff: p.stuff })));
    for (let x = START[id] - 0.05; x > -0.38; x -= 0.02) for (let y = 0.13; y < 0.34; y += 0.02) {
      let [out, what] = [-1, 'nothing'];
      for (const { f: [a, b, c], stuff } of list) {
        const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
        if (Math.abs(d) < 1e-12) continue;
        const s = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d;
        const t = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d;
        const z = a[2] + (b[2] - a[2]) * s + (c[2] - a[2]) * t;
        if (s >= 0 && t >= 0 && s + t <= 1 && z > out) [out, what] = [z, stuff];
      }
      if (what !== 'paint' || out < 0.5) met.push(`${x.toFixed(2)} ${y.toFixed(2)} ${what} ${out.toFixed(2)}`);
    }
    expect(met).toEqual([]);
  });
  it('is painted nowhere so deep in shade that it reads as a hole', () => {
    for (const p of pieces(names)) if (p.stuff === 'paint' && names.slice(0, 3).some(n => parts.get(n)!.includes(p))) for (let k = 0; k < p.at.length; k++) expect(p.shade[k * 4]).toBeGreaterThan(28);
  });
  it('has rear plates of its own colour within as without, whose words lie flat on the sheet', () => {
    const [paint] = pieces([`tail_${id}`]).filter(p => p.stuff === 'paint');
    for (const side of sides) {
      // Everything on the plate's two flat sides, by which way it looks.
      const flat = [...paint.at.keys()].filter(k => paint.at[k][2] * side > 0.49 && Math.abs(paint.normals[k * 4 + 2]) > 115);
      const outer = flat.filter(k => paint.normals[k * 4 + 2] * side > 0 && paint.sheet[k][1] < 0.5);
      expect(flat.filter(k => paint.normals[k * 4 + 2] * side < 0).length).toBeGreaterThan(8);
      expect(outer.length).toBeGreaterThan(8);
      // Along the sheet is a sum of ahead and up, the same all over: folded back at the sheet's edge, it bends the number.
      const [ka, kb, kc] = [outer[0], ...[1, 2].map(n => outer.reduce((far, k) => {
        const from = (q: number): number => (n === 1 ? Math.abs(paint.at[q][0] - paint.at[outer[0]][0]) : Math.abs(paint.at[q][1] - paint.at[outer[0]][1]));
        return from(k) > from(far) ? k : far;
      }))];
      const [a, b, c] = [ka, kb, kc].map(k => ({ x: paint.at[k][0], y: paint.at[k][1], u: paint.sheet[k][0] }));
      const d = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
      const [dx, dy] = [((b.u - a.u) * (c.y - a.y) - (c.u - a.u) * (b.y - a.y)) / d, ((b.x - a.x) * (c.u - a.u) - (c.x - a.x) * (b.u - a.u)) / d];
      for (const k of outer) expect(Math.abs(a.u + dx * (paint.at[k][0] - a.x) + dy * (paint.at[k][1] - a.y) - paint.sheet[k][0])).toBeLessThan(0.004);
    }
  });
  it('says of everything painted which piece it is', () => {
    const of = (n: string, k: number, p: Piece): number => (255 - p.shade[k * 4 + 3]) / PIECE;
    const found = new Set<number>();
    for (const n of names) for (const p of parts.get(n)!) if (p.stuff === 'paint') p.at.forEach(([x, , z], k) => {
      const is = of(n, k, p);
      found.add(is);
      if (n.startsWith('tail_')) expect(is).toBe(2);
      else if (n.startsWith('nose_') && Math.abs(z) > 0.3) expect(is).toBe(1);
      else if (n.startsWith('body') && is) expect(is === 2 ? x < -1.8 : is === 3 ? x > 0.2 && Math.abs(z) > 0.3 : is === 4 && x < 0 && Math.abs(z) < 0.3, `${is} at ${x}`).toBe(true);
    });
    expect([...found].sort()).toEqual([0, 1, 2, 3, 4]);
  });
  it('breathes fire out of its own pipes, touches down with its own foot and has its lever where the hand goes', () => {
    const pipe = pieces([`body_${TEAMS[id].engine}`]).filter(p => p.stuff === 'pipe').flatMap(p => p.at);
    for (const [x, y, z] of PIPES[TEAMS[id].engine]) {
      // The end of a pipe is a ring round the place, and no more than a hand's breadth ahead of it.
      const ring = pipe.filter(q => q[0] < x + 0.05 && Math.hypot(q[1] - y, q[2] - z) < 0.06);
      expect(ring.length).toBeGreaterThan(8);
      for (const way of [[0, 1], [0, -1], [1, 0], [-1, 0]]) expect(Math.max(...ring.map(q => (q[1] - y) * way[0] + (q[2] - z) * way[1]))).toBeGreaterThan(0.02);
      expect(Math.min(...ring.map(q => q[0]))).toBeGreaterThan(x);
    }
    const foot = pieces([`nose_${id}`]).flatMap(p => p.at);
    expect(Math.min(...foot.map(q => q[1]))).toBeCloseTo(FOOT.y, 2);
    for (const [x, y, z] of foot) if (y < FOOT.y + 0.015) expect(x * 0.03 + Math.abs(z) * 0.034).toBeLessThan(FOOT.x * 0.03 + FOOT.z * 0.034 + 0.0005);
    // The wrist is a hand's length behind the knob, and as high.
    const knob = pieces(names).flatMap(p => p.at).filter(q => Math.hypot(q[0] - LEVER.x - 0.085, q[1] - LEVER.y + 0.05, q[2] - LEVER.z) < 0.035);
    expect(knob.length).toBeGreaterThan(20);
  });
});

it('has a rain lamp of each kind on more than one car and none of them on all, and patterns that fit two bytes', () => {
  const kinds = Object.groupBy(TEAM_IDS, id => LENS[id]);
  expect(Object.values(kinds).map(l => l!.length)).toEqual([2, 2, 2, 2]);
  // Those that share one in the shader share one in the model.
  const glass = (id: TeamId): number => parts.get(`body_${id}`)!.filter(p => p.stuff === 'lamp').reduce((n, p) => n + p.at.length, 0);
  for (const same of Object.values(kinds)) expect(new Set(same!.map(glass)).size).toBe(1);
  for (const list of parts.values()) for (const p of list) if (p.stuff !== 'paint') for (const uv of p.sheet) for (const v of uv) expect(Math.abs(v)).toBeLessThan(7.9);
});

describe('the car from behind', () => {
  it('has a diffuser with one dark closed mouth and no comb of fences across it', () => {
    for (const team of TEAM_IDS) for (const far of [false, true]) {
      // Carbon behind the axle and below the gearbox.
      const low = faces(pieces(partsOf(team, far)).filter(p => p.stuff === 'carbon')).filter(f => f.every(q => q[0] < -1.4 && q[1] < 0.3));
      expect(low.filter(f => f.every(q => q[0] < -1.8 && q[1] < 0.06 && Math.abs(q[2]) > 0.17 && Math.abs(q[2]) < 0.47) && f.some(q => q[1] < 0.045)), `${team}: a fence`).toEqual([]);
      // Across the whole of it there is something to meet, from just over the floor to near the tunnels' roof.
      for (const z of [-0.4, -0.25, -0.08, 0.08, 0.25, 0.4]) for (const y of [0.07, 0.13, 0.19]) {
        const shut = low.some(([a, b, c]) => Math.abs(a[0] - b[0]) + Math.abs(a[0] - c[0]) < 0.002 && a[0] < -2 && y >= Math.min(a[1], b[1], c[1]) && y <= Math.max(a[1], b[1], c[1]) && z >= Math.min(a[2], b[2], c[2]) && z <= Math.max(a[2], b[2], c[2]));
        expect(shut, `${team} ${z} ${y}`).toBe(true);
      }
    }
  });
});
