import { describe, it, expect } from 'vitest';
import { TerrainBitmap, AIR, EARTH, BRIDGE, STEEL } from '../../src/games/lemmings/bitmap';
import {
  createCritter,
  assignSkill,
  stepCritter,
  isActive,
  CRITTER_H,
  SPLAT_DIST,
  MAX_CLIMB,
  BUILD_BRICKS,
  BUILD_TOP_UP,
  DIG_INTERVAL,
  BASH_INTERVAL,
  BUILD_INTERVAL,
  BOMBER_FUSE,
  type Critter,
  type CritterWorld,
  type Skill
} from '../../src/games/lemmings/critter';
import {
  buildLevel,
  atExit,
  levelHatches,
  levelStock,
  actOf,
  ACT_STARTS,
  LEVELS,
  type LevelDef,
  LEVEL_W,
  LEVEL_H
} from '../../src/games/lemmings/levels';
import {
  createStallWatch,
  levelEnding,
  STUCK_TICKS,
  type FieldState,
  type EndConditionState
} from '../../src/games/lemmings/stall';
import { playLevel, follow, effort, windowOf, SOLUTIONS, type PlayOutcome } from './lemmings-policies';
import { translations, locales, type TranslationKey } from '../../src/i18n/translations';
import { viewOf } from '../../src/games/lemmings/scene';
import { exitArrowAngle, rescueProgress } from '../../src/games/lemmings/hud';
import { ACT_MUSIC } from '../../src/games/lemmings/music';
import type { GameAudioOptions, Note } from '../../src/games/engine/audio';
import { p } from '../../src/games/engine/pitch';
import {
  newCombo,
  comboOnRescue,
  rescuePoints,
  levelBonuses,
  RESCUE_POINTS,
  COMBO_WINDOW,
  COMBO_STEP,
  COMBO_MAX_STREAK,
  OVER_QUOTA_POINTS,
  PERFECT_BONUS,
  TIME_BONUS_MAX
} from '../../src/games/lemmings/score';

/**
 * The timeout for the never-resolves census, which plays every
 * level out to the runaway guard. Measured for #440 on 2026-10-02: 1.3 s
 * with the file run alone and 3.6 s in a full suite run on a loaded machine.
 */
const HEAVY = { timeout: 30000 };

/**
 * A test double for `CritterWorld` backed by a real `TerrainBitmap`, plus an
 * optional set of blocker columns so blocker-reversal can be exercised without
 * the game layer.
 */
function makeWorld(bmp: TerrainBitmap, blockers: Critter[] = []): CritterWorld {
  return {
    width: bmp.width,
    height: bmp.height,
    solid: (x, y) => bmp.solid(x, y),
    erodible: (x, y) => bmp.erodible(x, y),
    eraseRect: (x, y, w, h) => bmp.eraseRect(x, y, w, h),
    buildRow: (x, y, w) => bmp.buildRow(x, y, w),
    // Same blocker footprint as the game's world (game.ts): the body spans
    // from the feet up, never below them.
    blockerAt: (x, y) =>
      blockers.some(
        b => b.state === 'blocker' && Math.abs(x - b.x) <= 2 && y <= b.y && y >= b.y - (CRITTER_H - 1)
      )
  };
}

/** A flat floor whose top solid row is `floorTop` (so feet rest at floorTop-1). */
function flatFloor(floorTop = 160): TerrainBitmap {
  const bmp = new TerrainBitmap(LEVEL_W, LEVEL_H);
  bmp.fillRect(0, floorTop, LEVEL_W, LEVEL_H - floorTop);
  return bmp;
}

const levelById = (id: string) => LEVELS.find(level => level.id === id)!;

describe('bitmap', () => {
  it('starts empty (all air)', () => {
    const bmp = new TerrainBitmap(10, 10);
    expect(bmp.solid(5, 5)).toBe(false);
    expect(bmp.materialAt(5, 5)).toBe(AIR);
    expect(bmp.version).toBe(0);
  });

  it('treats out-of-bounds as air', () => {
    const bmp = flatFloor(160);
    expect(bmp.solid(-1, 170)).toBe(false);
    expect(bmp.solid(LEVEL_W, 170)).toBe(false);
    expect(bmp.solid(10, LEVEL_H + 5)).toBe(false);
  });

  it('fills and reports solidity', () => {
    const bmp = new TerrainBitmap(20, 20);
    bmp.fillRect(5, 5, 4, 4);
    expect(bmp.solid(5, 5)).toBe(true);
    expect(bmp.solid(8, 8)).toBe(true);
    expect(bmp.solid(9, 9)).toBe(false); // exclusive of x+w / y+h
    expect(bmp.materialAt(6, 6)).toBe(EARTH);
  });

  it('bumps version on real edits only', () => {
    const bmp = new TerrainBitmap(20, 20);
    bmp.fillRect(0, 0, 5, 5);
    const v = bmp.version;
    expect(v).toBeGreaterThan(0);
    // Re-filling the same cells with the same material is a no-op.
    bmp.fillRect(0, 0, 5, 5);
    expect(bmp.version).toBe(v);
    bmp.eraseRect(0, 0, 1, 1);
    expect(bmp.version).toBe(v + 1);
  });

  it('erases a column (digger) and a swathe (basher)', () => {
    const bmp = flatFloor(160);
    bmp.eraseRect(40, 160, 8, 5);
    for (let x = 40; x < 48; x++) expect(bmp.solid(x, 162)).toBe(false);
    expect(bmp.solid(39, 162)).toBe(true);
    expect(bmp.solid(48, 162)).toBe(true);
  });

  it('erases a disc for the nuke/explosion', () => {
    const bmp = new TerrainBitmap(40, 40);
    bmp.fillRect(0, 0, 40, 40);
    bmp.eraseCircle(20, 20, 6);
    expect(bmp.solid(20, 20)).toBe(false);
    expect(bmp.solid(20, 26)).toBe(false);
    expect(bmp.solid(20, 28)).toBe(true); // outside the radius
  });

  it('lays bridge cells distinct from earth', () => {
    const bmp = new TerrainBitmap(20, 20);
    bmp.buildRow(4, 10, 6);
    expect(bmp.solid(4, 10)).toBe(true);
    expect(bmp.materialAt(4, 10)).toBe(BRIDGE);
    expect(bmp.materialAt(9, 10)).toBe(BRIDGE);
    expect(bmp.materialAt(10, 10)).toBe(AIR);
  });

  it('paints steel as a solid material', () => {
    const bmp = new TerrainBitmap(20, 20);
    bmp.fillRect(5, 5, 4, 4, STEEL);
    expect(bmp.solid(6, 6)).toBe(true);
    expect(bmp.materialAt(6, 6)).toBe(STEEL);
  });

  it('eraseRect clears earth but leaves steel standing', () => {
    const bmp = new TerrainBitmap(20, 20);
    bmp.fillRect(0, 10, 10, 4, EARTH);
    bmp.fillRect(10, 10, 10, 4, STEEL);
    bmp.eraseRect(0, 10, 20, 4);
    expect(bmp.solid(5, 12)).toBe(false); // earth gone
    expect(bmp.materialAt(15, 12)).toBe(STEEL); // steel untouched
  });

  it('eraseCircle (nuke craters) cannot dent steel', () => {
    const bmp = new TerrainBitmap(40, 40);
    bmp.fillRect(0, 0, 40, 40, STEEL);
    const v = bmp.version;
    bmp.eraseCircle(20, 20, 6);
    expect(bmp.solid(20, 20)).toBe(true);
    expect(bmp.version).toBe(v); // nothing changed, no redraw needed
  });

  it('buildRow fills only air, never converting earth or steel to bridge', () => {
    const bmp = new TerrainBitmap(20, 20);
    bmp.fillRect(4, 10, 2, 1, EARTH);
    bmp.fillRect(6, 10, 2, 1, STEEL);
    bmp.buildRow(2, 10, 8);
    expect(bmp.materialAt(2, 10)).toBe(BRIDGE);
    expect(bmp.materialAt(3, 10)).toBe(BRIDGE);
    expect(bmp.materialAt(4, 10)).toBe(EARTH);
    expect(bmp.materialAt(6, 10)).toBe(STEEL);
    expect(bmp.materialAt(8, 10)).toBe(BRIDGE);
  });
});

