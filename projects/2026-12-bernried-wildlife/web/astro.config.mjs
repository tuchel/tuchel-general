import { defineConfig } from 'astro/config';

// Served by GitHub Pages under https://tuchel.github.io/tuchel-general/bernried/
export default defineConfig({
  site: 'https://tuchel.github.io',
  base: '/tuchel-general/bernried/',
  trailingSlash: 'always',
  build: { assets: 'assets' },
  vite: { build: { chunkSizeWarningLimit: 1200 } },
});
