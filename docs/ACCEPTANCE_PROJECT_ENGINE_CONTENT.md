# Acceptance — Project Content / Engine Content split

**Date:** 2026-12-07  
**Scope:** Move Content Browser disk assets under `Project Content/` (game/working) and `Engine Content/` (tool defaults), with a View menu toggle to hide Engine Content.

## Done

- Classifier (`src/assets/projectEngineContent.js`) + one-time migration (applied; script removed 2026-12-22); registry paths/folders rewritten; assets live under the two roots.
- `folderForKind` / builtins / AI destination defaults → `Project Content/…` (engine kinds → `Engine Content/…`).
- Levels API and player resolve short names across Project/Engine/legacy Levels roots; sky scenes under `Engine Content/Skyboxes/`.
- View → **Hide/Show Engine Content** (`layout.engineContentVisible`); Content Browser filters the Engine branch when hidden.
- Tests: `projectEngineContent.test.js` plus updated path expectations; `npm test` / `npm run lint` (120 warnings) / `npm run build`.
- **2026-12-22:** leftover root kind folders (`Materials`, `Canvases`, `Meshes`, `fonts`, …) no longer appear beside the two content roots. Stranded project materials, canvases, and the Sheet mesh moved under Project Content with the same asset ids. Whiteboard saves to `Project Content/Canvases`. Runtime fonts stay at `public/assets/fonts/` and stay hidden from the Content Browser.

## Manual checks

1. Content Browser shows **Project Content** then **Engine Content**; kind folders sit under each.
2. View → Hide Engine Content removes the Engine branch; Show restores it. Selecting an Engine folder then hiding snaps back to Project Content.
3. Open `acceptance-gothic-mansion` (Project) and a tutorial starter (Engine); Play in editor and `player.html?level=test-room`.
4. Import or AI-save a mesh/texture → lands under Project Content.
5. **Fresh project proves the split:** File → Create Project… → Engine Content full / Project Content empty; Open BloodBound (default) restores filled Project Content. See `ACCEPTANCE_CREATE_PROJECT.md`.
