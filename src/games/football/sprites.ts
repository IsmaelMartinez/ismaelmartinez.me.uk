/**
 * Sprite baking and the CALCIO '90 palette.
 *
 * Every colour the cabinet paints lives in {@link PALETTE} and every value is
 * on the Mega Drive's 3-bit-per-channel ladder (00/24/49/6D/92/B6/DB/FF), which
 * `tests/games/football-render.test.ts` asserts by scanning every drawing
 * file for hex literals. The palette sits here rather than in
 * render.ts because sprites.ts is the lowest layer that puts pixels down;
 * render.ts re-exports it so callers have one import.
 *
 * The players are posed and rasterised by rig.ts and coloured here, per kit and
 * per man, into offscreen canvases the first time each picture is wanted. The
 * drawings are shared, only the colours change, so twelve kits cost no more
 * artwork than one. Nothing here touches `document`
 * at module load: `createSpriteSheet()` is called from the renderer, which
 * only ever exists in the browser.
 */

import {
  ACTIONS,
  CELL_H,
  CELL_W,
  Mat,
  RUN_FRAMES,
  drawFigure,
  drawShadow,
  matOf,
  stride,
  toneOf,
  type Action,
  type Drawing,
  type Posture
} from './rig';

/** The whole cabinet's colour set. Ladder-legal by construction. */
export const PALETTE = {
  black: '#000000',
  white: '#FFFFFF',

  grass: '#249224',
  speckleLight: '#49B624',
  speckleDark: '#006D00',

  goalFrame: '#DBDBDB',

  flag: '#FF0000',

  boot: '#242424',
  outline: '#000000',
  glove: '#FFDB49',

  ballWhite: '#FFFFFF',
  ballPatch: '#242424',

  hudPanel: '#002400',
  hudRule: '#B6FFDB',
  hudText: '#FFFFFF',
  scoreOutline: '#004924',

  radarMarking: '#B6FFDB',
  radarView: '#FF0000',
  radarBall: '#FFFFFF',

  triangle: '#FFDB00',
  triangleOutline: '#492400',
  /**
   * The marker's other colour, and the HUD arrow's: the A button under the
   * thumb is a shot rather than a clearance. Red is the one hue on the ladder
   * that cannot be mistaken for the gold marker, the mint chalk or the grass,
   * and it is already the cabinet's "look here" colour on the radar.
   */
  shotArmed: '#FF0000',
  /**
   * The marker's third colour, and the HUD arrow's: the ball is in the air,
   * this man can reach it, and A is a header or a volley rather than a slide
   * tackle. Sky blue because it is already the cabinet's "up there" hue — the
   * radar draws the human side in it — and because it is the one remaining
   * step on the ladder that is mistakable for neither the gold marker, the red
   * shot cue, the mint chalk nor the grass.
   */
  airArmed: '#49DBFF',
  markerIdle: '#B6FFDB',
  markerPicked: '#FFDB00',

  bannerText: '#B6FFDB',
  bannerShadow: '#0049DB',

  menuBar: '#FF4900',
  menuBarLight: '#FF9200',
  menuBarDark: '#920000',
  menuSelected: '#0049DB',
  menuText: '#000000',

  titleBand: '#DB0000',
  titleRuleDark: '#920000',
  titleRuleGreen: '#00B649',

  /* --- the stadium --- */
  grassDeep: '#006D24',
  grassLight: '#49B624',
  grassGlow: '#6DDB24',
  grassWorn: '#92B649',
  grassMud: '#B69249',
  grassShade: '#246D24',
  figureShadow: '#004900',
  castShadow: '#006D00',
  chalk: '#DBFFDB',
  concrete: '#B6B6B6',
  concreteDark: '#929292',
  concreteDeep: '#6D6D6D',
  seat: '#2449B6',
  netShade: '#B6B6DB',
  netCord: '#DBDBFF',
  boardBlue: '#0049DB',
  boardRed: '#DB0024',
  boardGreen: '#009249',
  boardGold: '#FFDB00',
  boardNavy: '#000049',
  glass: '#92DBFF',
  steel: '#6D6D92',
  camera: '#242449',

  /* --- the sky and the menus --- */
  sky: '#24B6FF',
  skyMid: '#6DDBFF',
  skyLow: '#B6FFFF',
  cloudShade: '#DBDBFF',
  night: '#000049',
  panel: '#FFFFDB',
  panelAlt: '#FFDB92',
  panelInk: '#000049',
  gold: '#FFDB24',
  goldLight: '#FFFFB6',
  goldDark: '#B66D00',
  hudPanelLight: '#004924',
  hudLabel: '#92DB6D',

  /* --- people --- */
  skinPale: '#FFDBB6',
  skinLight: '#FFB692',
  skinTan: '#DB9249',
  skinBrown: '#B66D49',
  skinDeep: '#924924',
  /** The shades of the close-ups' skins and of white kit. */
  linenDeep: '#9292B6',
  linenShade: '#B6B6DB',
  linen: '#DBDBFF',
  linenLine: '#6D6D92',
  fleshRose: '#924949',
  fleshPeach: '#DB926D',
  fleshShine: '#FFFFDB',
  fleshRust: '#6D2424',
  fleshRed: '#922424',
  fleshOchre: '#B66D24',
  fleshGold: '#FFB66D',
  fleshPlum: '#492424',
  fleshNight: '#240000',

  hairBlack: '#242424',
  hairBrown: '#6D4900',
  hairBlond: '#FFDB49',
  hairGinger: '#DB4900',
  hairGrey: '#B6B6B6'
} as const;