describe('critter — walking & falling', () => {
  it('spawns as a faller and lands as a walker', () => {
    const bmp = flatFloor(160);
    const world = makeWorld(bmp);
    const c = createCritter(1, 50, 120, 1);
    expect(c.state).toBe('faller');
    for (let i = 0; i < 200 && c.state === 'faller'; i++) stepCritter(c, world);
    expect(c.state).toBe('walker');
    expect(c.y).toBe(159); // rests one px above the floor top
    expect(c.fallDist).toBe(0);
  });

  it('advances 1px per tick in its facing direction', () => {
    const bmp = flatFloor(160);
    const world = makeWorld(bmp);
    const c: Critter = { ...createCritter(1, 50, 159, 1), state: 'walker' };
    stepCritter(c, world);
    expect(c.x).toBe(51);
    c.dir = -1;
    stepCritter(c, world);
    expect(c.x).toBe(50);
  });

  it('climbs shallow slopes but reverses at tall walls', () => {
    const bmp = flatFloor(160);
    // A 3px step is climbable...
    bmp.fillRect(60, 157, 40, 3);
    const world = makeWorld(bmp);
    const climber: Critter = { ...createCritter(1, 55, 159, 1), state: 'walker' };
    for (let i = 0; i < 12; i++) stepCritter(climber, world);
    expect(climber.dir).toBe(1);
    expect(climber.y).toBeLessThan(159); // stepped up onto the ledge

    // ...a wall taller than MAX_CLIMB turns the critter around.
    const bmp2 = flatFloor(160);
    bmp2.fillRect(70, 160 - (MAX_CLIMB + 6), 10, MAX_CLIMB + 6);
    const world2 = makeWorld(bmp2);
    const blocked: Critter = { ...createCritter(2, 60, 159, 1), state: 'walker' };
    for (let i = 0; i < 20; i++) stepCritter(blocked, world2);
    expect(blocked.dir).toBe(-1);
    expect(blocked.x).toBeLessThan(70);
  });

  it('walks off a cliff, falls, and splats past the threshold', () => {
    const bmp = new TerrainBitmap(LEVEL_W, LEVEL_H);
    bmp.fillRect(0, 40, 80, 4); // high ledge, nothing below
    const world = makeWorld(bmp);
    const c: Critter = { ...createCritter(1, 78, 39, 1), state: 'walker' };
    for (let i = 0; i < 400 && isActive(c); i++) stepCritter(c, world);
    expect(c.state).toBe('splatted');
    expect(c.alive).toBe(false);
  });

  it('survives a short drop', () => {
    const landingTop = 100 + SPLAT_DIST - 10; // within the splat threshold
    const bmp = new TerrainBitmap(LEVEL_W, LEVEL_H);
    bmp.fillRect(0, 100, 80, 4); // ledge the critter walks off
    bmp.fillRect(0, landingTop, 200, 10); // ground below
    const world = makeWorld(bmp);
    const c: Critter = { ...createCritter(1, 78, 99, 1), state: 'walker' };
    // Step until it has walked off the ledge, fallen, and settled on the ground
    // below (feet one px above the landing surface) — never touching 'faller' as
    // a loop guard, which previously skipped the whole simulation.
    let landed = false;
    for (let i = 0; i < 400 && !landed; i++) {
      stepCritter(c, world);
      landed = c.state === 'walker' && c.y === landingTop - 1;
    }
    expect(landed).toBe(true);
    expect(c.alive).toBe(true);
    expect(c.state).not.toBe('splatted');
  });
});

describe('critter — skills', () => {
  it('floater cancels fall damage on a lethal drop', () => {
    const bmp = new TerrainBitmap(LEVEL_W, LEVEL_H);
    bmp.fillRect(0, 30, 80, 4);
    bmp.fillRect(0, 190, LEVEL_W, 10); // ground far below
    const world = makeWorld(bmp);
    const c: Critter = { ...createCritter(1, 78, 29, 1), state: 'walker' };
    expect(assignSkill(c, 'floater')).toBe(true);
    expect(assignSkill(c, 'floater')).toBe(false); // already a floater
    for (let i = 0; i < 800 && isActive(c) && c.y < 189; i++) stepCritter(c, world);
    expect(c.alive).toBe(true);
    expect(c.state).not.toBe('splatted');
  });

  it('floater may be pinned mid-air but earth skills need a grounded walker', () => {
    const faller = createCritter(1, 10, 10, 1); // still falling
    expect(faller.state).toBe('faller');
    expect(assignSkill(faller, 'digger')).toBe(false);
    expect(assignSkill(faller, 'floater')).toBe(true);
  });

  it('bomber lights a single critter\'s fuse and cannot be relit', () => {
    // Unlike the terrain skills, a bomber pins on any active critter whatever
    // its state (walker, blocker, mid-fall) — the pick-one counterpart to the
    // mass nuke. game.ts counts the fuse down and fires the blast.
    const c: Critter = { ...createCritter(1, 100, 159, 1), state: 'walker' };
    expect(c.fuse).toBe(-1); // unlit by default
    expect(assignSkill(c, 'bomber')).toBe(true);
    expect(c.fuse).toBe(BOMBER_FUSE);
    // A lit fuse can't be stacked or reset by a second bomber.
    expect(assignSkill(c, 'bomber')).toBe(false);
    expect(c.fuse).toBe(BOMBER_FUSE);

    const blocker: Critter = { ...createCritter(2, 50, 159, 1), state: 'blocker' };
    expect(assignSkill(blocker, 'bomber')).toBe(true);
    const faller = createCritter(3, 10, 10, 1); // still airborne
    expect(assignSkill(faller, 'bomber')).toBe(true);
  });

  it('blocker stands still and reverses passing walkers', () => {
    const bmp = flatFloor(160);
    const blocker: Critter = { ...createCritter(1, 100, 159, 1), state: 'blocker' };
    const walker: Critter = { ...createCritter(2, 90, 159, 1), state: 'walker' };
    const world = makeWorld(bmp, [blocker]);
    for (let i = 0; i < 30; i++) {
      stepCritter(blocker, world);
      stepCritter(walker, world);
    }
    expect(blocker.x).toBe(100); // never moved
    expect(walker.dir).toBe(-1); // turned back before reaching the blocker
    expect(walker.x).toBeLessThan(100);
  });

  it('digger tunnels straight down until it breaks through', () => {
    const bmp = new TerrainBitmap(LEVEL_W, LEVEL_H);
    bmp.fillRect(0, 100, LEVEL_W, 20); // 20px-thick slab, air below
    const world = makeWorld(bmp);
    const c: Critter = { ...createCritter(1, 60, 99, 1), state: 'digger' };
    const startY = c.y;
    for (let i = 0; i < DIG_INTERVAL * 40 && c.state === 'digger'; i++) stepCritter(c, world);
    expect(c.y).toBeGreaterThan(startY); // sank into the slab
    expect(bmp.solid(60, 110)).toBe(false); // carved a shaft
    // Broke through the bottom of the slab and resumed (walker → then fell).
    expect(c.state === 'walker' || c.state === 'faller').toBe(true);
  });

  it('basher eats horizontally through a wall then walks on', () => {
    const bmp = flatFloor(160);
    bmp.fillRect(120, 130, 14, 30); // wall sitting on the floor
    const world = makeWorld(bmp);
    const c: Critter = { ...createCritter(1, 116, 159, 1), state: 'basher' };
    for (let i = 0; i < BASH_INTERVAL * 60 && c.state === 'basher'; i++) stepCritter(c, world);
    expect(c.x).toBeGreaterThan(133); // cleared the wall's far edge
    expect(bmp.solid(125, 158)).toBe(false); // tunnel at feet height
    expect(bmp.solid(125, 160)).toBe(true); // floor preserved
  });

  it('digger gives up on a steel floor without sinking in', () => {
    const bmp = new TerrainBitmap(LEVEL_W, LEVEL_H);
    bmp.fillRect(0, 160, LEVEL_W, 40, STEEL);
    const world = makeWorld(bmp);
    const c: Critter = { ...createCritter(1, 60, 159, 1), state: 'digger' };
    for (let i = 0; i < DIG_INTERVAL * 5 && c.state === 'digger'; i++) stepCritter(c, world);
    expect(c.state).toBe('walker');
    expect(c.y).toBe(159); // never sank into the plate
    expect(bmp.solid(60, 160)).toBe(true);
  });

  it('digger straddling a steel seam bounces without chewing the earth side', () => {
    const bmp = new TerrainBitmap(LEVEL_W, LEVEL_H);
    bmp.fillRect(0, 120, 240, 16, STEEL);
    bmp.fillRect(240, 120, 80, 16, EARTH);
    const world = makeWorld(bmp);
    // Centre column on steel, but the 8px swathe would reach earth at 240+.
    const c: Critter = { ...createCritter(1, 238, 119, 1), state: 'digger' };
    const v = bmp.version;
    for (let i = 0; i < DIG_INTERVAL * 3 && c.state === 'digger'; i++) stepCritter(c, world);
    expect(c.state).toBe('walker');
    expect(c.y).toBe(119);
    expect(bmp.solid(240, 120)).toBe(true); // seam edge untouched
    expect(bmp.solid(241, 120)).toBe(true);
    expect(bmp.version).toBe(v); // the bounced spade never erased anything
  });

  it('basher bounces off a steel wall and turns back as a walker', () => {
    const bmp = flatFloor(160);
    bmp.fillRect(120, 130, 8, 30, STEEL);
    const world = makeWorld(bmp);
    const c: Critter = { ...createCritter(1, 116, 159, 1), state: 'basher' };
    const v = bmp.version;
    for (let i = 0; i < BASH_INTERVAL * 30 && c.state === 'basher'; i++) stepCritter(c, world);
    expect(c.state).toBe('walker');
    expect(c.x).toBeLessThan(120); // never chewed into the wall
    expect(bmp.solid(122, 150)).toBe(true); // wall intact
    expect(bmp.version).toBe(v); // the bounced fist never erased anything
    // The walker rules then turn it around at the impassable face.
    for (let i = 0; i < 20; i++) stepCritter(c, world);
    expect(c.dir).toBe(-1);
  });

  it('builder takes another bag once it is running out, and not before', () => {
    const bmp = flatFloor(160);
    const world = makeWorld(bmp);
    const c: Critter = { ...createCritter(1, 60, 159, 1), state: 'walker' };
    expect(assignSkill(c, 'builder')).toBe(true);
    expect(assignSkill(c, 'builder')).toBe(false); // a double tap spends one bag
    while (c.bricks > BUILD_TOP_UP) stepCritter(c, world);
    expect(assignSkill(c, 'builder')).toBe(true);
    while (c.state === 'builder') stepCritter(c, world);
    expect(159 - c.y).toBe(2 * BUILD_BRICKS); // two bags high, without a stop
  });

  it('builder lays a rising staircase then resumes walking', () => {
    const bmp = flatFloor(160);
    const world = makeWorld(bmp);
    const c: Critter = { ...createCritter(1, 100, 159, 1), state: 'builder', bricks: BUILD_BRICKS };
    const startX = c.x;
    const startY = c.y;
    for (let i = 0; i < BUILD_INTERVAL * (BUILD_BRICKS + 3) && c.state === 'builder'; i++) {
      stepCritter(c, world);
    }
    expect(c.state).toBe('walker');
    expect(c.x).toBeGreaterThan(startX); // advanced in its facing direction
    expect(c.y).toBeLessThan(startY); // climbed as it built
    expect(bmp.materialAt(startX + 2, startY)).toBe(BRIDGE); // left a bridge tread
  });
});

