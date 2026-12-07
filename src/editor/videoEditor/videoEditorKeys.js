import {
  addMarkerAtPlayhead,
  clearMarks,
  deleteSelection,
  goToEdit,
  goToEnd,
  goToStart,
  liftOrExtract,
  markIn,
  markOut,
  redo,
  selectAll,
  shuttleKey,
  splitAtPlayhead,
  stepFrames,
  toggleSnap,
  togglePlay,
  undo,
  zoomBy,
} from './videoEditorActions.js';
import { setTool, setVideoEditorUi } from './videoEditorStore.js';

/** Premiere-style shortcuts, listed here so the keyboard help and the handler cannot drift. */
export const VIDEO_EDITOR_SHORTCUTS = Object.freeze([
  ['V / A / B / N', 'Selection / Track Select Forward / Ripple Edit / Rolling Edit'],
  ['C / Y / U', 'Razor / Slip / Slide'],
  ['H / Z', 'Hand / Zoom (Alt-click zooms out)'],
  ['S', 'Snapping on / off'],
  ['Space', 'Play / pause'],
  ['J  K  L', 'Play backward / stop / play forward (repeat to speed up)'],
  ['Left / Right', 'Step 1 frame (Shift: 5 frames)'],
  ['Up / Down', 'Previous / next edit'],
  ['Home / End', 'Start / end of the sequence'],
  ['I / O', 'Mark In / Mark Out (Ctrl+Shift+X clears both)'],
  ['M', 'Add marker at the playhead'],
  [', / .', 'Insert / Overwrite the selected source at the playhead'],
  ['; / \'', 'Lift / Extract the In to Out range from the targeted tracks'],
  ['Ctrl+K', 'Add edit (split at the playhead)'],
  ['Delete / Shift+Delete', 'Delete / Ripple delete selected clips'],
  ['Ctrl+A', 'Select all clips'],
  ['Ctrl+Z / Ctrl+Shift+Z', 'Undo / Redo'],
  ['Ctrl+S', 'Save the sequence'],
  ['= / - / \\', 'Zoom in / out / fit the timeline'],
]);

const TOOL_KEYS = { v: 'select', a: 'trackForward', b: 'ripple', n: 'roll', c: 'razor', y: 'slip', u: 'slide', h: 'hand', z: 'zoom' };

/** True when the key press belongs to a text field, not the editor. */
export function isTypingTarget(target) {
  if (!target || !target.tagName) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable === true;
}

/**
 * Run the editor command for a key press.
 * @returns {boolean} true when the key was handled (the caller should preventDefault)
 */
export function handleVideoEditorKey(event, { placeSelectedSource, fitView, save } = {}) {
  if (isTypingTarget(event.target)) return false;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const mod = event.ctrlKey || event.metaKey;

  if (mod) {
    if (key === 'z') { (event.shiftKey ? redo : undo)(); return true; }
    if (key === 'y') { redo(); return true; }
    if (key === 'k') { splitAtPlayhead(); return true; }
    if (key === 'a') { selectAll(); return true; }
    if (key === 's') { save?.(); return true; }
    if (key === 'x' && event.shiftKey) { clearMarks(); return true; }
    return false;
  }
  if (TOOL_KEYS[key] && !event.shiftKey) { setTool(TOOL_KEYS[key]); return true; }
  switch (key) {
    case 's': toggleSnap(); return true;
    case ' ': togglePlay(); return true;
    case 'j': case 'k': case 'l': shuttleKey(key); return true;
    case 'ArrowLeft': stepFrames(event.shiftKey ? -5 : -1); return true;
    case 'ArrowRight': stepFrames(event.shiftKey ? 5 : 1); return true;
    case 'ArrowUp': goToEdit(-1); return true;
    case 'ArrowDown': goToEdit(1); return true;
    case 'Home': goToStart(); return true;
    case 'End': goToEnd(); return true;
    case 'i': markIn(); return true;
    case 'o': markOut(); return true;
    case 'm': addMarkerAtPlayhead(); return true;
    case ',': placeSelectedSource?.('insert'); return true;
    case '.': placeSelectedSource?.('overwrite'); return true;
    case ';': liftOrExtract('lift'); return true;
    case '\'': liftOrExtract('extract'); return true;
    case 'Delete': case 'Backspace': deleteSelection({ ripple: event.shiftKey }); return true;
    case '=': case '+': zoomBy(1.4); return true;
    case '-': zoomBy(1 / 1.4); return true;
    case '\\': fitView?.(); return true;
    case 'Escape': setVideoEditorUi({ selection: [] }); return true;
    default: return false;
  }
}
