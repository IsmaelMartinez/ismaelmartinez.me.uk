/**
 * The beach, last night, and everybody on it, with Fernando in the flesh:
 * everything he puts out is where Paco finds it. The room itself is in
 * `lastbeach-room.ts`, the light in `lastbeach-light.ts`, and the dance in
 * `lastbeach-waltz.ts`.
 */
import { hash01 } from '../engine';
import { drawCask, drawCrab, drawGull, drawGullFull, drawTin, drawTowel, lettered, smudgeOf, WHITE } from './animals';
import { posts, strayTrumpet, thistle } from './beach';
import { oval, poly, slab, type Ctx } from './brush';
import { drawCow, drawCowUp, drawCowWalking } from './cow';
import { drawCouple } from './dance';
import { BOTTLE, drawFernando, drawResting, type Stance } from './fernando';
import { awake, bedtime } from './lastbeach';
import { lit } from './lastbeach-light';
import { drawFire, drawMoon, fogBefore, fogBehind, HOLLOW, lapping, lights, moonlit, moonlitNear, moonroad, puff, sweep, tideAt, tongue, trodden, tuckedIn, upTheHill, windows, type Face } from './lastbeach-room';
import { danced, dancedTo, drawHome, drawWaltz, roundAt } from './lastbeach-waltz';
import type { LineKey } from './lines/en';
import { inked } from './pixels';
import type { Frame } from './render';
import { signed, type Sign } from './signs';
import type { Speaker, Story } from './story';
import { picture } from './tones';
import { drawDonkey, drawUpright, type Upright } from './donkey';

export const lastBeach = moonlit;
export const lastBeachNear = moonlitNear;

type Says = (who: Speaker) => boolean;
type Pose = readonly [Stance, talks?: boolean];

const clamp = (k: number): number => Math.min(1, Math.max(0, k));
/** Quick at first and then taking its time. */
const soft = (k: number): number => 1 - (1 - clamp(k)) ** 2;

// ------------------------------------------------------------------ the moon

const AWAY: Face = { y: 52, r: 26, pink: 0, shy: false };
/** Come closer, to hear the rest, which is where she stays until she has. */
const NEAR: Face = { ...AWAY, y: 66, r: 38 };
/** What she makes of what she has just heard, and how much of a cloud she has pulled over: from nothing to all of it. `near` is whether she has come closer already. */
export function moonOf(line: LineKey | null, age: number, hidden: boolean, near = false): { face: Face; cloud: number; fog: number } {
  const step = (k: number, n: number) => Math.round(clamp(k) * n) / n;
  if (hidden) return { face: { ...AWAY, pink: 2, shy: true }, cloud: 1, fog: 1 };
  switch (line) {
    case 'nt.sky.nearer': return { face: { ...AWAY, y: 52 + step(age / 1.6, 5) * 14, r: 26 + step(age / 1.6, 5) * 12 }, cloud: 0, fog: 0 };
    case 'nt.sky.stay': return { face: NEAR, cloud: 0, fog: 0 };
    // Back to where she was, and pinker with every step of it.
    case 'nt.sky.blush': return { face: { ...AWAY, ...(near ? { y: 66 - step(age / 1.2, 5) * 14, r: 38 - step(age / 1.2, 5) * 12 } : {}), pink: Math.round(clamp(age / 1.2) * 3), shy: true }, cloud: age < 1.7 ? 0 : step((age - 1.7) / 1.2, 12), fog: 0 };
    case 'nt.sky.more': return { face: { ...AWAY, pink: 3, shy: true }, cloud: 1, fog: 0 };
    case 'nt.sky.fog': return { face: { ...AWAY, pink: 3, shy: true }, cloud: 1, fog: clamp((age - 0.3) / 3.4) };
    default: return { face: near ? NEAR : AWAY, cloud: 0, fog: 0 };
  }
}

// ------------------------------------------------------------- what is said by him

