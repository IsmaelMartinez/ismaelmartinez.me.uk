/**
 * The records the Grand Prix plays: real tracks by Kevin MacLeod, CC BY 4.0,
 * cut and levelled by `scripts/grandprix/music.sh`, and played by the engine's
 * `createRecords`.
 */
import type { GameAudio } from '../engine/audio';
import { createRecords, creditFor, type Records, type Tune } from '../engine/records';
import action from './assets/music/eighties-action.mp3?url';
import blown from './assets/music/blown-away.mp3?url';
import exhilarate from './assets/music/exhilarate.mp3?url';
import freak from './assets/music/furious-freak.mp3?url';
import pump from './assets/music/pump.mp3?url';
import ready from './assets/music/ready-aim-fire.mp3?url';
import shiny from './assets/music/shiny-tech.mp3?url';

export type Mood = 'menu' | 'race' | 'podium';

export const TUNES: Record<Mood, readonly Tune[]> = {
  menu: [{ title: 'Eighties Action', url: action }],
  race: [
    { title: 'Exhilarate', url: exhilarate }, { title: 'Blown Away', url: blown }, { title: 'Ready Aim Fire', url: ready },
    { title: 'Furious Freak', url: freak }, { title: 'Shiny Tech', url: shiny }
  ],
  podium: [{ title: 'Pump', url: pump }]
};
export const MUSIC_CREDIT = creditFor(TUNES);

/** Under the engine in a race, a little more present in the menus. */
const LEVEL: Record<Mood, number> = { menu: 0.5, race: 0.4, podium: 0.6 };

export type Soundtrack = Records<Mood>;

/** On a slow line two megabytes of music would hold up the circuit, so whatever else is on its way goes first. */
const later = async (url: string): Promise<ArrayBuffer> => (await fetch(url, { priority: 'low' })).arrayBuffer();

/** The podium has its moment before the menu's tune comes back. */
export const createSoundtrack = (audio: GameAudio, load = later): Soundtrack =>
  createRecords<Mood>(audio, { tunes: TUNES, level: LEVEL, once: { podium: 'menu' }, ducks: ['race'], load });
