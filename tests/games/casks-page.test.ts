/** What the page is told by the rules: how much of the picture is on show, what stays over the replies, how they are laid out, and the first minute. */
import { describe, expect, it } from 'vitest';
import { fetchPast, VIEW } from '../../src/games/casks/later';
import { BLUNT, VERSES } from '../../src/games/casks/beats';
import { riddles, serene } from '../../src/games/casks/ferry';
import { en, type LineKey } from '../../src/games/casks/lines/en';
import { PATIENCE, dawdled, fedUp } from '../../src/games/casks/morning';
import { MANY, asking, laidOut, questionOf, unseen, words } from '../../src/games/casks/question';
import { SPEECH } from '../../src/games/casks/talk';
import { act, begin, choices, createStory, plain, run, type Beat, type Story } from '../../src/games/casks/story';
import { acrossOf, between, cropFor, roomIn, shotOf, type Sight } from '../../src/games/casks/view';
import { seededRng } from '../../src/games/engine/math';
import { EARLY, LATE, said, staged, wander } from './casks-play';

// What is past the bridge comes by itself in the game, and has to be here for this.
await fetchPast();

const sight = (story: Story, more: Partial<Sight> = {}): Sight => ({ story, line: null, cue: null, vision: false, flying: false, led: false, ...more });

describe('Two Casks: the frame round the picture', () => {
  it('shows all of it wherever there is room, and a piece as tall as itself on an upright phone', () => {
    for (const [w, h] of [[640, 360], [1280, 720], [668, 376], [378, 212.6]]) expect(acrossOf(w, h)).toBe(640);
    expect(acrossOf(378, 360)).toBe(378);
    // Whatever the phone, two people and what is between them are in it.
    for (const [w, h] of [[348, 270], [418, 390], [300, 330]]) expect(acrossOf(w, h)).toBeGreaterThanOrEqual(372);
    // And before anything has been laid out there is no telling.
    expect(acrossOf(0, 0)).toBe(640);
  });

  it('is not measured by what the last frame left of the canvas, or a phone turned on its side keeps its upright zoom', () => {
    // As on a phone on its side: 588 wide, and as tall as the canvas in it, which is 16 by 9 of its own width.
    const picture = { style: { width: '169.312%', height: 'auto' } };
    const frame = {
      clientWidth: 588,
      get clientHeight() {
        return (588 * (parseFloat(picture.style.width) || 100) * 9) / 1600;
      },
    };
    expect(roomIn(frame, picture)).toBe(640);
    expect(picture.style).toEqual({ width: '', height: '' });
  });

  it('keeps him in it wherever he is, and never goes past the edge of the picture', () => {
    for (let x = 0; x <= 640; x += 20) {
      const crop = cropFor(null, 380, 1000 + x, 1000);
      expect(crop).toBeGreaterThanOrEqual(0);
      expect(crop + 380).toBeLessThanOrEqual(640);
      expect(x).toBeGreaterThanOrEqual(crop);
      expect(x).toBeLessThanOrEqual(crop + 380);
    }
  });

  it('draws back for whatever is made for the whole width of it', () => {
    const s = staged('butcher', 'sun', ['aired']);
    expect(shotOf(sight(s))).toBeNull();
    expect(shotOf(sight(s, { line: 'crumb.half' }))).toBe('all');
    expect(shotOf(sight(staged('harbour', 'sun', []), { line: 'case.ticket' }))).toBe('all');
    expect(shotOf(sight(staged('still', 'sun', ['angels']), { line: 'drink.pause' }))).toBe('all');
    expect(shotOf(sight(Object.assign(staged('pub', 'sun', []), { night: 'captain' })))).toBe('all');
    // On the ferry everybody and everything is in the middle of it, so there is no need to.
    const aboard = shotOf(sight(staged('deck', 'sun', [])));
    const from = cropFor(aboard, 372, 250, 0);
    expect(from).toBeLessThan(200);
    expect(from + 372).toBeGreaterThan(540);
    // Until somebody shouts from the quay, who is in the telescope, and he is at the other end of it.
    const shouts = cropFor(shotOf(sight(staged('deck', 'sun', []), { line: 'bye.plumber' })), 372, 250, 0);
    expect(shouts).toBeLessThan(VIEW.x - VIEW.r);
    expect(shouts + 372).toBeGreaterThan(300);
  });

  it('has two people in it if there is any way of having both', () => {
    expect(between(400, 600, 380)).toBe(500);
    expect(between(400, 900, 380)).toBeNull();
  });
});

