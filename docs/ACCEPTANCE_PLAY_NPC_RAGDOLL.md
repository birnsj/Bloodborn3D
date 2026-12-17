# Acceptance — Play NPC ragdoll fire

Minimal Characters-in-Play combat slice (designer-approved 1A/2A): placeable NPCs loop a clip; Play HUD crosshair + Force + LMB hitscan shoves them into runtime ragdoll.

## Level

Project Content: `ragdoll-test-room` (`player.html?level=ragdoll-test-room`).

- Small brush room, Player Spawn facing −Z.
- Four `NpcCharacter` actors: Lighthouse Keeper (`char_5168eabbe8e0`) + jumping-jacks clip (`anim_15061e69f8f0`).

## Editor (edit mode)

1. Open `ragdoll-test-room` — four NPCs show as character meshes at their authored transforms (capsule wireframe until the GLB loads).
2. Actors → **NPC Character** places more; bind Character / Animation in Details.

## Editor Play

1. Open `ragdoll-test-room`, press Play.
2. NPCs appear standing and looping jumping jacks (async mesh load — wait a beat).
3. Center crosshair and bottom **Force** slider + **Reset NPCs** are visible.
4. Click the canvas to pointer-lock; LMB on an NPC along the look ray knocks them into limp.
5. **Reset NPCs** stands them back on their authored feet poses and restarts the loop clips.
6. Stop restores the authored level (no limp bodies left in edit).

## Standalone player

1. `npm run dev` → open `/player.html?level=ragdoll-test-room`.
2. Same crosshair / Force / LMB behavior as editor Play.
3. No React / editor chrome.

## Out of scope (this slice)

Weapons inventory, health/death UI, AI, Visual Scripting hooks, player self-ragdoll, Characters Aim redesign.

## Automated coverage

- `npcCharacterComponent` — component JSON / factory / registry.
- `npcPlaySystem` — hitscan pick helper.
- `playCombatHud` — create / dispose (DOM stub-safe).
- Ragdoll lives under `src/runtime/ragdoll/` with thin editor re-exports (`architectureBoundaries`).
