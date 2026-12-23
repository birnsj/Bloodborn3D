# AGENTS.md — BloodBound3D

This is **BloodBound3D**, a browser-based game-production suite (Three.js + Rapier + React).
Ignore any global rules about other projects (e.g. a Star Trek character creator); they do not apply here.
Read `docs/MISSION.md` first. It defines what we are building and what we are not.
The project is the **tool**: a full-suite, AI-assisted game creation tool for making a whole game in one place,
in different styles (first-person, third-person, isometric; side-scrolling and 2D are later goals, not started, need approval).
BloodBound is the first game made with it, not the goal. Audits, status reports and reviews must judge the system
(completeness, reliability, reuse across game styles, AI pipelines, engine-neutral data), not how much of
BloodBound exists.

## Authority

The designer decides scope, sequence and design. Do not start a new phase or workspace (Phase 2G,
Characters, Animation, Visual Scripting, Dialogue, UI Editor) without explicit approval. World Map is
not its own workspace; it will be created in the UI Editor. If something is
undefined, say so and ask instead of choosing.

## Layer rules

`src/tests/architectureBoundaries.test.js` enforces (direct and transitive): `core`, `components`, `serialization`,
`rules` and `geometry` must not import `runtime` or `editor` and must not reach Three.js, React or Rapier; `runtime`
must not import `editor`; the player closure avoids editor/ui/tutorials/React. Pure math/data that both the neutral
layers and the runtime need belongs in `src/geometry` (or `src/core`), not in `src/runtime`. The rest below holds in
the code today; keep it that way.

- `src/core`, `src/components`, `src/serialization`, `src/rules`, `src/geometry`: no Three.js, no React, no Rapier,
  and no imports from `src/runtime` or `src/editor`.
- `src/runtime`: Three.js/Rapier adapters. Must not import from `src/editor`.
- `src/editor`, `src/ui`, `src/tutorials`: React UI. May import runtime and core.
- Levels are engine-neutral JSON. Map to Three.js only inside runtime adapters.
- The target engine is undecided, so saved data must stay engine-neutral. Describe what a thing *is*, not how
  Three.js draws it. New workspaces (Characters, Animation, Dialogue, Visual Scripting, UI) must save plain data
  such as skeletons, clips, state machines, conversation graphs and event graphs, never Three.js objects or
  Three.js class names. Existing Three.js-flavored fields (tone mapping, shadow type, Matcap/Toon shading,
  Water/Reflector/Refractor, post-processing) are known exceptions: do not add more without approval.
- Units: 100 editor units = 1 meter. Convert only at the engine boundary (`src/core/units.js`).

## Rendering

Read `docs/RENDERING_ARCHITECTURE.md` before changing lighting, materials, reflections, post-processing,
shadows or quality presets. In short: a material describes appearance and never allocates a render pass;
live planar reflections are Planar Reflector actors; every per-frame cost needs a quality-preset budget and
a measurement in `docs/perf/`; tone mapping and exposure belong to World Settings. Check the
`acceptance-rendering` level (`docs/ACCEPTANCE_RENDERING.md`) after a rendering change.

## Standalone player

`player.html` + `src/player/` run a finished level with the shared runtime and no editor (`/player.html?level=<name>`).
It is the proof that the game can ship without the editor. Anything the game needs at play time must work there.
`src/player` must not import `src/editor`, `src/ui`, `src/tutorials` or React (test-enforced). New runtime features
(Characters, Animation, Visual Scripting, Dialogue, UI) must be playable in the player, not only in editor Play.
Check a changed level or runtime feature in the player as well as in the editor.

## Asset dependencies

One system answers "what uses this asset, what does it use, what is missing, what breaks if I delete it, what must
ship with this level": `src/assets/assetDependencies.js` (pure, engine-neutral), fed from disk by
`vite-plugins/assetReferenceScan.js`, served by `GET /api/asset-references`, shown by Find References
(`src/editor/assets/AssetReferencesContext.jsx`), and reported by `npm run assets:deps`.

- References are **derived, never stored.** The graph is rebuilt from the documents on every request, so it is correct
  after save, rename, duplicate, move, delete and project switch. Do not add a persisted index or a cache.
- A new field that holds another asset's id must use the existing key vocabulary (`materialId`, `assetId`,
  `textureAssetId`, `*MapId`, `skyboxAssetId`, `characterId`, `particleAssetId`, ...) or be added to
  `assetDependencies.js`. Particle systems (schemaVersion 2) store `textureAssetId` on each entry of `emitters[]`;
  the recursive walker already picks those up — do not invent a parallel key. The coverage test in
  `src/tests/assetDependencies.test.js` fails when a shipped document holds an asset id under a key the graph does
  not track.
- Anything that deletes an asset, level, character or animation asks through `confirmDelete` (it lists the remaining
  users). A new asset context menu includes `referencesMenuItem(id)`.
- Engine Content must not depend on Project Content. The test pins today's known exceptions and fails when one grows.
- Characters and animations are global (`public/characters`, `public/animations`), not per project.

## Adding a feature (follow the existing pattern, do not invent a new one)

1. Component class + registration in `componentRegistry.js` (schema fields, `fromJSON`/`toJSON`).
2. Validation on load (`serialization`/`rules`); bump `schemaVersion` only when unavoidable.
3. Factory in `src/editor` for creation.
4. Three.js adapter in `src/runtime` with disposal of GPU resources.
5. Details panel UI section.
6. Every edit is an undoable command through `HistoryStack`.
7. Tests, plus an acceptance note in `docs/` and a line in `TECHNICAL_STATUS.md`.

## Safety

- Dev file APIs in `vite-plugins/` are localhost-only. Never expose keys, tokens or paid-generation calls
  without the existing estimate/approve gate. Never trigger paid generation without explicit approval.
- Local LLMs (Ollama via `/api/llm`) are $0 cloud spend but still require an explicit
  Generate / Refine click (maps to confirmSpend; no second browser confirm dialog) and confirmPull
  for model pulls. See `docs/ACCEPTANCE_LOCAL_LLM.md`. Do not bundle runtimes or model weights.
- Do not add mouse-over hover help (`helpProps`) on panels, docks, tabs, or section wrapper `<div>`s.
  Collapsible dropdown headers (Character, Controller, and the other panel sections) do show hover help.
  Control-level `helpProps` on fields/buttons is fine. Prefer `tutorialProps` only when Academy
  needs a quiet highlight target (no hover card).
- Do not add npm dependencies without approval.
- Do not grow `EditorContext.jsx`, `DetailsPanel.jsx`, `SceneView.js` or `Viewport.jsx` beyond what a change needs;
  prefer extracting into new modules. Do not refactor them as a drive-by.

## Before finishing any change

Run `npm test`, `npm run lint` (do not increase the warning count) and `npm run build`.
After a production build, run `npm run smoke:software` (HTML/chunk entry checks only — **not** WebGL).
Hardware GPU smoke (Play/Stop, canvases, lensflare) uses `public/dev/browserSmokeAcceptance.js` in a real browser against `npm run dev`; do not claim GPU verification from the software smoke alone.
Report what was verified automatically versus what needs manual browser verification.
New tests should be named by feature, not by phase, and added to `docs/TEST_MAP.md`.
Keep docs in sync: update `TECHNICAL_STATUS.md` and `ROADMAP.md` when status changes.

Character and animation documents refuse unsupported (too-new) `schemaVersion` values on normalize (same idea as levels). Bump those versions only with an explicit migrate step in `characterSchema.js` / `animationClipSchema.js`. Engine Content must not depend on Project Content (`npm run assets:deps` / `assetDependencies` tests).
