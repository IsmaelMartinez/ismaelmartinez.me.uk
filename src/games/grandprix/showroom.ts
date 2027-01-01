/**
 * The showroom: the cars one at a time in a studio of their own (`gl/studio.ts`), for choosing one or for a look. It needs no circuit, so
 * it is open as soon as there is a car to show. The words change at once; the old car rolls out of the light as they do, and the
 * next one in once a choice has stood for a moment, so whoever runs through all eight waits for the last and for none on the way.
 */
import type { Entry } from './race';
import type { Studio } from './gl/studio';
import { createChange, createStand, type Part, type Room } from './showcase';
import { smooth } from './change';
import * as screens from './screens';
import type { Strings } from './strings';
import { TEAM_IDS, type Driver, type TeamId } from './teams';
import { clamp } from '../engine/math';

/** Seconds a choice has to have stood before its car is fetched, and from when it is there to when its engine is started. */
const STANDS = 0.12;
const STARTS = 1.4;
/** And without a studio until the drawing of a car is shown in its place: before that there is only its shape before the wall. */
const NEVER = 1.5;
/** How far a finger may go and still have pressed, px, and how far over the words is on to the next car; and milliseconds between two presses that are one. */
const PRESS = 9;
const SWIPE = 44;
const TWICE = 320;
/** The slack of a pad's stick, and how much of the picture's width a second of it held over is worth as a drag. */
const SLACK = 0.25;
const SWING = 0.7;

export interface Host {
  /** The studio on the card there is, or nothing while there is none. Another one than last time knows nothing of what was in that. */
  studio(): Studio | null;
  /** What draws the cars is still on its way, which on a slow line takes longer than anybody would wait to say that there is none. */
  coming?(): boolean;
  /** Who would drive a car of this team, and with what on it. */
  entry(team: TeamId): Entry;
  /** The engine of the one that is on, so many seconds after it came, and off for good after any number of them. */
  engine(team: TeamId, t: number): void;
  /** Who drives for a team. */
  crew(team: TeamId): Driver[];
  /** How a car that cannot be taken here is come by. */
  why?(team: TeamId): string;
  tick(): void;
  /** The first car has come, or is not coming: nobody is waiting any more. */
  there?(): void;
  /** With the car, or without it for somebody who only came to look or thought better of it. */
  done(team: TeamId | null): void;
}
export interface Parlour {
  el: HTMLElement;
  /** With the sticks of a pad, if there is one. */
  frame(dt: number, axes?: readonly number[]): void;
  /** On to the next car, or the one before. */
  step(by: number): void;
  /** Whether an arrow key was for the cars. */
  key(code: string): boolean;
}

