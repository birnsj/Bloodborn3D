/**
 * The Modular Piece Editor's working list: rows, selection, undo and local persistence.
 * Separate from level history on purpose; undo here never touches the open level.
 */

import { createId } from '../../core/ids.js';
import { DEFAULT_MODULAR_PIECE_COLOR } from '../../components/ModularPieceComponent.js';
import {
  fitDependentParams,
  normalizeShape,
  normalizeShapeParams,
  validateShapeParams,
} from '../../geometry/modularPiece/shapes.js';
import { autoPieceName } from '../../geometry/modularPiece/naming.js';
import { normalizeGridSettings } from '../../materials/modularGridSpec.js';
import { HistoryStack } from '../history/HistoryStack.js';

export const DRAFT_VERSION = 1;

const HEX = /^#[0-9a-f]{6}$/i;

export function createPieceRow(partial = {}) {
  const shape = normalizeShape(partial.shape);
  return {
    id: partial.id || createId('piece'),
    shape,
    params: normalizeShapeParams(shape, partial.params),
    autoName: partial.autoName !== false,
    name: String(partial.name || ''),
    color: HEX.test(partial.color || '') ? partial.color : DEFAULT_MODULAR_PIECE_COLOR,
    grid: normalizeGridSettings(partial.grid),
    exports: Array.isArray(partial.exports) ? partial.exports : [],
  };
}

export function rowName(row) {
  return (!row.autoName && row.name.trim()) || autoPieceName(row.shape, row.params);
}

export function rowErrors(row) {
  return validateShapeParams(row.shape, row.params).map((error) => error.message);
}

/** A new immutable row with the patch applied. */
export function patchRow(row, patch) {
  const next = { ...row };
  if (patch.shape && patch.shape !== row.shape) {
    next.shape = normalizeShape(patch.shape);
    // Edited dimensions carry over by name (width stays width). An untouched row takes
    // the new shape's own defaults, so a fresh row turned into an arch is arch-sized.
    const untouched = JSON.stringify(row.params) === JSON.stringify(normalizeShapeParams(row.shape, {}));
    next.params = fitDependentParams(
      next.shape,
      normalizeShapeParams(next.shape, untouched ? {} : row.params),
    );
  }
  if (patch.params) {
    next.params = fitDependentParams(
      next.shape,
      normalizeShapeParams(next.shape, { ...next.params, ...patch.params }),
    );
  }
  if (patch.grid) {
    next.grid = normalizeGridSettings({ ...next.grid, ...patch.grid });
  }
  if (patch.color && HEX.test(patch.color)) next.color = patch.color.toLowerCase();
  if (patch.name !== undefined) {
    next.name = String(patch.name);
    next.autoName = !next.name.trim();
  }
  if (patch.autoName === true) {
    next.autoName = true;
    next.name = '';
  }
  return next;
}

export function serializeDraft({ rows }) {
  return JSON.stringify({ version: DRAFT_VERSION, rows });
}

export function parseDraft(text) {
  try {
    const data = JSON.parse(text);
    if (data?.version !== DRAFT_VERSION || !Array.isArray(data.rows)) return null;
    return {
      rows: data.rows.filter((row) => row && typeof row === 'object')
        .map((row) => createPieceRow(row)),
    };
  } catch {
    return null;
  }
}

function linkedPrefabId(row, savedIds) {
  return row.exports.find((entry) => savedIds.has(entry.prefabId))?.prefabId || null;
}

