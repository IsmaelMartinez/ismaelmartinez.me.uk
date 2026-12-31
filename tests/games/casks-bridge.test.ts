/** Being rude in rhyme to a troll, for his toll and afterwards for the pleasure of it. */
import { describe, expect, it } from 'vitest';
import { BLUNT, VERSES } from '../../src/games/casks/beats';
import { ASIDES, BRIDGE_LOSE, ROUNDS, TAUGHT, TEACHERS, flyte, hears, programme, retorts } from '../../src/games/casks/bridge';
import { hint, step } from '../../src/games/casks/hints';
import { en, type LineKey } from '../../src/games/casks/lines/en';
import { es } from '../../src/games/casks/lines/es';
import { cat } from '../../src/games/casks/lines/cat';
import { WRITTEN } from '../../src/games/casks/signs';
import { EXCUSES, choices, handle, restore, run, type Story } from '../../src/games/casks/story';
import { createStanding, verdictOf } from '../../src/games/casks/verdict';
import { pick, play, said, staged as state } from './casks-play';

const EVERY = [...VERSES, ...BLUNT];
const atBridge = (verses: readonly string[], ...flags: ('troll' | 'crossed')[]): Story => {
  const s = state('hill', 'sun', ['cowGone', 'quest', 'hat', 'down', 'sawHill', 'troll', ...flags]);
  s.verses = [...verses];
  return s;
};
/** Plays a bout: the right answer wherever there is one, and otherwise the first thing that is wrong. */
function bout(s: Story): string[] {
  const sung: string[] = [];
  play(s, 'talk', 'troll');
  while (s.talk === 'troll') {
    const now = s.duel.excuse as string;
    sung.push(now);
    pick(s, now === 'final' ? 'wait' : s.verses.includes(now) ? now : 'sorry');
  }
  return sung;
}

