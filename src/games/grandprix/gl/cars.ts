/** The field: one modelled car dressed sixteen ways, leaning, steering and spinning its wheels. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Assets, CarPart } from './assets';
import type { Surfaces } from './materials';
import { paintLivery } from './livery';
import { TEAMS } from '../teams';
import type { Entry, Racer } from '../race';
import { groundY, sampleAt, type Track } from '../track';
import { clamp } from '../../engine/math';

const FRONT = { x: 1.42, z: 0.86, y: 0.325 };
const REAR = { x: -1.5, z: 0.8, y: 0.335 };

/** Colour, roughness, metalness of everything that is not team paint. */
const LOOK: Record<string, [number, number, number, number, number]> = {
  carbon: [0.016, 0.016, 0.018, 0.38, 0], dark: [0.004, 0.004, 0.004, 0.9, 0], metal: [0.42, 0.42, 0.44, 0.33, 0.9],
  lamp: [0.4, 0.004, 0.004, 0.3, 0], glass: [0.02, 0.026, 0.03, 0.06, 0.2], mirror: [0.8, 0.85, 0.9, 0.05, 1],
  tyre: [0.021, 0.021, 0.022, 0.8, 0], rim: [0.6, 0.6, 0.62, 0.3, 0.85], suit: [0.5, 0.03, 0.03, 0.85, 0],
  visor: [0.02, 0.015, 0.03, 0.06, 0.7]
};

