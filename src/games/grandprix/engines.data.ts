/** Written by scripts/grandprix/engines.py: where each loop is in its file, in samples at `RATE` from the tick at its start. */
import type { Bark, Cylinders, Loop } from './engines';

export const RATE = 44100;
export const LOOPS: Record<Cylinders, readonly Loop[]> = {
  8: [
    { kind: 'on', rpm: 5600, start: 3528, length: 171990, cycles: 182 },
    { kind: 'on', rpm: 8200, start: 179928, length: 117457, cycles: 182 },
    { kind: 'on', rpm: 11000, start: 301795, length: 87559, cycles: 182 },
    { kind: 'on', rpm: 13600, start: 393764, length: 70819, cycles: 182 },
    { kind: 'off', rpm: 6200, start: 468993, length: 137421, cycles: 161 },
    { kind: 'off', rpm: 9400, start: 610824, length: 90640, cycles: 161 },
    { kind: 'off', rpm: 13000, start: 705874, length: 65539, cycles: 161 },
    { kind: 'idle', rpm: 4200, start: 775823, length: 108360, cycles: 86 }
  ],
  10: [
    { kind: 'on', rpm: 5600, start: 3528, length: 186165, cycles: 197 },
    { kind: 'on', rpm: 8200, start: 194103, length: 127137, cycles: 197 },
    { kind: 'on', rpm: 11000, start: 325650, length: 94775, cycles: 197 },
    { kind: 'on', rpm: 13600, start: 424835, length: 76656, cycles: 197 },
    { kind: 'off', rpm: 6200, start: 505901, length: 115229, cycles: 135 },
    { kind: 'off', rpm: 9400, start: 625540, length: 76002, cycles: 135 },
    { kind: 'off', rpm: 13000, start: 705952, length: 54955, cycles: 135 },
    { kind: 'idle', rpm: 4200, start: 765317, length: 81900, cycles: 65 }
  ],
  12: [
    { kind: 'on', rpm: 5600, start: 3528, length: 216405, cycles: 229 },
    { kind: 'on', rpm: 8200, start: 224343, length: 147789, cycles: 229 },
    { kind: 'on', rpm: 11000, start: 376542, length: 110170, cycles: 229 },
    { kind: 'on', rpm: 13600, start: 491122, length: 89108, cycles: 229 },
    { kind: 'off', rpm: 6200, start: 584640, length: 84501, cycles: 99 },
    { kind: 'off', rpm: 9400, start: 673551, length: 55735, cycles: 99 },
    { kind: 'off', rpm: 13000, start: 733696, length: 40301, cycles: 99 },
    { kind: 'idle', rpm: 4200, start: 778407, length: 75600, cycles: 60 }
  ]
};
export const BARKS: readonly Bark[] = [
  { start: 1323, length: 7497 },
  { start: 9702, length: 7497 },
  { start: 18081, length: 7497 },
  { start: 26460, length: 7497 },
  { start: 34839, length: 7497 },
  { start: 43218, length: 7497 }
];
