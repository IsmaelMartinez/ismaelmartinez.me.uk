/**
 * Global arcade high-score tables, one blob per cabinet.
 *
 * A game's entire state lives in a single JSON blob at `scores/<era>/<gameId>.json`,
 * so a submission costs one read and one write however much bookkeeping the
 * abuse rules need:
 *
 *   top     the all-time top ten, merged on every write
 *   recent  every submission inside the rate-limit window, kept for replay
 *           dedupe and for the two caps below
 *
 * `top` used to be re-derived on each write from a rolling history of the 500
 * newest submissions. That quietly made the board a *recent* top ten rather
 * than an all-time one: once a busy game passed five hundred runs, the oldest
 * entries fell out of the history and their scores vanished off the board even
 * if they were still the best ever posted. Merging each new entry into a
 * persisted `top` instead means a record leaves the board only when ten better
 * ones have pushed it off.
 *
 * Because that state is per blob, the per-address limit is per address per
 * game, not per address overall: one address can spend it on each of the ten
 * boards. Making it global would need a tenth shared blob and a second
 * read-modify-write on every submission, which is not worth it here, because
 * the per-game daily cap below is what actually bounds the quota.
 *
 * Timestamps are server-assigned. The arcade tie rule (equal scores keep the
 * older entry higher) survives globally only if `t` is monotonic with write
 * order, which a client-supplied time would not be, so a `t` in the request
 * body is ignored.
 *
 * This file lives at the repository root rather than under `src/pages/api/`
 * because the site is a static Astro build with no adapter: a page-route API
 * would be prerendered to a file and never run. Vercel deploys anything in a
 * root `api/` directory as a function regardless of framework.
 */

import { createHash, createHmac } from 'node:crypto';
import { get, put, BlobPreconditionFailedError } from '@vercel/blob';

/**
 * A row of the board as stored. Short keys because the blob is read whole.
 * `t` and `n` never leave the server: `t` settles ties, `n` identifies a
 * resent submission so it cannot chart twice.
 */
export interface BoardEntry {
  i: string;
  s: number;
  t: number;
  n: string;
}

/** A row of the published table. Timestamps and nonces stay server-side. */
export interface TopEntry {
  i: string;
  s: number;
}

/** A submission inside the rate-limit window: when, from whom, and which one. */
export interface RecentEntry {
  h: string;
  t: number;
  n: string;
}

export interface StoredBoard {
  top: BoardEntry[];
  recent: RecentEntry[];
}

interface LoadedBoard {
  board: StoredBoard;
  etag: string;
}

interface Submission {
  game: string;
  initials: string;
  score: number;
  nonce: string;
}

/** The ten boards: nine cabinets, with Cascade fielding one per mode. */
export const GAMES: readonly string[] = [
  'snake',
  'tanks',
  'city',
  'lemmings',
  'towerdefense',
  'cascade',
  'cascade-countdown',
  'football',
  'primetime',
  'hotfix'
];

const ALLOWED_ORIGINS = [
  'https://ismaelmartinez.me.uk',
  'https://ismaelmartinezmeuk.vercel.app',
  'http://localhost:4321'
];

/**
 * Rows the board keeps. The client's `MAX_ENTRIES` must agree: it decides
 * whether a finished run is worth interrupting the player for initials, and
 * measures that against this board. Exported so a test can hold the two in
 * step, since importing across the client/server seam would pull server code
 * into the browser bundle.
 */
export const MAX_TOP = 10;
const MAX_BODY_CHARS = 1024;
/**
 * The submission ceiling. Exported for the same reason `MAX_TOP` is: the
 * client duplicates it (`globalScores.ts`) so it can tell a player their run
 * is off the scale rather than relaying this endpoint's 400 as a generic
 * "not saved", and a test holds the two in step.
 */
export const MAX_SCORE = 10_000_000;
export const INITIALS = /^[A-Z0-9]{1,3}$/;

/**
 * Nonces exist only for replay dedupe, but they are stored verbatim in a
 * world-readable blob: bound them to a UUID-sized safe alphabet so the blob
 * cannot carry free-text graffiti. The client sends crypto.randomUUID().
 */
