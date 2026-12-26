/**
 * The camera's side of the picture: motion blur from the depth buffer, bloom,
 * light shafts, a film curve and a grade. The scene is drawn once, in linear
 * light, into a multisampled half-float target; everything here is screen-space.
 */
import * as THREE from 'three';
import type { SkyRig } from './sky';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const DOWN = /* glsl */ `
varying vec2 vUv; uniform sampler2D map; uniform vec2 px; uniform float first;
vec3 at(vec2 o) { vec3 c = min(texture2D(map, vUv + o * px).rgb, vec3(40.0)); return c; }
void main() {
  vec3 c = at(vec2(0.0)) * 0.25 + (at(vec2(-1.0,-1.0)) + at(vec2(1.0,-1.0)) + at(vec2(-1.0,1.0)) + at(vec2(1.0,1.0))) * 0.125
    + (at(vec2(-2.0,0.0)) + at(vec2(2.0,0.0)) + at(vec2(0.0,-2.0)) + at(vec2(0.0,2.0))) * 0.0625;
  if (first > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.9, 2.6, l); }
  gl_FragColor = vec4(c, 1.0);
}`;

const UP = /* glsl */ `
varying vec2 vUv; uniform sampler2D map; uniform vec2 px;
void main() {
  vec3 c = texture2D(map, vUv).rgb * 4.0;
  c += (texture2D(map, vUv + vec2(px.x,0.0)).rgb + texture2D(map, vUv - vec2(px.x,0.0)).rgb + texture2D(map, vUv + vec2(0.0,px.y)).rgb + texture2D(map, vUv - vec2(0.0,px.y)).rgb) * 2.0;
  c += texture2D(map, vUv + px).rgb + texture2D(map, vUv - px).rgb + texture2D(map, vUv + vec2(px.x,-px.y)).rgb + texture2D(map, vUv + vec2(-px.x,px.y)).rgb;
  gl_FragColor = vec4(c / 16.0, 1.0);
}`;

const SHAFT = /* glsl */ `
varying vec2 vUv; uniform sampler2D depth; uniform vec2 sun; uniform float amount; uniform float aspect;
void main() {
  vec2 d = sun - vUv; float s = 0.0;
  float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  for (int i = 0; i < 28; i++) {
    vec2 p = vUv + d * (float(i) + j) / 28.0;
    vec2 q = (p - sun) * vec2(aspect, 1.0);
    s += step(0.99999, texture2D(depth, p).r) * exp(-dot(q, q) * 14.0);
  }
  gl_FragColor = vec4(vec3(s / 28.0 * amount), 1.0);
}`;

