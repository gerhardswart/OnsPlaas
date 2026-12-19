import { defineConfig } from 'vite';

// base './' keeps every asset path relative, so the same build works on
// GitHub Pages (a sub-folder), Firebase Hosting (the root) and a local preview.
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
  },
});
