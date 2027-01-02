/** Drives the real rules and the real picture to the moments asked for: the page that `scripts/grandprix/film.js` opens, which says what can be asked. */
import type * as THREE from 'three';
import type { CircuitId } from '../../../src/games/grandprix/circuits';
import { effectsOf, type Part } from '../../../src/games/grandprix/damage';
import { loadAssets } from '../../../src/games/grandprix/gl/assets';
import type { View } from '../../../src/games/grandprix/gl/camera';
import { createStage, type Quality, type Stage } from '../../../src/games/grandprix/gl/stage';
import { boxAt, fromLine, laneOf, pitSide } from '../../../src/games/grandprix/pits';
import { createSession, putOnTrack, tickSession, type Racer, type Session } from '../../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../../src/games/grandprix/season';
import { TEAMS } from '../../../src/games/grandprix/teams';
import { buildTrack, DS, type Track } from '../../../src/games/grandprix/track';
import { jacked } from '../../../src/games/grandprix/underfoot';
import { lineDriver } from '../../../tests/games/grandprix-policies';

type Three = [number, number, number];
interface Cam { from: Three; to: Three; fov?: number }
interface Spec { circuit: CircuitId; wet?: boolean; quality: Quality; view: View; cam?: Cam; broken?: Partial<Record<Part, number>>; moments?: Moment[]; speed?: number; across?: number; finer?: number; dried?: number | number[] }
interface Moment { in?: number; stop?: number; left?: number; out?: number; cam?: Cam | null }
interface Stretch { from: number; dried: number; k: number }
interface Cell { label: string; picture: string }

const DT = 1 / 60;
/** Where a stop is driven from: metres before the way in, and the speed there. */
const BACK = 60;
const APPROACH = 45;
/** A dot flickers when it changes by more than this, of 255, and by as much the other way in the next frame. */
const SEEN = 14;
/** Frames drawn before a picture is taken: a phone's mirror is made a third at a time and is black until then, and the blur wants the last frame. */
const WARM = 6;

// The same dice for everybody, and again at every start.
let dice = 7;
Math.random = () => (dice = (dice * 1664525 + 1013904223) >>> 0) / 4294967296;

const canvas = document.querySelector('canvas')!;
let spec: Spec;
let stage: Stage;
let t: Track;
let s: Session;
let me: Racer;
let drive: ReturnType<typeof lineDriver>;

/** Everything goes on but the drawing. */
function unseen(work: () => void): void {
  const { render } = stage.renderer;
  stage.renderer.render = () => {};
  try {
    work();
  } finally {
    stage.renderer.render = render;
  }
}

/** The scene's own target, before the glow is made of it. */
let scene: THREE.WebGLRenderTarget | null = null;
/**
 * Dots of the last frame that are no number at all, or one without end. A shader that divides by nought or takes a root of less leaves them on a real card, black
 * with a halo round them; one that draws in software may well not.
 */
function bad(): string {
  if (!scene) return '';
  const { renderer } = stage;
  const { width: w, height: h } = scene;
  const dots = new Uint16Array(w * h * 4);
  renderer.readRenderTargetPixels(scene, 0, 0, w, h, dots);
  let n = 0;
  for (let i = 0; i < dots.length; i += 4) if ([0, 1, 2].some(k => (dots[i + k] & 0x7c00) === 0x7c00)) n++;
  return n ? `, ${n} BAD DOTS` : '';
}
const draw = (blur: number): void => stage.frame(s.cars, s.player, DT, { aid: false, shine: true, rear: me.pit?.phase !== 'stop', rush: me.vx / 90, flash: 0, fade: 1, laps: s.laps, blur, dried });
const picture = (): string => canvas.toDataURL('image/jpeg', 0.92);

function start(): void {
  dice = 11;
  stage.rig.view = spec.view;
  stage.rig.forget();
  stage.fx!.clear();
}

// A stop.

let clock = 0;
/** When the car stood at its box and when it left, by that clock. */
let stood = -1;
let left = -1;
let filming = false;