const NONCE = /^[A-Za-z0-9-]{1,64}$/;

/**
 * Three letters of A-Z0-9 reach a handful of slurs and obscenities, and this
 * board is public, shared and has no admin endpoint: anything that lands here
 * shows on every cabinet in three locales until someone hand-edits the blob.
 * Rejected rather than rewritten, so a client that sends one sees the failure.
 */
export const BLOCKED_INITIALS = new Set([
  'ASS', 'CNT', 'COK', 'CUM', 'DIC', 'DIK', 'FAG', 'FUC', 'FUK', 'FUX',
  'GAY', 'JAP', 'JEW', 'KKK', 'NIG', 'PIS', 'POO', 'PUS', 'SEX', 'SHT',
  'SLT', 'SPS', 'TIT', 'TWT', 'VAG', 'WOG'
]);

/**
 * Every finished run is offered to the board now, not just the ones that
 * charted on a player's own device table, so these caps see roughly one
 * submission per game played rather than one per personal best. Sized for
 * that: a long session on one cabinet fits inside the hourly allowance, and
 * the daily cap is loose enough to survive the traffic of being linked
 * somewhere busy while still bounding the blob write quota, whose worst case
 * is one board frozen for a day. CORS gates who can read the response, not
 * who can post, so anyone with curl is inside the per-address limit's reach.
 */
const ADDRESS_LIMIT = 20;
const ADDRESS_WINDOW = 60 * 60;
/*
 * 100, down from 300 (2026-11-28 security review). One address can spend its
 * hourly allowance on every board, so the old cap let a single curl loop make
 * about 3,300 writes a day across the eleven boards, which is the Blob quota
 * rather than a bound on it. A hundred finished runs a day per cabinet is
 * still far more than the arcade sees.
 */
const GAME_LIMIT = 100;
const GAME_WINDOW = 24 * 60 * 60;

const WRITE_ATTEMPTS = 3;

/**
 * Pause before re-reading after a losing attempt. A read can trail a write
 * that has only just landed, so retrying instantly tends to fetch the same
 * stale view and burn the attempt for nothing.
 */
const RETRY_BACKOFF_MS = 150;

/** Seconds a caller is asked to wait after losing every conditional attempt. */
const BUSY_RETRY_AFTER = 5;

export const pause = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Blobs are cached for a month by default. A minute is the floor the API
 * allows and is all a leaderboard needs: submitters see their own new table
 * in the POST response, so nobody is looking at a stale board they just
 * changed.
 */
export const BLOB_CACHE_SECONDS = 60;

/**
 * The board as this function instance last wrote it, by game.
 *
 * The store is public, and the SDK honours `useCache: false` for private blobs
 * only, so a read soon after a write is answered by the CDN with the board as
 * it was. The write built on that copy fails its ETag, as it should, but so do
 * the retries a moment later, and the second score on a game inside a minute
 * was lost. `put` returns the ETag of what it wrote, so the next submission
 * builds on that instead of asking a CDN that has not heard.
 *
 * It is only a hint and never the authority: the write still carries the ETag,
 * so a remembered board that somebody has since replaced is refused, dropped,
 * and read again. That also makes it safe for this to live in one instance's
 * memory. A second instance writing within the same minute can still lose its
 * attempts, which at this arcade's traffic is rare.
 *
 * Exported for the tests, which share one module between cases.
 */
export const written = new Map<string, LoadedBoard & { until: number; order: number }>();

/**
 * Numbers each write as it is sent, after its read. That is the order the
 * boards landed in: a write only lands on a board it has read, so it was sent
 * after the one it builds on had landed. Answers can come back in any order.
 */
let writes = 0;

/** Twice the time the CDN may hold a copy; after that a read is good enough. */
export const REMEMBER_MS = 2 * BLOB_CACHE_SECONDS * 1000;

const recall = (gameId: string): LoadedBoard | null => {
  const last = written.get(gameId);
  return last && last.until > Date.now() ? last : null;
};

