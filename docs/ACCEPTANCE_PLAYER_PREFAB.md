# Acceptance — Player prefab authoring

Date: 2026-12-29

Scope: prefab data and Prefab Editor authoring. PlayerSpawn possession is covered in `ACCEPTANCE_PLAYER_SPAWN.md`.

## Shipped Engine Content

Engine Content → Prefabs → **Player** (`prefab_player`) is a standalone schema 2 prefab.

| Field | Default |
| --- | --- |
| Health | Enabled, Health 100, regeneration off |
| Controller | `controller_firstPerson` |
| Character | none |
| Starting Weapon | Engine Content Pistol (`prefab_weapon_pistol`) |
| Weapon attachment | Position/rotation 0, scale 1 |

Player stores those asset ids. It does not copy Controller camera, move, look, or collision, and it does not copy Character mesh or locomotion.

Engine Content Player references only Engine Content assets.

## Prefab Editor

Standalone prefabs can add or remove Player. Health is always shown, with Enabled inside the section. Children inherit Health and can override Enabled and the other Health fields.

The sidebar uses the existing asset pickers for Controller, Character, and Starting Weapon. Weapon attachment uses Location / Rotation / Scale, matching the other Prefab Editor transforms.

Player prefabs whose resolved Controller is first person can switch the preview to **First Person**. That view uses the Play camera (Controller FOV, near 0.05, far 5000) and draws the resolved starting Weapon on the same hold node Play uses. Aspect can be Fit, 16:9, or 16:10. The existing Prefab owned-map preview stays available.

The first-person gizmo translates, rotates, and scales `Player.weaponAttach` only. Numeric fields stay in sync. A typed or scrubbed attachment number records one undo on commit. Undo, redo, and inherited override Reset use the Prefab Editor draft. Save writes Player attachment data. The assigned Weapon's actor poses are not edited.

Children store sparse overrides such as `player.characterId` and `player.weaponAttach.position.x`. Reset restores the inherited parent value for that key only.

Find References tracks `controllerAssetId`, `characterId`, `startingWeaponPrefabId`, and the same ids when they appear as dotted child overrides.

## Checks

Automated: `prefabPlayer`.

Manual 2026-12-29: created disposable Project Content child `Player Authoring Verify`, chose parent Player, assigned Third Person, Tripo Model, and Weapon, set Health 80 and attachment Position X 12 / Rotation Y 45 / Scale Z 1.5, saved sparse overrides, reopened, overrode Position Y to 8, reset Position X, and deleted the disposable child. Engine Content Player stayed at Health 100, First Person, no Character, Pistol, identity attachment.

## Checks (first-person positioning)

Automated: `prefabFirstPersonPreview`.

Manual 2026-12-29: opened Weapon Test Player, switched to First Person, and saw Blockout Pistol at attach 14 / -11 / -32. Fit, 16:9, and 16:10 letterboxed the preview. Numeric Position X 24, Rotation Y 25, and Scale X 1.5 moved the preview weapon; gizmo move changed Position Z, gizmo rotate changed Rotation Z, and gizmo scale changed uniform scale. Undo restored each edit. Inherited Reset of Position X restored 0; Undo brought 14 back, and Reset of Position Y left Position X at 14. Save of Position X 15 survived close/reopen; Position X was then restored to 14 and saved. Play and `player.html` used FOV 60, near 0.05, far 5000, and hold 0.14 / -0.11 / -0.32 m; at 16:9 the pistol sat in the same lower-right camera framing as the preview. Switching back to Prefab preview and closing the editor succeeded. Pistol stayed on the owned-map preview with no First Person bar. Weapon Test Player was left at the shipped attach 14 / -11 / -32.

## Out of this slice

Recoil, animation, arms, ammo, and reload. PlayerSpawn possession is in `ACCEPTANCE_PLAYER_SPAWN.md`. First-person wall clipping is covered in `ACCEPTANCE_EQUIPPED_WEAPON.md`.
