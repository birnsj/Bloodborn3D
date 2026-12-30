# Acceptance — PlayerSpawn Player prefab possession

Date: 2026-12-29

## Authoring

Details → Player Spawn has a **Player prefab** picker. The list includes standalone Player prefabs and children that inherit a Player block. The assignment can be cleared. The existing Character field stays for levels that do not assign a Player prefab.

`playerPrefabId` saves with the level, undoes, and appears in Find References.

Spawn position and facing are unchanged.

## Play

When a Player prefab is assigned:

- Inheritance and sparse overrides are resolved.
- The prefab Controller drives movement, camera, collision, and pawn hierarchy.
- The prefab Character supplies visuals and locomotion animation.
- Character play settings do not override the assigned Controller.
- Runtime Player Health uses the existing Health system and stays independent of placed prefab instances.
- The starting Weapon prefab is equipped instead of the hardcoded Pistol.

When no Player prefab is assigned, Play still uses the spawn Character, level Controller, and Pistol.

Missing Player, Controller, Character, or Weapon references log a diagnostic and Play still starts.

Editor Play and `player.html` share this path.

## Out of this slice

Inventory, AI, death behavior, gameplay UI, and Game Settings are unchanged. First-person weapon visuals are covered in `ACCEPTANCE_EQUIPPED_WEAPON.md`.