/**
 * Which set of boards is in use. Changing it is how every board is reset: the
 * games start on paths nothing has been written to, once this is deployed, and
 * the old blobs stay in the store as they were, so changing it back undoes it.
 * It also clears the rate-limit counts, which live in the same blobs.
 *
 * `2027-01` is the public launch. The boards before it, from development, are
 * at `scores/<gameId>.json`.
 */
export const BOARD_ERA = '2027-01';

const boardPath = (gameId: string): string => `scores/${BOARD_ERA}/${gameId}.json`;

/**
 * Adds an entry to the all-time top ten. Highest score first; equal scores
 * keep the earlier submission above.
 *
 * The new entry is appended before sorting, so a stable sort leaves an
 * existing entry above one that ties it on both score and second — likely, in
 * fact, since contending writes retry within a second of each other, and at
 * that point arrival order is the only remaining signal for which came first.
 */
export function mergeTop(top: BoardEntry[], entry: BoardEntry): BoardEntry[] {
  return [...top, entry].sort((a, b) => b.s - a.s || a.t - b.t).slice(0, MAX_TOP);
}

/** The wire form of a board: the private columns are dropped here, once. */
export const publish = (top: BoardEntry[]): TopEntry[] => top.map(({ i, s }) => ({ i, s }));

/**
 * A submission's place on the board: 1-based when it charted, 0 when it did
 * not.
 */
const rankOf = (top: BoardEntry[], nonce: string): number => {
  const index = top.findIndex(e => e.n === nonce);
  return index >= 0 ? index + 1 : 0;
};

/**
 * The guards narrow to exactly the fields they establish, leaving `t` and `n`
 * unknown for the coercions below to settle. Narrowing to `Partial<BoardEntry>`
 * instead would claim less than was proved and put the invariant back on
 * non-null assertions, where a future edit to a guard could not be caught.
 */
const isBoardEntry = (value: unknown): value is { i: string; s: number; t?: unknown; n?: unknown } =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as BoardEntry).i === 'string' &&
  Number.isFinite((value as BoardEntry).s);

const isRecentEntry = (value: unknown): value is { h: string; t: number; n?: unknown } =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as RecentEntry).h === 'string' &&
  Number.isFinite((value as RecentEntry).t);

/**
 * Timestamps are sort keys, so a NaN or an Infinity read back off storage
 * would make the board's comparator inconsistent rather than merely wrong.
 * Anything unusable is treated as the oldest possible entry.
 */
const asTime = (value: unknown): number => (Number.isFinite(value) ? (value as number) : 0);

/** Nonces are written back into a world-readable blob, so only strings pass. */
const asNonce = (value: unknown): string => (typeof value === 'string' ? value : '');

/**
 * Re-establishes the blob's shape on read.
 *
 * Boards written before `top` was persisted carry an extra `all` history and
 * `top` rows without `t`/`n`; those rows are the oldest the board has, and
 * defaulting their timestamp to 0 ranks them accordingly, so the upgrade needs
 * no migration pass. The retired history is simply dropped, which resets the
 * daily counter once and nothing else.
 */
export function normalizeBoard(raw: unknown): StoredBoard {
  const board = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<StoredBoard>;
  const top = Array.isArray(board.top) ? board.top : [];
  const recent = Array.isArray(board.recent) ? board.recent : [];
  return {
    top: top.filter(isBoardEntry).map(e => ({ i: e.i, s: e.s, t: asTime(e.t), n: asNonce(e.n) })),
    recent: recent.filter(isRecentEntry).map(e => ({ h: e.h, t: e.t, n: asNonce(e.n) }))
  };
}

/**
 * Access-Control-Allow-Origin carries one value, never a list, so the
 * request's own origin is echoed back when it is on the allowlist and the
 * header is omitted otherwise. `Vary: Origin` stops a cache handing one
 * site's echo to another.
 */
