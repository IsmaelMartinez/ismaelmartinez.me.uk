/**
 * What is painted on the island's boards, in the language of the page: a joke
 * that is read off a sign has to be on it. Short words, since a board is as
 * wide as it is. The names of the pub and of the towns are the same for all.
 */
import { wideOf } from './letters';

export const TONGUES = ['en', 'es', 'cat'] as const;
export type Tongue = (typeof TONGUES)[number];

/** Each word in English, Spanish and Catalan, and how many pixels its board has for it. */
const BOARDS = {
  // Up the hill. The painter was paid by the letter, or let one slip: the gap is the joke, so it is a wide one.
  bridge1: ['TROLL', 'PUENTE', 'PONT DE', 37], bridge2: ['BRIDGE', 'CON  TROL', 'TROL', 37],
  // Drawn in pencil and never paid for.
  bridgeNot: ['', '', 'CON', 14],
  // They sent a man about it. To the others he went round the back.
  twice: ['TROLL', '', '', 23],
  // His name is his name in any of them.
  ramon: ['RAMON', 'RAMON', 'RAMON', 32],
  warm1: ['WARM', 'Y CON', 'ABRIGAT', 32], warm2: ['', 'BUFANDA', '', 32],
  square: ['↓ SQUARE', '↓ PLAZA', '↓ PLAÇA', 33],
  arrivals: ['ARRIVALS', 'LLEGADAS', 'ARRIBADES', 43],
  wind: ['WIND', 'VIENTO', 'VENT', 27], late: ['LATE', 'TARDE', 'TARD', 22], none: ['NONE', 'NADA', 'GENS', 22], now: ['NOW', 'YA', 'ARA', 22], soon: ['SOON', 'LUEGO', 'AVIAT', 22],
  whisky: ['WHISKY', 'WHISKY', 'WHISKY', 31], regret: ['REGRET', 'ARREP.', 'PENED.', 31], youreLate: ['LATE', 'TARDE', 'TARD', 22],
  beware: ['BEWARE', 'CUIDADO', 'COMPTE', 38], dog: ['DOG', 'PERRO', 'GOS', 19], soup: ['SOUP', 'SOPA', 'SOPA', 16],
  // Under it, on a board of its own, with the paint still running.
  second1: ['AND THE SECOND', 'Y CON', 'I AMB EL', 58], second2: ['HELPING', 'REPETIR', 'SEGON PLAT', 58],
  // The cow's place on the beach. It took a minute.
  let: ['LET', 'ALQUILADO', 'LLOGAT', 42],
  // By the water, for a regular.
  steps1: ["FERNANDO'S", 'ESCALERA DE', "ESCALA D'EN", 48], steps2: ['STEPS', 'FERNANDO', 'FERNANDO', 48],
  // The distillery, from the road and from the inside. In Spanish the long word would not go on the wall, and somebody made a clean breast of it.
  regret1: ['OLD REGRET', 'EL VIEJO', 'EL VELL', 50], regret2: ['', 'LO SIENTE', 'PENEDIMENT', 50],
  hall1: ['OLD REGRET', 'EL VIEJO', 'EL VELL', 50], hall2: ['', 'ARREPENTIMIENTO', 'PENEDIMENT', 100],
  since: ['SINCE 1823', 'DESDE 1823', 'DES DEL 1823', 100], sorry: ['WE ARE SORRY', 'LO SENTIMOS', 'HO SENTIM', 100],
  tours1: ['TOURS', 'VISITAS', 'VISITES', 38], tours2: ['EVERY HOUR', 'CADA HORA', 'CADA HORA', 38], next: ['NEXT', 'PRÓX.', 'PRÒX.', 20],
  first: ['NUMBER ONE', 'EL PRIMERO', 'EL PRIMER', 43],
  free1: ['FREE', 'MUESTRAS', 'MOSTRES', 36], free2: ['SAMPLES', 'GRATIS', 'GRATUÏTES', 36],
  toLet: ['TO LET', 'SE ALQUILA', 'PER LLOGAR', 42],
  empty: ['EMPTY', 'VACÍA', 'BUIDA', 22], also: ['ALSO', 'TAMBIÉN', 'TAMBÉ', 30],
  // Who is asleep in the barrels.
  again: ['AGAIN', 'OTRA', 'TORNA', 21], my: ['MY', 'MI', 'AI,', 21], ex: ['EX', 'EX', "L'EX", 21], never1: ['NEVER', 'NUNCA', 'JA NO', 21], never2: ['AGAIN', 'MÁS', 'BEC', 21],
  moira: ['SORRY', 'PERDÓN', 'PERDÓ', 24], ask1: ["DON'T", 'TÚ', 'NI', 21], ask2: ['ASK', 'CALLA', 'PIU', 21], last1: ['LAST', 'Y YA', 'I', 21], last2: ['ONE', 'ESTÁ', 'PROU', 21],
  // The beach.
  slept1: ['FERNANDO', 'AQUÍ DURMIÓ', 'AQUÍ DORMÍ', 42], slept2: ['SLEPT HERE', 'FERNANDO', 'FERNANDO', 42],
  wreck: ['NO. 1', 'N.º 1', 'NÚM. 1', 24], ferry: ['NO. 2', 'N.º 2', 'NÚM. 2', 23],
  // What he would sooner have painted on a lid, and what the wet leaves of it: the first row and, of the longer one, the last.
  lidSorry1: ['SO', 'PER', 'PER', 18], lidSorry2: ['RRY', 'DÓN', 'DÓ', 18],
  lidDrink1: ['DR', 'BÉ', 'BE', 18], lidDrink2: ['INK', 'BE', 'U', 18], lidDrink3: ['ME', 'ME', 'ME', 18],
  // The harbour, the shop, the pub and the square.
  buttons: ['BOTONS · BUTTONS', 'BOTONES · BUTTONS', 'BOTONS · BUTTONS', 84], glass1: ['BOTONS', 'BOTO', 'BOTONS', 25], glass2: ['', 'NES', '', 25],
  open: ['OPEN', 'ABIERTO', 'OBERT', 28], phone: ['PHONE', 'TELF.', 'TELF.', 21],
  deposits: ['DEPOSITS', 'FIANZAS', 'PENYORES', 40], march: ['MAR', 'MAR', 'MAR', 18],
  menu: ['MENU', 'MENÚ', 'MENÚ', 25], meat: ['CARN · MEAT', 'CARNE · MEAT', 'CARN · MEAT', 56],
  no: ['NO!', '¡NO!', 'NO!', 12],
  // All the way down the bill.
  paid: ['PAID', 'PAGADO', 'PAGAT', 26],
  // The butcher's: what is on, on a slate, and what is on once somebody has owned up.
  today: ['TODAY', 'HOY', 'AVUI', 38], after: ['TOMORROW', 'MAÑANA', 'DEMÀ', 38],
  tuesday: ['TUESDAY', 'MARTES', 'DIMARTS', 38], foremost: ['FIRST', 'PRIMERO', 'PRIMER', 38],
  // What is cut into the bridge once somebody has done four out of four on it: the word that each verse ends on.
  c_park: ['DARK', 'PERSIANA', 'FOSCA', 46], c_coat: ['GOAT', 'PAREJA', 'MAI', 46], c_plate: ['WAIT', 'RETRATO', 'RECONEIX', 46],
  c_hat: ['FLAT', 'TRASTERO', 'ESTRET', 46], c_string: ['SING', 'ABRIL', 'CANÇÓ', 46], c_boot: ['FREE', 'HABLAR', 'NOTA', 46],
  c_head: ['INSTEAD', 'CABRA', 'OBLIDA', 46], c_school: ['SCHOOL', 'SOCORRO', 'PLASTILINA', 46], c_chair: ['HAIR', 'COPETE', 'CLATELL', 46],
  c_clock: ['ROCK', 'ROCA', 'ROC', 46], c_town: ['DOWN', 'CUENTA', 'CREU', 46], c_door: ['SHORE', 'LLAMA', 'PERFUM', 46],
  c_born: ['CRIED', 'PERDÓN', 'VERGONYA', 46],
  // Can MacPuig, and what is held up for him to see on the way out.
  sit: ['SIT', 'SIÉNTATE', 'SEU', 40], score: ['9.5', '9,5', '9,5', 12],
  // A ticket for the boat that did not go back, and what the captain does to it.
  goback: ['RETURN', 'VUELTA', 'TORNADA', 34], onmonday: ['MONDAY', 'LUNES', 'DILLUNS', 32], missed: ['MISSED', 'PERDIDO', 'PERDUT', 50],
  // And what the shop does to the bishop's form.
  refused: ['REFUSED', 'DENEGADO', 'DENEGAT', 40]
} as const satisfies Record<string, readonly [string, string, string, number]>;
export type Sign = keyof typeof BOARDS;

let tongue = 0;
/** The page says which language it is in, before anything is painted. */
export function signsIn(lang: string): void {
  tongue = Math.max(0, TONGUES.indexOf((lang.startsWith('ca') ? 'cat' : lang.slice(0, 2)) as Tongue));
}

/** What is painted there: nothing at all on a board that this language has no use for. */
export const signed = (what: Sign): string => BOARDS[what][tongue] as string;

/** Half as wide as a board has to be for the longest of some words with `room` to spare on either side, in units, and never less than `least`. */
export const boardFor = (least: number, room: number, ...what: Sign[]): number => Math.max(least, ...what.map(w => Math.ceil(wideOf(signed(w)) / 2 + room) * 2));

/** Whether a word goes higher than its letters, and its board with it: NÚM. does, and NO. does not. */
export const accented = (what: Sign): boolean => /\p{M}/u.test(signed(what).normalize('NFD'));

/** For the test: every word, whose it is, and how much of its board it may take. */
export const WRITTEN = Object.entries(BOARDS).flatMap(([what, [en, es, cat, room]]) => ([['en', en], ['es', es], ['cat', cat]] as const).map(([lang, text]) => ({ what, lang, text, room })));
