/** Puts the picture together, once a frame: three baked layers, everybody between them, and the air. */
import { createStaticLayer, hash01, setupHiDpiCanvas, type HiDpiCanvas } from '../engine';
import { bunting, at, fade, glow, oval, poly, slab, stroke, washing, within, words, type Ctx } from './brush';
import { posts, thistle } from './beach';
import { bar, loaf, plates, supper, WINDOW } from './inside';
import {
  CAST, drawBoots, drawCaptain, drawCask, drawCow, drawCrab, drawDog, drawDonkey, drawFisher, drawGull, drawHat, drawPaco, drawPancetta, drawSheep, drawSteak,
  drawTin, drawTower, drawTowel, passer, person, type PacoPose
} from './people';
import { inked, PIXEL, veil } from './pixels';
import { H, HEADS, RAISED, SPLASH, STEEPLE, W } from './places';
import { FAR, farWidth, LIGHT, NEAR, nearWidth, paintFar, paintNear, paintPlace, stageWidth, type Stage } from './scene';
import { HAT } from './square';
import { visible, type Speaker, type Story, type Weather } from './story';

/** From his feet to over his hair, standing and sitting on the sand. */
const TALL = [90, 62] as const;

export type Vision = 'steak' | 'pancetta';

export interface Frame {
  story: Story;
  paco: PacoPose & { x: number; y: number; turn: number };
  speaking: Speaker | null;
  clock: number;
  /** The left edge of the picture, in the place. */
  camera: number;
  /** What hangs in the golden light, and for how long it has. */
  vision: { of: Vision; age: number } | null;
  /** The pub's door stands open. */
  door: boolean;
  /** Seconds since the bill was let go of. */
  bill: number | null;
  /** Seconds since he landed in the fountain. */
  splash: number | null;
  /** Decoration keeps still for whoever asked for less motion. */
  still: boolean;
}

export const stageOf = (s: Story): Stage => (s.away ? 'house' : s.place);
export const cameraFor = (stage: Stage, x: number): number => Math.min(stageWidth(stage) - W, Math.max(0, x - W / 2));

/** Up a church, which is a different posture. */
export const aloft = (paco: { x: number; y: number }): boolean => paco.x === STEEPLE[0] && paco.y === STEEPLE[1];

/** Where a speaker's words go: over their head, or in the middle of the picture for nobody's. */
export function mouthOf(who: Speaker, s: Story, paco: { x: number; y: number }, sitting: boolean, camera: number): { x: number; y: number } {
  const stage = stageOf(s);
  if (who === 'title') return { x: camera + W / 2, y: 62 };
  // On the steeple there is no room over his head, so they go beside his feet.
  if (who === 'paco') return aloft(paco) ? { x: paco.x - 150, y: paco.y } : { x: paco.x, y: paco.y - TALL[sitting ? 1 : 0] };
  if (who === 'gull' && s.flags.gullGone && stage === 'square') return { x: 1120, y: 104 };
  if (who === 'gull' && stage === 'square') return { x: 905, y: 74 };
  const head = (s.flags.fed && RAISED.heads[who]) || HEADS[stage][who];
  return head ? { x: head[0], y: head[1] } : { x: camera + W / 2, y: 90 };
}

/** How many pixels of the page's canvas go to a unit: whole ones to a pixel of the picture, and more than most screens have. */
const RATIO = 3;
const PW = W / PIXEL;
const PH = H / PIXEL;

