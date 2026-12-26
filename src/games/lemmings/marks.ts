/**
 * Spots on each act's panorama that move: [x, y, size] in level units, from its top left.
 * Written by `scripts/critters/pack.py`; run that rather than editing this.
 */
type Mark = readonly [number, number, number];
export const MARKS: readonly { sails?: readonly Mark[]; smoke?: readonly Mark[]; flags?: readonly Mark[] }[] = [
  { sails: [[138.52, 129.37, 21.67]] },
  {},
  { smoke: [[376.82, 131.86, 1.55], [154.75, 131.18, 1.55], [396.71, 131.51, 1.5]] },
  { flags: [[280.07, 76.73, 6.53], [316.67, 74.82, 6.89], [359.71, 74.82, 6.89], [386.23, 76.73, 6.53], [364.19, 80.74, 5.79], [282.75, 80.74, 5.79], [304.13, 33.05, 7.63], [349.25, 45.76, 6.64], [324.0, 2.19, 8.74], [340.51, 42.53, 4.13]] }
];
