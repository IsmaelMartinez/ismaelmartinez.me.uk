/** Whoever says something looks at whoever it is said to: the whole chapter walked through, picture by picture, with somebody writing down who is turned which way. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

/** Every figure of the picture being drawn, where it stands in the place and which way it is turned. */
const seen = vi.hoisted(() => ({ people: [] as { x: number; face: number; talking: boolean; paco: boolean }[] }));

vi.mock('../../src/games/casks/pixels', async real => {
  // Nobody is going to look at the paint.
  const nothing = () => {};
  return { ...(await real<object>()), poly: nothing, oval: nothing, slab: nothing, stroke: nothing, glow: nothing, stamp: nothing, inked: nothing, outline: nothing, within: (_: unknown, ...rest: unknown[]) => (rest[4] as () => void)() };
});
vi.mock('../../src/games/casks/people', async real => {
  const people = await real<typeof import('../../src/games/casks/people')>();
  const note = (x: number, p: { face: number; talking?: boolean }, paco: boolean) =>
    seen.people.push({ x, face: p.face, talking: !!p.talking, paco });
  return {
    ...people,
    person: (_: never, x: number, _y: number, _look: unknown, p: { face: number; talking?: boolean }) => note(x, p, false),
    drawCaptain: (_: never, x: number, _y: number, talking: boolean) => note(x, { face: -1, talking }, false),
    drawPaco: (_: never, x: number, _y: number, p: { face: number; talking: boolean }) => note(x, p, true)
  };
});

/** A canvas that knows where it has been moved to, and nothing else. */
function blank(): HTMLCanvasElement {
  let at = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const kept: (typeof at)[] = [];
  const image = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(4, w * h * 4)) });
  const known: Record<string, unknown> = {
    save: () => kept.push({ ...at }), restore: () => (at = kept.pop() ?? at), getTransform: () => ({ ...at }),
    setTransform: (a: number | typeof at, b = 0, c = 0, d = 1, e = 0, f = 0) => (at = typeof a === 'number' ? { a, b, c, d, e, f } : { ...a }),
    translate: (x: number, y: number) => (at = { ...at, e: at.e + at.a * x, f: at.f + at.d * y }), scale: (x: number, y: number) => (at = { ...at, a: at.a * x, d: at.d * y }),
    getImageData: (_x: number, _y: number, w: number, h: number) => image(w, h), createImageData: image, measureText: () => ({ width: 10 })
  };
  const canvas = { width: 320, height: 180, style: {}, clientWidth: 640, clientHeight: 360, addEventListener: () => {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 360 }) } as unknown as HTMLCanvasElement;
  const ctx = new Proxy(known, { get: (of, key: string) => (key === 'canvas' ? canvas : key in of ? of[key] : () => {}), set: () => true });
  return Object.assign(canvas, { getContext: () => ctx });
}

const { fetchPast } = await import('../../src/games/casks/later');
await fetchPast();
const { createRenderer, directed, cameraIn } = await import('../../src/games/casks/render');
const { act, choices, choose, createStory, combine, handle, visible } = await import('../../src/games/casks/story');
type Story = import('../../src/games/casks/story').Story;
type Beat = import('../../src/games/casks/story').Beat;
const { ADMIRES, ASIDE, BURN, CHAIR, DRIPPING, ENTRY, FOLLOWS, HEADS, MARK, OVER, RISES, SET_DOWN, STEEPLE, STONES, headIn, spotIn } = await import('../../src/games/casks/places');
const { step } = await import('../../src/games/casks/hints');
const { turnedTo } = await import('../../src/games/casks/gaze');
type Where = { x: number; y: number; face: 1 | -1 };

const his: Said[] = [];
let clock = 0;
interface Said { place: string; line: string; who: string; at: number; face: number; paco: number; his: number }

/** Whether somebody at `x` has his back to what is at `to`, if there is enough between them to tell. */
const turnedFrom = (x: number, face: number, to: number): boolean => Math.abs(to - x) > 12 && (to > x ? 1 : -1) !== face;

