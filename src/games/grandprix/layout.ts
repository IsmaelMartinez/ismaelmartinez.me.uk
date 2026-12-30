/**
 * Where everything stands that is read while driving, in CSS pixels, as arithmetic and nothing else: the page is given these boxes
 * (`arrange`) and the stylesheet only dresses what is in them, so what a test holds of the numbers here is so on the screen.
 *
 * One order on every screen: who and where at the left edge, the time and the map at the right, the car's own figures in one strip
 * at the foot, the mirror at the top in the middle, and right under it the one line there is for words. Each has its box in every
 * kind of session and keeps it, whatever comes or goes. What lies between (`middle`) is the road, and is nobody's.
 */
/** Width over height of the whole rear view; each mirror on the car shows a little more than half of it. */
export const REAR_ASPECT = 4.2;
/** Where in the rear camera's picture the hanging mirror looks, for `p` from -1 to 1 across the glass (GLSL). Left and right are swapped, as
 * in any mirror: that camera faces backwards, so what is on its left is on the driver's right. The car's own pair has it in `mirrorUv`. */
export const MIRRORED = 'vec2(0.5) + p * vec2(-0.5, 0.5)';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** The names are those of the `data-box` attributes in the page. */
export type Spot = 'place' | 'table' | 'mirror' | 'line' | 'clock' | 'lap' | 'map' | 'pause' | 'car';
export interface Layout {
  /** A desk, a phone on its side, or one held upright. */
  shape: 'desk' | 'side' | 'tall';
  /** How much larger than on a phone. */
  k: number;
  /** The same for the strip with the car in it, which has to fit between the thumbs. */
  kc: number;
  boxes: Record<Spot, Box>;
  thumbs: Record<'pad' | 'gas' | 'brake' | 'boost' | 'pit', Box> | null;
  /** How much of their full size the pedals have, where a short screen held upright has no room for the stack of them. */
  fit: number;
  middle: Box;
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export const smallScreen = (w: number, h: number): boolean => Math.min(w, h) <= 520;

/**
 * Where the mirror hangs over the picture: half its width and half its height as shares of the picture's, and the pixels
 * above its glass. Small enough that a phone keeps its road, held either way, and wide enough to tell a car in it.
 */
export function hanging(width: number, height: number): { half: number; tall: number; top: number; under: number } {
  const phone = smallScreen(width, height);
  // Upright on a phone it has what the place and the clock leave between them.
  const half = width > height ? (phone ? 0.104 : 0.12) : phone ? Math.min(0.2, Math.max(0.16, 0.5 - 110 / width)) : 0.11;
  const tall = (half * width) / REAR_ASPECT / height;
  const top = phone ? 10 : 14;
  // The frame goes a little way round the glass (see post.ts).
  return { half, tall, top, under: top + tall * 2 * height * 1.07 };
}

/** What a phone keeps for itself at its edges: the notch, the corners and the bar at the foot. The picture runs under them, and nothing to be read or pressed does. */
export interface Insets { left: number; right: number; foot: number }
export const NONE: Insets = { left: 0, right: 0, foot: 0 };
/** Px between the pedals and the foot of the screen, and how high the stack of them is upright: gas, brake, boost, pits and what is between. */
const FOOT = 22;
/** Px from the left edge to the wheel, clear of the strip where a swipe is the phone's own way back, and from the right edge to the pedals. */
const [WHEEL, EDGE] = [30, 18];
const STACK = 78 * (1.45 + 1 + 0.78 + 0.6) + 70;
/** The least there may be for the strip with the car in it, which has to have the car, the speed and the gear in it. */
const STRIP = 140;

/** How far the thumbs' things keep from the edges: the wheel, the pedals, and both from the foot. */
const clearOf = (n: Insets): { in: number; by: number; up: number } => ({ in: Math.max(WHEEL, n.left + 6), by: Math.max(EDGE, n.right), up: Math.max(FOOT, n.foot + 6) });

/** The buttons under the thumbs, as the stylesheet has them. */
function thumbsAt(w: number, h: number, tall: boolean, fit: number, n: Insets): NonNullable<Layout['thumbs']> {
  const b = tall ? 78 * fit : clamp(0.19 * Math.min(w, h), 64, 104);
  const { by: edge, in: from, up: foot } = clearOf(n);
  const right = w - edge - b;
  const pad = { x: from, y: h - foot - b, w: 0.94 * (tall ? w - edge - b - 14 : 0.42 * w) - from, h: b };
  const gas = { x: right, y: h - foot - b * 1.45, w: b, h: b * 1.45 };
  if (tall) return {
    pad, gas, brake: { x: right, y: gas.y - 26 * fit - b, w: b, h: b },
    boost: { x: right, y: h - (foot + b * 2.45 + 52 * fit) - b * 0.78, w: b, h: b * 0.78 }, pit: { x: right, y: h - (foot + b * 3.23 + 70 * fit) - b * 0.6, w: b, h: b * 0.6 }
  };
  const up = foot + b * 1.45 + (h <= 385 ? 16 : 30);
  return {
    pad, gas, brake: { x: right - 34 - b, y: h - foot - b, w: b, h: b },
    boost: { x: right, y: h - up - b * 0.78, w: b, h: b * 0.78 }, pit: { x: right - 34 - b, y: h - up - b * 0.6, w: b, h: b * 0.6 }
  };
}

/** Rows of the table where there is room for the field, and where there is not. */
export const ROWS = { desk: 8, phone: 3 };

export function layoutOf(w: number, h: number, touch: boolean, n = NONE): Layout {
  const phone = smallScreen(w, h);
  const tall = phone && w < h;
  const shape = !phone ? 'desk' : tall ? 'tall' : 'side';
  // The margin, and the width of the columns at either edge: never as far in as a quarter of the picture.
  const m = phone ? 10 : 18;
  const [ml, mr, mf] = [Math.max(m, n.left), Math.max(m, n.right), Math.max(m, n.foot)];
  const k = phone ? 1 : Math.max(1, Math.min(clamp((Math.min(w, h) / 900) * 1.5, 1.1, 1.9), (0.25 * w - m - 4) / 113));
  const [col, row, gap] = [113 * k, 18 * k, 4 * k];
  const hung = hanging(w, h);
  const mirror = { x: w / 2 - hung.half * w - 3, y: hung.top - 3, w: 2 * hung.half * w + 6, h: 2 * hung.tall * h + 6 };
  const line = { x: 0, y: Math.ceil(hung.under) + 3, w: 0, h: 22 * (phone ? 1 : Math.min(k, 1.55)) };
  // Upright the line runs the whole width, over the columns; elsewhere between them.
  line.w = tall ? w - 2 * 8 : Math.min(490 * k, w - 2 * (Math.max(ml, mr) + col + 6));
  line.x = (w - line.w) / 2;
  const top = { w: tall ? Math.min(col, mirror.x - Math.max(ml, mr) - 5) : col, h: 25 * k };
  const under = tall ? line.y + line.h + gap : m + top.h + gap;
  const right = w - mr - col;
  const map = (tall ? 58 : 56) * k;
  const lap = { x: right, y: under, w: col, h: row };
  // Upright the stack ends below the map, and so below the pause as well, which would take a press meant for the pits.
  const fit = tall ? Math.min(1, (h - clearOf(n).up - (lap.y + row + gap + map + gap)) / STACK) : 1;
  const thumbs = touch ? thumbsAt(w, h, tall, fit, n) : null;
  // The strip lies between the thumbs, or over the pad upright and wherever they leave too little.
  let car: Box;
  let kc = k;
  if (!thumbs) {
    const width = Math.min(290 * k, w - 2 * m);
    car = { x: (w - width) / 2, y: h - mf - 32 * k, w: width, h: 32 * k };
  } else if (tall || thumbs.brake.x - 10 - (thumbs.pad.x + thumbs.pad.w + 10) < STRIP) {
    // Beside the pedals in either case: no wider than what they leave.
    const width = tall ? thumbs.pad.w : thumbs.brake.x - 10 - thumbs.pad.x;
    kc = clamp(width / 200, 1, k);
    car = { x: thumbs.pad.x, y: thumbs.pad.y - 8 - 32 * kc, w: width, h: 32 * kc };
  } else {
    const x = thumbs.pad.x + thumbs.pad.w + 10;
    const width = thumbs.brake.x - 10 - x;
    kc = clamp(width / 200, 1, k);
    car = { x, y: h - mf - 32 * kc, w: width, h: 32 * kc };
  }
  // On a very short screen held upright the columns reach further down than that.
  const from = tall ? Math.max(0.22 * h, under + row * ROWS.phone) : 0.22 * h;
  return {
    shape, k, kc, thumbs, fit,
    boxes: {
      place: { x: ml, y: m, ...top }, table: { x: ml, y: under, w: col, h: row * (phone ? ROWS.phone : ROWS.desk) },
      mirror, line,
      clock: { x: w - mr - top.w, y: m, ...top }, lap,
      map: { x: w - mr - map, y: lap.y + row + gap, w: map, h: map },
      // To press it is 44 on any screen; it is drawn smaller, in the middle of that.
      pause: { x: right - 7, y: lap.y + row + gap - 7, w: 44, h: 44 },
      car
    },
    middle: { x: w / 4, y: from, w: w / 2, h: car.y - from }
  };
}

/** The stylesheet asks the browser for them, and here they are read back in pixels. */
export function insetsOf(root: HTMLElement): Insets {
  const own = getComputedStyle(root);
  const px = (name: string): number => parseFloat(own.getPropertyValue(name)) || 0;
  return { left: px('--nl'), right: px('--nr'), foot: px('--nb') };
}

/** Puts everything on its spot. What is not in the page at the moment keeps no other. */
export function arrange(root: HTMLElement, touch: boolean, w: number, h: number, n = NONE): Layout {
  const l = layoutOf(w, h, touch, n);
  for (const s of ['desk', 'side', 'tall'] as const) root.classList.toggle(`gp-at-${s}`, s === l.shape);
  const px = (v: number): string => `${Math.round(v * 10) / 10}px`;
  root.style.setProperty('--u', px(12 * l.k));
  root.style.setProperty('--uc', px(12 * l.kc));
  root.style.setProperty('--fit', l.fit.toFixed(3));
  for (const [name, v] of Object.entries(clearOf(n))) root.style.setProperty(`--${name}`, px(v));
  root.style.setProperty('--clock', px(Math.min(25 * l.k, l.boxes.clock.w / 3.9)));
  // What is up only while the car stands still hangs below the line, and upright below the columns as well.
  const low = l.shape === 'tall' ? l.boxes.map : l.boxes.line;
  root.style.setProperty('--low', px(low.y + low.h + 8));
  for (const e of root.querySelectorAll<HTMLElement>('[data-box]')) {
    const b = l.boxes[e.dataset.box as Spot];
    Object.assign(e.style, { left: px(b.x), top: px(b.y), width: px(b.w), height: px(b.h) });
  }
  return l;
}
