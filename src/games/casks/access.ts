/** What whoever plays by keyboard or by ear is owed, and the picture does not say. */
import type { Speaker, Story } from './beats';
import type { Lines } from './lines/en';
import type { Spot } from './places';

/** Whether a key is the site's own business: a control outside the game keeps its keys, as do the game's header and its way past. */
export const keptFromGame = (target: Element, root: Element): boolean =>
  !!target.closest?.('.game-header, #skip-btn, #adrift, a') || (!!target.closest?.('button, input, select, textarea, summary') && !root.contains(target));

/**
 * Who is speaking, for a reader that cannot see where the balloon is: what the
 * sentence line calls them just now, so that nobody is named before their time.
 * Nobody says what is only told.
 */
export function speakerOf(who: Speaker, s: Story, lines: Lines, nameOf: (spot: Spot) => string): string | null {
  const called = (): string | null => {
    switch (who) {
      case 'title': return null;
      case 'paco': return lines['ui.paco'];
      // He has no name until it is last night, when he is there in the flesh.
      case 'fernando': return lines[s.night || s.place === 'night' ? 'ui.fernando' : 'ui.voice.head'];
      case 'crowd': return lines['ui.voice.crowd'];
      case 'mum': return lines['ui.voice.mum'];
      case 'plumber': return lines['ui.voice.plumber'];
      case 'gordon':
      case 'remei': return lines[s.flags.angels ? 'ui.voice.angel' : 'ui.voice.rafters'];
      case 'piper': return nameOf('band');
      case 'sheep': return nameOf('flock');
      case 'crab': return nameOf(s.place === 'deck' ? 'waiter' : 'crab');
      // Away from her table she is not one.
      case 'granny': return s.place === 'pub' ? nameOf('granny') : lines['spot.grannyOut'];
      default: return nameOf(who);
    }
  };
  const name = called();
  return name && name.charAt(0).toUpperCase() + name.slice(1);
}
