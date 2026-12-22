# Acceptance — Play controllers (World Settings)

**Date:** 2026-11-30

## What shipped

- Level-authored `world.play` (controller + camera) in **World Settings → Play / Camera** (first section).
- Same Play / Camera fields on each **Character** (Characters inspector), plus editable **Pawn hierarchy**.
- Three controllers: **First person**, **Third person** (spring-arm hierarchy), **Isometric** (ortho/high-angle).
- Unreal-style **PlayerPawn** hierarchy: root → **Collision** / mesh / boom / attachments → camera; controllers **possess** the pawn.
- **Collision** folder holds an editable series of shapes (capsule / sphere / box / cylinder). Default is a wireframe capsule; those shapes are the Play physics colliders.
- **Player Spawn → Character** binds that character’s play + pawn for Play (else level `world.play` + default capsule).
- Editor Play and standalone `player.html` both use `createPlayController`.
- The three controllers appear as built-in assets under Content Browser → **Controllers** (selectable; Details → Apply to World Play). Controllers are creatable; each stores `play` + `pawn`. Characters defaults to Controllers / First Person (not blank). Collision capsule is a low-poly procedural wireframe editable in Details. See also `ACCEPTANCE_CONTROLLER_DEFAULT_SETUP.md`.

## Manual checks

1. Open World Settings. Confirm **Play / Camera** is first; switch controller and see mode-specific fields.
1b. Content Browser → Controllers → select First / Third / Isometric; Details shows the controller; **Apply to World Play** sets the level default. **New Controller** creates a custom asset.
2. Characters → left rail tabs: Controllers | Characters | Hierarchy. Controllers is the default; First Person shows a working pawn + capsule without selecting a Character. Hierarchy draws **every** pawn node. Edit Collision in the right Details panel.
3. Select Player Spawn → pick Character; Play uses character controller + authored collision shapes. Clear Character → level controller JSON pawn (authored capsule).
4. Save / reload level — spawn `characterId` persists; controller choice on level and character persist; collision shapes persist on the character JSON.
5. **First person:** Play — eye camera, WASD, look, jump; collision matches hierarchy shapes. Hold into a wall and walk sideways along it: the view stays planted on the contact.
6. **Third person:** Play — camera behind boom; orbit; boom collision pulls in near walls when enabled; **wireframe collision** at the pawn.
7. **Isometric:** Play — high-angle (ortho default); WASD relative to view yaw; same wireframe collision.
8. Stop restores edit camera; pawn hierarchy is disposed.
9. `player.html?level=<name>` honors spawn character (loads `/characters/<id>.json`) or level controller.

## Automated

- `worldPlay.test.js`, `playerPawn.test.js`, `playerPawnHierarchy.test.js`, existing PlayerController / gamepad / stair tests.
