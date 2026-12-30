/** What a stop is told in, picture by picture: pure, for the camera that takes them, and for the crew and the ear, who have something to show in one of them. */
import { bares, BOX, cornerOf, LANDED, ROLLS, seconds, shoved, tinkers, wingTimes, workClock, type Plan } from './change';
import { WHEELS } from './damage';
import { HOME, type PitStop } from './race';

export type Take = 'wheels' | 'nose' | 'tail' | 'engine' | 'corner' | 'push' | 'above' | 'own';

/**
 * A stop for tyres is the one that is seen fifty times: the whole of it first, always the same and always for as long, and then one of these
 * from close to, which take turns (`Rig.turn`) so that no two stops running are the same film. By the crew's own count of the corners.
 */
export const TURNS: readonly { take: 'corner' | 'above'; w: number }[] = [{ take: 'corner', w: 0 }, { take: 'above', w: 0 }, { take: 'corner', w: 1 }, { take: 'corner', w: 2 }];
/** When that is, on the crew's clock: the guns are done and the old wheels are coming. And how short the first of the two may be. */
const CLOSE = 1.25;
const FIRST = 0.95;
/** Instead of one of those: the corner whose nut did not take (`snagOf`). It uses up nobody's turn. */
export const SNAGGED = (w: number): number => -1 - w;
export function turned(turn: number, tall: boolean): (typeof TURNS)[number] {
  if (turn < 0) return { take: 'corner', w: -1 - turn };
  const it = TURNS[turn % TURNS.length];
  // The corner that has none of its own.
  return tall && it.take === 'above' ? { take: 'corner', w: 3 } : it;
}

/** Seconds of the wheels before a wing gets a picture of its own, and how long any of them has to be there to be read. */
const WHEELS_DONE = 2.45;
const READ = 1.3;
/** Seconds that are shown of the way of a new wing to the car, and of it being done up and slapped once it is on. */
const COMES = 2;
/** The same where there is a corner to show as well. */
const SOON = 0.9;
const ON = [0.62, 0.3] as const;
/** Seconds before a corner by itself could go that its nut is tight, and how much of the work on it there has to be left for a picture. */
const TIGHT = 1.58;
const SEEN = 0.7;
/** Seconds after an old wing came off that it has been seen to go: the front one is walked off, the rear one stood on its end, and the stub of either put down. */
const WENT = { nose: 1.2, tail: 1.4, stub: 1.02 };
/** With no more to go by than what there is to do, it is all taken to be bent and still there. */
const guess = ({ jobs }: PitStop): Plan => {
  const has = (part: string): boolean => jobs.some(j => j.part === part);
  return { front: has('frontWing') ? 'bent' : 'fine', rear: has('rearWing') ? 'bent' : 'fine', engine: has('engine'), wheels: WHEELS.map(w => (has(w) ? 'gone' : 'fine')) };
};
/**
 * What a stop is told in, and from how many seconds of the crew's work on. Whatever is wrong with the car is seen being seen to,
 * whatever else takes longer: a wing coming off and going on, and with two of them either in its turn; a broken corner while
 * the rest is done or has to wait; and the wheels, for as long as there is time.
 */
