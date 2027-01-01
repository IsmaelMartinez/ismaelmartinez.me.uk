/**
 * What flies about at the podium: paper out of two cannons that lies where it comes down, streamers, and what comes out of the bottles, a jet from each neck
 * that breaks up into drops which burst on whomever they hit. All of it is thrown on the card; the page only says when and where from.
 */
import * as THREE from 'three';
import { BOTTLE, FLIGHT, slowed, STEPS, type Winner } from '../ceremony';
import { lot } from '../claps';
import type { P3 } from './figure';

export interface Shower {
  group: THREE.Group;
  /** `bursts` is when the cannons go off; `at` is the time now. */
  update(at: number): void;
  /** So many seconds of an open bottle; `heads` is where the three have theirs, and `n` whose bottle it is. It says how many drops hit each of them. */
  foam(n: number, b: Winner['bottle'], dt: number, at: number, heads: readonly (P3 | null)[]): void;
  /** How many drops have hit each of the three so far. */
  readonly hits: readonly number[];
  dispose(): void;
}
const HIGHS = /* glsl */ `
  uniform vec3 road;
  // The steps, their stairs and the road; the same as they are walked on.
  float ground(vec3 p) {
    float low = road.x + road.y * p.x + road.z * p.z;
    if (abs(p.z) < 0.74) low = max(low, abs(p.x) < 0.95 ? ${STEPS[0].h.toFixed(2)} : p.x < 0.0 && p.x > -2.94 ? ${STEPS[1].h.toFixed(2)} : p.x > 0.0 && p.x < 2.94 ? ${STEPS[2].h.toFixed(2)} : low);
    return low + 0.036;
  }
  // Thrown fast and stopped by the air, and from there on it only sinks.
  vec3 flown(vec4 s, float age, float side, float sinks) {
    float gone = 1.0 - exp(-2.4 * age);
    vec3 way = vec3(-side * (0.8 + 6.4 * s.x), 4.4 + 3.4 * s.y, -1.6 + 6.6 * s.z);
    return vec3(side * 4.9, 0.7, -0.35) + way * gone + vec3(0.3 * sin(age * 1.3 + s.w * 40.0) * gone, -sinks * max(0.0, age - 0.45), 0.25 * cos(age * 1.1 + s.x * 30.0) * gone);
  }
`;

