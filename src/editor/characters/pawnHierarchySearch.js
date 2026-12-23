/**
 * Pawn hierarchy search. A matching node keeps its parents visible.
 */

export function visiblePawnNodeIds(hierarchy, query) {
  const needle = String(query || '').trim().toLowerCase();
  if (!needle) return null;
  const nodes = hierarchy?.nodes || [];
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const ids = new Set();
  for (const node of nodes) {
    const name = String(node.name || '').toLowerCase();
    const id = String(node.id || '').toLowerCase();
    if (!name.includes(needle) && !id.includes(needle)) continue;
    ids.add(node.id);
    let parentId = node.parentId;
    while (parentId) {
      ids.add(parentId);
      parentId = byId.get(parentId)?.parentId;
    }
  }
  return ids;
}
