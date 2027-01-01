/**
 * The records the Grand Prix plays: real tracks by ten artists, CC BY or CC0,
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
import track from './assets/music/action-track.mp3?url';
import premises from './assets/music/exit-the-premises.mp3?url';
import fuzz from './assets/music/classic-fuzz-rock.mp3?url';
import coolrock from './assets/music/cool-rock.mp3?url';
import cyborg from './assets/music/cyborg-ninja.mp3?url';
import medusae from './assets/music/disco-medusae.mp3?url';
import driving from './assets/music/drive.mp3?url';
import funked from './assets/music/funked-up.mp3?url';
import chunk from './assets/music/funky-chunk.mp3?url';
import ultrastorm from './assets/music/mega-hyper-ultrastorm.mp3?url';
import cruiser from './assets/music/midnight-cruiser.mp3?url';
import motivator from './assets/music/motivator.mp3?url';
import neon from './assets/music/neon-laser-horizon.mp3?url';
import pinball from './assets/music/pinball-spring.mp3?url';
import raceway from './assets/music/pure-raceway.mp3?url';
import gamemenu from './assets/music/racing-game-menu.mp3?url';
import beach from './assets/music/retroracing-beach.mp3?url';
import rivals from './assets/music/retroracing-rival-racers.mp3?url';
import street from './assets/music/sky-blue-street.mp3?url';
import justice from './assets/music/street-justice.mp3?url';
import shimmy from './assets/music/surf-shimmy.mp3?url';
import lead from './assets/music/take-the-lead.mp3?url';
import driver from './assets/music/unstoppable-driver.mp3?url';
import urbania from './assets/music/urbania.mp3?url';
import voltaic from './assets/music/voltaic.mp3?url';
import show from './assets/music/welcome-to-the-show.mp3?url';

export type Mood = 'menu' | 'race' | 'podium';

const BY_4 = ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'] as const;
const CC_0 = ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'] as const;
/** Everybody who made it, in the names they ask to be known by, with where they are to be found and their terms. */
const ARTISTS = {
  kevin: { name: 'Kevin MacLeod', link: 'https://incompetech.com', licence: BY_4 },
  alexandr: { name: 'Alexandr Zhelanov', link: 'https://soundcloud.com/alexandr-zhelanov', licence: BY_4 },
  marcelo: { name: 'Marcelo Fernandez', link: 'http://www.marcelofernandezmusic.com', licence: BY_4 },
  bogart: { name: 'Bogart VGM', link: 'https://www.facebook.com/BogartVGM/', licence: BY_4 },
  joe: { name: 'Joe Baxter-Webb', link: 'https://opengameart.org/content/surf-riot', licence: BY_4 },
  dan: { name: 'Dan Knoflicek', link: 'https://opengameart.org/users/macro', licence: ['CC BY 3.0', 'https://creativecommons.org/licenses/by/3.0/'] },
  minto: { name: 'MintoDog', link: 'https://opengameart.org/users/mintodog', licence: CC_0 },
  zane: { name: 'Zane Little Music', link: 'https://opengameart.org/users/zane-little-music', licence: CC_0 },
  lusho: { name: 'LushoGames', link: 'https://opengameart.org/users/lushogames', licence: CC_0 },
  joth: { name: 'Joth', link: 'https://opengameart.org/users/joth', licence: CC_0 }
} as const;

export interface Track extends Tune {
  by: keyof typeof ARTISTS;
}
const by = (who: Track['by'], title: string, url: string): Track => ({ title, url, by: who });