export function createShower(o: { bursts: readonly [number, number]; inks: string[]; wet: boolean; lite: boolean; gold: boolean; road: THREE.Vector3 }): Shower {
  const group = new THREE.Group();
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(q: T): T => (made.push(q), q);
  const clock = { value: 0 };
  const add = (g: THREE.BufferGeometry, m: THREE.ShaderMaterial, name: string): THREE.Mesh => {
    const mesh = new THREE.Mesh(keep(g), keep(m));
    mesh.name = m.name = name;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const palette = o.inks.map(q => new THREE.Color(q));
  const shapes = (source: THREE.BufferGeometry, count: number): { g: THREE.InstancedBufferGeometry; seeds: Float32Array; inks: Float32Array } => {
    const g = new THREE.InstancedBufferGeometry();
    g.index = source.index;
    g.setAttribute('position', source.getAttribute('position'));
    keep(source);
    const [seeds, inks] = [new Float32Array(count * 4), new Float32Array(count * 4)];
    for (let k = 0; k < count; k++) {
      for (let q = 0; q < 4; q++) seeds[k * 4 + q] = lot(k, q + 1);
      const c = palette[k % palette.length];
      // Whose cannon it is out of and which of the two bursts it belongs to.
      inks.set([c.r + 0.03, c.g + 0.03, c.b + 0.03, (k % 2) + 2 * Math.floor((k % 10) / 4 > 1 ? 1 : 0)], k * 4);
    }
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    g.setAttribute('aInk', new THREE.InstancedBufferAttribute(inks, 4));
    g.instanceCount = count;
    return { g, seeds, inks };
  };
  const uniforms = { clock, bursts: { value: new THREE.Vector2(...o.bursts) }, road: { value: o.road }, sinks: { value: o.wet ? 1.5 : 1 } };
  // ---- paper: each bit turns as it falls, and stays where it comes down
  const papers = Math.round((o.lite ? 400 : 700) * (o.wet ? 0.5 : 1));
  const paper = add(shapes(new THREE.PlaneGeometry(0.06, 0.09), papers).g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; attribute vec4 aInk; uniform float clock; uniform vec2 bursts; uniform float sinks; varying vec3 vInk;
      ${HIGHS}
      void main() {
        float side = mod(aInk.w, 2.0) < 0.5 ? -1.0 : 1.0;
        float age = clock - (aInk.w < 1.5 ? bursts.x : bursts.y) - aSeed.w * 0.3;
        float there = step(0.0, age), speed = (0.62 + aSeed.w * 0.5) * sinks;
        vec3 at = flown(aSeed, max(age, 0.0), side, speed);
        float low = ground(at);
        // A bit that lies does not move any more: it is held where it was when it touched.
        float over = max(0.0, low - at.y) / speed;
        float held = age - over;
        if (over > 0.0) { at = flown(aSeed, held, side, speed); at.y = ground(at) + 0.006 * aSeed.x; }
        float lies = (1.0 - smoothstep(0.0, 0.5, at.y - ground(at)));
        vec3 turn = vec3(held * (1.6 + aSeed.x * 3.0), held * (0.7 + aSeed.z * 1.6), aSeed.w * 6.0);
        turn.x = mix(turn.x, (floor(turn.x / 3.14159) + 0.5) * 3.14159, lies);
        vec3 c = cos(turn), s = sin(turn);
        vec3 p = position;
        p.yz = mat2(c.x, s.x, -s.x, c.x) * p.yz;
        p.xz = mat2(c.y, s.y, -s.y, c.y) * p.xz;
        // The two sides catch the light differently, and wet paper is dark.
        vInk = aInk.rgb * (0.5 + 0.7 * abs(mix(c.x * c.y, 0.55, lies)));
        // None of it so near the lens that it would hide a face.
        there *= max(step(2.6, -(modelViewMatrix * vec4(at, 1.0)).z), lies);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at + p * there, 1.0);
      }`,
    fragmentShader: 'varying vec3 vInk; void main() { gl_FragColor = vec4(vInk, 1.0); }'
  }), 'confetti');
  // ---- streamers: the same way through the air, each a ribbon with its tail where its head was a moment ago
  const ribbons = o.lite ? 12 : 24;
  const streamers = add(shapes(new THREE.PlaneGeometry(1, 1, 16, 1), ribbons).g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; attribute vec4 aInk; uniform float clock; uniform vec2 bursts; uniform float sinks; varying vec3 vInk;
      ${HIGHS}
      vec3 place(float age, float side, float along) {
        vec3 at = flown(aSeed, max(age, 0.0), side, 0.55 * sinks);
        float a = along * 17.0 + age * 5.0 + aSeed.w * 9.0, wide = 0.07 * smoothstep(0.1, 0.9, age);
        at += wide * vec3(cos(a), 0.4 * sin(a * 0.6), sin(a));
        at.y = max(at.y, ground(at) + 0.004 + 0.01 * along);
        return at;
      }
      void main() {
        float side = mod(aInk.w, 2.0) < 0.5 ? -1.0 : 1.0, along = position.x + 0.5;
        float age = clock - (aInk.w < 1.5 ? bursts.x : bursts.y);
        float mine = age - along * 0.55;
        vec3 at = place(mine, side, along), next = place(mine + 0.02, side, along - 0.036);
        // Its tail floats out sideways once the throw is over.
        vec2 drift = (vec2(aSeed.y, aSeed.z) - 0.5) * along * 1.5 * smoothstep(0.4, 1.6, age);
        at.xz += drift; next.xz += drift;
        vec4 seen = modelViewMatrix * vec4(at, 1.0), after = modelViewMatrix * vec4(next, 1.0);
        vec2 way = normalize(after.xy - seen.xy + vec2(1e-4));
        float turned = sin(along * 21.0 + age * 4.0);
        float there = step(0.0, mine) * step(2.6, -seen.z);
        seen.xy += vec2(-way.y, way.x) * position.y * 0.034 * (0.35 + 0.65 * abs(turned)) * there;
        vInk = aInk.rgb * (0.7 + 0.35 * turned);
        gl_Position = projectionMatrix * seen;
        if (there < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: 'varying vec3 vInk; void main() { gl_FragColor = vec4(vInk, 1.0); }'
  }), 'streamers');
  paper.visible = streamers.visible = false;

  // ---- what comes out of the bottles: thrown on the card, from where the neck was when each drop left it
  const FOAM = o.lite ? 700 : 1100;
  const RATE = o.lite ? 150 : 235;
  const drops = new THREE.InstancedBufferGeometry();
  const leaf = keep(new THREE.PlaneGeometry(1, 1));
  drops.index = leaf.index;
  drops.setAttribute('position', leaf.getAttribute('position'));
  const live = (size: number, count: number, fill = 0): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(count * size).fill(fill), size).setUsage(THREE.DynamicDrawUsage);
  const [from, thrown, lasts] = [live(4, FOAM, -99), live(4, FOAM), live(1, FOAM, 1)];
  drops.setAttribute('aFrom', from);
  drops.setAttribute('aThrown', thrown);
  drops.setAttribute('aLasts', lasts);
  drops.instanceCount = FOAM;
  const spray = add(drops, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { clock },
    vertexShader: /* glsl */ `
      attribute vec4 aFrom; attribute vec4 aThrown; attribute float aLasts; uniform float clock; varying vec2 vAt; varying float vThick; varying float vSoft;
      void main() {
        // Foam is light: the air has most of its speed within a few metres.
        float age = clock - aFrom.w, k = ${FLIGHT.drag.toFixed(1)}, slowed = (1.0 - exp(-k * age)) / k, there = step(0.0, age) * step(age, aLasts);
        vec4 at = modelViewMatrix * vec4(aFrom.xyz + aThrown.xyz * slowed - vec3(0.0, ${FLIGHT.falls.toFixed(1)} * age * age, 0.0), 1.0);
        vec3 goes = mat3(modelViewMatrix) * (aThrown.xyz * exp(-k * age) - vec3(0.0, ${(FLIGHT.falls * 2).toFixed(1)} * age, 0.0));
        vec2 along = normalize(goes.xy + vec2(1e-4));
        // Most of it flies as drops, long while they are fast; the rest is mist, less than nought in the sheet, and there is more of that the further it gets.
        bool mist = aThrown.w < 0.0;
        float size = mist ? -aThrown.w * (0.25 + 2.6 * age) : aThrown.w * (0.75 + 0.6 * age);
        vec2 q = position.xy * size; q.x *= 1.0 + (mist ? 0.1 : 0.62) * length(goes.xy);
        at.xy += there * mat2(along, vec2(-along.y, along.x)) * q;
        vAt = position.xy * 2.0; vSoft = mist ? 1.0 : 0.0; vThick = (mist ? 0.13 * smoothstep(0.05, 0.3, age) : 0.95) * (1.0 - smoothstep(0.45 * aLasts, aLasts, age)) * step(1.2, -at.z);
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: 'varying vec2 vAt; varying float vThick; varying float vSoft; void main() { float r = 1.0 - dot(vAt, vAt); if (r < 0.02) discard; gl_FragColor = vec4(vec3(0.62, 0.61, 0.57) + 0.12 * vAt.y, vThick * mix(min(1.0, r * 1.6), r * r, vSoft)); }'
  }), 'foam');
  // Before it breaks up it is one white jet, a strip from the neck that widens and frays.
  const strip = new THREE.InstancedBufferGeometry();
  const band = keep(new THREE.PlaneGeometry(1, 1, 14, 1));
  strip.index = band.index;
  strip.setAttribute('position', band.getAttribute('position'));
  const [neck, way] = [live(4, 3), live(4, 3)];
  strip.setAttribute('aNeck', neck);
  strip.setAttribute('aWay', way);
  strip.instanceCount = 3;
  const jet = add(strip, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { clock },
    vertexShader: /* glsl */ `
      attribute vec4 aNeck; attribute vec4 aWay; uniform float clock; varying vec2 vAt; varying float vOpen;
      void main() {
        float along = position.x + 0.5, age = along * 0.24 * aNeck.w, k = ${FLIGHT.drag.toFixed(1)};
        float slowed = (1.0 - exp(-k * age)) / k, speed = ${FLIGHT.speed.toFixed(1)} * (0.4 + 0.6 * aNeck.w);
        // It never comes out evenly: the whole of it wavers, more so further out.
        vec3 wavers = 0.055 * along * along * vec3(sin(clock * 31.0 + aWay.w * 5.0 - along * 7.0), sin(clock * 37.0 + aWay.w - along * 9.0), cos(clock * 29.0 + aWay.w * 3.0 - along * 6.0));
        vec4 at = modelViewMatrix * vec4(aNeck.xyz + aWay.xyz * speed * slowed + wavers - vec3(0.0, ${FLIGHT.falls.toFixed(1)} * age * age, 0.0), 1.0);
        vec2 goes = normalize((mat3(modelViewMatrix) * aWay.xyz).xy + vec2(1e-4));
        at.xy += vec2(-goes.y, goes.x) * position.y * (0.02 + 0.16 * along) * step(0.02, aNeck.w);
        vAt = vec2(along, position.y * 2.0); vOpen = aNeck.w;
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vAt; varying float vOpen; uniform float clock;
      float speck(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7)), dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
      void main() {
        float torn = speck(vec2(vAt.x * 13.0 - clock * 26.0, vAt.y * 3.0 + clock * 3.0)) * 0.65 + speck(vec2(vAt.x * 30.0 - clock * 55.0, vAt.y * 6.0)) * 0.35;
        float a = (1.0 - smoothstep(0.25, 1.0, abs(vAt.y))) * smoothstep(vAt.x * 0.95 - 0.15, vAt.x * 0.95 + 0.25, torn) * (1.0 - smoothstep(0.75, 1.0, vAt.x)) * smoothstep(0.02, 0.2, vOpen);
        if (a < 0.02) discard;
        gl_FragColor = vec4(vec3(0.64, 0.63, 0.59) + 0.1 * torn, a);
      }`
  }), 'jet');
  spray.visible = jet.visible = false;
  let [next, wetted] = [0, -9];
  const owed = [0, 0, 0];
  const hits = [0, 0, 0];
  const put = (x: number, y: number, z: number, at: number, vx: number, vy: number, vz: number, size: number, life: number): void => {
    const k = next++ % FOAM;
    from.setXYZW(k, x, y, z, at);
    thrown.setXYZW(k, vx, vy, vz, size);
    lasts.setX(k, life);
  };
  let u = 0;
  return {
    group, hits,
    update(at) {
      clock.value = at;
      paper.visible = streamers.visible = at > o.bursts[0];
      spray.visible = at - wetted < 1.5;
      jet.visible = at - wetted < 0.1;
      from.needsUpdate = thrown.needsUpdate = lasts.needsUpdate = spray.visible;
      neck.needsUpdate = way.needsUpdate = jet.visible;
    },
    foam(n, b, dt, at, heads) {
      const [x, y, z] = b.at.map((v, i) => v + b.way[i] * BOTTLE.long) as P3;
      neck.setXYZW(n, x, y, z, b.open);
      way.setXYZW(n, ...b.way, n);
      if (b.open <= 0) return;
      wetted = at;
      owed[n] += dt * RATE * b.open;
      for (; owed[n] >= 1; owed[n]--) {
        const [p, q, r, s] = [lot(++u, 1), lot(u, 2), lot(u, 3), lot(u, 4)];
        const mist = q > 0.86;
        const speed = FLIGHT.speed * (0.86 + 0.28 * p) * (0.4 + 0.6 * b.open);
        const wide = 0.12 + 0.1 * p;
        const [vx, vy, vz] = [(b.way[0] + (r - 0.5) * wide) * speed, (b.way[1] + (s - 0.5) * wide) * speed, (b.way[2] + (lot(u, 5) - 0.5) * wide) * speed];
        let life = 1.15;
        // Where it meets one of them: his head and shoulders are as wide as this, and it bursts there.
        for (let h = 0; h < 3 && life > 1.1; h++) {
          const head = heads[h];
          if (h === n || !head) continue;
          for (let age = 0.04; age < 0.6; age += 0.03) {
            const go = slowed(age);
            const [px, py, pz] = [x + vx * go, y + vy * go - FLIGHT.falls * age * age, z + vz * go];
            const up = head[1] - py;
            if (Math.hypot(px - head[0], pz - head[2] + 0.06) > (up > 0.16 ? 0.24 : 0.13) || up < -0.14 || up > 0.75) continue;
            life = age;
            hits[h]++;
            // Two or three smaller ones off him, up and away.
            for (let i = 0; i < 2; i++) put(px, py, pz, at + age, (lot(u, 6 + i) - 0.5) * 2.4 - vx * 0.12, 0.5 + 1.6 * lot(u, 8 + i), (lot(u, 10 + i) - 0.3) * 2 - vz * 0.12, i ? -0.09 : 0.008 + 0.01 * p, 0.45);
            break;
          }
        }
        put(x, y, z, at - dt * r, vx, vy, vz, mist ? -0.12 : 0.01 + 0.02 * q * q, life);
      }
    },
    dispose() {
      for (const q of made) q.dispose();
    }
  };
}
