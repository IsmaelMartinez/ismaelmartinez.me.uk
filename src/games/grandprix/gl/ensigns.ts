/**
 * The three flags behind the podium and the one in the crowd: all in one sheet, on cloth that hangs limp while it goes up and flies once it is there.
 */
import * as THREE from 'three';
import type { Team } from '../teams';
import { POLES } from './feastfilms';

type Pen = CanvasRenderingContext2D;
const [W, H] = [252, 164];
const rows = (c: Pen, inks: readonly string[], parts: readonly number[] = inks.map(() => 1)): void => {
  const all = parts.reduce((a, b) => a + b);
  let y = 0;
  inks.forEach((ink, k) => {
    c.fillStyle = ink;
    c.fillRect(0, y, W, (H * parts[k]) / all + 1);
    y += (H * parts[k]) / all;
  });
};
const columns = (c: Pen, inks: readonly string[]): void => inks.forEach((ink, k) => {
  c.fillStyle = ink;
  c.fillRect((W * k) / inks.length, 0, W / inks.length + 1, H);
});
const line = (c: Pen, ink: string, wide: number, ...ends: readonly [number, number, number, number][]): void => {
  c.strokeStyle = ink;
  c.lineWidth = wide;
  for (const [a, b, d, e] of ends) {
    c.beginPath();
    c.moveTo(a * W, b * H);
    c.lineTo(d * W, e * H);
    c.stroke();
  }
};
/** As the drivers' countries fly them, plain enough for the size they are seen at. */
const NATIONS: Record<string, (c: Pen) => void> = {
  BRA: c => {
    rows(c, ['#0b7a3b']);
    c.fillStyle = '#f2cf1f';
    c.beginPath();
    ([[0.08, 0.5], [0.5, 0.1], [0.92, 0.5], [0.5, 0.9]] as const).forEach(([x, y]) => c.lineTo(x * W, y * H));
    c.fill();
    c.fillStyle = '#1c2f73';
    c.beginPath();
    c.arc(W / 2, H / 2, H * 0.24, 0, 7);
    c.fill();
    c.strokeStyle = '#eee';
    c.lineWidth = 6;
    c.beginPath();
    c.arc(W / 2 - 12, H * 1.02, H * 0.56, -1.95, -1);
    c.stroke();
  },
  GBR: c => {
    rows(c, ['#1d2d68']);
    const cross: [number, number, number, number][] = [[0, 0, 1, 1], [0, 1, 1, 0]];
    line(c, '#eee', 32, ...cross);
    line(c, '#bd1a2c', 11, ...cross);
    const plus: [number, number, number, number][] = [[0.5, 0, 0.5, 1], [0, 0.5, 1, 0.5]];
    line(c, '#eee', 52, ...plus);
    line(c, '#bd1a2c', 31, ...plus);
  },
  JPN: c => {
    rows(c, ['#eeeeea']);
    c.fillStyle = '#b8142e';
    c.beginPath();
    c.arc(W / 2, H / 2, H * 0.3, 0, 7);
    c.fill();
  },
  AUT: c => rows(c, ['#c3202f', '#eeeeea', '#c3202f']),
  ITA: c => columns(c, ['#0a7d3e', '#eeeeea', '#bf2230']),
  FRA: c => columns(c, ['#1d2f7a', '#eeeeea', '#c52430']),
  BEL: c => columns(c, ['#17171a', '#efc41b', '#c22431']),
  GER: c => rows(c, ['#17171a', '#bb1f1f', '#edbd18']),
  ESP: c => rows(c, ['#b01c22', '#efbb14', '#b01c22'], [1, 2, 1]),
  CAT: c => rows(c, Array.from({ length: 9 }, (_, k) => (k % 2 ? '#c01e2a' : '#f0c51c')))
};

export interface Ensigns {
  /** The three, their poles not among them, and the one that is carried, whose stick is its own pole: it stands at nought and is moved about by its matrix. */
  hung: THREE.Mesh;
  carried: THREE.Mesh;
  /** `up` is how far they have been hoisted. */
  update(time: number, up: number): void;
  dispose(): void;
}

