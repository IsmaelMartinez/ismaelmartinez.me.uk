/**
 * The showroom: the cars one at a time, standing at their own boxes on whatever circuit is up, for choosing one or for a look.
 * The words change at once and the car follows when a choice has stood for a moment; until there is one a drawing stands in, so
 * that nobody ever waits. A circuit is never laid for it.
 */
import type { Racer } from './race';
import type { Stage } from './gl/stage';
import { pitSide } from './pits';
import { createStand, PARTS, type Room } from './showcase';
import * as screens from './screens';
import type { Strings } from './strings';
import { TEAM_IDS, type Driver, type TeamId } from './teams';
import type { Track } from './track';
import { clamp } from '../engine/math';

/** Seconds a choice has to have stood before its car is fetched, and from when it is there to when its engine is started. */
const STANDS = 0.25;
const STARTS = 0.9;
/** How far a finger may go and still have pressed, px, and how far over the words is on to the next car. */
const PRESS = 9;
const SWIPE = 44;

export interface Host {
  /** The stage and the circuit on it, or nothing while there is neither. */
  stage(): { stage: Stage; track: Track } | null;
  /** Has nobody but a car of this team on the circuit, and gives it back once it can be drawn. */
  fetch(team: TeamId): Promise<Racer>;
  /** The engine of the one that is on, so many seconds after it came, and off for good after any number of them. */
  engine(team: TeamId, t: number): void;
  /** Who drives for a team. */
  crew(team: TeamId): Driver[];
  tick(): void;
  /** With the car, or without it for somebody who only came to look or thought better of it. */
  done(team: TeamId | null): void;
}
export interface Parlour {
  el: HTMLElement;
  frame(dt: number): void;
  /** On to the next car, or the one before. */
  step(by: number): void;
  /** Whether an arrow key was for the row of cars. */
  key(code: string): boolean;
}

/** `look` for somebody who cannot choose: the seat they have is won and not picked. */
export function createShowroom(T: Strings, mine: TeamId, host: Host, look = false): Parlour {
  const stand = createStand();
  let team = mine;
  let since = STANDS;
  /** The car that is up, what it is up on, and for how long. */
  let on: { team: TeamId; stage: Stage; cars: Racer[]; age: number } | null = null;
  let fetching = false;
  /** One that could not be had is not asked for again and again. */
  let failed: TeamId | null = null;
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
    screen.set(id);
    // The card draws nothing while it is being given another car.
    screen.live(false);
    host.tick();
  };
  const closer = (): void => {
    if (!on) return;
    stand.next();
    screen.next(PARTS[(PARTS.indexOf(stand.part) + 1) % PARTS.length]);
  };
  const screen = screens.showroom(T, mine, { pick, look: closer, take: look ? null : () => host.done(team), back: () => host.done(null), crew: host.crew });
  screen.set(mine);
  const { el, view } = screen;
  const deck = el.querySelector<HTMLElement>('.gp-deck')!;
  const words = el.querySelector<HTMLElement>('.gp-tells')!;
  const cars = el.querySelector<HTMLElement>('.gp-swatches')!;
  const step = (by: number): void => pick(TEAM_IDS[(TEAM_IDS.indexOf(team) + by + TEAM_IDS.length) % TEAM_IDS.length]);

  // ---- a finger on the picture turns the car, and presses it for a closer look; one over the words goes on to the next ----
  let held: { id: number; x: number; from: number; at: number } | null = null;
  view.addEventListener('pointerdown', e => {
    if (held) return;
    held = { id: e.pointerId, x: e.clientX, from: e.clientX, at: e.timeStamp };
    view.setPointerCapture?.(e.pointerId);
    stand.hold(true);
  });
  view.addEventListener('pointermove', e => {
    if (held?.id !== e.pointerId) return;
    if (Math.abs(e.clientX - held.from) > PRESS || stand.part === 'whole') {
      if (Math.abs(e.clientX - held.from) > PRESS && stand.part !== 'whole') screen.next('nose');
      stand.drag((e.clientX - held.x) / Math.max(320, view.clientWidth), (e.timeStamp - held.at) / 1000);
    }
    held.x = e.clientX;
    held.at = e.timeStamp;
  });
  const let_ = (e: PointerEvent): void => {
    if (held?.id !== e.pointerId) return;
    stand.hold(false);
    if (e.type === 'pointerup' && Math.abs(e.clientX - held.from) <= PRESS) closer();
    held = null;
  };
  view.addEventListener('pointerup', let_);
  view.addEventListener('pointercancel', let_);
  let swipe: number | null = null;
  deck.addEventListener('pointerdown', e => void (swipe = e.clientX));
  deck.addEventListener('pointerup', e => {
    if (swipe !== null && Math.abs(e.clientX - swipe) > SWIPE) step(e.clientX < swipe ? 1 : -1);
    swipe = null;
  });

  /** What the words leave of the screen, which goes by its shape and the language. */
  const room: Room = { top: 0.05, foot: 0.4 };
  const measure = (): number => {
    const all = el.getBoundingClientRect();
    const [w, row] = [words, cars].map(e => e.getBoundingClientRect());
    if (!all.height) return 1.6;
    // On a phone on its side the words stand above, beside the car, and only the row of cars is under it.
    const above = w.bottom < row.top - 60;
    room.foot = clamp((all.bottom - (above ? row.top : w.top)) / all.height, 0, 0.62);
    room.top = above ? 0.1 : 0.05;
    return all.width / all.height;
  };

  return {
    el, step,
    frame(dt) {
      since += dt;
      const here = host.stage();
      if (!here) {
        still();
        return void (fetching || screen.live(false));
      }
      if ((on?.team !== team || on.stage !== here.stage) && since > STANDS && !fetching && failed !== team) {
        const wanted = team;
        fetching = true;
        still();
        host.fetch(wanted).then(racer => {
          fetching = false;
          const now = host.stage();
          if (!now) return;
          on = { team: wanted, stage: now.stage, cars: now.stage.show([racer], 0), age: 0 };
          screen.live(wanted === team);
        }, () => {
          fetching = false;
          failed = wanted;
          on = null;
          screen.live(false);
        });
        return;
      }
      if (on?.team !== team || fetching) return;
      on.age += dt;
      host.engine((runs = on.team), on.age - STARTS);
      stand.tick(dt);
      const { stage, cars, age } = on;
      stage.film(cars, 0, dt, stand.look(measure(), room, pitSide(here.track)));
      stage.frame(cars, 0, dt, { aid: false, rush: 0, flash: 0, fade: Math.min(1, age * 3), blur: 0, hot: age > STARTS && age < STARTS + 8 });
    },
    key(code) {
      const row = [...el.querySelectorAll<HTMLElement>('.gp-swatch')];
      const at = row.indexOf(document.activeElement as HTMLElement);
      const by = { ArrowLeft: -1, ArrowRight: 1 }[code];
      if (at >= 0 && by) step(by);
      else if (at >= 0 || code !== 'ArrowUp') return false;
      row[TEAM_IDS.indexOf(team)].focus({ preventScroll: true });
      return true;
    }
  };
}
