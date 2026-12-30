import { describe, expect, it } from 'vitest';
import { NEUTRAL_INPUT, createMatch, keeperHolds, passTarget, tickMatch, type MatchInput, type MatchState } from '../../src/games/football/match';
import { CENTRE_X, CENTRE_Y, PITCH_L, attackDir, carryLead, stepCamera } from '../../src/games/football/pitch';
import { promptFor } from '../../src/games/football/prompts';
import { mirrored } from '../../src/games/football/duel/stream';
import { POLICIES } from './football-policies';
import { AWAY, DT, HOME, playMatch } from './football-paired';
import { seededRandom } from './seeded-random';

const press = (over: Partial<MatchInput>): MatchInput => ({ ...NEUTRAL_INPUT, ...over });

/** Open play with everybody out of the way in a corner, and man 5 of ours on the ball in the middle. */
function scene(seed = 3): MatchState {
  const m = createMatch({ rng: seededRandom(seed), difficulty: 0.25 });
  m.phase = 'play';
  m.sinceDead = 10;
  m.players.forEach((side, s) => side.forEach((p, i) => i && Object.assign(p, { x: 14 + i * 3, y: s ? 14 : PITCH_L - 14 })));
  Object.assign(m.players[0][5], { x: CENTRE_X, y: CENTRE_Y, fx: 1, fy: 0 });
  m.owner = { side: 0, idx: 5 };
  m.controlled = 5;
  return m;
}
const at = (deg: number, d: number) => ({
  x: CENTRE_X + Math.cos((deg * Math.PI) / 180) * d,
  y: CENTRE_Y + Math.sin((deg * Math.PI) / 180) * d
});

describe('who a pass finds', () => {
  it('is somebody well off the stick when nobody is nearer to it', () => {
    const m = scene();
    Object.assign(m.players[0][6], at(60, 90));
    expect(passTarget(m, 0)).toBe(6);
    tickMatch(m, DT, press({ x: 1, c: true }));
    expect(m.passTarget).toBe(6);
    expect(m.ball.vy).toBeGreaterThan(50);
  });

  it('is still the man in front when there is one, and never one behind', () => {
    const m = scene();
    Object.assign(m.players[0][6], at(60, 60));
    Object.assign(m.players[0][4], at(20, 150));
    expect(passTarget(m, 0)).toBe(4);
    // And of two in front, the one who is free rather than the one most nearly ahead.
    const two = scene();
    Object.assign(two.players[0][6], at(5, 90));
    Object.assign(two.players[1][6], at(5, 96));
    Object.assign(two.players[0][4], at(-28, 90));
    expect(passTarget(two, 0)).toBe(4);
    const alone = scene();
    Object.assign(alone.players[0][6], at(100, 60));
    expect(passTarget(alone, 0)).toBe(-1);
  });

  it('is marked right: the man with the mark is the man it goes to', () => {
    let passes = 0;
    for (let seed = 0; seed < 6; seed++) {
      const m = createMatch({ rng: seededRandom(seed * 53 + 2), difficulty: 0.45 });
      const play = POLICIES.novice();
      for (let t = 0; t < 12000 && m.phase !== 'over'; t++) {
        const input = play(m, DT);
        const owner = m.owner;
        const p = owner?.side === 0 && owner.idx === m.controlled && !m.restart ? m.players[0][owner.idx] : null;
        const kicks = p && input.c && !m.prev.c && Math.hypot(input.x, input.y) > 0.2;
        if (kicks) Object.assign(p, { fx: input.x / Math.hypot(input.x, input.y), fy: input.y / Math.hypot(input.x, input.y) });
        const marked = passTarget(m, 0);
        tickMatch(m, DT, input);
        if (!kicks || m.passInFlight !== 0) continue;
        passes++;
        expect(m.passTarget).toBe(marked);
      }
    }
    expect(passes).toBeGreaterThan(10);
  });

  it('finds a team-mate for a beginner more often than not', () => {
    let [played, found] = [0, 0];
    for (let i = 0; i < 80; i++) {
      const { stats } = playMatch(POLICIES.novice(), 0.45, 7000 + i * 131, [HOME, AWAY], false, 0.7).match;
      played += stats.groundPasses[0];
      found += stats.groundPassesCompleted[0];
    }
    expect(found / played).toBeGreaterThan(0.5);
  });

  it('opens nothing up straight from a kick-off', () => {
    const received = (sinceDead: number) => {
      const m = scene();
      Object.assign(m.players[0][6], at(0, 80));
      m.sinceDead = sinceDead;
      tickMatch(m, DT, press({ x: 1, c: true }));
      for (let i = 0; i < 60 && !m.owner; i++) tickMatch(m, DT);
      expect(m.owner).toEqual({ side: 0, idx: 6 });
      return m.assist;
    };
    expect(received(0)).toBeNull();
    expect(received(10)).not.toBeNull();
  });
});

