/**
 * How much goes on for the people in the stands, and how loud they are about it. Everything comes from the cars themselves: where
 * they are, who leads, who has come home, who has just hit something. `createMood` keeps a handful of numbers that the crowd's
 * shader reads (`NEAR` in `crowd.ts`), and `uproarOf` turns the same numbers into what is heard at a place.
 */
import * as THREE from 'three';
import type { Racer } from '../race';
import type { Torch } from './aloft';
import { HOTS, SHOCK, WAVES } from './crowd';

/** The uniforms of all that, shared by the seats and the flags. */
export interface MoodUniforms {
  hot: { value: THREE.Vector4[] };
  wave: { value: THREE.Vector4[] };
  course: { value: THREE.Vector4[] };
  mood: { value: THREE.Vector2 };
  party: { value: THREE.Vector4 };
  shock: { value: THREE.Vector4 };
  /** Whom they are for: how well the country's own driver does, then which team leads, and how much its people show it; and last how much there has been to see in the last seconds from where the camera is, so that no flag goes down between one car and the next. */
  loyal: { value: THREE.Vector4 };
  clock: { value: number };
}
/** Those that say how much goes on where, for a material that has `NEAR` in it. */
export const moodOf = ({ hot, wave, course, mood, party, shock, clock }: MoodUniforms): Omit<MoodUniforms, 'loyal'> => ({ hot, wave, course, mood, party, shock, clock });
export type Shock = Exclude<keyof typeof SHOCK, 'none'>;
export interface Mood extends MoodUniforms {
  /** Where people sit, three numbers to each piece of a stand (`seatsOf`): waves run along those, and nobody gasps where there is nobody. */
  seats: Float32Array;
  /** Where people watch from a boat with a horn, two numbers to each. */
  boats: number[];
  /** Where they have coloured smoke, and for how many seconds more it burns. */
  torches: Torch[];
  burns: number;
  /** Goes up by one whenever something makes them start: what it was and how much, from 0 to 1. */
  starts: number;
  what: Shock;
  much: number;
  /** Seconds since the winner came home, or less than nought. */
  won: number;
  /** `laps` of the race, or nought where nobody counts them; `feast` from outside it: the podium, 0 to 1. */
  update(cars: readonly Racer[], player: number, dt: number, eye: { x: number; z: number }, laps: number, feast?: number): void;
  /** Has them start at something at a place, if anybody is there to see it. */
  react(kind: Shock, much: number, x: number, z: number): void;
}

/** Metres a second a wave runs along a stand, and the seconds from one to the next: while they have a race to watch, and while they wait. */
const RUNS = 13;
const EVERY = { race: [26, 58], wait: [11, 20] } as const;
/** Metres a second at which the news of who has won goes round, and how the feast goes: seconds of all of it, and what is left of it after. */
const NEWS = 60;
/** How far from any seat something is too far to be seen, m. */
const SEEN = 250;
const mixed = (a: number, b: number, f: number): number => a + (b - a) * f;

/** Whose own a driver is: the people of the circuit's country, and in Spain the Catalans' as well. */
export const isHome = (nation: string, country: string): boolean => nation === country || (country === 'ESP' && nation === 'CAT');

