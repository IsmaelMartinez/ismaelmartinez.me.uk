/** What the hands of the team at the wall may do as their car comes home: nothing that a toy would. */
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { hangerAt, HANGERS } from '../../src/games/grandprix/home';
import type { Figure } from '../../src/games/grandprix/gl/figure';
import { lookOf } from '../../src/games/grandprix/gl/looks';
import { drawn, readFigure, type Bone } from './grandprix-figures';

let figure: Figure;
beforeAll(async () => void (figure = await readFigure()));
const DT = 1 / 60;
/** How many hands were up, how many of those at the end of a straight arm, how often both were up and how often one was then the other's reflection. */
interface Tally { raised: number; straight: number; both: number; mirrored: number }
const fresh = (): Tally => ({ raised: 0, straight: 0, both: 0, mirrored: 0 });
function arms(t: Tally, at: (bone: string) => THREE.Vector3): void {
  const across = at('upper.R').sub(at('upper.L')).setY(0).normalize();
  const middle = at('upper.L').add(at('upper.R')).multiplyScalar(0.5);
  const up: THREE.Vector3[] = [];
  for (const side of ['L', 'R']) {
    const [a, b, c] = [at(`upper.${side}`), at(`fore.${side}`), at(`hand.${side}`)];
    if (c.y < a.y + 0.1) continue;
    up.push(c.clone().sub(middle));
    t.raised++;
    if (a.sub(b).angleTo(c.sub(b)) > (155 * Math.PI) / 180) t.straight++;
  }
  if (up.length < 2 || up[0].distanceTo(up[1]) <= 0.2) return;
  t.both++;
  if (up[0].addScaledVector(across, -2 * up[0].dot(across)).distanceTo(up[1]) < 0.05) t.mirrored++;
}
const share = (part: number, of: number): number => part / Math.max(1, of);

describe('the gestures of the team at the wall', () => {
  it('has the wall team reach out and down, and not stiff', () => {
    const wall = fresh();
    for (const place of [1, 3, 5, 12]) {
      const T = drawn(figure, Array.from({ length: HANGERS }, (_, n) => lookOf('albion', n, 'crew')));
      for (let t = -1; t < 5; t += DT) {
        for (let n = 0; n < HANGERS; n++) T.people.pose(n, { ...hangerAt(n, t, place), step: 0, run: 0, dt: DT });
        T.people.flush();
        for (let n = 0; n < HANGERS; n++) arms(wall, b => T.at(n, b as Bone));
      }
    }
    expect(share(wall.straight, wall.raised)).toBeLessThan(0.03);
    expect(share(wall.mirrored, wall.both)).toBeLessThan(0.1);
  });
});
