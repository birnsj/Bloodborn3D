# Acceptance — first-person equipped weapon visuals

Date: 2026-12-29

## Runtime

Play and `player.html` resolve the equipped Weapon prefab, including parent inheritance.

When the active Controller is first person, StaticMesh and PrimitiveMesh actors from that prefab are drawn as visuals on a hold node under the Play camera. Player `weaponAttach` position, rotation, and scale use editor units and degrees. Individual actor transforms stay as authored on the Weapon prefab.

Prefab `sockets[]` become named nodes on the equipped weapon. When a socket named Grip is present, Play places the weapon so that socket meets the hold, then `Player.weaponAttach` remains the extra offset. Weapons without a Grip socket keep the previous identity hold. Muzzle anchors the muzzle flash (below). Mag stays a named attach point without a mag mesh. The Blockout Pistol Grip socket is rotated -12° on X to cancel the grip actor's tilt, so the held gun sits level.

The camera parents an identity `PlayerPawn.weaponMotion` node, then the hold. Procedural Gun Lag writes `weaponMotion` only. The hold keeps `weaponAttach`. A grip node under the hold carries the Grip alignment. An identity `equipped-weapon-anim` child sits under that grip node and parents the prefab actors. Fire and Idle clips still write the anim root. Weapon `fireAnimationId`, `equipAnimationId`, `reloadAnimationId`, `holsterAnimationId`, `idleAnimationId`, and `walkAnimationId` load engine-neutral Animation clips. Play, `player.html`, and the Prefab Editor First Person preview share one mixer per attachment. A successful shot plays the Fire clip once. Repeated shots restart from rest. Equip plays once when the first-person weapon attaches and raises into rest. After Equip, Fire, and Reload, the Idle clip loops. Idle is a subtle breathing loop on the anim root. Holster stops Idle; after the Holster clip the hold hides in Play and `player.html`. Drawing again plays Equip, then Idle resumes. Prefab First Person Holster stops Idle and leaves the weapon visible at rest until Equip. Fire, Reload, and Holster can start from Idle with a short crossfade. Idle does not block Reload or Holster. In Play and `player.html`, **R** plays Reload while the weapon is drawn, and **H** holsters then hides the hold; **H** again shows the hold and plays Equip. Fire is blocked while holstered, holstering, or reloading. Missing clips leave the authored pose. These clips do not write `weaponAttach`. Ammo is not consumed.

The Walk clip (2026-12-30) replaces the procedural Gun Sway settings. Measured movement on the ground blends Walk in over 0.2 s and fades Idle out; stopping or leaving the ground blends back to Idle. Walk is added on top of the current pose as an offset from rest, so it continues under Equip, Fire, and Reload. Whole-gun Walk tracks stay level with the hold. Holster fades Walk out. Without a Walk clip, Idle keeps playing.

Equip (draw) now lifts the Blockout Pistol from below the view over 0.4 s. Holster lowers it below the view over 0.35 s and ends there, then the hold hides.

## Aim down sights (2026-12-30)

Hold the right mouse button in Play or `player.html` to aim; release to lower. A weapon can aim only when it has a socket named **Aim**. Put that socket on the sight line, usually at the rear sight. While aiming, the socket sits at the center of the view, 35 cm in front of the eye, and its axes match the camera (forward is -Z). Moving the socket forward or back changes how far the gun sits from the eye.

Weapon `aimZoom` (magnification, default 1.25, range 1–8) and `aimSeconds` (default 0.18, range 0–3) control the blend. At full aim the crosshair hides, mouse look slows by the zoom, and Idle, Walk, and Gun Lag drop to 20%. Fire works while aiming. Reload, Holster, and Equip drop out of aim, which resumes afterward if the button is still held. Aiming moves the grip node; `weaponAttach` and the hitscan ray are unchanged.

## Muzzle flash (2026-12-30)

Weapon `muzzleFlashParticleAssetId` picks a Visual FX effect that plays once per shot at the socket named **Muzzle**. The effect's +Y direction points down the barrel (weapon -Z). On the weapon, effects play their authored burst count in local space and draw at their true size in meters. A looping effect is cut off after 3 s.

`muzzleLightColor`, `muzzleLightIntensity` (0 = off), and `muzzleLightRange` (editor units) set a shadowless point light at the same spot. It lights the gun and the level. Flash and light start on the same frame, and the light fades to zero over the life of the effect's additive emitters (at most 0.5 s; 0.08 s with no effect). Without a Muzzle socket neither appears. Engine Content Weapon has both off. Blockout Pistol uses `fx_pistol_muzzle_flash` and brightness 15. The First Person preview Fire button plays both. Cost: `docs/perf/muzzle-flash.md`.

Weapon visuals do not enter Play physics and do not participate in hitscan or NPC picking. Player hitscan picks the character mesh AABB, so parked muzzle-flash Points and held weapons cannot enlarge an Enemy or NPC target. Hitscan still uses the camera ray and the equipped Weapon damage, range, sounds, and hit decals. World geometry still blocks a farther character.

