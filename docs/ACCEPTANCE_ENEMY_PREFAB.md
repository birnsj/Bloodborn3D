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
| Weapon attachment | Position/rotation 0, scale 1 |

Project Content Enemy (`prefab_a26e649f-4535-4e41-af22-814527ae38f7`) is a child of Engine Enemy. It keeps Lighthouse Keeper, the jumping-jacks clip on the placement actor, Enemy Flesh, and Blockout Pistol as the starting weapon.

Lighthouse Keeper's Character Prefab ships a RightHand bone-bound socket (`sock_keeper_righthand`) so a world-space weapon can sit in the hand.

`combat-test-room` still places two instances of that Project Enemy id.

## Play

Each Enemy instance gets its own physics capsule. Existing First / Third / Isometric controllers drive that capsule through a per-pawn physics view. Controllers are not duplicated.

AI writes the same look and move keys a controller already reads. Enemies face the player and walk toward them, then stop at 1.8 m.

Camera ownership, pointer lock, keyboard, gamepad, and first-person weapon presentation stay on the possessed Player.

Standing `NpcCharacter` actors on Enemy instances are skipped in Play so a pawn and an NPC are not both spawned. Loose NPCs on `ragdoll-test-room` are unchanged.

Hits still apply instance Health. Death still ragdolls. **Reset NPCs** remounts both Enemy pawns and their weapons.

### Weapon fire (Phase 1B)

Each armed Enemy draws the equipped Weapon prefab on the Character Prefab RightHand socket. The attach path is world-space: hold, Grip, Muzzle, clips, fire sound, muzzle flash, and muzzle light. It is the same graph as the first-person Player weapon, without the camera overlay layer, so a later third-person Player weapon can reuse it.

Weapon `fireRate` is shots per second. Default `0` means no extra cooldown, which keeps current Player click-to-fire. A value above 0 spaces shots by `1 / fireRate` seconds. Each Player and each Enemy instance keeps its own cooldown. When `fireRate` is 0, Enemy AI waits 0.5 seconds between shots. That fallback lives in Enemy AI, not in the shared Weapon cooldown.

Weapon `range` is editor units. Default 200 is 2 m. Player and Enemy both convert that range with `toMeters` before the meter-space hitscan.

An Enemy fires only when it is facing the player, the Player capsule is inside weapon range, and the shot ray hits that capsule. A closer wall or prop blocks the shot and uses the existing world-hit sound, decal, and particles. A valid Player hit applies Weapon damage through existing Player Health.

Dead Enemies stop moving and firing. HUD, respawn framework, IK, and pathfinding stay later. Player death and encounter restart are covered in `ACCEPTANCE_PLAYER_DEATH.md`.

## Checks

Automated: `prefabEnemy`, `pawnPhysicsBodies`, `enemyPlayAi`, `enemyPlaySystem`, `enemyPlayCombat`, `enemyWeaponFire`, `worldWeaponAttach`, `weaponFireRate`, `playNpcCombat`, `npcPlaySystem`.

Browser-checked 2026-12-31 on `combat-test-room`: Play spawned two Enemy capsules, both faced and approached the possessed Player, and one stopped at 1.8 m. Walking into an Enemy held about 0.59 m capsule separation. WASD still moved the first-person Player. Four 25-damage Pistol hits dropped one instance from 100 to 0 and ragdolled that corpse; the other instance stayed at 100. Stop restored edit mode and both placed instances. `player.html?level=combat-test-room` repeated the two-pawn spawn, approach, Player move, independent damage, and visible ragdoll. `player.html?level=ragdoll-test-room` still spawned four loose NPCs, and the first hit ragdolled one of them. Lighthouse Keeper has no locomotion clips, so the walking mesh stays in a static pose.

**2026-12-31 Phase 1B:** Editor Play on `combat-test-room` drew Blockout Pistols on both Enemy RightHand sockets, kept the first-person Player pistol on the camera, and dropped Player Health through Enemy hits. Default `fireRate` 0 let those hits land as fast as frames. A temporary Blockout `fireRate` 1 spaced Player Health 100 → 75 → 50 → 25; that override was restored. Standing behind Wall W kept Player Health at 100. Killing both Enemies stopped further Player damage. Reset NPCs remounted both hand weapons and firing resumed. A camera hitscan still applied 25 damage to an Enemy. Stop returned to edit. `player.html?level=combat-test-room` spawned two armed Enemies, kept the Player pistol, dropped Player Health, and a Player shot dropped one Enemy from 100 to 75.

**2026-12-31 Phase 1B consistency:** Blockout Pistol range is 2000 editor units (20 m) and fireRate is 2. Player and Enemy both convert Weapon range with `toMeters`. Editor Play on `combat-test-room`: both sides used 20 m rays; a temporary Player range of 200 missed an Enemy at about 4.6 m, then range 2000 hit for 25; Player fireRate 2 blocked a second shot until 0.56 s later; Enemy hits dropped Player Health by 25 on a ~0.5 s cadence, including while still about 4.3 m away; Wall W kept Player Health at 100. `player.html?level=combat-test-room` matched: 2 m miss, 20 m hit for 25, Player fireRate 2, Enemy 25-damage hits about 0.5 s apart with independent Enemy cooldowns, and Wall W obstruction. Verification range overrides were restored in memory and Play was stopped.

## Out of this slice

Player death, HUD, respawn, IK, and pathfinding. An AI framework. Side-scrolling and 2D.
