/**
 * The country round Microcity's map: what lies past the last tile that can be
 * built on. A river that leaves the map runs on, a coast opens into the sea,
 * and everything else is farmland and woods. It is picture only, it follows
 * from the map a city was founded on, and nothing here draws a random number.
 */
import { hash01, isoProject, noise2, rotatePoint, rotateTile, shadeColor, type IsoView, type Rotation } from '../engine';
import { createKit, type Season } from './sprites';
import { CITY_H, CITY_W, cityIdx, type CityTile } from './tiles';

/** How many tiles of country there are on every side, enough to fill the picture. */
export const MARGIN = 21;

/** The map's sides, in the order `carveCoast` numbers them. */
export type Side = 0 | 1 | 2 | 3;

export interface Outskirts {
  /** Whether a tile off the map is water, in the map's own coordinates. */
  wet(x: number, y: number): boolean;
  /** The side the open sea lies on, if the map has a coast. */
  sea: Side | null;
  /** Sets one city's fields and woods apart from the next one's. */
  salt: number;
}

/** The widest strip of dry land between two reaches of one river, in tiles. */
const GAP = 4;

const isWater = (tile: CityTile) => tile.type === 'water' || tile.type === 'bridge';

/** Reads a founding map once, so filling in a tile at its edge never redraws the country. */
export function createOutskirts(tiles: readonly CityTile[]): Outskirts {
  const edge = (side: Side): boolean[] => {
    const long = side % 2 ? CITY_H : CITY_W;
    return Array.from({ length: long }, (_, k) =>
      isWater(tiles[side === 0 ? cityIdx(k, 0) : side === 1 ? cityIdx(CITY_W - 1, k) : side === 2 ? cityIdx(k, CITY_H - 1) : cityIdx(0, k)])
    );
  };
  /** A river that touches an edge again and again runs along it, so the short dry gaps are its islands and go. */
  const joined = (row: boolean[]) => row.map((water, k) => water || (row.slice(Math.max(0, k - GAP), k).some(Boolean) && row.slice(k + 1, k + 1 + GAP).some(Boolean)));
  const found = ([0, 1, 2, 3] as Side[]).map(edge);
  const edges = found.map(joined);
  const sea = ([0, 1, 2, 3] as Side[]).find(side => found[side].every(Boolean)) ?? null;
  /** How far past each side a point lies; nought or less is level with the map. */
  const beyond = (x: number, y: number) => [-y, x - CITY_W + 1, y - CITY_H + 1, -x];
  return {
    sea,
    salt: tiles.reduce((sum, tile, i) => (tile.type === 'empty' ? sum : (sum * 31 + i) % 9973), 7),
    wet(x, y) {
      const out = beyond(x, y);
      if (sea !== null && out[sea] > 0) return true;
      const side = out.indexOf(Math.max(...out)) as Side;
      const far = out[side];
      if (far <= 0) return isWater(tiles[cityIdx(x, y)]);
      const along = side % 2 ? y : x;
      // A river leaves the map straight and starts to wander a little way out.
      const bend = (d: number) => Math.round((noise2(d / 4.5, side * 9 + 3, 401) - noise2(0, side * 9 + 3, 401)) * Math.min(1, d / 3) * 7);
      const long = edges[side].length;
      // Both sides of a step are water, or a narrow river would be cut in two there.
      const steps = [bend(far), bend(far - 1)];
      for (let shift = Math.min(...steps); shift <= Math.max(...steps); shift++) {
        const at = along - shift;
        // A coast keeps its line past the corner; a river has two banks.
        if (sea !== null ? edges[side][Math.max(0, Math.min(long - 1, at))] : at >= 0 && at < long && edges[side][at]) return true;
      }
      return false;
    }
  };
}

/** Rows of crop, light and dark, and the hedge round them, season by season. */
const CROPS: Record<Season, [string, string][]> = {
  0: [['#a5cf5f', '#8dbb4e'], ['#c4a06c', '#b08c5a'], ['#e9dc63', '#d6c650']],
  1: [['#e6cb62', '#d3b54e'], ['#8fc052', '#79aa44'], ['#d9bd58', '#c5a748']],
  2: [['#c69a5c', '#b0854c'], ['#d8b45e', '#c39f4e'], ['#a97f52', '#956d45']],
  3: [['#f3f8fc', '#d9e5ef'], ['#eaf1f7', '#cfdde9'], ['#f3f8fc', '#d9e5ef']]
};

const BLOCK = 4;
/** Side of a tree's picture, in pixels, with its foot six up from the bottom. */
const STAMP = 32;

