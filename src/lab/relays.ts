/**
 * TRIAL ONLY (#540). Channel B: public Nostr relays used as a letter box.
 * Each side keeps one replaceable event (kind 30078, NIP-78) on every relay,
 * holding its latest state sealed with the room's key, and follows the other
 * side's. A phone that was asleep collects the newest one when it wakes.
 *
 * Both sides' signing keys come from the link, so each knows whose events to
 * trust and nobody needs an account.
 */
import { getPublicKey, schnorr } from '@noble/secp256k1';
import { hex, other, sha256, type Room, type Side } from './room';
import type { Channel } from './direct';

export const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://nostr.mom', 'wss://offchain.pub'];
const KIND = 30078;
const KEEP_SECONDS = 24 * 3600;
const RETRY_MS = 5000;

export type RelayState = 'connecting' | 'open' | 'accepted' | 'delivered' | 'refused' | 'closed';
export interface RelayEvents {
  relay(url: string, state: RelayState): void;
  message(value: unknown, url: string): void;
  log(text: string): void;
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

export async function startRelays(room: Room, side: Side, events: RelayEvents, relays: readonly string[] = RELAYS): Promise<Channel> {
  const secret = await room.secret(`sign-${side}`);
  const own = hex(getPublicKey(secret, true).slice(1));
  const theirs = hex(getPublicKey(await room.secret(`sign-${other(side)}`), true).slice(1));
  const sockets = new Map<string, WebSocket>();
  let latest: NostrEvent | null = null;
  let lastStamp = 0;
  let newest = 0;

  async function trusted(e: NostrEvent): Promise<boolean> {
    if (e?.pubkey !== theirs || e.kind !== KIND || typeof e.content !== 'string' || typeof e.sig !== 'string') return false;
    const id = await eventId(e);
    return hex(id) === e.id && schnorr.verifyAsync(bytes(e.sig), id, bytes(e.pubkey));
  }

  function connect(url: string): void {
    // A phone coming back from sleep and a retry can both ask at once.
    const old = sockets.get(url);
    if (old && old.readyState <= WebSocket.OPEN) return;
    events.relay(url, 'connecting');
    const ws = new WebSocket(url);
    sockets.set(url, ws);
    ws.onopen = () => {
      events.relay(url, 'open');
      ws.send(JSON.stringify(['REQ', 'trial', { kinds: [KIND], authors: [theirs], '#d': [room.name] }]));
      if (latest) ws.send(JSON.stringify(['EVENT', latest]));
    };
    ws.onmessage = async e => {
      let msg: unknown[];
      try {
        msg = JSON.parse(String(e.data));
      } catch {
        return;
      }
      if (!Array.isArray(msg)) return;
      const host = new URL(url).host;
      if (msg[0] === 'OK' && msg[1] === latest?.id) {
        events.relay(url, msg[2] ? 'accepted' : 'refused');
        if (!msg[2]) events.log(`${host} refused: ${String(msg[3]).slice(0, 120)}`);
      } else if (msg[0] === 'CLOSED' || msg[0] === 'NOTICE' || msg[0] === 'AUTH') {
        events.log(`${host} ${msg[0]}: ${String(msg[msg.length - 1]).slice(0, 120)}`);
      } else if (msg[0] === 'EVENT') {
        const event = msg[2] as NostrEvent;
        if (!(await trusted(event))) return;
        events.relay(url, 'delivered');
        // The slower relays bring the same event again, and a laggard an older one.
        if (event.created_at <= newest) return;
        newest = event.created_at;
        events.message(await room.open(event.content), host);
      }
    };
    ws.onclose = () => {
      if (sockets.get(url) !== ws) return;
      events.relay(url, 'closed');
      setTimeout(() => {
        if (!document.hidden) connect(url);
      }, RETRY_MS);
    };
  }

  for (const url of relays) connect(url);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    // A socket that slept can still call itself open. Start each one afresh.
    for (const url of relays) {
      const ws = sockets.get(url);
      sockets.delete(url);
      ws?.close();
      connect(url);
    }
  });

  let queue = Promise.resolve();
  return {
    send(value) {
      queue = queue.then(async () => {
        // Relays keep the event with the later second, so two in one second need two stamps.
        lastStamp = Math.max(lastStamp + 1, Math.floor(Date.now() / 1000));
        const tags = [['d', room.name], ['expiration', String(lastStamp + KEEP_SECONDS)]];
        const draft = { pubkey: own, created_at: lastStamp, kind: KIND, tags, content: await room.seal(value) };
        const id = await eventId(draft);
        latest = { ...draft, id: hex(id), sig: hex(await schnorr.signAsync(id, secret)) };
        for (const ws of sockets.values()) if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(['EVENT', latest]));
      });
    }
  };
}
