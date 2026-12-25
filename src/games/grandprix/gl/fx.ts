/** Everything loose in the air or left on the road: smoke, dust, spray, sparks, rain, rubber marks and the driving line. */
import * as THREE from 'three';
import type { SkyRig } from './sky';
import type { Racer } from '../race';
import { DS, groundY, sampleAt, waterAt, wrap, type Track } from '../track';
import { clamp } from '../../engine/math';

const MAX = 900;
const MARKS = 900;
const AID = 90;

export interface Fx {
  group: THREE.Group;
  spark(x: number, y: number, z: number, vx: number, vz: number, count: number): void;
  puff(x: number, y: number, z: number, kind: 'smoke' | 'dust' | 'spray' | 'splash' | 'grass', vx: number, vz: number, size: number): void;
  /** Per frame: emits for the cars, then moves everything. */
  update(cars: Racer[], player: number, dt: number, camera: THREE.PerspectiveCamera, aid: boolean): void;
  clear(): void;
  dispose(): void;
}

export function createFx(t: Track, sky: SkyRig, density: number): Fx {
  const group = new THREE.Group();
  const wet = Boolean(t.def.wet);
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const col = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const vel = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aPos', pos);
  geo.setAttribute('aCol', col);
  geo.setAttribute('aVel', vel);
  const light = sky.horizon.clone().multiplyScalar(0.75).add(sky.sunColor.clone().multiplyScalar(sky.mood.power * 0.075));
  const air = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { light: { value: light } },
    // aPos: place and size. aVel: velocity and spark flag. A spark is stretched along its flight.
    vertexShader: /* glsl */ `
      attribute vec4 aPos; attribute vec4 aCol; attribute vec4 aVel; varying vec2 vQ; varying vec4 vC; varying float vS; varying float vR; varying float vUp;
      void main() {
        vec4 c = viewMatrix * vec4(aPos.xyz, 1.0);
        vec2 q = position.xy; vQ = q * 2.0; vC = aCol; vS = aVel.w; vR = fract(aPos.w * 13.7 + aCol.r * 7.0);
        if (aVel.w > 0.5) {
          vec2 dir = (viewMatrix * vec4(aVel.xyz, 0.0)).xy; float l = length(dir);
          dir = l > 0.01 ? dir / l : vec2(1.0, 0.0);
          c.xy += dir * q.x * (aPos.w + l * 0.022) + vec2(-dir.y, dir.x) * q.y * aPos.w;
        } else c.xy += q * aPos.w;
        // Smoke carries the height of its ground, and thins out before it would be cut by it.
        vUp = aPos.y + (vec4(c.xyz - (viewMatrix * vec4(aPos.xyz, 1.0)).xyz, 0.0) * viewMatrix).y - (aVel.w + 5000.0);
        gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 light; varying vec2 vQ; varying vec4 vC; varying float vS; varying float vR; varying float vUp;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main() {
        float r = length(vQ);
        if (vS > 0.5) { float a = smoothstep(1.0, 0.2, r); gl_FragColor = vec4(vC.rgb * a, 0.0); return; }
        float puff = n(vQ * 1.7 + vR * 50.0) * 0.6 + n(vQ * 4.1 + vR * 90.0) * 0.4;
        float a = smoothstep(1.0, 0.15, r + (puff - 0.5) * 0.7) * vC.a * smoothstep(-0.02, 0.55, vUp);
        gl_FragColor = vec4(vC.rgb * light * (0.85 + 0.35 * vQ.y) * a, a);
      }`
  });
  const cloud = new THREE.Mesh(geo, air);
  cloud.frustumCulled = false;
  cloud.renderOrder = 6;
  group.add(cloud);

  const life = new Float32Array(MAX);
  const age = new Float32Array(MAX);
  const kinds = new Uint8Array(MAX);
  const base = new Float32Array(MAX);
  let head = 0;
  const emit = (x: number, y: number, z: number, size: number, c: number[], v: number[], spark: boolean, last: number, kind: number): void => {
    const k = head;
    head = (head + 1) % MAX;
    pos.array.set([x, y, z, size], k * 4);
    col.array.set(c, k * 4);
    vel.array.set([v[0], v[1], v[2], spark ? 1 : y - 0.16 - 5000], k * 4);
    life[k] = last;
    age[k] = 0;
    kinds[k] = kind;
    base[k] = c[3];
  };

  // Rubber laid on the road, a ring of quads.
  const markPos = new THREE.BufferAttribute(new Float32Array(MARKS * 12), 3).setUsage(THREE.DynamicDrawUsage);
  const markCol = new THREE.BufferAttribute(new Float32Array(MARKS * 16), 4).setUsage(THREE.DynamicDrawUsage);
  const markGeo = new THREE.BufferGeometry();
  markGeo.setAttribute('position', markPos);
  markGeo.setAttribute('color', markCol);
  markGeo.setIndex(Array.from({ length: MARKS }, (_, k) => [k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3]).flat());
  const markMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const marks = new THREE.Mesh(markGeo, markMat);
  marks.frustumCulled = false;
  group.add(marks);
  let mark = 0;
  const trail: (number[] | null)[] = [null, null];
  const lay = (wheel: number, x: number, y: number, z: number, a: number, strength: number, colour: number[]): void => {
    const w = 0.19;
    const here = [x - Math.sin(a) * w, y + 0.016, z + Math.cos(a) * w, x + Math.sin(a) * w, y + 0.016, z - Math.cos(a) * w, strength];
    const was = trail[wheel];
    if (was && Math.hypot(was[0] - here[0], was[2] - here[2]) < 0.35) return;
    if (was && Math.hypot(was[0] - here[0], was[2] - here[2]) < 5) {
      markPos.array.set([...was.slice(0, 6), here[3], here[4], here[5], here[0], here[1], here[2]], mark * 12);
      for (let q = 0; q < 4; q++) markCol.array.set([...colour, (q < 2 ? was[6] : strength) * 0.62], mark * 16 + q * 4);
      mark = (mark + 1) % MARKS;
      markPos.needsUpdate = markCol.needsUpdate = true;
    }
    trail[wheel] = here;
  };

  // The driving line: chevrons that go from green to red as the car arrives too fast.
  const aidGeo = new THREE.BufferGeometry();
  const aidPos = new THREE.BufferAttribute(new Float32Array(AID * 12), 3).setUsage(THREE.DynamicDrawUsage);
  const aidCol = new THREE.BufferAttribute(new Float32Array(AID * 16), 4).setUsage(THREE.DynamicDrawUsage);
  aidGeo.setAttribute('position', aidPos);
  aidGeo.setAttribute('color', aidCol);
  aidGeo.setIndex(Array.from({ length: AID }, (_, k) => [k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3]).flat());
  const aidMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, blending: THREE.AdditiveBlending });
  const aidMesh = new THREE.Mesh(aidGeo, aidMat);
  aidMesh.frustumCulled = false;
  aidMesh.renderOrder = 2;
  group.add(aidMesh);

  // Rain: streaks in a box that travels with the camera.
  let rain: THREE.Mesh | null = null;
  const rainU = { time: { value: 0 }, eye: { value: new THREE.Vector3() }, wind: { value: new THREE.Vector3() }, light: { value: light } };
  if (wet) {
    const count = Math.round(2600 * density);
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.getAttribute('position'));
    const seed = new Float32Array(count * 3);
    for (let k = 0; k < seed.length; k++) seed[k] = Math.random();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 3));
    g.instanceCount = count;
    rain = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: rainU, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: /* glsl */ `
        attribute vec3 aSeed; uniform float time; uniform vec3 eye; uniform vec3 wind; varying float vA; varying vec2 vQ;
        void main() {
          vec3 box = vec3(34.0, 15.0, 34.0);
          vec3 p = aSeed * box; p.y -= time * (15.0 + 4.0 * aSeed.x); p.x += time * 2.0;
          p = mod(p - eye, box) - box * 0.5 + eye; p.y += 4.0;
          vec3 fall = vec3(2.0, -16.0, 0.0) - wind;
          vec4 a = viewMatrix * vec4(p, 1.0); vec4 b = viewMatrix * vec4(p + fall * 0.022, 1.0);
          vec4 c = mix(a, b, position.y + 0.5);
          vec2 dir = normalize(b.xy - a.xy + 1e-5);
          c.xy += vec2(-dir.y, dir.x) * position.x * 0.011;
          vA = smoothstep(17.0, 5.0, length(a.xyz)) * smoothstep(0.6, 2.0, -a.z); vQ = position.xy;
          gl_Position = projectionMatrix * c;
        }`,
      fragmentShader: 'uniform vec3 light; varying float vA; varying vec2 vQ; void main(){ float a = vA * 0.26 * smoothstep(0.5,0.1,abs(vQ.y)); gl_FragColor = vec4(light * 1.25 * a, a * 0.6); }'
    }));
    rain.frustumCulled = false;
    rain.renderOrder = 8;
    group.add(rain);
  }

  const COLOUR = { smoke: [0.78, 0.78, 0.8, 0.34], dust: [0.72, 0.58, 0.4, 0.5], grass: [0.42, 0.36, 0.2, 0.42], spray: [0.86, 0.9, 0.95, 0.17], splash: [0.95, 1, 1.05, 0.4] };
  const fx: Fx = {
    group,
    spark(x, y, z, vx, vz, count) {
      for (let k = 0; k < count; k++) {
        const hot = 4 + Math.random() * 14;
        emit(x + (Math.random() - 0.5) * 0.7, y, z + (Math.random() - 0.5) * 0.7, 0.018 + Math.random() * 0.02, [hot, hot * (0.36 + Math.random() * 0.2), hot * 0.08, 1],
          [vx * (0.35 + Math.random() * 0.5) + (Math.random() - 0.5) * 7, 0.6 + Math.random() * 4.6, vz * (0.35 + Math.random() * 0.5) + (Math.random() - 0.5) * 7], true, 0.25 + Math.random() * 0.6, 0);
      }
    },
    puff(x, y, z, kind, vx, vz, size) {
      emit(x, y, z, size, COLOUR[kind], [vx + (Math.random() - 0.5) * 2.4, 0.5 + Math.random() * 1.4, vz + (Math.random() - 0.5) * 2.4], false,
        kind === 'spray' || kind === 'splash' ? 0.75 + Math.random() * 0.5 : 0.7 + Math.random() * 0.9, kind === 'spray' || kind === 'splash' ? 2 : 1);
    },
    update(cars, player, dt, camera, aid) {
      const eye = camera.position;
      cars.forEach((c, k) => {
        const dist = Math.hypot(c.x - eye.x, c.z - eye.z);
        if (dist > 150) return;
        const cos = Math.cos(c.a);
        const sin = Math.sin(c.a);
        const wx = cos * c.vx;
        const wz = sin * c.vx;
        const rear = (s: number): number[] => [c.x - cos * 1.95 - sin * 0.8 * s, c.z - sin * 1.95 + cos * 0.8 * s];
        const chance = (perSecond: number): boolean => Math.random() < perSecond * dt * density;
        const loose = k === player ? Math.max(c.slide, c.lock) : c.vx < 9 && c.throttle > 0.5 ? 0.5 : 0;
        for (const s of [-1, 1]) {
          const [x, z] = rear(s);
          if (wet && c.vx > 12) {
            if (chance(42 * clamp(c.vx / 60, 0.2, 1.2) * (dist < 70 ? 1 : 0.5))) fx.puff(x - wx * Math.random() * 0.02, c.y + 0.35, z - wz * Math.random() * 0.02, 'spray', wx * 0.42, wz * 0.42, 0.7);
            // Through a puddle it goes up in a sheet to either side.
            if (waterAt(t, c.place.i, c.place.d) > 0.3 && c.vx > 25 && chance(130)) fx.puff(x - sin * s * 0.5, c.y + 0.3, z + cos * s * 0.5, 'splash', wx * 0.55 - sin * s * 6, wz * 0.55 + cos * s * 6, 0.55);
          } else if (loose > 0.25 && c.surface !== 'grass' && c.surface !== 'gravel' && chance(46 * loose)) fx.puff(x, c.y + 0.16, z, 'smoke', wx * 0.2, wz * 0.2, 0.5 + loose * 0.5);
          if ((c.surface === 'grass' || c.surface === 'gravel') && c.vx > 7 && chance(38)) fx.puff(x, c.y + 0.12, z, c.surface === 'gravel' ? 'dust' : 'grass', wx * 0.3, wz * 0.3, 0.65);
        }
        // A sick engine smokes, and a hub without its wheel draws a line of sparks.
        const sick = 1 - c.health.parts.engine;
        if (sick > 0.45 && dist < 90 && chance(16 * sick)) fx.puff(c.x - cos * 1.7, c.y + 0.5, c.z - sin * 1.7, sick > 0.7 ? 'dust' : 'smoke', wx * 0.5, wz * 0.5, 0.4 + sick * 0.4);
        if (c.vx > 6 && dist < 90) for (const [p, at, s] of [['fl', 1.42, -0.86], ['fr', 1.42, 0.86], ['rl', -1.5, -0.8], ['rr', -1.5, 0.8]] as const) {
          if (!c.health.parts[p] && Math.random() < 30 * dt) fx.spark(c.x + cos * at - sin * s, c.y + 0.06, c.z + sin * at + cos * s, wx, wz, 3);
        }
        if (k === player) {
          for (const s of [0, 1]) {
            const soft = c.surface === 'grass' || c.surface === 'gravel';
            const strength = c.pit ? 0 : soft ? 0.7 : wet ? 0 : clamp((loose - 0.3) * 1.5, 0, 1);
            if (strength > 0.03 && c.vx > 3) {
              const [x, z] = rear(s ? 1 : -1);
              lay(s, x, groundY(t, c.place.s, c.place.d) + 0.004, z, c.a, strength, soft ? [0.05, 0.04, 0.025] : [0.012, 0.012, 0.013]);
            } else trail[s] = null;
          }
        }
      });

      for (let k = 0; k < MAX; k++) {
        if (!life[k]) continue;
        age[k] += dt;
        const o = k * 4;
        if (age[k] >= life[k]) {
          life[k] = 0;
          pos.array[o + 3] = 0;
          continue;
        }
        const f = age[k] / life[k];
        const p = pos.array;
        const v = vel.array;
        if (v[o + 3] > 0.5) {
          v[o + 1] -= 9.8 * dt;
          if (p[o + 1] < groundAt(p[o + 1])) v[o + 1] = Math.abs(v[o + 1]) * 0.4;
          col.array[o] *= 1 - dt * 2.2;
          col.array[o + 1] *= 1 - dt * 3.4;
        } else {
          const slow = Math.exp(-dt * (kinds[k] === 2 ? 1.6 : 2.4));
          v[o] *= slow;
          v[o + 1] *= slow;
          v[o + 2] *= slow;
          p[o + 3] += dt * (kinds[k] === 2 ? 3.4 : 2.3) * (1 - f * 0.5);
          col.array[o + 3] = base[k] * (1 - f) ** 1.3 * Math.min(1, f * 9);
        }
        p[o] += v[o] * dt;
        p[o + 1] += v[o + 1] * dt;
        p[o + 2] += v[o + 2] * dt;
      }
      pos.needsUpdate = col.needsUpdate = vel.needsUpdate = true;

      aidMesh.visible = aid;
      if (aid) {
        const c = cars[player];
        const first = Math.ceil((c.place.s + 7) / 4) * 2;
        for (let k = 0; k < AID; k++) {
          const i = wrap(first + k * 2, t.n);
          const s = i * DS;
          const put = (q: number, ds: number, dd: number): void => {
            const d = sampleAt(t, t.line, s + ds) + dd;
            aidPos.array.set([sampleAt(t, t.x, s + ds) - t.tz[i] * d, sampleAt(t, t.y, s + ds) - d * t.bank[i] + 0.03, sampleAt(t, t.z, s + ds) + t.tx[i] * d], (k * 4 + q) * 3);
          };
          put(0, 0, -0.3);
          put(1, 0, 0.3);
          put(2, 2.3, 0.3);
          put(3, 2.3, -0.3);
          // What the car would be doing there if it braked from now on, against what the bend allows.
          const away = 7 + k * 4;
          const need = c.vx * c.vx - 2 * 21 * Math.max(0, away - 6);
          const over = (Math.sqrt(Math.max(0, need)) - c.profile[i]) / 9;
          const hot = clamp(over + 0.5, 0, 1);
          const near = c.vx > c.profile[i] + 2 ? 1 : 0;
          const dim = clamp(k / 4, 0, 1) * clamp((AID - k) / 40, 0, 1) * 0.5;
          const rgb = hot > 0.6 && near ? [1.7, 0.1, 0.04] : near ? [1.3, 0.85, 0.05] : [0.06, 0.9, 0.3];
          for (let q = 0; q < 4; q++) aidCol.array.set([...rgb, dim], (k * 4 + q) * 4);
        }
        aidPos.needsUpdate = aidCol.needsUpdate = true;
      }
      if (rain) {
        const at = cars[player].place.s;
        rain.visible = !t.def.tunnel || at < t.def.tunnel[0] || at > t.def.tunnel[1];
        rainU.time.value += dt;
        rainU.eye.value.copy(eye);
        const c = cars[player];
        rainU.wind.value.set(Math.cos(c.a) * c.vx, 0, Math.sin(c.a) * c.vx);
      }
    },
    clear() {
      life.fill(0);
      pos.array.fill(0);
      markPos.array.fill(0);
      pos.needsUpdate = markPos.needsUpdate = true;
      trail[0] = trail[1] = null;
    },
    dispose() {
      group.traverse(o => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
      quad.dispose();
    }
  };
  let floor = 0;
  const groundAt = (y: number): number => {
    // Sparks all fly near the player, so one height a frame is enough.
    floor = y < floor - 3 || y > floor + 3 ? y - 0.2 : floor;
    return floor;
  };
  const spark = fx.spark.bind(fx);
  fx.spark = (x, y, z, vx, vz, count) => {
    floor = y - 0.02;
    spark(x, y, z, vx, vz, count);
  };
  fx.clear();
  return fx;
}
