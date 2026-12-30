/**
 * The CALCIO '90 league: people who play each other from two phones, scored
 * as the cabinet's own groups are, two points for a win and one for a draw,
 * over a calendar month. One blob a season, `league/football-YYYY-MM.json`,
 * written the way `api/scores.ts` writes its boards, whose notes on ETags and
 * on the CDN in front of the store hold here too.
 *
 * Nobody has an account. A player is a key their phone made for itself, and a
 * result counts only with both players' signatures under the same line, so
 * nobody can enter a result for somebody else. It does not stop one person
 * with two phones, or two keys. The daily limits below bound what that is
 * worth, and a table among friends is not worth more than that.
 */
import { createHash } from 'node:crypto';
import { get, put, BlobPreconditionFailedError } from '@vercel/blob';
import { schnorr } from '@noble/secp256k1';
import {
  BLOB_CACHE_SECONDS,
  BLOCKED_INITIALS,
  INITIALS,
  REMEMBER_MS,
  clientAddress,
  corsHeaders,
  fail,
  inTurn,
  hashAddress,
  pause
} from './scores.js';

export { OPTIONS } from './scores.js';

interface Player {
  pub: string;
  name: string;
}
interface Result {
  id: string;
  kind: 'match' | 'pens';
  at: number;
  host: Player;
  guest: Player;
  score: [number, number];
}

export interface Standing {
  /** The name last played under. */
  i: string;
  w: number;
  d: number;
  l: number;
  /** Goals for and against. */
  f: number;
  a: number;
  /** When the last result came in, which settles ties for whoever got there first. */
  t: number;
}
/** A result taken in the last two days: its id, when, from what address and between whom. */
interface Taken {
  id: string;
  t: number;
  h: string;
  p: string;
}
export interface Season {
  players: Record<string, Standing>;
  taken: Taken[];
}
interface Loaded {
  season: Season;
  etag: string;
}

const MAX_BODY_CHARS = 2048;
const DAY = 24 * 60 * 60;
/** Results between the same two that count in a day. */
export const PAIR_LIMIT = 5;
const ADDRESS_LIMIT = 20;
/** Writes a day, for the store's sake, as on the score boards. */
export const LEAGUE_LIMIT = 100;
/** How old a result may be when it arrives, and how far a phone's clock may run ahead. */
const LATE = DAY;
const AHEAD = 10 * 60;
export const MAX_ROWS = 20;
/** Players kept a season; past it whoever has the least makes room. */
const MAX_PLAYERS = 1000;
const WRITE_ATTEMPTS = 3;

const hexOf = (length: number) => new RegExp(`^[0-9a-f]{${length}}$`);
const KEY = hexOf(64);
const SIGNATURE = hexOf(128);
const ID = /^[0-9a-f]{32}\.\d{1,4}$/;

/** Kept the same as `resultLine` in `src/games/football/duel/result.ts` by a test. */
export const line = (r: Result): string =>
  ['calcio-league-1', r.id, r.kind, r.at, r.host.pub, r.host.name, r.guest.pub, r.guest.name, ...r.score].join('|');

export const seasonOf = (seconds: number): string => new Date(seconds * 1000).toISOString().slice(0, 7);
const pathOf = (season: string): string => `league/football-${season}.json`;
const seconds = (): number => Math.floor(Date.now() / 1000);

/** The season as this instance last wrote it; a hint only, as in `api/scores.ts`. */
export const remembered = new Map<string, Loaded & { until: number; order: number }>();
/** Counts the writes, so that a late answer to an old one is known for what it is. */
let writes = 0;

async function read(season: string, fresh: boolean): Promise<Loaded | null> {
  const found = await get(pathOf(season), { access: 'public', useCache: !fresh });
  if (!found || found.statusCode !== 200) return null;
  const raw = JSON.parse(await new Response(found.stream).text()) as Partial<Season> | null;
  return { season: { players: raw?.players ?? {}, taken: raw?.taken ?? [] }, etag: found.blob.etag };
}