const FINAL = /* glsl */ `
varying vec2 vUv;
uniform sampler2D map; uniform sampler2D depth; uniform sampler2D bloom; uniform sampler2D shafts;
uniform mat4 back; uniform float blur; uniform vec3 sunColor; uniform vec2 grade; uniform float exposure;
uniform float time; uniform vec2 res; uniform float flash; uniform float rush; uniform float wet; uniform float fade;
uniform sampler2D rear; uniform vec4 glass; uniform float close;
vec3 film(vec3 x) {
  // Narkowicz's fit of the ACES curve, with the shoulder eased for skies.
  x *= 0.78;
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
void main() {
  vec2 uv = vUv;
  float drop = 0.0;
  // Beads of rain on the lens.
  if (wet > 0.5) {
    vec2 wide = vec2(res.x / res.y, 1.0) * 8.0;
    vec2 g = uv * wide;
    vec2 id = floor(g);
    float r = fract(sin(dot(id, vec2(41.7, 289.3))) * 9571.7);
    float life = fract(time * 0.19 + r * 7.0);
    vec2 c = fract(g) - vec2(0.3 + 0.4 * fract(r * 31.0), 0.3 + 0.4 * fract(r * 57.0) + rush * life * 0.25);
    float size = mix(0.045, 0.15, pow(fract(r * 173.0), 2.0));
    c.y *= 0.86;
    float q = length(c) / size;
    float bead = smoothstep(1.0, 0.86, q) * step(0.88, r) * smoothstep(1.0, 0.8, life) * smoothstep(0.0, 0.03, life);
    // Each is a little lens: the whole view stands on its head in it, bright below and dark round the rim.
    uv = clamp(uv - c / wide * bead * 7.0, 0.002, 0.998);
    drop = bead * (0.55 * smoothstep(0.6, 1.0, q) + 0.3 * c.y / size - 0.12);
  }
  vec4 here = texture2D(map, uv);
  float z = texture2D(depth, uv).r;
  vec4 p = back * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0);
  vec2 v = (uv - (p.xy / p.w * 0.5 + 0.5)) * blur * smoothstep(0.02, 0.6, here.a);
  float l = length(v);
  v *= min(1.0, 0.024 / max(l, 1e-5));
  vec3 col = here.rgb; float w = 1.0;
  if (l > 0.0004) {
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
    for (int i = 0; i < 14; i++) {
      vec4 s = texture2D(map, uv + v * ((float(i) + 0.5 + j) / 14.0 - 0.5));
      // The player's own car is marked with no alpha, and never smears into the road.
      col += s.rgb * s.a; w += s.a;
    }
    col /= w;
  }
  col *= 1.0 - drop;
  vec2 q = uv - 0.5;
  col += texture2D(bloom, uv).rgb * 0.085;
  // Light in the air needs air to be in: none of it falls on what is at arm's length.
  col += texture2D(shafts, uv).rgb * sunColor * (1.0 - exp(-max(0.0, close / max(1.0 - z, 1e-5) - 2.0) * 0.022));
  // The mirror hung at the top of the screen: x, y, half width, half height.
  float edge = 0.0; float behind = 0.0;
  if (glass.z > 0.0) {
    vec2 m = (vUv - glass.xy) * res; vec2 b = glass.zw * res; float r = b.y * 0.42;
    float away = length(max(abs(m) - b + r, 0.0)) - r;
    behind = smoothstep(0.7, -0.7, away);
    edge = smoothstep(0.8 + b.y * 0.12, b.y * 0.12 - 0.8, away) * (1.0 - behind);
    col = mix(col, texture2D(rear, vec2(0.5) + m / b * 0.5).rgb * 1.05, behind) * (1.0 - 0.94 * edge);
  }
  col *= exposure * (1.0 + flash);
  col = film(col);
  float g = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(g), col, grade.x);
  col *= vec3(1.0 + grade.y, 1.0, 1.0 - grade.y);
  // Cool shadows, a touch of contrast.
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);
  col += vec3(-0.002, 0.0, 0.003) * (1.0 - g);
  col *= 1.0 - dot(q, q) * (0.42 + 0.25 * rush) * (1.0 - behind);
  col = mix(col * 12.92, 1.055 * pow(max(col, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  col += (fract(sin(dot(gl_FragCoord.xy + time * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.022;
  gl_FragColor = vec4(col * fade, 1.0);
}`;

export interface Post {
  size(w: number, h: number): void;
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, o: { time: number; dt: number; rush: number; flash: number; fade: number; blur: number; glass?: THREE.Vector4 | null }): void;
  sky(sky: SkyRig, wet: boolean): void;
  /** Forget the last frame, after a cut. */
  cut(): void;
  dispose(): void;
}

