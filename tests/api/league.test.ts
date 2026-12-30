import { beforeEach, describe, expect, it, vi } from 'vitest';
import { schnorr, getPublicKey } from '@noble/secp256k1';
import { createHash } from 'node:crypto';
import * as store from '@vercel/blob';
import { GET, LEAGUE_LIMIT, MAX_ROWS, PAIR_LIMIT, POST, enter, line, publish, remembered, seasonOf, type Season } from '../../api/league';
import { resultLine, type Result } from '../../src/games/football/duel/result';

/** The store, as much of it as the league uses. `rival` runs once, between a read and the write built on it. */
const blob = vi.hoisted(() => {
  class PreconditionFailed extends Error {}
  return { store: new Map<string, { json: string; etag: string }>(), rival: null as null | (() => void), lag: 0, cdn: null as null | Map<string, { json: string; etag: string }>, writes: 0, PreconditionFailed };
});
vi.mock('@vercel/blob', () => ({
  get: vi.fn(async (path: string, options?: { useCache?: boolean }) => {
    let found = blob.store.get(path);
    // The CDN in front of a public store gives out the copy it first took, whatever `useCache` says.
    if (blob.cdn && found) found = blob.cdn.get(path) ?? (blob.cdn.set(path, found), found);
    const { rival } = blob;
    if (rival && options?.useCache === false) {
      blob.rival = null;
      rival();
    }
    return found ? { statusCode: 200, stream: new Response(found.json).body, blob: { etag: found.etag } } : null;
  }),
  put: vi.fn(async (path: string, json: string, { ifMatch, allowOverwrite }: { ifMatch?: string; allowOverwrite?: boolean }) => {
    if (!allowOverwrite && blob.store.has(path)) throw new Error('This blob already exists');
    if (ifMatch !== undefined && blob.store.get(path)?.etag !== ifMatch) throw new blob.PreconditionFailed();
    const etag = `e${++blob.writes}`;
    blob.store.set(path, { json, etag });
    // Written, and the caller has yet to hear of it.
    if (blob.lag) await new Promise(done => setTimeout(done, blob.lag));
    return { etag };
  }),
  BlobPreconditionFailedError: blob.PreconditionFailed
}));

const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');
const player = (n: number, name: string) => {
  const secret = new Uint8Array(32).fill(n);
  return { secret, who: { pub: hex(getPublicKey(secret, true).slice(1)), name } };
};
const [ism, ana, bob] = [player(1, 'ISM'), player(2, 'ANA'), player(3, 'BOB')];
type P = typeof ism;
const now = () => Math.floor(Date.now() / 1000);
let games = 0;
const played = (host: P, guest: P, score: [number, number], over: Partial<Result> = {}): Result => ({
  id: `${(++games).toString(16).padStart(32, '0')}.0`, kind: 'match', at: now(), host: host.who, guest: guest.who, score, ...over
});
const signBy = async (r: Result, p: P) => hex(await schnorr.signAsync(new Uint8Array(createHash('sha256').update(resultLine(r)).digest()), p.secret));
const post = (body: unknown, address = '1.1.1.1') =>
  POST(new Request('https://x/api/league', { method: 'POST', headers: { 'x-real-ip': address, 'x-forwarded-for': address }, body: typeof body === 'string' ? body : JSON.stringify(body) }));
const send = async (r: Result, host: P, guest: P, address?: string) => post({ result: r, sigs: [await signBy(r, host), await signBy(r, guest)] }, address);
const path = () => `league/football-${seasonOf(now())}.json`;
const empty: Season = { players: {}, taken: [] };

let before = 0;
beforeEach(() => {
  blob.cdn = null;
  blob.lag = 0;
  before = blob.writes;
  blob.store.clear();
  blob.rival = null;
  remembered.clear();
  blob.store.set(path(), { json: JSON.stringify(empty), etag: 'e0' });
});

