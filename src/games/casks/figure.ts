/**
 * Anybody with two legs, a pixel at a time. The head (`faces.ts`) is a drawing;
 * under it are the pieces everybody is made of (`body.ts`), posed from joints
 * and cut as `folk.ts` says. A pose is made once and kept, and there are enough
 * of them for a walk to be smooth.
 */
import * as body from './body';
import { DUSK, INK, rgb, SUN, towards } from './body';
import type { Mat, Spot } from './body';
import { FACES, HANG, HATS, type Face } from './faces';
import { BREAD, BROLLY, DRUM, GLASS, HORN, PENNANT, TRUNKS, type Cut } from './folk';
import { inkOf } from './pixels';
import { draw, joint, type Drawing } from './puppet';

interface Size {
  /** How much of a grown man there is, as part of the size he is drawn at. */
  tall: number;
  wide?: number;
}

/** Whoever is put together here out of a head, a trunk and what they have on. */
export interface Dressed extends Size {
  top: [string, string];
  legs: [string, string];
  /** A skirt or a kilt. */
  skirt?: [string, string];
  tartan?: string;
  apron?: string;
  /** Hoops round a jersey or a shirt. */
  hoops?: string;
  /** Buttons down a coat. */
  buttons?: string;
  shoes?: string;
  skin?: [string, string];
  hair: string;
  face: Face;
  beard?: string;
  hat?: keyof typeof HATS;
  hatColour?: string;
  band?: string;
  /** How the clothes are cut, and the colours of what goes under and round them. */
  trunk?: keyof typeof TRUNKS;
  under?: string;
  trim?: string;
  belt?: string;
  /** Sleeves of another colour, for a waistcoat, and whether they are rolled up. */
  sleeve?: [string, string];
  rolled?: boolean;
  /** What one arm does when there is nothing for it to do. */
  stance?: 'pocket' | 'behind';
  /** How far down the leg a skirt comes, from 0 to 1. */
  hem?: number;
  bare?: boolean;
  socks?: string;
  feet?: 'shoe' | 'boot' | 'pump';
  /** Pixels the head is carried forward by. */
  stoop?: number;
  holds?: 'glass' | 'drum' | 'horn' | 'brolly' | 'stick' | 'bread' | 'pennant';
  own?: undefined;
}

/** Whoever has a drawing of their own. */
interface Drawn extends Size {
  own: (m: Moment) => Picture;
  /** Half a step of their drawing, in pixels, for whoever walks. */
  step?: number;
}

export type Look = Dressed | Drawn;

export interface Pose {
  face?: 1 | -1;
  talking?: boolean;
  clock: number;
  arms?: 'down' | 'fold' | 'hips' | 'up' | 'hold' | 'wide';
  stride?: number;
  /** Cut off at the hip, for whoever is behind something. */
  sitting?: boolean;
  /** With both eyes shut, whatever the clock says of it. */
  shut?: boolean;
}

/** Somebody at one moment, with everything that changes brought to a few steps. */
export interface Moment {
  face: 1 | -1;
  /** Sixteenths of two steps, or null when they stand. */
  phase: number | null;
  /** 0 shut, 1 half open, 2 wide open. */
  mouth: 0 | 1 | 2;
  talking: boolean;
  /** Where a talking hand has got to, from -1 to 1. */
  lift: number;
  blink: boolean;
  breath: 0 | 1;
  arms: NonNullable<Pose['arms']>;
  sitting: boolean;
}

export interface Picture {
  canvas: HTMLCanvasElement;
  /** The pixel that stands on the ground, between the feet. */
  ox: number;
  oy: number;
}

export type Paint = readonly [number, number, number];
/** In somebody's shadow: darker, a little redder, and still the colour it was. */
const shaded = ([r, g, b]: Paint, k: number): Paint => [r * (1 - k * 0.92), g * (1 - k * 1.28), b * (1 - k * 0.98)];

/** Light, middling and dark. */
export type Ramp = readonly [Paint, Paint, Paint];

export { DUSK, INK, rgb, SUN, towards };
export const ramp = (light: string, dark = light): Ramp => {
  const [a, b] = [rgb(light), rgb(dark)];
  return [towards(a, SUN, 0.34), a, dark === light ? towards(a, DUSK, 0.36) : towards(b, DUSK, 0.12)];
};

export class Sheet {
  readonly part: Uint8Array;
  readonly color: (Ramp | Paint | null)[];
  /** Whether it is an animal or an angel, put together from `planes.ts`, and is finished with a hard shadow and a line that knows where the light is. */
  modelled = false;
  private n = 0;
  /** The parts that `body.ts` painted, which have their own edges. Everything else on the same sheet gets a line all round it. */
  private readonly cut = new Set<number>();
  /** `gw` by `gh` pixels, with the ground six from the bottom and the middle in the middle: a cow wants more than a man. */
  constructor(private readonly face: 1 | -1, private readonly gw = 72, private readonly gh = 84) {
    this.part = new Uint8Array(gw * gh);
    this.color = new Array(gw * gh).fill(null);
  }

  /** Starts another limb, which is lit by itself. */
  next(): void {
    this.n++;
  }

