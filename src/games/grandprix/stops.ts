/**
 * When to stop for tyres. A set can be nursed to the end of a race, slower all the way, so whoever wants to finish well stops
 * once: near the middle is quickest, and a lap to either side costs next to nothing. The laps the player is told about, the
 * rivals' plans and whether another stop is worth making all come from the same few numbers. Pure and DOM-free.
 */
import { tyreGrip } from './damage';
import type { Session } from './race';
import type { TeamId } from './teams';

/**
 * Laps a set lasts in a race of so many. In a short race one lap has to be bad enough by itself to be worth a stop; in a long
 * one the same is spread over several, so that it is never a fall off a cliff. A race of one lap wants no stop.
 */
export const lifeOf = (laps: number): number => Math.max(1.5, 1.14 * laps - 1);

/** What `n` laps cost on a set with `left` in it, in laps of time: a tenth of the grip is a twentieth of the lap, and a third of it a quarter. */
function lost(left: number, n: number, life: number): number {
  let sum = 0;
  for (let at = 0.05; at < n; at += 0.1) {
    const gone = 1 - tyreGrip(left - at / life);
    sum += (0.5 * gone + 0.64 * gone * gone) / 10;
  }
  return sum;
}
/** What a stop costs, by the same measure. */
const STOP = 0.18;
/** And in metres of road that is not driven meanwhile. */
export const STOP_LOSS = 900;

/** Whether new tyres win back what fetching them costs, at the end of a lap with `togo` more to run in a race of `laps`. */
export const stopPays = (left: number, togo: number, laps: number): boolean => lost(left, togo, lifeOf(laps)) - lost(1, togo, lifeOf(laps)) > STOP;

/** The first and the last lap at whose end a stop costs no more than a second or two against the best of them, or null when none pays. */
export function pitWindow(laps: number): [number, number] | null {
  const life = lifeOf(laps);
  const cost = Array.from({ length: laps - 1 }, (_, k) => lost(1, k + 1, life) + lost(1, laps - k - 1, life));
  const best = Math.min(...cost);
  if (!cost.length || best + STOP > lost(1, laps, life)) return null;
  const good = cost.flatMap((c, k) => (c < best + 0.025 ? [k + 1] : []));
  return [good[0], good[good.length - 1]];
}

/** How many of the rivals try something else: a lap outside the window, or in a race too short to have one, no stop at all. */
const GAMBLE = 0.14;

/**
 * The lap each car means to come in at the end of, nought for not at all. They are spread over the window, so that the lane
 * is never full of the whole field, and two of one team never choose the same lap: they share a crew.
 */
export function pitPlans(teams: TeamId[], laps: number, rng: () => number): number[] {
  const open = pitWindow(laps);
  if (!open) return teams.map(() => 0);
  const [from, to] = open;
  const others = [from - 1, to + 1].filter(n => n > 0 && n < laps);
  const first = new Map<TeamId, number>();
  return teams.map(team => {
    const luck = rng();
    const pick = rng();
    const span = to - from + 1;
    const mate = first.get(team);
    const lap = mate === undefined ? Math.floor(pick * span) : (mate + 1 + Math.floor(pick * (span - 1))) % span;
    first.set(team, lap);
    return luck < GAMBLE ? others[Math.floor(pick * others.length)] ?? 0 : from + lap;
  });
}

/** What the pit wall has to say: the name of the words for it, about whom, and how it looks. */
export interface Word {
  say: 'stopEarly' | 'stopOrNext' | 'goodLap' | 'stopNow' | 'tyresGoing' | 'tyresDone' | 'foePits' | 'cameOut';
  car: number;
  tone: '' | 'good' | 'bad';
}

/**
 * The pit wall, for one race with stops in it. Asked every frame; answers when there is something new to say: that a stop
 * would be well timed (but at the end of the first lap it is a gamble, as the field is still in one bunch and going by costs
 * the better part of what the tyres win), on the first and the last lap that is so of; that it is overdue, twice and no more, and only while it
 * would still pay; on the last lap, that the tyres have had it; that the rival has come in; and whom the stops have got the
 * player past, which is whoever was ahead before the two of them had both been in and is behind now. The rival is always
 * news; of the others, one a lap, or half the field would be read out.
 */
export function pitRadio(laps: number): (s: Session, rival: string | null) => Word | null {
  const open = pitWindow(laps);
  const made: number[] = [];
  const inside: boolean[] = [];
  const served: boolean[] = [];
  const ahead: boolean[] = [];
  const apart: boolean[] = [];
  let told = -1;
  let past = -1;
  let nags = 0;
  return (s, rival) => {
    const me = s.cars[s.player];
    let word: Word | null = null;
    s.cars.forEach((c, k) => {
      if (c.pit?.phase === 'stop') served[k] = true;
      if (served[k] && !c.pit) {
        made[k] = (made[k] ?? 0) + 1;
        served[k] = false;
      }
      if (!inside[k] && c.pit && c.entry.driver.id === rival) word = { say: 'foePits', car: k, tone: '' };
      inside[k] = Boolean(c.pit);
    });
    const stops = made[s.player] ?? 0;
    let near = -1;
    s.cars.forEach((c, k) => {
      if (k === s.player || me.pit || c.pit || (made[k] ?? 0) !== stops) {
        apart[k] = true;
        return;
      }
      const now = c.dist > me.dist;
      if (apart[k] && stops && ahead[k] && !now && !c.finished && (near < 0 || c.entry.driver.id === rival)) near = k;
      apart[k] = false;
      ahead[k] = now;
    });
    const n = me.lap + 1;
    if (near >= 0 && (past !== n || s.cars[near].entry.driver.id === rival)) {
      word = { say: 'cameOut', car: near, tone: 'good' };
      past = n;
    }
    const through = me.dist / s.track.length - me.lap;
    const say = (what: Word['say'], tone: Word['tone']): Word => ({ say: what, car: s.player, tone });
    if (word || told === n || n < 1 || n > laps || me.boxing || me.pit || me.finished) return word;
    if (n === laps) {
      if (through > 0.12 && through < 0.6 && me.health.tyres < 0.2) word = say('tyresDone', 'bad');
      // Half a lap is time enough to make up one's mind and find the button.
    } else if (through < 0.4 || through > 0.85) return null;
    else if (!stops && open && n === open[1]) word = say('stopNow', 'good');
    else if (!stops && open && n === open[0]) word = say(n === 1 ? 'stopEarly' : open[1] - n > 1 ? 'goodLap' : 'stopOrNext', '');
    else if (nags < 2 && me.health.tyres < 0.4 && stopPays(me.health.tyres, laps - n, laps)) {
      nags++;
      word = say('tyresGoing', 'bad');
    }
    if (word) told = n;
    return word;
  };
}
