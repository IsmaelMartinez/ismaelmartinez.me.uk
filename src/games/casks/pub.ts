/** The Drookit Donkey with everybody in it: the bout at the bar and what the room makes of it, and how far the bill has got. */
import { hash01 } from '../engine';
import { glow, oval, poly, slab, stroke, words, type Ctx } from './brush';
import { dolors, quim, stool, type Bout } from './crew';
import { barAfter, beatOf, DANCE, drawAlone, drawApron, drawCouple, HOLDING } from './dance';
import { bottled, chambers, dominoes, granny, type Winnings } from './elders';
import { armsOf } from './acting';
import type { Look, Moment } from './figure';
import { GERALD } from './gerald';
import { bar, crumbs, drier, empties, fire, floorLight, framed, glare, glass, limelight, loaf, once, outlook, plates, pubRoom, sill, slate, TABLE_FOUR, washed } from './inside';
import { drawHer, drawKiss, gloved, kissing, lemon } from './kiss';
import type { LineKey } from './lines/en';
import { CAST, drawDonkey, drawPaco, passer, person, strideOf } from './people';
import { wideOf } from './letters';
import { stamp } from './pixels';
import type { Frame } from './render';
import { LIGHT } from './scene';
import type { Speaker, Weather } from './story';
import { signed } from './signs';
import { picture } from './tones';
import { turnedTo } from './gaze';
import { drawHalo, drawPlumbing, plumbing } from './later';

/** The bill comes down the front of the bar for so long and goes along the floor after that, as far as the door. */
const DROP = 78;
const EDGE = 704;
const DOOR = 94;
const WHOLE = DROP + EDGE - DOOR;
const along = (x: number) => DROP + EDGE - x;
/** How far it has come by the end of each line of it. What is not here waits where it was. */
const PAID_OUT: Partial<Record<LineKey, number>> = {
  'bill.water': 48, 'bill.polite': along(686), 'bill.taste': along(648), 'bill.compare': along(608), 'bill.same': along(574), 'bill.donkey': along(446), 'bill.bacon': along(428),
  'bill.all': along(232), 'bill.speech': along(160), 'bill.paid': WHOLE
};
/** Once there is a pound in a frame there is no need of it, nor once he is going: it goes back the way it came, and waits on the bar. */
const putAway = (s: Frame['story']): boolean => !!s.flags.paid || s.items.includes('table');
/** And the one line she takes it down again for. */
const READS: LineKey = 'stir.table.dolors';
/** What the picture looks at while it goes: a little ahead of the roll. */
export function rollAt(line: LineKey | null): number | null {
  const far = line && PAID_OUT[line];
  return far && far > along(500) ? EDGE + DROP - far + 60 : null;
}

const GOOD = /^(dol\.(hit|what|beaten)|duel\.self|quim\.ready)/;
const BAD = /^(dol\.(miss|pay|lost)|duel\.(bad|pay))/;

/** Granny, keeping them in three with the double two: down, out and up. */
const CONDUCTOR: readonly Look[] = ([[13, 5], [18, -1], [13, -8]] as const).map(at => ({ own: (m: Moment) => granny(m, at), tall: CAST.granny.tall, wide: CAST.granny.wide }));

/** The same with the button: having a look at it, about to, and there. */
const FINDS: readonly Look[] = ([[13, -1], [9, -13], [16, 9]] as const).map(at => ({ own: (m: Moment) => granny(m, at, true), tall: CAST.granny.tall, wide: CAST.granny.wide }));
/** What she says while everybody at the table is still where he was. */
const WON = /^gran\.(double|legal|oil|thanks)$/;
/** When it comes down, and when the woman and the man have parted with what they had. */
const [SLAM, GOLD, BOAT] = [0.35, 1.5, 2.5];

