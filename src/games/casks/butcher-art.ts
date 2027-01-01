/**
 * The butcher's: who is in it, and when. The room is in `butcher-room.ts`,
 * the three hundred and ten in `butcher-crowd.ts`, Paco at it in
 * `butcher-paco.ts`, and what is looked at from closer to in
 * `butcher-close.ts`.
 */
import { armsOf } from './acting';
import { oval, poly, slab, stroke, words, type Ctx } from './brush';
import { CALLERS, type Caller } from './butcher';
import { close, closing, nearMouth, pays } from './butcher-close';
import { crowd, eyes, hats, inTheDark, RANKS, type Mood } from './butcher-crowd';
import { atWork, type Task } from './butcher-paco';
import { bell, butcherNear, butcherRoom, chalked, cut, ham, HAMS, knife, needle, openDoor, outside, PANE, RAIL, shopFront, SPARE, spareHook, sunlit, theSteak, turning } from './butcher-room';
import { CARME } from './carme';
import { drawBalcony } from './choir';
import { fisher, quim } from './crew';
import * as body from './body';
import { figure, Sheet, type Look, type Picture, type Pose } from './figure';
import { late } from './beats';
import { CYCLE } from './paco';
import type { LineKey } from './lines/en';
import { CAST, drawPaco, passer, person, strideOf } from './people';
import { stamp, within } from './pixels';
import { dimly } from './dimly';
import { FED, H, W, WIDTH } from './places';
import type { Frame, Mouth } from './render';
import { LIGHT } from './scene';
import { signed } from './signs';
import type { Speaker, Story, Weather } from './story';
import { picture } from './tones';
import { herLook } from './wreck-out';

export { butcherNear, butcherRoom, SPARE };
const WIDE = WIDTH.butcher;
/** Over his head when he is on it, where his words go. */
export const HOOKED = 146;
type Says = (who: Speaker) => boolean;
type Arms = Pose['arms'];

/** Jaume with his cap in his hands, out of respect for the hams. */
const BARE: Look = { own: m => fisher(m, { combed: true }), tall: 0.62, wide: 1.15, step: CAST.fisher.step };
/** Quim, where there is nothing to drink. */
const DRY: Look = { own: m => quim(m, undefined, true), tall: CAST.quim.tall, wide: CAST.quim.wide, step: CAST.quim.step };
const LOOKS = { ...CAST, quim: DRY, carme: CARME.stands } as const satisfies Record<string, Look>;
type Guest = 'nuria' | 'carme' | 'granny' | 'fisher' | 'lawyer' | 'hamish' | 'dolors' | 'captain' | 'quim';

/** Where they are when the sun comes in, and where they sit down to their tea. */
const PARTY: Readonly<Record<Guest, number>> = { nuria: 126, carme: 177, granny: 236, fisher: 290, lawyer: 340, hamish: 386, dolors: 510, captain: 572, quim: 640 };
/** And how far into the room, since they have made a ring round him: the ends of it come forward, and the lawyer has got behind something large. */
export const RING: Readonly<Record<Guest, number>> = { nuria: 314, carme: 310, granny: 304, fisher: 300, lawyer: 291, hamish: 298, dolors: 302, captain: 307, quim: 311 };
const TEA: Readonly<Record<Exclude<Guest, 'captain'>, readonly [x: number, head: number]>> = { hamish: [316, 210], granny: [374, 218], fisher: [420, 214], lawyer: [466, 222], dolors: [514, 228], quim: [566, 216], carme: [624, 232], nuria: [668, 240] };
/** The only chair there is, once he has been told, and where he stands about until then. */
const CHAIR = 722;
const STANDS = 768;

/** From when it is sliced until the island has gone home. */
const atTea = (s: Story): boolean => !!s.flags.aired && !s.flags.against && s.asked.includes('steak.slice');

// ----------------------------------------------------------- before the sun

/** Where whoever comes in stops, and where the bell sends him. */
const STOPS: Readonly<Record<Caller, number>> = { hamish: 512, dolors: 388, fisher: 306, quim: 310 };
const HANGS: Readonly<Record<'hamish' | 'dolors', readonly [number, 1 | -1]>> = { hamish: [522, -1], dolors: [366, 1] };
const FLEES: Partial<Record<LineKey, Caller>> = { 'own.shove': 'hamish', 'own.door': 'dolors', 'own.under': 'fisher' };
/** What is said once somebody is out of sight, and before anybody else is in it. */
const FLED: Partial<Record<LineKey, Caller>> = { 'own.up': 'dolors' };
/** Whether somebody has gone up, or under, by now. */
function gone(f: Pick<Frame, 'story' | 'line' | 'still'>, who: Caller): boolean {
  const key = f.line?.key;
  return f.story.asked.includes(`ham.${who}`) || (!!key && (FLED[key] === who || (FLEES[key] === who && (f.still || f.line!.age > 1.1))));
}
/** Whoever is on the floor, telling a ham about it: nobody at all, between one of them hiding and the next of them coming in. */
export function callerIn(f: Pick<Frame, 'story' | 'line' | 'still'>): Caller | null {
  const key = f.line?.key;
  const who = CALLERS.find(c => !f.story.asked.includes(`ham.${c}`)) ?? null;
  return who && !gone(f, who) && !key?.startsWith('hide.') ? who : null;
}

const MUSLIN = ['#e6dfd0', '#c5bdb9', '#9d96a2', '#77728a'] as const;
/** Done up from the waist in what a ham is done up in, with the knees drawn up inside it, and a label. */
function wrapped(ctx: Ctx, x: number, top: number, foot: number, wide: number, swing: number): void {
  // The outline is a ham's: narrow where he goes in, and all of him at the bottom of it.
  const EDGE = [[0, 0.62], [0.14, 0.7], [0.4, 0.96], [0.62, 1], [0.8, 0.84], [0.92, 0.54], [1, 0.2]] as const;
  const width = (k: number) => {
    const n = Math.max(1, EDGE.findIndex(([at]) => at >= k));
    const [[a, p], [b, q]] = [EDGE[n - 1], EDGE[n]];
    return (p + (q - p) * ((k - a) / (b - a))) * wide;
  };
  for (let y = top - 2; y <= foot + 2; y += 2) {
    const k = Math.min(1, Math.max(0, (y - top) / (foot - top)));
    const w = Math.round(width(k) / 2) * 2;
    slab(ctx, '#2a2236', x - w - 2, y, w * 2 + 4, 2);
    if (y < top || y >= foot) continue;
    // Two knees and a shin, in flats, with the light from the left of them.
    const at = [-w, -w * 0.72, -w * 0.1 - k * 4, w * 0.12, w * 0.62, w].map(v => Math.round(v / 2) * 2);
    const knee = k > 0.2 && k < 0.66;
    const tone = [2, knee ? 0 : 1, knee ? 2 : 1, knee ? 1 : 2, 3];
    for (let i = 0; i < 5; i++) slab(ctx, MUSLIN[k > 0.8 ? Math.min(3, tone[i] + 1) : tone[i]], x + at[i], y, at[i + 1] - at[i], 2);
  }
  // String, the way he ties all of them.
  for (const k of [0.1, 0.44, 0.76]) {
    const [y, w] = [Math.round((top + (foot - top) * k) / 2) * 2, Math.round(width(k) / 2) * 2];
    slab(ctx, '#d3ab74', x - w, y, w, 2);
    slab(ctx, '#80603f', x, y, w, 2);
  }
  slab(ctx, '#2a2236', x - 6, foot, 12, 8);
  slab(ctx, MUSLIN[1], x - 4, foot, 4, 6);
  slab(ctx, MUSLIN[3], x, foot, 4, 6);
  // What he weighs, as though anybody were going to believe it.
  const [lx, ly] = [x + 6 + swing, top + (foot - top) * 0.5];
  stroke(ctx, '#80603f', 2, x + 8, top + 6, lx + 6, ly);
  slab(ctx, '#2a2236', lx - 2, ly - 2, 18, 20);
  slab(ctx, '#f0dfae', lx, ly, 14, 16);
  slab(ctx, '#fff3cf', lx, ly, 14, 2);
  picture(ctx, 'rr.rr ..... rrrrr ..... rrr..', { r: '#b8433e' }, lx + 2, ly + 4);
}

