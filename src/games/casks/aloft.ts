/**
 * Paco on the steeple, which is a picture of its own. He sits astride the point
 * of it with a cask on either side, and the slates that are in front of him are
 * cut out of his picture, so that the real ones show between his knees.
 */
import { hatOn } from './animals';
import * as body from './body';
import { DENIM, MUSTARD, SKIN, WHITE, type Spot } from './body';
import { mouthAt, rgb, Sheet, type Paint, type Picture } from './figure';
import type { LineKey } from './lines/en';
import { cask, foot, HEAD, jacket, OPEN, PAINT } from './paco';
import { inked, slab, stroke, type Ctx } from './pixels';
import { draw, drawings, rowsOf, type Drawing } from './puppet';
import { picture } from './tones';

/**
 * What he is doing up there: holding on with both arms, reaching for the hat, shouting back, explaining himself,
 * listening to the wind, waving the hat, putting it on, looking inside, holding what was in it up or to his cheek,
 * reading the receipt, making a speech, and sitting there with a hat on.
 */
type Act = 'cling' | 'reach' | 'what' | 'deny' | 'listen' | 'wave' | 'wear' | 'inside' | 'meat' | 'kiss' | 'read' | 'speech' | 'sit';

const DOES: Partial<Record<LineKey, Act>> = {
  'gull.says': 'cling', 'hat.got': 'cling', 'hat.yes': 'what', 'hat.polite': 'deny', 'hat.wind': 'listen', 'hat.wind2': 'listen', 'hat.inside': 'inside',
  'hat.pancetta': 'meat', 'hat.idiot': 'kiss', 'hat.receipt': 'read', 'hat.given': 'read', 'hat.five': 'sit', 'hat.five2': 'sit', 'speech.call': 'sit', 'speech.none': 'deny', 'speech.quiet': 'listen',
  'speech.word': 'wave', 'ask.steeple.bow': 'wave', 'ask.steeple.speak': 'speech', 'tell.steeple.bow': 'wave', 'speech.short': 'wave', 'speech.who': 'wear', 'speech.hat': 'wear', 'hat.tea': 'wave', 'hat.how': 'cling'
};
export function actOn(hat: boolean, pancetta: boolean, line: LineKey | null, cue: string | null): Act {
  if (cue === 'hat' || (cue === 'cheer' && hat)) return 'wave';
  if (line && DOES[line]) return DOES[line];
  if (line?.startsWith('speech.')) return 'speech';
  return !hat ? 'reach' : cue === 'pancetta' ? 'meat' : pancetta || line ? 'sit' : 'wear';
}

export interface Aloft {
  hat: boolean;
  act: Act;
  talking: boolean;
  boot: boolean;
  shod?: boolean;
  casks: number;
  clock: number;
}

/** His cheek against the pole, and both eyes shut. */
const SQUASHED = `
  .....HHhhh....
  ...HHhhhHHhD..
  ..HHhhDhHhhDh.
  .hHhhDDhhDhHhD
  .hhhhhHHhhhhhD
  .hhDDhDSSSSDDh
  .DhhDSbbSSSbbS
  ..sSdSSSbSSbSS
  ..dsSSSSSSSSSS
  ..dSSSlllSSlls
  ...dsSuuSSnnSc
  ...dstSSScnncc
  ....dttSmmmccc
  ....dtttttmtcc
  .....ddttttt..`;
const SQUEAL = `
  ....dttMMMMccc
  ....dttMTTMtcc
  .....ddtMMtt..`;
const MEAT = `
  ...RRRRRRRRRR...
  ..RRRRRRRRRRRr..
  ..FFFFFFFFFFFr..
  ..pppPppppPppr..
  ..FFpppFFFppFr..
  ..pPppFFpppPpr..
  ..FFFFFFFFFFFr..
  .WppPpppPppppWW.
  WWWWppppppwwWWWW
  WWCWWWwwwWWWWCWw
  .WWWWWWWWWCWWWw.
  .wWCWWWWCWWWWw..
  ..wWWwWWWWwWw...
  ...ww..wWw..w...
  ........w.......`;
const RECEIPT = `
  WWWWWWWWWw
  WkkkkkkWWw
  WWWWWWWWWw
  WkkWkkkkWw
  WkkkWkkWWw
  WWWWWWWWWw
  WRRRRWkkWw
  WWWWWWWWWw
  WkkkkkWWWw
  WWWWWWWWww
  WwWWwWWwW.`;