/** `still` for whoever has asked their machine for less movement: nobody jumps, and they get up slowly and seldom. `country` is whose flags fly there (`homeOf`), and `rank` the number of a team on those. */
export function createMood(still = false, country = '', rank: (team: string) => number = () => 0): Mood {
  const vec = (x = 0, y = 0, z = 0, w = 0): THREE.Vector4 => new THREE.Vector4(x, y, z, w);
  const hot = Array.from({ length: HOTS }, () => vec(0, 0, 0, 1));
  const wave = Array.from({ length: WAVES }, () => vec(0, 0, 1e6, 0));
  const course = Array.from({ length: WAVES }, () => vec(1, 0, 0, 0));
  const mood = new THREE.Vector2(0.1, 0);
  const party = vec(0, 0, -100, 0);
  const shock = vec(0, 0, 1e3, 0);
  const loyal = vec(0, -9, 0, 0);
  const held = Array.from({ length: HOTS }, () => -1);
  /** Of every car: its speed a moment ago, where it was, and how long since it hit something. */
  let was = new Float32Array(0);
  let surge = 0;
  let place = 0;
  let away = false;
  let next = 14;
  let lot = 0.37;
  let hero = -1;
  let ahead = false;
  /** Of the winner: which car, how much it means to them, and luck that is another in every race. */
  let [winner, worth, luck, flown] = [-1, 0.3, 0.5, 0];
  /** Seconds until they would start at anything again. */
  let numb = 0;
  /** How far along each wave dies out, and whether it comes back. */
  const plan = Array.from({ length: WAVES }, () => ({ far: 0, back: false, again: 0 }));

  const nearest = (x: number, z: number): number => {
    let [best, off] = [-1, Infinity];
    for (let k = 0; k < u.seats.length; k += 3) {
      const d = Math.hypot(u.seats[k] - x, u.seats[k + 1] - z) - u.seats[k + 2];
      if (d < off) [best, off] = [k, d];
    }
    return off < SEEN ? best : -1;
  };
  const roll = (): number => (lot = (lot * 7.13 + 0.31 + (u.clock.value % 1) * 0.37) % 1);

  /** Begins a wave at one end of the stand that is nearest to a place: along its pieces, away from whoever drives by or towards them. */
  const begin = (k: number, x: number, z: number, hx: number, hz: number): boolean => {
    const s = u.seats;
    const first = nearest(x, z);
    if (first < 0) return false;
    // From piece to piece for as long as there is another beside the last, both ways.
    let [ax, az, bx, bz, r] = [s[first], s[first + 1], s[first], s[first + 1], s[first + 2]];
    let [dx, dz] = [hx, hz];
    for (let n = 0; n < 8; n++) {
      let [at, off, end] = [-1, Infinity, 1];
      for (let e = 0; e < s.length; e += 3) {
        const one = (s[e] - bx) * dx + (s[e + 1] - bz) * dz;
        const two = (ax - s[e]) * dx + (az - s[e + 1]) * dz;
        const [to, d] = one > two ? [one, Math.hypot(s[e] - bx, s[e + 1] - bz)] : [two, Math.hypot(s[e] - ax, s[e + 1] - az)];
        if (to > d * 0.75 && d > 6 && d < 1.35 * (r + s[e + 2]) && d < off) [at, off, end] = [e, d, one > two ? 1 : 0];
      }
      if (at < 0) break;
      if (end) [bx, bz] = [s[at], s[at + 1]];
      else [ax, az] = [s[at], s[at + 1]];
      const long = Math.hypot(bx - ax, bz - az);
      [dx, dz, r] = [(bx - ax) / long, (bz - az) / long, s[at + 2]];
    }
    const long = Math.hypot(bx - ax, bz - az) + 1.6 * r;
    if (roll() < 0.5) [ax, az, dx, dz] = [bx, bz, -dx, -dz];
    course[k].set(dx, dz, long, 0);
    wave[k].set(ax - dx * 0.8 * r, az - dz * 0.8 * r, 0, 1);
    // To the end and back, half way, or begun twice while nobody goes along.
    const how = roll();
    plan[k].far = how < 0.5 || party.z > 0 ? 9e3 : how < 0.8 ? long * (0.35 + 0.3 * lot) : 13;
    plan[k].back = how < 0.5 || party.z > 0;
    plan[k].again = how < 0.8 || party.z > 0 ? 0 : 1;
    return true;
  };

  const u: Mood = {
    hot: { value: hot }, wave: { value: wave }, course: { value: course }, mood: { value: mood }, party: { value: party }, shock: { value: shock }, loyal: { value: loyal }, clock: { value: 0 },
    seats: new Float32Array(0), boats: [], torches: [], burns: 0, starts: 0, what: 'roar', much: 0, won: -1,
    react(kind, much, x, z) {
      if (nearest(x, z) < 0) return;
      // Whoever has asked for less movement hears it and sees nobody jump up for it.
      shock.set(x, z, 0, still ? SHOCK.none : SHOCK[kind]);
      u.starts++;
      u.much = Math.min(1, much);
      u.what = kind;
    },
    update(cars, player, dt, eye, laps, feast = 0) {
      const time = (u.clock.value += dt * (still ? 0.3 : 1));
      const toward = (v: number, to: number, up: number, down: number): number => v + (to - v) * (1 - Math.exp(-dt / (to > v ? up : down)));
      let first = 0;
      let best = -1;
      let come = -1;
      for (let k = 0; k < cars.length; k++) {
        if (cars[k].dist > cars[first].dist) first = k;
        if (cars[k].finished > 0 && (come < 0 || cars[k].finished < cars[come].finished)) come = k;
        const nation = cars[k].entry?.driver.nation;
        if (nation && isHome(nation, country) && (best < 0 || cars[k].position < cars[best].position)) best = k;
      }
      const lead = cars[first];
      const me = cars[player];
      hero = best;
      shock.z += dt;
      u.burns = Math.max(0, u.burns - dt);
      numb -= dt;
      // The go, and whoever they came for making up a place.
      const off = lead.dist > 0 || lead.vx > 6;
      if (off && !away && lead.dist < 400) {
        surge = 1;
        if (laps) u.react('roar', 0.8, lead.x, lead.z);
        u.burns = 14;
      }
      away = off;
      const racing = off && laps > 0 && come < 0;
      if (place && me.position && racing && me.position !== place) {
        if (me.position < place) {
          surge = Math.max(surge, 0.8);
          if (numb < 0) u.react('roar', 0.35 + 0.5 / me.position, me.x, me.z);
          numb = 9;
        } else if (hero === player && numb < 0) {
          u.react('groan', 0.6, me.x, me.z);
          numb = 9;
        }
      }
      place = me.position;
      // The one they came for takes the lead, or has it taken.
      const leads = hero >= 0 && hero === first && racing;
      if (racing && hero >= 0 && leads !== ahead && lead.dist > 500) {
        const c = cars[hero];
        u.react(leads ? 'roar' : 'groan', leads ? 1 : 0.7, c.x, c.z);
        if (leads) [surge, u.burns] = [1, 16];
        numb = 9;
      }
      ahead = leads;
      surge = Math.max(0, surge - dt / 7);

      // Whoever stops much sooner than brakes can stop them has hit something, and whoever goes sideways has lost it.
      if (was.length !== cars.length * 4) was = new Float32Array(cars.length * 4).fill(NaN);
      for (let k = 0; k < cars.length; k++) {
        const c = cars[k];
        const o = k * 4;
        const speed = Math.abs(c.vx);
        const known = Math.abs(c.x - was[o + 1]) + Math.abs(c.z - was[o + 2]) < 12 + speed * dt * 3;
        const lost = known ? was[o] - speed : 0;
        const slides = Math.abs(c.vy ?? 0) > Math.max(9, 0.9 * speed);
        was[o] = known ? was[o] + (speed - was[o]) * Math.min(1, dt / 0.12) : speed;
        was[o + 1] = c.x;
        was[o + 2] = c.z;
        was[o + 3] = known ? was[o + 3] + dt : 99;
        if (!off || c.pit || c.finished) continue;
        if ((lost > 9 || slides) && was[o + 3] > 8 && numb < 0) {
          if (Math.hypot(c.x - eye.x, c.z - eye.z) < 420) {
            u.react('gasp', slides ? 0.7 : 0.5 + lost / 40, c.x, c.z);
            was[o + 3] = 0;
            numb = 5;
          }
          // And they clap for whoever gets going again.
        } else if (was[o + 3] > 4 && was[o + 3] < 7.5 && speed > 14 && numb < 0) {
          u.react('applause', 0.6, c.x, c.z);
          was[o + 3] = 99;
          numb = 5;
        }
      }

      // The flag. It means most to them when it is one of their own, and otherwise it goes by how the player has done.
      if (come >= 0 && laps > 0) {
        if (winner < 0) {
          winner = come;
          const w = cars[come];
          // What is after the point of the winner's time is luck enough, and another in every race.
          luck = (w.finished * 97.31) % 1;
          flown = 7 + 6 * luck;
          party.set(w.x, w.z, 0, 0);
          u.react('roar', 1, w.x, w.z);
          u.won = 0;
          u.burns = 20 + 15 * luck;
        }
        const p = me.position;
        worth = hero === winner ? 1 : p === 1 ? 1 : p <= 3 ? 0.75 : p <= 6 ? 0.45 : 0.3;
        u.won += dt;
        party.z = Math.min(1e4, party.z + dt * NEWS);
      } else if (come < 0 && winner >= 0) {
        winner = -1;
        u.won = -1;
        party.set(0, 0, -100, 0);
        mood.y = 0;
      }
      let all = 0;
      if (u.won >= 0) {
        // All of them at once, then in waves as they get their breath back, and half an hour's talking about it.
        const t = u.won;
        const again = Math.max(0, Math.sin((t - flown) * (0.16 + 0.12 * luck))) * Math.exp(-Math.max(0, t - flown) / 40);
        all = t < flown ? 0.72 + 0.28 * worth : (0.12 + 0.2 * worth) + 0.4 * worth * again * again;
      }
      if (feast > 0) {
        party.set(eye.x, eye.z, 1e4, 0);
        all = feast;
      }
      // Round with the player, for whom each stand gets up in turn on the way home.
      party.w = toward(party.w, !still && u.won >= 0 && !feast && me.finished ? 0.45 + 0.55 * worth : 0, 0.8, 1.5);
      const last = laps > 0 && lead.lap === laps - 1;
      const calm = u.won >= 0 ? 0.24 : feast ? 0.3 : !off ? 0.26 : last ? 0.2 : 0.09;
      // Sooner on their feet than back in their seats.
      mood.x = toward(mood.x, Math.min(1, calm + 0.5 * surge) * (still ? 0.6 : 1), still ? 1.9 : 0.9, 1.9);
      mood.y = toward(mood.y, all * (still ? 0.25 : 1), still ? 1.9 : 0.45, 1.9);

      // Their own man's flags, and those of the teams of whoever leads and of the player where they are in front.
      loyal.x = toward(loyal.x, hero < 0 ? 0 : leads || hero === winner ? 1 : cars[hero].position <= 3 ? 0.4 : 0, 1.2, 3);
      const team = cars[winner < 0 ? first : winner].entry?.team;
      const of = team ? rank(team) : -9;
      if (of !== loyal.y) {
        loyal.z = toward(loyal.z, 0, 1, 0.6);
        if (loyal.z < 0.02) loyal.y = of;
      } else loyal.z = toward(loyal.z, off ? 1 : 0, 2, 2);

      // The player, whom they are for or whoever leads, and the two that are nearest to whoever is watching.
      const other = hero >= 0 && hero !== player && hero !== first && Math.hypot(cars[hero].x - eye.x, cars[hero].z - eye.z) < Math.hypot(lead.x - eye.x, lead.z - eye.z) + 60 ? hero : first;
      let [a, b, da, db] = [-1, -1, Infinity, Infinity];
      let close = Infinity;
      for (let k = 0; k < cars.length; k++) {
        if (k !== player) close = Math.min(close, Math.abs(cars[k].dist - me.dist));
        if (k === player || k === other) continue;
        const d = (cars[k].x - eye.x) ** 2 + (cars[k].z - eye.z) ** 2;
        if (d < da) [b, db, a, da] = [a, da, k, d];
        else if (d < db) [b, db] = [k, d];
      }
      for (let k = 0; k < HOTS; k++) {
        const h = hot[k];
        // Whoever takes over from another begins from nothing, once the first has died away, or a whole stand would be up in one picture.
        const want = k === 0 ? player : k === 1 ? other : held[k] === a || held[k] === b ? held[k] : held[5 - k] === a ? b : a;
        if (held[k] !== want && h.z <= 0) held[k] = want;
        const who = held[k];
        if (who < 0 || !cars[who]) continue;
        const c = cars[who];
        // They are up before it is there and sit down once it has gone: what they get up for is a little ahead of the car.
        const on = Math.min(28, c.vx * 0.4);
        const duel = k === 0 && racing && close < 1.5 * c.vx && c.vx > 20 ? 0.12 : 0;
        const home = k === 0 && u.won >= 0 && !feast && me.finished ? 0.15 + 0.4 * worth : 0;
        const much = ((k === 0 ? 0.78 : k === 1 ? 0.72 : 0.5) + 0.22 * surge + (last ? 0.15 : 0) + duel + home) * (who === hero ? 1.35 : 1);
        h.set(c.x + Math.cos(c.a) * on, c.z + Math.sin(c.a) * on, h.z + Math.max(-dt * 0.9, Math.min(dt * 0.9, (who === want ? much * (still ? 0.3 : Math.min(1, 0.35 + c.vx / 30)) : 0) - h.z)), mixed(h.w, k > 1 ? 115 : who === hero ? 190 : 150, h.z <= 0 ? 1 : Math.min(1, dt)));
      }

      let seen = 0;
      for (const h of hot) seen = Math.max(seen, h.z * Math.max(0, 1 - Math.hypot(h.x - eye.x, h.y - eye.z) / h.w));
      loyal.w = toward(loyal.w, seen, 0.3, 4);

      // Whenever it is quiet somebody somewhere begins a wave.
      let free = -1;
      for (let k = 0; k < WAVES; k++) {
        const [w, c, p] = [wave[k], course[k], plan[k]];
        if (!w.w) {
          free = k;
          continue;
        }
        w.z += dt * RUNS;
        w.w = p.again || p.far < 20 ? 0.3 : Math.min(1, Math.max(0.02, (p.far + 11 - w.z) / 30));
        if (w.z < Math.min(p.far, c.z) + 11) continue;
        if (p.again) {
          p.again = 0;
          w.z = -13;
        } else if (p.back) {
          p.back = false;
          p.far = c.z * 0.8;
          w.set(w.x + c.x * c.z, w.y + c.y * c.z, 0, 1);
          c.set(-c.x, -c.y, c.z, 0);
        } else {
          // Nobody would have it, and the whole stand laughs about it.
          if (p.far < 20 && numb < 0) u.react('laugh', 0.5, w.x, w.y);
          w.set(0, 0, 1e6, 0);
        }
      }
      if (time > next && free >= 0 && !still) {
        const [from, to] = racing ? EVERY.race : EVERY.wait;
        next = time + mixed(from, to, roll());
        // Where a car will be by the time that half the stand has been up.
        const [hx, hz] = [Math.cos(me.a), Math.sin(me.a)];
        const on = racing ? 150 + 220 * lot : 0;
        begin(free, racing ? me.x + hx * on : eye.x, racing ? me.z + hz * on : eye.z, hx, hz);
      }
    }
  };
  return u;
}

