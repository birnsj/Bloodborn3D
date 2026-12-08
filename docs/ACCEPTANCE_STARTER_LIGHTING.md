# Acceptance — Starter lighting on New Level

File → **New Level** opens one setup window: **Additive / Subtractive** and **Sky setup Yes / No**.

## Behaviour

- One dialog covers filename, level mode, and sky setup (no chained confirms).
- **Sky setup → Yes** sets `seedLighting: true`: procedural sky + starter Lighting Rig (either level mode).
- **Sky setup → No** starts bare (`seedLighting: false`); add later via Lights → Lighting Rig.
- When sky/lighting is included:
  - **Procedural sky** on `world.scene` (`backgroundType: 'sky'`, Preetham defaults). Grounded skybox stays **off** until an HDRI is assigned (otherwise it samples the studio env and looks like a pixelated green dome). Not an Outliner actor.
  - **Lighting Rig** Outliner folder (empty hierarchy root — today's Cell actor type, tagged `lighting-rig` / `outliner-folder`) named **Lighting Rig**.
  - Children: **Directional Sun** + **Hemisphere Fill** (parented under the folder).
  - Folder and lights use the **Lighting** authoring layer when present.
- This folder is **not** a modular environment Cell (future Cell Editor). It is only Outliner grouping.
- Factory default when `seedLighting` is omitted: **yes for additive**, **no for subtractive**.

## Existing maps

Creation toolbar → Lights → **Lighting Rig** (last tool) asks to confirm, then inserts the same sky + folder + sun/hemi (undoable). Not drag-and-drop. If a Lighting Rig folder already exists, an alert blocks a second insert.

## Verify

- Automated: `newMapFactory.test.js`; `newMapLightingPrompt.test.js` (single `newMapSetup` window); `creationToolbar.test.js` / `lightingRigToolbar.test.js`.
- Manual: File → New Level → Additive + Sky Yes → rig + sky; Additive + Sky No → bare; Subtractive + Sky Yes → carved room with rig; Subtractive + Sky No → no rig.