/** Paints fields, woods and a farm or two onto a clear picture, to lie over the turf. */
export function paintOutskirts(g: CanvasRenderingContext2D, land: Outskirts, rotation: Rotation, view: IsoView, season: Season, dpr: number) {
  const at = (x: number, y: number) => {
    const p = rotatePoint(x, y, CITY_W, CITY_H, rotation);
    return isoProject(view, p.tx, p.ty);
  };
  const patch = (x0: number, y0: number, x1: number, y1: number, fill: string) => {
    g.fillStyle = fill;
    g.beginPath();
    for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) {
      const p = at(x, y);
      g.lineTo(p.x, p.y);
    }
    g.closePath();
    g.fill();
  };
  const [width, height] = [view.halfW * (CITY_W + CITY_H), view.originY + view.halfH * (CITY_W + CITY_H)];
  /** Whether a spot is in the picture, or within `pad` pixels of it. */
  const inView = (x: number, y: number, pad: number) => {
    const p = at(x, y);
    return p.x > -pad && p.y > -pad && p.x < width + pad && p.y < height + pad;
  };
  /** Things that stand up, painted once the flat ground is down and nearest last. */
  const upright: { diag: number; paint(): void }[] = [];
  const stand = (x: number, y: number, paint: (k: ReturnType<typeof createKit>) => void) => {
    const v = rotateTile(x, y, CITY_W, CITY_H, rotation);
    const p = isoProject(view, v.x, v.y);
    upright.push({ diag: v.x + v.y, paint: () => paint(createKit(g, { ...view, originX: p.x, originY: p.y }, false, season)) });
  };
  /** A wood is a few dozen trees, each painted once and stamped wherever it grows. */
  const stamps = new Map<number, HTMLCanvasElement | null>();
  const stamp = (kind: number) => {
    if (stamps.has(kind)) return stamps.get(kind)!;
    const image = document.createElement('canvas');
    image.width = STAMP * dpr;
    image.height = STAMP * dpr;
    const c = image.getContext('2d');
    if (c) {
      c.scale(dpr, dpr);
      createKit(c, { ...view, originX: STAMP / 2, originY: STAMP - 6 }, false, season).tree(0, 0, 10 + (kind % 6), kind, kind % 2 === 0);
    }
    stamps.set(kind, c ? image : null);
    return stamps.get(kind)!;
  };
  const tree = (x: number, y: number, n: number) => {
    const salt = (x + 60) * 97 + (y + 60) * 13 + n + land.salt;
    const p = at(x + 0.15 + hash01(salt, 403) * 0.7, y + 0.15 + hash01(salt, 404) * 0.7);
    // Whole device pixels, so a stamp stays as sharp as it was painted.
    const snap = (v: number) => Math.round(v * dpr) / dpr;
    const v = rotateTile(x, y, CITY_W, CITY_H, rotation);
    const image = stamp(Math.floor(hash01(salt, 402) * 48));
    if (image) upright.push({ diag: v.x + v.y, paint: () => g.drawImage(image, snap(p.x) - STAMP / 2, snap(p.y) - STAMP + 6, STAMP, STAMP) });
  };
  /** Clear of water, and a tile or more from the map so nothing leans over it. */
  const open = (x: number, y: number, gap = 1) => {
    if (x >= -gap && y >= -gap && x < CITY_W + gap && y < CITY_H + gap) return false;
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [nx, ny] = [x + dx, y + dy];
      const off = nx < 0 || ny < 0 || nx >= CITY_W || ny >= CITY_H;
      if (off && land.wet(nx, ny)) return false;
    }
    return true;
  };

  let farms = 0;
  for (let by = -MARGIN; by < CITY_H + MARGIN; by += BLOCK) {
    for (let bx = -MARGIN; bx < CITY_W + MARGIN; bx += BLOCK) {
      const salt = (bx + 60) * 131 + (by + 60) + land.salt;
      const [cx, cy] = [bx + BLOCK / 2, by + BLOCK / 2];
      if (!inView(cx, cy, 90)) continue;
      const cells = Array.from({ length: BLOCK * BLOCK }, (_, k) => [bx + (k % BLOCK), by + Math.floor(k / BLOCK)]);
      const clear = cells.every(([x, y]) => open(x, y));
      const roll = hash01(salt, 406);
      if (clear && roll < 0.42) {
        // One big field, or two or three strips side by side.
        const strips = 1 + Math.floor(hash01(salt, 410) * 3);
        const across = hash01(salt, 411) < 0.5;
        const wide = (BLOCK - 0.3) / strips;
        for (let n = 0; n < strips; n++) {
          const [light, dark] = CROPS[season][Math.floor(hash01(salt + n * 7, 407) * 3)];
          const [u0, u1] = [n * wide + 0.25, (n + 1) * wide + 0.05];
          const [x0, y0, x1, y1] = across ? [bx + u0, by + 0.2, bx + u1, by + BLOCK - 0.2] : [bx + 0.2, by + u0, bx + BLOCK - 0.2, by + u1];
          patch(x0 - 0.1, y0 - 0.1, x1 + 0.1, y1 + 0.1, season === 3 ? '#b9cbd9' : '#5f9a45');
          patch(x0, y0, x1, y1, light);
          const lengthwise = strips > 1 ? across : hash01(salt, 408) < 0.5;
          const rows = Math.round((lengthwise ? x1 - x0 : y1 - y0) * 2.4);
          for (let r = 0; r < rows; r++) {
            const [a, b] = [(r + 0.55) / rows, (r + 1) / rows];
            if (lengthwise) patch(x0 + (x1 - x0) * a, y0, x0 + (x1 - x0) * b, y1, dark);
            else patch(x0, y0 + (y1 - y0) * a, x1, y0 + (y1 - y0) * b, dark);
          }
        }
      } else if (clear && inView(cx, cy, -36) && farms < 3 && roll < 0.62) {
        farms++;
        const [x, y] = [bx + 1, by + 1];
        patch(x - 0.3, y - 0.2, x + 2.2, y + 1.5, season === 3 ? '#dfe5e8' : '#d9c393');
        stand(x, y, k => {
          const house = k.box(0.1, 0.2, 0.75, 0.75, 0, 7);
          k.shadow(house);
          k.solid(house, '#fbf3e2');
          k.windows(house, false, 2, 1, 1.5, 6, { fw: 0.4 });
          k.windows(house, true, 2, 1, 1.5, 6, { fw: 0.4 });
          k.gable(house, 6, '#c8553d', 'x', '#fbf3e2');
        });
        stand(x + 1, y, k => {
          const barn = k.box(0.25, 0.1, 1, 0.9, 0, 8);
          k.shadow(barn);
          k.solid(barn, '#b6453a');
          k.gable(barn, 7, '#6d5a50', 'x', '#b6453a');
        });
        tree(x - 1, y + 1, 1);
        tree(x + 2, y + 2, 2);
      } else {
        // Woods gather where the ground is shared out to nobody.
        for (const [x, y] of cells) {
          if (!inView(x + 0.5, y + 0.5, 24) || !open(x, y)) continue;
          const thick = noise2(x / 3.2 + land.salt, y / 3.2, 409) - (roll < 0.62 ? 0.62 : 0.42);
          for (let n = 0; n < Math.min(3, Math.ceil(thick * 12)); n++) tree(x, y, n);
        }
      }
    }
  }
  upright.sort((a, b) => a.diag - b.diag).forEach(u => u.paint());
}

