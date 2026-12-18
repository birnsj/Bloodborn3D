# Acceptance — Bundle split (load performance step 1)

**Date:** 2026-11-29  
**Scope:** Split the production JS so the browser can download pieces in parallel. Config only (`vite.config.js`). No runtime or editor behaviour change.

## Change

`build.rolldownOptions` now holds both multi-page `input` (editor + player) and `output.codeSplitting.groups`:

| Group | Rule |
| --- | --- |
| `three` | `node_modules/three` |
| `rapier` | `@dimforge/rapier` |
| `react-vendor` | `react` / `react-dom` / `scheduler` |
| `vendor` | other shared `node_modules` (`minShareCount: 2`, `maxSize: 400_000`) |
| `shared` | app modules used by ≥2 entries (`entriesAware: true`; **no `maxSize`**, see the correction below) |

`entriesAware` keeps the standalone player from loading editor-only shared modules. React is editor-only.

## Before → after (approximate)

| | Before | After |
| --- | --- | --- |
| Shape | One shared `PrefabDefinition-*.js` ~5.6 MB + `main` ~2.1 MB | Named chunks: rapier ~4.3, three ~1.5, main ~1.7, plus small shared/vendor/react |
| Load | Browser waits on one huge shared file | Parallel `modulepreload` of several files |
| Player | Pulled the whole shared chunk | Preloads three, rapier, shared; **no** react-vendor / main |

Rapier is a single module (~4.3 MB / ~1.7 MB gzip). The bundler cannot split one module further.

## Verified automatically

- `npm test` — 1574 / 1574
- `npm run lint` — 145 warnings (unchanged), 0 errors
- `npm run build` — succeeds; `dist/index.html` and `dist/player.html` both present with expected preloads

## Needs manual check

- Open the production build (or `npm run preview`) and confirm the editor paints and Play works.
- Open `/player.html?level=test-room` and confirm the level runs without React errors.

## Correction (2026-12-18): do not set `maxSize` on `shared`

The original config capped `shared` at 400 kB. That split SceneView from its method modules into chunks that import each other. Evaluation order then left a method class `undefined`, and the **production editor and player threw at load** (`Cannot read properties of undefined (reading 'prototype')`). The dev server (native ESM) never showed it, and the manual check above was not done. Found by `npm run smoke:webgl` (production player step). Fix: `maxSize` removed from `shared` (one ~590 kB shared chunk; `main` 2.76 MB unchanged). `vendor` keeps its cap (third-party code, no cycles with app code). The smoke now boots the dist build, so a regression fails CI.

## Step 2 (2026-12-18): lazy workspaces and on-demand Rapier

Step 2 was previously judged not worth doing. Measuring says otherwise: the editor's first download was 3.1 MB gzip, of which Rapier alone was 1.67 MB. Editor initial JS is now 1.35 MB gzip (-57%) and cold start is 40% faster; the player is unchanged. Details and numbers: `docs/perf/bundle-startup-2026-12-18.md`.
