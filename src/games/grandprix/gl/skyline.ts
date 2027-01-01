/**
 * The hills on the horizon: what `scripts/grandprix/skyline.py` measured from four to a hundred and twenty kilometres off, as
 * four ridges one behind the other, in one draw. They stand where they really do, so that those near by move against those
 * far off as a car goes round, but always behind everything that has a place in the scene.
 */
import * as THREE from 'three';
import { clamp } from '../../engine/math';
import { noise2, type Track } from '../track';
import type { V3 } from './build';
import type { Land } from './land';
import type { SkyRig } from './sky';

/** Where the ground of the land file gives way to them, metres from the middle of the circuit. */
export const HILLS_FROM = 4500;
export const BANDS = 4;
/** How much of each is lost over and above the land that ends in front of them, from the nearest to the furthest. */
const LOST = [0, 0.13, 0.27, 0.43];
/** The most that the air takes of anything where there are hills behind it: land paler than what stands behind it is a snowfield or a lake. */
export const THICKEST = 0.56;
/** How much less of that lies before what stands up out of it. */
export const RELIEF = 0.3;
/** How much of what is `far` metres off the air takes, seen `slope` above the level: the shader of everything else has it in the same words (`dress` in `materials.ts`). */
export function airOver(haze: number, far: number, slope: number): number {
  const deep = haze * far + (haze * far * 0.7) ** 2;
  const f = clamp((slope - 0.004) / 0.056, 0, 1);
  return THICKEST * (1 - Math.exp(-deep / THICKEST)) * (1 - RELIEF * f * f * (3 - 2 * f));
}
/** Rows of corners from the foot of a ridge to its top, by how high up it they are. */
const ROWS = [-0.35, 0, 0.55, 1];
const SNOW: V3 = [0.85, 0.88, 0.95];
const EARTH: V3 = [0.055, 0.075, 0.03];

/** `every` leaves out all but one in so many of the places round the compass. Null where there is nothing to be seen, on flat land and in the rain. */
export function ridges(t: Track, land: Land, sky: SkyRig, every = 1): THREE.BufferGeometry | null {
  const round = land.ridge.length / BANDS / 2;
  if (t.def.wet || !round) return null;
  const n = Math.ceil(round / every);
  const cx = land.farX + ((land.farN - 1) * land.farStep) / 2;
  const cz = land.farZ + ((land.farN - 1) * land.farStep) / 2;
  const eye = land.farAt(cx, cz);
  const [wood, snowline] = [t.def.hillside ?? EARTH, t.def.snow ?? Infinity];
  const pos: number[] = [];
  const colour: number[] = [];
  const veil: number[] = [];
  const index: number[] = [];
  for (let band = BANDS - 1; band >= 0; band--) {
    const at = (k: number): [number, number] => {
      const o = (band * round + (((k % n) + n) % n) * every) * 2;
      return [land.ridge[o] * 10, land.ridge[o + 1]];
    };
    const first = pos.length / 3;
    for (let k = 0; k <= n; k++) {
      const turn = ((k % n) / n) * Math.PI * 2;
      const [dx, dz] = [Math.sin(turn), -Math.cos(turn)];
      const [seen, high] = at(k);
      // Beside the last of a ridge it runs out into the plain.
      const far = seen || at(k + 1)[0] || at(k - 1)[0] || HILLS_FROM * 2;
      const up = seen ? high - eye + (noise2(k * 0.9 * every + band * 31, 3) - 0.5) * Math.min(26, far * 0.0016) : 0;
      // Which way the slope leans, taken over its neighbours, and so how the sun lies on it.
      const [before, after] = [at(k - 1), at(k + 1)];
      const lean = before[0] && after[0] ? clamp((after[1] - before[1]) / ((far * Math.PI * 4) / n), -1.2, 1.2) : 0;
      ROWS.forEach((f, row) => {
        const fold = noise2(k * 0.55 * every + band * 17, row * 0.9) - 0.5;
        const tilt = lean + fold * 1.5;
        // It faces us, leans back, and falls away to one side: east is x, and round goes by the clock.
        const [nx, ny, nz] = [-dx * 0.55 - Math.cos(turn) * tilt, 0.65, -dz * 0.55 - Math.sin(turn) * tilt];
        const sun = Math.max(0, (nx * sky.sun.x + ny * sky.sun.y + nz * sky.sun.z) / Math.hypot(nx, ny, nz));
        const y = up * f;
        const white = clamp((y - (snowline - eye) + fold * 500) / 260, 0, 1);
        pos.push(cx + dx * far, eye + y, cz + dz * far);
        const skin = wood.map((c, q) => c * (1 + fold * 0.5) * (1 - white) + SNOW[q] * white);
        const light = [sky.sunColor.r, sky.sunColor.g, sky.sunColor.b].map((c, q) => c * sky.mood.power * 0.32 * sun + [sky.horizon.r, sky.horizon.g, sky.horizon.b][q] * 0.7);
        colour.push(skin[0] * light[0], skin[1] * light[1], skin[2] * light[2]);
        // The land in front of them ends in as much air as they begin with, so that from near to far everything only grows paler.
        veil.push(1 - (1 - airOver(sky.mood.haze, HILLS_FROM, y / far)) * (1 - LOST[band]));
      });
      if (k && (seen || at(k - 1)[0])) {
        const o = first + k * ROWS.length;
        for (let row = 0; row < ROWS.length - 1; row++) {
          const [a, b] = [o - ROWS.length + row, o + row];
          index.push(a, b, b + 1, a, b + 1, a + 1);
        }
      }
    }
  }
  if (!index.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geo.setAttribute('veil', new THREE.Float32BufferAttribute(veil, 1));
  geo.setIndex(index);
  return geo;
}

/** What they are drawn with: no light but what is in their colour already, and the air in front of them. */
export function hillAir(sky: SkyRig): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'hills', vertexColors: true, side: THREE.DoubleSide, depthWrite: false, fog: false,
    uniforms: { air: { value: sky.horizon.clone().multiplyScalar(0.92 * 0.92) }, sun: { value: sky.sun }, glow: { value: sky.sunColor.clone().multiplyScalar(sky.mood.power * 0.055) } },
    vertexShader: /* glsl */ `
      attribute float veil; varying float vVeil; varying vec3 vSkin; varying vec3 vDir;
      void main() {
        vVeil = veil; vSkin = color; vDir = position - cameraPosition;
        // As far off as can be, whatever the camera takes for that: only the sky is behind them, and it has been drawn.
        gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 air; uniform vec3 sun; uniform vec3 glow; varying float vVeil; varying vec3 vSkin; varying vec3 vDir;
      void main() {
        vec3 haze = air + glow * pow(max(dot(normalize(vDir), sun), 0.0), 6.0);
        // Air is blue where it is thin, and white where it is thick.
        gl_FragColor = vec4(mix(vSkin, haze * mix(vec3(0.91, 0.95, 1.0), vec3(1.0), smoothstep(0.35, 0.8, vVeil)), vVeil), 1.0);
      }`
  });
}
