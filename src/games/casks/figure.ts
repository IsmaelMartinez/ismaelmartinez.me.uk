/**
 * Anybody with two legs, a pixel at a time. The head (`faces.ts`) and the trunk
 * (`folk.ts`) are drawings; arms, skirts and bare legs (`limbs.ts`) and trousers are posed from
 * joints on a small grid, where every part keeps to itself, so that what is in
 * front can throw a shadow on what is behind and a line be drawn round the lot. A pose is made once and kept, and there are enough of
 * them for a walk to be smooth.
 */
import * as limbs from './limbs';
import { CROWN, FACES, HANG, HATS, type Face } from './faces';
import { BREAD, BROLLY, DRUM, GLASS, HORN, PENNANT, TRUNKS, type Trunk } from './folk';
import { inkOf, paintOf } from './pixels';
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

export const rgb = (c: string): Paint => paintOf(c).slice(0, 3) as unknown as Paint;
export const towards = (a: Paint, b: Paint, k: number): Paint => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const SUN: Paint = [255, 240, 205];
export const DUSK: Paint = [52, 26, 70];
export const ramp = (light: string, dark = light): Ramp => {
  const [a, b] = [rgb(light), rgb(dark)];
  return [towards(a, SUN, 0.34), a, dark === light ? towards(a, DUSK, 0.36) : towards(b, DUSK, 0.12)];
};

/** A colour as a console of 1990 had it: eight steps to red, to green and to blue, and nothing between them. */
const STEP = 255 / 7;
/** How much stronger a colour gets on the way there: one that is stepped as it was mixed comes out muddy. */
const VIVID = 1.3;
/** Anything with less colour to it than this is a grey or a white, and is not to come out pink. */
const PLAIN = 26;
export function stepped(c: readonly number[]): Paint {
  const on = (v: number) => Math.round(Math.round(Math.max(0, Math.min(255, v)) / STEP) * STEP);
  const all = (by: (v: number) => number) => [by(c[0]), by(c[1]), by(c[2])] as const;
  if (c.every(v => Math.abs(on(v) - v) < 1)) return all(on);
  const grey = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15;
  return Math.max(...c) - Math.min(...c) < PLAIN ? all(() => on(grey)) : all(v => on(grey + (v - grey) * VIVID));
}

export class Sheet {
  readonly part: Uint8Array;
  readonly color: (Ramp | Paint | null)[];
  private n = 0;
  /** `gw` by `gh` pixels, with the ground six from the bottom and the middle in the middle: a cow wants more than a man. */
  constructor(private readonly face: 1 | -1, private readonly gw = 72, private readonly gh = 84) {
    this.part = new Uint8Array(gw * gh);
    this.color = new Array(gw * gh).fill(null);
  }

  /** Starts another limb, which is lit by itself. */
  next(): void {
    this.n++;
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
    const i = (this.gh - 7 + Math.round(y)) * this.gw + (this.gw >> 1) + (this.face > 0 ? Math.round(x) : -1 - Math.round(x));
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
        for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) this.dot(x + a, y + b, c);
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
      image.data.set([...stepped(p), 255], i * 4);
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
    for (let i = GW * 2; i < GW * (GH - 1); i++) {
      if (this.color[i]) {
        const tone = shade(i);
        put(i, behind(i) ? shaded(tone, 0.5) : tone);
        continue;
      }
      const by = [i + GW, i + 1, i - 1, i - GW].find(j => this.color[j]);
      if (by === undefined) continue;
      const line = inkOf(...shade(by));
      // Heavy under them and behind them, and their own colour where they are lit.
      const dark = this.color[i - GW] || this.color[i - away];
      put(i, dark ? INK : line);
    }
    c.putImageData(image, 0, 0);
    return { canvas, ox: GW >> 1, oy: GH - 6 };
  }
}

const SKIN: [string, string] = ['#ffb692', '#db9249'];
const EYE: Paint = [255, 253, 246];
const INK: Paint = [36, 0, 36];

