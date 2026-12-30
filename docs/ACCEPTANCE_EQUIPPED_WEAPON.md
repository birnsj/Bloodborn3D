# Acceptance — first-person equipped weapon visuals

Date: 2026-12-29

## Runtime

Play and `player.html` resolve the equipped Weapon prefab, including parent inheritance.

When the active Controller is first person, StaticMesh and PrimitiveMesh actors from that prefab are drawn as visuals on a hold node under the Play camera. Player `weaponAttach` position, rotation, and scale use editor units and degrees. Individual actor transforms stay as authored on the Weapon prefab.

Prefab `sockets[]` become named nodes on the equipped weapon. When a socket named Grip is present, Play places the weapon so that socket meets the hold, then `Player.weaponAttach` remains the extra offset. Weapons without a Grip socket keep the previous identity hold. Muzzle and Mag stay named attach points. This slice does not add muzzle FX or mag meshes.

The camera parents an identity `PlayerPawn.weaponMotion` node, then the hold. Procedural Gun Lag and Gun Sway write `weaponMotion` only. The hold keeps `weaponAttach`. A grip node under the hold carries the Grip alignment. An identity `equipped-weapon-anim` child sits under that grip node and parents the prefab actors. Fire and Idle clips still write the anim root. Weapon `fireAnimationId`, `equipAnimationId`, `reloadAnimationId`, `holsterAnimationId`, and `idleAnimationId` load engine-neutral Animation clips. Play, `player.html`, and the Prefab Editor First Person preview share one mixer per attachment. A successful shot plays the Fire clip once. Repeated shots restart from rest. Equip plays once when the first-person weapon attaches and raises into rest. After Equip, Fire, and Reload, the Idle clip loops. Idle is a subtle breathing loop on the anim root. Holster stops Idle; after the Holster clip the hold hides in Play and `player.html`. Drawing again plays Equip, then Idle resumes. Prefab First Person Holster stops Idle and leaves the weapon visible at rest until Equip. Fire, Reload, and Holster can start from Idle with a short crossfade. Idle does not block Reload or Holster. In Play and `player.html`, **R** plays Reload while the weapon is drawn, and **H** holsters then hides the hold; **H** again shows the hold and plays Equip. Fire is blocked while holstered, holstering, or reloading. Missing clips leave the authored pose. These clips do not write `weaponAttach`. Procedural Gun Lag and Gun Sway still write `weaponMotion` only. Ammo is not consumed.

Weapon visuals do not enter Play physics and do not participate in hitscan or NPC picking. Hitscan still uses the camera ray and the equipped Weapon damage, range, sounds, and hit decals.

After the world and post-processing draw, Play, `player.html`, and the Prefab Editor First Person preview clear depth and draw the camera-held weapon on its own layer. Weapon materials keep depth testing, so weapon parts still occlude each other. Level walls and objects no longer cut through the weapon when the player stands against geometry. The overlay uses the same Play camera, FOV, lights, materials, and `weaponAttach` pose. Third-person and isometric Play still do not draw the weapon.

The overlay is one extra scene draw of the weapon meshes. It does not allocate a render target and is not gated by quality presets, because skipping it would restore wall clipping. World post-processing (bloom, SSAO, SSR) stays on the level. Fog and atmosphere are not reapplied on top of the weapon. Planar reflectors and shadow maps do not include the viewmodel.

Third-person and isometric Play do not draw the weapon yet.

## Test content

Project Content ships:

- Blockout Pistol (`prefab_weapon_pistol_blockout`), a Weapon child with Pistol damage 25, Fire clip `anim_blockout_pistol_fire`, Equip clip `anim_blockout_pistol_equip`, Reload clip `anim_blockout_pistol_reload`, Holster clip `anim_blockout_pistol_holster`, Idle clip `anim_blockout_pistol_idle`, Grip / Muzzle / Mag sockets, and a PrimitiveMesh blockout
- Weapon Test Player (`prefab_player_weapon_test`), a Player child that starts with that weapon and a visible first-person attach pose

`combat-test-room` assigns Weapon Test Player on PlayerSpawn.

Engine Content Weapon stores empty Equip, Fire, Reload, Holster, and Idle animation ids. Engine Content Pistol and Player stay without those clips.

## Prefab Editor

Weapon prefabs open framed on their actors. The hierarchy lists actors and sockets. Add Socket, rename, delete, and gizmo move/rotate/scale write the prefab draft with undo. Sockets save as engine-neutral `sockets[]`. First Person stays a play check of the in-game hold; it is not the weapon setup view.

Player prefabs with a first-person Controller can open a First Person preview that uses the same camera and weapon hold as Play. Positioning writes `Player.weaponAttach` only. Equip plays when the preview attaches the weapon, then Idle loops. Equip, Fire, Reload, and Holster buttons play those clips on the preview. See `ACCEPTANCE_PLAYER_PREFAB.md`.

