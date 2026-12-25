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
 * Sprites are authored once as character masks and baked per kit into
 * offscreen canvases the first time each is wanted. The masks are shared — only
 * the colour a letter maps to changes per team and per player — so twelve kits
 * cost no more artwork than one. Nothing here touches `document`
 * at module load: `createSpriteSheet()` is called from the renderer, which
 * only ever exists in the browser.
 */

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
  glove: '#FFFFFF',

  ballWhite: '#FFFFFF',
  ballPatch: '#242424',

  hudPanel: '#002400',
  hudRule: '#B6FFDB',
  hudText: '#FFFFFF',
  scoreOutline: '#004924',

  radarMarking: '#B6FFDB',
  radarView: '#FF0000',
  radarA: '#49DBFF',
  radarB: '#FFDB00',
  radarBall: '#FF0000',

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
  grassLight: '#49B624',
  grassWorn: '#92B649',
  grassMud: '#B69249',
  grassShade: '#246D24',
  figureShadow: '#004900',
  chalk: '#DBFFDB',
  concrete: '#B6B6B6',
  concreteDark: '#929292',
  concreteDeep: '#6D6D6D',
  seat: '#2449B6',
  netShade: '#B6B6DB',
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
  skinBrown: '#924924',
  skinDeep: '#6D4924',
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

/** Players are drawn in a 14 x 17 cell, outline included. */
export const PLAYER_W = 14;
export const PLAYER_H = 17;
/** Rows of the cell above the player's own coordinate; the rest is below it. */
export const PLAYER_RISE = 9;
export const BALL_MIN = 6;
const BALL_MAX = 9;
export const BALL_SPINS = 4;
export const TRIANGLE_W = 9;
export const MARKER_SIZE = 9;

/**
 * Mask letters: `k` kit, `K` its fold, `t` trim (shorts and collar), `T` its
 * fold, `h` hair, `s` skin, `a` arm (a sleeve
 * on a keeper), `e` eye, `g` socks, `b` boots, `w` gloves or bare
 * hands, `.` transparent. The dark outline is never authored: `bakeFigure`
 * grows it round whatever the mask leaves, so a pose cannot ship with a gap.
 *
 * A figure is three stacked parts (head, torso, legs), each chosen by facing
 * and by the frame of the run, which is how five drawn heads and eleven small
 * bodies make eight facings of a four-beat run.
 */
type Mask = readonly string[];

const HEAD_S: Mask = [
  '....hhhh....',
  '...hhhhhh...',
  '...hssssh...',
  '...sesses...',
  '....ssss....'
];
const HEAD_SE: Mask = [
  '....hhhh....',
  '...hhhhhh...',
  '...hhssss...',
  '...hsesse...',
  '....ssss....'
];
const HEAD_E: Mask = [
  '....hhhh....',
  '...hhhhhh...',
  '...hhhsss...',
  '...hhsses...',
  '....ssss....'
];
const HEAD_NE: Mask = [
  '....hhhh....',
  '...hhhhhh...',
  '...hhhhhs...',
  '...hhhhss...',
  '....hhss....'
];
const HEAD_N: Mask = [
  '....hhhh....',
  '...hhhhhh...',
  '...hhhhhh...',
  '...hhhhhh...',
  '....hhhh....'
];

/** Front and back share a torso; `t` is the collar and only the front shows it. */
const TORSO_FRONT: readonly Mask[] = [
  ['..kkkttkkk..', '.kkkkkkkkkK.', '.wkkkkkkkKa.', '...kkkkkK.a.', '...kkkkkK.w.'],
  ['..kkkttkkk..', '.kkkkkkkkkK.', '.akkkkkkkKa.', '.wkkkkkkkKw.', '...kkkkkK...'],
  ['..kkkttkkk..', '.kkkkkkkkkK.', '.akkkkkkkKw.', '.a.kkkkkK...', '.w.kkkkkK...']
];
const TORSO_BACK: readonly Mask[] = TORSO_FRONT.map(rows =>
  rows.map((row, i) => (i === 0 ? row.replace(/t/g, 'k') : row))
);
const TORSO_SIDE: readonly Mask[] = [
  ['....kkkk....', '...kkkkkK...', '.aakkkkkaa..', '.w.kkkkKKaw.', '....kkkK....'],
  ['....kkkk....', '...kkkkkK...', '...kkaakK...', '...kkKawK...', '....kkkK....'],
  ['....kkkk....', '...kkkkkK...', '..kkaaakK...', '..aakkkKKw..', '..w.kkkK....']
];

