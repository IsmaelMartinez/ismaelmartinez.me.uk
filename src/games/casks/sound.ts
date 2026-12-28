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
        case 'place':
        case 'end':
          break;
      }
    }
  };
}
