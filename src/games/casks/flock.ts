/** Sheep, some of which have come by air. */
import { bones, mass, on, round, show, tones } from './beast';
import { figure, rgb, Sheet, type Look, type Moment, type Paint, type Picture } from './figure';
import { slab, under, words, type Ctx } from './brush';
import { facet, type Tones } from './planes';
import { stamp } from './pixels';
import { draw, drawings, rowsOf, type Drawing } from './puppet';

const WOOL = tones('#fffdf2', '#ece3e0', '#cfc3cf', '#a598b4', '#74688c');
const HIDE = tones('#7a7088', '#5b5468', '#4a4358', '#38324a', '#262036');
const FAR = tones('#4a4358', '#403a50', '#38324a', '#2c263c', '#201a2e');

export type Fleece = 'stands' | 'looksUp' | 'lies' | 'spread';

/* A a B  his face, light to dark    W w v  what he has on top    E K  an eye    n  his nose    m  his mouth */
const FACE = rowsOf(`
  ...WWWW.....
  ..WWWWWw....
  AAWwWWwvA...
  .AAAAAEEEa..
  ..BaAAEEKa..
  ...aAAEEEAa.
  ...BaaAAAAan
  ...BBaaaaaaa
  ....BBmmmmB.
  .....BBBBB..`);
const PAINT: Readonly<Record<string, Paint>> = { A: HIDE[0], a: HIDE[1], B: HIDE[3], W: WOOL[0], w: WOOL[1], v: WOOL[2], E: rgb('#fffdf6'), K: rgb('#201a2e'), n: HIDE[4], m: HIDE[4], M: rgb('#c9565c') };
type Eye = 'open' | 'shut' | 'up' | 'wide';
function head(sheet: Sheet, x: number, y: number, eye: Eye, mouth: 0 | 1 | 2): void {
  const rows = [...FACE];
  if (eye === 'shut') [rows[3], rows[4], rows[5]] = ['.AAAAAAAAa..', '..BaAAKKKa..', '...aAAAAAAa.'];
  if (eye === 'up') [rows[3], rows[4]] = ['.AAAAAEEKa..', '..BaAAEEEa..'];
  if (eye === 'wide') [rows[3], rows[4], rows[5]] = ['.AAAEEaEEa..', '..BaEKaEKa..', '...aEEaEEAa.'];
  if (mouth) rows.splice(9, 0, ...Array.from({ length: mouth }, () => '....BMMMMMB.'));
  draw(sheet, PAINT, rows, x, y);
}

/**
 * The wool, `y` lower than usual: an outline with corners, a light side and an
 * underside, and on that the locks it is made of.
 */
function wool(sheet: Sheet, y: number): void {
  const p = (...pts: number[]) => pts.map((v, i) => (i % 2 ? v + y : v));
  mass(sheet, WOOL[1], p(-13, -6, -15, -9, -13, -12, -14, -15, -10, -17, -8, -20, -4, -19, -1, -21, 3, -19, 7, -20, 10, -17, 12, -13, 11, -9, 12, -6, 8, -4, 6, -2, 3, -4, 0, -2, -3, -4, -6, -2, -9, -4),
    [WOOL[0], ...p(-15, -9, -13, -12, -15, -15, -10, -18, -8, -21, -4, -20, -1, -22, 3, -20, 7, -21, 10, -18, 6, -17, 2, -15, -3, -16, -7, -13, -11, -12)],
    [WOOL[2], ...p(-13, -5, -9, -8, -4, -7, 1, -9, 6, -9, 9, -13, 13, -14, 13, -4, 6, -1, -9, -1)],
    [WOOL[3], ...p(-11, -3, -6, -5, -1, -5, 4, -6, 9, -8, 13, -9, 13, -4, 6, -1, -9, -1)]);
  // Laid like slates, from the bottom up: each lock has a light top and its own edge underneath.
  for (const [x, at, c] of [[-9, -5, 2], [-2, -5, 2], [5, -6, 2], [-13, -9, 1], [-6, -9, 1], [1, -9, 1], [7, -11, 2], [-10, -14, 0], [-3, -14, 0], [4, -15, 1]] as const) {
    facet(on(sheet), WOOL[c + 1], ...p(x, at - 2, x + 7, at - 2, x + 7, at + 1, x + 5, at + 3, x + 2, at + 3, x, at + 1));
    facet(on(sheet), WOOL[c], ...p(x, at - 2, x + 2, at - 4, x + 5, at - 4, x + 7, at - 2, x + 6, at, x + 4, at + 1, x + 1, at + 1, x, at));
  }
}
/** A thin leg with a knee or a hock in it, and a hoof one could lose. */
function shin(sheet: Sheet, c: Tones, x: number, hind: boolean, out: number, up = 0, y = 0): void {
  bones(sheet, c, [[x, y - 7, 4], [x + out * 0.4 + (hind ? -1 : 0.6), y - 4 - up * 0.5, 2.6], [x + out, y - 1 - up, 2]]);
  sheet.box(Math.round(x + out) - 1, Math.round(y - up), 3, 1, HIDE[4]);
}