/** Those who are on a hook, or under something, because the bell went. */
function hung(ctx: Ctx, f: Frame, says: Says, t: number): void {
  const key = f.line?.key;
  const holds = key === 'own.breath' ? -2 : 0;
  for (const who of ['hamish', 'dolors'] as const) {
    if (!gone(f, who)) continue;
    const [x, face] = HANGS[who];
    const sway = f.still ? 0 : Math.round(Math.sin(t * 1.3 + x)) * 2;
    // His hand, when somebody has got hold of it.
    const held = who === 'hamish' && (key === 'ask.hook2.hand' || key === 'own.holding' || key === 'own.who' || key === 'own.other');
    const p: Pose = { face: held ? -1 : face, clock: f.still && !says(who) ? 0 : f.clock, talking: says(who) };
    if (who === 'dolors') {
      // By her apron strings.
      stroke(ctx, '#33293c', 4, x, RAIL, x + sway, 160);
      stroke(ctx, '#c4ced8', 2, x, RAIL, x + sway, 160);
      person(ctx, x + sway, 236 + holds, CAST.dolors, { ...p, arms: key?.startsWith('own.') ? 'down' : 'fold' });
      wrapped(ctx, x + sway, 196 + holds, 246 + holds, 28 - holds, sway);
      continue;
    }
    // Both hands on the rail, or the one, with the other in somebody's.
    const hangs = (arms: Arms) => person(ctx, x + sway, 226 + holds, CAST.hamish, { ...p, arms });
    if (held) {
      within(ctx, x + sway, 0, 80, H, () => hangs('up'));
      within(ctx, x + sway - 80, 0, 80, H, () => hangs('down'));
    } else hangs('up');
    wrapped(ctx, x + sway, 188 + holds, 238 + holds, 34 - holds, -sway);
    if (who === 'hamish' && (key === 'ham.cries' || key === 'ham.cry') && t) for (let i = 0; i < 2; i++) drop(ctx, x - 12 + i * 14, 132 + ((t * 40 + i * 30) % 70), 1);
  }
  if (gone(f, 'fisher')) {
    // All of him that would not go under.
    for (const [x, tip] of [[634, 0], [650, t && Math.sin(t * 2.3) > 0.4 ? 2 : 0]] as const) {
      slab(ctx, '#16301f', x - 2, 262 - tip, 16, 26);
      slab(ctx, '#3f8f4c', x, 264 - tip, 12, 18);
      slab(ctx, '#7fcf78', x, 264 - tip, 2, 18);
      slab(ctx, '#e6dcc4', x - 2, 282, 18, 4);
      slab(ctx, '#3f8f4c', x - 2, 276 - tip, 16, 6);
    }
    if (says('fisher')) for (const [dx, dy] of [[-10, -4], [-14, 2], [-10, 8]]) slab(ctx, '#fff6dc', 624 + dx, 260 + dy, 6, 2);
  }
}

/** A tear, of a size. */
function drop(ctx: Ctx, x: number, y: number, size: number): void {
  if (size < 2) {
    slab(ctx, '#bfe6f6', x, y, 2, 4);
    return slab(ctx, '#ffffff', x, y, 2, 2);
  }
  picture(ctx, `
    ....k....
    ...kbk...
    ...kbk...
    ..kbbbk..
    ..kbbbk..
    .kbwbbbk.
    .kwbbbBk.
    kbwbbbBBk
    kbwbbbBBk
    kbbbbbBBk
    kbbbbBBBk
    .kbBBBBk.
    ..kkkkk..`, { k: '#2c4f80', b: '#9fdcf6', w: '#ffffff', B: '#5fa8d8' }, x - 9, y - 26);
}

/** Whoever is telling a ham about it. */
function caller(ctx: Ctx, f: Frame, says: Says, t: number): void {
  const key = f.line?.key ?? null;
  const who = callerIn(f);
  if (!who) return;
  const enters = key?.startsWith('in.') ?? false;
  if (!(enters || says(who) || f.story.talk?.startsWith('hook') || key?.startsWith('ham.') || key?.startsWith('own.') || key?.startsWith('ask.hook') || key?.startsWith('tell.hook') || key?.startsWith('cure.'))) return;
  const age = f.line?.age ?? 9;
  const to = STOPS[who];
  const came = enters && !f.still ? Math.min(1, age / 2.6) : 1;
  const x = 48 + (to - 48) * came;
  const tiptoe = came < 1;
  const face = tiptoe ? 1 : to < SPARE ? 1 : -1;
  const dusts = who === 'dolors' && (key === 'ham.cloth' || key === 'ham.fat' || key === 'ham.kilt');
  const looks = who === 'hamish' && key === 'own.tear';
  person(ctx, x, 304 - (tiptoe ? 2 : 0), who === 'fisher' ? BARE : who === 'quim' ? DRY : CAST[who], {
    face, clock: f.still && !says(who) ? 0 : f.clock, talking: says(who) && !dusts, stride: tiptoe ? strideOf(LOOKS[who], x) : undefined,
    arms: dusts ? 'up' : tiptoe ? (who === 'hamish' ? 'hold' : 'down') : looks ? 'down' : who === 'quim' && key?.startsWith('ham.five') ? 'wide' : handsOf(who, f) ?? 'down'
  });
  if (dusts) duster(ctx, x + 32, 204, t);
  if (who === 'fisher') for (let i = 0; i < 3; i++) {
    const k = t ? (t * 0.9 + i / 3) % 1 : 0.5;
    drop(ctx, x - 16 + i * 14, 250 + k * 50, 1);
    slab(ctx, 'rgba(190,226,244,0.5)', x - 20 + i * 14, 305, 10, 2);
  }
  if (looks) {
    // The size of an egg, and in no hurry.
    const k = f.still ? 0.6 : Math.min(1, age / 1.5);
    if (k < 1) drop(ctx, 484 - k * 20, 192 + k * k * 48, 2);
    else for (const [dx, dy] of [[-16, -4], [-8, -12], [2, -14], [12, -8], [18, 0]]) slab(ctx, '#9fdcf6', 462 + dx, 236 + dy + Math.min(20, (age - 1.5) * 40), 4, 4);
  }
}

function duster(ctx: Ctx, x: number, y: number, t: number): void {
  const wag = Math.round(Math.sin(t * 11)) * 4;
  stroke(ctx, '#33202c', 6, x, y + 10, x + 10 + wag / 2, y - 12);
  stroke(ctx, '#96583c', 3, x, y + 10, x + 10 + wag / 2, y - 12);
  picture(ctx, `
    ...kkk.kkk...
    ..kpPkkpPkk..
    .kpPPPpPPPQk.
    kpPPPPPPPPQQk
    kPPpPPPQPPQQk
    kpPPPQPPPQQk.
    .kPPPPPPQQQk.
    ..kkPPQQQkk..
    ....kkkkk....`, { k: '#4e1f34', p: '#ffc4b4', P: '#ee8a7c', Q: '#b44f58' }, x + wag, y - 30);
}