const LEGS_FRONT: readonly Mask[] = [
  ['...tttttT...', '...ttt.tT...', '...ss..gg...', '...gg..bb...', '...bb.......'],
  ['...tttttT...', '...tt..tT...', '...ss..ss...', '...gg..gg...', '...bb..bb...'],
  ['...tttttT...', '...tt.ttT...', '...gg..ss...', '...bb..gg...', '.......bb...']
];
const LEGS_SIDE: readonly Mask[] = [
  ['...ttttT....', '...tt.ttT...', '..ss....ss..', '.gg......gg.', '.bb......bbb'],
  ['....tttT....', '....tttT....', '.....sss....', '...ggsgg....', '...bb.bbb...'],
  ['...ttttT....', '..ttt.tT....', '..gg...ss...', '.bb.....gg..', '.b......bbb.']
];
const LEGS_SIDE_STAND: Mask = [
  '....tttT....',
  '....tttT....',
  '....sss.....',
  '....ggg.....',
  '....bbbb....'
];
/** The follow-through of a strike, side on: one leg planted, one out flat. */
const LEGS_SIDE_KICK: Mask = [
  '...ttttttss.',
  '...tttT..sgg',
  '....ss....bb',
  '....gg......',
  '....bbb.....'
];
const LEGS_FRONT_KICK: Mask = [
  '...tttttT...',
  '...tt..ttT..',
  '...ss...ss..',
  '...gg...gg..',
  '...bb..bbb..'
];

/** Arms up in front of the stand he has just silenced. */
const CHEER: Mask = [
  '.w..hhhh..w.',
  '.s.hhhhhh.s.',
  '.kkhsssshkk.',
  '..ksessesk..',
  '..kksssskk..',
  '..kkkttkkK..',
  '...kkkkkK...',
  '...kkkkkK...',
  '...kkkkkK...',
  '...tttttT...',
  '...tt..tT...',
  '...ss..ss...',
  '...gg..gg...',
  '...bb..bb...',
  '............'
];
/** Hands on his head, looking at the grass. */
const SAD: Mask = [
  '............',
  '....hhhh....',
  '..whhhhhhw..',
  '..shhhhhhs..',
  '..kkhsshkK..',
  '..kkkkkkkK..',
  '..kkkkkkkK..',
  '...kkkkkK...',
  '...kkkkkK...',
  '...tttttT...',
  '...tttttT...',
  '...ss..ss...',
  '...gg..gg...',
  '...gg..gg...',
  '...bb..bb...'
];
/** Sat on the turf after a slide that won nothing. */
const DOWN: Mask = [
  '............',
  '............',
  '............',
  '....hhhh....',
  '...hhhhhh...',
  '...hssssh...',
  '...sesses...',
  '....ssss....',
  '..kkkttkkk..',
  '.skkkkkkkKs.',
  '.s.kkkkkK.s.',
  'ww.tttttT.ww',
  '..sttt.tts..',
  '..gg....gg..',
  '..bb....bb..'
];

