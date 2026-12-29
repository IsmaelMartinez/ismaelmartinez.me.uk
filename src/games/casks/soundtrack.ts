/**
 * What is playing where: real tracks by Kevin MacLeod, CC BY 4.0, cut and
 * levelled by `scripts/casks/audio.sh`, one at a time through the engine's
 * `createRecords`.
 */
import type { GameAudio } from '../engine';
import { createRecords, type Records, type Tune } from '../engine/records';
import cattails from './assets/music/cattails.mp3?url';
import seamus from './assets/music/club-seamus.mp3?url';
import fiddles from './assets/music/fiddles-mcginty.mp3?url';
import galway from './assets/music/galway.mp3?url';
import maestro from './assets/music/one-eyed-maestro.mp3?url';
import sancho from './assets/music/sancho-panza.mp3?url';
import type { Place } from './places';
import type { Story } from './story';

export type Mood = Place | 'duel' | 'house' | 'waltz' | 'night';

export const TUNES: Record<Mood, readonly Tune[]> = {
  beach: [{ title: 'Sancho Panza gets a Latte', url: sancho }],
  harbour: [{ title: 'Cattails', url: cattails }],
  pub: [{ title: 'Galway', url: galway }],
  duel: [{ title: 'Fiddles McGinty', url: fiddles }],
  square: [{ title: 'Club Seamus', url: seamus }],
  house: [{ title: 'One-eyed Maestro', url: maestro }],
  shop: [{ title: 'Cattails', url: cattails }],
  waltz: [{ title: 'Galway', url: galway }],
  night: [{ title: 'Club Seamus', url: seamus }]
};

/** Under the talking. The jig is for a fight. */
const LEVEL: Record<Mood, number> = { beach: 0.42, harbour: 0.42, pub: 0.36, duel: 0.46, square: 0.4, house: 0.36, shop: 0.34, waltz: 0.46, night: 0.4 };

export const moodOf = (s: Story): Mood => (s.away ? 'house' : s.night ? 'night' : s.dance ? 'waltz' : s.talk === 'quim' || s.talk === 'dolors' ? 'duel' : s.place);

export const createSoundtrack = (audio: GameAudio, load?: (url: string) => Promise<ArrayBuffer>): Records<Mood> =>
  createRecords<Mood>(audio, { tunes: TUNES, level: LEVEL, fade: 1.4, load });
