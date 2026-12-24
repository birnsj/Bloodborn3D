# Acceptance — Snapping Helper

Level Editor toolbar **Snap**. Grid snap is the Snap icon beside the Grid button and Show → **Grid snap**, and starts on. Moves actors so vertices meet. Does not change UVs (that stays **Align**). Temporary pivot is editor UI only and does not write `contentOffset`.

## Test Room

1. Open `test-room`. Select **Wall East**. Enable **Snap**. Nearby vertices highlight. Click a Wall East corner: amber source + gizmo on that vertex.
2. Click a **Wall South** corner. Wall East translates so the corners meet. Grid snap is ignored for that meet. Undo restores Wall East.
3. Select a prop. Snap a vertex, then **Shift-click** a wall vertex. The prop duplicates and the copy snaps onto that vertex. One undo removes the copy.
4. With a source vertex set, **W / E / R** stay on Snap and transform around the temporary pivot. **Esc** leaves Snap.
5. Enable **2D** on the viewport (Snap is on), switch the pane to **Top**, snap two corners. Height (Y) stays unchanged.

Undo restores the actor and puts the temporary pivot back on the source vertex. Changing the selection off the source actor clears the snap session pivot.

## Automated

`snappingHelper`, `snappingHelperPick`, `snappingHelperPointer`.

## Browser (Test Room, 2026-12-21)

Verified in the Level Editor: Snap source on Wall East, vertex snap onto Wall South, Undo, rotate/scale around the temporary pivot, W/E/R stay on Snap, Shift duplicate-and-snap of a StaticMesh prop, 2D Top snap keeps Y, Esc leaves Snap. Test Room was not saved.