/** Confetti colours for the terrace crowd and the champion screen. */
export const CROWD_COLOURS: readonly string[] = [
  '#FF0000',
  '#FFDB00',
  '#0049DB',
  '#FFFFFF',
  '#49DBFF',
  '#DB9249'
];

/* ------------------------------------------------------------------ */
/* ladder arithmetic                                                   */

const RUNGS: readonly number[] = [0x00, 0x24, 0x49, 0x6d, 0x92, 0xb6, 0xdb, 0xff];

const shades = new Map<string, string>();

/**
 * A colour moved `steps` rungs up (lighter) or down (darker) the 3-bit ladder,
 * every channel together. This is where a kit's highlight and shadow come
 * from: twenty-six strips cannot each declare three tones by hand, and a tone
 * worked out on the ladder can never leave it.
 */
export function shade(hex: string, steps: number): string {
  const key = hex + steps;
  let out = shades.get(key);
  if (!out) {
    out = '#';
    for (let i = 1; i < 7; i += 2) {
      const rung = Math.round(parseInt(hex.slice(i, i + 2), 16) / 36.43);
      const next = RUNGS[Math.max(0, Math.min(7, rung + steps))];
      out += next.toString(16).padStart(2, '0').toUpperCase();
    }
    shades.set(key, out);
  }
  return out;
}

/**
 * Seven tones of a colour for the close-ups, which have the room for them: deep
 * shadow, shadow, plain, lit, light, a shine, and the line where one limb
 * passes in front of another. Most of a shirt is plain or lit, and that has to
 * be the side's own colour: one with room above it is itself in both, one at
 * the top of the ladder is itself in the light and a rung down out of it.
 * White falls away into blue, as white kit does under a sky.
 */
export type Ramp = readonly [string, string, string, string, string, string, string];

export function ramp(hex: string): Ramp {
  if (hex.toUpperCase() === PALETTE.white) return WHITE_RAMP;
  const step = (...by: number[]) => by.map(n => shade(hex, n)) as unknown as Ramp;
  if (luma(hex) < 45) return step(-2, -1, 0, 0, 1, 2, -3);
  return /ff/i.test(hex) ? step(-3, -2, -1, 0, 0, 2, -4) : step(-3, -2, 0, 0, 1, 2, -4);
}

const WHITE_RAMP: Ramp = [PALETTE.linenDeep, PALETTE.linenShade, PALETTE.linen, PALETTE.white, PALETTE.white, PALETTE.white, PALETTE.linenLine];

