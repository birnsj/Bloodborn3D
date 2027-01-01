# Acceptance — Launch Game + Starting Map

**Date:** 2026-12-09  
**Scope:** Game Settings → Starting Map; Launch Game window; standalone `/player.html` without editor state.

## Done

- Project `assets/game-settings.json` holds `startingMap` (Levels-list short name with `.json`).
- **Edit → Game Settings…** selector; Save persists via localhost `/api/game-settings`.
- Toolbar **Launch Game** and Level → **Launch Game** open `/player.html` in a separate window after validating Starting Map (unset / missing named in the error; no substitute map).
- `/player.html` with no query loads Starting Map from `/assets/game-settings.json`. Optional `?level=` still overrides.
- `/player.html` and the Play window show a loading bar and wait until that map’s assets, level, world, meshes, and play actors are ready. A stuck mesh releases the bar after 20 s.
- After loading, `/player.html` and the Play window show **Ready** and **Click or press a key to start**. That click or key starts a blocked level song. The mouse-capture prompt follows.
- **2027-01-01:** The game is held while the loading bar and Start screen show: movement, enemies, physics, health and shooting do not advance. The key or click that dismisses the screen is not passed to the game.
- If the browser already allowed the song during loading, Start still works the same way and the song is already playing.
- Play In Editor unchanged (current editor map / play-window payload).
- Create Project seeds unset `game-settings.json`.

## Manual checks

1. Set Starting Map to Map A, Save, reopen Game Settings — selection persists.
2. Open Map B; Play In Editor runs Map B.
3. Launch Game → game-only window loads Map A; spawn + movement work.
4. Close windows; with `npm run dev` still up, open `http://localhost:5173/player.html` — the loading bar advances, then **Ready** asks for a click or key, then Map A is playable.
5. Clear Starting Map → Launch Game and bare `player.html` direct the user to Game Settings → Starting Map.
6. Point Starting Map at a missing name (without deleting content) → error names that map.

## Out of scope

Windows `.exe` packaging; new gameplay features.
