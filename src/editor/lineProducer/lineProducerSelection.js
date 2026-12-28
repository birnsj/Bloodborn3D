/**
 * Selection against the filtered table. Filtering never drops a selection; these
 * helpers say which selected rows are hidden and what an apply will include.
 */

export function hiddenSelectedIds(selectedIds, visibleRows) {
  const visible = new Set((visibleRows || []).map((row) => row.id));
  return [...(selectedIds || [])].filter((id) => !visible.has(id));
}

/** Example: `12 selected (4 hidden by filters)`. */
export function selectionSummary(selectedCount, hiddenCount) {
  const base = `${selectedCount} selected`;
  return hiddenCount ? `${base} (${hiddenCount} hidden by filters)` : base;
}

/**
 * Ids an apply should plan. `visible` drops selected rows the filters hide.
 * With no choice, every selected id is kept.
 */
export function applyIdsForChoice(selectedIds, visibleRows, choice) {
  const selected = [...(selectedIds || [])];
  if (choice !== 'visible') return selected;
  const visible = new Set((visibleRows || []).map((row) => row.id));
  return selected.filter((id) => visible.has(id));
}
