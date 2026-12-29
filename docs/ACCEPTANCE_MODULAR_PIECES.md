# Modular Piece Editor — acceptance

**Tools → Modular Piece Editor** opens a floating, resizable window for building dimensioned blockout pieces in a list
and exporting them as reusable content. No paid generation and no AI generation is involved.

## What an exported piece is

- A one-actor **prefab** holding a `ModularPiece` component. There is no new asset kind.
- The component is plain, engine-neutral data: `version`, `shape`, `params`, `dimensionsEu`, `boundsLocalEu`, `pivot`
  (`bottom-center`), `color`, `materialId`, `textureAssetId`, `grid`, `naming`, `collidable`.
  `dimensionsEu` and `boundsLocalEu` are derived from `shape` and `params` and written for other tools.
- Units are editor units (100 eu = 1 m). The actor origin is the bottom-center of the piece's bounds.
- UVs are physical (measured in meters). Each mixed measuring map is one 1 m tile with `uvScale` 1, so the shade boxes
  stay the same real size on every piece and larger faces repeat the tile.
- Measuring textures are saved Engine Content files in **Modular Pieces → Textures**: Measure 128, Measure 256,
  Measure 512, Measure 1024, Measure 2048, Measure 4096, and Measure 1M. Each mixed Measure map is a labeled 1 m tile
  with pixel size, `1 m × 1 m`, px/m, and nested 5 / 25 / 50 eu boxes. Each mixed map keeps its own color, and
  the smaller boxes are shades of that color.
  Measure 1M is the 16 × 16 checkerboard map: dark and slate cells, a fine 10 cm grid, light meter borders, and a
  `1M` label in each cell. Its material uses `uvScale` 1/16 so each labeled cell stays 1 m.
  Solid Color needs no texture. Export reuses those maps and does not generate a new grid.
- References are the existing `materialId` and `textureAssetId` keys, so Find References, delete warnings,
  `npm run assets:deps` and game packaging follow them. Project Content pieces may use the Engine Content
  measuring maps.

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

- Opens by reading the saved modular-piece prefabs. In-progress edits and unsaved rows stay per project in browser local
  storage (`bb.modularPieces.draft.<projectId>`). That draft is not a project file, is not in the asset graph and does
  not ship. Exported prefabs are the durable result.
- Undo and Redo in the window never touch the open level. While the window has focus, level shortcuts do not act on
  the scene (Save still works).
- Rows are virtualized and share one WebGL thumbnail renderer, released while the window is minimized or closed.
- Each preview starts locked to the same isometric angle. Wedge, ramp, and corner use a half turn so their readable face matches the box. Lock, Rotate, and Reset sit beside that preview as icon buttons. Rotate turns the preview by a quarter turn. Reset returns that preview to the shared angle and locks it. The preview is 112 px.
- Double-click a row preview to open a larger 3D view of that piece. The larger view has the same Lock, Rotate, and Reset icon buttons. Close it with the close control or by clicking outside it.
- The title bar uses the shared editor title. The icon action bar below it starts with **Export All**, then **Export Selected**, Undo, Redo, Add Piece, Duplicate Selected, Delete Selected, Reload Pieces, and Capture Brush. **Use automatic name** is an icon button beside the Name field. Buttons, fields, and dialogs use the shared editor controls.
- The window opens narrow. Shape sits with the dimension fields. Dimension fields stay short and wrap when the window is narrow. Material sits under Name. The list has no Color control. Every control keeps its own label.
- Material opens on the row you click, including after the list has scrolled. The choice you click is the one that applies. The choices are Solid Color, Measure 128, Measure 256, Measure 512, Measure 1024, Measure 2048, Measure 4096, and Measure 1M. Each Measure choice shows the saved map. The thumbnail stays inside the Material field. Row previews use a downscaled copy of that saved map.
- Mouse-over help sits on the window controls: toolbar buttons, row fields, the selected-row bar, Export, and the larger preview. The window, a row, and those panels themselves stay quiet.

## Engine starter kit

The Modular Piece Editor list reads the saved prefabs in Engine Content → Modular Pieces and Project Content → Modular Pieces. **Reload Pieces** reads those folders again and puts back any saved piece that is missing from the list. Those rows can be edited, duplicated, and exported like any other piece. Engine Content → Modular Pieces holds the building-set prefabs: walls, door leaf, roman and gothic doorways, door lintel, window jamb / sill / header, square post, round column, floors, ceiling, corner, beam, ramp, and roof wedge. Story pieces are 300 eu tall and 20 eu thick. The door opening is 100×220 eu. The window pieces match a 100×120 eu opening.