const him = (s: Stance): Stance => ({ hat: 'off', bare: true, ...s });
const walks = [0, 1, 2, 3].map((i): Stance => him({
  near: ([[7, 0], [1, 0], [-6, 1], [0, 4]] as const)[i], far: ([[-6, 1], [0, 4], [7, 0], [1, 0]] as const)[i], hip: i % 2 ? -16 : -15, lean: 1,
  // On tiptoe, since somebody is asleep.
  nearArm: ([[[-6, 2], [-10, 6]], [[-5, 3], [-8, 8]], [[-3, 5], [-3, 11]], [[-5, 3], [-8, 8]]] as const)[i], farArm: ([[[3, 5], [5, 10]], [[5, 3], [9, 6]], [[6, 2], [12, 3]], [[5, 3], [9, 6]]] as const)[i]
}));
const STANDS = him({ nearArm: [[-4, 5], [-3, 11]], farArm: [[4, 5], [5, 11]] });
const OPEN = him({ open: 'both', farArm: [[7, 1], [14, -4]], nearArm: [[-6, 2], [-12, -4]], lean: 1 });
const WIDE = him({ open: 'both', farArm: [[7, -3], [14, -10]], nearArm: [[-7, -3], [-14, -10]], near: [6, 0], far: [-5, 0], nod: [0, 0, 0.12] });
const SHOWS = him({ open: 'far', farArm: [[7, 0], [15, -2]], nearArm: [[-5, 4], [-2, 9]], bend: 1 });
const HEART = him({ nearArm: [[-4, 5], [4, 3]], farArm: [[7, 2], [13, 0]], open: 'far', bend: 1, nod: [0, 0, 0.1] });
const HUSH = him({ nearArm: [[-6, 3], [-10, 0]], farArm: [[7, -1], [4, -8]], bend: 3, hip: -15, near: [6, 0], far: [-5, 0], nod: [1, 1, 0], open: 'near' });
const WAVES = [him({ farArm: [[6, -4], [8, -14]], open: 'far', nearArm: [[-4, 5], [-3, 11]], nod: [0, 0, 0.12] }), him({ farArm: [[6, -4], [12, -13]], open: 'far', nearArm: [[-4, 5], [-3, 11]], nod: [0, 0, 0.12] })];
const BOWS = him({ bend: 7, hip: -15, near: [6, 0], far: [-5, 0], nod: [2, 5, -0.3], nearArm: [[-7, 1], [-13, -2]], farArm: [[3, 6], [-3, 8]], gentle: true });
const HALF = him({ bend: 4, near: [6, 0], far: [-5, 0], nod: [1, 2, -0.12], nearArm: [[-7, 2], [-13, 1]], farArm: [[5, 5], [2, 9]] });
/** Down on one knee, for a hand that is a claw, or for somebody who is lower than a hand. */
const KNEELS = him({ hip: -9, near: [9, 0], far: [-9, 0], bend: 3, farArm: [[7, 4], [14, 7]], nearArm: [[-4, 5], [4, 3]], open: 'far' });
const KISSES = him({ hip: -9, near: [9, 0], far: [-9, 0], bend: 5, nod: [2, 3, -0.1], farArm: [[6, 2], [11, -1]], nearArm: [[-6, 3], [-11, 1]], kiss: true, shut: true });
const PUTS = him({ hip: -10, near: [8, 0], far: [-7, 0], bend: 6, nod: [1, 3, -0.2], farArm: [[5, 6], [11, 12]], nearArm: [[1, 7], [8, 12]], gentle: true });
const UP = him({ bend: -3, nod: [-1, 0, 0.3], farArm: [[6, -3], [12, -9]], nearArm: [[-6, 2], [-12, 0]], open: 'both', near: [5, 0], far: [-4, 0] });
const LISTENS = him({ gentle: true, nearArm: [[-4, 5], [-3, 11]], farArm: [[4, 5], [5, 11]], nod: [1, 0, 0] });
const FOLDS = him({ nearArm: [[-3, 6], [7, 4]], farArm: [[5, 6], [-3, 5]], gentle: true, nod: [0, 0, 0.1] });
const SHRUGS = him({ open: 'both', nearArm: [[-6, 4], [-11, 0]], farArm: [[6, 4], [12, 0]], nod: [0, 1, 0] });
const PAINTS = [him({ holds: ['far', 'brush'], farArm: [[6, 1], [12, -1]], nearArm: [[-5, 5], [-3, 9]], bend: 2, gentle: true }), him({ holds: ['far', 'brush'], farArm: [[6, 3], [12, 3]], nearArm: [[-5, 5], [-3, 9]], bend: 2, gentle: true })];
const WRITES = [him({ farArm: [[7, 1], [13, -3]], holds: ['far', 'thumb'], nearArm: [[-4, 5], [-3, 11]], bend: 2, gentle: true }), him({ farArm: [[7, 2], [14, 1]], holds: ['far', 'thumb'], nearArm: [[-4, 5], [-3, 11]], bend: 2, gentle: true })];
const BLOWS = him({ bend: -4, near: [6, 0], far: [-6, 0], nod: [0, 0, 0.3], farArm: [[7, -2], [13, -5]], nearArm: [[2, 3], [9, -4]], holds: ['far', 'trumpet'], shut: true, gentle: true });
const KISSED = him({ holds: ['near', 'bottle'], nearArm: [[2, 4], [9, 0]], farArm: [[4, 5], [5, 11]], kiss: true, shut: true, nod: [1, 0, 0] });
const WINDS = him({ holds: ['near', 'bottle'], bend: -4, near: [7, 3], far: [-5, 0], nearArm: [[-7, -2], [-13, -7]], farArm: [[7, 0], [14, -3]] });
const THROWS = him({ bend: 5, near: [8, 0], far: [-7, 1], nearArm: [[7, -2], [15, -6]], farArm: [[-3, 5], [-8, 8]], open: 'near' });

