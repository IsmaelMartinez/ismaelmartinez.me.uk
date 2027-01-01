/**
 * The hands that drive a career. `keyboardDriver` of the tests is where the eyes, the keys and the feet here come from, but it drives
 * alone: it can be told neither to go round anybody nor to slide a thumb. These also see the other cars, as late as all the rest,
 * queue behind them or pick a side, go by what is left of the tyres, use the boost, and make one stop where the race wants it and another for anything broken.
 */
import { DS, gapTo, wrap } from '../../../src/games/grandprix/track';
import { lateralGrip, type DriveInput } from '../../../src/games/grandprix/car';
import { callPit, nextLap, revsOf, type Session } from '../../../src/games/grandprix/race';
import { fromLine, laneOf, lanePace, lanePath, pitSide } from '../../../src/games/grandprix/pits';
import { wantsPit } from '../../../src/games/grandprix/damage';
import { pitWindow } from '../../../src/games/grandprix/stops';
import { clamp, seededRng } from '../../../src/games/engine/math';
import { lineDriver, type Hands } from '../../../tests/games/grandprix-policies';

interface Kind extends Omit<Hands, 'seed' | 'pits'> {
  /** What they dare in the rain. */
  wet: number;
  thumb?: boolean;
  /** Has yet to find the button for the boost. */
  plain?: boolean;
}
const KINDS: Record<'sharp' | 'keys' | 'thumb' | 'beginner', Kind> = {
  sharp: { lag: 0.17, tap: 0.08, pace: 0.96, hold: 0.45, wet: 0.9 },
  keys: { lag: 0.2, tap: 0.09, pace: 0.9, hold: 0.45, wet: 0.85 },
  thumb: { lag: 0.2, tap: 0, pace: 0.92, hold: 0, wet: 0.87, thumb: true },
  beginner: { lag: 0.3, tap: 0.13, pace: 0.75, hold: 0.4, wet: 0.72, plain: true }
};
/** Somebody who gets better: a little every race, and more at a circuit they have driven before. */
function learner(races: number, here: number): Kind {
  const k = 1 - Math.exp(-(races + 4 * here) / 14);
  return { lag: 0.25 - 0.08 * k, tap: 0.11 - 0.03 * k, pace: 0.82 + 0.13 * k, hold: 0.42, wet: 0.78 + 0.1 * k };
}

export type Driver = (s: Session) => DriveInput;
/** Whoever drives the next race or qualifying lap, after `races` of them, `here` of them at this circuit. */
export function handsOf(name: string, seed: number, races: number, here: number): Driver {
  const kind = name === 'learner' ? learner(races, here) : KINDS[name as keyof typeof KINDS];
  // Tidy laps quicker than most people and never misses a bend: what the game is worth to whoever makes no mistakes.
  const drive = name === 'tidy' ? lineDriver(0.97, true) : person(kind, seed);
  let [foot, told] = [false, -1];
  return s => {
    const c = s.cars[s.player];
    if (s.phase === 'grid') {
      foot = revsOf(c) < 0.5 + (foot ? 0.2 : 0.08);
      return { steer: 0, throttle: foot ? 1 : 0, brake: 0, boost: false };
    }
    const window = pitWindow(s.laps);
    const n = c.lap + 1;
    if (s.wear && !c.boxing && !c.pit && n > 0 && n < s.laps && told !== n && c.dist / s.track.length - c.lap > 0.5) {
      // One goes in as soon as it pays, the others at the end of it or the lap before; and anybody with something broken, as the rivals do.
      if (wantsPit(c.health) || (window && !c.stops && n >= (name === 'tidy' ? window[0] : Math.max(window[0], window[1] - (seed % 2))))) {
        callPit(s);
        told = n;
      }
    }
    return drive(s);
  };
}

