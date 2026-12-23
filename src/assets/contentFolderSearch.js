/**
 * Content Browser folder search. A matching folder keeps its children.
 * A parent stays when a descendant matches.
 */

export function filterFolderTree(nodes, query) {
  const needle = String(query || '').trim().toLowerCase();
  if (!needle) return nodes || [];

  const walk = (node) => {
    const name = String(node?.name || '').toLowerCase();
    const path = String(node?.path || '').toLowerCase();
    const self = name.includes(needle) || path.includes(needle);
    const kids = (node.children || []).map(walk).filter(Boolean);
    if (self) return { ...node, children: node.children || [] };
    if (kids.length) return { ...node, children: kids };
    return null;
  };

  return (nodes || []).map(walk).filter(Boolean);
}
