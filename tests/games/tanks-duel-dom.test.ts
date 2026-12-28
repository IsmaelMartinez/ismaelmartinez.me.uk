/** @vitest-environment jsdom */
/**
 * The card and the relays of a match on two devices, against sockets that open
 * and fail on cue: what a player sees when the network or the friend goes away.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDuelPanel, type DuelPanel } from '../../src/games/tanks/duel/panel';
import { fragment } from '../../src/games/tanks/duel/invite';
import { newKey, openRoom } from '../../src/games/tanks/duel/room';
import { RELAYS, startRelays } from '../../src/games/tanks/duel/relays';
import { invite, newSeat, openDuel, saveSeat, type Duel } from '../../src/games/tanks/duel/link';

let drawn: Promise<void> = Promise.resolve();
vi.mock('../../src/games/tanks/duel/invite', async original => ({
  ...(await original<typeof import('../../src/games/tanks/duel/invite')>()),
  drawCode: () => drawn
}));

class Socket {
  static OPEN = 1;
  static all: Socket[] = [];
  readyState = 0;
  sent: string[] = [];
  onopen = () => {};
  onclose = () => {};
  onmessage = (_: { data: string }) => {};
  constructor(public url: string) {
    Socket.all.push(this);
  }
  send(text: string) {
    this.sent.push(text);
  }
  close() {
    this.readyState = 3;
  }
  opens() {
    this.readyState = 1;
    this.onopen();
  }
  fails() {
    this.readyState = 3;
    this.onclose();
  }
}

const KEY = newKey();
const LINK = fragment({ key: KEY, arena: 'mesa', level: 'gunner' });
const words = Object.fromEntries(
  ['joinTitle', 'joinText', 'join', 'joiningTitle', 'joiningText', 'inviteTitle', 'inviteText', 'offline', 'overTitle', 'leftTitle', 'leftText'].map(w => [w, w])
);
const el = (id: string) => document.getElementById(id)!;
const sockets = (n: number) => vi.waitFor(() => expect(Socket.all).toHaveLength(n), 3000);
const notes = (s: Socket) => s.sent.map(t => JSON.parse(t)).filter(m => m[0] === 'EVENT').map(m => m[1]);

beforeEach(() => {
  Socket.all = [];
  drawn = Promise.resolve();
  sessionStorage.clear();
  vi.stubGlobal('WebSocket', Socket);
  document.body.innerHTML = `<div id="start"></div><div id="duel-overlay"><h2 id="duel-title"></h2><p id="duel-text"></p>
    <canvas id="duel-code"></canvas><div id="duel-share"><input id="duel-link"><button id="duel-copy"></button><button id="duel-send"></button></div>
    <p id="duel-note"></p><button id="duel-go"></button><button id="duel-back"></button></div>
    <div id="duel-bar"><span id="duel-status"></span><button id="duel-leave"></button></div>
    <div id="duel-leave-overlay"><button id="duel-leave-yes"></button><button id="duel-leave-no"></button></div>`;
});
afterEach(() => {
  document.dispatchEvent(new Event('astro:before-swap'));
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

function panelWith(hooks: { finished?: () => boolean; pending?: () => boolean; begin?: (d: Duel) => void } = {}): DuelPanel {
  return createDuelPanel(words, el('start'), {
    begin: hooks.begin ?? (() => {}),
    changed: () => {},
    closed: () => {},
    finished: hooks.finished ?? (() => false),
    pending: hooks.pending ?? (() => false)
  });
}

/** A guest who has pressed Join. */
async function joined(panel: () => DuelPanel): Promise<DuelPanel> {
  history.replaceState(null, '', LINK);
  const made = panel();
  await vi.waitFor(() => expect(el('duel-title').textContent).toBe('joinTitle'), 3000);
  el('duel-go').click();
  await sockets(RELAYS.length);
  await vi.waitFor(() => expect(sessionStorage.getItem('tanks-duel')).not.toBeNull());
  return made;
}

