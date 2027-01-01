# Acceptance — Play NPC ragdoll fire

Minimal Characters-in-Play combat slice (designer-approved 1A/2A): placeable NPCs loop a clip; Play HUD crosshair + Force + LMB hitscan shoves them into runtime ragdoll.

## Level

Project Content: `ragdoll-test-room` (`player.html?level=ragdoll-test-room`).

Combat Health room: `combat-test-room` (`player.html?level=combat-test-room`). Same room as `ragdoll-test-room`. Two placed Enemy prefab instances (`prefab_a26e649f-4535-4e41-af22-814527ae38f7`, child of Engine Content `prefab_enemy`) with Enabled Health 50 and regeneration off. Pistol damage is 25. Play and `player.html` spawn moving Enemy pawns that face and approach the player (Phase 1A). `ragdoll-test-room` still uses four loose NPCs with first-hit ragdoll.

- Small brush room, Player Spawn facing −Z.
- Directional Sun shadow bias and normal bias are both 0, so the floor stays dark where it meets the walls.
- Collidable obstacles: crate, pillar, low barrier, and a rotated corner block.
- Four `NpcCharacter` actors: Lighthouse Keeper (`char_5168eabbe8e0`) + jumping-jacks clip (`anim_15061e69f8f0`).

## Editor (edit mode)

1. Open `ragdoll-test-room` — four NPCs show as character meshes at their authored transforms (capsule wireframe until the GLB loads).
2. Actors → **NPC Character** places more; bind Character / Animation in Details.

## Editor Play

1. Open `ragdoll-test-room`, press Play.
2. NPCs appear standing and looping jumping jacks (async mesh load — wait a beat).
3. Center crosshair and bottom **Force** slider + **Reset NPCs** are visible.
4. Click the canvas to pointer-lock; LMB on an NPC along the look ray knocks them into limp. Settled legs stay mostly extended or lightly bent; they do not fold shut with the feet parked at the hips. Hand bones always simulate with the arms, so the wrists follow the fall. Hands fall beside the body instead of crossing on the chest. A T-pose / mid-swing death does not hold the arms out stiff. The limp hits the room walls and obstacles and rebounds instead of falling through them. A body that lands on a crate or block slides off to the floor instead of freezing draped on the edge. The same slide-off applies if a limp stalls piled against a wall. Walk and look around: a settled corpse stays visible even when the original spawn point is behind the camera or off screen. Change **Force** between shots.
5. **Reset NPCs** stands them back on their authored feet poses and restarts the loop clips.
6. Stop restores the authored level (no limp bodies left in edit).
7. Open `combat-test-room`, press Play. Both Enemy instances start standing at 100 Health. Three Pistol shots leave the hit instance alive at 25. The fourth shot ragdolls that instance. The other instance stays at 100. **Reset NPCs** restores both.

## Standalone player

1. `npm run dev` → open `/player.html?level=ragdoll-test-room`.
2. Same crosshair / Force / LMB behavior as editor Play.
3. No React / editor chrome.
4. `player.html?level=combat-test-room` loads two standing Enemy instances, Pistol damage 25, and the same Health / ragdoll / Reset NPCs sequence.

## Out of scope (this slice)

Weapons inventory, health/death UI, AI, Visual Scripting hooks, player self-ragdoll, Characters Aim redesign.

## Automated coverage

- `npcCharacterComponent` — component JSON / factory / registry.
- `npcPlaySystem` — hitscan pick helper using character mesh bounds; parked muzzle Points and weapon meshes do not inflate the pick box; Play skinned meshes stay unculled so a ragdoll remains visible after the body leaves the spawn-feet bound.

Manual 2026-12-31 hitscan bounds on `combat-test-room`: editor Play and `player.html` kept armed Enemy pick boxes at character height while muzzle Points stayed parked on the weapon. A wall shot and a near miss did not damage an Enemy. The Pillar still blocked a shot from spawn. See `ACCEPTANCE_ENEMY_PREFAB.md`.
- `playCombatHud` — create / dispose (DOM stub-safe).
- `ragdollWallCollision` — Play static colliders snapshot into the limp world; a shoved body stops and rebounds at a wall.
- `ragdollCrateSlideOff` — a lighthouse limp that stalls draped on a crate or piled on a wall slides off to the floor.
- `ragdollShoulderDrop` — lighthouse bind and jumping-jack deaths keep the forearms uncrossed and the settled hands on their own sides; bind settle span stays under 0.95.
- `ragdollTestRoomObstacles` — `ragdoll-test-room` keeps collidable crate / pillar / barrier / corner-block brushes that Play physics builds.
- `ragdollTestRoomShadowContact` — `ragdoll-test-room` Directional Sun keeps shadow bias and normal bias at 0.
- Ragdoll lives under `src/runtime/ragdoll/` with thin editor re-exports (`architectureBoundaries`).