describe('Two Casks: what is over the replies', () => {
  it('has a question there every time he is waited for, whatever he has been doing', () => {
    const bare = new Set<string>();
    const met = new Set<string>();
    const places = ['harbour', 'pub', 'square', 'hill', 'house', 'still', 'butcher', 'night', 'wreck'] as const;
    for (let i = 0; i < 180; i++) {
      const s = i % 3 === 0 ? createStory() : staged(places[i % 9], 'sun', i % 3 === 1 ? EARLY.filter(f => f !== 'waltz') : LATE.filter((_, j) => (i * j) % 7));
      if (i % 5 === 0 && s.place !== 'night') s.items = ['bread', 'tomato', 'boot'];
      if (i % 3 === 1) s.asked.push('captain.night');
      let heard: LineKey | null = null;
      let from = s.talk;
      const told: { who: 'paco'; line: LineKey }[] = [];
      const settle = () => {
        heard = questionOf(told.splice(0), from, s.talk, heard);
        from = s.talk;
        if (!s.talk) return;
        met.add(s.talk);
        const put = asking(s, heard);
        if (!put || !words(en[put.line]).trim()) bare.add(s.talk);
      };
      wander(s, seededRng(i * 104729 + 1), 240, (beats: Beat[]) => {
        settle();
        for (const b of beats) if ('line' in b) told.push(b as { who: 'paco'; line: LineKey });
      });
    }
    expect([...bare]).toEqual([]);
    for (const who of ['donkey', 'tomato', 'captain', 'mum', 'avia', 'troll'] as const) expect(met, who).toContain(who);
    expect(met.size).toBeGreaterThan(18);
  }, 60_000);

  it('keeps what he asks himself, whoever makes a noise after it, and whatever Fernando hints', () => {
    const lead = [{ who: 'donkey', line: 'nt.no.look' }, { who: 'fernando', line: 'nt.dance.who' }] as unknown as Parameters<typeof questionOf>[0];
    expect(questionOf(lead, null, 'lead', null)).toBe('nt.dance.who');
    const lid = [{ who: 'fernando', line: 'nt.lid.what' }, { who: 'donkey', line: 'nt.dance.who' }] as unknown as Parameters<typeof questionOf>[0];
    expect(questionOf(lid, null, 'lid', null)).toBe('nt.lid.what');
    expect(questionOf([{ who: 'fernando', line: 'nobody.me' }], 'captain', 'captain', 'cap.ask')).toBe('cap.ask');
    expect(questionOf([{ who: 'paco', line: 'donkey.shall' }], null, 'donkey', null)).toBe('donkey.shall');
  });

  it('leaves out what somebody did as they said it', () => {
    expect(words(en['cap.ask'])).toMatch(/\?$/);
    expect(words('(He whispers.) Come in.')).toBe('Come in.');
    expect(words('(Nothing.)')).toBe('(Nothing.)');
  });

  it('puts the newest first with his mother, folds away the old, and loses none of it', () => {
    const s = Object.assign(staged('harbour', 'sun', [...LATE]), { talk: 'mum' });
    const all = choices(s);
    expect(all.length).toBeGreaterThan(MANY);
    const { list, away } = laidOut('mum', all, false);
    expect(list.length + 1).toBe(MANY);
    expect(list.at(-1)!.id).toBe('bye');
    expect(list[0]).toBe(all.at(-2));
    expect(list.length + away).toBe(all.length);
    const opened = laidOut('mum', all, true);
    expect(opened.away).toBe(0);
    expect(new Set(opened.list)).toEqual(new Set(all));
    expect(opened.list.slice(0, MANY - 2)).toEqual(list.slice(0, MANY - 2));
  });
});