  /** Starts a part that brings its own edges. */
  piece(): void {
    this.next();
    this.cut.add(this.n);
  }

  /** Whether anything is painted there. */
  at(x: number, y: number): boolean {
    return !!this.color[this.index(x, y)];
  }

  private index(x: number, y: number): number {
    return (this.gh - 7 + Math.round(y)) * this.gw + (this.gw >> 1) + (this.face > 0 ? Math.round(x) : -1 - Math.round(x));
  }

  /** Makes the last limb one with the one before it, so that no line comes between them. */
  join(): void {
    for (let i = 0; i < this.part.length; i++) if (this.part[i] === this.n) this.part[i] = this.n - 1;
    this.n--;
  }

  dot(x: number, y: number, c: Ramp | Paint): void {
    const { gw: GW, gh: GH } = this;
    const [OX, OY] = [GW >> 1, GH - 6];
    const gx = OX + (this.face > 0 ? Math.round(x) : -1 - Math.round(x));
    const gy = OY - 1 + Math.round(y);
    if (gx < 1 || gy < 1 || gx >= GW - 1 || gy >= GH - 1) return;
    this.part[gy * GW + gx] = this.n;
    this.color[gy * GW + gx] = c;
  }

  /** Paints over the piece that was begun last, and nowhere else: a plane, a patch or a fold that must not change its outline. */
  tint(x: number, y: number, c: Ramp | Paint): void {
    const i = this.index(x, y);
    if (this.color[i] && this.part[i] === this.n) this.color[i] = c;
  }

  box(x: number, y: number, w: number, h: number, c: Ramp | Paint): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.dot(Math.round(x) + i, Math.round(y) + j, c);
  }

  /** A limb as thick as `w` all the way along. */
  limb(w: number, c: Ramp, ...pts: number[]): void {
    this.next();
    const half = (w - 1) / 2;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const [x0, y0, x1, y1] = pts.slice(i, i + 4);
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.5));
      for (let k = 0; k <= n; k++) {
        const x = Math.round(x0 + ((x1 - x0) * k) / n - half);
        const y = Math.round(y0 + ((y1 - y0) * k) / n - half);
        for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) if (w < 4 || !((a === 0 || a === w - 1) && (b === 0 || b === w - 1))) this.dot(x + a, y + b, c);
      }
    }
  }

  /** A trunk, a skirt or anything else that goes from one width to another on the way down. */
  taper(c: Ramp, y0: number, l0: number, r0: number, y1: number, l1: number, r1: number): void {
    const n = Math.max(1, Math.round(y1) - Math.round(y0) - 1);
    for (let j = 0; j <= n; j++) {
      const l = Math.round(l0 + ((l1 - l0) * j) / n);
      const r = Math.round(r0 + ((r1 - r0) * j) / n);
      this.box(l, Math.round(y0) + j, r - l, 1, c);
    }
  }

  /** Lights it, inks it and hands it over. */
  finish(): Picture {
    const { gw: GW, gh: GH } = this;
    const canvas = document.createElement('canvas');
    canvas.width = GW;
    canvas.height = GH;
    const c = canvas.getContext('2d')!;
    const image = c.createImageData(GW, GH);
    const put = (i: number, p: readonly number[]) => {
      image.data.set([p[0], p[1], p[2], 255], i * 4);
    };
    const same = (i: number, j: number) => this.color[j] !== null && this.part[j] === this.part[i];
    const shade = (i: number): Paint => {
      const at = this.color[i]!;
      if (typeof at[0] === 'number') return at as Paint;
      const [light, mid, dark] = at as Ramp;
      if (!same(i, i + 1) || !same(i, i + GW)) return dark;
      if (!same(i, i - 1) || !same(i, i - GW)) return light;
      // The dark comes farther round whatever is broad.
      if (!same(i, i + 2) && same(i, i - 3)) return dark;
      return mid;
    };
    // Where one thing passes in front of another, its edge falls on what is behind it.
    const behind = (i: number) => [i + 1, i - 1, i + GW, i - GW].some(j => this.color[j] !== null && this.part[j] > this.part[i]);
    // Away from the light is to the right of whoever faces right.
    const away = this.face;
    const cast = (i: number) => [i - away - GW, i - away * 2 - GW * 2].some(j => this.color[j] && this.part[j] > this.part[i]);
    // Where the body is cut out of pieces, what is drawn over it or beside it is ringed in the dark.
    const ringed = (i: number, over: number) => [i + 1, i - 1, i + GW, i - GW].some(j => this.color[j] !== null && this.part[j] > over && !this.cut.has(this.part[j]));
    for (let i = GW * 2; i < GW * (GH - 1); i++) {
      if (this.cut.size) {
        if (this.color[i]) put(i, ringed(i, this.part[i]) ? LINE : shade(i));
        else if (ringed(i, -1)) put(i, LINE);
        continue;
      }
      if (this.color[i]) {
        const tone = shade(i);
        put(i, behind(i) ? (this.modelled ? shaded(tone, 0.5) : towards(tone, DUSK, 0.42)) : this.modelled && cast(i) ? shaded(tone, 0.26) : tone);
        continue;
      }
      const by = [i + GW, i + 1, i - 1, i - GW].find(j => this.color[j]);
      if (by === undefined) continue;
      const line = inkOf(...shade(by));
      // Heavy under them and behind them, and their own colour where they are lit.
      const dark = this.color[i - GW] || this.color[i - away];
      put(i, !this.modelled ? line : dark ? INK : towards(line as unknown as Paint, shade(by), 0.12));
    }
    c.putImageData(image, 0, 0);
    return { canvas, ox: GW >> 1, oy: GH - 6 };
  }
}

