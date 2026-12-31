import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CHUNK, Chunks, joined } from '../../src/games/grandprix/gl/build';
import { createFx, rubberAt, type Fx } from '../../src/games/grandprix/gl/fx';
import type { SkyRig } from '../../src/games/grandprix/gl/sky';
import { boxAt, laneOf, pitSide } from '../../src/games/grandprix/pits';
import { createSession, putOnTrack, type Racer, type Session } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { TEAMS } from '../../src/games/grandprix/teams';
import { buildTrack } from '../../src/games/grandprix/track';
import { seededRng } from '../../src/games/engine/math';
import materials from '../../src/games/grandprix/gl/materials.ts?raw';
import post from '../../src/games/grandprix/gl/post.ts?raw';
import skies from '../../src/games/grandprix/gl/sky.ts?raw';
import stage from '../../src/games/grandprix/gl/stage.ts?raw';
import trees from '../../src/games/grandprix/gl/trees.ts?raw';
import world from '../../src/games/grandprix/gl/world.ts?raw';

describe('the wire mesh on the pit wall', () => {
  // The shader's own two lines, read as they are written.
  const line = (name: string): string => new RegExp(`float ${name}\\(([^)]*)\\) \\{ (return [^}]*;) \\}`).exec(materials)!.slice(1).map((s, k) => (k ? s : s.replace(/float /g, ''))).join('|');
  const [laidArgs, laidBody] = line('laid').split('|');
  const [wireArgs, wireBody] = line('wire').split('|');
  const wire = new Function('x', 'f', `const floor = Math.floor, min = Math.min, fract = q => q - Math.floor(q);
    const laid = (${laidArgs}) => { ${laidBody} }; const wire = (${wireArgs}) => { ${wireBody} }; return wire(x, f);`) as (x: number, f: number) => number;
  const range = (f: number): [number, number] => {
    const seen = Array.from({ length: 400 }, (_, k) => wire(k * 0.0137, f));
    return [Math.min(...seen), Math.max(...seen)];
  };

  it('shows its diamonds to whoever stands beside it, and an even veil to whoever drives by at the limit', () => {
    const [clear, wired] = range(0.05);
    expect(clear).toBe(0);
    expect(wired).toBeCloseTo(1, 5);
    // 28 metres a second in sixty frames, eight wires to a metre.
    const [lo, hi] = range((28 / 60) * 8);
    expect(hi - lo).toBeLessThan(0.07);
    expect((lo + hi) / 2).toBeGreaterThan(0.12);
  });

  it('is asked for by how far the camera has come as well as by the size of a pixel', () => {
    const from = materials.indexOf("name: 'fence'");
    const shader = materials.slice(from, materials.indexOf('// One card of blades', from));
    expect(shader).toMatch(/slip = went - /);
    expect(shader).toMatch(/over = fwidth\(pattern\) \* [\d.]+ \+ gone/);
    // Nothing of it is a picture, or it would shimmer again.
    expect(shader).not.toMatch(/texture2D|vMapUv/);
  });
});

describe('longer pieces of circuit for a phone', () => {
  const strip = (at: number): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 1].map((v, k) => (k % 3 ? v : v + at)), 3));
    g.setIndex([0, 1, 2, 2, 1, 3, 0, 1, 3]);
    g.userData.far = [6, 3];
    return g;
  };

  it('are the same triangles, near ones first and then the far', () => {
    const g = joined([strip(0), strip(10), strip(20)]);
    expect(g.userData.far).toEqual([18, 9]);
    expect(g.drawRange).toEqual({ start: 0, count: 18 });
    const xs = (from: number, count: number): number[] => Array.from({ length: count }, (_, k) => g.getAttribute('position').getX(g.index!.getX(from + k)));
    expect(xs(0, 18).map(x => Math.floor(x / 10))).toEqual([0, 1, 2].flatMap(k => Array(6).fill(k)));
    expect(xs(18, 9).map(x => Math.floor(x / 10))).toEqual([0, 1, 2].flatMap(k => Array(3).fill(k)));
  });

  it('come to half as many draws', () => {
    const t = buildTrack('monza');
    const count = (long?: number): number => {
      const c = new Chunks(t, long);
      for (let i = 0; i < t.n; i++) c.at(i);
      return c.soups.length;
    };
    expect(count(CHUNK * 2)).toBe(Math.ceil(count() / 2));
  });
});

