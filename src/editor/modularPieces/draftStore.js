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
import { DEFAULT_GRID_SETTINGS, normalizeGridSettings } from '../../materials/modularGridSpec.js';
import { starterPiecePartials } from '../../geometry/modularPiece/starterPieces.js';
import { HistoryStack } from '../history/HistoryStack.js';

export const DRAFT_VERSION = 1;

const HEX = /^#[0-9a-f]{6}$/i;

export function createPieceRow(partial = {}, defaultGrid = DEFAULT_GRID_SETTINGS) {
  const shape = normalizeShape(partial.shape);
  return {
    id: partial.id || createId('piece'),
    shape,
    params: normalizeShapeParams(shape, partial.params),
    autoName: partial.autoName !== false,
    name: String(partial.name || ''),
    color: HEX.test(partial.color || '') ? partial.color : DEFAULT_MODULAR_PIECE_COLOR,
    grid: normalizeGridSettings(partial.grid || defaultGrid),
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
    next.grid = normalizeGridSettings({
      ...next.grid,
      ...patch.grid,
      colors: { ...next.grid.colors, ...patch.grid.colors },
    });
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

export function serializeDraft({ rows, defaultGrid, startersSeeded = false }) {
  return JSON.stringify({ version: DRAFT_VERSION, rows, defaultGrid, startersSeeded });
}

export function parseDraft(text) {
  try {
    const data = JSON.parse(text);
    if (data?.version !== DRAFT_VERSION || !Array.isArray(data.rows)) return null;
    const defaultGrid = normalizeGridSettings(data.defaultGrid);
    return {
      defaultGrid,
      startersSeeded: data.startersSeeded === true,
      rows: data.rows.filter((row) => row && typeof row === 'object')
        .map((row) => createPieceRow(row, defaultGrid)),
    };
  } catch {
    return null;
  }
}

function missingStarterPartials(rows) {
  const names = new Set(rows.map((row) => rowName(row).toLowerCase()));
  return starterPiecePartials().filter((partial) => !names.has(partial.name.toLowerCase()));
}

/** @param {{ storage?: Pick<Storage,'getItem'|'setItem'>|null, key?: string, seedStarters?: boolean }} [options] */
export function createDraftStore({ storage = null, key = 'bb.modularPieces.draft', seedStarters = false } = {}) {
  let saved = null;
  try {
    saved = parseDraft(storage?.getItem(key));
  } catch {
    saved = null;
  }

  let rows = saved?.rows || [];
  let defaultGrid = saved?.defaultGrid || normalizeGridSettings(DEFAULT_GRID_SETTINGS);
  let startersSeeded = saved?.startersSeeded === true;
  if (seedStarters && !startersSeeded) {
    const missing = missingStarterPartials(rows);
    if (missing.length) rows = [...rows, ...missing.map((partial) => createPieceRow(partial, defaultGrid))];
    startersSeeded = true;
  }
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
      defaultGrid,
      canUndo: history.undoStack.length > 0,
      canRedo: history.redoStack.length > 0,
      persistError,
    };
  };

  const persist = () => {
    try {
      storage?.setItem(key, serializeDraft({ rows, defaultGrid, startersSeeded }));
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

  const setRows = (next) => {
    rows = next;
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

  if (seedStarters) persist();
  rebuild();

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    addRow(partial = {}) {
      const row = createPieceRow(partial, defaultGrid);
      commit('Add piece', [...rows, row]);
      return row.id;
    },

    /** Adds any starter whose name is not already in the list. */
    addStarterPieces() {
      const missing = missingStarterPartials(rows);
      startersSeeded = true;
      if (!missing.length) {
        emit();
        return [];
      }
      const added = missing.map((partial) => createPieceRow(partial, defaultGrid));
      commit('Add starter pieces', [...rows, ...added]);
      return added.map((row) => row.id);
    },

    duplicateSelected() {
      if (!selected.size) return [];
      const copies = [];
      const next = [];
      for (const row of rows) {
        next.push(row);
        if (!selected.has(row.id)) continue;
        // A copy is a new piece: it has never been exported.
        const copy = createPieceRow({ ...structuredClone(row), id: null, exports: [] }, defaultGrid);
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

    setDefaultGrid(grid) {
      defaultGrid = normalizeGridSettings(grid);
      emit();
    },

    /** Export bookkeeping is a fact about disk, so undo must not erase it. */
    markExported(records) {
      const byId = new Map(records.map((record) => [record.rowId, record]));
      for (const row of rows) {
        const record = byId.get(row.id);
        if (!record) continue;
        row.exports = [
          ...row.exports.filter((e) => e.prefabId !== record.prefabId),
          { prefabId: record.prefabId, folder: record.folder },
        ];
      }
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
