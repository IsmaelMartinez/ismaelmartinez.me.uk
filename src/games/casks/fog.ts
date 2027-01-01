/**
 * The fog, which hides everything and lets most of it be guessed at. What is
 * within a few steps of him is the place itself. Beyond that there are the same
 * things as flat dark shapes, paler the farther off, with bands of fog going by
 * between them, and rings round whatever has a light on.
 */
import { hash01 } from '../engine';
import { drawTower } from './fiesta';
import { drawCat, drawGull, drawHat } from './animals';
import { beachShapes } from './beach';
import { harbourShapes } from './harbour';
import { CAST, person } from './people';
import { oval, paintOf, PIXEL, poly, slab, stamp, stroke, type Ctx } from './pixels';
import { H, W, WIDTH } from './places';
import type { Outdoors } from './scene';
import { HAT, squareShapes } from './square';
import type { Story } from './story';
import { drawFisher, SEAT } from './quayside';
import { rough } from './tones';
import { beam } from './weather';
import { deckShapes, hillShapes } from './later';

export type { Outdoors };
export type Depth = 'far' | 'mid' | 'near' | 'close';
/** What a place gives the fog to work with: its own painters, sorted by how far off they are. `lost` is what cannot be found in it, however near he stands. */
export interface Shapes {
  back: readonly (readonly [Depth, (ctx: Ctx) => void])[];
  lost: readonly (readonly [Depth, (ctx: Ctx) => void])[];
  /** Whoever is out in it: where, how far off, how they are drawn, and their eyes with how far apart those are. */
  out?: (s: Story, t: number) => readonly { x: number; depth: Depth; draw: (ctx: Ctx) => void; eyes: readonly [x: number, y: number, apart: number, color: string] }[];
}
const shapesOf = (stage: Outdoors): Shapes => ({ beach: beachShapes, harbour: harbourShapes, square: squareShapes, hill: hillShapes, deck: deckShapes })[stage];

/** Top to foot, since the fog lies thickest on the ground. */
const TONES: Record<Depth, readonly string[]> = {
  far: ['#7f97a2', '#8ba1aa', '#99adb4'],
  mid: ['#5d7688', '#6a8393', '#7c94a1', '#90a5ae'],
  near: ['#3b4f63', '#475d6f', '#586f80', '#6c8391'],
  close: ['#2f4155', '#34475b', '#3c5064', '#485d70']
};
/** From over his head down to the ground. */
const AIR = ['#8da3ad', '#98adb5', '#a5b8be', '#b5c5c8', '#c6d2d1', '#bccaca', '#adbdc0', '#9fb1b6'];
/** The first morning, when there is nothing else in the world. */
const BLANK = ['#cdd8d7', '#d3dcdb', '#d8e0de', '#dde4e2', '#e2e8e5', '#dde4e1', '#d8dfdc', '#d3dbd8'];
const packed = (r: number, g: number, b: number): number => (r << 16) | (g << 8) | b;
/** Whatever is painted in one of these has a light behind it. */
const LIT = new Set(['#ffcf6b', '#ffe7a8', '#f2b255', '#ffdc88', '#fff0c4', '#d08643', '#ffe3a0', '#e9b060', '#ffe8ac', '#ffd98a', '#de9246', '#fff0c0', '#ffeab0', '#f6bf62', '#ffd873', '#fff2b8'].map(c => packed(...(paintOf(c).slice(0, 3) as [number, number, number]))));
const LAMP = [paintOf('#ffe6a4'), paintOf('#fff6d2')] as const;

interface Sheet {
  canvas: HTMLCanvasElement;
  /** Where the lights are, in units of the place. */
  lamps: [x: number, y: number, r: number][];
  /** How many of its painters have been yet, and whether that is all of them. */
  done: number;
  ready: boolean;
}

