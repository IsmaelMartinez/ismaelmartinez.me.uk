/** The field: one modelled car dressed sixteen ways, leaning, steering and spinning its wheels. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Assets, CarPart } from './assets';
import type { Surfaces } from './materials';
import { paintLivery } from './livery';
import { mirrorGlass, mirrorUv } from './mirror';
import { TEAMS } from '../teams';
import type { Entry, Racer } from '../race';
import { groundY, locate, sampleAt, type Place, type Track } from '../track';
import { WHEELS, type Part } from '../damage';
import { clamp } from '../../engine/math';
import { IDLE, REDLINE } from '../car';

const FRONT = { x: 1.42, z: 0.86, y: 0.325 };
const REAR = { x: -1.5, z: 0.8, y: 0.335 };

/** Colour, roughness, metalness of everything that is not team paint. */
const LOOK: Record<string, [number, number, number, number, number]> = {
  carbon: [0.016, 0.016, 0.018, 0.38, 0], dark: [0.004, 0.004, 0.004, 0.9, 0], metal: [0.42, 0.42, 0.44, 0.33, 0.9],
  nut: [0.62, 0.33, 0.03, 0.3, 0.75], stripe: [0.72, 0.52, 0.02, 0.7, 0], pad: [0.02, 0.02, 0.023, 0.95, 0],
  lamp: [0.4, 0.004, 0.004, 0.3, 0], glass: [0.02, 0.026, 0.03, 0.06, 0.2], mirror: [0.8, 0.85, 0.9, 0.05, 1],
  tyre: [0.021, 0.021, 0.022, 0.8, 0], rim: [0.6, 0.6, 0.62, 0.3, 0.85], suit: [0.5, 0.03, 0.03, 0.85, 0],
  visor: [0.02, 0.015, 0.03, 0.06, 0.7], glove: [0.045, 0.045, 0.05, 0.85, 0],
  disc: [0.05, 0.05, 0.055, 0.42, 0.35], white: [0.62, 0.62, 0.6, 0.8, 0], dash: [0.008, 0.008, 0.009, 0.2, 0]
};

