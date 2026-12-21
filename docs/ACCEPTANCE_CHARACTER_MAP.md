# Acceptance — Character Prefabs

Each Character keeps its Character document (mesh, play, pawn, ragdoll) and owns a Prefab. The Character file stores `prefabId`. The Prefab file is `public/characters/prefabs/<prefabId>.json`. Characters stay global, so these Prefabs live beside the Character files rather than in a project's Prefabs folder.

Avatars is the editor. It opens as a floating dockable window over the current fullscreen shell. Opening a Character does not use the game Map. Dropped meshes, Prefabs, and FX are authored on that Character Prefab. **Save Prefab** writes the Prefab.

## Behaviour

- Opening a character loads that Prefab (created empty on first load).
- A leftover `characters/maps/<characterId>.json` migrates into the Prefab on first load.
- The Characters preview keeps the pawn, rig, collision, and ragdoll. Prefab actors draw in the same preview.
- Asset Viewer drops: a skeletal mesh still assigns the character body. A static mesh, prefab, or particle FX places onto the Character Prefab.
- Duplicate and Save As copy the character and its Prefab.
- Switching characters loads the other character's Prefab.
- Delete asks through Find References / `confirmDelete`, then removes the character file and its Prefab.
- Play and `player.html` still bind Player Spawn / NPC by `characterId`. They then instantiate the Character Prefab onto the pawn or NPC. Socket attach of dropped objects is later work; authored offsets stay relative to the character.
- Character Prefabs ship with the game. Leftover `characters/maps/` files stay editor-only and are not packaged.

## Verify

- Automated: `characterPrefab` (id, schema migrate, map migrate, copy/delete, package path); `characterSchema`; `ownedSkyMaps`; `characterMapDrop`; `assetReferenceScan`; `gamePackaging`.
- Manual: drop an FX onto a Character, Save Prefab, Play a level whose spawn uses that Character, confirm the FX appears with the Character. Socket attach is still later.