/** The slide tackle, to the right: leading leg out flat, the other tucked. */
const SLIDE: Mask = [
  '..hhhh..............',
  '.hhhhss.............',
  '.hhhses.............',
  '..hssskk............',
  '..skkkkkkk..........',
  '.sskkkkkkkkt........',
  'ww.kkkkkkKttttsss...',
  '....kkkKKtttttssggbb',
  '......KKKtTT...sggbb',
  '........ssT.........',
  '.......sgg..........',
  '......bbg...........'
];
/** The keeper at full stretch to the right, gloves first. */
const DIVE: Mask = [
  '.............kaaaww.',
  '............kkkaaww.',
  '........hhhhkk......',
  '....kkkhhhsss.......',
  '..tkkkkhhsese..aaww.',
  '.ttkkkkkhssskkkaaww.',
  'gttTkkkkkkkkkkk.....',
  'bgttTKKKKKKKK.......',
  'bb.ttTKKK...........',
  '..ggtt..............',
  '.bbg................'
];

/** Gold control triangle, pointing up at the controlled player's feet. */
const TRIANGLE_MASK: Mask = [
  '....o....',
  '...oyo...',
  '..oyyyo..',
  '.oyyyyyo.',
  'oyyyyyyyo',
  'ooooooooo'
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

/**
 * The poses, in the order the bakes are filed. A run is `runA`, `pass`,
 * `runB`, `pass`: the two strides with the legs crossing between them.
 */
export const POSES = [
  'runA',
  'pass',
  'runB',
  'stand',
  'kick',
  'cheer',
  'sad',
  'down',
  'slide',
  'dive'
] as const;
export type Pose = (typeof POSES)[number];
const RUN_CYCLE: readonly Pose[] = ['runA', 'pass', 'runB', 'pass'];

/** The pose for a point in the run, `beat` counting quarter-strides. */
export function runPose(beat: number): Pose {
  return RUN_CYCLE[((beat % 4) + 4) % 4];
}

/** Facings run clockwise from north: N, NE, E, SE, S, SW, W, NW. */
const FACINGS = 8;

function maskFor(pose: Pose, facing: number): Mask {
  // West is east mirrored, so only the five eastward facings are authored.
  const f = facing > 4 ? FACINGS - facing : facing;
  if (pose === 'cheer') return CHEER;
  if (pose === 'sad') return SAD;
  if (pose === 'down') return DOWN;
  if (pose === 'slide') return SLIDE;
  if (pose === 'dive') return DIVE;
  const head = [HEAD_N, HEAD_NE, HEAD_E, HEAD_SE, HEAD_S][f];
  const beat = pose === 'runA' ? 0 : pose === 'runB' ? 2 : 1;
  if (f === 2) {
    const legs = pose === 'stand' ? LEGS_SIDE_STAND : pose === 'kick' ? LEGS_SIDE_KICK : LEGS_SIDE[beat];
    return [...head, ...TORSO_SIDE[pose === 'kick' ? 2 : beat], ...legs];
  }
  const torso = (f < 2 ? TORSO_BACK : TORSO_FRONT)[beat];
  return [...head, ...torso, ...(pose === 'kick' ? LEGS_FRONT_KICK : LEGS_FRONT[beat])];
}

/* ------------------------------------------------------------------ */
/* who the players are                                                 */

interface Look {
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

/** A mask with a one-pixel dark line grown round it. */
function bakeFigure(rows: Mask, colours: Record<string, string>, stripe?: string): HTMLCanvasElement {
  const w = rows[0].length;
  const h = rows.length;
  return bake(w + 2, h + 2, ctx => {
    const solid = (x: number, y: number) => y >= 0 && y < h && x >= 0 && x < w && rows[y][x] !== '.';
    ctx.fillStyle = PALETTE.outline;
    for (let y = -1; y <= h; y++) {
      for (let x = -1; x <= w; x++) {
        if (solid(x, y)) continue;
        if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) {
          ctx.fillRect(x + 1, y + 1, 1, 1);
        }
      }
    }
    paintMask(ctx, rows, colours, 1, 1);
    if (stripe) {
      // Striped cloth: every third column of the shirt, whatever the pose.
      ctx.fillStyle = stripe;
      for (let y = 0; y < h; y++) {
        for (let x = 1; x < w; x += 3) {
          if (rows[y][x] === 'k' || rows[y][x] === 'K') ctx.fillRect(x + 1, y + 1, 1, 1);
        }
      }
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
    ctx.fillStyle = PALETTE.figureShadow;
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
  figure(look: number, pose: Pose, facing: number): HTMLCanvasElement;
}

export interface SpriteSheet {
  /** An outfield strip, memoised per colours. */
  outfield(strip: Strip): KitSheet;
  /** A keeper's strip: his own colour, dark shorts, white gloves. */
  keeper(kit: string): KitSheet;
  /** The ball at the size its height earns, on one of its four spins. */
  ball(z: number, spin: number): HTMLCanvasElement;
  ballShadow: HTMLCanvasElement;
  playerShadow: HTMLCanvasElement;
  lyingShadow: HTMLCanvasElement;
  /**
   * The control marker at the player's feet, in the colour of whatever the A
   * button is about to do. `'shot'` is inside shooting range, `'air'` is a
   * header or volley on a ball still in flight, and `'idle'` is everything
   * else — a clearance with the ball at your feet, a slide tackle without it.
   * The marker is where all three of those boundaries are told.
   */
  triangle(cue: ACue): HTMLCanvasElement;
  /** Corner landing marker; the stick's pick is drawn in gold. */
  marker(picked: boolean): HTMLCanvasElement;
}

/** Facing index for a facing vector, clockwise from north in eighths. */
export function facingIndex(fx: number, fy: number): number {
  const turn = Math.round((Math.atan2(fx, -fy) / (Math.PI * 2)) * FACINGS);
  return (turn + FACINGS) % FACINGS;
}

/** Ball diameter for a height, 6 px on the deck up to 9 px at z = 40. */
export function ballSize(z: number): number {
  const t = Math.max(0, Math.min(1, z / 40));
  return BALL_MIN + Math.round((BALL_MAX - BALL_MIN) * t);
}

function kitSheet(strip: Strip, keeper: boolean): KitSheet {
  const baked: HTMLCanvasElement[] = [];
  return {
    figure(look, pose, facing) {
      // The front-on poses have one drawing; the lying ones have two.
      const f =
        pose === 'cheer' || pose === 'sad' || pose === 'down'
          ? 4
          : pose === 'slide' || pose === 'dive'
            ? facing > 4
              ? 6
              : 2
            : facing;
      const key = (look * POSES.length + POSES.indexOf(pose)) * FACINGS + f;
      let sprite = baked[key];
      if (!sprite) {
        const who = LOOKS[look];
        const plain = bakeFigure(
          maskFor(pose, f),
          {
            k: strip.primary,
            K: foldOf(strip.primary),
            t: strip.trim,
            T: foldOf(strip.trim),
            h: who.hair,
            s: who.skin,
            a: keeper ? strip.primary : who.skin,
            e: PALETTE.black,
            g: strip.primary,
            b: PALETTE.boot,
            w: keeper ? PALETTE.glove : who.skin
          },
          strip.stripe
        );
        sprite = f > 4 ? mirror(plain) : plain;
        baked[key] = sprite;
      }
      return sprite;
    }
  };
}

/** Bake the sheet. Strips are memoised by colour, so a rematch costs nothing. */
export function createSpriteSheet(): SpriteSheet {
  const sheets = new Map<string, KitSheet>();
  const balls = new Map<number, HTMLCanvasElement>();
  const marks = (y: string) => bakeMask(TRIANGLE_MASK, { o: PALETTE.triangleOutline, y });
  const triangle = marks(PALETTE.triangle);
  const triangleShot = marks(PALETTE.shotArmed);
  const triangleAir = marks(PALETTE.airArmed);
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
    outfield: strip => sheet(`${strip.primary}|${strip.trim}|${strip.stripe ?? ''}`, strip, false),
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
    ballShadow: bakeShadow(8, 4),
    playerShadow: bakeShadow(12, 5),
    lyingShadow: bakeShadow(20, 6),
    triangle(cue) {
      if (cue === 'shot') return triangleShot;
      return cue === 'air' ? triangleAir : triangle;
    },
    marker(picked) {
      return picked ? markerPicked : markerIdle;
    }
  };
}