/** The newer ones go after the older in each mood: `FIRST` counts on it. */
export const TUNES: Record<Mood, readonly Track[]> = {
  menu: [
    by('kevin', 'Eighties Action', action), by('kevin', 'Disco con Tutti', disco), by('kevin', 'Newer Wave', wave), by('kevin', 'Protofunk', protofunk), by('kevin', 'Rocket Power', rocket),
    by('minto', 'Racing Game Menu', gamemenu), by('zane', 'Drive', driving), by('zane', 'Midnight Cruiser', cruiser), by('dan', 'Urbania', urbania), by('kevin', 'Disco Medusae', medusae), by('kevin', 'Funky Chunk', chunk)
  ],
  race: [
    by('kevin', 'Exhilarate', exhilarate), by('kevin', 'Blown Away', blown), by('kevin', 'Ready Aim Fire', ready), by('kevin', 'Furious Freak', freak), by('kevin', 'Shiny Tech', shiny),
    by('alexandr', 'Rock_Theme', theme), by('marcelo', 'Black Rock', rock), by('kevin', 'Hotrock', hotrock), by('kevin', 'District Four', district), by('minto', 'Hot Roadway', roadway),
    by('bogart', 'Retroracing Nightlife', nightlife), by('joe', 'Surf Riot', surf), by('kevin', 'Rhinoceros', rhinoceros), by('kevin', 'Raving Energy (faster)', raving), by('kevin', 'Metalmania', metalmania),
    by('minto', 'Pure Raceway', raceway), by('minto', 'Sky Blue Street', street), by('bogart', 'Retroracing Beach', beach), by('bogart', 'Retroracing Rival Racers', rivals), by('bogart', 'Classic Fuzz Rock', fuzz),
    by('alexandr', 'Unstoppable Driver', driver), by('dan', 'Street Justice', justice), by('lusho', 'Action Track', track), by('kevin', 'Mega Hyper Ultrastorm', ultrastorm), by('kevin', 'Cyborg Ninja', cyborg),
    by('kevin', 'Voltaic', voltaic), by('kevin', 'Exit the Premises', premises), by('kevin', 'Take the Lead', lead), by('kevin', 'Pinball Spring 160', pinball), by('kevin', 'Neon Laser Horizon', neon)
  ],
  podium: [
    by('kevin', 'Pump', pump), by('kevin', 'Dark Star', star), by('kevin', 'There It Is', there), by('dan', 'Steppin Up!', steppin),
    by('kevin', 'Surf Shimmy', shimmy), by('kevin', 'Motivator', motivator), by('kevin', 'Welcome to the Show', show), by('kevin', 'Cool Rock', coolrock), by('joth', 'Funked Up', funked)
  ]
};
/** The pairs whose sound measured nearest to one another: never one straight after the other. */
export const ALIKE: readonly (readonly [string, string])[] = [
  ['Metalmania', 'Ready Aim Fire'], ['Hot Roadway', 'Blown Away'], ['Rock_Theme', 'Furious Freak'],
  ['Rhinoceros', 'Exit the Premises'], ['Hotrock', 'Exit the Premises'], ['Hot Roadway', 'Unstoppable Driver'], ['Pure Raceway', 'Unstoppable Driver'],
  ['Blown Away', 'Unstoppable Driver'], ['Blown Away', 'Pure Raceway'], ['Classic Fuzz Rock', 'Street Justice'], ['Pinball Spring 160', 'Neon Laser Horizon']
];

/** What the licences ask to be said, by artist. */
export const MUSIC_CREDITS = (Object.keys(ARTISTS) as Track['by'][]).map(who => ({
  ...ARTISTS[who], titles: Object.values(TUNES).flat().filter(q => q.by === who).map(q => q.title)
}));
export const artistOf = (tune: Tune): string => ARTISTS[(tune as Track).by].name;

const HEARD = 'arcade-gp-heard';
/** `grown` marks a record made since there were more than `FIRST`. */
type Heard = Partial<Record<Mood, { round: string[]; last: string; grown: boolean }>>;
/** How many of each mood there were before records said so. */
const FIRST: Record<Mood, number> = { menu: 5, race: 15, podium: 4 };
function remembered(): Heard {
  try {
    const all = JSON.parse(localStorage.getItem(HEARD) ?? '{}') as Record<string, { round?: unknown; last?: unknown; grown?: unknown }> | null;
    return Object.fromEntries(Object.entries(all ?? {}).filter(([, v]) => Array.isArray(v?.round)).map(([k, v]) => [k, { round: v.round, last: String(v.last), grown: v.grown === true }]));
  } catch {
    return {};
  }
}

/** Shuffled, and every one of a mood once before any of them twice, from one visit to the next. A track that comes new to the game is among those still to be heard. */
export function createOrder(tunes: Record<Mood, readonly Tune[]> = TUNES, random: () => number = Math.random): Order<Mood> {
  const heard = remembered();
  // Whoever has been listening since before the newer ones came has those first: the older ones count as heard, this once.
  for (const mood of Object.keys(tunes) as Mood[]) {
    const was = heard[mood];
    if (!was || was.grown) continue;
    was.round = [...was.round, ...tunes[mood].slice(0, FIRST[mood]).map(q => q.title)];
    was.grown = true;
  }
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
      heard[mood] = { round: tunes[mood].every(q => round.includes(q.title)) ? [] : round, last: title, grown: true };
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
