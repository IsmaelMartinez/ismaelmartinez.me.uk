/**
 * Ramon, two and a half metres of troll who used to do other people's tax
 * returns. He has stooped to hear people for so long that the highest thing
 * about him is his back, and two sheep have taken it for a hill.
 *
 * He is drawn facing left, with the light in front of him and above. Each piece
 * is a picture with its place, from between his feet, and lies over the last.
 */
import { createBoard, type Lay } from './board';
import { rgb, type Look, type Moment, type Paint, type Picture } from './figure';
import type { Drawing } from './puppet';
import { ART } from './ramon-art';

/** What he is doing, or having done to him. */
export type Mood =
  /** Waiting with his fists up, saying it, saying it with everything he has, and pleased with himself. */
  | 'guard' | 'verse' | 'roar' | 'gloat'
  /** Hit once, twice, three times, and four. */
  | 'ooh' | 'sits' | 'tooth' | 'weeps'
  /** Listening for something, feeling his face, feeling for his buttons, and putting a man in a burn. */
  | 'hears' | 'face' | 'buttons' | 'shoves'
  /** With a hand over each of somebody else's ears. */
  | 'covers'
  /** Before all that and after it. */
  | 'stands' | 'mild' | 'shy' | 'brush' | 'goes';
/** How much of it he is still wearing: his glasses crooked, his tie out, tears. */
export type Hurt = 0 | 1 | 2 | 3 | 4;
export interface Ramon { mood: Mood; hurt: Hurt; combed: boolean; scarf: boolean }

/*
 * 1 2 3 4 5  hide, lit to dark      N n j  his nose          a b c d  moss
 * W w x y    a shirt                S s u U  what is left of a suit, and P its stripe
 * R r q      a tie, and a scarf     H k  his eyes   O o p  his mouth   T t  teeth and nails
 * G g L      glasses, buttons       l e  leather    h i K  tenants     F f Y  flowers    z Z  tears
 */
/** Each material from its light to its dark. A shadow is so many steps along it, and nothing is ever mixed. */
const TONES = ['12345', 'Nnj45', 'abcd', 'Wwxy', 'PSsuU', 'Rrq', 'Tt3', 'Gge', 'Lg', 'le', 'hiK', 'HA', 'Ffq', 'Yg', 'pOo', 'k', 'zZ'];
const PAINT: Readonly<Record<string, Paint>> = Object.fromEntries(Object.entries({
  1: '#db92b6', 2: '#926d92', 3: '#6d496d', 4: '#492449', 5: '#242449',
  N: '#ffb692', n: '#db6d6d', j: '#92496d',
  a: '#dbdb6d', b: '#92b649', c: '#499249', d: '#244949',
  W: '#ffffb6', w: '#dbb692', x: '#b69292', y: '#6d496d',
  P: '#9292b6', S: '#6d6d92', s: '#49496d', u: '#24246d', U: '#242449',
  R: '#ff6d49', r: '#db4949', q: '#922449',
  H: '#ffffdb', A: '#dbb6b6', k: '#240024', O: '#6d2449', o: '#490024', p: '#db6d6d', T: '#ffdb92', t: '#dbb66d',
  G: '#ffdb6d', g: '#db9224', L: '#dbffff', l: '#b66d49', e: '#492424',
  h: '#ffffff', i: '#dbb6db', K: '#242449', F: '#ffb6b6', f: '#ff6db6', Y: '#ffdb49', z: '#ffffff', Z: '#92dbdb'
}).map(([c, v]) => [c, rgb(v)]));
const SIZE = [132, 112] as const;

