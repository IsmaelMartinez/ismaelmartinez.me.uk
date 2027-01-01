/**
 * What there is to see at the sink once a man has had his glass of water, from
 * a slip of paper between two plates to a peg with a coat on it, and the van he
 * came in. What is said is in `glass.ts`.
 */
import { slab, tone, within, type Ctx } from './brush';
import { drier, outlook, plates } from './inside';
import { turnedTo } from './gaze';
import { person } from './people';
import { PLUMBER, type Job } from './plumber';
import type { Frame } from './render';
import { LIGHT } from './scene';
import { mix, picture } from './tones';

const list = (keys: string): readonly string[] => keys.split(' ').map(key => `glass.${key}`);
/** He is seen in this order: over the plates, out in front at the tap, with one pile to go, and in his coat. */
const OVER = list('lovely tap job rang phone hands none clue');
const OUT = list('turn pipes board callout over his loan');
const COATED = list('six same nobody peg kept');
const SLIPS = ['water.slip', 'water.since', 'water.order', 'water.me'];
const EARLY = [...SLIPS, 'water.wash', 'water.back', 'water.drip', 'water.hand', 'glass.here', 'glass.takes', 'glass.drinks'];

/** Whether the sink is drawn from here, just now. */
export const plumbing = (f: Pick<Frame, 'story' | 'line'>): boolean => {
  const line = f.line?.key ?? '';
  return !!f.story.flags.served || EARLY.includes(line) || /^glass\./.test(line);
};

const COAT = `
  ....k.....
  ...kyk....
  ..Grrrg...
  .GGRrRgg..
  .GGgrRgge.
  .GGgrggge.
  .GGgrggee.
  .GggrggGe.
  GGggegggee
  GGggeyggee
  GGggegggee
  GGggegggee
  GGggeyggee
  GGggegggee
  .gggegggee
  .gg.egg.e.`;
const COAT_PAINT = { k: '#3a2430', y: '#ffd98a', G: '#a5825c', g: '#7a5a44', e: '#4e3638', r: '#e6503c', R: '#a83040' };
const TUMBLER = 'k.....k kw...gk kwfffgk khaaabk khaaabk khaaabk .kkkkk.';
const TUMBLER_PAINT = { k: '#4a5a72', w: '#ffffff', f: '#e4fafc', g: '#a8c8d4', h: '#dff6fb', a: '#8ed0e4', b: '#5a9fc0' };
const DRY_PAINT = { ...TUMBLER_PAINT, f: '#cfe2e8', a: '#cfe2e8', b: '#a8c0cc' };

const HERS = `
  ...............................kkk.
  .kkkkkkkkkkkkkkkkkkkkkkkkkkkkkksssk
  kaaaaaaaaaaaaaaaaaaaaaawwkksssssssk
  aaaaaaaaaaaaaaaaaaaabbwwwsssssssskk
  abbbbbbbbbabbbbbbbbbbbwwwsssssSSsk.
  bbbbbbbbbbbabbbbbbbbbbbwwSSSSSSsSk.
  bbbdbbbbbbbbbbbbdbbbbdwwkkkSSSSSk..
  dddddddddddddddddddddddkk..kkkkk...
  kkkkkkkkkkkkkkkkkkkkkkkk...........`;

