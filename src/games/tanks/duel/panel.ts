/**
 * The card a match on two devices is arranged on, and the line under the
 * header that says whose turn it is: inviting, joining, carrying on after a
 * reload, and how it ends when it cannot go on. The match itself stays in
 * `game.ts`, which is told when to begin and asked for nothing else.
 */
import { createConfirmPrompt, listenUntilSwap } from '../../engine';
import { drawCode, fragment, readInvite } from './invite';
import type { Duel, Seat } from './link';
import type { ArenaType } from '../terrain';
import type { Difficulty } from '../ai';

/** Every string of the card, composed on the page under these keys. */
export type DuelWords = { [key: string]: string };

export interface PanelHooks {
  /** The friend is here, or a match is being carried on. */
  begin(duel: Duel): void;
  /** Something came in, or the connection changed. */
  changed(): void;
  /** The match is over for good and the start card is to come back. */
  closed(): void;
  /** Whether a finished match is on screen, which a friend's leaving should not cover. */
  finished(): boolean;
  /** Whether a shot already fired has yet to land here. */
  pending(): boolean;
}

export interface DuelPanel {
  /** Asks a friend to a match on this battlefield. */
  invite(arena: ArenaType, level: Difficulty): void;
  status(text: string): void;
  /** Ends the match with a reason the player can read. */
  stop(why: 'left' | 'astray' | 'spent'): void;
  /** Leaves without asking, from a match that is already decided. */
  leave(): void;
  /** Asked every frame: ends the match once a friend who left has had their last shot land. */
  check(): void;
  readonly asking: boolean;
}