type Part = keyof typeof ART;
/** Which of him stands, and what each arm is at. The far one goes on first and the near one last. */
interface Pose { body?: Part; near: Part; far: Part; wide?: number; over?: boolean; bow?: number; head?: number; eyes: Eyes; shut: Mouth }
type Eyes = 'eyesMild' | 'eyesCross' | 'eyesRound' | 'eyesShut' | 'eyesTight' | 'eyesGlad' | 'eyesAway';
type Mouth = 'shut' | 'half' | 'wide' | 'roar' | 'smile' | 'grin' | 'small';
const POSES: Readonly<Record<Mood, Pose>> = {
  stands: { near: 'nearHangs', far: 'farHangs', eyes: 'eyesMild', shut: 'shut' },
  goes: { near: 'nearHangs', far: 'farHangs', eyes: 'eyesMild', shut: 'shut' },
  guard: { body: 'forward', near: 'nearFist', far: 'farFist', wide: 4, head: -5, eyes: 'eyesCross', shut: 'shut' },
  verse: { body: 'body', near: 'nearBook', far: 'farPoint', wide: 2, eyes: 'eyesCross', shut: 'half' },
  roar: { body: 'forward', near: 'nearUp', far: 'farUp', wide: 5, head: -6, eyes: 'eyesCross', shut: 'wide' },
  gloat: { body: 'back', near: 'nearProud', far: 'farProud', wide: 1, head: 5, bow: -2, eyes: 'eyesGlad', shut: 'grin' },
  ooh: { body: 'back', near: 'nearHeart', far: 'farOffer', wide: 2, head: 4, bow: -1, eyes: 'eyesRound', shut: 'small' },
  sits: { near: 'nearProp', far: 'farLimp', eyes: 'eyesMild', shut: 'small' },
  tooth: { near: 'nearCheek', far: 'farHangs', bow: 2, eyes: 'eyesTight', shut: 'shut' },
  weeps: { near: 'nearHeart', far: 'farHangs', bow: -2, eyes: 'eyesGlad', shut: 'grin' },
  hears: { near: 'nearEar', far: 'farHangs', bow: 0, eyes: 'eyesRound', shut: 'small' },
  face: { near: 'nearFace', far: 'farHangs', bow: 1, eyes: 'eyesAway', shut: 'shut' },
  buttons: { near: 'nearClasp', far: 'farHangs', bow: 4, eyes: 'eyesAway', shut: 'shut' },
  shoves: { body: 'forward', near: 'nearPush', far: 'farPush', wide: 4, head: -6, eyes: 'eyesCross', shut: 'wide' },
  covers: { over: true, near: 'nearCover', far: 'farCover', bow: 1, eyes: 'eyesCross', shut: 'wide' },
  mild: { near: 'nearHangs', far: 'farHangs', eyes: 'eyesMild', shut: 'smile' },
  shy: { over: true, near: 'nearClasp', far: 'farClasp', bow: 3, eyes: 'eyesAway', shut: 'smile' },
  brush: { near: 'nearHair', far: 'farHangs', eyes: 'eyesAway', shut: 'smile' }
};
const HOLDS: Pose = { near: 'nearUnder', far: 'farUnder', head: -2, bow: -3, wide: 1, eyes: 'eyesGlad', shut: 'smile' };
/** How far his back leans over at the height of his shoulders, which is where his arms are. */
const LEAN: Partial<Record<Part, number>> = { forward: -4, back: 3 };
const LOUD: Mouth[] = ['wide', 'roar'];
const SMALL: Mouth[] = ['small', 'half'];
const PLAIN: Mouth[] = ['half', 'wide'];

/** Eight pictures of a leg to two steps, and an arm that goes the other way. */
const SWING: readonly (readonly [Part, Part, number])[] = [
  ['nearAft', 'farFore', 1], ['nearAft1', 'farFore1', 0], ['nearHangs', 'farHangs', -1], ['nearFore1', 'farAft1', 0], ['nearFore', 'farAft', 1], ['nearFore1', 'farAft1', 0], ['nearHangs', 'farHangs', -1], ['nearAft1', 'farFore1', 0]
];

