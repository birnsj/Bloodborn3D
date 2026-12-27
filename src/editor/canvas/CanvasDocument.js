import { HistoryStack } from '../history/HistoryStack.js';
import { CanvasError, createCanvas, normalizeCanvas } from '../../core/canvasDoc.js';

/**
 * The canvas being edited, with undo/redo. Pure edits return new documents; a command
 * only needs the before and after snapshot. Dragging uses beginLive / live / endLive.
 */
export class CanvasDocument {
  constructor(canvas = createCanvas()) {
    this.canvas = canvas;
    /** The document as last loaded, started or saved: what Don't Save goes back to. */
    this.savedCanvas = canvas;
    this.listeners = new Set();
    this.version = 0;
    this.dirty = false;
    this.liveBase = null;
    this.history = new HistoryStack({ limit: 200, onChange: () => this.touch(true) });
  }

  touch(dirty = false) {
    this.version += 1;
    if (dirty) this.dirty = true;
    for (const fn of this.listeners) fn();
  }

  subscribe = (fn) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = () => this.version;

  get canUndo() { return this.history.canUndo; }

  get canRedo() { return this.history.canRedo; }

  load(raw) {
    this.canvas = normalizeCanvas(raw);
    this.savedCanvas = this.canvas;
    this.liveBase = null;
    this.history.undoStack.length = 0;
    this.history.redoStack.length = 0;
    this.dirty = false;
    this.touch();
  }

  reset(options) {
    this.canvas = createCanvas(options);
    this.savedCanvas = this.canvas;
    this.liveBase = null;
    this.history.undoStack.length = 0;
    this.history.redoStack.length = 0;
    this.dirty = false;
    this.touch();
  }

  markSaved() {
    this.savedCanvas = this.canvas;
    this.dirty = false;
    this.touch();
  }

  /** Drop unsaved edits (and their undo steps). */
  revert() {
    this.canvas = this.savedCanvas;
    this.liveBase = null;
    this.history.undoStack.length = 0;
    this.history.redoStack.length = 0;
    this.dirty = false;
    this.touch();
  }

  /**
   * Replace the document without an undo step (e.g. board settings that should still autosave).
   */
  replaceWithoutHistory(next, { dirty = true } = {}) {
    if (!next || next === this.canvas) return this.canvas;
    this.canvas = next;
    this.touch(dirty);
    return this.canvas;
  }

  apply(label, fn) {
    const before = this.canvas;
    const after = fn(before);
    if (!after || after === before) return before;
    const doc = this;
    this.history.execute({
      label,
      do() { doc.canvas = after; },
      undo() { doc.canvas = before; },
    });
    return after;
  }

  tryApply(label, fn) {
    try {
      this.apply(label, fn);
      return null;
    } catch (err) {
      if (err instanceof CanvasError) return err.message;
      throw err;
    }
  }

  beginLive() {
    if (!this.liveBase) this.liveBase = this.canvas;
  }

  live(fn) {
    if (!this.liveBase) this.beginLive();
    try {
      this.canvas = fn(this.liveBase);
    } catch (err) {
      if (!(err instanceof CanvasError)) throw err;
    }
    this.touch();
  }

  endLive(label) {
    const before = this.liveBase;
    this.liveBase = null;
    const after = this.canvas;
    if (!before || before === after) return;
    // A click with no movement still rebuilds the doc; do not dirty / undo for that.
    if (JSON.stringify(before.items) === JSON.stringify(after.items)
      && JSON.stringify(before.connectors) === JSON.stringify(after.connectors)) {
      this.canvas = before;
      this.touch();
      return;
    }
    const doc = this;
    this.history.record({
      label,
      do() { doc.canvas = after; },
      undo() { doc.canvas = before; },
    });
  }

  cancelLive() {
    if (!this.liveBase) return;
    this.canvas = this.liveBase;
    this.liveBase = null;
    this.touch();
  }

  undo() {
    this.cancelLive();
    return this.history.undo();
  }

  redo() {
    return this.history.redo();
  }
}
