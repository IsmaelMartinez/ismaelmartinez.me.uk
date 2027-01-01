/**
 * The city beyond the map: streets of houses that thin out into the country, the towers where the town has them, and for the
 * circuits that lie beside a real one its centre, where it stands. Two draws for all of it.
 */
import { seededRng } from '../../engine/math';
import type { TreeKind } from '../circuits';
import { noise2 } from '../track';
import type { Site } from './around';
import { Soup, wall, type V3 } from './build';
import { LIVING, type Centre } from './houses';
import { COVER, inside } from './land';
import { HILLS_FROM } from './skyline';

/** A share of the map under streets from which the town around it is a city. */
const CITY = 0.45;
const TRIES = 2600;
/** What the towers of a centre wear besides the paint of the place. */
const COATS: V3[] = [[0.62, 0.52, 0.4], [0.36, 0.2, 0.14], [0.13, 0.15, 0.18], [0.75, 0.73, 0.69], [0.28, 0.36, 0.42], [0.46, 0.4, 0.34]];

interface Block {
  x: number;
  y: number;
  z: number;
  /** Half its length and half its width, and the way it is turned. */
  l: number;
  w: number;
  turn: number;
  top: number;
  high: boolean;
}

/** `town` is how much of the map lies under streets. */
export function farCity(s: Site, town: number): void {
  const { t, land, box } = s;
  const { blocks: fronts, homes, paint, roofs: covers, flat, towers: [share, reach, tall], centre } = LIVING[t.id];
  if (town <= CITY && !centre) return;
  const soup = new Soup();
  const roofs = new Soup();
  const cx = (land.x0 + land.x1) / 2;
  const cz = (land.z0 + land.z1) / 2;
  const r0 = Math.min(land.x1 - land.x0, land.z1 - land.z0) / 2;
  // Dice of its own: whatever is changed out there, the trees beside the road stay where they were.
  const rng = seededRng(t.n * 7919 + 1992);

  const put = (b: Block, v: number, roll: number, coat?: V3): void => {
    const [c, n] = [Math.cos(b.turn), Math.sin(b.turn)];
    const foot = [[-b.l, -b.w], [b.l, -b.w], [b.l, b.w], [-b.l, b.w]].map(([p, q]) => [b.x + c * p - n * q, b.z + n * p + c * q]);
    const kinds = b.high ? fronts : homes;
    const tile = kinds[Math.floor(roll * kinds.length)];
    const own = paint[Math.floor(((roll * 53) % 1) * paint.length)];
    const pale = b.high ? 0.92 + 0.12 * v : 0.62 + 0.45 * v;
    const tint = coat ?? (own.map(q => pale * (b.high ? 0.55 + 0.45 * q : q)) as V3);
    const cover = covers[Math.floor(((roll * 31) % 1) * covers.length)];
    const slab: V3 = b.high || (roll * 17) % 1 < flat ? [v * 0.8, v * 0.77, v * 0.72] : cover;
    for (let e = 0; e < 4; e++) wall(soup, foot[e], foot[(e + 1) % 4], [b.y - 6, b.y - 6], [b.top, b.top], tile, tint, 2);
    const lid = foot.map(p => [p[0], b.top, p[1]] as V3);
    roofs.quad(lid[0], lid[1], lid[2], lid[3], slab, 0.9, 0, undefined, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]);
  };

  for (let k = 0; k < TRIES * (town > CITY ? 1 : s.lite ? 0.12 : 0.4); k++) {
    const a = rng() * Math.PI * 2;
    const high = rng() < share;
    // Towers stand in groups, the nearest of them among the streets the map has.
    const r = r0 + 40 + (high ? rng() * (1700 + reach) - reach : rng() ** 1.5 * 2600);
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    const near = inside(land, x, z, -20);
    if (near && (!high || inside(box, x, z, -30) || ![COVER.town, COVER.grass].some(k => k === land.coverAt(x, z)))) continue;
    if (high && noise2(x / 330 + 7, z / 330) < 0.52) continue;
    const y = near ? land.heightAt(x, z) : land.farAt(x, z);
    if (land.sea !== null && (y < land.sea + 4 || (t.def.street === 'riviera' && y > land.sea + 110 + 120 * rng()))) continue;
    const v = 0.42 + 0.3 * rng();
    const turn = rng() * 1.5;
    const [l, w] = high ? [8 + rng() * 5, 7 + rng() * 4] : [7 + rng() * 11, 6 + rng() * 7];
    const top = y + (high ? tall * (0.5 + 0.5 * rng()) : 5 + rng() * 8);
    put({ x, y, z, l, w, turn, top, high }, v, rng());
  }
  if (centre) downtown(s, centre, roofs, put);
  s.add(roofs.geometry(), s.mats.props, false, false);
  s.add(soup.geometry(), s.mats.facade, false, false);
}

