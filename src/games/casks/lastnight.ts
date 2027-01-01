/**
 * Last night, as the people who were there have it: seven pictures of the same
 * places by lantern light, with Fernando in the flesh in the middle of each.
 * What stands still is painted in the colours of the day and lit again, and is
 * kept for two of them at most.
 */
import { hash01 } from '../engine';
import { glow, leaves, masonry, oval, poly, slab, stroke, words, type Ctx } from './brush';
import { dimly } from './dimly';
import { drawFernando, type Stance } from './fernando';
import { harbour } from './harbour';
import { bar, fire, limelight, pubRoom } from './inside';
import { CAST, drawDonkey, drawHat, passer, person, type Look } from './people';
import { PIXEL, stamp, weave, within } from './pixels';
import { H, W } from './places';
import { drawBooth, drawFisher, SEAT } from './quayside';
import { GERALD } from './gerald';
import { square } from './square';
import { NIGHTS, type Night, type Story } from './story';
import { widower } from './widower';
import { drawUpright, type Upright } from './donkey';
import { fill, mix, picture, shades } from './tones';
import { beam } from './weather';

const PW = W / 2;
const PH = H / 2;

/** What is happening, for a scene: seconds into the line, whether he is speaking, and the time for whatever sways. */
interface Moment {
  age: number;
  talking: boolean;
  clock: number;
  still: boolean;
}

interface Scene {
  /** The left edge of the picture, in the place it is of. */
  from: number;
  /** What stands still, a step to a frame. */
  steps: readonly ((c: Ctx) => void)[];
  /** Everybody, in the units of the place. */
  draw: (c: Ctx, m: Moment) => void;
  /** Over his hat, where his words go. */
  head: (age: number) => readonly [number, number];
}

// ------------------------------------------------------------- the light

/** A light in the picture: where, how far it goes and how strong it is where it starts. In pixels. */
type Lamp = readonly [x: number, y: number, r: number, k?: number];
/** What a window looks like from outside when somebody is in: those keep their colour. */
const WARM = new Set(['#f2b255', '#ffdc88', '#d08643', '#ffcf6b', '#ffe7a8', '#f6bf62', '#ffeab0', '#fff0c4', '#f0b050', '#ffe09a', '#ffd98a', '#fff8d8', '#ffeea8', '#fffff0'].map(c => parseInt(c.slice(1), 16)));
const NIGHT = [0.3, 0.36, 0.62, 10, 12, 40] as const;
const LIT = [1.02, 0.86, 0.66, 10, 4, 0] as const;
const RINGS = 5;

/** Puts the day out and the lamps on, in rings with hard edges, so that what was flat stays flat. */
export function relight(c: Ctx, lamps: readonly Lamp[], least = 0): void {
  const { width: w, height: h } = c.canvas;
  const image = c.getImageData(0, 0, w, h);
  const d = image.data;
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      if (!d[i + 3] || WARM.has((d[i] << 16) | (d[i + 1] << 8) | d[i + 2])) continue;
      let k = least;
      for (const [lx, ly, r, much = 1] of lamps) k = Math.max(k, much * (1 - Math.hypot(x - lx, (y - ly) * 1.25) / r));
      const q = Math.min(1, Math.max(0, Math.ceil(k * RINGS + (k > 0 ? weave(x, y) * 0.6 : 0))) / RINGS);
      for (let j = 0; j < 3; j++) d[i + j] = d[i + j] * (NIGHT[j] + (LIT[j] - NIGHT[j]) * q) + NIGHT[j + 3] + (LIT[j + 3] - NIGHT[j + 3]) * q;
    }
  }
  c.putImageData(image, 0, 0);
}

/** Paints behind whatever is there already. */
function behind(c: Ctx, paint: () => void): void {
  c.save();
  c.globalCompositeOperation = 'destination-over';
  paint();
  c.restore();
}

const SKY = shades(7, '#0f1a44', '#1c2f66', '#35548c', '#6583a8');
/** The whole sky in front of itself: what is nearest first, since each thing goes behind the last. */
function sky(c: Ctx, [mx, my, r]: readonly [number, number, number], horizon: number, salt: number): void {
  behind(c, () => {
    for (const [x, y, q] of [[-0.3, -0.25, 0.2], [0.28, 0.3, 0.26], [0.1, -0.5, 0.12], [-0.42, 0.34, 0.13], [0.5, -0.12, 0.1]]) oval(c, '#e2d6b4', mx + x * r, my + y * r, q * r);
    oval(c, '#fffbe6', mx - r * 0.08, my - r * 0.08, r * 0.9);
    oval(c, '#efe4c2', mx, my, r);
    fill(c, 0, 0, PW, horizon >> 1, (x, y) => {
      if (Math.hypot(x * 2 - mx, y * 2 - my) < r + 9) return null;
      const n = hash01(x + salt, y * 1.7);
      return n > 0.9985 ? '#fff6d8' : n > 0.9965 ? '#8ea6d0' : null;
    });
    fill(c, 0, 0, PW, horizon >> 1, (x, y) => {
      const far = Math.hypot(x * 2 - mx, y * 2 - my) - r;
      return SKY(((y * 2) / horizon) ** 1.2 * 0.86 + 0.34 * Math.max(0, 1 - Math.max(0, far) / 74) ** 1.6 + weave(x, y) * 0.13);
    });
  });
}

