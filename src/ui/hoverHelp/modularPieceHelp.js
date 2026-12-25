/** Modular Piece Editor help (merged into HELP_CONTENT via helpModules.js). */
export const MODULAR_PIECE_HELP = {
  'tools.modularPieces': {
    title: 'Modular Piece Editor',
    body: 'Author reusable blockout shapes with exact dimensions, then export them as prefabs you can place in levels.',
    tips: '100 editor units = 1 meter. The list is a draft kept in this browser until you export it.',
  },
  'modularPiece.add': {
    title: 'Add Piece',
    body: 'Adds a new row using the current default grid settings.',
  },
  'modularPiece.addStarters': {
    title: 'Add Starters',
    body: 'Adds the building-set starter pieces that are not already in this list: walls, doors, posts, floors, and the other architectural pieces.',
    tips: 'Each starter uses the shared 2048 px/m measurement grid. You can edit a row and export it again.',
  },
  'modularPiece.duplicate': {
    title: 'Duplicate Selected',
    body: 'Copies the selected rows below their originals.',
    tips: 'Ctrl+D while this window has focus. A copy counts as never exported.',
  },
  'modularPiece.delete': {
    title: 'Delete Selected',
    body: 'Removes the selected rows from this list. Exported prefabs are not touched.',
    tips: 'Delete key while this window has focus. Undo brings the rows back.',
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
  'modularPiece.capture': {
    title: 'Capture from level',
    body: 'Creates a Custom piece from the selected convex brush in the open level.',
    tips: 'The brush is not changed. Captured dimensions are fixed.',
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
