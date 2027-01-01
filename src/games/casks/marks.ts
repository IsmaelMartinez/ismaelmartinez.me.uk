/** How a bout stands, on the page: a head and a pip for every round it takes, one row for him and one for whoever it is with. */
import { picture } from './tones';

type Head = readonly [rows: string, paint: Readonly<Record<string, string>>];

/** Nine pixels across, as they are chalked up in the picture. */
export const PACO: Head = ['..hhhhh.. .hhHhhhh. hhHhhhhhh hhhssssh. hsssssss. .sskssks. .ssssssnn .stttttt. ..ttttt..', { h: '#6e4a38', H: '#a87850', s: '#f0c8a0', n: '#ffe2c0', t: '#b8907c', k: '#2a1c2c' }];
/** And with the hat he came for, from the moment he has it on. */
export const HATTED: Head = ['b.cCCCc.. rbcCCcd.. .brrrrr.. dcccccccd hhhssssh. hsssssss. .sskssks. .ssssssnn .stttttt. ..ttttt..', { ...PACO[1], c: '#8a5f3e', C: '#b4825a', d: '#5a3a2c', r: '#e0453c', b: '#3f9ad0' }];
export const DOLORS: Head = ['....hhh.. ...hHHhh. ....hhh.. ..hhhhhh. .hHHhhhhh .hssshhhh .skssksh. nssssssh. .srrssso. ..ssss...', { h: '#c4502c', H: '#f08a50', s: '#f8ccb0', n: '#ffe2c0', k: '#2a1c2c', r: '#e0304a', o: '#f0c04c' }];
export const AVIA: Head = ['...hhh... c.hHHh... Cc.hhh... .hhhhhhh. hhHHHhhhh hsssssshh .gkgsgkgh nssssssh. .srrssso. ..ssss...', { h: '#ded6dc', H: '#ffffff', c: '#a4553a', C: '#a4553a', s: '#f3ceb2', n: '#ffe2c8', k: '#2a1c36', g: '#d9a83e', r: '#9c3a48', o: '#ffffff' }];
/** Moss on top, a pencil behind his ear, his reading glasses, and a nose. */
const TROLL: Head = ['.gGGgGg.r gGggGgggy .sSssssye .ykkykkse NNnssssee NNNnssse. .nnsssst. .tkkkktt. .tEttEtt. ..tttt...', { g: '#6f9a42', G: '#b4d05a', r: '#cc3c40', y: '#ffd76a', s: '#94658a', S: '#c795a6', e: '#6a4676', N: '#f2a88c', n: '#cd6f66', t: '#6a4676', k: '#22162e', E: '#fbe9b0' }];

export type Foe = 'dolors' | 'troll' | 'washing';
const FOES: Record<Foe, Head> = { dolors: DOLORS, troll: TROLL, washing: AVIA };

function head([rows, paint]: Head): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [9, 10];
  const c = canvas.getContext('2d');
  if (c) picture(c, rows, paint, 0, rows.split(' ').length === 9 ? 1 : 0);
  return canvas;
}

/** The two rows of it: what he has won, and what he has let them have. */
export function scorecard(foe: Foe, [right, wrong]: readonly [number, number], [win, lose]: readonly [number, number], hat = false): HTMLElement[] {
  return ([[hat ? HATTED : PACO, right, win], [FOES[foe], wrong, lose]] as const).map(([who, n, of]) => {
    const row = document.createElement('span');
    row.append(head(who), ...Array.from({ length: of }, (_, i) => {
      const pip = document.createElement('i');
      pip.classList.toggle('is-on', i < n);
      return pip;
    }));
    return row;
  });
}
