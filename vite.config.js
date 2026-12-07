import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { levelFileApiPlugin } from './vite-plugins/levelFileApi.js';
import { skySceneFileApiPlugin } from './vite-plugins/skySceneFileApi.js';
import { assetFileApiPlugin } from './vite-plugins/assetFileApi.js';
import { openArtApiPlugin } from './vite-plugins/openArtApi.js';
import { meshyApiPlugin } from './vite-plugins/meshyApi.js';
import { elevenLabsApiPlugin } from './vite-plugins/elevenLabsApi.js';
import { videoToolsApiPlugin } from './vite-plugins/videoToolsApi.js';
import { imageToolsApiPlugin } from './vite-plugins/imageToolsApi.js';
import { conceptLibraryApiPlugin } from './vite-plugins/conceptLibraryApi.js';
import { projectArtApiPlugin } from './vite-plugins/projectArtApi.js';
import { googleDriveApiPlugin } from './vite-plugins/googleDriveApi.js';
import { stickyNotesApiPlugin } from './vite-plugins/stickyNotesApi.js';
import { checklistsApiPlugin } from './vite-plugins/checklistsApi.js';
import { charactersApiPlugin } from './vite-plugins/charactersApi.js';
import { animationsApiPlugin } from './vite-plugins/animationsApi.js';
import { openaiApiPlugin } from './vite-plugins/openaiApi.js';

export default defineConfig({
  plugins: [
    react(),
    levelFileApiPlugin(),
    skySceneFileApiPlugin(),
    assetFileApiPlugin(),
    openArtApiPlugin(),
    meshyApiPlugin(),
    elevenLabsApiPlugin(),
    videoToolsApiPlugin(),
    imageToolsApiPlugin(),
    conceptLibraryApiPlugin(),
    projectArtApiPlugin(),
    googleDriveApiPlugin(),
    stickyNotesApiPlugin(),
    checklistsApiPlugin(),
    charactersApiPlugin(),
    animationsApiPlugin(),
    openaiApiPlugin(),
  ],
  build: {
    // Three pages: editor, standalone player, and fixed-size Play window popup.
    // Split the shared ~6 MB chunk so the browser can download pieces in parallel.
    // entriesAware keeps player from pulling editor-only shared modules.
    // (Vite 8: rolldownOptions replaces rollupOptions; both must live in one block.)
    rolldownOptions: {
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
              maxSize: 400_000,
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
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});
