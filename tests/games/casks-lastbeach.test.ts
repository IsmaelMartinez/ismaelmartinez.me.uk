import { describe, it, expect } from 'vitest';
import { seededRng } from '../../src/games/engine/math';
import { hint, step } from '../../src/games/casks/hints';
import { LEFT_OUT, POCKETS, awake, midway, resumed } from '../../src/games/casks/lastbeach';
import { smudgeOf } from '../../src/games/casks/people';
import { moonOf } from '../../src/games/casks/lastbeach-art';
import { en, type LineKey } from '../../src/games/casks/lines/en';
import { ENTRY, HEADS, PLACES, spotIn, type Spot } from '../../src/games/casks/places';
import { VERBS, act, choices, choose, combine, handle, plain, restore, run, visible, type Flag, type Item, type Story } from '../../src/games/casks/story';
import { SINK_WIN } from '../../src/games/casks/uphill';
import { flat, follow, join, lastBeach, pick, play, said, staged, wander } from './casks-play';

/** At the sink, with everything won but the last plate. */
const DINED: Flag[] = ['cowGone', 'quest', 'bill', 'hat', 'pancetta', 'down', 'sawHarbour', 'sawPub', 'sawSquare', 'sawHill', 'sawStill', 'sawHouse', 'crossed', 'troll', 'angels', 'sent', 'given', 'pegged'];
const MOON_NEAR = (line: LineKey, near = false): string => JSON.stringify(moonOf(line, 9, false, near));
const DAYTIME: Item[] = ['full', 'boot', 'empty', 'cloth', 'tenner', 'button'];

/** Washes up, by what is said to him, and answers what was heard. */
function washUp(): { s: Story; heard: string[] } {
  const s = staged('house', 'wind', DINED, DAYTIME);
  s.asked.push('avia.table');
  play(s, 'talk', 'avia');
  let heard: string[] = [];
  for (let i = 0; i < SINK_WIN; i++) heard = pick(s, flat(s));
  return { s, heard };
}

