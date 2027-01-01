import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CIRCUITS, type CircuitId } from '../../src/games/grandprix/circuits';
import { DS, buildTrack } from '../../src/games/grandprix/track';
import { seatOf } from '../../src/games/grandprix/gl/cockpit';
import { coloursOf, lacquered, LAMPS, noTube, tubeOf, SHADED } from '../../src/games/grandprix/gl/finish';
import { DESIGNED, lidAt, wrapHelmet } from '../../src/games/grandprix/gl/helmets';
import { fieldOf, lay, LETTER, REACH, type Strip, type Word } from '../../src/games/grandprix/gl/lettering';
import { NATION_IDS } from '../../src/games/grandprix/nations';
import { BODY, coat, CUTS, cutsOf, FACES, FRONT, isSecond, joints, MIRRORS, ON_COVER, ON_NOSE, pieceAt, REAR, schemeOf, SPONSOR } from '../../src/games/grandprix/gl/livery';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { sheetsOf, type Sheet } from '../../src/games/grandprix/gl/wear';
import { DRIVERS, PLAYER, TEAM_IDS, TEAMS } from '../../src/games/grandprix/teams';

/** A field of these cars, a sheet of which is only a name here, what was painted and let go of along the way, and how often the page could draw. */
function shop() {
  const painted: string[] = [];
  const gone: string[] = [];
  const count = { breaths: 0 };
  const sheet = (name: string): Sheet => ({
    name, paint: () => {
      const t = new THREE.Texture();
      t.addEventListener('dispose', () => gone.push(name));
      painted.push(name);
      return t;
    }
  });
  return { painted, gone, count, field: (owner: object, names: string[], ahead = false) => sheetsOf(owner, names.map(sheet), async () => void count.breaths++, ahead) };
}

describe('the paint of a field', () => {
  it('is worn again at the next circuit by whoever is there again', async () => {
    const { painted, gone, field } = shop();
    const card = {};
    const before = await field(card, ['a', 'b', 'c']);
    expect(await field(card, ['c', 'a', 'b'])).toEqual([before[2], before[0], before[1]]);
    expect(painted).toHaveLength(3);
    expect(gone).toEqual([]);
  });
  it('is let go of before another is painted, so that there is never more than one field of it', async () => {
    const { painted, gone, field } = shop();
    const card = {};
    await field(card, ['a', 'b']);
    const next = field(card, ['a', 'c']);
    expect(gone).toEqual(['b']);
    await next;
    expect(painted).toEqual(['a', 'b', 'c']);
  });
  it('is painted ahead for whoever is to change cars, one sheet at a time, while the cars that are out there keep theirs', async () => {
    const { painted, gone, count, field } = shop();
    const card = {};
    await field(card, ['a', 'b', 'c']);
    painted.length = count.breaths = 0;
    const ahead = await field(card, ['a', 'd', 'e'], true);
    expect([painted, gone, count.breaths]).toEqual([['d', 'e'], [], 2]);
    // When the time comes nothing is left to be painted, and those that are not worn any more go.
    expect(await field(card, ['a', 'd', 'e'])).toEqual(ahead);
    expect([painted, gone, count.breaths]).toEqual([['d', 'e'], ['b', 'c'], 2]);
  });
  it('is painted anew for a card that has none of it', async () => {
    const { painted, field } = shop();
    const [first] = await field({}, ['a']);
    expect((await field({}, ['a']))[0]).not.toBe(first);
    expect(painted).toHaveLength(2);
  });
});

describe('the numbers', () => {
  /** What the teams of 1991 to 1993 had on their two cars. */
  const REAL = [[0, 2], [1, 2], [3, 4], [5, 6], [7, 8], [9, 10], [11, 12], [14, 15], [16, 17], [19, 20], [21, 22], [23, 24], [25, 26], [27, 28], [29, 30], [30, 31], [32, 33], [34, 35]].map(String);
  it('are never the two that a real team had, whoever the player drives for and with a champion\'s 1 as well', () => {
    const lead = new Map<string, number>();
    for (const id of TEAM_IDS) {
      const c = newCareer();
      const [first, second] = DRIVERS.slice(TEAM_IDS.indexOf(id) * 2);
      expect(c.seats[first.id], first.name).toBe(id);
      lead.set(id, first.number);
      for (const other of [second.number, PLAYER.number, 1]) expect(REAL).not.toContain(String([first.number, other].sort((a, b) => a - b)));
      expect(first.number).toBeLessThan(second.number);
    }
    const all = [...DRIVERS.map(d => d.number), PLAYER.number, 1];
    expect(new Set(all).size).toBe(all.length);
  });
  it('say which of a team\'s two cars is the second, and exactly one of them is', () => {
    const field = entriesOf(newCareer());
    for (const id of TEAM_IDS) expect(field.filter(e => e.team === id).map(e => isSecond(e, field)).sort(), id).toEqual([false, true]);
    expect(isSecond(field.find(e => e.player)!, field)).toBe(true);
  });
});