const points = (s: Standing): number => 2 * s.w + s.d;
const better = (a: Standing, b: Standing): number => points(b) - points(a) || b.f - b.a - (a.f - a.a) || b.f - a.f || a.t - b.t;

/** The season as published: the best rows, each under the start of its key and none of the bookkeeping. */
export function publish(name: string, season: Season) {
  return {
    season: name,
    rows: Object.entries(season.players)
      .sort(([, a], [, b]) => better(a, b))
      .slice(0, MAX_ROWS)
      .map(([pub, s]) => ({
        id: pub.slice(0, 16),
        name: s.i,
        played: s.w + s.d + s.l,
        won: s.w,
        drawn: s.d,
        lost: s.l,
        goals: [s.f, s.a],
        points: points(s)
      }))
  };
}

export function enter(season: Season, r: Result, now: number, address: string): Season {
  const players = { ...season.players };
  for (const side of [0, 1] as const) {
    const who = side === 0 ? r.host : r.guest;
    const [mine, theirs] = [r.score[side], r.score[1 - side]];
    const s = players[who.pub] ?? { i: who.name, w: 0, d: 0, l: 0, f: 0, a: 0, t: now };
    players[who.pub] = {
      // Not refused, which would cost whoever played them the result as well.
      i: BLOCKED_INITIALS.has(who.name) ? 'AAA' : who.name,
      w: s.w + (mine > theirs ? 1 : 0),
      d: s.d + (mine === theirs ? 1 : 0),
      l: s.l + (mine < theirs ? 1 : 0),
      f: s.f + mine,
      a: s.a + theirs,
      t: now
    };
  }
  const kept = Object.entries(players).sort(([, a], [, b]) => better(a, b)).slice(0, MAX_PLAYERS);
  return {
    players: Object.fromEntries(kept),
    // Long enough to know every result again that is young enough to be sent again.
    taken: [{ id: r.id, t: now, h: address, p: pairOf(r) }, ...season.taken.filter(x => x.t > now - 2 * DAY)]
  };
}

const pairOf = (r: Result): string =>
  createHash('sha256').update([r.host.pub, r.guest.pub].sort().join('|')).digest('hex').slice(0, 16);

const isPlayer = (v: unknown): v is Player => {
  const p = v as Player | null;
  return (
    typeof p === 'object' && p !== null && typeof p.pub === 'string' && KEY.test(p.pub) &&
    typeof p.name === 'string' && INITIALS.test(p.name)
  );
};

function readResult(v: unknown, now: number): Result | null {
  const r = v as Result | null;
  if (typeof r !== 'object' || r === null) return null;
  if (typeof r.id !== 'string' || !ID.test(r.id) || (r.kind !== 'match' && r.kind !== 'pens')) return null;
  if (!Number.isSafeInteger(r.at) || r.at < now - LATE || r.at > now + AHEAD) return null;
  if (!isPlayer(r.host) || !isPlayer(r.guest) || r.host.pub === r.guest.pub) return null;
  if (!Array.isArray(r.score) || r.score.length !== 2 || !r.score.every(n => Number.isInteger(n) && n >= 0 && n <= 40)) return null;
  // A shootout has a winner.
  if (r.kind === 'pens' && r.score[0] === r.score[1]) return null;
  return r;
}

async function signed(r: Result, sigs: unknown): Promise<boolean> {
  if (!Array.isArray(sigs) || sigs.length !== 2 || !sigs.every(s => typeof s === 'string' && SIGNATURE.test(s))) return false;
  const digest = new Uint8Array(createHash('sha256').update(line(r)).digest());
  const bytes = (text: string) => new Uint8Array(Buffer.from(text, 'hex'));
  try {
    return (
      (await schnorr.verifyAsync(bytes(sigs[0]), digest, bytes(r.host.pub))) &&
      (await schnorr.verifyAsync(bytes(sigs[1]), digest, bytes(r.guest.pub)))
    );
  } catch {
    return false;
  }
}

