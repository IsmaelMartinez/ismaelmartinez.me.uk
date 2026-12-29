/**
 * What is playing where: real tracks by Kevin MacLeod, CC BY 4.0, cut and
 * levelled by `scripts/casks/audio.sh`, one at a time through the engine's
 * `createRecords`.
 */
import type { GameAudio } from '../engine';
import { createRecords, type Records, type Tune } from '../engine/records';
import cattails from './assets/music/cattails.mp3?url';
import seamus from './assets/music/club-seamus.mp3?url';
import court from './assets/music/court-of-the-queen.mp3?url';
import pizzicato from './assets/music/divertissement.mp3?url';
import fiddles from './assets/music/fiddles-mcginty.mp3?url';
import galway from './assets/music/galway.mp3?url';
import maestro from './assets/music/one-eyed-maestro.mp3?url';
import sancho from './assets/music/sancho-panza.mp3?url';
import type { Place } from './places';
import type { Story } from './story';

export type Mood = Place | 'duel' | 'house' | 'waltz';

export const TUNES: Record<Mood, readonly Tune[]> = {
  beach: [{ title: 'Sancho Panza gets a Latte', url: sancho }],
  harbour: [{ title: 'Cattails', url: cattails }],
  pub: [{ title: 'Galway', url: galway }],
  duel: [{ title: 'Fiddles McGinty', url: fiddles }],
  square: [{ title: 'Club Seamus', url: seamus }],
  house: [{ title: 'One-eyed Maestro', url: maestro }],
  waltz: [{ title: 'Court of the Queen', url: court }],
  shop: [{ title: 'Divertissement - Pizzicato (from the ballet Sylvia)', url: pizzicato }]
};

/** Under the talking. The jig is for a fight. */
const LEVEL: Record<Mood, number> = { beach: 0.42, harbour: 0.42, pub: 0.36, duel: 0.46, square: 0.4, house: 0.36, shop: 0.34, waltz: 0.46 };

/** A memory lasts one line, so it brings no tune: whatever is on goes on behind it, muffled, as `remembering` says. */
export const moodOf = (s: Story): Mood => (s.away ? 'house' : s.dance ? 'waltz' : s.talk === 'quim' || s.talk === 'dolors' ? 'duel' : s.place);

export const remembering = (s: Story): boolean => s.night !== null;

export const createSoundtrack = (audio: GameAudio, load?: (url: string) => Promise<ArrayBuffer>): Records<Mood> =>
  createRecords<Mood>(audio, { tunes: TUNES, level: LEVEL, fade: 1.4, load });