/** What he does with whatever he is saying, wherever it is not one of the ordinary things. */
function poseFor(line: LineKey, age: number): Stance | null {
  const beat = Math.floor(age * 4) % 2;
  if (/^nt\.(hush|warn|lead\.word)$/.test(line)) return HUSH;
  if (/^nt\.(look\.(sea|light|hill|gull)|sea\.off|look\.cow)$/.test(line)) return WAVES[beat];
  if (/^nt\.(praise\.cow|cow\.waiting|talk\.cow|dance\.may|take\.cow)$/.test(line)) return age < 0.35 ? HALF : age < 1.5 ? BOWS : line === 'nt.dance.may' ? HALF : HEART;
  if (/^nt\.(praise\.crab|crab\.hold|crab\.love|crab\.polite|crab\.notit2?|count\.(lend|back)|talk\.crab3?|look\.crab(Has)?)$/.test(line)) return KNEELS;
  if (/^nt\.(towel\.laid|tin\.(down|tuck)|talk\.hollow|praise\.(dry|hollow)|look\.dry)$/.test(line)) return age < 0.9 ? PUTS : KNEELS;
  if (/^nt\.sky\.(size|face|more|stay)$/.test(line) || line === 'nt.look.sky') return line === 'nt.sky.stay' ? HEART : UP;
  if (/^nt\.(all|perfect|tin\.two|cow\.rain|use\.trumpet2|praise\.(sea|camp|castle|gull|towel|thistle|cask|donkey)|look\.(chair|castle))$/.test(line)) return WIDE;
  if (/^nt\.(bed\.none|lid\.never|dance\.who|lead\.after|look\.donkey|bed\.me)$/.test(line)) return SHRUGS;
  if (/^nt\.(keep[23]?|count\.sorry|bed\.who|sea\.shy[123]|crab\.first|look\.hollow|head)$/.test(line)) return HEART;
  return null;
}

// ------------------------------------------------------------------ the bottle

const GLASS: Record<string, string> = { a: '#c5efd2', g: '#58a983', h: '#2f7263', t: '#fdf1cd', n: '#a08a70', c: '#dcb478', C: '#c0925a' };
const turned = (rows: readonly string[]): string[] => Array.from({ length: rows[0].length }, (_, i) => rows.map(r => r[i]).reverse().join(''));
/** Upright, on its side, on its head and on its other side. */
const OVER = [BOTTLE, turned(BOTTLE), turned(turned(BOTTLE)), turned(turned(turned(BOTTLE)))];
/** Where it goes in, which is where the moon's road is widest, and where it comes back to. */
const IN = [540, 204] as const;
const LANDS = [362, 312] as const;
/** In the air, `k` of the way to where it comes down, with the moon on one side of it at a time. */
function flying(ctx: Ctx, x: number, y: number, k: number): void {
  const [tx, ty] = IN;
  const at = (u: number): readonly [number, number] => [x + (tx - x) * u, y + (ty - y) * u - Math.sin(u * Math.PI) * 120];
  const [px, py] = at(k);
  const turn = Math.floor(k * 22) % 4;
  const size = k > 0.8;
  for (let i = 1; i < 4; i++) {
    const [qx, qy] = at(Math.max(0, k - i * 0.03));
    slab(ctx, 'rgba(197,239,210,0.4)', Math.round(qx / 2) * 2, Math.round(qy / 2) * 2, 2, 2);
  }
  if (size) return slab(ctx, turn % 2 ? '#c5efd2' : '#58a983', Math.round(px / 2) * 2, Math.round(py / 2) * 2, turn % 2 ? 6 : 4, turn % 2 ? 4 : 6);
  picture(ctx, OVER[turn], GLASS, px - 8, py - 10);
  if (turn % 2) for (const [dx, dy, w, h] of [[-6, 0, 14, 2], [0, -6, 2, 14], [-2, -2, 6, 6]]) slab(ctx, '#fffbe6', px + dx, py + dy - 4, w, h);
}
/** Where it went in. */
function plop(ctx: Ctx, k: number): void {
  if (k < 0 || k > 1) return;
  const [x, y] = IN;
  const r = 6 + Math.round(k * 8) * 2;
  if (k < 0.5) for (const [dx, up] of [[-6, 10], [0, 18], [6, 12]]) slab(ctx, '#dfe9fb', x + dx * (1 + k), y - up * Math.sin(k * 2 * Math.PI) - 2, 2, 4);
  for (const s of [-1, 1]) slab(ctx, '#b9cdf0', x + s * r - 4, y + 2, 8, 2);
  slab(ctx, '#7d9ccf', x - r * 0.5, y + 5, r, 2);
}
const WEED = ['..o...oO.', 'g.OooOO.o', '.dgO.dg..', '..d..g.d.'];
const WEEDY = { o: '#a5803f', O: '#6f5034', g: '#7f9150', d: '#4c5c40' };

