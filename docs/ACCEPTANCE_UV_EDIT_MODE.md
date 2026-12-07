# UV Edit mode (Phase 2E follow-up)

Designer request: a level-editor mode that scrolls, rotates and scales UVs by face or by object, usable with the grid, and precise with the arrow keys.

## Approved design

| Question | Decision |
| --- | --- |
| Mouse | Drag directly on the face; the texture follows the cursor. No gizmo. |
| Pivot | Centre of the face. |
| Target | **Face** edits the clicked face's `faceUVs[surfaceId]`. **Object** edits the actor `uv` of every selected actor. |
| Grid | Steps follow the snap settings: Scroll by **Grid**, Rotate by **Rot**, Scale by **Scale**. |
| Arrows | One step per press. Shift+arrow = 1/10 step. With Snap off, arrows use the 1/10 step. |

## How it works

- Toolbar **UV** button or key `U` toggles the mode. `Esc` cancels a drag in progress, then exits the mode.
- **T / E / R** pick Scroll / Rotate / Scale; the mode stays on UV. A Scroll/Rotate/Scale control group in the toolbar does the same. **W is not used** because it flies the camera forward (free-fly with A/S/D); in UV mode W does nothing to the tool. Scroll moved from W to T for this reason. **Tab / Shift+Tab** step through Scroll → Rotate → Scale (see `ACCEPTANCE_TOOL_MODE_CYCLE.md`).
- **Face | Object** switch in the toolbar. Switching to Object clears the face highlight.
- Arrow mapping: the face axis closest to screen-right handles Left/Right, the other handles Up/Down. Rotate: Right/Up clockwise, Left/Down counter-clockwise. Scale: Up/Right makes the picture bigger (the stored scale value goes down), Down/Left smaller.
- The transform gizmo is hidden while the mode is on and returns when it exits.
- Each drag and each arrow press is one undo step ("Face UV scroll", "Object UV rotate", ...).
- No new saved fields and no schema change. UV layers are the existing `uv` and `faceUVs` (`scale`, `offset`, `rotation` in degrees).

## Help and teaching

- Hover help on the toolbar controls (`src/ui/hoverHelp/uvEditHelp.js`): UV, Face, Object, Scroll, Rotate, Scale. No hover help on panels.
- Keyboard shortcuts overlay: "UV edit mode" section.
- Encyclopedia: "UV Edit Mode" (linked from Surface and Align to Neighbor); Details → Surface UV help points to it.
- Academy: lesson "Surface & Align Tools" has two new steps (enter UV Edit, try it).
- README Phase 2E line mentions the mode.

## Math

The UV chain is t = F(A(p)): p is the density UV (position / 100 editor units), A the actor `uv`, F the `faceUVs` entry. Each layer is applied scale, then rotate, then offset.

- Scroll moves the layer offset so the texture follows the cursor exactly, for any layer.
- Rotate turns the layer about the face centre. Exact for uniform scale, approximate for non-uniform scale.
- Scale changes the mean scale by a step (the X/Y ratio is kept, minimum 0.01) with the face centre held fixed.
- Rounding: scale 4 dp, offset 5 dp, rotation 3 dp.

Code: `src/rules/uvEditOps.js` (pure math), `src/runtime/uvFrame.js` (face frame from the live mesh), `src/runtime/sceneView/uvEdit.js`, `src/editor/uvEdit/uvEditSession.js`, `src/editor/provider/useUvEditMode.js`, `src/editor/viewport/viewportUvEdit.js`, `src/editor/history/uvEditCommands.js`, `src/editor/layout/UvEditControls.jsx`.

## Limitations

- The material's own UV layer (the material's uvScale / rotation) is ignored. Only actor `uv` and `faceUVs` are edited.
- Curved faces use the plane of the triangle that was hit.
- Rotation with non-uniform scale is approximate.
- In Object target the pivot is the centre of the picked face. With several actors selected, the others receive the same parameter change.
- A drag rebuilds the edited actor's mesh on every pointer move.

## Verified automatically

- `uvEditMode.test.js` (38): the edit math is checked against the real `composeGeometryUv`, for Face and Object, scroll / rotate / scale, seen from the front and from behind. Also face frame, snapping, arrow mapping, session, undo command.
- `uvEditModeKeys.test.js` (12): T/E/R, W not claimed, arrows, Shift, Esc, `U`.
- `hoverHelp`, `fileSizeBudget` and `architectureBoundaries` pass. Full run 2653 / 2653; lint 154 warnings (unchanged); build passes.
- Scripted run in the real editor (dispatched pointer and key events, nothing saved): `U` toggles the mode and shows the controls; a 50-unit drag gives offset −0.5 as one undo step; undo and redo work; E + arrows rotate ±5° (Shift 0.5°) with the pivot fixed; R + Up/Down scales 1 → 0.9333 and back; W + Up scrolls one grid step (run before the scroll key moved from W to T; re-check T in the real editor); the Object target changes `uv` only; Esc mid-drag restores with no undo entry; Esc exits to Select; the gizmo is hidden in UV mode and returns after.

## Manual browser verification (needs you)

1. Open any level, enable **Snap**, press `U`, click-drag a wall face: the texture sticks to the cursor in grid steps. Turn Snap off: the drag is smooth.
2. `E`, drag on a face: it rotates about the face centre in Rot steps. `R`, drag: it scales about the centre.
3. Arrow keys on a selected face in each of Scroll / Rotate / Scale; Shift for fine steps. Check the directions feel right from a few camera angles, including looking at the face from behind.
4. Switch to **Object** and repeat; confirm the whole object's texture moves and Details shows the change under the actor UV, not Selected Surface.
5. Ctrl+Z / Ctrl+Y after each gesture; Save, reload and confirm the UVs persist; Play and confirm the look matches.
6. Open the standalone player (`/player.html?level=<name>`) with an edited level. The data is plain level JSON, so it should match, but this has not been run.