describe('our own keeper with the ball', () => {
  function held(seed = 3): MatchState {
    const m = scene(seed);
    const k = m.players[0][0];
    const dir = attackDir(0, m.swapped);
    Object.assign(m.players[0][6], { x: k.x - 90, y: k.y + dir * 70 });
    Object.assign(m.players[0][4], { x: k.x + 90, y: k.y + dir * 70 });
    // A loose ball that he gathers, so that he has it as he has it in a match.
    m.owner = null;
    Object.assign(m.ball, { x: k.x, y: k.y + dir * 6, z: 0, vx: 0, vy: 0, vz: 0 });
    tickMatch(m, DT);
    expect(m.owner).toEqual({ side: 0, idx: 0 });
    return m;
  }
  const wait = (m: MatchState, input: MatchInput, ticks: number) => {
    for (let i = 0; i < ticks; i++) tickMatch(m, DT, input);
  };

  it('throws it to the man he is turned to', () => {
    for (const [x, idx] of [[-1, 6], [1, 4]]) {
      const m = held();
      wait(m, press({ x }), 20);
      expect(promptFor(m)).toEqual(['kick', 'kick', 'short']);
      expect(passTarget(m, 0)).toBe(idx);
      tickMatch(m, DT, press({ x, c: true }));
      expect(m.passTarget).toBe(idx);
      for (let i = 0; i < 90 && !m.owner; i++) tickMatch(m, DT);
      expect(m.owner).toEqual({ side: 0, idx });
    }
  });

  it('kicks it long where the stick points, and never at his own net', () => {
    for (const stick of [{ x: 1 }, { x: -1 }, { y: 1 }, { y: -1 }]) {
      const m = held();
      const dir = attackDir(0, m.swapped);
      wait(m, press(stick), 20);
      tickMatch(m, DT, press({ ...stick, a: true }));
      expect(m.owner).toBeNull();
      expect(m.ball.vy * dir).toBeGreaterThan(20);
      expect(Math.sign(Math.round(m.ball.vx))).toBe('x' in stick ? stick.x : 0);
      expect(m.ball.vz).toBeGreaterThan(100);
    }
  });

  it('keeps an aimed kick on the pitch, from anywhere in his box', () => {
    let out = 0;
    for (const x of [-1, 1])
      for (const y of [0, -1, 1])
        for (const off of [-60, 0, 60]) {
          const m = held();
          m.players.forEach(side => side.slice(1).forEach((p, i) => Object.assign(p, { x: 14 + i * 3, y: m.players[0][0].y })));
          m.players[0][0].x += off;
          m.keepers[0].hold = 1;
          tickMatch(m, DT, press({ x, y, b: true }));
          const dir = attackDir(0, m.swapped);
          expect(m.ball.vy * dir).toBeGreaterThan(20);
          // It is down after 0.9 s, and somebody has the better part of another to get to it.
          for (let i = 0; i < 95 && m.phase === 'play' && !m.owner; i++) tickMatch(m, DT);
          if (m.phase !== 'play') out++;
        }
    expect(out).toBe(0);
  });

  it('kicks it up the pitch, and says so, when there is nobody to throw to', () => {
    const m = held();
    const dir = attackDir(0, m.swapped);
    for (const idx of [4, 6]) m.players[0][idx].y = m.players[0][0].y + dir * 300;
    wait(m, press({ x: 1 }), 20);
    for (const idx of [4, 6]) m.players[0][idx].y = m.players[0][0].y + dir * 300;
    expect(passTarget(m, 0)).toBe(-1);
    expect(promptFor(m)).toEqual(['kick', 'kick', 'kick']);
    tickMatch(m, DT, press({ x: 1, c: true }));
    expect(m.ball.vx).toBeCloseTo(0);
    expect(m.ball.vy * dir).toBeGreaterThan(200);
  });

  it('finds his man with most throws, and never gets one back himself', () => {
    let thrown = 0;
    let found = 0;
    for (let seed = 0; seed < 40; seed++) {
      const m = createMatch({ rng: seededRandom(seed * 71 + 9), difficulty: 0.45 });
      const play = POLICIES.novice();
      let away = -1;
      let stick = { x: 0, y: 0 };
      for (let t = 0; t < 12000 && m.phase !== 'over'; t++) {
        const has = keeperHolds(m, 0);
        if (has && t % 40 === 0) stick = { x: ((t / 40) % 3) - 1, y: ((t / 40) % 2) * attackDir(0, m.swapped) };
        const marked = passTarget(m, 0);
        const c = has && t % 40 === 20 && marked > 0 && m.keepers[0].hold < 1.7;
        const saves = m.stats.saves[0];
        tickMatch(m, DT, has ? press({ ...stick, c }) : away > 0 ? NEUTRAL_INPUT : play(m, DT));
        if (c) {
          thrown++;
          away = marked;
          expect(m.stats.saves[0]).toBe(saves);
          expect(m.ball.vy * attackDir(0, m.swapped)).toBeGreaterThan(0);
        }
        if (away < 0) continue;
        if (m.phase !== 'play' || m.passInFlight !== 0) {
          expect(m.owner).not.toEqual({ side: 0, idx: 0 });
          if (m.owner?.side === 0 && m.owner.idx === away) found++;
          away = -1;
        }
      }
    }
    expect(thrown).toBeGreaterThan(40);
    expect(found / thrown).toBeGreaterThan(0.7);
  });

  it('does nothing with a button that was meant for the tackle before it', () => {
    const m = held();
    tickMatch(m, DT, press({ a: true }));
    expect(m.owner).toEqual({ side: 0, idx: 0 });
  });

  it('clears it by himself when he is left alone, long and after two seconds', () => {
    const m = held();
    let ticks = 0;
    while (m.owner && ticks++ < 200) tickMatch(m, DT);
    expect(ticks * DT).toBeCloseTo(2, 1);
    expect(m.passTarget).toBe(-1);
    expect(m.ball.vz).toBeGreaterThan(100);
  });

  it('is given as long to look round in the hands of a second person, and the CPU is not', () => {
    for (const humans of [1, 2] as const) {
      const m = createMatch({ rng: seededRandom(3), difficulty: 0.25, humans });
      m.phase = 'play';
      m.players.forEach((side, s) => side.forEach((p, i) => i && Object.assign(p, { x: 14 + i * 3, y: s ? 14 : PITCH_L - 14 })));
      const k = m.players[1][0];
      m.owner = null;
      Object.assign(m.ball, { x: k.x, y: k.y + attackDir(1, m.swapped) * 6 });
      tickMatch(m, DT);
      expect(m.owner).toEqual({ side: 1, idx: 0 });
      expect(m.keepers[1].hold).toBeCloseTo(humans === 2 ? 2 : 1.2, 1);
    }
  });

  it('is nobody the CPU has to hand over', () => {
    const m = held();
    m.owner = { side: 1, idx: 0 };
    expect(keeperHolds(m, 1)).toBe(false);
    expect(keeperHolds(m, 0)).toBe(false);
  });
});