const SKIN: [string, string] = ['#e9b48c', '#c98d68'];
const EYE: Paint = [255, 253, 246];
const LINE: Paint = [46, 24, 34];

/** The colours of a head, by the letters it is drawn in. */
export function headPaint(look: Dressed): Record<string, Paint> {
  const [skinLight, skinDark] = (look.skin ?? SKIN).map(rgb);
  const hair = ramp(look.hair);
  const beard = ramp(look.beard ?? look.hair);
  const hat = ramp(look.hatColour ?? '#33405a');
  return {
    S: towards(skinLight, SUN, 0.18), s: towards(skinLight, skinDark, 0.4), d: towards(skinDark, DUSK, 0.1), n: towards(skinLight, SUN, 0.5), p: towards(skinLight, [226, 92, 84], 0.42), r: towards(skinLight, [202, 40, 58], 0.8),
    t: towards(skinLight, [74, 70, 92], 0.42), H: hair[0], h: hair[1], D: hair[2], b: towards(hair[2], INK, 0.3), B: towards(beard[1], SUN, 0.3), c: beard[1], w: EYE, k: INK, g: [104, 60, 62],
    m: towards(skinDark, INK, 0.62), M: [88, 24, 40], T: [214, 92, 92], E: [250, 244, 232], 1: hat[0], 2: hat[1], 3: hat[2], 4: rgb(look.band ?? '#d9443f')
  };
}

function head(sheet: Sheet, look: Dressed, x: number, y: number, open: number, shut: boolean, puff = false): void {
  const rows = FACES[look.face].map(r => [...r]);
  // A tall hat goes on over what there is of a head.
  if (look.hat) for (let i = HATS[look.hat].length; i > 4; i--) rows.unshift(rows[0].map(() => '.'));
  if (look.hat) HATS[look.hat].forEach((r, j) => (rows[j] = [...r]));
  if (puff) {
    // A cheek full of air.
    for (const i of [4, 5, 6]) rows[8][i] = rows[11][i] = 'p';
    rows[9][5] = rows[9][6] = 'n';
  }
  // A mouth is opened downwards, and the jaw goes with it.
  if (open) {
    for (let j = rows.length - 1; j >= 0; j--) {
      const lips = rows[j].flatMap((c, i) => (c === 'm' || c === 'r' ? [i] : []));
      if (lips.length < 3) continue;
      const inside = lips.slice(1, -1);
      for (const i of lips) rows[j][i] = 'M';
      if (open > 1) {
        rows.splice(j + 1, 0, [...rows[j]]);
        for (const i of lips) rows[j][i] = 'E';
        for (const i of inside) rows[j + 1][i] = 'T';
      } else for (const i of inside) if (rows[j + 1]?.[i] !== '.') rows[j + 1][i] = 'T';
      break;
    }
  }
  if (shut) {
    for (let j = 0; j < rows.length; j++) {
      rows[j].forEach((c, i) => {
        if (c !== 'w' && c !== 'k') return;
        const last = !'wk'.includes(rows[j + 1]?.[i] ?? '.');
        rows[j][i] = last ? 'd' : 'S';
      });
    }
  }
  const drop = (HANG[look.face] ?? 0) + (open > 1 ? 1 : 0);
  draw(sheet, headPaint(look), rows.map(r => r.join('')), Math.round(x - rows[0].length / 2), y - rows.length + 1 + drop);
}

/** What some of them have in their hands. */
export const HELD = {
  drum: [DRUM, { e: rgb('#d8cba8'), E: rgb('#fdf6e0'), Y: rgb('#f6d675'), y: rgb('#e0b04c'), Z: rgb('#a5742c'), r: rgb('#5d86b8'), R: rgb('#3f6a9c'), Q: rgb('#2c4a78'), w: rgb('#f3ecdc') }],
  brolly: [BROLLY, { w: rgb('#e6ebee'), R: rgb('#f0705e'), r: rgb('#c9453d'), q: rgb('#8a2f3c'), h: rgb('#a8703c') }],
  horn: [HORN, { Y: rgb('#ffe9a0'), y: rgb('#edbb4c'), Z: rgb('#b07a2a') }],
  bread: [BREAD, { R: rgb('#d9483f'), r: rgb('#f08a6a'), g: rgb('#a8b04c'), c: rgb('#e6bd7c'), C: rgb('#b07a42') }],
  pennant: [PENNANT, { w: rgb('#a8703c'), F: rgb('#fff1cc'), f: rgb('#dcc49a'), k: rgb('#2b2438'), r: rgb('#d9443f') }],
  glass: [GLASS, { e: rgb('#e6dcc4'), E: rgb('#fffaf0'), L: rgb('#f3c25c'), b: rgb('#d9932f'), C: rgb('#a8bcc4') }]
} as const satisfies Record<string, Drawing>;

