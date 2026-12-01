# Acceptance — Disk-mirrored Content Browser + controller files

**Date:** 2026-11-30

## What shipped

- Content Browser folders mirror real directories under `public/assets/` (create / rename / move / delete update disk).
- `asset.path` is relative to `public/assets/`; folder ops remap `path` + `folder`.
- Hidden system dirs (not shown): `previews/`, `fixtures/`, `meshes/originals/`, `registry.json`.
- Categories remain registry-only section headers.
- Play controllers are real JSON files under `public/assets/Controllers/` and stay selectable in Content Browser.
- New imports write into the target Content Browser folder path.
- One-shot migration: `node scripts/migrateAssetsToDiskFolders.mjs` (supports `--dry-run`).

## Manual checks

1. Content Browser → create a folder under Textures → confirm it appears on disk under `public/assets/`.
2. Rename / move a folder → disk directory and asset `path` values update; Asset Viewer still opens files.
3. Controllers → select First / Third / Isometric; Details → Apply to World Play.
4. Import a texture into a nested folder → file lands under that folder on disk.
5. Play / `player.html` still loads levels and textures.

## Automated

- `assetDiskLayout.test.js`, `assetDiskMirrorApi.test.js`, `playControllerAssets.test.js`, existing `contentFolders` tests.