describe('levels', () => {
  it('provides fifty levels, each with a name of its own and a quota it can meet', () => {
    expect(LEVELS).toHaveLength(50);
    expect(new Set(LEVELS.map(level => level.id)).size).toBe(50);
    for (const level of LEVELS) {
      expect(level.needed).toBeGreaterThan(0);
      expect(level.needed).toBeLessThanOrEqual(level.spawnCount);
      expect(level.par).toBeGreaterThan(0);
      // On timed levels par must sit strictly inside the clock — otherwise
      // every possible clear beats par and the time bonus becomes automatic.
      if (level.timeLimit !== undefined) expect(level.timeLimit).toBeGreaterThan(level.par);
      const total = Object.values(level.stock).reduce((a, b) => a + b, 0);
      expect(total).toBeGreaterThanOrEqual(0);
    }
  });

  it('lists one hatch normally and both when a second is defined', () => {
    expect(levelHatches(levelById('first-steps'))).toEqual([levelById('first-steps').hatch]);
    const twin = levelById('double-trouble');
    expect(twin.hatch2).toBeTruthy();
    expect(levelHatches(twin)).toEqual([twin.hatch, twin.hatch2]);
  });

  it('rasterises shapes and places every hatch and exit within bounds', () => {
    for (const level of LEVELS) {
      const bmp = buildLevel(level);
      expect(bmp.width).toBe(LEVEL_W);
      expect(bmp.height).toBe(LEVEL_H);
      for (const hatch of levelHatches(level)) {
        expect(hatch.x).toBeGreaterThanOrEqual(0);
        expect(hatch.x).toBeLessThan(LEVEL_W);
      }
      expect(level.exit.x).toBeGreaterThanOrEqual(0);
      expect(level.exit.x).toBeLessThan(LEVEL_W);
    }
  });

  it('renders a ramp as a genuine slope', () => {
    const bmp = buildLevel({
      id: 'a-ramp',
      shapes: [{ kind: 'ramp', x: 0, y: 0, w: 20, h: 20, high: 'right' }],
      hatch: { x: 0, y: 0, dir: 1 },
      exit: { x: 0, y: 0 },
      spawnCount: 1,
      needed: 1,
      stock: {},
      par: 1
    });
    // Taller on the right than the left.
    const leftCol = countSolid(bmp, 1);
    const rightCol = countSolid(bmp, 18);
    expect(rightCol).toBeGreaterThan(leftCol);
  });

  it('gives every hint in every language, and leaves only the plainest levels without one', () => {
    for (const level of LEVELS) {
      if (!level.hint) continue;
      for (const locale of locales) {
        const table = translations[locale] as Record<TranslationKey, string>;
        expect(table[level.hint], `${level.hint} missing in ${locale}`).toBeTruthy();
      }
    }
    // One plain skill each, which is for the player to find out.
    expect(LEVELS.filter(level => !level.hint).map(level => level.id)).toEqual([
      'first-steps',
      'dig-down',
      'long-drop',
      'over-the-wall',
      'step-up',
      'traffic-duty'
    ]);
  });

  it('goes from the easiest to the hardest, and never asks less than the level before', () => {
    // Measured on each level's own solution (`effort`), not typed in by hand: the
    // authored tiers that stood here before had easy levels exempt as breathers
    // and a three-skill one in the sixth place.
    const asked = LEVELS.map(level => ({ id: level.id, effort: effort(level) }));
    for (let i = 1; i < asked.length; i++) {
      expect(
        asked[i].effort,
        `${i + 1} ${asked[i].id} (${asked[i].effort}) after ${asked[i - 1].id} (${asked[i - 1].effort})`
      ).toBeGreaterThanOrEqual(asked[i - 1].effort);
    }
    expect(asked[0].effort).toBe(0);
    expect(asked[asked.length - 1].effort).toBeGreaterThan(12);
  });

  it('meets each of the six skills once on its own in the first act', () => {
    const met = LEVELS.slice(0, ACT_STARTS[1]).map(level => {
      const { used } = playLevel(level, follow(SOLUTIONS[level.id]));
      return Object.entries(used).filter(([, n]) => n > 0).map(([skill]) => skill);
    });
    expect(met.every(skills => skills.length <= 1)).toBe(true);
    expect(new Set(met.flat()).size).toBe(6);
  });

  it('puts every level in an act, which picks its score and its scenery', () => {
    expect(LEVELS.map((_, i) => actOf(i))).toEqual([
      ...Array(10).fill(0),
      ...Array(11).fill(1),
      ...Array(15).fill(2),
      ...Array(14).fill(3)
    ]);
    // Each level looks at a stretch of its act's panorama that is there.
    for (let i = 0; i < LEVELS.length; i++) expect(viewOf(i)).toBeGreaterThanOrEqual(0);
  });

  it('never ships the same level twice', () => {
    // The Gauntlet and Last Stand were once identical in every field that decides what the
    // player has to do — shapes, both hatches, exit, spawn count, quota and
    // stock — and differed only in `par` and `timeLimit`, both of which were
    // *kinder* on the second. So the campaign's capstone was its predecessor with the
    // clock loosened, while the tier test above asserted a step up. This guard
    // compares what a level asks of the player and ignores what it pays out, so
    // a copy-pasted level cannot pass by retiming alone.
    // Canonical, because `JSON.stringify` is order-sensitive and a duplicate
    // that listed its rects or its stock in another order would slip straight
    // through the guard meant to catch it. Shapes are sorted by their own
    // serialisation and stock keys by name, so two levels that ask the same
    // thing compare equal however they were typed.
    const canon = (v: unknown): string =>
      JSON.stringify(v, (_k, val) =>
        val && typeof val === 'object' && !Array.isArray(val)
          ? Object.fromEntries(Object.entries(val as object).sort(([a], [b]) => (a < b ? -1 : 1)))
          : val
      );
    // A hard clock is part of what a level asks; how generous that clock is is
    // not. So `clocked` is in the key and `timeLimit` is not, which is exactly
    // the line between the two reuses in this campaign. Beat the Clock is
    // Over the Wall's terrain on purpose and the timer is the whole lesson, so
    // they differ.
    const asks = (l: (typeof LEVELS)[number]) =>
      canon({
        shapes: [...l.shapes].map(canon).sort(),
        hatch: l.hatch,
        hatch2: l.hatch2,
        exit: l.exit,
        spawnCount: l.spawnCount,
        needed: l.needed,
        stock: l.stock,
        clocked: l.timeLimit !== undefined
      });
    const seen = new Map<string, number>();
    for (let i = 0; i < LEVELS.length; i++) {
      const key = asks(LEVELS[i]);
      const twin = seen.get(key);
      expect(twin, `level ${i + 1} asks exactly what level ${(twin ?? 0) + 1} asks`).toBeUndefined();
      seen.set(key, i);
    }
  });

  it('detects a critter standing in the exit', () => {
    const level = levelById('first-steps');
    const inDoor: Critter = { ...createCritter(1, level.exit.x, level.exit.y, 1), state: 'walker' };
    const away: Critter = { ...createCritter(2, level.exit.x - 60, level.exit.y, 1), state: 'walker' };
    expect(atExit(inDoor, level)).toBe(true);
    expect(atExit(away, level)).toBe(false);
  });
});

