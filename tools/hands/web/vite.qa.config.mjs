import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url));
export default defineConfig({ root: here, base: './', logLevel: 'warn', build: { outDir: here + 'qa-bundle', emptyOutDir: true, chunkSizeWarningLimit: 4000 } });
