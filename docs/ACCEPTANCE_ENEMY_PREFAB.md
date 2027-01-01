# Acceptance — Enemy prefab

Date: 2026-12-31

Enemy is an Engine Content pawn prefab beside Player. It does not inherit from Player.

## Shipped content

Engine Content → Prefabs → **Enemy** (`prefab_enemy`) is a standalone prefab.

| Field | Default |
| --- | --- |
| Health | Enabled, Health 100, regeneration off |
| Controller | `controller_thirdPerson` |
| Character | none |
| Starting Weapon | none |
| Drop Weapon on Death | on |
| Accuracy | 40% |
| Movement Speed Multiplier | 0.7 |
| Reaction Time | 0.5 s |
| Fire Interval | 1 s |
| Detection Range | 2000 editor units (20 m) |
| Stop Distance | 180 editor units (1.8 m) |
| Weapon attachment | Position/rotation 0, scale 1 |

Project Content Enemy (`prefab_a26e649f-4535-4e41-af22-814527ae38f7`) is a child of Engine Enemy. It keeps Lighthouse Keeper, the jumping-jacks clip on the placement actor, Enemy Flesh, Blockout Pistol as the starting weapon, and overrides Health to 50.

Lighthouse Keeper's Character Prefab ships a RightHand bone-bound socket (`sock_keeper_righthand`) so a world-space weapon can sit in the hand.

`combat-test-room` still places two instances of that Project Enemy id.

## Play

Each Enemy instance gets its own physics capsule. Existing First / Third / Isometric controllers drive that capsule through a per-pawn physics view. Controllers are not duplicated.

AI writes the same look and move keys a controller already reads. Enemies face the player and walk toward them while the Player is inside Detection Range, then stop at Stop Distance. Movement Speed Multiplier scales the Controller move speed.

Camera ownership, pointer lock, keyboard, gamepad, and first-person weapon presentation stay on the possessed Player.

Standing `NpcCharacter` actors on Enemy instances are skipped in Play so a pawn and an NPC are not both spawned. Loose NPCs on `ragdoll-test-room` are unchanged.

Hits still apply instance Health. Death still ragdolls. **Reset NPCs** remounts both Enemy pawns and their weapons.

### Weapon fire (Phase 1B)

Each armed Enemy draws the equipped Weapon prefab on the Character Prefab RightHand socket. The attach path is world-space: hold, Grip, Muzzle, clips, fire sound, muzzle flash, and muzzle light. It is the same graph as the first-person Player weapon, without the camera overlay layer, so a later third-person Player weapon can reuse it.

Weapon `fireRate` is shots per second. Default `0` means no extra cooldown, which keeps current Player click-to-fire. A value above 0 spaces shots by `1 / fireRate` seconds. Each Player and each Enemy instance keeps its own cooldown. Enemy Fire Interval is an extra AI trigger interval and still respects the Weapon cooldown. When `fireRate` is 0, Fire Interval is the only Enemy shot spacing.

Weapon `range` is editor units. Default 200 is 2 m. Player and Enemy both convert that range with `toMeters` before the meter-space hitscan.

Reaction Time starts when the Player is inside Detection Range and visible. Cover or leaving range resets the timer.

Accuracy is aim deviation, not a hit-chance roll. `spreadRadians = 0.25 * (1 - accuracy/100)`. Accuracy 100 is a perfect muzzle-to-capsule ray. Accuracy 40 uses a 0.15 rad cone. An Enemy fires when it has acquired the Player, finished Reaction Time, is facing, the Player capsule is inside weapon range, and Fire Interval plus Weapon cooldown allow a shot. The shot still fires, consumes cooldown, and plays weapon effects on a miss. A closer wall or prop blocks the shot and uses the existing world-hit sound, decal, and particles. A valid Player hit applies Weapon damage through existing Player Health.

Accuracy 40 hit frequency against the standing Player capsule, 800 seeded samples per distance, muzzle aimed at capsule center:

| Distance | Hits |
| --- | --- |
| 1.8 m | 100% |
| 5 m | 49.875% |
| 10 m | 13.625% |

Those rates are the current cone, recorded before any balance change.

Drop Weapon on Death detaches the held weapon at its current world transform and drops it with Play physics. Drop bounds use the visible weapon meshes only, so parked muzzle-flash particles do not inflate the collider. The dropped body collides with world geometry, ignores pawn capsules, and is skipped by hitscan, grounding, and the third-person boom. Drop off keeps the weapon on the ragdoll. Either way the Enemy stops firing. Reset NPCs and encounter restart remove dropped weapons and remount the starting weapon.

Dead Enemies stop moving and firing. HUD, respawn framework, IK, and pathfinding stay later. Player death and encounter restart are covered in `ACCEPTANCE_PLAYER_DEATH.md`.

## Checks

