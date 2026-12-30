/**
 * A phone's own way back, a swipe in from the edge or a button at the foot of the screen, leaves the page, and with it a race and all there was of it.
 * While there is anywhere to go back to in the game, one step of the browser's history belongs to the game, and going back uses that up instead.
 */
export interface WayBack {
  /** Whether there is somewhere to go back to from here. */
  within(yes: boolean): void;
}

export function createWayBack(listen: (heard: () => void) => void, back: () => void): WayBack {
  /** Whether the step is there to be used, and whether it is wanted. A page loaded again finds the one it laid before, and takes it over. */
  let [ours, wanted] = [Boolean((history.state as { paddock?: boolean } | null)?.paddock), false];
  const lay = (): void => {
    if (ours || !wanted) return;
    try {
      history.pushState({ paddock: true }, '');
      ours = true;
    } catch {
      // A frame may forbid it: then going back leaves, as it always did.
    }
  };
  listen(() => {
    if (!ours) return;
    ours = false;
    // On the title there is nowhere left to go but out.
    if (!wanted) return history.back();
    back();
    lay();
  });
  return {
    within(yes) {
      wanted = yes;
      lay();
    }
  };
}