const lum = (hex: string): number => {
  const [r, g, b] = new THREE.Color(hex).toArray();
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
/** Whichever ink the shader takes on a colour. */
const inkOn = (ground: string, [dark, pale]: readonly [string, string]): string => {
  const [r, g, b] = new THREE.Color(ground).toArray();
  return 0.3 * r + 0.59 * g + 0.11 * b > 0.27 ? dark : pale;
};

it('has fewer and paler gills painted on a small sheet, where four of them run into one black patch', () => {
  const gills = (size: number): { wide: number; ink: string }[] => {
    const seen: { wide: number; ink: string }[] = [];
    let slanted = false;
    const pen: Record<string, unknown> = {
      fillStyle: '', createLinearGradient: () => ({ addColorStop: () => undefined }), transform: () => void (slanted = true), restore: () => void (slanted = false),
      fillRect: (_x: number, _y: number, w: number) => { if (slanted) seen.push({ wide: Math.abs(w), ink: String(pen.fillStyle) }); }
    };
    joints(new Proxy(pen, { get: (o, k: string) => o[k] ?? (() => undefined) }) as unknown as Parameters<typeof joints>[0], size);
    return seen;
  };
  const cover = (ink: string): number => Number(/([\d.]+)\)$/.exec(ink)![1]);
  const [small, large] = [gills(1024), gills(2048)];
  // On both sides of the car, and none of them less than two dots wide.
  expect([small.length, large.length]).toEqual([4, 8]);
  for (const g of [...small, ...large]) expect(g.wide).toBeGreaterThan(5);
  expect(cover(small[0].ink)).toBeLessThan(cover(large[0].ink) * 0.7);
});