export function createPost(renderer: THREE.WebGLRenderer, samples: number, fancy: boolean, rear: THREE.Texture): Post {
  const LEVELS = 5;
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
  target.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const half = (): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  const chain = Array.from({ length: LEVELS }, half);
  const shaftTarget = half();
  const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}): THREE.ShaderMaterial =>
    new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
  const down = pass(DOWN, { map: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
  const up = pass(UP, { map: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
  const shaft = pass(SHAFT, { depth: { value: target.depthTexture }, sun: { value: new THREE.Vector2() }, amount: { value: 0 }, aspect: { value: 1 } });
  const last = pass(FINAL, {
    map: { value: target.texture }, depth: { value: target.depthTexture }, bloom: { value: chain[0].texture }, shafts: { value: shaftTarget.texture },
    back: { value: new THREE.Matrix4() }, blur: { value: 1 }, sunColor: { value: new THREE.Color() }, grade: { value: new THREE.Vector2(1, 0) },
    exposure: { value: 1 }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }, flash: { value: 0 }, rush: { value: 0 }, wet: { value: 0 }, fade: { value: 1 },
    rear: { value: rear }, glass: { value: new THREE.Vector4() }, close: { value: 0.1 }
  });
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const mesh = new THREE.Mesh(tri, down);
  mesh.frustumCulled = false;
  const stage = new THREE.Scene();
  stage.add(mesh);
  const flat = new THREE.Camera();
  const draw = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, clear = true): void => {
    mesh.material = m;
    renderer.setRenderTarget(to);
    renderer.autoClear = clear;
    renderer.render(stage, flat);
    renderer.autoClear = true;
  };

  const was = new THREE.Matrix4();
  const now = new THREE.Matrix4();
  let fresh = true;
  const sun = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  let shine = 0;
  return {
    size(w, h) {
      target.setSize(w, h);
      chain.forEach((c, k) => c.setSize(Math.max(2, w >> (k + 1)), Math.max(2, h >> (k + 1))));
      shaftTarget.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
      last.uniforms.res.value.set(w, h);
      shaft.uniforms.aspect.value = w / h;
      fresh = true;
    },
    sky(s, wet) {
      sun.copy(s.sun);
      shine = wet ? 0 : 0.36;
      last.uniforms.sunColor.value.copy(s.sunColor);
      last.uniforms.grade.value.set(...s.mood.grade);
      last.uniforms.exposure.value = s.mood.exposure;
      last.uniforms.wet.value = wet ? 1 : 0;
    },
    cut() {
      fresh = true;
    },
    render(scene, camera, o) {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (fresh) was.copy(now);
      fresh = false;
      last.uniforms.back.value.copy(now).invert().premultiply(was);
      was.copy(now);
      // The shutter is open for the same time whatever the frame rate.
      last.uniforms.blur.value = o.dt > 0 ? Math.min(1.6, (1 / 60 / Math.max(o.dt, 1 / 240)) * 0.5) * o.blur : 0;

      chain.forEach((c, k) => {
        const from = k ? chain[k - 1] : target;
        down.uniforms.map.value = from.texture;
        down.uniforms.px.value.set(1 / from.width, 1 / from.height);
        down.uniforms.first.value = k ? 0 : 1;
        draw(down, c);
      });
      for (let k = LEVELS - 1; k > 0; k--) {
        up.uniforms.map.value = chain[k].texture;
        up.uniforms.px.value.set(1 / chain[k].width, 1 / chain[k].height);
        draw(up, chain[k - 1], false);
      }
      p.copy(sun).multiplyScalar(1000).add(camera.position).project(camera);
      camera.getWorldDirection(ahead);
      const facing = ahead.dot(sun);
      shaft.uniforms.amount.value = fancy ? shine * Math.max(0, facing) ** 3 : 0;
      shaft.uniforms.sun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
      if (fancy) draw(shaft, shaftTarget);

      last.uniforms.time.value = o.time % 100;
      last.uniforms.rush.value = o.rush;
      last.uniforms.flash.value = o.flash;
      last.uniforms.fade.value = o.fade;
      last.uniforms.close.value = camera.near;
      if (o.glass) last.uniforms.glass.value.copy(o.glass);
      else last.uniforms.glass.value.set(0, 0, 0, 0);
      draw(last, null);
    },
    dispose() {
      target.depthTexture?.dispose();
      for (const t of [target, shaftTarget, ...chain]) t.dispose();
      for (const m of [down, up, shaft, last]) m.dispose();
      tri.dispose();
    }
  };
}
