// The instruments on a page of their own, for scripts/grandprix/hudcover.js, which says how to run it.
import { fileURLToPath } from 'node:url';

export default { root: fileURLToPath(new URL('.', import.meta.url)), server: { fs: { strict: false } } };