export async function GET(request: Request): Promise<Response> {
  const cors = corsHeaders(request);
  const name = seasonOf(seconds());
  try {
    const loaded = await read(name, false);
    return Response.json(publish(name, loaded?.season ?? { players: {}, taken: [] }), {
      headers: { ...cors, 'Cache-Control': 'public, max-age=30, s-maxage=30, stale-while-revalidate=60' }
    });
  } catch {
    return fail(503, 'league unavailable', cors);
  }
}

export async function POST(request: Request): Promise<Response> {
  const cors = corsHeaders(request);
  const raw = await request.text();
  if (raw.length > MAX_BODY_CHARS) return fail(413, 'body too large', cors);
  let body: { result?: unknown; sigs?: unknown } | null;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, 'malformed body', cors);
  }
  const result = readResult(body?.result, seconds());
  if (!result) return fail(400, 'bad result', cors);
  if (!(await signed(result, body?.sigs))) return fail(403, 'not signed by both', cors);
  try {
    return await take(result, hashAddress(clientAddress(request)), cors);
  } catch {
    return fail(503, 'league unavailable', cors);
  }
}

async function take(r: Result, address: string, cors: Record<string, string>): Promise<Response> {
  const name = seasonOf(r.at);
  const answer = (season: Season, counted: boolean) => Response.json({ counted, table: publish(name, season) }, { headers: cors });
  /** The answer to a result that changes nothing, or null for one to write down. */
  const settled = ({ taken, players }: Season, now: number): Response | null => {
    // Both phones send it, and either may send it twice.
    if (taken.some(x => x.id === r.id && x.p === pairOf(r))) return answer({ taken, players }, true);
    const today = taken.filter(x => x.t > now - DAY);
    if (today.filter(x => x.p === pairOf(r)).length >= PAIR_LIMIT) return answer({ taken, players }, false);
    if (today.filter(x => x.h === address && x.t > now - 3600).length >= ADDRESS_LIMIT) return fail(429, 'too many results', cors);
    return today.length >= LEAGUE_LIMIT ? fail(429, 'league is full for today', cors) : null;
  };

  const cached = await read(name, false).catch(() => null);
  const early = cached && settled(cached.season, seconds());
  if (early) return early;

  return inTurn(`league/${name}`, () => write());

  async function write(): Promise<Response> {
    for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
      if (attempt > 0) await pause(150 * attempt);
      const last = remembered.get(name);
      const loaded = last && last.until > Date.now() ? last : await read(name, true);
      // An absent season is believed only at the last attempt: see `chart` in `api/scores.ts`.
      if (!loaded && attempt < WRITE_ATTEMPTS - 1) continue;
      const now = seconds();
      const season = loaded?.season ?? { players: {}, taken: [] };
      const done = settled(season, now);
      if (done) return done;
      const next = enter(season, r, now, address);
      const order = ++writes;
      try {
        const { etag } = await put(pathOf(name), JSON.stringify(next), {
          access: 'public',
          contentType: 'application/json',
          // The first result of a month makes the file and never replaces one, which would lose somebody else's. Losing that race is a 503, and the phone asks again.
          allowOverwrite: loaded !== null,
          cacheControlMaxAge: BLOB_CACHE_SECONDS,
          ...(loaded ? { ifMatch: loaded.etag } : {})
        });
        // An answer slower than a turn may find a later write remembered already.
        if ((remembered.get(name)?.order ?? 0) < order) remembered.set(name, { season: next, etag, until: Date.now() + REMEMBER_MS, order });
        return answer(next, true);
      } catch (error) {
        if (!(error instanceof BlobPreconditionFailedError)) throw error;
        // Only what this was built on: another result may have been written since.
        if (remembered.get(name)?.etag === loaded?.etag) remembered.delete(name);
      }
    }
    return fail(503, 'league busy, try again', cors, { 'Retry-After': '5' });
  }
}
