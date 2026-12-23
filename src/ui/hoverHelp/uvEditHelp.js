/** Hover help for UV edit mode (toolbar UV button and the viewport Face / Object controls). */
export const UV_EDIT_HELP = {
  'toolbar.uvEdit': {
    title: 'UV Edit Mode',
    body: 'Click a face to put the UV widget on it. Drag the face to slide its texture under the cursor, or drag the widget handles to scroll, rotate or scale. While UV is on, T scrolls, E rotates and R scales the texture instead of moving the object, and the transform gizmo is hidden. W still flies the camera.',
    tips: 'Rotate and Scale pivot on the centre of the face. Scroll handles stay on the face axes. Steps follow the toolbar: scroll by Grid size, rotate by Rot, scale by Scale (Snap on; Alt ignores them). Tab / Shift+Tab step through Scroll, Rotate and Scale. Arrow keys nudge one step, Shift+arrow a tenth. Each drag or key press is one undo step. Works on brushes, convex brushes, ramps, stairs, columns, arches and curved walls.',
    shortcut: 'U',
  },
  'toolbar.uvFace': {
    title: 'UV Face',
    body: 'Edit only the face you click: its per-surface UV (the same values as Details → Selected Surface).',
    tips: 'The clicked face is tinted and the UV widget sits on that face. Arrow keys act on that face.',
  },
  'toolbar.uvObject': {
    title: 'UV Object',
    body: 'Edit the actor-level UV of every selected object, so all of its faces move together. Click an object to select it; Shift/Ctrl+click adds more.',
    tips: 'The face you last clicked supplies the pivot, the mouse direction and the UV widget. Per-face overrides stay on top of the object UV.',
  },
  'toolbar.uvScroll': {
    title: 'UV Scroll',
    body: 'Drag the face to slide the texture, or drag a widget axis handle to slide on that face axis. Arrow keys slide it by one Grid size on the face (Shift = a tenth).',
    tips: 'Distances are real distances on the face, so a 25-unit step moves the picture 25 units whatever the texture scale is. Key T (W is free-fly, so it is not used here).',
    shortcut: 'T',
  },
  'toolbar.uvRotate': {
    title: 'UV Rotate',
    body: 'Drag around the face centre to turn the texture, or drag the widget ring. Arrow keys turn it by one Rot step (Right/Up clockwise, Left/Down counter-clockwise; Shift = a tenth).',
    tips: 'The face centre stays fixed. With a stretched (non-uniform) texture scale the turn is approximate, because UV data stores rotation after scale.',
    shortcut: 'E',
  },
  'toolbar.uvScale': {
    title: 'UV Scale',
    body: 'Drag away from or toward the face centre to make the texture bigger or smaller, or drag the widget centre handle. Arrow keys change the UV scale by one Scale step (Up/Right = bigger picture, Down/Left = smaller; Shift = a tenth).',
    tips: 'The face centre stays fixed. A bigger picture lowers the UV scale value in Details, because the scale counts tiles.',
    shortcut: 'R',
  },
};