/** The middle of a city: the towers it is known by, each where it stands, and the blocks that crowd round them, lower the further out. */
function downtown(s: Site, centre: Centre, plain: Soup, put: (b: Block, v: number, roll: number, coat?: V3) => void): void {
  const { land } = s;
  const rng = seededRng(s.t.n * 104729 + 1992);
  const ground = (x: number, z: number): number => (inside(land, x, z) ? land.heightAt(x, z) : land.farAt(x, z));
  for (const { at: [x, z], half: [l, w], tall, coat, cap } of centre.known) {
    const y = ground(x, z);
    put({ x, y, z, l, w, turn: centre.turn, top: y + tall, high: true }, 0.4, rng(), coat);
    if (!cap) continue;
    // A pointed hat of copper gone green.
    const [c, n] = [Math.cos(centre.turn), Math.sin(centre.turn)];
    const foot = [[-l, -w], [l, -w], [l, w], [-l, w]].map(([p, q]): V3 => [x + c * p - n * q, y + tall, z + n * p + c * q]);
    for (let e = 0; e < 4; e++) plain.quad(foot[(e + 1) % 4], foot[e], [x, y + tall + cap, z], [x, y + tall + cap, z], [0.2, 0.34, 0.27], 0.7);
  }
  const [mx, mz] = centre.at;
  for (let k = 0; k < centre.many * (s.lite ? 0.4 : 1); k++) {
    const out = rng() ** 0.8;
    const a = rng() * Math.PI * 2;
    const [p, q] = [Math.cos(a) * out * centre.size[0], Math.sin(a) * out * centre.size[1]];
    const [c, n] = [Math.cos(centre.turn), Math.sin(centre.turn)];
    const x = mx + c * p - n * q;
    const z = mz + n * p + c * q;
    const tall = centre.tall * (0.1 + (1 - out) ** 1.4 * (0.35 + 0.65 * rng() ** 1.6));
    if (Math.hypot(x, z) > HILLS_FROM + 600) continue;
    const y = ground(x, z);
    const v = 0.42 + 0.3 * rng();
    const wide = 11 + rng() * 13;
    // Stone, brick and dark glass among the grey: a city of one colour reads as a model of one.
    const coat = tall > 24 && rng() < 0.45 ? COATS[Math.floor(rng() * COATS.length)] : undefined;
    put({ x, y, z, l: wide, w: wide * (0.6 + 0.4 * rng()), turn: centre.turn, top: y + tall, high: tall > 24 }, v, rng(), coat);
  }
  // What lies on this side of it: sheds, workshops and low streets, or it would rise straight out of a meadow.
  const far = Math.hypot(mx, mz);
  for (let k = 0; k < centre.many * (s.lite ? 0.25 : 0.8); k++) {
    const [on, by] = [far * (0.4 + 0.42 * rng()), (rng() - 0.5) * 2 * centre.size[0] * 1.5];
    const [x, z] = [(mx * on - mz * by) / far, (mz * on + mx * by) / far];
    if (inside(s.box, x, z, -40) || (inside(land, x, z) && ![COVER.town, COVER.grass, COVER.yard].some(c => c === land.coverAt(x, z)))) continue;
    const y = ground(x, z);
    const long = 9 + rng() ** 2 * 26;
    put({ x, y, z, l: long, w: 7 + rng() * 9, turn: centre.turn, top: y + 6 + rng() ** 2 * 15, high: false }, 0.42 + 0.3 * rng(), rng());
  }
  // And the trees along its near side, where the country of the map ends and the far ground would lie bare.
  const kinds = Object.keys(s.t.def.planted) as TreeKind[];
  for (let k = 0; k < centre.many * (s.lite ? 0.3 : 1.2); k++) {
    const [on, by] = [far * (0.4 + 0.34 * rng() ** 1.7), (rng() - 0.5) * 4 * centre.size[0]];
    const [x, z] = [(mx * on - mz * by) / far, (mz * on + mx * by) / far];
    const [kind, tall] = [kinds[Math.floor(rng() * kinds.length)], 9 + rng() * 8];
    if (!inside(land, x, z)) s.plant(x, z, kind, tall);
  }
}
