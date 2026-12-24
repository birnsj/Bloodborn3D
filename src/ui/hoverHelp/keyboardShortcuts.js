/**
 * Structured keyboard shortcut catalog for Help → Keyboard Shortcuts.
 * Keep in sync with Viewport.jsx keydown / fly / play handlers.
 */

import { VIDEO_EDITOR_SHORTCUTS } from '../../editor/videoEditor/videoEditorKeys.js';

/** @typedef {{ keys: string[], action: string, note?: string }} ShortcutRow */
/** @typedef {{ id: string, title: string, rows: ShortcutRow[] }} ShortcutSection */

/** @type {ShortcutSection[]} */
export const KEYBOARD_SHORTCUT_SECTIONS = [
  {
    id: 'edit',
    title: 'Edit',
    rows: [
      { keys: ['Ctrl', 'S'], action: 'Save level' },
      { keys: ['Ctrl', 'Shift', 'S'], action: 'Save All', note: 'level + dirty materials' },
      { keys: ['Ctrl', 'Z'], action: 'Undo' },
      { keys: ['Ctrl', 'Y'], action: 'Redo', note: 'or Ctrl+Shift+Z' },
      { keys: ['Ctrl', 'A'], action: 'Select all' },
      { keys: ['Ctrl', 'D'], action: 'Duplicate', note: 'keeps the source placement · offset one grid cell on X' },
      { keys: ['Delete'], action: 'Delete', note: 'or Backspace' },
      {
        keys: ['Esc'],
        action: 'Cancel / deselect',
        note: 'clip → place → face-move → leave Align/Surface/Geometry/Snap → clear selection',
      },
      { keys: ['Ctrl', 'LMB'], action: 'Multi-select toggle', note: 'also Shift+LMB' },
      { keys: ['LMB drag'], action: 'Marquee select', note: 'empty viewport space' },
    ],
  },
  {
    id: 'transform',
    title: 'Transform',
    rows: [
      { keys: ['W'], action: 'Move', note: 'camera forward only while free-flying or holding RMB' },
      { keys: ['E'], action: 'Rotate', note: 'fly-up only while already free-flying or holding RMB' },
      { keys: ['R'], action: 'Scale', note: 'again toggles face-resize ↔ Unreal axis gizmo' },
      { keys: ['Tab'], action: 'Next tool mode', note: 'Select: Move → Rotate → Scale · UV: Scroll → Rotate → Scale · Geometry: Face → Edge → Vertex · Shift+Tab goes back' },
      { keys: ['F'], action: 'Focus selection', note: 'frames selection · pane Reset = home zoom' },
      { keys: ['Alt', 'LMB'], action: 'Duplicate + drag', note: 'Move / Rotate / Scale · stays on grid snap' },
      { keys: ['Alt'], action: 'While dragging', note: 'fine move / free rotate·scale (not during Alt-duplicate)' },
      { keys: ['World / Local'], action: 'Gizmo space', note: 'Level toolbar, right of Pivot · world axes vs object axes' },
    ],
  },
  {
    id: 'uv',
    title: 'UV edit mode',
    rows: [
      { keys: ['U'], action: 'UV edit on / off', note: 'toolbar UV button · Esc also leaves it' },
      { keys: ['LMB drag'], action: 'Drag the texture', note: 'drag the face, or a UV widget handle · T scroll · E rotate about the face centre · R scale about it' },
      { keys: ['T', 'E', 'R'], action: 'Scroll / Rotate / Scale', note: 'in UV mode these change the on-face widget · W alone is still Move (not UV Scroll)' },
      { keys: ['Tab'], action: 'Next UV operation', note: 'Scroll → Rotate → Scale · Shift+Tab goes back' },
      { keys: ['←', '→', '↑', '↓'], action: 'Nudge one step', note: 'scroll = Grid size · rotate = Rot · scale = Scale' },
      { keys: ['Shift', 'Arrow'], action: 'Nudge a tenth of a step', note: 'with Snap off every arrow is a tenth step' },
      { keys: ['Alt'], action: 'While dragging', note: 'ignore the grid / snap steps' },
    ],
  },
  {
    id: 'snap',
    title: 'Snap helper',
    rows: [
      { keys: ['LMB'], action: 'Pick source / target vertex', note: 'first click on selection sets temporary pivot · second click snaps' },
      { keys: ['Shift', 'LMB'], action: 'Duplicate and snap', note: 'copies the selection, then snaps the copies' },
      { keys: ['W', 'E', 'R'], action: 'Move / Rotate / Scale', note: 'stays on Snap · transforms around the temporary pivot' },
      { keys: ['2D'], action: 'Toggle 2D snap', note: 'viewport button while Snap is on · drops the view-depth axis' },
      { keys: ['Esc'], action: 'Leave Snap' },
    ],
  },
  {
    id: 'geometry',
    title: 'Geometry / Clip',
    rows: [
      { keys: ['W'], action: 'Keep Move', note: 'stays on Face/Edge/Vertex · does not switch to Select' },
      { keys: ['E', 'R'], action: 'Ignored', note: 'element edit is Move only · Tab changes Face / Edge / Vertex' },
      { keys: ['Tab'], action: 'Face → Edge → Vertex', note: 'Shift+Tab goes back · selection clears on mode change' },
      { keys: ['Alt'], action: 'X-ray pick', note: 'Edge / Vertex through occluders' },
      { keys: ['Shift', 'LMB'], action: 'Add to geo selection', note: 'or Ctrl+LMB' },
      { keys: ['Enter'], action: 'Commit clip', note: 'when a clip plane is ready' },
      { keys: ['Esc'], action: 'Cancel clip / leave Geometry' },
    ],
  },
  {
    id: 'grid',
    title: 'Grid',
    rows: [
      { keys: ['['], action: 'Smaller grid' },
      { keys: [']'], action: 'Larger grid' },
      { keys: ['G'], action: 'Game View', note: 'active pane Show → Game View — hide light icons and helpers; grid and selection stay' },
      { keys: ['Shift', 'G'], action: 'Toggle snap' },
      { keys: ['Alt'], action: 'Fine snap while dragging', note: '1 editor unit on gizmo' },
    ],
  },
  {
    id: 'placement',
    title: 'Placement',
    rows: [
      { keys: ['Esc'], action: 'Cancel place / close tool rollout' },
      { keys: ['Tab'], action: 'Cycle target surface', note: 'while dragging a place preview' },
    ],
  },
  {
    id: 'camera',
    title: 'Camera',
    rows: [
      { keys: ['A', 'S', 'D'], action: 'Free-fly', note: 'perspective · starts free-fly · mouse looks while WASD held · Alt+D does not fly' },
      { keys: ['W'], action: 'Fly forward', note: 'only while free-flying or holding RMB · tap W alone = Move gizmo' },
      { keys: ['Q', 'E'], action: 'Fly down / up', note: 'only while free-flying or holding RMB · tap E alone = Rotate' },
      { keys: ['Shift'], action: 'Fly boost' },
      { keys: ['RMB'], action: 'Look (perspective)', note: 'drag while held' },
      { keys: ['LMB', 'RMB'], action: 'Move (perspective)', note: 'hold both · drag: strafe / up-down · no turn' },
      { keys: ['Ctrl'], action: 'Orbit (perspective)', note: 'hold + move mouse · no button' },
      { keys: ['RMB'], action: 'Pan (ortho)', note: 'Top / Front / Right / iso · no rotate' },
      { keys: ['MMB'], action: 'Measure', note: 'hold and drag · units in Edit → Settings' },
      { keys: ['Shift', 'MMB'], action: 'Pan', note: 'all camera modes · speed in Edit → Settings' },
      { keys: ['Wheel'], action: 'Zoom', note: 'ortho zooms frustum' },
      { keys: ['Space'], action: 'Maximize active pane', note: 'toggle · multi-view only · Play uses Space to jump' },
      { keys: ['Ctrl', '1–9'], action: 'Store camera bookmark', note: 'active pane · saved with the level · undoable' },
      { keys: ['1–9'], action: 'Go to camera bookmark', note: 'restores stored pose + camera mode' },
      {
        keys: ['Show → Flare'],
        action: 'Toggle lensflare preview',
        note: 'viewport Show menu · per pane · Fog / Flare / Post Processing siblings · walls still block flares · Play always shows authored flares',
      },
    ],
  },
  {
    id: 'play',
    title: 'Play',
    rows: [
      { keys: ['WASD'], action: 'Move', note: 'or left stick' },
      { keys: ['Mouse'], action: 'Look', note: 'click viewport · or right stick' },
      { keys: ['Space'], action: 'Jump', note: 'or A / South' },
      { keys: ['`', '~'], action: 'Play console', note: 'type fps + Enter to show / hide the FPS counter · Esc or ` closes' },
      { keys: ['Esc'], action: 'Stop Play', note: 'closes the Play console first if it is open' },
    ],
  },
  {
    id: 'animation',
    title: 'Motion Shop',
    rows: [
      {
        keys: ['Hover'],
        action: 'Control tips',
        note: 'Animation Editor transport · Duplicate / Save as / Rename · Loop · display Rig / Weights / View',
      },
      {
        keys: ['Drag'],
        action: 'Resize editor',
        note: 'split bar above the bottom Animation Editor pane',
      },
      {
        keys: ['RMB'],
        action: 'Clip / category menu',
        note: 'library list · Play / Rename / Delete / Move · Category / Refresh on empty',
      },
    ],
  },
  {
    id: 'contentBrowser',
    title: 'Content Browser',
    rows: [
      {
        keys: ['Shift', 'LMB'],
        action: 'Range-select folders',
        note: 'from last anchor · Ctrl/Cmd toggles · Alt removes',
      },
      {
        keys: ['RMB'],
        action: 'Folder / category menu',
        note: 'New Subfolder · Category · Icon Color · Duplicate · Rename · Delete · Move',
      },
      {
        keys: ['RMB'],
        action: 'Empty-space menu',
        note: 'New Folder · Add Category',
      },
      {
        keys: ['Drag'],
        action: 'Nest or reorder',
        note: 'middle = nest into · thin top/bottom edge = place beside',
      },
      {
        keys: ['RMB'],
        action: 'Asset menu',
        note: 'Asset Viewer · Rename… · Duplicate · Move To Folder (moves file on disk) · Navigate to Asset Folder · Open in Explorer',
      },
      {
        keys: ['RMB'],
        action: 'Level asset menu',
        note: 'Asset Viewer · Open Level · Rename Level… · Delete Level…',
      },
      {
        keys: ['Drag'],
        action: 'Lensflare → light',
        note: 'Lensflares/ asset from Asset Viewer onto a light (or empty space with lights selected)',
      },
      {
        keys: ['Drag'],
        action: 'Skybox → Preview / sky scene',
        note: 'Skybox Editor · Preview sets draft look · sky scene sets World Settings sky',
      },
    ],
  },
  {
    id: 'outliner',
    title: 'Scene Outliner',
    rows: [
      {
        keys: ['Drag'],
        action: 'Reparent / reorder',
        note: 'middle = parent under · top/bottom = beside · drop on Category to section',
      },
      {
        keys: ['RMB'],
        action: 'Actor / category menu',
        note: 'Icon Color · rename category · delete category header only',
      },
    ],
  },
  {
    id: 'editorHelpers',
    title: 'Editor helpers',
    rows: [
      {
        keys: ['Note'],
        action: 'Create, show, or hide sticky notes',
        note: 'Creates a note when none exist, then toggles · + on a note adds · drag header · .editor-local',
      },
      {
        keys: ['Checklist'],
        action: 'Project / level to-dos',
        note: 'Level toolbar · Project + Level tabs · notepad panel · .editor-local',
      },
      {
        keys: ['Ctrl', 'Shift', '/'],
        action: 'Ask ChatGPT…',
        note: 'Window menu · float panel · opens chatgpt.com (Plus in browser)',
      },
    ],
  },
  {
    id: 'projectArt',
    title: 'Project Art Library',
    rows: [
      {
        keys: ['Ctrl', 'A'],
        action: 'Select all visible files',
        note: 'gallery focused · not folders',
      },
      {
        keys: ['Ctrl', 'LMB'],
        action: 'Toggle file in selection',
        note: 'also Cmd on macOS',
      },
      {
        keys: ['Shift', 'LMB'],
        action: 'Range-select files',
        note: 'from last anchor',
      },
      {
        keys: ['Esc'],
        action: 'Clear gallery selection / close preview',
        note: 'preview takes priority when open',
      },
      {
        keys: ['Double-click'],
        action: 'Open the image in the Image Editor',
        note: 'right-click → Open Preview for the floating preview',
      },
    ],
  },
  {
    id: 'videoEditor',
    title: 'Movie Works',
    // The list lives with the key handler so the two cannot drift apart.
    rows: VIDEO_EDITOR_SHORTCUTS.map(([keys, action]) => ({ keys: [keys], action })),
  },
];

/** Plain-text fallback (hover help / tests). */
export function formatKeyboardShortcutsText(sections = KEYBOARD_SHORTCUT_SECTIONS) {
  return sections.map((section) => {
    const lines = section.rows.map((row) => {
      const keys = row.keys.join('+');
      const pad = keys.padEnd(16, ' ');
      const note = row.note ? ` (${row.note})` : '';
      return `  ${pad}${row.action}${note}`;
    });
    return `${section.title}\n${lines.join('\n')}`;
  }).join('\n\n');
}

export const KEYBOARD_SHORTCUTS_TEXT = formatKeyboardShortcutsText();