// ----------------------------------------------------------------- the lid

/** What was painted there, a row to a board, and which rows of it stay. The rest runs. */
const LIDS: Partial<Record<LineKey, readonly (readonly [Sign, boolean])[]>> = {
  'nt.lid.sorry': [['lidSorry1', true], ['lidSorry2', false]], 'nt.lid.sorry2': [['lidSorry1', true], ['lidSorry2', false]],
  'nt.lid.drink': [['lidDrink1', true], ['lidDrink2', false], ['lidDrink3', true]], 'nt.lid.drink2': [['lidDrink1', true], ['lidDrink2', false], ['lidDrink3', true]]
};
function running(ctx: Ctx, x: number, y: number, rows: readonly (readonly [Sign, boolean])[], age: number): void {
  const top = y - (rows.length > 2 ? 34 : 28);
  rows.forEach(([what, stays], i) => {
    const text = signed(what);
    const at = top + i * 13;
    if (stays || age < 1.5) lettered(ctx, text, x, at);
    if (stays || age < 0.5) return;
    // It lets go a letter at a time, and leaves as much of itself behind as a snail does.
    for (let j = 0; j < 5; j++) {
      const long = Math.min(26 - i * 3 + (j % 3) * 4, Math.max(0, (age - 0.5 - hash01(j, i) * 0.4) * 24));
      if (long < 2) continue;
      slab(ctx, j % 2 ? '#c9b7a6' : '#ddcdb8', x - 13 + j * 6, at - 4, 2, Math.floor(long / 2) * 2);
      slab(ctx, WHITE, x - 13 + j * 6, at - 4 + Math.floor(long / 2) * 2, 2, 4);
    }
  });
}

// ------------------------------------------------------------- everybody on it

/** As a barman stands, with a hoof on each of them. */
const BAR: Upright = { near: [5, 0], far: [-6, 0], lean: 1, hold: [15, -26], lead: [-17, -26] };
const BEHIND = [648, 292] as const;
/** Where he stands to letter one of them, on the far side of it from the donkey. */
const PAINTER = [744, 324] as const;
/** Lines he says from down there. */
const ABED: readonly LineKey[] = ['nt.bed.fits', 'nt.bed.seen', 'nt.bed.shout', 'nt.bed.tell', 'nt.bed.asleep'];
/** Whether he is lying in it, for whoever puts his words over his head. */
export const abed = (line: LineKey | null): boolean => !!line && ABED.includes(line);

function donkey(c: Ctx, f: Frame, says: boolean, clock: number): void {
  const line = f.line?.key;
  const age = f.still ? 9 : (f.line?.age ?? 0);
  const [x, y] = BEHIND;
  const t = f.still ? 0 : f.clock;
  if (line === 'nt.lead.wink') {
    // On all its own again, and very pleased with it.
    const shut = f.still || (age > 0.5 && age < 1.5) || (age > 2.1 && age < 2.5);
    drawDonkey(c, x + 8, y, false, shut ? WINKS : 0);
    return;
  }
  if (line === 'nt.lead.none') {
    // By turns, which is where the trouble is.
    const low = !f.still && Math.floor(age / 0.9) % 2 === 1;
    drawUpright(c, x + 34, 312, { near: [6, 0], far: [-6, 0], lean: low ? 10 : 1, hold: low ? [-12, -14] : [-13, -26], lead: low ? [-16, -12] : [-16, -30] }, false, t);
    return;
  }
  if (line === 'nt.bed.looks') {
    // At the hollow. At him.
    const down = !f.still && age < 1.5;
    drawUpright(c, x, y, { ...BAR, lean: down ? 7 : 0 }, false, t);
    return;
  }
  const asleep = line === 'nt.bed.asleep' || line === 'open.gull';
  drawUpright(c, x, y, { ...BAR, lean: abed(line ?? null) ? 6 : f.story.talk === 'lid' ? 4 : 1, shut: asleep && age > 1.6 }, says, clock);
}
/** A moment on the donkey's own clock at which it is winking. */
const WINKS = 1.4;

