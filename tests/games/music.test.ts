import { describe, it, expect } from 'vitest';
import { pitch, p } from '../../src/games/engine/pitch';
import { scoreSeconds, type GameAudioOptions, type MusicProfile, type Note, type Track } from '../../src/games/engine/audio';
import {
  PASS_FLOOR_SECONDS,
  barRhythms,
  failedGates,
  MIN_INSTRUMENT_DISTANCE,
  instrumentDistance,
  instrumentSignature,
  leadIndex,
  lowestVoiceIndex,
  passLine,
  passSecondsAtFastest,
  sceneProfile,
  sceneScore,
  seamArrivals,
  unsyncopatedWindows
} from './music-gates';
import { SNAKE_MUSIC } from '../../src/games/snake/music';
import { CASCADE_MUSIC, BASE_TEMPO } from '../../src/games/cascade/music';
import {
  FOOTBALL_MUSIC,
  BASE_TEMPO as FOOTBALL_BASE_TEMPO
} from '../../src/games/football/music';
import { TOWERDEFENSE_MUSIC } from '../../src/games/towerdefense/music';
import { SYNDICATE_MUSIC } from '../../src/games/syndicate/music';
import { PARK_MUSIC, ENDINGS as PARK_ENDINGS } from '../../src/games/park/music';

/**
 * Every cabinet's score, discovered rather than listed.
 *
 * The invariants below are only worth having if they cover a cabinet nobody
 * remembered to enrol, so the modules are found by glob and imported eagerly.
 * That import is load-bearing twice over: the scores are module-level
 * constants built from `pitch()` calls, which throw on a bad note name, so
 * merely pulling every `music.ts` into this suite is what turns a typo from a
 * dead cabinet page in production into a failure here. Nothing else catches
 * it — the build bundles these modules without ever running them.
 */
const MODULES = import.meta.glob('../../src/games/*/music.ts', { eager: true }) as Record<
  string,
  Record<string, unknown>
>;

function isScore(value: unknown): value is GameAudioOptions {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as GameAudioOptions).tracks)
  );
}

/** The directory a score module sits in, which is the cabinet's name. */
const cabinetOf = (path: string): string => path.split('/').at(-2) as string;

/**
 * Every score every module exports, with the module's profile. The profile is
 * found by its export name, `MUSIC_PROFILE`, which every score module carries
 * beside its `GameAudioOptions`. A cabinet with one score is named after its
 * directory; one with several (Critter Rescue's four acts) gets an entry per
 * score, named `cabinet/EXPORT`, so no score it plays escapes the gates.
 */
const DISCOVERED: { name: string; cabinet: string; music: GameAudioOptions; profile: MusicProfile }[] =
  Object.entries(MODULES)
    .flatMap(([path, mod]) => {
      const scores = Object.entries(mod).filter(([, value]) => isScore(value));
      return scores.map(([exported, music]) => ({
        name: scores.length > 1 ? `${cabinetOf(path)}/${exported}` : cabinetOf(path),
        cabinet: cabinetOf(path),
        music: music as GameAudioOptions,
        profile: mod.MUSIC_PROFILE as MusicProfile
      }));
    })
    .sort((a, b) => a.name.localeCompare(b.name));

/**
 * The loop length each cabinet had before the 2026-08-14 music round, whose
 * brief was "at least double the length". The exact beat count that round set
 * is no longer pinned: round 2's floor is in seconds (`PASS_FLOOR_SECONDS`, at
 * the fastest tempo) and every rescore would otherwise have to edit one shared
 * table. The old figure stays as a floor in beats because it is the only
 * length guard on a cabinet whose `gatePending` still switches the seconds
 * floor off, so a score cannot be quietly trimmed back while it waits.
 *
 * Unlike the invariants, this table cannot be derived — but a cabinet missing
 * from it is caught below rather than silently skipped.
 */
const WAS_BEATS: Record<string, number> = {
  snake: 8,
  cascade: 14,
  tanks: 8,
  city: 16,
  lemmings: 16,
  towerdefense: 16,
  park: 24,
  syndicate: 16,
  // PRIME TIME is new (2026-10) and had no earlier loop; 16 is the floor most of its generation carried.
  primetime: 16,
  // HOTFIX is new (2026-11) and had no earlier loop either.
  hotfix: 16,
  // The Grand Prix is new (2026-12) and had no earlier loop either.
  grandprix: 16,
  // Football is the one cabinet whose "before" was not a single loop length.
  // It predated the round with its score inline in `game.ts` and its voices
  // running 11, 8 and 8 beats — lines that never realigned, which is the bug
  // the equal-length invariant below exists to catch. 11 is the longest of the
  // three, so it is both the honest reading of how much music there was and
  // the strictest bar for the doubling assertion.
  football: 11
};

/** Total length of one pass through a voice's looping line, in beats. */
function trackBeats(melody: { beats: number }[]): number {
  return melody.reduce((sum, n) => sum + n.beats, 0);
}

/**
 * The blocks a score is built from, each one line per track: a score without
 * a form is one block, its tracks' melodies, and one with a form is its intro
 * and each of its sections. Every invariant on lines is checked per block.
 */
function blocks(music: GameAudioOptions): { label: string; lines: Note[][] }[] {
  if (!music.form) return [{ label: 'loop', lines: music.tracks.map(t => t.melody ?? []) }];
  const { intro, sections } = music.form;
  return [
    ...(intro ? [{ label: 'intro', lines: intro }] : []),
    ...Object.entries(sections).map(([label, lines]) => ({ label, lines }))
  ];
}

/**
 * The blocks whose lines do not all last the same number of beats, or that do
 * not give every track a line. The voices share a clock, so inside a block
 * unequal lengths do not drift and recover, they slide; a form re-aligns its
 * voices at each section boundary, but a short line still leaves a hole at
 * the end of its section.
 */
function unequalBlocks(music: GameAudioOptions): string[] {
  return blocks(music)
    .filter(({ lines }) => {
      if (lines.length !== music.tracks.length) return true;
      const first = trackBeats(lines[0]);
      return lines.some(line => Math.abs(trackBeats(line) - first) > 1e-6);
    })
    .map(b => b.label);
}

/** One pass of a score's loop in beats, intro and rests left out. At 60 bpm a beat is a second. */
function passBeats(music: GameAudioOptions): number {
  return scoreSeconds(music, 60).pass;
}

