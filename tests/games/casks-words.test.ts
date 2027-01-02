import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/games/casks/lines';
import type { LineKey } from '../../src/games/casks/lines/en';
import { VERBS } from '../../src/games/casks/story';
import { sentence } from '../../src/games/casks/words';

describe('the sentence line', () => {
  it('runs a preposition and its article together', () => {
    expect(sentence('{verb} {thing}', { verb: 'Quejarse de', thing: 'el sol' })).toBe('Quejarse del sol');
    expect(sentence('{verb} {item} a {thing}', { verb: 'Dar', item: 'el tique', thing: 'el pescador' })).toBe('Dar el tique al pescador');
    expect(sentence('{verb} {thing}', { verb: 'Queixar-se de', thing: 'els tomàquets' })).toBe('Queixar-se dels tomàquets');
    expect(sentence('a {thing}', { thing: 'els pescadors' })).toBe('als pescadors');
    expect(sentence('{verb} {thing}', { verb: 'Quejarse de', thing: 'la lluvia' })).toBe('Quejarse de la lluvia');
  });

  it('drops the e of a Catalan de before a name and before una, and never that of a Spanish one', () => {
    const grumble = (lang: 'es' | 'cat', spot: LineKey): string => sentence('{verb} {thing}', { verb: LINES[lang]['verb.moan'], thing: LINES[lang][spot] });
    expect(grumble('cat', 'spot.quim')).toBe('Queixar-se d’en Quim');
    expect(grumble('cat', 'spot.murk')).toBe('Queixar-se d’una cosa grisa');
    expect(grumble('es', 'spot.murk')).toBe('Quejarse de una cosa gris');
    const things = Object.entries(LINES.cat).filter(([k]) => k.startsWith('spot.')).map(([k]) => k as LineKey);
    for (const thing of things) expect(grumble('cat', thing)).not.toMatch(/\bde [aeiou]/i);
  });

  it('leaves no gap unfilled and nothing uncontracted, whatever is chosen', () => {
    for (const lines of Object.values(LINES)) {
      const all = Object.entries(lines);
      const things = all.filter(([k]) => k.startsWith('spot.')).map(([, v]) => v);
      const items = all.filter(([k]) => k.startsWith('item.')).map(([, v]) => v);
      for (const template of ['{verb} {thing}', lines['ui.withBoth'], lines['ui.toBoth']]) {
        for (const v of VERBS) for (const thing of things) for (const item of items) {
          const out = sentence(template, { verb: lines[`verb.${v}`], item, thing });
          expect(out).not.toMatch(/[{}]|\b(de|a) els?\b/i);
        }
      }
    }
  });
});

describe('a verse is the same words wherever it is heard', () => {
  const plain = (s: string): string => s.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim();
  // Who teaches it, for those who say the whole of it.
  const TAUGHT = {
    coat: 'tell.hamish.insult', plate: 'tell.champion.insult', born: 'tell.granny.insult', boot: 'tell.fisher.insult', school: 'tell.nuria.insult',
    door: 'tell.captain.insult', chair: 'lesson.goat2', clock: 'tell.granny.earrings', head: 'lesson.tower2', hat: 'lesson.gull2', string: 'lesson.band2', town: 'lesson.statue'
  } as const;

  it('as it was taught, as it is said on the bridge, and as he wrote it down', () => {
    for (const [lang, lines] of Object.entries(LINES)) {
      for (const [verse, by] of Object.entries(TAUGHT) as [keyof typeof TAUGHT, (typeof TAUGHT)[keyof typeof TAUGHT]][]) {
        expect(plain(lines[by]), `${lang} ${by}`).toContain(plain(lines[`cv.${verse}`]));
        const word = plain(lines[`cv.${verse}`]).split(' ').pop() as string;
        expect(plain(lines[`note.${verse}`]).split(' '), `${lang} note.${verse}`).toContain(word);
      }
      const half = plain(lines['cv.park']).split(' ').slice(-3).join(' ');
      expect(plain(lines['tell.granny.half']), `${lang} the other half`).toContain(half);
    }
  });
});