function begin(): void {
  s.phase = 'live';
  s.lights = 5;
  s.time = 60;
  drive = lineDriver(0.93);
  s.cars.forEach((c, k) => {
    // The others are at the far side, where they are in nobody's way.
    const at = k === s.player ? (laneOf(t).off - BACK + t.length) % t.length : (t.length * 0.5 + k * 40) % t.length;
    putOnTrack(t, c, at, k === s.player ? t.line[Math.floor(at / DS)] : 0);
    c.lap = 1;
    c.dist = t.length + at;
    c.vx = APPROACH;
  });
  me.gear = 5;
  Object.assign(me.health.parts, spec.broken);
  me.health.tyres = 0.3;
  me.hurt = effectsOf(me.health);
  me.boxing = true;
}

function tick(): void {
  const was = me.pit?.phase;
  for (let k = 0; k < 2; k++) tickSession(s, drive(s), DT / 2);
  clock += DT;
  if (me.pit?.phase === 'stop' && was !== 'stop') stood = clock;
  if (me.pit?.phase !== 'stop' && was === 'stop') left = clock;
  // As game.ts has it.
  const { rig } = stage;
  rig.lift = me.pit?.phase === 'stop' ? jacked(stage.fleet!.views[s.player], me.y) : 0;
  const box = me.pit?.phase === 'stop' && rig.view !== 'cockpit';
  if (box ? rig.box(me, 1 - me.pit!.left / me.pit!.total, pitSide(t), t, DT) : filming) stage.cut();
  if (!box) rig.follow(t, me, DT, false);
  filming = box;
}

