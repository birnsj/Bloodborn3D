# Acceptance: asset dependency tracking and Find References (2026-12-13)

## What it does

For any asset it answers: what uses it, what it uses, what is missing, what a delete would break, and (for a level)
every file needed to run it. Covered kinds: textures, meshes, materials and material instances, prefabs, particles,
lens flares, skyboxes (and their sky scenes), controllers, canvases, timelines, levels, characters, animations, audio, video and Game
Settings (the Starting Map). A canvas `textureAssetId` is a hard reference, same as any other tracked document.

## Design (the rules the code follows)

- **Derived, never stored.** `src/assets/assetDependencies.js` builds the graph from the documents on every request.
  There is no index, cache or sidecar, so it is right after save, rename, duplicate, move, delete and project switch.
- **Pure and engine-neutral.** The module has no Three.js, React or file access. `vite-plugins/assetReferenceScan.js`
  reads the active project's documents; `GET /api/asset-references` (localhost only) serves the graph;
  `src/io/assetReferencesClient.js` fetches it.
- **Hard and soft edges.** A hard edge means the asset cannot work without the other (a material's map). A soft edge is
  provenance only and is ignored by delete warnings and closure.
- **Project and Engine Content stay separate.** The graph is scoped to the active project plus Engine Content. An Engine
  asset that depends on Project Content is reported as a scope violation.
- **Live level.** If the open level has unsaved changes the editor overlays them, so Find References matches what you see.
- **Reuse.** Delete confirmations go through the existing editor dialog (`confirmDelete` wraps it); menus use the
  existing `EditorContextMenu` items.

## Where it appears

| Place | What |
| --- | --- |
| Content Browser tile menu and Asset Viewer | **Find References…** |
| Characters (preview and inspector menus) | **Find References…**, delete warning |
| Animation (preview menu) | **Find References…**, delete warning |
| Level tile menu | **Find References…**, **Delete Level…** lists what still uses the level (for example Game Settings) |
| Terminal | `npm run assets:deps` (dangling, Engine to Project), `-- --unused`, `-- --closure <level>`, `-- --who <id>` |

Find References window: **Used by** (assets and number of places, with the field), **Uses**, **Missing**, an
"unused" note, an Engine-to-Project warning. Names are links that jump to the asset's folder.

## Bug found and fixed

Renaming or deleting the level named as **Game Settings → Starting Map** left `game-settings.json` pointing at a file
that no longer existed, so Launch Game failed. The level API now retargets the Starting Map on rename and clears it on
delete (`vite-plugins/gameSettingsLevelRefs.js`).

## Known findings (pinned in `assetDependencies.test.js`; the test fails if any grows)

| Finding | Count | Note |
| --- | --- | --- |
| Dangling placeholder material ids (`mat_wall_face`, `mat_cap`, ...) in `acceptance-convex-brushes`, `acceptance-extrusion-clipping`, `acceptance-vertex-editing` | 13 | Engine fixtures; other tests assert on these ids, so not edited |
| Engine Content depending on Project Content | 52 links, 19 owners | Acceptance levels and Batch8 fixtures use Project materials and textures |
| Characters and animations are global (`public/characters`, `public/animations`) | — | Their mesh references show as missing in another project |
| Ragdoll presets | — | Not in the graph yet |
| Unused Project Content | 82 | Candidates only; nothing is deleted |

## Automated checks

`assetDependencies` (extraction per asset type, graph, unused, closure, delete impact, scope violations, a coverage test
over every shipped document that fails on an untracked reference key), `assetReferenceScan` (disk scan, project scoping,
edits visible on the next scan, unreadable and escaping paths, including canvas documents), `assetManagementReliability` (a canvas texture reference appears in the graph), `assetReferencesProvider` (jsdom: the window, the live
level, stale responses, delete confirmation), `assetReferencesWiring` (menus, delete paths, localhost-only API, nothing
persisted), `levelContentBrowserActions` (Starting Map follows a rename and clears on delete).

## Manual checks (browser)

1. Right-click a material in the Content Browser, **Find References…**. The window lists levels and the maps it uses.
   Click a level name: the browser jumps to it. Escape closes.
2. Right-click a level that is the Starting Map, **Delete Level…**: the dialog lists Game Settings. Cancel.
3. Right-click a level nothing uses, **Delete Level…**: a plain confirmation. Cancel.
4. Avatars: right-click the preview or the inspector, **Find References…**. Motion Shop: same on the preview.
5. Rename the Starting Map level, open Level → Game Settings…: the Starting Map shows the new name.
6. Switch project, repeat 1: only that project's assets and Engine Content appear.

Browser-checked 2026-12-13: steps 1, 2, 3 and 4 (preview menus); step 5 and 6 are covered by tests only.
