/**
 * The dialog a game on two phones is arranged in, with the league's table, and
 * the line under the cabinet that says how it is going. It opens the session
 * and closes it; `game.ts` is handed the session while there is a game in it
 * and only plays it.
 */
import { listenUntilSwap } from '../../engine/listen';
import { filterInitials, loadInitials, saveInitials } from '../../engine/highscores';
import { drawCode } from '../../tanks/duel/invite';
import type { Kind } from './note';
import type { Table } from './result';
import type { Seat, Session } from './session';

/** Every word of it, composed on the page. `{name}` is the friend. */
export type DuelWords = { [key: string]: string };

export interface PanelHooks {
  /** Whether a run is under way, which an invitation may not cover. */
  busy(): boolean;
  /** There is a game to play: the first of the room, or another. */
  begin(session: Session): void;
  /** Called inside a press, the only time a phone lets the sound begin. */
  unlock(): void;
  /** The room is closed and the cabinet is to go back to its title. */
  closed(): void;
}

export interface DuelPanel {
  /** Whether the dialog is up, and the keys are its own. */
  readonly open: boolean;
  /** Asks whether to leave the game being played. */
  askLeave(): void;
  /** Once a frame. */
  tick(): void;
}

const FRAGMENT = /^#calcio=([0-9a-f]{32})\.(match|pens)$/;
export function readInvite(hash: string): { key: string; kind: Kind } | null {
  const found = FRAGMENT.exec(hash);
  return found && { key: found[1], kind: found[2] as Kind };
}
export const fragment = (key: string, kind: Kind): string => `#calcio=${key}.${kind}`;

type View = 'setup' | 'invite' | 'join' | 'wait' | 'resume' | 'over' | 'cut' | 'left' | 'cheat' | 'failed' | 'leave' | 'league';
/** How long the last picture of a game is left alone before the result comes up over it. */
const LINGER_MS = 1600;

