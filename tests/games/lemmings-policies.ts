/**
 * Critter Rescue played without a screen: the harness that runs a level as the
 * game loop does, and a solution for every level, written as the taps a player
 * makes. `lemmings.test.ts` proves the campaign with them, and works out from
 * them how much each level asks, which is what the order of the levels goes by.
 */
import { TerrainBitmap } from '../../src/games/lemmings/bitmap';
import {
  createCritter,
  assignSkill,
  stepCritter,
  isActive,
  BUILD_TOP_UP,
  CRITTER_H,
  type Critter,
  type CritterWorld,
  type Skill
} from '../../src/games/lemmings/critter';
import { buildLevel, atExit, levelHatches, levelStock, type LevelDef } from '../../src/games/lemmings/levels';
import { createStallWatch, levelEnding, type LevelEnding } from '../../src/games/lemmings/stall';

/**
 * Headless playthrough harness: runs a level exactly as the game loop does —
 * spawning on an interval (alternating hatches when a level has two), stepping
 * every critter each tick, counting bomber fuses down and detonating them,
 * banking exits, and resolving the level on the game's own end conditions
 * (everyone out and only blockers left; or an authored `timeLimit` running out)
 * — while a `strategy` callback assigns skills from the level's stock, the same
 * decisions a player makes with taps. This is the automated stand-in for the
 * manual "guide the crowd home with each skill" verification, so a timed level's
 * test proves it is winnable on the clock.
 *
 * The ending itself is not re-implemented here: `levelEnding` (stall.ts) is the
 * one composition, and game.ts calls the same function on the same facts. That
 * is deliberate — the previous harness spelled the conditions out a second time
 * and could therefore certify a level the shipped game would cut off, which is
 * how twenty-five green playthroughs coexisted with a level that hung in the
 * browser. There is now nothing production applies that the harness does not.
 *
 * `nukeWhenStuck` models the player the game now talks to. Nothing ends a level
 * on a standstill any more; the game raises a hint naming the Nuke button and
 * waits. A player who takes that hint is what the harness plays by default, so a
 * level that has run out of ways home still terminates here — through the same
 * concede-and-clear-the-field path the browser runs, not through a rule the test
 * invented. Turn it off to ask the other question: what a level does when nobody
 * touches it, which is the diagnosis the sentinel below records.
 *
 * `maxTicks` is the harness's own runaway guard, independent of anything under
 * test: a run that reaches it is a level nothing ever answered for, reported as
 * `endedAt === null`.
 */
export interface SimApi {
  critters: Critter[];
  bmp: TerrainBitmap;
  assign(c: Critter, skill: Skill): boolean;
  /** The player's escape hatch, exactly as the 💥 button drives it. */
  nuke(): void;
}

export interface PlayOutcome {
  saved: number;
  /** Tick the quota was home on, or null if it never was. */
  quotaAt: number | null;
  /** What was spent, skill by skill. */
  used: Record<Skill, number>;
  /** Critters the level killed — deliberate detonations excluded, as in game.ts. */
  lost: number;
  /**
   * One line per loss: which critter, on what tick, where, and what it was
   * doing. Only ever read by the assertion message, and worth the field —
   * "lost 1 critter(s)" on a sweep of the whole campaign is not enough to find the
   * one that fell, and this is how Across the Gorge's faller was traced to the tip of
   * an unfinished span rather than to the near lip.
   */
  lostAt?: string[];
  /** Tick the level resolved on, or null if it never did inside `maxTicks`. */
  endedAt: number | null;
  /**
   * The tick the level is *billed* for, which is what the end-of-level bonuses
   * are scored on (game.ts scores `finishLevel` on the same number): the ticks
   * that really elapsed, except on a run the player conceded, where the tick
   * they conceded on stands in so the standstill the hint asks them to sit
   * through does not eat the speed bonus.
   */
  ticks: number;
  /** `levelEnding`'s verdict, or null when nothing ended the level. */
  endedBy: LevelEnding | null;
  /** Whether the run reached its ending by the player conceding. */
  nuked: boolean;
}

/** game.ts's NUKE_INTERVAL: ticks between successive detonations in the chain. */
const NUKE_INTERVAL = 4;

/** Ticks between two critters with the release slider where the page leaves it: `(11 - 1) * 8`. */
export const DEFAULT_INTERVAL = 80;

