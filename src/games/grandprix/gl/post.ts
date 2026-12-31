/**
 * The camera's side of the picture: motion blur from the depth buffer, bloom,
 * light shafts, a film curve and a grade. The scene is drawn once, in linear
 * light, into a multisampled half-float target; everything here is screen-space.
 */
import * as THREE from 'three';
import { MIRRORED } from '../layout';
import { wakeOf } from './camera';
import type { SkyRig } from './sky';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Only the corner of the scene's target that is drawn holds this frame, and what is beside it is an old one: this finds a place in the picture there. */
const PART = 'uniform vec2 part; uniform vec2 rim; vec2 held(vec2 u) { return min(u, rim) * part; }';

const DOWN = /* glsl */ `
varying vec2 vUv; uniform sampler2D map; uniform vec2 px; uniform float first; ${PART}
vec3 at(vec2 o) { vec3 c = min(texture2D(map, held(vUv + o * px)).rgb, vec3(40.0)); return c; }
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
varying vec2 vUv; uniform sampler2D depth; uniform vec2 sun; uniform float amount; uniform float aspect; ${PART}
void main() {
  vec2 d = sun - vUv; float s = 0.0;
  float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  for (int i = 0; i < 28; i++) {
    vec2 p = vUv + d * (float(i) + j) / 28.0;
    vec2 q = (p - sun) * vec2(aspect, 1.0);
    s += step(0.99999, texture2D(depth, held(p)).r) * exp(-dot(q, q) * 14.0);
  }
  gl_FragColor = vec4(vec3(s / 28.0 * amount), 1.0);
}`;