export function ramon(m: Moment, { mood, hurt, combed, scarf }: Ramon): Picture {
  const b = createBoard(m.face, { paint: PAINT, tones: TONES }, SIZE);
  // Pleased with himself once he has been spoken to by a mother, he has somebody in his arms.
  const holds = mood === 'gloat' && combed;
  const pose = holds ? HOLDS : POSES[mood];
  const sits = mood === 'sits';
  const k = m.phase === null ? null : (m.phase >> 1) % 8;
  let { near, far }: { near: Part; far: Part } = pose;
  let y = sits ? 14 : -m.breath;
  if (k !== null) [near, far, y] = SWING[k];
  else if (m.talking && (mood === 'mild' || mood === 'stands')) far = 'farOffer';
  const lean = LEAN[pose.body ?? 'body'] ?? 0;
  const wide = pose.wide ?? 0;
  const lay = (part: Part, how?: Lay) => b.lay(ART[part], { dy: y, ...how });
  const lift = m.lift;

  const farArm = () => lay(far, { dx: lean, dy: y + (mood === 'guard' ? lift : -lift), dark: 1 });
  if (!pose.over) farArm();
  if (sits) {
    b.lay(ART.farSat, { dark: 1 });
    lay('body', { cast: 2 });
    b.lay(ART.nearSat, { cast: 1 });
  } else {
    if (k === null) {
      b.lay(ART.farLeg, { dx: -wide, dark: 1 });
      b.lay(ART.nearLeg, { dx: wide });
    } else {
      b.lay(ART[`near${((k + 4) % 8) as 0}`], { dx: -4, dark: 1 });
      b.lay(ART[`near${k as 0}`], { dx: 1 });
    }
    lay(pose.body ?? 'body', { cast: 2 });
  }
  if (pose.over) farArm();
  const alert = mood === 'hears' || mood === 'roar' || mood === 'ooh' || mood === 'shoves';
  for (const part of alert ? (['looksUp', 'looksUp2'] as const) : (['grazes', m.breath ? 'looksUp2' : 'grazes2'] as const)) lay(part, { dx: Math.round(lean * 1.4) });
  if (hurt > 2 && !combed) lay('tieOut', { dx: Math.round(lean / 2) });

  const [hx, hy] = [pose.head ?? 0, y + (pose.bow ?? 0)];
  const on = (part: Part) => lay(part, { dx: hx, dy: hy, cast: 0, joined: true });
  lay('skull', { dx: hx, dy: hy, cast: 1 });
  on(combed ? 'neat' : 'wild');
  const mouth: Mouth = m.mouth ? (pose.shut === 'wide' ? LOUD : pose.shut === 'small' ? SMALL : mood === 'verse' ? LOUD : PLAIN)[m.mouth - 1] : pose.shut;
  on(m.blink && ['eyesMild', 'eyesCross', 'eyesAway'].includes(pose.eyes) ? 'eyesShut' : pose.eyes);
  on(mouth);
  if (hurt > 0 && !combed && mood !== 'roar') on(hurt > 3 || mood === 'weeps' ? 'stream' : 'tear');
  if (mood === 'weeps') for (const part of ['stream2', 'drops'] as const) on(part);
  on(hurt > 1 && !combed ? 'askew' : 'glasses');
  if (scarf) {
    // His chin goes in it.
    lay('scarfEnd', { dy: y + (lift > 0 ? 1 : 0) });
    lay('scarf', { dx: hx });
  }
  if (!combed) lay('pencil', { dx: hx, dy: hy });
  lay('ear', { dx: hx, dy: hy });

  if (mood === 'brush') lay('thistle');
  lay(near, { dx: lean, dy: y + (sits || holds ? 0 : lift) });
  return b.finish();
}

/** All of him in a telephone box, which was built for somebody else: his nose on the glass, his knees up, and a comb. */
function folded(m: Moment, combed: boolean): Picture {
  const b = createBoard(-1, { paint: PAINT, tones: TONES }, SIZE);
  const nod = m.talking ? Math.max(0, m.lift) : 0;
  b.lay(ART.body, { dy: -6, cast: 0 });
  b.lay(ART.farFold, { dark: 1, cast: 2 });
  b.lay(ART.nearFold, { cast: 2 });
  const [dx, dy] = [3, nod - 4];
  b.lay(ART.skull, { dx, dy });
  for (const part of [combed ? 'neat' : 'wild', m.blink ? 'eyesShut' : 'eyesAway', (['shut', 'half', 'wide'] as const)[m.mouth], 'glasses'] as const) b.lay(ART[part], { dx, dy, cast: 0, joined: true });
  if (!combed) b.lay(ART.comb, { dx, dy: dy + m.lift });
  b.lay(ART.ear, { dx, dy });
  b.lay(ART.receiver, { dx: 1, dy });
  b.lay(ART.nearEar, { dy: dy + 1 });
  return b.finish();
}
/** The same man before a comb and after it. */
export const FOLDED: readonly [Look, Look] = [{ own: m => folded(m, false), tall: 1 }, { own: m => folded(m, true), tall: 1 }];

const looks = new Map<string, Look>();
/** One of him for each thing he does, since whoever is drawn is known by their look. */
export function ramonAs(how: Ramon): Look {
  const key = [how.mood, how.hurt, how.combed, how.scarf].join();
  let look = looks.get(key);
  if (!look) looks.set(key, (look = { own: (m: Moment) => ramon(m, how), tall: 1.15, wide: 1.5 }));
  return look;
}

/** For the test. */
export const RAMON: readonly Drawing[] = Object.values(ART).map(([, , rows]): Drawing => [rows, PAINT]);