/** Skin by hand: worked out on the ladder it goes grey in the shade, where skin goes red. */
const SKIN_RAMPS: Readonly<Record<string, Ramp>> = {
  [PALETTE.skinPale]: [PALETTE.fleshRose, PALETTE.fleshPeach, PALETTE.skinLight, PALETTE.skinPale, PALETTE.skinPale, PALETTE.fleshShine, PALETTE.fleshRust],
  [PALETTE.skinLight]: [PALETTE.fleshRed, PALETTE.skinBrown, PALETTE.fleshPeach, PALETTE.skinLight, PALETTE.skinLight, PALETTE.skinPale, PALETTE.fleshRust],
  [PALETTE.skinTan]: [PALETTE.fleshRust, PALETTE.skinDeep, PALETTE.fleshOchre, PALETTE.skinTan, PALETTE.skinTan, PALETTE.fleshGold, PALETTE.triangleOutline],
  [PALETTE.skinBrown]: [PALETTE.fleshPlum, PALETTE.fleshRust, PALETTE.skinDeep, PALETTE.skinBrown, PALETTE.skinBrown, PALETTE.fleshPeach, PALETTE.fleshNight],
  [PALETTE.skinDeep]: [PALETTE.fleshNight, PALETTE.fleshPlum, PALETTE.fleshRust, PALETTE.skinDeep, PALETTE.skinDeep, PALETTE.skinBrown, PALETTE.fleshNight]
};

export const skinRamp = (hex: string): Ramp => SKIN_RAMPS[hex.toUpperCase()] ?? ramp(hex);

/** Perceived brightness, 0..255. */
export function luma(hex: string): number {
  return (
    parseInt(hex.slice(1, 3), 16) * 0.299 +
    parseInt(hex.slice(3, 5), 16) * 0.587 +
    parseInt(hex.slice(5, 7), 16) * 0.114
  );
}

/** The fold in a shirt: darker cloth on a bright kit, a sheen on a black one. */
export function foldOf(hex: string): string {
  return luma(hex) < 40 ? shade(hex, 2) : shade(hex, -1);
}

/* ------------------------------------------------------------------ */
/* sprite masks                                                        */

export const BALL_MIN = 6;
const BALL_MAX = 8;
export const BALL_SPINS = 4;
export const MARKER_SIZE = 9;

type Mask = readonly string[];

/** The ring round the controlled man's feet, wide as he is with his arms out. */
/** The pointer over the controlled man's head, which nothing is ever drawn on top of. */
const POINTER_MASK: Mask = ['ooooooooo', 'oyyyyyyyo', '.oyyyyyo.', '..oyyyo..', '...oyo...', '....o....'];

const RING_MASK: Mask = [
  '......yyyyyyy......',
  '...yyyyyyyyyyyyy...',
  '.yyyy.........yyyy.',
  'yyy.............yyy',
  'yy...............yy',
  'yyy.............yyy',
  'oyyyy.........yyyyo',
  '.ooyyyyyyyyyyyyyoo.',
  '...oooyyyyyyyooo...',
  '......ooooooo......'
];

/** Corner-cross landing marker: a diamond the stick moves between. */
const MARKER_MASK: Mask = [
  '....m....',
  '...m.m...',
  '..m...m..',
  '.m.....m.',
  'm.......m',
  '.m.....m.',
  '..m...m..',
  '...m.m...',
  '....m....'
];

/** Sixteen facings, clockwise from north. */
export const FACINGS = 16;

/** One picture of a man: what he is doing, how far into it, and where he looks. */
export interface Frame {
  do: Action | 'run' | 'walk';
  /** Which picture of it; runs and walks go round, everything else holds its last. */
  at?: number;
  facing: number;
}

/** The posture a frame asks for. */
function postureOf(frame: Frame): Posture {
  const at = Math.max(0, Math.floor(frame.at ?? 0));
  if (frame.do === 'run') return stride(at % RUN_FRAMES, 1);
  if (frame.do === 'walk') return stride(at % RUN_FRAMES, 0.12);
  const strip: readonly Posture[] = ACTIONS[frame.do];
  return strip[Math.min(at, strip.length - 1)];
}

const keyOf = (f: Frame): string => {
  const at = Math.max(0, Math.floor(f.at ?? 0));
  const last = f.do === 'run' || f.do === 'walk' ? at % RUN_FRAMES : Math.min(at, ACTIONS[f.do].length - 1);
  return `${f.do}${last}/${((f.facing % FACINGS) + FACINGS) % FACINGS}`;
};

/* ------------------------------------------------------------------ */
/* who the players are                                                 */

export interface Look {
  hair: string;
  skin: string;
}