const PHASES = 16;
/** Whatever he has to his lips. */
const blown = (look: Dressed): boolean => look.holds === 'horn' || look.holds === 'brolly';
const cutOf = (look: Dressed): keyof typeof TRUNKS => look.trunk ?? ((look.wide ?? 1) > 1.2 ? 'braces' : 'jumper');

/** From the ground to the hip, from there to the shoulders, and how far a foot goes in a step. A child is not stretched as much. */
function lengths({ tall }: Size): { legs: number; back: number; step: number } {
  const legs = Math.round(tall < 0.5 ? 26 * tall + 3 : 34 * tall + 1);
  return { legs, back: tall < 0.45 ? 10 : tall < 0.56 ? 12 : 13, step: Math.round(legs * 0.45) };
}

/** How much road two steps cover, in units of a place, so that feet stay where they are put. */
export const cycleOf = (look: Look): number => (look.own ? (look.step ? 8 * look.step : 39) : 8 * lengths(look).step);
/** The stride of somebody who has walked so far. */
export const strideOf = (look: Look, walked: number): number => (walked / cycleOf(look)) * Math.PI * 2;

/** Where somebody who walks along with an umbrella has hold of it: pixels in front of them, and up from the ground. */
export function gripOf(look: Dressed): readonly [number, number] {
  const { legs, back } = lengths(look);
  return [11, legs + back - 6];
}

export interface Foot { x: number; up: number; as: 'flat' | 'toeup' | 'toedown' }

/**
 * One foot's place in its step: on the ground for `on` of it, going back under them, and through the air for the rest.
 * A walk is on for a half. Less than that is a run, with both feet off the ground in between.
 */
export function stepAt(u: number, step: number, lift: number, on = 0.5): Foot {
  const k = u % 1;
  if (k < on) return { x: step - (k / on) * 2 * step, up: 0, as: k < on * 0.12 ? 'toeup' : k > on * 0.8 ? 'toedown' : 'flat' };
  const q = (k - on) / (1 - on);
  const up = Math.sin(q * Math.PI);
  // It trails a little as it passes the other, so that there are two of them to be seen.
  return { x: -step + q * q * (3 - 2 * q) * 2 * step - up * 3, up: up * lift, as: q < 0.7 ? 'toedown' : q > 0.8 ? 'toeup' : 'flat' };
}

const GOLD: Paint = [233, 194, 90];