/** What the shop does to whoever is in it with the lamp off, and what comes in at the window. */
const [DIM, RIM] = ['rgba(44,52,108,0.4)', '#a9c0e6'];
/** Paco on a hook, being pink. */
export function drawHidden(ctx: Ctx, f: Frame): void {
  const key = f.line?.key ?? '';
  const swing = f.still ? 0 : Math.round(Math.sin(f.clock * 1.4)) * 2;
  const task: Task = key === 'ask.hook1.nothing' ? 'stiff' : key === 'ask.hook1.moo' ? 'moo' : key === 'ask.hook2.hand' || key === 'own.holding' || key === 'own.who' || key === 'own.other' ? 'hand' : key.startsWith('ask.hook3.') && key !== 'ask.hook3.silent' ? 'edge' : 'ham';
  const { canvas, ox, oy } = atWork(task, { face: 1, talking: f.speaking === 'paco' && task !== 'stiff', clock: f.still ? 0 : f.clock, boot: f.paco.boot, shod: f.paco.shod });
  stroke(ctx, '#33293c', 4, SPARE, RAIL, SPARE + swing - 6, 172);
  stroke(ctx, '#c4ced8', 2, SPARE, RAIL, SPARE + swing - 6, 172);
  dimly(ctx, DIM, RIM, c => stamp(c, canvas, SPARE + swing, 250 - (key === 'own.breath' ? 2 : 0), ox, oy));
}

/** Somebody known by nothing but his edges. */
const outlines = new Map<string, HTMLCanvasElement>();
function edged(ctx: Ctx, name: string, look: Look, pose: Pose, x: number, y: number): void {
  const { canvas, ox, oy } = figure(look, pose);
  let made = outlines.get(name);
  if (!made) {
    made = document.createElement('canvas');
    [made.width, made.height] = [canvas.width, canvas.height];
    const c = made.getContext('2d')!;
    c.drawImage(canvas, 0, 0);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgba(30,26,52,0.8)';
    c.fillRect(0, 0, made.width, made.height);
    outlines.set(name, made);
  }
  stamp(ctx, made, x, y, ox, oy);
}

/** Who is up there, which way they swing, and where in their faces the eyes are, from where they hang. */
export const HANGING = [
  { who: 'hamish', look: CAST.hamish, face: -1, x: 522, y: 234, sways: 1, eyes: [-10, -120] },
  { who: 'dolors', look: CAST.dolors, face: -1, x: 366, y: 238, sways: -1, eyes: [-8, -88] },
  { who: 'quim', look: DRY, face: 1, x: 420, y: 232, sways: 1, eyes: [-4, -80] },
  { who: 'granny', look: CAST.granny, face: 1, x: 594, y: 222, sways: -1, eyes: [0, -76] }
] as const;

/** Three hundred and ten people, all of them alone. */
function packedIn(ctx: Ctx, t: number, k: number): void {
  slab(ctx, `rgba(20,18,38,${(0.34 + Math.min(1, k) * 0.46).toFixed(2)})`, 0, 0, WIDE, H);
  inTheDark(ctx, t, k, 0, 4);
  if (k >= 1) {
    const sway = Math.round(Math.sin(t * 0.8)) * 2;
    HANGING.forEach(({ who, look, face, x, y, sways, eyes: [dx, dy] }, i) => {
      edged(ctx, who, look, { face, clock: 0, arms: 'up' }, x + sway * sways, y);
      eyes(ctx, x + sway * sways + dx, y + dy, i + 1, t, 10);
    });
  }
  inTheDark(ctx, t, k, 4);
}

// -------------------------------------------------------------- in the light

/** What all of them do with a line. */
const MOODS: Partial<Record<LineKey, Mood>> = {
  'air.see': { way: 'about', arms: 'up', mouth: 'open' }, 'air.hooks': { way: 'about', arms: 'up' }, 'air.we': { way: 'him', arms: 'fist', mouth: 'wide' },
  'air.one': { way: 'about' }, 'air.shop': { way: 'left', mouth: 'open' }, 'air.butcher': { way: 'left', mouth: 'open' }, 'air.am': { way: 'left' }, 'air.asked': { way: 'left' }, 'air.friday': { way: 'left', mouth: 'open' }, 'air.dog': { way: 'left' }, 'air.meant': { way: 'left' }, 'air.mind': { way: 'left' },
  'air.faints': { way: 'him', arms: 'up', mouth: 'open' }, 'air.first': { way: 'him' },
  'cut.plate': { way: 'him' }, 'cut.knife': { way: 'him', mouth: 'open' }, 'cut.hamish': { way: 'about', mouth: 'eats', down: true }, 'cut.dolors': { way: 'about', mouth: 'eats', down: true }, 'cut.fisher': { way: 'about', mouth: 'eats', down: true }, 'cut.lawyer': { way: 'about', mouth: 'eats', down: true }, 'crumb.one': { way: 'about', mouth: 'eats', down: true },
  'crumb.no': { way: 'chair', arms: 'point', mouth: 'wide', stare: true }, 'crumb.get': { way: 'him', stare: true }, 'tue.crowd': { way: 'him', arms: 'cap', mouth: 'wide' }
};
/** Whoever he is pointing at, and for as long as they are answering. */
const blamed = (key: LineKey | undefined | null): Guest | null => (/^(ask|tell)\.others\.(?!all)/.test(key ?? '') ? (key!.split('.')[2] as Guest) : null);
const AT_QUIM: readonly LineKey[] = ['air.glass', 'air.stood', 'air.bill', 'air.yours', 'air.pays'];
/** What some of them do with their arms, whoever is talking. */
const ARMS: Partial<Record<LineKey, Partial<Record<Guest, Arms>>>> = {
  'air.see': { hamish: 'up', dolors: 'up', fisher: 'up', quim: 'up', granny: 'up', lawyer: 'up', captain: 'hold' },
  'air.hooks': { hamish: 'up', dolors: 'up', fisher: 'up', quim: 'up', granny: 'up', lawyer: 'up', captain: 'hold' },
  'air.hand': { hamish: 'wide', dolors: 'up' }, 'air.paco': { hamish: 'wide' },
  'air.we': { hamish: 'up', dolors: 'up', fisher: 'up', granny: 'up', lawyer: 'up', quim: 'fold' }, 'air.twice': { granny: 'up' }, 'air.abstain': { lawyer: 'hold' }, 'air.glass': { quim: 'hold' }, 'air.bill': { quim: 'hold' }
};

function moodOf(f: Frame): readonly [Mood, number] {
  const key = f.line?.key;
  const age = f.still ? 9 : (f.line?.age ?? 0);
  if (!key) return [f.cued?.name === 'cheer' ? MOODS['tue.crowd']! : { way: 'about' }, f.paco.x];
  if (key === 'air.sleeves') return [age < 1.8 ? { way: 'right' } : { way: 'him', stare: true }, f.paco.x];
  // First at the plates, and then at him.
  if (key === 'crumb.get') return [age < 0.9 ? { way: 'about', down: true } : { way: 'him', stare: true }, STANDS];
  const who = blamed(key);
  if (who) return [{ way: 'him', stare: true }, PARTY[who]];
  if (AT_QUIM.includes(key)) return [{ way: 'him' }, PARTY.quim];
  if (key === 'air.faints') return [MOODS[key]!, 500];
  const mood = MOODS[key];
  if (mood) return [mood, mood.way === 'chair' ? CHAIR : atTea(f.story) ? STANDS : f.paco.x];
  if (atTea(f.story)) return [{ way: 'him' }, STANDS];
  return [{ way: 'about' }, f.paco.x];
}

/** Her cloth and her glass are at the pub. */
const handsOf = (who: Guest, f: Frame): Arms | null => {
  const arms = armsOf(who, f);
  return who === 'dolors' && arms === 'hold' ? 'hips' : arms;
};