const COLOURS: Record<string, Paint> = {
  ...PAINT, c: rgb('#f09a86'), R: rgb('#9c3f34'), r: rgb('#6f2830'), F: rgb('#ffe6d2'), p: rgb('#e8736a'), P: rgb('#c44a50'), W: rgb('#fffdf4'), w: rgb('#c3cbe0'), C: rgb('#7fa6d8')
};
const [GW, GH] = [92, 92];
/** How far the point he is stood on is above his feet, in pixels. */
const HANGS = 12;
/** Where the point of the slates is, and how they widen on the way down. */
const POINT = -34;
const half = (y: number) => ((y - POINT) / 27) * 12.5;

const back = (rows: string[]): string[] => rows.map(r => [...r].reverse().join(''));

function build(p: Omit<Aloft, 'clock'> & { mouth: 0 | 1 | 2; beat: 0 | 1 }): Picture {
  const sheet = new Sheet(1, GW, GH);
  const cling = p.act === 'cling';
  /** Where his shoulders begin, and an arm of his jacket from one of them. */
  const top = -36;
  const arm = (shoulder: Spot, elbow: Spot, wrist: Spot, grip: body.HandName, far = false) =>
    body.arm(sheet, { shoulder, elbow, wrist, sleeve: MUSTARD, skin: SKIN, widths: [6, 5.2, 4.6], cuff: WHITE, grip, flip: wrist[0] < elbow[0], far });

  // A leg each side: over the slates at the top, a cask at the knee, and what is on his foot in the air.
  for (const side of [-1, 1] as const) {
    const far = side < 0;
    body.leg(sheet, { hip: [side * 4, -23], knee: [side * 16, -17], ankle: [side * 17, -1], cloth: DENIM, widths: [6.6, 5.4, 4.4], far });
    if (far ? p.casks > 0 : p.casks > 1) cask(sheet, side * 15, -15, far);
    foot(sheet, { shod: !!p.shod, boot: p.boot }, far ? 'far' : 'near', { x: side * 17, up: -3, as: 'toedown' });
  }

  const b = p.beat;
  /** The arm on the side of the sky. */
  const free = (ex: number, ey: number, hx: number, hy: number, grip: body.HandName = 'fist', far = false) => arm([16, top + 3], [ex, ey], [hx, hy], grip, far);
  // Where it goes behind him.
  if (p.act === 'speech') free(23, top + 1, 31, top - 5 - b, 'open', true);
  else if (p.act === 'what') free(23, top - 1, 27, top - 9, 'open', true);
  else if (p.act === 'deny') free(23, top + 8, 29, top + 1 - b, 'finger', true);
  else if (p.act === 'sit') free(20, top + 12, 18, top + 18, 'hang', true);

  jacket(sheet, false, { top: [10, top], hem: [8, -22], sh: 7.4, waist: 5.8, low: 6.6 });

  // The head, which goes where his mind is.
  const dip = p.act === 'inside' || p.act === 'read' || p.act === 'kiss' ? 1 : 0;
  let rows = rowsOf(cling ? SQUASHED : HEAD);
  if (p.mouth) rows.splice(-3, 3, ...rowsOf(cling ? SQUEAL : OPEN[p.mouth]));
  if (p.act === 'listen' || p.act === 'kiss') {
    rows[8] = rows[8].replace(/l/g, 'S');
    rows[9] = rows[9].replace(/[wk]/g, 'l');
  } else if (p.act === 'what' || p.act === 'meat' || p.act === 'wave') rows[8] = rows[8].replace(/l/g, 'w');
  if (cling || p.act === 'listen' || p.act === 'reach') rows = back(rows);
  const [left, high] = [cling ? 0 : 3 + dip + (p.act === 'reach' || p.act === 'listen' ? 2 : 0), top - rows.length + 2 + dip];
  draw(sheet, cling ? COLOURS : PAINT, rows, left, high);
  if (p.hat && p.act !== 'wave' && p.act !== 'inside') hatOn(sheet, left + 7, high + 4, true);

  // And where it goes in front.
  if (p.act === 'listen') free(23, top + 1, 20, top - 7, 'edge');
  else if (p.act === 'wear') free(25, top - 2, 20, top - 11 - b, 'flat');
  else if (p.act === 'wave') {
    hatOn(sheet, 27 + b * 2, top - 14 - b, true);
    free(23, top + 1, 27 + b, top - 11 - b, 'hold');
  } else if (p.act === 'inside') {
    hatOn(sheet, 25, top + 3, true, true);
    free(21, top + 10, 25, top + 5, 'hold');
  } else if (p.act === 'meat') {
    free(23, top + 5, 28, top);
    draw(sheet, COLOURS, rowsOf(MEAT), 21, top - 13 - b);
  } else if (p.act === 'kiss') {
    draw(sheet, COLOURS, rowsOf(MEAT), 17, top - 5);
    free(23, top + 10, 24, top + 7);
  } else if (p.act === 'read') {
    draw(sheet, { W: rgb('#fffdf4'), w: rgb('#cfc4d0'), k: rgb('#8a7a90'), R: rgb('#c9453d') }, rowsOf(RECEIPT), 21, top - 5);
    free(21, top + 10, 24, top + 5, 'hold');
  }

  // The slates are in front of him.
  const mid = GW >> 1;
  for (let y = POINT; y < 1; y++) {
    const w = half(y);
    for (let x = Math.round(-w); x <= Math.round(w); x++) sheet.color[(GH - 7 + y) * GW + mid + x] = null;
  }

  // And the near arm goes right round the front of them.
  const near: Spot = [4, top + 3];
  if (p.act === 'reach') {
    // Fingers from behind, and the other hand nearly there.
    body.hand(sheet, 'hold', [-4, -25], SKIN, true);
    arm(near, [-3, top + 5], [-10, top - 2 - b], 'open');
  } else {
    arm(near, [2, -23], [-6, -26], 'hold');
    if (cling) body.hand(sheet, 'hold', [-2, top - 1], SKIN, true);
  }
  const made = sheet.finish();
  return { ...made, oy: made.oy - HANGS };
}

