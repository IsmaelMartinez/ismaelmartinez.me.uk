/** What the words may not cover: whatever has just moved, or is about to, in a place where it can happen under a balloon. */
import type { LineKey } from './lines/en';
import { STEEPLE } from './places';
import type { Story } from './story';

/** x, y, width and height, in units of the place. */
export type Box = readonly [number, number, number, number];

/** Núria on top of everybody, whose own words may come down as far as her hands. */
const GIRL: Box = [892, 112, 64, 36];
/** The rest of them, with their opinions on cards. */
const CARDS: Box = [854, 156, 140, 84];
const HAMISH: Box = [664, 178, 76, 62];
const CABER: Box = [710, 160, 44, 90];
const HORN: Box = [244, 200, 74, 50];
/** The man on the steeple, all of him and then without the arm he talks with. */
const MAN: Box = [1014, 14, 118, 106];
const SPEAKER: Box = [1014, 14, 86, 106];
/** And round him: the bell, the gull and Hamish at the foot of it. */
const ALOFT: readonly Box[] = [[1040, 134, 44, 38], [1114, 104, 66, 46], [1098, 176, 74, 54]];

const SCORED: readonly LineKey[] = ['hat.nine', 'hat.ten', 'hat.crowd', 'hat.yes', 'hat.answered', 'hat.polite'];

export function keepOff(s: Story, line: LineKey | null, his: boolean, paco: { x: number; y: number }): readonly Box[] {
  if (s.place !== 'square' || s.away || s.night) return [];
  const boxes: Box[] = s.flags.fed ? [GIRL] : [];
  if (paco.x === STEEPLE[0] && paco.y === STEEPLE[1]) return [...boxes, his ? SPEAKER : MAN, ...ALOFT, ...(line && SCORED.includes(line) ? [CARDS] : [])];
  if (line === 'throw.fanfare') return [...boxes, HORN];
  if (line === 'throw.hup') return [...boxes, HAMISH, CABER];
  return line?.startsWith('feed.') || line?.startsWith('throw.') ? [...boxes, HAMISH, [paco.x - 24, paco.y - 84, 48, 84]] : boxes;
}

const over = (a: Box, b: Box): boolean => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

/** The nearest place for a balloon that covers none of them and is still in the picture, or where it was if there is none. */
export function dodge(at: Box, off: readonly Box[], frame: Box): Box {
  if (!off.some(o => over(at, o))) return at;
  const [x, y, w, h] = at;
  const [fx, fy, fw, fh] = frame;
  const xs = [x, fx, fx + fw - w, ...off.flatMap(o => [o[0] - w - 2, o[0] + o[2] + 2])];
  const ys = [y, ...off.flatMap(o => [o[1] - h - 2, o[1] + o[3] + 2])];
  let best = at;
  let least = Infinity;
  for (const px of xs) {
    for (const py of ys) {
      if (px < fx || py < fy || px + w > fx + fw || py + h > fy + fh) continue;
      // Up or down is dearer: it is the side that says whose words they are.
      const far = Math.abs(px - x) + Math.abs(py - y) * 1.3;
      if (far < least && !off.some(o => over([px, py, w, h], o))) {
        least = far;
        best = [px, py, w, h];
      }
    }
  }
  return best;
}
