/** What flies about at the podium: paper out of two cannons that lies where it comes down, and streamers. All of it is thrown on the card; the page only says when. */
import * as THREE from 'three';
import { STEPS } from '../ceremony';
import { lot } from '../claps';

export interface Shower {
  group: THREE.Group;
  /** `bursts` is when the cannons go off; `at` is the time now. */
  update(at: number): void;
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

  return {
    group,
    update(at) {
      clock.value = at;
      paper.visible = streamers.visible = at > o.bursts[0];
    },
    dispose() {
      for (const q of made) q.dispose();
    }
  };
}
