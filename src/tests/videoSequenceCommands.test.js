import { describe, expect, it, vi } from 'vitest';
import { SequenceError, clipEnd, createClip, createSequence } from '../core/videoSequence.js';
import { addClip, deleteClips, moveClip, trimClip } from '../core/videoSequenceEdit.js';
import { SequenceDocument } from '../editor/videoEditor/SequenceDocument.js';

function docWithClip() {
  const doc = new SequenceDocument(createSequence({ videoTracks: 1, audioTracks: 1 }));
  const clip = createClip({ assetId: 'vid_a', startFrame: 0, inFrame: 0, outFrame: 100, sourceFrames: 400 });
  const v1 = doc.sequence.tracks[0].id;
  doc.apply('Add clip', (s) => addClip(s, v1, clip));
  return { doc, clip, v1 };
}

const first = (doc) => doc.sequence.tracks[0].clips[0];

describe('video sequence: undo and redo', () => {
  it('every edit is one undoable step and redo restores it', () => {
    const { doc, clip } = docWithClip();
    doc.apply('Trim', (s) => trimClip(s, clip.id, 'end', 60));
    expect(clipEnd(first(doc))).toBe(60);
    doc.undo();
    expect(clipEnd(first(doc))).toBe(100);
    doc.undo();
    expect(doc.sequence.tracks[0].clips).toHaveLength(0);
    expect(doc.canUndo).toBe(false);
    doc.redo();
    doc.redo();
    expect(clipEnd(first(doc))).toBe(60);
    expect(doc.canRedo).toBe(false);
  });

  it('a new edit clears redo, and a no-op edit records nothing', () => {
    const { doc, clip } = docWithClip();
    doc.apply('Trim', (s) => trimClip(s, clip.id, 'end', 60));
    doc.undo();
    doc.apply('Move', (s) => moveClip(s, clip.id, { startFrame: 10 }));
    expect(doc.canRedo).toBe(false);
    const depth = doc.history.undoStack.length;
    doc.apply('Nothing', (s) => s);
    expect(doc.history.undoStack.length).toBe(depth);
  });

  it('a rejected edit becomes a message and leaves history alone', () => {
    const { doc, clip } = docWithClip();
    doc.apply('Lock', (s) => ({ ...s, tracks: s.tracks.map((t, i) => (i === 0 ? { ...t, locked: true } : t)) }));
    const depth = doc.history.undoStack.length;
    expect(doc.tryApply('Delete', (s) => deleteClips(s, [clip.id]))).toMatch(/locked/);
    expect(doc.history.undoStack.length).toBe(depth);
    expect(() => doc.tryApply('Boom', () => { throw new TypeError('bug'); })).toThrow(TypeError);
  });

  it('a drag is recomputed from its start and records exactly one step', () => {
    const { doc, clip } = docWithClip();
    const depth = doc.history.undoStack.length;
    doc.beginLive();
    for (const end of [90, 80, 70, 40]) doc.live((s) => trimClip(s, clip.id, 'end', end));
    expect(clipEnd(first(doc))).toBe(40);
    expect(doc.history.undoStack.length).toBe(depth);
    doc.endLive('Trim');
    expect(doc.history.undoStack.length).toBe(depth + 1);
    doc.undo();
    expect(clipEnd(first(doc))).toBe(100);
  });

  it('cancelling a drag, or undoing mid-drag, restores the start; a rejected position is ignored', () => {
    const { doc, clip } = docWithClip();
    doc.beginLive();
    doc.live((s) => trimClip(s, clip.id, 'end', 50));
    doc.cancelLive();
    expect(clipEnd(first(doc))).toBe(100);

    doc.beginLive();
    doc.live((s) => trimClip(s, clip.id, 'end', 50));
    doc.live(() => { throw new SequenceError('rejected position'); });
    // Undo mid-drag drops the drag, then undoes the last recorded step (adding the clip).
    doc.undo();
    expect(doc.sequence.tracks[0].clips).toHaveLength(0);
    doc.redo();
    expect(clipEnd(first(doc))).toBe(100);
  });

  it('an unchanged drag records nothing', () => {
    const { doc } = docWithClip();
    const depth = doc.history.undoStack.length;
    doc.beginLive();
    doc.endLive('Nothing');
    expect(doc.history.undoStack.length).toBe(depth);
  });

  it('tracks dirty state and notifies subscribers', () => {
    const { doc, clip } = docWithClip();
    expect(doc.dirty).toBe(true);
    doc.markSaved();
    expect(doc.dirty).toBe(false);
    const listener = vi.fn();
    const off = doc.subscribe(listener);
    doc.apply('Trim', (s) => trimClip(s, clip.id, 'end', 60));
    expect(listener).toHaveBeenCalled();
    expect(doc.dirty).toBe(true);
    off();
    listener.mockClear();
    doc.undo();
    expect(listener).not.toHaveBeenCalled();
  });

  it('load validates, clears history and rejects bad data without losing the current sequence', () => {
    const { doc } = docWithClip();
    const saved = JSON.parse(JSON.stringify(doc.sequence));
    doc.load(saved);
    expect(doc.canUndo).toBe(false);
    expect(doc.dirty).toBe(false);
    expect(first(doc).assetId).toBe('vid_a');
    expect(() => doc.load({ ...saved, schemaVersion: 7 })).toThrow(/schemaVersion/);
    expect(first(doc).assetId).toBe('vid_a');
    doc.reset({ name: 'Fresh' });
    expect(doc.sequence.name).toBe('Fresh');
  });
});
