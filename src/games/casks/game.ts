/** The page's side of the adventure: buttons, walking, and saying the beats one at a time. */
import { createGameAudio, createGameLoop, listenUntilSwap, mountCabinet, wireSoundToggles } from '../engine';
import type { LineKey, Lines } from './lines/en';
import { CASKS_MUSIC } from './music';
import { H, PLACES, SPOTS, W, type Spot } from './places';
import { createRenderer, mouthOf } from './render';
import { createSound } from './sound';
import { act, begin, choices, choose, createStory, handle, plain, restore, visible, type Beat, type Cue, type Item, type Speaker, type Story, type Verb } from './story';
import { readingTime, sentence } from './words';

const SAVE = 'arcade-save-casks';
const WALK = 185;
const STEAK = 3;
/** Seconds the story waits after a change, for it to be seen. */
const PAUSE: Partial<Record<Cue, number>> = { weather: 0.7, place: 0.35, steak: STEAK, door: 0.8, moo: 0.5, take: 0.15 };
/** What answers for itself in his hands, with nothing to point it at. */
const ALONE: Item[] = ['empty', 'full', 'boot', 'tomato'];

function load(): Story | null {
  try {
    return restore(localStorage.getItem(SAVE));
  } catch {
    return null;
  }
}

function store(s: Story | null): void {
  try {
    if (s) localStorage.setItem(SAVE, JSON.stringify(s));
    else localStorage.removeItem(SAVE);
  } catch {
    // Nowhere to keep it: the story is played in one go.
  }
}