describe('the eight liveries', () => {
  it('have room in the shader, and hand it exactly as many numbers as it has names for', () => {
    for (const id of TEAM_IDS) for (const second of [false, true]) {
      const s = schemeOf(TEAMS[id]);
      expect(cutsOf(s, second).length, id).toBeLessThanOrEqual(CUTS);
      const u = coloursOf(s, second) as Record<string, { value: unknown[] }>;
      for (const name of ['cutOf', 'cutAnd', 'cutInk', 'cutBend']) expect(u[name].value, `${id} ${name}`).toHaveLength(CUTS);
      for (const v of u.cutOf.value as THREE.Vector4[]) expect(v.toArray().every(Number.isFinite)).toBe(true);
    }
  });
  it('share one program: a team is told apart by numbers alone', () => {
    const names = TEAM_IDS.map(id => Object.keys(coloursOf(schemeOf(TEAMS[id]), false)).join());
    expect(new Set(names).size).toBe(1);
  });
  it('light the rim of a wing plate with the side of it wherever the rim is thinner than a dot, or it runs along in dashes', () => {
    for (const lite of [true, false]) {
      const s = { uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: 'void main() {\n#include <map_fragment>\n#include <normal_fragment_maps>\n#include <clearcoat_normal_fragment_maps>\n#include <lights_physical_fragment>\n}' };
      lacquered(s as never, 'paint', { wet: false, lite, tunnel: false }, {});
      const f = s.fragmentShader;
      expect(f).toContain('uniform mat3 normalMatrix;');
      const rim = /rim = max\(smoothstep\(([\d.]+), ([\d.]+), abs\(vN\.z\)\), smoothstep\(([\d.]+), ([\d.]+), min/.exec(f);
      expect(rim, `lite ${lite}`).not.toBeNull();
      expect(rim!.index).toBeLessThan(f.indexOf('#include <lights_physical_fragment>'));
      // The colour and the lacquer over it alike.
      expect(f).toContain('normal = normalize(mix(normal, flat_, rim));');
      expect(f).toContain('clearcoatNormal = normalize(mix(clearcoatNormal, flat_, rim));');
      const step = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      const [near, far] = [Number(rim![3]), Number(rim![4])];
      // Dots on a picture 450 high at 38 degrees: a hero's picture at 2 m keeps its rim, a car 5 m ahead has none left.
      const dot = (m: number): number => (2 * m * Math.tan((19 * Math.PI) / 180)) / 450;
      expect(step(near, far, dot(1.5))).toBe(0);
      expect(step(near, far, dot(5))).toBe(1);
    }
  });
  it('are asked for their shadow at the same places from one dot to the next, or its edge is a stipple that crawls', () => {
    expect(SHADED).toContain('getShadow(');
    expect(SHADED).not.toContain('gl_FragCoord');
    expect(SHADED).toContain('shadowRadius * spread * texelSize');
  });
  it('are each driven from a seat of their own, with thread in the wheel that shows up on black', () => {
    const seats = TEAM_IDS.map(seatOf);
    expect(new Set(seats.map(q => q.boss[2])).size).toBe(3);
    expect(new Set(seats.map(q => q.glass.join())).size).toBe(3);
    // No two teams have the same wheel, display and thread.
    expect(new Set(seats.map(q => [q.boss[2], q.glass[0], q.thread.getHexString()].join())).size).toBe(8);
    for (const { thread } of seats) expect(Math.max(thread.r, thread.g, thread.b)).toBeGreaterThan(0.15);
  });
  it('each have a finish of their own', () => {
    expect(new Set(TEAM_IDS.map(id => JSON.stringify(schemeOf(TEAMS[id]).finish))).size).toBe(8);
  });
  it('carry a colour over the edge of a flank without a step', () => {
    // Up the flank and in over the top of a pod and of the engine's cover, a little at a time: a colour may change where a line crosses, and there only once.
    for (const id of TEAM_IDS) {
      const at = coat(TEAMS[id]);
      for (const x of [-1.2, -0.9, -0.6, -0.2, 0.2]) {
        let changes = 0;
        let last = '';
        for (let k = 0; k <= 400; k++) {
          const a = (k / 400) * (Math.PI / 2);
          const ink = at(x, 0.2 + 0.27 * Math.sin(a), 0.3 + 0.38 * Math.cos(a));
          if (last && ink !== last) changes++;
          last = ink;
        }
        expect(changes, `${id} at ${x}`).toBeLessThanOrEqual(5);
      }
      // The same on either side of the car.
      for (const [x, y, z] of [[1.4, 0.4, 0.1], [-0.5, 0.3, 0.6], [-1.2, 0.7, 0.1]]) expect(at(x, y, z)).toBe(at(x, y, -z));
    }
  });
  it('tell the two cars of a team apart by the collar and the mirrors', () => {
    for (const id of TEAM_IDS) {
      const [a, b] = [coat(TEAMS[id]), coat(TEAMS[id], true)];
      expect(a(-0.4, 0.9, 0.05), id).not.toBe(b(-0.4, 0.9, 0.05));
      expect(a(0.46, 0.63, 0.5), id).not.toBe(b(0.46, 0.63, 0.5));
      expect(a(-0.5, 0.3, 0.65), id).toBe(b(-0.5, 0.3, 0.65));
    }
  });
  it('know a wing from a mirror from the body', () => {
    expect([pieceAt(2.0, 0.2, 0.75), pieceAt(-2.0, 0.9, 0.4), pieceAt(0.46, 0.63, 0.5), pieceAt(1.8, 0.35, 0.05), pieceAt(-0.4, 0.4, 0.6)]).toEqual([FRONT, REAR, MIRRORS, BODY, BODY]);
  });
  it('can be read: on every colour a word stands on, on the back of the wing above all', () => {
    for (const id of TEAM_IDS) {
      const s = schemeOf(TEAMS[id]);
      for (const [what, ground, least] of [['base', s.base, 4], ['front wing', s.front, 4], ['rear wing', s.rear, 4.5], ['back of the flap', s.back, 4.5]] as const) expect(contrast(ground, inkOn(ground, s.inks)), `${id}, ${what}`).toBeGreaterThan(least);
      const at = coat(TEAMS[id]);
      for (const { say, on, x, y } of s.says) if (on === 'side') {
        const ground = at(x, y, x > 0.5 || y > 0.5 ? 0.15 : 0.65);
        expect(contrast(ground, inkOn(ground, s.inks)), `${id}: ${say}`).toBeGreaterThan(3.4);
      }
    }
  });
  it('never have a word or a number half on one colour and half on another', () => {
    // How far a word reaches from its middle; a letter is about three quarters as wide as it is high, and half as wide in the narrow faces.
    const half = (say: string, h: number, most = Infinity): number => Math.min(most, (say.length + (FACES[say]?.mark ? 1.4 : 0)) * h * ((/Condensed/.test(FACES[say]?.font ?? '') ? 0.52 : 0.74) + (FACES[say]?.gap ?? 0))) / 2;
    for (const id of TEAM_IDS) {
      const s = schemeOf(TEAMS[id]);
      const at = coat(TEAMS[id]);
      const words = [...s.says.filter(w => w.on === 'side'), { ...ON_COVER, ...s.number, say: '24' }].map(w => ({ ...w, out: w.y > 0.55 ? 0.12 : w.x > 0.5 ? 0.24 : 0.66 }));
      for (const { say, x, y, h, most, out } of words) {
        const under = new Set([-1, -0.5, 0, 0.5, 1].flatMap(a => [-1, 0, 1].map(b => inkOn(at(x + a * half(say, h, most), y + (b * h) / 2, out), s.inks))));
        expect.soft([...under], `${id}: ${say}`).toHaveLength(1);
        // Beside a pod the tub shows nothing of what is on the strip below 0.39 (`finish.ts`), or the pod's names are read twice; so nothing may lie across that.
        if (x < 0.66 && x > -1.1) expect.soft(Math.abs(y - 0.39), `${id}: ${say} at the pod's shoulder`).toBeGreaterThan(h / 2);
        // Nor lie across the gap between two panels, which would open the word with the lid.
        for (const gap of y > 0.55 ? [-0.44] : [0.72, 0.3, -0.76]) expect.soft(Math.abs(x - gap), `${id}: ${say} over the joint at ${gap}`).toBeGreaterThan(half(say, h, most) - 0.012);
      }
      if (s.roundel) continue;
      const nose = new Set([-1, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1].flatMap(a => [0, 0.5, 1].map(b => inkOn(at(ON_NOSE.x + (a * ON_NOSE.h) / 2, 0.47, (Math.abs(b) * ON_NOSE.most) / 2), s.inks))));
      expect([...nose], `${id}: the number on the nose`).toHaveLength(1);
    }
  });
  it('have two backers, some smaller ones, and a face for each of them', () => {
    for (const id of TEAM_IDS) {
      const said = new Set(schemeOf(TEAMS[id]).says.map(s => s.say));
      for (const name of SPONSOR[TEAMS[id].code]) expect(said, id).toContain(name);
      expect(said.size, id).toBeGreaterThanOrEqual(6);
      for (const name of said) expect(FACES, name).toHaveProperty(name);
    }
    for (const d of [...DRIVERS, PLAYER]) expect(NATION_IDS, d.name).toContain(d.nation);
  });
});

describe('the lettering', () => {
  /** A square of ink in the middle of nothing. */
  const [w, h] = [40, 30];
  const inked = (x: number, y: number): boolean => x >= 10 && x < 30 && y >= 10 && y < 20;
  const far = fieldOf(Float32Array.from({ length: w * h }, (_, i) => Number(inked(i % w, Math.floor(i / w)))), w, h);
  it('knows how far it is from any place to the edge of a letter', () => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let near = Infinity;
      for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) if (inked(u, v) !== inked(x, y)) near = Math.min(near, Math.hypot(u - x, v - y));
      expect(Math.abs(Math.abs(far[y * w + x]) - near), `${x}, ${y}`).toBeLessThanOrEqual(1);
      expect(far[y * w + x] > 0, `${x}, ${y}`).toBe(inked(x, y));
    }
  });
  it('has its edge where the letter ends, at its size in metres, and stays in its strip', () => {
    const size = 256;
    const word: Word = { far, w, h, wide: 20, tall: 10 };
    const on: Strip = { u: m => m * 100 + 128, v: m => 60 - m * 100, ku: 100, kv: 100, rows: [40, 80] };
    const alpha = new Uint8Array(size * size);
    lay(alpha, size, on, word, { x: 0, y: 0, h: 0.2 });
    const inside = (u: number, v: number): boolean => alpha[v * size + u] / 255 > 0.5;
    expect([inside(128, 60), inside(128 - 18, 60), inside(128 - 22, 60), inside(128, 60 - 8), inside(128, 60 - 13)]).toEqual([true, true, false, true, false]);
    expect(alpha[60 * size + 128] / 255).toBeCloseTo(LETTER, 1);
    lay(alpha, size, on, word, { x: 0, y: -0.15, h: 0.2 });
    expect(alpha.subarray(0, 40 * size).some(Boolean)).toBe(false);
    expect(alpha.subarray(80 * size).some(Boolean)).toBe(false);
    expect(REACH).toBeGreaterThanOrEqual(4);
  });
});

