// Builds the game as a folder of static files with relative paths:
//   npx vite build --config scripts/grandprix/standalone/vite.config.mjs
import { fileURLToPath } from 'node:url';

export default {
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  build: { outDir: process.env.OUT ?? '../../../dist-grandprix', emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 }
};