describe('hud — destination arrow', () => {
  it('points straight right toward an exit on the same row', () => {
    expect(exitArrowAngle({ x: 10, y: 100 }, { x: 200, y: 100 })).toBeCloseTo(0);
  });

  it('points straight left toward an exit behind the critter', () => {
    expect(Math.abs(exitArrowAngle({ x: 200, y: 100 }, { x: 10, y: 100 }))).toBeCloseTo(Math.PI);
  });

  it('points down (+y in canvas space) toward an exit below', () => {
    expect(exitArrowAngle({ x: 50, y: 20 }, { x: 50, y: 180 })).toBeCloseTo(Math.PI / 2);
  });

  it('points up toward an exit above', () => {
    expect(exitArrowAngle({ x: 50, y: 180 }, { x: 50, y: 20 })).toBeCloseTo(-Math.PI / 2);
  });

  it('has a defined heading when critter and exit coincide', () => {
    expect(exitArrowAngle({ x: 5, y: 5 }, { x: 5, y: 5 })).toBe(0);
  });
});

describe('hud — rescue progress', () => {
  it('is 0 with none saved and 1 at the quota', () => {
    expect(rescueProgress(0, 4)).toBe(0);
    expect(rescueProgress(4, 4)).toBe(1);
  });

  it('reports a partial fraction mid-rescue', () => {
    expect(rescueProgress(2, 4)).toBeCloseTo(0.5);
    expect(rescueProgress(1, 4)).toBeCloseTo(0.25);
  });

  it('clamps to 1 when the crowd over-delivers past the quota', () => {
    expect(rescueProgress(8, 4)).toBe(1);
  });

  it('clamps to 0 for negative input and treats a zero quota as complete', () => {
    expect(rescueProgress(-3, 4)).toBe(0);
    expect(rescueProgress(0, 0)).toBe(1);
  });
});

function countSolid(bmp: TerrainBitmap, x: number): number {
  let n = 0;
  for (let y = 0; y < bmp.height; y++) if (bmp.solid(x, y)) n++;
  return n;
}

/**
 * Every playthrough asserts four things. The quota is the obvious one; the other
 * three are about the ending itself.
 *
 * The level has to *resolve*, and to resolve on the same terms the shipped game
 * uses — which it does by construction now that both call `levelEnding`, so a
 * strategy can no longer be certified here and cut off in the browser.
 *
 * It has to resolve *promptly*: `endedAt` is bounded well under the harness's
 * runaway guard, so a run that only limps home because the guard is generous
 * fails rather than passing on a technicality. The bound is the time it takes
 * the hint to appear plus a full playthrough's worth of ticks — the slowest
 * shipped solution at the slowest release rate the slider offers takes under
 * 2,000, so this is roomy without being meaningless.
 *
 * And it has to resolve *the way the test says it does*. The harness plays a
 * player who takes the stuck hint, so without this last assertion a strategy
 * that no longer solves its level would still pass: the crowd would freeze, the
 * simulated player would reach for the Nuke button, and a nuked level that
 * happens to have met its quota looks exactly like a solved one from the
 * outside. `nuked` is therefore pinned to the solution's own `strands` rather
 * than left to chance.
 */
const RESOLVE_BY = STUCK_TICKS + 4000;

function expectCleared(level: LevelDef, outcome: PlayOutcome, { nuked = false } = {}): void {
  expect(outcome.endedAt).not.toBeNull();
  expect(outcome.endedAt).toBeLessThan(RESOLVE_BY);
  expect(outcome.saved).toBeGreaterThanOrEqual(level.needed);
  expect(outcome.nuked).toBe(nuked);
  // And the shipped solution earns the perfect bonus — on every level, which
  // is the whole of #280. The bonus used to ask for `saved >= spawnCount`, which
  // a level that strands a critter or spends a blocker cannot pay at all. It now
  // asks that the *level* killed nobody, which every solution here satisfies.
  const bonuses = levelBonuses({
    saved: outcome.saved,
    needed: level.needed,
    lost: outcome.lost,
    ticks: outcome.ticks,
    par: level.par
  });
  expect(bonuses.perfect, `lost ${outcome.lost} critter(s) to the level: ${JSON.stringify(outcome.lostAt)}`).toBe(PERFECT_BONUS);
}

/** The speed bonus a run would be paid, scored exactly as `finishLevel` scores it. */
function timeBonusFor(level: LevelDef, outcome: PlayOutcome): number {
  return levelBonuses({
    saved: outcome.saved,
    needed: level.needed,
    lost: outcome.lost,
    ticks: outcome.ticks,
    par: level.par
  }).time;
}