/** The two there are to beat, as they are in a bout. */
const FIGHTS: Record<'quim' | 'dolors', Record<Bout, Look>> = {
  quim: { strikes: { own: m => quim(m, 'strikes'), tall: CAST.quim.tall, wide: CAST.quim.wide }, reels: { own: m => quim(m, 'reels'), tall: CAST.quim.tall, wide: CAST.quim.wide } },
  dolors: { strikes: { own: m => dolors(m, 'strikes'), tall: CAST.dolors.tall, wide: CAST.dolors.wide }, reels: { own: m => dolors(m, 'reels'), tall: CAST.dolors.tall, wide: CAST.dolors.wide } }
};
/** How either of them is taking it: an excuse is thrown, and waits there to be answered. */
function boutOf(f: Frame, who: 'quim' | 'dolors', line: LineKey | null): Bout | null {
  if (who === 'dolors' ? /^dol\.(hit\d|what)$/.test(line ?? '') : line === 'duel.self') return 'reels';
  const { talk, duel } = f.story;
  // For the last one she leans over the bar instead.
  if (talk !== who || duel.excuse === 'final') return null;
  if (f.speaking === who) return /^(d?ex|an|duel\.of)/.test(line ?? '') ? 'strikes' : null;
  return duel.excuse && (line === null || line.startsWith('an.')) ? 'strikes' : null;
}

/** What the lawyer asks: more every time, until he does not know him. */
const FEES = [40, 40, 45, 50, 100];
function feeOf(f: Frame, line: LineKey | null): number {
  const asks: Partial<Record<LineKey, number>> = { 'law.fee2': 45, 'law.fee3': 50, 'law.fee4': 100, 'law.fee5': 40, 'moan.lawyerBack': 80 };
  const n = f.story.count.lawyer ?? 0;
  return (line && asks[line]) || (n < 5 ? FEES[n] : [40, 45, 50, 100][(n - 1) % 4]);
}

/** The room when nobody is to look at anything but the two of them. */
function dim(ctx: Ctx): void {
  once(ctx, 'dim', 0, 0, 1000, 360, c => {
    for (const r of [0, 22]) {
      for (let y = 0; y < 360; y += 2) {
        const k = 1 - ((y - 258) / (128 + r)) ** 2;
        const half = k > 0 ? Math.round((Math.sqrt(k) * (136 + r)) / 4) * 4 : 0;
        slab(c, 'rgba(26,12,44,0.19)', 0, y, DANCE[0] - half, 2);
        slab(c, 'rgba(26,12,44,0.19)', DANCE[0] + half, y, 1000 - DANCE[0] - half, 2);
      }
    }
  });
  for (const x of [559, 736]) glow(ctx, x, 80, 62, '255,214,130');
}

/** Table four has its light from a ring on a flex. It has been there for seventy-five years, and hums. */
function ring(ctx: Ctx, t: number, still: boolean): void {
  slab(ctx, '#2a1a26', TABLE_FOUR - 1, 24, 2, 34);
  for (const s of [-1, 1]) stroke(ctx, '#2a1a26', 1, TABLE_FOUR, 56, TABLE_FOUR + s * 14, 72);
  glow(ctx, TABLE_FOUR, 76, 46, '255,222,120');
  drawHalo(ctx, TABLE_FOUR, 70, still ? 1 : t, 1);
}
/** Seconds it takes her to come out from behind the bar. */
const LEAVES = 1.25;
/** Seconds that a taken loaf is missed. */
const MISSED = 5;