const LOOKS: readonly Look[] = [
  { hair: PALETTE.hairBlack, skin: PALETTE.skinTan },
  { hair: PALETTE.hairBrown, skin: PALETTE.skinLight },
  { hair: PALETTE.hairBlond, skin: PALETTE.skinLight },
  { hair: PALETTE.hairBlack, skin: PALETTE.skinBrown },
  { hair: PALETTE.hairGinger, skin: PALETTE.skinPale },
  { hair: PALETTE.hairBlack, skin: PALETTE.skinDeep },
  { hair: PALETTE.hairGrey, skin: PALETTE.skinLight }
];
const SQUAD: readonly number[] = [1, 0, 3, 2, 0, 1, 5, 4, 0, 2, 3, 6, 1];
const SQUAD_CMR: readonly number[] = [5, 3, 5, 5, 3, 5, 3];

/**
 * Which look a shirt wears. A pure function of the side and the shirt, so a
 * man keeps his hair from one match to the next.
 */
export function lookFor(code: string, idx: number): number {
  if (code === 'CMR') return SQUAD_CMR[idx % SQUAD_CMR.length];
  let salt = 0;
  for (let i = 0; i < code.length; i++) salt = salt * 5 + code.charCodeAt(i);
  return SQUAD[(salt + idx * 2) % SQUAD.length];
}

/* ------------------------------------------------------------------ */
/* baking                                                              */

export function newCanvas(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

/** Bake `paint` once into a canvas of its own. */
export function bake(
  w: number,
  h: number,
  paint: (ctx: CanvasRenderingContext2D) => void
): HTMLCanvasElement {
  const canvas = newCanvas(w, h);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    paint(ctx);
  }
  return canvas;
}

/** Paint a character mask into a fresh canvas, one fillRect run per colour. */
function bakeMask(rows: Mask, colours: Record<string, string>): HTMLCanvasElement {
  return bake(rows[0].length, rows.length, ctx => paintMask(ctx, rows, colours, 0, 0));
}

function paintMask(
  ctx: CanvasRenderingContext2D,
  rows: Mask,
  colours: Record<string, string>,
  ox: number,
  oy: number
): void {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    let start = 0;
    for (let x = 1; x <= row.length; x++) {
      if (x < row.length && row[x] === row[start]) continue;
      const colour = colours[row[start]];
      if (colour) {
        ctx.fillStyle = colour;
        ctx.fillRect(ox + start, oy + y, x - start, 1);
      }
      start = x;
    }
  }
}

/** The numbers on the shirts, three pixels by five, a bit to the pixel. */
const DIGITS: readonly (readonly number[])[] = [
  [7, 5, 5, 5, 7],
  [2, 6, 2, 2, 7],
  [7, 1, 7, 4, 7],
  [7, 1, 3, 1, 7],
  [5, 5, 7, 1, 1],
  [7, 4, 7, 1, 7],
  [7, 4, 7, 5, 7],
  [7, 1, 1, 2, 2],
  [7, 5, 7, 5, 7],
  [7, 5, 7, 1, 7]
];

/** Everything a figure is coloured with, by material. */
type Wardrobe = Record<number, string>;

/** What a man wears, material by material; `gloves` also puts him in long sleeves. */
function dress(strip: Strip, who: Look, gloves = false): Wardrobe {
  return {
    [Mat.KIT]: strip.primary,
    [Mat.STRIPE]: strip.stripe ?? strip.primary,
    [Mat.TRIM]: strip.trim,
    [Mat.SKIN]: who.skin,
    [Mat.HAIR]: who.hair,
    [Mat.SOCK]: strip.trousers ?? strip.primary,
    [Mat.LEG]: strip.trousers ?? who.skin,
    [Mat.BOOT]: PALETTE.black,
    [Mat.HAND]: gloves ? PALETTE.glove : who.skin,
    [Mat.SLEEVE]: gloves ? strip.primary : (strip.sleeve ?? who.skin),
    [Mat.EYE]: PALETTE.black,
    [Mat.BALL]: PALETTE.ballWhite,
    [Mat.CUFF]: strip.trousers ? strip.primary : strip.trim,
    [Mat.WRIST]: gloves ? PALETTE.glove : shade(strip.sleeve ?? who.skin, -2)
  };
}

