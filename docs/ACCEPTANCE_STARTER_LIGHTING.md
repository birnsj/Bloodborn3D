# Acceptance — Starter lighting on New Map

File → **New Map** asks **Additive** vs **Subtractive**, then optionally seeds a starter Lighting Rig.

## Behaviour

- After filename, map mode confirm: **Subtractive** / **Additive**.
- **Additive:** a second confirm asks **Include Lighting** vs **No Lighting** (`seedLighting`).
- **Subtractive:** no lighting prompt — starts without a Lighting Rig (add later via Lights → Lighting Rig). Pass `seedLighting: true` only when you explicitly want it.
- When included:
  - **Procedural sky** on `world.scene` (`backgroundType: 'sky'`, Preetham defaults, grounded skybox on). Not an Outliner actor.
  - **Lighting Rig** Outliner folder (empty hierarchy root — today's Cell actor type, tagged `lighting-rig` / `outliner-folder`) named **Lighting Rig**.
  - Children: **Directional Sun** + **Hemisphere Fill** (parented under the folder).
  - Folder and lights use the **Lighting** authoring layer when present.
- This folder is **not** a modular environment Cell (future Cell Editor). It is only Outliner grouping.
- Factory default when `seedLighting` is omitted: **yes for additive**, **no for subtractive**.

## Existing maps

Creation toolbar → Lights → **Lighting Rig** (last tool) asks to confirm, then inserts the same sky + folder + sun/hemi (undoable). Not drag-and-drop. If a Lighting Rig folder already exists, an alert blocks a second insert.

## Verify

- Automated: `newMapFactory.test.js` (additive seeds by default; subtractive does not; `seedLighting: true` override on subtractive); AppMenuBar asks lighting only for additive; `creationToolbar.test.js` / `lightingRigToolbar.test.js`.
- Manual: File → New Map → Additive → Include Lighting → rig + sky; Additive → No Lighting → bare; Subtractive → no lighting ask, no rig (Lights → Lighting Rig can add it).