/** A place's own painters, each run once and then filled in flat, but for the lights: the next of them, since one is a frame's work. */
function flatten(wide: number, all: Shapes['back'], had?: Sheet): Sheet {
  const [w, h] = [Math.ceil(wide / PIXEL), H / PIXEL];
  const canvas = had?.canvas ?? Object.assign(document.createElement('canvas'), { width: w, height: h });
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  const lamps: Sheet['lamps'] = [];
  const n = had?.done ?? 0;
  if (n < all.length) {
    const [depth, paint] = all[n];
    const sheet = document.createElement('canvas');
    sheet.width = w;
    sheet.height = h;
    const s = sheet.getContext('2d', { willReadFrequently: true })!;
    s.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
    paint(s);
    const image = s.getImageData(0, 0, w, h);
    const d = image.data;
    const tones = TONES[depth].map(paintOf);
    // Each shade begins at a line that wanders, or they would be stripes.
    const wander = Array.from({ length: w }, (_, x) => (rough(x, 23, 7 + n) - 0.5) * 16);
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i += 4) {
        if (d[i + 3] < 140) {
          d[i + 3] = 0;
          continue;
        }
        const lit = depth !== 'far' && d[i] > 200 && LIT.has(packed(d[i], d[i + 1], d[i + 2]));
        const k = (y - 84 + wander[x]) / 17;
        const [r, g, b] = lit ? LAMP[d[i + 2] > 135 ? 1 : 0] : tones[Math.min(tones.length - 1, Math.max(0, Math.floor(k)))];
        d[i] = r;
        d[i + 1] = g;
        d[i + 2] = b;
        d[i + 3] = 255;
      }
    }
    s.putImageData(image, 0, 0);
    c.drawImage(sheet, 0, 0);
  }
  if (n < all.length - 1) return { canvas, lamps, done: n + 1, ready: false };
  // Only the lights nothing else has got in front of.
  const d = c.getImageData(0, 0, w, h).data;
  const cells = new Map<number, [x: number, y: number, n: number]>();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i] < 250) continue;
    const [x, y] = [(i / 4) % w, Math.floor(i / 4 / w)];
    const key = Math.floor(x / 11) * 100 + Math.floor(y / 14);
    const cell = cells.get(key) ?? [0, 0, 0];
    cells.set(key, [cell[0] + x, cell[1] + y, cell[2] + 1]);
  }
  for (const [x, y, much] of cells.values()) if (much > 7) lamps.push([(x / much) * PIXEL, (y / much) * PIXEL, much > 26 ? 34 : 22]);
  return { canvas, lamps, done: n + 1, ready: true };
}

export interface Murk {
  stage: Outdoors;
  back: Sheet;
  lost: Sheet;
}
/** The two halves of it, a painter at a time. */
export function murk(stage: Outdoors, had: Partial<Murk> | null): Partial<Murk> {
  const half = had?.back?.ready ? 'lost' : 'back';
  return { stage, ...had, [half]: flatten(WIDTH[stage], shapesOf(stage)[half], had?.[half]) };
}
export const whole = (m: Partial<Murk> | null): m is Murk => !!m?.lost?.ready;

/** Light in fog: rings of it, one inside another, and one more a little way off. */
function halo(ctx: Ctx, x: number, y: number, r: number, color = '255,232,170'): void {
  for (const [k, a] of [[1, 0.1], [0.72, 0.13], [0.46, 0.18], [0.24, 0.26]]) oval(ctx, `rgba(${color},${a})`, x, y, r * k);
}

/** Two of them, that shut now and then. */
function eyes(ctx: Ctx, x: number, y: number, apart: number, t: number, salt: number, color = '#ffe9a0', big = 2): void {
  const turn = (t * (0.16 + hash01(salt, 3) * 0.1) + hash01(salt, 5)) % 1;
  if (turn > 0.93) return;
  const look = turn > 0.6 ? 2 : 0;
  for (const dx of apart ? [0, apart] : [0]) slab(ctx, color, x + dx + look, y, big, turn > 0.9 ? 2 : big + 2);
}