describe('the card of a match on two devices', () => {
  it('says so when no relay can be reached, and goes back to waiting when one can', async () => {
    await joined(() => panelWith());
    Socket.all.slice(1).forEach(s => s.fails());
    expect(el('duel-text').textContent).toBe('joiningText');
    Socket.all[0].fails();
    expect(el('duel-text').textContent).toBe('offline');
    Socket.all[1].opens();
    expect(el('duel-text').textContent).toBe('joiningText');
  });

  it('says so when the relays answer but every one turns the note down, until one takes it', async () => {
    await joined(() => panelWith());
    Socket.all.forEach(s => s.opens());
    await vi.waitFor(() => Socket.all.forEach(s => expect(notes(s).length).toBeGreaterThan(0)));
    const answer = (s: Socket, taken: boolean) => s.onmessage({ data: JSON.stringify(['OK', notes(s).at(-1).id, taken, '']) });
    Socket.all.slice(1).forEach(s => answer(s, false));
    expect(el('duel-text').textContent).toBe('joiningText');
    answer(Socket.all[0], false);
    expect(el('duel-text').textContent).toBe('offline');
    answer(Socket.all[2], true);
    expect(el('duel-text').textContent).toBe('joiningText');
  });

  it('keeps the host a host when the page is reloaded before the code is drawn', async () => {
    drawn = new Promise(() => {});
    panelWith().invite('mesa', 'gunner');
    await vi.waitFor(() => expect(location.hash).toContain('.mesa'), 3000);
    document.dispatchEvent(new Event('astro:before-swap'));
    panelWith();
    await new Promise(done => setTimeout(done, 100));
    expect(el('duel-title').textContent).toBe('inviteTitle');
    expect(JSON.parse(sessionStorage.getItem('tanks-duel')!).side).toBe('host');
  });

  it('keeps a match that was still opening when the page was left, and drops one given up', async () => {
    const press = async () => {
      sessionStorage.clear();
      Socket.all = [];
      history.replaceState(null, '', LINK);
      panelWith();
      await vi.waitFor(() => expect(el('duel-title').textContent).toBe('joinTitle'), 3000);
      el('duel-go').click();
      expect(Socket.all).toHaveLength(0);
    };
    const settled = async () => {
      await sockets(RELAYS.length);
      await new Promise(done => setTimeout(done, 100));
      return sessionStorage.getItem('tanks-duel');
    };
    await press();
    document.dispatchEvent(new Event('astro:before-swap'));
    expect(JSON.parse((await settled())!).record.mine.left).toBe(false);
    await press();
    el('duel-back').click();
    expect(await settled()).toBeNull();
  });

  it('keeps the newer invite when one given up finishes opening after it', async () => {
    const kept = () => JSON.parse(sessionStorage.getItem('tanks-duel') ?? 'null')?.key;
    const [old, fresh] = [newSeat(invite('mesa', 'gunner'), 'host'), newSeat(invite('hills', 'gunner'), 'host')];
    saveSeat(old);
    const opening = openDuel(old, () => {});
    saveSeat(fresh);
    const late = await opening;
    expect(kept()).toBe(fresh.key);
    late.leave();
    await new Promise(done => setTimeout(done, 100));
    expect(kept()).toBe(fresh.key);
    const duel = await openDuel(fresh, () => {});
    duel.leave();
    expect(kept()).toBeUndefined();
  });

  it('lets the last shot of a friend who left land before it ends the match', async () => {
    let pending = true;
    let duel: Duel | null = null;
    const panel = await joined(() => panelWith({ pending: () => pending, begin: d => (duel = d) }));
    Socket.all[0].opens();
    // The host's own relays, sending to the guest's socket.
    const host = await startRelays(await openRoom(KEY), 'host', { changed() {}, message() {}, stamped() {} }, 0, ['wss://host']);
    const out = Socket.all[RELAYS.length];
    out.opens();
    host.send({ game: 0, moves: [], before: [], left: true });
    await vi.waitFor(() => expect(notes(out)).toHaveLength(1));
    const event = notes(out)[0];
    // Joined and gone in one note: nothing was played, so there is nothing to wait for.
    Socket.all[0].onmessage({ data: JSON.stringify(['EVENT', 'duel', event]) });
    await vi.waitFor(() => expect(el('duel-title').textContent).toBe('leftTitle'));
    expect(duel).toBeNull();

    // The same friend in the middle of a match.
    pending = true;
    document.dispatchEvent(new Event('astro:before-swap'));
    Socket.all = [];
    sessionStorage.clear();
    const again = await joined(() => panelWith({ pending: () => pending, begin: d => (duel = d) }));
    Socket.all[0].opens();
    host.send({ game: 0, moves: [], before: [], left: false });
    await vi.waitFor(() => expect(notes(out)).toHaveLength(2));
    Socket.all[0].onmessage({ data: JSON.stringify(['EVENT', 'duel', notes(out)[1]]) });
    await vi.waitFor(() => expect(duel).not.toBeNull());
    host.send({ game: 1, moves: [], before: [], left: true });
    await vi.waitFor(() => expect(notes(out)).toHaveLength(3));
    Socket.all[0].onmessage({ data: JSON.stringify(['EVENT', 'duel', notes(out)[2]]) });
    await vi.waitFor(() => expect(duel!.seat.record.theirs!.left).toBe(true));
    again.check();
    expect(el('duel-overlay').style.display).toBe('none');
    pending = false;
    again.check();
    expect(el('duel-title').textContent).toBe('leftTitle');
    host.close();
    panel.check();
  });

  it('stays closed when a host goes back while the code is being drawn again', async () => {
    sessionStorage.setItem(
      'tanks-duel',
      JSON.stringify({ key: KEY, arena: 'mesa', level: 'gunner', side: 'host', begun: false, stamp: 0, record: { mine: { game: 0, moves: [], before: [], left: false }, theirs: null, played: 0 } })
    );
    let draw = () => {};
    drawn = new Promise(done => (draw = done));
    history.replaceState(null, '', LINK);
    panelWith();
    await vi.waitFor(() => expect(el('duel-title').textContent).toBe('inviteTitle'), 3000);
    el('duel-back').click();
    draw();
    await new Promise(done => setTimeout(done, 100));
    expect(Socket.all).toHaveLength(0);
  });
});

describe('a reload', () => {
  it('goes on from the last note\'s second, so the friend does not take the next one for an old one', async () => {
    const { invite, newSeat, openDuel, savedSeat } = await import('../../src/games/tanks/duel/link');
    const made = invite('mesa', 'gunner');
    const first = await openDuel(newSeat(made, 'host'), () => {});
    Socket.all[0].opens();
    for (let i = 0; i < 4; i++) first.again();
    const before = await vi.waitFor(() => {
      const all = notes(Socket.all[0]);
      expect(new Set(all.map(n => n.created_at)).size).toBeGreaterThanOrEqual(4);
      return Math.max(...all.map(n => n.created_at));
    }, 3000);
    await vi.waitFor(() => expect(savedSeat(made.key)!.stamp).toBeGreaterThanOrEqual(before));
    first.close();
    Socket.all = [];
    const second = await openDuel(savedSeat(made.key)!, () => {});
    Socket.all[0].opens();
    second.leave();
    await vi.waitFor(() => expect(notes(Socket.all[0]).at(-1)?.created_at).toBeGreaterThan(before + 1), 3000);
    expect(sessionStorage.getItem('tanks-duel')).toBeNull();
  });
});