const FINAL = /* glsl */ `
varying vec2 vUv;
uniform sampler2D map; uniform sampler2D depth; uniform sampler2D bloom; uniform sampler2D shafts;
uniform mat4 back; uniform float blur; uniform vec3 sunColor; uniform vec2 grade; uniform float exposure;
uniform vec2 res; uniform float flash; uniform float rush; uniform float fade;
uniform sampler2D rear; uniform vec4 glass; uniform float close; uniform sampler2D lens; uniform sampler2D soft; ${PART}
#ifdef HEAT
uniform vec4 heat; uniform float time; const float TAU = 6.2831853;
#endif
vec3 film(vec3 x) {
  // Narkowicz's fit of the ACES curve, with the shoulder eased for skies.
  x *= 0.78;
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
/** How bright it will look, near enough, while it is still light: a lamp is no more of an edge than white paint. */
float seen(vec3 c) { float l = dot(min(c, vec3(8.0)), vec3(0.3, 0.6, 0.1)); return l / (0.5 + l); }
/**
 * Light is mixed along an edge as the eye will have it: added up as it is, a tenth of something bright already looks like half of it, and the
 * softened edge still goes in steps. The one way and back again.
 */
vec3 level(vec2 u) { vec3 c = min(texture2D(map, held(u)).rgb, vec3(16.0)); return c / (0.25 + max(c.r, max(c.g, c.b))); }
vec3 unlevel(vec3 c) { return c * 0.25 / max(1.0 - max(c.r, max(c.g, c.b)), 0.01); }
/**
 * The steps taken off an edge (after Lottes' FXAA): where the four corners of a pixel differ, it is read again along the way the edge runs.
 * What moves needs none of it, for the smear along an edge does the same. It costs no pass and no memory.
 */
vec3 eased(vec2 u, vec3 mid) {
  vec2 o = 1.0 / (res * part);
  float a = seen(texture2D(map, held(u + vec2(-0.5, -0.5) * o)).rgb), b = seen(texture2D(map, held(u + vec2(0.5, -0.5) * o)).rgb);
  float c = seen(texture2D(map, held(u + vec2(-0.5, 0.5) * o)).rgb), d = seen(texture2D(map, held(u + vec2(0.5, 0.5) * o)).rgb), m = seen(mid);
  float lo = min(m, min(min(a, b), min(c, d))), hi = max(m, max(max(a, b), max(c, d)));
  if (hi - lo < max(0.012, hi * 0.08)) return mid;
  vec2 way = vec2(c + d - a - b, a + c - b - d);
  way = clamp(way / (min(abs(way.x), abs(way.y)) + max((a + b + c + d) * 0.03125, 0.0078)), -8.0, 8.0) * o;
  vec3 near = 0.5 * (level(u - way / 6.0) + level(u + way / 6.0));
  vec3 wide = near * 0.5 + 0.25 * (level(u - way * 0.5) + level(u + way * 0.5));
  near = unlevel(near); wide = unlevel(wide);
  // Reaching past the end of the edge would bring in something else.
  float l = seen(wide);
  return l < lo || l > hi ? near : wide;
}
void main() {
  vec2 uv = vUv;
#ifdef HEAT
  // The air over an engine that stands and runs: what is behind it wavers, by a pixel or two and no more, or every bright edge in it comes apart. Slow, smooth waves that go up.
  if (heat.w > 0.0) {
    vec2 h = (uv - heat.xy) * vec2(res.x / res.y, 1.0) / heat.z;
    float much = (1.0 - smoothstep(0.25, 1.0, length(vec2(h.x, h.y * 0.62 - 0.25)))) * smoothstep(-0.12, 0.3, h.y);
    if (much > 0.0 && texture2D(depth, held(uv)).r > heat.w) {
      float up = h.y * 2.6 - time * 0.9;
      vec2 off = vec2(sin(TAU * up + h.x * 7.0) + 0.6 * sin(TAU * up * 1.7 - h.x * 11.0 + 2.0), 0.5 * sin(TAU * (up * 0.8 + h.x * 1.3))) * vec2(res.y / res.x, 1.0) * 0.0013 * much;
      // Never the car itself, drawn into the air beside it.
      if (texture2D(depth, held(uv + off)).r > heat.w) uv += off;
    }
  }
#endif
  // Even all over and never the same beside itself, and it needs no more of a number than a phone has.
  float stir = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec4 here = texture2D(map, held(uv));
  float z = texture2D(depth, held(uv)).r;
  vec4 p = back * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0);
  vec2 v = (uv - (p.xy / p.w * 0.5 + 0.5)) * blur * smoothstep(0.02, 0.6, here.a);
  // How long it is on the screen, and no longer than the looks there are can fill, or what stands on end by the road comes out as a comb.
  float l = length(v * res), most = min(0.024 / max(length(v), 1e-5) * l, LOOKS * GAP * FILL);
  v *= min(1.0, most / max(l, 1e-3));
  l = min(l, most);
  vec3 col = here.rgb;
  if (l > 1.2) {
    float w = 1.0;
    // Each pixel looks a little to one side of where the next one does, which hides the steps between the looks; by more than a pixel or so it draws steps of its own.
    float j = (stir - 0.5) * STIR;
    // As many looks as the smear is long: a short one needs few.
    float n = clamp(ceil(l / GAP), 4.0, LOOKS);
    for (int i = 0; i < 14; i++) {
      if (float(i) >= n) break;
      vec4 s = texture2D(map, held(uv + v * ((float(i) + 0.5 + j) / n - 0.5)));
      // The player's own car is marked with no alpha, and never smears into the road.
      col += s.rgb * s.a; w += s.a;
    }
    col /= w;
    // The figures on the dash are a few pixels tall, and their strokes no edges to be smoothed: mirrorGlass marks them with a hundredth.
  } else if (abs(here.a - 0.01) > 0.004) col = eased(uv, col);
#ifdef RAIN
  {
    // Laid over the picture and not bent out of it, or the edge of a drop drags half the view through a pixel and lights up like a soap bubble.
    vec4 bead = texture2D(lens, uv);
    vec2 into = uv + bead.xy / max(bead.w, 0.004) * vec2(res.y / res.x, 1.0);
    // A whole view in a few pixels: out of a small, soft copy of it, or the trunks and crowns of a dark wood come out as black splinters.
    vec2 a = clamp(dFdx(into), -0.02, 0.02) * 2.0, b = clamp(dFdy(into), -0.02, 0.02) * 2.0;
    vec3 view = min(textureGrad(soft, clamp(into, 0.01, 0.99), a, b).rgb, vec3(4.0));
    col = mix(col, view * (1.0 - bead.z / max(bead.w, 0.004)), min(bead.w, 1.0) * step(0.004, bead.w));
  }
#endif
  vec2 q = uv - 0.5;
  col += texture2D(bloom, uv).rgb * BLOOM;
#ifdef SHAFTS
  // Light in the air needs air to be in: none of it falls on what is at arm's length.
  col += texture2D(shafts, uv).rgb * sunColor * (1.0 - exp(-max(0.0, close / max(1.0 - z, 1e-5) - 2.0) * 0.022));
#endif
  // The mirror hung at the top of the screen: x, y, half width, half height.
  float edge = 0.0; float behind = 0.0;
  if (glass.z > 0.0) {
    vec2 m = (vUv - glass.xy) * res; vec2 b = glass.zw * res; float r = b.y * 0.42;
    float away = length(max(abs(m) - b + r, 0.0)) - r;
    behind = (1.0 - smoothstep(-0.7, 0.7, away));
    edge = (1.0 - smoothstep(b.y * 0.12 - 0.8, b.y * 0.12 + 0.8, away)) * (1.0 - behind);
    vec2 p = m / b;
    col = mix(col, texture2D(rear, ${MIRRORED}).rgb * 1.05, behind) * (1.0 - 0.94 * edge);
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
  // Only enough to hide the steps in a sky, and always the same: grain that is new in every frame is a picture that never holds still.
  col += (stir - 0.5) / 200.0;
  gl_FragColor = vec4(col * fade, 1.0);
}`;

