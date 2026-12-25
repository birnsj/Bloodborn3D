# Modular Piece Editor — acceptance

**Tools → Modular Piece Editor** opens a floating, resizable window for building dimensioned blockout pieces in a list
and exporting them as reusable content. No paid generation and no AI generation is involved.

## What an exported piece is

- A one-actor **prefab** holding a `ModularPiece` component. There is no new asset kind.
- The component is plain, engine-neutral data: `version`, `shape`, `params`, `dimensionsEu`, `boundsLocalEu`, `pivot`
  (`bottom-center`), `color`, `materialId`, `textureAssetId`, `grid`, `naming`, `collidable`.
  `dimensionsEu` and `boundsLocalEu` are derived from `shape` and `params` and written for other tools.
- Units are editor units (100 eu = 1 m). The actor origin is the bottom-center of the piece's bounds.
- UVs are physical (measured in meters). The grid material repeats with `uvScale = 100 / periodEu`, so grid lines stay
  the same real size on every piece.
- Grid textures and materials are shared. Identical grid settings give the same signature
  (`mat_modgrid_<signature>`), so they are created once and reused. Solid Color needs no texture.
- References are the existing `materialId` and `textureAssetId` keys, so Find References, delete warnings,
  `npm run assets:deps` and game packaging follow them. An Engine Content export never reuses a Project Content
  grid asset.

## Shapes

| Shape | Parameters | Automatic name | Collision |
|---|---|---|---|
| Box | W, H, D | `Box_WxHxD` | convex hull |
| Cylinder | radius, height, segments | `Cylinder_R_H` (e.g. `Cylinder_R64_H128`) | convex hull |
| Sphere | radius, segments | `Sphere_R` | convex hull |
| Cone | base radius, height, segments | `Cone_R_H` | convex hull |
| Wedge | W, H, D (right-triangle footprint) | `Wedge_WxHxD` | convex hull |
| Ramp | width, rise, length | `Ramp_WxHxD` | convex hull |
| Arch | width, height, depth, thickness, rise, roman or gothic, segments | `Arch_WxHxD` | two legs plus one part per curve segment (the opening stays open) |
| Corner | leg A, height, leg B, thickness (90° L) | `Corner_WxHxD_T` | one part per leg |
| Custom | captured convex geometry | `Custom_WxHxD` | convex hull |

A typed name replaces the automatic one; clearing it restores the automatic name.

**Custom** comes from **Capture Selected Brush**: select one Convex Brush in the level first. Its actor scale is baked
in and its origin moves to bottom-center. A plain Brush must be converted to a Convex Brush in Details first.
Non-convex geometry and geometry over 64 vertices or faces is refused.

## The working list

- Kept per project in browser local storage (`bb.modularPieces.draft.<projectId>`). It is not a project file, is not in
  the asset graph and does not ship. Exported prefabs are the durable result.
- Undo and Redo in the window never touch the open level. While the window has focus, level shortcuts do not act on
  the scene (Save still works).
- Rows are virtualized and share one WebGL thumbnail renderer, released while the window is minimized or closed.
- Each preview starts locked to the same isometric angle. Wedge, ramp, and corner use a half turn so their readable face matches the box. **Locked**, **Rotate**, and **Reset** sit beside that preview. **Rotate** turns the preview by a quarter turn. **Reset** returns that preview to the shared angle and locks it. The preview is 96 px.
- Double-click a row preview to open a larger 3D view of that piece. The larger view has the same **Locked**, **Rotate**, and **Reset** controls. Close it with the close control or by clicking outside it.
- Each row fits the window. Shape sits with the dimension fields. Dimension fields stay short and sit in one row. Name sits with Color, Material, Spacing, and Density. Every control keeps its own label.
- Material, Spacing, and Density open on the row you click, including after the list has scrolled. The choice you click is the one that applies.
- Texel density choices are 128, 256, 512, 1024, and 2048 px/m.

## Engine starter kit

The Modular Piece Editor list opens with the starter set, and **Add Starters** puts back any starter whose name is missing. Those rows can be edited, duplicated, and exported like any other piece. Engine Content → Modular Pieces holds the matching exported prefabs: walls, door leaf, roman and gothic doorways, door lintel, window jamb / sill / header, square post, round column, floors, ceiling, corner, beam, ramp, and roof wedge. Story pieces are 300 eu tall and 20 eu thick. The door opening is 100×220 eu. The window pieces match a 100×120 eu opening.