/** One of them, from the side: a cloud with a face at one end. */
export function sheep(m: Moment, how: Fleece): Picture {
  const sheet = new Sheet(m.face, 48, 44);
  const low = how === 'lies' ? 3 : 0;
  const turn = m.phase === null ? null : (m.phase / 8) * Math.PI;
  const leg = (c: Tones, x: number, hind: boolean, k: number) => {
    const out = how === 'spread' ? Math.sign(x) * 3 : turn === null ? 0 : Math.sin(turn + k) * 3;
    shin(sheet, c, x, hind, out, turn === null ? 0 : Math.max(0, Math.cos(turn + k)) * 2);
  };
  if (!low) {
    leg(FAR, -5, true, Math.PI);
    leg(FAR, 7, false, 0);
  }
  const top = -m.breath;
  wool(sheet, low + top);
  if (low) {
    // Both knees under it, and the ends of what is on them.
    for (const x of [-7, 5]) mass(sheet, HIDE[1], [x, 0, x + 1, -2, x + 6, -2, x + 6, 1, x, 1], [HIDE[0], x, -2, x + 6, -2, x + 6, -1, x, -1]);
  } else {
    leg(HIDE, -8, true, 0);
    leg(HIDE, 4, false, Math.PI);
  }
  head(sheet, 6, -20 + low + top + (how === 'looksUp' ? -2 : low ? 1 : 0), low || m.blink ? 'shut' : how === 'looksUp' ? 'up' : 'open', m.mouth);
  return sheet.finish();
}

/** Head over heels, `turn` of the way round, with nothing to hold on to. */
export function drawSheep(ctx: Ctx, x: number, y: number, turn: number): void {
  const [step, kick] = [round(turn, Math.PI * 2, 16), round(turn, 1.2, 2)];
  show(ctx, x, y, `sheep${step},${kick}`, () => {
    const flat = new Sheet(1, 60, 60);
    for (const [dx, s, c] of [[-4, 1, FAR], [7, 1, FAR], [-8, -1, HIDE], [4, -1, HIDE]] as const) shin(flat, c, dx, dx < 0, s * (kick ? 4 : 1), 0, 3);
    wool(flat, 1);
    head(flat, 6, -20, 'wide', 2);
    // Turned before it is inked, so that the line round it is whole whichever way up it is.
    const [cos, sin] = [Math.cos((step * Math.PI) / 8), Math.sin((step * Math.PI) / 8)];
    const sheet = new Sheet(1, 44, 76);
    for (let j = -20; j < 20; j++) {
      for (let i = -20; i < 20; i++) {
        const [u, v] = [Math.round(cos * (i + 0.5) + sin * (j + 0.5) - 0.5), Math.round(cos * (j + 0.5) - sin * (i + 0.5) - 0.5) - 10];
        const c = v < 7 && Math.abs(u) < 21 ? flat.color[(53 + v) * 60 + 30 + u] : null;
        if (c) sheet.dot(i, j - 22, c);
      }
    }
    const made = sheet.finish();
    return { ...made, oy: made.oy - 22 };
  });
}

export const SHEEP: readonly Drawing[] = drawings(PAINT, FACE);
const looksLike = (how: Fleece): Look => ({ own: (m: Moment) => sheep(m, how), tall: 0.6, wide: 1.4 });
export const FLEECE: Record<Fleece, Look> = { stands: looksLike('stands'), looksUp: looksLike('looksUp'), lies: looksLike('lies'), spread: looksLike('spread') };

/** One of them with a number, and no idea what it is out of. */
export function judge(ctx: Ctx, x: number, y: number, mark: string | null, face: 1 | -1, clock: number, talking = false): void {
  if (mark !== null) {
    const cx = x + face * 24;
    slab(ctx, '#4a3238', cx - 1, y - 50, 4, 30);
    // A ten wants a wider card, and they have only the one.
    const half = mark.length > 1 ? 18 : 10;
    slab(ctx, '#2a2036', cx - half - 2, y - 70, half * 2 + 4, 26);
    slab(ctx, '#fffaea', cx - half, y - 68, half * 2, 22);
    slab(ctx, '#d8c8c4', cx - half, y - 48, half * 2, 2);
    words(ctx, mark, cx, y - 50, 12, '#b23f3c');
  }
  const p = figure(mark === null ? FLEECE.looksUp : FLEECE.stands, { face, clock, talking });
  under(ctx, x, y, 22);
  stamp(ctx, p.canvas, x, y, p.ox, p.oy);
}