/** @param {{ storage?: Pick<Storage,'getItem'|'setItem'>|null, key?: string }} [options] */
export function createDraftStore({ storage = null, key = 'bb.modularPieces.draft' } = {}) {
  let saved = null;
  try {
    saved = parseDraft(storage?.getItem(key));
  } catch {
    saved = null;
  }

  let rows = saved?.rows || [];
  // Export links are facts about disk, so they are kept beside the undo history: whichever
  // version of a row undo or redo brings back gets the latest links.
  const exportLinks = new Map();
  let selected = new Set();
  let anchorId = null;
  let gestureBase = null;
  let persistError = null;
  const listeners = new Set();
  const history = new HistoryStack({ limit: 100 });
  let snapshot = null;

  const rebuild = () => {
    snapshot = {
      rows,
      selected,
      canUndo: history.undoStack.length > 0,
      canRedo: history.redoStack.length > 0,
      persistError,
    };
  };

  const persist = () => {
    try {
      storage?.setItem(key, serializeDraft({ rows }));
      persistError = null;
    } catch {
      persistError = 'The list is too large to keep between sessions. Export it before closing.';
    }
  };

  const emit = ({ save = true } = {}) => {
    if (save) persist();
    rebuild();
    for (const listener of listeners) listener();
  };

  const withExportLinks = (row) => {
    const links = exportLinks.get(row.id);
    return links && row.exports !== links ? { ...row, exports: links } : row;
  };

  const setRows = (next) => {
    rows = exportLinks.size ? next.map(withExportLinks) : next;
    const ids = new Set(next.map((row) => row.id));
    if ([...selected].some((id) => !ids.has(id))) {
      selected = new Set([...selected].filter((id) => ids.has(id)));
    }
  };

  const command = (label, before, after) => ({
    label,
    do: () => setRows(after),
    undo: () => setRows(before),
  });

  const commit = (label, next) => {
    if (next === rows) return;
    history.execute(command(label, rows, next));
    emit();
  };

  const mapRows = (ids, fn) => {
    const wanted = new Set(ids);
    let changed = false;
    const next = rows.map((row) => {
      if (!wanted.has(row.id)) return row;
      changed = true;
      return fn(row);
    });
    return changed ? next : rows;
  };

  rebuild();

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    addRow(partial = {}) {
      const row = createPieceRow(partial);
      commit('Add piece', [...rows, row]);
      return row.id;
    },

    /**
     * Saved prefabs are the list. A row already linked to one of those prefabs keeps
     * its in-progress edits. Unsaved rows stay at the end. A reload that changes the list
     * starts a new undo history.
     */
    syncSavedPieces(partials = []) {
      const savedIds = new Set(partials.map((partial) => partial.exports?.[0]?.prefabId).filter(Boolean));
      const linked = new Map();
      const unsaved = [];
      const orphaned = [];
      for (const row of rows) {
        const prefabId = linkedPrefabId(row, savedIds);
        if (prefabId && !linked.has(prefabId)) linked.set(prefabId, row);
        else if (!row.exports.length) unsaved.push(row);
        else orphaned.push(row);
      }
      const next = [
        ...partials.map((partial) => linked.get(partial.exports[0].prefabId) || createPieceRow(partial)),
        ...orphaned,
        ...unsaved,
      ];
      const same = next.length === rows.length && next.every((row, index) => row === rows[index]);
      if (same) return [];
      const beforeIds = new Set(rows.map((row) => row.id));
      // Older undo steps hold the pre-reload list and would drop the reloaded pieces again.
      history.clear();
      exportLinks.clear();
      gestureBase = null;
      setRows(next);
      emit();
      return next.filter((row) => !beforeIds.has(row.id)).map((row) => row.id);
    },

    duplicateSelected() {
      if (!selected.size) return [];
      const copies = [];
      const next = [];
      for (const row of rows) {
        next.push(row);
        if (!selected.has(row.id)) continue;
        // A copy is a new piece: it has never been exported.
        const copy = createPieceRow({ ...structuredClone(row), id: null, exports: [] });
        copies.push(copy.id);
        next.push(copy);
      }
      selected = new Set(copies);
      commit('Duplicate pieces', next);
      return copies;
    },

    deleteSelected() {
      if (!selected.size) return;
      const doomed = selected;
      commit('Delete pieces', rows.filter((row) => !doomed.has(row.id)));
    },

    updateRows(ids, patch, label = 'Edit pieces') {
      commit(label, mapRows(ids, (row) => patchRow(row, patch)));
    },

    /** Live edit during a drag; commitPreview() turns the whole drag into one undo step. */
    previewRow(id, patch) {
      gestureBase ||= rows;
      // Always patch the row as it was when the gesture began, so passing through a
      // small value while typing does not permanently clamp dependent dimensions.
      const start = gestureBase.find((row) => row.id === id);
      if (!start) return;
      setRows(mapRows([id], () => patchRow(start, patch)));
      emit({ save: false });
    },

    commitPreview(label = 'Edit piece') {
      if (!gestureBase) return;
      if (gestureBase !== rows) history.record(command(label, gestureBase, rows));
      gestureBase = null;
      emit();
    },

    cancelPreview() {
      if (!gestureBase) return;
      setRows(gestureBase);
      gestureBase = null;
      emit();
    },

    select(id, { checked = !selected.has(id), range = false } = {}) {
      const next = new Set(selected);
      const from = rows.findIndex((row) => row.id === anchorId);
      const to = rows.findIndex((row) => row.id === id);
      const ids = range && from >= 0 && to >= 0
        ? rows.slice(Math.min(from, to), Math.max(from, to) + 1).map((row) => row.id)
        : [id];
      for (const each of ids) {
        if (checked) next.add(each);
        else next.delete(each);
      }
      anchorId = id;
      selected = next;
      emit({ save: false });
    },

    selectAll(checked) {
      selected = checked ? new Set(rows.map((row) => row.id)) : new Set();
      emit({ save: false });
    },

    /** Export bookkeeping is a fact about disk, so undo must not erase it. */
    markExported(records) {
      for (const record of records) {
        const links = exportLinks.get(record.rowId)
          || rows.find((row) => row.id === record.rowId)?.exports
          || [];
        exportLinks.set(record.rowId, [
          ...links.filter((e) => e.prefabId !== record.prefabId),
          { prefabId: record.prefabId, folder: record.folder },
        ]);
      }
      setRows(rows);
      emit();
    },

    undo() {
      if (history.undo()) emit();
    },
    redo() {
      if (history.redo()) emit();
    },
  };
}