Every starter uses one shared measurement grid at 2048 px/m. That tile covers 128 eu and repeats, so a 300 eu wall face is three 1 m tiles. The map is not stretched across the wall. Regenerate with `npm run assets:modular-starters`.

## Export

- Destination is **Engine Content** (default) or **Project Content**, under `Modular Pieces`, with textures in
  `Modular Pieces/Textures` and materials in `Modular Pieces/Materials`. Pieces and textures must share a content root.
- Name conflicts default to **Skip**. **Keep both** adds ` (2)`. **Overwrite** asks for confirmation and keeps the
  prefab id, so existing references stay valid.
- **Cancel** writes nothing. The Content Browser refreshes after an export.

## In the level

Drag an exported prefab into the viewport. **Details → Modular Piece** shows the shape and size, the grid material,
color and collidable. Dimensions are read-only there. A warning appears when the actor is scaled, because scaling
stretches the grid. A material can also be dropped onto a piece.

## Manual checks

1. Open the window, add pieces of several shapes, change dimensions, color and grid settings, then Undo and Redo.
2. Select rows with Shift-click and use the bulk bar. Duplicate and delete.
3. Drag and resize the window. Minimize it and restore it.
4. Export two pieces to Engine Content. Confirm the prefabs, textures and materials appear without a reload.
5. Export again and check Skip, Keep both and Overwrite. Cancel once and confirm nothing changed.
6. Drag the pieces into a level. Save, reload, Play, and walk through an arch and up a ramp.
7. Open the level in the player (`/player.html?level=<name>`).
8. `npm run package:game -- --dry-run --entry <level>`: the grid materials and textures are included, nothing missing.

## Verification record (2026-12-24)

**Automated** (`modularPieceGeometry`, `modularPieceRuntime`, `modularPieceGrid`, `modularPieceEditor`,
`modularPieceExport`, `modularPieceExportDisk`): geometry, UVs, collision, naming, draft undo, capture, export
planning, real writes to a temporary asset folder, save/reopen, dependency chain and packaging plan.

**In the browser** (Cursor browser, dev server, background tab, scripted input): the window, bulk edit, capture,
500-row list, export dialog with Cancel and Export, drag of an arch and a custom piece into a temporary level, Details
section, save, reload, Play, standalone player with both grid textures, packaging dry run. The temporary level and
exported files were removed afterwards.

## Follow-up verification (2026-12-24)

Run in a throwaway copy of the project, in headless Chrome with forced software WebGL.

- **Play**, real key presses, player and editor Play: walked through a roman arch, up a ramp and onto a 128 eu deck;
  an arch leg stopped the capsule at its face. Gothic arches, low crowns and ramp sides and back are covered by
  `modularPieceTraversal`.
- **Grid spacing:** 96 generated PNGs (four textured styles, every spacing and density) have lines within 1 px of
  position.
- **Texel density** on the built meshes: 511.7 px/m for 512 and 256.3 for 256. The largest rounding error across all
  settings is 0.1%.
- **Re-export with Overwrite:** prefab ids kept, no duplicates, draft rows and export records survive a reload.
  A bug was fixed here: the editor kept placing the old definition until reload (`prefabRegistryRefresh`).
- **Package** (`package:game` and `package:verify`): the three prefabs, grid materials and textures shipped
  byte-identical, each texture was applied to its mesh, and there were no missing requests or errors.

**Still to do by hand:** feel of window drag, resize and thumbnail rotation with a real mouse; movement feel and
visual check of grid scale on a hardware GPU.

## Layout and larger preview (2026-12-25)

Browser-checked on the running editor at `http://127.0.0.1:5173`. Dimension fields stayed short and on one row for boxes and for the Roman and Gothic doorways. Double-clicking the Roman Doorway preview opened a larger 3D view. **Rotate** turned that view, **Reset** restored the isometric angle, and the close control dismissed it. The draft list was left unchanged.

## Known limits

- The editor has no delete action for prefabs, materials or textures, exported pieces included.
- Exported pieces cannot be loaded back into the list. Edit and re-export from the draft row that made them.
- Re-exporting does not change instances already placed in a level. Delete and place them again.
- Overwrite after a grid change leaves the previous grid material and texture in the project.
- Each piece is its own draw call; there is no instancing. See [`perf/modular-piece-editor.md`](./perf/modular-piece-editor.md).