describe('Two Casks: the bridge', () => {
  it('has verses of eight feet, whose last words are one of a kind', () => {
    const last = (key: string) => en[key as LineKey].match(/([A-Z]+)!$/)?.[1];
    for (const v of VERSES) {
      expect(last(`tv.${v}`), v).toBeTruthy();
      expect(last(`cv.${v}`), v).toBeTruthy();
      expect(last(`tv.${v}`), v).not.toBe(last(`cv.${v}`));
    }
    expect(new Set(VERSES.flatMap(v => [last(`tv.${v}`), last(`cv.${v}`)])).size).toBe(VERSES.length * 2);
  });

  it('is won with any four of them, after something that he cannot answer, and never sings the same bout twice running', () => {
    for (let i = 0; i < VERSES.length; i++) {
      const four = [0, 1, 4, 6].map(n => VERSES[(i + n) % VERSES.length]);
      const s = atBridge(four);
      let before = '';
      for (let n = 0; n < 12; n++) {
        s.count.bouts = n;
        s.flags.crossed = undefined;
        const sung = bout(s);
        expect(s.flags.crossed, four.join()).toBe(true);
        // One stranger to a bout at the most, until he has been told whose every one of them is.
        expect(sung.filter(v => v !== 'final' && !four.includes(v as (typeof VERSES)[number]))).toHaveLength(n < VERSES.length - four.length ? 1 : 0);
        expect(sung.join()).not.toBe(before);
        before = sung.join();
      }
    }
    // Nor for whoever knows the lot, or nothing at all.
    for (const verses of [VERSES, EVERY, [], ['born']]) {
      const s = atBridge(verses);
      const songs = Array.from({ length: 12 }, (_, n) => ((s.count.bouts = n), programme(s).join()));
      songs.forEach((song, n) => n && expect(song).not.toBe(songs[n - 1]));
      for (const song of songs) expect(new Set(song.split(',')).size).toBe(song.split(',').length);
    }
  });

  it('sings again what he could have answered, so that a slip costs a turn and not the bridge', () => {
    const s = atBridge(['coat', 'school', 'string', 'head']);
    play(s, 'talk', 'troll');
    let slipped = false;
    while (s.duel.excuse !== 'final') {
      const now = s.duel.excuse as string;
      const wrong = !s.verses.includes(now) || !slipped;
      if (s.verses.includes(now)) slipped = true;
      pick(s, wrong ? 'sorry' : now);
      expect(s.talk).toBe('troll');
    }
    expect(s.duel).toMatchObject({ right: 4, wrong: 1 });
  });

  it('takes a wrong answer to heart, and has something else to say about it the next time', () => {
    const s = atBridge(VERSES);
    const miss = (now: string, id: string): LineKey[] => {
      s.talk = 'troll';
      s.duel = { excuse: now as Story['duel']['excuse'], right: 0, wrong: 0, song: [] };
      const beats = flyte(s, id);
      run(s, beats);
      return said(beats);
    };
    expect(miss('coat', 'plate')).toContain('tro.miss.coat.plate');
    expect(miss('coat', 'plate')).toContain('tro.miss.any.plate');
    expect(miss('coat', 'plate')).toContain('tro.miss1');
    expect(miss('coat', 'plate')).toContain('tro.miss2');
    expect(miss('park', 'school')).toContain('tro.miss.any.school');
    // The worst of them comes back to him in front of the other, though it was the last thing that he got wrong.
    s.talk = 'troll';
    s.duel = { excuse: 'door', right: 0, wrong: 2, song: [] };
    const beats = flyte(s, 'head');
    run(s, beats);
    const end = said(beats);
    expect(end).toEqual(expect.arrayContaining(['tro.miss.door.head', 'tro.lost', 'burn.1']));
    expect(end.indexOf('tro.miss.door.head')).toBeLessThan(end.indexOf('tro.lost'));
    expect(hears(s)).toBe(true);
  });

  it('never offers more than can be read, and always the one that rhymes', () => {
    for (const now of VERSES) {
      const s = atBridge(EVERY);
      s.talk = 'troll';
      s.duel = { excuse: now, right: 0, wrong: 0 };
      const ids = retorts(s).map(c => c.id);
      expect(ids).toContain(now);
      expect(ids.length).toBeLessThanOrEqual(8);
      // What has no rhyme is not among those that have, where a rhyme is wanted.
      expect(ids.filter(id => (BLUNT as readonly string[]).includes(id) && !ASIDES.includes(id))).toEqual([]);
      expect(new Set(ids).size).toBe(ids.length);
    }
    // With nothing learnt there are three goes at it, and each is another one.
    const s = atBridge([]);
    play(s, 'talk', 'troll');
    const own = [0, 1, 2].map(() => {
      const [only, ...rest] = choices(s);
      expect(rest).toEqual([]);
      pick(s, only.id);
      return only.line;
    });
    expect(new Set(own).size).toBe(3);
    expect(s.talk).toBeNull();
    expect(s.count.burn).toBe(1);
  });

  it('stops rhyming for whoever has something plain to say, and takes it as an answer once', () => {
    for (const plain of BLUNT) {
      const s = atBridge(['coat', 'school', 'string', plain]);
      s.talk = 'troll';
      s.duel = { excuse: 'string', right: 0, wrong: 0, song: [plain, 'coat', 'school'] };
      expect(pick(s, 'string')).toEqual(expect.arrayContaining(['tro.prose', `tv.${plain}`]));
      expect(step(s).move).toEqual({ say: plain });
      expect(pick(s, plain)).toContain(`tro.yes.${plain}`);
      expect(s.duel.right).toBe(2);
      expect(programme(s)).not.toContain(plain);
    }
  });

  it('is left in the middle of a bout and found there', () => {
    const s = atBridge(['coat', 'school', 'string', 'head']);
    play(s, 'talk', 'troll');
    pick(s, 'coat');
    const back = restore(JSON.stringify(s))!;
    expect(back.talk).toBe('troll');
    expect(back.duel).toEqual(s.duel);
    expect(back.verses).toEqual(s.verses);
    // What somebody taught him before it was put another way is still taught.
    const old = restore(JSON.stringify({ ...s, talk: null, verses: ['cake', 'coat'], asked: ['nuria.insult'] }))!;
    expect(old.verses).toEqual(['coat', 'school']);
    expect(Object.values(TAUGHT).every(v => (EVERY as string[]).includes(v!))).toBe(true);
  });

  it('is done for fun once they have made it up, with the score kept and a prize for the rudest', () => {
    const s = atBridge(EVERY, 'crossed');
    s.asked = ['ramon.sign', 'ramon.goat', 'ramon.call', 'ramon.job'];
    play(s, 'talk', 'troll');
    expect(pick(s, 'bout')).toContain('fri.hello');
    const told: LineKey[] = [];
    for (let i = 0; i < 40 && s.duel.excuse; i++) told.push(...pick(s, s.duel.excuse));
    expect(told).toEqual(expect.arrayContaining(['fri.all', 'fri.best', 'fri.carves', 'prize.word']));
    expect(s.count.best).toBe(ROUNDS);
    expect(s.flags.crossed).toBe(true);
    // Three wrong ones end it without anybody getting wet, and so does having had enough.
    play(s, 'talk', 'troll');
    expect(pick(s, 'bout')).toContain('fri.again');
    const lost = [0, 1, 2].flatMap(() => pick(s, 'sorry'));
    expect(lost).toContain('fri.over');
    expect(lost).not.toContain('fri.best');
    expect(s.count.burn).toBeUndefined();
    expect(s.talk).toBeNull();
    play(s, 'talk', 'troll');
    pick(s, 'bout');
    expect(pick(s, 'enough')).toContain('fri.enough');
    expect(play(s, 'talk', 'goat')).not.toContain('prize.word');
  });

  it('has other words for whoever speaks too soon, or tells him twice that he looks tired', () => {
    const s = atBridge(EVERY);
    s.talk = 'troll';
    s.duel = { excuse: 'final', right: 4, wrong: 0, song: [] };
    expect([0, 1, 2].map(() => pick(s, 'sorry').find(l => l.startsWith('tv.')))).toEqual(['tv.no', 'tv.no2', 'tv.no3']);
    s.duel = { excuse: 'park', right: 0, wrong: 0, song: [] };
    expect([0, 1].map(() => pick(s, 'tired').find(l => l.startsWith('tro.')))).toEqual(['tro.tired', 'tro.tired2']);
  });

  it('sings the goat one of his own the third time, once, and gets what it has been saving', () => {
    const s = atBridge(VERSES.slice(0, 5), 'crossed');
    const heard = [0, 1, 2, 3].map(() => {
      s.talk = 'ramon';
      const lines = pick(s, 'bout');
      while (s.talk) lines.push(...pick(s, s.duel.excuse as string));
      return lines.filter(l => l.startsWith('fri.own'));
    });
    expect(heard).toEqual([[], [], ['fri.own1', 'fri.own2', 'fri.own3'], []]);
  });

  it('asks for nothing that he has not been taught, but one, which costs him nothing and is told whose it is', () => {
    for (const verses of [[], ['coat'], ['coat', 'plate', 'park', 'hat'], VERSES.slice(0, 8), VERSES, EVERY]) {
      const s = atBridge(verses);
      const told = new Set<string>();
      for (let n = 0; n < 30; n++) {
        s.flags.crossed = undefined;
        play(s, 'talk', 'troll');
        let strangers = 0;
        for (let i = 0; i < 40 && s.talk && s.duel.excuse !== 'final'; i++) {
          const now = s.duel.excuse as string;
          const knows = s.verses.includes(now);
          const { wrong } = s.duel;
          const lines = pick(s, knows ? now : 'sorry');
          if (knows) continue;
          strangers++;
          expect(told.has(now)).toBe(false);
          told.add(now);
          expect(lines).toContain(`who.${now}`);
          expect(lines.some(l => l.startsWith('tro.free'))).toBe(true);
          if (s.talk) expect(s.duel.wrong).toBe(wrong);
        }
        expect(strangers).toBeLessThanOrEqual(verses.length ? 1 : BRIDGE_LOSE);
        // Whoever has four of them gets by, and whoever has not gets wet.
        expect(s.duel.excuse === 'final').toBe(verses.length >= 4);
        s.talk = null;
      }
    }
    expect(new Set(TEACHERS.map(([v]) => v))).toEqual(new Set(VERSES));
    // And whoever asks for a hint in front of one is told as much there and then.
    const s = atBridge(['coat']);
    s.talk = 'troll';
    s.duel = { excuse: 'boot', right: 0, wrong: 0, song: [] };
    expect(said(hint(s))).toContain('who.boot');
  });

  it('is four rounds of what he knows when it is for fun, and goes through all of it before any of it comes back', () => {
    for (const n of [4, 8, 13]) {
      const s = atBridge(VERSES.slice(0, n), 'crossed');
      const sung: string[] = [];
      const praise: string[] = [];
      const openings: string[] = [];
      for (let b = 0; b < 6; b++) {
        s.talk = 'ramon';
        openings.push(pick(s, 'bout').find(l => l.startsWith('fri.'))!);
        const round: string[] = [];
        while (s.talk) {
          round.push(s.duel.excuse as string);
          praise.push(...pick(s, s.duel.excuse as string).filter(l => l.startsWith('fri.hit')));
        }
        expect(round).toHaveLength(ROUNDS);
        expect(new Set(round).size).toBe(ROUNDS);
        sung.push(...round);
      }
      expect(new Set(sung.slice(0, Math.ceil(n / ROUNDS) * ROUNDS)).size).toBe(n);
      openings.forEach((line, i) => i && expect(line).not.toBe(openings[i - 1]));
      // Up and up, and never the same twice until he has been to the top of it.
      expect(praise.slice(0, 12)).toEqual(Array.from({ length: 12 }, (_, i) => `fri.hit${i + 1}`));
      praise.forEach((line, i) => i && expect(line).not.toBe(praise[i - 1]));
    }
  });

  it('cuts his best one in the bridge for four out of four, once, as it ends in his language', () => {
    const s = atBridge(VERSES, 'crossed');
    const play4 = () => {
      s.talk = 'ramon';
      const lines = pick(s, 'bout');
      while (s.talk) lines.push(...pick(s, s.duel.excuse as string));
      return lines;
    };
    expect(play4()).toContain('fri.carves');
    const verse = VERSES[s.count.carved - 1];
    expect(s.count[`used.${verse}`]).toBeGreaterThan(0);
    expect(play4()).not.toContain('fri.carves');
    expect(play(restore(JSON.stringify(s))!, 'look', 'bridge')).toEqual([`cv.${verse}`, 'look.carved']);
    for (const { what, lang, text } of WRITTEN.filter(w => w.what.startsWith('c_'))) {
      const line = { en, es, cat }[lang as 'en'][`cv.${what.slice(2)}` as LineKey];
      expect(line.match(/[\p{Lu}]{3,}/gu)!.at(-1), `${lang} ${what}`).toBe(text);
    }
    expect(WRITTEN.filter(w => w.what.startsWith('c_'))).toHaveLength(VERSES.length * 3);
  });

  it('is all written down on the back of the receipt, to be read whenever he likes', () => {
    const s = state('square', 'sun', ['quest', 'troll'], ['receipt']);
    play(s, 'talk', 'hamish');
    expect(pick(s, 'insult')).toContain('note.first');
    if (s.talk) pick(s, 'bye');
    expect(play(s, 'talk', 'band')).not.toContain('note.first');
    const look = () => {
      const beats = handle(s, 'look', 'receipt');
      run(s, beats);
      return beats;
    };
    expect(look().find(b => 'of' in b)).toMatchObject({ line: 'note.back', of: { n: '3', all: String(EVERY.length) } });
    // Whoever stands beside him would not have his be the best one there.
    expect(choices(s).map(c => c.line)).toEqual(expect.arrayContaining(['note.coat', 'note.string', 'note.shut']));
    expect(choices(s)).toHaveLength(4);
    expect(pick(s, 'coat')).toEqual(['cv.coat']);
    expect(s.talk).toBe('notes');
    pick(s, 'bye');
    expect(s.talk).toBeNull();
    expect(said(look())).toEqual(['note.back']);
  });

  it('says of every round whether it was a hit, and keeps the score while it is being told', () => {
    const s = atBridge(['coat', 'school', 'string', 'head']);
    play(s, 'talk', 'troll');
    const standing = createStanding();
    for (let i = 0; i < 20 && s.duel.excuse !== 'final'; i++) {
      const now = s.duel.excuse as string;
      const knows = s.verses.includes(now);
      const { right, wrong } = s.duel;
      const verdicts = new Set<string>();
      let shown = standing(s, null);
      for (const beat of flyte(s, knows ? now : 'sorry')) {
        if ('line' in beat) {
          const v = verdictOf(s, beat.line);
          if (v) verdicts.add(v);
          shown = standing(s, beat.line);
        }
        run(s, [beat]);
      }
      expect([...verdicts]).toEqual([knows ? 'hit' : 'free']);
      expect(shown).toMatchObject({ right: right + Number(knows), wrong });
    }
  });

  it('hears afterwards from whoever lent him something', () => {
    const s = atBridge(VERSES, 'crossed');
    s.place = 'square';
    for (const [id, spot] of [['coat', 'hamish'], ['head', 'tower'], ['string', 'band'], ['hat', 'gull']] as const) {
      s.count[`used.${id}`] = 1;
      const heard = [0, 1, 2, 3, 4, 5].flatMap(() => {
        const lines = play(s, 'talk', spot);
        if (s.talk) pick(s, 'bye');
        return lines;
      });
      expect(heard.filter(l => l === `went.${id}`), id).toHaveLength(1);
    }
  });
});

