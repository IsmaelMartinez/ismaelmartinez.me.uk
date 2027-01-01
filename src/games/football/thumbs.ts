/**
 * The stick and the three buttons under two thumbs, on a phone.
 *
 * Nobody looks at their thumbs while they play, so none of it asks to be hit
 * exactly. While a match is on, the whole left half of the cabinet is the
 * stick, which is wherever the thumb comes down; it follows a thumb that
 * drifts, so that turning round never takes a longer way back than out; a
 * thumb that lands beside a button has it; and one that rolls from one button
 * to the next presses the next.
 */
import { listenUntilSwap } from '../engine/listen';

export interface Point {
  x: number;
  y: number;
}

/** How far the thumb goes before the stick answers, and for all of it, in CSS pixels. */
export const DEAD_R = 8;
export const FULL_R = 44;
/** How far beside a button a thumb may come down and still have it. */
export const NEAR = 36;
/** How far off the button it holds a thumb may wander: further than it may land, or the first wobble would let a shot go. */
export const HOLD = NEAR + 8;
/** How far the drawn stick goes to meet the thumb, so that it stays off the picture. */
const MEET = 34;

/** Where the middle of the stick is now, pulled along behind a thumb that has left it. */
export function followOrigin(origin: Point, thumb: Point): Point {
  const dx = thumb.x - origin.x;
  const dy = thumb.y - origin.y;
  const len = Math.hypot(dx, dy);
  if (len <= FULL_R) return origin;
  return { x: thumb.x - (dx / len) * FULL_R, y: thumb.y - (dy / len) * FULL_R };
}

/** What the stick says with its middle there and the thumb here. */
export function deflection(origin: Point, thumb: Point): Point {
  const dx = thumb.x - origin.x;
  const dy = thumb.y - origin.y;
  const len = Math.hypot(dx, dy);
  if (len <= DEAD_R) return { x: 0, y: 0 };
  const mag = Math.min(1, (len - DEAD_R) / (FULL_R - DEAD_R));
  return { x: (dx / len) * mag, y: (dy / len) * mag };
}

export type Key = 'a' | 'b' | 'c';
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const off = (box: Box, at: Point) =>
  Math.hypot(Math.max(box.left - at.x, 0, at.x - box.right), Math.max(box.top - at.y, 0, at.y - box.bottom));

/** The button a finger has: `held` is the one it had, and undefined where it has just come down. */
export function keyUnder(boxes: ReadonlyArray<readonly [Key, Box]>, at: Point, held?: Key | null): Key | null {
  let best: Key | null = null;
  let least = Infinity;
  for (const [key, box] of boxes) {
    const gap = off(box, at);
    if (gap === 0) return key;
    // One that is let go of has to be met again, and is not caught in passing.
    if (gap < least && gap <= (held === undefined ? NEAR : held === key ? HOLD : 0)) {
      best = key;
      least = gap;
    }
  }
  return best;
}

export interface ThumbState {
  stick: { x: number; y: number; active: boolean };
  pads: Record<Key, boolean>;
}

export interface Thumbs {
  /** The game has read the buttons: one that has been let go of since may go up. */
  seen(): void;
  /** Lets go of everything, for a game that has been left. */
  release(): void;
}

