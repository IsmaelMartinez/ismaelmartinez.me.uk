/** The button shop with somebody in it: what Gerald is doing, and what he does it with. */
import type { Ctx } from './brush';
import { GERALD, type Job } from './gerald';
import type { LineKey } from './lines/en';
import { person, stranger, strideOf } from './people';
import type { Frame } from './render';
import { LIGHT } from './scene';
import { bell, clockHands, counter, curtain, outlook, shoeOnShelf, slid, sliding } from './shop';
import type { Speaker, Weather } from './story';

/** Where he stands, with the counter up to his waistcoat. */
const HIS = 448;
/** Seconds after which he goes through to the back with good news, and is back. */
const OUT = [2.6, 5.2] as const;

function jobOf(line: LineKey | null): Job {
  if (!line) return 'shop';
  if (line === 'ger.form') return 'sharpen';
  if (line === 'form.shoe') return 'shoe';
  if (line === 'tell.form2.all') return 'show';
  if (line === 'tell.form3.aye') return 'fold';
  if (line === 'use.sofa') return 'white';
  if (/^(tell\.form|form\.|tell\.gerald\.form)/.test(line)) return 'write';
  return 'shop';
}

export function createShop(): (ctx: Ctx, f: Frame, weather: Weather, t: number, says: (who: Speaker) => boolean) => void {
  // When somebody last came in, which the bell over the door has to tell.
  let came = -9;
  let seen = -9;
  return (ctx, f, weather, t, says) => {
    if (f.clock - seen > 0.4 || f.clock < seen) came = f.clock;
    seen = f.clock;
    draw(ctx, f, weather, t, says, f.clock - came);
  };
}

function draw(ctx: Ctx, f: Frame, weather: Weather, t: number, says: (who: Speaker) => boolean, since: number): void {
  const line = f.line?.key ?? null;
  const age = f.line?.age ?? 0;
  outlook(ctx, weather, LIGHT[weather].sky, t, c => {
    if (weather === 'fog' || f.still) return;
    const k = (t * 13) % 700;
    if (k < 260) person(c, k - 10, 252, stranger(1), { face: 1, clock: t, stride: strideOf(stranger(1), k) });
  });
  bell(ctx, f.still ? 9 : since);
  clockHands(ctx, t);
  // “Yes” takes him out of the room for a moment.
  const gone = line === 'tell.form1.yes' && !f.still ? age : 0;
  const away = gone > OUT[0] && gone < OUT[1];
  const stirred = gone > OUT[0] ? Math.max(0, 1 - Math.min(Math.abs(gone - OUT[0]), Math.abs(gone - OUT[1])) / 1.6) : 0;
  curtain(ctx, t, stirred);
  shoeOnShelf(ctx, !f.story.flags.shod && line !== 'form.shoe', t);
  // One of the drawers comes out by itself, and he puts it back in without a word to either of them.
  const loose = line || f.still ? null : sliding(t);
  if (loose) slid(ctx, loose.r, loose.i, loose.out);
  if (!away) {
    const job = loose?.pushes ? (['push0', 'push1', 'push2'] as const)[loose.r - 11] : jobOf(line);
    const left = !loose?.turns && job === 'shop' && f.paco.x < HIS;
    person(ctx, HIS, 232, GERALD[job], { face: left ? -1 : 1, clock: f.still && !says('gerald') ? 0 : f.clock, talking: says('gerald'), sitting: true });
  }
  counter(ctx);
}