export function playLevel(
  level: LevelDef,
  strategy: (api: SimApi) => void,
  { interval = DEFAULT_INTERVAL, maxTicks = 12000, nukeWhenStuck = true } = {}
): PlayOutcome {
  const bmp = buildLevel(level);
  // The same hand the browser deals, bomber reserve included — and, since the
  // reserve is only a real move if it goes off, the fuses below are counted down
  // and detonated here too.
  const stock = levelStock(level);
  const used = { blocker: 0, digger: 0, basher: 0, builder: 0, floater: 0, bomber: 0 };
  let critters: Critter[] = [];
  let saved = 0;
  let quotaAt: number | null = null;
  let lost = 0;
  const lostAt: string[] = [];
  const deliberate = new Set<number>();
  let spawned = 0;
  let spawnTimer = 0;
  let id = 1;
  let nuking = false;
  let nukeTimer = 0;
  let concededAt: number | null = null;
  const world: CritterWorld = {
    width: bmp.width,
    height: bmp.height,
    solid: (x, y) => bmp.solid(x, y),
    erodible: (x, y) => bmp.erodible(x, y),
    eraseRect: (x, y, w, h) => bmp.eraseRect(x, y, w, h),
    buildRow: (x, y, w) => bmp.buildRow(x, y, w),
    // Mirrors the game world's blocker footprint exactly (feet up, not below).
    blockerAt: (x, y) =>
      critters.some(
        c => c.state === 'blocker' && Math.abs(x - c.x) <= 2 && y <= c.y && y >= c.y - (CRITTER_H - 1)
      )
  };
  const assign = (c: Critter, skill: Skill) => {
    if (stock[skill] <= 0) return false;
    if (assignSkill(c, skill)) {
      stock[skill]--;
      used[skill]++;
      return true;
    }
    return false;
  };
  /** game.ts's `detonate`: a real crater, and the critter is gone. */
  const detonate = (c: Critter) => {
    deliberate.add(c.id);
    c.alive = false;
    c.state = 'splatted';
    bmp.eraseCircle(c.x, Math.round(c.y - CRITTER_H / 2), 8);
  };

  const hatches = levelHatches(level);
  const stall = createStallWatch();
  const stockLeft = () => Object.values(stock).reduce((n, v) => n + v, 0);
  // The last tick the field moved, which is what a *conceded* level is billed
  // for. Every other ending is billed for the ticks that really elapsed.
  let billed = 0;
  /** game.ts's `startNuke`: no more spawns, and the billing clock stops here. */
  const nuke = () => {
    if (nuking) return;
    nuking = true;
    nukeTimer = 0;
    concededAt = billed;
    spawned = level.spawnCount;
  };
  for (let tick = 1; tick <= maxTicks; tick++) {
    if (nuking) {
      nukeTimer++;
      if (nukeTimer >= NUKE_INTERVAL) {
        nukeTimer = 0;
        const victim = critters.find(isActive);
        if (victim) detonate(victim);
      }
    } else if (spawned < level.spawnCount) {
      // Counted down before it is read, as game.ts does, or the crowd is spaced a tick wider here.
      spawnTimer--;
      if (spawnTimer <= 0) {
        const h = hatches[spawned % hatches.length];
        critters.push(createCritter(id++, h.x, h.y, h.dir));
        spawned++;
        spawnTimer = interval;
      }
    }
    strategy({ critters, bmp, assign, nuke });
    for (const c of critters) {
      if (!isActive(c)) continue;
      // A lit fuse burns down whatever the critter is doing and blows at zero,
      // exactly as game.ts's update does — a bomber the harness dealt itself but
      // never fired would be a skill that does nothing here and something in the
      // browser.
      if (c.fuse >= 0) {
        c.fuse--;
        if (c.fuse <= 0) {
          detonate(c);
          continue;
        }
      }
      const before = c.state;
      stepCritter(c, world);
      if (before !== 'splatted' && c.state === 'splatted' && !deliberate.has(c.id)) { lost++; lostAt.push(`id${c.id} tick${tick} @${c.x},${c.y} was=${before}`); }
      // A lit fuse is a commitment: game.ts refuses the rescue at the door.
      if (isActive(c) && c.fuse < 0 && atExit(c, level)) {
        c.state = 'exited';
        c.alive = false;
        saved++;
        if (saved === level.needed) quotaAt = tick;
      }
    }
    critters = critters.filter(isActive);
    // The game's own end condition, called rather than copied (game.ts `update`
    // reaches this same function with these same facts).
    stall.observe({
      critters,
      saved,
      spawned,
      terrainVersion: bmp.version,
      stock: stockLeft()
    });
    billed = tick - stall.idleTicks;
    // The standstill ends nothing; it raises the on-screen hint, and this is the
    // player reading it and reaching for the button the hint names.
    if (nukeWhenStuck && stall.stuck) nuke();
    const endedBy = levelEnding({
      allOut: spawned >= level.spawnCount,
      onlyBlockersLeft: critters.every(c => c.state === 'blocker'),
      ticks: tick,
      timeLimit: level.timeLimit,
      conceded: nuking
    });
    if (endedBy) {
      // Billed as game.ts bills it: the ticks that really elapsed, or the tick
      // the player conceded on when they did. An authored clock running out is
      // billed for the whole clock, standstill or no standstill.
      return { saved, quotaAt, used, lost, lostAt, endedAt: tick, ticks: concededAt ?? tick, endedBy, nuked: nuking };
    }
  }
  return { saved, quotaAt, used, lost, lostAt, endedAt: null, ticks: concededAt ?? maxTicks, endedBy: null, nuked: nuking };
}

