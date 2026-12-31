import * as THREE from 'three';
import { describe, it, expect } from 'vitest';
import { BASE, speedProfile } from '../../src/games/grandprix/car';
import { Chunks, type V3 } from '../../src/games/grandprix/gl/build';
import { FAR_OFF, LAID } from '../../src/games/grandprix/gl/materials';
import { BEAM, bendAt, broken, buildPitLane, chevronsOf, edgeLine, facesAt, facingBoard, mouths, ownRail, pointers, ROWS, screened, type PitSite } from '../../src/games/grandprix/gl/pitlane';
import { ARROW, BOX, boxAt, comingBy, fromLine, goresOf, LANE_HALF, laneEdge, laneOf, lanePace, lanePath, LETTERS, MIDDLE, onLane, openAt, outerAt, pitSide, pitWall, sideOf, tyresAt, wordsOn, writtenAt } from '../../src/games/grandprix/pits';
import { buildTrack, CAR_HALF, DS, groundY, locate, wrap, type Place, type Track } from '../../src/games/grandprix/track';
import { SEASON, type CircuitId } from '../../src/games/grandprix/circuits';

/** The garages, which are somebody else's to check. */
const [FROM, TO] = [-84, 50];

/** Every quad that the pit lane is built of, by what it is made of, in metres from the line, from the middle of the road towards the pits, and up from the road. */
function built(t: Track, strip: PitSite['strip'] = () => new THREE.BufferGeometry(), paint: PitSite['paint'] = () => {}, lite = false): Record<string, number[][][]> {
  const out: Record<string, number[][][]> = {};
  const side = pitSide(t);
  const spot: Place = { i: 0, s: 0, d: 0 };
  const kinds = { P: new Chunks(t), signs: new Chunks(t), fence: new Chunks(t), rails: new Chunks(t), slender: new Chunks(t) };
  buildPitLane({
    t, mats: new Proxy({}, { get: () => new THREE.MeshBasicMaterial() }) as never,
    P: i => kinds.P.at(i), signs: kinds.signs, fence: kinds.fence, rails: kinds.rails, slender: kinds.slender,
    add: g => new THREE.Mesh(g), strip, paint, person: () => {},
    heading: i => Math.atan2(t.tz[wrap(i, t.n)], t.tx[wrap(i, t.n)]), from: FROM, to: TO, lite
  } as Parameters<typeof buildPitLane>[0]);
  for (const [kind, chunks] of Object.entries(kinds)) out[kind] = chunks.soups.flatMap((s, k) => {
    const g = s.geometry();
    const p = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    const index = g.index!;
    return Array.from({ length: index.count / 6 }, (_, q) => [0, 1, 2, 5].map(c => {
      const at = index.getX(q * 6 + c);
      const [x, y, z] = [p.getX(at), p.getY(at), p.getZ(at)] as V3;
      let near = k * 64;
      for (let i = k * 64 - 8; i < k * 64 + 72; i++) if (Math.hypot(x - t.x[wrap(i, t.n)], z - t.z[wrap(i, t.n)]) < Math.hypot(x - t.x[wrap(near, t.n)], z - t.z[wrap(near, t.n)])) near = i;
      locate(t, x, z, near, spot);
      return [fromLine(t, spot.s), spot.d * side, y - groundY(t, spot.s, spot.d), uv ? uv.getX(at) : 0, uv ? uv.getY(at) : 0];
    }));
  });
  return out;
}

