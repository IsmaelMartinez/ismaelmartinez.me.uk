/** Being rude in rhyme to a troll, for his toll and afterwards for the pleasure of it. */
import { describe, expect, it } from 'vitest';
import { BLUNT, VERSES } from '../../src/games/casks/beats';
import { TAUGHT, flyte, hears, programme, retorts } from '../../src/games/casks/bridge';
import { step } from '../../src/games/casks/hints';
import { en, type LineKey } from '../../src/games/casks/lines/en';
import { choices, restore, run, type Story } from '../../src/games/casks/story';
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
        expect(sung.filter(v => v !== 'final' && !four.includes(v as (typeof VERSES)[number]))).toHaveLength(1);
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
    expect(s.duel).toMatchObject({ right: 4, wrong: 2 });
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
      expect(ids.length).toBeLessThanOrEqual(9);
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
    expect(told).toEqual(expect.arrayContaining(['fri.all', 'fri.best', 'prize.word']));
    expect(s.count.best).toBe(VERSES.length + 1);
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
