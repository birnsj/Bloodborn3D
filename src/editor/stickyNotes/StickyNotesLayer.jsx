import { useCallback, useEffect, useRef, useState } from 'react';
import { useEditor } from '../EditorContext.jsx';
import {
  fetchStickyNotesDoc,
  scheduleStickyNotesSave,
  STICKY_NOTES_ADD_EVENT,
  STICKY_NOTES_CHANGED_EVENT,
} from './stickyNotesApi.js';
import {
  createNextStickyNote,
  notesForLevel,
  setNotesForLevel,
  setStickyNotesVisible,
  stickyNotesVisible,
} from './stickyNotesModel.js';
import { StickyNoteView } from './StickyNoteView.jsx';
import { readUiScale } from '../../ui/uiScale.js';
import { usePointerDrag } from '../../ui/pointerDrag.js';

/**
 * Editor-only 2D sticky reminders over the Level dock workspace
 * (Viewport + side panels). Stored in `.editor-local/sticky-notes.json`
 * (not level JSON). Hidden in Play.
 */
export function StickyNotesLayer() {
  const { mode, levelName } = useEditor();
  const [doc, setDoc] = useState(() => setNotesForLevel({}, levelName, []));
  const [ready, setReady] = useState(false);
  const startDrag = usePointerDrag();

  const notes = notesForLevel(doc, levelName);
  const levelNameRef = useRef(levelName);
  useEffect(() => {
    levelNameRef.current = levelName;
  }, [levelName]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await fetchStickyNotesDoc();
      if (cancelled) return;
      setDoc(loaded);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const commitDoc = useCallback((mutator) => {
    setDoc((prev) => {
      const next = mutator(prev);
      // Local copy at once (the toolbar toggle reads it); the disk write is queued and outlives this layer.
      scheduleStickyNotesSave(next);
      return next;
    });
  }, []);

  const addNote = useCallback(() => {
    commitDoc((prev) => {
      const current = notesForLevel(prev, levelNameRef.current);
      const note = createNextStickyNote(current);
      // Adding a note while hidden re-shows the strip.
      const withNote = setNotesForLevel(prev, levelNameRef.current, [...current, note]);
      return setStickyNotesVisible(withNote, true);
    });
  }, [commitDoc]);

  useEffect(() => {
    const onAdd = () => addNote();
    const onChanged = (e) => {
      if (e?.detail) setDoc(e.detail);
    };
    window.addEventListener(STICKY_NOTES_ADD_EVENT, onAdd);
    window.addEventListener(STICKY_NOTES_CHANGED_EVENT, onChanged);
    return () => {
      window.removeEventListener(STICKY_NOTES_ADD_EVENT, onAdd);
      window.removeEventListener(STICKY_NOTES_CHANGED_EVENT, onChanged);
    };
  }, [addNote]);

  const patchNote = useCallback((id, partial) => {
    commitDoc((prev) => {
      const current = notesForLevel(prev, levelNameRef.current);
      return setNotesForLevel(
        prev,
        levelNameRef.current,
        current.map((n) => (n.id === id ? { ...n, ...partial } : n)),
      );
    });
  }, [commitDoc]);

  const removeNote = useCallback((id) => {
    commitDoc((prev) => {
      const current = notesForLevel(prev, levelNameRef.current);
      return setNotesForLevel(
        prev,
        levelNameRef.current,
        current.filter((n) => n.id !== id),
      );
    });
  }, [commitDoc]);

  const onDragHandleDown = (e, note) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const layer = e.currentTarget.closest('.bb-sticky-notes');
    if (!layer) return;
    const rect = layer.getBoundingClientRect();
    const grabX = e.clientX - rect.left - (note.x / 100) * rect.width;
    const grabY = e.clientY - rect.top - (note.y / 100) * rect.height;
    startDrag({
      onMove: (ev) => {
        const x = ((ev.clientX - rect.left - grabX) / rect.width) * 100;
        const y = ((ev.clientY - rect.top - grabY) / rect.height) * 100;
        patchNote(note.id, {
          x: Math.min(92, Math.max(0, x)),
          y: Math.min(92, Math.max(0, y)),
        });
      },
    });
  };

  const onResizeCornerDown = (e, note) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const uiScale = readUiScale(e.currentTarget);
    const startX = e.clientX;
    const startY = e.clientY;
    startDrag({
      onMove: (ev) => patchNote(note.id, {
        w: Math.round(note.w + (ev.clientX - startX) / uiScale),
        h: Math.round(note.h + (ev.clientY - startY) / uiScale),
      }),
    });
  };

  if (mode === 'play' || !ready || !stickyNotesVisible(doc)) return null;

  return (
    <div className="bb-sticky-notes" aria-label="Sticky notes">
      {notes.map((note) => (
        <StickyNoteView
          key={note.id}
          color={note.color}
          text={note.text}
          style={{
            left: `${note.x}%`,
            top: `${note.y}%`,
            width: `${note.w}px`,
            height: `${note.h}px`,
          }}
          onTextChange={(text) => patchNote(note.id, { text })}
          onColorChange={(color) => patchNote(note.id, { color })}
          onAdd={() => addNote()}
          onDelete={() => removeNote(note.id)}
          onDragBarPointerDown={(e) => onDragHandleDown(e, note)}
          onResizePointerDown={(e) => onResizeCornerDown(e, note)}
        />
      ))}
    </div>
  );
}