/** The number takes the shorts' colour if that shows up, or black or white. */
export function numberInk(strip: Strip): string {
  const apart = Math.abs(luma(strip.trim) - luma(strip.primary)) > 70 && !strip.stripe;
  return apart ? strip.trim : luma(strip.primary) > 120 ? PALETTE.black : PALETTE.white;
}

/** Four tones of one cloth: the line round it, its shadow, itself, its light. */
export function tones(hex: string): readonly [string, string, string, string] {
  const bright = luma(hex);
  // A dark cloth has no room under it, so its shape is told by the light side.
  const black = bright < 12;
  const base = black ? shade(hex, 1) : hex;
  return [shade(base, bright > 200 ? -2 : -1), base, shade(base, 1), shade(hex, bright > 150 ? -5 : -4)];
}

function paintFigure(ctx: CanvasRenderingContext2D, drawing: Drawing, wear: Wardrobe, number: number, ink: string): void {
  const ramp: Array<readonly string[] | undefined> = [];
  for (let y = 0; y < drawing.h; y++) {
    for (let x = 0; x < drawing.w; x++) {
      const cell = drawing.cells[y * drawing.w + x];
      if (cell === 0) continue;
      const mat = matOf(cell);
      const set = (ramp[mat] ??= tones(wear[mat]));
      ctx.fillStyle = set[toneOf(cell)];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  if (!drawing.back || number < 0) return;
  const [bx, by] = drawing.back;
  ctx.fillStyle = ink;
  DIGITS[number % 10].forEach((bits, row) => {
    for (let col = 0; col < 3; col++) {
      const x = bx - 1 + col;
      const y = by - 2 + row;
      const under = matOf(drawing.cells[y * drawing.w + x]);
      if (bits & (4 >> col) && (under === Mat.KIT || under === Mat.STRIPE)) ctx.fillRect(x, y, 1, 1);
    }
  });
}

/** Mirror a baked sprite horizontally; integer pixels, so this is exact. */
export function mirror(source: HTMLCanvasElement): HTMLCanvasElement {
  return bake(source.width, source.height, ctx => {
    ctx.translate(source.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(source, 0, 0);
  });
}

/** Where the dark panels sit on each quarter of the ball's roll. */
const PANELS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[0.5, 0.5], [0.05, 0.4], [0.9, 0.3], [0.5, 0.95]],
  [[0.3, 0.3], [0.75, 0.65], [0.85, 0.1], [0.1, 0.8]],
  [[0.5, 0.15], [0.2, 0.6], [0.8, 0.7], [0.95, 0.35]],
  [[0.7, 0.3], [0.25, 0.65], [0.1, 0.15], [0.75, 0.95]]
];

/** A shaded pixel ball `d` across inside a dark rim, on one of its spins. */
export function bakeBall(d: number, spin: number): HTMLCanvasElement {
  return bake(d + 2, d + 2, ctx => {
    const r = d / 2;
    const inside = (x: number, y: number) => Math.hypot(x + 0.5 - r, y + 0.5 - r) <= r;
    const size = Math.max(1, Math.round(d / 5));
    for (let y = -1; y <= d; y++) {
      for (let x = -1; x <= d; x++) {
        if (!inside(x, y)) {
          if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) {
            ctx.fillStyle = PALETTE.outline;
            ctx.fillRect(x + 1, y + 1, 1, 1);
          }
          continue;
        }
        const low = x + 0.5 - r + (y + 0.5 - r) > r * 0.75;
        ctx.fillStyle = low ? PALETTE.netShade : PALETTE.ballWhite;
        ctx.fillRect(x + 1, y + 1, 1, 1);
      }
    }
    ctx.fillStyle = PALETTE.ballPatch;
    for (const [fx, fy] of PANELS[spin]) {
      const px = Math.floor(fx * (d - 1)) - (size > 1 ? Math.floor(size / 2) : 0);
      const py = Math.floor(fy * (d - 1)) - (size > 1 ? Math.floor(size / 2) : 0);
      for (let y = py; y < py + size; y++) {
        for (let x = px; x < px + size; x++) {
          const corner = size > 2 && (x === px || x === px + size - 1) && (y === py || y === py + size - 1);
          if (!corner && inside(x, y)) ctx.fillRect(x + 1, y + 1, 1, 1);
        }
      }
    }
  });
}

