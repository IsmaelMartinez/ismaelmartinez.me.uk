/** What he has in his trousers, small enough to go on a button, and the two marks for asking and for looking round. */
import { ITEMS, type Item } from './beats';
import { letters } from './letters';
import { outline, oval, poly, slab, stroke, type Ctx } from './pixels';
import { picture } from './tones';

export type Icon = Item | 'hint' | 'here';
/** Pixels to a side, with one all round for the ink. */
const SIZE = 20;

const INK = '#241a30';
const PAINT: Record<string, string> = {
  k: INK, w: '#fffaf0', c: '#f6e8c6', C: '#d8bd8a', y: '#ffe08a', o: '#efb04a', O: '#c07a34',
  s: '#dfe5ea', S: '#a3adbb', z: '#6b7388', r: '#ee5f4a', R: '#c23a33', q: '#8b2433',
  a: '#f4c274', A: '#d58a40', h: '#9b5a2e', l: '#c9ecf5', u: '#6db1d3', U: '#3a6c9a',
  g: '#a6d873', G: '#58a95c', e: '#2f7146', p: '#f0a4dc', P: '#b863bd', v: '#7a3d8c'
};
const art = (c: Ctx, rows: string, x = 1, y = 1): void => picture(c, rows, PAINT, x, y);

/** Standing on its end, with its two hoops. */
function cask(c: Ctx, light: string, mid: string, dark: string): void {
  slab(c, mid, 3, 2, 14, 17, 3);
  slab(c, mid, 2, 6, 16, 9, 2);
  slab(c, light, 4, 3, 3, 15);
  slab(c, light, 3, 6, 4, 9);
  slab(c, dark, 14, 3, 2, 15);
  slab(c, dark, 14, 6, 3, 9);
  for (const x of [7, 10, 13]) slab(c, dark, x, 3, 1, 15);
  for (const y of [5, 14]) {
    slab(c, PAINT.z, 2, y, 16, 2);
    slab(c, PAINT.s, 4, y, 4, 1);
  }
}

/** Two slices on a board of nothing, with whatever goes between. */
function slices(c: Ctx): void {
  art(c, `
    ......aaaaaaa.....
    ...aaaaaaaaaaaaA..
    ..aayaaayaaaaAaAA.
    .aaaaaaaaaaaAaAAAh
    .aaaaAaaAaaAaAAAAh
    .AAAAAAAAAAAAAAAhh`, 1, 6);
  art(c, `
    .rrrrrRrrrrRrrrRR.
    cccccccccccccccccC
    .AAAAAAAAAAAAAAAh.
    ..hhhhhhhhhhhhhh..`, 1, 12);
}

