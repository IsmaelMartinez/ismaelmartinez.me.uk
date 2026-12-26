/**
 * A fast screen draws more often than the match steps: at 120 Hz every other
 * redraw comes with no time gone by. Nothing has happened, so nothing may move
 * or change pose, or the men flicker between two pictures.
 */
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createDemoDriver } from '../../src/games/football/demo';
import { createMatch, tickMatch } from '../../src/games/football/match';
import { createRenderer } from '../../src/games/football/render';
import { seededRng } from '../../src/games/engine/math';

type Op = readonly unknown[];

/** A canvas that writes down what is drawn on it; a baked picture is known by its number. */
let made = 0;
function recorder() {
  const ops: Op[] = [];
  const id = made++;
  let fillStyle = '';
  const log = (name: string) => (...args: unknown[]) =>
    void ops.push([name, name === 'fillRect' ? fillStyle : '', ...args.map(a => (typeof a === 'object' && a !== null && 'id' in a ? `#${(a as { id: number }).id}` : a))]);
  const ctx = {
    get fillStyle() {
      return fillStyle;
    },
    set fillStyle(v: string) {
      fillStyle = v;
    },
    ...Object.fromEntries(['fillRect', 'drawImage', 'translate', 'scale', 'rect', 'clip', 'beginPath', 'save', 'restore', 'clearRect'].map(n => [n, log(n)]))
  };
  return { id, ops, width: 0, height: 0, getContext: () => ctx };
}

beforeAll(() => {
  vi.stubGlobal('document', { createElement: recorder });
  vi.stubGlobal('window', {});
});
afterAll(() => void vi.unstubAllGlobals());

it('draws the same picture again when no time has gone by', () => {
  const DT = 1 / 60;
  const m = createMatch({ rng: seededRng(7), difficulty: 0.5 });
  const drive = createDemoDriver();
  const renderer = createRenderer();
  const { ops } = renderer.canvas as unknown as ReturnType<typeof recorder>;
  const draw = (dt: number): Op[] => {
    ops.length = 0;
    renderer.drawMatch(m, { dt, runScore: 0, best: 0 });
    return [...ops];
  };
  renderer.resetCamera(m);
  let frames = 0;
  for (let i = 0; i < 1500; i++) {
    tickMatch(m, DT, drive(m, DT));
    const moved = draw(DT);
    const again = draw(0);
    expect(moved.length).toBeGreaterThan(50);
    expect(again.length, `frame ${i}`).toBe(moved.length);
    const at = again.findIndex((op, k) => String(op) !== String(moved[k]));
    expect(at < 0 ? null : [moved[at], again[at]], `frame ${i}`).toBeNull();
    frames++;
  }
  expect(frames).toBe(1500);
  // Some two seconds of work, and more on a busy runner.
}, 30000);
