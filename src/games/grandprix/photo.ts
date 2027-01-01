/**
 * Taking a photograph of the race that is held: a camera that goes round the player's car, with everything off the picture but
 * one row at the foot. Nothing in the race moves meanwhile. Where the camera may stand is worked out here, without a page.
 */
import type { Stage } from './gl/stage';
import type { Racer } from './race';
import * as screens from './screens';
import { HULL } from './showcase';
import type { Strings } from './strings';
import { groundY, locate, type Track } from './track';
import { clamp } from '../engine/math';

/** How far from the car it goes, m, how high over the road, how near the ground and to anything it could run into. */
export const REACH = { near: 2.2, far: 14, high: 4, low: 0.3, wall: 0.7, body: 0.45 } as const;
export const LENS = [12, 70] as const;
/** Degrees of the lens to a press of a shoulder button. */
const NOTCH = 5;
type Spot = [number, number, number];
export interface Tripod {
  /** Radians round the car, and up. */
  turn(across: number, up: number): void;
  /** Times as far away. */
  closer(by: number): void;
  readonly fov: number;
  lens(fov: number): void;
  /** Where it stands and what it looks at. */
  spot(): { from: Spot; to: Spot };
}

/** From wherever the picture was, so that it begins without a jump. */
export function createTripod(t: Track, cars: readonly Racer[], me: Racer, from: Spot, fov: number): Tripod {
  const to: Spot = [me.x, me.y + 0.55, me.z];
  const at = [from[0] - to[0], from[1] - to[1], from[2] - to[2]];
  let far = clamp(Math.hypot(at[0], at[1], at[2]), REACH.near, REACH.far);
  let round = Math.hypot(at[0], at[2]) > 0.2 ? Math.atan2(at[2], at[0]) : me.a + Math.PI;
  let up = Math.asin(clamp(at[1] / Math.max(0.1, Math.hypot(at[0], at[1], at[2])), -0.2, 0.9));
  let open = clamp(fov, LENS[0], LENS[1]);
  const place = { ...me.place };
  const stand = (r: number, high: number): Spot => [to[0] + Math.cos(round) * Math.cos(high) * r, to[1] + Math.sin(high) * r, to[2] + Math.sin(round) * Math.cos(high) * r];
  const free = ([x, y, z]: Spot): boolean => {
    locate(t, x, z, me.place.i, place);
    if (place.d < REACH.wall - t.wallL[place.i] || place.d > t.wallR[place.i] - REACH.wall) return false;
    const over = y - groundY(t, place.s, place.d);
    if (over < REACH.low || over > REACH.high) return false;
    return cars.every(c => {
      const [dx, dz] = [x - c.x, z - c.z];
      const ahead = dx * Math.cos(c.a) + dz * Math.sin(c.a);
      const out = Math.abs(dz * Math.cos(c.a) - dx * Math.sin(c.a));
      return Math.hypot(Math.max(0, ahead - HULL.ahead, -HULL.behind - ahead), Math.max(0, y - c.y - HULL.tall), Math.max(0, out - HULL.half)) > REACH.body;
    });
  };
  return {
    turn(across, by) {
      round += across;
      up = clamp(up + by, -0.2, 1.1);
    },
    closer(by) {
      far = clamp(far * by, REACH.near, REACH.far);
    },
    get fov() {
      return open;
    },
    lens(to_) {
      open = clamp(to_, LENS[0], LENS[1]);
    },
    spot() {
      // In to the car from whatever is in the way, and over it where that is not enough.
      for (let high = up; high < 1.45; high += 0.06) for (let r = far; r >= REACH.near; r -= 0.15) {
        if (!free(stand(r, high))) continue;
        // To the centimetre, or it would creep along a wall in steps.
        let [good, bad] = [r, Math.min(far, r + 0.15)];
        for (let k = 0; k < 5; k++) {
          const half = (good + bad) / 2;
          if (free(stand(half, high))) good = half;
          else bad = half;
        }
        return { from: stand(good, high), to };
      }
      // Shut in on every side: from right above.
      return { from: stand(REACH.near + 0.4, 1.5), to };
    }
  };
}

/** What there is of the race when it is held: the picture is of this and of nothing after it. */
export interface Held {
  stage(): Stage | null;
  track: Track;
  cars: Racer[];
  player: number;
  laps: number;
  /** Written small in the corner. */
  title: string;
  shine: boolean;
  back(): void;
}
export interface Photo {
  el: HTMLElement;
  frame(dt: number, axes: readonly number[]): void;
  key(code: string): boolean;
  /** A notch of the lens, closer or wider. */
  zoom(by: number): void;
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-0.06, 0], ArrowRight: [0.06, 0], ArrowUp: [0, 0.04], ArrowDown: [0, -0.04] };

