# Acceptance — Launch Game + Starting Map

**Date:** 2026-12-09  
**Scope:** Game Settings → Starting Map; Launch Game window; standalone `/player.html` without editor state.

## Done

- Project `assets/game-settings.json` holds `startingMap` (Levels-list short name with `.json`).
- Level → **Game Settings…** selector; Save persists via localhost `/api/game-settings`.
- Toolbar **Launch Game** and Level → **Launch Game** open `/player.html` in a separate window after validating Starting Map (unset / missing named in the error; no substitute map).
- `/player.html` with no query loads Starting Map from `/assets/game-settings.json`. Optional `?level=` still overrides.
- Play In Editor unchanged (current editor map / play-window payload).
- Create Project seeds unset `game-settings.json`.

## Manual checks

1. Set Starting Map to Map A, Save, reopen Game Settings — selection persists.
2. Open Map B; Play In Editor runs Map B.
3. Launch Game → game-only window loads Map A; spawn + movement work.
4. Close windows; with `npm run dev` still up, open `http://localhost:5173/player.html` — Map A loads.
5. Clear Starting Map → Launch Game and bare `player.html` direct the user to Game Settings → Starting Map.
6. Point Starting Map at a missing name (without deleting content) → error names that map.

## Out of scope

Windows `.exe` packaging; new gameplay features.
