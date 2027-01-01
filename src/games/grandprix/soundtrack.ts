/**
 * The records the Grand Prix plays: real tracks by seven artists, CC BY or CC0,
 * cut and levelled by `scripts/grandprix/music.sh`, played by the engine's
 * `createRecords` in an order that this device remembers (`createOrder`).
 */
import type { GameAudio } from '../engine/audio';
import { createRecords, type Order, type Records, type Tune } from '../engine/records';
import { RANK, myTurn } from './turns';
import rock from './assets/music/black-rock.mp3?url';
import blown from './assets/music/blown-away.mp3?url';
import star from './assets/music/dark-star.mp3?url';
import disco from './assets/music/disco-con-tutti.mp3?url';
import district from './assets/music/district-four.mp3?url';
import action from './assets/music/eighties-action.mp3?url';
import exhilarate from './assets/music/exhilarate.mp3?url';
import freak from './assets/music/furious-freak.mp3?url';
import roadway from './assets/music/hot-roadway.mp3?url';
import hotrock from './assets/music/hotrock.mp3?url';
import metalmania from './assets/music/metalmania.mp3?url';
import wave from './assets/music/newer-wave.mp3?url';
import protofunk from './assets/music/protofunk.mp3?url';
import pump from './assets/music/pump.mp3?url';
import raving from './assets/music/raving-energy.mp3?url';
import ready from './assets/music/ready-aim-fire.mp3?url';
import nightlife from './assets/music/retroracing-nightlife.mp3?url';
import rhinoceros from './assets/music/rhinoceros.mp3?url';
import theme from './assets/music/rock-theme.mp3?url';
import rocket from './assets/music/rocket-power.mp3?url';
import shiny from './assets/music/shiny-tech.mp3?url';
import steppin from './assets/music/steppin-up.mp3?url';
import surf from './assets/music/surf-riot.mp3?url';
import there from './assets/music/there-it-is.mp3?url';

export type Mood = 'menu' | 'race' | 'podium';