export function createEnsigns(nations: readonly (string | null)[], team: Team, wind: 1 | -1): Ensigns {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [1024, 168];
  const c = canvas.getContext('2d')!;
  const cell = (k: number, draw: (c: Pen) => void): void => {
    c.save();
    c.translate(k * 256 + 2, 2);
    c.beginPath();
    c.rect(0, 0, W, H);
    c.clip();
    draw(c);
    c.restore();
  };
  nations.forEach((n, k) => cell(k, NATIONS[n ?? ''] ?? (q => rows(q, ['#eeeeea']))));
  cell(3, q => {
    rows(q, [team.base]);
    line(q, team.second === team.base ? team.accent : team.second, 46, [-0.1, 1.1, 1.1, -0.1]);
    line(q, '#eeeeea', 9, [-0.1, 0.86, 0.86, -0.1], [0.14, 1.1, 1.1, 0.14]);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const [clock, hoist] = [{ value: 0 }, { value: 0 }];
  const cloth = new THREE.MeshStandardMaterial({ name: 'ensign', map, roughness: 0.75, side: THREE.DoubleSide, transparent: false });
  cloth.onBeforeCompile = s => {
    Object.assign(s.uniforms, { clock, hoist });
    s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */ `#include <common>
      attribute vec4 aFly; uniform float clock; uniform float hoist;
      // How far along it from the pole, how far down, how much of it there is, and which of them: limp until it is up.
      vec3 blown(vec2 at) {
        float air = aFly.w < 0.0 ? 1.0 : smoothstep(0.55, 1.0, hoist) * 0.85 + 0.15, x = at.x, beat = clock * 5.2 + aFly.z * 2.1;
        float wave = sin(x * 5.5 - beat + at.y * 1.2) * 0.085 + sin(x * 11.0 - beat * 1.7 + at.y * 2.0) * 0.025;
        float falls = (1.0 - air) * x;
        return vec3(x * mix(0.3, 0.97, air), at.y - falls * 0.78 - 0.07 * x * x, wave * min(1.0, x * 2.2) * (0.5 + 0.7 * air) + (1.0 - air) * 0.05 * sin(at.y * 9.0 + x * 14.0));
      }`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        vec2 lies_ = aFly.xy; vec3 here_ = blown(lies_), a_ = blown(lies_ + vec2(0.04, 0.0)) - here_, b_ = blown(lies_ + vec2(0.0, 0.04)) - here_;
        vec3 objectNormal = normalize(cross(a_, b_));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position + vec3(here_.x * ' + wind.toFixed(1) + ', here_.y, here_.z); if (aFly.w > 0.0) transformed.y -= (1.0 - hoist) * aFly.w;');
  };
  /** One that flies from (x, y, z), its upper corner by the pole. `rises` is less than nought for the one that is carried. */
  const flag = (which: number, x: number, y: number, z: number, long: number, rises: number): THREE.BufferGeometry => {
    const g = new THREE.PlaneGeometry(1, 1, 14, 5);
    const [place, uv] = [g.getAttribute('position'), g.getAttribute('uv')];
    const fly = new Float32Array(place.count * 4);
    for (let k = 0; k < place.count; k++) {
      const [u, v] = [uv.getX(k), uv.getY(k)];
      fly.set([u * long, (v - 1) * long * 0.65, which, rises], k * 4);
      place.setXYZ(k, x, y, z);
      // Read from the front whichever way the wind blows.
      uv.setXY(k, (which * 256 + 2 + (wind > 0 ? u : 1 - u) * W) / 1024, (2 + v * H) / 168);
    }
    g.setAttribute('aFly', new THREE.BufferAttribute(fly, 4));
    return g;
  };
  const three = POLES.map((p, k) => flag(k, p.x + wind * 0.05, p.top, -2.75, k ? 1.5 : 1.75, p.top - 1.9 - 0.2 * k));
  const hung = new THREE.Mesh(joined(three), cloth);
  const carried = new THREE.Mesh(flag(3, 0.02 * wind, 1.32, 0, 1.05, -1), cloth);
  for (const m of [hung, carried]) m.frustumCulled = false;
  for (const g of three) g.dispose();
  carried.matrixAutoUpdate = false;
  return {
    hung, carried,
    update(time, up) {
      clock.value = time;
      hoist.value = up;
    },
    dispose() {
      for (const o of [hung.geometry, carried.geometry, cloth, map]) o.dispose();
    }
  };
}
function joined(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['aFly', 4]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list.flatMap(q => [...q.getAttribute(name).array]), size));
  let n = 0;
  g.setIndex(list.flatMap(q => {
    const from = n;
    n += q.getAttribute('position').count;
    return [...q.index!.array].map(k => k + from);
  }));
  return g;
}
