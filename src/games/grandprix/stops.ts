/**
 * When to stop for tyres. A set can be nursed to the end of a race, slower all the way, so whoever wants to finish well stops
 * once: near the middle is quickest, and a lap to either side costs next to nothing. The laps the player is told about, the
 * rivals' plans and whether another stop is worth making all come from the same few numbers. Pure and DOM-free.
 */
import { SOFT, tyreGrip } from './damage';
import { clocked } from './pace';
import type { Session } from './race';
import type { TeamId } from './teams';

/**
 * Laps a set lasts in a race of so many. In a short race one lap has to be bad enough by itself to be worth a stop; in a long
 * one the same is spread over several, so that it is never a fall off a cliff. A race of one lap wants no stop.
 */
export const lifeOf = (laps: number): number => Math.max(1.5, 1.14 * laps - 1);

/** What `n` laps cost on a set with `left` in it, in laps of time: a tenth of the grip is a twentieth of the lap, and a third of it a quarter. */
function lost(left: number, n: number, life: number, soft = false): number {
  const [lasts, more] = soft ? [life * SOFT.life, SOFT.grip] : [life, 1];
  let sum = 0;
  for (let at = 0.05; at < n; at += 0.1) {
    const gone = 1 - tyreGrip(left - at / lasts) * more;
    sum += (0.5 * gone + 0.64 * gone * gone) / 10;
  }
  return sum;
}
/** What a stop costs, by the same measure. */
const STOP = 0.18;
/** And in metres of road that is not driven meanwhile. */
export const STOP_LOSS = 900;

/** Whether new tyres win back what fetching them costs, at the end of a lap with `togo` more to run in a race of `laps`. */
export const stopPays = (left: number, togo: number, laps: number, soft = false): boolean => lost(left, togo, lifeOf(laps), soft) - lost(1, togo, lifeOf(laps)) > STOP;

/**
 * Whether the softer set is the quicker one to the flag for a stop at the end of that lap. Stop early and it is ruinous, stop late and
 * it wins: that is what makes the lap of the stop a choice between a clear road now and an attack at the end.
 */
export const softPays = (laps: number, lap: number): boolean => laps > lap && lost(1, laps - lap, lifeOf(laps), true) < lost(1, laps - lap, lifeOf(laps)) + 0.004;

/** The first and the last lap at whose end a stop costs no more than a second or two against the best of them, or null when none pays. */
export function pitWindow(laps: number): [number, number] | null {
  const life = lifeOf(laps);
  const cost = Array.from({ length: laps - 1 }, (_, k) => lost(1, k + 1, life) + lost(1, laps - k - 1, life));
  const best = Math.min(...cost);
  if (!cost.length || best + STOP > lost(1, laps, life)) return null;
  const good = cost.flatMap((c, k) => (c < best + 0.025 ? [k + 1] : []));
  return [good[0], good[good.length - 1]];
}

/** How many of the rivals try something else: a lap after the window, or in a race too short to have one, no stop at all. */
const GAMBLE = 0.1;
/** The first two rows have a clear road and stay out; whoever is behind them is held up, and has more to win by being early. */
const FRONT = 4;

/**
 * The lap each car means to come in at the end of, nought for not at all, in the order of the grid. The front of it goes for the
 * end of the window and the rest are spread over it, so that the lane is never full of
 * the whole field. Two of one team never choose the same lap: they share a crew.
 */
export function pitPlans(teams: TeamId[], laps: number, rng: () => number): number[] {
  const open = pitWindow(laps);
  if (!open) return teams.map(() => 0);
  const [from, to] = open;
  const first = new Map<TeamId, number>();
  return teams.map((team, k) => {
    const luck = rng();
    const pick = rng();
    const start = k < FRONT ? Math.ceil((from + to) / 2) : from;
    const all = Array.from({ length: to - from + 1 }, (_, n) => from + n).filter(n => n !== first.get(team));
    const good = all.filter(n => n >= start);
    const choice = good.length ? good : all;
    const lap = choice[Math.floor(pick * choice.length)];
    first.set(team, lap);
    return luck < GAMBLE ? (to + 1 < laps ? to + 1 : 0) : lap;
  });
}

/** What the pit wall has to say: the name of the words for it, about whom, and how it looks. */
export interface Word {
  say: 'stopEarly' | 'undercut' | 'stopOrNext' | 'goodLap' | 'stopNow' | 'softNow' | 'tyresGoing' | 'tyresDone' | 'foePits' | 'foeCover' | 'foeCoverNext' | 'foeAnswers' | 'cameOut' | 'stopsWon' | 'stopsLost';
  car: number;
  tone: '' | 'good' | 'bad';
  /** It is something for the player to do. */
  call: boolean;
  /** Places. */
  n?: number;
}

/** Seconds behind another car within which its wake and its pace are the player's, and the part of a lap that makes that a train. */
export const STUCK = 1.5;
const TRAIN = 0.5;

/** Seconds to the named rival beyond which there is nothing to answer, and beyond which it is not even news. */
const RIVALRY = 8;
const ELSEWHERE = 25;

/**
 * The pit wall, for one race with stops in it. Asked every frame; answers when there is something new to say.
 *
 * To the player: behind the rival for most of a lap, that a stop now would jump them, once, as soon as the window opens (any sooner loses seconds at the other end of the race); with
 * a clear road ahead, to stay out for the end of it; that it is overdue, twice and no more, and only while it would still pay; and on
 * the last lap, that the tyres have had it.
 *
 * About the others: that the rival has come in, or is coming in because the player did; and what the stops have come to. Whoever was
 * ahead before the two of them had both been in and is behind now was passed by the stop, wherever on the road it came about, and
 * the other way round. The rival is always news by name; the rest are added up and told once the lane is empty.
 */