const BY_4 = ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'] as const;
/** Everybody who made it, in the names they ask to be known by, with where they are to be found and their terms. */
const ARTISTS = {
  kevin: { name: 'Kevin MacLeod', link: 'https://incompetech.com', licence: BY_4 },
  alexandr: { name: 'Alexandr Zhelanov', link: 'https://soundcloud.com/alexandr-zhelanov', licence: BY_4 },
  marcelo: { name: 'Marcelo Fernandez', link: 'http://www.marcelofernandezmusic.com', licence: BY_4 },
  bogart: { name: 'Bogart VGM', link: 'https://www.facebook.com/BogartVGM/', licence: BY_4 },
  joe: { name: 'Joe Baxter-Webb', link: 'https://opengameart.org/content/surf-riot', licence: BY_4 },
  dan: { name: 'Dan Knoflicek', link: 'https://opengameart.org/content/steppin-up', licence: ['CC BY 3.0', 'https://creativecommons.org/licenses/by/3.0/'] },
  minto: { name: 'MintoDog', link: 'https://opengameart.org/content/hot-roadway', licence: ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'] }
} as const;

export interface Track extends Tune {
  by: keyof typeof ARTISTS;
}
const by = (who: Track['by'], title: string, url: string): Track => ({ title, url, by: who });

export const TUNES: Record<Mood, readonly Track[]> = {
  menu: [by('kevin', 'Eighties Action', action), by('kevin', 'Disco con Tutti', disco), by('kevin', 'Newer Wave', wave), by('kevin', 'Protofunk', protofunk), by('kevin', 'Rocket Power', rocket)],
  race: [
    by('kevin', 'Exhilarate', exhilarate), by('kevin', 'Blown Away', blown), by('kevin', 'Ready Aim Fire', ready), by('kevin', 'Furious Freak', freak), by('kevin', 'Shiny Tech', shiny),
    by('alexandr', 'Rock_Theme', theme), by('marcelo', 'Black Rock', rock), by('kevin', 'Hotrock', hotrock), by('kevin', 'District Four', district), by('minto', 'Hot Roadway', roadway),
    by('bogart', 'Retroracing Nightlife', nightlife), by('joe', 'Surf Riot', surf), by('kevin', 'Rhinoceros', rhinoceros), by('kevin', 'Raving Energy (faster)', raving), by('kevin', 'Metalmania', metalmania)
  ],
  podium: [by('kevin', 'Pump', pump), by('kevin', 'Dark Star', star), by('kevin', 'There It Is', there), by('dan', 'Steppin Up!', steppin)]
};
/** The pairs whose sound measured nearest to one another: never one straight after the other. */
export const ALIKE: readonly (readonly [string, string])[] = [['Metalmania', 'Ready Aim Fire'], ['Hot Roadway', 'Blown Away'], ['Rock_Theme', 'Furious Freak']];

/** What the licences ask to be said, by artist. */
export const MUSIC_CREDITS = (Object.keys(ARTISTS) as Track['by'][]).map(who => ({
  ...ARTISTS[who], titles: Object.values(TUNES).flat().filter(q => q.by === who).map(q => q.title)
}));
export const artistOf = (tune: Tune): string => ARTISTS[(tune as Track).by].name;

const HEARD = 'arcade-gp-heard';
type Heard = Partial<Record<Mood, { round: string[]; last: string }>>;
function remembered(): Heard {
  try {
    const all = JSON.parse(localStorage.getItem(HEARD) ?? '{}') as Record<string, { round?: unknown; last?: unknown }> | null;
    return Object.fromEntries(Object.entries(all ?? {}).filter(([, v]) => Array.isArray(v?.round)).map(([k, v]) => [k, { round: v.round, last: String(v.last) }]));
  } catch {
    return {};
  }
}

/** Shuffled, and every one of a mood once before any of them twice, from one visit to the next. A track that comes new to the game is among those still to be heard. */
export function createOrder(tunes: Record<Mood, readonly Tune[]> = TUNES, random: () => number = Math.random): Order<Mood> {
  const heard = remembered();
  const drawn: Partial<Record<Mood, Tune>> = {};
  const clash = (a: string, b: string): boolean => a === b || ALIKE.some(p => p.includes(a) && p.includes(b));
  /** One of them to begin with, such that the others can follow without two that are alike together. */
  const draw = (left: readonly Tune[], last: string): Tune => {
    let list: Tune[] = [];
    for (let go = 0; go < 60; go++) {
      const rest = [...left];
      list = [];
      while (rest.length) list.push(...rest.splice(Math.floor(random() * rest.length), 1));
      if (list.every((q, k) => !clash(q.title, k ? list[k - 1].title : last))) break;
    }
    return list[0];
  };
  return {
    next(mood) {
      const { round = [], last = '' } = heard[mood] ?? {};
      const left = tunes[mood].filter(q => !round.includes(q.title));
      return (drawn[mood] ??= draw(left.length ? left : tunes[mood], last));
    },
    took(mood, { title }) {
      delete drawn[mood];
      const round = [...(heard[mood]?.round ?? []), title];
      heard[mood] = { round: tunes[mood].every(q => round.includes(q.title)) ? [] : round, last: title };
      try {
        localStorage.setItem(HEARD, JSON.stringify(heard));
      } catch {
        // Private mode, or full: the next visit begins with any of them.
      }
    }
  };
}

/** Under the engine in a race, a little more present in the menus. */
const LEVEL: Record<Mood, number> = { menu: 0.5, race: 0.4, podium: 0.6 };

export type Soundtrack = Records<Mood>;

/** On a slow line two megabytes of music would hold up the circuit, so whatever else is on its way goes first. */
const later = async (url: string, signal: AbortSignal): Promise<ArrayBuffer> => {
  await myTurn(RANK.sound);
  signal.throwIfAborted();
  const got = await fetch(url, { priority: 'low', signal });
  if (!got.ok) throw new Error(`${got.status} ${url}`);
  return got.arrayBuffer();
};

/** The podium has its moment before the menu's tune comes back. */
export const createSoundtrack = (audio: GameAudio, load = later, order = createOrder()): Soundtrack =>
  createRecords<Mood>(audio, { tunes: TUNES, level: LEVEL, once: { podium: 'menu' }, ducks: ['race'], load, order, ahead: true });