/** Everybody on two feet, in the sun, with nowhere to look. */
function party(ctx: Ctx, f: Frame, says: Says): void {
  const key = f.line?.key ?? null;
  const age = f.still ? 9 : (f.line?.age ?? 0);
  const pointed = blamed(key);
  const speaker = pointed ? PARTY[pointed] : f.speaking && f.speaking in PARTY ? PARTY[f.speaking as Guest] : null;
  const there = seenThem(f);
  const sat = fainted(f);
  for (const who of ['lawyer', 'captain', 'nuria', 'carme', 'granny', 'fisher', 'hamish', 'dolors', 'quim'] as const) {
    const mine = who === 'nuria' || who === 'carme';
    if (mine && !there) continue;
    // Those two are where they always are, and she has a ferry.
    if (f.story.flags.against && (mine || who === 'captain')) continue;
    if (who === 'quim' && key === 'air.faints') continue;
    let x = PARTY[who];
    const fed = mine && (f.story.flags.vegFed || key === 'veg.first' || key === 'veg.counter');
    const comes = mine && key === 'air.shop' && age < 1.4 ? age / 1.4 : 1;
    if (comes < 1) x = 44 + (x - 44) * comes;
    const at = speaker !== null && speaker !== x ? speaker : mine && f.paco.x < 420 ? f.paco.x : key?.startsWith('air.') ? 444 : f.paco.x;
    const face = comes >= 1 && at < x ? -1 : 1;
    const p: Pose = { face, clock: f.still && !says(who) ? 0 : f.clock + x, talking: says(who), arms: ARMS[key!]?.[who] ?? handsOf(who, f) ?? (key?.startsWith('air.upset') && who === 'hamish' ? 'fold' : 'down'), stride: comes < 1 ? strideOf(LOOKS[who], x - 44) : undefined };
    // Her legs go out to the left, where nobody who is drawn after her sits on them.
    if (fed && who === 'carme') person(ctx, x + 4, 306, CARME.floor, { ...p, face: -1 });
    else if (fed) floored(ctx, x - 20, 308, CAST.nuria, 'nuria', { ...p, face: says(who) ? face : 1 });
    else if (who === 'granny') enthroned(ctx, x, RING.granny, p);
    else if (who === 'quim' && sat) {
      crated(ctx, x);
      person(ctx, x, 282, DRY, { ...p, sitting: true });
    } else person(ctx, x, RING[who], who === 'captain' ? herLook(f.story) : LOOKS[who], p);
    if (who === 'nuria' && !fed) banana(ctx, x + face * 14, RING.nuria - 52);
    if (who === 'lawyer' && key === 'air.abstain') for (let i = 0; i < 3; i++) {
      slab(ctx, '#33202c', x + 18 + i * 4, 229 - i * 4, 18, 24);
      slab(ctx, '#fffaf0', x + 20 + i * 4, 231 - i * 4, 14, 20);
      for (const d of [4, 8, 12]) slab(ctx, '#9aa4b8', x + 22 + i * 4, 231 + d - i * 4, 10, 1);
    }
  }
  if (f.story.flags.against) return;
  if (f.story.flags.vegFed || key === 'veg.first' || key === 'veg.counter') {
    dish(ctx, 150, 318, 14);
    if (!f.story.flags.vegFed) sandwich(ctx, 150, 314);
  }
  if (key === 'air.faints') {
    const k = f.still ? 0.6 : Math.min(1, age / 3.4);
    const { canvas, ox, oy } = figure(DRY, { face: 1, clock: 0, arms: 'wide' });
    const falls = Math.min(1, k * 4);
    stamp(ctx, canvas, PARTY.quim + 40 * falls - Math.max(0, k - 0.25) * 420, 304 - falls * 126 + (f.still ? 0 : Math.round(Math.sin(age * 8)) * 2), ox, oy, (-Math.PI / 2) * falls);
  }
}

/** Whether the two at the door have come in: from their first line on, and always after. */
function seenThem(f: Frame): boolean {
  const key = f.line?.key;
  if (key === 'air.shop') return true;
  // While he is still pointing at the others there is nobody at the door, whoever is talking or nobody.
  if (f.story.talk === 'others' || key?.includes('.others.')) return (shown.two = false);
  const before: readonly string[] = ['see', 'hooks', 'hand', 'paco', 'never', 'polite', 'so', 'we', 'twice', 'abstain', 'nine', 'upset', 'others', 'one', 'glass', 'stood', 'bill'];
  if (key?.startsWith('air.')) return (shown.two = !before.includes(key.slice(4)));
  if (f.cued?.name === 'gasp' || f.cued?.name === 'bell') return shown.two;
  return (shown.two = true);
}
/** What this telling of it has got to: the sun is up, the two of them are in, and Quim has been picked up off the floor. */
const shown = { sun: false, two: true, sat: true };

/** Whether Quim has been put on something, which he is from when he comes round. */
function fainted(f: Frame): boolean {
  const key = f.line?.key;
  if (f.story.flags.against) return false;
  if (f.story.talk === 'others' || key?.includes('.others.')) return (shown.sat = false);
  if (key?.startsWith('air.')) return (shown.sat = ['air.sleeves', 'air.mind', 'air.first'].includes(key));
  if (!key && (f.cued?.name === 'gasp' || f.cued?.name === 'bell')) return shown.sat;
  return (shown.sat = true);
}

/** A crate that had chops in it, once. */
function crated(ctx: Ctx, x: number): void {
  slab(ctx, '#2a1a28', x - 20, 276, 34, 30);
  slab(ctx, '#a8703f', x - 18, 278, 30, 26);
  for (const d of [8, 17]) slab(ctx, '#6f4428', x - 18, 278 + d, 30, 2);
  slab(ctx, '#d59a5c', x - 18, 278, 30, 2);
}

function banana(ctx: Ctx, x: number, y: number): void {
  picture(ctx, `
    .....kk
    .....yk
    ....yYk
    ...yYYk
    .kyYYk.
    kyYYk..
    .kkk...`, { k: '#5a3a24', y: '#ffe88a', Y: '#f0bc3c' }, x - 6, y - 8);
}

/** Granny, on the one chair, with the rest of the island standing. */
function enthroned(ctx: Ctx, x: number, y: number, p: Pose): void {
  chair(ctx, x, y, p.face ?? 1);
  person(ctx, x, y - 24, CAST.granny, { ...p, sitting: true });
  // Her skirt, over her knees, and what she has on her feet.
  const f = p.face ?? 1;
  const at = (dx: number) => x + dx * f;
  poly(ctx, '#1c1426', at(-14), y - 26, at(22), y - 26, at(28), y - 20, at(28), y - 2, at(4), y - 2, at(2), y - 12, at(-14), y - 14);
  poly(ctx, '#463960', at(-12), y - 24, at(20), y - 24, at(26), y - 18, at(26), y - 4, at(6), y - 4, at(4), y - 14, at(-12), y - 16);
  poly(ctx, '#6e5f8c', at(-12), y - 24, at(20), y - 24, at(24), y - 20, at(4), y - 18, at(-12), y - 20);
  poly(ctx, '#6e5f8c', at(4), y - 16, at(8), y - 16, at(10), y - 4, at(6), y - 4);
  poly(ctx, '#2c2240', at(18), y - 18, at(26), y - 18, at(26), y - 4, at(20), y - 4);
  for (const dx of [8, 18]) {
    slab(ctx, '#17101c', Math.min(at(dx), at(dx + 12)), y - 4, 12, 4);
    slab(ctx, '#4c3c54', Math.min(at(dx), at(dx + 8)), y - 4, 8, 2);
  }
}

/** A chair, side on: its back is behind whoever sits in it. */
export function chair(ctx: Ctx, x: number, y: number, face: 1 | -1): void {
  const at = (dx: number, w: number) => (face > 0 ? x + dx : x - dx - w);
  for (const [c, o] of [['#2a1a28', 2], ['#a8703f', 0]] as const) {
    slab(ctx, c, at(-18, 6) - o, y - 62 - o, 6 + o * 2, 62 + o);
    slab(ctx, c, at(10, 6) - o, y - 22 - o, 6 + o * 2, 22 + o);
    slab(ctx, c, at(-18, 36) - o, y - 24 - o, 36 + o * 2, 6 + o * 2);
  }
  slab(ctx, '#e0a868', at(-18, 6), y - 62, 2, 60);
  slab(ctx, '#e0a868', at(-18, 36), y - 24, 36, 2);
  slab(ctx, '#7c4c2c', at(-12, 22), y - 8, 22, 3);
}