export function createPhoto(T: Strings, held: Held): Photo {
  const { cars, player } = held;
  const me = cars[player];
  const eye = held.stage()!.rig.camera;
  const tripod = createTripod(held.track, cars, me, [eye.position.x, eye.position.y, eye.position.z], eye.fov);
  const shoot = (stage: Stage): void => {
    const { from, to } = tripod.spot();
    stage.rig.still(from, to, tripod.fov);
    stage.frame(cars, player, 0, { aid: false, rush: 0, flash: 0, fade: 1, blur: 0, shine: held.shine, laps: held.laps });
  };
  const save = (): void => {
    const stage = held.stage();
    if (!stage || stage.busy || stage.lost) return;
    // The card's picture lasts no longer than the task that drew it.
    shoot(stage);
    print(stage.rig.camera.aspect, held.title).then(() => screen.saved(), () => {});
  };
  const screen = screens.photo(T, tripod.fov, LENS, { lens: v => tripod.lens(v), save, back: held.back });
  const { el, view } = screen;

  const fingers = new Map<number, [number, number]>();
  const apart = (): number => {
    const [a, b] = [...fingers.values()];
    return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
  };
  view.addEventListener('pointerdown', e => {
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    view.setPointerCapture?.(e.pointerId);
  });
  view.addEventListener('pointermove', e => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const gap = apart();
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    const size = Math.max(320, Math.min(view.clientWidth, view.clientHeight));
    if (gap > 0) tripod.closer(clamp(gap / Math.max(1, apart()), 0.8, 1.25));
    else tripod.turn(((e.clientX - was[0]) / size) * 2.6, ((e.clientY - was[1]) / size) * 1.6);
  });
  const off = (e: PointerEvent): void => void fingers.delete(e.pointerId);
  view.addEventListener('pointerup', off);
  view.addEventListener('pointercancel', off);
  view.addEventListener('wheel', e => {
    e.preventDefault();
    tripod.closer(Math.exp(clamp(e.deltaY, -120, 120) * 0.0016));
  }, { passive: false });

  /** The picture as it is on the screen, and where it was taken. */
  async function print(aspect: number, title: string): Promise<void> {
    const from = held.stage()!.renderer.domElement;
    const sheet = document.createElement('canvas');
    sheet.width = from.width;
    sheet.height = Math.round(from.width / aspect);
    const g = sheet.getContext('2d')!;
    g.drawImage(from, 0, 0, sheet.width, sheet.height);
    const size = Math.max(14, Math.round(Math.min(sheet.width, sheet.height) * 0.034));
    g.font = `italic 800 ${size}px "Barlow Condensed", sans-serif`;
    // A canvas asks for no font by itself.
    await document.fonts?.load(g.font).catch(() => {});
    g.textAlign = 'right';
    g.shadowColor = 'rgb(0 0 0 / .7)';
    g.shadowBlur = size * 0.4;
    g.fillStyle = '#fbf4e4';
    g.fillText(title, sheet.width - size, sheet.height - size);
    const blob = await new Promise<Blob>((yes, no) => sheet.toBlob(b => (b ? yes(b) : no(new Error('no picture'))), 'image/jpeg', 0.93));
    // Nothing of it is kept on the page.
    sheet.width = sheet.height = 0;
    const file = new File([blob], 'super-paddock.jpg', { type: blob.type });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  return {
    el,
    zoom(by) {
      tripod.lens(tripod.fov - by * NOTCH);
      screen.set(tripod.fov);
    },
    frame(dt, axes) {
      const stage = held.stage();
      if (!stage?.world) return;
      const push = (v = 0): number => (Math.abs(v) > 0.15 ? v : 0);
      tripod.turn(push(axes[0]) * dt * 1.6, -push(axes[1]) * dt);
      tripod.closer(Math.exp(push(axes[3]) * dt * 1.4));
      shoot(stage);
    },
    key(code) {
      // The slider has its own use for them.
      if (document.activeElement?.matches('input')) return false;
      const by = ARROWS[code];
      if (by) tripod.turn(...by);
      else if (code === 'Equal' || code === 'NumpadAdd') tripod.closer(0.92);
      else if (code === 'Minus' || code === 'NumpadSubtract') tripod.closer(1.09);
      else return false;
      return true;
    }
  };
}
