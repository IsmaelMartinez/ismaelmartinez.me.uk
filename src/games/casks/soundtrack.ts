/**
 * What is playing where: real tracks by Kevin MacLeod, CC BY 4.0, cut and
 * levelled by `scripts/casks/audio.sh`, one at a time through the engine's
 * `createRecords`.
 */
import type { GameAudio } from '../engine';
import { createRecords, type Records, type Tune } from '../engine/records';
import sober from './assets/music/cold-sober.mp3?url';
import cattails from './assets/music/cattails.mp3?url';
import seamus from './assets/music/club-seamus.mp3?url';
import court from './assets/music/court-of-the-queen.mp3?url';
import pizzicato from './assets/music/divertissement.mp3?url';
import fiddles from './assets/music/fiddles-mcginty.mp3?url';
import galway from './assets/music/galway.mp3?url';
import spoons from './assets/music/march-of-the-spoons.mp3?url';
import maestro from './assets/music/one-eyed-maestro.mp3?url';
import sancho from './assets/music/sancho-panza.mp3?url';
import weasel from './assets/music/scheming-weasel.mp3?url';
import skye from './assets/music/skye-cuillin.mp3?url';
import tango from './assets/music/tango-de-manzana.mp3?url';
import type { LineKey } from './lines/en';
import type { Place } from './places';
import type { Story } from './story';

export type Mood = Place | 'feast' | 'duel' | 'waltz' | 'flyting' | 'washing';

export const TUNES: Record<Mood, readonly Tune[]> = {
  beach: [{ title: 'Sancho Panza gets a Latte', url: sancho }],
  harbour: [{ title: 'Cattails', url: cattails }],
  pub: [{ title: 'Galway', url: galway }],
  duel: [{ title: 'Fiddles McGinty', url: fiddles }],
  square: [{ title: 'Club Seamus', url: seamus }],
  hill: [{ title: 'March of the Spoons', url: spoons }],
  flyting: [{ title: 'Scheming Weasel (faster version)', url: weasel }],
  still: [{ title: 'Cold Sober', url: sober }],
  washing: [{ title: 'Tango de Manzana', url: tango }],
  deck: [{ title: 'Skye Cuillin', url: skye }],
  house: [{ title: 'One-eyed Maestro', url: maestro }],
  waltz: [{ title: 'Court of the Queen', url: court }],
  // The same sea, going the other way.
  night: [{ title: 'Skye Cuillin', url: skye }],
  // On tiptoe, until there is nothing to go on tiptoe for.
  butcher: [{ title: 'Divertissement - Pizzicato (from the ballet Sylvia)', url: pizzicato }],
  // The beach's, from the inside.
  wreck: [{ title: 'Sancho Panza gets a Latte', url: sancho }],
  feast: [{ title: 'Galway', url: galway }],
  shop: [{ title: 'Divertissement - Pizzicato (from the ballet Sylvia)', url: pizzicato }]
};

/** Under the talking. The jig, the weasel and the tango are for a fight. */
export const LEVEL: Record<Mood, number> = { beach: 0.42, harbour: 0.42, pub: 0.36, duel: 0.46, square: 0.4, house: 0.36, hill: 0.4, flyting: 0.44, still: 0.34, washing: 0.44, deck: 0.42, shop: 0.34, waltz: 0.46, butcher: 0.32, wreck: 0.26, feast: 0.36, night: 0.38 };

/** A memory lasts one line, so it brings no tune: whatever is on goes on behind it, muffled, as `remembering` says. */
export const moodOf = (s: Story): Mood => (s.away ? 'house' : s.dance || (s.place === 'night' && s.talk === 'lead') ? 'waltz' : s.talk === 'quim' || s.talk === 'dolors' ? 'duel' : s.talk === 'troll' ? 'flyting' : s.talk === 'washing' ? 'washing' : s.place === 'butcher' && s.flags.aired && !s.flags.against ? 'feast' : s.place);

export const remembering = (s: Story): boolean => s.night !== null;
/** While he is asked about the pancetta there is a choir, and it does not sing in the key of the house. */
export const sung = (s: Story): boolean => s.talk === 'sure1' || s.talk === 'sure2' || s.talk === 'sure3';

/** Whether the butcher's is full of people who can see one another, which is not a quiet thing. */
export const crowded = (s: Story): boolean => s.place === 'butcher' && !!s.flags.aired && !s.flags.against;

/** How quiet it is: nothing at all, or nothing but the sea. */
export type Hush = 'all' | 'sea' | null;
const HELD: Partial<Record<LineKey, Hush>> = {
  'mumcall.quiet': 'all', 'mumcall.what': 'all', 'mumcall.foryou': 'all', 'mumcall.goes': 'all',
  'sink.clock': 'all', 'sink.stands': 'all', 'sink.sponge': 'all',
  // Somebody says that it stops, so it does.
  'slice.silence': 'all', 'cut.plate': 'all', 'cut.knife': 'all', 'cut.thin': 'all',
  'sail.pause': 'sea'
};
/** The quiet at a line. Between two lines there is none being said, and it stays as it was. */
export const hushAt = (line: LineKey | null, was: Hush): Hush => (line ? (HELD[line] ?? null) : was);

export const createSoundtrack = (audio: GameAudio, load?: (url: string) => Promise<ArrayBuffer>): Records<Mood> =>
  createRecords<Mood>(audio, { tunes: TUNES, level: LEVEL, fade: 1.4, load });
