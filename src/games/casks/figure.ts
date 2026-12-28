/**
 * Anybody with two legs, a pixel at a time. The head is a drawing (`faces.ts`);
 * the rest is posed from joints on a small grid, where every limb keeps to
 * itself, so that the light can be put down its left side and the dark down its
 * right by rule, and a line of ink drawn round the lot. A pose is made once and
 * kept, and there are enough of them for a walk to be smooth.
 */
import { FACES, HATS, type Face } from './faces';
import { inkOf, paintOf } from './pixels';

export interface Look {
  /** How much of a grown man there is, as part of the size he is drawn at. */
  tall: number;
  wide?: number;
  top: [string, string];
  legs: [string, string];
  /** A skirt or a kilt. */
  skirt?: [string, string];
  tartan?: string;
  apron?: string;
  sash?: string;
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
}

export interface Pose {
  face?: 1 | -1;
  talking?: boolean;
  clock: number;
  arms?: 'down' | 'fold' | 'hips' | 'up' | 'hold';
  stride?: number;
  /** Cut off at the hip, for whoever is behind something. */
  sitting?: boolean;
  /** Paco, and what he has on and about him. */
  paco?: { casks: number; boot: boolean; sand: boolean; aloft: boolean };
}

export interface Picture {
  canvas: HTMLCanvasElement;
  /** The pixel that stands on the ground, between the feet. */
  ox: number;
  oy: number;
}

type Paint = readonly [number, number, number];
/** Light, middling and dark. */
type Ramp = readonly [Paint, Paint, Paint];

const GW = 72;
const GH = 84;
const OX = 36;
const OY = 78;

const rgb = (c: string): Paint => paintOf(c).slice(0, 3) as unknown as Paint;
const towards = (a: Paint, b: Paint, k: number): Paint => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const SUN: Paint = [255, 240, 205];
const DUSK: Paint = [52, 26, 70];
const ramp = (light: string, dark = light): Ramp => {
  const [a, b] = [rgb(light), rgb(dark)];
  return [towards(a, SUN, 0.34), a, dark === light ? towards(a, DUSK, 0.36) : towards(b, DUSK, 0.12)];
};

class Sheet {
  readonly part = new Uint8Array(GW * GH);
  readonly color: (Ramp | Paint | null)[] = new Array(GW * GH).fill(null);
  private n = 0;
  constructor(private readonly face: 1 | -1) {}

  /** Starts another limb, which is lit by itself. */
  next(): void {
    this.n++;
  }

  dot(x: number, y: number, c: Ramp | Paint): void {
    const gx = OX + (this.face > 0 ? Math.round(x) : -1 - Math.round(x));
    const gy = OY - 1 + Math.round(y);
    if (gx < 1 || gy < 1 || gx >= GW - 1 || gy >= GH - 1) return;
    this.part[gy * GW + gx] = this.n;
    this.color[gy * GW + gx] = c;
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
    for (let i = GW; i < GW * (GH - 1); i++) {
      if (this.color[i]) put(i, shade(i));
      else {
        const by = [i + GW, i + 1, i - 1, i - GW].find(j => this.color[j]);
        if (by !== undefined) put(i, inkOf(...shade(by)));
      }
    }
    c.putImageData(image, 0, 0);
    return { canvas, ox: OX, oy: OY };
  }
}

const EYE: Paint = [255, 253, 246];
const INK: Paint = [38, 26, 46];

