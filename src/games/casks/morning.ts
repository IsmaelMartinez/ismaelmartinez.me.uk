/** The first minute of it: the fog goes when it is complained about, and nobody is left to find that out by themselves. */
import { again, ask, asked, paco, say, times, type Beat, type Story } from './beats';

/** How many things he tries in that fog before somebody has had enough of it. */
export const PATIENCE = 5;

/** Whether he has never yet complained, and is still where he woke up. */
export const uncomplaining = (s: Story): boolean => s.place === 'beach' && s.weather === 'fog' && times(s, 'moans') === 0;

/** Whether a plain tap on the fog is a complaint, which it is once he has looked at it, or has been told. */
export const fedUp = (s: Story): boolean => uncomplaining(s) && (asked(s, 'pushed') || times(s, 'view') > 0);

/** What comes of something he has tried there: after the first few, a gull has a laugh, and whoever is behind the headache speaks up. */
export function dawdled(s: Story, beats: Beat[]): Beat[] {
  if (!uncomplaining(s) || s.talk || !beats.length || beats.some(b => !('line' in b) && b.cue === 'weather')) return beats;
  const seen = beats.some(b => 'line' in b && b.line === 'look.fog') ? [again('view')] : [];
  if (asked(s, 'pushed') || times(s, 'dawdles') < PATIENCE - 1) return [...beats, ...seen, again('dawdles')];
  // Whoever has not met him yet, meets him now.
  const met = asked(s, 'hint') || beats.some(b => 'line' in b && b.who === 'fernando');
  return [
    ...beats,
    ...seen,
    ...say('gull', 'push.gull'),
    ...say('fernando', times(s, 'grumbles') || beats.some(b => 'line' in b && b.line.startsWith('moan.')) ? 'push.wrong' : 'push.worried'),
    ...(met ? [] : [...paco('nobody.who'), ...say('fernando', 'nobody.me'), ask('hint')]),
    ...say('fernando', 'push.fog'),
    ask('pushed')
  ];
}
