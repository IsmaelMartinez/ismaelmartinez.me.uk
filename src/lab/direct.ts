/**
 * TRIAL ONLY (#540). Channel A: the phones talk straight to each other over
 * WebRTC, and `/api/introduce` is only asked to swap their two notes.
 *
 * The host writes an offer and the guest answers it. Every offer carries the
 * time it was made, and an answer names the offer it is for, so a stale one is
 * recognised. Whoever loses the line goes back to looking; the host makes a
 * new offer and the guest answers whatever offer is newest.
 */
import { other, type Room, type Side } from './room';

const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const POLL_MS = 2000;
/** An unanswered offer is replaced after this long, since the way through a router it names goes stale. */
const OFFER_MS = 40_000;
/** How long an answered attempt may take before the host starts again. */
const ATTEMPT_MS = 15_000;
const GATHER_MS = 2500;
const BEAT_MS = 2000;
const SILENT_MS = 7000;

export interface DirectEvents {
  state(text: string, connected: boolean): void;
  message(value: unknown): void;
  log(text: string): void;
}
export interface Channel {
  send(value: unknown): void;
}

interface Note {
  offer: number;
  sdp: string;
}
const isNote = (v: unknown): v is Note =>
  typeof v === 'object' && v !== null && typeof (v as Note).offer === 'number' && typeof (v as Note).sdp === 'string';

function gathered(pc: RTCPeerConnection): Promise<void> {
  return new Promise(resolve => {
    const done = () => {
      if (pc.iceGatheringState === 'complete') resolve();
    };
    pc.addEventListener('icegatheringstatechange', done);
    setTimeout(resolve, GATHER_MS);
    done();
  });
}

export function startDirect(room: Room, side: Side, events: DirectEvents): Channel {
  let pc: RTCPeerConnection | null = null;
  let line: RTCDataChannel | null = null;
  let offer = 0;
  let answeredAt = 0;
  let heardAt = 0;
  let startedAt = Date.now();
  let busy = false;
  let everUp = false;

  const post = async (note: Note) => {
    const res = await fetch('/api/introduce', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ room: room.name, side, note: await room.seal(note) })
    });
    if (!res.ok) throw new Error(`introduce said ${res.status}`);
  };
  const collect = async (): Promise<Note | null> => {
    const res = await fetch(`/api/introduce?room=${room.name}&side=${other(side)}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`introduce said ${res.status}`);
    const { note } = (await res.json()) as { note: string | null };
    const opened = note ? await room.open(note) : null;
    return isNote(opened) ? opened : null;
  };

  const up = () => line?.readyState === 'open' && Date.now() - heardAt < SILENT_MS;

  function drop(why: string): void {
    if (line?.readyState === 'open' || answeredAt) events.log(`direct: lost (${why})`);
    pc?.close();
    pc = null;
    line = null;
    answeredAt = 0;
    startedAt = Date.now();
    events.state(everUp ? 'Lost, reconnecting…' : 'Looking for the other phone…', false);
  }

  function adopt(next: RTCDataChannel, on: RTCPeerConnection): void {
    line = next;
    next.onopen = async () => {
      if (pc !== on) return;
      heardAt = Date.now();
      events.log(`direct: ${everUp ? 'reconnected' : 'connected'} after ${((Date.now() - startedAt) / 1000).toFixed(1)} s, ${await route(on)}`);
      everUp = true;
      events.state('Connected', true);
    };
    next.onmessage = e => {
      heardAt = Date.now();
      if (typeof e.data !== 'string' || e.data === 'beat' || e.data.length > 1000) return;
      try {
        events.message(JSON.parse(e.data));
      } catch {
        // Not one of ours.
      }
    };
  }

  /** The two ends of the path that won: same network, or through both routers. */
  async function route(on: RTCPeerConnection): Promise<string> {
    const stats = [...((await on.getStats()) as unknown as Map<string, Record<string, unknown>>).values()];
    const pair = stats.find(s => s.type === 'candidate-pair' && s.state === 'succeeded' && s.nominated);
    const kind = (id: unknown) => stats.find(s => s.id === id)?.candidateType ?? '?';
    return pair ? `path ${kind(pair.localCandidateId)} to ${kind(pair.remoteCandidateId)}` : 'path unknown';
  }

  async function makeOffer(): Promise<void> {
    pc?.close();
    const mine = (pc = new RTCPeerConnection({ iceServers: ICE }));
    adopt(mine.createDataChannel('trial'), mine);
    await mine.setLocalDescription();
    await gathered(mine);
    offer = Date.now();
    answeredAt = 0;
    await post({ offer, sdp: mine.localDescription!.sdp });
  }

  async function answer(note: Note): Promise<void> {
    pc?.close();
    line = null;
    const mine = (pc = new RTCPeerConnection({ iceServers: ICE }));
    mine.ondatachannel = e => adopt(e.channel, mine);
    offer = note.offer;
    answeredAt = Date.now();
    await mine.setRemoteDescription({ type: 'offer', sdp: note.sdp });
    await mine.setLocalDescription();
    await gathered(mine);
    await post({ offer, sdp: mine.localDescription!.sdp });
  }

  async function look(): Promise<void> {
    if (busy || document.hidden || up()) return;
    busy = true;
    try {
      if (line?.readyState === 'open') drop('went quiet');
      if (side === 'host') {
        if (answeredAt && Date.now() - answeredAt > ATTEMPT_MS) drop('could not get through');
        if (!pc || (!answeredAt && Date.now() - offer > OFFER_MS)) await makeOffer();
        if (!answeredAt) {
          const note = await collect();
          if (note?.offer === offer && pc) {
            answeredAt = Date.now();
            await pc.setRemoteDescription({ type: 'answer', sdp: note.sdp });
          }
        }
      } else {
        const note = await collect();
        if (note && note.offer !== offer) await answer(note);
      }
    } catch (error) {
      events.log(`direct: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      busy = false;
    }
  }

  events.state('Looking for the other phone…', false);
  setInterval(() => void look(), POLL_MS);
  setInterval(() => {
    if (line?.readyState === 'open') line.send('beat');
  }, BEAT_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void look();
  });
  void look();

  return {
    send(value) {
      if (line?.readyState === 'open') line.send(JSON.stringify(value));
    }
  };
}
