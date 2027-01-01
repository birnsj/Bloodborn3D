# Acceptance — Avatars Controller draft

Date: 2026-12-31

Avatars keeps Controller `play` and `pawn` on a draft until Save. Character Prefab stays a separate document and history. One action bar follows the active document. Preview uses the draft. Play and `player.html` use the saved Controller.

## Authoring

1. Open Avatars with **None (controller only)** and **First Person**. Change Collision **Radius** from 30 to 35. The preview updates. **Save Controller**, **Undo**, and **Cancel** enable. The Controller file is unchanged until Save.
2. **Undo** restores 30 and clears dirty status. **Redo** restores 35.
3. A typed or scrubbed Collision number records one operation when the edit commits.
4. **Add → Socket**, then **Undo**, removes the Socket. **Save Controller** writes the Controller. **Cancel** restores the last saved Controller.
5. Select a Character. The bar starts on Prefab. Selecting a Prefab hierarchy element or focusing Prefab node properties activates Prefab. Focusing Collision Radius activates Controller. The Save label names the active document. Dirty state does not retarget the bar.
6. With a Character selected, edit a Prefab socket and Collision Radius. Both drafts stay dirty. Focus Collision Radius without changing it: **Save Controller**, Undo, Redo, and Cancel target the Controller. Select the Prefab socket: **Save Prefab**, Undo, Redo, and Cancel target the Prefab. Prefab Undo leaves the Controller Radius unchanged. Controller Undo leaves the Prefab socket unchanged.
7. Switching Character asks only about unsaved Prefab edits. Switching Controller asks only about unsaved Controller edits. Closing Avatars asks if either draft is dirty and can Save both.
8. A registry refresh keeps an unsaved Controller draft.
9. Play and `player.html` use the saved Controller. An unsaved Radius change does not change Play collision until Save.

Browser 2026-12-31 on `combat-test-room`: Move speed 450→460 and Collision Radius 30→35 dirtied the Controller and left the file unchanged. Undo restored 450. Both Prefab and Controller drafts could be dirty at once. Prefab Undo, Redo, and Cancel left Controller Radius 35. Switch and close prompts named the dirty document and Cancel kept the drafts. A focus refresh kept Radius 35. Play used the saved 0.3 m capsule. `player.html?level=combat-test-room` used saved Radius 30 and Move speed 450 after restore.

Browser 2026-12-31 on `test-room`: Collision Radius 30→35 dirtied the Controller. Selecting a Character kept Radius 35. Add Socket dirtied the Prefab and the Save label read **Save Prefab**. Focusing Collision Radius without changing 35 switched the label to **Save Controller**. Selecting the Socket switched it back to **Save Prefab**. Prefab Undo removed the Socket and left Radius 35. Controller Undo restored 30. Hierarchy click activated Prefab. Prefab Redo restored the Socket independently. Cancel reverted the Prefab. Controller, Character, and Prefab files were unchanged. The level was not saved.

## Out of this slice

Character Play, Height, and Ragdoll still save immediately. Character Prefab persistence is unchanged.