Every starter uses Measure 2048. That tile covers 1 m and repeats, so a 300 eu wall face is three 1 m tiles. The map is not stretched across the wall. The labeled measuring maps are written by `npm run assets:measure-textures` into Engine Content → Modular Pieces → Textures. Regenerate the starter prefabs with `npm run assets:modular-starters`.

## Export

- Destination is **Engine Content** (default) or **Project Content**, under `Modular Pieces`. Export writes the prefabs into the pieces folder and reuses the saved Engine Content measuring textures and materials.
- Name conflicts default to **Skip**. **Keep both** adds ` (2)`. **Overwrite** asks for confirmation and keeps the
  prefab id, so existing references stay valid.
- **Cancel** writes nothing. The Content Browser refreshes after an export.

## In the level

Drag an exported prefab into the viewport. **Details → Modular Piece** shows the shape and size, the grid material,
color and collidable. Dimensions are read-only there. A warning appears when the actor is scaled, because scaling
stretches the grid. A material can also be dropped onto a piece.

## Manual checks

1. Open the window, add pieces of several shapes, change dimensions and material, then Undo and Redo.
2. Select rows with Shift-click and use the bulk bar. Duplicate and delete.
3. Drag and resize the window. Minimize it and restore it.
4. Export two pieces to Engine Content. Confirm the prefabs appear without a reload and still use Measure 2048.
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

## Mouse-over help (2026-12-25)

Browser-checked on the running editor at `http://127.0.0.1:5173`. Hovering a row Name field, the Grid colors background swatch, an Export destination choice, the larger preview, and the selected-row Shape menu showed the matching help cards. The draft list stayed at 21 pieces, and Export All was cancelled without writing.

## Measuring textures (2026-12-25)

Browser-checked on a fresh editor tab at `http://127.0.0.1:5173`. The Material dropdown listed Solid Color, Measure 1024, Measure 2048, and Measure 4096. Choosing Measure 4096 applied, and Undo restored Measure 2048. The draft list stayed at 21 pieces. The open `test-room.json` tab with unsaved changes was left untouched.

Browser-checked again the same day on a fresh editor tab. Engine Content → Modular Pieces → Textures held Measure 1024, Measure 2048, and Measure 4096. Each thumbnail showed its own pixel size on a 1 m checker. Opening Measure 2048 showed `2048 px`, `1 m × 1 m`, `2048 px/m`, and `4 × 25 eu cells`. Engine Content → Textures no longer listed those maps. The Modular Piece Editor list stayed at 21 pieces on Measure 2048. The earlier unsaved `test-room.json` tab was left untouched.

Browser-checked again the same day on a fresh editor tab. Engine Content → Modular Pieces → Textures held six labeled maps: Measure 128 in amber, Measure 256 in olive, Measure 512 in teal, Measure 1024 in blue, Measure 2048 in slate, and Measure 4096 in plum. Opening Measure 128 showed `128 px`, `1 m × 1 m`, `128 px/m`, and `4 × 25 eu cells`. The Material dropdown listed Solid Color and those six maps. Choosing Measure 128 applied to Wall 1 m, and Undo restored Measure 2048. The draft list stayed at 21 pieces. Engine Content → Textures listed no Measure maps. The earlier unsaved `test-room.json` tabs were left untouched.

## Saved piece list (2026-12-25)

Browser-checked on a fresh editor tab at `http://127.0.0.1:5173`. The Modular Piece Editor showed **Reload Pieces** and listed the saved starter pieces, starting with Wall 1 m. Wall 1 m was removed from the local draft, the editor was closed and opened again, and Wall 1 m returned from the saved prefab. The local draft was restored afterward. The earlier unsaved `test-room.json` tabs were left untouched.

## Narrow window and saved maps (2026-12-26)

Browser-checked on a fresh editor tab at `http://127.0.0.1:5173`. The Modular Piece Editor opened at 520 px wide. The Material dropdown listed Solid Color and Measure 128 through Measure 4096, and each Measure choice showed the saved map. Roman Doorway kept every labeled dimension on the wrapped rows. Choosing Measure 128 applied, and Undo restored Measure 2048. Export All asked only for the pieces folder. Closing the window left one viewport canvas and no leftover menus. The earlier unsaved `test-room.json` tabs were left untouched.

## List layout (2026-12-26)