/** How many can be on the lens at once. */
const BEADS = 110;

/**
 * Rain on the lens. Every drop is its own: it lands somewhere new, sits while the car is slow, and as the wind rises runs
 * out from the middle with a tail behind it until it has spent itself. Drawn small, as how far each part of the picture is
 * bent (xy, in screen heights) and darkened (z), which the last pass reads once.
 */
function createDrops(): { mesh: THREE.Scene; step(dt: number, rush: number, aspect: number, seated: boolean, wiped: number, wake: number): void; clear(): void; dispose(): void } {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  const lot = (): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(BEADS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const [spot, form] = [lot(), lot()];
  g.setAttribute('aSpot', spot);
  g.setAttribute('aForm', form);
  g.instanceCount = 0;
  const look = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, uniforms: { aspect: { value: 1 } },
    // aSpot: where, and which way it runs. aForm: radius, how many radii of tail, which drop, how much of it is left.
    vertexShader: /* glsl */ `attribute vec4 aSpot; attribute vec4 aForm; uniform float aspect; varying vec2 vQ; varying vec4 vForm; varying vec2 vWay;
      void main() {
        vQ = vec2(position.x > 0.0 ? 1.2 : -1.2 - aForm.y, position.y * 1.2); vForm = aForm; vWay = aSpot.zw;
        vec2 p = (vWay * vQ.x + vec2(-vWay.y, vWay.x) * vQ.y) * aForm.x;
        gl_Position = vec4((aSpot.xy + p / vec2(aspect, 1.0)) * 2.0 - 1.0, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `varying vec2 vQ; varying vec4 vForm; varying vec2 vWay;
      void main() {
        // No drop is round: surface tension pulls each its own way.
        float turn = atan(vQ.y, vQ.x), s = vForm.z;
        float r = length(vQ) / (1.0 + 0.07 * sin(turn * 2.0 + s) + 0.05 * sin(turn * 3.0 + s * 2.3));
        float along = clamp(-vQ.x / (1.0 + vForm.y), 0.0, 1.0), wide = 0.86 * pow(1.0 - along, 0.55) * (1.0 + 0.10 * sin(vQ.x * 2.3 + s));
        float tail = vForm.y > 0.05 && vQ.x < 0.0 ? abs(vQ.y) / max(wide, 0.02) : 9.0;
        r = min(r, tail);
        float cover = (1.0 - smoothstep(0.74, 1.0, r)) * vForm.w * (tail < 1.0 ? mix(1.0, 0.45, along) : 1.0);
        if (cover < 0.004) discard;
        vec2 q = vec2(max(vQ.x, -1.0), vQ.y);
        vec2 up = vWay * q.x + vec2(-vWay.y, vWay.x) * q.y;
        // A little lens: the whole view stands on its head in it, bright below and dark round the rim.
        float shade = 0.42 * smoothstep(0.45, 1.0, r) + 0.24 * up.y - 0.10;
        gl_FragColor = vec4(-up * vForm.x * 5.0, shade, cover);
      }`
  });
  const mesh = new THREE.Mesh(g, look);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  interface Drop { x: number; y: number; r: number; age: number; last: number; seed: number; hold: number; speed: number; wayX: number; wayY: number }
  let drops: Drop[] = [];
  let due = 0;
  let sat = false;
  let fresh = true;
  const land = (seat: boolean, wake = 0): Drop => {
    // Mostly fine spatter, and now and then a fat one. From the seat they are on the visor, and only over the road and sky.
    let fat = Math.random() < 0.3 + 0.2 * wake;
    const [x, y] = [Math.random(), seat ? 0.62 + Math.random() * 0.4 : Math.random()];
    // Never a fat one over the road ahead, where the next corner is.
    if (Math.abs(x - 0.5) < 0.17 && y > 0.34 && y < 0.72) fat = false;
    return {
      x, y, r: fat ? 0.009 + Math.random() ** 2 * 0.013 : 0.0022 + Math.random() * 0.0042,
      age: 0, last: fat ? 2 + Math.random() * 3 : 1 + Math.random() * 2.4, seed: Math.random() * 40, hold: Math.random() * 0.7, speed: 0, wayX: 0, wayY: -1
    };
  };
  return {
    mesh: scene,
    step(dt, rush, aspect, seated, wiped, wake) {
      if (seated !== sat) fresh = true;
      sat = seated;
      // Behind somebody it is their spray as well as the sky's: twice as much, and fatter.
      const rate = 13 + 14 * rush + 27 * wake * Math.min(1, rush * 2);
      if (fresh) {
        // A lens that has been out in it for a while, not one just wiped.
        drops = Array.from({ length: 30 }, () => {
          const d = land(seated);
          d.age = Math.random() * d.last * 0.7;
          return d;
        });
        due = 0;
        fresh = false;
      }
      for (due += dt * rate; due > 1; due--) if (drops.length < BEADS) drops.push(land(seated, wake));
      // Some dozens of them in every frame, so nothing is made for one here, and those that are left close up.
      const my = seated ? 0.3 : 0.44;
      let n = 0;
      for (let q = 0; q < drops.length; q++) {
        const d = drops[q];
        d.age += dt;
        // Under the hand, or where it has been.
        if (wiped && (wiped > 0 ? 1 - d.x < wiped : d.x < -wiped)) continue;
        const ox = (d.x - 0.5) * aspect, oy = d.y - my;
        const off = Math.hypot(ox, oy) || 1e-3;
        // The wind has to get hold of it first, and a fat one goes sooner. Standing still, the fat ones creep down.
        const blow = clamp01((d.age - d.hold) * 3) * Math.max(0, rush - 0.12) ** 1.5 * (0.35 + off) * (0.4 + d.r * 70);
        const sag = d.r > 0.014 ? 0.03 * (1 - Math.min(1, rush * 4)) * clamp01(d.age - 1) : 0;
        d.speed += (blow + sag - d.speed) * Math.min(1, dt * 6);
        const wx = (ox / off) * blow, wy = (oy / off) * blow - sag;
        const w = Math.hypot(wx, wy);
        if (w > 1e-4) {
          d.wayX = wx / w;
          d.wayY = wy / w;
        }
        d.x += (d.wayX * d.speed * dt) / aspect;
        d.y += d.wayY * d.speed * dt;
        d.r *= Math.exp(-dt * d.speed * 1.3);
        if (d.age > d.last || d.r < 0.0012 || d.x < -0.1 || d.x > 1.1 || d.y > 1.1 || d.y < (seated ? 0.6 : -0.1)) continue;
        spot.setXYZW(n, d.x, d.y, d.wayX, d.wayY);
        form.setXYZW(n, d.r, Math.min(7, d.speed * 9), d.seed, clamp01(d.age * 14) * clamp01((d.last - d.age) * 2.5));
        drops[n++] = d;
      }
      drops.length = n;
      g.instanceCount = n;
      look.uniforms.aspect.value = aspect;
      spot.needsUpdate = form.needsUpdate = true;
    },
    clear() {
      fresh = true;
    },
    dispose() {
      g.dispose();
      look.dispose();
    }
  };
}
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Light alone, with no alpha to it: half the memory, and as good for anything blurred. */
export const LIGHT = { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type } as const;

export interface Post {
  size(w: number, h: number): void;
  /** Draws the scene at this share of the size from the next frame on. Costs nothing: the targets stay as they are. */
  share(scale: number): void;
  /** Smooths with this many samples from the next frame on. The old target is let go of, so it is for a change of place and not for a race. */
  smooth(samples: number): void;
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, o: { time: number; dt: number; rush: number; flash: number; fade: number; blur: number; /** Under a roof: no rain on the lens, whatever it was compiled for. */ dry?: boolean; seated?: boolean; /** How much of the visor the hand has been over, from the right, or less than nought from the left. */ wiped?: number; glass?: THREE.Vector4 | null; /** Where hot air stands on the screen, how far it reaches in heights of it, and what is behind it by depth. */ heat?: THREE.Vector4 | null }): void;
  /** Before `size`, which makes what only the rain needs. */
  sky(sky: SkyRig, wet: boolean): void;
  /** Forget the last frame, after a cut. */
  cut(): void;
  dispose(): void;
}

export function createPost(renderer: THREE.WebGLRenderer, samples: number, fancy: boolean, rear: THREE.Texture, lite = false): Post {
  // A phone pays for every change of target and not only for what is drawn in it: there the bloom begins at a quarter and has three sizes, not five.
  const LEVELS = lite ? 3 : 5;
  const FIRST = lite ? 2 : 1;
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
  target.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const half = (light = true): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(4, 4, { ...(light ? LIGHT : { type: THREE.HalfFloatType }), depthBuffer: false });
  const chain = Array.from({ length: LEVELS }, () => half());
  const shaftTarget = half();
  const part = { value: new THREE.Vector2(1, 1) };
  const rim = { value: new THREE.Vector2(1, 1) };
  const whole = { value: new THREE.Vector2(1, 1) };
  const open = { value: new THREE.Vector2(2, 2) };
  let scale = 1;
  const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: Partial<THREE.ShaderMaterialParameters> = {}): THREE.ShaderMaterial =>
    new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
  const down = pass(DOWN, { map: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 }, part, rim });
  const up = pass(UP, { map: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
  const shaft = pass(SHAFT, { depth: { value: target.depthTexture }, sun: { value: new THREE.Vector2() }, amount: { value: 0 }, aspect: { value: 1 }, part, rim });
  const last = pass(FINAL, {
    map: { value: target.texture }, depth: { value: target.depthTexture }, bloom: { value: chain[0].texture }, shafts: { value: shaftTarget.texture },
    back: { value: new THREE.Matrix4() }, blur: { value: 1 }, sunColor: { value: new THREE.Color() }, grade: { value: new THREE.Vector2(1, 0) },
    exposure: { value: 1 }, res: { value: new THREE.Vector2(1, 1) }, flash: { value: 0 }, rush: { value: 0 }, fade: { value: 1 },
    rear: { value: rear }, glass: { value: new THREE.Vector4() }, close: { value: 0.1 }, lens: { value: null }, soft: { value: null }, heat: { value: new THREE.Vector4() }, time: { value: 0 }, part, rim
  }, { defines: { ...(lite ? { LOOKS: '8.0', GAP: '2.0', STIR: '0.35', FILL: '1.0', BLOOM: '0.14' } : { LOOKS: '14.0', GAP: '2.0', STIR: '0.8', FILL: '1.6', BLOOM: '0.085' }), ...(fancy ? { SHAFTS: '' } : {}), ...(lite ? {} : { HEAT: '' }) } });
  let rainy = false;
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

  /** One size smaller, or two with `far` 2. `bright`: only what is bright enough to bloom. */
  const halve = (from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, far: number, bright: boolean): void => {
    down.uniforms.map.value = from.texture;
    down.uniforms.part = from === target ? part : whole;
    down.uniforms.rim = from === target ? rim : open;
    down.uniforms.px.value.set(far / (from.width * down.uniforms.part.value.x), far / (from.height * down.uniforms.part.value.y));
    down.uniforms.first.value = bright ? 1 : 0;
    draw(down, to);
  };

  const drops = createDrops();
  const lens = half(false);
  last.uniforms.lens.value = lens.texture;
  /** The picture at a quarter and all the way down from there, for what is seen in a drop: only in the rain. */
  const soft = new THREE.WebGLRenderTarget(4, 4, { ...LIGHT, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  last.uniforms.soft.value = soft.texture;
  const none = new THREE.Color(0, 0, 0);
  const held = new THREE.Color();
  const from = new THREE.Vector3();
  /** Whether the lens has been wiped for a picture under a roof. */
  let wiped = false;
  const overLens = (work: () => void): void => {
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(held);
    renderer.setClearColor(none, 0);
    renderer.setRenderTarget(lens);
    work();
    renderer.setClearColor(held, alpha);
  };
  let wind = 0;
  const was = new THREE.Matrix4();
  const now = new THREE.Matrix4();
  let fresh = true;
  const sun = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  let shine = 0;
  /** Lays out the corner that is drawn. */
  const lay = (): void => {
    const w = Math.max(2, Math.round(target.width * scale));
    const h = Math.max(2, Math.round(target.height * scale));
    target.viewport.set(0, 0, w, h);
    target.scissor.set(0, 0, w, h);
    target.scissorTest = true;
    part.value.set(w / target.width, h / target.height);
    rim.value.set(1 - 0.5 / w, 1 - 0.5 / h);
  };
  return {
    share(s) {
      scale = s;
      lay();
    },
    smooth(n) {
      if (target.samples === n) return;
      target.samples = n;
      target.dispose();
    },
    size(w, h) {
      target.setSize(w, h);
      lay();
      chain.forEach((c, k) => c.setSize(Math.max(2, w >> (k + FIRST)), Math.max(2, h >> (k + FIRST))));
      shaftTarget.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
      const rain = rainy;
      lens.setSize(rain ? Math.max(2, w >> 1) : 2, rain ? Math.max(2, h >> 1) : 2);
      soft.setSize(rain ? Math.max(2, w >> 2) : 2, rain ? Math.max(2, h >> 2) : 2);
      last.uniforms.res.value.set(w, h);
      shaft.uniforms.aspect.value = w / h;
      fresh = true;
      wiped = false;
    },
    sky(s, wet) {
      sun.copy(s.sun);
      shine = wet ? 0 : 0.36;
      last.uniforms.sunColor.value.copy(s.sunColor);
      last.uniforms.grade.value.set(...s.mood.grade);
      last.uniforms.exposure.value = s.mood.exposure;
      if (wet !== rainy) {
        // Known before a circuit is shown, so it is compiled with everything else.
        rainy = wet;
        if (wet) last.defines.RAIN = '';
        else delete last.defines.RAIN;
        last.needsUpdate = true;
      }
    },
    cut() {
      fresh = true;
      drops.clear();
    },
    render(scene, camera, o) {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      // How fast the camera itself is going: beside the road the rain does not run.
      if (fresh) wind = 0;
      else if (o.dt > 0) wind += (Math.min(1, from.distanceTo(camera.position) / o.dt / 90) - wind) * (wind ? 0.2 : 1);
      from.copy(camera.position);
      if (fresh) was.copy(now);
      fresh = false;
      last.uniforms.back.value.copy(now).invert().premultiply(was);
      was.copy(now);
      // The shutter is open for the same time whatever the frame rate.
      last.uniforms.blur.value = o.dt > 0 ? Math.min(1.6, (1 / 60 / Math.max(o.dt, 1 / 240)) * 0.5) * o.blur : 0;

      // Four to one at the first step where it begins at a quarter, so it looks twice as far.
      chain.forEach((c, k) => halve(k ? chain[k - 1] : target, c, k ? 1 : FIRST, !k));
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

      if (rainy && o.dry) {
        if (!wiped) {
          drops.clear();
          overLens(() => renderer.clear());
        }
        wiped = true;
      } else if (rainy) {
        wiped = false;
        drops.step(Math.min(o.dt, 0.1), wind, last.uniforms.res.value.x / last.uniforms.res.value.y, Boolean(o.seated), o.seated ? o.wiped ?? 0 : 0, wakeOf(camera));
        overLens(() => renderer.render(drops.mesh, flat));
        halve(target, soft, 2, false);
      }
      last.uniforms.rush.value = o.rush;
      last.uniforms.flash.value = o.flash;
      last.uniforms.fade.value = o.fade;
      last.uniforms.close.value = camera.near;
      if (o.glass) last.uniforms.glass.value.copy(o.glass);
      else last.uniforms.glass.value.set(0, 0, 0, 0);
      if (o.heat) last.uniforms.heat.value.copy(o.heat);
      else last.uniforms.heat.value.set(0, 0, 0, 0);
      last.uniforms.time.value = o.time % 1000;
      draw(last, null);
    },
    dispose() {
      target.depthTexture?.dispose();
      for (const t of [target, shaftTarget, lens, soft, ...chain]) t.dispose();
      for (const m of [down, up, shaft, last]) m.dispose();
      tri.dispose();
      drops.dispose();
    }
  };
}