export function story(p: PitStop, tall: boolean, plan: Plan, turn: number): [Take, number][] {
  // To one that is well off its marks the crew have a way to run, and that is seen from outside as soon as they set off.
  const sets = (p.late > 0.6 ? 0.45 : p.late + 0.3) - p.late;
  // And how it is pushed the rest of the way, where that takes long enough to be looked at.
  const pushed = shoved(p.off, p.late, p.fine ?? 0, 99) !== 0 && ROLLS - 0.03 - sets >= READ - 0.02;
  const from = pushed ? ROLLS - 0.03 : sets;
  const last = p.total - p.late - homeOf(p) - READ;
  const lame = cornerOf(plan);
  const corner = lame >= 0;
  /** A hub with no wheel on it is what anybody would ask about, so it is seen before all of them are. */
  const lost = corner && plan.wheels[lame] === 'gone';
  /** Until when there is anybody at it, and whether enough of that is left from then on for a picture. */
  const mended = corner ? seconds(plan).wheels[lame] - TIGHT : 0;
  const worth = (at: number): boolean => mended - at >= SEEN;
  const times = wingTimes(plan);
  const wings = (['front', 'rear'] as const).flatMap(k => (times[k] ? [{ part: k, at: k === 'front' ? 'nose' : 'tail', ...times[k] } as const] : [])).sort((a, b) => a.home - b.home);
  const out: [Take, number][] = pushed ? [['push', sets]] : [];
  /** The next picture, from then on, unless there is no time left for it; what went before it is long enough. */
  const cut = (take: Take, at: number): void => {
    if (out.at(-1)?.[0] !== take) out.push([take, Math.min(last, Math.max(at, (out.at(-1)?.[1] ?? from - READ) + READ))]);
  };
  if (!wings.length) {
    if (!plan.engine) {
      if (lost) cut('corner', from);
      cut('wheels', from);
      if (corner) cut('corner', 2.75);
      else out.push([turned(turn, tall).take, Math.max(from + FIRST, CLOSE)]);
    } else if (corner) {
      // The new box goes into the engine while the corner is still in pieces, so either has its own half of the time.
      cut('corner', from);
      cut('engine', BOX.out - 0.1);
    } else {
      cut(tall || pushed ? 'engine' : 'wheels', from);
      cut('engine', 0);
    }
    return out;
  }
  const [a, b] = wings;
  /** All of them at once is for whoever has nothing wrong with his engine: else somebody is at that, and is what there is to see between two pictures of a wing. */
  const others = plan.engine ? 'engine' : 'wheels';
  let room = corner;
  let seen = from;
  if (!b && !corner && (!tall || plan.engine)) {
    // A wing that has to come off, at either end, is in somebody's hands from the first second, and that is what to look at; then all of them, or whoever is at the engine, and back to it as the new one comes.
    cut(a.at, from);
    const went = a.off + (plan[a.part] === 'gone' ? WENT.stub : WENT[a.at]);
    if (a.home - SOON - went > READ - 0.4) cut(others, went);
    cut(a.at, a.home - SOON);
    // One that was gone is on so soon that the engine has the end of it.
    if (plan.engine && !out.some(q => q[0] === 'engine') && last >= a.home + ON[0]) cut('engine', a.home + ON[0] + 0.1);
  } else if (!b) {
    // Both ends of the car do not fit on a phone held upright: there it is the wing from the first.
    // With a wheel gone as well it is that, or the old wing if there is one to be seen going.
    cut(lost && !plan.engine ? (plan[a.part] === 'bent' ? a.at : 'corner') : (tall && !plan.engine) || a.home - COMES - from < (corner ? 0.6 : 1) * READ ? a.at : others, from);
    const late = a.home - SOON;
    if (corner && late - from >= 2 * READ && worth(Math.min(2.4, late - READ))) {
      cut('corner', Math.min(2.4, late - READ));
      room = false;
    }
    // Where the corner takes longest it has the end of it, and the wing is there in time for that.
    cut(a.at, room ? Math.min(late, a.home + ON[1] - READ) : corner ? late : Math.min(WHEELS_DONE, a.home - COMES));
  } else {
    // What comes off is seen to go, one after the other, and then what goes on is seen to come.
    // The stubs of two that are gone are taken off at once, and one of them is enough.
    // With an engine to see to as well that is seen to go only just, or there is no time for it.
    const old = wings.filter(w => plan[w.part] === 'bent').sort((x, y) => x.off - y.off);
    for (const w of old.length ? old : wings.filter(w => w.part === 'front')) {
      cut(w.at, Math.min(seen, w.off - 0.16));
      seen = w.off + (plan.engine ? 0.55 : WENT[w.at]);
    }
    let owed = plan.engine;
    for (const w of wings) {
      // A shade sooner with a corner and an engine to see to as well, which between two wings that are both bent is what makes room for the engine.
      const before = w.home - (owed && corner && w === a ? 0.71 : 0.65);
      const till = Math.min(last, before);
      const gap = (): number => till - Math.max(seen, (out.at(-1)?.[1] ?? 0) + READ) + 0.02;
      // The corner comes in wherever there is a moment to spare between two of them, and so does whoever is at the engine, last of all.
      // With a moment for one of them a rear corner stands back: it is beside the tail, and in that picture.
      if (room && worth(seen) && out.length && gap() >= (owed && lame > 1 && till - READ >= AT_IT(plan) ? 2 : 1) * READ) {
        // Whoever is at the engine has the tail's picture for longer, if that is all he has.
        cut('corner', owed && gap() < 2 * READ - 0.3 && out.at(-1)?.[0] === 'tail' ? till - READ : seen);
        room = false;
        // It gives a little of that up, if whoever is at the engine has to have a moment of his own later on.
        seen = !owed ? till : gap() >= READ ? till - READ : Math.max(seen + READ, till - 0.3);
      }
      if (owed && till - READ >= AT_IT(plan) && gap() >= READ) {
        cut('engine', till - READ);
        owed = false;
        seen = till;
      }
      // From the back of the car whoever is at the engine is in it too, so with that to show it is not left sooner than it has to be.
      cut(w.at, owed && out.at(-1)?.[0] === 'tail' ? before : Math.min(seen, before));
      seen = w.home + (owed && corner ? ON[1] : ON[0]);
    }
  }
  // A wing that is on before the corner is done leaves it the rest.
  const end = (b ?? a).home;
  if (room && last >= end + ON[1] && worth(Math.min(last, end + ON[0]))) cut('corner', Math.min(last, end + ON[0]));
  return out;
}
/** Seconds until whoever sees to an engine beside a wing is at it: one of the corner's own has the wheel to bring first. */
const AT_IT = (plan: Plan): number => (tinkers(plan) < 0 && plan.rear !== 'fine' ? 2.7 : 0.6);