Automated: `prefabEnemy`, `pawnPhysicsBodies`, `enemyPlayAi`, `enemyPlaySystem`, `enemyPlayCombat`, `enemyAccuracy`, `enemyCombatAi`, `enemyWeaponDrop`, `enemyWeaponFire`, `worldWeaponAttach`, `weaponFireRate`, `playNpcCombat`, `npcPlaySystem` (character-mesh hitscan bounds ignore parked muzzle particles and weapons).

Browser-checked 2026-12-31 on `combat-test-room`: Play spawned two Enemy capsules, both faced and approached the possessed Player, and one stopped at 1.8 m. Walking into an Enemy held about 0.59 m capsule separation. WASD still moved the first-person Player. Four 25-damage Pistol hits dropped one instance from 100 to 0 and ragdolled that corpse; the other instance stayed at 100. Stop restored edit mode and both placed instances. `player.html?level=combat-test-room` repeated the two-pawn spawn, approach, Player move, independent damage, and visible ragdoll. `player.html?level=ragdoll-test-room` still spawned four loose NPCs, and the first hit ragdolled one of them. Lighthouse Keeper has no locomotion clips, so the walking mesh stays in a static pose.

**2026-12-31 Phase 1B:** Editor Play on `combat-test-room` drew Blockout Pistols on both Enemy RightHand sockets, kept the first-person Player pistol on the camera, and dropped Player Health through Enemy hits. Default `fireRate` 0 let those hits land as fast as frames. A temporary Blockout `fireRate` 1 spaced Player Health 100 → 75 → 50 → 25; that override was restored. Standing behind Wall W kept Player Health at 100. Killing both Enemies stopped further Player damage. Reset NPCs remounted both hand weapons and firing resumed. A camera hitscan still applied 25 damage to an Enemy. Stop returned to edit. `player.html?level=combat-test-room` spawned two armed Enemies, kept the Player pistol, dropped Player Health, and a Player shot dropped one Enemy from 100 to 75.

**2026-12-31 Phase 1B consistency:** Blockout Pistol range is 2000 editor units (20 m) and fireRate is 2. Player and Enemy both convert Weapon range with `toMeters`. Editor Play on `combat-test-room`: both sides used 20 m rays; a temporary Player range of 200 missed an Enemy at about 4.6 m, then range 2000 hit for 25; Player fireRate 2 blocked a second shot until 0.56 s later; Enemy hits dropped Player Health by 25 on a ~0.5 s cadence, including while still about 4.3 m away; Wall W kept Player Health at 100. `player.html?level=combat-test-room` matched: 2 m miss, 20 m hit for 25, Player fireRate 2, Enemy 25-damage hits about 0.5 s apart with independent Enemy cooldowns, and Wall W obstruction. Verification range overrides were restored in memory and Play was stopped.

**2026-12-31 Enemy combat inspector:** Prefab Editor Project Enemy showed Health 50, Drop Weapon on Death on, and AI defaults 40 / 0.7 / 0.5 / 1 / 2000 / 180. Editor Play on `combat-test-room` spawned both Enemies at Health 50 and Player at 100. One Enemy took 25 damage while the other stayed at 50. A lethal hit ragdolled that Enemy and dropped the Blockout Pistol onto the floor; the Player walked through the dropped gun, a downward hitscan through it hit the floor, and Reset NPCs remounted both weapons. Encounter restart after Player death restored Health, spawn pose, and cleared the drop. A temporary Drop Weapon off override kept the weapon on the RightHand socket after ragdoll; that override was restored. `player.html?level=combat-test-room` matched Health 50 / 100, independent 25-damage, ragdoll drop onto the floor, Reset NPCs cleanup, Player death, and restart. Stop returned the editor to edit mode.

**2026-12-31 Enemy hitscan bounds:** Player hitscan uses the character mesh AABB. Physics capsules stay locomotion-only: loose NPCs have none, and the 0.3 m capsule is narrower than the visible body. Parked muzzle-flash Points, held weapons, helpers, and Character Prefab attachments stay out of the pick box. Editor Play on `combat-test-room` kept each armed Enemy pick height at 1.7 m with parked muzzle Points still on the weapon. A Wall N shot missed both Enemies. A shot above the body missed. From spawn behind the Pillar, the Pillar blocked a camera ray at 0.39 m while the Enemy AABB was 0.57 m, and Health stayed 50. Overlapping Enemies took the nearer hit for 25. A moved Enemy still took 25. Extra parked Points with a different extent left the pick height at 1.7 m, and another Wall N shot left both Enemies at 50. Prefab Editor Blockout Pistol still showed Muzzle flash Pistol Muzzle Flash, Flash light color `#ffb45a`, brightness 15, and range 600. `player.html?level=combat-test-room` matched the 1.7 m pick height, Wall N miss, near miss, Pillar obstruction from spawn, a 25-damage hit after the Player stepped into the room, and a Wall N miss after extra parked Points. Stop returned the editor to edit mode. Shots were triggered from code.

## Out of this slice

Pickup, inventory, HUD, IK, and pathfinding. An AI framework. Side-scrolling and 2D. Accuracy balance after the recorded cone measurements.
