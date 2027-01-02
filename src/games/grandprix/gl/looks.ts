/**
 * Who somebody in the pits is: a face, a build, and what is on the head and the back. All of it follows from a team, a
 * number and a role, so the same people turn up for work every weekend.
 */
import { TEAM_IDS, type Driver, type TeamId } from '../teams';
import { VISOR } from '../change';
import type { P3 } from './figure';
import { lot } from '../claps';

export interface Look {
  /** Which of the twelve heads in `scripts/grandprix/heads.py`. */
  face: number;
  /** A closed helmet, with nothing of the head to be seen. */
  helmet?: boolean;
  /** And that is one of his own, which somebody else lays on him, so that the figure's is not drawn. */
  own?: boolean;
  cap?: boolean;
  /** 1 a radio headset, 2 ear defenders. */
  ears?: 0 | 1 | 2;
  band?: boolean;
  glasses?: boolean;
  /** 0 none, 0.3 a few days of it, 1 full. */
  beard?: number;
  tache?: number;
  hair: P3;
  /** The cap and the band, where they are not the helmet's colour, and the cups over the ears. */
  hat?: P3;
  cups?: P3;
  /** Or bare hands. */
  gloves?: P3;
  /** A team shirt and trousers in place of overalls. */
  shirt?: boolean;
  slacks?: P3;
  shoes?: P3;
  /** A pass on a ribbon round the neck. */
  pass?: boolean;
  /** Overalls worn as a rain jacket over trousers. */
  coat?: boolean;
  /** What the overalls have been through, 0 to 1; how pale the vest is that shows where they are undone at the neck; pads on the knees, a rag in the back pocket. */
  worn?: number;
  open?: number;
  pads?: boolean;
  rag?: boolean;
  /** Overalls let down and tied at the waist, with a vest over them; it goes with `shirt` and slacks of the suit's colour. */
  tied?: boolean;
  /** Sleeves pushed up over the elbows, which nobody has in the rain. */
  sleeves?: boolean;
  /** How large a belly, from 0 to 1, and which of four ways he stands in when he has nothing to do (`figure.ts`). */
  belly?: number;
  stands?: 0 | 1 | 2 | 3;
  /** A clipboard on the left hand. */
  board?: boolean;
  /** A driver's own overalls: this one's flag, number and name, and a belt off his helmet (`figure.ts`). */
  suit?: Pick<Driver, 'nation' | 'short' | 'number' | 'helmet'>;
  /** Beside the figure as modelled, who is a man of 1.77 m. */
  high: number;
  wide: number;
}

export type Role = 'crew' | 'staff' | 'marshal';

const HAIR: P3[] = [[0.045, 0.024, 0.013], [0.021, 0.012, 0.008], [0.09, 0.05, 0.024], [0.03, 0.017, 0.01], [0.24, 0.15, 0.07], [0.014, 0.01, 0.008], [0.15, 0.055, 0.018]];
const BLACK: P3 = [0.014, 0.011, 0.01];
/** Black, blue-black, going grey at the ends, and next to brown. */
const BLACKS: P3[] = [BLACK, [0.017, 0.018, 0.022], [0.045, 0.043, 0.042], [0.022, 0.014, 0.011]];
const GREY: P3 = [0.25, 0.228, 0.2];
const CUPS: P3[] = [[0.62, 0.4, 0.02], [0.42, 0.018, 0.015], [0.02, 0.02, 0.022], [0.015, 0.07, 0.3], [0.62, 0.15, 0.015], [0.02, 0.2, 0.09]];
const GLOVES: P3[] = [[0.035, 0.035, 0.035], [0.32, 0.22, 0.12], [0.45, 0.44, 0.42]];
const SLACKS: P3[] = [[0.018, 0.022, 0.04], [0.025, 0.025, 0.027], [0.05, 0.052, 0.058], [0.2, 0.15, 0.09]];
/** Those of the twelve who are women, who have black hair and who are going grey. */
const WOMEN = [6, 7, 10];
const DARK = [4, 5, 10, 11];
const OLD = [3];
const FAIR = Array.from({ length: 12 }, (_, f) => f).filter(f => !DARK.includes(f) && !OLD.includes(f));

// What eighteen mechanics wear on their heads: hardly anybody without something over the ears, a few helmets.
const CREW = ['ears', 'cap headset', 'ears', 'helmet', 'headset', 'cap ears', 'band', 'ears glasses', 'cap', 'headset', 'ears band', 'cap headset', 'helmet', 'ears', 'headset glasses', 'cap ears', 'band ears', 'ears'];
const STAFF = ['headset', 'cap headset', 'headset glasses', '', 'ears', 'headset', 'cap', 'glasses', 'headset', 'cap headset'];