describe.each(SEASON)('the slip roads at %s', id => {
  const t = buildTrack(id as CircuitId);
  const L = laneOf(t);
  const gore = goresOf(t);

  it('run out of the road and back into it without a step, a kink or a barrier in the way', () => {
    const inner = (u: number): number => lanePath(t, u) - LANE_HALF;
    for (const u of [L.open, L.shut]) {
      expect(laneEdge(t, u)).toBeCloseTo(t.half, 5);
      expect(outerAt(t, u)).toBeCloseTo(pitWall(t, u), 5);
    }
    for (let u = L.open; u <= L.shut; u++) {
      const edge = laneEdge(t, u);
      expect(edge).toBeGreaterThan(t.half - 1e-6);
      for (const f of [laneEdge, lanePath]) {
        expect(Math.abs(f(t, u + 1) - f(t, u))).toBeLessThan(0.3);
        expect(Math.abs(f(t, u + 1) - 2 * f(t, u) + f(t, u - 1))).toBeLessThan(0.03);
      }
      // The barrier outside keeps off the paint, and the wall between stands nowhere that a car may be.
      expect(outerAt(t, u) - edge).toBeGreaterThan(0.75);
      if (!openAt(t, u) && u > gore.in.tip && u < gore.out.tip) expect(inner(u) - pitWall(t, u)).toBeGreaterThan(0.35);
      if (openAt(t, u)) expect(outerAt(t, u)).toBeGreaterThan(t.half + 1);
    }
    // Room for two at the mouth, and for one with something to spare from there on.
    for (const { tip, nose } of [gore.in, gore.out]) {
      expect(laneEdge(t, tip) - t.half).toBeGreaterThan(5.7);
      expect(laneEdge(t, nose) - inner(nose)).toBeGreaterThan(5.7);
    }
  });

  it('tells who is in the pits from who is running wide beside them', () => {
    // Along the circuit's edge and well over it, past the wall's end, a car is on the road; up to there it has not been taken for a visitor.
    for (const wide of [0.8, 1.6]) for (let u = L.off - 40; u < L.on + 20; u++) {
      const d = t.half + wide;
      if (d < pitWall(t, u)) expect(sideOf(t, u, d), `${u}`).not.toBe('pits');
      if (u > gore.in.nose && u < gore.out.nose && d < pitWall(t, u)) expect(sideOf(t, u, d)).toBe('road');
    }
    // Down the middle of the slip road it is in them, from before the wall, and stays so to the lights.
    let since = 0;
    for (let u = L.off; u < L.out; u++) {
      const now = sideOf(t, u, lanePath(t, u));
      if (now === 'pits') since ||= u;
      else if (since) throw new Error(`lost at ${u}`);
    }
    expect(since).toBeLessThan(gore.in.nose - 5);
    // On the way out nothing puts it back on the road before it is there.
    for (let u = L.out; u < L.on; u++) if (lanePath(t, u) > t.half + 0.2) expect(sideOf(t, u, lanePath(t, u))).not.toBe('road');
  });

  it('warns of whoever will be there when a car from the lights is', () => {
    let there = 0;
    for (let u = L.out, v = 28; u < L.on; u++) there += 1 / (v = Math.min(lanePace(t, u), Math.sqrt(v * v + 22)));
    const at = (u: number, v: number, d = 0): boolean => comingBy(t, wrap(u, t.length), d, v);
    for (const v of [40, 60, 80]) {
      expect(at(L.on - (there + 1) * v, v)).toBe(L.on - (there + 1) * v < L.out);
      expect(at(L.on - (there + 4) * v, v)).toBe(false);
      expect(at(L.out + 50, v)).toBe(false);
    }
    expect(at(L.on - (there + 1) * 80, 80, pitSide(t) * (lanePath(t, 0)))).toBe(false);
    expect(at(L.on - (there + 1) * 5, 5)).toBe(false);
  });

  it('lets a car out at a pace that suits those it comes out among', () => {
    let v = 28;
    for (let u = L.out; u < L.on; u++) v = Math.min(lanePace(t, u), Math.sqrt(v * v + 22));
    expect(v / speedProfile(t, BASE)[Math.floor(wrap(L.on, t.length) / DS)]).toBeGreaterThan(0.7);
  });

  it('paints a line to stay behind only where the way out keeps behind it, and no kerb between the roads', () => {
    const line = edgeLine(t);
    for (let u = Math.ceil(L.open / DS) * DS; u < L.shut; u += DS) {
      const solid = line(u / DS);
      if (u > L.out && u < gore.out.free - DS) expect(solid).toBe(true);
      if (u > L.out && solid && u < gore.out.free) expect(lanePath(t, u) - CAR_HALF, `${u}`).toBeGreaterThan(t.half + 0.1);
      if (u > gore.out.free + DS && broken(t, u) > 0.1) expect(solid).toBe(false);
      const kerb = (pitSide(t) < 0 ? t.kerbL : t.kerbR)[wrap(Math.round(u / DS), t.n)];
      if ((u > gore.in.tip - 20 && u < gore.in.nose) || (u > gore.out.nose && u < gore.out.tip + 20)) expect(kerb).toBe(0);
      // Nor is there any where the road is to be crossed.
      if (laneEdge(t, u) > t.half + 0.5 && broken(t, u) > 0.5) expect(kerb).toBe(0);
    }
  });

  it('leaves no gap between its barrier and the circuit\'s own, nor two of them side by side', () => {
    const [a, b] = mouths(t);
    const theirs = ownRail(t);
    expect(wrap(a / DS, t.n) % 2).toBe(0);
    expect(wrap(b / DS, t.n) % 2).toBe(0);
    for (const u of [a, b]) expect(Math.abs(outerAt(t, u) - pitWall(t, u))).toBeLessThan(0.05);
    expect(theirs(a / DS - 2)).toBe(false);
    expect(theirs(a / DS)).toBe(true);
    expect(theirs(b / DS - 2)).toBe(true);
    expect(theirs(b / DS)).toBe(false);
    for (let u = a; u < gore.in.nose - 4; u += 4) expect(theirs(u / DS)).toBe(true);
  });

  it('keeps every board, post, rail and cone off the road and out of the lane', () => {
    const all = built(t);
    const tyres = tyresAt(t);
    const [a, b] = mouths(t);
    let [boards, rails, masts] = [0, 0, 0];
    for (const [kind, quads] of Object.entries(all)) for (const q of quads) {
      const u = q.reduce((sum, p) => sum + p[0], 0) / 4;
      if (u < L.off - 90 || u > L.shut || (u > -118 && u < 106)) continue;
      const [lo, hi] = [Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[1]))];
      const foot = Math.min(...q.map(p => p[2]));
      if (kind === 'signs') boards++;
      if (foot > 2.75 || Math.max(...q.map(p => p[2])) < 0.1) continue;
      const say = `${kind} at ${u.toFixed(1)}, ${lo.toFixed(2)} to ${hi.toFixed(2)}, ${foot.toFixed(2)} up`;
      // Nothing over the circuit, or in the slip road's own width and half a metre more.
      if (hi > -t.half) expect(lo, say).toBeGreaterThan(t.half);
      if (u < a || u > b) continue;
      const [from, to] = [Math.max(t.half, lanePath(t, u) - LANE_HALF), laneEdge(t, u)];
      if (hi > from && lo < to) expect.fail(say);
      if (lo < to) {
        const cone = hi - lo < 0.5 && !(u > gore.in.nose - 4 && u < gore.out.nose + 4);
        if (!cone) expect(from - hi, say).toBeGreaterThan(0.15);
        if (Math.abs(u - tyres.from) < 0.1 && kind === 'signs') masts++;
        continue;
      }
      if (kind === 'rails' && lo - outerAt(t, u) < 0.12) rails++;
    }
    expect(boards).toBeGreaterThan(8);
    expect(rails).toBeGreaterThan(60);
    expect(masts).toBe(1);
  });

  it('shows a driver who is looking for it a board at the way in, whichever way the last corner turns', () => {
    const [u0, side] = [L.off - 60, pitSide(t)];
    const i = wrap(Math.round(u0 / DS), t.n);
    const signs = built(t).signs.filter(q => q.every(p => p[0] > L.off - 80 && p[0] < L.off + 62) && Math.max(...q.map(p => p[2])) > 2.9);
    const seen = signs.map(q => {
      const [u, d] = [0, 1].map(k => q.reduce((sum, p) => sum + p[k], 0) / 4);
      const j = wrap(Math.round(u / DS), t.n);
      const [x, z] = [t.x[j] - t.tz[j] * side * d - t.x[i], t.z[j] + t.tx[j] * side * d - t.z[i]];
      return { turn: Math.abs(Math.atan2(z * t.tx[i] - x * t.tz[i], x * t.tx[i] + z * t.tz[i]) * 57.3), far: Math.hypot(x, z) };
    });
    // The seat takes in some 45 degrees either side; half of that again is the corner of an eye.
    const need = id === 'magnycours' ? 46 : 41;
    expect(seen.some(b => b.turn < need && b.far > 15 && b.far < 110)).toBe(true);
    const over = facingBoard(t);
    if (over !== null) expect(signs.some(q => q.every(p => p[1] < -t.half))).toBe(true);
  });

  it('leaves a box to the car and its crew, with what lies about kept to the garage side between two of them', () => {
    let [about, names] = [0, 0];
    const ranks = [1, 2, 3, 4, 5, 6, 7, 8];
    for (const [kind, quads] of Object.entries(built(t))) for (const q of quads) {
      const u = q.reduce((sum, p) => sum + p[0], 0) / 4;
      if (u < -112 || u > 96) continue;
      const x = ranks.map(r => u - boxAt(r)).reduce((a, b) => (Math.abs(a) < Math.abs(b) ? a : b));
      const [foot, top] = [Math.min(...q.map(p => p[2])), Math.max(...q.map(p => p[2]))];
      const o = q.map(p => p[1] - pitWall(t, u));
      const [lo, hi] = [Math.min(...o), Math.max(...o)];
      const say = `${kind} at ${x.toFixed(2)} from a box, ${lo.toFixed(2)} to ${hi.toFixed(2)} beyond the wall, ${foot.toFixed(2)} up`;
      if (kind === 'signs' && foot > 3 && lo > BOX - 2 && hi < BOX + 2) names++;
      // Beside the lane's own wall stand the teams' desks.
      if (top < 0.1 || hi < MIDDLE - LANE_HALF + 0.25) continue;
      // Whatever hangs over the lane or a box hangs clear of a head.
      if (foot > 2.35) continue;
      expect(lo, say).toBeGreaterThan(Math.abs(x) < 6.6 ? BOX + 2 : BOX + 1.3);
      if (Math.abs(x) > 8 && hi < BOX + 3.65) about++;
    }
    expect(names).toBe(16);
    expect(about).toBeGreaterThan(400);
  });

  it('tells the painter of the ground where it is, and lays none of it over any other', () => {
    /** What there is at each sample, from the wall outwards, as it is drawn; and what the sheet is painted from. */
    const drawn = new Map<number, [number, number][]>();
    const painted: number[][] = [];
    const made = new Map<THREE.BufferGeometry, { from: number; to: number; cols: number; at: Parameters<PitSite['strip']>[3]; splits: number[] }>();
    built(t, (from, to, cols, at, o) => {
      const g = new THREE.BufferGeometry();
      made.set(g, { from, to, cols, at, splits: [o?.split ?? []].flat() });
      return g;
    }, parts => {
      for (const g of parts) {
        const { from, to, cols, at } = made.get(g)!;
        painted.push([from * DS, to * DS, ...[0, cols - 1].map(k => at(from + 5, k).pool![1])]);
        made.delete(g);
      }
    });
    for (const { from, to, cols, at, splits } of made.values()) for (let i = from; i <= to; i++) {
      const row = Array.from({ length: cols }, (_, k) => at(i, k));
      if ((row[0].pool?.[0] ?? 0) >= 0) continue;
      const j = wrap(i, t.n);
      for (const { p, pool, road } of row) {
        const d = ((p[2] - t.z[j]) * t.tx[j] - (p[0] - t.x[j]) * t.tz[j]) * pitSide(t);
        expect(pool![1]).toBeCloseTo(d - pitWall(t, i * DS), 3);
        expect(road![0] - FAR_OFF).toBe(i * DS);
      }
      // One row of two strips that meet there is in both.
      if (i === to) continue;
      for (const [q, e] of [0, ...splits].map((c, n, all) => [c, (all[n + 1] ?? cols) - 1])) {
        const [m, n] = [row[q].pool![1], row[e].pool![1]].sort((x, y) => x - y);
        if (n - m > 0.35) drawn.set(i, [...(drawn.get(i) ?? []), [m, n]]);
      }
    }
    expect(drawn.size).toBe(Math.floor(L.shut / DS) - Math.ceil(L.open / DS));
    for (const [i, parts] of drawn) {
      const u = i * DS;
      parts.sort((x, y) => x[0] - y[0]);
      parts.slice(1).forEach(([m, n], k) => {
        // Short of the wall's line there is the circuit's own verge between them.
        if (parts[k][1] > LAID.near) expect(m - parts[k][1], `${u}`).toBeLessThan(0.02);
        expect(Math.min(n, parts[k][1]) - m, `${u}`).toBeLessThan(0.32);
      });
      expect(parts[parts.length - 1][1]).toBeCloseTo(outerAt(t, u) - pitWall(t, u) + 1.1, 1);
      if (u > LAID.from && u < LAID.to) expect(parts).toHaveLength(1);
    }
    // The sheet is as long and as wide as what reads it.
    expect(painted).toHaveLength(2);
    for (const p of painted) expect(p.slice(0, 2)).toEqual([LAID.from, LAID.to]);
    expect(painted[0].slice(2)).toEqual([LAID.near, LAID.far]);
    expect(outerAt(t, 0) - pitWall(t, 0) + 0.6).toBeLessThan(LAID.far);
  });

  it('hangs no board on the circuit\'s rail near a sign of the limit, nor with a bare back beside the lane', () => {
    const limit = built(t).signs.filter(q => q.every(p => p[2] > 1.2 && p[2] < 3) && Math.abs(q[0][0] - q[1][0]) < 0.3 && q[0][0] < L.in + 2 && q[0][0] > L.in - 6);
    expect(limit.length).toBeGreaterThan(0);
    for (const long of [8, 12, 16, 24]) for (let u = L.off - 160; u < L.out; u += 1) {
      const faces = facesAt(t, u, long);
      if (faces) for (const q of limit) expect(Math.max(u - q[0][0], q[0][0] - (u + long)), `${u} to ${u + long}`).toBeGreaterThan(12);
      // Seen from the slip road: behind the wall between them, and before the ground is the lane's own.
      if (faces === 1) expect(u + long <= gore.in.tip || u > L.in).toBe(true);
    }
  });

  it('holds the lights of the way out over the lane, clear of a car', () => {
    // Its bars among them, which are too thin to throw a shadow.
    const { P: solid, slender } = built(t);
    const P = [...solid, ...slender];
    const w = L.out + 10;
    const over = P.filter(q => q.every(p => p[2] > BEAM - 0.3) && q.every(p => Math.abs(p[0] - w) < 4));
    expect(over.length).toBeGreaterThan(10);
    const across = over.flatMap(q => q.map(p => p[1]));
    expect(Math.min(...across)).toBeLessThan(laneEdge(t, w) - 2 * LANE_HALF);
    expect(Math.max(...across)).toBeGreaterThan(laneEdge(t, w));
    // Nothing of it down where a car is.
    const low = P.filter(q => q.some(p => Math.abs(p[0] - w) < 2.6 && p[1] > laneEdge(t, w) - 2 * LANE_HALF + 0.1 && p[1] < laneEdge(t, w)) && q.some(p => p[2] > 0.2 && p[2] < 3.9));
    expect(low).toHaveLength(0);
  });

  it('has nothing on the wall for a phone that is thinner than its picture can hold', () => {
    const strips = (P: number[][][]): number => P.filter(q => {
      const u = q.map(p => p[0]);
      return Math.max(...u) - Math.min(...u) < 0.5 && q.every(p => p[0] > L.in + 8 && p[0] < L.out - 10 && Math.abs(p[1] - pitWall(t, p[0]) - 0.39) < 0.03);
    }).length;
    expect(strips(built(t).P)).toBeGreaterThan(20);
    // Of a post's five sides, those seen edge on are thin whatever its girth.
    const { P, slender } = built(t, undefined, undefined, true);
    const girth = slender.map(q => Math.hypot(Math.max(...q.map(p => p[0])) - Math.min(...q.map(p => p[0])), Math.max(...q.map(p => p[1])) - Math.min(...q.map(p => p[1]))));
    expect(Math.min(...girth)).toBeGreaterThan(0.055);
    expect(strips(P)).toBe(0);
  });

  it('throws no shadow with its paint, which a low sun would lay on the paint itself as a weave that crawls', () => {
    const { P, slender } = built(t);
    const flat = (quads: number[][][]): number => quads.filter(q => q[0][0] < FROM && q.every(p => p[2] > 0.03 && p[2] < 0.1)).length;
    expect(flat(slender)).toBeGreaterThan(20);
    // A foot or two of what stands there, and no paint.
    expect(flat(P)).toBeLessThan(12);
    // Nor do the thin bars over the lane, whose shadow would be a row of dots across it.
    const bars = (quads: number[][][]): number => quads.filter(q => q.every(p => p[2] > 3.8) && Math.max(...q.map(p => p[1])) - Math.min(...q.map(p => p[1])) > 3 && Math.max(...q.map(p => p[2])) - Math.min(...q.map(p => p[2])) < 0.15).length;
    expect(bars(slender)).toBeGreaterThan(0);
  });

  it('draws the barrier outside where a car would hit it', () => {
    const [a, b] = mouths(t);
    // The foremost face of the rail, whose quads run along it, at every metre.
    const face = built(t).rails;
    for (let u = a + 1; u < b - 1; u++) {
      if (u > -121 && u < 109) continue;
      let least = Infinity;
      for (const q of face) {
        const [p, r] = [q.reduce((m, e) => (e[0] < m[0] ? e : m)), q.reduce((m, e) => (e[0] > m[0] ? e : m))];
        if (p[0] > u || r[0] < u) continue;
        const d = p[1] + ((r[1] - p[1]) * (u - p[0])) / (r[0] - p[0]);
        if (d > laneEdge(t, u)) least = Math.min(least, d);
      }
      expect(Math.abs(least - outerAt(t, u)), `${u}`).toBeLessThan(0.2);
    }
  });

  it('has its lettering on its own tarmac and apart', () => {
    const { arrows, pit, limit } = wordsOn(t);
    const words = [...arrows.map(u => [u, u + ARROW]), [pit, pit + LETTERS], [limit, limit + LETTERS]].sort((a, b) => a[0] - b[0]);
    words.forEach(([from, to], k) => {
      if (k) expect(from - words[k - 1][1]).toBeGreaterThan(2);
      for (let u = from; u <= to; u += 0.25) {
        expect(onLane(t, u, lanePath(t, u))).toBe(true);
        expect(writtenAt(t, u)).toBe(true);
      }
    });
    expect(words[words.length - 1][1]).toBeLessThan(L.in);
  });
});

