import { defineConfig } from 'astro/config';

const base = '/tuchel-general/bernried/';

// Served by GitHub Pages under https://tuchel.github.io/tuchel-general/bernried/
export default defineConfig({
  site: 'https://tuchel.github.io',
  base,
  trailingSlash: 'always',
  // Addresses of the earlier site, so that old links still arrive somewhere sensible.
  redirects: {
    '/bavaria/': `${base}species/`,
    '/calendar/': `${base}species/?sort=month`,
    '/tree/': `${base}species/?sort=family`,
    ...Object.fromEntries(['lake', 'reed', 'park', 'forest', 'meadow'].map((h) => [`/habitats/${h}/`, base])),
  },
  build: { assets: 'assets' },
});