describe('pitch', () => {
  it('anchors on A4 = 440 Hz and doubles every octave', () => {
    expect(pitch('A4')).toBe(440);
    expect(pitch('A5')).toBeCloseTo(880, 6);
    expect(pitch('A3')).toBeCloseTo(220, 6);
    expect(pitch('A0')).toBeCloseTo(27.5, 6);
  });

  it('places the naturals at equal temperament', () => {
    expect(pitch('C4')).toBeCloseTo(261.63, 2);
    expect(pitch('E4')).toBeCloseTo(329.63, 2);
    expect(pitch('G4')).toBeCloseTo(392.0, 2);
    expect(pitch('B4')).toBeCloseTo(493.88, 2);
    // The C above middle C, i.e. the octave boundary is between B and C.
    expect(pitch('C5')).toBeCloseTo(523.25, 2);
  });

  it('treats a sharp and its enharmonic flat as the same pitch', () => {
    expect(pitch('A#3')).toBeCloseTo(pitch('Bb3'), 6);
    expect(pitch('D#5')).toBeCloseTo(pitch('Eb5'), 6);
    // A semitone up from A4 is the twelfth root of two.
    expect(pitch('A#4') / pitch('A4')).toBeCloseTo(Math.pow(2, 1 / 12), 6);
  });

  it('throws on an unparseable name rather than returning a silent fallback', () => {
    // These are authored constants evaluated at module load: a typo must fail
    // the build and this suite, not ship as a wrong or missing note.
    expect(() => pitch('H4')).toThrow();
    expect(() => pitch('C')).toThrow();
    expect(() => pitch('')).toThrow();
    expect(() => pitch('C4x')).toThrow();
    expect(() => pitch('Cb#4')).toThrow();
  });

  it('exports p as the same function, for terse score authoring', () => {
    expect(p).toBe(pitch);
    expect(p('C5')).toBe(pitch('C5'));
  });
});

