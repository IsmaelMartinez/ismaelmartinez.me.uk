/**
 * The sky, and the light it casts. Each photographed sky is a dome, the source
 * of the ambient light and reflections, and the direction and colour of the
 * sun, so nothing on the circuit is lit by a light the player cannot see.
 */
import * as THREE from 'three';
import skies from '../assets/skies.json';
import type { CircuitDef, Sky } from '../circuits';

interface Mood {
  /** Sun elevation in degrees (the photograph's own, kept off the horizon). */
  el: number;
  sun: [number, number, number];
  power: number;
  ambient: number;
  /** Fog density per metre. */
  haze: number;
  exposure: number;
  /** Saturation and warmth of the grade. */
  grade: [number, number];
}

const MOODS: Record<Sky, Mood> = {
  day: { el: 44, sun: [1, 0.95, 0.86], power: 4.4, ambient: 1.0, haze: 0.00032, exposure: 1.05, grade: [0.97, 0.03] },
  gold: { el: 13, sun: [1, 0.72, 0.42], power: 4.8, ambient: 0.85, haze: 0.00036, exposure: 1.18, grade: [1.0, 0.07] },
  soft: { el: 38, sun: [1, 0.93, 0.8], power: 3.4, ambient: 1.0, haze: 0.00045, exposure: 1.1, grade: [0.96, 0.035] },
  rain: { el: 32, sun: [0.8, 0.88, 1], power: 0.55, ambient: 1.05, haze: 0.0019, exposure: 1.1, grade: [0.88, -0.04] },
  dusk: { el: 9, sun: [1, 0.55, 0.34], power: 3.8, ambient: 0.9, haze: 0.0006, exposure: 1.2, grade: [1.03, 0.05] }
};

export interface SkyRig {
  dome: THREE.Mesh;
  light: THREE.DirectionalLight;
  env: THREE.Texture;
  /** Unit vector towards the sun. */
  sun: THREE.Vector3;
  sunColor: THREE.Color;
  horizon: THREE.Color;
  mood: Mood;
  dispose(): void;
}

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const frag = (env: boolean): string => /* glsl */ `
uniform sampler2D map;
uniform sampler2D tint;
uniform vec3 sun;
uniform vec3 sunColor;
uniform vec3 horizon;
uniform vec3 dome;
uniform vec3 ground;
uniform float turn;
uniform float disc;
varying vec3 vDir;
vec3 look(vec3 d) {
  float u = atan(d.z, d.x) / 6.2831853 + turn;
  float v = asin(clamp(d.y, 0.0, 1.0)) / 1.5707963;
  vec2 at = vec2(u, 0.004 + v * 0.992);
  float y = textureGrad(map, at, vec2(0.0), vec2(0.0)).r;
  vec2 rb = (textureGrad(tint, at, vec2(0.0), vec2(0.0)).rg - 0.5019608) * 2.0;
  vec3 c = vec3(y + rb.x, y - (rb.x * 0.299 + rb.y * 0.114) / 0.587, y + rb.y);
  return pow(clamp(c, 0.0, 1.0), vec3(2.2)) * 1.8 * dome;
}
void main() {
  vec3 d = normalize(vDir);
  vec3 c = look(vec3(d.x, max(d.y, 0.0), d.z));
  ${env ? 'c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 0.62); c = mix(c, ground, (1.0 - smoothstep(-0.06, 0.02, d.y)));' : `
  c = mix(c, horizon, (1.0 - smoothstep(-0.02, 0.09, d.y)) * 0.85);
  float s = max(dot(d, sun), 0.0);
  c += sunColor * disc * (smoothstep(0.99985, 0.99995, s) * 30.0 + pow(s, 900.0) * 1.6 + pow(s, 60.0) * 0.16);
  `}
  gl_FragColor = vec4(c, 1.0);
}`;

/**
 * A sky's light in full and its colour at half the size, which is all there is in the file it came from: six megabytes on the
 * card where the picture as it is takes sixteen. What it was split from is let go of, and the two go when it is disposed of.
 */