/** `look` for somebody who cannot choose: the seat they have is won and not picked. `calm` for whoever wants nothing to move by itself. */
export function createShowroom(T: Strings, mine: TeamId, host: Host, look = false, calm = false): Parlour {
  const stand = createStand(true, calm);
  const change = createChange(calm);
  let team = mine;
  let since = STANDS;
  let turning = false;
  /** The studio that is open, whose car is in it, and for how long. */
  let open: Studio | null = null;
  let on: TeamId | null = null;
  let age = 0;
  let fetching = false;
  /** One that could not be had is not asked for again and again. */
  let failed: TeamId | null = null;
  /** For how long there has been no studio at all, which now and then means never. */
  let without = 0;
  /** Whether an engine has been left to somebody else to stop: one whose car is on its way out would hold its last note until the next has come. */
  let runs: TeamId | null = null;
  const still = (): void => {
    if (runs) host.engine(runs, Infinity);
    runs = null;
  };
  const pick = (id: TeamId): void => {
    if (id === team) return;
    still();
    team = id;
    since = 0;
    failed = null;
    change.go();
    screen.set(id);
    host.tick();
  };
  const near = (part: Part): void => {
    stand.next(part);
    screen.near(part);
  };
  const hear = (): void => {
    still();
    // From the start again, and this time at once.
    if (on === team) age = STARTS;
  };
  const screen = screens.showroom(T, mine, {
    pick, look: near, hear, step: by => step(by), take: look ? null : () => host.done(team), crew: host.crew, why: host.why,
    // Out of a close picture first, and only then out of the room.
    back: () => (stand.part === 'whole' ? host.done(null) : near('whole'))
  });
  screen.set(mine);
  const { el, view } = screen;
  const words = el.querySelector<HTMLElement>('.gp-tells')!;
  const bars = el.querySelector<HTMLElement>('.gp-spec')!;
  const foot = el.querySelector<HTMLElement>('.gp-deck')!;
  const parts = el.querySelector<HTMLElement>('.gp-closeups')!;
  const step = (by: number): void => pick(TEAM_IDS[(TEAM_IDS.indexOf(team) + by + TEAM_IDS.length) % TEAM_IDS.length]);

  // ---- a finger on the picture turns the car, two bring it nearer, and two quick presses go close and back; one over the words goes on to the next ----
  const held = new Map<number, { x: number; y: number; at: number }>();
  let from = 0;
  let apart = 0;
  let moved = false;
  let pressed = -Infinity;
  const gap = (): number => {
    const [a, b] = [...held.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  view.addEventListener('pointerdown', e => {
    if (held.size > 1) return;
    held.set(e.pointerId, { x: e.clientX, y: e.clientY, at: e.timeStamp });
    view.setPointerCapture?.(e.pointerId);
    if (held.size === 2) {
      apart = gap();
      moved = true;
    } else {
      from = e.clientX;
      moved = false;
    }
    stand.hold(true);
  });
  view.addEventListener('pointermove', e => {
    const p = held.get(e.pointerId);
    if (!p) return;
    const [by, dt] = [e.clientX - p.x, (e.timeStamp - p.at) / 1000];
    Object.assign(p, { x: e.clientX, y: e.clientY, at: e.timeStamp });
    if (held.size > 1) {
      const now = Math.max(20, gap());
      stand.zoom(now / Math.max(20, apart));
      apart = now;
      return;
    }
    moved ||= Math.abs(e.clientX - from) > PRESS;
    if (!moved && stand.part !== 'whole') return;
    if (stand.part !== 'whole') screen.near('whole');
    stand.drag(by / Math.max(320, view.clientWidth), dt);
  });
  const let_ = (e: PointerEvent): void => {
    if (!held.delete(e.pointerId) || held.size) return;
    stand.hold(false);
    if (e.type !== 'pointerup' || moved) return;
    if (e.timeStamp - pressed < TWICE) {
      pressed = -Infinity;
      if (stand.part !== 'whole' || stand.near) {
        stand.zoom(0);
        near('whole');
      } else stand.zoom(2);
    } else pressed = e.timeStamp;
  };
  view.addEventListener('pointerup', let_);
  view.addEventListener('pointercancel', let_);
  view.addEventListener('wheel', e => {
    e.preventDefault();
    stand.zoom(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022));
  }, { passive: false });
  let swipe: number | null = null;
  words.addEventListener('pointerdown', e => void (swipe = e.clientX));
  words.addEventListener('pointerup', e => {
    if (swipe !== null && Math.abs(e.clientX - swipe) > SWIPE) step(e.clientX < swipe ? 1 : -1);
    swipe = null;
  });

  /** What the words leave of the screen, which goes by its shape and the language. */
  const room: Required<Room> = { top: 0.05, foot: 0.4, side: 0 };
  const seen = { ...room };
  let first = true;
  const measure = (dt: number): number => {
    const all = el.getBoundingClientRect();
    if (!all.height) return 1.6;
    const aspect = all.width / all.height;
    room.top = clamp((words.getBoundingClientRect().bottom - all.top) / all.height, 0, 0.4) * (aspect < 0.9 ? 1 : 0.9);
    // On a wide screen the bars stand beside the car, whose nose goes under them; a tyre does not, once it is turned to its side or its tail. Held upright they are under it.
    const near = stand.part !== 'whole';
    room.side = aspect < 0.9 ? 0 : clamp((all.right - (near ? parts : bars).getBoundingClientRect().left) / all.width, 0, 0.4) * (near ? 0.95 : all.height < 521 ? 0.95 : 0.7 + 0.3 * smooth(1.05, 1.5, Math.abs(stand.turn)));
    room.foot = clamp((all.bottom - (aspect < 0.9 && bars.offsetHeight ? bars : foot).getBoundingClientRect().top) / all.height, 0, 0.62);
    // No faster than it can be followed: the words of one car are longer than those of another.
    const by = 1 - Math.exp(-dt * 9);
    for (const k of ['top', 'foot', 'side'] as const) seen[k] = first ? room[k] : seen[k] + (room[k] - seen[k]) * by;
    first = false;
    return aspect;
  };

  return {
    el, step,
    frame(dt, axes) {
      // The right stick turns the car as a finger does.
      const x = axes?.[2] ?? 0;
      const pushes = Math.abs(x) > SLACK;
      if (pushes) {
        if (!turning) stand.hold(true);
        if (stand.part !== 'whole') screen.near('whole');
        stand.drag(x * dt * SWING, dt);
      } else if (turning) stand.hold(false);
      turning = pushes;
      since += dt;
      const here = host.studio();
      if (here !== open) {
        still();
        open = here;
        on = null;
        fetching = false;
        change.go();
        change.tick(1);
        failed = null;
      }
      without = here || host.coming?.() ? 0 : without + dt;
      if (!here) {
        if (without > NEVER) host.there?.();
        return screen.live(false, without > NEVER);
      }
      change.tick(dt);
      stand.tick(dt);
      el.classList.toggle('gp-close', stand.part === 'whole' && stand.near);
      if (change.dark) {
        here.hang(team);
        if (on !== team && since > STANDS && !fetching && failed !== team) {
          const wanted = team;
          fetching = true;
          // From here on the old one may be gone, and for whoever goes back to it at once it is fetched again.
          on = null;
          here.dress(host.entry(wanted)).then(done => {
            if (open !== here) return;
            fetching = false;
            if (!done) return;
            host.there?.();
            on = wanted;
            if (wanted !== team) return;
            age = 0;
            stand.face();
            change.come();
            screen.live(true);
          }, () => {
            if (open !== here) return;
            fetching = false;
            failed = wanted;
            host.there?.();
            on = null;
            // Better a drawing of it than an empty studio.
            screen.live(false, true);
          });
        } else if (on === team) change.come();
      } else if (on === team) {
        age += dt;
        host.engine((runs = on), age - STARTS);
      }
      const aspect = measure(dt);
      here.draw({ look: stand.look(aspect, seen, 1), dt, light: change.light, sweep: change.sweep, ahead: change.ahead, side: seen.side }, aspect);
    },
    key(code) {
      const by = { ArrowLeft: -1, ArrowRight: 1 }[code];
      if (by) {
        if (stand.part === 'whole') step(by);
        else screen.beside(by);
        return true;
      }
      return screen.focus(code === 'ArrowUp' ? -1 : 1);
    }
  };
}
