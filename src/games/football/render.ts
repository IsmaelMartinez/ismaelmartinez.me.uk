/**
 * CALCIO '90's presentation layer: everything the cabinet puts on screen.
 *
 * The renderer owns a single offscreen **320 x 224 framebuffer** (the Mega
 * Drive's H40 mode) with `imageSmoothingEnabled = false`. One world unit is
 * one framebuffer pixel, so the simulation's coordinates are drawn straight
 * through with only the camera subtracted, and `blit()` copies the whole
 * framebuffer to the visible canvas at an **integer scale factor** — the one
 * and only draw the page-level context performs. Nothing is ever drawn at a
 * fractional coordinate, which is what keeps the pixels chunky and identical
 * at every screen size.
 *
 * The turf, the stands and the boards are baked once into a world-sized layer
 * by stadium.ts, the match sprites come from sprites.ts, the close-ups from
 * figures.ts and the flags from flags.ts; this file composes the screens from
 * them, and every backdrop here is itself baked the first time it is shown.
 * The camera itself is presentation state, so it lives here and is stepped
 * from `pitch.ts`'s pure `stepCamera` — `game.ts` only passes `dt`.
 *
 * Import-safe in node: nothing touches `document` until `createRenderer()`.
 */
import { blink, hash01 } from '../engine/canvas';
import { clamp } from '../engine/math';
import { FOOT_X, FOOT_Y, RUN_FRAMES, SHADE_X } from './rig';
import {
  BOX_DEPTH,
  BOX_HALF,
  CAMERA_MIN_X,
  CAMERA_MIN_Y,
  CENTRE_X,
  CENTRE_Y,
  GOAL_HEIGHT,
  GOAL_LEFT,
  GOAL_RIGHT,
  PITCH_L,
  PITCH_W,
  RISE,
  TEAM_SIZE,
  VIEW_H,
  VIEW_W,
  cameraMax,
  type View,
  attackDir,
  attackGoalY,
  carryLead,
  stepCamera,
  type Camera,
  type Side
} from './pitch';
import { drawText, drawTextCentred, drawTextRight, textWidth } from './font';
import {
  BALL_SPINS,
  CROWD_COLOURS,
  MARKER_SIZE,
  PALETTE,
  FACINGS,
  bake,
  bakeBall,
  createSpriteSheet,
  lookFor,
  luma,
  mirror,
  shade,
  type ACue,
  type KitSheet,
  type Frame,
  type SpriteSheet
} from './sprites';
import {
  createGround,
  createStandPanel,
  drawFlashes,
  drawGoal,
  type Bulge,
  type Ground,
  type StandPanel
} from './stadium';
import { captainReach, cup, CUP_SIZE, FOOT, glovesOf, keeperReady, keeperStretch, portrait, takerBack, volley, winner, type DivePose, type Outfit, type TakerPose, type VolleyPose } from './figures';
import { drawFlag, flyFlag } from './flags';
import {
  ALL_TEAMS,
  KEEPER_KITS,
  SECRET_TEAM,
  TEAMS,
  teamByCode,
  type Kit,
  type Team
} from './teams';
import type { MatchState, PlayerState } from './match';
import { GOAL_PAUSE, SHOOT_RANGE, VOLLEY_Z, canAirStrike, passTarget, scorerList, shotPower, throwTarget } from './match';
import { partyFocus, revellerAt } from './party';
import { pickedMarker } from './setpieces';
import { DIVE_WINDOW, SHOOTOUT_ZONES, type ShootoutState } from './shootout';
import { standings, type RunState, type TableRow } from './tournament';

export { PALETTE, CROWD_COLOURS } from './sprites';

/** Mega Drive H40: the framebuffer everything is drawn into. */
export const FB_W = 320;
export const FB_H = 224;
/** The HUD column occupies the right-hand 72 px; the playfield is the rest. */
const HUD_X = VIEW_W;
const HUD_W = FB_W - VIEW_W;

/**
 * The largest whole multiple of the framebuffer that fits `availW x availH`
 * **device** pixels, never below 1.
 *
 * This is the whole of the integer-blit contract and it is stated in device
 * pixels on purpose. Sizing the canvas in CSS pixels and letting the browser
 * scale the backing store is what broke it before: a 960-wide backing store
 * displayed in a 716 px box is a 0.746x nearest-neighbour *downscale*, and a
 * quarter of the framebuffer's rows and columns simply vanish — visible as
 * uneven stems on the wordmark and the HUD. `game.ts` feeds this the container
 * width times `devicePixelRatio`, sizes the backing store to the scale it
 * returns, and sets the CSS box to exactly that many device pixels, so one
 * framebuffer pixel is always the same square block of screen.
 */
export function integerScale(availW: number, availH: number, dpr: number, w = FB_W, h = FB_H): number {
  const wide = Math.floor((availW * dpr) / w);
  const tall = Math.floor((availH * dpr) / h);
  return Math.max(1, Math.min(wide, tall));
}

/** The strip along the top of an upright phone's picture, which is its HUD. */
const STRIP = 58;
/** The least and the most of the ground an upright picture shows, in its own pixels. */
const TALL = { minW: 248, maxW: PITCH_W + 32, minH: 216, maxH: 340 };

/**
 * The match in the shape of the box it is in: how large a whole multiple, and
 * how big a picture at that. A 320 x 224 picture leaves an upright phone mostly
 * black, and football runs up and down it, so there the picture is as wide and
 * as tall as the box, at the largest scale that still shows `TALL`'s least. It
 * is null where the ordinary picture comes out larger, as it does in most boxes
 * that lie on their side.
 */
export function tallPicture(availW: number, availH: number, dpr: number): { w: number; h: number; scale: number } | null {
  // Even, so that the middle is a whole pixel.
  const even = (n: number) => Math.floor(n / 2) * 2;
  for (let scale = Math.floor((availW * dpr) / TALL.minW); scale >= integerScale(availW, availH, dpr); scale--) {
    const h = Math.min(even((availH * dpr) / scale), STRIP + TALL.maxH);
    if (h >= STRIP + TALL.minH) return { w: Math.min(even((availW * dpr) / scale), TALL.maxW), h, scale };
  }
  return null;
}

/** Radar geometry, per 8.4. */
const RADAR = { x: 254, y: 70, w: 56, h: 104 };
/** And in the strip, where it stands at the right. */
const STRIP_RADAR = { w: 34, h: 52 };

/**
 * How far the drawn view leans out past where `cameraFor` stops, behind the
 * goals and past the touchlines, and over how much of the approach it eases
 * in. The simulation-side camera keeps its own margin; this is only where the
 * renderer points the picture, so that the stand, the boards and the net are
 * in shot when play reaches them.
 */
const LEAN_Y = 40;
const LEAN_X = 22;
const LEAN_EASE_Y = 70;
const LEAN_EASE_X = 50;

function lean(at: number, min: number, max: number, reach: number, ease: number): number {
  const low = clamp(1 - (at - min) / ease, 0, 1);
  const high = clamp(1 - (max - at) / ease, 0, 1);
  return (high * high - low * low) * reach;
}

const SIDES: readonly Side[] = [0, 1];

/**
 * True when the A button under the player's thumb is a **shot** rather than a
 * clearance: he is the man on the ball, and the goal he is attacking is inside
 * `SHOOT_RANGE`.
 *
 * The rule itself is section 5.3's A-quirk and is faithful — outside range, A
 * hoofs the ball up-pitch and usually gives it away. What was missing was any
 * way to know which press you were about to make until you had made it, so
 * this predicate drives two things the cabinet already drew: the marker at the
 * controlled player's feet and the HUD's attacking arrow, both of which go red
 * while a shot is armed. Nothing modern goes on the pitch — no aiming arc, no
 * range circle.
 *
 * It is exported because it must not be allowed to drift from `humanAction`'s
 * own branch in match.ts; a test pins the two together.
 */
export function shotArmed(m: MatchState): boolean {
  const owner = m.owner;
  if (!owner || owner.side !== 0 || owner.idx !== m.controlled || m.restart) return false;
  const p = m.players[0][owner.idx];
  return Math.hypot(p.x - CENTRE_X, p.y - attackGoalY(0, m.swapped)) <= SHOOT_RANGE;
}

/**
 * True when the A button under the player's thumb is a **header or volley**
 * rather than a slide tackle: nobody is on the ball, it is in the air at a
 * height this man can meet, and he is inside the meeting radius.
 *
 * This is the other half of the same idea as `shotArmed`, and it was the half
 * that was missing. Delivering a cross, running in and pressing A was a guess
 * — the reward is a strike on goal and the forfeit is a slide tackle and its
 * cooldown, with nothing on screen saying which press you were about to make.
 * The window is short, only `CROSS_STRIKE_R` wide, and it closes the instant
 * anybody touches the ball, so it is exactly the boundary a cue is for. The
 * marker at the man's feet and the HUD arrow both go sky blue while it is
 * open, which is the same two things `shotArmed` already turns red; nothing
 * modern goes on the pitch for it either.
 *
 * It delegates to `canAirStrike` rather than restating it, because a cue that
 * disagrees with the branch it cues is worse than no cue: a test sweeps the
 * two together over the whole box.
 */
export function airArmed(m: MatchState): boolean {
  return canAirStrike(m, 0, m.controlled);
}

/**
 * Which of the marker's three colours this frame earns. There is no tie to
 * break: `shotArmed` wants the ball at the man's feet and `airArmed` wants it
 * loose and off the deck.
 */
export function aCue(m: MatchState): ACue {
  if (shotArmed(m)) return 'shot';
  return airArmed(m) ? 'air' : 'idle';
}

/**
 * Every word the renderer draws itself. Defaults are the cabinet's arcade
 * English; `game.ts` can override any of them with a localised string, which
 * is why the font carries accented capitals.
 */
export interface RenderText {
  kickoff: string;
  goal: string;
  throwIn: string;
  corner: string;
  goalKick: string;
  halfTime: string;
  fullTime: string;
  paused: string;
  pressStart: string;
  selectTeam: string;
  score: string;
  best: string;
  group: string;
  tables: string;
  columns: string;
  through: string;
  penalties: string;
  gameOver: string;
  champions: string;
  semiFinal: string;
  final: string;
  bracket: string;
  yes: string;
  no: string;
  ratings: readonly [string, string, string, string];
  shootout: string;
  suddenDeath: string;
  credit: string;
  wordmark: string;
  /** Blinked over the attract-mode demo: the cabinet asking for a player. */
  attract: string;
  /** Banner for the flourish when the hidden team is unlocked. */
  unlocked: string;
}

export const DEFAULT_TEXT: RenderText = {
  kickoff: 'KICKOFF',
  goal: 'GOAL!',
  throwIn: 'THROW IN',
  corner: 'CORNER KICK',
  goalKick: 'GOAL KICK',
  halfTime: 'HALF TIME',
  fullTime: 'FULL TIME',
  paused: 'PAUSED',
  pressStart: 'PRESS START',
  selectTeam: 'SELECT TEAM',
  score: 'SCORE',
  best: 'BEST',
  group: 'GROUP',
  tables: 'GROUP TABLES',
  columns: 'P  W  D  L  GD PTS',
  through: 'THROUGH',
  penalties: 'PENALTIES',
  gameOver: 'GAME OVER',
  champions: 'CHAMPIONS',
  semiFinal: 'SEMI FINAL',
  final: 'FINAL',
  bracket: 'KNOCKOUT',
  yes: 'YES',
  no: 'NO',
  ratings: ['SPD', 'SKL', 'DEF', 'GK'],
  shootout: 'PENALTIES',
  suddenDeath: 'SUDDEN DEATH',
  credit: 'A PIXEL FOOTBALL CABINET',
  wordmark: "CALCIO '90",
  attract: 'PRESS SPACE TO PLAY',
  unlocked: 'SECRET TEAM UNLOCKED'
};

/* ------------------------------------------------------------------ */
/* view models                                                         */

interface MatchView {
  /** Real seconds since the last frame; drives the camera and the run cycle. */
  dt: number;
  /** Null in a game that has no run behind it, which shows neither number. */
  runScore: number | null;
  best: number;
  /** Overrides the banner word derived from the match phase. */
  banner?: string | null;
  /**
   * The stick's lateral deflection this frame. Only the corner markers read
   * it, to highlight the one a release would pick; the thresholds mirror
   * match.ts's `pickMarker` so the highlight cannot lie about the outcome.
   */
  aimX?: number;
  /** Each button and what it does now, for the foot of the picture; none by default. */
  prompts?: ReadonlyArray<readonly [string, string]>;
  /**
   * True while this match is the attract-mode demo: the HUD stays live and the
   * blinking `PRESS SPACE TO PLAY` strip goes over the playfield.
   */
  attract?: boolean;
}

interface TitleView {
  /** Seconds since the screen appeared; the cursor blinks off it. */
  clock: number;
}

interface TeamSelectView {
  clock: number;
  /** Index into the visible roster, 0..11 — or 12 once the secret side is in. */
  cursor: number;
  /** True once the stats box with YES / NO is open. */
  confirming: boolean;
  /** Which of YES / NO the stick is on. */
  confirmYes: boolean;
  /** True once the Konami code has put the thirteenth side on the grid. */
  unlocked?: boolean;
  /** Seconds left on the unlock flourish; 0 or absent draws no banner. */
  unlockFlash?: number;
}

/**
 * The live effect arrays, exactly as `createEffects` exposes them. The
 * renderer takes the physics from the engine and does its own rasterising —
 * see {@link Renderer.drawEffects}.
 */
interface EffectsView {
  readonly particles: ReadonlyArray<{
    x: number;
    y: number;
    size: number;
    color: string;
    life: number;
    maxLife: number;
  }>;
  readonly floaters: ReadonlyArray<{
    x: number;
    y: number;
    text: string;
    color: string;
    life: number;
  }>;
}

interface TablesView {
  run: RunState;
  clock: number;
  /** Headline above the tables, e.g. the matchday. */
  heading?: string;
}

interface BracketView {
  run: RunState;
  clock: number;
}

interface ShootoutView {
  clock: number;
  teams: [Team, Team];
  /** The strips the fixture was played in, so the taker keeps his shirt. */
  kits: [Kit, Kit];
}

interface FullTimeView {
  clock: number;
  match: MatchState;
  /** The word under the scorers: THROUGH, PENALTIES, GAME OVER… */
  outcome: string;
  runScore: number;
  best: number;
}

interface ChampionView {
  clock: number;
  team: Team;
  runScore: number;
  best: number;
}

interface GameOverView {
  clock: number;
  run: RunState;
  runScore: number;
  best: number;
}

export interface Renderer {
  /** The framebuffer, 320 x 224 but for a match in a tall picture; `blit` is the only thing that should read it. */
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  /** Camera top-left in world pixels; presentation state, stepped by drawMatch. */
  camera: Camera;
  /** How much of the ground a match shows, which is what effects are placed in. */
  readonly view: View;
  /** Draw matches in a picture this size, HUD included; null for the ordinary one. */
  setTall(size: { w: number; h: number } | null): void;
  /** Snap the camera onto the ball, for a kickoff or a new match. */
  resetCamera(m: MatchState): void;
  drawMatch(m: MatchState, view: MatchView): void;
  drawTitle(view: TitleView): void;
  drawTeamSelect(view: TeamSelectView): void;
  drawTables(view: TablesView): void;
  drawBracket(view: BracketView): void;
  drawShootout(s: ShootoutState, view: ShootoutView): void;
  drawFullTime(view: FullTimeView): void;
  drawChampion(view: ChampionView): void;
  drawGameOver(view: GameOverView): void;
  /**
   * Draw the engine's live particles and floaters into the framebuffer as
   * pixels: whole-pixel squares and bitmap-font words, no alpha, no system
   * font. See the method's own note for why the drawing is not the engine's.
   */
  drawEffects(fx: EffectsView): void;
  /** Dither the framebuffer down and stamp PAUSED over whatever is there. */
  drawPause(): void;
  /** Copy the framebuffer to a visible context at an integer scale. */
  blit(dest: CanvasRenderingContext2D, destW: number, destH: number): void;
  /** The framebuffer's pixel under a point of a canvas of this size. */
  at(destW: number, destH: number, x: number, y: number): { x: number; y: number };
}