export function createPub(): (ctx: Ctx, f: Frame, weather: Weather, t: number, says: (who: Speaker) => boolean) => void {
  let clock = 0;
  let out = 0;
  /** Somebody has only just come in. */
  let fresh = true;
  let bumped: number | null = null;
  let chalk: [number, number] = [0, 0];
  let bout = 0;
  let bread = true;
  let splashed = -9;
  let gone = -MISSED;
  /** When the dance began, and how far into it they are to stop. */
  let began: number | null = null;
  let halt: number | null = null;
  let conducts = false;
  let up: number | null = null;
  /** When whoever was sitting in Gerald's lap got up, and whether he has yet to. */
  let left: number | null = null;
  let stays = false;
  /** Which side of the slate was written on last. */
  let last: 0 | 1 | null = null;

  /** He gets up from his lunch, sees what time it is, and goes by himself to the door. */
  function lunch(ctx: Ctx, f: Frame, line: LineKey | null, age: number): void {
    if (line === 'ger.lunch') {
      up = f.clock;
      const looks = age > 1.6 && Math.floor(age / 2.2) % 2 === 1;
      person(ctx, TABLE, 302, GERALD.watch, { face: looks ? -1 : 1, clock: f.clock, talking: true });
      return;
    }
  }
  /** Along the wall, since the shorter way goes through somebody's office. */
  function walksOff(ctx: Ctx, f: Frame, line: LineKey | null): void {
    if (up === null || f.still || line === 'ger.lunch') return;
    const since = f.clock - up;
    const x = TABLE - since * 74;
    if (x < 50) up = null;
    else person(ctx, x, 302 - Math.round(Math.min(1, since / 0.3) * 14) * 2, GERALD.shop, { face: -1, clock: f.clock, stride: (TABLE - x) * 0.13 });
  }

  /** The button comes down, the table jumps, and so does everybody at it. */
  function table(ctx: Ctx, f: Frame, line: LineKey | null, age: number): Winnings | null {
    if (!f.story.flags.dominoes && line !== 'gran.double') return null;
    if (line !== 'gran.double' || f.still) return { jump: false, gold: true, boat: true, rocks: f.still || line ? 0 : swell(f.clock) };
    if (age < SLAM) return null;
    if (age < SLAM + 0.3) for (const [a, b, c, d] of [[308, 250, 304, 242], [324, 250, 326, 240], [336, 256, 344, 248]]) stroke(ctx, '#fff0c4', 2, a, b, c, d);
    return { jump: age < SLAM + 0.16, gold: age > GOLD, boat: age > BOAT };
  }

  /** The man with the moustache goes home without a boat, and Gerald turns out to have been behind him. */
  function loser(ctx: Ctx, f: Frame, line: LineKey | null): void {
    if (line && WON.test(line)) {
      stays = true;
      return;
    }
    if (stays) {
      stays = false;
      left = f.clock;
    }
    if (left === null || f.still) return;
    const x = 240 - (f.clock - left) * 62;
    if (x < 50) left = null;
    else person(ctx, x, 304, passer(9), { face: -1, clock: f.clock, stride: strideOf(passer(9), 240 - x) });
  }

  /** What is written down goes up with the line that earns it, and the story catches up afterwards. */
  function keep(f: Frame, line: LineKey | null): void {
    const { talk, duel } = f.story;
    if (talk === 'dolors' && !line) chalk = [duel.right, duel.wrong];
    if (!line) return;
    if (line.startsWith('dol.hit')) chalk[0] = Number(line.slice(-1));
    else if (line === 'dol.beaten') chalk[0] = 4;
    else if (line === 'dol.lost' || (line === 'dol.pay' && talk !== 'dolors')) chalk[1] = 2;
    else if (BAD.test(line) && talk === 'dolors') chalk[1] = duel.wrong + 1;
    if (GOOD.test(line)) last = 0;
    else if (BAD.test(line)) last = 1;
  }

  function roll(f: Frame, line: LineKey | null, dt: number): void {
    if (f.bill === null) {
      // Once there is a pound in a frame there is no need of it, and it goes back the way it came.
      // She has it out once more, to read him the best word on it.
      const to = f.story.flags.bill && (line === READS || !putAway(f.story)) ? WHOLE : 0;
      if (fresh || f.still) out = to;
      else out = to ? Math.min(to, out + dt * (line === READS ? 420 : 9999)) : Math.max(0, out - dt * 900);
      bumped = null;
      return;
    }
    const to = Math.max(out, f.story.flags.bill ? WHOLE : ((line && PAID_OUT[line]) ?? 22));
    out = f.still ? to : Math.min(to, out + dt * Math.max(110, (to - out) * 2.6));
    if (out === WHOLE) bumped ??= f.clock;
  }

  return (ctx, f, weather, t, says) => {
    const s = f.story;
    const line = f.line?.key ?? null;
    const age = f.line?.age ?? 0;
    const dt = Math.min(0.1, Math.max(0, f.clock - clock));
    fresh ||= f.clock < clock || f.clock - clock > 1;
    clock = f.clock;
    keep(f, line);
    roll(f, line, dt);
    fresh = false;
    if (s.items.includes('bread') && !bread) gone = clock;
    bread = s.items.includes('bread');

    // A dance: taking hold of one another first, and then round and round until she has something to say.
    const holding = s.dance && !f.still && f.cued?.name === 'dance' ? f.cued.age : null;
    if (!s.dance) {
      began = halt = null;
      conducts = false;
    } else if (holding === null) began ??= clock;
    if (line === 'waltz.mine') conducts = true;
    let danced = began === null || f.still ? 0 : clock - began;
    if (s.dance && line === 'waltz.alone') halt ??= barAfter(danced);
    else if (halt !== null && line === 'waltz.sorry') {
      began = clock - Math.min(danced, halt);
      halt = null;
      danced = clock - began;
    }
    const stopped = f.still || (halt !== null && danced >= halt);
    if (halt !== null) danced = Math.min(danced, halt);
    const beat = beatOf(danced);
    // He makes room for them.
    const aside = s.dance !== 'dolors' ? 0 : holding === null ? 44 : Math.round(Math.min(1, holding / 1.1) * 22) * 2;
    const claps = s.dance === 'donkey' && holding === null && !stopped && beat === 0;
    const own = (who: Speaker): number => (f.still && f.speaking !== who ? 0 : f.clock);
    const duel = s.talk === 'quim' || s.talk === 'dolors';
    bout = duel ? bout + dt : 0;
    const good = !!line && GOOD.test(line);
    const bad = !!line && BAD.test(line);
    const slated = s.talk === 'dolors' || line === 'dol.beaten' || line === 'dol.lost' || line === 'dol.pay';
    const hush = slated && chalk[0] >= 3;
    // Everybody has something better to look at for a moment.
    const kiss = kissing(line);
    const sour = lemon(line, age, f.still);
    const watching = duel || good || bad || (kiss && sour);
    /** The way somebody looks: at the bar for a good answer, and anywhere else for a bad one. */
    const turn = (x: number, usual: 1 | -1): 1 | -1 => (s.dance ? (x < DANCE[0] ? 1 : -1) : !watching ? usual : x < 600 === !bad ? 1 : -1);
    // The roll, while it is on its way.
    const end = EDGE + DROP - out;
    const going = f.bill !== null && !s.flags.bill && out > DROP && bumped === null;
    const hop = (x: number) => (going && Math.abs(end - x) < 34 ? 10 : 0);

    // She has given it back, and the corner is as dark as it is.
    const unlit = !!s.flags.halo || s.items.includes('halo');
    if (unlit) once(ctx, 'unlit', 0, 0, 1000, 360, c => pubRoom(c, false));
    // Rain on the window, or whatever he has asked for.
    outlook(ctx, weather, LIGHT[weather].sky, t);
    sill(ctx);
    glare(ctx, f.paco.x, !!s.flags.paid);
    if (s.flags.paid) framed(ctx, t);
    fire(ctx, t);
    floorLight(ctx, t, { sun: 'rgba(255,226,150,0.3)', wind: 'rgba(230,226,200,0.17)', rain: null, fog: 'rgba(214,226,230,0.12)' }[weather]);
    const slammed = line === 'gran.double' && (f.still || age > SLAM + 0.1);
    walksOff(ctx, f, line);
    // Regulars along the wall, who have not gone home since the speech.
    for (const [x, i] of [[222, 2], [346, 5], [540, 8], [556, 3]] as const) {
      person(ctx, x, 288 - hop(x), passer(i), { face: s.dance || watching ? turn(x, 1) : turnedTo(f, 'crowd', x, x < 400 ? 1 : -1), clock: hush || kiss ? 0 : own('crowd'), arms: good || hop(x) || (x < 400 && slammed) ? 'up' : 'hold', talking: says('crowd') });
    }
    // Table four.
    if (!unlit) ring(ctx, t, f.still);
    // Under it, on purpose, within reach of his clients.
    const caller = f.paco.x < 160 && !f.paco.walking;
    chambers(ctx, 178, 298, feeOf(f, line), c => person(c, caller ? 184 : 172, 296, CAST.lawyer, { face: caller ? -1 : 1, clock: own('lawyer'), talking: says('lawyer'), sitting: true, arms: 'hold' }));
    const kept = !!s.flags.dominoes && !s.flags.gerald && !(line && WON.test(line));
    const him = (job: 'soup' | 'wave') => person(ctx, 258, 268, GERALD[job], { face: 1, clock: own('gerald'), sitting: true });
    if (kept) him('soup');
    else if (!s.flags.gerald) person(ctx, 260, 268, passer(9), { face: turn(260, 1), clock: t, sitting: true, arms: good || claps || (slammed && age < BOAT && !f.still) ? 'up' : undefined });
    person(ctx, 336, 268, passer(6), { face: turn(336, -1), clock: t, sitting: true, arms: good || claps || (slammed && age < GOLD && !f.still) ? 'up' : undefined });
    // First she has a look at it, and then the whole pub does.
    const finds = line === 'gran.holes' ? 0 : line === 'gran.double' && !f.still ? (age < SLAM * 0.6 ? 1 : age < SLAM + 0.3 ? 2 : null) : null;
    person(ctx, 296, 266, conducts ? CONDUCTOR[stopped ? 0 : beat] : finds !== null ? FINDS[finds] : CAST.granny, { face: turn(296, 1), clock: own('granny'), talking: says('granny'), sitting: true, arms: good || line === 'gran.double' ? 'up' : 'hold' });
    if (kept && line === 'gran.gerald') him('wave');
    dominoes(ctx, TABLE_FOUR, 298, table(ctx, f, line, age));
    if (unlit) bottled(ctx, TABLE_FOUR - 24, 264, t);
    if (kept || line === 'ger.lunch') soup(ctx, 270, 262, t);
    lunch(ctx, f, line, age);
    loser(ctx, f, line);
    if ((line === 'bill.all' || line === 'bill.speech') && end < 350) feet(ctx);
    const donkey = line === 'bill.donkey' || line === 'bill.bacon' ? 'away' : good || (kiss && !sour) ? 'up' : bad || sour ? 'down' : 'easy';
    if (s.dance !== 'donkey' || (holding !== null && holding < 0.35)) drawDonkey(ctx, 512 + aside, 298, says('donkey'), own('donkey'), s.dance === 'dolors' ? 'up' : donkey);
    // Behind the bar, the bar, and what is on it.
    const leans = s.dance === 'donkey' || line === 'dex.final' || line === 'dol.no' || s.duel.excuse === 'final';
    // The first apron, off over her head and on again.
    const off = line === 'tell.champion.dance' ? age : line === 'waltz.back' ? 1.3 - age : null;
    const lifts = off !== null && off > 0 && off < 1 && !f.still;
    const hung = s.dance === 'dolors' || (off !== null && (off >= 1 || (f.still && line === 'tell.champion.dance')));
    const away = s.dance === 'dolors';
    const hers = boutOf(f, 'dolors', line);
    if (gloved(line)) drawHer(ctx, line, age, f.still, says('dolors'), f.clock);
    else if (!away) {
      person(ctx, leans ? 722 : 734, leans ? 240 : 236, hers ? FIGHTS.dolors[hers] : CAST.dolors, {
        face: turnedTo(f, 'dolors', 734, -1), clock: own('dolors'), talking: says('dolors'), sitting: true, arms: lifts ? 'up' : leans ? 'fold' : hush ? 'down' : armsOf('dolors', f) ?? 'hold'
      });
    } else if (holding !== null && holding < LEAVES) {
      // Round the end of the bar and by behind Quim.
      const k = holding / LEAVES;
      drawAlone(ctx, 734 - k * 174, 284 + k * 10, 'dolors', holding * 1.7, -1);
    }
    if (lifts) drawApron(ctx, 734, 226 - Math.round((off < 0.7 ? off / 0.7 : 1) * 17) * 2, true);
    bar(ctx);
    if (gone + MISSED > clock) crumbs(ctx);
    else loaf(ctx);
    if (hung) drawApron(ctx, 758, 256, false);
    if (hush) glass(ctx, 694, 230);
    if (slated) slate(ctx, chalk, good || bad ? age : 1, last);
    // The sink, which he has made a difference to.
    const n = s.count.dishes ?? 0;
    washed(ctx, n);
    const water = plumbing(f);
    if (!water && (n >= 6 || line === 'wash.man')) drier(ctx, t);
    if (f.cued?.name === 'plates') splashed = clock - f.cued.age;
    const shaken = f.still ? 0 : Math.sin((clock - splashed) * 7) * 5 * Math.exp((splashed - clock) * 1.1);
    if (water) drawPlumbing(ctx, f, t, shaken, says('plumber'), own('plumber'));
    else plates(ctx, Math.sin(t * 1.3) * 0.7 + shaken);
    empties(ctx, s.count.glasses ?? 0);
    // Quim and his stool are one thing.
    oval(ctx, 'rgba(20,10,20,0.3)', 598, 299, 19, 3);
    const seat = stool();
    stamp(ctx, seat.canvas, 596, 298, seat.ox, seat.oy);
    const his = boutOf(f, 'quim', line);
    person(ctx, 596, 256, his ? FIGHTS.quim[his] : CAST.quim, { face: s.dance ? -1 : duel ? 1 : turnedTo(f, 'quim', 596, 1), clock: hush || kiss ? 0 : own('quim'), talking: says('quim'), sitting: true, arms: good || bad || hush || kiss ? 'up' : armsOf('quim', f) ?? 'hold' });
    if (line === 'tell.regular.one') slipped(ctx, f.still ? 9 : age);
    if (duel) limelight(ctx, bout > 0.18 || f.still);
    if (out > 0) unrolled(ctx, out, bumped === null || f.still || f.bill === null ? 9 : f.clock - bumped, putAway(s));
    else if (s.flags.bill && putAway(s)) rolledUp(ctx);
    drawKiss(ctx, line, age, f.still, f.paco, f.clock);
    if (!s.dance) return;
    if (s.dance === 'dolors') {
      ctx.save();
      ctx.globalAlpha = holding === null ? 1 : Math.min(1, Math.ceil(holding * 2) / 4);
      dim(ctx);
      ctx.restore();
    }
    const { shod, talking, hat = false, casks } = f.paco;
    // Whoever has had his own back has not come to dance in a boot.
    const boot = f.paco.boot && !shod;
    if (holding !== null && !meets(ctx, f, s.dance, holding)) return;
    const open = holding === null ? 0 : 1 - Math.min(1, Math.max(0, (holding - HOLDING[s.dance] + 0.75) / 0.6));
    drawCouple(ctx, { who: s.dance, age: danced, stopped: stopped || holding !== null, open, talking: talking ? 'paco' : says(s.dance) ? s.dance : null, shut: line === 'waltz.sorry', boot, hat, casks, clock: f.still && !talking && !says(s.dance) ? 0 : clock });
  };
}

