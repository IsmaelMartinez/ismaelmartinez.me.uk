/** Everything on the island that makes a noise, through the engine's effects channel. */
import { burst, thump, tone, type GameAudio } from '../engine';
import type { Cue, Weather } from './story';

export function createSound(audio: GameAudio) {
  const now = (at: number, play: (bus: NonNullable<ReturnType<GameAudio['effectsBus']>>, t: number) => void) => {
    const bus = audio.effectsBus();
    if (bus) play(bus, bus.ctx.currentTime + at);
  };
  /** A phrase of the hum, sung by a room: a tune of ours, stopped after a bar. */
  const HUM = [[196, 0.45], [247, 0.2], [220, 0.2], [294, 0.7]] as const;

  return {
    step(): void {
      now(0, (bus, t) => burst(bus, t, 'lowpass', 420, 0.06, 0.05));
    },
    /** What the weather and the sea go on doing, asked for about once a second. */
    ambience(weather: Weather, beat: number): void {
      now(0, (bus, t) => {
        if (beat % 4 === 0) burst(bus, t, 'lowpass', 520, 2.2, 0.035);
        if (weather === 'rain') burst(bus, t, 'highpass', 2600, 1.3, 0.022);
        if (weather === 'wind') burst(bus, t, 'bandpass', 300 + (beat % 3) * 130, 1.6, 0.09, 3);
        if (weather === 'fog' && beat % 9 === 4) {
          tone(bus, t, 'sawtooth', 73, 1.5, 0.018);
          tone(bus, t, 'triangle', 110, 1.5, 0.05);
        }
      });
    },
    gull(): void {
      for (const at of [0, 0.22, 0.42, 0.6]) now(at, (bus, t) => thump(bus, t, 'sawtooth', 1250, 700, 0.14, 0.025));
    },
    cue(name: Cue): void {
      switch (name) {
        case 'weather':
          now(0, (bus, t) => {
            thump(bus, t, 'sine', 90, 30, 0.9, 0.2);
            burst(bus, t, 'lowpass', 260, 1.1, 0.16);
          });
          break;
        case 'take':
          now(0, (bus, t) => thump(bus, t, 'square', 180, 620, 0.12, 0.04));
          break;
        case 'drop':
          now(0, (bus, t) => thump(bus, t, 'sine', 1400, 500, 0.12, 0.12));
          break;
        case 'moo':
          now(0, (bus, t) => {
            thump(bus, t, 'sawtooth', 165, 105, 0.9, 0.05);
            thump(bus, t, 'triangle', 168, 104, 0.9, 0.1);
          });
          break;
        case 'steak':
        case 'pancetta':
          // The choir.
          for (const [i, hz] of [262, 330, 392, 523, 659].entries()) now(i * 0.12, (bus, t) => tone(bus, t, 'triangle', hz, 2.2 - i * 0.12, 0.045));
          break;
        case 'door':
          now(0, (bus, t) => {
            thump(bus, t, 'sawtooth', 90, 190, 0.35, 0.05);
            burst(bus, t + 0.35, 'bandpass', 900, 1.4, 0.1, 0.7);
          });
          break;
        case 'hum': {
          let at = 0;
          for (const [hz, length] of HUM) {
            for (const f of [0.5, 1, 1.01]) now(at, (bus, t) => tone(bus, t, 'triangle', hz * f, length, 0.06));
            at += length;
          }
          break;
        }
        case 'ring':
          // Two and two, as they ring here.
          for (const at of [0, 0.35]) now(at, (bus, t) => {
            tone(bus, t, 'triangle', 400, 0.24, 0.07);
            tone(bus, t, 'triangle', 450, 0.24, 0.07);
          });
          break;
        case 'plates':
          for (let i = 0; i < 7; i++) now(i * 0.13 + (i % 3) * 0.05, (bus, t) => {
            thump(bus, t, 'triangle', 1900 + ((i * 377) % 900), 1500, 0.1, 0.05);
            burst(bus, t, 'highpass', 3200, 0.05, 0.03);
          });
          now(0.2, (bus, t) => burst(bus, t, 'lowpass', 900, 0.9, 0.05));
          break;
        case 'bill':
          for (let i = 0; i < 16; i++) now(i * 0.13, (bus, t) => burst(bus, t, 'bandpass', 1800 - i * 40, 0.09, 0.05, 1.2));
          break;
        case 'gasp':
          now(0, (bus, t) => burst(bus, t, 'bandpass', 1300, 0.45, 0.13, 1.4));
          now(0.5, (bus, t) => thump(bus, t, 'triangle', 2100, 1300, 0.2, 0.06));
          break;
        case 'bray':
          for (const [at, from, to] of [[0, 520, 700], [0.28, 260, 190], [0.6, 540, 720], [0.88, 250, 180]] as const) now(at, (bus, t) => thump(bus, t, 'sawtooth', from, to, 0.24, 0.05));
          break;
        case 'cheer':
          now(0, (bus, t) => {
            burst(bus, t, 'bandpass', 900, 1.7, 0.16, 0.7);
            burst(bus, t + 0.15, 'bandpass', 1500, 1.4, 0.09, 0.9);
          });
          for (const [i, hz] of [392, 494, 587, 784].entries()) now(i * 0.12, (bus, t) => tone(bus, t, 'square', hz, 0.3, 0.03));
          break;
        case 'throw':
          now(0, (bus, t) => thump(bus, t, 'sine', 260, 1100, 1.4, 0.09));
          now(1.5, (bus, t) => tone(bus, t, 'triangle', 294, 1.6, 0.12));
          break;
        case 'short':
          now(0, (bus, t) => thump(bus, t, 'sine', 1000, 220, 1.2, 0.09));
          now(1.2, (bus, t) => {
            burst(bus, t, 'lowpass', 1400, 0.7, 0.24);
            thump(bus, t, 'sine', 150, 50, 0.3, 0.18);
          });
          break;
        case 'meanwhile':
          for (const [i, hz] of [147, 175, 208].entries()) now(i * 0.16, (bus, t) => tone(bus, t, 'triangle', hz, 1.3 - i * 0.16, 0.08));
          break;
        case 'place':
        case 'back':
        case 'end':
          break;
      }
    }
  };
}
