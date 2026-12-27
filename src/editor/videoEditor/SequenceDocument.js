import { HistoryStack } from '../history/HistoryStack.js';
import { SequenceError, createSequence, normalizeSequence } from '../../core/videoSequence.js';

/**
 * The sequence being edited, with undo/redo. Every edit goes through `HistoryStack`; because the
 * pure edit functions return new sequences, a command only needs the before and after snapshot.
 *
 * Dragging uses `beginLive` / `live` / `endLive`: the sequence is recomputed from the drag-start
 * snapshot on each pointer move (nothing is recorded), and `endLive` records ONE undo step.
 */
export class SequenceDocument {
  constructor(sequence = createSequence()) {
    this.sequence = sequence;
    /** The sequence as last loaded, started or saved: what Don't Save goes back to. */
    this.savedSequence = sequence;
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

  /** Load a saved sequence (strictly validated); clears history. */
  load(raw) {
    this.sequence = normalizeSequence(raw);
    this.savedSequence = this.sequence;
    this.liveBase = null;
    this.history.undoStack.length = 0;
    this.history.redoStack.length = 0;
    this.dirty = false;
    this.touch();
  }

  /** Start a fresh empty sequence. */
  reset(options) {
    this.sequence = createSequence(options);
    this.savedSequence = this.sequence;
    this.liveBase = null;
    this.history.undoStack.length = 0;
    this.history.redoStack.length = 0;
    this.dirty = false;
    this.touch();
  }

  markSaved() {
    this.savedSequence = this.sequence;
    this.dirty = false;
    this.touch();
  }

  /** Drop unsaved edits (and their undo steps). */
  revert() {
    this.sequence = this.savedSequence;
    this.liveBase = null;
    this.history.undoStack.length = 0;
    this.history.redoStack.length = 0;
    this.dirty = false;
    this.touch();
  }

  /** Apply one undoable edit. `fn(sequence)` returns the new sequence. */
  apply(label, fn) {
    const before = this.sequence;
    const after = fn(before);
    if (!after || after === before) return before;
    const doc = this;
    this.history.execute({
      label,
      do() { doc.sequence = after; },
      undo() { doc.sequence = before; },
    });
    return after;
  }

  /** Like apply(), but turns a rejected edit into a message instead of an exception. */
  tryApply(label, fn) {
    try {
      this.apply(label, fn);
      return null;
    } catch (err) {
      if (err instanceof SequenceError) return err.message;
      throw err;
    }
  }

  beginLive() {
    if (!this.liveBase) this.liveBase = this.sequence;
  }

  /** Recompute from the drag-start snapshot; a rejected position keeps the last good one. */
  live(fn) {
    if (!this.liveBase) this.beginLive();
    try {
      this.sequence = fn(this.liveBase);
    } catch (err) {
      if (!(err instanceof SequenceError)) throw err;
    }
    this.touch();
  }

  endLive(label) {
    const before = this.liveBase;
    this.liveBase = null;
    const after = this.sequence;
    if (!before || before === after) return;
    const doc = this;
    this.history.record({
      label,
      do() { doc.sequence = after; },
      undo() { doc.sequence = before; },
    });
  }

  cancelLive() {
    if (!this.liveBase) return;
    this.sequence = this.liveBase;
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