export function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('origin');
  const headers: Record<string, string> = { Vary: 'Origin' };
  if (origin && ALLOWED_ORIGINS.includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

export function fail(
  status: number,
  message: string,
  cors: Record<string, string>,
  extra: Record<string, string> = {}
): Response {
  return Response.json({ error: message }, { status, headers: { ...cors, ...extra } });
}

/**
 * Blob URLs are public, so `recent` is world-readable and must never carry a
 * raw address.
 *
 * The salt is `SCORES_HASH_SALT` when that is set: a dedicated random value,
 * keyed through HMAC, so the store's write credential is not also the key
 * material behind values published in a public blob (2026-12 security
 * review). Until the variable exists the original derivation still applies,
 * salted with the read-write token, which is a server-only secret that is
 * always present, so deploying this ahead of the variable changes nothing.
 *
 * Setting or rotating the salt changes every hash, so the per-address counts
 * already in `recent` stop matching and each address gets a fresh hourly
 * allowance once. The per-game daily cap counts entries, not hashes, and is
 * unaffected.
 */
export function hashAddress(address: string): string {
  const salt = process.env.SCORES_HASH_SALT;
  if (salt) return createHmac('sha256', salt).update(address).digest('hex').slice(0, 16);
  return createHash('sha256')
    .update(`${process.env.BLOB_READ_WRITE_TOKEN}${address}`)
    .digest('hex')
    .slice(0, 16);
}

export function clientAddress(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip') ?? '';
}

/**
 * Reads a board, or null when the game has no blob yet. `fresh` asks to bypass
 * the blob CDN, which the SDK only does for a private store: on this public
 * one the answer can still trail a write by up to a minute (see `written`).
 * What is guaranteed is that the ETag belongs to the bytes just read, so a
 * write built on a stale copy is refused rather than dropping scores.
 */
async function readBoard(gameId: string, fresh: boolean): Promise<LoadedBoard | null> {
  const result = await get(boardPath(gameId), { access: 'public', useCache: !fresh });
  if (!result || result.statusCode !== 200) return null;
  const raw: unknown = JSON.parse(await new Response(result.stream).text());
  return { board: normalizeBoard(raw), etag: result.blob.etag };
}

export function OPTIONS(request: Request): Response {
  return new Response(null, {
    status: 204,
    headers: {
      ...corsHeaders(request),
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}

export async function GET(request: Request): Promise<Response> {
  const cors = corsHeaders(request);
  try {
    const loaded = await Promise.all(GAMES.map(gameId => readBoard(gameId, false)));
    const tables: Record<string, TopEntry[]> = {};
    GAMES.forEach((gameId, index) => {
      tables[gameId] = publish(loaded[index]?.board.top ?? []);
    });
    return Response.json(tables, {
      headers: { ...cors, 'Cache-Control': 'public, max-age=30, s-maxage=30, stale-while-revalidate=60' }
    });
  } catch {
    return fail(503, 'scores unavailable', cors);
  }
}

export async function POST(request: Request): Promise<Response> {
  const cors = corsHeaders(request);

  // Size is checked on the raw text: a megabyte of JSON never reaches the parser.
  const raw = await request.text();
  if (raw.length > MAX_BODY_CHARS) return fail(413, 'body too large', cors);

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fail(400, 'malformed body', cors);
  }
  if (typeof parsed !== 'object' || parsed === null) return fail(400, 'malformed body', cors);

  const { game, initials, score, nonce } = parsed as Partial<Submission>;
  if (typeof game !== 'string' || !GAMES.includes(game)) return fail(400, 'unknown game', cors);
  if (typeof initials !== 'string' || !INITIALS.test(initials)) return fail(400, 'bad initials', cors);
  if (BLOCKED_INITIALS.has(initials)) return fail(400, 'bad initials', cors);
  if (typeof score !== 'number' || !Number.isSafeInteger(score) || score <= 0 || score >= MAX_SCORE) {
    return fail(400, 'bad score', cors);
  }
  if (typeof nonce !== 'string' || !NONCE.test(nonce)) return fail(400, 'bad nonce', cors);

  try {
    return await record(request, cors, { game, initials, score, nonce });
  } catch {
    // Blob trouble. The cabinets keep playing; the run just doesn't chart.
    return fail(503, 'scores unavailable', cors);
  }
}

/**
 * Why a board must refuse this submission, or null when it may be written.
 * One function for both the cached pre-check and the authoritative check in
 * the write loop, so the two cannot drift apart.
 */
function refusal(recent: RecentEntry[], hash: string, now: number): string | null {
  const live = recent.filter(r => r.t > now - GAME_WINDOW);

  // Per address per game per hour: `recent` lives in this game's blob and
  // sees no other board's traffic. See the note at the top of the file.
  if (live.filter(r => r.h === hash && r.t > now - ADDRESS_WINDOW).length >= ADDRESS_LIMIT) {
    return 'too many submissions';
  }

  // The cost cap: without it a scripted flood burns the Blob quota, and an
  // over-quota Hobby store is disabled for thirty days.
  if (live.length >= GAME_LIMIT) return 'board is full for today';
  return null;
}

/** The last write in line for each game in this instance. */
const turns = new Map<string, { begun: Promise<void>; done: Promise<unknown> }>();

/** How long a write waits for the one before it, once that one has begun. */
const TURN_MS = 2000;

/**
 * Runs writes to one game one after another, so that scores arriving together
 * each build on the board the last one left in `written`, however slowly the
 * store answers, rather than spending their attempts on a copy they know is
 * old. The wait is bounded because a hung request must not take the board down
 * with it, and going early is safe: the write is conditional either way.
 */
export async function inTurn<T>(gameId: string, write: () => Promise<T>): Promise<T> {
  const before = turns.get(gameId);
  let begin = (): void => {};
  const begun = new Promise<void>(resolve => {
    begin = resolve;
  });
  const done = (async () => {
    if (before) {
      // Not from arrival: time the one before spent in line is not its write.
      await before.begun;
      await Promise.race([before.done.catch(() => {}), pause(TURN_MS)]);
    }
    begin();
    return write();
  })();
  const turn = { begun, done };
  turns.set(gameId, turn);
  try {
    return await done;
  } finally {
    if (turns.get(gameId) === turn) turns.delete(gameId);
  }
}

async function record(
  request: Request,
  cors: Record<string, string>,
  submission: Submission
): Promise<Response> {
  const { game, nonce } = submission;
  const hash = hashAddress(clientAddress(request));

  /*
   * Refuse a limited caller off the cached board before paying for anything
   * else. The loop below asks for a fresh read on every attempt, and it used to
   * be the only place the limits were checked, so a caller already over the
   * cap still cost an origin read per request, without bound: the limiter
   * bounded writes and nothing bounded reads. `recent` only ever grows inside
   * its window, so a cached copy can be up to a minute behind but can never
   * show a caller as limited who is not. A failed cached read just falls
   * through to the authoritative path.
   *
   * A resent nonce is answered from the cached board too, and before the
   * limits, since it asks for nothing new. It must not be waved through to
   * the loop instead: nonces sit in a world-readable blob, so anyone could
   * replay one to buy an origin read per request with no cap at all. A nonce
   * the cache has not caught up with yet is still deduplicated by the loop.
   */
  const cached = await readBoard(game, false).catch(() => null);
  if (cached) {
    if (cached.board.recent.some(r => r.n === nonce)) {
      return Response.json(
        { rank: rankOf(cached.board.top, nonce), table: publish(cached.board.top) },
        { headers: cors }
      );
    }
    const reason = refusal(cached.board.recent, hash, Math.floor(Date.now() / 1000));
    if (reason) return fail(429, reason, cors);
  }

  return inTurn(game, () => chart(cors, submission, hash));
}

/** The authoritative read, check and conditional write, retried when it loses. */
async function chart(
  cors: Record<string, string>,
  { game, initials, score, nonce }: Submission,
  hash: string
): Promise<Response> {
  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
    if (attempt > 0) await pause(RETRY_BACKOFF_MS * attempt);
    const loaded = recall(game) ?? (await readBoard(game, true));
    const finalAttempt = attempt === WRITE_ATTEMPTS - 1;

    /*
     * An absent board normally means this is the first score the game has
     * ever taken, and the write below then has no ETag to match on. But a
     * read that trails a blob created moments earlier looks exactly the same
     * from here, and `put` offers no conditional-create to tell them apart.
     * Believing a lagging read would send an unconditional write that
     * replaces the whole board rather than adding to it, which is how a real
     * submission went missing in testing. So absence is only accepted on the
     * final attempt, once the backoffs above have given storage time to
     * settle. A genuine first write costs those attempts once per game.
     */
    if (!loaded && !finalAttempt) continue;

    const board = loaded?.board ?? { top: [], recent: [] };
    const now = Math.floor(Date.now() / 1000);

    // A resent submission (flaky network, double tap) must not chart twice.
    if (board.recent.some(r => r.n === nonce)) {
      return Response.json(
        { rank: rankOf(board.top, nonce), table: publish(board.top) },
        { headers: cors }
      );
    }

    // Everything older than the longest window is dead weight, so one prune
    // serves both counts below and keeps the blob a bounded size.
    const live = board.recent.filter(r => r.t > now - GAME_WINDOW);

    const reason = refusal(live, hash, now);
    if (reason) return fail(429, reason, cors);

    const entry: BoardEntry = { i: initials, s: score, t: now, n: nonce };
    const next: StoredBoard = {
      top: mergeTop(board.top, entry),
      // Newest first. The daily cap above is the bound: a write only happens
      // under GAME_LIMIT live entries, so this never grows past it.
      recent: [{ h: hash, t: now, n: nonce }, ...live]
    };

    const order = ++writes;
    try {
      const { etag } = await put(boardPath(game), JSON.stringify(next), {
        access: 'public',
        contentType: 'application/json',
        allowOverwrite: true,
        cacheControlMaxAge: BLOB_CACHE_SECONDS,
        /*
         * Every write that read an existing board carries its ETag, on every
         * attempt, so a read that went stale mid-merge is rejected here and
         * retried, and a caller that loses every attempt is told the board is
         * busy rather than being written anyway.
         *
         * The final attempt used to drop the ETag so the player's score was
         * sure to land. But every limit in this file is counted from `recent`
         * as read before the write, so an unconditional write let a burst of
         * parallel requests all pass the caps and all write, with the last one
         * replacing the others' entries in `recent` as well: the daily cap
         * bounded nothing, and the same burst could overwrite a score that had
         * only just charted (2026-12 security review). With the ETag always
         * required, successful writes to a board are strictly serialised, each
         * one sees the entries before it, and the caps hold.
         *
         * The only write without an ETag is the first one a game ever takes,
         * where there is no blob to match and `put` has no conditional create.
         */
        ...(loaded ? { ifMatch: loaded.etag } : {})
      });
      // An answer slower than a turn may find a later write remembered already.
      if ((written.get(game)?.order ?? 0) < order) {
        written.set(game, { board: next, etag, until: Date.now() + REMEMBER_MS, order });
      }
    } catch (error) {
      if (!(error instanceof BlobPreconditionFailedError)) throw error;
      // Replaced by somebody else, unless a submission that stopped waiting for
      // this one has already remembered a newer board to build on.
      if (written.get(game)?.etag === loaded?.etag) written.delete(game);
      if (!finalAttempt) continue;
      // Not an outage: the board is taking writes faster than this one could
      // get in. The run is not charted and the caller may offer it again.
      return fail(503, 'board busy, try again', cors, { 'Retry-After': String(BUSY_RETRY_AFTER) });
    }

    return Response.json({ rank: rankOf(next.top, nonce), table: publish(next.top) }, { headers: cors });
  }

  // Unreachable: the final iteration returns or throws on every path. Kept
  // only because the loop's exit is not something the type checker can prove.
  return fail(503, 'board busy, try again', cors, { 'Retry-After': String(BUSY_RETRY_AFTER) });
}
