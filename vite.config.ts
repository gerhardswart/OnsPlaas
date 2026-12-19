import { defineConfig, type Plugin } from 'vite';

// Every build gets its own id. It is baked into the game and also written to version.json,
// so a running game can notice when a newer build has been deployed (see src/update.ts).
const BUILD_ID = Date.now().toString(36);

function versionFile(): Plugin {
  return {
    name: 'ons-plaas-version',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) });
    },
  };
}

// base './' keeps every asset path relative, so the same build works on
// GitHub Pages (a sub-folder), Firebase Hosting (the root) and a local preview.
export default defineConfig({
  base: './',
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  plugins: [versionFile()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
  },
});
