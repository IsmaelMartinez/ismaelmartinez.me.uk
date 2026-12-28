/**
 * Tank Duel from two devices (#540): two copies of the match that tell each
 * other nothing but their shots have to stay the same match, whatever the
 * relays do with the notes and whenever a device is reloaded.
 */
import { describe, expect, it } from 'vitest';
import { createMatch, fire, startRound, tickMatch, WINS_PER_MATCH, type MatchState } from '../../src/games/tanks/match';
import { layGun, matchOver, moveOf, newRecord, nextGame, openMatch, readNote, receive, replay, spent, takeMove, type Record } from '../../src/games/tanks/duel/moves';
import { chooseAiShot, type Difficulty } from '../../src/games/tanks/ai';
import { WEAPON_IDS } from '../../src/games/tanks/weapons';
import { newKey, openRoom } from '../../src/games/tanks/duel/room';
import { fragment, readInvite } from '../../src/games/tanks/duel/invite';
import { seededRng } from '../../src/games/engine';
import type { ArenaType } from '../../src/games/tanks/terrain';

const SEED = 20261228;

interface Device {
  match: MatchState;
  record: Record;
  /** Ticks this device idles before it acts, so that no two act on the same one. */
  slow: number;
}

const device = (seat: number, arena: ArenaType, slow: number, difficulty: Difficulty = 'gunner'): Device => {
  const match = createMatch({ mode: 'online', arena, seat, difficulty });
  return { match, record: newRecord(), slow };
};

const note = (d: Device) => JSON.parse(JSON.stringify(d.record.mine)) as unknown;
/** Delivers through the same reader the network's notes go through. */
const deliver = (to: Device, sent: unknown) => {
  const read = readNote(sent);
  expect(read).not.toBeNull();
  receive(to.record, read!);
};

/** What the two devices have to agree on, and all a player can see of the match. */
const picture = ({ match: m }: Device) => ({
  ground: m.ground,
  tanks: m.tanks.map(({ x, y, hp, ammo }) => ({ x, y, hp, ammo })),
  wind: m.wind,
  wins: m.wins,
  current: m.current,
  phase: m.phase,
  totals: [m.ledger.total(0), m.ledger.total(1)]
});

function settle(d: Device): void {
  for (let i = 0; d.match.phase === 'fly'; i++) {
    expect(i).toBeLessThan(5000);
    tickMatch(d.match, 1 / 60);
  }
  for (let i = 0; i < d.slow; i++) tickMatch(d.match, 1 / 60);
}

/** Plays one match out on both devices. `after` runs between shots. */
function play(devices: Device[], hand: () => number, after: (shots: number) => void = () => {}): number {
  devices.forEach((d, seat) => {
    openMatch(d.match, SEED, d.record.mine.game, seat);
    startRound(d.match);
  });
  for (let shots = 1; shots < 500; shots++) {
    const [shooter, other] = devices[0].match.current === 0 ? devices : [devices[1], devices[0]];
    const m = shooter.match;
    const [me, foe] = [m.tanks[m.current], m.tanks[1 - m.current]];
    const aim = chooseAiShot(m.ground, 800, 450, { x: me.x, y: me.y - 14 }, { x: foe.x, y: foe.y }, m.wind, 0.75, hand);
    me.angle = Math.min(175, Math.max(5, aim.angle));
    me.power = Math.min(100, Math.max(10, aim.power));
    me.weapon = WEAPON_IDS.filter(id => me.ammo[id] > 0)[Math.floor(hand() * 4) % WEAPON_IDS.filter(id => me.ammo[id] > 0).length];
    shooter.record.mine.moves.push(moveOf(m));
    fire(m);
    settle(shooter);

    deliver(other, note(shooter));
    const move = takeMove(other.record);
    expect(move).not.toBeNull();
    expect(layGun(other.match, move!)).toBe(true);
    fire(other.match);
    settle(other);
    expect(picture(other)).toEqual(picture(shooter));
    after(shots);
    if (matchOver(m)) return shots;
    if (m.phase === 'round-over') devices.forEach(d => startRound(d.match));
  }
  throw new Error('the match never ended');
}