/** The sea under it, and the road the moon lays on that. */
function water(c: Ctx, mx: number, horizon: number): void {
  behind(c, () => {
    for (let y = 1; y < 46; y++) {
      const half = 5 + y * 0.9;
      for (let i = 0; i < 4; i++) {
        const k = hash01(i + y * 9, 71) + hash01(i + y * 9, 73) - 1;
        if (hash01(i + y * 9, 75) > 0.4) slab(c, Math.abs(k) < 0.4 ? '#fff3cc' : '#9db4d0', mx + k * half * 2, horizon + y * 2, 4 + Math.round(hash01(i, y) * (y / 5)) * 2, 2);
      }
      for (let i = 0; i < 5; i++) if (hash01(i + y * 13, 77) > 0.66) slab(c, y % 3 ? '#2c4a80' : '#4a6da0', hash01(i + y * 13, 79) * W, horizon + y * 2, 10 + y, 2);
    }
    slab(c, '#46689c', 0, horizon, W, 4);
    slab(c, '#1f376e', 0, horizon, W, 120);
  });
}

/** Paper lanterns on a string, lit. */
const PAPER = ['#ff8f5a', '#ffd35c', '#e85a5a', '#8fd06a', '#ffb0c4'];
function lanterns(c: Ctx, x: number, y: number, w: number, drop: number, n: number, first = 0): void {
  const dip = (k: number) => y + Math.sin(k * Math.PI) * drop;
  const line: number[] = [];
  for (let i = 0; i <= n * 2; i++) line.push(x + (w * i) / (n * 2), dip(i / (n * 2)));
  stroke(c, '#0d1230', 1, ...line);
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    const [lx, ly] = [Math.round((x + w * k) / 2) * 2, Math.round(dip(k) / 2) * 2 + 10];
    const color = PAPER[(i + first) % PAPER.length];
    glow(c, lx, ly, 26, '255,190,110');
    slab(c, '#0d1230', lx - 2, ly - 10, 4, 4);
    oval(c, '#0d1230', lx, ly, 9, 8);
    oval(c, color, lx, ly, 7, 6);
    oval(c, mix(color, '#fff8dc', 0.6), lx - 1, ly - 1, 4, 5);
    slab(c, '#0d1230', lx - 2, ly + 7, 4, 2);
  }
}

/** Clapping, out of time with whoever is next. */
function claps(c: Ctx, x: number, y: number, i: number, face: 1 | -1, t: number): void {
  const beat = Math.floor(t * 4 + i * 0.7) % 8;
  person(c, x, y, passer(i), { face, clock: t, arms: beat === 7 ? 'up' : beat % 2 ? 'fold' : 'hold', talking: beat === 7 });
}

/** A note on its way up. */
function notes(c: Ctx, x: number, y: number, t: number, n: number, colors: readonly string[]): void {
  for (let i = 0; i < n; i++) {
    const k = (t * 0.4 + i / n) % 1;
    if (k < 0.06 || k > 0.94) continue;
    const [nx, ny] = [x + (i - (n - 1) / 2) * 26 + Math.sin(k * 6 + i) * 8, y - k * 54];
    for (const [d, color] of [[2, '#1a1334'], [0, colors[i % colors.length]]] as const) picture(c, i % 2 ? '.kkkk .k..k .k..k kk.kk kk.kk' : '..kk. ..k.k ..k.. kkk.. kkk..', { k: color }, nx + d, ny + d);
  }
}

/** Tears, down both cheeks and off the chin. */
function weeps(c: Ctx, x: number, y: number, t: number, i: number, far = 44): void {
  for (const [side, off] of [[-1, 0], [1, 0.5]]) {
    const k = (t * 0.9 + off + i * 0.31) % 1;
    slab(c, '#a8dcf0', x + side * 6, y, 2, 6);
    slab(c, '#e8fbff', x + side * 6, y + 4 + k * k * far, 2, 4);
  }
}

const shifted = (from: number, paint: (c: Ctx) => void) => (c: Ctx): void => {
  c.save();
  c.translate(-from, 0);
  paint(c);
  c.restore();
};

// ------------------------------------------------------------ the scenes

const WALKS: readonly Stance[] = [0, 1, 2, 3].map(i => ({
  near: [[7, 0], [1, 0], [-6, 1], [0, 4]][i] as [number, number], far: [[-6, 1], [0, 4], [7, 0], [1, 0]][i] as [number, number], hip: i % 2 ? -16 : -15, lean: 1, glass: 'near' as const,
  nearArm: [[-6, 2], [-11, -4]], farArm: [[6, 1 + (i % 2)], [12, -4]], open: 'far' as const
}));

const FISHER = 690;
/** When he gets up from one friend, and when he has got to the next. */
const [RISES, THERE] = [2.4, 3.8];
const fisherAt = (age: number): number => 862 + (1014 - 862) * Math.min(1, Math.max(0, (age - RISES) / (THERE - RISES)));

/** The pub's window from the street: what is behind the glass is lit already. */
function night(c: Ctx): void {
  const inside = c.getImageData(80, 37, 158, 91);
  relight(c, [[159, 84, 150, 0.95], [159, 176, 100, 0.8]]);
  c.putImageData(inside, 80, 37);
}

const [SQUARE, PUB] = [552, 330];
/** Moves the paper along, and leaves it to whoever asked to put it back. */
function shift(c: Ctx, from: number): Ctx {
  c.save();
  c.translate(-from, 0);
  return c;
}

