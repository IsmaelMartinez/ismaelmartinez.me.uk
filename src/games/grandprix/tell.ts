/**
 * What is said to whoever is driving, and when. There is one line for words, right under the mirror, and this decides whose it is:
 * what matters more, what may cut in, what waits, and what is out of date by the time it could be said. It knows nothing of the
 * page. Whatever does not change what the player does next is no line at all but a light at the figure it is about (`hud.flash`).
 */
import type { Word } from './stops';

export type Tone = '' | 'good' | 'bad';
/**
 * Every kind of line there is. `rank`: 0 is safety and what is due at this moment, 6 is praise. `last` is in seconds; without it a
 * line stands for as long as it is held up. One that `cuts` takes the place of anything that matters no more than it does; the
 * others wait their turn, the best of them and only that one.
 */
export const KINDS = {
  /** In the lane: somebody in the box, somebody coming by, a car that is not moving. */
  wait: { rank: 0, cuts: true },
  /** The crew have the car, or it stands where nobody can reach it. */
  drive: { rank: 0, cuts: true },
  /** Going round the wrong way. */
  back: { rank: 0, cuts: true },
  /** Which side of the road the pits are on. */
  side: { rank: 0, last: 3, cuts: true },
  broke: { rank: 0, last: 2.6, cuts: true },
  /** What came of a press, where the button itself cannot say it. */
  answer: { rank: 1, last: 2.4, cuts: true },
  /** How to stop at the box, what came of it, and how to leave the pits. */
  tip: { rank: 1, cuts: true },
  leave: { rank: 1, cuts: true },
  /** Another car for the same piece of road, out of the pits. */
  duel: { rank: 2, cuts: true },
  /** The pit wall. */
  wall: { rank: 3, last: 3.2 },
  news: { rank: 4, last: 2.4 },
  hint: { rank: 5, last: 4 },
  praise: { rank: 6, last: 0.8 }
} as const satisfies Record<string, { rank: number; last?: number; cuts?: boolean }>;
export type Kind = keyof typeof KINDS;

export interface Line {
  kind: Kind;
  text: string;
  tone: Tone;
  /** A figure at the end of it that may change while it is up. */
  figure: string;
  /** Which end of the line an arrow stands at: -1 left, 1 right. */
  way: -1 | 0 | 1;
}
export interface More {
  tone?: Tone;
  figure?: string;
  way?: -1 | 0 | 1;
  /** Whether it is still so: the moment it is not, it goes, said or not. */
  so?: () => boolean;
  /** Told once it has been up for long enough to be read. One that never was may be asked for again. */
  seen?: () => void;
}

/** Seconds a line has at the least before something better that was waiting takes its place, and for which one may wait. */
export const LEAST = 1.2;
export const STALE = 3;

interface Said extends Line {
  so: () => boolean;
  seen?: () => void;
  /** When it was asked for, and until when it is up. */
  at: number;
  until: number;
}
export interface Teller {
  tell(now: number, kind: Kind, text: string, more?: More): void;
  /** Up for as long as it is held, and gone with an empty one. */
  hold(kind: Kind, text: string, more?: More): void;
  unsay(kind: Kind): void;
  hush(): void;
  /** The line to be seen now, if any; never more than one. */
  look(now: number): Line | null;
}

export function createTeller(): Teller {
  let up: Said | null = null;
  let next: Said | null = null;
  const held = new Map<Kind, Said>();
  const rank = (q: Line): number => KINDS[q.kind].rank;
  const best = (): Said | null => [...held.values()].reduce<Said | null>((a, b) => (a && rank(a) <= rank(b) ? a : b), null);
  const made = (kind: Kind, text: string, at: number, until: number, more: More = {}): Said => ({ kind, text, at, until, tone: more.tone ?? '', figure: more.figure ?? '', way: more.way ?? 0, so: more.so ?? (() => true), seen: more.seen });
  const last = (kind: Kind): number => (KINDS[kind] as { last?: number }).last ?? 2;
  const raise = (q: Said, now: number): void => {
    up = { ...q, at: now, until: now + last(q.kind) };
  };
  return {
    tell(now, kind, text, more) {
      const q = made(kind, text, now, 0, more);
      const over = best();
      const free = !up || now >= up.until || !up.so() || up.kind === kind;
      const cuts = 'cuts' in KINDS[kind];
      if ((free || (cuts && rank(q) <= rank(up!))) && (!over || rank(q) < rank(over) || (cuts && rank(q) === rank(over)))) {
        // Whatever had hardly begun gets another go, if nothing better is waiting.
        if (!free && now - up!.at < LEAST && (!next || rank(up!) <= rank(next))) next = { ...up!, at: now + last(kind) };
        raise(q, now);
      } else if (!next || rank(q) <= rank(next)) next = q;
    },
    hold(kind, text, more) {
      if (text) held.set(kind, made(kind, text, 0, Infinity, more));
      else held.delete(kind);
    },
    unsay(kind) {
      if (up?.kind === kind) up = null;
      if (next?.kind === kind) next = null;
      held.delete(kind);
    },
    hush() {
      up = next = null;
      held.clear();
    },
    look(now) {
      if (up && (now >= up.until || !up.so())) up = null;
      if (next && (now - next.at > STALE || !next.so())) next = null;
      const over = best();
      if (next && (!over || rank(next) < rank(over)) && (!up || (rank(next) < rank(up) && now - up.at >= LEAST))) {
        raise(next, now);
        next = null;
      }
      // Of two that matter alike it is the one that will be gone again by itself.
      const shown = up && (!over || rank(up) <= rank(over)) ? up : over;
      if (shown === up && up?.seen && now - up.at >= LEAST) {
        up.seen();
        up.seen = undefined;
      }
      return shown;
    }
  };
}

/** What a word of the pit wall's comes to: a call of its own, a light on the rival's row, one on what the stops have done to the place, or nothing. */
const WALL: Record<Word['say'], 'call' | 'row' | 'stops' | ''> = {
  stopOrNext: 'call', goodLap: 'call', undercut: 'call', foeCover: 'call', foeCoverNext: 'call', stopNow: 'call', softNow: 'call',
  foePits: 'row', foeAnswers: 'row', cameOut: 'stops', stopsWon: 'stops', stopsLost: 'stops',
  // No call is to stay out, and the bar of the tyres says how they are.
  stopEarly: '', tyresGoing: '', tyresDone: ''
};
/** The calls a race may have: one that there is a window, and one that it is closing. */
export const CALLS = 2;
export function createWall(): (say: Word['say']) => 'call' | 'row' | 'stops' | '' {
  let calls = 0;
  return say => (WALL[say] !== 'call' ? WALL[say] : calls++ < CALLS ? 'call' : '');
}