export function wireThumbs(
  root: HTMLElement,
  { stick, pads }: ThumbState,
  { playing, touched, dropped }: { playing: () => boolean; touched: () => void; dropped: () => void }
): Thumbs {
  const el = (id: string) => root.querySelector<HTMLElement>(`#${id}`);
  const disc = el('stick');
  const nub = el('stick-nub');
  const buttons = (
    [
      ['a', el('btn-shoot')],
      ['b', el('btn-cross')],
      ['c', el('btn-pass')]
    ] as const
  ).filter((entry): entry is readonly [Key, HTMLElement] => entry[1] !== null);

  let steering = -1;
  let origin: Point = { x: 0, y: 0 };
  /** Which button each finger has, null for one that has slid off them all. */
  const fingers = new Map<number, Key | null>();
  /** Pressed and not read by the game yet: a tap shorter than a frame still counts. */
  const fresh = new Map<Key, number>();

  /** The buttons there are now: one with no word on it is not shown, and must not catch a thumb. */
  const boxes = () =>
    buttons.filter(([, button]) => button.textContent?.trim()).map(([key, button]) => [key, button.getBoundingClientRect()] as const);

  function sync(): void {
    for (const [key, button] of buttons) {
      const by = [...fingers].find(([, had]) => had === key)?.[0];
      const down = by !== undefined;
      if (down && !pads[key]) fresh.set(key, by);
      pads[key] = down || fresh.has(key);
      button.classList.toggle('held', down);
    }
  }

  function lift(): void {
    steering = -1;
    stick.active = false;
    stick.x = 0;
    stick.y = 0;
    if (disc) disc.style.transform = '';
    if (nub) nub.style.transform = '';
  }

  /** Draw the stick under the thumb, or as near to it as it goes. */
  function showStick(home: Point): void {
    if (!disc || !nub) return;
    const dx = origin.x - home.x;
    const dy = origin.y - home.y;
    const len = Math.hypot(dx, dy);
    const k = len > MEET ? MEET / len : 1;
    disc.style.transform = `translate(${Math.round(dx * k)}px, ${Math.round(dy * k)}px)`;
    nub.style.transform = `translate(${stick.x * FULL_R}px, ${stick.y * FULL_R}px)`;
  }

  /** The middle of the stick where it is drawn at rest. */
  let home: Point = { x: 0, y: 0 };

  root.addEventListener('pointerdown', e => {
    const on = e.target as Element;
    const at = { x: e.clientX, y: e.clientY };
    const button = buttons.find(([, b]) => b.contains(on));
    if (button) {
      e.preventDefault();
      touched();
      fingers.set(e.pointerId, button[0]);
      sync();
      return;
    }
    const direct = disc?.contains(on) ?? false;
    if (!direct) {
      // Anywhere else only a finger counts, on the cabinet and in play.
      if (e.pointerType === 'mouse' || !playing() || !on.closest('.cabinet')) return;
      if (on.closest('button, a, input, dialog')) return;
      // With the stick taken a second finger is after a button, and on a narrow
      // phone the nearest one begins left of the middle.
      if (at.x >= window.innerWidth / 2 || steering !== -1) {
        const key = keyUnder(boxes(), at);
        if (!key) return;
        touched();
        fingers.set(e.pointerId, key);
        sync();
        return;
      }
    }
    if (steering !== -1) return;
    e.preventDefault();
    touched();
    steering = e.pointerId;
    origin = at;
    if (disc) {
      const box = disc.getBoundingClientRect();
      home = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    }
    stick.active = true;
    showStick(home);
  });

  // On the window: a finger is followed wherever it goes, off the cabinet too.
  listenUntilSwap(window, 'pointermove', e => {
    const at = { x: e.clientX, y: e.clientY };
    if (e.pointerId === steering) {
      origin = followOrigin(origin, at);
      Object.assign(stick, deflection(origin, at));
      showStick(home);
    } else if (fingers.has(e.pointerId)) {
      const had = fingers.get(e.pointerId)!;
      const key = keyUnder(boxes(), at, had);
      if (key === had) return;
      fingers.set(e.pointerId, key);
      sync();
    }
  });
  const up = (e: PointerEvent) => {
    if (e.pointerId === steering) lift();
    if (fingers.delete(e.pointerId)) sync();
  };
  listenUntilSwap(window, 'pointerup', up);
  // One the browser has taken for itself was no press at all.
  listenUntilSwap(window, 'pointercancel', e => {
    for (const [key, by] of fresh) if (by === e.pointerId) fresh.delete(key);
    const shooting = fingers.get(e.pointerId) === 'a';
    up(e);
    // The game may have read it already, and would take its going up for a shot.
    if (shooting && !pads.a) dropped();
  });

  for (const [key, button] of buttons) {
    // Keyboard and switch activation fires click with detail 0 and never a
    // pointer event, so without this the aria-labelled buttons are announced
    // and dead. One frame of "held" is enough to register a press-and-release.
    button.addEventListener('click', e => {
      if (e.detail !== 0) return;
      pads[key] = true;
      setTimeout(() => (pads[key] = false), 90);
    });
  }

  return {
    seen() {
      if (!fresh.size) return;
      fresh.clear();
      sync();
    },
    release() {
      lift();
      fingers.clear();
      fresh.clear();
      sync();
    }
  };
}