/** Two legs folded on a floor, for anybody who is cut off at the hip: what is on the thighs, what is below the knee, and the shoes. */
const LAPS = {
  nuria: [body.matOf('#f1eadb', '#cfc5b0'), null, body.matOf('#7c5a34')], dolors: [body.matOf('#4a3a4a', '#33283a'), null, body.matOf('#4a3630')], hamish: [body.matOf('#2f6a4c', '#1f4a3a'), body.matOf('#e9b48c', '#c98d68'), body.matOf('#33272b')]
} as const satisfies Record<string, readonly [body.Mat, body.Mat | null, body.Mat]>;
const laps = new Map<string, Picture>();
function floored(ctx: Ctx, x: number, y: number, look: Look, who: keyof typeof LAPS, p: Pose): void {
  const big = who === 'hamish' ? 1.5 : who === 'dolors' ? 1.3 : 1;
  oval(ctx, 'rgba(38,26,52,0.24)', x + 2, y, 30 * big, 6);
  person(ctx, x, y - 8, look, { ...p, sitting: true });
  let lap = laps.get(who);
  if (!lap) {
    const [cloth, bare, leather] = LAPS[who];
    const sheet = new Sheet(1);
    const w = big > 1 ? 8 : 6;
    // Crossed: from each hip to a shoe on the other side, the far one first.
    for (const [way, up, far] of [[-1, 2, true], [1, 0, false]] as const) {
      const knee = [way * 7 * big, -4 - up] as const;
      const ankle = [-way * 7 * big, -2] as const;
      body.leg(sheet, { hip: [-way * 5 * big, -5 - up], knee, ankle: bare ? [(knee[0] + ankle[0]) / 2, -3 - up] : ankle, cloth, widths: [w, w - 1, w - 2], far });
      if (bare) body.shank(sheet, { hip: [(knee[0] + ankle[0]) / 2, -2 - up], knee: [(knee[0] + 3 * ankle[0]) / 4, -2], ankle, cloth: bare, far });
      body.shoe(sheet, 'flat', ankle[0] - way * 2, 0, leather, far);
    }
    laps.set(who, (lap = sheet.finish()));
  }
  stamp(ctx, lap.canvas, x, y + 2, lap.ox, lap.oy);
}

export function dish(ctx: Ctx, x: number, y: number, r = 12): void {
  oval(ctx, '#2a1a28', x, y + 1, r + 2, 5);
  oval(ctx, '#b9c0cc', x, y + 1, r, 4);
  oval(ctx, '#ffffff', x, y, r, 3);
  oval(ctx, '#dfe3ea', x, y, r - 5, 1.4);
}
/** As large as a stamp, and worth more. */
function slice(ctx: Ctx, x: number, y: number): void {
  slab(ctx, '#6a1c2c', x - 5, y - 4, 10, 6);
  slab(ctx, '#ffe0c8', x - 4, y - 4, 8, 2);
  slab(ctx, '#e2584c', x - 4, y - 2, 8, 2);
}
function sandwich(ctx: Ctx, x: number, y: number): void {
  picture(ctx, `
    .kkkkkk.kkkkkk.
    kccRRRckcRRRcck
    kcRRwRckcRwRRck
    kCCCCCCkCCCCCCk
    .kkkkkk.kkkkkk.`, { k: '#4a2a28', c: '#f0c890', R: '#e2584c', w: '#ffc4b0', C: '#b97c42' }, x - 15, y - 8);
}
function twinkle(ctx: Ctx, x: number, y: number, k: number): void {
  const r = Math.round(Math.max(0, Math.sin(k)) * 3) * 2;
  if (!r) return;
  slab(ctx, '#fff6c8', x - r, y, r * 2 + 2, 2);
  slab(ctx, '#fff6c8', x, y - r, 2, r * 2 + 2);
}

/** Who has eaten, by the order in which they say so. */
const EATEN: readonly LineKey[] = ['cut.plate', 'cut.knife', 'cut.thin'];
const CLEARED: readonly LineKey[] = ['crumb.no', 'crumb.sits', 'crumb.bread', 'crumb.half', 'crumb.who', 'crumb.you', 'tue.open', 'tue.crowd', 'tue.ten', 'tue.tide', 'tue.queue'];

/** How far each of them has got from where they stood to where they sit. They get up one after the other, and nobody lands in anybody's lap. */
export function settling(f: Pick<Frame, 'line' | 'still'>, who: Guest): number {
  if (f.still || f.line?.key !== 'cut.plate') return 1;
  if (who === 'captain') return Math.min(1, f.line.age / 1.6);
  return Math.min(1, Math.max(0, f.line.age - Object.keys(TEA).indexOf(who) * 0.12) / crossing(who));
}
/** Seconds each of them takes over it. */
const crossing = (who: keyof typeof TEA): number => Math.max(0.35, Math.abs(TEA[who][0] - PARTY[who]) / 430);

/** All of them at their tea, on the floor, on one steak. */
function tea(ctx: Ctx, f: Frame, says: Says, t: number): void {
  const key = f.line?.key ?? null;
  const age = f.still ? 9 : (f.line?.age ?? 0);
  const uneaten = !!key && EATEN.includes(key);
  const cleared = !!key && CLEARED.includes(key);
  const looksUp = key === 'crumb.get' && age > 0.9;
  const cheers = key === 'tue.crowd' || f.cued?.name === 'cheer';
  const opens = key?.startsWith('tue.');
  if (opens) person(ctx, 678, 216, CARME.pegged, { face: -1, clock: f.still && !says('carme') ? 0 : f.clock, talking: says('carme'), sitting: true, arms: cheers ? 'up' : 'down' });
  if (opens) shopFront(ctx);
  // Under the lamp, on the block.
  if (settling(f, 'captain') < 1) {
    const x = PARTY.captain - age * 330;
    if (x > 40) person(ctx, x, 298, herLook(f.story), { face: -1, clock: f.clock, stride: age * 6 * Math.PI });
  }
  for (const who of ['hamish', 'granny', 'fisher', 'lawyer', 'dolors', 'quim', 'carme', 'nuria'] as const) {
    if (who === 'carme' && opens) continue;
    const [x, head] = TEA[who];
    const come = settling(f, who);
    if (come < 1) {
      const at = PARTY[who] + (x - PARTY[who]) * come;
      const p: Pose = { face: x > PARTY[who] ? 1 : -1, clock: f.clock + x, // By the road gone, whichever way; and it is a scramble, so never more than three cycles a second from when they set off.
        stride: come > 0 ? Math.min(strideOf(LOOKS[who], Math.abs(at - PARTY[who])), come * crossing(who) * 6 * Math.PI) : undefined, arms: 'down' };
      // She does not go anywhere without it, and nobody has offered to carry it.
      if (who === 'granny') chair(ctx, at - 22, 292, 1);
      person(ctx, at, RING[who] + (304 - RING[who]) * come, LOOKS[who], p);
      continue;
    }
    const p: Pose = {
      face: key === 'crumb.no' || looksUp || !!key?.startsWith('crumb.') || uneaten ? 1 : x % 4 ? 1 : -1, clock: f.still && !says(who) ? 0 : f.clock + x, talking: says(who),
      arms: cheers ? 'up' : key === 'crumb.no' ? 'wide' : key === 'cut.hamish' && who === 'hamish' ? 'hold' : 'fold', sitting: true
    };
    if (p.arms === 'fold' && says(who)) p.arms = handsOf(who, f) ?? 'down';
    if (who === 'granny') enthroned(ctx, x, 304, p);
    else if (who === 'carme') person(ctx, x, 306, CARME.floor, { ...p, face: -1 });
    else if (who === 'nuria' || who === 'dolors' || who === 'hamish') floored(ctx, x, 308, CAST[who], who, p);
    else if (who === 'lawyer') person(ctx, x, 304, CAST.lawyer, p);
    else {
      crated(ctx, x);
      person(ctx, x, 282, LOOKS[who], p);
    }
    if (who === 'nuria' || cleared) continue;
    const [px, py] = [x + (who === 'carme' ? 34 : who === 'granny' ? 26 : 4), who === 'granny' ? 274 : 320];
    if (who === 'granny' && key === 'cut.plate') {
      // Up it goes, over everybody.
      const k = f.still ? 1 : Math.min(1, Math.max(0, age - 1.4) / 1.2);
      stroke(ctx, '#1c1426', 8, x + 12, 252, x + 20, 246 - k * 58);
      stroke(ctx, '#7a68a0', 5, x + 12, 252, x + 20, 246 - k * 58);
      slab(ctx, '#f0c4a4', x + 16, 236 - k * 58, 8, 10);
      dish(ctx, x + 20, 232 - k * 58, 18);
      if (k === 1) twinkle(ctx, x + 32, 170, f.still ? 1.5 : age * 4);
      continue;
    }
    if (key === 'cut.lawyer' && who === 'lawyer' && age > 0.2) {
      oval(ctx, '#2a1a28', x + 4, head + 26, 19, 21);
      oval(ctx, '#ffffff', x + 4, head + 26, 17, 19);
      oval(ctx, '#d5dbe4', x + 5, head + 27, 11, 13);
      oval(ctx, '#f4f6f8', x + 4, head + 26, 10, 12);
      continue;
    }
    dish(ctx, px, py);
    if (key === 'crumb.quim' && who === 'quim') oval(ctx, '#ffffff', px, py, 6, 1.4);
  }
  if (key === 'cut.hamish') {
    const bitten = age > 2.2;
    const [x, head] = TEA.hamish;
    if (!bitten) slice(ctx, x + 38, head + 28);
    else for (let i = 0; i < 5; i++) twinkle(ctx, x - 44 + i * 22, head - 4 + ((i * 17) % 40), f.still ? 1.5 : t * 3 + i * 1.3);
  }
  if (key === 'cut.dolors') for (let i = 0; i < 2; i++) drop(ctx, TEA.dolors[0] + 8 + i * 12, TEA.dolors[1] + 32 + ((t * 34 + i * 26) % 54), 1);
  if (key === 'cut.fisher') twinkle(ctx, TEA.fisher[0] + 30, TEA.fisher[1] + 6, f.still ? 1.5 : t * 2.4);
}