describe('the arcade scores', () => {
  it('finds a score module for every cabinet, and expectations for every score', () => {
    // Guards the discovery itself: if the glob stopped matching, every
    // it.each below would vacuously pass over an empty list.
    expect(DISCOVERED.length).toBeGreaterThan(0);
    for (const path of Object.keys(MODULES)) {
      const cabinet = cabinetOf(path);
      expect(DISCOVERED.some(d => d.cabinet === cabinet), `${cabinet}/music.ts exports no GameAudioOptions`).toBe(true);
      expect(WAS_BEATS[cabinet], `${cabinet} has no entry in WAS_BEATS`).toBeDefined();
    }
  });

  it.each(DISCOVERED)('$name loops every voice at the same length, in every section', ({ music }) => {
    // The voices advance on independent cursors, so unequal lengths do not
    // desynchronise gradually — they slide permanently. A lead of 25 beats over
    // a bass of 24 puts the tune's downbeat on a different bass note every time
    // round, which sounds like a mistake long before anyone can name it.
    expect(unequalBlocks(music)).toEqual([]);
  });

  it.each(DISCOVERED)('$name is at least twice the length it was', ({ cabinet, music }) => {
    expect(passBeats(music)).toBeGreaterThanOrEqual(WAS_BEATS[cabinet] * 2);
  });

  it.each(DISCOVERED)('$name has a playable tempo and at least two voices, or one where its brief is a buzzer', ({ cabinet, music }) => {
    expect(music.tempo).toBeGreaterThan(0);
    expect(Number.isFinite(music.tempo)).toBe(true);
    // ADR 003's round 3 amendment lets a brief argue for fewer voices; only Snake's single buzzer does.
    expect(music.tracks.length).toBeGreaterThanOrEqual(cabinet === 'snake' ? 1 : 2);
  });

  it.each(DISCOVERED)('$name has no note the scheduler would have to skip', ({ music }) => {
    for (const line of blocks(music).flatMap(b => b.lines)) {
      expect(line.length).toBeGreaterThan(0);
      for (const note of line) {
        // A non-positive length is the one authoring value the engine has to
        // defend itself against (it would never advance the lookahead cursor).
        expect(note.beats).toBeGreaterThan(0);
        // A rest is freq 0; anything sounding stays inside the audible band.
        expect(note.freq === 0 || (note.freq >= 20 && note.freq <= 20000)).toBe(true);
      }
    }
  });

  it.each(DISCOVERED)('$name writes per-note levels as attenuation only', ({ music }) => {
    // The engine clamps, so an out-of-range value is inaudible rather than
    // broken — which is exactly why it is worth catching here instead.
    for (const line of blocks(music).flatMap(b => b.lines)) {
      for (const note of line) {
        if (note.gain === undefined) continue;
        // Both bounds are the engine's, not arbitrary: it clamps to 0.05-1, so
        // a gain outside that range is silently moved rather than rejected.
        expect(note.gain).toBeGreaterThanOrEqual(0.05);
        expect(note.gain).toBeLessThanOrEqual(1);
      }
    }
  });

  it('checks each section and the intro of a form on its own, not only the whole score', () => {
    // No cabinet has a form yet, so the per-score cases above cannot show that
    // the check reaches inside one. These synthetic scores do.
    const n = (beats: number): Note => ({ freq: 440, beats });
    const tracks = [{}, {}];
    const good: GameAudioOptions = {
      tracks,
      form: {
        intro: [[n(1), n(1)], [n(2)]],
        sections: { a: [[n(4)], [n(2), n(2)]], b: [[n(3)], [n(1), n(2)]] },
        order: ['a', 'b', 'a']
      }
    };
    expect(unequalBlocks(good)).toEqual([]);
    // Each voice totals 7 beats over a and b together, so only a per-section
    // check can see that b is a beat short in the lead and a beat long in the bass.
    const sliding: GameAudioOptions = {
      tracks,
      form: { sections: { a: [[n(4)], [n(3)]], b: [[n(3)], [n(4)]] }, order: ['a', 'b'] }
    };
    expect(unequalBlocks(sliding)).toEqual(['a', 'b']);
    const shortIntro: GameAudioOptions = { tracks, form: { ...good.form!, intro: [[n(2)], [n(1)]] } };
    expect(unequalBlocks(shortIntro)).toEqual(['intro']);
    const missingVoice: GameAudioOptions = { tracks, form: { sections: { a: [[n(4)]] }, order: ['a'] } };
    expect(unequalBlocks(missingVoice)).toEqual(['a']);
  });

  it.each(DISCOVERED)('$name resolves to a pass of the loop, so a form names only sections it has', ({ music }) => {
    // The engine throws on an unknown name, which in a cabinet would be a dead
    // music start; resolving every score's length here is what catches it first.
    expect(() => scoreSeconds(music)).not.toThrow();
    expect(scoreSeconds(music).pass).toBeGreaterThan(0);
  });

  it('gives Cascade a base tempo its per-level ramp can wind up from', () => {
    expect(BASE_TEMPO).toBe(144);
    expect(CASCADE_MUSIC.tempo).toBe(BASE_TEMPO);
  });

  it("keeps every Cascade note inside one bar, so a band's tune and the danger variant arrive within a bar", () => {
    // The engine commits a whole note, rests included, before a jump can land,
    // so one long rest in a resting voice would hold a scene change back until
    // it ran out (a 32-beat rest held the first draft's back for 13 seconds).
    const bar = CASCADE_MUSIC.form!.beatsPerBar!;
    const long = Object.entries(CASCADE_MUSIC.form!.sections).flatMap(([name, lines]) =>
      lines.flatMap((line, t) => line.filter(n => n.beats > bar).map(n => `${name}[${t}] ${n.beats}`))
    );
    expect(long).toEqual([]);
  });

  it("opens Cascade on a pickup into the folk tune, and ends each run on D (#417)", () => {
    const form = CASCADE_MUSIC.form!;
    const beats = (line: Note[]) => line.reduce((sum, n) => sum + n.beats, 0);
    // Two 2/4 bars on every channel, inside one form bar, so a jump asked for
    // during it waits no longer than the loop's own bar would make it.
    expect(form.intro!.map(beats)).toEqual([4, 4, 4, 4]);
    // The lead lands a semitone under the tune's first note: a leading tone
    // the folk tune's opening D answers, not a second tonic before it.
    const introLead = form.intro![0].filter(n => n.freq > 0);
    const tuneLead = form.sections[form.order[0]][0].find(n => n.freq > 0)!;
    expect(Math.round(12 * Math.log2(tuneLead.freq / introLead[introLead.length - 1].freq))).toBe(1);
    // Both endings arrive home on the lead, as the loop seam may not.
    const semitonesFromD = (freq: number) => ((Math.round(12 * Math.log2(freq / p('D4'))) % 12) + 12) % 12;
    for (const name of ['topOut', 'timeUp']) {
      const lead = CASCADE_MUSIC.stingers![name][0].filter(n => n.freq > 0);
      expect(semitonesFromD(lead[lead.length - 1].freq)).toBe(0);
    }
  });

  describe('Line Hold, after Kingdom Rush (#410)', () => {
    const form = TOWERDEFENSE_MUSIC.form!;
    const basses = TOWERDEFENSE_MUSIC.tracks.findIndex(t => t.name === 'basses');
    const semitonesFromD = (freq: number) => ((Math.round(12 * Math.log2(freq / p('D4'))) % 12) + 12) % 12;
    /** Every cue the game plays, the preparations, the battles and the horde, as its own pass. */
    const cues = [
      ...Object.keys(form.scenes!).map(scene => ({ scene, music: sceneScore(TOWERDEFENSE_MUSIC, scene) })),
      { scene: 'danger', music: { ...TOWERDEFENSE_MUSIC, form: { sections: form.sections, order: [...form.danger!.order] } } }
    ];
    /** Sounding notes per bar of a line. */
    const perBar = (line: Note[]) => {
      const counts: number[] = [];
      let at = 0;
      for (const note of line) {
        const bar = Math.floor(at / 4 + 1e-6);
        counts[bar] = (counts[bar] ?? 0) + (note.freq > 0 ? 1 : 0);
        at += note.beats;
      }
      return counts;
    };

    it('keeps every note inside one bar, so a cue change lands within a bar', () => {
      const long = Object.entries(form.sections).flatMap(([name, lines]) =>
        lines.flatMap((line, t) => line.filter(n => n.beats > 4).map(n => `${name}[${t}] ${n.beats}`))
      );
      expect(long).toEqual([]);
    });

    it('opens every cue on D in the basses and hands back to the top through A', () => {
      for (const { scene, music } of cues) {
        const line = passLine(music, basses).filter(n => n.freq > 0);
        expect(semitonesFromD(line[0].freq), scene).toBe(0);
        // The last bar's downbeat: the dominant, never home.
        const whole = passLine(music, basses);
        let at = 0;
        const total = whole.reduce((s, n) => s + n.beats, 0);
        const downbeat = whole.find(n => {
          const hit = at >= total - 4 - 1e-6 && n.freq > 0;
          at += n.beats;
          return hit;
        })!;
        expect(semitonesFromD(downbeat.freq), scene).toBe(7);
      }
    });

    it('plays a preparation under its battle, as Kingdom Rush sits its preparations 3 to 8 dB down', () => {
      const lead = TOWERDEFENSE_MUSIC.tracks.findIndex(t => t.name === 'lead');
      const meanGain = (scene: string) => {
        const notes = passLine(sceneScore(TOWERDEFENSE_MUSIC, scene), lead).filter(n => n.freq > 0);
        return notes.reduce((s, n) => s + (n.gain ?? 1), 0) / notes.length;
      };
      for (const arc of [1, 2, 3]) expect(meanGain(`prep-${arc}`) / meanGain(`battle-${arc}`), `arc ${arc}`).toBeLessThanOrEqual(0.75);
    });

    it('gallops the basses under a battle and only plucks them under a preparation', () => {
      for (const { scene, music } of cues) {
        const counts = perBar(passLine(music, basses));
        if (scene.startsWith('prep')) expect(Math.max(...counts), scene).toBeLessThanOrEqual(2);
        else expect(Math.min(...counts), scene).toBeGreaterThanOrEqual(8);
      }
    });
  });

  describe('Syndicate, after Blade Runner and Russell Shaw', () => {
    const form = SYNDICATE_MUSIC.form!;
    const track = (name: string) => SYNDICATE_MUSIC.tracks.findIndex(t => t.name === name);
    const semitonesFromE = (freq: number) => ((Math.round(12 * Math.log2(freq / p('E4'))) % 12) + 12) % 12;
    const pitched = (line: Note[]) => line.filter(n => n.freq > 0);

    it('opens the pass on E in the bass and hands back to the top through B', () => {
      const line = passLine(SYNDICATE_MUSIC, track('bass'));
      expect(semitonesFromE(pitched(line)[0].freq)).toBe(0);
      const total = trackBeats(line);
      let at = 0;
      const downbeat = line.find(n => {
        const hit = at >= total - 4 - 1e-6 && n.freq > 0;
        at += n.beats;
        return hit;
      })!;
      expect(semitonesFromE(downbeat.freq)).toBe(7);
    });

    it('drives every section on a sixteenth-note arpeggiator', () => {
      for (const [name, lines] of Object.entries(form.sections)) {
        expect(new Set(lines[track('arp')].map(n => n.beats)), name).toEqual(new Set([0.25]));
      }
    });

    it('lands both campaign endings home on E in the lead, and turns the extraction major', () => {
      const lastLead = (stinger: string) => pitched(SYNDICATE_MUSIC.stingers![stinger][track('lead')]).at(-1)!.freq;
      expect(semitonesFromE(lastLead('victory'))).toBe(0);
      expect(semitonesFromE(lastLead('fallen'))).toBe(0);
      expect(semitonesFromE(lastLead('extracted'))).toBe(4);
    });

    it("plays its endings at the loop's level rather than under it", () => {
      const meanGain = (line: Note[]) => {
        const notes = pitched(line);
        return notes.reduce((s, n) => s + (n.gain ?? 1), 0) / notes.length;
      };
      const loop = meanGain(passLine(SYNDICATE_MUSIC, track('lead')));
      for (const name of ['victory', 'fallen']) {
        expect(meanGain(SYNDICATE_MUSIC.stingers![name][track('lead')]) / loop, name).toBeGreaterThanOrEqual(0.9);
      }
    });
  });

  describe('Pixel Park, a band organ heard from across the park (#402)', () => {
    const lead = PARK_MUSIC.tracks.findIndex(t => t.name === 'lead');
    const bass = PARK_MUSIC.tracks.findIndex(t => t.name === 'bass');
    const form = PARK_MUSIC.form!;
    /** Every block of lines the score plays: the intro, both strains and the ending. */
    const everyBlock = [form.intro!, ...Object.values(form.sections), ...Object.values(PARK_MUSIC.stingers!)];

    it('swells its lead in on a round wave rather than plucking a square, an octave under the old tune', () => {
      const voice = PARK_MUSIC.tracks[lead];
      expect(voice.adsr, 'an ADSR in place of the default pluck').toBeDefined();
      expect(voice.adsr!.attack).toBeGreaterThanOrEqual(0.03);
      expect(['triangle', 'sine']).toContain(voice.wave);
      // The old tune ran G5 to E6; this one stays at or under E5.
      const notes = everyBlock.flatMap(lines => lines[lead]).filter(n => n.freq > 0);
      expect(Math.max(...notes.map(n => n.freq))).toBeLessThanOrEqual(p('E5') + 0.01);
    });

    it("ducks the lead's weak beats to between half and two thirds of its downbeats", () => {
      const levels = { down: [] as number[], weak: [] as number[] };
      let at = 0;
      for (const note of passLine(PARK_MUSIC, lead)) {
        if (note.freq > 0) (at % 3 < 1e-6 ? levels.down : levels.weak).push(note.gain ?? 1);
        at += note.beats;
      }
      const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
      const ratio = mean(levels.weak) / mean(levels.down);
      expect(ratio).toBeGreaterThanOrEqual(0.5);
      expect(ratio).toBeLessThanOrEqual(2 / 3);
    });

    it('waltzes at a strolling tempo with no drums and only a light echo', () => {
      expect(form.beatsPerBar).toBe(3);
      expect(PARK_MUSIC.tempo).toBeGreaterThanOrEqual(120);
      expect(PARK_MUSIC.tempo).toBeLessThanOrEqual(132);
      expect(everyBlock.flat(2).some(n => n.drum !== undefined)).toBe(false);
      expect(PARK_MUSIC.echo!.feedback).toBeLessThanOrEqual(0.15);
      expect(PARK_MUSIC.echo!.mix).toBeLessThanOrEqual(0.12);
    });

    it('opens on a vamp of whole bars and closes the park on G (#417)', () => {
      const beats = (line: Note[]) => line.reduce((sum, n) => sum + n.beats, 0);
      expect(beats(form.intro![lead]) % 3).toBe(0);
      // The bass vamps from the first beat while the lead only picks up into the tune.
      expect(form.intro![bass][0].freq).toBeGreaterThan(0);
      expect(form.intro![lead][0].freq).toBe(0);
      const semitonesFromG = (freq: number) => ((Math.round(12 * Math.log2(freq / p('G4'))) % 12) + 12) % 12;
      const ending = PARK_MUSIC.stingers![PARK_ENDINGS.closed];
      for (const voice of [lead, bass]) {
        const sounding = ending[voice].filter(n => n.freq > 0);
        expect(semitonesFromG(sounding[sounding.length - 1].freq)).toBe(0);
      }
    });
  });

  it('gives Football a base tempo its knockout ramp can wind up from', () => {
    // Same split as Cascade: the pace the score was written at belongs to the
    // arrangement, the stage ramp in `game.ts` belongs to the game.
    expect(FOOTBALL_BASE_TEMPO).toBe(124);
    expect(FOOTBALL_MUSIC.tempo).toBe(FOOTBALL_BASE_TEMPO);
  });

  it('keeps Snake to one dry buzzer: a square switched on and off, with no vibrato, echo or dynamics (#416)', () => {
    expect(SNAKE_MUSIC.tracks).toHaveLength(1);
    const [buzzer] = SNAKE_MUSIC.tracks;
    expect(buzzer.wave).toBe('square');
    expect(buzzer.vibrato).toBeUndefined();
    expect(buzzer.detune).toBeUndefined();
    expect(buzzer.filter).toBeUndefined();
    expect(SNAKE_MUSIC.echo).toBeUndefined();
    // A switch, not a pluck: full level at once, held, and gone at once.
    expect(buzzer.adsr).toMatchObject({ decay: 0, sustain: 1 });
    expect(buzzer.adsr!.attack).toBeLessThanOrEqual(0.005);
    expect(buzzer.adsr!.release).toBeLessThanOrEqual(0.005);
    // The phone had one level for every note, in the loop and in the stingers.
    const lines = [
      SNAKE_MUSIC.form!.intro!,
      ...Object.values(SNAKE_MUSIC.form!.sections),
      ...Object.values(SNAKE_MUSIC.stingers!)
    ].flat(2);
    expect(lines.some(note => note.gain !== undefined)).toBe(false);
  });

  it("opens Snake on a two-bar intro in the loop's own register, ending on a rest so the hook takes the downbeat (#417)", () => {
    const [intro] = SNAKE_MUSIC.form!.intro!;
    expect(trackBeats(intro)).toBe(8);
    const pitched = (line: Note[]) => line.filter(note => note.freq > 0).map(note => note.freq);
    const loop = Object.values(SNAKE_MUSIC.form!.sections).flatMap(([line]) => pitched(line));
    expect(Math.min(...pitched(intro))).toBeGreaterThanOrEqual(Math.min(...loop));
    expect(Math.max(...pitched(intro))).toBeLessThanOrEqual(Math.max(...loop));
    // At least a quaver of silence at the end, more than any note's own staccato tail.
    const lastSounding = intro.findLastIndex(note => note.freq > 0);
    expect(trackBeats(intro.slice(lastSounding + 1))).toBeGreaterThanOrEqual(0.5);
  });
});