/** What was behind the plates all along: the water, the wall with its houses, and the ferry at it, in any weather. */
function quay(ctx: Ctx, f: Frame, t: number, x: number, y: number): void {
  const { weather } = f.story;
  const [wet, crest, wall, stone] = weather === 'rain' ? ['#3f6478', '#7fa0ae', '#7a7480', '#544e60'] : weather === 'fog' ? ['#93a9b0', '#b4c4c6', '#a2a0a4', '#8a8890'] : ['#3f8fae', '#a4dcea', '#cbb590', '#927868'];
  within(ctx, x, y, 56, 60, () => {
    slab(ctx, wet, x, y + 36, 56, 24);
    for (const [dx, dy, w] of [[2, 38, 8], [22, 40, 10], [44, 38, 8], [10, 46, 12], [34, 50, 14], [2, 52, 8]]) slab(ctx, crest, x + dx + Math.round(Math.sin(t * 1.4 + dy) * 1) * 2, y + dy, w, 2);
    const dull = (c: string): string => (weather === 'fog' ? mix(c, '#aebcc0', 0.55) : weather === 'rain' ? mix(c, '#4a5a6c', 0.35) : c);
    // The houses of the front, and the steeple that everybody has been up.
    for (const [dx, w, up, c, roof] of [[0, 8, 14, '#e8b4a0', '#a5524a'], [8, 8, 10, '#f2e4c4', '#6a5a78'], [16, 6, 16, '#b8c8d8', '#a5524a']] as const) {
      slab(ctx, dull(c), x + dx, y + 36 - up, w, up);
      slab(ctx, dull(roof), x + dx, y + 34 - up, w, 4);
      slab(ctx, dull(weather === 'rain' ? '#ffd27a' : '#5a6a84'), x + dx + 2, y + 42 - up, 2, 4);
    }
    slab(ctx, wall, x, y + 34, 26, 2);
    slab(ctx, stone, x, y + 36, 26, 6);
    for (const dx of [6, 18]) slab(ctx, dull('#33293c'), x + dx, y + 32, 2, 4);
    const bob = Math.round(Math.sin(t * 1.1) * 0.7) * 2;
    picture(ctx, '....y... ....rk.. ..wwwww. .wbwbwbw rrrrrrrr .rrrrrr.', { y: dull('#e2a63c'), r: dull('#c4483f'), k: dull('#33293c'), w: dull('#fff6e0'), b: dull('#5a7ea4') }, x + 32, y + 32 + bob);
    picture(ctx, '..k... ..kw.. ..kww. bbbbbb .bbbb.', { k: dull('#33293c'), w: dull('#fff6e0'), b: dull('#4f78ab') }, x + 8, y + 42 - bob);
  });
  // And the bars of it again, in front of all that.
  for (const [bx, by, w, h] of [[x + 26, y, 4, 60], [x, y + 26, 56, 4]]) {
    slab(ctx, '#4a2c30', bx, by, w, h);
    slab(ctx, '#8a5a48', bx, by, w > 4 ? w : 2, h > 4 ? h : 2);
  }
}

function sill(ctx: Ctx, f: Frame, t: number): void {
  const [x, y] = [932, 124];
  slab(ctx, 'rgba(46,18,50,0.3)', x - 4, y - 2, 72, 74);
  slab(ctx, '#6a4030', x - 6, y - 6, 68, 72);
  slab(ctx, '#b98058', x - 6, y - 6, 68, 2);
  slab(ctx, '#b98058', x - 6, y - 6, 2, 72);
  ctx.save();
  // The same harbour as from the other window, which is to say the one there is.
  ctx.translate(x - 106, y - 124);
  outlook(ctx, f.story.weather, LIGHT[f.story.weather].sky, t);
  ctx.restore();
  quay(ctx, f, t, x, y);
  slab(ctx, '#d6a070', x - 8, y + 62, 72, 2);
  slab(ctx, '#8a5a40', x - 8, y + 64, 72, 4);
  slab(ctx, '#4a2c30', x - 6, y + 68, 68, 2);
}

/** The slip, which has been waiting to be asked for. */
function slip(ctx: Ctx, k: number): void {
  const x = 926 - Math.round(k * 13) * 2;
  slab(ctx, '#5a4038', x - 2, 180, 30, 20);
  slab(ctx, '#fff6dc', x, 182, 26, 16);
  slab(ctx, '#ffffff', x, 182, 26, 2);
  slab(ctx, '#d9c8a4', x, 196, 26, 2);
  slab(ctx, '#7a6a72', x + 4, 186, 12, 2);
  slab(ctx, '#c9453d', x + 4, 190, 18, 2);
}

