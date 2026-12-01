# Acceptance — Controllers as Characters default + procedural capsule

**Date:** 2026-11-30

## What shipped

- Controllers are creatable assets (Content Browser **New Controller**, Characters → Controllers → New).
- Controller JSON stores `play` + `pawn` (PlayerPawn hierarchy with Collision shapes).
- Characters workspace opens on **Controllers** with **First Person** selected by default — hierarchy preview and Details are live without picking a Character.
- Right Details: Controller identity, **Collision** (primary shape params), **Play / Camera**.
- Collision capsule preview is a low-poly **procedural** closed wireframe (not dense CapsuleGeometry).
- Play without a bound Character loads the level mode’s controller JSON pawn for colliders.

## Manual checks

1. Open Characters — Controllers tab active; First Person selected; center shows pawn hierarchy (capsule, mesh, boom, camera); right panel shows Collision height/radius.
2. Edit capsule radius in Details — preview updates; save persists to `Controllers/controller_firstPerson.json`.
3. Hierarchy tab — edit Body Capsule; same persistence.
4. New Controller — appears under Custom; selecting it shows its own default capsule setup.
5. Content Browser → New Controller — same create path; Controllers folder selected.
6. Play with no Character on spawn — collision matches the active world controller’s authored capsule.
7. Bind a Character on spawn — character pawn wins over controller pawn.

## Automated

- `proceduralCapsuleWireframe.test.js`, `playControllerAssets.test.js`, `playerPawn.test.js`.