/** A key, on its way along the bar under a crisp that is too small for it. */
function slipped(ctx: Ctx, age: number): void {
  // Three pushes with one finger, and a look round after each.
  const pushes = Math.min(3, Math.max(0, age - 0.4) / 0.7);
  const k = (Math.floor(pushes) + Math.min(1, (pushes % 1) * 2.5)) / 3;
  picture(ctx, '....yYYy...... ..yYYYYYYy.kkk .YYYYyYYYYkGgGk YYYYYYYYoYGk.gk .oYYYoYYokGGGk ...oooook.kkk.', { y: '#fff0a8', Y: '#f6cf62', o: '#c98a34', k: '#3a2230', G: '#ffe08a', g: '#c99a40' }, 620 + Math.round(k * 9) * 2, 226);
}

/** Where he stands up from. */
const TABLE = 232;

/** His lunch, which she has kept hot since March. */
function soup(ctx: Ctx, x: number, y: number, t: number): void {
  picture(ctx, '.dddddddddd. dbbbbbbbbbbd wdbbobbobbdW wwdddddddddW .wwwwwwwWWW. ..wwwwwWWW.. ...kkkkkk...', { d: '#c9772e', b: '#f0a03f', o: '#ffd98a', w: '#fffaf0', W: '#c9bfcb', k: '#7a5a50' }, x - 12, y - 12);
  for (let i = 0; i < 2; i++) {
    const k = (t * 0.4 + i / 2) % 1;
    if (k < 0.8) slab(ctx, 'rgba(255,244,226,0.5)', x - 6 + i * 8 + Math.round(Math.sin(k * 9 + i)) * 2, y - 16 - k * 16, 2, 4);
  }
}