describe('what a stop throws up', () => {
  const real = Math.random;
  beforeAll(() => {
    // Only the pictures of the marks are painted, and nobody looks at them here.
    const pen = { createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, beginPath() {}, lineTo() {}, fill() {}, fillStyle: '' };
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) });
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    Math.random = real;
  });

  const sky = (): SkyRig => ({ horizon: new THREE.Color(0.6, 0.6, 0.6), sunColor: new THREE.Color(1, 0.9, 0.8), sun: new THREE.Vector3(0.4, 0.5, 0.7).normalize(), mood: { power: 4, exposure: 1 } }) as unknown as SkyRig;
  const scene = (wet: boolean): { s: Session; me: Racer; fx: Fx; camera: THREE.PerspectiveCamera } => {
    Math.random = seededRng(7);
    const t = buildTrack('montmelo', wet);
    const s = createSession(t, { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 5, toll: 'damage' } as Parameters<typeof createSession>[1]);
    const me = s.cars[s.player];
    const u = boxAt(TEAMS[me.entry.team].rank);
    putOnTrack(t, me, u + t.length, pitSide(t) * 12);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(me.x - 8, me.y + 2, me.z);
    return { s, me, fx: createFx(t, sky(), 1.3), camera };
  };
  /** Everything in the air now: how large, and how high over the ground. */
  const air = (fx: Fx, y: number): { size: number; up: number; kind: number }[] => {
    const g = (fx.group.children[0] as THREE.Mesh).geometry;
    const [p, v] = [g.getAttribute('aPos').array, g.getAttribute('aVel').array];
    return Array.from({ length: p.length / 4 }, (_, k) => ({ size: p[k * 4 + 3], up: p[k * 4 + 1] - y, kind: v[k * 4 + 3] })).filter(q => q.size > 0);
  };
  const cover = (fx: Fx, y: number): number => air(fx, y).reduce((sum, q) => sum + q.size ** 2, 0);

  /** The first six tenths after the board: wheels spinning, off the marks. */
  const away = (wet: boolean, start: Racer['start']): number => {
    const { s, me, fx, camera } = scene(wet);
    me.pit = { phase: 'out', left: 0, total: 4.4, jobs: [], off: 0, late: 0, held: false } as unknown as Racer['pit'];
    Object.assign(me, { start, throttle: 1, spin: 0.8, slide: 0 });
    for (let k = 0; k < 36; k++) {
      me.vx = k * 0.24;
      fx.update([me], 0, 1 / 60, camera, false);
    }
    expect(s.cars[s.player]).toBe(me);
    return cover(fx, me.y);
  };

  it.each([['dry', false], ['wet', true]] as const)('leaves something behind a getaway in the %s, and more of it the wilder it was', (_, wet) => {
    const [slow, perfect, wild] = (['slow', 'perfect', 'wild'] as const).map(g => away(wet, g));
    expect(slow).toBeGreaterThan(1);
    expect(perfect).toBeGreaterThan(slow * 1.15);
    expect(wild).toBeGreaterThan(perfect * 1.2);
  });

  it.each([['dust', false], ['drops', true]] as const)('shows the car land, in %s', (_, wet) => {
    const { me, fx, camera } = scene(wet);
    const total = 4.4;
    me.pit = { phase: 'stop', left: total, total, jobs: ['tyres'], off: 0, late: 0, held: false } as unknown as Racer['pit'];
    Object.assign(me, { vx: 0, throttle: 0 });
    let most = 0;
    let drops = 0;
    for (; me.pit!.left > 0.1; me.pit!.left -= 1 / 60) {
      fx.update([me], 0, 1 / 60, camera, false);
      most = Math.max(most, cover(fx, me.y));
      drops = Math.max(drops, air(fx, me.y).filter(q => q.kind === 2 && q.up > 0.12).length);
    }
    // About two square metres of it round the wheels, or it is lost among sixteen people.
    expect(most).toBeGreaterThan(2);
    expect(wet ? drops : 9 - drops).toBeGreaterThan(8);
    // And gone again before the board goes up.
    expect(cover(fx, me.y)).toBeLessThan(0.05);
  });

  it('raises no dust on the slip roads, where being wide of the circuit is how one drives', () => {
    const { me, fx, camera, s } = scene(false);
    const L = laneOf(s.track);
    const raised = (u: number): number => {
      fx.clear();
      putOnTrack(s.track, me, u + s.track.length, pitSide(s.track) * (s.track.half - 0.4));
      me.pit = null;
      me.vx = 50;
      camera.position.set(me.x - 8, me.y + 2, me.z);
      for (let k = 0; k < 30; k++) fx.update([me], 0, 1 / 60, camera, false);
      return air(fx, me.y).length;
    };
    expect(raised(L.on - 30)).toBe(0);
    expect(raised(L.on + 400)).toBeGreaterThan(3);
  });

  it.each([['dry', false], ['wet', true]] as const)('makes the three getaways different to look at in the %s, and not only more or less of one', (_, wet) => {
    const by = (start: Racer['start']): { high: number; many: number } => {
      const { me, fx, camera } = scene(wet);
      me.pit = { phase: 'out', left: 0, total: 4.4, jobs: [], off: 0, late: 0, held: false } as unknown as Racer['pit'];
      Object.assign(me, { start, throttle: 1, spin: 0.8, slide: 0 });
      for (let k = 0; k < 50; k++) {
        me.vx = k * 0.24;
        fx.update([me], 0, 1 / 60, camera, false);
      }
      const all = air(fx, me.y);
      // How high the thick of it hangs.
      return { many: all.length, high: all.reduce((sum, q) => sum + q.up * q.size ** 2, 0) / all.reduce((sum, q) => sum + q.size ** 2, 1e-6) };
    };
    const [slow, perfect, wild] = [by('slow'), by('perfect'), by('wild')];
    expect(slow.many).toBeLessThan(perfect.many * 0.4);
    // Thrown back low along the ground, against a cloud that climbs.
    expect(wild.high).toBeGreaterThan(perfect.high * 1.8);
  });

  describe('the arrows into the pits', () => {
    /** The corners of all of them as they lie on the road, whichever place in the lists each has. */
    const laid = (fx: Fx): string[] => {
      const mesh = fx.group.children.find(o => (o as THREE.Mesh).geometry?.getAttribute('uv')?.count > 100 && o.renderOrder === 2 && o.visible) as THREE.Mesh;
      const { array } = mesh.geometry.getAttribute('position');
      return Array.from({ length: array.length / 12 }, (_, k) => Array.from(array.slice(k * 12, k * 12 + 12), v => v.toFixed(3)).join()).sort();
    };
    const drive = (us: number[], boxing: boolean, seated = false): string[] => {
      const { me, fx, camera, s } = scene(false);
      Object.assign(me, { pit: null, boxing, vx: 40 });
      for (const u of us) {
        putOnTrack(s.track, me, u + s.track.length, 0);
        fx.update([me], 0, 1 / 60, camera, true, seated);
      }
      return laid(fx);
    };

    it.each([['up to the crew', [-260, -258, -249, -248.9, -230, -120, -60], true], ['over the start of the lap', [-9, -5, -2, 0.5, 3, 9, 30], false], ['when the player goes back a little', [-200, -190, -193, -170], true]] as const)('are where they would be if all were laid afresh, %s', (_, us, boxing) => {
      const fresh = drive([us[us.length - 1]], boxing);
      expect(new Set(fresh).size).toBeGreaterThan(20);
      expect(drive([...us], boxing)).toEqual(fresh);
    });

    it('are square, even where the lane crosses over to the box', () => {
      const mine = createSession(buildTrack('montmelo'), { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 5 } as Parameters<typeof createSession>[1]);
      for (const q of drive([boxAt(TEAMS[mine.cars[mine.player].entry.team].rank) - 45], true)) {
        const p = q.split(',').map(Number);
        const [w, l] = [[p[3] - p[0], p[5] - p[2]], [p[6] - p[3], p[8] - p[5]]];
        const size = Math.hypot(...w) * Math.hypot(...l);
        if (size > 0.1) expect(Math.abs(w[0] * l[0] + w[1] * l[1]) / size).toBeLessThan(0.06);
      }
    });

    it('can be read as arrows from the seat', () => {
      const long = (seated: boolean): number[] => drive([-200], true, seated).map(q => q.split(',').map(Number)).map(p => Math.hypot(p[6] - p[3], p[8] - p[5]));
      expect(Math.max(...long(false))).toBeGreaterThan(2.8);
      expect(Math.max(...long(true))).toBeGreaterThan(7);
      // And with road between them, or they run into one line.
      expect(long(true).filter(v => v > 6).length).toBeLessThan(long(false).filter(v => v > 2.5).length / 2);
    });
  });

  it('leaves the marks of the getaway it was', () => {
    const long = (start: Racer['start']): number => Array.from({ length: 160 }, (_, k) => rubberAt(start, k / 10)).filter(v => v > 0.3).length / 10;
    expect(long('slow')).toBe(0);
    expect(long('perfect')).toBeGreaterThan(5);
    expect(long('perfect')).toBeLessThan(8);
    expect(long('wild')).toBeGreaterThan(long('perfect') * 1.4);
    expect(rubberAt('wild', 5.8)).toBe(0);
    expect(rubberAt('perfect', -1)).toBe(0);
  });
});