const lids = new WeakMap<PitStop, number>();
/**
 * When the lid in the engine's cover is opened, on the crew's clock (`LID` in change.ts), in a stop where the cover itself stays on: as its
 * picture begins, so that all of it is seen, or in the first of the tail that he is in if it has none.
 */
export function mendsAt(p: PitStop, plan: Plan): number {
  let at = lids.get(p);
  if (at === undefined) {
    const list = plan.engine && !bares(plan) ? story(p, false, plan, 0) : [];
    const own = list.find(q => q[0] === 'engine');
    lids.set(p, at = own ? Math.max(own[1] + 0.1, AT_IT(plan) + 0.18) : Math.max((list.find(q => q[0] === 'tail')?.[1] ?? 0) + 0.3, AT_IT(plan) + 0.18));
  }
  return at;
}

/** With a wing to do up it is as late as the first arm of the count leaves room for, so that the ratchets and the slap are seen. */
const DONE_UP = 1.2;
/** Seconds before the car goes that the picture is the player's own again: with tyres alone as the nose hits the ground, so that the weight of it is seen and the cut falls on the bang. */
const homeOf = (p: PitStop): number => (p.jobs.some(j => j.part === 'frontWing' || j.part === 'rearWing') ? DONE_UP : p.jobs.length > 1 ? Math.min(HOME, LANDED + 0.03) : LANDED - 0.02);
/** What to show: the player's own view until the crew are at it, their work, and home in good time for the board. */
export function takeOf(p: PitStop, tall = false, plan = guess(p), turn = 0): Take {
  if (p.left < homeOf(p)) return 'own';
  return story(p, tall, plan, turn).findLast(([, from]) => workClock(p) >= from)?.[0] ?? 'own';
}
