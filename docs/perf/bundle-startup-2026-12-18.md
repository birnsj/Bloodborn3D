# Bundle size and cold start (engineering backlog Phase 4)

**Date:** 2026-12-18. **Tools:** `npm run bundle:report` (initial download per HTML entry from `dist/`), `npm run perf:startup`
(cold start in real Chrome, throttled network, cache disabled). **Conditions:** 20 Mbps, 40 ms RTT, software WebGL
(SwiftShader), plain static server with gzip, median of 5 runs. Absolute numbers are not GPU numbers; compare builds on
one machine only.

## What changed

1. **Lazy editor workspaces.** Project Art, AI Assets, Characters, Animation, Video Editor and Canvas load on first
   open (`src/editor/layout/lazyWorkspaces.jsx`, loaders in `lazyWorkspaceLoaders.js`). The Level Editor, the shell
   (menu bar, nav, status bar), the Dockview layout and every global overlay stay static, so layout restore, direct
   workspace opening, floating windows and saved prefs behave as before. A loading state shows while a chunk downloads,
   a failed download shows an error with a Reload button (`WorkspaceLoadBoundary`). After first paint the editor
   fetches the other workspace chunks and the Rapier code in idle time, so the first tab click rarely waits.
2. **Rapier is a dynamic chunk for the editor** (`src/runtime/physics/rapierModule.js`). Its 4.3 MB inlined WASM
   (1.67 MB gzip) was in the editor's first download although only Play and the ragdoll preview use it.
   `ensureRapier()` now awaits `loadRapier()`; the physics modules read the `RAPIER` live binding after init.
3. **Player and Play popup keep Rapier static** (`src/player/staticRapier.js`). Measured: making it dynamic there
   serialised the download behind the entry and the throttled cold start went from 2.4 s to **6.9 s**, so that variant
   was rejected. The player's first download and start time are unchanged.

## Before and after

| | Before (`016c357`) | After | Change |
| --- | --- | --- | --- |
| Editor `main-*.js` | 2,759.6 kB (gzip 754.6) | 1,726.8 kB (gzip 469.8) | -37% raw, -38% gzip |
| Editor initial JS (entry + modulepreload) | 9,525.6 kB (gzip 3,125.0) | 4,667.1 kB (gzip 1,353.9) | **-51% raw, -57% gzip** |
| Editor initial JS + CSS transferred (measured) | 3,184 KB | 1,410 KB | -56% |
| Editor cold start to viewport renderer (median of 5) | 2,186 ms | **1,322 ms** | **-40%** |
| Player initial JS | 6,567.5 kB (gzip 2,314.7) | 6,570.5 kB (gzip 2,315.9) | unchanged |
| Player cold start to first frames (median of 5) | 2,422 ms | 2,454 ms | within noise |
| On-demand chunks | 5 (draco, basis) | 29, 1.5 MB (+ Rapier from the editor) | workspaces and Rapier deferred |

Editor start was measured to "Level viewport renderer is up" because a plain static server has no dev APIs, so no level
loads there. That is shell plus viewport readiness, which is what the chunking affects.

## Mixed static/dynamic imports (investigated, kept)

`meshInspect` (3.9 kB), `charactersClient` (1.8 kB), `gltfCompression` (3.8 kB), `generationHandoff` (37 kB) and
`meshyUiStore` (22 kB) are imported dynamically in some files and statically in others. Combined they are about 70 kB raw
and every static importer lives in the main editor graph, so they cannot leave `main` without moving their static
importers too. The dynamic imports exist to avoid circular initialisation (see the comment in `meshLodGenerate.js`).
Not changed; the Rolldown notice stays off.

## Preserved and verified

`npm test` 3718 passed; `npm run smoke:webgl` 10/10 (editor Play/Stop with the lazy Rapier, Characters and Animation
tabs opening their lazy chunks, preview camera, workspace-switch disposal, player on dev and on the production build).
The vendor chunk strategy is unchanged. The standalone player closure still excludes the editor (architecture test).

## Not done

- Splitting the Level Editor's Details/Assets panels: they are used at boot, so deferring them would add a visible
  loading state to the default workspace for little gain.
- Rapier itself cannot shrink; it is one module with inlined WASM.