/** Merges the parts that are not `skip`, with their colours and finishes in the vertices. */
function merge(parts: CarPart[], skip: string[], tint: Record<string, THREE.Color> = {}): THREE.BufferGeometry | null {
  const list: THREE.BufferGeometry[] = [];
  for (const { geometry, material } of parts) {
    if (skip.includes(material)) continue;
    const look = LOOK[material] ?? LOOK.carbon;
    const g = geometry.clone();
    g.deleteAttribute('uv');
    const n = g.getAttribute('position').count;
    const ao = g.getAttribute('color');
    const col = new Float32Array(n * 3);
    const fin = new Float32Array(n * 2);
    const c = tint[material];
    for (let i = 0; i < n; i++) {
      const o = ao && material !== 'mirror' ? ao.getX(i) : 1;
      col[i * 3] = (c ? c.r : look[0]) * o;
      col[i * 3 + 1] = (c ? c.g : look[1]) * o;
      col[i * 3 + 2] = (c ? c.b : look[2]) * o;
      fin[i * 2] = look[3];
      fin[i * 2 + 1] = look[4];
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aFin', new THREE.BufferAttribute(fin, 2));
    list.push(g);
  }
  return list.length ? mergeGeometries(list) : null;
}

export interface CarView {
  root: THREE.Group;
  near: THREE.Group;
  far: THREE.Group;
  driver: THREE.Object3D;
  spin: number;
  roll: number;
  pitch: number;
  jolt: number;
}

export interface Fleet {
  group: THREE.Group;
  views: CarView[];
  /** `zoom` is the lens against a normal one: through a long lens a far car is a close one. */
  update(cars: Racer[], dt: number, eye: THREE.Vector3, zoom?: number): void;
  /** The best lap's car, or null to hide it. */
  ghost(at: { x: number; y: number; z: number; a: number } | null): void;
  dispose(): void;
}

export function createFleet(t: Track, assets: Assets, mats: Surfaces, entries: Entry[], player: number, detail: number): Fleet {
  const group = new THREE.Group();
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T): T => {
    made.push(o);
    return o;
  };
  const part = (name: string): CarPart[] => assets.car.get(name) ?? [];
  const paintOf = (name: string): THREE.BufferGeometry | undefined => part(name).find(p => p.material === 'paint')?.geometry;

  const trim = { near: keep(merge(part('body'), ['paint'])!), far: keep(merge(part('body_far'), ['paint'])!) };
  const wheels = {
    front: keep(merge(part('wheel_front'), [])!), rear: keep(merge(part('wheel_rear'), [])!),
    frontFar: keep(merge(part('wheel_front_far'), [])!), rearFar: keep(merge(part('wheel_rear_far'), [])!)
  };
  const wheel = keep(merge(part('steer'), [])!);
  const finish = (still: boolean): THREE.MeshStandardMaterial =>
    keep(mats.car(new THREE.MeshStandardMaterial({ name: 'trim', vertexColors: true, side: THREE.DoubleSide }), true, still));
  const trimMat = finish(false);
  const trimMine = finish(true);

  const shadow = keep(contactShadow());
  const shadowMat = keep(new THREE.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const shadowGeo = keep(new THREE.PlaneGeometry(5.6, 2.9).rotateX(-Math.PI / 2));

  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast = true): THREE.Mesh => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = cast;
    o.receiveShadow = true;
    return o;
  };

  const views = entries.map((e, k): CarView => {
    const mine = k === player;
    const team = TEAMS[e.team];
    const map = keep(paintLivery(team, e.driver.number, mine ? detail * 2 : detail));
    const paint = keep(
      mats.car(new THREE.MeshPhysicalMaterial({ name: 'paint', map, vertexColors: true, roughness: 0.34, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.035, side: THREE.DoubleSide }), false, mine)
    );
    const trims = mine ? trimMine : trimMat;
    const root = new THREE.Group();
    root.rotation.order = 'YZX';
    const near = new THREE.Group();
    const far = new THREE.Group();
    near.add(mesh(paintOf('body')!, paint), mesh(trim.near, trims));
    far.add(mesh(paintOf('body_far')!, paint, false), mesh(trim.far, trims, false));

    // Helmet and overalls wear the driver's own colours.
    const suit = new THREE.Color(team.livery === 'chevron' ? team.second : team.base);
    const lid = keep(helmet(e.driver.helmet));
    const shell = keep(mats.car(new THREE.MeshPhysicalMaterial({ name: 'lid', map: lid, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 }), false, mine));
    const crew = (name: string): THREE.Group => {
      const g = new THREE.Group();
      const rest = merge(part(name), ['helmet'], { suit });
      if (rest) g.add(mesh(keep(rest), trims, false));
      const own = part(name).find(p => p.material === 'helmet');
      if (own) g.add(mesh(keep(wrapHelmet(own.geometry)), shell, false));
      return g;
    };
    const driver = crew('driver');
    near.add(driver, mesh(wheel, trims, false));
    far.add(crew('driver_far'));

    for (const [g, lod] of [[near, false], [far, true]] as const) {
      for (const [spec, geo] of [[FRONT, lod ? wheels.frontFar : wheels.front], [REAR, lod ? wheels.rearFar : wheels.rear]] as const) {
        for (const s of [1, -1]) {
          const hub = new THREE.Group();
          hub.name = spec === FRONT ? 'front' : 'rear';
          hub.position.set(spec.x, spec.y, spec.z * s);
          const w = mesh(geo, trims, !lod);
          w.name = 'wheel';
          w.rotation.order = 'YZX';
          // Modelled with its face to the left of the car.
          w.rotation.y = s > 0 ? Math.PI : 0;
          hub.add(w);
          g.add(hub);
        }
      }
    }
    const blot = new THREE.Mesh(shadowGeo, shadowMat);
    blot.position.y = 0.025;
    blot.renderOrder = 1;
    root.add(near, far, blot);
    group.add(root);
    return { root, near, far, driver, spin: 0, roll: 0, pitch: 0, jolt: 0 };
  });

  const ghostMat = keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 p = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix*p; }',
    fragmentShader: 'varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0-abs(dot(normalize(vN),normalize(vV))),1.6); gl_FragColor = vec4(vec3(0.25,0.75,1.0)*(0.08+0.75*f),1.0); }'
  }));
  const spirit = new THREE.Group();
  spirit.add(new THREE.Mesh(paintOf('body_far'), ghostMat));
  for (const [spec, geo] of [[FRONT, wheels.frontFar], [REAR, wheels.rearFar]] as const) {
    for (const s of [1, -1]) {
      const w = new THREE.Mesh(geo, ghostMat);
      w.position.set(spec.x, spec.y, spec.z * s);
      if (s > 0) w.rotation.y = Math.PI;
      spirit.add(w);
    }
  }
  spirit.visible = false;
  group.add(spirit);

  const f = new THREE.Vector3();
  const r = new THREE.Vector3();
  const u = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const lean = new THREE.Quaternion();
  const tilt = new THREE.Euler();
  return {
    group, views,
    update(cars, dt, eye, zoom = 1) {
      cars.forEach((c, k) => {
        const v = views[k];
        const i = c.place.i;
        // The road under the car: slopes read across its own length and width.
        const along = Math.atan2(t.tz[i], t.tx[i]);
        const turn = c.a - along;
        const grade = sampleAt(t, t.grade, c.place.s);
        const fall = (groundY(t, c.place.s, c.place.d + 0.7) - groundY(t, c.place.s, c.place.d - 0.7)) / 1.4;
        const cos = Math.cos(turn);
        const sin = Math.sin(turn);
        f.set(Math.cos(c.a), grade * cos + fall * sin, Math.sin(c.a)).normalize();
        r.set(-Math.sin(c.a), -grade * sin + fall * cos, Math.cos(c.a));
        u.crossVectors(r, f).normalize();
        r.crossVectors(f, u);
        basis.makeBasis(f, u, r);
        v.root.quaternion.setFromRotationMatrix(basis);
        const rough = c.surface === 'road' ? 0.0015 : c.surface === 'kerb' ? 0.014 : 0.03;
        v.jolt += ((Math.random() - 0.5) * 2 * rough * clamp(c.vx / 40, 0, 1.4) - v.jolt) * Math.min(1, dt * 40);
        v.root.position.set(c.x, c.y + v.jolt, c.z);
        v.roll += (clamp(c.ay * 0.0011, -0.035, 0.035) - v.roll) * Math.min(1, dt * 9);
        v.pitch += (clamp(c.ax * 0.0008, -0.022, 0.012) - v.pitch) * Math.min(1, dt * 9);
        v.spin -= (c.vx * dt) / FRONT.y;
        const dist = eye.distanceTo(v.root.position);
        // Some slack either way, or a car at the limit would swap models back and forth.
        const close = dist * zoom < (v.near.visible ? 44 : 38) || k === player;
        v.near.visible = close;
        v.far.visible = !close;
        const body = close ? v.near : v.far;
        lean.setFromEuler(tilt.set(v.roll, 0, v.pitch));
        for (const o of body.children) {
          if (o.name === 'front' || o.name === 'rear') {
            if (o.name === 'front') o.rotation.y = -c.steer * 0.2 * (k === player ? 1 : 0.8);
            const w = o.children[0];
            w.rotation.z = w.rotation.y ? -v.spin : v.spin;
          } else o.quaternion.copy(lean);
        }
      });
    },
    ghost(at) {
      spirit.visible = Boolean(at);
      if (at) {
        spirit.position.set(at.x, at.y, at.z);
        spirit.rotation.y = -at.a;
      }
    },
    dispose() {
      for (const o of made) o.dispose();
    }
  };
}

