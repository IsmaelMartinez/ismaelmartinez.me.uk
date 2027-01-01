/**
 * Who goes first where several things want the line and the page at once. What somebody is waiting for in front of the screen holds back whatever is
 * of a later rank, until it is there or has failed: the car on show before the circuit, and the circuit before the music and the voices of its crowd.
 */
export const RANK = { car: 0, circuit: 1, sound: 2 } as const;
type Rank = (typeof RANK)[keyof typeof RANK];

const held = new Map<Promise<void>, Rank>();

/** Has everything of a later rank wait for this. */
export function leads<T>(rank: Rank, work: Promise<T>): Promise<T> {
  const over = work.then(() => {}, () => {});
  held.set(over, rank);
  void over.then(() => held.delete(over));
  return work;
}
/** Settled once nothing of an earlier rank is still on its way. */
export async function myTurn(rank: Rank): Promise<void> {
  for (;;) {
    const before = [...held].filter(([, r]) => r < rank).map(([p]) => p);
    if (!before.length) return;
    await Promise.all(before);
  }
}