function split(renderer: THREE.WebGLRenderer, map: THREE.Texture): [THREE.Texture, THREE.Texture] {
  const had = map.userData.split as [THREE.Texture, THREE.Texture] | undefined;
  if (had) return had;
  const { width, height } = map.image as { width: number; height: number };
  const paper = new THREE.PlaneGeometry(2, 2);
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const was = [renderer.getRenderTarget(), renderer.shadowMap.enabled] as const;
  renderer.shadowMap.enabled = false;
  const made = ([[1, THREE.RedFormat, 'vec4(dot(c, L))'], [2, THREE.RGFormat, 'vec4((vec2(c.r, c.b) - dot(c, L)) * 0.5 + 0.5019608, 0.0, 1.0)']] as const).map(([by, format, value]) => {
    const target = new THREE.WebGLRenderTarget(width / by, height / by, { format, depthBuffer: false, wrapS: THREE.RepeatWrapping });
    const look = new THREE.ShaderMaterial({
      uniforms: { map: { value: map } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D map; varying vec2 vAt; const vec3 L = vec3(0.299, 0.587, 0.114); void main() { vec3 c = texture2D(map, vAt).rgb; gl_FragColor = ${value}; }`
    });
    const mesh = new THREE.Mesh(paper, look);
    mesh.frustumCulled = false;
    scene.children = [mesh];
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    look.dispose();
    return target;
  });
  renderer.setRenderTarget(was[0]);
  renderer.shadowMap.enabled = was[1];
  paper.dispose();
  map.dispose();
  map.addEventListener('dispose', () => made.forEach(t => t.dispose()));
  const both: [THREE.Texture, THREE.Texture] = [made[0].texture, made[1].texture];
  map.userData.split = both;
  return both;
}

export function createSky(renderer: THREE.WebGLRenderer, def: CircuitDef, map: THREE.Texture): SkyRig {
  const own = def.wet ? undefined : def.light;
  const base = MOODS[def.sky];
  const mood: Mood = { ...base, el: own?.el ?? base.el, power: base.power * (own?.power ?? 1), haze: base.haze * (own?.haze ?? 1), grade: own?.grade ?? base.grade };
  const info = skies[def.sky];
  const el = (mood.el * Math.PI) / 180;
  const sun = new THREE.Vector3(Math.cos(el) * Math.cos(def.sun), Math.sin(el), Math.cos(el) * Math.sin(def.sun));
  const sunColor = new THREE.Color(...mood.sun);
  const horizon = new THREE.Color(...(info.horizon as [number, number, number])).multiply(new THREE.Color(...(own?.horizon ?? [1, 1, 1])));
  const [bright, tint] = split(renderer, map);
  const uniforms = {
    map: { value: bright },
    tint: { value: tint },
    sun: { value: sun },
    sunColor: { value: sunColor },
    horizon: { value: horizon },
    dome: { value: new THREE.Color(...(own?.dome ?? [1, 1, 1])) },
    ground: { value: new THREE.Color(0.17, 0.165, 0.15).multiplyScalar(def.wet ? 0.8 : 1.35) },
    turn: { value: info.u - def.sun / (Math.PI * 2) },
    disc: { value: def.wet ? 0 : 1 }
  };
  const geometry = new THREE.SphereGeometry(1, 48, 24);
  const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag(false), uniforms, side: THREE.BackSide, depthWrite: false, fog: false });
  const dome = new THREE.Mesh(geometry, material);
  dome.frustumCulled = false;
  // After everything solid: it is as far off as can be, so only what is left of it is worked out, and that is a fifth of the picture.
  dome.renderOrder = 3;

  const envScene = new THREE.Scene();
  const envMaterial = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag(true), uniforms, side: THREE.BackSide, depthWrite: false });
  envScene.add(new THREE.Mesh(geometry, envMaterial));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(envScene, 0, 0.1, 10);
  pmrem.dispose();
  envMaterial.dispose();

  const light = new THREE.DirectionalLight(sunColor, mood.power);
  return {
    dome, light, env: target.texture, sun, sunColor, horizon, mood,
    dispose() {
      geometry.dispose();
      material.dispose();
      target.dispose();
      light.dispose();
    }
  };
}
