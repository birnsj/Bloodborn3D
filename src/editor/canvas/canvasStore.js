import { useSyncExternalStore } from 'react';
import { CanvasDocument } from './CanvasDocument.js';
import { registerUnsavedProbe } from '../persistence/unsavedWork.js';

/**
 * Canvas workspace session. One module-level document so the board survives switching
 * workspaces. Document data (saved) stays separate from UI tool/selection state.
 */

export const CANVAS_TOOLS = Object.freeze([
  { id: 'select', label: 'Select', key: 'V' },
  { id: 'sticky', label: 'Sticky', key: 'S' },
  { id: 'label', label: 'Label', key: 'T' },
  { id: 'frame', label: 'Frame', key: 'F' },
  { id: 'connect', label: 'Connect', key: 'C' },
  { id: 'pan', label: 'Pan', key: 'H' },
]);

const doc = new CanvasDocument();

const initialUi = () => ({
  tool: 'select',
  selection: [],
  /** First endpoint while drawing a connector. */
  connectFromId: null,
  message: null,
  /** Registry id of the saved canvas asset (null = unsaved). */
  canvasAssetId: null,
  /** Pan/zoom for the board (merged into the document on save). */
  view: { x: 0, y: 0, zoom: 1 },
});

let ui = initialUi();
let version = 0;
let cached = null;
const listeners = new Set();

function bump() {
  version += 1;
  cached = null;
  for (const fn of listeners) fn();
}

doc.subscribe(bump);
registerUnsavedProbe(() => doc.dirty);

export const canvasDoc = doc;

function snapshot() {
  if (cached) return cached;
  const canvas = doc.canvas;
  const selection = ui.selection.filter((id) => canvas.items.some((it) => it.id === id));
  cached = {
    version,
    canvas,
    ui: { ...ui, selection },
    selection,
    dirty: doc.dirty,
    canUndo: doc.canUndo,
    canRedo: doc.canRedo,
  };
  return cached;
}

export const getCanvasEditorState = snapshot;

export function subscribeCanvasEditor(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useCanvasEditor() {
  return useSyncExternalStore(subscribeCanvasEditor, getCanvasEditorState, getCanvasEditorState);
}

export function setCanvasEditorUi(patch) {
  ui = { ...ui, ...patch };
  bump();
}

export function resetCanvasEditorUi(patch = {}) {
  ui = { ...initialUi(), ...patch };
  bump();
}

export function setCanvasMessage(message) {
  setCanvasEditorUi({ message: message || null });
}