export function createRenderer(canvas: HTMLCanvasElement, page: Ctx, notYet: string, banner: string) {
  let stage: Stage = 'beach';
  let weather: Weather = 'fog';
  // The picture, at the size it is drawn.
  const small = document.createElement('canvas');
  small.width = PW;
  small.height = PH;
  const ctx = small.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const layer = (wide: (s: Stage) => number, paint: (c: Ctx, s: Stage, w: Weather) => void) => {
    let made = createStaticLayer(1, 1, () => {});
    return {
      rebuild() {
        made = createStaticLayer(Math.ceil(wide(stage) / PIXEL) * PIXEL, H, c => paint(c, stage, weather));
        made.rebuild(1 / PIXEL);
      },
      draw(by: number) {
        ctx.save();
        ctx.translate(-Math.round(by / PIXEL) * PIXEL, 0);
        made.draw(ctx);
        ctx.restore();
      }
    };
  };
  const far = layer(farWidth, paintFar);
  const main = layer(stageWidth, paintPlace);
  const near = layer(nearWidth, paintNear);
  const rebuild = () => [far, main, near].forEach(l => l.rebuild());
  rebuild();
  const screen: HiDpiCanvas = setupHiDpiCanvas(canvas, page, W, H, { ratio: RATIO, smoothing: false });

  // What lies over everything, made when it is first wanted. The fog's is two pictures wide, to follow him.
  const veils = new Map<string, HTMLCanvasElement>();
  const over = (name: string, w: number, color: string, shades: number, much: (x: number, y: number) => number, x = 0) => {
    if (!veils.has(name)) veils.set(name, veil(w, PH, color, shades, much));
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(veils.get(name)!, x, 0);
    ctx.restore();
  };
  const ramp = (k: number) => Math.min(1, Math.max(0, k));

  /** An animal or a thing at a place and a size, with ink round it, moving twelve times a second. */
  const drawn = (name: string, frame: number, x: number, y: number, size: number, box: readonly [number, number, number, number], draw: (c: Ctx) => void) =>
    inked(ctx, name, frame, x, y, box, c => {
      c.scale(size, size);
      draw(c);
    });

  const rough = () => (weather === 'wind' ? 2.4 : weather === 'rain' ? 1.5 : 1);
  const blow = (t: number, i = 0) => (weather === 'wind' ? 5 + Math.sin(t * 7 + i) * 2.5 : Math.sin(t * 1.4 + i) * 1.2);

  function waves(t: number, from: number, to: number, top: number, bottom: number): void {
    const r = rough();
    for (let i = 0; i < (to - from) / 18; i++) {
      const y = top + hash01(i, 53) * (bottom - top);
      const x = from + ((hash01(i, 51) * (to - from) + t * (3 + (i % 3)) * r) % (to - from));
      const s = 0.5 + (y - top) / 60;
      stroke(ctx, 'rgba(255,255,255,0.55)', 1.2 * s, x, y, x + (4 + r) * s, y - r * s, x + (10 + r * 2) * s, y);
    }
  }

  function smoke(t: number, x: number, y: number, size: number, i: number): void {
    const puffs = weather === 'wind' ? 12 : 8;
    for (let k = 0; k < puffs; k++) {
      const a = (t * 0.16 + k / puffs + i * 0.13) % 1;
      oval(ctx, weather === 'rain' ? '#a3aeb4' : '#eef0ec', x + a * (weather === 'wind' ? 90 : 22) * size + Math.sin(a * 8 + i) * 3, y - a * (weather === 'wind' ? 14 : 44) * size, (3 + Math.sin(a * Math.PI) * 6) * size * (1 - a * 0.55), (2.4 + Math.sin(a * Math.PI) * 4.4) * size * (1 - a * 0.55));
    }
  }

  /** People with somewhere to be, behind everything that matters. */
  function passers(t: number, still: boolean, y: number, from: number, to: number, n: number): void {
    if (weather === 'fog') return;
    for (let i = 0; i < n; i++) {
      const dir = i % 2 ? 1 : -1;
      const pace = 9 + hash01(i, 63) * 9;
      const span = to - from;
      const k = (hash01(i, 61) * span + (still ? 0 : t * pace)) % span;
      const x = dir > 0 ? from + k : to - k;
      person(ctx, x, y + (i % 3) * 2, passer(i), { face: dir, clock: t, stride: still ? undefined : k * 0.16 });
      if (weather === 'rain') {
        const top = y - 66 - (i % 3) * 4;
        stroke(ctx, '#33303a', 1.4, x + dir * 8, y - 28, x + dir * 6, top);
        const brolly = ['#c9453d', '#33405a', '#3f7a5a', '#d9a33f'][i % 4];
        slab(ctx, brolly, x + dir * 6 - 19, top - 6, 38, 13, [18, 18, 0, 0]);
        slab(ctx, 'rgba(255,255,255,0.25)', x + dir * 6 - 13, top - 4, 12, 3);
      }
    }
  }

  function birds(t: number, x0: number, y0: number): void {
    if (weather === 'fog') return;
    for (let i = 0; i < 5; i++) {
      const x = x0 + Math.cos(t * 0.3 + i * 1.4) * (50 + i * 16);
      const y = y0 + Math.sin(t * 0.5 + i * 2) * 13;
      const f = Math.sin(t * 6 + i) * 3;
      stroke(ctx, weather === 'rain' ? '#dfe6e8' : '#ffffff', 1.5, x - 6, y - f, x, y, x + 6, y - f);
    }
  }

  /** The light goes round in anything but sunshine. */
  function beam(t: number, x: number, y: number): void {
    if (weather === 'sun') return;
    const reach = Math.cos(t * 0.8) * 260;
    const wide = Math.abs(reach) / 260;
    for (const k of [1, 0.72, 0.46]) poly(ctx, `rgba(255,240,184,${0.07 + wide * 0.07})`, x, y - 2, x + reach * k, y - 2 - 26 * k, x + reach * k, y + 2 + 22 * k, x, y + 2);
    glow(ctx, x, y, 26, '255,236,170');
  }

  const tick = (f: Frame) => Math.floor(f.clock * 12);
  const gull = (f: Frame, x: number, y: number, size: number, laughing: boolean) => drawn('gull', tick(f), x, y, size, [28, 48, 28, 6], c => drawGull(c, 0, 0, laughing, f.clock));

  function drawBeach(f: Frame, t: number, says: (who: Speaker) => boolean, there: ReturnType<typeof visible>): void {
    waves(t, 226, 850, 176, 216);
    // The edge of the sea comes up the sand and thinks better of it.
    const reach = Math.sin(t * 0.8) * 4 * rough();
    const edge: number[] = [];
    for (let x = 0; x <= 860; x += 20) edge.push(x, 225 + reach + Math.sin(x * 0.03 + t * 0.6) * 2.4 + Math.max(0, x - 460) * 0.036);
    stroke(ctx, 'rgba(255,255,255,0.85)', 2.6, ...edge);
    stroke(ctx, 'rgba(255,255,255,0.35)', 1.6, ...edge.map((v, i) => (i % 2 ? v - 6 : v)));
    posts(ctx);
    beam(t, 290, 90);
    birds(t, 480, 74);
    if (weather !== 'fog') {
      // A sail, a buoy, and a seal who has been told about the singing.
      const out = f.still ? 700 : 420 + ((t * 4) % 420);
      at(ctx, out, 178 + Math.sin(t * 1.2) * 0.8 * rough(), 0.8, () => {
        poly(ctx, '#7d3f35', -11, 0, 12, 0, 8, 5, -8, 5);
        poly(ctx, '#fdf6e6', 0, -26, 0, -1, 13, -2);
        poly(ctx, '#e6d3b8', -1, -23, -1, -2, -10, -2);
      });
      const nod = Math.sin(t * 1.7) * 1.6 * rough();
      at(ctx, 520, 198 + nod, 1, () => {
        poly(ctx, '#d9443f', -6, 2, -3, -9, 3, -9, 6, 2);
        slab(ctx, '#f6f2e6', -4.4, -4, 8.8, 2.6);
        oval(ctx, '#ffe08a', 0, -11, 1.8);
      }, Math.sin(t * 1.3) * 0.12);
      const up = Math.min(1, Math.max(0, Math.sin(t * 0.35) * 3 - 0.6));
      within(ctx, 640, 190, 40, 22, () => {
      oval(ctx, '#5a5f6c', 660, 216 - up * 8, 7, 9);
      oval(ctx, '#7d8290', 658, 214 - up * 8, 4, 5);
      for (const dx of [-2.6, 2.6]) oval(ctx, '#20202a', 660 + dx, 212 - up * 8, 1.1);
      oval(ctx, '#20202a', 660, 214.6 - up * 8, 1.4, 1);
      });
      if (up > 0.1) stroke(ctx, 'rgba(255,255,255,0.7)', 1.2, 649, 212, 656, 211, 664, 212, 671, 211);
    }
    smoke(t, 1284, 60, 0.5, 2);
    stroke(ctx, '#5d4c3c', 1.2, 425, 266, 425, 254);
    poly(ctx, '#d9443f', 425, 254, 437 + blow(t) * 0.4, 257 + blow(t, 1) * 0.3, 425, 261);
    if (there.includes('gull') || says('gull')) gull(f, 895, 214, 0.9, says('gull'));
    if (there.includes('thistle')) thistle(ctx, 964, 296, blow(t));
    if (!f.story.items.includes('towel')) drawTowel(ctx, 1108, 314);
    if (!f.story.flags.cowGone) drawn('cow', tick(f), 1112, 310, 0.8, [86, 96, 76, 8], c => drawCow(c, 0, 0, says('cow'), f.clock));
    if (there.includes('tin')) drawn('tin', 0, 1106, 308, 0.8, [20, 20, 20, 6], c => drawTin(c, 0, 0));
    drawn('crab', tick(f), 256, 326, 1.1, [30, 48, 40, 8], c => drawCrab(c, 0, 0, t, f.story.items.includes('list') ? 'thistle' : 'bottle'));
  }

  function drawHarbour(f: Frame, t: number, says: (who: Speaker) => boolean, there: ReturnType<typeof visible>): void {
    waves(t, 772, 1160, 188, 230);
    beam(t, 865, 104);
    birds(t, 960, 60);
    smoke(t, 228, 138, 0.9, 1);
    smoke(t, 440, 112, 1, 2);
    smoke(t, 646, 150, 0.8, 3);
    smoke(t, 1604, 70, 1.5, 4);
    // Small boats, each with an opinion about the water.
    for (const [x, c, i] of [[812, '#d9534a', 0], [936, '#3f7f5a', 1], [1010, '#e0b04c', 2]] as const) {
      const y = 220 + Math.sin(t * 1.3 * rough() ** 0.5 + i * 2) * 1.8 * rough();
      at(ctx, x, y, 1, () => {
        oval(ctx, 'rgba(20,50,70,0.3)', 0, 7, 30, 3);
        poly(ctx, c, -29, -4, 31, -6, 21, 8, -20, 8);
        poly(ctx, '#f6f2e6', -29, -4, 31, -6, 30, -3, -28, -1);
        slab(ctx, '#f1eadb', -10, -17, 17, 13, 1);
        slab(ctx, '#4d7488', -7, -14, 7, 5, 1);
        stroke(ctx, '#7d5638', 2, 12, -5, 12, -42);
        stroke(ctx, 'rgba(60,50,60,0.6)', 0.8, 12, -42, 30, -6);
        poly(ctx, c, 12, -42, 22 + blow(t, i) * 0.5, -39, 12, -35);
      }, Math.sin(t * 1.1 + i) * 0.02 * rough());
    }
    washing(ctx, 262, 216, 30, blow(t, 1), 3);
    washing(ctx, 712, 226, 56, blow(t, 2), 8);
    bunting(ctx, 262, 160, 250, 14, blow(t) * 0.8);
    passers(t, f.still, 296, -20, 1720, 9);
    if (there.includes('gull')) gull(f, 1127, 214, 0.9, says('gull'));
    if (weather === 'rain') {
      // The captain and her tea, behind glass.
      within(ctx, 1292, 222, 52, 32, () => {
      slab(ctx, '#ffd98a', 1292, 222, 52, 32);
      drawCaptain(ctx, 1320, 306, says('captain'), f.clock);
      });
    } else if (weather !== 'fog') drawCaptain(ctx, 1250, 299, says('captain'), f.clock);
    drawFisher(ctx, 902, 300, says('fisher'), f.clock, f.still ? 0 : 1);
    drawn('boots', 0, 984, 302, 0.8, [34, 48, 44, 6], c => drawBoots(c, 0, 0));
    if (f.door) {
      slab(ctx, '#ffcf6b', 350, 213, 40, 83, [20, 20, 0, 0]);
      glow(ctx, 370, 262, 80, '255,206,110');
      for (const [x, r] of [[358, 5], [370, 6], [382, 5]]) {
        oval(ctx, '#7a4526', x, 250, r);
        slab(ctx, '#7a4526', x - r - 1, 256, r * 2 + 2, 40, 3);
      }
    }
    if (weather !== 'sun') for (const x of [740, 1016, 1470]) glow(ctx, x, 214, 46, '255,220,140');
  }

  function drawPub(f: Frame, t: number, says: (who: Speaker) => boolean): void {
    // Rain on the window, or whatever he has asked for.
    const w = WINDOW;
    within(ctx, w.x, w.y, w.w, w.h, () => {
    fade(ctx, w.x, w.y, w.w, w.h, ...LIGHT[weather].sky);
    poly(ctx, '#4d7a55', w.x, w.y + 60, w.x, w.y + 42, w.x + 24, w.y + 32, w.x + 56, w.y + 44, w.x + 56, w.y + 60);
    if (weather === 'sun') oval(ctx, '#fff8d2', w.x + 38, w.y + 15, 8);
    if (weather === 'rain') for (let i = 0; i < 14; i++) stroke(ctx, 'rgba(220,236,244,0.7)', 1, w.x + hash01(i, 3) * 56, w.y + ((hash01(i, 5) * 60 + t * 60) % 60), w.x + hash01(i, 3) * 56 - 1, w.y + ((hash01(i, 5) * 60 + t * 60) % 60) + 6);
    if (weather === 'wind') for (let i = 0; i < 3; i++) stroke(ctx, '#ffffff', 1.4, w.x + ((t * 90 + i * 40) % 90) - 20, w.y + 12 + i * 13, w.x + ((t * 90 + i * 40) % 90), w.y + 10 + i * 13);
    if (weather === 'fog') fade(ctx, w.x, w.y, w.w, w.h, 'rgba(222,229,228,0.7)', 'rgba(222,229,228,0.95)');
    });
    stroke(ctx, '#3a2620', 2.6, w.x + w.w / 2, w.y, w.x + w.w / 2, w.y + w.h);
    stroke(ctx, '#3a2620', 2.6, w.x, w.y + 24, w.x + w.w, w.y + 24);
    // The fire.
    const flick = 0.85 + Math.sin(t * 9) * 0.08 + Math.sin(t * 13.7) * 0.07;
    slab(ctx, '#4a2d24', 400, 270, 48, 9, 3);
    slab(ctx, '#6e4632', 406, 264, 36, 8, 3);
    for (const [c, r, k] of [['#d9532a', 20, 0], ['#f0943c', 14, 1], ['#ffe08a', 7, 2]] as const) {
      for (let i = -1; i <= 1; i++) {
        const h = r * (1.5 + Math.sin(t * (8 + i) + k + i * 2) * 0.3) * (i ? 0.72 : 1);
        poly(ctx, c, 424 + i * r * 0.7 - r * 0.5, 268, 424 + i * r * 0.7 - r * 0.42, 268 - h * 0.5, 424 + i * r * 0.7 + Math.sin(t * 6 + i) * 2, 268 - h * 1.3, 424 + i * r * 0.7 + r * 0.42, 268 - h * 0.5, 424 + i * r * 0.7 + r * 0.5, 268);
      }
    }
    glow(ctx, 424, 262, 170 * flick, '255,140,60');
    // Regulars along the wall, who have not gone home since the speech.
    for (const [x, i] of [[222, 2], [346, 5], [540, 8], [556, 3]] as const) person(ctx, x, 288, passer(i), { face: x < 400 ? 1 : -1, clock: t, arms: 'hold', talking: says('crowd') });
    // Table four.
    at(ctx, 178, 292, 1, () => {
      slab(ctx, '#241d28', -8, -38, 17, 36, 2);
      person(ctx, 0, -34, CAST.lawyer, { face: 1, clock: t, talking: says('lawyer'), sitting: true });
      slab(ctx, '#5d4133', -33, -52, 66, 5, 2);
      slab(ctx, '#8b6545', -33, -52, 66, 2, 1);
      for (const dx of [-28, 25]) slab(ctx, '#43302a', dx, -48, 4, 52);
      slab(ctx, '#c9863c', -14, -62, 7, 10, 1);
      slab(ctx, '#fdf3d6', 6, -54, 15, 2);
    });
    person(ctx, 296, 266, CAST.granny, { face: 1, clock: t, talking: says('granny'), sitting: true, arms: 'hold' });
    person(ctx, 264, 268, passer(9), { face: 1, clock: t, sitting: true });
    person(ctx, 330, 268, passer(6), { face: -1, clock: t, sitting: true });
    slab(ctx, '#5d4133', 252, 262, 92, 6, 2);
    slab(ctx, '#8b6545', 252, 262, 92, 2.4, 2);
    slab(ctx, '#43302a', 294, 268, 8, 30, 1);
    slab(ctx, '#43302a', 280, 296, 36, 5, 2);
    for (let i = 0; i < 8; i++) {
      slab(ctx, '#241d28', 262 + i * 8, 259 + (i % 2), 7, 3.4, 0.8);
      oval(ctx, '#ffffff', 264 + i * 8, 260.6 + (i % 2), 0.6);
      oval(ctx, '#ffffff', 267 + i * 8, 260.6 + (i % 2), 0.6);
    }
    for (let i = 0; i < 5; i++) slab(ctx, '#7fae6a', 304 + i * 1.4, 257 - i * 1.5, 13, 1.8, 0.4);
    drawn('donkey', tick(f), 512, 298, 1, [70, 100, 50, 8], c => drawDonkey(c, 0, 0, says('donkey'), t));
    // Behind the bar, the bar, and what is on it.
    person(ctx, 734, 236, CAST.dolors, { face: -1, clock: t, talking: says('dolors'), sitting: true, arms: says('dolors') ? 'hips' : 'hold' });
    bar(ctx);
    loaf(ctx);
    plates(ctx, Math.sin(t * 1.3) * 0.7);
    // Quim and his stool are one thing.
    under(596, 299, 15);
    slab(ctx, '#33211b', 593, 262, 6, 36);
    slab(ctx, '#33211b', 584, 295, 24, 4, 1);
    slab(ctx, '#7a2f3a', 582, 257, 28, 6, 3);
    stroke(ctx, '#5a4a3a', 9, 596, 254, 610, 258, 610, 278);
    person(ctx, 596, 256, CAST.quim, { face: 1, clock: t, talking: says('quim'), sitting: true, arms: 'hold' });
    slab(ctx, '#e0a94c', 609, 226 + Math.sin(t * 0.7) * 1.5, 7, 10, 1);
    slab(ctx, '#fdf3d6', 609, 224 + Math.sin(t * 0.7) * 1.5, 7, 3, 1);
    // The bill, which unrolls as far as the door.
    if (f.bill !== null || f.story.flags.bill) {
      const run = f.bill === null ? 1 : Math.min(1, f.bill / 2.2);
      const end = 712 - run * 610;
      if (run > 0.1) {
        poly(ctx, '#d9cfb4', 706, 232, 722, 232, 722, 300, 706, 300);
        poly(ctx, '#fdf6e0', end, 304, 716, 298, 722, 308, end, 316);
        for (let x = end + 14; x < 704; x += 9) stroke(ctx, 'rgba(120,80,60,0.55)', 0.9, x, 306.6 + (712 - x) * -0.003, x + 1, 313);
      }
      oval(ctx, '#d9cfb4', end, 308, 7, 8);
      oval(ctx, '#fdf6e0', end - 1.4, 308, 4.4, 5.4);
    }
  }

  const under = (x: number, y: number, r: number) => oval(ctx, 'rgba(20,10,20,0.3)', x, y, r, r * 0.17);

  function drawSquare(f: Frame, t: number, says: (who: Speaker) => boolean): void {
    const s = f.story;
    smoke(t, 158, 144, 0.8, 1);
    smoke(t, 398, 134, 0.9, 2);
    smoke(t, 724, 116, 0.9, 3);
    smoke(t, 1424, 24, 0.6, 5);
    birds(t, 860, 54);
    washing(ctx, 652, 206, 100, blow(t, 1), 5);
    washing(ctx, 868, 226, 96, blow(t, 2), 2);
    for (const [x, y, wide, drop] of [[90, 150, 214, 18], [308, 146, 230, 22], [752, 138, 284, 26]]) bunting(ctx, x, y, wide, drop, blow(t) * 0.8);
    // The banner.
    const sag = Math.sin(t * 1.1) * 1.4 + (weather === 'wind' ? Math.sin(t * 6) * 3 : 0);
    poly(ctx, '#fdf3d6', 470, 100, 580, 106 + sag, 690, 100, 690, 126, 580, 133 + sag, 470, 126);
    poly(ctx, '#d9443f', 470, 100, 580, 106 + sag, 690, 100, 690, 103, 580, 109 + sag, 470, 103);
    words(ctx, banner, 580, 122 + sag, 9, '#7a2f3a');
    passers(t, f.still, 297, 90, 1410, 6);
    // Water, up and down again.
    for (const s2 of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const k = (t * 0.9 + i / 9) % 1;
        oval(ctx, 'rgba(214,240,246,0.9)', 562 + s2 * (18 + k * 26), 238 - Math.sin(k * Math.PI) * 15 + k * 36, 1.7);
      }
    }
    if (f.splash !== null && f.splash < 1.1) {
      for (let i = 0; i < 26; i++) {
        const k = f.splash;
        const away = (hash01(i, 91) - 0.5) * 190;
        oval(ctx, i % 3 ? '#d6f0f6' : '#8fd4d8', SPLASH[0] + away * k, SPLASH[1] - 14 - (60 + hash01(i, 93) * 110) * k + 150 * k * k, 4 * (1.2 - k), 5 * (1.2 - k));
      }
    }
    // The band. One plays a wedding, one a funeral, and one has not noticed.
    person(ctx, 142, 298, CAST.piper, { face: 1, clock: t, talking: says('piper'), arms: 'hold' });
    at(ctx, 158, 266, 0.5, () => {
      for (const [dx, dy] of [[-22, -52], [-8, -58], [8, -52]]) stroke(ctx, '#241d28', 4, dx * 0.4, 0, dx, dy);
      oval(ctx, '#8a2f42', 0, 6, 24 + Math.sin(t * 4) * 2, 15);
      stroke(ctx, '#241d28', 4, 14, 8, 24, 38);
    });
    person(ctx, 200, 300, CAST.drummer, { face: 1, clock: t });
    oval(ctx, '#c9453d', 208, 274, 13, 14);
    oval(ctx, '#fdf3d6', 210, 274, 10.5, 12);
    stroke(ctx, '#7d5638', 2, 220, 254, 212, 264 + Math.sin(t * 9) * 6);
    person(ctx, 258, 298, CAST.horn, { face: -1, clock: t, arms: 'hold' });
    stroke(ctx, '#e0b04c', 4, 246, 248, 234, 248, 226, 242);
    poly(ctx, '#f0c86a', 230, 246, 218, 228, 214, 246);
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.45 + i / 3) % 1;
      if (k > 0.05 && k < 0.95) words(ctx, '♪', 176 + i * 26 + Math.sin(k * 7) * 5, 218 - k * 44, 9, ['#7a2f3a', '#2f567a', '#2f6a58'][i]);
    }
    // The cat, whose job it is.
    at(ctx, 1286, 236, 1, () => {
      oval(ctx, '#d98a3c', 0, -8, 18, 8);
      oval(ctx, '#f0a85a', -3, -10 - Math.sin(t * 1.2) * 0.5, 14, 5);
      oval(ctx, '#d98a3c', -16, -12, 8, 7);
      poly(ctx, '#d98a3c', -22, -16, -20, -23, -16, -18);
      poly(ctx, '#d98a3c', -14, -18, -11, -23, -9, -16);
      stroke(ctx, '#6a3a1a', 1.1, -20, -12, -17, -11.4);
      for (const dx of [-3, 3, 9]) stroke(ctx, '#a55a22', 1.6, dx, -15, dx + 1, -9);
      stroke(ctx, '#d98a3c', 4, 16, -5, 24, 2, 22 + Math.sin(t * 1.4) * 5, 14);
    });
    if (weather !== 'fog') {
      const taken = aloft(f.paco);
      if (!taken || !s.flags.gullGone) drawn(`hat${+!!s.flags.gullGone}`, 0, HAT.x, HAT.y, 1, [22, 18, 22, 8], c => drawHat(c, 0, 0, !s.flags.gullGone));
      if (!s.flags.gullGone && !taken) gull(f, HAT.x + 2, HAT.y - 8, 0.8, says('gull'));
    }
    if (s.flags.gullGone) gull(f, 1120, 148, 0.95, says('gull'));
    person(ctx, 702, 300, CAST.hamish, { face: f.paco.x < 690 ? -1 : 1, clock: t, talking: says('hamish'), arms: f.paco.turn ? 'up' : says('hamish') ? 'down' : 'hips' });
    drawn('tower', tick(f), 932, 300, 1, [70, 250, 70, 10], c => drawTower(c, 0, 0, !!s.flags.fed, says('tower'), t));
    if (!s.flags.fed) {
      slab(ctx, '#fdf3d6', 846, 262, 22, 16, 1);
      stroke(ctx, '#7d5638', 2, 857, 278, 857, 299);
      words(ctx, 'NO!', 857, 274, 9.5, '#c9453d');
    }
    if (!s.flags.fed) person(ctx, 825, 285, CAST.nuria, { face: -1, clock: t, talking: says('nuria'), arms: 'fold' });
  }

  function drawHouse(f: Frame, t: number, says: (who: Speaker) => boolean): void {
    person(ctx, 288, 234, CAST.avia, { face: 1, clock: t, talking: says('avia'), sitting: true, arms: 'hold' });
    ctx.save();
    ctx.globalAlpha = 0.62;
    person(ctx, 490, 232 + Math.sin(t * 1.2) * 3, CAST.ferran, { face: -1, clock: t, talking: says('ferran'), sitting: true, arms: 'hold' });
    ctx.restore();
    supper(ctx, t);
    drawn('dog', tick(f), 190, 332, 1, [40, 76, 56, 8], c => drawDog(c, 0, 0, says('dog'), f.clock));
  }

  /** It opens round him, as far as he can see. */
  const fog = (about: number) =>
    over('fog', PW * 2, '#dae2e1', 7, (x, y) => ramp((Math.hypot(x - PW, (y - 142) * 1.05) - 26) / 120) * 0.97, Math.round(about / PIXEL) - PW);

  function air(f: Frame): void {
    const t = f.still ? 0 : f.clock;
    if (weather === 'rain') {
      for (let i = 0; i < 150; i++) {
        const deep = hash01(i, 69);
        const y = (hash01(i, 61) * H + t * (360 + deep * 300)) % H;
        const x = (((hash01(i, 67) * (W + 80) - y * 0.16 - f.camera * (0.4 + deep * 0.8)) % W) + W) % W;
        stroke(ctx, `rgba(214,232,240,${0.25 + deep * 0.35})`, 0.7 + deep * 0.7, x, y, x - 1.6 - deep, y + 6 + deep * 8);
      }
    } else if (weather === 'wind') {
      for (let i = 0; i < 9; i++) {
        const x = ((hash01(i, 71) * 900 + t * (330 + i * 22)) % 900) - 130;
        const y = 40 + hash01(i, 73) * 250;
        stroke(ctx, 'rgba(255,255,255,0.4)', 1.3, x, y, x + 40, y - 3, x + 78, y + 2);
        // Leaves, and somebody's receipt.
        const lx = ((hash01(i, 75) * 900 + t * (190 + i * 20)) % 900) - 130;
        at(ctx, lx, 120 + hash01(i, 77) * 190 + Math.sin(t * 5 + i) * 14, 1, () => (i === 4 ? slab(ctx, '#fdf3d6', -3, -2, 7, 4) : oval(ctx, i % 2 ? '#c9863c' : '#7fae6a', 0, 0, 3.4, 1.7)), t * 6 + i);
      }
      const lap = t % 11;
      if (!f.still && lap < 2.4) drawn('sheep', tick(f), -30 + lap * 300, 86 + Math.sin(lap * 4) * 20, 0.9, [28, 28, 28, 28], c => drawSheep(c, 0, 0, lap * 2.4));
    } else if (weather === 'fog') {
      for (let i = 0; i < 6; i++) {
        const x = ((((hash01(i, 81) * 900 + t * (5 + i * 2) - f.camera * 0.8) % 960) + 960) % 960) - 160;
        oval(ctx, 'rgba(236,241,240,0.2)', x, 130 + i * 40, 150, 14);
      }
    }
  }

  function vision(f: Frame): void {
    if (!f.vision) return;
    const { of, age } = f.vision;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, age * 2, (3 - age) * 2));
    ctx.fillStyle = 'rgba(50,26,8,0.62)';
    ctx.fillRect(0, 0, W, H);
    ctx.translate(320, 136);
    for (let i = 0; i < 16; i++) {
      ctx.rotate(Math.PI / 8);
      poly(ctx, i % 2 ? 'rgba(255,214,110,0.32)' : 'rgba(255,236,170,0.18)', 0, 0, -26, -380, 26, -380);
    }
    glow(ctx, 0, 0, 150, '255,240,180');
    oval(ctx, 'rgba(255,240,180,0.85)', 0, 0, 72);
    if (of === 'steak') drawSteak(ctx, 0, 0, f.still ? 0 : age);
    else drawPancetta(ctx, f.still ? 0 : age);
    for (let i = 0; i < 10; i++) {
      const a = i * 0.63 + age;
      stroke(ctx, '#fff8dc', 2, Math.cos(a) * 88, Math.sin(a) * 78 - 3, Math.cos(a) * 88, Math.sin(a) * 78 + 3);
      stroke(ctx, '#fff8dc', 2, Math.cos(a) * 88 - 3, Math.sin(a) * 78, Math.cos(a) * 88 + 3, Math.sin(a) * 78);
    }
    ctx.restore();
  }

  function draw(f: Frame): void {
    const s = f.story;
    const now = stageOf(s);
    if (now !== stage || s.weather !== weather) {
      stage = now;
      weather = s.weather;
      rebuild();
    }
    ctx.setTransform(1 / PIXEL, 0, 0, 1 / PIXEL, 0, 0);
    const there = visible(s);
    const says = (who: Speaker) => f.speaking === who;
    const t = f.still ? 0 : f.clock;
    const outside = stage !== 'pub' && stage !== 'house';
    const cam = Math.round(f.camera / PIXEL) * PIXEL;
    if (outside) far.draw(cam * FAR);
    else {
      ctx.fillStyle = '#1c1216';
      ctx.fillRect(0, 0, W, H);
    }
    main.draw(cam);
    // A room has corners.
    if (!outside) over('room', PW, '#140814', 8, (x, y) => 0.6 * ramp((Math.hypot(x - PW / 2, y - 95) - 95) / 120));
    ctx.save();
    ctx.translate(-cam, 0);
    if (stage === 'beach') drawBeach(f, t, says, there);
    else if (stage === 'harbour') drawHarbour(f, t, says, there);
    else if (stage === 'pub') drawPub(f, t, says);
    else if (stage === 'square') drawSquare(f, t, says);
    else drawHouse(f, t, says);
    ctx.restore();
    if (outside && weather === 'fog') fog(Math.min(W - 60, Math.max(60, f.paco.x - cam)));
    ctx.save();
    ctx.translate(-cam, 0);
    if (stage === 'beach') {
      if (there.includes('empty')) drawn('empty', 0, 598, 303, 0.75, [30, 72, 32, 8], c => drawCask(c, 0, 0, 1, ''));
      if (there.includes('full')) drawn('full', 0, 698, 303, 0.75, [30, 72, 32, 8], c => drawCask(c, 0, 0, 1, notYet));
    }
    if (stage !== 'house') drawPaco(ctx, f.paco.x, f.paco.y, f.paco, f.paco.turn, aloft(f.paco));
    ctx.restore();
    if (stage !== 'house') near.draw(cam * NEAR);
    if (outside) air(f);
    vision(f);
    page.drawImage(small, 0, 0, W, H);
  }

  return { draw, toLogical: screen.toLogical };
}