function person(h: Kind, seed: number): Driver {
  const STEP = 1 / 120;
  const { lag, tap } = h;
  const rng = seededRng(seed * 7919 + 13);
  const inLane = lineDriver(0.9);
  const seen: { a: number; x: number; z: number; course: number; v: number; r: number; i: number; d: number; others: [gap: number, d: number, v: number][] }[] = [];
  let [key, since, gas, brake, footed, aim, glance, side] = [0, 9, 1, 0, 9, 0, 0, 0];
  return s => {
    const t = s.track;
    const c = s.cars[s.player];
    if (c.pit && c.pit.phase !== 'out') return inLane(s);
    seen.push({
      x: c.x, z: c.z, a: c.a, course: c.a + Math.atan2(c.vy, Math.max(3, c.vx)), v: c.vx, r: c.r, i: c.place.i, d: c.place.d,
      others: s.cars.filter(q => q !== c && !q.pit).map(q => [gapTo(c.place.s, q.place.s, t.length), q.place.d, q.vx])
    });
    if (seen.length > lag / STEP + 1) seen.shift();
    const o = seen[0];
    since += STEP;
    footed += STEP;
    if ((glance -= STEP) <= 0) [glance, aim] = [0.35, (rng() - 0.5) * 1.2];
    const course = o.course + (o.r * lag) / 2;
    const nose = o.a + o.r * lag * 0.8;
    const look = clamp(o.v * 0.62, 9, 60);
    const at = wrap(o.i + Math.round((o.v * lag) / DS) + Math.round(look / DS), t.n);
    const bend = (to: number, by: number): number => {
      let most = 0;
      for (let q = 0; q < to; q += by) most = Math.max(most, Math.abs(t.lineK[wrap(c.place.i + q, t.n)]));
      return most;
    };
    const L = laneOf(t);
    const u = fromLine(t, c.place.s);
    const coming = Boolean(c.pit || (c.boxing && !nextLap(s) && u > L.off - 260 && u < 0));
    let d = clamp(t.line[at] + aim, -t.half + 1.2, t.half - 1.2);
    let follow = Infinity;
    if (coming && (c.pit || u > L.off - Math.min(40, c.vx * 0.8))) d = pitSide(t) * (lanePath(t, clamp(u + o.v * lag + look, L.off, L.on)) + aim * 0.5);
    else {
      const straight = bend(26, 2) < 1 / 150;
      let near = Infinity;
      for (const [gap, qd, qv] of o.others) {
        const across = qd - o.d;
        if (gap < -5.5 || gap > 40) continue;
        if (gap <= 5.5) {
          near = 0;
          side = across > 0 ? -1 : 1;
          d = side < 0 ? Math.min(d, qd - 3) : Math.max(d, qd + 3);
          continue;
        }
        if (Math.abs(across) < 2.4) follow = Math.min(follow, qv + Math.max(-3, (gap - 7.5) * 0.9));
        if (gap < near && gap < 28 && o.v > qv - 1 && straight && Math.abs(across) < 3.2) {
          near = gap;
          const inside = Math.sign(t.lineK[wrap(c.place.i + 50, t.n)]) || 1;
          const open = (way: number): boolean => Math.abs(qd + way * 2.9) < t.half - 1.1;
          if (!side || !open(side)) side = open(inside) ? inside : -inside;
          d = qd + side * 2.9;
        }
      }
      if (near === Infinity) side = 0;
      d = clamp(d, -t.half + 1.1, t.half - 1.1);
    }
    const dx = t.x[at] - t.tz[at] * d - o.x - Math.cos(course) * o.v * lag;
    const dz = t.z[at] + t.tx[at] * d - o.z - Math.sin(course) * o.v * lag;
    const grip = lateralGrip(c.spec, o.v);
    const want = (2 * Math.sin(Math.atan2(dz, dx) - nose)) / Math.hypot(dx, dz) / Math.min(1 / 7.5, grip / Math.max(1, o.v * o.v));
    if (h.thumb) {
      // It slides, five full widths a second at the most, and lands a little off.
      const to = Math.abs(want) < 0.1 ? 0 : clamp(want * 1.15 + aim * 0.08, -1, 1);
      key += clamp(to - key, -5 * STEP, 5 * STEP);
    } else if (since >= tap) {
      const way = Math.sign(want);
      let next = 0;
      if (Math.abs(want) > h.hold) next = way;
      else if (Math.abs(want) >= 0.14) next = key ? (way !== key || since >= tap * 1.2 ? 0 : key) : since >= (tap * 0.6) / Math.abs(want) ? way : 0;
      if (next !== key) [key, since] = [next, 0];
    }
    if (footed >= 0.1) {
      const pace = t.def.wet ? h.wet : h.pace;
      const left = Math.sqrt(c.hurt.grip * c.hurt.front);
      const dare = (i: number, far = 0): number => coming && u + far >= L.off ? (u + far > L.lane ? 90 : lanePace(t, u + far) * 0.95) : left * c.profile[i] * (1 - (1 - pace) * clamp((84 - c.profile[i]) / 14, 0, 1));
      const here = o.i + Math.round((o.v * lag) / DS);
      let need = o.v > follow + 3 ? 0.75 : 0;
      for (let q = 2; q < 90; q += 2) {
        const v = dare(wrap(here + q, t.n), q * DS);
        if (o.v > v) need = Math.max(need, (o.v * o.v - v * v) / (2 * q * DS) / (grip * 0.92));
      }
      const foot = need > (brake ? 0.35 : 0.68) ? 1 : 0;
      const go = foot || o.v > dare(wrap(here, t.n)) * 1.03 || o.v > follow ? 0 : 1;
      if (foot !== brake || go !== gas) [brake, gas, footed] = [foot, go, 0];
    }
    return { steer: key, throttle: gas, brake, boost: !h.plain && gas > 0 && c.boost > (c.boosting ? 0.02 : 0.45) && c.vx > 40 && bend(50, 5) < 0.003 };
  };
}