/** One tap: which skill, and on whom. */
export interface Tap {
  skill: Skill;
  /** Where the critter's feet are when it is tapped. */
  x: readonly [number, number];
  y?: number | readonly [number, number];
  dir?: 1 | -1;
  /** Whom to tap, when it is not a walker. A builder is only tapped once it would take more bricks. */
  on?: 'blocker' | 'builder';
  /** Waits for this as well, whatever the taps before it have done. */
  when?: (api: SimApi) => boolean;
}

export interface Solution {
  /** An umbrella for everybody whose feet are above this height, while there are any. */
  umbrellas?: number;
  /** Rows of taps. The taps in a row follow one another; the rows go on side by side. */
  taps?: Tap[][];
  /** Leaves somebody pacing a pocket once the quota is home, so the player ends the level with the Nuke. */
  strands?: true;
}

const within = (v: number, range: number | readonly [number, number] | undefined): boolean =>
  range === undefined || (typeof range === 'number' ? v === range : v >= range[0] && v <= range[1]);

/** A solution as a strategy for `playLevel`. A fresh one for each run, since it keeps its place. */
export function follow(solution: Solution): (api: SimApi) => void {
  const rows = (solution.taps ?? []).map(taps => ({ taps, at: 0 }));
  return api => {
    const { umbrellas } = solution;
    if (umbrellas !== undefined) {
      for (const c of api.critters) {
        if (!c.floater && c.y < umbrellas && (c.state === 'walker' || c.state === 'faller')) api.assign(c, 'floater');
      }
    }
    for (const row of rows) {
      const tap = row.taps[row.at];
      if (!tap || (tap.when && !tap.when(api))) continue;
      const state = tap.on ?? 'walker';
      const c = api.critters.find(
        c =>
          c.state === state &&
          within(c.x, tap.x) &&
          within(c.y, tap.y) &&
          (tap.dir === undefined || c.dir === tap.dir) &&
          (state !== 'builder' || c.bricks <= BUILD_TOP_UP)
      );
      if (c && api.assign(c, tap.skill)) row.at++;
    }
  };
}

const ANYWHERE = [0, 320] as const;
const MORE_BRICKS: Tap = { skill: 'builder', x: ANYWHERE, on: 'builder' };
const nobodyBuilds = ({ critters }: SimApi): boolean => critters.every(c => c.state !== 'builder');

