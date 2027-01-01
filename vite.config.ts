import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

const read = (file: string) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const VERSION: string = read('./package.json').version;
// One short line per version for the players, shown in the update notice.
const NOTES: string | undefined = read('./whats-new.json')[VERSION];
if (!NOTES) throw new Error(`Add a line for version ${VERSION} to whats-new.json`);

// Every build also gets its own id. Games from before 1.0.0 compare only this id.
const BUILD_ID = Date.now().toString(36);

/** Writes version.json, so a running game can notice a newer version (see src/update.ts). */
function versionFile(): Plugin {
  return {
    name: 'ons-plaas-version',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'ons-plaas-version', content: VERSION }, injectTo: 'head' }],
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version: VERSION, notes: NOTES, build: BUILD_ID }),
      });
    },
  };
}

// base './' keeps every asset path relative, so the same build works on
// GitHub Pages (a sub-folder), Firebase Hosting (the root) and a local preview.
export default defineConfig({
  base: './',
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID), __VERSION__: JSON.stringify(VERSION) },
  plugins: [versionFile()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
  },
});