/** A flat shadow on the turf: a pixel ellipse, solid, because nothing blends. */
function bakeShadow(w: number, h: number): HTMLCanvasElement {
  return bake(w, h, ctx => {
    ctx.fillStyle = PALETTE.castShadow;
    for (let y = 0; y < h; y++) {
      const t = (y + 0.5 - h / 2) / (h / 2);
      const half = Math.max(1, Math.round((w / 2) * Math.sqrt(1 - t * t)));
      ctx.fillRect(w / 2 - half, y, half * 2, 1);
    }
  });
}

/* ------------------------------------------------------------------ */
/* sheet                                                               */

/** What a figure wears. `stripe` is a second colour down the shirt. */
export interface Strip {
  primary: string;
  trim: string;
  stripe?: string;
  /** Long sleeves and trousers, for whoever is not playing. */
  sleeve?: string;
  trousers?: string;
}

/**
 * What the A button under the thumb will do on the next press, which is the
 * one thing the marker at the player's feet and the HUD arrow both report.
 *
 * `'idle'` covers both presses that are not worth cueing: a hoof from outside
 * shooting range, and a slide tackle. The two armed states each get a colour
 * because both of them are a strike on goal that the player has to commit to
 * *before* he can see whether the game agrees with him.
 */
export type ACue = 'idle' | 'shot' | 'air';

/** One strip's figures, each baked the first time it is asked for. */
export interface KitSheet {
  /** `number` goes on his back when that is towards us; a negative one is nobody's. */
  figure(look: number, number: number, frame: Frame): HTMLCanvasElement;
}

export interface SpriteSheet {
  /** An outfield strip, memoised per colours. */
  outfield(strip: Strip): KitSheet;
  /** A keeper's strip: his own colour, dark shorts, yellow gloves. */
  keeper(kit: string): KitSheet;
  /** What any figure in this frame throws on the turf. */
  shadow(frame: Frame): HTMLCanvasElement;
  /** The ball at the size its height earns, on one of its four spins. */
  ball(z: number, spin: number): HTMLCanvasElement;
  ballShadow: HTMLCanvasElement;
  /**
   * The control marker at the player's feet, in the colour of whatever the A
   * button is about to do. `'shot'` is inside shooting range, `'air'` is a
   * header or volley on a ball still in flight, and `'idle'` is everything
   * else — a clearance with the ball at your feet, a slide tackle without it.
   * The marker is where all three of those boundaries are told.
   */
  ring(cue: ACue): HTMLCanvasElement;
  /** The part of the ring a held shot has filled, `part` from 0 to 1, in white. */
  charge(part: number): HTMLCanvasElement;
  /** A ring of dots, for the man a pass would find. */
  dots: HTMLCanvasElement;
  /** The same news, over his head. */
  pointer(cue: ACue): HTMLCanvasElement;
  /** Corner landing marker; the stick's pick is drawn in gold. */
  marker(picked: boolean): HTMLCanvasElement;
}

/** Facing index for a facing vector, clockwise from north in sixteenths. */
export function facingIndex(fx: number, fy: number): number {
  const turn = Math.round((Math.atan2(fx, -fy) / (Math.PI * 2)) * FACINGS);
  return (turn + FACINGS) % FACINGS;
}

/** Ball diameter for a height, 6 px on the deck up to 8 px at z = 40. */
export function ballSize(z: number): number {
  const t = Math.max(0, Math.min(1, z / 40));
  return BALL_MIN + Math.round((BALL_MAX - BALL_MIN) * t);
}

/** The drawings are shared: a pose is worked out once, whoever wears it. */
const drawings = new Map<string, Drawing>();
function drawingOf(frame: Frame): Drawing {
  const key = keyOf(frame);
  let found = drawings.get(key);
  if (!found) {
    found = drawFigure(postureOf(frame), (frame.facing * 360) / FACINGS);
    drawings.set(key, found);
  }
  return found;
}

function kitSheet(strip: Strip, keeper: boolean): KitSheet {
  const baked = new Map<string, HTMLCanvasElement>();
  const ink = numberInk(strip);
  return {
    figure(look, number, frame) {
      const drawing = drawingOf(frame);
      const key = `${keyOf(frame)}/${look}${drawing.back ? `/${number}` : ''}`;
      let sprite = baked.get(key);
      if (!sprite) {
        const wear = dress(strip, LOOKS[look], keeper);
        sprite = bake(drawing.w, drawing.h, ctx => paintFigure(ctx, drawing, wear, number, ink));
        baked.set(key, sprite);
      }
      return sprite;
    }
  };
}

