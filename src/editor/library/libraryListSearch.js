/**
 * Library list search. Matching items stay. A category whose name matches keeps
 * every item that is currently in that category.
 */

import { buildItemLibraryDisplay } from '../../assets/itemLibraryLayout.js';

export function filterLibraryItems(library, items, query) {
  const needle = String(query || '').trim().toLowerCase();
  if (!needle) return items || [];
  const { nodes } = buildItemLibraryDisplay(library, items || []);
  const keep = new Set();
  for (const node of nodes) {
    if (node.kind === 'item') {
      const name = String(node.item?.name || node.item?.id || '').toLowerCase();
      if (name.includes(needle)) keep.add(node.item.id);
      continue;
    }
    if (node.kind !== 'category') continue;
    const catMatch = String(node.name || '').toLowerCase().includes(needle);
    for (const child of node.children || []) {
      const name = String(child.name || child.id || '').toLowerCase();
      if (catMatch || name.includes(needle)) keep.add(child.id);
    }
  }
  return (items || []).filter((item) => keep.has(item.id));
}