/** Merges the parts that are not `skip`, with their colours and finishes in the vertices. `soften` lets light back into the baked shade. */
function merge(parts: CarPart[], skip: string[], tint: Record<string, THREE.Color> = {}, soften = 0): THREE.BufferGeometry | null {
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
      const o = ao && material !== 'mirror' ? ao.getX(i) + (1 - ao.getX(i)) * soften : 1;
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

/** How much of the way up the wheels hang back when the car is lifted off them. */
export const DROOP = 0.25;

export interface CarView {
  root: THREE.Group;
  near: THREE.Group;
  far: THREE.Group;
  /** The helmet, which is where the camera sits in the cockpit view. */
  head: THREE.Object3D;
  spin: number;
  roll: number;
  pitch: number;
  jolt: number;
  /** Which wings are on: 1 the front, 2 the rear. */
  whole: number;
  /** What the pit crew has done to it: raised it, taken wheels off, or a wing. */
  work: { lift: number; off: boolean[]; nose: boolean; tail: boolean } | null;
  /** The player's own hands follow the wheel; nobody else's can be seen to. */
  hands: ((steer: number) => void) | null;
  skins: { mesh: THREE.Mesh; kind: 'paint' | 'trim' | 'mine'; far: boolean }[];
  /** The tyre maker's name, on show until the wheels turn too fast to read it. */
  letters: THREE.Mesh[];
  /** 0 to 1: how hot the brakes are, which is how they glow, and how much of the countryside the car is wearing. */
  heat: number;
  glow: THREE.MeshStandardMaterial;
  dirt: { value: number }[];
  /** The body on its springs: how fast it is moving in roll and pitch. */
  sway: [number, number];
}

export interface Fleet {
  group: THREE.Group;
  views: CarView[];
  /** Wheels for the crew to carry. */
  spares: { front: THREE.BufferGeometry; rear: THREE.BufferGeometry; look: THREE.Material; letters: { front: THREE.BufferGeometry; rear: THREE.BufferGeometry; look: THREE.Material } };
  /** A new nose or tail in car k's paint, placed as it is on the car. */
  piece(name: 'nose' | 'tail', k: number): THREE.Group;
  /** `zoom` is the lens against a normal one: through a long lens a far car is a close one. */
  update(cars: Racer[], dt: number, eye: THREE.Vector3, zoom?: number): void;
  /** A part comes off and goes its own way. */
  shed(k: number, part: Part, from: Racer): void;
  /** The best lap's car, or null to hide it. */
  ghost(at: { x: number; y: number; z: number; a: number } | null): void;
  dispose(): void;
}

export function createFleet(t: Track, assets: Assets, mats: Surfaces, entries: Entry[], player: number, detail: number, rear: THREE.Texture): Fleet {
  const group = new THREE.Group();
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T): T => {
    made.push(o);
    return o;
  };
  const part = (name: string): CarPart[] => assets.car.get(name) ?? [];
  const paintOf = (name: string): THREE.BufferGeometry | undefined => part(name).find(p => p.material === 'paint')?.geometry;

  // The body with either wing, both or neither: one mesh each, made when first needed, so a whole car costs no extra draw.
  const bodies = new Map<string, THREE.BufferGeometry>();
  const bodyOf = (kind: 'paint' | 'trim' | 'mine', whole: number, far: boolean): THREE.BufferGeometry => {
    const key = `${kind}${whole}${far}`;
    let geo = bodies.get(key);
    if (!geo) {
      const names = ['body', ...(whole & 1 ? ['nose'] : []), ...(whole & 2 ? ['tail'] : [])].map(q => (far ? `${q}_far` : q));
      const list = names.map(q => (kind === 'paint' ? paintOf(q) : merge(part(q), kind === 'mine' ? ['paint', 'mirror', 'dash'] : ['paint']))).filter(q => q !== undefined && q !== null);
      bodies.set(key, (geo = keep(mergeGeometries(list)!)));
    }
    return geo;
  };
  const dash = createDash();
  keep(dash.texture);
  const letters = keep(tyreLetters());
  const letterGeo = { front: keep(sidewall(0.325, 0.16)), rear: keep(sidewall(0.335, 0.225)) };
  const wheels = {
    front: keep(merge(part('wheel_front'), [])!), rear: keep(merge(part('wheel_rear'), [])!),
    frontFar: keep(merge(part('wheel_front_far'), [])!), rearFar: keep(merge(part('wheel_rear_far'), [])!)
  };
  const hubs = { front: keep(merge(part('brake_front'), [])!), rear: keep(merge(part('brake_rear'), [])!) };
  const discs = { front: keep(merge(part('disc_front'), [])!), rear: keep(merge(part('disc_rear'), [])!) };
  const wheel = keep(merge(part('steer'), [])!);
  /** A material that dirt can settle on. */
  const soiled = <T extends THREE.Material>(m: T): T => {
    m.userData.dirt = { value: 0 };
    return m;
  };
  const finish = (still: boolean, inside = false): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial({ name: inside ? 'inside' : 'trim', vertexColors: true, side: THREE.DoubleSide });
    return keep(mats.car(inside ? m : soiled(m), true, still));
  };
  const trimMat = finish(false);
  const trimMine = finish(true);
  /** The driver and what the driver holds stay clean. */
  const cleanMine = finish(true, true);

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
      mats.car(soiled(new THREE.MeshPhysicalMaterial({ name: 'paint', map, vertexColors: true, roughness: 0.34, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.035, side: THREE.DoubleSide })), false, mine)
    );
    const trims = mine ? trimMine : trimMat;
    const clean = mine ? cleanMine : trimMat;
    const root = new THREE.Group();
    root.rotation.order = 'YZX';
    const near = new THREE.Group();
    const far = new THREE.Group();
    const skins: CarView['skins'] = [];
    for (const lod of [false, true]) for (const kind of ['paint', mine ? 'mine' : 'trim'] as const) {
      const m = mesh(bodyOf(kind, 3, lod), kind === 'paint' ? paint : trims, !lod);
      skins.push({ mesh: m, kind, far: lod });
      (lod ? far : near).add(m);
    }
    // Cut out rather than blended: the player's car writes the blur mask into alpha.
    const ink = keep(mats.car(new THREE.MeshStandardMaterial({ name: 'letters', map: letters, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 }), false, mine));
    const written: CarView['letters'] = [];

    // Helmet and overalls wear the driver's own colours.
    const suit = new THREE.Color(team.livery === 'chevron' ? team.second : team.base);
    const lid = keep(helmet(e.driver.helmet));
    const shell = keep(mats.car(new THREE.MeshPhysicalMaterial({ name: 'lid', map: lid, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 }), false, mine));
    const crew = (name: string, arms: string): THREE.Group => {
      const g = new THREE.Group();
      const rest = merge([...part(name), ...part(arms)], ['helmet', 'visor'], { suit });
      if (rest) g.add(mesh(keep(rest), clean, false));
      const head = new THREE.Group();
      head.name = 'head';
      const visor = merge(part(name).filter(p => p.material === 'visor'), []);
      if (visor) head.add(mesh(keep(visor), clean, false));
      const fittings = merge(part(name.replace('driver', 'lid')), []);
      if (fittings) head.add(mesh(keep(fittings), clean, false));
      const own = part(name).find(p => p.material === 'helmet');
      if (own) head.add(mesh(keep(wrapHelmet(own.geometry)), shell, false));
      g.add(head);
      return g;
    };
    const driver = crew('driver', mine ? '' : 'arms');
    near.add(driver);
    let hands: CarView['hands'] = null;
    if (mine) {
      const own = createHands(keep(merge(part('steer'), [], { suit, glove: gloves(e.driver.helmet) }, 0.45)!), clean, suit, keep);
      near.add(own.group);
      hands = own.turn;
      const glass = part('body').find(p => p.material === 'mirror');
      if (glass) near.add(mesh(keep(mirrorUv(glass.geometry.clone())), keep(mirrorGlass(rear)), false));
      const face = part('body').find(p => p.material === 'dash');
      if (face) near.add(mesh(keep(dashUv(face.geometry.clone())), keep(mirrorGlass(dash.texture)), false));
    } else near.add(mesh(wheel, clean, false));
    far.add(crew('driver_far', 'arms_far'));

    const glow = keep(mats.car(new THREE.MeshStandardMaterial({ name: 'disc', vertexColors: true, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0 }), true, mine));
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
          if (!lod) {
            const inner = mesh(spec === FRONT ? hubs.front : hubs.rear, trims, false);
            const disc = mesh(spec === FRONT ? discs.front : discs.rear, glow, false);
            // Unlike the wheel these stay as they are when the crew has it off. The caliper is behind the axle on both sides.
            inner.rotation.y = disc.rotation.y = w.rotation.y;
            if (s > 0) inner.scale.x = -1;
            hub.add(inner, disc);
          }
          hub.userData.part = WHEELS[(spec === FRONT ? 0 : 2) + (s > 0 ? 1 : 0)];
          if (!lod) {
            const g2 = spec === FRONT ? letterGeo.front : letterGeo.rear;
            const ring = mesh(g2, ink, false);
            w.add(ring);
            written.push(ring);
          }
          g.add(hub);
        }
      }
    }
    const blot = new THREE.Mesh(shadowGeo, shadowMat);
    blot.position.y = 0.025;
    blot.renderOrder = 1;
    root.add(near, far, blot);
    group.add(root);
    return { root, near, far, head: driver.getObjectByName('head')!, hands, spin: 0, roll: 0, pitch: 0, jolt: 0, whole: 3, work: null, skins, letters: written, heat: 0, glow, dirt: [paint, ...(mine ? [trims] : [])].map(m => m.userData.dirt), sway: [0, 0] };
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

  // Loose parts: thrown, bounced, and left where they stop for a while.
  interface Loose { o: THREE.Mesh[]; g: THREE.Group; v: THREE.Vector3; w: THREE.Vector3; left: number; high: number; at: Place }
  const loose: Loose[] = [];
  const shed: Fleet['shed'] = (k, name, from) => {
    const v = views[k];
    const wheel = (WHEELS as readonly string[]).includes(name);
    if (!wheel && name === 'engine') return;
    const g = new THREE.Group();
    const paint = v.skins[0].mesh.material as THREE.Material;
    const look = v.skins[1].mesh.material as THREE.Material;
    const o: THREE.Mesh[] = [];
    let mid: [number, number, number];
    if (wheel) {
      const front = name[0] === 'f';
      o.push(mesh(front ? wheels.front : wheels.rear, look));
      const spec = front ? FRONT : REAR;
      mid = [spec.x, spec.y, spec.z * (name[1] === 'r' ? 1 : -1)];
    } else {
      const which = name === 'frontWing' ? 'nose' : 'tail';
      mid = name === 'frontWing' ? [2.05, 0.2, 0] : [-2.1, 0.8, 0];
      const p = paintOf(which);
      const q = trimOf(which);
      if (p) o.push(mesh(p, paint));
      if (q) o.push(mesh(q, look));
      for (const m of o) m.position.set(-mid[0], -mid[1], -mid[2]);
    }
    g.add(...o);
    const cos = Math.cos(from.a);
    const sin = Math.sin(from.a);
    g.position.set(from.x + cos * mid[0] - sin * mid[2], from.y + mid[1] + 0.1, from.z + sin * mid[0] + cos * mid[2]);
    g.rotation.y = -from.a;
    group.add(g);
    const r = (s: number): number => (Math.random() - 0.5) * s;
    loose.push({
      o, g, left: 14, high: wheel ? 0.32 : 0.12, at: { ...from.place },
      v: new THREE.Vector3(cos * from.vx * 0.75 + r(6), 3 + Math.random() * 3.5, sin * from.vx * 0.75 + r(6)), w: new THREE.Vector3(r(9), r(12), r(9))
    });
    if (loose.length > 14) group.remove(loose.shift()!.g);
  };
  const trims = new Map<string, THREE.BufferGeometry | null>();
  const trimOf = (name: string): THREE.BufferGeometry | null => {
    if (!trims.has(name)) {
      const m = merge(part(name), ['paint']);
      trims.set(name, m && keep(m));
    }
    return trims.get(name)!;
  };
  const tumble = (dt: number): void => {
    for (let k = loose.length - 1; k >= 0; k--) {
      const p = loose[k];
      p.left -= dt;
      if (p.left <= 0) {
        group.remove(p.g);
        loose.splice(k, 1);
        continue;
      }
      const at = p.g.position;
      p.v.y -= 9.8 * dt;
      at.addScaledVector(p.v, dt);
      locate(t, at.x, at.z, p.at.i, p.at);
      const wall = p.at.d < 0 ? t.wallL[p.at.i] : t.wallR[p.at.i];
      if (Math.abs(p.at.d) > wall - 0.3 && at.y < groundY(t, p.at.s, p.at.d) + 1.1) {
        // Off the barrier.
        const nx = t.tz[p.at.i] * Math.sign(p.at.d);
        const nz = -t.tx[p.at.i] * Math.sign(p.at.d);
        const into = p.v.x * nx + p.v.z * nz;
        if (into < 0) {
          p.v.x -= 1.5 * into * nx;
          p.v.z -= 1.5 * into * nz;
        }
      }
      const floor = groundY(t, p.at.s, p.at.d) + p.high;
      if (at.y < floor) {
        at.y = floor;
        p.v.y = p.v.y < -1.2 ? -p.v.y * 0.42 : 0;
        const drag = Math.exp(-dt * (p.high > 0.2 ? 0.7 : 2.4));
        p.v.x *= drag;
        p.v.z *= drag;
        p.w.multiplyScalar(Math.exp(-dt * 3));
      }
      p.g.rotation.x += p.w.x * dt;
      p.g.rotation.y += p.w.y * dt;
      p.g.rotation.z += p.w.z * dt;
    }
  };

  const f = new THREE.Vector3();
  const r = new THREE.Vector3();
  const u = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const lean = new THREE.Quaternion();
  const tilt = new THREE.Euler();
  const NECK = new THREE.Vector3(-0.11, 0.62, 0);
  return {
    group, views, shed, spares: { front: wheels.front, rear: wheels.rear, look: trimMat, letters: { ...letterGeo, look: keep(mats.car(new THREE.MeshStandardMaterial({ name: 'letters', map: letters, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 }), false, false)) } },
    piece(name, k) {
      const g = new THREE.Group();
      const p = paintOf(name);
      const q = trimOf(name);
      if (p) g.add(mesh(p, views[k].skins[0].mesh.material as THREE.Material));
      if (q) g.add(mesh(q, trimMat));
      return g;
    },
    update(cars, dt, eye, zoom = 1) {
      tumble(dt);
      cars.forEach((c, k) => {
        const v = views[k];
        const has = c.health.parts;
        const whole = (has.frontWing && !v.work?.nose ? 1 : 0) + (has.rearWing && !v.work?.tail ? 2 : 0);
        if (whole !== v.whole) {
          v.whole = whole;
          for (const q of v.skins) q.mesh.geometry = bodyOf(q.kind, whole, q.far);
        }
        for (const q of v.letters) q.visible = c.vx < 9;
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
        v.root.position.set(c.x, c.y + v.jolt + (v.work?.lift ?? 0), c.z);
        // On springs: it overshoots a little and settles, which is what a car with weight does.
        const spring = (at: number, to: number, k: 0 | 1): number => {
          for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) {
            const d = Math.min(left, 1 / 120);
            v.sway[k] += ((to - at) * 190 - v.sway[k] * 13) * d;
            at += v.sway[k] * d;
          }
          return at;
        };
        v.roll = clamp(spring(v.roll, clamp(c.ay * 0.0012, -0.036, 0.036), 0), -0.045, 0.045);
        v.pitch = clamp(spring(v.pitch, clamp(c.ax * 0.0009, -0.02, 0.016), 1), -0.025, 0.022);
        // The air presses it down at speed.
        const squash = -0.012 * clamp(c.vx / 80, 0, 1) ** 2;
        // A stop from high speed brings the discs to red heat, and the wind takes it away again.
        v.heat += (clamp(-c.ax / 34, 0, 1) * (c.brake > 0.2 ? 1 : 0) * clamp(c.vx / 50, 0, 1.3) * (1 - v.heat) * 1.5 - v.heat * (0.2 + 0.004 * c.vx)) * dt;
        const red = clamp((v.heat - 0.22) / 0.6, 0, 1);
        v.glow.emissive.setRGB(1, 0.11 + 0.3 * red * red, 0.012 + 0.05 * red ** 3);
        v.glow.emissiveIntensity = red * 3.6;
        const soft = c.surface === 'gravel' ? 0.55 : c.surface === 'grass' ? 0.3 : t.def.wet ? 0.012 : 0.0025;
        const dirty = v.dirt[0].value + (1 - v.dirt[0].value) * soft * dt * clamp(c.vx / 25, 0, 1);
        for (const q of v.dirt) q.value = c.pit?.phase === 'stop' ? dirty * Math.exp(-dt * 0.4) : dirty;
        // Down on whichever corner has no wheel under it.
        const sag = (p: Part): number => (has[p] ? 0 : 1);
        const lop = (sag('fr') + sag('rr') - sag('fl') - sag('rl')) * 0.07;
        const dip = (sag('rl') + sag('rr') - sag('fl') - sag('fr')) * 0.035;
        v.spin -= (c.vx * dt) / FRONT.y;
        const dist = eye.distanceTo(v.root.position);
        // Some slack either way, or a car at the limit would swap models back and forth.
        const close = dist * zoom < (v.near.visible ? 44 : 38) || k === player;
        v.near.visible = close;
        v.far.visible = !close;
        const body = close ? v.near : v.far;
        v.hands?.(c.steer);
        if (k === player && v.hands) dash.show(c, dt);
        if (close) {
          // The driver looks into the bend, and the helmet goes where the forces take it.
          const nod = clamp(c.ax * 0.0035, -0.13, 0.06);
          const side = clamp(c.ay * 0.0028, -0.12, 0.12);
          tilt.set(side, -c.steer * 0.3, nod);
          v.head.quaternion.slerp(lean.setFromEuler(tilt), Math.min(1, dt * 7));
          v.head.position.copy(NECK).sub(f.copy(NECK).applyQuaternion(v.head.quaternion));
        }
        lean.setFromEuler(tilt.set(v.roll + lop, 0, v.pitch + dip));
        for (const o of body.children) {
          if (o.name === 'front' || o.name === 'rear') {
            const w = o.children[0];
            w.visible = has[o.userData.part as Part] > 0 && !v.work?.off[WHEELS.indexOf(o.userData.part)];
            if (o.name === 'front') o.rotation.y = -c.steer * 0.2 * (k === player ? 1 : 0.8);
            w.rotation.z = w.rotation.y ? -v.spin : v.spin;
            // Each wheel finds its own bumps, and hangs a little when the crew lifts the car.
            const rest = o.name === 'front' ? FRONT.y : REAR.y;
            o.position.y += (rest + (w.visible ? Math.abs(Math.random() * rough * 0.9 * clamp(c.vx / 30, 0, 1)) : 0) - (v.work?.lift ?? 0) * DROOP - o.position.y) * Math.min(1, dt * 30);
          } else {
            o.quaternion.copy(lean);
            o.position.y = squash;
          }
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

/** Gloves in the brighter of the helmet's two colours, so that the hands show against the cockpit. */
const gloves = (lid: [string, string]): THREE.Color => {
  const [a, b] = lid.map(c => new THREE.Color(c));
  const best = a.r + a.g + a.b > b.r + b.g + b.b ? a : b;
  return best.multiplyScalar(0.8).lerp(new THREE.Color(0.3, 0.3, 0.3), 0.12);
};

/** The steering wheel with a glove on each side of it, and the arms that reach for them. */
function createHands(wheel: THREE.BufferGeometry, material: THREE.Material, suit: THREE.Color, keep: <T extends { dispose(): void }>(o: T) => T): { group: THREE.Group; turn(steer: number): void } {
  const HUB = new THREE.Vector3(0.335, 0.535, 0);
  /** Along the column, away from the driver. */
  const COLUMN = new THREE.Vector3(Math.cos(0.419), -Math.sin(0.419), 0);
  const group = new THREE.Group();
  const pivot = new THREE.Group();
  pivot.position.copy(HUB);
  const rim = new THREE.Mesh(wheel, material);
  rim.position.copy(HUB).negate();
  rim.receiveShadow = true;
  pivot.add(rim);
  group.add(pivot);
  /** A sleeve one metre long up the y axis, stretched to fit between two joints. */
  const sleeve = (thick: number, thin: number): THREE.BufferGeometry => {
    const g = new THREE.CylinderGeometry(thin, thick, 1, 14, 4).toNonIndexed();
    const p = g.getAttribute('position');
    const col = new Float32Array(p.count * 3);
    const fin = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      // Darker towards the elbow and beneath, where the cockpit closes in.
      const lit = 0.72 + 0.28 * clamp(p.getY(i) + 0.5, 0, 1);
      col.set([suit.r * lit, suit.g * lit, suit.b * lit], i * 3);
      fin.set([0.85, 0], i * 2);
    }
    g.deleteAttribute('uv');
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aFin', new THREE.BufferAttribute(fin, 2));
    return keep(g);
  };
  const upper = sleeve(0.058, 0.05);
  const fore = sleeve(0.05, 0.036);
  const arms = [-1, 1].map(side => {
    const a = new THREE.Mesh(upper, material);
    const b = new THREE.Mesh(fore, material);
    a.receiveShadow = b.receiveShadow = true;
    group.add(a, b);
    return { side, a, b, shoulder: new THREE.Vector3(-0.12, 0.56, 0.185 * side), hand: new THREE.Vector3(0.265, 0.545, 0.15 * side) };
  });
  const wrist = new THREE.Vector3();
  const elbow = new THREE.Vector3();
  const way = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const span = (m: THREE.Mesh, p: THREE.Vector3, q: THREE.Vector3): void => {
    way.subVectors(q, p);
    m.scale.set(1, way.length() + 0.03, 1);
    m.position.addVectors(p, q).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, way.normalize());
  };
  return {
    group,
    turn(steer) {
      pivot.quaternion.setFromAxisAngle(COLUMN, steer * 0.8);
      for (const arm of arms) {
        wrist.copy(arm.hand).sub(HUB).applyQuaternion(pivot.quaternion).add(HUB);
        // The elbow hangs out and down, and lifts a little with the hand.
        elbow.addVectors(arm.shoulder, wrist).multiplyScalar(0.5);
        elbow.y += -0.06 + (wrist.y - arm.hand.y) * 0.15;
        elbow.z += 0.045 * arm.side;
        span(arm.a, arm.shoulder, elbow);
        span(arm.b, elbow, wrist);
      }
    }
  };
}

/** The instruments as a picture, laid across their glass as the driver sees them. */
function dashUv(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) uv.set([(p.getZ(i) - min.z) / (max.z - min.z), (p.getY(i) - min.y) / (max.y - min.y)], i * 2);
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Shift lights, revs, gear and speed: liquid crystal and lamps, redrawn a dozen times a second. */
function createDash(): { texture: THREE.CanvasTexture; show(c: Racer, dt: number): void } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const g = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  let age = 1;
  return {
    texture,
    show(c, dt) {
      if ((age += dt) < 0.08) return;
      age = 0;
      const revs = clamp((c.rpm - IDLE) / (REDLINE - IDLE), 0, 1);
      g.fillStyle = '#0a0b0d';
      g.fillRect(0, 0, 512, 192);
      for (let k = 0; k < 10; k++) {
        const on = revs > 0.62 + k * 0.036;
        g.fillStyle = on ? (k < 4 ? '#35f06a' : k < 8 ? '#ffc021' : '#ff3524') : '#1d2024';
        g.beginPath();
        g.arc(40 + k * 48, 24, 13, 0, 7);
        g.fill();
      }
      g.fillStyle = '#93a487';
      g.fillRect(14, 50, 484, 130);
      g.fillStyle = 'rgba(20,28,18,.14)';
      g.fillRect(24, 58, 464, 26);
      g.fillStyle = '#141a12';
      for (let k = 0; k < Math.round(revs * 38); k++) g.fillRect(26 + k * 12.1, 60, 9, 22);
      g.textBaseline = 'alphabetic';
      g.textAlign = 'center';
      g.font = '900 100px "Arial Narrow", Impact, sans-serif';
      g.fillText(c.vx < 0.5 && c.pit ? 'N' : String(c.gear), 256, 172);
      g.font = '700 58px "Arial Narrow", Arial, sans-serif';
      g.fillText(String(Math.round(c.vx * 3.6)), 118, 158);
      g.fillText(String(Math.round(c.boost * 100)), 396, 158);
      g.font = '700 18px Arial, sans-serif';
      g.fillText('KM/H', 118, 176);
      g.fillText('BOOST', 396, 176);
      texture.needsUpdate = true;
    }
  };
}

/** The outer face of a tyre as a flat ring, wound round by a strip of lettering. */
function sidewall(R: number, half: number): THREE.BufferGeometry {
  const N = 48;
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const index: number[] = [];
  for (let k = 0; k <= N; k++) {
    const a = (k / N) * Math.PI * 2;
    for (const [r, v] of [[0.214, 0], [R - 0.068, 1]]) {
      // The face is towards -Z in the game's axes, as the model was exported.
      pos.push(Math.cos(a) * r, Math.sin(a) * r, -half * 1.006);
      uv.push((k / N) * 2, v);
      nor.push(0, 0, -1);
    }
    if (k < N) index.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 2, k * 2 + 1, k * 2 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/** The maker's name, invented like the rest. */
function tyreLetters(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e2b11c';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'italic 900 46px "Arial Black", Impact, sans-serif';
  g.save();
  g.translate(150, 34);
  g.scale(1.25, 1);
  g.fillText('CORDA', 0, 0);
  g.restore();
  g.font = '700 24px Arial, sans-serif';
  g.fillText('COMPETITION', 385, 34);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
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