/** The line where the map ends: white pegs with a cord between them. */
export function paintBounds(g: CanvasRenderingContext2D, view: IsoView, w: number, h: number, dry: (x: number, y: number) => boolean) {
  const sides: [number, number, number, number, number, number][] = [
    [0, 0, 1, 0, w, -1], [0, h, 1, 0, w, 0], [0, 0, 0, 1, h, -1], [w, 0, 0, 1, h, 0]
  ];
  for (const [x0, y0, dx, dy, long, back] of sides) {
    for (let k = 0; k < long; k++) {
      const [x, y] = [x0 + dx * k, y0 + dy * k];
      // Dry on the map's side of the line and on the country's.
      const [ix, iy] = dx ? [x, y0 === 0 ? 0 : h - 1] : [x0 === 0 ? 0 : w - 1, y];
      const [ox, oy] = dx ? [x, y0 === 0 ? back : h] : [x0 === 0 ? back : w, y];
      if (!dry(ix, iy) || !dry(ox, oy)) continue;
      const a = isoProject(view, x, y);
      const b = isoProject(view, x + dx, y + dy);
      g.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(a.x, a.y - 1.6);
      g.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - 0.6, b.x, b.y - 1.6);
      g.stroke();
      for (const p of [a, b]) {
        g.fillStyle = shadeColor('#ffffff', 0.72);
        g.fillRect(p.x, p.y - 2.6, 0.9, 3);
        g.fillStyle = '#ffffff';
        g.fillRect(p.x - 0.9, p.y - 2.6, 0.9, 3);
      }
    }
  }
}