function cow(c: Ctx, f: Frame, says: boolean, clock: number): void {
  const line = f.line?.key;
  const age = f.still ? 9 : (f.line?.age ?? 0);
  const { guarded } = f.story.flags;
  const [bed, from] = [1112, 1274];
  if (line === 'nt.cow.thinks') {
    const back = age > 0.7 && age < 2;
    const k = clamp((age - 2.5) / 2.6);
    if (f.still || k <= 0) return drawCowUp(c, from, 304, false, clock, 2, back);
    if (k < 1) return drawCowWalking(c, from + (bed + 8 - from) * k, 304 + 6 * k, Math.floor(age * 6) % 4, -1);
    return drawCowUp(c, bed, 310, false, clock);
  }
  if (!guarded) return drawCowUp(c, from, 304, says, clock);
  if (f.cued?.name === 'moo' && !f.still) return drawCowUp(c, bed, 310, true, f.clock);
  if (line === 'nt.cow.down' && age < 4) {
    // Front, back, no, front again, and there.
    return drawCowUp(c, bed, 310, false, clock, ([2, 1, 0, 1, 1, 0] as const)[Math.min(5, Math.floor(age / 0.62))]);
  }
  drawCow(c, bed, 310, says, clock);
}

/** The gull, wherever it has business. */
function gull(c: Ctx, f: Frame, says: boolean, clock: number): void {
  const line = f.line?.key;
  if (line === 'nt.tin.gone') return drawGullFull(c, 895, 214, 0);
  if (line === 'nt.tin.corner') {
    drawGull(c, 1192, 316, false, clock);
    // One corner, between its finger and its thumb.
    poly(c, '#5a1f30', 1168, 318, 1164, 290, 1122, 312);
    poly(c, '#a92f42', 1166, 316, 1163, 293, 1128, 312);
    poly(c, '#fbf0d6', 1163, 293, 1150, 300, 1154, 314, 1161, 316);
    return;
  }
  drawGull(c, 895, 214, says, clock);
}

/** The crab: on his own with both arms out, or a host. */
function crab(c: Ctx, f: Frame, t: number): void {
  const line = f.line?.key;
  const age = f.still ? 9 : (f.line?.age ?? 0);
  // Sideways, and no farther than it takes to be asked again.
  const aside = line === 'nt.talk.crab2' && !f.still ? Math.round(Math.sin(Math.min(1, age / 2.4) * Math.PI) * 17) * 2 : 0;
  // He holds everything still to look at it.
  const looks = line === 'nt.crab.thistle' || line === 'nt.praise.crab2' || line === 'nt.crab.no' || line === 'nt.crab.tries' || line === 'nt.count.four';
  drawCrab(c, 256 + aside, 326, looks ? 0.4 : aside ? t * 3 : t, f.story.flags.bottled || line === 'nt.crab.has' || line === 'nt.crab.hold' || line === 'nt.crab.thistle' || line === 'nt.crab.love' ? 'bottle' : null);
  if (line === 'nt.count.four' && age > 0.5) {
    // Up against the moon, with the light coming through the holes.
    picture(c, ['.oOo.', 'O.o.O', 'oOOOo', 'O.o.o', '.ooo.'], { o: '#c08a3c', O: '#f4cc72' }, 284, 272 - (f.still ? 6 : Math.min(3, Math.floor((age - 0.5) * 5))) * 2);
  }
  if (line === 'nt.crab.thistle' && age > 1.2) {
    const up = f.still ? 0 : Math.min(8, Math.floor((age - 1.2) * 5)) * 2;
    picture(c, ['.kk.kk.', 'krrkrRk', 'krrrrRk', '.krrRk.', '..kRk..', '...k...'], { k: '#4a1230', r: '#f27a8c', R: '#c74a68' }, 250, 268 - up);
  }
}

