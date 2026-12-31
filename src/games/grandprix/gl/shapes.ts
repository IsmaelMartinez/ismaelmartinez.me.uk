/**
 * Every shape the cars of a field are made of, worked out once from the model of the car and kept for as long as the page has its assets: the same eight
 * teams race on every circuit, and making all of it anew was the longest the page stood still between one circuit and the next. A field only borrows them.
 */
import * as THREE from 'three';
import type { Assets, CarKit, CarPart } from './assets';
import { clustered, joined, leaned, lightened, shared, spent, TINY, withProxy, type Body, type Built } from './bodies';
import { dashUv, strung } from './cockpit';
import { wrapHelmet, wrapVisor } from './helmets';
import { dyed, merge, spokesLast } from './makes';
import { mirrorUv } from './mirror';
import { each, piecesOf, type Pieces } from './pieces';
import { sent } from './slim';
import { sidewall } from './wheels';
import { TEAM_IDS, TEAMS, type TeamId } from '../teams';

/** 0 is the car close to, 1 the light model, 2 that one with its corners run together. */
export type Lod = 0 | 1 | 2;
export type Kind = 'paint' | 'trim';
type Axles = Record<'front' | 'rear', THREE.BufferGeometry>;
type Dye = ReturnType<typeof dyed>;

export interface Shapes {
  /** The bodies with either wing, both or neither: a whole car costs no extra draw, and one that loses a wing nothing new. */
  body(kind: Kind, team: TeamId, lod: Lod): Body;
  /** What comes off each team's car, which goes by the side its pits are on. */
  pieces: Map<TeamId, Pieces>;
  wheels: Axles;
  /** The same for a car some way off, and farther still. */
  farWheels: [Axles, Axles];
  /** What the wheels turn on: brakes, caliper and disc. */
  hubs: Axles;
  /** The outer face of a tyre, for what is written on it. */
  walls: Axles;
  screen: THREE.BufferGeometry | null;
  /** The drivers are one figure, near and far, whose colours alone are each one's own: without his arms, with them, and as he is from farther off. */
  figures: Record<'alone' | 'whole' | 'far' | 'tiny', Dye>;
  /** What of him moves with his head, and his helmet. */
  neck: THREE.BufferGeometry | null;
  domes: { near: THREE.BufferGeometry; far: THREE.BufferGeometry };
  /** The steering wheel, and the player's own arms. */
  rim: THREE.BufferGeometry;
  sleeves: Dye;
  /** The player's own mirrors and dash, a hair in front of the blind ones that every car has. */
  glass: Record<'mirror' | 'dash', THREE.BufferGeometry | null>;
}

/** Metres a corner may move by for a car a few metres off: its panels, its wheels, whose corners stay on the circle whichever are left, and its driver. */
const [PANEL, ROUND, LIMB] = [0.022, 0.035, 0.03];

const kept = new WeakMap<Assets, { coarse: boolean; side: number; all: Promise<Shapes>; readonly done: Shapes | null }>();

/** The shapes of all eight if they are there already, for somebody who only borrows them: while the pieces are made for the other side of the road they are as good as ever. */
export function inHand(kit: Assets, coarse: boolean): Shapes | null {
  const had = kept.get(kit);
  return had?.coarse === coarse ? had.done : null;
}

/**
 * `coarse`: as a phone has them, with a lighter layer of each for a car a few metres off, and one for its shadow. `side`: where the pits are. `breath` lets
 * the page draw between one stretch of the work and the next, and may put an end to it.
 */
export function shapesOf(kit: Assets, coarse: boolean, side: number, breath: () => Promise<void>): Promise<Shapes> {
  const had = kept.get(kit);
  if (had?.coarse === coarse && had.side === side) return had.all;
  const before = had?.coarse === coarse ? had.all : Promise.resolve(null);
  let done = had?.coarse === coarse ? had.done : null;
  const all = (async () => {
    const was = await before.catch(() => null);
    await kit.unpack();
    try {
      was?.pieces.forEach(all => each(all, g => g.dispose()));
      return done = was ? { ...was, pieces: await torn(kit, side, breath) } : { ...(await whole(kit, coarse, breath)), pieces: await torn(kit, side, breath) };
    } finally {
      kit.putAway();
    }
  })();
  kept.set(kit, {
    coarse, side, all,
    get done() {
      return done;
    }
  });
  // What was given up half way is not to be had again.
  all.catch(() => void (kept.get(kit)?.all === all && kept.delete(kit)));
  return all;
}

/**
 * Those of one car alone, whole, for whoever shows it before there is a circuit. `free` lets go of them, once the field that wore them has gone: nobody
 * else has them. What of them that field drew only under shapes of its own goes with it (`over`).
 */
export async function shapesFor(kit: CarKit, coarse: boolean, team: TeamId, breath: () => Promise<void>): Promise<{ shapes: Shapes; free(): void }> {
  const made: THREE.BufferGeometry[] = [];
  await kit.unpack();
  try {
    return { shapes: { ...(await whole(kit, coarse, breath, [team], made)), pieces: new Map() }, free: () => made.forEach(g => g.dispose()) };
  } finally {
    kit.putAway();
  }
}

const partOf = (kit: CarKit, name: string): CarPart[] => kit.car.get(name) ?? [];
const paintOf = (kit: CarKit, name: string): THREE.BufferGeometry | null => partOf(kit, name).find(p => p.material === 'paint')?.geometry ?? null;