After the world and post-processing draw, Play, `player.html`, and the Prefab Editor First Person preview clear depth and draw the camera-held weapon on its own layer. Weapon materials keep depth testing, so weapon parts still occlude each other. Level walls and objects no longer cut through the weapon when the player stands against geometry. The overlay uses the same Play camera, FOV, lights, materials, and `weaponAttach` pose. Third-person and isometric Play still do not draw the weapon.

The overlay is one extra scene draw of the weapon meshes. It does not allocate a render target and is not gated by quality presets, because skipping it would restore wall clipping. World post-processing (bloom, SSAO, SSR) stays on the level. Fog and atmosphere are not reapplied on top of the weapon. Planar reflectors and shadow maps do not include the viewmodel.

Third-person and isometric Play do not draw the Player weapon yet. The same hold / Grip / Muzzle graph can attach in world space to a Character Prefab socket; Enemy Play uses that path on the RightHand socket.

Weapon `fireRate` is shots per second. Default 0 keeps unlimited Player click-to-fire. A value above 0 spaces shots with a per-instance cooldown shared by Player and Enemy. Enemy Fire Interval is an extra AI trigger interval on top of that cooldown.

Weapon `range` is editor units. Player and Enemy both convert it with `toMeters` before the meter-space hitscan. Default 200 is 2 m. Blockout Pistol range is 2000 (20 m) and fireRate is 2.

## Test content

Project Content ships:

- Blockout Pistol (`prefab_weapon_pistol_blockout`), a Weapon child with Pistol damage 25, range 2000, fireRate 2, Fire clip `anim_blockout_pistol_fire`, Equip clip `anim_blockout_pistol_equip`, Reload clip `anim_blockout_pistol_reload`, Holster clip `anim_blockout_pistol_holster`, Idle clip `anim_blockout_pistol_idle`, Walk clip `anim_blockout_pistol_walk`, Grip / Muzzle / Mag / Aim sockets, and a PrimitiveMesh blockout with front and two-post rear sights
- Weapon Test Player (`prefab_player_weapon_test`), a Player child that starts with that weapon and a visible first-person attach pose

`combat-test-room` assigns Weapon Test Player on PlayerSpawn.

Engine Content Weapon stores empty Equip, Fire, Reload, Holster, Idle, and Walk animation ids. Engine Content Pistol and Player stay without those clips.

## Prefab Editor

Weapon prefabs open framed on their actors. The hierarchy lists actors and sockets. Add Socket, rename, delete, and gizmo move/rotate/scale write the prefab draft with undo. Sockets save as engine-neutral `sockets[]`. First Person stays a play check of the in-game hold; it is not the weapon setup view.

Player prefabs with a first-person Controller can open a First Person preview that uses the same camera and weapon hold as Play. Positioning writes `Player.weaponAttach` only. Equip plays when the preview attaches the weapon, then Idle loops. Equip, Fire, Reload, and Holster buttons play those clips on the preview, Walk toggles the Walk loop, and Aim toggles the aimed view. See `ACCEPTANCE_PLAYER_PREFAB.md`.

## Checks

Automated: `equippedWeaponVisuals`, `equippedWeaponGripAttach`, `prefabSockets`, `prefabEditorSockets`, `firstPersonWeaponOverlay`, `equippedWeaponFireAnimation`, `equippedWeaponAnimSlots`, `equippedWeaponPlayInput`, `equippedWeaponIdleAnimation`, `equippedWeaponWalkAnimation`, `equippedWeaponAim`, `equippedWeaponMuzzleFlash`.

Manual 2026-12-29 on `combat-test-room`: Play against Wall W, the northwest corner, look up and down, and against the crate kept the Blockout Pistol fully drawn with slide, grip, and sight depth. A camera hitscan struck Wall W at 0.33 m and stamped a hit decal. Play restart kept the overlay. `player.html?level=combat-test-room` matched Play against the wall, including look-down and the same 0.33 m wall hit. Prefab Editor First Person preview still showed the pistol and the attachment gizmo.

Manual 2026-12-29 Fire proof on `combat-test-room`: editor Play, `player.html`, and Prefab Editor First Person on Weapon Test Player each showed the Blockout Pistol at rest. A Play hitscan path shot (`_firePlayShot`) and the Prefab Fire button moved the anim root, slide, and front sight, then restored rest. A second shot repeated from rest. `weaponAttach` on the hold stayed `0.14, -0.11, -0.32`. Pointer-lock mouse fire was not used. A screenshot during the 0.15 s clip did not catch the peak pose.