/** Where he goes down on one knee to the two at the door: on the side of them where there is nobody else. */
const SERVES = 66;
/** What he does at the block, in the lamplight, and on the only other chair on the island. */
function working(f: Frame): readonly [Task, number, 1 | -1] | null {
  const key = f.line?.key;
  const age = f.still ? 0 : (f.line?.age ?? 0);
  if (key === 'air.sleeves' || key === 'air.mind' || key === 'air.first') return ['rolled', f.paco.x, key === 'air.mind' ? -1 : 1];
  if (key === 'veg.half') return ['kneels', SERVES, 1];
  if ((key === 'veg.first' || key === 'veg.counter') || (f.cued?.name === 'eat' && !f.story.flags.vegFed)) return ['waits', SERVES, 1];
  if (!atTea(f.story)) return null;
  switch (key) {
    case 'cut.knife': return ['knife', 764, 1];
    case 'cut.plate': case 'cut.hamish': case 'cut.dolors': case 'cut.fisher': case 'cut.lawyer': return ['cuts', 764, 1];
    case 'crumb.goon': return ['slides', STANDS, 1];
    case 'crumb.did': case 'crumb.smelled': case 'crumb.sit': return ['smelled', STANDS, -1];
    case 'crumb.get': case 'crumb.no': return ['stacks', STANDS, -1];
    // Twice he gets as far as the edge of it.
    case 'crumb.sits': return [(age > 1.5 && age < 2.1) || (age > 3.1 && age < 3.8) ? 'rises' : 'sits', CHAIR, -1];
    case 'crumb.bread': return ['rises', CHAIR, -1];
    case 'tue.open': case 'tue.crowd': return ['eats', CHAIR, -1];
    default: return f.cued?.name === 'eat' ? ['cuts', 764, 1] : f.cued?.name === 'cheer' ? ['eats', CHAIR, -1] : null;
  }
}
/** How far along the room the picture is: with the two at the door in it for as long as he is not at the block. */
export const butcherView = (s: Story, x: number): number => Math.min(WIDE - W, Math.max(0, x - W / 2 - (s.flags.vegFed ? 0 : 70 * Math.min(1, Math.max(0, (560 - x) / 116)))));

/** What a line is about, when that is not him: the left edge of the picture it wants, for as long as it does. */
export function butcherLook(s: Story, line: LineKey | null, age: number): number | null {
  if (atTea(s)) return line?.startsWith('cut.') ? 180 : WIDE - W;
  switch (line) {
    case 'air.glass': case 'air.stood': case 'air.bill': case 'air.pays': return 200;
    case 'air.faints': return 180;
    // Everybody looks at the steak, and so does he. Then he has something to say about it.
    case 'air.sleeves': return age < 1.8 ? WIDE - W : null;
    case 'veg.now': return age > 0.7 && age < 2.4 ? WIDE - W : null;
    default: return null;
  }
}

/** Whether it is a picture of its own, with no shop in front of it. */
export const butcherClose = (f: Frame): boolean => ['thin', 'huge', 'bread', 'hand', 'clasp'].includes(closing(f)!);
/** Whether he is in one of these, and is not to be drawn a second time. */
export const butcherHas = (f: Frame): boolean => f.story.place === 'butcher' && !f.story.away && (!!working(f) || closing(f) !== null);

/** The last of it, on the block, in the light: what is left of one steak when three hundred and ten have had some. */
function last(ctx: Ctx, f: Frame, t: number): void {
  const key = f.line?.key;
  if (!key || !key.startsWith('crumb.') || CLEARED.includes(key) || key === 'crumb.did' || key === 'crumb.smelled' || key === 'crumb.sit' || key === 'crumb.minute' || key === 'crumb.get') return;
  const age = f.still ? 0 : f.line!.age;
  const goes = key === 'crumb.goon' ? (f.still ? 1 : Math.min(1, Math.max(0, age - 0.7) / 1.2)) : 0;
  const lit = key === 'crumb.choir' ? Math.max(0, 1 - Math.floor(Math.max(0, age - 2.4) * 5) / 4) : key === 'crumb.goon' ? 0 : 1;
  const [x, y] = [828 - goes * (828 - TEA.quim[0] - 22), 230 + goes * 84];
  if (lit > 0) {
    // It comes down as it did for the steak. It has no idea who it is dealing with.
    poly(ctx, `rgba(255,232,150,${0.16 * lit})`, 806, 0, 850, 0, 868, 236, 790, 236);
    poly(ctx, `rgba(255,244,190,${0.2 * lit})`, 816, 0, 840, 0, 850, 236, 806, 236);
    for (let i = 0; i < 5; i++) twinkle(ctx, 800 + ((i * 23) % 60), 110 + ((i * 41) % 100), f.still ? 1.5 : t * 2 + i);
  }
  dish(ctx, x, y, 14);
  slice(ctx, x, y - 1);
  if (goes === 0 && key !== 'crumb.goon') drawBalcony(ctx, 608, 96, key === 'crumb.choir' ? (f.still ? 1.3 : age) : null, t);
}