const DRAW: Record<Icon, (c: Ctx) => void> = {
  // So well polished that there is a light in it.
  trumpet: c => art(c, `
    ................wy
    ...............wyO
    .....w.w.w....wyoO
    .....o.o.o...wyooO
    wwyyyyyyyyyyyyyooO
    kOooooooooooooooOO
    ...yo.o.o.o.oyoooO
    ...yo.o.o.o.oy.ooO
    ...yoOoOoOoOoy..oO
    ....ooooooooo....O`, 1, 5),
  shoe: c => art(c, `
    ..............w...
    ..kkkkk......www..
    .Ahhhhkc......w...
    .AAAOkkcC.........
    .aAOOOckcC........
    .aAOOOOckcC.......
    .aAOOOOOckcC......
    .aAOOOOOOckOaaa...
    .AOOOOOOOOOOawwaA.
    .OOhOOOOOOOOOawaAA
    .OhhhOOOOOOOOOOOOO
    .hhhhhhhhhhhhhhhhh
    .kkkkkkkkkkkkkkkkk
    .CCCCCCCCCCCCCCCCC
    .kkkk..kkkkkkkkkk.`, 1, 2),
  button: c => {
    oval(c, PAINT.q, 10, 11, 8.5, 8);
    oval(c, PAINT.R, 10, 9.5, 8.5, 8);
    oval(c, PAINT.r, 9.5, 9, 7.5, 7);
    oval(c, PAINT.R, 10, 10, 6, 5.5);
    oval(c, PAINT.r, 10.5, 10.5, 5, 4.5);
    for (const [x, y] of [[7, 7], [11, 7], [7, 11], [11, 11]]) slab(c, INK, x, y, 2, 2);
    slab(c, PAINT.w, 5, 4, 3, 1);
    slab(c, PAINT.w, 4, 5, 1, 2);
  },
  receipt: c => art(c, `
    ..wwwwwwwwwwC.
    ..wwwwwwwwwwC.
    ..wzzzzzzwwwC.
    ..wwwwwwwwwwC.
    ..wzzzwwwzzwC.
    ..wwwwwwwwwwC.
    ..wzzzzwwwzwC.
    ..wwwwwwwwwwC.
    ..wzzwwwwzzwC.
    ..wwwwwwwwwwC.
    ..wwwwwwwwwwC.
    ..wrrrrwrrrwC.
    ..wrrrrwrrrwC.
    ..wwwwwwwwwwC.
    ..wwwwwwwwwwC.
    ..wCwwCwwCwwC.
    ..C..C..C..C..`, 2, 1),
  empty: c => {
    cask(c, '#e9bd7c', '#cf9550', '#99622f');
    // Nothing in it, and no lid to hide the fact.
    oval(c, PAINT.C, 10, 4, 7, 3);
    oval(c, INK, 10, 4, 5.5, 2);
    slab(c, '#5a3420', 7, 4, 6, 1);
  },
  full: c => {
    cask(c, '#c9793c', '#a5562a', '#6d3420');
    slab(c, PAINT.w, 4, 7, 12, 7);
    slab(c, PAINT.C, 4, 13, 12, 1);
    letters(c, 'NO', 10, 13, PAINT.R);
  },
  // Her own stripes, folded once over the arm.
  towel: c => art(c, `
    ..rrrwwwrrrwwwrr..
    .rrrrwwwrrrwwwrrR.
    .rrrwwwwrrrwwwrrR.
    .rrrwwwrrrrwwwrrR.
    .rrrwwwrrrwwwwrrR.
    .rrrwwwrrrwwwrrrR.
    .RRRCCCRRRCCCRRRR.
    .rrrwwwrrrwwwrrrR.
    .rrrwwwrrrwwwrrRR.
    .rrrrwwrrrrwwrrRR.
    .rrrrwwwrrrwwCrRR.
    .rrrrwwwrrrwwCrRR.
    .rrRrwwCrrRwwCrRR.
    .rrRrwwCrrRwwCRRR.
    .RRRRCCCRRRCCCRRR.
    .w.w.w.w.w.w.w.w..`, 1, 2),
  thistle: c => art(c, `
    .....p..p..p......
    ...p.pp.p.pp.p....
    ....pPpPpPpPp.....
    ...pPpPpPpPpPP....
    ....PpPpPpPPv.....
    ....vPPPPPPvv.....
    .....gGgGgGe......
    ....gGgGgGeGe.....
    ....GgGgGeGee.....
    .....GGGeGee......
    ......GGeee.......
    .g......G.....g...
    .gGg...gG...gGe...
    ..gGGg.gG.gGGe....
    ...eGGGgGGGee.....
    .....eegGee.......
    .......gG.........
    .......Ge.........`),
  list: c => art(c, `
    .cccccccccccc.....
    .ccccccccccccC....
    .cUUccrrcrrccwC...
    .ccUcrrrrrrrcCCC..
    .cUccrrrrrrrccccC.
    .ccccrrrrrrrccccC.
    .cUUccrrrrrcGcccC.
    .ccUcccrrrcGGcccC.
    .cUccccccGGGccccC.
    .cccccccGcGcccccC.
    .cUUccuuuccccucuC.
    .ccUcuuuuuccuuucC.
    .cUccuwuuuuuuuccC.
    .ccccuuuuuccuuucC.
    .ccccccuuucccucuC.
    .cccccccccccccccC.
    .CCCCCCCCCCCCCCCC.`),
  tin: c => art(c, `
    ...............sSz
    ..............sSSz
    .ssssssssssssssSzz
    ssSSSSSSSSSSSSsSzz
    sSooooooooooooSSz.
    sSlluuuuuuuouuSz..
    sSlkuuuuuuuuuuSz..
    sSuuuUUUUUUoUUSz..
    sSooooooooooooSz..
    sSuuouuuuuuullSz..
    sSuuuuuuuuuuklSz..
    sSUUoUUUUUUuuuSz..
    sSooooooooooooSz..
    sSSSSSSSSSSSSSSz..
    .zzzzzzzzzzzzzz...
    .yyyyrrryyUUUyo...
    ..OOOOOOOOOOOO....`, 1, 1),
  oil: c => art(c, `
    .......hhhh.......
    .......hAAh.......
    ......ssssss......
    ......slllls......
    .....slllllls.....
    ....sllllllllS....
    ...slooooooooOS...
    ...swooooooooOS...
    ...swccccccccCS...
    ...swcUUUUcUcCS...
    ...swUwUUUUUcCS...
    ...swcUUUUcUcCS...
    ...swccccccccCS...
    ...sooooooooOOS...
    ...soooooooOOOS...
    ....SSSSSSSSSS....`, 1, 2),
  goodoil: c => art(c, `
    .......yyyy.......
    .......yooO.......
    .......gGGe.......
    .......gGGe.......
    .......gGGe.......
    ......gwGGGe......
    .....gwgGGGGe.....
    ....gwgGGGGGGe....
    ....gwgGGGGGGe....
    ....gyyyyyyyoe....
    ....yyyeyyyyoO....
    ....yygGeyyyoO....
    ....yygGeyyyoO....
    ....yyyeyyyyoO....
    ....gyyyyyyooe....
    ....gwGGGGGGee....
    ....gGGGGGGGee....
    .....eeeeeeee.....`),
  boot: c => art(c, `
    ...ccccccccC......
    ...eeeeeeeee......
    ...gGGGGGGGe......
    ...gwGGGGGGe......
    ...gwGGGGGGe......
    ...gwGGGGGee......
    ...gGGGGGGee......
    ...gGGGGGGe.......
    ...gGGGGGGe.......
    ...gGGGGGGGe......
    ...gGGGGGGGGGGe...
    ...gGGGGGGGwwGGe..
    ...gGGGGGGGGGGGGe.
    ...eGGGGGGGGGGGGe.
    ...eeeeeeeeeeeeee.
    ...ccccCccccccccC.
    ...CCCC..CCCCCCC..`, 1, 1),
  tomato: c => art(c, `
    ........e.........
    ....g...e..g......
    .....GG.eGG.......
    ...rrrGGGGerrr....
    ..rrGGGeGGGGrRR...
    .rrrrGrrrrGrrRRR..
    .rwwrrrrrrrrrrRR..
    rrwwrrrrrrrrrRRRq.
    rrwrrrrrrrrrrRRRq.
    rrrrrrrrrrrrrRRRq.
    rrrrrrrrrrrrRRRRq.
    rrrrrrrrrrrRRRRqq.
    .rrrrrrrrRRRRRRq..
    .RrrrrrRRRRRRRqq..
    ..RRRRRRRRRRRqq...
    ....RRRRRRqqq.....`, 1, 2),
  bread: c => art(c, `
    ...........aaaaa..
    ........aaaaaaaaA.
    ......aaaacaaaaaAA
    ....aaaaaccaaaaAAA
    ...aaaccaaccaaAAAh
    ..aaaaaccaaccAAAAh
    .aaaccaaccaaaAAAhh
    .aaaaccaaccAAAAhh.
    aaccaaccaaAAAAhh..
    aaaccaaccAAAAhh...
    aaaaccaaAAAAhh....
    AaaaaaAAAAhhh.....
    .AAAAAAAhhh.......
    ..hhhhhh..........`, 1, 3),
  // Off a round loaf: a long slice, thick in the crust, with the tomato well in.
  rubbed: c => art(c, `
    .......AAAAAA.....
    ....AAAaaaaaaAA...
    ..AAaaccccccccaA..
    .AaaccrrrrrrrccaA.
    .AaccrrwrrrrrrcaAh
    AaccrrrrrrRrrrrcAh
    AacrrrRrrrrrrrrcAh
    AacrrrrrrrrwrrrcAh
    AacrwrrrrrrrrRrcAh
    AaccrrrrRrrrrrccAh
    .AaccrrrrrrrrccAh.
    .hAaccccrrcccaAhh.
    ..hAAaaccccaAAhh..
    ...hhAAAAAAAhhh...
    .....hhhhhhhh.....`, 1, 3),
  fishy: c => {
    slices(c);
    // Whoever it is, he has not all gone in.
    art(c, `
      u....u..
      uu..uuU.
      UuuuuU..
      .UuuU...
      .uuUu...
      .uUuU...`, 6, 1);
    art(c, 'uSuuSuuSuuSuuSuU', 2, 12);
  },
  sandwich: c => {
    slices(c);
    oval(c, PAINT.o, 10, 3.5, 7, 2.5);
    oval(c, PAINT.y, 10, 3, 7, 2.5);
    c.clearRect(6, 2, 8, 2);
  },
  pound: c => {
    oval(c, PAINT.O, 10, 11, 8.5, 8);
    oval(c, PAINT.o, 10, 9.5, 8.5, 8);
    oval(c, PAINT.y, 9.5, 9, 7.5, 7);
    oval(c, PAINT.o, 10, 10, 6.5, 6);
    art(c, `
      ..OOO.
      .OO.OO
      .OO...
      OOOOO.
      .OO...
      .OO...
      OOOOOO`, 7, 6);
    slab(c, PAINT.w, 4, 5, 2, 2);
  },
  ticket: c => {
    poly(c, PAINT.w, 1, 8, 15, 3, 19, 12, 5, 17);
    poly(c, PAINT.C, 5, 17, 19, 12, 19, 13, 5, 18);
    poly(c, PAINT.u, 2, 9, 6, 7.6, 9, 14.4, 5, 16);
    for (const [x, y] of [[7, 7], [8, 9], [9, 11], [10, 13]]) slab(c, PAINT.S, x, y, 1, 1);
    // Stamped twice, to be sure.
    stroke(c, PAINT.R, 1, 10, 8, 14, 6);
    stroke(c, PAINT.R, 1, 11, 10, 15, 8);
    stroke(c, PAINT.z, 1, 12, 12, 16, 10);
  },
  hint: c => art(c, `
    ......yyyyy.......
    ....yyyyyyyyo.....
    ...yywwyyyyyyo....
    ...ywwyyyyyyyo....
    ..yywyyyyyyyyoo...
    ..yywyyyyyyyyoo...
    ..yyyyoyyyoyyoo...
    ..yyyyyoyoyyyoo...
    ...yyyyoooyyoo....
    ...oyyyyoyyyoo....
    ....oyyyoyyoo.....
    .....oyyoyoo......
    .....sssssSS......
    .....zzzzzzz......
    .....sssssSS......
    ......zzzzz.......
    .......zzz........`, 2, 1),
  here: c => art(c, `
    ......wwwwww......
    ....wwwwwwwwww....
    ..wwwwuuuuUwwwww..
    .wwwwuukkkUUwwwww.
    wwwwwukwkkkUwwwwwS
    wwwwwukkkkkUwwwwSS
    .wwwwuukkkUUwwwSS.
    ..wwwwuuUUUwwwSS..
    ....wwwwwwwSSS....
    ......SSSSSS......`, 1, 5)
};