function head(sheet: Sheet, look: Look, x: number, y: number, open: number, shut: boolean): void {
  const rows = FACES[look.face].map(r => [...r]);
  if (look.hat) HATS[look.hat].forEach((r, j) => (rows[j] = [...r]));
  // A mouth is opened downwards, over the chin.
  if (open) {
    for (let j = rows.length - 1; j >= 0; j--) {
      const lips = rows[j].map((c, i) => (c === 'm' || (c === 'r' && look.face === 'dolors') ? i : -1)).filter(i => i >= 0);
      if (lips.length < 3) continue;
      for (let q = 0; q <= open; q++) for (const i of lips.slice(q === open ? 1 : 0, q === open ? -1 : undefined)) if (rows[j + q]?.[i] && rows[j + q][i] !== '.') rows[j + q][i] = q === open && open > 1 ? 'T' : 'M';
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
  const [skinLight, skinDark] = (look.skin ?? ['#e9b48c', '#c98d68']).map(rgb);
  const hair = ramp(look.hair);
  const beard = ramp(look.beard ?? look.hair);
  const hat = ramp(look.hatColour ?? '#33405a');
  const paint: Record<string, Paint> = {
    S: towards(skinLight, SUN, 0.18), s: skinLight, d: skinDark, n: towards(skinLight, SUN, 0.5), p: towards(skinLight, [226, 92, 84], 0.42), r: towards(skinLight, [202, 40, 58], 0.8),
    t: towards(skinLight, [74, 70, 92], 0.42), H: hair[0], h: hair[1], D: hair[2], b: hair[2], B: towards(beard[1], SUN, 0.3), c: beard[1], w: EYE, k: INK, g: [58, 44, 66],
    m: towards(skinDark, INK, 0.62), M: [88, 24, 40], T: [214, 92, 92], 1: hat[0], 2: hat[1], 3: hat[2], 4: rgb(look.band ?? '#d9443f')
  };
  sheet.next();
  const left = Math.round(x - rows[0].length / 2);
  rows.forEach((row, j) => row.forEach((c, i) => c !== '.' && sheet.dot(left + i, y - rows.length + 1 + j, paint[c])));
}

const PHASES = 16;

function build(look: Look, p: Pose, phase: number | null, lift: number, open: number, shut: boolean, breath: number): Picture {
  const sheet = new Sheet(p.face ?? 1);
  const paco = p.paco;
  const k = look.tall / 2;
  const w = look.wide ?? 1;
  const top = ramp(...look.top);
  const legs = ramp(...look.legs);
  const back = ramp(look.legs[1]);
  const sleeve = ramp(look.top[1]);
  const skin = ramp(...(look.skin ?? ['#e9b48c', '#c98d68']));
  const shoe = ramp(look.shoes ?? '#4a3630');
  const thigh = Math.max(3, Math.round(11 * k * Math.sqrt(w))) + (paco && paco.casks > 1 ? 1 : 0);
  const arm = Math.max(2, Math.round(9 * k * Math.sqrt(w)));
  const long = Math.round(46 * k);
  const body = Math.round(33 * k);
  const half = 14.5 * k * w;
  const turn = phase === null ? 0 : (phase / PHASES) * Math.PI * 2;
  const swing = phase === null ? 0 : Math.sin(turn);
  const bob = phase === null ? 0 : Math.round(Math.abs(Math.cos(turn)) * 1.4);
  const hip = p.sitting ? 0 : paco?.sand ? -6 : -long - bob;
  const shoulder = hip - body - breath;

  const foot = (x: number, y: number, side: 0 | 1) => {
    sheet.next();
    const [fx, fy] = [Math.round(x), Math.round(y)];
    if (!paco) return sheet.box(fx - 1, fy - 1, thigh + 1, 2, shoe);
    if (side === 1) {
      sheet.box(fx - 2, fy - 2, 7, 2, ramp('#8a5230'));
      sheet.box(fx - 2, fy, 8, 1, rgb('#4e2d19'));
    } else if (paco.boot) {
      sheet.box(fx - 2, fy - 7, 5, 6, ramp('#4a9c58', '#2f6b3c'));
      sheet.box(fx - 2, fy - 2, 8, 2, ramp('#4a9c58', '#2f6b3c'));
      sheet.box(fx - 2, fy, 8, 1, rgb('#e8dfc9'));
    } else {
      sheet.box(fx - 2, fy - 2, 7, 2, skin);
      sheet.box(fx - 1, fy, 7, 1, skin[1]);
      sheet.dot(fx + 5, fy, skin[2]);
    }
  };
  /** One leg: 0 is the far one, 1 the near one. */
  const leg = (side: 0 | 1) => {
    const s = side ? 1 : -1;
    const c = look.skirt && !paco ? (side ? legs : back) : side ? legs : back;
    const reach = s * swing * 9 * k * 1.7;
    const up = phase === null ? 0 : Math.max(0, s * Math.cos(turn)) * 3.4;
    const fx = s * 5.5 * k * w * 0.9 + reach;
    const from = s * half * 0.42;
    const knee = [(from + fx) / 2 + (phase === null ? 0.4 : 1 + up * 0.7), hip / 2 - up * 0.4];
    sheet.limb(thigh, c, from, hip + thigh / 2 - 1, knee[0], knee[1], fx, -3 - up);
    foot(fx, -up, side);
  };
  if (paco?.sand) {
    sheet.limb(thigh, back, 0, hip + 1, 12, -7, 20, -2);
    foot(23, 0, 0);
    sheet.limb(thigh + 1, legs, 0, hip + 2, 13, -4, 23, -1);
    foot(26, 0, 1);
  } else if (!p.sitting) {
    leg(0);
    leg(1);
    if (paco && paco.casks) {
      // Four hundred litres of nothing to see here.
      sheet.next();
      sheet.taper(back, hip + 3, -half - 2, 0, hip + 11, -half - 2, 0);
      if (paco.casks > 1) {
        sheet.next();
        sheet.taper(legs, hip + 3, 0, half + 3, hip + 11, 0, half + 3);
        for (const dy of [5, 9]) sheet.box(1, hip + dy, Math.round(half) + 1, 1, legs[2]);
      }
    }
  }

  const reach = (side: 0 | 1): number[] => {
    const s = side ? 1 : -1;
    const x0 = s * (half - arm / 2 + 0.5);
    const y0 = shoulder + arm / 2 + 1;
    const at = (...pts: number[]) => [x0, y0, ...pts.map((v, i) => (i % 2 ? shoulder + v * k : v * k * (0.6 + 0.4 * w)))];
    if (paco?.aloft) return at(s * 8 + 14, -8, 24, -20 - side * 6);
    if (p.arms === 'up') return at(s * 22, -10, s * 17, -34 - lift * 2 * s);
    if (p.arms === 'hips') return at(s * 29, 16, s * 15, 32);
    if (p.arms === 'fold') return at(s * 17, 17, -s * 4, 17 + side * 5);
    if (side && (p.arms === 'hold' || p.talking) && !paco?.sand) return at(21, 17, 30, 9 - lift * 3);
    return at(s * 17 - s * swing * 7, 17, s * 14 - s * swing * 17, 33);
  };
  const hand = (pts: number[], size = arm) => {
    sheet.next();
    const [x, y] = pts.slice(-2);
    sheet.box(Math.round(x - (size - 1) / 2), Math.round(y - (size - 1) / 2), size, size, skin);
  };
  const far = reach(0);
  sheet.limb(arm, sleeve, ...far);
  if (p.arms !== 'fold') hand(far);

  // The trunk, and what is worn round it.
  sheet.next();
  const waist = look.skirt ? half * 0.92 : half * 1.04;
  sheet.box(-Math.round(half) + 1, shoulder, Math.round(half) * 2 - 2, 1, top);
  sheet.taper(top, shoulder + 1, -half, half, hip + 2, -waist, waist);
  if (look.hoops) for (let y = shoulder + 3; y < hip + 1; y += paco ? 3 : 4) for (let x = -Math.round(waist); x < Math.round(waist); x++) sheet.dot(x, y, towards(rgb(look.hoops), DUSK, x > waist - 3 ? 0.28 : 0));
  if (look.buttons) for (let y = shoulder + 3; y < hip; y += 4) sheet.dot(1, y, rgb(look.buttons));
  if (paco) {
    // Half of it is tucked in.
    sheet.box(-Math.round(half), hip + 1, Math.round(half), 3, top);
    sheet.box(1, hip + 1, Math.round(half), 1, rgb('#3a2c28'));
    sheet.box(1, shoulder, 3, 2, skin[1]);
  }
  if (look.skirt) {
    sheet.next();
    const low = p.sitting ? 2 : hip + long * 0.56;
    const pleat = ramp(...look.skirt);
    sheet.taper(pleat, hip, -waist, waist, low, -half * 1.34, half * 1.34);
    if (look.tartan) {
      const line = rgb(look.tartan);
      for (let y = hip + 2; y < low - 1; y += 4) for (let x = -Math.round(waist); x < Math.round(waist); x++) sheet.dot(x, y, towards(line, DUSK, x > 1 ? 0.3 : 0));
      for (let x = -Math.round(waist) + 2; x < waist; x += 4) for (let y = hip + 1; y < low; y++) sheet.dot(x, y, towards(pleat[2], line, (y - hip) % 4 === 2 ? 1 : 0.2));
    }
  }
  if (look.sash) {
    sheet.next();
    sheet.box(-Math.round(waist), hip - 2, Math.round(waist) * 2, 4, ramp(look.sash));
  }
  if (look.apron) {
    sheet.next();
    const cloth = ramp(look.apron);
    sheet.taper(cloth, shoulder + Math.round(9 * k), -half * 0.5, half * 0.72, p.sitting ? 2 : hip + long * 0.4, -half * 0.62, half * 0.9);
    sheet.box(-Math.round(half * 0.5), shoulder, 1, Math.round(9 * k), cloth[1]);
    sheet.box(Math.round(half * 0.72) - 1, shoulder, 1, Math.round(9 * k), cloth[2]);
  }
  head(sheet, look, paco ? 1.5 : 1, shoulder + 1, open, shut);
  const near = reach(1);
  sheet.limb(arm, top, ...near);
  hand(near);
  return sheet.finish();
}

const names = new WeakMap<Look, number>();
let named = 0;
const kept = new Map<string, Picture>();

/** Somebody, in the nearest pose there is a picture of. Whoever is drawn needs a `Look` that is made once, since it is known by. */
export function figure(look: Look, p: Pose): Picture {
  if (!names.has(look)) names.set(look, ++named);
  // Moves their blinking apart from everybody else's.
  const who = names.get(look)! * 1.7;
  const phase = p.stride === undefined ? null : ((Math.round((p.stride / (Math.PI * 2)) * PHASES) % PHASES) + PHASES) % PHASES;
  const lift = p.talking ? Math.round(Math.sin(p.clock * 5 + who) * 1.5) : 0;
  const sound = p.talking ? Math.abs(Math.sin(p.clock * 13)) * 0.7 + Math.abs(Math.sin(p.clock * 7.3)) * 0.3 : 0;
  const open = sound > 0.62 ? 2 : sound > 0.25 ? 1 : 0;
  const shut = Math.sin(p.clock * 1.6 + who) > 0.985 || (!!p.paco?.sand && !p.talking);
  const breath = phase === null && Math.sin(p.clock * 1.9 + who) > 0.2 ? 1 : 0;
  const key = [names.get(look), p.face ?? 1, phase, lift, open, +shut, breath, p.arms, +!!p.talking, +!!p.sitting, p.paco && Object.values(p.paco).map(Number).join('')].join();
  let picture = kept.get(key);
  if (!picture) {
    if (kept.size > 1500) kept.clear();
    kept.set(key, (picture = build(look, p, phase, lift, open, shut, breath)));
  }
  return picture;
}