/** What makes a trunk what it is, painted over the plain shape of it. `sleeve` is the shape, and `x` the middle of the collar. */
function dress(sheet: Sheet, look: Dressed, on: body.Shape, t: body.Torso, side: boolean): void {
  const kind = cutOf(look);
  const top = body.matOf(...look.top);
  const under = body.matOf(look.under ?? '#f3ecdc');
  const trim = body.matOf(look.trim ?? look.hoops ?? look.top[1]);
  const belt = body.matOf(look.belt ?? '#4a3226');
  const button = look.buttons ? rgb(look.buttons) : GOLD;
  const [x, y0] = [Math.round(t.top[0]), Math.round(t.top[1])];
  const hem = Math.round(t.hem[1]);
  const rows = body.ends(on);
  const mid = (y: number) => Math.round(body.middle(t, y)) + (side ? 3 : 1);
  /** A row of another colour, dark where the trunk is. */
  const stripe = (y: number, m: Mat, deep = 1) => {
    for (let j = y; j < y + deep; j++) {
      const e = rows.get(j);
      if (!e) continue;
      for (let i = e[0] + 1; i < e[1]; i++) if (body.has(on, i, j)) sheet.dot(i, j, m[i >= e[1] - 2 ? 1 : i === e[0] + 1 ? 3 : 2]);
    }
  };
  const studs = (dx: number, from: number, to: number, every = 3) => {
    for (let y = from; y < to; y += every) sheet.dot(mid(y) + dx, y, button);
  };
  sheet.piece();
  const waist = Math.round(y0 + (hem - y0) * 0.64);
  if (kind === 'jumper') {
    stripe(hem - 2, trim, 2);
    body.line(sheet, top, 1, [x - 3, waist - 2], [x - 1, waist - 1], on);
    body.paint(sheet, body.poly([x - 3, y0 - 1], [x + 3, y0 - 1], [x + 4, y0 + 2], [x - 4, y0 + 2]), trim);
  } else if (kind === 'cardigan') {
    body.front(sheet, on, t, under, { fx: side ? 2 : 1, top: side ? 1.6 : 2.5, low: side ? 0.4 : 1.4 });
    sheet.piece();
    studs(-2, y0 + 7, hem - 2);
    stripe(hem - 2, top);
    body.collar(sheet, [x, y0], under);
  } else if (kind === 'blouse') {
    body.line(sheet, top, 1, [mid(y0 + 3), y0 + 3], [mid(waist), waist], on);
    studs(1, y0 + 4, waist, 2);
    stripe(waist, belt, 2);
    sheet.dot(mid(waist), waist, button);
    body.collar(sheet, [x, y0], trim);
  } else if (kind === 'jersey') {
    for (let y = y0 + 4; y < hem - 1; y += 4) stripe(y, trim, 2);
    body.collar(sheet, [x, y0], under);
  } else if (kind === 'coat' || kind === 'trench') {
    const lapel = kind === 'trench' ? top : trim;
    if (!side) body.front(sheet, on, t, under, { fx: 1, top: 2.4, low: 0.4, bottom: y0 + 8, lapel });
    sheet.piece();
    body.line(sheet, top, 0, [mid(y0 + 8), y0 + 8], [mid(hem - 1), hem - 1], on);
    studs(-2, y0 + 9, waist + 6, 4);
    if (!side) studs(2, y0 + 9, waist + 6, 4);
    if (kind === 'trench') {
      stripe(waist, belt, 2);
      sheet.dot(mid(waist) + 1, waist, button);
    }
    body.collar(sheet, [x, y0], kind === 'coat' ? trim : under);
  } else if (kind === 'dress') {
    body.paint(sheet, body.poly([x - 3, y0], [x + 4, y0], [x + 1, y0 + 4], [x, y0 + 4]), body.matOf(...(look.skin ?? SKIN)));
    sheet.piece();
    stripe(waist, trim, 2);
    body.line(sheet, top, 1, [x - 2, y0 + 6], [x - 1, y0 + 7], on);
  } else if (kind === 'shawl') {
    const w = t.sh + 1;
    const shawl = body.paint(sheet, body.poly([x - 3, y0], [x + 3, y0], [x + w, y0 + 5], [x + w - 1, y0 + 7], [x + 1, y0 + 12], [x - w + 1, y0 + 7], [x - w, y0 + 5]), trim, { dim: 0.3 });
    body.line(sheet, trim, 1, [x - 2, y0 + 1], [x + 1, y0 + 8], shawl);
    body.line(sheet, trim, 0, [x + 3, y0 + 1], [x + 1, y0 + 8], shawl);
    for (const [y, [a, b]] of body.ends(shawl)) if (y > y0 + 7) for (const i of [a, b]) sheet.dot(i, y + 1, trim[1]);
    sheet.dot(x + 1, y0 + 8, button);
  } else if (kind === 'braces') {
    for (const dx of side ? [1] : [-4, 4]) {
      body.line(sheet, belt, 2, [x + dx, y0 + 1], [mid(hem - 3) + dx - 1, hem - 3], on);
      body.line(sheet, belt, 0, [x + dx + 1, y0 + 2], [mid(hem - 3) + dx, hem - 3], on);
    }
    stripe(hem - 2, belt, 2);
    sheet.dot(mid(hem - 2), hem - 2, button);
    body.collar(sheet, [x, y0], top);
  } else if (kind === 'tweed' || kind === 'waistcoat') {
    if (!side) {
      body.front(sheet, on, t, under, { fx: 1, top: 2.6, low: 0.3, bottom: y0 + 8, lapel: top });
      sheet.piece();
      for (let y = y0 + 2; y < y0 + 7; y++) sheet.dot(mid(y), y, trim[y === y0 + 2 ? 3 : 2]);
    }
    studs(0, y0 + 9, hem - 1);
    body.line(sheet, top, 0, [x - 5, waist + 1], [x - 3, waist + 1], on);
    body.collar(sheet, [x, y0], under);
  } else if (kind === 'dungarees') {
    const legs = body.matOf(...look.legs);
    const bib = body.both(body.poly([mid(y0) - 4, y0 + 4], [mid(y0) + 3, y0 + 4], [mid(hem) + 5, hem + 1], [mid(hem) - 6, hem + 1]), on);
    body.paint(sheet, bib, legs);
    for (const dx of side ? [0] : [-3, 2]) body.line(sheet, legs, 2, [x + dx, y0], [mid(y0 + 4) + dx, y0 + 4], on);
    stripe(hem - 2, legs, 3);
    for (const dx of side ? [0] : [-3, 2]) sheet.dot(mid(y0 + 4) + dx, y0 + 4, button);
  } else if (kind === 'tunic') {
    for (let y = y0 + 3; y < waist; y += 3) for (let i = -3; i <= 3; i++) if (body.has(on, mid(y) + i, y)) sheet.dot(mid(y) + i, y, button);
    stripe(waist, under, 2);
    sheet.dot(mid(waist), waist, button);
    for (const e of [rows.get(y0 + 2), rows.get(y0 + 3)]) if (e) for (const i of [e[0] + 1, e[0] + 2, e[1] - 2, e[1] - 1]) sheet.dot(i, e === rows.get(y0 + 2) ? y0 + 2 : y0 + 3, button);
    body.collar(sheet, [x, y0], trim);
  } else if (kind === 'chain') {
    if (!side) body.front(sheet, on, t, under, { fx: 1, top: 2.4, low: 0.4, bottom: y0 + 8, lapel: top });
    sheet.piece();
    for (const [dx, dy] of [[-2, 0], [-2, 1], [-1, 0], [0, 1], [1, 0], [2, 0], [2, 1]]) sheet.dot(x + dx + 1, y0 + 1 + dy, trim[dx ? 2 : 1]);
    for (let i = -4; i <= 3; i++) sheet.dot(mid(waist) + i, waist + (Math.abs(i) < 3 ? 1 : 0), button);
    studs(0, y0 + 5, waist - 1);
    studs(0, waist + 4, hem);
  }
}

