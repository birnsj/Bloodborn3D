/** Modular Piece Editor help (merged into HELP_CONTENT via helpModules.js). */
export const MODULAR_PIECE_HELP = {
  'tools.modularPieces': {
    title: 'Modular Piece Editor',
    body: 'Author reusable blockout shapes with exact dimensions, then export them as prefabs you can place in levels.',
    tips: '100 editor units = 1 meter. The list reads the saved pieces in Engine Content and Project Content → Modular Pieces. Unsaved rows stay in this browser until you export them.',
  },
  'modularPiece.add': {
    title: 'Add Piece',
    body: 'Adds a new row using Measure 2048.',
  },
  'modularPiece.reloadPieces': {
    title: 'Reload Pieces',
    body: 'Reads the saved modular pieces again and puts back any saved piece that is missing from this list.',
    tips: 'A row you have already edited keeps those edits. New unsaved rows stay.',
  },
  'modularPiece.duplicate': {
    title: 'Duplicate Selected',
    body: 'Copies the selected rows below their originals.',
    tips: 'Ctrl+D while this window has focus. A copy counts as never exported.',
  },
  'modularPiece.delete': {
    title: 'Delete Selected',
    body: 'Removes the selected rows from this list. Exported prefabs are not touched.',
    tips: 'Delete key while this window has focus. Undo brings the rows back. Reload Pieces also puts a saved piece back.',
  },
  'modularPiece.undo': {
    title: 'Undo / Redo',
    body: 'Steps through changes to this list only. The open level has its own history.',
    tips: 'Ctrl+Z and Ctrl+Y while this window has focus.',
  },
  'modularPiece.gridColors': {
    title: 'Grid colors',
    body: 'Sets grid colors for the selected rows, or every row when none are selected.',
    tips: 'Line widths and the labels checkbox apply to Custom Grid rows. Piece color tints the whole grid.',
  },
  'modularPiece.exportSelected': {
    title: 'Export Selected',
    body: 'Opens the export options for the selected rows. Nothing is written until you confirm.',
  },
  'modularPiece.exportAll': {
    title: 'Export All',
    body: 'Opens the export options for every row. Nothing is written until you confirm.',
  },
  'modularPiece.selectAll': {
    title: 'Select all',
    body: 'Selects or clears every piece in the list.',
    tips: 'Selected rows can be edited together from the bar above the list.',
  },
  'modularPiece.select': {
    title: 'Select piece',
    body: 'Includes this row in the current selection.',
    tips: 'Shift-click selects the range from the last clicked row.',
  },
  'modularPiece.shape': {
    title: 'Shape',
    body: 'Chooses the blockout shape for this piece. Changing shape keeps the dimensions that the new shape still uses.',
    tips: 'Custom is available only after a convex brush has been captured.',
  },
  'modularPiece.dimension': {
    title: 'Dimension',
    body: 'Sets this size in editor units. 100 editor units equal 1 meter.',
    tips: 'Drag the number to scrub it, or type a value. The automatic name follows the size until you rename the piece.',
  },
  'modularPiece.archType': {
    title: 'Arch profile',
    body: 'Chooses a roman or gothic curve for the opening.',
  },
  'modularPiece.customSize': {
    title: 'Captured size',
    body: 'Shows the captured brush size in editor units. Captured dimensions stay fixed.',
  },
  'modularPiece.name': {
    title: 'Name',
    body: 'Names this piece. The exported prefab uses this name.',
    tips: 'Clear the name, or use Automatic name, to go back to the name built from the shape and size.',
  },
  'modularPiece.autoName': {
    title: 'Automatic name',
    body: 'Rebuilds the name from the shape and its dimensions.',
  },
  'modularPiece.color': {
    title: 'Color',
    body: 'Tints this piece. On a grid material, the tint covers the whole grid.',
  },
  'modularPiece.material': {
    title: 'Material',
    body: 'Chooses Solid Color, or one of the saved 1 m measuring textures: Measure 128, 256, 512, 1024, 2048, or 4096.',
    tips: 'Each map has its own shade and is labeled with its pixel size, 1 m, px/m, and four 25 eu cells. Larger faces repeat that tile. The maps live in Engine Content → Modular Pieces → Textures.',
  },
  'modularPiece.spacing': {
    title: 'Grid spacing',
    body: 'Sets the distance between grid lines, in editor units.',
    tips: 'The shared measurement tile is at least 128 eu, even when the lines are closer together.',
  },
  'modularPiece.density': {
    title: 'Texel density',
    body: 'Sets how many texture pixels cover one meter. 2048 px/m is the usual target for a 1 m tile.',
  },
  'modularPiece.previewOpen': {
    title: 'Piece preview',
    body: 'Double-click the row preview to open a larger 3D view of that piece.',
    tips: 'Rotate and Reset work the same way as the buttons beside the row preview.',
  },
  'modularPiece.previewLock': {
    title: 'Preview lock',
    body: 'Keeps the preview on the shared isometric angle. Unlock it to drag the piece around.',
  },
  'modularPiece.previewRotate': {
    title: 'Rotate preview',
    body: 'Turns this preview by a quarter turn. The piece itself stays unchanged.',
  },
  'modularPiece.previewReset': {
    title: 'Reset preview',
    body: 'Returns this preview to the shared isometric angle and locks it again.',
  },
  'modularPiece.previewDrag': {
    title: 'Larger preview',
    body: 'Shows this piece larger. Unlock the view to drag it around.',
    tips: 'Rotate and Reset match the row preview. The piece itself stays unchanged.',
  },
  'modularPiece.previewClose': {
    title: 'Close preview',
    body: 'Closes the larger 3D view and returns to the list.',
  },
  'modularPiece.capture': {
    title: 'Capture from level',
    body: 'Creates a Custom piece from the selected convex brush in the open level.',
    tips: 'The brush is not changed. Captured dimensions are fixed.',
  },
  'modularPiece.bulkShape': {
    title: 'Shape for selected',
    body: 'Sets the shape on every selected row that can use it.',
  },
  'modularPiece.bulkColor': {
    title: 'Color for selected',
    body: 'Sets one color on every selected row.',
  },
  'modularPiece.bulkMaterial': {
    title: 'Material for selected',
    body: 'Sets Solid Color or a saved measuring texture on every selected row.',
  },
  'modularPiece.bulkSpacing': {
    title: 'Spacing for selected',
    body: 'Sets grid spacing on every selected row.',
  },
  'modularPiece.bulkDensity': {
    title: 'Density for selected',
    body: 'Sets texel density on every selected row.',
  },
  'modularPiece.gridBackground': {
    title: 'Background color',
    body: 'Sets the grid background color for the rows this panel will apply to.',
  },
  'modularPiece.gridLineColor': {
    title: 'Line color',
    body: 'Sets the grid line color for the rows this panel will apply to.',
  },
  'modularPiece.gridLabelColor': {
    title: 'Label color',
    body: 'Sets the color of grid labels on Custom Grid rows.',
  },
  'modularPiece.cellLine': {
    title: 'Cell line',
    body: 'Sets the minor grid line width in editor units. Custom Grid rows use this width.',
  },
  'modularPiece.edgeLine': {
    title: 'Edge line',
    body: 'Sets the major grid line width in editor units. Custom Grid rows use this width.',
  },
  'modularPiece.gridLabels': {
    title: 'Labels on Custom Grid',
    body: 'Draws measurement labels on Custom Grid rows.',
  },
  'modularPiece.applyGridColors': {
    title: 'Apply grid colors',
    body: 'Writes these colors and line settings onto the selected rows, or onto every row when none are selected.',
  },
  'modularPiece.closeGridColors': {
    title: 'Close grid colors',
    body: 'Closes this panel without applying the colors.',
  },
  'modularPiece.exportDestination': {
    title: 'Export destination',
    body: 'Chooses Engine Content or Project Content for the exported prefabs. Measuring textures stay in Engine Content.',
  },
  'modularPiece.exportPiecesFolder': {
    title: 'Pieces folder',
    body: 'Chooses the folder that receives the exported prefabs.',
  },
  'modularPiece.exportTexturesFolder': {
    title: 'Textures folder',
    body: 'Kept for the export destination. Measuring textures stay in Engine Content / Textures and are not rewritten.',
  },
  'modularPiece.exportNewFolder': {
    title: 'New subfolder',
    body: 'Names a new folder under the current destination folder.',
  },
  'modularPiece.exportAddFolder': {
    title: 'Add folder',
    body: 'Uses the new subfolder name as the destination. The folder is created when you export.',
  },
  'modularPiece.exportSkipAll': {
    title: 'Skip all',
    body: 'Leaves every conflicting piece unexported.',
  },
  'modularPiece.exportKeepAll': {
    title: 'Keep both for all',
    body: 'Exports every conflicting piece under a new name and keeps the existing prefab.',
  },
  'modularPiece.exportOverwriteAll': {
    title: 'Overwrite all',
    body: 'Replaces every conflicting prefab. Export asks for confirmation before it writes.',
  },
  'modularPiece.exportConflict': {
    title: 'Conflict action',
    body: 'Chooses Skip, Keep both, or Overwrite for this piece.',
  },
  'modularPiece.exportCancel': {
    title: 'Cancel export',
    body: 'Closes the export dialog without writing files.',
  },
  'modularPiece.exportConfirm': {
    title: 'Export',
    body: 'Writes the planned prefabs. Measuring textures are the saved Engine Content maps. Nothing is written until you click this.',
  },
  'modularPiece.exportClose': {
    title: 'Close export',
    body: 'Closes the export result.',
  },
  'details.modularPiece': {
    title: 'Modular Piece',
    body: 'A blockout piece authored in Tools, Modular Piece Editor. Its dimensions are fixed in the level.',
  },
  'details.modularPiece.color': {
    title: 'Piece color',
    body: 'Tints the shared grid material for this piece only.',
    tips: 'Other materials keep their own colors.',
  },
  'details.modularPiece.material': {
    title: 'Piece material',
    body: 'The material drawn on every face of this piece.',
  },
};
