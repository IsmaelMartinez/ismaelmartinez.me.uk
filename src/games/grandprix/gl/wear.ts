/** What the drivers and their cars wear: a sheet of paint for each car, and a helmet for each head. */
import type * as THREE from 'three';
import type { Entry } from '../race';
import { TEAMS } from '../teams';
import { helmet } from './helmets';
import { forgetWords } from './lettering';
import { paintLivery, SPONSOR } from './livery';

/** By where they are in the field. */
export interface Wear { sheets: THREE.Texture[]; lids: THREE.Texture[] }
/** One of them, painted if there is none of that name. */
export interface Sheet { name: string; paint(): THREE.Texture }

const kept = new WeakMap<object, Map<string, THREE.Texture>>();

/**
 * One sheet for each of `wanted`. A field is much the same from one circuit to the next, and what is on the card already is worn
 * again: painting a sheet and packing it means waiting for the card to hand it back. Whoever is no longer in the field goes
 * first, so there is never more of them than one field has, unless they are still being looked at: with `ahead`, for a field that
 * is to come, nobody goes. They belong to `owner`, the assets they go with, which are fetched anew when the card is taken away,
 * and these are then painted anew. Between any two of them the page has its `breath`.
 */
export async function sheetsOf(owner: object, wanted: Sheet[], breath: () => Promise<void>, ahead = false): Promise<THREE.Texture[]> {
  const has = kept.get(owner) ?? new Map<string, THREE.Texture>();
  kept.set(owner, has);
  const names = new Set(wanted.map(w => w.name));
  if (!ahead) for (const [name, sheet] of has) if (!names.has(name)) {
    sheet.dispose();
    has.delete(name);
  }
  const sheets: THREE.Texture[] = [];
  for (const { name, paint } of wanted) {
    let sheet = has.get(name);
    if (!sheet) {
      has.set(name, sheet = paint());
      await breath();
    }
    sheets.push(sheet);
  }
  return sheets;
}

/** Puts away all that is there of theirs. */
export function undress(owner: object): void {
  kept.get(owner)?.forEach(sheet => sheet.dispose());
  kept.delete(owner);
}

/** `detail`: how wide a rival's sheet is; the player's own is twice that. */
export async function wearOf(owner: object, entries: readonly Entry[], player: number, detail: number, breath: () => Promise<void>, ahead = false): Promise<Wear> {
  const paints = entries.map(({ team: id, driver }, k): Sheet => {
    const team = TEAMS[id];
    const size = k === player ? detail * 2 : detail;
    return { name: `${team.code} ${driver.number} ${driver.short} ${driver.nation} ${size}`, paint: () => paintLivery({ team, driver, size }) };
  });
  const lids = entries.map(({ team, driver }): Sheet => {
    const [backer] = SPONSOR[TEAMS[team].code];
    const wide = detail > 512 ? 512 : 256;
    return { name: `${driver.id} ${Object.values(driver.helmet)} ${backer} ${wide}`, paint: () => helmet(driver, backer, wide) };
  });
  const all = await sheetsOf(owner, [...paints, ...lids], breath, ahead);
  forgetWords();
  return { sheets: all.slice(0, entries.length), lids: all.slice(entries.length) };
}