function build(look: Dressed, p: Pose, phase: number | null, lift: number, open: number, shut: boolean, breath: number): Picture {
  const sheet = new Sheet(p.face ?? 1);
  const cut: Cut = TRUNKS[cutOf(look)];
  const wide = look.wide ?? 1;
  const kid = look.tall < 0.45;
  const { legs: long, back, step } = lengths(look);
  const walking = phase !== null;
  const sitting = !!p.sitting;
  const cloth = body.matOf(...look.legs);
  const skin = body.matOf(...(look.skin ?? SKIN));
  const sleeve = body.matOf(...(look.sleeve ?? look.top));
  const leather = body.matOf(look.shoes ?? '#4a3630');
  const thick = (wide > 1.2 ? 1.18 : wide < 0.95 ? 0.9 : 1) * (kid ? 0.82 : 1);

  const sh = (kid ? 5.2 : 6.8) * (0.35 + 0.65 * wide) * cut.sh;
  const fat = Math.max(0, wide - 1.1) * 6;
  // The broad stand with their legs apart, and the narrow with their feet nearly together.
  const apart = kid ? 3 : wide > 1.15 ? 6 : wide < 0.95 ? 4 : 5;
  const near: Foot = walking ? stepAt(phase / PHASES, step, long * 0.2) : { x: -apart, up: 0, as: 'flat' };
  const far: Foot = walking ? stepAt(phase / PHASES + 0.5, step, long * 0.2) : { x: apart + (kid ? 1 : 2), up: 0, as: 'flat' };
  const bent = look.stoop ?? 0;
  const hip = sitting ? 0 : -long + (walking ? Math.round((Math.abs(near.x - far.x) / (2 * step)) * 2.4) : 0);
  const y0 = hip - back - breath + bent * 2;
  const neck = 1 + (walking ? 1 : 0) + bent * 2;
  // Side on as they walk, and hardly any narrower, or they turn into somebody else.
  const narrow = walking ? 0.94 : 1;
  const trunk: body.Torso = {
    top: [neck, y0], hem: [0, hip + 1 + (sitting ? 0 : (cut.tails ?? 0))], sh: sh * narrow, waist: (sh * cut.waist + fat) * narrow, low: (sh * cut.low + fat * 0.7) * narrow,
    belly: (cut.belly ?? 0) + Math.max(0, wide - 1.15) * 20, hunch: bent * 2
  };

  const leg = (hx: number, foot: Foot, dark: boolean) => {
    const ankle: Spot = [foot.x, -2 - foot.up];
    const bone = (long - 2) / 2;
    const knee: Spot = walking && !foot.up ? [(hx + ankle[0]) / 2 + 0.6, (hip + ankle[1]) / 2] : joint(hx, hip, ankle[0], ankle[1], bone + 0.2, bone, 1);
    // A leg on its own, against nothing, wants to be thicker than one of a pair that overlap.
    const plus = walking ? 1 : 0;
    const widths = [6.6 * thick + plus, 5.4 * thick + plus, 4.4 * thick + plus] as const;
    if (look.bare) body.shank(sheet, { hip: [hx, hip], knee, ankle, cloth: skin, far: dark, sock: look.socks ? body.matOf(look.socks) : undefined });
    else body.leg(sheet, { hip: [hx, hip], knee, ankle, cloth, widths, far: dark });
    const y = -Math.round(foot.up);
    if (look.feet === 'boot') body.paint(sheet, body.tube([body.between(knee, ankle, 0.45), [ankle[0], ankle[1] + 1]], [6 * thick, 5 * thick]), leather, { far: dark });
    body.shoe(sheet, look.feet === 'pump' && foot.as === 'flat' ? 'pump' : kid ? 'small' : foot.as, foot.x, y, leather, dark);
  };

  type Reach = readonly [elbow: Spot, hand: Spot];
  const cx = Math.round(body.middle(trunk, y0 + 3));
  const nx = walking ? cx - 2 : cx - sh + 1.2;
  const fx = walking ? cx + 2 : cx + sh - 0.8;
  const sy = y0 + 2.6;
  const a = back / 13;
  /** Hanging with the elbow `out`, or swung by `s`. */
  // Round somebody broad they hang further out, or all that shows of one is a corner of sleeve.
  const round = wide > 1.2 ? 2 : 1;
  const down = (s: number, out = 0): Reach => [[out * round + s * 4.5, 7 * a], [out * (round - 0.5) + s * 10, 13.5 * a - Math.abs(s) * 2.5]];
  const swing = walking ? Math.cos((phase / PHASES) * Math.PI * 2) : 0;
  const talking = !!p.talking;
  const [nearArm, farArm]: [Reach, Reach] =
    look.holds === 'drum' ? [p.arms === 'up' ? [[0, 7], [8, 1]] : [[0, 7], [8, 7]], p.arms === 'hold' ? [[3, 4], [6, -2]] : [[3, 6], [5, 4]]]
    : blown(look) ? [[[3, 6], [13 - nx + cx, p.arms === 'up' ? -4 : -1]], [[3, 5], [13 - fx + cx, p.arms === 'up' ? -5 : -2]]]
    : p.arms === 'up' ? [[[-6.5, -2], [-6, -13 - lift]], [[6.5, -2], [6, -13 + lift]]]
    : p.arms === 'wide' ? [[[-6, 4.5], [-11, 1 + lift]], [[6, 4.5], [11, 1 - lift]]]
    : p.arms === 'hips' ? [[[-6, 6 * a], [0, 11 * a]], [[6, 6 * a], [0, 11 * a]]]
    : p.arms === 'fold' ? [[[-1.5, 9 * a], [cx + 5 - nx, 7.5 * a]], [[2, 7.5 * a], [cx - 6 - fx, 5 * a]]]
    : p.arms === 'hold' ? [[[1, 8 * a], [cx + 10 - nx, 3 - (talking ? lift : 0)]], sitting ? [[3, 6], [4, back - 7]] : down(-swing * 0.45)]
    : sitting ? [talking ? [[3, 6], [12, 2 - lift]] : [[0, 6], [9, back - 6]], [[5, 5], [8, back - 7]]]
    : talking ? [down(0, -1.5), [[2.5, 7.5], [9, 5.5 - lift]]]
    : walking ? [down(-swing * 0.45), down(swing * 0.45)]
    // Not everybody stands alike: a hand behind the back, or in a pocket.
    : look.stance === 'behind' ? [[[-2, 7 * a], [3, 11 * a]], down(0, 1.5)]
    : look.stance === 'pocket' ? [down(0, -1.5), [[3.5, 6 * a], [-1.5, 11 * a]]]
    : [down(0, -1.5), down(0, 1.5)];

  const arm = (dark: boolean, [elbow, to]: Reach, grip?: body.HandName) => {
    const shoulder: Spot = [dark ? fx : nx, sy];
    const e: Spot = [shoulder[0] + elbow[0], shoulder[1] + elbow[1]];
    const wrist: Spot = [shoulder[0] + to[0], shoulder[1] + to[1]];
    const w = wide > 1.2 ? 6.8 : kid ? 5 : wide < 0.95 ? 5.4 : 6;
    const hangs = wrist[1] - e[1] > Math.abs(wrist[0] - e[0]);
    const shown = grip ?? (kid || walking ? 'swing' : (talking && dark) || p.arms === 'up' || p.arms === 'wide' ? 'open' : hangs ? 'hang' : 'fist');
    body.arm(sheet, {
      shoulder, elbow: e, wrist, sleeve, skin, widths: [w, Math.max(4.4, w - 0.8), Math.max(4, w - 1.4)], far: dark, to: look.rolled ? 0.15 : 1,
      cuff: look.rolled || kid ? undefined : look.trim && !['jersey', 'coat'].includes(cutOf(look)) ? body.matOf(look.trim) : sleeve,
      grip: shown, flip: to[0] < 0 ? shown !== 'hang' && shown !== 'swing' : dark && shown === 'hang'
    });
  };
  const [handX, handY] = [Math.round(nx + nearArm[1][0]), Math.round(sy + nearArm[1][1])];
  const playing = blown(look);
  // A broad one walking side on hides the other arm altogether, all but a stub of sleeve that looks like a wing.
  if (look.holds !== 'drum' && !playing && !(walking && wide > 1.2)) arm(true, farArm);

  body.neck(sheet, [neck, y0 - 2], skin);
  if (!sitting) {
    leg(walking ? 1.5 : 3, far, true);
    leg(walking ? -1.5 : -3, near, false);
  }

  const half = sh * cut.low + fat * 0.7;
  if (look.skirt) {
    const pleat = body.matOf(...look.skirt);
    const low = sitting ? 1 : hip + Math.round(long * (look.hem ?? 0.56));
    // The hem goes out to whichever leg is in front, and comes along behind the other.
    const part = (low - hip) / long;
    const l = sitting ? -half : Math.min(-half - 2, Math.min(near.x, far.x) * part - 3);
    const r = sitting ? half : Math.max(half + 2, Math.max(near.x, far.x) * part + 3);
    const skirt = body.paint(sheet, body.poly([-half, hip - 3], [half + 1, hip - 3], [r + 1, low], [l, low]), pleat, { dim: 0.22 });
    // Folds open on the way down.
    for (const k of [0.35, 0.65]) body.line(sheet, pleat, 1, [-half + 2 * half * k, hip], [l + (r - l) * k, low - 2], skirt);
    if (look.tartan) {
      const band = body.matOf(look.tartan);
      for (const k of skirt) {
        const [x, y] = [(k % 512) - 256, Math.floor(k / 512) - 200];
        if ((((y - hip) % 4) + 4) % 4 === 0 || (((x % 5) + 5) % 5 === 0 && y < low - 1)) if (body.has(skirt, x + 1, y) && body.has(skirt, x, y + 1)) sheet.dot(x, y, band[x > 2 ? 1 : 2]);
      }
    }
  }

  const coat = body.torso(sheet, trunk, body.matOf(...look.top));
  dress(sheet, look, coat, trunk, walking);
  if (look.apron) {
    const linen = body.matOf(look.apron);
    const low = sitting ? 1 : hip + Math.round(long * 0.5);
    body.paint(sheet, body.poly([-3, y0 + 5], [4, y0 + 5], [5, hip - 2], [-4, hip - 2]), linen, { dim: 0.25 });
    body.paint(sheet, body.poly([-half + 1, hip - 2], [half, hip - 2], [half + 2, low], [-half, low]), linen, { dim: 0.25 });
    sheet.piece();
    for (const dx of [-3, 3]) body.line(sheet, linen, 2, [dx, y0 + 5], [neck + dx * 0.7, y0 + 1]);
  }
  if (look.trunk === 'waistcoat' && look.tartan && !sitting) {
    // The sporran, which is a purse and will not be told otherwise.
    const purse = body.matOf('#b59a7c', '#8a6a50');
    body.paint(sheet, body.poly([0, hip], [6, hip], [5, hip + 6], [1, hip + 6]), purse);
    body.paint(sheet, body.poly([0, hip], [6, hip], [6, hip + 2], [0, hip + 2]), leather);
  }

  head(sheet, look, neck + (look.stoop ?? 0), y0 - 1, playing ? 0 : open, shut, playing);

  if (look.holds === 'drum') {
    const [dx, dy] = [2, hip - 6];
    arm(true, farArm, 'hold');
    draw(sheet, HELD.drum[1], DRUM, dx, dy);
    // A stick to each hand, and never both down together.
    const pale = rgb('#f0d9a8');
    const stick = (x: number, y: number, high: boolean) => sheet.limb(1, [pale, pale, pale], x, y, x + 6, high ? y - 5 : y + 2);
    stick(Math.round(fx + farArm[1][0]), Math.round(sy + farArm[1][1]), p.arms === 'hold');
    arm(false, nearArm, 'hold');
    stick(handX + 1, handY, p.arms === 'up');
  } else if (playing) {
    arm(true, farArm, 'hold');
    const tilt = p.arms === 'up' ? 3 : 7;
    const [rows, paint] = look.holds === 'brolly' ? HELD.brolly : HELD.horn;
    draw(sheet, paint, rows, neck + 7, y0 - 7, i => Math.floor(i / tilt));
    arm(false, nearArm, 'hold');
  } else if (look.holds === 'glass' && (p.arms === 'hold' || p.arms === 'up') && !walking) {
    draw(sheet, HELD.glass[1], GLASS, handX, handY - 4);
    arm(false, nearArm, 'hold');
  } else if ((look.holds === 'bread' || look.holds === 'pennant') && p.arms === 'hold') {
    const [rows, paint] = HELD[look.holds];
    draw(sheet, paint, rows, handX - (look.holds === 'bread' ? 2 : 0), handY - rows.length + (look.holds === 'bread' ? 0 : 3));
    arm(false, nearArm, 'hold');
  } else if (look.holds === 'stick' && !talking && (p.arms ?? 'down') === 'down' && !sitting) {
    const wood = ramp('#8a5a34');
    sheet.limb(1, wood, handX + 1, handY, handX + 3 + swing, -1);
    arm(false, nearArm, 'hold');
  } else arm(false, nearArm);
  return sheet.finish();
}