/** Nobody had bought him a drink for a long time. */
const LONELY: Look = { own: widower, tall: 0.8, wide: 1 };
/** And on his feet, later on, in the same suit. */
const DANCES = {
  tall: 0.68, wide: 1.05, trunk: 'coat', top: ['#4e5a7c', '#2e3450'], under: '#f6efe2', legs: ['#454c68', '#292c44'], shoes: '#2a1c28', hair: '#f4eee8', beard: '#f4eee8', face: 'oldbeard', skin: ['#f3c3a2', '#d99a7c']
} as const satisfies Look;

/** A small table, two glasses and what is left of a candle. */
function table(c: Ctx, x: number, y: number, t: number): void {
  oval(c, 'rgba(12,8,24,0.4)', x, y, 30, 5);
  slab(c, '#2a1626', x - 5, y - 24, 10, 24);
  slab(c, '#8b6545', x - 3, y - 24, 2, 22);
  oval(c, '#2a1626', x, y - 24, 34, 8);
  oval(c, '#7d5838', x, y - 24, 32, 6);
  oval(c, '#c08a54', x, y - 26, 32, 6);
  for (const dx of [-20]) {
    slab(c, '#2a1626', x + dx - 2, y - 42, 12, 16);
    slab(c, '#eda63c', x + dx, y - 36, 8, 8);
    slab(c, '#fff8e4', x + dx, y - 40, 8, 4);
  }
  slab(c, '#2a1626', x - 5, y - 36, 10, 10);
  slab(c, '#f1e6cc', x - 3, y - 36, 6, 8);
  glow(c, x, y - 42, 40, '255,206,120');
  poly(c, '#ffb03c', x - 3, y - 38, x + Math.round(Math.sin(t * 7)) * 1.4, y - 50, x + 3, y - 38);
  slab(c, '#fff3b8', x - 1, y - 42, 2, 4);
}

function stool(c: Ctx, x: number, y: number): void {
  for (const dx of [-9, 7]) slab(c, '#2a1626', x + dx - 1, y - 20, 5, 21);
  for (const dx of [-9, 7]) slab(c, '#7d5838', x + dx, y - 20, 2, 19);
  slab(c, '#2a1626', x - 14, y - 25, 28, 7);
  slab(c, '#a87c52', x - 12, y - 24, 24, 4);
}

/** Everybody who had been sitting on their own, hand in hand, with him at the front of them. */
const ALONE = [4, 7, 0, 11, 5];
const [ROUND, DEEP] = [104, 24];
/** Where he has got to on the way round: at the front when he starts to speak. */
const round = (age: number): number => 2.2 - age * 0.32;
function ring(c: Ctx, t: number, age: number, talking: boolean, clock: number): void {
  const n = ALONE.length + 2;
  const all = Array.from({ length: n }, (_, i) => {
    const a = round(age) - (i / n) * Math.PI * 2;
    return { i, x: 482 + Math.cos(a) * ROUND, y: 306 + Math.sin(a) * DEEP, face: (Math.sin(a) > 0 ? 1 : -1) as 1 | -1 };
  });
  for (const { i, x, y, face } of [...all].sort((p, q) => p.y - q.y)) {
    const up = Math.floor(t * 4 + i) % 2;
    if (i === 0) drawFernando(c, x, y - up * 2, { face, near: [5, up * 3], far: [-4, 0], glass: 'far', farArm: [[5, -4], [9, -12]], nearArm: [[-7, 3], [-14, 2]], lean: 1 }, talking, clock);
    else person(c, x, y - up * 2, i === n - 1 ? DANCES : passer(ALONE[i - 1]), { face, clock: t, arms: 'wide', stride: t * 5 + i });
  }
}

/** What the light from it falls on, and how long he gets before it does. */
let litUp: HTMLCanvasElement | null = null;
const WAKES = 1;
/** The window half way up the steeple's neighbour, before and after. */
function bedroom(c: Ctx, lit: boolean, t: number): void {
  const [x, y, w, h] = [426, 126, 128, 116];
  if (lit) for (const r of [150, 110]) glow(c, x + w / 2, y + h / 2, r, '255,190,100');
  within(c, x, y, w, h, () => {
    slab(c, lit ? '#f6bf62' : '#1a2350', x, y, w, h);
    if (lit) {
      for (let i = 0; i < 7; i++) slab(c, '#edac4e', x + 6 + i * 20, y, 4, h);
      slab(c, '#d98a3c', x, y, w, 8);
      // What she would sooner be up, on the wall.
      slab(c, '#7a4636', x + 84, y + 20, 32, 40);
      slab(c, '#8fc4dc', x + 88, y + 24, 24, 32);
      poly(c, '#6a5a7c', x + 88, y + 56, x + 100, y + 28, x + 112, y + 56);
    }
    slab(c, lit ? '#8a4a34' : '#141a40', x + 6, y + 46, 58, 70, 4);
    slab(c, lit ? '#a96240' : '#1c2550', x + 10, y + 50, 50, 66, 4);
    slab(c, lit ? '#fff6e0' : '#4c5c94', x + 14, y + 60, 44, 30, 4);
    slab(c, lit ? '#dccbb8' : '#3a487e', x + 14, y + 84, 44, 6);
  });
  within(c, x, y, w, h, () => {
    if (lit) person(c, x + 50, y + 94, CAST.nuria, { face: -1, clock: t, sitting: true, arms: 'down', talking: false });
    else {
      oval(c, '#4c5c94', x + 36, y + 80, 16, 9);
      oval(c, '#7d86a4', x + 32, y + 78, 14, 9);
    }
    // A blanket with squares on it, up to where she is cross.
    slab(c, lit ? '#a83c4e' : '#2a2f66', x + 4, y + 92, w, 30);
    for (let i = 0; i < 6; i++) slab(c, lit ? (i % 2 ? '#d9707a' : '#f0c45a') : '#38407c', x + 8 + i * 22, y + 92, 6, 30);
    slab(c, lit ? '#fff6e0' : '#4c5c94', x + 4, y + 90, w, 6);
  });
  // The frame in front of it all, with one side of it thrown open.
  const [pale, side, top] = lit ? ['#ffeab8', '#d09a64', '#fff6d8'] : ['#6470a4', '#464e84', '#7c88ba'];
  slab(c, pale, x - 6, y - 6, w + 12, 6);
  slab(c, pale, x - 6, y, 6, h);
  slab(c, side, x + w, y, 6, h);
  slab(c, side, x - 12, y + h, w + 24, 8);
  slab(c, top, x - 12, y + h, w + 24, 2);
}

