# Acceptance — Audit fix passes (`fa2957b` findings)

**Date:** 2026-12-01
Findings and per-item status: `docs/audits/AUDIT_ENGINEERING_ARCHITECTURE_fa2957b.md` (see "Remediation status").

## Pass 1 (commit `f46530d`)

- **Play window** is a Vite build entry (`play-window.html` in `dist/`).
- **Folder delete/create** refuses case-aliased kind roots, hidden dirs (`previews` / `fixtures`), `fonts`, and `meshes/originals`.
- **Third-person `boomLag` 100** no longer freezes the boom.
- **Play pending / Play mode** blocks `executeCommand`, `recordCommand`, Undo, and Redo.
- **Stop** restores `world.play` from the Play snapshot.
- **architectureBoundaries** import walker sees multiline `from` and dynamic `import()`.

## Pass 2 — full cleanup

### Design decisions made (flag if you disagree)

These were not defined anywhere, so the smallest reasonable option was taken:

1. **How a level references a controller.** `world.play.controller` stays the mode (`firstPerson` / `thirdPerson` / `isometric`). A new **optional** `world.play.controllerAssetId` (`controller_…`) names a Controllers/ asset. It is omitted when unset, so existing levels and `schemaVersion` are unchanged.
2. **"Apply to World Play"** now copies the controller asset's `play` settings into the level (overwriting move speed, FOV, boom, etc.) and binds its pawn. Choosing a mode in the World Settings dropdown detaches the asset.
3. **Character mesh in Play** is a static pose of the GLB (origin = feet) in third-person and isometric only. No skinning/animation yet.
4. **Eye height** is measured from the feet. It was previously "half of eye height above the capsule centre", which only matched when the capsule was exactly as tall as the eye height.
5. **Boom collision** uses Rapier colliders (what the player collides with), not visible meshes.
6. **Authored root/boom/camera positions** on the pawn hierarchy are added as offsets to what each controller computes.

### Content Browser / disk

- `move-asset` moves the file and updates `path` + `folder` together; blocked for levels and built-in controllers; refuses destination name clashes.
- Ghost registry folders are pruned on sync. Folder names reject Windows-reserved names (`con`, `nul`, `com1`…), file-like names (`x.png`), and trailing dot/space.
- Texture/mesh import (button and drag-drop) targets the open folder when it is under Textures / Meshes.
- Level ids stay as they were unless sanitizing is lossy, then get a stable hash suffix.
- Built-in controllers keep a user-edited name/meta across sync; create-controller ignores client `id`/`builtin` and normalizes the folder; `Controllers/*.json` files that exist only on disk are adopted into the registry.
- `/api/levels` accepts nested names; `?recursive=1` lists them. `Levels/tutorials` cannot be renamed, moved or deleted.
- `ensureLevelAssets` no longer re-stamps every level's `updatedAt` on each sync (it was rewriting `registry.json` for no reason).

### Play

- Level-bound controller asset resolved at Play (editor and `player.html`); a missing asset falls back to the built-in for the mode. `loadControllerDoc` finds custom controllers in subfolders through `registry.json`.
- Controllers expose a public `syncCamera(dt)`; `GameRuntime` no longer calls a private method.
- Play-window hand-off uses sessionStorage **and** localStorage, prunes stale payloads, clears on close.
- `AppErrorBoundary` around the editor.

## Still open

Three.js leakage into neutral layers, draw-call / material cache structure, ragdoll/animation living outside `src/runtime`, `textures/` vs `Textures/` legacy buckets (F-DISK-05), Content Browser level open/rename/delete (F-DISK-08 remainder), external Play ignoring unsaved library drafts (F-PWIN-03).

## Manual checks (browser)

1. Content Browser: drag an asset into a subfolder; confirm the file moved on disk and survives a refresh. Try moving a level and a built-in controller (refused).
2. Create a folder named `x.png` or `con` (refused). Delete a folder on disk, refresh the browser: it disappears.
3. Open `Textures/<sub>`, import a PNG: it lands in that folder. Same for Meshes.
4. Create a custom Third Person controller, **Apply to World Play**, press Play: its settings and pawn are used. Switch the dropdown: the binding clears. Delete the controller file: Play still starts (built-in).
5. Player Spawn with a Character that has a mesh: third-person Play shows the mesh standing on the ground; first person does not.
6. Third person: walk the camera against a wall (boom pulls in); stand near a trigger volume (no pull-in).
7. `player.html?level=<name>` with a bound custom controller.
8. Play ▾ fixed size window still opens; also test from a browser/profile that opens popups without an opener.
9. `npm run build` → `dist/play-window.html` exists.

## Automated

`contentBrowserDiskSafety`, `playControllerContract`, `appErrorBoundary`, `externalPlayWindow`, `gameRuntimeLifecycle` (controller resolution), `playerPawn`, `playerPawnHierarchy`, `architectureBoundaries`, `assetDiskLayout`, `contentFolders`.