/** What people are taken for, in the order of how far off they are. Whatever it is, it is only as big as it is. */
function beasts(ctx: Ctx, stage: Outdoors, s: Story, t: number, seen: Seen): void {
  if (stage === 'square') {
    // Something large and patient has got up on the cemetery wall.
    if (Math.abs(seen.him - 1286) > 190) {
      flat(ctx, 'mid', c => {
        const tail = Math.round(Math.sin(t * 0.9) * 5);
        poly(c, '#000', 1206, 238, 1208, 204, 1200, 176, 1202, 150, 1210, 128, 1224, 144, 1240, 144, 1254, 128, 1262, 152, 1266, 168, 1290, 162, 1326, 162, 1350, 178, 1360, 204, 1362, 238);
        stroke(c, '#000', 12, 1354, 226, 1376, 218, 1384 + tail, 194, 1376 + tail, 172, 1386 + tail, 158);
      });
      eyes(ctx, 1218, 166, 22, t, 41, '#d6f08a', 6);
    } else {
      flat(ctx, 'near', c => drawCat(c, 1286, 236, t));
      eyes(ctx, 1270, 200, 10, t, 41, '#d6f08a');
    }
    flat(ctx, 'near', c => {
      person(c, 142, 298, CAST.piper, { face: 1, clock: t, arms: 'hold' });
      person(c, 196, 300, CAST.drummer, { face: 1, clock: t, arms: 'down' });
      person(c, 268, 298, CAST.horn, { face: -1, clock: t, arms: 'hold' });
      person(c, 702, 300, CAST.hamish, { face: 1, clock: t, arms: 'hips' });
      drawTower(c, 932, 300, !!s.flags.fed, null, t, 'reaches');
      // No daylight between any two of them.
      poly(c, '#000', 866, 292, 890, 214, 912, 160, 952, 160, 974, 214, 998, 292);
      if (!s.flags.fed) person(c, 825, 285, CAST.nuria, { face: -1, clock: t, arms: 'fold' });
    });
    for (const [i, [x, y]] of ([[706, 208], [136, 214], [202, 230], [256, 222]] as const).entries()) eyes(ctx, x, y, i ? 8 : 12, t, 20 + i, '#ffe9a0', i ? 2 : 4);
    // Ten heads, and no two of them blink together.
    [[4, 26], [3, 45], [2, 64]].forEach(([n, high], f) => {
      for (let i = 0; i < n; i++) eyes(ctx, 932 + (i - (n - 1) / 2) * 22 - 4, 296 - high * 2, 8, t, f * 5 + i);
    });
  } else if (stage === 'harbour') {
    // It has a long neck, it has three humps, and it is in no hurry.
    flat(ctx, 'mid', c => {
      for (const [x, w, i] of [[812, 40, 0], [936, 46, 1], [1010, 40, 2]] as const) {
        const y = 230 - Math.round(Math.sin(t * 0.7 - i * 1.1) * 2) * 2;
        poly(c, '#000', x - w, 240, x - w * 0.86, y - 14, x - w * 0.5, y - 32, x, y - 39, x + w * 0.5, y - 32, x + w * 0.86, y - 14, x + w, 240);
        for (const q of [-1, 0, 1]) poly(c, '#000', x + q * 15 - 8, y - 30 + Math.abs(q) * 5, x + q * 15 + 5, y - 46 + Math.abs(q) * 7, x + q * 15 + 8, y - 28 + Math.abs(q) * 5);
      }
    });
    // Nearer by than that there is only an old man, and what the fog has of him it keeps the shape of, or he would stop at the knees.
    const far = Math.abs(seen.him - SEAT);
    if (far >= 80 && far < 320) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, Math.ceil((320 - far) / 20) / 4);
      flat(ctx, 'near', c => drawFisher(c, SEAT, 300, 'still', false, t, 1, null));
      ctx.restore();
    }
  }
  // And whatever is somebody of its own there, out of its own drawings, until he is near enough to be told who.
  for (const { x, depth, draw, eyes: [ex, ey, apart, color] } of shapesOf(stage).out?.(s, t) ?? []) {
    // The shape of them stays for as long as some of them may still be in it, or they would end in the middle of the face.
    if (Math.abs(seen.him - x) > 60) flat(ctx, depth, draw);
    if (Math.abs(seen.him - x) >= 190) eyes(ctx, ex, ey, apart, t, x, color, 4);
  }
}

/** Where the light is that goes round, all day, for nobody. */
const LIGHTS: Partial<Record<Outdoors, readonly [number, number]>> = { harbour: [866, 101], beach: [291, 90] };

/** What sits on whatever is lost. */
function perched(ctx: Ctx, stage: Outdoors, s: Story, t: number): void {
  if (stage === 'square') {
    if (!s.flags.hat && !s.flags.gullGone) {
      flat(ctx, 'mid', c => drawHat(c, HAT.x, HAT.y, { laughing: false, clock: t }));
      eyes(ctx, 1050, 34, 0, t, 51, '#ffd98a', 4);
    } else if (!s.flags.hat) flat(ctx, 'mid', c => drawHat(c, HAT.x, HAT.y, null));
  } else if (stage === 'harbour') {
    // The head of it is a gull, and the neck is a post.
    flat(ctx, 'near', c => {
      poly(c, '#000', 1026, 232, 1040, 214, 1062, 204, 1084, 206, 1102, 218, 1108, 204, 1124, 204, 1128, 232);
      drawGull(c, 1117, 214, false, t);
    });
    eyes(ctx, 1104, 184, 0, t, 53, '#ffe9a0', 4);
  } else {
    if (!s.flags.cowGone) {
      // Horns, and a great deal of hair, lying in wait.
      flat(ctx, 'near', c => {
        poly(c, '#000', 1040, 306, 1046, 276, 1062, 258, 1098, 244, 1140, 248, 1172, 266, 1184, 306);
        poly(c, '#000', 1058, 262, 1062, 232, 1078, 222, 1100, 224, 1110, 236, 1108, 266);
        stroke(c, '#000', 8, 1064, 230, 1042, 226, 1032, 208);
        stroke(c, '#000', 8, 1104, 230, 1126, 226, 1136, 208);
      });
      eyes(ctx, 1072, 240, 18, t, 31, '#ffcf8a', 4);
    }
  }
}