/** Longitude and latitude round the helmet's own middle. */
function wrapHelmet(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = source.clone();
  g.computeBoundingBox();
  const c = g.boundingBox!.getCenter(new THREE.Vector3());
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - c.x;
    const y = p.getY(i) - c.y;
    const z = p.getZ(i) - c.z;
    uv[i * 2] = Math.abs(Math.atan2(z, x)) / Math.PI;
    uv[i * 2 + 1] = 0.5 + Math.asin(clamp(y / (Math.hypot(x, y, z) || 1), -1, 1)) / Math.PI;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.deleteAttribute('color');
  return g;
}

function helmet([shell, stripe]: [string, string]): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = shell;
  g.fillRect(0, 0, 128, 256);
  g.fillStyle = stripe;
  g.fillRect(0, 78, 128, 17);
  g.fillRect(0, 160, 128, 15);
  g.beginPath();
  g.moveTo(74, 95);
  g.lineTo(104, 95);
  g.lineTo(84, 160);
  g.lineTo(54, 160);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function contactShadow(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  // Alpha only: a soft body with a darker patch under each tyre.
  const soft = (x: number, y: number, rx: number, ry: number, a: number): void => {
    g.save();
    g.translate(x, y);
    g.scale(rx, ry);
    const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    f.addColorStop(0, `rgba(0,0,0,${a})`);
    f.addColorStop(0.55, `rgba(0,0,0,${a * 0.72})`);
    f.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = f;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  const X = (m: number): number => 128 + (m / 5.6) * 256;
  const Y = (m: number): number => 64 + (m / 2.9) * 128;
  for (const x of [-1.2, -0.4, 0.3, 1]) soft(X(x), 64, 50, 38, 0.62);
  soft(X(2.1), 64, 22, 40, 0.4);
  for (const [x, z] of [[1.42, 0.86], [1.42, -0.86], [-1.5, 0.8], [-1.5, -0.8]]) soft(X(x), Y(z), 20, 14, 0.9);
  return new THREE.CanvasTexture(c);
}