/** How each level is done, by its id. */
export const SOLUTIONS: Record<string, Solution> = {
  'first-steps': {},
  'double-trouble': {},
  'over-the-wall': { taps: [[{ skill: 'basher', x: [140, 149], dir: 1 }]] },
  // The ledge is a full staircase up, so where the ramp starts is what counts.
  'step-up': { taps: [[{ skill: 'builder', x: [226, 231], y: 159, dir: 1 }]] },
  'dig-down': { taps: [[{ skill: 'digger', x: [190, 300], y: 119 }]] },
  'traffic-duty': { taps: [[{ skill: 'blocker', x: [170, 215], dir: 1 }]] },
  'long-drop': { umbrellas: 60 },
  'three-in-a-row': {
    umbrellas: 60,
    taps: [
      [
        { skill: 'basher', x: [143, 148], y: 179, dir: 1 },
        { skill: 'builder', x: [256, 260], y: 179, dir: 1 }
      ]
    ],
    strands: true
  },
  // Turn the crowd back before the leader marches off the cliff, then dig.
  'hold-the-line': {
    taps: [
      [
        { skill: 'blocker', x: [200, 208], y: 119, dir: 1 },
        { skill: 'digger', x: [10, 28], y: 119 }
      ]
    ]
  },
  'up-and-over': {
    taps: [
      [
        { skill: 'builder', x: [184, 190], y: 169, dir: 1 },
        { skill: 'basher', x: [246, 249], y: 157, dir: 1 }
      ]
    ]
  },
  'down-the-shaft': { umbrellas: 130, taps: [[{ skill: 'digger', x: [80, 140], y: 139 }]] },
  'down-and-up': {
    taps: [
      [
        { skill: 'digger', x: [100, 160], y: 139 },
        { skill: 'builder', x: [224, 228], y: 187, dir: 1 }
      ]
    ],
    strands: true
  },
  'wall-and-step': {
    taps: [
      [
        { skill: 'basher', x: [143, 148], y: 167, dir: 1 },
        { skill: 'builder', x: [237, 241], y: 167, dir: 1 }
      ]
    ],
    strands: true
  },
  'into-the-pit': { umbrellas: 160, taps: [[{ skill: 'basher', x: [144, 148], y: 167, dir: 1 }]] },
  'beat-the-clock': { taps: [[{ skill: 'basher', x: [140, 149], dir: 1 }]] },
  'steel-floor': { taps: [[{ skill: 'digger', x: [250, 290], y: 119 }]] },
  // The ramp must top the stub before reaching it, with bricks left to get there.
  'over-the-steel': { taps: [[{ skill: 'builder', x: [138, 142], y: 159, dir: 1 }]] },
  // Everything above y=100 came out of the high hatch; the low stream walks home.
  'two-streams': { umbrellas: 100 },
  'steel-seam': { taps: [[{ skill: 'digger', x: [30, 80], y: 123 }]] },
  'rush-hour': { taps: [[{ skill: 'builder', x: [125, 129], y: 175, dir: 1 }]] },
  'long-way-home': {
    umbrellas: 110,
    taps: [
      [
        { skill: 'basher', x: [233, 237], y: 179, dir: 1 },
        { skill: 'builder', x: [264, 268], y: 179, dir: 1 }
      ]
    ],
    strands: true
  },
  'beat-the-drop': { umbrellas: 130, taps: [[{ skill: 'digger', x: [150, 170], y: 149 }]] },
  'second-wind': { taps: [[{ skill: 'builder', x: [198, 202], y: 159, dir: 1 }]] },
  // Started sooner it still clears, but the next critter out walks off the tip.
  'across-the-gorge': { taps: [[{ skill: 'builder', x: [147, 150], y: 159, dir: 1 }, MORE_BRICKS]] },
  'the-gauntlet': {
    taps: [
      [{ skill: 'basher', x: [104, 108], y: 179, dir: 1 }],
      [{ skill: 'builder', x: [217, 221], y: 179, dir: -1 }]
    ]
  },
  'last-stand': {
    taps: [
      [{ skill: 'basher', x: [104, 108], y: 179, dir: 1 }],
      [
        { skill: 'builder', x: [231, 235], y: 179, dir: -1 },
        { skill: 'basher', x: [192, 201], y: 179, dir: -1 }
      ]
    ]
  },
  'thin-ice': { taps: [[{ skill: 'bomber', x: [40, 280] }]] },
  'cellar-door': {
    taps: [
      [
        { skill: 'digger', x: [70, 160], y: 107 },
        { skill: 'basher', x: [188, 199], y: 163, dir: 1 }
      ]
    ]
  },
  'the-island': {
    taps: [
      [{ skill: 'builder', x: [95, 99], y: 159, dir: 1 }],
      [{ skill: 'builder', x: [220, 224], y: 159, dir: -1 }]
    ]
  },
  'three-basements': {
    taps: [
      [
        { skill: 'digger', x: [240, 300], y: 43 },
        { skill: 'digger', x: [20, 80], y: 91 },
        { skill: 'digger', x: [240, 300], y: 139 }
      ]
    ]
  },
  'steel-foot': {
    taps: [
      [
        { skill: 'builder', x: [143, 149], y: 169, dir: 1 },
        { skill: 'basher', x: [170, 177], y: 161, dir: 1 }
      ]
    ]
  },
  'three-flights': { taps: [[{ skill: 'builder', x: [190, 194], y: 179, dir: 1 }, MORE_BRICKS, MORE_BRICKS]], strands: true },
  'hold-the-bridge': {
    taps: [
      [
        { skill: 'builder', x: [114, 121], y: 183, dir: 1 },
        MORE_BRICKS,
        MORE_BRICKS,
        MORE_BRICKS,
        MORE_BRICKS,
        { skill: 'bomber', x: ANYWHERE, on: 'blocker', when: nobodyBuilds }
      ],
      [{ skill: 'blocker', x: [70, 100], y: 183, dir: 1, when: ({ critters }) => critters.some(c => c.state === 'builder') }]
    ]
  },
  'both-ends-burning': {
    taps: [
      [{ skill: 'digger', x: [60, 120], y: 109 }],
      [{ skill: 'basher', x: [228, 238], y: 163, dir: -1 }]
    ]
  },
  // Under the first hole the fall would be both floors at once.
  'second-hole': { taps: [[{ skill: 'digger', x: [100, 280], y: 49 }, { skill: 'digger', x: [20, 70], y: 99 }]] },
  // It walks on for the length of the fuse, to the wall and perhaps a few steps back.
  'paper-wall': { taps: [[{ skill: 'bomber', x: [77, 84], y: 159, dir: 1 }]] },
  'three-doors': {
    taps: [
      [
        { skill: 'basher', x: [79, 85], dir: 1 },
        { skill: 'basher', x: [145, 151], dir: 1 },
        { skill: 'basher', x: [211, 217], dir: 1 }
      ]
    ]
  },
  'over-the-edge': { umbrellas: 110, taps: [[{ skill: 'builder', x: [104, 111], y: 99, dir: 1 }]] },
  'safety-net': { taps: [[{ skill: 'builder', x: [195, 202], dir: -1, y: 162 }]] },
  // The second ramp starts from the top of the first, against the wall.
  'the-switchback': {
    taps: [
      [
        { skill: 'builder', x: [296, 304], y: 179, dir: 1 },
        MORE_BRICKS,
        { skill: 'builder', x: [306, 313], y: [150, 172], dir: -1 }
      ]
    ]
  },
  'side-door': { taps: [[{ skill: 'digger', x: [88, 92], y: 55 }, { skill: 'basher', x: [84, 91], y: 91, dir: 1 }]] },
  'well-house': {
    taps: [
      [
        { skill: 'basher', x: [190, 198], y: 103, dir: 1 },
        { skill: 'digger', x: [218, 240], y: 103 }
      ]
    ]
  },
  'about-turn': {
    taps: [
      [
        { skill: 'blocker', x: [180, 215], dir: 1 },
        { skill: 'builder', x: [92, 99], y: 169, dir: -1 }
      ]
    ]
  },
  'back-to-back': {
    taps: [
      [
        { skill: 'blocker', x: [60, 100], dir: -1 }
      ],
      [
        { skill: 'blocker', x: [220, 260], dir: 1 }
      ]
    ]
  },
  // Not under the hatch at 290: the next one out would fall from there to the ground.
  'loft-and-ledge': { umbrellas: 62, taps: [[{ skill: 'digger', x: [210, 270], y: 123 }]] },
  'upstairs-downstairs': {
    taps: [
      [
        { skill: 'digger', x: [140, 300], y: 89 }
      ],
      [
        { skill: 'builder', x: [116, 123], y: 149, dir: 1 }
      ]
    ]
  },
  // Lit on the way back, to blow on the return to the wall.
  'twin-fuses': { taps: [[{ skill: 'bomber', x: [39, 45], dir: -1 }], [{ skill: 'bomber', x: [275, 281], dir: 1 }]] },
  'top-to-bottom': {
    umbrellas: 62,
    taps: [
      [
        { skill: 'digger', x: [70, 125], y: 99 },
        { skill: 'basher', x: [149, 158], y: 151, dir: 1 },
        { skill: 'builder', x: [240, 248], y: 151, dir: 1 }
      ]
    ],
    strands: true
  },
  // The blocker holds the rest until the bridge is down, then makes way.
  'every-trick': {
    umbrellas: 88,
    taps: [
      [
        { skill: 'builder', x: [65, 73], y: 75, dir: 1 },
        MORE_BRICKS,
        MORE_BRICKS,
        MORE_BRICKS,
        { skill: 'bomber', x: ANYWHERE, on: 'blocker', when: nobodyBuilds },
        { skill: 'digger', x: [250, 300], y: 39 },
        { skill: 'basher', x: [209, 219], y: 89, dir: -1 }
      ],
      [
        { skill: 'blocker', x: [30, 54], y: 75, dir: 1, when: ({ critters }) => critters.some(c => c.state === 'builder') }
      ]
    ]
  },
  // One goes down on an umbrella, the next is the blocker. The ramp is laid on
  // the way back from the far wall, to stand under the edge.
  'landing-pad': {
    taps: [
      [
        { skill: 'floater', x: [40, 100], y: 69 },
        { skill: 'blocker', x: [60, 90], y: 69, when: ({ critters }) => critters.some(c => c.floater && c.y > 75) },
        { skill: 'builder', x: [123, 134], y: 139, dir: -1 },
        MORE_BRICKS,
        { skill: 'bomber', x: ANYWHERE, on: 'blocker', when: nobodyBuilds }
      ]
    ]
  }
};

