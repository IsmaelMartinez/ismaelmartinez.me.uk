import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createHash, createHmac } from 'node:crypto';
import { get, put } from '@vercel/blob';
import {
  BOARD_ERA,
  GAMES,
  MAX_TOP,
  MAX_SCORE,
  mergeTop,
  normalizeBoard,
  publish,
  written,
  GET,
  POST,
  OPTIONS,
  type BoardEntry,
  type StoredBoard
} from '../../api/scores';
import { MAX_ENTRIES } from '../../src/games/engine/highscores';
import { MAX_SCORE as CLIENT_MAX_SCORE } from '../../src/games/engine/globalScores';

/**
 * An in-memory stand-in for the blob store. It has to be built inside
 * `vi.hoisted` because the mock factory runs when `api/scores` first imports
 * `@vercel/blob`, which happens before this file's own bindings exist.
 *
 * `onRead` is the hook the ETag tests use: it fires once, immediately after a
 * read returns, to simulate a rival write landing mid-merge. Only a read that
 * bypasses the cache arms it, because that is the read a merge is built on;
 * the cached rate-limit pre-check ahead of it must not spend the hook, or the
 * rival would land before the merge began and the race would go untested.
 *
 * `edge`, when a test switches it on, is the CDN in front of a public store:
 * a read keeps being answered with the copy the CDN took for a minute,
 * whatever `useCache` says, because the SDK honours that option for private
 * blobs only.
 */
const blob = vi.hoisted(() => {
  class MockPreconditionFailedError extends Error {}
  return {
    store: new Map<string, { json: string; etag: string }>(),
    state: { onRead: null as null | (() => void), writes: 0, lag: [] as (number | 'never')[], readLag: 0 },
    edge: null as null | Map<string, { json: string; etag: string; until: number }>,
    MockPreconditionFailedError
  };
});

vi.mock('@vercel/blob', () => ({
  get: vi.fn(async (pathname: string, options?: { useCache?: boolean }) => {
    // Slow to look, for the first read a merge is built on.
    const slow = options?.useCache === false ? blob.state.readLag : 0;
    if (slow) {
      blob.state.readLag = 0;
      await new Promise(resolve => setTimeout(resolve, slow));
    }
    let found = blob.store.get(pathname);
    if (blob.edge) {
      const held = blob.edge.get(pathname);
      if (held && held.until > Date.now()) found = held;
      else if (found) blob.edge.set(pathname, { ...found, until: Date.now() + 60_000 });
    }
    const result = found
      ? {
          statusCode: 200 as const,
          stream: new Response(found.json).body,
          headers: new Headers(),
          blob: { etag: found.etag, pathname }
        }
      : null;
    const hook = blob.state.onRead;
    if (hook && options?.useCache === false) {
      blob.state.onRead = null;
      hook();
    }
    return result;
  }),
  put: vi.fn(async (pathname: string, body: string, options: { ifMatch?: string }) => {
    const found = blob.store.get(pathname);
    if (options.ifMatch !== undefined && found?.etag !== options.ifMatch) {
      throw new blob.MockPreconditionFailedError('precondition failed');
    }
    const etag = `etag-written-${++blob.state.writes}`;
    // A slow answer: the write has landed, the caller has yet to hear so. One
    // that never comes stands for a request that hangs before it lands.
    const lag = blob.state.lag.shift();
    if (lag === 'never') return new Promise<never>(() => {});
    blob.store.set(pathname, { json: body, etag });
    if (lag) await new Promise(resolve => setTimeout(resolve, lag));
    return { pathname, etag, url: `https://store.public.blob.vercel-storage.com/${pathname}` };
  }),
  BlobPreconditionFailedError: blob.MockPreconditionFailedError
}));

const ORIGIN = 'https://ismaelmartinez.me.uk';
const NOW_SECONDS = 1785000000;
const AN_HOUR = 60 * 60;
const A_DAY = 24 * 60 * 60;
const TOKEN = 'vercel_blob_rw_test_token';
const ADDRESS_LIMIT = 20;
const GAME_LIMIT = 100;
const ADDRESS = '203.0.113.5';

/** What the handler derives for the test address, so the salt stays its own business. */
const ADDRESS_HASH = createHash('sha256')
  .update(`${TOKEN}${ADDRESS}`)
  .digest('hex')
  .slice(0, 16);

const entry = (i: string, s: number, t: number, n: string): BoardEntry => ({ i, s, t, n });

function seed(gameId: string, board: Partial<StoredBoard>, etag = `etag-${gameId}`): void {
  const full: StoredBoard = { top: [], recent: [], ...board };
  blob.store.set(`scores/${BOARD_ERA}/${gameId}.json`, { json: JSON.stringify(full), etag });
}

/**
 * Seeds a board from its rows, deriving the matching `recent` submissions so a
 * test can keep describing a board by the scores on it. Each row is credited
 * to its own address, so seeding a board does not accidentally spend one
 * address's hourly allowance.
 */
function seedBoard(gameId: string, entries: BoardEntry[], etag?: string): void {
  seed(
    gameId,
    {
      top: entries,
      recent: entries.map(e => ({ h: `hash-${e.n}`, t: e.t, n: e.n }))
    },
    etag
  );
}

