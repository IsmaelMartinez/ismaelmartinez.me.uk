/**
 * One device's end of a match on two: the room, the relays, and the record of
 * shots kept in this tab so that a reload can pick the match up again. Loaded
 * only when somebody plays this way, since it brings the signing code along.
 */
import { newKey, openRoom, isKey, type Side } from './room';
import { startRelays } from './relays';
import { newRecord, nextGame, readNote, receive, takeMove, type Move, type Record } from './moves';
import type { ArenaType } from '../terrain';
import type { Difficulty } from '../ai';

const SAVED = 'tanks-duel';
/** The room the saved seat belongs to: the last one turned to. One given up may still be opening, and must not touch it. */
let held = '';

export interface Invite {
  key: string;
  arena: ArenaType;
  /** How the wind blows and how much of the line of fire is drawn, for both. */
  level: Difficulty;
}
export interface Seat extends Invite {
  side: Side;
  /** Whether the match has begun, so that a reload asks to carry on. */
  begun: boolean;
  /** The second on this side's last note. A reload has to go on from it, or relays keep the older note. */
  stamp: number;
  record: Record;
}

export interface Duel {
  readonly seat: Seat;
  readonly seed: number;
  /** Whether any relay is open and takes this side's notes. */
  online(): boolean;
  /** Whether every relay has failed or turns this side's notes down. */
  unreachable(): boolean;
  /** Whether the friend has been heard from at all. */
  met(): boolean;
  begin(): void;
  shot(move: Move): void;
  take(): Move | null;
  again(): void;
  /** Tells the friend, forgets the match and lets the relays go. */
  leave(): void;
  /** Lets the relays go and keeps the match for a return. */
  close(): void;
}

export const invite = (arena: ArenaType, level: Difficulty): Invite => ({ key: newKey(), arena, level });
export const newSeat = (from: Invite, side: Side): Seat => ({ ...from, side, begun: false, stamp: 0, record: newRecord() });

export function saveSeat(seat: Seat): void {
  held = seat.key;
  try {
    sessionStorage.setItem(SAVED, JSON.stringify(seat));
  } catch {
    // Without storage a reload loses the match, and nothing else does.
  }
}

/** The seat this tab last had in this room, after a reload. */
export function savedSeat(key: string): Seat | null {
  try {
    const seat = JSON.parse(sessionStorage.getItem(SAVED) ?? 'null') as Seat | null;
    return seat && isKey(seat.key) && seat.key === key && readNote(seat.record?.mine) ? seat : null;
  } catch {
    return null;
  }
}

export async function openDuel(seat: Seat, changed: () => void): Promise<Duel> {
  held = seat.key;
  const room = await openRoom(seat.key);
  const { record } = seat;
  const seed = new DataView((await room.secret('seed')).buffer).getUint32(0);
  let left = false;
  const keep = () => {
    if (!left && held === seat.key) saveSeat(seat);
  };
  const relays = await startRelays(room, seat.side, {
    changed,
    stamped(second) {
      seat.stamp = second;
      keep();
    },
    message(value) {
      const note = readNote(value);
      if (!note || !receive(record, note)) return;
      keep();
      changed();
    }
  }, seat.stamp);
  const say = () => {
    keep();
    relays.send(record.mine);
  };
  say();
  return {
    seat,
    seed,
    online: () => relays.open() > 0 && !relays.down(),
    unreachable: () => relays.down(),
    met: () => record.theirs !== null,
    begin() {
      seat.begun = true;
      keep();
    },
    shot(move) {
      record.mine.moves.push(move);
      say();
    },
    take: () => takeMove(record),
    again() {
      nextGame(record);
      say();
    },
    leave() {
      record.mine.left = left = true;
      relays.send(record.mine);
      try {
        if (held === seat.key) sessionStorage.removeItem(SAVED);
      } catch {
        // Nothing was kept, then.
      }
      relays.close();
    },
    close: () => relays.close()
  };
}
