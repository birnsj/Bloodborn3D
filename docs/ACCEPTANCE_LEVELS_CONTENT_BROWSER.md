# Acceptance — Levels in Content Browser

**Date:** 2026-11-30

## What shipped

- Level JSON lives under `public/assets/Levels/` (including `tutorials/`).
- Level file API + standalone player read/write that folder (`/api/levels`, `/assets/Levels/…`).
- Content Browser shows a **Levels** folder; each `.json` uses the default **level** icon (`IconLevel`).
- Disk sync registers/removes level assets when files appear or disappear under `Levels/` (`ensureLevelAssets` on `/api/assets?action=registry`).
- `public/assets/registry.json` includes `kind: "level"` entries so Content Browser Asset Viewer is not empty if sync has not run yet.
- New Level / Save Level As refreshes the asset registry so new files show under **Levels**.

## Manual checks

1. Content Browser → **Levels** → see `test-room`, acceptance maps, etc. with the level icon.
2. File → New Level → Create → new file appears under `public/assets/Levels/` and in Content Browser after refresh/sync.
3. Play / `player.html?level=test-room` still loads.
4. Academy tutorial starters still open.

## Automated

- `levelAssets.test.js`, `standalonePlayer.test.js`, existing level/acceptance path tests.
