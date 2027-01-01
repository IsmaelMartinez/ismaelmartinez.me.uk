/** Puts the game into four moments and counts what its frames take: the page that `scripts/grandprix/framecost.js` opens. */
import { onCard, painting } from './card';
import type { CircuitId } from '../../../src/games/grandprix/circuits';
import { effectsOf, jobs, stopTime } from '../../../src/games/grandprix/damage';
import { loadAssets } from '../../../src/games/grandprix/gl/assets';
import { createStage, type Quality, type Stage } from '../../../src/games/grandprix/gl/stage';
import { boxAt, laneOffset, pitSide } from '../../../src/games/grandprix/pits';
import { createSession, putOnTrack, type Racer, type Session } from '../../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../../src/games/grandprix/season';
import { TEAMS } from '../../../src/games/grandprix/teams';
import { buildTrack, DS, type Track } from '../../../src/games/grandprix/track';

type Moment = 'grid' | 'speed' | 'stop' | 'podium';

// The same dice for everybody, and again for every run.
let dice = 7;
Math.random = () => (dice = (dice * 1664525 + 1013904223) >>> 0) / 4294967296;

const canvas = document.querySelector('canvas')!;
let stage: Stage;
let t: Track;
let s: Session;
let me: Racer;
let frames = 0;

/** One in twelve is a long one: enough to keep the picture from climbing to a sharper rung, and too few to make it drop one, which one in eight did. */
const beat = (): number => (++frames % 12 ? 1 / 60 : 1 / 40);

function draw(dt: number): void {
  const stopped = me.pit?.phase === 'stop';
  if (!stopped) stage.rig.follow(t, me, dt, false);
  else if (stage.rig.box(me, 1 - me.pit!.left / me.pit!.total, pitSide(t), t, dt)) stage.cut();
  stage.frame(s.cars, s.player, dt, { aid: false, shine: true, rear: !stopped, rush: me.vx / 90, flash: 0, fade: 1, laps: s.laps, blur: stopped ? 0.3 : 1, hot: s.phase === 'grid' });
}

const put = (c: Racer, at: number, d: number | null, v: number): void => {
  const on = ((at % t.length) + t.length) % t.length;
  putOnTrack(t, c, on, d ?? t.line[Math.floor(on / DS) % t.n]);
  c.vx = v;
};

/** What each moment is made of: its steps, one frame each. */
const MOMENTS: Record<Moment, () => Generator<void>> = {
  *grid() {
    for (let k = 0; k < 120; k++) {
      draw(beat());
      yield;
    }
  },
  *speed() {
    s.phase = 'live';
    for (let place = 0; place < 6; place++) {
      let run = ((place + 0.5) / 6) * t.length;
      stage.rig.forget();
      for (let k = 0; k < 60; k++) {
        const dt = beat();
        run += 70 * dt;
        // A third of the field is behind, for the mirrors.
        s.cars.forEach((c, n) => put(c, run + (n === s.player ? 0 : (n - s.cars.length / 3) * 14 + 7), n === s.player ? null : n % 2 ? 2.5 : -2.5, 70));
        draw(dt);
        yield;
      }
    }
  },
  // The crew's clock is run down by hand, so that it does not matter how a car comes to its box.
  *stop() {
    s.phase = 'live';
    s.cars.forEach((c, n) => put(c, t.length / 2 + n * 40, 0, 0));
    const u = boxAt(TEAMS[me.entry.team].rank);
    put(me, u, laneOffset(t, u, u), 0);
    Object.assign(me.health.parts, { frontWing: 0, rearWing: 0 });
    me.health.tyres = 0.3;
    me.hurt = effectsOf(me.health);
    me.boxing = true;
    const list = jobs(me.health);
    const total = stopTime(list);
    me.pit = { phase: 'stop', left: total, total, jobs: list, off: 0, late: 0, held: false };
    while (me.pit.left > 0.1) {
      const dt = beat();
      me.pit.left -= dt;
      draw(dt);
      yield;
    }
  },
  // Won by the player; a picture of it every quarter of a second, for a minute.
  *podium() {
    s.cars.forEach((c, n) => put(c, n * -14, n % 2 ? 2.5 : -2.5, 0));
    const cars = stage.podium(s.cars, s.player, [s.player, 0, 1], 'Podium', 7);
    for (let k = 0; k < 240; k++) {
      beat();
      stage.film(cars, s.player, 1 / 4);
      stage.frame(cars, s.player, 1 / 4, { aid: false, shine: true, rear: false, rush: 0, flash: 0, fade: 1, laps: 0, blur: 0.3 });
      yield;
    }
    stage.strike();
  }
};

/** What `framecost.js` calls, a step at a time. */
window.page = {
  async load(id: CircuitId, quality: Quality): Promise<void> {
    stage = createStage(canvas, () => loadAssets(() => {}), quality);
    stage.resize(innerWidth, innerHeight);
    t = buildTrack(id);
    s = field();
    await stage.load(t, s.cars.map(c => c.entry), s.player);
  },
  /** Plays that moment from its start: what each frame asked of the card, and how long the page was at it. */
  run(moment: Moment, pictured = false): { draws: number[]; triangles: number[]; ms: number[]; picture: string | null } {
    const out = { draws: [] as number[], triangles: [] as number[], ms: [] as number[], picture: null as string | null };
    const begin = (): Generator<void> => {
      dice = 7;
      s = field();
      me = s.cars[s.player];
      stage.rig.forget();
      stage.fx!.clear();
      return MOMENTS[moment]();
    };
    if (pictured) {
      const steps = begin();
      // Painted all the way, since what stands still throws its shadow into a map that is kept from one frame to the next.
      for (let k = 0; k < 36; k++) steps.next();
      out.picture = canvas.toDataURL('image/jpeg', 0.9);
    }
    painting(false);
    const steps = begin();
    for (;;) {
      const from = performance.now();
      if (steps.next().done) break;
      out.ms.push(performance.now() - from);
      out.draws.push(stage.renderer.info.render.calls);
      out.triangles.push(stage.renderer.info.render.triangles);
    }
    painting(true);
    return out;
  },
  card: onCard
};

/** The whole field as it stands on the grid. */
function field(): Session {
  return createSession(t, { mode: 'race', laps: 5, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 5, toll: 'damage' });
}