## Checks

Automated: `equippedWeaponVisuals`, `equippedWeaponGripAttach`, `prefabSockets`, `prefabEditorSockets`, `firstPersonWeaponOverlay`, `equippedWeaponFireAnimation`, `equippedWeaponAnimSlots`, `equippedWeaponPlayInput`, `equippedWeaponIdleAnimation`.

Manual 2026-12-29 on `combat-test-room`: Play against Wall W, the northwest corner, look up and down, and against the crate kept the Blockout Pistol fully drawn with slide, grip, and sight depth. A camera hitscan struck Wall W at 0.33 m and stamped a hit decal. Play restart kept the overlay. `player.html?level=combat-test-room` matched Play against the wall, including look-down and the same 0.33 m wall hit. Prefab Editor First Person preview still showed the pistol and the attachment gizmo.

Manual 2026-12-29 Fire proof on `combat-test-room`: editor Play, `player.html`, and Prefab Editor First Person on Weapon Test Player each showed the Blockout Pistol at rest. A Play hitscan path shot (`_firePlayShot`) and the Prefab Fire button moved the anim root, slide, and front sight, then restored rest. A second shot repeated from rest. `weaponAttach` on the hold stayed `0.14, -0.11, -0.32`. Pointer-lock mouse fire was not used. A screenshot during the 0.15 s clip did not catch the peak pose.

Manual 2026-12-29 Equip / Reload / Holster on `combat-test-room`: editor Play, `player.html?level=combat-test-room`, and Prefab Editor First Person on Weapon Test Player each bound all four Blockout Pistol clips. Equip played on attach and raised the anim root into rest (peak anim Y about `-0.037` to `-0.044`). Reload dipped the root and moved slide and sight together (slide Z from `-0.07` to about `-0.039`), then restored rest. Holster dipped the root (peak anim Y about `-0.043` to `-0.044`) and returned to rest. Fire still recoiled after those clips. `weaponAttach` on the hold stayed `0.14, -0.11, -0.32`. Prefab First Person showed Equip, Fire, Reload, and Holster buttons. A screenshot after the clips showed the pistol at rest.

Manual 2026-12-29 motion on `combat-test-room`: with defaults off, editor Play and `player.html` kept `PlayerPawn.weaponMotion` at identity and `weaponAttach` at `0.14, -0.11, -0.32`. Enabling Gun Lag, Gun Sway, and Head Bob on the live runtime lagged the motion node, bobbed the camera, played Fire on the anim root, and recovered to rest after walk and jump. The camera shot ray origin followed the bobbed camera. Prefab First Person preview on Weapon Test Player kept `weaponMotion` at identity. Pointer-lock mouse look was not used.

Manual 2026-12-29 Reload / Holster keys on `combat-test-room`: editor Play and `player.html?level=combat-test-room` played Reload on **R** (slide Z from `-0.07` toward rest) and returned to rest. **H** played Holster, then hid the hold. A second **H** showed the hold and played Equip into rest. Fire stayed blocked while holstered. `weaponAttach` stayed `0.14, -0.11, -0.32`. Keys were dispatched as `KeyboardEvent`s, not a focused pointer-lock keyboard.

Manual 2026-12-29 Idle on `combat-test-room`: editor Play and `player.html?level=combat-test-room` bound `anim_blockout_pistol_idle`, looped Idle after Equip, Fire, and Reload, stopped Idle on Holster, and resumed Idle after Draw/Equip. Anim-root Y moved within about 0.0014 m. `weaponAttach` stayed `0.14, -0.11, -0.32`. Prefab First Person on Weapon Test Player showed the Blockout Pistol, looped Idle, returned to Idle after Fire, stopped Idle on Holster, and resumed Idle after Equip. Engine Content Pistol Idle stayed empty. Blockout Pistol showed Idle animation `anim_blockout_pistol_idle`. Pointer-lock mouse fire was not used.

Manual 2026-12-29 sockets: Prefab Editor opened Blockout Pistol framed, listed Slide, Barrel, Grip, Trigger Guard, and Front Sight, and showed Grip, Muzzle, and Mag sockets. Mag Position X moved from 0 to 5; Undo restored 0 and left the prefab clean. Editor Play and `player.html?level=combat-test-room` showed the equipped Blockout Pistol. `Player.weaponAttach` stayed `0.14, -0.11, -0.32`. Prefab Editor First Person on Weapon Test Player at 16:9 showed the pistol and the hold gizmo. `weaponAttach` was not retuned.

## Out of this slice

Ammo consumption, arms, muzzle effects, Motion Shop character-plus-gun preview, sprint, crouch, ADS, and third-person weapon rendering.
