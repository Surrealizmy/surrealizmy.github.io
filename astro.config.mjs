import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  site: 'https://surrealizmy.github.io',
  trailingSlash: 'always',
  output: 'static',
  integrations: [react(), sitemap({ filter: (page) => !page.includes('/search-index.json') })],
  build: {
    format: 'directory',
  },
  vite: {
    build: {
      chunkSizeWarningLimit: 900,
    },
  },
});