Manual 2026-12-29 Equip / Reload / Holster on `combat-test-room`: editor Play, `player.html?level=combat-test-room`, and Prefab Editor First Person on Weapon Test Player each bound all four Blockout Pistol clips. Equip played on attach and raised the anim root into rest (peak anim Y about `-0.037` to `-0.044`). Reload dipped the root and moved slide and sight together (slide Z from `-0.07` to about `-0.039`), then restored rest. Holster dipped the root (peak anim Y about `-0.043` to `-0.044`) and returned to rest. Fire still recoiled after those clips. `weaponAttach` on the hold stayed `0.14, -0.11, -0.32`. Prefab First Person showed Equip, Fire, Reload, and Holster buttons. A screenshot after the clips showed the pistol at rest.

Manual 2026-12-29 motion on `combat-test-room`: with defaults off, editor Play and `player.html` kept `PlayerPawn.weaponMotion` at identity and `weaponAttach` at `0.14, -0.11, -0.32`. Enabling Gun Lag, Gun Sway, and Head Bob on the live runtime lagged the motion node, bobbed the camera, played Fire on the anim root, and recovered to rest after walk and jump. The camera shot ray origin followed the bobbed camera. Prefab First Person preview on Weapon Test Player kept `weaponMotion` at identity. Pointer-lock mouse look was not used.

Manual 2026-12-29 Reload / Holster keys on `combat-test-room`: editor Play and `player.html?level=combat-test-room` played Reload on **R** (slide Z from `-0.07` toward rest) and returned to rest. **H** played Holster, then hid the hold. A second **H** showed the hold and played Equip into rest. Fire stayed blocked while holstered. `weaponAttach` stayed `0.14, -0.11, -0.32`. Keys were dispatched as `KeyboardEvent`s, not a focused pointer-lock keyboard.

Manual 2026-12-29 Idle on `combat-test-room`: editor Play and `player.html?level=combat-test-room` bound `anim_blockout_pistol_idle`, looped Idle after Equip, Fire, and Reload, stopped Idle on Holster, and resumed Idle after Draw/Equip. Anim-root Y moved within about 0.0014 m. `weaponAttach` stayed `0.14, -0.11, -0.32`. Prefab First Person on Weapon Test Player showed the Blockout Pistol, looped Idle, returned to Idle after Fire, stopped Idle on Holster, and resumed Idle after Equip. Engine Content Pistol Idle stayed empty. Blockout Pistol showed Idle animation `anim_blockout_pistol_idle`. Pointer-lock mouse fire was not used.

Manual 2026-12-29 sockets: Prefab Editor opened Blockout Pistol framed, listed Slide, Barrel, Grip, Trigger Guard, and Front Sight, and showed Grip, Muzzle, and Mag sockets. Mag Position X moved from 0 to 5; Undo restored 0 and left the prefab clean. Editor Play and `player.html?level=combat-test-room` showed the equipped Blockout Pistol. `Player.weaponAttach` stayed `0.14, -0.11, -0.32`. Prefab Editor First Person on Weapon Test Player at 16:9 showed the pistol and the hold gizmo. `weaponAttach` was not retuned.

Manual 2026-12-30 Walk clip and Gun Lag on `combat-test-room`: in editor Play and `player.html?level=combat-test-room`, walking played the Walk clip (about 2.2 cm sideways) and stopping returned to Idle. A 2.5 rad/s turn shifted the gun about 1.5 cm, and stopping swung it about 0.5 cm past rest before it settled. Fire moved the slide when started from Idle. Prefab Editor showed Walk animation on Blockout Pistol, the First Person Walk toggle looped the clip, and Motion Shop opened the clip on the gun. Avatars showed Gun Lag on with Overshoot 0.35 and no Gun Sway section. Input was simulated and the runtime was stepped at 60 FPS.

Manual 2026-12-30 aim on `combat-test-room`: in editor Play and `player.html?level=combat-test-room`, holding aim centered the front sight between the rear posts, narrowed FOV from 60 to 49.6, hid the crosshair, and allowed firing. In `player.html`, Reload and Holster dropped out of aim and releasing restored the normal view. Prefab Editor listed the rear sights, the Aim socket, and both Aim fields, and the First Person Aim toggle reached full aim. Mouse input and pointer lock were simulated.

Manual 2026-12-30 muzzle flash on `combat-test-room`: in `player.html` a shot showed the flash at the barrel tip and lit nearby characters, and the light reached zero after about 0.1 s. Editor Play and the Prefab First Person Fire button started the flash and light together. Prefab Editor showed the four flash fields on Blockout Pistol. Shots were triggered from code.

Manual 2026-12-31: Prefab Editor Blockout Pistol still showed Muzzle flash Pistol Muzzle Flash, Flash light color `#ffb45a`, Flash light brightness 15, and Flash light range 600. Changing parked muzzle Points did not change Enemy hitscan bounds. Visual FX authoring was not edited.

## Out of this slice

Ammo consumption, arms, Motion Shop character-plus-gun preview, sprint, crouch, gamepad aiming, and third-person Player weapon rendering.
