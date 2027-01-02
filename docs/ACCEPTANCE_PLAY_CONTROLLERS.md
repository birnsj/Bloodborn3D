# Acceptance — Play controllers (World Settings)

**Date:** 2026-11-30

## What shipped

- Level-authored `world.play` (controller + camera) in **World Settings → Play / Camera** (first section).
- Same Play / Camera fields on each **Character** (Characters inspector), plus editable **Pawn hierarchy**.
- Three controllers: **First person**, **Third person** (spring-arm hierarchy), **Isometric** (ortho/high-angle).
- Unreal-style **PlayerPawn** hierarchy: root → **Collision** / mesh / boom / attachments → camera; controllers **possess** the pawn.
- **Collision** folder holds an editable series of shapes (capsule / sphere / box / cylinder). Default is a wireframe capsule; those shapes are the Play physics colliders.
- **Player Spawn → Character** binds that character’s play + pawn for Play (else level `world.play` + default capsule). When a Player prefab is assigned, Play uses that prefab’s Controller and Character instead; see `ACCEPTANCE_PLAYER_SPAWN.md`.
- Editor Play and standalone `player.html` both use `createPlayController`.
- First Person `play.firstPerson.motion` stores independent Gun Lag and Head Bob blocks. Both default off, except that the built-in First Person controller ships with Gun Lag and Head Bob on (2026-12-30). Its Head Bob is 2 horizontal, 3.5 vertical, frequency 1.5 to match the pistol Walk clip, and smoothing 20. Gun Lag **Overshoot** sets how far the gun swings past rest when a turn stops; 0 returns straight to rest. Gun Sway was removed on 2026-12-30 in favor of the weapon Walk animation. World Settings, Controller Play / Camera, and Character Play / Camera share the same fields.
- The three controllers appear as built-in assets under Content Browser → **Controllers** (selectable; Details → Apply to World Play). Controllers are creatable; each stores `play` + `pawn`. Characters defaults to Controllers / First Person (not blank). Collision capsule is a low-poly procedural wireframe editable in Details. See also `ACCEPTANCE_CONTROLLER_DEFAULT_SETUP.md`.

## Manual checks

1. Open World Settings. Confirm **Play / Camera** is first; switch controller and see mode-specific fields.
1b. Content Browser → Controllers → select First / Third / Isometric; Details shows the controller; **Apply to World Play** sets the level default. **New Controller** creates a custom asset.
2. Characters → left rail tabs: Controllers | Characters | Hierarchy. Controllers is the default; First Person shows a working pawn + capsule without selecting a Character. Hierarchy draws **every** pawn node. Edit Collision in the right Details panel.
3. Select Player Spawn → pick Character; Play uses character controller + authored collision shapes. Clear Character → level controller JSON pawn (authored capsule).
4. Save / reload level — spawn `characterId` persists; controller choice on level and character persist; collision shapes persist on the character JSON.
5. **First person:** Play — eye camera, WASD, look, jump; collision matches hierarchy shapes. Hold into a wall and walk sideways along it: the view stays planted on the contact. **R** reloads the drawn weapon. Hold the right mouse button to aim down sights. **H** holsters it, then **H** draws it again. Enable Gun Lag or Head Bob on the Controller used by Play; each toggle is independent. With Gun Lag on, turn and stop: the gun trails, swings past rest, and settles. Prefab First Person preview stays at the authored rest pose.
   Browser 2026-12-29: World Settings and Avatars Controller Play / Camera showed the three collapsed sections, all off, with the starting values. Independent toggles persisted in the open level until Undo. `combat-test-room` Play and `player.html?level=combat-test-room` kept `weaponMotion` at rest with defaults off, then lagged, swayed, bobbed, played Fire, and recovered when motion was enabled on the live runtime. Prefab First Person preview kept `weaponMotion` at identity and `weaponAttach` at 14 / -11 / -32.
6. **Third person:** Play — camera behind boom; orbit; boom collision pulls in near walls when enabled; **wireframe collision** at the pawn. Crosshair beside the character.
7. **Isometric:** Play — high-angle (ortho default); WASD relative to view yaw; same wireframe collision. Visible cursor; no mouse capture.
8. Stop restores edit camera; pawn hierarchy is disposed.
9. `player.html?level=<name>` honors spawn character (loads `/characters/<id>.json`) or level controller.

## Combat aiming (2027-01-01, audit Batch 6)

Weapon **Range** and walls are measured from the shooter in every controller. The camera only chooses what is aimed at.

- **First person:** fires along the camera from the eye, as before.
- **Third person:** the camera looks past the shoulder by **Shoulder Offset**, so the character sits beside the crosshair. The shot goes from the character's chest toward what is under the crosshair; anything between the camera and the character is ignored. Beside a wall the offset shortens (with boom collision on). A nearby corner can block a shot the camera sees past.
- **Isometric:** the mouse is not captured. The cursor aims and the character faces it. Shots are level at chest height unless the cursor is over an enemy or NPC. Hold the right button and drag to turn the camera when **Yaw Orbit** is on. Movement stays relative to the screen. Esc stops editor Play at once, since there is no capture to release.

Manual checks:

1. Third person, 2 m weapon: an enemy about 1.5 m ahead under the crosshair is hit; one 3.5 m away is not. Put a pillar between them: the pillar takes the shot.
2. Third person: strafe so a wall is on the shoulder side; the view does not pass through it.
3. Isometric: move the cursor around the character (it turns to follow), click an enemy (hit), click away from it (miss), right-drag (camera turns), click **Reset NPCs** then press Space (jumps, does not reset again).
4. Repeat 1 and 3 in `player.html`; the on-screen prompt matches the controller.
5. Isometric editor Play: drag the **Force** slider, then press Esc (Play stops). In a split (four-pane) layout, click and right-drag during Play; the active pane and editor cameras are unchanged after Stop.

Browser 2027-01-01 (`combat-test-room`, controller type overridden in memory): editor Play and `player.html` in third person and isometric; with range set to 2 m in the player, both hit at about 1.5 m and missed at 3.5 m with the camera 5 m (third person) and 12 m (isometric) away. First person fired along the camera and still required mouse capture.

Cover, `player.html` on `gameplay-test` and `combat-test-room`, all three controllers, 3,350 shooter positions with real colliders: every shot with a clear line from the shooter hit; every case where the camera saw the enemy but the shooter's line was blocked (14 third person, 67 isometric) stopped at the cover; no shot passed through a solid.

Isometric editor Play on `gameplay-test` with a wall selected, using the browser's own mouse and keyboard input: right-drag, held WASD, Space, plain and Ctrl editor shortcuts, left and middle drag and the wheel changed nothing in the editor; the single and four-pane layouts were unchanged. Stopping Play clears the editor selection, as it already did in first person. **Not run:** the separate Play window, physical hardware input by a person.

Not included: third-person / isometric weapon visuals, muzzle flash or fire animation; gamepad fire; hiding roofs in isometric; backwards and sideways walk animation.

## Automated

- `worldPlay.test.js`, `firstPersonMotion.test.js`, `playerPawn.test.js`, `playerPawnHierarchy.test.js`, `playAim.test.js`, existing PlayerController / gamepad / stair tests.
