/** Where words come from and what they may not cover, and that nothing is said to be somewhere that it is not drawn. */
import { describe, expect, it } from 'vitest';
import { patting, reaches } from '../../src/games/casks/bait';
import { FACELESS, faceAt } from '../../src/games/casks/clear';
import { calledFrom } from '../../src/games/casks/fiesta';
import { fetchPast } from '../../src/games/casks/later';
import { harbourShapes } from '../../src/games/casks/harbour';
import { letters } from '../../src/games/casks/letters';
import { HEADS, spotIn } from '../../src/games/casks/places';
import { isOut, reachAt } from '../../src/games/casks/porthole';
import { mouthOf } from '../../src/games/casks/render';
import { createStory } from '../../src/games/casks/story';

await fetchPast();

describe('the tail of a balloon', () => {
  it('comes from whoever of the tower is shouting, and never from the girl on top', () => {
    const girl = HEADS.square!.nuria![1];
    for (const line of ['lesson.heard', 'lesson.tower2', 'quip.take.tower'] as const) {
      const at = calledFrom(line);
      expect(at.y, line).toBeGreaterThan(-120);
    }
    const s = Object.assign(createStory(), { place: 'square' as const });
    for (const line of ['lesson.heard', 'lesson.tower2'] as const) {
      const at = mouthOf('tower', s, { x: 1034, y: 322 }, false, 700, line);
      expect(at.y, line).toBeGreaterThan(girl + 60);
      expect(at.below ?? at.beside, line).toBe(true);
    }
    expect(calledFrom('lesson.heard').pere).toBe(true);
  });
  it('tells the steps of a dance from the side, over nobody\'s eyes', () => {
    const s = Object.assign(createStory(), { place: 'night' as const, dance: 'donkey' as const });
    for (const line of ['nt.lead.lead', 'nt.lead.none', 'nt.lead.led', 'nt.lead.unsure', 'nt.lead.wink'] as const) expect(mouthOf('title', s, { x: 400, y: 330 }, false, 0, line), line).toEqual(mouthOf('title', s, { x: 400, y: 330 }, false, 0, 'nt.lead.led'));
  });
  it('keeps off all of the hand the troll shouts with', () => {
    expect(FACELESS).not.toContain('troll');
    expect(faceAt('troll', 400, 160)[2]).toBeGreaterThanOrEqual(100);
  });
});

describe('where he stands', () => {
  const told = (place: 'harbour' | 'butcher', ...flags: string[]) => Object.assign(createStory(), { place, flags: Object.fromEntries(flags.map(f => [f, true])) as Record<string, true> });
  const clear = (x: number, [left, , wide]: readonly number[]) => Math.min(Math.abs(x - left), Math.abs(x - left - wide));
  it('is not in front of the price of a ferry', () => {
    const { box, stand } = spotIn(told('harbour'), 'sign')!;
    // His hat is twenty-odd to either side of him.
    expect(stand[0]).toBeLessThan(box[0]);
    expect(clear(stand[0], box)).toBeGreaterThan(40);
  });
  it('is beside the cow of tiles and not under it, and beside the window with everybody in', () => {
    const { box, stand } = spotIn(told('butcher'), 'chart')!;
    expect(clear(stand[0], box)).toBeGreaterThan(40);
    const aired = spotIn(told('butcher', 'aired'), 'sky');
    for (const [who, [x]] of Object.entries(HEADS.butcher!)) if (who !== 'crowd') expect(Math.abs(x - aired.stand[0]), who).toBeGreaterThan(40);
  });
});

describe('small things that are said to be there', () => {
  it('writes a tilde that is no accent: two humps, and clear of its letter', () => {
    const cells = (text: string) => {
      const dots: [number, number][] = [];
      const ctx = { save() {}, restore() {}, setTransform() {}, set fillStyle(_: string) {}, getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }), fillRect: (x: number, y: number, w: number) => { for (let i = 0; i < w; i++) dots.push([x + i, y]); } };
      letters(ctx as unknown as CanvasRenderingContext2D, text, 0, 40, '#000');
      return dots;
    };
    const plain = new Set(cells('N').map(String));
    const mark = cells('Ñ').filter(d => !plain.has(String(d)));
    const rows = new Set(mark.map(([, y]) => y));
    expect(rows.size).toBeGreaterThanOrEqual(2);
    expect(new Set(mark.map(([x]) => x)).size).toBeGreaterThan(new Set(cells('Ó').filter(d => !new Set(cells('O').map(String)).has(String(d))).map(([x]) => x)).size);
  });
  it('sends an arm the whole way, pats twice and takes it back', () => {
    const at = Array.from({ length: 40 }, (_, i) => patting(i * 0.1, false));
    expect(Math.max(...at.map(p => p?.reach ?? 0))).toBe(1);
    expect(at.filter((p, i) => p?.lifts && !at[i - 1]?.lifts).length).toBe(2);
    expect(at.at(-1)).toBeNull();
    expect(patting(9, true)).toEqual({ reach: 1, lifts: false });
  });
  it('gives him his arm back for as long as the line is up', () => {
    expect([0, 2, 9].map(age => reaches('ftell.knew', age, false))).toEqual([false, true, false]);
    expect(reaches('ftell.knew', 9, true)).toBe(true);
    expect(reaches('ftell.soup', 2, false)).toBe(false);
  });
  it('leaves nothing hanging out of the porthole once the cup is back', () => {
    const out = (age: number, still = false) => isOut(reachAt('sail.arm', age, still, [470, 250])!.hand);
    expect([0, 0.7, 2.5, 3.9, 5, 60].map(age => out(age))).toEqual([false, true, true, true, false, false]);
    expect(out(60, true)).toBe(true);
  });
  it('has the price of a ferry in the same place in a fog', () => {
    const at = { x: 0 };
    const boards: number[] = [];
    let fill = '';
    const kept: number[] = [];
    const does: Record<string, unknown> = {
      canvas: { width: 1600, height: 360 }, save: () => kept.push(at.x), restore: () => (at.x = kept.pop()!), translate: (x: number) => (at.x += x), getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: at.x, f: 0 }),
      setTransform: (_a: number, _b: number, _c: number, _d: number, e: number) => (at.x = e), fillRect: (x: number, _y: number, w: number) => fill === '#f9f0d8' && w > 20 && boards.push(x + at.x)
    };
    const ctx = new Proxy(does, { get: (o, k) => (k in o ? o[k as string] : () => undefined), set: (_, k, v) => (k === 'fillStyle' && (fill = v), true) }) as unknown as CanvasRenderingContext2D;
    harbourShapes.lost.find(([depth]) => depth === 'near')![1](ctx);
    const { box } = spotIn(Object.assign(createStory(), { place: 'harbour' as const }), 'sign')!;
    expect(boards).toContain(box[0]);
  });
});
