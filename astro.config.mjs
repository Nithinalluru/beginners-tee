// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';

// GitHub Pages project site. (No custom domain: Capital One outside-work constraint, spec NN-8.)
const SITE_URL = process.env.SITE_URL || 'https://nithinalluru.github.io';
const BASE_PATH = process.env.BASE_PATH || '/beginners-tee';
// Spec IA-12: the sitemap lists exactly the 5 tabs + /about/. Legacy redirects stay out.
const SITEMAP_ROUTES = ['/', '/fix/', '/drills/', '/clubs/', '/range/', '/about/'];

export default defineConfig({
  site: SITE_URL,
  base: BASE_PATH,
  output: 'static',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  integrations: [sitemap({
    filter: (page) => {
      const path = new URL(page).pathname.replace(BASE_PATH, '') || '/';
      return SITEMAP_ROUTES.includes(path.endsWith('/') ? path : path + '/');
    },
  })],
  vite: { plugins: [tailwindcss()], build: { chunkSizeWarningLimit: 900 }, cacheDir: process.env.BT_VITE_CACHE || undefined },
});
