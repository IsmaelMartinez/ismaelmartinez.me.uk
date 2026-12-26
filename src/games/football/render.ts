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
 * from `pitch.ts`'s pure `cameraFor` — `game.ts` only passes `dt`.
 *
 * Import-safe in node: nothing touches `document` until `createRenderer()`.
 */
import { blink, hash01 } from '../engine/canvas';
import { clamp } from '../engine/math';
import {
  BOX_DEPTH,
  BOX_HALF,
  CAMERA_MAX_X,
  CAMERA_MAX_Y,
  CAMERA_MIN_X,
  CAMERA_MIN_Y,
  CENTRE_X,
  CENTRE_Y,
  GOAL_LEFT,
  GOAL_RIGHT,
  PITCH_L,
  PITCH_W,
  TEAM_SIZE,
  VIEW_H,
  VIEW_W,
  attackDir,
  attackGoalY,
  cameraFor,
  type Camera,
  type Side
} from './pitch';
import { drawText, drawTextCentred, drawTextRight, textWidth } from './font';
import {
  BALL_SPINS,
  CROWD_COLOURS,
  MARKER_SIZE,
  PALETTE,
  PLAYER_H,
  PLAYER_RISE,
  PLAYER_W,
  TRIANGLE_W,
  bake,
  bakeBall,
  createSpriteSheet,
  facingIndex,
  lookFor,
  luma,
  mirror,
  runPose,
  shade,
  type ACue,
  type KitSheet,
  type Pose,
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
import { cup, keeperReady, keeperStretch, takerBack, volley, winner, WINNER_FOOT, type Outfit } from './figures';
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
import { SHOOT_RANGE, canAirStrike, scorerList } from './match';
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
export function integerScale(availW: number, availH: number, dpr: number): number {
  const wide = Math.floor((availW * dpr) / FB_W);
  const tall = Math.floor((availH * dpr) / FB_H);
  return Math.max(1, Math.min(wide, tall));
}

/** Radar geometry, per 8.4. */
const RADAR = { x: 254, y: 70, w: 56, h: 104 };

/**
 * How far the drawn view leans out past where `cameraFor` stops, behind the
 * goals and past the touchlines, and over how much of the approach it eases
 * in. The simulation-side camera keeps its own margin; this is only where the
 * renderer points the picture, so that the stand, the boards and the net are
 * in shot when play reaches them.
 */
const LEAN_Y = 30;
const LEAN_X = 16;
const LEAN_EASE_Y = 70;
const LEAN_EASE_X = 50;

function lean(at: number, min: number, max: number, reach: number, ease: number): number {
  const low = clamp(1 - (at - min) / ease, 0, 1);
  const high = clamp(1 - (max - at) / ease, 0, 1);
  return Math.round((high * high - low * low) * reach);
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
  if (!owner || owner.side !== 0 || owner.idx !== m.controlled) return false;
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
  runScore: number;
  best: number;
  /** Overrides the banner word derived from the match phase. */
  banner?: string | null;
  /**
   * The stick's lateral deflection this frame. Only the corner markers read
   * it, to highlight the one a release would pick; the thresholds mirror
   * match.ts's `pickMarker` so the highlight cannot lie about the outcome.
   */
  aimX?: number;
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
  /** The 320 x 224 framebuffer; `blit` is the only thing that should read it. */
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  /** Camera top-left in world pixels; presentation state, stepped by drawMatch. */
  camera: Camera;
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

/** A cell of the team grid: a flag, the code over the shirt, the name under. */
const CELL_W = 68;
const CELL_H = 36;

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
  return { primary: kit.primary, trim: kit.trim, stripe: stripeFor(team, kit), ...look };
}

function keeperOutfit(kit: string): Outfit {
  return {
    primary: kit,
    trim: PALETTE.camera,
    skin: PALETTE.skinTan,
    hair: PALETTE.hairBlack,
    gloves: PALETTE.white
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
  for (let i = 0; i < 260; i++) {
    const at = hash01(i, 5) ** 0.7;
    fill(ctx, hash01(i, 7) * FB_W, y0 + at * (y1 - y0 - 2), 1, 1 + Math.round(at), hash01(i, 9) < 0.5 ? PALETTE.grassShade : PALETTE.speckleLight);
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
  /** What `cameraFor` steps; `camera` is this plus the lean over the edges. */
  const follow: Camera = { x: 0, y: 0 };
  const camera: Camera = { x: 0, y: 0 };
  /** Where each linesman has got to along his half. */
  const linesmen = [CENTRE_Y / 2, CENTRE_Y * 1.5];
  /** How far the ball has rolled, which is what turns it. */
  let rolled = 0;
  const lastBall = { x: 0, y: 0 };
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
      ground = createGround(teams, { wordmark: text.wordmark, goal: text.goal });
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

  function bigBall(d: number, spin: number): HTMLCanvasElement {
    return picture(`ball${d}/${spin}`, () => bakeBall(d, spin));
  }

  function outfield(team: Team, kit: Kit): KitSheet {
    return sprites.outfield({ primary: kit.primary, trim: kit.trim, stripe: stripeFor(team, kit) });
  }

  /** One small figure with its shadow, feet at (x, y). */
  function standing(sheet: KitSheet, look: number, pose: Pose, facing: number, x: number, y: number, hop = 0): void {
    ctx.drawImage(sprites.playerShadow, Math.round(x - 4), Math.round(y - 3));
    ctx.drawImage(sheet.figure(look, pose, facing), Math.round(x - PLAYER_W / 2), Math.round(y - PLAYER_H + 1 - hop));
  }

  /* --- match ---------------------------------------------------- */

  function bannerFor(m: MatchState): string | null {
    switch (m.phase) {
      case 'kickoff':
        return text.kickoff;
      case 'goal':
        return text.goal;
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

  /** What a player's body is doing, from what the match says about him. */
  function poseFor(p: PlayerState, idx: number, side: Side, scorer: Side | null): Pose {
    if (p.slide > 0) return 'slide';
    if (p.down > 0) return 'down';
    if (scorer !== null && idx > 0) return scorer === side ? 'cheer' : 'sad';
    if (p.strike > 0.12) return 'kick';
    if (p.speed <= 8) return 'stand';
    // Faster legs for a faster man; the offset keeps a side out of step.
    return runPose(Math.floor(animClock * (6 + p.speed / 14) + idx * 1.7));
  }

  function drawPlayer(p: PlayerState, side: Side, idx: number, m: MatchState, sheets: KitSheet[], scorer: Side | null): void {
    const sx = Math.round(p.x - camera.x);
    const sy = Math.round(p.y - camera.y);
    if (sx < -24 || sx > VIEW_W + 24 || sy < -20 || sy > VIEW_H + 20) return;
    const sheet = idx === 0 ? sprites.keeper(KEEPER_KITS[side]) : sheets[side];
    const look = lookFor(m.teams[side].code, idx);

    const dive = idx === 0 ? m.keepers[side].dive : null;
    if (dive && dive.elapsed > 0) {
      // A committed keeper is drawn mid-dive, toward the side he chose.
      const sprite = sheet.figure(look, 'dive', dive.targetX >= dive.fromX ? 2 : 6);
      const hang = Math.round(Math.sin(clamp(dive.elapsed / 0.5, 0, 1) * Math.PI) * 4);
      ctx.drawImage(sprites.lyingShadow, sx - 8, sy + 3);
      ctx.drawImage(sprite, sx - 11, sy - 6 - hang);
      return;
    }
    const pose = poseFor(p, idx, side, scorer);
    if (pose === 'slide') {
      const right = p.fx >= 0;
      ctx.drawImage(sprites.lyingShadow, sx - 9, sy + 2);
      // Turf thrown up behind the heels.
      for (let i = 0; i < 7; i++) {
        const back = (right ? -1 : 1) * (9 + hash01(i, 83) * 12);
        const up = Math.floor(hash01(i + Math.floor(drift(animClock) * 20), 89) * 7);
        fill(ctx, sx + back, sy + 5 - up, 2, 1, i % 2 === 0 ? PALETTE.grassMud : PALETTE.speckleLight);
      }
      ctx.drawImage(sheet.figure(look, 'slide', right ? 2 : 6), sx - 11, sy - 7);
      return;
    }
    const hop =
      pose === 'cheer' && !calm ? Math.max(0, Math.round(Math.sin(animClock * 11 + idx * 1.3) * 5)) : 0;
    ctx.drawImage(sprites.playerShadow, sx - 4, sy + PLAYER_H - PLAYER_RISE - 5);
    ctx.drawImage(sheet.figure(look, pose, facingIndex(p.fx, p.fy)), sx - PLAYER_W / 2, sy - PLAYER_RISE - hop);
  }

  /** A linesman keeping up with play, flag in hand, outside the touchline. */
  function drawLinesman(i: 0 | 1, m: MatchState, dt: number): void {
    const half = CENTRE_Y;
    const want = clamp(m.ball.y, i * half + 10, (i + 1) * half - 10);
    const step = clamp(want - linesmen[i], -70 * dt, 70 * dt);
    linesmen[i] += step;
    const sx = Math.round((i === 0 ? -5 : PITCH_W + 5) - camera.x);
    const sy = Math.round(linesmen[i] - camera.y);
    if (sx < -12 || sx > VIEW_W + 12 || sy < -14 || sy > VIEW_H + 14) return;
    const sheet = sprites.outfield({ primary: PALETTE.camera, trim: PALETTE.black });
    const moving = Math.abs(step) > 0.2;
    const pose = moving ? runPose(Math.floor(animClock * 9)) : 'stand';
    const facing = moving ? (step > 0 ? 4 : 0) : i === 0 ? 2 : 6;
    ctx.drawImage(sheet.figure(i, pose, facing), sx - PLAYER_W / 2, sy - PLAYER_RISE);
    const fx = i === 0 ? sx + 5 : sx - 6;
    fill(ctx, fx, sy - 5, 1, 8, PALETTE.white);
    fill(ctx, i === 0 ? fx + 1 : fx - 5, sy - 5, 5, 2, PALETTE.gold);
    fill(ctx, i === 0 ? fx + 1 : fx - 5, sy - 3, 5, 2, PALETTE.boardRed);
  }

  /** Whether the ball is lying in a goal, and which. */
  function netted(m: MatchState): 'top' | 'foot' | null {
    if (m.phase !== 'goal') return null;
    return m.ball.y < CENTRE_Y ? 'top' : 'foot';
  }

  function drawBall(m: MatchState): void {
    const { ball } = m;
    let x = ball.x;
    let y = ball.y;
    let z = ball.z;
    const net = netted(m);
    if (net) {
      // The rules stop the ball the moment it is over the line. The picture
      // lets it run on into the netting, which is what a goal looks like.
      const t = clamp(goalClock / NET_TIME, 0, 1);
      const rest = net === 'top' ? -NET_DEPTH : PITCH_L + NET_DEPTH;
      y += (rest - y) * t;
      x = clamp(x, GOAL_LEFT + 6, GOAL_RIGHT - 6);
      z *= 1 - t;
    } else if (m.owner) {
      // At a man's feet, not at his waist, when he is running across the pitch.
      const p = m.players[m.owner.side][m.owner.idx];
      y += Math.round(Math.abs(p.fx) * 4);
    }
    const spin = Math.floor(rolled / 5) % BALL_SPINS;
    const sprite = sprites.ball(z, spin);
    const sx = Math.round(x - camera.x);
    const sy = Math.round(y - camera.y);
    // The higher it is, the further its shadow falls from it.
    ctx.drawImage(sprites.ballShadow, sx - 3 + Math.round(z * 0.25), sy + 1 + Math.round(z * 0.45));
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 190 && !m.owner && !net) {
      for (let i = 1; i <= 4; i++) {
        const back = (i * 5) / speed;
        const size = Math.max(1, 5 - i);
        fill(ctx, sx - ball.vx * back - size / 2, sy - ball.vy * back - size / 2, size, size, i < 3 ? PALETTE.white : PALETTE.chalk);
      }
    }
    ctx.drawImage(sprite, sx - Math.floor(sprite.width / 2), sy - Math.floor(sprite.height / 2));
  }

  function drawTriangle(m: MatchState, cue: ACue): void {
    if (m.switchFlash > 0 && Math.floor(m.switchFlash * 4) % 2 === 1) return;
    const p = m.players[0][m.controlled];
    if (!p) return;
    const sx = Math.round(p.x - camera.x) - Math.floor(TRIANGLE_W / 2);
    const sy = Math.round(p.y - camera.y) + PLAYER_H - PLAYER_RISE + 1;
    ctx.drawImage(sprites.triangle(cue), sx, sy);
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
        const rx = RADAR.x - HUD_X;
        frame(c, rx - 3, RADAR.y - 3, RADAR.w + 6, RADAR.h + 6, 1, PALETTE.black);
        frame(c, rx - 2, RADAR.y - 2, RADAR.w + 4, RADAR.h + 4, 2, PALETTE.white);
        for (let i = 0; i < 8; i++) {
          fill(c, rx, RADAR.y + i * 13, RADAR.w, 13, i % 2 === 0 ? PALETTE.boardGreen : PALETTE.speckleDark);
        }
        const line = PALETTE.radarMarking;
        fill(c, rx, RADAR.y + RADAR.h / 2, RADAR.w, 1, line);
        frame(c, rx, RADAR.y, RADAR.w, RADAR.h, 1, line);
        const boxW = Math.round(((BOX_HALF * 2) / PITCH_W) * RADAR.w);
        const boxH = Math.round((BOX_DEPTH / PITCH_L) * RADAR.h);
        const boxX = rx + Math.round(((CENTRE_X - BOX_HALF) / PITCH_W) * RADAR.w);
        frame(c, boxX, RADAR.y, boxW, boxH, 1, line);
        frame(c, boxX, RADAR.y + RADAR.h - boxH, boxW, boxH, 1, line);
        const mid = rx + RADAR.w / 2;
        frame(c, mid - 6, RADAR.y + RADAR.h / 2 - 5, 13, 11, 1, line);
        for (const px of [mid - 6, mid + 6]) {
          for (const py of [-5, 5]) {
            fill(c, px, RADAR.y + RADAR.h / 2 + py, 1, 1, PALETTE.boardGreen);
          }
        }
      })
    );
  }

  function drawHud(m: MatchState, view: MatchView, cue: ACue): void {
    ctx.drawImage(hudPanel(), HUD_X, 0);
    const cx = HUD_X + HUD_W / 2 + 1;

    const minute = Math.min(90, Math.floor(m.clock));
    const second = Math.floor((m.clock - Math.floor(m.clock)) * 60);
    const clock = `${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
    drawTextCentred(ctx, clock, cx, 6, { color: PALETTE.gold });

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

    drawText(ctx, text.score, HUD_X + 9, 182, { color: PALETTE.hudLabel });
    drawTextRight(ctx, String(view.runScore), FB_W - 7, 191, { color: PALETTE.white });
    drawText(ctx, text.best, HUD_X + 9, 202, { color: PALETTE.hudLabel });
    drawTextRight(ctx, String(view.best), FB_W - 7, 211, { color: PALETTE.gold });
  }

  function radarX(x: number): number {
    return RADAR.x + Math.round((x / PITCH_W) * RADAR.w);
  }

  function radarY(y: number): number {
    return RADAR.y + Math.round((y / PITCH_L) * RADAR.h);
  }

  function drawRadar(m: MatchState): void {
    // The camera window first, so a player on its edge is never hidden by it.
    const vx = radarX(clamp(camera.x, 0, PITCH_W));
    const vy = radarY(clamp(camera.y, 0, PITCH_L));
    const vw = Math.round((VIEW_W / PITCH_W) * RADAR.w);
    const vh = Math.round((VIEW_H / PITCH_L) * RADAR.h);
    frame(ctx, Math.min(vx, RADAR.x + RADAR.w - vw), Math.min(vy, RADAR.y + RADAR.h - vh), vw, vh, 1, PALETTE.radarView);

    for (const side of SIDES) {
      const colour = side === 0 ? PALETTE.radarA : PALETTE.radarB;
      for (let idx = 0; idx < TEAM_SIZE; idx++) {
        const p = m.players[side][idx];
        fill(ctx, radarX(p.x) - 2, radarY(p.y) - 2, 4, 4, PALETTE.black);
        fill(ctx, radarX(p.x) - 1, radarY(p.y) - 1, 2, 2, colour);
      }
    }
    fill(ctx, radarX(m.ball.x) - 2, radarY(m.ball.y) - 2, 4, 4, PALETTE.white);
    fill(ctx, radarX(m.ball.x) - 1, radarY(m.ball.y) - 1, 2, 2, PALETTE.radarBall);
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
    ctx.rect(0, y + 4 * scale, FB_W, 3 * scale);
    ctx.clip();
    drawText(ctx, label, x, y, { scale, color: PALETTE.gold });
    ctx.restore();
  }

  function placeCamera(): void {
    camera.x = follow.x + lean(follow.x, CAMERA_MIN_X, CAMERA_MAX_X, LEAN_X, LEAN_EASE_X);
    camera.y = follow.y + lean(follow.y, CAMERA_MIN_Y, CAMERA_MAX_Y, LEAN_Y, LEAN_EASE_Y);
  }

  function drawMatch(m: MatchState, view: MatchView): void {
    animClock += view.dt;
    // pitch.ts owns the camera maths; the renderer only owns the state it
    // scrolls, already rounded to whole framebuffer pixels by cameraFor.
    const cam = cameraFor(follow, m.ball, view.dt);
    follow.x = cam.x;
    follow.y = cam.y;
    placeCamera();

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
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, VIEW_H);
    ctx.clip();
    home.draw(ctx, camera, mood);
    if (scorer !== null && net && !calm) drawFlashes(ctx, camera, net === 'top', animClock);

    // Corner landing markers, under everything else.
    const aimX = view.aimX ?? 0;
    const picked = aimX < -0.4 ? 0 : aimX > 0.4 ? 2 : 1;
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
        ? { x: m.ball.x, depth: 5 + (calm ? 0 : Math.round(4 * Math.exp(-push * 5) * Math.cos(push * 26))) }
        : null;
    if (net === 'top') drawBall(m);
    drawGoal(ctx, camera, true, net === 'top' ? bulge : null);

    drawLinesman(0, m, calm ? 0 : view.dt);
    drawLinesman(1, m, calm ? 0 : view.dt);

    // Painter's algorithm down the pitch, so a nearer player overlaps.
    const sheets = SIDES.map(side => outfield(m.teams[side], m.kits[side]));
    const order: Array<{ p: PlayerState; side: Side; idx: number }> = [];
    for (const side of SIDES) {
      for (let idx = 0; idx < TEAM_SIZE; idx++) {
        order.push({ p: m.players[side][idx], side, idx });
      }
    }
    order.sort((a, b) => a.p.y - b.p.y);
    for (const entry of order) drawPlayer(entry.p, entry.side, entry.idx, m, sheets, scorer);

    if (net !== 'top') drawBall(m);
    drawGoal(ctx, camera, false, net === 'foot' ? bulge : null);
    home.drawFlags(ctx, camera, mood);
    const cue = aCue(m);
    drawTriangle(m, cue);

    const banner = view.banner === undefined ? bannerFor(m) : view.banner;
    if (banner) bannerWord(banner, VIEW_W / 2, 92);
    if (view.attract) drawAttractPrompt();
    ctx.restore();

    drawHud(m, view, cue);
  }

  /**
   * The cabinet asking for a player, over its own demo. A strip rather than
   * bare text: a one-pixel font on mown grass is unreadable, and the panel is
   * the same opaque `hudPanel` the HUD column uses, so it reads as chrome.
   */
  function drawAttractPrompt(): void {
    const w = textWidth(text.attract) + 12;
    const x = Math.round((VIEW_W - w) / 2);
    const y = VIEW_H - 26;
    plate(x, y, w, 15);
    // 1.5 Hz, the arcade's own beacon cadence, between two colours as on the title.
    const color = calm || blink(animClock) ? PALETTE.hudText : PALETTE.gold;
    drawTextCentred(ctx, text.attract, VIEW_W / 2, y + 4, { color });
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
    ctx.beginPath();
    ctx.rect(0, 0, VIEW_W, VIEW_H);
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
          // The far stand, a long way off and out of focus.
          fill(c, 0, 158, FB_W, 16, PALETTE.steel);
          fill(c, 0, 156, FB_W, 2, PALETTE.white);
          for (let i = 0; i < 640; i++) {
            fill(c, (i % 160) * 2, 160 + Math.floor(i / 160) * 3, 2, 2, CROWD_COLOURS[Math.floor(hash01(i, 21) * CROWD_COLOURS.length)]);
          }
          turfAway(c, 173, FB_H);
          fill(c, 0, 178, FB_W, 1, PALETTE.chalk);
        })
      ),
      0,
      0
    );
    const drifted = drift(clock);
    for (const [x, y, w, speed] of [
      [30, 34, 60, 3],
      [190, 52, 44, 2],
      [280, 24, 70, 4]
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
    // A slashed zero is right for a clock and wrong for a name this size.
    const name = text.wordmark.replace(/0/g, 'O');
    const w = textWidth(name, scale);
    return picture('wordmark', () =>
      bake(w + 12, 7 * scale + 12, c => {
        for (let i = 6; i > 0; i--) {
          drawText(c, name, 2 + i, 2 + i, {
            scale,
            color: i > 4 ? PALETTE.black : PALETTE.boardNavy,
            outline: i > 4 ? PALETTE.black : PALETTE.boardNavy
          });
        }
        drawText(c, name, 2, 2, { scale, color: PALETTE.white, outline: PALETTE.white });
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
          drawText(c, name, 2, 2, { scale, color: colour });
          c.restore();
        }
      })
    );
  }

  function drawTitle(view: TitleView): void {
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

    // The goal at the far end, and the keeper on his way across it.
    drawFarGoal();
    const keeper = picture('titleKeeper', () => mirror(keeperStretch(keeperOutfit(KEEPER_KITS[0]))));
    const reach = Math.round(Math.sin(clock * 2.2) * 3);
    ctx.drawImage(shadowOf(52), 240, 176);
    ctx.drawImage(keeper, 218 - reach, 123 - Math.abs(reach));

    // The volley.
    const striker = picture('striker', () =>
      volley({
        primary: PALETTE.boardRed,
        trim: PALETTE.white,
        skin: PALETTE.skinTan,
        hair: PALETTE.hairBlack
      })
    );
    ctx.drawImage(shadowOf(64), 34, 210);
    ctx.drawImage(striker, 10, 107);
    // The ball leaves his boot, crosses the picture and is struck again.
    const flight = calm ? 0.35 : (view.clock * 0.55) % 1;
    const t = Math.min(1, flight * 1.5);
    const bx = 122 + t * 92;
    const by = 140 - Math.sin(t * 1.9) * 22;
    for (let i = 1; i < 9 && t < 1; i++) {
      const u = Math.max(0, t - i * 0.03);
      const size = Math.max(1, 11 - i);
      const colour = i < 3 ? PALETTE.goldLight : i < 6 ? PALETTE.gold : PALETTE.menuBarLight;
      if (u > 0) fill(ctx, 122 + u * 92 - size / 2, 140 - Math.sin(u * 1.9) * 22 - size / 2, size, size, colour);
    }
    if (t < 1) {
      const ball = bigBall(Math.round(19 - t * 7), Math.floor(clock * 14) % BALL_SPINS);
      ctx.drawImage(ball, Math.round(bx - ball.width / 2), Math.round(by - ball.height / 2));
    }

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
        const stripe = stripeFor(team, team);
        if (stripe) for (let i = 1; i < CELL_W - 1; i += 6) fill(c, i, 18, 3, 4, stripe);
        fill(c, 1, 1, CELL_W - 2, 1, shade(primary, 1));
        fill(c, 1, 22, CELL_W - 2, 1, trim);
        // Name on its own plate, so every country reads the same.
        fill(c, 1, 23, CELL_W - 2, CELL_H - 24, PALETTE.night);
        drawFlag(c, team.code, 5, 4);
        const pale = luma(primary) > 140;
        drawText(c, team.code, 31, 5, {
          scale: 2,
          color: pale ? PALETTE.night : PALETTE.white,
          shadow: pale ? undefined : { color: PALETTE.black, dx: 1, dy: 1 }
        });
        drawTextCentred(c, team.name, CELL_W / 2, 26, { color: PALETTE.white });
      })
    );
  }

  function drawTeamSelect(view: TeamSelectView): void {
    drawMeadow(view.clock);
    headline(text.selectTeam);

    // The thirteenth cell sits alone on a fourth row, so an unlocked cabinet
    // shows the secret side without reflowing the twelve above it.
    const roster = view.unlocked ? ALL_TEAMS : TEAMS;
    const cols = 4;
    const cellW = CELL_W;
    const cellH = CELL_H;
    const gapX = 8;
    const gapY = 6;
    const x0 = 13;
    const y0 = 36;
    for (let i = 0; i < roster.length; i++) {
      const cx = x0 + (i % cols) * (cellW + gapX);
      const cy = y0 + Math.floor(i / cols) * (cellH + gapY);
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
      const beat = calm ? 1 : Math.floor(view.clock * 7 + i * 1.7);
      standing(i === 0 ? sprites.keeper(KEEPER_KITS[0]) : sheet, look, runPose(beat), 3, x, 206 - (i % 2) * 8);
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
    const w = 184;
    const h = 104;
    const x = Math.round((FB_W - w) / 2);
    const y = 56;
    card(x, y, w, h, 16, PALETTE.boardBlue);
    frame(ctx, x - 1, y - 1, w + 2, h + 2, 1, PALETTE.black);
    drawTextCentred(ctx, team.name, x + w / 2, y + 4, { color: PALETTE.white });
    // His kit, twice the size, with the flag he plays under.
    fill(ctx, x + 6, y + 21, 40, 56, PALETTE.grassLight);
    fill(ctx, x + 6, y + 63, 40, 14, PALETTE.grass);
    frame(ctx, x + 6, y + 21, 40, 56, 1, PALETTE.black);
    drawFlag(ctx, team.code, x + 14, y + 25);
    ctx.drawImage(outfield(team, team).figure(lookFor(team.code, 6), 'stand', 4), x + 12, y + 42, PLAYER_W * 2, PLAYER_H * 2);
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
    confirmOption(text.yes, x + 44, barY, confirmYes);
    confirmOption(text.no, x + w - 62, barY, !confirmYes);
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
    const ball = bigBall(11, 0);
    ctx.drawImage(ball, x + w / 2 - 6, y + 6);
  }

  /** The player's side on the grass at the foot of a menu screen. */
  function squadRow(code: string, pose: Pose | null, clock: number): void {
    const team = teamByCode(code);
    const sheet = outfield(team, team);
    for (let i = 1; i < 7; i++) {
      const x = i < 4 ? 14 + (i - 1) * 27 : FB_W - 14 - (i - 4) * 27;
      const jump = pose === 'cheer' && !calm ? Math.max(0, Math.sin(clock * 9 + i * 1.4) * 5) : 0;
      const step = pose ?? (calm ? 'stand' : runPose(Math.floor(clock * 6 + i)));
      standing(sheet, lookFor(code, i), step, i < 4 ? 3 : 5, x, 210 - (i % 2) * 8, Math.round(jump));
    }
  }

  function drawTables(view: TablesView): void {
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
    tag(text.semiFinal, 160, 38);
    tag(text.final, 272, 112);
    const trophy = picture(`cup${run.playerCode}`, () => cup(teamByCode(run.playerCode).primary));
    ctx.drawImage(trophy, 252, 40 + (calm ? 0 : Math.round(Math.sin(view.clock * 3))));
    squadRow(run.playerCode, null, view.clock);
    drawNextTie(run, 184);
  }

  /* --- shootout ---------------------------------------------------- */

  const SPOT = { x: 160, y: 190 };
  const MOUTH = { x: 44, y: 52, w: 232, h: 66 };

  function drawShootout(s: ShootoutState, view: ShootoutView): void {
    const clock = drift(view.clock);
    const last = s.phase === 'result' ? s.kicks[s.kicks.length - 1] : null;
    /** Seconds since the kick being shown was struck. */
    const since = last ? clamp(1 - s.timer, 0, 1) : 0;
    const roused = last?.result === 'scored' ? 0.8 : 0.12;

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
    if (last && last.result === 'scored' && since > 0.2) drawBigNet(ctx, { zone: last.zone, t: calm ? 9 : since - 0.2 }); // 9 s on, the net has settled round the ball
    else ctx.drawImage(picture('net', () => bake(FB_W, 130, c => drawBigNet(c, null))), 0, 0);

    // Five zone markers across the mouth, each on a dark plate: a mint
    // diamond straight onto a white net is invisible.
    const zoneW = MOUTH.w / SHOOTOUT_ZONES;
    const zoneX = (z: number) => MOUTH.x + z * zoneW + zoneW / 2;
    if (!last) {
      for (let z = 0; z < SHOOTOUT_ZONES; z++) {
        const zx = Math.round(zoneX(z) - MARKER_SIZE / 2);
        const zy = MOUTH.y + 10;
        const picked = z === s.selected;
        fill(ctx, zx - 3, zy - 3, MARKER_SIZE + 6, MARKER_SIZE + 6, PALETTE.black);
        fill(ctx, zx - 2, zy - 2, MARKER_SIZE + 4, MARKER_SIZE + 4, picked ? PALETTE.menuSelected : PALETTE.scoreOutline);
        ctx.drawImage(sprites.marker(picked), zx, zy);
      }
    }

    // The keeper on his line. He goes when the ball does.
    const keeperSide: Side = s.turn === 0 ? 1 : 0;
    const wear = keeperOutfit(KEEPER_KITS[keeperSide]);
    const floor = MOUTH.y + MOUTH.h + 4;
    if (last && last.keeperZone !== 2) {
      const right = last.keeperZone > 2;
      const sprite = picture(`stretch${keeperSide}${right}`, () => {
        const drawn = keeperStretch(wear);
        return right ? drawn : mirror(drawn);
      });
      const t = clamp(since / 0.25, 0, 1);
      const kx = FB_W / 2 + (zoneX(last.keeperZone) - FB_W / 2) * t * 0.82;
      const drop = clamp((since - 0.35) / 0.25, 0, 1);
      ctx.drawImage(shadowOf(52), Math.round(kx - 26), floor - 6);
      ctx.drawImage(sprite, Math.round(kx - sprite.width / 2), Math.round(floor - 65 + drop * 18));
    } else {
      const sprite = picture(`ready${keeperSide}`, () => keeperReady(wear));
      const sway = last ? 0 : Math.round(Math.sin(clock * 5) * 3);
      ctx.drawImage(shadowOf(52), FB_W / 2 - 26 + sway, floor - 6);
      ctx.drawImage(sprite, FB_W / 2 - 30 + sway, floor - 59);
    }

    // The ball on the spot, then on its way.
    let bx = SPOT.x;
    let by = SPOT.y;
    let size = 15;
    if (last) {
      const t = clamp(since / 0.22, 0, 1);
      const toX = last.result === 'missed' ? (last.zone < 2 ? 26 : 294) : last.result === 'saved' ? zoneX(last.keeperZone) : zoneX(last.zone);
      const toY = last.result === 'missed' ? 34 : MOUTH.y + (last.zone === 2 ? 22 : 30);
      const fall = last.result === 'scored' ? clamp((since - 0.3) / 0.35, 0, 1) * 26 : last.result === 'saved' ? clamp((since - 0.22) / 0.3, 0, 1) * 30 : 0;
      bx += (toX - bx) * t;
      by += (toY - by) * t + fall;
      size = Math.round(15 - t * 6);
    }
    const taker = picture(`taker${view.teams[s.turn].code}${view.kits[s.turn].primary}${last ? 1 : 0}`, () =>
      takerBack(outfitFor(view.teams[s.turn], view.kits[s.turn], s.turn), last !== null)
    );
    if (!last) ctx.drawImage(shadowOf(26), SPOT.x - 11, SPOT.y + 3);
    const ball = bigBall(size, Math.floor(since * 24) % BALL_SPINS);
    ctx.drawImage(ball, Math.round(bx - ball.width / 2), Math.round(by - ball.height / 2));
    ctx.drawImage(shadowOf(52), 104, 213);
    ctx.drawImage(taker, last ? 100 : 86, 134);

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
    drawTextCentred(ctx, `${s.score[0]}-${s.score[1]}`, FB_W / 2, 20, { scale: 2, color: PALETTE.white });

    // Kick tallies along the bottom: a ball for one scored, a cross for one not.
    for (const side of SIDES) {
      const kicks = s.kicks.filter(k => k.side === side);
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
      [46, 214, 6, 256].forEach((x, i) => {
        const mate = picture(`won${team.code}${kit.primary}${i}`, () => winner(outfitFor(team, kit, i), false, i));
        const hop = calm ? 0 : Math.max(0, Math.round(Math.sin(view.clock * 7 + i * 1.6) * 5));
        const y = i < 2 ? 112 : 126;
        ctx.drawImage(shadowOf(52), x + 4, y + 82);
        ctx.drawImage(mate, x - 10, y + 85 - WINNER_FOOT - hop);
      });
    } else {
      for (const side of SIDES) {
        const sheet = outfield(m.teams[side], m.kits[side]);
        for (let i = 1; i < 6; i++) {
          const x = side === 0 ? 12 + (i - 1) * 21 : FB_W - 12 - (i - 1) * 21;
          standing(sheet, lookFor(m.teams[side].code, i), 'stand', 4, x, 212 - (i % 2) * 12);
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
    // The squad behind, the captain in front with the cup over his head.
    const beat = (i: number) => (calm ? 0 : Math.max(0, Math.round(Math.sin(clock * 7 + i * 1.6) * 5)));
    [
      [18, 1],
      [242, 3],
      [62, 2],
      [198, 0]
    ].forEach(([x, look], i) => {
      const mate = picture(`mate${team.code}${look}`, () => winner(outfitFor(team, team, look), false, look));
      ctx.drawImage(shadowOf(52), x + 4, 135);
      ctx.drawImage(mate, x - 10, 139 - WINNER_FOOT - beat(i));
    });
    const captain = picture(`captain${team.code}`, () => winner(outfitFor(team, team, 1), true));
    const lift = beat(6);
    ctx.drawImage(shadowOf(52), cx - 26, 141);
    ctx.drawImage(picture(`cup${team.code}`, () => cup(team.primary)), cx - 20, 11 - lift);
    ctx.drawImage(captain, cx - 40, 144 - WINNER_FOOT - lift);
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
    drawTables({ run: view.run, clock: view.clock, heading: text.gameOver });
    squadRow(view.run.playerCode, 'sad', view.clock);
    totals(view.runScore, view.best, 186);
  }

  function drawPause(): void {
    // A 50 % checker of black is the era's dim: no alpha anywhere in the
    // pixel layer, so the screen behind still reads through it.
    ctx.drawImage(
      picture('dim', () => bake(FB_W, FB_H, c => dither50(c, 0, 0, FB_W, FB_H, PALETTE.black))),
      0,
      0
    );
    const w = textWidth(text.paused, 3) + 24;
    plate((FB_W - w) / 2, 94, w, 36, PALETTE.gold);
    bannerWord(text.paused, FB_W / 2, 101);
  }

  function blit(dest: CanvasRenderingContext2D, destW: number, destH: number): void {
    const scale = Math.max(1, Math.floor(Math.min(destW / FB_W, destH / FB_H)));
    const w = FB_W * scale;
    const h = FB_H * scale;
    dest.imageSmoothingEnabled = false;
    dest.drawImage(canvas, Math.floor((destW - w) / 2), Math.floor((destH - h) / 2), w, h);
  }

  return {
    canvas,
    ctx,
    camera,
    resetCamera(m) {
      follow.x = Math.round(clamp(m.ball.x - VIEW_W / 2, CAMERA_MIN_X, CAMERA_MAX_X));
      follow.y = Math.round(clamp(m.ball.y - VIEW_H / 2, CAMERA_MIN_Y, CAMERA_MAX_Y));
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
    blit
  };
}