const kept = new Map<string, Picture>();

export function aloftPicture(p: Aloft): Picture {
  // An arm in the air goes up and down with what he says; the rest of him breathes.
  const busy = p.talking || p.act === 'wave';
  const look = { hat: p.hat, act: p.act, talking: p.talking, boot: p.boot, shod: !!p.shod, casks: p.casks, mouth: mouthAt(p), beat: (Math.sin(p.clock * (busy ? 7 : 1.9)) > 0.2 ? 1 : 0) as 0 | 1 };
  const key = Object.values(look).join();
  let made = kept.get(key);
  if (!made) kept.set(key, (made = build(look)));
  return made;
}

const COCK = `
  ..r........
  .rrG....GG.
  .GkG...GYYG
  yGGYG.GYYGG
  .rGYYGYYYG.
  ..GYYYYYG..
  ...GYYYG...
  .....G.....`;
/** What he has hold of, by the foot of it: a pole, an arrow, and a cockerel who knows where the wind is. */
export function drawVane(ctx: Ctx, x: number, y: number, clock: number): void {
  const lean = Math.sin(clock * 5) > 0.6 ? 1 : 0;
  inked(ctx, 'vane', lean, x, y, [26, 54, 26, 4], c => {
    slab(c, '#d9a02e', -2, -40, 4, 42);
    slab(c, '#ffe48a', -2, -40, 2, 42);
    // Which way it is blowing, and which way north would be if anybody asked.
    stroke(c, '#d9a02e', 2, -20, -35, 18, -35);
    slab(c, '#ffe48a', -14, -36, 28, 2);
    for (const [dx, h] of [[-22, 2], [-20, 6], [-18, 10]]) slab(c, '#ffe48a', dx, -35 - h / 2, 2, h);
    for (const dx of [14, 18]) slab(c, '#d9a02e', dx, -40, 2, 10);
    picture(c, COCK, { G: '#d9a02e', Y: '#ffe48a', r: '#d9443f', k: '#4a2430', y: '#ffb84a' }, -10 + lean * 2, -54);
  });
}

/** For the test. */
export const ALOFT: readonly Drawing[] = [...drawings(COLOURS, SQUASHED, SQUEAL, MEAT), ...drawings({ W: rgb('#fffdf4'), w: rgb('#cfc4d0'), k: rgb('#8a7a90'), R: rgb('#c9453d') }, RECEIPT)];