describe('levels — solvable playthroughs', () => {
  it.each(LEVELS.map((level, i) => ({ level, name: `${i + 1}: ${level.id}` })))('$name', ({ level }) => {
    const solution = SOLUTIONS[level.id];
    expect(solution, `${level.id} has no solution`).toBeDefined();
    expectCleared(level, playLevel(level, follow(solution)), { nuked: solution.strands ?? false });
  });

  it('sets every clock by when the quota is home, with time for everybody and none to stand about', () => {
    // At the release rate the page opens on, so a clock never needs the slider.
    for (const level of LEVELS) {
      if (level.timeLimit === undefined) continue;
      const { quotaAt, saved, used, endedBy } = playLevel(level, follow(SOLUTIONS[level.id]));
      expect(level.timeLimit / quotaAt!, level.id).toBeGreaterThan(1.4);
      expect(level.timeLimit / quotaAt!, level.id).toBeLessThan(2.5);
      // Whoever is blown up on purpose is spent and not left behind.
      expect(saved + used.bomber, level.id).toBe(level.spawnCount);
      expect(endedBy, level.id).toBe('settled');
    }
  });

  it('asks for no tap that has to land within less than eight pixels', () => {
    // A critter walks a pixel a tick, so that is an eighth of a second.
    for (const level of LEVELS) {
      (SOLUTIONS[level.id].taps ?? []).forEach((row, i) =>
        row.forEach((tap, j) => {
          if (!tap.on) expect(windowOf(level, i, j), `${level.id}, the ${tap.skill}`).toBeGreaterThanOrEqual(8);
        })
      );
    }
  });

  // Three of them had one, and stood ten or twenty places too late for it. A
  // test to a level, since all of them in one outlast its time on a busy machine.
  const chores = (level: LevelDef): number => {
    const { used } = playLevel(level, follow(SOLUTIONS[level.id]));
    return Object.entries(used).reduce((n, [skill, spent]) => n + (skill === 'floater' ? 0 : spent), 0);
  };
  it.each(LEVELS.filter(level => chores(level) >= 2).map(level => level.id))('%s, of two taps or more, is not done with one', HEAVY, id => {
    const level = levelById(id);
    const { umbrellas } = SOLUTIONS[id];
    const wins: string[] = [];
    for (const [skill, dealt] of Object.entries(levelStock(level)) as [Skill, number][]) {
      if (dealt === 0 || skill === 'floater') continue;
      for (const dir of [1, -1] as const) {
        for (let x = 8; x < LEVEL_W - 6; x += 4) {
          const once = follow({ umbrellas, taps: [[{ skill, x: [x, x], dir }]] });
          if (playLevel(level, once, { maxTicks: 4000 }).saved >= level.needed) wins.push(`${skill} at ${x}`);
        }
      }
    }
    expect(wins).toEqual([]);
  });

  it.each([
    ['thin-ice', 'bomber'],
    ['traffic-duty', 'blocker'],
    ['hold-the-line', 'blocker'],
    ['down-and-up', 'builder'],
    ['cellar-door', 'basher'],
    ['cellar-door', 'digger'],
    ['steel-foot', 'builder'],
    ['steel-foot', 'basher'],
    ['three-basements', 'digger'],
    ['three-flights', 'builder'],
    ['the-island', 'builder'],
    ['both-ends-burning', 'digger'],
    ['both-ends-burning', 'basher'],
    ['hold-the-bridge', 'builder'],
    ['hold-the-bridge', 'blocker'],
    ['landing-pad', 'builder'],
    ['landing-pad', 'floater'],
    ['landing-pad', 'blocker'],
    ['second-hole', 'digger'],
    ['paper-wall', 'bomber'],
    ['back-to-back', 'blocker'],
    ['safety-net', 'builder'],
    ['three-doors', 'basher'],
    ['loft-and-ledge', 'digger'],
    ['loft-and-ledge', 'floater'],
    ['about-turn', 'blocker'],
    ['about-turn', 'builder'],
    ['well-house', 'basher'],
    ['well-house', 'digger'],
    ['the-switchback', 'builder'],
    ['over-the-edge', 'builder'],
    ['over-the-edge', 'floater'],
    ['side-door', 'digger'],
    ['side-door', 'basher'],
    ['twin-fuses', 'bomber'],
    ['upstairs-downstairs', 'digger'],
    ['upstairs-downstairs', 'builder'],
    ['top-to-bottom', 'floater'],
    ['top-to-bottom', 'digger'],
    ['top-to-bottom', 'basher'],
    ['top-to-bottom', 'builder'],
    ['every-trick', 'builder'],
    ['every-trick', 'blocker'],
    ['every-trick', 'bomber'],
    ['every-trick', 'digger'],
    ['every-trick', 'basher'],
    ['every-trick', 'floater']
  ] as const)('%s cannot be done its own way without the %s', (id, skill) => {
    const level = levelById(id);
    const { umbrellas, taps = [] } = SOLUTIONS[id];
    // What waited for the missing skill goes with it, or the row would stop there
    // and the test pass for want of anybody playing.
    const without = taps.map(row =>
      row
        .filter(tap => tap.skill !== skill && tap.on !== skill)
        .map(tap => ((skill as Skill) === 'builder' ? { ...tap, when: undefined } : tap))
    );
    const outcome = playLevel(level, follow({ umbrellas: (skill as Skill) === 'floater' ? undefined : umbrellas, taps: without }));
    expect(outcome.saved).toBeLessThan(level.needed);
  });

  it('every-trick uses all six skills', () => {
    const { used } = playLevel(levelById('every-trick'), follow(SOLUTIONS['every-trick']));
    expect(Object.values(used).every(n => n > 0)).toBe(true);
  });

  it('second-hole: a second hole right under the first kills everybody who falls through both', () => {
    // The whole of the level, so it has to be true: one floor is a safe fall and two are not.
    const under = follow({ taps: [[{ skill: 'digger', x: [150, 150], y: 49 }, { skill: 'digger', x: [150, 150], y: 99 }]] });
    const outcome = playLevel(levelById('second-hole'), under);
    expect(outcome.lost).toBeGreaterThan(levelById('second-hole').spawnCount / 2);
  });

  it.each([
    ['second-hole', undefined, 49, 99],
    ['every-trick', undefined, 39, 89],
    ['every-trick', 88, 39, 89]
  ] as const)('%s: two shafts one under the other never do, over the door or anywhere (umbrellas %s)', (id, umbrellas, upper, lower) => {
    const level = levelById(id);
    const [open = [], hold = []] = id === 'every-trick' ? SOLUTIONS[id].taps! : [];
    const opening = open.filter(tap => tap.skill === 'builder' || tap.skill === 'bomber');
    const wins: number[] = [];
    for (let x = 8; x < LEVEL_W - 8; x += 4) {
      const shafts = [upper, lower].map(y => ({ skill: 'digger' as const, x: [x, x + 1] as const, y }));
      if (playLevel(level, follow({ umbrellas, taps: [[...opening, ...shafts], hold] }), { maxTicks: 4000 }).saved >= level.needed) wins.push(x);
    }
    expect(wins).toEqual([]);
  });

  it.each(['hold-the-bridge', 'every-trick'])('%s: no place to start the bridge from makes up for not holding the crowd', id => {
    const level = levelById(id);
    const { umbrellas, taps = [] } = SOLUTIONS[id];
    const [first, ...rest] = taps[0].filter(tap => tap.skill !== 'blocker' && tap.on !== 'blocker');
    const more = rest.filter(tap => tap.on === 'builder');
    const after = rest.filter(tap => tap.on !== 'builder');
    const wins: string[] = [];
    let across = 0;
    for (let x = 30; x < 132; x++) {
      for (let bags = 2; bags <= level.stock!.builder!; bags++) {
        const row = [{ ...first, x: [x, x] as const }, ...Array.from({ length: bags - 1 }, () => more[0])];
        const { saved } = playLevel(level, follow({ umbrellas, taps: [row, after] }), { maxTicks: 4000 });
        across = Math.max(across, saved);
        if (saved >= level.needed) wins.push(`${x} with ${bags}`);
      }
    }
    expect(wins).toEqual([]);
    // It does get people across, only not enough of them, so the quota is what is tested.
    expect(across).toBeGreaterThan(level.needed / 2);
  });

  it('nobody falling to their death is let in at the door on the way past', () => {
    const level = levelById('first-steps');
    const falling = (fallDist: number, floater = false): Critter => ({
      ...createCritter(1, level.exit.x, level.exit.y - 4, 1), state: 'faller', fallDist, floater
    });
    expect(atExit(falling(SPLAT_DIST), level)).toBe(true);
    expect(atExit(falling(SPLAT_DIST + 1), level)).toBe(false);
    expect(atExit(falling(SPLAT_DIST + 1, true), level)).toBe(true);
  });

  it('steel-floor: proves the steel floor is a real wall — digging it saves no one', () => {
    // The counterfactual behind the hint: a digger dropped on the steel half
    // gives up on the spot, so nobody ever reaches the exit chamber.
    let dug = false;
    const outcome = playLevel(levelById('steel-floor'), ({ critters, assign }) => {
      if (dug) return;
      const w = critters.find(c => c.state === 'walker' && c.y === 119 && c.x >= 100 && c.x <= 200);
      if (w && assign(w, 'digger')) dug = true;
    });
    expect(outcome.saved).toBe(0);
    // And with the crowd left pacing above the steel, nothing in the level's
    // own rules ends it — the player does, by taking the hint and conceding.
    expect(outcome.nuked).toBe(true);
  });

  it('over-the-steel: proves the steel wall is basher-proof — bashing alone saves no one', () => {
    const outcome = playLevel(levelById('over-the-steel'), ({ critters, assign }) => {
      for (const c of critters) {
        if (c.state === 'walker' && c.dir === 1 && c.x >= 144 && c.x <= 148) assign(c, 'basher');
      }
    });
    expect(outcome.saved).toBe(0);
    // And with the crowd left pacing at the steel, nothing in the level's own
    // rules ends it — the player does, by taking the hint and conceding.
    expect(outcome.nuked).toBe(true);
  });

  it('steel-seam: proves the steel floor is a real wall — digging it saves no one', () => {
    // The counterfactual behind the hint: a digger on the steel half gives up on
    // the spot, so nobody ever reaches the exit chamber below.
    let dug = false;
    const outcome = playLevel(levelById('steel-seam'), ({ critters, assign }) => {
      if (dug) return;
      const w = critters.find(c => c.state === 'walker' && c.y === 123 && c.x >= 120 && c.x <= 220);
      if (w && assign(w, 'digger')) dug = true;
    });
    expect(outcome.saved).toBe(0);
    // And with the crowd left pacing above the steel, nothing in the level's
    // own rules ends it — the player does, by taking the hint and conceding.
    expect(outcome.nuked).toBe(true);
  });

  it('across-the-gorge started too soon meets the quota and loses the bonus', () => {
    // The other half of #280's goal. Making the bonus reachable everywhere is
    // only worth something if it can still be missed, so here is the same level
    // with the bridge begun a few steps short of the edge: it takes longer to
    // reach the far side, and the next critter out walks off its tip.
    const level = levelById('across-the-gorge');
    const [first, ...more] = SOLUTIONS[level.id].taps![0];
    const outcome = playLevel(level, follow({ taps: [[{ ...first, x: [140, 142] }, ...more]] }));
    expect(outcome.saved).toBeGreaterThanOrEqual(level.needed);
    expect(outcome.lost).toBeGreaterThan(0);
    expect(
      levelBonuses({ saved: outcome.saved, needed: level.needed, lost: outcome.lost, ticks: outcome.ticks, par: level.par }).perfect
    ).toBe(0);
    // And one bag alone never gets there, as the hint says.
    for (let x = 130; x <= 150; x += 2) {
      expect(playLevel(level, follow({ taps: [[{ ...first, x: [x, x] }]] })).saved).toBe(0);
    }
  });

  it('last-stand needs a third tap where the-gauntlet needs two', () => {
    // The order puts Last Stand above The Gauntlet. This is that claim as a
    // measurement rather than an authored number, and it is the claim the old data
    // could not support, because the two levels were the same level.
    //
    // Play it with the *shape* of the Gauntlet's solution — bash the left wall, ramp the
    // right crowd over the steel — and it falls short, because here the ramp only
    // drops that crowd into a pocket behind a second earth wall. The ramp window is
    // read off the level's own steel stub rather than pinned, so this stays a
    // statement about what the level asks and not about where a rect happens to sit:
    // give it the Gauntlet's geometry and the two assignments clear it, and this goes red.
    const steel = levelById('last-stand').shapes.find(sh => sh.kind === 'rect' && sh.material === 'steel');
    expect(steel, 'it should still field a steel stub for the right crowd').toBeTruthy();
    const rampFrom = steel!.x + steel!.w - 1 + 8;

    let bashed = false;
    let built = false;
    const outcome = playLevel(
      levelById('last-stand'),
      ({ critters, assign }) => {
        if (!bashed) {
          const w = critters.find(
            c => c.state === 'walker' && c.dir === 1 && c.y === 179 && c.x >= 104 && c.x <= 108
          );
          if (w && assign(w, 'basher')) bashed = true;
        }
        if (!built) {
          const w = critters.find(
            c =>
              c.state === 'walker' &&
              c.dir === -1 &&
              c.y === 179 &&
              c.x >= rampFrom &&
              c.x <= rampFrom + 4
          );
          if (w && assign(w, 'builder')) built = true;
        }
      }
    );
    expect(bashed && built, 'both of the Gauntlet\u2019s taps should land here too').toBe(true);
    expect(outcome.saved).toBeLessThan(levelById('last-stand').needed);
  });
});

