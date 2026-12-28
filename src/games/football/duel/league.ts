/**
 * This phone's place in the league: a key made on first use and kept on the
 * phone, which signs its results, and the two calls to the Function that keeps
 * the table. Away from the real site results are signed and never sent.
 */
import { getPublicKey, schnorr } from '@noble/secp256k1';
import { SCORES_ENDPOINT, canSubmit } from '../../engine/globalScores';
import { hex, sha256 } from '../../tanks/duel/room';
import { resultLine, type Result, type Row, type Table, type Verdict } from './result';

const KEY = 'arcade-league-key';
export const LEAGUE_ENDPOINT = SCORES_ENDPOINT.replace(/scores$/, 'league');
const TIMEOUT_MS = 6000;
/** A little over the minute the store's own cache may go on giving out an old table. */
const BUSY_MS = 65_000;

const bytes = (text: string) => Uint8Array.from(text.match(/../g) ?? [], pair => parseInt(pair, 16));

/** Kept for the visit where nothing can be stored. */
let held = '';
function secret(): string {
  if (held) return held;
  try {
    const kept = localStorage.getItem(KEY);
    if (kept && /^[0-9a-f]{64}$/.test(kept)) return (held = kept);
  } catch {
    // Then it is a new player each visit.
  }
  held = hex(crypto.getRandomValues(new Uint8Array(32)));
  try {
    localStorage.setItem(KEY, held);
  } catch {
    // As above.
  }
  return held;
}

export const ownPub = (): string => hex(getPublicKey(bytes(secret()), true).slice(1));
/** How the table names this phone's row. */
export const rowId = (pub: string): string => pub.slice(0, 16);

export async function sign(result: Result): Promise<string> {
  return hex(await schnorr.signAsync(await sha256(resultLine(result)), bytes(secret())));
}

export async function signedBy(result: Result, sig: string, pub: string): Promise<boolean> {
  try {
    return await schnorr.verifyAsync(bytes(sig), await sha256(resultLine(result)), bytes(pub));
  } catch {
    return false;
  }
}

const isRow = (v: unknown): v is Row => {
  const r = v as Row | null;
  return (
    typeof r === 'object' && r !== null && typeof r.id === 'string' && typeof r.name === 'string' &&
    Array.isArray(r.goals) && [r.played, r.won, r.drawn, r.lost, r.points, r.goals[0], r.goals[1]].every(Number.isFinite)
  );
};

function readTable(v: unknown): Table | null {
  const t = v as Partial<Table> | null;
  if (typeof t !== 'object' || t === null || typeof t.season !== 'string' || !Array.isArray(t.rows)) return null;
  return { season: t.season, rows: t.rows.filter(isRow) };
}

export async function fetchLeague(): Promise<Table | null> {
  try {
    const res = await fetch(LEAGUE_ENDPOINT, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    return res.ok ? readTable(await res.json()) : null;
  } catch {
    return null;
  }
}

export async function submitResult(result: Result, sigs: [host: string, guest: string]): Promise<{ verdict: Verdict; table: Table | null }> {
  if (!canSubmit()) return { verdict: 'practice', table: null };
  try {
    const post = () =>
      fetch(LEAGUE_ENDPOINT, {
        method: 'POST',
        // Safelisted, so it costs no preflight.
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ result, sigs }),
        keepalive: true,
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
    let res = await post();
    if (res.status === 503) {
      // Mostly the friend's copy of this result, written a moment ago and not yet to be seen.
      await new Promise(done => setTimeout(done, BUSY_MS));
      res = await post();
    }
    if (!res.ok) return { verdict: 'failed', table: null };
    const said = (await res.json()) as { counted?: unknown; table?: unknown };
    return { verdict: said.counted === true ? 'counted' : 'enough', table: readTable(said.table) };
  } catch {
    return { verdict: 'failed', table: null };
  }
}