/** The two of them on their way to one another, until they are near enough to take hold. */
function meets(ctx: Ctx, f: Frame, who: 'donkey' | 'dolors', age: number): boolean {
  const from = HOLDING[who] - 0.9;
  if (age >= from) return true;
  const walks = who === 'dolors' ? age < 1.35 : age < 0.3;
  const k = Math.min(1, age / (who === 'dolors' ? 1.35 : 0.3));
  drawPaco(ctx, f.paco.x - k * 42, f.paco.y, { ...f.paco, walking: walks, face: who === 'dolors' && walks ? -1 : 1 });
  const start = who === 'dolors' ? LEAVES : 0.35;
  if (age < start) return false;
  const q = (age - start) / (from - start);
  if (who === 'dolors') drawAlone(ctx, 560 - q * 58, 294 + q * 36, who, age * 1.7, -1);
  // Up on two legs, with something of a stagger.
  else drawAlone(ctx, 516 - q * 11, 300 + q * 30, who, q < 0.4 ? null : age * 1.6, -1, q < 0.25 ? 4 : 0);
  return false;
}

/** Every so often his boat goes up on a wave, and down again, and there is no wave. */
export const swell = (t: number): -1 | 0 | 1 => ([1, 1, 0, -1, -1, 0, 1, 0] as const)[Math.floor((t % 17) / 0.24)] ?? 0;