/** Beyond this many pixels nobody has to aim. */
const NO_AIM = 30;

/**
 * How many pixels in a row one tap of a solution may land on and still bring
 * the quota home, up to `NO_AIM`. The crowd walks a pixel a tick, so six of them
 * are a tenth of a second.
 */
export function windowOf(level: LevelDef, row: number, at: number): number {
  const solution = SOLUTIONS[level.id];
  const rows = solution.taps ?? [];
  const [from, to] = rows[row][at].x;
  const works = (x: number): boolean => {
    const taps = rows.map((r, i) => r.map((tap, j) => (i === row && j === at ? { ...tap, x: [x, x] as const } : tap)));
    return playLevel(level, follow({ ...solution, taps })).saved >= level.needed;
  };
  const middle = Math.round((from + to) / 2);
  if (!works(middle)) return 0;
  let first = middle;
  let last = middle;
  while (last - first + 1 < NO_AIM && works(first - 1)) first--;
  while (last - first + 1 < NO_AIM && works(last + 1)) last++;
  return last - first + 1;
}

/** What it costs to aim at a window: nothing, a little, or a good deal. */
const aim = (width: number): number => (width >= NO_AIM ? 0 : width >= 12 ? 1 : width >= 8 ? 2 : 3);

/** How much a level asks of a player, worked out from its solution and never written down by hand. */
export function effort(level: LevelDef): number {
  const solution = SOLUTIONS[level.id];
  const played = playLevel(level, follow(solution));
  const untouched = playLevel(level, () => {}, { nukeWhenStuck: false, maxTicks: 3000 });
  const skills = Object.values(played.used).filter(n => n > 0).length;
  const taps = Object.entries(played.used).reduce((n, [skill, spent]) => n + (skill === 'floater' ? 0 : spent), 0);
  const aiming = (solution.taps ?? [])
    .flatMap((row, i) => row.map((tap, j) => (tap.on ? 0 : aim(windowOf(level, i, j)))))
    .reduce((sum, cost) => sum + cost, 0);
  const clock = level.timeLimit === undefined ? 0 : level.timeLimit < 1.5 * played.quotaAt! ? 4 : 3;
  return (
    2 * skills +
    taps +
    aiming +
    (played.used.floater > 0 ? 1 : 0) +
    // Left alone the crowd dies, so there is no time to look round first.
    (untouched.lost > 0 ? 1 : 0) +
    // A second crowd to keep an eye on, or something to do in two places at once.
    (level.hatch2 || (solution.taps ?? []).length > 1 ? 1 : 0) +
    (level.shapes.some(s => s.kind === 'rect' && s.material === 'steel') ? 1 : 0) +
    (level.needed / level.spawnCount > 0.75 ? 1 : 0) +
    clock
  );
}
