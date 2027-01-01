/**
 * Where the keyboard was on the way through the menus, so that the way back ends where one set out from and not on the red button.
 * A screen is known by its heading, since each is built anew every time it comes up. One that is left backwards is forgotten.
 */
const CONTROLS = 'button, summary, input, .gp-out';
const label = (b: Element): string => b.getAttribute('aria-label') ?? b.textContent ?? '';
const known = (el: Element): string => el.querySelector('h1, h2')?.textContent || el.className;

type Found = () => HTMLElement | null;
const none: Found = () => null;

export function createTrail(): (left: Element | null, on: Element | null, next: Element | null, anew: boolean) => Found {
  let trail: { name: string; on?: { label: string; at: number } }[] = [];
  /**
   * `left` is the screen that was up and `on` the control of it last pressed or stood on; `next` is the one coming, and `anew` if
   * nobody asked for it. Gives what finds the control of it to stand on, to be asked once everything is on it, or finds nothing where
   * the screen's own first will do: on the way forward, that is. Driving, a film or a wait starts the trail afresh.
   */
  return (left, on, next, anew) => {
    const top = trail.at(-1);
    if (top && left && on && left.contains(on)) top.on = { label: label(on), at: [...left.querySelectorAll(CONTROLS)].indexOf(on) };
    if (anew || !next || next.matches('.gp-load, .gp-scene')) trail = [];
    if (!next || next.matches('.gp-load, .gp-scene')) return none;
    const name = known(next);
    const k = trail.findIndex(q => q.name === name);
    if (k < 0) {
      trail.push({ name });
      return none;
    }
    trail.length = k + 1;
    const was = trail[k].on;
    if (!was) return none;
    // By its words, and where those have changed, as on the car that has been swapped or beside a new name, by its place.
    return () => {
      const all = [...next.querySelectorAll<HTMLElement>(CONTROLS)];
      return all.find(b => label(b) === was.label) ?? all[was.at] ?? null;
    };
  };
}
