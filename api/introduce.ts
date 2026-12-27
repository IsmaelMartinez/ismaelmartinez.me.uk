/**
 * TRIAL ONLY (#540). Introduces two phones: each leaves one sealed note under
 * a room name only they know and collects the other's. It holds notes for ten
 * minutes in Vercel's Runtime Cache, never in the Blob store the score boards
 * live in, and it answers 404 on production.
 */
import { getCache } from '@vercel/functions';

const TTL_SECONDS = 600;
/** An offer with every candidate, encrypted and in base64, is about 3 KB. */
const MAX_NOTE = 12_000;
const ROOM = /^[0-9a-f]{32}$/;
const SIDES = ['host', 'guest'];
const NO_STORE = { 'Cache-Control': 'no-store' };

const reply = (body: unknown, status = 200): Response => Response.json(body, { status, headers: NO_STORE });
const closed = (): boolean => process.env.VERCEL_ENV === 'production';
const slot = (room: string, side: string): string => `introduce-${room}-${side}`;

export async function GET(request: Request): Promise<Response> {
  if (closed()) return reply({ error: 'not found' }, 404);
  const query = new URL(request.url).searchParams;
  const room = query.get('room') ?? '';
  const side = query.get('side') ?? '';
  if (!ROOM.test(room) || !SIDES.includes(side)) return reply({ error: 'bad room' }, 400);
  const note = await getCache().get(slot(room, side));
  // The region goes back so the trial can see whether two phones
  // that miss each other were answered from different places.
  return reply({ note: typeof note === 'string' ? note : null, region: process.env.VERCEL_REGION ?? 'local' });
}

export async function POST(request: Request): Promise<Response> {
  if (closed()) return reply({ error: 'not found' }, 404);
  const text = await request.text();
  if (text.length > MAX_NOTE + 200) return reply({ error: 'too long' }, 413);
  let body: { room?: unknown; side?: unknown; note?: unknown };
  try {
    body = (JSON.parse(text) ?? {}) as typeof body;
  } catch {
    return reply({ error: 'bad json' }, 400);
  }
  const { room, side, note } = body;
  if (typeof room !== 'string' || !ROOM.test(room) || typeof side !== 'string' || !SIDES.includes(side)) {
    return reply({ error: 'bad room' }, 400);
  }
  if (typeof note !== 'string' || !note || note.length > MAX_NOTE) return reply({ error: 'bad note' }, 400);
  await getCache().set(slot(room, side), note, { ttl: TTL_SECONDS });
  return reply({ ok: true, region: process.env.VERCEL_REGION ?? 'local' });
}