export function initCasksGame(): void {
  const cabinet = mountCabinet('casks-root');
  if (!cabinet) return;
  const { root, canvas, ctx, el } = cabinet;
  const lines = JSON.parse(el('casks-lines').textContent || '{}') as Lines;
  const stage = el('stage');
  const spotBox = el('spots');
  const speech = el('speech');
  const told = el('sentence');
  const verbBox = el('verbs');
  const pocketBox = el('pockets');
  const sayBox = el('choices');
  const verbButtons = [...verbBox.querySelectorAll<HTMLButtonElement>('button')];

  const audio = createGameAudio(CASKS_MUSIC);
  const sound = createSound(audio);
  wireSoundToggles(audio);
  const renderer = createRenderer(canvas, ctx, lines['ui.notYet']);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  let story = createStory();
  let playing = false;
  let queue: Beat[] = [];
  let speaking: Speaker | null = null;
  /** Seconds left of the beat being shown. */
  let left = 0;
  let clock = 0;
  let second = 0;
  let steak: number | null = null;
  let door = false;
  let sitting = false;
  let x = 290;
  let face: 1 | -1 = 1;
  let stride = 0;
  let going: { to: number; then: (() => void) | null } | null = null;
  let verb: Verb | null = null;
  let held: Item | null = null;
  let pointed: Spot | null = null;

  const busy = () => queue.length > 0 || left > 0;
  const nameOf = (spot: Spot): string => lines[(spot === 'sky' ? `spot.${story.weather}` : `spot.${spot}`) as LineKey];

  function sayWhat(): void {
    const v = verb ?? (pointed ? plain(pointed) : null);
    if (busy() || !v) {
      told.textContent = '\u00a0';
      return;
    }
    const thing = pointed ? nameOf(pointed) : '';
    const item = held ? lines[`item.${held}`] : '';
    const form = v === 'give' ? 'to' : 'with';
    const template = held ? lines[`ui.${form}${pointed ? 'Both' : 'Item'}` as LineKey] : '{verb} {thing}';
    told.textContent = sentence(template, { verb: lines[`verb.${v}`], item, thing });
  }

  function pickVerb(next: Verb | null): void {
    verb = verb === next ? null : next;
    held = null;
    refresh();
  }

  /** Brings the buttons in line with the story. Only what changed is touched, so the keyboard keeps its place. */
  function refresh(): void {
    const there = visible(story);
    const old = new Map([...spotBox.querySelectorAll<HTMLButtonElement>('button')].map(b => [b.dataset.spot as Spot, b]));
    let after: Element | null = null;
    for (const spot of SPOTS) {
      let button = old.get(spot);
      if (!there.includes(spot)) {
        button?.remove();
        if (pointed === spot) pointed = null;
        continue;
      }
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.dataset.spot = spot;
        if (after) after.after(button);
        else spotBox.prepend(button);
      }
      const [bx, by, bw, bh] = PLACES[story.place][spot]!.box;
      button.style.cssText = `left:${(bx / W) * 100}%;top:${(by / H) * 100}%;width:${(bw / W) * 100}%;height:${(bh / H) * 100}%`;
      button.setAttribute('aria-label', nameOf(spot));
      after = button;
    }
    for (const b of verbButtons) b.setAttribute('aria-pressed', String(b.dataset.verb === verb));
    const have = [...pocketBox.querySelectorAll<HTMLButtonElement>('button')].map(b => b.dataset.item);
    if (have.join() !== story.items.join()) {
      pocketBox.replaceChildren(
        ...story.items.map(item => {
          const b = document.createElement('button');
          b.type = 'button';
          b.dataset.item = item;
          b.textContent = lines[`item.${item}`];
          return b;
        })
      );
    }
    for (const b of pocketBox.querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.item === held));
    const talking = story.talk !== null && !busy();
    const wasTalking = !sayBox.hidden;
    sayBox.hidden = !talking;
    verbBox.hidden = pocketBox.hidden = talking;
    if (talking) {
      sayBox.replaceChildren(
        ...choices(story).map(c => {
          const b = document.createElement('button');
          b.type = 'button';
          b.dataset.choice = c.id;
          b.textContent = lines[c.line];
          return b;
        })
      );
      sayBox.querySelector('button')?.focus({ preventScroll: true });
    } else if (wasTalking && !busy()) {
      verbButtons[0].focus({ preventScroll: true });
    }
    root.classList.toggle('is-busy', busy());
    sayWhat();
  }

  function place(who: Speaker): void {
    const at = mouthOf(who, story.place, x, sitting);
    const half = Math.min(50, (speech.offsetWidth / 2 / (stage.clientWidth || 1)) * 100 + 1);
    const tall = ((speech.offsetHeight + 4) / (stage.clientHeight || 1)) * 100;
    speech.style.left = `${Math.min(100 - half, Math.max(half, (at.x / W) * 100))}%`;
    speech.style.top = `${Math.max(tall, (at.y / H) * 100)}%`;
  }

  function cue(name: Cue): void {
    sound.cue(name);
    if (name === 'place') {
      x = story.place === 'harbour' ? 66 : 556;
      face = story.place === 'harbour' ? 1 : -1;
    }
    if (name === 'steak') steak = 0;
    if (name === 'door') door = true;
    if (name === 'end') finish();
  }

  /** Shows the next beat, or gives the player their hands back. */
  function next(): void {
    speaking = null;
    speech.hidden = true;
    left = 0;
    steak = null;
    const beat = queue.shift();
    if (!beat) {
      if (!story.flags.done) store(story);
      refresh();
      return;
    }
    if ('line' in beat) {
      speaking = beat.who;
      sitting = beat.line.startsWith('open.') && !['open.pockets', 'open.receipt', 'open.shoe', 'open.fog'].includes(beat.line);
      const text = lines[beat.line];
      speech.textContent = text;
      speech.dataset.who = beat.who;
      speech.hidden = false;
      left = readingTime(text);
      place(beat.who);
      if (beat.who === 'gull') sound.gull();
    } else {
      beat.change(story);
      left = beat.cue ? (PAUSE[beat.cue] ?? 0) : 0;
      if (beat.cue) cue(beat.cue);
      if (left === 0 && playing) return next();
    }
    refresh();
  }

  function tell(beats: Beat[]): void {
    if (beats.length === 0) return refresh();
    queue = beats;
    verb = null;
    held = null;
    next();
  }

  function walkTo(to: number, then: (() => void) | null): void {
    going = { to, then };
    if (Math.abs(to - x) > 2) face = to > x ? 1 : -1;
  }

  function touch(spot: Spot): void {
    const v = verb ?? plain(spot);
    const item = held ?? undefined;
    if (v === 'give' && !item) return tell(act(story, v, spot));
    const there = PLACES[story.place][spot]!;
    walkTo(there.stand, () => {
      const middle = there.box[0] + there.box[2] / 2;
      if (Math.abs(middle - x) > 6) face = middle > x ? 1 : -1;
      tell(act(story, v, spot, item));
    });
  }

  function pocket(item: Item): void {
    const v = verb ?? 'look';
    if ((v === 'use' && !ALONE.includes(item)) || v === 'give') {
      held = held === item ? null : item;
      refresh();
      return;
    }
    tell(handle(story, v, item));
  }

  function finish(): void {
    playing = false;
    store(null);
    if (!audio.playEnding('end')) audio.stop();
    el('end-overlay').style.display = '';
    el('again-btn').focus({ preventScroll: true });
  }

  function start(from: Story | null): void {
    story = from ?? createStory();
    queue = [];
    left = 0;
    door = false;
    sitting = !from;
    going = null;
    verb = held = pointed = null;
    x = story.place === 'harbour' ? 200 : 290;
    face = 1;
    playing = true;
    el('start-overlay').style.display = 'none';
    el('end-overlay').style.display = 'none';
    audio.start();
    verbButtons[0].focus({ preventScroll: true });
    if (from) refresh();
    else tell(begin());
  }

  const loop = createGameLoop(
    dt => {
      clock += dt;
      if (!playing) return;
      if (Math.floor(clock) !== second) {
        second = Math.floor(clock);
        sound.ambience(story.weather, second);
      }
      if (steak !== null) steak += dt;
      if (left > 0) {
        left -= dt;
        if (left <= 0) next();
      } else if (going) {
        const gap = going.to - x;
        const step = WALK * dt;
        if (Math.abs(gap) <= step) {
          x = going.to;
          const { then } = going;
          going = null;
          then?.();
        } else {
          x += Math.sign(gap) * step;
          const before = Math.floor(stride / Math.PI);
          stride += dt * 9;
          if (Math.floor(stride / Math.PI) !== before) sound.step();
        }
      }
    },
    () =>
      renderer.draw({
        story,
        paco: { x, face, stride, walking: going !== null, talking: speaking === 'paco', sitting, boot: story.items.includes('boot'), casks: Number(story.items.includes('empty')) + Number(story.items.includes('full')), clock },
        speaking,
        clock,
        steak,
        door,
        still: calm.matches
      })
  );

  // While something is being said, anything at all hurries it along.
  root.addEventListener(
    'click',
    e => {
      if (!playing || !busy() || (e.target as Element).closest('.game-header')) return;
      e.stopPropagation();
      e.preventDefault();
      next();
    },
    true
  );
  listenUntilSwap(
    window,
    'keydown',
    e => {
      if (!playing || e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.('.game-header, a')) return;
      if (busy()) {
        if (e.key !== ' ' && e.key !== 'Enter' && e.key !== '.') return;
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) next();
        return;
      }
      const at = Number(e.key) - 1;
      if (story.talk === null && verbButtons[at]) pickVerb(verbButtons[at].dataset.verb as Verb);
      else if (story.talk !== null) sayBox.querySelectorAll('button')[at]?.click();
    },
    true
  );

  verbBox.addEventListener('click', e => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (b) pickVerb(b.dataset.verb as Verb);
  });
  pocketBox.addEventListener('click', e => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (b) pocket(b.dataset.item as Item);
  });
  sayBox.addEventListener('click', e => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button');
    if (b) tell(choose(story, b.dataset.choice!));
  });
  const spotOf = (e: Event) => (e.target as Element).closest<HTMLButtonElement>('button')?.dataset.spot as Spot | undefined;
  spotBox.addEventListener('click', e => {
    const spot = spotOf(e);
    if (story.talk) return;
    if (spot) touch(spot);
    else walkTo(Math.min(W - 30, Math.max(30, renderer.toLogical(e).x)), null);
  });
  const point = (e: Event) => {
    pointed = spotOf(e) ?? null;
    sayWhat();
  };
  for (const type of ['pointerover', 'focusin']) spotBox.addEventListener(type, point);
  for (const type of ['pointerleave', 'focusout']) {
    spotBox.addEventListener(type, () => {
      pointed = null;
      sayWhat();
    });
  }
  listenUntilSwap(window, 'resize', () => {
    if (speaking) place(speaking);
  });

  const saved = load();
  if (saved) {
    const on = el('resume-btn');
    on.hidden = false;
    on.addEventListener('click', () => start(saved));
    el('start-btn').textContent = lines['ui.again'];
    story = saved;
  }
  el('start-btn').addEventListener('click', () => start(null));
  el('again-btn').addEventListener('click', () => start(null));
  listenUntilSwap(document, 'visibilitychange' as keyof WindowEventMap, () => audio.setPaused(document.hidden));
  document.addEventListener('astro:before-swap', () => audio.dispose(), { once: true });
  sitting = !saved;
  loop.start();
}