export function drawPlumbing(ctx: Ctx, f: Frame, t: number, shaken: number, talking: boolean, clock: number): void {
  const line = f.line?.key ?? '';
  const age = f.still ? 9 : (f.line?.age ?? 9);
  const [over, out, coated] = [OVER.includes(line), OUT.includes(line), COATED.includes(line)];
  const { served } = f.story.flags;
  const peg = served && ((!coated && line !== 'glass.window' && line !== 'glass.there') || line === 'glass.kept' || (line === 'glass.peg' && age > 0.6));
  if (served) sill(ctx, f, t);
  if (peg) {
    slab(ctx, 'rgba(46,18,50,0.3)', 910, 150, 12, 10);
    slab(ctx, '#b98058', 908, 146, 12, 10);
    slab(ctx, '#d6a070', 908, 146, 12, 2);
    slab(ctx, '#fff0c0', 912, 150, 4, 2);
    slab(ctx, '#8a5a40', 912, 152, 4, 4);
    if (!coated) picture(ctx, COAT, COAT_PAINT, 904, 148);
  }
  const him = (job: Job, x: number, y: number) => person(ctx, x, y, PLUMBER[job], { face: job === 'washes' || job === 'turns' ? -1 : turnedTo(f, 'plumber', x, -1), clock, talking });
  if (over) {
    // Up through the middle of them, with a saucer or two going by.
    const up = Math.min(1, line === 'glass.lovely' ? age / 0.5 : 1);
    within(ctx, 860, 96, 140, 130, () => him(line === 'glass.hands' ? 'wet' : 'peeks', 940, 330 - Math.round(up * 27) * 2));
  }
  // As many as he has left, of which the last one is there to be taken turns with.
  const gulp = line === 'glass.drinks' && !f.still ? Math.max(0, Math.sin(age * 7)) * 3 : 0;
  const rung = line === 'glass.phone' && !f.still && age % 1.2 < 0.6 ? Math.sin(age * 60) * 3 : 0;
  if (served) picture(ctx, '....hhhhhhh.... .hhwwwwwwwwwhh. hwwwbbbbbbbwwwd .ddwwwwwwwwwdd. ....ddddddd....', { h: '#ffffff', w: '#eef4f6', b: '#8fb4d0', d: '#8f9db0' }, 960, 214);
  else plates(ctx, Math.sin(t * 1.3) * 0.7 + shaken + gulp + rung, over ? 9 : line === 'glass.dries' ? 7 : out ? 17 : 99);
  // Which hides the rest of him, down to the edge of the trough.
  if (rung) for (const [x, y] of [[930, 186], [990, 182], [958, 172]]) slab(ctx, '#fff0a8', x, y, 6, 2);

  if (SLIPS.includes(line)) slip(ctx, line === 'water.slip' ? Math.min(1, Math.max(0, age - 0.5) / 0.7) : 1);
  if ((line === 'water.wash' || line === 'water.drip' || line === 'glass.here') && (f.story.count.dishes ?? 0) >= 6) drier(ctx, t);
  if (line === 'water.back') {
    // Hers, round the post, without looking.
    const k = Math.min(1, age / 0.5);
    const [x, y] = [872 + Math.round(k * 20) * 2, age < 1.4 ? 188 : 200];
    within(ctx, 852, 96, 148, 130, () => picture(ctx, HERS, { a: '#d0607a', b: '#a83a56', d: '#6e2444', w: '#fff0e0', s: '#f8d2b4', S: '#d99a7c', k: '#33182c' }, x - 66, y - 6));
    if (age < 1.4) picture(ctx, TUMBLER, { ...DRY_PAINT, f: '#b8a878', a: '#8a7a58', b: '#6a5a48' }, x - 4, y - 8);
    else for (const dx of [-6, 4, 12]) slab(ctx, '#c4ecf2', x + dx, 214 - Math.round(Math.max(0, Math.sin((age - 1.4) * 5)) * 5) * 2, 2, 4);
  }
  if (line === 'water.drip' && !f.still) {
    // Out, a look round, and in again.
    const k = age < 1.4 ? age / 1.4 : age < 2.4 ? 1 : Math.max(0, 1 - (age - 2.4) / 0.4);
    if (k) slab(ctx, '#8ed8ec', 914, 214 + Math.round(k * 3) * 2, 4, 4 + Math.round(k) * 2);
  }
  if (line === 'glass.takes') {
    const away = Math.round(Math.min(1, Math.max(0, age - 1.2) / 0.8) * 16) * 2;
    picture(ctx, `
      ....kk.........
      ..kksskkkkkkkkk
      .kssssssscccccC
      .kSssssssscccCC
      .kksSSSSSSCCCCC
      ...kkkkkkkkkkkk`, { c: '#e8efe8', C: '#aebfc0', s: '#f0bd98', S: '#c98a6c', k: '#3a2430' }, 908 + away, 184);
    picture(ctx, TUMBLER, TUMBLER_PAINT, 902 + away, 178);
  }
  if (out) him(line === 'glass.turn' ? 'turns' : 'stands', 950, 304);
  if (line === 'glass.turn' && age > 0.8) for (const [dx, dy] of [[0, -8], [12, -2], [-8, 0]]) slab(ctx, '#fff6c0', 910 + dx, 200 + dy, 2, 4);
  if (coated && line !== 'glass.kept') him('coat', 954, 304);
  else if (line === 'glass.kept') him('coat', 940, 304);
  else if (served || line === 'glass.dries') him(talking ? 'stands' : 'washes', 954, 304);
  if (served && coated) {
    // Shut off, and with one more to say, and then one more.
    const k = f.still ? 0.3 : (t * 0.55) % 1;
    const y = 214 + (k < 0.6 ? Math.round(k * 5) : Math.round(((k - 0.6) / 0.4) ** 2 * 7) * 2 + 3);
    if (k < 0.94) {
      slab(ctx, '#2f6f96', 912, y - 2, 8, 8);
      slab(ctx, '#c4ecf2', 914, y - 2, 4, 6);
      slab(ctx, '#ffffff', 914, y, 2, 2);
    } else for (const [dx, dy] of [[-8, 0], [10, 0], [-2, -4]]) slab(ctx, '#eafafc', 914 + dx, 226 + dy, 4, 2);
  }
  if ((served || line === 'glass.pipes') && !coated && line !== 'glass.dries') {
    // It runs, and it runs into the sink.
    slab(ctx, '#c4ecf2', 914, 214, 4, 12);
    slab(ctx, '#ffffff', 914, 214 + (Math.floor(t * 12) % 4) * 2, 2, 4);
    slab(ctx, '#eafafc', 910, 224, 12, 2);
  }
}

