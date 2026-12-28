# Acceptance — Disk-mirrored Content Browser + controller files

**Date:** 2026-11-30

## What shipped

- Content Browser folders mirror real directories under `public/assets/` (create / rename / move / delete update disk).
- `asset.path` is relative to `public/assets/`; folder ops remap `path` + `folder`. Asset **ids** stay stable, so level/material/mesh references keep working after a folder move.
- Drag a folder onto the **middle** of another folder row to nest it (wide nest hit-zone via `CONTENT_BROWSER_NEST_EDGE_RATIO`); top/bottom insert lines still reorder siblings. Built-in kind roots and categories reorder only — they cannot nest under another folder.
- Hidden system dirs (not shown): `previews/`, `fixtures/`, `meshes/originals/`, `registry.json`, `.bb-folder-op.json`, and `.bb-folder-op-trash-*`.
- Kind roots (`Textures` / `textures`, Controllers, Levels, …), `fonts`, and hidden dirs cannot be created or deleted via folder ops (case-insensitive).
- Categories remain registry-only section headers.
- Play controllers are real JSON files under `public/assets/Controllers/` and stay selectable in Content Browser.
- Nested-folder texture import is supported by the server buffer helper; the editor drop/import UI still lands in the kind root (`Textures` / `Meshes`) — known gap.
- Per-asset **Move To Folder** (Asset Viewer RMB) relocates the file on disk and updates `path` + `folder` together (`contentBrowserDiskSafety` covers this). Dragging an Asset Viewer tile onto a Content Browser folder row runs the same `move-asset` op (a tile that is part of a multi-selection moves the whole selection; Category headers are not drop targets; levels and built-in controllers are refused with a message). Asset moves never prompt unless an open editor for that asset has unsaved changes; then the existing unsaved-work dialog runs first. Cancel keeps the draft and leaves the asset where it was. Moving a **folder** to a different parent (drag into, drag beside under another parent, or right-click Move To) shows a "Move Folder" confirmation that names the destination and the number of assets inside; reordering within the same parent does not prompt. Covered by `assetFolderDrop`.
- Display rename keeps the asset id and disk path. Canvas and timeline definition `name` stay in sync with the registry so a later save does not restore the old name. Rename and move first ask any matching dirty editor; unrelated open editors are left alone. Folder ops validate missing sources and destination collisions before moving files, refuse overwrites, and restore disk if the registry write fails. Each move is written to the hidden journal before it is made, so an interrupted op is recovered to match the persisted registry. If recovery cannot finish it keeps the journal and reports why. A journal that points outside the project is set aside as `.bb-folder-op.foreign.json`. Covered by `assetManagementReliability`, `folderOpRecovery`, `assetExternalMutation`, `renameAsset`.
- After a move, cached meshes and sky panoramas are re-keyed to the new path (nothing is uploaded twice) and the previous texture URL is dropped, so open previews and levels load the new path. Unrelated cache entries stay. Covered by `assetMoveCache`.
- The Asset Viewer lists the open folder's **direct sub-folders** as folder tiles ahead of its assets (item count includes nested folders; the search box filters them by name; category headers have none). Double-click or Enter opens a sub-folder and the Content Browser tree follows. Folder tiles are draggable (same payload as a Content Browser folder row, so dropping one on a tree folder shows the Move Folder confirmation); they are not drop targets yet. Covered by `assetViewerFolders`.
- One-time migration: already applied. Its script was removed on 2026-12-22 (in git history).

## Manual checks

1. Content Browser → create a folder under Textures → confirm it appears on disk under `public/assets/`.
2. Rename / move a folder → disk directory and asset `path` values update; Asset Viewer still opens files.
3. Controllers → select First / Third / Isometric; Details → Apply to World Play.
4. Confirm create/delete of root `textures` / `previews` / `fonts` is refused.
5. Play / `player.html` still loads levels and textures.
6. Drag a tile from the Asset Viewer onto another Content Browser folder → the folder row highlights, the asset leaves the current list, and the file now sits in the target directory on disk. Drag one tile of a multi-selection → all selected assets move. A Category header does not accept the drop. Single-asset moves show no confirmation unless a matching editor has unsaved work.
7. Drag a folder onto another folder → a Move Folder confirmation appears; Cancel leaves it where it was, Move relocates it on disk. Reordering a folder among its siblings does not prompt.
8. Open a folder that has sub-folders (e.g. Characters) → the Asset Viewer shows them first as folder tiles with item counts; double-click one → the Asset Viewer and the Content Browser tree move into it. Drag a folder tile onto a Content Browser folder → the Move Folder confirmation appears.

## Automated

- `assetDiskLayout.test.js`, `assetDiskMirrorApi.test.js`, `playControllerAssets.test.js`, `contentFolders` tests, `listDropEdge.test.js` (nest hit-zone), `contentBrowserDiskSafety` (incl. folder nest move remapping), `assetFolderDrop` (tile → folder drop rules), `assetManagementReliability`, `assetExternalMutation`, `assetMoveCache`, `renameAsset`.