describe('levels — no level is ever unescapable', () => {
  // A crowd can run out of ways home without anyone dying: a walker pacing a
  // pocket it cannot climb out of is neither dead nor a blocker, so the "all
  // out, only blockers left" end condition never matches it. Twenty-one of the
  // levels can reach that state, and the game deliberately does not end them:
  // three rounds of trying to tell "stuck" from "thinking" automatically each
  // took a run off a player who was still playing. What answers them instead is
  // the player: the game says the crowd looks stuck and names the Nuke button,
  // and the button always works. These tests prove both halves.

  /** Every level, played by nobody who ever reaches for the button. */
  const abandoned = () =>
    LEVELS.map(level => playLevel(level, () => {}, { nukeWhenStuck: false, maxTicks: 8000 }));

  it('twenty-one levels never resolve on their own', HEAVY, () => {
    // The record of which crowds cannot get home by themselves: no clock, no
    // blockers, nobody dying. If a terrain change frees one of them the list
    // moves, and should be measured again rather than deleted.
    const ends = abandoned();
    const hung = LEVELS.filter((_, i) => ends[i].endedAt === null).map(level => level.id);
    expect(hung).toEqual([
      'dig-down',
      'thin-ice',
      'steel-floor',
      'over-the-wall',
      'step-up',
      'second-hole',
      'steel-seam',
      'over-the-steel',
      'paper-wall',
      'second-wind',
      'three-basements',
      'three-flights',
      'three-doors',
      'cellar-door',
      'loft-and-ledge',
      'well-house',
      'the-switchback',
      'down-and-up',
      'wall-and-step',
      'steel-foot',
      'up-and-over'
    ]);
    for (const o of ends) expect(o.nuked).toBe(false);
  });

  it('every level, those twenty-one included, is resolvable by the player', () => {
    // The guarantee itself, and the headline the fix now makes: a player who
    // takes the hint the game gives them ends the level, on every level, with no
    // input beyond the button. Nothing here waits on a clock the player cannot
    // see, and nothing ends a level the player has not ended.
    for (const level of LEVELS) {
      const outcome = playLevel(level, () => {});
      expect(outcome.endedAt).not.toBeNull();
      expect(outcome.endedAt).toBeLessThan(RESOLVE_BY);
    }
  });

  it('over-the-wall: an untouched level hangs, and the hint fires before the nuke ends it', () => {
    // The issue's headline repro: this level needs a basher, so with no player
    // input at all every critter paces between the left wall and the pillar,
    // forever. Nothing in the level's own rules stops it, and nothing in the
    // game's does either — so it is still running when the guard trips.
    const abandonedRun = playLevel(levelById('over-the-wall'), () => {}, { nukeWhenStuck: false, maxTicks: 8000 });
    expect(abandonedRun.endedAt).toBeNull();
    expect(abandonedRun.saved).toBe(0);

    // The same level, played by someone who reads the hint. It ends — promptly,
    // and by their own hand.
    const escaped = playLevel(levelById('over-the-wall'), () => {});
    expect(escaped.nuked).toBe(true);
    expect(escaped.endedBy).toBe('settled');
    expect(escaped.endedAt).not.toBeNull();
    expect(escaped.endedAt).toBeLessThan(RESOLVE_BY);
    // The wait in front of the frozen field is not billed to the player: the
    // level is scored at the tick it last moved, a full window earlier.
    expect(escaped.endedAt! - escaped.ticks).toBeGreaterThanOrEqual(STUCK_TICKS);
  });

  it.each(['down-and-up', 'long-way-home'])('%s: a stranded critter does not hang a level already won', id => {
    // Both leave one critter pacing an 8px pocket with the quota home, and the
    // game keeps offering the player the chance to go back for it. What ends it
    // is the player, and the level is billed at the tick the field froze rather
    // than the tick they conceded on, so the speed bonus still pays.
    const level = levelById(id);
    const outcome = playLevel(level, follow(SOLUTIONS[id]));
    expect(outcome.saved).toBeGreaterThanOrEqual(level.needed);
    expect(outcome.nuked).toBe(true);
    expect(outcome.endedBy).toBe('settled');
    expect(outcome.endedAt).toBeLessThan(RESOLVE_BY);
    expect(outcome.endedAt! - outcome.ticks).toBeGreaterThanOrEqual(STUCK_TICKS);
    expect(timeBonusFor(level, outcome)).toBeGreaterThan(0);
  });

  it('an authored clock still ends its level, with nobody touching anything', () => {
    // A `timeLimit` is a race the level was designed around and the only ending
    // with a countdown on screen, so it must survive the rework: Beat the Clock
    // ends at its clock even when the player never reaches for the button.
    const timed = levelById('beat-the-clock');
    expect(timed.timeLimit).toBeDefined();
    const outcome = playLevel(timed, () => {}, { interval: 80, nukeWhenStuck: false });
    expect(outcome.endedAt).toBe(timed.timeLimit);
    expect(outcome.endedBy).toBe('clock');
    expect(outcome.nuked).toBe(false);
    // And it is billed for the whole clock. This crowd stands still for most of
    // it, so discounting the standstill would hand back time the countdown on
    // screen really burned — and hand back more of it the longer the player left
    // the field alone, which is worth points on a level whose par the clock
    // outlasts. game.ts scores `finishLevel` on this same number.
    expect(outcome.ticks).toBe(timed.timeLimit);
  });

  it('a lit bomber fuse really goes off, so the dealt reserve is a real move', () => {
    // The harness deals itself the same two-bomber reserve the browser grants,
    // which is only honest if it also burns the fuse down and detonates. This one
    // is the hung repro: spend a blast on the first critter out and the crowd is
    // one smaller and the terrain has a fresh crater, neither of which happens
    // if the fuse is merely handed out.
    let lit: Critter | null = null;
    let versionAtLight = -1;
    let versionAtEnd = -1;
    playLevel(
      levelById('over-the-wall'),
      ({ critters, bmp, assign }) => {
        if (!lit) {
          const c = critters.find(x => x.state === 'walker');
          if (c && assign(c, 'bomber')) {
            lit = c;
            versionAtLight = bmp.version;
          }
        }
        versionAtEnd = bmp.version;
      },
      { maxTicks: BOMBER_FUSE + 400, nukeWhenStuck: false }
    );
    expect(lit).not.toBeNull();
    expect(lit!.fuse).toBeLessThanOrEqual(0);
    expect(isActive(lit!)).toBe(false);
    expect(lit!.state).toBe('splatted');
    // The blast is a real crater, not just a retired critter.
    expect(versionAtEnd).toBeGreaterThan(versionAtLight);
  });
});

