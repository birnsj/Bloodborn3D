# Acceptance — Prefab Editor Undo/Redo

Date: 2026-12-31

Prefab Editor Undo/Redo covers Weapon, Health, Player, sockets, owned-map actors, and override Reset on one chronological history.

## Authoring

1. Open Engine Content **Pistol**. Change **Damage** from 25 to 30. **Undo** restores 25. Save and Cancel disable again.
2. Change **Health** from 0 to 50. **Undo** restores 0 and clears dirty status.
3. Change Health, then Damage. **Undo** restores Damage first, then Health.
4. A typed or scrubbed Weapon, Health, or Player number records one operation when the edit commits.
5. On a child prefab, **Reset** of `weapon.damage` restores the parent value. **Undo** brings the override back. A later Health edit stays until its own Undo.
6. Open **Blockout Pistol**. Move Grip Location X, then change Damage. **Undo** restores Damage, then Grip. Reset of `weapon.damage` leaves Grip in place. **Undo** of that Reset restores Damage and keeps Grip.
7. Reset of `actors` is undoable and does not drop the earlier Grip history.
8. Open **Weapon Test Player**. Type Location X from 14 to 24. One **Undo** restores 14 and clears dirty status. Reset of `player.weaponAttach.position.x` is undoable.

## Out of this slice

Avatars Controller draft undo is recorded in `ACCEPTANCE_AVATARS_CONTROLLER_DRAFT.md`. Prefab **Name** is unchanged.