export function createDuelPanel(words: DuelWords, start: HTMLElement, hooks: PanelHooks): DuelPanel {
  const el = (id: string) => document.getElementById(id) as HTMLElement;
  const card = el('duel-overlay');
  const title = el('duel-title');
  const text = el('duel-text');
  const code = el('duel-code') as HTMLCanvasElement;
  const share = el('duel-share');
  const address = el('duel-link') as HTMLInputElement;
  const copy = el('duel-copy');
  const send = el('duel-send');
  const note = el('duel-note');
  const go = el('duel-go') as HTMLButtonElement;
  const bar = el('duel-bar');
  const line = el('duel-status');
  let duel: Duel | null = null;
  let playing = false;
  let asking = false;
  /** The card on show, or the last one that was. */
  let shown = '';
  let onGo = () => {};
  let onBack = () => {};
  /** Goes up whenever the player moves on, so that a slow start cannot come back over it. */
  let turn = 0;
  /** The page has been left, which is not to leave the match. */
  let away = false;

  function show(name: string, action = '', act = () => {}): void {
    shown = name;
    title.textContent = words[`${name}Title`];
    text.textContent = words[`${name}Text`];
    note.hidden = name !== 'invite' && name !== 'join';
    share.hidden = name !== 'invite';
    go.hidden = !action;
    go.textContent = action && words[action];
    onGo = act;
    onBack = () => {};
    start.style.display = 'none';
    card.style.display = 'flex';
  }

  function clearAddress(): void {
    if (readInvite(location.hash)) history.replaceState(history.state, '', location.pathname + location.search);
  }

  /** Back to the start card. */
  function reset(): void {
    turn++;
    duel?.leave();
    duel = null;
    playing = false;
    asking = false;
    bar.hidden = true;
    card.style.display = 'none';
    clearAddress();
    hooks.closed();
  }

  function heard(): void {
    if (!duel) return;
    check();
    if (!duel) return;
    if (playing) hooks.changed();
    else if (duel.met()) begin();
    else if (shown === 'joining' || shown === 'invite') text.textContent = duel.unreachable() ? words.offline : words[`${shown}Text`];
  }

  /** A friend may fire the winning shot and go at once. It still has to be seen here. */
  function check(): void {
    if (duel?.seat.record.theirs?.left && !(playing && (hooks.finished() || hooks.pending()))) stop('left');
  }

  function begin(): void {
    if (!duel) return;
    playing = true;
    card.style.display = 'none';
    bar.hidden = false;
    duel.begin();
    hooks.begin(duel);
  }

  async function open(seat: Seat): Promise<void> {
    const mine = ++turn;
    try {
      const { openDuel } = await import('./link');
      const opened = await openDuel(seat, () => {
        if (mine === turn) heard();
      });
      if (mine !== turn) {
        if (away) opened.close();
        else opened.leave();
        return;
      }
      duel = opened;
      if (seat.begun) begin();
      heard();
    } catch {
      if (mine === turn) show('failed');
    }
  }

  function stop(why: 'left' | 'astray' | 'spent'): void {
    turn++;
    prompt.dismiss();
    asking = false;
    duel?.leave();
    duel = null;
    playing = false;
    bar.hidden = true;
    clearAddress();
    hooks.closed();
    show(why);
  }

  async function invite(arena: ArenaType, level: Difficulty): Promise<void> {
    const mine = ++turn;
    show('invite');
    try {
      const link = await import('./link');
      const made = link.invite(arena, level);
      if (mine !== turn) return;
      const seat = link.newSeat(made, 'host');
      // Before the address says so: a reload from here on has to find a host, not a guest.
      link.saveSeat(seat);
      address.value = location.origin + location.pathname + fragment(made);
      // A reload, or a phone that let the page go while the link was being sent, comes back to this match.
      history.replaceState(history.state, '', fragment(made));
      await drawCode(code, address.value);
      if (mine === turn) await open(seat);
    } catch {
      if (mine === turn) show('failed');
    }
  }

  /** What the page's own address asks for: a friend's invite, or a match to go on with. */
  async function arrive(): Promise<void> {
    const invited = readInvite(location.hash);
    if (!invited || duel) return;
    const mine = ++turn;
    try {
      const link = await import('./link');
      if (mine !== turn) return;
      const saved = link.savedSeat(invited.key);
      if (saved?.begun) {
        show('resume', 'resume', () => {
          show('joining');
          void open(saved);
        });
        // Whoever will not carry on still owes the friend a word.
        onBack = () => void link.openDuel(saved, () => {}).then(left => left.leave());
      } else if (saved?.side === 'host') {
        show('invite');
        address.value = location.href;
        await drawCode(code, address.value);
        if (mine === turn) await open(saved);
      } else {
        show('join', 'join', () => {
          show('joining');
          void open(saved ?? link.newSeat(invited, 'guest'));
        });
      }
    } catch {
      if (mine === turn) show('failed');
    }
  }

  go.addEventListener('click', () => onGo());
  el('duel-back').addEventListener('click', () => {
    onBack();
    reset();
  });
  address.addEventListener('focus', () => address.select());
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(address.value);
      copy.textContent = words.copied;
      setTimeout(() => (copy.textContent = words.copy), 2000);
    } catch {
      address.focus();
    }
  });
  send.hidden = typeof navigator.share !== 'function';
  send.addEventListener('click', () => {
    // Closing the share sheet without sending is a rejection, and no fault.
    navigator.share({ title: document.title, url: address.value }).catch(() => {});
  });

  const prompt = createConfirmPrompt({
    overlay: el('duel-leave-overlay'),
    opener: el('duel-leave'),
    confirm: el('duel-leave-yes') as HTMLButtonElement,
    cancel: el('duel-leave-no') as HTMLButtonElement,
    canOpen: () => playing && !asking,
    isOpen: () => asking,
    onOpen: () => (asking = true),
    onCancel: () => (asking = false),
    onConfirm: () => {
      prompt.dismiss();
      reset();
    }
  });

  listenUntilSwap(window, 'hashchange', () => void arrive());
  const onSwap = () => {
    turn++;
    away = true;
    duel?.close();
    document.removeEventListener('astro:before-swap', onSwap);
  };
  document.addEventListener('astro:before-swap', onSwap);
  void arrive();

  return {
    invite: (arena, level) => void invite(arena, level),
    status(words) {
      if (line.textContent !== words) line.textContent = words;
    },
    stop,
    leave: reset,
    check,
    get asking() {
      return asking;
    }
  };
}