/** Table four's shoes, out of the way of its own bill. */
function feet(ctx: Ctx): void {
  for (const [x, trouser, leather] of [[258, '#5a5248', '#7a4a34'], [290, '#4a3a5c', '#33283a'], [328, '#7a4c34', '#d9564a']] as const) {
    for (const dx of [0, 14]) {
      const y = dx ? 280 : 278;
      slab(ctx, '#2a1a26', x + dx - 6, y - 4, 12, 22, 4);
      slab(ctx, trouser, x + dx - 4, y - 4, 8, 6);
      slab(ctx, leather, x + dx - 4, y + 2, 8, 14, 3);
      slab(ctx, '#d8b58c', x + dx - 2, y + 4, 4, 6);
      slab(ctx, '#3a2622', x + dx - 2, y + 12, 4, 2);
    }
  }
}

/** All of it, wound up again and tied with a bit of string, on the end of the bar, in case anybody else should want to win it. */
function rolledUp(ctx: Ctx): void {
  once(ctx, 'rolled', 692, 196, 44, 38, c => {
    oval(c, '#6b4a46', 713, 216, 15, 15);
    oval(c, '#dccba4', 713, 216, 13, 13);
    oval(c, '#fffcf0', 712, 215, 11, 11);
    oval(c, '#c4ab86', 713, 216, 9, 9);
    oval(c, '#f8eed2', 712, 215, 7, 7);
    oval(c, '#c4ab86', 713, 216, 4, 4);
    slab(c, '#6b4a46', 712, 215, 2, 2);
    slab(c, '#c9453d', 712, 202, 3, 28);
    slab(c, '#ff8a72', 712, 202, 1, 28);
    poly(c, '#c9453d', 713, 204, 704, 196, 705, 203, 713, 206, 722, 203, 723, 196);
  });
}

