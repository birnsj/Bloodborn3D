# Acceptance — Audit fix pass (`fa2957b` findings)

**Date:** 2026-12-01

## What shipped

Cheap correctness fixes from `docs/audits/AUDIT_ENGINEERING_ARCHITECTURE_fa2957b.md`:

- **Play window** is a Vite build entry (`play-window.html` in `dist/`).
- **Folder delete/create** refuses case-aliased kind roots, hidden dirs (`previews` / `fixtures`), `fonts`, and `meshes/originals` (registry + disk `rm` guard).
- **Third-person `boomLag` 100** no longer freezes the boom.
- **Play pending / Play mode** blocks `executeCommand`, `recordCommand`, Undo, and Redo via `mode === 'play' || runtime.isPlayActive`.
- **Stop** restores `world.play` from the Play snapshot.
- **architectureBoundaries** import walker sees multiline `from` and dynamic `import()`.

## Still open (not this pass)

Controller asset `play` / custom controller id at Play, character mesh in Play, `move-asset` disk relocate, nested level API, material draw-call structure, Three leak into neutral layers.

## Manual checks

1. `npm run build` → `dist/play-window.html` exists; editor Play ▾ fixed size still opens in dev.
2. Content Browser: cannot create/delete root folders named `textures`, `previews`, or `fonts`.
3. Third person → boom lag slider to max → camera still eases (slowly).
4. Play → while Rapier is starting, Outliner edits / Undo do nothing; Stop restores World Settings Play / Camera.

## Automated

- `architectureBoundaries`, `assetDiskLayout`, `contentFolders`, `playerPawn` (boomLag), `gameRuntimeLifecycle` (`world.play` restore).