let scrap: Ctx | null = null;
/** Whatever `draw` draws, filled in with the one shade. */
function flat(ctx: Ctx, depth: Depth, draw: (c: Ctx) => void): void {
  scrap ??= Object.assign(document.createElement('canvas'), { width: W / PIXEL, height: H / PIXEL }).getContext('2d')!;
  scrap.setTransform(1, 0, 0, 1, 0, 0);
  scrap.clearRect(0, 0, W, H);
  scrap.setTransform(ctx.getTransform());
  draw(scrap);
  scrap.setTransform(1, 0, 0, 1, 0, 0);
  scrap.globalCompositeOperation = 'source-in';
  const tones = TONES[depth];
  tones.forEach((tone, i) => {
    scrap!.fillStyle = tone;
    scrap!.fillRect(0, i && 84 + i * 17, W, H);
    scrap!.globalCompositeOperation = 'source-atop';
  });
  scrap.globalCompositeOperation = 'source-over';
  stamp(ctx, scrap.canvas, -ctx.getTransform().e * PIXEL, 0, 0, 0);
}

const wrapped = (x: number, w: number): number => ((x % w) + w) % w;

/** Long low banks going by, flat underneath and torn at the ends. */
function banks(ctx: Ctx, t: number, camera: number, n: number, [top, bottom]: readonly [number, number], pace: number, slip: number, color: string, salt: number): void {
  for (let i = 0; i < n; i++) {
    const long = 150 + hash01(i, salt) * 190;
    const round = W + 420;
    const x = wrapped(hash01(i, salt + 1) * round + t * pace * (0.8 + hash01(i, salt + 2) * 0.4) - camera * slip, round) - 380;
    const y = top + ((i + hash01(i, salt + 3)) / n) * (bottom - top);
    const rows = 4 + Math.round(hash01(i, salt + 4) * 4);
    for (let r = 0; r < rows; r++) {
      const k = (r + 0.5) / rows;
      const full = Math.sin(Math.min(1, k * 1.25) * Math.PI * 0.62) * (0.72 + hash01(i * 9 + r, salt + 5) * 0.28);
      const from = (1 - full) * (0.3 + hash01(i * 9 + r, salt + 6) * 0.4);
      slab(ctx, color, x + from * long, y + r * 2, long * full, 2);
    }
  }
}

export interface Seen {
  /** Where he is, and how far round him it is open: 1 is a few steps. */
  him: number;
  wide: number;
  open: number;
  /** How much higher than that, for somebody taller than he is. */
  high?: number;
  /** Nothing out there yet but the fog itself. */
  blank: boolean;
  /** It is on its way off, and what was in it has just been seen for what it is. */
  lifting: boolean;
  /** What else is out there tonight, in the scene of somebody else. */
  more?: (ctx: Ctx, flat: (draw: (c: Ctx) => void) => void) => void;
}

