/** Which of the other teams' crews are out: there are fewer of them than there are teams, so they go where they will be seen. */
import type { Racer } from '../race';
import { boxAt, fromLine } from '../pits';
import { TEAMS, type TeamId } from '../teams';
import type { Track } from '../track';

/** One of the crews that serve whoever comes, and whether it still has anything to clear up. */
export interface Guest { team: TeamId | null; busy: boolean }

/** Metres up and down the lane that anybody at a box can be made out. */
const FAR = 260;
/** Behind the eye by more than this nothing of a box is in the picture. */
const PAST = 6;
/** What is behind counts as so much further off. */
const BACK = 160;
/** Whoever has been served and has gone is waited for no nearer than this. */
const GOES = 9;

/** Metres from where we look to a team's box, all of them the more for being behind us. */
const awayTo = (t: Track, team: TeamId, eye: number): number => {
  const d = boxAt(TEAMS[team].rank) - eye;
  return d < -PAST ? BACK - d : Math.abs(d);
};

/**
 * Who each of them is to wear next, given where along the lane we look from (metres from the line). The car nearest ahead comes
 * first, stopped or on its way in, then whoever is next along; one that is behind us only when there is nobody in front.
 */
export function guestsFor(t: Track, cars: readonly Racer[], own: TeamId, eye: number, guests: readonly Guest[]): (TeamId | null)[] {
  const want: { team: TeamId; far: number; stops: boolean }[] = [];
  for (const c of cars) {
    const team = c.entry.team;
    if (!c.pit || team === own) continue;
    const gone = c.pit.phase === 'out';
    if (gone && (!c.pit.total || Math.abs(fromLine(t, c.place.s) - boxAt(TEAMS[team].rank)) > GOES)) continue;
    const far = awayTo(t, team, eye);
    if (far > FAR + BACK || want.some(w => w.team === team)) continue;
    // One that is not in its box yet can wait for whoever has nobody at his, the more so the further it still has to come.
    const shy = boxAt(TEAMS[team].rank) - fromLine(t, c.place.s);
    want.push({ team, far: far + (c.pit.phase === 'in' ? Math.max(30, shy) : 0), stops: c.pit.phase === 'stop' });
  }
  want.sort((a, b) => a.far - b.far);
  const next = guests.map(g => g.team);
  const first = want.slice(0, guests.length);
  const free = guests.map((g, k) => k).filter(k => !first.some(w => w.team === next[k]));
  // Those with nothing to do, then those whom nobody sees any more; and never away from under our eyes but for a car that stands there alone.
  const price = (k: number): number => (!next[k] ? 0 : !guests[k].busy ? 1 : awayTo(t, next[k], eye) > BACK ? 2 : 3);
  free.sort((a, b) => price(a) - price(b) || (next[b] && next[a] ? awayTo(t, next[b], eye) - awayTo(t, next[a], eye) : 0));
  for (const w of first) if (!next.includes(w.team)) {
    const k = free.shift();
    if (k === undefined || (price(k) > 2 && !w.stops)) continue;
    next[k] = w.team;
  }
  return next;
}