export interface RendererOptions {
  text?: Partial<RenderText>;
}

/* ------------------------------------------------------------------ */
/* small drawing helpers                                               */

function fill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, colour: string): void {
  ctx.fillStyle = colour;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** A hollow rectangle of `t` px chalk, drawn inside the given bounds. */
function frame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  t: number,
  colour: string
): void {
  fill(ctx, x, y, w, t, colour);
  fill(ctx, x, y + h - t, w, t, colour);
  fill(ctx, x, y, t, h, colour);
  fill(ctx, x + w - t, y, t, h, colour);
}

/** Seconds the word stands over a goal. */
const GOAL_WORD = 1.6;

/** Who the stick and the buttons belong to: the man under it, or the keeper while he has the ball. */
const underStick = (m: MatchState): number => (m.owner?.side === 0 && m.owner.idx === 0 ? 0 : m.controlled);

/** Seconds of flicker at the end of a floater's life, in place of a fade. */
const FLOATER_FLICKER = 0.3;

/**
 * True when an effect in its last `window` seconds should be skipped this
 * frame. Alternating every second frame at 15 Hz is how the hardware faded a
 * sprite out — there is no alpha channel to fade with, and 8.1 forbids one.
 */
function dying(life: number, window: number): boolean {
  return life < window && Math.floor(life * 30) % 2 === 0;
}

/** A 50 % single-pixel dither, which is how the pause screen dims. */
function dither50(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  colour: string
): void {
  ctx.fillStyle = colour;
  for (let py = 0; py < h; py++) {
    for (let px = py % 2; px < w; px += 2) {
      ctx.fillRect(x + px, y + py, 1, 1);
    }
  }
}

/** A solid triangle from rows, so no path is ever anti-aliased. */
function triangleRows(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  dir: 'up' | 'down' | 'right',
  colour: string
): void {
  ctx.fillStyle = colour;
  if (dir === 'right') {
    for (let row = 0; row < h; row++) {
      const t = 1 - Math.abs(row - (h - 1) / 2) / ((h - 1) / 2 || 1);
      const len = Math.max(1, Math.round(w * t));
      ctx.fillRect(x, y + row, len, 1);
    }
    return;
  }
  for (let row = 0; row < h; row++) {
    const step = dir === 'up' ? row : h - 1 - row;
    const len = Math.max(1, Math.round((w * (step + 1)) / h));
    ctx.fillRect(Math.round(x + (w - len) / 2), y + row, len, 1);
  }
}

/** Seconds of the goal celebration the ball takes to reach the back of the net. */
const NET_TIME = 0.16;
const NET_DEPTH = 9;

/** One man's body between frames; see `stepActors`. */
interface Actor {
  seen: boolean;
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** Smoothed speed over the ground. */
  v: number;
  running: boolean;
  /** How far through his strides he is, in pictures. */
  stride: number;
  /** Which way he is turned, in facings. */
  turn: number;
  /** How far he is drawn from where he stands, to keep clear of a team-mate. */
  asideX: number;
  asideY: number;
  /** The last thing he did with the ball, and seconds since. */
  doing: 'kick' | 'header' | 'throwIn' | null;
  act: number;
  slid: number;
  strike: number;
}

/** How near two of a side are drawn before one steps aside, in pixels. */
const CLEAR = 11;

const newActor = (): Actor => ({
  seen: false,
  x: 0,
  y: 0,
  dx: 0,
  dy: 0,
  v: 0,
  running: false,
  stride: 0,
  turn: 0,
  asideX: 0,
  asideY: 0,
  doing: null,
  act: 9,
  slid: 0,
  strike: 0
});

/** A cell of the team grid: a flag, the code over the shirt, the name under. */
const CELL_W = 68;
const CELL_H = 36;
/** Four to a row, from here, with this between them. */
const GRID = { cols: 4, x: 15, y: 36, gapX: 8, gapY: 6 };
/** The card of the side chosen, and the bar at its foot that asks whether it is the one. */
const STATS = { x: 68, y: 56, w: 184, h: 104 };
const STATS_BAR = 20;

function cellAt(i: number): { x: number; y: number } {
  return {
    x: GRID.x + (i % GRID.cols) * (CELL_W + GRID.gapX),
    y: GRID.y + Math.floor(i / GRID.cols) * (CELL_H + GRID.gapY)
  };
}

/** The side whose cell is under a finger, half of the gaps included, or -1. */
export function teamUnder(x: number, y: number, teams: number): number {
  for (let i = 0; i < teams; i++) {
    const cell = cellAt(i);
    if (
      x >= cell.x - GRID.gapX / 2 &&
      x < cell.x + CELL_W + GRID.gapX / 2 &&
      y >= cell.y - GRID.gapY / 2 &&
      y < cell.y + CELL_H + GRID.gapY / 2
    ) return i;
  }
  return -1;
}

/**
 * What a finger on the picture says to the card's question. The words are nine
 * pixels high, so each has its half of the card's foot; a finger on the rest of
 * the card says nothing, and one beside it puts the card away.
 */
export function answerUnder(x: number, y: number): 'yes' | 'no' | null {
  const foot = STATS.y + STATS.h;
  if (x < STATS.x || x >= STATS.x + STATS.w || y < STATS.y || y >= foot + 10) return 'no';
  if (y < foot - STATS_BAR - 10) return null;
  return x < STATS.x + STATS.w / 2 ? 'yes' : 'no';
}

/** Argentina's stripes and nobody else's: a second colour down the shirt. */
function stripeFor(team: Team, kit: Kit): string | undefined {
  return team.code === 'ARG' && kit.primary === team.primary ? PALETTE.white : undefined;
}

/** What a side wears in a close-up. */
function outfitFor(team: Team, kit: Kit, idx = 1): Outfit {
  const looks = [
    { skin: PALETTE.skinLight, hair: PALETTE.hairBrown },
    { skin: PALETTE.skinTan, hair: PALETTE.hairBlack },
    { skin: PALETTE.skinBrown, hair: PALETTE.hairBlack },
    { skin: PALETTE.skinPale, hair: PALETTE.hairGinger }
  ];
  const look = team.code === 'CMR' ? looks[2] : looks[idx % looks.length];
  return { primary: kit.primary, trim: kit.trim, stripe: stripeFor(team, kit), number: 9 + (idx % 3), ...look };
}

function keeperOutfit(kit: string): Outfit {
  return {
    primary: kit,
    trim: PALETTE.camera,
    skin: PALETTE.skinTan,
    hair: PALETTE.hairBlack,
    keeper: true
  };
}

/** Horizontal bands of colour, each edge a two-row checker of its neighbours. */
function bands(
  ctx: CanvasRenderingContext2D,
  y0: number,
  stops: ReadonlyArray<readonly [number, string]>
): void {
  let y = y0;
  stops.forEach(([h, colour], i) => {
    fill(ctx, 0, y, FB_W, h, colour);
    if (i > 0) {
      dither50(ctx, 0, y, FB_W, 3, stops[i - 1][1]);
      ctx.fillStyle = stops[i - 1][1];
      for (let x = 0; x < FB_W; x += 4) ctx.fillRect(x, y + 4, 1, 1);
    }
    y += h;
  });
}

/** A flat-bottomed cumulus from overlapping rows. */
function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  const puffs = [
    [0.2, 0.17, 0.16],
    [0.44, 0.32, 0.21],
    [0.68, 0.24, 0.18],
    [0.86, 0.12, 0.13]
  ].map(([at, h, half]) => [at, Math.round(h * w), half]);
  for (const [colour, drop] of [
    [PALETTE.cloudShade, 1],
    [PALETTE.white, 0]
  ] as const) {
    for (const [at, h, half] of puffs) {
      for (let row = 0; row < h; row++) {
        const t = (row + 0.5) / h;
        const span = Math.round(half * w * Math.sqrt(1 - (1 - t) ** 2));
        fill(ctx, x + at * w - span, y - h + row + drop, span * 2, 1, colour);
      }
    }
    fill(ctx, x + 1, y + drop, w - 2, 1, colour);
  }
}

/** Mown turf running away from the viewer: bands that thin with distance. */
function turfAway(ctx: CanvasRenderingContext2D, y0: number, y1: number): void {
  let y = y0;
  for (let i = 0; y < y1; i++) {
    const h = Math.min(y1 - y, 3 + i * 3);
    fill(ctx, 0, y, FB_W, h, i % 2 === 0 ? PALETTE.grassLight : PALETTE.grass);
    y += h;
  }
  // Tufts, in the band's own other green, bigger the nearer they are.
  for (let i = 0; i < 170; i++) {
    const at = hash01(i, 5) ** 0.7;
    const ty = Math.round(y0 + 6 + at * (y1 - y0 - 10));
    const tx = Math.round(hash01(i, 7) * FB_W);
    let band = 0;
    for (let edge = y0 + 3; edge <= ty; edge += 3 + band * 3) band++;
    const ink = band % 2 === 0 ? PALETTE.grass : PALETTE.grassLight;
    const size = at > 0.75 ? 3 : at > 0.4 ? 2 : 1;
    for (let k = 0; k < size; k++) fill(ctx, tx + k * 2, ty - (k % 2), 1, at > 0.6 ? 2 : 1, ink);
  }
}

/* ------------------------------------------------------------------ */
/* renderer                                                            */

