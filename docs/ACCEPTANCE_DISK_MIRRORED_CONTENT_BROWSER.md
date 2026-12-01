# Acceptance — Disk-mirrored Content Browser + controller files

**Date:** 2026-11-30

## What shipped

- Content Browser folders mirror real directories under `public/assets/` (create / rename / move / delete update disk).
- `asset.path` is relative to `public/assets/`; folder ops remap `path` + `folder`.
- Hidden system dirs (not shown): `previews/`, `fixtures/`, `meshes/originals/`, `registry.json`.
- Kind roots (`Textures` / `textures`, Controllers, Levels, …), `fonts`, and hidden dirs cannot be created or deleted via folder ops (case-insensitive).
- Categories remain registry-only section headers.
- Play controllers are real JSON files under `public/assets/Controllers/` and stay selectable in Content Browser.
- Nested-folder texture import is supported by the server buffer helper; the editor drop/import UI still lands in the kind root (`Textures` / `Meshes`) — known gap.
- Per-asset **move-asset** currently updates the browser `folder` label; nested paths may snap back on registry sync until path+disk relocate is finished — known gap.
- One-shot migration: `node scripts/migrateAssetsToDiskFolders.mjs` (supports `--dry-run`).

## Manual checks

1. Content Browser → create a folder under Textures → confirm it appears on disk under `public/assets/`.
2. Rename / move a folder → disk directory and asset `path` values update; Asset Viewer still opens files.
3. Controllers → select First / Third / Isometric; Details → Apply to World Play.
4. Confirm create/delete of root `textures` / `previews` / `fonts` is refused.
5. Play / `player.html` still loads levels and textures.

## Automated

- `assetDiskLayout.test.js`, `assetDiskMirrorApi.test.js`, `playControllerAssets.test.js`, existing `contentFolders` tests.