describe('the helmets', () => {
  const looks = [...DRIVERS, PLAYER];
  it('are one design each, and no two of them look alike from anywhere', () => {
    for (const d of looks) expect(DESIGNED, d.name).toContain(d.id);
    const seen = looks.map(d => {
      const at = lidAt(d);
      return Array.from({ length: 200 }, (_, k) => at(((k * 7) % 40) / 40 * 2 * Math.PI - Math.PI, -0.5 + ((k * 3) % 19) / 10, 0.02)).flat();
    });
    for (let a = 0; a < seen.length; a++) for (let b = 0; b < a; b++) {
      const apart = seen[a].reduce((n, v, k) => n + Math.abs(v - seen[b][k]), 0) / seen[a].length;
      expect(apart, `${looks[a].name} and ${looks[b].name}`).toBeGreaterThan(0.12);
    }
  });
  it('close at the back, where the sheet meets itself', () => {
    for (const d of looks) {
      const at = lidAt(d);
      for (let up = -0.8; up < 1.5; up += 0.05) {
        const [a, b] = [at(Math.PI - 1e-6, up, 0.02), at(-Math.PI + 1e-6, up, 0.02)];
        expect(Math.max(...a.map((v, k) => Math.abs(v - b[k]))), `${d.name} at ${up.toFixed(2)}`).toBeLessThan(0.05);
      }
    }
  });
  it('have no triangle that is stretched right round the head', () => {
    const g = wrapHelmet(new THREE.IcosahedronGeometry(0.13, 5));
    const [uv, index] = [g.getAttribute('uv'), g.index!];
    let seen = 0;
    for (let k = 0; k < index.count; k += 3) {
      const u = [0, 1, 2].map(q => uv.getX(index.getX(k + q)));
      // Round the very crown a triangle may turn half about.
      if ([0, 1, 2].some(q => uv.getY(index.getX(k + q)) < 0.05 || uv.getY(index.getX(k + q)) > 0.7)) continue;
      seen++;
      expect(Math.max(...u) - Math.min(...u)).toBeLessThan(0.3);
    }
    expect(seen).toBeGreaterThan(200);
  });
});

describe('the lamps of a tunnel in the paint', () => {
  it('hang where they are built, every ten metres from end to end', () => {
    const ids = Object.keys(CIRCUITS) as CircuitId[];
    const id = ids.find(c => CIRCUITS[c].tunnel)!;
    const t = buildTrack(id);
    const tube = noTube();
    tubeOf(t, tube);
    const [from, to] = CIRCUITS[id].tunnel!;
    expect((to - from) / (DS * 5)).toBeLessThanOrEqual(LAMPS);
    tube.value.forEach((v, k) => {
      const i = Math.floor(from / DS) + 2 + k * 5;
      if (i * DS > to - 6) return;
      expect(v.x).toBeCloseTo(t.x[i], 5);
      expect(v.y).toBeCloseTo(t.z[i], 5);
    });
    const first = noTube();
    tubeOf(buildTrack(ids.find(c => !CIRCUITS[c].tunnel)!), first);
    expect(first.value[0].x).toBe(1e6);
  });
});