export function pitRadio(laps: number): (s: Session, rival: string | null) => Word | null {
  const open = pitWindow(laps);
  const made: number[] = [];
  const inside: boolean[] = [];
  const served: boolean[] = [];
  const ahead: boolean[] = [];
  const apart: boolean[] = [];
  const won = new Set<number>();
  const lost = new Set<number>();
  let told = -1;
  let nags = 0;
  let offered = false;
  let answered = false;
  /** Seconds of this lap, and those of them spent right behind somebody. */
  let [lap, was, train, whole] = [-1, 0, 0, 0];
  return (s, rival) => {
    const me = s.cars[s.player];
    let word: Word | null = null;
    const mine = me.dist > 0 ? clocked(s.clock, s.track.length, me.dist) : 0;
    // Whoever is next up the road, and by how much.
    let next = -1;
    s.cars.forEach((c, k) => {
      if (k !== s.player && !c.pit && !c.finished && c.dist > me.dist && (next < 0 || c.dist < s.cars[next].dist)) next = k;
    });
    const held = next >= 0 && !me.pit && clocked(s.clock, s.track.length, s.cars[next].dist) - mine < STUCK;
    const n = me.lap + 1;
    if (n !== lap) [lap, train, whole] = [n, 0, 0];
    const dt = Math.max(0, Math.min(0.5, s.time - was));
    was = s.time;
    whole += dt;
    if (held) train += dt;

    const stops = made[s.player] ?? 0;
    const covers = !stops && !me.boxing && !me.pit && n < laps && Boolean(open);
    // The next time round there is a way in: the end of this lap, or of the one after it when that is all but over.
    const answer = me.dist / s.track.length - me.lap > 0.9 ? n + 1 : n;
    s.cars.forEach((c, k) => {
      if (c.pit?.phase === 'stop') served[k] = true;
      if (served[k] && !c.pit) {
        made[k] = (made[k] ?? 0) + 1;
        served[k] = false;
      }
      if (!inside[k] && c.pit && c.entry.driver.id === rival && Math.abs(clocked(s.clock, s.track.length, Math.max(0, c.dist)) - mine) < ELSEWHERE) word = { say: covers && Math.abs(clocked(s.clock, s.track.length, Math.max(0, c.dist)) - mine) < RIVALRY && answer < laps && stopPays(me.health.tyres - 1 / lifeOf(laps), laps - answer, laps) ? (answer === n ? 'foeCover' : 'foeCoverNext') : 'foePits', car: k, tone: '', call: false };
      inside[k] = Boolean(c.pit);
      // Not while the player is stopped: there is no time to say it then, and it would be stale afterwards.
      if (c.answers && !answered && !me.pit && !c.pit && c.lap + 1 >= c.plan) {
        answered = true;
        word = { say: 'foeAnswers', car: k, tone: '', call: false };
      }
    });
    const both = made[s.player] ?? 0;
    s.cars.forEach((c, k) => {
      if (k === s.player || me.pit || c.pit || (made[k] ?? 0) !== both) {
        apart[k] = true;
        return;
      }
      const now = c.dist > me.dist;
      if (apart[k] && both && !c.finished && ahead[k] !== undefined && ahead[k] !== now) {
        if (c.entry.driver.id === rival) {
          if (!now) word = { say: 'cameOut', car: k, tone: 'good', call: false };
        } else (now ? lost : won).add(k);
      }
      apart[k] = false;
      ahead[k] = now;
    });
    // Added up when everybody who was coming in this time round has been.
    if (!word && (won.size || lost.size) && !me.pit && !s.cars.some(c => c.pit)) {
      const gain = won.size - lost.size;
      if (gain === 1) word = { say: 'cameOut', car: [...won][0], tone: 'good', call: false };
      else if (gain) word = { say: gain > 0 ? 'stopsWon' : 'stopsLost', car: s.player, tone: gain > 0 ? 'good' : '', call: false, n: Math.abs(gain) };
      won.clear();
      lost.clear();
    }

    const through = me.dist / s.track.length - me.lap;
    const say = (what: Word['say'], tone: Word['tone'], car = s.player): Word => ({ say: what, car, tone, call: true });
    if (word || told === n || n < 1 || n > laps || me.boxing || me.pit || me.finished) return word;
    if (n === laps) {
      if (through > 0.12 && through < 0.6 && me.health.tyres < 0.2) word = say('tyresDone', 'bad');
      // Half a lap is time enough to make up one's mind and find the button.
    } else if (through < 0.4 || through > 0.85) return null;
    else if (!stops && open && !offered && held && train > TRAIN * whole && n >= open[0] && n < open[1]) {
      offered = true;
      told = n;
      // Being stuck is no news, and the button is lit: it is put into words for whoever has never made a stop, and when the one in the way is the rival.
      if (s.nursed || s.cars[next].entry.driver.id === rival) word = say('undercut', 'good', next);
    } else if (!stops && open && n === open[1]) {
      // Somebody who has never been in is told of one thing at a time.
      word = say(!s.nursed && !s.track.def.wet && softPays(laps, n) ? 'softNow' : 'stopNow', 'good');
    } else if (!stops && open && n === open[0]) word = say(n === 1 ? (me.position > 3 || held ? 'stopOrNext' : 'stopEarly') : open[1] - n > 1 ? 'goodLap' : 'stopOrNext', '');
    else if (nags < 2 && me.health.tyres < 0.4 && stopPays(me.health.tyres, laps - n, laps, me.health.soft)) {
      nags++;
      word = say('tyresGoing', 'bad');
    }
    if (word) told = n;
    return word;
  };
}
