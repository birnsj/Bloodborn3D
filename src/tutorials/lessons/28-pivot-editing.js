export const pivotEditingLesson = {
  id: 'pivot-editing',
  title: 'Pivot Editing',
  summary: 'Move an actor’s transformation origin without moving geometry, collision, or children.',
  order: 28,
  starterPath: 'tutorials/28-pivot-editing.json',
  steps: [
    {
      id: 'enter-pivot',
      title: 'Enter Pivot Edit',
      body: 'Select a mesh, primitive, or brush. Press P or click Pivot on the level toolbar. The translation gizmo now moves that actor origin (pivot). The change stays on the selected actor in this level. Other copies of the mesh and the mesh asset stay as they are.',
      highlight: 'toolbar.pivotEdit',
      verify: { type: 'always' },
    },
    {
      id: 'hinge-door',
      title: 'Hinge a door',
      body: 'Select Door (hinge pivot). Use Details → Pivot presets (−X) or drag the gizmo. Rotate with E — the door swings around the hinge while geometry stays put.',
      highlight: 'details.pivot',
      verify: { type: 'always' },
    },
    {
      id: 'furniture-bottom',
      title: 'Furniture bottom center',
      body: 'Select Table (bottom pivot). Presets → Bottom. Scale and rotate around the floor contact point.',
      highlight: 'details.pivot',
      verify: { type: 'always' },
    },
    {
      id: 'space-snap',
      title: 'Local / World and snap',
      body: 'Use the World / Local buttons to the right of Pivot for gizmo axes. Grid snap and axis constraints still apply. Escape cancels an in-progress pivot drag.',
      highlight: 'toolbar.gizmoSpace',
      verify: { type: 'always' },
    },
    {
      id: 'asset-default',
      title: 'Asset Viewer pivot gizmo',
      body: 'Click a mesh in Asset Viewer → Pivot Edit. Drag the gold proposed pivot (RGB = imported origin). Geometry stays put. Use Rot Y / Scale to preview around the pivot, then Apply. New placements inherit meta.defaultContentOffset; existing actors do not jump.',
      highlight: 'assetViewer.pivotEdit',
      verify: { type: 'always' },
    },
  ],
};