describe('the board that points the way in', () => {
  it.each(SEASON)('has no net and no post hung across it at %s', id => {
    const t = buildTrack(id as CircuitId);
    for (const u of pointers(t)) for (let back = 90; back >= 0; back -= 2) expect(screened(t, (u - back + t.length) % t.length), `${u} ${back}`).toBe(true);
    // And everywhere else there is one.
    let bare = 0;
    for (let i = 0; i < t.n; i++) if (screened(t, i * DS)) bare += DS;
    expect(bare).toBeLessThan(175);
  });
});

describe('the chevrons of the way in', () => {
  const places = SEASON.map(id => ({ id, t: buildTrack(id as CircuitId) })).map(({ id, t }) => ({ id, t, marks: chevronsOf(t) }));
  it('stand on the outside of whatever bend they mark', () => {
    for (const { id, t, marks } of places) for (const { u, far } of marks) {
      if (far) expect(bendAt(t, u), `${id} ${u}`).toBeLessThan(0);
      else expect(bendAt(t, u), `${id} ${u}`).toBeGreaterThan(0.01);
    }
  });
  it('point round the bend and not out of it', () => {
    // As it is painted, an arrow points along the picture; what counts is where that goes once it hangs by the road.
    for (const { id, t, marks } of places) {
      const { signs } = built(t);
      for (const { u } of marks) {
        const boards = signs.filter(q => q.every(p => Math.abs(p[0] - u) < 0.8 && p[2] > 0.8 && p[2] < 2.7 && p[3] > 0.75 && p[4] > 4 / ROWS && p[4] < 5 / ROWS));
        expect(boards.length, `${id} ${u}`).toBeGreaterThan(0);
        for (const q of boards) {
          const [head, tail] = [...q].sort((a, b) => b[3] - a[3]).filter((_, k) => k === 0 || k === 3);
          expect(Math.sign(head[1] - tail[1]), `${id} ${u}`).toBe(Math.sign(bendAt(t, u)));
        }
      }
    }
  });
  it('warn of every bend sharp enough to be braked for once the wall has begun', () => {
    for (const { id, t, marks } of places) {
      const { nose } = goresOf(t).in;
      for (let u = Math.ceil(nose) + 14; u < Math.min(laneOf(t).in, -134) - 20; u++) if (Math.abs(bendAt(t, u)) > 0.0125) expect(marks.some(m => Math.abs(m.u - u) < 9 && m.far === bendAt(t, u) < 0), `${id} ${u}`).toBe(true);
    }
    expect(places.find(p => p.id === 'montmelo')!.marks.filter(m => !m.far).length).toBeGreaterThan(3);
    // It is the exception: most ways in are straight by then.
    expect(places.filter(p => p.marks.some(m => !m.far)).length).toBeLessThan(4);
  });
  it('are clear of the lane and of the circuit', () => {
    for (const { id, t, marks } of places) {
      const { signs } = built(t);
      for (const { u, far } of marks) {
        const board = signs.filter(q => q.every(p => Math.abs(p[0] - u) < 0.8 && p[2] > 0.8 && p[2] < 2.7 && (far ? p[1] > laneEdge(t, u) : p[1] < lanePath(t, u) - LANE_HALF)) && Math.max(...q.map(p => p[1])) - Math.min(...q.map(p => p[1])) < 1.3);
        expect(board.length, `${id} ${u}`).toBeGreaterThan(0);
        const across = board.flatMap(q => q.map(p => p[1]));
        if (far) expect(Math.min(...across), `${id} ${u}`).toBeGreaterThan(laneEdge(t, u) + 0.7);
        else {
          expect(Math.max(...across), `${id} ${u}`).toBeLessThan(lanePath(t, u) - LANE_HALF - 0.5);
          expect(Math.min(...across), `${id} ${u}`).toBeGreaterThan(t.half + 0.3);
        }
      }
    }
  });
});
