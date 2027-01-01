# Acceptance — Controllers as Characters default + procedural capsule

**Date:** 2026-11-30

## What shipped

- Controllers are creatable assets (Content Browser **New Controller**, Characters Measuring Rig bar **Controller** dropdown → New Controller…).
- Controller JSON stores `play` + `pawn` (PlayerPawn hierarchy with Collision shapes).
- Avatars opens as a floating window with **Hierarchy** on the left, **First Person** in the bar Controller dropdown, and **None (controller only)** in the Details Character dropdown — hierarchy preview and Details are live without picking a Character.
- Right Details: Controller identity, **Collision** (primary shape params), **Play / Camera**.
- Collision capsule preview is a low-poly **procedural** closed wireframe (not dense CapsuleGeometry).
- Play without a bound Character loads the level mode’s controller JSON pawn for colliders.

## Manual checks

1. Open Avatars — Controller dropdown shows First Person (next to World / Local); left Hierarchy; center shows pawn hierarchy (capsule, mesh, boom, camera). First Person: camera frustum at eye height on the capsule. Third Person: boom arm behind (length/height/shoulder from Play / Camera). Isometric: elevated angled boom. Right panel shows Collision height/radius. Click a node (or pick it in Hierarchy) to get a translate gizmo; drag to author local position (boom/camera store offsets on top of the Play pose). Picking a Character in Details keeps the full hierarchy in the center and loads the skeletal mesh on the Mesh node (ragdoll / test clips still open the mesh-only preview while active).
2. Edit capsule radius in Details — preview updates. Save writes `Controllers/controller_firstPerson.json`. Undo, Redo, and Cancel target the Controller draft when Character is None. With a Character selected, focusing Collision Radius activates the Controller bar without deselecting the Character.
3. Hierarchy tab — edit Body Capsule; same draft persistence. The left toolbar is **Add**, **Category**, **Collapse All**. Add lists Socket and Capsule / Sphere / Box / Cylinder. Delete a custom node from the context menu or with Delete. Pawn undo uses the Controller draft. Browser 2026-12-30: Add listed those five items; Socket parented under Mesh; Capsule parented under Collision while Mesh was selected; Category opened New Category and was cancelled; keyboard Delete and context-menu Delete removed a Socket; the extra Capsule was removed with Delete. Controller files were restored afterwards. Controller draft undo is in `ACCEPTANCE_AVATARS_CONTROLLER_DRAFT.md`.
4. Controller dropdown → New Controller… — appears under Custom; selecting it shows its own default capsule setup.
5. Content Browser → New Controller — same create path; Controllers folder selected.
6. Play with no Character on spawn — collision matches the active world controller’s authored capsule.
7. Bind a Character on spawn — character pawn wins over controller pawn.

## Automated

- `proceduralCapsuleWireframe.test.js`, `playControllerAssets.test.js`, `playerPawn.test.js`, `pawnHierarchyPreview.test.js` (Play pose per mode).