export function createDuelPanel(words: DuelWords, hooks: PanelHooks): DuelPanel | null {
  const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const dialog = el<HTMLDialogElement>('duel-dialog');
  if (!dialog || typeof dialog.showModal !== 'function') return null;
  const title = el('duel-title');
  const text = el('duel-text');
  const result = el('duel-result');
  const form = el('duel-form');
  const kinds = el('duel-kinds');
  const team = el<HTMLSelectElement>('duel-team');
  const name = el<HTMLInputElement>('duel-name');
  const share = el('duel-share');
  const address = el<HTMLInputElement>('duel-link');
  const copy = el('duel-copy');
  const send = el('duel-send');
  const note = el('duel-note');
  const table = el('duel-table');
  const go = el<HTMLButtonElement>('duel-go');
  const back = el<HTMLButtonElement>('duel-back');
  const opener = el<HTMLButtonElement>('duel-btn');
  const league = el<HTMLButtonElement>('league-btn');
  const idle = el('duel-idle');
  const bar = el('duel-bar');
  const line = el('duel-status');
  const count = el('duel-count');

  let session: Session | null = null;
  let view: View = 'setup';
  /** Whether the game is on, so that its beginning and its end are each seen once. */
  let playing = false;
  let onGo = () => {};
  /** Goes up whenever the player moves on, so that a slow start cannot come back over it. */
  let turn = 0;
  let linger: ReturnType<typeof setTimeout> | undefined;

  const friend = () => session?.names[1] || '';
  const say = (key: string) => (words[key] ?? '').replaceAll('{name}', friend());

  function show(next: View, action = '', act = () => {}): void {
    view = next;
    title.textContent = say(`${next}Title`);
    text.textContent = say(`${next}Text`);
    result.hidden = next !== 'over';
    form.hidden = next !== 'setup' && next !== 'join';
    kinds.hidden = next !== 'setup';
    share.hidden = next !== 'invite';
    note.hidden = next !== 'invite' && next !== 'join';
    table.hidden = next !== 'league' && next !== 'over';
    go.hidden = !action;
    go.disabled = false;
    go.textContent = say(action);
    onGo = act;
    back.textContent = say(next === 'leave' ? 'stay' : next === 'over' || next === 'cut' ? 'leave' : 'back');
    if (!dialog.open) dialog.showModal();
    // A press meant for the game should not be what ends it.
    if (next === 'leave') back.focus();
  }

  function hide(): void {
    if (dialog.open) dialog.close();
  }

  /** Back to an empty cabinet, telling the friend unless he is the one who went. */
  function reset(): void {
    turn++;
    clearTimeout(linger);
    const had = session;
    session = null;
    playing = false;
    had?.leave();
    if (readInvite(location.hash)) history.replaceState(history.state, '', location.pathname + location.search);
    bar.hidden = true;
    idle.hidden = false;
    if (had) hooks.closed();
  }

  /* -- the league -- */

  /** `YYYY-MM` as the page's language writes a month. */
  function month(season: string): string {
    const [year, m] = season.split('-').map(Number);
    const lang = document.documentElement.lang || 'en';
    return new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(year, m - 1, 1));
  }

  function fill(found: Table | null, own: string): void {
    const rows = table.querySelector('tbody') as HTMLElement;
    const caption = table.querySelector('caption') as HTMLElement;
    caption.textContent = found ? month(found.season) : '';
    rows.replaceChildren(
      ...(found?.rows ?? []).map((row, i) => {
        const tr = document.createElement('tr');
        if (row.id === own) tr.className = 'own';
        const cells = [i + 1, row.name, row.played, row.won, row.drawn, row.lost, `${row.goals[0]}-${row.goals[1]}`, row.points];
        tr.append(
          ...cells.map((value, at) => {
            const cell = document.createElement(at === 1 ? 'th' : 'td');
            if (at === 1) cell.scope = 'row';
            cell.textContent = String(value);
            return cell;
          })
        );
        return tr;
      })
    );
    table.querySelector('table')!.hidden = !found?.rows.length;
  }

  async function openLeague(): Promise<void> {
    const mine = ++turn;
    show('league');
    fill(null, '');
    text.textContent = say('leagueLoading');
    const { fetchLeague, ownPub, rowId } = await import('./league');
    const found = await fetchLeague();
    if (mine !== turn || view !== 'league') return;
    fill(found, rowId(ownPub()));
    text.textContent = say(!found ? 'leagueFailed' : found.rows.length ? 'leagueText' : 'leagueEmpty');
  }

  /* -- the room -- */

  function changed(): void {
    if (!session) return;
    if (session.stage === 'playing') {
      if (!playing) {
        playing = true;
        clearTimeout(linger);
        hide();
        idle.hidden = true;
        bar.hidden = false;
        hooks.begin(session);
        // With thumbs on the glass the line, the picture and the pad all have to be in view.
        if (el('btn-shoot')?.getClientRects().length) bar.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
      return;
    }
    if (session.stage === 'gone') {
      const why = session.end === 'cheat' ? 'cheat' : 'left';
      const names = friend();
      reset();
      show(why);
      text.textContent = (words[`${why}Text`] ?? '').replaceAll('{name}', names);
      return;
    }
    if (session.stage === 'over') {
      if (playing) {
        playing = false;
        linger = setTimeout(over, session.score ? LINGER_MS : 0);
      } else if (view === 'over' || view === 'cut') {
        over();
      } else if (!dialog.open || view === 'wait') {
        linger ??= setTimeout(over, 0);
      }
      return;
    }
    if (session.stage === 'meeting') {
      playing = false;
      if (view !== 'wait' || !dialog.open) show('wait');
    } else if (view === 'invite' || view === 'wait') {
      text.textContent = say(session.unreachable() ? 'offline' : `${view}Text`);
    }
  }

  /** The result, what the league made of it, and whether to play another. */
  function over(): void {
    linger = undefined;
    if (!session || session.stage !== 'over') return;
    const { score, teams, again, league: told, names } = session;
    show(score ? 'over' : 'cut', 'again', () => {
      session?.rematch();
      changed();
    });
    if (score && teams) {
      title.textContent = say(score[0] > score[1] ? 'won' : score[0] < score[1] ? 'lost' : 'drawn');
      result.textContent = `${names[0]} ${teams[0].code} ${score[0]} - ${score[1]} ${teams[1].code} ${names[1]}`;
      text.textContent = say(told.verdict ? `verdict-${told.verdict}` : 'verdict-wait');
      fill(null, '');
      if (told.table) {
        const { table: found } = told;
        void import('./league').then(({ ownPub, rowId }) => view === 'over' && fill(found, rowId(ownPub())));
      }
    }
    if (again.mine) {
      go.disabled = true;
      go.textContent = say('askedAgain');
    } else if (again.theirs) {
      text.textContent = say('wantsAgain');
    }
  }

  async function open(seat: Seat): Promise<void> {
    const mine = ++turn;
    try {
      const { openSession } = await import('./session');
      const opened = await openSession(seat, () => {
        // The first word can come before the session is in hand.
        if (mine === turn) queueMicrotask(changed);
      });
      if (mine !== turn) {
        opened.leave();
        return;
      }
      session = opened;
      changed();
    } catch {
      if (mine === turn) show('failed');
    }
  }

  /** The country and the three letters, once there are three letters. */
  function chosen(): [team: string, name: string] | null {
    const letters = filterInitials(name.value);
    if (!letters) {
      name.focus();
      name.reportValidity();
      return null;
    }
    saveInitials(letters);
    return [team.value, letters];
  }

  /** The letters he last signed a score with, unless he never chose any. */
  const remembered = () => loadInitials().replace(/^AAA$/, '');

  function setup(): void {
    show('setup', 'ask', () => void invite());
    name.value ||= remembered();
  }

  async function showInvite(seat: Seat): Promise<void> {
    const mine = ++turn;
    show('invite');
    address.value = location.origin + location.pathname + fragment(seat.key, seat.want);
    try {
      await drawCode(el<HTMLCanvasElement>('duel-code'), address.value);
      if (mine === turn) await open(seat);
    } catch {
      if (mine === turn) show('failed');
    }
  }

  async function invite(): Promise<void> {
    const picked = chosen();
    if (!picked) return;
    const mine = ++turn;
    const kind = (form.querySelector<HTMLInputElement>('input[name="duel-kind"]:checked')?.value ?? 'pens') as Kind;
    try {
      const { newSeat, keepSeat } = await import('./session');
      if (mine !== turn) return;
      const seat = newSeat('host', kind, ...picked);
      // Before the address says so: a reload from here on has to find a host, not a guest.
      keepSeat(seat);
      history.replaceState(history.state, '', fragment(seat.key, kind));
      await showInvite(seat);
    } catch {
      if (mine === turn) show('failed');
    }
  }

  /** What the page's own address asks for: a friend's invitation, or a room to go back into. */
  async function arrive(): Promise<void> {
    const invited = readInvite(location.hash);
    if (!invited || session || hooks.busy()) return;
    const mine = ++turn;
    try {
      const { newSeat, savedSeat } = await import('./session');
      if (mine !== turn) return;
      const saved = savedSeat(invited.key);
      if (saved?.theirs || (saved && saved.side === 'guest')) {
        // A press, because the sound needs one.
        show('resume', 'resume', () => {
          show('wait');
          void open(saved);
        });
      } else if (saved) {
        await showInvite(saved);
      } else {
        show('join', 'join', () => {
          const picked = chosen();
          if (!picked) return;
          show('wait');
          void open(newSeat('guest', invited.kind, ...picked, invited.key));
        });
        text.textContent = say(invited.kind === 'match' ? 'joinMatch' : 'joinPens');
        name.value ||= remembered();
      }
    } catch {
      if (mine === turn) show('failed');
    }
  }

  /* -- the buttons -- */

  go.addEventListener('click', () => {
    hooks.unlock();
    onGo();
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    hooks.unlock();
    onGo();
  });
  function goBack(): void {
    if (view === 'leave') {
      hide();
      // Or the next space bar, which is a shot, would press the button that asked.
      (document.activeElement as HTMLElement | null)?.blur();
      // The game may have ended behind the question.
      changed();
      return;
    }
    hide();
    reset();
  }
  back.addEventListener('click', goBack);
  dialog.addEventListener('cancel', e => {
    e.preventDefault();
    goBack();
  });
  opener.addEventListener('click', setup);
  league.addEventListener('click', () => void openLeague());
  el('duel-leave').addEventListener('click', () => askLeave());
  address.addEventListener('focus', () => address.select());
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(address.value);
      copy.textContent = say('copied');
      setTimeout(() => (copy.textContent = say('copy')), 2000);
    } catch {
      address.focus();
    }
  });
  send.hidden = typeof navigator.share !== 'function';
  send.addEventListener('click', () => {
    // Closing the share sheet without sending is a rejection, and no fault.
    navigator.share({ title: document.title, url: address.value }).catch(() => {});
  });

  function askLeave(): void {
    if (!playing || dialog.open) return;
    show('leave', 'leave', () => {
      hide();
      reset();
    });
  }

  listenUntilSwap(window, 'hashchange', () => void arrive());
  document.addEventListener(
    'astro:before-swap',
    () => {
      turn++;
      clearTimeout(linger);
      session?.close();
      session = null;
    },
    { once: true }
  );
  void arrive();

  const put = (at: HTMLElement, words: string) => {
    if (at.textContent !== words) at.textContent = words;
  };

  return {
    get open() {
      return dialog.open;
    },
    askLeave,
    tick() {
      const busy = hooks.busy();
      if (opener.disabled !== busy) {
        opener.disabled = busy;
        // An invitation opened in the middle of a run has waited for the end of it.
        if (!busy) void arrive();
      }
      if (!session || !playing) return;
      const s = session.shootout;
      const choosing = s?.phase === 'aim';
      const key = choosing ? (s.turn === 0 ? 'yourKick' : 'yourSave') : session.pending ? 'waiting' : 'against';
      put(line, say(key));
      put(count, choosing ? String(Math.max(0, Math.ceil(s.timer))) : '');
    }
  };
}
