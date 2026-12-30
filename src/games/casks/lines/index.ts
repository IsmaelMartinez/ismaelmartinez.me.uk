/** Every language's lines, for the page to pick from on the server. The game itself is handed one. */
import type { Locale } from '../../../i18n/translations';
import { cat } from './cat';
import { en, type Lines } from './en';
import { es } from './es';

export const LINES: Record<Locale, Lines> = { en, es, cat };
