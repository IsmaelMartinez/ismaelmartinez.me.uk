/**
 * The pictures Critter Rescue is made of, and how they are fetched.
 *
 * Everything is rendered ahead of time by the scripts in `scripts/critters/`
 * at four pixels to a level unit. A page loads what every level shares and
 * the act it opens on; the other acts follow when play gets near them.
 * Nothing waits for a picture: until one arrives the scene and the ground
 * paint themselves in plain colours, so the game plays on whatever happens.
 */

/** Pixels to a level unit, in every sheet and on the game's own canvas. */
export const PX = 4;

const urls = import.meta.glob<string>('./assets/*.webp', { eager: true, query: '?url', import: 'default' });

export type Picture = HTMLImageElement;

export interface SharedArt {
  crowd: Picture;
  cast: Picture;
  crate: Picture;
  metal: Picture;
  blast: Picture;
  sails: Picture;
}

export interface ActArt {
  act: number;
  sky: Picture;
  land: Picture;
  water: Picture;
  body: Picture;
  kit: Picture;
  wall: Picture;
}

/** Units across every panorama and ground sheet; a level shows 320 of them. */
export const PANORAMA = 480;

/**
 * Where things lie on an act's kit, in pixels: x, y, width, height. The same
 * numbers are in `scripts/critters/pack.py`.
 */
export const KIT = {
  /** The surface: `CRUST_UP` units over the ground line, `CRUST_DOWN` under. */
  crust: [0, 0, 1920, 64],
  /** What hangs from an underside. */
  under: [0, 64, 1920, 44],
  /** Eight plants in cells of 18 by 18 units, rooted three units up. */
  plants: [0, 108, 576, 72],
  /** The way home, 46 by 38 units, its threshold four units up. */
  door: [0, 190, 184, 152]
} as const;
export const CRUST_UP = 7;
export const CRUST_DOWN = 9;
export const HANG = 11;
/** The ten clouds of an act's kit, in pixels. */
export const CLOUDS = [
  [800, 108, 368, 176],
  [800, 292, 264, 120],
  [800, 420, 464, 208],
  [800, 636, 192, 80],
  [800, 724, 312, 112],
  [1280, 108, 416, 200],
  [1280, 316, 224, 104],
  [1280, 428, 336, 160],
  [1280, 596, 160, 64],
  [1280, 668, 472, 168]
] as const;

const pictures = new Map<string, Promise<Picture>>();

function picture(name: string): Promise<Picture> {
  let p = pictures.get(name);
  if (!p) {
    p = new Promise<Picture>((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => {
        // Forgotten, so that the next level of the act asks again.
        pictures.delete(name);
        reject(new Error(`no picture: ${name}`));
      };
      img.src = urls[`./assets/${name}.webp`];
    });
    pictures.set(name, p);
  }
  return p;
}

async function gather<K extends string>(names: Record<K, string>): Promise<Record<K, Picture>> {
  const keys = Object.keys(names) as K[];
  const got = await Promise.all(keys.map(k => picture(names[k])));
  return Object.fromEntries(keys.map((k, i) => [k, got[i]])) as Record<K, Picture>;
}

export const loadShared = (): Promise<SharedArt> =>
  gather({ crowd: 'crowd', cast: 'cast', crate: 'crate', metal: 'metal', blast: 'blast', sails: 'sails' });

export const loadAct = async (act: number): Promise<ActArt> => ({
  act,
  ...(await gather({ sky: `sky${act}`, land: `land${act}`, water: `water${act}`, body: `body${act}`, kit: `kit${act}`, wall: `wall${act}` }))
});