const QUAY = 960;
/** The three steps of it, and the one at the end that nobody taught it. */
const TURNS: readonly (readonly [Upright, Stance])[] = [
  [{ near: [6, 0], far: [-6, 0], lean: 1, hold: [-20, -30], lead: [-13, -48] }, { near: [4, 0], far: [-5, 3], farArm: [[6, -1], [13, -9]], nearArm: [[4, 5], [12, 3]], lean: 0 }],
  [{ near: [9, 0], far: [-3, 5], lean: 2, hold: [-21, -30], lead: [-14, -50] }, { near: [0, 4], far: [-6, 0], farArm: [[6, -2], [12, -11]], nearArm: [[4, 5], [12, 3]], lean: -1 }],
  [{ near: [3, 4], far: [-7, 0], lean: 1, hold: [-20, -31], lead: [-13, -47] }, { near: [6, 0], far: [-2, 0], farArm: [[6, 0], [13, -8]], nearArm: [[4, 5], [12, 4]], lean: 1 }],
  [{ near: [9, 0], far: [-8, 0], lean: 7, hold: [-25, -25], lead: [-22, -34], shut: true }, { near: [10, 9], far: [-1, 0], hip: -14, farArm: [[6, -1], [12, 2]], nearArm: [[-7, 2], [-13, 6]], open: 'near', lean: -7 }]
];