/** Shows every line of some beats, and says who was turned which way for each. */
function show(draw: ReturnType<typeof createRenderer>['draw'], s: Story, paco: Where, beats: Beat[], heard: Set<string>): Said[] {
  const out: Said[] = [];
  // It has been quiet for a while, and he has stopped looking at whoever it was.
  clock += 5;
  draw({ story: { ...s, talk: null }, paco: { ...paco, turn: 0, stride: 0, walking: false, talking: false, sitting: false, boot: true, casks: 1, clock }, speaking: null, line: null, cued: null, clock, camera: cameraIn(s, paco), vision: null, door: false, bill: null, splash: null, leaving: null, still: true });
  const others = new Set(beats.flatMap(b => ('line' in b && b.who !== 'paco' && b.who !== 'title' && b.who !== 'fernando' ? [b.who] : [])));
  for (const beat of beats) {
    if ('change' in beat) {
      const from = s.place;
      beat.change(s);
      // Where the page sends him for a change to the picture.
      const next = beats[beats.indexOf(beat) + 1];
      const told = next && 'line' in next ? next.line : null;
      const to = { gasp: told === 'air.see' && MARK, choir: told === 'shut.hook' && ADMIRES, cross: OVER, follow: FOLLOWS, sit: CHAIR, rise: RISES, shows: ASIDE, throw: STEEPLE, short: DRIPPING, putDown: SET_DOWN, climb: STONES, dunk: BURN }[beat.cue as string];
      if (to) [paco.x, paco.y] = to;
      if (s.place !== from) [paco.x, paco.y] = ENTRY[s.place][from] ?? [paco.x, paco.y];
      continue;
    }
    const key = `${s.place} ${beat.line}`;
    if (heard.has(key) || beat.who === 'title' || beat.who === 'fernando') continue;
    heard.add(key);
    const at = { x: paco.x, y: paco.y };
    const frame = {
      story: s, paco: { ...at, turn: 0, face: paco.face, stride: 0, walking: false, talking: beat.who === 'paco', sitting: false, boot: true, casks: 1, clock: 3 },
      speaking: beat.who, line: { key: beat.line, age: 2 }, cued: null, clock: (clock += 0.1), camera: directed(s, at, beat.line, 2) ?? cameraIn(s, at), vision: null, door: false, bill: null, splash: null, leaving: null, still: true
    } as Parameters<typeof draw>[0];
    // A place is painted a layer to a picture, and is not shown before it is whole.
    for (let i = 0; i < 12 && !seen.people.length; i++) draw({ ...frame, paco: { ...frame.paco } });
    seen.people.length = 0;
    draw({ ...frame, paco: { ...frame.paco } });
    const him = seen.people.find(p => p.paco);
    const them = seen.people.filter(p => p.talking && !p.paco);
    const whom = beat.who === 'paco' ? (others.size === 1 ? [...others][0] : null) : beat.who;
    // Where they are drawn, for whoever is not where they usually are.
    const head = (whom === beat.who && them[0]?.x) || (whom && headIn(s, whom as never)?.[0]);
    if (him && head && !s.away && !s.night) his.push({ place: s.place, line: beat.line, who: `${beat.who}>${whom}`, at: head, face: 0, paco: him.x, his: him.face });
    for (const p of beat.who === 'paco' ? (him ? [him] : []) : them) out.push({ place: s.place, line: beat.line, who: beat.who, at: p.x, face: p.face, paco: him?.x ?? NaN, his: him?.face ?? 0 });
    seen.people.length = 0;
  }
  return out;
}

