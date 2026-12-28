/**
 * Public Nostr relays used as a letter box (#540). Each side keeps one
 * replaceable event (kind 30078, NIP-78) on every relay, holding its latest
 * note sealed with the room's key, and follows the other side's. A phone that
 * was asleep collects the newest one when it wakes, and any one relay is
 * enough, so several can be down at once.
 *
 * Both sides' signing keys come from the link, so each knows whose events to
 * trust and nobody needs an account. The hosts have to be listed under
 * connect-src in Layout.astro and vercel.json.
 */
import { getPublicKey, schnorr } from '@noble/secp256k1';
import { hex, other, sha256, type Room, type Side } from './room';

export const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://nostr.mom', 'wss://offchain.pub'];
const KIND = 30078;
export const KEEP_SECONDS = 24 * 3600;
const RETRY_MS = 3000;
const MOST_RETRY_MS = 60_000;
/** How long a relay that turned a note down is left before it is offered again. */
const REFUSED_MS = 15_000;

export interface RelayEvents {
  /** A relay opened or closed, or answered a note. */
  changed(): void;
  message(value: unknown): void;
  /** The second a note is about to go out under. */
  stamped(second: number): void;
}
export interface Relays {
  send(value: unknown): void;
  /** How many are open. */
  open(): number;
  /** Whether no relay is of any use: each has failed since it last worked, or is open and turns notes down. */
  down(): boolean;
  /** Lets the last note out and then hangs up for good. */
  close(): void;
}

interface NostrEvent {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}

const eventId = (e: Omit<NostrEvent, 'id' | 'sig'>) => sha256(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content]));
const bytes = (text: string) => Uint8Array.from(text.match(/../g) ?? [], pair => parseInt(pair, 16));

export async function startRelays(room: Room, side: Side, events: RelayEvents, since = 0, relays: readonly string[] = RELAYS): Promise<Relays> {
  const secret = await room.secret(`sign-${side}`);
  const own = hex(getPublicKey(secret, true).slice(1));
  const theirs = hex(getPublicKey(await room.secret(`sign-${other(side)}`), true).slice(1));
  const sockets = new Map<string, WebSocket>();
  const failures = new Map<string, number>();
  /** Open relays that turned the latest note down. */
  const refusing = new Set<string>();
  let latest: NostrEvent | null = null;
  let lastStamp = since;
  let newest = 0;
  let closed = false;

  async function trusted(e: NostrEvent): Promise<boolean> {
    if (e?.pubkey !== theirs || e.kind !== KIND || typeof e.content !== 'string' || typeof e.sig !== 'string') return false;
    const id = await eventId(e);
    return hex(id) === e.id && schnorr.verifyAsync(bytes(e.sig), id, bytes(e.pubkey));
  }

  function connect(url: string): void {
    // A phone coming back from sleep and a retry can both ask at once.
    const old = sockets.get(url);
    if (closed || (old && old.readyState <= WebSocket.OPEN)) return;
    const ws = new WebSocket(url);
    sockets.set(url, ws);
    const offer = () => {
      if (latest && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(['EVENT', latest]));
    };
    ws.onopen = () => {
      ws.send(JSON.stringify(['REQ', 'duel', { kinds: [KIND], authors: [theirs], '#d': [room.name] }]));
      offer();
      events.changed();
    };
    ws.onmessage = async e => {
      let msg: unknown[];
      try {
        msg = JSON.parse(String(e.data));
      } catch {
        return;
      }
      if (!Array.isArray(msg)) return;
      if (msg[0] === 'OK' && msg[1] === latest?.id) {
        if (msg[2]) {
          failures.set(url, 0);
          refusing.delete(url);
        } else {
          refusing.add(url);
          setTimeout(offer, REFUSED_MS);
        }
        events.changed();
      } else if (msg[0] === 'EVENT') {
        const event = msg[2] as NostrEvent;
        if (!(await trusted(event))) return;
        const value = await room.open(event.content);
        // The slower relays bring the same event again, and a laggard an older one.
        if (closed || event.created_at <= newest) return;
        newest = event.created_at;
        events.message(value);
      }
    };
    ws.onclose = () => {
      if (sockets.get(url) !== ws || closed) return;
      const failed = failures.get(url) ?? 0;
      failures.set(url, failed + 1);
      refusing.delete(url);
      events.changed();
      setTimeout(
        () => {
          if (!document.hidden) connect(url);
        },
        Math.min(MOST_RETRY_MS, RETRY_MS * 2 ** failed)
      );
    };
  }

  for (const url of relays) connect(url);
  const woken = () => {
    if (document.hidden) return;
    // A socket that slept can still call itself open. Start each one afresh.
    for (const url of relays) {
      const ws = sockets.get(url);
      sockets.delete(url);
      failures.set(url, 0);
      ws?.close();
      connect(url);
    }
  };
  document.addEventListener('visibilitychange', woken);
  window.addEventListener('online', woken);

  let queue = Promise.resolve();
  const open = () => [...sockets.values()].filter(ws => ws.readyState === WebSocket.OPEN).length;
  return {
    open,
    down: () => relays.every(url => (sockets.get(url)?.readyState === WebSocket.OPEN ? refusing.has(url) : failures.get(url))),
    send(value) {
      const text = JSON.stringify(value);
      queue = queue.then(async () => {
        // Relays keep the event with the later second, so two in one second need two stamps.
        lastStamp = Math.max(lastStamp + 1, Math.floor(Date.now() / 1000));
        events.stamped(lastStamp);
        const tags = [['d', room.name], ['expiration', String(lastStamp + KEEP_SECONDS)]];
        const draft = { pubkey: own, created_at: lastStamp, kind: KIND, tags, content: await room.seal(JSON.parse(text)) };
        const id = await eventId(draft);
        latest = { ...draft, id: hex(id), sig: hex(await schnorr.signAsync(id, secret)) };
        for (const ws of sockets.values()) if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(['EVENT', latest]));
      });
    },
    close() {
      document.removeEventListener('visibilitychange', woken);
      window.removeEventListener('online', woken);
      closed = true;
      void queue.then(() =>
        setTimeout(() => {
          for (const ws of sockets.values()) ws.close();
        }, 1000)
      );
    }
  };
}
