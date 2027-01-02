/** All there is to say in the one language somebody plays in, fetched once the first picture is up: a third of what the page used to weigh. */
import type { Locale } from '../../../i18n/translations';
import type { Lines } from './en';

const TONGUES: Record<Locale, () => Promise<Lines>> = {
  en: () => import('./en').then(m => m.en),
  es: () => import('./es').then(m => m.es),
  cat: () => import('./cat').then(m => m.cat)
};

/** What the page is handed at once: what is written on it before anybody has said anything. */
export const written = (all: Lines): Partial<Lines> => Object.fromEntries(Object.entries(all).filter(([key]) => key.startsWith('ui.')));

/** Asked again for as long as it does not come. `lost` is told from the second no on, since Chromium never asks the network twice and only a new page will do there. */
export const spoken = (lang: Locale, lost: () => void = () => {}, again = false): Promise<Lines> =>
  TONGUES[lang]().catch(() => {
    if (again) lost();
    return new Promise<Lines>(done => setTimeout(() => done(spoken(lang, lost, true)), 3000));
  });
