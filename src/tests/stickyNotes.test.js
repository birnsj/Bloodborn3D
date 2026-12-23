import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createStickyNote,
  normalizeStickyNotes,
  normalizeStickyNotesDoc,
  notesForLevel,
  applyStickyNoteButton,
  setNotesForLevel,
  setStickyNotesVisible,
  stickyNotesVisible,
  STICKY_NOTE_COLORS,
} from '../editor/stickyNotes/stickyNotesModel.js';
import {
  loadStickyNotesDocFromStorage,
  saveStickyNotesDocToStorage,
  STICKY_NOTES_STORAGE_KEY,
} from '../editor/stickyNotes/stickyNotesApi.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('sticky notes model', () => {
  it('creates and normalizes notes with clamped layout', () => {
    const note = createStickyNote({ text: 'fix', x: 150, y: -4, color: 'blue' });
    expect(note.color).toBe('blue');
    expect(note.x).toBe(92);
    expect(note.y).toBe(0);
    expect(note.text).toBe('fix');
    expect(createStickyNote({ w: 40 }).w).toBe(120);
    expect(createStickyNote({ w: 900 }).w).toBe(420);
    expect(STICKY_NOTE_COLORS).toContain('yellow');
    expect(normalizeStickyNotes([{ id: 'a', text: '1' }, { id: 'a', text: 'dup' }, null]))
      .toHaveLength(1);
  });

  it('keeps notes per level in a separate doc', () => {
    let doc = normalizeStickyNotesDoc({});
    doc = setNotesForLevel(doc, 'room-a.json', [
      createStickyNote({ id: 'n1', text: 'A' }),
    ]);
    doc = setNotesForLevel(doc, 'room-b.json', [
      createStickyNote({ id: 'n2', text: 'B' }),
    ]);
    expect(notesForLevel(doc, 'room-a.json').map((n) => n.text)).toEqual(['A']);
    expect(notesForLevel(doc, 'room-b.json').map((n) => n.text)).toEqual(['B']);
    expect(doc.schemaVersion).toBe(1);
    expect(stickyNotesVisible(doc)).toBe(true);
    doc = setStickyNotesVisible(doc, false);
    expect(stickyNotesVisible(doc)).toBe(false);
    expect(notesForLevel(doc, 'room-a.json')).toHaveLength(1);
  });

  it('Note adds the first note when the level has none, then toggles', () => {
    let doc = normalizeStickyNotesDoc({ visible: false });
    doc = applyStickyNoteButton(doc, 'room-a.json');
    expect(notesForLevel(doc, 'room-a.json')).toHaveLength(1);
    expect(stickyNotesVisible(doc)).toBe(true);

    doc = applyStickyNoteButton(doc, 'room-a.json');
    expect(notesForLevel(doc, 'room-a.json')).toHaveLength(1);
    expect(stickyNotesVisible(doc)).toBe(false);

    doc = applyStickyNoteButton(doc, 'room-a.json');
    expect(notesForLevel(doc, 'room-a.json')).toHaveLength(1);
    expect(stickyNotesVisible(doc)).toBe(true);

    doc = applyStickyNoteButton(doc, 'room-b.json');
    expect(notesForLevel(doc, 'room-b.json')).toHaveLength(1);
    expect(notesForLevel(doc, 'room-a.json')).toHaveLength(1);

    doc = setNotesForLevel(doc, 'room-a.json', []);
    doc = applyStickyNoteButton(doc, 'room-a.json');
    expect(notesForLevel(doc, 'room-a.json')).toHaveLength(1);
    expect(stickyNotesVisible(doc)).toBe(true);
  });
});

describe('sticky notes local cache', () => {
  const mem = new Map();
  beforeEach(() => {
    mem.clear();
    globalThis.localStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, String(v)); },
      removeItem: (k) => { mem.delete(k); },
    };
  });
  afterEach(() => {
    mem.clear();
    delete globalThis.localStorage;
  });

  it('round-trips the doc through localStorage fallback', () => {
    const doc = setNotesForLevel({}, 'test-room.json', [
      createStickyNote({ id: 'n1', text: 'Check spawn', color: 'pink' }),
    ]);
    saveStickyNotesDocToStorage(doc);
    expect(mem.has(STICKY_NOTES_STORAGE_KEY)).toBe(true);
    const loaded = loadStickyNotesDocFromStorage();
    expect(notesForLevel(loaded, 'test-room.json')[0]).toMatchObject({
      id: 'n1',
      text: 'Check spawn',
      color: 'pink',
    });
  });
});

describe('sticky notes shared chrome', () => {
  it('Level layer and Canvas board both render StickyNoteView', () => {
    expect(read('editor/stickyNotes/StickyNotesLayer.jsx')).toContain('StickyNoteView');
    expect(read('editor/canvas/CanvasBoard.jsx')).toContain('StickyNoteView');
    expect(read('editor/stickyNotes/StickyNoteView.jsx')).toContain('STICKY_NOTE_COLORS');
    expect(read('editor/stickyNotes/StickyNoteView.jsx')).toContain('bb-sticky-note__swatch');
  });

  it('Level toolbar Note adds the first note, then toggles like Checklist', () => {
    const bar = read('editor/layout/LevelToolBar.jsx');
    const layer = read('editor/stickyNotes/StickyNotesLayer.jsx');
    expect(bar).toContain("helpProps('stickyNotes.toggle'");
    expect(bar).toContain('onToggleNotes');
    expect(bar).toContain('applyStickyNoteButton');
    expect(bar).not.toContain('aria-label="Show sticky notes"');
    expect(bar).not.toContain('requestAddStickyNote');
    expect(layer).not.toContain('+ Note');
    expect(layer).not.toContain('bb-sticky-notes__add');
    expect(layer).toContain('onAdd={() => addNote()}');
    expect(read('editor/stickyNotes/StickyNoteView.jsx')).toContain('bb-sticky-note__add');
  });
});

