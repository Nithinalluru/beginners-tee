// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// GitHub Pages project site by default; override with SITE_URL / BASE_PATH for a custom domain
// (e.g. SITE_URL=https://beginnerstee.com BASE_PATH=/ npm run build).
const SITE_URL = process.env.SITE_URL || 'https://nithinalluru.github.io';
const BASE_PATH = process.env.BASE_PATH || '/beginners-tee';

export default defineConfig({
  site: SITE_URL,
  base: BASE_PATH,
  output: 'static',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  integrations: [sitemap()],
  vite: { plugins: [tailwindcss()] },
});