/** Where words go when they do not go where they do. */
export function butcherMouth(who: Speaker, s: Story, line: LineKey | null, camera: number): Mouth | null {
  if (s.place !== 'butcher' || s.away || !line) return null;
  const near = closing({ story: s, line: { key: line, age: 1 } });
  if (near === 'door' && who === 'paco') return { x: camera + LEAVES, y: 232 };
  if (near) return nearMouth(who, near, camera);
  // They are down there from the first bite, which is before the story has it.
  if ((who === 'nuria' || who === 'carme') && (line === 'veg.first' || line === 'veg.counter')) return { x: FED[who][0], y: FED[who][1] };
  if (!atTea(s)) return null;
  if (who === 'carme' && line.startsWith('tue.')) return { x: 678, y: 146 };
  if (who === 'paco') return line === 'crumb.bread' || line.startsWith('tue.') ? { x: CHAIR, y: 212 } : { x: STANDS, y: 204 };
  if (who === 'crowd') return { x: camera + 250, y: 140 };
  return who in TEA ? { x: TEA[who as keyof typeof TEA][0], y: TEA[who as keyof typeof TEA][1] - 6 } : null;
}

// ------------------------------------------------------------------- the lot

/** How far the light has got: it goes up the wall as a curtain does, a second and a half of it. */
function risen(f: Frame): number {
  if (f.line?.key === 'air.see') return f.still ? 1 : Math.min(1, 0.3 + f.line.age / 1.6);
  if (f.cued?.name === 'gasp' && !shown.sun) return f.still ? 1 : Math.min(0.3, f.cued.age * 0.3);
  shown.sun = true;
  return 1;
}

/** Whoever moves in it, and whoever has come in. */
export function drawButcher(ctx: Ctx, f: Frame, weather: Weather, t: number, says: Says): void {
  const s = f.story;
  const { packed, aired, against } = s.flags;
  const key = f.line?.key ?? null;
  const age = f.still ? 0 : (f.line?.age ?? 9);
  if (!aired) shown.sun = false;
  const near = closing(f);
  if (near && near !== 'door') return close(ctx, f, near, t, says);
  if (near) ctx.translate(f.camera, 0);

  const up = aired || against ? risen(f) : 0;
  const sky = LIGHT[weather].sky;
  const props = (sun: boolean) => {
    outside(ctx, weather, sky, t);
    chalked(ctx, !!against);
    needle(ctx, t);
    // Hamish has taken the place of the two that were there before.
    // Whichever it is keeps still for anybody who has something to say to it.
    const [who, side] = key ? [0, 0] : turning(t);
    HAMS.forEach((x, i) => (!sun && gone(f, 'hamish') && Math.abs(HANGS.hamish[0] - x) < 40) || ham(ctx, i, x, sun, 0, key === 'own.breath' && !f.still ? Math.min(2, Math.floor(age * 3)) : 0, key === 'own.swallow' && !f.still && Math.abs(age - 0.9) < 0.35, i === who ? side : 0));
    if (!s.flags.hiding || sun) spareHook(ctx, 0);
    if (against && sun) {
      // Jaume's. He says that it looked cold.
      picture(ctx, CAP, { r: '#d9443f', R: '#ff8a72', w: '#fff6ea', W: '#cfc5d0', k: '#4e1626' }, 532, 86);
    }
  };
  if (up < 1) {
    props(false);
    if (!aired) theSteak(ctx, t);
    knife(ctx, true);
  }
  if (aired && up < 1) packedIn(ctx, t, 1);
  if (up > 0) {
    const all = () => {
      sunlit(ctx, 1, weather);
      props(true);
      const meal = atTea(s);
      if (!against && !(meal && key !== 'cut.plate' && key !== 'cut.knife')) theSteak(ctx, t);
      else if (!against) theSteak(ctx, t, true);
      knife(ctx, !(meal && !!key?.startsWith('cut.')) && !(meal && f.cued?.name === 'eat'));
      // On a Tuesday they come in after him, and she is on the other side of the glass.
      if (against && !late(s)) return;
      if (against) {
        crowd(ctx, f.cued?.name === 'cheer' ? MOODS['tue.crowd']! : { way: 'about', mouth: f.cued?.name === 'eat' ? 'eats' : undefined }, t, f.paco.x, 0);
        shopFront(ctx);
        return party(ctx, f, says);
      }
      const [mood, him] = moodOf(f);
      // They go down as a wave does, from the front.
      const sits = key === 'cut.plate' && !f.still ? age : 9;
      crowd(ctx, mood, t, him, meal ? r => Math.round(5 * Math.min(1, Math.max(0, (sits - (RANKS.length - r) * 0.16) / 0.3))) : 0);
      if (key === 'tue.crowd' || f.cued?.name === 'cheer') hats(ctx, f.line?.age ?? f.cued?.age ?? 1, f.still);
      shopFront(ctx);
      if (meal) tea(ctx, f, says, t);
      else party(ctx, f, says);
      if (meal && !CLEARED.includes(key!)) chair(ctx, CHAIR - 14, 300, -1);
      if (near) comes(ctx, f, sky, says);
      if (key === 'crumb.no') chair(ctx, CHAIR - 14, 300, -1);
      last(ctx, f, t);
      const does = working(f);
      if (does) {
        if (does[0] === 'sits' || does[0] === 'rises' || does[0] === 'eats') chair(ctx, does[1], 318, does[2]);
        const { canvas, ox, oy } = atWork(does[0], { face: does[2], talking: says('paco'), clock: f.still && !says('paco') ? 0 : f.clock, boot: f.paco.boot, shod: f.paco.shod });
        stamp(ctx, canvas, does[1], does[0] === 'kneels' || does[0] === 'waits' ? 342 : does[0] === 'rolled' ? f.paco.y : 318, ox, oy);
        if (key === 'cut.knife') for (const [dx, dy, q] of [[36, -130, 0], [26, -112, 1.2], [44, -116, 2.4]]) twinkle(ctx, does[1] + dx, 318 + dy, f.still ? 1.5 : t * 4 + q);
      }
    };
    if (up >= 1) all();
    else {
      const top = Math.round(H * (1 - up) / 2) * 2;
      within(ctx, 0, top, WIDE, H, all);
      slab(ctx, '#fffbe0', 0, top - 2, WIDE, 4);
      slab(ctx, 'rgba(255,240,170,0.5)', 0, top + 2, WIDE, 8);
      slab(ctx, 'rgba(255,240,170,0.25)', 0, top + 10, WIDE, 12);
    }
    if (against) person(ctx, 678, 216, CARME.opens, { face: -1, clock: f.still && !says('carme') ? 0 : f.clock, talking: says('carme'), sitting: true, arms: armsOf('carme', f) ?? 'down' });
  }

  // Who is at the door, who is only ever passing it, and who has come in.
  const rings = f.cued?.name === 'bell' ? 1 : key === 'pack.bell' ? 2 : key === 'hide.wind' || key === 'shut.bell' ? 1 : key?.startsWith('in.') && age < 1 ? 1 : 0;
  const open = f.still ? (key === 'air.shop' ? 1 : 0) : key?.startsWith('in.') ? Math.min(1, age * 4, Math.max(0, 1.6 - age) * 3) : key === 'air.shop' ? Math.min(1, age * 4) : key === 'pack.bell' ? 1 : f.cued?.name === 'bell' || f.cued?.name === 'door' ? Math.min(1, f.cued.age * 4) : 0;
  if (open > 0) openDoor(ctx, open, sky);
  bell(ctx, rings === 2 ? (f.still ? 1.6 : 1.6 + Math.sin(t * 30) * 0.4) : rings && !f.still ? Math.sin(f.clock * 26) * 1.2 : 0);
  if (key === 'air.shop' && aired) party(ctx, f, says);
  if (key === 'air.pays' && aired) pays(ctx, f, f.camera + 40, 146);
  if (aired || against) return;

  if (key === 'hide.sun') {
    // Not looking.
    within(ctx, PANE.x, PANE.y, PANE.w, PANE.h, () => {
      person(ctx, 164, 206, CAST.hamish, { face: 1, clock: f.still && !says('hamish') ? 0 : f.clock, talking: says('hamish'), arms: 'up', sitting: true });
      poly(ctx, 'rgba(255,255,255,0.28)', 176, 84, 196, 84, 160, 176, 140, 176);
    });
  }
  if (key === 'hide.rain') within(ctx, PANE.x, PANE.y, PANE.w, PANE.h, () => {
    for (let i = 0; i < 6; i++) {
      const [x, y] = [PANE.x + 12 + i * 18, PANE.y + 58 + (i % 3) * 5];
      slab(ctx, '#1c1626', x - 10, y + 12, 20, 40);
      slab(ctx, ['#4a5a78', '#6a4a5c', '#5a6a5c', '#7a6a5a', '#4f4660', '#5c5470'][i], x - 8, y + 14, 16, 40);
      oval(ctx, '#1c1626', x, y + 4, 9, 11);
      oval(ctx, ['#7a5a4a', '#a8a0a6', '#b5562c', '#4a332b', '#8a7060', '#c9a05a'][i], x, y + 4, 7, 9);
      if (i % 2) poly(ctx, ['', '#8a3440', '', '#33405a', '', '#3f6052'][i], x - 9, y + 2, x - 6, y - 6, x + 6, y - 6, x + 9, y + 2);
    }
  });
  if (packed) {
    hung(ctx, f, says, t);
    return packedIn(ctx, t, 1);
  }
  dimly(ctx, DIM, RIM, c => {
    hung(c, f, says, t);
    caller(c, f, says, t);
  });
  // With the fog at the window there is only the lamp over the steak.
  if (key === 'pack.bell' || key === 'pack.sorry' || key === 'pack.queue') return packedIn(ctx, t, key === 'pack.bell' ? (f.still ? 1 : Math.min(0.99, age / 3.4)) : 1);
  if (weather === 'fog') slab(ctx, 'rgba(24,20,48,0.26)', 0, 0, WIDE, H);
  if (key === 'own.count') smallPrint(ctx, f, t);
}