/** 0 shut, 1 half open, 2 wide open: whoever talks, talks like this. */
export function mouthAt(p: { talking?: boolean; clock: number }): 0 | 1 | 2 {
  const sound = p.talking ? Math.abs(Math.sin(p.clock * 13)) * 0.7 + Math.abs(Math.sin(p.clock * 7.3)) * 0.3 : 0;
  return sound > 0.62 ? 2 : sound > 0.25 ? 1 : 0;
}

/** Which sixteenth of two steps a walk has got to. */
export const phaseAt = (stride: number): number => ((Math.round((stride / (Math.PI * 2)) * PHASES) % PHASES) + PHASES) % PHASES;

const names = new WeakMap<Look, number>();
let named = 0;
const kept = new Map<string, Picture>();

/** Somebody, in the nearest pose there is a picture of. Whoever is drawn needs a `Look` that is made once, since it is known by. */
export function figure(look: Look, p: Pose): Picture {
  if (!names.has(look)) names.set(look, ++named);
  // Moves their blinking apart from everybody else's.
  const who = names.get(look)! * 1.7;
  const phase = p.stride === undefined ? null : phaseAt(p.stride);
  const lift = p.talking ? Math.round(Math.sin(p.clock * 5 + who) * 1.5) : 0;
  const open = mouthAt(p);
  const shut = p.shut || Math.sin(p.clock * 1.6 + who) > 0.985;
  const breath = phase === null && Math.sin(p.clock * 1.9 + who) > 0.2 ? 1 : 0;
  const key = [names.get(look), p.face ?? 1, phase, lift, open, +shut, breath, p.arms, +!!p.talking, +!!p.sitting].join();
  let picture = kept.get(key);
  if (!picture) {
    if (kept.size > 1500) kept.clear();
    kept.set(key, (picture = look.own ? look.own({ face: p.face ?? 1, phase, mouth: open, talking: !!p.talking, lift, blink: shut, breath, arms: p.arms ?? 'down', sitting: !!p.sitting }) : build(look, p, phase, lift, open, shut, breath)));
  }
  return picture;
}