describe('Two Casks: who looks at whom', () => {
  const all: Said[] = [];
  beforeAll(() => {
    vi.stubGlobal('document', { createElement: blank, addEventListener: () => {}, removeEventListener: () => {} });
    vi.stubGlobal('window', { devicePixelRatio: 1, addEventListener: () => {}, removeEventListener: () => {}, matchMedia: () => ({ matches: false, addEventListener: () => {} }) });
    vi.stubGlobal('ImageData', class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} });
    const canvas = blank();
    const { draw } = createRenderer(canvas, canvas.getContext('2d')!, 'NOT YET', 'THE 104TH');
    const s = createStory();
    const paco: Where = { x: 700, y: 318, face: 1 };
    const heard = new Set<string>();
    const near = (of: Story, spot: Parameters<typeof spotIn>[1]): Where => {
      const { box: [x, , w], stand } = spotIn(of, spot);
      return { x: stand[0], y: stand[1], face: x + w / 2 > stand[0] ? 1 : -1 };
    };
    for (let i = 0; i < 900 && !s.flags.done; i++) {
      // Whatever else could be said here, by somebody with a face.
      if (s.talk) for (const { id } of choices(s)) {
        const other = structuredClone(s);
        all.push(...show(draw, other, { ...paco }, choose(other, id), heard));
      } else for (const spot of visible(s)) if (spot in HEADS[s.place]) for (const verb of ['talk', 'look', 'moan'] as const) {
        const other = structuredClone(s);
        all.push(...show(draw, other, near(other, spot), act(other, verb, spot), heard));
      }
      const { move } = step(s);
      if (!move) break;
      if ('spot' in move) Object.assign(paco, near(s, move.spot));
      const beats = 'say' in move ? choose(s, move.say) : 'join' in move ? combine(s, ...move.join) : 'self' in move ? handle(s, 'use', move.self) : act(s, move.verb, move.spot, move.item);
      all.push(...show(draw, s, paco, beats, heard));
    }
  }, 600000);
  afterAll(() => vi.unstubAllGlobals());

  it('has been everywhere where anybody is stood', () => {
    expect([...new Set(all.map(p => p.place))].sort()).toEqual(['beach', 'butcher', 'deck', 'harbour', 'hill', 'house', 'pub', 'square', 'still']);
    expect(all.length).toBeGreaterThan(700);
  });

  it('turns everybody who says something to him, but for those who mean somebody else', () => {
    /** To the goat, to the other angel, to a plate, to a sink and to his wife, and from the corner of a mouth. */
    const ELSEWHERE = ['tro.yes.head', 'wake.yes', 'ahalo.five', 'plate.clean3', 'sink.rewash', 'sink.stands', 'scr.keep'];
    // Whoever is through a telescope, or in a picture of its own, has a him there of their own to look at.
    const wrong = all.filter(p => p.who !== 'paco' && p.place !== 'deck' && !p.line.startsWith('mean.') && !ELSEWHERE.includes(p.line) && turnedFrom(p.at, p.face, p.paco));
    expect(wrong.map(p => `${p.place} ${p.line}`)).toEqual([]);
  });

  it('turns him to whoever is talking, and to whoever he is talking to', () => {
    expect(his.filter(p => turnedFrom(p.paco, p.his, p.at)).map(p => `${p.place} ${p.line}`)).toEqual([]);
  });

  it('has the bar and the sink look at one another, and at the tap when it is the tap that is meant', () => {
    const s = createStory();
    s.place = 'pub';
    const look = (key: 'glass.same' | 'glass.nobody' | 'glass.peg' | 'glass.kept' | 'glass.six' | 'dol.ask', speaking: 'dolors' | 'plumber' | 'title' | 'paco') => {
      const f = { story: s, paco: { x: 892 }, speaking, line: { key } };
      return [turnedTo(f, 'dolors', 734, -1), turnedTo(f, 'plumber', 954, -1)];
    };
    for (const [key, who] of [['glass.same', 'dolors'], ['glass.nobody', 'title'], ['glass.peg', 'plumber'], ['glass.kept', 'dolors']] as const) expect(look(key, who), key).toEqual([1, -1]);
    // And from the other end of the bar she has only ever had Paco to look at.
    expect(turnedTo({ story: s, paco: { x: 664 }, speaking: 'paco', line: { key: 'dol.ask' } }, 'dolors', 734, 1)).toBe(-1);
  });

  it('turns nobody round for somebody at the other end of the place, or for nothing at all', () => {
    const s = createStory();
    s.place = 'square';
    const f = { story: s, paco: { x: 1112 }, speaking: 'paco' as const, line: { key: 'look.hat' as const } };
    expect(turnedTo(f, 'hamish', 702, -1)).toBe(-1);
    expect(turnedTo(f, 'nuria', 825, -1)).toBe(1);
    expect(turnedTo({ ...f, line: null, speaking: null }, 'nuria', 825, -1)).toBe(-1);
  });
});