function place({ from, to, fov = 50 }: Cam): void {
  const [c, n, side] = [Math.cos(me.a), Math.sin(me.a), pitSide(t)];
  const at = ([ahead, up, over]: Three): Three => [me.x + c * ahead - n * over * side, me.y + up, me.z + n * ahead + c * over * side];
  const { camera } = stage.rig;
  camera.up.set(0, 1, 0);
  camera.position.set(...at(from));
  camera.lookAt(...at(to));
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

function moment(m: Moment): Cell {
  const cam = m.cam === undefined ? spec.cam : m.cam;
  const togo = (): number => boxAt(TEAMS[me.entry.team].rank) - fromLine(t, me.place.s);
  const there = (): boolean => m.in !== undefined ? togo() <= m.in
    : m.stop !== undefined ? stood >= 0 && clock - stood >= m.stop
    : m.left !== undefined ? me.pit?.phase === 'stop' && me.pit.left <= m.left
    : left >= 0 && clock - left >= m.out!;
  const step = (): void => {
    tick();
    if (cam) place(cam);
    draw(cam || me.pit?.phase === 'stop' ? 0.3 : me.pit ? 0.25 : 1);
  };
  let most = 90 / DT;
  unseen(() => {
    while (!there() && most-- > 0) step();
  });
  for (let k = me.pit?.phase === 'stop' || spec.quality !== 'low' ? 2 : WARM; k > 0; k--) step();
  const [what, much] = Object.entries(m).find(([k]) => k !== 'cam')!;
  const total = me.pit?.phase === 'stop' ? `, ${me.pit.left.toFixed(1)} of ${me.pit.total.toFixed(1)} s to go` : '';
  return { label: most <= 0 ? `${what} ${much} NEVER CAME` : `${what} ${much}: ${togo().toFixed(1)} m to the box, ${me.vx.toFixed(1)} m/s${total}${bad()}`, picture: picture() };
}

// A stretch of road.

let run = 0;
/** How far the line has dried in the picture being taken. */
let dried = 0;
/** The last three frames, the sum of their flicker, and what of it there was where. */
let past: ImageData[] = [];
let shares: number[] = [];
let marks: Uint8Array;

function roll(): void {
  const v = spec.speed ?? 80;
  run += v * DT;
  s.time += DT;
  s.cars.forEach((c, k) => {
    const at = ((run + (k === s.player ? 0 : t.length * 0.5 + k * 30)) % t.length + t.length) % t.length;
    putOnTrack(t, c, at, spec.across ?? t.line[Math.floor(at / DS) % t.n]);
    c.vx = v;
    c.gear = 5;
  });
  stage.rig.follow(t, me, DT, false);
  draw(1);
}

function stretch({ from, k, dried: by }: Stretch): Cell {
  dried = by;
  if (!k) {
    start();
    s.phase = 'live';
    s.lights = 5;
    run = from - 0.5 * (spec.speed ?? 80);
    past = [];
    shares = [];
    unseen(() => {
      for (let n = WARM; n < 30; n++) roll();
    });
    for (let n = 0; n < WARM; n++) roll();
  }
  roll();
  const shot = picture();
  const [w, h] = [canvas.width, canvas.height].map(v => Math.floor(v / (spec.finer ?? 1)));
  const copy = new OffscreenCanvas(w, h).getContext('2d')!;
  copy.imageSmoothingQuality = 'high';
  copy.drawImage(canvas, 0, 0, w, h);
  past.push(copy.getImageData(0, 0, w, h));
  if (past.length > 3) past.shift();
  if (past.length === 3) compare();
  return { label: `${from} m, dried ${by}, frame ${k + 1}: at ${run.toFixed(1)} m${bad()}`, picture: shot };
}

function compare(): void {
  const [a, b, c] = past.map(p => p.data);
  if (!shares.length) marks = new Uint8Array(a.length / 4);
  let n = 0;
  for (let i = 0; i < a.length; i += 4) {
    for (let q = i; q < i + 3; q++) {
      const there = b[q] - a[q];
      const back = b[q] - c[q];
      if (there * back <= 0 || Math.min(Math.abs(there), Math.abs(back)) <= SEEN) continue;
      marks[i / 4] = 1;
      n++;
      break;
    }
  }
  shares.push(n / (a.length / 4));
}

/** What `film.js` calls, a step at a time. */
const page = {
  async load(o: Spec): Promise<void> {
    spec = o;
    stage = createStage(canvas, () => loadAssets(() => {}), o.quality);
    const { setRenderTarget } = stage.renderer;
    stage.renderer.setRenderTarget = (to, ...more) => {
      if (to?.depthTexture) scene = to as THREE.WebGLRenderTarget;
      setRenderTarget.call(stage.renderer, to, ...more);
    };
    stage.resize(innerWidth, innerHeight);
    t = buildTrack(o.circuit, Boolean(o.wet));
    s = createSession(t, { mode: 'race', laps: 5, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 5, toll: 'damage' });
    me = s.cars[s.player];
    dice = 7;
    await stage.load(t, s.cars.map(c => c.entry), s.player);
    start();
    if (o.moments) {
      dried = [o.dried ?? 0].flat()[0];
      begin();
    }
  },
  shoot: (q: Moment | Stretch): Cell => ('from' in q ? stretch(q) : moment(q)),
  /** How much of the stretch flickered, and where. Nothing with fewer than three frames. */
  flicker(): Cell | null {
    if (!shares.length) return null;
    const last = past[2];
    const x = new OffscreenCanvas(last.width, last.height).getContext('2d')!;
    for (let i = 0; i < marks.length; i++) {
      for (let q = 0; q < 3; q++) last.data[i * 4 + q] = marks[i] ? [255, 60, 200][q] : last.data[i * 4 + q] * 0.35;
    }
    x.putImageData(last, 0, 0);
    const c = document.createElement('canvas');
    [c.width, c.height] = [canvas.width, canvas.height];
    c.getContext('2d')!.drawImage(x.canvas, 0, 0, c.width, c.height);
    const mean = shares.reduce((a, b) => a + b, 0) / shares.length;
    return { label: `flicker ${(mean * 100).toFixed(2)}% of the dots`, picture: c.toDataURL('image/jpeg', 0.92) };
  },
  async sheet(cells: Cell[], cols: number): Promise<string> {
    const pictures = await Promise.all(cells.map(async q => createImageBitmap(await (await fetch(q.picture)).blob())));
    const [w, h, line] = [pictures[0].width, pictures[0].height, 20];
    const c = document.createElement('canvas');
    c.width = Math.min(cols, cells.length) * w;
    c.height = Math.ceil(cells.length / cols) * (h + line);
    const x = c.getContext('2d')!;
    x.font = '14px sans-serif';
    pictures.forEach((p, k) => {
      const [left, top] = [(k % cols) * w, Math.floor(k / cols) * (h + line)];
      x.fillStyle = '#ffe678';
      x.fillText(cells[k].label, left + 6, top + 15, w - 12);
      x.drawImage(p, left, top + line);
    });
    return c.toDataURL('image/jpeg', 0.92);
  }
};
declare global {
  interface Window { page: unknown }
}
window.page = page;