describe('stall — standstill detection', () => {
  const field = (critters: Critter[], over: Partial<FieldState> = {}): FieldState => ({
    critters,
    saved: 0,
    spawned: 1,
    terrainVersion: 0,
    stock: 0,
    ...over
  });

  it('never trips while a critter is covering new ground', () => {
    const c = createCritter(1, 4, 159, 1);
    const watch = createStallWatch();
    for (let t = 0; t < STUCK_TICKS * 2; t++) {
      c.x += 1;
      watch.observe(field([c]));
    }
    expect(watch.idleTicks).toBe(0);
    expect(watch.stuck).toBe(false);
  });

  it('trips one standstill window after a critter starts pacing a pocket', () => {
    const c = createCritter(1, 100, 159, 1);
    const watch = createStallWatch();
    let trippedAt: number | null = null;
    for (let t = 1; t <= STUCK_TICKS * 2 && trippedAt === null; t++) {
      // An eight-pixel pocket, walked end to end and back.
      c.x = 100 + Math.abs((t % 16) - 8);
      watch.observe(field([c]));
      if (watch.stuck) trippedAt = t;
    }
    // One lap to cover the pocket, then the window — and not a tick sooner.
    expect(trippedAt).toBeGreaterThan(STUCK_TICKS);
    expect(trippedAt).toBeLessThanOrEqual(STUCK_TICKS + 16);
  });

  it('starts the count over for a rescue, a terrain edit, or a skill spent', () => {
    const c = createCritter(1, 100, 159, 1);
    const watch = createStallWatch();
    const settle = () => {
      for (let t = 0; t < 50; t++) watch.observe(field([c]));
      expect(watch.idleTicks).toBeGreaterThan(0);
    };
    settle();
    watch.observe(field([c], { saved: 1 }));
    expect(watch.idleTicks).toBe(0);

    for (let t = 0; t < 50; t++) watch.observe(field([c], { saved: 1 }));
    watch.observe(field([c], { saved: 1, terrainVersion: 7 }));
    expect(watch.idleTicks).toBe(0);

    for (let t = 0; t < 50; t++) watch.observe(field([c], { saved: 1, terrainVersion: 7 }));
    watch.observe(field([c], { saved: 1, terrainVersion: 7, stock: 3 }));
    expect(watch.idleTicks).toBe(0);
  });

  it('forgets everything when a level loads', () => {
    const c = createCritter(1, 100, 159, 1);
    const watch = createStallWatch();
    for (let t = 0; t <= STUCK_TICKS; t++) watch.observe(field([c]));
    expect(watch.stuck).toBe(true);
    watch.reset();
    expect(watch.idleTicks).toBe(0);
    expect(watch.stuck).toBe(false);
  });
});

describe('stall — the end-of-level verdict', () => {
  /** A level mid-play: everyone out, crowd still walking, no authored clock. */
  const state = (over: Partial<EndConditionState> = {}): EndConditionState => ({
    allOut: true,
    onlyBlockersLeft: false,
    ticks: 1000,
    conceded: false,
    ...over
  });

  it('says nothing while the level is still being played', () => {
    expect(levelEnding(state())).toBeNull();
    // Nor while the hatch is still emptying.
    expect(levelEnding(state({ allOut: false }))).toBeNull();
  });

  it('settles a crowd that is all blockers, ahead of every other ending', () => {
    expect(levelEnding(state({ onlyBlockersLeft: true }))).toBe('settled');
    // Even on the exact tick an authored clock expires: the crowd resolved, so
    // the result should not read as a race lost.
    expect(
      levelEnding(state({ onlyBlockersLeft: true, ticks: 2700, timeLimit: 2700 }))
    ).toBe('settled');
  });

  it('never ends an untimed level, however long it has gone nowhere', () => {
    // The load-bearing negative, and the whole change of approach. Three
    // automatic endings lived here in turn, and each one took a run off a player
    // who was still playing: a hidden clock, then a standstill window, then a
    // stock-gated window with a minute-long backstop that ended the run and
    // submitted it. Nothing may end an untimed level but the crowd resolving or
    // the player conceding, so a level left running for an hour is still open.
    expect(levelEnding(state({ ticks: 60 * 60 * 60 }))).toBeNull();
  });

  it('ends a timed level on its clock, and only a timed one', () => {
    expect(levelEnding(state({ ticks: 2699, timeLimit: 2700 }))).toBeNull();
    expect(levelEnding(state({ ticks: 2700, timeLimit: 2700 }))).toBe('clock');
    expect(levelEnding(state({ ticks: 100000 }))).toBeNull();
  });

  it('stands the clock down once the player has conceded', () => {
    // The nuke chain is already ending the level; a timeout framing would coach
    // them to speed up instead of reading as the failure they chose.
    expect(levelEnding(state({ ticks: 2700, timeLimit: 2700, conceded: true }))).toBeNull();
  });

  it('settles the empty field a nuke leaves behind', () => {
    // The player's escape hatch resolves the level through the ordinary crowd
    // ending: once the chain has cleared the field there is nobody left who is
    // not a blocker, so `settled` answers even though the player conceded.
    expect(levelEnding(state({ onlyBlockersLeft: true, conceded: true }))).toBe('settled');
  });
});

describe('score — combos', () => {
  it('pays the base amount for an isolated rescue', () => {
    const c = comboOnRescue(newCombo(), 100);
    expect(c.streak).toBe(1);
    expect(rescuePoints(c.streak)).toBe(RESCUE_POINTS);
  });

  it('chains rescues inside the window and pays more per link', () => {
    let c = comboOnRescue(newCombo(), 100);
    c = comboOnRescue(c, 100 + COMBO_WINDOW);
    expect(c.streak).toBe(2);
    expect(rescuePoints(c.streak)).toBe(RESCUE_POINTS + COMBO_STEP);
    c = comboOnRescue(c, 100 + COMBO_WINDOW + 10);
    expect(c.streak).toBe(3);
    expect(rescuePoints(c.streak)).toBe(RESCUE_POINTS + 2 * COMBO_STEP);
  });

  it('resets the streak when the window lapses', () => {
    let c = comboOnRescue(newCombo(), 100);
    c = comboOnRescue(c, 100 + COMBO_WINDOW + 1);
    expect(c.streak).toBe(1);
  });

  it('caps the per-link bonus at COMBO_MAX_STREAK', () => {
    expect(rescuePoints(COMBO_MAX_STREAK)).toBe(
      RESCUE_POINTS + (COMBO_MAX_STREAK - 1) * COMBO_STEP
    );
    expect(rescuePoints(COMBO_MAX_STREAK + 10)).toBe(rescuePoints(COMBO_MAX_STREAK));
  });
});

describe('score — end-of-level bonuses', () => {
  const base = { saved: 5, needed: 5, lost: 0, ticks: 1000, par: 2000 };

  it('pays nothing on a failed quota', () => {
    const b = levelBonuses({ ...base, saved: 4 });
    expect(b).toEqual({ time: 0, perfect: 0, overQuota: 0, total: 0 });
  });

  it('scales the time bonus linearly down to zero at par', () => {
    expect(levelBonuses({ ...base, ticks: 0 }).time).toBe(TIME_BONUS_MAX);
    expect(levelBonuses({ ...base, ticks: 1000 }).time).toBe(TIME_BONUS_MAX / 2);
    expect(levelBonuses({ ...base, ticks: 2000 }).time).toBe(0);
    expect(levelBonuses({ ...base, ticks: 5000 }).time).toBe(0);
  });

  it('pays the perfect bonus only when the level killed nobody', () => {
    expect(levelBonuses({ ...base, lost: 0 }).perfect).toBe(PERFECT_BONUS);
    expect(levelBonuses({ ...base, lost: 1 }).perfect).toBe(0);
  });

  it('pays per rescue beyond the quota', () => {
    expect(levelBonuses({ ...base, saved: 8 }).overQuota).toBe(3 * OVER_QUOTA_POINTS);
    expect(levelBonuses({ ...base, saved: 5 }).overQuota).toBe(0);
  });

  it('totals the three bonuses', () => {
    const b = levelBonuses({ ...base, saved: 10, ticks: 0 });
    expect(b.total).toBe(b.time + b.perfect + b.overQuota);
    expect(b.total).toBe(TIME_BONUS_MAX + PERFECT_BONUS + 5 * OVER_QUOTA_POINTS);
  });
});