/** The bill: over the edge of the bar, down it and along the floor in waves, with what is left of the roll in front. */
function unrolled(ctx: Ctx, out: number, since: number, stamped = false): void {
  const [ink, dull, paper, lit] = ['#6b4a46', '#dccba4', '#f8eed2', '#fffcf0'];
  const print = (i: number, x: number, y: number, flat: boolean) => {
    // What it was, and what it cost: every ninth line is a sum, and nobody likes the sums.
    const sum = i % 9 === 8;
    const long = sum ? 6 : 2 + Math.floor(hash01(i, 97) * 3) * 2;
    const color = sum ? '#c9453d' : '#7d6a72';
    if (flat) slab(ctx, color, x, y, long, 2);
    else slab(ctx, color, x, y + 6 - long, 2, long);
    if (flat) slab(ctx, '#c9453d', x + 10, y, 2, 2);
    else slab(ctx, '#c9453d', x, y + 8, 2, 2);
  };
  // Down the front of the bar.
  const down = Math.round(Math.min(DROP, out) / 2) * 2;
  slab(ctx, 'rgba(24,10,24,0.34)', 726, 236, 4, Math.max(2, down - 10));
  slab(ctx, ink, 702, 230, 24, down);
  slab(ctx, paper, 704, 230, 20, down);
  slab(ctx, lit, 704, 230, 2, down);
  slab(ctx, dull, 720, 230, 4, down);
  slab(ctx, lit, 704, 230, 20, 4);
  slab(ctx, dull, 704, 234, 20, 2);
  for (let i = 0; i < 14 && 242 + i * 5 < 230 + down; i++) print(i, 708, 238 + i * 5, true);
  const r = 16 - (out / WHOLE) * 7;
  if (out <= DROP) {
    // Not on the floor yet, the roll hangs in front of the bar, seen from the front.
    const y = 230 + down;
    slab(ctx, 'rgba(24,10,24,0.34)', 706, y - r + 4, 28, r * 2, 6);
    slab(ctx, ink, 698, y - r - 2, 32, r * 2 + 4, 6);
    slab(ctx, dull, 700, y - r, 28, r * 2, 5);
    slab(ctx, paper, 700, y - r + 2, 28, r * 1.2, 4);
    slab(ctx, lit, 702, y - r + 4, 24, 4);
    slab(ctx, '#c4ab86', 702, y + 2, 24, 2);
    for (const x of [698, 726]) {
      slab(ctx, '#c4ab86', x, y - r + 2, 4, r * 2 - 4, 2);
      slab(ctx, ink, x, y - 2, 4, 4);
    }
    return;
  }
  // The door is as far as it goes, and it says so.
  const bounce = since < 0.8 ? Math.abs(Math.sin(since * 9)) * 14 * (1 - since / 0.8) : 0;
  const end = Math.round((EDGE + DROP - out + bounce) / 2) * 2;
  if (since < 0.35) for (const [x0, y0, x1, y1] of [[82, 296, 74, 288], [80, 306, 68, 304], [82, 314, 74, 320]]) stroke(ctx, '#fff0c4', 2, x0, y0, x1, y1);
  // Along the floor. Where it has not settled there is shade under it.
  for (let x = end; x < 726; x += 2) {
    const near = Math.min(1, (726 - x) / 40);
    const wave = (q: number) => Math.round((Math.sin(q * 0.052) + Math.sin(q * 0.021 + 1)) * 0.9 * near);
    const y = 304 - wave(x) * 2;
    const slope = wave(x + 4) - wave(x - 4);
    slab(ctx, 'rgba(24,10,24,0.34)', x, 320, 2, 4);
    slab(ctx, ink, x, y - 2, 2, 20);
    slab(ctx, slope > 0 ? dull : slope < 0 ? lit : paper, x, y, 2, 14);
    slab(ctx, lit, x, y, 2, 2);
    slab(ctx, '#c4ab86', x, y + 14, 2, 2);
    const i = (x - 6) / 6;
    if (i % 1 === 0 && x > end + 10 && x < 716) print(i, x, y + 2, false);
  }
  // All the way down, as she says, and not once by the same hand.
  if (stamped) for (let i = 0, x = 664; x > end + 50; i++, x -= 104) {
    const near = Math.min(1, (726 - x) / 40);
    const top = 304 - Math.round((Math.sin(x * 0.052) + Math.sin(x * 0.021 + 1)) * 0.9 * near) * 2;
    const wide = wideOf(signed('paid')) + 4;
    slab(ctx, paper, x - wide - 4, top + 2, wide * 2 + 8, 12);
    words(ctx, signed('paid'), x, top + 13 - (i % 2) * 2, 9, '#c9453d');
  }
  // The roll, thinner the farther it has got.
  const y = 320 - r;
  oval(ctx, 'rgba(24,10,24,0.34)', end, 321, r + 5, 3);
  oval(ctx, ink, end, y, r + 2);
  oval(ctx, dull, end, y, r);
  oval(ctx, lit, end - 1, y - 1, r - 2);
  oval(ctx, '#c4ab86', end, y, r - 4);
  oval(ctx, paper, end - 1, y - 1, r - 6);
  slab(ctx, ink, end - 2, y - 1, 2, 2);
}