async function torn(kit: Assets, side: number, breath: () => Promise<void>): Promise<Shapes['pieces']> {
  const pieces: Shapes['pieces'] = new Map();
  for (const team of TEAM_IDS) {
    const used: (THREE.BufferGeometry | null)[] = [];
    pieces.set(team, piecesOf(team, side, (kind, name) => {
      if (kind === 'paint') return paintOf(kit, name);
      const rest = merge(partOf(kit, name), ['paint']);
      used.push(rest);
      return rest;
    }));
    used.forEach(spent);
    await breath();
  }
  return pieces;
}

/** `loose`: a list for all there is of them, which are then nobody's but the one field's. */
async function whole(kit: CarKit, coarse: boolean, breath: () => Promise<void>, teams: readonly TeamId[] = TEAM_IDS, loose?: THREE.BufferGeometry[]): Promise<Omit<Shapes, 'pieces'>> {
  const mine = <T extends THREE.BufferGeometry>(g: T): T => {
    loose?.push(g);
    if (loose) g.userData.given = true;
    return sent(g);
  };
  const part = (name: string): CarPart[] => partOf(kit, name);
  const axles = (of: (at: 'front' | 'rear') => THREE.BufferGeometry): Axles => ({ front: mine(of('front')), rear: mine(of('rear')) });
  /** For what throws no shadow. */
  const lighter = (g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry => mine(coarse ? leaned(g, cell) : g);

  const bits = new Map<string, THREE.BufferGeometry | null>();
  const bit = (kind: Kind, name: string): THREE.BufferGeometry | null => {
    if (kind === 'paint') return paintOf(kit, name);
    if (!bits.has(name)) bits.set(name, merge(part(name), ['paint']));
    return bits.get(name)!;
  };
  const built = (kind: Kind, team: TeamId, far: '' | '_far'): Built => {
    const list = (...names: string[]): THREE.BufferGeometry[] => names.map(q => bit(kind, q + far)).filter(q => q !== null);
    return [list(`nose_${team}`), list('body', `body_${TEAMS[team].engine}`, `body_${team}`), list(`tail_${team}`)];
  };
  const bodies = new Map<string, Body>();
  for (const kind of ['paint', 'trim'] as const) {
    const [near, far] = (['', '_far'] as const).map(at => teams.map(team => built(kind, team, at)));
    await breath();
    // A phone sees the light body from so near that the dark wings of the model's own would show: that one is made of the whole one.
    const lods = [
      shared(near, coarse ? PANEL : 0, coarse ? (far[0].map(list => list.map(g => clustered(g, TINY))) as unknown as Built) : undefined),
      coarse ? near.map(car => () => lightened(car, TINY)) : shared(far), far.map(car => () => lightened(car, TINY))
    ];
    for (const [lod, list] of lods.entries()) for (const [k, make] of list.entries()) {
      const body = make();
      [...body.whole, body.nose, body.tail].forEach(mine);
      bodies.set(kind + teams[k] + lod, body);
      await breath();
    }
  }
  const light = axles(at => merge(part(`wheel_${at}_far`), [])!);
  const wheels = axles(at => {
    const g = spokesLast(merge(part(`wheel_${at}`), [])!);
    return coarse ? withProxy(leaned(g, ROUND), light[at]) : g;
  });
  await breath();

  const seated = (['driver', 'arms', 'steer'] as const).flatMap(part);
  const small = ['driver_far', 'arms_far', 'lid_far'].flatMap(part);
  const HEAD = ['helmet', 'visor'];
  /** The shell, and with it from close by the visor, whose strip is on the same sheet. */
  const domeOf = (name: string): THREE.BufferGeometry => {
    const of = (m: string): THREE.BufferGeometry | undefined => part(name).find(p => p.material === m)?.geometry;
    const [shell, visor] = [of('helmet')!, name === 'driver' ? of('visor') : undefined];
    return mine(visor ? joined([wrapHelmet(shell), wrapVisor(visor, shell)]) : wrapHelmet(shell));
  };
  const glass = (name: 'mirror' | 'dash', laid: (g: THREE.BufferGeometry) => THREE.BufferGeometry): THREE.BufferGeometry | null => {
    const g = part('body').find(p => p.material === name)?.geometry.clone();
    return g ? mine(laid(raised(g))) : null;
  };
  const screen = merge(part('clear'), []);
  const neck = merge(part('lid'), []);
  const made = {
    body: (kind: Kind, team: TeamId, lod: Lod) => bodies.get(kind + team + lod)!,
    wheels, farWheels: [light, axles(at => clustered(light[at], TINY))] as Shapes['farWheels'],
    hubs: axles(at => lighter(merge([...part(`brake_${at}`), ...part(`disc_${at}`)], [])!, PANEL)),
    walls: axles(at => (at === 'front' ? sidewall(0.325, 0.16) : sidewall(0.335, 0.225))),
    screen: screen && mine(screen), neck: neck && mine(neck), domes: { near: domeOf('driver'), far: domeOf('driver_far') },
    figures: {
      alone: dyed(part('driver'), HEAD, g => lighter(g, LIMB)), whole: dyed(seated, HEAD, g => lighter(g, LIMB)), far: dyed(small, ['helmet'], mine),
      tiny: dyed(small, [], g => {
        const less = mine(clustered(g, TINY));
        spent(g);
        return less;
      })
    },
    rim: lighter(merge(part('steer'), [], {}, 0.35)!, LIMB),
    sleeves: dyed(part('reach'), [], g => strung(lighter(g, LIMB)), 0.3),
    glass: { mirror: glass('mirror', mirrorUv), dash: glass('dash', dashUv) }
  };
  bits.forEach(spent);
  return made;
}

/** Towards the driver by less than anybody could see, so that it lies over what is modelled there. */
function raised(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.attributes.position;
  return g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: p.count * 3 }, (_, k) => p.getComponent(Math.floor(k / 3), k % 3) - (k % 3 ? 0 : 0.0008)), 3));
}