describe("the trees' photographs", () => {
  // Read from the source, since there is no graphics card here: 36 MB of a phone's memory hang on it.
  it('are packed, the loose ones let go of, and nothing is shown before', () => {
    const packed = trees.slice(trees.indexOf('const packed = async'), trees.indexOf('const laid = '));
    expect(packed).toMatch(/await squashShot\(renderer, atlas, /);
    expect(packed.indexOf('[shots.value, shotsN.value] = small')).toBeGreaterThan(0);
    expect(packed.indexOf('atlas.dispose()')).toBeGreaterThan(packed.indexOf('[shots.value, shotsN.value] = small'));
    expect(trees).toMatch(/const laid = packed\(\)/);
    expect(world).toMatch(/laid: Promise\.all\(\[mats\.laid\(\), grove\.laid\]\)/);
    expect(stage).toMatch(/await stage\.world\.laid;/);
  });
});

describe('a picture that holds still', () => {
  const last = post.slice(post.indexOf('const FINAL'), post.indexOf('/** How many can be on the lens at once'));

  it('has its edges eased in the last pass, wherever they are not smeared already', () => {
    expect(last).toMatch(/if \(l > 1\.2\) \{[\s\S]*\} else if \(abs\(here\.a - 0\.01\) > 0\.004\) col = eased\(uv, col\);/);
  });

  it('has no grain that is new in every frame', () => {
    // The hot air over an engine that stands is all that knows the time, and moves the picture in slow waves instead of dotting it.
    const heat = [...last.matchAll(/#ifdef HEAT\n([\s\S]*?)#endif/g)].map(m => m[1]);
    expect(heat).toHaveLength(2);
    expect(heat[1]).not.toMatch(/stir|fract|gl_FragCoord/);
    expect(last.replace(/#ifdef HEAT\n[\s\S]*?#endif/g, '')).not.toMatch(/\btime\b/);
    expect(last).toMatch(/col \+= \(stir - 0\.5\) \/ 200\.0;/);
  });

  it('has the sky behind it drawn after what stands before it', () => {
    expect(Number(/dome\.renderOrder = (\d+)/.exec(skies)?.[1])).toBeGreaterThan(0);
    expect(skies).toMatch(/depthWrite: false/);
  });

  it('is looked at every two pixels along a smear, or what stands on end becomes a comb', () => {
    const gaps = [...post.matchAll(/LOOKS: '([\d.]+)', GAP: '([\d.]+)', STIR: '([\d.]+)'/g)];
    expect(gaps).toHaveLength(2);
    for (const [, , gap] of gaps) expect(Number(gap)).toBeLessThanOrEqual(2);
  });

  it('changes one copy of a tree for the other by the bough: only trunks are dotted', () => {
    expect(trees).toMatch(/if \(woody > 0\.5 && \(dots < vFade\.x \|\| dots >= vFade\.y\)\) discard;/);
    expect(trees).not.toMatch(/if \(dots [<>]/);
    expect(materials).toMatch(/name: 'fence'[^}]*forceSinglePass: true/);
  });
});
