/**
 * The three voices a cabinet's `sound.ts` builds its effects from, played into
 * the bus `GameAudio.effectsBus` hands out, so they follow the effects toggle.
 */
import { noiseBuffer, type EffectsBus } from './audio';

/** A pitched thump: an oscillator whose pitch falls from `from` to `to` over `decay`. */
export function thump(bus: EffectsBus, at: number, wave: OscillatorType, from: number, to: number, decay: number, peak: number): void {
  const { ctx, out } = bus;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + decay);
  gain.gain.setValueAtTime(peak, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + decay + 0.02);
  osc.connect(gain);
  gain.connect(out);
  osc.start(at);
  osc.stop(at + decay + 0.05);
}

/** A burst of filtered noise. */
export function burst(bus: EffectsBus, at: number, type: BiquadFilterType, hz: number, decay: number, peak: number, q = 1): void {
  const { ctx, out } = bus;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(hz, at);
  filter.Q.setValueAtTime(q, at);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(peak, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  src.start(at);
  src.stop(at + decay + 0.02);
}

/** A short held tone with a quick fade, for chimes. */
export function tone(bus: EffectsBus, at: number, wave: OscillatorType, hz: number, length: number, peak: number): void {
  const { ctx, out } = bus;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(hz, at);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain);
  gain.connect(out);
  osc.start(at);
  osc.stop(at + length + 0.02);
}