/**
 * Seeds a board's submission history directly, for the rate-limit tests. Each
 * entry gets a distinct nonce so none of them collide with the submission
 * under test; `from` decides whose allowance they spend and `at` how long ago
 * they landed, which is the whole of what separates these cases.
 */
function seedTraffic(
  gameId: string,
  count: number,
  from: (index: number) => string,
  at: (index: number) => number
): void {
  seed(gameId, {
    recent: Array.from({ length: count }, (_, index) => ({
      h: from(index),
      t: at(index),
      n: `seeded-${index}`
    }))
  });
}

/** Every entry credited to the test's own address, so they share its quota. */
const sameAddress = () => ADDRESS_HASH;
/** A distinct address per entry, so no single one hits the per-address cap. */
const manyAddresses = (index: number) => `flooder-${index}`;

function stored(gameId: string): StoredBoard {
  const found = blob.store.get(`scores/${BOARD_ERA}/${gameId}.json`);
  if (!found) throw new Error(`no blob for ${gameId}`);
  return JSON.parse(found.json) as StoredBoard;
}

function postRequest(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request('https://ismaelmartinez.me.uk/api/scores', {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain',
      origin: ORIGIN,
      'x-forwarded-for': `${ADDRESS}, 70.41.3.18`,
      ...headers
    },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
}

const getRequest = (): Request =>
  new Request('https://ismaelmartinez.me.uk/api/scores', { headers: { origin: ORIGIN } });

const submission = (over: Record<string, unknown> = {}) => ({
  game: 'snake',
  initials: 'IMR',
  score: 4210,
  nonce: 'nonce-1',
  ...over
});

beforeEach(() => {
  blob.store.clear();
  blob.state.onRead = null;
  blob.state.lag = [];
  blob.state.readLag = 0;
  blob.edge = null;
  written.clear();
  vi.mocked(get).mockClear();
  vi.mocked(put).mockClear();
  vi.stubEnv('BLOB_READ_WRITE_TOKEN', TOKEN);
  // Date.now is stubbed rather than the whole timer suite: faking setImmediate
  // would stall the stream reads the blob mock hands back.
  vi.spyOn(Date, 'now').mockReturnValue(NOW_SECONDS * 1000);
  // Every wait here is one timer against another, so run them all five times
  // as fast rather than sit through the backoffs.
  const wait = globalThis.setTimeout;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((done: () => void, ms = 0) =>
    wait(done, ms / 5)) as typeof setTimeout);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('normalizeBoard', () => {
  it('keeps a well-formed board as it is', () => {
    const board = { top: [entry('AAA', 10, 1, 'a')], recent: [{ h: 'h', t: 1, n: 'a' }] };
    expect(normalizeBoard(board)).toEqual(board);
  });

  it('returns an empty board for anything that is not one', () => {
    for (const raw of [null, undefined, 42, 'nope', [], {}]) {
      expect(normalizeBoard(raw)).toEqual({ top: [], recent: [] });
    }
  });

  /*
   * The blob is world-readable and, with the token, hand-editable, so the
   * columns read back off it are treated as untrusted input. A non-finite
   * timestamp is the sharp one: it is a sort key, so it would make the
   * board's comparator inconsistent rather than merely misorder one row.
   */
  it('coerces unusable timestamps and nonces rather than sorting on them', () => {
    const board = normalizeBoard({
      top: [
        { i: 'AAA', s: 10, t: Number.NaN, n: { evil: true } },
        { i: 'BBB', s: 20, t: 'soon', n: 5 }
      ],
      recent: [{ h: 'h', t: Number.POSITIVE_INFINITY, n: 1 }]
    });
    expect(board.top).toEqual([
      { i: 'AAA', s: 10, t: 0, n: '' },
      { i: 'BBB', s: 20, t: 0, n: '' }
    ]);
    // A non-finite timestamp is not a submission time, so the row is dropped.
    expect(board.recent).toEqual([]);
  });

  it('drops malformed rows rather than trusting them', () => {
    const raw = {
      top: [entry('AAA', 10, 1, 'a'), { i: 'BBB' }, { s: 5 }, null, 'x'],
      recent: [{ h: 'h', t: 1, n: 'a' }, { h: 'h' }, { t: 2 }, null]
    };
    const board = normalizeBoard(raw);
    expect(board.top).toEqual([entry('AAA', 10, 1, 'a')]);
    expect(board.recent).toEqual([{ h: 'h', t: 1, n: 'a' }]);
  });

  /*
   * Boards written before the top ten was persisted carry a rolling `all`
   * history and `top` rows with no `t`/`n`. Those rows are the oldest scores
   * the board holds, so defaulting the timestamp to 0 ranks them accordingly
   * and the upgrade needs no migration pass. The retired history is dropped,
   * which resets the daily counter once and nothing else.
   */
  it('upgrades a pre-persisted-top board without losing its scores', () => {
    const board = normalizeBoard({
      top: [{ i: 'IMR', s: 4210 }],
      all: [{ i: 'IMR', s: 4210, t: 99, n: 'old' }],
      recent: [{ h: 'h', t: 99 }]
    });
    expect(board.top).toEqual([{ i: 'IMR', s: 4210, t: 0, n: '' }]);
    expect(board.recent).toEqual([{ h: 'h', t: 99, n: '' }]);
    expect(board).not.toHaveProperty('all');
  });
});

describe('CORS', () => {
  it('answers OPTIONS with 204 and echoes an allowlisted origin', () => {
    const response = OPTIONS(getRequest());
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(response.headers.get('vary')).toBe('Origin');
    expect(response.headers.get('access-control-allow-methods')).toContain('POST');
  });

  it('echoes each allowlisted origin rather than a list', () => {
    for (const origin of [
      'https://ismaelmartinez.me.uk',
      'https://ismaelmartinezmeuk.vercel.app',
      'http://localhost:4321'
    ]) {
      const response = OPTIONS(new Request('https://x/api/scores', { headers: { origin } }));
      expect(response.headers.get('access-control-allow-origin')).toBe(origin);
    }
  });

  it('omits the header entirely for an origin that is not allowlisted', () => {
    const response = OPTIONS(
      new Request('https://x/api/scores', { headers: { origin: 'https://evil.example' } })
    );
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    expect(response.headers.get('vary')).toBe('Origin');
  });

  it('omits the header on a POST from a foreign origin', async () => {
    const response = await POST(postRequest(submission(), { origin: 'https://evil.example' }));
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('GET', () => {
  it('shows nothing of the boards from before the launch', async () => {
    const old = JSON.stringify({ top: [{ i: 'OLD', s: 900, t: 1, n: 'old' }], recent: [] });
    for (const game of GAMES) blob.store.set(`scores/${game}.json`, { json: old, etag: 'old' });
    const response = await GET(new Request('https://ismaelmartinezmeuk.vercel.app/api/scores'));
    expect(await response.json()).toEqual(Object.fromEntries(GAMES.map(game => [game, []])));
  });

  it('returns a key for every game, empty where no board exists', async () => {
    const body = (await (await GET(getRequest())).json()) as Record<string, unknown[]>;
    expect(Object.keys(body).sort()).toEqual([...GAMES].sort());
    expect(Object.values(body).every(table => table.length === 0)).toBe(true);
  });

  it('publishes the stored board without its private columns', async () => {
    seedBoard('snake', [entry('BBB', 300, 2, 'b'), entry('AAA', 100, 1, 'a')]);
    const body = (await (await GET(getRequest())).json()) as Record<string, unknown[]>;
    expect(body.snake).toEqual([
      { i: 'BBB', s: 300 },
      { i: 'AAA', s: 100 }
    ]);
    // Timestamps and nonces are server-side bookkeeping and never ship.
    expect(Object.keys(body.snake[0] as object)).toEqual(['i', 's']);
  });

  it('still publishes a board written before the top ten was persisted', async () => {
    seed('snake', {
      top: [{ i: 'IMR', s: 4210 }] as unknown as BoardEntry[],
      recent: []
    });
    const body = (await (await GET(getRequest())).json()) as Record<string, unknown[]>;
    expect(body.snake).toEqual([{ i: 'IMR', s: 4210 }]);
  });

  it('sets the agreed Cache-Control header', async () => {
    const response = await GET(getRequest());
    expect(response.headers.get('cache-control')).toBe(
      'public, max-age=30, s-maxage=30, stale-while-revalidate=60'
    );
  });

  it('reads through the blob cache, which the blobs own short max-age bounds', async () => {
    await GET(getRequest());
    expect(vi.mocked(get).mock.calls[0][1]).toMatchObject({ useCache: true });
  });
});

describe('POST rejections', () => {
  it('rejects a body over 1KB before parsing it', async () => {
    const response = await POST(postRequest(submission({ nonce: 'n'.repeat(2000) })));
    expect(response.status).toBe(413);
    expect(vi.mocked(get)).not.toHaveBeenCalled();
  });

  it('rejects a malformed body', async () => {
    for (const body of ['not json at all', 'null', '42', '']) {
      const response = await POST(postRequest(body));
      expect(response.status).toBe(400);
    }
  });

  it('rejects a game that is not on the allowlist', async () => {
    for (const game of ['poo-poo-land', '', 'SNAKE', 'scores/../secrets', 42]) {
      const response = await POST(postRequest(submission({ game })));
      expect(response.status).toBe(400);
    }
    expect(vi.mocked(put)).not.toHaveBeenCalled();
  });

  it('rejects initials outside /^[A-Z0-9]{1,3}$/', async () => {
    for (const initials of ['', 'imr', 'ABCD', 'A B', 'A!', 42]) {
      const response = await POST(postRequest(submission({ initials })));
      expect(response.status).toBe(400);
    }
  });

  it('accepts one to three uppercase alphanumerics', async () => {
    for (const initials of ['A', 'A1', 'Z99']) {
      blob.store.clear();
      const response = await POST(postRequest(submission({ initials, nonce: `n-${initials}` })));
      expect(response.status).toBe(200);
    }
  });

  // The board is public, shared and has no admin endpoint, so a slur that
  // gets in stays on every cabinet until someone hand-edits the blob.
  it('rejects blocked initials even though they match the pattern', async () => {
    for (const initials of ['ASS', 'FUC', 'NIG', 'TIT']) {
      const response = await POST(postRequest(submission({ initials, nonce: `n-${initials}` })));
      expect(response.status).toBe(400);
    }
  });

  it('rejects scores that are not positive safe integers under ten million', async () => {
    for (const score of [0, -5, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 10_000_000, 1e21, '500']) {
      const response = await POST(postRequest(submission({ score })));
      expect(response.status).toBe(400);
    }
  });

  it('accepts the largest legal score', async () => {
    const response = await POST(postRequest(submission({ score: 9_999_999 })));
    expect(response.status).toBe(200);
  });

  it('rejects a missing or empty nonce', async () => {
    for (const nonce of ['', undefined, 7]) {
      const response = await POST(postRequest(submission({ nonce })));
      expect(response.status).toBe(400);
    }
  });

  it('rejects an oversized or unsafe nonce', async () => {
    for (const nonce of ['x'.repeat(65), 'not a nonce!', '<script>alert(1)</script>']) {
      const response = await POST(postRequest(submission({ nonce })));
      expect(response.status).toBe(400);
    }
  });

  it('answers with a plain message, never a stack trace', async () => {
    const response = await POST(postRequest(submission({ game: 'nope' })));
    const body = (await response.json()) as { error: string };
    expect(body).toEqual({ error: 'unknown game' });
  });
});

describe('POST writes', () => {
  it('charts a first submission and returns the new table', async () => {
    const response = await POST(postRequest(submission()));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ rank: 1, table: [{ i: 'IMR', s: 4210 }] });
    expect(stored('snake').top).toHaveLength(1);
  });

  it('reports the global rank, and 0 when the score misses the top ten', async () => {
    seedBoard(
      'snake',
      Array.from({ length: 12 }, (_, index) => entry('AAA', 1000 + index, index, `seed-${index}`))
    );

    const missed = await POST(postRequest(submission({ score: 1, nonce: 'low' })));
    expect(await missed.json()).toMatchObject({ rank: 0 });

    const charted = await POST(postRequest(submission({ score: 5000, nonce: 'high' })));
    expect(await charted.json()).toMatchObject({ rank: 1 });
  });

  it('writes without ifMatch on the first write and with it afterwards', async () => {
    await POST(postRequest(submission()));
    expect(vi.mocked(put).mock.calls[0][2]).not.toHaveProperty('ifMatch');

    await POST(postRequest(submission({ nonce: 'nonce-2', score: 10 })));
    expect(vi.mocked(put).mock.calls[1][2]).toHaveProperty('ifMatch');
  });

  it('bypasses the blob cache when reading to merge, so no rival score is lost', async () => {
    await POST(postRequest(submission()));
    // The first read is the cached rate-limit pre-check; the merge is the second.
    expect(vi.mocked(get).mock.calls[0][1]).toMatchObject({ useCache: true });
    expect(vi.mocked(get).mock.calls[1][1]).toMatchObject({ useCache: false });
  });

  it('keeps the stored blob cacheable for only a minute', async () => {
    await POST(postRequest(submission()));
    expect(vi.mocked(put).mock.calls[0][2]).toMatchObject({
      access: 'public',
      allowOverwrite: true,
      cacheControlMaxAge: 60
    });
  });

  it('assigns the timestamp itself and ignores a client-supplied one', async () => {
    await POST(postRequest(submission({ t: 1, s: 999999, i: 'HAX' })));
    expect(stored('snake').top[0]).toEqual({ i: 'IMR', s: 4210, t: NOW_SECONDS, n: 'nonce-1' });
  });

  it('stores the address as a salted hash, never in the clear', async () => {
    await POST(postRequest(submission()));
    const [recent] = stored('snake').recent;
    expect(recent).toEqual({ h: ADDRESS_HASH, t: NOW_SECONDS, n: 'nonce-1' });
    expect(JSON.stringify(stored('snake'))).not.toContain(ADDRESS);
  });

  it('keys the hash with SCORES_HASH_SALT through HMAC when it is set', async () => {
    vi.stubEnv('SCORES_HASH_SALT', 'a-dedicated-random-salt');
    await POST(postRequest(submission()));
    const expected = createHmac('sha256', 'a-dedicated-random-salt')
      .update(ADDRESS)
      .digest('hex')
      .slice(0, 16);
    expect(stored('snake').recent[0].h).toBe(expected);
    expect(stored('snake').recent[0].h).not.toBe(ADDRESS_HASH);
  });

  it('falls back to x-real-ip when there is no forwarded chain', async () => {
    const request = new Request('https://ismaelmartinez.me.uk/api/scores', {
      method: 'POST',
      headers: { origin: ORIGIN, 'x-real-ip': '198.51.100.7' },
      body: JSON.stringify(submission())
    });
    await POST(request);
    expect(stored('snake').recent[0].h).toMatch(/^[0-9a-f]{16}$/);
    expect(stored('snake').recent[0].h).not.toBe(ADDRESS_HASH);
  });

  /**
   * A record leaves the board only when ten better ones push it off. It used
   * to leave when five hundred newer submissions pushed it out of the rolling
   * history the table was re-derived from, which quietly made an all-time
   * board a recent one.
   */
  it('keeps an old record on the board however much newer traffic arrives', async () => {
    seedBoard('snake', [entry('OLD', 9_000_000, NOW_SECONDS - A_DAY - 5, 'ancient')]);
    await POST(postRequest(submission({ score: 10, nonce: 'fresh' })));
    const board = stored('snake');
    expect(board.top[0]).toMatchObject({ i: 'OLD', s: 9_000_000 });
    expect(board.top.map(e => e.n)).toContain('fresh');
  });

  it('prunes submissions older than the longest rate-limit window', async () => {
    seedTraffic('snake', 40, manyAddresses, index => NOW_SECONDS - A_DAY - index);
    await POST(postRequest(submission({ nonce: 'fresh' })));
    const board = stored('snake');
    expect(board.recent).toEqual([{ h: ADDRESS_HASH, t: NOW_SECONDS, n: 'fresh' }]);
  });
});

describe('POST idempotency', () => {
  it('treats a repeated nonce as a no-op and returns the current table', async () => {
    seedBoard('snake', [
      entry('AAA', 900, NOW_SECONDS - 10, 'nonce-1'),
      entry('BBB', 100, NOW_SECONDS - 5, 'other')
    ]);
    vi.mocked(put).mockClear();

    const response = await POST(postRequest(submission({ score: 4210 })));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      rank: 1,
      table: [
        { i: 'AAA', s: 900 },
        { i: 'BBB', s: 100 }
      ]
    });
    expect(vi.mocked(put)).not.toHaveBeenCalled();
  });
});

describe('POST conditional writes', () => {
  it('re-reads and merges when a rival write invalidates the ETag', async () => {
    seedBoard('snake', [entry('AAA', 900, NOW_SECONDS - 10, 'rival-0')], 'etag-first');
    blob.state.onRead = () => {
      seedBoard(
        'snake',
        [
          entry('AAA', 900, NOW_SECONDS - 10, 'rival-0'),
          entry('BBB', 800, NOW_SECONDS - 5, 'rival-1')
        ],
        'etag-second'
      );
    };

    const response = await POST(postRequest(submission({ score: 4210, nonce: 'mine' })));

    expect(response.status).toBe(200);
    // One cached pre-check, then the read that lost the race and its retry.
    expect(vi.mocked(get)).toHaveBeenCalledTimes(3);
    expect(vi.mocked(put)).toHaveBeenCalledTimes(2);
    // The rival's entry survived, which only holds if the retry re-read.
    expect(stored('snake').top.map(e => e.n).sort()).toEqual(['mine', 'rival-0', 'rival-1']);
    expect(await response.json()).toMatchObject({ rank: 1 });
  });

  /*
   * The final attempt used to drop the ETag and write regardless, so the
   * player's score always landed. That made every cap in the handler
   * bypassable: the limits are counted from the board as read, so a burst of
   * parallel requests all passed them and all wrote, the last replacing the
   * rest (2026-12 security review). Losing every conditional attempt now
   * answers 503 with Retry-After and leaves the board exactly as the rivals
   * wrote it.
   */
  it('answers 503 with Retry-After when every conditional attempt loses, and writes nothing', async () => {
    let rival = 0;
    const interlope = () => {
      blob.state.onRead = interlope;
      seedBoard('snake', [entry('AAA', 900, NOW_SECONDS - 10, 'rival-0')], `etag-rival-${rival++}`);
    };
    seed('snake', {}, 'etag-first');
    blob.state.onRead = interlope;

    const response = await POST(postRequest(submission({ nonce: 'loses' })));

    expect(response.status).toBe(503);
    expect(response.headers.get('Retry-After')).toBe('5');
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(await response.json()).toEqual({ error: 'board busy, try again' });
    expect(vi.mocked(put)).toHaveBeenCalledTimes(3);
    // Every attempt was conditional, the last one included.
    for (const call of vi.mocked(put).mock.calls) expect(call[2]).toHaveProperty('ifMatch');
    // The rival's board is untouched: nothing of the losing submission landed.
    expect(stored('snake').top.map(e => e.n)).toEqual(['rival-0']);
    expect(stored('snake').recent.map(e => e.n)).toEqual(['rival-0']);
  });

  /*
   * The burst the review described: many submissions built on the same read
   * of a board one short of its daily cap. Only the first to write can match
   * the ETag, so the cap admits exactly one of them.
   */
  it('lets only one of a burst of writes built on the same read through the daily cap', async () => {
    seedTraffic('snake', GAME_LIMIT - 1, manyAddresses, () => NOW_SECONDS - 60);

    const responses = await Promise.all(
      Array.from({ length: 5 }, (_, index) =>
        POST(postRequest(submission({ nonce: `burst-${index}` }), { 'x-forwarded-for': `198.51.100.${index}` }))
      )
    );

    const statuses = responses.map(r => r.status).sort();
    expect(statuses.filter(status => status === 200)).toHaveLength(1);
    expect(statuses.filter(status => status === 429)).toHaveLength(4);
    expect(stored('snake').recent).toHaveLength(GAME_LIMIT);
  });

  /*
   * Regression: a real submission went missing in production this way. The
   * store answers "no board" both for a game that has never been played and
   * for a read that trails a blob created a moment earlier, and `put` has no
   * conditional-create to separate them. Taking absence at face value sends a
   * write with no ETag, which replaces the board instead of adding to it.
   */
  it('retries rather than overwriting when a read trails a just-created board', async () => {
    blob.state.onRead = () => {
      seedBoard('snake', [entry('AAA', 900, NOW_SECONDS - 5, 'rival-0')], 'etag-created');
    };

    const response = await POST(postRequest(submission({ score: 4210, nonce: 'mine' })));

    expect(response.status).toBe(200);
    // The rival survived, which only holds if the absent read was not believed.
    expect(stored('snake').top.map(e => e.n).sort()).toEqual(['mine', 'rival-0']);
    // Every write that landed was conditional, so none could have clobbered.
    const conditional = vi
      .mocked(put)
      .mock.calls.every(call => (call[2] as { ifMatch?: string }).ifMatch !== undefined);
    expect(conditional).toBe(true);
  });

  it('still creates the board when it is genuinely absent', async () => {
    const response = await POST(postRequest(submission({ score: 100, nonce: 'first' })));

    expect(response.status).toBe(200);
    expect(stored('snake').top.map(e => e.n)).toEqual(['first']);
    // Absence is only accepted once the retries have given storage time to settle.
    // Three fresh reads, after the one cached pre-check.
    expect(vi.mocked(get)).toHaveBeenCalledTimes(4);
    expect(vi.mocked(put)).toHaveBeenCalledTimes(1);
  });
});

/*
 * Regression: with the CDN still holding the board as it was before the last
 * write, every read in the loop returned the same old ETag, all three attempts
 * lost, and the second score on a game inside a minute was answered 503 and
 * thrown away.
 */
describe('POST while the CDN still holds the old board', () => {
  beforeEach(() => {
    seedBoard('snake', [entry('AAA', 900, NOW_SECONDS - 500, 'old')]);
    blob.edge = new Map();
  });

  it('takes a run of scores on one game, one after another', async () => {
    for (const [index, score] of [500, 1200, 700].entries()) {
      const response = await POST(postRequest(submission({ score, nonce: `run-${index}` })));
      expect(response.status).toBe(200);
    }
    expect(stored('snake').top.map(e => e.s)).toEqual([1200, 900, 700, 500]);
    // Building on a remembered board must not cost a write its condition.
    for (const call of vi.mocked(put).mock.calls) expect(call[2]).toHaveProperty('ifMatch');
  });

  it('takes several scores that arrive together', async () => {
    const responses = await Promise.all(
      [500, 1200, 700].map(score => POST(postRequest(submission({ score, nonce: `run-${score}` }))))
    );
    expect(responses.map(r => r.status)).toEqual([200, 200, 200]);
    expect(stored('snake').top.map(e => e.s)).toEqual([1200, 900, 700, 500]);
  });

  it('takes scores that arrive together when the store is slow to answer', async () => {
    // Longer than the retries last, and the first answer the slowest of all.
    blob.state.lag = [600, 100];
    const responses = await Promise.all(
      [500, 1200, 700].map(score => POST(postRequest(submission({ score, nonce: `run-${score}` }))))
    );
    expect(responses.map(r => r.status)).toEqual([200, 200, 200]);
    expect(stored('snake').top.map(e => e.s)).toEqual([1200, 900, 700, 500]);
  });

  it('gives each score its full turn, however long the ones before it took', async () => {
    // Each answers inside the two seconds a turn may last, but not both.
    blob.state.lag = [1800, 1800];
    const responses = await Promise.all(
      [500, 1200, 700].map(score => POST(postRequest(submission({ score, nonce: `run-${score}` }))))
    );
    expect(responses.map(r => r.status)).toEqual([200, 200, 200]);
  });

  // The first answer comes after the second write has begun: in one case after
  // its answer too, in the other before it.
  it.each([[[3000]], [[3000, 1500]]])('remembers the newer board when answers come late: %j', async lag => {
    blob.state.lag = [...lag];
    const late = POST(postRequest(submission({ score: 500, nonce: 'late' })));
    const overtakes = POST(postRequest(submission({ score: 700, nonce: 'overtakes' })));
    // The CDN lets go of its copy while the second is waiting its turn.
    setTimeout(() => blob.edge?.clear(), 1000);
    expect([(await late).status, (await overtakes).status]).toEqual([200, 200]);

    const next = await POST(postRequest(submission({ score: 1200, nonce: 'next' })));
    expect(next.status).toBe(200);
    expect(stored('snake').top.map(e => e.n)).toEqual(['next', 'old', 'overtakes', 'late']);
  });

  it('remembers the newer board when a slow read let the next score go first', async () => {
    blob.state.readLag = 3000;
    const slow = POST(postRequest(submission({ score: 500, nonce: 'slow' })));
    const overtakes = POST(postRequest(submission({ score: 700, nonce: 'overtakes' })));
    // The slow read is answered with the board the second has written.
    setTimeout(() => blob.edge?.clear(), 2800);
    expect([(await slow).status, (await overtakes).status]).toEqual([200, 200]);

    const next = await POST(postRequest(submission({ score: 1200, nonce: 'next' })));
    expect(next.status).toBe(200);
    expect(stored('snake').top.map(e => e.n)).toEqual(['next', 'old', 'overtakes', 'slow']);
  });

  it('does not let a write that hangs hold up the next score for good', async () => {
    blob.state.lag = ['never'];
    void POST(postRequest(submission({ score: 500, nonce: 'hangs' })));
    const response = await POST(postRequest(submission({ score: 700, nonce: 'waits' })));
    expect(response.status).toBe(200);
    expect(stored('snake').top.map(e => e.n)).toEqual(['old', 'waits']);
  });

  it('still counts the limits against what it has written itself', async () => {
    const statuses: number[] = [];
    for (let index = 0; index <= ADDRESS_LIMIT; index++) {
      statuses.push((await POST(postRequest(submission({ nonce: `run-${index}` })))).status);
    }
    expect(statuses.filter(status => status === 200)).toHaveLength(ADDRESS_LIMIT);
    expect(statuses.at(-1)).toBe(429);
  });

  it('drops a remembered board that somebody else has since replaced', async () => {
    await POST(postRequest(submission({ score: 500, nonce: 'mine' })));
    blob.edge = null;
    seedBoard('snake', [entry('BBB', 800, NOW_SECONDS - 5, 'elsewhere')], 'etag-elsewhere');

    const response = await POST(postRequest(submission({ score: 700, nonce: 'next' })));

    expect(response.status).toBe(200);
    expect(stored('snake').top.map(e => e.n)).toEqual(['elsewhere', 'next']);
  });

  it('forgets a board after two minutes, when the CDN has caught up', async () => {
    await POST(postRequest(submission({ nonce: 'mine' })));
    vi.mocked(get).mockClear();
    vi.mocked(Date.now).mockReturnValue((NOW_SECONDS + 121) * 1000);

    expect((await POST(postRequest(submission({ nonce: 'later' })))).status).toBe(200);
    // The cached pre-check, then a merge read off the store and not from memory.
    expect(vi.mocked(get)).toHaveBeenCalledTimes(2);
  });
});

describe('POST rate limits', () => {
  it('rejects one write past the per-address hourly allowance', async () => {
    seedTraffic('snake', ADDRESS_LIMIT, sameAddress, index => NOW_SECONDS - 60 * index);
    const response = await POST(postRequest(submission({ nonce: 'past-the-cap' })));
    expect(response.status).toBe(429);
    expect(vi.mocked(put)).not.toHaveBeenCalled();
  });

  it('lets the same address back in once its writes age out of the hour', async () => {
    seedTraffic('snake', ADDRESS_LIMIT, sameAddress, index => NOW_SECONDS - AN_HOUR - index);
    const response = await POST(postRequest(submission({ nonce: 'later' })));
    expect(response.status).toBe(200);
  });

  it('does not count another address against the limit', async () => {
    seedTraffic('snake', ADDRESS_LIMIT, () => 'somebodyelse00', index => NOW_SECONDS - index);
    const response = await POST(postRequest(submission({ nonce: 'mine' })));
    expect(response.status).toBe(200);
  });

  it('freezes a board once the daily cap is reached', async () => {
    seedTraffic('snake', GAME_LIMIT, manyAddresses, index => NOW_SECONDS - 60 * index);
    const response = await POST(postRequest(submission({ nonce: 'past-the-cap' })));
    expect(response.status).toBe(429);
    expect(vi.mocked(put)).not.toHaveBeenCalled();
  });

  it('caps each board separately, so one flood cannot freeze the arcade', async () => {
    seedTraffic('snake', GAME_LIMIT, manyAddresses, index => NOW_SECONDS - 60 * index);
    const response = await POST(postRequest(submission({ game: 'cascade', nonce: 'elsewhere' })));
    expect(response.status).toBe(200);
  });

  /*
   * The limits used to be checked only inside the write loop, after a read
   * past the CDN, so a caller already over the cap still cost an origin read
   * on every request and nothing bounded that. A limited caller must now be
   * turned away on the cached read alone.
   */
  const freshReads = () =>
    vi.mocked(get).mock.calls.filter(call => (call[1] as { useCache?: boolean }).useCache === false);

  it('turns a limited address away without reading past the cache', async () => {
    seedTraffic('snake', ADDRESS_LIMIT, sameAddress, index => NOW_SECONDS - 60 * index);
    const response = await POST(postRequest(submission({ nonce: 'past-the-cap' })));
    expect(response.status).toBe(429);
    expect(freshReads()).toHaveLength(0);
  });

  it('turns everyone away from a full board without reading past the cache', async () => {
    seedTraffic('snake', GAME_LIMIT, manyAddresses, index => NOW_SECONDS - 60 * index);
    const response = await POST(postRequest(submission({ nonce: 'past-the-cap' })));
    expect(response.status).toBe(429);
    expect(freshReads()).toHaveLength(0);
  });

  it('still answers a resent submission on a full board with its own result', async () => {
    seedTraffic('snake', GAME_LIMIT, manyAddresses, index => NOW_SECONDS - 60 * index);
    const response = await POST(postRequest(submission({ nonce: 'seeded-0' })));
    expect(response.status).toBe(200);
    expect(vi.mocked(put)).not.toHaveBeenCalled();
  });

  // Nonces are world-readable, so a replay must not be a way round the caps:
  // it is answered from the cache, however often and at whatever traffic.
  it('never reads past the cache for a replayed nonce, at the cap or under it', async () => {
    seedTraffic('snake', GAME_LIMIT, manyAddresses, index => NOW_SECONDS - 60 * index);
    seedBoard('cascade', [entry('AAA', 900, NOW_SECONDS - 10, 'known')]);
    for (let i = 0; i < 5; i++) {
      await POST(postRequest(submission({ nonce: 'seeded-0' })));
      const quiet = await POST(postRequest(submission({ game: 'cascade', nonce: 'known' })));
      expect(await quiet.json()).toMatchObject({ rank: 1, table: [{ i: 'AAA', s: 900 }] });
    }
    expect(freshReads()).toHaveLength(0);
    expect(vi.mocked(put)).not.toHaveBeenCalled();
  });

  it('still enforces the limit when the cached read fails', async () => {
    seedTraffic('snake', ADDRESS_LIMIT, sameAddress, index => NOW_SECONDS - 60 * index);
    vi.mocked(get).mockRejectedValueOnce(new Error('cdn down'));
    const response = await POST(postRequest(submission({ nonce: 'past-the-cap' })));
    expect(response.status).toBe(429);
    expect(vi.mocked(put)).not.toHaveBeenCalled();
  });

  it('lets a board thaw once its writes age past a day', async () => {
    seedTraffic('snake', GAME_LIMIT, manyAddresses, index => NOW_SECONDS - A_DAY - index);
    const response = await POST(postRequest(submission({ nonce: 'tomorrow' })));
    expect(response.status).toBe(200);
  });
});

describe('mergeTop', () => {
  /**
   * The board is maintained incrementally now: each accepted submission is
   * merged into a persisted top ten, rather than the whole table being
   * re-derived from a rolling history that the oldest entries fall out of.
   * Folding runs in arrival order must therefore give exactly what one sort of
   * the same runs would, ties included — the arcade rule keeps the OLDER entry
   * higher, so equal scores break on ascending timestamp.
   */
  const run = (i: string, s: number, t: number): BoardEntry => ({ i, s, t, n: `n-${i}` });
  const fold = (runs: BoardEntry[]): BoardEntry[] =>
    runs.reduce<BoardEntry[]>((top, entry) => mergeTop(top, entry), []);

  it('orders by score and keeps the earlier submission above a tie', () => {
    const runs = [
      run('AAA', 100, 1),
      run('BBB', 300, 2),
      run('CCC', 300, 3), // ties BBB, arrived later
      run('DDD', 250, 4),
      run('EEE', 300, 5), // ties BBB/CCC too
      run('FFF', 50, 6),
      run('GGG', 400, 7),
      run('HHH', 250, 8) // ties DDD, arrived later
    ];
    expect(fold(runs).map(e => e.i)).toEqual([
      'GGG',
      'BBB',
      'CCC',
      'EEE',
      'DDD',
      'HHH',
      'AAA',
      'FFF'
    ]);
  });

  /**
   * Server timestamps have one-second resolution, so two submissions
   * contending for the same board routinely share a `t`. That is precisely
   * when the arcade rule matters and the sort has no timestamp left to
   * separate them, so it falls back to arrival order: the incoming entry is
   * appended before a stable sort, which leaves the one already on the board
   * above it.
   */
  it('keeps the earlier of two same-second, same-score entries higher', () => {
    const sameSecond = [run('ERL', 5000, 1785000000), run('LTE', 5000, 1785000000)];
    expect(fold(sameSecond).map(e => e.i)).toEqual(['ERL', 'LTE']);
  });

  it('caps the board at ten, dropping the weakest entry', () => {
    const full = fold(Array.from({ length: 10 }, (_, i) => run(`E${i}`, (10 - i) * 100, i + 1)));
    const merged = mergeTop(full, run('NEW', 950, 11));
    expect(merged).toHaveLength(10);
    expect(merged.map(e => e.i)[1]).toBe('NEW');
    expect(merged.some(e => e.s === 100)).toBe(false);
  });

  it('leaves the board it merges into untouched', () => {
    const board = [run('AAA', 300, 1)];
    const snapshot = board.map(e => ({ ...e }));
    mergeTop(board, run('BBB', 400, 2));
    expect(board).toEqual(snapshot);
  });

  /**
   * Rows written before the top ten was persisted carry no timestamp, and
   * `normalizeBoard` defaults them to 0. They are genuinely the oldest scores
   * the board holds, so ranking them as such is the right outcome rather than
   * a quirk to work around.
   */
  it('ranks a pre-upgrade row with no timestamp above a later tie', () => {
    const legacy: BoardEntry = { i: 'OLD', s: 500, t: 0, n: '' };
    expect(mergeTop([legacy], run('NEW', 500, 1785000000)).map(e => e.i)).toEqual(['OLD', 'NEW']);
  });

  it('publishes only the initials and score, never the timestamp or nonce', () => {
    expect(publish([run('IMR', 420, 99)])).toEqual([{ i: 'IMR', s: 420 }]);
  });
});

/*
 * `qualifies` on the client measures a finished run against this board to
 * decide whether to interrupt the player for initials, using its own
 * `MAX_ENTRIES`. Before the per-device table was retired the two described
 * different boards and could drift freely; they describe the same one now, and
 * raising only `MAX_TOP` would silently stop the panel prompting for runs that
 * chart. Importing across the seam would pull server code into the browser
 * bundle, so the constants stay separate and this holds them together.
 */
describe('client and server board sizes', () => {
  it('keeps MAX_TOP and the client MAX_ENTRIES in step', () => {
    expect(MAX_TOP).toBe(MAX_ENTRIES);
  });

  /*
   * Same seam, same reason. The client checks the ceiling before it POSTs so
   * an out-of-range run is told it is off the scale rather than being handed
   * this endpoint's 400 as "not saved, try again later" (issue #271). Lowering
   * only one of the two would put a whole band of scores back on the wrong
   * message.
   */
  it('keeps MAX_SCORE in step with the client copy', () => {
    expect(MAX_SCORE).toBe(CLIENT_MAX_SCORE);
  });
});
