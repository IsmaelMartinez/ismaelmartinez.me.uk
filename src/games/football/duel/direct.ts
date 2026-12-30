/**
 * A direct connection between two phones, for a match both play at once. The
 * two halves of it travel as notes through the relays. No server helps them
 * through a router (none of ours exists, and somebody else's would be told
 * both addresses), so it opens between phones on one network and is given up
 * on anywhere else, where the relays still carry a shootout.
 */
export interface Direct {
  /** The other phone's half. */
  hear(sdp: string): void;
  send(text: string): void;
  isOpen(): boolean;
  isClosed(): boolean;
  close(): void;
}

/** Longest wait for the addresses to be gathered before going with those there are. */
const GATHER_MS = 2500;
/** A slow link is given nothing new while this much is still on its way out. */
const CLOGGED = 64_000;

export const canConnect = (): boolean => typeof RTCPeerConnection === 'function';

export function openDirect(host: boolean, say: (sdp: string) => void, message: (text: string) => void, changed: () => void): Direct {
  const pc = new RTCPeerConnection();
  // Late is worse than lost: the next frame has everything the last one had.
  const channel = pc.createDataChannel('match', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
  let closed = false;
  let heard = false;
  const shut = () => {
    if (closed) return;
    closed = true;
    pc.close();
    changed();
  };
  channel.onopen = changed;
  channel.onclose = shut;
  channel.onmessage = e => message(String(e.data));
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed') shut();
  };

  async function gathered(): Promise<void> {
    if (pc.iceGatheringState !== 'complete') {
      await new Promise<void>(resolve => {
        const timer = setTimeout(resolve, GATHER_MS);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState !== 'complete') return;
          clearTimeout(timer);
          resolve();
        };
      });
    }
    if (!closed && pc.localDescription) say(pc.localDescription.sdp);
  }

  if (host) void pc.createOffer().then(offer => pc.setLocalDescription(offer)).then(gathered).catch(shut);

  return {
    hear(sdp) {
      if (heard || closed) return;
      heard = true;
      void (async () => {
        await pc.setRemoteDescription({ type: host ? 'answer' : 'offer', sdp });
        if (host) return;
        await pc.setLocalDescription(await pc.createAnswer());
        await gathered();
      })().catch(shut);
    },
    send(text) {
      if (channel.readyState === 'open' && channel.bufferedAmount < CLOGGED) channel.send(text);
    },
    isOpen: () => !closed && channel.readyState === 'open',
    isClosed: () => closed,
    close: shut
  };
}