describe('a man who stands on the ball', () => {
  /** Seconds until he has lost it, with one of theirs at his back; 6 if he never does. */
  function kept(seed: number, input: MatchInput): number {
    const m = scene(seed);
    let t = 0;
    while (m.owner?.side === 0 && m.owner.idx === 5 && t < 6) {
      const p = m.players[0][5];
      // Behind him, and with no slide in him: the quiet way only.
      Object.assign(m.players[1][5], { x: p.x - p.fx * 10, y: p.y - p.fy * 10, slideCd: 1, down: 0 });
      tickMatch(m, DT, input);
      t += DT;
    }
    return t;
  }
  const middle = (input: MatchInput) => Array.from({ length: 21 }, (_, i) => kept(i * 97 + 5, input)).sort((a, b) => a - b);

  it('is robbed from behind before long, but not at once', () => {
    const times = middle(NEUTRAL_INPUT);
    expect(times[0]).toBeGreaterThan(0.7);
    expect(times[10]).toBeLessThan(2.5);
    expect(times[20]).toBeLessThan(5);
  });

  it('is safe from that for as long as he moves', () => {
    const m = scene();
    for (let i = 0; i < 90; i++) tickMatch(m, DT, press({ x: Math.floor(i / 20) % 2 ? 1 : -1 }));
    expect(m.still).toBe(0);
    tickMatch(m, DT);
    tickMatch(m, DT);
    expect(m.still).toBeCloseTo(2 * DT);
    expect(mirrored(m).still).toBe(m.still);
  });
});

describe('the camera with a man on the ball', () => {
  it('looks ahead of him, and takes its time to turn round', () => {
    const run = (lead: boolean) => {
      let cam = { x: 0, y: 200 };
      let carried = { x: 0, y: 0 };
      let y = 500;
      for (let i = 0; i < 120; i++) {
        y -= 92 * DT;
        carried = carryLead(carried, 0, -92, DT);
        cam = stepCamera(cam, { x: CENTRE_X, y, vx: 0, vy: lead ? carried.y : 0 }, DT);
      }
      return { ahead: y - cam.y, carried };
    };
    const [without, withIt] = [run(false), run(true)];
    expect(withIt.ahead).toBeGreaterThan(without.ahead + 30);
    expect(carryLead(withIt.carried, 0, 92, DT).y).toBeLessThan(0);
  });
});