/** In how many steps a held shot fills the ring. */
const CHARGE_STEPS = 12;

/** Bake the sheet. Strips are memoised by colour, so a rematch costs nothing. */
export function createSpriteSheet(): SpriteSheet {
  const sheets = new Map<string, KitSheet>();
  const balls = new Map<number, HTMLCanvasElement>();
  const marks = (y: string) => bakeMask(RING_MASK, { o: PALETTE.triangleOutline, y });
  const shadows = new Map<string, HTMLCanvasElement>();
  const points = (y: string) => bakeMask(POINTER_MASK, { o: PALETTE.triangleOutline, y });
  const pointers = { idle: points(PALETTE.triangle), shot: points(PALETTE.shotArmed), air: points(PALETTE.airArmed) };
  const ring = marks(PALETTE.triangle);
  const ringShot = marks(PALETTE.shotArmed);
  const ringAir = marks(PALETTE.airArmed);
  // The ring's own cells in the order a hand goes round it, from the top.
  const wide = RING_MASK[0].length;
  const round = RING_MASK.flatMap((row, y) => [...row].flatMap((cell, x) => (cell === 'y' ? [{ x, y }] : [])))
    .map(at => ({ ...at, turn: (Math.atan2(at.x - (wide - 1) / 2, ((RING_MASK.length - 1) / 2 - at.y) * 2) + Math.PI * 2) % (Math.PI * 2) }))
    .sort((a, b) => a.turn - b.turn);
  const some = (keep: (turn: number) => boolean) =>
    bake(wide, RING_MASK.length, ctx => {
      ctx.fillStyle = PALETTE.white;
      for (const { x, y, turn } of round) if (keep(turn / (Math.PI * 2))) ctx.fillRect(x, y, 1, 1);
    });
  const charges = Array.from({ length: CHARGE_STEPS + 1 }, (_, i) => some(turn => turn < i / CHARGE_STEPS));
  const dots = some(turn => Math.floor(turn * 16) % 2 === 0);
  const markerIdle = bakeMask(MARKER_MASK, { m: PALETTE.markerIdle });
  const markerPicked = bakeMask(MARKER_MASK, { m: PALETTE.markerPicked });

  function sheet(key: string, strip: Strip, keeper: boolean): KitSheet {
    let found = sheets.get(key);
    if (!found) {
      found = kitSheet(strip, keeper);
      sheets.set(key, found);
    }
    return found;
  }

  return {
    outfield: strip => sheet(`${strip.primary}|${strip.trim}|${strip.stripe ?? ''}|${strip.sleeve ?? ''}|${strip.trousers ?? ''}`, strip, false),
    keeper: kit => sheet(`keeper|${kit}`, { primary: kit, trim: PALETTE.camera }, true),
    ball(z, spin) {
      const key = ballSize(z) * BALL_SPINS + spin;
      let baked = balls.get(key);
      if (!baked) {
        baked = bakeBall(ballSize(z), spin);
        balls.set(key, baked);
      }
      return baked;
    },
    shadow(frame) {
      const key = keyOf(frame);
      let baked = shadows.get(key);
      if (!baked) {
        const cells = drawShadow(postureOf(frame), (frame.facing * 360) / FACINGS);
        baked = bake(CELL_W, CELL_H, ctx => {
          ctx.fillStyle = PALETTE.castShadow;
          cells.forEach((on, i) => {
            if (on) ctx.fillRect(i % CELL_W, Math.floor(i / CELL_W), 1, 1);
          });
        });
        shadows.set(key, baked);
      }
      return baked;
    },
    ballShadow: bakeShadow(6, 4),
    charge: part => charges[Math.round(Math.max(0, Math.min(1, part)) * CHARGE_STEPS)],
    dots,
    ring(cue) {
      if (cue === 'shot') return ringShot;
      return cue === 'air' ? ringAir : ring;
    },
    pointer: cue => pointers[cue],
    marker(picked) {
      return picked ? markerPicked : markerIdle;
    }
  };
}