// ---- how loud they are ----------------------------------------------------------

/** Where people sit: the middle of every piece of the stands and how far it reaches, three numbers to each. */
export function seatsOf(root: THREE.Object3D, crowd: THREE.Material): Float32Array {
  const list: number[] = [];
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.material !== crowd) return;
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    const { center, radius } = m.geometry.boundingSphere!;
    list.push(center.x + m.position.x, center.z + m.position.z, radius);
  });
  return new Float32Array(list);
}

/** What is heard of them at a place. */
export interface Uproar {
  /** How loud all of them are: about 1 beside a full stand while nothing much goes on, 2.5 with the whole of it on its feet, nought out in the country. */
  level: number;
  /** On which side most of them sit, -1 to 1, and how near they are, 0 to 1. */
  side: number;
  near: number;
  /** How much of a feast it is there. */
  feast: number;
  /** How near the boats with their horns are, and on which side. */
  boats: number;
  boatSide: number;
  /** What they last started at (`Mood`), and how many times they have. */
  starts: number;
  what: Shock;
  much: number;
}
export const silence = (): Uproar => ({ level: 0, side: 0, near: 0, feast: 0, boats: 0, boatSide: 0, starts: 0, what: 'roar', much: 0 });

/** How the people sound at a place, with the right hand of whoever listens that way. Pure, but that it writes into `out`, since it is asked in every frame. */
export function uproarOf(m: Mood, x: number, z: number, right: { x: number; z: number }, out: Uproar): Uproar {
  const { seats, boats } = m;
  let quiet = 1;
  let side = 0;
  let sum = 0;
  let near = 0;
  for (let k = 0; k < seats.length; k += 3) {
    const dx = seats[k] - x;
    const dz = seats[k + 1] - z;
    const r = 0.7 * seats[k + 2];
    const far = dx * dx + dz * dz;
    if (far >= (r + 260) * (r + 260)) continue;
    const away = Math.sqrt(far);
    const off = Math.max(0, away - r) / 26;
    const much = 1 / (1 + off * off);
    quiet *= 1 - 0.75 * much;
    near = Math.max(near, much);
    sum += much;
    side += (much * (dx * right.x + dz * right.z)) / Math.max(away, 12);
  }
  // Whoever comes by besides the player, and the waves as they go past.
  let others = 0;
  for (let k = 1; k < HOTS; k++) {
    const h = m.hot.value[k];
    others = Math.max(others, h.z * Math.max(0, 1 - Math.sqrt((h.x - x) ** 2 + (h.y - z) ** 2) / h.w));
  }
  let past = 0;
  for (let k = 0; k < WAVES; k++) {
    const { x: wx, y: wz, z: come, w: joins } = m.wave.value[k];
    const c = m.course.value[k];
    if (!joins || come < 0) continue;
    const along = (x - wx) * c.x + (z - wz) * c.y;
    const beside = (z - wz) * c.x - (x - wx) * c.y;
    past = Math.max(past, joins * Math.exp(-(((along - come) / 24) ** 2) - (beside / 70) ** 2));
  }
  const p = m.party.value;
  const news = m.mood.value.y * Math.min(1, Math.max(0, (p.z - Math.sqrt((p.x - x) ** 2 + (p.y - z) ** 2)) / 15));
  out.feast = Math.max(news, p.w * 0.85);
  out.level = (1 - quiet) * (0.65 + 0.85 * m.mood.value.x + 0.9 * others + 0.45 * past + 1.35 * out.feast);
  out.side = sum ? side / sum : 0;
  out.near = near;
  out.boats = out.boatSide = 0;
  for (let k = 0; k < boats.length; k += 2) {
    const [dx, dz] = [boats[k] - x, boats[k + 1] - z];
    const away = Math.sqrt(dx * dx + dz * dz);
    const much = 1 / (1 + (away / 90) ** 2);
    if (much > out.boats) [out.boats, out.boatSide] = [much, (dx * right.x + dz * right.z) / Math.max(away, 12)];
  }
  out.starts = m.starts;
  out.what = m.what;
  out.much = m.much;
  return out;
}