export const SCENES: Record<Night, Scene> = {
  captain: {
    from: QUAY,
    steps: [
      shifted(QUAY, harbour),
      c => {
        relight(c, [[146, 152, 90, 1.05], [57, 112, 58, 1], [300, 126, 70, 1]]);
        sky(c, [112, 88, 36], 168, 21);
        water(c, 112, 168);
        glow(c, 114, 214, 46, '255,220,140');
        lanterns(c, 116, 190, 190, -12, 4);
        lanterns(c, 306, 190, 214, 18, 5, 2);
        lanterns(c, 520, 194, 160, 20, 3, 4);
      }
    ],
    draw: (c, { talking, clock, still }) => {
      const t = still ? 0 : clock;
      // One, two, three, one, two, three, and then it bends him over backwards.
      const beat = still ? 6 : Math.floor(clock * 2.6) % 9;
      const [there, his] = TURNS[beat < 6 ? beat % 3 : 3];
      const x = 1222 + (beat < 6 ? Math.round(Math.sin((beat / 6) * Math.PI * 2) * 5) * 2 : 0);
      for (const [px, i, face] of [[1016, 1, 1], [1062, 8, 1], [1106, 7, 1]] as const) claps(c, px, 300, i, face, t);
      drawBooth(c, null, [t, t], false);
      drawUpright(c, x + 22, 322, there, false, clock);
      drawFernando(c, x - 30, 322, his, talking, clock);
      for (const [px, i] of [[1428, 2], [1476, 5]] as const) claps(c, px, 312, i, -1, t + 0.4);
      notes(c, x, 176, t, 3, ['#ffd35c', '#ffb0c4', '#9fd8ee']);
    },
    head: () => [1184, 158]
  },
  fisher: {
    from: FISHER,
    steps: [
      shifted(FISHER, harbour),
      c => {
        relight(c, [[39, 112, 58, 1], [163, 112, 62, 1], [106, 128, 58, 0.9], [191, 130, 52, 0.9]]);
        sky(c, [470, 84, 32], 168, 3);
        water(c, 470, 168);
        for (const x of [78, 326]) glow(c, x, 214, 46, '255,220,140');
        lanterns(c, 78, 196, 248, 26, 6);
        lanterns(c, 326, 196, 330, -14, 7, 3);
      }
    ],
    draw: (c, { age, talking, clock, still }) => {
      const at = still ? 9 : age;
      const x = fisherAt(at);
      beam(c, clock, 865, 104);
      if (at < RISES) {
        drawFernando(c, x, 304, { farArm: [[7, 0], [17, 3]], nearArm: [[-6, 2], [-10, -5 - (Math.floor(clock * 3) % 2)]], glass: 'near', lean: 2, near: [4, 0], far: [-3, 0] }, talking, clock);
        drawFisher(c, SEAT, 300, 'still', false, clock, 1, null);
        // His hand, on the far side of the old man.
        slab(c, '#3a1c22', SEAT + 9, 246, 9, 10);
        slab(c, '#cf9470', SEAT + 10, 248, 6, 6);
        return;
      }
      drawFisher(c, SEAT, 300, 'still', false, clock, 1, null);
      if (at < THERE) drawFernando(c, x, 308, WALKS[Math.floor(at * 9) % 4], talking, clock);
      else {
        const pat = still ? 0 : Math.floor(clock * 4) % 2;
        drawFernando(c, x, 304, { hip: -10, near: [7, 0], far: [-5, 0], lean: 1, hat: 'off', farArm: [[9, 5], [20, 7 - pat]], nearArm: [[-6, 2], [-11, -4]], glass: 'near' }, talking, clock);
        // It has his hat on, as a best friend would.
        drawHat(c, 1078, 266, null);
      }
    },
    head: age => [fisherAt(age), age > THERE ? 206 : 170]
  },
  hamish: {
    from: SQUARE,
    steps: [
      shifted(SQUARE, square),
      c => {
        relight(c, [[160, 150, 96, 1], [224, 112, 56, 1], [90, 128, 50, 0.7], [272, 128, 44, 0.8]]);
        sky(c, [314, 112, 54], 330, 9);
        glow(c, 448, 212, 46, '255,220,140');
        lanterns(c, 0, 158, 200, 24, 4);
        lanterns(c, 430, 150, 210, 26, 5, 2);
      }
    ],
    draw: (c, { talking, clock, still }) => {
      const t = still ? 0 : clock;
      // Everybody is crying, and nobody would have missed it.
      for (const [x, i, face] of [[648, 8, 1], [698, 1, 1], [1010, 2, -1], [1062, 4, -1], [1118, 6, -1]] as const) {
        person(c, x, 300, passer(i), { face, clock: t, arms: 'fold' });
      }
      person(c, 750, 304, CAST.piper, { face: 1, clock: t, arms: 'hold', stride: t * 2 });
      person(c, 964, 306, CAST.horn, { face: -1, clock: t, arms: 'up' });
      const sway = still ? 0 : Math.round(Math.sin(clock * 1.6)) * 2;
      const x = 866 + sway;
      const him: Stance = {
        hip: -16, near: [10, 5], far: [-8, 5], astride: true, crying: true, open: 'both', farArm: [[7, -3], [13, -9 - (Math.floor(t * 3) % 2)]], nearArm: [[-7, -2], [-12, -8 + (Math.floor(t * 3) % 2)]]
      };
      drawFernando(c, x, 222, { ...him, only: 'rest' }, talking, clock);
      person(c, x, 306, CAST.hamish, { face: 1, clock: t, arms: 'up' });
      // His thighs go either side of Hamish's ears, and not over his face.
      for (const [left, top, wide] of [[x - 60, 130, 43], [x + 17, 130, 43], [x - 17, 214, 34]]) within(c, left, top, wide, 320 - top, () => drawFernando(c, x, 222, { ...him, only: 'legs' }, false, 0));
      for (const [i, [tx, ty]] of [[652, 236], [702, 236], [754, 226], [962, 236], [1006, 236], [1058, 240], [1114, 240], [x + 2, 232]].entries()) weeps(c, tx, ty, t, i + 1, 34);
    },
    head: () => [880, 78]
  },
  regular: {
    from: 0,
    steps: [
      pubRoom,
      c => {
        relight(c, [[154, 136, 66, 1], [212, 122, 88, 1]]);
        sky(c, [146, 146, 15], 200, 5);
      }
    ],
    draw: (c, { age, talking, clock, still }) => {
      const t = still ? 0 : clock;
      const at = still ? 9 : age;
      fire(c, t);
      const his = at > 1 && at < 2.4;
      const both = at > 3.2;
      const roll = both && !still ? Math.round(Math.sin(clock * 2.4)) * 2 : 0;
      stool(c, 266, 304);
      stool(c, 352, 304);
      person(c, 352 + roll, 304, LONELY, { face: -1, clock: t, talking: his || both });
      drawFernando(c, 266 + roll, 304, { gentle: his, hip: -9, near: [10, 0], far: [6, 0], farArm: both ? [[6, -2], [12, -8]] : [[6, 5], [11, 3]], nearArm: both ? [[-6, 2], [-11, -3]] : [[1, 7], [8, 9]], open: both ? 'both' : undefined, lean: his ? 2 : 1 }, talking && !his, clock);
      table(c, 310, 306, t);
      if (both) notes(c, 312, 186, t, 3, ['#ffd35c', '#ffb0c4', '#9fd8ee']);
    },
    head: () => [272, 184]
  },
  champion: {
    from: PUB,
    steps: [
      shifted(PUB, pubRoom),
      c => {
        relight(c, [[202, 104, 84, 1.1], [47, 128, 76, 0.8]], 0);
        limelight(shift(c, PUB), true);
        c.restore();
      }
    ],
    draw: (c, { age, talking, clock, still }) => {
      const t = still ? 0 : clock;
      fire(c, t);
      person(c, 734, 236, CAST.dolors, { face: -1, clock: t, sitting: true, arms: 'hold' });
      bar(c);
      glow(c, 736, 200, 60, '255,232,160');
      ring(c, t, still ? 0 : age, talking, clock);
    },
    head: age => [Math.min(510, 482 + Math.cos(round(age)) * ROUND), 158]
  },
  nuria: {
    from: 0,
    steps: [
      c => {
        // The house next door, and the steeple, which goes on up.
        slab(c, '#b99a78', 372, 40, 300, 330);
        masonry(c, '#c9a884', 372, 40, 300, 330, 5, 12, 0.5);
        poly(c, '#8a3f3a', 352, 40, 392, -30, 700, -30, 700, 40);
        for (let r = 0; r < 4; r++) for (let i = 0; i < 26; i++) slab(c, (i + r) % 3 ? '#9c4a40' : '#7c3436', 356 + r * 10 + i * 14 + (r % 2) * 7, 30 - r * 10, 12, 8);
        slab(c, '#5d3034', 350, 38, 320, 8);
        for (const [x, w] of [[366, 48], [566, 48]]) {
          slab(c, '#3a5a54', x, 118, w, 132);
          slab(c, '#5a8578', x + 2, 120, w - 4, 128);
          for (let j = 0; j < 11; j++) slab(c, '#47706a', x + 6, 126 + j * 11, w - 12, 4);
        }
        slab(c, '#8a5a3c', 420, 252, 142, 16);
        for (let i = 0; i < 7; i++) leaves(c, 432 + i * 20, 248, 13, 11, i, '#5d9448');
        for (let i = 0; i < 6; i++) oval(c, i % 2 ? '#f0709a' : '#ffd35c', 440 + i * 21, 244 + (i % 3) * 5, 4, 3);
        masonry(c, '#c2b49c', 96, -10, 170, 380, 11, 16, 0.7);
        slab(c, '#968a7c', 246, -10, 20, 380);
        for (const y of [44, 304]) {
          slab(c, '#d8ccb4', 86, y, 190, 8);
          slab(c, '#a3978a', 86, y + 8, 190, 6);
        }
        slab(c, '#d8ccb4', 122, 88, 44, 98, [22, 22, 0, 0]);
        slab(c, '#4a4258', 128, 96, 32, 90, [16, 16, 0, 0]);
        for (let j = 0; j < 6; j++) slab(c, '#6a5f74', 128, 108 + j * 13, 32, 5);
      },
      c => {
        // Two of the house and the steeple: one as they are with everybody in bed, and one for when somebody is not.
        litUp ??= Object.assign(document.createElement('canvas'), { width: c.canvas.width, height: c.canvas.height });
        const lit = litUp.getContext('2d', { willReadFrequently: true })!;
        lit.clearRect(0, 0, litUp.width, litUp.height);
        lit.drawImage(c.canvas, 0, 0);
        relight(lit, [[245, 92, 190, 1.05]]);
        relight(c, []);
        // The rest of the village, asleep, a long way down.
        behind(c, () => {
          for (let i = 0; i < 9; i++) {
            const [x, y] = [hash01(i, 7) * 100 + (i % 2 ? 266 : -20), 300 + (i % 3) * 14];
            slab(c, '#f2b255', x + 16, y + 20, 6, 8);
            poly(c, '#2c2856', x - 4, y + 12, x + 20, y - 6, x + 46, y + 12);
            slab(c, '#343a72', x, y + 10, 40, 70);
          }
        });
        sky(c, [40, 92, 46], 300, 14);
        water(c, 40, 262);
      }
    ],
    draw: (c, { age, clock, still }) => {
      const at = still ? 9 : age;
      const t = still ? 0 : clock;
      const lit = at > WAKES;
      if (lit && litUp) stamp(c, litUp, 0, 0, 0, 0);
      bedroom(c, lit, t);
      // The lightning rod, which is also the way up.
      slab(c, '#141433', 244, 0, 6, 360);
      slab(c, '#8f7f5c', 246, 0, 2, 360);
      for (let y = 26; y < 360; y += 58) slab(c, '#141433', 240, y, 14, 6);
      const step = still ? 0 : Math.floor(clock * 3) % 2;
      const y = 262 - (still ? 6 : Math.min(9, Math.floor(age * 3)) * 2);
      // By the moon behind him, and then, with nowhere to go, by the window in front.
      dimly(c, lit ? 'rgba(96,44,40,0.16)' : 'rgba(26,36,104,0.52)', lit ? '#ffd888' : '#a9bcf0', him => drawFernando(him, 230, y, {
        hat: 'teeth', shut: at < WAKES || (at > 3.4 && step === 0), near: step ? [5, 5] : [6, 0], far: step ? [6, 0] : [3, 6], nearArm: step ? [[3, -5], [9, -13]] : [[4, -1], [9, -5]], farArm: step ? [[4, -4], [3, -10]] : [[5, -7], [3, -17]]
      }, false, clock), lit ? -1 : 1);
      notes(c, 214, 150, t, 3, ['#ffd35c', '#ffb0c4', '#9fd8ee']);
    },
    head: () => [226, 128]
  },
  gerald: {
    from: 0,
    steps: [
      c => {
        slab(c, '#cfc0a4', 0, 0, W, 320);
        masonry(c, '#cbbca2', 0, 0, W, 320, 3, 14, 0.6);
        // The front of the pub, close to.
        slab(c, '#1c3f30', 96, 52, 444, 268);
        slab(c, '#2f6b4a', 100, 52, 436, 268);
        slab(c, '#418a5e', 100, 52, 436, 4);
        slab(c, '#1c3f30', 88, 40, 460, 14);
        slab(c, '#418a5e', 88, 40, 460, 4);
        for (let i = 0; i < 5; i++) {
          slab(c, '#1f4c37', 112 + i * 85, 268, 72, 42);
          slab(c, '#3a7d56', 116 + i * 85, 272, 64, 34);
          slab(c, '#2f6b4a', 118 + i * 85, 274, 62, 32);
        }
        slab(c, '#4f9a6a', 150, 256, 336, 8);
        slab(c, '#1c3f30', 150, 264, 336, 4);
        slab(c, '#9a8f86', 0, 318, W, 42);
        for (let i = 0; i < 9; i++) slab(c, i % 2 ? '#a89c90' : '#b3a798', i * 76 - 20, 320, 72, 16);
        for (let i = 0; i < 8; i++) slab(c, i % 3 ? '#8f847e' : '#9d9188', i * 92 - 40, 338, 88, 22);
        words(c, 'PUB', 318, 66, 11, '#f0d08a');
        // Inside, where it is still today.
        slab(c, '#f0b050', 160, 74, 316, 182);
        for (let i = 0; i < 16; i++) slab(c, '#e09a42', 164 + i * 20, 74, 4, 106);
        slab(c, '#a85f34', 160, 180, 316, 76);
        for (let i = 0; i < 11; i++) slab(c, '#8a4a2c', 160 + i * 30, 184, 2, 72);
        slab(c, '#c47a42', 160, 180, 316, 4);
        // Ten to four.
        oval(c, '#5d2f28', 318, 116, 25);
        oval(c, '#fff3d2', 318, 116, 20);
        for (let i = 0; i < 12; i++) slab(c, '#8a4a2c', 317 + Math.sin((i / 6) * Math.PI) * 16, 115 - Math.cos((i / 6) * Math.PI) * 16, 2, 2);
        stroke(c, '#3a1c22', 4, 318, 116, 318 + Math.sin(2.0) * 9, 116 - Math.cos(2.0) * 9);
        stroke(c, '#3a1c22', 2, 318, 116, 318 + Math.sin(5.24) * 15, 116 - Math.cos(5.24) * 15);
        // Curtains nobody has thought of drawing.
        for (const [x, s] of [[160, 1], [476, -1]]) {
          poly(c, '#8a2f42', x, 74, x + s * 54, 74, x + s * 40, 112, x + s * 14, 160, x, 164);
          poly(c, '#b8485a', x + s * 10, 74, x + s * 30, 74, x + s * 24, 112, x + s * 8, 156);
        }
      },
      c => {
        night(c);
      }
    ],
    draw: (c, { talking, clock, still }) => {
      const t = still ? 0 : clock;
      const rap = still ? 1 : Math.floor(clock * 7) % 2;
      within(c, 160, 74, 316, 182, () => {
        glow(c, 318, 200, 170, '255,240,180');
        person(c, 436, 236, CAST.granny, { face: -1, clock: 0, sitting: true, arms: 'hold' });
        person(c, 332, 232, GERALD.soup, { face: 1, clock: t, sitting: true });
        // Their table, and the dominoes, which have not stopped.
        slab(c, '#5d2f28', 292, 234, 184, 4);
        slab(c, '#c98a4c', 290, 226, 186, 8);
        slab(c, '#efb878', 290, 226, 186, 2);
        for (let i = 0; i < 5; i++) {
          slab(c, '#8a4a2c', 382 + i * 8, 218, 8, 10);
          slab(c, '#fff6e0', 382 + i * 8, 218, 6, 8);
        }
      });
      // The glass, and its frame.
      for (const [x, y, w, h] of [[154, 68, 328, 6], [154, 250, 328, 6], [154, 68, 6, 188], [476, 68, 6, 188], [236, 74, 4, 176], [400, 74, 4, 176]]) {
        slab(c, '#152c26', x, y, w, h);
        slab(c, '#3f7f5e', x, y, Math.max(2, w - 2), Math.max(2, h - 4));
      }
      if (rap) for (const [a, b, d, e] of [[186, 228, 194, 220], [190, 238, 200, 238], [180, 222, 182, 212]]) stroke(c, '#fff8d8', 2, a, b, d, e);
      // Something from the harbour to stand on.
      slab(c, '#2a1626', 120, 296, 52, 32);
      slab(c, '#a87c52', 122, 298, 48, 28);
      for (const dy of [9, 18]) slab(c, '#6b4632', 122, 298 + dy, 48, 2);
      for (const dx of [2, 42]) slab(c, '#c99a68', 122 + dx, 298, 4, 28);
      drawFernando(c, 146, 298, { near: [4, 0], far: [-4, 0], lean: 2, farArm: rap ? [[8, 0], [15, -3]] : [[6, -1], [9, -7]], nearArm: [[-6, 1], [-11, -6]], glass: 'near' }, talking, clock);
      drawDonkey(c, 524, 326, false, clock, 'up');
    },
    head: () => [152, 164]
  }
};

