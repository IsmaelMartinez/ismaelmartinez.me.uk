/** What the words may not cover: whatever has just moved, or is about to, in a place where it can happen under a balloon. */
import type { LineKey } from './lines/en';
import { STEEPLE, W, WIDTH } from './places';
import type { Speaker, Story } from './story';
import { GAP, gapAt, shouted, VIEW } from './later';

/** x, y, width and height, in units of the place. */
export type Box = readonly [number, number, number, number];

/** Núria on top of everybody, whose own words may come down as far as her hands. */
const GIRL: Box = [892, 112, 64, 36];
/** The rest of them, with their opinions on cards. */
const CARDS: Box = [854, 156, 140, 84];
/** All of them from the girl's waist down, who are seven people holding still. */
const TOWER: Box = [858, 148, 134, 146];
const HAMISH: Box = [664, 166, 76, 62];
const CABER: Box = [712, 134, 44, 110];
const HORN: Box = [244, 200, 74, 50];
/** The man on the steeple, all of him and then without the arm he talks with. */
const MAN: Box = [1014, 14, 118, 106];
const SPEAKER: Box = [1014, 14, 86, 106];
/** And round him: the bell, the gull and Hamish at the foot of it. */
const ALOFT: readonly Box[] = [[1040, 134, 44, 38], [1114, 104, 66, 46], [1098, 176, 74, 54]];

/** Who is winning at the sink. */
const SLATE: Box = [1122, 98, 114, 60];

/** She is what there is to look at that night, near or far. */
const MOON: Box = [516, 8, 88, 98];

/** What is seen through a telescope: from the ship, and by the two on the hill. */
const glassBox = (): Box => [VIEW.x - VIEW.r, VIEW.y - VIEW.r, VIEW.r * 2, VIEW.r * 2];
const EYEPIECE: Box = [12, 34, 124, 124];
const SPIED: readonly LineKey[] = ['mean.thin', 'mean.sent', 'mean.across'];

/** Who else has a face worth seeing just now, without having a word to say: whoever hangs beside him, and whoever is keeping the score. */
export function onlookers(s: Story, line: LineKey | null): readonly Speaker[] {
  // She is behind the bar whoever he talks to, and the wall over the bottles is free; and nobody should stop a game and hide who is playing it.
  if (s.place === 'pub') return line && /^(pub|law|halo)\./.test(line) ? ['dolors', 'granny', 'gerald'] : ['dolors'];
  if (s.place === 'butcher' && s.flags.hiding) return (['dolors', 'hamish', 'fisher'] as const).filter(who => s.asked.includes(`ham.${who}`));
  // In the sun, with everybody on their feet, there is a row of faces at the height of his.
  if (s.place === 'butcher' && s.flags.aired && !s.flags.against && !s.asked.includes('steak.slice')) return ['nuria', 'carme', 'granny', 'fisher', 'lawyer', 'hamish', 'dolors', 'quim'];
  return s.place === 'butcher' && !!line?.startsWith('rub.') ? ['hamish'] : [];
}

const SCORED: readonly LineKey[] = ['hat.nine', 'hat.ten', 'hat.crowd', 'hat.yes', 'hat.answered', 'hat.polite'];

export function keepOff(s: Story, line: LineKey | null, his: boolean, paco: { x: number; y: number }): readonly Box[] {
  if (s.night) return [];
  if (s.away) return line && SPIED.includes(line) ? [EYEPIECE] : [];
  if (s.place === 'deck') return shouted(line) ? [glassBox()] : [];
  if (s.place === 'night') return s.flags.blanket ? [] : [MOON];
  if (s.place === 'house' && gapAt(line)) return [[WIDTH.house - W + GAP.x - VIEW.r, GAP.y - VIEW.r, VIEW.r * 2, VIEW.r * 2]];
  if (s.place === 'house') return s.talk === 'washing' || (line && /^(scr|pud)\./.test(line)) ? [SLATE] : [];
  if (s.place !== 'square') return [];
  const boxes: Box[] = s.flags.fed ? [GIRL] : [];
  if (paco.x === STEEPLE[0] && paco.y === STEEPLE[1]) return [...boxes, his ? SPEAKER : MAN, ...ALOFT, ...(line && SCORED.includes(line) ? [CARDS] : [])];
  if (line?.startsWith('down.')) return [...boxes, TOWER];
  if (line === 'throw.fanfare') return [...boxes, HORN];
  if (line?.startsWith('throw.hup')) return [...boxes, HAMISH, CABER];
  return line?.startsWith('feed.') || line?.startsWith('throw.') ? [...boxes, HAMISH, [paco.x - 26, paco.y - 110, 52, 110]] : boxes;
}

const over = (a: Box, b: Box): boolean => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

/** How much of whoever is being spoken to is face, from the top of the head: across, and down as far as what it does shows. */
export const FACE: Partial<Record<Speaker, readonly [number, number]>> = { troll: [104, 84], goat: [62, 60], cow: [66, 50], donkey: [60, 56], dog: [66, 44], crab: [64, 40], sheep: [56, 40] };
export const faceAt = (who: Speaker, x: number, y: number): Box => {
  const [w, h] = FACE[who] ?? [46, 40];
  return [x - w / 2, y + 2, w, h];
};
/** What there is of somebody on his feet under that, which is what he talks with. */
export const bodyAt = (x: number, y: number): Box => [x - 22, y + 42, 44, 46];
/** A crowd has no one face, and a mother on the telephone has a picture of her own. */
export const FACELESS: readonly Speaker[] = ['title', 'fernando', 'crowd', 'tower', 'mum', 'gull'];
/** A place to one side of somebody narrower than this is no use for a sentence. */
export const ROOM = 200;

/**
 * The nearest place for a balloon that covers none of them and is still in the picture. If there is none, the last of them has to put up with it.
 * What is `besides` is no reason to move, but is not to be come down upon by one that moves anyway.
 */
export function dodge(at: Box, off: readonly Box[], frame: Box, besides: readonly Box[] = []): Box {
  if (!off.some(o => over(at, o))) return at;
  const [x, y, w, h] = at;
  const [fx, fy, fw, fh] = frame;
  const all = [...off, ...besides];
  const xs = [x, fx, fx + fw - w, ...all.flatMap(o => [o[0] - w - 2, o[0] + o[2] + 2])];
  const ys = [y, ...all.flatMap(o => [o[1] - h - 2, o[1] + o[3] + 2])];
  let best = at;
  let least = Infinity;
  for (const px of xs) {
    for (const py of ys) {
      if (px < fx || py < fy || px + w > fx + fw || py + h > fy + fh) continue;
      // Up or down is dearer: it is the side that says whose words they are.
      const far = Math.abs(px - x) + Math.abs(py - y) * 1.3;
      if (far >= least) continue;
      // Made once and not for each of them, since this is asked in every frame in which somebody speaks.
      const there: Box = [px, py, w, h];
      if (all.some(o => over(there, o))) continue;
      least = far;
      best = there;
    }
  }
  if (least < Infinity) return best;
  return besides.length ? dodge(at, off, frame, besides.slice(0, -1)) : dodge(at, off.slice(0, -1), frame);
}