/** How far along the mist goes before it comes round again. */
const ROUND = 512;
function rolling(tall: number, long: number, high: number, salt: number): Float32Array {
  const soft = (k: number) => k * k * (3 - 2 * k);
  const at = (i: number, j: number) => hash01((i % (ROUND / long)) + j * 71, salt);
  const out = new Float32Array(ROUND * tall);
  for (let y = 0; y < tall; y++) {
    const [j, v] = [Math.floor(y / high), soft((y / high) % 1)];
    for (let x = 0; x < ROUND; x++) {
      const [i, u] = [Math.floor(x / long), soft((x / long) % 1)];
      out[y * ROUND + x] = (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v - 0.5;
    }
  }
  return out;
}

export function createFog(wide: number, tall: number) {
  const make = () => Object.assign(document.createElement('canvas'), { width: wide, height: tall }).getContext('2d')!;
  const [mask, scene] = [make(), make()];
  const image = mask.createImageData(wide, tall);
  let noise: Float32Array | null = null;
  let last = '';

  /** Nothing where it is open, everything where it is not, and four steps between. */
  function cut(t: number, camera: number, { him, wide: broad, open, high = 1 }: Seen): void {
    const [slow, left] = [Math.round(t * 2), Math.round(camera / PIXEL)];
    const x0 = Math.round(him / PIXEL) - left;
    const key = [slow, left, x0, broad, open, high].join();
    if (key === last) return;
    last = key;
    noise ??= rolling(tall, 32, 9, 81);
    const [rx, up, down] = [(78 + broad / PIXEL) * open, 60 * open * high, 52 * open];
    const d = image.data;
    for (let y = 0, i = 3; y < tall; y++) {
      const v = ((y - 130) / (y < 130 ? up : down)) ** 2;
      for (let x = 0; x < wide; x++, i += 4) {
        const u = (x - x0) / rx;
        const k = Math.sqrt(u * u + v) + noise[y * ROUND + ((x + left - slow) & (ROUND - 1))] * 0.34;
        d[i] = k < 0.84 ? 0 : k < 0.91 ? 60 : k < 0.98 ? 125 : k < 1.05 ? 195 : 255;
      }
    }
    mask.putImageData(image, 0, 0);
  }

  return {
    /** Over a place and everybody in it but him. */
    draw(ctx: Ctx, { stage, back, lost }: Murk, s: Story, t: number, camera: number, seen: Seen): void {
      cut(t, camera, seen);
      const c = scene;
      c.globalCompositeOperation = 'source-over';
      c.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
      const air = seen.blank ? BLANK : AIR;
      // Shades of nothing, each with an edge like a slow sea.
      slab(c, air[0], 0, 0, W, H);
      for (let i = 1; i < air.length; i++) {
        const y = [0, 44, 84, 122, 158, 262, 296, 326][i];
        const pts: number[] = [];
        for (let x = 0; x <= W; x += 32) pts.push(x, y + (rough(x + camera * 0.3 - t * 5, 90, i * 7) - 0.5) * 26);
        poly(c, air[i], ...pts, W, H, 0, H);
      }
      const place = (draw: () => void) => {
        c.save();
        c.translate(-camera, 0);
        draw();
        c.restore();
      };
      if (seen.blank) banks(c, t, camera, 7, [30, 290], 5, 0.4, 'rgba(238,242,239,0.5)', 11);
      else {
        banks(c, t, camera, 5, [40, 200], 4, 0.3, 'rgba(206,218,218,0.55)', 11);
        place(() => {
          stamp(c, back.canvas, 0, 0, 0, 0);
          for (const [x, y, r] of back.lamps) if (x > camera - 40 && x < camera + W + 40) halo(c, x, y, r);
          beasts(c, stage, s, t, seen);
        });
        banks(c, t, camera, 4, [196, 300], 9, 1.05, 'rgba(196,210,211,0.5)', 21);
        banks(c, t, camera, 4, [292, 352], 13, 1.2, 'rgba(214,224,222,0.55)', 31);
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(mask.canvas, 0, 0);
      stamp(ctx, c.canvas, 0, 0, 0, 0);
      if (seen.blank || seen.lifting) return;
      ctx.save();
      ctx.translate(-camera, 0);
      // As it comes in, so do they, a shade at a time.
      ctx.globalAlpha = Math.max(0, 1 - (seen.open - 1) / 5);
      stamp(ctx, lost.canvas, 0, 0, 0, 0);
      perched(ctx, stage, s, t);
      for (const [x, y, r] of lost.lamps) if (x > camera - 40 && x < camera + W + 40) halo(ctx, x, y, r);
      const light = LIGHTS[stage];
      if (light) {
        const near = Math.abs(Math.cos(t * 0.45));
        halo(ctx, ...light, 20 + Math.round(5 * (1 - near)) * 4);
        slab(ctx, '#fff6d2', light[0] - 4, light[1] - 4, 8, 8);
        beam(ctx, t * 0.56, ...light);
      }
      seen.more?.(ctx, draw => flat(ctx, 'close', draw));
      ctx.restore();
      // The fog lies across what is lost, too.
      banks(ctx, t, camera, 4, [90, 250], 6, 0.9, 'rgba(196,210,211,0.42)', 41);
    },
    /** What is nearest to us of all, which goes the same way as the rest. */
    front(ctx: Ctx, blank: boolean, draw: (c: Ctx) => void): void {
      flat(ctx, blank ? 'far' : 'near', draw);
    },
    /** And a few thin pieces of it between him and us, low down. */
    before(ctx: Ctx, t: number, camera: number): void {
      banks(ctx, t, camera, 4, [300, 362], 16, 1.4, 'rgba(222,230,228,0.42)', 51);
    }
  };
}