describe('the league', () => {
  it('signs the same line on the phone and on the server', () => {
    const r = played(ism, ana, [2, 1]);
    expect(line(r)).toBe(resultLine(r));
  });

  it('takes a result both have signed, once', async () => {
    const r = played(ism, ana, [3, 1]);
    for (let i = 0; i < 2; i++) {
      const res = await send(r, ism, ana);
      expect(res.status).toBe(200);
      const { counted, table } = await res.json();
      expect(counted).toBe(true);
      expect(table.rows).toEqual([
        { id: ism.who.pub.slice(0, 16), name: 'ISM', played: 1, won: 1, drawn: 0, lost: 0, goals: [3, 1], points: 2 },
        { id: ana.who.pub.slice(0, 16), name: 'ANA', played: 1, won: 0, drawn: 0, lost: 1, goals: [1, 3], points: 0 }
      ]);
    }
    const read = await GET(new Request('https://x/api/league'));
    expect((await read.json()).rows).toHaveLength(2);
  });

  it('starts a season that nobody has played in', async () => {
    blob.store.clear();
    expect((await (await GET(new Request('https://x/api/league'))).json()).rows).toEqual([]);
    expect((await send(played(ism, ana, [1, 1]), ism, ana)).status).toBe(200);
    expect(JSON.parse(blob.store.get(path())!.json).taken).toHaveLength(1);
  });

  it('never makes a season over one that has just been made', async () => {
    blob.store.clear();
    const theirs = JSON.stringify(enter(empty, played(ana, bob, [2, 0]), now(), 'x'));
    // Another instance's file lands after this one's last look.
    const put = vi.mocked(store.put);
    const really = put.getMockImplementation()!;
    put.mockImplementationOnce(async (...args) => {
      blob.store.set(path(), { json: theirs, etag: 'theirs' });
      return really(...args);
    });
    const r = played(ism, ana, [1, 0]);
    expect((await send(r, ism, ana)).status).toBe(503);
    expect(blob.store.get(path())!.json).toBe(theirs);
    // Which the phone asks about again.
    expect((await send(r, ism, ana)).status).toBe(200);
    expect(JSON.parse(blob.store.get(path())!.json).taken).toHaveLength(2);
  });

  it('refuses what one of them has not signed, or signed otherwise', async () => {
    const r = played(ism, ana, [3, 1]);
    const [a, b] = [await signBy(r, ism), await signBy(r, ana)];
    expect((await post({ result: r, sigs: [a, await signBy(r, bob)] })).status).toBe(403);
    expect((await post({ result: r, sigs: [b, a] })).status).toBe(403);
    expect((await post({ result: { ...r, score: [9, 1] }, sigs: [a, b] })).status).toBe(403);
    expect((await post({ result: r, sigs: [a] })).status).toBe(403);
    expect(blob.store.get(path())!.etag).toBe('e0');
  });

  it.each<[string, Partial<Result>]>([
    ['from last week', { at: now() - 7 * 86400 }],
    ['from tomorrow', { at: now() + 86400 }],
    ['against himself', { guest: ism.who }],
    ['with half a goal', { score: [0.5, 1] }],
    ['with a hundred goals', { score: [100, 1] }],
    ['with a drawn shootout', { kind: 'pens', score: [3, 3] }],
    ['under a name that is not one', { guest: { ...ana.who, name: '<b>' } }],
    ['with no room to its name', { id: 'x' }]
  ])('refuses a result %s', async (_, over) => {
    expect((await send(played(ism, ana, [1, 0], over), ism, ana)).status).toBe(400);
  });

  it('refuses what is not a result at all', async () => {
    expect((await post('{')).status).toBe(400);
    expect((await post('null')).status).toBe(400);
    expect((await post('x'.repeat(5000))).status).toBe(413);
  });

  it('counts only so many a day between the same two, whichever of them invites', async () => {
    for (let i = 0; i < PAIR_LIMIT; i++) expect((await (await send(played(ism, ana, [1, 0]), ism, ana)).json()).counted).toBe(true);
    const res = await send(played(ana, ism, [0, 9]), ana, ism);
    const { counted, table } = await res.json();
    expect(counted).toBe(false);
    expect(table.rows[0].goals).toEqual([PAIR_LIMIT, 0]);
    expect((await (await send(played(ism, bob, [1, 0]), ism, bob)).json()).counted).toBe(true);
  });

  it('counts a result though a stranger has sent another under its name', async () => {
    const real = played(ism, ana, [1, 0]);
    const eve = [player(8, 'EVE'), player(9, 'EVA')];
    await send({ ...real, host: eve[0].who, guest: eve[1].who }, eve[0], eve[1], '6.6.6.6');
    const { table } = await (await send(real, ism, ana)).json();
    expect(table.rows.map((x: { name: string }) => x.name)).toContain('ISM');
  });

  it('counts a result with a name it will not print, without printing it', async () => {
    const rude = player(5, 'TIT');
    const { counted, table } = await (await send(played(rude, ana, [2, 0]), rude, ana)).json();
    expect(counted).toBe(true);
    expect(table.rows.map((x: { name: string }) => x.name)).toEqual(['AAA', 'ANA']);
  });

  it('answers both phones when they send the same result together', async () => {
    blob.cdn = new Map();
    blob.lag = 800;
    const r = played(ism, ana, [1, 0]);
    const all = await Promise.all([send(r, ism, ana, '1.1.1.1'), send(r, ism, ana, '2.2.2.2')]);
    expect(all.map(x => x.status)).toEqual([200, 200]);
    expect(blob.writes - before).toBe(1);
  });

  it('takes only so many a day from everybody', async () => {
    const taken = Array.from({ length: LEAGUE_LIMIT }, (_, i) => ({ id: `${i}`, t: now(), h: `h${i}`, p: `p${i}` }));
    blob.store.set(path(), { json: JSON.stringify({ players: {}, taken }), etag: 'full' });
    expect((await send(played(ism, ana, [1, 0]), ism, ana)).status).toBe(429);
  });

  it('keeps a result that lands while another is being written', async () => {
    blob.rival = () => {
      const season = enter(empty, played(bob, ana, [2, 0]), now(), 'other');
      blob.store.set(path(), { json: JSON.stringify(season), etag: 'rival' });
    };
    const { table } = await (await send(played(ism, ana, [1, 0]), ism, ana)).json();
    expect(table.rows.map((r: { name: string }) => r.name)).toEqual(['BOB', 'ISM', 'ANA']);
    expect(table.rows[2].played).toBe(2);
  });

  it('remembers the newest season though the answer to an older write comes last', async () => {
    const [first, second] = [played(ism, ana, [1, 0]), played(ism, bob, [2, 0])];
    // Longer than the next in line waits for it.
    blob.lag = 3500;
    const slow = send(first, ism, ana);
    await vi.waitFor(() => expect(blob.writes).toBe(before + 1));
    blob.lag = 0;
    expect((await send(second, ism, bob)).status).toBe(200);
    const { etag } = blob.store.get(path())!;
    expect(remembered.get(seasonOf(now()))!.etag).toBe(etag);
    expect((await slow).status).toBe(200);
    expect(remembered.get(seasonOf(now()))!.etag).toBe(etag);
  }, 10_000);

  it('ranks by points, then goal difference, then goals, and shows only the best', () => {
    let season = empty;
    season = enter(season, played(ism, ana, [1, 0]), 10, 'h');
    season = enter(season, played(bob, ana, [4, 3]), 20, 'h');
    expect(publish('x', season).rows.map(r => r.name)).toEqual(['BOB', 'ISM', 'ANA']);
    season = enter(season, played(ism, bob, [2, 2]), 30, 'h');
    expect(publish('x', season).rows[0]).toMatchObject({ name: 'BOB', points: 3, drawn: 1 });
    for (let i = 10; i < 50; i++) season = enter(season, played(player(i, 'X'), player(i + 100, 'Y'), [1, 0]), 40, 'h');
    expect(publish('x', season).rows).toHaveLength(MAX_ROWS);
  });
});