const WALKING_THERE = 1.7;
/** Him: where, and what he is doing there. */
function fernando(c: Ctx, f: Frame, says: Says, still: boolean): void {
  const { x, y, face, stride, walking } = f.paco;
  const line = f.line?.key ?? null;
  const age = still ? 9 : (f.line?.age ?? 0);
  const talks = says('fernando');
  const clock = still && !talks ? 0 : f.clock;
  const put = ([s, mouth = talks]: Pose, at = x, foot = y, way = face) => {
    oval(c, 'rgba(12,16,50,0.34)', at, foot, 24, 4);
    drawFernando(c, at, foot, { ...s, face: way }, mouth, clock);
  };
  if (walking) return put([walks[Math.floor(stride / (Math.PI / 2)) % 4]]);
  // For the sea.
  const cued = f.cued?.name;
  if (line === 'nt.sea.kiss') return put([age < 1.1 ? KISSED : age < 1.5 ? WINDS : THROWS], x, y, 1);
  if (cued === 'drop' && !still) return put([f.cued!.age < 0.2 ? WINDS : THROWS], x, y, 1);
  if (line === 'nt.sea.back3') return put([THROWS], x, y, 1);
  if (line?.startsWith('nt.sea.')) return put([line.startsWith('nt.sea.back') ? { ...LISTENS, nod: [1, 2, -0.24] } : poseFor(line, age) ?? OPEN], x, y, 1);
  // For the crab.
  if (line === 'nt.praise.crab' && age > 1) return put([KISSES, false], 300, 326, -1);
  if (line === 'nt.crab.has') return put([{ ...KNEELS, gentle: true }], x, y, -1);
  // Sorry on this side, and it's fine on the other.
  if (line === 'nt.use.wreck') {
    const far = age > WALKING_THERE + 1.4;
    if (age > WALKING_THERE && !far) return put([walks[Math.floor(age * 7) % 4]], 206 - ((age - WALKING_THERE) / 1.4) * 184, 318, -1);
    return put([WRITES[still ? 0 : Math.floor(age * 5) % 2]], far ? 22 : x, far ? 312 : y, far ? 1 : -1);
  }
  if (line === 'nt.use.trumpet') return put([age < 0.3 ? him({ ...BLOWS, bend: 0 }) : BLOWS], x, y, 1);
  if (line === 'nt.use.trumpet2') return put([{ ...WIDE, holds: ['far', 'trumpet'] }], x, y, 1);
  // For the lid.
  if (line?.startsWith('nt.lid.') && line !== 'nt.lid.what') return put([PAINTS[still || age > 0.5 ? 0 : Math.floor(age * 8) % 2]], ...PAINTER, -1);
  if (line === 'nt.paint.rules') return put([age < 1.6 ? PAINTS[0] : SHRUGS]);
  // For whoever leads.
  if (line === 'nt.lead.none') return put([still || Math.floor(age / 0.9) % 2 === 0 ? BOWS : HALF], 622, 322, 1);
  // For the bed.
  if (line === 'nt.bed.looks') return put([age < 1.7 ? LISTENS : him({ ...HEART, gentle: true })], x, y, 1);
  if (line === 'nt.bed.size') return put([age < 0.8 ? SHOWS : him({ ...KNEELS, open: undefined, farArm: [[4, 6], [9, 11]] })], x, y, 1);
  if (line && talks) {
    const pose = poseFor(line, age);
    // Whatever else he says, he says it with one hand or the other.
    return put([pose ?? [OPEN, SHOWS, HEART, OPEN, SHRUGS][line.length % 5]]);
  }
  put([line ? LISTENS : f.story.items.includes('message') && !f.story.talk ? STANDS : f.story.talk ? FOLDS : STANDS]);
}

/** He comes down into it: sits, lies back, and stays. */
function rests(c: Ctx, f: Frame, says: Says): void {
  const line = f.line?.key;
  const age = f.still ? 9 : (f.line?.age ?? 0);
  const [x, y] = HOLLOW;
  if (line === 'nt.bed.fits' && age < 0.5) return drawFernando(c, x - 6, y + 2, { ...him(KNEELS), hip: age < 0.25 ? -9 : -5, face: 1, gentle: true }, false, 0);
  const gone = line === 'nt.bed.asleep' || line === 'open.gull' || line === 'gull.says' || (line === 'nt.bed.tell' && age > 3.4);
  drawResting(c, x, y, gone ? 'asleep' : 'looks', says('fernando') && !gone, f.still ? 0 : f.clock);
  if (gone && line !== 'nt.bed.tell') tuckedIn(c, x, y, f.still ? 1 : soft((age - 0.4) / 2.2));
}

/** Whether they have got as far as his being in it: the gull has the last word, and he does not hear it. */
const inBed = (f: Frame): boolean => {
  const line = f.line?.key ?? null;
  if (abed(line)) return (bedded = true);
  if (line && (line.startsWith('nt.') || !f.story.flags.blanket)) bedded = false;
  return bedded && !!f.story.flags.blanket;
};
let bedded = false;

/** Whatever goes on somewhere else than where he is standing, as somewhere for the picture to be, or null for wherever he is. */
export function nightLook(s: Story, line: LineKey | null, age: number, x: number): number | null {
  if (s.talk === 'lead') return dancedTo() ?? BEHIND[0];
  if (s.talk === 'lid') return PAINTER[0] - 50;
  // From “who's left?” there is one thing to look at.
  if (bedtime(s) && line !== 'open.gull') return HOLLOW[0];
  if (!line) return null;
  if (/^nt\.bed\./.test(line)) return HOLLOW[0];
  if (line === 'open.gull' && s.flags.blanket) return 720;
  if (/^nt\.sky\./.test(line)) {
    // The moon and him, if there is any way of having both.
    const both = Math.min(700, Math.max(430, x));
    return MOONLIT.test(line) || Math.abs(both - x) < 260 ? both : null;
  }
  if (/^nt\.lid\./.test(line)) return PAINTER[0] - 50;
  if (/^nt\.crab\.|^nt\.praise\.crab|^nt\.talk\.crab/.test(line)) return 290;
  if (line.startsWith('nt.sea.')) return line === 'nt.sea.kiss' && age > 1.5 ? 440 : 350;
  switch (line) {
    case 'nt.cow.thinks': return age < 2.5 ? 1210 : 1150;
    case 'nt.cow.down': return 1110;
    case 'nt.tin.gone': return 940;
    case 'nt.tin.corner': return 1110;
    case 'nt.use.wreck': return 150;
    case 'nt.use.trumpet': return 1060;
    case 'nt.window': case 'nt.use.hollow': return 1000;
    case 'nt.use.hill': return 1220;
    default: return null;
  }
}

