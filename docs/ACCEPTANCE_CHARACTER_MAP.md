# Acceptance — Character editor maps

Each Character owns one editor-only map at `public/characters/maps/<characterId>.json`. The path is derived from the character id. The character document does not store a new field.

## Behaviour

- Opening a character loads that map (created empty on first load).
- The Characters preview keeps the pawn, rig, collision, and ragdoll. Dropped map actors draw in the same preview.
- Asset Viewer drops: a skeletal mesh still assigns the character body. A static mesh, prefab, or particle FX places onto the map.
- **Save map** writes the map. Drops also save.
- Duplicate and Save As copy the character and its map.
- Switching characters loads the other character's map.
- Delete asks through Find References / `confirmDelete`, then removes the character file and its map.
- Play and `player.html` still place the character on the game level. Character maps are not packaged (`characters/maps/` is editor-only).
- Socket attach of dropped objects is later work. Dropped objects stay placed in the map.

## Verify

- Automated: `ownedSkyMaps` (path, package exclusion, create/save/copy/delete, session place/undo); `characterMapDrop`; `assetReferenceScan` (map particle ids belong to the character).
- Manual (2026-12-20): Candle Flame dropped onto Character `char_7568dabce4bb` and saved on the map; switching to `char_37035ce3518f` showed an empty map; switching back restored Candle Flame; Test ragdoll still ran. The test FX was then removed from the map.