export function createRenderer(options: RendererOptions = {}): Renderer {
  const text: RenderText = { ...DEFAULT_TEXT, ...options.text };
  const canvas = document.createElement('canvas');
  canvas.width = FB_W;
  canvas.height = FB_H;
  const ctx = canvas.getContext('2d')!;
  if (!ctx) throw new Error('CALCIO 90: no 2d context for the framebuffer');
  ctx.imageSmoothingEnabled = false;

  const sprites: SpriteSheet = createSpriteSheet();
  /** Drives the run cycle and the ground's decoration; presentation only. */
  let animClock = 0;
  /** The size of a match's picture on an upright phone, or null for the ordinary one. */
  let tall: { w: number; h: number } | null = null;
  const shown: View = { w: VIEW_W, h: VIEW_H };
  let radar = RADAR;
  /** What `cameraFor` steps; `camera` is this plus the lean over the edges. */
  const follow: Camera = { x: 0, y: 0 };
  /** What the run of whoever is on the ball adds to it. */
  let carried = { x: 0, y: 0 };
  const camera: Camera = { x: 0, y: 0 };
  /** The same before it is rounded to the pixel. */
  const exact: Camera = { x: 0, y: 0 };
  /** Where each linesman has got to along his half. */
  const linesmen = [CENTRE_Y / 2, CENTRE_Y * 1.5].map(y => ({ y, stride: 0, going: false, facing: 0 }));
  /** The man with a throw-in over his head, if there is one. */
  let thrower: { side: Side; idx: number } | null = null;
  /** How far the ball has rolled, which is what turns it. */
  let rolled = 0;
  const lastBall = { x: 0, y: 0 };
  /** What each man is in the middle of, which the rules have no need to know. */
  const actors = SIDES.map(() => Array.from({ length: TEAM_SIZE }, newActor));
  let lastOwner: MatchState['owner'] = null;
  let castOf: MatchState | null = null;
  /** Seconds since the ball crossed the line; it is running while a goal is. */
  let goalClock = 0;

  /**
   * Decoration holds still for a visitor who asked for less motion: the stand
   * stays in its seats, the flags hang and the confetti lies where it fell.
   */
  const calm =
    typeof window.matchMedia === 'function' &&
    (window.matchMedia('(prefers-reduced-motion: reduce)')?.matches ?? false);
  const drift = (clock: number) => (calm ? 0 : clock);

  /* --- bakes ----------------------------------------------------- */

  const pictures = new Map<string, HTMLCanvasElement>();
  /** A full or partial picture painted the first time it is wanted. */
  function picture(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
    let found = pictures.get(key);
    if (!found) {
      found = make();
      pictures.set(key, found);
    }
    return found;
  }

  /** The one ground in use; a new fixture brings its own supporters. */
  let ground: Ground | null = null;
  let groundKey = '';
  function groundFor(teams: readonly [Team, Team]): Ground {
    const key = teams[0].code + teams[1].code;
    if (!ground || key !== groundKey) {
      ground = createGround(teams, { wordmark: text.wordmark, goal: text.goal }, sprites);
      groundKey = key;
    }
    return ground;
  }

  let panel: StandPanel | null = null;
  let panelKey = '';
  /** The stand on the screens that are not the pitch, one at a time likewise. */
  function standFor(h: number, teams: readonly [Team, Team]): StandPanel {
    const key = `${h}${teams[0].code}${teams[1].code}`;
    if (!panel || key !== panelKey) {
      panel = createStandPanel(FB_W, h, teams);
      panelKey = key;
    }
    return panel;
  }

  /** The ball beside a close-up, about `across` across. */
  function bigBall(across: number, spin: number): HTMLCanvasElement {
    const d = Math.round(across);
    return picture(`ball${d}/${spin}`, () => bakeBall(d, spin));
  }

  /** A close-up with its feet at (x, y). */
  function stand(figure: HTMLCanvasElement, x: number, y: number): void {
    ctx.drawImage(figure, Math.round(x) - FOOT.x, Math.round(y) - FOOT.y);
  }

  function outfield(team: Team, kit: Kit): KitSheet {
    return sprites.outfield({ primary: kit.primary, trim: kit.trim, stripe: stripeFor(team, kit) });
  }

  /**
   * Every shadow goes down before the first man, or one would fall across the
   * boots of whoever stands beside him. A menu's row of figures does both.
   */
  let layer: 'both' | 'shadows' | 'men' = 'both';

  /** A man and his shadow, feet at (x, y). */
  function put(sheet: KitSheet, look: number, number: number, f: Frame, x: number, y: number): void {
    const left = Math.round(x) - FOOT_X;
    const top = Math.round(y) - FOOT_Y;
    if (layer !== 'men') ctx.drawImage(sprites.shadow(f), left, top);
    if (layer !== 'shadows') ctx.drawImage(sheet.figure(look, number, f), left, top);
  }

  /* --- match ---------------------------------------------------- */

  function bannerFor(m: MatchState): string | null {
    switch (m.phase) {
      case 'kickoff':
        return text.kickoff;
      case 'goal':
        // Then it gets out of the way of the celebration.
        return m.phaseTimer > GOAL_PAUSE - GOAL_WORD ? text.goal : null;
      case 'halfTime':
        return text.halfTime;
      case 'over':
        return text.fullTime;
      case 'restart':
        if (!m.restart) return null;
        if (m.restart.kind === 'throwIn') return text.throwIn;
        if (m.restart.kind === 'corner') return text.corner;
        return text.goalKick;
      default:
        return null;
    }
  }

  /** The side whose goal is being celebrated, or null. */
  function scorerOf(m: MatchState): Side | null {
    if (m.phase !== 'goal' || m.goals.length === 0) return null;
    return m.goals[m.goals.length - 1].side;
  }

  /**
   * Carry every man's body on by a frame: how far through a stride he is, which
   * way he is turned, and whether he has just struck the ball. Legs go round by
   * the ground he covers, so a foot stays where it was put down.
   */
  function stepActors(m: MatchState, dt: number): void {
    if (castOf !== m) {
      castOf = m;
      lastOwner = null;
      for (const side of actors) for (const a of side) Object.assign(a, newActor());
    }
    for (const side of SIDES) {
      m.players[side].forEach((p, idx) => {
        const a = actors[side][idx];
        // A redraw between two steps (every other one at 120 Hz) keeps the last
        // step's movement, or he changes pose with nothing having happened.
        if (a.seen && dt > 0) {
          a.dx = p.x - a.x;
          a.dy = p.y - a.y;
        }
        const moved = Math.hypot(a.dx, a.dy);
        // Put back in his place for a restart: that is a cut, not a run.
        const cut = moved > 14;
        if (cut) a.dx = a.dy = 0;
        a.x = p.x;
        a.y = p.y;
        if (dt > 0) {
          const v = cut ? 0 : moved / dt;
          a.v += (v - a.v) * Math.min(1, dt * 14);
          a.running = a.v > (a.running ? 44 : 58);
          if (!cut) a.stride += (moved / (a.running ? 36 : 24)) * RUN_FRAMES;
          a.act += dt;
          a.slid = p.slide > 0 ? a.slid + dt : 0;
        }

        // He turns through the directions between, and a wobble does not turn him.
        const want = (Math.atan2(p.fx, -p.fy) / (Math.PI * 2)) * FACINGS;
        if (!a.seen || cut) a.turn = Math.round(want);
        let off = (want - a.turn) % FACINGS;
        if (off > FACINGS / 2) off -= FACINGS;
        if (off < -FACINGS / 2) off += FACINGS;
        if (Math.abs(off) > 0.7) {
          const step = Math.min(Math.abs(off), dt * 46);
          a.turn += Math.sign(off) * step;
        }
        a.seen = true;

        const struck = p.strike > a.strike + 0.05;
        const parted = lastOwner?.side === side && lastOwner.idx === idx && !m.owner;
        if ((struck || parted) && m.lastKicker[side] === idx && p.slide <= 0) {
          a.doing = thrower?.side === side && thrower.idx === idx ? 'throwIn' : m.ball.z > VOLLEY_Z ? 'header' : 'kick';
          a.act = 0;
        }
        a.strike = p.strike;
      });
    }
    stepAside(m, dt);
    thrower = null;
    if (m.restart?.kind === 'throwIn') {
      // He has to get there and pick it up first.
      const { side, taker, x, y } = m.restart;
      const p = m.players[side][taker];
      if (Math.hypot(p.x - x, p.y - y) < 5) thrower = { side, idx: taker };
    }
    lastOwner = m.owner;
  }

  /**
   * Two of a side whose paths cross are one shirt with four legs. The one who
   * matters less is drawn stepping round the other: a picture only, eased in
   * and out, and never the man on the ball or the one being played.
   */
  function stepAside(m: MatchState, dt: number): void {
    const ease = Math.min(1, dt * 9);
    for (const side of SIDES) {
      const men = m.players[side];
      const holds = (i: number) => i === 0 || (side === 0 && i === m.controlled) || (m.owner?.side === side && m.owner.idx === i);
      men.forEach((p, i) => {
        let x = 0;
        let y = 0;
        if (!holds(i)) {
          men.forEach((q, j) => {
            if (j === i) return;
            const dx = p.x - q.x;
            const dy = p.y - q.y;
            const gap = Math.hypot(dx, dy * 0.8);
            if (gap >= CLEAR) return;
            // Dead level, the lower number goes left.
            const way = gap > 0.5 ? dx / gap : i < j ? -1 : 1;
            const share = holds(j) ? 1 : 0.5;
            x += way * (CLEAR - gap) * share;
            y += (gap > 0.5 ? dy / gap : 0) * (CLEAR - gap) * share;
          });
        }
        const a = actors[side][i];
        // Whoever has just taken the ball is back under it within a few frames.
        const rate = holds(i) ? Math.min(1, dt * 30) : ease;
        a.asideX += (clamp(x, -CLEAR, CLEAR) - a.asideX) * rate;
        a.asideY += (clamp(y, -CLEAR, CLEAR) - a.asideY) * rate;
      });
    }
  }

  /** The picture for a man this frame. */
  function frameFor(p: PlayerState, idx: number, side: Side, m: MatchState, scorer: Side | null): Frame {
    const a = actors[side][idx];
    const facing = Math.round(a.turn);
    // A goal goes in while he is still on the floor: he lies there, then gets up.
    const floored = p.slide > 0 || p.down > 0;
    if (scorer !== null && floored && goalClock > 0.3) {
      if (goalClock < 0.65) return { do: 'down', at: 1, facing };
    } else if (p.slide > 0) return { do: 'slide', at: a.slid < 0.1 ? 0 : 1, facing };
    else if (p.down > 0) return { do: 'down', at: p.down > 0.28 ? 0 : 1, facing };
    // Beaten without a dive: he throws an arm at it, looks round, and only then believes it.
    if (scorer !== null && idx === 0 && scorer !== side && goalClock < 0.8) {
      const home = p.y < CENTRE_Y;
      if (goalClock > 0.4) return { do: 'stand', at: 0, facing: home ? 0 : 8 };
      const off = m.ball.x - p.x;
      if (Math.abs(off) < 4) return { do: 'header', at: 0, facing: home ? 8 : 0 };
      return { do: off > 0 === home ? 'diveLeft' : 'dive', at: 0, facing: home ? 8 : 0 };
    }
    if (scorer !== null) {
      const beat = calm ? 0 : Math.floor(animClock * 7 + idx * 1.3) % 4;
      if (scorer === side && idx === 0 && !calm) return { do: 'leap', at: Math.floor(goalClock * 4) % 3, facing: 8 };
      if (scorer === side) return { do: 'cheer', at: [0, 1, 0, 2][beat], facing: 8 + ((idx * 3) % 5) - 2 };
      // One of them sinks where he stands; the rest have a look at the grass.
      const low = goalClock > 0.7 && idx === 1 + (m.goals.length % 5);
      return low ? { do: 'sunk', at: goalClock > 1.6 ? 1 : 0, facing } : { do: 'sad', at: (idx + Math.floor(goalClock / 1.4)) % 2, facing };
    }
    if (thrower?.side === side && thrower.idx === idx) return { do: 'throwIn', at: 0, facing };
    if (a.doing === 'kick' && a.act < 0.3) return { do: 'kick', at: a.act < 0.07 ? 0 : a.act < 0.2 ? 1 : 2, facing };
    if (a.doing === 'header' && a.act < 0.3) return { do: 'header', at: a.act < 0.08 ? 0 : 1, facing };
    if (a.doing === 'throwIn' && a.act < 0.25) return { do: 'throwIn', at: 1, facing };
    if (idx === 0) {
      if (holding(m, side)) return { do: 'hold', facing };
      const across = Math.abs(a.dx) > Math.abs(a.dy) && Math.abs(Math.sin((facing / FACINGS) * Math.PI * 2)) < 0.6;
      if (a.v > 8 && a.v < 90 && across) return { do: 'shuffle', at: Math.floor(a.stride / 3) % 2, facing };
      if (a.v <= 8) return { do: 'ready', at: calm ? 0 : Math.floor(animClock * 2.4) % 2, facing };
    }
    if (a.running) return { do: 'run', at: a.stride, facing };
    if (a.v > 7) return { do: 'walk', at: a.stride, facing };
    return { do: 'stand', at: calm ? 0 : Math.floor(animClock * 1.1 + idx * 0.37 + side * 0.5) % 2, facing };
  }

  /** True while a keeper has the ball in his hands. */
  function holding(m: MatchState, side: Side): boolean {
    return m.owner !== null && m.owner.side === side && m.owner.idx === 0 && m.keepers[side].hold > 0;
  }

  /**
   * Where something on the grass goes on the screen. A man on the move is
   * placed against the exact camera, so he does not tremble when it is keeping
   * pace with him; a man standing still is placed against the drawn one, so he
   * does not slide on the turf.
   */
  function onScreen(x: number, y: number, moving: boolean): readonly [number, number] {
    const at = moving ? exact : camera;
    return [Math.round(x - at.x), Math.round(y - at.y)];
  }

  /** Where the celebration has got one of its men, from where the rules left him. */
  function party(p: PlayerState, idx: number, side: Side, m: MatchState, scorer: Side | null): { x: number; y: number; f: Frame } | null {
    if (scorer !== side || calm) return null;
    const at = revellerAt(m, side, idx, goalClock);
    return at && { x: at.x - p.x, y: at.y - p.y, f: at.f };
  }

  function drawPlayer(p: PlayerState, side: Side, idx: number, m: MatchState, sheets: KitSheet[], scorer: Side | null): void {
    const a = actors[side][idx];
    const glee = party(p, idx, side, m, scorer);
    const [sx, sy] = onScreen(p.x + (glee?.x ?? a.asideX), p.y + (glee?.y ?? a.asideY), a.v > 25);
    if (sx < -30 || sx > shown.w + 30 || sy < -16 || sy > shown.h + 44) return;
    const sheet = idx === 0 ? sprites.keeper(KEEPER_KITS[side]) : sheets[side];
    const look = lookFor(m.teams[side].code, idx);
    const dive = idx === 0 ? m.keepers[side].dive : null;
    // The rules stop at a goal; he still has to come down.
    const flown = dive ? dive.elapsed + (scorer !== null ? goalClock : 0) : 0;
    if (dive && flown > 0 && flown < 1 && Math.abs(dive.targetX - dive.fromX) > 5) {
      // A committed keeper is drawn mid-dive, toward the side he chose.
      const facing = p.y < CENTRE_Y ? 8 : 0;
      const east = dive.targetX > dive.fromX;
      const at = flown < 0.07 ? 0 : flown < 0.36 ? 1 : 2;
      put(sheet, look, 1, { do: east === (facing === 0) ? 'dive' : 'diveLeft', at, facing }, sx, sy);
      return;
    }
    const f = glee?.f ?? frameFor(p, idx, side, m, scorer);
    if (f.do === 'slide' && layer === 'men') {
      // Turf thrown up behind the heels.
      for (let i = 0; i < 8; i++) {
        const back = 4 + hash01(i, 83) * 13;
        const up = Math.floor(hash01(i + Math.floor(drift(animClock) * 20), 89) * 7);
        const wide = (hash01(i, 85) - 0.5) * 8;
        fill(ctx, sx - p.fx * back - p.fy * wide, sy + 1 - p.fy * back * 0.7 + p.fx * wide - up, 2, 1, i % 2 === 0 ? PALETTE.grassMud : PALETTE.grassGlow);
      }
    }
    put(sheet, look, idx + 1, f, sx, sy);
  }

  /** A linesman keeping up with play, flag in hand, outside the touchline. */
  function drawLinesman(i: 0 | 1, m: MatchState, dt: number): void {
    const half = CENTRE_Y;
    const want = clamp(m.ball.y, i * half + 10, (i + 1) * half - 10);
    const man = linesmen[i];
    const gap = want - man.y;
    // He lets play drift a few yards before he sets off, and runs right up to it.
    // Only a step of the match changes his mind, never a redraw between two.
    if (dt > 0) {
      if (Math.abs(gap) > 14) man.going = true;
      if (Math.abs(gap) < 2) man.going = false;
      if (man.going) man.facing = gap > 0 ? 8 : 0;
    }
    const step = man.going ? clamp(gap, -78 * dt, 78 * dt) : 0;
    man.y += step;
    man.stride += (Math.abs(step) / 34) * RUN_FRAMES;
    const [sx, sy] = onScreen(i === 0 ? -5 : PITCH_W + 5, man.y, false);
    if (sx < -20 || sx > shown.w + 20 || sy < -14 || sy > shown.h + 40) return;
    const sheet = sprites.outfield({ primary: PALETTE.camera, trim: PALETTE.black });
    const signals = m.phase === 'restart' && m.restart?.kind === 'throwIn' && Math.abs(m.ball.y - man.y) < 60;
    const inward = i === 0 ? 4 : 12;
    const f: Frame =
      man.going
        ? { do: 'run', at: man.stride, facing: man.facing }
        : { do: signals ? 'flag' : 'stand', at: 0, facing: inward };
    // His shade stops at the foot of the boards rather than climbing them.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, PITCH_W + 9 - camera.x, shown.h);
    ctx.clip();
    layer = 'shadows';
    put(sheet, i, -1, f, sx, sy);
    ctx.restore();
    layer = 'men';
    put(sheet, i, -1, f, sx, sy);
    layer = 'both';
    // The flag: held low while he runs, straight up when he has seen it go out.
    const hand = i === 0 ? 3 : -4;
    const fy = signals ? sy - 34 : sy - 12;
    const dir = i === 0 ? 1 : -1;
    fill(ctx, sx + hand, fy, 1, signals ? 9 : 8, PALETTE.white);
    for (const [row, colour] of [[0, PALETTE.gold], [2, PALETTE.boardRed]] as const) {
      fill(ctx, dir > 0 ? sx + hand + 1 : sx + hand - 5, fy + row, 5, 2, colour);
    }
  }

  /** Whether the ball is lying in a goal, and which. */
  function netted(m: MatchState): 'top' | 'foot' | null {
    if (m.phase !== 'goal') return null;
    return m.ball.y < CENTRE_Y ? 'top' : 'foot';
  }

  /** Where the ball is on the grass and how high, once the picture has had its say. */
  function placeBall(m: MatchState): { x: number; y: number; z: number } | null {
    const { ball } = m;
    const net = netted(m);
    if (net) {
      // The rules stop the ball the moment it is over the line. The picture
      // lets it run on into the netting, which is what a goal looks like, and
      // then drop down the back of it.
      const t = clamp(goalClock / NET_TIME, 0, 1);
      const fall = Math.max(0, goalClock - NET_TIME);
      // The net gives it back a little as it drops, clear of the bar behind.
      const deep = NET_DEPTH - clamp(fall / 0.3, 0, 1) * 5;
      const rest = net === 'top' ? -deep : PITCH_L + deep;
      return {
        x: clamp(ball.x, GOAL_LEFT + 6, GOAL_RIGHT - 6),
        y: ball.y + (rest - ball.y) * t,
        z: Math.max(0, Math.min(ball.z, GOAL_HEIGHT - 5) - 260 * fall * fall)
      };
    }
    // Over a thrower's head, or in a keeper's arms: drawn with the man.
    if (thrower) return null;
    if (m.owner) {
      if (m.owner.idx === 0 && holding(m, m.owner.side)) return null;
      // Pushed ahead and caught up with, stride by stride, and shown past his
      // hip when he is running away from us with it.
      const p = m.players[m.owner.side][m.owner.idx];
      const a = actors[m.owner.side][m.owner.idx];
      const push = a.v > 25 ? Math.abs(Math.sin((a.stride / RUN_FRAMES) * Math.PI)) * 4 - 1 : 0;
      const away = Math.max(0, -p.fy);
      return { x: ball.x + p.fx * push + away * 4, y: ball.y + p.fy * push + 1 + away * 6, z: ball.z };
    }
    return ball;
  }

  function drawBall(m: MatchState, shadowOnly = false): void {
    const at = placeBall(m);
    if (!at) return;
    const { ball } = m;
    const [sx, ground] = onScreen(at.x, at.y, true);
    const up = Math.round(at.z * RISE);
    if (shadowOnly) {
      // Nearly under it: this is how the player reads where it will come down.
      ctx.drawImage(sprites.ballShadow, sx - 2 + Math.round(up * SHADE_X * 0.3), ground - 1);
      return;
    }
    const spin = Math.floor(rolled / 5) % BALL_SPINS;
    const sprite = sprites.ball(at.z, spin);
    const sy = ground - 2 - up;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 190 && !m.owner && !netted(m)) {
      // It leaves where it has just been behind it, thinning out.
      for (let i = 4; i > 0; i--) {
        const back = (i * 5) / speed;
        const size = Math.max(1, 5 - i);
        const drop = (ball.vz * back) * RISE;
        fill(ctx, sx - ball.vx * back - size / 2, sy - ball.vy * back + drop - size / 2, size, size, i < 3 ? PALETTE.white : PALETTE.chalk);
      }
    }
    ctx.drawImage(sprite, sx - Math.floor(sprite.width / 2), sy - Math.floor(sprite.height / 2));
  }

  /** The ring on the turf round the man under the stick. */
  function drawRing(m: MatchState, cue: ACue): void {
    const idx = underStick(m);
    const p = m.players[0][idx];
    const a = actors[0][idx];
    if (!p) return;
    const [sx, sy] = onScreen(p.x + a.asideX, p.y + a.asideY, a.v > 25);
    const ring = sprites.ring(cue);
    const at = [sx - Math.floor(ring.width / 2), sy - Math.floor(ring.height / 2)] as const;
    ctx.drawImage(ring, ...at);
    // How hard it would be hit if A were let go now.
    if (m.charging) ctx.drawImage(sprites.charge((shotPower(m.charge, m.ease) - 0.35) / 0.65), ...at);
  }

  /** Dots round the man C would find, or a mark on the edge of the picture on his side of it. */
  function drawPassTarget(m: MatchState, foot: number): void {
    if (m.restart || m.phase !== 'play') return;
    const idx = passTarget(m, 0);
    if (idx < 0) return;
    const mate = m.players[0][idx];
    const a = actors[0][idx];
    const [sx, sy] = onScreen(mate.x + a.asideX, mate.y + a.asideY, a.v > 25);
    if (sx > 6 && sx < shown.w - 6 && sy > 3 && sy < foot - 3) {
      ctx.drawImage(sprites.dots, sx - Math.floor(sprites.dots.width / 2), sy - Math.floor(sprites.dots.height / 2));
      return;
    }
    const ex = Math.round(clamp(sx, 5, shown.w - 6));
    const ey = Math.round(clamp(sy, 5, foot - 6));
    for (let i = -3; i <= 3; i++) fill(ctx, ex - (3 - Math.abs(i)), ey + i, 7 - 2 * Math.abs(i), 1, PALETTE.white);
  }

  /** And the pointer over his head, last of all, for when he is in a crowd. */
  function drawPointer(m: MatchState, cue: ACue): void {
    if (m.phase === 'goal' || m.phase === 'over') return;
    const idx = underStick(m);
    const p = m.players[0][idx];
    const a = actors[0][idx];
    const [sx, sy] = onScreen(p.x + a.asideX, p.y + a.asideY, a.v > 25);
    const mark = sprites.pointer(cue);
    // It drops onto a man just switched to and rides a little high until the
    // auto-switcher may take him away again, when it settles.
    const drop = (m.switchFlash > 0 ? 3 : 0) + (calm ? 0 : Math.round(clamp(m.switchFlash - 0.75, 0, 0.25) * 48));
    ctx.drawImage(mark, sx - 4, sy - drop - (p.slide > 0 || p.down > 0 ? 26 : 35));
  }

  /** The pitch the radar's dots go on, its left edge at `rx` of the panel. */
  function paintRadar(c: CanvasRenderingContext2D, rx: number): void {
    frame(c, rx - 3, radar.y - 3, radar.w + 6, radar.h + 6, 1, PALETTE.black);
    frame(c, rx - 2, radar.y - 2, radar.w + 4, radar.h + 4, 2, PALETTE.white);
    for (let i = 0; i < 8; i++) {
      fill(c, rx, radar.y + (i * radar.h) / 8, radar.w, radar.h / 8, i % 2 === 0 ? PALETTE.boardGreen : PALETTE.speckleDark);
    }
    const line = PALETTE.radarMarking;
    fill(c, rx, radar.y + radar.h / 2, radar.w, 1, line);
    frame(c, rx, radar.y, radar.w, radar.h, 1, line);
    const boxW = Math.round(((BOX_HALF * 2) / PITCH_W) * radar.w);
    const boxH = Math.round((BOX_DEPTH / PITCH_L) * radar.h);
    const boxX = rx + Math.round(((CENTRE_X - BOX_HALF) / PITCH_W) * radar.w);
    frame(c, boxX, radar.y, boxW, boxH, 1, line);
    frame(c, boxX, radar.y + radar.h - boxH, boxW, boxH, 1, line);
    const mid = rx + radar.w / 2;
    for (let a = 0; a < 64; a++) {
      const turn = (a / 64) * Math.PI * 2;
      fill(c, Math.round(mid + Math.cos(turn) * 6), Math.round(radar.y + radar.h / 2 + Math.sin(turn) * 6), 1, 1, line);
    }
  }

  /** The HUD's furniture: everything on it that never changes. */
  function hudPanel(): HTMLCanvasElement {
    return picture('hud', () =>
      bake(HUD_W, FB_H, c => {
        fill(c, 0, 0, HUD_W, FB_H, PALETTE.hudPanel);
        c.fillStyle = PALETTE.hudPanelLight;
        for (let y = 0; y < FB_H; y += 4) for (let x = (y / 4) % 2 ? 2 : 4; x < HUD_W; x += 4) c.fillRect(x, y, 1, 1);
        fill(c, 0, 0, 1, FB_H, PALETTE.black);
        fill(c, 1, 0, 2, FB_H, PALETTE.hudRule);
        // Clock window, score window, radar, totals.
        for (const [y, h] of [
          [3, 13],
          [40, 18],
          [179, 42]
        ]) {
          fill(c, 6, y, 62, h, PALETTE.black);
          frame(c, 6, y, 62, h, 1, PALETTE.scoreOutline);
        }
        paintRadar(c, radar.x - HUD_X);
      })
    );
  }

  /** The same furniture for the strip over a tall picture: the score at the left, the radar at the right. */
  function stripPanel(w: number): HTMLCanvasElement {
    return picture(`strip${w}`, () =>
      bake(w, STRIP, c => {
        fill(c, 0, 0, w, STRIP, PALETTE.hudPanel);
        c.fillStyle = PALETTE.hudPanelLight;
        for (let y = 0; y < STRIP; y += 4) for (let x = (y / 4) % 2 ? 2 : 4; x < w; x += 4) c.fillRect(x, y, 1, 1);
        fill(c, 0, STRIP - 3, w, 2, PALETTE.hudRule);
        fill(c, 0, STRIP - 1, w, 1, PALETTE.black);
        paintRadar(c, radar.x);
      })
    );
  }

  /**
   * The HUD of a tall picture. The match is what the picture is for, so there
   * is only what is looked at while it is on: the clock, who and how many, the
   * way to run, the run's score and the radar.
   */
  function drawStrip(m: MatchState, view: MatchView, cue: ACue): void {
    ctx.drawImage(stripPanel(canvas.width), 0, 0);
    // The score stands in the middle of what the radar leaves.
    const cx = Math.round((radar.x - 4) / 2);
    drawTextCentred(ctx, clockOf(m), cx, 5, { color: PALETTE.gold });
    const score = `${m.score[0]}-${m.score[1]}`;
    drawTextCentred(ctx, score, cx, 17, { scale: 3, color: PALETTE.white });
    const beside = Math.round(textWidth(score, 3) / 2) + 8;
    SIDES.forEach(side => {
      const x = side === 0 ? cx - beside - 27 : cx + beside;
      drawFlag(ctx, m.teams[side].code, x, 15, 27, 15);
      drawTextCentred(ctx, m.teams[side].code, x + 14, 33, { color: PALETTE.hudText });
      // The strip this side is wearing today, which is not always its flag's.
      fill(ctx, side === 0 ? x - 5 : x + 29, 15, 3, 15, m.kits[side].primary);
    });
    const down = attackDir(0, m.swapped) === 1;
    const arrow = cue === 'shot' ? PALETTE.shotArmed : cue === 'air' ? PALETTE.airArmed : PALETTE.hudLabel;
    triangleRows(ctx, radar.x - 17, 24, 11, 8, down ? 'down' : 'up', arrow);
    drawRadar(m);
    if (view.attract) {
      const color = calm || blink(animClock) ? PALETTE.hudText : PALETTE.gold;
      drawTextCentred(ctx, text.attract, cx, 45, { color });
    } else if (view.runScore !== null) {
      drawText(ctx, text.score, 7, 45, { color: PALETTE.hudLabel });
      drawText(ctx, String(view.runScore), 12 + textWidth(text.score), 45, { color: PALETTE.white });
      drawTextRight(ctx, String(view.best), radar.x - 8, 45, { color: PALETTE.gold });
      drawTextRight(ctx, text.best, radar.x - 13 - textWidth(String(view.best)), 45, { color: PALETTE.hudLabel });
    }
  }

  function clockOf(m: MatchState): string {
    const minute = Math.min(90, Math.floor(m.clock));
    const second = Math.floor((m.clock - Math.floor(m.clock)) * 60);
    return `${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
  }

  function drawHud(m: MatchState, view: MatchView, cue: ACue): void {
    ctx.drawImage(hudPanel(), HUD_X, 0);
    const cx = HUD_X + HUD_W / 2 + 1;

    drawTextCentred(ctx, clockOf(m), cx, 6, { color: PALETTE.gold });

    SIDES.forEach(side => {
      const x = side === 0 ? HUD_X + 8 : HUD_X + 47;
      drawFlag(ctx, m.teams[side].code, x, 19, 18, 10);
      drawTextCentred(ctx, m.teams[side].code, x + 9, 31, { color: PALETTE.hudText });
      // The strip this side is wearing today, which is not always its flag's.
      fill(ctx, side === 0 ? x + 21 : x - 6, 19, 3, 10, m.kits[side].primary);
    });
    drawTextCentred(ctx, `${m.score[0]}-${m.score[1]}`, cx, 42, {
      scale: 2,
      color: PALETTE.white
    });

    // Which way the human is kicking, so a swapped half is never a surprise —
    // and, in the cue's colour, what the A button is about to do: red that the
    // goal it points at is in shooting range, sky blue that the ball overhead
    // is one this man may head or volley.
    const down = attackDir(0, m.swapped) === 1;
    const arrow =
      cue === 'shot' ? PALETTE.shotArmed : cue === 'air' ? PALETTE.airArmed : PALETTE.hudLabel;
    triangleRows(ctx, cx - 6, 60, 12, 6, down ? 'down' : 'up', arrow);

    drawRadar(m);

    if (view.attract) {
      drawAttractPrompt(cx);
      return;
    }
    if (view.runScore === null) return;
    drawText(ctx, text.score, HUD_X + 9, 182, { color: PALETTE.hudLabel });
    drawTextRight(ctx, String(view.runScore), FB_W - 7, 191, { color: PALETTE.white });
    drawText(ctx, text.best, HUD_X + 9, 202, { color: PALETTE.hudLabel });
    drawTextRight(ctx, String(view.best), FB_W - 7, 211, { color: PALETTE.gold });
  }

  function radarX(x: number): number {
    return radar.x + Math.round((x / PITCH_W) * radar.w);
  }

  function radarY(y: number): number {
    return radar.y + Math.round((y / PITCH_L) * radar.h);
  }

  function drawRadar(m: MatchState): void {
    // The camera window first, so a player on its edge is never hidden by it.
    const vx = radarX(clamp(camera.x, 0, PITCH_W));
    const vy = radarY(clamp(camera.y, 0, PITCH_L));
    const vw = Math.min(radar.w, Math.round((shown.w / PITCH_W) * radar.w));
    const vh = Math.round((shown.h / PITCH_L) * radar.h);
    frame(ctx, Math.min(vx, radar.x + radar.w - vw), Math.min(vy, radar.y + radar.h - vh), vw, vh, 1, PALETTE.radarView);

    for (const side of SIDES) {
      const colour = m.kits[side].primary;
      for (let idx = 0; idx < TEAM_SIZE; idx++) {
        const p = m.players[side][idx];
        // Your own are ringed in white, so two blue sides still read apart.
        fill(ctx, radarX(p.x) - 2, radarY(p.y) - 2, 4, 4, side === 0 ? PALETTE.white : PALETTE.black);
        fill(ctx, radarX(p.x) - 1, radarY(p.y) - 1, 2, 2, colour);
      }
    }
    fill(ctx, radarX(m.ball.x) - 2, radarY(m.ball.y) - 2, 5, 5, PALETTE.black);
    fill(ctx, radarX(m.ball.x) - 1, radarY(m.ball.y) - 1, 3, 3, PALETTE.radarBall);
  }

  /** A banner word: white letters with a deep blue block shadow and a rim. */
  function bannerWord(label: string, cx: number, y: number, scale = 3): void {
    const x = Math.round(cx - textWidth(label, scale) / 2);
    for (let i = 3; i > 0; i--) {
      drawText(ctx, label, x + i, y + i, { scale, color: PALETTE.boardNavy, outline: i === 3 ? PALETTE.boardNavy : undefined });
    }
    drawText(ctx, label, x, y, { scale, color: PALETTE.boardBlue, outline: PALETTE.boardNavy });
    drawText(ctx, label, x, y, { scale, color: PALETTE.white });
    // The lower half of every letter in gold, clipped so it runs through them.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y + 4 * scale, canvas.width, 3 * scale);
    ctx.clip();
    drawText(ctx, label, x, y, { scale, color: PALETTE.gold });
    ctx.restore();
  }

  function placeCamera(): void {
    exact.x = follow.x + lean(follow.x, CAMERA_MIN_X, cameraMax(shown).x, LEAN_X, LEAN_EASE_X);
    exact.y = follow.y + lean(follow.y, CAMERA_MIN_Y, cameraMax(shown).y, LEAN_Y, LEAN_EASE_Y);
    camera.x = Math.round(exact.x);
    camera.y = Math.round(exact.y);
  }

  /** Give the framebuffer its size, which wipes it, and is only done when it changes. */
  function frameSize(w: number, h: number): void {
    if (canvas.width === w && canvas.height === h) return;
    canvas.width = w;
    canvas.height = h;
    ctx.imageSmoothingEnabled = false;
  }

  function setTall(next: { w: number; h: number } | null): void {
    const { w, h } = shown;
    tall = next;
    shown.w = next ? next.w : VIEW_W;
    shown.h = next ? next.h - STRIP : VIEW_H;
    // What was in the middle stays there, or a phone that is turned loses the ball.
    follow.x = clamp(follow.x + (w - shown.w) / 2, CAMERA_MIN_X, cameraMax(shown).x);
    follow.y = clamp(follow.y + (h - shown.h) / 2, CAMERA_MIN_Y, cameraMax(shown).y);
    placeCamera();
    radar = next ? { x: next.w - STRIP_RADAR.w - 3, y: 2, ...STRIP_RADAR } : RADAR;
  }

  function drawMatch(m: MatchState, view: MatchView): void {
    frameSize(tall ? tall.w : FB_W, tall ? tall.h : FB_H);
    animClock += view.dt;
    // pitch.ts owns the camera maths; the renderer only owns the state it
    // scrolls, and rounds it to whole framebuffer pixels when it draws.
    const lead = m.phase === 'goal' && !calm ? partyFocus(m, goalClock) : null;
    const runner = m.owner && !m.restart && m.phase === 'play' ? m.players[m.owner.side][m.owner.idx] : null;
    carried = carryLead(carried, runner ? runner.fx * runner.speed : 0, runner ? runner.fy * runner.speed : 0, view.dt);
    const cam = stepCamera(follow, lead ? { x: lead.x, y: lead.y, vx: 0, vy: 0 } : m.owner ? { x: m.ball.x, y: m.ball.y, vx: carried.x, vy: carried.y } : m.ball, view.dt, shown);
    follow.x = cam.x;
    follow.y = cam.y;
    placeCamera();
    stepActors(m, view.dt);

    const travelled = Math.hypot(m.ball.x - lastBall.x, m.ball.y - lastBall.y);
    if (travelled < 40) rolled += travelled;
    lastBall.x = m.ball.x;
    lastBall.y = m.ball.y;
    const net = netted(m);
    goalClock = net ? goalClock + view.dt : 0;

    const scorer = scorerOf(m);
    const toGoal = Math.min(m.ball.y, PITCH_L - m.ball.y);
    const mood = {
      clock: drift(animClock),
      scorer: calm ? null : scorer,
      tension: calm ? 0 : clamp(1 - toGoal / 130, 0, 1)
    };
    const home = groundFor(m.teams);

    ctx.save();
    if (tall) ctx.translate(0, STRIP);
    ctx.beginPath();
    ctx.rect(0, 0, shown.w, shown.h);
    ctx.clip();
    home.draw(ctx, camera, shown, mood);
    if (scorer !== null && net && !calm) drawFlashes(ctx, camera, net === 'top', animClock);

    // Corner landing markers, under everything else.
    const aimX = view.aimX ?? 0;
    const picked = pickedMarker(m.markers, aimX);
    for (let i = 0; i < m.markers.length; i++) {
      const mk = m.markers[i];
      ctx.drawImage(
        sprites.marker(i === picked),
        Math.round(mk.x - camera.x - MARKER_SIZE / 2),
        Math.round(mk.y - camera.y - MARKER_SIZE / 2)
      );
    }

    // A ball in the net is under the netting, and the nearer net is over the
    // men stood in front of it.
    const push = goalClock - NET_TIME;
    const bulge: Bulge | null =
      net && push > 0
        ? { x: clamp(m.ball.x, GOAL_LEFT + 6, GOAL_RIGHT - 6), z: placeBall(m)?.z ?? 0, depth: 5 + (calm ? 0 : Math.round(4 * Math.exp(-push * 5) * Math.cos(push * 26))) }
        : null;
    const cue = aCue(m);
    // A ball in the net is under the far netting, and behind the near one.
    const sheets = SIDES.map(side => outfield(m.teams[side], m.kits[side]));
    layer = 'shadows';
    for (const side of SIDES) {
      m.players[side].forEach((p, idx) => drawPlayer(p, side, idx, m, sheets, scorer));
    }
    layer = 'both';
    drawBall(m, true);
    if (m.phase !== 'goal') drawRing(m, cue);
    // Clear of the words for the buttons.
    drawPassTarget(m, view.prompts ? shown.h - 18 : shown.h);
    if (net === 'top') drawBall(m);
    drawGoal(ctx, camera, shown, true, net === 'top' ? bulge : null);

    drawLinesman(0, m, calm ? 0 : view.dt);
    drawLinesman(1, m, calm ? 0 : view.dt);

    // Painter's algorithm down the pitch, so a nearer player overlaps, and the
    // ball takes its place among them.
    layer = 'men';
    const order: Array<{ y: number; draw: () => void }> = [];
    for (const side of SIDES) {
      for (let idx = 0; idx < TEAM_SIZE; idx++) {
        const p = m.players[side][idx];
        order.push({ y: p.y + (party(p, idx, side, m, scorer)?.y ?? actors[side][idx].asideY), draw: () => drawPlayer(p, side, idx, m, sheets, scorer) });
      }
    }
    if (net !== 'top') order.push({ y: (placeBall(m)?.y ?? 0) + 0.5, draw: () => drawBall(m) });
    order.sort((a, b) => a.y - b.y);
    for (const entry of order) entry.draw();
    layer = 'both';

    drawGoal(ctx, camera, shown, false, net === 'foot' ? bulge : null);
    // Through the near net is where the ball is hardest to see and matters most.
    if (!net && m.ball.y > PITCH_L - 30 && m.ball.x > GOAL_LEFT - 4 && m.ball.x < GOAL_RIGHT + 4) drawBall(m);
    drawPointer(m, cue);
    // And over the man a short throw would go to.
    const catcher = thrower?.side === 0 ? throwTarget(m, 0) : -1;
    if (catcher >= 0) {
      const mate = m.players[0][catcher];
      const [sx, sy] = onScreen(mate.x, mate.y, true);
      ctx.drawImage(sprites.marker(true), sx - Math.floor(MARKER_SIZE / 2), sy - 34 - Math.floor(MARKER_SIZE / 2));
    }
    home.drawFlags(ctx, camera, shown, mood);

    if (view.prompts && m.phase !== 'goal') drawPrompts(view.prompts);

    const banner = view.banner === undefined ? bannerFor(m) : view.banner;
    // Clear of the ball for anything about to be played.
    const live = m.phase === 'kickoff' || m.phase === 'restart';
    const top = !live || view.banner !== undefined ? Math.round(shown.h * 0.41) : m.ball.y < CENTRE_Y ? shown.h - 72 : 34;
    // A goal is the scorer's: the word stands at whichever end of the frame he is not.
    const clear = scorer !== null ? (m.ball.y < CENTRE_Y ? shown.h - 38 : 34) : top;
    if (banner) bannerWord(banner, shown.w / 2, view.banner === undefined ? clear : top);
    ctx.restore();

    if (tall) drawStrip(m, view, cue);
    else drawHud(m, view, cue);
  }

  /**
   * The cabinet asking for a player, over its own demo. It takes the place of
   * the score in the panel, which a demo has none of, and leaves the football
   * clear to be watched.
   */
  function drawAttractPrompt(cx: number): void {
    const lines: string[] = [];
    for (const word of text.attract.split(' ')) {
      const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
      if (lines.length && textWidth(joined) <= 54) lines[lines.length - 1] = joined;
      else lines.push(word);
    }
    // 1.5 Hz, the arcade's own beacon cadence, between two colours as on the title.
    const color = calm || blink(animClock) ? PALETTE.hudText : PALETTE.gold;
    const top = 201 - Math.round((lines.length * 10 - 3) / 2);
    lines.forEach((line, i) => drawTextCentred(ctx, line, cx, top + i * 10, { color }));
  }

  /** The buttons and their words of the moment, in a line along the foot of the pitch. */
  function drawPrompts(prompts: ReadonlyArray<readonly [string, string]>): void {
    const widths = prompts.map(([key, word]) => 11 + textWidth(key) + textWidth(word));
    let x = Math.round((shown.w - widths.reduce((sum, w) => sum + w + 8, -8)) / 2);
    const y = shown.h - 14;
    fill(ctx, x - 5, y - 3, shown.w - 2 * x + 10, 14, PALETTE.black);
    prompts.forEach(([key, word], i) => {
      const w = textWidth(key) + 5;
      fill(ctx, x, y - 1, w, 10, PALETTE.gold);
      drawText(ctx, key, x + 3, y + 1, { color: PALETTE.black });
      drawText(ctx, word, x + w + 4, y + 1, { color: PALETTE.white });
      x += widths[i] + 8;
    });
  }

  /** A dark plate with a light rule, for words that go over a picture. */
  function plate(x: number, y: number, w: number, h: number, rule: string = PALETTE.hudRule): void {
    fill(ctx, x - 1, y - 1, w + 2, h + 2, PALETTE.black);
    fill(ctx, x, y, w, h, PALETTE.night);
    frame(ctx, x, y, w, h, 1, rule);
  }

  /**
   * Particles and floaters, rasterised here rather than by `effects.ts`.
   *
   * The engine module stays the required channel for the *physics* — `burst`,
   * `emit`, `floater`, `update` and `clear` are all its own, and this reads the
   * arrays it owns. Only the drawing is local, because the engine draws
   * floaters with `ctx.fillText` in a system font and fades everything under
   * `globalAlpha`, and 8.1 forbids both anti-aliasing and alpha blending in
   * the pixel layer. A particle therefore fades the way a Mega Drive faded a
   * sprite — by flickering off on alternate frames near the end of its life —
   * and a floater is a bitmap word like every other word on screen.
   */
  function drawEffects(fx: EffectsView): void {
    ctx.save();
    if (tall) ctx.translate(0, STRIP);
    ctx.beginPath();
    ctx.rect(0, 0, shown.w, shown.h);
    ctx.clip();
    for (const part of fx.particles) {
      if (dying(part.life, part.maxLife * 0.3)) continue;
      const size = Math.max(1, Math.round(part.size * 2));
      fill(ctx, Math.round(part.x), Math.round(part.y), size, size, part.color);
    }
    for (const f of fx.floaters) {
      if (dying(f.life, FLOATER_FLICKER)) continue;
      drawTextCentred(ctx, f.text, f.x, f.y, {
        scale: 2,
        color: f.color,
        shadow: { color: PALETTE.bannerShadow, dx: 2, dy: 2 }
      });
    }
    ctx.restore();
  }

  /* --- screens --------------------------------------------------- */

  /**
   * The backdrop the menus share: a summer sky with the pitch along the foot
   * of it, a chalk line across the turf where the small figures stand.
   */
  function drawMeadow(clock: number): void {
    ctx.drawImage(
      picture('meadow', () =>
        bake(FB_W, FB_H, c => {
          bands(c, 0, [
            [70, PALETTE.sky],
            [60, PALETTE.skyMid],
            [44, PALETTE.skyLow]
          ]);
          // The far stand under its roof, and the boards in front of it.
          fill(c, 0, 145, FB_W, 1, PALETTE.black);
          fill(c, 0, 146, FB_W, 3, PALETTE.white);
          fill(c, 0, 149, FB_W, 2, PALETTE.steel);
          createStandPanel(FB_W, 18, [TEAMS[1], TEAMS[0]]).draw(c, 0, 151, 0, 0);
          fill(c, 0, 151, FB_W, 2, PALETTE.night);
          for (let px = 14; px < FB_W; px += 48) fill(c, px, 149, 2, 18, PALETTE.white);
          fill(c, 0, 167, FB_W, 1, PALETTE.black);
          const boards = [PALETTE.boardBlue, PALETTE.white, PALETTE.boardRed, PALETTE.boardGold, PALETTE.boardGreen];
          for (let i = 0; i < 10; i++) fill(c, i * 32, 168, 32, 5, boards[i % 5]);
          turfAway(c, 173, FB_H);
          fill(c, 0, 178, FB_W, 1, PALETTE.chalk);
        })
      ),
      0,
      0
    );
    const drifted = drift(clock);
    for (const [x, y, w, speed] of [
      [30, 18, 60, 3],
      [190, 19, 44, 2],
      [280, 14, 70, 4]
    ]) {
      const span = FB_W + w * 2;
      cloud(ctx, Math.round(((x + drifted * speed) % span) - w), y, w);
    }
  }

  /** A cream card with a coloured header bar and a hard shadow. */
  function card(x: number, y: number, w: number, h: number, header: number, colour: string): void {
    fill(ctx, x + 3, y + 3, w, h, PALETTE.night);
    fill(ctx, x - 1, y - 1, w + 2, h + 2, PALETTE.black);
    fill(ctx, x, y, w, h, PALETTE.panel);
    if (header > 0) {
      fill(ctx, x, y, w, header, colour);
      fill(ctx, x, y, w, 1, shade(colour, 2));
      fill(ctx, x, y + header - 1, w, 1, shade(colour, -2));
    }
  }

  /** The banner across the top of a menu screen. */
  function headline(label: string): void {
    const w = textWidth(label, 2) + 28;
    const x = Math.round((FB_W - w) / 2);
    fill(ctx, x + 2, 7, w, 20, PALETTE.night);
    fill(ctx, x - 1, 4, w + 2, 22, PALETTE.black);
    fill(ctx, x, 5, w, 20, PALETTE.boardRed);
    fill(ctx, x, 5, w, 2, PALETTE.titleRuleGreen);
    fill(ctx, x, 7, w, 1, PALETTE.white);
    fill(ctx, x, 24, w, 1, PALETTE.titleRuleDark);
    drawTextCentred(ctx, label, FB_W / 2, 9, {
      scale: 2,
      color: PALETTE.white,
      shadow: { color: PALETTE.titleRuleDark, dx: 1, dy: 1 }
    });
  }

  /** Score and best on one plate, centred at the foot of a screen. */
  function totals(runScore: number, best: number, y: number): void {
    const lines = [`${text.score} ${runScore}`, `${text.best} ${best}`];
    const w = Math.max(...lines.map(line => textWidth(line))) + 20;
    plate(Math.round((FB_W - w) / 2), y, w, 25, PALETTE.gold);
    drawTextCentred(ctx, lines[0], FB_W / 2, y + 4, { color: PALETTE.white });
    drawTextCentred(ctx, lines[1], FB_W / 2, y + 14, { color: PALETTE.gold });
  }

  /** The name of the cabinet, thick, tilted into a block and striped. */
  function wordmark(): HTMLCanvasElement {
    const scale = 5;
    // A slashed zero is right for a clock and wrong for a name this size, and a
    // font of equal cells leaves a hole a letter wide either side of an apostrophe.
    const parts: [string, number][] = [];
    let w = 0;
    for (const [part, back, on] of [['CALCIO', 0, 6], ["'", 1.4, 2.6], ['9O', 0, 2]] as const) {
      parts.push([part, w - back * scale]);
      w += on * (part === "'" ? 1 : 6) * scale;
    }
    w -= scale;
    const lay = (c: CanvasRenderingContext2D, x: number, y: number, opts: { scale: number; color: string; outline?: string }) =>
      parts.forEach(([part, dx]) => drawText(c, part, x + dx, y, opts));
    return picture('wordmark', () =>
      bake(w + 12, 7 * scale + 12, c => {
        for (let i = 6; i > 0; i--) {
          lay(c, 2 + i, 2 + i, {
            scale,
            color: i > 4 ? PALETTE.black : PALETTE.boardNavy,
            outline: i > 4 ? PALETTE.black : PALETTE.boardNavy
          });
        }
        lay(c, 2, 2, { scale, color: PALETTE.white, outline: PALETTE.white });
        // One pass per stripe, each clipped to its band, so the green, white
        // and red run through the letterforms rather than behind them.
        const stripes: ReadonlyArray<readonly [number, number, string]> = [
          [0, 2, PALETTE.hudLabel],
          [2, 9, PALETTE.titleRuleGreen],
          [11, 13, PALETTE.white],
          [24, 9, PALETTE.titleBand],
          [33, 2, PALETTE.titleRuleDark]
        ];
        for (const [offset, height, colour] of stripes) {
          c.save();
          c.beginPath();
          c.rect(0, 2 + offset, w + 12, height);
          c.clip();
          lay(c, 2, 2, { scale, color: colour });
          c.restore();
        }
      })
    );
  }

  /** The title's volley: goes round a second and a half, where the ball is met, and when it lands and the next drops. */
  const TITLE_PACE = 0.42;
  const BOOT = { x: 124, y: 156 };
  const TITLE_ARRIVES = 0.4;
  const TITLE_DROPS = 0.78;

  function drawTitle(view: TitleView): void {
    frameSize(FB_W, FB_H);
    const clock = drift(view.clock);
    ctx.drawImage(
      picture('title', () =>
        bake(FB_W, FB_H, c => {
          bands(c, 0, [
            [34, PALETTE.sky],
            [26, PALETTE.skyMid],
            [40, PALETTE.skyLow]
          ]);
          // Rays from behind the stand, every other wedge of a wheel.
          for (let y = 0; y < 96; y++) {
            for (let x = y % 2; x < FB_W; x += 2) {
              const a = Math.atan2(150 - y, x - 226);
              if (Math.floor((a / Math.PI) * 22) % 2 === 0) fill(c, x, y, 1, 1, y < 34 ? PALETTE.skyMid : y < 60 ? PALETTE.skyLow : PALETTE.white);
            }
          }
          turfAway(c, 150, FB_H);
        })
      ),
      0,
      0
    );
    // The far side of the ground: a roof on struts, a full stand, the boards.
    const fans = standFor(49, [TEAMS[1], TEAMS[0]]);
    TEAMS.forEach((team, i) => {
      if (i > 11) return;
      flyFlag(ctx, team.code, 8 + i * 26, 74 + (i % 2) * 2, clock + i * 0.4, 24);
    });
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 96, FB_W, 44);
    ctx.clip();
    fans.draw(ctx, 0, 96, clock, 0.35);
    ctx.restore();
    ctx.drawImage(
      picture('titleFront', () =>
        bake(FB_W, 151, c => {
          fill(c, 0, 92, FB_W, 6, PALETTE.white);
          fill(c, 0, 97, FB_W, 2, PALETTE.steel);
          fill(c, 0, 91, FB_W, 1, PALETTE.black);
          for (let x = 18; x < FB_W; x += 47) fill(c, x, 98, 2, 42, PALETTE.white);
          for (let i = 0; i < 9; i++) {
            const colours = [PALETTE.boardBlue, PALETTE.boardGold, PALETTE.boardRed, PALETTE.white, PALETTE.boardGreen];
            fill(c, i * 36, 139, 36, 11, colours[i % 5]);
            for (let row = 0; row < 5; row++) {
              const tip = 2 - Math.abs(row - 2);
              for (let k = 0; k < 3; k++) {
                fill(c, i * 36 + 7 + k * 8 + tip, 142 + row, 3, 1, i % 5 === 1 || i % 5 === 3 ? PALETTE.boardRed : PALETTE.white);
              }
            }
          }
          fill(c, 0, 138, FB_W, 1, PALETTE.black);
          fill(c, 0, 150, FB_W, 1, PALETTE.grassShade);
        })
      ),
      0,
      0
    );

    // One goal, over and over: the ball drops, he meets it on the volley, and
    // the keeper goes full length and gets nowhere near it. A visitor who asked
    // for less motion gets the moment after it is struck.
    drawFarGoal();
    const beat = calm ? 0.3 : (view.clock * TITLE_PACE + 0.7) % 1;
    const sent = clamp(beat / TITLE_ARRIVES, 0, 1);
    const coming = clamp((beat - TITLE_DROPS) / (1 - TITLE_DROPS), 0, 1);
    const path = (t: number) => ({ x: BOOT.x + t * 152, y: BOOT.y - Math.sin(t * 2.3) * 34 });
    const ballAt =
      coming > 0
        ? { x: BOOT.x + (1 - coming) * 10, y: BOOT.y - (1 - coming ** 2) * 84, d: 20 }
        : beat < TITLE_DROPS - 0.08
          ? { x: path(sent).x, y: path(sent).y + clamp((beat - TITLE_ARRIVES) * 6, 0, 1) ** 2 * 34, d: 20 - sent * 8 }
          : null;
    const drawBallAt = () => {
      if (!ballAt) return;
      const ball = bigBall(ballAt.d, Math.floor(clock * 14) % BALL_SPINS);
      ctx.drawImage(ball, Math.round(ballAt.x - ball.width / 2), Math.round(ballAt.y - ball.height / 2));
    };
    if (sent >= 1 && coming === 0) drawBallAt();
    const dive: DivePose | null = beat < 0.1 || beat > TITLE_DROPS ? null : beat < 0.2 ? 'push' : beat < 0.5 ? 'fly' : 'down';
    const wear = keeperOutfit(KEEPER_KITS[0]);
    const keeper = picture(`titleKeeper${dive}`, () => (dive ? mirror(keeperStretch(wear, dive)) : keeperReady(wear)));
    const gone = dive ? clamp((beat - 0.1) / 0.36, 0, 1) : 0;
    ctx.drawImage(shadowOf(64), 243 - gone * 10, 174);
    stand(keeper, 275 - gone * 10, 178 - Math.sin(clamp((beat - 0.12) / 0.4, 0, 1) * Math.PI) * 18);
    if (sent < 1 && coming === 0) {
      for (let i = 1; i < 9; i++) {
        const u = sent - i * 0.03;
        if (u <= 0) continue;
        const size = Math.max(2, 12 - i);
        const { x, y } = path(u);
        fill(ctx, x - size / 2, y - size / 2, size, size, i < 3 ? PALETTE.goldLight : i < 6 ? PALETTE.gold : PALETTE.menuBarLight);
      }
    }
    const kicking: VolleyPose = coming > 0.35 ? 'wind' : coming > 0 ? 'set' : beat < 0.34 ? 'strike' : beat < 0.46 ? 'land' : 'set';
    const striker = picture(`striker${kicking}`, () =>
      volley(
        {
          primary: PALETTE.boardRed,
          trim: PALETTE.white,
          skin: PALETTE.skinTan,
          hair: PALETTE.hairBlack,
          number: 9
        },
        kicking
      )
    );
    ctx.drawImage(shadowOf(72), 26, 209);
    stand(striker, 58, 214);
    if (sent < 1 || coming > 0) drawBallAt();

    const mark = wordmark();
    ctx.drawImage(mark, Math.round((FB_W - mark.width) / 2) + 2, 10);
    const cw = textWidth(text.credit) + 14;
    plate(Math.round((FB_W - cw) / 2), 59, cw, 12, PALETTE.gold);
    drawTextCentred(ctx, text.credit, FB_W / 2, 62, { color: PALETTE.white });

    const w = textWidth(text.pressStart, 2);
    const x = 146 + Math.round((FB_W - 146 - w) / 2) - 2;
    plate(x - 20, 194, w + 30, 22, PALETTE.gold);
    // It flashes between two colours rather than on and off: an empty plate for
    // half of every second says nothing at all.
    const lit = calm || Math.floor(view.clock * 2) % 2 === 0;
    drawText(ctx, text.pressStart, x, 198, { scale: 2, color: lit ? PALETTE.white : PALETTE.gold });
    triangleRows(ctx, x - (lit ? 13 : 15), 199, 8, 12, 'right', PALETTE.gold);
  }

  /** A flat ellipse of shade on the turf, `w` across. */
  function shadowOf(w: number): HTMLCanvasElement {
    return picture(`shade${w}`, () =>
      bake(w, 8, c => {
        for (let y = 0; y < 8; y++) {
          const half = Math.round((w / 2) * Math.sqrt(1 - ((y - 3.5) / 4) ** 2));
          fill(c, w / 2 - half, y, half * 2, 1, PALETTE.grassShade);
        }
      })
    );
  }

  function drawFarGoal(): void {
    ctx.drawImage(
      picture('farGoal', () =>
        bake(120, 66, c => {
          for (let y = 3; y < 62; y += 5) fill(c, 6, y, 112, 1, PALETTE.netShade);
          for (let x = 6; x < 118; x += 5) fill(c, x, 3, 1, 60, PALETTE.netShade);
          fill(c, 0, 0, 120, 5, PALETTE.black);
          fill(c, 0, 0, 6, 66, PALETTE.black);
          fill(c, 1, 1, 119, 3, PALETTE.white);
          fill(c, 1, 1, 4, 64, PALETTE.white);
          fill(c, 4, 4, 1, 61, PALETTE.netShade);
        })
      ),
      212,
      112
    );
  }

  /* --- team select ------------------------------------------------ */

  function teamCell(team: Team): HTMLCanvasElement {
    return picture(`cell${team.code}`, () =>
      bake(CELL_W, CELL_H, c => {
        const { primary, trim } = team;
        fill(c, 0, 0, CELL_W, CELL_H, PALETTE.black);
        fill(c, 1, 1, CELL_W - 2, CELL_H - 2, primary);
        fill(c, 1, 1, CELL_W - 2, 1, shade(primary, 1));
        fill(c, 1, 22, CELL_W - 2, 1, trim);
        // Name on its own plate, so every country reads the same.
        fill(c, 1, 23, CELL_W - 2, CELL_H - 24, PALETTE.night);
        drawFlag(c, team.code, 3, 4);
        const pale = luma(primary) > 140;
        drawText(c, team.code, 30, 5, {
          scale: 2,
          color: pale ? PALETTE.night : PALETTE.white,
          shadow: pale ? undefined : { color: PALETTE.black, dx: 1, dy: 1 }
        });
        drawTextCentred(c, team.name, CELL_W / 2, 26, { color: PALETTE.white });
      })
    );
  }

  function drawTeamSelect(view: TeamSelectView): void {
    frameSize(FB_W, FB_H);
    drawMeadow(view.clock);
    headline(text.selectTeam);

    // The thirteenth cell sits alone on a fourth row, so an unlocked cabinet
    // shows the secret side without reflowing the twelve above it.
    const roster = view.unlocked ? ALL_TEAMS : TEAMS;
    const cellW = CELL_W;
    const cellH = CELL_H;
    for (let i = 0; i < roster.length; i++) {
      const { x: cx, y: cy } = cellAt(i);
      fill(ctx, cx + 2, cy + 2, cellW, cellH, PALETTE.night);
      ctx.drawImage(teamCell(roster[i]), cx, cy);
      if (i === view.cursor) {
        // The outline is solid and the arrow blinks on the same half-second
        // beat as PRESS START. Blinking both was the whole cursor going away
        // for half of every second, which on a twelve-cell grid reads as no
        // cursor at all rather than as an animated one — the selection has to
        // be legible in every frame, and only the attract-beat is decoration.
        frame(ctx, cx - 3, cy - 3, cellW + 6, cellH + 6, 1, PALETTE.black);
        frame(ctx, cx - 2, cy - 2, cellW + 4, cellH + 4, 2, PALETTE.gold);
        if (calm || Math.floor(view.clock * 2) % 2 === 0) {
          triangleRows(ctx, cx - 11, cy + cellH / 2 - 6, 9, 12, 'right', PALETTE.black);
          triangleRows(ctx, cx - 10, cy + cellH / 2 - 5, 8, 10, 'right', PALETTE.gold);
        }
      }
    }

    // The side under the cursor warming up along the touchline.
    const team = roster[view.cursor];
    const sheet = outfield(team, team);
    for (let i = 0; i < 7; i++) {
      const look = lookFor(team.code, i);
      const x = 112 + i * 28;
      const beat = calm ? 0 : view.clock * 17 + i * 1.7;
      put(i === 0 ? sprites.keeper(KEEPER_KITS[0]) : sheet, look, i + 1, { do: 'run', at: beat, facing: 6 }, x, 212 - (i % 2) * 9);
    }
    const juggle = calm ? 0 : Math.abs(Math.sin(view.clock * 4)) * 14;
    const ball = sprites.ball(0, Math.floor(drift(view.clock) * 8) % BALL_SPINS);
    ctx.drawImage(sprites.ballShadow, 121, 204);
    ctx.drawImage(ball, 120, Math.round(199 - juggle));

    if (view.confirming) drawStatsBox(team, view.confirmYes);
    if (view.unlockFlash && view.unlockFlash > 0) drawUnlockBanner(view.unlockFlash);
  }

  /**
   * The flourish for the hidden side. It sits over the grid for a couple of
   * seconds on the same 1.5 Hz beat as everything else that blinks, so the
   * reward reads as part of the cabinet rather than a web page's toast.
   */
  function drawUnlockBanner(remaining: number): void {
    const label = text.unlocked;
    // Spanish and Catalan say it in more letters than English does; the label
    // drops a size rather than running off the framebuffer.
    const labelScale = textWidth(label, 2) + 20 <= FB_W ? 2 : 1;
    const w = Math.max(textWidth(label, labelScale), textWidth(SECRET_TEAM.name, 3) + 70) + 20;
    const h = 56;
    const x = Math.round((FB_W - w) / 2);
    const y = 80;
    plate(x, y, w, h, PALETTE.gold);
    frame(ctx, x + 2, y + 2, w - 4, h - 4, 1, PALETTE.boardRed);
    if (calm || blink(remaining)) {
      drawTextCentred(ctx, label, FB_W / 2, y + 9, { scale: labelScale, color: PALETTE.gold });
    }
    const nameW = textWidth(SECRET_TEAM.name, 3) + 34;
    drawFlag(ctx, SECRET_TEAM.code, Math.round((FB_W - nameW) / 2), y + 29);
    drawText(ctx, SECRET_TEAM.name, Math.round((FB_W - nameW) / 2) + 34, y + 27, {
      scale: 3,
      color: PALETTE.white,
      shadow: { color: PALETTE.boardBlue, dx: 2, dy: 2 }
    });
  }

  function drawStatsBox(team: Team, confirmYes: boolean): void {
    const { x, y, w, h } = STATS;
    card(x, y, w, h, 16, PALETTE.boardBlue);
    frame(ctx, x - 1, y - 1, w + 2, h + 2, 1, PALETTE.black);
    drawTextCentred(ctx, team.name, x + w / 2, y + 4, { color: PALETTE.white });
    // One of them sitting for his picture, with the flag he plays under.
    fill(ctx, x + 6, y + 21, 40, 56, PALETTE.grassLight);
    fill(ctx, x + 6, y + 63, 40, 14, PALETTE.grass);
    frame(ctx, x + 6, y + 21, 40, 56, 1, PALETTE.black);
    drawFlag(ctx, team.code, x + 4, y + 2, 18, 12);
    ctx.drawImage(picture(`sitting${team.code}`, () => portrait(outfitFor(team, team, ALL_TEAMS.indexOf(team)), 38, 54, ALL_TEAMS.indexOf(team))), x + 7, y + 22);
    const values = [team.speed, team.skill, team.defence, team.keeper];
    for (let i = 0; i < 4; i++) {
      const ry = y + 24 + i * 13;
      drawText(ctx, text.ratings[i], x + 54, ry, { color: PALETTE.panelInk });
      for (let pip = 0; pip < 5; pip++) {
        const px = x + 82 + pip * 19;
        fill(ctx, px, ry - 1, 17, 9, PALETTE.black);
        const on = pip < values[i];
        fill(ctx, px + 1, ry, 15, 7, on ? PALETTE.boardGreen : PALETTE.panelAlt);
        if (on) fill(ctx, px + 1, ry, 15, 2, PALETTE.hudLabel);
      }
    }
    const barY = y + h - 20;
    highlightBar(x + 6, barY, w - 12, 14);
    // The pick gets a plate, not merely a different ink. Drawing the selected
    // word in blue and the unselected one in white on an orange bar was read
    // backwards in playtest, and it deserved to be: white is the brighter of
    // the two, so it reads as the lit option whichever way round the code
    // means it. A filled cursor plate under white letters is the cabinet's own
    // idiom — the corner landing markers do exactly this — and it cannot be
    // read the other way about.
    confirmOption(text.yes, Math.round(x + w * 0.27 - textWidth(text.yes) / 2), barY, confirmYes);
    confirmOption(text.no, Math.round(x + w * 0.73 - textWidth(text.no) / 2), barY, !confirmYes);
  }

  /** One word of the YES/NO bar; the picked one sits on a filled plate. */
  function confirmOption(label: string, x: number, barY: number, picked: boolean): void {
    if (picked) fill(ctx, x - 5, barY + 1, textWidth(label) + 10, 12, PALETTE.menuSelected);
    drawText(ctx, label, x, barY + 4, { color: picked ? PALETTE.white : PALETTE.menuText });
  }

  /** The menu's three-band highlight bar: light over base over dark. */
  function highlightBar(x: number, y: number, w: number, h: number): void {
    fill(ctx, x, y, w, h, PALETTE.menuBar);
    fill(ctx, x, y, w, 2, PALETTE.menuBarLight);
    fill(ctx, x, y + h - 2, w, 2, PALETTE.menuBarDark);
  }

  /* --- tables and bracket ------------------------------------------ */

  function drawTableBlock(rows: readonly TableRow[], x: number, label: string, playerCode: string, colour: string): void {
    const y = 36;
    const w = 150;
    card(x, y, w, 94, 15, colour);
    drawText(ctx, label, x + 6, y + 4, { color: PALETTE.white });
    // Column headings over the right edges the numbers are set to.
    const rights = [59, 74, 89, 104, 123, 145];
    text.columns.split(/\s+/).forEach((word, i) => {
      drawTextRight(ctx, word, x + rights[i], y + 18, { color: PALETTE.concreteDeep });
    });
    const table = standings(rows);
    for (let i = 0; i < table.length; i++) {
      const row = table[i];
      const ry = y + 28 + i * 16;
      const isPlayer = row.code === playerCode;
      fill(ctx, x, ry, w, 16, isPlayer ? PALETTE.gold : i % 2 === 0 ? PALETTE.panelAlt : PALETTE.panel);
      // The two that go through carry a green tab.
      if (i < 2) fill(ctx, x, ry, 3, 16, PALETTE.boardGreen);
      drawFlag(ctx, row.code, x + 7, ry + 3, 15, 10);
      const ink = PALETTE.panelInk;
      drawText(ctx, row.code, x + 27, ry + 5, { color: ink });
      const cells = [row.played, row.won, row.drawn, row.lost, row.gd, row.points];
      for (let c = 0; c < cells.length; c++) {
        drawTextRight(ctx, String(cells[c]), x + rights[c], ry + 5, { color: ink });
      }
    }
    fill(ctx, x, y + 59, w, 1, PALETTE.boardGreen);
  }

  /** Who plays whom next: two flags, two codes and a ball between them. */
  function drawNextTie(run: RunState, y: number): void {
    if (!run.opponent || run.over) return;
    const w = 148;
    const x = (FB_W - w) / 2;
    plate(x, y, w, 24, PALETTE.gold);
    drawFlag(ctx, run.playerCode, x + 7, y + 4);
    drawText(ctx, run.playerCode, x + 37, y + 9, { color: PALETTE.white });
    drawFlag(ctx, run.opponent, x + w - 31, y + 4);
    drawTextRight(ctx, run.opponent, x + w - 37, y + 9, { color: PALETTE.white });
    const ball = picture('tieBall', () => bakeBall(10, 0));
    ctx.drawImage(ball, x + w / 2 - 6, y + 6);
  }

  /** The player's side on the grass at the foot of a menu screen. */
  /** Three men either side of the foot of the screen; `other` is who the right hand three play for. */
  function squadRow(own: string, pose: 'cheer' | 'sad' | 'stand' | null, clock: number, other = own): void {
    for (let i = 1; i < 7; i++) {
      const x = i < 4 ? 14 + (i - 1) * 27 : FB_W - 14 - (i - 4) * 27;
      const code = i < 4 ? own : other;
      const team = teamByCode(code);
      const sheet = outfield(team, team);
      const facing = i < 4 ? 7 : 9;
      const beat = calm ? 0 : clock * 7 + i * 1.4;
      const f: Frame =
        pose === 'cheer'
          ? { do: 'cheer', at: [0, 1, 0, 2][Math.floor(beat) % 4], facing }
          : pose
            ? { do: pose, at: i % 2, facing }
            : { do: 'stand', at: Math.floor(beat / 6) % 2, facing };
      put(sheet, lookFor(code, i), i + 1, f, x, 216 - (i % 2) * 9);
    }
  }

  function drawTables(view: TablesView): void {
    frameSize(FB_W, FB_H);
    drawMeadow(view.clock);
    headline(view.heading ?? text.tables);
    drawTableBlock(view.run.tables[0], 7, `${text.group} A`, view.run.playerCode, PALETTE.boardBlue);
    drawTableBlock(view.run.tables[1], 163, `${text.group} B`, view.run.playerCode, PALETTE.boardGreen);
    if (!view.run.over) {
      squadRow(view.run.playerCode, null, view.clock);
      drawNextTie(view.run, 142);
    }
  }

  function bracketBox(x: number, y: number, code: string | null, highlight: boolean): void {
    fill(ctx, x + 2, y + 2, 72, 18, PALETTE.night);
    fill(ctx, x - 1, y - 1, 74, 20, PALETTE.black);
    fill(ctx, x, y, 72, 18, highlight ? PALETTE.gold : PALETTE.panel);
    if (!code) {
      drawTextCentred(ctx, '---', x + 36, y + 6, { color: PALETTE.concreteDeep });
      return;
    }
    drawFlag(ctx, code, x + 5, y + 3, 18, 12);
    drawText(ctx, code, x + 30, y + 6, { color: PALETTE.panelInk });
    fill(ctx, x + 56, y + 4, 11, 10, PALETTE.black);
    fill(ctx, x + 57, y + 5, 9, 8, teamByCode(code).primary);
    fill(ctx, x + 60, y + 5, 3, 2, teamByCode(code).trim);
  }

  /** A bracket's elbow: out of two boxes, into the middle of the next. */
  function elbow(x: number, y0: number, y1: number, toX: number): void {
    const mid = Math.round((y0 + y1) / 2);
    for (const [grow, colour] of [
      [1, PALETTE.black],
      [0, PALETTE.white]
    ] as const) {
      const bar = (bx: number, by: number, w: number, h: number) =>
        fill(ctx, bx - grow, by - grow, w + grow * 2, h + grow * 2, colour);
      bar(x, y0, 12, 2);
      bar(x, y1, 12, 2);
      bar(x + 10, y0, 2, y1 - y0 + 2);
      bar(x + 10, mid, toX - x - 10, 2);
    }
  }

  function drawBracket(view: BracketView): void {
    frameSize(FB_W, FB_H);
    drawMeadow(view.clock);
    const run = view.run;
    headline(text.bracket);
    const a = standings(run.tables[0]);
    const b = standings(run.tables[1]);
    const semis: Array<[string, string]> = [
      [a[0].code, b[1].code],
      [b[0].code, a[1].code]
    ];
    const ys = [44, 68, 108, 132];
    elbow(84, ys[0] + 8, ys[1] + 8, 122);
    elbow(84, ys[2] + 8, ys[3] + 8, 122);
    elbow(196, 64, 128, 234);
    let slot = 0;
    for (const pair of semis) {
      for (const code of pair) {
        bracketBox(12, ys[slot], code, code === run.playerCode);
        slot++;
      }
    }
    // Winners, once they are known.
    bracketBox(124, 56, run.semiWon ? run.playerCode : null, run.semiWon);
    bracketBox(124, 120, run.otherSemiWinner, false);
    bracketBox(236, 88, run.finalWon ? run.playerCode : null, run.finalWon);
    const tag = (label: string, cx: number, y: number) => {
      const w = textWidth(label) + 8;
      plate(Math.round(cx - w / 2), y, w, 11, PALETTE.gold);
      drawTextCentred(ctx, label, cx, y + 2, { color: PALETTE.white });
    };
    // Each round is named over the sides playing it; the cup marks who won.
    tag(text.semiFinal, 48, 31);
    tag(text.final, 160, 92);
    const trophy = picture(`cup${run.playerCode}`, () => cup(teamByCode(run.playerCode).primary));
    ctx.drawImage(trophy, 252, 40 + (calm ? 0 : Math.round(Math.sin(view.clock * 3))));
    squadRow(run.playerCode, null, view.clock, run.over ? undefined : (run.opponent ?? undefined));
    drawNextTie(run, 184);
  }

  /* --- shootout ---------------------------------------------------- */

  const SPOT = { x: 160, y: 190 };
  const MOUTH = { x: 44, y: 52, w: 232, h: 66 };
  /** His leg comes through before the ball goes; then it is this long in the air. */
  const STRIKE_TIME = 0.06;
  const FLIGHT_TIME = 0.22;
  /** Where the taker is along his run-up, and when he was last drawn. */
  const RUN_UP = { from: 72, to: 100, speed: 170 };
  let takerAt = RUN_UP.from;
  let takerClock = 0;

  function drawShootout(s: ShootoutState, view: ShootoutView): void {
    frameSize(FB_W, FB_H);
    const clock = drift(view.clock);
    const last = s.phase === 'result' ? s.kicks[s.kicks.length - 1] : null;
    /** Seconds since the kick being shown was struck. */
    const since = last ? clamp(1 - s.timer, 0, 1) : 0;
    /** Nobody knows how it ended, the scoreboard included, until it gets there. */
    const arrived = since > STRIKE_TIME + FLIGHT_TIME;
    const roused = last?.result === 'scored' && arrived ? 0.8 : 0.12;

    ctx.drawImage(
      picture('spot', () =>
        bake(FB_W, FB_H, c => {
          turfAway(c, 60, FB_H);
          fill(c, 0, 118, FB_W, 2, PALETTE.chalk);
          fill(c, 0, 164, FB_W, 2, PALETTE.chalk);
          for (let i = 0; i < 90; i++) {
            const a = hash01(i, 91) * Math.PI * 2;
            const r = Math.sqrt(hash01(i, 92));
            fill(c, SPOT.x + Math.cos(a) * r * 24, SPOT.y + 6 + Math.sin(a) * r * 6, 2, 1, i % 3 === 0 ? PALETTE.grassMud : PALETTE.grassWorn);
          }
          fill(c, SPOT.x - 5, SPOT.y + 5, 10, 3, PALETTE.chalk);
        })
      ),
      0,
      0
    );
    standFor(49, view.teams).draw(ctx, 0, 0, clock, calm ? 0 : roused);
    // Boards behind the goal, then the goal itself, frontal and large.
    for (let i = 0; i < 8; i++) {
      const colours = [PALETTE.boardBlue, PALETTE.white, PALETTE.boardRed, PALETTE.boardGold];
      fill(ctx, i * 40, 49, 40, 12, colours[i % 4]);
    }
    fill(ctx, 0, 48, FB_W, 1, PALETTE.black);
    fill(ctx, 0, 61, FB_W, 2, PALETTE.grassShade);
    if (last && last.result === 'scored' && arrived) drawBigNet(ctx, { zone: last.zone, t: calm ? 9 : since - STRIKE_TIME - FLIGHT_TIME }); // 9 s on, the net has settled round the ball
    else ctx.drawImage(picture('net', () => bake(FB_W, 130, c => drawBigNet(c, null))), 0, 0);

    const zoneW = MOUTH.w / SHOOTOUT_ZONES;
    const zoneX = (z: number) => MOUTH.x + z * zoneW + zoneW / 2;

    // The keeper on his line. He goes when the ball does.
    const keeperSide: Side = s.turn === 0 ? 1 : 0;
    const wear = keeperOutfit(KEEPER_KITS[keeperSide]);
    const floor = MOUTH.y + MOUTH.h + 4;
    /** Where a ball he gets to meets his gloves. */
    let gloves = { x: FB_W / 2, y: floor - 38 };
    if (last && last.keeperZone !== 2 && since > STRIKE_TIME) {
      const dir = last.keeperZone > 2 ? 1 : -1;
      const flown = since - STRIKE_TIME;
      const dive: DivePose = flown < 0.05 ? 'push' : flown < 0.36 ? 'fly' : 'down';
      const sprite = picture(`stretch${keeperSide}${dir}${dive}`, () => {
        const drawn = keeperStretch(wear, dive);
        return dir > 0 ? drawn : mirror(drawn);
      });
      const reach = glovesOf('fly');
      const t = clamp(flown / FLIGHT_TIME, 0, 1);
      const far = zoneX(last.keeperZone) - dir * reach.x;
      const kx = FB_W / 2 + (far - FB_W / 2) * t + dir * clamp((flown - FLIGHT_TIME) / 0.3, 0, 1) * 4;
      // Up off the push, flat at the ball, and down on his side.
      const fall = clamp((flown - FLIGHT_TIME) / 0.16, 0, 1) ** 2;
      const air = dive === 'down' ? 0 : Math.sin(t * Math.PI * 0.5) * 16 * (1 - fall);
      gloves = { x: zoneX(last.keeperZone), y: floor - 16 + reach.y };
      ctx.drawImage(shadowOf(52), Math.round(kx - 26), floor - 6);
      stand(sprite, kx, floor - air);
    } else {
      const sprite = picture(`ready${keeperSide}`, () => keeperReady(wear));
      // He leans the way he is about to go.
      const sway = last ? Math.sign(last.keeperZone - 2) * 6 : Math.round(Math.sin(clock * 5) * 3);
      ctx.drawImage(shadowOf(52), FB_W / 2 - 26 + sway, floor - 6);
      stand(sprite, FB_W / 2 + sway, floor);
    }

    // Five zone markers pinned along the bar, over the keeper so that the one down
    // the middle can be seen, each on a dark plate: a mint diamond straight
    // onto a white net is invisible.
    if (!last) {
      for (let z = 0; z < SHOOTOUT_ZONES; z++) {
        const zx = Math.round(zoneX(z) - MARKER_SIZE / 2);
        const zy = MOUTH.y - 5;
        const picked = z === s.selected;
        fill(ctx, zx - 3, zy - 3, MARKER_SIZE + 6, MARKER_SIZE + 6, PALETTE.black);
        fill(ctx, zx - 2, zy - 2, MARKER_SIZE + 4, MARKER_SIZE + 4, picked ? PALETTE.menuSelected : PALETTE.scoreOutline);
        ctx.drawImage(sprites.marker(picked), zx, zy);
      }
    }

    // The ball on the spot, then on its way.
    let bx = SPOT.x;
    let by = SPOT.y;
    let size = 15;
    if (last) {
      const t = clamp((since - STRIKE_TIME) / FLIGHT_TIME, 0, 1);
      const landed = since - STRIKE_TIME - FLIGHT_TIME;
      const toX = last.result === 'missed' ? (last.zone < 2 ? 26 : 294) : last.result === 'saved' ? gloves.x : zoneX(last.zone);
      const toY = last.result === 'missed' ? 34 : last.result === 'saved' ? gloves.y : MOUTH.y + (last.zone === 2 ? 22 : 30);
      const fall = last.result === 'scored' ? clamp((landed - 0.08) / 0.3, 0, 1) ** 2 * 26 : 0;
      bx += (toX - bx) * t;
      by += (toY - by) * t + fall;
      size = Math.round(15 - t * 6);
      if (last.result === 'saved' && landed > 0) {
        // Off his gloves, up, down and away; one down the middle he pushes back out.
        const away = last.keeperZone === 2 ? 0.5 : Math.sign(last.keeperZone - 2);
        const bounce = Math.min(landed, 0.55);
        bx += away * bounce * 90;
        by = Math.min(floor + 8, by - bounce * 60 + bounce * bounce * 420);
      }
    }
    // The run-up: a person's as he winds up the shot, the machine's as the
    // clock runs down. A kick taken early hurries him the rest of the way.
    const wound = last ? 1 : s.turn === 0 ? s.charge * 0.8 : clamp(1 - s.timer / 0.6, 0, 1) * 0.8;
    const aimX = RUN_UP.from + (RUN_UP.to - RUN_UP.from) * wound;
    const reach = Math.abs(view.clock - takerClock) * RUN_UP.speed * (last ? 3 : 1);
    takerAt = aimX < takerAt - 8 ? aimX : takerAt + clamp(aimX - takerAt, -reach, reach);
    takerClock = view.clock;
    const pose: TakerPose = last ? (since < STRIKE_TIME ? 'swing' : since < 0.3 || !arrived ? 'struck' : since < 0.5 ? 'watch' : last.result === 'scored' ? 'joy' : 'sorry') : wound <= 0 ? 'wait' : Math.floor(clock * 9) % 2 === 0 ? 'left' : 'right';
    const taker = picture(`taker${view.teams[s.turn].code}${view.kits[s.turn].primary}${pose}`, () =>
      takerBack(outfitFor(view.teams[s.turn], view.kits[s.turn], s.turn), pose)
    );
    const bob = pose === 'left' || pose === 'right' ? Math.floor(clock * 18) % 2 : 0;
    if (!last || since < STRIKE_TIME) ctx.drawImage(shadowOf(26), SPOT.x - 11, SPOT.y + 3);
    const ball = bigBall(size, Math.floor(since * 24) % BALL_SPINS);
    ctx.drawImage(ball, Math.round(bx - ball.width / 2), Math.round(by - ball.height / 2));
    ctx.drawImage(shadowOf(52), Math.round(takerAt) + 8, 212);
    stand(taker, takerAt + 34, 217 - bob);

    // Power bar down the left, and the shrinking dive timer while defending.
    const gauge = (x: number, level: number, colour: string, tip: string) => {
      plate(x, 74, 14, 100);
      const h = Math.round(96 * level);
      fill(ctx, x + 2, 172 - h, 10, h, colour);
      if (h > 3) fill(ctx, x + 2, 172 - h, 10, 3, tip);
      for (let i = 1; i < 4; i++) fill(ctx, x + 2, 76 + i * 24, 3, 1, PALETTE.white);
    };
    if (s.turn === 0 || s.charge > 0) gauge(8, clamp(s.charge, 0, 1), PALETTE.menuBar, PALETTE.gold);
    if (s.turn === 1 && s.phase === 'aim') {
      gauge(298, clamp(s.timer / DIVE_WINDOW, 0, 1), PALETTE.airArmed, PALETTE.white);
    }

    // The scoreboard over the stand: flags, codes, the count, and the word.
    const word = s.suddenDeath ? text.suddenDeath : text.shootout;
    const w = 164;
    const x = (FB_W - w) / 2;
    plate(x, 3, w, 36, PALETTE.gold);
    drawTextCentred(ctx, word, FB_W / 2, 7, { color: s.suddenDeath ? PALETTE.menuBarLight : PALETTE.gold });
    drawFlag(ctx, view.teams[0].code, x + 6, 18);
    drawText(ctx, view.teams[0].code, x + 35, 23, { color: PALETTE.white });
    drawFlag(ctx, view.teams[1].code, x + w - 30, 18);
    drawTextRight(ctx, view.teams[1].code, x + w - 35, 23, { color: PALETTE.white });
    const told = s.score.map((n, side) => n - (last?.result === 'scored' && !arrived && last.side === side ? 1 : 0));
    drawTextCentred(ctx, `${told[0]}-${told[1]}`, FB_W / 2, 20, { scale: 2, color: PALETTE.white });

    // Kick tallies along the bottom: a ball for one scored, a cross for one not.
    for (const side of SIDES) {
      const kicks = s.kicks.filter(k => k.side === side && (k !== last || arrived));
      const shown = kicks.slice(-Math.max(5, Math.min(7, kicks.length)));
      const slots = Math.max(5, shown.length);
      const tw = 24 + slots * 11;
      const tx = side === 0 ? 4 : FB_W - 4 - tw;
      plate(tx, 208, tw, 13, side === s.turn ? PALETTE.gold : PALETTE.steel);
      drawText(ctx, view.teams[side].code, tx + 3, 211, { color: PALETTE.white });
      for (let i = 0; i < slots; i++) {
        const px = tx + 24 + i * 11;
        const kick = shown[i];
        if (!kick) fill(ctx, px + 3, 213, 3, 3, PALETTE.steel);
        else if (kick.result === 'scored') {
          fill(ctx, px, 211, 8, 7, PALETTE.titleRuleGreen);
          fill(ctx, px + 2, 212, 4, 5, PALETTE.white);
        } else {
          for (let d = 0; d < 7; d++) {
            fill(ctx, px + d, 211 + d, 2, 1, PALETTE.flag);
            fill(ctx, px + 6 - d, 211 + d, 2, 1, PALETTE.flag);
          }
        }
      }
    }
  }

  /** The shootout's goal; `hit` is a ball in the netting and for how long. */
  function drawBigNet(c: CanvasRenderingContext2D, hit: { zone: number; t: number } | null): void {
    const { x, y, w, h } = MOUTH;
    const at = hit ? x + ((hit.zone + 0.5) * w) / SHOOTOUT_ZONES : 0;
    const give = hit ? 5 + 5 * Math.exp(-hit.t * 5) * Math.cos(hit.t * 24) : 0;
    const pull = (px: number, py: number) => {
      const d = Math.hypot(px - at, py - (y + 30));
      return hit && d < 34 ? (1 - d / 34) * give : 0;
    };
    c.fillStyle = PALETTE.white;
    for (let gy = 6; gy < h; gy += 6) {
      for (let px = 0; px < w; px += 2) {
        c.fillRect(x + px, Math.round(y + gy - pull(x + px, y + gy)), 2, 1);
      }
    }
    c.fillStyle = PALETTE.goalFrame;
    for (let gx = 6; gx < w; gx += 6) {
      for (let py = 0; py < h; py += 3) {
        const p = pull(x + gx, y + py);
        c.fillRect(Math.round(x + gx + (x + gx < at ? -p : p) * 0.6), y + py, 1, 3);
      }
    }
    for (const [px, py, pw, ph] of [
      [x - 5, y - 5, w + 10, 5],
      [x - 5, y - 5, 5, h + 6],
      [x + w, y - 5, 5, h + 6]
    ]) {
      fill(c, px - 1, py - 1, pw + 2, ph + 2, PALETTE.black);
      fill(c, px, py, pw, ph, PALETTE.white);
    }
    fill(c, x - 5, y - 5, w + 10, 5, PALETTE.white);
    fill(c, x, y - 1, w, 1, PALETTE.netShade);
    fill(c, x - 1, y, 1, h, PALETTE.netShade);
    fill(c, x + w + 4, y - 4, 1, h + 4, PALETTE.netShade);
  }

  /* --- results ------------------------------------------------------ */

  function drawFullTime(view: FullTimeView): void {
    frameSize(FB_W, FB_H);
    const m = view.match;
    drawMeadow(view.clock);
    headline(text.fullTime);
    card(14, 34, 292, 53, 32, PALETTE.boardBlue);
    for (const side of SIDES) {
      const team = m.teams[side];
      const fx = side === 0 ? 24 : 260;
      drawFlag(ctx, team.code, fx, 38, 36, 24);
      drawTextCentred(ctx, team.name, side === 0 ? 97 : 223, 47, { color: PALETTE.white });
      const list = scorerList(m, side);
      const left = side === 0 ? 24 : 170;
      // The row holds three; any more are counted, so the minutes never fall short of the score.
      const more = m.score[side] - list.length;
      if (more > 0) drawText(ctx, `+${more}`, left + list.length * 36, 73, { color: PALETTE.panelInk });
      for (let i = 0; i < list.length; i++) {
        const g = list[i];
        // A goal is a minute under its country's heading, nothing more. The
        // roster is real national sides with no real squads behind them, so an
        // invented surname under a real flag would read worse than no name at
        // all, and the squad index this drew before that ("NO 6") was never a
        // scorer in the first place. The side's own code is deliberately not
        // repeated per row either: the column is already headed by its name,
        // so `ITA` under `ITALY` would be the one token on the screen carrying
        // no information.
        const x = left + i * 36;
        const y = 73;
        ctx.drawImage(sprites.ball(0, i % BALL_SPINS), x, y - 1);
        drawText(ctx, `${Math.round(g.minute)}'`, x + 10, y, { color: PALETTE.panelInk });
      }
    }
    fill(ctx, 160, 68, 1, 17, PALETTE.panelAlt);
    // Ten letters of country either side leave 66 px between them.
    const result = `${m.score[0]}-${m.score[1]}`;
    const big = textWidth(result, 3) <= 62;
    drawTextCentred(ctx, result, FB_W / 2, big ? 40 : 43, {
      scale: big ? 3 : 2,
      color: PALETTE.white,
      outline: PALETTE.boardNavy
    });
    // The winners up close, two either side; a draw just stands on the grass.
    const lead = Math.sign(m.score[0] - m.score[1]);
    if (lead !== 0) {
      const side: Side = lead > 0 ? 0 : 1;
      const team = m.teams[side];
      const kit = m.kits[side];
      [46, 216, 12, 260].forEach((x, i) => {
        const mate = picture(`won${team.code}${kit.primary}${i}`, () => winner(outfitFor(team, kit, i), false, i));
        const hop = calm ? 0 : Math.max(0, Math.round(Math.sin(view.clock * 7 + i * 1.6) * 5));
        const y = i < 2 ? 116 : 126;
        ctx.drawImage(shadowOf(52), x + 4, y + 82);
        stand(mate, x + 30, y + 88 - hop);
      });
    } else {
      for (const side of SIDES) {
        const sheet = outfield(m.teams[side], m.kits[side]);
        for (let i = 1; i < 6; i++) {
          const x = side === 0 ? 12 + (i - 1) * 21 : FB_W - 12 - (i - 1) * 21;
          put(sheet, lookFor(m.teams[side].code, i), i + 1, { do: 'stand', at: i % 2, facing: side === 0 ? 7 : 9 }, x, 216 - (i % 2) * 12);
        }
      }
    }
    if (view.outcome) {
      const w = textWidth(view.outcome, 3) + 22;
      plate((FB_W - w) / 2, 150, w, 32, PALETTE.gold);
      bannerWord(view.outcome, FB_W / 2, 155);
    }
    totals(view.runScore, view.best, 192);
  }

  /** Paper falling past the front of the picture. */
  function confetti(clock: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const speed = 22 + hash01(i, 101) * 30;
      const y = (hash01(i, 103) * FB_H + clock * speed) % (FB_H + 8);
      const x = hash01(i, 107) * FB_W + Math.sin(clock * 2 + i) * 5;
      const flat = Math.floor(clock * 6 + i) % 2 === 0;
      fill(ctx, x, y - 6, flat ? 3 : 1, flat ? 1 : 3, CROWD_COLOURS[i % CROWD_COLOURS.length]);
    }
  }

  function drawChampion(view: ChampionView): void {
    frameSize(FB_W, FB_H);
    const clock = drift(view.clock);
    const { team } = view;
    const cx = FB_W / 2;
    standFor(112, [team, team]).draw(ctx, 0, 0, clock, calm ? 0 : 0.7);
    ctx.drawImage(picture('podium', () => bake(FB_W, 112, c => turfAway(c, 0, 112))), 0, 112);
    fill(ctx, 0, 111, FB_W, 2, PALETTE.white);
    for (const [x, y] of [
      [14, 20],
      [62, 44],
      [230, 40],
      [282, 16]
    ]) {
      flyFlag(ctx, team.code, x, y, clock * 1.4, 34);
    }
    // The squad behind, the one with his arms out behind the others or he covers their faces, and the captain in front with the cup over his head.
    const beat = (i: number) => (calm ? 0 : Math.max(0, Math.round(Math.sin(clock * 7 + i * 1.6) * 5)));
    [
      [62, 2],
      [16, 1],
      [246, 3],
      [198, 0]
    ].forEach(([x, look], i) => {
      const mate = picture(`mate${team.code}${look}`, () => winner(outfitFor(team, team, look), false, look));
      ctx.drawImage(shadowOf(52), x + 4, 135);
      stand(mate, x + 30, 141 - beat(i));
    });
    const captain = picture(`captain${team.code}`, () => winner(outfitFor(team, team, 1), true));
    const lift = beat(6);
    ctx.drawImage(shadowOf(52), cx - 26, 139);
    stand(captain, cx, 145 - lift);
    ctx.drawImage(picture(`cup${team.code}`, () => cup(team.primary)), cx - CUP_SIZE.w / 2, 145 - lift - captainReach() - CUP_SIZE.h + 4);
    confetti(clock, 90);

    bannerWord(text.champions, cx, 146);
    const w = textWidth(team.name, 2) + 40;
    drawFlag(ctx, team.code, Math.round(cx - w / 2), 176);
    drawText(ctx, team.name, Math.round(cx - w / 2) + 34, 177, {
      scale: 2,
      color: PALETTE.white,
      outline: PALETTE.black
    });
    totals(view.runScore, view.best, 197);
  }

  function drawGameOver(view: GameOverView): void {
    frameSize(FB_W, FB_H);
    drawTables({ run: view.run, clock: view.clock, heading: text.gameOver });
    squadRow(view.run.playerCode, 'sad', view.clock);
    totals(view.runScore, view.best, 186);
  }

  function drawPause(): void {
    const { width: w0, height: h0 } = canvas;
    // A 50 % checker of black is the era's dim: no alpha anywhere in the
    // pixel layer, so the screen behind still reads through it.
    ctx.drawImage(
      picture(`dim${w0}x${h0}`, () => bake(w0, h0, c => dither50(c, 0, 0, w0, h0, PALETTE.black))),
      0,
      0
    );
    const w = textWidth(text.paused, 3) + 24;
    const y = Math.round((h0 - 36) / 2);
    plate((w0 - w) / 2, y, w, 36, PALETTE.gold);
    bannerWord(text.paused, w0 / 2, y + 7);
  }

  /** Where the framebuffer goes on a canvas of this size, and how much larger. */
  function placed(destW: number, destH: number): { x: number; y: number; scale: number } {
    const scale = integerScale(destW, destH, 1, canvas.width, canvas.height);
    return {
      x: Math.floor((destW - canvas.width * scale) / 2),
      y: Math.floor((destH - canvas.height * scale) / 2),
      scale
    };
  }

  function blit(dest: CanvasRenderingContext2D, destW: number, destH: number): void {
    const { x, y, scale } = placed(destW, destH);
    const w = canvas.width * scale;
    const h = canvas.height * scale;
    dest.imageSmoothingEnabled = false;
    // A menu does not fill a tall canvas, and the match before it did.
    if (w < destW || h < destH) {
      dest.fillStyle = PALETTE.black;
      dest.fillRect(0, 0, destW, destH);
    }
    dest.drawImage(canvas, x, y, w, h);
  }

  return {
    canvas,
    ctx,
    camera,
    view: shown,
    setTall,
    resetCamera(m) {
      carried = { x: 0, y: 0 };
      follow.x = Math.round(clamp(m.ball.x - shown.w / 2, CAMERA_MIN_X, cameraMax(shown).x));
      follow.y = Math.round(clamp(m.ball.y - shown.h / 2, CAMERA_MIN_Y, cameraMax(shown).y));
      placeCamera();
    },
    drawMatch,
    drawTitle,
    drawTeamSelect,
    drawTables,
    drawBracket,
    drawShootout,
    drawFullTime,
    drawChampion,
    drawGameOver,
    drawEffects,
    drawPause,
    blit,
    at(destW, destH, x, y) {
      const { x: left, y: top, scale } = placed(destW, destH);
      return { x: (x - left) / scale, y: (y - top) / scale };
    }
  };
}