/**
 * The Amiga palette (#414): every act is Paula's four channels, two hard left
 * and two hard right, one of them a tracker kit and one an arpeggiated chord
 * channel in place of a pad, with no echo. The gates in `music.test.ts` hold
 * the scores to their length, rhythm and seam; this pins the sound the brief
 * asks for, which those gates cannot see.
 */
describe('Critter Rescue music, the Amiga palette', () => {
  const sounding = (line: Note[]) => line.filter(n => n.freq > 0 || n.drum);
  const linesOf = (music: GameAudioOptions, t: number) => Object.values(music.form!.sections).map(lines => lines[t]);
  const ACTS = ACT_MUSIC.map((music, act) => ({ act: act + 1, music }));

  it.each(ACTS)('plays Act $act on four hard-panned channels, dry', ({ music }) => {
    expect(music.tracks).toHaveLength(4);
    expect(music.tracks.map(t => t.pan).sort()).toEqual([-1, -1, 1, 1]);
    expect(music.echo).toBeUndefined();
    for (const track of music.tracks) {
      expect(track.envelope).toBeUndefined();
      expect(track.detune ?? 0).toBe(0);
      expect(track.vibrato ?? 0).toBe(0);
    }
  });

  it.each(ACTS)('gives Act $act one tracker kit, sampled voices, and a chord channel of arpeggios', ({ music }) => {
    const kits = music.tracks.filter((_, t) => linesOf(music, t).every(line => sounding(line).every(n => n.drum)));
    expect(kits).toHaveLength(1);
    for (const track of music.tracks.filter(t => !kits.includes(t))) {
      expect(track.wavetable?.bits).toBe(8);
      expect(track.adsr).toBeDefined();
    }
    const chords = music.tracks.findIndex(t => t.name === 'chords');
    for (const line of linesOf(music, chords)) {
      for (const note of sounding(line)) expect(note.arp?.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('gives every act its own tempo and key, and a danger variant only to the timed acts', () => {
    expect(new Set(ACT_MUSIC.map(m => m.tempo)).size).toBe(4);
    expect(new Set(ACT_MUSIC.map(m => ((Math.round(12 * Math.log2(m.tonic! / 440)) % 12) + 12) % 12)).size).toBe(4);
    // A danger variant is only ever heard on a timed level, so it belongs to
    // exactly the acts that hold one.
    const timed = new Set(LEVELS.flatMap((level, i) => (level.timeLimit !== undefined ? [actOf(i)] : [])));
    expect(ACT_MUSIC.map(m => m.form?.danger !== undefined)).toEqual(ACT_MUSIC.map((_, act) => timed.has(act)));
    expect([...timed].sort()).toEqual([2, 3]);
  });

  it('writes every stinger and ending on all four channels, the kit included', () => {
    for (const music of ACT_MUSIC) {
      const kit = music.tracks.findIndex(t => t.name === 'drums');
      for (const name of ['cleared', 'perfect', 'over', 'victory', 'curtain']) {
        const lines = music.stingers![name];
        expect(lines).toHaveLength(4);
        expect(lines[kit].some(n => n.drum)).toBe(true);
      }
    }
  });

  /** Semitones above C, 0-11. */
  const pitchClass = (hz: number) => ((Math.round(12 * Math.log2(hz / p('C4'))) % 12) + 12) % 12;

  it.each(ACTS)(
    "opens Act $act on a two-bar vamp: its dominant under the kit, then a pickup that steps into the tune (#417)",
    ({ music }) => {
      const intro = music.form!.intro!;
      expect(intro).toHaveLength(4);
      const beats = (l: Note[]) => l.reduce((sum, n) => sum + n.beats, 0);
      for (const l of intro) expect(beats(l)).toBe(8);
      const at = (name: string) => music.tracks.findIndex(t => t.name === name);
      // The chord channel stays arpeggios, on the dominant seventh.
      const fifth = (pitchClass(music.tonic!) + 7) % 12;
      for (const n of sounding(intro[at('chords')])) {
        expect(n.arp).toEqual([0, 4, 7, 10]);
        expect(pitchClass(n.freq)).toBe(fifth);
      }
      expect(intro[at('drums')].some(n => n.drum)).toBe(true);
      // The lead waits a bar, and its last note is a step (or the Can-Can's
      // fourth) from the tune's first, never the tonic itself.
      const lead = intro[at('lead')];
      expect(sounding(lead.slice(0, 1))).toEqual([]);
      const last = sounding(lead).at(-1)!;
      const first = sounding(music.form!.sections[music.form!.order[0]][at('lead')])[0];
      expect(pitchClass(last.freq)).not.toBe(pitchClass(music.tonic!));
      expect(Math.abs(12 * Math.log2(first.freq / last.freq))).toBeLessThanOrEqual(5);
    }
  );
});

/**
 * The acts' levels (#439). Act II used to render about 3 dB under the other
 * acts by RMS: its harpsichord sample decays to a 0.3 sustain from a bright,
 * peaky table, and Mozart's left hand gives the bass one eighth a chord. A
 * render needs an `OfflineAudioContext`, which Node lacks, so this estimates a
 * pass's level from what sets it: each pitched note's energy under the
 * engine's ADSR (a linear attack, an exponential decay to the sustain, the
 * hold, an exponential release), times its voice volume and note gain
 * squared, times the RMS of its voice's cycle at unit peak, over the pass's
 * length. The kit and the Paula filter are left out, the kit being a few per
 * cent of any act's energy. Against renderScore it agrees to about 0.3 dB: it
 * puts Act II 3.0 dB under the others' mean before the fix (rendered: 3.1)
 * and 0.6 after (rendered: 0.8). Dropping either half of the fix (the lead's
 * level or the accompaniment's), or lowering the harpsichord's sustain to 0.1,
 * trips the 1.2 dB bound.
 */
describe('Critter Rescue music, one level across the acts (#439)', () => {
  type Voice = GameAudioOptions['tracks'][number];
  /** Where the engine's exponential release ends. */
  const ADSR_FLOOR = 0.0001;

  /** RMS of a voice's cycle at unit peak, drawn as the engine draws a `harmonics` table. */
  function cycleRms(track: Voice): number {
    const table = track.wavetable!;
    let cycle = table.samples;
    if (!cycle) {
      const drawn = Array.from({ length: 32 }, (_, k) =>
        table.harmonics!.reduce((sum, level, i) => sum + level * Math.sin((2 * Math.PI * (i + 1) * k) / 32), 0)
      );
      const top = Math.max(...drawn.map(Math.abs));
      cycle = drawn.map(v => v / top);
    }
    return Math.sqrt(cycle.reduce((sum, v) => sum + v * v, 0) / cycle.length);
  }

  /** The integral of a unit-peak ADSR's level squared over a note held `held` seconds, its release included. */
  function envelopeEnergy(adsr: NonNullable<Voice['adsr']>, held: number): number {
    const { attack, decay, sustain, release } = adsr;
    const ring = (level: number) => (level * level * release) / (2 * Math.log(level / ADSR_FLOOR));
    if (attack >= held) {
      const top = held / attack;
      return (top * top * held) / 3 + ring(top);
    }
    const reach = Math.min(decay, held - attack);
    const end = Math.pow(sustain, reach / decay);
    const decayed = (decay * (end * end - 1)) / (2 * Math.log(sustain));
    return attack / 3 + decayed + end * end * (held - attack - reach) + ring(end);
  }

  /** One pass of an act's form as mean power in decibels, on a scale shared by every act. */
  function passLevel(music: GameAudioOptions): number {
    const form = music.form!;
    const seconds = 60 / music.tempo!;
    let energy = 0;
    let beats = 0;
    for (const name of form.order) beats += form.sections[name][0].reduce((sum, n) => sum + n.beats, 0);
    music.tracks.forEach((track, t) => {
      if (!track.wavetable) return;
      const scale = ((track.volume ?? 1) * cycleRms(track)) ** 2;
      for (const name of form.order) {
        for (const note of form.sections[name][t]) {
          if (note.freq > 0) energy += scale * (note.gain ?? 1) ** 2 * envelopeEnergy(track.adsr!, note.beats * seconds);
        }
      }
    });
    return 10 * Math.log10(energy / (beats * seconds));
  }

  it('keeps every act within 1.2 dB of the mean of the others', () => {
    const levels = ACT_MUSIC.map(passLevel);
    const gaps = levels.map((level, act) => {
      const others = levels.filter((_, other) => other !== act);
      return +Math.abs(level - others.reduce((sum, l) => sum + l, 0) / others.length).toFixed(2);
    });
    expect(gaps.every(gap => gap < 1.2), `gaps from the other acts' mean, Act I to IV: ${gaps.join(', ')} dB`).toBe(true);
  });
});
