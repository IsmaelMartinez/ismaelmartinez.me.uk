/**
 * Penalties between two phones. Both choose without seeing the other's choice:
 * each first sends the hash of what he chose, and says what it was only once
 * the other's hash is in. The dice are rolled from both players' salts, so
 * neither can know or bend them. What has been said so far is the whole
 * shootout, so a phone that reloads finds its place again.
 */
import { seededRng } from '../../engine/math';
import { SHOOTOUT_ZONES, kickOutcome, type KickChoice, type KickResult } from '../shootout';
import { hex, sha256, type Side } from '../../tanks/duel/room';

export interface Pick extends KickChoice {
  salt: string;
}
/** As long as a shootout can get, which bounds what a stranger's note can hold. Even, so that the last kick ends a pair. */
export const MOST_KICKS = 80;

export const salted = (choice: KickChoice): Pick => ({ ...choice, salt: hex(crypto.getRandomValues(new Uint8Array(8))) });
/** Says whose choice it is and for which kick, so that nobody can send the other's hash back as his own. */
export const pickHash = async (p: Pick, side: Side, game: number, kick: number): Promise<string> =>
  hex(await sha256(`${side}|${game}|${kick}|${p.zone}|${p.power}|${p.salt}`));

export const isPick = (v: unknown): v is Pick => {
  const p = v as Pick | null;
  return (
    typeof p === 'object' && p !== null &&
    Number.isInteger(p.zone) && p.zone >= 0 && p.zone < SHOOTOUT_ZONES &&
    typeof p.power === 'number' && p.power >= 0 && p.power <= 1 &&
    typeof p.salt === 'string' && /^[0-9a-f]{16}$/.test(p.salt)
  );
};

/** Whose kick the `kick`th of a room's `game`th shootout is: in turns, and so is going first. */
export const takerOf = (kick: number, game: number): Side => ((kick + game) % 2 === 0 ? 'host' : 'guest');

/**
 * How the last kick of all goes if the two are still level: not as the one
 * before it, so that somebody has won. Without it two phones that nobody is
 * holding, whose keepers save nearly everything, would run out of kicks.
 */
export const lastKick = (before: KickResult): KickResult => (before === 'scored' ? 'saved' : 'scored');

export async function resolveKick(taker: Pick, keeper: Pick): Promise<KickResult> {
  const dice = await sha256(`${taker.salt}|${keeper.salt}`);
  return kickOutcome(taker.zone, keeper.zone, taker.power, seededRng(new DataView(dice.buffer).getUint32(0)));
}
