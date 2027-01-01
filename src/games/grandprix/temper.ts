/**
 * What makes each car itself, for the hands, the ear and the eye alike: eight teams, eight tempers. None of it makes a car quicker or
 * slower than its place in `teams.ts` says: whatever is given at one end of a straight is paid for at the other (`drive`), to within a
 * seventh of one per cent of a lap anywhere (`grandprix-temper.test.ts`). The best car is the plain one, since the medals and the practice
 * times are driven in it. In the rain all of them handle and pull alike. Pure and DOM-free.
 */
import { BASE, PLAIN, scaleSpec, WET_GRIP, type CarSpec, type Feel } from './car';
import { TEAMS, type TeamId } from './teams';

export interface Temper {
  /** How it answers the hands. */
  feel: Feel;
  /** How it pulls: `low` out of slow corners and `top` at the end of a straight, and the share of its power and grip that pays for them. */
  drive: { low: number; top: number; power: number; grip: number };
  /** How it leans: how far in roll and in pitch against the others, and how soft its springs are, 1 being as they were. */
  body: { roll: number; pitch: number; soft: number };
  /** The engine's own voice over the recording of its kind: how high it turns, what the body adds below, dB, and how much of the top is let through, Hz; and how readily it pops when the driver lifts. */
  voice: { pitch: number; body: number; air: number; pops: number };
  /** Whether gears are changed at the back of the wheel, as two or three of the best had it, or with the lever beside it. */
  paddles: boolean;
}

const EVEN = { low: 0, top: 0, power: 1, grip: 1 } as const;
export const TEMPER: Record<TeamId, Temper> = {
  // The plain one. A V12 with everything on it, and as good at one thing as at another.
  albion: { feel: PLAIN, drive: EVEN, body: { roll: 0.92, pitch: 0.95, soft: 0.95 }, voice: { pitch: 1.045, body: -1.5, air: 18000, pops: 1 }, paddles: true },
  // Planted: it is where it was put, and a little dull for it.
  didcot: { feel: { ...PLAIN, turn: 2.1, rear: 0.22, settle: 8 }, drive: EVEN, body: { roll: 0.72, pitch: 0.75, soft: 0.8 }, voice: { pitch: 1.012, body: 0.5, air: 15000, pops: 0.7 }, paddles: true },
  // The long engine: slow to turn its nose and steady once it has, nothing much out of a hairpin and nothing in front of it at the end of a straight.
  rossa: { feel: { ...PLAIN, turn: 2.9, front: 1.2, rear: 0.18, settle: 6 }, drive: { low: -0.05, top: 0.03, power: 0.977, grip: 1.003 }, body: { roll: 1, pitch: 1.2, soft: 1.1 }, voice: { pitch: 1.075, body: -3, air: 18000, pops: 1.5 }, paddles: true },
  // Short and light, and out of slow corners before the others have finished turning.
  verdant: { feel: { ...PLAIN, turn: 1.5, front: 0.82, rear: 0.16, settle: 6 }, drive: { low: 0.09, top: 0, power: 1.008, grip: 0.9935 }, body: { roll: 0.95, pitch: 1, soft: 0.95 }, voice: { pitch: 0.955, body: 3, air: 13000, pops: 1.7 }, paddles: false },
  tyrone: { feel: PLAIN, drive: EVEN, body: { roll: 1, pitch: 1, soft: 1 }, voice: { pitch: 0.985, body: 1.5, air: 12000, pops: 1 }, paddles: false },
  // Nervous: the tail comes round when the driver lifts.
  azur: { feel: { ...PLAIN, turn: 1.62, rear: 0.13, settle: 5.5, lift: 0.07 }, drive: EVEN, body: { roll: 1.1, pitch: 1.15, soft: 1.15 }, voice: { pitch: 1.035, body: -1, air: 17000, pops: 1.4 }, paddles: false },
  // Forgiving, and soft all over.
  emerald: { feel: { ...PLAIN, turn: 2.1, front: 1.3, rear: 0.19, settle: 6 }, drive: { low: 0.05, top: 0, power: 0.998, grip: 0.9975 }, body: { roll: 1.3, pitch: 1.2, soft: 1.3 }, voice: { pitch: 0.93, body: 4, air: 11000, pops: 0.8 }, paddles: false },
  // Loose on the throttle, which is half the fun of it, and caught again soon enough: it is the first car anybody is given.
  // With twice as much out of slow corners it gave a tidy driver 0.44 places a race on medium over 192 of them (0.12 either way), though no lap alone was quicker.
  faenza: { feel: { ...PLAIN, turn: 1.8, front: 0.95, rear: 0.115, settle: 6, power: 1.03 }, drive: { low: 0.03, top: 0, power: 1, grip: 0.998 }, body: { roll: 1.2, pitch: 1.1, soft: 1.2 }, voice: { pitch: 0.975, body: 3.5, air: 14000, pops: 2 }, paddles: false }
};

export function specFor(team: TeamId, wet: boolean): CarSpec {
  const t = TEAMS[team];
  if (wet) return scaleSpec(BASE, t.power, t.grip * WET_GRIP);
  const { low, top, power, grip } = TEMPER[team].drive;
  return { ...scaleSpec(BASE, t.power * power, t.grip * grip), low, top };
}