/** Puts the picture of a thing on a small canvas of its own. */
export function drawIcon(canvas: HTMLCanvasElement, icon: Icon): void {
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  if (!c) return;
  DRAW[icon](c);
  outline(c);
}

const small = new Map<Item, readonly (string | null)[]>();
/** How many pixels there are to a side of a thing in somebody's hand. */
export const HANDFUL = SIZE / 2;
/** The same at half the size, for a hand: the commonest colour out of every four pixels, or nothing. */
export function handful(item: Item): readonly (string | null)[] {
  const known = small.get(item);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  DRAW[item](c);
  const { data } = c.getImageData(0, 0, SIZE, SIZE);
  const made = Array.from({ length: HANDFUL * HANDFUL }, (_, i) => {
    const [x, y] = [(i % HANDFUL) * 2, Math.floor(i / HANDFUL) * 2];
    const four = [0, 1, SIZE, SIZE + 1].map(j => (y * SIZE + x + j) * 4).filter(j => data[j + 3] > 128).map(j => `#${[0, 1, 2].map(k => data[j + k].toString(16).padStart(2, '0')).join('')}`);
    if (four.length < 2) return null;
    return four.reduce((best, c) => (four.filter(o => o === c).length > four.filter(o => o === best).length ? c : best));
  });
  small.set(item, made);
  return made;
}

/** One of them made for a button, where the words beside it do the talking. */
export function iconOf(icon: Icon): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.className = 'icon';
  canvas.setAttribute('aria-hidden', 'true');
  drawIcon(canvas, icon);
  return canvas;
}

export const ICONS: readonly Icon[] = [...ITEMS, 'hint', 'here'];

/** What joins a bubble to whoever is speaking, or the trail of a thought. Its first row lies over the edge of the bubble. */
export function drawTail(canvas: HTMLCanvasElement, thought: boolean): void {
  canvas.width = 9;
  canvas.height = 7;
  const c = canvas.getContext('2d');
  if (!c) return;
  if (thought) picture(c, `
    .........
    ..kkkk...
    .kttttk..
    .kttttk..
    ..kkkk.kk
    ......ktk
    .......k.`, { k: INK, t: '#9a84cc' }, 0, 0);
  else picture(c, `
    kccccck..
    .kccccck.
    ..kccck..
    ...kcck..
    ...kck...
    ....kk...
    .........`, { k: INK, c: '#fff3d6' }, 0, 0);
}