/** The edge of it: a photograph somebody has cut round by hand. */
let border: HTMLCanvasElement | null = null;
function edge(): HTMLCanvasElement {
  if (border) return border;
  border = document.createElement('canvas');
  [border.width, border.height] = [PW, PH];
  const c = border.getContext('2d')!;
  // How far in the paper comes, in cuts of a few pixels each.
  const cut = (along: number, side: number) => 5 + Math.round(hash01(Math.floor((along + side * 5) / 17), side) + hash01(Math.floor((along + side * 3) / 5), side + 9) * 1.2);
  for (let y = 0; y < PH; y++) {
    for (let x = 0; x < PW; x++) {
      const deep = Math.min(x - cut(y, 1), PW - 1 - x - cut(y, 2), y - cut(x, 3), PH - 1 - y - cut(x, 4));
      if (deep > 1) continue;
      const out = Math.min(x, PW - 1 - x, y, PH - 1 - y);
      c.fillStyle = deep > 0 ? 'rgba(14,8,30,0.4)' : deep > -1 ? '#120c24' : deep > -2 ? '#c9b48e' : out < 1 ? '#d8c6a0' : '#f3e7cb';
      c.fillRect(x, y, 1, 1);
    }
  }
  return border;
}

/** Shuts everything out but a hole of a certain size, a step at a time and with a hard edge. */
const REACH = 190;
const STEPS = 9;
function iris(c: Ctx, [cx, cy]: readonly [number, number], open: number): void {
  const r = Math.round((Math.max(0, Math.min(1, open)) ** 1.4) * STEPS) * (REACH / STEPS);
  if (r >= REACH) return;
  // It drifts to the middle as it opens, or it would never clear the far corner.
  const k = r / REACH;
  const [x0, y0] = [Math.round(cx + (PW / 2 - cx) * k), Math.round(cy + (PH / 2 - cy) * k)];
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  for (const [color, size] of [['#4a3a66', r], ['#120c24', r + 3]] as const) {
    c.fillStyle = color;
    for (let y = 0; y < PH; y++) {
      const half = r ? Math.round(Math.sqrt(Math.max(0, size * size - (y + 0.5 - y0) ** 2))) : 0;
      c.fillRect(0, y, x0 - half, 1);
      c.fillRect(x0 + half, y, PW, 1);
    }
  }
  c.restore();
}

