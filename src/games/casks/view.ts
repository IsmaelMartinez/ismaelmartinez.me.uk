/**
 * How much of the picture is on show. It is always drawn 640 units wide, and on
 * a screen with room for all of it that is what is shown. On an upright phone
 * that would be a strip, so the frame there is as tall as there is room for and
 * shows a part of it, which slides along with him. A few pictures are made for
 * the whole width, and for as long as one of them is up the frame draws back.
 */
import { onThePhone } from './mum';
import { reading } from './papers';
import { atTea } from './tea';
import type { LineKey } from './lines/en';
import { H, W } from './places';
import type { Cue, Story } from './story';
import { choral, closing, gapAt, peers, shouted, unpacking } from './later';

/** Any tighter, and two people talking to each other are not in the same picture. */
const LEAST = 372;
/** Nearer the edge than this is as good as out of it. */
const EDGE = 62;
/** The middle of all that matters on the ferry. */
const ABOARD = 372;

/** How many units go across a frame of this shape. */
export function acrossOf(wide: number, tall: number): number {
  const across = wide > 0 && tall > 0 ? (H * wide) / tall : W;
  return across > W - 4 ? W : Math.max(LEAST, across);
}

/**
 * The same, asked of the page. With the phone on its side the frame is as tall as
 * the canvas in it, and the canvas may still be zoomed as it was for the phone
 * upright, so it is put back as the stylesheet has it before anything is read.
 * Whoever asks has to zoom it again.
 */
export function roomIn(frame: { clientWidth: number; clientHeight: number }, picture: { style: { width: string; height: string } }): number {
  picture.style.width = picture.style.height = '';
  return acrossOf(frame.clientWidth, frame.clientHeight);
}

/** What is going on, as far as the frame needs to know. */
export interface Sight {
  story: Story;
  line: LineKey | null;
  cue: Cue | null;
  /** Something hangs in the golden light, which is in the middle of the picture. */
  vision: boolean;
  /** He is up a church, or on his way to one. */
  flying: boolean;
  /** The picture has been told where to be, for the sake of everything that is in it. */
  led: boolean;
}

/** All of it, or a point of it to be over, or nothing in particular, which is wherever he is. */
export type Shot = 'all' | { over: number } | null;

export function shotOf({ story, line, cue, vision, flying, led }: Sight): Shot {
  if (vision) return { over: W / 2 };
  if (story.night || cue === 'now' || story.away || flying || led) return 'all';
  const moment = { story, line: line && { key: line, age: 0 }, cued: cue && { name: cue, age: 0 } };
  if (unpacking(story, line) || closing(moment) || peers(moment) || choral(moment)) return 'all';
  if (reading(line) !== null || atTea(story, line)) return 'all';
  // There is nowhere to walk to, and the two of them, the casks, the island and the sun are all in the middle.
  // But for whoever is shouting from the quay, who is seen through the telescope, at the left of them.
  if (story.place === 'deck') return { over: shouted(line) ? 0 : ABOARD };
  // His mother has the right-hand side of it.
  if (onThePhone(story, line)) return { over: W };
  if (line === 'mumcall.goes' || line?.startsWith('throw.hup') || gapAt(line)) return 'all';
  if (story.place === 'still' && story.flags.angels && story.talk === 'angels') return 'all';
  return null;
}

/** How far into the picture the frame begins, for something to be in the middle of it. */
export function cropFor(shot: Shot, across: number, focus: number, camera: number): number {
  if (shot === 'all') return 0;
  return Math.min(W - across, Math.max(0, (shot ? shot.over : focus - camera) - across / 2));
}

/** Where to look for two people to be in it, or null if they are too far apart for that. */
export const between = (one: number, two: number, across: number): number | null => (Math.abs(one - two) < across - 2 * EDGE ? (one + two) / 2 : null);
