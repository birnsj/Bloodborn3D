# Tab cycles tool modes (Level Editor)

Designer request: make Tab toggle between all the gizmo modes of tools that have more than one.

## Behaviour

Tab steps forward and Shift+Tab steps back through the active tool's modes, wrapping at the ends.

| Active tool | Tab cycles | Notes |
| --- | --- | --- |
| Select (gizmo) | Move → Rotate → Scale | Same effect as W / E / R. Entering Scale applies the current scale handle style, like R. Pivot Edit is switched off. |
| UV | Scroll → Rotate → Scale | The UV operation (T / E / R). The tool stays UV. |
| Geometry | Face → Edge → Vertex | Same as the toolbar buttons: the element selection clears when the mode changes, and the tool stays Geometry. **W** keeps Move without leaving Geometry; **E / R** stay on Geometry (Move only — status reminds you). |
| Surface, Align | nothing | One mode each. Tab keeps its normal focus behaviour. |

The status bar names the new mode.

## Not affected

- **Placement preview:** Tab still cycles the target surface while a place preview is active. That branch runs first.
- **Left alone:** Ctrl/Alt/Meta+Tab; Tab during a drag or while a clip plane is being placed; Tab inside text fields, dialogs, menus and listboxes (so they keep normal Tab navigation).
- **Not on Tab:** the UV Face | Object switch and the World | Local gizmo space. They are settings next to the operation, not the operation itself.

## Code

`src/editor/viewport/viewportModeCycle.js` (pure `nextToolMode` / `stepInCycle` plus `handleTabModeCycle`), called from `handleViewportKeyDown` in `viewportKeyboard.js`. `Viewport.jsx` only passes `geometryMode` and `setGeometryMode` into the key context.

## Verified automatically

`toolModeCycle.test.js` (10): the cycle order and wrap-around in both directions, which tools have a next mode, Select / UV / Geometry behaviour, single-mode tools ignore Tab, Ctrl/Alt/Meta, mid-drag, clip, dialog and text-field cases, play mode, placement Tab precedence, shortcut listing.

## Manual browser verification (needs you)

1. Select tool, Tab several times: the gizmo goes Move → Rotate → Scale → Move. Shift+Tab goes back.
2. Press `U`, click a face, Tab: the on-face widget steps Scroll → Rotate → Scale. Drag a face or a widget handle after each to confirm the operation.
3. Press Face, Tab: Face → Edge → Vertex → Face; the toolbar highlight follows.
4. Surface tool: Tab does not change any mode.
5. Open a dialog or click into a text field: Tab still moves between its controls.