/** What the moon does has to be seen, so whatever is said of it hangs below her. */
const MOONLIT = /^nt\.sky\.(nearer|blush|fog)$/;
/** So does what is told of the dance, which passes under her from one side to the other. */
export const underMoon = (line: LineKey | null): boolean => !!line && (MOONLIT.test(line) || line === 'nt.lead.led');

/** Where his words go when there is a donkey over him, or when he is lying down; null for over his head. */
export function nightWords(s: Story, paco: { x: number }, line: LineKey | null): { x: number; y: number; from?: number; to?: number } | null {
  if (abed(line)) return { x: HOLLOW[0], y: 290 };
  if (s.talk === 'lead') return { x: dancedTo() ?? BEHIND[0], y: 124 };
  if (s.talk === 'lid' || line?.startsWith('nt.lid.')) return { x: PAINTER[0], y: 232, from: 704 };
  return Math.abs(paco.x - 550) < 50 ? { x: paco.x, y: 230, to: 598 } : null;
}

/** Everybody and everything on it, in the order they stand. */
export function drawLastBeach(ctx: Ctx, f: Frame, t: number, says: Says, notYet: string): void {
  const { flags } = f.story;
  const line = f.line?.key ?? null;
  const age = f.still ? 9 : (f.line?.age ?? 0);
  const cam = f.camera;
  const at = (who: Speaker) => (f.still && !says(who) ? 0 : f.clock);
  const wash = (x: number, y: number, draw: (c: Ctx) => void) => lit(ctx, cam, x, y, draw);
  const sleeps = inBed(f);

  // The sky and the sea.
  const { face, cloud, fog } = moonOf(line, age, !!flags.blanket, !!f.story.count['nt.sky']);
  const thick = f.cued?.name === 'moon' ? 1 : fog;
  drawMoon(ctx, face);
  if (cloud > 0) puff(ctx, cloud < 1 ? 560 + Math.round(((1 - cloud) * 150) / 2) * 2 : 560, 56);
  if (line === 'nt.lead.none') puff(ctx, 760 - Math.min(400, age * 90), 60);
  sweep(ctx, t, thick > 0.5);
  moonroad(ctx, t, (1 - cloud) * (face.r / 26));
  lapping(ctx, t, cam);
  if (line === 'nt.sea.kiss' && !f.still) {
    if (age > 1.55 && age < 3.3) flying(ctx, f.paco.x + 26, f.paco.y - 60, (age - 1.55) / 1.75);
    plop(ctx, (age - 3.25) / 0.9);
  }
  if (f.cued?.name === 'drop' && !f.still && flags.thrown && f.cued.age > 0.2) flying(ctx, f.paco.x + 26, f.paco.y - 60, clamp((f.cued.age - 0.2) / 0.7));
  if (line === 'nt.use.trumpet' && !f.still) windows(ctx, age);
  else if (!sleeps) lights(ctx, line === 'nt.window' && age < 1.2 ? awake(f.story) + 1 : awake(f.story));
  const waved = line === 'nt.use.hill';
  upTheHill(ctx, sleeps && age > 2 ? 'out' : waved && age > 1.8 && age < 2.9 ? 'out' : waved && age < 1.8 ? 'waves' : 'lit', t);
  fogBehind(ctx, thick);

  // What he has put out, from the far end to the near one.
  const round = danced(f);
  const pair = round !== null ? roundAt(round) : null;
  const going = pair !== null && round! < 1;
  if (flags.waltzed || pair) trodden(ctx, flags.waltzed || round === 1 ? Infinity : pair!.to);
  const back = line?.startsWith('nt.sea.back') ? Number(line.slice(-1)) : 0;
  if (back) tongue(ctx, LANDS[0], LANDS[1] + 4, f.still ? 0.3 : back === 3 ? (age < 0.9 ? soft(age / 0.35) : 1 - soft((age - 0.9) / 1.6) * 0.7) : age < 1.6 ? soft(age / 1.6) : 1 - soft((age - 1.6) / 2) * 0.7);
  wash(910, 256, posts);
  const horn = line === 'nt.use.trumpet' || line === 'nt.use.trumpet2';
  if (!horn) wash(856, 330, strayTrumpet);
  drawFire(ctx, t, sleeps ? 0.5 : 1);
  if (line !== 'nt.tin.corner') wash(895, 214, c => gull(c, f, says('gull') && !sleeps, at('gull')));
  if (sleeps && says('gull')) wash(895, 214, c => drawGull(c, 895, 214, true, at('gull')));
  wash(964, 296, c => inked(c, 'thistle', 0, 964, 296, [36, 66, 36, 6], b => thistle(b, 0, 0, 0)));
  if (going && pair!.y < 292) {
    wash(pair!.x, pair!.y, c => drawWaltz(c, f, pair!.x, pair!.y, says('fernando')));
    drawFire(ctx, t, 1);
  }
  if (flags.laid) wash(1108, 314, c => drawTowel(c, 1108, 314, !flags.guarded && !!flags.tucked));
  if (line === 'nt.tin.corner') wash(1192, 316, c => gull(c, f, false, at('gull')));
  if (line === 'nt.tin.down') wash(1106, 308, c => drawTin(c, 1106, 308));
  wash(flags.guarded ? 1112 : 1274, 306, c => cow(c, f, says('cow'), at('cow')));
  wash(256, 326, c => crab(c, f, t));

  // Him and the donkey, with a cask on each side of it.
  const stops = pair !== null && !going;
  const treads = line === 'nt.lead.lead';
  if (!pair && !treads && line !== 'nt.lead.none') wash(BEHIND[0], BEHIND[1], c => donkey(c, f, says('donkey'), at('donkey')));
  if (going && pair!.y >= 292 && pair!.y < 306) wash(pair!.x, pair!.y, c => drawWaltz(c, f, pair!.x, pair!.y, says('fernando')));
  wash(598, 303, c => drawCask(c, 598, 303, 0.75, ''));
  wash(698, 303, c => {
    drawCask(c, 698, 303, 0.75, flags.lidded || (f.story.asked.includes('lid.notyet') && line !== 'ask.lid.notyet') ? notYet : ' ', smudgeOf(f.story));
    const rows = line && LIDS[line];
    if (rows) running(c, 698, 303, rows, line.endsWith('2') ? 9 : age);
  });
  if (stops) wash(648, 306, c => drawHome(c, f, says('fernando')));
  if (treads) wash(648, 330, c => trodOn(c, f));
  if (line === 'nt.lead.none') wash(660, 314, c => donkey(c, f, false, t));
  if (going && pair!.y >= 306) wash(pair!.x, pair!.y, c => drawWaltz(c, f, pair!.x, pair!.y, says('fernando')));
  if (sleeps) wash(HOLLOW[0], HOLLOW[1], c => rests(c, f, says));
  else if (!pair && !treads) wash(f.paco.x, f.paco.y, c => fernando(c, f, says, f.still));

  // The bottle, come home.
  if (back) {
    const up = tideAt(LANDS[0]);
    const k = f.still ? 1 : back === 3 ? soft(age / 0.35) : soft(age / 1.6);
    const [bx, by] = [LANDS[0] + (1 - k) * 14, up + (LANDS[1] - up) * k];
    wash(bx, by, c => {
      if (back === 2) picture(c, WEED, WEEDY, bx - 4, by - 2);
      picture(c, OVER[1], GLASS, bx - 10, by - 6);
      if (back === 2) picture(c, WEED.slice(0, 2), WEEDY, bx - 2, by - 8);
    });
  }
  fogBefore(ctx, t, thick, cam);
}

/** Once round, till somebody stands on somebody's foot. */
const TREADS = (60 / 95) * 3;
function trodOn(c: Ctx, f: Frame): void {
  const age = f.still ? 9 : f.line!.age;
  if (age < TREADS) return drawCouple(c, { who: 'donkey', age, stopped: false, open: 0, talking: null, shut: false, boot: false, hat: false, clock: f.clock, awake: true, at: [648, 334] });
  const hop = f.still ? 0 : Math.max(0, 6 - Math.floor((age - TREADS) * 5));
  const up = hop % 2 ? 6 : 0;
  // It has the foot up in both hooves, and he has both hands over his mouth.
  drawUpright(c, 682, 330 - up, { near: [4, 0], far: [-7, 9], lean: 3, hold: [-9, -13], lead: [-12, -13], shut: hop > 0 }, false, f.still ? 0 : f.clock);
  drawFernando(c, 622, 330, him({ bend: -3, near: [4, 0], far: [-6, 0], nearArm: [[-7, 1], [-12, -5]], farArm: [[7, -1], [11, -7]], open: 'both', nod: [-1, 0, 0.14], face: 1 }), false, f.still ? 0 : f.clock);
}