describe("Two Casks: Fernando's turn", () => {
  it('plays from his face in a glass to the one thing he cannot explain', () => {
    const { s, heard } = washUp();
    const seen = heard.indexOf('sink.fernando');
    expect(heard.slice(seen)).toEqual(['sink.fernando', 'nt.card', 'nt.hush', 'donkey.says', 'nt.nobody', 'nt.head', 'donkey.says', 'nt.easy', 'nt.list']);
    expect(s.place).toBe('night');
    const his = [...s.pockets!];
    expect(his).toEqual(expect.arrayContaining<Item>(['full', 'tenner']));
    expect(s.items).toEqual([...POCKETS]);
    for (const spot of ['tin', 'towel'] as Spot[]) expect(visible(s)).not.toContain(spot);

    // Nothing is left on that beach uncovered for long, and there is always another.
    expect(play(s, 'use', 'dry', 'tin')).toEqual(['nt.tin.down', 'gull.says', 'nt.tin.gone', 'nt.tin.two']);
    expect(s.items).toContain('tin');
    // A cow is asked, and she is asked properly, and there has to be something to lie on.
    expect(play(s, 'moan', 'cow')).toEqual(['nt.praise.cow', 'cow.moo', 'nt.cow.nobed']);
    play(s, 'use', 'dry', 'towel');
    expect(visible(s)).toContain('towel');
    expect(visible(s)).not.toContain('dry');
    expect(play(s, 'moan', 'cow')).toContain('nt.cow.wait');
    expect(play(s, 'use', 'towel', 'tin')).toEqual(['nt.tin.tuck', 'gull.says', 'nt.tin.corner', 'nt.tin.heavy']);
    const from = spotIn(s, 'cow').box[0];
    expect(play(s, 'moan', 'cow')).toEqual(['nt.cow.waiting', 'nt.cow.thinks', 'nt.cow.down', 'nt.cow.rain', 'nt.window']);
    // She is where Paco will find her.
    expect(spotIn(s, 'cow').box[0]).toBeLessThan(from);
    expect(Math.abs(spotIn(s, 'cow').box[0] - PLACES.beach.cow!.box[0])).toBeLessThan(40);

    // The post: the promises want a warning with them, the sea wants none of it, and the crab wants to be introduced.
    expect(play(s, 'use', 'sea', 'bottle')).toEqual(['nt.warn']);
    join(s, 'bottle', 'letter');
    expect(s.items).toContain('message');
    expect(s.items).not.toContain('letter');
    expect(play(s, 'give', 'crab', 'message')).toEqual(['nt.crab.first']);
    expect(play(s, 'use', 'sea', 'message')).toEqual(['nt.sea.kiss', 'nt.sea.off', 'nt.sea.back1', 'nt.sea.shy1']);
    expect(play(s, 'use', 'sea', 'message')).toEqual(['nt.sea.back2', 'nt.sea.shy2']);
    expect(play(s, 'use', 'sea', 'message')).toEqual(['nt.sea.back3', 'nt.sea.shy3']);
    expect(play(s, 'give', 'crab', 'message')).toEqual(['nt.crab.no', 'nt.crab.polite']);
    play(s, 'moan', 'crab');
    expect(play(s, 'give', 'crab', 'message')).toEqual(['nt.crab.has', 'nt.crab.hold', 'nt.crab.thistle', 'nt.crab.love']);

    // Somebody has to lead, and it is not him.
    expect(play(s, 'talk', 'donkey').at(-1)).toBe('nt.dance.who');
    pick(s, 'lead');
    pick(s, 'none');
    expect(s.talk).toBe('lead');
    expect(s.flags.waltzed).toBeUndefined();
    expect(pick(s, 'led')).toEqual(['ask.lead.led', 'nt.lead.led', 'nt.lead.three', 'nt.lead.unsure', 'nt.lead.shoe', 'nt.lead.word', 'nt.lead.wink']);

    // Two of the three things one may say to a man in the morning do not stay where they are put.
    expect(play(s, 'use', 'empty', 'paint')).toEqual(['nt.paint.empty']);
    play(s, 'use', 'full', 'paint');
    expect(pick(s, 'sorry')).toContain('nt.lid.sorry');
    expect(pick(s, 'drink')).toContain('nt.lid.drink');
    expect(s.items).toContain('paint');
    expect(s.talk).toBe('lid');
    pick(s, 'notyet');
    expect(s.items).toEqual(['receipt', 'button']);
  });

  it('puts out the moon, and then the host, and gives the trousers back', () => {
    const { s } = washUp();
    const his = [...s.pockets!];
    expect(play(s, 'moan', 'sky')).toEqual(['nt.sky.size', 'nt.sky.nearer', 'nt.sky.stay']);
    // Nobody goes to bed while there is anybody up.
    expect(play(s, 'use', 'hollow')).toEqual(['nt.use.hollow']);
    play(s, 'use', 'dry', 'towel');
    play(s, 'use', 'towel', 'tin');
    play(s, 'moan', 'cow');
    join(s, 'letter', 'bottle');
    play(s, 'use', 'sea', 'message');
    play(s, 'moan', 'crab');
    play(s, 'give', 'crab', 'message');
    play(s, 'talk', 'donkey');
    pick(s, 'led');
    play(s, 'use', 'full', 'paint');
    // Whichever is the last of them, it is said that it was.
    expect(pick(s, 'notyet')).toEqual(['ask.lid.notyet', 'nt.lid.stays', 'donkey.says', 'nt.lid.never', 'nt.all']);
    expect(s.items).toEqual(['receipt', 'button']);
    expect(play(s, 'moan', 'sky')).toEqual(['nt.sky.face', 'nt.sky.blush', 'nt.sky.more', 'nt.sky.fog', 'nt.sky.blanket']);
    const last = play(s, 'use', 'hollow');
    expect(last.slice(0, 5)).toEqual(['nt.bed.who', 'donkey.says', 'nt.bed.none', 'nt.bed.looks', 'nt.bed.me']);
    expect(last.slice(-6)).toEqual(['nt.end.purpose', 'nt.end.all', 'nt.end.head', 'nt.end.nearly', 'nt.end.casks', 'nt.end.why']);
    expect(s.place).toBe('house');
    expect(s.items).toEqual(his);
    expect(s.pockets).toBeNull();
    expect(s.flags).toMatchObject({ washed: true, slept: true });
  });

  it('leaves for the morning exactly what the morning has', () => {
    // The words on the lid, the bird's one word, and a cow that gets up for rain.
    expect(en['ask.lid.notyet']).toContain('NOT YET');
    expect(en['look.full']).toContain('NOT YET');
    for (const spot of ['cow', 'crab', 'towel', 'hollow'] as const) expect(PLACES.night[spot], spot).toBeDefined();
    for (const spot of ['crab', 'towel', 'full', 'empty', 'gull', 'trumpet', 'thistle'] as const) expect(PLACES.night[spot]!.box, spot).toEqual(PLACES.beach[spot]!.box);
  });

  it('can be left, closed and come back to at any moment, and always be finished', () => {
    for (let seed = 1; seed <= 100; seed++) {
      let { s } = washUp();
      const his = [...s.pockets!];
      const rng = seededRng(seed * 7919);
      for (let part = 0; part < 4 && s.place === 'night'; part++) {
        for (let i = 0; i < seed && s.place === 'night'; i++) wander(s, rng, 1);
        if (s.place !== 'night') break;
        s = restore(JSON.stringify(s))!;
        expect(s, `seed ${seed}`).not.toBeNull();
        expect(s.pockets).toEqual(his);
      }
      if (s.place === 'night') {
        lastBeach(s);
        expect(s.items).toEqual(his);
      }
      expect(s.flags.slept, `seed ${seed}`).toBe(true);
      for (const item of ['bottle', 'letter', 'message', 'paint'] as Item[]) expect(s.items).not.toContain(item);
    }
  });

  it('has a light on for everybody who is still up, and puts one out as each is seen to', () => {
    const { s } = washUp();
    expect(awake(s)).toBe(4);
    play(s, 'use', 'dry', 'towel');
    play(s, 'use', 'towel', 'tin');
    expect(awake(s)).toBe(4);
    expect(play(s, 'moan', 'cow').at(-1)).toBe('nt.window');
    expect(awake(s)).toBe(3);
    // It is shown once and not told again.
    play(s, 'talk', 'donkey');
    expect(pick(s, 'led')).not.toContain('nt.window');
    expect(awake(s)).toBe(2);
  });

  it('lets a crab that has been praised open up, and hand back whatever is not a letter', () => {
    const { s } = washUp();
    expect(play(s, 'give', 'crab', 'tin')).not.toContain('nt.crab.tries');
    play(s, 'moan', 'crab');
    expect(play(s, 'give', 'crab', 'tin')).toEqual(['nt.crab.tries', 'nt.crab.notit']);
    expect(play(s, 'give', 'crab', 'towel')).toEqual(['nt.crab.tries', 'nt.crab.notit2']);
    expect(s.items).toEqual(expect.arrayContaining<Item>(['tin', 'towel']));
    expect(play(s, 'give', 'crab', 'button')).toEqual(['nt.count.lend', 'nt.count.four', 'nt.count.back']);
    expect(play(s, 'give', 'crab', 'button')).toEqual(['nt.count.again', 'nt.count.sorry']);
    expect(s.items).toContain('button');
  });

  it('has something else to say to the moon each time, and goes over it for none of it', () => {
    const { s } = washUp();
    const first = play(s, 'moan', 'sky');
    const later = [1, 2, 3].map(() => play(s, 'moan', 'sky').join());
    expect(new Set([first.join(), ...later]).size).toBe(4);
    // Having come nearer she stays there, whoever else is talking.
    for (const line of ['nt.easy', 'nt.dance.who', 'nt.sky.later'] as const) expect(MOON_NEAR(line, true), line).toBe(MOON_NEAR('nt.sky.stay'));
  });

  it('goes on from where a long scene had got to, whichever line it was closed at', () => {
    const sink = staged('house', 'wind', DINED, DAYTIME);
    sink.asked.push('avia.table');
    play(sink, 'talk', 'avia');
    for (let i = 0; i < SINK_WIN - 1; i++) pick(sink, flat(sink));
    const beats = choose(sink, flat(sink));
    let some = 0;
    for (let n = 1; n < beats.length; n++) {
      const s = structuredClone(sink);
      run(s, beats.slice(0, n));
      if (!midway(s)) continue;
      some++;
      const back = restore(JSON.stringify(s))!;
      const rest = said(resumed(back));
      run(back, resumed(back));
      expect(back.place, `${n}`).toBe('night');
      expect(midway(back), `${n}`).toBe(false);
      // Nothing is told twice that had been over before he left.
      expect(rest.length).toBeLessThan(said(beats).length);
    }
    expect(some).toBeGreaterThan(0);
  });

  it('stands him clear of the donkey, whose head was under his words', () => {
    const [bx, , bw] = PLACES.night.donkey!.box;
    for (const spot of ['donkey', 'empty', 'full'] as const) {
      const at = PLACES.night[spot]!.stand[0];
      expect(at < bx || at > bx + bw, spot).toBe(true);
    }
  });

  it('leaves what he thought of first on the cask, under what he settled on', () => {
    const { s } = washUp();
    play(s, 'use', 'full', 'paint');
    expect(smudgeOf(s)).toBe(0);
    pick(s, 'sorry');
    pick(s, 'drink');
    pick(s, 'notyet');
    expect(smudgeOf(restore(JSON.stringify(s))!)).toBe(3);
    const day = Object.assign(staged('beach', 'sun', ['slept'], ['full']), { asked: ['lid.sorry'] });
    expect(said(handle(day, 'look', 'full'))).toContain('item.full.so');
  });

  it('comes back to the middle of a question, and never without his trousers', () => {
    const { s } = washUp();
    play(s, 'talk', 'donkey');
    const back = restore(JSON.stringify(s))!;
    expect(back.talk).toBe('lead');
    expect(choices(back).map(c => c.id)).toEqual(['lead', 'none', 'led']);
    // A save that has lost them is no save at all, and one that has lost what he was to put out has it again.
    expect(restore(JSON.stringify({ ...s, pockets: undefined }))).toBeNull();
    expect(restore(JSON.stringify({ ...s, talk: null, items: [] }))!.items).toEqual([...POCKETS]);
  });

  it('can be found by asking the donkey and nothing else', () => {
    const { s } = washUp();
    const given = new Set<string>();
    for (let i = 0; i < 30 && s.place === 'night'; i++) {
      for (let asked = 0; asked < 2; asked++) {
        const beats = hint(s);
        said(beats).forEach(line => given.add(line));
        run(s, beats);
      }
      follow(s, step(s).move);
    }
    expect(s.flags.slept).toBe(true);
    for (const id of ['nTin', 'nCow', 'nLetter', 'nSea', 'nCrab', 'nDance', 'nLid', 'nSky', 'nBed']) for (const which of ['', '2']) expect([...given]).toContain(`hint.${id}${which}`);
  });

  it('answers to everything done to anything, whatever is out already', () => {
    for (let done = 0; done <= LEFT_OUT.length; done++) {
      const { s } = washUp();
      for (const f of LEFT_OUT.slice(0, done)) s.flags[f] = true;
      for (const spot of visible(s)) {
        for (const verb of VERBS) expect(act(structuredClone(s), verb, spot).length, `${verb} ${spot}`).toBeGreaterThan(0);
        for (const item of s.items) expect(act(structuredClone(s), 'use', spot, item).length, `${item} ${spot}`).toBeGreaterThan(0);
      }
      for (const one of s.items) {
        for (const verb of VERBS) expect(handle(structuredClone(s), verb, one).length).toBeGreaterThan(0);
        for (const two of s.items) if (one !== two) expect(combine(structuredClone(s), one, two).length).toBeGreaterThan(0);
      }
    }
  });

  it('has room for a thumb on everything, a way in and a head for everybody who speaks', () => {
    const { s } = washUp();
    for (const spot of Object.keys(PLACES.night) as Spot[]) expect(PLACES.night[spot]!.box[2], spot).toBeGreaterThanOrEqual(40);
    for (const who of ['donkey', 'gull', 'cow', 'crab'] as const) expect(HEADS.night[who], who).toBeDefined();
    expect(ENTRY.night.house).toBeDefined();
    expect(plain('donkey', s)).toBe('talk');
    expect(choose(s, 'anything')).toEqual([]);
  });
});