describe('Two Casks: Quim', () => {
  it('teaches all six in five rounds, with nothing heard twice and nothing to be asked that is known', () => {
    for (let turn = 0; turn < 12; turn++) {
      for (const at of [0, 1]) {
        const s = Object.assign(state('pub', 'sun', ['quest'], ['receipt', 'boot']), { turn });
        play(s, 'talk', 'quim');
        const lines: string[] = [];
        let rounds = 0;
        while (s.talk && rounds < 20) {
          const open = choices(s).filter(c => !['bye', 'pay'].includes(c.id));
          expect(open.some(c => (s.answers as string[]).includes(c.id))).toBe(false);
          lines.push(...pick(s, open[at % open.length].id));
          rounds++;
        }
        expect(rounds).toBe(5);
        expect(s.answers).toHaveLength(EXCUSES.length);
        const once = lines.filter(l => /^(ex|an|duel\.(of|bad|mine))\b/.test(l) && !l.startsWith('an.um'));
        // Each excuse once from whoever has it, and his own go at those that Quim gave him.
        expect(once.filter(l => l.startsWith('an.')).sort()).toEqual(EXCUSES.map(e => `an.${e}`).sort());
        const rest = once.filter(l => l.startsWith('duel.'));
        expect(new Set(rest).size).toBe(rest.length);
      }
    }
  });

  it('is asked over the sink how it went, which costs nothing', () => {
    const s = Object.assign(state('house', 'sun', ['sawHouse', 'crossed']), { talk: 'washing', duel: { excuse: 'note', right: 1, wrong: 1 } }) as Story;
    expect(pick(s, 'how')).toEqual(['ask.washing.how', 'sink.how', 'ex.note']);
    expect(s.duel).toEqual({ excuse: 'note', right: 1, wrong: 1 });
    expect(s.talk).toBe('washing');
  });
});