/**
 * Round 2's floors (ADR 003's 2026-09-26 amendment, goals G2 and G3). The
 * definitions live in `music-gates.ts` so a rescore can probe a draft against
 * them; the synthetic scores below pin what each one does and does not count.
 */
describe('the round 2 gates', () => {
  const n = (name: string, beats: number): Note => ({ freq: p(name), beats });
  const rest = (beats: number): Note => ({ freq: 0, beats });
  /** A bar of straight quarters. */
  const quarters = (name: string): Note[] => [n(name, 1), n(name, 1), n(name, 1), n(name, 1)];
  /** A bar of straight eighths. */
  const eighths = (name: string): Note[] => Array.from({ length: 8 }, () => n(name, 0.5));
  /** The Charleston: a dotted quarter, then an eighth held over the half bar. */
  const charleston = (name: string): Note[] => [n(name, 1.5), n(name, 2.5)];
  /** A bass bar: root, then fifth at the half bar. */
  const bassBar = (root: string, fifth: string): Note[] => [n(root, 2), n(fifth, 2)];
  /** A lead of 16 bars, each chosen by its index. */
  const leadOf = (pick: (bar: number) => Note[]): Note[] => Array.from({ length: 16 }, (_, bar) => pick(bar)).flat();
  /** Replaces the last bar of the bass. */
  const endBass = (music: GameAudioOptions, last: Note[]): void => {
    const bass = music.tracks[1].melody!;
    music.tracks[1].melody = [...bass.slice(0, -2), ...last];
  };

  /**
   * A 16-bar score at 120 bpm (32 s) that clears every gate: its lead uses
   * three bar rhythms with a Charleston in each eight-bar window, and its bass
   * opens on C and hands back to the top from G, a half cadence.
   */
  function passing(): GameAudioOptions {
    const bass: Note[] = [];
    for (let bar = 0; bar < 16; bar++) bass.push(...(bar === 15 ? bassBar('G2', 'D3') : bassBar('C3', 'G2')));
    const lead = leadOf(bar => (bar % 8 === 3 ? charleston('E5') : bar % 2 ? eighths('G5') : quarters('C5')));
    return { tempo: 120, tracks: [{ melody: lead }, { melody: bass }] };
  }
  const standard: MusicProfile = { session: 'standard' };

  it('passes a score written to clear them', () => {
    expect(failedGates(passing(), standard)).toEqual([]);
  });

  it('measures the pass in seconds at the fastest tempo, not the base one', () => {
    const music = passing();
    expect(passSecondsAtFastest(music, standard)).toBeCloseTo(32, 6);
    // The same 64 beats wound up to 150 bpm are 25.6 s, under the 30 s floor.
    expect(failedGates(music, { session: 'standard', fastestTempo: 150 })).toEqual(['seconds']);
    // A long session wants 45 s; a minimal one is content with 20.
    expect(failedGates(music, { session: 'long' })).toEqual(['seconds']);
    expect(failedGates(music, { session: 'minimal', fastestTempo: 180 })).toEqual([]);
    expect(PASS_FLOOR_SECONDS).toEqual({ long: 45, standard: 30, minimal: 20 });
  });

  it('counts bar rhythms without their pitches, and wants three', () => {
    expect(new Set(barRhythms([...quarters('C5'), ...quarters('A5')], 4)).size).toBe(1);
    const two = passing();
    two.tracks[0].melody = leadOf(bar => (bar % 2 ? eighths('G5') : quarters('C5')));
    expect(failedGates(two, standard)).toEqual(['rhythms', 'syncopation']);
  });

  it('marks a note tied into the bar as a rhythm of its own', () => {
    // A whole note starting on beat 3 carries two beats into the next bar.
    const tied = [n('C5', 2), n('E5', 4), n('G5', 2)];
    expect(barRhythms(tied, 4)).toEqual(['0.000-2.000 2.000-4.000', '~0.000-2.000 2.000-4.000']);
  });

  it('counts a held push or a tie as syncopation, and straight or dotted figures as not', () => {
    const sync = (line: Note[]) => unsyncopatedWindows(line, 4).length === 0;
    expect(sync(eighths('C5'))).toBe(false);
    expect(sync(quarters('C5'))).toBe(false);
    // Dotted eighth and sixteenth land back on every beat.
    expect(sync(Array.from({ length: 4 }, () => [n('C5', 0.75), n('C5', 0.25)]).flat())).toBe(false);
    // A half note on the downbeat is held over nothing stronger than itself.
    expect(sync([n('C5', 2), n('C5', 2)])).toBe(false);
    // Nor is a note held from one downbeat over the next: that is a long note, not a push.
    expect(sync([n('C5', 8)])).toBe(false);
    // An eighth off the beat followed by silence is not held over the beat.
    expect(sync([n('C5', 1), n('C5', 0.5), rest(2.5)])).toBe(false);
    expect(sync(charleston('C5'))).toBe(true);
    // Quarter, half, quarter: the half starts on beat 2 and is held over the half bar.
    expect(sync([n('C5', 1), n('C5', 2), n('C5', 1)])).toBe(true);
    // An off-beat eighth held into beat 2.
    expect(sync([n('C5', 0.5), n('C5', 1), n('C5', 0.5), n('C5', 2)])).toBe(true);
    // A note tied over the bar line.
    expect(sync([n('C5', 3), n('C5', 2), n('C5', 3)])).toBe(true);
  });

  it('wants a syncopation in every eight bars, not one somewhere in the pass', () => {
    const music = passing();
    // Bar 11 keeps its own rhythm but loses the push, so bars 8 to 15 have none.
    music.tracks[0].melody = leadOf(bar =>
      bar === 3 ? charleston('E5') : bar === 11 ? [n('E5', 1.5), n('E5', 0.5), n('E5', 2)] : bar % 2 ? eighths('G5') : quarters('C5')
    );
    expect(unsyncopatedWindows(music.tracks[0].melody, 4)).toEqual([1]);
    expect(failedGates(music, standard)).toEqual(['syncopation']);
  });

  it('fails a pass whose lowest voice arrives home in its last bar, on either strong beat', () => {
    // V to I: the last bar lands on C, the pitch class the bass opens with.
    const home = passing();
    endBass(home, bassBar('C3', 'G2'));
    expect(seamArrivals(home)).toEqual([60]);
    expect(failedGates(home, standard)).toEqual(['seam']);
    // G then C inside the bar is the same cadence, arriving on the half bar.
    const late = passing();
    endBass(late, bassBar('G2', 'C3'));
    expect(seamArrivals(late)).toEqual([62]);
    // Another octave of the tonic is still the tonic.
    const octave = passing();
    endBass(octave, bassBar('C2', 'G2'));
    expect(seamArrivals(octave)).toEqual([60]);
    // bVII hands back to the top without arriving.
    const flatSeven = passing();
    endBass(flatSeven, bassBar('Bb2', 'F2'));
    expect(seamArrivals(flatSeven)).toEqual([]);
  });

  it('lets the lowest voice walk up into the opening pitch on a weak beat', () => {
    const walk = passing();
    endBass(walk, [n('G2', 1), n('A2', 1), n('B2', 1), n('C3', 1)]);
    expect(seamArrivals(walk)).toEqual([]);
  });

  it('reads the seam from the lowest pitched voice, drums left out and octave shifts counted', () => {
    const music = passing();
    // The engine ignores a drum hit's freq, so a low one here must not make the kick the bass.
    const drums: Note[] = Array.from({ length: 32 }, () => ({ freq: p('C1'), beats: 2, drum: 'kick' as const }));
    // A drone an octave below the bass, on C throughout, is the voice that counts.
    const drone: Note[] = Array.from({ length: 16 }, () => n('C2', 4));
    music.tracks.push({ melody: drums }, { melody: drone });
    expect(lowestVoiceIndex(music)).toBe(3);
    expect(failedGates(music, standard)).toEqual(['seam']);
    music.tracks[3].octaveShift = 2;
    expect(lowestVoiceIndex(music)).toBe(1);
    expect(failedGates(music, standard)).toEqual([]);
  });

  it("takes the lead from the track named 'lead', and track 0 otherwise", () => {
    const music = passing();
    // A one-rhythm drone put first is judged as the lead while nothing is named.
    music.tracks.unshift({ melody: Array.from({ length: 16 }, () => n('C4', 4)) });
    expect(leadIndex(music)).toBe(0);
    expect(failedGates(music, standard)).toEqual(['rhythms', 'syncopation']);
    music.tracks[1].name = 'lead';
    expect(leadIndex(music)).toBe(1);
    expect(failedGates(music, standard)).toEqual([]);
  });

  it('reads a score with a form across its sections in order, intro left out', () => {
    const [lead, bass] = passing().tracks.map(t => t.melody!);
    const music: GameAudioOptions = {
      tempo: 120,
      tracks: [{}, {}],
      form: {
        // A one-rhythm intro that stays home would fail two gates on its own.
        intro: [quarters('C5'), bassBar('C3', 'G2')],
        sections: {
          a: [lead.slice(0, lead.length / 2), bass.slice(0, bass.length / 2)],
          b: [lead.slice(lead.length / 2), bass.slice(bass.length / 2)]
        },
        order: ['a', 'b']
      }
    };
    expect(passLine(music, 0)).toEqual(lead);
    expect(failedGates(music, standard)).toEqual([]);
    // Played b then a, the pass ends on a's last bar, which is home.
    music.form!.order = ['b', 'a'];
    expect(failedGates(music, standard)).toEqual(['seam']);
  });

  it('lets a profile switch off each style gate, and never the seconds floor', () => {
    // One score failing all four: too short for a long session, one bar
    // rhythm with no push, and a bass that arrives home in its last bar.
    const music = passing();
    music.tracks[0].melody = leadOf(() => quarters('C5'));
    endBass(music, bassBar('C3', 'G2'));
    const long: MusicProfile = { session: 'long' };
    expect(failedGates(music, long)).toEqual(['seconds', 'rhythms', 'syncopation', 'seam']);
    expect(failedGates(music, { ...long, gates: { seam: false } })).toEqual(['seconds', 'rhythms', 'syncopation']);
    expect(failedGates(music, { ...long, gates: { syncopation: false } })).toEqual(['seconds', 'rhythms', 'seam']);
    expect(failedGates(music, { ...long, gates: { rhythms: false } })).toEqual(['seconds', 'syncopation', 'seam']);
    // A gate set to true, or left out, is on: the default is today's behaviour.
    expect(failedGates(music, { ...long, gates: { seam: true } })).toEqual(['seconds', 'rhythms', 'syncopation', 'seam']);
    // Nor does a gate written as undefined, which is left out by another name.
    expect(failedGates(music, { ...long, gates: { seam: undefined } })).toEqual(['seconds', 'rhythms', 'syncopation', 'seam']);
    const none = { seam: false, syncopation: false, rhythms: false };
    expect(failedGates(music, { ...long, gates: none })).toEqual(['seconds']);
    expect(failedGates(music, { session: 'standard', gates: none })).toEqual([]);
  });

  it("gates a scene with the cabinet's choices, overridden key by key by the scene's own", () => {
    const profile: MusicProfile = {
      session: 'standard',
      gates: { seam: false, syncopation: false },
      scenes: { calm: { session: 'minimal' }, match: { session: 'long', gates: { seam: true } } }
    };
    expect(sceneProfile(profile, 'calm')).toEqual({ session: 'minimal', gates: { seam: false, syncopation: false } });
    expect(sceneProfile(profile, 'match')).toEqual({ session: 'long', gates: { seam: true, syncopation: false } });
    // A scene that writes a gate as undefined inherits the cabinet's choice rather than switching it back on.
    const unset: MusicProfile = { ...profile, scenes: { calm: { session: 'minimal', gates: { seam: undefined } } } };
    expect(sceneProfile(unset, 'calm').gates?.seam).toBe(false);
    const home = passing();
    endBass(home, bassBar('C3', 'G2'));
    expect(failedGates(home, sceneProfile(profile, 'calm'))).toEqual([]);
    expect(failedGates(home, sceneProfile(profile, 'match'))).toEqual(['seconds', 'seam']);
  });

  it('finds a profile beside every score, with a session and a ramp no slower than its base', () => {
    for (const { name, music, profile } of DISCOVERED) {
      expect(profile, `${name}/music.ts exports no MUSIC_PROFILE`).toBeDefined();
      expect(Object.keys(PASS_FLOOR_SECONDS)).toContain(profile.session);
      if (profile.fastestTempo !== undefined) expect(profile.fastestTempo).toBeGreaterThanOrEqual(music.tempo!);
    }
  });

  it('finds a profile for every scene a score writes, and none for a scene it does not', () => {
    for (const { name, music, profile } of DISCOVERED) {
      expect(Object.keys(profile.scenes ?? {}).sort(), name).toEqual(Object.keys(music.form?.scenes ?? {}).sort());
    }
  });

  const SCENES = DISCOVERED.flatMap(({ name, music, profile }) =>
    Object.keys(music.form?.scenes ?? {}).map(scene => ({ name: `${name}:${scene}`, scene, music, profile }))
  );

  it.each(SCENES)('$name clears every gate on its own loop', ({ scene, music, profile }) => {
    const failed = failedGates(sceneScore(music, scene), sceneProfile(profile, scene));
    expect(failed, `fails ${failed.join(', ')}`).toEqual([]);
  });

  it.each(DISCOVERED)(
    '$name clears every gate, or still fails one while it waits for its rescore',
    ({ name, music, profile }) => {
      const failed = failedGates(music, profile);
      if (profile.gatePending) {
        // A pending flag on a score that already clears the floor is stale:
        // the rescore that cleared it removes the flag, and this goes red until it does.
        expect(failed, `${name} clears every gate; remove its gatePending`).not.toEqual([]);
      } else {
        expect(failed, `${name} fails ${failed.join(', ')}`).toEqual([]);
      }
    }
  );
});