/** What the renderer knows of the moment. */
interface Showing {
  story: Story;
  line: { age: number } | null;
  cued: { name: string; age: number } | null;
  speaking: string | null;
  clock: number;
  still: boolean;
}

/** In and out, in seconds of the two cues: shut, dark, open. */
const IN = [0.4, 0.62, 1.12] as const;
const OUT = [0.28, 0.34, 0.68] as const;

/** Where his words come from while it is last night, from the left edge of the picture. */
export function nightMouth(night: Night, age: number): readonly [number, number] {
  const { from, head } = SCENES[night];
  const [x, y] = head(age);
  return [x - from, y];
}

/** Whose memory might be wanted soon. */
function coming({ story: s }: Showing): Night | null {
  if (s.night) return s.night;
  const who = NIGHTS.find(n => n === s.talk);
  return who && !s.asked.includes(`last.${who}`) ? who : null;
}

export function createNights() {
  const kept = new Map<Night, { canvas: HTMLCanvasElement; c: Ctx; done: number }>();
  let last: Night | null = null;
  let left = 0;

  /** Paints the next step of a night, and says whether there was one. */
  function bake(night: Night): boolean {
    let set = kept.get(night);
    if (!set) {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [PW, PH];
      set = { canvas, c: canvas.getContext('2d', { willReadFrequently: true })!, done: 0 };
      set.c.imageSmoothingEnabled = false;
    } else kept.delete(night);
    kept.set(night, set);
    for (const old of kept.keys()) if (kept.size > 2) kept.delete(old);
    const step = SCENES[night].steps[set.done];
    if (!step) return false;
    set.c.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
    step(set.c);
    set.c.getImageData(0, 0, 1, 1);
    set.done++;
    return true;
  }

  function memory(c: Ctx, night: Night, f: Showing, age: number): void {
    while (bake(night));
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(kept.get(night)!.canvas, 0, 0);
    c.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
    c.translate(-SCENES[night].from, 0);
    SCENES[night].draw(c, { age, talking: f.speaking === 'fernando', clock: f.clock, still: f.still });
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(edge(), 0, 0);
    c.restore();
  }

  return {
    /** Something to paint in a quiet frame. */
    ahead(f: Showing): boolean {
      const night = coming(f);
      return !!night && bake(night);
    },
    /** Draws last night, if that is what there is to see, and says so. */
    show(c: Ctx, f: Showing): boolean {
      const { night } = f.story;
      const age = f.still ? 9 : (f.cued?.age ?? 9);
      if (night) {
        last = night;
        const into = f.cued?.name === 'night' ? age : 9;
        if (into < IN[0]) return false;
        if (into < IN[1]) {
          bake(night);
          iris(c, [0, 0], 0);
          return true;
        }
        left = f.line?.age ?? 0;
        memory(c, night, f, left);
        iris(c, centre(night), (into - IN[1]) / (IN[2] - IN[1]));
        return true;
      }
      if (f.cued?.name !== 'now' || !last || age >= OUT[1]) return false;
      memory(c, last, f, left);
      iris(c, centre(last), 1 - age / OUT[0]);
      return true;
    },
    /** Over the present: closing on him, or opening on him again. In units of the picture. */
    fold(c: Ctx, f: Showing, x: number, y: number): void {
      if (f.still || !f.cued) return;
      const { name, age } = f.cued;
      const at = [x / PIXEL, y / PIXEL] as const;
      if (name === 'night') iris(c, at, 1 - age / IN[0]);
      else if (name === 'now' && last) iris(c, at, (age - OUT[1]) / (OUT[2] - OUT[1]));
    }
  };
}

const centre = (night: Night): readonly [number, number] => {
  const [x, y] = nightMouth(night, 0);
  return [x / PIXEL, y / PIXEL + 16];
};
