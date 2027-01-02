import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { projectSessionGuardPlugin } from './vite-plugins/projectSessionGuard.js';
import { levelFileApiPlugin } from './vite-plugins/levelFileApi.js';
import { skySceneFileApiPlugin } from './vite-plugins/skySceneFileApi.js';
import { assetFileApiPlugin } from './vite-plugins/assetFileApi.js';
import { assetReferencesApiPlugin } from './vite-plugins/assetReferencesApi.js';
import { openArtApiPlugin } from './vite-plugins/openArtApi.js';
import { meshyApiPlugin } from './vite-plugins/meshyApi.js';
import { elevenLabsApiPlugin } from './vite-plugins/elevenLabsApi.js';
import { tripoApiPlugin } from './vite-plugins/tripoApi.js';
import { tripoMcpApiPlugin } from './vite-plugins/tripoMcpApi.js';
import { videoToolsApiPlugin } from './vite-plugins/videoToolsApi.js';
import { canvasApiPlugin } from './vite-plugins/canvasApi.js';
import { imageToolsApiPlugin } from './vite-plugins/imageToolsApi.js';
import { conceptLibraryApiPlugin } from './vite-plugins/conceptLibraryApi.js';
import { projectArtApiPlugin } from './vite-plugins/projectArtApi.js';
import { projectsApiPlugin } from './vite-plugins/projectsApi.js';
import { fsBrowserApiPlugin } from './vite-plugins/fsBrowserApi.js';
import { gameSettingsApiPlugin } from './vite-plugins/gameSettingsApi.js';
import { lineProducerRulesApiPlugin } from './vite-plugins/lineProducerRulesApi.js';
import { lineProducerApplyApiPlugin } from './vite-plugins/lineProducerApplyApi.js';
import { googleDriveApiPlugin } from './vite-plugins/googleDriveApi.js';
import { stickyNotesApiPlugin } from './vite-plugins/stickyNotesApi.js';
import { checklistsApiPlugin } from './vite-plugins/checklistsApi.js';
import { charactersApiPlugin } from './vite-plugins/charactersApi.js';
import { animationsApiPlugin } from './vite-plugins/animationsApi.js';
import { openaiApiPlugin } from './vite-plugins/openaiApi.js';
import { llmApiPlugin } from './vite-plugins/llmApi.js';
import { hdriApiPlugin } from './vite-plugins/hdriApi.js';
import { packageGameApiPlugin } from './vite-plugins/packageGameApi.js';
import { DEV_SERVER_FS_DENY } from './vite-plugins/devServerFsDeny.js';

// Folders under public/ that are for development only. The dev server still serves them from public/;
// they are removed from dist/ so the production build does not ship acceptance scripts or test fixtures.
const DEV_ONLY_PUBLIC_PATHS = ['dev', 'assets/fixtures', 'assets/meshes/originals'];

function pruneDevOnlyPublicFiles() {
  let outDir = 'dist';
  let root = process.cwd();
  return {
    name: 'bb-prune-dev-only-public-files',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
      root = config.root;
    },
    closeBundle() {
      for (const rel of DEV_ONLY_PUBLIC_PATHS) {
        fs.rmSync(path.resolve(root, outDir, rel), { recursive: true, force: true });
      }
      // Editor journals and folder-op leftovers are working state, never game content.
      const assetsOut = path.resolve(root, outDir, 'assets');
      for (const name of fs.existsSync(assetsOut) ? fs.readdirSync(assetsOut) : []) {
        if (name.startsWith('.bb-')) fs.rmSync(path.join(assetsOut, name), { recursive: true, force: true });
      }
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    pruneDevOnlyPublicFiles(),
    // First, so it sees every write before an API handles it.
    projectSessionGuardPlugin(),
    levelFileApiPlugin(),
    skySceneFileApiPlugin(),
    assetFileApiPlugin(),
    assetReferencesApiPlugin(),
    openArtApiPlugin(),
    meshyApiPlugin(),
    elevenLabsApiPlugin(),
    tripoApiPlugin(),
    tripoMcpApiPlugin(),
    videoToolsApiPlugin(),
    canvasApiPlugin(),
    imageToolsApiPlugin(),
    conceptLibraryApiPlugin(),
    projectArtApiPlugin(),
    projectsApiPlugin(),
    fsBrowserApiPlugin(),
    gameSettingsApiPlugin(),
    lineProducerRulesApiPlugin(),
    lineProducerApplyApiPlugin(),
    googleDriveApiPlugin(),
    stickyNotesApiPlugin(),
    checklistsApiPlugin(),
    charactersApiPlugin(),
    animationsApiPlugin(),
    openaiApiPlugin(),
    llmApiPlugin(),
    hdriApiPlugin(),
    packageGameApiPlugin(),
  ],
  build: {
    // Three pages: editor, standalone player, and fixed-size Play window popup.
    // Split the shared ~6 MB chunk so the browser can download pieces in parallel.
    // entriesAware keeps player from pulling editor-only shared modules.
    // The `shared` group must NOT set `maxSize`: splitting it produced chunks that import each other
    // (SceneView <-> its method modules), so the production editor and player crashed at load with
    // "Cannot read properties of undefined (reading 'prototype')". Found by smoke:webgl (2026-12-18).
    // (Vite 8: rolldownOptions replaces rollupOptions; both must live in one block.)
    rolldownOptions: {
      // Several modules are imported dynamically on purpose (to avoid circular initialisation or to defer a
      // rarely used path) while other files import them statically. The bundle is unaffected, so the
      // "ineffective dynamic import" notice is noise here.
      checks: { ineffectiveDynamicImport: false },
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        player: fileURLToPath(new URL('./player.html', import.meta.url)),
        playWindow: fileURLToPath(new URL('./play-window.html', import.meta.url)),
      },
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'three',
              test: /node_modules[\\/]three(?:[\\/]|$)/,
              priority: 40,
            },
            {
              name: 'rapier',
              test: /node_modules[\\/]@dimforge[\\/]rapier/,
              priority: 35,
            },
            {
              name: 'react-vendor',
              test: /node_modules[\\/](?:react-dom|react|scheduler)(?:[\\/]|$)/,
              priority: 30,
            },
            {
              name: 'vendor',
              test: /node_modules/,
              minShareCount: 2,
              maxSize: 400_000,
              priority: 20,
            },
            {
              name: 'shared',
              minShareCount: 2,
              minSize: 20_000,
              priority: 10,
              entriesAware: true,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
    setupFiles: ['src/tests/helpers/quietCanvas.js'],
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    fs: { deny: DEV_SERVER_FS_DENY },
  },
});