describe('a comeback in English turns something of the insult against whoever said it', () => {
  // What of his it takes up, as it is said in the one and in the other.
  const TURNED: Record<string, [insult: string, answer: string]> = {
    park: ['two fat men who put a tent up', 'They put their heads out'], coat: ['sheep', 'sheep'], plate: ['better-looking face', 'seen YOUR face'], hat: ['living thing', 'no furniture'], string: ['tied up', 'tied her ears up'], boot: ['a boot', 'That boot'],
    head: ['better dressed', 'She looked at YOU'], school: ['made you', 'made YOUR face'], chair: ['half a CHAIR', 'have had to stand'], clock: ['She said', 'At least she lied'], town: ['half the price', 'for free'], door: ['come to call', 'came round to call'], born: ['stork', 'stork']
  };

  it('in every pair of them, and in eight feet', () => {
    // As many as there are runs of vowels, a silent e at the end aside, but for these two.
    const ODD: Record<string, number> = { uncle: 2, whoever: 3 };
    const syllables = (word: string): number => ODD[word] ?? Math.max(1, word.replace(/(?<=[^aeiouy])e[sd]?$/, '').match(/[aeiouy]+/g)?.length ?? 0);
    const feet = (text: string): number => (text.toLowerCase().replace(/[’']/g, '').match(/[a-z]+/g) ?? []).reduce((n, word) => n + syllables(word), 0);
    for (const [verse, [insult, answer]] of Object.entries(TURNED)) {
      expect(LINES.en[`tv.${verse}` as LineKey], verse).toContain(insult);
      expect(LINES.en[`cv.${verse}` as LineKey], verse).toContain(answer);
      for (const key of [`tv.${verse}`, `cv.${verse}`] as LineKey[]) expect(feet(LINES.en[key]), key).toBe(16);
    }
  });

  it('and one answer flattens the one excuse, whoever is making it', () => {
    const en = LINES.en;
    // What it is about has to be in all of them, or it is a guess.
    for (const key of ['ex.note', 'dex.note', 'av.note', 'av.note2', 'an.note'] as const) expect(en[key], key).toMatch(/change/);
    for (const key of ['dex.wallet', 'av.wallet', 'av.wallet2'] as const) expect(en[key], key).toMatch(/stairs|steps/);
  });
});

describe('a comeback in Spanish takes up what the insult says, and gives it back', () => {
  const es = LINES.es;
  // What of his it takes up, as it is said in the one and in the other.
  const TURNED: Record<string, [insult: string, answer: string]> = {
    park: ['de acampada', 'bajaron la PERSIANA'], coat: ['OVEJA', 'oveja'], plate: ['besugo', 'RETRATO'], hat: ['vivía en ese SOMBRERO', 'Alquilaban tu cabeza'], string: ['vaca', 'vacas'], boot: ['bota', 'bota'],
    head: ['col', 'coles'], school: ['burro', 'burro'], chair: ['toda la gracia', 'se ríen'], clock: ['Sacas a bailar', 'Tú te declaraste'], town: ['VENTA', 'regalaron'], door: ['de visita', 'ni viene'], born: ['Naciste', 'Te trajo a ti']
  };

  it('in every pair of them', () => {
    for (const [verse, [insult, answer]] of Object.entries(TURNED)) {
      expect(es[`tv.${verse}` as LineKey], verse).toContain(insult);
      expect(es[`cv.${verse}` as LineKey], verse).toContain(answer);
    }
  });

  it('and one answer flattens the one excuse, whoever is making it', () => {
    // Whatever it is that is somewhere else, he tells them to take off the one they have on.
    for (const key of ['ex.wallet', 'dex.wallet', 'av.wallet', 'av.wallet2'] as const) expect(es[key], key).toMatch(/pantalón|delantal|mandil/);
    // As many words as he is told there are, and the first of them.
    expect(es['an.pay']).toMatch(/Pago yo\.$/);
    expect(es['dol.prompt2']).toMatch(/dos palabras.*«pago»/);
  });
});

describe('a comeback in Catalan takes up what the insult says, and gives it back', () => {
  const cat = LINES.cat;
  // What of his it takes up, as it is said in the one and in the other.
  const TURNED: Record<string, [insult: string, answer: string]> = {
    park: ['dos bisbes', 'Han tret el cap'], coat: ['XAI', 'Va morir'], plate: ['PEIX', 'el peix'], hat: ['Dalt del teu cap', 'el teu cap'], string: ['una vaca', 'La vaca'], boot: ['bota', 'bota'],
    head: ['una col', 'la col'], school: ['T’han fet', 'et vaig fer'], chair: ['VEDELL', 'Vedell'], clock: ['va dir', 'va mentir'], town: ['PREU', 'regalar'], door: ['Quan truques', 'quan t’ensuma'], born: ['cigonya', 'cigonya']
  };

  it('in every pair of them', () => {
    for (const [verse, [insult, answer]] of Object.entries(TURNED)) {
      expect(cat[`tv.${verse}` as LineKey], verse).toContain(insult);
      expect(cat[`cv.${verse}` as LineKey], verse).toContain(answer);
    }
  });

  it('and one answer flattens the one excuse, whoever is making it', () => {
    for (const key of ['ex.note', 'dex.note', 'av.note', 'av.note2', 'an.note'] as const) expect(cat[key], key).toMatch(/canvi/i);
    // Whatever it is that hinders her, he tells her to take it off.
    for (const key of ['ex.wallet', 'dex.wallet', 'av.wallet', 'av.wallet2'] as const) expect(cat[key], key).toMatch(/pantalons|talons|davantals|genolls/);
    // As many words as he is told there are, and the first of them.
    expect(cat['an.pay']).toMatch(/Pago jo\.$/);
    expect(cat['dol.prompt2']).toMatch(/dues paraules.*«pago»/);
  });
});