const VAN = `
  ......bbbbbbbbbbbbbbbbbbbbbbbbbb..........
  ....nnnnbnnnnnbnnnnnbnnnnnbnnnnnnn........
  ...nNnNnNnNnNnNnNnNnNnNnNnNnNnNnNnNn......
  .....LLLLLLLLLLLLLLLLLLLLLLLLLLnNnN.......
  .....LccccccccccccccccccccccccccNnN.......
  .....LccccccccccccccccccccccccckgggkC.....
  .....LccccccccccccccccccccccccckwggggkC...
  .....LccccccccccccccccccccccccckwggttgkC..
  .....LccccccccccccccccccccccccckgggttTgkC.
  .....LccccccccccccccccccccccccckgggttTggkC
  .....LccccccccccccccccccccccccckkkkkkkkkkC
  .....LccccccccccccccccccccccccckccccccccCC
  .....LccccccccccccccccccccccccckcchhcccCCD
  .....Lccccccccccccccccccccccccckccccccccyy
  .....CcccccccccccccccccccccccccckcccccccyY
  .....rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr
  .....CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCD
  .....CCCkkkkkCCCCCCCCCCCCCCCCCCCkkkkkCCCDD
  .....DDkkKKKkkDDDDDDDDDDDDDDDDDkkKKKkkDDmm
  .....mmkKmmmKkmmmmmmmmmmmmmmmmmkKmmmKkmmm.
  ......gkKmMmKk.................kKmMmKk....
  .......kKmmmKk.................kKmmmKk.v..
  ....v...kKKKkv.....v......v....vkKKKkvvv..
  ...vvv.vvkkkvvv...vvv....vvv..vvvkkkvvvvv.`;
const VAN_PAINT = {
  b: '#c98a52', n: '#5f9c86', N: '#3a6a60', L: '#fffaf0', c: '#e9e2d6', C: '#b3a7ae', D: '#7d7088', k: '#33283c', K: '#544862', m: '#9aa0b2', M: '#e6ebf0', g: '#7fb4cc', w: '#dff6fb', t: '#fff0a0', T: '#d9453d', h: '#6a5f78', y: '#ffd95c', Y: '#c98a2e', r: '#4f78ab', v: '#6fa04c'
};
/** On the quay where he left it, with thirty summers of somebody else's nets off the top of it. */
export function drawVan(ctx: Ctx, x: number, y: number, t: number): void {
  slab(ctx, 'rgba(40,24,50,0.28)', x - 32, y - 4, 74, 6);
  picture(ctx, VAN, VAN_PAINT, x - 42, y - 48);
  // A tap, painted by somebody who could not do letters.
  picture(ctx, '.bbb... ..b.... bbbbbbb .bbb.bb .....bb ....... .....d.', { b: '#4f78ab', d: '#7fc4dc' }, x - 18, y - 36);
  // And whoever has the horn now.
  if (Math.sin(t * 0.7) > -0.2) picture(ctx, '.w.. wkwo wWw. .o..', { w: '#8a5a40', W: tone('#8a5a40', 0.4), k: '#241a30', o: '#ffb84c' }, x + 26, y - 56 + (Math.floor(t * 2) % 5 === 0 ? 2 : 0));
}