/** Where he has come along to, to be told about the tide: between her and the last of the plates. */
export const LEAVES = 226;
/** How fast. She has a ferry to catch, and is holding it. */
const COMES = 250;
/** The captain, who has a ferry to catch and is holding it, and everybody behind her. The picture has gone along to the door for it. */
function comes(ctx: Ctx, f: Frame, sky: readonly string[], says: Says): void {
  openDoor(ctx, 1, sky);
  within(ctx, 18, 126, 64, 160, () => {
    for (let i = 5; i >= 0; i--) person(ctx, 76 - (i % 3) * 22 - i, 268 - i * 9, passer(i * 5 + 1), { face: 1, clock: f.still ? 0 : f.clock + i * 2 });
  });
  // The light comes in with her.
  poly(ctx, 'rgba(255,240,180,0.3)', 16, 286, 84, 286, 250, 360, 40, 360);
  poly(ctx, 'rgba(255,248,210,0.3)', 30, 286, 78, 286, 190, 360, 70, 360);
  person(ctx, 104, 310, herLook(f.story), { face: 1, clock: f.still && !says('captain') ? 0 : f.clock, talking: says('captain'), arms: f.line?.key === 'tue.ten' ? 'fold' : 'hold' });
  // He gets up for it, and he has the length of the shop to come.
  const age = f.line?.key === 'tue.ten' && !f.still ? f.line.age : 9;
  const x = Math.max(LEAVES, W + 40 - age * COMES);
  drawPaco(ctx, x, 326, { ...f.paco, face: -1, walking: x > LEAVES, run: 0, stride: (-x * Math.PI * 2) / CYCLE, sitting: false, casks: 2, clock: f.still && !says('paco') ? 0 : f.clock });
}

/** Quim under the steak, looking for the catch. In a frame of its own, at the edge of the picture. */
function smallPrint(ctx: Ctx, f: Frame, t: number): void {
  const [x, y, w, h] = [f.camera + 452, 92, 168, 176];
  slab(ctx, 'rgba(20,8,30,0.45)', x + 6, y + 8, w, h);
  slab(ctx, '#33202c', x - 4, y - 4, w + 8, h + 8);
  slab(ctx, '#f0c86a', x - 2, y - 2, w + 4, h + 4);
  within(ctx, x, y, w, h, () => {
    slab(ctx, '#3f4a68', x, y, w, h);
    poly(ctx, '#6a6a70', x + 30, y, x + w - 30, y, x + w, y + h, x, y + h);
    poly(ctx, '#a89a78', x + 52, y, x + w - 52, y, x + w - 14, y + h, x + 14, y + h);
    stroke(ctx, '#33293c', 4, x + 84, y, x + 84, y + 16);
    cut(ctx, x + 84, y + 50);
    const peer = f.still ? 0 : Math.round(Math.sin(t * 2)) * 4;
    person(ctx, x + 66 + peer, y + h + 40, DRY, { face: 1, clock: 0, arms: 'hips' });
    // Through a glass, since he had one on him for this.
    const [gx, gy] = [x + 92 + peer, y + 102];
    stroke(ctx, '#33202c', 6, gx + 8, gy + 8, gx + 24, gy + 26);
    stroke(ctx, '#96583c', 3, gx + 8, gy + 8, gx + 24, gy + 26);
    oval(ctx, '#33202c', gx, gy, 15);
    oval(ctx, '#f0c04c', gx, gy, 13);
    oval(ctx, '#e8f6f4', gx, gy, 10);
    oval(ctx, '#e2605a', gx + 1, gy - 1, 7, 6);
    slab(ctx, '#ffe6d2', gx - 4, gy - 2, 10, 2);
    slab(ctx, '#ffffff', gx - 6, gy - 6, 4, 2);
  });
}

/** Out in the square, once she opens one day a week: a new note in the window, with two more hands on it. */
export function noted(ctx: Ctx): void {
  slab(ctx, '#7a5a50', 320, 246, 76, 38);
  slab(ctx, '#fffaf0', 318, 242, 76, 38);
  slab(ctx, '#d9ccc0', 318, 278, 76, 2);
  for (const x of [320, 388]) slab(ctx, '#c9453d', x, 242, 4, 4);
  words(ctx, signed('tuesday'), 356, 257, 9, '#c9453d');
  slab(ctx, '#c9453d', 324, 260, 62, 2);
  // Somebody has added something, and somebody has added something to that.
  for (const [x, w] of [[324, 8], [334, 14], [350, 6], [358, 12]]) slab(ctx, '#4a5a86', x, 266, w, 2);
  for (const [x, w] of [[366, 20], [364, 24]]) slab(ctx, '#33202c', x, w > 20 ? 274 : 270, w, 2);
}
/** Whoever has come for Tuesday already. */
export function queue(ctx: Ctx, t: number, from = 0): void {
  for (const [x, i, arms] of ([[482, 4, 'hold'], [508, 11, 'fold'], [534, 17, 'down']] as const).slice(from)) person(ctx, x, 304, passer(i), { face: -1, clock: t && t + i * 2, arms });
}
/** On the poster by the water, in pencil: when, and what. */
export function pencilled(ctx: Ctx): void {
  const lead = '#4a4a60';
  stroke(ctx, lead, 1, 607, 249, 609, 246, 611, 249, 613, 246, 615, 249, 618, 247, 620, 249, 622, 246);
  slab(ctx, lead, 606, 252, 18, 1);
  poly(ctx, lead, 626, 246, 631, 242, 638, 244, 638, 250, 633, 254, 627, 251);
  poly(ctx, '#f7edd4', 628, 247, 631, 244, 636, 245, 636, 249, 633, 252, 629, 250);
  slab(ctx, lead, 631, 247, 3, 2);
}

const CAP = `
  ...........www..
  ..........wwwWk.
  .....rrrrrkwWk..
  ...rrRRRRrrrk...
  ..rRRRwwwwrrrk..
  .rRRrrrrrrrrrrk.
  .rRwwwwwwwwwrrk.
  kwwwwwwwwwwwwwWk
  kWWWWWWWWWWWWWWk
  .kkkkkkkkkkkkkk.`;
/** For the test. */
export const BUTCHER_ROWS = [[CAP, { r: '', R: '', w: '', W: '', k: '' }] as const];
