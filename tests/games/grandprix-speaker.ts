/** Enough of a browser's audio to see what plays, and through what. */
export interface Param { value: number; setTargetAtTime(v: number): void; setValueAtTime(v: number): void; linearRampToValueAtTime(v: number): void; exponentialRampToValueAtTime(v: number): void; cancelScheduledValues(): void }
export interface Node { kind: string; to: Set<unknown>; connect<T>(to: T): T; disconnect(): void; [k: string]: unknown }
export interface Played { at: number; until: number; gain: Param; pan: Param; desk: Node; cut: boolean; length: number }
export function browser() {
  const param = (value = 0): Param => ({ value, setTargetAtTime(v) { this.value = v; }, setValueAtTime(v) { this.value = v; }, linearRampToValueAtTime(v) { this.value = v; }, exponentialRampToValueAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
  const nodes: Node[] = [];
  const made: Played[] = [];
  const count = { buffers: 0 };
  const node = (kind: string): Node => {
    const n: Node = {
      kind, to: new Set(), connect(to) { n.to.add(to); return to; }, disconnect() { n.to.clear(); },
      ...Object.fromEntries(['frequency', 'Q', 'pan', 'threshold', 'ratio', 'attack', 'release', 'detune'].map(k => [k, param()])), gain: param(1), playbackRate: param(1), start() {}, stop() {}
    };
    nodes.push(n);
    return n;
  };
  const next = (n: Node): Node => [...n.to][0] as Node;
  const ctx = {
    currentTime: 0, sampleRate: 8000, createBiquadFilter: () => node('filter'), createStereoPanner: () => node('pan'), createGain: () => node('gain'),
    createOscillator: () => node('tone'), createDynamicsCompressor: () => node('squash'), createWaveShaper: () => node('bend'),
    createBuffer: (_: number, length: number, rate: number) => { count.buffers++; return { length, rate, copyToChannel() {}, getChannelData: () => new Float32Array(length) }; },
    decodeAudioData: () => Promise.reject(new Error('no recordings here')),
    createBufferSource: () => {
      const src = node('source');
      let me: Played;
      src.start = (at = 0) => {
        const b = src.buffer as { length: number; rate: number };
        const [gain, pan] = [next(src), next(next(src))];
        // The crew's are the only ones made with so many samples a second.
        if (b.rate === 24000) made.push(me = { at, until: at + b.length / 24000 / (src.playbackRate as Param).value, gain: gain.gain as Param, pan: pan.pan as Param, desk: next(pan), cut: false, length: b.length });
      };
      src.stop = () => { if (me) me.cut = true; };
      return src;
    }
  };
  return { made, nodes, count, ctx, node };
}