/** The colours of a head, by the letters it is drawn in. */
export function headPaint(look: Dressed): Record<string, Paint> {
  const [skinLight, skinDark] = (look.skin ?? SKIN).map(rgb);
  const hair = ramp(look.hair);
  const beard = ramp(look.beard ?? look.hair);
  const hat = ramp(look.hatColour ?? '#33405a');
  return {
    S: skinLight, s: skinDark, d: towards(skinDark, DUSK, 0.24), n: skinLight, p: towards(skinLight, [226, 92, 84], 0.42), r: towards(skinLight, [202, 40, 58], 0.8),
    t: towards(skinLight, [74, 70, 92], 0.42), H: hair[0], h: hair[1], D: hair[2], b: towards(hair[2], INK, 0.3), B: towards(beard[1], SUN, 0.3), c: beard[1], w: EYE, k: INK, g: [73, 73, 109],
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
    for (const i of [4, 5, 6]) rows[7][i] = rows[9][i] = 'p';
    rows[8][5] = rows[8][6] = 'n';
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
  // By itself, so that the jaw has a line under it and throws a shade on the neck.
  sheet.next();
  draw(sheet, headPaint(look), rows.map(r => r.join('')), Math.round(x - rows[0].length / 2), y - rows.length + 1 + drop);
}

const PHASES = 16;
/** Whatever he has to his lips. */
const blown = (look: Dressed): boolean => look.holds === 'horn' || look.holds === 'brolly';
const cutOf = (look: Dressed): keyof typeof TRUNKS => look.trunk ?? ((look.wide ?? 1) > 1.2 ? 'braces' : 'jumper');
/** How much longer the legs are, for a head that is smaller than the room there is for it. */
const raised = (look: Dressed): number => CROWN[look.face] - (FACES[look.face].length - (HANG[look.face] ?? 0)) - 1;
/** Where somebody who walks along with an umbrella has hold of it: pixels in front of them, and up from the ground. */
export function gripOf(look: Dressed): readonly [number, number] {
  const cut: Trunk = TRUNKS[cutOf(look)];
  return [9, Math.round(23 * look.tall) + raised(look) + cut.rows.length - (cut.tails ?? 0) - 5];
}

type At = readonly [number, number];
interface Foot { x: number; up: number; tip: boolean }

function shoe(sheet: Sheet, look: Dressed, c: Ramp, x: number, up: number, tip: boolean): void {
  const kind = look.feet ?? 'shoe';
  const sole = towards(c[2], DUSK, 0.55);
  if (kind !== 'pump' || tip) return limbs.shoe(sheet, c, sole, x, -up, { shaft: kind === 'boot' ? 3 : 0, tip, small: true });
  // A heel, an arch with nothing under it, and a toe.
  const [fx, fy] = [Math.round(x), -Math.round(up)];
  sheet.next();
  sheet.box(fx - 2, fy - 1, 2, 1, c[0]);
  sheet.box(fx, fy - 1, 1, 1, c[1]);
  sheet.box(fx + 1, fy - 1, 3, 1, c[1]);
  sheet.box(fx - 2, fy, 1, 1, sole);
  sheet.box(fx + 1, fy, 4, 1, sole);
}

/** The colours of a trunk, by the letters it is drawn in. */
export function trunkPaint(look: Dressed): Record<string, Paint> {
  const [top, legs, skin] = [ramp(...look.top), ramp(...look.legs), ramp(...(look.skin ?? SKIN))];
  const cloth = rgb(look.under ?? '#f3ecdc');
  const trim = rgb(look.trim ?? look.hoops ?? look.top[1]);
  const belt = rgb(look.belt ?? '#4a3226');
  return {
    o: top[0], O: top[1], q: top[2], Q: towards(top[2], DUSK, 0.4), S: skin[0], s: skin[1], d: skin[2], V: cloth, v: towards(cloth, DUSK, 0.24), x: trim, X: towards(trim, DUSK, 0.28),
    U: legs[1], u: legs[2], K: belt, G: rgb(look.buttons ?? '#e9c25a')
  };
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

function build(look: Dressed, p: Pose, phase: number | null, lift: number, open: number, shut: boolean, breath: number): Picture {
  const sheet = new Sheet(p.face ?? 1);
  const cut: Trunk = TRUNKS[cutOf(look)];
  const across = cut.rows[0].length;
  const wide = look.wide ?? 1;
  const legs = ramp(...look.legs);
  const skin = ramp(...(look.skin ?? SKIN));
  const farSkin = limbs.farOf(skin);
  const sleeve = ramp(...(look.sleeve ?? look.top));
  const farSleeve = limbs.farOf(sleeve);
  const leather = ramp(look.shoes ?? '#4a3630');
  const farLeather: Ramp = [leather[1], towards(leather[1], DUSK, 0.24), leather[2]];
  const thick = wide > 1.2 ? 5 : 4;
  const extra = raised(look);
  const long = Math.round(23 * look.tall) + extra;

  // One foot's place in its step: along the ground and back through the air.
  const step = (u: number): Foot => {
    const k = u % 1;
    if (k < 0.5) return { x: 5 - k * 20, up: 0, tip: k > 0.44 };
    const q = (k - 0.5) * 2;
    return { x: -5 + q * q * (3 - 2 * q) * 10, up: Math.sin(q * Math.PI) * 3.4, tip: q < 0.42 };
  };
  const apart = Math.max(3, across * 0.26);
  const near: Foot = phase === null ? { x: apart, up: 0, tip: false } : step(phase / PHASES);
  const far: Foot = phase === null ? { x: -apart - 1, up: 1, tip: false } : step(phase / PHASES + 0.5);
  const spread = phase === null ? 0 : Math.abs(near.x - far.x) / 10;
  const hip = p.sitting ? 0 : -long + Math.round(spread * 1.2);
  const lean = phase === null ? 0 : 1;
  // Whoever is sitting has no legs to make up the height with, so it is made up at the waist.
  const waist = cut.rows.slice(0, cut.rows.length - (cut.tails ?? 0));
  if (p.sitting) for (let i = 0; i < extra; i++) waist.push(waist[waist.length - 1]);
  const body = waist.length;
  const up = hip - body - breath;
  const left = -(across >> 1) + lean;

  const leg = (c: Ramp, back: boolean, hx: number, foot: Foot) => {
    const [fx, fy] = [foot.x, -3 - foot.up];
    const bone = (phase === null ? Math.hypot(fx - hx, fy - hip - 1) + 0.12 : long - 2.4) / 2;
    const [kx, ky] = joint(hx, hip + 1, fx, fy, bone, bone, 1);
    if (look.bare) limbs.shank(sheet, { hip: [hx, hip + 1], knee: [kx, ky], foot: [fx, fy], skin: c, w: Math.min(3, thick), sock: look.socks ? ramp(look.socks) : undefined });
    else {
      // Flat cloth with no folds in it: a thigh, and a shin a pixel narrower.
      sheet.limb(thick, c, hx, hip + 1, kx, ky);
      sheet.limb(thick - 1, c, kx, ky, fx, fy);
      sheet.join();
    }
    shoe(sheet, look, back ? farLeather : leather, fx, foot.up, foot.tip);
  };
  if (!p.sitting) {
    const c = look.bare ? skin : legs;
    leg(limbs.farOf(c), true, -apart + lean, far);
    leg(c, false, apart + lean, near);
    if (!look.skirt) {
      sheet.next();
      sheet.box(left + 1, hip - 1, across - 2, 4, legs);
    }
  }

  const sway = phase === null ? 0 : near.x / 5;
  const [nx, fx, sy] = [left + 2, left + across - 3, up + 4];
  type Reach = readonly [elbow: At, hand: At];
  /** Where an elbow and a hand are, from the shoulder. */
  const down = (s: number): Reach => [[-1.6 + s * 2.6, 5], [s * 6 - 0.8, 10 - Math.abs(s) * 1.4]];
  const [nearArm, farArm]: [Reach, Reach] =
    look.holds === 'drum' ? [p.arms === 'up' ? [[0, 5], [6, -1]] : [[0, 5], [6, 4]], p.arms === 'hold' ? [[3, 3], [6, -3]] : [[3, 4], [5, 2]]]
    : blown(look) ? [[[2, 5], [9, p.arms === 'up' ? -3 : -1]], [[3, 4], [7, p.arms === 'up' ? -4 : -1]]]
    : p.arms === 'up' ? [[[-5, -4], [-4, -12 - lift]], [[5, -4], [4, -12 + lift]]]
    : p.arms === 'wide' ? [[[-5, 3], [-11, 1 + lift]], [[5, 3], [11, 1 - lift]]]
    : p.arms === 'hips' ? [[[-5, 4], [0, 8]], [[5, 4], [1, 8]]]
    : p.arms === 'fold' ? [[[0, 5], [7, 4]], [[2, 5], [-4, 5]]]
    : p.arms === 'hold' ? [[[1, 5], [9 - nx, 1 - (p.talking ? lift : 0)]], p.sitting ? [[2, 4], [3, body - 6]] : phase === null ? down(0) : down(-sway)]
    : p.sitting ? [p.talking ? [[2, 4], [8, 1 - lift]] : [[0, 4], [7, body - 6]], [[2, 4], [3, body - 6]]]
    : p.talking ? [[[3, 5], [10, 2 - lift]], down(0)]
    : [down(phase === null ? 0 : -sway), down(sway)];
  const short = p.arms === 'hold' ? 1 : Math.min(1, body / 11);
  const arm = (back: boolean, [elbow, hand]: Reach, open = false) => {
    const [x, y] = [back ? fx : nx, sy];
    const [cloth, flesh] = back ? [farSleeve, farSkin] : [sleeve, skin];
    const [ex, ey, hx, hy] = [x + elbow[0] * short, y + elbow[1] * short, x + hand[0] * short, y + hand[1] * short];
    const w = look.tall < 0.5 ? 3 : wide > 1.2 ? 5 : 4;
    limbs.arm(sheet, {
      from: [x, y], elbow: [ex, ey], hand: [hx, hy], sleeve: cloth, skin: flesh, w, bare: w - 1, ends: look.rolled ? 'rolled' : 'cuff',
      trim: look.trim && !look.rolled && look.trunk !== 'jersey' ? rgb(look.trim) : undefined,
      size: 0, grip: open ? 'open' : Math.abs(hy - ey) > Math.abs(hx - ex) && hy > ey ? 'loose' : 'fist'
    });
  };
  const [handX, handY] = [Math.round(nx + nearArm[1][0]), Math.round(sy + nearArm[1][1])];
  const wood = ramp('#8a5a34');
  if (look.holds !== 'drum' && !blown(look)) arm(true, farArm);

  const line = Math.round(across * 0.36);
  if (look.skirt) {
    sheet.next();
    const pleat = ramp(...look.skirt);
    const low = p.sitting ? 1 : hip + Math.round(long * (look.hem ?? 0.56));
    // The hem goes out to whichever leg is in front, and comes along behind the other.
    const part = (low - hip) / long;
    const l = p.sitting ? -line + lean : Math.min(-line - 2, Math.min(near.x, far.x) * part - 3) + lean;
    const r = p.sitting ? line + lean : Math.max(line + 2, Math.max(near.x, far.x) * part + 3) + lean;
    const tones = limbs.tonesOf(pleat);
    const [a, b] = [-line + lean, line + 1 + lean];
    const at = (k: number, foot: boolean): number => (foot ? l + (r + 1 - l) * k : a + (b - a) * k);
    limbs.facet(sheet, tones[1], a, hip - 1, b, hip - 1, r + 1, low, l, low);
    limbs.facet(sheet, tones[0], a, hip - 1, at(0.2, false), hip - 1, at(0.26, true), low, l, low);
    limbs.facet(sheet, tones[3], at(0.8, false), hip - 1, b, hip - 1, r + 1, low, at(0.76, true), low);
    // Folds open on the way down, each dark on the side away from the light.
    for (const k of [0.36, 0.62]) {
      limbs.facet(sheet, tones[3], at(k, false), hip + 1, at(k, false) + 1, hip + 1, at(k, true) + 2, low, at(k, true) - 0.4, low);
      if (low - hip > 7) limbs.crease(sheet, tones[0], at(k, true) - 1, low - 1, at(k, true) - 1, low - 4);
    }
    sheet.box(l + 1, low - 1, r - l - 1, 1, tones[2]);
    if (look.tartan) {
      const band = rgb(look.tartan);
      for (let y = hip + 1; y < low - 1; y += 4) for (let x = Math.round(l) + 1; x < r; x++) if (Math.abs(x - lean) < line + (y - hip) * 0.4) sheet.dot(x, y, towards(band, DUSK, x > 1 ? 0.3 : 0));
    }
  }

  // The tails of a coat hang from the hip, and come along behind whichever leg has gone in front.
  if (cut.tails && !p.sitting) {
    const flare = phase === null ? 0 : Math.min(near.x, far.x) * 0.3;
    for (let j = 0; j < cut.tails; j++) {
      const row = cut.rows[cut.rows.length - cut.tails + j];
      const out = Math.round((flare * (j + 1)) / cut.tails);
      const [first, last] = [row.search(/[^.]/), row.length - 1];
      draw(sheet, trunkPaint(look), [`${row[first].repeat(-out)}${row.slice(first, last + 1)}`], left + first + out, hip + j);
      sheet.join();
    }
  }
  draw(sheet, trunkPaint(look), waist, left, up);
  if (cut.tails && !p.sitting) sheet.join();
  if (look.apron) {
    sheet.next();
    const linen = ramp(look.apron);
    sheet.taper(linen, hip - 2, -line + 2, line, p.sitting ? 1 : hip + Math.round(long * 0.5), -line + 1, line + 1);
    sheet.box(-line + 1, hip - 2, line * 2, 1, linen[2]);
  }
  if (look.trunk === 'waistcoat' && look.tartan && !p.sitting) {
    // The sporran, which is a purse and will not be told otherwise.
    sheet.next();
    sheet.box(2, hip + 1, 4, 4, ramp('#b59a7c', '#8a6a50'));
    sheet.box(2, hip + 1, 4, 1, rgb('#6a4a38'));
  }

  const playing = blown(look);
  head(sheet, look, 1 + lean + (look.stoop ?? 0), up - 1, playing ? 0 : open, shut, playing);

  if (look.holds === 'drum') {
    const [dx, dy] = [2, hip - 3];
    arm(true, farArm);
    draw(sheet, HELD.drum[1], DRUM, dx, dy);
    // A stick to each hand, and never both down together.
    const pale = rgb('#f0d9a8');
    const stick = (x: number, y: number, high: boolean) => sheet.limb(1, [pale, pale, pale], x, y, x + 6, high ? y - 5 : y + 2);
    stick(fx + farArm[1][0], sy + farArm[1][1], p.arms === 'hold');
    arm(false, nearArm);
    stick(handX + 1, handY, p.arms === 'up');
  } else if (playing) {
    arm(true, farArm);
    const tilt = p.arms === 'up' ? 3 : 7;
    const [rows, paint] = look.holds === 'brolly' ? HELD.brolly : HELD.horn;
    draw(sheet, paint, rows, 8, up - 5, i => Math.floor(i / tilt));
    arm(false, nearArm);
  } else if (look.holds === 'glass' && (p.arms === 'hold' || p.arms === 'up') && phase === null) {
    draw(sheet, HELD.glass[1], GLASS, handX, handY - 4);
    arm(false, nearArm);
  } else if ((look.holds === 'bread' || look.holds === 'pennant') && p.arms === 'hold') {
    const [rows, paint] = HELD[look.holds];
    draw(sheet, paint, rows, handX - (look.holds === 'bread' ? 2 : 0), handY - rows.length + (look.holds === 'bread' ? 0 : 3));
    arm(false, nearArm);
  } else if (look.holds === 'stick' && !p.talking && (p.arms ?? 'down') === 'down' && !p.sitting) {
    sheet.limb(2, wood, handX + 1, handY - 1, handX + 2 + sway, -1);
    arm(false, nearArm);
  } else arm(false, nearArm, !!p.talking && p.arms !== 'fold' && p.arms !== 'hips');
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