export function lookOf(team: TeamId | null, i: number, role: Role): Look {
  const t = team ? TEAM_IDS.indexOf(team) : 11;
  const k = t * 41 + i + (role === 'staff' ? 500 : role === 'marshal' ? 1300 : 0);
  // Five steps at a time through twelve faces, so that nobody stands beside himself.
  const face = (i * 5 + t * 3 + (role === 'staff' ? 7 : 0)) % 12;
  const woman = WOMEN.includes(face);
  const list = role === 'crew' ? CREW : STAFF;
  const on = role === 'marshal' ? (lot(k, 1) < 0.6 ? 'cap' : '') : list[(i * 7 + t * 5) % list.length];
  const dark = DARK.includes(face);
  const chin = woman ? 0 : lot(k, 2);
  // Two in a crew have let their overalls down, and a good third of the rest have pushed their sleeves up.
  const bare = role === 'crew' && i !== VISOR && !on.includes('helmet') ? lot(k, 19) : 1;
  const tied = bare < 0.14;
  return {
    face,
    helmet: on.includes('helmet'),
    cap: on.includes('cap'),
    ears: on.includes('headset') ? 1 : on.includes('ears') ? 2 : 0,
    band: on.includes('band'),
    glasses: on.includes('glasses'),
    beard: chin > 0.88 ? 1 : chin > 0.45 ? 0.3 * lot(k, 3) + 0.08 : 0.05 * Number(!woman),
    tache: chin > 0.7 && chin < 0.88 ? 1 : 0,
    // The other seven faces take a colour each, so nobody in the picture round a car has another man's.
    hair: OLD.includes(face) ? GREY : dark ? BLACKS[DARK.indexOf(face)] : HAIR[(FAIR.indexOf(face) * 3 + t * 2 + (role === 'staff' ? 1 : 0)) % HAIR.length],
    cups: on.includes('headset') ? CUPS[2] : CUPS[(t + (lot(k, 5) < 0.3 ? 2 : 0)) % CUPS.length],
    // Whoever wipes the visor has them on: from the seat there is nothing else to be seen.
    gloves: role === 'crew' && (i === VISOR || lot(k, 6) < 0.6) ? GLOVES[Math.floor(lot(k, 7) * GLOVES.length)] : undefined,
    shirt: role === 'staff' || tied,
    tied,
    slacks: tied ? undefined : SLACKS[t % SLACKS.length],
    sleeves: !tied && bare < 0.52,
    belly: { 1: 0.9, 9: 0.75, 3: 0.55, 11: 0.4 }[face] ?? 0.12 * lot(k, 20),
    stands: Math.floor(lot(k, 21) * 4) as 0 | 1 | 2 | 3,
    shoes: lot(k, 10) < (role === 'crew' ? 0.22 : 0.35) ? [0.36, 0.36, 0.35] : undefined,
    worn: role === 'crew' ? 0.1 + 0.9 * lot(k, 14) : 0.2 * lot(k, 14),
    open: role !== 'staff' && !on.includes('helmet') && lot(k, 15) < 0.5 ? [0.5, 0.03, 0.28][Math.floor(lot(k, 16) * 3)] : 0,
    // The men on the wheels are the first twelve of a crew.
    pads: role === 'crew' && i < 12 && lot(k, 17) < 0.8,
    rag: role === 'crew' && lot(k, 18) < 0.35,
    pass: role === 'staff' && lot(k, 11) < 0.7,
    high: woman ? 0.925 + 0.06 * lot(k, 12) : 0.955 + 0.105 * lot(k, 12),
    wide: (woman ? 0.9 : 0.94) + 0.16 * lot(k, 13) ** 1.6 + (face === 1 || face === 9 ? 0.06 : 0)
  };
}

/** Under the helmets: a face to each of the grid, none of them anybody's, and hair to go with it. */
const DRIVERS: Record<string, [face: number, hair: P3]> = {
  serra: [8, HAIR[1]], hauser: [2, HAIR[2]], marsden: [0, HAIR[4]], patrone: [1, HAIR[1]], proulx: [5, HAIR[0]], alessi: [0, HAIR[0]], keller: [9, HAIR[4]], picard: [11, BLACK],
  naka: [5, BLACK], moden: [8, HAIR[5]], boutet: [2, HAIR[6]], comte: [3, HAIR[3]], cesari: [1, HAIR[3]], gachon: [9, HAIR[2]], martin: [8, HAIR[3]], morbi: [2, HAIR[1]]
};

/** The player, who is nobody's face and whom nobody else has: neither another driver nor, since he goes with no team, anybody he stands beside for long. */
const PLAYER_LOOK = [4, BLACK] as const;

/** A driver with the helmet off and a team cap on. */
export function driverLook(d: Driver): Look {
  const it = DRIVERS[d.id] ?? PLAYER_LOOK;
  // Small men and tall ones, thin and thickset, as they come.
  return { face: it[0], hair: it[1] as P3, suit: d, cap: true, beard: 0.12 * lot(d.number, 1), tache: 0, high: 0.93 + 0.13 * lot(d.number, 2), wide: 0.9 + 0.2 * lot(d.number, 3) ** 1.4 };
}
/** Whoever is the player, out of the car as in it: closed helmet, visor down, and never a face. `own` where the helmet out of the car is at hand to be worn. */
export const helmeted = (d: Driver, gloves: P3, own: boolean): Look => ({ ...driverLook(d), cap: false, helmet: true, own, gloves });