describe('Two Casks: the first minute', () => {
  const woken = (): Story => {
    const s = createStory();
    run(s, begin());
    return s;
  };
  const tries = (s: Story, spot: 'sea' | 'chair'): Beat[] => {
    const beats = dawdled(s, act(s, 'look', spot));
    run(s, beats);
    return beats;
  };

  it('has somebody speak up after a few things tried in the fog, once', () => {
    const s = woken();
    for (let i = 1; i < PATIENCE; i++) expect(said(tries(s, i % 2 ? 'sea' : 'chair'))).not.toContain('push.fog');
    const list = said(tries(s, 'sea'));
    expect(list.slice(-1)).toEqual(['push.fog']);
    // Nobody hears a voice in his head without being told whose it is.
    expect(list).toContain('nobody.me');
    for (let i = 0; i < 9; i++) expect(said(tries(s, 'chair'))).not.toContain('push.fog');
  });

  it('takes a plain tap on the fog for a complaint, once he has looked at it or been told', () => {
    const s = woken();
    expect(plain('sky', s)).toBe('look');
    run(s, dawdled(s, act(s, plain('sky', s), 'sky')));
    expect(fedUp(s)).toBe(true);
    expect(plain('sky', s)).toBe('moan');
    run(s, dawdled(s, act(s, plain('sky', s), 'sky')));
    expect(s.weather).toBe('sun');
    expect(plain('sky', s)).toBe('look');
  });

  it('says nothing to anybody who found it alone', () => {
    const s = woken();
    run(s, dawdled(s, act(s, 'moan', 'sky')));
    for (let i = 0; i < 12; i++) expect(said(tries(s, 'sea'))).not.toContain('push.fog');
  });

  it('reads him the notice on the door of the pub the first time, whichever way round he comes to it', () => {
    const early = staged('harbour', 'sun', ['cowGone', 'quest'], ['boot']);
    expect(said(act(early, 'use', 'door')).slice(0, 2)).toEqual(['door.rule', 'door.boot']);
    const late = staged('harbour', 'sun', ['cowGone', 'quest'], []);
    run(late, act(late, 'use', 'door'));
    late.items.push('boot');
    expect(said(act(late, 'use', 'door'))).not.toContain('door.rule');
  });
});

describe('Two Casks: what is under the picture', () => {
  it('counts what is still to be seen, and not what is all but in sight', () => {
    const rows = [40, 80, 120, 160, 200].map(bottom => ({ bottom }));
    expect(unseen(rows, 120)).toBe(2);
    expect(unseen(rows, 118)).toBe(2);
    expect(unseen(rows, 100)).toBe(3);
    expect(unseen(rows, 400)).toBe(0);
  });

  it('lets him have one try at complaining while the sun goes down, and never in the day', () => {
    const s = staged('deck', 'sun', []);
    expect(serene(s, 'sail.dontknow').map(b => 'line' in b && b.line)).toEqual(['sail.fine']);
    expect(serene(s, null)).toEqual([]);
    expect(serene(staged('harbour', 'sun', []), 'sail.dontknow')).toEqual([]);
  });

  it('says who has the last of his speech and the last of the rude things, and never while he has hardly begun', () => {
    const s = staged('harbour', 'sun', []);
    expect(riddles(s).filter(l => /speech\.|^who\./.test(l))).toEqual([]);
    for (const who of SPEECH) {
      s.asked = SPEECH.filter(w => w !== who).map(w => `${w}.speech`);
      expect(riddles(s)[0]).toBe(`ui.open.speech.${who}`);
    }
    s.verses = [...VERSES, ...BLUNT].slice(0, -1) as Story['verses'];
    expect(riddles(s).slice(0, 2).some(l => l.startsWith('who.'))).toBe(true);
  });
});