/**
 * Round 3's goal G3 (ADR 003's 2026-09-27 amendment): no two cabinets share an
 * instrument set. The definition lives in `music-gates.ts` beside the gates;
 * the synthetic scores below pin what it does and does not count.
 */
describe('the round 3 difference test', () => {
  const n = (name: string, beats = 4): Note => ({ freq: p(name), beats });
  const kick: Note = { freq: 0, beats: 4, drum: 'kick' };
  /** A score of one-note voices, each track written as its instrument plus the pitch it sits on. */
  const band = (...voices: [Track, string][]): GameAudioOptions => ({
    tempo: 120,
    tracks: voices.map(([track, name]) => ({ ...track, melody: [n(name)] }))
  });
  const lead: Track = { wave: 'pulse25' };
  const bass: Track = { wave: 'triangle' };
  const pad: Track = { wave: 'sawtooth', envelope: 'pad' };

  it('reads each voice as its wave, envelope and register band, plus the echo', () => {
    expect(instrumentSignature(band([lead, 'A5'], [bass, 'A2'], [pad, 'A3']))).toBe(
      'bass {envelope:pluck,wave:triangle} | high {envelope:pluck,wave:pulse25} | mid {envelope:pad,wave:sawtooth} | dry'
    );
  });

  it('draws the bands at C3 and C5, on the mean pitch with the octave shift counted', () => {
    const one = (track: Track, ...names: string[]) =>
      instrumentSignature({ tempo: 120, tracks: [{ ...track, melody: names.map(x => n(x)) }] }).split(' ')[0];
    expect(one({}, 'B2')).toBe('bass');
    expect(one({}, 'C3')).toBe('mid');
    expect(one({}, 'B4')).toBe('mid');
    expect(one({}, 'C5')).toBe('high');
    // A2 and A4 average to A3: the mean, not the lowest or highest note.
    expect(one({}, 'A2', 'A4')).toBe('mid');
    expect(one({ octaveShift: -1 }, 'B3')).toBe('bass');
    expect(one({ octaveShift: 1 }, 'C4')).toBe('high');
    // Rests do not pull the mean anywhere.
    expect(instrumentSignature({ tempo: 120, tracks: [{ melody: [n('C5'), { freq: 0, beats: 4 }] }] })).toMatch(/^high /);
  });

  it('ignores the order of the voices, their level, name, layer flag, twin and vibrato', () => {
    const plain = instrumentSignature(band([lead, 'A5'], [bass, 'A2']));
    expect(instrumentSignature(band([bass, 'A2'], [lead, 'A5']))).toBe(plain);
    const dressed: Track = { ...lead, volume: 0.3, name: 'lead', startsMuted: true, detune: 7, vibrato: 8 };
    expect(instrumentSignature(band([dressed, 'A5'], [bass, 'A2']))).toBe(plain);
  });

  it('fills in the default wave and envelope, so leaving one out is the same as writing it', () => {
    expect(instrumentSignature(band([{}, 'A4']))).toBe(instrumentSignature(band([{ wave: 'square', envelope: 'pluck' }, 'A4'])));
    expect(instrumentSignature(band([{}, 'A4']))).not.toBe(instrumentSignature(band([{ wave: 'sine' }, 'A4'])));
    expect(instrumentSignature(band([{}, 'A4']))).not.toBe(instrumentSignature(band([{ envelope: 'pad' }, 'A4'])));
  });

  it('tells a voice apart by its band, the echo apart from a dry mix, and counts a drum track as a voice', () => {
    const plain = band([lead, 'A5'], [bass, 'A2']);
    expect(instrumentSignature(band([lead, 'A4'], [bass, 'A2']))).not.toBe(instrumentSignature(plain));
    expect(instrumentSignature({ ...plain, echo: { time: 0.2, feedback: 0.3, mix: 0.2 } })).toBe(
      instrumentSignature(plain).replace('dry', 'echo')
    );
    const drums = { ...plain, tracks: [...plain.tracks, { melody: [kick] }] };
    expect(instrumentSignature(drums)).toContain('| drums |');
    // The multiset keeps duplicates: two identical pads are not one pad.
    expect(instrumentSignature(band([pad, 'A3'], [pad, 'A3']))).not.toBe(instrumentSignature(band([pad, 'A3'])));
  });

  it('takes a field the engine gains later into the signature without being taught it', () => {
    // Round 3 plans a pan, an ADSR, a filter, a wavetable and FM on `Track`.
    // None exists yet, so this writes one the type does not know about.
    const panned = { ...lead, pan: -1, adsr: { sustain: 0.5, attack: 0.01 } } as Track;
    const plain = instrumentSignature(band([lead, 'A5']));
    const moved = instrumentSignature(band([panned, 'A5']));
    expect(moved).not.toBe(plain);
    expect(moved).toBe('high {adsr:{attack:0.01,sustain:0.5},envelope:pluck,pan:-1,wave:pulse25} | dry');
  });

  it("reads a form's voices across the intro and every section, not only the looping order", () => {
    const music: GameAudioOptions = {
      tempo: 120,
      tracks: [{}],
      form: { intro: [[n('C6')]], sections: { a: [[n('C4')]], b: [[n('C6')]] }, order: ['a'] }
    };
    // C6, C4 and C6 average above C5; the order alone would read C4, mid.
    expect(instrumentSignature(music)).toMatch(/^high /);
  });

  /**
   * #437's near-copy: Cascade's band with every number nudged and the lead's
   * pulse duty moved from 50% to 25%. Each change is a new exact signature, so
   * the old cabinet test passed it, but the band is still two pulses over a
   * wavetable bass and drums, held, plucked and held, all unfiltered.
   */
  const nearCascade: GameAudioOptions = {
    ...CASCADE_MUSIC,
    tracks: CASCADE_MUSIC.tracks.map((track, t) => ({
      ...track,
      ...(t === 0 ? { wave: 'pulse25' as const } : {}),
      ...(track.adsr ? { adsr: { ...track.adsr, decay: track.adsr.decay + 0.01, release: track.adsr.release + 0.01 } } : {})
    }))
  };

  it("passes #437's near-copy under the exact signature and catches it by distance", () => {
    expect(instrumentSignature(nearCascade)).not.toBe(instrumentSignature(CASCADE_MUSIC));
    expect(instrumentDistance(nearCascade, CASCADE_MUSIC)).toBeLessThan(MIN_INSTRUMENT_DISTANCE);
  });

  it('counts one point per coarse trait that differs, four per unpaired voice and one for the echo', () => {
    const plain = band([lead, 'A5'], [bass, 'A2']);
    expect(instrumentDistance(band([bass, 'A2'], [lead, 'A5']), plain)).toBe(0);
    // A pulse's duty is a nudge within the pulse family, and square is its 50% duty.
    expect(instrumentDistance(band([{ wave: 'square' }, 'A5'], [bass, 'A2']), plain)).toBe(0);
    expect(instrumentDistance(band([lead, 'A4'], [bass, 'A2']), plain)).toBe(1);
    expect(instrumentDistance(band([{ wave: 'sawtooth' }, 'A5'], [bass, 'A2']), plain)).toBe(1);
    expect(instrumentDistance(band([{ ...lead, fm: { ratio: 1, index: 2 } }, 'A5'], [bass, 'A2']), plain)).toBe(1);
    expect(instrumentDistance(band([{ ...lead, adsr: { attack: 0.1, decay: 0, sustain: 0, release: 0 } }, 'A5'], [bass, 'A2']), plain)).toBe(1);
    expect(instrumentDistance(band([{ ...lead, adsr: { attack: 0, decay: 0, sustain: 0.5, release: 0 } }, 'A5'], [bass, 'A2']), plain)).toBe(1);
    expect(instrumentDistance(band([{ ...lead, filter: { cutoff: 900 } }, 'A5'], [bass, 'A2']), plain)).toBe(1);
    expect(instrumentDistance({ ...plain, echo: { time: 0.2, feedback: 0.3, mix: 0.2 } }, plain)).toBe(1);
    expect(instrumentDistance(band([lead, 'A5'], [bass, 'A2'], [pad, 'A3']), plain)).toBe(4);
  });

  /**
   * One cabinet's scores (Critter Rescue's four acts are one cabinet). The
   * parked cabinets are left out: they are not on the floor, and a revival
   * (#381) rescores them.
   */
  const PARKED = new Set(['park', 'syndicate']);
  const CABINETS = [...new Set(DISCOVERED.map(d => d.cabinet))]
    .filter(cabinet => !PARKED.has(cabinet))
    .map(cabinet => {
      const scores = DISCOVERED.filter(d => d.cabinet === cabinet);
      return { cabinet, profile: scores[0].profile, scores: scores.map(d => d.music) };
    });
  /** The other live cabinets with a score fewer than `MIN_INSTRUMENT_DISTANCE` traits from one of this cabinet's. */
  const twinsOf = (cabinet: string): string[] => {
    const own = CABINETS.find(c => c.cabinet === cabinet)!.scores;
    return CABINETS.filter(
      c => c.cabinet !== cabinet && c.scores.some(s => own.some(o => instrumentDistance(s, o) < MIN_INSTRUMENT_DISTANCE))
    ).map(c => c.cabinet);
  };

  it('finds the live cabinets and leaves the parked ones out', () => {
    expect(CABINETS.length).toBeGreaterThanOrEqual(7);
    expect(CABINETS.some(c => PARKED.has(c.cabinet))).toBe(false);
    expect(CABINETS.filter(c => c.cabinet === 'lemmings')).toHaveLength(1);
  });

  it.each(CABINETS)(
    '$cabinet sits at least MIN_INSTRUMENT_DISTANCE traits from every other cabinet, or still does not while it waits for its rescore',
    ({ cabinet, profile }) => {
      const twins = twinsOf(cabinet);
      if (profile.palettePending) {
        // A flag on a cabinet that no longer collides is stale. Ending a
        // collision can clear two flags at once, since both sides lose their twin.
        expect(twins, `${cabinet} is far enough from every other cabinet now; remove its palettePending`).not.toEqual([]);
      } else {
        expect(twins, `${cabinet} is fewer than ${MIN_INSTRUMENT_DISTANCE} instrument traits from ${twins.join(', ')}`).toEqual([]);
      }
    }
  );
});