describe('a match on two devices', () => {
  it.each(['hills', 'canyon', 'mesa', 'ridges', 'bunker'] as const)('stays one match to its last shot on %s', arena => {
    const devices = [device(0, arena, 0), device(1, arena, 7)];
    play(devices, seededRng(99));
    expect(Math.max(...devices[1].match.wins)).toBe(WINS_PER_MATCH);
    expect(devices[1].match.ledger.total(0) + devices[1].match.ledger.total(1)).toBeGreaterThan(0);
  });

  it.each(['rookie', 'veteran'] as const)('stays one match in the wind of %s', level => {
    const devices = [device(0, 'hills', 0, level), device(1, 'hills', 7, level)];
    play(devices, seededRng(99));
    expect(Math.max(...devices[1].match.wins)).toBe(WINS_PER_MATCH);
    expect(devices[1].match.ledger.total(0) + devices[1].match.ledger.total(1)).toBeGreaterThan(0);
  });

  it('is picked up by a reloaded device wherever it was', () => {
    const devices = [device(0, 'bunker', 0), device(1, 'bunker', 3)];
    let places = 0;
    play(devices, seededRng(5), () => {
      devices.forEach((d, seat) => {
        const fresh = device(seat, 'bunker', 0);
        fresh.record = { mine: readNote(note(d))!, theirs: d.record.theirs && readNote(JSON.parse(JSON.stringify(d.record.theirs))), played: 0 };
        // The shooter has yet to hear of nothing, the other has heard it all.
        expect(replay(fresh.match, fresh.record, SEED)).toBe(true);
        expect(picture(fresh)).toEqual(picture(d));
        expect(fresh.record.played).toBe(d.record.played);
        places++;
      });
    });
    expect(places).toBeGreaterThan(10);
  });

  it('shows a friend the end of one match when the next has already begun', () => {
    const devices = [device(0, 'hills', 0), device(1, 'hills', 0)];
    const shots = play(devices, seededRng(12));
    const [ahead, behind] = devices;
    const first = ahead.match.ground;
    nextGame(ahead.record);
    // The one who is behind lost everything it had heard, and gets only the newest note.
    behind.record.theirs = null;
    behind.record.played = 0;
    deliver(behind, note(ahead));
    expect(replay(behind.match, behind.record, SEED)).toBe(true);
    expect(matchOver(behind.match)).toBe(true);
    expect(behind.record.played + behind.record.mine.moves.length).toBe(shots);

    nextGame(behind.record);
    expect(takeMove(behind.record)).toBeNull();
    play(devices, seededRng(13));
    expect(ahead.match.ground).not.toEqual(first);
  });

  it('stops a device whose match is not the one the shot was fired in', () => {
    const m = createMatch({ mode: 'online' });
    openMatch(m, SEED, 0, 0);
    startRound(m);
    const move = moveOf(m);
    expect(layGun(m, { ...move, was: [100, 99, 0, 0] })).toBe(false);
    m.tanks[m.current].ammo.heavy = 0;
    expect(layGun(m, { ...move, weapon: 'heavy' })).toBe(false);
    expect(layGun(m, move)).toBe(true);
  });
});

describe('notes', () => {
  const move = { angle: 60, power: 55, weapon: 'missile' as const, was: [100, 100, 0, 0] };
  const make = (game: number, shots: number, left = false) => ({ game, moves: Array(shots).fill(move), before: [], left });

  it('files only what is newer, since a slow relay brings old copies late', () => {
    const r = newRecord();
    expect(receive(r, make(0, 2))).toBe(true);
    expect(receive(r, make(0, 1))).toBe(false);
    expect(receive(r, make(0, 2))).toBe(false);
    expect(receive(r, make(1, 0))).toBe(true);
    expect(receive(r, make(0, 9))).toBe(false);
    expect(receive(r, make(1, 0, true))).toBe(true);
  });

  it('can always be read by the friend, up to the last shot a match allows', () => {
    const r = newRecord();
    let shots = 0;
    for (; !spent(r) && shots < 1000; shots++) r.mine.moves.push(move);
    expect(shots).toBeGreaterThan(100);
    expect(readNote({ ...r.mine, before: r.mine.moves, left: true })).not.toBeNull();
  });

  it('turns down whatever is not one', () => {
    expect(readNote(make(0, 1))).toEqual(make(0, 1));
    for (const bad of [
      null, 'x', {}, make(-1, 0), make(0.5, 0), make(0, 201),
      { ...make(0, 0), moves: [{ ...move, angle: 176 }] },
      { ...make(0, 0), moves: [{ ...move, power: NaN }] },
      { ...make(0, 0), moves: [{ ...move, weapon: 'nuke' }] },
      { ...make(0, 0), moves: [{ ...move, was: [100] }] }
    ]) expect(readNote(bad)).toBeNull();
  });
});

describe('the invite', () => {
  it('survives the trip through a link and refuses a damaged one', () => {
    const made = { key: newKey(), arena: 'mesa' as const, level: 'veteran' as const };
    expect(readInvite(fragment(made))).toEqual(made);
    for (const bad of ['', '#duel=', fragment(made).slice(0, -1), fragment(made).replace('mesa', 'moon'), fragment(made).replace('.veteran', '')]) expect(readInvite(bad)).toBeNull();
  });

  it('is what opens the notes, and another room cannot', async () => {
    const key = newKey();
    const [here, there, elsewhere] = await Promise.all([openRoom(key), openRoom(key), openRoom(newKey())]);
    const sealed = await here.seal({ hello: 1 });
    expect(sealed).not.toContain('hello');
    expect(await there.open(sealed)).toEqual({ hello: 1 });
    expect(await elsewhere.open(sealed)).toBeNull();
    expect(there.name).toBe(here.name);
    expect(elsewhere.name).not.toBe(here.name);
  });
});