Browser-checked on the same editor tab at `http://127.0.0.1:5173`. The Modular Piece Editor list had no Color control on the rows or the selected-row bar. At 980 px and at 520 px, Name sat beside Material. Roman Doorway kept every labeled dimension. The Material dropdown listed Solid Color and the six Measure maps. Choosing Measure 128 applied to Roman Doorway, and Undo restored Measure 2048. The earlier unsaved `test-room.json` tabs were left untouched.

## Material thumbnail (2026-12-26)

Browser-checked on the same editor tab at `http://127.0.0.1:5173`. Each Material field was 22 px tall, and the saved-map thumbnail sat inside that field. The open menu listed Solid Color and Measure 128 through Measure 4096, and Measure 4096 stayed fully visible. The earlier unsaved `test-room.json` tabs were left untouched.

## Preview icon buttons (2026-12-26)

Browser-checked on the same editor tab at `http://127.0.0.1:5173`. Lock, Rotate, and Reset sat beside each row preview as icon buttons. Unlock showed the open lock and let the preview leave the isometric angle. Rotate turned Wall 1 m, and Reset restored the locked isometric view. Double-click opened the larger preview with the same three icon buttons. The earlier unsaved `test-room.json` tabs were left untouched.

## Material under Name (2026-12-26)

Browser-checked on the same editor tab at `http://127.0.0.1:5173`. Material sat under Name on Wall 1 m and Roman Doorway. The row preview was 112 px. Roman Doorway kept every labeled dimension. The Material menu opened under the name and listed Solid Color through Measure 4096, then closed on Escape. The earlier unsaved `test-room.json` tabs were left untouched.

## Mixed measuring grid (2026-12-26)

Browser-checked on a fresh editor tab at `http://127.0.0.1:5173`. Each saved Measure map showed mixed cyan 5 eu, green 10 eu, gold 25 eu, and red 50 eu grid lines at 1 px, with the size labels kept at the same size and no label plate. Image Works showed Measure 2048 with those thin mixed lines. Wall 1 m on Measure 2048 showed that mixed grid. Choosing Measure 128 made the Wall 1 m preview amber and softer, and Measure 4096 made it plum. Undo restored Measure 2048. The earlier unsaved `test-room.json` tabs were left untouched.

## Measure 1M (2026-12-26)

Browser-checked on a fresh editor tab at `http://127.0.0.1:5173`. Engine Content → Modular Pieces → Textures listed Measure 1M beside the other Measure maps. Image Works showed the 16 × 16 checkerboard map with a `1M` label in each cell. The Material dropdown listed Measure 1M after Measure 4096 and showed that map. Choosing it applied the checkerboard to Wall 1 m, and the larger preview showed three labeled 1 m cells up the 3 m wall. Undo restored Measure 1024. The earlier unsaved `test-room.json` tabs were left untouched.

## Shade boxes (2026-12-26)

Browser-checked on a fresh editor tab at `http://127.0.0.1:5173`. Engine Content → Modular Pieces → Textures showed Measure 128 in amber, Measure 256 in olive, Measure 512 in teal, Measure 1024 in blue, Measure 2048 in slate, and Measure 4096 in plum. Each mixed map kept that color. Nested 50 eu boxes held 25 eu boxes, and those held 5 eu boxes, each a shade of that color. Image Works showed Measure 128, Measure 2048, and Measure 4096 with those nested shade boxes and the `5 / 25 / 50 eu grid` labels. The Material dropdown listed those maps. Choosing Measure 128 applied the amber nested shade boxes to Wall 1 m, and Undo restored Measure 1024. The earlier unsaved `test-room.json` tabs were left untouched.

## Shared editor styling (2026-12-28)

Browser-checked at `http://127.0.0.1:5173/`. The title bar and action bar used the shared editor styling, and the larger Undo and Redo buttons were no longer clipped. **Use automatic name** renamed Wall 1 m and Undo restored it. The selection bar's Material menu applied Measure 128 and Undo restored Measure 2048. The export dialog and the larger preview used the shared dialog header. Roman Doorway's fields stayed inside its row. Export was cancelled.

## Known limits

- The editor has no delete action for prefabs, materials or textures, exported pieces included.
- A row deleted from the list comes back on the next open or **Reload Pieces**, because the saved prefab is still on disk. Delete does not remove the prefab.
- Re-exporting does not change instances already placed in a level. Delete and place them again.
- Overwrite after a material change leaves the previous measuring material unused. The saved maps stay in Engine Content.
- Each piece is its own draw call; there is no instancing. See [`perf/modular-piece-editor.md`](./perf/modular-piece-editor.md).
